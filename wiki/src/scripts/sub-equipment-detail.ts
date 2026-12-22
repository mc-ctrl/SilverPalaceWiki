import type { Locale } from '../data/i18n';
import { EQUIPMENT_STRINGS } from '../data/equipmentStrings';
import {
  computeRefineUpgradeCost,
  computeSubDecompose,
  equipNumLocale,
  formatEquipAttrValue,
  formatEquipInteger,
  parseSubEquipState,
  scaleEquipSubAttr,
  serializeSubEquipQuery,
  type DecomposeBaseItem,
  type EquipAttrFormat,
  type EquipDisplayMode,
} from '../data/equipmentCalc';

interface SubEquipVariantData {
  id: number;
  mainRaw: number[];
}

interface SubEquipRarityData {
  subBaseRaw: number[];
  decomposeBase: DecomposeBaseItem[];
}

interface SubEquipDetailPayload {
  key: string;
  defaultItemId: number;
  defaultLevel: number;
  defaultRarity: number;
  levels: number[];
  rarities: number[];
  refineLevels: number[];
  mainFormats: EquipAttrFormat[];
  subFormats: EquipAttrFormat[];
  subHasRefine: boolean[];
  refineScales: Record<string, number>;
  refineCost: {
    costMoneyPerUnit: number;
    maxLevel: number;
  };
  itemHrefBase: string;
  variants: Record<string, SubEquipVariantData>;
  byRarity: Record<string, SubEquipRarityData>;
}

