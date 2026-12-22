import {
    Input,
    Button,
    ButtonGroup,
    Textarea,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
} from '@nextui-org/react';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React from 'react';

import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle } from '../../../hooks';

export const OCR_PROMPT_PRESETS = {
    general:
        'Extract all text from this image accurately. Preserve paragraph structure and line breaks where meaningful. Output ONLY the extracted text with no commentary or markdown code fences.',
    academic_latex:
        'Extract all text and mathematical formulas from this academic paper image accurately. Convert inline math to $...$ and display equations to $$...$$ in valid LaTeX. Preserve symbols, subscripts, superscripts, and citations faithfully. Output ONLY the extracted content with no extra explanation.',
    chat_log:
        'Extract this chat screenshot into a clean chronological transcript (format: "Speaker: message", noting reply quotes as "[回复 xxx: ...]"). Ignore badges/levels/UI icons; briefly describe stickers or memes in brackets if relevant. Output ONLY the cleaned transcript.',
};

export function Config(props) {
    const { instanceKey, updateServiceList, onClose } = props;
    const { t } = useTranslation();
    const toastStyle = useToastStyle();
    const [config, setConfig] = useConfig(
        instanceKey,
        {
            [INSTANCE_NAME_CONFIG_KEY]: t('services.recognize.openai_vision.title'),
            service: 'openai',
            requestPath: 'https://api.openai.com/v1/chat/completions',
            model: 'gpt-4o-mini',
            apiKey: '',
            prompt: OCR_PROMPT_PRESETS.academic_latex,
        },
        { sync: false }
    );

    return (
        config !== null && (
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!config.requestPath || !config.requestPath.trim()) {
                        toast.error(t('services.recognize.openai_vision.empty_path'), { style: toastStyle });
                        return;
                    }
                    if (config.service === 'openai' && (!config.model || !config.model.trim())) {
                        toast.error(t('services.recognize.openai_vision.empty_model'), { style: toastStyle });
                        return;
                    }
                    setConfig(config, true);
                    updateServiceList(instanceKey);
                    onClose();
                }}
            >
                <Toaster />
                <div className='config-item'>
                    <Input
                        label={t('services.instance_name')}
                        labelPlacement='outside-left'
                        value={config[INSTANCE_NAME_CONFIG_KEY]}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                [INSTANCE_NAME_CONFIG_KEY]: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.translate.openai.service')}</h3>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button variant='bordered'>{t(`services.translate.openai.${config.service}`)}</Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            autoFocus='first'
                            aria-label='service'
                            onAction={(key) => {
                                setConfig({
                                    ...config,
                                    service: key,
                                });
                            }}
                        >
                            <DropdownItem key='openai'>{t('services.translate.openai.openai')}</DropdownItem>
                            <DropdownItem key='azure'>{t('services.translate.openai.azure')}</DropdownItem>
                        </DropdownMenu>
                    </Dropdown>
                </div>
                <div className='config-item'>
                    <Input
                        label={t('services.translate.openai.request_path')}
                        labelPlacement='outside-left'
                        placeholder='https://api.openai.com/v1'
                        value={config['requestPath']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                requestPath: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <Input
                        label={t('services.translate.openai.api_key')}
                        labelPlacement='outside-left'
                        type='password'
                        placeholder={t('services.translate.openai.api_key_placeholder')}
                        value={config['apiKey']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                apiKey: value,
                            });
                        }}
                    />
                </div>
                <div className={`config-item ${config.service === 'azure' && 'hidden'}`}>
                    <Input
                        label={t('services.translate.openai.model')}
                        labelPlacement='outside-left'
                        placeholder='gpt-4o-mini / qwen2.5-vl-72b-instruct'
                        value={config['model']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                model: value,
                            });
                        }}
                    />
                </div>
                <div className='flex items-center justify-between my-2'>
                    <h3 className='my-auto'>Prompt</h3>
                    <ButtonGroup size='sm' variant='flat'>
                        <Button
                            onPress={() => {
                                setConfig({ ...config, prompt: OCR_PROMPT_PRESETS.academic_latex });
                            }}
                        >
                            {t('services.recognize.openai_vision.preset_latex')}
                        </Button>
                        <Button
                            onPress={() => {
                                setConfig({ ...config, prompt: OCR_PROMPT_PRESETS.general });
                            }}
                        >
                            {t('services.recognize.openai_vision.preset_general')}
                        </Button>
                        <Button
                            onPress={() => {
                                setConfig({ ...config, prompt: OCR_PROMPT_PRESETS.chat_log });
                            }}
                        >
                            {t('services.recognize.openai_vision.preset_chat')}
                        </Button>
                    </ButtonGroup>
                </div>
                <div className='config-item'>
                    <Textarea
                        variant='faded'
                        value={config['prompt']}
                        placeholder='Input Vision OCR Prompt'
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                prompt: value,
                            });
                        }}
                    />
                </div>
                <br />
                <Button
                    type='submit'
                    fullWidth
                    color='primary'
                >
                    {t('common.save')}
                </Button>
            </form>
        )
    );
}
