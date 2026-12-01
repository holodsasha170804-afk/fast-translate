// Stable language metadata shared by the panel, preferences and request builders.
// Names and codes: Google NMT language support; DeepL v2 supported-language reference.
// Keep schema enum values append-only when extending this catalog.
export const LANGUAGES = [
    {
        "code": "AUTO",
        "name": "Auto",
        "native": "",
        "country": ""
    },
    {
        "code": "BG",
        "name": "Bulgarian",
        "native": "Български",
        "country": "BG"
    },
    {
        "code": "CS",
        "name": "Czech",
        "native": "Čeština",
        "country": "CZ"
    },
    {
        "code": "DA",
        "name": "Danish",
        "native": "Dansk",
        "country": "DK"
    },
    {
        "code": "DE",
        "name": "German",
        "native": "Deutsch",
        "country": "DE"
    },
    {
        "code": "EL",
        "name": "Greek",
        "native": "Ελληνικά",
        "country": "GR"
    },
    {
        "code": "EN",
        "name": "English",
        "native": "English",
        "country": "GB"
    },
    {
        "code": "EN-GB",
        "name": "English British",
        "native": "English (British)",
        "country": "GB"
    },
    {
        "code": "EN-US",
        "name": "English American",
        "native": "English (American)",
        "country": "US"
    },
    {
        "code": "ES",
        "name": "Spanish",
        "native": "Español",
        "country": "ES"
    },
    {
        "code": "ET",
        "name": "Estonian",
        "native": "Eesti",
        "country": "EE"
    },
    {
        "code": "FI",
        "name": "Finnish",
        "native": "Suomi",
        "country": "FI"
    },
    {
        "code": "FR",
        "name": "French",
        "native": "Français",
        "country": "FR"
    },
    {
        "code": "HU",
        "name": "Hungarian",
        "native": "Magyar",
        "country": "HU"
    },
    {
        "code": "ID",
        "name": "Indonesian",
        "native": "Bahasa Indonesia",
        "country": "ID"
    },
    {
        "code": "IT",
        "name": "Italian",
        "native": "Italiano",
        "country": "IT"
    },
    {
        "code": "JA",
        "name": "Japanese",
        "native": "日本語",
        "country": "JP"
    },
    {
        "code": "LT",
        "name": "Lithuanian",
        "native": "Lietuvių",
        "country": "LT"
    },
    {
        "code": "LV",
        "name": "Latvian",
        "native": "Latviešu",
        "country": "LV"
    },
    {
        "code": "NL",
        "name": "Dutch",
        "native": "Nederlands",
        "country": "NL"
    },
    {
        "code": "PL",
        "name": "Polish",
        "native": "Polski",
        "country": "PL"
    },
    {
        "code": "PT",
        "name": "Portuguese",
        "native": "Português",
        "country": "PT"
    },
    {
        "code": "PT-PT",
        "name": "Portuguese",
        "native": "Português (Portugal)",
        "country": "PT"
    },
    {
        "code": "PT-BR",
        "name": "Portuguese Brazilian",
        "native": "Português (Brasil)",
        "country": "BR"
    },
    {
        "code": "RO",
        "name": "Romanian",
        "native": "Română",
        "country": "RO"
    },
    {
        "code": "RU",
        "name": "Russian",
        "native": "Русский",
        "country": "RU"
    },
    {
        "code": "SK",
        "name": "Slovak",
        "native": "Slovenčina",
        "country": "SK"
    },
    {
        "code": "SL",
        "name": "Slovenian",
        "native": "Slovenščina",
        "country": "SI"
    },
    {
        "code": "SV",
        "name": "Swedish",
        "native": "Svenska",
        "country": "SE"
    },
    {
        "code": "TR",
        "name": "Turkish",
        "native": "Türkçe",
        "country": "TR"
    },
    {
        "code": "ZH",
        "name": "Chinese",
        "native": "简体中文",
        "country": "CN"
    },
    {
        "code": "AR",
        "name": "Arabic",
        "native": "العربية",
        "country": "SA"
    },
    {
        "code": "UK",
        "name": "Ukrainian",
        "native": "Українська",
        "country": "UA"
    },
    {
        "code": "KO",
        "name": "Korean",
        "native": "한국어",
        "country": "KR"
    },
    {
        "code": "NB",
        "name": "Norwegian Bokmål",
        "native": "Norsk bokmål",
        "country": "NO"
    },
    {
        "code": "HE",
        "name": "Hebrew",
        "native": "עברית",
        "country": "IL"
    },
    {
        "code": "TH",
        "name": "Thai",
        "native": "ไทย",
        "country": "TH"
    },
    {
        "code": "VI",
        "name": "Vietnamese",
        "native": "Tiếng Việt",
        "country": "VN"
    },
    {
        "code": "HI",
        "name": "Hindi",
        "native": "हिन्दी",
        "country": "IN"
    },
    {
        "code": "BN",
        "name": "Bengali",
        "native": "বাংলা",
        "country": "BD"
    },
    {
        "code": "FA",
        "name": "Persian",
        "native": "فارسی",
        "country": "IR"
    },
    {
        "code": "UR",
        "name": "Urdu",
        "native": "اردو",
        "country": "PK"
    },
    {
        "code": "TA",
        "name": "Tamil",
        "native": "தமிழ்",
        "country": "IN"
    },
    {
        "code": "TE",
        "name": "Telugu",
        "native": "తెలుగు",
        "country": "IN"
    },
    {
        "code": "MR",
        "name": "Marathi",
        "native": "मराठी",
        "country": "IN"
    },
    {
        "code": "GU",
        "name": "Gujarati",
        "native": "ગુજરાતી",
        "country": "IN"
    },
    {
        "code": "KN",
        "name": "Kannada",
        "native": "ಕನ್ನಡ",
        "country": "IN"
    },
    {
        "code": "ML",
        "name": "Malayalam",
        "native": "മലയാളം",
        "country": "IN"
    },
    {
        "code": "PA",
        "name": "Punjabi",
        "native": "ਪੰਜਾਬੀ",
        "country": "IN"
    },
    {
        "code": "SW",
        "name": "Swahili",
        "native": "Kiswahili",
        "country": "TZ"
    },
    {
        "code": "AF",
        "name": "Afrikaans",
        "native": "Afrikaans",
        "country": "ZA"
    },
    {
        "code": "SQ",
        "name": "Albanian",
        "native": "Shqip",
        "country": "AL"
    },
    {
        "code": "BE",
        "name": "Belarusian",
        "native": "Беларуская",
        "country": "BY"
    },
    {
        "code": "BS",
        "name": "Bosnian",
        "native": "Bosanski",
        "country": "BA"
    },
    {
        "code": "CA",
        "name": "Catalan",
        "native": "Català",
        "country": "ES"
    },
    {
        "code": "HR",
        "name": "Croatian",
        "native": "Hrvatski",
        "country": "HR"
    },
    {
        "code": "IS",
        "name": "Icelandic",
        "native": "Íslenska",
        "country": "IS"
    },
    {
        "code": "GA",
        "name": "Irish",
        "native": "Gaeilge",
        "country": "IE"
    },
    {
        "code": "MK",
        "name": "Macedonian",
        "native": "Македонски",
        "country": "MK"
    },
    {
        "code": "MS",
        "name": "Malay",
        "native": "Bahasa Melayu",
        "country": "MY"
    },
    {
        "code": "SR",
        "name": "Serbian",
        "native": "Српски",
        "country": "RS"
    },
    {
        "code": "HY",
        "name": "Armenian",
        "native": "Հայերեն",
        "country": "AM"
    },
    {
        "code": "AZ",
        "name": "Azerbaijani",
        "native": "Azərbaycanca",
        "country": "AZ"
    },
    {
        "code": "KA",
        "name": "Georgian",
        "native": "ქართული",
        "country": "GE"
    },
    {
        "code": "KK",
        "name": "Kazakh",
        "native": "Қазақша",
        "country": "KZ"
    },
    {
        "code": "UZ",
        "name": "Uzbek",
        "native": "O‘zbekcha",
        "country": "UZ"
    },
    {
        "code": "ZH-TW",
        "name": "Chinese Traditional",
        "native": "繁體中文",
        "country": "TW"
    }
];

