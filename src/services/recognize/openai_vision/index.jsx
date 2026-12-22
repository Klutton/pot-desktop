import { fetch, Body } from '@tauri-apps/api/http';
import { resolveOpenAIChatUrl, stripThinkTags } from '../../../utils/openai_url';
import { OCR_PROMPT_PRESETS } from './Config';

export async function recognize(base64, language, options = {}) {
    const { config = {} } = options;

    const {
        service = 'openai',
        requestPath = 'https://api.openai.com/v1/chat/completions',
        model = 'gpt-4o-mini',
        apiKey = '',
        prompt = OCR_PROMPT_PRESETS.academic_latex,
    } = config;

    if (!base64) {
        throw 'Empty screenshot image';
    }

    const apiUrl = resolveOpenAIChatUrl(requestPath, service);
    const promptText = (prompt || OCR_PROMPT_PRESETS.general).replaceAll('$lang', language || 'Auto');

    const headers = { 'Content-Type': 'application/json' };
    if (service === 'azure') {
        if (apiKey) headers['api-key'] = apiKey;
    } else {
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    }

    const body = {
        messages: [
            {
                role: 'user',
                content: [
                    { type: 'text', text: promptText },
                    {
                        type: 'image_url',
                        image_url: {
                            url: `data:image/png;base64,${base64}`,
                        },
                    },
                ],
            },
        ],
        temperature: 0.1,
    };

    if (service === 'openai') {
        body.model = model;
    }

    const res = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: Body.json(body),
    });

    if (res.ok) {
        const result = res.data;
        const content = result?.choices?.[0]?.message?.content;
        if (typeof content === 'string') {
            return stripThinkTags(content, false).trim();
        }
        throw JSON.stringify(result);
    } else {
        throw `Http Request Error\nHttp Status: ${res.status}\n${JSON.stringify(res.data)}`;
    }
}

export * from './Config';
export * from './info';
