'use strict';

const {
  app, BrowserWindow, WebContentsView, ipcMain, session, Menu, clipboard,
} = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { Store } = require('./store');
const { resolveInput } = require('./address');
const { isBlockedHost } = require('./blocklist');

const CHROME_HEIGHT = 112; // tab strip 38 + toolbar 44 + bookmarks bar 30
const UI_BASE = pathToFileURL(path.join(__dirname, 'ui')).href + '/';
const NEWTAB_URL = UI_BASE + 'newtab.html';
const HISTORY_URL = UI_BASE + 'history.html';
const MAX_HISTORY = 5000;

const isInternal = (u) => typeof u === 'string' && u.startsWith(UI_BASE);
const isWeb = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

let win = null;
let bookmarks = null;
let history = null;
const tabs = [];
let activeId = null;
let nextId = 1;
let fullscreenTabId = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// ---------------------------------------------------------------- state

const activeTab = () => tabs.find((t) => t.id === activeId) || null;

function tabTitle(tab) {
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (url === NEWTAB_URL) return 'New Tab';
  if (url === HISTORY_URL) return 'History';
  return wc.getTitle() || url || 'New Tab';
}

function snapshot() {
  const active = activeTab();
  const wc = active ? active.view.webContents : null;
  const rawUrl = wc ? wc.getURL() : '';
  const url = isInternal(rawUrl) ? '' : rawUrl;
  return {
    activeId,
    url,
    canGoBack: wc ? wc.navigationHistory.canGoBack() : false,
    canGoForward: wc ? wc.navigationHistory.canGoForward() : false,
    bookmarked: !!url && bookmarks.data.some((b) => b.url === url),
    bookmarks: bookmarks.data,
    tabs: tabs.map((t) => ({
      id: t.id,
      title: tabTitle(t),
      loading: t.view.webContents.isLoading(),
      favicon: t.favicon,
    })),
  };
}

function push() {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('state', snapshot());
  }
}

function layout() {
  const active = activeTab();
  if (!win || !active) return;
  const [w, h] = win.getContentSize();
  const full = fullscreenTabId === active.id;
  const top = full ? 0 : CHROME_HEIGHT;
  active.view.setBounds({ x: 0, y: top, width: w, height: Math.max(0, h - top) });
}

// -------------------------------------------------------------- history

function addHistory(url, title) {
  history.data.unshift({ url, title: title || url, time: Date.now() });
  if (history.data.length > MAX_HISTORY) history.data.length = MAX_HISTORY;
  history.save();
}

function recordTitle(url, title) {
  const latest = history.data[0];
  if (latest && latest.url === url && title) {
    latest.title = title;
    history.save();
  }
}

// ----------------------------------------------------------------- tabs

function wire(tab) {
  const wc = tab.view.webContents;

  wc.on('page-title-updated', (_e, title) => {
    recordTitle(wc.getURL(), title);
    push();
  });
  wc.on('page-favicon-updated', (_e, icons) => {
    tab.favicon = icons && icons[0] ? icons[0] : '';
    push();
  });
  wc.on('did-start-loading', push);
  wc.on('did-stop-loading', push);
  wc.on('did-navigate', (_e, url) => {
    tab.favicon = '';
    if (isWeb(url)) addHistory(url, wc.getTitle());
    push();
  });
  wc.on('did-navigate-in-page', (_e, _url, isMainFrame) => {
    if (isMainFrame) push();
  });

  // Links that ask for a new window open as a new tab instead.
  wc.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) createTab(url);
    return { action: 'deny' };
  });

  // Pages may only navigate to the web or to Yard's own pages, never to
  // local files or other schemes.
  const guard = (e, url) => {
    if (!isWeb(url) && !isInternal(url)) e.preventDefault();
  };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);

  wc.on('enter-html-full-screen', () => {
    fullscreenTabId = tab.id;
    if (win) win.setFullScreen(true);
    layout();
  });
  wc.on('leave-html-full-screen', () => {
    fullscreenTabId = null;
    if (win) win.setFullScreen(false);
    layout();
  });

  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.linkURL && isWeb(p.linkURL)) {
      items.push(
        { label: 'Open link in new tab', click: () => createTab(p.linkURL) },
        { label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) },
        { type: 'separator' },
      );
    }
    if (p.isEditable) {
      items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
    } else if (p.selectionText) {
      items.push({ role: 'copy' });
    } else {
      items.push(
        {
          label: 'Back',
          enabled: wc.navigationHistory.canGoBack(),
          click: () => wc.navigationHistory.goBack(),
        },
        {
          label: 'Forward',
          enabled: wc.navigationHistory.canGoForward(),
          click: () => wc.navigationHistory.goForward(),
        },
        { label: 'Reload', click: () => wc.reload() },
      );
    }
    items.push({ type: 'separator' }, {
      label: 'Inspect',
      click: () => wc.inspectElement(p.x, p.y),
    });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
}

