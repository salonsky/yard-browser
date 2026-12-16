'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { build } = require('../tools/make-site-ask');
const router = require('../src/router');

const lf = (t) => t.replace(/\r\n/g, '\n');

test('yardbrowser.com Smart Ask was made from the latest rules', () => {
  const file = fs.readFileSync(path.join(__dirname, '..', 'site', 'smart-ask.js'), 'utf8');
  assert.strictEqual(lf(file), lf(build()), 'Run: node tools/make-site-ask.js');
});

test('the website picks the same site as the app', () => {
  // Run the page script against a tiny fake page and compare its choice with router.js.
  const el = (id) => ({ id, value: '', textContent: '', dataset: {}, addEventListener(ev, fn) { this['on' + ev] = fn; }, focus() {}, requestSubmit() {} });
  const els = { 'ask-form': el('ask-form'), 'ask-text': el('ask-text'), 'ask-pick': el('ask-pick') };
  let opened = '';
  const ctx = { document: { getElementById: (id) => els[id] || null, querySelectorAll: () => [] }, window: { open: (u) => { opened = u; } } };
  vm.runInNewContext(build(), ctx);
  const sites = { claude: 'https://claude.ai/new', chatgpt: 'https://chatgpt.com/', perplexity: 'https://www.perplexity.ai/search' };
  for (const q of ['fix my python error', 'what is the exchange rate today', 'rewrite this email to a customer', 'is a loan at 9% a good deal', 'hello there']) {
    els['ask-text'].value = q;
    els['ask-form'].onsubmit({ preventDefault() {} });
    assert.strictEqual(opened, `${sites[router.route(q).engine]}?q=${encodeURIComponent(q)}`, q);
  }
});
