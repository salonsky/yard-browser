'use strict';

// Talks to the AI provider the person chose, with their own key. Runs only
// in the main process: keys never reach web pages or Yard's own pages.

const PROVIDERS = {
  anthropic: {
    name: 'Claude (Anthropic)',
    base: 'https://api.anthropic.com',
    keyHelp: 'https://console.anthropic.com/settings/keys',
  },
  openai: {
    name: 'ChatGPT (OpenAI)',
    base: 'https://api.openai.com',
    keyHelp: 'https://platform.openai.com/api-keys',
  },
  gemini: {
    name: 'Gemini (Google)',
    base: 'https://generativelanguage.googleapis.com',
    keyHelp: 'https://aistudio.google.com/apikey',
  },
};

class AiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function headersFor(provider, key) {
  if (provider === 'anthropic') {
    return { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' };
  }
  if (provider === 'openai') return { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  return { 'x-goog-api-key': key, 'content-type': 'application/json' };
}

// What went wrong, from an error the AI service sent: { code, message }.
function errorParts(body) {
  let j = body;
  if (typeof body === 'string') { try { j = JSON.parse(body); } catch (_) { return { code: '', message: String(body || '').slice(0, 300) }; } }
  if (!j || typeof j !== 'object') return { code: '', message: '' };
  const e = (j.response && j.response.error) || (j.error && typeof j.error === 'object' ? j.error : null) || j;
  return {
    code: String(e.code || e.type || e.status || (typeof j.error === 'string' ? j.error : '') || '').toLowerCase(),
    message: String(e.message || (typeof j.error === 'string' ? j.error : '') || j.message || ''),
  };
}

// A plain-language message for the person, and a status that says what
// kind of failure it was (5xx = the service's own trouble; worth a retry).
function classify(status, body) {
  const { code, message } = errorParts(body);
  const m = `${code} ${message}`.toLowerCase();
  if (/insufficient_quota|billing|credit|quota exceeded|exceeded your current quota|payment/.test(m)) {
    return { status: 429, text: 'Your AI account has no API credit left. API use is paid separately from a ChatGPT Plus, Claude Pro or Gemini subscription: add credit on the provider’s website (for ChatGPT: platform.openai.com → Billing), then try again.' };
  }
  if (/organi[sz]ation (must be|is not|needs to be) verified|verify (your )?organi[sz]ation/.test(m)) {
    return { status: 400, text: 'OpenAI asks you to verify your organization before this model can be used this way. Pick another model in Settings → AI (gpt-4.1-mini works without it), or verify at platform.openai.com → Settings → Organization.' };
  }
  if (/web_search|web search|tool.*not supported|not supported.*tool|hosted tool/.test(m) && /support|enabled|allowed|available/.test(m)) {
    return { status: 400, text: 'This AI model can’t search the web, so Yard Answer can’t use it. Pick another model in Settings → AI.' };
  }
  if (/invalid_api_key|incorrect api key|api key not valid|authentication|unauthori[sz]ed|permission/.test(m) || status === 401 || status === 403) {
    return { status: 401, text: 'The AI key was not accepted. Check it in Settings → AI.' };
  }
  if (/model_not_found|does not exist|not found|no such model|deprecated/.test(m) || status === 404) {
    return { status: 404, text: 'That AI model isn’t available to your account. Pick another model in Settings → AI.' };
  }
  if (/rate_limit|rate limit|too many requests|resource_exhausted/.test(m) || status === 429) {
    return { status: 429, text: 'The AI service says you’re asking too fast or hit a usage limit. Wait a minute and try again.' };
  }
  if (status >= 500 || /server_error|internal|overloaded|unavailable|timeout|try again/.test(m) || (!code && !message)) {
    return { status: 503, text: 'The AI service is having trouble right now. Try again in a minute.' };
  }
  return { status: status && status < 500 ? status : 400, text: `The AI service couldn’t answer: ${message.slice(0, 220) || code}` };
}
function explain(status, body) { return classify(status, body).text; }
function aiError(status, body) {
  const c = classify(status, body);
  const err = new AiError(c.text, c.status);
  err.detail = errorParts(body);
  return err;
}

function preferModel(provider, ids) {
  const pick = (re) => ids.find((id) => re.test(id));
  if (provider === 'anthropic') return pick(/haiku/) || pick(/sonnet/) || ids[0] || '';
  if (provider === 'openai') {
    const chat = ids.filter((id) => /^gpt-\d+(\.\d+)?(-mini)?$/.test(id))
      .sort((a, b) => parseFloat(b.slice(4)) - parseFloat(a.slice(4)));
    return chat.find((id) => id.endsWith('-mini')) || chat[0] || ids[0] || '';
  }
  const flash = ids.filter((id) => /^gemini-\d+(\.\d+)?-flash$/.test(id))
    .sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7)));
  return flash[0] || ids.find((id) => /flash/.test(id)) || ids[0] || '';
}

