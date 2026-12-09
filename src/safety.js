'use strict';
// Dangerous-site list: phishing, malware, scams. The list is HaGeZi's
// Threat Intelligence Feed (mini), downloaded and refreshed by Yard; a domain
// on it also covers its subdomains.

const LIST_URL = 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt';

function parseList(text) {
  const set = new Set();
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const host = line.replace(/^\*\./, '').replace(/^0\.0\.0\.0\s+|^127\.0\.0\.1\s+/, '').split(/\s/)[0];
    if (/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(host)) set.add(host);
  }
  return set;
}

class ThreatList {
  constructor() { this.domains = new Set(); }

  load(text) { this.domains = parseList(text); return this.domains.size; }

  get size() { return this.domains.size; }

  // The listed domain if host or one of its parent domains is on the list.
  match(host) {
    let h = String(host || '').toLowerCase().replace(/\.$/, '');
    if (!h || !this.domains.size) return null;
    for (;;) {
      if (this.domains.has(h)) return h;
      const dot = h.indexOf('.');
      if (dot < 0 || h.indexOf('.', dot + 1) < 0) return null; // stop at the registrable part
      h = h.slice(dot + 1);
    }
  }
}

module.exports = { ThreatList, parseList, LIST_URL };
