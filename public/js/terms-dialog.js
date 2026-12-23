'use strict';
document.querySelectorAll('[data-terms-dialog]').forEach(link => {
  const dialog = document.getElementById(link.dataset.termsDialog);
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const mealsForm = link.dataset.saveMeals ? document.getElementById(link.dataset.saveMeals) : null;
  let dirty = false;
  mealsForm?.addEventListener('change', () => { dirty = true; });
  let previousOverflow;
  link.addEventListener('click', event => {
    event.preventDefault();
    if (mealsForm && dirty) {
      const proceed = document.createElement('input');
      proceed.type = 'hidden'; proceed.name = 'proceed'; proceed.value = 'modal';
      mealsForm.appendChild(proceed);
      mealsForm.requestSubmit();
      return;
    }
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    dialog.querySelector('[autofocus]').focus();
  });
  dialog.querySelectorAll('[data-dialog-close]').forEach(button => {
    button.addEventListener('click', () => dialog.close());
  });
  if (mealsForm && new URLSearchParams(location.search).get('terms') === '1') link.click();
  dialog.addEventListener('close', () => {
    document.documentElement.style.overflow = previousOverflow || '';
    link.focus();
  });
});

// Sign-up consent: the box opens the Terms first, and ticks once the parent has
// reached the end and agreed. Without JavaScript it is an ordinary checkbox.
document.querySelectorAll('[data-terms-consent]').forEach(box => {
  const dialog = document.getElementById(box.dataset.termsConsent);
  const link = document.querySelector(`[data-terms-dialog="${box.dataset.termsConsent}"]`);
  const body = dialog?.querySelector('.terms-dialog-body');
  const agree = dialog?.querySelector('[data-terms-agree]');
  if (!link || !body || !agree || typeof dialog.showModal !== 'function') return;
  const hint = dialog.querySelector('#terms-read-hint');
  let agreed = box.checked;
  let fromBox = false; // Where focus returns on closing.
  const checkEnd = () => {
    if (!dialog.open || body.scrollTop + body.clientHeight < body.scrollHeight - 24) return;
    agree.disabled = false;
    hint.hidden = true;
  };
  box.addEventListener('click', event => {
    if (agreed || !box.checked) return; // Already agreed, or removing the tick.
    event.preventDefault();
    link.click();
    fromBox = true;
  });
  body.addEventListener('scroll', checkEnd, { passive: true });
  window.addEventListener('resize', checkEnd);
  new ResizeObserver(checkEnd).observe(body);
  agree.addEventListener('click', () => {
    agreed = fromBox = true;
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (fromBox) box.focus();
    fromBox = false;
  });
});
