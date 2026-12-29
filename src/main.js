'use strict';

const {
  app, BrowserWindow, WebContentsView, ipcMain, session, Menu, clipboard, nativeTheme, shell,
  safeStorage, dialog, desktopCapturer, net, nativeImage, screen, ClipboardItem,
} = require('electron');
const os = require('os');
const fs = require('fs');
const path = require('path');
const sessionCookies = require('./sessionCookies');
const { pathToFileURL } = require('url');
const { Store } = require('./store');
const siteapps = require('./siteapps');
const school = require('./school');
const think = require('./think');
const shot = require('./shot');
const neterrors = require('./neterrors');
const darkpics = require('./darkpics');
const googleSignin = require('./googleSignin');
const { resolveInput, searchUrl, looksLikeAddress, SEARCH_ENGINES } = require('./address');
const countries = require('./countries');
const extensionsLib = require('./extensions');
const actions = require('./actions');
const recall = require('./recall');
const peekLib = require('./peek');
let exts = null;
const { isBlockedHost } = require('./blocklist');
const { CITIES } = require('./cities');
const { Vault } = require('./vault');
const importer = require('./importer');
const perms = require('./permissions');
const ai = require('./ai');
const smartAsk = require('./router');
const shortcutsLib = require('./shortcuts');
const bmk = require('./bookmarks');
const suggest = require('./suggest');
const { ThreatList, LIST_URL: THREAT_LIST_URL } = require('./safety');
const exporter = require('./exporter');
const addr = require('./addresses');
const chromeSession = require('./chromeSession');
const instant = require('./instant');
const favicons = require('./favicons');
const tr = require('./translate');
const news = require('./news');
const work = require('./workmode');

// Layout (pixels)
const TITLEBAR_H = 38;
const TOOLBAR_H = 44;
const BAR_H = 30; // optional bookmarks bar
const PROMPT_H = 44; // "Save password?" bar and the permission bar
const SIDEBAR_W = 64;
const SIDEBAR_COMPACT_W = 48;
const ASSIST_W = 400; // assistant panel on the right
const CARD_GAP = 8; // the page sits on the frame as a card, this far from the edges
const CARD_RADIUS = 14;

const UI_BASE = pathToFileURL(path.join(__dirname, 'ui')).href + '/';
const PAGES = {
  home: 'newtab.html',
  history: 'history.html',
  bookmarks: 'bookmarks.html',
  downloads: 'downloads.html',
  extensions: 'extensions.html',
  insecure: 'insecure.html',
  settings: 'settings.html',
  passwords: 'passwords.html',
  import: 'import.html',
  addresses: 'addresses.html',
  shortcuts: 'shortcuts.html',
  features: 'features.html',
};
const PAGE_TITLES = {
  features: 'What Yard can do',
  shortcuts: 'Shortcuts',
  home: 'New Tab',
  history: 'History',
  bookmarks: 'Bookmarks',
  downloads: 'Downloads',
  extensions: 'Extensions',
  insecure: 'Not secure',
  settings: 'Settings',
  passwords: 'Passwords',
  import: 'Import',
  addresses: 'Addresses',
};
const NEWTAB_URL = UI_BASE + PAGES.home;
const MAX_HISTORY = 5000;
const RISKY_EXTENSIONS = new Set([
  '.exe', '.msi', '.bat', '.cmd', '.com', '.scr', '.ps1', '.vbs', '.vbe', '.js', '.jse',
  '.wsf', '.jar', '.lnk', '.dll', '.reg', '.hta', '.app', '.dmg', '.pkg', '.sh',
]);

const DEFAULT_SETTINGS = {
  theme: 'dark',
  searchEngine: 'brave',
  weather: true,
  city: 'port-of-spain',
  bookmarksBar: false,
  compactSidebar: false,
  defaultZoom: 100,
  savePasswords: true,
  uiScale: 100,
  searchSuggestions: true,
  httpsOnly: true,
  secureDns: 'automatic',
  searchWindow: true,
  restoreTabs: true,
  sleepTabs: true,
  safeBrowsing: true,
  importOffered: false,
  aiAnswers: 'questions',
  country: 'TT',
  reduceMotion: false,
  recall: true,
  bank: 'none',
  bankUrl: '',
  localNews: true,
  localBoost: 'auto',
  darkWebsites: true,
  // Ask Yard: 'key' answers inside Yard with your own AI key; the others open that site with the question.
  askWith: 'auto',
};

const isInternal = (u) => typeof u === 'string' && u.startsWith(UI_BASE);
const isWeb = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);
const stripQuery = (u) => String(u || '').split(/[?#]/)[0];
const pageUrl = (name) => UI_BASE + PAGES[name];
function pageNameOf(url) {
  const clean = stripQuery(url);
  return Object.keys(PAGES).find((name) => clean === pageUrl(name)) || null;
}

let win = null;
let bookmarks = null;
let history = null;
let downloads = null;
let settingsStore = null;
let vault = null;
let sitePerms = null;
let clientHints = null;
let aiStore = null;
let assistant = null; // { view, ready, queue: [] }
let assistantOpen = false;
// "Think it through": a panel beside an article with four questions to ask about it.
let thinkView = null;
let thinkOpen = false;
let thinkUrl = '';
const THINK_W = 360;
let sideOpen = null; // which side app is in the right-hand panel
// Yard Search: an overlay (blurred page + frame) and the engine's results
// page shown inside it. A result opens full-size only when chosen.
let searchOpen = false;
let searchOverlay = null;
let searchResults = null;
let searchState = { query: '', url: '', engineHost: '' };
let searchOverlayReady = false;
// 'typing': the window shows suggestions while you type; 'results': the
// search engine's page.
let searchMode = 'results';
let typingRows = 0;
let typingCloseTimer = null;
let typingCard = null; // instant answer card shown above the suggestions
let typingHeads = 0; // group headings among the suggestions
let typingFilter = 'all'; // the filter chip picked in the search window
let peekUrl = ''; // the page being previewed with Yard Peek
let peekSeq = 0;
const peekCache = new Map(); // url -> preview
let answerRun = null; // { id, controller } for the Yard Answer being written
let answerHeight = 0; // height of the answer area, reported by the window
let answerSeq = 0;
let searchPending = []; // messages for the overlay before it has loaded
let suggestView = null; // drop-down under the address bar
let suggestShown = false;
let remoteSuggest = null; // AbortController of the last engine request
const aiRequests = new Map(); // id -> AbortController
let lastImportFile = '';
const tabs = [];
let activeId = null;
let nextId = 1;
let fullscreenTabId = null;
const PRIVATE_PARTITION = 'yard-private'; // in memory only, never written to disk
const SLEEP_AFTER_MS = Number(process.env.YARD_SLEEP_AFTER_MS) || 30 * 60 * 1000;
const closedTabs = []; // recently closed tabs, newest last
let sessionStore = null;
let addressStore = null;
let workStore = null; // { on, salt, hash, sites }
let shortcutStore = null;
const workTries = { n: 0, until: 0 };
const workOn = () => !!(workStore && workStore.data.on);

// ---- School mode (see school.js): the school's rules, read once at start
// from a file students can't change. A teacher's PIN unlocks the settings on
// this computer until Yard closes; the safety rules stay on either way.
let schoolPolicy = null;
let schoolUnlocked = false;
let schoolFile = '';
const schoolLocked = () => !!schoolPolicy && !schoolUnlocked;
function loadSchoolPolicy() {
  const paths = [...school.policyPaths(process.platform, process.execPath, process.env)];
  if (process.env.YARD_SCHOOL_FILE) paths.unshift(process.env.YARD_SCHOOL_FILE); // for testing
  for (const p of paths) {
    try {
      const pol = school.parse(fs.readFileSync(p, 'utf8'));
      if (pol) { schoolPolicy = pol; schoolFile = p; return; }
    } catch (_) { /* no file there */ }
  }
}
// The school's settings that students can't change.
const SCHOOL_LOCKED = new Set([
  'settings:set', 'data:clear', 'history:remove', 'history:clear', 'ext:remove', 'ext:store',
  'ai:set', 'ai:key', 'ai:key-remove', 'tab:private', 'privatelock:set', 'privatelock:off',
  'work:start', 'work:stop', 'import:browser', 'import:passwords-file', 'data:export',
]);
let sessionLocked = false; // set while the window closes, so the saved tabs stay
let sessionTimer = null;
const threats = new ThreatList();
const dangerAllowed = new Set(); // hosts opened anyway after the warning, this run only
let downloadCounter = 0;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// ------------------------------------------------------------- settings

function validSetting(key, value) {
  switch (key) {
    case 'theme': return ['dark', 'light', 'system'].includes(value);
    case 'searchEngine': return Object.prototype.hasOwnProperty.call(SEARCH_ENGINES, value) && !SEARCH_ENGINES[value].auto;
    case 'city': return CITIES.some((c) => c.id === value);
    case 'weather':
    case 'bookmarksBar':
    case 'compactSidebar':
    case 'savePasswords':
    case 'searchSuggestions':
    case 'httpsOnly':
    case 'searchWindow':
    case 'reduceMotion':
    case 'recall':
    case 'restoreTabs':
    case 'darkWebsites':
    case 'sleepTabs':
    case 'safeBrowsing':
    case 'importOffered': return typeof value === 'boolean';
    case 'secureDns': return Object.prototype.hasOwnProperty.call(DNS_PROVIDERS, value);
    case 'aiAnswers': return ['questions', 'always', 'button', 'off'].includes(value);
    case 'country': return typeof value === 'string' && /^[A-Z]{2}$/.test(value) && countries.regionName(value) !== value;
    case 'bank': return value === 'none' || value === 'custom' || Object.values(countries.PROFILES).some((p) => (p.banks || []).some((b) => b.id === value));
    case 'bankUrl': return value === '' || (typeof value === 'string' && value.length <= 500 && /^https:\/\/[^\s/]+\.[^\s]+$/i.test(value));
    case 'localNews': return typeof value === 'boolean';
    case 'localBoost': return ['auto', 'always', 'off'].includes(value);
    case 'askWith': return ['key', 'auto', 'claude', 'chatgpt', 'perplexity'].includes(value);
    case 'uiScale': return [80, 90, 100, 110, 125].includes(value);
    case 'defaultZoom': return ZOOM_STEPS.some((z) => Math.round(z * 100) === value);
    default: return false;
  }
}

function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (validSetting(key, settingsStore.data[key])) out[key] = settingsStore.data[key];
  }
  return out;
}

// The profile for the chosen country (news, banks, search boost, currency).
const here = () => countries.profile(getSettings().country);
function countryInfo() {
  const p = here();
  return { code: p.code, name: p.name, short: p.short, currency: p.currency, wipay: p.wipay,
    banks: p.banks, news: p.news.map((n) => n.name) };
}
function countryChoices() {
  const list = countries.CHOICES.slice();
  const cur = getSettings().country;
  if (!list.includes(cur)) list.push(cur);
  return list.map((id) => ({ id, name: countries.profile(id).name })).sort((a, b) => a.name.localeCompare(b.name));
}

function settingsPayload() {
  return {
    values: { ...getSettings(), askWith: validSetting('askWith', settingsStore.data.askWith) ? settingsStore.data.askWith : (aiReady() ? 'key' : 'auto') },
    hasAiKey: aiReady(),
    school: schoolPolicy ? { name: schoolPolicy.school, level: schoolPolicy.level, shelf: schoolPolicy.shelf, unlocked: schoolUnlocked, hasPin: !!schoolPolicy.teacherPin } : null,
    dark: nativeTheme.shouldUseDarkColors,
    calm: !!getSettings().reduceMotion,
    version: app.getVersion(),
    options: {
      engines: Object.entries(SEARCH_ENGINES).filter(([, e]) => !e.auto).map(([id, e]) => ({ id, name: e.ai ? `${e.name} (AI answers)` : e.name, url: e.url })),
      cities: CITIES,
      countries: countryChoices(),
      country: countryInfo(),
      zooms: ZOOM_STEPS.filter((z) => z <= 2).map((z) => Math.round(z * 100)),
    },
  };
}

// Yard's own controls can be drawn smaller or larger ("Yard size").
// The chrome page is zoomed with CSS; the native sizes below follow it.
const uiScale = () => getSettings().uiScale / 100;

function sidebarWidthCss() {
  return getSettings().compactSidebar ? SIDEBAR_COMPACT_W : SIDEBAR_W;
}

function sidebarWidth() {
  return Math.round(sidebarWidthCss() * uiScale());
}

function chromeHeightCss() {
  const active = activeTab();
  return TITLEBAR_H + TOOLBAR_H + (getSettings().bookmarksBar ? BAR_H : 0)
    + (active && active.pwPrompt ? PROMPT_H : 0)
    + (active && (active.permPrompt || active.sharePrompt) ? PROMPT_H : 0)
    + (active && active.find ? PROMPT_H : 0);
}

function chromeHeight() {
  return Math.round(chromeHeightCss() * uiScale());
}

function updateOverlay() {
  if (!win || win.isDestroyed() || process.platform === 'darwin') return;
  const dark = nativeTheme.shouldUseDarkColors;
  try {
    win.setTitleBarOverlay({
      color: dark ? '#090C12' : '#DEDAD2',
      symbolColor: dark ? '#F6F3EB' : '#242936',
      height: Math.round(TITLEBAR_H * uiScale()),
    });
  } catch (_) { /* not supported on this platform */ }
}

function broadcastSettings() {
  const payload = settingsPayload();
  for (const tab of tabs) {
    if (!isLive(tab)) continue;
    const wc = tab.view.webContents;
    if (isInternal(wc.getURL())) wc.send('settings', payload);
  }
  if (searchOverlay && !searchOverlay.webContents.isDestroyed()) searchOverlay.webContents.send('settings', payload);
  if (assistant && !assistant.view.webContents.isDestroyed()) {
    assistant.view.webContents.send('settings', payload);
    assistant.view.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#0B0E16' : '#F4F2EE');
  }
}

function applySettings() {
  nativeTheme.themeSource = getSettings().theme;
  applySecureDns();
  for (const tab of tabs) if (isLive(tab)) applyZoom(tab.view.webContents);
  updateOverlay();
  layout();
  push();
  broadcastSettings();
}

function setSetting(key, value) {
  if (!validSetting(key, value)) return;
  if (key === 'country' && value !== getSettings().country) changeCountry(value);
  if (key === 'recall' && value === false && recallStore) { recallStore.data = {}; recallStore.save(); }
  settingsStore.data[key] = value;
  settingsStore.save();
  applySettings();
  if (key === 'darkWebsites' || key === 'theme') applyDarkSitesAll();
}

// A new country brings its own bank list, weather city and news.
function changeCountry(code) {
  const p = countries.profile(code);
  const s = settingsStore.data;
  if (s.bank && s.bank !== 'custom' && !p.banks.some((b) => b.id === s.bank)) s.bank = 'none';
  if (p.city && !CITIES.some((c) => c.id === s.city && c.country === p.code)) s.city = p.city;
  newsCache = { at: 0, items: [] };
}

// First start: guess the country from the computer's time zone and region.
function setupCountry() {
  const s = settingsStore.data;
  if (validSetting('country', s.country)) return;
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) { /* unknown */ }
  let region = '';
  try { region = app.getLocaleCountryCode(); } catch (_) { /* unknown */ }
  let code = countries.guess(zone, region);
  if (!validSetting('country', code)) code = 'TT';
  // Older Yard copies were made for Trinidad and Tobago; keep them there.
  if (Object.keys(s).length) code = 'TT';
  if (code !== 'TT' && !s.city) changeCountry(code);
  s.country = code;
  settingsStore.save();
}

// ---------------------------------------------------------------- state

const activeTab = () => tabs.find((t) => t.id === activeId) || null;

// A sleeping tab has no page loaded (its view was closed to free memory).
const isLive = (t) => !!(!t.sleep && t.view && t.view.webContents && !t.view.webContents.isDestroyed());
const tabUrl = (t) => (t.sleep ? t.sleep.url : (isLive(t) ? t.view.webContents.getURL() : ''));

function tabTitle(tab) {
  if (tab.sleep) return tab.sleep.title || tab.sleep.url || 'New Tab';
  if (!isLive(tab)) return 'New Tab';
  const wc = tab.view.webContents;
  const url = wc.getURL();
  const page = pageNameOf(url);
  if (page === 'insecure') return wc.getTitle() || PAGE_TITLES[page];
  if (page) return PAGE_TITLES[page];
  return wc.getTitle() || url || 'New Tab';
}

function snapshot() {
  const active = activeTab();
  const wc = active ? active.view.webContents : null;
  const rawUrl = wc && !privateLocked(active) ? wc.getURL() : '';
  const failed = troubleUrl(rawUrl);
  const url = isInternal(rawUrl) ? '' : rawUrl;
  return {
    failedUrl: failed,
    activeId,
    splitIds: split ? [split.a, split.b] : [],
    school: schoolPolicy ? { name: schoolPolicy.school, unlocked: schoolUnlocked } : null,
    url,
    page: pageNameOf(rawUrl),
    chromeHeight: chromeHeightCss(),
    sidebarWidth: sidebarWidthCss(),
    security: /^https:/i.test(url) ? 'secure' : (/^http:/i.test(url) ? 'insecure' : ''),
    translate: active && active.translate ? {
      state: active.translate.state, name: active.translate.name,
      done: active.translate.done || 0, total: active.translate.total || 0, msg: active.translate.msg || '',
    } : null,
    assistantOpen,
    bereanOpen: sideOpen === 'berean',
    sideOpen,
    thinkOpen,
    workMode: workOn(),
    sideBadges: Object.fromEntries(Object.entries(sideViews).map(([k, v]) => [k, v.badge || 0])),
    searchOpen,
    passwordPrompt: active && active.pwPrompt
      ? { host: hostOf(active.pwPrompt.origin), username: active.pwPrompt.username, mode: active.pwPrompt.mode }
      : null,
    permissionPrompt: active && active.permPrompt
      ? { host: hostOf(active.permPrompt.origin), kinds: active.permPrompt.kinds, text: perms.describe(active.permPrompt.kinds) }
      : null,
    sharePrompt: active && active.sharePrompt
      ? { host: hostOf(active.sharePrompt.origin), sources: active.sharePrompt.sources.map((x) => ({ id: x.id, name: x.name })) }
      : null,
    dark: nativeTheme.shouldUseDarkColors,
    calm: !!getSettings().reduceMotion,
    settings: getSettings(),
    zoom: Math.round(siteZoom(rawUrl) * 100),
    activeDownloads: downloadItems.size,
    canGoBack: wc ? wc.navigationHistory.canGoBack() : false,
    canGoForward: wc ? wc.navigationHistory.canGoForward() : false,
    bookmarked: !!url && bookmarks.data.some((b) => b.url === url),
    bookmarks: bookmarks.data,
    private: !!(active && active.private),
    find: active && active.find ? { ...active.find } : null,
    canReopen: closedTabs.length > 0,
    tabs: tabs.map((t) => ({
      id: t.id,
      title: privateLocked(t) ? 'Private tab (locked)' : tabTitle(t),
      loading: isLive(t) && t.view.webContents.isLoading(),
      favicon: privateLocked(t) ? '' : t.favicon,
      internal: isInternal(tabUrl(t)),
      asleep: !!t.sleep,
      private: !!t.private,
    })),
  };
}

function push() {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('state', snapshot());
  }
  if (thinkOpen) refreshThink();
  saveSessionSoon();
}

// ---- Lock private tabs with a PIN: private tabs stay behind a lock screen
// until the PIN is entered, and lock again when you go back to a normal tab.
let privateLockStore = null;
let privateUnlocked = false;
let privateLockView = null;
const privateTries = { n: 0, until: 0 };
const privateLockOn = () => !!(privateLockStore && privateLockStore.data.hash);
const privateLocked = (tab) => !!(tab && tab.private && privateLockOn() && !privateUnlocked);

function ensurePrivateLockView() {
  if (privateLockView) return privateLockView;
  privateLockView = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  privateLockView.setBackgroundColor('#0B0E16');
  privateLockView.webContents.loadURL(UI_BASE + 'privatelock.html').catch(() => {});
  return privateLockView;
}
function hidePrivateLock() {
  if (privateLockView && win) { try { win.contentView.removeChildView(privateLockView); } catch (_) { /* not attached */ } }
}

// ---- Yard Side by Side: two tabs in one window, with a divider to drag.
let split = null; // { a: left tab id, b: right tab id, ratio: share of the left }
let splitArea = null;
let splitShield = null;
const SPLIT_GAP = 10;
function splitPartner(id) { if (!split) return null; if (split.a === id) return split.b; if (split.b === id) return split.a; return null; }
function inSplit(id) { return !!split && (split.a === id || split.b === id); }

// Puts a tab beside the active one: an open tab, or a new tab when none is given.
function openSideBySide(otherId, url, opts = {}) {
  const active = activeTab();
  if (!active || !win) return;
  if (split) endSideBySide();
  let other = otherId != null ? tabs.find((t) => t.id === otherId && t.id !== active.id) : null;
  if (!other) other = createTab(url && isWeb(url) ? url : NEWTAB_URL, false, { private: active.private });
  if (other.sleep) wakeTab(other);
  split = { a: active.id, b: other.id, ratio: opts.ratio || 0.5, vertical: !!opts.vertical };
  noteSplitUsed();
  layout();
  push();
}

// The shortcut and the toolbar button: start Side by Side with the last tab
// you used (or a new tab), or end it.
function toggleSideBySide() {
  if (split && inSplit(activeId)) { endSideBySide(); return; }
  const active = activeTab();
  if (!active) return;
  const last = tabs.filter((t) => t.id !== active.id && t.private === active.private)
    .sort((x, y) => (y.lastActive || 0) - (x.lastActive || 0))[0];
  openSideBySide(last ? last.id : null);
}

// A link from a page: on the other side when Side by Side is on, else a new side.
function openOnOtherSide(fromTab, url) {
  if (!isWeb(url)) return;
  const partner = fromTab && tabs.find((t) => t.id === splitPartner(fromTab.id));
  if (partner && isLive(partner)) { partner.view.webContents.loadURL(url).catch(() => {}); return; }
  if (fromTab && fromTab.id !== activeId) activateTab(fromTab.id);
  openSideBySide(null, url);
}

function setSplitRatio(r) { if (split) { split.ratio = r; layout(); } }
function setSplitVertical(v) { if (split) { split.vertical = !!v; layout(); push(); } }

// Saved pairs: two sites that open together, like the booking page and WhatsApp.
let splitPairsStore = null;
function savedPairs() { return splitPairsStore && Array.isArray(splitPairsStore.data) ? splitPairsStore.data : []; }
function saveCurrentPair() {
  if (!split || !splitPairsStore) return;
  const a = tabs.find((t) => t.id === split.a);
  const b = tabs.find((t) => t.id === split.b);
  if (!a || !b || a.private) return;
  const ua = a.view && !a.view.webContents.isDestroyed() ? a.view.webContents.getURL() : '';
  const ub = b.view && !b.view.webContents.isDestroyed() ? b.view.webContents.getURL() : '';
  if (!isWeb(ua) || !isWeb(ub)) return;
  const short = (t, u) => (siteapps.appName(tabTitle(t), hostKey(u)) || hostKey(u)).slice(0, 24);
  const name = `${short(a, ua)} + ${short(b, ub)}`;
  const list = savedPairs().filter((p) => !(p.a === ua && p.b === ub));
  list.unshift({ name, a: ua, b: ub, ratio: split.ratio, vertical: !!split.vertical });
  splitPairsStore.data = list.slice(0, 12);
  splitPairsStore.save();
}
function openSavedPair(i) {
  const p = savedPairs()[i];
  if (!p || !isWeb(p.a) || !isWeb(p.b)) return;
  createTab(p.a, true);
  openSideBySide(null, p.b, { ratio: p.ratio, vertical: p.vertical });
}
function removeSavedPair(i) {
  if (!splitPairsStore) return;
  splitPairsStore.data = savedPairs().filter((_, n) => n !== i);
  splitPairsStore.save();
}

// The first-time tip on the new tab page stops once Side by Side has been used.
function noteSplitUsed() {
  if (settingsStore && !settingsStore.data.splitUsed) { settingsStore.data.splitUsed = true; settingsStore.save(); }
}

// Dragging a tab down onto the left or right half of the page puts it there.
let tabDrop = null; // { tabId, otherId }
let lastPageArea = null; // where the page sits in the window, for the tab drop layer
function startTabDrop(tabId, otherId) {
  if (!win || splitShield) return;
  const t = tabs.find((x) => x.id === tabId);
  const o = tabs.find((x) => x.id === otherId);
  if (!t || !o || t.id === o.id || t.private !== o.private) return;
  tabDrop = { tabId, otherId };
  const area = lastPageArea || { x: 0, y: 0, w: win.getContentSize()[0], h: win.getContentSize()[1] };
  startSplitDrag(`drop&x=${area.x}&y=${area.y}&w=${area.w}&h=${area.h}`);
}
function finishTabDrop(side) {
  const d = tabDrop;
  tabDrop = null;
  endSplitDrag();
  if (!d || (side !== 'left' && side !== 'right')) return;
  if (split) endSideBySide();
  const t = tabs.find((x) => x.id === d.tabId);
  const o = tabs.find((x) => x.id === d.otherId);
  if (!t || !o) return;
  for (const x of [t, o]) if (x.sleep) wakeTab(x);
  split = side === 'left' ? { a: t.id, b: o.id, ratio: 0.5, vertical: false } : { a: o.id, b: t.id, ratio: 0.5, vertical: false };
  noteSplitUsed();
  activateTab(t.id);
}

function endSideBySide() {
  if (!split || !win) return;
  const partner = tabs.find((t) => t.id === splitPartner(activeId));
  split = null;
  splitArea = null;
  if (partner && partner.view) { try { win.contentView.removeChildView(partner.view); } catch (_) { /* not attached */ } }
  endSplitDrag();
  layout();
  push();
}

function swapSides() {
  if (!split) return;
  split = { a: split.b, b: split.a, ratio: 1 - split.ratio, vertical: !!split.vertical };
  layout();
  push();
}

// Dragging the divider: a see-through layer over the pages follows the mouse until it is let go.
function startSplitDrag(mode) {
  if (!win || splitShield || (!split && !mode)) return;
  splitShield = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  splitShield.setBackgroundColor('#00000000');
  const [w, h] = win.getContentSize();
  splitShield.setBounds({ x: 0, y: 0, width: w, height: h });
  win.contentView.addChildView(splitShield);
  splitShield.webContents.loadURL(UI_BASE + 'shield.html' + (mode ? `?mode=${mode}` : (split && split.vertical ? '?mode=rows' : ''))).catch(() => {});
}
function moveSplit(x, y) {
  if (!split || !splitArea) return;
  const v = !!split.vertical;
  const pos = v ? y : x;
  if (typeof pos !== 'number' || !Number.isFinite(pos)) return;
  const avail = (v ? splitArea.h : splitArea.w) - splitArea.div;
  if (avail <= 0) return;
  split.ratio = Math.min(0.8, Math.max(0.2, (pos - (v ? splitArea.y : splitArea.x) - splitArea.div / 2) / avail));
  layout();
}
function endSplitDrag() {
  tabDrop = null;
  if (!splitShield) return;
  try { win.contentView.removeChildView(splitShield); } catch (_) { /* not attached */ }
  if (!splitShield.webContents.isDestroyed()) splitShield.webContents.close();
  splitShield = null;
  push();
}

function sideBySideMenu() {
  const pairs = savedPairs();
  const pairMenu = pairs.length ? [{ label: 'Saved pairs', submenu: [
    ...pairs.map((p, i) => ({ label: p.name, click: () => openSavedPair(i) })),
    { type: 'separator' },
    { label: 'Remove a saved pair', submenu: pairs.map((p, i) => ({ label: p.name, click: () => removeSavedPair(i) })) },
  ] }] : [];
  if (split && inSplit(activeId)) {
    const r = split.ratio;
    return [
      { label: 'Left page smaller (⅓)', type: 'radio', checked: Math.abs(r - 1 / 3) < 0.03, click: () => setSplitRatio(1 / 3) },
      { label: 'Equal sizes (½)', type: 'radio', checked: Math.abs(r - 0.5) < 0.03, click: () => setSplitRatio(0.5) },
      { label: 'Left page bigger (⅔)', type: 'radio', checked: Math.abs(r - 2 / 3) < 0.03, click: () => setSplitRatio(2 / 3) },
      { type: 'separator' },
      split.vertical
        ? { label: 'Side by side (left and right)', click: () => setSplitVertical(false) }
        : { label: 'One above the other (top and bottom)', click: () => setSplitVertical(true) },
      { label: 'Swap sides', click: () => swapSides() },
      { type: 'separator' },
      ...(activeTab() && !activeTab().private ? [{ label: 'Save this pair', click: () => saveCurrentPair() }] : []),
      ...pairMenu,
      { label: 'End Side by Side', accelerator: 'CmdOrCtrl+Shift+S', click: () => endSideBySide() },
    ];
  }
  const active = activeTab();
  const others = tabs.filter((t) => active && t.id !== active.id && t.private === active.private);
  const apps = Object.values(SIDE_APPS);
  const marks = (Array.isArray(bookmarks && bookmarks.data) ? bookmarks.data : []).filter((b) => b && isWeb(b.url)).slice(0, 6);
  return [
    { label: 'New tab beside this one', accelerator: 'CmdOrCtrl+Shift+S', click: () => openSideBySide(null) },
    ...(others.length ? [{ type: 'separator' }, { label: 'An open tab', enabled: false }] : []),
    ...others.slice(-10).reverse().map((t) => ({ label: `   ${(tabTitle(t) || 'Tab').slice(0, 56)}`, click: () => openSideBySide(t.id) })),
    { type: 'separator' },
    { label: 'A favourite site', enabled: false },
    ...apps.map((a) => ({ label: `   ${a.name}`, click: () => openSideBySide(null, a.url) })),
    ...marks.map((b) => ({ label: `   ${String(b.title || hostKey(b.url)).slice(0, 56)}`, click: () => openSideBySide(null, b.url) })),
    ...(pairMenu.length ? [{ type: 'separator' }, ...pairMenu] : []),
  ];
}

