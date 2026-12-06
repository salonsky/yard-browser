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

const KIND_NAMES = { camera: 'Camera', microphone: 'Microphone', location: 'Location', notifications: 'Notifications' };

async function renderPerms() {
  const sites = (await window.yard.getSitePermissions()) || [];
  const list = $('perm-list');
  list.textContent = '';
  $('perm-empty').hidden = sites.length > 0;
  list.hidden = sites.length === 0;
  for (const site of sites) {
    const li = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'grow';
    const name = document.createElement('span');
    name.className = 'name';
    try { name.textContent = new URL(site.origin).host; } catch (_) { name.textContent = site.origin; }
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = site.perms.map((p) => `${KIND_NAMES[p.kind]}: ${p.value === 'allow' ? 'allowed' : 'blocked'}`).join(' · ');
    box.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'actions';
    const reset = document.createElement('button');
    reset.className = 'btn';
    reset.textContent = 'Reset';
    reset.title = 'The site will ask again next time';
    reset.addEventListener('click', async () => { await window.yard.resetSitePermissions(site.origin); renderPerms(); });
    actions.appendChild(reset);
    li.append(box, actions);
    list.appendChild(li);
  }
}
renderPerms();
window.addEventListener('focus', renderPerms);

$('clear-data').addEventListener('click', async () => {
  const btn = $('clear-data');
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Sure? Click again';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Clear'; }, 4000);
    return;
  }
  delete btn.dataset.armed;
  btn.disabled = true;
  btn.textContent = 'Clearing…';
  await window.yard.clearBrowsingData();
  btn.textContent = 'Cleared';
  setTimeout(() => { btn.disabled = false; btn.textContent = 'Clear'; }, 2500);
});
