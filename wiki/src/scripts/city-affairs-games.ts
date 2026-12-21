import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

interface BalatroLocaleBundle {
  jokers: Record<string, { name: string; html: string; plain: string }>;
  tarots: Record<string, { name: string; html: string; plain: string }>;
  planets: Record<string, { name: string; html: string; plain: string }>;
  buffs: Record<string, { name: string; html: string; plain: string }>;
  hands: Record<string, { name: string; html: string }>;
  editions: Record<string, { name: string; html: string }>;
}

interface CoffeeLocaleBundle {
  beans: Record<string, string>;
  addins: Record<string, string>;
  orders: Array<{ id: number; html: string; plain: string; search: string }>;
}

interface PerilousLocaleBundle {
  barrages: Array<{ id: number; isRed: boolean; text: string; search: string }>;
}

const balatroCache = new Map<Locale, Promise<BalatroLocaleBundle>>();
const coffeeCache = new Map<Locale, Promise<CoffeeLocaleBundle>>();
const perilousCache = new Map<Locale, Promise<PerilousLocaleBundle>>();

function currentLang(): Locale {
  return window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh';
}

function fetchBalatroLocale(lang: Locale): Promise<BalatroLocaleBundle> {
  let req = balatroCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.cityAffairsBalatro[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch cityAffairsBalatro (${res.status}): ${url}`);
        return res.json() as Promise<BalatroLocaleBundle>;
      })
      .catch((err) => {
        if (balatroCache.get(lang) === req) balatroCache.delete(lang);
        throw err;
      });
    balatroCache.set(lang, req);
  }
  return req;
}

function fetchCoffeeLocale(lang: Locale): Promise<CoffeeLocaleBundle> {
  let req = coffeeCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.cityAffairsCoffee[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch cityAffairsCoffee (${res.status}): ${url}`);
        return res.json() as Promise<CoffeeLocaleBundle>;
      })
      .catch((err) => {
        if (coffeeCache.get(lang) === req) coffeeCache.delete(lang);
        throw err;
      });
    coffeeCache.set(lang, req);
  }
  return req;
}

