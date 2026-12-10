'use strict';

// Applies the light or dark theme to one of Yard's own pages.
function applyTheme(payload) {
  if (!payload) return;
  document.documentElement.dataset.theme = payload.dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('calm', !!payload.calm);
}

window.yard.getSettings().then(applyTheme);
window.yard.onSettings(applyTheme);
