import {
    Input,
    Button,
    Switch,
    Textarea,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
} from '@nextui-org/react';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';

import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle } from '../../../hooks';
import { translate } from './index';
import { Language } from './info';
import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { PROMPT_PRESETS_CONFIG_KEY, DEFAULT_PROMPT_PRESETS } from '../../../utils/prompt_presets';

export const defaultRequestArguments = JSON.stringify({
    temperature: 0.1,
});

export function Config(props) {
    const { instanceKey, updateServiceList, onClose } = props;
    const { t } = useTranslation();
    const [promptPresets] = useConfig(PROMPT_PRESETS_CONFIG_KEY, DEFAULT_PROMPT_PRESETS);
    const [openaiConfig, setOpenaiConfig] = useConfig(
        instanceKey,
        {
            [INSTANCE_NAME_CONFIG_KEY]: t('services.translate.openai.title'),
            service: 'openai',
            requestPath: 'https://api.openai.com/v1/chat/completions',
            model: 'gpt-4o-mini',
            apiKey: '',
            stream: true,
            promptPresetId: 'global',
            requestArguments: defaultRequestArguments,
        },
        { sync: false }
    );

    if (openaiConfig) {
        if (openaiConfig.requestArguments === undefined) {
            setOpenaiConfig({
                ...openaiConfig,
                requestArguments: defaultRequestArguments,
            });
        }
        if (openaiConfig.promptPresetId === undefined) {
            setOpenaiConfig({
                ...openaiConfig,
                promptPresetId: 'global',
            });
        }
    }

    const [isLoading, setIsLoading] = useState(false);
    const toastStyle = useToastStyle();

    const safePresets =
        Array.isArray(promptPresets) && promptPresets.length > 0 ? promptPresets : DEFAULT_PROMPT_PRESETS;
    const currentPresetId = openaiConfig?.promptPresetId || 'global';
    const currentPresetLabel =
        currentPresetId === 'global'
            ? t('services.translate.openai.follow_global')
            : safePresets.find((p) => p.id === currentPresetId)?.name || t('services.translate.openai.follow_global');

    return (
        openaiConfig !== null && (
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    setIsLoading(true);
                    translate('hello', Language.auto, Language.zh_cn, { config: openaiConfig }).then(
                        () => {
                            setIsLoading(false);
                            setOpenaiConfig(openaiConfig, true);
                            updateServiceList(instanceKey);
                            onClose();
                        },
                        (err) => {
                            setIsLoading(false);
                            toast.error(t('config.service.test_failed') + ': ' + err.toString(), { style: toastStyle });
                        }
                    );
                }}
            >
                <Toaster />
                <div className='config-item'>
                    <Input
                        label={t('services.instance_name')}
                        labelPlacement='outside-left'
                        value={openaiConfig[INSTANCE_NAME_CONFIG_KEY]}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
                                [INSTANCE_NAME_CONFIG_KEY]: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.translate.openai.service')}</h3>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button variant='bordered'>{t(`services.translate.openai.${openaiConfig.service}`)}</Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            autoFocus='first'
                            aria-label='service'
                            onAction={(key) => {
                                setOpenaiConfig({
                                    ...openaiConfig,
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
                    <Switch
                        isSelected={openaiConfig['stream']}
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
                                stream: value,
                            });
                        }}
                        classNames={{
                            base: 'flex flex-row-reverse justify-between w-full max-w-full',
                        }}
                    >
                        {t('services.translate.openai.stream')}
                    </Switch>
                </div>
                <div className='config-item'>
                    <Input
                        label={t('services.translate.openai.request_path')}
                        labelPlacement='outside-left'
                        placeholder='https://api.deepseek.com/v1'
                        value={openaiConfig['requestPath']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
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
                        value={openaiConfig['apiKey']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
                                apiKey: value,
                            });
                        }}
                    />
                </div>
                <div className={`config-item ${openaiConfig.service === 'azure' && 'hidden'}`}>
                    <Input
                        label={t('services.translate.openai.model')}
                        labelPlacement='outside-left'
                        placeholder='deepseek-chat / gpt-4o-mini / qwen-turbo'
                        value={openaiConfig['model']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[55%]',
                        }}
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
                                model: value,
                            });
                        }}
                    />
                </div>

                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.translate.openai.default_prompt')}</h3>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button variant='bordered'>{currentPresetLabel}</Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label='default prompt preset'
                            onAction={(key) => {
                                setOpenaiConfig({
                                    ...openaiConfig,
                                    promptPresetId: key,
                                });
                            }}
                        >
                            <DropdownItem key='global'>{t('services.translate.openai.follow_global')}</DropdownItem>
                            {safePresets.map((preset) => (
                                <DropdownItem key={preset.id}>{preset.name}</DropdownItem>
                            ))}
                        </DropdownMenu>
                    </Dropdown>
                </div>
                <p className='text-[11px] text-default-500 mb-3'>{t('services.translate.openai.prompt_manage_hint')}</p>

                <h3 className='my-auto mb-1'>Request Arguments</h3>
                <div className='config-item'>
                    <Textarea
                        label=''
                        labelPlacement='outside'
                        variant='faded'
                        value={openaiConfig['requestArguments']}
                        placeholder='{"temperature": 0.1}'
                        onValueChange={(value) => {
                            setOpenaiConfig({
                                ...openaiConfig,
                                requestArguments: value,
                            });
                        }}
                    />
                </div>
                <br />
                <Button
                    type='submit'
                    isLoading={isLoading}
                    fullWidth
                    color='primary'
                >
                    {t('common.save')}
                </Button>
            </form>
        )
    );
}
