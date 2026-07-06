#!/usr/bin/env bash
set -e
UUID=gnome-maccy@suhjae.dev
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

mkdir -p "$DEST"
cp -r "$SRC"/extension.js "$SRC"/prefs.js "$SRC"/metadata.json \
      "$SRC"/stylesheet.css "$SRC"/lib "$SRC"/schemas "$DEST"/
glib-compile-schemas "$DEST/schemas"

echo "Installed to $DEST"
echo
echo "On Wayland a new extension only loads after a fresh session:"
echo "  1. Log out and back in"
echo "  2. gnome-extensions enable $UUID"
echo "  3. Press Super+Shift+V"
