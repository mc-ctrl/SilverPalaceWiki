export function initSectionNav(): void {
  const nav = document.querySelector<HTMLElement>('.section-nav');
  if (!nav) return;

  // Ignore links to other pages and sections omitted for this record.
  const sections = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')).flatMap(link => {
    const target = document.getElementById(link.hash.slice(1));
    return target ? [{ link, target }] : [];
  });
  if (!sections.length) return;

  const root = document.documentElement;
  let current: HTMLAnchorElement | undefined;
  let frame = 0;

  const update = () => {
    frame = 0;
    const bar = nav.getBoundingClientRect();
    const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
    let active: HTMLAnchorElement | undefined;
    for (const { link, target } of sections) {
      if (!target.getClientRects().length) continue;
      const top = target.getBoundingClientRect().top;
      // Short sections at the end can share the same maximum scroll position.
      if (atEnd && link.hash === location.hash && top >= bar.bottom - 1) {
        active = link;
        break;
      }
      // Match native fragment positioning, including section-specific scroll margins.
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
      if (atEnd || top <= bar.height + margin + 1) active = link;
    }

    if (current === active) return;
    current?.removeAttribute('aria-current');
    current = active;
    current?.setAttribute('aria-current', 'location');
    revealCurrent();
  };

  const revealCurrent = () => {
    if (!current || nav.scrollWidth <= nav.clientWidth) return;
    const bar = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < bar.left || item.right > bar.right) {
      nav.scrollBy({ left: item.left - bar.left + (item.width - bar.width) / 2 });
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const measure = () => {
    root.style.setProperty('--section-nav-height', nav.offsetHeight + 'px');
    revealCurrent();
    schedule();
  };
  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(nav);
  for (const { target } of sections) resize.observe(target);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('wiki:langchange', measure);
}
