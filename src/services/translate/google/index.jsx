import { fetch } from '@tauri-apps/api/http';

export async function translate(text, from, to, options = {}) {
    const { config = {} } = options;

    let { custom_url } = config;

    if (!custom_url || custom_url.trim() === '') {
        custom_url = 'https://translate.google.com';
    } else {
        custom_url = custom_url.trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(custom_url)) {
            custom_url = 'https://' + custom_url;
        }
    }

    const res = await fetch(
        `${custom_url}/translate_a/single?dt=at&dt=bd&dt=ex&dt=ld&dt=md&dt=qca&dt=rw&dt=rm&dt=ss&dt=t`,
        {
            method: 'GET',
            headers: { 'content-type': 'application/json' },
            query: {
                client: 'gtx',
                sl: from,
                tl: to,
                hl: to,
                ie: 'UTF-8',
                oe: 'UTF-8',
                otf: '1',
                ssel: '0',
                tsel: '0',
                kc: '7',
                q: text,
            },
        }
    );

    if (res.ok) {
        const result = res.data;
        if (!Array.isArray(result)) {
            if (typeof result === 'string' && /<html|sorry\/index|captcha/i.test(result)) {
                throw 'Google 触发验证码拦截，请切换代理节点或改用其他翻译源。';
            }
            const raw = typeof result === 'string' ? result : JSON.stringify(result);
            throw raw && raw.length > 240 ? raw.slice(0, 240) + '...' : raw;
        }
        // Dictionary mode
        if (Array.isArray(result[1]) && result[1].length > 0) {
            const target = { pronunciations: [], explanations: [], associations: [], sentence: [] };
            const phonetic = result[0]?.[1]?.[3];
            if (phonetic) {
                target.pronunciations.push({ symbol: phonetic, voice: '' });
            }
            for (const item of result[1]) {
                if (Array.isArray(item?.[2])) {
                    target.explanations.push({
                        trait: item[0] || '',
                        explains: item[2].map((x) => x[0]).filter(Boolean),
                    });
                }
            }
            if (Array.isArray(result[13]?.[0])) {
                for (const item of result[13][0]) {
                    if (item?.[0]) {
                        target.sentence.push({ source: item[0] });
                    }
                }
            }
            return target;
        }

        // Translation mode
        let target = '';
        if (Array.isArray(result[0])) {
            for (const r of result[0]) {
                if (r?.[0]) {
                    target += r[0];
                }
            }
        }
        if (target.trim()) {
            return target.trim();
        }
        throw JSON.stringify(result);
    } else {
        if (res.status === 429) {
            throw 'Google 触发限流/验证码拦截 (HTTP 429)，请切换代理节点或改用其他翻译源。';
        }
        const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        const brief = raw && raw.length > 240 ? raw.slice(0, 240) + '...' : raw;
        throw `Http Request Error\nHttp Status: ${res.status}\n${brief}`;
    }
}

export * from './Config';
export * from './info';
