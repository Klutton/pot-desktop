import { Card, CardBody, Button } from '@nextui-org/react';
import { appConfigDir } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/api/shell';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';

import { useToastStyle } from '../../../../hooks';
import { osType } from '../../../../utils/env';
import * as local from './utils/local';

export default function Backup() {
    const [working, setWorking] = useState(false);
    const toastStyle = useToastStyle();
    const { t } = useTranslation();

    const onBackup = async () => {
        setWorking(true);
        const now = new Date();
        const fileName = `pot-config-${osType}-${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}.json`;
        try {
            await local.backup(fileName);
            toast.success(t('config.backup.backup_success'), { style: toastStyle });
        } catch (e) {
            if (e !== 'Cancelled') {
                toast.error(e.toString(), { style: toastStyle });
            }
        } finally {
            setWorking(false);
        }
    };

    const onRestore = async () => {
        setWorking(true);
        try {
            await local.get();
            toast.success(t('config.backup.load_success'), { style: toastStyle });
        } catch (e) {
            if (e !== 'Invalid File') {
                toast.error(e.toString(), { style: toastStyle });
            }
        } finally {
            setWorking(false);
        }
    };

    return (
        <Card className='mb-[10px]'>
            <Toaster />
            <CardBody className='gap-4'>
                <p className='text-sm text-default-500'>{t('config.backup.description')}</p>
                <div className='flex justify-around gap-3'>
                    <Button
                        color='success'
                        variant='flat'
                        isLoading={working}
                        onPress={onBackup}
                    >
                        {t('config.backup.backup')}
                    </Button>
                    <Button
                        color='secondary'
                        variant='flat'
                        isLoading={working}
                        onPress={onRestore}
                    >
                        {t('config.backup.restore')}
                    </Button>
                    <Button
                        variant='bordered'
                        onPress={async () => {
                            const dir = await appConfigDir();
                            open(dir);
                        }}
                    >
                        {t('config.backup.open_dir')}
                    </Button>
                </div>
            </CardBody>
        </Card>
    );
}
