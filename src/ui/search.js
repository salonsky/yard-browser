'use strict';
// Yard Search window: the frame, blurred page and animation. The search
// engine's own results page is a separate view placed inside #body.
(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  let current = '';

  window.yard.onSearchGeometry((g) => {
    const p = $('panel');
    Object.assign(p.style, { left: `${g.panel.x}px`, top: `${g.panel.y}px`, width: `${g.panel.w}px`, height: `${g.panel.h}px` });
    p.querySelector('header').style.height = `${g.header}px`;
    p.querySelector('footer').style.height = `${g.footer}px`;
  });

  const ns = 'http://www.w3.org/2000/svg';
  const ICONS = {
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    history: 'M12 7v5l3 2M12 3a9 9 0 1 0 9 9',
    bookmark: 'M7 4h10v16l-5-3.5L7 20z',
    url: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
    ai: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  };
  const strip = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  const icon = (type) => {
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[type] || ICONS.search);
    svg.appendChild(p);
    return svg;
  };
  const titleNode = (text, query) => {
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
  };
  let lastKeys = '';

  // Typing in the address bar: the window opens and lists suggestions.
  window.yard.onSearchTyping((m) => {
    $('q').value = m.query;
    $('q').readOnly = true;
    $('engine').textContent = m.engine;
    $('engine2').textContent = m.engine;
    if (m.first) {
      $('snap').classList.remove('on');
      root.classList.remove('ready', 'closing', 'loading', 'settled', 'open');
      root.classList.add('typing');
      lastKeys = '';
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
    } else {
      root.classList.remove('ready', 'loading', 'closing');
      root.classList.add('typing', 'open');
    }
    // Rows only animate in when the list itself changes, not on arrow keys.
    const keys = m.items.map((i) => i.type + i.value).join('|');
    root.classList.toggle('settled', keys === lastKeys);
    lastKeys = keys;
    const list = $('sugs');
    list.textContent = '';
    m.items.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = `${item.type}${i === m.selected ? ' sel' : ''}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === m.selected));
      li.append(icon(item.type), titleNode(item.title, item.type === 'search' || item.type === 'url' ? m.query : ''));
      const sub = document.createElement('div');
      sub.className = 'sub';
      if (item.type === 'search' && !item.remote) sub.textContent = `Search ${item.engine || m.engine}`;
      else if (item.type === 'ai') sub.textContent = 'Ask the assistant';
      else if (item.url) sub.textContent = strip(item.url);
      li.appendChild(sub);
      li.addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.pickSuggestion(i); });
      list.appendChild(li);
    });
  });

  // Closed from outside (a page was chosen, another tab opened ...): start
  // fresh next time, so the window animates in again.
  window.yard.onSearchClosed(() => {
    root.classList.remove('open', 'closing', 'loading', 'ready', 'typing', 'settled');
    $('snap').classList.remove('on');
    $('sugs').textContent = '';
  });

  window.yard.onSearchSnapshot((src) => { $('snap').src = src; $('snap').classList.add('on'); });

  window.yard.onSearchOpen((m) => {
    current = m.query;
    root.classList.remove('typing', 'settled');
    $('q').readOnly = false;
    $('engine2').textContent = m.engine;
    $('q').value = m.query;
    $('engine').textContent = m.engine;
    $('status').textContent = `Searching ${m.engine}…`;
    if (m.snapshot) { $('snap').src = m.snapshot; $('snap').classList.add('on'); }
    root.classList.remove('ready', 'closing');
    root.classList.add('loading');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
  });

  window.yard.onSearchReady(() => { root.classList.remove('loading'); root.classList.add('ready'); });

  const close = () => {
    root.classList.add('closing');
    setTimeout(() => {
      root.classList.remove('open', 'closing', 'loading', 'ready', 'typing', 'settled');
      $('snap').classList.remove('on');
      window.yard.closeSearch();
    }, 170);
  };
  $('close').addEventListener('click', close);
  $('backdrop').addEventListener('mousedown', close);
  $('full').addEventListener('click', () => window.yard.searchFull());
  $('again').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (q && q !== current) window.yard.searchAgain(q);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
})();
