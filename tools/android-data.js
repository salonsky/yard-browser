'use strict';
// Writes the country, city and search-engine lists the Android app uses,
// from the same files the desktop app uses, so both stay the same.
// Run: node tools/android-data.js
const fs = require('fs');
const path = require('path');
const c = require('../src/countries');
const { CITIES } = require('../src/cities');
const { SEARCH_ENGINES, DEFAULT_ENGINE } = require('../src/address');
const router = require('../src/router');
const shortcuts = require('../src/shortcuts');

const re = (r) => (r ? r.source : '');
const countries = c.CHOICES.map((code) => {
  const p = c.profile(code);
  return {
    code, name: p.name, short: p.short, currency: p.currency, city: p.city, wipay: p.wipay,
    banks: p.banks, news: p.news, places: re(p.places), nameRe: re(p.nameRe),
  };
});
const out = {
  note: 'Made by tools/android-data.js from src/countries.js, src/cities.js, src/address.js, src/router.js and src/shortcuts.js. Do not edit by hand.',
  zones: c.ZONES,
  countries,
  cities: CITIES,
  engines: Object.entries(SEARCH_ENGINES).map(([id, e]) => ({ id, name: e.name, url: e.url, suggest: e.suggest, ai: !!e.ai, auto: !!e.auto })),
  router: { maxChars: router.MAX_QUICK_CHARS, maxLines: router.MAX_QUICK_LINES, rules: router.RULES, long: router.LONG_RULE, fallback: router.DEFAULT_RULE },
  defaultEngine: DEFAULT_ENGINE,
  shortcuts: { starters: shortcuts.STARTERS, limits: shortcuts.LIMITS },
};
const file = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'yard-data.json');
fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
console.log('wrote', path.relative(process.cwd(), file), countries.length, 'countries');
