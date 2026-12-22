import type { Locale, Strings } from '../data/i18n';
import { CHARACTER_MOTIVE_STRINGS } from '../data/characterMotiveStrings';
import { EQUIPMENT_STRINGS } from '../data/equipmentStrings';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

type RawRow = [
  modIdx: number,
  id: number | string,
  name: string,
  sub: string,
  rarity: number,
  subPath: string,
  shortIcon: string,
];

interface RawSearchPayload {
  v: string;
  m: string[];
  r: RawRow[];
}

interface IndexedEntry {
  modIdx: number;
  modKey: string;
  id: number | string;
  idStr: string;
  name: string;
  nameLow: string;
  sub: string;
  subLow: string;
  rarity: number;
  url: string;
  icon: string;
}

interface DisplaySearchEntry {
  entry: IndexedEntry;
  altItemEntry?: IndexedEntry;
}

interface LoadedIndex {
  modules: string[];
  entries: IndexedEntry[];
  equipSubByKey: Map<string, IndexedEntry>;
  equipMainByKey: Map<string, IndexedEntry>;
  itemByIdStr: Map<string, IndexedEntry>;
}

interface RawEquipIdMap {
  sub: Record<string, { defId: number; defLv: number; defR: number; v: Record<string, [number, number]> }>;
  main: Record<string, { defId: number; defR: number; v: Record<string, number> }>;
  legacyMain: Record<string, ['main', string] | ['item', number]>;
}

interface LoadedEquipIdMap {
  exactSub: Map<string, { key: string; lv: number; r: number; defId: number; isDefault: boolean }>;
  exactMain: Map<string, { key: string; r: number; defId: number; isDefault: boolean }>;
  legacyMain: Map<string, { kind: 'main'; key: string } | { kind: 'item'; id: number }>;
  canonicalItemIdByEquipRoute: Map<string, string>;
}

const MODULE_NAV_KEY: Record<string, keyof Strings> = {
  characters: 'navCharacters',
  acquaintances: 'navAcquaintances',
  motives: 'navMotives',
  equipment: 'navEquipment',
  reactor: 'navReactor',
  items: 'navItems',
  enemies: 'navEnemies',
  dungeons: 'navDungeons',
  abyss: 'navAbyss',
  hotel: 'navHotel',
  achievements: 'navAchievements',
  'memory-vault': 'navMemoryVault',
  'sparrow-mail': 'navSparrowMail',
  'city-affairs': 'navCityAffairs',
  guides: 'navGuides',
  tutorials: 'navTutorials',
  commissions: 'navCommissions',
  changelog: 'navChangelog',
};

const MODULE_ZH_FALLBACK: Record<string, string> = {
  characters: '角色',
  acquaintances: '同谋',
  motives: '动机',
  equipment: '装备',
  reactor: '反应釜',
  items: '物品',
  enemies: '敌人',
  dungeons: '历练',
  abyss: '假想实验',
  hotel: '希尔伯特旅馆',
  achievements: '成就',
  'memory-vault': '记忆宫殿',
  'sparrow-mail': '雀鸟邮件',
  'city-affairs': '城中动向',
  guides: '攻略',
  tutorials: '教程百科',
  commissions: '委托',
  changelog: '更新日志',
};

const MODULE_WEIGHT: Record<string, number> = {
  characters: 12,
  guides: 11,
  motives: 10,
  acquaintances: 8,
  reactor: 7,
  equipment: 6,
  enemies: 5,
  tutorials: 5,
  dungeons: 4,
  abyss: 4,
  'sparrow-mail': 4,
  'city-affairs': 4,
  hotel: 3,
  achievements: 2,
  'memory-vault': 2,
  commissions: 1,
  items: 0,
  changelog: 0,
};

const PAGE_LIMIT = 30;
const indexCache = new Map<Locale, Promise<LoadedIndex>>();
let equipIdMapPromise: Promise<LoadedEquipIdMap> | null = null;
let loadedEquipIdMap: LoadedEquipIdMap | null = null;

let mounted = false;
let dialogEl: HTMLDialogElement | null = null;
let mountEl: HTMLElement | null = null;
let statusEl: HTMLElement | null = null;
let inputEl: HTMLInputElement | null = null;
let clearBtnEl: HTMLButtonElement | null = null;
let pillsEl: HTMLElement | null = null;
let metaEl: HTMLElement | null = null;
let listEl: HTMLElement | null = null;
let moreBtnEl: HTMLButtonElement | null = null;

