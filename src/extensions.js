'use strict';
// Chrome extensions: installing from the Chrome Web Store, the chrome.* APIs
// extensions expect (tabs, popups, context menus ...) and the toolbar
// buttons. Uses electron-chrome-extensions and electron-chrome-web-store.

const { session, dialog, BrowserWindow } = require('electron');

const STORE_URL = 'https://chromewebstore.google.com/';

// What an extension may do, in plain words, for the install question.
function describePermissions(manifest = {}) {
  const perms = [...(manifest.permissions || []), ...(manifest.optional_permissions || [])].map(String);
  const hosts = [...(manifest.host_permissions || []), ...perms.filter((p) => p.includes('://') || p === '<all_urls>'),
    ...((manifest.content_scripts || []).flatMap((c) => c.matches || []))].map(String);
  const lines = [];
  const everywhere = hosts.some((h) => h === '<all_urls>' || /^(\*|https?):\/\/\*\/\*$/.test(h));
  if (everywhere) lines.push('Read and change everything on the websites you visit');
  else {
    const sites = [...new Set(hosts.map((h) => h.replace(/^[*a-z]+:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '')).filter(Boolean))];
    if (sites.length) lines.push(`Read and change what you see on ${sites.slice(0, 4).join(', ')}${sites.length > 4 ? ` and ${sites.length - 4} more sites` : ''}`);
  }
  const words = {
    history: 'Read your browsing history',
    tabs: 'See the addresses and titles of your tabs',
    bookmarks: 'Read and change your bookmarks',
    downloads: 'Manage your downloads',
    clipboardRead: 'Read what you copy',
    clipboardWrite: 'Change what you copy',
    cookies: 'Read and change website sign-in cookies',
    nativeMessaging: 'Talk to other programs on this computer',
    notifications: 'Show notifications',
    webRequest: 'See your web traffic',
    management: 'Manage your other extensions',
    proxy: 'Change your internet connection settings',
    privacy: 'Change your privacy settings',
  };
  for (const p of perms) if (words[p] && !lines.includes(words[p])) lines.push(words[p]);
  return lines;
}

// Parts of Google Chrome that Yard doesn't have. An extension that needs one
// installs fine but its button or main feature may do nothing.
const CHROME_ONLY = {
  sidePanel: 'Chrome’s side panel',
  nativeMessaging: 'a program on your computer that only talks to Google Chrome',
  identity: 'signing in with the Google account in Chrome',
  debugger: 'control of Chrome’s developer tools',
  tabCapture: 'recording a tab',
  desktopCapture: 'recording your screen',
  gcm: 'Google’s message service',
  ttsEngine: 'Chrome’s speech voices',
};

/** What an extension needs that only Google Chrome has (empty when it should work in Yard). */
function chromeOnly(manifest = {}) {
  // Only what it always needs; something it asks for later, if you choose, doesn't count.
  const perms = new Set((manifest.permissions || []).map(String));
  if (manifest.side_panel) perms.add('sidePanel');
  if (manifest.oauth2) perms.add('identity');
  return Object.keys(CHROME_ONLY).filter((p) => perms.has(p))
    .map((p) => CHROME_ONLY[p]);
}

// The page an extension uses for its settings, if it has one.
function optionsPage(ext) {
  const m = ext.manifest || {};
  const page = (m.options_ui && m.options_ui.page) || m.options_page;
  return page ? `chrome-extension://${ext.id}/${String(page).replace(/^\//, '')}` : '';
}

