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
    onFocusAddress: (cb) => ipcRenderer.on('focus-address', () => cb()),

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
  });
}
