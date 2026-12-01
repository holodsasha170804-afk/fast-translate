/*
 * translate-anywhere@holodsasha170804-afk.github.io
 *
 * Copyright (c) 2022 Lorenzo Carbonell Cerezo <a.k.a. atareao>
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to
 * deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
 * sell copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
 */

import Gtk from "gi://Gtk?version=4.0";
import Adw from "gi://Adw";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Gettext from "gettext";
import Gdk from "gi://Gdk?version=4.0";
import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import {InterfaceTranslations, INTERFACE_LANGUAGES} from './interface-language.js';
import {localizeLanguageDescription} from './translation-helper.js';
import {languageOptions} from './language-data.js';

// US QWERTY base-level characters by evdev keycode, used when the keymap
// exposes no Latin group for the pressed key (e.g. only "ru" is loaded).
const EVDEV_QWERTY = {
    2: '1', 3: '2', 4: '3', 5: '4', 6: '5', 7: '6', 8: '7', 9: '8', 10: '9', 11: '0',
    16: 'q', 17: 'w', 18: 'e', 19: 'r', 20: 't', 21: 'y', 22: 'u', 23: 'i', 24: 'o', 25: 'p',
    30: 'a', 31: 's', 32: 'd', 33: 'f', 34: 'g', 35: 'h', 36: 'j', 37: 'k', 38: 'l',
    44: 'z', 45: 'x', 46: 'c', 47: 'v', 48: 'b', 49: 'n', 50: 'm',
};
const XKB_EVDEV_OFFSET = 8;

function isAsciiKeyval(keyval) {
    return keyval >= 0x21 && keyval <= 0x7e;
}

/**
 * Returns a Latin keyval for the pressed physical key. When the active layout
 * is non-Latin (Cyrillic, Greek, ...), the recorded keyval (e.g. Cyrillic_u)
 * would never fire under the Latin layout, so resolve the same physical key
 * in another layout group, falling back to its US QWERTY letter.
 */
function latinKeyvalFor(controller, keyval, keycode) {
    if (keyval <= 0xff) {
        return keyval;
    }
    try {
        const display = controller.get_widget()?.get_display() ?? Gdk.Display.get_default();
        for (let group = 0; group < 4; group++) {
            const [ok, groupKeyval] = display.translate_key(keycode, 0, group);
            if (ok && isAsciiKeyval(groupKeyval)) {
                return Gdk.keyval_to_lower(groupKeyval);
            }
        }
    } catch (e) {
        console.error(`Translate Anywhere: keycode lookup failed: ${e.message || e}`);
    }
    const qwerty = EVDEV_QWERTY[keycode - XKB_EVDEV_OFFSET];
    return qwerty ? Gdk.unicode_to_keyval(qwerty.charCodeAt(0)) : keyval;
}

export default class TranslateAnywherePreferences extends ExtensionPreferences {
    constructor(metadata) {
        super(metadata);
        this.initTranslations(this.metadata['gettext-domain']);
    }

