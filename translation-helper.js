/**
  * Pure helper functions for Translate Anywhere.
  * These functions do not rely on GJS-specific window manager APIs and can be tested in Node.js.
  */

/**
 * Parses out standard language ISO codes (e.g., 'English (EN)' -> 'EN')
 * @param {string} description - The language description string from preferences
 * @returns {string|null} The country code or null
 */

import {getLanguage, languageFlag} from './language-data.js';
export function parseCountryCode(description) {
    if (!description) return null;
    // Localized names may contain parentheses, e.g. "Englisch (USA) (EN-US)".
    const regex = /\(([^()]*)\)$/;
    let m = regex.exec(description);
    if (m && m.length > 1) {
        return m[1];
    }
    return null;
}

/**
 * Safely formats query parameters for post request payload
 * @param {Object} params - Key-value pair parameters
 * @returns {string} The query string
 */
export function buildRequestQuery(params) {
    return Object.keys(params)
        .map(key => {
            const value = params[key];
            if (value === undefined || value === null) {
                return '';
            }
            const escapedKey = encodeURIComponent(key)
                .replace(/%20/g, '+')
                .replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
            const escapedValue = encodeURIComponent(value)
                .replace(/%20/g, '+')
                .replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
            return `${escapedKey}=${escapedValue}`;
        })
        .filter(part => part !== '')
        .join('&');
}

/**
 * Converts a 2-letter country code or language code to a regional flag emoji
 * @param {string} countryCode - The ISO country or language code (e.g. 'ES', 'PT-BR')
 * @returns {string} The regional flag emoji or empty string
 */
export function getFlagEmoji(countryCode) {
    if (!countryCode) return "";
    const known = getLanguage(countryCode);
    if (known?.country) return languageFlag(known);
    let code = countryCode.toUpperCase();
    if (code === 'AUTO') return "🌐";
    if (code.includes('-')) {
        code = code.split('-')[1];
    }
    
    // Custom language-to-country overrides
    const overrides = {
        'EN': 'GB',
        'JA': 'JP',
        'ZH': 'CN',
        'CS': 'CZ',
        'EL': 'GR',
        'SV': 'SE',
        'DA': 'DK',
        'SL': 'SI',
        'ET': 'EE'
    };
    
    if (overrides[code]) {
        code = overrides[code];
    }
    
    if (code.length === 2) {
        return String.fromCodePoint(
            code.codePointAt(0) - 65 + 0x1F1E6,
            code.codePointAt(1) - 65 + 0x1F1E6
        );
    }
    return "";
}

/**
 * Formats a language code with its flag emoji.
 * @param {string} langCode - The ISO country/language code
 * @returns {string} The formatted label text
 */
export function formatLanguageLabel(langCode, autoLabel = 'Auto') {
    if (!langCode) return "";
    if (langCode.toUpperCase() === 'AUTO') return `🌐 ${autoLabel}`;
    const flag = getFlagEmoji(langCode);
    return flag ? `${flag} ${langCode}` : langCode;
}

/**
 * Extracts the human-readable language name from GSchema enum description
 * (e.g. "English American (EN-US)" -> "English American")
 * @param {string} description - The description from preferences
 * @returns {string} The language name
 */
export function parseLanguageName(description) {
    if (!description) return "";
    const idx = description.indexOf('(');
    if (idx !== -1) {
        return description.substring(0, idx).trim();
    }
    return description;
}

/** Translate display names only; schema nicks and provider codes stay stable.
 * The injected gettext keeps these helpers usable in Node and both GJS processes.
 */
