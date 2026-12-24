import { initI18n } from './i18n-runtime';
import { initSectionNav } from './section-nav';

declare global {
  interface Window {
    __wikiShellInit?: boolean;
    __wikiResetPillGroups?: (root?: ParentNode) => void;
  }
}

function initAppleShortcuts(): void {
  if (/(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent || '')) {
    document.querySelectorAll<HTMLElement>('[data-shortcut-kbd]').forEach((el) => {
      el.textContent = '⌘ K';
    });
  }
}

function initMobileDrawer(): void {
  const drawer = document.getElementById('mobile-nav-drawer') as HTMLDialogElement | null;
  if (!drawer) return;

  const ensureDrawerNav = () => {
    const body = drawer.querySelector<HTMLElement>('.nav-drawer__body');
    if (!body || body.children.length > 0) return;
    const asideNav = document.querySelector<HTMLElement>('.sidebar-shell .module-nav');
    if (asideNav) {
      body.appendChild(asideNav.cloneNode(true));
    }
  };

  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (!target) return;
    if (target.closest('[data-open-drawer]')) {
      ensureDrawerNav();
      if (!drawer.open) drawer.showModal();
      return;
    }
    if (target.closest('[data-close-drawer]') || target === drawer) {
      if (drawer.open) drawer.close();
    }
  });
}

function initSidebar(): void {
  const toggle = document.querySelector<HTMLButtonElement>('.sidebar-toggle');
  if (!toggle) return;
  const root = document.documentElement;
  const sync = () => toggle.setAttribute('aria-expanded', String(root.dataset.sidebar !== 'collapsed'));
  sync();
  toggle.addEventListener('click', () => {
    root.dataset.sidebar = root.dataset.sidebar === 'collapsed' ? 'expanded' : 'collapsed';
    sync();
    try { localStorage.setItem('wiki-sidebar', root.dataset.sidebar); } catch {}
  });
}

function initBackToTop(): void {
  const button = document.querySelector<HTMLButtonElement>('.back-to-top');
  if (!button) return;
  const sync = () => {
    const hidden = window.scrollY < window.innerHeight;
    if (button.hidden !== hidden) button.hidden = hidden;
  };
  sync();
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  button.addEventListener('click', () => {
    document.querySelector<HTMLElement>('.site-header')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });
}

function initFilterShortcuts(): void {
  document.querySelectorAll<HTMLElement>('form.arch-filter + .filter-toolbar').forEach(toolbar => {
    const form = toolbar.previousElementSibling as HTMLFormElement;
    const meta = toolbar.querySelector('.filter-toolbar__meta');
    if (!meta) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter-reset-btn filter-return';
    button.dataset.i18n = 'backToFiltersLabel';
    button.textContent = window.__wikiI18n?.ui.backToFiltersLabel || '返回筛选区';
    button.addEventListener('click', () => {
      form.querySelector<HTMLElement>('input:not([type="hidden"]), select')?.focus({ preventScroll: true });
      form.scrollIntoView({ block: 'start' });
    });
    meta.append(button);
    const observer = new IntersectionObserver(([entry]) => {
      button.classList.toggle('is-visible', !entry.isIntersecting);
    });
    observer.observe(form);
  });
}

function initThemeToggle(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.theme-toggle'));
  if (buttons.length === 0) return;

  const sync = () => {
    const light = document.documentElement.dataset.theme === 'light';
    for (const btn of buttons) {
      const ui = window.__wikiI18n?.ui;
      const darkLabel = ui?.themeToggleDark || btn.dataset.darkLabel || '';
      const lightLabel = ui?.themeToggleLight || btn.dataset.lightLabel || '';
      const label = light ? darkLabel : lightLabel;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  };

  sync();
  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const root = document.documentElement;
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      try {
        localStorage.setItem('wiki-theme', next);
      } catch {}
      sync();
    });
  }
}

function initLangMenu(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as Node | null;
    document.querySelectorAll<HTMLDetailsElement>('details[data-lang-menu][open]').forEach((el) => {
      if (!target || !el.contains(target)) el.removeAttribute('open');
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll<HTMLDetailsElement>('details[data-lang-menu][open]').forEach((el) => {
      el.removeAttribute('open');
    });
  });
}

