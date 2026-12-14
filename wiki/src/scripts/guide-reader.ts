type GuideEdition = 'zh' | 'en';

function currentEdition(): GuideEdition {
  const lang = document.documentElement.dataset.lang || 'zh';
  return lang === 'zh' || lang === 'zhtw' ? 'zh' : 'en';
}

function syncEditionInteractivity(edition: GuideEdition): void {
  document.querySelectorAll<HTMLElement>('[data-guide-edition]').forEach((el) => {
    const active = el.dataset.guideEdition === edition;
    el.setAttribute('aria-hidden', String(!active));
    if ('inert' in el) {
      (el as HTMLElement & { inert: boolean }).inert = !active;
    }
  });
}

function syncCrossEditionHash(edition: GuideEdition, scrollToTarget: boolean): void {
  const rawHash = location.hash ? location.hash.slice(1) : '';
  if (!rawHash) return;

  // Translate #zh-sec-2-6 <-> #en-sec-2-6 or neutral #sec-2-6 when switching languages
  const match = /^(?:(zh|en)-)?(sec-\d+-\d+|sec-intro-\d+|sub-\d+|top)$/.exec(rawHash);
  if (!match) return;

  const targetId = `${edition}-${match[2]}`;
  const targetEl = document.getElementById(targetId);
  if (!targetEl) return;

  if (targetId !== rawHash) {
    history.replaceState(null, '', `${location.pathname}${location.search}#${targetId}`);
  }
  if (scrollToTarget) {
    targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
}

let scrollSpyCleanup: (() => void) | null = null;

function bindTocScrollSpy(edition: GuideEdition): void {
  if (scrollSpyCleanup) {
    scrollSpyCleanup();
    scrollSpyCleanup = null;
  }

  const proseRoot = document.querySelector<HTMLElement>(
    `.guide-prose [data-guide-edition="${edition}"]`,
  );
  const tocRoot = document.querySelector<HTMLElement>(
    `.guide-rail [data-guide-edition="${edition}"]`,
  );
  if (!proseRoot || !tocRoot) return;

  const headings = Array.from(proseRoot.querySelectorAll<HTMLElement>('h2[id], h3[id]'));
  const links = Array.from(tocRoot.querySelectorAll<HTMLAnchorElement>('a.guide-toc-link'));
  if (headings.length === 0 || links.length === 0) return;

  const linkById = new Map<string, HTMLAnchorElement>();
  for (const a of links) {
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#')) linkById.set(href.slice(1), a);
  }

  let activeId = '';
  const setActive = (id: string) => {
    if (id === activeId) return;
    activeId = id;
    for (const a of links) {
      const on = a === linkById.get(id);
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  };

  let rafPending = false;
  const update = () => {
    rafPending = false;
    let current = headings[0].id;
    const threshold = 148;
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= threshold) {
        current = h.id;
      } else {
        break;
      }
    }
    setActive(current);
  };

  const onScroll = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  scrollSpyCleanup = () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
  };
}

export function initGuideReader(): void {
  const apply = (scrollHash: boolean) => {
    const ed = currentEdition();
    syncEditionInteractivity(ed);
    syncCrossEditionHash(ed, scrollHash);
    bindTocScrollSpy(ed);
  };

  apply(true);

  window.addEventListener('wiki:langchange', () => {
    apply(true);
  });

  // Close mobile TOC drawer automatically after clicking a section link
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const link = target?.closest<HTMLAnchorElement>('.guide-mobile-nav a[href^="#"]');
    if (!link) return;
    const details = link.closest<HTMLDetailsElement>('details.guide-mobile-nav');
    if (details) details.removeAttribute('open');
  });
}

initGuideReader();
