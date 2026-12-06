'use strict';

// Version 1 ad and tracker blocking: a built-in list of well-known ad and
// tracking networks. Only sub-resources are blocked, never the page itself.
// A full filter-list engine (EasyList style) is planned for a later release.

const BLOCKED = new Set([
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'google-analytics.com',
  '2mdn.net',
  'adnxs.com',
  'taboola.com',
  'outbrain.com',
  'criteo.com',
  'criteo.net',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'adsrvr.org',
  'amazon-adsystem.com',
  'moatads.com',
  'scorecardresearch.com',
  'quantserve.com',
  'casalemedia.com',
  'advertising.com',
  'smartadserver.com',
  'teads.tv',
  'adform.net',
  'yieldmo.com',
  '3lift.com',
  'sharethrough.com',
  'revcontent.com',
  'mgid.com',
  'zedo.com',
  'bidswitch.net',
  'contextweb.com',
  'lijit.com',
  'indexww.com',
]);

function isBlockedHost(hostname) {
  let host = String(hostname || '').toLowerCase();
  while (host) {
    if (BLOCKED.has(host)) return true;
    const dot = host.indexOf('.');
    if (dot < 0) return false;
    host = host.slice(dot + 1);
  }
  return false;
}

module.exports = { isBlockedHost };
