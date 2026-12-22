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
import React from 'react';

import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle } from '../../../hooks';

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
            stream: true,
            requestArguments: '{"temperature": 0.1}',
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
                    <Switch
                        isSelected={config['stream'] ?? true}
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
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
                        placeholder='gemini-2.5-flash / gpt-4o-mini / qwen2.5-vl-72b-instruct'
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
                <p className='text-[11px] text-default-500 my-2'>
                    {t('services.recognize.openai_vision.usage_hint')}
                </p>
                <h3 className='my-auto mb-1'>Request Arguments</h3>
                <div className='config-item'>
                    <Textarea
                        variant='faded'
                        value={config['requestArguments'] ?? '{"temperature": 0.1}'}
                        placeholder='{"temperature": 0.1}'
                        onValueChange={(value) => {
                            setConfig({
                                ...config,
                                requestArguments: value,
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
