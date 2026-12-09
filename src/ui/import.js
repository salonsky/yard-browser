'use strict';

const $ = (id) => document.getElementById(id);
let sources = [];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function fillProfiles() {
  const browser = sources.find((b) => b.id === $('browser').value);
  const select = $('profile');
  select.textContent = '';
  for (const p of (browser ? browser.profiles : [])) {
    const o = document.createElement('option');
    o.value = p.dir;
    o.textContent = p.name;
    select.appendChild(o);
  }
  $('profile-row').hidden = !browser || browser.profiles.length < 2;
}

async function load() {
  sources = (await window.yard.getImportSources()) || [];
  $('no-browsers').hidden = sources.length > 0;
  $('browser-rows').hidden = sources.length === 0;
  const select = $('browser');
  select.textContent = '';
  for (const b of sources) {
    const o = document.createElement('option');
    o.value = b.id;
    o.textContent = b.name;
    select.appendChild(o);
  }
  fillProfiles();
}

$('browser').addEventListener('change', fillProfiles);

$('go').addEventListener('click', async () => {
  const what = {
    bookmarks: $('want-bookmarks').checked,
    history: $('want-history').checked,
    tabs: $('want-tabs').checked,
    addresses: $('want-addresses').checked,
  };
  const out = $('browser-result');
  if (!Object.values(what).some(Boolean)) { out.textContent = 'Switch on at least one thing to bring over.'; return; }
  $('go').disabled = true;
  out.textContent = 'Importing…';
  try {
    const r = await window.yard.importBrowser($('browser').value, $('profile').value, what);
    if (r.error) { out.textContent = r.error; return; }
    const parts = [];
    if (what.bookmarks) parts.push(`${plural(r.bookmarks, 'bookmark')} added`);
    if (what.bookmarks && r.organised) parts.push(`${plural(r.organised, 'bookmark')} sorted into folders`);
    if (what.history) parts.push(`${plural(r.history, 'history entry').replace('entrys', 'entries')} added`);
    if (what.tabs && r.tabs !== undefined) parts.push(`${plural(r.tabs, 'tab')} opened`);
    if (what.addresses && r.addresses !== undefined) parts.push(`${plural(r.addresses, 'address').replace('addresss', 'addresses')} added`);
    out.textContent = [parts.join(', ') + '.', ...(r.errors || [])].join(' ');
  } finally {
    $('go').disabled = false;
  }
});

$('pick').addEventListener('click', async () => {
  const out = $('pw-result');
  const r = await window.yard.importPasswordsFile();
  if (!r || r.canceled) return;
  if (r.error) { out.textContent = r.error; return; }
  const bits = [`${plural(r.added, 'password')} added`];
  if (r.updated) bits.push(`${r.updated} updated`);
  if (r.skipped) bits.push(`${r.skipped} skipped (apps or empty)`);
  out.textContent = `${bits.join(', ')}.`;
  $('trash-row').hidden = false;
});

$('trash').addEventListener('click', async () => {
  const ok = await window.yard.trashImportedFile();
  $('trash-row').hidden = true;
  $('pw-result').textContent += ok ? ' The exported file was moved to the Recycle Bin.' : ' Please delete the exported file yourself.';
});

load();
