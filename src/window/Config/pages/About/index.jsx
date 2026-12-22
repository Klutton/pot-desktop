import { Divider, Button } from '@nextui-org/react';
import { appLogDir, appConfigDir } from '@tauri-apps/api/path';
import { useTranslation } from 'react-i18next';
import { open } from '@tauri-apps/api/shell';
import React from 'react';

import { appVersion } from '../../../../utils/env';

export default function About() {
    const { t } = useTranslation();

    return (
        <div className='h-full w-full py-[80px] px-[80px]'>
            <img
                src='icon.png'
                className='mx-auto h-[100px] mb-[8px]'
                draggable={false}
            />
            <div className='content-center'>
                <h1 className='font-bold text-2xl text-center'>Pot Lite</h1>
                <p className='text-center text-sm text-default-500 mb-[4px]'>{appVersion}</p>
                <p className='text-center text-xs text-default-400 mb-[12px]'>{t('config.about.subtitle')}</p>
                <Divider />
                <div className='flex justify-around py-2'>
                    <Button
                        variant='light'
                        size='sm'
                        onPress={() => open('https://github.com/Klutton/pot-desktop')}
                    >
                        {t('config.about.github')}
                    </Button>
                    <Button
                        variant='light'
                        size='sm'
                        onPress={async () => {
                            const dir = await appLogDir();
                            open(dir);
                        }}
                    >
                        {t('config.about.view_log')}
                    </Button>
                    <Button
                        variant='light'
                        size='sm'
                        onPress={async () => {
                            const dir = await appConfigDir();
                            open(dir);
                        }}
                    >
                        {t('config.about.view_config')}
                    </Button>
                </div>
                <Divider />
            </div>
        </div>
    );
}