function fetchPerilousLocale(lang: Locale): Promise<PerilousLocaleBundle> {
  let req = perilousCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.cityAffairsPerilous[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch cityAffairsPerilous (${res.status}): ${url}`);
        return res.json() as Promise<PerilousLocaleBundle>;
      })
      .catch((err) => {
        if (perilousCache.get(lang) === req) perilousCache.delete(lang);
        throw err;
      });
    perilousCache.set(lang, req);
  }
  return req;
}

function flashElement(root: HTMLElement, el: HTMLElement): void {
  root.querySelectorAll('.ca-anchor-flash').forEach((n) => n.classList.remove('ca-anchor-flash'));
  el.classList.add('ca-anchor-flash');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function initScarletGambit(): void {
  const root = document.getElementById('ca-sg-root');
  if (!root) return;

  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-tab-btn]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-sg-panel]'));
  const editionBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-edition-btn]'));
  const qualityBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-quality]'));
  const unlockSelect = document.getElementById('ca-sg-unlock') as HTMLSelectElement | null;
  const searchInput = document.getElementById('ca-sg-q') as HTMLInputElement | null;
  const countEl = document.getElementById('ca-sg-count');
  const emptyEl = document.getElementById('ca-sg-empty');
  const jokerCards = Array.from(root.querySelectorAll<HTMLElement>('[data-sg-joker]'));

  const handSlider = document.getElementById('ca-sg-hand-lv') as HTMLInputElement | null;
  const handLvVal = document.getElementById('ca-sg-hand-lv-val');
  const handRows = Array.from(root.querySelectorAll<HTMLElement>('[data-sg-hand]'));

  let activeQuality = '';
  let activeEdition = 0;
  let activeLang: Locale = 'zh';
  let seq = 0;

  const setTab = (tab: string) => {
    tabBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.sgTabBtn === tab));
    panels.forEach((p) => {
      p.hidden = p.dataset.sgPanel !== tab;
    });
  };

  const applyJokerFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const unlockKind = unlockSelect?.value || '';
    let shown = 0;
    for (const card of jokerCards) {
      const okQlt = !activeQuality || card.dataset.quality === activeQuality;
      const okUnl = !unlockKind || card.dataset.unlock === unlockKind;
      const okTxt = !q || (card.dataset.search || '').includes(q);
      const visible = okQlt && okUnl && okTxt;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (countEl) countEl.textContent = `${shown} / ${jokerCards.length}`;
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  const applyEditionPrices = (edIdx: number) => {
    activeEdition = edIdx;
    editionBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.sgEditionBtn) === edIdx));
    for (const card of jokerCards) {
      const buys = (card.dataset.buyPrices || '').split(',');
      const sells = (card.dataset.sellPrices || '').split(',');
      const buyEl = card.querySelector<HTMLElement>('[data-sg-buy]');
      const sellEl = card.querySelector<HTMLElement>('[data-sg-sell]');
      if (buyEl) buyEl.textContent = buys[edIdx] ?? buys[0] ?? '0';
      if (sellEl) sellEl.textContent = sells[edIdx] ?? sells[0] ?? '0';
    }
  };

  const updateHandLevels = () => {
    const lv = Math.max(1, Math.min(20, Number(handSlider?.value || 1)));
    if (handLvVal) handLvVal.textContent = `Lv.${lv}`;
    for (const row of handRows) {
      const bs = Number(row.dataset.baseScore || 0);
      const br = Number(row.dataset.baseRate || 0);
      const gs = Number(row.dataset.growthScore || 0);
      const gr = Number(row.dataset.growthRate || 0);
      const chipsEl = row.querySelector<HTMLElement>('[data-hand-chips]');
      const multEl = row.querySelector<HTMLElement>('[data-hand-mult]');
      if (chipsEl) chipsEl.textContent = String(bs + (lv - 1) * gs);
      if (multEl) multEl.textContent = String(br + (lv - 1) * gr);
    }
  };

  const handleHash = () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    if (['jokers', 'consumables', 'decks', 'sojourn'].includes(hash)) {
      setTab(hash);
      return;
    }
    if (hash.startsWith('joker-')) {
      setTab('jokers');
      const target = document.getElementById(hash);
      if (target) {
        if (target.hidden) {
          activeQuality = '';
          qualityBtns.forEach((b) => b.classList.toggle('is-active', !b.dataset.sgQuality));
          if (unlockSelect) unlockSelect.value = '';
          if (searchInput) searchInput.value = '';
          applyJokerFilter();
        }
        flashElement(root, target);
      }
      return;
    }
    if (
      hash.startsWith('tarot-') ||
      hash.startsWith('planet-') ||
      hash.startsWith('buff-') ||
      hash.startsWith('hand-')
    ) {
      setTab('consumables');
      const target = document.getElementById(hash);
      if (target) flashElement(root, target);
      return;
    }
    if (hash.startsWith('deck-')) {
      setTab('decks');
      const target = document.getElementById(hash);
      if (target) flashElement(root, target);
      return;
    }
    if (hash.startsWith('sojourn-')) {
      setTab('sojourn');
      const target = document.getElementById(hash);
      if (target) flashElement(root, target);
    }
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang) return;
    const mySeq = ++seq;
    try {
      const bundle = await fetchBalatroLocale(lang);
      if (mySeq !== seq) return;
      for (const card of jokerCards) {
        const id = card.dataset.sgJoker || '';
        const row = bundle.jokers[id];
        if (!row) continue;
        const nameEl = card.querySelector<HTMLElement>('[data-sg-name]');
        const descEl = card.querySelector<HTMLElement>('[data-sg-desc]');
        if (nameEl) nameEl.textContent = row.name;
        if (descEl) descEl.innerHTML = row.html;
        card.dataset.search = `${id} ${row.name} ${row.plain}`.toLowerCase();
      }
      root.querySelectorAll<HTMLElement>('[data-sg-tarot]').forEach((card) => {
        const row = bundle.tarots[card.dataset.sgTarot || ''];
        if (!row) return;
        const n = card.querySelector<HTMLElement>('[data-sg-name]');
        const d = card.querySelector<HTMLElement>('[data-sg-desc]');
        if (n) n.textContent = row.name;
        if (d) d.innerHTML = row.html;
      });
      root.querySelectorAll<HTMLElement>('[data-sg-planet]').forEach((card) => {
        const row = bundle.planets[card.dataset.sgPlanet || ''];
        if (!row) return;
        const n = card.querySelector<HTMLElement>('[data-sg-name]');
        const d = card.querySelector<HTMLElement>('[data-sg-desc]');
        if (n) n.textContent = row.name;
        if (d) d.innerHTML = row.html;
      });
      root.querySelectorAll<HTMLElement>('[data-sg-buff]').forEach((card) => {
        const row = bundle.buffs[card.dataset.sgBuff || ''];
        if (!row) return;
        const n = card.querySelector<HTMLElement>('[data-sg-name]');
        const d = card.querySelector<HTMLElement>('[data-sg-desc]');
        if (n) n.textContent = row.name;
        if (d) d.innerHTML = row.html;
      });
      handRows.forEach((row) => {
        const data = bundle.hands[row.dataset.sgHand || ''];
        if (!data) return;
        const n = row.querySelector<HTMLElement>('[data-sg-name]');
        const d = row.querySelector<HTMLElement>('[data-sg-desc]');
        if (n) n.textContent = data.name;
        if (d) d.innerHTML = data.html;
      });
      root.querySelectorAll<HTMLElement>('[data-sg-edition]').forEach((card) => {
        const data = bundle.editions[card.dataset.sgEdition || ''];
        if (!data) return;
        const n = card.querySelector<HTMLElement>('[data-sg-name]');
        const d = card.querySelector<HTMLElement>('[data-sg-desc]');
        if (n) n.textContent = data.name;
        if (d) d.innerHTML = data.html;
      });
      editionBtns.forEach((btn) => {
        const data = bundle.editions[btn.dataset.sgEditionBtn || ''];
        if (data) btn.textContent = data.name;
      });
      activeLang = lang;
      applyJokerFilter();
    } catch (err) {
      console.error('[city-affairs-balatro] locale load failed:', lang, err);
    }
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.sgTabBtn || 'jokers';
      setTab(tab);
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${tab}`);
    });
  });

  editionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyEditionPrices(Number(btn.dataset.sgEditionBtn || 0));
    });
  });

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeQuality = btn.dataset.sgQuality || '';
      qualityBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyJokerFilter();
    });
  });

  unlockSelect?.addEventListener('change', applyJokerFilter);
  searchInput?.addEventListener('input', applyJokerFilter);
  handSlider?.addEventListener('input', updateHandLevels);
  window.addEventListener('hashchange', handleHash);

  applyEditionPrices(activeEdition);
  updateHandLevels();
  applyJokerFilter();
  handleHash();

  const initLang = currentLang();
  if (initLang !== 'zh') {
    void applyLocale(initLang);
  }
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}

