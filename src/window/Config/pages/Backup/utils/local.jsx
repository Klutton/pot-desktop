import { save, open } from '@tauri-apps/api/dialog';
import { invoke } from '@tauri-apps/api';

export async function backup(defaultName = 'pot-config.json') {
    const selected = await save({
        defaultPath: defaultName,
        filters: [
            {
                name: 'Pot Config',
                extensions: ['json'],
            },
        ],
    });
    if (selected !== null) {
        return await invoke('local', {
            operate: 'put',
            path: selected,
        });
    } else {
        throw 'Cancelled';
    }
}

export async function get() {
    const selected = await open({
        multiple: false,
        directory: false,
        filters: [
            {
                name: 'Pot Config',
                extensions: ['json'],
            },
        ],
    });

    if (selected !== null && typeof selected === 'string' && selected.endsWith('.json')) {
        return await invoke('local', {
            operate: 'get',
            path: selected,
        });
    } else {
        throw 'Invalid File';
    }
}