function initSearchModal(): void {
  const dialog = document.getElementById('wiki-search-modal') as HTMLDialogElement | null;
  if (!dialog) return;

  const openSearch = () => {
    void import('./search-ui').then((mod) => mod.openSearchModal());
  };

  const closeSearch = () => {
    if (dialog.open) dialog.close();
  };

  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (!target) return;
    if (target.closest('[data-open-search]')) {
      e.preventDefault();
      openSearch();
      return;
    }
    if (target.closest('[data-close-search]')) {
      closeSearch();
      return;
    }
    if (target === dialog) {
      closeSearch();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) closeSearch();
      else openSearch();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !dialog.open) {
      const active = document.activeElement as HTMLElement | null;
      const tag = active ? active.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable) {
        return;
      }
      e.preventDefault();
      openSearch();
    }
  });
}

function initLightboxDelegation(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const trigger = target?.closest<HTMLElement>('[data-lightbox-src]');
    if (!trigger) return;
    e.preventDefault();
    import('./lightbox').then((mod) => mod.openLightboxFrom(trigger));
  });
}

function initFilterPills(): void {
  const setGroupValue = (group: HTMLElement, nextValue: string) => {
    group.dataset.value = nextValue;
    group.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach((btn) => {
      const on = (btn.dataset.pillValue || '') === nextValue;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    group.dispatchEvent(
      new CustomEvent('pillchange', {
        bubbles: true,
        detail: { name: group.dataset.pillGroup, value: nextValue },
      }),
    );
  };

  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const btn = target?.closest<HTMLButtonElement>('.filter-pill');
    if (!btn) return;
    const group = btn.closest<HTMLElement>('[data-pill-group]');
    if (!group) return;
    const clicked = btn.dataset.pillValue || '';
    const current = group.dataset.value || '';
    const next = clicked && clicked === current ? '' : clicked;
    setGroupValue(group, next);
  });

  window.__wikiResetPillGroups = (root?: ParentNode) => {
    (root || document).querySelectorAll<HTMLElement>('[data-pill-group]').forEach((group) => {
      if ((group.dataset.value || '') !== '') setGroupValue(group, '');
    });
  };
}

function initViewToggle(): void {
  const applyView = (root: HTMLElement, view: string, persist: boolean) => {
    const targetId = root.dataset.targetId;
    const key = root.dataset.storageKey;
    const target = targetId ? document.getElementById(targetId) : null;
    if (target) target.dataset.view = view;
    root.querySelectorAll<HTMLButtonElement>('[data-view-val]').forEach((btn) => {
      const on = btn.dataset.viewVal === view;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    if (persist && key) {
      try {
        localStorage.setItem(`wiki-view-${key}`, view);
      } catch {}
    }
  };

  const syncAll = () => {
    document.querySelectorAll<HTMLElement>('[data-view-toggle]').forEach((root) => {
      const key = root.dataset.storageKey;
      const fallback = root.dataset.defaultView || 'gallery';
      let saved = fallback;
      if (key) {
        try {
          const v = localStorage.getItem(`wiki-view-${key}`);
          if (v === 'gallery' || v === 'compact') saved = v;
        } catch {}
      }
      applyView(root, saved, false);
    });
  };

  syncAll();
  window.addEventListener('pageshow', syncAll);

  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const btn = target?.closest<HTMLButtonElement>('[data-view-val]');
    if (!btn) return;
    const root = btn.closest<HTMLElement>('[data-view-toggle]');
    if (!root) return;
    applyView(root, btn.dataset.viewVal || 'gallery', true);
  });
}

if (!window.__wikiShellInit) {
  window.__wikiShellInit = true;
  initI18n();
  initSectionNav();
  initAppleShortcuts();
  initMobileDrawer();
  initSidebar();
  initBackToTop();
  initFilterShortcuts();
  initThemeToggle();
  initLangMenu();
  initSearchModal();
  initLightboxDelegation();
  initFilterPills();
  initViewToggle();
}
