import { stripRichText } from './richText';
import { LOCALES, UI, type Locale } from './i18n';
import { assetUrl, withBase } from './paths';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import {
  classifyItemVisibility,
  summarizeItemVisibility,
  type ItemVisibilityDecision,
  type ItemVisibilitySummary,
} from './itemVisibility';
import {
  buildEquipmentItemGroups,
  buildItemSubMeta,
  buildItemVariantBadge,
  formatItemTimeLimitDetail,
  formatItemTimeLimitShort,
  isStabilizerItem,
  resolveCanonicalItemHref,
  type EquipmentItemGroup,
  type EquipmentItemVariantInfo,
  type ItemTimeLimitInfo,
  type RawEquipmentForItemGrouping,
} from './itemGroups';

export {
  textOf,
  classifyItemVisibility,
  formatItemTimeLimitDetail,
  formatItemTimeLimitShort,
  isStabilizerItem,
  type LocalizedText,
  type ItemVisibilityDecision,
  type ItemVisibilitySummary,
  type EquipmentItemGroup,
  type EquipmentItemVariantInfo,
  type ItemTimeLimitInfo,
};

export interface ItemSource {
  id: number;
  jump_type_id: number;
  args: number[];
  names: LocalizedText;
}

export interface ItemTypeRow {
  show_type: number;
  item_type: number;
  is_precious: boolean;
  bag_id: number;
  stackable: boolean;
  not_show: boolean;
  names: LocalizedText;
}

export interface AffinityGiftInfo {
  basic_exp: number;
  extra_exp: number;
  prefer_character_ids: number[];
  limit_character_ids: number[];
}

export interface Item {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  background_descriptions: LocalizedText;
  icon: string | null;
  hud_icon: string | null;
  rarity: number;
  type: ItemTypeRow;
  auto_use?: boolean;
  use_type?: number;
  params?: number[];
  hold_limit?: number;
  use_limit?: number;
  limit_discard?: number;
  sources: ItemSource[];
  description_unverified?: boolean;
  description_audit?: Record<string, unknown>;
  time_limit?: ItemTimeLimitInfo;
  affinity_character_id?: number;
  affinity_level?: number;
  affinity_levels?: number[];
  affinity_gift?: AffinityGiftInfo;
  hotel_layer_id?: number;
  hotel_layer_names?: LocalizedText;
  show_strategy?: number;
}

export interface ItemsData {
  _meta: {
    schema_version: string;
    generated_at: string;
    source_files: string[];
  };
  stats: Record<string, number | string>;
  item_types: ItemTypeRow[];
  items: Item[];
}

export interface IndexData {
  ItemCount?: number;
  [key: string]: number | undefined;
}

export function compareItems(a: Item, b: Item): number {
  return a.id - b.id;
}

const rawItemsData = loadWikiJson<ItemsData>('items.json');
const sortedRawItems = [...rawItemsData.items].sort(compareItems);
const rawEquipmentForItems = loadWikiJson<RawEquipmentForItemGrouping>('equipment.json');

const equipGrouping = buildEquipmentItemGroups(sortedRawItems, rawEquipmentForItems);
export const equipmentItemGroups: EquipmentItemGroup[] = equipGrouping.groups;
export const equipmentItemGroupByCanonicalId: Map<number, EquipmentItemGroup> =
  equipGrouping.equipmentItemGroupByCanonicalId;
export const equipmentItemVariantById: Map<number, EquipmentItemVariantInfo> =
  equipGrouping.canonicalItemByVariantId;
export const collapsedEquipmentVariantIds: Set<number> =
  equipGrouping.collapsedEquipmentVariantIds;

const visibility = summarizeItemVisibility(sortedRawItems, {
  collapsedVariantIds: collapsedEquipmentVariantIds,
});

/** 全部可路由物品（2,149 件，已按 ID 预排序，排除“作废”与 1,332 个已并入规范页的非默认装备变体） */
export const allRoutableItems: Item[] = visibility.routableItems;
/** 默认公开展示的物品集合（1,323 件，已按 ID 预排序，供列表、首页统计、搜索与站点地图统一消费） */
export const publicItems: Item[] = visibility.publicItems;
export const itemVisibilitySummary: ItemVisibilitySummary = visibility.summary;

export const itemsData: ItemsData = {
  ...rawItemsData,
  items: publicItems,
};

