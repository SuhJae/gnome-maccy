import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

// Mirrors Maccy's settings panes: General, Appearance, Storage, Advanced.
export default class GnomeMaccyPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.add(this._general(settings));
        window.add(this._appearance(settings));
        window.add(this._storage(settings));
        window.add(this._advanced(settings));
    }

    _combo(settings, key, title, subtitle, pairs) {
        // pairs: [[value, label], ...]
        const row = new Adw.ComboRow({
            title, subtitle,
            model: new Gtk.StringList({strings: pairs.map(p => p[1])}),
        });
        const cur = settings.get_string(key);
        row.selected = Math.max(0, pairs.findIndex(p => p[0] === cur));
        row.connect('notify::selected', () =>
            settings.set_string(key, pairs[row.selected][0]));
        return row;
    }

    _switch(settings, key, title, subtitle) {
        const row = new Adw.SwitchRow({title, subtitle});
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _spin(settings, key, title, subtitle, lower, upper, step) {
        const row = new Adw.SpinRow({
            title, subtitle,
            adjustment: new Gtk.Adjustment({
                lower, upper, step_increment: step, value: settings.get_int(key),
            }),
        });
        row.connect('notify::value', () => settings.set_int(key, row.value));
        return row;
    }

    _general(settings) {
        const page = new Adw.PreferencesPage({title: 'General', icon_name: 'preferences-system-symbolic'});
        const g = new Adw.PreferencesGroup({title: 'General'});
        page.add(g);

        g.add(this._switch(settings, 'paste-on-select',
            'Paste automatically', 'Press Ctrl+V for you after selecting an item'));
        g.add(this._combo(settings, 'search-mode', 'Search', 'How the search field matches', [
            ['exact', 'Exact'], ['fuzzy', 'Fuzzy'],
        ]));

        const sc = new Adw.PreferencesGroup({title: 'Shortcut'});
        page.add(sc);
        const scRow = new Adw.EntryRow({title: 'Open history (e.g. <Super><Shift>v)'});
        scRow.text = settings.get_strv('toggle-menu')[0] || '';
        scRow.connect('apply', () => {
            const [ok, key] = Gtk.accelerator_parse(scRow.text);
            if (ok && key)
                settings.set_strv('toggle-menu', [scRow.text]);
            else
                scRow.text = settings.get_strv('toggle-menu')[0] || '';
        });
        sc.add(scRow);
        return page;
    }

    _appearance(settings) {
        const page = new Adw.PreferencesPage({title: 'Appearance', icon_name: 'preferences-desktop-appearance-symbolic'});
        const g = new Adw.PreferencesGroup({title: 'Appearance'});
        page.add(g);

        g.add(this._combo(settings, 'popup-position', 'Popup at', 'Where the history opens', [
            ['cursor', 'Cursor'], ['window', 'Window center'], ['center', 'Screen center'],
            ['status-item', 'Menu bar icon'], ['last-position', 'Last position'],
        ]));
        g.add(this._spin(settings, 'image-max-height', 'Image height', 'Thumbnail height in the list (px)', 1, 200, 1));
        g.add(this._spin(settings, 'preview-delay', 'Preview delay', 'Hover delay before preview (ms)', 200, 100000, 100));
        g.add(this._combo(settings, 'highlight-match', 'Highlight matches', 'Search match style', [
            ['bold', 'Bold'], ['background', 'Background'], ['none', 'None'],
        ]));
        g.add(this._spin(settings, 'number-of-items', 'Items to show', '0 = all', 0, 100, 1));

        const t = new Adw.PreferencesGroup({title: 'Toggles'});
        page.add(t);
        t.add(this._switch(settings, 'show-in-status-bar', 'Show menu bar icon', null));
        t.add(this._switch(settings, 'show-application-icons', 'Show application icons', null));
        t.add(this._switch(settings, 'show-search', 'Show search field', null));
        t.add(this._switch(settings, 'show-footer', 'Show footer', null));
        return page;
    }

    _storage(settings) {
        const page = new Adw.PreferencesPage({title: 'Storage', icon_name: 'drive-harddisk-symbolic'});
        const save = new Adw.PreferencesGroup({title: 'Save', description: 'Which content types to record'});
        page.add(save);
        save.add(this._switch(settings, 'save-text', 'Text', null));
        save.add(this._switch(settings, 'save-images', 'Images', null));
        save.add(this._switch(settings, 'save-files', 'Files', 'Partial — file paths only'));

        const g = new Adw.PreferencesGroup();
        page.add(g);
        g.add(this._spin(settings, 'history-size', 'Size', 'Maximum number of items', 1, 999, 10));
        g.add(this._combo(settings, 'sort-by', 'Sort by', 'Order of items in the list', [
            ['last-copied', 'Last copied'], ['first-copied', 'First copied'], ['number-of-copies', 'Number of copies'],
        ]));
        return page;
    }

    _advanced(settings) {
        const page = new Adw.PreferencesPage({title: 'Advanced', icon_name: 'applications-engineering-symbolic'});
        const g = new Adw.PreferencesGroup({title: 'Advanced'});
        page.add(g);
        g.add(this._switch(settings, 'paused', 'Turn off', 'Stop recording the clipboard'));
        g.add(this._switch(settings, 'clear-on-disable', 'Clear history on disable', null));
        g.add(this._switch(settings, 'clear-system-clipboard', 'Clear system clipboard with history', null));

        const term = new Adw.PreferencesGroup({
            title: 'Terminals',
            description: 'These window classes are pasted with Ctrl+Shift+V',
        });
        page.add(term);
        const termRow = new Adw.EntryRow({title: 'Terminal classes (comma-separated)'});
        termRow.text = settings.get_strv('terminal-classes').join(', ');
        termRow.connect('apply', () => {
            const list = termRow.text.split(',').map(s => s.trim()).filter(s => s);
            settings.set_strv('terminal-classes', list);
        });
        term.add(termRow);
        return page;
    }
}
