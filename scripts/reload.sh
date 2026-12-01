#!/usr/bin/env bash
# reload.sh: Reloads the extension by disabling and re-enabling it.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXTENSION_UUID="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["uuid"])' "$REPO_ROOT/metadata.json")"

echo "🔄 Reloading Translate Anywhere extension..."
gnome-extensions disable "$EXTENSION_UUID" || true
gnome-extensions enable "$EXTENSION_UUID"

echo "✅ Reload complete!"
