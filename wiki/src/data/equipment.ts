import { LOCALE_META, type Locale } from './i18n';
import { itemById } from './items';
import { assetUrl } from './paths';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { attributeFormat, numLocale } from './attributeRules';
import { characterById, type Character } from './characters';
import { hotelTierOfEpiphany, type HotelTier } from './hotel';
import { EQUIPMENT_STRINGS } from './equipmentStrings';
import {
  buildDisambiguatedAttrOptions,
  buildMainGroupSummary,
  buildSubGroupSummary,
  type AttrFilterOption,
  type MainGroupSummaryData,
  type SubGroupSummaryData,
} from './equipmentCalc';
import {
  groupSubEquipment,
  variantTierKey,
  type SubEquipmentGroup,
  type SubEquipmentVariant,
  type SubEquipmentVariantLookup,
} from './subEquipmentGroups';
import {
  groupMainEquipment,
  isLegacyCbtMainEquipmentId,
  type MainEquipmentGroup,
  type MainEquipmentVariant,
  type MainEquipmentVariantLookup,
  type LegacyMainRedirectTarget,
} from './mainEquipmentGroups';

export {
  textOf,
  variantTierKey,
  isLegacyCbtMainEquipmentId,
  type AttrFilterOption,
  type SubEquipmentGroup,
  type SubEquipmentVariant,
  type SubEquipmentVariantLookup,
  type MainEquipmentGroup,
  type MainEquipmentVariant,
  type MainEquipmentVariantLookup,
  type LegacyMainRedirectTarget,
};

export interface EquipAttribute {
  Type: string;
  Name: LocalizedText;
  Icon?: string | null;
  BaseValue: number;
  /** 游戏内展示值：按 (稀有度, 装备等级, ScaleID) 缩放并向下取整；缺省时回退 BaseValue。 */
  Value?: number;
  /** 未取整的精确计算值（游戏实际计算所用），站点按 +2 位小数展示；缺省时回退 Value。 */
  PreciseValue?: number;
  RefineID?: number;
}

export interface SubEquipment {
  ID: number;
  Slot: number;
  SlotName: LocalizedText;
  Name: LocalizedText;
  Description: LocalizedText;
  Backstory: LocalizedText;
  Icon: string | null;
  EquipmentLevel: number;
  SuitID: number;
  SuitName: LocalizedText;
  MainAttributes: EquipAttribute[];
  SubAttributes: EquipAttribute[];
  DecomposeItems: string[];
}

export interface EnchantAttribute {
  Type: string;
  Name: LocalizedText;
  Icon?: string | null;
  Value: number;
}

export interface EnchantUpgradeLevel {
  Level: number;
  Factor: number;
}

export interface EnchantSkillBonus {
  SkillTypes: number[];
  Name: LocalizedText;
  BaseLevel: number;
}

export interface EnchantEntry {
  EnchantID: number;
  Rare: number;
  Weight: number;
  Effective: boolean;
  Attributes: EnchantAttribute[];
  SkillBonuses?: EnchantSkillBonus[];
  UpgradeLevels: EnchantUpgradeLevel[];
  Probability: number;
}

export interface EnchantPool {
  PoolID: number;
  PoolType?: number;
  TotalWeight: number;
  Entries: EnchantEntry[];
}

export interface EnchantConfig {
  MaxSlots?: number;
  PityCount?: number;
  NormalPoolIDs?: number[];
  CostItemID?: number;
  CostItemCount?: number;
  CostMoneyType?: number;
  CostMoney?: number;
  RecycleRate?: number;
  SubRefineMaxLevel?: number;
  MainRefineMaxLevel?: number;
}

export interface BackstorySupplement {
  TextID: number;
  Text: LocalizedText;
  EnchantIDs: number[];
}

export interface MainEquipment {
  ID: number;
  EquipmentLevel: number;
  Name: LocalizedText;
  Description: LocalizedText;
  Backstory: LocalizedText;
  BackstorySupplements?: BackstorySupplement[];
  Icon: string | null;
  MainAttribute: { Type: string; Name: LocalizedText; Icon?: string | null; Value: number };
  SubAttributes: EquipAttribute[];
  Affix: {
    ID: number;
    AttributeType: string;
    AttributeName: LocalizedText;
    Icon?: string | null;
    AttributeValue: number;
  };
  EnchantPoolIDs?: number[];
  DecomposeItems: string[];
  DescriptionUnverified?: boolean;
  DescriptionAudit?: Record<string, unknown>;
}

