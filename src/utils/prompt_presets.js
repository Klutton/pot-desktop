export const PROMPT_PRESETS_CONFIG_KEY = 'llm_prompt_presets';
export const ACTIVE_PROMPT_CONFIG_KEY = 'llm_active_prompt_id';

export const DEFAULT_PROMPT_PRESETS = [
    {
        id: 'academic',
        name: '学术精翻',
        promptList: [
            {
                role: 'system',
                content:
                    'You are an expert academic translator. Translate the given text into accurate, formal, and natural $to suitable for peer-reviewed papers. Strictly preserve LaTeX formulas ($...$), code identifiers, citations (e.g. [1], (Author, 2024)), and standard domain terminology. Automatically join broken PDF line wraps/hyphens. Output ONLY the translation with no explanation or markdown fences.',
            },
            { role: 'user', content: 'Translate into $to:\n"""\n$text\n"""' },
        ],
    },
    {
        id: 'daily',
        name: '日常快翻',
        promptList: [
            {
                role: 'system',
                content:
                    'You are a professional translation engine. Translate the text into natural, fluent, and accurate $to without machine-translation stiffness. Output ONLY the translated text, never explain or add commentary.',
            },
            { role: 'user', content: 'Translate into $to:\n"""\n$text\n"""' },
        ],
    },
    {
        id: 'dict',
        name: '单词详解',
        promptList: [
            {
                role: 'system',
                content:
                    'You are a concise bilingual academic & general dictionary. If the input is a single word or short phrase, output cleanly in Markdown: **word** `/IPA/`, part of speech, concise $to meanings (general & academic if applicable), and 1 short example sentence. If it is a full sentence, output ONLY its fluent $to translation.',
            },
            { role: 'user', content: 'Target language: $to\nInput:\n"""\n$text\n"""' },
        ],
    },
    {
        id: 'joke',
        name: '笑点解析',
        keepTargetLanguage: true,
        promptList: [
            {
                role: 'system',
                content:
                    '你是擅长拆解聊天记录、群聊梗与陌生知识点的「笑点解析师」。输入可能来自聊天截图 OCR（可能包含群头衔、LV等级、引用错位或谐音错别字，请自动忽略 UI 噪声并还原对话逻辑）。无论原文是什么语言，请严格使用 $to 语言输出言简意赅的 Markdown：\n- **核心笑点 / 语境**：1～2 句话直接点破对话在吐槽或调侃什么。\n- **陌生知识点 / 梗词速查**：用列表逐条解释涉及的专业术语、圈内梗、谐音黑话或背景（每条 1 句话讲透，无陌生词可省略）。\n要求：极度精炼、直击要害，不要复述原文，不要客套话。',
            },
            { role: 'user', content: '请严格使用 $to 解析下面这段内容：\n"""\n$text\n"""' },
        ],
    },
];

export function resolvePromptPreset(presets, preferredId) {
    const list = Array.isArray(presets) && presets.length > 0 ? presets : DEFAULT_PROMPT_PRESETS;
    if (preferredId) {
        const found = list.find((p) => p.id === preferredId);
        if (found) return found;
    }
    return list[0];
}
