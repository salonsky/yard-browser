'use strict';

const list = document.getElementById('list');
const ns = 'http://www.w3.org/2000/svg';
const ICONS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  history: 'M12 7v5l3 2M12 3a9 9 0 1 0 9 9',
  bookmark: 'M7 4h10v16l-5-3.5L7 20z',
  url: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
  ai: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
};
const strip = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

function icon(type) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONS[type] || ICONS.search);
  svg.appendChild(p);
  return svg;
}

// The part of a suggestion beyond what was typed is shown in bold.
function titleNode(text, query) {
  const t = document.createElement('div');
  t.className = 't';
  const q = query.trim().toLowerCase();
  if (q && text.toLowerCase().startsWith(q) && text.length > q.length) {
    const typed = document.createElement('span');
    typed.textContent = text.slice(0, q.length);
    const rest = document.createElement('b');
    rest.textContent = text.slice(q.length);
    t.append(typed, rest);
  } else t.textContent = text;
  return t;
}

window.yard.onSuggestItems(({ items, selected, query }) => {
  list.textContent = '';
  items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = `${item.type}${i === selected ? ' sel' : ''}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(i === selected));
    li.append(icon(item.type), titleNode(item.title, item.type === 'search' || item.type === 'url' ? query : ''));
    const sub = document.createElement('div');
    sub.className = 'sub';
    if (item.type === 'search' && !item.remote) sub.textContent = `Search ${item.engine || ''}`.trim();
    else if (item.type === 'ai') sub.textContent = 'Ask the assistant';
    else if (item.url) sub.textContent = strip(item.url);
    li.appendChild(sub);
    li.addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.pickSuggestion(i); });
    list.appendChild(li);
  });
});

function applyScale(p) { if (p && p.values) document.documentElement.style.zoom = String((p.values.uiScale || 100) / 100); }
window.yard.getSettings().then(applyScale);
window.yard.onSettings(applyScale);