async function listModels(provider, key, fetchFn, base = PROVIDERS[provider].base) {
  let url = `${base}/v1/models`;
  if (provider === 'anthropic') url += '?limit=100';
  if (provider === 'gemini') url = `${base}/v1beta/models?pageSize=200`;
  const res = await fetchFn(url, { headers: headersFor(provider, key) });
  const body = await res.text();
  if (!res.ok) throw aiError(res.status, body);
  const json = JSON.parse(body);
  let ids = [];
  if (provider === 'gemini') {
    ids = (json.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => /^gemini/.test(id) && !/embedding|image|tts|audio|live/.test(id));
  } else if (provider === 'openai') {
    ids = (json.data || []).map((m) => m.id)
      .filter((id) => /^(gpt-|o\d|chatgpt)/.test(id))
      .filter((id) => !/audio|realtime|image|tts|transcribe|search|embedding|instruct|codex/.test(id));
  } else {
    ids = (json.data || []).map((m) => m.id);
  }
  ids = [...new Set(ids.filter(Boolean))];
  return { models: ids, preferred: preferModel(provider, ids) };
}

// Reads a server-sent-events stream and calls onData with each data payload.
async function readSse(body, onData) {
  const decoder = new TextDecoder();
  let buffer = '';
  const handle = (block) => {
    const data = block.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
    if (data) onData(data);
  };
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.search(/\r?\n\r?\n/)) >= 0) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
      handle(block);
    }
  }
  if (buffer.trim()) handle(buffer);
}

// messages: [{ role: 'user' | 'assistant', content: string }]
async function streamChat({
  provider, key, model, system, messages, onText, signal, fetchFn, base = PROVIDERS[provider].base, maxTokens = 2048,
}) {
  let url;
  let payload;
  if (provider === 'anthropic') {
    url = `${base}/v1/messages`;
    payload = { model, max_tokens: maxTokens, system, messages, stream: true };
  } else if (provider === 'openai') {
    url = `${base}/v1/chat/completions`;
    payload = { model, stream: true, messages: [{ role: 'system', content: system }, ...messages] };
  } else {
    url = `${base}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    payload = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    };
  }
  const res = await fetchFn(url, {
    method: 'POST', headers: headersFor(provider, key), body: JSON.stringify(payload), signal,
  });
  if (!res.ok) throw aiError(res.status, await res.text());
  let total = '';
  await readSse(res.body, (data) => {
    if (data === '[DONE]') return;
    let j;
    try { j = JSON.parse(data); } catch (_) { return; }
    let text = '';
    if (provider === 'anthropic') {
      if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') text = j.delta.text || '';
      if (j.type === 'error') throw aiError(0, j);
    } else if (provider === 'openai') {
      const c = j.choices && j.choices[0];
      text = (c && c.delta && c.delta.content) || '';
    } else {
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
    }
    if (text) { total += text; onText(text); }
  });
  return total;
}

// ------------------------------------------------------------ Yard Answer
// A short answer with sources, using the provider's own web search on the
// person's own key. onEvent receives, as they really happen:
//   { type: 'step', stage: 'searching', query? }   a web search started
//   { type: 'sources', list: [{ url, title }] }     pages found
//   { type: 'reset' }                               drop text written before a search
//   { type: 'text', text }                          answer text
//   { type: 'cite', url, title }                    a source for the text just written
async function streamSearchAnswer({
  provider, key, model, system, question, location, onEvent, signal, fetchFn,
  base = PROVIDERS[provider].base, maxTokens = 900,
}) {
  let url;
  let payload;
  if (provider === 'anthropic') {
    url = `${base}/v1/messages`;
    const tool = { type: 'web_search_20250305', name: 'web_search', max_uses: 3 };
    if (location) tool.user_location = { type: 'approximate', ...location };
    payload = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: question }], tools: [tool], stream: true };
  } else if (provider === 'openai') {
    url = `${base}/v1/responses`;
    const tool = { type: 'web_search' };
    if (location) tool.user_location = { type: 'approximate', ...location };
    payload = {
      model, instructions: system, input: question, tools: [tool], stream: true,
      include: ['web_search_call.action.sources'], max_output_tokens: maxTokens * 4,
    };
  } else {
    url = `${base}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    payload = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: question }] }],
      tools: [{ google_search: {} }],
    };
    onEvent({ type: 'step', stage: 'searching' });
  }
  const res = await fetchFn(url, {
    method: 'POST', headers: headersFor(provider, key), body: JSON.stringify(payload), signal,
  });
  if (!res.ok) throw aiError(res.status, await res.text());

  const blocks = new Map(); // anthropic: index -> { type, json, cites: [] }
  let sawText = false;
  let geminiSources = null;
  await readSse(res.body, (data) => {
    if (data === '[DONE]') return;
    let j;
    try { j = JSON.parse(data); } catch (_) { return; }
    if (provider === 'anthropic') {
      if (j.type === 'error') throw aiError(0, j);
      if (j.type === 'content_block_start') {
        const b = j.content_block || {};
        blocks.set(j.index, { type: b.type, json: '', cites: [] });
        if (b.type === 'server_tool_use') {
          if (sawText) onEvent({ type: 'reset' });
          sawText = false;
          onEvent({ type: 'step', stage: 'searching' });
        } else if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
          onEvent({ type: 'sources', list: b.content.filter((r) => r && r.url).map((r) => ({ url: r.url, title: r.title || r.url })) });
        }
      } else if (j.type === 'content_block_delta') {
        const blk = blocks.get(j.index);
        const d = j.delta || {};
        if (d.type === 'text_delta' && d.text) { sawText = true; onEvent({ type: 'text', text: d.text }); }
        else if (d.type === 'input_json_delta' && blk) blk.json += d.partial_json || '';
        else if (d.type === 'citations_delta' && blk && d.citation && d.citation.url) blk.cites.push(d.citation);
      } else if (j.type === 'content_block_stop') {
        const blk = blocks.get(j.index);
        if (blk && blk.type === 'server_tool_use') {
          let q = '';
          try { q = JSON.parse(blk.json || '{}').query || ''; } catch (_) { /* partial */ }
          if (q) onEvent({ type: 'step', stage: 'searching', query: q });
        } else if (blk && blk.type === 'text') {
          const seen = new Set();
          for (const c of blk.cites) {
            if (seen.has(c.url)) continue;
            seen.add(c.url);
            onEvent({ type: 'cite', url: c.url, title: c.title || c.url });
          }
        }
      }
    } else if (provider === 'openai') {
      if (j.type === 'error' || j.type === 'response.failed') {
        throw aiError(0, j);
      }
      if (j.type === 'response.web_search_call.in_progress' || j.type === 'response.web_search_call.searching') {
        onEvent({ type: 'step', stage: 'searching' });
      } else if (j.type === 'response.output_item.done' && j.item && j.item.type === 'web_search_call') {
        const action = j.item.action || {};
        const q = action.query || (Array.isArray(action.queries) && action.queries[0]) || '';
        if (q) onEvent({ type: 'step', stage: 'searching', query: q });
        if (Array.isArray(action.sources) && action.sources.length) {
          onEvent({ type: 'sources', list: action.sources.filter((x) => x && x.url).map((x) => ({ url: x.url, title: x.title || x.url })) });
        }
      } else if (j.type === 'response.output_text.delta' && j.delta) {
        onEvent({ type: 'text', text: j.delta });
      } else if (j.type === 'response.output_text.annotation.added' && j.annotation && j.annotation.type === 'url_citation') {
        onEvent({ type: 'cite', url: j.annotation.url, title: j.annotation.title || j.annotation.url });
      }
    } else {
      const cand = j.candidates && j.candidates[0];
      const parts = (cand && cand.content && cand.content.parts) || [];
      const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
      if (text) onEvent({ type: 'text', text });
      const gm = cand && cand.groundingMetadata;
      if (gm) {
        if (Array.isArray(gm.webSearchQueries) && gm.webSearchQueries[0] && !geminiSources) {
          onEvent({ type: 'step', stage: 'searching', query: gm.webSearchQueries[0] });
        }
        if (Array.isArray(gm.groundingChunks)) {
          geminiSources = gm.groundingChunks.filter((c) => c.web && c.web.uri).map((c) => ({ url: c.web.uri, title: c.web.title || c.web.uri }));
        }
      }
    }
  });
  if (geminiSources && geminiSources.length) {
    onEvent({ type: 'sources', list: geminiSources });
    for (const s of geminiSources.slice(0, 5)) onEvent({ type: 'cite', url: s.url, title: s.title });
  }
}

