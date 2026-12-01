#!/usr/bin/env bash
# apply.sh: Installs the already-built package and reloads it if GNOME
# has already registered the extension in the current session.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXTENSION_UUID="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["uuid"])' "$REPO_ROOT/metadata.json")"
ZIP_NAME="$EXTENSION_UUID.shell-extension.zip"
ZIP_PATH="$REPO_ROOT/$ZIP_NAME"

if [ ! -f "$ZIP_PATH" ]; then
    echo "❌ Package not found: $ZIP_PATH"
    echo "   Run: npm run build"
    exit 1
fi

echo "🔍 Checking package freshness and contents..."
(cd "$REPO_ROOT" && bash test/zip-contents.sh)

# Never run `gnome-extensions install` from the repository. Keep the install
# source isolated so GNOME tooling cannot touch project files.
INSTALL_TMP="$(mktemp -d "${TMPDIR:-/tmp}/translate-anywhere-install-XXXXXX")"
cleanup() { rm -rf -- "$INSTALL_TMP"; }
trap cleanup EXIT

cp "$ZIP_PATH" "$INSTALL_TMP/$ZIP_NAME"

echo "📥 Installing Translate Anywhere locally..."
(cd "$INSTALL_TMP" && gnome-extensions install --force "$ZIP_NAME")

if ! REGISTERED_EXTENSIONS="$(gnome-extensions list)"; then
    echo "Translate Anywhere was installed, but querying the GNOME session failed." >&2
    exit 1
fi

if ! grep -Fxq -- "$EXTENSION_UUID" <<< "$REGISTERED_EXTENSIONS"; then
    echo "✅ Translate Anywhere was installed. GNOME Shell will discover it at the next login."
    echo "Sign out of GNOME and sign back in, then run: bash scripts/reload.sh"
    exit 0
fi

echo "🔄 Reloading the extension..."
bash "$REPO_ROOT/scripts/reload.sh"

echo "✅ Translate Anywhere applied to this device."
