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

  window.yard.onSearchOpen((m) => {
    current = m.query;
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
      root.classList.remove('open', 'closing', 'loading', 'ready');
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
