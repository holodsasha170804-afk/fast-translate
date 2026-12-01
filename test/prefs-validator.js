#!/usr/bin/env gjs
// test/prefs-validator.js: Standalone headless verification of prefs.js syntax and widget properties.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw';
import System from 'system';
import Gettext from 'gettext';

// Optional real gettext mode is exercised against catalogs extracted from the ZIP.
const localeDir = GLib.getenv('FAST_TRANSLATE_TEST_LOCALEDIR');
const metadata = JSON.parse(new TextDecoder().decode(Gio.File.new_for_path('metadata.json').load_contents(null)[1]));
let translate = text => text;
if (localeDir) {
    Gettext.setlocale(Gettext.LocaleCategory.ALL, '');
    Gettext.bindtextdomain(metadata['gettext-domain'], localeDir);
    translate = Gettext.domain(metadata['gettext-domain']).gettext;
    if (translate('Translate') !== GLib.getenv('FAST_TRANSLATE_EXPECTED_TRANSLATE')) {
        throw new Error('GJS did not load the requested locale from the packaged catalog');
    }
}
globalThis.preferencesTestTranslate = translate;

try {
    // 1. Read prefs.js content
    const file = Gio.File.new_for_path('prefs.js');
    const [, content] = file.load_contents(null);
    let code = new TextDecoder().decode(content);
    // The rewritten module lives in test/, while production imports are relative to the root.
    code = code.replace("from './translation-helper.js'", "from '../translation-helper.js'");
    code = code.replace("from './language-data.js'", "from '../language-data.js'");
    code = code.replace("from './interface-language.js'", "from '../interface-language.js'");

    // 2. Rewrite imports to use a mock base class that runs standalone
    code = code.replace(
        /import\s+\{\s*ExtensionPreferences,\s*gettext\s+as\s+systemGettext\s*\}\s+from\s+["']resource:\/\/\/org\/gnome\/Shell\/Extensions\/js\/extensions\/prefs.js["'];/,
        `
        class ExtensionPreferences {
            constructor(metadata) {
                this.metadata = metadata;
                this.path = Gio.File.new_for_path('.').get_path();
            }
            initTranslations() {}
            getSettings() {
                return {
                    settings_schema: {
                        get_key: (name) => ({
                            get_range: () => ({
                                deep_unpack: () => [null, {
                                    deep_unpack: () => ['Option1', 'Option2']
                                }]
                            })
                        })
                    },
                    get_enum: () => 0,
                    set_enum: () => {},
                    get_int: () => 2000,
                    set_int: () => {},
                    get_boolean: () => false,
                    get_string: () => 'system',
                    set_string: () => {},
                    set_boolean: () => {},
                    connect: () => {},
                    bind: () => {},
                    get_strv: () => ['<Super>t']
                };
            }
        }
        const systemGettext = globalThis.preferencesTestTranslate;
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
    const FastTranslatePreferences = mockModule.default;
    const prefsInstance = new FastTranslatePreferences({
        version: 1,
        description: 'Test'
    });

    // 6. Test fillPreferencesWindow
    const mockWindow = new Adw.PreferencesWindow();
    prefsInstance.fillPreferencesWindow(mockWindow);

    // 6b. Credential hygiene: the API key row must be masked
    // (Adw.PasswordEntryRow), never a plaintext Adw.EntryRow.
    // Note: PasswordEntryRow subclasses EntryRow, so the negative check
    // must exclude subclass instances.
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
    const interfaceRow = findWidget(mockWindow,
        w => w instanceof Adw.ComboRow && w.title === translate('Interface language'));
    if (!interfaceRow || interfaceRow.model.get_n_items() !== 9 || interfaceRow.selected !== 0)
        throw new Error('Interface language selector must include system default and eight languages');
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
}
