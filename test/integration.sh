#!/usr/bin/env bash
set -euo pipefail

echo "🔨 Compiling GSettings schemas..."
glib-compile-schemas schemas/

echo "📦 Deploying extension to local GNOME directory..."
EXTENSION_UUID="$(python3 -c 'import json; print(json.load(open("metadata.json"))["uuid"])')"
export EXTENSION_UUID
EXT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$EXTENSION_UUID"
mkdir -p "$EXT_DIR"
if [ "$(realpath "$EXT_DIR")" != "$(realpath .)" ]; then
    cp -rf extension.js prefs.js prefs.css translation-helper.js interface-language.js language-data.js language-picker.js speech.js speech-helper.js metadata.json stylesheet.css icons schemas "$EXT_DIR/"
else
    echo "ℹ️  Extension directory is already linked to project directory."
fi

# Compile catalogs for the isolated shell as well as the packaged build.
DOMAIN="$(python3 -c 'import json; print(json.load(open("metadata.json"))["gettext-domain"])')"
for catalog in po/*.po; do
    language="${catalog##*/}"
    language="${language%.po}"
    mkdir -p "$EXT_DIR/locale/$language/LC_MESSAGES"
    msgfmt --check -o "$EXT_DIR/locale/$language/LC_MESSAGES/$DOMAIN.mo" "$catalog"
done

# Read JS code from file
JS_CODE=$(cat test/eval-test.js)
export JS_CODE
QUERY_CODE="global.testRunnerResult || JSON.stringify({ success: false, error: 'Asynchronous test run timed out or failed to resolve' })"
export QUERY_CODE
LOG_FILE=$(mktemp "${TMPDIR:-/tmp}/translate-anywhere-integration-XXXXXX.log")
export LOG_FILE

# Session-service spam (dbus-daemon, evolution, portals, DING, GSConnect, ...)
# inherits our terminal — filter it out, keep our own marked-up lines.
NOISE_FILTER='dbus-daemon|fusermount3|org\.a11y|atspi\.Registry|SpiRegistry daemon|org\.gtk\.vfs|org\.gnome\.(Shell\.CalendarServer|Shell\.Screencast|Shell\.Notifications|Shell\.Extensions|OnlineAccounts|Evolution|Identity|Nautilus|ArchiveManager1|ScreenSaver|Settings\.GlobalShortcuts)|org\.freedesktop\.(portal|impl\.portal|Tracker3|secrets)|goa-daemon|discover_other_daemon|GNOME_KEYRING|ibus-daemon|xdg-desktop-portal|GSConnect|DesktopAppInfo|Connecting to org\.freedesktop\.Tracker|Tracker-WARNING|DING:|Gdk-Message|GLib-GIO-CRITICAL|libedbus|e-backend|evolution-(source-registry|calendar-factory|addressbook-factory)|localsearch|GVFS-RemoteVolumeMonitor|Lost connection to|Broken pipe|cannot open display|ChildExited|Failed to close session|connection is closed|ConnectionStatus|Lost \(or failed to acquire\)|A connection to the bus|wayland|Wayland|libmutter|Clutter-WARNING|Gjs-CRITICAL.*file monitor|TemplatesScriptsManager|DesktopManager|ding\.js|Switcheroo|Gvfs daemon|File-roller|FileOperations|FileManager1|No translation file found|Unable to find default local file monitor|Failed to initialize file monitoring|_onHandleMethodCall.*clipboard|overrides/GLib\.js|core/_common\.js|daemon\.js|gsconnect@|Activating service name|Successfully activated service|became a monitor|Monitoring connection.*closed|^$|GVFS|gvfsd'
export NOISE_FILTER

# Configure both clients and D-Bus activated services before starting the bus.
# A new config root gives every run its own dconf DB, including after failures.
export DCONF_PROFILE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ft-dconf-profile-XXXXXX")"
printf 'user-db:testdb\n' > "$DCONF_PROFILE_DIR/profile"
export DCONF_PROFILE="$DCONF_PROFILE_DIR/profile"
export XDG_CONFIG_HOME="$DCONF_PROFILE_DIR/config"
mkdir -p "$XDG_CONFIG_HOME"

