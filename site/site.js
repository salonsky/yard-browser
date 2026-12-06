'use strict';
// Show the current version number next to the download button.
fetch('https://api.github.com/repos/salonsky/yard-browser/releases/latest')
  .then((r) => (r.ok ? r.json() : null))
  .then((rel) => {
    if (rel && /^v\d+\.\d+\.\d+$/.test(rel.tag_name)) {
      document.getElementById('version').textContent = `version ${rel.tag_name.slice(1)}`;
    }
  })
  .catch(() => {});