export interface Suit {
  SuitID: number;
  Name: LocalizedText;
  Description: LocalizedText;
  Descriptions?: LocalizedText[];
  Icon: string | null;
  RawSuitIcon?: string | null;
  PreviewItemID?: number | null;
  PieceCounts: number[];
  AffixIDs: number[];
}

export interface RefineSideConfig {
  MaxLevel: number;
  CostMoneyType: number;
  CostMoneyPerUnit: number;
  CostItemID: number;
  BatchSelectMax: number;
}

export interface RefineConfig {
  Sub: RefineSideConfig;
  Main: RefineSideConfig;
}

export interface AutoWearEntry {
  CharID: number;
  SuitIDs: number[];
  MainKeys: string[];
  MainIDs: number[];
}

export interface EquipSlot {
  ID: number;
  Name: LocalizedText;
}

export interface RefineLevel {
  Level: number;
  Scale: number;
}

export interface EquipmentData {
  _meta: { schema_version: string; generated_at: string; audit?: Record<string, unknown> };
  display_names: { main: LocalizedText; sub: LocalizedText };
  stats: Record<string, number>;
  Slots: EquipSlot[];
  RefineTable: Record<string, RefineLevel[]>;
  RefineConfig?: RefineConfig;
  EnchantPools?: Record<string, EnchantPool>;
  EnchantConfig?: EnchantConfig;
  AutoWear?: AutoWearEntry[];
  SubEquipment: SubEquipment[];
  MainEquipment: MainEquipment[];
  Suits: Suit[];
  RareConfig: Array<Record<string, unknown>>;
}

export const equipmentData = loadWikiJson<EquipmentData>('equipment.json');

export const subEquipment = [...equipmentData.SubEquipment].sort((a, b) => a.ID - b.ID);
export const mainEquipment = [...equipmentData.MainEquipment].sort((a, b) => a.ID - b.ID);
export const suits = [...equipmentData.Suits].sort((a, b) => a.SuitID - b.SuitID);
export const suitById = new Map<number, Suit>(suits.map((s) => [s.SuitID, s]));
export const slots = [...(equipmentData.Slots ?? [])].sort((a, b) => a.ID - b.ID);
export const refineTable = equipmentData.RefineTable ?? {};
export const refineConfig: RefineConfig = equipmentData.RefineConfig ?? {
  Sub: { MaxLevel: 5, CostMoneyType: 1, CostMoneyPerUnit: 10000, CostItemID: 13000001, BatchSelectMax: 20 },
  Main: { MaxLevel: 5, CostMoneyType: 1, CostMoneyPerUnit: 50000, CostItemID: 13000001, BatchSelectMax: 20 },
};
export const enchantPoolsMap = equipmentData.EnchantPools ?? {};
export const enchantConfig: EnchantConfig = equipmentData.EnchantConfig ?? {};
export const autoWearEntries: AutoWearEntry[] = equipmentData.AutoWear ?? [];

export function refineScales(refineId: number | null | undefined): RefineLevel[] {
  if (refineId == null) return [];
  return refineTable[String(refineId)] ?? [];
}

export function enchantPoolsOf(equip: MainEquipment): EnchantPool[] {
  return (equip.EnchantPoolIDs ?? [])
    .map((pid) => enchantPoolsMap[String(pid)])
    .filter((pool): pool is EnchantPool => Boolean(pool && pool.Entries?.length));
}

/** Shared normal addenda pool (PoolType === 1, currently Pool 101 containing all 22 ending effects). */
export const normalEnchantPool: EnchantPool | null = (() => {
  for (const pid of enchantConfig.NormalPoolIDs ?? []) {
    const pool = enchantPoolsMap[String(pid)];
    if (pool && pool.Entries?.length) return pool;
  }
  for (const pool of Object.values(enchantPoolsMap)) {
    if (pool.PoolType === 1 && pool.Entries?.length) return pool;
  }
  const fallback = enchantPoolsMap['101'];
  return fallback && fallback.Entries?.length ? fallback : null;
})();

export interface MergedEnchantRow {
  enchantId: number;
  entry: EnchantEntry;
  inPityPool: boolean;
  normalWeight: number;
  normalProbability: number;
  /** True when hitting this entry in the normal pool resets the pity counter (currently EnchantID 22). */
  resetsPityInNormal: boolean;
  pityWeight: number | null;
  pityProbability: number | null;
  /** 1-based in-game enhancement tier count (e.g. 5 tiers for stat affixes, 3 tiers for skill levels). */
  maxStage: number;
  /** Max-tier factor in per-myriad (50000 for 5x, 30000 for 3x). */
  maxFactor: number;
}

