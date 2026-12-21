type Gender = 'f' | 'm';

const GENDER_STORAGE_KEY = 'wiki-protagonist-gender';
const DEFAULT_VOICE_PREVIEW = 8;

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

export function initCharacterBio(): void {
  const root = document.getElementById('char-bio-page');
  if (!root) return;

  // ------------------------------------------------------------------
  // 1. Protagonist perspective toggle (synced with wiki-protagonist-gender)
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

    // Update all .dlg-gv inline gender spans (letters, voicelines, memoir events)
    const gvSpans = root.querySelectorAll<HTMLElement>('.dlg-gv');
    for (const span of gvSpans) {
      span.textContent = gender === 'm' ? (span.dataset.m ?? '') : (span.dataset.f ?? '');
    }

    // Update dual-perspective memoir CG images & Lightbox sources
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

  for (const btn of genderBtns) {
    btn.addEventListener('click', () => {
      const g = btn.dataset.bioGender;
      if (g === 'f' || g === 'm') {
        applyGender(g, true);
      }
    });
  }

  applyGender(currentGender, false);

  // ------------------------------------------------------------------
  // 2. Special letter reply branch tabs
  // ------------------------------------------------------------------
  const replyTabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-letter-opt]'));
  const replyPanels = Array.from(root.querySelectorAll<HTMLElement>('[data-letter-panel]'));

  if (replyTabs.length > 0 && replyPanels.length > 0) {
    const activateReply = (optId: string) => {
      for (const tab of replyTabs) {
        const active = tab.dataset.letterOpt === optId;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      }
      for (const panel of replyPanels) {
        const active = panel.dataset.letterPanel === optId;
        panel.hidden = !active;
      }
    };

    for (const tab of replyTabs) {
      tab.addEventListener('click', () => {
        const optId = tab.dataset.letterOpt;
        if (optId) activateReply(optId);
      });
    }
  }

  // ------------------------------------------------------------------
  // 3. Voicelines level filter + keyword search + collapse/expand
  // ------------------------------------------------------------------
  const voiceFilterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-voice-filter]'));
  const voiceSearchInput = document.getElementById('bio-voice-search') as HTMLInputElement | null;
  const voiceItems = Array.from(root.querySelectorAll<HTMLElement>('[data-voice-item]'));
  const voiceCountEl = document.getElementById('bio-voice-count');
  const voiceEmptyEl = document.getElementById('bio-voice-empty');
  const voiceToggleBtn = document.getElementById('bio-voice-toggle') as HTMLButtonElement | null;

  let activeVoiceLevel = 'all';
  let voicesExpanded = false;

  const updateVoiceToggleLabel = (totalMatched: number) => {
    if (!voiceToggleBtn) return;
    const expandLabel = voiceToggleBtn.querySelector<HTMLElement>('[data-voice-toggle-expand]');
    const collapseLabel = voiceToggleBtn.querySelector<HTMLElement>('[data-voice-toggle-collapse]');
    const needsToggle = activeVoiceLevel === 'all' && !(voiceSearchInput?.value.trim()) && totalMatched > DEFAULT_VOICE_PREVIEW;
    voiceToggleBtn.hidden = !needsToggle;
    voiceToggleBtn.setAttribute('aria-expanded', voicesExpanded ? 'true' : 'false');
    if (expandLabel) expandLabel.hidden = voicesExpanded;
    if (collapseLabel) collapseLabel.hidden = !voicesExpanded;
  };

  const applyVoiceFilter = () => {
    if (voiceItems.length === 0) return;
    const q = (voiceSearchInput?.value || '').trim().toLowerCase();
    const isFiltering = activeVoiceLevel !== 'all' || q.length > 0;
    const matched: HTMLElement[] = [];

    for (const item of voiceItems) {
      const lv = item.dataset.voiceLv || '0';
      const okLv = activeVoiceLevel === 'all' || lv === activeVoiceLevel;
      const text = (item.textContent || '').toLowerCase();
      const okQ = !q || text.includes(q);
      if (okLv && okQ) {
        matched.push(item);
      } else {
        item.hidden = true;
      }
    }

    const showAll = isFiltering || voicesExpanded;
    matched.forEach((item, idx) => {
      item.hidden = !showAll && idx >= DEFAULT_VOICE_PREVIEW;
    });

    if (voiceCountEl) {
      voiceCountEl.textContent = `${matched.length} / ${voiceItems.length}`;
    }
    if (voiceEmptyEl) {
      voiceEmptyEl.hidden = matched.length > 0;
    }
    updateVoiceToggleLabel(matched.length);
  };

  for (const btn of voiceFilterBtns) {
    btn.addEventListener('click', () => {
      activeVoiceLevel = btn.dataset.voiceFilter || 'all';
      for (const b of voiceFilterBtns) {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      applyVoiceFilter();
    });
  }

  voiceSearchInput?.addEventListener('input', applyVoiceFilter);

  voiceToggleBtn?.addEventListener('click', () => {
    voicesExpanded = !voicesExpanded;
    applyVoiceFilter();
  });

  applyVoiceFilter();

  // Re-apply protagonist gender & search filter after i18n-runtime updates DOM text/HTML
  window.addEventListener('wiki:langchange', () => {
    applyGender(currentGender, false);
    applyVoiceFilter();
  });
}
