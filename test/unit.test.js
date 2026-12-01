import assert from "assert";
import { parseCountryCode, buildRequestQuery, getFlagEmoji, formatLanguageLabel, parseLanguageName, localizeLanguageName, localizeLanguageDescription, isNonLatinXkbLayout } from "../translation-helper.js";
import {readFileSync} from 'node:fs';
import {LANGUAGES, getLanguage, languageOptions, matchesLanguage, providerLanguageCode, rankLanguageOptions, recordLanguageUse, parseLanguageHistory, removeFrequentLanguage, LANGUAGE_USAGE_WINDOW_MS} from '../language-data.js';

// ==========================================
// 1. parseCountryCode Tests
// ==========================================
console.log("⏳ Running parseCountryCode tests...");

assert.strictEqual(parseCountryCode("English (EN)"), "EN", "Should extract EN");
assert.strictEqual(parseCountryCode("Spanish (ES)"), "ES", "Should extract ES");
assert.strictEqual(parseCountryCode("Portuguese Brazilian (PT-BR)"), "PT-BR", "Should extract PT-BR");
assert.strictEqual(parseCountryCode("Bulgarian (BG)"), "BG", "Should extract BG");
assert.strictEqual(parseCountryCode(null), null, "Should return null on null");
assert.strictEqual(parseCountryCode(""), null, "Should return null on empty string");
assert.strictEqual(parseCountryCode("NoParentheses"), null, "Should return null on missing parentheses");

console.log("✅ parseCountryCode tests passed successfully!\n");

// ==========================================
// 2. buildRequestQuery Tests
// ==========================================
console.log("⏳ Running buildRequestQuery tests...");

const params = {
    text: "hello world!",
    target_lang: "ES",
    auth_key: "abc-123",
    split_sentences: "1"
};

const query = buildRequestQuery(params);
assert.strictEqual(
    query, 
    "text=hello+world%21&target_lang=ES&auth_key=abc-123&split_sentences=1",
    "Should correctly format and escape URL search queries"
);

console.log("✅ buildRequestQuery tests passed successfully!\n");

// ==========================================
// 3. getFlagEmoji and formatLanguageLabel Tests
// ==========================================
console.log("⏳ Running getFlagEmoji and formatLanguageLabel tests...");

assert.strictEqual(getFlagEmoji("ES"), "🇪🇸", "ES should map to Spain flag");
assert.strictEqual(getFlagEmoji("EN"), "🇬🇧", "EN should map to UK flag");
assert.strictEqual(getFlagEmoji("EN-US"), "🇺🇸", "EN-US should map to US flag");
assert.strictEqual(getFlagEmoji("PT-BR"), "🇧🇷", "PT-BR should map to Brazil flag");
assert.strictEqual(getFlagEmoji("ET"), "🇪🇪", "ET should map to Estonia flag");
assert.strictEqual(getFlagEmoji("ZH"), "🇨🇳", "ZH should map to China flag");
assert.strictEqual(getFlagEmoji(null), "", "Null should return empty string");
assert.strictEqual(getFlagEmoji(""), "", "Empty string should return empty string");

assert.strictEqual(formatLanguageLabel("DE"), "🇩🇪 DE", "DE should be formatted as 🇩🇪 DE");
assert.strictEqual(formatLanguageLabel(null), "", "Null should be formatted as empty string");
assert.strictEqual(formatLanguageLabel(""), "", "Empty string should be formatted as empty string");
assert.strictEqual(formatLanguageLabel('AUTO'), '🌐 Auto');
assert.strictEqual(formatLanguageLabel('AUTO', 'Авто'), '🌐 Авто');
assert.strictEqual(formatLanguageLabel('RU', 'Авто'), '🇷🇺 RU');

const fakeGettext = text => `translated:${text}`;
assert.strictEqual(localizeLanguageName('English American (EN-US)', fakeGettext), 'translated:English American');
assert.strictEqual(localizeLanguageName('Russian (RU)'), 'Russian');
assert.strictEqual(localizeLanguageDescription('Unknown (XX)', fakeGettext), 'Unknown (XX)');
assert.strictEqual(localizeLanguageDescription(null, fakeGettext), '');
const schema = readFileSync(new URL('../schemas/org.gnome.shell.extensions.translate-anywhere.gschema.xml', import.meta.url), 'utf8');
const enumValues = role => [...schema.match(new RegExp(role + '-lang">([\\s\\S]*?)</enum>'))[1]
    .matchAll(/value="(\d+)" nick="([^"]+)"/g)].map(match => ({index: Number(match[1]), nick: match[2]}));
