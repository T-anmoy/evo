'use strict';
const count = document.getElementById('months-count');
const start = document.getElementById('start-month');
function updatePreview() {
  const first = Number(start.selectedOptions[0].dataset.index);
  document.querySelectorAll('[data-month-index]').forEach(item => {
    const index = Number(item.dataset.monthIndex);
    item.hidden = index < first || index >= first + Number(count.value);
  });
}
if (count && start) {
  count.addEventListener('change', updatePreview);
  start.addEventListener('change', updatePreview);
  updatePreview();
}
