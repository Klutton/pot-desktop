import { Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Button } from '@nextui-org/react';
import { atom, useAtom, useSetAtom, useAtomValue } from 'jotai';
import { invoke } from '@tauri-apps/api/tauri';
import { useTranslation } from 'react-i18next';
import { HiTranslate } from 'react-icons/hi';
import { GiCycle } from 'react-icons/gi';
import { MdAddAPhoto } from 'react-icons/md';
import React, { useEffect } from 'react';
import { nanoid } from 'nanoid';
import * as builtinService from '../../../services/recognize';
import { languageList } from '../../../utils/language';
import { useConfig } from '../../../hooks';
import { textAtom } from '../TextArea';
import { osType } from '../../../utils/env';
import { getServiceName, INSTANCE_NAME_CONFIG_KEY, getDisplayInstanceName } from '../../../utils/service_instance';

export const currentServiceInstanceKeyAtom = atom();
export const languageAtom = atom();
export const recognizeFlagAtom = atom();

export default function ControlArea(props) {
    const { serviceInstanceConfigMap, serviceInstanceList, pinWindow } = props;
    const [recognizeLanguage] = useConfig('recognize_language', 'auto');
    const setRecognizeFlag = useSetAtom(recognizeFlagAtom);
    const [currentServiceInstanceKey, setCurrentServiceInstanceKey] = useAtom(currentServiceInstanceKeyAtom);
    const [language, setLanguage] = useAtom(languageAtom);
    const text = useAtomValue(textAtom);
    const { t } = useTranslation();

    function getInstanceName(instanceKey, serviceNameSupplier) {
        const instanceConfig = serviceInstanceConfigMap[instanceKey] ?? {};
        return getDisplayInstanceName(instanceConfig[INSTANCE_NAME_CONFIG_KEY], serviceNameSupplier);
    }

    function getIcon(instanceKey) {
        const svcName = getServiceName(instanceKey);
        const icon = builtinService[svcName]?.info?.icon;
        return icon === 'system' ? `logo/${osType}.svg` : icon;
    }

    useEffect(() => {
        if (serviceInstanceList && serviceInstanceList.length > 0) {
            setCurrentServiceInstanceKey(serviceInstanceList[0]);
        }
        if (recognizeLanguage) {
            setLanguage(recognizeLanguage);
        }
    }, [serviceInstanceList, recognizeLanguage]);

    return (
        <div className='flex justify-between px-[12px] h-full'>
            {currentServiceInstanceKey && builtinService[getServiceName(currentServiceInstanceKey)] && (
                <Dropdown>
                    <DropdownTrigger>
                        <Button
                            className='my-auto'
                            variant='bordered'
                            size='sm'
                            startContent={
                                <img className='h-[16px] w-[16px] my-auto' src={getIcon(currentServiceInstanceKey)} />
                            }
                        >
                            {getInstanceName(currentServiceInstanceKey, () =>
                                t(`services.recognize.${getServiceName(currentServiceInstanceKey)}.title`)
                            )}
                        </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                        aria-label='service name'
                        className='max-h-[70vh] overflow-y-auto'
                        onAction={(key) => setCurrentServiceInstanceKey(key)}
                    >
                        {serviceInstanceList.map((instanceKey) => {
                            const svcName = getServiceName(instanceKey);
                            if (!builtinService[svcName]) return null;
                            return (
                                <DropdownItem
                                    key={instanceKey}
                                    startContent={
                                        <img className='h-[16px] w-[16px] my-auto' src={getIcon(instanceKey)} />
                                    }
                                >
                                    {getInstanceName(instanceKey, () => t(`services.recognize.${svcName}.title`))}
                                </DropdownItem>
                            );
                        })}
                    </DropdownMenu>
                </Dropdown>
            )}
            {language && (
                <Dropdown>
                    <DropdownTrigger>
                        <Button className='my-auto' variant='bordered' size='sm'>
                            {t(`languages.${language}`)}
                        </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                        aria-label='language'
                        className='max-h-[70vh] overflow-y-auto'
                        onAction={(key) => setLanguage(key)}
                    >
                        <DropdownItem key='auto'>{t('languages.auto')}</DropdownItem>
                        {languageList.map((name) => (
                            <DropdownItem key={name}>{t(`languages.${name}`)}</DropdownItem>
                        ))}
                    </DropdownMenu>
                </Dropdown>
            )}
            <Button
                variant='flat'
                color='secondary'
                size='sm'
                className='my-auto'
                startContent={<GiCycle className='text-[16px]' />}
                onPress={() => setRecognizeFlag(nanoid())}
            >
                {t('recognize.recognize')}
            </Button>
            <Button
                variant='flat'
                color='success'
                size='sm'
                className='my-auto'
                startContent={<MdAddAPhoto className='text-[16px]' />}
                onPress={() => {
                    if (pinWindow) pinWindow();
                    invoke('ocr_append_screenshot', { callerLabel: 'recognize' });
                }}
            >
                {t('recognize.append_screenshot')}
            </Button>
            <Button
                variant='flat'
                color='primary'
                size='sm'
                className='my-auto'
                startContent={<HiTranslate className='text-[16px]' />}
                onPress={async () => {
                    if (text) {
                        await invoke('text_translate_cmd', { text });
                    }
                }}
            >
                {t('recognize.translate')}
            </Button>
        </div>
    );
}