/**
 * 物品 ID 索引（涵盖全部 3,480 个非“作废”原始物品，含已并入规范页的 1,332 个装备变体）：
 * 供装备模块读取各星级稀有度、委托奖励/ItemLink 渲染历史装备变体名称与图标；
 * 实际跳转链接须通过 `canonicalItemHref(id)` 自动归一化至规范物品页。
 */
export const itemById = new Map<number, Item>(
  sortedRawItems
    .filter((item) => (item.names?.zh ?? '').trim() !== '作废')
    .map((item) => [item.id, item]),
);
export const publicItemIndexById = new Map<number, number>(publicItems.map((item, idx) => [item.id, idx]));
export const indexData = loadWikiJson<IndexData>('index.json');

/** 轻量角色名称索引（直接读 characters.json 避免循环依赖） */
const rawCharsForItemMeta = loadWikiJson<{
  characters: Array<{ id: number; names: LocalizedText }>;
}>('characters.json');
const charNamesById = new Map<number, LocalizedText>(
  rawCharsForItemMeta.characters.map((c) => [c.id, c.names]),
);

export function itemCharacterName(charId: number, lang: Locale): string {
  const names = charNamesById.get(charId);
  return names ? textOf(names, lang) || `#${charId}` : `#${charId}`;
}

export function itemVisibilityOf(item: Item): ItemVisibilityDecision {
  return classifyItemVisibility(item, { collapsedVariantIds: collapsedEquipmentVariantIds });
}

/** 将任意物品 ID 转为规范物品页 URL（已折叠装备变体自动指向规范 ID + ?lv=&r= / ?r=） */
export function canonicalItemHref(id: number): string {
  return withBase(resolveCanonicalItemHref(id, equipmentItemVariantById, '/items/'));
}

export function itemName(item: Item, lang: Locale): string {
  return stripRichText(textOf(item.names, lang)) || `Item ${item.id}`;
}

export function itemTypeName(item: Item, lang: Locale): string {
  return textOf(item.type?.names, lang) || String(item.type?.item_type ?? '');
}

export function categoryKeyOf(item: Item): string {
  const name = item.type?.names?.zh?.trim();
  return name || `type-${item.type?.item_type ?? 0}`;
}

export function itemSubMeta(item: Item, lang: Locale): string | null {
  return buildItemSubMeta(
    item,
    lang,
    UI[lang],
    (cid, l) => itemCharacterName(cid, l as Locale),
    (map, l) => textOf(map as LocalizedText | undefined, l as Locale),
  );
}

export function itemVariantBadge(item: Item, lang: Locale): string | null {
  return buildItemVariantBadge(equipmentItemGroupByCanonicalId.get(item.id), UI[lang]);
}

export interface ItemCategory {
  key: string;
  names: Partial<LocalizedText>;
  count: number;
}

export function buildCategories(items: Item[]): ItemCategory[] {
  const groups = new Map<string, ItemCategory>();
  for (const item of items) {
    const key = categoryKeyOf(item);
    let group = groups.get(key);
    if (!group) {
      group = { key, names: {}, count: 0 };
      groups.set(key, group);
    }
    group.count += 1;
    const names = item.type?.names;
    if (names) {
      for (const lang of LOCALES) {
        if (!group.names[lang] && names[lang]?.trim()) {
          group.names[lang] = names[lang].trim();
        }
      }
    }
  }
  return [...groups.values()].sort((a, b) =>
    String(a.names.zh ?? a.key).localeCompare(String(b.names.zh ?? b.key), 'zh-Hans-CN'),
  );
}

export interface ItemSummary {
  id: number;
  name: string;
  typeName: string;
  typeKey: string;
  rarity: number;
  icon: string | null;
  subMeta?: string | null;
  variantBadge?: string | null;
  variantIds?: number[];
}

export function toSummary(item: Item, lang: Locale): ItemSummary {
  const group = equipmentItemGroupByCanonicalId.get(item.id);
  const subMeta = itemSubMeta(item, lang);
  const variantBadge = buildItemVariantBadge(group, UI[lang]);
  return {
    id: item.id,
    name: itemName(item, lang),
    typeName: itemTypeName(item, lang),
    typeKey: categoryKeyOf(item),
    rarity: item.rarity,
    icon: assetUrl(item.icon) ?? null,
    ...(subMeta ? { subMeta } : {}),
    ...(variantBadge ? { variantBadge } : {}),
    ...(group && group.variantIds.length > 1 ? { variantIds: group.variantIds } : {}),
  };
}

export const RARITY_MIN = 1;
export const RARITY_MAX = 5;