let activeIndex: LoadedIndex | null = null;
let activeLang: Locale | null = null;
let activeModule = '';
let focusIndex = -1;
let displayLimit = PAGE_LIMIT;
let lastMatched: DisplaySearchEntry[] = [];
let loadSeq = 0;
let basePrefix = '/';

function currentLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function getUi(): Partial<Strings> {
  return window.__wikiI18n?.ui || {};
}

function moduleLabel(modKey: string): string {
  const uiKey = MODULE_NAV_KEY[modKey];
  const val = uiKey ? getUi()[uiKey] : undefined;
  return typeof val === 'string' && val ? val : MODULE_ZH_FALLBACK[modKey] || modKey;
}

function loadEquipmentIdMap(): Promise<LoadedEquipIdMap> {
  if (!equipIdMapPromise) {
    const rawUrl = ASSET_MANIFEST.equipmentIdMap;
    const url = rawUrl.startsWith('/') ? basePrefix + rawUrl.slice(1) : rawUrl;
    const req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch equipment ID map (${res.status}): ${url}`);
        return res.json() as Promise<RawEquipIdMap>;
      })
      .then((raw) => {
        const exactSub = new Map<string, { key: string; lv: number; r: number; defId: number; isDefault: boolean }>();
        const exactMain = new Map<string, { key: string; r: number; defId: number; isDefault: boolean }>();
        const legacyMain = new Map<string, { kind: 'main'; key: string } | { kind: 'item'; id: number }>();
        const canonicalItemIdByEquipRoute = new Map<string, string>();

        for (const [key, grp] of Object.entries(raw.sub ?? {})) {
          canonicalItemIdByEquipRoute.set(`sub:${key}`, String(grp.defId));
          for (const [idStr, [lv, r]] of Object.entries(grp.v ?? {})) {
            exactSub.set(idStr, {
              key,
              lv,
              r,
              defId: grp.defId,
              isDefault: lv === grp.defLv && r === grp.defR,
            });
          }
        }
        for (const [key, grp] of Object.entries(raw.main ?? {})) {
          canonicalItemIdByEquipRoute.set(`main:${key}`, String(grp.defId));
          for (const [idStr, r] of Object.entries(grp.v ?? {})) {
            exactMain.set(idStr, {
              key,
              r,
              defId: grp.defId,
              isDefault: r === grp.defR,
            });
          }
        }
        for (const [legacyIdStr, target] of Object.entries(raw.legacyMain ?? {})) {
          if (target[0] === 'main') {
            legacyMain.set(legacyIdStr, { kind: 'main', key: target[1] });
          } else {
            legacyMain.set(legacyIdStr, { kind: 'item', id: target[1] });
          }
        }
        const built: LoadedEquipIdMap = {
          exactSub,
          exactMain,
          legacyMain,
          canonicalItemIdByEquipRoute,
        };
        loadedEquipIdMap = built;
        return built;
      })
      .catch((err) => {
        if (equipIdMapPromise === req) equipIdMapPromise = null;
        throw err;
      });
    equipIdMapPromise = req;
  }
  return equipIdMapPromise;
}

function loadIndex(lang: Locale): Promise<LoadedIndex> {
  let promise = indexCache.get(lang);
  if (!promise) {
    const url = ASSET_MANIFEST.search[lang];
    const req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch search index (${res.status}): ${url}`);
        return res.json() as Promise<RawSearchPayload>;
      })
      .then((payload) => {
        const modules = payload.m;
        const equipSubByKey = new Map<string, IndexedEntry>();
        const equipMainByKey = new Map<string, IndexedEntry>();
        const itemByIdStr = new Map<string, IndexedEntry>();
        const entries: IndexedEntry[] = payload.r.map((row) => {
          const [modIdx, id, name, sub, rarity, subPath, shortIcon] = row;
          const modKey = modules[modIdx] || 'items';
          const relUrl = subPath
            ? subPath.includes('#')
              ? `${modKey}/${subPath}${id}`
              : `${modKey}/${subPath}/${id}/`
            : `${modKey}/${id}/`;
          const icon = shortIcon
            ? shortIcon.startsWith('/')
              ? basePrefix + shortIcon.slice(1)
              : `${basePrefix}icons/${shortIcon}`
            : '';
          const entry: IndexedEntry = {
            modIdx,
            modKey,
            id,
            idStr: String(id).toLowerCase(),
            name,
            nameLow: name.toLowerCase(),
            sub,
            subLow: sub.toLowerCase(),
            rarity,
            url: basePrefix + relUrl,
            icon,
          };
          if (modKey === 'equipment' && subPath === 'sub') {
            equipSubByKey.set(String(id), entry);
          } else if (modKey === 'equipment' && subPath === 'main') {
            equipMainByKey.set(String(id), entry);
          } else if (modKey === 'items') {
            itemByIdStr.set(String(id), entry);
          }
          return entry;
        });
        return { modules, entries, equipSubByKey, equipMainByKey, itemByIdStr };
      })
      .catch((err) => {
        if (indexCache.get(lang) === req) {
          indexCache.delete(lang);
        }
        throw err;
      });
    indexCache.set(lang, req);
    promise = req;
  }
  return promise;
}

