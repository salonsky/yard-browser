'use strict';
// Google's sign-in page refuses browsers built the way Yard is ("This browser
// or app may not be secure"), even though Yard tells sites it is Chromium.
// Google does accept Firefox there, so on Google's sign-in pages only, Yard
// presents itself as a current Firefox. Everywhere else Yard stays Chromium.

const HOSTS = /^accounts\.google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i;

function isGoogleSignIn(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && HOSTS.test(u.hostname);
  } catch (_) { return false; }
}

// Firefox ships a new version every four weeks; 146 came out on 9 December 2025.
function firefoxVersion(now = Date.now()) {
  const weeks = Math.floor((now - Date.UTC(2025, 11, 9)) / (28 * 86400000));
  return 146 + Math.max(0, weeks);
}

function firefoxUA(platform, now = Date.now()) {
  const v = firefoxVersion(now);
  const os = {
    win32: 'Windows NT 10.0; Win64; x64',
    darwin: 'Macintosh; Intel Mac OS X 10.15',
  }[platform] || 'X11; Linux x86_64';
  return `Mozilla/5.0 (${os}; rv:${v}.0) Gecko/20100101 Firefox/${v}.0`;
}

module.exports = { isGoogleSignIn, firefoxVersion, firefoxUA };