echo "⚡ Starting isolated DBus session for integration tests (shell log: $LOG_FILE)..."
set +e
dbus-run-session bash -c '
    set -euo pipefail

    # Remove stale lockfile from previous runs sharing /run/user/$UID
    rm -f "${XDG_RUNTIME_DIR:-/run/user/$UID}/gnome-shell-disable-extensions" 2>/dev/null || true

    # Hermetic dconf: without this the nested shell shares ~/.config/dconf/user
    # with the live session — loading every third-party extension installed
    # there (one of which segfaults headless shells on disable/enable churn)
    # and leaking every test settings-write into the live desktop. With a
    # private user DB the nested shell starts extension-free and fully
    # isolated; the suite enables only the extension under test.
    export GSETTINGS_SCHEMA_DIR="$(pwd)/schemas"

    echo "🚀 Starting headless GNOME Shell session..."
    export WAYLAND_DISPLAY="translate-anywhere-${DCONF_PROFILE_DIR##*/}"
    SHELL_ARGS=(
        --headless
        --wayland-display "$WAYLAND_DISPLAY"
        --virtual-monitor 1024x768
        --unsafe-mode
    )
    if gnome-shell --help 2>&1 | grep -q -- "--devkit"; then
        SHELL_ARGS+=(--devkit)
    fi
    gnome-shell "${SHELL_ARGS[@]}" &> "$LOG_FILE" &
    SHELL_PID=$!

    cleanup() {
        echo "🧹 Cleaning up nested GNOME Shell process..."
        kill "$SHELL_PID" 2>/dev/null || true
        wait "$SHELL_PID" 2>/dev/null || true
        pkill -P "$SHELL_PID" 2>/dev/null || true
        rm -rf "${DCONF_PROFILE_DIR:-}" 2>/dev/null || true
    }
    trap cleanup EXIT INT TERM

    print_shell_log_tail() {
        tail -n 100 "$LOG_FILE" || true
        echo "SHELL_LOG_TAIL_BASE64=$(tail -n 100 "$LOG_FILE" | base64 -w0)"
    }

    probe_extension() {
        gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval \
            "global.translateAnywhereProbe = null; import(\"resource:///org/gnome/shell/ui/main.js\").then(Main => { const ext = Main.extensionManager.lookup(\"$EXTENSION_UUID\"); global.translateAnywhereProbe = JSON.stringify({uuid: \"$EXTENSION_UUID\", found: Boolean(ext), active: Boolean(ext && ext.state === 1), state: ext ? ext.state : null, error: ext && ext.error ? String(ext.error) : \"\"}); }); true" \
            &>/dev/null || true
        sleep 0.1
        gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval \
            "global.translateAnywhereProbe || \"\"" 2>&1 || true
    }

    enable_extension() {
        gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval \
            "import(\"resource:///org/gnome/shell/ui/main.js\").then(Main => Main.extensionManager.enableExtension(\"$EXTENSION_UUID\")); true" \
            &>/dev/null
    }

    disable_extension() {
        gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval \
            "import(\"resource:///org/gnome/shell/ui/main.js\").then(Main => Main.extensionManager.disableExtension(\"$EXTENSION_UUID\")); true" \
            &>/dev/null
    }

    echo "⏳ Waiting for GNOME Shell to initialize..."
    for i in $(seq 1 60); do
        if gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval "true" &>/dev/null; then
            break
        fi
        sleep 0.5
        if [ "$i" -eq 60 ]; then
            echo "❌ Integration test failed: GNOME Shell did not become ready in time."
            print_shell_log_tail
            exit 1
        fi
    done

    echo "⚡ Enabling translate-anywhere..."
    enable_extension

    echo "⏳ Waiting for extension to become ACTIVE..."
    INFO=""
    for i in $(seq 1 40); do
        INFO=$(probe_extension)
        CLEAN_INFO=${INFO//\\/}
        if echo "$CLEAN_INFO" | grep -q "\"active\":true"; then
            break
        fi
        if echo "$CLEAN_INFO" | grep -q "\"state\":3"; then
            echo "❌ Integration test failed: Extension loaded with ERROR status!"
            echo "$INFO"
            print_shell_log_tail
            exit 1
        fi
        sleep 0.5
        if [ "$i" -eq 40 ]; then
            echo "❌ Integration test failed: Extension never reached ACTIVE state."
            echo "$INFO"
            print_shell_log_tail
            exit 1
        fi
    done

    echo "🔍 Fetching extension details..."
    echo "-----------------------------------"
    echo "$INFO"
    echo "-----------------------------------"

    if ! echo "$CLEAN_INFO" | grep -q "\"found\":true"; then
        echo "❌ Integration test failed: Extension could not be found or registered!"
        exit 1
    fi

    # Round-trip: disable/enable once more and require a clean return to
    # ACTIVE (catches re-enable crashes and ERROR states reviewers probe for).
    echo "🔁 Testing disable/enable round-trip..."
    disable_extension
    for i in $(seq 1 20); do
        INFO_D=$(probe_extension)
        CLEAN_INFO_D=${INFO_D//\\/}
        if echo "$CLEAN_INFO_D" | grep -q "\"found\":true" &&
                echo "$CLEAN_INFO_D" | grep -q "\"active\":false"; then
            break
        fi
        sleep 0.5
        if [ "$i" -eq 20 ]; then
            echo "❌ Integration test failed: Extension remained active after disable."
            echo "$INFO_D"
            exit 1
        fi
    done
    enable_extension
    INFO2=""
    for i in $(seq 1 40); do
        INFO2=$(probe_extension)
        CLEAN_INFO2=${INFO2//\\/}
        if echo "$CLEAN_INFO2" | grep -q "\"active\":true"; then
            break
        fi
        if echo "$CLEAN_INFO2" | grep -q "\"state\":3"; then
            echo "❌ Integration test failed: Extension in ERROR state after re-enable!"
            echo "$INFO2"
            exit 1
        fi
        sleep 0.5
        if [ "$i" -eq 40 ]; then
            echo "❌ Integration test failed: Extension never returned to ACTIVE after re-enable."
            echo "$INFO2"
            exit 1
        fi
    done
    echo "✅ Disable/enable round-trip clean."

    # Let startup churn (DING/GSConnect/Tracker) settle: the debounce test
    # only has ~200ms of wall-clock margin, it must not run under load.
    echo "💤 Letting session settle before tests..."
    sleep 3

    # GTK tests connect only to this headless compositor, never the user display.
    if [ "${TRANSLATE_ANYWHERE_GTK_TESTS:-0}" = 1 ]; then
        GDK_BACKEND=wayland npm test
    fi

    echo "🧪 Triggering programmatic JS tests via DBus Eval..."
    TRIGGER_OUT=$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval "$JS_CODE" 2>&1)
    if ! echo "$TRIGGER_OUT" | grep -q "^(true,"; then
        echo "❌ Integration test failed: Shell rejected the test Eval:"
        echo "$TRIGGER_OUT" | head -c 600
        exit 1
    fi

    echo "⏳ Waiting for asynchronous assertions to complete..."
    RESULT=""
    for i in $(seq 1 60); do
        RESULT=$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval "$QUERY_CODE" || true)
        CLEAN_POLL=${RESULT//\\/}
        if echo "$CLEAN_POLL" | grep -q "Asynchronous test run timed out"; then
            sleep 0.5
            continue
        fi
        break
    done

    echo "🔍 Fetching test suite result..."
    echo "📊 Test response: $RESULT"

    CLEAN_RESULT=${RESULT//\\/}
    if echo "$CLEAN_RESULT" | grep -q "\"success\": *true" && ! echo "$CLEAN_RESULT" | grep -q "\"success\": *false"; then
        echo "✅ Programmatic integration tests passed successfully!"
        if grep -i "translate-anywhere" "$LOG_FILE" | grep -qiE "JS ERROR|uncaught|traceback|Gjs-CRITICAL|St-CRITICAL"; then
            echo "❌ Extension logged errors during tests:"
            grep -i "translate-anywhere" "$LOG_FILE" | grep -iE "JS ERROR|uncaught|traceback|Gjs-CRITICAL|St-CRITICAL" | head -n 10
            exit 1
        fi
        rm -f "$LOG_FILE" || true
        exit 0
    else
        echo "❌ Programmatic integration tests failed!"
        echo "--- Filtered shell log (last 50 lines, known-harmless noise removed) ---"
        grep -v -E "Clutter-WARNING.*allocate|Unable to find default local file monitor|Failed to initialize file monitoring|GSConnect.*clipboard|Owner of volume monitor.*disconnected|Failed to register AuthenticationAgent|geolocation|scale-monitor-framebuffer|xwayland-native-scaling|Failed to create.*gnome-shell-disable-extensions" "$LOG_FILE" | tail -n 50 || tail -n 50 "$LOG_FILE" || true
        echo "--- Full log kept at: $LOG_FILE ---"
        exit 1
    fi
' 2>&1 | grep --line-buffered -v -E "$NOISE_FILTER"
PIPESTAT="${PIPESTATUS[0]:-1}"
set -e
exit "$PIPESTAT"
