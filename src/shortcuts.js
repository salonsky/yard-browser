'use strict';

// Yard Shortcuts: instructions you save once ("reply to a customer in my
// style"), with examples of your own writing, and use again in one step.
// Yard puts the instruction, the examples and the text you give it together
// and opens the AI you chose (Claude, ChatGPT or Perplexity) with it, signed
// in with your own account there. Nothing is sent anywhere until you use one.
//
// Kept plain so the Android app can read the same list later.

const AIS = ['auto', 'claude', 'chatgpt', 'perplexity'];
const LIMITS = { name: 60, instruction: 2000, examples: 4000, sites: 20, input: 4000, count: 100 };

// Ready-made shortcuts for small businesses, to add with one click.
const STARTERS = [
  {
    name: 'Reply to a customer',
    instruction: 'Write a short, friendly reply to this customer message for my business. Sound like me (see my examples), keep it warm and professional, and end with a clear next step. Give only the reply.',
    sites: ['web.whatsapp.com', 'instagram.com', 'facebook.com', 'messenger.com'],
    ai: 'chatgpt',
  },
  {
    name: 'Social media post',
    instruction: 'Write a social media post for my business about the text below. Keep it short and lively, add a call to book, and suggest 3 to 5 hashtags. Sound like me (see my examples).',
    sites: ['instagram.com', 'facebook.com', 'tiktok.com'],
    ai: 'chatgpt',
  },
  {
    name: 'Quote or invoice wording',
    instruction: 'Turn the details below into a clear, polite quote for a customer: list each item with its price, the total, what is included, and how to pay or book. Use TT$ unless another currency is given.',
    sites: [],
    ai: 'claude',
  },
  {
    name: 'Explain in plain words',
    instruction: 'Explain the text below in plain, simple words, as if to a busy business owner. Then list anything I need to do or watch out for.',
    sites: [],
    ai: 'claude',
  },
  {
    name: 'Polite follow-up',
    instruction: 'Write a short, polite follow-up message about the text below, for someone who has not answered yet. Friendly, not pushy, and in my style.',
    sites: ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'web.whatsapp.com'],
    ai: 'chatgpt',
  },
];

const clip = (s, n) => String(s == null ? '' : s).replace(/\r\n/g, '\n').slice(0, n);
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (_) { return ''; } };

// "https://www.instagram.com/x" or "instagram.com" -> "instagram.com"
function cleanSite(s) {
  const t = String(s || '').trim().toLowerCase();
  if (!t) return '';
  const h = /^[a-z]+:\/\//.test(t) ? hostOf(t) : t.replace(/^www\./, '').split(/[/?#:]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? h : '';
}

// A shortcut as it may be saved: everything checked and trimmed. Returns null if it has no name or no instruction.
function normalize(input, id) {
  const s = input && typeof input === 'object' ? input : {};
  const name = clip(s.name, LIMITS.name).replace(/\s+/g, ' ').trim();
  const instruction = clip(s.instruction, LIMITS.instruction).trim();
  if (!name || !instruction) return null;
  const sites = (Array.isArray(s.sites) ? s.sites : String(s.sites || '').split(/[\s,]+/))
    .map(cleanSite).filter(Boolean);
  return {
    id: String(id || s.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || newId(),
    name,
    instruction,
    examples: clip(s.examples, LIMITS.examples).trim(),
    sites: [...new Set(sites)].slice(0, LIMITS.sites),
    ai: AIS.includes(s.ai) ? s.ai : 'auto',
  };
}

function newId() {
  return `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// Whether a shortcut is meant for the site at this address.
function forSite(sc, url) {
  const h = hostOf(url);
  return !!h && sc.sites.some((s) => h === s || h.endsWith(`.${s}`));
}

// The words someone types in Yard Search, matched to shortcuts:
// "reply to a customer thanks for coming" uses "Reply to a customer" with
// "thanks for coming"; "/reply" or "reply" lists those that start that way.
// Returns [{ sc, input }] best first; shortcuts for the open site come first.
function match(text, list, url) {
  const raw = String(text || '').trim();
  const slash = raw.startsWith('/');
  const t = raw.replace(/^\//, '').trim();
  const low = t.toLowerCase();
  if (!low) return slash ? list.map((sc) => ({ sc, input: '' })).sort((a, b) => forSite(b.sc, url) - forSite(a.sc, url)) : [];
  const out = [];
  for (const sc of list) {
    const n = sc.name.toLowerCase();
    if (low === n || low.startsWith(`${n} `) || low.startsWith(`${n}:`)) out.push({ sc, input: t.slice(n.length).replace(/^[:\s]+/, ''), exact: true });
    else if (low.length >= 2 && (n.startsWith(low) || (slash && n.includes(low)))) out.push({ sc, input: '' });
  }
  return out.sort((a, b) => (b.exact ? 1 : 0) - (a.exact ? 1 : 0) || forSite(b.sc, url) - forSite(a.sc, url)).map(({ sc, input }) => ({ sc, input }));
}

// What goes to the AI.
function buildPrompt(sc, input) {
  const parts = [sc.instruction.trim()];
  if (sc.examples) parts.push(`Examples of how I write (match this style):\n${sc.examples.trim()}`);
  const text = clip(input, LIMITS.input).trim();
  if (text) parts.push(`The text:\n${text}`);
  return parts.join('\n\n');
}

// What to ask an AI when someone wants help writing a shortcut ("make one with AI").
function helpPrompt(idea) {
  const want = clip(idea, 500).trim();
  return [
    'Help me make a "Yard Shortcut": a saved instruction that my browser sends to an AI with some text I give it.',
    want ? `What I want it to do: ${want}` : 'Ask me what I want it to do.',
    'Ask me up to 3 short questions if you need to. Then give me:',
    '1. A short name (under 6 words).',
    '2. The instruction, written to the AI, in a few clear sentences.',
    '3. Which websites I would use it on, if any.',
    'Keep everything plain and short so I can paste it into Yard.',
  ].join('\n');
}

module.exports = { AIS, LIMITS, STARTERS, normalize, cleanSite, forSite, match, buildPrompt, helpPrompt, newId };
