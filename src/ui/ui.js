'use strict';

const $ = (id) => document.getElementById(id);
const address = $('address');
const tablist = $('tablist');
const bookmarksBar = $('bookmarks');

let state = { tabs: [], activeId: null, url: '', bookmarks: [], settings: {}, dark: true };

if (window.yard.platform === 'darwin') document.body.classList.add('mac');

function isImageUrl(url) {
  return /^(https?:|data:image\/)/i.test(url || '');
}

const failedIcons = new Set();

function renderTabs() {
  tablist.textContent = '';
  for (const tab of state.tabs) {
    const el = document.createElement('div');
    el.className = 'tab' + (tab.id === state.activeId ? ' active' : '') + (tab.loading ? ' loading' : '')
      + (tab.asleep ? ' asleep' : '') + (tab.private ? ' private' : '');
    el.title = tab.private ? `${tab.title} (private)` : (tab.asleep ? `${tab.title} (sleeping to save memory)` : tab.title);

    const icon = tab.internal ? 'yard-icon.png' : tab.favicon;
    if (tab.private) {
      el.insertAdjacentHTML('beforeend', '<svg class="mask" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11h18M6 11l1.5-5h9L18 11"/><circle cx="7.5" cy="16" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/><path d="M10.1 16h3.8"/></svg>');
    } else if (icon && (tab.internal || isImageUrl(icon)) && !failedIcons.has(icon) && !tab.loading) {
      const img = document.createElement('img');
      img.alt = '';
      img.addEventListener('error', () => {
        failedIcons.add(icon);
        const dot = document.createElement('span');
        dot.className = 'dot';
        img.replaceWith(dot);
      });
      img.src = icon;
      el.appendChild(img);
    } else {
      const dot = document.createElement('span');
      dot.className = 'dot';
      el.appendChild(dot);
    }

    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = tab.title;
    el.appendChild(title);

    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.title = 'Close tab';
    close.setAttribute('aria-label', 'Close tab');
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      window.yard.closeTab(tab.id);
    });
    el.appendChild(close);

    el.addEventListener('mousedown', (e) => {
      // Pressing on × must not switch tabs: switching redraws the tab
      // strip, which would remove the × before the click lands.
      if (e.target instanceof Element && e.target.closest('.close')) return;
      if (e.button === 1) {
        e.preventDefault();
        window.yard.closeTab(tab.id);
      } else if (e.button === 0) {
        const before = state.activeId;
        window.yard.activateTab(tab.id);
        startTabDrag(tab.id, before, e);
      }
    });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); window.yard.tabMenu(tab.id, e.clientX, e.clientY); });
    el.classList.toggle('split', (state.splitIds || []).includes(tab.id));
    tablist.appendChild(el);
  }
}

// Side by Side: pull a tab down onto the page to put it on the left or right
// of the tab you were on.
function startTabDrag(tabId, otherId, down) {
  if (otherId == null || otherId === tabId) return;
  const y0 = down.clientY;
  const move = (e) => {
    if (!(e.buttons & 1)) { stop(); return; }
    if (e.clientY - y0 > 22) { stop(); window.yard.splitTabDrag(tabId, otherId); }
  };
  const stop = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', stop); };
  document.addEventListener('mousemove', move);
  document.addEventListener('mouseup', stop);
}

