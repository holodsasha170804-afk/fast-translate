import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {InterfaceTranslations, decodeMessageCatalog} from '../interface-language.js';

const metadata = JSON.parse(readFileSync('metadata.json', 'utf8'));
const domain = metadata['gettext-domain'];
const locales = ['de', 'es', 'nl', 'ru', 'fr', 'pt', 'zh_CN'];
const examples = {de: 'Übersetzen', es: 'Traducir', nl: 'Vertalen', ru: 'Перевести', fr: 'Traduire', pt: 'Traduzir', zh_CN: '翻译'};
const temporary = mkdtempSync(join(tmpdir(), 'translate-anywhere-localization-'));

function msgids(po) {
    return po.split(/\n\n/).flatMap(block => {
        const match = block.match(/^msgid (".*"(?:\n".*")*)/m);
        if (!match) return [];
        const value = match[1].split('\n').map(line => JSON.parse(line)).join('');
        return value ? [value] : [];
    });
}

// Decode the GNU MO tables, including headers. This validates what GNOME ships,
// not just whether the editable PO file contains a nonempty msgstr.
function messages(bytes) {
    const littleEndian = bytes.readUInt32LE(0) === 0x950412de;
    assert.ok(littleEndian || bytes.readUInt32BE(0) === 0x950412de, 'Invalid MO magic');
    const uint = offset => littleEndian ? bytes.readUInt32LE(offset) : bytes.readUInt32BE(offset);
    const count = uint(8), originals = uint(12), translations = uint(16);
    const string = offset => bytes.subarray(uint(offset + 4), uint(offset + 4) + uint(offset)).toString('utf8');
    return new Map(Array.from({length: count}, (_, index) => [string(originals + index * 8), string(translations + index * 8)]));
}

try {
    const sources = readdirSync('.').filter(file => file.endsWith('.js'));
    const schemas = readdirSync('schemas').filter(file => file.endsWith('.xml')).map(file => join('schemas', file));
    const extracted = execFileSync('xgettext', ['--from-code=UTF-8', '--keyword=_', '--output=-', ...sources, ...schemas], {encoding: 'utf8'});
    const expected = new Set(msgids(extracted));
    assert.deepEqual(new Set(msgids(readFileSync('po/messages.pot', 'utf8'))), expected, 'Translation template is stale; run scripts/update-pot.sh');
    const zip = `${metadata.uuid}.shell-extension.zip`;
    const interfaceText = new InterfaceTranslations(() => 'System translation');
    assert.throws(() => decodeMessageCatalog(new Uint8Array(4)), /header/);
    assert.throws(() => decodeMessageCatalog(new Uint8Array(28)), /magic/);

    for (const language of locales) {
        const po = readFileSync(`po/${language}.po`, 'utf8');
        assert.ok(!/^#~|^#,.*\bfuzzy\b/m.test(po), `${language}: obsolete or fuzzy translations`);
        const compiled = join(temporary, `${language}.mo`);
        execFileSync('msgfmt', ['--check', '--output-file', compiled, `po/${language}.po`]);
        const sourceMessages = messages(readFileSync(compiled));
        const catalog = execFileSync('unzip', ['-p', zip, `locale/${language}/LC_MESSAGES/${domain}.mo`]);
        const packedMessages = messages(catalog);
        interfaceText.setLanguage(language, () => catalog);
        assert.equal(interfaceText.gettext('Translate'), examples[language], `${language}: explicit interface override`);
        assert.equal(interfaceText.gettext('Untranslated message'), 'Untranslated message');
        assert.deepEqual(packedMessages, sourceMessages, `${language}: compiled ZIP catalog is stale`);
        assert.deepEqual(new Set([...packedMessages.keys()].filter(Boolean)), expected, `${language}: missing or obsolete messages`);
        for (const key of expected) assert.ok(packedMessages.get(key), `${language}: untranslated ${key}`);
        assert.equal(packedMessages.get('Translate'), examples[language]);
        assert.match(packedMessages.get(''), new RegExp(`Language: ${language}\\n`));
        assert.match(packedMessages.get(''), /charset=UTF-8/);
        const outputDir = join(temporary, language, 'LC_MESSAGES');
        mkdirSync(outputDir, {recursive: true});
        writeFileSync(join(outputDir, `${domain}.mo`), catalog);
        console.log(`✓ ${language}: ${expected.size} complete, packaged translations`);
    }

    interfaceText.setLanguage('en');
    assert.equal(interfaceText.gettext('Translate'), 'Translate');
    interfaceText.setLanguage('system');
    assert.equal(interfaceText.gettext('Translate'), 'System translation');
    interfaceText.setLanguage('invalid');
    assert.equal(interfaceText.language, 'system');

    // Real GJS gettext + GTK, in fresh processes. Never change the desktop locale.
    // GNU gettext disables LANGUAGE overrides under the C locale. Reuse any
    // installed non-C locale; LANGUAGE selects the catalog independently.
    const systemLocale = execFileSync('locale', ['-a'], {encoding: 'utf8'})
        .trim().split('\n').find(value => !/^(C(?:[.-]utf-?8)?|POSIX)$/i.test(value));
    if (!systemLocale) console.log('Real gettext/GTK locale smoke skipped: no non-C system locale installed');
    for (const language of systemLocale ? ['de', 'ru', 'zh_CN'] : []) {
        execFileSync('gjs', ['-m', 'test/prefs-validator.js'], {
            env: {...process.env, LC_ALL: systemLocale, LANGUAGE: language,
                TRANSLATE_ANYWHERE_TEST_LOCALEDIR: temporary,
                TRANSLATE_ANYWHERE_EXPECTED_TRANSLATE: examples[language]},
            stdio: 'inherit',
        });
    }
    console.log('Localization coverage and packaged gettext/GTK checks passed');
} finally {
    rmSync(temporary, {recursive: true, force: true});
}