const byCode = new Map(LANGUAGES.map(language => [language.code, language]));
const deepL = new Set('AR BG CS DA DE EL EN ES ET FI FR HE HU ID IT JA KO LT LV NB NL PL PT RO RU SK SL SV TH TR UK VI ZH'.split(' '));

export function getLanguage(code) {
    return byCode.get(String(code ?? '').toUpperCase()) ?? null;
}

export function providerLanguageCode(code, service, isSource = false) {
    const language = getLanguage(code);
    if (!language) return null;
    if (language.code === 'AUTO') return isSource ? 'auto' : null;
    const base = language.code.split('-')[0];
    if (service === 0) {
        if (!deepL.has(base)) return null;
        if (isSource) return base;
        if (language.code === 'ZH-TW') return 'ZH-HANT';
        if (language.code === 'EN') return 'EN-US';
        if (language.code === 'PT') return 'PT-PT';
        return language.code;
    }
    if (base === 'EN') return 'en';
    if (base === 'PT') return language.code === 'PT-BR' ? 'pt-BR' : 'pt';
    if (base === 'ZH') return language.code === 'ZH-TW' ? 'zh-TW' : 'zh-CN';
    if (base === 'NB') return 'no';
    return language.code.toLowerCase();
}

export function languageOptions(nicks, service, isSource) {
    return nicks.map((nick, index) => {
        const code = nick.match(/\(([^()]*)\)$/)?.[1];
        const language = getLanguage(code);
        return language && providerLanguageCode(code, service, isSource) ? {
            ...language, index, nick,
        } : null;
    }).filter(Boolean).sort((a, b) =>
        a.code === 'AUTO' ? -1 : b.code === 'AUTO' ? 1 : a.code.localeCompare(b.code));
}