export interface MergedEnchantSummary {
  rows: MergedEnchantRow[];
  totalCount: number;
  pityCount: number;
  nonPityCount: number;
  normalPoolId: number | null;
  pityPoolIds: number[];
}

/** Merge the shared normal pool (Pool 101) with an Epiphany's dedicated pity pool(s) into one table. */
export function mergedEnchantRowsOf(equip: MainEquipment): MergedEnchantSummary {
  const pityPools = enchantPoolsOf(equip);
  const normalPool = normalEnchantPool;

  const normalById = new Map<number, EnchantEntry>();
  for (const entry of normalPool?.Entries ?? []) {
    normalById.set(entry.EnchantID, entry);
  }

  const pityById = new Map<number, EnchantEntry>();
  for (const pool of pityPools) {
    for (const entry of pool.Entries ?? []) {
      if (!pityById.has(entry.EnchantID)) {
        pityById.set(entry.EnchantID, entry);
      }
    }
  }

  const allIds = new Set<number>([...normalById.keys(), ...pityById.keys()]);
  const rows: MergedEnchantRow[] = [];

  for (const enchantId of allIds) {
    const normalEntry = normalById.get(enchantId) ?? null;
    const pityEntry = pityById.get(enchantId) ?? null;
    const entry = pityEntry ?? normalEntry;
    if (!entry) continue;

    const levels = entry.UpgradeLevels ?? [];
    const lastLv = levels.length > 0 ? levels[levels.length - 1] : null;
    const maxStage = lastLv ? lastLv.Level + 1 : 1;
    const maxFactor = lastLv ? lastLv.Factor : 10000;

    rows.push({
      enchantId,
      entry,
      inPityPool: pityEntry !== null,
      normalWeight: normalEntry?.Weight ?? 0,
      normalProbability: normalEntry?.Probability ?? 0,
      resetsPityInNormal: Boolean(normalEntry?.Effective),
      pityWeight: pityEntry ? pityEntry.Weight : null,
      pityProbability: pityEntry ? pityEntry.Probability : null,
      maxStage,
      maxFactor,
    });
  }

  rows.sort((a, b) => {
    if (a.inPityPool !== b.inPityPool) return a.inPityPool ? -1 : 1;
    if (a.inPityPool && b.inPityPool) {
      const pDiff = (b.pityProbability ?? 0) - (a.pityProbability ?? 0);
      if (Math.abs(pDiff) > 1e-9) return pDiff;
    }
    const nDiff = b.normalProbability - a.normalProbability;
    if (Math.abs(nDiff) > 1e-9) return nDiff;
    return a.enchantId - b.enchantId;
  });

  const pityCount = rows.filter((r) => r.inPityPool).length;
  return {
    rows,
    totalCount: rows.length,
    pityCount,
    nonPityCount: rows.length - pityCount,
    normalPoolId: normalPool?.PoolID ?? null,
    pityPoolIds: pityPools.map((pool) => pool.PoolID),
  };
}

/** Map P_EquipmentConstConfig CostMoneyType to its display item ID (1 = Ounce / 盎司). */
export function enchantCostMoneyItemId(moneyType: number | undefined): number {
  return moneyType === 1 || moneyType == null ? 1 : moneyType;
}

/** Lookup any enchant entry by EnchantID (prefers universal Pool 101, then falls back across all pools). */
export const enchantByIdMap: Map<number, EnchantEntry> = (() => {
  const map = new Map<number, EnchantEntry>();
  const pool101 = enchantPoolsMap['101'];
  if (pool101) {
    for (const entry of pool101.Entries ?? []) {
      map.set(entry.EnchantID, entry);
    }
  }
  for (const pool of Object.values(enchantPoolsMap)) {
    for (const entry of pool.Entries ?? []) {
      if (!map.has(entry.EnchantID)) {
        map.set(entry.EnchantID, entry);
      }
    }
  }
  return map;
})();

/** Rarity is not part of equipment.json; join via the Items module by shared ID. */
export function equipmentRarity(id: number): number {
  return itemById.get(id)?.rarity ?? 1;
}

