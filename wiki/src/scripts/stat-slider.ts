function resolveNearestSliderLevel(levels: readonly number[], targetLevel: number): number | null {
  if (levels.length === 0) return null;
  if (levels.includes(targetLevel)) return targetLevel;
  let best = levels[0];
  let bestDist = Math.abs(levels[0] - targetLevel);
  for (let i = 1; i < levels.length; i += 1) {
    const d = Math.abs(levels[i] - targetLevel);
    if (d < bestDist || (d === bestDist && levels[i] < best)) {
      best = levels[i];
      bestDist = d;
    }
  }
  return best;
}

export type StatCellValue = number | string | null;
export type StatFormat = 'flat' | 'percent' | null;

export interface StatLevelRow {
  level: number;
  values: StatCellValue[];
}

export interface StatTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

export interface StatSliderPayload {
  levels: StatLevelRow[];
  tiers: StatTierRange[] | null;
  tierValues: Record<string, Record<string, StatCellValue[]>> | null;
  formats?: StatFormat[];
  numeric?: boolean;
}

export interface StatSliderElement extends HTMLElement {
  __updateStatSlider?: (nextPayload: StatSliderPayload) => void;
}

const NUM_LOCALES: Record<string, string> = {
  zh: 'zh-CN',
  en: 'en-US',
  ko: 'ko-KR',
  zhtw: 'zh-TW',
  ja: 'ja-JP',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  id: 'id-ID',
  pt: 'pt-BR',
  ru: 'ru-RU',
  th: 'th-TH',
};

function currentNumLocale(): string {
  const lang = window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh';
  return NUM_LOCALES[lang] || 'en-US';
}

export function formatNumericStat(
  value: number,
  format: StatFormat,
  mode: 'panel' | 'exact',
  locale: string,
): string {
  if (format === 'percent') {
    return new Intl.NumberFormat(locale, {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: mode === 'exact' ? 4 : 2,
    }).format(value / 10000);
  }
  if (mode === 'panel') {
    // 向零截断（带 1e-9 浮点微偏保护），与引擎 FSPFixedPoint 一致
    const eps = value >= 0 ? 1e-9 : -1e-9;
    return new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(Math.trunc(value + eps));
  }
  const rounded = Math.round(value * 10000) / 10000;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(rounded);
}

/**
 * 纯函数滑块状态模型（供浏览器控制器与 Node 单元测试共用）：
 * - 支持变体切换时重建 levelMap、同步上下界并保持当前等级与精度模式；
 * - 目标成长表缺中间等级时自动吸附至最近有效离散等级；无有效等级时显式返回清空数组（全 null），绝不残留旧值。
 */
export interface StatSliderModelState {
  levels: StatLevelRow[];
  sortedLevels: number[];
  levelMap: Map<number, StatLevelRow>;
  tiers: StatTierRange[] | null;
  tierValues: Record<string, Record<string, StatCellValue[]>> | null;
  formats: StatFormat[];
  minLevel: number;
  maxLevel: number;
  currentLevel: number;
  mode: 'panel' | 'exact';
}

export function createStatSliderModel(
  payload: StatSliderPayload,
  initialLevel?: number,
  initialMode: 'panel' | 'exact' = 'panel',
): StatSliderModelState {
  const levels = Array.isArray(payload.levels) ? payload.levels : [];
  const levelMap = new Map<number, StatLevelRow>();
  for (const row of levels) {
    levelMap.set(row.level, row);
  }
  const sortedLevels = [...levelMap.keys()].sort((a, b) => a - b);
  const minLevel = sortedLevels[0] ?? 1;
  const maxLevel = sortedLevels[sortedLevels.length - 1] ?? minLevel;
  const requested = initialLevel != null ? initialLevel : maxLevel;
  const snapped = resolveNearestSliderLevel(sortedLevels, requested);
  return {
    levels,
    sortedLevels,
    levelMap,
    tiers: Array.isArray(payload.tiers) ? payload.tiers : null,
    tierValues:
      payload.tierValues && typeof payload.tierValues === 'object' ? payload.tierValues : null,
    formats: Array.isArray(payload.formats) ? payload.formats : [],
    minLevel,
    maxLevel,
    currentLevel: snapped ?? requested,
    mode: initialMode,
  };
}

export function updateStatSliderModel(
  prev: StatSliderModelState,
  nextPayload: StatSliderPayload,
): StatSliderModelState {
  // 保持当前等级与精度模式不变；若目标表缺该级则就近吸附至有效离散等级
  return createStatSliderModel(nextPayload, prev.currentLevel, prev.mode);
}

export function resolveStatSliderRow(
  state: StatSliderModelState,
  requestedLevel: number,
  tier: number | null,
  rowCount: number,
): { effectiveLevel: number | null; values: StatCellValue[] } {
  if (state.sortedLevels.length === 0) {
    return {
      effectiveLevel: null,
      values: Array.from({ length: rowCount }, () => null),
    };
  }
  const snapped = resolveNearestSliderLevel(state.sortedLevels, requestedLevel);
  if (snapped == null) {
    return {
      effectiveLevel: null,
      values: Array.from({ length: rowCount }, () => null),
    };
  }
  const row = state.levelMap.get(snapped);
  if (!row) {
    return {
      effectiveLevel: null,
      values: Array.from({ length: rowCount }, () => null),
    };
  }
  if (state.tierValues && tier != null) {
    const byTier = state.tierValues[String(tier)];
    const exact = byTier && byTier[String(snapped)];
    if (exact) {
      return { effectiveLevel: snapped, values: exact };
    }
  }
  return { effectiveLevel: snapped, values: row.values };
}

