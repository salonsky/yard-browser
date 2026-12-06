'use strict';

// Turns whatever the user types in the address bar into a URL to load.
// Only http and https pages are ever opened from typed text. Anything else
// (file:, javascript:, data: ...) is treated as a search so a typed or pasted
// string can never reach local files or run script.

const SEARCH_ENGINES = {
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search' },
  google: { name: 'Google', url: 'https://www.google.com/search' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search' },
};

const DEFAULT_ENGINE = 'brave';

function searchUrl(text, engine) {
  const e = SEARCH_ENGINES[engine] || SEARCH_ENGINES[DEFAULT_ENGINE];
  return `${e.url}?q=${encodeURIComponent(text)}`;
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

module.exports = { resolveInput, searchUrl, SEARCH_ENGINES, DEFAULT_ENGINE };
