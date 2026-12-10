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
    panelH = g.panel.h;
    if (typeof reportHeight === 'function' && !root.classList.contains('typing')) reportHeight();
  });

  const ns = 'http://www.w3.org/2000/svg';
  const ICONS = {
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    history: 'M12 7v5l3 2M12 3a9 9 0 1 0 9 9',
    bookmark: 'M7 4h10v16l-5-3.5L7 20z',
    url: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
    ai: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
    tab: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18',
    action: 'M13 3 5 14h6l-1 7 8-11h-6z',
    download: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  };
  const GROUPS = {
    top: 'Top match', recall: 'From your history', action: 'Actions', tab: 'Open tabs', ask: 'Ask Yard', search: 'Search the web', page: 'History and bookmarks', download: 'Downloads',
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
  const NOTHING = {
    tabs: 'No other open tabs match.', history: 'Nothing in your history matches.', bookmarks: 'No bookmarks match.',
    ask: 'Type a question for Yard.', web: 'Type something to search the web.', all: '',
  };
  for (const b of document.querySelectorAll('#filters button')) {
    b.addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.searchFilter(b.dataset.f); });
  }
  // ---- Yard Peek
  let peekNow = '';
  window.yard.onPeek((p) => {
    const box = $('peek');
    document.documentElement.classList.toggle('peeking', !!p);
    box.hidden = !p;
    if (!p) { peekNow = ''; return; }
    const fresh = p.url !== peekNow;
    peekNow = p.url;
    $('peek-site').textContent = [p.site, p.host].filter(Boolean).join(' · ') + (p.open ? ' · open in a tab' : '');
    $('peek-title').textContent = p.title || p.host;
    $('peek-desc').textContent = p.loading ? 'Taking a look…' : (p.desc || p.text || 'This page has no description.');
    box.classList.toggle('loading', !!p.loading);
    const img = $('peek-img');
    if (fresh || !p.loading) {
      img.textContent = '';
      img.className = '';
      if (p.image) {
        const i = new Image();
        i.alt = '';
        i.onerror = () => { img.className = 'none'; img.textContent = (p.host || '?').charAt(0).toUpperCase(); };
        i.src = p.image;
        img.appendChild(i);
      } else if (!p.loading) { img.className = 'none'; img.textContent = (p.host || '?').charAt(0).toUpperCase(); }
    }
    $('peek-open').textContent = p.open ? 'Switch to tab' : 'Open';
    $('peek-ai').hidden = !p.canSummarise;
    if (fresh) { $('peek-sum').hidden = true; $('peek-sum-text').textContent = ''; }
  });
  window.yard.onPeekSummary((m) => {
    if (m.url !== peekNow) return;
    $('peek-sum').hidden = false;
    $('peek-sum').classList.toggle('busy', !m.done && !m.error);
    $('peek-sum-text').textContent = m.error || m.text || '';
    if (m.done || m.error) $('peek-ai').hidden = true;
  });
  $('peek-open').addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.peekOpen(false); });
  $('peek-new').addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.peekOpen(true); });
  $('peek-ai').addEventListener('mousedown', (e) => {
    e.preventDefault();
    $('peek-ai').hidden = true;
    $('peek-sum').hidden = false;
    $('peek-sum').classList.add('busy');
    $('peek-sum-text').textContent = 'Reading the page…';
    window.yard.peekSummary();
  });

  window.yard.onSearchTyping((m) => {
    for (const b of document.querySelectorAll('#filters button')) {
      const on = b.dataset.f === (m.filter || 'all');
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
    $('nothing').hidden = m.items.length > 0;
    $('nothing').textContent = NOTHING[m.filter] || '';
    $('q').value = m.query;
    $('q').readOnly = true;
    $('engine').textContent = m.engine;
    $('engine2').textContent = m.engine;
    if (!ans.hidden) { ans.hidden = true; root.classList.remove('thinking'); }
    if (m.first) {
      $('card').hidden = true;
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
    let group = null;
    m.items.forEach((item, i) => {
      const g = item.group || 'search';
      if (g !== group) {
        group = g;
        const h = document.createElement('li');
        h.className = 'group';
        h.setAttribute('role', 'presentation');
        h.textContent = GROUPS[g] || '';
        list.appendChild(h);
      }
      const li = document.createElement('li');
      li.className = `${item.type} g-${g}${i === m.selected ? ' sel' : ''}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === m.selected));
      let ic;
      if (item.type === 'ask' || item.type === 'ai') {
        ic = document.createElement('span');
        ic.className = 'mini-orb';
        ic.innerHTML = '<i></i><i></i>';
      } else ic = icon(item.type);
      const main = document.createElement('div');
      main.className = 'main';
      main.appendChild(titleNode(item.title, item.type === 'search' || item.type === 'url' ? m.query : ''));
      const note = document.createElement('div');
      note.className = 'note';
      if (item.type === 'tab') note.textContent = strip(item.url);
      else if (item.type === 'action' || item.type === 'download') note.textContent = item.sub || '';
      else if (item.type === 'bookmark') note.textContent = `${strip(item.url)} · bookmark`;
      else if (item.type === 'history') note.textContent = item.sub || strip(item.url);
      else if (item.type === 'ask' && item.sub) note.textContent = item.sub;
      if (note.textContent) main.appendChild(note);
      const hint = document.createElement('div');
      hint.className = 'sub';
      if (item.type === 'tab') hint.textContent = 'Switch to tab';
      else if (item.type === 'action') hint.textContent = 'Do it';
      else if (item.type === 'download') hint.textContent = 'Open file';
      else if (item.busy) { hint.textContent = ''; li.classList.add('busy'); }
      else if (item.type === 'ask' && item.group === 'recall') hint.textContent = item.action ? 'Ask Yard' : '';
      else if (item.type === 'ask' || item.type === 'ai') hint.textContent = item.type === 'ai' ? 'Ask the assistant' : 'Ask Yard';
      else if (item.type === 'search') hint.textContent = item.remote ? '' : `Search ${item.engine || m.engine}`;
      else if (item.type === 'url') hint.textContent = 'Open';
      else hint.textContent = 'Open';
      li.append(ic, main, hint);
      li.addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.pickSuggestion(i); });
      list.appendChild(li);
    });
    const sel = list.querySelector('li.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  });

  // Closed from outside (a page was chosen, another tab opened ...): start
  // fresh next time, so the window animates in again.
  window.yard.onSearchClosed(() => {
    root.classList.remove('open', 'closing', 'loading', 'ready', 'typing', 'settled');
    $('snap').classList.remove('on');
    $('sugs').textContent = '';
    $('card').hidden = true;
    ans.hidden = true;
    root.classList.remove('thinking');
  });


  // ---------------------------------------------------------- instant card
  const CARD_ICONS = {
    calc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/></svg>',
    currency: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
    weather: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/></svg>',
    bible: '<svg viewBox="0 0 24 24"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M12 6.5v6M9.5 8.8h5"/></svg>',
    booking: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  };
  let cardAction = '';
  window.yard.onSearchCard((c) => {
    const el = $('card');
    if (!c) { el.hidden = true; return; }
    $('card-icon').innerHTML = CARD_ICONS[c.kind] || '';
    $('card-title').textContent = c.title;
    $('card-sub').textContent = c.sub || '';
    $('card-note').textContent = c.note || '';
    cardAction = c.action || c.link || '';
    el.hidden = false;
  });
  $('card').addEventListener('mousedown', (e) => { e.preventDefault(); if (cardAction) window.yard.cardAction(cardAction); });

  // ----------------------------------------------------------- Yard Answer
  const ans = $('answer');
  let panelH = 600;
  let expanded = false;
  let run = 0;
  let text = '';
  let sources = []; // cited, in order: { url, title }
  let found = []; // pages the search turned up
  let stage = '';
  let followText = ''; // the follow-up being answered

  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return u; } };
  const COLORS = ['#D9B77C', '#8FC7A8', '#9CB6F0', '#E7A38B', '#C5A6E8', '#E3D07A', '#86C9D6', '#F0A6C0'];
  const colorFor = (u) => { let h = 0; for (const ch of host(u)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
  const badge = (u) => { const b = document.createElement('b'); b.textContent = host(u).charAt(0).toUpperCase(); b.style.background = colorFor(u); return b; };

  function sourceNo(url, title) {
    let i = sources.findIndex((s) => s.url === url);
    if (i < 0) { sources.push({ url, title: title || url }); i = sources.length - 1; }
    return i + 1;
  }

  function reportHeight() {
    ans.style.maxHeight = `${Math.round(panelH * (expanded ? 0.72 : 0.42))}px`;
    window.yard.setAnswerHeight(ans.hidden ? 0 : ans.offsetHeight);
  }
  new ResizeObserver(reportHeight).observe(ans);

  function setStep(words) {
    const s = $('step');
    if (s.textContent === words) return;
    s.textContent = words;
    s.classList.remove('swap');
    void s.offsetWidth;
    s.classList.add('swap');
  }

  // Plain text with **bold**, "- " bullets, [[n]] source numbers and
  // markdown links (OpenAI writes its sources inline as links).
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function inline(line) {
    let h = esc(line);
    h = h.replace(/\(?\s*\[([^\]]{1,120})\]\((https?:\/\/[^)\s]+)\)\s*\)?/g, (_m, _label, url) => {
      const raw = url.replace(/&amp;/g, '&');
      return `<button class="cite" data-u="${encodeURIComponent(raw)}">${sourceNo(raw)}</button>`;
    });
    h = h.replace(/\[\[(\d+)\]\]/g, (_m, n) => {
      const s = sources[Number(n) - 1];
      return s ? `<button class="cite" data-u="${encodeURIComponent(s.url)}">${n}</button>` : '';
    });
    return h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  // The AI ends its answer with "RELATED: q1 | q2"; that line becomes the
  // "Explore further" questions instead of showing as text.
  function splitRelated(all) {
    const m = all.match(/(^|\n)\s*\**RELATED\**:?([\s\S]*)$/i);
    if (m) {
      return { body: all.slice(0, m.index), related: m[2].split('|').map((q) => q.replace(/\[\[?\d+\]?\]/g, '').replace(/[*_]/g, '').trim()).filter((q) => q.length > 3 && q.length < 140).slice(0, 3) };
    }
    // Hide a half-written marker while it streams in.
    const tail = all.match(/\n\s*([A-Z]{1,7})$/);
    if (tail && 'RELATED'.startsWith(tail[1])) return { body: all.slice(0, tail.index), related: [] };
    return { body: all, related: [] };
  }

  function renderExplore() {
    const { related } = splitRelated(text);
    const box = $('explore');
    box.hidden = !related.length;
    const list = $('explore-list');
    list.textContent = '';
    for (const q of related) {
      const b = document.createElement('button');
      b.textContent = q;
      b.addEventListener('click', () => window.yard.exploreQuestion(q));
      list.appendChild(b);
    }
  }

  function render() {
    const out = [];
    let list = null;
    for (const raw of splitRelated(text).body.split(/\n/)) {
      const line = raw.trimEnd();
      const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
      if (bullet) { if (!list) { list = []; out.push(list); } list.push(bullet[1]); continue; }
      list = null;
      if (line.trim()) out.push(line);
    }
    $('ans-text').innerHTML = out.map((x) => (Array.isArray(x)
      ? `<ul>${x.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`
      : `<p>${inline(x)}</p>`)).join('');
    requestAnimationFrame(() => {
      const t = $('ans-text');
      $('ans-more').hidden = expanded || ans.scrollHeight <= ans.clientHeight + 2;
      void t;
    });
  }

  function renderSources() {
    const box = $('ans-sources');
    box.textContent = '';
    const list = sources.length ? sources : found.slice(0, 5);
    list.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'src';
      b.dataset.u = encodeURIComponent(s.url);
      b.title = s.url;
      b.style.animationDelay = `${i * 0.05}s`;
      const label = document.createElement('span');
      label.textContent = `${sources.length ? `${i + 1}. ` : ''}${s.title && s.title !== s.url ? s.title : host(s.url)}`;
      b.append(badge(s.url), label);
      box.appendChild(b);
    });
  }

  function resetAnswer(plan) {
    run += 1;
    text = '';
    sources = [];
    found = [];
    expanded = false;
    stage = '';
    $('ans-text').textContent = '';
    $('ans-sources').textContent = '';
    $('follow').hidden = true;
    $('explore').hidden = true;
    if (!followText) { $('ans-q').hidden = true; }
    followText = '';
    $('found').textContent = '';
    $('found').classList.remove('gone');
    $('step').textContent = '';
    ans.className = '';
    root.classList.remove('thinking');
    $('ans-ask').hidden = plan !== 'button';
    $('ans-setup').hidden = plan !== 'setup';
    ans.querySelector('.ans-top').hidden = plan === 'button' || plan === 'setup';
    ans.hidden = !plan || plan === 'off';
    reportHeight();
  }

  window.yard.onAnswerEvent((e) => {
    if (e.type === 'start') {
      resetAnswer('auto');
      ans.classList.add('working');
      root.classList.add('thinking');
      stage = 'asking';
      setStep(`Asking ${e.provider}…`);
      return;
    }
    if (e.type === 'step' && e.stage === 'searching') {
      ans.classList.remove('writing');
      ans.classList.add('searching');
      $('found').classList.remove('gone');
      stage = 'searching';
      setStep(e.query ? `Searching the web for “${e.query}”` : 'Searching the web…');
    } else if (e.type === 'sources') {
      const box = $('found');
      for (const s of e.list) {
        if (found.some((f) => f.url === s.url)) continue;
        found.push(s);
        if (box.children.length < 6) { const b = badge(s.url); b.title = host(s.url); b.style.animationDelay = `${box.children.length * 0.08}s`; box.appendChild(b); }
      }
      stage = 'reading';
      setStep(`Reading ${found.length} ${found.length === 1 ? 'page' : 'pages'}…`);
    } else if (e.type === 'reset') {
      text = '';
      render();
    } else if (e.type === 'text') {
      text += e.text;
      // A short line before any search is usually "I'll look that up";
      // hold it back until it is clearly the answer itself.
      if (stage === 'asking' && text.length < 160) return;
      if (stage !== 'writing') {
        stage = 'writing';
        ans.classList.remove('searching');
        ans.classList.add('writing');
        setStep(found.length ? `Writing from ${found.length} ${found.length === 1 ? 'source' : 'sources'}…` : 'Writing…');
        const box = $('found');
        // Each badge flies into the orb.
        [...box.children].forEach((b, i) => { b.style.setProperty('--fly', `${-(i + 1) * 26 - 300}px`); b.style.animationDelay = `${i * 0.06}s`; });
        box.classList.add('gone');
      }
      render();
    } else if (e.type === 'cite') {
      const n = sourceNo(e.url, e.title);
      if (!new RegExp(`\\[\\[${n}\\]\\]\\s*$`).test(text)) text = text.replace(/\s*$/, (ws) => `[[${n}]]${ws}`);
      render();
    } else if (e.type === 'done') {
      ans.classList.remove('working', 'searching', 'writing');
      ans.classList.add('answered');
      root.classList.remove('thinking');
      const n = sources.length || found.length;
      setStep(n ? `Answered from ${n} ${n === 1 ? 'source' : 'sources'}` : 'Answered');
      if (!text.trim()) { setStep('No answer this time. The results are below.'); }
      render();
      renderSources();
      renderExplore();
      if (text.trim()) { $('follow').hidden = false; $('follow-q').value = ''; }
    } else if (e.type === 'error') {
      ans.classList.remove('working', 'searching', 'writing');
      ans.classList.add('err');
      root.classList.remove('thinking');
      setStep(e.text);
    }
  });

  ans.addEventListener('click', (e) => {
    const t = e.target.closest('[data-u]');
    if (t) { e.preventDefault(); window.yard.openResult(decodeURIComponent(t.dataset.u), e.ctrlKey || e.metaKey); }
  });
  $('ans-more').addEventListener('click', () => { expanded = true; $('ans-more').hidden = true; ans.style.overflowY = 'auto'; reportHeight(); });
  $('ans-ask').addEventListener('click', () => { $('ans-ask').hidden = true; window.yard.askAnswer(); });
  $('follow').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = $('follow-q').value.trim();
    if (!f) return;
    const before = splitRelated(text).body;
    followText = f;
    $('ans-q').textContent = f;
    $('ans-q').hidden = false;
    $('follow').hidden = true;
    window.yard.followUp(current, before.slice(0, 6000), f);
  });
  $('ans-setup-go').addEventListener('click', (e) => { e.preventDefault(); window.yard.cardAction('ai-settings'); });

  window.yard.onSearchSnapshot((src) => { $('snap').src = src; $('snap').classList.add('on'); });

  window.yard.onSearchOpen((m) => {
    current = m.query;
    root.classList.remove('typing', 'settled');
    resetAnswer(m.answer);
    if (m.country) {
      $('local-name').textContent = m.country;
      $('local').title = `Favour results from ${m.country}`;
    }
    $('local').classList.toggle('on', !!m.local);
    $('local').setAttribute('aria-pressed', String(!!m.local));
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
  $('local').addEventListener('click', () => window.yard.setLocalSearch(!$('local').classList.contains('on')));
  $('again').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (q && q !== current) window.yard.searchAgain(q);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
})();
