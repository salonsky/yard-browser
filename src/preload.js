'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// This preload is attached to every tab, but the API is only exposed on
// Yard's own pages (file:// pages inside the app: the toolbar, new tab and
// history). Websites never see it, and the main process re-checks the sender.
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('yard', {
    getState: () => ipcRenderer.invoke('state:get'),
    onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
    onFocusAddress: (cb) => ipcRenderer.on('focus-address', () => cb()),

    newTab: () => ipcRenderer.invoke('tab:new'),
    closeTab: (id) => ipcRenderer.invoke('tab:close', id),
    activateTab: (id) => ipcRenderer.invoke('tab:activate', id),

    go: (text) => ipcRenderer.invoke('nav:go', text),
    back: () => ipcRenderer.invoke('nav:back'),
    forward: () => ipcRenderer.invoke('nav:forward'),
    reload: () => ipcRenderer.invoke('nav:reload'),

    toggleBookmark: () => ipcRenderer.invoke('bookmark:toggle'),
    removeBookmark: (url) => ipcRenderer.invoke('bookmark:remove', url),

    openHistory: () => ipcRenderer.invoke('history:open'),
    getHistory: () => ipcRenderer.invoke('history:get'),
    clearHistory: () => ipcRenderer.invoke('history:clear'),
  });
}
