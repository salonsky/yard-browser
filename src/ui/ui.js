'use strict';

const $ = (id) => document.getElementById(id);
const address = $('address');
const tablist = $('tablist');
const bookmarksBar = $('bookmarks');

let state = { tabs: [], activeId: null, url: '', bookmarks: [] };

function isImageUrl(url) {
  return /^(https?:|data:image\/)/i.test(url || '');
}

function renderTabs() {
  tablist.textContent = '';
  for (const tab of state.tabs) {
    const el = document.createElement('div');
    el.className = 'tab' + (tab.id === state.activeId ? ' active' : '') + (tab.loading ? ' loading' : '');
    el.title = tab.title;

    if (tab.favicon && isImageUrl(tab.favicon) && !tab.loading) {
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.alt = '';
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
    hint.textContent = 'Press the star or Ctrl+D to bookmark a page. Right-click a bookmark to remove it.';
    bookmarksBar.appendChild(hint);
    return;
  }
  for (const bm of state.bookmarks) {
    const btn = document.createElement('button');
    btn.textContent = bm.title || bm.url;
    btn.title = bm.url;
    btn.addEventListener('click', () => window.yard.go(bm.url));
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      window.yard.removeBookmark(bm.url);
    });
    bookmarksBar.appendChild(btn);
  }
}

function render() {
  renderTabs();
  renderBookmarks();
  $('back').disabled = !state.canGoBack;
  $('forward').disabled = !state.canGoForward;
  const star = $('star');
  star.innerHTML = state.bookmarked ? '&#9733;' : '&#9734;';
  star.classList.toggle('on', !!state.bookmarked);
  star.disabled = !state.url;
  if (document.activeElement !== address) address.value = state.url || '';
}

function focusAddress() {
  address.focus();
  address.select();
}

$('newtab').addEventListener('click', () => window.yard.newTab());
$('back').addEventListener('click', () => window.yard.back());
$('forward').addEventListener('click', () => window.yard.forward());
$('reload').addEventListener('click', () => window.yard.reload());
$('star').addEventListener('click', () => window.yard.toggleBookmark());
$('history').addEventListener('click', () => window.yard.openHistory());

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