export function initCoffeehouse(): void {
  const root = document.getElementById('ca-coffee-root');
  if (!root) return;

  const beanSelect = document.getElementById('ca-coffee-bean') as HTMLSelectElement | null;
  const cupSelect = document.getElementById('ca-coffee-cup') as HTMLSelectElement | null;
  const searchInput = document.getElementById('ca-coffee-q') as HTMLInputElement | null;
  const countEl = document.getElementById('ca-coffee-count');
  const orderCards = Array.from(root.querySelectorAll<HTMLElement>('[data-coffee-order-id]'));

  let activeLang: Locale = 'zh';
  let seq = 0;

  const applyFilter = () => {
    const bean = beanSelect?.value || '';
    const cup = cupSelect?.value || '';
    const q = (searchInput?.value || '').trim().toLowerCase();
    let shown = 0;
    for (const card of orderCards) {
      const okBean = !bean || card.dataset.bean === bean;
      const okCup = !cup || card.dataset.cup === cup;
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okBean && okCup && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (countEl) countEl.textContent = `${shown} / ${orderCards.length}`;
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang) return;
    const mySeq = ++seq;
    try {
      const bundle = await fetchCoffeeLocale(lang);
      if (mySeq !== seq) return;
      const byId = new Map(bundle.orders.map((o) => [String(o.id), o]));
      for (const card of orderCards) {
        const entry = byId.get(card.dataset.coffeeOrderId || '');
        if (!entry) continue;
        const descEl = card.querySelector<HTMLElement>('[data-order-desc]');
        if (descEl) descEl.innerHTML = entry.html;
        card.querySelectorAll<HTMLElement>('[data-order-bean]').forEach((el) => {
          const nm = bundle.beans[el.dataset.orderBean || ''];
          if (nm) el.textContent = nm;
        });
        card.querySelectorAll<HTMLElement>('[data-order-addin]').forEach((el) => {
          const nm = bundle.addins[el.dataset.orderAddin || ''];
          if (nm) el.textContent = nm;
        });
        card.dataset.search = entry.search;
      }
      activeLang = lang;
      applyFilter();
    } catch (err) {
      console.error('[city-affairs-coffee] locale load failed:', lang, err);
    }
  };

  beanSelect?.addEventListener('change', applyFilter);
  cupSelect?.addEventListener('change', applyFilter);
  searchInput?.addEventListener('input', applyFilter);

  const hash = window.location.hash.replace(/^#/, '');
  if (hash) {
    const target = document.getElementById(hash);
    if (target) flashElement(root, target);
  }

  applyFilter();
  const initLang = currentLang();
  if (initLang !== 'zh') {
    void applyLocale(initLang);
  }
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}

export function initCoffeeStageDetail(): void {
  const root = document.getElementById('ca-coffee-detail-root');
  if (!root) return;

  // 1. Peak Hours 50-tier score calculator
  const calc = document.getElementById('ca-coffee-endless-calc');
  const slider = document.getElementById('ca-coffee-score-slider') as HTMLInputElement | null;
  const scoreValEl = document.getElementById('ca-coffee-score-val');
  const boxesValEl = document.getElementById('ca-coffee-boxes-val');
  const staminaValEl = document.getElementById('ca-coffee-stamina-val');
  const coinsValEl = document.getElementById('ca-coffee-coins-val');
  const presetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-coffee-score-preset]'));
  const fmtNum = (n: number) => new Intl.NumberFormat('en-US').format(n);

  if (calc && slider) {
    const replayCost = Number(calc.dataset.replayCost || 2);
    const replayCoins = Number(calc.dataset.replayCoins || 2000);
    const updateCalc = () => {
      const score = Math.max(0, Math.min(25000, Number(slider.value || 0)));
      const boxes = Math.min(50, Math.floor(score / 500));
      if (scoreValEl) scoreValEl.textContent = fmtNum(score);
      if (boxesValEl) boxesValEl.textContent = `${boxes} / 50`;
      if (staminaValEl) staminaValEl.textContent = fmtNum(boxes * replayCost);
      if (coinsValEl) coinsValEl.textContent = fmtNum(boxes * replayCoins);
      presetBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.coffeeScorePreset) === score));
    };
    slider.addEventListener('input', updateCalc);
    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        slider.value = btn.dataset.coffeeScorePreset || '10000';
        updateCalc();
      });
    });
    updateCalc();
  }

  // 2. Lazy-hydrate Peak Hours 3-phase order pools on non-zh locales
  const orderCards = Array.from(root.querySelectorAll<HTMLElement>('[data-coffee-order-id]'));
  if (orderCards.length > 0) {
    let activeLang: Locale = 'zh';
    let seq = 0;
    const applyLocale = async (lang: Locale) => {
      if (lang === activeLang) return;
      const mySeq = ++seq;
      try {
        const bundle = await fetchCoffeeLocale(lang);
        if (mySeq !== seq) return;
        const byId = new Map(bundle.orders.map((o) => [String(o.id), o]));
        for (const card of orderCards) {
          const entry = byId.get(card.dataset.coffeeOrderId || '');
          if (!entry) continue;
          const descEl = card.querySelector<HTMLElement>('[data-order-desc]');
          if (descEl) descEl.innerHTML = entry.html;
          card.querySelectorAll<HTMLElement>('[data-order-bean]').forEach((el) => {
            const nm = bundle.beans[el.dataset.orderBean || ''];
            if (nm) el.textContent = nm;
          });
          card.querySelectorAll<HTMLElement>('[data-order-addin]').forEach((el) => {
            const nm = bundle.addins[el.dataset.orderAddin || ''];
            if (nm) el.textContent = nm;
          });
        }
        activeLang = lang;
      } catch (err) {
        console.error('[city-affairs-coffee-detail] locale load failed:', lang, err);
      }
    };
    const initLang = currentLang();
    if (initLang !== 'zh') void applyLocale(initLang);
    window.addEventListener('wiki:langchange', () => {
      void applyLocale(currentLang());
    });
  }
}

