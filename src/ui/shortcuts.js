'use strict';

const $ = (id) => document.getElementById(id);
let data = { list: [], starters: [], ais: [], limits: {} };
let editing = null; // id being edited, or '' for a new one

function button(label, onClick, primary) {
  const b = document.createElement('button');
  b.className = primary ? 'btn primary' : 'btn';
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

const aiName = (id) => (data.ais.find((a) => a.id === id) || { name: id }).name;

function row(title, meta, buttons) {
  const li = document.createElement('li');
  const box = document.createElement('div');
  box.className = 'grow';
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = title;
  const sub = document.createElement('div');
  sub.className = 'meta';
  sub.textContent = meta;
  box.append(name, sub);
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(...buttons);
  li.append(box, actions);
  return li;
}

function describe(s) {
  return [aiName(s.ai), s.sites.length ? `On ${s.sites.join(', ')}` : 'On any site', s.examples ? 'With your examples' : '']
    .filter(Boolean).join(' · ');
}

function render() {
  $('empty').hidden = data.list.length > 0;
  const ul = $('list');
  ul.textContent = '';
  ul.hidden = !data.list.length;
  for (const s of data.list) {
    ul.appendChild(row(s.name, describe(s), [
      button('Edit', () => edit(s)),
      button('Delete', async () => {
        if (!confirm(`Delete “${s.name}”?`)) return;
        await window.yard.deleteShortcut(s.id);
        load();
      }),
    ]));
  }
  const st = $('starters');
  st.textContent = '';
  const have = new Set(data.list.map((s) => s.name.toLowerCase()));
  for (const s of data.starters) {
    const added = have.has(s.name.toLowerCase());
    const b = button(added ? 'Added' : 'Add', async () => {
      const r = await window.yard.saveShortcut({ ...s });
      if (r && r.ok) load();
    });
    b.disabled = added;
    st.appendChild(row(s.name, s.instruction, [b]));
  }
}

function edit(s) {
  editing = s ? s.id : '';
  $('editor-title').textContent = s ? 'Edit shortcut' : 'New shortcut';
  $('f-name').value = (s && s.name) || '';
  $('f-instruction').value = (s && s.instruction) || '';
  $('f-examples').value = (s && s.examples) || '';
  $('f-sites').value = s ? s.sites.join(', ') : '';
  $('f-ai').value = (s && s.ai) || 'auto';
  $('error').hidden = true;
  $('editor').hidden = false;
  $('f-name').focus();
  $('editor').scrollIntoView({ block: 'nearest' });
}

async function load() {
  data = (await window.yard.getShortcuts()) || data;
  const sel = $('f-ai');
  if (!sel.options.length) {
    for (const a of data.ais) {
      const o = document.createElement('option');
      o.value = a.id;
      o.textContent = a.name;
      sel.appendChild(o);
    }
  }
  const lim = data.limits || {};
  if (lim.name) $('f-name').maxLength = lim.name;
  if (lim.instruction) $('f-instruction').maxLength = lim.instruction;
  if (lim.examples) $('f-examples').maxLength = lim.examples;
  render();
}

$('add').addEventListener('click', () => edit(null));
$('cancel').addEventListener('click', () => { $('editor').hidden = true; });
$('editor').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.yard.saveShortcut({
    id: editing || undefined,
    name: $('f-name').value,
    instruction: $('f-instruction').value,
    examples: $('f-examples').value,
    sites: $('f-sites').value,
    ai: $('f-ai').value,
  });
  if (r && r.ok) { $('editor').hidden = true; load(); return; }
  $('error').textContent = (r && r.error) || 'Couldn’t save this shortcut.';
  $('error').hidden = false;
});
$('help').addEventListener('click', () => window.yard.helpMakeShortcut($('idea').value));
$('idea').addEventListener('keydown', (e) => { if (e.key === 'Enter') window.yard.helpMakeShortcut($('idea').value); });
window.addEventListener('focus', load);
load();
