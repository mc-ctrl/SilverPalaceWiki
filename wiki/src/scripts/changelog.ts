interface ClTemplates {
  resultCount: string;
  versionEntryCount: string;
}

const VALID_TYPES = new Set(['', 'feature', 'data', 'refactor', 'fix']);

function formatTpl(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

function readTemplates(): Record<string, ClTemplates> {
  const el = document.getElementById('cl-i18n-tpl');
  if (!el?.textContent) return {};
  try {
    return JSON.parse(el.textContent) as Record<string, ClTemplates>;
  } catch {
    return {};
  }
}

function activeLang(): string {
  return document.documentElement.dataset.lang || 'zh';
}

function initChangelogPage(): void {
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cl-type]'));
  const moduleSelect = document.getElementById('cl-module-select') as HTMLSelectElement | null;
  const searchInput = document.getElementById('cl-search-input') as HTMLInputElement | null;
  const resultCountEl = document.getElementById('cl-result-count');
  const clearBtn = document.getElementById('cl-clear-btn') as HTMLButtonElement | null;
  const emptyResetBtn = document.getElementById('cl-empty-reset') as HTMLButtonElement | null;
  const emptyEl = document.getElementById('cl-empty');
  const versionGroups = Array.from(document.querySelectorAll<HTMLElement>('[data-cl-version]'));
  const entryEls = Array.from(document.querySelectorAll<HTMLElement>('[data-cl-entry]'));
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-cl-toc-link]'));
  const mobileToc = document.querySelector<HTMLDetailsElement>('.cl-mobile-toc');

  if (entryEls.length === 0) return;

  const templates = readTemplates();
  const totalCount = entryEls.length;

  let activeType = '';
  let activeModule = '';
  let activeQuery = '';

  // Hydrate initial filter state from URL query params (?type=&module=&q=)
  const params = new URLSearchParams(window.location.search);
  const qType = params.get('type') || '';
  if (VALID_TYPES.has(qType)) activeType = qType;
  const qMod = params.get('module') || '';
  if (moduleSelect && qMod && Array.from(moduleSelect.options).some((o) => o.value === qMod)) {
    activeModule = qMod;
    moduleSelect.value = qMod;
  }
  const qText = (params.get('q') || '').trim();
  if (searchInput && qText) {
    activeQuery = qText;
    searchInput.value = qText;
  }

  function currentTpl(): ClTemplates {
    const lang = activeLang();
    return templates[lang] ?? templates.zh ?? {
      resultCount: '显示 {shown} / {total} 条更新',
      versionEntryCount: '{n} 条更新',
    };
  }

  function syncUrl(): void {
    const url = new URL(window.location.href);
    if (activeType) url.searchParams.set('type', activeType);
    else url.searchParams.delete('type');
    if (activeModule) url.searchParams.set('module', activeModule);
    else url.searchParams.delete('module');
    if (activeQuery) url.searchParams.set('q', activeQuery);
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  function syncPills(): void {
    for (const btn of pills) {
      const val = btn.dataset.clType || '';
      const isAct = val === activeType;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
  }

  function applyFilters(updateHistory = true): void {
    syncPills();
    const tokens = activeQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const tpl = currentTpl();

    let totalShown = 0;
    for (const group of versionGroups) {
      const ver = group.dataset.clVersion || '';
      const groupEntries = Array.from(group.querySelectorAll<HTMLElement>('[data-cl-entry]'));
      let verShown = 0;

      for (const el of groupEntries) {
        const elType = el.dataset.clType || '';
        const elMods = (el.dataset.clModules || '').split(',').filter(Boolean);
        const blob = el.dataset.clSearch || '';

        const matchType = !activeType || elType === activeType;
        const matchMod = !activeModule || elMods.includes(activeModule);
        const matchQuery = tokens.length === 0 || tokens.every((t) => blob.includes(t));
        const visible = matchType && matchMod && matchQuery;

        el.hidden = !visible;
        if (visible) verShown += 1;
      }

      group.hidden = verShown === 0;
      totalShown += verShown;

      const verCountBadge = group.querySelector<HTMLElement>(`[data-cl-ver-count="${ver}"]`);
      if (verCountBadge) {
        verCountBadge.textContent = formatTpl(tpl.versionEntryCount, { n: verShown });
      }
      document.querySelectorAll<HTMLElement>(`[data-cl-toc-count="${ver}"]`).forEach((node) => {
        node.textContent = String(verShown);
      });
      document.querySelectorAll<HTMLElement>(`[data-cl-toc-item="${ver}"]`).forEach((node) => {
        node.classList.toggle('is-empty', verShown === 0);
      });
    }

    if (resultCountEl) {
      resultCountEl.textContent = formatTpl(tpl.resultCount, {
        shown: totalShown,
        total: totalCount,
      });
    }

    const hasFilter = Boolean(activeType || activeModule || activeQuery);
    if (clearBtn) clearBtn.hidden = !hasFilter;
    if (emptyEl) emptyEl.hidden = totalShown > 0;

    if (updateHistory) syncUrl();
  }

  function resetAll(): void {
    activeType = '';
    activeModule = '';
    activeQuery = '';
    if (moduleSelect) moduleSelect.value = '';
    if (searchInput) searchInput.value = '';
    applyFilters(true);
  }

  for (const btn of pills) {
    btn.addEventListener('click', () => {
      activeType = btn.dataset.clType || '';
      applyFilters(true);
    });
  }

  moduleSelect?.addEventListener('change', () => {
    activeModule = moduleSelect.value;
    applyFilters(true);
  });

  let searchTimer = 0;
  searchInput?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      activeQuery = searchInput.value.trim();
      applyFilters(true);
    }, 100);
  });

  clearBtn?.addEventListener('click', resetAll);
  emptyResetBtn?.addEventListener('click', resetAll);

  // Close mobile TOC after selecting a version link
  mobileToc?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileToc.open = false;
    });
  });

  // Scroll spy for desktop right sticky version TOC
  if ('IntersectionObserver' in window && tocLinks.length > 0 && versionGroups.length > 0) {
    const linkByAnchor = new Map(tocLinks.map((a) => [a.dataset.clTocLink || '', a]));
    const setActiveToc = (anchor: string) => {
      tocLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.clTocLink === anchor));
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !(entry.target as HTMLElement).hidden) {
            const anchor = entry.target.id;
            if (linkByAnchor.has(anchor)) setActiveToc(anchor);
          }
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0 },
    );
    versionGroups.forEach((sec) => io.observe(sec));
  }

  // Re-render localized count labels when user switches language
  window.addEventListener('wiki:langchange', () => {
    applyFilters(false);
  });

  applyFilters(false);
}

initChangelogPage();
