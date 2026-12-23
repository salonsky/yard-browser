'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { SitePermissions, kindsFor, kindForCheck, describe } = require('../src/permissions');

test('maps Chromium requests to kinds', () => {
  assert.deepStrictEqual(kindsFor('media', { mediaTypes: ['video', 'audio'] }), ['camera', 'microphone']);
  assert.deepStrictEqual(kindsFor('media', { mediaTypes: ['audio'] }), ['microphone']);
  assert.strictEqual(kindsFor('media', { mediaTypes: [] }), null);
  assert.deepStrictEqual(kindsFor('geolocation'), ['location']);
  assert.deepStrictEqual(kindsFor('notifications'), ['notifications']);
  assert.strictEqual(kindsFor('usb'), null);
  assert.deepStrictEqual(kindsFor('clipboard-read'), ['clipboard']);
  assert.strictEqual(kindForCheck('media', { mediaType: 'video' }), 'camera');
  assert.strictEqual(kindForCheck('openExternal'), null);
  assert.strictEqual(describe(['camera', 'microphone']), 'camera and microphone');
});

test('remembers per site and asks when unsure', () => {
  const store = { data: {}, save() {} };
  const p = new SitePermissions(store);
  const meet = 'https://meet.google.com';
  assert.strictEqual(p.decide(meet, ['camera', 'microphone']), 'ask');
  p.set(meet, ['camera'], 'allow');
  assert.strictEqual(p.decide(meet, ['camera']), 'allow');
  assert.strictEqual(p.decide(meet, ['camera', 'microphone']), 'ask');
  p.set(meet, ['microphone'], 'block');
  assert.strictEqual(p.decide(meet, ['camera', 'microphone']), 'block');
  assert.strictEqual(p.decide('https://other.example', ['camera']), 'ask');
  p.set(meet, ['usb'], 'allow');
  assert.deepStrictEqual(p.list(), [{ origin: meet, perms: [{ kind: 'camera', value: 'allow' }, { kind: 'microphone', value: 'block' }] }]);
  p.reset(meet);
  assert.deepStrictEqual(p.list(), []);
});