function highlightText(text: string, tokens: string[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (!text || tokens.length === 0) {
    frag.appendChild(document.createTextNode(text));
    return frag;
  }
  const escaped = tokens
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) {
    frag.appendChild(document.createTextNode(text));
    return frag;
  }
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      frag.appendChild(document.createTextNode(text.slice(last, m.index)));
    }
    const mark = document.createElement('mark');
    mark.textContent = m[0];
    frag.appendChild(mark);
    last = m.index + m[0].length;
    if (m[0].length === 0) break;
  }
  if (last < text.length) {
    frag.appendChild(document.createTextNode(text.slice(last)));
  }
  return frag;
}

function scoreEntry(entry: IndexedEntry, fullQuery: string, tokens: string[], modLabelLow: string): number {
  for (const tok of tokens) {
    if (
      !entry.nameLow.includes(tok) &&
      !entry.subLow.includes(tok) &&
      !entry.idStr.includes(tok) &&
      !modLabelLow.includes(tok)
    ) {
      return -1;
    }
  }

  let score = MODULE_WEIGHT[entry.modKey] ?? 0;
  if (entry.idStr === fullQuery) score += 200;
  else if (entry.nameLow === fullQuery) score += 160;
  else if (entry.nameLow.startsWith(fullQuery)) score += 100;
  else if (entry.nameLow.includes(fullQuery)) score += 60;

  for (const tok of tokens) {
    if (entry.nameLow.startsWith(tok)) score += 30;
    else if (entry.nameLow.includes(tok)) score += 20;
    else if (entry.idStr.includes(tok)) score += 18;
    else score += 8;
  }
  return score;
}

function renderPills(modules: string[], counts: Map<string, number> | null): void {
  if (!pillsEl) return;
  pillsEl.textContent = '';
  const allLabel = getUi().allLabel || '全部';

  const makePill = (key: string, label: string, count: number | null) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-pill' + (activeModule === key ? ' is-active' : '');
    btn.dataset.mod = key;
    btn.setAttribute('aria-pressed', String(activeModule === key));
    const textSpan = document.createElement('span');
    textSpan.textContent = label;
    btn.appendChild(textSpan);
    if (count !== null) {
      const numSpan = document.createElement('span');
      numSpan.className = 'search-pill__count';
      numSpan.textContent = String(count);
      btn.appendChild(numSpan);
    }
    pillsEl!.appendChild(btn);
  };

  let totalMatches = 0;
  if (counts) {
    for (const c of counts.values()) totalMatches += c;
  }
  makePill('', allLabel, counts ? totalMatches : null);

  for (const modKey of modules) {
    const c = counts ? (counts.get(modKey) ?? 0) : null;
    if (counts && c === 0 && activeModule !== modKey) continue;
    makePill(modKey, moduleLabel(modKey), c);
  }
}