export function localizeLanguageName(description, _ = text => text) {
    const names = {
        'Auto': _('Auto'),
        'Bulgarian': _('Bulgarian'),
        'Czech': _('Czech'),
        'Danish': _('Danish'),
        'German': _('German'),
        'Greek': _('Greek'),
        'English': _('English'),
        'English British': _('English British'),
        'English American': _('English American'),
        'Spanish': _('Spanish'),
        'Estonian': _('Estonian'),
        'Finnish': _('Finnish'),
        'French': _('French'),
        'Hungarian': _('Hungarian'),
        'Indonesian': _('Indonesian'),
        'Italian': _('Italian'),
        'Japanese': _('Japanese'),
        'Lithuanian': _('Lithuanian'),
        'Latvian': _('Latvian'),
        'Dutch': _('Dutch'),
        'Polish': _('Polish'),
        'Portuguese': _('Portuguese'),
        'Portuguese Brazilian': _('Portuguese Brazilian'),
        'Romanian': _('Romanian'),
        'Russian': _('Russian'),
        'Slovak': _('Slovak'),
        'Slovenian': _('Slovenian'),
        'Swedish': _('Swedish'),
        'Turkish': _('Turkish'),
        'Chinese': _('Chinese'),
        'Arabic': _('Arabic'),
        'Ukrainian': _('Ukrainian'),
        'Korean': _('Korean'),
        'Norwegian Bokmål': _('Norwegian Bokmål'),
        'Hebrew': _('Hebrew'),
        'Thai': _('Thai'),
        'Vietnamese': _('Vietnamese'),
        'Hindi': _('Hindi'),
        'Bengali': _('Bengali'),
        'Persian': _('Persian'),
        'Urdu': _('Urdu'),
        'Tamil': _('Tamil'),
        'Telugu': _('Telugu'),
        'Marathi': _('Marathi'),
        'Gujarati': _('Gujarati'),
        'Kannada': _('Kannada'),
        'Malayalam': _('Malayalam'),
        'Punjabi': _('Punjabi'),
        'Swahili': _('Swahili'),
        'Afrikaans': _('Afrikaans'),
        'Albanian': _('Albanian'),
        'Belarusian': _('Belarusian'),
        'Bosnian': _('Bosnian'),
        'Catalan': _('Catalan'),
        'Croatian': _('Croatian'),
        'Icelandic': _('Icelandic'),
        'Irish': _('Irish'),
        'Macedonian': _('Macedonian'),
        'Malay': _('Malay'),
        'Serbian': _('Serbian'),
        'Armenian': _('Armenian'),
        'Azerbaijani': _('Azerbaijani'),
        'Georgian': _('Georgian'),
        'Kazakh': _('Kazakh'),
        'Uzbek': _('Uzbek'),
        'Chinese Traditional': _('Chinese Traditional'),
    };
    const name = parseLanguageName(description);
    return Object.hasOwn(names, name) ? names[name] : name;
}

export function localizeLanguageDescription(description, translate) {
    const name = localizeLanguageName(description, translate);
    const code = parseCountryCode(description);
    return code ? `${name} (${code})` : name;
}



// XKB layouts whose base level has no Latin letters. Mutter's virtual keyboard
// resolves keyvals only in the current layout group, so under these layouts a
// synthetic keyval "c" cannot be typed and Ctrl+C must be sent by physical key.
const NON_LATIN_XKB_LAYOUTS = new Set([
    'af', 'am', 'ara', 'bd', 'bg', 'bt', 'by', 'eg', 'et', 'ge', 'gr', 'il',
    'in', 'iq', 'ir', 'kg', 'kh', 'kz', 'la', 'lk', 'ma', 'mk', 'mm', 'mn',
    'mv', 'np', 'pk', 'rs', 'ru', 'sy', 'th', 'tj', 'ua',
]);

/**
 * Whether the given XKB input source id (e.g. "ru", "ua+phonetic",
 * "rs+latin") is a non-Latin layout that cannot produce the keyval "c".
 * @param {string} xkbId - Input source XKB id ("layout" or "layout+variant")
 * @returns {boolean} True when Ctrl+C must be sent by physical keycode
 */
export function isNonLatinXkbLayout(xkbId) {
    if (!xkbId) return false;
    const [layout, variant = ''] = String(xkbId).toLowerCase().split('+');
    if (variant.includes('latin')) return false;
    if (layout === 'us' && variant === 'rus') return true;
    return NON_LATIN_XKB_LAYOUTS.has(layout);
}
