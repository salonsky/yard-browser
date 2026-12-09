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

test('Yard Answer: real steps, sources, text and citations from each provider', async () => {
  const cases = {
    anthropic: [
      { type: 'message_start' },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: "I'll search." } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'server_tool_use', id: 's1', name: 'web_search' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"query":"best cl' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'ippers"}' } },
      { type: 'content_block_stop', index: 1 },
      { type: 'content_block_start', index: 2, content_block: { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.tt/x', title: 'A' }, { type: 'web_search_result', url: 'https://b.tt/', title: 'B' }] } },
      { type: 'content_block_stop', index: 2 },
      { type: 'content_block_start', index: 3, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 3, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url: 'https://a.tt/x', title: 'A' } } },
      { type: 'content_block_delta', index: 3, delta: { type: 'text_delta', text: 'Wahl is popular.' } },
      { type: 'content_block_stop', index: 3 },
      { type: 'message_stop' },
    ],
    openai: [
      { type: 'response.created' },
      { type: 'response.web_search_call.in_progress' },
      { type: 'response.output_item.done', item: { type: 'web_search_call', action: { type: 'search', query: 'best clippers', sources: [{ url: 'https://a.tt/x', title: 'A' }] } } },
      { type: 'response.output_text.delta', delta: 'Wahl is popular.' },
      { type: 'response.output_text.annotation.added', annotation: { type: 'url_citation', url: 'https://a.tt/x', title: 'A' } },
      { type: 'response.completed' },
    ],
    gemini: [
      { candidates: [{ content: { parts: [{ text: 'Wahl is popular.' }] } }] },
      { candidates: [{ content: { parts: [] }, groundingMetadata: { webSearchQueries: ['best clippers'], groundingChunks: [{ web: { uri: 'https://a.tt/x', title: 'A' } }] } }] },
    ],
  };
  for (const [provider, events] of Object.entries(cases)) {
    let sent;
    const fetchFn = async (url, opts) => { sent = { url, body: JSON.parse(opts.body) }; return sseResponse(events, 11); };
    const got = [];
    await ai.streamSearchAnswer({
      provider, key: 'k', model: 'm', system: 'sys', question: 'best clippers',
      location: { country: 'TT', city: 'Arima' }, onEvent: (e) => got.push(e), fetchFn,
    });
    const text = got.filter((e) => e.type === 'text').map((e) => e.text).join('');
    const lastReset = got.map((e) => e.type).lastIndexOf('reset');
    const after = got.slice(lastReset + 1).filter((e) => e.type === 'text').map((e) => e.text).join('');
    assert.strictEqual(after, 'Wahl is popular.', provider);
    assert.ok(text.endsWith('Wahl is popular.'));
    assert.ok(got.some((e) => e.type === 'step' && e.query === 'best clippers'), `${provider} query step`);
    assert.ok(got.some((e) => e.type === 'sources' && e.list[0].url === 'https://a.tt/x'), `${provider} sources`);
    assert.ok(got.some((e) => e.type === 'cite' && e.url === 'https://a.tt/x'), `${provider} cite`);
    if (provider === 'anthropic') {
      assert.strictEqual(sent.body.tools[0].type, 'web_search_20250305');
      assert.deepStrictEqual(sent.body.tools[0].user_location, { type: 'approximate', country: 'TT', city: 'Arima' });
    }
    if (provider === 'openai') { assert.match(sent.url, /\/v1\/responses$/); assert.strictEqual(sent.body.tools[0].type, 'web_search'); }
    if (provider === 'gemini') assert.deepStrictEqual(sent.body.tools, [{ google_search: {} }]);
  }
});
