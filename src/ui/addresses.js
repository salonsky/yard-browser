'use strict';

const $ = (id) => document.getElementById(id);
const FIELDS = ['name', 'organization', 'line1', 'line2', 'city', 'state', 'zip', 'country', 'phone', 'email'];
let list = [];
let editing = null; // id being edited, or '' for a new one

function button(label, onClick) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function render() {
  $('empty').hidden = list.length > 0;
  const ul = $('list');
  ul.textContent = '';
  ul.hidden = !list.length;
  for (const a of list) {
    const li = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'grow';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = a.name || a.organization || a.line1 || 'Address';
    const sub = document.createElement('div');
    sub.className = 'meta';
    sub.textContent = [a.organization && a.name ? a.organization : '', a.line1, a.line2, a.city, a.state, a.zip, a.country, a.phone, a.email]
      .filter(Boolean).join(' · ');
    box.append(name, sub);
    li.append(box, button('Edit', () => edit(a)), button('Delete', async () => {
      await window.yard.removeAddress(a.id);
      load();
    }));
    ul.appendChild(li);
  }
}

function edit(a) {
  editing = a ? a.id : '';
  $('editor-title').textContent = a ? 'Edit address' : 'Add address';
  for (const f of FIELDS) $(`f-${f}`).value = (a && a[f]) || '';
  $('editor').hidden = false;
  $('f-name').focus();
  $('editor').scrollIntoView({ block: 'nearest' });
}

$('add').addEventListener('click', () => edit(null));
$('cancel').addEventListener('click', () => { $('editor').hidden = true; });
$('editor').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = { id: editing || undefined };
  for (const f of FIELDS) a[f] = $(`f-${f}`).value;
  if (await window.yard.saveAddress(a)) {
    $('editor').hidden = true;
    load();
  }
});
$('import').addEventListener('click', (e) => { e.preventDefault(); window.yard.openPage('import'); });

async function load() {
  list = await window.yard.getAddresses();
  render();
}
load();