export const EQUIP_SLOTS: Record<number, LocalizedText> = {
  1: { zh: '头部', en: 'Head', ko: '머리', zhtw: '頭部', ja: '頭', de: 'Kopf', es: 'Cabeza', fr: 'Tête', id: 'Kepala', pt: 'Cabeça', ru: 'Голова', th: 'ศีรษะ' },
  2: { zh: '项链', en: 'Necklace', ko: '목걸이', zhtw: '項鏈', ja: 'ネックレス', de: 'Halskette', es: 'Collar', fr: 'Collier', id: 'Kalung', pt: 'Colar', ru: 'Ожерелье', th: 'สร้อยคอ' },
  3: { zh: '副武器', en: 'Off-Hand', ko: '보조 무기', zhtw: '副武器', ja: '副武器', de: 'Nebenhand', es: 'Mano sec.', fr: 'Main sec.', id: 'Senjata Sekunder', pt: 'Mão Sec.', ru: 'Доп. оружие', th: 'อาวุธรอง' },
  4: { zh: '饰品', en: 'Ornament', ko: '장신구', zhtw: '飾品', ja: '装飾品', de: 'Schmuck', es: 'Adorno', fr: 'Ornement', id: 'Ornamen', pt: 'Ornamento', ru: 'Украшение', th: 'เครื่องประดับ' },
};

const slotById = new Map(slots.map((entry) => [entry.ID, entry]));

export function slotName(slot: number, lang: Locale): string {
  const row = slotById.get(slot);
  if (row) return textOf(row.Name, lang);
  return EQUIP_SLOTS[slot]?.[lang] || EQUIP_SLOTS[slot]?.zh || `Slot ${slot}`;
}

export function equipName(
  equip: { Name: LocalizedText; ID: number },
  lang: Locale,
): string {
  return textOf(equip.Name, lang) || `Equip ${equip.ID}`;
}

export function suitName(suit: Suit, lang: Locale): string {
  return textOf(suit.Name, lang) || `Suit ${suit.SuitID}`;
}

/** Parse a decompose entry like "13000005=20" into item id + count. */
export function parseDecompose(entry: string): { itemId: number; count: number } | null {
  const match = entry.match(/^(\d+)=(\d+)$/);
  if (!match) return null;
  return { itemId: Number(match[1]), count: Number(match[2]) };
}

export function decomposeItemName(itemId: number, lang: Locale): string {
  const item = itemById.get(itemId);
  return textOf(item?.names, lang) || `Item ${itemId}`;
}

export function subEquipmentBySuit(suitId: number): SubEquipment[] {
  return subEquipment.filter((entry) => entry.SuitID === suitId);
}

export const NAMED_SUIT_IDS = new Set(suits.map((suit) => suit.SuitID));

const groupedSub = groupSubEquipment<SubEquipment>(subEquipment, equipmentRarity);
export const subEquipmentGroups: SubEquipmentGroup<SubEquipment>[] = groupedSub.groups;
export const subEquipmentGroupByKey: Map<string, SubEquipmentGroup<SubEquipment>> =
  groupedSub.groupByKey;
export const subEquipmentVariantById: Map<number, SubEquipmentVariantLookup<SubEquipment>> =
  groupedSub.variantLookupById;

const groupedMain = groupMainEquipment<MainEquipment>(mainEquipment, equipmentRarity);
export const mainEquipmentGroups: MainEquipmentGroup<MainEquipment>[] = groupedMain.groups;
export const mainEquipmentGroupByKey: Map<string, MainEquipmentGroup<MainEquipment>> =
  groupedMain.groupByKey;
export const mainEquipmentVariantById: Map<number, MainEquipmentVariantLookup<MainEquipment>> =
  groupedMain.variantLookupById;
export const legacyMainEquipment: MainEquipment[] = groupedMain.legacyItems;
export const legacyMainEquipmentTargetById: Map<number, LegacyMainRedirectTarget> =
  groupedMain.legacyRedirectTargetById;

export function subEquipmentGroupsBySuit(suitId: number): SubEquipmentGroup<SubEquipment>[] {
  return subEquipmentGroups.filter((group) => group.canonical.SuitID === suitId);
}

/** B7：建立某件启示的 EnchantID → 续篇序号（1-based）精确查表（不能按是否在保底池推算） */
export function backstoryEpisodeByEnchantId(equip: MainEquipment): Map<number, number> {
  const map = new Map<number, number>();
  const validSupplements = (equip.BackstorySupplements ?? []).filter((sup) => Boolean(textOf(sup.Text, 'zh')));
  validSupplements.forEach((sup, idx) => {
    const ep = idx + 1;
    for (const encId of sup.EnchantIDs ?? []) {
      if (!map.has(encId)) map.set(encId, ep);
    }
  });
  return map;
}