// Adds a view only if it isn't on screen yet (adding again would move it above everything).
function attachView(v) {
  if (!v || !win) return;
  try { if (!win.contentView.children.includes(v)) win.contentView.addChildView(v); } catch (_) { win.contentView.addChildView(v); }
}

let lastStage = '';
function layout() {
  const active = activeTab();
  if (!win || !active) return;
  const [w, h] = win.getContentSize();
  const full = fullscreenTabId === active.id;
  const x = full ? 0 : sidebarWidth() + Math.round(4 * uiScale());
  const y = full ? 0 : chromeHeight() + Math.round(2 * uiScale());
  // One right-hand panel at a time: the assistant or a side app.
  const sideApp = !assistantOpen && !thinkOpen && sideOpen && sideViews[sideOpen] ? sideViews[sideOpen] : null;
  const side = assistantOpen && assistant ? assistant.view : (thinkOpen && thinkView ? thinkView : (sideApp ? sideApp.view : null));
  const want = thinkOpen && !assistantOpen ? THINK_W : (sideApp ? SIDE_APPS[sideOpen].width : ASSIST_W);
  const panel = !full && side ? Math.min(Math.round(want * uiScale()), Math.max(0, w - x - 320)) : 0;
  // The page is a rounded card on Yard's frame, with a small gap around it.
  const gap = full ? 0 : Math.round(CARD_GAP * uiScale());
  const radius = full ? 0 : Math.round(CARD_RADIUS * uiScale());
  const pageW = Math.max(0, w - x - panel - gap - (panel ? gap : 0));
  const pageH = Math.max(0, h - y - gap);
  lastPageArea = { x, y, w: pageW, h: pageH };
  const s = uiScale();
  // Private tabs behind the PIN: show the lock screen in their place.
  if (privateLocked(active)) {
    for (const t of [active, tabs.find((x) => x.id === splitPartner(active.id))]) {
      if (t && t.view) { try { win.contentView.removeChildView(t.view); } catch (_) { /* not attached */ } }
    }
    const lv = ensurePrivateLockView();
    lv.setBounds({ x, y, width: pageW, height: pageH });
    try { lv.setBorderRadius(radius); } catch (_) { /* older Electron */ }
    win.contentView.addChildView(lv);
  } else {
    hidePrivateLock();
    if (active.view && !active.sleep) attachView(active.view);
  }
  // Side by Side: the two tabs share the page area, with a divider between them.
  const partner = !full && !privateLocked(active) ? tabs.find((t) => t.id === splitPartner(active.id)) : null;
  let splitStage = null;
  if (partner && isLive(partner)) {
    const left = tabs.find((t) => t.id === split.a);
    const right = tabs.find((t) => t.id === split.b);
    const div = Math.round(SPLIT_GAP * uiScale());
    const v = !!split.vertical; // top and bottom
    const size = v ? pageH : pageW;
    const first = Math.round((size - div) * split.ratio);
    const second = Math.max(0, size - div - first);
    const ra = v ? { x, y, width: pageW, height: first } : { x, y, width: first, height: pageH };
    const rb = v ? { x, y: y + first + div, width: pageW, height: second } : { x: x + first + div, y, width: second, height: pageH };
    const rd = v ? { x, y: y + first, width: pageW, height: div } : { x: x + first, y, width: div, height: pageH };
    left.view.setBounds(ra);
    right.view.setBounds(rb);
    for (const t of [left, right]) { try { t.view.setBorderRadius(radius); } catch (_) { /* older Electron */ } attachView(t.view); }
    splitArea = { x, y, w: pageW, h: pageH, div };
    const css = (r) => ({ x: r.x / s, y: r.y / s, w: r.width / s, h: r.height / s });
    splitStage = { a: css(ra), b: css(rb), divider: css(rd), vertical: v, active: active.id === split.a ? 'a' : 'b' };
  } else if (!privateLocked(active)) {
    if (split && inSplit(active.id)) { const p = tabs.find((t) => t.id === splitPartner(active.id)); if (p && p.view) { try { win.contentView.removeChildView(p.view); } catch (_) { /* not attached */ } } }
    active.view.setBounds({ x, y, width: pageW, height: pageH });
    try { active.view.setBorderRadius(radius); } catch (_) { /* older Electron */ }
  }
  const stage = full ? null : {
    page: splitStage ? null : { x: x / s, y: y / s, w: pageW / s, h: pageH / s },
    split: splitStage,
    panel: panel ? { x: (w - panel - gap) / s, y: y / s, w: panel / s, h: pageH / s } : null,
  };
  const key = JSON.stringify(stage);
  if (key !== lastStage && !win.webContents.isDestroyed()) { lastStage = key; win.webContents.send('stage', stage); }
  for (const v of [assistant && assistant.view, thinkView, ...Object.values(sideViews).map((sv) => sv.view)]) {
    if (!v) continue;
    if (panel && v === side) {
      v.setBounds({ x: w - panel - gap, y, width: panel, height: pageH });
      try { v.setBorderRadius(radius); } catch (_) { /* older Electron */ }
      win.contentView.addChildView(v); // above the tab views
    } else {
      try { win.contentView.removeChildView(v); } catch (_) { /* not attached */ }
    }
  }
  if (searchOpen) layoutSearch();
  if (suggestShown && suggestView) win.contentView.addChildView(suggestView);
  if (splitShield) win.contentView.addChildView(splitShield); // the divider drag stays on top
  if (shotView) { shotView.setBounds({ x: 0, y: 0, width: w, height: h }); win.contentView.addChildView(shotView); }
  if (shotToastShown && shotToast) {
    const tw = Math.min(Math.round(480 * s), w - 24);
    const th = Math.round(84 * s);
    shotToast.setBounds({ x: Math.round((w - tw) / 2), y: h - th - Math.round(18 * s), width: tw, height: th });
    win.contentView.addChildView(shotToast);
  }
}

// -------------------------------------------------------------- history

// ---- Yard Recall: a short piece of each page's words, kept on this
// computer so a page can be found later by describing it.
let recallStore = null;
let recallSaveTimer = null;
function bankHosts() {
  const list = [];
  for (const p of Object.values(countries.PROFILES)) for (const b of p.banks || []) { try { list.push(new URL(b.url).hostname.replace(/^(www|online|republiconline)\./, '')); } catch (_) { /* skip */ } }
  const own = getSettings().bankUrl;
  if (own) { try { list.push(new URL(own).hostname.replace(/^www\./, '')); } catch (_) { /* skip */ } }
  return list;
}
function rememberPage(tab) {
  if (!recallStore || !getSettings().recall || tab.private || !isLive(tab)) return;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!recall.keepable(url, bankHosts())) return;
  setTimeout(async () => {
    if (!isLive(tab) || wc.getURL() !== url) return;
    try {
      const r = await wc.executeJavaScriptInIsolatedWorld(999, [{ code: recall.READ_PAGE }]);
      if (!r) return;
      recallStore.data[url] = { title: String(r.title || '').slice(0, 200), desc: String(r.desc || '').slice(0, 300), text: String(r.text || '').slice(0, recall.TEXT_CHARS), at: Date.now() };
      clearTimeout(recallSaveTimer);
      recallSaveTimer = setTimeout(() => { recallStore.data = recall.prune(recallStore.data); recallStore.save(); }, 4000);
    } catch (_) { /* page went away */ }
  }, 2500);
}

// Ask the AI which pages in the history match a description.
async function recallWithAi(query) {
  const d = aiData();
  const key = aiKey(d.provider);
  const model = d.models[d.provider];
  if (!key || !model || !recallStore) return null;
  const range = recall.timeRange(query);
  const since = range ? range[0] : Date.now() - 21 * 86400000;
  const until = range ? range[1] : Date.now();
  const seen = new Set();
  const list = [];
  for (const h of history.data) {
    if (list.length >= 120) break;
    if (!isWeb(h.url) || seen.has(h.url) || h.time < since || h.time > until) continue;
    seen.add(h.url);
    const p = recallStore.data[h.url] || {};
    list.push({ url: h.url, title: h.title || p.title || h.url, time: h.time, line: `${list.length + 1}. ${h.title || p.title || ''} | ${hostOfUrl(h.url)} | ${recall.when(h.time)} | ${(p.desc || p.text || '').slice(0, 140)}` });
  }
  if (!list.length) return [];
  let out = '';
  try {
    await ai.streamChat({
      provider: d.provider, key, model, maxTokens: 60, fetchFn: net.fetch,
      system: 'You help someone find a web page they visited before. You get a numbered list of pages from their browsing history (title | site | when | a few words from the page). Reply with only the numbers of the pages that match what they describe, best match first, at most 5, separated by commas. If none match, reply NONE.',
      messages: [{ role: 'user', content: `I'm looking for: ${query}\n\nMy history:\n${list.map((x) => x.line).join('\n')}` }],
      onText: (t) => { out += t; },
    });
  } catch (_) { return null; }
  const nums = [...new Set((out.match(/\d+/g) || []).map(Number))].filter((n) => n >= 1 && n <= list.length).slice(0, 5);
  return nums.map((n) => list[n - 1]);
}

function addHistory(url, title) {
  if (!history) return;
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

// ------------------------------------------------------------ downloads

function uniqueName(dir, filename) {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext) || 'download';
  let name = base + ext;
  for (let n = 1; fs.existsSync(path.join(dir, name)); n += 1) name = `${base} (${n})${ext}`;
  return name;
}

function setupDownloads() {
  // Anything still "in progress" from a previous run did not finish.
  for (const d of downloads.data) if (d.state === 'progressing') d.state = 'interrupted';
  wireDownloads(session.defaultSession, false);
}

// Private tabs' downloads are listed until the private tabs close, and never written down.
let privateDownloads = [];
const downloadItems = new Map(); // id -> the running download
const allDownloads = () => [...privateDownloads, ...downloads.data].sort((a, b) => b.time - a.time);

function wireDownloads(ses, priv) {
  ses.on('will-download', (_e, item, from) => {
    // A tab opened only to fetch a file would stay behind empty: close it.
    const empty = from && tabs.find((t) => isLive(t) && t.view.webContents === from && !from.getURL() && tabs.length > 1);
    if (empty) setTimeout(() => closeTab(empty.id), 50);
    const dir = app.getPath('downloads');
    const name = uniqueName(dir, item.getFilename());
    const full = path.join(dir, name);
    item.setSavePath(full);

    downloadCounter += 1;
    const rec = {
      id: `${Date.now()}-${downloadCounter}`,
      name,
      url: item.getURL(),
      path: full,
      state: 'progressing',
      received: 0,
      total: item.getTotalBytes(),
      time: Date.now(),
    };
    if (priv) privateDownloads.unshift(rec);
    else { downloads.data.unshift(rec); downloads.save(); }
    downloadItems.set(rec.id, item);
    push();

    let lastPush = 0;
    item.on('updated', (_ev, state) => {
      rec.received = item.getReceivedBytes();
      rec.total = item.getTotalBytes();
      rec.state = state === 'interrupted' ? 'interrupted' : 'progressing';
      rec.paused = item.isPaused();
      if (Date.now() - lastPush > 700) {
        lastPush = Date.now();
        push();
      }
    });
    item.once('done', (_ev, state) => {
      rec.received = item.getReceivedBytes();
      rec.total = item.getTotalBytes();
      rec.state = state; // completed, cancelled or interrupted
      rec.paused = false;
      downloadItems.delete(rec.id);
      if (!priv) downloads.save();
      push();
    });
  });
}

const findDownload = (id) => allDownloads().find((d) => d.id === id);
function controlDownload(id, what) {
  const d = findDownload(id);
  const item = downloadItems.get(id);
  if (!d) return;
  if (what === 'retry') {
    const t = activeTab();
    if (d.state !== 'progressing' && isWeb(d.url) && t && isLive(t)) t.view.webContents.session.downloadURL(d.url);
  } else if (item) {
    if (what === 'cancel') item.cancel();
    else if (what === 'pause') item.pause();
    else if (what === 'resume' && item.canResume()) item.resume();
    d.paused = item.isPaused();
    if (item.getState && item.getState() === 'interrupted') d.state = 'interrupted';
  }
  push();
}
// Is the downloaded file still there? If the same name was used again since, the
// file belongs to the newer download, not this one.
function hasFile(d) {
  if (!d || d.state !== 'completed' || !d.path) return false;
  const newest = allDownloads().find((x) => x.path === d.path && x.state !== 'cancelled');
  return (!newest || newest.id === d.id) && fs.existsSync(d.path);
}

function forgetDownload(id) {
  privateDownloads = privateDownloads.filter((d) => d.id !== id || downloadItems.has(id));
  const i = downloads.data.findIndex((d) => d.id === id && d.state !== 'progressing');
  if (i >= 0) {
    downloads.data.splice(i, 1);
    downloads.save();
  }
  push();
}

// Moves the file to the Recycle Bin (never deleted for good) and takes it off the list.
async function deleteDownload(id) {
  const d = findDownload(id);
  if (!d || !hasFile(d)) return 'missing';
  try { await shell.trashItem(path.normalize(d.path)); } catch (_) { return 'failed'; }
  forgetDownload(id);
  return 'deleted';
}

function openDownload(id) {
  const d = findDownload(id);
  if (!d || d.state !== 'completed' || !fs.existsSync(d.path)) return false;
  // Programs and scripts are never launched from the browser, only shown in their folder.
  if (RISKY_EXTENSIONS.has(path.extname(d.path).toLowerCase())) {
    shell.showItemInFolder(d.path);
    return false;
  }
  shell.openPath(d.path);
  return true;
}

// Downloaded files whose names match what was typed ("my downloaded pdf",
// "invoice", "/downloads tiles").
const FILE_WORDS = { pdf: ['.pdf'], document: ['.pdf', '.doc', '.docx', '.odt', '.rtf', '.txt'], doc: ['.doc', '.docx'], word: ['.doc', '.docx'],
  spreadsheet: ['.xls', '.xlsx', '.csv', '.ods'], excel: ['.xls', '.xlsx', '.csv'], photo: ['.jpg', '.jpeg', '.png', '.heic', '.webp'],
  picture: ['.jpg', '.jpeg', '.png', '.heic', '.webp', '.gif'], image: ['.jpg', '.jpeg', '.png', '.heic', '.webp', '.gif', '.svg'],
  video: ['.mp4', '.mov', '.mkv', '.webm'], music: ['.mp3', '.m4a', '.wav'], zip: ['.zip', '.rar', '.7z'] };
function downloadMatches(text, limit = 3) {
  const t = String(text || '').toLowerCase();
  const mentions = /\bdownload(s|ed)?\b|\bfile\b/.test(t);
  const kinds = Object.keys(FILE_WORDS).filter((k) => new RegExp(`\\b${k}s?\\b`).test(t));
  const exts = kinds.flatMap((k) => FILE_WORDS[k]);
  const ws = t.replace(/[^a-z0-9.]+/g, ' ').split(' ').filter((w) => w.length > 2 && !/^(the|and|for|find|my|downloaded|downloads?|files?|where|that|this|from|with|open|show|last|yesterday|today|week)$/.test(w) && !FILE_WORDS[w] && !FILE_WORDS[w.replace(/s$/, '')]);
  if (!mentions && !ws.length) return [];
  const out = [];
  for (const d of downloads.data) {
    if (d.state !== 'completed') continue;
    const name = String(d.name || '').toLowerCase();
    if (exts.length && !exts.some((e) => name.endsWith(e))) continue;
    const hit = ws.filter((w) => name.includes(w)).length;
    if (ws.length ? hit < Math.ceil(ws.length * 0.6) : !(mentions && (exts.length || out.length < limit))) continue;
    if (!mentions && !exts.length && ws.length && hit < ws.length) continue;
    out.push(d);
    if (out.length >= limit) break;
  }
  return out;
}

// ----------------------------------------------------------------- tabs

function wire(tab) {
  const wc = tab.view.webContents;

  wc.on('page-title-updated', (_e, title) => {
    if (!tab.private) recordTitle(wc.getURL(), title);
    push();
  });
  wc.on('page-favicon-updated', (_e, icons) => {
    tab.favicon = icons && icons[0] ? icons[0] : '';
    const h = hostKey(wc.getURL());
    if (!tab.private && h && tab.favicon && bookmarkHosts().has(h)) queueIcon(h, tab.favicon, true);
    push();
  });
  wc.on('did-start-loading', push);
  wc.on('did-stop-loading', () => {
    const url = wc.getURL();
    // Many sites never announce an icon; most still have /favicon.ico.
    if (!tab.favicon && isWeb(url)) tab.favicon = `${originOf(url)}/favicon.ico`;
    push();
  });
  wc.on('zoom-changed', (_e, direction) => { if (tab === activeTab()) zoom(direction === 'in' ? 1 : -1); });
  wireConnectionErrors(wc);
  wc.on('did-start-navigation', (details) => {
    // Web pages without their own background should be white, not Yard's dark.
    if (details.isMainFrame && !details.isSameDocument) {
      tab.view.setBackgroundColor(isInternal(details.url) ? '#0B0E16' : '#ffffff');
    }
  });
  wc.on('did-navigate', (_e, url) => {
    // Keep the icon while moving around the same site; clear it for a new site.
    if (!tab.favicon || originOf(tab.favicon) !== originOf(url)) tab.favicon = '';
    applyZoom(wc);
    if (isWeb(url) && !tab.private) addHistory(url, wc.getTitle());
    clearSitePrompts(tab);
    if (fillTarget === wc) hideFill(true);
    if (tab.translate && tab.translate.run) tab.translate.run.cancelled = true;
    tab.translate = null;
    maybeOfferSave(tab);
    push();
  });
  wc.on('did-navigate-in-page', (_e, _url, isMainFrame) => {
    if (isMainFrame) maybeOfferSave(tab);
    if (isMainFrame) push();
  });
  wc.on('found-in-page', (_e, r) => {
    if (!tab.find) return;
    tab.find.total = r.matches;
    tab.find.active = r.activeMatchOrdinal;
    if (tab === activeTab()) push();
  });
  // Pointing at a link warms up a connection to its site, so it opens faster.
  wc.on('update-target-url', (_e, url) => preconnect(wc.session, url));

  // Yard's own pages get the current settings as soon as they load.
  wc.on('did-finish-load', () => {
    if (isInternal(wc.getURL())) wc.send('settings', settingsPayload());
    else if (isWeb(wc.getURL())) { detectLanguage(tab); rememberPage(tab); }
  });

  // Links that ask for a new window open as a new tab instead.
  wc.setWindowOpenHandler(({ url, disposition }) => {
    // "Sign in with Google / Apple / Microsoft" and payment pop-ups need a
    // real pop-up window that stays linked to the page that opened it, or
    // the sign-in can't report back. Everything else opens as a tab.
    if (neterrors.appFor(url)) { openInApp(wc, url); return { action: 'deny' }; }
    if (!(isWeb(url) || url === 'about:blank')) return { action: 'deny' };
    if (!popupAllowed(tab, wc)) { popupBlocked(tab, url); return { action: 'deny' }; }
    if (disposition === 'new-window') {
      return { action: 'allow', overrideBrowserWindowOptions: popupOptions(tab) };
    }
    if (isWeb(url)) createTab(url, disposition !== 'background-tab', { private: tab.private });
    return { action: 'deny' };
  });
  wc.on('did-create-window', (child) => wirePopup(child, tab));

  // Pages may only navigate to the web or to Yard's own pages, never to
  // local files or other schemes.
  const guard = (e, url) => {
    if (isWeb(url) || isInternal(url)) return;
    e.preventDefault();
    openInApp(wc, url);
  };
  wireManners(wc);
  wc.on('input-event', (_e, input) => { if (/^(mouseDown|mouseUp|rawKeyDown|keyDown|touchStart|touchEnd|gestureTap)$/.test(input.type)) tab.touched = Date.now(); });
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
        { label: 'Open link in new tab', click: () => createTab(p.linkURL, true, { private: tab.private }) },
        { label: inSplit(tab.id) ? 'Open link on the other side' : 'Open link side by side', click: () => openOnOtherSide(tab, p.linkURL) },
        ...(tab.private ? [] : [{ label: 'Open link in private tab', click: () => createTab(p.linkURL, true, { private: true }) }]),
        { label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) },
        { label: 'Save link as a file', click: () => wc.downloadURL(p.linkURL) },
        { type: 'separator' },
      );
    }
    if (p.mediaType === 'image' && p.srcURL) {
      const webImage = isWeb(p.srcURL);
      items.push(
        ...(webImage ? [{ label: 'Open image in new tab', click: () => createTab(p.srcURL, true, { private: tab.private }) }] : []),
        { label: 'Save image', click: () => wc.downloadURL(p.srcURL) },
        { label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) },
        ...(webImage ? [{ label: 'Copy image address', click: () => clipboard.writeText(p.srcURL) }] : []),
        { type: 'separator' },
      );
    }
    const picked = String(p.selectionText || '').trim();
    if (p.isEditable) {
      if (p.misspelledWord) {
        items.push(
          ...(p.dictionarySuggestions.length ? p.dictionarySuggestions.slice(0, 5).map((w) => ({ label: w, click: () => wc.replaceMisspelling(w) })) : [{ label: 'No spelling suggestions', enabled: false }]),
          { label: 'Add to dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) },
          { type: 'separator' },
        );
      }
      items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
      if (picked) items.push({ type: 'separator' }, ...shortcutMenuItems(tab, picked));
    } else if (picked) {
      const short = picked.replace(/\s+/g, ' ').slice(0, 200);
      items.push(
        { role: 'copy' },
        { label: `Search for “${short.length > 28 ? `${short.slice(0, 28)}…` : short}”`.replace(/&/g, '&&'), click: () => createTab(searchUrl(short, getSettings().searchEngine), true, { private: tab.private }) },
        { type: 'separator' },
        ...shortcutMenuItems(tab, picked),
      );
    } else {
      items.push(
        {
          label: 'Back',
          enabled: wc.navigationHistory.canGoBack(),
          click: () => goBack(wc),
        },
        {
          label: 'Forward',
          enabled: wc.navigationHistory.canGoForward(),
          click: () => wc.navigationHistory.goForward(),
        },
        { label: 'Reload', click: () => reloadPage(wc) },
        ...(isWeb(wc.getURL()) ? [{ label: tab.translate && tab.translate.state === 'done' ? 'Show original' : 'Translate to English',
          click: () => (tab.translate && tab.translate.state === 'done' ? showOriginal(tab) : translatePage(tab)) }] : []),
        { label: 'Take a screenshot', click: () => { if (tab.id !== activeId) activateTab(tab.id); quickShot(); } },
        { label: 'Screenshot and mark up…', click: () => { if (tab.id !== activeId) activateTab(tab.id); openScreenshot('visible'); } },
        ...(isWeb(wc.getURL()) ? [{ label: 'Think it through', click: () => { if (tab.id !== activeId) activateTab(tab.id); toggleThink(true); } }] : []),
      );
    }
    const extItems = exts && !tab.private ? exts.contextItems(wc, p) : [];
    if (extItems.length) items.push({ type: 'separator' }, ...extItems);
    items.push({ type: 'separator' }, {
      label: 'Inspect',
      click: () => wc.inspectElement(p.x, p.y),
    });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
}

// ------------------------------------------------------------- pop-ups

// A pop-up or new tab is let through when the person has just clicked or typed
// on the page (one for each click), or has allowed pop-ups for the site.
function popupAllowed(tab, wc) {
  const origin = secureOrigin(wc.getURL());
  if (origin && siteDecision(tab, origin, ['popups']) === 'allow') return true;
  // Clicks inside an embedded frame from another site (a "Sign in with Google" or
  // PayPal button) aren't reported, but the frame gets the focus: allow one at a time.
  const frame = wc.focusedFrame;
  if (frame && frame !== wc.mainFrame && Date.now() - (tab.framePopup || 0) > 3000) { tab.framePopup = Date.now(); return true; }
  if (!tab.touched || Date.now() - tab.touched > 5000) return false;
  tab.touched = 0;
  return true;
}

function popupBlocked(tab, url) {
  const origin = secureOrigin(tab.view.webContents.getURL());
  if (!origin || siteDecision(tab, origin, ['popups']) === 'block') return;
  if (tab.permPrompt || !isWeb(url)) return; // one question at a time
  askPermission(tab, origin, ['popups'], (ok) => { if (ok) createTab(url, true, { private: tab.private }); });
}

// Links that belong to another app: email, phone, WhatsApp, Zoom ...
let lastApp = 0;
async function openInApp(wc, url) {
  const to = neterrors.appFor(url);
  if (!to || !win || Date.now() - lastApp < 1200) return;
  lastApp = Date.now();
  if (to.scheme !== 'mailto') {
    const from = hostOf(wc.getURL()) || 'This page';
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Open', 'Cancel'], defaultId: 0, cancelId: 1,
      message: `Open ${to.name}?`, detail: `${from} wants to open ${to.name}.`,
    }).catch(() => ({ response: 1 }));
    lastApp = Date.now();
    if (response !== 0) return;
  }
  shell.openExternal(url).catch(() => {
    if (win) dialog.showMessageBox(win, { type: 'info', buttons: ['OK'], message: `Yard couldn’t open ${to.name}.`, detail: 'There may be no app for this on your computer.' }).catch(() => {});
  });
}

// Pages that ask "leave without saving?" and pages that stop responding.
function wireManners(wc) {
  wc.on('will-prevent-unload', (e) => {
    wc.yardAskedLeave = Date.now();
    const parent = BrowserWindow.fromWebContents(wc) || win;
    const response = dialog.showMessageBoxSync(parent, {
      type: 'question', buttons: ['Leave', 'Stay'], defaultId: 1, cancelId: 1,
      message: 'Leave this page?', detail: 'What you typed or changed may not be saved.',
    });
    wc.yardLeaving = response === 0;
    if (response === 0) e.preventDefault(); // go ahead
  });
  let asking = null;
  wc.on('unresponsive', async () => {
    const tab = tabOf(wc);
    if (asking || !win || (tab && tab !== activeTab())) return;
    asking = new AbortController();
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Wait', 'Reload the page'], defaultId: 0, cancelId: 0, signal: asking.signal,
      message: 'This page isn’t responding', detail: 'You can wait for it, or reload it. The rest of Yard still works.',
    }).catch(() => ({ response: 0 }));
    asking = null;
    if (response === 1 && !wc.isDestroyed()) wc.forcefullyCrashRenderer(); // it loads again by itself
  });
  wc.on('responsive', () => { if (asking) asking.abort(); });
}

// Closing a tab by hand: a page with unsaved work may ask first.
function askCloseTab(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  if (!isLive(tab) || !isWeb(tab.view.webContents.getURL())) { closeTab(id); return; }
  if (tab.closing) return;
  const wc = tab.view.webContents;
  tab.closing = true;
  tab.lastEntry = sessionEntry(tab);
  const done = () => { clearTimeout(timer); if (tabs.includes(tab)) closeTab(id); };
  wc.once('destroyed', done);
  const started = Date.now();
  // A frozen page can't answer: close it anyway.
  const timer = setTimeout(() => {
    tab.closing = false;
    if (wc.yardAskedLeave >= started) {
      if (!wc.yardLeaving && !wc.isDestroyed()) wc.removeListener('destroyed', done); // they chose to stay
      return;
    }
    done();
  }, 1500);
  wc.close({ waitForBeforeUnload: true });
}

function popupOptions(tab) {
  return {
    width: 520,
    height: 680,
    parent: win || undefined,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    title: 'Yard Browser',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      safeDialogs: true,
      ...(tab.private ? { partition: PRIVATE_PARTITION } : {}),
    },
  };
}

function wirePopup(child, tab) {
  child.setMenuBarVisibility(false);
  const wc = child.webContents;
  wireManners(wc);
  // The site's name stays in the title, so a pop-up can't pose as another site.
  const showTitle = () => { if (!child.isDestroyed()) { const h = hostOf(wc.getURL()); child.setTitle(h ? `${h} – ${wc.getTitle()}` : 'Yard Browser'); } };
  wc.on('page-title-updated', (e) => { e.preventDefault(); showTitle(); });
  child.on('page-title-updated', (e) => e.preventDefault());
  wc.on('did-navigate', showTitle);
  const guard = (e, url) => { if (!isWeb(url)) { e.preventDefault(); openInApp(wc, url); } };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
  wireConnectionErrors(wc);
  // Links in the pop-up that want yet another window open as tabs.
  wc.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) createTab(url, true, { private: tab.private });
    return { action: 'deny' };
  });
}

// ---- dark websites
// Yard's dark theme tells websites dark is wanted, but only sites with their
// own dark design (Outlook, Google, YouTube ...) follow. With "Dark websites
// too" on, the engine darkens every other site as well, the same way
// Chrome's and Edge's "auto dark mode" do. It follows Yard's theme at once:
// switch Yard to light and sites go back to normal.
const wantDarkSites = () => !!getSettings().darkWebsites && nativeTheme.shouldUseDarkColors;

