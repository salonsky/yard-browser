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

// ---- settings: search engine and weather
function apply(payload) {
  if (!payload) return;
  const { values, options } = payload;
  const engine = options.engines.find((e) => e.id === values.searchEngine) || options.engines[0];
  $('search').action = engine.url;
  $('q').placeholder = `Search ${engine.name} or enter a website`;

  if (values.weather) {
    const city = options.cities.find((c) => c.id === values.city) || options.cities[0];
    loadWeather(city).catch(() => { $('place').hidden = true; });
  } else {
    $('place').hidden = true;
  }
}

window.yard.getSettings().then(apply);
window.yard.onSettings(apply);

// The sparkle asks the assistant instead of searching the web.
document.getElementById('ai').addEventListener('click', () => {
  const q = document.getElementById('q');
  window.yard.openAssistant(q.value.trim());
  q.value = '';
});

// Typing a website goes straight there; anything else is searched.
document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('q').value.trim();
  if (q) window.yard.go(q);
});
