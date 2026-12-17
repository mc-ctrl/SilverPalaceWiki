// Generates content-hashed static JSON payloads before `astro build` / `astro check`:
// 1. public/i18n/{zh,en,ko,zhtw,ja}.<hash>.json  — shared UI chrome dictionary (5 files)
// 2. public/data/items-{lang}.<hash>.json         — 2,619 item list summaries per language
// 3. public/data/equipment-{lang}.<hash>.json     — 1,600 sub-equipment summaries + attribute filters per language
// 4. public/data/catalysts-{lang}.<hash>.json     — 166 Hilbert Hotel catalyst summaries + options per language
// 5. src/generated/asset-manifest.ts              — typed manifest imported by client scripts (zero HTML overhead)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripRichText, renderDialogueRichText } from '../src/data/richText.ts';
import { LOCALES, UI } from '../src/data/i18n.ts';
import { summarizeItemVisibility } from '../src/data/itemVisibility.ts';
import { buildSearchIndexes } from './build-search-index.mjs';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const outputDir = path.join(projectRoot, 'WikiOutput');
const publicI18nDir = path.join(wikiRoot, 'public', 'i18n');
const publicDataDir = path.join(wikiRoot, 'public', 'data');
const generatedDir = path.join(wikiRoot, 'src', 'generated');

function readJson(filename) {
  return JSON.parse(readFileSync(path.join(outputDir, filename), 'utf-8'));
}

function textOf(text, lang) {
  if (!text) return '';
  return stripRichText(text[lang]?.trim() || text.zh?.trim() || '');
}

function toWebpIcon(p) {
  if (!p) return null;
  if (!p.startsWith('/icons/')) return p;
  return p.replace(/\.(png|jpe?g)$/i, '.webp');
}

function hashContent(content) {
  return createHash('sha256').update(content).digest('hex').slice(0, 8);
}

function writeHashed(dir, prefix, data, keepFiles) {
  mkdirSync(dir, { recursive: true });
  const json = JSON.stringify(data);
  const hash = hashContent(json);
  const filename = `${prefix}.${hash}.json`;
  const full = path.join(dir, filename);
  keepFiles.add(filename);
  if (!existsSync(full)) {
    writeFileSync(full, json, 'utf-8');
  }
  return filename;
}

function pruneStale(dir, keepFiles) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (!keepFiles.has(entry)) {
      rmSync(path.join(dir, entry), { force: true });
    }
  }
}

// ---- 1. UI dictionary JSONs (5 files) ----
const keepI18n = new Set();
const i18nManifest = {};
for (const lang of LOCALES) {
  const filename = writeHashed(publicI18nDir, lang, UI[lang], keepI18n);
  i18nManifest[lang] = `/i18n/${filename}`;
}
pruneStale(publicI18nDir, keepI18n);

// ---- 2. Shared raw datasets matching src/data/*.ts filters ----
const rawItems = readJson('items.json');
const sortedRawItems = [...rawItems.items].sort((a, b) => a.id - b.id);
const itemVis = summarizeItemVisibility(sortedRawItems);
const items = itemVis.publicItems;
const itemRarityById = new Map(itemVis.routableItems.map((item) => [item.id, item.rarity]));

const rawEquip = readJson('equipment.json');
const subEquip = [...rawEquip.SubEquipment].sort((a, b) => a.ID - b.ID);
const equipSlots = [...(rawEquip.Slots ?? [])].sort((a, b) => a.ID - b.ID);
const slotById = new Map(equipSlots.map((s) => [s.ID, s]));
const FALLBACK_SLOTS = {
  1: { zh: '头部', en: 'Head', ko: '머리', zhtw: '頭部', ja: '頭', de: 'Kopf', es: 'Cabeza', fr: 'Tête', id: 'Kepala', pt: 'Cabeça', ru: 'Голова', th: 'ศีรษะ' },
  2: { zh: '项链', en: 'Necklace', ko: '목걸이', zhtw: '項鏈', ja: 'ネックレス', de: 'Halskette', es: 'Collar', fr: 'Collier', id: 'Kalung', pt: 'Colar', ru: 'Ожерелье', th: 'สร้อยคอ' },
  3: { zh: '副武器', en: 'Off-Hand', ko: '보조 무기', zhtw: '副武器', ja: '副武器', de: 'Nebenhand', es: 'Mano sec.', fr: 'Main sec.', id: 'Senjata Sekunder', pt: 'Mão Sec.', ru: 'Доп. оружие', th: 'อาวุธรอง' },
  4: { zh: '饰品', en: 'Ornament', ko: '장신구', zhtw: '飾品', ja: '装飾品', de: 'Schmuck', es: 'Adorno', fr: 'Ornement', id: 'Ornamen', pt: 'Ornamento', ru: 'Украшение', th: 'เครื่องประดับ' },
};

