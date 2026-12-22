// Builds 5 compact per-language search indexes under public/search/index-{lang}.<hash>.json.
// Filtering rules strictly mirror wiki/src/data/*.ts so every search hit maps to a real built page
// and every icon path maps to an existing WebP asset under public/icons/.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripRichText } from '../src/data/richText.ts';
import { stripTutorialRichText } from '../src/data/tutorialRichText.ts';
import { LOCALES, UI } from '../src/data/i18n.ts';
import { MEMORY_VAULT_STRINGS } from '../src/data/memoryVaultStrings.ts';
import { CITY_AFFAIRS_STRINGS } from '../src/data/cityAffairsStrings.ts';
import { BLESSING_STRINGS } from '../src/data/hotelStrings.ts';
import { GEM_STRINGS, HOTEL_NEW_STRINGS, RELIC_STRINGS } from '../src/data/hotelExpansionStrings.ts';
import { blessingQualityTier, summarizeBlessings } from '../src/data/hotelBlessings.ts';
import { summarizeGems, summarizeRelics } from '../src/data/hotelVisibility.ts';
import { summarizeItemVisibility } from '../src/data/itemVisibility.ts';
import {
  buildEquipmentItemGroups,
  buildItemSubMeta,
  buildItemVariantBadge,
} from '../src/data/itemGroups.ts';
import { groupSubEquipment } from '../src/data/subEquipmentGroups.ts';
import { groupMainEquipment } from '../src/data/mainEquipmentGroups.ts';
import {
  buildCommissionSubtext,
  summarizeCommissions,
} from '../src/data/commissionCatalog.ts';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const outputDir = path.join(projectRoot, 'WikiOutput');
const publicDir = path.join(wikiRoot, 'public');
const publicSearchDir = path.join(publicDir, 'search');

function readJson(filename) {
  return JSON.parse(readFileSync(path.join(outputDir, filename), 'utf-8'));
}

function textOf(text, lang, opts) {
  if (!text) return '';
  return stripRichText(text[lang]?.trim() || text.zh?.trim() || '', opts);
}

const hasLocalIcons = existsSync(path.join(publicDir, 'icons'));

function toShortIcon(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  if (!rawPath.startsWith('/icons/')) return '';
  const webp = rawPath.replace(/\.(png|jpe?g)$/i, '.webp');
  if (hasLocalIcons && !existsSync(path.join(publicDir, webp.slice(1)))) {
    return '';
  }
  return webp.slice('/icons/'.length);
}

function hashContent(content) {
  return createHash('sha256').update(content).digest('hex').slice(0, 8);
}

const FALLBACK_SLOTS = {
  1: { zh: '头部', en: 'Head', ko: '머리', zhtw: '頭部', ja: '頭', de: 'Kopf', es: 'Cabeza', fr: 'Tête', id: 'Kepala', pt: 'Cabeça', ru: 'Голова', th: 'ศีรษะ' },
  2: { zh: '项链', en: 'Necklace', ko: '목걸이', zhtw: '項鏈', ja: 'ネックレス', de: 'Halskette', es: 'Collar', fr: 'Collier', id: 'Kalung', pt: 'Colar', ru: 'Ожерелье', th: 'สร้อยคอ' },
  3: { zh: '副武器', en: 'Off-Hand', ko: '보조 무기', zhtw: '副武器', ja: '副武器', de: 'Nebenhand', es: 'Mano sec.', fr: 'Main sec.', id: 'Senjata Sekunder', pt: 'Mão Sec.', ru: 'Доп. оружие', th: 'อาวุธรอง' },
  4: { zh: '饰品', en: 'Ornament', ko: '장신구', zhtw: '飾品', ja: '装飾品', de: 'Schmuck', es: 'Adorno', fr: 'Ornement', id: 'Ornamen', pt: 'Ornamento', ru: 'Украшение', th: 'เครื่องประดับ' },
};

const MONSTER_TYPE_RARITY = {
  Normal: 1,
  Elite: 2,
  SBoss: 3,
  Boss: 4,
  TBoss: 5,
};

const ACHIEVEMENT_RARITY_NAMES = {
  1: { zh: '铜', en: 'Bronze', ko: '동', zhtw: '銅', ja: '銅', de: 'Bronze', es: 'Bronce', fr: 'Bronze', id: 'Perunggu', pt: 'Bronze', ru: 'Бронза', th: 'ทองแดง' },
  2: { zh: '银', en: 'Silver', ko: '은', zhtw: '銀', ja: '銀', de: 'Silber', es: 'Plata', fr: 'Argent', id: 'Perak', pt: 'Prata', ru: 'Серебро', th: 'เงิน' },
  3: { zh: '金', en: 'Gold', ko: '금', zhtw: '金', ja: '金', de: 'Gold', es: 'Oro', fr: 'Or', id: 'Emas', pt: 'Ouro', ru: 'Золото', th: 'ทอง' },
};

