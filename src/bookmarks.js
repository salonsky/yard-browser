'use strict';

// Bookmarks are one ordered list. Each one knows its root ('bar', 'other'
// or 'mobile') and its folder path, so Chrome's layout survives an import.

const ROOTS = ['bar', 'other', 'mobile'];
const ROOT_NAMES = { bar: 'Bookmarks bar', other: 'Other bookmarks', mobile: 'Mobile bookmarks' };

function normalize(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((b) => b && typeof b.url === 'string').map((b) => ({
    url: b.url,
    title: String(b.title || b.url).slice(0, 300),
    root: ROOTS.includes(b.root) ? b.root : 'bar',
    folder: Array.isArray(b.folder) ? b.folder.map((f) => String(f).slice(0, 120)).slice(0, 20) : [],
    // Bookmarks imported before folders were kept have no root at all.
    ...(b.root ? {} : { legacy: true }),
  }));
}

const samePath = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const startsWith = (path, prefix) => prefix.every((x, i) => path[i] === x);

// What sits directly inside a folder, in order: bookmarks and sub-folders
// (a folder appears where its first bookmark does).
function entriesFor(list, root, path = []) {
  const out = [];
  const folders = new Set();
  list.forEach((b, index) => {
    if (b.root !== root || !startsWith(b.folder, path)) return;
    if (b.folder.length === path.length) out.push({ type: 'bookmark', index, bookmark: b });
    else {
      const name = b.folder[path.length];
      if (!folders.has(name)) { folders.add(name); out.push({ type: 'folder', name, path: [...path, name] }); }
    }
  });
  return out;
}

function countIn(list, root, path) {
  return list.filter((b) => b.root === root && startsWith(b.folder, path)).length;
}

// Adds imported bookmarks. Ones already saved by an older, flat import are
// moved into their Chrome folders instead of being added twice.
function mergeImport(list, imported) {
  const byUrl = new Map(list.map((b) => [b.url, b]));
  let added = 0;
  let organised = 0;
  for (const bm of imported) {
    const have = byUrl.get(bm.url);
    if (have) {
      if (have.legacy) {
        have.root = bm.root;
        have.folder = bm.folder;
        delete have.legacy;
        organised += 1;
      }
      continue;
    }
    const fresh = { url: bm.url, title: bm.title, root: bm.root, folder: bm.folder };
    list.push(fresh);
    byUrl.set(bm.url, fresh);
    added += 1;
  }
  // Put the imported ones in Chrome's order, in the slots they occupy, and
  // leave everything else where it was.
  const order = new Map(imported.map((b, i) => [b.url, i]));
  const slots = [];
  list.forEach((b, i) => { if (order.has(b.url)) slots.push(i); });
  const moved = slots.map((i) => list[i]).sort((x, y) => order.get(x.url) - order.get(y.url));
  const sorted = list.slice();
  slots.forEach((slot, k) => { sorted[slot] = moved[k]; });
  return { list: sorted, added, organised };
}

module.exports = { ROOTS, ROOT_NAMES, normalize, entriesFor, countIn, mergeImport, samePath };
