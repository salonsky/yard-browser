'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Vault } = require('../src/vault');

const fakeStore = () => ({ data: { entries: [], never: [] }, save() {} });
const fakeCrypt = (ok = true) => ({
  available: () => ok,
  encrypt: (t) => Buffer.from(`enc:${t}`).toString('base64'),
  decrypt: (b) => Buffer.from(b, 'base64').toString().replace(/^enc:/, ''),
});

test('save, update, never and fill', () => {
  const store = fakeStore();
  const v = new Vault(store, fakeCrypt());
  const site = 'https://aismartbooking.com';
  assert.strictEqual(v.status(site, 'stetson', 'one'), 'save');
  v.save(site, 'stetson', 'one');
  assert.ok(!JSON.stringify(store.data).includes('"one"'), 'stored encrypted, not plain');
  assert.strictEqual(v.status(site, 'stetson', 'one'), null);
  assert.strictEqual(v.status(site, 'stetson', 'two'), 'update');
  v.save(site, 'stetson', 'two');
  assert.deepStrictEqual(v.credentials(site), [{ username: 'stetson', password: 'two' }]);
  assert.deepStrictEqual(v.credentials('https://evil.example'), []);
  v.addNever('https://bank.example');
  assert.strictEqual(v.status('https://bank.example', 'me', 'x'), null);
  const list = v.list();
  assert.strictEqual(list.entries.length, 1);
  assert.ok(!('secret' in list.entries[0]) && !('password' in list.entries[0]));
  assert.strictEqual(v.reveal(list.entries[0].id), 'two');
  v.remove(list.entries[0].id);
  assert.strictEqual(v.list().entries.length, 0);
});

test('importMany counts added and updated', () => {
  const v = new Vault(fakeStore(), fakeCrypt());
  v.save('https://a.example', 'u', 'old');
  const r = v.importMany([
    { origin: 'https://a.example', username: 'u', password: 'new' },
    { origin: 'https://b.example', username: 'u', password: 'p' },
  ]);
  assert.deepStrictEqual(r, { added: 1, updated: 1 });
});

test('nothing is saved or offered without secure storage', () => {
  const v = new Vault(fakeStore(), fakeCrypt(false));
  assert.strictEqual(v.status('https://a.example', 'u', 'p'), null);
  assert.strictEqual(v.save('https://a.example', 'u', 'p'), false);
  assert.deepStrictEqual(v.credentials('https://a.example'), []);
});
