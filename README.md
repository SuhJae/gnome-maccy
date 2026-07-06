# Gnome Maccy

A [Maccy](https://maccy.app)-style clipboard manager for GNOME Shell 46 (Wayland).

- `Super+Shift+V` opens a searchable clipboard history at the mouse cursor
- Click or Enter auto-pastes into the previously focused window
- Image previews, fuzzy search, hover preview with copy metadata

## Install

```bash
./install.sh
# log out and back in (Wayland loads new extensions only on a fresh session)
gnome-extensions enable gnome-maccy@suhjae.dev
```

Settings: `gnome-extensions prefs gnome-maccy@suhjae.dev`

## Test

```bash
gjs -m test-history.js
```
