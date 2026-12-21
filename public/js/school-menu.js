'use strict';
(() => {
  const schoolForm = document.querySelector('[data-account-school-form]');
  schoolForm?.querySelector('select').addEventListener('change', () => { if(schoolForm.checkValidity()) schoolForm.requestSubmit(); });
  const dialog = document.getElementById('school-selector');
  if (dialog && typeof dialog.showModal === 'function') {
    let trigger, previousOverflow;
    document.querySelectorAll('[data-school-selector]').forEach(link => link.addEventListener('click', event => {
      event.preventDefault(); trigger = link;
      const menu = link.closest('.site-links-mobile');
      if (menu) {
        if (menu.classList.contains('open')) document.getElementById('siteLinksMobileClose').click();
        trigger = document.getElementById('siteNavToggle');
      }
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      dialog.showModal();
      (dialog.querySelector('input:checked') || dialog.querySelector('input') || dialog.querySelector('button')).focus();
    }));
    dialog.querySelector('[data-school-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { document.documentElement.style.overflow = previousOverflow || ''; trigger?.focus(); });
  }
  document.querySelectorAll('[data-school-tabs]').forEach(component => {
    const list = component.querySelector('.school-category-tabs');
    if (!list) return;
    const tabs = [...list.querySelectorAll('button')];
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    const clearMotion = () => { if(window.gsap) { gsap.killTweensOf(panels); gsap.set(panels,{clearProps:'opacity,transform'}); } };
    preference.addEventListener('change', clearMotion);
    window.addEventListener('pagehide',clearMotion);
    const filters = component.querySelector('.school-menu-filters');
    const search = filters.querySelector('[data-menu-search]');
    const audience = filters.querySelector('[data-menu-audience]');
    filters.hidden = false;
    filters.addEventListener('submit', event => event.preventDefault());
    const filter = () => {
      const query = search.value.trim().toLocaleLowerCase();
      tabs.forEach(tab => {
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        const cards = [...panel.querySelectorAll('[data-menu-name]')];
        let count = 0;
        cards.forEach(card => {
          card.hidden = !card.dataset.menuName.toLocaleLowerCase().includes(query) ||
            (audience.value !== '' && !JSON.parse(card.dataset.menuAudiences).includes(audience.value));
          card.querySelectorAll('[data-nutrition-audience]').forEach(portion => { portion.hidden = audience.value !== '' && portion.dataset.nutritionAudience !== audience.value; });
          if (!card.hidden) count++;
        });
        tab.querySelector('.menu-count').textContent = count;
        panel.querySelector('.school-filter-empty').hidden = !cards.length || count > 0;
      });
    };
    search.addEventListener('input', filter);
    audience.addEventListener('change', filter);
    const select = (index, focus = false) => tabs.forEach((tab, i) => {
      const active = i === index, panel = document.getElementById(tab.getAttribute('aria-controls'));
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
      panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', tab.id); panel.hidden = !active;
      if (active && focus) tab.focus();
      if(window.gsap) {
        gsap.killTweensOf(panel);
        gsap.set(panel,{clearProps:'opacity,transform'});
        if(active && !preference.matches) gsap.fromTo(panel,{opacity:0,y:8},{opacity:1,y:0,duration:0.22,ease:'power2.out',overwrite:true,clearProps:'opacity,transform'});
      }
    });
    list.hidden = false; list.setAttribute('role', 'tablist');
    // A link such as #school-3-panel-drink opens that category.
    const fromHash = () => panels.findIndex(panel => '#' + panel.id === location.hash);
    select(Math.max(0, fromHash()));
    const followHash = () => { const index = fromHash(); if (index !== -1) { select(index); list.scrollIntoView(); } };
    followHash(); window.addEventListener('hashchange', followHash);
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(index));
      tab.addEventListener('keydown', event => {
        const rtl = getComputedStyle(list).direction === 'rtl'; let next;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (event.key === 'ArrowRight') next = (index + (rtl ? -1 : 1) + tabs.length) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index + (rtl ? 1 : -1) + tabs.length) % tabs.length;
        if (next !== undefined) { event.preventDefault(); select(next, true); }
      });
    });
  });
})();
