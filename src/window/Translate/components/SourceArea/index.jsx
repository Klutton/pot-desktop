import { Button, Card, CardBody, CardFooter, ButtonGroup, Chip, Tooltip, Spacer } from '@nextui-org/react';
import React, { useEffect, useRef, useState } from 'react';
import { writeText } from '@tauri-apps/api/clipboard';
import { HiOutlineVolumeUp, HiTranslate } from 'react-icons/hi';
import { appWindow } from '@tauri-apps/api/window';
import toast, { Toaster } from 'react-hot-toast';
import { listen } from '@tauri-apps/api/event';
import { MdContentCopy, MdSmartButton, MdAddAPhoto } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { LuDelete } from 'react-icons/lu';
import { invoke } from '@tauri-apps/api';
import { atom, useAtom } from 'jotai';

import { getServiceName } from '../../../../utils/service_instance';
import { useConfig, useSyncAtom, useVoice, useToastStyle } from '../../../../hooks';
import * as recognizeServices from '../../../../services/recognize';
import detect from '../../../../utils/lang_detect';

export const sourceTextAtom = atom('');
export const detectLanguageAtom = atom('');

let sourceTextChangeTimer = null;

export default function SourceArea(props) {
    const { serviceInstanceConfigMap, pinWindow } = props;
    const [appFontSize] = useConfig('app_font_size', 16);
    const [sourceText, setSourceText, syncSourceText] = useSyncAtom(sourceTextAtom);
    const [detectLanguage, setDetectLanguage] = useAtom(detectLanguageAtom);
    const [incrementalTranslate] = useConfig('incremental_translate', false);
    const [dynamicTranslate] = useConfig('dynamic_translate', false);
    const [deleteNewline] = useConfig('translate_delete_newline', false);
    const [recognizeLanguage] = useConfig('recognize_language', 'auto');
    const [recognizeServiceList] = useConfig('recognize_service_list', ['system']);
    const [hideWindow] = useConfig('translate_hide_window', false);
    const [hideSource] = useConfig('hide_source', false);
    const [windowType, setWindowType] = useState('[SELECTION_TRANSLATE]');
    const [appendingOcr, setAppendingOcr] = useState(false);
    const toastStyle = useToastStyle();
    const { t } = useTranslation();
    const textAreaRef = useRef();
    const sourceTextRef = useRef(sourceText);
    sourceTextRef.current = sourceText;
    const speak = useVoice();

    const detect_language = async (text) => {
        const detected = await detect(text);
        setDetectLanguage(detected);
        return detected;
    };

    const applyRecognizedOrSelected = (rawText, forceAppend = false) => {
        let newText = rawText.trim();
        if (deleteNewline) {
            newText = newText.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
        }
        const shouldAppend = forceAppend || Boolean(incrementalTranslate);
        const existing = (sourceTextRef.current || '').trim();
        const combined = shouldAppend && existing ? `${existing}\n\n${newText}` : newText;
        setSourceText(combined);
        detect_language(combined).then(() => syncSourceText(combined));
    };

    const runImageOcr = async (forceAppend = false) => {
        const base64 = await invoke('get_base64');
        const serviceInstanceKey = recognizeServiceList?.[0] || 'system';
        const serviceName = getServiceName(serviceInstanceKey);
        const service = recognizeServices[serviceName];
        if (!service || !(recognizeLanguage in service.Language)) {
            if (forceAppend) {
                toast.error('Language not supported', { style: toastStyle });
            } else {
                setSourceText('Language not supported');
            }
            return;
        }
        const instanceConfig = serviceInstanceConfigMap[serviceInstanceKey] ?? {};
        if (forceAppend) setAppendingOcr(true);
        try {
            const v = await service.recognize(base64, service.Language[recognizeLanguage], {
                config: instanceConfig,
            });
            applyRecognizedOrSelected(v, forceAppend);
        } catch (e) {
            if (forceAppend) {
                toast.error(e.toString(), { style: toastStyle });
            } else {
                setSourceText(e.toString());
            }
        } finally {
            if (forceAppend) setAppendingOcr(false);
        }
    };

    const handleNewText = async (text, forceAppend = false) => {
        text = (text || '').trim();
        if (hideWindow && !forceAppend) {
            appWindow.hide();
        } else {
            appWindow.show();
            appWindow.setFocus();
        }
        if (!forceAppend) {
            setDetectLanguage('');
        }
        if (text === '[INPUT_TRANSLATE]') {
            setWindowType('[INPUT_TRANSLATE]');
            appWindow.show();
            appWindow.setFocus();
            setSourceText('');
            syncSourceText('');
        } else if (text === '[IMAGE_TRANSLATE]') {
            setWindowType('[IMAGE_TRANSLATE]');
            await runImageOcr(forceAppend);
        } else {
            setWindowType('[SELECTION_TRANSLATE]');
            applyRecognizedOrSelected(text, forceAppend);
        }
    };

    // Keep latest callback in a ref so event listeners never hold stale config closures
    const handleNewTextRef = useRef(handleNewText);
    handleNewTextRef.current = handleNewText;

    useEffect(() => {
        const unlistenNewText = listen('new_text', (event) => {
            appWindow.setFocus();
            handleNewTextRef.current(event.payload, false);
        });
        const unlistenAppendImg = listen('append_image_translate', () => {
            appWindow.setFocus();
            handleNewTextRef.current('[IMAGE_TRANSLATE]', true);
        });
        return () => {
            unlistenNewText.then((f) => f());
            unlistenAppendImg.then((f) => f());
        };
    }, []);

    const initializedRef = useRef(false);
    useEffect(() => {
        if (
            !initializedRef.current &&
            deleteNewline !== null &&
            incrementalTranslate !== null &&
            recognizeLanguage !== null &&
            recognizeServiceList !== null &&
            hideWindow !== null
        ) {
            initializedRef.current = true;
            invoke('get_text').then((v) => {
                handleNewTextRef.current(v, false);
            });
        }
    }, [deleteNewline, incrementalTranslate, recognizeLanguage, recognizeServiceList, hideWindow]);

    useEffect(() => {
        if (textAreaRef.current) {
            textAreaRef.current.style.height = '50px';
            textAreaRef.current.style.height = textAreaRef.current.scrollHeight + 'px';
        }
    }, [sourceText]);

    const keyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            detect_language(sourceText).then(() => syncSourceText(sourceText));
        }
        if (event.key === 'Escape') {
            appWindow.close();
        }
    };

    const handleSpeak = async () => {
        let detected = detectLanguage;
        if (!detected) {
            detected = await detect_language(sourceText);
        }
        speak(sourceText, detected);
    };

    const changeSourceText = async (text) => {
        setDetectLanguage('');
        setSourceText(text);
        if (dynamicTranslate) {
            if (sourceTextChangeTimer) {
                clearTimeout(sourceTextChangeTimer);
            }
            sourceTextChangeTimer = setTimeout(() => {
                detect_language(text).then(() => syncSourceText(text));
            }, 1000);
        }
    };

    return (
        <div className={hideSource && windowType !== '[INPUT_TRANSLATE]' ? 'hidden' : ''}>
            <Card shadow='none' className='bg-content1 rounded-[10px] mt-[1px] pb-0'>
                <Toaster />
                <CardBody className='bg-content1 p-[12px] pb-0 max-h-[40vh] overflow-y-auto'>
                    <textarea
                        autoFocus
                        ref={textAreaRef}
                        style={{ fontSize: `${appFontSize}px` }}
                        className='bg-content1 h-full resize-none outline-none'
                        value={sourceText}
                        onKeyDown={keyDown}
                        onChange={(e) => changeSourceText(e.target.value)}
                    />
                </CardBody>

                <CardFooter className='bg-content1 rounded-none rounded-b-[10px] flex justify-between px-[12px] p-[5px]'>
                    <div className='flex justify-start'>
                        <ButtonGroup className='mr-[5px]'>
                            <Tooltip content={t('translate.speak')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => {
                                        handleSpeak().catch((e) => {
                                            toast.error(e.toString(), { style: toastStyle });
                                        });
                                    }}
                                >
                                    <HiOutlineVolumeUp className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.copy')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => writeText(sourceText)}
                                >
                                    <MdContentCopy className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.delete_newline')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => {
                                        const newText = sourceText.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
                                        setSourceText(newText);
                                        detect_language(newText).then(() => syncSourceText(newText));
                                    }}
                                >
                                    <MdSmartButton className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.append_screenshot')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    isLoading={appendingOcr}
                                    onPress={() => {
                                        if (pinWindow) pinWindow();
                                        invoke('ocr_append_screenshot', { callerLabel: 'translate' });
                                    }}
                                >
                                    <MdAddAPhoto className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('common.clear')}>
                                <Button
                                    variant='light'
                                    size='sm'
                                    isIconOnly
                                    isDisabled={sourceText === ''}
                                    onPress={() => setSourceText('')}
                                >
                                    <LuDelete className='text-[16px]' />
                                </Button>
                            </Tooltip>
                        </ButtonGroup>
                        {detectLanguage !== '' && (
                            <Chip size='sm' color='secondary' variant='dot' className='my-auto'>
                                {t(`languages.${detectLanguage}`)}
                            </Chip>
                        )}
                    </div>
                    <Tooltip content={t('translate.translate')}>
                        <Button
                            size='sm'
                            color='primary'
                            variant='light'
                            isIconOnly
                            className='text-[14px] font-bold'
                            startContent={<HiTranslate className='text-[16px]' />}
                            onPress={() => {
                                detect_language(sourceText).then(() => syncSourceText(sourceText));
                            }}
                        />
                    </Tooltip>
                </CardFooter>
            </Card>
            <Spacer y={2} />
        </div>
    );
}
