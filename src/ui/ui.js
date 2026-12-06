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
    el.className = 'tab' + (tab.id === state.activeId ? ' active' : '') + (tab.loading ? ' loading' : '');
    el.title = tab.title;

    const icon = tab.internal ? 'yard-icon.png' : tab.favicon;
    if (icon && (tab.internal || isImageUrl(icon)) && !failedIcons.has(icon) && !tab.loading) {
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
        window.yard.activateTab(tab.id);
      }
    });
    tablist.appendChild(el);
  }
}

function renderBookmarks() {
  bookmarksBar.textContent = '';
  if (!state.bookmarks.length) {
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = 'Press the star or Ctrl+D to bookmark a page.';
    bookmarksBar.appendChild(hint);
    return;
  }
  state.bookmarks.forEach((bm, index) => {
    if (!/^https?:\/\//i.test(bm.url)) return;
    const btn = document.createElement('button');
    btn.className = 'bm';
    btn.textContent = bm.title || bm.url;
    btn.title = `${bm.title || ''}\n${bm.url}`.trim();
    btn.dataset.index = String(index);
    btn.addEventListener('click', () => window.yard.go(bm.url));
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      window.yard.bookmarkMenu(index, e.clientX, e.clientY);
    });
    bookmarksBar.appendChild(btn);
  });
  const more = document.createElement('button');
  more.className = 'more';
  more.textContent = '»';
  more.title = 'More bookmarks';
  bookmarksBar.appendChild(more);
  fitBookmarks();
}

// Bookmarks that don't fit go into the » menu at the end of the bar.
function fitBookmarks() {
  const more = bookmarksBar.querySelector('.more');
  if (!more) return;
  const buttons = Array.from(bookmarksBar.querySelectorAll('.bm'));
  buttons.forEach((b) => { b.hidden = false; });
  more.hidden = true;
  const limit = bookmarksBar.clientWidth - 40;
  const first = buttons.findIndex((b) => b.offsetLeft + b.offsetWidth > limit);
  if (first < 0) return;
  buttons.slice(first).forEach((b) => { b.hidden = true; });
  more.hidden = false;
  more.onclick = () => {
    const r = more.getBoundingClientRect();
    window.yard.moreBookmarks(Number(buttons[first].dataset.index), r.left, r.bottom + 2);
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

  $('back').disabled = !state.canGoBack;
  $('forward').disabled = !state.canGoForward;
  const star = $('star');
  star.classList.toggle('on', !!state.bookmarked);
  star.disabled = !state.url;
  $('zoom').hidden = !state.url;
  $('zoom-pct').textContent = `${state.zoom || 100}%`;
  $('zoom').classList.toggle('changed', (state.zoom || 100) !== 100);
  if (document.activeElement !== address) address.value = state.url || '';

  for (const btn of document.querySelectorAll('#sidebar [data-page]')) {
    btn.classList.toggle('active', btn.dataset.page === 'assistant' ? !!state.assistantOpen : btn.dataset.page === state.page);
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
    text.append(b, ` wants to use your ${perm.text}.`);
    select.hidden = true;
    $('site-allow').textContent = 'Allow';
    $('site-block').textContent = 'Block';
    $('site-dismiss').hidden = false;
  }
}

function focusAddress() {
  address.focus();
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
  btn.addEventListener('click', () => (btn.dataset.page === 'assistant'
    ? window.yard.toggleAssistant()
    : window.yard.openPage(btn.dataset.page)));
}

address.addEventListener('focus', () => address.select());
address.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    window.yard.go(address.value);
    address.blur();
  } else if (e.key === 'Escape') {
    address.value = state.url || '';
    address.blur();
  }
});
address.addEventListener('blur', () => { address.value = state.url || ''; });

window.yard.onState((s) => { state = s; render(); });
window.yard.onFocusAddress(focusAddress);
window.yard.getState().then((s) => { if (s) { state = s; render(); } });
