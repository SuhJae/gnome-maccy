// Runnable checks for the pure logic: history (dedup/cap/persist/metadata)
// and search (exact/fuzzy match + highlight markup).
//   gjs -m test-history.js
import GLib from 'gi://GLib';
import system from 'system';
import {History} from './lib/history.js';
import {matchIndices, matches, highlightMarkup} from './lib/search.js';

function assert(cond, msg) {
    if (!cond) {
        printerr(`FAIL: ${msg}`);
        system.exit(1);
    }
    print(`ok: ${msg}`);
}

// --- History ---
const dir = GLib.dir_make_tmp('maccy-test-XXXXXX');
const h = new History(dir, 3);
h.addText('a', {name: 'App', id: 'app.desktop'});
h.addText('b');
h.addText('c');
assert(h.items.length === 3, 'three items stored');
assert(h.items[0].text === 'c', 'newest is first');
assert(h.items[0].numberOfCopies === 1, 'new item has 1 copy');
assert(h.items[2].application?.name === 'App', 'source application recorded');

h.addText('a'); // duplicate → bump count, move to top
assert(h.items.length === 3, 'dedup keeps count at 3');
assert(h.items[0].text === 'a', 'duplicate moved to top');
assert(h.items[0].numberOfCopies === 2, 'copy count incremented on dup');

h.addText('d'); // exceeds cap of 3
assert(h.items.length === 3, 'cap enforced');
assert(!h.items.some(i => i.text === 'b'), 'oldest item dropped');

const reloaded = new History(dir, 3);
assert(reloaded.items.length === 3, 'history persisted and reloaded');
assert(reloaded.items.find(i => i.text === 'a')?.numberOfCopies === 2, 'metadata survives reload');

// --- Search ---
assert(matches('Hello World', 'world', 'exact'), 'exact substring matches');
assert(!matches('Hello', 'xyz', 'exact'), 'exact non-match');
assert(matches('Hello World', 'hlo', 'fuzzy'), 'fuzzy subsequence matches');
assert(!matches('Hello', 'hz', 'fuzzy'), 'fuzzy non-subsequence fails');

const idx = matchIndices('abcd', 'bc', 'exact');
assert(idx.has(1) && idx.has(2) && idx.size === 2, 'exact indices correct');

const mk = highlightMarkup('a<b', matchIndices('a<b', 'a', 'exact'), 'bold');
assert(mk === '<b>a</b>&lt;b', `markup escapes + wraps (got: ${mk})`);
assert(highlightMarkup('x&y', null, 'bold') === 'x&amp;y', 'no-match markup still escapes');

print('ALL PASS');
