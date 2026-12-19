import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

interface ObservationLocaleEntry {
  id: number;
  loc: string;
  title: string;
  sub: string;
  html: string;
  plain: string;
}

const obsCache = new Map<Locale, Promise<ObservationLocaleEntry[]>>();

function currentLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function fetchObservations(lang: Locale): Promise<ObservationLocaleEntry[]> {
  let req = obsCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.memoryVaultObs[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch memoryVaultObs (${res.status}): ${url}`);
        return res.json() as Promise<ObservationLocaleEntry[]>;
      })
      .catch((err) => {
        if (obsCache.get(lang) === req) obsCache.delete(lang);
        throw err;
      });
    obsCache.set(lang, req);
  }
  return req;
}

export function initMemoryVaultObservations(): void {
  const searchInput = document.getElementById('mv-obs-q') as HTMLInputElement | null;
  const subSelect = document.getElementById('mv-obs-subregion') as HTMLSelectElement | null;
  const countEl = document.getElementById('mv-obs-count');
  const emptyEl = document.getElementById('mv-obs-empty');
  const regionBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mv-region]'));
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-obs-id]'));

  let selectedRegion = '';
  let activeLang: Locale = 'zh';
  let seq = 0;

  const syncSubregionOptions = () => {
    if (!subSelect) return;
    Array.from(subSelect.options).forEach((opt) => {
      if (!opt.value) {
        opt.hidden = false;
        return;
      }
      opt.hidden = Boolean(selectedRegion && opt.dataset.region !== selectedRegion);
    });
    if (subSelect.value) {
      const selOpt = subSelect.selectedOptions[0];
      if (selOpt?.hidden) {
        subSelect.value = '';
      }
    }
  };

  const applyFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const subId = subSelect?.value || '';
    let shown = 0;
    for (const card of cards) {
      const okReg = !selectedRegion || card.dataset.region === selectedRegion;
      const okSub = !subId || card.dataset.subregion === subId;
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okReg && okSub && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (countEl) countEl.textContent = `${shown} / ${cards.length}`;
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  const focusHashTarget = () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const target = document.getElementById(hash);
    if (!target) return;
    if (target.hidden) {
      selectedRegion = '';
      if (searchInput) searchInput.value = '';
      if (subSelect) subSelect.value = '';
      regionBtns.forEach((b) => b.classList.toggle('is-active', !b.dataset.mvRegion));
      syncSubregionOptions();
      applyFilter();
    }
    document.querySelectorAll('.mv-anchor-flash').forEach((n) => n.classList.remove('mv-anchor-flash'));
    target.classList.add('mv-anchor-flash');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang) return;
    const mySeq = ++seq;
    try {
      const list = await fetchObservations(lang);
      if (mySeq !== seq) return;
      const byId = new Map(list.map((o) => [String(o.id), o]));
      for (const card of cards) {
        const entry = byId.get(card.dataset.obsId || '');
        if (!entry) continue;
        const locEl = card.querySelector<HTMLElement>('[data-obs-loc]');
        const titleEl = card.querySelector<HTMLElement>('[data-obs-title]');
        const subEl = card.querySelector<HTMLElement>('[data-obs-sub]');
        const bodyEl = card.querySelector<HTMLElement>('[data-obs-body]');
        if (locEl) locEl.textContent = entry.loc;
        if (titleEl) titleEl.textContent = entry.title;
        if (subEl) {
          subEl.textContent = entry.sub;
          subEl.hidden = !entry.sub;
        }
        if (bodyEl) bodyEl.innerHTML = entry.html;
        card.dataset.search = `${entry.id} ${entry.title} ${entry.sub} ${entry.plain} ${entry.loc}`.toLowerCase();
      }
      activeLang = lang;
      applyFilter();
    } catch (err) {
      console.error('[memory-vault-obs] Failed to load locale:', lang, err);
    }
  };

  regionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRegion = btn.dataset.mvRegion || '';
      regionBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      syncSubregionOptions();
      applyFilter();
    });
  });

  subSelect?.addEventListener('change', applyFilter);
  searchInput?.addEventListener('input', applyFilter);
  window.addEventListener('hashchange', focusHashTarget);

  const initLang = currentLang();
  if (initLang !== 'zh') {
    void applyLocale(initLang).then(focusHashTarget);
  } else {
    focusHashTarget();
  }
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}