const sources = enumValues('source'), targets = enumValues('target');
const legacySource = 'AUTO BG CS DA DE EL EN ES ET FI FR HU ID IT JA LT LV NL PL PT RO RU SK SL SV TR ZH'.split(' ');
const legacyTarget = 'BG CS DA DE EL EN-GB EN-US ES ET FI FR HU ID IT JA LT LV NL PL PT-PT PT-BR RO RU SK SL SV TR ZH'.split(' ');
for (const [values, codes] of [[sources, legacySource], [targets, legacyTarget]]) {
    for (let index = 0; index < codes.length; index++) {
        assert.equal(values[index].index, index);
        assert.equal(parseCountryCode(values[index].nick), codes[index], 'Existing settings enum values must not change');
    }
}
assert.equal(LANGUAGES.length, 67);
const googleSource = languageOptions(sources.map(value => value.nick), 1, true);
const googleTarget = languageOptions(targets.map(value => value.nick), 1, false);
const deepLTarget = languageOptions(targets.map(value => value.nick), 0, false);
assert.equal(googleSource.length, 67);
assert.equal(googleTarget.length, 66);
assert.ok(!googleTarget.some(option => option.code === 'AUTO'));
assert.ok(googleTarget.some(option => option.code === 'HI'));
assert.ok(!deepLTarget.some(option => option.code === 'HI'));
assert.ok(deepLTarget.some(option => option.code === 'UK'));
assert.equal(providerLanguageCode('EN-GB', 0, true), 'EN');
assert.equal(providerLanguageCode('PT-BR', 0, true), 'PT');
assert.equal(providerLanguageCode('ZH-TW', 0, false), 'ZH-HANT');
assert.equal(providerLanguageCode('ZH-TW', 1, false), 'zh-TW');
assert.equal(providerLanguageCode('NB', 1, false), 'no');
assert.equal(providerLanguageCode('HI', 0, false), null);
assert.equal(providerLanguageCode('AUTO', 1, false), null);
assert.equal(providerLanguageCode('unknown', 1, true), null);
assert.ok(matchesLanguage(getLanguage('RU'), 'рус'));
assert.ok(matchesLanguage(getLanguage('RU'), 'Russisch', 'Russisch'));
assert.ok(matchesLanguage(getLanguage('CS'), 'cestina'));
assert.ok(matchesLanguage(getLanguage('ZH-TW'), 'zh-tw'));
assert.ok(!matchesLanguage(getLanguage('RU'), 'no such language'));
assert.equal(getFlagEmoji('UK'), '🇺🇦');
assert.equal(getFlagEmoji('KO'), '🇰🇷');
const ranked = rankLanguageOptions(googleSource, {UK: 8, JA: 4, HI: 4}, name => name, 'en');
assert.equal(ranked.all[0].code, 'AUTO');
assert.equal(ranked.frequent[0].code, 'UK');
assert.equal(ranked.frequent.length, 3);
assert.equal(new Set(ranked.all.map(option => option.code)).size, googleSource.length);
assert.ok(ranked.all.some(option => option.code === 'UK'), 'Favorites remain in the full list');
const alphabetic = ranked.all.filter(option => option.code !== 'AUTO').map(option => option.name);
assert.deepEqual(alphabetic, [...alphabetic].sort(new Intl.Collator('en', {sensitivity: 'base'}).compare));
const historyNow = Date.UTC(2026, 10, 30, 12);
assert.deepEqual(recordLanguageUse({RU: 3}, 'RU', historyNow), {RU: {lastUsed: historyNow, events: [historyNow], legacyCount: 3}});
assert.deepEqual(recordLanguageUse({RU: 3}, 'AUTO', historyNow), {RU: {lastUsed: 0, events: [], legacyCount: 3}});
assert.deepEqual(recordLanguageUse({invalid: 5, EN: -1}, 'DE', historyNow), {DE: {lastUsed: historyNow, events: [historyNow], legacyCount: 0}});
const defaults = rankLanguageOptions(googleSource, {}, name => name, 'en');
assert.deepEqual(defaults.frequent, [], 'No favorites before the first selection');
const fullHistory = {RU: 7, DE: 6, EN: 5, FR: 4, ES: 3, HI: 1};
const initialFive = rankLanguageOptions(googleSource, fullHistory, name => name, 'en');
assert.equal(initialFive.frequent.length, 5);
assert.ok(!initialFive.frequent.some(option => option.code === 'HI'));
const changedHistory = {...fullHistory, HI: 8};
const replaced = rankLanguageOptions(googleSource, changedHistory, name => name, 'en');
assert.equal(replaced.frequent[0].code, 'HI');
assert.ok(!replaced.frequent.some(option => option.code === 'ES'));
assert.deepEqual(initialFive.all, replaced.all, 'Usage never moves entries in the full list');
const expired = historyNow - LANGUAGE_USAGE_WINDOW_MS;
const sevenDayHistory = {
    RU: {lastUsed: expired - 1, events: Array(1000).fill(expired - 1)},
    DE: {lastUsed: historyNow, events: [historyNow]},
    FR: {lastUsed: expired, events: [expired]},
};
const timed = rankLanguageOptions(googleSource, sevenDayHistory, name => name, 'en', historyNow);
assert.equal(timed.frequent[0].code, 'DE', 'One recent choice beats years of old choices');
assert.equal(parseLanguageHistory(sevenDayHistory, {}, historyNow).FR.events.length, 0, 'The seven-day boundary is exclusive');
assert.ok(timed.frequent.some(option => option.code === 'RU'), 'Old languages retain the minimum weight');
const afterLongPause = rankLanguageOptions(googleSource, sevenDayHistory, name => name, 'en', historyNow + 365 * 86400000);
assert.equal(afterLongPause.frequent.length, 3, 'A long pause must not empty favorites');
assert.equal(afterLongPause.frequent[0].code, 'DE', 'Equal floor scores prefer the last-used language');
const pruned = recordLanguageUse(sevenDayHistory, 'UK', historyNow + 1);
assert.equal(pruned.RU.events.length, 0);
assert.equal(pruned.UK.events.length, 1);
assert.equal(rankLanguageOptions(googleSource, pruned, name => name, 'en', historyNow + 1).frequent[0].code, 'UK');
const migrated = parseLanguageHistory('{}', {RU: 5000, DE: 2000}, historyNow);
assert.equal(migrated.RU.events.length, 0, 'Lifetime counters cannot be treated as recent selections');
assert.equal(rankLanguageOptions(googleSource, recordLanguageUse(migrated, 'UK', historyNow), name => name, 'en', historyNow).frequent[0].code, 'UK');
assert.deepEqual(parseLanguageHistory('broken JSON', {}, historyNow), {});
const sixOld = Object.fromEntries(['RU', 'DE', 'EN', 'FR', 'ES', 'HI'].map((code, index) => [code, {lastUsed: expired - index, events: []}]));
const newEntry = recordLanguageUse(sixOld, 'JA', historyNow);
const newFive = rankLanguageOptions(googleSource, newEntry, name => name, 'en', historyNow);
assert.equal(newFive.frequent.length, 5);
assert.equal(newFive.frequent[0].code, 'JA', 'New recent languages immediately enter the capped group');
const removed = removeFrequentLanguage(migrated, 'RU', historyNow);
assert.ok(!rankLanguageOptions(googleSource, removed, name => name, 'en', historyNow).frequent.some(option => option.code === 'RU'));
assert.ok(rankLanguageOptions(googleSource, removed, name => name, 'en', historyNow).all.some(option => option.code === 'RU'));
assert.deepEqual(removed.DE, migrated.DE, 'Removing one favorite preserves other history');
const onlyRemoved = removeFrequentLanguage({RU: 5000}, 'RU', historyNow);
const reloadedRemoved = parseLanguageHistory(JSON.stringify(onlyRemoved), {RU: 5000}, historyNow);
assert.equal(rankLanguageOptions(googleSource, reloadedRemoved, name => name, 'en', historyNow).frequent.length, 0, 'Legacy counters must not resurrect dismissed favorites');
const reselected = recordLanguageUse(reloadedRemoved, 'RU', historyNow + 1);
assert.equal(reselected.RU.events.length, 1);
assert.equal(reselected.RU.legacyCount, 0, 'Explicit reselection starts fresh');
assert.ok(!reselected.RU.dismissed);
for (const match of schema.matchAll(/nick="([^"\n]+\([^)]+\))"/g)) {
    const raw = match[1];
    const localized = localizeLanguageDescription(raw, fakeGettext);
    assert.ok(localized.startsWith('translated:'), `Missing language name: ${raw}`);
    assert.strictEqual(parseCountryCode(localized), parseCountryCode(raw), 'Localization must preserve provider codes');
}

