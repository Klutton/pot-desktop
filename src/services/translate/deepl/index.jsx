import { fetch, Body } from '@tauri-apps/api/http';

export async function translate(text, from, to, options = {}) {
    const { config = {} } = options;

    const serviceType = config['type'] || 'api';
    if (serviceType === 'api') {
        return translate_by_key(text, from, to, config.authKey);
    } else if (serviceType === 'deeplx') {
        return translate_by_deeplx(text, from, to, config.customUrl);
    } else {
        throw 'DeepL built-in free mode is deprecated. Please configure a DeepL Auth Key or DeepLX URL.';
    }
}

async function translate_by_deeplx(text, from, to, customUrl) {
    const url = (customUrl || '').trim();
    if (!url) {
        throw 'Please configure DeepLX URL';
    }
    const res = await fetch(url, {
        method: 'POST',
        body: Body.json({
            source_lang: from,
            target_lang: to,
            text,
        }),
    });

    if (res.ok) {
        const result = res.data;
        if (result && result['data']) {
            return result['data'].trim();
        } else {
            throw JSON.stringify(result);
        }
    } else {
        throw `Http Request Error\nHttp Status: ${res.status}\n${JSON.stringify(res.data)}`;
    }
}

async function translate_by_key(text, from, to, authKey) {
    const key = (authKey || '').trim();
    if (!key) {
        throw 'Please configure DeepL Auth Key';
    }
    const headers = {
        'Content-Type': 'application/json',
        Authorization: `DeepL-Auth-Key ${key}`,
    };
    const body = {
        text: [text],
        target_lang: to,
    };
    if (from !== 'auto') {
        body['source_lang'] = from;
    }
    let url;
    if (key.endsWith(':fx')) {
        url = 'https://api-free.deepl.com/v2/translate';
    } else if (key.endsWith(':dp')) {
        url = 'https://api.deepl-pro.com/v2/translate';
    } else {
        url = 'https://api.deepl.com/v2/translate';
    }
    const res = await fetch(url, {
        method: 'POST',
        body: Body.json(body),
        headers,
    });

    if (res.ok) {
        const result = res.data;
        if (Array.isArray(result?.translations) && result.translations[0]?.text !== undefined) {
            return result.translations[0].text.trim();
        } else {
            throw JSON.stringify(result);
        }
    } else {
        if (res.data?.message) {
            throw `Status Code: ${res.status}\n${res.data.message}`;
        } else if (res.data?.error?.message) {
            throw `Status Code: ${res.status}\n${res.data.error.message}`;
        } else {
            const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
            const brief = raw && raw.length > 240 ? raw.slice(0, 240) + '...' : raw;
            throw `Http Request Error\nHttp Status: ${res.status}\n${brief}`;
        }
    }
}

export * from './Config';
export * from './info';
