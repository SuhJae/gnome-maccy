// Search + match-highlighting. Two modes mirroring Maccy: 'exact' (substring)
// and 'fuzzy' (in-order subsequence). Pure JS so it's unit-testable.
// ponytail: fuzzy is a plain subsequence scorer, not Fuse.js; upgrade to a
// ranked scorer only if results feel wrong on large histories.

// Returns the set of matched character indices in `text`, or null if no match.
export function matchIndices(text, query, mode) {
    if (!query)
        return new Set();
    const t = text.toLowerCase();
    const q = query.toLowerCase();
    if (mode === 'fuzzy') {
        const idx = new Set();
        let qi = 0;
        for (let i = 0; i < t.length && qi < q.length; i++) {
            if (t[i] === q[qi]) {
                idx.add(i);
                qi++;
            }
        }
        return qi === q.length ? idx : null;
    }
    // exact: contiguous substring
    const at = t.indexOf(q);
    if (at === -1)
        return null;
    const idx = new Set();
    for (let i = at; i < at + q.length; i++)
        idx.add(i);
    return idx;
}

export function matches(text, query, mode) {
    return matchIndices(text, query, mode) !== null;
}

const ESC = {'&': '&amp;', '<': '&lt;', '>': '&gt;'};
const esc = s => s.replace(/[&<>]/g, c => ESC[c]);

// Build Pango markup with matched indices wrapped per `highlight` style.
export function highlightMarkup(text, indices, highlight) {
    if (!indices || indices.size === 0 || highlight === 'none')
        return esc(text);
    const open = highlight === 'background'
        ? '<span background="#5a7cff" foreground="#ffffff">'
        : '<b>';
    const close = highlight === 'background' ? '</span>' : '</b>';
    let out = '';
    let inRun = false;
    for (let i = 0; i < text.length; i++) {
        const hit = indices.has(i);
        if (hit && !inRun) {
            out += open;
            inRun = true;
        } else if (!hit && inRun) {
            out += close;
            inRun = false;
        }
        out += esc(text[i]);
    }
    if (inRun)
        out += close;
    return out;
}
