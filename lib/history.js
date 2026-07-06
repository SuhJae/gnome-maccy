// History store: in-memory list + JSON persistence on disk, with Maccy's
// per-item metadata (first/last copy time, copy count, source application).
// Pure of Shell APIs (only GLib/Gio) so it runs under plain `gjs` for tests.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class History {
    constructor(dataDir, maxSize) {
        this._dir = dataDir;
        this._imgDir = GLib.build_filenamev([dataDir, 'images']);
        this._file = GLib.build_filenamev([dataDir, 'history.json']);
        this._max = maxSize;
        this._items = [];
        GLib.mkdir_with_parents(this._imgDir, 0o700);
        this._load();
    }

    get items() {
        return this._items;
    }

    setMaxSize(n) {
        this._max = n;
        this._cap();
        this._save();
    }

    // app: {name, id} or null
    addText(text, app) {
        if (!text || !text.trim())
            return null;
        return this._add({type: 'text', text, key: `t:${text}`}, app);
    }

    // bytes: GLib.Bytes
    addImage(bytes, mimetype, app) {
        const checksum = GLib.compute_checksum_for_bytes(GLib.ChecksumType.MD5, bytes);
        const ext = (mimetype.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
        const path = GLib.build_filenamev([this._imgDir, `${checksum}.${ext}`]);
        if (!GLib.file_test(path, GLib.FileTest.EXISTS)) {
            Gio.File.new_for_path(path).replace_contents(
                bytes.get_data(), null, false,
                Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        }
        return this._add({type: 'image', file: path, mimetype, key: `i:${checksum}`}, app);
    }

    remove(item) {
        const i = this._items.indexOf(item);
        if (i !== -1) {
            this._items.splice(i, 1);
            this._save();
        }
    }

    clear() {
        this._items = [];
        this._save();
    }

    _add(item, app) {
        const now = Date.now();
        const existing = this._items.find(x => x.key === item.key);
        if (existing) {
            // Maccy semantics: bump count + last-copied, keep first-copied, move to top.
            existing.lastCopiedAt = now;
            existing.numberOfCopies += 1;
            if (app)
                existing.application = app;
            this._items.splice(this._items.indexOf(existing), 1);
            this._items.unshift(existing);
            this._save();
            return existing;
        }
        item.firstCopiedAt = now;
        item.lastCopiedAt = now;
        item.numberOfCopies = 1;
        item.application = app || null;
        this._items.unshift(item);
        this._cap();
        this._save();
        return item;
    }

    _cap() {
        // ponytail: orphaned image files left on disk; pruned on next _load(). Cheap.
        while (this._items.length > this._max)
            this._items.pop();
    }

    _save() {
        GLib.file_set_contents(this._file, JSON.stringify(this._items));
    }

    _load() {
        if (!GLib.file_test(this._file, GLib.FileTest.EXISTS))
            return;
        try {
            const [, contents] = GLib.file_get_contents(this._file);
            const data = JSON.parse(new TextDecoder().decode(contents));
            this._items = data
                .filter(it => it.type === 'text' ||
                    GLib.file_test(it.file, GLib.FileTest.EXISTS))
                .map(it => ({
                    numberOfCopies: 1,
                    firstCopiedAt: it.date || it.firstCopiedAt || 0,
                    lastCopiedAt: it.date || it.lastCopiedAt || 0,
                    application: null,
                    ...it,
                }))
                .slice(0, this._max);
        } catch (_e) {
            this._items = [];
        }
    }
}
