'use strict';
// Sign-ins that last "until the browser closes".
//
// Many sign-ins (work Outlook / Microsoft 365 among them, when the company
// turns off "Stay signed in?") use session cookies, which have no end date.
// Chrome keeps those when it reopens your tabs after a restart; Electron on
// its own drops them, so people had to sign in again every time. Yard does
// what Chrome does: when "Reopen tabs" is on, it keeps the session cookies of
// normal tabs (never private ones), encrypted with the computer's own
// protection like passwords, and puts them back on the next start.

const MAX_AGE_MS = 14 * 24 * 3600 * 1000; // a saved set older than two weeks is not used

/** The cookies worth keeping: session cookies on real websites. */
function keepable(cookies) {
  return (cookies || []).filter((c) => c && c.session && c.name && typeof c.value === 'string' && c.domain && c.domain !== 'localhost');
}

/** A saved cookie → the details Electron's cookies.set() takes. */
function toSetDetails(c) {
  const host = String(c.domain).replace(/^\./, '');
  const p = c.path && c.path.startsWith('/') ? c.path : '/';
  const d = {
    url: `${c.secure ? 'https' : 'http'}://${host}${p}`,
    name: c.name,
    value: c.value,
    path: p,
    secure: !!c.secure,
    httpOnly: !!c.httpOnly,
  };
  // Host-only cookies (and __Host- ones) must not name a domain.
  if (!c.hostOnly && !c.name.startsWith('__Host-')) d.domain = c.domain;
  if (['unspecified', 'no_restriction', 'lax', 'strict'].includes(c.sameSite)) d.sameSite = c.sameSite;
  return d;
}

function pack(cookies, now = Date.now()) {
  return JSON.stringify({ at: now, cookies: keepable(cookies) });
}

/** Saved text → cookies to put back ([] when old, broken or empty). */
function unpack(text, now = Date.now()) {
  try {
    const d = JSON.parse(text);
    if (!d || !Array.isArray(d.cookies) || !(now - d.at < MAX_AGE_MS)) return [];
    return keepable(d.cookies);
  } catch (_) { return []; }
}

module.exports = { keepable, toSetDetails, pack, unpack, MAX_AGE_MS };
