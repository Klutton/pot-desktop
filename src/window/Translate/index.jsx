import { DragDropContext, Draggable, Droppable } from 'react-beautiful-dnd';
import { appWindow, currentMonitor } from '@tauri-apps/api/window';
import { Spacer, Button } from '@nextui-org/react';
import { AiFillCloseCircle } from 'react-icons/ai';
import React, { useState, useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { BsPinFill } from 'react-icons/bs';
import { info } from 'tauri-plugin-log-api';

import LanguageArea from './components/LanguageArea';
import SourceArea from './components/SourceArea';
import TargetArea from './components/TargetArea';
import VisionArea from './components/VisionArea';
import * as builtinServices from '../../services/translate';
import { whetherAvailableService } from '../../utils/service_instance';
import { osType } from '../../utils/env';
import { useConfig } from '../../hooks';
import { store } from '../../utils/store';

let blurTimeout = null;
let resizeTimeout = null;
let moveTimeout = null;

const listenBlur = () => {
    return listen('tauri://blur', () => {
        if (appWindow.label === 'translate') {
            if (blurTimeout) {
                clearTimeout(blurTimeout);
            }
            info('Blur');
            blurTimeout = setTimeout(async () => {
                info('Confirm Blur');
                await appWindow.close();
            }, 100);
        }
    });
};

let unlisten = listenBlur();
const unlistenBlur = () => {
    if (unlisten) {
        const pending = unlisten;
        unlisten = null;
        pending.then((f) => {
            f();
        });
    }
};

void listen('tauri://focus', () => {
    if (blurTimeout) {
        clearTimeout(blurTimeout);
    }
});
void listen('tauri://move', () => {
    if (blurTimeout) {
        clearTimeout(blurTimeout);
    }
});

export default function Translate() {
    const [closeOnBlur] = useConfig('translate_close_on_blur', true);
    const [alwaysOnTop] = useConfig('translate_always_on_top', false);
    const [windowPosition] = useConfig('translate_window_position', 'mouse');
    const [rememberWindowSize] = useConfig('translate_remember_window_size', false);
    const [translateServiceInstanceList, setTranslateServiceInstanceList] = useConfig('translate_service_list', [
        'openai',
        'google',
    ]);
    const [recognizeServiceInstanceList] = useConfig('recognize_service_list', []);
    const [collectionServiceInstanceList] = useConfig('collection_service_list', []);
    const [hideLanguage] = useConfig('hide_language', false);
    const [pined, setPined] = useState(false);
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

    const reorder = (list, startIndex, endIndex) => {
        const result = Array.from(list);
        const [removed] = result.splice(startIndex, 1);
        result.splice(endIndex, 0, removed);
        return result;
    };

    const onDragEnd = async (result) => {
        if (!result.destination) return;
        const items = reorder(translateServiceInstanceList, result.source.index, result.destination.index);
        setTranslateServiceInstanceList(items);
    };

    useEffect(() => {
        if (closeOnBlur !== null && !closeOnBlur) {
            unlistenBlur();
        }
    }, [closeOnBlur]);

    useEffect(() => {
        if (alwaysOnTop !== null && alwaysOnTop) {
            appWindow.setAlwaysOnTop(true);
            unlistenBlur();
            setPined(true);
        }
    }, [alwaysOnTop]);

    useEffect(() => {
        if (windowPosition !== null && windowPosition === 'pre_state') {
            const unlistenMove = listen('tauri://move', async () => {
                if (moveTimeout) clearTimeout(moveTimeout);
                moveTimeout = setTimeout(async () => {
                    if (appWindow.label === 'translate') {
                        let position = await appWindow.outerPosition();
                        const monitor = await currentMonitor();
                        position = position.toLogical(monitor.scaleFactor);
                        await store.set('translate_window_position_x', parseInt(position.x));
                        await store.set('translate_window_position_y', parseInt(position.y));
                        await store.save();
                    }
                }, 100);
            });
            return () => {
                unlistenMove.then((f) => f());
            };
        }
    }, [windowPosition]);

    useEffect(() => {
        if (rememberWindowSize !== null && rememberWindowSize) {
            const unlistenResize = listen('tauri://resize', async () => {
                if (resizeTimeout) clearTimeout(resizeTimeout);
                resizeTimeout = setTimeout(async () => {
                    if (appWindow.label === 'translate') {
                        let size = await appWindow.outerSize();
                        const monitor = await currentMonitor();
                        size = size.toLogical(monitor.scaleFactor);
                        await store.set('translate_window_height', parseInt(size.height));
                        await store.set('translate_window_width', parseInt(size.width));
                        await store.save();
                    }
                }, 100);
            });
            return () => {
                unlistenResize.then((f) => f());
            };
        }
    }, [rememberWindowSize]);

    useEffect(() => {
        if (
            translateServiceInstanceList !== null &&
            recognizeServiceInstanceList !== null &&
            collectionServiceInstanceList !== null
        ) {
            (async () => {
                const config = {};
                for (const key of translateServiceInstanceList) {
                    config[key] = (await store.get(key)) ?? {};
                }
                for (const key of recognizeServiceInstanceList) {
                    config[key] = (await store.get(key)) ?? {};
                }
                for (const key of collectionServiceInstanceList) {
                    config[key] = (await store.get(key)) ?? {};
                }
                setServiceInstanceConfigMap(config);
            })();
        }
    }, [translateServiceInstanceList, recognizeServiceInstanceList, collectionServiceInstanceList]);

    const availableTranslateList = (translateServiceInstanceList || []).filter((k) =>
        whetherAvailableService(k, builtinServices)
    );

    return (
        <div
            className={`bg-background h-screen w-screen ${
                osType === 'Linux' && 'rounded-[10px] border-1 border-default-100'
            }`}
        >
            <div
                className='fixed top-[5px] left-[5px] right-[5px] h-[30px]'
                data-tauri-drag-region='true'
            />
            <div className={`h-[35px] w-full flex ${osType === 'Darwin' ? 'justify-end' : 'justify-between'}`}>
                <Button
                    isIconOnly
                    size='sm'
                    variant='flat'
                    disableAnimation
                    className='my-auto bg-transparent'
                    onPress={() => {
                        if (pined) {
                            if (closeOnBlur) {
                                unlisten = listenBlur();
                            }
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
                <Button
                    isIconOnly
                    size='sm'
                    variant='flat'
                    disableAnimation
                    className={`my-auto ${osType === 'Darwin' && 'hidden'} bg-transparent`}
                    onPress={() => {
                        void appWindow.close();
                    }}
                >
                    <AiFillCloseCircle className='text-[20px] text-default-400' />
                </Button>
            </div>
            <div className={`${osType === 'Linux' ? 'h-[calc(100vh-37px)]' : 'h-[calc(100vh-35px)]'} px-[8px]`}>
                <div className='h-full overflow-y-auto'>
                    <div>
                        {serviceInstanceConfigMap !== null && (
                            <SourceArea
                                serviceInstanceConfigMap={serviceInstanceConfigMap}
                                pinWindow={pinWindow}
                            />
                        )}
                    </div>
                    <div className={`${hideLanguage && 'hidden'}`}>
                        <LanguageArea />
                        <Spacer y={2} />
                    </div>
                    {serviceInstanceConfigMap !== null && (
                        <VisionArea
                            visionServiceInstanceList={recognizeServiceInstanceList}
                            serviceInstanceConfigMap={serviceInstanceConfigMap}
                        />
                    )}
                    <DragDropContext onDragEnd={onDragEnd}>
                        <Droppable droppableId='droppable' direction='vertical'>
                            {(provided) => (
                                <div ref={provided.innerRef} {...provided.droppableProps}>
                                    {serviceInstanceConfigMap !== null &&
                                        availableTranslateList.map((serviceInstanceKey, index) => {
                                            const config = serviceInstanceConfigMap[serviceInstanceKey] ?? {};
                                            const enable = config['enable'] ?? true;

                                            return enable ? (
                                                <Draggable
                                                    key={serviceInstanceKey}
                                                    draggableId={serviceInstanceKey}
                                                    index={index}
                                                >
                                                    {(provided) => (
                                                        <div ref={provided.innerRef} {...provided.draggableProps}>
                                                            <TargetArea
                                                                {...provided.dragHandleProps}
                                                                index={index}
                                                                name={serviceInstanceKey}
                                                                translateServiceInstanceList={availableTranslateList}
                                                                serviceInstanceConfigMap={serviceInstanceConfigMap}
                                                            />
                                                            <Spacer y={2} />
                                                        </div>
                                                    )}
                                                </Draggable>
                                            ) : null;
                                        })}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </div>
            </div>
        </div>
    );
}
