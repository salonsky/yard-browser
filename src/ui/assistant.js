'use strict';

const $ = (id) => document.getElementById(id);
const chat = $('chat');
const input = $('input');
const sendBtn = $('send');

let history = []; // [{ role, content }] sent to the AI
let current = null; // { id, raw, el, body }
let ready = false;

// ---------------------------------------------------------------- markdown
// A small, safe renderer: builds DOM nodes, never HTML strings.
function inline(parent, text) {
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) parent.append(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      const b = document.createElement('b');
      b.textContent = tok.slice(2, -2);
      parent.append(b);
    } else if (tok.startsWith('`')) {
      const c = document.createElement('code');
      c.textContent = tok.slice(1, -1);
      parent.append(c);
    } else {
      const a = document.createElement('a');
      a.href = m[2];
      a.textContent = tok.slice(1, tok.indexOf(']'));
      parent.append(a);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parent.append(text.slice(last));
}

function renderMarkdown(el, md) {
  el.textContent = '';
  const lines = md.replace(/\r/g, '').split('\n');
  let list = null;
  let para = [];
  const flushPara = () => {
    if (!para.length) return;
    const p = document.createElement('p');
    para.forEach((line, i) => { if (i) p.append(document.createElement('br')); inline(p, line); });
    el.append(p);
    para = [];
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const head = line.match(/^#{1,4}\s+(.*)$/);
    if (bullet || num) {
      flushPara();
      const tag = bullet ? 'UL' : 'OL';
      if (!list || list.tagName !== tag) { list = document.createElement(tag); el.append(list); }
      const li = document.createElement('li');
      inline(li, (bullet || num)[1]);
      list.append(li);
      continue;
    }
    list = null;
    if (head) {
      flushPara();
      const h = document.createElement('h3');
      inline(h, head[1]);
      el.append(h);
    } else if (!line.trim()) flushPara();
    else para.push(line);
  }
  flushPara();
}

// ------------------------------------------------------------------- chat
function scrollDown() { chat.scrollTop = chat.scrollHeight; }

function addBubble(cls, text) {
  $('welcome').hidden = true;
  const el = document.createElement('div');
  el.className = `msg ${cls}`;
  if (text != null) el.textContent = text;
  chat.append(el);
  scrollDown();
  return el;
}

function setBusy(busy) {
  sendBtn.classList.toggle('stop', busy);
  sendBtn.title = busy ? 'Stop' : 'Send (Enter)';
  sendBtn.setAttribute('aria-label', busy ? 'Stop' : 'Send');
  sendBtn.firstElementChild.innerHTML = '';
  const ns = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', busy ? 'M7 7h10v10H7z' : 'M5 12h14M13 6l6 6-6 6');
  sendBtn.firstElementChild.append(path);
}

async function ask(text, usePage) {
  text = String(text || '').trim();
  if (!text || current) return;
  if (!ready) { $('setup').hidden = false; return; }
  addBubble('user', text);
  history.push({ role: 'user', content: text });
  const el = addBubble('bot');
  const body = document.createElement('div');
  body.className = 'cursor';
  el.append(body);
  current = { id: `a${Date.now()}${Math.random().toString(36).slice(2, 8)}`, raw: '', el, body };
  setBusy(true);
  const ok = await window.yard.askAi(current.id, history, usePage === 'tabs' ? 'tabs' : !!usePage);
  if (!ok) finish('error', 'The assistant could not start.');
}

let pendingRender = false;
function finish(kind, text) {
  if (!current) return;
  const c = current;
  current = null;
  setBusy(false);
  c.body.classList.remove('cursor');
  if (kind === 'error') {
    c.el.className = 'msg error';
    c.el.textContent = text;
    history.pop(); // let the person try the same question again
    return;
  }
  if (!c.raw.trim()) { c.el.remove(); history.pop(); return; }
  renderMarkdown(c.body, c.raw);
  history.push({ role: 'assistant', content: c.raw });
  const tools = document.createElement('div');
  tools.className = 'tools';
  const copy = document.createElement('button');
  copy.textContent = 'Copy';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(c.raw); copy.textContent = 'Copied'; } catch (_) { copy.textContent = 'Select and copy'; }
    setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
  });
  tools.append(copy);
  if (text) {
    const note = document.createElement('span');
    note.className = 'model';
    note.textContent = text;
    tools.append(note);
  }
  c.el.append(tools);
  scrollDown();
}

