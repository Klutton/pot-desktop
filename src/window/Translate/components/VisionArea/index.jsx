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
    Chip,
} from '@nextui-org/react';
import { BiCollapseVertical, BiExpandVertical } from 'react-icons/bi';
import { open as openExternal } from '@tauri-apps/api/shell';
import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { writeText } from '@tauri-apps/api/clipboard';
import PulseLoader from 'react-spinners/PulseLoader';
import { HiOutlineVolumeUp } from 'react-icons/hi';
import { semanticColors } from '@nextui-org/theme';
import toast, { Toaster } from 'react-hot-toast';
import { MdContentCopy, MdImageSearch } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { GiCycle } from 'react-icons/gi';
import { useTheme } from 'next-themes';
import { useAtomValue } from 'jotai';
import { nanoid } from 'nanoid';

import { sourceLanguageAtom, targetLanguageAtom } from '../LanguageArea';
import { attachedImagesAtom, draftTextAtom, detectLanguageAtom, visionRequestAtom } from '../SourceArea';
import { useConfig, useToastStyle, useVoice } from '../../../../hooks';
import * as visionService from '../../../../services/recognize/openai_vision';
import { store } from '../../../../utils/store';
import {
    INSTANCE_NAME_CONFIG_KEY,
    getDisplayInstanceName,
    getServiceName,
} from '../../../../utils/service_instance';
import {
    PROMPT_PRESETS_CONFIG_KEY,
    ACTIVE_PROMPT_CONFIG_KEY,
    DEFAULT_PROMPT_PRESETS,
    resolvePromptPreset,
} from '../../../../utils/prompt_presets';

let currentVisionReqId = '';