export function matchesLanguage(language, query, localizedName = '') {
    const normalize = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    const haystack = normalize([language.native, language.name, localizedName, language.code].join(' '));
    return terms.every(term => haystack.includes(term));
}

export const LANGUAGE_USAGE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const LANGUAGE_USAGE_FLOOR = 0.25;

// Old lifetime counters have no dates. Keep them as historical entries, not
// fictitious recent selections, and retain their order while all scores tie.
export function parseLanguageHistory(serialized, legacy = {}, now = Date.now()) {
    let raw;
    try { raw = typeof serialized === 'string' ? JSON.parse(serialized) : serialized; } catch { raw = {}; }
    const normalize = input => Object.fromEntries(Object.entries(input ?? {}).flatMap(([key, value]) => {
        if (key === 'AUTO' || !getLanguage(key)) return [];
        const entry = typeof value === 'number' ? {lastUsed: 0, events: [], legacyCount: value} : value;
        if (!entry || typeof entry !== 'object') return [];
        const events = Array.isArray(entry.events) ? entry.events.filter(time =>
            Number.isSafeInteger(time) && time >= 0 && time <= now && now - time < LANGUAGE_USAGE_WINDOW_MS) : [];
        const legacyCount = Number.isInteger(entry.legacyCount) && entry.legacyCount > 0 && entry.legacyCount <= 0xffffffff ? entry.legacyCount : 0;
        if (entry.dismissed !== true && !events.length && !legacyCount && !(Number.isSafeInteger(entry.lastUsed) && entry.lastUsed > 0)) return [];
        const lastUsed = Math.min(now, events.reduce((latest, time) => Math.max(latest, time),
            Math.max(0, Number.isSafeInteger(entry.lastUsed) ? entry.lastUsed : 0)));
        return [[key, {lastUsed, events, legacyCount, ...(entry.dismissed === true ? {dismissed: true} : {})}]];
    }));
    const history = normalize(raw);
    return Object.keys(history).length ? history : normalize(legacy);
}

// Only recent choices contribute frequency; an ever-used language keeps a floor.
export function rankLanguageOptions(options, usage = {}, localize = name => name, locale, now = Date.now()) {
    const collator = new Intl.Collator(locale, {sensitivity: 'base'});
    const alphabet = (a, b) => collator.compare(localize(a.name), localize(b.name)) || a.code.localeCompare(b.code);
    const history = parseLanguageHistory(usage, {}, now);
    const score = code => history[code] ? LANGUAGE_USAGE_FLOOR + history[code].events.length : 0;
    const frequent = options.filter(option => option.code !== 'AUTO' && history[option.code] && !history[option.code].dismissed)
        .sort((a, b) => score(b.code) - score(a.code) || history[b.code].lastUsed - history[a.code].lastUsed ||
            history[b.code].legacyCount - history[a.code].legacyCount || alphabet(a, b)).slice(0, 5);
    const all = [
        ...options.filter(option => option.code === 'AUTO'),
        ...options.filter(option => option.code !== 'AUTO').sort(alphabet),
    ];
    return {frequent, all};
}

export function recordLanguageUse(usage, code, now = Date.now()) {
    const history = parseLanguageHistory(usage, {}, now);
    if (code !== 'AUTO' && getLanguage(code)) {
        const entry = history[code] && !history[code].dismissed ? history[code] : {lastUsed: 0, events: [], legacyCount: 0};
        history[code] = {...entry, lastUsed: now, events: [...entry.events, now]};
    }
    return history;
}

export function removeFrequentLanguage(usage, code, now = Date.now()) {
    const history = parseLanguageHistory(usage, {}, now);
    // Keep a tombstone so migration from old counters cannot resurrect the entry.
    if (code !== 'AUTO' && getLanguage(code))
        history[code] = {lastUsed: 0, events: [], legacyCount: 0, dismissed: true};
    return history;
}

export function languageFlag(language) {
    if (!language?.country) return '';
    return Array.from(language.country).map(letter => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65)).join('');
}
