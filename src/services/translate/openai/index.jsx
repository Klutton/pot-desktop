import { fetch, Body } from '@tauri-apps/api/http';
import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';
import { nanoid } from 'nanoid';
import { Language } from './info';
import { defaultRequestArguments } from './Config';
import { store } from '../../../utils/store';
import { resolveOpenAIChatUrl, stripThinkTags, createSseParser } from '../../../utils/openai_url';
import {
    PROMPT_PRESETS_CONFIG_KEY,
    ACTIVE_PROMPT_CONFIG_KEY,
    DEFAULT_PROMPT_PRESETS,
    resolvePromptPreset,
} from '../../../utils/prompt_presets';

function cleanFinalText(text) {
    let target = stripThinkTags(text, false).trim();
    if (target.startsWith('"') && target.endsWith('"') && target.length >= 2) {
        target = target.slice(1, -1).trim();
    }
    return target;
}

async function streamViaRustProxy(url, headers, bodyObj, onContent) {
    const requestId = nanoid();
    const parser = createSseParser(onContent);

    return await new Promise(async (resolve, reject) => {
        let settled = false;
        const finish = (fn, arg) => {
            if (settled) return;
            settled = true;
            unlisten();
            fn(arg);
        };

        const unlisten = await listen(`http-stream-${requestId}`, (event) => {
            const payload = event.payload;
            if (!payload) return;
            if (payload.type === 'chunk') {
                parser.feed(payload.data || '');
            } else if (payload.type === 'done') {
                parser.flush();
                finish(resolve);
            } else if (payload.type === 'error') {
                finish(reject, new Error(payload.message || 'Stream error'));
            }
        });

        invoke('http_stream_post', {
            requestId,
            url,
            headers,
            body: JSON.stringify(bodyObj),
        }).catch((err) => {
            finish(reject, new Error(String(err)));
        });
    });
}

async function streamViaWebFetch(url, headers, bodyObj, onContent) {
    const res = await window.fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
    });
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const brief = errText.length > 300 ? errText.slice(0, 300) + '...' : errText;
        throw `Http Request Error\nHttp Status: ${res.status}\n${brief}`;
    }
    if (!res.body) {
        throw 'Empty response body in stream mode';
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const parser = createSseParser(onContent);

    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                parser.feed(decoder.decode());
                parser.flush();
                break;
            }
            parser.feed(decoder.decode(value, { stream: true }));
        }
    } finally {
        reader.releaseLock();
    }
}

async function resolvePromptMessages(config, optionsPromptList) {
    if (Array.isArray(optionsPromptList) && optionsPromptList.length > 0) {
        return optionsPromptList;
    }
    const storedPresets = (await store.get(PROMPT_PRESETS_CONFIG_KEY)) ?? DEFAULT_PROMPT_PRESETS;
    const pinnedId = config.promptPresetId && config.promptPresetId !== 'global' ? config.promptPresetId : null;
    const globalActiveId = (await store.get(ACTIVE_PROMPT_CONFIG_KEY)) ?? 'academic';
    const preferredId = pinnedId || globalActiveId;
    const preset = resolvePromptPreset(storedPresets, preferredId);
    if (preset?.promptList?.length > 0) {
        return preset.promptList;
    }
    if (Array.isArray(config.promptList) && config.promptList.length > 0) {
        return config.promptList;
    }
    return DEFAULT_PROMPT_PRESETS[0].promptList;
}

export async function translate(text, from, to, options = {}) {
    const { config = {}, setResult, detect, promptList: overridePromptList } = options;

    let {
        service = 'openai',
        requestPath = 'https://api.openai.com/v1/chat/completions',
        model = 'gpt-4o-mini',
        apiKey = '',
        stream = true,
        requestArguments,
    } = config;

    const apiUrl = resolveOpenAIChatUrl(requestPath, service);
    const promptList = await resolvePromptMessages(config, overridePromptList);

    const detectedName = (detect && Language[detect]) || from || 'Auto';
    const messages = promptList.map((item) => ({
        role: item.role,
        content: item.content
            .replaceAll('$text', text)
            .replaceAll('$from', from)
            .replaceAll('$to', to)
            .replaceAll('$detect', detectedName),
    }));

    const headers = { 'Content-Type': 'application/json' };
    if (service === 'azure') {
        if (apiKey) headers['api-key'] = apiKey;
    } else {
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    }

    let extraArgs = {};
    try {
        extraArgs = JSON.parse(requestArguments || defaultRequestArguments);
    } catch {
        throw 'Invalid Request Arguments JSON';
    }

    const body = {
        ...extraArgs,
        stream: Boolean(stream),
        messages,
    };
    if (service === 'openai') {
        body.model = model;
    }

    if (stream) {
        let rawTarget = '';
        let abortedForTest = false;
        const onContent = (piece) => {
            rawTarget += piece;
            if (setResult) {
                const display = stripThinkTags(rawTarget, true);
                if (display) {
                    setResult(display);
                }
            } else {
                abortedForTest = true;
            }
        };

        const proxyEnable = await store.get('proxy_enable');
        if (proxyEnable) {
            await streamViaRustProxy(apiUrl, headers, body, onContent);
        } else {
            await streamViaWebFetch(apiUrl, headers, body, onContent);
        }

        const finalResult = cleanFinalText(rawTarget);
        if (setResult) {
            setResult(finalResult);
        }
        return finalResult || (abortedForTest ? '[STREAM]' : '');
    }

    const res = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: Body.json(body),
    });

    if (res.ok) {
        const result = res.data;
        const content = result?.choices?.[0]?.message?.content;
        if (typeof content === 'string' && content.trim()) {
            return cleanFinalText(content);
        }
        throw JSON.stringify(result);
    } else {
        const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        const brief = raw && raw.length > 300 ? raw.slice(0, 300) + '...' : raw;
        throw `Http Request Error\nHttp Status: ${res.status}\n${brief}`;
    }
}

export * from './Config';
export * from './info';
