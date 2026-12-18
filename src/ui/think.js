'use strict';
// The "Think it through" panel: fills the four questions with what Yard
// could see on the page (see src/think.js), and opens searches side by side.
const $ = (id) => document.getElementById(id);
const fill = (id, notes) => {
  const ul = $(id);
  ul.textContent = '';
  for (const n of notes || []) {
    const li = document.createElement('li');
    li.className = n.ok === true ? 'good' : n.ok === false ? 'warn' : 'ask';
    li.textContent = n.text;
    ul.appendChild(li);
  }
};
window.yard.onThinkPage((p) => {
  const empty = !p || p.empty;
  $('empty').hidden = !empty;
  $('qs').hidden = empty;
  $('page-title').textContent = empty ? '' : (p.headline || p.host || '');
  if (empty) return;
  $('note').value = '';
  fill('who', p.notes.who);
  fill('when', p.notes.when);
  fill('want', p.notes.want);
  fill('others', p.notes.others);
  $('other').disabled = $('fact').disabled = !p.queries;
});
$('other').addEventListener('click', () => window.yard.thinkSearch('others'));
$('fact').addEventListener('click', () => window.yard.thinkSearch('factcheck'));
$('close').addEventListener('click', () => window.yard.thinkToggle());
