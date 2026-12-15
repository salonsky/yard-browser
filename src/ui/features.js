'use strict';

const $ = (id) => document.getElementById(id);
const ON = { computer: 'Computer', android: 'Android' };
let f = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function isNew(it) {
  return !!it.since && f.whatsNew.slice(0, 2).some((r) => r.version === it.since);
}

function render() {
  const q = $('search').value.trim().toLowerCase();
  const nw = $('new');
  nw.textContent = '';
  if (!q) {
    nw.appendChild(el('h2', 'h2 first', 'What\'s new'));
    const ul = el('ul', 'list feat-list');
    for (const r of f.whatsNew.slice(0, 3)) {
      for (const item of r.items) {
        const li = el('li');
        const box = el('div', 'grow');
        box.append(el('div', 'name wrap', item), el('span', 'meta', `Yard ${r.version} · ${r.date}`));
        li.appendChild(box);
        ul.appendChild(li);
      }
    }
    nw.appendChild(ul);
  }
  const groups = $('groups');
  groups.textContent = '';
  let shown = 0;
  for (const g of f.groups) {
    const items = g.items.filter((it) => !q || `${it.name} ${it.what} ${it.how}`.toLowerCase().includes(q));
    if (!items.length) continue;
    groups.appendChild(el('h2', 'h2', g.title));
    const ul = el('ul', 'list feat-list');
    for (const it of items) {
      const li = el('li');
      const box = el('div', 'grow');
      const name = el('div', 'name wrap', it.name);
      if (isNew(it)) name.appendChild(el('span', 'chip new', 'New'));
      for (const o of it.on) name.appendChild(el('span', 'chip', ON[o] || o));
      box.append(name, el('div', 'meta wrap', it.what), el('div', 'meta wrap how', it.how));
      li.appendChild(box);
      ul.appendChild(li);
      shown += 1;
    }
    groups.appendChild(ul);
  }
  $('none').hidden = shown > 0;
}

(async () => {
  f = await window.yard.getFeatures();
  const count = f.groups.reduce((n, g) => n + g.items.length, 0);
  $('intro').textContent = `${count} things Yard does on your computer and your Android phone, and where to find each one. Up to date for Yard ${f.version}. Also at yardbrowser.com/features.`;
  render();
})();
$('search').addEventListener('input', render);