const attrRules = readJson('attribute_parse_rules.json');
const NUM_LOCALES = {
  zh: 'zh-CN', en: 'en-US', ko: 'ko-KR', zhtw: 'zh-TW', ja: 'ja-JP',
  de: 'de-DE', es: 'es-ES', fr: 'fr-FR', id: 'id-ID', pt: 'pt-BR', ru: 'ru-RU', th: 'th-TH',
};
function numLocaleOf(lang) {
  return NUM_LOCALES[lang] || 'en-US';
}
function formatAttr(type, value, lang, extraDecimals = 0) {
  const fmt = attrRules.rules[type]?.format ?? attrRules.default_format;
  if (fmt === 'flat') {
    const opts = extraDecimals > 0 ? { minimumFractionDigits: extraDecimals, maximumFractionDigits: extraDecimals } : {};
    return new Intl.NumberFormat(numLocaleOf(lang), opts).format(value);
  }
  return new Intl.NumberFormat(numLocaleOf(lang), {
    style: 'percent',
    minimumFractionDigits: 2 + extraDecimals,
    maximumFractionDigits: 2 + extraDecimals,
  }).format(value / 10000);
}

const rawGems = readJson('wpgem.json');
const gems = [...rawGems.mode_groups.flatMap((g) => g.items)].sort((a, b) => a.id - b.id);

const rawDungeons = readJson('dungeons_wiki_data.json');
const rawAchievements = readJson('achievements.json');
const itemByIdAll = new Map(itemVis.routableItems.map((item) => [item.id, item]));
const ACHIEVEMENT_RARITY_NAMES = {
  1: { zh: '铜', en: 'Bronze', ko: '동', zhtw: '銅', ja: '銅', de: 'Bronze', es: 'Bronce', fr: 'Bronze', id: 'Perunggu', pt: 'Bronze', ru: 'Бронза', th: 'ทองแดง' },
  2: { zh: '银', en: 'Silver', ko: '은', zhtw: '銀', ja: '銀', de: 'Silber', es: 'Plata', fr: 'Argent', id: 'Perak', pt: 'Prata', ru: 'Серебро', th: 'เงิน' },
  3: { zh: '金', en: 'Gold', ko: '금', zhtw: '金', ja: '金', de: 'Gold', es: 'Oro', fr: 'Or', id: 'Emas', pt: 'Ouro', ru: 'Золото', th: 'ทอง' },
};

const keepData = new Set();
const itemsManifest = {};
const equipManifest = {};
const catalystsManifest = {};
const dungeonsManifest = {};
const achievementsManifest = {};

// Build item categories once
const itemCategoriesMap = new Map();
for (const item of items) {
  const key = item.type?.names?.zh?.trim() || `type-${item.type?.item_type ?? 0}`;
  let group = itemCategoriesMap.get(key);
  if (!group) {
    group = { key, names: {}, count: 0 };
    itemCategoriesMap.set(key, group);
  }
  group.count += 1;
  const names = item.type?.names;
  if (names) {
    for (const l of LOCALES) {
      if (!group.names[l] && names[l]?.trim()) group.names[l] = names[l].trim();
    }
  }
}
const itemCategories = [...itemCategoriesMap.values()].sort((a, b) =>
  String(a.names.zh ?? a.key).localeCompare(String(b.names.zh ?? b.key), 'zh-Hans-CN'),
);

