// Per-extension translations: never change LANGUAGE, LC_ALL or the Shell's locale.
export const INTERFACE_LANGUAGES = [
    {id: 'system', name: null}, {id: 'en', name: 'English'},
    {id: 'de', name: 'Deutsch'}, {id: 'es', name: 'Español'},
    {id: 'nl', name: 'Nederlands'}, {id: 'ru', name: 'Русский'},
    {id: 'fr', name: 'Français'}, {id: 'pt', name: 'Português'},
    {id: 'zh_CN', name: '简体中文'},
];

export function decodeMessageCatalog(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.byteLength < 28) throw new Error('Invalid MO header');
    const little = view.getUint32(0, true) === 0x950412de;
    if (!little && view.getUint32(0, false) !== 0x950412de) throw new Error('Invalid MO magic');
    const uint = offset => view.getUint32(offset, little);
    const count = uint(8), originals = uint(12), translations = uint(16);
    if (originals + count * 8 > bytes.length || translations + count * 8 > bytes.length)
        throw new Error('Invalid MO tables');
    const decoder = new TextDecoder('utf-8');
    const read = offset => {
        const length = uint(offset), start = uint(offset + 4);
        if (start + length > bytes.length) throw new Error('Invalid MO string');
        return decoder.decode(bytes.subarray(start, start + length)).split('\0')[0];
    };
    return new Map(Array.from({length: count}, (_, index) => [read(originals + index * 8), read(translations + index * 8)]));
}

export class InterfaceTranslations {
    constructor(systemGettext = text => text) {
        this.systemGettext = systemGettext;
        this.language = 'system';
        this.messages = new Map();
    }

    setLanguage(language, loadCatalog) {
        this.language = INTERFACE_LANGUAGES.some(option => option.id === language) ? language : 'system';
        this.messages = new Map();
        if (this.language !== 'system' && this.language !== 'en') {
            try { this.messages = decodeMessageCatalog(loadCatalog(this.language)); }
            catch (error) { console.error(`Translate Anywhere: cannot load ${this.language} catalog: ${error.message}`); }
        }
    }

    gettext(text) {
        if (this.language === 'system') return this.systemGettext(text);
        return this.messages.get(text) || text;
    }
}