    fillPreferencesWindow(window) {
        window.set_title(this.metadata.name ?? 'Translate Anywhere');
        const settings = this.getSettings();
        const firstSetup = !settings.get_boolean('setup-complete');
        if (firstSetup) {
            // Stage edits until confirmation, including the suggested shortcut.
            settings.delay();
            if (settings.get_user_value('translate-anywhere-quick-translate') === null)
                settings.set_strv('translate-anywhere-quick-translate', ['<Control><Alt>e']);
        }

        const supportStyles = new Gtk.CssProvider();
        supportStyles.load_from_path(`${this.path}/prefs.css`);
        const display = window.get_display();
        Gtk.StyleContext.add_provider_for_display(display, supportStyles, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        const domain = this.metadata['gettext-domain'];
        const interfaceText = new InterfaceTranslations(Gettext.domain(domain).gettext);
        const loadLanguage = () => interfaceText.setLanguage(settings.get_string('interface-language'), locale =>
            Gio.File.new_for_path(`${this.path}/locale/${locale}/LC_MESSAGES/${domain}.mo`).load_contents(null)[1]);
        loadLanguage();
        const view = this._buildPages(window, settings, firstSetup, text => interfaceText.gettext(text));

        let refreshId = 0;
        const languageChangedId = settings.connect('changed::interface-language', () => {
            if (refreshId) return;
            // Let GTK finish handling the choice before updating the labels and models.
            refreshId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                refreshId = 0;
                loadLanguage();
                view.retranslate();
                return GLib.SOURCE_REMOVE;
            });
        });
        window.connect('unrealize', () => {
            if (refreshId) GLib.Source.remove(refreshId);
            settings.disconnect(languageChangedId);
            view.disconnect();
            Gtk.StyleContext.remove_provider_for_display(display, supportStyles);
        });
    }

    _buildPages(window, settings, firstSetup, translate) {
        const translations = [];
        const _ = message => () => translate(message);
        const localize = update => {
            update();
            translations.push(update);
        };
        // Resolve translated properties at creation and update them on the same widgets.
        const create = (Type, properties) => {
            const initial = {...properties};
            const localized = Object.entries(properties).filter(([, value]) => typeof value === 'function');
            for (const [key, getText] of localized) initial[key] = getText();
            const widget = new Type(initial);
            for (const [key, getText] of localized)
                translations.push(() => { widget[key] = getText(); });
            return widget;
        };
        const settingsHandlers = [];
        const watch = (key, callback) => {
            settingsHandlers.push(settings.connect(`changed::${key}`, callback));
        };
        // ----------------- PREFERENCES PAGE -----------------
        const preferencesPage = create(Adw.PreferencesPage, {
            title: firstSetup ? _('First-time setup') : _('Preferences'),
            icon_name: 'preferences-other-symbolic',
        });
        window.add(preferencesPage);
        if (firstSetup) {
            preferencesPage.add(create(Adw.PreferencesGroup, {
                title: _('First-time setup'),
                description: _('Choose your translation service, languages and Quick Translate shortcut. Confirm your settings to enable translation.'),
            }));
        }

        // Group 1: General
        const langGroup = create(Adw.PreferencesGroup, {
            title: _('General'),
            description: _('Google needs no key. DeepL needs an API key.'),
        });
        preferencesPage.add(langGroup);

        const interfaceLanguageRow = create(Adw.ComboRow, {
            title: _('Interface language'),
            model: Gtk.StringList.new(INTERFACE_LANGUAGES.map(option => option.name ?? _('System default')())),
        });
        interfaceLanguageRow.selected = Math.max(0, INTERFACE_LANGUAGES.findIndex(option => option.id === settings.get_string('interface-language')));
        let updatingInterfaceLanguages = false;
        interfaceLanguageRow.connect('notify::selected', () => {
            if (updatingInterfaceLanguages) return;
            const option = INTERFACE_LANGUAGES[interfaceLanguageRow.selected];
            if (option) settings.set_string('interface-language', option.id);
        });
        translations.push(() => {
            updatingInterfaceLanguages = true;
            const selected = Math.max(0, INTERFACE_LANGUAGES.findIndex(option => option.id === settings.get_string('interface-language')));
            interfaceLanguageRow.model.splice(0, 1, [_('System default')()]);
            interfaceLanguageRow.selected = selected;
            updatingInterfaceLanguages = false;
        });
        langGroup.add(interfaceLanguageRow);

        // Translation Service Combo
        const serviceKey = settings.settings_schema.get_key('translation-service');
        const serviceEnums = serviceKey.get_range().deep_unpack()[1].deep_unpack();
        const serviceRow = create(Adw.ComboRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Translation Service'),
            model: Gtk.StringList.new(serviceEnums),
        });
        serviceRow.selected = settings.get_enum('translation-service');
        serviceRow.connect('notify::selected', () => {
            settings.set_enum('translation-service', serviceRow.selected);
            updateServiceVisibility();
        });
        watch('translation-service', () => {
            serviceRow.selected = settings.get_enum('translation-service');
            updateServiceVisibility();
        });
        langGroup.add(serviceRow);

        // Source Language Combo
        const sourceKey = settings.settings_schema.get_key('source-lang');
        const sourceEnums = sourceKey.get_range().deep_unpack()[1].deep_unpack();
        const sourceLangRow = create(Adw.ComboRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Source Language'),
            subtitle: _('Default source language'),
            model: Gtk.StringList.new([]),
        });
        let sourceChoices = [];
        let targetChoices = [];
        let rebuildingLanguages = false;
        sourceLangRow.connect('notify::selected', () => {
            if (!rebuildingLanguages && sourceChoices[sourceLangRow.selected])
                settings.set_enum('source-lang', sourceChoices[sourceLangRow.selected].index);
        });
        watch('source-lang', () => {
            if (!rebuildingLanguages) sourceLangRow.selected = sourceChoices.findIndex(option => option.index === settings.get_enum('source-lang'));
        });
        langGroup.add(sourceLangRow);

        // Target Language Combo
        const targetKey = settings.settings_schema.get_key('target-lang');
        const targetEnums = targetKey.get_range().deep_unpack()[1].deep_unpack();
        const targetLangRow = create(Adw.ComboRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Target Language'),
            subtitle: _('Default target language'),
            model: Gtk.StringList.new([]),
        });
        targetLangRow.connect('notify::selected', () => {
            if (!rebuildingLanguages && targetChoices[targetLangRow.selected])
                settings.set_enum('target-lang', targetChoices[targetLangRow.selected].index);
        });
        watch('target-lang', () => {
            if (!rebuildingLanguages) targetLangRow.selected = targetChoices.findIndex(option => option.index === settings.get_enum('target-lang'));
        });
        langGroup.add(targetLangRow);

        function rebuildLanguages() {
            rebuildingLanguages = true;
            try {
                const service = settings.get_enum('translation-service');
                sourceChoices = languageOptions(sourceEnums, service, true);
                targetChoices = languageOptions(targetEnums, service, false);
                for (const [key, row, choices, fallback] of [
                    ['source-lang', sourceLangRow, sourceChoices, 'AUTO'],
                    ['target-lang', targetLangRow, targetChoices, 'EN-US'],
                ]) {
                    if (!choices.length) continue;
                    let selected = choices.findIndex(option => option.index === settings.get_enum(key));
                    if (selected < 0) {
                        selected = choices.findIndex(option => option.code === fallback);
                        settings.set_enum(key, choices[selected].index);
                    }
                    row.model = Gtk.StringList.new(choices.map(option => localizeLanguageDescription(option.nick, translate)));
                    row.selected = selected;
                }
            } finally {
                rebuildingLanguages = false;
            }
        }
        watch('translation-service', rebuildLanguages);
        localize(rebuildLanguages);

        // Group 2: DeepL (API key + advanced options, DeepL only)
        const apiGroup = create(Adw.PreferencesGroup, {
            title: _('DeepL'),
            description: _('API key and advanced options. Only used when DeepL is selected.'),
        });
        preferencesPage.add(apiGroup);

        // API Key Entry (masked: this is a credential)
        const apikeyRow = create(Adw.PasswordEntryRow, {
            title: _('API Key'),
            use_markup: false,
        });
        settings.bind('apikey', apikeyRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        apiGroup.add(apikeyRow);

        // Advanced expander: endpoint + niche DeepL flags most users never touch
        const advancedExpander = create(Adw.ExpanderRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Advanced'),
            subtitle: _('URL, formality and formatting'),
        });
        apiGroup.add(advancedExpander);

        // URL Entry
        const urlRow = create(Adw.EntryRow, {
            title: _('API URL'),
        });
        settings.bind('url', urlRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        advancedExpander.add_row(urlRow);

        // Formality Combo (DeepL only, lives here instead of General)
        const formalityKey = settings.settings_schema.get_key('formality');
        const formalityEnums = formalityKey.get_range().deep_unpack()[1].deep_unpack();
        const formalityLabels = {default: _('Default'), more: _('More formal'), less: _('Less formal')};
        const formalityRow = create(Adw.ComboRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Formality'),
            subtitle: _('Prefer formal or informal wording'),
            model: Gtk.StringList.new(formalityEnums.map(value => formalityLabels[value]?.() ?? value)),
        });
        formalityRow.selected = settings.get_enum('formality');
        let updatingFormality = false;
        formalityRow.connect('notify::selected', () => {
            if (updatingFormality) return;
            settings.set_enum('formality', formalityRow.selected);
        });
        watch('formality', () => {
            formalityRow.selected = settings.get_enum('formality');
        });
        translations.push(() => {
            updatingFormality = true;
            const selected = settings.get_enum('formality');
            formalityRow.model.splice(0, formalityEnums.length, formalityEnums.map(value => formalityLabels[value]?.() ?? value));
            formalityRow.selected = selected;
            updatingFormality = false;
        });
        advancedExpander.add_row(formalityRow);

        const splitRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Split Sentences'),
            subtitle: _('Split input into sentences before translating'),
        });
        settings.bind('split-sentences', splitRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        advancedExpander.add_row(splitRow);

        const preserveRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Preserve Formatting'),
            subtitle: _('Keep capitalization, spacing and newlines'),
        });
        settings.bind('preserve-formatting', preserveRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        advancedExpander.add_row(preserveRow);

        // Group 3: Panel Popup
        const autoGroup = create(Adw.PreferencesGroup, {
            title: _('Panel Popup'),
            description: _('What happens when the top-bar popup opens.'),
        });
        preferencesPage.add(autoGroup);

        const autoPasteRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Auto Paste'),
            subtitle: _('Fill input with clipboard when popup opens'),
        });
        settings.bind('auto-paste', autoPasteRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoPasteRow);

        const autoTranslateRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Auto Translate'),
        });
        settings.bind('auto-translate', autoTranslateRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoTranslateRow);

        const autoCopyRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Auto Copy Result'),
            subtitle: _('Copy panel result to clipboard'),
        });
        settings.bind('auto-copy', autoCopyRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoCopyRow);

        // Group 4: Quick Translate
        const quickTranslateGroup = create(Adw.PreferencesGroup, {
            title: _('Quick Translate'),
            description: firstSetup
                ? _('Quick Translate copies the selection through the clipboard and sends it to your chosen translation service. Clear the shortcut to keep Quick Translate off.')
                : _('Select text in any application, then use the shortcut to copy and translate it.'),
        });
        preferencesPage.add(quickTranslateGroup);

        const shortcutRow = create(Adw.ActionRow, {
            title: _('Quick Translate Shortcut'),
            subtitle_lines: 0,
            activatable: true,
            focusable: true,
        });
        const shortcutLabel = create(Gtk.ShortcutLabel, {
            valign: Gtk.Align.CENTER,
            disabled_text: _('None'),
        });
        shortcutRow.add_suffix(shortcutLabel);

        const updateShortcutLabel = () => {
            shortcutLabel.accelerator = settings.get_strv('translate-anywhere-quick-translate')[0] || '';
        };
        updateShortcutLabel();
        watch('translate-anywhere-quick-translate', updateShortcutLabel);

        shortcutRow.connect('activated', () => {
            shortcutRow.grab_focus();
        });

        const shortcutFocus = new Gtk.EventControllerFocus();
        shortcutRow.add_controller(shortcutFocus);
        const shortcutHintDefault = _('Click this row, then press keys to set the shortcut. Press Esc to clear it.');
        const shortcutHintCapturing = _('Press keys now, Esc to clear…');
        const updateShortcutHint = () => {
            shortcutRow.subtitle = (shortcutFocus.contains_focus ? shortcutHintCapturing : shortcutHintDefault)();
        };
        shortcutFocus.connect('notify::contains-focus', updateShortcutHint);
        localize(updateShortcutHint);

        const controller = new Gtk.EventControllerKey();
        shortcutRow.add_controller(controller);
        controller.connect('key-pressed', (controller, keyval, keycode, state) => {
            // Ignore pure-modifier presses; wait for the real combo.
            switch (keyval) {
                case Gdk.KEY_Control_L:
                case Gdk.KEY_Control_R:
                case Gdk.KEY_Shift_L:
                case Gdk.KEY_Shift_R:
                case Gdk.KEY_Alt_L:
                case Gdk.KEY_Alt_R:
                case Gdk.KEY_Meta_L:
                case Gdk.KEY_Meta_R:
                case Gdk.KEY_Super_L:
                case Gdk.KEY_Super_R:
                case Gdk.KEY_Hyper_L:
                case Gdk.KEY_Hyper_R:
                case Gdk.KEY_ISO_Level3_Shift:
                case Gdk.KEY_Caps_Lock:
                case Gdk.KEY_Num_Lock:
                    return true;
            }

            const mask = state & Gtk.accelerator_get_default_mod_mask();

            if (keyval === Gdk.KEY_Escape) {
                settings.set_strv('translate-anywhere-quick-translate', []);
                updateShortcutLabel();
                return true;
            }

            // Bare BackSpace clears; Ctrl/Alt+BackSpace is a valid shortcut.
            if (keyval === Gdk.KEY_BackSpace && mask === 0) {
                settings.set_strv('translate-anywhere-quick-translate', []);
                updateShortcutLabel();
                return true;
            }

            // Accept modified shortcuts and standalone function keys.
            if (mask === 0 && (keyval < Gdk.KEY_F1 || keyval > Gdk.KEY_F12)) {
                return false;
            }

            // Recording under a non-Latin layout (e.g. Russian) yields keyvals
            // like Cyrillic_u that never fire in the Latin layout. Store the
            // Latin keyval of the same physical key, as GNOME Settings does.
            const accelName = Gtk.accelerator_name(latinKeyvalFor(controller, keyval, keycode), mask);
            if (accelName) {
                settings.set_strv('translate-anywhere-quick-translate', [accelName]);
                updateShortcutLabel();
                return true;
            }
            return false;
        });
        quickTranslateGroup.add(shortcutRow);

        const floatingAutoCopyRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Auto Copy Popup Result'),
            subtitle: _('Copy popup result to clipboard'),
        });
        settings.bind('floating-auto-copy', floatingAutoCopyRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        quickTranslateGroup.add(floatingAutoCopyRow);

        const backgroundModeRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Run in Background'),
            subtitle: _('Translate without showing the popup. The result is always copied.'),
        });
        settings.bind('floating-background-mode', backgroundModeRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        quickTranslateGroup.add(backgroundModeRow);

        const backgroundToastRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Background Notification'),
            subtitle: _('Show the result in a notification when running in background'),
        });
        settings.bind('floating-background-toast', backgroundToastRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        quickTranslateGroup.add(backgroundToastRow);

        const syncBackgroundSensitive = () => {
            backgroundToastRow.sensitive = backgroundModeRow.active;
        };
        backgroundModeRow.connect('notify::active', syncBackgroundSensitive);
        syncBackgroundSensitive();

        // Group 5: System
        const systemGroup = create(Adw.PreferencesGroup, {
            title: _('System'),
        });
        preferencesPage.add(systemGroup);

        const notificationsRow = create(Adw.SwitchRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Panel Notification'),
            subtitle: _('Also show a notification when a panel translation finishes'),
        });
        settings.bind('notifications', notificationsRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        systemGroup.add(notificationsRow);


        if (firstSetup) {
            const finishGroup = create(Adw.PreferencesGroup, {title: _('Finish setup')});
            const confirmButton = create(Gtk.Button, {
                label: _('Confirm settings'),
                halign: Gtk.Align.END,
                margin_top: 12,
                css_classes: ['suggested-action'],
            });
            finishGroup.add(confirmButton);
            preferencesPage.add(finishGroup);

            const updateConfirmation = () => {
                confirmButton.sensitive = settings.get_enum('translation-service') !== 0 ||
                    apikeyRow.text.trim().length > 0;
                confirmButton.tooltip_text = confirmButton.sensitive ? null : _('Enter a DeepL API key to continue.')();
            };
            apikeyRow.connect('notify::text', updateConfirmation);
            watch('translation-service', updateConfirmation);
            localize(updateConfirmation);
            confirmButton.connect('clicked', () => {
                if (!confirmButton.sensitive || !settings.set_boolean('setup-complete', true)) return;
                settings.apply();
                window.close();
            });
        }

        // ----------------- ABOUT PAGE -----------------
        const aboutPage = create(Adw.PreferencesPage, {
            title: _('About'),
            icon_name: 'help-about-symbolic',
        });
        window.add(aboutPage);

        const projectUrl = 'https://github.com/holodsasha170804-afk/translate-anywhere';
        const coffeeUrl = 'https://www.buymeacoffee.com/alex1754';
        const qrPath = `${this.path}/icons/support-qr.png`;
        const description = _('Translate selected text in a floating popup or enter text in the GNOME top bar.');

        const introGroup = new Adw.PreferencesGroup();
        const intro = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 12,
            margin_top: 12,
            margin_bottom: 12,
        });
        intro.append(new Gtk.Picture({
            file: Gio.File.new_for_path(`${this.path}/icons/translate-anywhere-128.png`),
            width_request: 64,
            height_request: 64,
            halign: Gtk.Align.CENTER,
            content_fit: Gtk.ContentFit.CONTAIN,
        }));
        intro.append(new Gtk.Label({label: this.metadata.name ?? 'Translate Anywhere', css_classes: ['title-1']}));
        intro.append(create(Gtk.Label, {
            label: description,
            wrap: true,
            justify: Gtk.Justification.CENTER,
            max_width_chars: 48,
            css_classes: ['dim-label'],
        }));
        introGroup.add(intro);
        aboutPage.add(introGroup);

        const supportGroup = create(Adw.PreferencesGroup, {title: _('Support development')});
        const supportIcon = filename => new Gtk.Image({
            gicon: new Gio.FileIcon({file: Gio.File.new_for_path(`${this.path}/icons/${filename}`)}),
            pixel_size: 20,
        });
        const support = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 16,
            margin_top: 24,
            margin_bottom: 20,
            margin_start: 20,
            margin_end: 20,
        });
        support.append(create(Gtk.Label, {
            label: _('Enjoy Translate Anywhere?'),
            wrap: true,
            justify: Gtk.Justification.CENTER,
            css_classes: ['support-title'],
        }));
        support.append(create(Gtk.Label, {
            label: _('Support independent development and help make Translate Anywhere even better.'),
            wrap: true,
            justify: Gtk.Justification.CENTER,
            css_classes: ['dim-label'],
        }));
        const supportActions = new Gtk.Box({spacing: 8, halign: Gtk.Align.CENTER});
        const coffeeButton = new Gtk.LinkButton({
            uri: coffeeUrl,
            valign: Gtk.Align.CENTER,
            css_classes: ['translate-anywhere-coffee'],
        });
        const coffeeContent = new Gtk.Box({spacing: 8, halign: Gtk.Align.CENTER});
        coffeeContent.append(supportIcon('support-coffee-symbolic.svg'));
        coffeeContent.append(create(Gtk.Label, {label: _('Buy me a coffee')}));
        coffeeButton.set_child(coffeeContent);
        localize(() => coffeeButton.update_property([Gtk.AccessibleProperty.LABEL], [_('Buy me a coffee')()]));
        supportActions.append(coffeeButton);
        const qrButton = create(Gtk.Button, {
            child: supportIcon('support-qr-symbolic.svg'),
            tooltip_text: _('Show QR Code'),
            valign: Gtk.Align.CENTER,
            css_classes: ['translate-anywhere-support-qr'],
        });
        localize(() => qrButton.update_property([Gtk.AccessibleProperty.LABEL], [_('Show QR Code')()]));
        supportActions.append(qrButton);
        support.append(supportActions);
        const supportCard = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            css_classes: ['card', 'translate-anywhere-support'],
        });
        supportCard.append(support);
        supportGroup.add(supportCard);
        aboutPage.add(supportGroup);

        // Use Adw.Window rather than Adw.Dialog for GNOME 45 compatibility.
        let qrWindow = null;
        qrButton.connect('clicked', () => {
            if (qrWindow) {
                qrWindow.present();
                return;
            }
            qrWindow = new Adw.Window({
                title: _('Support Alex')(),
                transient_for: window,
                modal: true,
                destroy_with_parent: true,
                default_width: 360,
                resizable: false,
            });
            const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
            content.append(new Adw.HeaderBar());
            const qrBox = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                spacing: 16,
                margin_start: 24,
                margin_end: 24,
                margin_top: 12,
                margin_bottom: 24,
            });
            qrBox.append(new Gtk.Picture({
                file: Gio.File.new_for_path(qrPath),
                alternative_text: _('Buy Me a Coffee QR code for Alex')(),
                width_request: 280,
                height_request: 280,
                can_shrink: true,
                halign: Gtk.Align.CENTER,
                content_fit: Gtk.ContentFit.CONTAIN,
            }));
            qrBox.append(new Gtk.Label({
                label: _('Scan with your phone to support development.')(),
                wrap: true,
                justify: Gtk.Justification.CENTER,
            }));
            qrBox.append(new Gtk.LinkButton({label: 'buymeacoffee.com/alex1754', uri: coffeeUrl}));
            content.append(qrBox);
            qrWindow.set_content(content);
            qrWindow.connect('close-request', () => {
                qrWindow = null;
                return false;
            });
            qrWindow.present();
        });

        function addLink(group, title, subtitle, uri) {
            const row = create(Adw.ActionRow, {title, subtitle, subtitle_lines: 0});
            const button = create(Gtk.LinkButton, {
                uri,
                icon_name: 'external-link-symbolic',
                tooltip_text: title,
                valign: Gtk.Align.CENTER,
            });
            row.add_suffix(button);
            row.activatable_widget = button;
            group.add(row);
        }

        const projectGroup = create(Adw.PreferencesGroup, {title: _('Project')});
        addLink(projectGroup, _('Maintainer'), 'Alex', 'https://github.com/holodsasha170804-afk');
        addLink(projectGroup, _('Source Code'), 'GitHub', projectUrl);
        addLink(projectGroup, _('User Guide'), _('Setup, shortcuts and translation services'), `${projectUrl}#readme`);
        addLink(projectGroup, _('Report an Issue'), _('Share a bug report or suggest an improvement'), `${projectUrl}/issues`);
        const privacyRow = create(Adw.ExpanderRow, {
            title_lines: 0,
            subtitle_lines: 0,
            title: _('Privacy'),
            subtitle: _('Clipboard access and online services'),
        });
        privacyRow.add_row(create(Gtk.Label, {
            label: _('Quick Translate copies the selected text with a simulated Ctrl+C. Pasting and Auto Paste read the clipboard; Copy, Auto Copy and background mode write results to it. Translation sends text to Google Translate or DeepL. Read aloud sends up to 500 characters to Google, even when using DeepL, and requires gst-play-1.0 with MP3 support.'),
            wrap: true,
            xalign: 0,
            margin_start: 16,
            margin_end: 16,
            margin_top: 12,
            margin_bottom: 16,
        }));
        projectGroup.add(privacyRow);
        aboutPage.add(projectGroup);

        const creditsGroup = create(Adw.PreferencesGroup, {title: _('Credits')});
        addLink(creditsGroup, _('Original Author'), 'Lorenzo Carbonell / atareao', 'https://github.com/atareao/translate-assistant');
        addLink(creditsGroup, _('Previous Maintainer'), 'tazztone', 'https://github.com/tazztone/fast-translate');
        addLink(creditsGroup, _('License'), _('MIT · Free and open source'), `${projectUrl}/blob/HEAD/LICENSE`);
        aboutPage.add(creditsGroup);

        // Helper function for service-specific visibility
        function updateServiceVisibility() {
            const isDeepL = (settings.get_enum('translation-service') === 0);
            apiGroup.visible = isDeepL;

            if (isDeepL) {
                autoTranslateRow.subtitle = _('Translate while typing')();
            } else {
                autoTranslateRow.subtitle = _('Translate while typing. May be rate-limited.')();
            }
        }
        localize(updateServiceVisibility);
        return {
            retranslate() {
                translations.forEach(update => update());
            },
            disconnect() {
                settingsHandlers.forEach(id => settings.disconnect(id));
                qrWindow?.destroy();
                qrWindow = null;
            },
        };
    }
}
