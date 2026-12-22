import { Card, CardBody, CardFooter, Button, Tooltip } from '@nextui-org/react';
import { appWindow } from '@tauri-apps/api/window';
import React, { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { MdContentCopy } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api';
import { atom, useAtom } from 'jotai';
import { nanoid } from 'nanoid';

import { useConfig } from '../../../hooks';

export const base64Atom = atom('');
export const imageEventAtom = atom({ base64: '', append: false, seq: '' });

export default function ImageArea() {
    const [hideWindow] = useConfig('recognize_hide_window', false);
    const [base64, setBase64] = useAtom(base64Atom);
    const [, setImageEvent] = useAtom(imageEventAtom);
    const imgRef = useRef();
    const hideWindowRef = useRef(hideWindow);
    hideWindowRef.current = hideWindow;
    const { t } = useTranslation();

    const loadImg = (append = false) => {
        invoke('get_base64').then((v) => {
            setBase64(v);
            setImageEvent({ base64: v, append, seq: nanoid() });
            if (hideWindowRef.current && !append) {
                appWindow.hide();
            } else {
                appWindow.show();
                appWindow.setFocus(true);
            }
        });
    };

    const initializedRef = useRef(false);
    useEffect(() => {
        if (!initializedRef.current && hideWindow !== null) {
            initializedRef.current = true;
            loadImg(false);
        }
    }, [hideWindow]);

    useEffect(() => {
        const unlistenNew = listen('new_image', () => {
            loadImg(false);
        });
        const unlistenAppend = listen('append_image', () => {
            loadImg(true);
        });
        return () => {
            unlistenNew.then((f) => f());
            unlistenAppend.then((f) => f());
        };
    }, []);

    return (
        <Card
            shadow='none'
            className='bg-content1 h-full ml-[12px] mr-[6px]'
            radius='10'
        >
            <CardBody className='bg-content1 h-full p-0'>
                {base64 !== '' && (
                    <img
                        ref={imgRef}
                        draggable={false}
                        className='object-contain h-full w-full'
                        src={'data:image/png;base64,' + base64}
                    />
                )}
            </CardBody>
            <CardFooter className='bg-content1 flex justify-start px-[12px]'>
                <Tooltip content={t('recognize.copy_img')}>
                    <Button
                        isIconOnly
                        size='sm'
                        variant='light'
                        onPress={async () => {
                            if (imgRef.current) {
                                await invoke('copy_img', {
                                    width: imgRef.current.naturalWidth,
                                    height: imgRef.current.naturalHeight,
                                });
                            }
                        }}
                    >
                        <MdContentCopy className='text-[16px]' />
                    </Button>
                </Tooltip>
            </CardFooter>
        </Card>
    );
}
