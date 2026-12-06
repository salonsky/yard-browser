'use strict';

// Saved passwords. Each password is encrypted with the operating system's
// protection (Windows DPAPI, macOS Keychain, Linux keyring) through
// Electron's safeStorage before it is written to disk. The file never holds
// a readable password.

const crypto = require('crypto');

class Vault {
  // store: a Store whose data is { entries: [], never: [] }
  // crypt: { available(), encrypt(string) -> base64, decrypt(base64) -> string }
  constructor(store, crypt) {
    this.store = store;
    this.crypt = crypt;
    const d = store.data;
    if (!Array.isArray(d.entries)) d.entries = [];
    if (!Array.isArray(d.never)) d.never = [];
  }

  get available() { return this.crypt.available(); }

  find(origin, username) {
    return this.store.data.entries.find((e) => e.origin === origin && e.username === username);
  }

  forOrigin(origin) {
    return this.store.data.entries
      .filter((e) => e.origin === origin)
      .sort((a, b) => (b.used || b.created) - (a.used || a.created));
  }

  // Credentials for filling a form; most recently used first.
  credentials(origin) {
    if (!this.available) return [];
    const out = [];
    for (const e of this.forOrigin(origin)) {
      try { out.push({ username: e.username, password: this.crypt.decrypt(e.secret) }); } catch (_) { /* unreadable */ }
    }
    return out;
  }

  // 'save' | 'update' | null (already saved, or nothing to do)
  status(origin, username, password) {
    if (!this.available || !origin || !password) return null;
    if (this.isNever(origin)) return null;
    const existing = this.find(origin, username);
    if (!existing) return 'save';
    let same = false;
    try { same = this.crypt.decrypt(existing.secret) === password; } catch (_) { /* replace it */ }
    if (same) {
      existing.used = Date.now();
      this.store.save();
      return null;
    }
    return 'update';
  }

  save(origin, username, password) {
    if (!this.available || !origin || !password) return false;
    const secret = this.crypt.encrypt(password);
    const existing = this.find(origin, username);
    const now = Date.now();
    if (existing) {
      existing.secret = secret;
      existing.used = now;
    } else {
      this.store.data.entries.push({
        id: crypto.randomUUID(), origin, username, secret, created: now, used: now,
      });
    }
    this.store.data.never = this.store.data.never.filter((o) => o !== origin);
    this.store.save();
    return true;
  }

  remove(id) {
    const before = this.store.data.entries.length;
    this.store.data.entries = this.store.data.entries.filter((e) => e.id !== id);
    if (this.store.data.entries.length !== before) this.store.save();
  }

  reveal(id) {
    const e = this.store.data.entries.find((x) => x.id === id);
    if (!e) return null;
    try { return this.crypt.decrypt(e.secret); } catch (_) { return null; }
  }

  isNever(origin) { return this.store.data.never.includes(origin); }

  addNever(origin) {
    if (origin && !this.isNever(origin)) {
      this.store.data.never.push(origin);
      this.store.save();
    }
  }

  removeNever(origin) {
    this.store.data.never = this.store.data.never.filter((o) => o !== origin);
    this.store.save();
  }

  // List for the Passwords page: no passwords, only who and where.
  list() {
    return {
      available: this.available,
      entries: this.store.data.entries
        .map(({ id, origin, username, created, used }) => ({ id, origin, username, created, used }))
        .sort((a, b) => a.origin.localeCompare(b.origin) || a.username.localeCompare(b.username)),
      never: [...this.store.data.never].sort(),
    };
  }

  importMany(items) {
    let added = 0;
    let updated = 0;
    for (const { origin, username, password } of items) {
      const had = this.find(origin, username);
      if (this.save(origin, username, password)) {
        if (had) updated += 1; else added += 1;
      }
    }
    return { added, updated };
  }
}

module.exports = { Vault };
