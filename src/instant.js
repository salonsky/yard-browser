'use strict';
// Instant answers shown while typing in the Yard Search window: sums,
// currency, weather, Bible references and booking. Detection and maths only;
// the main process fetches rates and weather.

// ---- calculator: + - * / ^ % and brackets, no eval.
// "15% of 4,500", "what is 20 percent of 350?", "calculate 12*4" -> sums.
function sumWords(input) {
  return String(input).trim()
    .replace(/^(what\s*(is|'s)|whats|calculate|calc|work out)\s+/i, '')
    .replace(/[?=\s]+$/, '')
    .replace(/(\d)\s*(%|percent|per cent)\s+of\s+/gi, '$1%*')
    .replace(/(\d)\s*(percent|per cent)\b/gi, '$1%')
    .replace(/(\d)\s+(times|multiplied by)\s+/gi, '$1*')
    .replace(/(\d)\s+(divided by|over)\s+/gi, '$1/')
    .replace(/(\d)\s+plus\s+/gi, '$1+')
    .replace(/(\d)\s+minus\s+/gi, '$1-');
}

function calc(input) {
  const s = sumWords(input).replace(/×|x(?=\s*[\d(])/gi, '*').replace(/÷/g, '/').replace(/,(?=\d{3}\b)/g, '').replace(/\s+/g, '');
  if (!/^[\d.+\-*/^%()]+$/.test(s) || !/\d/.test(s) || !/[+\-*/^%]/.test(s.replace(/^-/, ''))) return null;
  const tokens = s.match(/\d*\.?\d+|[+\-*/^%()]/g);
  if (!tokens || tokens.join('') !== s) return null;
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function primary() {
    const t = next();
    if (t === '(') { const v = expr(); if (next() !== ')') throw new Error('bracket'); return v; }
    if (t === '-') return -primary();
    if (t === '+') return primary();
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error('number');
    if (peek() === '%') { next(); return n / 100; }
    return n;
  }
  function power() {
    const b = primary();
    if (peek() === '^') { next(); return b ** power(); }
    return b;
  }
  function term() {
    let v = power();
    while (peek() === '*' || peek() === '/') v = next() === '*' ? v * power() : v / power();
    return v;
  }
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term();
    return v;
  }
  try {
    const v = expr();
    if (i !== tokens.length || !Number.isFinite(v)) return null;
    return Math.round(v * 1e10) / 1e10;
  } catch (_) { return null; }
}

// ---- currency
const CURRENCIES = {
  TTD: ['ttd', 'tt\\$', 'tt', 'trinidad dollars?', 'tt dollars?'],
  USD: ['usd', 'us\\$', '\\$', 'us dollars?', 'american dollars?', 'dollars?'],
  EUR: ['eur', '€', 'euros?'],
  GBP: ['gbp', '£', 'pounds?'],
  CAD: ['cad', 'canadian dollars?'],
  JMD: ['jmd', 'jamaican dollars?'],
  BBD: ['bbd', 'barbados dollars?', 'bajan dollars?'],
  XCD: ['xcd', 'ec\\$', 'ec dollars?', 'eastern caribbean dollars?'],
  GYD: ['gyd', 'guyana dollars?'],
};
const NAMES = { TTD: 'TT dollars', USD: 'US dollars', EUR: 'euros', GBP: 'pounds', CAD: 'Canadian dollars', JMD: 'Jamaican dollars', BBD: 'Barbados dollars', XCD: 'EC dollars', GYD: 'Guyana dollars' };
const SYMBOL = { TTD: 'TT$', USD: 'US$', EUR: '€', GBP: '£', CAD: 'C$', JMD: 'J$', BBD: 'Bds$', XCD: 'EC$', GYD: 'G$' };
const curRe = Object.entries(CURRENCIES).map(([code, alts]) => [code, new RegExp(`^(?:${alts.join('|')})$`, 'i')]);
const codeOf = (word) => { const w = String(word || '').trim(); const hit = curRe.find(([, re]) => re.test(w)); return hit ? hit[0] : null; };

function currency(q, home = 'TTD') {
  const t = String(q).trim().toLowerCase().replace(/\s+/g, ' ');
  // "100 usd to ttd", "us$100 in tt", "100 usd", "$50 to tt"
  const m = t.match(/^([a-z$€£ ]*?)\s?(\d[\d,]*(?:\.\d+)?)\s?([a-z$€£. ]*?)(?:\s(?:to|in|into|=)\s([a-z$€£. ]+))?$/);
  if (!m) return null;
  const amount = Number(m[2].replace(/,/g, ''));
  const fromWord = (m[1] || m[3] || '').trim();
  const from = codeOf(fromWord);
  if (!from || !(amount > 0)) return null;
  let to = m[4] ? codeOf(m[4]) : null;
  if (m[4] && !to) return null;
  if (!to) {
    if (!m[1] && !m[3]) return null;
    // A bare "$" with no target is too vague; "100 usd" means into the
    // home currency (TT dollars in Trinidad), and home money into US dollars.
    if (fromWord === '$') return null;
    const h = SYMBOL[home] ? home : 'USD';
    to = from === h ? (h === 'USD' ? null : 'USD') : h;
    if (!to) return null;
  }
  if (to === from) return null;
  return { amount, from, to };
}

const money = (code, n) => `${SYMBOL[code]}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---- Bible references
const BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel',
  '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs',
  'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos',
  'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark',
  'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians',
  'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James',
  '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation'];
const ALIASES = { psalm: 'Psalms', ps: 'Psalms', gen: 'Genesis', ex: 'Exodus', exod: 'Exodus', lev: 'Leviticus', deut: 'Deuteronomy',
  prov: 'Proverbs', eccl: 'Ecclesiastes', song: 'Song of Solomon', isa: 'Isaiah', jer: 'Jeremiah', ezek: 'Ezekiel', dan: 'Daniel',
  matt: 'Matthew', mt: 'Matthew', mk: 'Mark', lk: 'Luke', jn: 'John', rom: 'Romans', gal: 'Galatians', eph: 'Ephesians',
  phil: 'Philippians', col: 'Colossians', heb: 'Hebrews', jas: 'James', rev: 'Revelation', revelations: 'Revelation' };

function bible(q) {
  const m = String(q).trim().match(/^([1-3]\s?)?([a-z][a-z .]{1,22}?)\.?\s+(\d{1,3})(?::(\d{1,3})(?:\s?[-–]\s?(\d{1,3}))?)?$/i);
  if (!m) return null;
  const num = m[1] ? `${m[1].trim()} ` : '';
  const word = m[2].trim().toLowerCase();
  let book = BOOKS.find((b) => b.toLowerCase() === `${num}${word}`)
    || (ALIASES[word] && !num ? ALIASES[word] : null)
    || BOOKS.find((b) => num && b.toLowerCase().startsWith(`${num}${word}`) && word.length >= 2)
    || BOOKS.find((b) => !num && !/^\d/.test(b) && word.length >= 3 && b.toLowerCase().startsWith(word));
  if (!book) return null;
  const ref = `${book} ${m[3]}${m[4] ? `:${m[4]}` : ''}${m[5] ? `–${m[5]}` : ''}`;
  return { ref };
}

// ---- weather
function weather(q, cities) {
  const t = String(q).trim().toLowerCase();
  const m = t.match(/^(?:weather|forecast|temperature|is it raining)(?:\s+(?:in|for|at))?\s*(.*)$/) || t.match(/^(.+?)\s+(?:weather|forecast)$/);
  if (!m) return null;
  const place = (m[1] || '').trim();
  if (!place) return { city: null };
  const city = cities.find((c) => c.name.toLowerCase() === place || c.id === place.replace(/\s+/g, '-'));
  return city ? { city } : null;
}

const WMO = [[0, 'Clear'], [2, 'Partly cloudy'], [3, 'Cloudy'], [48, 'Fog'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Rain showers'], [86, 'Snow showers'], [99, 'Thunderstorms']];
const weatherWords = (code) => (WMO.find(([max]) => code <= max) || [0, 'Weather'])[1];

// ---- booking
function booking(q) {
  return /^(book|booking|make|schedule)\b.*\b(haircut|cut|trim|shave|barber|salon|appointment|hair)\b|^(haircut|barber) (appointment|booking)$/i.test(String(q).trim());
}

// What kind of instant answer a query asks for, if any.
function detect(q, cities = [], home = 'TTD') {
  const text = String(q || '').trim();
  if (!text || text.length > 80) return null;
  const n = calc(text);
  if (n !== null && !/^\d+(\.\d+)?$/.test(text)) return { kind: 'calc', value: n, expr: text };
  const c = currency(text, home);
  if (c) return { kind: 'currency', ...c };
  const w = weather(text, cities);
  if (w) return { kind: 'weather', ...w };
  const b = bible(text);
  if (b) return { kind: 'bible', ...b };
  if (booking(text)) return { kind: 'booking' };
  return null;
}

// Whether a search reads like a question worth an AI answer.
function isQuestion(q) {
  const t = String(q || '').trim().toLowerCase();
  if (t.endsWith('?')) return true;
  if (/^(who|what|when|where|why|how|which|is|are|can|could|should|does|do|did|will|would|explain|compare|best|top|cheapest|difference|meaning of|define)\b/.test(t)) return true;
  return t.split(/\s+/).length >= 6;
}

module.exports = { calc, currency, bible, weather, booking, detect, isQuestion, money, NAMES, weatherWords };
