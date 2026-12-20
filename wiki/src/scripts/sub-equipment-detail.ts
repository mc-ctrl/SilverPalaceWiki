interface SubEquipVariantData {
  id: number;
  mainValues: string[];
}

interface SubEquipRarityData {
  subByRefine: Record<string, string[]>;
  decomposeCounts: number[];
}

interface SubEquipDetailPayload {
  key: string;
  defaultItemId: number;
  defaultLevel: number;
  defaultRarity: number;
  levels: number[];
  rarities: number[];
  refineLevels: number[];
  itemHrefBase: string;
  variants: Record<string, SubEquipVariantData>;
  byRarity: Record<string, SubEquipRarityData>;
}

function initSubEquipmentDetail(): void {
  const root = document.querySelector<HTMLElement>('[data-sub-equip-detail]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const dataEl = document.getElementById('sub-equip-detail-data');
  if (!dataEl) return;

  let payload: SubEquipDetailPayload | null = null;
  try {
    payload = JSON.parse(dataEl.textContent || 'null') as SubEquipDetailPayload | null;
  } catch {
    return;
  }
  if (!payload || !payload.variants) return;

  const heroCapsule = root.querySelector<HTMLElement>('[data-eq-hero-icon] .capsule');
  const variantIdEl = root.querySelector<HTMLElement>('[data-eq-variant-id]');
  const itemLinkEl = root.querySelector<HTMLAnchorElement>('[data-eq-item-link]');
  const heroLevelEl = root.querySelector<HTMLElement>('[data-eq-hero-level]');
  const heroRarityEl = root.querySelector<HTMLElement>('[data-eq-hero-rarity]');

  const levelBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-lv]'));
  const rarityBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-rarity]'));
  const mainValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-main-val]'));
  const subValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-sub-val]'));
  const refineRange = root.querySelector<HTMLInputElement>('[data-eq-refine-range]');
  const refineOut = root.querySelector<HTMLElement>('[data-eq-refine-out]');
  const decomposeRows = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-decompose-row]'));
  const mainMatrixCells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-main-cell]'));
  const subMatrixCells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-sub-cell]'));

  const validLevels = new Set(payload.levels);
  const validRarities = new Set(payload.rarities);
  const validRefines = new Set(payload.refineLevels);

  const fallbackRefineLabel = refineOut?.dataset.refineLabel || '精炼等级';

  let activeLevel = payload.defaultLevel;
  let activeRarity = payload.defaultRarity;
  let activeRefine = refineRange ? Number(refineRange.value) || 0 : 0;

  // Read initial state from URL query params (?lv=40&r=3&refine=5)
  const params = new URLSearchParams(window.location.search);
  const qLv = Number(params.get('lv'));
  const qR = Number(params.get('r'));
  const qRefine = params.has('refine') ? Number(params.get('refine')) : NaN;

  if (Number.isFinite(qLv) && validLevels.has(qLv)) activeLevel = qLv;
  if (Number.isFinite(qR) && validRarities.has(qR)) activeRarity = qR;
  if (Number.isFinite(qRefine) && validRefines.has(qRefine)) activeRefine = qRefine;

  // Fallback if the specific (lv, r) combo is absent in variants
  if (!payload.variants[`${activeLevel}-${activeRarity}`]) {
    activeLevel = payload.defaultLevel;
    activeRarity = payload.defaultRarity;
  }

  const updateUrl = () => {
    if (!window.history?.replaceState) return;
    const nextParams = new URLSearchParams(window.location.search);
    if (activeLevel === payload!.defaultLevel && activeRarity === payload!.defaultRarity) {
      nextParams.delete('lv');
      nextParams.delete('r');
    } else {
      nextParams.set('lv', String(activeLevel));
      nextParams.set('r', String(activeRarity));
    }
    const qs = nextParams.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState(null, '', nextUrl);
  };

  const formatRefineOut = (lv: number) => {
    const ui = window.__wikiI18n?.ui;
    const label = ui?.refineLevelLabel || fallbackRefineLabel;
    return `${label} ${lv}`;
  };

  const syncSliderFill = () => {
    if (!refineRange) return;
    const min = Number(refineRange.min);
    const max = Number(refineRange.max);
    const pct = max > min ? ((activeRefine - min) / (max - min)) * 100 : 100;
    refineRange.value = String(activeRefine);
    refineRange.style.setProperty('--fill', `${pct}%`);
  };

  const render = (syncQuery: boolean) => {
    const variant = payload!.variants[`${activeLevel}-${activeRarity}`];
    const rareData = payload!.byRarity[String(activeRarity)];
    if (!variant) return;

    // 1. Hero rarity capsule frame
    if (heroCapsule) {
      heroCapsule.classList.remove('cap-1', 'cap-2', 'cap-3', 'cap-4', 'cap-5');
      heroCapsule.classList.add(`cap-${Math.min(5, Math.max(1, activeRarity))}`);
    }

    // 2. Hero ID, Item link, Level & Rarity tags
    if (variantIdEl) variantIdEl.textContent = String(variant.id);
    if (itemLinkEl) {
      const isDefaultTier =
        activeLevel === payload!.defaultLevel && activeRarity === payload!.defaultRarity;
      itemLinkEl.href = isDefaultTier
        ? `${payload!.itemHrefBase}${payload!.defaultItemId}/`
        : `${payload!.itemHrefBase}${payload!.defaultItemId}/?lv=${activeLevel}&r=${activeRarity}`;
    }
    if (heroLevelEl) heroLevelEl.textContent = String(activeLevel);
    if (heroRarityEl) {
      heroRarityEl.textContent = '★'.repeat(activeRarity);
      heroRarityEl.classList.remove('r-1', 'r-2', 'r-3', 'r-4', 'r-5');
      heroRarityEl.classList.add(`r-${activeRarity}`);
    }

    // 3. Toggle pills active state
    for (const btn of levelBtns) {
      const on = Number(btn.dataset.eqLv) === activeLevel;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }
    for (const btn of rarityBtns) {
      const on = Number(btn.dataset.eqRarity) === activeRarity;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }

    // 4. Main attributes
    mainValEls.forEach((cell, idx) => {
      cell.textContent = variant.mainValues[idx] ?? '—';
    });

    // 5. Sub attributes (slider + values)
    syncSliderFill();
    if (refineOut) refineOut.textContent = formatRefineOut(activeRefine);
    if (rareData) {
      const subVals = rareData.subByRefine[String(activeRefine)] ?? [];
      subValEls.forEach((cell, idx) => {
        cell.textContent = subVals[idx] ?? '—';
      });

      // 6. Decompose item counts
      decomposeRows.forEach((row, idx) => {
        const count = rareData.decomposeCounts[idx];
        const countEl = row.querySelector<HTMLElement>('.item-link-count');
        if (countEl && count != null) {
          countEl.textContent = `× ${count}`;
        }
      });
    }

    // 7. Highlight active cells in both comparison matrices
    for (const cell of mainMatrixCells) {
      const on =
        Number(cell.dataset.lv) === activeLevel && Number(cell.dataset.r) === activeRarity;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
    }
    for (const cell of subMatrixCells) {
      const on =
        Number(cell.dataset.r) === activeRarity && Number(cell.dataset.refine) === activeRefine;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
    }

    if (syncQuery) updateUrl();
  };

  for (const btn of levelBtns) {
    btn.addEventListener('click', () => {
      const lv = Number(btn.dataset.eqLv);
      if (validLevels.has(lv) && payload!.variants[`${lv}-${activeRarity}`]) {
        activeLevel = lv;
        render(true);
      }
    });
  }

  for (const btn of rarityBtns) {
    btn.addEventListener('click', () => {
      const r = Number(btn.dataset.eqRarity);
      if (validRarities.has(r) && payload!.variants[`${activeLevel}-${r}`]) {
        activeRarity = r;
        render(true);
      }
    });
  }

  refineRange?.addEventListener('input', () => {
    const nextRefine = Number(refineRange.value);
    if (Number.isFinite(nextRefine)) {
      activeRefine = nextRefine;
      render(false);
    }
  });

  for (const cell of mainMatrixCells) {
    cell.addEventListener('click', () => {
      const lv = Number(cell.dataset.lv);
      const r = Number(cell.dataset.r);
      if (payload!.variants[`${lv}-${r}`]) {
        activeLevel = lv;
        activeRarity = r;
        render(true);
      }
    });
  }

  for (const cell of subMatrixCells) {
    cell.addEventListener('click', () => {
      const r = Number(cell.dataset.r);
      const ref = Number(cell.dataset.refine);
      if (validRarities.has(r) && payload!.variants[`${activeLevel}-${r}`]) {
        activeRarity = r;
      }
      if (validRefines.has(ref)) {
        activeRefine = ref;
      }
      render(true);
    });
  }

  window.addEventListener('wiki:langchange', () => {
    if (refineOut) refineOut.textContent = formatRefineOut(activeRefine);
  });

  // Initial hydration (without mutating URL unless already matched)
  render(false);
}

initSubEquipmentDetail();
