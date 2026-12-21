import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

interface ExchangeLocaleBundle {
  tabs: Record<string, string>;
  goods: Array<{
    id: number;
    name: string;
    typeName: string;
    search: string;
    jokerName?: string;
  }>;
}

const exchangeCache = new Map<Locale, Promise<ExchangeLocaleBundle>>();

function currentLang(): Locale {
  return window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh';
}

function fetchExchangeLocale(lang: Locale): Promise<ExchangeLocaleBundle> {
  let req = exchangeCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.cityAffairsExchange[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch cityAffairsExchange (${res.status}): ${url}`);
        return res.json() as Promise<ExchangeLocaleBundle>;
      })
      .catch((err) => {
        if (exchangeCache.get(lang) === req) exchangeCache.delete(lang);
        throw err;
      });
    exchangeCache.set(lang, req);
  }
  return req;
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

export function initCityAffairsExchange(): void {
  const root = document.getElementById('ca-exchange-root');
  if (!root) return;

  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-ca-tab]'));
  const popSelect = document.getElementById('ca-ex-pop') as HTMLSelectElement | null;
  const limitSelect = document.getElementById('ca-ex-limit') as HTMLSelectElement | null;
  const timedCheck = document.getElementById('ca-ex-timed') as HTMLInputElement | null;
  const searchInput = document.getElementById('ca-ex-q') as HTMLInputElement | null;
  const countEl = document.getElementById('ca-ex-count');
  const emptyEl = document.getElementById('ca-ex-empty');
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-good-id]'));

  const budgetCountEl = document.getElementById('ca-budget-count');
  const budgetCoinsEl = document.getElementById('ca-budget-coins');
  const budgetFtEl = document.getElementById('ca-budget-ft');
  const budgetDaysEl = document.getElementById('ca-budget-days');
  const clearBtn = document.getElementById('ca-budget-clear') as HTMLButtonElement | null;
  const copyBtn = document.getElementById('ca-budget-copy') as HTMLButtonElement | null;

  let activeTab = '';
  let activeLang: Locale = 'zh';
  let seq = 0;

  const quantities = new Map<number, number>();
  const cardById = new Map<number, HTMLElement>();
  for (const card of cards) {
    const id = Number(card.dataset.goodId);
    if (!Number.isNaN(id)) cardById.set(id, card);
  }

  const syncUrlBudget = () => {
    const url = new URL(window.location.href);
    const pairs: string[] = [];
    for (const [id, qty] of quantities.entries()) {
      if (qty > 0) pairs.push(`${id}:${qty}`);
    }
    if (pairs.length > 0) {
      url.searchParams.set('budget', pairs.join(','));
    } else {
      url.searchParams.delete('budget');
    }
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  };

  const renderBudget = (updateUrl = true) => {
    let selectedItems = 0;
    let totalCoins = 0;
    for (const [id, card] of cardById.entries()) {
      const qty = quantities.get(id) ?? 0;
      const cost = Number(card.dataset.cost || 0);
      const maxQty = Number(card.dataset.maxQty || 99);
      if (qty > 0) {
        selectedItems += 1;
        totalCoins += qty * cost;
      }
      card.classList.toggle('is-selected', qty > 0);
      const valEl = card.querySelector<HTMLElement>('[data-stepper-val]');
      const decBtn = card.querySelector<HTMLButtonElement>('[data-stepper-dec]');
      const incBtn = card.querySelector<HTMLButtonElement>('[data-stepper-inc]');
      if (valEl) valEl.textContent = String(qty);
      if (decBtn) decBtn.disabled = qty <= 0;
      if (incBtn) incBtn.disabled = qty >= maxQty;
    }

    const ftNeeded = Math.ceil(totalCoins / 1000);
    const naturalDays = totalCoins > 0 ? (totalCoins / 60000).toFixed(1) : '0.0';
    if (budgetCountEl) budgetCountEl.textContent = String(selectedItems);
    if (budgetCoinsEl) budgetCoinsEl.textContent = fmtNum(totalCoins);
    if (budgetFtEl) budgetFtEl.textContent = fmtNum(ftNeeded);
    if (budgetDaysEl) budgetDaysEl.textContent = `${naturalDays} d`;
    if (clearBtn) clearBtn.disabled = selectedItems === 0;
    if (updateUrl) syncUrlBudget();
  };

  const applyFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const popMode = popSelect?.value || '';
    const limitMode = limitSelect?.value || '';
    const timedOnly = Boolean(timedCheck?.checked);
    let shown = 0;

    for (const card of cards) {
      const okTab = !activeTab || card.dataset.tab === activeTab;
      const reqPop = Number(card.dataset.reqPop || 0);
      const okPop =
        !popMode ||
        (popMode === 'gated' ? reqPop > 0 : popMode === 'free' ? reqPop === 0 : reqPop === Number(popMode));
      const okLimit = !limitMode || card.dataset.limit === limitMode;
      const okTimed = !timedOnly || card.dataset.timed === '1';
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okTab && okPop && okLimit && okTimed && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }

    if (countEl) countEl.textContent = `${shown} / ${cards.length}`;
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  const setActiveTab = (tab: string) => {
    activeTab = tab;
    tabBtns.forEach((b) => b.classList.toggle('is-active', (b.dataset.caTab || '') === tab));
    applyFilter();
  };

  const handleHash = () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    if (hash.startsWith('tab-')) {
      const tabKey = hash.slice(4);
      const match = tabBtns.find((b) => b.dataset.caTab === tabKey);
      if (match) setActiveTab(tabKey);
      return;
    }
    const target = document.getElementById(hash);
    if (!target) return;
    if (target.hidden) {
      activeTab = '';
      if (popSelect) popSelect.value = '';
      if (limitSelect) limitSelect.value = '';
      if (timedCheck) timedCheck.checked = false;
      if (searchInput) searchInput.value = '';
      setActiveTab('');
    }
    root.querySelectorAll('.ca-anchor-flash').forEach((n) => n.classList.remove('ca-anchor-flash'));
    target.classList.add('ca-anchor-flash');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang) return;
    const mySeq = ++seq;
    try {
      const bundle = await fetchExchangeLocale(lang);
      if (mySeq !== seq) return;
      for (const btn of tabBtns) {
        const key = btn.dataset.caTab;
        if (key && bundle.tabs[key]) {
          const lbl = btn.querySelector<HTMLElement>('[data-ex-tab-label]');
          if (lbl) lbl.textContent = bundle.tabs[key];
        }
      }
      const byId = new Map(bundle.goods.map((g) => [g.id, g]));
      for (const [id, card] of cardById.entries()) {
        const row = byId.get(id);
        if (!row) continue;
        const nameEl = card.querySelector<HTMLElement>('[data-ex-name]');
        const typeEl = card.querySelector<HTMLElement>('[data-ex-type]');
        const jkEl = card.querySelector<HTMLElement>('[data-ex-joker-name]');
        if (nameEl) nameEl.textContent = row.name;
        if (typeEl) typeEl.textContent = row.typeName;
        if (jkEl && row.jokerName) jkEl.textContent = row.jokerName;
        card.dataset.search = row.search;
      }
      activeLang = lang;
      applyFilter();
    } catch (err) {
      console.error('[city-affairs-exchange] locale load failed:', lang, err);
    }
  };

  // Restore ?budget= from URL
  const params = new URLSearchParams(window.location.search);
  const rawBudget = params.get('budget');
  if (rawBudget) {
    for (const pair of rawBudget.split(',')) {
      const [idStr, qtyStr] = pair.split(':');
      const id = Number(idStr);
      const qty = Number(qtyStr);
      const card = cardById.get(id);
      if (card && Number.isFinite(qty) && qty > 0) {
        const maxQty = Number(card.dataset.maxQty || 99);
        quantities.set(id, Math.min(maxQty, Math.floor(qty)));
      }
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.caTab || '';
      setActiveTab(tab);
      const url = new URL(window.location.href);
      url.hash = tab ? `tab-${tab}` : '';
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    });
  });

  popSelect?.addEventListener('change', applyFilter);
  limitSelect?.addEventListener('change', applyFilter);
  timedCheck?.addEventListener('change', applyFilter);
  searchInput?.addEventListener('input', applyFilter);

  root.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const dec = target?.closest<HTMLButtonElement>('[data-stepper-dec]');
    const inc = target?.closest<HTMLButtonElement>('[data-stepper-inc]');
    if (!dec && !inc) return;
    const card = (dec || inc)!.closest<HTMLElement>('[data-good-id]');
    if (!card) return;
    const id = Number(card.dataset.goodId);
    const maxQty = Number(card.dataset.maxQty || 99);
    const cur = quantities.get(id) ?? 0;
    const next = inc ? Math.min(maxQty, cur + 1) : Math.max(0, cur - 1);
    if (next <= 0) quantities.delete(id);
    else quantities.set(id, next);
    renderBudget(true);
  });

  clearBtn?.addEventListener('click', () => {
    quantities.clear();
    renderBudget(true);
  });

  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      const labelSpan = copyBtn.querySelector<HTMLElement>('[data-copy-label]');
      const orig = labelSpan?.textContent || '';
      const copied = copyBtn.dataset.copiedLabel || 'Copied!';
      if (labelSpan) {
        labelSpan.textContent = copied;
        window.setTimeout(() => {
          if (labelSpan.textContent === copied) labelSpan.textContent = orig;
        }, 1600);
      }
    } catch {
      // Clipboard API unavailable
    }
  });

  renderBudget(false);
  handleHash();
  applyFilter();
  window.addEventListener('hashchange', handleHash);

  const initLang = currentLang();
  if (initLang !== 'zh') {
    void applyLocale(initLang);
  }
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}
