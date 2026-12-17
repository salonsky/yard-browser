'use strict';
// Sets the layer's cursor for the job it is doing (see shield.js).
document.body.className = new URLSearchParams(location.search).get('mode') || 'cols';