// deps: { getWindow, createTab(url, activate) -> tab, tabOf(wc), activateTab(id),
//         closeTab(id), blocked() -> reason or '' }
function setup(deps) {
  let api = null;
  let store = null;
  try {
    const { ElectronChromeExtensions } = require('electron-chrome-extensions');
    store = require('electron-chrome-web-store');
    const ses = session.defaultSession;
    api = new ElectronChromeExtensions({
      session: ses,
      createTab(details) {
        const tab = deps.createTab(details.url || undefined, details.active !== false);
        return [tab.view.webContents, deps.getWindow()];
      },
      selectTab(wc) {
        const tab = deps.tabOf(wc);
        if (tab) deps.activateTab(tab.id);
      },
      removeTab(wc) {
        const tab = deps.tabOf(wc);
        if (tab) deps.closeTab(tab.id);
      },
      // Yard has one window: a new "window" becomes a tab.
      createWindow(details) {
        const urls = [].concat(details.url || []);
        if (!urls.length) urls.push(undefined);
        urls.forEach((u, i) => deps.createTab(u, i === 0));
        return deps.getWindow();
      },
      removeWindow() { /* Yard's window stays */ },
    });
    ElectronChromeExtensions.handleCRXProtocol(ses);
    store.installChromeWebStore({
      session: ses,
      async beforeInstall(details) {
        const reason = deps.blocked();
        const parent = deps.getWindow() || BrowserWindow.getFocusedWindow();
        if (reason) {
          await dialog.showMessageBox(parent, { type: 'info', message: 'Extensions can’t be added right now', detail: reason, buttons: ['OK'] });
          return { action: 'deny' };
        }
        const name = details.localizedName || details.manifest.name;
        const can = describePermissions(details.manifest);
        const access = can.length ? `It will be able to:\n• ${can.join('\n• ')}` : 'It doesn’t ask for any special access.';
        const needs = chromeOnly(details.manifest);
        if (needs.length) {
          // Warn first: this one probably won't work properly in Yard.
          const { response } = await dialog.showMessageBox(parent, {
            type: 'warning',
            message: `“${name}” may not work in Yard`,
            detail: `It needs parts of Google Chrome that Yard doesn’t have:\n• ${needs.join('\n• ')}\n\n`
              + 'Its button or main feature may do nothing here. It will work in Google Chrome.\n\n' + access,
            buttons: ['Don’t add', 'Add anyway'],
            defaultId: 0,
            cancelId: 0,
            noLink: true,
          });
          return { action: response === 1 ? 'allow' : 'deny' };
        }
        const { response } = await dialog.showMessageBox(parent, {
          type: 'question',
          message: `Add “${name}” to Yard?`,
          detail: access,
          buttons: ['Add extension', 'Cancel'],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        });
        return { action: response === 0 ? 'allow' : 'deny' };
      },
    }).catch((err) => console.error('Chrome Web Store setup failed', err));
  } catch (err) {
    console.error('Extensions are unavailable', err);
    api = null;
  }

  const ses = session.defaultSession;
  const all = () => (api ? ses.extensions.getAllExtensions() : []);

  return {
    available: !!api,
    STORE_URL,
    addTab(wc) { if (api && wc && !wc.isDestroyed()) { try { api.addTab(wc, deps.getWindow()); } catch (_) { /* gone */ } } },
    selectTab(wc) { if (api && wc && !wc.isDestroyed()) { try { api.selectTab(wc); } catch (_) { /* gone */ } } },
    contextItems(wc, params) {
      if (!api) return [];
      try { return api.getContextMenuItems(wc, params); } catch (_) { return []; }
    },
    list() {
      return all().filter((e) => e.manifest && !/^__/.test(e.name)).map((e) => ({
        id: e.id,
        name: e.name,
        version: e.version,
        description: String((e.manifest && e.manifest.description) || '').slice(0, 200),
        options: !!optionsPage(e),
        chromeOnly: chromeOnly(e.manifest),
      })).sort((a, b) => a.name.localeCompare(b.name));
    },
    optionsUrl(id) {
      const e = all().find((x) => x.id === id);
      return e ? optionsPage(e) : '';
    },
    async remove(id) {
      if (!api || !all().some((x) => x.id === id)) return false;
      try {
        await store.uninstallExtension(id, { session: ses });
      } catch (_) {
        try { ses.extensions.removeExtension(id); } catch (__) { /* already gone */ }
      }
      return true;
    },
  };
}

module.exports = { setup, describePermissions, chromeOnly, STORE_URL };
