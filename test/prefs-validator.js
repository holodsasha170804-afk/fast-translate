#!/usr/bin/env gjs
// test/prefs-validator.js: Standalone headless verification of prefs.js syntax and widget properties.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw';
import System from 'system';
import Gettext from 'gettext';

// Optional real gettext mode is exercised against catalogs extracted from the ZIP.
const localeDir = GLib.getenv('TRANSLATE_ANYWHERE_TEST_LOCALEDIR');
const metadata = JSON.parse(new TextDecoder().decode(Gio.File.new_for_path('metadata.json').load_contents(null)[1]));
let translate = text => text;
if (localeDir) {
    Gettext.setlocale(Gettext.LocaleCategory.ALL, '');
    Gettext.bindtextdomain(metadata['gettext-domain'], localeDir);
    translate = Gettext.domain(metadata['gettext-domain']).gettext;
    if (translate('Translate') !== GLib.getenv('TRANSLATE_ANYWHERE_EXPECTED_TRANSLATE')) {
        throw new Error('GJS did not load the requested locale from the packaged catalog');
    }
}

const schemaDir = GLib.dir_make_tmp('translate-anywhere-prefs-XXXXXX');
GLib.setenv('GSETTINGS_BACKEND', 'memory', true);
try {
    const compiler = Gio.Subprocess.new(
        ['glib-compile-schemas', '--strict', '--targetdir', schemaDir, 'schemas'],
        Gio.SubprocessFlags.NONE);
    compiler.wait_check(null);
    const schema = Gio.SettingsSchemaSource.new_from_directory(schemaDir, null, false)
        .lookup(metadata['settings-schema'], false);
    globalThis.preferencesTestSettings = () => new Gio.Settings({settings_schema: schema});
    // 1. Read prefs.js content
    const file = Gio.File.new_for_path('prefs.js');
    const [, content] = file.load_contents(null);
    let code = new TextDecoder().decode(content);
    // The rewritten module lives in test/, while production imports are relative to the root.
    code = code.replace("from './translation-helper.js'", "from '../translation-helper.js'");
    code = code.replace("from './language-data.js'", "from '../language-data.js'");
    code = code.replace("from './interface-language.js'", "from '../interface-language.js'");
    if (localeDir)
        code = code.replace('${this.path}/locale/${locale}', '${GLib.getenv("TRANSLATE_ANYWHERE_TEST_LOCALEDIR")}/${locale}');

    // 2. Rewrite imports to use a mock base class that runs standalone
    code = code.replace(
        /import\s+\{\s*ExtensionPreferences\s*\}\s+from\s+["']resource:\/\/\/org\/gnome\/Shell\/Extensions\/js\/extensions\/prefs.js["'];/,
        `
        class ExtensionPreferences {
            constructor(metadata) {
                this.metadata = metadata;
                this.path = Gio.File.new_for_path('.').get_path();
            }
            initTranslations() {}
            getSettings() {
                return globalThis.preferencesTestSettings();
            }
        }
        `
    );

    // 3. Write mock prefs to a temp file
    const tempFile = Gio.File.new_for_path('test/mock-prefs-runner.js');
    tempFile.replace_contents(
        new TextEncoder().encode(code),
        null,
        false,
        Gio.FileCreateFlags.REPLACE_DESTINATION,
        null
    );

    // 4. Initialize Gtk and Adw in headless mode
    Gtk.init();
    Adw.init();

    // 5. Import the mock prefs class
    const mockModule = await import('file://' + tempFile.get_path());
    const TranslateAnywherePreferences = mockModule.default;
    const prefsInstance = new TranslateAnywherePreferences({
        ...metadata,
        version: 1,
        description: 'Test'
    });

    const findWidget = (root, pred) => {
        if (pred(root)) return root;
        let child = root.get_first_child ? root.get_first_child() : null;
        while (child) {
            const found = findWidget(child, pred);
            if (found) return found;
            child = child.get_next_sibling ? child.get_next_sibling() : null;
        }
        return null;
    };
    const settings = globalThis.preferencesTestSettings();
    const shortcutKey = 'translate-anywhere-quick-translate';
    const findConfirm = window => findWidget(window,
        w => w instanceof Gtk.Button && w.label === translate('Confirm settings'));
    const openPreferences = () => {
        const window = new Adw.PreferencesWindow();
        prefsInstance.fillPreferencesWindow(window);
        return window;
    };
    const pumpEvents = () => {
        const context = GLib.MainContext.default();
        while (context.pending()) context.iteration(false);
    };
    // Mapping a surface needs a compositor round trip, so draining the queue once can
    // return before the reply arrives. Block on the main loop until the state is reached.
    const waitFor = (predicate, timeoutMs = 2000) => {
        const context = GLib.MainContext.default();
        let expired = false;
        const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, timeoutMs, () => {
            expired = true;
            return GLib.SOURCE_REMOVE;
        });
        while (!predicate() && !expired) context.iteration(true);
        if (!expired) GLib.source_remove(timeoutId);
        pumpEvents();
        return predicate();
    };
    const presentWindow = window => {
        window.present();
        if (!waitFor(() => window.get_mapped()))
            throw new Error('The preferences window was not mapped');
    };
    const selectLanguage = (row, index) => {
        const popover = findWidget(row, widget => widget instanceof Gtk.Popover);
        popover?.popup();
        if (popover) waitFor(() => popover.get_mapped());
        const list = popover && findWidget(popover, widget => widget instanceof Gtk.ListView);
        if (!list || !popover.get_mapped())
            throw new Error('The language selector did not open its popover');
        list.model.select_item(index, true);
        list.emit('activate', index);
        pumpEvents();
        if (row.selected !== index)
            throw new Error('The language selector did not apply the clicked item');
    };
    const draft = openPreferences();
    const formOrder = [];
    findWidget(draft, widget => {
        if (widget instanceof Adw.SwitchRow && widget.title === translate('Panel Notification'))
            formOrder.push('notifications');
        if (widget instanceof Gtk.ShortcutLabel && widget.accelerator === '<Control><Alt>e') {
            const group = widget.get_ancestor(Adw.PreferencesGroup.$gtype);
            if (group?.title !== translate('Quick Translate'))
                throw new Error('The shortcut must be in the Quick Translate group');
            formOrder.push('shortcut');
        }
        if (widget instanceof Gtk.Button && widget.label === translate('Confirm settings'))
            formOrder.push('confirm');
        return false;
    });
    if (formOrder.join(',') !== 'shortcut,notifications,confirm')
        throw new Error('The confirmation button must follow the setup settings');
    if (settings.get_strv(shortcutKey).length)
        throw new Error('First setup must propose a shortcut without saving it');
    const serviceRow = findWidget(draft,
        w => w instanceof Adw.ComboRow && w.title === translate('Translation Service'));
    serviceRow.selected = 0;
    if (findConfirm(draft).sensitive || settings.get_enum('translation-service') !== 1)
        throw new Error('DeepL requires a key and the service must remain a draft');
    const draftLanguage = findWidget(draft,
        w => w instanceof Adw.ComboRow && w.title === translate('Interface language'));
    presentWindow(draft);
    const draftPage = draft.get_visible_page();
    selectLanguage(draftLanguage, 1);
    const translatedService = findWidget(draft,
        w => w instanceof Adw.ComboRow && w.title === 'Translation Service');
    if (!draft.get_mapped() || draft.get_visible_page() !== draftPage ||
        translatedService !== serviceRow || translatedService.selected !== 0 ||
        settings.get_string('interface-language') !== 'system')
        throw new Error('Changing the interface language must keep the staged service and language');
    draft.destroy();
    if (settings.get_boolean('setup-complete') || settings.get_strv(shortcutKey).length)
        throw new Error('Closing setup saved unconfirmed settings');
    const setup = openPreferences();
    findConfirm(setup).emit('clicked');
    if (!settings.get_boolean('setup-complete') || settings.get_strv(shortcutKey)[0] !== '<Control><Alt>e')
        throw new Error('Confirming setup did not save the selected shortcut');
    setup.destroy();
    console.log('✅ First-time setup validation successful!');

    const mockWindow = openPreferences();
    if (findConfirm(mockWindow)) throw new Error('Setup reappeared after confirmation');
    const interfaceRow = findWidget(mockWindow,
        w => w instanceof Adw.ComboRow && w.title === translate('Interface language'));
    if (!interfaceRow || interfaceRow.model.get_n_items() !== 9 || interfaceRow.selected !== 0)
        throw new Error('Interface language selector must include system default and eight languages');
    if (localeDir) {
        presentWindow(mockWindow);
        const page = mockWindow.get_visible_page();
        selectLanguage(interfaceRow, 5);
        const russian = findWidget(mockWindow,
            w => w instanceof Adw.ComboRow && w.title === 'Язык интерфейса');
        if (!mockWindow.get_mapped() || mockWindow.get_visible_page() !== page ||
            russian !== interfaceRow || russian.selected !== 5 ||
            settings.get_string('interface-language') !== 'ru')
            throw new Error('An open preferences window must switch to Russian immediately');
        selectLanguage(russian, 0);
        if (!findWidget(mockWindow, w => w instanceof Adw.ComboRow && w.title === translate('Interface language')))
            throw new Error('An open preferences window must switch back to the system language');
    }
    console.log('✅ Interface language selector validation successful!');
    const maskedKeyRow = findWidget(mockWindow,
        (w) => (w instanceof Adw.PasswordEntryRow) && w.get_title && w.get_title() === translate('API Key'));
    if (!maskedKeyRow) {
        throw new Error('API Key row is not a masked Adw.PasswordEntryRow');
    }
    const plainKeyRow = findWidget(mockWindow,
        (w) => (w instanceof Adw.EntryRow) && !(w instanceof Adw.PasswordEntryRow) && w.get_title && w.get_title() === translate('API Key'));
    if (plainKeyRow) {
        throw new Error('Plaintext Adw.EntryRow exposes the API Key');
    }
    console.log('✅ Credential masking validation successful!');

    // Exercise the QR action too: its widgets are constructed lazily.
    const qrButton = findWidget(mockWindow,
        (w) => w instanceof Gtk.Button && w.tooltip_text === translate('Show QR Code'));
    if (!qrButton) throw new Error('Missing QR action');
    const coffeeButton = findWidget(mockWindow,
        (w) => w instanceof Gtk.LinkButton && w.uri === 'https://www.buymeacoffee.com/alex1754');
    if (coffeeButton?.uri !== 'https://www.buymeacoffee.com/alex1754') {
        throw new Error('Support button does not link to Alex');
    }
    const findQrWindow = () => {
        const windows = Gtk.Window.get_toplevels();
        for (let i = 0; i < windows.get_n_items(); i++) {
            const candidate = windows.get_item(i);
            if (candidate.title === translate('Support Alex')) return candidate;
        }
        return null;
    };
    mockWindow.present();
    qrButton.emit('clicked');
    const qrWindow = findQrWindow();
    if (!qrWindow || qrWindow.transient_for !== mockWindow || !qrWindow.modal) {
        throw new Error('QR window must be modal and owned by preferences');
    }
    const qrPicture = findWidget(qrWindow, (w) => w instanceof Gtk.Picture);
    if (!qrPicture?.paintable || qrPicture.paintable.get_intrinsic_width() !== 700) {
        throw new Error('Bundled QR image did not load');
    }
    qrButton.emit('clicked');
    if (findQrWindow() !== qrWindow) throw new Error('QR action opened a duplicate window');
    qrWindow.close();
    qrButton.emit('clicked');
    if (!findQrWindow() || findQrWindow() === qrWindow) {
        throw new Error('QR window cannot be reopened after closing');
    }
    const reopenedQrWindow = findQrWindow();
    mockWindow.destroy();
    const context = GLib.MainContext.default();
    while (context.pending()) context.iteration(false);
    if (findQrWindow() === reopenedQrWindow) throw new Error('QR window outlived preferences');
    console.log('✅ Support link and QR window validation successful!');

    // Cleanup temp file
    tempFile.delete(null);

    console.log('✅ Preferences layout validation successful!');
} catch (e) {
    console.error('❌ Preferences validation failed:', e);
    // Exit with failure code
    System.exit(1);
} finally {
    const compiled = Gio.File.new_for_path(schemaDir).get_child('gschemas.compiled');
    if (compiled.query_exists(null)) compiled.delete(null);
    Gio.File.new_for_path(schemaDir).delete(null);
}
