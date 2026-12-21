import type { Locale } from '../data/i18n';

interface CalcDifficulty {
  entryId: number;
  tierId: number;
  difficulty: number;
  recLv: number;
  maxWl: number;
  exp: number;
  seals: number;
  score: number;
}

interface CalcStrings {
  runsUnit: string;
  doneLabel: string;
  wlWarning: string;
  singleRunGain: string;
  expandAll: string;
  collapseAll: string;
}

interface CalcPayload {
  bpMaxLevel: number;
  bpExpPerLevel: number;
  weeklyMax: number;
  talentTotalCost: number;
  difficulties: CalcDifficulty[];
  strings: Record<Locale, CalcStrings>;
}

function getLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function initHotelRewards(): void {
  const dataEl = document.getElementById('hotel-calc-data');
  if (!dataEl) return;
  const payload = JSON.parse(dataEl.textContent || '{}') as CalcPayload;
  const strOf = (): CalcStrings => payload.strings[getLang()] || payload.strings.zh;

  // 1. BattlePass 1-30 table toggle
  const bpBtn = document.getElementById('hotel-bp-toggle') as HTMLButtonElement | null;
  const bpWrap = document.getElementById('hotel-bp-table-wrap');
  const syncBpBtnLabel = () => {
    if (!bpBtn || !bpWrap) return;
    const s = strOf();
    const expanded = !bpWrap.hidden;
    bpBtn.setAttribute('aria-expanded', String(expanded));
    const span = bpBtn.querySelector('span');
    if (span) span.textContent = expanded ? s.collapseAll : s.expandAll;
  };
  if (bpBtn && bpWrap) {
    bpBtn.addEventListener('click', () => {
      bpWrap.hidden = !bpWrap.hidden;
      syncBpBtnLabel();
    });
  }

  // 2. Weekly Credits World-Level Bracket Tabs
  const weeklyTabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-weekly-tab]'));
  const weeklyPanels = Array.from(document.querySelectorAll<HTMLElement>('[data-weekly-panel]'));
  for (const btn of weeklyTabBtns) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.weeklyTab;
      if (!target) return;
      for (const b of weeklyTabBtns) {
        const on = b.dataset.weeklyTab === target;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      }
      for (const panel of weeklyPanels) {
        panel.hidden = panel.dataset.weeklyPanel !== target;
      }
    });
  }

  // 3. Run-Count Calculator
  const diffSel = document.getElementById('hcalc-diff') as HTMLSelectElement | null;
  const wlInput = document.getElementById('hcalc-wl') as HTMLInputElement | null;
  const wkInput = document.getElementById('hcalc-weekly') as HTMLInputElement | null;
  const bpInput = document.getElementById('hcalc-bp') as HTMLInputElement | null;
  const sealInput = document.getElementById('hcalc-seals') as HTMLInputElement | null;
  const gainEl = document.getElementById('hcalc-gain');
  const warnEl = document.getElementById('hcalc-wl-warn');
  const outWeekly = document.getElementById('hcalc-out-weekly');
  const outBp = document.getElementById('hcalc-out-bp');
  const outTalent = document.getElementById('hcalc-out-talent');

  if (
    diffSel &&
    wlInput &&
    wkInput &&
    bpInput &&
    sealInput &&
    gainEl &&
    warnEl &&
    outWeekly &&
    outBp &&
    outTalent
  ) {
    const diffById = new Map<number, CalcDifficulty>(
      payload.difficulties.map((d) => [d.entryId, d]),
    );

    const fmtRuns = (remaining: number, perRun: number, s: CalcStrings): string => {
      if (remaining <= 0) return s.doneLabel;
      if (perRun <= 0) return '—';
      const n = Math.ceil(remaining / perRun);
      return `${n} ${s.runsUnit}`;
    };

    const recalc = () => {
      const s = strOf();
      const d = diffById.get(Number(diffSel.value)) ?? payload.difficulties[payload.difficulties.length - 1];
      if (!d) return;

      const wl = Math.max(1, Math.min(11, Number(wlInput.value) || 1));
      const curWeekly = Math.max(0, Math.min(payload.weeklyMax, Number(wkInput.value) || 0));
      const curBpLv = Math.max(0, Math.min(payload.bpMaxLevel, Number(bpInput.value) || 0));
      const curSeals = Math.max(0, Math.min(payload.talentTotalCost, Number(sealInput.value) || 0));

      gainEl.textContent = s.singleRunGain
        .replace('{exp}', String(d.exp))
        .replace('{seals}', String(d.seals))
        .replace('{score}', String(d.score));

      if (wl > d.maxWl) {
        warnEl.textContent = s.wlWarning
          .replace('{wl}', String(wl))
          .replace('{max}', String(d.maxWl));
        warnEl.hidden = false;
      } else {
        warnEl.hidden = true;
      }

      const remWeekly = payload.weeklyMax - curWeekly;
      const remBpExp = (payload.bpMaxLevel - curBpLv) * payload.bpExpPerLevel;
      const remSeals = payload.talentTotalCost - curSeals;

      outWeekly.textContent = fmtRuns(remWeekly, d.score, s);
      outBp.textContent = fmtRuns(remBpExp, d.exp, s);
      outTalent.textContent = fmtRuns(remSeals, d.seals, s);
    };

    diffSel.addEventListener('change', recalc);
    wlInput.addEventListener('input', recalc);
    wkInput.addEventListener('input', recalc);
    bpInput.addEventListener('input', recalc);
    sealInput.addEventListener('input', recalc);

    window.addEventListener('wiki:langchange', () => {
      syncBpBtnLabel();
      recalc();
    });

    recalc();
  }
}

initHotelRewards();
