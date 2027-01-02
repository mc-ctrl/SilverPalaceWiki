// Generates content-hashed static JSON payloads before `astro build` / `astro check`:
// 1. public/i18n/{zh,en,ko,zhtw,ja}.<hash>.json  — shared UI chrome dictionary (5 files)
// 2. public/data/items-{lang}.<hash>.json         — 2,619 item list summaries per language
// 3. public/data/equipment-{lang}.<hash>.json     — 64 grouped sub-equipment + 29 grouped main-equipment summaries per language
// 4. public/_redirects                            — idempotent v1.0 legacy sub/main-equipment 301 redirect blocks
// 4. public/data/catalysts-{lang}.<hash>.json     — 166 Hilbert Hotel catalyst summaries + options per language
// 5. src/generated/asset-manifest.ts              — typed manifest imported by client scripts (zero HTML overhead)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRichText, stripRichText, renderDialogueRichText } from '../src/data/richText.ts';
import { LOCALES, UI } from '../src/data/i18n.ts';
import { MEMORY_VAULT_STRINGS } from '../src/data/memoryVaultStrings.ts';
import { BLESSING_STRINGS } from '../src/data/hotelStrings.ts';
import { GEM_STRINGS } from '../src/data/hotelExpansionStrings.ts';
import { DUNGEON_STRINGS } from '../src/data/dungeonStrings.ts';
import { EQUIPMENT_STRINGS } from '../src/data/equipmentStrings.ts';
import { CHARACTER_ACTION_STRINGS } from '../src/data/characterActionStrings.ts';
import { sanitizeCharacterActionShard } from '../src/data/characterActions.ts';
import { ENEMY_MOVE_STRINGS } from '../src/data/enemyMoveStrings.ts';
import { sanitizeEnemyMovesShard } from '../src/data/enemyMoves.ts';
import {
  buildDisambiguatedAttrOptions,
  buildMainGroupSummary,
  buildSubGroupSummary,
  equipNumLocale,
} from '../src/data/equipmentCalc.ts';
import {
  BLESSING_ARCHETYPE_ORDER,
  BLESSING_ROLE_ORDER,
  blessingQualityTier,
  isTalentUnlockedBlessing,
  summarizeBlessings,
} from '../src/data/hotelBlessings.ts';
import { summarizeGems } from '../src/data/hotelVisibility.ts';
import { classifyItemVisibility, summarizeItemVisibility } from '../src/data/itemVisibility.ts';
import {
  buildEquipmentItemGroups,
  buildItemSubMeta,
  buildItemVariantBadge,
} from '../src/data/itemGroups.ts';
import {
  groupSubEquipment,
  isLegacyV1SubEquipment,
  MAX_LEGACY_SUB_REDIRECTS,
} from '../src/data/subEquipmentGroups.ts';
import {
  groupMainEquipment,
  isLegacyV1ActiveMainEquipment,
  MAX_LEGACY_MAIN_REDIRECTS,
} from '../src/data/mainEquipmentGroups.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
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
const rawEquip = readJson('equipment.json');
const equipItemGrouping = buildEquipmentItemGroups(sortedRawItems, rawEquip);
const itemVis = summarizeItemVisibility(sortedRawItems, {
  collapsedVariantIds: equipItemGrouping.collapsedEquipmentVariantIds,
});
const items = itemVis.publicItems;
const nonExcludedRawItems = sortedRawItems.filter((item) => (item.names?.zh ?? '').trim() !== '作废');
const itemRarityById = new Map(nonExcludedRawItems.map((item) => [item.id, item.rarity]));

const rawChars = readJson('characters.json');
const charNamesById = new Map((rawChars.characters ?? []).map((c) => [c.id, c.names]));
const getCharName = (cid, lang) => {
  const names = charNamesById.get(cid);
  return names ? textOf(names, lang) || `#${cid}` : `#${cid}`;
};

const subEquip = [...rawEquip.SubEquipment].sort((a, b) => a.ID - b.ID);
const { groups: subGroups } = groupSubEquipment(subEquip, (id) => itemRarityById.get(id) ?? 1);
const mainEquip = [...rawEquip.MainEquipment].sort((a, b) => a.ID - b.ID);
const {
  groups: mainGroups,
  legacyRedirectTargetById: legacyMainTargetById,
} = groupMainEquipment(mainEquip, (id) => itemRarityById.get(id) ?? 1);
const equipSlots = [...(rawEquip.Slots ?? [])].sort((a, b) => a.ID - b.ID);
const slotById = new Map(equipSlots.map((s) => [s.ID, s]));
const FALLBACK_SLOTS = {
  1: { zh: '头部', en: 'Head', ko: '머리', zhtw: '頭部', ja: '頭', de: 'Kopf', es: 'Cabeza', fr: 'Tête', id: 'Kepala', pt: 'Cabeça', ru: 'Голова', th: 'ศีรษะ' },
  2: { zh: '项链', en: 'Necklace', ko: '목걸이', zhtw: '項鏈', ja: 'ネックレス', de: 'Halskette', es: 'Collar', fr: 'Collier', id: 'Kalung', pt: 'Colar', ru: 'Ожерелье', th: 'สร้อยคอ' },
  3: { zh: '副武器', en: 'Off-Hand', ko: '보조 무기', zhtw: '副武器', ja: '副武器', de: 'Nebenhand', es: 'Mano sec.', fr: 'Main sec.', id: 'Senjata Sekunder', pt: 'Mão Sec.', ru: 'Доп. оружие', th: 'อาวุธรอง' },
  4: { zh: '饰品', en: 'Ornament', ko: '장신구', zhtw: '飾品', ja: '装飾品', de: 'Schmuck', es: 'Adorno', fr: 'Ornement', id: 'Ornamen', pt: 'Ornamento', ru: 'Украшение', th: 'เครื่องประดับ' },
};

const attrRules = readJson('attribute_parse_rules.json');
function attrFormatOf(type) {
  const rule = attrRules.rules[type];
  const fmt = rule?.format ?? attrRules.default_format;
  if (!fmt) {
    throw new Error(`[build-static-data] Unregistered attribute type: ${type}`);
  }
  return fmt;
}
function numLocaleOf(lang) {
  return equipNumLocale(lang);
}

const rawGems = readJson('wpgem.json');
const allGems = [...rawGems.mode_groups.flatMap((g) => g.items)].sort((a, b) => a.id - b.id);
const gemVis = summarizeGems(allGems);
const publicGems = gemVis.publicGems;

const rawHotel = readJson('hotel.json');
const gemUnlockTalentSet = new Set();
for (const tn of rawHotel.talent_nodes ?? []) {
  for (const gid of tn.gem_ids ?? []) gemUnlockTalentSet.add(gid);
}

const rawBlessings = readJson('wantedposterbless.json');
const allBlessings = [...rawBlessings.categories.flatMap((c) => c.items)].sort((a, b) => a.id - b.id);
const blessingVis = summarizeBlessings(allBlessings);
const publicBlessings = blessingVis.publicBlessings;

function fillParams(text, values) {
  let result = text || '';
  (values ?? []).forEach((value, index) => {
    result = result.replace(new RegExp(`\\{${index}\\}`, 'g'), value);
  });
  return result;
}

