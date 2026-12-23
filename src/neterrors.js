'use strict';

// What to say when a page can't be opened, and which links belong to other apps.

// Chromium's error number -> the kind of message Yard shows.
function kindFor(code) {
  const c = Number(code);
  if (c === -106) return 'offline';
  if (c === -105 || c === -137) return 'notfound';
  if (c === -118 || c === -7) return 'slow';
  if (c === -102 || c === -109 || c === -104 || c === -15) return 'down';
  if (c === -100 || c === -101 || c === -324 || c === -21 || c === -103 || c === -111 || c === -130) return 'dropped';
  if (c === -310) return 'loop';
  if (c === -20 || c === -27) return 'blocked';
  return 'failed';
}

// While trying https first: do these errors mean "this site has no https"?
// (No internet or a mistyped name doesn't.)
function meansNoHttps(code) {
  const c = Number(code);
  return !['offline', 'notfound', 'loop', 'blocked'].includes(kindFor(c)) && c !== -21;
}

// Links that open in another app: kind of link -> what to call the app.
const APPS = {
  mailto: 'your email app', tel: 'your phone app', callto: 'your phone app', sms: 'your messages app',
  whatsapp: 'WhatsApp', zoommtg: 'Zoom', zoomus: 'Zoom', msteams: 'Microsoft Teams', skype: 'Skype',
  viber: 'Viber', tg: 'Telegram', slack: 'Slack', spotify: 'Spotify', webcal: 'your calendar app',
  steam: 'Steam', discord: 'Discord', 'com.epicgames.launcher': 'Epic Games', geforcenow: 'GeForce NOW',
  'google-earth': 'Google Earth', facetime: 'FaceTime', maps: 'Maps',
};

function appFor(url) {
  const m = String(url || '').match(/^([a-z][a-z0-9+.-]*):/i);
  if (!m || String(url).length > 4000) return null;
  const scheme = m[1].toLowerCase();
  return Object.prototype.hasOwnProperty.call(APPS, scheme) ? { scheme, name: APPS[scheme] } : null;
}

module.exports = { kindFor, meansNoHttps, appFor };
