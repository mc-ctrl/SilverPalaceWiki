import type { Locale } from '../data/i18n';
import { EQUIPMENT_STRINGS } from '../data/equipmentStrings';

interface ItemEquipVariantsPayload {
  kind: 'sub' | 'main';
  groupKey: string;
  canonicalId: number;
  defaultLevel: number | null;
  defaultRarity: number;
  levels: number[];
  rarities: number[];
  equipHrefBase: string;
  hotelSource?: {
    rarity: number;
    tierNames: Record<string, string>;
  } | null;
  variants: Record<string, number>;
}

function currentLang(): Locale {
  return (
    window.__wikiI18n?.lang ||
    (document.documentElement.dataset.lang as Locale) ||
    'zh'
  );
}

function initItemEquipDetail(): void {
  const root = document.querySelector<HTMLElement>('[data-item-equip-variants]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const dataEl = document.getElementById('item-equip-variants-data');
  if (!dataEl) return;

  let payload: ItemEquipVariantsPayload | null = null;
  try {
    payload = JSON.parse(dataEl.textContent || 'null') as ItemEquipVariantsPayload | null;
  } catch {
    return;
  }
  if (!payload || !payload.variants) return;

  const heroCapsule = document.querySelector<HTMLElement>('[data-item-hero-icon] .capsule');
  const heroIdEl = document.querySelector<HTMLElement>('[data-item-hero-id]');
  const tableIdEl = document.querySelector<HTMLElement>('[data-item-table-id]');
  const jumpCardEl = document.querySelector<HTMLAnchorElement>('[data-item-eq-jump]');
  const jumpLvEl = document.querySelector<HTMLElement>('[data-item-eq-jump-lv]');
  const jumpRareEl = document.querySelector<HTMLElement>('[data-item-eq-jump-r]');

  const hotelMatchEl = document.querySelector<HTMLElement>('[data-item-hotel-match]');
  const hotelNon5El = document.querySelector<HTMLElement>('[data-item-hotel-non5]');
  const hotelNon5Title = document.querySelector<HTMLElement>('[data-item-hotel-non5-title]');
  const hotelNon5Hint = document.querySelector<HTMLElement>('[data-item-hotel-non5-hint]');
  const hotelJump5Btn = document.querySelector<HTMLButtonElement>('[data-item-jump-rarity-5]');

  const levelBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-item-eq-lv]'));
  const rarityBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-item-eq-r]'));
  const matrixCells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-item-eq-cell]'));

  const validLevels = new Set(payload.levels);
  const validRarities = new Set(payload.rarities);

  let activeLevel = payload.defaultLevel;
  let activeRarity = payload.defaultRarity;

  const params = new URLSearchParams(window.location.search);
  const qLv = Number(params.get('lv'));
  const qR = Number(params.get('r'));

  // B2: Preserve refine / study param from incoming detail page for lossless roundtrip
  const growthParamKey = payload.kind === 'sub' ? 'refine' : 'study';
  const rawGrowth = params.get(growthParamKey);
  const preservedGrowth =
    rawGrowth !== null && /^\d+$/.test(rawGrowth) && Number(rawGrowth) > 0
      ? Number(rawGrowth)
      : null;

  if (payload.kind === 'sub' && Number.isFinite(qLv) && validLevels.has(qLv)) {
    activeLevel = qLv;
  }
  if (Number.isFinite(qR) && validRarities.has(qR)) {
    activeRarity = qR;
  }

  const keyFor = (lv: number | null, r: number): string =>
    payload!.kind === 'sub' ? `${lv}-${r}` : String(r);

  if (!(keyFor(activeLevel, activeRarity) in payload.variants)) {
    activeLevel = payload.defaultLevel;
    activeRarity = payload.defaultRarity;
  }

  const isDefaultState = (): boolean =>
    (payload!.kind === 'main' || activeLevel === payload!.defaultLevel) &&
    activeRarity === payload!.defaultRarity;

  const buildJumpHref = (): string => {
    const qs = new URLSearchParams();
    if (!isDefaultState()) {
      if (payload!.kind === 'sub' && activeLevel != null) {
        qs.set('lv', String(activeLevel));
      }
      qs.set('r', String(activeRarity));
    }
    if (preservedGrowth != null) {
      qs.set(growthParamKey, String(preservedGrowth));
    }
    const qStr = qs.toString();
    return qStr ? `${payload!.equipHrefBase}?${qStr}` : payload!.equipHrefBase;
  };

  const updateUrl = () => {
    if (!window.history?.replaceState) return;
    const nextParams = new URLSearchParams(window.location.search);
    if (isDefaultState()) {
      nextParams.delete('lv');
      nextParams.delete('r');
    } else {
      if (payload!.kind === 'sub' && activeLevel != null) {
        nextParams.set('lv', String(activeLevel));
      } else {
        nextParams.delete('lv');
      }
      nextParams.set('r', String(activeRarity));
    }
    if (preservedGrowth != null) {
      nextParams.set(growthParamKey, String(preservedGrowth));
    }
    const qs = nextParams.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState(null, '', nextUrl);
  };

  const syncHotelSource = () => {
    if (!payload?.hotelSource || !hotelMatchEl || !hotelNon5El) return;
    const isMatch = activeRarity === payload.hotelSource.rarity;
    hotelMatchEl.hidden = !isMatch;
    hotelNon5El.hidden = isMatch;
    if (!isMatch) {
      const lang = currentLang();
      const s = EQUIPMENT_STRINGS[lang] ?? EQUIPMENT_STRINGS.en;
      const tierName =
        payload.hotelSource.tierNames[lang] || payload.hotelSource.tierNames.zh || '';
      if (hotelNon5Title) {
        hotelNon5Title.textContent = s.hotelNon5StarNoticeFmt.replace('{r}', String(activeRarity));
      }
      if (hotelNon5Hint) {
        hotelNon5Hint.textContent = s.hotelAvailableAt5StarHintFmt.replace('{tier}', tierName);
      }
    }
  };

  const render = (syncQuery: boolean) => {
    const variantId = payload!.variants[keyFor(activeLevel, activeRarity)] ?? payload!.canonicalId;

    if (heroCapsule) {
      heroCapsule.classList.remove('cap-1', 'cap-2', 'cap-3', 'cap-4', 'cap-5');
      heroCapsule.classList.add(`cap-${Math.min(5, Math.max(1, activeRarity))}`);
    }

    if (heroIdEl) heroIdEl.textContent = String(variantId);
    if (tableIdEl) tableIdEl.textContent = String(variantId);
    if (jumpCardEl) jumpCardEl.href = buildJumpHref();

    if (jumpLvEl && activeLevel != null) {
      jumpLvEl.textContent = String(activeLevel);
    }

    if (jumpRareEl) {
      jumpRareEl.textContent = '★'.repeat(activeRarity);
      jumpRareEl.classList.remove('r-1', 'r-2', 'r-3', 'r-4', 'r-5');
      jumpRareEl.classList.add(`r-${activeRarity}`);
    }

    for (const btn of levelBtns) {
      const on = Number(btn.dataset.itemEqLv) === activeLevel;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }

    for (const btn of rarityBtns) {
      const on = Number(btn.dataset.itemEqR) === activeRarity;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }

    for (const cell of matrixCells) {
      const cellR = Number(cell.dataset.r);
      const cellLv = cell.dataset.lv ? Number(cell.dataset.lv) : null;
      const on =
        cellR === activeRarity && (payload!.kind === 'main' || cellLv === activeLevel);
      cell.classList.toggle('is-active', on);
      cell.setAttribute('aria-pressed', String(on));
    }

    syncHotelSource();

    if (syncQuery) updateUrl();
  };

  for (const btn of levelBtns) {
    btn.addEventListener('click', () => {
      const lv = Number(btn.dataset.itemEqLv);
      if (validLevels.has(lv) && keyFor(lv, activeRarity) in payload!.variants) {
        activeLevel = lv;
        render(true);
      }
    });
  }

  for (const btn of rarityBtns) {
    btn.addEventListener('click', () => {
      const r = Number(btn.dataset.itemEqR);
      if (validRarities.has(r) && keyFor(activeLevel, r) in payload!.variants) {
        activeRarity = r;
        render(true);
      }
    });
  }

  hotelJump5Btn?.addEventListener('click', () => {
    const targetR = payload!.hotelSource?.rarity ?? 5;
    if (validRarities.has(targetR) && keyFor(activeLevel, targetR) in payload!.variants) {
      activeRarity = targetR;
      render(true);
    }
  });

  for (const cell of matrixCells) {
    cell.addEventListener('click', () => {
      const r = Number(cell.dataset.r);
      const lv = cell.dataset.lv ? Number(cell.dataset.lv) : null;
      if (keyFor(lv, r) in payload!.variants) {
        activeLevel = lv;
        activeRarity = r;
        render(true);
      }
    });
  }

  window.addEventListener('wiki:langchange', () => {
    syncHotelSource();
  });

  render(false);
}

initItemEquipDetail();
