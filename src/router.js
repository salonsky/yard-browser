'use strict';

// Smart Ask: looks at a question and picks the site that suits the job.
// Everything runs on the device. Nothing is sent anywhere until the person
// opens the answer, and the site then uses the person's own account.
//
// The rules are plain text so tools/android-data.js can copy them to the
// Android app, which reads the same list. Edit them here only.

const MAX_QUICK_CHARS = 400;
const MAX_QUICK_LINES = 3;

// First match wins. engine is a key of SEARCH_ENGINES in address.js.
const RULES = [
  { engine: 'claude', job: 'build', reason: 'code and building',
    re: '```|\\b(code|coding|bug|debug|debugging|error message|stack ?trace|function|script|regex|sql|python|javascript|typescript|html|css|json|github|excel formula|build (me )?an? (app|website|site|tool|script|plugin))\\b' },
  { engine: 'claude', job: 'careful', reason: 'careful work with documents and numbers',
    re: '\\b(loan|contract|agreement|invoice|budget|tax|taxes|interest rate|calculate|business plan|proposal|legal|policy|terms and conditions)\\b' },
  { engine: 'perplexity', job: 'live', reason: 'latest facts, with sources',
    re: '\\b(today|tonight|right now|latest|news|score|scores|weather|forecast|exchange rate|price of|prices|stock|who won|open now|near me|this week|this weekend|breaking)\\b' },
  { engine: 'chatgpt', job: 'write', reason: 'everyday writing',
    re: '\\b(rewrite|rephrase|proofread|translate|summari[sz]e|email|caption|reply to|draft|letter|message to|post for)\\b' },
];

const DEFAULT_RULE = { engine: 'chatgpt', job: 'quick', reason: 'quick question' };
const LONG_RULE = { engine: 'claude', job: 'long', reason: 'a long request' };

function isLong(text) {
  return text.length > MAX_QUICK_CHARS || text.split(/\r?\n/).filter((l) => l.trim()).length > MAX_QUICK_LINES;
}

// route('fix this python error') -> { engine: 'claude', job: 'build', reason: 'code and building' }
function route(text) {
  const t = String(text == null ? '' : text);
  if (isLong(t)) return { ...LONG_RULE };
  for (const r of RULES) {
    if (new RegExp(r.re, 'i').test(t)) return { engine: r.engine, job: r.job, reason: r.reason };
  }
  return { ...DEFAULT_RULE };
}

module.exports = { route, RULES, DEFAULT_RULE, LONG_RULE, MAX_QUICK_CHARS, MAX_QUICK_LINES };
