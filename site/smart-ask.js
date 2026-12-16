'use strict';
// Made by tools/make-site-ask.js from src/router.js. Do not edit by hand.
// Smart Ask: picks Claude, ChatGPT or Perplexity for a question and opens it
// there with the question filled in. Everything runs in this page; nothing is
// sent anywhere until the AI site opens, using the visitor's own account.
(() => {
  const D = {"maxChars":400,"maxLines":3,"rules":[{"engine":"claude","job":"build","reason":"code and building","re":"```|\\b(code|coding|bug|debug|debugging|error message|stack ?trace|function|script|regex|sql|python|javascript|typescript|html|css|json|github|excel formula|build (me )?an? (app|website|site|tool|script|plugin))\\b"},{"engine":"claude","job":"careful","reason":"careful work with documents and numbers","re":"\\b(loan|contract|agreement|invoice|budget|tax|taxes|interest rate|calculate|business plan|proposal|legal|policy|terms and conditions)\\b"},{"engine":"perplexity","job":"live","reason":"latest facts, with sources","re":"\\b(today|tonight|right now|latest|news|score|scores|weather|forecast|exchange rate|price of|prices|stock|who won|open now|near me|this week|this weekend|breaking)\\b"},{"engine":"chatgpt","job":"write","reason":"everyday writing","re":"\\b(rewrite|rephrase|proofread|translate|summari[sz]e|email|caption|reply to|draft|letter|message to|post for)\\b"}],"long":{"engine":"claude","job":"long","reason":"a long request"},"fallback":{"engine":"chatgpt","job":"quick","reason":"quick question"},"sites":{"claude":{"name":"Claude","url":"https://claude.ai/new"},"chatgpt":{"name":"ChatGPT","url":"https://chatgpt.com/"},"perplexity":{"name":"Perplexity","url":"https://www.perplexity.ai/search"}}};
  const route = (t) => {
    const long = t.length > D.maxChars || t.split(/\r?\n/).filter((l) => l.trim()).length > D.maxLines;
    if (long) return D.long;
    return D.rules.find((r) => new RegExp(r.re, 'i').test(t)) || D.fallback;
  };
  const form = document.getElementById('ask-form');
  if (!form) return;
  const box = document.getElementById('ask-text');
  const pick = document.getElementById('ask-pick');
  const show = () => {
    const t = box.value.trim();
    if (!t) { pick.textContent = 'Type a question to see where Yard sends it.'; return; }
    const r = route(t);
    pick.textContent = `Yard picks ${D.sites[r.engine].name}: ${r.reason}.`;
  };
  box.addEventListener('input', show);
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = box.value.trim();
    if (!t) { box.focus(); return; }
    const s = D.sites[route(t).engine];
    window.open(`${s.url}?q=${encodeURIComponent(t)}`, '_blank', 'noopener');
  });
  for (const b of document.querySelectorAll('[data-ask]')) {
    b.addEventListener('click', () => { box.value = b.dataset.ask; show(); box.focus(); });
  }
  show();
})();
