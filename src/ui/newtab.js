'use strict';

const $ = (id) => document.getElementById(id);

// Short lines for the quote card, one per day.
const LINES = [
  'Dream bigger. Work harder. Make it happen.',
  'Every great cut starts with a steady hand.',
  'Small steps every day add up to big wins.',
  'Serve one customer well, and they bring ten.',
  'Your craft is your brand. Keep it sharp.',
  'Start where you are. Use what you have.',
  'Good business is built one regular at a time.',
];
const day = Math.floor(Date.now() / 86400000);
$('quote').textContent = LINES[day % LINES.length];

// ---- clock
function tick() {
  const now = new Date();
  $('c-date').textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  $('c-time').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
tick();
setInterval(tick, 15000);

// ---- weather (Open-Meteo, no account needed)
function weatherIcon(code, isDay) {
  if (code === 0) return isDay ? '☀️' : '🌙';
  if (code <= 2) return isDay ? '🌤️' : '☁️';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧️';
  if (code >= 95) return '⛈️';
  return '⛅';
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

  $('w-icon').textContent = weatherIcon(data.weather_code, data.is_day === 1);
  $('w-temp').textContent = `${Math.round(data.temperature_2m)}°C`;
  $('w-city').textContent = city.name;
  $('weather').hidden = false;
}

// ---- settings: search engine and weather
function apply(payload) {
  if (!payload) return;
  const { values, options } = payload;
  const engine = options.engines.find((e) => e.id === values.searchEngine) || options.engines[0];
  $('search').action = engine.url;
  $('q').placeholder = `Search the web with ${engine.name}...`;

  if (values.weather) {
    const city = options.cities.find((c) => c.id === values.city) || options.cities[0];
    loadWeather(city).catch(() => { $('weather').hidden = true; });
  } else {
    $('weather').hidden = true;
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