export function buildSearchIndexes() {
  const versionInfo = JSON.parse(readFileSync(path.join(publicDir, 'version.json'), 'utf-8'));
  const includeCommissions = existsSync(path.join(wikiRoot, 'src', 'pages', 'commissions'));

  const modules = [
    'characters',
    'acquaintances',
    'motives',
    'equipment',
    'reactor',
    'items',
    'enemies',
    'dungeons',
    'abyss',
    'hotel',
    'achievements',
    'memory-vault',
    'sparrow-mail',
    'city-affairs',
    'guides',
    'tutorials',
    ...(includeCommissions ? ['commissions'] : []),
    'changelog',
  ];

  // Load raw datasets once (matching src/data/*.ts filters)
  const rawChars = readJson('characters.json');
  const charNamesById = new Map((rawChars.characters ?? []).map((c) => [c.id, c.names]));
  const getCharName = (cid, lang) => {
    const names = charNamesById.get(cid);
    return names ? textOf(names, lang) || `#${cid}` : `#${cid}`;
  };
  const characters = rawChars.characters
    .filter((c) => (c.skills ?? []).length > 0)
    .sort((a, b) => b.rarity - a.rarity || a.id - b.id);
  const acquaintances = characters.filter((c) => Boolean(c.bio));
  const elemById = new Map((rawChars.elements ?? []).map((e) => [e.id, e]));
  const identById = new Map((rawChars.identities ?? []).map((i) => [i.id, i]));

  const rawMotives = readJson('motives.json');
  const motives = rawMotives.motives
    .filter((m) => (m.Name?.zh || '').trim())
    .sort((a, b) => b.Rare - a.Rare || a.ID - b.ID);

  const rawItems = readJson('items.json');
  const sortedRawItems = [...rawItems.items].sort((a, b) => a.id - b.id);
  const rawEquip = readJson('equipment.json');
  const equipItemGrouping = buildEquipmentItemGroups(sortedRawItems, rawEquip);
  const itemVis = summarizeItemVisibility(sortedRawItems, {
    collapsedVariantIds: equipItemGrouping.collapsedEquipmentVariantIds,
  });
  const items = itemVis.publicItems;
  const itemRarityById = new Map(
    sortedRawItems
      .filter((item) => (item.names?.zh ?? '').trim() !== '作废')
      .map((item) => [item.id, item.rarity]),
  );

  const subEquip = [...rawEquip.SubEquipment].sort((a, b) => a.ID - b.ID);
  const { groups: subGroups } = groupSubEquipment(subEquip, (id) => itemRarityById.get(id) ?? 1);
  const mainEquip = [...rawEquip.MainEquipment].sort((a, b) => a.ID - b.ID);
  const { groups: mainGroups } = groupMainEquipment(mainEquip, (id) => itemRarityById.get(id) ?? 1);
  const suits = [...rawEquip.Suits].sort((a, b) => a.SuitID - b.SuitID);
  const slotById = new Map((rawEquip.Slots ?? []).map((s) => [s.ID, s]));

  const rawEnemies = readJson('enemies.json');
  const enemies = rawEnemies.enemies
    .filter((enemy) => {
      const name = enemy.names?.zh?.trim() || '';
      if (!name || !enemy.icon) return false;
      if (name === '临时怪物名称') return false;
      if (name.startsWith('Ext_')) return false;
      return true;
    })
    .sort((a, b) => a.id - b.id);

  const rawDungeons = readJson('dungeons_wiki_data.json');
  const rawAbyss = readJson('abyss_wiki_data.json');
  const abyssList = [...(rawAbyss.Tabs?.[0]?.Abysses ?? [])].sort((a, b) => a.ID - b.ID);

  const rawHotel = readJson('hotel.json');
  const talentNodes = [...(rawHotel.talent_nodes ?? [])].sort((a, b) => a.id - b.id);
  const hotelTiers = [...(rawHotel.tiers ?? [])].sort((a, b) => a.id - b.id);
  const hotelTierById = new Map(hotelTiers.map((t) => [t.id, t]));
  const hotelEvents = [...(rawHotel.adventure_events?.items ?? [])].sort((a, b) => a.id - b.id);
  const hilbertProfileById = new Map(
    (rawHotel.character_profiles ?? []).map((p) => [p.character_id, p]),
  );
  const rawGems = readJson('wpgem.json');
  const allGems = [...rawGems.mode_groups.flatMap((g) => g.items)].sort((a, b) => a.id - b.id);
  const gems = summarizeGems(allGems).publicGems;
  const rawBlessings = readJson('wantedposterbless.json');
  const allBlessings = [...rawBlessings.categories.flatMap((c) => c.items)].sort((a, b) => a.id - b.id);
  const blessings = summarizeBlessings(allBlessings).publicBlessings;
  const rawRelics = readJson('wantedposterrelic.json');
  const allRelics = [...(rawRelics.all_relics ?? [])].sort((a, b) => a.id - b.id);
  const relics = summarizeRelics(allRelics).publicRelics;

  const rawAchievements = readJson('achievements.json');
  const achievements = [...rawAchievements.achievements].sort((a, b) => a.id - b.id);
  const achCatById = new Map((rawAchievements.categories ?? []).map((c) => [c.id, c]));

  const rawReactor = readJson('reactor.json');
  const reactorCatalysts = [...(rawReactor.catalysts ?? [])].sort((a, b) => a.id - b.id);
  const reactorTypeById = new Map((rawReactor.gem_types ?? []).map((t) => [t.id, t]));
  const reactorTagById = new Map((rawReactor.effect_tags ?? []).map((t) => [t.id, t]));
  const reactorSynByKey = new Map((rawReactor.synergies ?? []).map((s) => [s.key, s]));

  const rawVault = readJson('memory_vault.json');
  const vaultHallByKey = new Map((rawVault.halls ?? []).map((h) => [h.key, h]));
  const vaultRegionById = new Map((rawVault.regions ?? []).map((r) => [r.id, r]));
  const vaultSubregionById = new Map();
  for (const reg of rawVault.regions ?? []) {
    for (const sub of reg.subregions ?? []) {
      vaultSubregionById.set(sub.id, sub);
    }
  }
  const vaultBooks = [...(rawVault.books ?? [])].sort((a, b) => a.order - b.order || a.item_id - b.item_id);
  const vaultGossips = [...(rawVault.gossips ?? [])].sort((a, b) => a.order - b.order || a.id - b.id);
  const vaultObservations = [...(rawVault.observations ?? [])].sort((a, b) => a.id - b.id);

  const combatGuideManifestPath = path.join(
    wikiRoot,
    'src',
    'data',
    'guide-docs',
    'combat-guide',
    'manifest.json',
  );
  const combatGuide = existsSync(combatGuideManifestPath)
    ? JSON.parse(readFileSync(combatGuideManifestPath, 'utf-8'))
    : null;

  const rawSparrowMail = readJson('sparrow_mail.json');
  const smCatById = new Map((rawSparrowMail.categories ?? []).map((c) => [c.id, c]));
  const smLetters = [...(rawSparrowMail.letters ?? [])];

  const rawCityAffairs = readJson('city_affairs.json');

  const rawTutorials = readJson('tutorials.json');
  const tutCatById = new Map((rawTutorials.categories ?? []).map((c) => [c.id, c]));
  const tutTexts = rawTutorials.texts ?? {};
  const tutEntries = [...(rawTutorials.entries ?? [])].sort(
    (a, b) => a.category_id - b.category_id || a.id - b.id,
  );

  let commissionPlacements = [];
  let taskTypeById = new Map();
  let commById = new Map();
  if (includeCommissions) {
    const rawCommissions = readJson('commissions.json');
    const types = rawCommissions.task_types ?? [];
    taskTypeById = new Map(types.map((t) => [t.id, t]));
    commById = new Map((rawCommissions.tasks ?? []).map((t) => [t.id, t]));
    const visible = (rawCommissions.tasks ?? []).filter((t) => (t.names?.zh || '').trim());
    commissionPlacements = summarizeCommissions(visible).placements;
  }

  mkdirSync(publicSearchDir, { recursive: true });
  const keepFiles = new Set();
  const manifest = {};

  for (const lang of LOCALES) {
    const ui = UI[lang];
    const modIdxOf = (key) => modules.indexOf(key);
    // Compact tuple: [modIdx, id, name, subLabel, rarity, subPath, shortIcon]
    // URL reconstruction on client:
    //   subPath === ''         -> `/${m[modIdx]}/${id}/`
    //   subPath includes '#'   -> `/${m[modIdx]}/${subPath}${id}`
    //   else                   -> `/${m[modIdx]}/${subPath}/${id}/`
    const rows = [];

    // characters (+ core skill names, self-gender title, talents & persona anchors)
    const charIdx = modIdxOf('characters');
    for (const c of characters) {
      const genderOpts = { gender: c.gender === 1 ? 'F' : 'M' };
      const name = textOf(c.names, lang) || `Character ${c.id}`;
      const elem = textOf(elemById.get(c.element_id)?.names, lang);
      const ident = textOf(identById.get(c.identity_id)?.names, lang);
      const title = textOf(c.title, lang, genderOpts);
      const hilbertSkill = textOf(hilbertProfileById.get(c.id)?.assist_skill?.name, lang);
      const coreSkills = (c.skills ?? [])
        .map((sk) => textOf(sk.name, lang))
        .filter(Boolean);
      const subParts = [elem, ident, `${c.rarity}★`, title, hilbertSkill, ...coreSkills].filter(
        (v, idx, arr) => v && arr.indexOf(v) === idx,
      );
      const icon = toShortIcon(c.icons?.head || c.icons?.card);
      rows.push([charIdx, c.id, name, subParts.join(' · '), c.rarity, '', icon]);

      // Talent tree & Persona quick entries (B6 — uses native subPath/id URL schema)
      if ((c.talent_nodes ?? []).length > 0) {
        rows.push([
          charIdx,
          'talents',
          `${name} · ${ui.talentsLabel}`,
          [elem, ident, ui.talentsLabel, String(c.id)].filter(Boolean).join(' · '),
          c.rarity,
          String(c.id),
          icon,
        ]);
      }
      if ((c.persona ?? []).length > 0) {
        const personaNames = (c.persona ?? []).map((pn) => textOf(pn.names, lang)).filter(Boolean);
        rows.push([
          charIdx,
          'char-persona',
          `${name} · ${ui.personaLabel}`,
          [ui.personaLabel, String(c.id), ...personaNames].filter(Boolean).join(' · '),
          c.rarity,
          `${c.id}/#`,
          icon,
        ]);
      }
    }

    // acquaintances (19 non-protagonist affinity dossiers)
    const acqIdx = modIdxOf('acquaintances');
    for (const c of acquaintances) {
      const genderOpts = { gender: c.gender === 1 ? 'F' : 'M' };
      const name = textOf(c.names, lang) || `Character ${c.id}`;
      const elem = textOf(elemById.get(c.element_id)?.names, lang);
      const ident = textOf(identById.get(c.identity_id)?.names, lang);
      const title = textOf(c.title, lang, genderOpts);
      const subParts = [ui.navAcquaintances, elem, ident, title].filter(Boolean);
      const icon = toShortIcon(c.icons?.head || c.icons?.card);
      rows.push([acqIdx, c.id, name, subParts.join(' · '), c.rarity, '', icon]);
    }

    // motives (+ resonation effect names & Deep Motive label)
    const motiveIdx = modIdxOf('motives');
    for (const m of motives) {
      const name = textOf(m.Name, lang) || `Motive ${m.ID}`;
      const ident = textOf(identById.get(m.Identity)?.names, lang);
      const subAttr = textOf(m.SubAttribute?.Names?.[0], lang);
      const typeTag = m.MotiveType === 2 ? textOf(rawMotives.motive_type_names?.['2'], lang) : '';
      const effNames = Array.from(
        new Set((m.Effects ?? []).map((e) => textOf(e.EffectName, lang)).filter(Boolean)),
      );
      const subParts = [typeTag, ident, subAttr, `${m.Rare}★`, ...effNames].filter(Boolean);
      const icon = toShortIcon(m.IconPath);
      rows.push([motiveIdx, m.ID, name, subParts.join(' · '), m.Rare, '', icon]);
    }

    // equipment (suits -> main -> sub)
    const equipIdx = modIdxOf('equipment');
    for (const s of suits) {
      const name = textOf(s.Name, lang) || `Suit ${s.SuitID}`;
      const desc = textOf(s.Description, lang).replace(/\s+/g, ' ').trim();
      const snippet = desc.length > 72 ? `${desc.slice(0, 72)}…` : desc;
      const subParts = [ui.suitTab, snippet].filter(Boolean);
      rows.push([equipIdx, s.SuitID, name, subParts.join(' · '), 0, 'suit', toShortIcon(s.Icon)]);
    }
    const mainDisp = textOf(rawEquip.display_names?.main, lang);
    for (const group of mainGroups) {
      const e = group.canonical;
      const name = textOf(e.Name, lang) || `Equip ${group.key}`;
      const mainAttrName = textOf(e.MainAttribute?.Name, lang);
      const subAttrName = textOf(e.SubAttributes?.[0]?.Name, lang);
      const subParts = Array.from(new Set([mainDisp, mainAttrName, subAttrName].filter(Boolean)));
      rows.push([equipIdx, group.key, name, subParts.join(' · '), group.defaultVariant.rarity, 'main', toShortIcon(e.Icon)]);
    }
    for (const group of subGroups) {
      const e = group.canonical;
      const name = textOf(e.Name, lang) || `Equip ${group.key}`;
      const slotRow = slotById.get(e.Slot);
      const sName = slotRow
        ? textOf(slotRow.Name, lang)
        : FALLBACK_SLOTS[e.Slot]?.[lang] || FALLBACK_SLOTS[e.Slot]?.zh || '';
      const suitName = textOf(e.SuitName, lang);
      const attrNames = Array.from(
        new Set([
          ...(e.MainAttributes ?? []).map((a) => textOf(a.Name, lang)),
          ...(e.SubAttributes ?? []).map((a) => textOf(a.Name, lang)),
        ]),
      ).filter(Boolean);
      const subParts = [sName, suitName, ...attrNames].filter(Boolean);
      rows.push([equipIdx, group.key, name, subParts.join(' · '), group.defaultVariant.rarity, 'sub', toShortIcon(e.Icon)]);
    }

    // reactor (21 active regular catalysts)
    const reactorIdx = modIdxOf('reactor');
    for (const c of reactorCatalysts) {
      const name = textOf(c.names, lang) || `Catalyst ${c.id}`;
      const typeName = textOf(reactorTypeById.get(c.gem_type)?.names, lang);
      const synName = c.synergy_group ? textOf(reactorSynByKey.get(c.synergy_group)?.names, lang) : '';
      const tagNames = (c.effect_tag_ids ?? [])
        .map((tid) => textOf(reactorTagById.get(tid)?.names, lang))
        .filter(Boolean);
      const subParts = Array.from(new Set([typeName, synName, ...tagNames].filter(Boolean)));
      rows.push([reactorIdx, c.id, name, subParts.join(' · '), c.rarity, '', toShortIcon(c.icon)]);
    }

    // items (1,323 public items with 12-lang disambiguation subLabel)
    const itemsIdx = modIdxOf('items');
    for (const item of items) {
      const name = textOf(item.names, lang) || `Item ${item.id}`;
      const tName = textOf(item.type?.names, lang);
      const subMeta = buildItemSubMeta(item, lang, ui, getCharName, textOf);
      const variantBadge = buildItemVariantBadge(
        equipItemGrouping.equipmentItemGroupByCanonicalId.get(item.id),
        ui,
      );
      const subParts = [tName, subMeta, variantBadge].filter(Boolean);
      rows.push([itemsIdx, item.id, name, subParts.join(' · '), item.rarity, '', toShortIcon(item.icon)]);
    }

    // enemies
    const enemiesIdx = modIdxOf('enemies');
    for (const e of enemies) {
      const name = textOf(e.names, lang) || `Enemy ${e.id}`;
      const rarity = MONSTER_TYPE_RARITY[e.monster_type] ?? 1;
      rows.push([enemiesIdx, e.id, name, e.monster_type, rarity, '', toShortIcon(e.icon)]);
    }

    // dungeons
    const dungeonsIdx = modIdxOf('dungeons');
    for (const cat of rawDungeons.Categories ?? []) {
      const catName = textOf(cat.TabName, lang);
      for (const group of cat.Groups ?? []) {
        const grpName = textOf(group.GroupName, lang);
        const icon = toShortIcon(group.ListIcon || cat.TabIcon);
        for (const d of group.Dungeons ?? []) {
          const name = textOf(d.Name, lang) || `Dungeon ${d.ID}`;
          const subParts = [catName, grpName, d.DifficultLabel].filter(Boolean);
          rows.push([dungeonsIdx, d.ID, name, subParts.join(' · '), 0, '', icon]);
        }
      }
    }

    // abyss
    const abyssIdx = modIdxOf('abyss');
    for (const a of abyssList) {
      const name = textOf(a.Name, lang) || `Abyss ${a.ID}`;
      rows.push([abyssIdx, a.ID, name, `${ui.navAbyss} · ${(a.Layers ?? []).length}`, 5, '', toShortIcon(a.Icon)]);
    }

    // hotel (3 hubs + 3 tiers + 40 events + 54 talents + 78 public gems + 126 public blessings + 28 public relics = 332)
    const hotelIdx = modIdxOf('hotel');
    const hNew = HOTEL_NEW_STRINGS[lang];
    const gPack = GEM_STRINGS[lang];
    const rPack = RELIC_STRINGS[lang];
    rows.push([hotelIdx, 'tiers', hNew.tiersTitle, ui.hotelTitle, 0, '', '']);
    rows.push([hotelIdx, 'events', hNew.eventsTitle, ui.hotelTitle, 0, '', '']);
    rows.push([hotelIdx, 'rewards', hNew.rewardsTitle, ui.hotelTitle, 0, '', '']);
    for (const tier of hotelTiers) {
      const tName = textOf(tier.names, lang) || `Tier ${tier.id}`;
      rows.push([hotelIdx, tier.id, tName, `${ui.hotelTitle} · ${hNew.tiersTitle}`, 0, 'tiers/#tier-', '']);
    }
    for (const ev of hotelEvents) {
      const rawEvName = textOf(ev.names, lang) || `Event ${ev.id}`;
      const speakers = (ev.primary_speakers ?? []).map((s) => textOf(s.names, lang)).filter(Boolean).join(' / ');
      const tier = ev.scope === 'theme' && ev.theme_ids?.length ? hotelTierById.get(ev.theme_ids[0]) : null;
      const scopeName = tier ? textOf(tier.names, lang) : hNew.eventCommonLabel;
      if (ev.title_kind === 'short_title') {
        const subParts = [hNew.eventsTitle, scopeName, speakers].filter(Boolean);
        rows.push([hotelIdx, ev.id, rawEvName, subParts.join(' · '), 0, 'events', '']);
      } else {
        const displayName = speakers ? `${scopeName} · ${speakers}` : `${scopeName} #${ev.id}`;
        const subParts = [hNew.eventsTitle, rawEvName].filter(Boolean);
        rows.push([hotelIdx, ev.id, displayName, subParts.join(' · '), 0, 'events', '']);
      }
    }
    for (const t of talentNodes) {
      const name = textOf(t.names, lang) || `Talent ${t.id}`;
      rows.push([hotelIdx, t.id, name, ui.talentSection, 0, 'talents', toShortIcon(t.icon)]);
    }
    for (const g of gems) {
      const name = textOf(g.names, lang) || `Gem ${g.id}`;
      const typeName = g.gem_type_info?.names
        ? textOf(g.gem_type_info.names, lang) || g.gem_type_info?.name_en || g.gem_type_info?.name || ''
        : lang === 'zh' || lang === 'zhtw'
          ? g.gem_type_info?.name || ''
          : g.gem_type_info?.name_en || g.gem_type_info?.name || '';
      const modeName = gPack.mode[g.mode_type] || '';
      const subParts = [ui.gemSection, typeName, modeName].filter(Boolean);
      rows.push([hotelIdx, g.id, name, subParts.join(' · '), 0, 'gems', toShortIcon(g.icon)]);
    }
    const bPack = BLESSING_STRINGS[lang];
    for (const b of blessings) {
      const name = textOf(b.names, lang) || `Blessing ${b.id}`;
      const archLabel = b.archetype_key ? (bPack.archetype[b.archetype_key] ?? '') : '';
      const qualLabel = bPack.quality[blessingQualityTier(b)] ?? '';
      const charNames =
        b.team_limit_type === 2
          ? (b.team_limit_param ?? []).map((cid) => getCharName(cid, lang)).filter(Boolean)
          : [];
      const subParts = [ui.blessingSection, archLabel, qualLabel, ...charNames].filter(Boolean);
      rows.push([hotelIdx, b.id, name, subParts.join(' · '), 0, 'blessings', toShortIcon(b.icon)]);
    }
    for (const r of relics) {
      const name = textOf(r.names, lang) || `Relic ${r.id}`;
      const qualLabel = rPack.quality[r.quality] ?? r.quality_name;
      const subParts = [ui.relicSection, qualLabel].filter(Boolean);
      rows.push([hotelIdx, r.id, name, subParts.join(' · '), r.quality, 'relics', toShortIcon(r.icon)]);
    }

    // achievements
    const achIdx = modIdxOf('achievements');
    for (const a of achievements) {
      const name = textOf(a.names, lang) || `Achievement ${a.id}`;
      const catName = textOf(achCatById.get(a.category_id)?.names, lang);
      const rName = textOf(ACHIEVEMENT_RARITY_NAMES[a.rarity], lang);
      const subParts = [catName, rName].filter(Boolean);
      rows.push([achIdx, a.id, name, subParts.join(' · '), 0, '', toShortIcon(a.medal_icon)]);
    }

    // memory-vault (57 books + 9 gossips + 109 observations = 175 entries; titles & metadata only)
    const mvIdx = modIdxOf('memory-vault');
    const mvBooksHall = textOf(vaultHallByKey.get('books')?.names, lang);
    const mvGossipHall = textOf(vaultHallByKey.get('gossip')?.names, lang);
    const mvObsHall = textOf(vaultHallByKey.get('observations')?.names, lang);
    const mvStrings = MEMORY_VAULT_STRINGS[lang];
    for (const b of vaultBooks) {
      const title = textOf(b.titles, lang) || `#${b.item_id}`;
      const fmtLabel = mvStrings.bookFormats[b.ui_type_key] || b.ui_type_key;
      const author = b.author1 ? textOf(b.author1, lang) : '';
      const subParts = [mvBooksHall, fmtLabel, author].filter(Boolean);
      rows.push([mvIdx, b.item_id, title, subParts.join(' · '), 0, 'books', toShortIcon(b.image)]);
    }
    for (const g of vaultGossips) {
      const title = textOf(g.titles, lang) || `#${g.id}`;
      const regName = textOf(vaultRegionById.get(g.region_id)?.names, lang);
      const subRegName = textOf(vaultSubregionById.get(g.subregion_id)?.names, lang);
      const subParts = [mvGossipHall, regName, subRegName].filter(Boolean);
      rows.push([mvIdx, g.id, title, subParts.join(' · '), 0, 'gossip/#gossip-', '']);
    }
    for (const o of vaultObservations) {
      const title = textOf(o.titles, lang) || `#${o.id}`;
      const regName = textOf(vaultRegionById.get(o.region_id)?.names, lang);
      const subRegName = textOf(vaultSubregionById.get(o.subregion_id)?.names, lang);
      const subParts = [mvObsHall, regName, subRegName].filter(Boolean);
      rows.push([mvIdx, o.id, title, subParts.join(' · '), 0, 'observations/#obs-', '']);
    }

    // sparrow-mail (36 live letters; titles & metadata only, no long bodies)
    const smIdx = modIdxOf('sparrow-mail');
    for (const l of smLetters) {
      const title = textOf(l.title, lang) || `#${l.id}`;
      const catName = textOf(smCatById.get(l.category)?.names, lang);
      const sender =
        textOf(l.sender, lang).replace(/\s+/g, ' ').trim() ||
        textOf(l.reply_receiver, lang).replace(/\s+/g, ' ').trim();
      const charName = l.character_id != null ? getCharName(l.character_id, lang) : '';
      const commTask = l.commission_id != null ? commById.get(l.commission_id) : null;
      const commName = commTask ? textOf(commTask.names, lang) : '';
      const subParts = Array.from(new Set([catName, sender, charName, commName].filter(Boolean)));
      rows.push([smIdx, l.id, title, subParts.join(' · '), l.is_wax_sealed ? 5 : 0, '', toShortIcon(l.sender_icon)]);
    }

    // city-affairs (138 high-value anchor & hub entries; excludes 68 Shop 302 items & 132 coffee orders)
    const caIdx = modIdxOf('city-affairs');
    const caPack = CITY_AFFAIRS_STRINGS[lang];
    const caModLabel = ui.navCityAffairs;
    const caTerms = rawCityAffairs.terms ?? {};
    const caPursuits = rawCityAffairs.pursuits ?? {};
    const caSg = caPursuits.scarlet_gambit ?? {};
    const caCoffee = caPursuits.coffeehouse ?? {};
    const caEq = caPursuits.equestrian ?? {};
    const caPeril = caPursuits.perilous ?? {};
    const caPursuitBySlug = new Map((caPursuits.entries ?? []).map((e) => [e.slug, e]));

    // 6 subpage hubs
    rows.push([caIdx, 'exchange', textOf(caTerms.exchange, lang) || caPack.exchangeTitle, caModLabel, 0, '', '']);
    rows.push([caIdx, 'salons', textOf(caTerms.salons, lang) || caPack.salonsTitle, caModLabel, 0, '', '']);
    for (const slug of ['scarlet-gambit', 'coffeehouse', 'equestrian', 'perilous']) {
      const ent = caPursuitBySlug.get(slug);
      const tName = textOf(ent?.titles, lang) || slug;
      rows.push([caIdx, slug, tName, `${caModLabel} · ${textOf(caTerms.pursuits, lang)}`, 0, '', toShortIcon(ent?.banner)]);
    }

    // 4 Intel Zone salons
    const salonsSub = textOf(caTerms.salons, lang) || caPack.salonsTitle;
    for (const s of rawCityAffairs.salons?.estates ?? []) {
      const sName = textOf(s.names, lang) || `#${s.house_id}`;
      const regName = textOf(s.region_names, lang);
      const subName = textOf(s.subregion_names, lang);
      const subParts = [salonsSub, regName, subName].filter(Boolean);
      rows.push([caIdx, s.house_id, sName, subParts.join(' · '), 0, 'salons/#salon-', toShortIcon(s.image)]);
    }

    // Scarlet Gambit: 72 jokers + 18 tarots + 9 planets + 8 buffs + 6 decks
    const sgLabel = textOf(caPursuitBySlug.get('scarlet-gambit')?.titles, lang) || caPack.sgTitle;
    for (const j of caSg.jokers ?? []) {
      const jName = textOf(j.names, lang) || `#${j.id}`;
      const subParts = [sgLabel, caPack.sgTabJokers].filter(Boolean);
      rows.push([caIdx, j.id, jName, subParts.join(' · '), j.quality + 1, 'scarlet-gambit/#joker-', toShortIcon(j.icon)]);
    }
    for (const t of caSg.tarots ?? []) {
      const tName = textOf(t.names, lang) || `#${t.id}`;
      rows.push([caIdx, t.id, tName, `${sgLabel} · ${caPack.sgTarotsTitle}`, 0, 'scarlet-gambit/#tarot-', toShortIcon(t.icon)]);
    }
    for (const pl of caSg.planets ?? []) {
      const pName = textOf(pl.names, lang) || `#${pl.id}`;
      rows.push([caIdx, pl.id, pName, `${sgLabel} · ${caPack.sgPlanetsTitle}`, 0, 'scarlet-gambit/#planet-', toShortIcon(pl.icon)]);
    }
    for (const bf of caSg.buffs ?? []) {
      const bName = textOf(bf.names, lang) || `#${bf.id}`;
      rows.push([caIdx, bf.id, bName, `${sgLabel} · ${caPack.sgBuffsTitle}`, 0, 'scarlet-gambit/#buff-', toShortIcon(bf.icon)]);
    }
    for (const dk of caSg.decks ?? []) {
      const dName = textOf(dk.names, lang) || `#${dk.id}`;
      const cName = getCharName(dk.character_id, lang);
      rows.push([caIdx, dk.id, dName, `${sgLabel} · ${cName}`, 5, 'scarlet-gambit/#deck-', toShortIcon(dk.back_icon)]);
      for (const lv of dk.levels ?? []) {
        const lvName = textOf(lv.names, lang) || `#${lv.id}`;
        rows.push([
          caIdx,
          lv.id,
          lvName,
          `${sgLabel} · ${cName} · ${dName}`,
          0,
          'scarlet-gambit/stages',
          toShortIcon(dk.back_icon),
        ]);
      }
    }

    // Coffeehouse: 8 stages (direct detail pages)
    const cfLabel = textOf(caPursuitBySlug.get('coffeehouse')?.titles, lang) || caPack.coffeeTitle;
    for (const st of caCoffee.stages ?? []) {
      const stName = textOf(st.names, lang) || `#${st.id}`;
      const modeTag = st.mode === 'endless' ? caPack.coffeeEndlessTag : caPack.coffeeNormalTag;
      rows.push([caIdx, st.id, stName, `${cfLabel} · ${modeTag}`, 0, 'coffeehouse', '']);
    }

    // Equestrian: 4 standard tracks + 2 quest tracks (direct detail pages)
    const eqLabel = textOf(caPursuitBySlug.get('equestrian')?.titles, lang) || caPack.eqTitle;
    for (const tr of caEq.tracks ?? []) {
      const trName = textOf(tr.names, lang) || `#${tr.id}`;
      const trSub = tr.is_quest_track ? `${eqLabel} · ${caPack.eqQuestTracksTitle}` : eqLabel;
      rows.push([caIdx, tr.id, trName, trSub, 0, 'equestrian', toShortIcon(tr.map_image)]);
    }

    // Perilous: 3 target types
    const prLabel = textOf(caPursuitBySlug.get('perilous')?.titles, lang) || caPack.perilousTitle;
    for (const tg of caPeril.targets ?? []) {
      const tgName = textOf(tg.names, lang) || tg.key;
      const orgName = textOf(tg.organization_names, lang);
      const subParts = [prLabel, orgName].filter(Boolean);
      rows.push([caIdx, tg.key, tgName, subParts.join(' · '), 0, 'perilous/#target-', toShortIcon(tg.icon)]);
    }

    // 9: guides (mechanics research monographs)
    const guidesModIdx = modules.indexOf('guides');
    if (combatGuide && guidesModIdx >= 0) {
      const edition = lang === 'zh' || lang === 'zhtw' ? 'zh' : 'en';
      const seriesTitle = combatGuide.title[edition];
      rows.push([
        guidesModIdx,
        combatGuide.slug,
        seriesTitle,
        `${ui.homeMechanicsTitle} · ${combatGuide.guideVersion} (${combatGuide.gameVersion})`,
        5,
        combatGuide.column,
        '',
      ]);
      for (const part of combatGuide.parts ?? []) {
        const secKeywords = (part.sections ?? []).map((s) => s.title[edition]).join(' · ');
        rows.push([
          guidesModIdx,
          part.slug,
          `${part.code} ${part.title[edition]}`,
          `${seriesTitle} · ${secKeywords}`,
          0,
          `${combatGuide.column}/${combatGuide.slug}`,
          '',
        ]);
      }
    }

    // 9b: tutorials (110 catalog entries + direct anchor hits for distinct step sub-titles)
    const tutModIdx = modules.indexOf('tutorials');
    if (tutModIdx >= 0) {
      const tutText = (tid) => {
        const loc = tutTexts[String(tid)];
        if (!loc) return '';
        const raw = loc[lang]?.trim() || loc.zh?.trim() || '';
        return stripTutorialRichText(raw, lang, 'keyboard');
      };
      for (const entry of tutEntries) {
        const cat = tutCatById.get(entry.category_id);
        const catName = textOf(cat?.names, lang);
        const catIcon = toShortIcon(cat?.icon);
        const mainTitle = tutText(entry.title_id) || `Tutorial ${entry.id}`;
        const distinctSubSteps = [];
        const seenTitles = new Set([mainTitle]);
        for (const step of entry.steps ?? []) {
          const stTitle = tutText(step.title_id);
          if (stTitle && !seenTitles.has(stTitle)) {
            seenTitles.add(stTitle);
            distinctSubSteps.push({ step, title: stTitle });
          }
        }
        const subParts = [catName, `${(entry.steps ?? []).length}p`, ...distinctSubSteps.map((x) => x.title)].filter(Boolean);
        rows.push([tutModIdx, entry.id, mainTitle, subParts.join(' · '), 0, '', catIcon]);

        for (const { step, title: stTitle } of distinctSubSteps) {
          rows.push([
            tutModIdx,
            `step-${step.id}`,
            stTitle,
            [mainTitle, catName].filter(Boolean).join(' · '),
            0,
            `${entry.id}/#`,
            catIcon,
          ]);
        }
      }
    }

    // 10 (optional): commissions when un-hidden (public commissions only, with disambiguated subtext)
    if (includeCommissions) {
      const commModIdx = modules.indexOf('commissions');
      for (const pl of commissionPlacements) {
        const task = pl.task;
        const name = textOf(task.names, lang) || `Task ${task.id}`;
        const tName = textOf(taskTypeById.get(task.type_id)?.names, lang);
        const subtext = buildCommissionSubtext(task, lang, {
          role: pl.role,
          hasSameNameSibling: pl.hasSameNameSibling,
        });
        const area = textOf(task.areas, lang);
        const subParts = [tName, subtext, area].filter((v, idx, arr) => v && arr.indexOf(v) === idx);
        rows.push([commModIdx, task.id, name, subParts.join(' · '), 0, '', '']);
      }
    }

    // 11: changelog (lightweight hub + 6 version milestones, low weight)
    const changelogModIdx = modules.indexOf('changelog');
    const changelogPath = path.join(wikiRoot, 'src', 'data', 'changelog.json');
    if (changelogModIdx >= 0 && existsSync(changelogPath)) {
      const clDoc = JSON.parse(readFileSync(changelogPath, 'utf-8'));
      const edition = lang === 'zh' || lang === 'zhtw' ? 'zh' : 'en';
      const versions = clDoc.versions ?? [];
      const entries = clDoc.entries ?? [];
      const latestVer = versions[0]?.version || versionInfo.version;
      const latestDate = entries[0]?.date || '';
      rows.push([
        changelogModIdx,
        'top',
        ui.navChangelog,
        `v${latestVer}${latestDate ? ` · ${latestDate}` : ''} · ${ui.changelogSubtitle}`,
        0,
        '#',
        '',
      ]);
      for (const ver of versions) {
        const verHeadline = ver.headline?.[edition] || ver.headline?.zh || '';
        rows.push([
          changelogModIdx,
          ver.anchor,
          `v${ver.version} · ${ui.navChangelog}`,
          `${ver.dateTo} · ${verHeadline}`,
          0,
          '#',
          '',
        ]);
      }
    }

    const payload = { v: versionInfo.version, m: modules, r: rows };
    const json = JSON.stringify(payload);
    const hash = hashContent(json);
    const filename = `index-${lang}.${hash}.json`;
    const full = path.join(publicSearchDir, filename);
    keepFiles.add(filename);
    if (!existsSync(full)) {
      writeFileSync(full, json, 'utf-8');
    }
    manifest[lang] = `/search/${filename}`;
  }

  for (const entry of readdirSync(publicSearchDir)) {
    if (!keepFiles.has(entry)) {
      rmSync(path.join(publicSearchDir, entry), { force: true });
    }
  }

  return { manifest, count: keepFiles.size };
}

// Allow standalone invocation: `node scripts/build-search-index.mjs`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { manifest, count } = buildSearchIndexes();
  console.log(`[build-search-index] emitted ${count} search indexes:`, Object.values(manifest).join(', '));
}
