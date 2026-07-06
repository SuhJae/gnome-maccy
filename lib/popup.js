// The at-cursor searchable popup — Maccy's core interaction, drawn on the
// Shell stage so it can appear at the pointer (impossible for a normal app
// on GNOME Wayland).
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {matchIndices, highlightMarkup} from './search.js';
import {Preview} from './preview.js';

const POPUP_WIDTH = 380;

export class ClipboardPopup {
    constructor(history, settings, callbacks) {
        this._history = history;
        this._settings = settings;
        this._onActivate = callbacks.onActivate;
        this._onClear = callbacks.onClear;
        this._onPrefs = callbacks.onPrefs;
        this._actor = null;
        this._grab = null;
        this._rows = [];
        this._filtered = [];
        this._selected = 0;
        this._preview = new Preview();
        this._previewTimer = 0;
    }

    get visible() {
        return this._actor !== null;
    }

    toggle() {
        if (this.visible)
            this.close();
        else
            this.open();
    }

    open() {
        this._actor = new St.BoxLayout({
            vertical: true,
            style_class: 'maccy-popup',
            reactive: true,
            width: POPUP_WIDTH,
        });

        if (this._settings.get_boolean('show-search')) {
            this._search = new St.Entry({
                style_class: 'maccy-search',
                hint_text: 'Search…',
                can_focus: true,
                x_expand: true,
            });
            this._actor.add_child(this._search);
        } else {
            this._search = null;
        }

        this._scroll = new St.ScrollView({style_class: 'maccy-scroll', y_expand: true});
        this._list = new St.BoxLayout({vertical: true, style_class: 'maccy-list'});
        this._scroll.add_child(this._list);
        this._actor.add_child(this._scroll);

        if (this._settings.get_boolean('show-footer'))
            this._actor.add_child(this._makeFooter());

        Main.layoutManager.uiGroup.add_child(this._actor);
        this._populate();
        this._position();

        this._grab = Main.pushModal(this._actor, {actionMode: Shell.ActionMode.POPUP});
        if (this._grab.get_seat_state() === Clutter.GrabState.NONE) {
            this.close();
            return;
        }

        // Dismiss on click outside the popup.
        this._actor.connect('captured-event', (_a, e) => this._onCaptured(e));

        if (this._search) {
            global.stage.set_key_focus(this._search.clutter_text);
            this._search.clutter_text.connect('text-changed', () => this._populate());
            this._search.clutter_text.connect('key-press-event', (_a, e) => this._onKey(e));
        } else {
            global.stage.set_key_focus(this._actor);
            this._actor.connect('key-press-event', (_a, e) => this._onKey(e));
        }
    }

    close() {
        this._cancelPreview();
        this._preview.hide();
        if (!this._actor)
            return;
        if (this._settings.get_string('popup-position') === 'last-position') {
            const [x, y] = this._actor.get_position();
            this._settings.set_double('last-x', x);
            this._settings.set_double('last-y', y);
        }
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        this._actor.destroy();
        this._actor = null;
        this._rows = [];
        this._filtered = [];
    }

    _makeFooter() {
        const footer = new St.BoxLayout({style_class: 'maccy-footer'});
        const clear = new St.Button({label: 'Clear', style_class: 'maccy-footer-btn', x_expand: true});
        clear.connect('clicked', () => {
            this._onClear();
            this._populate();
        });
        const prefs = new St.Button({label: 'Preferences', style_class: 'maccy-footer-btn', x_expand: true});
        prefs.connect('clicked', () => {
            this.close();
            this._onPrefs();
        });
        footer.add_child(clear);
        footer.add_child(prefs);
        return footer;
    }

