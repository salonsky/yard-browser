'use strict';

const { contextBridge, ipcRenderer, webFrame } = require('electron');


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
    onStage: (cb) => ipcRenderer.on('stage', (_e, s) => cb(s)),
    typeInAddress: (text) => call('address:type', text),

    newTab: () => call('tab:new'),
    zoom: (dir) => call('zoom:step', dir),
    closeTab: (id) => call('tab:close', id),
    activateTab: (id) => call('tab:activate', id),
    openPage: (name) => call('page:open', name),

    go: (text) => call('nav:go', text),
    openNewTab: (text) => call('nav:go-new-tab', text),
    back: () => call('nav:back'),
    forward: () => call('nav:forward'),
    reload: () => call('nav:reload'),
    openMenu: (x, y) => call('menu:open', x, y),

    toggleBookmark: () => call('bookmark:toggle'),
    copyLink: () => call('page:copyLink'),
    shotOpen: (mode) => call('shot:open', mode),
    shotGet: () => call('shot:get'),
    shotRetake: (mode) => call('shot:retake', mode),
    shotCopy: (bytes) => call('shot:copy', bytes),
    shotDone: (bytes, copied) => call('shot:done', bytes, copied),
    shotToastCopied: (ok) => call('shottoast:copied', ok),
    shotToastEdit: () => call('shottoast:edit'),
    shotToastHide: () => call('shottoast:hide'),
    shotToastHold: (on) => call('shottoast:hold', on),
    onShotToast: (fn) => ipcRenderer.on('shottoast:show', (_e, d) => fn(d)),
    shotShow: (file) => call('shot:show', file),
    shotClose: () => call('shot:close'),
    onShotNew: (fn) => ipcRenderer.on('shot:new', () => fn()),
    splitDragStart: () => call('split:dragStart'),
    splitDrag: (x, y) => call('split:drag', x, y),
    splitMenu: (x, y) => call('split:menu', x, y),
    splitToggle: () => call('split:toggle'),
    splitTabDrag: (tabId, otherId) => call('split:tabDrag', tabId, otherId),
    splitDrop: (side) => call('split:drop', side),
    splitTipDone: () => call('split:tipDone'),
    splitTipWanted: () => call('split:tipWanted'),
    splitDragEnd: () => call('split:dragEnd'),
    splitEqual: () => call('split:equal'),
    tabMenu: (id, x, y) => call('tab:menu', id, x, y),
    onLinkCopied: (fn) => ipcRenderer.on('link:copied', () => fn()),
    thinkToggle: () => call('think:toggle'),
    thinkSearch: (kind) => call('think:search', kind),
    onThinkPage: (fn) => ipcRenderer.on('think:page', (_e, p) => fn(p)),
    folderMenu: (spec, x, y) => call('bookmarks:menu', spec, x, y),
    bookmarkMenu: (index, x, y) => call('bookmark:context', index, x, y),
    clearBrowsingData: () => call('data:clear'),
    removeBookmark: (url) => call('bookmark:remove', url),
    getBookmarks: () => call('bookmarks:get'),
    getFeatures: () => call('features:get'),
    getShortcuts: () => call('shortcuts:get'),
    saveShortcut: (s) => call('shortcuts:save', s),
    deleteShortcut: (id) => call('shortcuts:delete', id),
    helpMakeShortcut: (idea) => call('shortcuts:help', idea),
    tryShortcut: (id, text) => call('shortcuts:try', id, text),
    getFavicons: () => call('favicons:get'),
    onFaviconsChanged: (cb) => ipcRenderer.on('favicons-changed', () => cb()),

    getHistory: () => call('history:get'),
    clearHistory: () => call('history:clear'),

    getDownloads: () => call('downloads:get'),
    openDownload: (id) => call('download:open', id),
    showDownload: (id) => call('download:show', id),
    deleteDownload: (id) => call('download:delete', id),
    removeDownload: (id) => call('download:remove', id),
    clearDownloads: () => call('downloads:clear'),
    controlDownload: (id, what) => call('download:control', id, what),
    answerLogin: (user, pass) => call('auth:answer', user, pass),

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
    getNews: (force) => call('news:get', force === true),
    getNewsPictures: () => call('news:pictures'),
    getSavedNews: () => call('news:saved'),
    getWorkMode: () => call('work:get'),
    getSchool: () => call('school:get'),
    unlockSchool: (pin) => call('school:unlock', pin),
    lockSchool: () => call('school:lock'),
    getPrivateLock: () => call('privatelock:get'),
    setPrivateLock: (pin) => call('privatelock:set', pin),
    removePrivateLock: (pin) => call('privatelock:off', pin),
    unlockPrivate: (pin) => call('privatelock:unlock', pin),
    leavePrivate: () => call('privatelock:leave'),
    startWorkMode: (pin, sites) => call('work:start', pin, sites),
    stopWorkMode: (pin) => call('work:stop', pin),
    translate: () => call('translate:run'),
    showOriginal: () => call('translate:original'),
    exportData: (what) => call('data:export', what),
    suggestLocal: (text, filter) => call('suggest:local', text, filter),
    onSuggestFilter: (cb) => ipcRenderer.on('suggest:filter', (_e, id) => cb(id)),
    onRecallAi: (cb) => ipcRenderer.on('suggest:recall-ai', (_e, m) => cb(m)),
    searchFilter: (id) => call('search:filter', id),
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
    toggleSide: (id) => call('side:toggle', id),
    closeSearch: () => call('search:close'),
    searchFull: () => call('search:full'),
    searchAgain: (q) => call('search:query', q),
    onSearchOpen: (cb) => ipcRenderer.on('search:open', (_e, m) => cb(m)),
    onSearchReady: (cb) => ipcRenderer.on('search:ready', () => cb()),
    onSearchTyping: (cb) => ipcRenderer.on('search:typing', (_e, m) => cb(m)),
    onSearchSnapshot: (cb) => ipcRenderer.on('search:snapshot', (_e, s) => cb(s)),
    onSearchClosed: (cb) => ipcRenderer.on('search:closed', () => cb()),
    onSearchCard: (cb) => ipcRenderer.on('search:card', (_e, c) => cb(c)),
    onAnswerEvent: (cb) => ipcRenderer.on('answer:event', (_e, m) => cb(m)),
    setAnswerHeight: (h) => call('search:answer-height', h),
    askAnswer: () => call('search:ask'),
    followUp: (question, answer, followUp) => call('search:follow-up', question, answer, followUp),
    exploreQuestion: (q) => call('search:explore', q),
    peek: (url) => call('search:peek', url),
    peekSummary: () => call('search:peek-summary'),
    peekOpen: (newTab) => call('search:peek-open', !!newTab),
    onPeek: (cb) => ipcRenderer.on('search:peek', (_e, m) => cb(m)),
    onPeekSummary: (cb) => ipcRenderer.on('search:peek-summary', (_e, m) => cb(m)),
    setLocalSearch: (on) => call('search:local', on),
    openResult: (url, background) => call('search:open-result', url, background),
    cardAction: (what) => call('search:card-action', what),
    onSearchGeometry: (cb) => ipcRenderer.on('search:geometry', (_e, g) => cb(g)),
    openAssistant: (question) => call('assistant:open', question),
    searchAction: (action) => call('search:action', action),
    onAssistantAsk: (cb) => ipcRenderer.on('assistant:ask', (_e, q) => cb(q)),

    getImportSources: () => call('import:sources'),
    importBrowser: (browser, profile, what) => call('import:browser', browser, profile, what),
    importPasswordsFile: () => call('import:passwords-file'),
    getAddresses: () => call('addresses:get'),
    saveAddress: (a) => call('addresses:save', a),
    removeAddress: (id) => call('addresses:remove', id),
    pickAddress: (id) => call('addresses:pick', id),
    onAddressList: (cb) => ipcRenderer.on('addresses:list', (_e, m) => cb(m)),
    trashImportedFile: () => call('import:trash-file'),
    getExtensions: () => call('ext:list'),
    removeExtension: (id) => call('ext:remove', id),
    extensionOptions: (id) => call('ext:options', id),
    openExtensionStore: () => call('ext:store'),
  });

  // Extension buttons on the toolbar (the toolbar page only).
  if (/\/ui\/index\.html$/.test(location.pathname)) {
    const crx = (name, ...args) => ipcRenderer.invoke('crx-msg-remote', '_self', name, ...args);
    contextBridge.exposeInMainWorld('yardExtensions', {
      watch: (cb) => {
        const refresh = () => crx('browserAction.getState').then((s) => cb(s)).catch(() => {});
        ipcRenderer.on('browserAction.update', refresh);
        crx('browserAction.addObserver').catch(() => {});
        refresh();
        return refresh;
      },
      // rect: the button's place on the toolbar, in page pixels.
      press: (extensionId, tabId, rect, menu) => {
        const z = webFrame.getZoomFactor();
        return crx('browserAction.activate', {
          eventType: menu ? 'contextmenu' : 'click',
          extensionId: String(extensionId),
          tabId: Number(tabId),
          anchorRect: { x: rect.x * z, y: rect.y * z, width: rect.width * z, height: rect.height * z },
        }).catch(() => {});
      },
    });
  }
} else if (location.protocol === 'https:' || location.protocol === 'http:') {
  // Websites get nothing exposed. This runs in Yard's isolated world and
  // only reads and fills login forms; the main process decides what is
  // saved and which site may receive which password.
  setupLoginHelper(ipcRenderer);
  setupAddressHelper(ipcRenderer);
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

// ---------------------------------------------------------- address helper
// Also websites only, isolated world. When a field of an address form gets
// focus, Yard is told where it is so it can show the saved addresses in its
// own popup (outside the page). The page receives an address only after the
// person picks one.
function setupAddressHelper(ipc) {
  if (window.top !== window) return;

  const RULES = [
    ['email', /e-?mail/i],
    ['phone', /phone|mobile|cell|\btel\b|telephone/i],
    ['zip', /zip|postal|post.?code|postcode/i],
    ['country', /country/i],
    ['state', /state|province|region|parish|county/i],
    ['city', /city|town|locality|suburb/i],
    ['line2', /address.?(line)?.?2|addr2|apartment|\bapt\b|suite|unit|building/i],
    ['line1', /address.?(line)?.?1|addr1|street|address/i],
    ['organization', /company|organi[sz]ation|business/i],
    ['first', /first.?name|fname|given.?name|forename/i],
    ['last', /last.?name|lname|surname|family.?name/i],
    ['name', /full.?name|your.?name|^name$|\bname\b/i],
  ];
  const AC = {
    name: 'name', 'given-name': 'first', 'family-name': 'last', email: 'email', tel: 'phone',
    'tel-national': 'phone', organization: 'organization', 'street-address': 'line1',
    'address-line1': 'line1', 'address-line2': 'line2', 'address-level2': 'city',
    'address-level1': 'state', 'postal-code': 'zip', country: 'country', 'country-name': 'country',
  };
  const SKIP = /search|coupon|promo|captcha|otp|code|card|cvv|cvc|password|user.?name|login|quantity|qty/i;

  const labelText = (el) => {
    const parts = [el.name, el.id, el.getAttribute('aria-label') || '', el.placeholder || ''];
    if (el.labels) for (const l of el.labels) parts.push(l.textContent || '');
    return parts.join(' ').replace(/\s+/g, ' ').slice(0, 300);
  };

  function kindOf(el) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return null;
    if (el.disabled || el.readOnly) return null;
    if (el instanceof HTMLInputElement && !['text', 'email', 'tel', 'search', ''].includes((el.type || 'text').toLowerCase())) return null;
    const tokens = String(el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
    for (const t of tokens) if (AC[t]) return AC[t];
    if (tokens.includes('off') && !(el instanceof HTMLSelectElement)) {
      // Many sites switch autocomplete off on address forms; still look at the label.
    }
    if (el instanceof HTMLInputElement && el.type === 'email') return 'email';
    if (el instanceof HTMLInputElement && el.type === 'tel') return 'phone';
    const text = labelText(el);
    if (!text || SKIP.test(text)) return null;
    for (const [kind, re] of RULES) if (re.test(text)) return kind;
    return null;
  }

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };

  // The address fields around an element: its form, or the whole page.
  function fieldsNear(el) {
    const scope = el.form || document;
    const out = [];
    for (const f of scope.querySelectorAll('input, select, textarea')) {
      const kind = kindOf(f);
      if (kind && visible(f)) out.push({ el: f, kind });
    }
    return out;
  }

  // Only real address forms: at least three different kinds of field, one
  // of them a street, city or postal code (so a login or newsletter box with
  // just an email never shows the popup).
  function isAddressForm(fields) {
    const kinds = new Set(fields.map((f) => f.kind));
    return kinds.size >= 3 && ['line1', 'city', 'zip'].some((k) => kinds.has(k));
  }

  let current = null;
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    const kind = kindOf(el);
    if (!kind) { if (current) { current = null; ipc.send('addr:blur'); } return; }
    const fields = fieldsNear(el);
    if (!isAddressForm(fields)) return;
    if (el.value && !(el instanceof HTMLSelectElement)) return; // already filled in
    current = el;
    const r = el.getBoundingClientRect();
    ipc.send('addr:focus', { x: r.left, y: r.top, w: r.width, h: r.height, kind });
  }, true);
  document.addEventListener('focusout', (e) => {
    if (e.target !== current) return;
    // If only the window lost focus (for example to Yard's popup), the field
    // is still the page's active element: keep the popup.
    setTimeout(() => {
      if (document.activeElement === current) return;
      current = null;
      ipc.send('addr:blur');
    }, 0);
  }, true);
  document.addEventListener('input', (e) => { if (e.target === current && e.isTrusted) ipc.send('addr:blur'); }, true);
  window.addEventListener('scroll', () => { if (current) ipc.send('addr:blur'); }, true);
  document.addEventListener('keydown', (e) => { if (current && e.key === 'Escape') ipc.send('addr:blur'); }, true);

  const inSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const taSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  function put(el, value) {
    if (!value) return;
    if (el instanceof HTMLSelectElement) {
      const v = String(value).toLowerCase();
      const opt = [...el.options].find((o) => o.value.toLowerCase() === v || o.text.trim().toLowerCase() === v)
        || [...el.options].find((o) => v.length > 3 && o.text.toLowerCase().includes(v));
      if (!opt) return;
      el.value = opt.value;
    } else if (el instanceof HTMLTextAreaElement) taSetter.call(el, value);
    else inSetter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  ipc.on('addr:fill', (_e, a) => {
    const el = current || document.activeElement;
    if (!el || !a) return;
    const [first, ...rest] = String(a.name || '').split(' ');
    const values = { ...a, first, last: rest.join(' ') };
    const fields = fieldsNear(el);
    const used = new Set();
    for (const { el: f, kind } of fields) {
      if (used.has(kind) && kind !== 'line2') continue;
      used.add(kind);
      if (f.value && f !== el && !(f instanceof HTMLSelectElement)) continue; // never overwrite what was typed
      let v = values[kind];
      // A single "address" box with no second line gets both lines.
      if (kind === 'line1' && f instanceof HTMLTextAreaElement && a.line2) v = `${a.line1}\n${a.line2}`;
      put(f, v);
    }
    current = null;
  });
}
