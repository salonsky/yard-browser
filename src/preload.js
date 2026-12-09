'use strict';

const { contextBridge, ipcRenderer } = require('electron');


// This preload is attached to every tab, but the API is only exposed on
// Yard's own pages (file:// pages inside the app: the toolbar, new tab,
// history, settings ...). Websites never see it, and the main process
// re-checks the sender of every call.
if (location.protocol === 'file:') {
  const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

  contextBridge.exposeInMainWorld('yard', {
    platform: process.platform,

    getState: () => call('state:get'),
    onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
    onFocusAddress: (cb) => ipcRenderer.on('focus-address', (_e, text) => cb(text)),
    typeInAddress: (text) => call('address:type', text),

    newTab: () => call('tab:new'),
    zoom: (dir) => call('zoom:step', dir),
    closeTab: (id) => call('tab:close', id),
    activateTab: (id) => call('tab:activate', id),
    openPage: (name) => call('page:open', name),

    go: (text) => call('nav:go', text),
    back: () => call('nav:back'),
    forward: () => call('nav:forward'),
    reload: () => call('nav:reload'),
    openMenu: (x, y) => call('menu:open', x, y),

    toggleBookmark: () => call('bookmark:toggle'),
    folderMenu: (spec, x, y) => call('bookmarks:menu', spec, x, y),
    bookmarkMenu: (index, x, y) => call('bookmark:context', index, x, y),
    clearBrowsingData: () => call('data:clear'),
    removeBookmark: (url) => call('bookmark:remove', url),
    getBookmarks: () => call('bookmarks:get'),

    getHistory: () => call('history:get'),
    clearHistory: () => call('history:clear'),

    getDownloads: () => call('downloads:get'),
    openDownload: (id) => call('download:open', id),
    showDownload: (id) => call('download:show', id),
    removeDownload: (id) => call('download:remove', id),
    clearDownloads: () => call('downloads:clear'),

    getSettings: () => call('settings:get'),
    setSetting: (key, value) => call('settings:set', key, value),
    onSettings: (cb) => ipcRenderer.on('settings', (_e, s) => cb(s)),

    getPasswords: () => call('passwords:list'),
    revealPassword: (id) => call('passwords:reveal', id),
    copyPassword: (id) => call('passwords:copy', id),
    removePassword: (id) => call('passwords:remove', id),
    removeNever: (origin) => call('passwords:never-remove', origin),
    passwordPrompt: (choice) => call('passwords:prompt', choice),
    answerPermission: (choice) => call('permission:answer', choice),
    answerShare: (sourceId) => call('share:answer', sourceId),
    getSitePermissions: () => call('permissions:list'),
    resetSitePermissions: (origin) => call('permissions:reset', origin),

    continueInsecure: (url) => call('insecure:continue', url),
    continueDanger: (url) => call('danger:continue', url),
    find: (text, direction) => call('find:query', text, direction),
    openFind: () => call('find:open'),
    closeFind: () => call('find:close'),
    onFindFocus: (cb) => ipcRenderer.on('find-focus', () => cb()),
    reopenTab: () => call('tab:reopen'),
    newPrivateTab: () => call('tab:private'),
    print: () => call('print'),
    exportData: (what) => call('data:export', what),
    suggestLocal: (text) => call('suggest:local', text),
    suggestRemote: (text) => call('suggest:remote', text),
    showSuggestions: (payload) => call('suggest:show', payload),
    hideSuggestions: () => call('suggest:hide'),
    pickSuggestion: (index) => call('suggest:pick', index),
    onSuggestItems: (cb) => ipcRenderer.on('suggest:items', (_e, m) => cb(m)),
    onSuggestPicked: (cb) => ipcRenderer.on('suggest:picked', (_e, i) => cb(i)),
    getAiSettings: () => call('ai:settings'),
    getAiStatus: () => call('ai:status'),
    setAi: (key, value) => call('ai:set', key, value),
    saveAiKey: (provider, key) => call('ai:key', provider, key),
    removeAiKey: (provider) => call('ai:key-remove', provider),
    getAiModels: () => call('ai:models'),
    getAiPage: () => call('ai:page'),
    askAi: (id, messages, usePage) => call('ai:ask', id, messages, usePage),
    stopAi: (id) => call('ai:stop', id),
    onAiEvent: (cb) => ipcRenderer.on('ai:event', (_e, m) => cb(m)),
    onAiStatus: (cb) => ipcRenderer.on('ai:status', (_e, m) => cb(m)),
    toggleAssistant: () => call('assistant:toggle'),
    toggleBerean: () => call('berean:toggle'),
    closeSearch: () => call('search:close'),
    searchFull: () => call('search:full'),
    searchAgain: (q) => call('search:query', q),
    onSearchOpen: (cb) => ipcRenderer.on('search:open', (_e, m) => cb(m)),
    onSearchReady: (cb) => ipcRenderer.on('search:ready', () => cb()),
    onSearchTyping: (cb) => ipcRenderer.on('search:typing', (_e, m) => cb(m)),
    onSearchSnapshot: (cb) => ipcRenderer.on('search:snapshot', (_e, s) => cb(s)),
    onSearchClosed: (cb) => ipcRenderer.on('search:closed', () => cb()),
    onSearchGeometry: (cb) => ipcRenderer.on('search:geometry', (_e, g) => cb(g)),
    openAssistant: (question) => call('assistant:open', question),
    onAssistantAsk: (cb) => ipcRenderer.on('assistant:ask', (_e, q) => cb(q)),

    getImportSources: () => call('import:sources'),
    importBrowser: (browser, profile, what) => call('import:browser', browser, profile, what),
    importPasswordsFile: () => call('import:passwords-file'),
    trashImportedFile: () => call('import:trash-file'),
  });
} else if (location.protocol === 'https:' || location.protocol === 'http:') {
  // Websites get nothing exposed. This runs in Yard's isolated world and
  // only reads and fills login forms; the main process decides what is
  // saved and which site may receive which password.
  setupLoginHelper(ipcRenderer);
}

