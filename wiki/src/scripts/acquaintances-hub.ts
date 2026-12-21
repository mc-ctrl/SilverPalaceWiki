type Gender = 'f' | 'm';
type HubTab = 'roster' | 'gifts' | 'gallery' | 'rules';

const GENDER_STORAGE_KEY = 'wiki-protagonist-gender';
const VALID_TABS: readonly HubTab[] = ['roster', 'gifts', 'gallery', 'rules'];

function readStoredGender(): Gender {
  try {
    const val = localStorage.getItem(GENDER_STORAGE_KEY);
    if (val === 'm' || val === 'f') return val;
  } catch {
    // ignore storage errors
  }
  return 'f';
}

function saveStoredGender(gender: Gender): void {
  try {
    localStorage.setItem(GENDER_STORAGE_KEY, gender);
  } catch {
    // ignore storage errors
  }
}

export function initAcquaintancesHub(): void {
  const root = document.getElementById('acq-hub');
  if (!root) return;

  // ------------------------------------------------------------------
  // 1. 4 Hash Tabs (#roster / #gifts / #gallery / #rules)
  // ------------------------------------------------------------------
  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-acq-tab]'));
  const tabPanels = Array.from(root.querySelectorAll<HTMLElement>('[data-acq-panel]'));

  const activateTab = (tab: HubTab, updateHash = false) => {
    for (const btn of tabBtns) {
      const on = btn.dataset.acqTab === tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (const panel of tabPanels) {
      panel.hidden = panel.dataset.acqPanel !== tab;
    }
    if (updateHash) {
      const nextHash = `#${tab}`;
      if (location.hash !== nextHash) {
        history.replaceState(null, '', nextHash);
      }
    }
  };

  const tabFromHash = (): HubTab => {
    const raw = location.hash.replace(/^#/, '') as HubTab;
    return VALID_TABS.includes(raw) ? raw : 'roster';
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.acqTab as HubTab | undefined;
      if (t && VALID_TABS.includes(t)) activateTab(t, true);
    });
  });

  window.addEventListener('hashchange', () => {
    activateTab(tabFromHash(), false);
  });
  activateTab(tabFromHash(), false);

  // ------------------------------------------------------------------
  // 2. Protagonist perspective sync (dual-perspective Memoir CGs)
  // ------------------------------------------------------------------
  const genderBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-bio-gender]'));
  const memoirImgs = Array.from(root.querySelectorAll<HTMLImageElement>('[data-bio-memoir-img]'));
  let currentGender: Gender = readStoredGender();

  const applyGender = (gender: Gender, persist = false) => {
    currentGender = gender;
    if (persist) saveStoredGender(gender);
    for (const btn of genderBtns) {
      const active = btn.dataset.bioGender === gender;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    for (const img of memoirImgs) {
      const nextSrc = gender === 'm' ? img.dataset.mSrc : img.dataset.fSrc;
      const nextFull = gender === 'm' ? img.dataset.mFull : img.dataset.fFull;
      if (nextSrc && img.getAttribute('src') !== nextSrc) {
        img.setAttribute('src', nextSrc);
      }
      const btn = img.closest<HTMLElement>('[data-lightbox-src]');
      if (btn) {
        if (nextSrc) btn.setAttribute('data-lightbox-src', nextSrc);
        if (nextFull) btn.setAttribute('data-lightbox-original', nextFull);
      }
    }
  };

  genderBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.bioGender;
      if (g === 'f' || g === 'm') applyGender(g, true);
    });
  });
  applyGender(currentGender, false);

  // ------------------------------------------------------------------
  // 3. Roster filters (#roster)
  // ------------------------------------------------------------------
  const rosterSearch = document.getElementById('acq-roster-search') as HTMLInputElement | null;
  const rosterElemBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-acq-elem]'));
  const rosterRareBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-acq-rare]'));
  const rosterExclBtn = document.getElementById('acq-filter-excl') as HTMLButtonElement | null;
  const rosterDateBtn = document.getElementById('acq-filter-date') as HTMLButtonElement | null;
  const rosterCards = Array.from(root.querySelectorAll<HTMLElement>('[data-acq-card]'));
  const rosterCount = document.getElementById('acq-roster-count');
  const rosterEmpty = document.getElementById('acq-roster-empty');

  let rElem = '';
  let rRare = '';
  let rExcl = false;
  let rDate = false;

  const applyRosterFilter = () => {
    const q = (rosterSearch?.value || '').trim().toLowerCase();
    let shown = 0;
    for (const card of rosterCards) {
      const okElem = !rElem || card.dataset.elem === rElem;
      const okRare = !rRare || card.dataset.rare === rRare;
      const okExcl = !rExcl || card.dataset.excl === '1';
      const okDate = !rDate || card.dataset.date === '1';
      const text = `${card.dataset.id || ''} ${card.textContent || ''}`.toLowerCase();
      const okQ = !q || text.includes(q);
      const visible = okElem && okRare && okExcl && okDate && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (rosterCount) rosterCount.textContent = `${shown} / ${rosterCards.length}`;
    if (rosterEmpty) rosterEmpty.hidden = shown > 0;
  };

  rosterElemBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rElem = btn.dataset.acqElem || '';
      rosterElemBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyRosterFilter();
    });
  });

  rosterRareBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rRare = btn.dataset.acqRare || '';
      rosterRareBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyRosterFilter();
    });
  });

  rosterExclBtn?.addEventListener('click', () => {
    rExcl = !rExcl;
    rosterExclBtn.classList.toggle('is-active', rExcl);
    rosterExclBtn.setAttribute('aria-pressed', String(rExcl));
    applyRosterFilter();
  });

  rosterDateBtn?.addEventListener('click', () => {
    rDate = !rDate;
    rosterDateBtn.classList.toggle('is-active', rDate);
    rosterDateBtn.setAttribute('aria-pressed', String(rDate));
    applyRosterFilter();
  });

  rosterSearch?.addEventListener('input', applyRosterFilter);

  // ------------------------------------------------------------------
  // 4. Gift Matrix (#gifts): by-gift vs by-char + tier filter + search
  // ------------------------------------------------------------------
  const giftModeBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-gift-mode]'));
  const giftByGiftWrap = document.getElementById('acq-gifts-by-gift');
  const giftByCharWrap = document.getElementById('acq-gifts-by-char');
  const giftTierBar = document.getElementById('acq-gift-tier-bar');
  const giftTierBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-gift-tier]'));
  const giftSearch = document.getElementById('acq-gift-search') as HTMLInputElement | null;
  const giftCards = Array.from(root.querySelectorAll<HTMLElement>('[data-gift-card]'));
  const giftCharRows = Array.from(root.querySelectorAll<HTMLElement>('[data-gift-char-row]'));
  const giftCount = document.getElementById('acq-gift-count');
  const giftEmpty = document.getElementById('acq-gift-empty');

  let giftMode: 'gift' | 'char' = 'gift';
  let giftTier = '';

  const applyGiftFilter = () => {
    const q = (giftSearch?.value || '').trim().toLowerCase();
    let shown = 0;
    let total = 0;

    if (giftMode === 'gift') {
      total = giftCards.length;
      for (const card of giftCards) {
        const okTier = !giftTier || card.dataset.tier === giftTier;
        const text = `${card.dataset.id || ''} ${card.textContent || ''}`.toLowerCase();
        const okQ = !q || text.includes(q);
        const visible = okTier && okQ;
        card.hidden = !visible;
        if (visible) shown += 1;
      }
    } else {
      total = giftCharRows.length;
      for (const row of giftCharRows) {
        const text = `${row.dataset.id || ''} ${row.textContent || ''}`.toLowerCase();
        const visible = !q || text.includes(q);
        row.hidden = !visible;
        if (visible) shown += 1;
      }
    }

    if (giftCount) giftCount.textContent = `${shown} / ${total}`;
    if (giftEmpty) giftEmpty.hidden = shown > 0;
  };

  giftModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.giftMode === 'char' ? 'char' : 'gift';
      giftMode = m;
      giftModeBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      if (giftByGiftWrap) giftByGiftWrap.hidden = m !== 'gift';
      if (giftByCharWrap) giftByCharWrap.hidden = m !== 'char';
      if (giftTierBar) giftTierBar.hidden = m !== 'gift';
      applyGiftFilter();
    });
  });

  giftTierBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      giftTier = btn.dataset.giftTier || '';
      giftTierBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyGiftFilter();
    });
  });

  giftSearch?.addEventListener('input', applyGiftFilter);

  // ------------------------------------------------------------------
  // 5. Memoir CG character filter (#gallery)
  // ------------------------------------------------------------------
  const memoirCharSelect = document.getElementById('acq-memoir-char') as HTMLSelectElement | null;
  const memoirCards = Array.from(root.querySelectorAll<HTMLElement>('[data-acq-memoir-char]'));

  memoirCharSelect?.addEventListener('change', () => {
    const cid = memoirCharSelect.value;
    for (const card of memoirCards) {
      card.hidden = Boolean(cid) && card.dataset.acqMemoirChar !== cid;
    }
  });

  window.addEventListener('wiki:langchange', () => {
    applyGender(currentGender, false);
    applyRosterFilter();
    applyGiftFilter();
  });
}
