import { fetch, Body } from '@tauri-apps/api/http';
import { resolveOpenAIChatUrl, stripThinkTags, streamOpenAIChat } from '../../../utils/openai_url';
import { DEFAULT_PROMPT_PRESETS } from '../../../utils/prompt_presets';
import { Language } from './info';

export async function analyzeImages(images, extraText, from, to, options = {}) {
    const { config = {}, setResult, detect, promptList } = options;

    const {
        service = 'openai',
        requestPath = 'https://api.openai.com/v1/chat/completions',
        model = 'gpt-4o-mini',
        apiKey = '',
        stream = true,
        requestArguments = '{"temperature": 0.1}',
    } = config;

    if (!Array.isArray(images) || images.length === 0) {
        throw 'No screenshot image attached';
    }

    const apiUrl = resolveOpenAIChatUrl(requestPath, service);
    const activePrompts =
        Array.isArray(promptList) && promptList.length > 0 ? promptList : DEFAULT_PROMPT_PRESETS[0].promptList;

    const toName = Language[to] || to || 'Simplified Chinese';
    const fromName = Language[from] || from || 'Auto';
    const detectName = (detect && Language[detect]) || fromName;
    const textForPrompt =
        (extraText || '').trim() || '(请直接结合下方截图中的文字、表情包、头像和排版进行解析/翻译)';

    const visualNotice =
        '\n\n注意：用户提供了原始截图（可能有多张连续截屏），请务必直接观察图片中的视觉细节（如表情包、配图、头像、回复气泡归属、数学公式与排版），不要只依赖参考文字。';

    const messages = activePrompts.map((item) => ({
        role: item.role,
        content: item.content
            .replaceAll('$text', textForPrompt)
            .replaceAll('$from', fromName)
            .replaceAll('$to', toName)
            .replaceAll('$detect', detectName),
    }));

    // Append visual notice to the first system message (or prepend one)
    const sysIdx = messages.findIndex((m) => m.role === 'system');
    if (sysIdx !== -1) {
        messages[sysIdx].content += visualNotice;
    } else {
        messages.unshift({ role: 'system', content: visualNotice.trim() });
    }

    // Attach all images to the last user message
    const imageParts = images.map((b64) => ({
        type: 'image_url',
        image_url: { url: `data:image/png;base64,${b64}` },
    }));

    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
            lastUserIdx = i;
            break;
        }
    }
    if (lastUserIdx !== -1) {
        messages[lastUserIdx].content = [{ type: 'text', text: messages[lastUserIdx].content }, ...imageParts];
    } else {
        messages.push({
            role: 'user',
            content: [{ type: 'text', text: textForPrompt }, ...imageParts],
        });
    }

    const headers = { 'Content-Type': 'application/json' };
    if (service === 'azure') {
        if (apiKey) headers['api-key'] = apiKey;
    } else {
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    }

    let extraArgs = {};
    try {
        extraArgs = JSON.parse(requestArguments || '{"temperature": 0.1}');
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
        const onContent = (piece) => {
            rawTarget += piece;
            if (setResult) {
                const display = stripThinkTags(rawTarget, true);
                if (display) {
                    setResult(display);
                }
            }
        };

        await streamOpenAIChat(apiUrl, headers, body, onContent);
        const finalResult = stripThinkTags(rawTarget, false).trim();
        if (setResult) {
            setResult(finalResult);
        }
        return finalResult;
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
        const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        const brief = raw && raw.length > 300 ? raw.slice(0, 300) + '...' : raw;
        throw `Http Request Error\nHttp Status: ${res.status}\n${brief}`;
    }
}

export * from './Config';
export * from './info';
