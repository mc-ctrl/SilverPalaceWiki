import type { Locale } from '../data/i18n';
import { EQUIPMENT_STRINGS } from '../data/equipmentStrings';
import {
  computeMainDecompose,
  computeRefineUpgradeCost,
  equipNumLocale,
  formatEquipAttrValue,
  formatEquipInteger,
  formatEquipProbability,
  parseMainEquipState,
  scaleEquipSubAttr,
  serializeMainEquipQuery,
  type DecomposeBaseItem,
  type EquipAttrFormat,
  type EquipDisplayMode,
} from '../data/equipmentCalc';

interface MainEquipRarityData {
  id: number;
  mainRaw: number;
  subBaseRaw: number[];
  decomposeBase: DecomposeBaseItem[];
}

interface MainEquipDetailPayload {
  key: string;
  defaultItemId: number;
  defaultRarity: number;
  rarities: number[];
  studyLevels: number[];
  mainFormat: EquipAttrFormat;
  subFormats: EquipAttrFormat[];
  studyScales: Record<string, number>;
  studyCost: {
    costMoneyPerUnit: number;
    maxLevel: number;
  };
  enchantRecycle: {
    costItemId: number;
    costItemCount: number;
    recycleRate: number;
  };
  hotelSource: {
    rarity: number;
    tierNames: Record<string, string>;
  } | null;
  itemHrefBase: string;
  byRarity: Record<string, MainEquipRarityData>;
}

function currentLang(): Locale {
  return (
    window.__wikiI18n?.lang ||
    (document.documentElement.dataset.lang as Locale) ||
    'zh'
  );
}

