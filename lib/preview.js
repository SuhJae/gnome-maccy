// Hover preview — Maccy's delayed popover: full text (scrollable) or full
// image, then a divider and metadata (source app, first/last copy, copies).
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const PREVIEW_WIDTH = 320;
const PREVIEW_IMG_MAX = 240;

function fmtTime(ms) {
    if (!ms)
        return '—';
    const dt = GLib.DateTime.new_from_unix_local(Math.floor(ms / 1000));
    return dt ? dt.format('%x %X') : '—';
}

export class Preview {
    constructor() {
        this._actor = null;
    }

    hide() {
        if (this._actor) {
            this._actor.destroy();
            this._actor = null;
        }
    }

    // Show beside `anchorBox` (stage coords) for `item`.
    show(item, anchorX, anchorY) {
        this.hide();
        const box = new St.BoxLayout({vertical: true, style_class: 'maccy-preview'});

        if (item.type === 'image') {
            box.add_child(new St.Icon({
                gicon: new Gio.FileIcon({file: Gio.File.new_for_path(item.file)}),
                icon_size: PREVIEW_IMG_MAX,
                style_class: 'maccy-preview-image',
            }));
        } else {
            const scroll = new St.ScrollView({style_class: 'maccy-preview-scroll'});
            const label = new St.Label({text: item.text, style_class: 'maccy-preview-text'});
            label.clutter_text.line_wrap = true;
            scroll.add_child(label);
            box.add_child(scroll);
        }

        box.add_child(new St.Widget({style_class: 'maccy-preview-divider', height: 1, x_expand: true}));

        if (item.application?.name) {
            const row = new St.BoxLayout({style_class: 'maccy-preview-meta'});
            const app = item.application.id
                ? Shell.AppSystem.get_default().lookup_app(item.application.id) : null;
            if (app) {
                row.add_child(new St.Icon({
                    gicon: app.get_icon(), icon_size: 14, style_class: 'maccy-thumb',
                }));
            }
            row.add_child(new St.Label({text: item.application.name, y_align: Clutter.ActorAlign.CENTER}));
            box.add_child(row);
        }
        box.add_child(this._meta('First copy', fmtTime(item.firstCopiedAt)));
        box.add_child(this._meta('Last copy', fmtTime(item.lastCopiedAt)));
        box.add_child(this._meta('Number of copies', String(item.numberOfCopies)));

        box.width = PREVIEW_WIDTH;
        Main.layoutManager.uiGroup.add_child(box);
        this._actor = box;

        // Position beside the anchor, clamped to the work area.
        const monitor = Main.layoutManager.currentMonitor;
        const wa = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
        const [, , natH] = box.get_preferred_size();
        let x = anchorX;
        let y = anchorY;
        if (x + PREVIEW_WIDTH > wa.x + wa.width)
            x = anchorX - PREVIEW_WIDTH; // flip to the left
        x = Math.max(wa.x, Math.min(x, wa.x + wa.width - PREVIEW_WIDTH));
        y = Math.max(wa.y, Math.min(y, wa.y + wa.height - natH));
        box.set_position(x, y);
    }

    _meta(label, value) {
        const row = new St.BoxLayout({style_class: 'maccy-preview-meta'});
        row.add_child(new St.Label({text: `${label}: `, style_class: 'maccy-preview-key'}));
        row.add_child(new St.Label({text: value}));
        return row;
    }
}