for (const lang of LOCALES) {
  // Items list dataset
  const itemRows = items.map((item) => ({
    id: item.id,
    name: textOf(item.names, lang) || `Item ${item.id}`,
    typeName: textOf(item.type?.names, lang) || String(item.type?.item_type ?? ''),
    typeKey: item.type?.names?.zh?.trim() || `type-${item.type?.item_type ?? 0}`,
    rarity: item.rarity,
    icon: toWebpIcon(item.icon),
  }));
  const itemCats = itemCategories.map((c) => ({
    key: c.key,
    label: `${textOf(c.names, lang) || c.key} · ${c.count}`,
  }));
  const itemsFile = writeHashed(publicDataDir, `items-${lang}`, { categories: itemCats, items: itemRows }, keepData);
  itemsManifest[lang] = `/data/${itemsFile}`;

  // Equipment sub list dataset
  const attrSet = new Set();
  const subRows = subEquip.map((equip) => {
    const slotRow = slotById.get(equip.Slot);
    const sName = slotRow
      ? textOf(slotRow.Name, lang)
      : FALLBACK_SLOTS[equip.Slot]?.[lang] || FALLBACK_SLOTS[equip.Slot]?.zh || `Slot ${equip.Slot}`;
    const mainAttrs = (equip.MainAttributes ?? []).map((attr) => {
      const n = textOf(attr.Name, lang);
      if (n) attrSet.add(n);
      return {
        name: n,
        value: formatAttr(attr.Type, attr.PreciseValue ?? attr.Value ?? attr.BaseValue, lang, 1),
      };
    });
    const subAttrNames = (equip.SubAttributes ?? []).map((attr) => {
      const n = textOf(attr.Name, lang);
      if (n) attrSet.add(n);
      return n;
    });
    const attrKeys = Array.from(new Set([...mainAttrs.map((m) => m.name), ...subAttrNames])).filter(Boolean);
    return {
      id: equip.ID,
      name: textOf(equip.Name, lang) || `Equip ${equip.ID}`,
      slotName: sName,
      slot: equip.Slot,
      rarity: itemRarityById.get(equip.ID) ?? 1,
      icon: toWebpIcon(equip.Icon),
      level: equip.EquipmentLevel,
      attrKeys,
      mainAttrs,
    };
  });
  const attrs = [...attrSet].sort((a, b) => a.localeCompare(b, numLocaleOf(lang)));
  const eqFile = writeHashed(publicDataDir, `equipment-${lang}`, { attrs, subs: subRows }, keepData);
  equipManifest[lang] = `/data/${eqFile}`;

  // Catalysts (gems) list dataset
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  const catRows = gems.map((gem) => ({
    id: gem.id,
    name: textOf(gem.names, lang) || `Gem ${gem.id}`,
    typeKey: gem.gem_type,
    typeName: isZhLike ? gem.gem_type_info?.name || '' : gem.gem_type_info?.name_en || gem.gem_type_info?.name || '',
    modeKey: gem.mode_type,
    modeName: isZhLike ? gem.mode_type_desc || '' : gem.mode_type_desc_en || gem.mode_type_desc || '',
    tagKeys: (gem.tags ?? []).map((t) => t.tag_id),
    level: gem.level_max,
    icon: toWebpIcon(gem.icon),
  }));
  const catFile = writeHashed(publicDataDir, `catalysts-${lang}`, { items: catRows }, keepData);
  catalystsManifest[lang] = `/data/${catFile}`;

  // Dungeons list localization & search bundle (offloads ~780 KiB from dungeons/index.html)
  const uiLang = UI[lang];
  const fmtDuration = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s === 0
      ? `${m}${uiLang.minutesLabel}`
      : `${m}${uiLang.minutesLabel} ${s}${uiLang.secondsLabel}`;
  };
  const dunCats = {};
  const dunGroups = {};
  const dunEntries = {};
  const dunRewardItems = {};
  for (const cat of rawDungeons.Categories ?? []) {
    dunCats[cat.CatID] = {
      name: textOf(cat.TabName, lang) || `Category ${cat.CatID}`,
      desc: textOf(cat.TabDesc, lang),
    };
    for (const grp of cat.Groups ?? []) {
      dunGroups[grp.GroupID] = {
        name: textOf(grp.GroupName, lang) || `Group ${grp.GroupID}`,
        desc: textOf(grp.GroupDesc, lang),
      };
      for (const dun of grp.Dungeons ?? []) {
        const dName = textOf(dun.Name, lang) || `Dungeon ${dun.ID}`;
        const dDesc = textOf(dun.Description, lang);
        dunEntries[dun.ID] = {
          name: dName,
          dur: fmtDuration(dun.DungeonTimeSec || 0),
          search: `${dName} ${dDesc}`.toLowerCase(),
        };
        for (const rw of (dun.RewardShow ?? []).slice(0, 5)) {
          if (!(rw.ItemID in dunRewardItems)) {
            const it = itemByIdAll.get(rw.ItemID);
            dunRewardItems[rw.ItemID] = textOf(it?.names, lang) || `Item ${rw.ItemID}`;
          }
        }
      }
    }
  }
  const dunFile = writeHashed(
    publicDataDir,
    `dungeons-${lang}`,
    {
      categories: dunCats,
      groups: dunGroups,
      dungeons: dunEntries,
      items: dunRewardItems,
    },
    keepData,
  );
  dungeonsManifest[lang] = `/data/${dunFile}`;

  // Achievements list localization & search bundle (offloads ~510 KiB from achievements/index.html)
  const achCats = {};
  for (const cat of rawAchievements.categories ?? []) {
    achCats[cat.id] = textOf(cat.names, lang) || `Category ${cat.id}`;
  }
  const achGroups = {};
  for (const grp of rawAchievements.groups ?? []) {
    achGroups[grp.id] = textOf(grp.names, lang) || `Group ${grp.id}`;
  }
  const achRarities = {};
  for (const r of [1, 2, 3]) {
    achRarities[r] = textOf(ACHIEVEMENT_RARITY_NAMES[r], lang) || String(r);
  }
  const achRows = {};
  for (const ach of rawAchievements.achievements ?? []) {
    const aName = textOf(ach.names, lang) || `Achievement ${ach.id}`;
    const fullContent = textOf(ach.contents, lang);
    const firstLine = fullContent.split('\n')[0] || '';
    const shortContent = firstLine.length > 46 ? `${firstLine.slice(0, 46)}…` : firstLine;
    const firstReward = ach.rewards?.items?.[0];
    const rewardItem = firstReward ? itemByIdAll.get(firstReward.id) : null;
    const rewardName = firstReward ? (textOf(rewardItem?.names, lang) || `Item ${firstReward.id}`) : '';
    achRows[ach.id] = {
      name: aName,
      content: shortContent,
      rarity: achRarities[ach.rarity] || String(ach.rarity),
      reward: rewardName,
      search: `${aName} ${fullContent}`.toLowerCase(),
    };
  }
  const achFile = writeHashed(
    publicDataDir,
    `achievements-${lang}`,
    {
      categories: achCats,
      groups: achGroups,
      rarities: achRarities,
      achievements: achRows,
    },
    keepData,
  );
  achievementsManifest[lang] = `/data/${achFile}`;
}