// What sits at the top level of the bookmarks bar, in order: bookmarks and
// folders (a folder appears where its first bookmark does).
function barEntries() {
  const out = [];
  const folders = new Set();
  state.bookmarks.forEach((bm, index) => {
    if ((bm.root || 'bar') !== 'bar' || !/^https?:\/\//i.test(bm.url)) return;
    const folder = bm.folder || [];
    if (!folder.length) out.push({ type: 'bookmark', bm, index });
    else if (!folders.has(folder[0])) { folders.add(folder[0]); out.push({ type: 'folder', name: folder[0] }); }
  });
  return out;
}

const FOLDER_ICON = 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z';

function folderButton(label, spec, cls) {
  const btn = document.createElement('button');
  btn.className = `bm folder ${cls || ''}`.trim();
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', FOLDER_ICON);
  svg.appendChild(p);
  const span = document.createElement('span');
  span.textContent = label;
  btn.append(svg, span);
  btn.title = label;
  btn.addEventListener('click', () => {
    const r = btn.getBoundingClientRect();
    window.yard.folderMenu(spec, r.left, r.bottom + 2);
  });
  return btn;
}

let favIcons = {};
const hostKey = (url) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch (_) { return ''; } };
function loadFavicons() {
  window.yard.getFavicons().then((m) => { favIcons = m || {}; if (state) renderBookmarks(); }).catch(() => {});
}
window.yard.onFaviconsChanged(loadFavicons);
loadFavicons();

function renderBookmarks() {
  bookmarksBar.textContent = '';
  if (!state.bookmarks.length) {
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = 'Press the star or Ctrl+D to bookmark a page.';
    bookmarksBar.appendChild(hint);
    return;
  }
  barEntries().forEach((entry, pos) => {
    let btn;
    if (entry.type === 'folder') {
      btn = folderButton(entry.name, { root: 'bar', path: [entry.name] });
    } else {
      const { bm, index } = entry;
      btn = document.createElement('button');
      btn.className = 'bm';
      const icon = favIcons[hostKey(bm.url)];
      if (icon) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = icon;
        btn.appendChild(img);
      } else {
        btn.insertAdjacentHTML('beforeend', '<svg class="globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>');
      }
      const span = document.createElement('span');
      span.textContent = bm.title || bm.url;
      btn.appendChild(span);
      btn.title = `${bm.title || ''}\n${bm.url}`.trim();
      btn.addEventListener('click', () => window.yard.go(bm.url));
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        window.yard.bookmarkMenu(index, e.clientX, e.clientY);
      });
    }
    btn.dataset.pos = String(pos);
    bookmarksBar.appendChild(btn);
  });
  const more = document.createElement('button');
  more.className = 'more';
  more.textContent = '»';
  more.title = 'More bookmarks';
  bookmarksBar.appendChild(more);
  if (state.bookmarks.some((b) => b.root === 'other' || b.root === 'mobile')) {
    bookmarksBar.appendChild(folderButton('Other bookmarks', { root: 'other', path: [] }, 'other'));
  }
  fitBookmarks();
}

// Entries that don't fit go into the » menu, before Other bookmarks.
function fitBookmarks() {
  const more = bookmarksBar.querySelector('.more');
  if (!more) return;
  const buttons = Array.from(bookmarksBar.querySelectorAll('.bm:not(.other)'));
  buttons.forEach((b) => { b.hidden = false; });
  more.hidden = true;
  const other = bookmarksBar.querySelector('.other');
  const limit = bookmarksBar.clientWidth - 40 - (other ? other.offsetWidth + 8 : 0);
  const first = buttons.findIndex((b) => b.offsetLeft + b.offsetWidth > limit);
  if (first < 0) return;
  buttons.slice(first).forEach((b) => { b.hidden = true; });
  more.hidden = false;
  more.onclick = () => {
    const r = more.getBoundingClientRect();
    window.yard.folderMenu({ root: 'bar', path: [], from: Number(buttons[first].dataset.pos) }, r.left, r.bottom + 2);
  };
}
window.addEventListener('resize', fitBookmarks);