function renderQuickLinks(modules: string[]): void {
  if (!listEl || !metaEl || !moreBtnEl) return;
  metaEl.textContent = '';
  metaEl.hidden = true;
  moreBtnEl.hidden = true;
  listEl.textContent = '';

  const grid = document.createElement('div');
  grid.className = 'search-quick-grid';
  for (const modKey of modules) {
    const a = document.createElement('a');
    a.className = 'search-quick-card';
    a.href = `${basePrefix}${modKey}/`;
    const name = document.createElement('span');
    name.className = 'search-quick-card__name';
    name.textContent = moduleLabel(modKey);
    const arrow = document.createElement('span');
    arrow.className = 'search-quick-card__arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    a.append(name, arrow);
    grid.appendChild(a);
  }
  listEl.appendChild(grid);
  focusIndex = -1;
}

function renderResultItem(item: DisplaySearchEntry, tokens: string[]): HTMLElement {
  const { entry, altItemEntry } = item;
  const a = document.createElement('a');
  a.className = 'search-result';
  a.href = entry.url;

  const iconBox = document.createElement('span');
  iconBox.className =
    entry.rarity >= 1 && entry.rarity <= 5
      ? `search-result__icon capsule cap-${entry.rarity}`
      : 'search-result__icon search-result__icon--neutral';
  if (entry.icon) {
    const img = document.createElement('img');
    img.src = entry.icon;
    img.alt = '';
    img.loading = 'lazy';
    iconBox.appendChild(img);
  } else if (entry.modKey === 'guides') {
    const glyph = document.createElement('span');
    glyph.className = 'tint-icon search-result__guide-icon';
    glyph.style.setProperty('--icon-src', `url('${basePrefix}icons/Title/icon_title_tutorial.webp')`);
    glyph.setAttribute('aria-hidden', 'true');
    iconBox.appendChild(glyph);
  } else {
    const dot = document.createElement('span');
    dot.className = 'drop';
    dot.setAttribute('aria-hidden', 'true');
    iconBox.appendChild(dot);
  }

  const body = document.createElement('span');
  body.className = 'search-result__body';
  const nameEl = document.createElement('span');
  nameEl.className = 'search-result__name';
  nameEl.appendChild(highlightText(entry.name, tokens));
  body.appendChild(nameEl);

  if (entry.sub) {
    const subEl = document.createElement('span');
    subEl.className = 'search-result__sub';
    subEl.appendChild(highlightText(entry.sub, tokens));
    body.appendChild(subEl);
  }

  const trailing = document.createElement('span');
  trailing.className = 'search-result__meta';
  const badge = document.createElement('span');
  badge.className = 'search-result__badge';
  badge.textContent = moduleLabel(entry.modKey);
  const idEl = document.createElement('span');
  idEl.className = 'search-result__id';
  idEl.textContent = `#${entry.id}`;
  trailing.append(badge, idEl);

  a.append(iconBox, body, trailing);

  if (!altItemEntry) return a;

  // B5.3：同 ID 动机与物品合并为单行，主链进动机详情，独立兄弟次级链进物品页（避免嵌套 <a>）
  const row = document.createElement('div');
  row.className = 'search-result-row';
  const altLink = document.createElement('a');
  altLink.className = 'search-result__alt';
  altLink.href = altItemEntry.url;
  const cm = CHARACTER_MOTIVE_STRINGS[currentLang()] ?? CHARACTER_MOTIVE_STRINGS.en;
  altLink.textContent = cm.searchAltItemLabel;
  altLink.setAttribute('aria-label', `${altItemEntry.name} · ${cm.searchAltItemLabel}`);
  row.append(a, altLink);
  return row;
}

function syncFocusClass(): void {
  if (!listEl) return;
  const items = Array.from(listEl.querySelectorAll<HTMLElement>('.search-result'));
  items.forEach((item, idx) => {
    item.classList.toggle('is-focused', idx === focusIndex);
  });
  if (focusIndex >= 0 && items[focusIndex]) {
    items[focusIndex].scrollIntoView({ block: 'nearest' });
  }
}