// ---- 2b. Commission dialogue 11-language bucketed chunks (non-zh lazy hydration) ----
const OTHER_LOCALES = LOCALES.filter((l) => l !== 'zh');
const dialoguesManifest = {};
const dialoguesPath = path.join(outputDir, 'commissions_dialogues.json');
let dialogueChunkCount = 0;

if (existsSync(dialoguesPath)) {
  const rawDialogues = JSON.parse(readFileSync(dialoguesPath, 'utf-8'));
  const collectBlockRefs = (blocks, speakerSet, textSet) => {
    for (const b of blocks ?? []) {
      if (b.kind === 'line') {
        if (b.speaker > 0) speakerSet.add(b.speaker);
        if (b.text_id) textSet.add(b.text_id);
      } else if (b.kind === 'choice_group') {
        for (const opt of b.options ?? []) {
          if (opt.text_id) textSet.add(opt.text_id);
          if (opt.unlock_text_id) textSet.add(opt.unlock_text_id);
          collectBlockRefs(opt.blocks, speakerSet, textSet);
        }
      } else if (b.kind === 'var_branch') {
        for (const br of b.branches ?? []) {
          collectBlockRefs(br.blocks, speakerSet, textSet);
        }
      }
    }
  };

  for (const [bucket, taskIds] of Object.entries(rawDialogues.buckets ?? {})) {
    const usedSpeakers = new Set();
    const usedTexts = new Set();
    for (const tid of taskIds) {
      const td = rawDialogues.tasks?.[String(tid)];
      if (!td) continue;
      for (const sc of td.scenarios ?? []) {
        for (const synId of sc.synopses ?? []) usedTexts.add(synId);
        collectBlockRefs(sc.blocks, usedSpeakers, usedTexts);
      }
    }

    dialoguesManifest[bucket] = {};
    for (const lang of OTHER_LOCALES) {
      const protag = {
        f: rawDialogues.protagonist?.female?.[lang]?.trim() || rawDialogues.protagonist?.female?.zh?.trim() || 'Munin',
        m: rawDialogues.protagonist?.male?.[lang]?.trim() || rawDialogues.protagonist?.male?.zh?.trim() || 'Hugin',
      };
      const sMap = {};
      for (const sid of usedSpeakers) {
        const entry = rawDialogues.speakers?.[String(sid)];
        const raw = entry?.[lang]?.trim() || entry?.en?.trim() || entry?.zh?.trim() || '';
        if (raw) sMap[String(sid)] = renderDialogueRichText(raw, protag);
      }
      const tMap = {};
      for (const locId of usedTexts) {
        const entry = rawDialogues.texts?.[String(locId)];
        const raw = entry?.[lang]?.trim() || entry?.en?.trim() || entry?.zh?.trim() || '';
        if (raw) tMap[String(locId)] = renderDialogueRichText(raw, protag);
      }
      const fname = writeHashed(
        publicDataDir,
        `dlg-${bucket}-${lang}`,
        { p: protag, s: sMap, t: tMap },
        keepData,
      );
      dialoguesManifest[bucket][lang] = `/data/${fname}`;
      dialogueChunkCount += 1;
    }
  }
}