// Sites the person chose to keep in their own colours (from a private tab: until Yard closes).
const lightForNow = new Set();
const keepsLight = (url) => {
  const site = isWeb(url) ? siteOf(hostOf(url)) : '';
  return !!site && (lightForNow.has(site) || (settingsStore.data.lightSites || []).includes(site));
};

function toggleKeepLight() {
  const tab = activeTab();
  if (!tab || !isLive(tab)) return;
  const url = tab.view.webContents.getURL();
  const site = isWeb(url) ? siteOf(hostOf(url)) : '';
  if (!site) return;
  const saved = settingsStore.data.lightSites || [];
  if (keepsLight(url)) {
    lightForNow.delete(site);
    if (saved.includes(site)) { settingsStore.data.lightSites = saved.filter((x) => x !== site); settingsStore.save(); }
  } else if (tab.private) lightForNow.add(site);
  else { settingsStore.data.lightSites = [...saved, site].slice(-300); settingsStore.save(); }
  applyDarkSitesAll();
}

// Product photos under a tint, see src/darkpics.js.
const darkPics = new WeakMap(); // page -> the key of the style put in it
function fixDarkPictures(wc) {
  if (wc.isDestroyed() || !isWeb(wc.getURL()) || !wantDarkSites() || keepsLight(wc.getURL())) return;
  if (!darkPics.has(wc)) {
    darkPics.set(wc, null);
    wc.insertCSS(darkpics.CSS).then((key) => { if (darkPics.has(wc)) darkPics.set(wc, key); }).catch(() => {});
  }
  wc.executeJavaScriptInIsolatedWorld(1997, [{ code: darkpics.SCRIPT }]).catch(() => {});
}

const darkWired = new WeakSet();
function applyDarkSites(wc) {
  if (!wc || wc.isDestroyed()) return;
  const on = wantDarkSites() && !keepsLight(wc.getURL());
  if (!darkWired.has(wc)) {
    darkWired.add(wc);
    wc.on('did-navigate', () => { darkPics.delete(wc); applyDarkSites(wc); });
    wc.on('dom-ready', () => fixDarkPictures(wc));
  }
  if (on) { if (!wc.isLoadingMainFrame()) fixDarkPictures(wc); }
  else if (darkPics.get(wc)) { wc.removeInsertedCSS(darkPics.get(wc)).catch(() => {}); darkPics.delete(wc); }
  const dbg = wc.debugger;
  try {
    if (!dbg.isAttached()) {
      if (!on) return;
      dbg.attach('1.3');
    }
    dbg.sendCommand('Emulation.setAutoDarkModeOverride', on ? { enabled: true } : {}).catch(() => {});
  } catch (_) { /* another debugger holds it: leave the site as it is */ }
}

function applyDarkSitesAll() {
  for (const t of tabs) if (t.view) applyDarkSites(t.view.webContents);
  for (const v of Object.values(sideViews)) if (v && v.view) applyDarkSites(v.view.webContents);
}

function makeView(tab) {
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
      safeDialogs: true, // a page that keeps popping up messages can be silenced
      ...(tab.private ? { partition: PRIVATE_PARTITION } : {}),
    },
  });
  tab.view = view;
  // A page that crashes loads again once by itself, instead of staying blank.
  view.webContents.on('render-process-gone', (_e, d) => {
    if (!d || d.reason === 'clean-exit') return;
    const now = Date.now();
    if (tab.crashAt && now - tab.crashAt < 30000) { // crashed again straight away: say so
      const at = view.webContents.getURL();
      setTimeout(() => { try { if (!view.webContents.isDestroyed() && isWeb(at)) showInsecurePage(view.webContents, at, 'net-crash'); } catch (_) { /* closed */ } }, 300);
      return;
    }
    tab.crashAt = now;
    setTimeout(() => { try { if (!view.webContents.isDestroyed()) view.webContents.reload(); } catch (_) { /* closed */ } }, 300);
  });
  // Side by Side: clicking into the other page makes it the active tab.
  view.webContents.on('focus', () => {
    if (inSplit(tab.id) && activeId !== tab.id) { activeId = tab.id; tab.lastActive = Date.now(); layout(); push(); }
  });
  wire(tab);
  applyDarkSites(view.webContents);
  if (exts && !tab.private) exts.addTab(view.webContents);
  return view;
}

// opts.private: a private tab (nothing saved). opts.sleep: a tab that is
// listed but not loaded until it is opened (used when restoring tabs).
function createTab(url = NEWTAB_URL, activate = true, opts = {}) {
  if (opts.private && (workOn() || (schoolPolicy && !schoolPolicy.privateTabs))) opts = { ...opts, private: false };
  const tab = { id: nextId++, view: null, favicon: '', private: !!opts.private, lastActive: Date.now() };
  if (tab.private) setupPrivateSession();
  tabs.push(tab);
  if (opts.sleep && !activate) {
    tab.sleep = { url, title: opts.sleep.title || '', entries: opts.sleep.entries || null, index: opts.sleep.index };
    push();
    return tab;
  }
  const view = makeView(tab);
  view.setBackgroundColor(isInternal(url) ? '#0B0E16' : '#ffffff');
  if (opts.sleep && opts.sleep.entries) restoreHistory(tab, opts.sleep.entries, opts.sleep.index, url);
  else view.webContents.loadURL(url).catch(() => {});
  if (activate) activateTab(tab.id);
  else push();
  return tab;
}

// Brings back a tab's back/forward list and opens its current page.
function restoreHistory(tab, entries, index, url) {
  const wc = tab.view.webContents;
  const nh = wc.navigationHistory;
  const list = (entries || []).filter((e) => e && (isWeb(e.url) || isInternal(e.url)));
  if (typeof nh.restore === 'function' && list.length === entries.length && index >= 0 && index < list.length) {
    Promise.resolve()
      .then(() => nh.restore({ entries: list, index }))
      .catch(() => { if (!wc.isDestroyed()) wc.loadURL(url).catch(() => {}); });
  } else {
    wc.loadURL(url).catch(() => {});
  }
}

// ------------------------------------------------------- sleeping tabs

// A tab left alone for 30 minutes gives its memory back. It wakes, with its
// back/forward list and form contents, when it is opened again.
function sleepTab(tab) {
  if (tab.sleep || tab.id === activeId || inSplit(tab.id) || !isLive(tab)) return false;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url) || wc.isLoading() || wc.isCurrentlyAudible() || wc.isDevToolsOpened()
    || tab.permPrompt || tab.sharePrompt || tab.pwPrompt) return false;
  const nh = wc.navigationHistory;
  let entries = null;
  try { entries = nh.getAllEntries(); } catch (_) { /* older engine */ }
  tab.sleep = { url, title: wc.getTitle(), entries, index: nh.getActiveIndex() };
  tab.find = null;
  try { win.contentView.removeChildView(tab.view); } catch (_) { /* not attached */ }
  wc.close();
  push();
  return true;
}

function wakeTab(tab) {
  if (!tab.sleep) return;
  const s = tab.sleep;
  tab.sleep = null;
  const view = makeView(tab);
  view.setBackgroundColor(isInternal(s.url) ? '#0B0E16' : '#ffffff');
  if (s.entries) restoreHistory(tab, s.entries, s.index, s.url);
  else view.webContents.loadURL(s.url).catch(() => {});
}

function sleepIdleTabs() {
  if (!getSettings().sleepTabs) return;
  const now = Date.now();
  for (const t of tabs) if (t.id !== activeId && now - (t.lastActive || now) > SLEEP_AFTER_MS) sleepTab(t);
}

// ------------------------------------------------------- private tabs

let privateReady = false;
function setupPrivateSession() {
  if (privateReady) return;
  privateReady = true;
  const ses = session.fromPartition(PRIVATE_PARTITION);
  hardenSession(ses);
  wireDownloads(ses, true);
}

// When the last private tab closes, everything it stored goes.
function clearPrivateIfDone() {
  if (!privateReady || tabs.some((t) => t.private)) return;
  const ses = session.fromPartition(PRIVATE_PARTITION);
  ses.clearStorageData().catch(() => {});
  ses.clearCache().catch(() => {});
  ses.clearAuthCache().catch(() => {});
  privatePerms.store.data = {};
  privateDownloads = privateDownloads.filter((d) => downloadItems.has(d.id));
}

// ------------------------------------------------------------ preloading

const warmed = new Map(); // origin -> time
function preconnect(ses, url) {
  if (!isWeb(url) || !ses) return;
  let origin;
  try { origin = new URL(url).origin; } catch (_) { return; }
  const now = Date.now();
  if (now - (warmed.get(origin) || 0) < 60000) return;
  warmed.set(origin, now);
  if (warmed.size > 200) warmed.delete(warmed.keys().next().value);
  try { ses.preconnect({ url: origin, numSockets: 1 }); } catch (_) { /* best effort */ }
}

// ------------------------------------------------------- closed tabs

function reopenClosedTab() {
  const last = closedTabs.pop();
  if (!last) return;
  createTab(last.url, true, last.entries ? { sleep: { title: last.title, entries: last.entries, index: last.index } } : {});
}

// ---------------------------------------------------- restoring tabs

function sessionEntry(t) {
  if (t.private) return null;
  let url;
  let title;
  let entries = null;
  let index = -1;
  if (t.sleep) {
    ({ url, title, entries, index } = t.sleep);
  } else if (isLive(t)) {
    const wc = t.view.webContents;
    url = wc.getURL();
    title = wc.getTitle();
    try { entries = wc.navigationHistory.getAllEntries(); } catch (_) { /* older engine */ }
    index = wc.navigationHistory.getActiveIndex();
  } else {
    return null;
  }
  const failed = troubleUrl(url);
  if (failed) return { url: failed, title: hostOf(failed), entries: null, index: -1 };
  const page = pageNameOf(url);
  if (page === 'insecure') return null;
  if (page) return { page };
  if (!isWeb(url)) return null;
  return trimEntries({ url, title, entries, index });
}

// Keep a tab's back/forward list short for the saved file.
function trimEntries(e) {
  const out = { url: e.url, title: e.title || '' };
  if (!Array.isArray(e.entries) || !(e.index >= 0)) return out;
  const start = Math.max(0, e.index - 15);
  const slice = e.entries.slice(start, e.index + 6).map((x) => ({ url: x.url, title: x.title || '' }));
  const index = e.index - start;
  if (slice.every((x) => isWeb(x.url) || isInternal(x.url)) && slice[index] && slice[index].url === e.url) {
    out.entries = slice;
    out.index = index;
  }
  return out;
}

function saveSession() {
  if (!sessionStore || sessionLocked || !tabs.length) return;
  const list = [];
  let active = 0;
  const at = {};
  for (const t of tabs) {
    const e = sessionEntry(t);
    if (!e) continue;
    if (t.id === activeId) active = list.length;
    at[t.id] = list.length;
    list.push(e);
  }
  // Side by Side comes back after a restart too.
  const pair = split && at[split.a] != null && at[split.b] != null
    ? { a: at[split.a], b: at[split.b], ratio: split.ratio, vertical: !!split.vertical } : null;
  sessionStore.data = { tabs: list, active, split: pair };
  sessionStore.save();
}

function saveSessionSoon() {
  if (!sessionStore || sessionLocked) return;
  clearTimeout(sessionTimer);
  sessionTimer = setTimeout(saveSession, 1500);
}

// "Continue where you left off": the last tabs come back. Only the one
// that was showing loads now; the others load when opened.
function restoreSession() {
  const saved = sessionStore && sessionStore.data;
  const list = saved && Array.isArray(saved.tabs) ? saved.tabs.slice(0, 60) : [];
  if (!getSettings().restoreTabs || !list.length) return false;
  const active = Math.min(Math.max(0, saved.active | 0), list.length - 1);
  let created = 0;
  const made = {};
  list.forEach((e, i) => {
    if (!e) return;
    const url = e.page && PAGES[e.page] ? pageUrl(e.page) : e.url;
    if (!isWeb(url) && !isInternal(url)) return;
    made[i] = createTab(url, i === active, { sleep: { title: e.title, entries: Array.isArray(e.entries) ? e.entries : null, index: e.index } });
    created += 1;
  });
  if (created && !activeTab()) activateTab(tabs[0].id);
  const sp = saved.split;
  if (sp && made[sp.a] && made[sp.b] && (sp.a === active || sp.b === active)) {
    for (const t of [made[sp.a], made[sp.b]]) if (t.sleep) wakeTab(t);
    split = { a: made[sp.a].id, b: made[sp.b].id, ratio: Math.min(0.8, Math.max(0.2, Number(sp.ratio) || 0.5)), vertical: !!sp.vertical };
    layout();
    push();
  }
  return created > 0;
}

// ------------------------------------------------------------- export

async function exportData(what) {
  if (!['bookmarks', 'passwords', 'history'].includes(what) || !win) return { ok: false };
  if (what === 'passwords') {
    if (!vault.available) return { ok: false, error: 'Passwords can’t be read on this computer.' };
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Export passwords', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Export passwords',
      message: 'Export your saved passwords?',
      detail: 'The file is not protected: anyone who can open it can read every password in it. Import it where you need it, then delete it.',
    });
    if (response !== 0) return { ok: false, cancelled: true };
  }
  const day = new Date().toISOString().slice(0, 10);
  const file = { bookmarks: `Yard bookmarks ${day}.html`, passwords: `Yard passwords ${day}.csv`, history: `Yard history ${day}.csv` }[what];
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Export',
    defaultPath: path.join(app.getPath('documents'), file),
    filters: what === 'bookmarks' ? [{ name: 'Bookmarks file', extensions: ['html'] }] : [{ name: 'CSV file', extensions: ['csv'] }],
  });
  if (canceled || !filePath) return { ok: false, cancelled: true };
  let text;
  let count;
  if (what === 'bookmarks') {
    text = exporter.bookmarksHtml(bookmarks.data);
    count = bookmarks.data.length;
  } else if (what === 'history') {
    text = exporter.historyCsv(history.data);
    count = history.data.length;
  } else {
    const items = [];
    for (const e of vault.list().entries) {
      const password = vault.reveal(e.id);
      if (password != null) items.push({ origin: e.origin, username: e.username, password });
    }
    text = exporter.passwordsCsv(items);
    count = items.length;
  }
  try {
    fs.writeFileSync(filePath, text, { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    return { ok: false, error: 'Couldn’t save the file there.' };
  }
  return { ok: true, count, file: path.basename(filePath) };
}

// ------------------------------------------------------------ work mode

function bankSite() {
  const s = getSettings();
  const b = s.bank === 'custom' ? { url: s.bankUrl } : here().banks.find((x) => x.id === s.bank);
  if (!b || !b.url) return '';
  try { return new URL(b.url).hostname.replace(/^(www|online|republiconline)\./, ''); } catch (_) { return ''; }
}
function suggestedWorkSites() {
  const list = ['aismartbooking.com', 'instagram.com', 'facebook.com', 'whatsapp.com'];
  if (here().wipay) list.push('wipaycaribbean.com');
  list.push('paypal.com');
  const bank = bankSite();
  if (bank && !list.includes(bank)) list.push(bank);
  return list;
}

// ------------------------------------------------------------ local news

let newsCache = { at: 0, items: [], country: '' };
// The last headlines and pictures, kept on disk so the start page shows
// them the moment Yard opens, before fresh ones arrive.
let newsStore = null;
function savedNews() {
  if (!getSettings().localNews || !newsStore) return { items: [] };
  const d = newsStore.data || {};
  if (d.country !== getSettings().country || !Array.isArray(d.items)) return { items: [] };
  const pics = {};
  for (const it of d.items) { const p = newsPics.get(it.link); if (p) pics[it.link] = p; }
  return { items: d.items, at: d.at || 0, pics };
}
function saveNews() {
  if (!newsStore || !newsCache.items.length) return;
  const pics = {};
  for (const it of newsCache.items) { const p = newsPics.get(it.link); if (p) pics[it.link] = p; }
  newsStore.data = { at: newsCache.at, country: newsCache.country, items: newsCache.items, pics };
  newsStore.save();
}
let newsLoading = null;
async function fetchFeed(src, force) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    // A refresh the person asked for checks with the news site, never a stored copy.
    const res = await net.fetch(src.url, { signal: ctrl.signal, ...(force ? { cache: 'no-cache' } : {}) });
    if (!res.ok) return { source: src.name, items: [] };
    const text = (await res.text()).slice(0, 2 * 1024 * 1024);
    return { source: src.name, items: news.parseFeed(text) };
  } catch (_) { return { source: src.name, items: [] }; } finally { clearTimeout(timer); }
}
// force: the person pressed Refresh. Headlines are fetched again unless
// they were fetched in the last 30 seconds (so the news sites aren't
// hammered by repeated clicks).
async function localNews(force) {
  if (!getSettings().localNews) return { items: [], off: true };
  const p = here();
  if (!p.news.length) return { items: [], none: true, country: p.name };
  const maxAge = force ? 30 * 1000 : 15 * 60 * 1000;
  if (newsCache.country === p.code && Date.now() - newsCache.at < maxAge && newsCache.items.length) return newsCache;
  if (!newsLoading) {
    newsLoading = Promise.all(p.news.map((src) => fetchFeed(src, force))).then((lists) => {
      const items = news.merge(lists);
      if (items.length) { newsCache = { at: Date.now(), items, country: p.code }; saveNews(); }
      return items.length ? newsCache : { items: [], at: Date.now(), failed: true };
    }).finally(() => { newsLoading = null; });
  }
  return newsLoading;
}

// Pictures for the headlines: from the feed, or else the picture the
// article shows when shared (og:image). Yard downloads and shrinks each one
// itself, so the start page only ever shows small local copies.
const newsPics = new Map(); // article link -> data URL ('' = none)
async function fetchLimited(url, maxBytes, accept) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await net.fetch(url, { signal: ctrl.signal, credentials: 'omit', headers: { accept } });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      if (size > maxBytes) { try { reader.cancel(); } catch (_) { /* done */ } break; }
    }
    return { type: res.headers.get('content-type') || '', buf: Buffer.concat(parts.map((p) => Buffer.from(p))), url: res.url || url };
  } catch (_) { return null; } finally { clearTimeout(timer); }
}
async function newsPicture(item) {
  if (newsPics.has(item.link)) return newsPics.get(item.link);
  let src = item.image || '';
  if (!src) {
    const page = await fetchLimited(item.link, 500000, 'text/html');
    if (page && /html/i.test(page.type)) src = peekLib.parse(page.buf.toString('utf8'), page.url).image;
  }
  let pic = '';
  if (/^https:\/\//i.test(src)) {
    const img = await fetchLimited(src, 4 * 1024 * 1024, 'image/jpeg,image/png,image/*');
    if (img && /^image\//i.test(img.type) && img.buf.length <= 4 * 1024 * 1024) {
      try {
        let ni = nativeImage.createFromBuffer(img.buf);
        if (!ni.isEmpty()) {
          const { width, height } = ni.getSize();
          if (width >= 120 && height >= 80) {
            if (width > 520) ni = ni.resize({ width: 520, quality: 'good' });
            pic = `data:image/jpeg;base64,${ni.toJPEG(78).toString('base64')}`;
          }
        } else if (/^image\/(webp|avif)/i.test(img.type) && img.buf.length <= 700000) {
          // A format Yard can't shrink: use it as it is when it's small.
          pic = `data:${img.type.split(';')[0].toLowerCase()};base64,${img.buf.toString('base64')}`;
        }
      } catch (_) { pic = ''; }
    }
  }
  newsPics.set(item.link, pic);
  if (newsPics.size > 60) newsPics.delete(newsPics.keys().next().value);
  return pic;
}
async function newsPictures() {
  const items = (newsCache.items || []).slice(0, 6);
  const out = {};
  await Promise.all(items.map(async (it) => { out[it.link] = await newsPicture(it); }));
  saveNews();
  return out;
}

// ------------------------------------------------------------ translate

const TRANSLATE_TO = 'en';

async function detectLanguage(tab) {
  if (!isLive(tab)) return;
  const wc = tab.view.webContents;
  let lang = '';
  try { lang = await wc.executeJavaScriptInIsolatedWorld(tr.WORLD, [{ code: tr.LANG }]); } catch (_) { return; }
  if (!lang || !/^[a-z]{2,3}$/.test(lang) || lang === TRANSLATE_TO || (tab.translate && tab.translate.state !== 'offer')) return;
  tab.translate = { state: 'offer', lang, name: tr.languageName(lang) };
  if (tab === activeTab()) push();
}

async function translatePage(tab = activeTab()) {
  if (!tab || !isLive(tab)) return;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url)) return;
  const t = tab.translate || (tab.translate = { lang: '', name: '' });
  if (t.state === 'working') return;
  if (!aiReady()) {
    Object.assign(t, { state: 'error', msg: 'Translating uses your AI. Add your AI key in Settings → AI.' });
    push();
    return;
  }
  const run = { cancelled: false };
  Object.assign(t, { state: 'working', done: 0, total: 0, msg: '', run });
  push();
  let collected;
  try { collected = await wc.executeJavaScriptInIsolatedWorld(tr.WORLD, [{ code: tr.COLLECT }]); } catch (_) { collected = null; }
  const items = collected && Array.isArray(collected.items) ? collected.items : [];
  if (!items.length) { Object.assign(t, { state: 'error', msg: 'No text to translate on this page.' }); push(); return; }
  const parts = tr.batches(items);
  t.total = parts.length;
  const d = aiData();
  const key = aiKey(d.provider);
  const model = d.models[d.provider];
  const target = tr.languageName(TRANSLATE_TO);
  let failed = 0;
  const worker = async () => {
    while (parts.length && !run.cancelled) {
      const part = parts.shift();
      let reply = '';
      try {
        await ai.streamChat({
          provider: d.provider, key, model, system: tr.prompt(target),
          messages: [{ role: 'user', content: JSON.stringify(part.items) }],
          onText: (x) => { reply += x; }, fetchFn: net.fetch,
        });
      } catch (err) {
        failed += 1;
        if (err instanceof ai.AiError) t.msg = err.message;
      }
      const out = tr.parseReply(reply, part.items.length);
      if (out && !run.cancelled && !wc.isDestroyed() && wc.getURL() === url) {
        try { await wc.executeJavaScriptInIsolatedWorld(tr.WORLD, [{ code: tr.applyScript(part.start, out) }]); } catch (_) { failed += 1; }
      } else if (!out) failed += 1;
      t.done += 1;
      if (tab === activeTab()) push();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (run.cancelled || tab.translate !== t) return;
  t.run = null;
  if (failed >= t.total) Object.assign(t, { state: 'error', msg: t.msg || 'The translation didn’t work. Try again.' });
  else Object.assign(t, { state: 'done', msg: failed ? 'Some parts of the page couldn’t be translated.' : '' });
  push();
}

async function showOriginal(tab = activeTab()) {
  if (!tab || !isLive(tab) || !tab.translate) return;
  if (tab.translate.run) tab.translate.run.cancelled = true;
  try { await tab.view.webContents.executeJavaScriptInIsolatedWorld(tr.WORLD, [{ code: tr.RESTORE }]); } catch (_) { /* page gone */ }
  Object.assign(tab.translate, { state: 'offer', run: null, msg: '' });
  push();
}

// Text of the open (non-private) tabs, for "compare my tabs".
async function openTabsText() {
  const out = [];
  for (const t of tabs) {
    if (out.length >= 6 || t.private || !isLive(t)) continue;
    const wc = t.view.webContents;
    if (!isWeb(wc.getURL())) continue;
    try {
      const r = await wc.executeJavaScriptInIsolatedWorld(999, [{
        code: `({ title: document.title, url: location.href,
          text: (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 7000) })`,
      }]);
      if (r && r.text) out.push(r);
    } catch (_) { /* skip this tab */ }
  }
  return out;
}

// --------------------------------------------------------- find on page

function openFind() {
  const t = activeTab();
  if (!t || !isLive(t)) return;
  if (!t.find) t.find = { text: '', active: 0, total: 0 };
  layout();
  push();
  sendToUi('find-focus');
}

function closeFind(tab = activeTab()) {
  if (!tab || !tab.find) return;
  tab.find = null;
  if (isLive(tab)) {
    tab.view.webContents.stopFindInPage('clearSelection');
    if (tab === activeTab()) tab.view.webContents.focus();
  }
  layout();
  push();
}

// direction: '' for a new search as the text changes, 'next' or 'back'.
function findQuery(text, direction) {
  const t = activeTab();
  if (!t || !t.find || !isLive(t)) return;
  const wc = t.view.webContents;
  const q = String(text || '').slice(0, 500);
  const fresh = q !== t.find.text || !direction;
  t.find.text = q;
  if (!q) {
    wc.stopFindInPage('clearSelection');
    t.find.active = 0;
    t.find.total = 0;
    push();
    return;
  }
  wc.findInPage(q, { forward: direction !== 'back', findNext: fresh });
}

function printPage() {
  const t = activeTab();
  if (t && isLive(t)) t.view.webContents.print({}, () => {});
}

function activateTab(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab || !win) return;
  if (id !== activeId) { closeSearch(); hideFill(true); }
  const prev = activeTab();
  if (prev && prev !== tab) {
    prev.lastActive = Date.now();
    // Moving between the two sides of Side by Side keeps both on screen.
    const keep = new Set([tab.id, splitPartner(tab.id)]);
    for (const t of [prev, tabs.find((x) => x.id === splitPartner(prev.id))]) {
      if (t && t.view && !keep.has(t.id)) { try { win.contentView.removeChildView(t.view); } catch (_) { /* not attached */ } }
    }
  }
  tab.lastActive = Date.now();
  if (prev && prev.private && !tab.private) privateUnlocked = false;
  if (tab.sleep) wakeTab(tab);
  activeId = id;
  if (exts && !tab.private) exts.selectTab(tab.view.webContents);
  if (!privateLocked(tab)) win.contentView.addChildView(tab.view);
  layout();
  if (privateLocked(tab) && privateLockView) privateLockView.webContents.focus();
  else tab.view.webContents.focus();
  push();
}

function closeTab(id) {
  const index = tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  const partnerId = splitPartner(id);
  if (partnerId != null) { split = null; splitArea = null; endSplitDrag(); }
  const [tab] = tabs.splice(index, 1);
  clearSitePrompts(tab);
  const entry = sessionEntry(tab) || (tab.private ? null : tab.lastEntry);
  if (entry && entry.url) {
    closedTabs.push(entry);
    if (closedTabs.length > 25) closedTabs.shift();
  }
  if (tab.view) {
    try { win.contentView.removeChildView(tab.view); } catch (_) { /* not attached */ }
    if (tab.view.webContents && !tab.view.webContents.isDestroyed()) tab.view.webContents.close();
  }
  clearPrivateIfDone();
  if (tabs.length === 0) {
    win.close();
    return;
  }
  if (activeId === id) {
    activateTab(partnerId != null && tabs.some((t) => t.id === partnerId) ? partnerId : tabs[Math.min(index, tabs.length - 1)].id);
  } else {
    layout();
    push();
  }
}

function cycleTab(step) {
  if (tabs.length < 2) return;
  const index = tabs.findIndex((t) => t.id === activeId);
  activateTab(tabs[(index + step + tabs.length) % tabs.length].id);
}

// Opens one of Yard's own pages, reusing its tab if it is already open.
const WORK_PAGES = new Set(['home', 'downloads', 'settings', 'insecure', 'features']);
function openPage(name) {
  if (!Object.prototype.hasOwnProperty.call(PAGES, name)) return;
  if (workOn() && !WORK_PAGES.has(name)) name = 'settings'; // shows the work mode lock
  const url = pageUrl(name);
  const existing = tabs.find((t) => stripQuery(tabUrl(t)) === url);
  if (existing) {
    activateTab(existing.id);
    return;
  }
  const active = activeTab();
  if (active && stripQuery(active.view.webContents.getURL()) === NEWTAB_URL) {
    active.view.webContents.loadURL(url).catch(() => {});
    return;
  }
  createTab(url);
}

// ---- Install a site as an app: its own window and its own icon on the
// desktop, in the Start menu and on the taskbar (see siteapps.js).
const appWindows = new Set();

function showMainWindow() {
  if (!win) { createWindow(); if (!restoreSession()) createTab(); }
  if (!win.isVisible()) {
    if (windowStore && windowStore.data && windowStore.data.maximized) win.maximize();
    win.show();
  }
  if (win.isMinimized()) win.restore();
  win.focus();
}

function openInYard(url) {
  if (!isWeb(url)) return;
  showMainWindow();
  createTab(url);
}

// The site's icon, saved as PNG and ICO for the shortcut and the taskbar.
function appIconFiles(host) {
  const have = favStore && (favStore.data[host] || favStore.data[host.replace(/^www\./, '')]);
  if (!have || !have.d) return null;
  const img = nativeImage.createFromDataURL(have.d);
  if (img.isEmpty()) return null;
  const png = img.resize({ width: 64, height: 64, quality: 'best' }).toPNG();
  const dir = path.join(app.getPath('userData'), 'apps');
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, siteapps.appId(host));
  fs.writeFileSync(`${base}.png`, png);
  fs.writeFileSync(`${base}.ico`, siteapps.icoFromPng(png));
  return { png: `${base}.png`, ico: `${base}.ico`, image: img };
}

