import type { Locale } from '../data/i18n';
import type { ReactorLocalePack } from '../data/reactorStrings';

interface SimCatalyst {
  id: number;
  gemType: number;
  icon: string;
  names: Record<string, string>;
  descriptions: Record<string, string>;
  synergyGroup: string | null;
  synergyRole: string | null;
  href: string;
}

interface SimCharacter {
  id: number;
  rarity: number;
  elementId: number;
  names: Record<string, string>;
  icon: string;
}

interface SimRecommend {
  character_id: number;
  priority: number;
  max_num: number;
  batch1: number[];
  batch2: number[];
}

interface SimSynergy {
  key: string;
  names: Record<string, string>;
  catalystIds: number[];
  coreId: number;
}

interface SimTypeDef {
  key: string;
  color: string;
  icon: string;
  names: Record<string, string>;
}

interface SimPayload {
  config: {
    maxPerChar: number;
    slotCosts: number[];
    worldLevelCaps: Array<{ wl: number; cap: number; reqLv: number }>;
  };
  types: Record<string, SimTypeDef>;
  synergies: SimSynergy[];
  catalysts: SimCatalyst[];
  characters: SimCharacter[];
  recommends: SimRecommend[];
  strings: Record<Locale, ReactorLocalePack>;
}

interface TeamSlotState {
  charId: number | null;
  gems: Array<number | null>;
}

const CATALYST_ID_PREFIX = 21501000;

function getLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function ltext(map: Record<string, string> | undefined, lang: Locale): string {
  if (!map) return '';
  return map[lang] || map.zh || map.en || '';
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initReactorPage(): void {
  const tabsRoot = document.getElementById('rx-tabs');
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-rx-panel]'));
  const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-rx-tab]'));

  const activateTab = (tabName: string, updateHash = true) => {
    const valid = ['catalog', 'synergies', 'simulator'].includes(tabName) ? tabName : 'catalog';
    tabBtns.forEach((btn) => {
      const active = btn.dataset.rxTab === valid;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.rxPanel === valid);
    });
    if (updateHash) {
      const url = new URL(window.location.href);
      url.hash = valid === 'catalog' ? '' : `#${valid}`;
      window.history.replaceState(null, '', url.toString());
    }
  };

  tabsRoot?.addEventListener('click', (e) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-rx-tab]');
    if (!btn?.dataset.rxTab) return;
    activateTab(btn.dataset.rxTab);
  });

  // ---- Catalog filtering ----
  const searchInput = document.getElementById('rx-search') as HTMLInputElement | null;
  const tagSelect = document.getElementById('rx-tag-select') as HTMLSelectElement | null;
  const sourceSelect = document.getElementById('rx-source-select') as HTMLSelectElement | null;
  const countEl = document.getElementById('rx-result-count');
  const typeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-rx-type]'));
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-rx-card]'));
  let selectedType = '';

  const applyCatalogFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const tag = tagSelect?.value || '';
    const src = sourceSelect?.value || '';
    let shown = 0;
    cards.forEach((card) => {
      const okType = !selectedType || card.dataset.type === selectedType;
      const okTag = !tag || (card.dataset.tags || '').split(',').includes(tag);
      const okSrc = !src || card.dataset.source === src;
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okType && okTag && okSrc && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    });
    if (countEl) {
      countEl.textContent = `${shown} / ${cards.length}`;
    }
  };

  typeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedType = btn.dataset.rxType || '';
      typeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyCatalogFilter();
    });
  });
  searchInput?.addEventListener('input', applyCatalogFilter);
  tagSelect?.addEventListener('change', applyCatalogFilter);
  sourceSelect?.addEventListener('change', applyCatalogFilter);

  // ---- Interactive Team Reactor Simulator ----
  const payloadEl = document.getElementById('rx-sim-data');
  if (!payloadEl) return;
  let data: SimPayload;
  try {
    data = JSON.parse(payloadEl.textContent || '{}') as SimPayload;
  } catch {
    return;
  }

  const catById = new Map<number, SimCatalyst>(data.catalysts.map((c) => [c.id, c]));
  const charById = new Map<number, SimCharacter>(data.characters.map((c) => [c.id, c]));
  const recByCharId = new Map<number, SimRecommend>(data.recommends.map((r) => [r.character_id, r]));
  const slotCosts = data.config.slotCosts || [1, 2, 4];

  const wlSelect = document.getElementById('rx-sim-wl') as HTMLSelectElement | null;
  const powerText = document.getElementById('rx-sim-power-text');
  const powerFill = document.getElementById('rx-sim-power-fill');
  const teamMount = document.getElementById('rx-sim-team');
  const synergiesMount = document.getElementById('rx-sim-synergies');
  const effectsMount = document.getElementById('rx-sim-effects');
  const toastEl = document.getElementById('rx-sim-toast');
  const quickBtn = document.getElementById('rx-sim-quick');
  const copyBtn = document.getElementById('rx-sim-copy');
  const openCombatLink = document.getElementById('rx-sim-open-combat') as HTMLAnchorElement | null;
  const clearBtn = document.getElementById('rx-sim-clear');

  const dialog = document.getElementById('rx-picker-dialog') as HTMLDialogElement | null;
  const pickerTitle = document.getElementById('rx-picker-title');
  const pickerClose = document.getElementById('rx-picker-close');
  const pickerSearch = document.getElementById('rx-picker-search') as HTMLInputElement | null;
  const pickerList = document.getElementById('rx-picker-list');

  let worldLevel = 4;
  let team: TeamSlotState[] = [
    { charId: 1501, gems: [null, null, null] },
    { charId: 1001, gems: [null, null, null] },
    { charId: 1006, gems: [null, null, null] },
    { charId: 1003, gems: [null, null, null] },
  ];
  let pickerTarget: { slotIdx: number; gemIdx: number } | null = null;
  let toastTimer: number | null = null;

  const pack = () => data.strings[getLang()] || data.strings.zh;

  const showToast = (msg: string) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  };

  const maxPowerForWl = (wl: number): number => {
    const found = data.config.worldLevelCaps.find((x) => x.wl === wl);
    return found ? found.cap : 14;
  };

  const charPower = (slot: TeamSlotState): number => {
    let count = 0;
    let total = 0;
    for (const gid of slot.gems) {
      if (gid) {
        total += slotCosts[count] ?? 4;
        count += 1;
      }
    }
    return total;
  };

  const totalTeamPower = (): number => team.reduce((sum, s) => sum + charPower(s), 0);

  const nextSlotCost = (slot: TeamSlotState, gemIdx: number): number => {
    if (slot.gems[gemIdx]) return 0; // replacing an existing gem keeps same gem count
    const currentCount = slot.gems.filter(Boolean).length;
    return slotCosts[currentCount] ?? 4;
  };

  const equippedGemOwner = (gid: number): number => {
    return team.findIndex((s) => s.gems.includes(gid));
  };

  const syncUrlFromState = () => {
    const url = new URL(window.location.href);
    const parts = team
      .filter((s) => s.charId)
      .map((s) => {
        const codes = s.gems.filter((g): g is number => Boolean(g)).map((g) => g - CATALYST_ID_PREFIX);
        return codes.length > 0 ? `${s.charId}:${codes.join(',')}` : `${s.charId}`;
      });
    if (parts.length > 0) {
      url.searchParams.set('wl', String(worldLevel));
      url.searchParams.set('t', parts.join(';'));
    } else {
      url.searchParams.delete('wl');
      url.searchParams.delete('t');
    }
    return url.toString();
  };

  const loadStateFromUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const wlParam = Number(params.get('wl'));
    if (wlParam >= 1 && wlParam <= 7) {
      worldLevel = Math.min(wlParam, 4);
      if (wlSelect) wlSelect.value = String(worldLevel);
    }
    const tParam = params.get('t');
    if (tParam) {
      const parsed: TeamSlotState[] = [];
      const usedChars = new Set<number>();
      const usedGems = new Set<number>();
      for (const seg of tParam.split(';').slice(0, 4)) {
        const [cidStr, gemsStr] = seg.split(':');
        const cid = Number(cidStr);
        if (!charById.has(cid) || usedChars.has(cid)) continue;
        usedChars.add(cid);
        const gems: Array<number | null> = [null, null, null];
        if (gemsStr) {
          let gi = 0;
          for (const gtok of gemsStr.split(',')) {
            if (gi >= 3) break;
            const raw = Number(gtok);
            const fullId = raw < 1000 ? CATALYST_ID_PREFIX + raw : raw;
            if (catById.has(fullId) && !usedGems.has(fullId)) {
              usedGems.add(fullId);
              gems[gi++] = fullId;
            }
          }
        }
        parsed.push({ charId: cid, gems });
      }
      while (parsed.length < 4) parsed.push({ charId: null, gems: [null, null, null] });
      team = parsed;
    }
  };

  // Exact port of s_CSM_PDD_GemData.lua:ApplyRecommendGem (Priority desc, Batch1 then Batch2, respecting power cap & uniqueness)
  const applyOfficialQuickEquip = () => {
    const activeSlots = team
      .map((slot, idx) => ({ slot, idx, rec: slot.charId ? recByCharId.get(slot.charId) : undefined }))
      .filter((x) => x.slot.charId && x.rec);

    if (activeSlots.length === 0) {
      showToast(pack().simNeedTeamForQuick);
      return;
    }

    const cap = maxPowerForWl(worldLevel);
    // Reset all gems first, like game Quick Equip
    team.forEach((s) => {
      s.gems = [null, null, null];
    });

    const sorted = [...activeSlots].sort((a, b) => (b.rec!.priority - a.rec!.priority));
    const used = new Set<number>();
    let usedPower = 0;

    const tryEquip = (slot: TeamSlotState, gid: number): boolean => {
      if (used.has(gid) || !catById.has(gid)) return false;
      const curCount = slot.gems.filter(Boolean).length;
      if (curCount >= data.config.maxPerChar) return false;
      const delta = slotCosts[curCount] ?? 4;
      if (usedPower + delta > cap) return false;
      slot.gems[curCount] = gid;
      used.add(gid);
      usedPower += delta;
      return true;
    };

    // Pass 1: Batch 1 core picks by character priority
    for (const item of sorted) {
      for (const gid of item.rec!.batch1) {
        tryEquip(item.slot, gid);
      }
    }
    // Pass 2: Batch 2 fallbacks if power budget remains
    for (const item of sorted) {
      for (const gid of item.rec!.batch2) {
        tryEquip(item.slot, gid);
      }
    }

    if (used.size === 0) {
      showToast(pack().simNoQuickChanges);
    }
    renderSimulator();
  };

  const renderPicker = () => {
    if (!pickerTarget || !pickerList || !pickerTitle) return;
    const lang = getLang();
    const str = pack();
    const slot = team[pickerTarget.slotIdx];
    const ch = slot.charId ? charById.get(slot.charId) : null;
    const costDelta = nextSlotCost(slot, pickerTarget.gemIdx);
    const cap = maxPowerForWl(worldLevel);
    const curTotal = totalTeamPower();

    pickerTitle.textContent = str.simPickerTitle
      .replace('{name}', ch ? ltext(ch.names, lang) : '')
      .replace('{slot}', String(pickerTarget.gemIdx + 1))
      .replace('{cost}', String(costDelta));
    if (pickerSearch) pickerSearch.placeholder = str.simPickerSearch;

    const q = (pickerSearch?.value || '').trim().toLowerCase();
    const rows = data.catalysts
      .filter((c) => {
        if (!q) return true;
        return (
          ltext(c.names, lang).toLowerCase().includes(q) ||
          ltext(c.descriptions, lang).toLowerCase().includes(q) ||
          String(c.id).includes(q)
        );
      })
      .map((c) => {
        const ownerIdx = equippedGemOwner(c.id);
        const isSelfSameSlot = ownerIdx === pickerTarget!.slotIdx && slot.gems[pickerTarget!.gemIdx] === c.id;
        const ownedElsewhere = ownerIdx !== -1 && !isSelfSameSlot;
        const overCap = !isSelfSameSlot && curTotal + costDelta > cap;
        const disabled = ownedElsewhere || overCap;
        const tdef = data.types[String(c.gemType)];
        const badgeText = ownedElsewhere
          ? str.simEquippedElsewhere
          : overCap
            ? str.simOverLimit
            : '';
        return `
          <button type="button" class="rx-picker-item${isSelfSameSlot ? ' is-selected' : ''}" data-pick-gem="${c.id}" ${disabled ? 'disabled' : ''}>
            <img class="rx-picker-item__icon" src="${escapeHtml(c.icon)}" alt="" />
            <div class="rx-picker-item__body">
              <div class="rx-picker-item__top">
                <strong>${escapeHtml(ltext(c.names, lang))}</strong>
                ${tdef ? `<span class="rx-type-pill" style="--rx-color:${escapeHtml(tdef.color)}">${escapeHtml(ltext(tdef.names, lang))}</span>` : ''}
                ${badgeText ? `<span class="rx-picker-warn">${escapeHtml(badgeText)}</span>` : ''}
              </div>
              <p>${escapeHtml(ltext(c.descriptions, lang))}</p>
            </div>
          </button>
        `;
      });

    pickerList.innerHTML = rows.join('');
  };

  const renderSimulator = () => {
    const lang = getLang();
    const str = pack();
    const cap = maxPowerForWl(worldLevel);
    const used = totalTeamPower();
    const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));

    if (powerText) {
      powerText.textContent = `${used} / ${cap}`;
      powerText.classList.toggle('is-over', used > cap);
    }
    if (powerFill) {
      powerFill.style.width = `${pct}%`;
      powerFill.classList.toggle('is-over', used > cap);
    }

    if (teamMount) {
      const selectedChars = new Set(team.map((s) => s.charId).filter((x): x is number => Boolean(x)));
      teamMount.innerHTML = team
        .map((slot, sIdx) => {
          const ch = slot.charId ? charById.get(slot.charId) : null;
          const cPower = charPower(slot);
          const charOptions = [
            `<option value="">${escapeHtml(str.simPickCharacter)}</option>`,
            ...data.characters.map((c) => {
              const taken = selectedChars.has(c.id) && c.id !== slot.charId;
              return `<option value="${c.id}" ${c.id === slot.charId ? 'selected' : ''} ${taken ? 'disabled' : ''}>${escapeHtml(ltext(c.names, lang))}</option>`;
            }),
          ].join('');

          const gemButtons = slot.gems
            .map((gid, gIdx) => {
              const cat = gid ? catById.get(gid) : null;
              const slotCost = slotCosts[gIdx] ?? 4;
              if (!ch) {
                return `<div class="rx-sim-gem-slot is-disabled"><span class="rx-sim-gem-cost mono-num">+${slotCost}</span><span>${escapeHtml(str.simEmptySlot)}</span></div>`;
              }
              if (cat) {
                return `
                  <div class="rx-sim-gem-slot is-filled">
                    <button type="button" class="rx-sim-gem-pick" data-open-picker="${sIdx}:${gIdx}">
                      <img src="${escapeHtml(cat.icon)}" alt="" />
                      <span class="rx-sim-gem-name">${escapeHtml(ltext(cat.names, lang))}</span>
                    </button>
                    <button type="button" class="rx-sim-gem-del" data-remove-gem="${sIdx}:${gIdx}" aria-label="${escapeHtml(str.simRemove)}">×</button>
                  </div>
                `;
              }
              return `
                <button type="button" class="rx-sim-gem-slot rx-sim-gem-empty" data-open-picker="${sIdx}:${gIdx}">
                  <span class="rx-sim-gem-cost mono-num">+${slotCost}</span>
                  <span>${escapeHtml(str.simAddCatalyst)}</span>
                </button>
              `;
            })
            .join('');

          return `
            <div class="rx-sim-char-card">
              <div class="rx-sim-char-head">
                <div class="rx-sim-char-avatar">
                  ${ch?.icon ? `<img src="${escapeHtml(ch.icon)}" alt="" />` : `<span class="rx-sim-slot-num">${sIdx + 1}</span>`}
                </div>
                <div class="rx-sim-char-select-wrap">
                  <span class="rx-sim-slot-label">${escapeHtml(str.simSlotTitle.replace('{n}', String(sIdx + 1)))}</span>
                  <select class="filter-select rx-sim-char-select" data-char-slot="${sIdx}">
                    ${charOptions}
                  </select>
                </div>
                <span class="rx-sim-char-power mono-num">${cPower} ${escapeHtml(str.simCharPowerUnit)}</span>
              </div>
              <div class="rx-sim-gems-col">${gemButtons}</div>
            </div>
          `;
        })
        .join('');
    }

    // Active synergies
    const allEquippedIds = new Set<number>();
    const equippedRows: Array<{ charName: string; cat: SimCatalyst }> = [];
    for (const slot of team) {
      if (!slot.charId) continue;
      const ch = charById.get(slot.charId);
      const cname = ch ? ltext(ch.names, lang) : '';
      for (const gid of slot.gems) {
        if (!gid) continue;
        allEquippedIds.add(gid);
        const cat = catById.get(gid);
        if (cat) equippedRows.push({ charName: cname, cat });
      }
    }

    if (synergiesMount) {
      const activeSyns = data.synergies
        .map((syn) => {
          const hit = syn.catalystIds.filter((id) => allEquippedIds.has(id));
          return { syn, hit };
        })
        .filter((x) => x.hit.length > 0);

      if (activeSyns.length === 0) {
        synergiesMount.innerHTML = `<p class="rx-muted-note">${escapeHtml(str.simNoActiveSynergies)}</p>`;
      } else {
        synergiesMount.innerHTML = activeSyns
          .map(({ syn, hit }) => {
            const full = hit.length === syn.catalystIds.length;
            const pills = syn.catalystIds
              .map((cid) => {
                const c = catById.get(cid);
                const on = allEquippedIds.has(cid);
                return `<span class="rx-syn-pill${on ? ' is-on' : ''}">${escapeHtml(c ? ltext(c.names, lang) : String(cid))}</span>`;
              })
              .join('');
            return `
              <div class="rx-sim-syn-row${full ? ' is-full' : ''}">
                <div class="rx-sim-syn-head">
                  <strong>${escapeHtml(ltext(syn.names, lang))}</strong>
                  <span class="rx-sim-syn-badge">${hit.length}/${syn.catalystIds.length} · ${escapeHtml(full ? str.simFullCombo : str.simPartialCombo)}</span>
                </div>
                <div class="rx-sim-syn-pills">${pills}</div>
              </div>
            `;
          })
          .join('');
      }
    }

    if (effectsMount) {
      if (equippedRows.length === 0) {
        effectsMount.innerHTML = `<p class="rx-muted-note">${escapeHtml(str.simNoEffects)}</p>`;
      } else {
        effectsMount.innerHTML = equippedRows
          .map(
            ({ charName, cat }) => `
              <div class="rx-sim-effect-row">
                <div class="rx-sim-effect-head">
                  <a href="${escapeHtml(cat.href)}"><strong>${escapeHtml(ltext(cat.names, lang))}</strong></a>
                  <span class="rx-sim-effect-owner">${escapeHtml(charName)}</span>
                </div>
                <p>${escapeHtml(ltext(cat.descriptions, lang))}</p>
              </div>
            `,
          )
          .join('');
      }
    }

    if (openCombatLink) {
      const parts = team
        .filter((s) => s.charId)
        .map((s) => {
          const codes = s.gems.filter((g): g is number => Boolean(g)).map((g) => g - CATALYST_ID_PREFIX);
          return codes.length > 0 ? `${s.charId}:${codes.join(',')}` : `${s.charId}`;
        });
      const baseHref = openCombatLink.getAttribute('href')?.split('?')[0] || '/tools/combat-simulator/';
      const qs = new URLSearchParams();
      if (parts.length > 0) qs.set('reactor', parts.join(';'));
      qs.set('wl', String(worldLevel));
      qs.set('tab', 'build');
      openCombatLink.setAttribute('href', `${baseHref}?${qs.toString()}`);
    }
  };

  wlSelect?.addEventListener('change', () => {
    worldLevel = Number(wlSelect.value) || 4;
    renderSimulator();
  });

  quickBtn?.addEventListener('click', applyOfficialQuickEquip);

  clearBtn?.addEventListener('click', () => {
    team.forEach((s) => {
      s.gems = [null, null, null];
    });
    renderSimulator();
  });

  copyBtn?.addEventListener('click', async () => {
    const shareUrl = syncUrlFromState();
    const urlObj = new URL(shareUrl);
    urlObj.hash = '#simulator';
    const finalUrl = urlObj.toString();
    window.history.replaceState(null, '', finalUrl);
    try {
      await navigator.clipboard.writeText(finalUrl);
      showToast(pack().simLinkCopied);
    } catch {
      showToast(finalUrl);
    }
  });

  teamMount?.addEventListener('change', (e) => {
    const sel = (e.target as Element | null)?.closest<HTMLSelectElement>('[data-char-slot]');
    if (!sel) return;
    const sIdx = Number(sel.dataset.charSlot);
    const nextChar = sel.value ? Number(sel.value) : null;
    team[sIdx].charId = nextChar;
    if (!nextChar) team[sIdx].gems = [null, null, null];
    renderSimulator();
  });

  teamMount?.addEventListener('click', (e) => {
    const delBtn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-remove-gem]');
    if (delBtn?.dataset.removeGem) {
      const [sIdx, gIdx] = delBtn.dataset.removeGem.split(':').map(Number);
      // Compact gems left so slot costs stay contiguous
      const kept = team[sIdx].gems.filter((_, idx) => idx !== gIdx && Boolean(team[sIdx].gems[idx]));
      team[sIdx].gems = [kept[0] ?? null, kept[1] ?? null, kept[2] ?? null];
      renderSimulator();
      return;
    }

    const openBtn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-open-picker]');
    if (openBtn?.dataset.openPicker && dialog) {
      const [sIdx, gIdx] = openBtn.dataset.openPicker.split(':').map(Number);
      pickerTarget = { slotIdx: sIdx, gemIdx: gIdx };
      if (pickerSearch) pickerSearch.value = '';
      renderPicker();
      dialog.showModal();
    }
  });

  pickerSearch?.addEventListener('input', renderPicker);
  pickerClose?.addEventListener('click', () => dialog?.close());
  dialog?.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  pickerList?.addEventListener('click', (e) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-pick-gem]');
    if (!btn || btn.disabled || !pickerTarget) return;
    const gid = Number(btn.dataset.pickGem);
    const slot = team[pickerTarget.slotIdx];
    const targetIdx = slot.gems[pickerTarget.gemIdx]
      ? pickerTarget.gemIdx
      : slot.gems.findIndex((g) => !g);
    if (targetIdx >= 0) {
      slot.gems[targetIdx] = gid;
    }
    dialog?.close();
    renderSimulator();
  });

  // Synergy "Load in Simulator" buttons on Tab 2
  document.querySelectorAll<HTMLButtonElement>('[data-rx-load-synergy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const codes = (btn.dataset.rxLoadSynergy || '')
        .split(',')
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
        .map((n) => CATALYST_ID_PREFIX + n);
      worldLevel = 4;
      if (wlSelect) wlSelect.value = '4';
      if (!team[0].charId) team[0].charId = 1501;
      team.forEach((s) => {
        s.gems = [null, null, null];
      });
      codes.slice(0, 3).forEach((gid, idx) => {
        team[0].gems[idx] = gid;
      });
      activateTab('simulator');
      renderSimulator();
    });
  });

  // Init from URL hash & query params
  loadStateFromUrl();
  const initialHash = window.location.hash.replace(/^#/, '');
  if (initialHash === 'synergies' || initialHash === 'simulator') {
    activateTab(initialHash, false);
  } else if (new URLSearchParams(window.location.search).has('t')) {
    activateTab('simulator', false);
  }
  renderSimulator();

  window.addEventListener('wiki:langchange', () => {
    renderSimulator();
    if (dialog?.open) renderPicker();
  });
}
