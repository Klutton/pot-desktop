import {
    Card,
    CardBody,
    CardHeader,
    CardFooter,
    Button,
    ButtonGroup,
    Dropdown,
    DropdownItem,
    DropdownMenu,
    DropdownTrigger,
    Tooltip,
} from '@nextui-org/react';
import { BiCollapseVertical, BiExpandVertical } from 'react-icons/bi';
import { sendNotification } from '@tauri-apps/api/notification';
import { open as openExternal } from '@tauri-apps/api/shell';
import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { writeText } from '@tauri-apps/api/clipboard';
import PulseLoader from 'react-spinners/PulseLoader';
import { TbTransformFilled } from 'react-icons/tb';
import { HiOutlineVolumeUp } from 'react-icons/hi';
import { semanticColors } from '@nextui-org/theme';
import toast, { Toaster } from 'react-hot-toast';
import { MdContentCopy } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import Database from 'tauri-plugin-sql-api';
import { GiCycle } from 'react-icons/gi';
import { useTheme } from 'next-themes';
import { useAtomValue } from 'jotai';
import { nanoid } from 'nanoid';
import { useSpring, animated } from '@react-spring/web';
import useMeasure from 'react-use-measure';

import * as builtinCollectionServices from '../../../../services/collection';
import { sourceLanguageAtom, targetLanguageAtom } from '../LanguageArea';
import { useConfig, useToastStyle, useVoice } from '../../../../hooks';
import { sourceTextAtom, detectLanguageAtom } from '../SourceArea';
import * as builtinServices from '../../../../services/translate';
import { store } from '../../../../utils/store';
import { info, error as logError } from 'tauri-plugin-log-api';
import {
    INSTANCE_NAME_CONFIG_KEY,
    getDisplayInstanceName,
    getServiceName,
    whetherAvailableService,
} from '../../../../utils/service_instance';
import {
    PROMPT_PRESETS_CONFIG_KEY,
    ACTIVE_PROMPT_CONFIG_KEY,
    DEFAULT_PROMPT_PRESETS,
    resolvePromptPreset,
} from '../../../../utils/prompt_presets';

let translateID = [];

