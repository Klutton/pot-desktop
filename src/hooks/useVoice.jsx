import { useCallback } from 'react';

const speechLangMap = {
    zh_cn: 'zh-CN',
    zh_tw: 'zh-TW',
    en: 'en-US',
    ja: 'ja-JP',
    ko: 'ko-KR',
    fr: 'fr-FR',
    es: 'es-ES',
    ru: 'ru-RU',
    de: 'de-DE',
    it: 'it-IT',
    tr: 'tr-TR',
    pt_pt: 'pt-PT',
    pt_br: 'pt-BR',
    vi: 'vi-VN',
    id: 'id-ID',
    th: 'th-TH',
    ms: 'ms-MY',
    ar: 'ar-SA',
    hi: 'hi-IN',
    nb_no: 'nb-NO',
    nn_no: 'nn-NO',
    fa: 'fa-IR',
    sv: 'sv-SE',
    pl: 'pl-PL',
    nl: 'nl-NL',
    uk: 'uk-UA',
    he: 'he-IL',
};

let audioContext = null;
let audioSource = null;

export const useVoice = () => {
    const speak = useCallback((input, lang = 'en') => {
        // Audio byte array playback (for dictionary pronunciations if any)
        if (Array.isArray(input) || input instanceof Uint8Array) {
            if (audioSource) {
                audioSource.stop();
                audioSource.disconnect();
                audioSource = null;
                return;
            }
            if (!audioContext) {
                audioContext = new (window.AudioContext || window.webkitAudioContext)();
            }
            audioContext.decodeAudioData(new Uint8Array(input).buffer, (buffer) => {
                audioSource = audioContext.createBufferSource();
                audioSource.buffer = buffer;
                audioSource.connect(audioContext.destination);
                audioSource.start();
                audioSource.onended = () => {
                    audioSource.disconnect();
                    audioSource = null;
                };
            });
            return;
        }

        // Native Web Speech API TTS
        if (typeof input === 'string') {
            const text = input.trim();
            if (!text) return;
            if (!('speechSynthesis' in window)) {
                throw new Error('Speech synthesis is not supported in this WebView');
            }
            if (window.speechSynthesis.speaking) {
                window.speechSynthesis.cancel();
                return;
            }
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = speechLangMap[lang] || lang || 'en-US';
            window.speechSynthesis.speak(utterance);
        }
    }, []);

    return speak;
};
