'use strict';
// Work mode: a shop computer that only opens the business's own sites, with
// the owner's private data locked away until the PIN is entered.

const crypto = require('crypto');

// Sign-in pages that business sites send people to.
const SIGN_IN = ['accounts.google.com', 'accounts.youtube.com', 'appleid.apple.com', 'login.live.com', 'login.microsoftonline.com'];

function cleanSites(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : String(list || '').split(/[\s,]+/)) {
    let s = String(raw || '').trim().toLowerCase();
    if (!s) continue;
    s = s.replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '').replace(/^\*\./, '');
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, 100);
}

function allowed(url, sites) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch (_) { return false; }
  if (SIGN_IN.includes(host)) return true;
  return sites.some((s) => host === s || host.endsWith(`.${s}`));
}

const validPin = (pin) => typeof pin === 'string' && /^\d{4,8}$/.test(pin);

function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return { salt, hash };
}

function checkPin(pin, salt, hash) {
  if (!validPin(pin) || !salt || !hash) return false;
  const a = Buffer.from(crypto.scryptSync(pin, salt, 32).toString('hex'));
  const b = Buffer.from(String(hash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { SIGN_IN, cleanSites, allowed, validPin, hashPin, checkPin };
