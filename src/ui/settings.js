'use strict';

const $ = (id) => document.getElementById(id);
let built = false;

function fill(select, items) {
  select.textContent = '';
  for (const item of items) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.name;
    select.appendChild(option);
  }
}

function render(payload) {
  if (!payload) return;
  const { values, options, version } = payload;
  if (!built) {
    fill($('searchEngine'), options.engines);
    fill($('city'), options.cities);
    fill($('defaultZoom'), options.zooms.map((z) => ({ id: String(z), name: `${z}%` })));
    built = true;
  }
  $('theme').value = values.theme;
  $('searchEngine').value = values.searchEngine;
  $('bookmarksBar').checked = values.bookmarksBar;
  $('compactSidebar').checked = values.compactSidebar;
  $('savePasswords').checked = values.savePasswords;
  $('defaultZoom').value = String(values.defaultZoom);
  $('weather').checked = values.weather;
  $('city').value = values.city;
  $('city').disabled = !values.weather;
  $('about').textContent = `Yard Browser ${version}`;
}

for (const id of ['theme', 'searchEngine', 'city']) {
  $(id).addEventListener('change', (e) => window.yard.setSetting(id, e.target.value));
}
$('defaultZoom').addEventListener('change', (e) => window.yard.setSetting('defaultZoom', Number(e.target.value)));
$('open-passwords').addEventListener('click', () => window.yard.openPage('passwords'));
$('open-import').addEventListener('click', () => window.yard.openPage('import'));
for (const id of ['bookmarksBar', 'weather', 'compactSidebar', 'savePasswords']) {
  $(id).addEventListener('change', (e) => window.yard.setSetting(id, e.target.checked));
}

window.yard.getSettings().then(render);
window.yard.onSettings(render);
