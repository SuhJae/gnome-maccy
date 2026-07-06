import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {History} from './lib/history.js';
import {ClipboardMonitor} from './lib/clipboard.js';
import {ClipboardPopup} from './lib/popup.js';
import {sendPaste, disposePaste} from './lib/paste.js';

const PASTE_DELAY_MS = 120; // let focus settle on the previous window first

export default class GnomeMaccyExtension extends Extension {
    enable() {
        this._settings = this.getSettings();

        const dataDir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-maccy']);
        this._history = new History(dataDir, this._settings.get_int('history-size'));
        this._monitor = new ClipboardMonitor(this._history, this._settings);
        this._monitor.start();
        this._popup = new ClipboardPopup(this._history, this._settings, {
            onActivate: it => this._onActivate(it),
            onClear: () => this._clear(),
            onPrefs: () => this.openPreferences(),
        });
        this._pasteTimer = 0;

        this._settings.connectObject(
            'changed::history-size', () => this._history.setMaxSize(this._settings.get_int('history-size')),
            'changed::show-in-status-bar', () => this._syncIndicator(),
            this);

        Main.wm.addKeybinding('toggle-menu', this._settings, Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._popup.toggle());

        this._syncIndicator();
    }

    disable() {
        Main.wm.removeKeybinding('toggle-menu');
        if (this._pasteTimer) {
            GLib.source_remove(this._pasteTimer);
            this._pasteTimer = 0;
        }
        this._settings?.disconnectObject(this);
        this._popup?.close();
        this._popup = null;
        this._monitor?.stop();
        this._monitor = null;
        this._indicator?.destroy();
        this._indicator = null;
        disposePaste();
        if (this._settings?.get_boolean('clear-on-disable'))
            this._history?.clear();
        this._history = null;
        this._settings = null;
    }

    _syncIndicator() {
        const want = this._settings.get_boolean('show-in-status-bar');
        if (want && !this._indicator) {
            this._indicator = new PanelMenu.Button(0.0, 'Gnome Maccy', true);
            this._indicator.add_child(new St.Icon({
                icon_name: 'edit-paste-symbolic',
                style_class: 'system-status-icon',
            }));
            this._indicator.connect('button-press-event', () => {
                this._popup.toggle();
                return Clutter.EVENT_STOP;
            });
            Main.panel.addToStatusArea('gnome-maccy', this._indicator);
        } else if (!want && this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }

    _clear() {
        this._history.clear();
        if (this._settings.get_boolean('clear-system-clipboard')) {
            this._monitor.ignoreNext();
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, '');
        }
    }

    _onActivate(item) {
        const clipboard = St.Clipboard.get_default();
        this._monitor.ignoreNext();
        if (item.type === 'text') {
            clipboard.set_text(St.ClipboardType.CLIPBOARD, item.text);
        } else {
            const [ok, contents] = Gio.File.new_for_path(item.file).load_contents(null);
            if (ok)
                clipboard.set_content(St.ClipboardType.CLIPBOARD, item.mimetype, new GLib.Bytes(contents));
        }

        if (this._settings.get_boolean('paste-on-select')) {
            this._pasteTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PASTE_DELAY_MS, () => {
                // Focus has returned to the target window by now — pick the
                // right paste chord based on what it is.
                sendPaste(this._isTerminal(global.display.focus_window));
                this._pasteTimer = 0;
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _isTerminal(win) {
        if (!win)
            return false;
        const cls = (win.get_wm_class() || '').toLowerCase();
        if (!cls)
            return false;
        return this._settings.get_strv('terminal-classes')
            .some(t => {
                const tl = t.toLowerCase();
                return cls === tl || cls.includes(tl);
            });
    }
}
