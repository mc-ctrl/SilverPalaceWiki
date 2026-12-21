interface SalonCalcData {
  estates: Array<{
    house_id: number;
    coins_per_min: number;
    securities_cost_per_min: number;
  }>;
  popularity_cum: Record<string, number>;
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

export function initCityAffairsSalons(): void {
  const root = document.getElementById('ca-salons-root');
  if (!root) return;

  const dataEl = document.getElementById('ca-salon-calc-data');
  let calcData: SalonCalcData | null = null;
  if (dataEl?.textContent) {
    try {
      calcData = JSON.parse(dataEl.textContent) as SalonCalcData;
    } catch {
      calcData = null;
    }
  }

  const estateChecks = Array.from(root.querySelectorAll<HTMLInputElement>('[data-calc-salon]'));
  const secIncomeInput = document.getElementById('ca-calc-sec-income') as HTMLInputElement | null;
  const targetPopSelect = document.getElementById('ca-calc-target-pop') as HTMLSelectElement | null;
  const includeFtCheck = document.getElementById('ca-calc-include-ft') as HTMLInputElement | null;

  const hourlyOut = document.getElementById('ca-calc-hourly');
  const dailyOut = document.getElementById('ca-calc-daily');
  const burnOut = document.getElementById('ca-calc-burn');
  const daysOut = document.getElementById('ca-calc-days');
  const statusEl = document.getElementById('ca-calc-status');

  const estateById = new Map((calcData?.estates ?? []).map((e) => [String(e.house_id), e]));

  const recalc = () => {
    if (!calcData) return;
    let coinsPerMin = 0;
    let secCostPerMin = 0;
    for (const chk of estateChecks) {
      if (!chk.checked) continue;
      const e = estateById.get(chk.dataset.calcSalon || '');
      if (!e) continue;
      coinsPerMin += e.coins_per_min;
      secCostPerMin += e.securities_cost_per_min;
    }

    const hourlyCoins = coinsPerMin * 60;
    const salonDailyCoins = hourlyCoins * 24;
    const includeFt = Boolean(includeFtCheck?.checked);
    const totalDailyCoins = salonDailyCoins + (includeFt ? 60000 : 0);
    const dailySecBurn = secCostPerMin * 1440;
    const dailySecIncome = Math.max(0, Number(secIncomeInput?.value || 0));
    const targetLv = targetPopSelect?.value || '10';
    const targetCoins = calcData.popularity_cum[targetLv] ?? 2000000;
    const daysUnit = daysOut?.dataset.daysUnit || 'd';

    if (hourlyOut) hourlyOut.textContent = fmtNum(hourlyCoins);
    if (dailyOut) dailyOut.textContent = fmtNum(totalDailyCoins);
    if (burnOut) burnOut.textContent = fmtNum(dailySecBurn);
    if (daysOut) {
      daysOut.textContent =
        totalDailyCoins > 0 ? `${Math.ceil(targetCoins / totalDailyCoins)} ${daysUnit}` : '∞';
    }

    if (statusEl) {
      const deficit = dailySecBurn - dailySecIncome;
      if (deficit > 0) {
        const tpl = statusEl.dataset.warnTpl || 'Deficit: {n}';
        statusEl.textContent = tpl.replace('{n}', fmtNum(deficit));
        statusEl.classList.add('is-warn');
        statusEl.classList.remove('is-ok');
      } else {
        statusEl.textContent = statusEl.dataset.okText || 'OK';
        statusEl.classList.add('is-ok');
        statusEl.classList.remove('is-warn');
      }
    }
  };

  const focusHash = () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const target = document.getElementById(hash);
    if (!target) return;
    root.querySelectorAll('.ca-anchor-flash').forEach((n) => n.classList.remove('ca-anchor-flash'));
    target.classList.add('ca-anchor-flash');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  estateChecks.forEach((chk) => chk.addEventListener('change', recalc));
  secIncomeInput?.addEventListener('input', recalc);
  targetPopSelect?.addEventListener('change', recalc);
  includeFtCheck?.addEventListener('change', recalc);
  window.addEventListener('wiki:langchange', () => {
    // Allow data-ta attributes to update before formatting text
    window.setTimeout(recalc, 0);
  });
  window.addEventListener('hashchange', focusHash);

  recalc();
  focusHash();
}
