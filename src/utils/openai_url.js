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
