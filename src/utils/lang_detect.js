// Fast, zero-dependency local Unicode script language detector.
// Eliminates broken remote endpoints and the ~25 MB `lingua` Rust model bundle.
export default async function detect(text) {
    const sample = (text || '').trim();
    if (!sample) return 'en';

    let zh = 0;
    let jaKana = 0;
    let ko = 0;
    let ru = 0;
    let ar = 0;
    let he = 0;
    let th = 0;
    let hi = 0;
    let latin = 0;

    for (const ch of sample) {
        const cp = ch.codePointAt(0);
        if ((cp >= 0x3040 && cp <= 0x30ff) || (cp >= 0x31f0 && cp <= 0x31ff)) {
            jaKana++;
        } else if ((cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0x1100 && cp <= 0x11ff)) {
            ko++;
        } else if ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf)) {
            zh++;
        } else if (cp >= 0x0400 && cp <= 0x04ff) {
            ru++;
        } else if (cp >= 0x0600 && cp <= 0x06ff) {
            ar++;
        } else if (cp >= 0x0590 && cp <= 0x05ff) {
            he++;
        } else if (cp >= 0x0e00 && cp <= 0x0e7f) {
            th++;
        } else if (cp >= 0x0900 && cp <= 0x097f) {
            hi++;
        } else if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)) {
            latin++;
        }
    }

    // Japanese mixes Hiragana/Katakana with Kanji
    if (jaKana >= 2 || (jaKana > 0 && jaKana + zh >= latin)) {
        return 'ja';
    }
    if (ko > 0 && ko >= zh && ko >= latin * 0.5) {
        return 'ko';
    }
    // Weight CJK characters higher than individual Latin letters (~2.5 letters per Hanzi)
    if (zh > 0 && zh * 2.5 >= latin) {
        return 'zh_cn';
    }

    const others = [
        ['ru', ru],
        ['ar', ar],
        ['he', he],
        ['th', th],
        ['hi', hi],
    ];
    let best = ['en', latin];
    for (const entry of others) {
        if (entry[1] > best[1]) {
            best = entry;
        }
    }
    return best[0];
}
