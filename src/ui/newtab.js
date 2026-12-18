'use strict';

const $ = (id) => document.getElementById(id);

// ---- clock
function tick() {
  const now = new Date();
  $('c-date').textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const parts = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).formatToParts(now);
  $('c-time').textContent = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  const period = parts.find((p) => p.type === 'dayPeriod');
  $('c-ampm').textContent = period ? period.value : '';
}
tick();
setInterval(tick, 5000);

// ---- weather (Open-Meteo, no account needed)
function weatherWords(code, isDay) {
  if (code === 0) return isDay ? 'Clear' : 'Clear night';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Hazy';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'Rain';
  if (code >= 95) return 'Thunder';
  return 'Showers';
}

async function loadWeather(city) {
  const key = `yard-weather-${city.id}`;
  let data = null;
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) data = cached.data;
  } catch (_) { /* ignore */ }

  if (!data) {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('weather request failed');
    data = (await res.json()).current;
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch (_) { /* ignore */ }
  }

  $('w-desc').textContent = weatherWords(data.weather_code, data.is_day === 1);
  $('w-temp').textContent = `${Math.round(data.temperature_2m)}°`;
  $('w-city').textContent = city.name;
  $('place').hidden = false;
}

// ---- School mode: the Student Shelf takes the place of the business shortcuts.
function showShelf(s) {
  const nav = $('tiles');
  nav.textContent = '';
  for (const l of s.shelf || []) {
    const a = document.createElement('a');
    a.href = l.url;
    const span = document.createElement('span');
    span.textContent = (l.name.trim()[0] || '•').toUpperCase();
    a.append(span, document.createTextNode(l.name));
    nav.appendChild(a);
  }
  $('shelf-title').textContent = `${s.name} · Student Shelf`;
  $('shelf-title').hidden = false;
  $('money').hidden = true;
  $('split-tip').hidden = true;
}

// ---- settings: search engine and weather
function apply(payload) {
  if (!payload) return;
  const { values, options } = payload;
  const engine = options.engines.find((e) => e.id === values.searchEngine) || options.engines[0];
  $('search').action = engine.url;
  $('q').placeholder = `Search ${engine.name.replace(/ \(AI answers\)$/, '')} or enter a website`;

  $('welcome').hidden = !!values.importOffered || !!payload.school;
  if (payload.school) showShelf(payload.school);
  if (!$('welcome').hidden) $('split-tip').hidden = true; // one tip at a time
  searchWindowOn = values.searchWindow !== false;
  const c = options.country;
  $('wipay').hidden = !c.wipay;
  let bank = c.banks.find((b) => b.id === values.bank);
  if (values.bank === 'custom' && values.bankUrl) {
    let name = 'My bank';
    try { name = new URL(values.bankUrl).hostname.replace(/^www\./, ''); } catch (_) { /* keep */ }
    bank = { name, url: values.bankUrl };
  }
  $('bank').hidden = !bank;
  $('bank-set').hidden = !!bank;
  if (bank) { $('bank').textContent = bank.name; $('bank').href = bank.url; }
  loadNews(values.localNews !== false);

  if (values.weather) {
    const city = options.cities.find((c) => c.id === values.city) || options.cities[0];
    loadWeather(city).catch(() => { $('place').hidden = true; });
  } else {
    $('place').hidden = true;
  }
}

// First-time tip for Side by Side, until it has been used or closed.
(async () => {
  try { $('split-tip').hidden = !(await window.yard.splitTipWanted()) || !$('welcome').hidden; } catch (_) { /* older Yard */ }
})();
$('split-tip-go').addEventListener('click', () => { $('split-tip').hidden = true; window.yard.splitToggle(); });
$('split-tip-x').addEventListener('click', () => { $('split-tip').hidden = true; window.yard.splitTipDone(); });

$('welcome-go').addEventListener('click', () => {
  window.yard.setSetting('importOffered', true);
  window.yard.openPage('import');
});
$('welcome-x').addEventListener('click', () => {
  $('welcome').hidden = true;
  window.yard.setSetting('importOffered', true);
});

$('bank-set').addEventListener('click', (e) => { e.preventDefault(); window.yard.openPage('settings'); });

