'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sc = require('../src/shortcuts');

const reply = sc.normalize({ name: 'Reply to a customer', instruction: 'Write a reply.', examples: 'Hey boss!', sites: 'https://www.instagram.com/x, web.whatsapp.com', ai: 'chatgpt' }, 'a1');
const quote = sc.normalize({ name: 'Quote', instruction: 'Write a quote.', ai: 'bad' }, 'a2');

test('normalize keeps what is valid and drops the rest', () => {
  assert.deepStrictEqual(reply.sites, ['instagram.com', 'web.whatsapp.com']);
  assert.strictEqual(reply.ai, 'chatgpt');
  assert.strictEqual(quote.ai, 'auto');
  assert.strictEqual(sc.normalize({ name: '', instruction: 'x' }), null);
  assert.strictEqual(sc.normalize({ name: 'x', instruction: '  ' }), null);
  assert.strictEqual(sc.normalize(null), null);
  assert.ok(sc.normalize({ name: 'x'.repeat(500), instruction: 'y' }).name.length <= sc.LIMITS.name);
  assert.deepStrictEqual(sc.normalize({ name: 'x', instruction: 'y', sites: 'javascript:alert(1) file:///c not a site' }).sites, []);
});

test('typing the name with text after it uses that text', () => {
  const m = sc.match('reply to a customer thanks for coming in', [reply, quote], '');
  assert.strictEqual(m[0].sc.id, 'a1');
  assert.strictEqual(m[0].input, 'thanks for coming in');
});

test('partial names list shortcuts; slash lists all, site ones first', () => {
  assert.strictEqual(sc.match('rep', [reply, quote], '')[0].sc.id, 'a1');
  assert.deepStrictEqual(sc.match('q', [reply, quote], ''), []);
  const all = sc.match('/', [quote, reply], 'https://web.whatsapp.com/');
  assert.deepStrictEqual(all.map((x) => x.sc.id), ['a1', 'a2']);
  assert.deepStrictEqual(sc.match('hello there', [reply, quote], ''), []);
});

test('forSite matches the site and its subdomains only', () => {
  assert.ok(sc.forSite(reply, 'https://www.instagram.com/p/1'));
  assert.ok(sc.forSite(reply, 'https://business.instagram.com/'));
  assert.ok(!sc.forSite(reply, 'https://notinstagram.com/'));
  assert.ok(!sc.forSite(reply, 'not a url'));
});

test('the prompt has the instruction, examples and text', () => {
  const p = sc.buildPrompt(reply, 'Can I book Saturday?');
  assert.ok(p.startsWith('Write a reply.'));
  assert.ok(p.includes('Hey boss!'));
  assert.ok(p.endsWith('Can I book Saturday?'));
  assert.strictEqual(sc.buildPrompt(quote, ''), 'Write a quote.');
});

test('starters are all valid shortcuts', () => {
  for (const s of sc.STARTERS) assert.ok(sc.normalize(s), s.name);
});