function createTab(url = NEWTAB_URL, activate = true) {
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  view.setBackgroundColor('#ffffff');
  const tab = { id: nextId++, view, favicon: '' };
  tabs.push(tab);
  wire(tab);
  view.webContents.loadURL(url).catch(() => {});
  if (activate) activateTab(tab.id);
  else push();
  return tab;
}

function activateTab(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab || !win) return;
  const prev = activeTab();
  if (prev && prev !== tab) {
    try { win.contentView.removeChildView(prev.view); } catch (_) { /* not attached */ }
  }
  activeId = id;
  win.contentView.addChildView(tab.view);
  layout();
  tab.view.webContents.focus();
  push();
}

function closeTab(id) {
  const index = tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  const [tab] = tabs.splice(index, 1);
  try { win.contentView.removeChildView(tab.view); } catch (_) { /* not attached */ }
  if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
  if (tabs.length === 0) {
    win.close();
    return;
  }
  if (activeId === id) {
    activateTab(tabs[Math.min(index, tabs.length - 1)].id);
  } else {
    push();
  }
}

function cycleTab(step) {
  if (tabs.length < 2) return;
  const index = tabs.findIndex((t) => t.id === activeId);
  activateTab(tabs[(index + step + tabs.length) % tabs.length].id);
}

function openHistoryTab() {
  const existing = tabs.find((t) => t.view.webContents.getURL() === HISTORY_URL);
  if (existing) activateTab(existing.id);
  else createTab(HISTORY_URL);
}

function toggleBookmark() {
  const tab = activeTab();
  if (!tab) return;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url)) return;
  const index = bookmarks.data.findIndex((b) => b.url === url);
  if (index >= 0) bookmarks.data.splice(index, 1);
  else bookmarks.data.push({ url, title: wc.getTitle() || url });
  bookmarks.save();
  push();
}

function zoom(delta) {
  const tab = activeTab();
  if (!tab) return;
  const wc = tab.view.webContents;
  wc.setZoomLevel(delta === 0 ? 0 : Math.max(-3, Math.min(5, wc.getZoomLevel() + delta)));
}

// ------------------------------------------------------------------ IPC

// Only Yard's own pages may send commands, and only from their main frame.
const trusted = (e) =>
  !!e.senderFrame && e.senderFrame === e.sender.mainFrame && isInternal(e.senderFrame.url);

function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => (trusted(e) ? fn(...args) : null));
}

function setupIpc() {
  handle('state:get', () => snapshot());
  handle('tab:new', () => { createTab(); });
  handle('tab:close', (id) => { if (Number.isInteger(id)) closeTab(id); });
  handle('tab:activate', (id) => { if (Number.isInteger(id)) activateTab(id); });
  handle('nav:go', (text) => {
    const url = resolveInput(text);
    const tab = activeTab();
    if (!url || !tab) return;
    tab.view.webContents.loadURL(url).catch(() => {});
    tab.view.webContents.focus();
  });
  handle('nav:back', () => {
    const tab = activeTab();
    if (tab) tab.view.webContents.navigationHistory.goBack();
  });
  handle('nav:forward', () => {
    const tab = activeTab();
    if (tab) tab.view.webContents.navigationHistory.goForward();
  });
  handle('nav:reload', () => {
    const tab = activeTab();
    if (tab) tab.view.webContents.reload();
  });
  handle('bookmark:toggle', () => toggleBookmark());
  handle('bookmark:remove', (url) => {
    const index = bookmarks.data.findIndex((b) => b.url === url);
    if (index >= 0) {
      bookmarks.data.splice(index, 1);
      bookmarks.save();
      push();
    }
  });
  handle('history:open', () => openHistoryTab());
  handle('history:get', () => history.data.slice(0, 1000));
  handle('history:clear', () => {
    history.data = [];
    history.save();
    return true;
  });
}