// ------------------------------------------------------------ login helper
// Runs on websites only, in Yard's isolated world (page scripts cannot see
// or call it). It reports logins to the main process and fills saved ones.
function setupLoginHelper(ipc) {
  if (window.top !== window) return; // main frame only

  const USERNAME_HINT = /user|email|e-mail|login|identifier|account|phone/i;

  const visible = (el) => {
    if (!el || !el.isConnected || el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };

  const isPassword = (el) => el instanceof HTMLInputElement && el.type === 'password';

  const isUsernameField = (el) => {
    if (!(el instanceof HTMLInputElement)) return false;
    const type = (el.type || 'text').toLowerCase();
    if (!['text', 'email', 'tel', ''].includes(type)) return false;
    const ac = (el.autocomplete || '').toLowerCase();
    if (ac.includes('username') || ac.includes('email')) return true;
    if (type === 'email') return true;
    return USERNAME_HINT.test(`${el.name} ${el.id} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`);
  };

  const scopeOf = (el) => (el && el.form) || document;

  const inputs = (scope) => Array.from(scope.querySelectorAll('input'));

  // The username for a password field: the closest username-like field
  // before it in the same form, else any text field before it.
  function usernameFor(pw, includeHidden) {
    const all = inputs(scopeOf(pw));
    const idx = all.indexOf(pw);
    const before = (idx >= 0 ? all.slice(0, idx) : all).reverse();
    const ok = (el) => (includeHidden || visible(el));
    return before.find((el) => isUsernameField(el) && ok(el))
      || before.find((el) => el instanceof HTMLInputElement
        && ['text', 'email', 'tel'].includes(el.type) && ok(el))
      || null;
  }

  function capture(target) {
    const scope = scopeOf(target);
    const pws = inputs(scope).filter((el) => isPassword(el) && el.value);
    if (pws.length) {
      // Sign-up and change-password forms: prefer a "new-password" field.
      const pw = pws.find((el) => /new-password/i.test(el.autocomplete)) || pws[pws.length > 2 ? 1 : 0];
      const user = usernameFor(pw, true);
      ipc.send('pw:candidate', { username: user ? user.value.trim() : '', password: pw.value });
      watchGone(pw);
      return;
    }
    // A username-only step, like the first page of Google sign-in.
    const field = (target instanceof HTMLInputElement && isUsernameField(target) && target)
      || inputs(scope).find((el) => isUsernameField(el) && visible(el) && el.value);
    if (field && field.value.trim() && !inputs(scope).some(isPassword)) {
      ipc.send('pw:candidate', { username: field.value.trim(), password: '' });
    }
  }

  // Single-page sites often log in without changing the address. If the
  // password box disappears shortly after, treat that as a finished login.
  let goneTimer = null;
  function watchGone(pw) {
    clearInterval(goneTimer);
    let checks = 0;
    goneTimer = setInterval(() => {
      checks += 1;
      if (!pw.isConnected || !visible(pw)) {
        clearInterval(goneTimer);
        ipc.send('pw:gone');
      } else if (checks >= 8) clearInterval(goneTimer);
    }, 700);
  }

  document.addEventListener('submit', (e) => capture(e.target), true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) capture(e.target);
  }, true);
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const btn = t && t.closest('button, input[type="submit"], input[type="button"], [role="button"]');
    if (btn) capture(btn);
  }, true);

  // ---- filling
  // Values are set through the input's own setter and followed by input
  // and change events, so React and similar frameworks notice them.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  function setValue(el, value) {
    if (el.value === value) return;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  let saved = null; // [{username, password}] once fetched
  let asking = null;
  const handled = new WeakSet();

  async function credentials() {
    if (saved) return saved;
    if (!asking) asking = ipc.invoke('pw:query').then((list) => { saved = Array.isArray(list) ? list : []; return saved; });
    return asking;
  }

  async function fillPage() {
    const pws = inputs(document).filter((el) => isPassword(el) && visible(el) && !handled.has(el)
      && !/new-password/i.test(el.autocomplete));
    const userOnly = pws.length ? [] : inputs(document).filter((el) => isUsernameField(el)
      && visible(el) && !handled.has(el) && !el.value);
    if (!pws.length && !userOnly.length) return;
    const list = await credentials();
    if (!list.length) return;
    const best = list[0];

    for (const pw of pws) {
      handled.add(pw);
      const user = usernameFor(pw, false);
      if (user) {
        handled.add(user);
        if (!user.value) setValue(user, best.username);
        // Typing or picking another saved username fills its password.
        user.addEventListener('change', () => {
          const match = list.find((c) => c.username === user.value.trim());
          if (match) setValue(pw, match.password);
        });
      }
      const typed = user && user.value.trim();
      const match = (typed && list.find((c) => c.username === typed)) || (!user || !typed ? best : null);
      if (match && !pw.value) setValue(pw, match.password);
    }
    for (const field of userOnly.slice(0, 1)) {
      handled.add(field);
      setValue(field, best.username);
    }
  }

  let pending = null;
  const schedule = () => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; fillPage().catch(() => {}); }, 250);
  };
  const start = () => {
    schedule();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}