assert.strictEqual(parseLanguageName("English American (EN-US)"), "English American", "Should extract English American");
assert.strictEqual(parseLanguageName("Spanish (ES)"), "Spanish", "Should extract Spanish");
assert.strictEqual(parseLanguageName("NoParens"), "NoParens", "Should return string directly if no parentheses");
assert.strictEqual(parseLanguageName(null), "", "Null should return empty string");

console.log("✅ getFlagEmoji and formatLanguageLabel tests passed successfully!\n");

// ==========================================
// isNonLatinXkbLayout Tests
// ==========================================
console.log("⏳ Running isNonLatinXkbLayout tests...");

assert.strictEqual(isNonLatinXkbLayout("ru"), true, "ru is Cyrillic");
assert.strictEqual(isNonLatinXkbLayout("ua+phonetic"), true, "ua variants stay Cyrillic");
assert.strictEqual(isNonLatinXkbLayout("us+rus"), true, "us+rus is Russian phonetic");
assert.strictEqual(isNonLatinXkbLayout("gr"), true, "gr is Greek");
assert.strictEqual(isNonLatinXkbLayout("rs+latin"), false, "rs+latin is Latin");
assert.strictEqual(isNonLatinXkbLayout("de"), false, "de is Latin");
assert.strictEqual(isNonLatinXkbLayout("us+dvorak"), false, "Dvorak is Latin");
assert.strictEqual(isNonLatinXkbLayout(""), false, "Empty id is treated as Latin");
assert.strictEqual(isNonLatinXkbLayout(null), false, "Null id is treated as Latin");

console.log("✅ isNonLatinXkbLayout tests passed successfully!\n");

console.log("🎉 All unit tests passed successfully!");