function render() {
  const theme = state.settings.theme === 'system'
    ? (state.dark ? 'dark' : 'light')
    : (state.settings.theme || 'dark');
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.zoom = String((state.settings.uiScale || 100) / 100);
  document.documentElement.style.setProperty('--chrome-h', `${state.chromeHeight || 82}px`);
  document.body.classList.toggle('bar', !!state.settings.bookmarksBar);
  document.documentElement.style.setProperty('--side-w', `${state.sidebarWidth || 64}px`);
  const compact = !!state.settings.compactSidebar;
  document.body.classList.toggle('compact', compact);
  const label = compact ? 'Make sidebar bigger' : 'Make sidebar smaller';
  $('collapse').title = label;
  $('collapse').setAttribute('aria-label', label);

  renderTabs();
  renderBookmarks();
  document.body.classList.toggle('private', !!state.private);
  $('ext-actions').classList.toggle('off', !!state.private);
  document.body.classList.toggle('workmode', !!state.workMode);
  renderFind();
  renderTranslate();

  $('back').disabled = !state.canGoBack;
  $('forward').disabled = !state.canGoForward;
  const star = $('star');
  star.classList.toggle('on', !!state.bookmarked);
  star.disabled = !state.url;
  $('copy-link').disabled = !state.url;
  $('shot-btn').disabled = !state.url;
  $('think-btn').classList.toggle('on', !!state.thinkOpen);
  $('think-btn').disabled = !state.url;
  const sb = $('school-badge');
  sb.hidden = !state.school;
  if (state.school) sb.title = `Managed by ${state.school.name}${state.school.unlocked ? ' (settings unlocked by a teacher)' : ''}`;
  $('split-btn').classList.toggle('on', (state.splitIds || []).includes(state.activeId));
  $('zoom').hidden = !state.url;
  $('zoom-pct').textContent = `${state.zoom || 100}%`;
  $('zoom').classList.toggle('changed', (state.zoom || 100) !== 100);
  if (document.activeElement !== address) address.value = state.url || state.failedUrl || '';
  const sec = $('sec');
  const editing = document.activeElement === address;
  sec.hidden = editing || !state.security;
  sec.className = state.security || '';
  sec.title = state.security === 'secure' ? 'Connection is secure (encrypted)' : 'Not secure: this site is not encrypted';
  $('field').classList.toggle('has-sec', !sec.hidden);

  for (const btn of document.querySelectorAll('#sidebar [data-page]')) {
    const pg = btn.dataset.page;
    btn.classList.toggle('active', pg === 'assistant' ? !!state.assistantOpen
      : pg === 'berean' ? !!state.bereanOpen
        : pg.startsWith('side:') ? state.sideOpen === pg.slice(5) && !state.assistantOpen : pg === state.page);
    const badge = btn.querySelector('.badge');
    if (badge) {
      const n = (state.sideBadges || {})[pg.slice(5)] || 0;
      badge.textContent = n > 99 ? '99+' : n ? String(n) : '';
      badge.hidden = !n;
    }
  }
  $('dl-dot').hidden = !state.activeDownloads;

  renderSiteBar();

  const prompt = state.passwordPrompt;
  document.body.classList.toggle('pw', !!prompt);
  if (prompt) {
    const text = $('pw-text');
    text.textContent = '';
    const b = document.createElement('b');
    b.textContent = prompt.host;
    text.append(prompt.mode === 'update' ? 'Update the saved password for ' : 'Save password for ', b);
    if (prompt.username) {
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = prompt.username;
      text.append('?', who);
    } else text.append('?');
    $('pw-save').textContent = prompt.mode === 'update' ? 'Update' : 'Save';
    $('pw-never').hidden = prompt.mode === 'update';
  }
}