export default function TargetArea(props) {
    const { index, name, translateServiceInstanceList, serviceInstanceConfigMap, ...drag } = props;

    const [currentTranslateServiceInstanceKey, setCurrentTranslateServiceInstanceKey] = useState(name);
    function getInstanceName(instanceKey, serviceNameSupplier) {
        const instanceConfig = serviceInstanceConfigMap[instanceKey] ?? {};
        return getDisplayInstanceName(instanceConfig[INSTANCE_NAME_CONFIG_KEY], serviceNameSupplier);
    }

    const [appFontSize] = useConfig('app_font_size', 16);
    const [collectionServiceList] = useConfig('collection_service_list', []);
    const [translateSecondLanguage] = useConfig('translate_second_language', 'en');
    const [historyDisable] = useConfig('history_disable', false);
    const [promptPresets] = useConfig(PROMPT_PRESETS_CONFIG_KEY, DEFAULT_PROMPT_PRESETS);
    const [activePromptId, setActivePromptId] = useConfig(ACTIVE_PROMPT_CONFIG_KEY, 'academic');
    const [localPromptId, setLocalPromptId] = useState(null);

    const [isLoading, setIsLoading] = useState(false);
    const [hide, setHide] = useState(true);

    const [result, setResult] = useState('');
    const [error, setError] = useState('');

    const sourceText = useAtomValue(sourceTextAtom);
    const sourceLanguage = useAtomValue(sourceLanguageAtom);
    const targetLanguage = useAtomValue(targetLanguageAtom);
    const [autoCopy] = useConfig('translate_auto_copy', 'disable');
    const [hideWindow] = useConfig('translate_hide_window', false);

    const detectLanguage = useAtomValue(detectLanguageAtom);
    const { t } = useTranslation();
    const toastStyle = useToastStyle();
    const speak = useVoice();
    const theme = useTheme();

    const currentServiceName = getServiceName(currentTranslateServiceInstanceKey);
    const isLlmService = currentServiceName === 'openai';
    const currentInstanceConfig = serviceInstanceConfigMap[currentTranslateServiceInstanceKey] ?? {};
    const pinnedPromptId =
        currentInstanceConfig.promptPresetId && currentInstanceConfig.promptPresetId !== 'global'
            ? currentInstanceConfig.promptPresetId
            : null;
    const safePresets =
        Array.isArray(promptPresets) && promptPresets.length > 0 ? promptPresets : DEFAULT_PROMPT_PRESETS;
    const effectivePromptId = localPromptId ?? pinnedPromptId ?? activePromptId;
    const activePreset = resolvePromptPreset(safePresets, effectivePromptId);
    const llmPromptReady = !isLlmService || (promptPresets !== null && activePromptId !== null);
    const llmPromptDep = isLlmService ? activePreset.id : '';

    useEffect(() => {
        if (error) {
            logError(`[${currentTranslateServiceInstanceKey}] happened error: ` + error);
        }
    }, [error]);

    useEffect(() => {
        setResult('');
        setError('');
        if (
            sourceText.trim() !== '' &&
            sourceLanguage &&
            targetLanguage &&
            autoCopy !== null &&
            hideWindow !== null &&
            llmPromptReady
        ) {
            if (autoCopy === 'source') {
                writeText(sourceText).then(() => {
                    if (hideWindow) {
                        sendNotification({ title: t('common.write_clipboard'), body: sourceText });
                    }
                });
            }
            translate();
        }
    }, [
        sourceText,
        sourceLanguage,
        targetLanguage,
        autoCopy,
        hideWindow,
        currentTranslateServiceInstanceKey,
        llmPromptReady,
        llmPromptDep,
    ]);

    const addToHistory = async (text, source, target, serviceInstanceKey, resultVal) => {
        const serialized = typeof resultVal === 'string' ? resultVal : JSON.stringify(resultVal);
        const db = await Database.load('sqlite:history.db');
        await db
            .execute(
                'INSERT into history (text, source, target, service, result, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
                [text, source, target, serviceInstanceKey, serialized, Date.now()]
            )
            .then(
                () => db.close(),
                () => {
                    db.execute(
                        'CREATE TABLE history(id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL,source TEXT NOT NULL,target TEXT NOT NULL,service TEXT NOT NULL, result TEXT NOT NULL,timestamp INTEGER NOT NULL)'
                    ).then(() => {
                        db.close();
                        addToHistory(text, source, target, serviceInstanceKey, resultVal);
                    });
                }
            );
    };

    function invokeOnce(fn) {
        let isInvoke = false;
        return (...args) => {
            if (!isInvoke) {
                fn(...args);
                isInvoke = true;
            }
        };
    }

    const translate = async () => {
        const id = nanoid();
        translateID[index] = id;

        const translateServiceName = getServiceName(currentTranslateServiceInstanceKey);
        const service = builtinServices[translateServiceName];
        if (!service) {
            setError('Service not available');
            return;
        }

        const LanguageEnum = service.Language;
        if (sourceLanguage in LanguageEnum && targetLanguage in LanguageEnum) {
            const keepTargetLang =
                translateServiceName === 'openai' && (Boolean(activePreset.keepTargetLanguage) || activePreset.id === 'joke');
            let newTargetLanguage = targetLanguage;
            if (!keepTargetLang && sourceLanguage === 'auto' && targetLanguage === detectLanguage) {
                newTargetLanguage = translateSecondLanguage;
            }
            setIsLoading(true);
            setHide(true);
            const instanceConfig = serviceInstanceConfigMap[currentTranslateServiceInstanceKey] ?? {};
            const setHideOnce = invokeOnce(setHide);
            service
                .translate(sourceText.trim(), LanguageEnum[sourceLanguage], LanguageEnum[newTargetLanguage], {
                    config: instanceConfig,
                    detect: detectLanguage,
                    promptList: translateServiceName === 'openai' ? activePreset.promptList : undefined,
                    setResult: (v) => {
                        if (translateID[index] !== id) return;
                        setResult(v);
                        setHideOnce(false);
                    },
                })
                .then(
                    (v) => {
                        info(`[${currentTranslateServiceInstanceKey}] resolve`);
                        if (translateID[index] !== id) return;
                        const cleaned = typeof v === 'string' ? v.trim() : v;
                        setResult(cleaned);
                        setIsLoading(false);
                        if (cleaned !== '') {
                            setHideOnce(false);
                        }
                        if (!historyDisable) {
                            addToHistory(
                                sourceText.trim(),
                                detectLanguage || sourceLanguage,
                                newTargetLanguage,
                                translateServiceName,
                                cleaned
                            );
                        }
                        if (index === 0 && typeof cleaned === 'string') {
                            switch (autoCopy) {
                                case 'target':
                                    writeText(cleaned).then(() => {
                                        if (hideWindow) {
                                            sendNotification({ title: t('common.write_clipboard'), body: cleaned });
                                        }
                                    });
                                    break;
                                case 'source_target':
                                    writeText(sourceText.trim() + '\n\n' + cleaned).then(() => {
                                        if (hideWindow) {
                                            sendNotification({
                                                title: t('common.write_clipboard'),
                                                body: sourceText.trim() + '\n\n' + cleaned,
                                            });
                                        }
                                    });
                                    break;
                                default:
                                    break;
                            }
                        }
                    },
                    (e) => {
                        info(`[${currentTranslateServiceInstanceKey}] reject: ` + e);
                        if (translateID[index] !== id) return;
                        setError(e.toString());
                        setIsLoading(false);
                        setHide(false);
                    }
                );
        } else {
            setError('Language not supported');
            setHide(false);
        }
    };

    const handleSpeak = () => {
        const keepTargetLang = isLlmService && (Boolean(activePreset.keepTargetLanguage) || activePreset.id === 'joke');
        let speakLang = targetLanguage;
        if (!keepTargetLang && sourceLanguage === 'auto' && targetLanguage === detectLanguage) {
            speakLang = translateSecondLanguage;
        }
        speak(result, speakLang);
    };

    const [boundRef, bounds] = useMeasure({ scroll: true });
    const springs = useSpring({
        from: { height: 0 },
        to: { height: hide ? 0 : bounds.height },
    });

    const currentService = builtinServices[currentServiceName];
    if (!currentService) return null;

    return (
        <Card shadow='none' className='rounded-[10px]'>
            <Toaster />
            <CardHeader
                className={`flex justify-between py-1 px-0 bg-content2 h-[30px] ${hide ? 'rounded-[10px]' : 'rounded-t-[10px]'}`}
                {...drag}
            >
                <div className='flex items-center min-w-0'>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button
                                size='sm'
                                variant='solid'
                                className='bg-transparent px-2 min-w-0'
                                startContent={<img src={currentService.info.icon} className='h-[18px] my-auto shrink-0' />}
                            >
                                <div className='my-auto truncate max-w-[110px]'>
                                    {getInstanceName(currentTranslateServiceInstanceKey, () =>
                                        t(`services.translate.${currentServiceName}.title`)
                                    )}
                                </div>
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label='translate service'
                            className='max-h-[40vh] overflow-y-auto'
                            onAction={(key) => {
                                setLocalPromptId(null);
                                setCurrentTranslateServiceInstanceKey(key);
                            }}
                        >
                            {translateServiceInstanceList.map((instanceKey) => {
                                const svcName = getServiceName(instanceKey);
                                const svc = builtinServices[svcName];
                                if (!svc) return null;
                                return (
                                    <DropdownItem
                                        key={instanceKey}
                                        startContent={<img src={svc.info.icon} className='h-[20px] my-auto' />}
                                    >
                                        <div className='my-auto'>
                                            {getInstanceName(instanceKey, () =>
                                                t(`services.translate.${svcName}.title`)
                                            )}
                                        </div>
                                    </DropdownItem>
                                );
                            })}
                        </DropdownMenu>
                    </Dropdown>

                    {isLlmService && (
                        <Dropdown>
                            <DropdownTrigger>
                                <Button
                                    size='sm'
                                    variant='flat'
                                    color='primary'
                                    className='h-[22px] min-w-0 px-2 text-[11px] ml-1'
                                >
                                    {activePreset.name}
                                </Button>
                            </DropdownTrigger>
                            <DropdownMenu
                                aria-label='prompt preset'
                                selectionMode='single'
                                selectedKeys={new Set([activePreset.id])}
                                className='max-h-[40vh] overflow-y-auto'
                                onAction={(key) => {
                                    setLocalPromptId(key);
                                    if (!pinnedPromptId) {
                                        setActivePromptId(key, true);
                                        store.set(ACTIVE_PROMPT_CONFIG_KEY, key).then(() => store.save());
                                    }
                                }}
                            >
                                {safePresets.map((preset) => (
                                    <DropdownItem key={preset.id}>{preset.name}</DropdownItem>
                                ))}
                            </DropdownMenu>
                        </Dropdown>
                    )}

                    <PulseLoader
                        loading={isLoading}
                        color={theme === 'dark' ? semanticColors.dark.default[500] : semanticColors.light.default[500]}
                        size={7}
                        cssOverride={{
                            display: 'inline-block',
                            margin: 'auto',
                            marginLeft: '10px',
                        }}
                    />
                </div>
                <div className='flex'>
                    <Button
                        size='sm'
                        isIconOnly
                        variant='light'
                        className='h-[20px] w-[20px]'
                        onPress={() => setHide(!hide)}
                    >
                        {hide ? (
                            <BiExpandVertical className='text-[16px]' />
                        ) : (
                            <BiCollapseVertical className='text-[16px]' />
                        )}
                    </Button>
                </div>
            </CardHeader>
            <animated.div style={{ ...springs }}>
                <div ref={boundRef}>
                    <CardBody className={`p-[12px] pb-0 ${hide && 'h-0 p-0'}`}>
                        {typeof result === 'string' ? (
                            result !== '' && (
                                <div
                                    className='pot-markdown select-text cursor-text'
                                    style={{ fontSize: `${appFontSize}px` }}
                                >
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm, remarkBreaks]}
                                        components={{
                                            a: ({ href, children }) => (
                                                <a
                                                    href={href}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        if (href) {
                                                            openExternal(href);
                                                        }
                                                    }}
                                                >
                                                    {children}
                                                </a>
                                            ),
                                        }}
                                    >
                                        {result}
                                    </ReactMarkdown>
                                </div>
                            )
                        ) : (
                            <div>
                                {result['pronunciations'] &&
                                    result['pronunciations'].map((pronunciation, idx) => (
                                        <div key={idx}>
                                            {pronunciation['region'] && (
                                                <span className={`text-[${appFontSize}px] mr-[12px] text-default-500`}>
                                                    {pronunciation['region']}
                                                </span>
                                            )}
                                            {pronunciation['symbol'] && (
                                                <span className={`text-[${appFontSize}px] mr-[12px] text-default-500`}>
                                                    {pronunciation['symbol']}
                                                </span>
                                            )}
                                            {pronunciation['voice'] && pronunciation['voice'] !== '' && (
                                                <HiOutlineVolumeUp
                                                    className={`text-[${appFontSize}px] inline-block my-auto cursor-pointer`}
                                                    onClick={() => speak(pronunciation['voice'])}
                                                />
                                            )}
                                        </div>
                                    ))}
                                {result['explanations'] &&
                                    result['explanations'].map((explanations, idx) => (
                                        <div key={idx}>
                                            {explanations['explains'] &&
                                                explanations['explains'].map((explain, eIdx) => (
                                                    <span key={eIdx}>
                                                        {eIdx === 0 ? (
                                                            <>
                                                                <span
                                                                    className={`text-[${appFontSize - 2}px] text-default-500 mr-[12px]`}
                                                                >
                                                                    {explanations['trait']}
                                                                </span>
                                                                <span
                                                                    className={`font-bold text-[${appFontSize}px] select-text`}
                                                                >
                                                                    {explain}
                                                                </span>
                                                                <br />
                                                            </>
                                                        ) : (
                                                            <span
                                                                className={`text-[${appFontSize - 2}px] text-default-500 select-text mr-1`}
                                                            >
                                                                {explain}
                                                            </span>
                                                        )}
                                                    </span>
                                                ))}
                                        </div>
                                    ))}
                                <br />
                                {result['associations'] &&
                                    result['associations'].map((association, idx) => (
                                        <div key={idx}>
                                            <span className={`text-[${appFontSize}px] text-default-500`}>
                                                {association}
                                            </span>
                                        </div>
                                    ))}
                                {result['sentence'] &&
                                    result['sentence'].map((sentence, sIdx) => (
                                        <div key={sIdx}>
                                            <span className={`text-[${appFontSize - 2}px] mr-[12px]`}>{sIdx + 1}.</span>
                                            {sentence['source'] && (
                                                <span
                                                    className={`text-[${appFontSize}px] select-text`}
                                                    dangerouslySetInnerHTML={{ __html: sentence['source'] }}
                                                />
                                            )}
                                            {sentence['target'] && (
                                                <div
                                                    className={`text-[${appFontSize}px] select-text text-default-500`}
                                                    dangerouslySetInnerHTML={{ __html: sentence['target'] }}
                                                />
                                            )}
                                        </div>
                                    ))}
                            </div>
                        )}
                        {error !== '' &&
                            error.split('\n').map((v, idx) => (
                                <p key={idx} className='text-red-500' style={{ fontSize: `${appFontSize}px` }}>
                                    {v}
                                </p>
                            ))}
                    </CardBody>
                    <CardFooter
                        className={`bg-content1 rounded-none rounded-b-[10px] flex px-[12px] p-[5px] ${hide && 'hidden'}`}
                    >
                        <ButtonGroup>
                            <Tooltip content={t('translate.speak')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    isDisabled={typeof result !== 'string' || result === ''}
                                    onPress={() => {
                                        try {
                                            handleSpeak();
                                        } catch (e) {
                                            toast.error(e.toString(), { style: toastStyle });
                                        }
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
                                    isDisabled={typeof result !== 'string' || result === ''}
                                    onPress={() => writeText(result)}
                                >
                                    <MdContentCopy className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.translate_back')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    isDisabled={typeof result !== 'string' || result === ''}
                                    onPress={async () => {
                                        setError('');
                                        const newTargetLanguage =
                                            sourceLanguage === 'auto' ? detectLanguage : sourceLanguage;
                                        const newSourceLanguage = sourceLanguage === 'auto' ? 'auto' : targetLanguage;
                                        const LanguageEnum = currentService.Language;
                                        if (newSourceLanguage in LanguageEnum && newTargetLanguage in LanguageEnum) {
                                            setIsLoading(true);
                                            setHide(true);
                                            const instanceConfig =
                                                serviceInstanceConfigMap[currentTranslateServiceInstanceKey] ?? {};
                                            const setHideOnce = invokeOnce(setHide);
                                            const backPromptList = isLlmService
                                                ? (activePreset.id === 'dict'
                                                      ? resolvePromptPreset(safePresets, 'daily')
                                                      : activePreset
                                                  ).promptList
                                                : undefined;
                                            currentService
                                                .translate(
                                                    result.trim(),
                                                    LanguageEnum[newSourceLanguage],
                                                    LanguageEnum[newTargetLanguage],
                                                    {
                                                        config: instanceConfig,
                                                        detect: newSourceLanguage,
                                                        promptList: backPromptList,
                                                        setResult: (v) => {
                                                            setResult(v);
                                                            setHideOnce(false);
                                                        },
                                                    }
                                                )
                                                .then(
                                                    (v) => {
                                                        setResult(v === result ? v + ' ' : v.trim());
                                                        setIsLoading(false);
                                                        if (v !== '') setHideOnce(false);
                                                    },
                                                    (e) => {
                                                        setError(e.toString());
                                                        setIsLoading(false);
                                                        setHide(false);
                                                    }
                                                );
                                        } else {
                                            setError('Language not supported');
                                        }
                                    }}
                                >
                                    <TbTransformFilled className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.retry')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    className={`${error === '' && 'hidden'}`}
                                    onPress={() => {
                                        setError('');
                                        setResult('');
                                        translate();
                                    }}
                                >
                                    <GiCycle className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            {collectionServiceList &&
                                collectionServiceList
                                    .filter((k) => whetherAvailableService(k, builtinCollectionServices))
                                    .map((collectionKey) => (
                                        <Button
                                            key={collectionKey}
                                            isIconOnly
                                            variant='light'
                                            size='sm'
                                            onPress={async () => {
                                                const instanceConfig = serviceInstanceConfigMap[collectionKey] ?? {};
                                                builtinCollectionServices[getServiceName(collectionKey)]
                                                    .collection(sourceText, result, { config: instanceConfig })
                                                    .then(
                                                        () => {
                                                            toast.success(t('translate.add_collection_success'), {
                                                                style: toastStyle,
                                                            });
                                                        },
                                                        (e) => {
                                                            toast.error(e.toString(), { style: toastStyle });
                                                        }
                                                    );
                                            }}
                                        >
                                            <img
                                                src={builtinCollectionServices[getServiceName(collectionKey)].info.icon}
                                                className='h-[16px] w-[16px]'
                                            />
                                        </Button>
                                    ))}
                        </ButtonGroup>
                    </CardFooter>
                </div>
            </animated.div>
        </Card>
    );
}
