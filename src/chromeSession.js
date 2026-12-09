'use strict';
// Reads the tabs that are (or were last) open in Chrome, Edge or Brave from
// the profile's "Sessions" folder. Those files are Chromium's SNSS format: a
// header, then a list of commands that, replayed in order, rebuild the
// windows and tabs.

const fs = require('fs');
const path = require('path');

// Command ids from components/sessions/core/session_service_commands.cc.
const CMD = {
  SET_TAB_WINDOW: 0,
  SET_TAB_INDEX_IN_WINDOW: 2,
  UPDATE_TAB_NAVIGATION: 6,
  SET_SELECTED_NAVIGATION_INDEX: 7,
  SET_SELECTED_TAB_IN_INDEX: 8,
  SET_PINNED: 12,
  TAB_CLOSED: 16,
  WINDOW_CLOSED: 17,
  SET_ACTIVE_WINDOW: 20,
};

// Base::Pickle reader: a 4-byte payload size, then 4-byte aligned fields.
class Pickle {
  constructor(buf) {
    this.buf = buf;
    const size = buf.length >= 4 ? buf.readUInt32LE(0) : 0;
    this.end = Math.min(buf.length, 4 + size);
    this.pos = 4;
  }

  int() {
    if (this.pos + 4 > this.end) throw new Error('short');
    const v = this.buf.readInt32LE(this.pos);
    this.pos += 4;
    return v;
  }

  string() {
    const n = this.int();
    if (n < 0 || this.pos + n > this.end) throw new Error('bad string');
    const s = this.buf.toString('utf8', this.pos, this.pos + n);
    this.pos += (n + 3) & ~3;
    return s;
  }

  string16() {
    const n = this.int();
    if (n < 0 || this.pos + n * 2 > this.end) throw new Error('bad string16');
    const s = this.buf.toString('utf16le', this.pos, this.pos + n * 2);
    this.pos += (n * 2 + 3) & ~3;
    return s;
  }
}

function commands(buf) {
  if (buf.length < 8 || buf.toString('latin1', 0, 4) !== 'SNSS') return [];
  const out = [];
  let pos = 8;
  while (pos + 2 <= buf.length) {
    const size = buf.readUInt16LE(pos);
    pos += 2;
    if (size < 1 || pos + size > buf.length) break;
    out.push({ id: buf[pos], data: buf.subarray(pos + 1, pos + size) });
    pos += size;
  }
  return out;
}

// The open windows' tabs in order: [{ url, title, pinned }].
function parseSession(buf) {
  const tabs = new Map(); // tab id -> { window, index, navs: Map(index -> {url,title}), selected, pinned }
  const closedWindows = new Set();
  const tab = (id) => {
    if (!tabs.has(id)) tabs.set(id, { window: 0, index: 0, navs: new Map(), selected: -1, pinned: false, closed: false });
    return tabs.get(id);
  };
  for (const { id, data } of commands(buf)) {
    try {
      if (id === CMD.UPDATE_TAB_NAVIGATION) {
        const p = new Pickle(data);
        const t = tab(p.int());
        const index = p.int();
        const url = p.string();
        let title = '';
        try { title = p.string16(); } catch (_) { /* no title */ }
        t.navs.set(index, { url, title });
      } else if (data.length >= 8) {
        const a = data.readInt32LE(0);
        const b = data.readInt32LE(4);
        if (id === CMD.SET_TAB_WINDOW) tab(b).window = a;
        else if (id === CMD.SET_TAB_INDEX_IN_WINDOW) tab(a).index = b;
        else if (id === CMD.SET_SELECTED_NAVIGATION_INDEX) tab(a).selected = b;
        else if (id === CMD.SET_PINNED) tab(a).pinned = !!data[4];
        else if (id === CMD.TAB_CLOSED) { if (tabs.has(a)) tabs.get(a).closed = true; }
        else if (id === CMD.WINDOW_CLOSED) closedWindows.add(a);
      }
    } catch (_) { /* skip a damaged command */ }
  }
  const out = [];
  for (const t of tabs.values()) {
    if (t.closed || closedWindows.has(t.window) || !t.navs.size) continue;
    const nav = t.navs.get(t.selected) || t.navs.get(Math.max(...t.navs.keys()));
    if (!nav || !/^https?:\/\//i.test(nav.url)) continue;
    out.push({ window: t.window, index: t.index, url: nav.url, title: nav.title || nav.url, pinned: t.pinned });
  }
  out.sort((x, y) => (x.window - y.window) || (Number(y.pinned) - Number(x.pinned)) || (x.index - y.index));
  return out.map(({ url, title }) => ({ url, title: String(title).slice(0, 300) }));
}

// Newest session file in a profile: "Sessions/Session_<time>" (Chrome 100
// and later), or the older "Current Session" / "Last Session".
function sessionFiles(profileDir) {
  const files = [];
  const dir = path.join(profileDir, 'Sessions');
  try {
    for (const name of fs.readdirSync(dir)) {
      if (/^Session_\d+$/.test(name)) files.push(path.join(dir, name));
    }
  } catch (_) { /* no Sessions folder */ }
  for (const name of ['Current Session', 'Last Session']) {
    const f = path.join(profileDir, name);
    if (fs.existsSync(f)) files.push(f);
  }
  return files
    .map((f) => ({ f, t: fs.statSync(f).mtimeMs }))
    .sort((a, b) => b.t - a.t)
    .map((x) => x.f);
}

function readOpenTabs(profileDir) {
  for (const file of sessionFiles(profileDir)) {
    try {
      const list = parseSession(fs.readFileSync(file));
      if (list.length) return list;
    } catch (_) { /* try the next file */ }
  }
  return [];
}

module.exports = { parseSession, readOpenTabs, sessionFiles, CMD };