function currentLang(): Locale {
  return (
    window.__wikiI18n?.lang ||
    (document.documentElement.dataset.lang as Locale) ||
    'zh'
  );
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
  const modeSwitch = root.querySelector<HTMLButtonElement>('[data-eq-mode-switch]');
  const modeNoteEl = root.querySelector<HTMLElement>('[data-eq-mode-note]');
  const mainValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-main-val]'));
  const subValEls = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-sub-val]'));
  const refineRange = root.querySelector<HTMLInputElement>('[data-eq-refine-range]');
  const refineOut = root.querySelector<HTMLElement>('[data-eq-refine-out]');
  const refineCostTextEl = root.querySelector<HTMLElement>('[data-eq-refine-cost-text]');
  const decomposeRows = Array.from(root.querySelectorAll<HTMLElement>('[data-eq-decompose-row]'));
  const mainMatrixCells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-main-cell]'));
  const subMatrixCells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-eq-sub-cell]'));

  const validLevels = new Set(payload.levels);
  const validRarities = new Set(payload.rarities);
  const validRefines = new Set(payload.refineLevels);
  const defaults = {
    level: payload.defaultLevel,
    rarity: payload.defaultRarity,
    refine: payload.refineLevels[0] ?? 0,
  };

  const initialState = parseSubEquipState(window.location.search, defaults, {
    levels: validLevels,
    rarities: validRarities,
    refines: validRefines,
    hasVariant: (lv, r) => Boolean(payload!.variants[`${lv}-${r}`]),
  });

  let activeLevel = initialState.level;
  let activeRarity = initialState.rarity;
  let activeRefine = initialState.refine;
  let displayMode: EquipDisplayMode = 'panel';

  const fallbackRefineLabel = refineOut?.dataset.refineLabel || '精炼等级';

  const updateUrl = () => {
    if (!window.history?.replaceState) return;
    const nextParams = serializeSubEquipQuery(
      window.location.search,
      { level: activeLevel, rarity: activeRarity, refine: activeRefine },
      defaults,
    );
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

    const lang = currentLang();
    const nLoc = equipNumLocale(lang);
    const s = EQUIPMENT_STRINGS[lang] ?? EQUIPMENT_STRINGS.en;

    // 1. Hero rarity capsule frame
    if (heroCapsule) {
      heroCapsule.classList.remove('cap-1', 'cap-2', 'cap-3', 'cap-4', 'cap-5');
      heroCapsule.classList.add(`cap-${Math.min(5, Math.max(1, activeRarity))}`);
    }

    // 2. Hero ID, Item link (B2: preserve lv/r/refine across roundtrip), Level & Rarity tags
    if (variantIdEl) variantIdEl.textContent = String(variant.id);
    if (itemLinkEl) {
      const qs = serializeSubEquipQuery(
        '',
        { level: activeLevel, rarity: activeRarity, refine: activeRefine },
        defaults,
      ).toString();
      itemLinkEl.href = `${payload!.itemHrefBase}${payload!.defaultItemId}/${qs ? `?${qs}` : ''}`;
    }
    if (heroLevelEl) heroLevelEl.textContent = String(activeLevel);
    if (heroRarityEl) {
      heroRarityEl.textContent = '★'.repeat(activeRarity);
      heroRarityEl.classList.remove('r-1', 'r-2', 'r-3', 'r-4', 'r-5');
      heroRarityEl.classList.add(`r-${activeRarity}`);
    }

    // 3. Toggle pills active state & localized rarity aria-label
    for (const btn of levelBtns) {
      const on = Number(btn.dataset.eqLv) === activeLevel;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }
    for (const btn of rarityBtns) {
      const r = Number(btn.dataset.eqRarity);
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

    // 5. Main attributes
    mainValEls.forEach((cell, idx) => {
      const raw = variant.mainRaw[idx];
      const fmt = payload!.mainFormats[idx] ?? 'flat';
      cell.textContent =
        raw != null ? formatEquipAttrValue(raw, fmt, nLoc, displayMode) : '—';
    });

    // 6. Sub attributes (slider + values + C1 cost summary)
    syncSliderFill();
    if (refineOut) refineOut.textContent = formatRefineOut(activeRefine);
    const activeScale = payload!.refineScales[String(activeRefine)] ?? 10000;
    if (rareData) {
      subValEls.forEach((cell, idx) => {
        const base = rareData.subBaseRaw[idx];
        const fmt = payload!.subFormats[idx] ?? 'flat';
        const scaled =
          base != null
            ? payload!.subHasRefine[idx]
              ? scaleEquipSubAttr(base, activeScale)
              : base
            : null;
        cell.textContent =
          scaled != null ? formatEquipAttrValue(scaled, fmt, nLoc, displayMode) : '—';
      });

      // C1 Dynamic refine cost line
      if (refineCostTextEl) {
        const maxLv = payload!.refineCost.maxLevel;
        const unitCost = payload!.refineCost.costMoneyPerUnit;
        const maxMoneyStr = formatEquipInteger(
          computeRefineUpgradeCost(maxLv, unitCost).totalMoney,
          nLoc,
        );
        const maxPart = s.refineCostMaxRefFmt
          .replace(/\{max\}/g, String(maxLv))
          .replace('{money}', maxMoneyStr);
        if (activeRefine <= 0) {
          const perStep = s.refineCostPerStepFmt.replace(
            '{money}',
            formatEquipInteger(unitCost, nLoc),
          );
          refineCostTextEl.textContent = `${perStep} ${maxPart}`;
        } else {
          const cost = computeRefineUpgradeCost(activeRefine, unitCost);
          const curStr = s.refineCostTotalFmt
            .replace('{lv}', String(activeRefine))
            .replace('{units}', String(cost.unitsNeeded))
            .replace('{money}', formatEquipInteger(cost.totalMoney, nLoc));
          refineCostTextEl.textContent =
            activeRefine < maxLv ? `${curStr} ${maxPart}` : curStr;
        }
      }

      // 7. A2 Dynamic decompose item counts + breakdown badges
      const decRows = computeSubDecompose(rareData.decomposeBase, activeRefine);
      decomposeRows.forEach((rowEl, idx) => {
        const dec = decRows[idx];
        if (!dec) return;
        const countEl = rowEl.querySelector<HTMLElement>('.item-link-count');
        if (countEl) {
          countEl.textContent = `× ${formatEquipInteger(dec.total, nLoc)}`;
        }
        const bdEl = rowEl.querySelector<HTMLElement>('[data-eq-decompose-breakdown]');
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
            const bonusPart = document.createElement('span');
            bonusPart.className = 'eq-decompose-part eq-decompose-part--bonus';
            bonusPart.textContent = s.decomposeRefinePartFmt.replace(
              '{n}',
              formatEquipInteger(dec.growthBonus, nLoc),
            );
            bdEl.appendChild(bonusPart);
          }
        }
      });
    }

    // 8. Re-format & highlight both comparison matrices (B1 + B6 + C2 aria-label)
    const mainFmt0 = payload!.mainFormats[0] ?? 'flat';
    for (const cell of mainMatrixCells) {
      const lv = Number(cell.dataset.lv);
      const r = Number(cell.dataset.r);
      const v = payload!.variants[`${lv}-${r}`];
      const valStr =
        v && v.mainRaw[0] != null
          ? formatEquipAttrValue(v.mainRaw[0], mainFmt0, nLoc, displayMode)
          : '—';
      cell.textContent = valStr;
      const on = lv === activeLevel && r === activeRarity;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
      cell.setAttribute(
        'aria-label',
        s.subMainMatrixCellAriaFmt
          .replace('{lv}', String(lv))
          .replace('{r}', String(r))
          .replace('{val}', valStr),
      );
    }

    const subFmt0 = payload!.subFormats[0] ?? 'flat';
    const subHasRef0 = payload!.subHasRefine[0] ?? false;
    for (const cell of subMatrixCells) {
      const r = Number(cell.dataset.r);
      const ref = Number(cell.dataset.refine);
      const rData = payload!.byRarity[String(r)];
      const scale = payload!.refineScales[String(ref)] ?? 10000;
      const base = rData?.subBaseRaw[0];
      const scaled = base != null ? (subHasRef0 ? scaleEquipSubAttr(base, scale) : base) : null;
      const valStr =
        scaled != null ? formatEquipAttrValue(scaled, subFmt0, nLoc, displayMode) : '—';
      cell.textContent = valStr;
      const on = r === activeRarity && ref === activeRefine;
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
      cell.setAttribute(
        'aria-label',
        s.subRefineMatrixCellAriaFmt
          .replace('{r}', String(r))
          .replace('{ref}', String(ref))
          .replace('{val}', valStr),
      );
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

  modeSwitch?.addEventListener('click', () => {
    displayMode = displayMode === 'panel' ? 'exact' : 'panel';
    render(false);
  });

  // B2: input 即时刷新预览，change 提交时写 URL（不污染历史，归零删除旧 refine 参数）
  refineRange?.addEventListener('input', () => {
    const nextRefine = Number(refineRange.value);
    if (Number.isFinite(nextRefine) && validRefines.has(nextRefine)) {
      activeRefine = nextRefine;
      render(false);
    }
  });
  refineRange?.addEventListener('change', () => {
    const nextRefine = Number(refineRange.value);
    if (Number.isFinite(nextRefine) && validRefines.has(nextRefine)) {
      activeRefine = nextRefine;
      render(true);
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

  // Open collapsible lore section when user jumps to #eq-lore via quick nav
  const loreDetails = document.getElementById('eq-lore-details') as HTMLDetailsElement | null;
  const openLoreIfHash = () => {
    if (window.location.hash === '#eq-lore' && loreDetails) {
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

initSubEquipmentDetail();
