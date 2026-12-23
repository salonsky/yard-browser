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
  const c = options.country;
  fill($('country'), options.countries);
  $('country').value = values.country;
  fill($('bank'), [{ id: 'none', name: 'None' }, ...c.banks, { id: 'custom', name: 'Another bank…' }]);
  $('bank-hint').textContent = `Shown with ${c.wipay ? 'WiPay and ' : ''}PayPal under "Money" on the start page, for one-click online banking.`;
  $('bank-own').hidden = values.bank !== 'custom';
  if (document.activeElement !== $('bankUrl')) $('bankUrl').value = values.bankUrl || '';
  $('boost-label').textContent = `${c.short} results`;
  $('news-hint').textContent = c.news.length
    ? `Headlines from ${c.news.length > 1 ? `${c.news.slice(0, -1).join(', ')} and ${c.news[c.news.length - 1]}` : c.news[0]}. Each one opens the story on the news site.`
    : `Yard doesn't have news sites for ${c.name} yet.`;
  $('theme').value = values.theme;
  $('searchEngine').value = values.searchEngine;
  $('askWith').value = values.askWith;
  $('askWith').querySelector('[value="key"]').textContent = payload.hasAiKey ? 'Answer inside Yard (your AI key)' : 'Answer inside Yard (add your key under AI assistant)';
  $('aiAnswers').value = values.aiAnswers;
  $('bank').value = values.bank;
  $('localBoost').value = values.localBoost;
  $('localNews').checked = values.localNews;
  $('bookmarksBar').checked = values.bookmarksBar;
  $('compactSidebar').checked = values.compactSidebar;
  $('savePasswords').checked = values.savePasswords;
  $('searchSuggestions').checked = values.searchSuggestions;
  $('httpsOnly').checked = values.httpsOnly;
  $('searchWindow').checked = values.searchWindow;
  $('reduceMotion').checked = !!values.reduceMotion;
  $('recall').checked = values.recall !== false;
  $('darkWebsites').checked = values.darkWebsites !== false;
  for (const id of ['restoreTabs', 'sleepTabs', 'safeBrowsing', 'localNews']) $(id).checked = values[id];
  $('secureDns').value = values.secureDns;
  $('defaultZoom').value = String(values.defaultZoom);
  $('uiScale').value = String(values.uiScale);
  $('weather').checked = values.weather;
  $('city').value = values.city;
  $('city').disabled = !values.weather;
  $('about').textContent = `Yard Browser ${version}`;
}

for (const id of ['theme', 'searchEngine', 'askWith', 'city', 'aiAnswers', 'bank', 'localBoost', 'country']) {
  $(id).addEventListener('change', (e) => window.yard.setSetting(id, e.target.value));
}
$('secureDns').addEventListener('change', (e) => window.yard.setSetting('secureDns', e.target.value));
$('uiScale').addEventListener('change', (e) => window.yard.setSetting('uiScale', Number(e.target.value)));
$('defaultZoom').addEventListener('change', (e) => window.yard.setSetting('defaultZoom', Number(e.target.value)));
$('open-passwords').addEventListener('click', () => window.yard.openPage('passwords'));
$('open-import').addEventListener('click', () => window.yard.openPage('import'));
for (const id of ['bookmarksBar', 'weather', 'compactSidebar', 'savePasswords', 'searchSuggestions', 'httpsOnly', 'searchWindow', 'reduceMotion', 'recall', 'restoreTabs', 'sleepTabs', 'safeBrowsing', 'darkWebsites']) {
  $(id).addEventListener('change', (e) => window.yard.setSetting(id, e.target.checked));
}

window.yard.getSettings().then(render);

$('bank-own').addEventListener('submit', async (e) => {
  e.preventDefault();
  let url = $('bankUrl').value.trim();
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (url && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url)) { $('bank-msg').textContent = 'Enter the bank\u2019s website, starting with https://'; return; }
  $('bank-msg').textContent = '';
  await window.yard.setSetting('bankUrl', url);
  $('bank-msg').textContent = 'Saved';
});

// ---- Work mode
async function loadWork() {
  const w = await window.yard.getWorkMode();
  document.body.classList.toggle('locked', !!w.on);
  $('work-lock').hidden = !w.on;
  if (!w.on && !$('work-sites').value) $('work-sites').value = (w.sites.length ? w.sites : w.suggested).join('\n');
}
$('work-on').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pin = $('work-pin').value;
  if (pin !== $('work-pin2').value) { $('work-on-msg').textContent = 'The two PINs don’t match.'; return; }
  const r = await window.yard.startWorkMode(pin, $('work-sites').value);
  $('work-on-msg').textContent = r && r.ok ? '' : ((r && r.error) || 'Couldn’t turn on work mode.');
  if (r && r.ok) { $('work-pin').value = ''; $('work-pin2').value = ''; loadWork(); window.scrollTo(0, 0); }
});
$('work-off').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.yard.stopWorkMode($('work-off-pin').value);
  $('work-off-pin').value = '';
  $('work-off-msg').textContent = r && r.ok ? '' : ((r && r.error) || 'Couldn’t turn off work mode.');
  if (r && r.ok) loadWork();

});
loadWork();
// ---- School mode: the school's banner, and the teacher PIN to unlock settings here.
async function loadSchool() {
  const s = await window.yard.getSchool().catch(() => null);
  $('school-lock').hidden = !(s && s.on);
  if (!s || !s.on) return;
  $('school-title').textContent = `Managed by ${s.name}`;
  $('school-unlock').hidden = !!s.unlocked || !s.hasPin;
  $('school-relock').hidden = !s.unlocked;
  document.body.classList.toggle('school-locked', !s.unlocked);
}
$('school-unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.yard.unlockSchool($('school-pin').value);
  $('school-pin').value = '';
  $('school-msg').textContent = r && r.ok ? '' : ((r && r.error) || 'That PIN is not right.');
  loadSchool();
});
$('school-lock-btn').addEventListener('click', async () => { await window.yard.lockSchool(); loadSchool(); });
loadSchool();