/** B6：精确查找启示分组中命中希尔伯特旅馆自选池的变体（当前均为 5★ 72500xxx） */
export interface EpiphanyHotelSource {
  tier: HotelTier;
  variantId: number;
  rarity: number;
}

export function epiphanyHotelSourceOfGroup(
  group: MainEquipmentGroup<MainEquipment>,
): EpiphanyHotelSource | null {
  for (const variant of group.variants) {
    const tier = hotelTierOfEpiphany(variant.id);
    if (tier) {
      return { tier, variantId: variant.id, rarity: variant.rarity };
    }
  }
  return null;
}

// ---------- C1 客户端自动穿戴排序索引（公开角色 Top 3） ----------

export interface CharacterAutoWearRef {
  suits: Array<{ rank: 1 | 2 | 3; suit: Suit }>;
  mains: Array<{ rank: 1 | 2 | 3; group: MainEquipmentGroup<MainEquipment> }>;
}

export interface EquipAutoWearReverseRef {
  rank1: Character[];
  rank23: Array<{ char: Character; rank: 2 | 3 }>;
}

const autoWearByCharId = new Map<number, CharacterAutoWearRef>();
const autoWearSuitReverse = new Map<number, EquipAutoWearReverseRef>();
const autoWearMainReverse = new Map<string, EquipAutoWearReverseRef>();

for (const entry of autoWearEntries) {
  const char = characterById.get(entry.CharID);
  if (!char) continue;

  const topSuits: CharacterAutoWearRef['suits'] = [];
  for (let i = 0; i < Math.min(3, entry.SuitIDs.length); i++) {
    const sid = entry.SuitIDs[i];
    const suit = suitById.get(sid);
    if (!suit) continue;
    const rank = (i + 1) as 1 | 2 | 3;
    topSuits.push({ rank, suit });

    let rev = autoWearSuitReverse.get(sid);
    if (!rev) {
      rev = { rank1: [], rank23: [] };
      autoWearSuitReverse.set(sid, rev);
    }
    if (rank === 1) rev.rank1.push(char);
    else rev.rank23.push({ char, rank });
  }

  const topMains: CharacterAutoWearRef['mains'] = [];
  for (let i = 0; i < Math.min(3, entry.MainKeys.length); i++) {
    const key = entry.MainKeys[i];
    const group = mainEquipmentGroupByKey.get(key);
    if (!group) continue;
    const rank = (i + 1) as 1 | 2 | 3;
    topMains.push({ rank, group });

    let rev = autoWearMainReverse.get(key);
    if (!rev) {
      rev = { rank1: [], rank23: [] };
      autoWearMainReverse.set(key, rev);
    }
    if (rank === 1) rev.rank1.push(char);
    else rev.rank23.push({ char, rank });
  }

  autoWearByCharId.set(char.id, { suits: topSuits, mains: topMains });
}

for (const rev of autoWearSuitReverse.values()) {
  rev.rank1.sort((a, b) => b.rarity - a.rarity || a.id - b.id);
  rev.rank23.sort((a, b) => a.rank - b.rank || b.char.rarity - a.char.rarity || a.char.id - b.char.id);
}
for (const rev of autoWearMainReverse.values()) {
  rev.rank1.sort((a, b) => b.rarity - a.rarity || a.id - b.id);
  rev.rank23.sort((a, b) => a.rank - b.rank || b.char.rarity - a.char.rarity || a.char.id - b.char.id);
}

export function autoWearForCharacter(charId: number): CharacterAutoWearRef | null {
  return autoWearByCharId.get(charId) ?? null;
}

export function autoWearCharactersForSuit(suitId: number): EquipAutoWearReverseRef {
  return autoWearSuitReverse.get(suitId) ?? { rank1: [], rank23: [] };
}

export function autoWearCharactersForMain(groupKey: string): EquipAutoWearReverseRef {
  return autoWearMainReverse.get(groupKey) ?? { rank1: [], rank23: [] };
}

export interface SubAttrPreview {
  name: string;
  value: string;
  kind?: 'main' | 'sub';
}

export type SubGroupSummary = SubGroupSummaryData;

export function subGroupSuitName(equip: SubEquipment, lang: Locale): string {
  return textOf(equip.SuitName, lang) || (equip.SuitID > 0 ? `Suit ${equip.SuitID}` : '');
}

