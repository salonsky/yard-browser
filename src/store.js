'use strict';

const fs = require('fs');
const path = require('path');

// Tiny JSON file store for bookmarks and history.
class Store {
  constructor(file, fallback) {
    this.file = file;
    this.data = fallback;
    this.timer = null;
    // If a power cut spoiled the file, use the copy kept from last time.
    for (const f of [file, `${file}.bak`]) {
      try {
        const text = fs.readFileSync(f, 'utf8');
        const raw = JSON.parse(text);
        if (Array.isArray(fallback) ? Array.isArray(raw) : raw && typeof raw === 'object') {
          this.data = raw;
          if (f === file) this.keepCopy(text);
          break;
        }
      } catch (_) {
        // First run or unreadable file: try the copy, then the fallback.
      }
    }
  }

  keepCopy(text) {
    try {
      fs.writeFileSync(`${this.file}.bak.tmp`, text);
      fs.renameSync(`${this.file}.bak.tmp`, `${this.file}.bak`);
    } catch (_) { /* no copy this time */ }
  }

  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }

  flush() {
    clearTimeout(this.timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      // Make sure it is really on the disk before it replaces the old one.
      const fd = fs.openSync(tmp, 'w');
      try { fs.writeSync(fd, JSON.stringify(this.data)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, this.file);
    } catch (_) {
      // Losing a history write is not worth crashing the browser.
    }
  }
}

module.exports = { Store };