const ago = (t) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};
// Local news: the last saved headlines show at once, then fresh ones
// replace them, and they keep refreshing while the page stays open.
let newsOn = false;
let newsKey = '';
let newsTimer = null;
function drawNews(items, pics) {
  const list = $('news-list');
  list.textContent = '';
  const waiting = new Map();
  items.forEach((it, i) => {
    const li = document.createElement('li');
    if (i === 0) li.className = 'lead';
    const a = document.createElement('a');
    a.href = it.link;
    const pic = document.createElement('span');
    pic.className = 'pic';
    const initials = document.createElement('i');
    initials.textContent = String(it.source || '').split(/\s+/).map((w) => w[0]).join('').slice(0, 3);
    pic.appendChild(initials);
    const known = pics && pics[it.link];
    if (known && /^data:image\//.test(known)) showPic(pic, known, true);
    else { pic.classList.add('loading'); waiting.set(it.link, pic); }
    const text = document.createElement('span');
    text.className = 'txt';
    const b = document.createElement('b');
    b.textContent = it.title;
    const em = document.createElement('em');
    em.textContent = [it.source, ago(it.date)].filter(Boolean).join(' · ');
    text.append(b, em);
    a.append(pic, text);
    li.appendChild(a);
    list.appendChild(li);
  });
  $('news').hidden = false;
  showUpdated();
  return waiting;
}
function showPic(el, src, instant) {
  el.classList.remove('loading', 'none');
  const img = new Image();
  img.alt = '';
  if (instant) el.classList.add('ready', 'instant');
  else img.onload = () => el.classList.add('ready');
  img.src = src;
  el.appendChild(img);
}
async function fillPictures(waiting) {
  if (!waiting.size) return;
  const pics = await window.yard.getNewsPictures().catch(() => ({}));
  for (const [link, el] of waiting) {
    const src = pics && pics[link];
    if (src && /^data:image\//.test(src)) showPic(el, src, false);
    else { el.classList.remove('loading'); el.classList.add('none'); }
  }
}
// "Updated 5 min ago" beside the Refresh button, kept current.
let newsAt = 0;
function showUpdated(note) {
  const el = $('news-src');
  if (note) { el.textContent = note; return; }
  if (!newsAt) { el.textContent = 'Headlines link to the news sites'; return; }
  const min = Math.floor((Date.now() - newsAt) / 60000);
  el.textContent = min < 1 ? 'Updated just now' : min < 60 ? `Updated ${min} min ago` : `Updated ${Math.floor(min / 60)} h ago`;
}
setInterval(() => { if (newsOn) showUpdated(); }, 60 * 1000);

async function freshNews(force) {
  const r = await window.yard.getNews(force === true).catch(() => null);
  const items = (r && r.items) || [];
  if (!newsOn) return 'off';
  if (!items.length) return 'failed';
  if (r.at) newsAt = r.at;
  const key = items.map((x) => x.link).join('|');
  if (key === newsKey) { showUpdated(); return 'same'; }
  newsKey = key;
  const saved = await window.yard.getSavedNews().catch(() => null);
  fillPictures(drawNews(items, (saved && saved.pics) || {}));
  return 'new';
}

// The Refresh button: fetch the headlines again now.
$('news-refresh').addEventListener('click', async () => {
  const b = $('news-refresh');
  if (b.disabled) return;
  b.disabled = true;
  b.classList.add('busy');
  showUpdated('Checking for new stories…');
  const result = await freshNews(true);
  b.classList.remove('busy');
  b.disabled = false;
  if (result === 'failed') showUpdated("Couldn't reach the news sites. Check your connection.");
  else if (result === 'same') { showUpdated('No new stories yet'); setTimeout(() => showUpdated(), 4000); }
  else showUpdated();
});

// Coming back to a start page left open for a while: get fresh headlines.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && newsOn && newsAt && Date.now() - newsAt > 15 * 60 * 1000) freshNews();
});
async function loadNews(on) {
  newsOn = !!on;
  if (!on) { $('news').hidden = true; clearInterval(newsTimer); newsTimer = null; newsKey = ''; return; }
  if (newsTimer) return;
  // 1. what was saved last time, straight away
  const saved = await window.yard.getSavedNews().catch(() => null);
  if (saved && saved.items && saved.items.length) {
    newsKey = saved.items.map((x) => x.link).join('|');
    newsAt = saved.at || 0;
    fillPictures(drawNews(saved.items, saved.pics || {}));
  }
  // 2. fresh headlines, and again every 15 minutes while this page is open
  freshNews();
  newsTimer = setInterval(freshNews, 15 * 60 * 1000);
}