export function initEquestrianTrackDetail(): void {
  const root = document.getElementById('ca-eq-detail-root');
  if (!root) return;

  // 1. SVG Track Legend Filter
  const svgBox = root.querySelector<HTMLElement>('[data-eq-svg-box]');
  if (svgBox) {
    const legendBtns = Array.from(svgBox.querySelectorAll<HTMLButtonElement>('[data-track-legend]'));
    const markers = Array.from(svgBox.querySelectorAll<SVGGElement>('[data-svg-item-type]'));
    const applyHighlight = (typeId: string) => {
      legendBtns.forEach((b) => b.classList.toggle('is-active', (b.dataset.trackLegend || '') === typeId));
      markers.forEach((m) => {
        const match = !typeId || m.dataset.svgItemType === typeId;
        m.classList.toggle('is-dimmed', !match);
        m.classList.toggle('is-focused', Boolean(typeId && match));
      });
    };
    legendBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyHighlight(btn.dataset.trackLegend || '');
      });
    });
  }

  // 2. Official 4-View Map Gallery Switcher
  const gallery = root.querySelector<HTMLElement>('[data-eq-gallery]');
  const mainImg = document.getElementById('ca-eq-gallery-main') as HTMLImageElement | null;
  if (gallery && mainImg) {
    const btns = Array.from(gallery.querySelectorAll<HTMLButtonElement>('[data-eq-gallery-btn]'));
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.eqGalleryBtn || '';
        const url = btn.dataset.eqGalleryUrl || '';
        if (!url) return;
        mainImg.src = url;
        mainImg.dataset.lightboxSrc = url;
        btns.forEach((b) => b.classList.toggle('is-active', b.dataset.eqGalleryBtn === key));
      });
    });
  }
}

