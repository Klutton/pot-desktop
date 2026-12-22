import { appWindow } from '@tauri-apps/api/window';
import React, { useState, useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Button } from '@nextui-org/react';
import { BsPinFill } from 'react-icons/bs';

import WindowControl from '../../components/WindowControl';
import * as builtinServices from '../../services/recognize';
import { whetherAvailableService } from '../../utils/service_instance';
import { store } from '../../utils/store';
import { osType } from '../../utils/env';
import { useConfig } from '../../hooks';
import ControlArea from './ControlArea';
import ImageArea from './ImageArea';
import TextArea from './TextArea';

let blurTimeout = null;

const listenBlur = () => {
    return listen('tauri://blur', () => {
        if (appWindow.label === 'recognize') {
            if (blurTimeout) clearTimeout(blurTimeout);
            blurTimeout = setTimeout(async () => {
                await appWindow.close();
            }, 50);
        }
    });
};

let unlisten = listenBlur();
const unlistenBlur = () => {
    if (unlisten) {
        const pending = unlisten;
        unlisten = null;
        pending.then((f) => f());
    }
};

void listen('tauri://focus', () => {
    if (blurTimeout) clearTimeout(blurTimeout);
});

export default function Recognize() {
    const [closeOnBlur] = useConfig('recognize_close_on_blur', false);
    const [pined, setPined] = useState(false);
    const [serviceInstanceList] = useConfig('recognize_service_list', ['system']);
    const [serviceInstanceConfigMap, setServiceInstanceConfigMap] = useState(null);

    const pinWindow = () => {
        if (blurTimeout) {
            clearTimeout(blurTimeout);
            blurTimeout = null;
        }
        unlistenBlur();
        appWindow.setAlwaysOnTop(true);
        setPined(true);
    };

    useEffect(() => {
        if (serviceInstanceList !== null) {
            (async () => {
                const config = {};
                for (const key of serviceInstanceList) {
                    config[key] = (await store.get(key)) ?? {};
                }
                setServiceInstanceConfigMap(config);
            })();
        }
    }, [serviceInstanceList]);

    useEffect(() => {
        if (closeOnBlur !== null && !closeOnBlur) {
            unlistenBlur();
        }
    }, [closeOnBlur]);

    const availableList = (serviceInstanceList || []).filter((k) => whetherAvailableService(k, builtinServices));

    return (
        serviceInstanceConfigMap !== null && (
            <div
                className={`bg-background h-screen ${
                    osType === 'Linux' && 'rounded-[10px] border-1 border-default-100'
                }`}
            >
                <div
                    data-tauri-drag-region='true'
                    className='fixed top-[5px] left-[5px] right-[5px] h-[30px]'
                />
                <div className={`h-[35px] flex ${osType === 'Darwin' ? 'justify-end' : 'justify-between'}`}>
                    <Button
                        isIconOnly
                        size='sm'
                        variant='flat'
                        disableAnimation
                        className='my-auto mx-[5px] bg-transparent'
                        onPress={() => {
                            if (pined) {
                                if (closeOnBlur) unlisten = listenBlur();
                                appWindow.setAlwaysOnTop(false);
                            } else {
                                unlistenBlur();
                                appWindow.setAlwaysOnTop(true);
                            }
                            setPined(!pined);
                        }}
                    >
                        <BsPinFill className={`text-[20px] ${pined ? 'text-primary' : 'text-default-400'}`} />
                    </Button>
                    {osType !== 'Darwin' && <WindowControl />}
                </div>
                <div
                    className={`${
                        osType === 'Linux' ? 'h-[calc(100vh-87px)]' : 'h-[calc(100vh-85px)]'
                    } grid grid-cols-2`}
                >
                    <ImageArea />
                    <TextArea serviceInstanceConfigMap={serviceInstanceConfigMap} />
                </div>
                <div className='h-[50px]'>
                    <ControlArea
                        serviceInstanceList={availableList}
                        serviceInstanceConfigMap={serviceInstanceConfigMap}
                        pinWindow={pinWindow}
                    />
                </div>
            </div>
        )
    );
}