function openAppWindow(url) {
  if (!isWeb(url)) return;
  let host = '';
  try { host = new URL(url).hostname; } catch (_) { return; }
  const icons = (() => { try { return appIconFiles(host); } catch (_) { return null; } })();
  const w = new BrowserWindow({
    width: 1100, height: 780, minWidth: 420, minHeight: 360,
    title: host, backgroundColor: '#ffffff', autoHideMenuBar: true,
    icon: icons ? icons.image : path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  w.setMenuBarVisibility(false);
  if (process.platform === 'win32') {
    try {
      w.setAppDetails({ appId: siteapps.appId(host), ...(icons ? { appIconPath: icons.ico, appIconIndex: 0 } : {}) });
    } catch (_) { /* older Windows */ }
  }
  const wc = w.webContents;
  applyDarkSites(wc);
  // Links to other sites open in Yard, not in the app window.
  wc.setWindowOpenHandler(({ url: u }) => {
    if (isWeb(u) && siteapps.sameSite(u, url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    openInYard(u);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, u) => { if (isWeb(u) && !siteapps.sameSite(u, url)) { e.preventDefault(); openInYard(u); } });
  w.loadURL(url).catch(() => {});
  appWindows.add(w);
  w.on('closed', () => {
    appWindows.delete(w);
    // Started only for this app and Yard itself was never opened: close Yard too.
    if (!appWindows.size && win && !win.isVisible()) app.quit();
  });
}

async function installSiteApp() {
  const t = activeTab();
  if (!t || !isLive(t) || !win) return;
  const url = t.view.webContents.getURL();
  if (!/^https:\/\//i.test(url)) {
    dialog.showMessageBox(win, { type: 'info', buttons: ['OK'], message: 'Only secure sites (https) can be installed as an app.' }).catch(() => {});
    return;
  }
  const host = new URL(url).hostname;
  const name = siteapps.appName(tabTitle(t), host);
  const where = process.platform === 'win32' ? 'your desktop and Start menu' : (process.platform === 'linux' ? 'your apps menu' : '');
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Install', 'Cancel'], defaultId: 0, cancelId: 1,
    message: `Install ${name} as an app?`,
    detail: where
      ? `${name} gets its own icon on ${where}, and opens in its own window with its own taskbar button. You stay signed in, just like in Yard.`
      : `${name} opens in its own window. On a Mac, Yard can't add an icon for it yet.`,
  });
  if (response !== 0) return;
  queueIcon(hostKey(url), t.favicon, true);
  let icons = null;
  try { icons = appIconFiles(host); } catch (_) { icons = null; }
  const file = siteapps.fileName(name);
  const id = siteapps.appId(host);
  try {
    if (process.platform === 'win32') {
      const args = `${process.defaultApp ? `"${path.resolve(process.argv[1] || '.')}" ` : ''}${siteapps.ARG}${url}`;
      const link = { target: process.execPath, args, description: `${name} (Yard app)`, appUserModelId: id, ...(icons ? { icon: icons.ico, iconIndex: 0 } : {}) };
      const start = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
      for (const dir of [app.getPath('desktop'), start]) shell.writeShortcutLink(path.join(dir, `${file}.lnk`), 'create', link);
    } else if (process.platform === 'linux') {
      const dir = path.join(os.homedir(), '.local', 'share', 'applications');
      fs.mkdirSync(dir, { recursive: true });
      const exec = process.env.APPIMAGE || process.execPath;
      fs.writeFileSync(path.join(dir, `${id}.desktop`), siteapps.desktopEntry({ name, exec, url, icon: icons ? icons.png : 'web-browser', id }));
    }
  } catch (err) {
    dialog.showMessageBox(win, { type: 'warning', buttons: ['OK'], message: `Couldn't add the icon for ${name}.`, detail: String(err && err.message || err) }).catch(() => {});
  }
  openAppWindow(url);
}

// "Reset this site": when one site misbehaves, sign out of it and clear what
// it saved on this computer, without touching any other site.
// "mail.google.com" -> "google.com", "online.republictt.com" -> "republictt.com", "x.co.tt" -> "x.co.tt"
function siteOf(host) {
  const parts = String(host || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const second = parts[parts.length - 2];
  const short = parts[parts.length - 1].length === 2 && /^(co|com|org|net|gov|edu|ac|biz|info)$/.test(second);
  return parts.slice(short ? -3 : -2).join('.');
}

async function resetSite() {
  const t = activeTab();
  if (!t || !isLive(t) || !win) return;
  const wc = t.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url)) return;
  let u;
  try { u = new URL(url); } catch (_) { return; }
  const site = siteOf(u.hostname);
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Reset', 'Cancel'], defaultId: 1, cancelId: 1,
    message: `Reset ${site}?`,
    detail: `This signs you out of ${site} and clears what it saved on this computer: cookies, site storage, the permissions you gave it and its page size. Other sites, your history, bookmarks and saved passwords stay as they are.`,
  });
  if (response !== 0 || wc.isDestroyed()) return;
  const ses = wc.session;
  const origins = new Set([u.origin]);
  for (const c of await ses.cookies.get({})) {
    const d = String(c.domain || '').replace(/^\./, '').toLowerCase();
    if (d === site || d.endsWith(`.${site}`)) {
      origins.add(`https://${d}`);
      try { await ses.cookies.remove(`${c.secure ? 'https' : 'http'}://${d}${c.path || '/'}`, c.name); } catch (_) { /* already gone */ }
    }
  }
  for (const origin of origins) {
    try { await ses.clearStorageData({ origin, storages: ['localstorage', 'indexdb', 'cachestorage', 'serviceworkers', 'websql', 'filesystem'] }); } catch (_) { /* nothing kept */ }
  }
  for (const origin of origins) { try { sitePerms.reset(origin); } catch (_) { /* none */ } }
  if (zoomStore && zoomStore.data[u.hostname]) { delete zoomStore.data[u.hostname]; zoomStore.save(); }
  wc.reload();
}

// Copy the page's link (the real address, even while the address bar shows something else).
function copyLink() {
  const tab = activeTab();
  if (!tab) return false;
  const url = tab.view.webContents.getURL();
  if (!isWeb(url)) return false;
  clipboard.writeText(url);
  return true;
}

// ---- Screenshots: the visible part, the whole page, or an area you drag over,
// then mark it up, copy it or save it. Only the page itself is captured, never
// Yard's own toolbar. A private tab behind its PIN can't be captured.
let shotView = null;
let shotData = null;

async function captureVisible(wc) {
  const img = await wc.capturePage();
  if (img.isEmpty()) throw new Error('empty');
  return { png: img.toPNG(), cut: false };
}

// Pictures of the same width, one under the other.
function stackPictures(pngs) {
  if (pngs.length === 1) return pngs[0];
  const parts = pngs.map((b) => { const img = nativeImage.createFromBuffer(b); return { ...img.getSize(), data: img.toBitmap() }; });
  const width = parts[0].width;
  if (parts.some((q) => q.width !== width)) throw new Error('widths differ');
  const height = parts.reduce((n, q) => n + q.height, 0);
  return nativeImage.createFromBitmap(Buffer.concat(parts.map((q) => q.data)), { width, height }).toPNG();
}

// The whole page, taller than the screen, in one picture (see src/shot.js).
const SHOT_WORLD = 1998;
async function captureFull(wc) {
  const inPage = (code) => wc.executeJavaScriptInIsolatedWorld(SHOT_WORLD, [{ code }]);
  const dbg = wc.debugger;
  let mine = false;
  if (!dbg.isAttached()) { dbg.attach('1.3'); mine = true; }
  const take = async (clip, beyond) => Buffer.from((await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: beyond, fromSurface: true, clip })).data, 'base64');
  try {
    const ready = await inPage(shot.PREPARE);
    // Captures are measured in screen units, which grow with the page's zoom.
    const zoomed = wc.getZoomFactor() || 1;
    const density = (await inPage('window.devicePixelRatio')) / zoomed;
    if (ready && ready.box) {
      // The page scrolls inside a box: go down it a screen at a time.
      const b = ready.box;
      const max = Math.floor(shot.MAX_PIXELS_TALL / density / zoomed);
      const pngs = [];
      let done = 0;
      let total = b.height;
      while (done < Math.min(total, max)) {
        const at = await inPage(shot.boxTo(done));
        if (!at) break;
        total = at.total;
        const skip = Math.max(0, done - at.top); // the last screen overlaps the one before
        const height = Math.min(b.height - skip, max - done);
        if (height < 1) break;
        pngs.push(await take({ x: b.x * zoomed, y: (b.y + skip) * zoomed, width: b.width * zoomed, height: height * zoomed, scale: 1 }, false));
        done += height;
      }
      return { png: stackPictures(pngs), cut: done < total - 1, box: true };
    }
    const m = await dbg.sendCommand('Page.getLayoutMetrics');
    const size = m.cssContentSize || m.contentSize;
    const plan = shot.fullPlan({ width: size.width * zoomed, height: size.height * zoomed }, density);
    const pngs = [];
    for (const t of plan.tiles) pngs.push(await take(t, true));
    return { png: stackPictures(pngs), cut: plan.cut };
  } finally {
    try { await inPage(shot.RESTORE); } catch (_) { /* page gone */ }
    if (mine) { try { dbg.detach(); } catch (_) { /* gone */ } }
  }
}

async function captureShot(mode, tabId) {
  const tab = tabId ? tabs.find((x) => x.id === tabId) : activeTab();
  if (!tab || !isLive(tab)) return { error: 'There is no page to capture.' };
  if (privateLocked(tab)) return { error: 'Unlock this private tab first.' };
  const wc = tab.view.webContents;
  let r = null;
  try {
    r = mode === 'full' ? await captureFull(wc) : await captureVisible(wc);
  } catch (_) {
    // The whole page couldn't be captured: fall back to what can be seen.
    try { r = await captureVisible(wc); if (mode === 'full') r.fellBack = true; } catch (__) { return { error: 'Yard couldn’t capture this page.' }; }
  }
  // A private page's name never goes into a file name.
  return { ...r, mode, title: tab.private ? '' : tabTitle(tab), url: wc.getURL(), tabId: tab.id, private: !!tab.private };
}

// The folder Windows itself saves screenshots to, so Yard's sit beside them.
function shotsDir() {
  let dir;
  try { dir = path.join(app.getPath('pictures'), 'Screenshots'); } catch (_) { dir = app.getPath('downloads'); }
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { dir = app.getPath('downloads'); }
  return dir;
}

function writeShot(png, title, file) {
  let target = file && fs.existsSync(path.dirname(file)) ? file : path.join(shotsDir(), shot.fileName(title));
  if (!file) for (let n = 2; fs.existsSync(target) && n < 100; n++) target = target.replace(/( \(\d+\))?\.png$/, ` (${n}).png`);
  fs.writeFileSync(target, png);
  return target;
}

// ---- the small note after a screenshot: "Saved to Screenshots and copied", Edit, Show in folder.
// It also does the copying, because a Yard page copies pictures more reliably than the main process.
let shotToast = null;
let shotToastShown = false;
let shotToastData = null;
let shotToastTimer = null;
let lastShot = null; // { png, title, url, file } of the newest screenshot, for Edit

function ensureShotToast() {
  if (shotToast) return shotToast;
  shotToast = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  shotToast.setBackgroundColor('#00000000');
  shotToast.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  shotToast.webContents.on('will-navigate', (e) => e.preventDefault());
  shotToast.webContents.loadURL(UI_BASE + 'shot-toast.html').catch(() => {});
  return shotToast;
}

function showShotToast(data) {
  if (!win) return;
  data = { ...data, dark: nativeTheme.shouldUseDarkColors };
  ensureShotToast();
  shotToastData = data;
  shotToastShown = true;
  layout();
  const send = () => {
    if (!shotToast || shotToast.webContents.isDestroyed()) return;
    shotToast.webContents.focus();
    shotToast.webContents.send('shottoast:show', data);
  };
  if (shotToast.webContents.isLoading()) shotToast.webContents.once('did-finish-load', send); else send();
  clearTimeout(shotToastTimer);
  shotToastTimer = setTimeout(hideShotToast, 7000);
}

function hideShotToast() {
  clearTimeout(shotToastTimer);
  if (!shotToastShown) return;
  shotToastShown = false;
  shotToastData = null;
  lastShot = null; // the picture isn't kept once the note has gone
  if (shotToast && win) { try { win.contentView.removeChildView(shotToast); } catch (_) { /* not attached */ } }
}

function focusPage() {
  const t = activeTab();
  if (t && isLive(t) && !shotView) t.view.webContents.focus();
}

// One click: capture what you can see, save it to Pictures › Screenshots, and copy it.
async function quickShot() {
  if (!win) return;
  closeSearch(false);
  const r = await captureShot('visible');
  if (r.error) { dialog.showMessageBox(win, { type: 'info', message: r.error, buttons: ['OK'] }); return; }
  let file = '';
  // Private tabs leave nothing behind: one click only copies. Saving takes Edit › Save and copy.
  if (!r.private) { try { file = writeShot(r.png, r.title); } catch (_) { file = ''; } }
  lastShot = { png: r.png, title: r.title, url: r.url, file, tabId: r.tabId, private: r.private };
  showShotToast({ src: `data:image/png;base64,${r.png.toString('base64')}`, file, copy: true, saved: !!file, private: r.private });
}

// The editor: pick visible part, whole page or an area, mark it up, then Save and copy.
async function openScreenshot(mode = 'visible', fromLast = false) {
  if (!win) return;
  if (!['visible', 'full', 'area'].includes(mode)) mode = 'visible';
  closeSearch(false);
  const last = lastShot;
  hideShotToast();
  if (fromLast && last) {
    shotData = { png: last.png, mode: 'visible', title: last.title, url: last.url, file: last.file, tabId: last.tabId, private: last.private, cache: { visible: { png: last.png } } };
  } else {
    const r = await captureShot(mode === 'area' ? 'visible' : mode);
    if (r.error) { dialog.showMessageBox(win, { type: 'info', message: r.error, buttons: ['OK'] }); return; }
    shotData = { ...r, mode, cache: { [mode === 'area' ? 'visible' : mode]: { png: r.png, cut: r.cut, fellBack: r.fellBack, box: r.box } } };
  }
  if (!shotView) {
    shotView = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    shotView.setBackgroundColor('#00000000');
    shotView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    shotView.webContents.on('will-navigate', (e) => e.preventDefault());
    shotView.webContents.loadURL(UI_BASE + 'shot.html').catch(() => {});
  } else {
    shotView.webContents.send('shot:new');
  }
  layout();
  shotView.webContents.focus();
}

// Switching between Visible part, Whole page and Select area: each picture is
// taken once and kept while the editor is open, so going back is instant.
async function retakeShot(mode) {
  if (!shotView || !shotData) return null;
  if (!['visible', 'full', 'area'].includes(mode)) mode = 'visible';
  const key = mode === 'area' ? 'visible' : mode;
  let c = shotData.cache && shotData.cache[key];
  if (!c) {
    const from = shotData;
    const r = await captureShot(key, shotData.tabId);
    if (!shotView || !shotData || shotData.tabId !== from.tabId) return null; // closed meanwhile
    if (r.error) return { error: r.error };
    c = { png: r.png, cut: r.cut, fellBack: r.fellBack, box: r.box };
    shotData.cache = { ...(shotData.cache || {}), [key]: c };
  }
  shotData = { ...shotData, png: c.png, cut: c.cut, fellBack: c.fellBack, box: c.box, mode };
  return shotPayload();
}

function closeScreenshot() {
  if (!shotView) return;
  const v = shotView;
  shotView = null;
  shotData = null;
  try { win.contentView.removeChildView(v); } catch (_) { /* not attached */ }
  try { v.webContents.close(); } catch (_) { /* closed */ }
  focusPage();
}

function shotPayload() {
  if (!shotData) return null;
  return {
    src: `data:image/png;base64,${shotData.png.toString('base64')}`,
    mode: shotData.mode, title: shotData.title, cut: !!shotData.cut, fellBack: !!shotData.fellBack, box: !!shotData.box,
    editing: !!shotData.file, dark: nativeTheme.shouldUseDarkColors,
  };
}

function shotImage(bytes) {
  if (!bytes || typeof bytes.byteLength !== 'number' || bytes.byteLength > 400 * 1024 * 1024) return null;
  const img = nativeImage.createFromBuffer(Buffer.from(bytes));
  return img.isEmpty() ? null : img;
}

// "Save and copy" in the editor: the editor has already copied it; save it
// (over the quick screenshot it came from, if any), close, and say so.
function finishScreenshot(bytes, copied) {
  const img = shotImage(bytes);
  if (!img) return '';
  const png = img.toPNG();
  const title = shotData ? shotData.title : '';
  let file = '';
  try { file = writeShot(png, title, shotData && shotData.file); } catch (_) { file = ''; }
  lastShot = { png, title, url: shotData ? shotData.url : '', file, tabId: shotData ? shotData.tabId : null, private: !!(shotData && shotData.private) };
  closeScreenshot();
  showShotToast({ src: `data:image/png;base64,${png.toString('base64')}`, file, copy: !copied, copied: !!copied, saved: !!file });
  return file;
}

async function copyShotHere(bytes) {
  const img = shotImage(bytes);
  if (!img) return false;
  try {
    if (typeof clipboard.writeImage === 'function') clipboard.writeImage(img);
    else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) })]);
    return true;
  } catch (_) { return false; }
}

function toggleBookmark() {
  const tab = activeTab();
  if (!tab) return;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url)) return;
  const index = bookmarks.data.findIndex((b) => b.url === url);
  if (index >= 0) bookmarks.data.splice(index, 1);
  else {
    bookmarks.data.push({ url, title: wc.getTitle() || url, root: 'bar', folder: [] });
    queueIcon(hostKey(url), tab.favicon, true);
  }
  bookmarks.save();
  push();
}

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
let zoomStore = null;

function originOf(url) {
  try { return new URL(url).origin; } catch (_) { return ''; }
}

function hostOf(url) {
  try { return new URL(url).host; } catch (_) { return ''; }
}

function defaultZoom() {
  return getSettings().defaultZoom / 100;
}

function siteZoom(url) {
  if (!isWeb(url)) return 1;
  return (zoomStore && zoomStore.data[hostOf(url)]) || defaultZoom();
}

function applyZoom(wc) {
  if (wc.isDestroyed()) return;
  const url = wc.getURL();
  if (!isWeb(url) || !zoomStore) return;
  const f = siteZoom(url);
  if (Math.abs(wc.getZoomFactor() - f) > 0.001) wc.setZoomFactor(f);
}

// dir: 1 = bigger, -1 = smaller, 0 = back to 100%. Remembered per site.
function zoom(dir) {
  const tab = activeTab();
  if (!tab) return;
  const wc = tab.view.webContents;
  const url = wc.getURL();
  if (!isWeb(url)) return;
  const current = wc.getZoomFactor();
  let idx = ZOOM_STEPS.findIndex((z) => z >= current - 0.001);
  if (idx < 0) idx = ZOOM_STEPS.length - 1;
  let next = defaultZoom();
  if (dir > 0) next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, ZOOM_STEPS[idx] > current + 0.001 ? idx : idx + 1)];
  if (dir < 0) next = ZOOM_STEPS[Math.max(0, idx - 1)];
  wc.setZoomFactor(next);
  const host = hostOf(url);
  if (Math.abs(next - defaultZoom()) < 0.001) delete zoomStore.data[host];
  else zoomStore.data[host] = next;
  zoomStore.save();
  push();
}

// ------------------------------------------------------- secure connections

// Encrypted DNS. 'automatic' upgrades to encrypted DNS when your own
// network's DNS provider supports it; the named providers always encrypt.
const DNS_PROVIDERS = {
  automatic: null,
  cloudflare: ['https://cloudflare-dns.com/dns-query'],
  google: ['https://dns.google/dns-query'],
  quad9: ['https://dns.quad9.net/dns-query'],
  off: null,
};

function applySecureDns() {
  const choice = getSettings().secureDns;
  try {
    if (choice === 'off') app.configureHostResolver({ secureDnsMode: 'off' });
    else if (choice === 'automatic') app.configureHostResolver({ secureDnsMode: 'automatic' });
    else app.configureHostResolver({ secureDnsMode: 'secure', secureDnsServers: DNS_PROVIDERS[choice] });
  } catch (_) { /* resolver settings are best-effort */ }
}

const isLocalHost = (host) => /^(localhost|127(\.\d+){3}|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/i.test(host)
  || /\.(local|lan|home|internal)$/i.test(host);

// Sites the person chose to open without encryption, for this session only.
const insecureAllowed = new Set();
// webContents id -> { from: original http URL, to: https URL, time }
const upgrades = new Map();

// HTTPS-only: a page asked for over http is tried over https first.
function httpsUpgrade(details) {
  if (details.resourceType !== 'mainFrame' || !getSettings().httpsOnly) return null;
  let u;
  try { u = new URL(details.url); } catch (_) { return null; }
  if (u.protocol !== 'http:' || isLocalHost(u.hostname) || insecureAllowed.has(u.host)) return null;
  const prev = upgrades.get(details.webContentsId);
  // The secure address sent us straight back to http: it has no working https.
  if (prev && prev.from === details.url && Date.now() - prev.time < 25000) {
    upgrades.delete(details.webContentsId);
    return { insecure: details.url };
  }
  u.protocol = 'https:';
  const entry = { from: details.url, to: u.href, time: Date.now() };
  upgrades.set(details.webContentsId, entry);
  // A site that never answers securely: stop waiting and explain.
  const wc = details.webContents;
  setTimeout(() => {
    if (upgrades.get(details.webContentsId) !== entry || !wc || wc.isDestroyed()) return;
    upgrades.delete(details.webContentsId);
    wc.stop();
    showInsecurePage(wc, entry.from, 'slow-https');
  }, 20000);
  return { redirectURL: u.href };
}

// ----------------------------------------------------- dangerous sites

function dangerousHost(url) {
  if (!getSettings().safeBrowsing || !threats.size) return null;
  let host;
  try { host = new URL(url).hostname; } catch (_) { return null; }
  if (dangerAllowed.has(host)) return null;
  return threats.match(host);
}

function threatFile() { return path.join(app.getPath('userData'), 'dangerous-sites.txt'); }

function loadThreats() {
  try { threats.load(fs.readFileSync(threatFile(), 'utf8')); } catch (_) { /* not downloaded yet */ }
}

// Fetch the newest list (about 1 MB, only when it changed) twice a day.
async function updateThreats() {
  if (!getSettings().safeBrowsing) return;
  const metaPath = `${threatFile()}.json`;
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch (_) { /* first time */ }
  if (meta.checked && Date.now() - meta.checked < 11 * 3600 * 1000 && threats.size) return;
  try {
    const res = await net.fetch(THREAT_LIST_URL, { headers: meta.etag && threats.size ? { 'If-None-Match': meta.etag } : {} });
    if (res.status === 200) {
      const text = await res.text();
      const tmp = new ThreatList();
      if (tmp.load(text) > 1000) {
        fs.writeFileSync(`${threatFile()}.tmp`, text);
        fs.renameSync(`${threatFile()}.tmp`, threatFile());
        threats.domains = tmp.domains;
        meta.etag = res.headers.get('etag') || '';
      }
    }
    meta.checked = Date.now();
    fs.writeFileSync(metaPath, JSON.stringify(meta));
  } catch (_) { /* offline: try again later */ }
}

function showInsecurePage(wc, url, kind) {
  const page = new URL(pageUrl('insecure'));
  page.searchParams.set('u', url);
  page.searchParams.set('k', kind);
  wc.loadURL(page.href).catch(() => {});
}

// The address a warning or "can't open" page is about, or ''.
function troubleUrl(url) {
  if (pageNameOf(url) !== 'insecure') return '';
  try { const u = new URL(url).searchParams.get('u') || ''; return isWeb(u) ? u : ''; } catch (_) { return ''; }
}
const sameAddress = (a, b) => String(a).replace(/^https?:/i, '').replace(/#.*$/, '') === String(b).replace(/^https?:/i, '').replace(/#.*$/, '');

// Back, stepping over the address that failed (or it would fail again and bounce you back).
function goBack(wc) {
  const nh = wc.navigationHistory;
  const u = troubleUrl(wc.getURL());
  if (u) {
    const list = nh.getAllEntries();
    let i = nh.getActiveIndex() - 1;
    while (i >= 0 && (sameAddress(list[i].url, u) || troubleUrl(list[i].url) === u)) i -= 1;
    if (i >= 0) nh.goToIndex(i); else wc.loadURL(NEWTAB_URL).catch(() => {});
    return;
  }
  // A warning page left behind in the list is stepped over too.
  if (nh.canGoBack()) nh.goBack();
}

// Reload tries the address again when the page is a "can't open" message.
function reloadPage(wc) {
  const u = troubleUrl(wc.getURL());
  if (u) wc.loadURL(u).catch(() => {}); else wc.reload();
}

function wireConnectionErrors(wc) {
  const onFail = (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: navigation replaced, not an error
    const up = upgrades.get(wc.id);
    if (up && up.to.split('#')[0] === String(url).split('#')[0]) {
      upgrades.delete(wc.id);
      if (!neterrors.meansNoHttps(code)) { showInsecurePage(wc, up.from, `net-${neterrors.kindFor(code)}`); return; }
      showInsecurePage(wc, up.from, 'nohttps');
      return;
    }
    // -200 to -299: certificate problems. Never allowed through.
    if (code <= -200 && code > -300 && isWeb(url)) showInsecurePage(wc, url, 'cert');
    else if (isWeb(url)) showInsecurePage(wc, url, `net-${neterrors.kindFor(code)}`);
  };
  // Connection errors arrive as provisional-load failures, others as load failures.
  wc.on('did-fail-provisional-load', onFail);
  wc.on('did-fail-load', onFail);
  wc.on('did-navigate', () => upgrades.delete(wc.id));
}

// ------------------------------------------------------------ passwords

// Only secure sites (and the local machine, for testing) get password
// saving and filling.
const secureOrigin = (url) => loginOrigin(url);

function loginOrigin(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:') return u.origin;
    if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return u.origin;
  } catch (_) { /* not a URL */ }
  return '';
}

// The tab a website message came from, and the site it really came from
// (taken from the frame itself, never from the message).
function webSender(e) {
  if (!e.senderFrame || e.senderFrame !== e.sender.mainFrame) return null;
  const tab = tabs.find((t) => isLive(t) && t.view.webContents === e.sender);
  const origin = loginOrigin(e.senderFrame.url);
  return tab && origin ? { tab, origin } : null;
}

function maybeOfferSave(tab) {
  const p = tab.pwPending;
  if (!p) return;
  if (workOn()) { tab.pwPending = null; return; }
  tab.pwPending = null;
  if (Date.now() - p.time > 120000 || !getSettings().savePasswords || tab.private) return;
  const mode = vault.status(p.origin, p.username, p.password);
  if (!mode) return;
  tab.pwPrompt = { ...p, mode };
  if (tab === activeTab()) layout();
}

function answerPrompt(choice) {
  const tab = activeTab();
  if (!tab || !tab.pwPrompt) return;
  const p = tab.pwPrompt;
  tab.pwPrompt = null;
  if (choice === 'save') vault.save(p.origin, p.username, p.password);
  else if (choice === 'never') vault.addNever(p.origin);
  layout();
  push();
}

function setupPasswordIpc() {
  ipcMain.on('pw:candidate', (e, data) => {
    const from = webSender(e);
    if (!from || !data || typeof data !== 'object') return;
    const username = typeof data.username === 'string' ? data.username.slice(0, 300) : '';
    const password = typeof data.password === 'string' ? data.password.slice(0, 500) : '';
    const { tab, origin } = from;
    if (!password) {
      // First step of a two-step sign-in: remember who is signing in.
      if (username) tab.pwUser = { origin, username, time: Date.now() };
      return;
    }
    let user = username;
    const u = tab.pwUser;
    if (!user && u && u.origin === origin && Date.now() - u.time < 600000) user = u.username;
    tab.pwPending = { origin, username: user, password, time: Date.now() };
  });

  ipcMain.on('pw:gone', (e) => {
    const from = webSender(e);
    if (from) { maybeOfferSave(from.tab); push(); }
  });

  ipcMain.handle('pw:query', (e) => {
    const from = webSender(e);
    if (!from || !vault.available) return [];
    return vault.credentials(from.origin).slice(0, 20);
  });
}

// ---------------------------------------------------------- permissions

const ALWAYS_ALLOWED = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);

const tabOf = (wc) => tabs.find((t) => isLive(t) && t.view.webContents === wc) || null;

// A new page in the tab: any question from the old page is answered "no".
function clearSitePrompts(tab) {
  if (tab.permPrompt) {
    for (const cb of tab.permPrompt.callbacks) cb(false);
    tab.permPrompt = null;
  }
  if (tab.sharePrompt) {
    tab.sharePrompt.callback({});
    tab.sharePrompt = null;
  }
}

// Private tabs: answers are kept only until the private tabs close.
const privatePerms = new perms.SitePermissions({ data: {}, save() {} });
const permsOf = (tab) => (tab && tab.private ? privatePerms : sitePerms);
const siteDecision = (tab, origin, kinds) => permsOf(tab).decide(origin, kinds);

function askPermission(tab, origin, kinds, callback) {
  const p = tab.permPrompt;
  if (p) {
    if (p.origin !== origin) { callback(false); return; }
    for (const k of kinds) if (!p.kinds.includes(k)) p.kinds.push(k);
    p.callbacks.push(callback);
  } else {
    tab.permPrompt = { origin, kinds: [...kinds], callbacks: [callback] };
  }
  if (tab === activeTab()) layout();
  push();
}