function renderResults(resetLimit = true): void {
  if (!activeIndex || !inputEl || !listEl || !metaEl || !moreBtnEl || !clearBtnEl) return;

  const rawQuery = inputEl.value.trim();
  clearBtnEl.hidden = rawQuery.length === 0;

  if (!rawQuery) {
    if (pillsEl) pillsEl.hidden = true;
    renderQuickLinks(activeIndex.modules);
    lastMatched = [];
    return;
  }
  if (pillsEl) pillsEl.hidden = false;

  const fullQuery = rawQuery.toLowerCase();
  const tokens = fullQuery.split(/\s+/).filter(Boolean);
  const modLabelLowCache = new Map<string, string>();
  for (const m of activeIndex.modules) {
    modLabelLowCache.set(m, moduleLabel(m).toLowerCase());
  }

  const counts = new Map<string, number>();
  const scored: Array<{ entry: IndexedEntry; score: number }> = [];

  // B3: Exact 8-digit equipment ID lookup via shared language-independent ID map
  let exactEquipSynthesized: {
    equipEntry?: IndexedEntry;
    itemEntry?: IndexedEntry;
    canonicalItemIdToDedupe?: string;
  } | null = null;

  if (/^\d{8}$/.test(fullQuery) && loadedEquipIdMap) {
    const eqStrings = EQUIPMENT_STRINGS[currentLang()] ?? EQUIPMENT_STRINGS.en;
    const subHit = loadedEquipIdMap.exactSub.get(fullQuery);
    const mainHit = loadedEquipIdMap.exactMain.get(fullQuery);
    const legacyHit = loadedEquipIdMap.legacyMain.get(fullQuery);

    if (subHit) {
      const tpl = activeIndex.equipSubByKey.get(subHit.key);
      if (tpl) {
        const tierQuery = subHit.isDefault ? '' : `?lv=${subHit.lv}&r=${subHit.r}`;
        const tierLabel = `Lv.${subHit.lv} ${'★'.repeat(subHit.r)}`;
        const eqEntry: IndexedEntry = {
          ...tpl,
          id: Number(fullQuery),
          idStr: fullQuery,
          rarity: subHit.r,
          sub: [eqStrings.exactIdMatchBadge, tierLabel, tpl.sub].filter(Boolean).join(' · '),
          subLow: '',
          url: `${basePrefix}equipment/sub/${subHit.key}/${tierQuery}`,
        };
        const itemTpl = activeIndex.itemByIdStr.get(String(subHit.defId));
        const itemEntry: IndexedEntry | undefined = itemTpl
          ? {
              ...itemTpl,
              id: Number(fullQuery),
              idStr: fullQuery,
              rarity: subHit.r,
              url: `${basePrefix}items/${subHit.defId}/${tierQuery}`,
            }
          : undefined;
        exactEquipSynthesized = {
          equipEntry: eqEntry,
          itemEntry,
          canonicalItemIdToDedupe: String(subHit.defId),
        };
      }
    } else if (mainHit) {
      const tpl = activeIndex.equipMainByKey.get(mainHit.key);
      if (tpl) {
        const tierQuery = mainHit.isDefault ? '' : `?r=${mainHit.r}`;
        const eqEntry: IndexedEntry = {
          ...tpl,
          id: Number(fullQuery),
          idStr: fullQuery,
          rarity: mainHit.r,
          sub: [eqStrings.exactIdMatchBadge, '★'.repeat(mainHit.r), tpl.sub].filter(Boolean).join(' · '),
          subLow: '',
          url: `${basePrefix}equipment/main/${mainHit.key}/${tierQuery}`,
        };
        const itemTpl = activeIndex.itemByIdStr.get(String(mainHit.defId));
        const itemEntry: IndexedEntry | undefined = itemTpl
          ? {
              ...itemTpl,
              id: Number(fullQuery),
              idStr: fullQuery,
              rarity: mainHit.r,
              url: `${basePrefix}items/${mainHit.defId}/${tierQuery}`,
            }
          : undefined;
        exactEquipSynthesized = {
          equipEntry: eqEntry,
          itemEntry,
          canonicalItemIdToDedupe: String(mainHit.defId),
        };
      }
    } else if (legacyHit) {
      if (legacyHit.kind === 'main') {
        const tpl = activeIndex.equipMainByKey.get(legacyHit.key);
        if (tpl) {
          const eqEntry: IndexedEntry = {
            ...tpl,
            id: Number(fullQuery),
            idStr: fullQuery,
            sub: [eqStrings.exactIdMatchBadge, tpl.sub].filter(Boolean).join(' · '),
            subLow: '',
            url: `${basePrefix}equipment/main/${legacyHit.key}/`,
          };
          const itemEntry: IndexedEntry = {
            modIdx: activeIndex.modules.indexOf('items'),
            modKey: 'items',
            id: Number(fullQuery),
            idStr: fullQuery,
            name: tpl.name,
            nameLow: tpl.nameLow,
            sub: `#${fullQuery}`,
            subLow: fullQuery,
            rarity: tpl.rarity,
            url: `${basePrefix}items/${fullQuery}/`,
            icon: tpl.icon,
          };
          exactEquipSynthesized = { equipEntry: eqEntry, itemEntry };
        }
      } else {
        const itemEntry: IndexedEntry = {
          modIdx: activeIndex.modules.indexOf('items'),
          modKey: 'items',
          id: legacyHit.id,
          idStr: String(legacyHit.id),
          name: `#${legacyHit.id}`,
          nameLow: String(legacyHit.id),
          sub: eqStrings.exactIdMatchBadge,
          subLow: '',
          rarity: 5,
          url: `${basePrefix}items/${legacyHit.id}/`,
          icon: '',
        };
        exactEquipSynthesized = { itemEntry };
      }
    }
  }

  for (const entry of activeIndex.entries) {
    // Avoid duplicating the canonical item when exactEquipSynthesized already handled that 8-digit ID
    if (
      exactEquipSynthesized?.canonicalItemIdToDedupe &&
      entry.modKey === 'items' &&
      entry.idStr === exactEquipSynthesized.canonicalItemIdToDedupe &&
      fullQuery === exactEquipSynthesized.canonicalItemIdToDedupe
    ) {
      continue;
    }
    const score = scoreEntry(entry, fullQuery, tokens, modLabelLowCache.get(entry.modKey) || '');
    if (score < 0) continue;
    counts.set(entry.modKey, (counts.get(entry.modKey) ?? 0) + 1);
    if (!activeModule || entry.modKey === activeModule) {
      scored.push({ entry, score });
    }
  }

  if (exactEquipSynthesized?.equipEntry) {
    counts.set('equipment', (counts.get('equipment') ?? 0) + 1);
    if (!activeModule || activeModule === 'equipment') {
      scored.push({ entry: exactEquipSynthesized.equipEntry, score: 500 });
    }
  }
  if (exactEquipSynthesized?.itemEntry) {
    counts.set('items', (counts.get('items') ?? 0) + 1);
    if (activeModule === 'items' || !exactEquipSynthesized.equipEntry) {
      scored.push({ entry: exactEquipSynthesized.itemEntry, score: 450 });
    }
  }

  if (activeModule && !counts.has(activeModule)) {
    activeModule = '';
    for (const entry of activeIndex.entries) {
      const score = scoreEntry(entry, fullQuery, tokens, modLabelLowCache.get(entry.modKey) || '');
      if (score >= 0) scored.push({ entry, score });
    }
    if (exactEquipSynthesized?.equipEntry) {
      scored.push({ entry: exactEquipSynthesized.equipEntry, score: 500 });
    } else if (exactEquipSynthesized?.itemEntry) {
      scored.push({ entry: exactEquipSynthesized.itemEntry, score: 450 });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.entry.rarity !== a.entry.rarity) return b.entry.rarity - a.entry.rarity;
    return Number(a.entry.id) - Number(b.entry.id) || a.entry.idStr.localeCompare(b.entry.idStr);
  });

  // B5.3 & B3：在「全部」视图下，将同 ID 动机、同模板装备与其对应物品记录合并为单行（保留独立次级「物品页」直达动作）
  if (!activeModule) {
    const itemById = new Map<string, IndexedEntry>();
    const motiveIdSet = new Set<string>();
    const equipCanonicalItemIds = new Set<string>();
    const equipCanonicalByEntry = new Map<IndexedEntry, string>();

    for (const s of scored) {
      if (s.entry.modKey === 'motives') {
        motiveIdSet.add(s.entry.idStr);
      } else if (s.entry.modKey === 'equipment' && loadedEquipIdMap) {
        const subMatch = s.entry.url.match(/\/equipment\/(sub|main)\/([^/?#]+)\//);
        if (subMatch) {
          const canonId = loadedEquipIdMap.canonicalItemIdByEquipRoute.get(
            `${subMatch[1]}:${subMatch[2]}`,
          );
          if (canonId) {
            equipCanonicalItemIds.add(canonId);
            equipCanonicalByEntry.set(s.entry, canonId);
          }
        }
      }
    }
    for (const s of scored) {
      if (
        s.entry.modKey === 'items' &&
        (motiveIdSet.has(s.entry.idStr) || equipCanonicalItemIds.has(s.entry.idStr))
      ) {
        itemById.set(s.entry.idStr, s.entry);
      }
    }
    const merged: DisplaySearchEntry[] = [];
    for (const s of scored) {
      if (s.entry.modKey === 'items' && itemById.has(s.entry.idStr)) continue;
      if (exactEquipSynthesized?.equipEntry && s.entry === exactEquipSynthesized.equipEntry) {
        merged.push({ entry: s.entry, altItemEntry: exactEquipSynthesized.itemEntry });
      } else if (s.entry.modKey === 'motives') {
        merged.push({ entry: s.entry, altItemEntry: itemById.get(s.entry.idStr) });
      } else if (s.entry.modKey === 'equipment') {
        const canonId = equipCanonicalByEntry.get(s.entry);
        merged.push({
          entry: s.entry,
          altItemEntry: canonId ? itemById.get(canonId) : undefined,
        });
      } else {
        merged.push({ entry: s.entry });
      }
    }
    lastMatched = merged;
  } else {
    lastMatched = scored.map((s) => ({ entry: s.entry }));
  }
  if (resetLimit) displayLimit = PAGE_LIMIT;

  renderPills(activeIndex.modules, counts);

  listEl.textContent = '';
  const ui = getUi();

  if (lastMatched.length === 0) {
    metaEl.hidden = true;
    moreBtnEl.hidden = true;
    const empty = document.createElement('p');
    empty.className = 'search-modal__status';
    empty.textContent = ui.noResults || '没有符合筛选条件的结果。';
    listEl.appendChild(empty);
    focusIndex = -1;
    return;
  }

  const slice = lastMatched.slice(0, displayLimit);
  const countTpl = ui.resultCount || '显示 {from}–{to} / 共 {total} 条';
  metaEl.textContent = countTpl
    .replace('{from}', '1')
    .replace('{to}', String(slice.length))
    .replace('{total}', String(lastMatched.length));
  metaEl.hidden = false;

  const frag = document.createDocumentFragment();
  for (const entry of slice) {
    frag.appendChild(renderResultItem(entry, tokens));
  }
  listEl.appendChild(frag);

  if (lastMatched.length > slice.length) {
    moreBtnEl.hidden = false;
    moreBtnEl.textContent = `+${Math.min(PAGE_LIMIT, lastMatched.length - slice.length)} (${slice.length} / ${lastMatched.length})`;
  } else {
    moreBtnEl.hidden = true;
  }

  focusIndex = 0;
  syncFocusClass();
}

function syncInputPlaceholder(): void {
  if (!inputEl || !dialogEl) return;
  const placeholder = getUi().searchTriggerPlaceholder || dialogEl.dataset.placeholder || '';
  if (placeholder) inputEl.placeholder = placeholder;
}

async function ensureLanguageLoaded(lang: Locale): Promise<void> {
  if (!statusEl || !dialogEl) return;
  if (activeIndex && activeLang === lang) {
    statusEl.hidden = true;
    statusEl.textContent = '';
    return;
  }
  const seq = ++loadSeq;
  const ui = getUi();
  statusEl.textContent = ui.loadingDataLabel || '正在加载数据…';
  statusEl.hidden = false;
  try {
    const [idx] = await Promise.all([
      loadIndex(lang),
      loadEquipmentIdMap().catch(() => null),
    ]);
    if (seq !== loadSeq) return;
    activeIndex = idx;
    activeLang = lang;
    statusEl.hidden = true;
    statusEl.textContent = '';
    renderResults(false);
  } catch (err) {
    console.warn('[wiki-search] failed to load search index:', err);
    if (seq !== loadSeq) return;
    const retryUi = getUi();
    statusEl.textContent = '';
    const msg = document.createElement('span');
    msg.textContent = retryUi.searchLoadErrorNotice || '搜索索引加载失败，请重试';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn search-retry-btn';
    retryBtn.textContent = retryUi.retryLabel || '重试';
    retryBtn.addEventListener('click', () => {
      void ensureLanguageLoaded(lang);
    });
    statusEl.append(msg, retryBtn);
    statusEl.hidden = false;
  }
}

function mountSearchDom(): void {
  if (mounted) return;
  dialogEl = document.getElementById('wiki-search-modal') as HTMLDialogElement | null;
  mountEl = document.getElementById('wiki-search-mount');
  statusEl = document.getElementById('wiki-search-status');
  if (!dialogEl || !mountEl || !statusEl) return;
  mounted = true;

  basePrefix = dialogEl.dataset.searchPrefix || '/';

  mountEl.innerHTML = `
    <div class="search-box">
      <svg class="search-box__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input id="wiki-search-input" class="search-box__input" type="search" autocomplete="off" spellcheck="false" />
      <button id="wiki-search-clear" class="search-box__clear" type="button" hidden aria-label="Clear">×</button>
    </div>
    <div id="wiki-search-pills" class="search-pills" role="group"></div>
    <div id="wiki-search-meta" class="search-meta" hidden></div>
    <div id="wiki-search-list" class="search-results" role="listbox"></div>
    <button id="wiki-search-more" class="search-more-btn" type="button" hidden></button>
  `;

  inputEl = document.getElementById('wiki-search-input') as HTMLInputElement | null;
  clearBtnEl = document.getElementById('wiki-search-clear') as HTMLButtonElement | null;
  pillsEl = document.getElementById('wiki-search-pills');
  metaEl = document.getElementById('wiki-search-meta');
  listEl = document.getElementById('wiki-search-list');
  moreBtnEl = document.getElementById('wiki-search-more') as HTMLButtonElement | null;

  syncInputPlaceholder();

  let isComposing = false;
  inputEl?.addEventListener('compositionstart', () => {
    isComposing = true;
  });
  inputEl?.addEventListener('compositionend', () => {
    isComposing = false;
    renderResults(true);
  });

  inputEl?.addEventListener('input', () => {
    if (!isComposing) renderResults(true);
  });

  clearBtnEl?.addEventListener('click', () => {
    if (!inputEl) return;
    inputEl.value = '';
    activeModule = '';
    renderResults(true);
    inputEl.focus();
  });

  pillsEl?.addEventListener('click', (e) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('.search-pill');
    if (!btn) return;
    const mod = btn.dataset.mod ?? '';
    activeModule = activeModule === mod && mod !== '' ? '' : mod;
    renderResults(true);
    // 仅鼠标点击时回到输入框；键盘回车/空格激活时保持按钮可达性或返回输入框
    if (e.detail > 0) inputEl?.focus();
  });

  moreBtnEl?.addEventListener('click', () => {
    displayLimit += PAGE_LIMIT;
    renderResults(false);
  });

  dialogEl.addEventListener('keydown', (e) => {
    if (!listEl || !inputEl) return;
    // 输入法组字期间跳过结果快捷键
    if (isComposing || e.isComposing || e.key === 'Process') return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;

    const active = document.activeElement;
    // 仅在搜索输入框内拦截 Enter 与方向键快捷导航，保留按钮/链接的原生激活行为
    if (e.key === 'Enter') {
      if (active !== inputEl) return;
      const items = Array.from(listEl.querySelectorAll<HTMLAnchorElement>('.search-result'));
      if (items.length === 0 || focusIndex < 0 || !items[focusIndex]) return;
      e.preventDefault();
      items[focusIndex].click();
      return;
    }

    if (active !== inputEl && !listEl.contains(active)) return;
    const items = Array.from(listEl.querySelectorAll<HTMLAnchorElement>('.search-result'));
    if (items.length === 0) return;

    e.preventDefault();
    if (e.key === 'ArrowDown') {
      focusIndex = (focusIndex + 1) % items.length;
    } else {
      focusIndex = focusIndex <= 0 ? items.length - 1 : focusIndex - 1;
    }
    syncFocusClass();
  });

  window.addEventListener('wiki:langchange', () => {
    syncInputPlaceholder();
    const lang = currentLang();
    if (dialogEl?.open) {
      void ensureLanguageLoaded(lang);
    } else if (activeLang !== lang) {
      activeIndex = null;
      activeLang = null;
    }
  });
}

export function openSearchModal(): void {
  mountSearchDom();
  if (!dialogEl) return;
  if (!dialogEl.open) dialogEl.showModal();
  syncInputPlaceholder();
  void ensureLanguageLoaded(currentLang());
  requestAnimationFrame(() => {
    if (inputEl) {
      inputEl.focus();
      inputEl.select();
    }
  });
}