export function initPerilous(): void {
  const root = document.getElementById('ca-perilous-root');
  if (!root) return;

  const targetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-perilous-target]'));
  const dangerBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-perilous-danger]'));
  const regionSelect = document.getElementById('ca-perilous-region') as HTMLSelectElement | null;
  const spotRows = Array.from(root.querySelectorAll<HTMLElement>('[data-spot-row]'));
  const spotCountEl = document.getElementById('ca-perilous-spot-count');
  const profileRows = Array.from(root.querySelectorAll<HTMLElement>('[data-profile-row]'));
  const profileCountEl = document.getElementById('ca-perilous-profile-count');

  const barrageKindBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-barrage-kind]'));
  const barrageInput = document.getElementById('ca-perilous-barrage-q') as HTMLInputElement | null;
  const barrageCountEl = document.getElementById('ca-perilous-barrage-count');
  const barrageChips = Array.from(root.querySelectorAll<HTMLElement>('[data-perilous-barrage-id]'));

  let selectedTarget = '';
  let selectedDanger = '';
  let selectedBarrageKind = '';
  let activeLang: Locale = 'zh';
  let seq = 0;

  const applyFilter = () => {
    const reg = regionSelect?.value || '';
    let shownSpots = 0;
    for (const row of spotRows) {
      const okT = !selectedTarget || row.dataset.target === selectedTarget;
      const okR = !reg || row.dataset.region === reg;
      const vis = okT && okR;
      row.hidden = !vis;
      if (vis) shownSpots += 1;
    }
    if (spotCountEl) spotCountEl.textContent = `${shownSpots} / ${spotRows.length}`;

    let shownProfiles = 0;
    for (const row of profileRows) {
      const okT = !selectedTarget || row.dataset.target === selectedTarget;
      const okD = !selectedDanger || row.dataset.danger === selectedDanger;
      const vis = okT && okD;
      row.hidden = !vis;
      if (vis) shownProfiles += 1;
    }
    if (profileCountEl) profileCountEl.textContent = `${shownProfiles} / ${profileRows.length}`;
  };

  const applyBarrageFilter = () => {
    const q = (barrageInput?.value || '').trim().toLowerCase();
    let shown = 0;
    for (const chip of barrageChips) {
      const okK = !selectedBarrageKind || chip.dataset.kind === selectedBarrageKind;
      const okQ = !q || (chip.dataset.search || '').includes(q);
      const vis = okK && okQ;
      chip.hidden = !vis;
      if (vis) shown += 1;
    }
    if (barrageCountEl) barrageCountEl.textContent = `${shown} / ${barrageChips.length}`;
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang || barrageChips.length === 0) return;
    const mySeq = ++seq;
    try {
      const bundle = await fetchPerilousLocale(lang);
      if (mySeq !== seq) return;
      const byId = new Map(bundle.barrages.map((b) => [String(b.id), b]));
      for (const chip of barrageChips) {
        const entry = byId.get(chip.dataset.perilousBarrageId || '');
        if (!entry) continue;
        const txtEl = chip.querySelector<HTMLElement>('[data-barrage-text]');
        if (txtEl) txtEl.textContent = entry.text;
        chip.dataset.search = entry.search;
      }
      activeLang = lang;
      applyBarrageFilter();
    } catch (err) {
      console.error('[city-affairs-perilous] locale load failed:', lang, err);
    }
  };

  targetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTarget = btn.dataset.perilousTarget || '';
      targetBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyFilter();
    });
  });

  dangerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDanger = btn.dataset.perilousDanger || '';
      dangerBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyFilter();
    });
  });

  barrageKindBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBarrageKind = btn.dataset.barrageKind || '';
      barrageKindBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyBarrageFilter();
    });
  });

  regionSelect?.addEventListener('change', applyFilter);
  barrageInput?.addEventListener('input', applyBarrageFilter);

  const focusHash = () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const target = document.getElementById(hash);
    if (target) flashElement(root, target);
  };
  window.addEventListener('hashchange', focusHash);

  applyFilter();
  applyBarrageFilter();
  focusHash();

  const initLang = currentLang();
  if (initLang !== 'zh') void applyLocale(initLang);
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}
