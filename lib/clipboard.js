// Clipboard monitor. On GNOME Wayland the only reliable way to watch the
// clipboard is from inside the Shell, via the Meta selection owner-changed
// signal + St.Clipboard reads.
import St from 'gi://St';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

export class ClipboardMonitor {
    constructor(history, settings) {
        this._history = history;
        this._settings = settings;
        this._clipboard = St.Clipboard.get_default();
        this._selection = global.display.get_selection();
        this._tracker = Shell.WindowTracker.get_default();
        this._ignoreNext = false;
        this._id = 0;
    }

    start() {
        this._id = this._selection.connect('owner-changed', (_sel, type) => {
            if (type !== Meta.SelectionType.SELECTION_CLIPBOARD)
                return;
            if (this._ignoreNext) {       // our own paste-set, don't re-record churn
                this._ignoreNext = false;
                return;
            }
            if (this._settings.get_boolean('paused'))
                return;
            this._read();
        });
    }

    stop() {
        if (this._id) {
            this._selection.disconnect(this._id);
            this._id = 0;
        }
    }

    // Call right before we set the clipboard ourselves.
    ignoreNext() {
        this._ignoreNext = true;
    }

    // The app that owns the clipboard right now is the focused window's app.
    _sourceApp() {
        const win = global.display.focus_window;
        const app = win ? this._tracker.get_window_app(win) : null;
        return app ? {name: app.get_name(), id: app.get_id()} : null;
    }

    _read() {
        const app = this._sourceApp();
        this._clipboard.get_text(St.ClipboardType.CLIPBOARD, (_cb, text) => {
            if (text && text.length) {
                if (this._settings.get_boolean('save-text'))
                    this._history.addText(text, app);
                return;
            }
            if (!this._settings.get_boolean('save-images'))
                return;
            // No text → try an image. (Bitmap only; SVG/files are deferred.)
            this._clipboard.get_content(St.ClipboardType.CLIPBOARD, 'image/png', (_cb2, bytes) => {
                if (bytes && bytes.get_size && bytes.get_size() > 0)
                    this._history.addImage(bytes, 'image/png', app);
            });
        });
    }
}
