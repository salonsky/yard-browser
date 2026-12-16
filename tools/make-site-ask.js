'use strict';
// Writes site/smart-ask.js: the Smart Ask box on yardbrowser.com, with the
// same rules as the app (src/router.js) and the same AI sites (src/address.js).
// Run: node tools/make-site-ask.js   (test/site-ask.test.js checks it was run)
const fs = require('fs');
const path = require('path');
const router = require('../src/router');
const { SEARCH_ENGINES } = require('../src/address');

function build() {
  const sites = {};
  for (const id of ['claude', 'chatgpt', 'perplexity']) sites[id] = { name: SEARCH_ENGINES[id].name, url: SEARCH_ENGINES[id].url };
  const data = { maxChars: router.MAX_QUICK_CHARS, maxLines: router.MAX_QUICK_LINES, rules: router.RULES, long: router.LONG_RULE, fallback: router.DEFAULT_RULE, sites };
  return `'use strict';
// Made by tools/make-site-ask.js from src/router.js. Do not edit by hand.
// Smart Ask: picks Claude, ChatGPT or Perplexity for a question and opens it
// there with the question filled in. Everything runs in this page; nothing is
// sent anywhere until the AI site opens, using the visitor's own account.
(() => {
  const D = ${JSON.stringify(data)};
  const route = (t) => {
    const long = t.length > D.maxChars || t.split(/\\r?\\n/).filter((l) => l.trim()).length > D.maxLines;
    if (long) return D.long;
    return D.rules.find((r) => new RegExp(r.re, 'i').test(t)) || D.fallback;
  };
  const form = document.getElementById('ask-form');
  if (!form) return;
  const box = document.getElementById('ask-text');
  const pick = document.getElementById('ask-pick');
  const show = () => {
    const t = box.value.trim();
    if (!t) { pick.textContent = 'Type a question to see where Yard sends it.'; return; }
    const r = route(t);
    pick.textContent = \`Yard picks \${D.sites[r.engine].name}: \${r.reason}.\`;
  };
  box.addEventListener('input', show);
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = box.value.trim();
    if (!t) { box.focus(); return; }
    const s = D.sites[route(t).engine];
    window.open(\`\${s.url}?q=\${encodeURIComponent(t)}\`, '_blank', 'noopener');
  });
  for (const b of document.querySelectorAll('[data-ask]')) {
    b.addEventListener('click', () => { box.value = b.dataset.ask; show(); box.focus(); });
  }
  show();
})();
`;
}

module.exports = { build };

if (require.main === module) {
  const file = path.join(__dirname, '..', 'site', 'smart-ask.js');
  fs.writeFileSync(file, build());
  console.log('wrote', path.relative(process.cwd(), file));
}
