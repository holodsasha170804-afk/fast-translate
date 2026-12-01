#!/usr/bin/env bash
# pack.sh: Safe extension packaging script.
set -euo pipefail

# NOTE: never pack inside the repo dir (gnome-extensions follows symlinks
# and can wipe sources). Always stage in a temp dir outside the source tree.
PACK_TMP="$(mktemp -d "${TMPDIR:-/tmp}/fast-translate-pack-XXXXXX")"
cleanup() { rm -rf "$PACK_TMP"; }
trap cleanup EXIT

echo "📦 Copying files to temporary directory..."
mkdir -p "$PACK_TMP/icons" "$PACK_TMP/schema-source/schemas"
cp extension.js prefs.js prefs.css translation-helper.js interface-language.js language-data.js language-picker.js speech.js speech-helper.js metadata.json stylesheet.css "$PACK_TMP/"
cp -r po "$PACK_TMP/"
cp schemas/*.gschema.xml "$PACK_TMP/schema-source/schemas/"
# Ship only icons actually referenced by the code (dynamic
# fast-translate-{active,paused}-{dark,light} + fast-translate-icon).
# Include the About page QR; unused social icons stay out of the zip.
cp icons/fast-translate-active-dark.svg icons/fast-translate-active-light.svg icons/fast-translate-paused-dark.svg icons/fast-translate-paused-light.svg icons/fast-translate-icon.svg icons/fast-translate-icon.png "$PACK_TMP/icons/"
cp icons/support-qr.png icons/support-coffee-symbolic.svg icons/support-qr-symbolic.svg "$PACK_TMP/icons/"

echo "⚡ Validating GSettings schemas..."
glib-compile-schemas --strict --dry-run "$PACK_TMP/schema-source/schemas/"

# Ubuntu can ship Python's standard msgfmt implementation without the gettext
# binary. gnome-extensions requires a `msgfmt` executable when compiling the
# bundled translations, so expose a temporary compatibility wrapper when
# needed. Nothing is written outside the packaging directory.
if ! command -v msgfmt >/dev/null 2>&1; then
    PY_MSGFMT=""
    for candidate in /usr/share/doc/python3*/examples/i18n/msgfmt.py; do
        if [ -f "$candidate" ]; then
            PY_MSGFMT="$candidate"
            break
        fi
    done
    if [ -z "$PY_MSGFMT" ]; then
        echo "❌ msgfmt is required. Install the gettext package and retry."
        exit 1
    fi
    mkdir -p "$PACK_TMP/bin"
    printf '#!/usr/bin/env bash\nexec python3 "%s" "$@"\n' "$PY_MSGFMT" > "$PACK_TMP/bin/msgfmt"
    chmod +x "$PACK_TMP/bin/msgfmt"
    export PATH="$PACK_TMP/bin:$PATH"
fi

echo "🎁 Packing extension via gnome-extensions pack..."
# GNOME 45 compiles schemas it discovers at the source root. Include only XML.
(cd "$PACK_TMP" && gnome-extensions pack --force --podir=po --extra-source=schema-source/schemas --extra-source=prefs.css --extra-source=interface-language.js --extra-source=translation-helper.js --extra-source=language-data.js --extra-source=language-picker.js --extra-source=speech.js --extra-source=speech-helper.js --extra-source=icons)

echo "💾 Moving package back to project root..."
# Only replace the old zip after the new one built successfully.
rm -f *.zip
cp "$PACK_TMP"/*.zip .

echo "✅ Packaging complete: $(ls *.zip)"

if [ -x "venv/bin/shexli" ]; then
    echo "🔍 Running shexli static analyzer..."
    venv/bin/shexli *.zip
else
    echo "⚙️ Setting up virtualenv to install shexli analyzer..."
    python3 -m venv venv
    venv/bin/pip install -U shexli --quiet
    # PIN: tree-sitter>=0.26 segfaults (exit 139) analyzing extension.js —
    # upstream heap corruption, unrelated to zip contents. Last good: 0.25.2.
    venv/bin/pip install 'tree-sitter==0.25.2' --quiet
    echo "🔍 Running shexli static analyzer..."
    venv/bin/shexli *.zip
fi
