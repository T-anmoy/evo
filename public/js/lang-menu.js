'use strict';
// <details> already opens, closes and links without this file. This adds
// Escape, arrow keys and closing when the visitor clicks or tabs elsewhere.
document.querySelectorAll('[data-lang-menu]').forEach(menu => {
  const summary = menu.querySelector('summary');
  const links = [...menu.querySelectorAll('a')];
  const close = () => { menu.open = false; };
  document.addEventListener('click', event => { if (!menu.contains(event.target)) close(); });
  menu.addEventListener('focusout', event => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) close(); });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      event.stopPropagation(); // leave the mobile drawer around it open
      close();
      summary.focus();
      return;
    }
    const at = links.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at === -1 ? links.length - 1 : at - 1, Home: 0, End: links.length - 1 }[event.key];
    if (next === undefined || (at === -1 && !event.key.startsWith('Arrow'))) return;
    event.preventDefault();
    menu.open = true;
    links[(next + links.length) % links.length].focus();
  });
});