export function toSubGroupSummary(
  group: SubEquipmentGroup<SubEquipment>,
  lang: Locale,
): SubGroupSummary {
  const canonical = group.canonical;
  return buildSubGroupSummary(
    {
      key: group.key,
      defaultId: group.defaultVariant.id,
      defaultLevel: group.defaultVariant.level,
      defaultRarity: group.defaultVariant.rarity,
      name: equipName(canonical, lang),
      slotName: slotName(canonical.Slot, lang),
      slot: canonical.Slot,
      suitId: canonical.SuitID,
      suitName: subGroupSuitName(canonical, lang),
      icon: assetUrl(canonical.Icon) ?? null,
      canonicalMainAttrs: canonical.MainAttributes ?? [],
      canonicalSubAttrs: canonical.SubAttributes ?? [],
      variantIds: group.variantIds,
      variants: group.variants.map((v) => ({
        id: v.id,
        level: v.level,
        rarity: v.rarity,
        mainAttr: v.equip.MainAttributes[0] ?? null,
        subAttr: v.equip.SubAttributes[0] ?? null,
      })),
    },
    (attr) => textOf(attr.Name, lang),
    attributeFormat,
    numLocale(lang),
  );
}

export function availableSubSuits(lang: Locale): Array<{ id: number; name: string }> {
  const map = new Map<number, string>();
  for (const group of subEquipmentGroups) {
    const sid = group.canonical.SuitID;
    if (sid > 0 && !map.has(sid)) {
      map.set(sid, subGroupSuitName(group.canonical, lang));
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([id, name]) => ({ id, name }));
}

export function availableEquipAttributes(lang: Locale): AttrFilterOption[] {
  const nameByType = new Map<string, string>();
  for (const group of subEquipmentGroups) {
    for (const attr of [...(group.canonical.MainAttributes ?? []), ...(group.canonical.SubAttributes ?? [])]) {
      if (attr.Type && !nameByType.has(attr.Type)) {
        nameByType.set(attr.Type, textOf(attr.Name, lang));
      }
    }
  }
  const s = EQUIPMENT_STRINGS[lang];
  const tag = LOCALE_META[lang]?.htmlLang || 'zh-CN';
  return buildDisambiguatedAttrOptions(
    Array.from(nameByType.keys()),
    (type) => nameByType.get(type) ?? type,
    attributeFormat,
    s.attrFlatSuffix,
    s.attrPercentSuffix,
    tag,
  );
}

export type MainGroupSummary = MainGroupSummaryData;

export function toMainGroupSummary(
  group: MainEquipmentGroup<MainEquipment>,
  lang: Locale,
): MainGroupSummary {
  const canonical = group.canonical;
  return buildMainGroupSummary(
    {
      key: group.key,
      defaultId: group.defaultVariant.id,
      defaultRarity: group.defaultVariant.rarity,
      name: equipName(canonical, lang),
      fullDesc: textOf(canonical.Description, lang),
      icon: assetUrl(canonical.Icon) ?? null,
      canonicalMainAttr: canonical.MainAttribute,
      canonicalSubAttrs: canonical.SubAttributes ?? [],
      variantIds: group.variantIds,
      variants: group.variants.map((v) => ({
        id: v.id,
        rarity: v.rarity,
        mainAttr: v.equip.MainAttribute,
        subAttr: v.equip.SubAttributes[0] ?? null,
      })),
    },
    (attr) => textOf(attr.Name, lang),
    attributeFormat,
    numLocale(lang),
  );
}

export function availableMainEquipAttributes(lang: Locale): AttrFilterOption[] {
  const nameByType = new Map<string, string>();
  for (const group of mainEquipmentGroups) {
    if (group.canonical.MainAttribute?.Type && !nameByType.has(group.canonical.MainAttribute.Type)) {
      nameByType.set(group.canonical.MainAttribute.Type, textOf(group.canonical.MainAttribute.Name, lang));
    }
    for (const attr of group.canonical.SubAttributes ?? []) {
      if (attr.Type && !nameByType.has(attr.Type)) {
        nameByType.set(attr.Type, textOf(attr.Name, lang));
      }
    }
  }
  const s = EQUIPMENT_STRINGS[lang];
  const tag = LOCALE_META[lang]?.htmlLang || 'zh-CN';
  return buildDisambiguatedAttrOptions(
    Array.from(nameByType.keys()),
    (type) => nameByType.get(type) ?? type,
    attributeFormat,
    s.attrFlatSuffix,
    s.attrPercentSuffix,
    tag,
  );
}
