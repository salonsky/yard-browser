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

// A plain-language message for the person, from an HTTP failure.
function explain(status, body) {
  let detail = '';
  try {
    const j = JSON.parse(body);
    detail = (j.error && (j.error.message || j.error.type)) || j.message || '';
  } catch (_) { detail = ''; }
  if (status === 401 || status === 403) return 'The AI key was not accepted. Check it in Settings → AI.';
  if (status === 429) return 'The AI service says you have hit a limit or run out of credit. Wait a little or check your account.';
  if (status === 404) return 'That AI model was not found. Pick another model in Settings → AI.';
  if (status >= 500) return 'The AI service is having trouble right now. Try again in a minute.';
  return `The AI service refused the request${detail ? `: ${String(detail).slice(0, 200)}` : '.'}`;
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
  if (!res.ok) throw new AiError(explain(res.status, body), res.status);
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
  if (!res.ok) throw new AiError(explain(res.status, await res.text()), res.status);
  let total = '';
  await readSse(res.body, (data) => {
    if (data === '[DONE]') return;
    let j;
    try { j = JSON.parse(data); } catch (_) { return; }
    let text = '';
    if (provider === 'anthropic') {
      if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') text = j.delta.text || '';
      if (j.type === 'error') throw new AiError(explain(500, JSON.stringify(j)), 500);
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

function systemPrompt(aboutBusiness) {
  const lines = [
    'You are the assistant built into Yard Browser, a web browser for Caribbean small businesses.',
    'Be clear, friendly and brief. Use plain words. Use short paragraphs or lists when they help.',
    'When money, dates or places matter, assume Trinidad and Tobago unless told otherwise (TTD for prices).',
    'If you are not sure something is current or correct, say so instead of guessing.',
    'When asked for social media posts or customer replies, write them ready to paste.',
  ];
  const about = String(aboutBusiness || '').trim().slice(0, 1500);
  if (about) lines.push(`About the person's business, in their own words: ${about}`);
  return lines.join('\n');
}

module.exports = { PROVIDERS, AiError, listModels, streamChat, systemPrompt, preferModel, readSse };
