import { Button, Card, CardBody, CardFooter, ButtonGroup, Chip, Tooltip, Spacer, Spinner } from '@nextui-org/react';
import React, { useEffect, useRef, useState } from 'react';
import { writeText } from '@tauri-apps/api/clipboard';
import { HiOutlineVolumeUp, HiTranslate } from 'react-icons/hi';
import { appWindow } from '@tauri-apps/api/window';
import toast, { Toaster } from 'react-hot-toast';
import { listen } from '@tauri-apps/api/event';
import { MdContentCopy, MdSmartButton, MdAddAPhoto, MdImageSearch, MdClose } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { LuDelete } from 'react-icons/lu';
import { invoke } from '@tauri-apps/api';
import { atom, useAtom, useSetAtom } from 'jotai';
import { nanoid } from 'nanoid';

import { useConfig, useSyncAtom, useVoice, useToastStyle } from '../../../../hooks';
import * as systemOcr from '../../../../services/recognize/system';
import detect from '../../../../utils/lang_detect';

export const sourceTextAtom = atom('');
export const draftTextAtom = atom('');
export const detectLanguageAtom = atom('');
export const attachedImagesAtom = atom([]);
export const visionRequestAtom = atom(0);

let sourceTextChangeTimer = null;

export default function SourceArea(props) {
    const { pinWindow } = props;
    const [appFontSize] = useConfig('app_font_size', 16);
    const [sourceText, setSourceText, syncSourceText] = useSyncAtom(sourceTextAtom);
    const setDraftText = useSetAtom(draftTextAtom);
    const [detectLanguage, setDetectLanguage] = useAtom(detectLanguageAtom);
    const [attachedImages, setAttachedImages] = useAtom(attachedImagesAtom);
    const setVisionRequest = useSetAtom(visionRequestAtom);

    const [incrementalTranslate] = useConfig('incremental_translate', false);
    const [dynamicTranslate] = useConfig('dynamic_translate', false);
    const [deleteNewline] = useConfig('translate_delete_newline', false);
    const [recognizeLanguage] = useConfig('recognize_language', 'auto');
    const [screenshotAutoTranslate] = useConfig('screenshot_auto_translate', false);
    const [hideWindow] = useConfig('translate_hide_window', false);
    const [hideSource] = useConfig('hide_source', false);

    const [windowType, setWindowType] = useState('[SELECTION_TRANSLATE]');
    const [ocrLoading, setOcrLoading] = useState(false);
    const toastStyle = useToastStyle();
    const { t } = useTranslation();
    const textAreaRef = useRef();
    const sourceTextRef = useRef(sourceText);
    sourceTextRef.current = sourceText;
    const speak = useVoice();

    const updateText = (val) => {
        setSourceText(val);
        setDraftText(val);
    };

    const detect_language = async (text) => {
        const detected = await detect(text);
        setDetectLanguage(detected);
        return detected;
    };

    const runSystemOcrOnCapture = async (forceAppend = false) => {
        const base64 = await invoke('get_base64');
        if (!base64) return;

        // Auto-pin window during screenshot sessions so scrolling chat/docs never closes it
        if (pinWindow) pinWindow();

        const imgItem = { id: nanoid(6), base64 };
        if (forceAppend) {
            setAttachedImages((prev) => [...prev, imgItem]);
        } else {
            setAttachedImages([imgItem]);
            setVisionRequest(0);
            updateText('');
            syncSourceText('');
        }

        setOcrLoading(true);
        try {
            const langKey = recognizeLanguage && recognizeLanguage in systemOcr.Language ? recognizeLanguage : 'auto';
            const raw = await systemOcr.recognize(base64, systemOcr.Language[langKey]);
            let piece = (raw || '').trim();
            if (deleteNewline) {
                piece = piece.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
            }
            const existing = forceAppend ? (sourceTextRef.current || '').trim() : '';
            const combined = existing && piece ? `${existing}\n\n${piece}` : piece || existing;
            updateText(combined);
            if (combined) {
                await detect_language(combined);
                if (!forceAppend && screenshotAutoTranslate) {
                    syncSourceText(combined);
                }
            }
        } catch (e) {
            toast.error(e.toString(), { style: toastStyle });
        } finally {
            setOcrLoading(false);
        }
    };

    const handleNewText = async (text, forceAppend = false) => {
        text = (text || '').trim();
        if (hideWindow && !forceAppend && text !== '[IMAGE_TRANSLATE]') {
            appWindow.hide();
        } else {
            appWindow.show();
            appWindow.setFocus();
        }

        if (text === '[INPUT_TRANSLATE]') {
            setWindowType('[INPUT_TRANSLATE]');
            setDetectLanguage('');
            setAttachedImages([]);
            setVisionRequest(0);
            updateText('');
            syncSourceText('');
        } else if (text === '[IMAGE_TRANSLATE]') {
            setWindowType('[IMAGE_TRANSLATE]');
            await runSystemOcrOnCapture(forceAppend);
        } else {
            setWindowType('[SELECTION_TRANSLATE]');
            setAttachedImages([]);
            setVisionRequest(0);
            let newText = text;
            if (deleteNewline) {
                newText = newText.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
            }
            const existing = (sourceTextRef.current || '').trim();
            const combined = incrementalTranslate && existing ? `${existing}\n\n${newText}` : newText;
            updateText(combined);
            detect_language(combined).then(() => syncSourceText(combined));
        }
    };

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
            screenshotAutoTranslate !== null &&
            hideWindow !== null
        ) {
            initializedRef.current = true;
            invoke('get_text').then((v) => {
                handleNewTextRef.current(v, false);
            });
        }
    }, [deleteNewline, incrementalTranslate, recognizeLanguage, screenshotAutoTranslate, hideWindow]);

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

    const changeSourceText = (text) => {
        setDetectLanguage('');
        updateText(text);
        if (dynamicTranslate) {
            if (sourceTextChangeTimer) {
                clearTimeout(sourceTextChangeTimer);
            }
            sourceTextChangeTimer = setTimeout(() => {
                detect_language(text).then(() => syncSourceText(text));
            }, 1000);
        }
    };

    const triggerAppendScreenshot = () => {
        if (pinWindow) pinWindow();
        invoke('ocr_append_screenshot', { callerLabel: 'translate' });
    };

    const removeImage = (id) => {
        setAttachedImages((prev) => {
            const next = prev.filter((item) => item.id !== id);
            if (next.length === 0) {
                setVisionRequest(0);
            }
            return next;
        });
    };

    const hideThisCard =
        hideSource && windowType !== '[INPUT_TRANSLATE]' && windowType !== '[IMAGE_TRANSLATE]' && attachedImages.length === 0;

    return (
        <div className={hideThisCard ? 'hidden' : ''}>
            <Card shadow='none' className='bg-content1 rounded-[10px] mt-[1px] pb-0'>
                <Toaster />
                {attachedImages.length > 0 && (
                    <div className='px-[10px] pt-[8px] flex items-center gap-2 overflow-x-auto'>
                        {attachedImages.map((img, idx) => (
                            <div
                                key={img.id}
                                className='relative group shrink-0 h-[44px] w-[64px] rounded-[6px] overflow-hidden border border-default-200 bg-content2'
                            >
                                <img
                                    src={'data:image/png;base64,' + img.base64}
                                    alt={`screenshot-${idx + 1}`}
                                    className='h-full w-full object-cover'
                                    draggable={false}
                                />
                                <span className='absolute left-0.5 bottom-0.5 bg-black/60 text-white text-[10px] px-1 rounded'>
                                    {idx + 1}
                                </span>
                                <button
                                    type='button'
                                    onClick={() => removeImage(img.id)}
                                    className='absolute right-0.5 top-0.5 bg-black/65 hover:bg-danger text-white rounded-full p-0.5 leading-none'
                                >
                                    <MdClose className='text-[11px]' />
                                </button>
                            </div>
                        ))}
                        <Tooltip content={t('translate.append_screenshot')}>
                            <Button
                                size='sm'
                                variant='flat'
                                isIconOnly
                                className='h-[44px] w-[44px] shrink-0'
                                isLoading={ocrLoading}
                                onPress={triggerAppendScreenshot}
                            >
                                <MdAddAPhoto className='text-[18px]' />
                            </Button>
                        </Tooltip>
                    </div>
                )}

                <CardBody className='bg-content1 p-[12px] pb-0 max-h-[38vh] overflow-y-auto'>
                    <textarea
                        autoFocus
                        ref={textAreaRef}
                        style={{ fontSize: `${appFontSize}px` }}
                        placeholder={attachedImages.length > 0 ? t('translate.ocr_edit_placeholder') : ''}
                        className='bg-content1 h-full resize-none outline-none'
                        value={sourceText}
                        onKeyDown={keyDown}
                        onChange={(e) => changeSourceText(e.target.value)}
                    />
                </CardBody>

                <CardFooter className='bg-content1 rounded-none rounded-b-[10px] flex justify-between items-center px-[10px] py-[5px] gap-1'>
                    <div className='flex items-center justify-start min-w-0'>
                        <ButtonGroup className='mr-[4px]'>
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
                                        updateText(newText);
                                        detect_language(newText);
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
                                    onPress={triggerAppendScreenshot}
                                >
                                    <MdAddAPhoto className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('common.clear')}>
                                <Button
                                    variant='light'
                                    size='sm'
                                    isIconOnly
                                    isDisabled={sourceText === '' && attachedImages.length === 0}
                                    onPress={() => {
                                        updateText('');
                                        syncSourceText('');
                                        setAttachedImages([]);
                                        setVisionRequest(0);
                                        setDetectLanguage('');
                                    }}
                                >
                                    <LuDelete className='text-[16px]' />
                                </Button>
                            </Tooltip>
                        </ButtonGroup>
                        {ocrLoading ? (
                            <Spinner size='sm' />
                        ) : (
                            detectLanguage !== '' && (
                                <Chip size='sm' color='secondary' variant='dot' className='my-auto'>
                                    {t(`languages.${detectLanguage}`)}
                                </Chip>
                            )
                        )}
                    </div>
                    <div className='flex items-center gap-1 shrink-0'>
                        {attachedImages.length > 0 && (
                            <Tooltip content={t('translate.vision_analyze_tip')}>
                                <Button
                                    size='sm'
                                    color='secondary'
                                    variant='flat'
                                    className='h-[26px] min-w-0 px-2 text-[12px]'
                                    startContent={<MdImageSearch className='text-[15px]' />}
                                    onPress={() => setVisionRequest((n) => n + 1)}
                                >
                                    {t('translate.vision_analyze')}
                                </Button>
                            </Tooltip>
                        )}
                        <Tooltip content={t('translate.translate')}>
                            <Button
                                size='sm'
                                color='primary'
                                variant='flat'
                                className='h-[26px] min-w-0 px-2 text-[12px]'
                                startContent={<HiTranslate className='text-[15px]' />}
                                isDisabled={sourceText.trim() === ''}
                                onPress={() => {
                                    detect_language(sourceText).then(() => syncSourceText(sourceText));
                                }}
                            >
                                {t('translate.translate')}
                            </Button>
                        </Tooltip>
                    </div>
                </CardFooter>
            </Card>
            <Spacer y={2} />
        </div>
    );
}
