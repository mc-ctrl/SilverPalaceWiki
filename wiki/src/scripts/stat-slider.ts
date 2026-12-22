type StatCellValue = number | string;
type StatFormat = 'flat' | 'percent' | null;

interface StatLevelRow {
  level: number;
  values: StatCellValue[];
}

interface StatTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

interface StatSliderPayload {
  levels: StatLevelRow[];
  tiers: StatTierRange[] | null;
  tierValues: Record<string, Record<string, StatCellValue[]>> | null;
  formats?: StatFormat[];
  numeric?: boolean;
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

function formatNumericStat(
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
    return new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(Math.floor(value + 1e-9));
  }
  const rounded = Math.round(value * 10000) / 10000;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(rounded);
}

function initStatSliders(): void {
  const rootEls = document.querySelectorAll<HTMLElement>('[data-stat-slider]');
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
    if (!payload || !Array.isArray(payload.levels) || payload.levels.length === 0) continue;

    const levels = payload.levels;
    const tiers = Array.isArray(payload.tiers) ? payload.tiers : null;
    const tierValues =
      payload.tierValues && typeof payload.tierValues === 'object' ? payload.tierValues : null;
    const formats: StatFormat[] = Array.isArray(payload.formats) ? payload.formats : [];
    const levelMap = new Map(levels.map((row) => [row.level, row]));
    const modeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-stat-mode]'));
    let mode: 'panel' | 'exact' = 'panel';

    const formatOut = (level: number, tier: number | null) => {
      const ui = window.__wikiI18n?.ui as Record<string, string> | undefined;
      const lvKey = root.getAttribute('data-level-i18n');
      const tierKey = root.getAttribute('data-tier-i18n');
      const levelLabel = (lvKey && ui?.[lvKey]) || root.getAttribute('data-level') || '';
      const tierLabel = (tierKey && ui?.[tierKey]) || root.getAttribute('data-tier') || '';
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

    const getValues = (levelVal: string | number, tier: number | null): StatCellValue[] | null => {
      const row = levelMap.get(Number(levelVal));
      if (!row) return null;
      if (tierValues && tier != null) {
        const byTier = tierValues[String(tier)];
        const exact = byTier && byTier[String(levelVal)];
        if (exact) return exact;
      }
      return row.values;
    };

    const renderFallbackTable = (locale: string) => {
      const cells = root.querySelectorAll<HTMLElement>('[data-stat-cell-raw]');
      for (const cell of cells) {
        const raw = Number(cell.dataset.statCellRaw);
        if (!Number.isFinite(raw)) continue;
        const fmt = (cell.dataset.statCellFmt as StatFormat) || 'flat';
        cell.textContent = formatNumericStat(raw, fmt, mode, locale);
      }
    };

    const render = (levelVal: string | number) => {
      const tier = tierRange && tiers ? tiers[Number(tierRange.value)].tier : null;
      const values = getValues(levelVal, tier);
      if (!values) return;
      const locale = currentNumLocale();
      out.textContent = formatOut(Number(levelVal), tier);
      values.forEach((v, ri) => {
        const cell = document.getElementById(`${uid}-val-${ri}`);
        if (!cell) return;
        if (v == null) {
          cell.textContent = '—';
        } else if (typeof v === 'number') {
          cell.textContent = formatNumericStat(v, formats[ri] ?? 'flat', mode, locale);
        } else {
          cell.textContent = v;
        }
      });
      renderFallbackTable(locale);
    };

    for (const btn of modeButtons) {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.statMode === 'exact' ? 'exact' : 'panel';
        if (nextMode === mode) return;
        mode = nextMode;
        for (const other of modeButtons) {
          const active = other.dataset.statMode === mode;
          other.classList.toggle('active', active);
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        render(levelRange.value);
      });
    }

    levelRange.addEventListener('input', () => {
      render(levelRange.value);
      fillPct(levelRange);
    });

    if (tierRange && tiers) {
      tierRange.addEventListener('input', () => {
        const range = tiers[Number(tierRange.value)];
        if (!range) return;
        levelRange.min = String(range.minLevel);
        levelRange.max = String(range.maxLevel);
        let lv = Number(levelRange.value);
        if (lv < range.minLevel) lv = range.minLevel;
        else if (lv > range.maxLevel) lv = range.maxLevel;
        levelRange.value = String(lv);
        render(lv);
        fillPct(levelRange);
        fillPct(tierRange);
      });
    }
    window.addEventListener('wiki:langchange', () => {
      render(levelRange.value);
    });
    // 首次启动按当前实际语言重格式化（如 URL 带 ?lang=de 时立即本地化小数点与千分位）
    render(levelRange.value);
  }
}

initStatSliders();