function renderSiteBar() {
  const share = state.sharePrompt;
  const perm = state.permissionPrompt;
  document.body.classList.toggle('site', !!(share || perm));
  const text = $('site-text');
  const select = $('share-source');
  text.textContent = '';
  const b = document.createElement('b');
  if (share) {
    b.textContent = share.host;
    text.append(b, ' wants to share your screen. Choose what to show:');
    const before = select.value;
    select.textContent = '';
    for (const src of share.sources) {
      const o = document.createElement('option');
      o.value = src.id;
      o.textContent = src.name;
      select.appendChild(o);
    }
    if (share.sources.some((x) => x.id === before)) select.value = before;
    select.hidden = false;
    $('site-allow').textContent = 'Share';
    $('site-block').textContent = 'Cancel';
    $('site-dismiss').hidden = true;
  } else if (perm) {
    b.textContent = perm.host;
    if (perm.kinds.length === 1 && perm.kinds[0] === 'popups') text.append('Yard blocked a pop-up from ', b, '.');
    else if (perm.kinds.length === 1 && perm.kinds[0] === 'location') text.append(b, ' wants to know your location.');
    else if (perm.kinds.length === 1 && perm.kinds[0] === 'notifications') text.append(b, ' wants to send you notifications.');
    else if (perm.kinds.length === 1 && perm.kinds[0] === 'clipboard') text.append(b, ' wants to paste what you last copied.');
    else text.append(b, ` wants to use your ${perm.text}.`);
    select.hidden = true;
    $('site-allow').textContent = 'Allow';
    $('site-block').textContent = 'Block';
    $('site-dismiss').hidden = false;
  }
}

function focusAddress(text) {
  address.focus();
  if (typeof text === 'string' && text) {
    // Handed over from the start page's search box: keep typing here.
    handoffAt = Date.now();
    if (!address.value || text.startsWith(address.value) || !sug.typed) address.value = text;
    address.setSelectionRange(address.value.length, address.value.length);
    updateSuggestions(false);
    return;
  }
  address.select();
}

$('newtab').addEventListener('click', () => window.yard.newTab());
$('back').addEventListener('click', () => window.yard.back());
$('forward').addEventListener('click', () => window.yard.forward());
$('reload').addEventListener('click', () => window.yard.reload());
$('zoom-in').addEventListener('click', () => window.yard.zoom(1));
$('zoom-out').addEventListener('click', () => window.yard.zoom(-1));
$('zoom-pct').addEventListener('click', () => window.yard.zoom(0));
$('star').addEventListener('click', () => window.yard.toggleBookmark());

// Copy link: one click copies the page's address; the button shows a tick for a moment.
let copiedTimer = null;
function showCopied() {
  const b = $('copy-link');
  b.classList.add('copied');
  b.title = 'Link copied';
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => { b.classList.remove('copied'); b.title = 'Copy link'; }, 1600);
}
$('copy-link').addEventListener('click', async () => { if (await window.yard.copyLink()) showCopied(); });

$('think-btn').addEventListener('click', () => window.yard.thinkToggle());
$('shot-btn').addEventListener('click', () => window.yard.shotOpen('quick'));
// Right-click the screenshot button to mark it up first.
$('shot-btn').addEventListener('contextmenu', (e) => { e.preventDefault(); window.yard.shotOpen('visible'); });

// Side by Side button: click opens the choices; the menu also ends or adjusts it.
$('split-btn').addEventListener('click', () => {
  const r = $('split-btn').getBoundingClientRect();
  window.yard.splitMenu(r.left, r.bottom + 4);
});
window.yard.onLinkCopied(showCopied);
$('menu').addEventListener('click', () => {
  const r = $('menu').getBoundingClientRect();
  window.yard.openMenu(r.right - 4, r.bottom + 4);
});
$('site-allow').addEventListener('click', () => {
  if (state.sharePrompt) window.yard.answerShare($('share-source').value);
  else window.yard.answerPermission('allow');
});
$('site-block').addEventListener('click', () => {
  if (state.sharePrompt) window.yard.answerShare(null);
  else window.yard.answerPermission('block');
});
$('site-dismiss').addEventListener('click', () => window.yard.answerPermission('dismiss'));
$('pw-save').addEventListener('click', () => window.yard.passwordPrompt('save'));
$('pw-never').addEventListener('click', () => window.yard.passwordPrompt('never'));
$('pw-dismiss').addEventListener('click', () => window.yard.passwordPrompt('dismiss'));
$('collapse').addEventListener('click', () => {
  window.yard.setSetting('compactSidebar', !state.settings.compactSidebar);
});
$('theme').addEventListener('click', () => {
  window.yard.setSetting('theme', state.dark ? 'light' : 'dark');
});
for (const btn of document.querySelectorAll('#sidebar [data-page]')) {
  btn.addEventListener('click', () => {
    if (btn.dataset.page === 'assistant') window.yard.toggleAssistant();
    else if (btn.dataset.page === 'berean') window.yard.toggleBerean();
    else if (btn.dataset.page.startsWith('side:')) window.yard.toggleSide(btn.dataset.page.slice(5));
    else window.yard.openPage(btn.dataset.page);
  });
}