window.yard.getSettings().then(apply);
window.yard.onSettings(apply);

// The sparkle asks the assistant instead of searching the web.
document.getElementById('ai').addEventListener('click', () => {
  const q = document.getElementById('q');
  window.yard.openAssistant(q.value.trim());
  q.value = '';
});

// ---- search box with suggestions as you type
const qBox = document.getElementById('q');
const sugList = document.getElementById('sugs');
const ns = 'http://www.w3.org/2000/svg';
const SUG_ICONS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  history: 'M12 7v5l3 2M12 3a9 9 0 1 0 9 9',
  bookmark: 'M7 4h10v16l-5-3.5L7 20z',
};
const ntSug = { items: [], selected: -1, typed: '', seq: 0 };
const stripUrl = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

function renderSugs() {
  sugList.textContent = '';
  sugList.hidden = !ntSug.items.length;
  ntSug.items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = `${item.type}${i === ntSug.selected ? ' sel' : ''}`;
    li.setAttribute('role', 'option');
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', SUG_ICONS[item.type] || SUG_ICONS.search);
    svg.appendChild(p);
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = item.title;
    li.append(svg, t);
    if (item.url) {
      const sub = document.createElement('span');
      sub.className = 'sub';
      sub.textContent = stripUrl(item.url);
      li.appendChild(sub);
    }
    li.addEventListener('mousedown', (e) => { e.preventDefault(); openItem(item.value); });
    sugList.appendChild(li);
  });
}

function openItem(value) {
  ntSug.items = [];
  renderSugs();
  if (value && value.trim()) window.yard.go(value.trim());
}

let searchWindowOn = true;
qBox.addEventListener('input', async () => {
  const typed = qBox.value;
  // With the Yard Search window on, typing here moves to the address bar,
  // where the window opens and shows suggestions as you type.
  if (searchWindowOn && typed.trim()) {
    window.yard.typeInAddress(typed);
    clearTimeout(qBox.clearLater);
    qBox.clearLater = setTimeout(() => { qBox.value = ''; }, 1500);
    return;
  }
  const seq = ++ntSug.seq;
  ntSug.typed = typed;
  ntSug.selected = -1;
  if (!typed.trim()) { ntSug.items = []; renderSugs(); return; }
  const local = await window.yard.suggestLocal(typed);
  if (seq !== ntSug.seq) return;
  const pages = local.items.filter((x) => x.type === 'history' || x.type === 'bookmark').slice(0, 4);
  ntSug.items = pages;
  renderSugs();
  const remote = await window.yard.suggestRemote(typed);
  if (seq !== ntSug.seq) return;
  ntSug.items = [...(remote || []).slice(0, 5), ...pages].slice(0, 8);
  renderSugs();
});
qBox.addEventListener('keydown', (e) => {
  const n = ntSug.items.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!n) return;
    e.preventDefault();
    ntSug.selected += e.key === 'ArrowDown' ? 1 : -1;
    if (ntSug.selected >= n) ntSug.selected = -1;
    if (ntSug.selected < -1) ntSug.selected = n - 1;
    qBox.value = ntSug.selected >= 0 ? ntSug.items[ntSug.selected].fill : ntSug.typed;
    renderSugs();
  } else if (e.key === 'Escape' && n) {
    e.preventDefault();
    qBox.value = ntSug.typed;
    ntSug.items = [];
    renderSugs();
  }
});
qBox.addEventListener('blur', () => { setTimeout(() => { ntSug.items = []; renderSugs(); }, 150); });

// Enter: the highlighted suggestion, or what was typed (a website goes
// straight there; anything else is searched).
document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const pick = ntSug.selected >= 0 ? ntSug.items[ntSug.selected] : null;
  openItem(pick ? pick.value : qBox.value);
});