window.yard.onAiEvent((m) => {
  if (!current || m.id !== current.id) return;
  if (m.type === 'page') {
    const note = document.createElement('div');
    note.className = 'msg note';
    note.textContent = / open tabs$/.test(m.text) ? `Read your ${m.text}` : `Read the page: ${m.text}`;
    chat.insertBefore(note, current.el);
  } else if (m.type === 'text') {
    current.raw += m.text;
    if (!pendingRender) {
      pendingRender = true;
      requestAnimationFrame(() => {
        pendingRender = false;
        if (current) { renderMarkdown(current.body, current.raw); scrollDown(); }
      });
    }
  } else if (m.type === 'done') finish('done', m.stopped ? 'Stopped' : '');
  else if (m.type === 'error') finish('error', m.text);
});

// ----------------------------------------------------------------- inputs
function grow() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(160, input.scrollHeight)}px`;
}

function submit() {
  if (current) { window.yard.stopAi(current.id); return; }
  const text = input.value;
  if (!text.trim()) return;
  input.value = '';
  grow();
  ask(text, $('usepage').checked && !$('usepage').disabled);
}

input.addEventListener('input', grow);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
});
sendBtn.addEventListener('click', submit);

const PROMPTS = {
  summary: ['Summarise this page in a few short points. Tell me what matters most for me.', true],
  explain: ['Explain this page simply, like you would to a friend.', true],
  compare: ['Compare what my open tabs offer. Put the main differences side by side (price, features, pros and cons where they apply), then tell me which one fits me best and why.', 'tabs'],
  caption: ['Write an Instagram caption with a few hashtags for: '],
  reply: ['Write a friendly, professional reply to this customer message:\n'],
};
for (const btn of document.querySelectorAll('[data-act]')) {
  btn.addEventListener('click', () => {
    const [text, usePage] = PROMPTS[btn.dataset.act];
    if (usePage) ask(text, usePage);
    else { input.value = text; grow(); input.focus(); input.setSelectionRange(text.length, text.length); }
  });
}

$('new').addEventListener('click', () => {
  if (current) window.yard.stopAi(current.id);
  current = null;
  setBusy(false);
  history = [];
  for (const el of [...chat.querySelectorAll('.msg')]) el.remove();
  $('welcome').hidden = false;
  input.focus();
});
$('close').addEventListener('click', () => window.yard.toggleAssistant());
$('open-settings').addEventListener('click', () => window.yard.openPage('settings'));

async function refreshPage() {
  const page = await window.yard.getAiPage();
  const box = $('usepage');
  box.disabled = !page;
  if (!page) box.checked = false;
  $('usepage-label').textContent = page ? `Use the page I'm on: ${page.title}` : 'Open a website to ask about it';
}
setInterval(refreshPage, 2500);
window.addEventListener('focus', refreshPage);
refreshPage();

function applyStatus(s) {
  if (!s) return;
  ready = !!s.ready;
  $('setup').hidden = ready;
  $('model').textContent = ready ? `${s.provider} · ${s.model}` : 'Not connected';
  $('provider').textContent = ready ? s.provider : 'your AI';
}
window.yard.getAiStatus().then(applyStatus);
window.yard.onAiStatus(applyStatus);
window.yard.onAssistantAsk((q) => {
  input.value = '';
  if (q && typeof q === 'object' && PROMPTS[q.preset]) ask(...PROMPTS[q.preset]);
  else if (typeof q === 'string') ask(q, false);
});
setBusy(false);
input.focus();

function applyScale(p) { if (p && p.values) document.documentElement.style.zoom = String((p.values.uiScale || 100) / 100); }
window.yard.getSettings().then(applyScale);
window.yard.onSettings(applyScale);