// ------------------------------------------------ address bar suggestions
const sug = { items: [], selected: -1, typed: '', shown: false, seq: 0, filter: 'all', shownFilter: 'all' };

function sugRect() {
  const r = $('field').getBoundingClientRect();
  return { x: r.left, y: r.bottom + 4, width: r.width };
}

function showSug() {
  // With a filter chip picked, the window stays open even when nothing matches.
  if ((!sug.items.length && sug.shownFilter === 'all') || document.activeElement !== address) { hideSug(); return; }
  sug.shown = true;
  // Moving to another row while peeking previews that one instead.
  const cur = sug.items[sug.selected];
  if (sug.peek && (!cur || cur.url !== sug.peek)) {
    sug.peek = cur && /^https?:/.test(cur.url || '') ? cur.url : '';
    window.yard.peek(sug.peek);
  }
  window.yard.showSuggestions({ items: sug.items, selected: sug.selected, query: sug.typed, rect: sugRect(), filter: sug.shownFilter });
}

function hideSug() {
  sug.peek = '';
  if (!sug.shown) return;
  sug.shown = false;
  window.yard.hideSuggestions();
}

async function updateSuggestions(allowInline) {
  const typed = address.value;
  const seq = ++sug.seq;
  sug.typed = typed;
  if (!typed.trim() && sug.filter === 'all') { sug.items = []; sug.selected = -1; hideSug(); return; }
  if (/^\?/.test(typed.trim())) sug.shownFilter = 'all';
  if (/^\?/.test(typed.trim())) {
    sug.items = [{ type: 'ai', group: 'ask', title: typed.trim().replace(/^\?\s*/, '') || 'Ask the assistant', value: typed.trim(), fill: typed }];
    sug.selected = 0;
    showSug();
    return;
  }
  const local = await window.yard.suggestLocal(typed, sug.filter);
  sug.shownFilter = local.filter || 'all';
  if (seq !== sug.seq || address.value !== typed) return;
  let items = local.items;
  if (allowInline && local.inline && local.inline.toLowerCase().startsWith(typed.toLowerCase())) {
    address.value = typed + local.inline.slice(typed.length);
    address.setSelectionRange(typed.length, address.value.length);
    // The completed site is the top match (unless that is already a page).
    if (!items.length || items[0].group !== 'top') {
      items = [{ type: 'url', group: 'top', title: local.inline, value: local.inline, fill: local.inline }, ...items.filter((x) => x.type !== 'url')];
    }
  }
  sug.items = items;
  sug.selected = items.length ? 0 : -1;
  showSug();
  if (local.noRemote) return;
  const remote = await window.yard.suggestRemote(typed);
  if (seq !== sug.seq || !remote || !remote.length) return;
  const seen = new Set(sug.items.map((x) => String(x.value).toLowerCase()));
  const extra = remote.filter((x) => !seen.has(x.value.toLowerCase())).slice(0, 4).map((x) => ({ ...x, group: 'search' }));
  // The engine's suggestions join the "Search" group, after what you typed.
  const list = sug.items.slice();
  let at = list.map((x) => x.group).lastIndexOf('search');
  if (at < 0) at = list.findIndex((x) => x.group === 'ask' || x.group === 'page' || (x.group === 'action' && list.indexOf(x) > 0));
  if (at < 0) at = list.length - 1;
  list.splice(at + 1, 0, ...extra);
  const keep = list.slice(0, 11);
  // Keep the picked row picked if it is still there.
  const was = sug.items[sug.selected];
  sug.items = keep;
  sug.selected = was ? Math.max(0, keep.indexOf(was)) : (keep.length ? 0 : -1);
  showSug();
}

