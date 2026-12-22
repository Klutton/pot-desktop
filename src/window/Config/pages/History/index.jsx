import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    useDisclosure,
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Textarea,
    Button,
    ButtonGroup,
    Pagination,
    Chip,
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Database from 'tauri-plugin-sql-api';

import * as builtinCollectionServices from '../../../../services/collection';
import * as builtinServices from '../../../../services/translate';
import { useConfig, useToastStyle } from '../../../../hooks';
import { store } from '../../../../utils/store';
import { osType } from '../../../../utils/env';
import { getServiceName, whetherAvailableService } from '../../../../utils/service_instance';

export default function History() {
    const [collectionServiceList] = useConfig('collection_service_list', []);
    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [selectedItem, setSelectItem] = useState(null);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [items, setItems] = useState([]);
    const toastStyle = useToastStyle();
    const { t } = useTranslation();

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        getData();
    }, [total, page]);

    const init = async () => {
        try {
            const db = await Database.load('sqlite:history.db');
            const result = await db.select('SELECT COUNT(*) FROM history');
            if (result[0] && result[0]['COUNT(*)']) {
                setTotal(result[0]['COUNT(*)']);
            }
        } catch {
            setTotal(0);
        }
    };

    const getData = async () => {
        try {
            const db = await Database.load('sqlite:history.db');
            const result = await db.select('SELECT * FROM history ORDER BY id DESC LIMIT 20 OFFSET $1', [
                20 * (page - 1),
            ]);
            setItems(result);
        } catch {
            setItems([]);
        }
    };

    const getSelectedData = async (id) => {
        const db = await Database.load('sqlite:history.db');
        const result = await db.select('SELECT * FROM history WHERE id=$1', [id]);
        setSelectItem(result[0]);
    };

    const clearData = async () => {
        try {
            const db = await Database.load('sqlite:history.db');
            await db.execute('DROP TABLE IF EXISTS history');
            await db.execute('VACUUM');
        } catch {
            // ignore
        }
        setItems([]);
        setTotal(0);
        setPage(1);
    };

    const updateData = async () => {
        const db = await Database.load('sqlite:history.db');
        await db.execute('UPDATE history SET text=$1, result=$2 WHERE id=$3', [
            selectedItem.text,
            selectedItem.result,
            selectedItem.id,
        ]);
        await getData();
    };

    const formatDate = (date) => {
        const pad = (num) => num.toString().padStart(2, '0');
        return `${date.getFullYear().toString().slice(2, 4)}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(
            date.getHours()
        )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    };

    const visibleItems = items.filter((item) => whetherAvailableService(item.service, builtinServices));

    return (
        <>
            <Toaster />
            <Table
                fullWidth
                hideHeader
                selectionMode='single'
                selectionBehavior='toggle'
                aria-label='History Table'
                classNames={{
                    base: `${
                        osType === 'Linux' ? 'h-[calc(100vh-130px)]' : 'h-[calc(100vh-100px)]'
                    } overflow-y-auto`,
                    td: 'px-1',
                }}
                onRowAction={(id) => {
                    getSelectedData(id);
                    onOpen();
                }}
            >
                <TableHeader>
                    <TableColumn key='service' />
                    <TableColumn key='text' />
                    <TableColumn key='source' />
                    <TableColumn key='target' />
                    <TableColumn key='result' />
                    <TableColumn key='timestamp' />
                </TableHeader>
                <TableBody
                    emptyContent={'No History to display.'}
                    items={visibleItems}
                >
                    {(item) => (
                        <TableRow key={item.id}>
                            <TableCell>
                                <img
                                    src={builtinServices[getServiceName(item.service)].info.icon}
                                    className='h-[18px] w-[18px] my-auto mr-[6px]'
                                    draggable={false}
                                />
                            </TableCell>
                            <TableCell>
                                <p className='whitespace-nowrap max-w-[180px] text-ellipsis overflow-hidden'>
                                    {item.text}
                                </p>
                            </TableCell>
                            <TableCell>
                                <Chip size='sm' variant='flat'>
                                    {item.source}
                                </Chip>
                            </TableCell>
                            <TableCell>
                                <Chip size='sm' variant='flat' color='primary'>
                                    {item.target}
                                </Chip>
                            </TableCell>
                            <TableCell>
                                <p className='whitespace-nowrap max-w-[180px] text-ellipsis overflow-hidden'>
                                    {item.result}
                                </p>
                            </TableCell>
                            <TableCell>
                                <p className='text-center whitespace-nowrap w-[125px] text-xs text-default-500'>
                                    {formatDate(new Date(item.timestamp))}
                                </p>
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
            <div className='mt-[8px] flex justify-around'>
                <Pagination
                    showControls
                    isCompact
                    total={Math.max(1, Math.ceil(total / 20))}
                    page={page}
                    onChange={setPage}
                />
                <Button
                    size='sm'
                    className='my-auto'
                    onPress={clearData}
                >
                    {t('common.clear')}
                </Button>
            </div>

            <Modal
                isOpen={isOpen}
                onOpenChange={onOpenChange}
                scrollBehavior='inside'
            >
                <ModalContent className='max-h-[80vh]'>
                    {(onClose) =>
                        selectedItem && (
                            <>
                                <ModalHeader>
                                    <div className='flex justify-start'>
                                        {whetherAvailableService(selectedItem.service, builtinServices) && (
                                            <img
                                                src={builtinServices[getServiceName(selectedItem.service)].info.icon}
                                                className='h-[24px] w-[24px] m-auto mr-[8px]'
                                                draggable={false}
                                            />
                                        )}
                                    </div>
                                </ModalHeader>
                                <ModalBody>
                                    <Textarea
                                        value={selectedItem.text}
                                        onChange={(e) => {
                                            setSelectItem({ ...selectedItem, text: e.target.value });
                                        }}
                                    />
                                    <Textarea
                                        value={selectedItem.result}
                                        onChange={(e) => {
                                            setSelectItem({ ...selectedItem, result: e.target.value });
                                        }}
                                    />
                                </ModalBody>
                                <ModalFooter className='flex justify-between'>
                                    <Button
                                        color='primary'
                                        onPress={async () => {
                                            await updateData();
                                            onClose();
                                        }}
                                    >
                                        {t('common.save')}
                                    </Button>
                                    <ButtonGroup>
                                        {collectionServiceList &&
                                            collectionServiceList
                                                .filter((k) => whetherAvailableService(k, builtinCollectionServices))
                                                .map((instanceKey) => (
                                                    <Button
                                                        key={instanceKey}
                                                        isIconOnly
                                                        variant='light'
                                                        onPress={async () => {
                                                            const instanceConfig = (await store.get(instanceKey)) ?? {};
                                                            builtinCollectionServices[getServiceName(instanceKey)]
                                                                .collection(selectedItem.text, selectedItem.result, {
                                                                    config: instanceConfig,
                                                                })
                                                                .then(
                                                                    () => {
                                                                        toast.success(
                                                                            t('translate.add_collection_success'),
                                                                            { style: toastStyle }
                                                                        );
                                                                    },
                                                                    (e) => {
                                                                        toast.error(e.toString(), {
                                                                            style: toastStyle,
                                                                        });
                                                                    }
                                                                );
                                                        }}
                                                    >
                                                        <img
                                                            src={
                                                                builtinCollectionServices[getServiceName(instanceKey)]
                                                                    .info.icon
                                                            }
                                                            className='h-[24px] w-[24px]'
                                                        />
                                                    </Button>
                                                ))}
                                    </ButtonGroup>
                                </ModalFooter>
                            </>
                        )
                    }
                </ModalContent>
            </Modal>
        </>
    );
}
