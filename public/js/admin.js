'use strict';
// Reads a chosen backup file into the text box; without this, pasting still works.
(() => {
  const wrap = document.querySelector('[data-import-file]');
  if (!wrap) return;
  wrap.hidden = false;
  wrap.querySelector('input').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (file) document.getElementById('import-data').value = await file.text();
  });
})();
