<div align="center">
  <img src="icons/fast-translate-icon.svg" width="64" height="64" alt="">
  <h1>Fast Translate</h1>
  <p>Translate selected text in a floating popup or enter text in the GNOME top bar.</p>
  <p><strong>GNOME Shell 45–50</strong> · Google Translate &amp; DeepL · <a href="LICENSE">MIT</a></p>
  <p><a href="#install">Install</a> · <a href="#how-to-use">How to use</a> · <a href="#translation-services">Translation services</a></p>
</div>

![Quick Translate demo showing a German sentence selected in an app and its English translation in a floating popup](screenshots/fast-translate-banner-animated.gif)

## Install

### Requirements

| Purpose | Requirements |
| --- | --- |
| Run the extension | GNOME Shell 45–50 and libsoup 3 with GObject Introspection bindings. |
| Open preferences | GTK 4 and libadwaita with GObject Introspection bindings. |
| Translate online | An internet connection. Google requires no API key; DeepL requires your own API key. |
| Read aloud (optional) | `gst-play-1.0`, a GStreamer MP3 decoder, working audio output and an internet connection. Translation still works without these audio components. |
| Build and install from source | Git, Node.js/npm, Python 3 with `venv`, `gnome-extensions`, `glib-compile-schemas`, `msgfmt` (gettext), and `unzip`. Node.js and Python are not needed to run an already installed extension. |

On Ubuntu, install the runtime libraries with:

```bash
sudo apt install gir1.2-soup-3.0 gir1.2-gtk-4.0 gir1.2-adw-1
```

For read aloud, also install:

```bash
sudo apt install gstreamer1.0-plugins-base-apps gstreamer1.0-plugins-good
```

`gstreamer1.0-plugins-base-apps` provides `gst-play-1.0`; `gstreamer1.0-plugins-good` includes an MP3 decoder. Playback also needs an audio output plugin compatible with your desktop's sound service.

### Build and install from source

On Ubuntu, install the build tools in addition to the runtime libraries above:

```bash
sudo apt install git nodejs npm python3 python3-venv gettext unzip libglib2.0-bin
```

The `gnome-extensions` command is supplied by GNOME Shell. Then clone and deploy:

```bash
git clone https://github.com/holodsasha170804-afk/fast-translate.git
cd fast-translate
npm run deploy
```

The deploy script builds and installs the extension for your user. It enables the extension immediately when the running Shell already knows its UUID. It does **not** install system dependencies: install the packages above first. On the first build, it downloads the `shexli` static analyzer into a project-local Python virtual environment, which also requires internet access.

After a fresh install or a reinstall following removal in the **Extensions** app, GNOME Shell may discover the installed files only at the next login. If the deploy script reports this, sign out of GNOME and sign back in, then run `bash scripts/reload.sh` to enable it. Use **Settings** at the bottom of the top-bar popup or open **Fast Translate** in the **Extensions** app to change preferences.

The package is named `fast-translate@holodsasha170804-afk.github.io.shell-extension.zip`. If upgrading from an earlier fork, disable the previous installation in Extensions before enabling this one: the UUID has changed, so GNOME treats it as a separate extension. Your existing Fast Translate settings are retained because the settings schema and path are unchanged.

## How to use

On first enable, choose Google Translate or DeepL, review the languages and shortcut, and click **Confirm settings**. The setup window proposes <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>E</kbd>. You can change it or clear it to leave Quick Translate off. If you close the window before confirming, reopen **First-time setup** from the top-bar icon.

### Translate selected text

Select text in an app and press your confirmed shortcut. The translation appears in a floating popup near the pointer, while your app keeps focus. Change the keyboard shortcut in **Quick Translate** preferences.

Enable **Run in Background** to copy the translation directly to your clipboard. Paste it with <kbd>Ctrl</kbd> + <kbd>V</kbd>. **Background Notification** controls whether GNOME shows the result in a notification.

### Translate from the top bar

Choose **From** and **To** using searchable language menus. Search by a native or translated name, an English name, or a language code. The catalog includes 66 language variants; availability depends on Google Translate or DeepL. Auto detection is available only for the source language. If changing services makes a selection unavailable, the source resets to Auto and the target to English (US), only for the affected field. Existing supported selections are kept.

Click the **Fast Translate** icon. Type or paste text, pick your languages, and select **Translate**. Turn on **Auto Paste** to load clipboard text when the popup opens, **Auto Translate** to translate as you type, or **Auto Copy** to copy the result automatically.

![Fast Translate top-bar demo showing text entry and the translated result](screenshots/fast-translate-panel-animated.gif)

Language menus keep up to five frequently selected languages in a separate fixed section above the complete alphabetical list. A language remains in the full list and is marked as selected in both places. The frequent section is hidden until you make a selection. Ranking counts selections in the last seven days, plus a baseline weight of 0.25 for every previously used language. Old languages remain after inactivity, but one recent selection outranks inactive history. Equal scores prefer the most recently selected language. History is local and separate for source and target; earlier lifetime counters migrate as historical entries without inventing recent activity.

Use the small cross beside a frequent language to remove it from that section without changing the selected language or the full list. Removal resets its ranking history and persists across restarts. Selecting it again from the full list starts a new history.

### Read aloud

Click the speaker next to the original or translated text. Playback supports up to 500 Unicode characters. See [Requirements](#requirements) for the optional GStreamer packages needed for audio.

## Translation services

Choose **General → Interface language** in preferences to use the system language or select English, German, Spanish, Dutch, Russian, French, Portuguese or Simplified Chinese. The panel updates immediately and keeps your text; reopen preferences to apply the language there. The default follows the GNOME session language. This setting affects only Fast Translate and is independent of the source and target languages selected for translation.

Translation and read aloud require an internet connection.

| Service | Setup |
| --- | --- |
| **Google Translate** | Enabled by default, with no API key. It uses an unofficial endpoint that can rate-limit requests. If you get HTTP 429, try again later. |
| **DeepL API Free or Pro** | Select **DeepL** in preferences and enter your [DeepL API key](https://developers.deepl.com/docs/getting-started/auth). The default URL is for API Free. For API Pro, set **DeepL → Advanced → API URL** to `https://api.deepl.com/v2/translate`. |

### Clipboard and privacy

Quick Translate sends one <kbd>Ctrl</kbd> + <kbd>C</kbd> to the active app and reads the resulting clipboard text. Pasting in the top-bar popup reads the clipboard, as does opening the popup with **Auto Paste** enabled. Copy, Auto Copy, and background mode write the translation to it.

Translation sends text to your selected provider. Read aloud uses Google’s online speech service, including when DeepL handles the translation. If the speech language is unknown, Google detects it from the text.

## Development

Run these commands from the project directory.

| Command | What it does |
| --- | --- |
| `npm run build` | Package the extension and run the static analyzer. |
| `npm run apply` | Validate and install the current package, then reload it if GNOME has registered it. |
| `npm run deploy` | Build and apply in one step. |
| `npm test` | Run the fast suite. Requires GJS and a freshly built package. |
| `npm run test:integration` | Run the integration suite in an isolated GNOME Shell session. |

The build and install scripts stage files in temporary directories. Use them for all packaging and local installs. See [AGENTS.md](AGENTS.md) for development and testing details.

## Credits

Based on [Translate Assistant by Lorenzo Carbonell Cerezo](https://github.com/atareao/translate-assistant) and [Fast Translate by tazztone](https://github.com/tazztone/fast-translate). Thanks to everyone who contributed to both projects.

Released under the [MIT License](LICENSE).
