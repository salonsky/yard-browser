'use strict';
// Exports in the formats other browsers import: bookmarks as the standard
// "Netscape" bookmarks HTML file, passwords and history as CSV.

const { ROOTS, ROOT_NAMES, entriesFor } = require('./bookmarks');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function bookmarksHtml(list, now = Date.now()) {
  const stamp = Math.floor(now / 1000);
  const out = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. Exported from Yard Browser. -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ];
  const walk = (root, path, depth) => {
    const pad = '    '.repeat(depth);
    for (const e of entriesFor(list, root, path)) {
      if (e.type === 'bookmark') {
        out.push(`${pad}<DT><A HREF="${esc(e.bookmark.url)}" ADD_DATE="${stamp}">${esc(e.bookmark.title)}</A>`);
      } else {
        out.push(`${pad}<DT><H3 ADD_DATE="${stamp}">${esc(e.name)}</H3>`, `${pad}<DL><p>`);
        walk(root, e.path, depth + 1);
        out.push(`${pad}</DL><p>`);
      }
    }
  };
  for (const root of ROOTS) {
    if (!list.some((b) => b.root === root)) continue;
    const bar = root === 'bar' ? ' PERSONAL_TOOLBAR_FOLDER="true"' : '';
    out.push(`    <DT><H3 ADD_DATE="${stamp}"${bar}>${esc(ROOT_NAMES[root])}</H3>`, '    <DL><p>');
    walk(root, [], 2);
    out.push('    </DL><p>');
  }
  out.push('</DL><p>', '');
  return out.join('\n');
}

const csvCell = (v, safe = true) => {
  let s = String(v == null ? '' : v);
  // Stop spreadsheet apps from running a cell as a formula. Not for
  // passwords: they must come back exactly as they are.
  if (safe && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows, safe = true) => `${rows.map((r) => r.map((c) => csvCell(c, safe)).join(',')).join('\r\n')}\r\n`;

// Same columns as Chrome's export, so Chrome, Edge and others can import it.
function passwordsCsv(items) {
  return csv([['name', 'url', 'username', 'password', 'note'],
    ...items.map((i) => [hostName(i.origin), `${i.origin}/`, i.username, i.password, ''])], false);
}

function historyCsv(items) {
  return csv([['time', 'title', 'url'], ...items.map((h) => [new Date(h.time).toISOString(), h.title, h.url])]);
}

function hostName(origin) { try { return new URL(origin).hostname; } catch (_) { return origin; } }

module.exports = { bookmarksHtml, passwordsCsv, historyCsv, csvCell };
