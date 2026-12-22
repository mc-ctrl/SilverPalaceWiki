/**
 * 教程百科目录筛选控制器：
 * - 4 大分类切换 + 关键词检索（匹配当前语言条目标题、分标题与条目 ID）
 * - 筛选条件双向同步 URL query（?cat=&q=），浏览器后退自动恢复
 * - 响应 wiki:langchange 保持当前筛选并按新语种重新过滤计数
 */

function getTranslatedCountFmt(root: HTMLElement): string {
  const fallback = root.dataset.countFmt || '{shown} / {total}';
  const lang = window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh';
  if (lang === 'zh') return fallback;
  const keyStr = root.dataset.countFmtKey;
  if (keyStr !== undefined) {
    const pageI18nEl = document.getElementById('page-i18n');
    if (pageI18nEl?.textContent) {
      try {
        const parsed = JSON.parse(pageI18nEl.textContent) as Record<string, Array<string | 0>>;
        const val = parsed[lang]?.[Number(keyStr)];
        if (typeof val === 'string' && val) return val;
      } catch {
        // ignore
      }
    }
  }
  return fallback;
}

export function initTutorialsList(scope: ParentNode = document): void {
  const root = scope.querySelector<HTMLElement>('[data-tut-list-root]');
  if (!root || root.dataset.tutListBound === '1') return;
  root.dataset.tutListBound = '1';

  const catBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tut-cat]'));
  const searchInput = root.querySelector<HTMLInputElement>('[data-tut-search]');
  const countEl = root.querySelector<HTMLElement>('[data-tut-count]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-tut-reset]');
  const emptyEl = root.querySelector<HTMLElement>('[data-tut-empty]');
  const emptyResetBtn = root.querySelector<HTMLButtonElement>('[data-tut-empty-reset]');
  const rows = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-tut-row]'));
  const total = rows.length;

  let activeCat = '';
  let activeQuery = '';

  const readFromUrl = () => {
    const params = new URLSearchParams(location.search);
    const cat = (params.get('cat') || '').trim();
    const validCat = catBtns.some((b) => (b.dataset.tutCat || '') === cat) ? cat : '';
    activeCat = validCat;
    activeQuery = (params.get('q') || '').trim();
    if (searchInput && searchInput.value !== activeQuery) {
      searchInput.value = activeQuery;
    }
  };

  const writeToUrl = () => {
    const url = new URL(location.href);
    if (activeCat) url.searchParams.set('cat', activeCat);
    else url.searchParams.delete('cat');
    if (activeQuery) url.searchParams.set('q', activeQuery);
    else url.searchParams.delete('q');
    const next = `${url.pathname}${url.search}${url.hash}`;
    const cur = `${location.pathname}${location.search}${location.hash}`;
    if (next !== cur) {
      history.replaceState(null, '', next);
    }
  };

  const applyFilter = (syncUrl: boolean) => {
    const needle = activeQuery.toLowerCase();
    let shown = 0;

    for (const btn of catBtns) {
      const on = (btn.dataset.tutCat || '') === activeCat;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }

    for (const row of rows) {
      const matchCat = !activeCat || row.dataset.cat === activeCat;
      let matchQuery = true;
      if (needle) {
        const title = row.querySelector<HTMLElement>('[data-tut-row-title]')?.textContent || '';
        const subs = row.querySelector<HTMLElement>('[data-tut-row-subs]')?.textContent || '';
        const idStr = row.dataset.id || '';
        const hay = `${title} ${subs} ${idStr}`.toLowerCase();
        matchQuery = hay.includes(needle);
      }
      const visible = matchCat && matchQuery;
      row.hidden = !visible;
      if (visible) shown += 1;
    }

    const isFiltered = Boolean(activeCat || activeQuery);
    if (resetBtn) resetBtn.hidden = !isFiltered;
    if (emptyEl) emptyEl.hidden = shown > 0;

    if (countEl) {
      const fmt = getTranslatedCountFmt(root);
      countEl.textContent = fmt
        .replace('{shown}', String(shown))
        .replace('{total}', String(total));
    }

    if (syncUrl) writeToUrl();
  };

  for (const btn of catBtns) {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.tutCat || '';
      applyFilter(true);
    });
  }

  searchInput?.addEventListener('input', () => {
    activeQuery = searchInput.value.trim();
    applyFilter(true);
  });

  const doReset = () => {
    activeCat = '';
    activeQuery = '';
    if (searchInput) searchInput.value = '';
    applyFilter(true);
    searchInput?.focus();
  };

  resetBtn?.addEventListener('click', doReset);
  emptyResetBtn?.addEventListener('click', doReset);

  window.addEventListener('popstate', () => {
    readFromUrl();
    applyFilter(false);
  });

  window.addEventListener('wiki:langchange', () => {
    queueMicrotask(() => applyFilter(false));
  });

  readFromUrl();
  applyFilter(false);
}

initTutorialsList();