    _onCaptured(event) {
        if (event.type() !== Clutter.EventType.BUTTON_PRESS)
            return Clutter.EVENT_PROPAGATE;
        const [ex, ey] = event.get_coords();
        const [ax, ay] = this._actor.get_transformed_position();
        const [aw, ah] = this._actor.get_transformed_size();
        if (ex < ax || ex > ax + aw || ey < ay || ey > ay + ah) {
            this.close();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _sorted() {
        const by = this._settings.get_string('sort-by');
        const items = [...this._history.items];
        if (by === 'first-copied')
            items.sort((a, b) => b.firstCopiedAt - a.firstCopiedAt);
        else if (by === 'number-of-copies')
            items.sort((a, b) => b.numberOfCopies - a.numberOfCopies);
        // 'last-copied' is already newest-first (insertion order)
        return items;
    }

    _position() {
        const monitor = Main.layoutManager.currentMonitor;
        const wa = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
        const [, , natH] = this._actor.get_preferred_size();
        const w = POPUP_WIDTH;
        const h = Math.min(natH, Math.floor(wa.height * 0.6));
        this._actor.height = h;

        const mode = this._settings.get_string('popup-position');
        let x, y;
        if (mode === 'center') {
            x = wa.x + Math.floor((wa.width - w) / 2);
            y = wa.y + Math.floor((wa.height - h) / 2);
        } else if (mode === 'window') {
            const win = global.display.focus_window;
            const r = win ? win.get_frame_rect() : wa;
            x = r.x + Math.floor((r.width - w) / 2);
            y = r.y + Math.floor((r.height - h) / 2);
        } else if (mode === 'status-item') {
            x = wa.x + wa.width - w - 8;
            y = wa.y + 4;
        } else if (mode === 'last-position') {
            x = this._settings.get_double('last-x');
            y = this._settings.get_double('last-y');
            if (x < 0 || y < 0)
                [x, y] = global.get_pointer();
        } else { // cursor
            [x, y] = global.get_pointer();
        }
        x = Math.max(wa.x, Math.min(x, wa.x + wa.width - w));
        y = Math.max(wa.y, Math.min(y, wa.y + wa.height - h));
        this._actor.set_position(x, y);
    }

    _populate() {
        const q = (this._search?.get_text() || '');
        const mode = this._settings.get_string('search-mode');
        this._cancelPreview();
        this._preview.hide();
        this._list.destroy_all_children();
        this._rows = [];

        this._filtered = this._sorted().filter(it => {
            if (!q)
                return true;
            const hay = it.type === 'text' ? it.text : 'image';
            return matchIndices(hay, q, mode) !== null;
        });

        const limit = this._settings.get_int('number-of-items');
        if (limit > 0)
            this._filtered = this._filtered.slice(0, limit);

        if (this._filtered.length === 0) {
            this._list.add_child(new St.Label({
                text: q ? 'No matches' : 'Clipboard history is empty',
                style_class: 'maccy-empty',
            }));
        }
        this._filtered.forEach((it, idx) => {
            const row = this._makeRow(it, idx, q, mode);
            this._list.add_child(row);
            this._rows.push(row);
        });
        this._selected = 0;
        this._highlight();
    }

    _makeRow(item, idx, query, mode) {
        const btn = new St.Button({style_class: 'maccy-row', x_expand: true, can_focus: false});
        const box = new St.BoxLayout({x_expand: true, style_class: 'maccy-row-box'});
        const imgHeight = this._settings.get_int('image-max-height');

        // Leading icon: source app icon (if enabled) else a type glyph.
        const appIcon = this._appIcon(item);
        if (appIcon)
            box.add_child(appIcon);

        if (item.type === 'image') {
            box.add_child(new St.Icon({
                gicon: new Gio.FileIcon({file: Gio.File.new_for_path(item.file)}),
                icon_size: imgHeight,
                style_class: 'maccy-thumb',
            }));
            box.add_child(new St.Label({text: 'Image', y_align: Clutter.ActorAlign.CENTER}));
        } else {
            const label = new St.Label({y_align: Clutter.ActorAlign.CENTER, x_expand: true});
            const oneLine = item.text.replace(/\s+/g, ' ').trim().slice(0, 140);
            const indices = query ? matchIndices(oneLine, query, mode) : null;
            const highlight = this._settings.get_string('highlight-match');
            label.clutter_text.set_markup(highlightMarkup(oneLine, indices, highlight));
            label.clutter_text.set_ellipsize(3); // Pango.EllipsizeMode.END
            box.add_child(label);
        }
        btn.set_child(box);
        btn.connect('clicked', () => this._activate(idx));
        btn.connect('notify::hover', () => {
            if (btn.hover) {
                this._selected = idx;
                this._highlight();
            }
        });
        return btn;
    }

    _appIcon(item) {
        if (!this._settings.get_boolean('show-application-icons'))
            return item.type === 'text'
                ? new St.Icon({icon_name: 'edit-paste-symbolic', icon_size: 16, style_class: 'maccy-thumb'})
                : null;
        const id = item.application?.id;
        const app = id ? Shell.AppSystem.get_default().lookup_app(id) : null;
        if (app)
            return new St.Icon({gicon: app.get_icon(), icon_size: 16, style_class: 'maccy-thumb'});
        return new St.Icon({icon_name: 'edit-paste-symbolic', icon_size: 16, style_class: 'maccy-thumb'});
    }

    _highlight() {
        this._rows.forEach((r, i) => {
            if (i === this._selected)
                r.add_style_pseudo_class('selected');
            else
                r.remove_style_pseudo_class('selected');
        });
        this._schedulePreview();
        try {
            const row = this._rows[this._selected];
            const adj = this._scroll.vadjustment;
            if (row && adj) {
                const box = row.get_allocation_box();
                if (box.y1 < adj.value)
                    adj.value = box.y1;
                else if (box.y2 > adj.value + adj.page_size)
                    adj.value = box.y2 - adj.page_size;
            }
        } catch (_e) {
            // not fatal — the list still scrolls with the mouse
        }
    }

    _cancelPreview() {
        if (this._previewTimer) {
            GLib.source_remove(this._previewTimer);
            this._previewTimer = 0;
        }
    }

    _schedulePreview() {
        this._cancelPreview();
        this._preview.hide();
        const item = this._filtered[this._selected];
        const row = this._rows[this._selected];
        if (!item || !row)
            return;
        const delay = this._settings.get_int('preview-delay');
        this._previewTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            const [ax, ay] = this._actor.get_transformed_position();
            const [aw] = this._actor.get_transformed_size();
            const [, ry] = row.get_transformed_position();
            this._preview.show(item, ax + aw + 6, ry);
            this._previewTimer = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _move(d) {
        if (!this._rows.length)
            return;
        this._selected = (this._selected + d + this._rows.length) % this._rows.length;
        this._highlight();
    }

    _onKey(event) {
        const sym = event.get_key_symbol();
        switch (sym) {
        case Clutter.KEY_Escape:
            this.close();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Down:
            this._move(1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Up:
            this._move(-1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
            this._activate(this._selected);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Delete:
            this._deleteSelected();
            return Clutter.EVENT_STOP;
        default:
            return Clutter.EVENT_PROPAGATE; // typing flows to the search entry
        }
    }

    _activate(idx) {
        const item = this._filtered[idx];
        if (!item)
            return;
        this.close();
        this._onActivate(item);
    }

    _deleteSelected() {
        const item = this._filtered[this._selected];
        if (!item)
            return;
        this._history.remove(item);
        this._populate();
    }
}