// ----------------------------------------------------------------- menu

function sendToUi(channel) {
  if (win && !win.isDestroyed()) win.webContents.send(channel);
}

function buildMenu() {
  const tabMenu = [];
  for (let i = 1; i <= 9; i += 1) {
    tabMenu.push({
      label: `Tab ${i}`,
      accelerator: `CmdOrCtrl+${i}`,
      click: () => {
        const tab = i === 9 ? tabs[tabs.length - 1] : tabs[i - 1];
        if (tab) activateTab(tab.id);
      },
    });
  }

  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => createTab() },
        { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => closeTab(activeId) },
        { label: 'Focus Address Bar', accelerator: 'CmdOrCtrl+L', click: () => sendToUi('focus-address') },
        { label: 'Bookmark This Page', accelerator: 'CmdOrCtrl+D', click: () => toggleBookmark() },
        { label: 'History', accelerator: 'CmdOrCtrl+H', click: () => openHistoryTab() },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => { const t = activeTab(); if (t) t.view.webContents.reload(); } },
        { label: 'Reload (F5)', accelerator: 'F5', visible: false, click: () => { const t = activeTab(); if (t) t.view.webContents.reload(); } },
        { label: 'Back', accelerator: 'Alt+Left', click: () => { const t = activeTab(); if (t) t.view.webContents.navigationHistory.goBack(); } },
        { label: 'Forward', accelerator: 'Alt+Right', click: () => { const t = activeTab(); if (t) t.view.webContents.navigationHistory.goForward(); } },
        { type: 'separator' },
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(0.5) },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.5) },
        { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
        { type: 'separator' },
        { label: 'Developer Tools', accelerator: 'F12', click: () => { const t = activeTab(); if (t) t.view.webContents.toggleDevTools(); } },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Tabs',
      submenu: [
        { label: 'Next Tab', accelerator: 'Ctrl+Tab', click: () => cycleTab(1) },
        { label: 'Previous Tab', accelerator: 'Ctrl+Shift+Tab', click: () => cycleTab(-1) },
        { type: 'separator' },
        ...tabMenu,
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// -------------------------------------------------------------- session

function hardenSession() {
  const ses = session.defaultSession;

  // Present as a normal Chromium browser rather than "Electron".
  const ua = ses.getUserAgent()
    .replace(/\s*Electron\/\S+/i, '')
    .replace(/\s*yard-browser\/\S+/i, '')
    .replace(/\s*Yard Browser\/\S+/i, '');
  ses.setUserAgent(ua);

  // Websites get no extra permissions in this first version. A permission
  // prompt (camera, microphone, location, notifications) is planned.
  const allowed = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  // Ad and tracker blocking.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    if (details.resourceType !== 'mainFrame') {
      try {
        if (isBlockedHost(new URL(details.url).hostname)) {
          callback({ cancel: true });
          return;
        }
      } catch (_) { /* malformed URL: let it through */ }
    }
    callback({});
  });
}

function initUpdates() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.on('error', () => {});
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  } catch (_) { /* updates are best-effort */ }
}

// ------------------------------------------------------------------ app

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 640,
    minHeight: 480,
    title: 'Yard Browser',
    backgroundColor: '#101514',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.on('resize', layout);
  win.on('enter-full-screen', layout);
  win.on('leave-full-screen', layout);
  win.on('page-title-updated', (e) => e.preventDefault());
  win.on('closed', () => {
    for (const tab of tabs.splice(0)) {
      if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
    }
    win = null;
  });
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
});

app.on('second-instance', (_e, argv) => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  const url = argv.find(isWeb);
  if (url) createTab(url);
});

app.whenReady().then(() => {
  const dir = app.getPath('userData');
  bookmarks = new Store(path.join(dir, 'bookmarks.json'), []);
  history = new Store(path.join(dir, 'history.json'), []);

  hardenSession();
  setupIpc();
  createWindow();
  buildMenu();
  createTab(process.argv.find(isWeb) || NEWTAB_URL);
  initUpdates();
});

app.on('before-quit', () => {
  if (bookmarks) bookmarks.flush();
  if (history) history.flush();
});

app.on('window-all-closed', () => app.quit());