const rawDungeons = readJson('dungeons_wiki_data.json');
const rawMotives = readJson('motives.json');
const publicMotives = (rawMotives.motives ?? [])
  .filter((m) => (m.Name?.zh || '').trim())
  .sort((a, b) => b.Rare - a.Rare || a.ID - b.ID);
const rawAchievements = readJson('achievements.json');
const rawMemoryVault = readJson('memory_vault.json');
const rawSparrowMail = readJson('sparrow_mail.json');
const rawCityAffairs = readJson('city_affairs.json');
const caJokersById = new Map(
  (rawCityAffairs.pursuits?.scarlet_gambit?.jokers ?? []).map((j) => [j.id, j]),
);
const smCatById = new Map((rawSparrowMail.categories ?? []).map((c) => [c.id, c]));
const smLetters = [...(rawSparrowMail.letters ?? [])];
const rawCommForMail = existsSync(path.join(outputDir, 'commissions.json'))
  ? readJson('commissions.json')
  : { tasks: [] };
const commNamesById = new Map((rawCommForMail.tasks ?? []).map((t) => [t.id, t.names]));
const mvRegionsById = new Map((rawMemoryVault.regions ?? []).map((r) => [r.id, r]));
const mvSubregionsById = new Map();
for (const reg of rawMemoryVault.regions ?? []) {
  for (const sub of reg.subregions ?? []) {
    mvSubregionsById.set(sub.id, sub);
  }
}
const mvBooks = [...(rawMemoryVault.books ?? [])].sort(
  (a, b) => a.order - b.order || a.item_id - b.item_id,
);
const mvObservations = [...(rawMemoryVault.observations ?? [])].sort((a, b) => a.id - b.id);
const itemByIdAll = new Map(nonExcludedRawItems.map((item) => [item.id, item]));
const ACHIEVEMENT_RARITY_NAMES = {
  1: { zh: '铜', en: 'Bronze', ko: '동', zhtw: '銅', ja: '銅', de: 'Bronze', es: 'Bronce', fr: 'Bronze', id: 'Perunggu', pt: 'Bronze', ru: 'Бронза', th: 'ทองแดง' },
  2: { zh: '银', en: 'Silver', ko: '은', zhtw: '銀', ja: '銀', de: 'Silber', es: 'Plata', fr: 'Argent', id: 'Perak', pt: 'Prata', ru: 'Серебро', th: 'เงิน' },
  3: { zh: '金', en: 'Gold', ko: '금', zhtw: '金', ja: '金', de: 'Gold', es: 'Oro', fr: 'Or', id: 'Emas', pt: 'Ouro', ru: 'Золото', th: 'ทอง' },
};

