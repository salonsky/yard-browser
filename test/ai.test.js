'use strict';

const test = require('node:test');
const assert = require('node:assert');
const ai = require('../src/ai');

function sseResponse(events, chunkSize = 7) {
  const text = events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
  const bytes = new TextEncoder().encode(text);
  const stream = new ReadableStream({
    start(c) { for (let i = 0; i < bytes.length; i += chunkSize) c.enqueue(bytes.slice(i, i + chunkSize)); c.close(); },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

test('streams Claude, OpenAI and Gemini answers from small chunks', async () => {
  const cases = {
    anthropic: [{ type: 'message_start' }, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello ' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Arima' } }, { type: 'message_stop' }],
    openai: [{ choices: [{ delta: { role: 'assistant' } }] }, { choices: [{ delta: { content: 'Hello ' } }] },
      { choices: [{ delta: { content: 'Arima' } }] }, '[DONE]'],
    gemini: [{ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: 'Hello ' }] } }] },
      { candidates: [{ content: { parts: [{ text: 'Arima' }] } }] }],
  };
  for (const [provider, events] of Object.entries(cases)) {
    let seen;
    const fetchFn = async (url, opts) => { seen = { url, opts }; return sseResponse(events); };
    let out = '';
    const total = await ai.streamChat({
      provider, key: 'k', model: 'm-1', system: 'sys', messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }, { role: 'user', content: 'again' }], onText: (t) => { out += t; }, fetchFn,
    });
    assert.strictEqual(out, 'Hello Arima', provider);
    assert.strictEqual(total, 'Hello Arima');
    const body = JSON.parse(seen.opts.body);
    if (provider === 'anthropic') {
      assert.match(seen.url, /\/v1\/messages$/);
      assert.strictEqual(seen.opts.headers['x-api-key'], 'k');
      assert.strictEqual(body.system, 'sys');
    } else if (provider === 'openai') {
      assert.match(seen.url, /\/v1\/chat\/completions$/);
      assert.strictEqual(body.messages[0].role, 'system');
    } else {
      assert.match(seen.url, /models\/m-1:streamGenerateContent\?alt=sse$/);
      assert.deepStrictEqual(body.contents.map((c) => c.role), ['user', 'model', 'user']);
      assert.strictEqual(seen.opts.headers['x-goog-api-key'], 'k');
    }
  }
});

test('lists models and picks a sensible default', async () => {
  const reply = (json) => async () => new Response(JSON.stringify(json), { status: 200 });
  let r = await ai.listModels('anthropic', 'k', reply({ data: [{ id: 'claude-opus-9' }, { id: 'claude-haiku-9' }] }));
  assert.strictEqual(r.preferred, 'claude-haiku-9');
  r = await ai.listModels('openai', 'k', reply({ data: [{ id: 'gpt-6' }, { id: 'gpt-6-mini' }, { id: 'gpt-5.5-mini' }, { id: 'gpt-6-audio' }, { id: 'text-embedding-3' }] }));
  assert.deepStrictEqual(r.models, ['gpt-6', 'gpt-6-mini', 'gpt-5.5-mini']);
  assert.strictEqual(r.preferred, 'gpt-6-mini');
  r = await ai.listModels('gemini', 'k', reply({ models: [
    { name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-pro', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-embedding-5', supportedGenerationMethods: ['embedContent'] }] }));
  assert.strictEqual(r.preferred, 'gemini-3.8-flash');
});

test('turns errors into plain words', async () => {
  const fetchFn = async () => new Response('{"error":{"message":"invalid x-api-key"}}', { status: 401 });
  await assert.rejects(ai.listModels('anthropic', 'bad', fetchFn), /key was not accepted/);
  const f429 = async () => new Response('{}', { status: 429 });
  await assert.rejects(ai.streamChat({ provider: 'openai', key: 'k', model: 'm', system: '', messages: [], onText() {}, fetchFn: f429 }), /limit/);
});

test('system prompt carries the business note', () => {
  assert.match(ai.systemPrompt('Haircuts by Stetson, Arima'), /Haircuts by Stetson, Arima/);
  assert.doesNotMatch(ai.systemPrompt(''), /About the person/);
});