function answerPermission(choice) {
  const tab = activeTab();
  if (!tab || !tab.permPrompt) return;
  const p = tab.permPrompt;
  tab.permPrompt = null;
  if (choice === 'allow' || choice === 'block') permsOf(tab).set(p.origin, p.kinds, choice);
  for (const cb of p.callbacks) cb(choice === 'allow');
  layout();
  push();
}

async function askScreenShare(request, callback) {
  const frame = request.frame;
  const top = frame && frame.top;
  const tab = top && tabs.find((t) => isLive(t) && t.view.webContents.mainFrame === top);
  const origin = tab && secureOrigin(top.url);
  if (!tab || !origin || tab.sharePrompt) { callback({}); return; }
  let sources = [];
  try {
    // Screens and windows are listed separately, so a failure to list
    // windows never hides the whole-screen option.
    const list = (types) => Promise.race([
      desktopCapturer.getSources({ types, thumbnailSize: { width: 0, height: 0 } }).catch(() => []),
      new Promise((resolve) => { setTimeout(() => resolve([]), 8000); }),
    ]);
    const [screens, windows] = await Promise.all([list(['screen']), list(['window'])]);
    sources = [...screens, ...windows];
  } catch (_) { /* no capture available */ }
  sources = sources.filter((x) => x.name && !/^Yard Browser$/i.test(x.name));
  if (!sources.length) { callback({}); return; }
  let n = 0;
  for (const x of sources) {
    if (x.id.startsWith('screen:')) { n += 1; x.name = sources.filter((y) => y.id.startsWith('screen:')).length > 1 ? `Entire screen ${n}` : 'Entire screen'; }
  }
  tab.sharePrompt = {
    origin, sources, callback, audio: !!request.audioRequested && process.platform === 'win32',
  };
  if (tab === activeTab()) layout();
  push();
}

function answerShare(sourceId) {
  const tab = activeTab();
  if (!tab || !tab.sharePrompt) return;
  const p = tab.sharePrompt;
  tab.sharePrompt = null;
  const source = typeof sourceId === 'string' && p.sources.find((x) => x.id === sourceId);
  if (source) p.callback(p.audio ? { video: source, audio: 'loopback' } : { video: source });
  else p.callback({});
  layout();
  push();
}

// ------------------------------------------------------------------- AI

const AI_DEFAULTS = { provider: 'gemini', keys: {}, models: {}, about: '' };

function aiData() {
  const d = aiStore.data;
  if (!ai.PROVIDERS[d.provider]) d.provider = AI_DEFAULTS.provider;
  if (!d.keys || typeof d.keys !== 'object') d.keys = {};
  if (!d.models || typeof d.models !== 'object') d.models = {};
  if (typeof d.about !== 'string') d.about = '';
  return d;
}

function aiKey(provider) {
  const enc = aiData().keys[provider];
  if (!enc) return '';
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch (_) { return ''; }
}

// Whether the system's protected storage (Windows DPAPI, Mac Keychain,
// Linux keyring) can be used; checked once at start.
let encryptionReady = false;
const canEncrypt = () => encryptionReady
  && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text');
const aiCanStore = () => canEncrypt();

// ---- sign-ins that last until the browser closes (see sessionCookies.js)

const cookieFile = () => path.join(app.getPath('userData'), 'session-cookies.bin');
let cookieTimer = null;
let cookiesSavedForQuit = false;

async function saveSessionCookies() {
  const ses = session.defaultSession;
  try { await ses.cookies.flushStore(); } catch (_) {}
  try {
    if (!getSettings().restoreTabs || !canEncrypt()) { fs.rmSync(cookieFile(), { force: true }); return; }
    const data = safeStorage.encryptString(sessionCookies.pack(await ses.cookies.get({})));
    const tmp = cookieFile() + '.tmp';
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, cookieFile());
  } catch (_) {}
}

// Saved a few seconds after any sign-in changes, so turning the computer
// off (or a power cut) doesn't lose it.
function scheduleCookieSave() {
  clearTimeout(cookieTimer);
  cookieTimer = setTimeout(saveSessionCookies, 4000);
}

async function restoreSessionCookies() {
  try {
    if (!getSettings().restoreTabs || !canEncrypt() || !fs.existsSync(cookieFile())) return;
    const list = sessionCookies.unpack(safeStorage.decryptString(fs.readFileSync(cookieFile())));
    const ses = session.defaultSession;
    await Promise.all(list.map((c) => ses.cookies.set(sessionCookies.toSetDetails(c)).catch(() => {})));
  } catch (_) {}
}

function watchCookies() {
  session.defaultSession.cookies.on('changed', () => scheduleCookieSave());
}

function aiSettingsPayload() {
  const d = aiData();
  const providers = Object.entries(ai.PROVIDERS).map(([id, p]) => {
    const key = aiKey(id);
    return { id, name: p.name, keyHelp: p.keyHelp, hasKey: !!key, keyEnd: key ? key.slice(-4) : '', model: d.models[id] || '' };
  });
  return { provider: d.provider, providers, about: d.about, canStore: aiCanStore() };
}

function aiReady() {
  const d = aiData();
  return !!(aiKey(d.provider) && d.models[d.provider]);
}

function aiStatus() {
  const d = aiData();
  return { ready: aiReady(), provider: ai.PROVIDERS[d.provider].name, model: d.models[d.provider] || '' };
}

function broadcastAi() {
  const status = aiStatus();
  for (const wc of [assistant && assistant.view.webContents, ...tabs.map((t) => t.view.webContents)]) {
    if (wc && !wc.isDestroyed() && isInternal(wc.getURL())) wc.send('ai:status', status);
  }
}

async function aiSaveKey(provider, key) {
  if (!ai.PROVIDERS[provider]) return { error: 'Unknown AI provider.' };
  key = String(key || '').trim();
  if (!key || key.length > 400 || /\s/.test(key)) return { error: 'That does not look like an API key.' };
  if (!aiCanStore()) return { error: 'This computer cannot lock the key securely, so Yard will not save it.' };
  try {
    const { models, preferred } = await ai.listModels(provider, key, net.fetch);
    if (!models.length) return { error: 'The key works, but no chat models were offered for it.' };
    const d = aiData();
    d.keys[provider] = safeStorage.encryptString(key).toString('base64');
    if (!models.includes(d.models[provider])) d.models[provider] = preferred;
    d.provider = provider;
    aiStore.save();
    broadcastAi();
    return { ok: true, models, model: d.models[provider] };
  } catch (err) {
    return { error: err instanceof ai.AiError ? err.message : 'Could not reach the AI service. Check your internet connection.' };
  }
}

// Text of the page in the active tab, read in an isolated world so the
// page's own scripts cannot interfere. Only used when the person asks.
async function activePageText() {
  const tab = activeTab();
  if (!tab) return null;
  const wc = tab.view.webContents;
  if (!isWeb(wc.getURL())) return null;
  try {
    const r = await wc.executeJavaScriptInIsolatedWorld(999, [{
      code: `({ title: document.title, url: location.href,
        selection: String(window.getSelection() || '').slice(0, 8000),
        text: (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 30000) })`,
    }]);
    return r && typeof r === 'object' ? r : null;
  } catch (_) { return null; }
}

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return null;
  const out = messages.slice(-40).map((m) => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, 40000),
  })).filter((m) => m.content);
  return out.length && out[out.length - 1].role === 'user' ? out : null;
}

async function aiAsk(sender, id, messages, usePage) {
  const send = (msg) => { if (!sender.isDestroyed()) sender.send('ai:event', { id, ...msg }); };
  const d = aiData();
  const key = aiKey(d.provider);
  const model = d.models[d.provider];
  const list = cleanMessages(messages);
  if (!key || !model) { send({ type: 'error', text: 'Add your AI key in Settings → AI first.' }); return; }
  if (!list) { send({ type: 'error', text: 'Nothing to ask.' }); return; }
  if (usePage === 'tabs') {
    const pages = await openTabsText();
    if (pages.length < 2) { send({ type: 'error', text: 'Open two or more websites in tabs first, then ask me to compare them.' }); return; }
    const last = list[list.length - 1];
    last.content = `${last.content}\n\n--- My open tabs ---\n${pages.map((p, i) => `\n[Tab ${i + 1}] ${p.title}\nAddress: ${p.url}\n${p.text}`).join('\n')}`;
    send({ type: 'page', text: `${pages.length} open tabs` });
  } else if (usePage) {
    const page = await activePageText();
    if (!page) { send({ type: 'error', text: 'Open a website in the current tab first, then ask about it.' }); return; }
    const last = list[list.length - 1];
    last.content = `${last.content}\n\n--- The page I am looking at ---\nTitle: ${page.title}\nAddress: ${page.url}\n`
      + `${page.selection ? `Text I selected:\n${page.selection}\n\n` : ''}Page text:\n${page.text}`;
    send({ type: 'page', text: page.title || page.url });
  }
  const controller = new AbortController();
  aiRequests.set(id, controller);
  try {
    await ai.streamChat({
      provider: d.provider, key, model, system: ai.systemPrompt(d.about, here()), messages: list,
      onText: (text) => send({ type: 'text', text }), signal: controller.signal, fetchFn: net.fetch,
    });
    send({ type: 'done' });
  } catch (err) {
    if (controller.signal.aborted) send({ type: 'done', stopped: true });
    else send({ type: 'error', text: err instanceof ai.AiError ? err.message : 'Could not reach the AI service. Check your internet connection.' });
  } finally {
    aiRequests.delete(id);
  }
}

function ensureAssistant() {
  if (assistant) return assistant;
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true,
    },
  });
  view.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#0B0E16' : '#F4F2EE');
  assistant = { view, ready: false, queue: [] };
  view.webContents.on('did-finish-load', () => {
    assistant.ready = true;
    view.webContents.send('settings', settingsPayload());
    view.webContents.send('ai:status', aiStatus());
    for (const q of assistant.queue.splice(0)) view.webContents.send('assistant:ask', q);
  });
  // Links in the panel open in a tab, never inside the panel.
  view.webContents.setWindowOpenHandler(({ url }) => { if (isWeb(url)) createTab(url); return { action: 'deny' }; });
  view.webContents.on('will-navigate', (e, url) => { e.preventDefault(); if (isWeb(url)) createTab(url); });
  view.webContents.loadFile(path.join(__dirname, 'ui', 'assistant.html'));
  return assistant;
}

// ---- Yard Peek: preview a page from the search window.
async function peekPage(url) {
  if (!searchOpen || searchMode !== 'typing') return;
  if (!url) { peekUrl = ''; layoutSearch(); toOverlay('search:peek', null); return; }
  if (!isWeb(url)) return;
  peekUrl = url;
  const seq = ++peekSeq;
  layoutSearch();
  const kept = recallStore && recallStore.data[url];
  const open = tabs.find((t) => !t.private && tabUrl(t) === url);
  const base = { url, host: hostOfUrl(url).replace(/^www\./, ''), title: (open && tabTitle(open)) || (kept && kept.title) || '', desc: (kept && kept.desc) || '', open: !!open, aiReady: aiReady() };
  toOverlay('search:peek', { ...base, loading: true });
  let info = peekCache.get(url);
  if (!info) {
    info = { title: '', desc: '', site: '', image: '', text: (kept && kept.text) || '' };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await net.fetch(url, { signal: ctrl.signal, headers: { accept: 'text/html,application/xhtml+xml' }, credentials: 'omit' });
      clearTimeout(timer);
      if (res.ok && /html/i.test(res.headers.get('content-type') || '')) {
        const reader = res.body.getReader();
        let html = '';
        const dec = new TextDecoder();
        while (html.length < 600000) {
          const { done, value } = await reader.read();
          if (done) break;
          html += dec.decode(value, { stream: true });
        }
        try { reader.cancel(); } catch (_) { /* done */ }
        const p = peekLib.parse(html, res.url || url);
        info = { ...p, text: p.text || info.text };
      }
    } catch (_) { /* show what we have */ }
    peekCache.set(url, info);
    if (peekCache.size > 40) peekCache.delete(peekCache.keys().next().value);
  }
  let shot = '';
  if (open && isLive(open)) {
    try { shot = (await open.view.webContents.capturePage()).resize({ width: 520 }).toDataURL(); } catch (_) { /* none */ }
  }
  if (seq !== peekSeq || peekUrl !== url) return;
  toOverlay('search:peek', { ...base, title: info.title || base.title || base.host, desc: info.desc || base.desc, site: info.site, image: shot || info.image, text: info.text.slice(0, 600), canSummarise: aiReady() && !!(info.text || info.desc) });
}

async function peekSummary(url) {
  const info = peekCache.get(url);
  if (!info || !aiReady() || url !== peekUrl) return;
  const d = aiData();
  let out = '';
  try {
    await ai.streamChat({
      provider: d.provider, key: aiKey(d.provider), model: d.models[d.provider], maxTokens: 300, fetchFn: net.fetch,
      system: `${ai.systemPrompt(d.about, here())}\nSummarise the web page you are given in 2 or 3 short plain sentences. No headings, no lists.`,
      messages: [{ role: 'user', content: `Title: ${info.title}\nAddress: ${url}\nDescription: ${info.desc}\n\n${info.text}` }],
      onText: (t) => { out += t; if (url === peekUrl) toOverlay('search:peek-summary', { url, text: out }); },
    });
    toOverlay('search:peek-summary', { url, text: out, done: true });
  } catch (err) {
    toOverlay('search:peek-summary', { url, error: err instanceof ai.AiError ? err.message : 'Yard couldn’t reach your AI just now.' });
  }
}

// ------------------------------------------------------------- shortcuts
// Yard Shortcuts (see shortcuts.js): the AI site opens with the instruction,
// your examples and the text, in your own account there.
function shortcutList() {
  return shortcutStore && Array.isArray(shortcutStore.data) ? shortcutStore.data : [];
}

function runShortcut(id, input, opts = {}) {
  const sc = shortcutList().find((x) => x.id === id);
  if (!sc || workOn()) return;
  const prompt = shortcutsLib.buildPrompt(sc, input);
  const engine = sc.ai === 'auto' ? smartAsk.route(prompt).engine : sc.ai;
  const e = SEARCH_ENGINES[engine] && SEARCH_ENGINES[engine].ai && !SEARCH_ENGINES[engine].auto ? SEARCH_ENGINES[engine] : SEARCH_ENGINES.claude;
  let url = `${e.url}?q=${encodeURIComponent(prompt)}`;
  const priv = !!opts.private;
  if (url.length > 6000) {
    // Too long for a link: copy it, and open the site to paste it in.
    clipboard.writeText(prompt);
    url = e.url;
    createTab(url, true, { private: priv });
    dialog.showMessageBox(win, { type: 'info', buttons: ['OK'], message: `“${sc.name}” is copied`,
      detail: `It was too long to fill in by itself. Click the message box on ${e.name} and paste it (Ctrl+V), then send.` }).catch(() => {});
    return;
  }
  createTab(url, true, { private: priv });
}

// A shortcut picked with nothing typed after its name: use the words selected
// on the page, or put its name in the address bar to type after.
async function pickShortcut(id) {
  const sc = shortcutList().find((x) => x.id === id);
  if (!sc) return;
  const t = activeTab();
  let picked = '';
  if (t && isLive(t) && isWeb(tabUrl(t))) {
    try { picked = String(await t.view.webContents.executeJavaScript('String(window.getSelection ? window.getSelection() : "")', false) || ''); } catch (_) { picked = ''; }
  }
  if (picked.trim()) { runShortcut(id, picked, { private: t && t.private }); return; }
  if (!win) return;
  win.webContents.focus();
  win.webContents.send('focus-address', `${sc.name} `);
}

function shortcutMenuItems(tab, text) {
  if (workOn()) return [];
  const url = tab ? tabUrl(tab) : '';
  const list = [...shortcutList()].sort((a, b) => shortcutsLib.forSite(b, url) - shortcutsLib.forSite(a, url));
  const items = list.slice(0, 12).map((sc) => ({ label: sc.name, click: () => runShortcut(sc.id, text, { private: tab && tab.private }) }));
  if (items.length) items.push({ type: 'separator' });
  items.push({ label: list.length ? 'Manage shortcuts…' : 'Make a shortcut…', click: () => openPage('shortcuts') });
  return [{ label: 'Yard Shortcuts', submenu: items }];
}

// Carry out a row picked in the Yard Search window (see actions.js).
function runAction(action) {
  if (typeof action !== 'string' || action.length > 600) return;
  const [kind, ...rest] = action.split(':');
  const arg = rest.join(':');
  const t = activeTab();
  closeSearch(false);
  const ids = (s) => s.split(',').map(Number).filter(Number.isInteger);
  switch (kind) {
    case 'tab': { const tab = tabs.find((x) => x.id === Number(arg) && !x.private); if (tab) activateTab(tab.id); break; }
    case 'close-tabs': for (const id of ids(arg)) if (tabs.some((x) => x.id === id && !x.private)) closeTab(id); break;
    case 'close-other': for (const x of tabs.filter((y) => y !== t && !y.private)) closeTab(x.id); break;
    case 'close-this': if (t) closeTab(t.id); break;
    case 'page': if (actions.PAGES.some((p) => p.id === arg)) openPage(arg); break;
    case 'theme': if (arg === 'dark' || arg === 'light') setSetting('theme', arg); break;
    case 'reset-site': resetSite(); break;
    case 'keep-light': toggleKeepLight(); break;
    case 'think': toggleThink(true); break;
    case 'shot': setTimeout(() => (arg === 'visible' ? quickShot() : openScreenshot(arg)), 120); break;
    case 'install-app': installSiteApp(); break;
    case 'split':
      if (arg === 'end') endSideBySide();
      else if (arg === 'rows' || arg === 'cols') { if (split) setSplitVertical(arg === 'rows'); else { openSideBySide(null, null, { vertical: arg === 'rows' }); } }
      else if (arg === 'swap') swapSides();
      else if (arg === 'save') saveCurrentPair();
      else openSideBySide(arg === 'new' ? null : Number(arg));
      break;
    case 'assistant': if (arg === 'summarise') openAssistant({ preset: 'summary' }); else if (arg === 'compare') openAssistant({ preset: 'compare' }); break;
    case 'translate': translatePage(); break;
    case 'bookmark': toggleBookmark(); break;
    case 'print': printPage(); break;
    case 'find': openFind(); if (arg && t && isLive(t)) { setTimeout(() => findQuery(arg, 'next'), 60); } break;
    case 'zoom': zoom(arg === 'in' ? 1 : arg === 'out' ? -1 : 0); break;
    case 'reopen': reopenClosedTab(); break;
    case 'private': if (!workOn() && !(schoolPolicy && !schoolPolicy.privateTabs)) createTab(NEWTAB_URL, true, { private: true }); break;
    case 'new-tab': createTab(NEWTAB_URL, true); break;
    case 'download': openDownload(arg); break;
    case 'download-show': { const d = findDownload(arg); if (d && fs.existsSync(d.path)) shell.showItemInFolder(d.path); break; }
    case 'shortcut': {
      const i = arg.indexOf(':');
      const id = i < 0 ? arg : arg.slice(0, i);
      const input = i < 0 ? '' : arg.slice(i + 1);
      if (input.trim()) runShortcut(id, input, { private: t && t.private });
      else pickShortcut(id);
      break;
    }
    case 'ask':
      if (!arg.trim()) break;
      // No AI key: Smart Ask opens Claude, ChatGPT or Perplexity with the question.
      { const site = askSite(arg.trim());
        if (site === '') break; // School mode with Ask Yard off
        if (site) createTab(searchUrl(arg.trim(), site), true);
        else openSearch(arg, undefined, { ask: true }); }
      break;
    default: break;
  }
  if (kind !== 'tab' && kind !== 'find' && kind !== 'ask' && kind !== 'shortcut') { const now = activeTab(); if (now && isLive(now)) now.view.webContents.focus(); }
  push();
}

// Ask Yard: the site to open for this question, or null to answer inside Yard with the user's own AI key.
// Someone who added a key and never chose keeps answers inside Yard.
function askSite(question) {
  // School mode: only the AI sites the school allows, never the owner's own key; '' = off.
  if (schoolPolicy) return school.askSite(schoolPolicy, smartAsk.route(question).engine) || '';
  const raw = settingsStore.data.askWith;
  const choice = validSetting('askWith', raw) ? raw : (aiReady() ? 'key' : 'auto');
  if (choice === 'key') return aiReady() ? null : smartAsk.route(question).engine;
  return choice === 'auto' ? smartAsk.route(question).engine : choice;
}

function openAssistant(question) {
  const a = ensureAssistant();
  assistantOpen = true;
  thinkOpen = false;
  sideOpen = null;
  layout();
  push();
  const q = question && typeof question === 'object' && /^(summary|compare)$/.test(question.preset)
    ? { preset: question.preset }
    : (typeof question === 'string' ? question.trim().slice(0, 4000) : '');
  if (q) {
    if (a.ready) a.view.webContents.send('assistant:ask', q);
    else a.queue.push(q);
  }
  a.view.webContents.focus();
}

// ------------------------------------------------------------ Yard Search

const SEARCH_HEADER = 64;
const SEARCH_FOOTER = 34;

function searchArea() {
  const [w, h] = win.getContentSize();
  const x = sidebarWidth();
  const y = chromeHeight();
  return { x, y, w: Math.max(0, w - x), h: Math.max(0, h - y) };
}

function searchGeometry() {
  const a = searchArea();
  // While typing, a compact window just big enough for the suggestions;
  // it grows to full size when the results come.
  const typing = searchMode === 'typing';
  const pw = Math.max(320, Math.min(typing && !peekUrl ? 760 : 1000, a.w - 56));
  const full = Math.max(240, a.h - 48);
  const ph = typing
    ? Math.min(full, Math.max(peekUrl ? 600 : 0, SEARCH_HEADER + SEARCH_FOOTER + 20 + 44 + Math.max(1, typingRows) * 44 + typingHeads * 28 + (typingCard ? 92 : 0)))
    : full;
  const px = Math.round((a.w - pw) / 2);
  const py = 24;
  return {
    area: a,
    panel: { x: px, y: py, w: pw, h: ph },
    results: {
      x: a.x + px + 1,
      y: a.y + py + SEARCH_HEADER + answerHeight,
      width: pw - 2,
      height: Math.max(80, ph - SEARCH_HEADER - SEARCH_FOOTER - answerHeight),
    },
  };
}

function layoutSearch() {
  if (!searchOpen || !searchOverlay) return;
  const g = searchGeometry();
  searchOverlay.setBounds({ x: g.area.x, y: g.area.y, width: g.area.w, height: g.area.h });
  win.contentView.addChildView(searchOverlay);
  toOverlay('search:geometry', { panel: g.panel, header: SEARCH_HEADER, footer: SEARCH_FOOTER });
  if (searchResults && searchResults.shown && searchMode === 'results') {
    searchResults.view.setBounds(g.results);
    win.contentView.addChildView(searchResults.view);
  }
  if (suggestShown && suggestView) win.contentView.addChildView(suggestView);
}

function toOverlay(channel, msg) {
  if (!searchOverlay) return;
  if (searchOverlayReady) searchOverlay.webContents.send(channel, msg);
  else searchPending.push([channel, msg]);
}

const hostOfUrl = (u) => { try { return new URL(u).hostname; } catch (_) { return ''; } };

// Pages that belong to the search engine stay in the window (more results,
// images, next page); anything else is a chosen result.
function isEnginePage(url) {
  const host = hostOfUrl(url);
  return !!host && (host === searchState.engineHost || /^consent\./.test(host));
}

function chooseResult(url, background) {
  if (!isWeb(url)) return;
  if (background) { createTab(url, false); return; }
  closeSearch();
  const t = activeTab();
  if (t) { t.view.webContents.loadURL(url).catch(() => {}); t.view.webContents.focus(); }
}

function ensureSearchViews() {
  if (!searchOverlay) {
    searchOverlay = new WebContentsView({
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    searchOverlay.setBackgroundColor('#00000000');
    searchOverlay.webContents.on('will-navigate', (e) => e.preventDefault());
    searchOverlay.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    searchOverlay.webContents.on('did-finish-load', () => {
      searchOverlayReady = true;
      for (const [ch, m] of searchPending.splice(0)) searchOverlay.webContents.send(ch, m);
    });
    searchOverlay.webContents.loadFile(path.join(__dirname, 'ui', 'search.html'));
  }
  if (!searchResults) {
    const view = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } });
    view.setBackgroundColor('#0B0E16');
    const wc = view.webContents;
    wireConnectionErrors(wc);
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (isEnginePage(url)) wc.loadURL(url).catch(() => {});
      else chooseResult(url, disposition === 'background-tab');
      return { action: 'deny' };
    });
    const intercept = (e, url) => {
      if (isEnginePage(url) || !isWeb(url)) return;
      e.preventDefault();
      chooseResult(url, false);
    };
    wc.on('will-navigate', intercept);
    wc.on('will-redirect', intercept);
    wc.on('before-input-event', (_e, input) => { if (input.type === 'keyDown' && input.key === 'Escape') closeSearch(); });
    const reveal = () => {
      if (!searchOpen || searchMode !== 'results' || !searchResults || searchResults.shown) return;
      searchResults.shown = true;
      layoutSearch();
      toOverlay('search:ready');
    };
    wc.on('dom-ready', () => setTimeout(reveal, 120));
    wc.on('did-stop-loading', reveal);
    wc.on('did-navigate', (_e, url) => { searchState.url = url; });
    wc.on('did-navigate-in-page', (_e, url, main) => { if (main) searchState.url = url; });
    searchResults = { view, shown: false };
  }
}

// The picture of the page behind, blurred in the window's background.
async function captureBehind() {
  const t = activeTab();
  if (!t || !isLive(t)) return '';
  try {
    const img = await t.view.webContents.capturePage();
    if (!img.isEmpty()) return `data:image/jpeg;base64,${img.resize({ width: 900 }).toJPEG(55).toString('base64')}`;
  } catch (_) { /* no picture, plain dim background */ }
  return '';
}

// Typing in the address bar opens the Yard Search window straight away,
// with the suggestions inside it.
function typeSearch(payload) {
  clearTimeout(typingCloseTimer);
  const items = payload.items.slice(0, 12);
  const engine = SEARCH_ENGINES[getSettings().searchEngine] || SEARCH_ENGINES.brave;
  ensureSearchViews();
  const first = !searchOpen;
  if (searchResults.shown) {
    searchResults.shown = false;
    try { win.contentView.removeChildView(searchResults.view); } catch (_) { /* hidden */ }
  }
  searchMode = 'typing';
  typingRows = items.length;
  typingHeads = new Set(items.map((i) => i.group || 'search')).size;
  typingFilter = FILTERS.includes(payload.filter) ? payload.filter : 'all';
  if (payload.peek === false && peekUrl) { peekUrl = ''; toOverlay('search:peek', null); }
  searchOpen = true;
  layoutSearch();
  const query = String(payload.query || '');
  toOverlay('search:typing', {
    query, items, selected: Number(payload.selected), engine: engine.name, first, filter: typingFilter,
  });
  updateCard(query);
  keepTyping();
  if (first) {
    captureBehind().then((snap) => { if (snap && searchOpen) toOverlay('search:snapshot', snap); });
    push();
  }
}

// Showing the search window can take the keyboard away from the address bar
// (seen on Windows), so the next letters went nowhere. Give it straight back
// while the person is typing, but never take focus from another program.
function keepTyping() {
  const back = () => {
    if (!win || win.isDestroyed() || !searchOpen || searchMode !== 'typing') return;
    if (win.isFocused() && !win.webContents.isFocused()) win.webContents.focus();
  };
  back();
  setTimeout(back, 0);
  setTimeout(back, 80);
}

// ---- instant answers while typing

const rateCache = new Map(); // base currency -> { at, rates, updated }
async function rates(base) {
  const hit = rateCache.get(base);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) return hit;
  const res = await net.fetch(`https://open.er-api.com/v6/latest/${base}`);
  if (!res.ok) throw new Error('rates');
  const j = await res.json();
  if (j.result !== 'success' || !j.rates) throw new Error('rates');
  const out = { at: Date.now(), rates: j.rates, updated: j.time_last_update_utc || '' };
  rateCache.set(base, out);
  return out;
}

