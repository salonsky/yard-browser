'use strict';

// Turns whatever the user types in the address bar into a URL to load.
// Only http and https pages are ever opened from typed text. Anything else
// (file:, javascript:, data: ...) is treated as a search so a typed or pasted
// string can never reach local files or run script.

const SEARCH_ENGINES = {
  // suggest: the engine's OpenSearch suggestion address (same as Chromium's).
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search', suggest: 'https://search.brave.com/api/suggest?q=' },
  google: { name: 'Google', url: 'https://www.google.com/search', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&q=' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/', suggest: 'https://ac.duckduckgo.com/ac/?type=list&q=' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search', suggest: 'https://www.bing.com/osjson.aspx?query=' },
  // AI answer engines: the question goes to the person's own account there.
  // Suggestions while typing come from DuckDuckGo, which keeps no profile.
  perplexity: { name: 'Perplexity', url: 'https://www.perplexity.ai/search', suggest: 'https://ac.duckduckgo.com/ac/?type=list&q=', ai: true },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/', suggest: 'https://ac.duckduckgo.com/ac/?type=list&q=', ai: true },
  claude: { name: 'Claude', url: 'https://claude.ai/new', suggest: 'https://ac.duckduckgo.com/ac/?type=list&q=', ai: true },
};

const DEFAULT_ENGINE = 'brave';

// Places and words that make a search about Trinidad and Tobago.
const TT_WORDS = /\b(trinidad|tobago|t&t|trini|port of spain|pos|arima|chaguanas|san fernando|scarborough|couva|sangre grande|point fortin|diego martin|tunapuna|curepe|st\.? augustine|maraval|westmoorings|princes town|penal|siparia|marabella|claxton bay|carenage|laventille|morvant|barataria|el socorro|piarco|valencia|mayaro|toco|cedros|crown point|plymouth)\b/i;
const NEAR = /\b(near me|nearby|close to me|open now|deliver(y|s)? to)\b/i;

function isLocal(text) {
  return NEAR.test(text) || TT_WORDS.test(text);
}

// local: favour Trinidad and Tobago results. Google and Bing take a country;
// for Brave and DuckDuckGo the country is added to the words searched.
function searchUrl(text, engine, local = false) {
  const id = SEARCH_ENGINES[engine] ? engine : DEFAULT_ENGINE;
  const e = SEARCH_ENGINES[id];
  let q = String(text);
  let extra = '';
  if (local && !e.ai) {
    if (id === 'google') extra = '&gl=tt';
    else if (id === 'bing') extra = '&cc=TT';
    else if (!/\b(trinidad|tobago|t&t)\b/i.test(q)) q = `${q} Trinidad and Tobago`;
  }
  return `${e.url}?q=${encodeURIComponent(q)}${extra}`;
}

function resolveInput(raw, engine) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return null;

  if (/^https?:\/\//i.test(text)) return text;

  if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#].*)?$/i.test(text)) {
    return 'http://' + text;
  }

  // "example.com", "example.com/page?x=1", "shop.example.co.tt:8080"
  if (!/\s/.test(text) && /^[^\s/:?#]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(text)) {
    return 'https://' + text;
  }

  return searchUrl(text, engine);
}

// Whether typed text will be opened as an address rather than searched.
function looksLikeAddress(raw) {
  const text = String(raw || '').trim();
  return !!text && !/^\S+\s/.test(text) && resolveInput(text, 'brave').indexOf('https://search.brave.com/search') !== 0;
}

module.exports = {
  isLocal, looksLikeAddress, resolveInput, searchUrl, SEARCH_ENGINES, DEFAULT_ENGINE };
