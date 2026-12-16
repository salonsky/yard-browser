'use strict';

// "Install as app": a website in its own window, with its own icon on the
// desktop, in the Start menu and on the taskbar. The shortcut starts Yard
// with --yard-app=<address>; Yard then opens just that site in a plain window.
// Plain helpers here (tested); the windows themselves are made in main.js.

const ARG = '--yard-app=';

// The address an app shortcut asks for, from Yard's command line, or ''.
function appUrlFromArgs(argv) {
  for (const a of argv || []) {
    if (typeof a === 'string' && a.startsWith(ARG)) {
      const url = a.slice(ARG.length).replace(/^"|"$/g, '');
      if (/^https:\/\/[^\s"]+$/i.test(url)) return url;
    }
  }
  return '';
}

// A name that is safe as a file name on Windows, Mac and Linux.
function fileName(name) {
  const clean = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return clean.replace(/[. ]+$/, '') || 'Website';
}

// A short app name from a page title: "Inbox (3) - Gmail" -> "Gmail", "WhatsApp" -> "WhatsApp".
function appName(title, host) {
  const t = String(title || '').replace(/^\(\d+\)\s*/, '').trim();
  const parts = t.split(/\s+[-|–—•·]\s+/).map((p) => p.trim()).filter(Boolean);
  const pick = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  if (pick && pick.length <= 30) return pick;
  const h = String(host || '').replace(/^www\./, '').split('.')[0] || 'Website';
  return h.charAt(0).toUpperCase() + h.slice(1);
}

// The app's own id, so Windows gives it its own taskbar button and icon.
function appId(host) {
  return `com.yardbrowser.app.${String(host || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

// A Windows .ico file holding one PNG picture (Windows Vista and later read these).
function icoFromPng(png) {
  if (!Buffer.isBuffer(png) || png.length < 24) return null;
  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0); // reserved
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(1, 4); // one picture
  head.writeUInt8(w >= 256 ? 0 : w, 6);
  head.writeUInt8(h >= 256 ? 0 : h, 7);
  head.writeUInt8(0, 8); // no palette
  head.writeUInt8(0, 9);
  head.writeUInt16LE(1, 10); // planes
  head.writeUInt16LE(32, 12); // bits per pixel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

// A Linux menu entry (~/.local/share/applications/<name>.desktop).
function desktopEntry({ name, exec, url, icon, id }) {
  const q = (s) => `"${String(s).replace(/(["`$\\])/g, '\\$1')}"`;
  return [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${String(name).replace(/[\r\n]/g, ' ')}`,
    `Exec=${q(exec)} ${q(ARG + url)}`,
    `Icon=${icon}`,
    `StartupWMClass=${id}`,
    'Categories=Network;',
    '',
  ].join('\n');
}

// Whether a link clicked inside an app window belongs to the app (same site) or should open in Yard.
function sameSite(a, b) {
  const site = (u) => {
    try {
      const parts = new URL(u).hostname.toLowerCase().split('.');
      const short = parts.length > 2 && parts[parts.length - 1].length === 2 && /^(co|com|org|net|gov|edu|ac)$/.test(parts[parts.length - 2]);
      return parts.slice(short ? -3 : -2).join('.');
    } catch (_) { return ''; }
  };
  return !!site(a) && site(a) === site(b);
}

module.exports = { ARG, appUrlFromArgs, fileName, appName, appId, icoFromPng, desktopEntry, sameSite };