const weatherCache = new Map();
async function weatherNow(city) {
  const hit = weatherCache.get(city.id);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.data;
  const res = await net.fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}`
    + '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto');
  if (!res.ok) throw new Error('weather');
  const data = await res.json();
  weatherCache.set(city.id, { at: Date.now(), data });
  return data;
}

async function cardFor(query) {
  const d = instant.detect(query, CITIES, here().currency || 'USD');
  if (!d) return null;
  if (d.kind === 'calc') {
    return { kind: 'calc', title: d.value.toLocaleString('en-US', { maximumFractionDigits: 10 }), sub: `${d.expr.replace(/[?=\s]+$/, '')} =` };
  }
  if (d.kind === 'currency') {
    const r = await rates(d.from);
    const rate = r.rates[d.to];
    if (!rate) return null;
    const day = r.updated ? new Date(r.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    return {
      kind: 'currency',
      title: instant.money(d.to, d.amount * rate),
      sub: `${instant.money(d.from, d.amount)} in ${instant.NAMES[d.to]} · 1 ${d.from} = ${rate.toFixed(4)} ${d.to}${day ? ` · rates of ${day}` : ''}`,
      note: 'Rates by ExchangeRate-API. Banks and cambios charge their own rate.',
      link: 'https://www.exchangerate-api.com',
    };
  }
  if (d.kind === 'weather') {
    const city = d.city || CITIES.find((c) => c.id === getSettings().city) || CITIES[0];
    const w = await weatherNow(city);
    const c = w.current || {};
    const day = w.daily || {};
    const rain = day.precipitation_probability_max && day.precipitation_probability_max[0];
    return {
      kind: 'weather',
      title: `${Math.round(c.temperature_2m)}° · ${instant.weatherWords(c.weather_code)}`,
      sub: `${city.name} · feels like ${Math.round(c.apparent_temperature)}° · high ${Math.round(day.temperature_2m_max[0])}°, low ${Math.round(day.temperature_2m_min[0])}°${rain != null ? ` · ${rain}% chance of rain today` : ''}`,
      note: 'Weather from Open-Meteo.',
    };
  }
  if (d.kind === 'bible') {
    return { kind: 'bible', title: d.ref, sub: 'Read and study it in Berean, beside this page', action: 'berean' };
  }
  if (d.kind === 'booking') {
    return { kind: 'booking', title: 'Book with AISmartBooking', sub: 'Open your booking page and see open times', link: 'https://aismartbooking.com' };
  }
  return null;
}

let cardSeq = 0;
function updateCard(query) {
  const seq = ++cardSeq;
  cardFor(query).then((card) => {
    if (seq !== cardSeq || !searchOpen || searchMode !== 'typing') return;
    const had = !!typingCard;
    typingCard = card;
    if (had !== !!card) layoutSearch();
    toOverlay('search:card', card);
  }).catch(() => {
    if (seq !== cardSeq || !typingCard) return;
    typingCard = null;
    layoutSearch();
    toOverlay('search:card', null);
  });
}

// ---- Yard Answer

function answerLocation() {
  const code = getSettings().country;
  const city = CITIES.find((c) => c.id === getSettings().city);
  return city && city.country === code ? { city: city.name, country: code } : { country: code };
}

function stopAnswer() {
  if (answerRun) { try { answerRun.controller.abort(); } catch (_) { /* done */ } }
  answerRun = null;
}

async function runAnswer(query, earlier) {
  stopAnswer();
  const d = aiData();
  const key = aiKey(d.provider);
  const model = d.models[d.provider];
  const id = ++answerSeq;
  const send = (msg) => { if (answerRun && answerRun.id === id) toOverlay('answer:event', { id, ...msg }); };
  if (!key || !model) return;
  const controller = new AbortController();
  answerRun = { id, controller };
  send({ type: 'start', provider: ai.PROVIDERS[d.provider].name.replace(/ \(.*\)$/, '') });
  let wrote = false;
  const ask = () => ai.streamSearchAnswer({
      provider: d.provider, key, model, system: ai.answerPrompt(d.about, here()),
      question: earlier
        ? `Earlier I searched: ${earlier.question}\nYour answer was:\n${earlier.answer}\n\nMy follow-up question: ${query}`
        : query,
      location: answerLocation(), signal: controller.signal, fetchFn: net.fetch,
      onEvent: (e) => {
        if (e.type === 'cite' || e.type === 'sources') {
          const keep = (x) => isWeb(x.url);
          if (e.type === 'cite' && !keep(e)) return;
          if (e.type === 'sources') e = { ...e, list: e.list.filter(keep).slice(0, 8) };
        }
        if (e.type === 'text') wrote = true;
        send(e);
      },
    });
  try {
    try {
      await ask();
    } catch (err) {
      // The AI service's own hiccup before any words came: try once more.
      if (controller.signal.aborted || wrote || !(err instanceof ai.AiError) || err.status < 500) throw err;
      send({ type: 'step', stage: 'searching', retry: true });
      await new Promise((r) => setTimeout(r, 1500));
      if (controller.signal.aborted) throw err;
      await ask();
    }
    send({ type: 'done' });
  } catch (err) {
    if (!controller.signal.aborted) {
      send({ type: 'error', text: err instanceof ai.AiError ? err.message : 'Couldn’t reach the AI service. Check your internet connection.' });
    }
  } finally {
    if (answerRun && answerRun.id === id) answerRun = null;
  }
}

// Whether this search gets a Yard Answer straight away, or a button.
function answerPlan(query) {
  const mode = getSettings().aiAnswers;
  if (mode === 'off') return 'off';
  if (!aiReady()) return 'setup';
  if (mode === 'always' || (mode === 'questions' && instant.isQuestion(query))) return 'auto';
  return 'button';
}

// Whether a search should favour Trinidad and Tobago results.
function wantLocal(q, override) {
  if (typeof override === 'boolean') return override;
  const mode = getSettings().localBoost;
  return mode === 'always' || (mode === 'auto' && countries.isLocal(q, here()));
}

async function openSearch(query, localOverride, opts = {}) {
  const q = String(query || '').trim().slice(0, 500);
  if (!q) return;
  const engineId = getSettings().searchEngine;
  const local = wantLocal(q, localOverride);
  const engine = SEARCH_ENGINES[engineId] || SEARCH_ENGINES.brave;
  hideSuggestions();
  clearTimeout(typingCloseTimer);
  ensureSearchViews();
  const url = searchUrl(q, engineId, local, here());
  // AI answer engines are a conversation, not a list to pick from: they
  // open in the tab.
  if (engine.ai) {
    closeSearch();
    const t = activeTab();
    if (t && isLive(t)) { t.view.webContents.loadURL(url).catch(() => {}); t.view.webContents.focus(); }
    return;
  }
  searchState = { query: q, url, engineHost: hostOfUrl(engine.url), local };
  // A soft, blurred picture of the page behind the window.
  const snapshot = searchOpen ? '' : await captureBehind();
  searchMode = 'results';
  typingCard = null;
  cardSeq += 1;
  stopAnswer();
  let plan = answerPlan(q);
  if (opts.ask && plan !== 'setup') plan = 'auto';
  answerHeight = plan === 'off' ? 0 : answerHeight;
  if (searchResults.shown) {
    searchResults.shown = false;
    try { win.contentView.removeChildView(searchResults.view); } catch (_) { /* hidden */ }
  }
  searchOpen = true;
  layoutSearch();
  toOverlay('search:open', { query: q, engine: engine.name, snapshot, answer: plan, local, country: here().short });
  if (plan === 'auto') runAnswer(q);
  searchResults.view.webContents.loadURL(url).catch(() => {});
  setTimeout(() => {
    if (searchOpen && searchMode === 'results' && searchResults && !searchResults.shown && searchState.url === url) {
      searchResults.shown = true;
      layoutSearch();
      toOverlay('search:ready');
    }
  }, 4000);
  push();
}

function closeSearch(focusTab = true) {
  clearTimeout(typingCloseTimer);
  peekUrl = '';
  stopAnswer();
  typingCard = null;
  cardSeq += 1;
  if (!searchOpen) return;
  searchOpen = false;
  searchMode = 'results';
  for (const v of [searchResults && searchResults.view, searchOverlay]) {
    if (v) { try { win.contentView.removeChildView(v); } catch (_) { /* hidden */ } }
  }
  if (searchResults) {
    searchResults.shown = false;
    searchResults.view.webContents.loadURL('about:blank').catch(() => {});
  }
  toOverlay('search:closed');
  const t = activeTab();
  if (t && focusTab && isLive(t)) t.view.webContents.focus();
  push();
}

// ------------------------------------------------------------ side apps
// Apps that sit in the right-hand panel beside any page, like Berean. Each
// keeps its own page alive (WhatsApp stays signed in and gets messages);
// its own pages stay in the panel and other links open in a tab.
const SIDE_APPS = {
  aismartbooking: { name: 'AISmartBooking', url: 'https://aismartbooking.com/', hosts: /(^|\.)aismartbooking\.com$/i, width: 440 },
  whatsapp: { name: 'WhatsApp', url: 'https://web.whatsapp.com/', hosts: /(^|\.)whatsapp\.(com|net)$/i, width: 560 },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com/', hosts: /(^|\.)(instagram|facebook)\.com$/i, width: 440 },
  berean: { name: 'Berean', url: 'https://bereanapp.org/', hosts: /(^|\.)bereanapp\.org$/i, width: 420 },
};
const sideViews = {}; // id -> { view, badge }

function ensureSide(id) {
  if (sideViews[id]) return sideViews[id];
  const app = SIDE_APPS[id];
  const view = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  view.setBackgroundColor('#0B0E16');
  const wc = view.webContents;
  applyDarkSites(wc);
  const own = (url) => { try { return app.hosts.test(new URL(url).hostname); } catch (_) { return false; } };
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (disposition === 'new-window' && (isWeb(url) || url === 'about:blank')) {
      return { action: 'allow', overrideBrowserWindowOptions: popupOptions({}) }; // sign-in pop-ups
    }
    if (own(url)) wc.loadURL(url).catch(() => {});
    else if (isWeb(url)) createTab(url);
    return { action: 'deny' };
  });
  wc.on('did-create-window', (child) => wirePopup(child, {}));
  wc.on('will-navigate', (e, url) => {
    if (own(url) || /^https:\/\/accounts\.google\.com\//i.test(url)) return;
    e.preventDefault();
    if (isWeb(url)) createTab(url);
  });
  wireConnectionErrors(wc);
  // "(3) WhatsApp" in the title = 3 unread chats: shown on the sidebar button.
  wc.on('page-title-updated', (_e, title) => {
    const m = String(title).match(/^\((\d+)\)/);
    const n = m ? Number(m[1]) : 0;
    if (sideViews[id].badge !== n) { sideViews[id].badge = n; push(); }
  });
  wc.loadURL(app.url).catch(() => {});
  sideViews[id] = { view, badge: 0 };
  return sideViews[id];
}

function toggleSide(id) {
  if (!SIDE_APPS[id]) return;
  if (sideOpen === id) {
    sideOpen = null;
  } else {
    ensureSide(id);
    sideOpen = id;
    assistantOpen = false;
    if (thinkOpen) toggleThink(false);
  }
  layout();
  push();
  if (sideOpen) sideViews[sideOpen].view.webContents.focus();
}

function toggleBerean() { toggleSide('berean'); }

// ---- Think it through
function ensureThink() {
  if (thinkView) return thinkView;
  thinkView = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  thinkView.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#0B0E16' : '#F4F2EE');
  thinkView.webContents.setWindowOpenHandler(({ url }) => { if (isWeb(url)) createTab(url); return { action: 'deny' }; });
  thinkView.webContents.on('will-navigate', (e) => e.preventDefault());
  thinkView.webContents.on('did-finish-load', () => { thinkView.webContents.send('settings', settingsPayload()); thinkUrl = ''; refreshThink(); });
  thinkView.webContents.loadFile(path.join(__dirname, 'ui', 'think.html'));
  return thinkView;
}

function toggleThink(force) {
  const open = typeof force === 'boolean' ? force : !thinkOpen;
  if (open) { ensureThink(); thinkOpen = true; assistantOpen = false; thinkUrl = ''; }
  else thinkOpen = false;
  if (!thinkOpen && thinkView && win) { try { win.contentView.removeChildView(thinkView); } catch (_) { /* not attached */ } }
  layout();
  push();
  if (thinkOpen) refreshThink();
}

// Reads the active page (in its own isolated world, so the page can't interfere) and fills the panel.
async function refreshThink() {
  if (!thinkOpen || !thinkView || thinkView.webContents.isDestroyed()) return;
  let t = activeTab();
  // Comparing side by side: the panel stays on the article, not on the search beside it,
  // until you go to some other tab.
  if (thinkPinned && t) {
    const art = tabs.find((x) => x.id === thinkTabId);
    const fresh = Date.now() - thinkPinnedAt < 3000 && t.id > thinkTabId; // the search tab, just opened
    if (art && (t.id === art.id || splitPartner(art.id) === t.id || fresh)) t = art;
    else thinkPinned = false;
  }
  const url = t && isLive(t) ? t.view.webContents.getURL() : '';
  if (url === thinkUrl) return;
  thinkTabId = t ? t.id : null;
  thinkUrl = url;
  if (!isWeb(url) || privateLocked(t)) { thinkView.webContents.send('think:page', { empty: true }); return; }
  let page = null;
  try { page = await t.view.webContents.executeJavaScriptInIsolatedWorld(1999, [{ code: think.READ_PAGE }]); } catch (_) { page = null; }
  if (thinkUrl !== url || !thinkView) return;
  thinkLast = { url, ...think.review(page || { title: tabTitle(t) }, url) };
  thinkView.webContents.send('think:page', thinkLast);
}

// "What do other sources say?": the search opens on the other side of Side by Side.
function thinkSearch(kind) {
  const t = activeTab();
  if (!t || !isLive(t)) return;
  const url = t.view.webContents.getURL();
  const r = think.review({ headline: tabTitle(t) }, url);
  const q = (thinkLast && thinkLast.url === url ? thinkLast.queries : r.queries) || null;
  if (!q) return;
  let engine = getSettings().searchEngine;
  if (!SEARCH_ENGINES[engine] || SEARCH_ENGINES[engine].ai) engine = 'brave';
  thinkTabId = t.id;
  thinkPinned = true;
  thinkPinnedAt = Date.now();
  openOnOtherSide(t, searchUrl(kind === 'factcheck' ? q.factCheck : q.others, engine));
  // Keep the article as the active side; the search opens beside it.
  setTimeout(() => { if (tabs.some((x) => x.id === t.id) && activeId !== t.id) activateTab(t.id); }, 400);
}
let thinkLast = null;
let thinkTabId = null;
let thinkPinned = false;
let thinkPinnedAt = 0;

function toggleAssistant() {
  if (assistantOpen) {
    assistantOpen = false;
    layout();
    push();
    const t = activeTab();
    if (t) t.view.webContents.focus();
  } else openAssistant('');
}

// ----------------------------------------------------------- suggestions

function engineInfo() {
  return SEARCH_ENGINES[getSettings().searchEngine] || SEARCH_ENGINES.brave;
}

// Rows for the Yard Search window, in groups: the top match, actions,
// open tabs, Ask Yard, web search, then history and bookmarks. The address
// bar adds the search engine's suggestions to the "search" group.
const FILTERS = ['all', 'web', 'ask', 'tabs', 'history', 'bookmarks'];
function localSuggestions(text, filterId) {
  const typed = String(text || '').slice(0, 300);
  const filter = FILTERS.includes(filterId) ? filterId : 'all';
  const t = activeTab();
  const openTabs = tabs.filter((x) => !x.private).map((x) => ({ id: x.id, title: tabTitle(x), url: tabUrl(x), active: x === t }));
  const page = t && !t.private && isWeb(tabUrl(t)) ? { url: tabUrl(t), title: tabTitle(t) } : null;
  // A typed "/tabs ..." wins; otherwise a picked filter chip acts the same way.
  let pre = actions.prefix(typed);
  if (!pre && filter !== 'all' && filter !== 'web') pre = { kind: filter, text: typed.trim() };
  const words = pre ? pre.text : typed.trim();
  const base = suggest.build(pre ? words : typed, history.data, bookmarks.data, engineInfo().name);
  const host = (u) => hostOfUrl(u).replace(/^www\./, '');
  const out = [];
  let inline = pre ? '' : base.inline;

  // Open tabs; a tab of the site you're typing is the top match.
  const tabRows = pre && pre.kind === 'tabs' && !words
    ? openTabs.filter((x) => !x.active && isWeb(x.url)).slice(0, 8).map((x) => ({ id: x.id, title: x.title, url: x.url }))
    : ((!pre || pre.kind === 'tabs') && words ? actions.tabMatches(words, openTabs, pre ? 8 : 3) : []);
  const pages = base.items.filter((i) => i.type === 'history' || i.type === 'bookmark');
  const typedRow = base.items.find((i) => i.type === 'search' || i.type === 'url');
  let top = null;
  if (!pre && tabRows[0] && tabRows[0].strong) top = { kind: 'tab', row: tabRows.shift() };
  else if (!pre && pages[0] && inline && host(pages[0].url).startsWith(host(`https://${inline}`).split('/')[0])) top = { kind: 'page', row: pages.shift() };
  else if (!pre && typedRow && typedRow.type === 'url') top = { kind: 'url', row: typedRow };
  if (top && top.kind === 'tab') inline = '';

  const bare = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  const tabItem = (r, group) => ({ type: 'tab', group, title: r.title, url: r.url, value: r.url, fill: bare(r.url), action: `tab:${r.id}` });
  if (top) out.push(top.kind === 'tab' ? tabItem(top.row, 'top') : { ...top.row, group: 'top' });

  // Yard Recall: "the video about exercise I watched yesterday".
  const recallRows = [];
  const recallAsked = words && ((pre && pre.kind === 'history') || (!pre && recall.soundsLikeRecall(words) && !/\bdownload(s|ed)?\b/i.test(words)));
  if (recallAsked && recallStore) {
    for (const r of recall.search(words, history.data, recallStore.data, Date.now(), pre ? 8 : 4)) {
      recallRows.push({ type: 'history', group: 'recall', title: r.title, url: r.url, value: r.url, fill: bare(r.url),
        sub: [r.when = recall.when(r.time), r.snippet].filter(Boolean).join(' · ') });
    }
    if (aiReady() && words.split(/\s+/).length >= 3) {
      recallRows.push({ type: 'ask', group: 'recall', title: 'Ask Yard to look through your history', value: words, fill: typed,
        action: `recall-ai:${words}`, sub: recallRows.length ? 'If these aren’t it' : 'Yard reads your history list to find it' });
    }
    if (!pre) out.push(...recallRows);
  }

  const found = pre ? [] : actions.match(typed, { tabs: openTabs, page, theme: getSettings().theme, aiReady: aiReady() });
  const act = (a) => ({ type: 'action', group: 'action', title: a.title, sub: a.sub, value: a.title, fill: typed, action: a.action });
  // Downloaded files by name.
  const files = !pre || pre.kind === 'downloads' ? downloadMatches(words, pre ? 8 : 3) : [];
  const fileRows = files.map((f) => ({ type: 'download', group: 'download', title: f.name, value: f.name, fill: typed,
    action: `download:${f.id}`, alt: `download-show:${f.id}`, sub: `Downloaded ${recall.when(f.time)}` }));
  const fileFirst = fileRows.length && /\bdownload(s|ed)?\b/i.test(words);
  if (fileFirst) out.push(...fileRows);
  for (const a of found.filter((x) => x.strong)) out.push(act(a));
  // Yard Shortcuts: "reply to a customer can I book Saturday?", or "/" for all of them.
  const scRows = pre || workOn() ? [] : shortcutsLib.match(typed, shortcutList(), t ? tabUrl(t) : '').slice(0, 5).map(({ sc, input }) => {
    const where = sc.ai === 'auto' ? 'Yard picks the AI' : `Opens ${SEARCH_ENGINES[sc.ai] ? SEARCH_ENGINES[sc.ai].name : 'your AI'}`;
    return { type: 'action', group: 'action', title: input ? `${sc.name}: ${input}` : sc.name, value: sc.name, fill: typed,
      action: `shortcut:${sc.id}:${input}`.slice(0, 590), sub: input ? `Shortcut · ${where}` : `Shortcut · uses the words you select, or type after its name` };
  });
  out.push(...scRows);
  if (!fileFirst) out.push(...fileRows);
  for (const r of tabRows) out.push(tabItem(r, 'tab'));

  // Ask Yard: questions, longer phrases, or "/ask ...".
  const ask = pre && pre.kind === 'ask' ? words : (!pre && !found.some((x) => x.strong) && (instant.isQuestion(words) || words.split(/\s+/).length >= 4) && !(typedRow && typedRow.type === 'url') ? words : '');
  const askRow = ask && askSite(ask) !== '' ? { type: 'ask', group: 'ask', title: ask, value: ask, fill: typed, action: `ask:${ask}`, sub: (() => { const site = askSite(ask); return site ? `Opens in ${SEARCH_ENGINES[site].name}` : ''; })() } : null;
  if (askRow && pre) out.push(askRow);

  if (!pre || pre.kind === 'ask') {
    if (typedRow && !(top && top.kind === 'url') && (!pre || words)) out.push({ ...typedRow, group: 'search' });
  }
  if (askRow && !pre) out.push(askRow);
  for (const a of found.filter((x) => !x.strong)) out.push(act(a));
  if (recallRows.length && pre && pre.kind === 'history') {
    out.push(...recallRows);
  } else if (!pre || pre.kind === 'history' || pre.kind === 'bookmarks') {
    const keep = pre && pre.kind === 'bookmarks' ? pages.filter((p) => p.type === 'bookmark') : pages;
    for (const p of keep.slice(0, pre ? 8 : 3)) out.push({ ...p, group: 'page' });
  }
  const shown = pre ? pre.kind : filter;
  if (filter === 'web' && !pre) {
    const web = out.filter((x) => x.group === 'search' || (x.group === 'top' && x.type === 'url'));
    return { items: web, inline: '', noRemote: false, filter: 'web' };
  }
  return { items: out.slice(0, 10), inline, noRemote: !!pre, filter: shown };
}

// The search engine's suggestions. Sends what was typed to that engine,
// so it can be switched off in Settings; never for addresses.
async function remoteSuggestions(text) {
  const t = String(text || '').trim().slice(0, 200);
  if (!t || !getSettings().searchSuggestions || /^\S+\.\S+$/.test(t) && !/\s/.test(t)) return [];
  if (remoteSuggest) remoteSuggest.abort();
  const controller = new AbortController();
  remoteSuggest = controller;
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await net.fetch(engineInfo().suggest + encodeURIComponent(t), {
      signal: controller.signal, credentials: 'omit', headers: { accept: 'application/json' },
    });
    if (!res.ok) return [];
    const body = await res.text();
    if (body.length > 100000) return [];
    return suggest.parseRemote(t, JSON.parse(body));
  } catch (_) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function ensureSuggestView() {
  if (suggestView) return suggestView;
  suggestView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  suggestView.setBackgroundColor('#00000000');
  suggestView.webContents.on('did-finish-load', () => {
    suggestView.webContents.send('settings', settingsPayload());
  });
  suggestView.webContents.on('will-navigate', (e) => e.preventDefault());
  suggestView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  suggestView.webContents.loadFile(path.join(__dirname, 'ui', 'suggest.html'));
  return suggestView;
}

function showSuggestions(payload) {
  if (!payload || !Array.isArray(payload.items) || !payload.rect) return;
  if (getSettings().searchWindow && !payload.small) {
    if (suggestShown) { suggestShown = false; try { win.contentView.removeChildView(suggestView); } catch (_) { /* hidden */ } }
    typeSearch(payload);
    return;
  }
  const view = ensureSuggestView();
  const items = payload.items.slice(0, 10);
  const scale = uiScale();
  const r = payload.rect;
  const rowH = 38;
  const height = Math.round((items.length * rowH + 14) * scale);
  view.setBounds({
    x: Math.max(0, Math.round(Number(r.x) || 0)),
    y: Math.round(Number(r.y) || 0),
    width: Math.max(200, Math.round(Number(r.width) || 400)),
    height,
  });
  view.webContents.send('suggest:items', { items, selected: Number(payload.selected), query: String(payload.query || '') });
  win.contentView.addChildView(view); // on top of the page and the assistant
  suggestShown = true;
}

function hideSuggestions() {
  // The typing window closes a moment later, so pressing Enter on a search
  // can turn it straight into the results instead of closing and reopening.
  if (searchOpen && searchMode === 'typing') {
    clearTimeout(typingCloseTimer);
    typingCloseTimer = setTimeout(() => { if (searchMode === 'typing') closeSearch(false); }, 220);
  }
  if (!suggestView || !suggestShown) return;
  suggestShown = false;
  try { win.contentView.removeChildView(suggestView); } catch (_) { /* not shown */ }
}

// ------------------------------------------------------------------ import

const IMPORT_MAX_CSV = 20 * 1024 * 1024;

async function importFromBrowser(browserId, profileDir, what) {
  const browser = importer.browserRoots().find((b) => b.id === browserId);
  if (!browser || !importer.listProfiles(browser.dir).some((p) => p.dir === profileDir)) {
    return { error: 'That browser profile was not found.' };
  }
  const dir = path.join(browser.dir, profileDir);
  const result = { bookmarks: 0, history: 0, errors: [] };

  if (what && what.bookmarks) {
    try {
      const merged = bmk.mergeImport(bookmarks.data, importer.readBookmarks(path.join(dir, 'Bookmarks')));
      bookmarks.data = merged.list;
      result.bookmarks = merged.added;
      result.organised = merged.organised;
      bookmarks.save();
      await importChromeIcons(dir);
      queueBookmarkIcons();
    } catch (err) {
      result.errors.push(err.code === 'ENOENT' ? 'No bookmarks were found in that profile.' : 'Bookmarks could not be read.');
    }
  }

  if (what && what.history) {
    const tmp = path.join(os.tmpdir(), `yard-history-${process.pid}-${Date.now()}.db`);
    try {
      fs.copyFileSync(path.join(dir, 'History'), tmp);
      const rows = await importer.readHistory(tmp, MAX_HISTORY);
      const seen = new Set(history.data.map((h) => `${h.url} ${h.time}`));
      const fresh = rows.filter((r) => !seen.has(`${r.url} ${r.time}`));
      history.data = history.data.concat(fresh).sort((a, b) => b.time - a.time).slice(0, MAX_HISTORY);
      history.save();
      result.history = fresh.length;
    } catch (err) {
      result.errors.push(err.code === 'ENOENT'
        ? 'No history was found in that profile.'
        : `History could not be read. Close ${browser.name} completely and try again.`);
    } finally {
      fs.rm(tmp, { force: true }, () => {});
    }
  }
  if (what && what.tabs) {
    try {
      const open = chromeSession.readOpenTabs(dir).slice(0, 60);
      const have = new Set(tabs.map((t) => tabUrl(t)));
      let n = 0;
      for (const t of open) {
        if (have.has(t.url)) continue;
        createTab(t.url, false, { sleep: { title: t.title } });
        n += 1;
      }
      result.tabs = n;
      if (!open.length) result.errors.push(`No open tabs were found in ${browser.name}.`);
    } catch (_) {
      result.errors.push('Open tabs could not be read.');
    }
  }

  if (what && what.addresses) {
    const tmp = path.join(os.tmpdir(), `yard-webdata-${process.pid}-${Date.now()}.db`);
    try {
      fs.copyFileSync(path.join(dir, 'Web Data'), tmp);
      const SQL = await importer.loadSql();
      const db = new SQL.Database(fs.readFileSync(tmp));
      let found;
      try { found = addr.readFromDb(db); } finally { db.close(); }
      result.addresses = addr.merge(addressStore.data, found);
      addressStore.save();
    } catch (err) {
      result.errors.push(err.code === 'ENOENT'
        ? 'No saved addresses were found in that profile.'
        : `Saved addresses could not be read. Close ${browser.name} completely and try again.`);
    } finally {
      fs.rm(tmp, { force: true }, () => {});
    }
  }
  push();
  return result;
}

// ------------------------------------------------------------ site icons
// Bookmarks show each site's icon, like Chrome. Icons come from Chrome's
// own icon file on import, from pages as they are visited, or are fetched
// once from the site (its /favicon.ico or the icon its home page names).

let favStore = null; // host -> { d: 32px PNG data URL } or { fail: time }
const favMenuCache = new Map();
let favChangedTimer = null;
const favQueue = [];
const favQueued = new Set();
let favActive = 0;

const hostKey = (url) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch (_) { return ''; } };

function iconFromBuffer(buf) {
  let img = null;
  try {
    const ico = favicons.decodeIco(buf);
    if (ico && ico.png) img = nativeImage.createFromBuffer(ico.png);
    else if (ico && ico.bgra) img = nativeImage.createFromBitmap(ico.bgra, { width: ico.width, height: ico.height });
    else img = nativeImage.createFromBuffer(buf);
  } catch (_) { img = null; }
  if (!img || img.isEmpty()) return null;
  const { width } = img.getSize();
  if (width < 8) return null;
  return img.resize({ width: 32, height: 32, quality: 'best' }).toDataURL();
}

function saveIcon(host, dataUrl) {
  if (!host || !favStore) return;
  favStore.data[host] = dataUrl ? { d: dataUrl } : { fail: Date.now() };
  favStore.save();
  favMenuCache.delete(host);
  clearTimeout(favChangedTimer);
  favChangedTimer = setTimeout(() => sendToUi('favicons-changed'), 400);
}

async function fetchBytes(url, max = 400 * 1024) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await net.fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > max) return null;
    return { buf, type };
  } catch (_) { return null; } finally { clearTimeout(timer); }
}

async function findIcon(host, hint) {
  const tries = [];
  if (hint && isWeb(hint)) tries.push(hint);
  tries.push(`https://${host}/favicon.ico`);
  for (const u of tries) {
    const r = await fetchBytes(u);
    if (r && !/html|svg/i.test(r.type)) { const d = iconFromBuffer(r.buf); if (d) return d; }
  }
  for (const page of [`https://${host}/`, `https://www.${host}/`]) {
    const r = await fetchBytes(page, 2 * 1024 * 1024);
    if (!r || !/html/i.test(r.type)) continue;
    const link = favicons.iconLinkFromHtml(r.buf.toString('utf8'), page);
    if (!link) continue;
    const img = await fetchBytes(link);
    if (img) { const d = iconFromBuffer(img.buf); if (d) return d; }
  }
  return null;
}

