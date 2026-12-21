import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST, type OtherLocale } from '../generated/asset-manifest';

interface HotelEventChunkEntry {
  name: string;
  nameHtml: string;
  speakers: string[];
  lines: Record<string, { s: string; t: string }>;
  options: Record<string, string>;
}

interface HotelEventsChunkPayload {
  p: { f: string; m: string };
  events: Record<string, HotelEventChunkEntry>;
}

type Gender = 'f' | 'm';

const GENDER_STORAGE_KEY = 'wiki-protagonist-gender';
const chunkCache = new Map<OtherLocale, Promise<HotelEventsChunkPayload>>();

function fetchHotelEventsChunk(lang: OtherLocale): Promise<HotelEventsChunkPayload> {
  let promise = chunkCache.get(lang);
  if (!promise) {
    const url = ASSET_MANIFEST.hotelEvents[lang];
    if (!url) {
      return Promise.reject(new Error(`Missing hotelEvents chunk for ${lang}`));
    }
    const req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch hotelEvents (${res.status}): ${url}`);
        return res.json() as Promise<HotelEventsChunkPayload>;
      })
      .catch((err) => {
        if (chunkCache.get(lang) === req) chunkCache.delete(lang);
        throw err;
      });
    chunkCache.set(lang, req);
    promise = req;
  }
  return promise;
}

function readStoredGender(): Gender {
  try {
    const v = localStorage.getItem(GENDER_STORAGE_KEY);
    if (v === 'm' || v === 'f') return v;
  } catch {}
  return 'f';
}

function saveStoredGender(gender: Gender): void {
  try {
    localStorage.setItem(GENDER_STORAGE_KEY, gender);
  } catch {}
}

function applyGenderInSubtree(root: ParentNode, gender: Gender): void {
  root.querySelectorAll<HTMLElement>('.dlg-gv[data-f][data-m]').forEach((el) => {
    el.textContent = gender === 'm' ? (el.dataset.m ?? '') : (el.dataset.f ?? '');
  });
}

function getLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

// ============================================================
// 1. Hotel Events List Page (/hotel/events/)
// ============================================================
function initEventsList(): void {
  const form = document.querySelector<HTMLFormElement>('[data-he-list-filter]');
  const grid = document.getElementById('he-grid');
  const emptyEl = document.getElementById('he-empty');
  const countEl = document.getElementById('he-count');
  const resetBtn = document.getElementById('he-reset') as HTMLButtonElement | null;
  const qInput = document.getElementById('he-q') as HTMLInputElement | null;
  const metaEl = document.getElementById('he-list-meta');
  if (!form || !grid || !emptyEl || !countEl || !resetBtn || !qInput || !metaEl) return;

  const meta = JSON.parse(metaEl.textContent || '{}') as {
    resultCount: Record<Locale, string>;
  };
  const cards = Array.from(grid.querySelectorAll<HTMLAnchorElement>('[data-he-card]'));
  const toggleBtns = Array.from(form.querySelectorAll<HTMLButtonElement>('[data-he-toggle]'));

  // Cache zh original card texts
  const origNames = new Map<string, string>();
  const origSpeakers = new Map<string, string>();
  for (const card of cards) {
    const id = card.dataset.heCard!;
    const nameEl = card.querySelector<HTMLElement>('[data-he-card-name]');
    const spEl = card.querySelector<HTMLElement>('[data-he-card-speakers]');
    if (nameEl) origNames.set(id, nameEl.textContent ?? '');
    if (spEl) origSpeakers.set(id, spEl.textContent ?? '');
  }

  const activeToggles = new Set<string>();
  let langSeq = 0;

  const pillVal = (name: string) =>
    form.querySelector<HTMLElement>(`[data-pill-group="${name}"]`)?.dataset.value || '';

  const applyFilter = () => {
    const query = (qInput.value || '').trim().toLowerCase();
    const scope = pillVal('scope');
    resetBtn.hidden = !Boolean(query || scope || activeToggles.size > 0);

    let shown = 0;
    for (const card of cards) {
      let ok = true;
      if (scope && card.dataset.heScope !== scope) ok = false;
      if (ok && activeToggles.has('cost') && card.dataset.heCost !== '1') ok = false;
      if (ok && activeToggles.has('fail') && card.dataset.heFail !== '1') ok = false;
      if (ok && activeToggles.has('battle') && card.dataset.heBattle !== '1') ok = false;
      if (ok && query) {
        const hay = `${card.dataset.heCard ?? ''} ${card.textContent ?? ''}`.toLowerCase();
        if (!hay.includes(query)) ok = false;
      }
      card.hidden = !ok;
      if (ok) shown += 1;
    }

    grid.hidden = shown === 0;
    emptyEl.hidden = shown !== 0;
    const lang = getLang();
    const tpl = meta.resultCount?.[lang] || meta.resultCount?.zh || '{shown} / {total}';
    countEl.textContent = tpl
      .replace('{shown}', String(shown))
      .replace('{total}', String(cards.length));
  };

  const applyLocale = async (lang: Locale) => {
    const seq = ++langSeq;
    if (lang === 'zh') {
      for (const card of cards) {
        const id = card.dataset.heCard!;
        const nameEl = card.querySelector<HTMLElement>('[data-he-card-name]');
        const spEl = card.querySelector<HTMLElement>('[data-he-card-speakers]');
        if (nameEl && origNames.has(id)) nameEl.textContent = origNames.get(id)!;
        if (spEl && origSpeakers.has(id)) spEl.textContent = origSpeakers.get(id)!;
      }
      applyFilter();
      return;
    }

    try {
      const chunk = await fetchHotelEventsChunk(lang);
      if (seq !== langSeq) return;
      for (const card of cards) {
        const id = card.dataset.heCard!;
        const entry = chunk.events[id];
        if (!entry) continue;
        const nameEl = card.querySelector<HTMLElement>('[data-he-card-name]');
        const spEl = card.querySelector<HTMLElement>('[data-he-card-speakers]');
        if (nameEl && entry.name) nameEl.textContent = entry.name;
        if (spEl && entry.speakers.length > 0) spEl.textContent = entry.speakers.join(' / ');
      }
      applyFilter();
    } catch (err) {
      console.warn('[hotel-events-list] failed to load locale chunk:', err);
      applyFilter();
    }
  };

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('pillchange', applyFilter);
  qInput.addEventListener('input', applyFilter);

  for (const btn of toggleBtns) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.heToggle;
      if (!key) return;
      if (activeToggles.has(key)) {
        activeToggles.delete(key);
        btn.classList.remove('is-active');
        btn.setAttribute('aria-pressed', 'false');
      } else {
        activeToggles.add(key);
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
      }
      applyFilter();
    });
  }

  resetBtn.addEventListener('click', () => {
    qInput.value = '';
    activeToggles.clear();
    for (const btn of toggleBtns) {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
    }
    window.__wikiResetPillGroups?.(form);
    applyFilter();
  });

  window.addEventListener('wiki:langchange', (ev) => {
    const next = (ev as CustomEvent<{ lang?: Locale }>).detail?.lang ?? getLang();
    void applyLocale(next);
  });

  const initLang = getLang();
  if (initLang !== 'zh') void applyLocale(initLang);
}

// ============================================================
// 2. Hotel Event Detail Page (/hotel/events/[id]/)
// ============================================================
interface GraphOption {
  id: number;
  hasCost: boolean;
  effectCount: number;
  hasFail: boolean;
  succNext: number | null;
  failNext: number | null;
  hasBattle: boolean;
}

interface GraphNode {
  id: number;
  kind: 'dialog' | 'option';
  next: number | null;
  lineIds: number[];
  options: GraphOption[];
}

interface GraphStrings {
  choicePrompt: string;
  continueBtn: string;
  endOfBranch: string;
  outcomeSuccess: string;
  outcomeFail: string;
  badgeHasCost: string;
  badgeEffectCount: string;
  badgeFailBranch: string;
  badgeBattle: string;
  narrator: string;
}

interface EventGraphPayload {
  id: number;
  head: number;
  nodes: GraphNode[];
  strings: Record<Locale, GraphStrings>;
}

type HistoryStep =
  | { kind: 'dialog'; nodeId: number }
  | { kind: 'choice'; optId: number; outcome: 'success' | 'fail' | null; hasBattle: boolean };

function initEventDetail(): void {
  const root = document.querySelector<HTMLElement>('[data-he-detail]');
  const graphEl = document.getElementById('he-graph');
  const playLog = document.getElementById('he-play-log');
  const playControls = document.getElementById('he-play-controls');
  const intPanel = document.getElementById('he-interactive-panel');
  const treePanel = document.getElementById('he-tree-panel');
  const restartBtn = document.getElementById('he-restart-btn') as HTMLButtonElement | null;
  const errEl = document.getElementById('he-load-error');
  if (!root || !graphEl || !playLog || !playControls || !intPanel || !treePanel || !restartBtn) {
    return;
  }

  const graph = JSON.parse(graphEl.textContent || '{}') as EventGraphPayload;
  const nodeById = new Map<number, GraphNode>(graph.nodes.map((n) => [n.id, n]));
  const modeBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-he-mode]'));
  const genderBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-he-gender]'));

  const nameEl = root.querySelector<HTMLElement>('[data-he-detail-name]');
  const speakersEl = root.querySelector<HTMLElement>('[data-he-detail-speakers]');
  const lineSpeakerEls = Array.from(treePanel.querySelectorAll<HTMLElement>('[data-he-line-speaker]'));
  const lineTextEls = Array.from(treePanel.querySelectorAll<HTMLElement>('[data-he-line-text]'));
  const optTitleEls = Array.from(treePanel.querySelectorAll<HTMLElement>('[data-he-opt-title]'));

  // Cache zh SSR HTML for instant zero-network restoration
  const origHtml = new WeakMap<Element, string>();
  const cacheNodes: Element[] = [
    ...(nameEl ? [nameEl] : []),
    ...(speakersEl ? [speakersEl] : []),
    ...lineSpeakerEls,
    ...lineTextEls,
    ...optTitleEls,
  ];
  for (const el of cacheNodes) origHtml.set(el, el.innerHTML);

  let currentGender: Gender = readStoredGender();
  let currentMode: 'interactive' | 'tree' = 'interactive';
  let history: HistoryStep[] = [];
  let pendingNodeId: number | null = null;
  let langSeq = 0;

  const strOf = (): GraphStrings => {
    const lang = getLang();
    return graph.strings[lang] || graph.strings.zh;
  };

  const getLineParts = (lineId: number): { isPlayer: boolean; isNarrator: boolean; speakerHtml: string; textHtml: string } => {
    const lineEl = treePanel.querySelector<HTMLElement>(`[data-he-line="${lineId}"]`);
    const spEl = treePanel.querySelector<HTMLElement>(`[data-he-line-speaker="${lineId}"]`);
    const txtEl = treePanel.querySelector<HTMLElement>(`[data-he-line-text="${lineId}"]`);
    return {
      isPlayer: Boolean(lineEl?.classList.contains('he-line--player')),
      isNarrator: Boolean(lineEl?.classList.contains('he-line--narrator')),
      speakerHtml: spEl?.innerHTML ?? '',
      textHtml: txtEl?.innerHTML ?? '',
    };
  };

  const getOptTitleHtml = (optId: number): string =>
    treePanel.querySelector<HTMLElement>(`[data-he-opt-title="${optId}"]`)?.innerHTML ?? `#${optId}`;

  const cloneBattleBox = (optId: number): HTMLElement | null => {
    const src = treePanel.querySelector<HTMLElement>(`[data-he-opt-battle="${optId}"]`);
    return src ? (src.cloneNode(true) as HTMLElement) : null;
  };

  const advanceTo = (startId: number | null) => {
    let cur: number | null = startId;
    let safety = 0;
    while (cur != null && safety < 24) {
      safety += 1;
      const node = nodeById.get(cur);
      if (!node) {
        pendingNodeId = null;
        return;
      }
      if (node.kind === 'dialog') {
        history.push({ kind: 'dialog', nodeId: node.id });
        cur = node.next;
      } else {
        pendingNodeId = node.id;
        return;
      }
    }
    pendingNodeId = null;
  };

  const renderInteractive = () => {
    const s = strOf();
    const logFrag = document.createDocumentFragment();

    for (const step of history) {
      if (step.kind === 'dialog') {
        const node = nodeById.get(step.nodeId);
        if (!node) continue;
        for (const lid of node.lineIds) {
          const parts = getLineParts(lid);
          const row = document.createElement('div');
          row.className = 'he-line';
          if (parts.isPlayer) row.classList.add('he-line--player');
          if (parts.isNarrator) row.classList.add('he-line--narrator');
          const sp = document.createElement('span');
          sp.className = 'he-line__speaker';
          sp.innerHTML = parts.speakerHtml;
          const body = document.createElement('div');
          body.className = 'he-line__body';
          body.innerHTML = parts.textHtml;
          row.append(sp, body);
          logFrag.appendChild(row);
        }
      } else {
        const chosen = document.createElement('div');
        chosen.className = 'he-chosen-step';
        const title = document.createElement('div');
        title.className = 'he-chosen-step__title';
        title.innerHTML = getOptTitleHtml(step.optId);
        chosen.appendChild(title);
        if (step.outcome) {
          const tag = document.createElement('span');
          tag.className = `bless-badge ${step.outcome === 'fail' ? 'bless-badge--fail' : 'bless-badge--fd'}`;
          tag.textContent = step.outcome === 'fail' ? s.outcomeFail : s.outcomeSuccess;
          chosen.appendChild(tag);
        }
        if (step.hasBattle) {
          const battleBox = cloneBattleBox(step.optId);
          if (battleBox) chosen.appendChild(battleBox);
        }
        logFrag.appendChild(chosen);
      }
    }

    playLog.replaceChildren(logFrag);
    applyGenderInSubtree(playLog, currentGender);

    const ctrlFrag = document.createDocumentFragment();
    if (pendingNodeId != null) {
      const node = nodeById.get(pendingNodeId);
      if (node && node.kind === 'option') {
        const prompt = document.createElement('p');
        prompt.className = 'he-choice-prompt';
        prompt.textContent = s.choicePrompt;
        ctrlFrag.appendChild(prompt);

        const list = document.createElement('div');
        list.className = 'he-play-options';
        for (const opt of node.options) {
          const card = document.createElement('div');
          card.className = 'he-play-opt';

          const head = document.createElement('div');
          head.className = 'he-play-opt__head';
          const titleSpan = document.createElement('span');
          titleSpan.className = 'he-play-opt__title';
          titleSpan.innerHTML = getOptTitleHtml(opt.id);
          head.appendChild(titleSpan);

          const signals = document.createElement('div');
          signals.className = 'he-option-card__signals';
          if (opt.hasCost) {
            const b = document.createElement('span');
            b.className = 'bless-badge bless-badge--cost';
            b.textContent = s.badgeHasCost;
            signals.appendChild(b);
          }
          if (opt.effectCount > 0) {
            const b = document.createElement('span');
            b.className = 'bless-badge bless-badge--fd';
            b.textContent = s.badgeEffectCount.replace('{n}', String(opt.effectCount));
            signals.appendChild(b);
          }
          if (opt.hasFail) {
            const b = document.createElement('span');
            b.className = 'bless-badge bless-badge--fail';
            b.textContent = s.badgeFailBranch;
            signals.appendChild(b);
          }
          if (opt.hasBattle) {
            const b = document.createElement('span');
            b.className = 'bless-badge bless-badge--battle';
            b.textContent = s.badgeBattle;
            signals.appendChild(b);
          }

          card.append(head, signals);

          if (opt.hasBattle) {
            const previewBattle = cloneBattleBox(opt.id);
            if (previewBattle) card.appendChild(previewBattle);
          }

          const actions = document.createElement('div');
          actions.className = 'he-play-opt__actions';
          if (opt.hasFail) {
            const succBtn = document.createElement('button');
            succBtn.type = 'button';
            succBtn.className = 'btn he-pick-btn';
            succBtn.textContent = s.outcomeSuccess;
            succBtn.addEventListener('click', () => {
              history.push({ kind: 'choice', optId: opt.id, outcome: 'success', hasBattle: opt.hasBattle });
              advanceTo(opt.succNext);
              renderInteractive();
            });
            const failBtn = document.createElement('button');
            failBtn.type = 'button';
            failBtn.className = 'btn he-pick-btn he-pick-btn--fail';
            failBtn.textContent = s.outcomeFail;
            failBtn.addEventListener('click', () => {
              history.push({ kind: 'choice', optId: opt.id, outcome: 'fail', hasBattle: opt.hasBattle });
              advanceTo(opt.failNext);
              renderInteractive();
            });
            actions.append(succBtn, failBtn);
          } else {
            const pickBtn = document.createElement('button');
            pickBtn.type = 'button';
            pickBtn.className = 'btn he-pick-btn';
            pickBtn.textContent = s.continueBtn;
            pickBtn.addEventListener('click', () => {
              history.push({ kind: 'choice', optId: opt.id, outcome: null, hasBattle: opt.hasBattle });
              advanceTo(opt.succNext);
              renderInteractive();
            });
            actions.appendChild(pickBtn);
          }
          card.appendChild(actions);
          list.appendChild(card);
        }
        ctrlFrag.appendChild(list);
      }
    } else {
      const end = document.createElement('p');
      end.className = 'he-end-banner';
      end.textContent = s.endOfBranch;
      ctrlFrag.appendChild(end);
    }

    playControls.replaceChildren(ctrlFrag);
    applyGenderInSubtree(playControls, currentGender);
  };

  const resetPlaythrough = () => {
    history = [];
    pendingNodeId = null;
    advanceTo(graph.head);
    renderInteractive();
  };

  const applyGender = (gender: Gender, persist = false) => {
    currentGender = gender;
    if (persist) saveStoredGender(gender);
    for (const btn of genderBtns) {
      const active = btn.dataset.heGender === gender;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    applyGenderInSubtree(root, gender);
  };

  const setMode = (mode: 'interactive' | 'tree') => {
    currentMode = mode;
    intPanel.hidden = mode !== 'interactive';
    treePanel.hidden = mode !== 'tree';
    restartBtn.hidden = mode !== 'interactive';
    for (const btn of modeBtns) {
      const active = btn.dataset.heMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  };

  const applyLocale = async (lang: Locale) => {
    const seq = ++langSeq;
    if (lang === 'zh') {
      for (const el of cacheNodes) {
        const prev = origHtml.get(el);
        if (prev !== undefined) el.innerHTML = prev;
      }
      if (errEl) errEl.hidden = true;
      applyGenderInSubtree(root, currentGender);
      renderInteractive();
      return;
    }

    try {
      const chunk = await fetchHotelEventsChunk(lang);
      if (seq !== langSeq) return;
      const entry = chunk.events[String(graph.id)];
      if (entry) {
        if (nameEl && entry.nameHtml) nameEl.innerHTML = entry.nameHtml;
        if (speakersEl && entry.speakers.length > 0) speakersEl.textContent = entry.speakers.join(' / ');
        const narratorLabel = graph.strings[lang]?.narrator || 'Narration';
        for (const el of lineSpeakerEls) {
          const lid = el.dataset.heLineSpeaker;
          if (!lid) continue;
          const lEntry = entry.lines[lid];
          if (lEntry) {
            el.innerHTML = lEntry.s
              ? lEntry.s
              : `<span class="he-narrator-tag">${narratorLabel}</span>`;
          }
        }
        for (const el of lineTextEls) {
          const lid = el.dataset.heLineText;
          if (!lid) continue;
          const lEntry = entry.lines[lid];
          if (lEntry) el.innerHTML = lEntry.t;
        }
        for (const el of optTitleEls) {
          const oid = el.dataset.heOptTitle;
          if (!oid) continue;
          if (entry.options[oid] !== undefined) el.innerHTML = entry.options[oid];
        }
      }
      if (errEl) errEl.hidden = true;
      applyGenderInSubtree(root, currentGender);
      renderInteractive();
    } catch (err) {
      if (seq !== langSeq) return;
      console.warn('[hotel-event-detail] failed to load locale chunk:', err);
      if (errEl) errEl.hidden = false;
      renderInteractive();
    }
  };

  for (const btn of modeBtns) {
    btn.addEventListener('click', () => {
      const m = btn.dataset.heMode;
      if (m === 'interactive' || m === 'tree') setMode(m);
    });
  }
  for (const btn of genderBtns) {
    btn.addEventListener('click', () => {
      const g = btn.dataset.heGender;
      if (g === 'f' || g === 'm') applyGender(g, true);
    });
  }
  restartBtn.addEventListener('click', resetPlaythrough);

  window.addEventListener('wiki:langchange', (ev) => {
    const next = (ev as CustomEvent<{ lang?: Locale }>).detail?.lang ?? getLang();
    void applyLocale(next);
  });

  // Init
  setMode(currentMode);
  applyGender(currentGender, false);
  resetPlaythrough();
  const initLang = getLang();
  if (initLang !== 'zh') void applyLocale(initLang);
}

initEventsList();
initEventDetail();
