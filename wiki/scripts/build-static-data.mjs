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
import { stripRichText } from '../src/data/richText.ts';
import { LOCALES, UI } from '../src/data/i18n.ts';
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
const items = rawItems.items
  .filter((item) => item.names?.zh?.trim() !== '作废')
  .sort((a, b) => a.id - b.id);
const itemRarityById = new Map(items.map((item) => [item.id, item.rarity]));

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

const keepData = new Set();
const itemsManifest = {};
const equipManifest = {};
const catalystsManifest = {};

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
}
pruneStale(publicDataDir, keepData);

// ---- 3. Search indexes (5 files) ----
const { manifest: searchManifest, count: searchCount } = buildSearchIndexes();

// ---- 4. Write src/generated/asset-manifest.ts ----
mkdirSync(generatedDir, { recursive: true });
const manifestSrc = `// Auto-generated by scripts/build-static-data.mjs — DO NOT hand-edit.
import type { Locale } from '../data/i18n';

export type ListDataKind = 'items' | 'equipment' | 'catalysts';

export const ASSET_MANIFEST: {
  i18n: Record<Locale, string>;
  data: Record<ListDataKind, Record<Locale, string>>;
  search: Record<Locale, string>;
} = ${JSON.stringify(
  {
    i18n: i18nManifest,
    data: {
      items: itemsManifest,
      equipment: equipManifest,
      catalysts: catalystsManifest,
    },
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
  `[build-static-data] emitted ${keepI18n.size} UI dicts + ${keepData.size} list datasets + ${searchCount} search indexes -> src/generated/asset-manifest.ts`,
);