function queueIcon(host, hint, front) {
  if (!host || favQueued.has(host)) return;
  const have = favStore && favStore.data[host];
  if (have && (have.d || Date.now() - (have.fail || 0) < 7 * 24 * 3600 * 1000)) return;
  favQueued.add(host);
  (front ? favQueue.unshift : favQueue.push).call(favQueue, { host, hint });
  pumpIcons();
}

function pumpIcons() {
  while (favActive < 3 && favQueue.length) {
    const { host, hint } = favQueue.shift();
    favActive += 1;
    findIcon(host, hint)
      .then((d) => saveIcon(host, d))
      .catch(() => saveIcon(host, null))
      .finally(() => { favActive -= 1; favQueued.delete(host); pumpIcons(); });
  }
}

function queueBookmarkIcons() {
  for (const b of bookmarks.data) if (isWeb(b.url)) queueIcon(hostKey(b.url));
}

const bookmarkHosts = () => new Set(bookmarks.data.filter((b) => isWeb(b.url)).map((b) => hostKey(b.url)));

// Icons from Chrome's own "Favicons" database, for the imported bookmarks.
async function importChromeIcons(profileDir) {
  const tmp = path.join(os.tmpdir(), `yard-favicons-${process.pid}-${Date.now()}.db`);
  let added = 0;
  try {
    fs.copyFileSync(path.join(profileDir, 'Favicons'), tmp);
    const SQL = await importer.loadSql();
    const db = new SQL.Database(fs.readFileSync(tmp));
    try {
      const want = bookmarkHosts();
      const best = new Map();
      const r = db.exec('SELECT m.page_url, b.image_data, b.width FROM icon_mapping m JOIN favicon_bitmaps b ON b.icon_id = m.icon_id');
      for (const [pageUrl, data, width] of (r[0] ? r[0].values : [])) {
        const host = hostKey(pageUrl);
        if (!want.has(host) || !data) continue;
        const score = Math.abs(Number(width) - 32);
        const cur = best.get(host);
        if (!cur || score < cur.score) best.set(host, { score, data });
      }
      for (const [host, { data }] of best) {
        const d = iconFromBuffer(Buffer.from(data));
        if (d) { favStore.data[host] = { d }; favMenuCache.delete(host); added += 1; }
      }
      favStore.save();
      sendToUi('favicons-changed');
    } finally { db.close(); }
  } catch (_) { /* no icon file: they'll be fetched instead */ } finally {
    fs.rm(tmp, { force: true }, () => {});
  }
  return added;
}

const fileIcon = (name) => {
  const img = nativeImage.createEmpty();
  img.addRepresentation({ scaleFactor: 1, buffer: fs.readFileSync(path.join(__dirname, 'ui', 'brand', `${name}-16.png`)) });
  img.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(path.join(__dirname, 'ui', 'brand', `${name}-32.png`)) });
  return img;
};
let folderIcon = null;
let globeIcon = null;

function menuIconFor(url) {
  const host = hostKey(url);
  const have = favStore && favStore.data[host];
  if (!have || !have.d) {
    if (!globeIcon) globeIcon = fileIcon('globe');
    return globeIcon;
  }
  if (favMenuCache.has(host)) return favMenuCache.get(host);
  const big = nativeImage.createFromDataURL(have.d);
  const img = nativeImage.createEmpty();
  img.addRepresentation({ scaleFactor: 1, buffer: big.resize({ width: 16, height: 16, quality: 'best' }).toPNG() });
  img.addRepresentation({ scaleFactor: 2, buffer: big.toPNG() });
  favMenuCache.set(host, img);
  return img;
}
function menuFolderIcon() {
  if (!folderIcon) folderIcon = fileIcon('folder');
  return folderIcon;
}

// ---------------------------------------------------- address filling

let fillView = null;
let fillShown = false;
let fillTarget = null; // webContents of the page asking
let fillHideTimer = null;

function ensureFillView() {
  if (fillView) return fillView;
  fillView = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  fillView.setBackgroundColor('#00000000');
  fillView.webContents.on('will-navigate', (e) => e.preventDefault());
  fillView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fillView.webContents.loadFile(path.join(__dirname, 'ui', 'fill.html'));
  return fillView;
}

function showFill(tab, rect) {
  const list = addressStore ? addressStore.data : [];
  if (!list.length || !win || tab !== activeTab()) return;
  clearTimeout(fillHideTimer);
  const view = ensureFillView();
  const wc = tab.view.webContents;
  const z = wc.getZoomFactor();
  const b = tab.view.getBounds();
  const n = Math.min(list.length, 5);
  const height = n * 54 + 52;
  const width = Math.max(300, Math.min(440, Math.round(rect.w * z)));
  let x = b.x + Math.round(rect.x * z);
  let y = b.y + Math.round((rect.y + rect.h) * z) + 4;
  const [ww, wh] = win.getContentSize();
  x = Math.max(b.x, Math.min(x, ww - width - 8));
  if (y + height > wh) y = Math.max(b.y, b.y + Math.round(rect.y * z) - height - 4);
  view.setBounds({ x, y, width, height });
  const items = list.slice(0, 5).map((a) => ({ id: a.id, title: a.name || a.organization || a.line1 || 'Address', sub: [a.line1, a.city, a.country].filter(Boolean).join(', ') }));
  const send = () => view.webContents.send('addresses:list', { items });
  if (view.webContents.isLoading()) view.webContents.once('did-finish-load', send); else send();
  win.contentView.addChildView(view);
  fillShown = true;
  fillTarget = wc;
  // A new popup can take the keyboard focus; give it back to the page.
  if (!wc.isFocused()) wc.focus();
}

function hideFill(now) {
  clearTimeout(fillHideTimer);
  const go = () => {
    if (!fillShown || !fillView) return;
    fillShown = false;
    try { win.contentView.removeChildView(fillView); } catch (_) { /* hidden */ }
  };
  if (now) go(); else fillHideTimer = setTimeout(go, 200);
}

function setupAddressIpc() {
  ipcMain.on('addr:focus', (e, r) => {
    const from = webSender(e);
    if (!from || !r) return;
    const rect = { x: Number(r.x) || 0, y: Number(r.y) || 0, w: Number(r.w) || 200, h: Number(r.h) || 30 };
    showFill(from.tab, rect);
  });
  ipcMain.on('addr:blur', (e) => {
    if (fillTarget && e.sender === fillTarget) hideFill(false);
  });
  handle('addresses:pick', (id) => {
    const a = addressStore.data.find((x) => x.id === id);
    const wc = fillTarget;
    hideFill(true);
    if (id === 'manage') { openPage('addresses'); return; }
    if (!a || !wc || wc.isDestroyed()) return;
    const tab = tabOf(wc);
    // Only to the secure page that asked, and only if it is still showing.
    if (!tab || tab !== activeTab() || !loginOrigin(wc.getURL())) return;
    const { id: _id, ...fields } = a;
    wc.send('addr:fill', fields);
    wc.focus();
  });
  handle('addresses:get', () => addressStore.data.map((a) => ({ ...a })));
  handle('addresses:save', (a) => {
    if (!a || typeof a !== 'object') return null;
    const fields = addr.clean(a);
    if (addr.isEmpty(fields)) return null;
    const existing = typeof a.id === 'string' && addressStore.data.find((x) => x.id === a.id);
    if (existing) Object.assign(existing, fields);
    else addr.merge(addressStore.data, [fields]);
    addressStore.save();
    return true;
  });
  handle('addresses:remove', (id) => {
    addressStore.data = addressStore.data.filter((x) => x.id !== id);
    addressStore.save();
    return true;
  });
}

async function importPasswordsFile() {
  if (!vault.available) return { error: 'This computer cannot store passwords securely, so Yard will not save them.' };
  const pick = await dialog.showOpenDialog(win, {
    title: 'Choose the passwords file you exported',
    filters: [{ name: 'Passwords file (CSV)', extensions: ['csv'] }],
    properties: ['openFile'],
  });
  if (pick.canceled || !pick.filePaths[0]) return { canceled: true };
  const file = pick.filePaths[0];
  try {
    if (fs.statSync(file).size > IMPORT_MAX_CSV) return { error: 'That file is too large to be a passwords file.' };
    const parsed = importer.credentialsFromCsv(fs.readFileSync(file, 'utf8'));
    if (!parsed.valid) return { error: 'That file does not look like a passwords export. It needs url and password columns.' };
    const counts = vault.importMany(parsed.items);
    lastImportFile = file;
    return { ...counts, skipped: parsed.skipped, file: path.basename(file) };
  } catch (_) {
    return { error: 'That file could not be read.' };
  }
}

// ------------------------------------------------------------------ IPC

// Only Yard's own pages may send commands, and only from their main frame.
const trusted = (e) =>
  !!e.senderFrame && e.senderFrame === e.sender.mainFrame && isInternal(e.senderFrame.url);

// While work mode is on, the owner's private data and settings are locked.
const WORK_LOCKED = new Set([
  'settings:set', 'passwords:list', 'passwords:reveal', 'passwords:copy', 'passwords:remove', 'passwords:never-remove',
  'import:sources', 'import:browser', 'import:passwords-file', 'import:trash-file', 'data:export', 'data:clear',
  'privatelock:set', 'privatelock:off',
  'ai:set', 'ai:key', 'ai:key-remove', 'addresses:get', 'addresses:save', 'addresses:remove', 'tab:private', 'history:get',
  'history:remove', 'history:clear', 'ext:remove', 'ext:store',
  'shortcuts:get', 'shortcuts:save', 'shortcuts:delete', 'shortcuts:help', 'shortcuts:try',
]);
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!trusted(e)) return null;
    if (WORK_LOCKED.has(channel) && workOn()) return null;
    if (SCHOOL_LOCKED.has(channel) && schoolLocked()) return null;
    return fn(...args);
  });
}

function setupIpc() {
  handle('state:get', () => snapshot());
  handle('tab:new', () => { createTab(); });
  handle('passwords:prompt', (choice) => {
    if (['save', 'never', 'dismiss'].includes(choice)) answerPrompt(choice);
  });
  handle('passwords:list', () => vault.list());
  handle('insecure:continue', (url) => {
    let u;
    try { u = new URL(String(url)); } catch (_) { return; }
    if (u.protocol !== 'http:') return;
    insecureAllowed.add(u.host);
    const t = activeTab();
    if (t) t.view.webContents.loadURL(u.href).catch(() => {});
  });
  handle('danger:continue', (url) => {
    let u;
    try { u = new URL(String(url)); } catch (_) { return; }
    if (!isWeb(u.href)) return;
    dangerAllowed.add(u.hostname);
    const t = activeTab();
    if (t) t.view.webContents.loadURL(u.href).catch(() => {});
  });
  handle('data:export', (what) => exportData(what));
  handle('ext:list', () => ({ available: !!(exts && exts.available), list: exts ? exts.list() : [] }));
  handle('ext:remove', async (id) => (exts && typeof id === 'string' ? exts.remove(id) : false));
  handle('ext:options', (id) => {
    const url = exts && typeof id === 'string' ? exts.optionsUrl(id) : '';
    if (url) createTab(url);
  });
  handle('ext:store', () => { createTab(extensionsLib.STORE_URL); });
  handle('translate:run', () => { translatePage(); });
  handle('translate:original', () => { showOriginal(); });
  handle('news:get', (force) => localNews(force === true));
  handle('news:pictures', () => newsPictures());
  handle('news:saved', () => savedNews());
  handle('think:toggle', () => toggleThink());
  handle('think:search', (kind) => thinkSearch(String(kind || '')));
  handle('school:get', () => (schoolPolicy ? { on: true, name: schoolPolicy.school, level: schoolPolicy.level, unlocked: schoolUnlocked, hasPin: !!schoolPolicy.teacherPin, file: schoolFile } : { on: false }));
  const schoolTries = { n: 0, until: 0 };
  handle('school:unlock', (pin) => {
    if (!schoolPolicy) return { ok: false };
    if (!schoolPolicy.teacherPin) return { ok: false, error: 'This school file has no teacher PIN, so settings stay locked.' };
    if (Date.now() < schoolTries.until) return { ok: false, error: 'Too many tries. Wait a minute.' };
    if (!school.checkTeacherPin(String(pin || ''), schoolPolicy.teacherPin)) {
      schoolTries.n += 1;
      if (schoolTries.n >= 5) { schoolTries.n = 0; schoolTries.until = Date.now() + 60 * 1000; }
      return { ok: false, error: 'That PIN is not right.' };
    }
    schoolTries.n = 0;
    schoolUnlocked = true;
    push(); broadcastSettings();
    return { ok: true };
  });
  handle('school:lock', () => { schoolUnlocked = false; push(); broadcastSettings(); return { ok: true }; });
  handle('work:get', () => ({ on: workOn(), sites: workStore.data.sites.slice(), suggested: suggestedWorkSites() }));
  handle('work:start', (pin, sites) => {
    if (workOn()) return { ok: false, error: 'Work mode is already on.' };
    if (!work.validPin(String(pin || ''))) return { ok: false, error: 'Choose a PIN of 4 to 8 digits.' };
    const list = work.cleanSites(sites);
    if (!list.length) return { ok: false, error: 'Add at least one website staff may use.' };
    const { salt, hash } = work.hashPin(String(pin));
    workStore.data = { on: true, salt, hash, sites: list };
    workStore.save();
    // Private tabs close; Yard's private pages close too.
    for (const t of tabs.slice()) {
      const page = pageNameOf(tabUrl(t));
      if (t.private || (page && !WORK_PAGES.has(page))) closeTab(t.id);
    }
    broadcastSettings();
    push();
    return { ok: true };
  });
  handle('work:stop', (pin) => {
    if (!workOn()) return { ok: true };
    if (Date.now() < workTries.until) return { ok: false, error: `Too many tries. Wait ${Math.ceil((workTries.until - Date.now()) / 1000)} seconds.` };
    if (!work.checkPin(String(pin || ''), workStore.data.salt, workStore.data.hash)) {
      workTries.n += 1;
      if (workTries.n >= 5) { workTries.until = Date.now() + 60 * 1000; workTries.n = 0; }
      return { ok: false, error: 'That PIN is not right.' };
    }
    workTries.n = 0;
    workStore.data = { ...workStore.data, on: false };
    workStore.save();
    broadcastSettings();
    push();
    return { ok: true };
  });
  handle('privatelock:get', () => ({ on: privateLockOn() }));
  handle('privatelock:set', (pin) => {
    if (privateLockOn()) return { ok: false, error: 'The lock is already on.' };
    if (!work.validPin(String(pin || ''))) return { ok: false, error: 'Choose a PIN of 4 to 8 digits.' };
    const { salt, hash } = work.hashPin(String(pin));
    privateLockStore.data = { salt, hash };
    privateLockStore.save();
    privateUnlocked = false;
    layout(); push();
    return { ok: true };
  });
  const checkPrivatePin = (pin) => {
    if (Date.now() < privateTries.until) return { ok: false, error: `Too many tries. Wait ${Math.ceil((privateTries.until - Date.now()) / 1000)} seconds.` };
    if (!work.checkPin(String(pin || ''), privateLockStore.data.salt, privateLockStore.data.hash)) {
      privateTries.n += 1;
      if (privateTries.n >= 5) { privateTries.until = Date.now() + 60 * 1000; privateTries.n = 0; }
      return { ok: false, error: 'That PIN is not right.' };
    }
    privateTries.n = 0;
    return { ok: true };
  };
  handle('privatelock:off', (pin) => {
    if (!privateLockOn()) return { ok: true };
    const r = checkPrivatePin(pin);
    if (!r.ok) return r;
    privateLockStore.data = { salt: '', hash: '' };
    privateLockStore.save();
    layout(); push();
    return { ok: true };
  });
  handle('privatelock:unlock', (pin) => {
    const r = checkPrivatePin(pin);
    if (!r.ok) return r;
    privateUnlocked = true;
    hidePrivateLock();
    const t = activeTab();
    if (t && t.view) { win.contentView.addChildView(t.view); t.view.webContents.focus(); }
    layout(); push();
    return { ok: true };
  });
  handle('privatelock:leave', () => {
    const normal = [...tabs].reverse().find((t) => !t.private);
    if (normal) activateTab(normal.id); else createTab();
  });
  handle('find:open', () => openFind());
  handle('find:close', () => closeFind());
  handle('find:query', (text, direction) => findQuery(text, direction === 'back' ? 'back' : (direction === 'next' ? 'next' : '')));
  handle('tab:reopen', () => reopenClosedTab());
  handle('tab:private', () => { createTab(NEWTAB_URL, true, { private: true }); });
  handle('print', () => printPage());
  handle('suggest:local', (text, filter) => localSuggestions(text, filter));
  handle('suggest:remote', (text) => remoteSuggestions(text));
  handle('search:action', async (action) => {
    if (typeof action === 'string' && action.startsWith('recall-ai:')) {
      const q = action.slice(10).trim().slice(0, 300);
      const found = q ? await recallWithAi(q) : null;
      const bareUrl = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
      win.webContents.send('suggest:recall-ai', {
        query: q,
        failed: found === null,
        items: (found || []).map((r) => ({ type: 'history', group: 'recall', title: r.title, url: r.url, value: r.url, fill: bareUrl(r.url), sub: `${recall.when(r.time)} · found by Yard` })),
      });
      return;
    }
    runAction(action);
  });
  handle('search:peek', (url) => peekPage(typeof url === 'string' ? url.slice(0, 2000) : ''));
  handle('search:peek-summary', () => peekSummary(peekUrl));
  handle('search:peek-open', (newTab) => {
    const url = peekUrl;
    if (!url) return;
    peekUrl = '';
    closeSearch(false);
    const open = tabs.find((t) => !t.private && tabUrl(t) === url);
    if (open && !newTab) activateTab(open.id);
    else if (newTab) createTab(url, true);
    else { const t = activeTab(); if (t && isLive(t)) { t.view.webContents.loadURL(url).catch(() => {}); t.view.webContents.focus(); } }
  });
  handle('search:explore', (q) => {
    if (typeof q !== 'string' || !q.trim() || !searchOpen) return;
    openSearch(q.trim().slice(0, 300), undefined, { ask: true });
  });
  handle('search:follow-up', (question, answer, followUp) => {
    if (!searchOpen || searchMode !== 'results' || !aiReady()) return;
    if (typeof followUp !== 'string' || !followUp.trim()) return;
    runAnswer(followUp.trim().slice(0, 500), {
      question: String(question || searchState.query || '').slice(0, 500),
      answer: String(answer || '').slice(0, 6000),
    });
  });
  handle('suggest:show', (payload) => showSuggestions(payload));
  handle('suggest:hide', () => hideSuggestions());
  handle('search:filter', (id) => { if (FILTERS.includes(id)) win.webContents.send('suggest:filter', id); });
  handle('suggest:pick', (index) => {
    if (Number.isInteger(index)) win.webContents.send('suggest:picked', index);
    hideSuggestions();
  });
  handle('ai:settings', () => aiSettingsPayload());
  handle('ai:status', () => aiStatus());
  handle('ai:set', (key, value) => {
    const d = aiData();
    if (key === 'provider' && ai.PROVIDERS[value]) d.provider = value;
    else if (key === 'about' && typeof value === 'string') d.about = value.slice(0, 1500);
    else if (key === 'model' && typeof value === 'string' && /^[\w.:/-]{1,120}$/.test(value)) d.models[d.provider] = value;
    else return;
    aiStore.save();
    broadcastAi();
  });
  handle('ai:key', (provider, key) => aiSaveKey(String(provider), key));
  handle('ai:key-remove', (provider) => {
    const d = aiData();
    delete d.keys[provider];
    aiStore.save();
    broadcastAi();
  });
  handle('ai:models', async () => {
    const d = aiData();
    const key = aiKey(d.provider);
    if (!key) return { error: 'No key saved.' };
    try { return await ai.listModels(d.provider, key, net.fetch); } catch (err) {
      return { error: err instanceof ai.AiError ? err.message : 'Could not reach the AI service.' };
    }
  });
  handle('ai:page', async () => {
    const tab = activeTab();
    const url = tab ? tab.view.webContents.getURL() : '';
    return isWeb(url) ? { title: tab.view.webContents.getTitle() || url, url } : null;
  });
  ipcMain.handle('ai:ask', (e, id, messages, usePage) => {
    if (!trusted(e) || typeof id !== 'string' || id.length > 60) return false;
    aiAsk(e.sender, id, messages, usePage === 'tabs' ? 'tabs' : !!usePage);
    return true;
  });
  handle('ai:stop', (id) => { const c = aiRequests.get(id); if (c) c.abort(); });
  handle('assistant:toggle', () => toggleAssistant());
  handle('berean:toggle', () => toggleBerean());
  handle('side:toggle', (id) => toggleSide(String(id)));
  handle('search:close', () => closeSearch());
  handle('search:answer-height', (h) => {
    const v = Math.max(0, Math.min(2000, Math.round(Number(h) || 0)));
    if (v === answerHeight) return;
    answerHeight = v;
    if (searchOpen && searchMode === 'results') layoutSearch();
  });
  handle('search:local', (on) => { if (searchOpen && searchState.query) openSearch(searchState.query, !!on); });
  handle('search:ask', () => { if (searchOpen && searchState.query && aiReady()) runAnswer(searchState.query); });
  handle('search:open-result', (url, background) => { if (typeof url === 'string' && isWeb(url)) chooseResult(url, !!background); });
  handle('search:card-action', (what) => {
    if (what === 'berean') { closeSearch(false); if (sideOpen !== 'berean') toggleBerean(); return; }
    if (what === 'ai-settings') { closeSearch(false); openPage('settings'); return; }
    if (typeof what === 'string' && isWeb(what)) chooseResult(what, false);
  });
  // Typing in the start page's search box carries on in the address bar.
  handle('address:type', (text) => {
    if (typeof text !== 'string' || !win) return;
    win.webContents.focus();
    win.webContents.send('focus-address', text.slice(0, 2000));
  });
  handle('search:full', () => {
    const url = searchState.url && isWeb(searchState.url) ? searchState.url : '';
    closeSearch();
    const t = activeTab();
    if (url && t) t.view.webContents.loadURL(url).catch(() => {});
  });
  handle('search:query', (q) => { if (typeof q === 'string' && q.trim()) openSearch(q); });
  handle('assistant:open', (q) => openAssistant(typeof q === 'string' ? q : ''));
  handle('permission:answer', (choice) => {
    if (['allow', 'block', 'dismiss'].includes(choice)) answerPermission(choice);
  });
  handle('share:answer', (sourceId) => answerShare(sourceId));
  handle('permissions:list', () => sitePerms.list());
  handle('permissions:reset', (origin) => { if (typeof origin === 'string') sitePerms.reset(origin); });
  handle('passwords:reveal', (id) => (typeof id === 'string' ? vault.reveal(id) : null));
  handle('passwords:copy', (id) => {
    const value = typeof id === 'string' ? vault.reveal(id) : null;
    if (!value) return false;
    clipboard.writeText(value);
    // Clear it again after a minute, unless something else was copied since.
    setTimeout(() => { if (clipboard.readText() === value) clipboard.writeText(''); }, 60000);
    return true;
  });
  handle('passwords:remove', (id) => { if (typeof id === 'string') vault.remove(id); });
  handle('passwords:never-remove', (origin) => { if (typeof origin === 'string') vault.removeNever(origin); });
  handle('import:sources', () => importer.findBrowsers());
  handle('import:browser', (browserId, profileDir, what) => importFromBrowser(String(browserId), String(profileDir), what || {}));
  handle('import:passwords-file', () => importPasswordsFile());
  handle('import:trash-file', async () => {
    if (!lastImportFile) return false;
    try { await shell.trashItem(lastImportFile); lastImportFile = ''; return true; } catch (_) { return false; }
  });
  handle('zoom:step', (dir) => { zoom(Math.sign(Number(dir)) || 0); });
  handle('tab:close', (id) => { if (Number.isInteger(id)) askCloseTab(id); });
  handle('tab:activate', (id) => { if (Number.isInteger(id)) activateTab(id); });
  handle('page:open', (name) => { if (typeof name === 'string') openPage(name); });

  handle('features:get', () => require('./features.json'));
  handle('shortcuts:get', () => ({
    list: shortcutList(),
    starters: shortcutsLib.STARTERS,
    ais: shortcutsLib.AIS.map((id) => ({ id, name: id === 'auto' ? 'Auto (Yard picks)' : SEARCH_ENGINES[id].name })),
    limits: shortcutsLib.LIMITS,
  }));
  handle('shortcuts:save', (input) => {
    const list = shortcutList();
    const id = input && typeof input.id === 'string' && list.some((x) => x.id === input.id) ? input.id : shortcutsLib.newId();
    const sc = shortcutsLib.normalize(input, id);
    if (!sc) return { error: 'Give the shortcut a name and say what the AI should do.' };
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = sc;
    else if (list.length >= shortcutsLib.LIMITS.count) return { error: `You can keep up to ${shortcutsLib.LIMITS.count} shortcuts.` };
    else list.push(sc);
    shortcutStore.save();
    return { ok: true, shortcut: sc };
  });
  handle('shortcuts:delete', (id) => {
    const list = shortcutList();
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) { list.splice(i, 1); shortcutStore.save(); }
    return { ok: true };
  });
  handle('shortcuts:help', (idea) => {
    createTab(`${SEARCH_ENGINES.claude.url}?q=${encodeURIComponent(shortcutsLib.helpPrompt(typeof idea === 'string' ? idea : ''))}`, true);
  });
  handle('shortcuts:try', (id, text) => {
    if (typeof id === 'string') runShortcut(id, typeof text === 'string' ? text : '');
  });

  handle('nav:go', (text) => {
    // "?question" in the address bar asks the assistant instead.
    if (typeof text === 'string' && /^\?\s*\S/.test(text)) { openAssistant(text.replace(/^\?\s*/, '')); return; }
    if (typeof text === 'string' && text.trim() && getSettings().searchWindow && !looksLikeAddress(text)) {
      openSearch(text);
      return;
    }
    let url = resolveInput(text, getSettings().searchEngine);
    if (typeof text === 'string' && !looksLikeAddress(text) && !/^\?/.test(text.trim()) && wantLocal(text.trim())) {
      url = searchUrl(text.trim(), getSettings().searchEngine, true, here());
    }
    const tab = activeTab();
    if (!url || !tab) return;
    closeSearch();
    tab.view.webContents.loadURL(url).catch(() => {});
    tab.view.webContents.focus();
  });
  // Alt+Enter: open what was typed in a new tab (a search goes there too).
  handle('nav:go-new-tab', (text) => {
    if (typeof text !== 'string' || !text.trim()) return;
    let url = resolveInput(text, getSettings().searchEngine);
    if (!looksLikeAddress(text) && wantLocal(text.trim())) url = searchUrl(text.trim(), getSettings().searchEngine, true, here());
    if (!url) return;
    closeSearch(false);
    createTab(url, true);
  });
  handle('auth:answer', (user, pass) => { if (authView) authView.finish(user, pass); });
  handle('nav:back', () => {
    const tab = activeTab();
    if (tab && isLive(tab)) goBack(tab.view.webContents);
  });
  handle('nav:forward', () => {
    const tab = activeTab();
    if (tab) tab.view.webContents.navigationHistory.goForward();
  });
  handle('nav:reload', () => {
    const tab = activeTab();
    if (tab && isLive(tab)) reloadPage(tab.view.webContents);
  });
  handle('menu:open', (x, y) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    Menu.buildFromTemplate(mainMenuItems()).popup({ window: win, x: Math.round(x), y: Math.round(y) });
  });

  handle('bookmark:toggle', () => toggleBookmark());
  handle('page:copyLink', () => copyLink());
  handle('shot:open', (mode) => { if (mode === 'quick') quickShot(); else openScreenshot(String(mode || 'visible')); });
  handle('shot:get', () => shotPayload());
  handle('shot:retake', (mode) => retakeShot(String(mode || 'visible')));
  handle('shot:copy', (bytes) => copyShotHere(bytes));
  handle('shot:done', (bytes, copied) => finishScreenshot(bytes, !!copied));
  handle('shot:show', (file) => { if (typeof file === 'string' && /\.(png|jpe?g)$/i.test(file) && fs.existsSync(file)) shell.showItemInFolder(file); });
  handle('shot:close', () => closeScreenshot());
  handle('shottoast:copied', async (ok) => {
    // The note copied the picture; if it couldn't, try once more from here.
    if (!ok && lastShot) await copyShotHere(lastShot.png);
    focusPage();
    return true;
  });
  handle('shottoast:edit', () => openScreenshot('visible', true));
  handle('shottoast:hide', () => { hideShotToast(); focusPage(); });
  handle('shottoast:hold', (on) => { clearTimeout(shotToastTimer); if (!on) shotToastTimer = setTimeout(hideShotToast, 3000); });
  handle('split:dragStart', () => startSplitDrag());
  // The layer may be zoomed like Yard's own pages: turn its CSS pixels into window pixels.
  handle('split:drag', (x, y) => {
    const z = splitShield && !splitShield.webContents.isDestroyed() ? splitShield.webContents.getZoomFactor() : 1;
    moveSplit(Number(x) * z, Number(y) * z);
  });
  handle('split:menu', (x, y) => {
    if (!win) return;
    Menu.buildFromTemplate(sideBySideMenu()).popup({ window: win, x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) });
  });
  handle('split:toggle', () => toggleSideBySide());
  handle('split:tabDrag', (tabId, otherId) => startTabDrop(Number(tabId), Number(otherId)));
  handle('split:drop', (side) => finishTabDrop(String(side || '')));
  handle('split:tipDone', () => noteSplitUsed());
  handle('split:tipWanted', () => !(settingsStore && settingsStore.data.splitUsed) && tabs.filter((t) => !t.private).length >= 2);
  handle('split:dragEnd', () => endSplitDrag());
  handle('split:equal', () => { if (split) { split.ratio = 0.5; layout(); } });
  handle('tab:menu', (id, x, y) => {
    const tab = tabs.find((t) => t.id === id);
    if (!tab || !win) return;
    const items = [];
    if (inSplit(id)) {
      items.push({ label: 'Swap sides', click: () => swapSides() }, { label: 'End Side by Side', click: () => endSideBySide() });
    } else if (id !== activeId && activeTab() && tab.private === activeTab().private) {
      items.push({ label: 'Open Side by Side with this tab', click: () => openSideBySide(id) });
    } else if (id === activeId) {
      items.push({ label: 'Side by Side', submenu: sideBySideMenu() });
    }
    items.push({ type: 'separator' }, { label: 'Close tab', click: () => closeTab(id) });
    Menu.buildFromTemplate(items).popup({ window: win, x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) });
  });
  handle('favicons:get', () => {
    const out = {};
    if (!favStore) return out;
    for (const h of bookmarkHosts()) { const v = favStore.data[h]; if (v && v.d) out[h] = v.d; }
    return out;
  });
  // A folder on the bookmarks bar (or the » overflow, or Other bookmarks)
  // opens as a menu, with sub-folders as sub-menus.
  handle('bookmarks:menu', (spec, x, y) => {
    if (!spec || typeof spec !== 'object' || typeof x !== 'number' || typeof y !== 'number') return;
    const root = bmk.ROOTS.includes(spec.root) ? spec.root : null;
    const folderPath = Array.isArray(spec.path) ? spec.path.map(String).slice(0, 20) : [];
    if (!root) return;
    const open = (url) => { const t = activeTab(); if (t) t.view.webContents.loadURL(url).catch(() => {}); };
    const label = (t) => String(t).slice(0, 70).replace(/&/g, '&&');
    const build = (r, p, from, depth) => {
      const items = bmk.entriesFor(bookmarks.data, r, p).slice(Math.max(0, from || 0)).slice(0, 400).map((e) => (e.type === 'folder'
        ? { label: label(e.name), icon: menuFolderIcon(), submenu: depth < 12 ? build(r, e.path, 0, depth + 1) : [] }
        : { label: label(e.bookmark.title || e.bookmark.url), icon: menuIconFor(e.bookmark.url), click: () => open(e.bookmark.url) }));
      if (r === 'other' && p.length === 0 && depth === 0 && bmk.countIn(bookmarks.data, 'mobile', [])) {
        items.push({ type: 'separator' }, { label: 'Mobile bookmarks', icon: menuFolderIcon(), submenu: build('mobile', [], 0, 1) });
      }
      return items.length ? items : [{ label: '(empty)', enabled: false }];
    };
    Menu.buildFromTemplate(build(root, folderPath, Number(spec.from) || 0, 0))
      .popup({ window: win, x: Math.round(x), y: Math.round(y) });
  });
  handle('bookmark:context', (index, x, y) => {
    const b = Number.isInteger(index) && bookmarks.data[index];
    if (!b || !isWeb(b.url) || typeof x !== 'number' || typeof y !== 'number') return;
    Menu.buildFromTemplate([
      { label: 'Open in new tab', click: () => createTab(b.url) },
      { type: 'separator' },
      {
        label: 'Remove bookmark',
        click: () => {
          bookmarks.data = bookmarks.data.filter((x2) => x2.url !== b.url);
          bookmarks.save();
          push();
        },
      },
    ]).popup({ window: win, x: Math.round(x), y: Math.round(y) });
  });
  handle('data:clear', async () => {
    const ses = session.defaultSession;
    await ses.clearCache();
    await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'cachestorage', 'serviceworkers', 'shadercache', 'websql'] });
    clearTimeout(cookieTimer);
    try { fs.rmSync(cookieFile(), { force: true }); } catch (_) {}
    return true;
  });
  handle('bookmark:remove', (url) => {
    const index = bookmarks.data.findIndex((b) => b.url === url);
    if (index >= 0) {
      bookmarks.data.splice(index, 1);
      bookmarks.save();
      push();
    }
  });
  handle('bookmarks:get', () => bookmarks.data);

  handle('history:get', () => history.data.slice(0, 1000));
  handle('history:clear', () => {
    history.data = [];
    history.save();
    if (recallStore) { recallStore.data = {}; recallStore.save(); }
    return true;
  });

  handle('downloads:get', () => allDownloads().map((d) => ({ ...d, exists: hasFile(d) })));
  handle('download:delete', (id) => deleteDownload(id));
  handle('download:control', (id, what) => { if (typeof id === 'string' && ['pause', 'resume', 'cancel', 'retry'].includes(what)) controlDownload(id, what); });
  handle('download:open', (id) => openDownload(id));
  handle('download:show', (id) => {
    const d = findDownload(id);
    if (d && fs.existsSync(d.path)) shell.showItemInFolder(d.path);
  });
  handle('download:remove', (id) => forgetDownload(id));
  handle('downloads:clear', () => {
    privateDownloads = privateDownloads.filter((d) => downloadItems.has(d.id));
    downloads.data = downloads.data.filter((d) => d.state === 'progressing');
    downloads.save();
    push();
  });

  handle('settings:get', () => settingsPayload());
  handle('settings:set', (key, value) => { setSetting(key, value); });
}

