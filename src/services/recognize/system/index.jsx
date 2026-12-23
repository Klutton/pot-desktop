import { invoke } from '@tauri-apps/api';

export async function recognize(_, lang) {
    const result = await invoke('system_ocr', { lang: lang || 'auto' });
    return (result || '').trim();
}

export * from './Config';
export * from './info';
