#!/usr/bin/env bash
# zip-contents.sh: asserts the packed extension zip contains the curated
# pack.sh file set and nothing an EGO reviewer would flag (sources,
# packaging scripts, tests, compiled schemas, VCS leftovers).
set -euo pipefail
cd "$(dirname "$0")/.."

shopt -s nullglob
ZIPS=( *.shell-extension.zip )
shopt -u nullglob
if [ "${#ZIPS[@]}" -ne 1 ]; then
    echo "❌ Expected exactly one *.shell-extension.zip, found ${#ZIPS[@]}."
    echo "   Run: bash scripts/pack.sh"
    exit 1
fi
ZIP="${ZIPS[0]}"
echo "🔍 Checking $ZIP ..."
LIST=$(unzip -Z1 "$ZIP")

fail() { echo "❌ $1"; exit 1; }

# 1. Required files (mirrors scripts/pack.sh staging)
for f in extension.js prefs.js prefs.css translation-helper.js interface-language.js language-data.js language-picker.js speech.js speech-helper.js metadata.json stylesheet.css \
    schemas/org.gnome.shell.extensions.fast-translate.gschema.xml \
    icons/fast-translate-active-dark.svg icons/fast-translate-active-light.svg \
    icons/fast-translate-paused-dark.svg icons/fast-translate-paused-light.svg \
    icons/fast-translate-icon.svg icons/fast-translate-icon.png icons/support-qr.png icons/support-coffee-symbolic.svg icons/support-qr-symbolic.svg; do
    echo "$LIST" | grep -qxF "$f" || fail "missing required file: $f"
done
echo "$LIST" | grep -q '^locale/.*/.*\.mo$' || fail "no compiled locale .mo files"

# 2. Denylist: must never ship
if echo "$LIST" | grep -qiE '(^|/)\.(git|pack)|~$|\.pyc$|__pycache__|\.(po|pot)$|gschemas\.compiled$|(^|/)(README|LICENSE|AGENTS)|screenshots?/|scratch|\.scratch|venv|test/|scripts/|mock-prefs|eval-test|integration\.sh|pack\.sh|reload\.sh|\.zip$'; then
    fail "zip contains files that must not ship (see matches above)"
fi

# 3. Zip basename must match the metadata uuid
UUID=$(python3 -c "import json; print(json.load(open('metadata.json'))['uuid'])")
[ "${ZIP%.shell-extension.zip}" = "$UUID" ] || fail "zip name $ZIP does not match metadata uuid $UUID"
unzip -p "$ZIP" metadata.json | cmp --silent metadata.json - || fail "packed metadata differs from source"

# Translation filenames and schema must use the active metadata domain.
DOMAIN=$(python3 -c "import json; print(json.load(open('metadata.json'))['gettext-domain'])")
grep -qF "gettext-domain=\"$DOMAIN\"" schemas/org.gnome.shell.extensions.fast-translate.gschema.xml \
    || fail "schema gettext domain does not match metadata"
for catalog in po/*.po; do
    language="${catalog##*/}"
    language="${language%.po}"
    echo "$LIST" | grep -qxF "locale/$language/LC_MESSAGES/$DOMAIN.mo" \
        || fail "missing translation for active domain: $language"
done

# 4. Freshness: every shipped source must be older than the zip.
# Without this the gate passes on a stale zip after source edits.
STALE=""
for f in extension.js prefs.js prefs.css translation-helper.js interface-language.js language-data.js language-picker.js speech.js speech-helper.js metadata.json stylesheet.css \
    schemas/org.gnome.shell.extensions.fast-translate.gschema.xml \
    icons/fast-translate-active-dark.svg icons/fast-translate-active-light.svg \
    icons/fast-translate-paused-dark.svg icons/fast-translate-paused-light.svg \
    icons/fast-translate-icon.svg icons/fast-translate-icon.png icons/support-qr.png icons/support-coffee-symbolic.svg icons/support-qr-symbolic.svg \
    po/*.po po/messages.pot; do
    if [ "$f" -nt "$ZIP" ]; then
        STALE="$STALE $f"
    fi
done
[ -z "$STALE" ] || fail "stale zip: repack needed (newer than zip:$STALE). Run: bash scripts/pack.sh"

echo "✅ Zip contents check passed ($ZIP)."