function moveSelection(delta) {
  if (!sug.items.length) return;
  const n = sug.items.length;
  sug.selected = sug.selected + delta;
  if (sug.selected >= n) sug.selected = -1;
  if (sug.selected < -1) sug.selected = n - 1;
  address.value = sug.selected >= 0 ? sug.items[sug.selected].fill : sug.typed;
  showSug();
}

function openText(text) {
  hideSug();
  sug.items = [];
  window.yard.go(text);
  address.blur();
}

// A picked row: an action (switch tab, close tabs, Ask Yard ...) or an
// address/search. how: '' | 'ask' (Shift+Enter) | 'tab' (Alt+Enter).
function openPick(item, how = '') {
  const text = item ? item.value : address.value;
  if (how === 'ask' && String(text).trim()) {
    hideSug(); sug.items = []; address.blur();
    window.yard.searchAction(`ask:${(item && item.type !== 'url' && item.type !== 'tab' ? text : sug.typed || text).trim()}`);
    return;
  }
  if (how === 'tab' && item && item.alt) {
    hideSug(); sug.items = []; address.blur();
    window.yard.searchAction(item.alt);
    return;
  }
  if (how === 'tab' && (!item || !item.action)) {
    hideSug(); sug.items = []; address.blur();
    window.yard.openNewTab(text);
    return;
  }
  if (item && item.action && item.action.startsWith('recall-ai:')) {
    // Stays open: Yard's answer replaces the rows when it comes.
    if (item.busy) return;
    item.busy = true;
    item.title = 'Looking through your history…';
    item.sub = '';
    showSug();
    window.yard.searchAction(item.action);
    return;
  }
  if (item && item.action) {
    hideSug(); sug.items = []; address.blur();
    window.yard.searchAction(item.action);
    return;
  }
  openText(text);
}

let handoffAt = 0;
address.addEventListener('focus', () => { if (!sug.shown) sug.filter = 'all'; // Getting the keyboard back mid-typing must not select (and so replace) what was typed.
  if (!sug.shown && Date.now() - handoffAt > 800) address.select(); $('sec').hidden = true; $('field').classList.remove('has-sec'); });
