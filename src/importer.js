'use strict';

// Reads bookmarks and history from Chromium-based browsers (Chrome, Edge,
// Brave) and parses the passwords file that Chrome's "Export passwords"
// produces. Nothing here writes to the other browser's files.

const fs = require('fs');
const os = require('os');
const path = require('path');

const WEBKIT_EPOCH_OFFSET_MS = 11644473600000; // 1601-01-01 to 1970-01-01

function browserRoots(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    return [
      { id: 'chrome', name: 'Google Chrome', dir: path.join(local, 'Google', 'Chrome', 'User Data') },
      { id: 'edge', name: 'Microsoft Edge', dir: path.join(local, 'Microsoft', 'Edge', 'User Data') },
      { id: 'brave', name: 'Brave', dir: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data') },
    ];
  }
  if (platform === 'darwin') {
    const support = path.join(home, 'Library', 'Application Support');
    return [
      { id: 'chrome', name: 'Google Chrome', dir: path.join(support, 'Google', 'Chrome') },
      { id: 'edge', name: 'Microsoft Edge', dir: path.join(support, 'Microsoft Edge') },
      { id: 'brave', name: 'Brave', dir: path.join(support, 'BraveSoftware', 'Brave-Browser') },
    ];
  }
  const config = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return [
    { id: 'chrome', name: 'Google Chrome', dir: path.join(config, 'google-chrome') },
    { id: 'chromium', name: 'Chromium', dir: path.join(config, 'chromium') },
    { id: 'edge', name: 'Microsoft Edge', dir: path.join(config, 'microsoft-edge') },
    { id: 'brave', name: 'Brave', dir: path.join(config, 'BraveSoftware', 'Brave-Browser') },
  ];
}

// Profiles of one browser, from its "Local State" file. Falls back to the
// Default folder when Local State is missing or unreadable.
function listProfiles(dir) {
  const profiles = [];
  try {
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'Local State'), 'utf8'));
    const cache = (state.profile && state.profile.info_cache) || {};
    for (const [folder, info] of Object.entries(cache)) {
      if (!/^[\w ().-]+$/.test(folder)) continue; // a plain folder name, never a path
      if (fs.existsSync(path.join(dir, folder))) {
        profiles.push({ dir: folder, name: (info && (info.name || info.gaia_name)) || folder });
      }
    }
  } catch (_) { /* no Local State */ }
  if (!profiles.length && fs.existsSync(path.join(dir, 'Default'))) {
    profiles.push({ dir: 'Default', name: 'Default' });
  }
  profiles.sort((a, b) => (a.dir === 'Default' ? -1 : b.dir === 'Default' ? 1 : a.name.localeCompare(b.name)));
  return profiles;
}

function findBrowsers(roots = browserRoots()) {
  const found = [];
  for (const root of roots) {
    const profiles = listProfiles(root.dir);
    if (profiles.length) found.push({ id: root.id, name: root.name, profiles });
  }
  return found;
}

// Bookmarks file (JSON), keeping Chrome's layout: each bookmark records its
// root ('bar' = bookmarks bar, 'other' = Other bookmarks, 'mobile') and the
// folders it sits in, in Chrome's order.
const ROOTS = { bookmark_bar: 'bar', other: 'other', synced: 'mobile' };

function readBookmarks(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const roots = (data && data.roots) || {};
  const out = [];
  const seen = new Set();
  const walk = (node, root, folder, depth) => {
    if (!node || typeof node !== 'object' || depth > 20) return;
    if (node.type === 'url') {
      const url = String(node.url || '');
      if (/^https?:\/\//i.test(url) && !seen.has(url)) {
        seen.add(url);
        out.push({ url, title: String(node.name || url).slice(0, 300), root, folder });
      }
      return;
    }
    if (!Array.isArray(node.children)) return;
    const name = String(node.name || 'Folder').slice(0, 120);
    const inner = depth === 0 ? folder : [...folder, name];
    for (const child of node.children) walk(child, root, inner, depth + 1);
  };
  for (const key of ['bookmark_bar', 'other', 'synced']) walk(roots[key], ROOTS[key], [], 0);
  return out;
}

let sqlPromise = null;
function loadSql() {
  if (!sqlPromise) {
    // eslint-disable-next-line global-require
    const init = require('sql.js/dist/sql-wasm.js');
    sqlPromise = init();
  }
  return sqlPromise;
}

// History database (SQLite). The browser keeps it locked while running, so
// it is copied first; if even the copy fails, the caller asks the person to
// close that browser.
async function readHistory(file, limit = 5000) {
  const SQL = await loadSql();
  const bytes = fs.readFileSync(file);
  const db = new SQL.Database(bytes);
  try {
    const stmt = db.prepare(
      'SELECT url, title, last_visit_time FROM urls WHERE hidden = 0 AND last_visit_time > 0 '
      + 'ORDER BY last_visit_time DESC LIMIT ?',
    );
    stmt.bind([limit]);
    const rows = [];
    while (stmt.step()) {
      const [url, title, visit] = stmt.get();
      if (!/^https?:\/\//i.test(url)) continue;
      rows.push({
        url,
        title: String(title || url).slice(0, 300),
        time: Math.round(Number(visit) / 1000 - WEBKIT_EPOCH_OFFSET_MS),
      });
    }
    stmt.free();
    return rows;
  } finally {
    db.close();
  }
}

// RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines in quotes.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

function originOf(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.origin : '';
  } catch (_) { return ''; }
}

// Chrome's export: name,url,username,password,note (Edge and Brave match).
function credentialsFromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { items: [], skipped: 0, valid: false };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => header.indexOf(name);
  const iUrl = col('url');
  const iUser = col('username');
  const iPass = col('password');
  if (iUrl < 0 || iPass < 0) return { items: [], skipped: 0, valid: false };
  const items = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const origin = originOf((r[iUrl] || '').trim());
    const password = r[iPass] || '';
    if (!origin || !password) { skipped += 1; continue; }
    items.push({ origin, username: iUser >= 0 ? (r[iUser] || '') : '', password });
  }
  return { items, skipped, valid: true };
}

module.exports = {
  loadSql,
  browserRoots, listProfiles, findBrowsers, readBookmarks, readHistory,
  parseCsv, credentialsFromCsv, originOf,
};