// ---- Lock private tabs with a PIN
async function loadPrivateLock() {
  const p = await window.yard.getPrivateLock();
  $('plock-on').hidden = !!(p && p.on);
  $('plock-off').hidden = !(p && p.on);
  $('plock-hint').textContent = p && p.on
    ? 'On. Private tabs open only after your PIN, and lock again when you go back to a normal tab.'
    : 'Private tabs stay hidden behind a lock until you enter your PIN, and lock again when you go back to a normal tab. Good for a shared computer.';
}
$('plock-on').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('plock-pin').value !== $('plock-pin2').value) { $('plock-msg').textContent = 'The two PINs don’t match.'; return; }
  const r = await window.yard.setPrivateLock($('plock-pin').value);
  $('plock-msg').textContent = r && r.ok ? 'Private tabs are now locked.' : ((r && r.error) || 'Couldn’t turn on the lock.');
  if (r && r.ok) { $('plock-pin').value = ''; $('plock-pin2').value = ''; loadPrivateLock(); }
});
$('plock-off').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.yard.removePrivateLock($('plock-off-pin').value);
  $('plock-off-pin').value = '';
  $('plock-msg').textContent = r && r.ok ? 'The lock is off.' : ((r && r.error) || 'Couldn’t turn off the lock.');
  if (r && r.ok) loadPrivateLock();
});
loadPrivateLock();
window.yard.onSettings(render);

const KIND_NAMES = { camera: 'Camera', microphone: 'Microphone', location: 'Location', notifications: 'Notifications', clipboard: 'Paste', popups: 'Pop-ups' };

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

for (const what of ['bookmarks', 'passwords', 'history']) {
  $(`exp-${what}`).addEventListener('click', async () => {
    const r = await window.yard.exportData(what);
    if (!r || r.cancelled) return;
    $('exp-result').hidden = false;
    $('exp-text').textContent = r.ok
      ? `Saved ${r.count} ${r.count === 1 ? what.replace(/s$/, '') : what === 'history' ? 'history entries' : what} to “${r.file}”.${what === 'passwords' ? ' Delete the file once you’ve imported it.' : ''}`
      : (r.error || 'Export didn’t work.');
  });
}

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

// ------------------------------------------------------------------- AI
let aiState = null;

function aiCurrent() { return aiState.providers.find((p) => p.id === aiState.provider); }

async function loadModels() {
  const row = $('ai-model-row');
  const cur = aiCurrent();
  if (!cur || !cur.hasKey) { row.hidden = true; return; }
  const r = await window.yard.getAiModels();
  const select = $('ai-model');
  select.textContent = '';
  const ids = r && r.models ? r.models : (cur.model ? [cur.model] : []);
  for (const id of ids) {
    const o = document.createElement('option');
    o.value = id;
    o.textContent = id;
    select.appendChild(o);
  }
  select.value = cur.model;
  row.hidden = ids.length === 0;
}

function renderAi(state) {
  aiState = state;
  const sel = $('ai-provider');
  if (!sel.options.length) {
    for (const p of state.providers) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name;
      sel.appendChild(o);
    }
  }
  sel.value = state.provider;
  const cur = aiCurrent();
  const status = $('ai-key-status');
  status.className = cur.hasKey ? 'hint ok' : 'hint';
  status.textContent = cur.hasKey ? `Key saved (ends in ${cur.keyEnd}). Ready to use.` : 'No key saved.';
  if (!state.canStore) { status.className = 'hint bad'; status.textContent = "This computer can't lock keys securely, so Yard won't save one."; }
  $('ai-key-remove').hidden = !cur.hasKey;
  $('ai-key').placeholder = cur.hasKey ? 'Paste a new key to replace it' : 'Paste your API key';
  $('ai-key-help').href = cur.keyHelp;
  if (document.activeElement !== $('ai-about')) $('ai-about').value = state.about;
  loadModels();
}

async function refreshAi() { renderAi(await window.yard.getAiSettings()); }

$('ai-provider').addEventListener('change', async (e) => { await window.yard.setAi('provider', e.target.value); refreshAi(); });
$('ai-model').addEventListener('change', (e) => window.yard.setAi('model', e.target.value));
$('ai-about').addEventListener('change', (e) => window.yard.setAi('about', e.target.value));
$('ai-key-save').addEventListener('click', async () => {
  const key = $('ai-key').value.trim();
  const status = $('ai-key-status');
  if (!key) { status.className = 'hint bad'; status.textContent = 'Paste your key first.'; return; }
  $('ai-key-save').disabled = true;
  status.className = 'hint';
  status.textContent = 'Checking the key…';
  const r = await window.yard.saveAiKey(aiState.provider, key);
  $('ai-key-save').disabled = false;
  if (r && r.ok) { $('ai-key').value = ''; refreshAi(); } else {
    status.className = 'hint bad';
    status.textContent = (r && r.error) || 'The key could not be saved.';
  }
});
$('ai-key').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('ai-key-save').click(); });
$('ai-key-remove').addEventListener('click', async () => { await window.yard.removeAiKey(aiState.provider); refreshAi(); });
refreshAi();
