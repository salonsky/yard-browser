'use strict';

const fs = require('fs');
const path = require('path');

// Tiny JSON file store for bookmarks and history.
class Store {
  constructor(file, fallback) {
    this.file = file;
    this.data = fallback;
    this.timer = null;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(fallback) ? Array.isArray(raw) : raw && typeof raw === 'object') {
        this.data = raw;
      }
    } catch (_) {
      // First run or unreadable file: start from the fallback.
    }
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
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    } catch (_) {
      // Losing a history write is not worth crashing the browser.
    }
  }
}

module.exports = { Store };
