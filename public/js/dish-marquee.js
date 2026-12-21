'use strict';
// The movement itself is CSS. This adds the second copy that makes the loop
// seamless, and pauses it when nobody is watching or somebody asks.
document.querySelectorAll('[data-dish-marquee]').forEach(marquee => {
  const rows = [...marquee.querySelectorAll('.dish-row')];
  const toggle = marquee.querySelector('[data-marquee-toggle]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;

  function setPaused(value) {
    paused = value;
    marquee.classList.toggle('is-paused', paused);
    toggle.querySelector('span').textContent = paused ? toggle.dataset.play : toggle.dataset.pause;
  }
  function apply() {
    const moving = !calm.matches;
    marquee.querySelectorAll('.dish-group[inert]').forEach(copy => copy.remove());
    marquee.classList.toggle('is-moving', moving);
    toggle.hidden = !moving;
    if (!moving) return;
    rows.forEach(row => {
      const group = row.querySelector('.dish-group'), copy = group.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      group.after(copy);
    });
  }
  apply();
  calm.addEventListener('change', apply);
  toggle.addEventListener('click', () => setPaused(!paused));

  // A dish reached with Tab may be off to one side. Wind the (paused) row to
  // it, rather than letting the browser scroll the row away from its loop.
  rows.forEach((row, index) => row.addEventListener('focusin', ({ target }) => {
    const track = row.firstElementChild, flow = track.getAnimations()[0];
    row.scrollLeft = 0;
    if (!marquee.classList.contains('is-moving') || !flow) return;
    const tile = target.getBoundingClientRect(), view = row.getBoundingClientRect();
    if (tile.left >= view.left && tile.right <= view.right) return;
    const rtl = getComputedStyle(row).direction === 'rtl';
    const heading = (rtl ? 1 : -1) * (index === 0 ? 1 : -1);
    const { duration } = flow.effect.getComputedTiming();
    const wanted = view.left + (view.width - tile.width) / 2 - tile.left;
    const loop = track.offsetWidth / 2;
    const progress = (flow.currentTime % duration) / duration + wanted / (heading * loop);
    // Stop a few pixels short of the end: one more frame could start the loop over.
    flow.currentTime = duration * Math.min(1 - 3 / loop, Math.max(0, progress));
  }));

  marquee.classList.add('is-offscreen');
  new IntersectionObserver(([entry]) => marquee.classList.toggle('is-offscreen', !entry.isIntersecting)).observe(marquee);
  // Load the photos just before the section arrives, so none pop in as they slide past.
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    marquee.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
  }, { rootMargin: '400px' });
  near.observe(marquee);
});
