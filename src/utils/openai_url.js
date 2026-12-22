import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';
import { nanoid } from 'nanoid';
import { store } from './store';

export function resolveOpenAIChatUrl(requestPath, service = 'openai') {
    let raw = (requestPath ?? '').trim();
    if (!raw) {
        raw = 'https://api.openai.com/v1/chat/completions';
    }
    if (!/^https?:\/\//i.test(raw)) {
        const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(\/|$)/i.test(raw);
        raw = `${isLocal ? 'http' : 'https'}://${raw}`;
    }
    const apiUrl = new URL(raw);
    if (service !== 'openai') {
        return apiUrl.href;
    }

    const pathname = apiUrl.pathname.replace(/\/+$/, '');
    if (pathname.endsWith('/chat/completions')) {
        apiUrl.pathname = pathname;
    } else if (/\/(v\d+[a-z0-9_-]*|openai|paas\/v\d+)$/i.test(pathname)) {
        apiUrl.pathname = `${pathname}/chat/completions`;
    } else {
        apiUrl.pathname = `${pathname}/v1/chat/completions`;
    }
    return apiUrl.href;
}

export function stripThinkTags(text, isStreaming = false) {
    if (!text) return '';
    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
    if (isStreaming) {
        const openIdx = cleaned.search(/<think>/i);
        if (openIdx !== -1) {
            cleaned = cleaned.slice(0, openIdx);
        }
    }
    return cleaned.trimStart();
}

export function createSseParser(onContent) {
    let buffer = '';

    const processLine = (rawLine) => {
        const line = rawLine.replace(/\r$/, '').trim();
        if (!line || line.startsWith(':') || !line.startsWith('data:')) {
            return;
        }
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') {
            return;
        }
        try {
            const parsed = JSON.parse(payload);
            const delta = parsed?.choices?.[0]?.delta;
            if (typeof delta?.content === 'string' && delta.content.length > 0) {
                onContent(delta.content);
            }
        } catch {
            // Ignore partial or non-JSON SSE frames
        }
    };

    return {
        feed(textChunk) {
            buffer += textChunk;
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
                processLine(line);
            }
        },
        flush() {
            if (buffer.trim()) {
                processLine(buffer);
            }
            buffer = '';
        },
    };
}

export async function streamOpenAIChat(url, headers, bodyObj, onContent) {
    const proxyEnable = await store.get('proxy_enable');

    if (proxyEnable) {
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
