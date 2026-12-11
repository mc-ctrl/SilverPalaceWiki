interface StatLevelRow {
  level: number;
  values: string[];
}

interface StatTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

interface StatSliderPayload {
  levels: StatLevelRow[];
  tiers: StatTierRange[] | null;
  tierValues: Record<string, Record<string, string[]>> | null;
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
    const levelMap = new Map(levels.map((row) => [row.level, row]));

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

    const getValues = (levelVal: string | number, tier: number | null): string[] | null => {
      const row = levelMap.get(Number(levelVal));
      if (!row) return null;
      if (tierValues && tier != null) {
        const byTier = tierValues[String(tier)];
        const exact = byTier && byTier[String(levelVal)];
        if (exact) return exact;
      }
      return row.values;
    };

    const render = (levelVal: string | number) => {
      const tier = tierRange && tiers ? tiers[Number(tierRange.value)].tier : null;
      const values = getValues(levelVal, tier);
      if (!values) return;
      out.textContent = formatOut(Number(levelVal), tier);
      values.forEach((v, ri) => {
        const cell = document.getElementById(`${uid}-val-${ri}`);
        if (cell) cell.textContent = v == null ? '—' : v;
      });
    };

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
  }
}

initStatSliders();