// ----------------------------------------------------------------- menu

function sendToUi(channel) {
  if (win && !win.isDestroyed()) win.webContents.send(channel);
}

function mainMenuItems() {
  const now = activeTab();
  const here = now && isLive(now) && isWeb(now.view.webContents.getURL()) ? now.view.webContents.getURL() : '';
  return [
    { label: 'New tab', accelerator: 'CmdOrCtrl+T', click: () => createTab() },
    { label: 'New private tab', accelerator: 'CmdOrCtrl+Shift+N', click: () => createTab(NEWTAB_URL, true, { private: true }) },
    { label: 'Reopen closed tab', accelerator: 'CmdOrCtrl+Shift+T', enabled: closedTabs.length > 0, click: () => reopenClosedTab() },
    { type: 'separator' },
    { label: 'Side by Side', submenu: sideBySideMenu() },
    ...(wantDarkSites() && here ? [{ label: 'Keep this site light', type: 'checkbox', checked: keepsLight(here), click: () => toggleKeepLight() }] : []),
    { label: 'Reset this site…', click: () => resetSite() },
    { label: 'Install this site as an app…', click: () => installSiteApp() },
    { label: 'Copy link', click: () => { if (copyLink() && win) win.webContents.send('link:copied'); } },
    { label: 'Screenshot', accelerator: 'CmdOrCtrl+Shift+X', click: () => quickShot() },
    { label: 'Screenshot and mark up…', click: () => openScreenshot('visible') },
    { label: 'Think it through', click: () => toggleThink(true) },
    { label: 'Find on page…', accelerator: 'CmdOrCtrl+F', click: () => openFind() },
    { label: 'Print…', accelerator: 'CmdOrCtrl+P', click: () => printPage() },
    { label: 'Translate page to English', click: () => translatePage() },
    { type: 'separator' },
    { label: 'History', accelerator: 'CmdOrCtrl+H', click: () => openPage('history') },
    { label: 'Bookmarks', accelerator: 'CmdOrCtrl+Shift+O', click: () => openPage('bookmarks') },
    { label: 'Downloads', accelerator: 'CmdOrCtrl+J', click: () => openPage('downloads') },
    { label: 'Shortcuts', click: () => openPage('shortcuts') },
    { label: 'What Yard can do', click: () => openPage('features') },
    { label: 'Assistant', accelerator: 'CmdOrCtrl+Shift+A', click: () => toggleAssistant() },
    { label: 'Side panel', submenu: Object.entries(SIDE_APPS).map(([id, a]) => ({ label: a.name, click: () => toggleSide(id) })) },
    { label: 'Passwords', click: () => openPage('passwords') },
    { label: 'Addresses', click: () => openPage('addresses') },
    { label: 'Import from Chrome…', click: () => openPage('import') },
    { label: 'Settings', click: () => openPage('settings') },
    { type: 'separator' },
    { label: 'Zoom in', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(1) },
    { label: 'Zoom out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-1) },
    { label: 'Reset size', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
    { type: 'separator' },
    {
      label: 'Developer tools',
      accelerator: 'F12',
      click: () => { const t = activeTab(); if (t) t.view.webContents.toggleDevTools(); },
    },
    { type: 'separator' },
    { label: `Yard Browser ${app.getVersion()}`, enabled: false },
    { role: 'quit', label: 'Exit' },
  ];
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
  const reload = () => { const t = activeTab(); if (t && isLive(t)) reloadPage(t.view.webContents); };

  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => createTab() },
        { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => askCloseTab(activeId) },
        { label: 'New Private Tab', accelerator: 'CmdOrCtrl+Shift+N', click: () => createTab(NEWTAB_URL, true, { private: true }) },
        { label: 'Reopen Closed Tab', accelerator: 'CmdOrCtrl+Shift+T', click: () => reopenClosedTab() },
        { label: 'Find on Page', accelerator: 'CmdOrCtrl+F', click: () => openFind() },
        { label: 'Find Next', accelerator: 'F3', click: () => { const t = activeTab(); if (t && t.find) findQuery(t.find.text, 'next'); else openFind(); } },
        { label: 'Find Previous', accelerator: 'Shift+F3', click: () => { const t = activeTab(); if (t && t.find) findQuery(t.find.text, 'back'); } },
        { label: 'Print', accelerator: 'CmdOrCtrl+P', click: () => printPage() },
        { label: 'Focus Address Bar', accelerator: 'CmdOrCtrl+L', click: () => sendToUi('focus-address') },
        { label: 'Search', accelerator: 'CmdOrCtrl+K', visible: false, click: () => sendToUi('focus-address') },
        { label: 'Bookmark This Page', accelerator: 'CmdOrCtrl+D', click: () => toggleBookmark() },
        { label: 'History', accelerator: 'CmdOrCtrl+H', click: () => openPage('history') },
        { label: 'Assistant', accelerator: 'CmdOrCtrl+Shift+A', click: () => toggleAssistant() },
        { label: 'Side by Side', accelerator: 'CmdOrCtrl+Shift+S', click: () => toggleSideBySide() },
        { label: 'Screenshot', accelerator: 'CmdOrCtrl+Shift+X', click: () => quickShot() },
        { label: 'Bookmarks', accelerator: 'CmdOrCtrl+Shift+O', click: () => openPage('bookmarks') },
        { label: 'Downloads', accelerator: 'CmdOrCtrl+J', click: () => openPage('downloads') },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: reload },
        { label: 'Reload (F5)', accelerator: 'F5', visible: false, click: reload },
        { label: 'Back', accelerator: 'Alt+Left', click: () => { const t = activeTab(); if (t && isLive(t)) goBack(t.view.webContents); } },
        { label: 'Forward', accelerator: 'Alt+Right', click: () => { const t = activeTab(); if (t) t.view.webContents.navigationHistory.goForward(); } },
        { type: 'separator' },
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(1) },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-1) },
        { label: 'Reset Size', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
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

function hardenSession(ses = session.defaultSession) {

  // The user agent is set app-wide in cleanUserAgent(), not per session:
  // a per-session override makes Chromium stop sending client hints
  // (sec-ch-ua ...), and bank firewalls then treat the browser as a bot.

  const allowed = ALWAYS_ALLOWED;
  // Camera, microphone, location and notifications: ask once per site and
  // remember the answer. Only secure sites can ask. Everything else
  // (USB, serial, MIDI, reading the clipboard ...) stays blocked.
  // Yard's own screenshot note copies the picture without a click inside it, which
  // Chromium counts as the stronger clipboard permission. Only that note gets it.
  const shotNote = (wc) => !!(wc && shotToast && wc === shotToast.webContents && isInternal(wc.getURL()));
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (allowed.has(permission)) { callback(true); return; }
    if (permission === 'clipboard-read' && shotNote(wc)) { callback(true); return; }
    if (permission === 'openExternal') { callback(false); openInApp(wc, details && details.externalURL); return; }
    const tab = tabOf(wc);
    const origin = tab && secureOrigin(wc.getURL());
    // Screen sharing arrives as 'media' with no camera or microphone listed
    // (or as 'display-capture'); the screen picker bar asks the person.
    const noDevices = permission === 'media' && !(details && details.mediaTypes && details.mediaTypes.length);
    if (permission === 'display-capture' || noDevices) { callback(!!origin); return; }
    const kinds = perms.kindsFor(permission, details);
    if (!tab || !origin || !kinds) { callback(false); return; }
    const decision = siteDecision(tab, origin, kinds);
    if (decision !== 'ask') { callback(decision === 'allow'); return; }
    askPermission(tab, origin, kinds, callback);
  });
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    if (allowed.has(permission)) return true;
    if (permission === 'clipboard-read' && shotNote(wc)) return true;
    const kind = perms.kindForCheck(permission, details);
    const origin = secureOrigin(requestingOrigin);
    return !!(kind && origin && permsOf(wc && tabOf(wc)).get(origin, kind) === 'allow');
  });
  ses.setDisplayMediaRequestHandler((request, callback) => { askScreenShare(request, callback); });

  // Chromium client hints. Chrome sends these on every secure request;
  // Electron does not, and some bank firewalls then reject the browser as
  // a bot. The values are the true ones (brand "Chromium"), read from the
  // engine itself once the window has loaded.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://*/*'] }, (details, callback) => {
    const headers = details.requestHeaders;
    // Google sign-in: present as Firefox there, the one browser family Google accepts from Yard's engine.
    if (googleSignin.isGoogleSignIn(details.url)) {
      for (const k of Object.keys(headers)) if (/^(user-agent|sec-ch-ua.*)$/i.test(k)) delete headers[k];
      headers['User-Agent'] = googleSignin.firefoxUA(process.platform);
      callback({ requestHeaders: headers });
      return;
    }
    // School mode: YouTube's Restricted Mode, the way Google tells schools to turn it on.
    if (schoolPolicy && schoolPolicy.safeSearch && /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtube-nocookie\.com|googleapis\.com\/youtube|youtubei\.googleapis\.com)/i.test(details.url)) {
      headers['YouTube-Restrict'] = schoolPolicy.level === 'primary' ? 'Strict' : 'Moderate';
    }
    if (clientHints && !Object.keys(headers).some((k) => k.toLowerCase() === 'sec-ch-ua')) {
      headers['sec-ch-ua'] = clientHints.ua;
      headers['sec-ch-ua-mobile'] = '?0';
      headers['sec-ch-ua-platform'] = clientHints.platform;
    }
    callback({ requestHeaders: headers });
  });

  // Ad and tracker blocking.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    const up = httpsUpgrade(details);
    if (up && up.redirectURL) { callback({ redirectURL: up.redirectURL }); return; }
    if (up && up.insecure) {
      callback({ cancel: true });
      const wc = details.webContents || (details.webContentsId && require('electron').webContents.fromId(details.webContentsId));
      if (wc && !wc.isDestroyed()) showInsecurePage(wc, up.insecure, 'nohttps');
      return;
    }
    if (details.resourceType === 'mainFrame' && schoolPolicy && isWeb(details.url)) {
      const why = school.blockedReason(details.url, schoolPolicy);
      if (why) {
        callback({ cancel: true });
        const wc = details.webContents || (details.webContentsId && require('electron').webContents.fromId(details.webContentsId));
        if (wc && !wc.isDestroyed()) showInsecurePage(wc, details.url, `school-${why}`);
        return;
      }
      const safe = schoolPolicy.safeSearch ? school.safeSearchUrl(details.url) : null;
      if (safe) { callback({ redirectURL: safe }); return; }
    }
    if (details.resourceType === 'mainFrame' && workOn() && isWeb(details.url) && !work.allowed(details.url, workStore.data.sites)) {
      callback({ cancel: true });
      const wc = details.webContents || (details.webContentsId && require('electron').webContents.fromId(details.webContentsId));
      if (wc && !wc.isDestroyed()) showInsecurePage(wc, details.url, 'work');
      return;
    }
    if (details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') {
      const bad = dangerousHost(details.url);
      if (bad) {
        callback({ cancel: true });
        if (details.resourceType === 'mainFrame') {
          const wc = details.webContents || (details.webContentsId && require('electron').webContents.fromId(details.webContentsId));
          if (wc && !wc.isDestroyed()) showInsecurePage(wc, details.url, 'danger');
        }
        return;
      }
    }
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
    const check = () => autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    check();
    // Many people leave Yard open for days: look again every four hours.
    setInterval(check, 4 * 3600 * 1000);
  } catch (_) { /* updates are best-effort */ }
}

// ------------------------------------------------------------------ app

// ---- The window opens the way it was last left: same size and place, or
// maximized. The first time, it opens maximized.
let windowStore = null;
function savedBounds() {
  const s = windowStore && windowStore.data;
  if (!s || !s.bounds) return null;
  const b = s.bounds;
  if (![b.x, b.y, b.width, b.height].every(Number.isFinite) || b.width < 720 || b.height < 480) return null;
  // Only if it is still on a screen (a second monitor may be gone).
  const area = screen.getDisplayMatching(b).workArea;
  const overlapX = Math.min(b.x + b.width, area.x + area.width) - Math.max(b.x, area.x);
  const overlapY = Math.min(b.y + b.height, area.y + area.height) - Math.max(b.y, area.y);
  if (overlapX < 200 || overlapY < 120) return null;
  return { x: b.x, y: b.y, width: Math.min(b.width, area.width), height: Math.min(b.height, area.height) };
}
let windowSaveTimer = null;
function rememberWindow() {
  if (!win || win.isDestroyed() || !windowStore) return;
  clearTimeout(windowSaveTimer);
  windowSaveTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    const maximized = win.isMaximized() || win.isFullScreen();
    windowStore.data = { maximized, bounds: maximized || win.isMinimized() ? (windowStore.data.bounds || null) : win.getBounds() };
    windowStore.save();
  }, 400);
}

function createWindow(opts = {}) {
  const dark = nativeTheme.shouldUseDarkColors;
  const place = savedBounds();
  const firstTime = !windowStore || !windowStore.data || windowStore.data.maximized === undefined;
  win = new BrowserWindow({
    ...(place || { width: 1280, height: 820 }),
    show: false,
    minWidth: 720,
    minHeight: 480,
    title: 'Yard Browser',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: dark ? '#090C12' : '#DEDAD2',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: { x: 14, y: 12 } }
      : {
        titleBarOverlay: {
          color: dark ? '#090C12' : '#DEDAD2',
          symbolColor: dark ? '#F6F3EB' : '#242936',
          height: Math.round(TITLEBAR_H * uiScale()),
        },
      }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setMenuBarVisibility(false);
  // Started from an app's icon: Yard's own window waits, hidden, until it is wanted.
  if (!opts.hidden) {
    if (firstTime || windowStore.data.maximized) win.maximize();
    win.show();
  }
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  // Clicking Yard's toolbar closes the address popup.
  win.webContents.on('focus', () => hideFill(true));
  win.webContents.on('did-finish-load', () => { lastStage = ''; layout(); });
  // Fetch fresh headlines and pictures in the background as Yard opens.
  setTimeout(() => { localNews().then((r) => (r && r.items && r.items.length ? newsPictures() : null)).catch(() => {}); }, 1500);
  win.webContents.once('did-finish-load', async () => {
    try {
      const d = await win.webContents.executeJavaScript(
        'navigator.userAgentData ? JSON.stringify({ b: navigator.userAgentData.brands, p: navigator.userAgentData.platform }) : ""',
      );
      if (d) {
        const { b, p } = JSON.parse(d);
        const clean = (v) => String(v).replace(/["\\\r\n]/g, '');
        clientHints = {
          ua: b.map((x) => `"${clean(x.brand)}";v="${clean(x.version)}"`).join(', '),
          platform: `"${clean(p)}"`,
        };
      }
    } catch (_) { /* no client hints then */ }
  });
  win.on('resize', layout);
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, rememberWindow);
  win.on('enter-full-screen', layout);
  win.on('leave-full-screen', layout);
  win.on('page-title-updated', (e) => e.preventDefault());
  // Save the open tabs before the window takes them down.
  // Windows is shutting down or signing out: save sign-ins straight away.
  win.on('query-session-end', () => { saveSessionCookies(); });
  win.on('session-end', () => { saveSessionCookies(); });
  win.on('close', (e) => {
    if (downloadItems.size && !cookiesSavedForQuit) {
      const n = downloadItems.size;
      const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Keep downloading', 'Close Yard'], defaultId: 0, cancelId: 0,
        message: n === 1 ? 'A file is still downloading' : `${n} files are still downloading`, detail: 'Closing Yard now will stop it.'.replace('it.', n === 1 ? 'it.' : 'them.') });
      if (r === 0) { e.preventDefault(); return; }
    }
    clearTimeout(sessionTimer); saveSession(); sessionLocked = true;
    if (windowStore) {
      const maximized = win.isMaximized() || win.isFullScreen();
      windowStore.data = { maximized, bounds: maximized || win.isMinimized() ? (windowStore.data.bounds || null) : win.getBounds() };
      windowStore.save();
    }
  });
  win.on('closed', () => {
    for (const tab of tabs.splice(0)) {
      if (isLive(tab)) tab.view.webContents.close();
    }
    win = null;
  });
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
  // Google sign-in pages (tabs, app windows and "Sign in with Google" pop-ups alike):
  // the page's own scripts see Firefox too, so the check matches the request.
  // Never switch in the middle of a redirect (Google's sign-in hands you back to
  // Gmail with one): only switch to Firefox there, switch back on the next fresh
  // page, and always after the current event has finished.
  const fitUA = (url, toFirefoxOnly) => {
    const google = googleSignin.isGoogleSignIn(url);
    if (toFirefoxOnly && !google) return;
    const want = google ? googleSignin.firefoxUA(process.platform) : app.userAgentFallback;
    setImmediate(() => {
      try { if (!contents.isDestroyed() && contents.getUserAgent() !== want) contents.setUserAgent(want); } catch (_) { /* closing */ }
    });
  };
  contents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) fitUA(e.url, false); });
  contents.on('did-redirect-navigation', (e) => { if (e.isMainFrame) fitUA(e.url, true); });
});

app.on('second-instance', (_e, argv) => {
  const appUrl = siteapps.appUrlFromArgs(argv);
  if (appUrl) { openAppWindow(appUrl); return; }
  showMainWindow();
  const url = argv.find(isWeb);
  if (url) createTab(url);
});

if (process.platform === 'win32') app.setAppUserModelId('com.yardbrowser.app');

// Look like the Chromium browser Yard is: same format as Chrome's own
// reduced user agent ("Chrome/142.0.0.0"), without Electron or app tokens.
function cleanUserAgent() {
  const major = String(process.versions.chrome || '').split('.')[0] || '142';
  const platform = {
    win32: 'Windows NT 10.0; Win64; x64',
    darwin: 'Macintosh; Intel Mac OS X 10_15_7',
  }[process.platform] || 'X11; Linux x86_64';
  app.userAgentFallback = `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}
cleanUserAgent();

app.whenReady().then(async () => {
  try {
    encryptionReady = typeof safeStorage.isAsyncEncryptionAvailable === 'function'
      ? await safeStorage.isAsyncEncryptionAvailable()
      : safeStorage.isEncryptionAvailable();
  } catch (_) { encryptionReady = false; }
  const dir = app.getPath('userData');
  bookmarks = new Store(path.join(dir, 'bookmarks.json'), []);
  bookmarks.data = bmk.normalize(bookmarks.data);
  history = new Store(path.join(dir, 'history.json'), []);
  recallStore = new Store(path.join(dir, 'recall.json'), {});
  downloads = new Store(path.join(dir, 'downloads.json'), []);
  settingsStore = new Store(path.join(dir, 'settings.json'), {});
  aiStore = new Store(path.join(dir, 'ai.json'), { ...AI_DEFAULTS });
  sitePerms = new perms.SitePermissions(new Store(path.join(dir, 'permissions.json'), {}));
  vault = new Vault(new Store(path.join(dir, 'passwords.json'), { entries: [], never: [] }), {
    available: () => canEncrypt(),
    encrypt: (text) => safeStorage.encryptString(text).toString('base64'),
    decrypt: (b64) => safeStorage.decryptString(Buffer.from(b64, 'base64')),
  });
  zoomStore = new Store(path.join(dir, 'zoom.json'), {});
  sessionStore = new Store(path.join(dir, 'session.json'), { tabs: [], active: 0 });
  addressStore = new Store(path.join(dir, 'addresses.json'), []);
  favStore = new Store(path.join(dir, 'favicons.json'), {});
  workStore = new Store(path.join(dir, 'workmode.json'), { on: false, salt: '', hash: '', sites: [] });
  loadSchoolPolicy();
  privateLockStore = new Store(path.join(dir, 'privatelock.json'), { salt: '', hash: '' });
  splitPairsStore = new Store(path.join(dir, 'splitpairs.json'), []);
  shortcutStore = new Store(path.join(dir, 'shortcuts.json'), []);
  if (!Array.isArray(shortcutStore.data)) shortcutStore.data = [];
  windowStore = new Store(path.join(dir, 'window.json'), {});
  newsStore = new Store(path.join(dir, 'news.json'), {});
  for (const [link, pic] of Object.entries((newsStore.data && newsStore.data.pics) || {})) if (typeof pic === 'string') newsPics.set(link, pic);
  setupCountry();
  // People who already brought their bookmarks over don't need the offer.
  if (bookmarks.data.length && !settingsStore.data.importOffered) {
    settingsStore.data.importOffered = true;
    settingsStore.save();
  }
  loadThreats();

  nativeTheme.themeSource = getSettings().theme;
  nativeTheme.on('updated', () => {
    applyDarkSitesAll();
    updateOverlay();
    push();
    broadcastSettings();
  });

  hardenSession();
  // Sign-ins kept from last time go back before any tab loads.
  await restoreSessionCookies();
  watchCookies();
  exts = extensionsLib.setup({
    getWindow: () => win,
    createTab: (url, activate) => createTab(url || NEWTAB_URL, activate),
    tabOf: (wc) => tabs.find((t) => t.view && t.view.webContents === wc),
    activateTab: (id) => activateTab(id),
    closeTab: (id) => closeTab(id),
    blocked: () => (workOn() ? 'Work mode is on. The owner can add extensions after turning it off in Settings.'
      : (schoolPolicy && !schoolPolicy.extensions && !schoolUnlocked ? 'This computer is managed by your school, which doesn’t allow extensions.' : '')),
  });
  applySecureDns();
  setupDownloads();
  setupIpc();
  setupPasswordIpc();
  setupAddressIpc();
  const startApp = siteapps.appUrlFromArgs(process.argv);
  createWindow({ hidden: !!startApp });
  buildMenu();
  if (startApp) openAppWindow(startApp);
  const startUrl = process.argv.find(isWeb);
  if (!restoreSession()) createTab(startUrl || NEWTAB_URL);
  else if (startUrl) createTab(startUrl);
  setInterval(sleepIdleTabs, Math.min(60 * 1000, SLEEP_AFTER_MS));
  setTimeout(updateThreats, 15 * 1000);
  setTimeout(queueBookmarkIcons, 8 * 1000);
  setInterval(updateThreats, 3 * 3600 * 1000);
  initUpdates();
});

// Save sign-ins once more before Yard closes (at most a second's wait).
app.on('before-quit', (event) => {
  if (cookiesSavedForQuit) return;
  event.preventDefault();
  cookiesSavedForQuit = true;
  clearTimeout(cookieTimer);
  Promise.race([saveSessionCookies(), new Promise((r) => setTimeout(r, 1000))]).finally(() => app.quit());
});

app.on('before-quit', () => {
  for (const store of [recallStore, shortcutStore, windowStore, newsStore, bookmarks, history, downloads, settingsStore, zoomStore, sessionStore, addressStore, favStore, workStore, privateLockStore, splitPairsStore, vault && vault.store, sitePerms && sitePerms.store, aiStore]) if (store) store.flush();
});

// Routers, cameras and some work sites ask for a name and password before
// sending the page. Yard shows its own box, with the site's address on it.
let authView = null; // { window, callback }
app.on('login', (event, wc, details, authInfo, callback) => {
  event.preventDefault();
  if (authView || !win) { callback(); return; }
  const w = new BrowserWindow({
    parent: win, modal: true, useContentSize: true, width: 420, height: 400, resizable: false, minimizable: false, maximizable: false, show: false,
    autoHideMenuBar: true, title: 'Sign in', backgroundColor: nativeTheme.shouldUseDarkColors ? '#0B0E16' : '#F4F1EA',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  w.setMenuBarVisibility(false);
  let answered = false;
  const finish = (user, pass) => {
    if (answered) return;
    answered = true;
    authView = null;
    if (typeof user === 'string') callback(user, String(pass || '')); else callback();
    if (!w.isDestroyed()) w.close();
  };
  authView = { finish };
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => finish());
  const page = new URL(UI_BASE + 'auth.html');
  page.searchParams.set('host', `${authInfo.host}${[80, 443].includes(authInfo.port) ? '' : `:${authInfo.port}`}`);
  page.searchParams.set('proxy', authInfo.isProxy ? '1' : '');
  page.searchParams.set('secure', /^https:/i.test(details.url || '') ? '1' : '');
  w.loadURL(page.href).catch(() => finish());
});

app.on('window-all-closed', () => app.quit());