function initStatSliders(): void {
  const rootEls = document.querySelectorAll<StatSliderElement>('[data-stat-slider]');
  for (const root of rootEls) {
    if (root.dataset.sliderBound === '1') continue;
    root.dataset.sliderBound = '1';

    const uid = root.getAttribute('data-id');
    const levelRange = uid ? (document.getElementById(`${uid}-level`) as HTMLInputElement | null) : null;
    const tierRange = uid ? (document.getElementById(`${uid}-tier`) as HTMLInputElement | null) : null;
    const out = uid ? document.getElementById(`${uid}-out`) : null;
    const dataEl = uid ? document.getElementById(`${uid}-data`) : null;
    if (!uid || !levelRange || !out || !dataEl) continue;

    let payload: StatSliderPayload | null = null;
    try {
      payload = JSON.parse(dataEl.textContent || 'null') as StatSliderPayload | null;
    } catch {
      continue;
    }
    if (!payload || !Array.isArray(payload.levels)) continue;

    const rowCount = root.querySelectorAll<HTMLElement>(`#${CSS.escape(`${uid}-table`)} tbody tr`).length;
    const modeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-stat-mode]'));
    let state = createStatSliderModel(payload, Number(levelRange.value), 'panel');

    const formatOut = (level: number | null, tier: number | null) => {
      const ui = window.__wikiI18n?.ui as Record<string, string> | undefined;
      const lvKey = root.getAttribute('data-level-i18n');
      const tierKey = root.getAttribute('data-tier-i18n');
      const levelLabel = (lvKey && ui?.[lvKey]) || root.getAttribute('data-level') || '';
      const tierLabel = (tierKey && ui?.[tierKey]) || root.getAttribute('data-tier') || '';
      if (level == null) return `${levelLabel} —`;
      let s = `${levelLabel} ${level}`;
      if (tierLabel && tier != null) s += ` · ${tierLabel} ${tier}`;
      return s;
    };

    const fillPct = (el: HTMLInputElement) => {
      const min = Number(el.min);
      const max = Number(el.max);
      if (max <= min) {
        el.style.setProperty('--fill', '100%');
        return;
      }
      el.style.setProperty('--fill', `${((Number(el.value) - min) / (max - min)) * 100}%`);
    };

    const renderFallbackTable = (locale: string) => {
      const cells = root.querySelectorAll<HTMLElement>('[data-stat-cell-raw]');
      for (const cell of cells) {
        const raw = Number(cell.dataset.statCellRaw);
        if (!Number.isFinite(raw)) continue;
        const fmt = (cell.dataset.statCellFmt as StatFormat) || 'flat';
        cell.textContent = formatNumericStat(raw, fmt, state.mode, locale);
      }
    };

    const render = (levelVal: string | number) => {
      const tier = tierRange && state.tiers ? state.tiers[Number(tierRange.value)]?.tier ?? null : null;
      const resolved = resolveStatSliderRow(state, Number(levelVal), tier, rowCount);
      const locale = currentNumLocale();

      if (resolved.effectiveLevel != null) {
        state.currentLevel = resolved.effectiveLevel;
        if (Number(levelRange.value) !== resolved.effectiveLevel) {
          levelRange.value = String(resolved.effectiveLevel);
          fillPct(levelRange);
        }
      }
      out.textContent = formatOut(resolved.effectiveLevel, tier);

      const totalCells = Math.max(rowCount, resolved.values.length);
      for (let ri = 0; ri < totalCells; ri += 1) {
        const cell = document.getElementById(`${uid}-val-${ri}`);
        if (!cell) continue;
        const v = resolved.values[ri];
        if (v == null) {
          cell.textContent = '—';
        } else if (typeof v === 'number') {
          cell.textContent = formatNumericStat(v, state.formats[ri] ?? 'flat', state.mode, locale);
        } else {
          cell.textContent = v;
        }
      }
      renderFallbackTable(locale);
    };

    const applyPayloadUpdate = (nextPayload: StatSliderPayload) => {
      state = updateStatSliderModel(state, nextPayload);
      levelRange.min = String(state.minLevel);
      levelRange.max = String(state.maxLevel);
      levelRange.disabled = state.sortedLevels.length === 0;
      levelRange.value = String(state.currentLevel);
      fillPct(levelRange);
      render(state.currentLevel);
    };

    root.__updateStatSlider = applyPayloadUpdate;
    root.addEventListener('wiki:slider-update', (ev) => {
      const nextPayload = (ev as CustomEvent<StatSliderPayload>).detail;
      if (nextPayload) applyPayloadUpdate(nextPayload);
    });

    for (const btn of modeButtons) {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.statMode === 'exact' ? 'exact' : 'panel';
        if (nextMode === state.mode) return;
        state.mode = nextMode;
        for (const other of modeButtons) {
          const active = other.dataset.statMode === state.mode;
          other.classList.toggle('active', active);
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        render(levelRange.value);
      });
    }

    levelRange.addEventListener('input', () => {
      state.currentLevel = Number(levelRange.value);
      render(levelRange.value);
      fillPct(levelRange);
    });

    if (tierRange && state.tiers) {
      tierRange.addEventListener('input', () => {
        const range = state.tiers?.[Number(tierRange.value)];
        if (!range) return;
        levelRange.min = String(range.minLevel);
        levelRange.max = String(range.maxLevel);
        let lv = Number(levelRange.value);
        if (lv < range.minLevel) lv = range.minLevel;
        else if (lv > range.maxLevel) lv = range.maxLevel;
        levelRange.value = String(lv);
        state.currentLevel = lv;
        render(lv);
        fillPct(levelRange);
        fillPct(tierRange);
      });
    }

    window.addEventListener('wiki:langchange', () => {
      render(levelRange.value);
    });

    render(levelRange.value);
  }
}

if (typeof document !== 'undefined') {
  initStatSliders();
}