function flashHighlight(el: HTMLElement): void {
  el.classList.remove('is-jump-highlight');
  void el.offsetWidth;
  el.classList.add('is-jump-highlight');
  window.setTimeout(() => {
    el.classList.remove('is-jump-highlight');
  }, 1800);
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
  const modeSwitch = root.querySelector<HTMLButtonElement>('[data-main-mode-switch]');
  const modeNoteEl = root.querySelector<HTMLElement>('[data-main-mode-note]');
  const mainValEl = root.querySelector<HTMLElement>('[data-main-attr-val]');
  const subValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-main-sub-val]'));
  const studyRange = root.querySelector<HTMLInputElement>('[data-main-study-range]');
  const studyOut = root.querySelector<HTMLElement>('[data-main-study-out]');
  const studyCostTextEl = root.querySelector<HTMLElement>('[data-main-study-cost-text]');
  const decomposeRows = Array.from(root.querySelectorAll<HTMLElement>('[data-main-decompose-row]'));
  const addendaNInput = root.querySelector<HTMLInputElement>('[data-addenda-n-input]');
  const addendaNDec = root.querySelector<HTMLButtonElement>('[data-addenda-n-dec]');
  const addendaNInc = root.querySelector<HTMLButtonElement>('[data-addenda-n-inc]');
  const addendaNNote = root.querySelector<HTMLElement>('[data-addenda-n-note]');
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
  const addendaProbCells = Array.from(root.querySelectorAll<HTMLElement>('[data-addenda-prob]'));
  const addendaRangeSpans = Array.from(
    root.querySelectorAll<HTMLElement>('[data-addenda-range-base]'),
  );
  const triggerValSpans = Array.from(root.querySelectorAll<HTMLElement>('[data-trigger-raw]'));

  const hotelMatchCard = root.querySelector<HTMLElement>('[data-main-hotel-match]');
  const hotelNon5Box = root.querySelector<HTMLElement>('[data-main-hotel-non5]');
  const hotelNon5Title = root.querySelector<HTMLElement>('[data-main-hotel-non5-title]');
  const hotelNon5Hint = root.querySelector<HTMLElement>('[data-main-hotel-non5-hint]');
  const jumpRarity5Btn = root.querySelector<HTMLButtonElement>('[data-jump-rarity-5]');
  const loreDetails = document.getElementById('eq-lore-details') as HTMLDetailsElement | null;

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
  const defaults = {
    rarity: payload.defaultRarity,
    study: payload.studyLevels[0] ?? 0,
  };

  const initialState = parseMainEquipState(window.location.search, defaults, {
    rarities: validRarities,
    studies: validStudies,
    hasVariant: (r) => Boolean(payload!.byRarity[String(r)]),
  });

  let activeRarity = initialState.rarity;
  let activeStudy = initialState.study;
  let displayMode: EquipDisplayMode = 'panel';
  let addendaCount = 0;

  const fallbackStudyLabel = studyOut?.dataset.studyLabel || '研读等级';

  const updateUrl = () => {
    if (!window.history?.replaceState) return;
    const nextParams = serializeMainEquipQuery(
      window.location.search,
      { rarity: activeRarity, study: activeStudy },
      defaults,
    );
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

  const clampAddendaN = (raw: number): number => {
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return Math.min(999, Math.floor(raw));
  };

  const render = (syncQuery: boolean) => {
    const rareData = payload!.byRarity[String(activeRarity)];
    if (!rareData) return;

    const lang = currentLang();
    const nLoc = equipNumLocale(lang);
    const s = EQUIPMENT_STRINGS[lang] ?? EQUIPMENT_STRINGS.en;

    // 1. Hero rarity capsule frame
    if (heroCapsule) {
      heroCapsule.classList.remove('cap-1', 'cap-2', 'cap-3', 'cap-4', 'cap-5');
      heroCapsule.classList.add(`cap-${Math.min(5, Math.max(1, activeRarity))}`);
    }

    // 2. Hero ID, Item link (B2: preserve r & study across roundtrip) & Rarity tag
    if (variantIdEl) variantIdEl.textContent = String(rareData.id);
    if (itemLinkEl) {
      const qs = serializeMainEquipQuery(
        '',
        { rarity: activeRarity, study: activeStudy },
        defaults,
      ).toString();
      itemLinkEl.href = `${payload!.itemHrefBase}${payload!.defaultItemId}/${qs ? `?${qs}` : ''}`;
    }
    if (heroRarityEl) {
      heroRarityEl.textContent = '★'.repeat(activeRarity);
      heroRarityEl.classList.remove('r-1', 'r-2', 'r-3', 'r-4', 'r-5');
      heroRarityEl.classList.add(`r-${activeRarity}`);
    }

    // 3. Rarity toggle pills & localized aria-labels
    for (const btn of rarityBtns) {
      const r = Number(btn.dataset.mainRarity);
      const on = r === activeRarity;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
      if (Number.isFinite(r)) {
        btn.setAttribute('aria-label', s.rarityAriaFmt.replace('{r}', String(r)));
      }
    }

    // 4. Display mode switch (B1)
    if (modeSwitch) {
      modeSwitch.setAttribute('aria-checked', String(displayMode === 'exact'));
      modeSwitch.setAttribute('aria-label', s.displayModeToggleAria);
    }
    if (modeNoteEl) {
      modeNoteEl.textContent =
        displayMode === 'exact' ? s.displayModeExactNote : s.displayModePanelNote;
    }

    // 5. Main attribute
    if (mainValEl) {
      mainValEl.textContent = formatEquipAttrValue(
        rareData.mainRaw,
        payload!.mainFormat,
        nLoc,
        displayMode,
      );
    }

    // 6. Sub attributes (slider + values + C1 cost summary)
    syncSliderFill();
    if (studyOut) studyOut.textContent = formatStudyOut(activeStudy);
    const activeScale = payload!.studyScales[String(activeStudy)] ?? 10000;
    subValEls.forEach((cell, idx) => {
      const base = rareData.subBaseRaw[idx];
      const fmt = payload!.subFormats[idx] ?? 'flat';
      cell.textContent =
        base != null
          ? formatEquipAttrValue(scaleEquipSubAttr(base, activeScale), fmt, nLoc, displayMode)
          : '—';
    });

    if (studyCostTextEl) {
      const maxLv = payload!.studyCost.maxLevel;
      const unitCost = payload!.studyCost.costMoneyPerUnit;
      const maxMoneyStr = formatEquipInteger(
        computeRefineUpgradeCost(maxLv, unitCost).totalMoney,
        nLoc,
      );
      const maxPart = s.refineCostMaxRefFmt
        .replace(/\{max\}/g, String(maxLv))
        .replace('{money}', maxMoneyStr);
      if (activeStudy <= 0) {
        const perStep = s.refineCostPerStepFmt.replace(
          '{money}',
          formatEquipInteger(unitCost, nLoc),
        );
        studyCostTextEl.textContent = `${perStep} ${maxPart}`;
      } else {
        const cost = computeRefineUpgradeCost(activeStudy, unitCost);
        const curStr = s.refineCostTotalFmt
          .replace('{lv}', String(activeStudy))
          .replace('{units}', String(cost.unitsNeeded))
          .replace('{money}', formatEquipInteger(cost.totalMoney, nLoc));
        studyCostTextEl.textContent = activeStudy < maxLv ? `${curStr} ${maxPart}` : curStr;
      }
    }

    // 7. A2 Dynamic decompose item counts + breakdown + N addenda refund
    if (addendaNInput) {
      addendaNInput.value = String(addendaCount);
      addendaNInput.setAttribute('aria-label', s.decomposeAddendaCountAria);
    }
    if (addendaNDec) addendaNDec.setAttribute('aria-label', s.decomposeAddendaMinusAria);
    if (addendaNInc) addendaNInc.setAttribute('aria-label', s.decomposeAddendaPlusAria);

    const decRows = computeMainDecompose(
      rareData.decomposeBase,
      activeStudy,
      addendaCount,
      payload!.enchantRecycle,
    );
    decomposeRows.forEach((rowEl, idx) => {
      const dec = decRows[idx];
      if (!dec) return;
      const countEl = rowEl.querySelector<HTMLElement>('.item-link-count');
      if (countEl) {
        countEl.textContent = `× ${formatEquipInteger(dec.total, nLoc)}`;
      }
      const bdEl = rowEl.querySelector<HTMLElement>('[data-main-decompose-breakdown]');
      if (bdEl) {
        bdEl.textContent = '';
        const basePart = document.createElement('span');
        basePart.className = 'eq-decompose-part';
        basePart.textContent = s.decomposeBasePartFmt.replace(
          '{n}',
          formatEquipInteger(dec.base, nLoc),
        );
        bdEl.appendChild(basePart);
        if (dec.growthBonus > 0) {
          const studyPart = document.createElement('span');
          studyPart.className = 'eq-decompose-part eq-decompose-part--bonus';
          studyPart.textContent = s.decomposeStudyPartFmt.replace(
            '{n}',
            formatEquipInteger(dec.growthBonus, nLoc),
          );
          bdEl.appendChild(studyPart);
        }
        if (dec.addendaBonus > 0) {
          const addPart = document.createElement('span');
          addPart.className = 'eq-decompose-part eq-decompose-part--bonus';
          addPart.textContent = s.decomposeAddendaPartFmt.replace(
            '{n}',
            formatEquipInteger(dec.addendaBonus, nLoc),
          );
          bdEl.appendChild(addPart);
        }
      }
    });

    if (addendaNNote) {
      const pct = Math.round(payload!.enchantRecycle.recycleRate / 100);
      if (addendaCount <= 0) {
        addendaNNote.textContent = s.decomposeAddendaUnincludedNote.replace('{pct}', String(pct));
      } else {
        const bonus = Math.ceil(
          (addendaCount *
            payload!.enchantRecycle.costItemCount *
            payload!.enchantRecycle.recycleRate) /
            10000,
        );
        addendaNNote.textContent = s.decomposeAddendaFormulaNoteFmt
          .replace(/\{n\}/g, formatEquipInteger(addendaCount, nLoc))
          .replace('{cost}', formatEquipInteger(payload!.enchantRecycle.costItemCount, nLoc))
          .replace('{pct}', String(pct))
          .replace('{bonus}', formatEquipInteger(bonus, nLoc));
      }
    }

    // 8. B6 Exact 5★ Hotel source binding
    if (payload!.hotelSource && hotelMatchCard && hotelNon5Box) {
      const isMatch = activeRarity === payload!.hotelSource.rarity;
      hotelMatchCard.hidden = !isMatch;
      hotelNon5Box.hidden = isMatch;
      if (!isMatch) {
        const tierName =
          payload!.hotelSource.tierNames[lang] ||
          payload!.hotelSource.tierNames.zh ||
          '';
        if (hotelNon5Title) {
          hotelNon5Title.textContent = s.hotelNon5StarNoticeFmt.replace(
            '{r}',
            String(activeRarity),
          );
        }
        if (hotelNon5Hint) {
          hotelNon5Hint.textContent = s.hotelAvailableAt5StarHintFmt.replace('{tier}', tierName);
        }
      }
    }

    // 9. Re-format & highlight unified rarity × study matrix (B1 + B6 + C2 aria-label)
    for (const cell of mainMatrixCells) {
      const r = Number(cell.dataset.r);
      const rData = payload!.byRarity[String(r)];
      const valStr =
        rData != null
          ? formatEquipAttrValue(rData.mainRaw, payload!.mainFormat, nLoc, displayMode)
          : '—';
      cell.textContent = valStr;
      const on = r === activeRarity;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
      cell.setAttribute(
        'aria-label',
        s.mainAttrMatrixCellAriaFmt.replace('{r}', String(r)).replace('{val}', valStr),
      );
    }

    const subFmt0 = payload!.subFormats[0] ?? 'flat';
    for (const cell of subMatrixCells) {
      const r = Number(cell.dataset.r);
      const study = Number(cell.dataset.study);
      const rData = payload!.byRarity[String(r)];
      const scale = payload!.studyScales[String(study)] ?? 10000;
      const base = rData?.subBaseRaw[0];
      const valStr =
        base != null
          ? formatEquipAttrValue(scaleEquipSubAttr(base, scale), subFmt0, nLoc, displayMode)
          : '—';
      cell.textContent = valStr;
      const on = r === activeRarity && study === activeStudy;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
      cell.setAttribute(
        'aria-label',
        s.mainStudyMatrixCellAriaFmt
          .replace('{r}', String(r))
          .replace('{study}', String(study))
          .replace('{val}', valStr),
      );
    }

    // 10. B6 Re-format Addenda conditional probabilities, Stage-1→Max values & backstory trigger values by numLocale
    for (const cell of addendaProbCells) {
      const prob = Number(cell.dataset.addendaProb);
      if (Number.isFinite(prob)) {
        cell.textContent = formatEquipProbability(prob, nLoc);
      }
    }
    for (const span of addendaRangeSpans) {
      const baseRaw = Number(span.dataset.addendaRangeBase);
      const fmt = (span.dataset.addendaRangeFmt as EquipAttrFormat) || 'flat';
      if (!Number.isFinite(baseRaw)) continue;
      const baseStr = formatEquipAttrValue(baseRaw, fmt, nLoc, displayMode);
      const maxRawAttr = span.dataset.addendaRangeMax;
      if (maxRawAttr != null && maxRawAttr !== '') {
        const maxStr = formatEquipAttrValue(Number(maxRawAttr), fmt, nLoc, displayMode);
        span.textContent = `${baseStr} → ${maxStr}`;
      } else {
        span.textContent = baseStr;
      }
    }
    for (const span of triggerValSpans) {
      const raw = Number(span.dataset.triggerRaw);
      const fmt = (span.dataset.triggerFmt as EquipAttrFormat) || 'flat';
      if (Number.isFinite(raw)) {
        span.textContent = `+${formatEquipAttrValue(raw, fmt, nLoc, 'panel')}`;
      }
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

  jumpRarity5Btn?.addEventListener('click', () => {
    const targetR = payload!.hotelSource?.rarity ?? 5;
    if (validRarities.has(targetR) && payload!.byRarity[String(targetR)]) {
      activeRarity = targetR;
      render(true);
    }
  });

  modeSwitch?.addEventListener('click', () => {
    displayMode = displayMode === 'panel' ? 'exact' : 'panel';
    render(false);
  });

  studyRange?.addEventListener('input', () => {
    const nextStudy = Number(studyRange.value);
    if (Number.isFinite(nextStudy) && validStudies.has(nextStudy)) {
      activeStudy = nextStudy;
      render(false);
    }
  });
  studyRange?.addEventListener('change', () => {
    const nextStudy = Number(studyRange.value);
    if (Number.isFinite(nextStudy) && validStudies.has(nextStudy)) {
      activeStudy = nextStudy;
      render(true);
    }
  });

  // A2 Historical Addenda count N controls (transient; never writes URL)
  addendaNInput?.addEventListener('input', () => {
    addendaCount = clampAddendaN(Number(addendaNInput.value));
    render(false);
  });
  addendaNDec?.addEventListener('click', () => {
    addendaCount = clampAddendaN(addendaCount - 1);
    render(false);
  });
  addendaNInc?.addEventListener('click', () => {
    addendaCount = clampAddendaN(addendaCount + 1);
    render(false);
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

  // B7 + C2 Bidirectional jump: Addenda row -> Episode card (auto-expand <details>) & Trigger -> Addenda row
  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-jump-episode]')) {
    link.addEventListener('click', (e) => {
      const ep = link.dataset.jumpEpisode;
      if (!ep) return;
      if (loreDetails) loreDetails.open = true;
      const target = document.getElementById(`eq-backstory-ep-${ep}`);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        flashHighlight(target);
      }
    });
  }

  for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-jump-enchant]')) {
    btn.addEventListener('click', () => {
      const encId = btn.dataset.jumpEnchant;
      if (!encId) return;
      const targetRow = root.querySelector<HTMLTableRowElement>(
        `tr[data-enchant-id="${encId}"]`,
      );
      if (!targetRow) return;
      if (targetRow.hidden) {
        applyAddendaFilter('all');
      }
      targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      flashHighlight(targetRow);
    });
  }

  const openLoreIfHash = () => {
    if (
      loreDetails &&
      (window.location.hash === '#eq-lore' ||
        window.location.hash.startsWith('#eq-backstory-ep-'))
    ) {
      loreDetails.open = true;
    }
  };
  root.querySelector<HTMLAnchorElement>('a[href="#eq-lore"]')?.addEventListener('click', () => {
    if (loreDetails) loreDetails.open = true;
  });
  window.addEventListener('hashchange', openLoreIfHash);
  openLoreIfHash();

  window.addEventListener('wiki:langchange', () => {
    render(false);
  });

  render(false);
}

initMainEquipmentDetail();