address.addEventListener('input', (e) => {
  updateSuggestions(/^insert(Text|CompositionText|FromPaste)?$/.test(e.inputType || '') && e.inputType !== 'insertFromPaste');
});
address.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); moveSelection(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveSelection(-1); }
  else if (e.key === 'Tab' && !e.shiftKey && sug.shown) {
    // Yard Peek: a quick look at the highlighted page; Tab again closes it.
    e.preventDefault();
    const it = sug.items[sug.selected];
    if (!it || !/^https?:/.test(it.url || '')) return;
    const url = it.url;
    sug.peek = sug.peek === url ? '' : url;
    window.yard.peek(sug.peek);
  }
  else if (e.key === 'Enter') {
    const pick = sug.shown && sug.selected >= 0 ? sug.items[sug.selected] : null;
    openPick(pick, e.shiftKey ? 'ask' : e.altKey ? 'tab' : '');
  } else if (e.key === 'Escape') {
    if (sug.peek) { sug.peek = ''; window.yard.peek(''); return; }
    if (sug.shown) { hideSug(); address.value = sug.typed; } else { address.value = state.url || state.failedUrl || ''; address.blur(); }
  }
});
address.addEventListener('blur', () => {
  setTimeout(() => {
    if (document.activeElement === address) return;
    hideSug();
    address.value = state.url || state.failedUrl || '';
    render();
  }, 180);
});
// Yard's AI looked through the history for what was described.
window.yard.onRecallAi((m) => {
  const words = sug.typed.trim().replace(/^\/history\s*/i, '');
  if (!m || m.query !== words) return;
  const rest = sug.items.filter((x) => x.group !== 'recall');
  const before = sug.items.filter((x) => x.group === 'recall' && !x.action);
  // Yard's picks first, then what was already found that it didn't pick.
  const extra = before.filter((x) => !m.items.some((y) => y.url === x.url));
  const note = {
    type: 'ask', group: 'recall', value: sug.typed, fill: sug.typed,
    title: m.failed ? 'Yard couldn’t reach your AI just now' : (before.length ? 'Yard didn’t find anything else' : 'Yard didn’t find it in your history'),
    sub: m.failed ? 'Check your AI key in Settings' : 'Try other words, or search the web',
  };
  const rows = m.items.length ? [...m.items, ...extra] : [...before, note];
  const at = sug.items.findIndex((x) => x.group === 'recall');
  sug.items = at < 0 ? [...rows, ...rest] : [...rest.slice(0, at), ...rows, ...rest.slice(at)];
  sug.selected = Math.max(0, sug.items.indexOf(rows[0]));
  showSug();
});

// A filter chip picked in the Yard Search window.
window.yard.onSuggestFilter((id) => {
  sug.filter = id;
  if (/^\/(ask|tabs|history|bookmarks)\b\s*/i.test(address.value)) address.value = address.value.replace(/^\/\w+\s*/, '');
  address.focus();
  updateSuggestions(false);
});

window.yard.onSuggestPicked((i) => {
  const item = sug.items[i];
  if (item) openPick(item);
});
window.addEventListener('resize', () => { if (sug.shown) showSug(); });

// ---- Translate
const trBtn = $('translate');
function renderTranslate() {
  const t = state.translate;
  trBtn.hidden = !t;
  document.body.classList.toggle('translating', !!t);
  if (!t) return;
  const label = trBtn.querySelector('span');
  trBtn.className = t.state;
  if (t.state === 'offer') { label.textContent = 'Translate'; trBtn.title = `This page is in ${t.name || 'another language'}. Translate it to English with your AI.`; }
  else if (t.state === 'working') { label.textContent = t.total ? `Translating ${Math.round((100 * t.done) / t.total)}%` : 'Translating…'; trBtn.title = 'Translating this page'; }
  else if (t.state === 'done') { label.textContent = 'Show original'; trBtn.title = t.msg || `Translated from ${t.name || 'another language'}`; }
  else { label.textContent = 'Translate'; trBtn.title = t.msg; }
}
trBtn.addEventListener('click', () => {
  const t = state.translate;
  if (!t) return;
  if (t.state === 'done') window.yard.showOriginal();
  else if (t.state === 'error' && /Settings/.test(t.msg || '')) window.yard.openPage('settings');
  else if (t.state !== 'working') window.yard.translate();
});

// ---- Find on page
const findQ = $('find-q');
function renderFind() {
  const f = state.find;
  document.body.classList.toggle('finding', !!f);
  if (!f) return;
  if (document.activeElement !== findQ && findQ.value !== f.text) findQ.value = f.text;
  const has = !!f.text;
  $('find-count').textContent = has ? (f.total ? `${f.active} of ${f.total}` : 'No matches') : '';
  findQ.classList.toggle('none', has && f.total === 0);
}
findQ.addEventListener('input', () => window.yard.find(findQ.value, ''));
findQ.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); window.yard.find(findQ.value, e.shiftKey ? 'back' : 'next'); }
  if (e.key === 'Escape') { e.preventDefault(); window.yard.closeFind(); }
});
$('find-next').addEventListener('click', () => window.yard.find(findQ.value, 'next'));
$('find-prev').addEventListener('click', () => window.yard.find(findQ.value, 'back'));
$('find-close').addEventListener('click', () => window.yard.closeFind());
window.yard.onFindFocus(() => { findQ.focus(); findQ.select(); });

