interface MainEquipRarityData {
  id: number;
  mainValue: string;
  subByStudy: Record<string, string[]>;
  decomposeCounts: number[];
}

interface MainEquipDetailPayload {
  key: string;
  defaultItemId: number;
  defaultRarity: number;
  rarities: number[];
  studyLevels: number[];
  itemHrefBase: string;
  byRarity: Record<string, MainEquipRarityData>;
}

function initMainEquipmentDetail(): void {
  const root = document.querySelector<HTMLElement>('[data-main-equip-detail]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const dataEl = document.getElementById('main-equip-detail-data');
  if (!dataEl) return;

  let payload: MainEquipDetailPayload | null = null;
  try {
    payload = JSON.parse(dataEl.textContent || 'null') as MainEquipDetailPayload | null;
  } catch {
    return;
  }
  if (!payload || !payload.byRarity) return;

  const heroCapsule = root.querySelector<HTMLElement>('[data-main-hero-icon] .capsule');
  const variantIdEl = root.querySelector<HTMLElement>('[data-main-variant-id]');
  const itemLinkEl = root.querySelector<HTMLAnchorElement>('[data-main-item-link]');
  const heroRarityEl = root.querySelector<HTMLElement>('[data-main-hero-rarity]');

  const rarityBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-main-rarity]'));
  const mainValEl = root.querySelector<HTMLElement>('[data-main-attr-val]');
  const subValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-main-sub-val]'));
  const studyRange = root.querySelector<HTMLInputElement>('[data-main-study-range]');
  const studyOut = root.querySelector<HTMLElement>('[data-main-study-out]');
  const decomposeRows = Array.from(root.querySelectorAll<HTMLElement>('[data-main-decompose-row]'));
  const mainMatrixCells = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-main-matrix-main]'),
  );
  const subMatrixCells = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-main-matrix-sub]'),
  );
  const addendaFilterBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-addenda-filter]'),
  );
  const addendaRows = Array.from(root.querySelectorAll<HTMLTableRowElement>('[data-addenda-row]'));

  const applyAddendaFilter = (mode: string) => {
    const pityOnly = mode === 'pity';
    for (const btn of addendaFilterBtns) {
      const on = btn.dataset.addendaFilter === mode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }
    for (const row of addendaRows) {
      row.hidden = pityOnly && row.dataset.inPity !== '1';
    }
  };

  for (const btn of addendaFilterBtns) {
    btn.addEventListener('click', () => {
      applyAddendaFilter(btn.dataset.addendaFilter || 'all');
    });
  }

  const validRarities = new Set(payload.rarities);
  const validStudies = new Set(payload.studyLevels);
  const fallbackStudyLabel = studyOut?.dataset.studyLabel || '研读等级';

  let activeRarity = payload.defaultRarity;
  let activeStudy = studyRange ? Number(studyRange.value) || 0 : 0;

  // Read initial state from URL query params (?r=3&study=5)
  const params = new URLSearchParams(window.location.search);
  const qR = Number(params.get('r'));
  const qStudy = params.has('study') ? Number(params.get('study')) : NaN;

  if (Number.isFinite(qR) && validRarities.has(qR)) activeRarity = qR;
  if (Number.isFinite(qStudy) && validStudies.has(qStudy)) activeStudy = qStudy;

  if (!payload.byRarity[String(activeRarity)]) {
    activeRarity = payload.defaultRarity;
  }

  const updateUrl = () => {
    if (!window.history?.replaceState) return;
    const nextParams = new URLSearchParams(window.location.search);
    if (activeRarity === payload!.defaultRarity) {
      nextParams.delete('r');
    } else {
      nextParams.set('r', String(activeRarity));
    }
    const qs = nextParams.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState(null, '', nextUrl);
  };

  const formatStudyOut = (lv: number) => {
    const ui = window.__wikiI18n?.ui;
    const label = ui?.studyLevelLabel || fallbackStudyLabel;
    return `${label} ${lv}`;
  };

  const syncSliderFill = () => {
    if (!studyRange) return;
    const min = Number(studyRange.min);
    const max = Number(studyRange.max);
    const pct = max > min ? ((activeStudy - min) / (max - min)) * 100 : 100;
    studyRange.value = String(activeStudy);
    studyRange.style.setProperty('--fill', `${pct}%`);
  };

  const render = (syncQuery: boolean) => {
    const rareData = payload!.byRarity[String(activeRarity)];
    if (!rareData) return;

    // 1. Hero rarity capsule frame
    if (heroCapsule) {
      heroCapsule.classList.remove('cap-1', 'cap-2', 'cap-3', 'cap-4', 'cap-5');
      heroCapsule.classList.add(`cap-${Math.min(5, Math.max(1, activeRarity))}`);
    }

    // 2. Hero ID, Item link & Rarity tag
    if (variantIdEl) variantIdEl.textContent = String(rareData.id);
    if (itemLinkEl) {
      itemLinkEl.href =
        activeRarity === payload!.defaultRarity
          ? `${payload!.itemHrefBase}${payload!.defaultItemId}/`
          : `${payload!.itemHrefBase}${payload!.defaultItemId}/?r=${activeRarity}`;
    }
    if (heroRarityEl) {
      heroRarityEl.textContent = '★'.repeat(activeRarity);
      heroRarityEl.classList.remove('r-1', 'r-2', 'r-3', 'r-4', 'r-5');
      heroRarityEl.classList.add(`r-${activeRarity}`);
    }

    // 3. Rarity toggle pills
    for (const btn of rarityBtns) {
      const on = Number(btn.dataset.mainRarity) === activeRarity;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }

    // 4. Main attribute
    if (mainValEl) mainValEl.textContent = rareData.mainValue || '—';

    // 5. Sub attributes (slider + values)
    syncSliderFill();
    if (studyOut) studyOut.textContent = formatStudyOut(activeStudy);
    const subVals = rareData.subByStudy[String(activeStudy)] ?? [];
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

    // 7. Highlight active cells in unified rarity × study matrix
    for (const cell of mainMatrixCells) {
      const on = Number(cell.dataset.r) === activeRarity;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
    }
    for (const cell of subMatrixCells) {
      const on =
        Number(cell.dataset.r) === activeRarity && Number(cell.dataset.study) === activeStudy;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
    }

    if (syncQuery) updateUrl();
  };

  for (const btn of rarityBtns) {
    btn.addEventListener('click', () => {
      const r = Number(btn.dataset.mainRarity);
      if (validRarities.has(r) && payload!.byRarity[String(r)]) {
        activeRarity = r;
        render(true);
      }
    });
  }

  studyRange?.addEventListener('input', () => {
    const nextStudy = Number(studyRange.value);
    if (Number.isFinite(nextStudy)) {
      activeStudy = nextStudy;
      render(false);
    }
  });

  for (const cell of mainMatrixCells) {
    cell.addEventListener('click', () => {
      const r = Number(cell.dataset.r);
      if (validRarities.has(r) && payload!.byRarity[String(r)]) {
        activeRarity = r;
        render(true);
      }
    });
  }

  for (const cell of subMatrixCells) {
    cell.addEventListener('click', () => {
      const r = Number(cell.dataset.r);
      const study = Number(cell.dataset.study);
      if (validRarities.has(r) && payload!.byRarity[String(r)]) {
        activeRarity = r;
      }
      if (validStudies.has(study)) {
        activeStudy = study;
      }
      render(true);
    });
  }

  window.addEventListener('wiki:langchange', () => {
    if (studyOut) studyOut.textContent = formatStudyOut(activeStudy);
  });

  render(false);
}

initMainEquipmentDetail();