const keepData = new Set();
const itemsManifest = {};
const equipManifest = {};
const motivesSearchManifest = {};
const catalystsManifest = {};
const blessingsManifest = {};
const dungeonsManifest = {};
const achievementsManifest = {};
const memoryVaultBooksManifest = {};
const memoryVaultObsManifest = {};
const sparrowMailManifest = {};
const cityAffairsExchangeManifest = {};
const cityAffairsBalatroManifest = {};
const cityAffairsCoffeeManifest = {};
const cityAffairsPerilousManifest = {};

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
  const uiLang = UI[lang];
  // Items list dataset (1,323 public items with 93 collapsed equipment canonical groups + disambiguation subMeta)
  const itemRows = items.map((item) => {
    const group = equipItemGrouping.equipmentItemGroupByCanonicalId.get(item.id);
    const subMeta = buildItemSubMeta(item, lang, uiLang, getCharName, textOf);
    const variantBadge = buildItemVariantBadge(group, uiLang);
    const row = {
      id: item.id,
      name: textOf(item.names, lang) || `Item ${item.id}`,
      typeName: textOf(item.type?.names, lang) || String(item.type?.item_type ?? ''),
      typeKey: item.type?.names?.zh?.trim() || `type-${item.type?.item_type ?? 0}`,
      rarity: item.rarity,
      icon: toWebpIcon(item.icon),
    };
    if (subMeta) row.subMeta = subMeta;
    if (variantBadge) row.variantBadge = variantBadge;
    if (group && group.variantIds.length > 1) row.variantIds = group.variantIds;
    return row;
  });
  const itemCats = itemCategories.map((c) => ({
    key: c.key,
    label: `${textOf(c.names, lang) || c.key} · ${c.count}`,
  }));
  const itemsFile = writeHashed(publicDataDir, `items-${lang}`, { categories: itemCats, items: itemRows }, keepData);
  itemsManifest[lang] = `/data/${itemsFile}`;

  // Motives list lazy search index (B6: name + ID + sub-attribute + 12-lang resonation effect names & body)
  const motiveSearchRows = {};
  for (const m of publicMotives) {
    const name = textOf(m.Name, lang) || `Motive ${m.ID}`;
    const subName = textOf(m.SubAttribute?.Names?.[0], lang);
    const typeName = m.MotiveType === 2 ? textOf(rawMotives.motive_type_names?.['2'], lang) : '';
    const effectParts = [];
    const seenEffNames = new Set();
    for (const eff of m.Effects ?? []) {
      const en = textOf(eff.EffectName, lang);
      if (en && !seenEffNames.has(en)) {
        seenEffNames.add(en);
        effectParts.push(en);
      }
      const ed = textOf(eff.EffectDescriptionFilled, lang);
      if (ed) effectParts.push(ed);
    }
    const desc = textOf(m.Description, lang).replace(/\s+/g, ' ').trim();
    motiveSearchRows[String(m.ID)] = [
      String(m.ID),
      name,
      subName,
      typeName,
      desc,
      ...effectParts,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }
  const motivesSearchFile = writeHashed(
    publicDataDir,
    `motives-search-${lang}`,
    { rows: motiveSearchRows },
    keepData,
  );
  motivesSearchManifest[lang] = `/data/${motivesSearchFile}`;

  // Equipment sub list dataset (grouped into 64 canonical pieces; shared builder with src/data/equipment.ts)
  const eqPack = EQUIPMENT_STRINGS[lang];
  const subAttrNameByType = new Map();
  const suitMap = new Map();
  const subRows = subGroups.map((group) => {
    const equip = group.canonical;
    const slotRow = slotById.get(equip.Slot);
    const sName = slotRow
      ? textOf(slotRow.Name, lang)
      : FALLBACK_SLOTS[equip.Slot]?.[lang] || FALLBACK_SLOTS[equip.Slot]?.zh || `Slot ${equip.Slot}`;
    const sSuitName = textOf(equip.SuitName, lang) || (equip.SuitID > 0 ? `Suit ${equip.SuitID}` : '');
    if (equip.SuitID > 0 && !suitMap.has(equip.SuitID)) {
      suitMap.set(equip.SuitID, sSuitName);
    }

    for (const attr of [...(equip.MainAttributes ?? []), ...(equip.SubAttributes ?? [])]) {
      if (attr.Type && !subAttrNameByType.has(attr.Type)) {
        subAttrNameByType.set(attr.Type, textOf(attr.Name, lang));
      }
    }

    return buildSubGroupSummary(
      {
        key: group.key,
        defaultId: group.defaultVariant.id,
        defaultLevel: group.defaultVariant.level,
        defaultRarity: group.defaultVariant.rarity,
        name: textOf(equip.Name, lang) || `Equip ${group.key}`,
        slotName: sName,
        slot: equip.Slot,
        suitId: equip.SuitID,
        suitName: sSuitName,
        icon: toWebpIcon(equip.Icon),
        canonicalMainAttrs: equip.MainAttributes ?? [],
        canonicalSubAttrs: equip.SubAttributes ?? [],
        variantIds: group.variantIds,
        variants: group.variants.map((v) => ({
          id: v.id,
          level: v.level,
          rarity: v.rarity,
          mainAttr: (v.equip.MainAttributes ?? [])[0] ?? null,
          subAttr: (v.equip.SubAttributes ?? [])[0] ?? null,
        })),
      },
      (attr) => textOf(attr.Name, lang),
      attrFormatOf,
      numLocaleOf(lang),
    );
  });
  const attrs = buildDisambiguatedAttrOptions(
    Array.from(subAttrNameByType.keys()),
    (type) => subAttrNameByType.get(type) ?? type,
    attrFormatOf,
    eqPack.attrFlatSuffix,
    eqPack.attrPercentSuffix,
    numLocaleOf(lang),
  );
  const suitList = [...suitMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id, name]) => ({ id, name }));

  // Equipment main list dataset (grouped into 29 canonical active epiphanies)
  const mainAttrNameByType = new Map();
  const mainRows = mainGroups.map((group) => {
    const equip = group.canonical;
    if (equip.MainAttribute?.Type && !mainAttrNameByType.has(equip.MainAttribute.Type)) {
      mainAttrNameByType.set(equip.MainAttribute.Type, textOf(equip.MainAttribute.Name, lang));
    }
    for (const attr of equip.SubAttributes ?? []) {
      if (attr.Type && !mainAttrNameByType.has(attr.Type)) {
        mainAttrNameByType.set(attr.Type, textOf(attr.Name, lang));
      }
    }

    return buildMainGroupSummary(
      {
        key: group.key,
        defaultId: group.defaultVariant.id,
        defaultRarity: group.defaultVariant.rarity,
        name: textOf(equip.Name, lang) || `Equip ${group.key}`,
        fullDesc: textOf(equip.Description, lang),
        icon: toWebpIcon(equip.Icon),
        canonicalMainAttr: equip.MainAttribute,
        canonicalSubAttrs: equip.SubAttributes ?? [],
        variantIds: group.variantIds,
        variants: group.variants.map((v) => ({
          id: v.id,
          rarity: v.rarity,
          mainAttr: v.equip.MainAttribute,
          subAttr: (v.equip.SubAttributes ?? [])[0] ?? null,
        })),
      },
      (attr) => textOf(attr.Name, lang),
      attrFormatOf,
      numLocaleOf(lang),
    );
  });
  const mainAttrs = buildDisambiguatedAttrOptions(
    Array.from(mainAttrNameByType.keys()),
    (type) => mainAttrNameByType.get(type) ?? type,
    attrFormatOf,
    eqPack.attrFlatSuffix,
    eqPack.attrPercentSuffix,
    numLocaleOf(lang),
  );

  // Equipment suits dataset (16 suits with 12-lang name & effect text for Suit tab search)
  const suitCards = [...(rawEquip.Suits ?? [])]
    .sort((a, b) => a.SuitID - b.SuitID)
    .map((s) => {
      const desc = textOf(s.Description, lang);
      return {
        id: s.SuitID,
        name: textOf(s.Name, lang) || `Suit ${s.SuitID}`,
        desc,
        pieceCounts: s.PieceCounts ?? [],
        icon: toWebpIcon(s.Icon),
      };
    });

  const eqFile = writeHashed(
    publicDataDir,
    `equipment-${lang}`,
    { attrs, suits: suitList, suitCards, subs: subRows, mainAttrs, mains: mainRows },
    keepData,
  );
  equipManifest[lang] = `/data/${eqFile}`;

  // Catalysts (gems) list dataset (78 public active_pool = 39 Base + 39 Evolved)
  const gPack = GEM_STRINGS[lang];
  const catRows = publicGems.map((gem) => {
    const name = textOf(gem.names, lang) || `Gem ${gem.id}`;
    const typeName = gem.gem_type_info?.names
      ? textOf(gem.gem_type_info.names, lang) || gem.gem_type_info?.name_en || gem.gem_type_info?.name || ''
      : lang === 'zh' || lang === 'zhtw'
        ? gem.gem_type_info?.name || ''
        : gem.gem_type_info?.name_en || gem.gem_type_info?.name || '';
    const typeColor = gem.gem_type_info?.color ? `#${gem.gem_type_info.color.replace(/^#/, '')}` : '';
    const modeName = gPack.mode[gem.mode_type] || gem.mode_type_desc_en || gem.mode_type_desc || '';
    const rawBrief = gem.brief_descriptions ? textOf(gem.brief_descriptions, lang) : '';
    const rawDesc = textOf(gem.descriptions, lang);
    const brief = rawBrief || rawDesc;
    return {
      id: gem.id,
      name,
      brief,
      search: `${name} ${brief} ${typeName} ${modeName} ${gem.id}`.toLowerCase(),
      typeKey: gem.gem_type,
      typeName,
      typeColor,
      modeKey: gem.mode_type,
      modeName,
      tagKeys: (gem.tags ?? []).map((t) => t.tag_id),
      themeIds: gem.theme_ids ?? [],
      shopCost: gem.shop_cost ?? null,
      isTalentUnlock: gemUnlockTalentSet.has(gem.id),
      level: gem.level_max,
      icon: toWebpIcon(gem.icon),
    };
  });
  const catFile = writeHashed(
    publicDataDir,
    `catalysts-${lang}`,
    {
      items: catRows,
      countTpl: gPack.resultCount,
      ticketUnit: uiLang.blessingTicketUnit,
      talentBadge: gPack.talentUnlockBadge,
    },
    keepData,
  );
  catalystsManifest[lang] = `/data/${catFile}`;

  // Blessings (Privilege Cards) list dataset (126 public = 96 active_shop + 30 char_exclusive)
  const bPack = BLESSING_STRINGS[lang];
  const archCountMap = new Map();
  const roleCountMap = new Map();
  const charCountMap = new Map();
  const blessRows = publicBlessings.map((b) => {
    const quality = blessingQualityTier(b);
    const qualityLabel = bPack.quality[quality] ?? b.quality_short;
    const archKey = b.archetype_key || 'general_mech';
    const archLabel = bPack.archetype[archKey] ?? archKey;
    const roleKey = b.role_key || 'general';
    const roleLabel = bPack.role[roleKey] ?? roleKey;
    archCountMap.set(archKey, (archCountMap.get(archKey) ?? 0) + 1);
    roleCountMap.set(roleKey, (roleCountMap.get(roleKey) ?? 0) + 1);

    const charIds = b.team_limit_type === 2 ? (b.team_limit_param ?? []) : [];
    const charNames = charIds.map((cid) => {
      charCountMap.set(cid, (charCountMap.get(cid) ?? 0) + 1);
      return getCharName(cid, lang);
    });

    const name = textOf(b.names, lang) || `Blessing ${b.id}`;
    const fullDesc = fillParams(textOf(b.descriptions, lang), b.desc_values);
    const rawBrief = b.brief_descriptions ? fillParams(textOf(b.brief_descriptions, lang), b.desc_values) : '';
    const brief = rawBrief || fullDesc;
    const lockTalentId = isTalentUnlockedBlessing(b) ? b.lock_info.lock_param : null;

    return {
      id: b.id,
      name,
      brief,
      search: `${name} ${brief} ${fullDesc} ${charNames.join(' ')} ${b.id}`.toLowerCase(),
      quality,
      qualityLabel,
      status: b.status || 'active_shop',
      poolKind: b.status === 'char_exclusive' ? 'char_exclusive' : 'active_shop',
      archetypeKey: archKey,
      archetypeLabel: archLabel,
      roleKey,
      roleLabel,
      shopCost: b.shop_cost ?? null,
      finalDamageBp: b.final_damage_bp ?? 0,
      lockTalentId,
      exclusiveCharIds: charIds,
      exclusiveCharNames: charNames,
      icon: toWebpIcon(b.icon),
      subIcon: toWebpIcon(b.sub_icon),
    };
  });
  const blessArchetypes = BLESSING_ARCHETYPE_ORDER
    .filter((k) => (archCountMap.get(k) ?? 0) > 0)
    .map((k) => ({ key: k, label: bPack.archetype[k] ?? k, count: archCountMap.get(k) }));
  const blessRoles = BLESSING_ROLE_ORDER
    .filter((k) => (roleCountMap.get(k) ?? 0) > 0)
    .map((k) => ({ key: k, label: bPack.role[k] ?? k, count: roleCountMap.get(k) }));
  const blessChars = [...charCountMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id, count]) => ({ id, name: getCharName(id, lang), count }));
  const blessFile = writeHashed(
    publicDataDir,
    `blessings-${lang}`,
    {
      archetypes: blessArchetypes,
      roles: blessRoles,
      characters: blessChars,
      items: blessRows,
    },
    keepData,
  );
  blessingsManifest[lang] = `/data/${blessFile}`;

  // Dungeons list localization & purpose-driven search bundle (B4 / C2: deduplicated by group & item/enemy IDs)
  const fmtDuration = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s === 0
      ? `${m}${uiLang.minutesLabel}`
      : `${m}${uiLang.minutesLabel} ${s}${uiLang.secondsLabel}`;
  };
  const dunPack = DUNGEON_STRINGS[lang];
  const dunCats = {};
  const dunGroups = {};
  const dunEntries = {};
  const dunItems = {};
  const dunEnemies = {};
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
        const limSec = dun.LimitTimeSec ?? dun.DungeonTimeSec ?? 0;
        const previewIds = [];
        for (const rw of dun.RewardShow ?? []) {
          const iid = rw.ItemID;
          if (!previewIds.includes(iid)) previewIds.push(iid);
          if (!(iid in dunItems)) {
            const it = itemByIdAll.get(iid);
            dunItems[iid] = textOf(it?.names, lang) || `Item ${iid}`;
          }
        }
        const dropIds = [];
        for (const dr of dun.RewardDrop ?? []) {
          const iid = dr.ItemID;
          const it = itemByIdAll.get(iid);
          if (!it) continue;
          const vis = classifyItemVisibility(it);
          if (vis.status !== 'public' && vis.status !== 'preview_only') continue;
          if (!dropIds.includes(iid)) dropIds.push(iid);
          if (!(iid in dunItems)) {
            dunItems[iid] = textOf(it.names, lang) || `Item ${iid}`;
          }
        }
        const enemyIdsInDun = [];
        const scaleTags = [];
        const scaleStatUiKey = {
          HP: 'statMAXHP',
          ATK: 'statATK',
          DEF: 'statDEF',
          Tenacity: 'statTenacity',
          MaxStun: 'statMaxStun',
          Stagger: 'statStagger',
          ResonanceRes: 'statResonanceRes',
          ResonanceThreshold: 'statResonanceThreshold',
        };
        for (const bat of dun.Enemies ?? []) {
          if (bat?._error) continue;
          if (scaleTags.length === 0 && bat.AttributeScale?.HasNonDefault) {
            for (const [k, bp] of Object.entries(bat.AttributeScale.BasisPoints ?? {})) {
              if (typeof bp === 'number' && bp !== 10000) {
                const statLbl = uiLang[scaleStatUiKey[k]] || k;
                const pct = Number((bp / 100).toFixed(2));
                scaleTags.push(`${statLbl} ${pct}%`);
              }
            }
          }
          for (const e of bat.Enemies ?? []) {
            const eid = e.ArcheTypeID ?? e.NPCID;
            if (!eid) continue;
            if (!enemyIdsInDun.includes(eid)) enemyIdsInDun.push(eid);
            if (!(eid in dunEnemies)) {
              dunEnemies[eid] = textOf(e.Name, lang) || `Enemy ${eid}`;
            }
          }
        }
        dunEntries[dun.ID] = {
          name: dName,
          dur: fmtDuration(limSec),
          scaleTag: scaleTags.join(' · '),
          previewIds,
          dropIds,
          enemyIds: enemyIdsInDun,
        };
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
      items: dunItems,
      enemies: dunEnemies,
      labels: {
        searchPlaceholder: dunPack.searchPlaceholder,
        resultCountFmt: dunPack.resultCountFmt,
        noResultsTitle: dunPack.noResultsTitle,
        noResultsHint: dunPack.noResultsHint,
        dangerLevelLabel: dunPack.dangerLevelLabel,
        dangerLevelFmt: dunPack.dangerLevelFmt,
        dangerLevelAtMostFmt: dunPack.dangerLevelAtMostFmt,
        allDangerLevels: dunPack.allDangerLevels,
        vitalityCostLabel: dunPack.vitalityCostLabel,
        challengeLimitLabel: dunPack.challengeLimitLabel,
        weeklySharedLimitFmt: dunPack.weeklySharedLimitFmt,
        dailySharedLimitFmt: dunPack.dailySharedLimitFmt,
        multiRewardTag: dunPack.multiRewardTag,
        previewOnlyShort: dunPack.previewOnlyShort,
        hasDetailShort: dunPack.hasDetailShort,
        viewCardsLabel: dunPack.viewCardsLabel,
        viewCompareLabel: dunPack.viewCompareLabel,
        viewToggleAriaLabel: dunPack.viewToggleAriaLabel,
        tierColLabel: dunPack.tierColLabel,
        dataStatusColLabel: dunPack.dataStatusColLabel,
        groupCountFilteredFmt: dunPack.groupCountFilteredFmt,
        inspectPortraitFmt: dunPack.inspectPortraitFmt,
        searchHitPreviewTag: dunPack.searchHitPreviewTag,
        localeLoadErrorRetainedFmt: dunPack.localeLoadErrorRetainedFmt,
        rewardsTitle: dunPack.rewardsTitle,
      },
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

  // Memory Vault: Classical Curations list summaries (57 books)
  const mvStrings = MEMORY_VAULT_STRINGS[lang];
  const mvBookRows = mvBooks.map((book) => {
    const title = textOf(book.titles, lang) || `#${book.item_id}`;
    const fmt = mvStrings.bookFormats[book.ui_type_key] || book.ui_type_key;
    const author = book.author1 ? textOf(book.author1, lang) : '';
    const cleanBody = textOf(book.contents, lang).replace(/\s+/g, ' ').trim();
    const snippet = cleanBody.length > 78 ? `${cleanBody.slice(0, 77)}…` : cleanBody;
    return { id: book.item_id, fmt, title, author, snippet };
  });
  const mvBooksFile = writeHashed(publicDataDir, `memory-vault-books-${lang}`, mvBookRows, keepData);
  memoryVaultBooksManifest[lang] = `/data/${mvBooksFile}`;

  // Memory Vault: City Observations full bodies (109 observations; offloads ~250 KiB from observations/index.html)
  const mvObsRows = mvObservations.map((obs) => {
    const regName = textOf(mvRegionsById.get(obs.region_id)?.names, lang) || `#${obs.region_id}`;
    const subName = textOf(mvSubregionsById.get(obs.subregion_id)?.names, lang) || `#${obs.subregion_id}`;
    const title = textOf(obs.titles, lang) || `#${obs.id}`;
    const sub = obs.subtitles ? textOf(obs.subtitles, lang) : '';
    const rawBody = obs.contents?.[lang]?.trim() || obs.contents?.zh?.trim() || '';
    return {
      id: obs.id,
      loc: `${regName} · ${subName}`,
      title,
      sub,
      html: renderRichText(rawBody),
      plain: stripRichText(rawBody),
    };
  });
  const mvObsFile = writeHashed(publicDataDir, `memory-vault-obs-${lang}`, mvObsRows, keepData);
  memoryVaultObsManifest[lang] = `/data/${mvObsFile}`;

  // Sparrow Mail list summaries (36 live letters)
  const protagF = getCharName(1001, lang) || 'Munin';
  const smRows = smLetters.map((letter) => {
    const title = textOf(letter.title, lang) || `#${letter.id}`;
    const cat = textOf(smCatById.get(letter.category)?.names, lang);
    const sender =
      textOf(letter.sender, lang).replace(/\s+/g, ' ').trim() ||
      textOf(letter.reply_receiver, lang).replace(/\s+/g, ' ').trim();
    const rawBody = letter.content?.[lang]?.trim() || letter.content?.zh?.trim() || '';
    const cleanBody = stripRichText(rawBody)
      .replace(/<Gender\b[^>]*F=\{?([^}|>]+)\}?[^>]*>/gi, '$1')
      .replace(/<PlayerName\s*\/?>/gi, protagF)
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = cleanBody.length > 74 ? `${cleanBody.slice(0, 73)}…` : cleanBody;
    const rel =
      letter.character_id != null
        ? getCharName(letter.character_id, lang)
        : letter.commission_id != null
          ? textOf(commNamesById.get(letter.commission_id), lang)
          : '';
    return { id: letter.id, title, cat, sender, snippet, rel };
  });
  const smFile = writeHashed(publicDataDir, `sparrow-mail-${lang}`, smRows, keepData);
  sparrowMailManifest[lang] = `/data/${smFile}`;

  // City Affairs: Curio Exchange (Shop 302, 71 goods)
  const caExTabs = {};
  for (const tab of rawCityAffairs.exchange?.tabs ?? []) {
    caExTabs[tab.key] = textOf(tab.names, lang) || tab.key;
  }
  const caExGoods = (rawCityAffairs.exchange?.goods ?? []).map((g) => {
    const it = itemByIdAll.get(g.item_id);
    const name = textOf(it?.names, lang) || `Item ${g.item_id}`;
    const typeName = textOf(it?.type?.names, lang) || '';
    const jk = g.unlocks_joker_id != null ? caJokersById.get(g.unlocks_joker_id) : null;
    const jokerName = jk ? textOf(jk.names, lang) : '';
    const row = {
      id: g.id,
      name,
      typeName,
      search: `${name} ${typeName} ${jokerName} ${g.item_id} ${g.id}`.toLowerCase(),
    };
    if (jokerName) row.jokerName = jokerName;
    return row;
  });
  const caExFile = writeHashed(
    publicDataDir,
    `city-affairs-exchange-${lang}`,
    { tabs: caExTabs, goods: caExGoods },
    keepData,
  );
  cityAffairsExchangeManifest[lang] = `/data/${caExFile}`;

  // City Affairs: Scarlet Gambit (72 jokers + 18 tarots + 9 planets + 8 buffs + 9 hands + 5 editions)
  const sgRaw = rawCityAffairs.pursuits?.scarlet_gambit ?? {};
  const sgJokers = {};
  for (const j of sgRaw.jokers ?? []) {
    const rawDesc = j.descriptions?.[lang]?.trim() || j.descriptions?.zh?.trim() || '';
    sgJokers[String(j.id)] = {
      name: textOf(j.names, lang) || `#${j.id}`,
      html: renderRichText(rawDesc),
      plain: stripRichText(rawDesc),
    };
  }
  const sgTarots = {};
  for (const t of sgRaw.tarots ?? []) {
    const rawDesc = t.descriptions?.[lang]?.trim() || t.descriptions?.zh?.trim() || '';
    sgTarots[String(t.id)] = {
      name: textOf(t.names, lang) || `#${t.id}`,
      html: renderRichText(rawDesc),
      plain: stripRichText(rawDesc),
    };
  }
  const sgPlanets = {};
  for (const pl of sgRaw.planets ?? []) {
    const rawDesc = pl.descriptions?.[lang]?.trim() || pl.descriptions?.zh?.trim() || '';
    sgPlanets[String(pl.id)] = {
      name: textOf(pl.names, lang) || `#${pl.id}`,
      html: renderRichText(rawDesc),
      plain: stripRichText(rawDesc),
    };
  }
  const sgBuffs = {};
  for (const bf of sgRaw.buffs ?? []) {
    const rawDesc = bf.descriptions?.[lang]?.trim() || bf.descriptions?.zh?.trim() || '';
    sgBuffs[String(bf.id)] = {
      name: textOf(bf.names, lang) || `#${bf.id}`,
      html: renderRichText(rawDesc),
      plain: stripRichText(rawDesc),
    };
  }
  const sgHands = {};
  for (const h of sgRaw.hands ?? []) {
    const rawDesc = h.descriptions?.[lang]?.trim() || h.descriptions?.zh?.trim() || '';
    sgHands[String(h.id)] = {
      name: textOf(h.names, lang) || `#${h.id}`,
      html: renderRichText(rawDesc),
    };
  }
  const sgEditions = {};
  for (const ed of sgRaw.editions ?? []) {
    const rawDesc = ed.descriptions?.[lang]?.trim() || ed.descriptions?.zh?.trim() || '';
    sgEditions[String(ed.index)] = {
      name: textOf(ed.names, lang) || ed.key,
      html: renderRichText(rawDesc),
    };
  }
  const caBalatroFile = writeHashed(
    publicDataDir,
    `city-affairs-balatro-${lang}`,
    {
      jokers: sgJokers,
      tarots: sgTarots,
      planets: sgPlanets,
      buffs: sgBuffs,
      hands: sgHands,
      editions: sgEditions,
    },
    keepData,
  );
  cityAffairsBalatroManifest[lang] = `/data/${caBalatroFile}`;

  // City Affairs: Coffeehouse 132 orders + bean/addin names
  const cfRaw = rawCityAffairs.pursuits?.coffeehouse ?? {};
  const cfBeans = {};
  for (const b of cfRaw.beans ?? []) {
    cfBeans[String(b.id)] = textOf(b.names, lang) || `#${b.id}`;
  }
  const cfAddins = {};
  for (const a of cfRaw.addins ?? []) {
    cfAddins[String(a.id)] = textOf(a.names, lang) || `#${a.id}`;
  }
  const cfOrders = (cfRaw.orders ?? []).map((o) => {
    const rawDesc = o.descriptions?.[lang]?.trim() || o.descriptions?.zh?.trim() || '';
    const plain = stripRichText(rawDesc);
    const beanNm = o.bean_id != null ? cfBeans[String(o.bean_id)] || '' : '';
    const addinNms = (o.addin_ids ?? []).map((aid) => cfAddins[String(aid)] || '').join(' ');
    return {
      id: o.id,
      html: renderRichText(rawDesc),
      plain,
      search: `${o.id} ${plain} ${beanNm} ${addinNms}`.toLowerCase(),
    };
  });
  const caCoffeeFile = writeHashed(
    publicDataDir,
    `city-affairs-coffee-${lang}`,
    { beans: cfBeans, addins: cfAddins, orders: cfOrders },
    keepData,
  );
  cityAffairsCoffeeManifest[lang] = `/data/${caCoffeeFile}`;

  // City Affairs: Perilous 157 observation barrages
  const prRaw = rawCityAffairs.pursuits?.perilous ?? {};
  const prBarrages = (prRaw.barrages ?? []).map((b) => {
    const txt = textOf(b.texts, lang) || `#${b.id}`;
    return {
      id: b.id,
      isRed: Boolean(b.is_red),
      text: txt,
      search: `${b.id} ${txt}`.toLowerCase(),
    };
  });
  const caPerilousFile = writeHashed(
    publicDataDir,
    `city-affairs-perilous-${lang}`,
    { barrages: prBarrages },
    keepData,
  );
  cityAffairsPerilousManifest[lang] = `/data/${caPerilousFile}`;
}

