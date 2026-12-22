import { Card, CardBody, CardFooter, Button, Skeleton, ButtonGroup, Tooltip, Spinner } from '@nextui-org/react';
import { sendNotification } from '@tauri-apps/api/notification';
import { writeText } from '@tauri-apps/api/clipboard';
import { atom, useAtom, useAtomValue } from 'jotai';
import React, { useEffect, useState, useRef } from 'react';
import { CgSpaceBetween } from 'react-icons/cg';
import { MdContentCopy, MdSmartButton } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { nanoid } from 'nanoid';

import { getServiceName } from '../../../utils/service_instance';
import { currentServiceInstanceKeyAtom, languageAtom, recognizeFlagAtom } from '../ControlArea';
import * as builtinServices from '../../../services/recognize';
import { useConfig } from '../../../hooks';
import { imageEventAtom } from '../ImageArea';

export const textAtom = atom('');
let recognizeId = 0;

export default function TextArea(props) {
    const { serviceInstanceConfigMap } = props;
    const [autoCopy] = useConfig('recognize_auto_copy', false);
    const [deleteNewline] = useConfig('recognize_delete_newline', false);
    const [hideWindow] = useConfig('recognize_hide_window', false);
    const recognizeFlag = useAtomValue(recognizeFlagAtom);
    const currentServiceInstanceKey = useAtomValue(currentServiceInstanceKeyAtom);
    const language = useAtomValue(languageAtom);
    const imageEvent = useAtomValue(imageEventAtom);
    const [loading, setLoading] = useState(false);
    const [appending, setAppending] = useState(false);
    const [text, setText] = useAtom(textAtom);
    const [error, setError] = useState('');
    const textRef = useRef(text);
    textRef.current = text;
    const lastSeqRef = useRef('');
    const { t } = useTranslation();

    useEffect(() => {
        const { base64, append, seq } = imageEvent;
        if (!base64 || !currentServiceInstanceKey || autoCopy === null || deleteNewline === null || hideWindow === null) {
            return;
        }

        const isAppendRun = append && seq !== lastSeqRef.current;
        lastSeqRef.current = seq;

        setError('');
        if (!isAppendRun) {
            setText('');
        }

        const serviceName = getServiceName(currentServiceInstanceKey);
        const service = builtinServices[serviceName];
        const instanceConfig = serviceInstanceConfigMap[currentServiceInstanceKey] ?? {};

        if (service && language in service.Language) {
            if (isAppendRun) {
                setAppending(true);
            } else {
                setLoading(true);
            }
            const id = nanoid();
            recognizeId = id;
            service
                .recognize(base64, service.Language[language], { config: instanceConfig })
                .then(
                    (v) => {
                        if (recognizeId !== id) return;
                        let piece = v.trim();
                        if (deleteNewline) {
                            piece = piece.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
                        }
                        const existing = (textRef.current || '').trim();
                        const finalVal = isAppendRun && existing ? `${existing}\n\n${piece}` : piece;
                        setText(finalVal);
                        setLoading(false);
                        setAppending(false);
                        if (autoCopy) {
                            writeText(finalVal).then(() => {
                                if (hideWindow && !isAppendRun) {
                                    sendNotification({
                                        title: t('common.write_clipboard'),
                                        body: finalVal,
                                    });
                                }
                            });
                        }
                    },
                    (e) => {
                        if (recognizeId !== id) return;
                        setError(e.toString());
                        setLoading(false);
                        setAppending(false);
                    }
                );
        } else {
            setError('Language not supported');
            setLoading(false);
            setAppending(false);
        }
    }, [imageEvent, currentServiceInstanceKey, language, recognizeFlag, autoCopy, deleteNewline, hideWindow]);

    return (
        <Card shadow='none' className='bg-content1 h-full ml-[6px] mr-[12px]' radius='10'>
            <CardBody className='bg-content1 p-0 h-full'>
                {loading ? (
                    <div className='space-y-3 m-[12px]'>
                        <Skeleton className='w-3/5 rounded-lg'>
                            <div className='h-3 w-3/5 rounded-lg bg-default-200'></div>
                        </Skeleton>
                        <Skeleton className='w-4/5 rounded-lg'>
                            <div className='h-3 w-4/5 rounded-lg bg-default-200'></div>
                        </Skeleton>
                        <Skeleton className='w-2/5 rounded-lg'>
                            <div className='h-3 w-2/5 rounded-lg bg-default-300'></div>
                        </Skeleton>
                    </div>
                ) : (
                    <>
                        {text && (
                            <textarea
                                value={text}
                                className='bg-content1 h-full m-[12px] mb-0 resize-none focus:outline-none'
                                onChange={(e) => setText(e.target.value)}
                            />
                        )}
                        {error && (
                            <textarea
                                value={error}
                                readOnly
                                className='bg-content1 h-full m-[12px] mb-0 resize-none focus:outline-none text-red-500'
                            />
                        )}
                    </>
                )}
            </CardBody>
            <CardFooter className='bg-content1 flex justify-between items-center px-[12px]'>
                <ButtonGroup>
                    <Tooltip content={t('recognize.copy_text')}>
                        <Button isIconOnly size='sm' variant='light' onPress={() => writeText(text)}>
                            <MdContentCopy className='text-[16px]' />
                        </Button>
                    </Tooltip>
                    <Tooltip content={t('recognize.delete_newline')}>
                        <Button
                            isIconOnly
                            variant='light'
                            size='sm'
                            onPress={() => setText(text.replace(/\-\s+/g, '').replace(/\s+/g, ' '))}
                        >
                            <MdSmartButton className='text-[16px]' />
                        </Button>
                    </Tooltip>
                    <Tooltip content={t('recognize.delete_space')}>
                        <Button
                            isIconOnly
                            variant='light'
                            size='sm'
                            onPress={() => setText(text.replaceAll(' ', ''))}
                        >
                            <CgSpaceBetween className='text-[16px]' />
                        </Button>
                    </Tooltip>
                </ButtonGroup>
                {appending && <Spinner size='sm' />}
            </CardFooter>
        </Card>
    );
}