function answerPrompt(aboutBusiness, country) {
  return [
    systemPrompt(aboutBusiness, country),
    'You are answering a search typed into Yard\'s search box. Search the web when the answer could be current or local.',
    'Answer directly. Do not say that you will search or what you searched. Start with the answer itself.',
    'Keep it short: 2 to 4 sentences, then at most 4 short bullet points if they truly help. Use plain text with "- " for bullets and **bold** sparingly. No headings, no tables.',
    'If the sources disagree or are unclear, say so in one sentence.',
    'Finally, on a new last line, write "RELATED:" followed by 2 or 3 short questions the person might ask next, separated by " | ". Nothing after that line.',
  ].join('\n');
}

function systemPrompt(aboutBusiness, country) {
  const place = country && country.name ? country : { name: 'Trinidad and Tobago', currency: 'TTD' };
  const lines = [
    'You are the assistant built into Yard Browser, a web browser for Caribbean small businesses.',
    'Be clear, friendly and brief. Use plain words. Use short paragraphs or lists when they help.',
    `When money, dates or places matter, assume ${place.name} unless told otherwise${place.currency ? ` (${place.currency} for prices)` : ''}.`,
    'If you are not sure something is current or correct, say so instead of guessing.',
    'When asked for social media posts or customer replies, write them ready to paste.',
  ];
  const about = String(aboutBusiness || '').trim().slice(0, 1500);
  if (about) lines.push(`About the person's business, in their own words: ${about}`);
  return lines.join('\n');
}

module.exports = {
  PROVIDERS, AiError, classify, listModels, streamChat, streamSearchAnswer, answerPrompt, systemPrompt, preferModel, readSse,
};