pruneStale(publicDataDir, keepData);

// ---- 3. Search indexes (12 files) ----
const { manifest: searchManifest, count: searchCount } = buildSearchIndexes();

// ---- 4. Write src/generated/asset-manifest.ts ----
mkdirSync(generatedDir, { recursive: true });
const manifestSrc = `// Auto-generated by scripts/build-static-data.mjs — DO NOT hand-edit.
import type { Locale } from '../data/i18n';

export type OtherLocale = Exclude<Locale, 'zh'>;
export type ListDataKind = 'items' | 'equipment' | 'catalysts' | 'dungeons' | 'achievements';

export const ASSET_MANIFEST: {
  i18n: Record<Locale, string>;
  data: Record<ListDataKind, Record<Locale, string>>;
  dialogues: Record<string, Record<OtherLocale, string>>;
  search: Record<Locale, string>;
} = ${JSON.stringify(
  {
    i18n: i18nManifest,
    data: {
      items: itemsManifest,
      equipment: equipManifest,
      catalysts: catalystsManifest,
      dungeons: dungeonsManifest,
      achievements: achievementsManifest,
    },
    dialogues: dialoguesManifest,
    search: searchManifest,
  },
  null,
  2,
)};
`;

const manifestPath = path.join(generatedDir, 'asset-manifest.ts');
const prevManifest = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf-8') : '';
if (prevManifest !== manifestSrc) {
  writeFileSync(manifestPath, manifestSrc, 'utf-8');
}

console.log(
  `[build-static-data] items visibility: raw=${itemVis.summary.raw}, public=${itemVis.summary.public}, id_only=${itemVis.summary.idOnly}, needs_review=${itemVis.summary.needsReview}, excluded=${itemVis.summary.excluded} (${JSON.stringify(itemVis.summary.reasons)})`,
);
console.log(
  `[build-static-data] emitted ${keepI18n.size} UI dicts + ${keepData.size - dialogueChunkCount} list datasets + ${dialogueChunkCount} dialogue chunks + ${searchCount} search indexes -> src/generated/asset-manifest.ts`,
);