// ---- 2b. Commission dialogue & Hotel events 11-language lazy chunks (non-zh) ----
const OTHER_LOCALES = LOCALES.filter((l) => l !== 'zh');
const dialoguesManifest = {};
const hotelEventsManifest = {};
const dialoguesPath = path.join(outputDir, 'commissions_dialogues.json');
let dialogueChunkCount = 0;
let protagDictByLang = null;

if (existsSync(dialoguesPath)) {
  const rawDialogues = JSON.parse(readFileSync(dialoguesPath, 'utf-8'));
  protagDictByLang = rawDialogues.protagonist ?? null;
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

// Hotel adventure events 11-language chunks (40 events, non-zh lazy hydration)
const rawHotelEvents = rawHotel.adventure_events?.items ?? [];
for (const lang of OTHER_LOCALES) {
  const protag = {
    f: protagDictByLang?.female?.[lang]?.trim() || 'Munin',
    m: protagDictByLang?.male?.[lang]?.trim() || 'Hugin',
  };
  const evMap = {};
  for (const ev of rawHotelEvents) {
    const rawName = ev.names?.[lang]?.trim() || ev.names?.en?.trim() || ev.names?.zh?.trim() || '';
    const speakers = (ev.primary_speakers ?? []).map((sp) => textOf(sp.names, lang)).filter(Boolean);
    const lines = {};
    const options = {};
    for (const node of ev.nodes ?? []) {
      for (const ln of node.lines ?? []) {
        const rawTxt = ln.text?.[lang]?.trim() || ln.text?.en?.trim() || ln.text?.zh?.trim() || '';
        const rawSp = ln.speaker
          ? ln.speaker[lang]?.trim() || ln.speaker.en?.trim() || ln.speaker.zh?.trim() || ''
          : '';
        lines[String(ln.id)] = {
          s: ln.is_player
            ? renderDialogueRichText('{PlayerName}', protag)
            : rawSp
              ? renderDialogueRichText(rawSp, protag)
              : '',
          t: renderDialogueRichText(rawTxt, protag),
        };
      }
      for (const opt of node.options ?? []) {
        const rawTitle = opt.title?.[lang]?.trim() || opt.title?.en?.trim() || opt.title?.zh?.trim() || '';
        options[String(opt.id)] = renderDialogueRichText(rawTitle, protag);
      }
    }
    evMap[String(ev.id)] = {
      name: stripRichText(rawName),
      nameHtml: renderDialogueRichText(rawName, protag),
      speakers,
      lines,
      options,
    };
  }
  const fname = writeHashed(
    publicDataDir,
    `hotel-events-${lang}`,
    { p: protag, events: evMap },
    keepData,
  );
  hotelEventsManifest[lang] = `/data/${fname}`;
  dialogueChunkCount += 1;
}

// ---- 2b. Language-independent compact exact Equipment ID map (B3: 1,425 active + 30 legacy CBT IDs) ----
const equipIdMapSub = {};
for (const group of subGroups) {
  const variantsMap = {};
  for (const v of group.variants) {
    variantsMap[String(v.id)] = [v.level, v.rarity];
  }
  equipIdMapSub[group.key] = {
    defId: group.defaultVariant.id,
    defLv: group.defaultVariant.level,
    defR: group.defaultVariant.rarity,
    v: variantsMap,
  };
}
const equipIdMapMain = {};
for (const group of mainGroups) {
  const variantsMap = {};
  for (const v of group.variants) {
    variantsMap[String(v.id)] = v.rarity;
  }
  equipIdMapMain[group.key] = {
    defId: group.defaultVariant.id,
    defR: group.defaultVariant.rarity,
    v: variantsMap,
  };
}
const equipIdMapLegacyMain = {};
for (const [legacyId, target] of legacyMainTargetById.entries()) {
  equipIdMapLegacyMain[String(legacyId)] =
    target.kind === 'main' ? ['main', target.key] : ['item', target.id];
}
const equipIdMapFile = writeHashed(
  publicDataDir,
  'equipment-id-map',
  {
    sub: equipIdMapSub,
    main: equipIdMapMain,
    legacyMain: equipIdMapLegacyMain,
  },
  keepData,
);
const equipmentIdMapManifest = `/data/${equipIdMapFile}`;

// ---- 2b2. Character action timeline shards (21 characters) + 12-lang action timeline dictionaries ----
const characterActionsManifest = {};
const actionTimelineI18nManifest = {};
const charActionsSrcDir = path.join(outputDir, 'character_actions');
if (existsSync(charActionsSrcDir)) {
  const shardFiles = readdirSync(charActionsSrcDir)
    .filter((f) => /^\d+\.json$/.test(f))
    .sort((a, b) => Number(a.slice(0, -5)) - Number(b.slice(0, -5)));
  for (const fname of shardFiles) {
    const cid = fname.slice(0, -5);
    const rawPayload = JSON.parse(readFileSync(path.join(charActionsSrcDir, fname), 'utf-8'));
    const sanitized = sanitizeCharacterActionShard(rawPayload);
    const hashed = writeHashed(publicDataDir, `character-actions-${cid}`, sanitized, keepData);
    characterActionsManifest[cid] = `/data/${hashed}`;
  }
}
for (const lang of LOCALES) {
  const hashed = writeHashed(
    publicDataDir,
    `action-timeline-i18n-${lang}`,
    CHARACTER_ACTION_STRINGS[lang],
    keepData,
  );
  actionTimelineI18nManifest[lang] = `/data/${hashed}`;
}

// ---- 2b3. Enemy moves & warning timeline shards (98 public archetypes) + 12-lang dictionaries ----
const enemyMovesManifest = {};
const enemyMovesI18nManifest = {};
const enemyMovesSrcDir = path.join(outputDir, 'enemy_moves');
if (existsSync(enemyMovesSrcDir)) {
  const shardFiles = readdirSync(enemyMovesSrcDir)
    .filter((f) => /^\d+\.json$/.test(f))
    .sort((a, b) => Number(a.slice(0, -5)) - Number(b.slice(0, -5)));
  for (const fname of shardFiles) {
    const eid = fname.slice(0, -5);
    const rawPayload = JSON.parse(readFileSync(path.join(enemyMovesSrcDir, fname), 'utf-8'));
    const sanitized = sanitizeEnemyMovesShard(rawPayload);
    const hashed = writeHashed(publicDataDir, `enemy-moves-${eid}`, sanitized, keepData);
    enemyMovesManifest[eid] = `/data/${hashed}`;
  }
}
for (const lang of LOCALES) {
  const hashed = writeHashed(
    publicDataDir,
    `enemy-moves-i18n-${lang}`,
    ENEMY_MOVE_STRINGS[lang],
    keepData,
  );
  enemyMovesI18nManifest[lang] = `/data/${hashed}`;
}

// ---- 2b4. Combat simulator IR shards (WikiOutput/combat/) ----
const combatSimManifest = {
  manifest: null,
  catalog: null,
  curatedRotations: null,
  gameBuild: null,
  packHash: null,
  core: null,
  affixIr: null,
  stages: null,
  forwardChains: null,
  chars: {},
  enemies: {},
};
const combatSrcDir = path.join(outputDir, 'combat');
const combatManifestPath = path.join(combatSrcDir, 'manifest.json');
if (existsSync(combatManifestPath)) {
  const rawManifest = JSON.parse(readFileSync(combatManifestPath, 'utf-8'));
  const verifyAndEmitCombatShard = (prefix, rec) => {
    const absPath = path.join(combatSrcDir, rec.path);
    if (!existsSync(absPath)) {
      throw new Error(`[build-static-data] missing combat shard: ${rec.path}`);
    }
    const rawBuf = readFileSync(absPath);
    const actualSha = createHash('sha256').update(rawBuf).digest('hex');
    if (actualSha !== rec.sha256) {
      throw new Error(
        `[build-static-data] combat shard hash mismatch for ${rec.path}: ${actualSha} != ${rec.sha256}`,
      );
    }
    const parsed = JSON.parse(rawBuf.toString('utf-8'));
    const published = JSON.stringify(parsed);
    rec.sha256 = createHash('sha256').update(published).digest('hex');
    rec.bytes = Buffer.byteLength(published);
    const hashed = writeHashed(publicDataDir, prefix, parsed, keepData);
    return `/data/${hashed}`;
  };

  if ((rawManifest.audit?.totalShardBytes ?? 0) >= 5_000_000) {
    throw new Error(
      `[build-static-data] combat shard pack exceeds 5 MB hard cap: ${rawManifest.audit?.totalShardBytes}`,
    );
  }
  combatSimManifest.packHash = rawManifest.packHash;
  combatSimManifest.core = verifyAndEmitCombatShard('combat-core', rawManifest.shards.core);
  combatSimManifest.affixIr = verifyAndEmitCombatShard('combat-affix-ir', rawManifest.shards.affixIr);
  if (rawManifest.optionalShards?.stages) {
    combatSimManifest.stages = verifyAndEmitCombatShard('combat-stages', rawManifest.optionalShards.stages);
  }
  if (rawManifest.optionalShards?.forwardChains) {
    combatSimManifest.forwardChains = verifyAndEmitCombatShard(
      'combat-forward-chains',
      rawManifest.optionalShards.forwardChains,
    );
  }
  for (const [cid, rec] of Object.entries(rawManifest.shards.chars ?? {})) {
    combatSimManifest.chars[cid] = verifyAndEmitCombatShard(`combat-char-${cid}`, rec);
  }
  for (const [eid, rec] of Object.entries(rawManifest.shards.enemies ?? {})) {
    combatSimManifest.enemies[eid] = verifyAndEmitCombatShard(`combat-enemy-${eid}`, rec);
  }
  const publicCombatManifest = {
    ...rawManifest,
    urls: {
      core: combatSimManifest.core,
      affixIr: combatSimManifest.affixIr,
      ...(combatSimManifest.stages ? { stages: combatSimManifest.stages } : {}),
      ...(combatSimManifest.forwardChains ? { forwardChains: combatSimManifest.forwardChains } : {}),
      chars: combatSimManifest.chars,
      enemies: combatSimManifest.enemies,
    },
  };
  const hashedManifest = writeHashed(publicDataDir, 'combat-manifest', publicCombatManifest, keepData);
  combatSimManifest.manifest = `/data/${hashedManifest}`;
  const entityCatalog = buildCombatSimEntityCatalog();
  const hashedCatalog = writeHashed(publicDataDir, 'combat-catalog', entityCatalog, keepData);
  combatSimManifest.catalog = `/data/${hashedCatalog}`;
  combatSimManifest.gameBuild = entityCatalog.gameBuild;

  const curatedPath = path.join(combatSrcDir, 'curated_rotations.json');
  if (existsSync(curatedPath)) {
    const rawCurated = JSON.parse(readFileSync(curatedPath, 'utf-8'));
    const hashedCurated = writeHashed(
      publicDataDir,
      'combat-curated-rotations',
      rawCurated,
      keepData,
    );
    combatSimManifest.curatedRotations = `/data/${hashedCurated}`;
  }
}

pruneStale(publicDataDir, keepData);

// ---- 2c. Maintain v1.0 legacy sub/main-equipment 301 redirect blocks in public/_redirects ----
const redirectsPath = path.join(wikiRoot, 'public', '_redirects');
const BEGIN_SUB_MARKER = '# BEGIN AUTO-GENERATED: legacy-sub-equipment';
const END_SUB_MARKER = '# END AUTO-GENERATED: legacy-sub-equipment';
const BEGIN_MAIN_MARKER = '# BEGIN AUTO-GENERATED: legacy-main-equipment';
const END_MAIN_MARKER = '# END AUTO-GENERATED: legacy-main-equipment';

const legacyRedirectPairs = [];
for (const group of subGroups) {
  for (const variant of group.variants) {
    if (isLegacyV1SubEquipment(variant.id, variant.level, variant.rarity)) {
      legacyRedirectPairs.push({
        id: variant.id,
        line: `/equipment/sub/${variant.id}/ /equipment/sub/${group.key}/?lv=${variant.level}&r=${variant.rarity} 301`,
      });
    }
  }
}
legacyRedirectPairs.sort((a, b) => a.id - b.id);
if (legacyRedirectPairs.length > MAX_LEGACY_SUB_REDIRECTS) {
  throw new Error(
    `[build-static-data] legacy sub-equipment redirect count (${legacyRedirectPairs.length}) exceeds cap (${MAX_LEGACY_SUB_REDIRECTS})`,
  );
}

const legacyMainRedirectPairs = [];
for (const group of mainGroups) {
  for (const variant of group.variants) {
    if (isLegacyV1ActiveMainEquipment(variant.id, variant.rarity)) {
      const dest =
        variant.rarity === group.defaultVariant.rarity
          ? `/equipment/main/${group.key}/`
          : `/equipment/main/${group.key}/?r=${variant.rarity}`;
      legacyMainRedirectPairs.push({
        id: variant.id,
        line: `/equipment/main/${variant.id}/ ${dest} 301`,
      });
    }
  }
}
for (const [legacyId, target] of legacyMainTargetById.entries()) {
  const dest =
    target.kind === 'main' ? `/equipment/main/${target.key}/` : `/items/${target.id}/`;
  legacyMainRedirectPairs.push({
    id: legacyId,
    line: `/equipment/main/${legacyId}/ ${dest} 301`,
  });
}
legacyMainRedirectPairs.sort((a, b) => a.id - b.id);
if (legacyMainRedirectPairs.length > MAX_LEGACY_MAIN_REDIRECTS) {
  throw new Error(
    `[build-static-data] legacy main-equipment redirect count (${legacyMainRedirectPairs.length}) exceeds cap (${MAX_LEGACY_MAIN_REDIRECTS})`,
  );
}

const rawRedirects = existsSync(redirectsPath) ? readFileSync(redirectsPath, 'utf-8') : '';
const eol = rawRedirects.includes('\r\n') ? '\r\n' : '\n';
const strippedRedirects = rawRedirects
  .replace(new RegExp(`(?:\\r?\\n)*${BEGIN_SUB_MARKER}[\\s\\S]*?${END_SUB_MARKER}`, 'g'), '')
  .replace(new RegExp(`(?:\\r?\\n)*${BEGIN_MAIN_MARKER}[\\s\\S]*?${END_MAIN_MARKER}`, 'g'), '')
  .trimEnd();
const nextRedirects = [
  strippedRedirects,
  '',
  BEGIN_SUB_MARKER,
  ...legacyRedirectPairs.map((entry) => entry.line),
  END_SUB_MARKER,
  '',
  BEGIN_MAIN_MARKER,
  ...legacyMainRedirectPairs.map((entry) => entry.line),
  END_MAIN_MARKER,
  '',
].join(eol);
if (nextRedirects !== rawRedirects) {
  writeFileSync(redirectsPath, nextRedirects, 'utf-8');
}

// ---- 3. Search indexes (12 files) ----
const { manifest: searchManifest, count: searchCount } = buildSearchIndexes();

// ---- 4. Write src/generated/asset-manifest.ts ----
mkdirSync(generatedDir, { recursive: true });
const manifestSrc = `// Auto-generated by scripts/build-static-data.mjs — DO NOT hand-edit.
import type { Locale } from '../data/i18n';

export type OtherLocale = Exclude<Locale, 'zh'>;
export type ListDataKind =
  | 'items'
  | 'equipment'
  | 'motivesSearch'
  | 'catalysts'
  | 'blessings'
  | 'dungeons'
  | 'achievements'
  | 'memoryVaultBooks'
  | 'memoryVaultObs'
  | 'sparrowMail'
  | 'cityAffairsExchange'
  | 'cityAffairsBalatro'
  | 'cityAffairsCoffee'
  | 'cityAffairsPerilous';

export const ASSET_MANIFEST: {
  i18n: Record<Locale, string>;
  data: Record<ListDataKind, Record<Locale, string>>;
  equipmentIdMap: string;
  characterActions: Record<string, string>;
  actionTimelineI18n: Record<Locale, string>;
  enemyMoves: Record<string, string>;
  enemyMovesI18n: Record<Locale, string>;
  combat: {
    manifest: string | null;
    catalog: string | null;
    curatedRotations: string | null;
    gameBuild: string | null;
    packHash: string | null;
    core: string | null;
    affixIr: string | null;
    stages: string | null;
    forwardChains: string | null;
    chars: Record<string, string>;
    enemies: Record<string, string>;
  };
  dialogues: Record<string, Record<OtherLocale, string>>;
  hotelEvents: Record<OtherLocale, string>;
  search: Record<Locale, string>;
} = ${JSON.stringify(
  {
    i18n: i18nManifest,
    data: {
      items: itemsManifest,
      equipment: equipManifest,
      motivesSearch: motivesSearchManifest,
      catalysts: catalystsManifest,
      blessings: blessingsManifest,
      dungeons: dungeonsManifest,
      achievements: achievementsManifest,
      memoryVaultBooks: memoryVaultBooksManifest,
      memoryVaultObs: memoryVaultObsManifest,
      sparrowMail: sparrowMailManifest,
      cityAffairsExchange: cityAffairsExchangeManifest,
      cityAffairsBalatro: cityAffairsBalatroManifest,
      cityAffairsCoffee: cityAffairsCoffeeManifest,
      cityAffairsPerilous: cityAffairsPerilousManifest,
    },
    equipmentIdMap: equipmentIdMapManifest,
    characterActions: characterActionsManifest,
    actionTimelineI18n: actionTimelineI18nManifest,
    enemyMoves: enemyMovesManifest,
    enemyMovesI18n: enemyMovesI18nManifest,
    combat: combatSimManifest,
    dialogues: dialoguesManifest,
    hotelEvents: hotelEventsManifest,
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
  `[build-static-data] items visibility: raw=${itemVis.summary.raw}, public=${itemVis.summary.public}, merged_variant=${itemVis.summary.mergedVariant}, preview_only=${itemVis.summary.previewOnly}, id_only=${itemVis.summary.idOnly}, needs_review=${itemVis.summary.needsReview}, excluded=${itemVis.summary.excluded}, routable=${itemVis.summary.routable} (${JSON.stringify(itemVis.summary.reasons)})`,
);
console.log(
  `[build-static-data] blessings visibility: total=${blessingVis.summary.total}, public=${blessingVis.summary.public} (shop=${blessingVis.summary.activeShop}, char=${blessingVis.summary.charExclusive}, talent=${blessingVis.summary.talentUnlocked}), archived=${blessingVis.summary.archived}`,
);
console.log(
  `[build-static-data] sub-equipment grouped: raw=${subEquip.length} -> groups=${subGroups.length}, legacy_301=${legacyRedirectPairs.length}`,
);
console.log(
  `[build-static-data] main-equipment grouped: raw=${mainEquip.length} -> groups=${mainGroups.length}, legacy_cbt=${legacyMainTargetById.size}, legacy_301=${legacyMainRedirectPairs.length}`,
);
console.log(
  `[build-static-data] emitted ${keepI18n.size} UI dicts + ${keepData.size - dialogueChunkCount} list datasets + ${dialogueChunkCount} dialogue chunks + ${searchCount} search indexes -> src/generated/asset-manifest.ts`,
);
