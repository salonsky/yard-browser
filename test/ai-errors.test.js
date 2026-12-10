'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { classify } = require('../src/ai');

test('AI errors say what really went wrong', () => {
  assert.match(classify(0, { type: 'error', code: 'insufficient_quota', message: 'You exceeded your current quota' }).text, /no API credit/);
  assert.strictEqual(classify(0, { type: 'response.failed', response: { error: { code: 'server_error', message: 'x' } } }).status, 503);
  assert.match(classify(400, JSON.stringify({ error: { message: 'Your organization must be verified to stream this model.' } })).text, /verify your organization/);
  assert.match(classify(0, { type: 'error', message: "Hosted tool 'web_search' is not supported with this model." }).text, /can’t search the web/);
  assert.strictEqual(classify(429, JSON.stringify({ error: { code: 'rate_limit_exceeded', message: 'slow down' } })).status, 429);
  assert.match(classify(400, JSON.stringify({ error: { message: 'Unknown parameter: include' } })).text, /couldn’t answer: Unknown parameter/);
});
