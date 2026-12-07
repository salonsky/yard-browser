'use strict';

const $ = (id) => document.getElementById(id);
const ROOTS = [['bar', 'Bookmarks bar'], ['other', 'Other bookmarks'], ['mobile', 'Mobile bookmarks']];
let all = [];
const openFolders = new Set(['bar']); // remembered while the page is open

const ns = 'http://www.w3.org/2000/svg';
function icon(d) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d);
  svg.appendChild(p);
  return svg;
}
const FOLDER = 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z';

function bookmarkRow(b, showPath) {
  const li = document.createElement('li');
  const box = document.createElement('div');
  box.className = 'grow';
  const a = document.createElement('a');
  a.href = b.url;
  a.textContent = b.title || b.url;
  const meta = document.createElement('span');
  meta.className = 'meta';
  const where = showPath ? [ROOTS.find((r) => r[0] === b.root)[1], ...b.folder].join(' › ') : '';
  meta.textContent = where ? `${where} · ${b.url}` : b.url;
  box.append(a, meta);
  const actions = document.createElement('div');
  actions.className = 'actions';
  const remove = document.createElement('button');
  remove.className = 'btn';
  remove.textContent = 'Remove';
  remove.addEventListener('click', async () => { await window.yard.removeBookmark(b.url); refresh(); });
  actions.appendChild(remove);
  li.append(box, actions);
  return li;
}

// Folder contents in order: bookmarks and sub-folders.
function entries(root, path) {
  const out = [];
  const seen = new Set();
  for (const b of all) {
    if (b.root !== root || !path.every((x, i) => b.folder[i] === x)) continue;
    if (b.folder.length === path.length) out.push({ b });
    else {
      const name = b.folder[path.length];
      if (!seen.has(name)) { seen.add(name); out.push({ folder: name }); }
    }
  }
  return out;
}

function count(root, path) {
  return all.filter((b) => b.root === root && path.every((x, i) => b.folder[i] === x)).length;
}

function folderBlock(root, path, title, depth) {
  const key = [root, ...path].join('\u0000');
  const det = document.createElement('details');
  det.className = depth ? 'folder' : 'folder top';
  det.open = openFolders.has(key);
  det.addEventListener('toggle', () => { if (det.open) openFolders.add(key); else openFolders.delete(key); });
  const sum = document.createElement('summary');
  sum.append(icon(FOLDER));
  const name = document.createElement('span');
  name.className = 'fname';
  name.textContent = title;
  const n = document.createElement('span');
  n.className = 'count';
  n.textContent = String(count(root, path));
  sum.append(name, n);
  det.appendChild(sum);
  const ul = document.createElement('ul');
  ul.className = 'list';
  let filled = false;
  const fill = () => {
    if (filled) return;
    filled = true;
    for (const e of entries(root, path)) {
      if (e.b) ul.appendChild(bookmarkRow(e.b, false));
      else {
        const li = document.createElement('li');
        li.className = 'sub';
        li.appendChild(folderBlock(root, [...path, e.folder], e.folder, depth + 1));
        ul.appendChild(li);
      }
    }
  };
  if (det.open) fill();
  det.addEventListener('toggle', fill);
  det.appendChild(ul);
  return det;
}

function render() {
  const tree = $('tree');
  tree.textContent = '';
  $('empty').hidden = all.length > 0;
  $('search').hidden = all.length < 8;
  const q = $('search').value.trim().toLowerCase();
  if (q) {
    const ul = document.createElement('ul');
    ul.className = 'list';
    const hits = all.filter((b) => `${b.title} ${b.url} ${b.folder.join(' ')}`.toLowerCase().includes(q));
    for (const b of hits.slice(0, 300)) ul.appendChild(bookmarkRow(b, true));
    if (!hits.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'No bookmarks match.';
      tree.appendChild(p);
    } else tree.appendChild(ul);
    return;
  }
  for (const [root, title] of ROOTS) {
    if (count(root, [])) tree.appendChild(folderBlock(root, [], title, 0));
  }
}

async function refresh() {
  const list = (await window.yard.getBookmarks()) || [];
  all = list.map((b) => ({ ...b, root: b.root || 'bar', folder: Array.isArray(b.folder) ? b.folder : [] }));
  render();
}

$('search').addEventListener('input', render);
window.addEventListener('focus', refresh);
refresh();