export default function VisionArea(props) {
    const { visionServiceInstanceList, serviceInstanceConfigMap } = props;
    const attachedImages = useAtomValue(attachedImagesAtom);
    const draftText = useAtomValue(draftTextAtom);
    const visionRequest = useAtomValue(visionRequestAtom);
    const sourceLanguage = useAtomValue(sourceLanguageAtom);
    const targetLanguage = useAtomValue(targetLanguageAtom);
    const detectLanguage = useAtomValue(detectLanguageAtom);

    const [appFontSize] = useConfig('app_font_size', 16);
    const [translateSecondLanguage] = useConfig('translate_second_language', 'en');
    const [promptPresets] = useConfig(PROMPT_PRESETS_CONFIG_KEY, DEFAULT_PROMPT_PRESETS);
    const [activePromptId, setActivePromptId] = useConfig(ACTIVE_PROMPT_CONFIG_KEY, 'joke');
    const [localPromptId, setLocalPromptId] = useState(null);
    const [selectedVisionKey, setSelectedVisionKey] = useState('');

    const [isLoading, setIsLoading] = useState(false);
    const [hide, setHide] = useState(false);
    const [result, setResult] = useState('');
    const [error, setError] = useState('');

    const { t } = useTranslation();
    const toastStyle = useToastStyle();
    const speak = useVoice();
    const theme = useTheme();

    const safeVisionList = (visionServiceInstanceList || []).filter((k) => getServiceName(k) === 'openai_vision');
    const activeVisionKey =
        selectedVisionKey && safeVisionList.includes(selectedVisionKey) ? selectedVisionKey : safeVisionList[0] || '';

    const safePresets =
        Array.isArray(promptPresets) && promptPresets.length > 0 ? promptPresets : DEFAULT_PROMPT_PRESETS;
    const activePreset = resolvePromptPreset(safePresets, localPromptId ?? activePromptId);

    const getInstanceName = (key) => {
        const cfg = serviceInstanceConfigMap[key] ?? {};
        return getDisplayInstanceName(cfg[INSTANCE_NAME_CONFIG_KEY], () => t('services.recognize.openai_vision.title'));
    };

    const runVision = async () => {
        if (attachedImages.length === 0) return;
        if (!activeVisionKey) {
            setResult('');
            setError(t('translate.vision_not_configured'));
            setHide(false);
            return;
        }
        const id = nanoid();
        currentVisionReqId = id;
        setResult('');
        setError('');
        setIsLoading(true);
        setHide(false);

        const cfg = serviceInstanceConfigMap[activeVisionKey] ?? {};
        const keepTargetLang = Boolean(activePreset.keepTargetLanguage) || activePreset.id === 'joke';
        let effectiveTargetLang = targetLanguage || 'zh_cn';
        if (!keepTargetLang && (sourceLanguage || 'auto') === 'auto' && effectiveTargetLang === detectLanguage) {
            effectiveTargetLang = translateSecondLanguage || 'en';
        }
        try {
            const output = await visionService.analyzeImages(
                attachedImages.map((item) => item.base64),
                draftText,
                sourceLanguage || 'auto',
                effectiveTargetLang,
                {
                    config: cfg,
                    detect: detectLanguage || 'auto',
                    promptList: activePreset.promptList,
                    setResult: (v) => {
                        if (currentVisionReqId !== id) return;
                        setResult(v);
                    },
                }
            );
            if (currentVisionReqId !== id) return;
            setResult((output || '').trim());
            setIsLoading(false);
        } catch (e) {
            if (currentVisionReqId !== id) return;
            setError(e.toString());
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (visionRequest > 0 && attachedImages.length > 0 && promptPresets !== null && activePromptId !== null) {
            runVision();
        }
    }, [visionRequest, activeVisionKey, activePreset.id, sourceLanguage, targetLanguage]);

    if (visionRequest === 0 || attachedImages.length === 0) {
        return null;
    }

    return (
        <Card shadow='none' className='rounded-[10px] mb-2 border border-secondary/30'>
            <Toaster />
            <CardHeader
                className={`flex justify-between py-1 px-2 bg-secondary/15 h-[32px] ${hide ? 'rounded-[10px]' : 'rounded-t-[10px]'}`}
            >
                <div className='flex items-center gap-1 min-w-0'>
                    <MdImageSearch className='text-[18px] text-secondary shrink-0' />
                    {safeVisionList.length > 1 ? (
                        <Dropdown>
                            <DropdownTrigger>
                                <Button size='sm' variant='light' className='px-1 min-w-0 h-[24px]'>
                                    <span className='truncate max-w-[100px]'>{getInstanceName(activeVisionKey)}</span>
                                </Button>
                            </DropdownTrigger>
                            <DropdownMenu
                                aria-label='vision service'
                                onAction={(key) => setSelectedVisionKey(key)}
                            >
                                {safeVisionList.map((key) => (
                                    <DropdownItem key={key}>{getInstanceName(key)}</DropdownItem>
                                ))}
                            </DropdownMenu>
                        </Dropdown>
                    ) : (
                        <span className='text-xs font-medium truncate max-w-[105px]'>
                            {activeVisionKey ? getInstanceName(activeVisionKey) : t('translate.vision_analyze')}
                        </span>
                    )}

                    <Dropdown>
                        <DropdownTrigger>
                            <Button
                                size='sm'
                                variant='flat'
                                color='secondary'
                                className='h-[22px] min-w-0 px-2 text-[11px]'
                            >
                                {activePreset.name}
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label='vision prompt preset'
                            selectionMode='single'
                            selectedKeys={new Set([activePreset.id])}
                            className='max-h-[40vh] overflow-y-auto'
                            onAction={(key) => {
                                setLocalPromptId(key);
                                setActivePromptId(key, true);
                                store.set(ACTIVE_PROMPT_CONFIG_KEY, key).then(() => store.save());
                            }}
                        >
                            {safePresets.map((preset) => (
                                <DropdownItem key={preset.id}>{preset.name}</DropdownItem>
                            ))}
                        </DropdownMenu>
                    </Dropdown>

                    <Chip size='sm' variant='flat' className='h-[20px] text-[10px] px-1'>
                        {attachedImages.length} {t('translate.images_unit')}
                    </Chip>

                    <PulseLoader
                        loading={isLoading}
                        color={theme === 'dark' ? semanticColors.dark.default[500] : semanticColors.light.default[500]}
                        size={6}
                        cssOverride={{ display: 'inline-block', marginLeft: '6px' }}
                    />
                </div>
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
            </CardHeader>

            {!hide && (
                <>
                    <CardBody className='p-[12px] pb-0'>
                        {result !== '' && (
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
                                                    if (href) openExternal(href);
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
                        )}
                        {error !== '' &&
                            error.split('\n').map((v, idx) => (
                                <p key={idx} className='text-red-500' style={{ fontSize: `${appFontSize}px` }}>
                                    {v}
                                </p>
                            ))}
                    </CardBody>
                    <CardFooter className='bg-content1 rounded-none rounded-b-[10px] flex px-[12px] p-[5px]'>
                        <ButtonGroup>
                            <Tooltip content={t('translate.speak')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    isDisabled={result === ''}
                                    onPress={() => {
                                        try {
                                            speak(result, targetLanguage || 'zh_cn');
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
                                    isDisabled={result === ''}
                                    onPress={() => writeText(result)}
                                >
                                    <MdContentCopy className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.retry')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={runVision}
                                >
                                    <GiCycle className='text-[16px]' />
                                </Button>
                            </Tooltip>
                        </ButtonGroup>
                    </CardFooter>
                </>
            )}
        </Card>
    );
}