window.yard.onState((s) => { state = s; render(); });
window.yard.onFocusAddress(focusAddress);
window.yard.getState().then((s) => { if (s) { state = s; render(); } });

// ---- Extension buttons
if (window.yardExtensions) {
  const box = $('ext-actions');
  let extState = { actions: [], activeTabId: -1 };
  const drawExtensions = () => {
    const tabId = extState.activeTabId;
    const ids = new Set();
    for (const a of extState.actions) {
      ids.add(a.id);
      const info = { ...a, ...((a.tabs && a.tabs[tabId]) || {}) };
      let b = box.querySelector(`[data-id="${CSS.escape(a.id)}"]`);
      if (!b) {
        b = document.createElement('button');
        b.dataset.id = a.id;
        const press = (menu) => (e) => {
          e.preventDefault();
          const r = b.getBoundingClientRect();
          window.yardExtensions.press(a.id, extState.activeTabId, { x: r.left, y: r.top, width: r.width, height: r.height }, menu);
        };
        b.addEventListener('click', press(false));
        b.addEventListener('contextmenu', press(true));
        box.appendChild(b);
      }
      const name = typeof info.title === 'string' && info.title ? info.title : a.id;
      b.title = name;
      b.setAttribute('aria-label', name);
      const src = `crx://extension-icon/${a.id}/32/2?tabId=${tabId}&partition=_self${info.iconModified ? `&t=${info.iconModified}` : ''}`;
      if (b.dataset.src !== src) {
        b.dataset.src = src;
        const img = new Image();
        img.alt = '';
        img.onload = () => b.replaceChildren(img, ...b.querySelectorAll('.badge'));
        img.onerror = () => {
          const l = document.createElement('span');
          l.className = 'letter';
          l.textContent = name.charAt(0);
          b.replaceChildren(l, ...b.querySelectorAll('.badge'));
        };
        img.src = src;
      }
      let badge = b.querySelector('.badge');
      if (info.text) {
        if (!badge) { badge = document.createElement('span'); badge.className = 'badge'; b.appendChild(badge); }
        badge.textContent = String(info.text).slice(0, 4);
        badge.style.background = info.color || '#666';
      } else if (badge) badge.remove();
    }
    for (const b of [...box.children]) if (!ids.has(b.dataset.id)) b.remove();
  };
  window.yardExtensions.watch((s) => { if (s && Array.isArray(s.actions)) { extState = s; drawExtensions(); } });
}

// ---- The page card's outline and shadow, drawn on the frame behind it.
window.yard.onStage((s) => {
  const put = (el, r) => {
    el.classList.toggle('on', !!r);
    if (r) Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  };
  put($('stage'), s && s.page);
  put($('stage-panel'), s && s.panel);
  // Side by Side: two cards, the active one outlined, and the divider between them.
  const sp = s && s.split;
  put($('stage-a'), sp && sp.a);
  put($('stage-b'), sp && sp.b);
  put($('split-bar'), sp && sp.divider);
  $('split-bar').classList.toggle('rows', !!sp && !!sp.vertical);
  $('stage-a').classList.toggle('active', !!sp && sp.active === 'a');
  $('stage-b').classList.toggle('active', !!sp && sp.active === 'b');
});
$('split-bar').addEventListener('mousedown', (e) => { if (e.button === 0) { e.preventDefault(); window.yard.splitDragStart(); } });
$('split-bar').addEventListener('dblclick', () => window.yard.splitEqual());
$('split-bar').addEventListener('contextmenu', (e) => { e.preventDefault(); window.yard.splitMenu(e.clientX, e.clientY); });
