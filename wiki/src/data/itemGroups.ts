/**
 * 物品模块中装备镜像条目（行装 1,280 → 64 + 现行启示 145 → 29，合计 1,425 → 93）
 * 聚合与规范路由解析的唯一事实源（Single Source of Truth）。
 *
 * 由 src/data/items.ts、src/data/paths.ts、scripts/build-static-data.mjs、
 * scripts/build-search-index.mjs、astro.config.mjs 与 scripts/check-links.mjs 共同消费
 * （兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 规则：
 * - 每组行装以最高等级 + 最高稀有度变体 ID（当前为 71705{key}）作为规范物品路由；
 * - 每组现行启示以最高稀有度变体 ID（当前为 72500{key}）作为规范物品路由；
 * - 其余 1,332 个非默认变体 ID 标为 `merged_variant`（不生成独立 HTML），
 *   站内所有引用通过 `resolveCanonicalItemHref` 直指规范物品页（附 `?lv=&r=` 或 `?r=`），
 *   站外旧链接由 `404.astro` 客户端正则无缝重定向至规范物品页，零新增 Cloudflare Pages `_redirects` 配额。
 */

import { groupSubEquipment, type SubEquipmentLike } from './subEquipmentGroups.ts';
import { groupMainEquipment, type MainEquipmentLike } from './mainEquipmentGroups.ts';

export type EquipmentItemKind = 'sub' | 'main';

export interface ItemRarityLike {
  id: number;
  rarity: number;
}

export interface RawEquipmentForItemGrouping {
  SubEquipment: readonly SubEquipmentLike[];
  MainEquipment: readonly MainEquipmentLike[];
}

export interface EquipmentItemVariantEntry {
  id: number;
  level: number | null;
  rarity: number;
}

export interface EquipmentItemGroup {
  kind: EquipmentItemKind;
  /** 装备短键（行装如 "011"，启示如 "001"） */
  groupKey: string;
  /** 规范物品页 ID（取组内默认最高档变体 ID，如 71705011 / 72500001） */
  canonicalId: number;
  /** 默认等级（行装如 70，启示为 null） */
  defaultLevel: number | null;
  /** 默认稀有度（当前为 5） */
  defaultRarity: number;
  /** 可选等级升序列表（行装如 [20, 40, 60, 70]，启示为空数组） */
  levels: number[];
  /** 可选稀有度升序列表（如 [1, 2, 3, 4, 5]） */
  rarities: number[];
  /** 全量变体（按 level 升序 → rarity 升序 → id 升序） */
  variants: EquipmentItemVariantEntry[];
  /** 全部原始 8 位变体 ID（升序），供列表搜索任意历史 ID 命中 */
  variantIds: number[];
  /** 行装所属套装 ID（启示为 null） */
  suitId: number | null;
  /** 行装槽位（启示为 null） */
  slot: number | null;
}

export interface EquipmentItemVariantInfo {
  kind: EquipmentItemKind;
  canonicalId: number;
  groupKey: string;
  variantId: number;
  level: number | null;
  rarity: number;
  defaultLevel: number | null;
  defaultRarity: number;
  isDefault: boolean;
}

export interface EquipmentItemGroupingResult {
  groups: EquipmentItemGroup[];
  equipmentItemGroupByCanonicalId: Map<number, EquipmentItemGroup>;
  canonicalItemByVariantId: Map<number, EquipmentItemVariantInfo>;
  /** 精确的非默认变体 ID 集合（当前 1,216 行装 + 116 启示 = 1,332），供 itemVisibility 标为 merged_variant */
  collapsedEquipmentVariantIds: Set<number>;
}

export function buildEquipmentItemGroups(
  rawItems: readonly ItemRarityLike[],
  rawEquipment: RawEquipmentForItemGrouping,
): EquipmentItemGroupingResult {
  const rawItemIds = new Set<number>();
  const rarityById = new Map<number, number>();
  for (const item of rawItems) {
    rawItemIds.add(item.id);
    rarityById.set(item.id, item.rarity ?? 1);
  }
  const getRarity = (id: number): number => rarityById.get(id) ?? 1;

  const subGrouped = groupSubEquipment(rawEquipment.SubEquipment, getRarity);
  const mainGrouped = groupMainEquipment(rawEquipment.MainEquipment, getRarity);

  const groups: EquipmentItemGroup[] = [];
  const equipmentItemGroupByCanonicalId = new Map<number, EquipmentItemGroup>();
  const canonicalItemByVariantId = new Map<number, EquipmentItemVariantInfo>();
  const collapsedEquipmentVariantIds = new Set<number>();

  for (const g of subGrouped.groups) {
    // 仅处理同时存在于 items.json 的变体，确保规范 ID 与变体 ID 均来自真实物品表
    const presentVariants = g.variants
      .filter((v) => rawItemIds.has(v.id))
      .map((v) => ({ id: v.id, level: v.level, rarity: v.rarity }));
    if (presentVariants.length === 0) continue;

    const defaultEntry =
      presentVariants.find((v) => v.id === g.defaultVariant.id) ??
      presentVariants[presentVariants.length - 1];
    const canonicalId = defaultEntry.id;

    const entry: EquipmentItemGroup = {
      kind: 'sub',
      groupKey: g.key,
      canonicalId,
      defaultLevel: defaultEntry.level,
      defaultRarity: defaultEntry.rarity,
      levels: Array.from(new Set(presentVariants.map((v) => v.level!))).sort((a, b) => a - b),
      rarities: Array.from(new Set(presentVariants.map((v) => v.rarity))).sort((a, b) => a - b),
      variants: presentVariants,
      variantIds: presentVariants.map((v) => v.id).sort((a, b) => a - b),
      suitId: g.canonical.SuitID,
      slot: g.canonical.Slot,
    };
    groups.push(entry);
    equipmentItemGroupByCanonicalId.set(canonicalId, entry);

    for (const v of presentVariants) {
      const isDefault = v.id === canonicalId;
      canonicalItemByVariantId.set(v.id, {
        kind: 'sub',
        canonicalId,
        groupKey: g.key,
        variantId: v.id,
        level: v.level,
        rarity: v.rarity,
        defaultLevel: defaultEntry.level,
        defaultRarity: defaultEntry.rarity,
        isDefault,
      });
      if (!isDefault) {
        collapsedEquipmentVariantIds.add(v.id);
      }
    }
  }

  for (const g of mainGrouped.groups) {
    const presentVariants = g.variants
      .filter((v) => rawItemIds.has(v.id))
      .map((v) => ({ id: v.id, level: null, rarity: v.rarity }));
    if (presentVariants.length === 0) continue;

    const defaultEntry =
      presentVariants.find((v) => v.id === g.defaultVariant.id) ??
      presentVariants[presentVariants.length - 1];
    const canonicalId = defaultEntry.id;

    const entry: EquipmentItemGroup = {
      kind: 'main',
      groupKey: g.key,
      canonicalId,
      defaultLevel: null,
      defaultRarity: defaultEntry.rarity,
      levels: [],
      rarities: Array.from(new Set(presentVariants.map((v) => v.rarity))).sort((a, b) => a - b),
      variants: presentVariants,
      variantIds: presentVariants.map((v) => v.id).sort((a, b) => a - b),
      suitId: null,
      slot: null,
    };
    groups.push(entry);
    equipmentItemGroupByCanonicalId.set(canonicalId, entry);

    for (const v of presentVariants) {
      const isDefault = v.id === canonicalId;
      canonicalItemByVariantId.set(v.id, {
        kind: 'main',
        canonicalId,
        groupKey: g.key,
        variantId: v.id,
        level: null,
        rarity: v.rarity,
        defaultLevel: null,
        defaultRarity: defaultEntry.rarity,
        isDefault,
      });
      if (!isDefault) {
        collapsedEquipmentVariantIds.add(v.id);
      }
    }
  }

  return {
    groups,
    equipmentItemGroupByCanonicalId,
    canonicalItemByVariantId,
    collapsedEquipmentVariantIds,
  };
}

/**
 * 将任意物品 ID 解析为规范物品页路径：
 * - 若属于已聚合的 93 组装备镜像，自动收敛至规范 ID 并按需携带 `?lv=&r=` 或 `?r=`（默认最高档不带 query）；
 * - 其余物品原样返回 `${basePrefix}/${id}/`。
 */
export function resolveCanonicalItemHref(
  id: number,
  canonicalByVariantId: ReadonlyMap<number, EquipmentItemVariantInfo>,
  itemsBasePath = '/items/',
): string {
  const base = itemsBasePath.endsWith('/') ? itemsBasePath : `${itemsBasePath}/`;
  const info = canonicalByVariantId.get(id);
  if (!info) return `${base}${id}/`;

  const path = `${base}${info.canonicalId}/`;
  if (info.isDefault) return path;

  if (info.kind === 'sub') {
    const params = new URLSearchParams();
    if (info.level != null) params.set('lv', String(info.level));
    params.set('r', String(info.rarity));
    return `${path}?${params.toString()}`;
  }
  return `${path}?r=${info.rarity}`;
}

export interface ItemTimeLimitInfo {
  type: number;
  absolute_expire_time?: string;
  clear_cycle?: number;
  expire_cd_second?: number;
  exchange_item?: number[];
}

export interface ItemDisambiguationLike {
  id: number;
  rarity?: number | null;
  params?: number[] | null;
  type?: { show_type?: number | null } | null;
  time_limit?: ItemTimeLimitInfo | null;
  affinity_character_id?: number | null;
  affinity_level?: number | null;
  affinity_levels?: number[] | null;
  hotel_layer_id?: number | null;
  hotel_layer_names?: Record<string, string | undefined> | null;
}

export interface ItemDisambiguationUiStrings {
  itemVariantSpecCount: string;
  itemVariantRarityCount: string;
  itemTimeLimitPermanent: string;
  itemTimeLimitExpireAt: string;
  itemTimeLimitDaily: string;
  itemTimeLimitWeekly: string;
  itemTimeLimitMonthly: string;
  itemTimeLimitCountdownHours: string;
  itemTimeLimitCountdownDays: string;
  itemTimeLimitActivity: string;
  itemSubMetaPermanent: string;
  itemSubMetaTimed: string;
  itemSubMetaDaily: string;
  itemSubMetaWeekly: string;
  itemSubMetaMonthly: string;
  itemSubMetaCountdownH: string;
  itemSubMetaCountdownD: string;
  itemSubMetaStamina: string;
  itemSubMetaCurrencyTier: string;
}

const STABILIZER_IDS = new Set([
  21308001, 21308002, 21308003, 21308004, 21308005, 21308006, 21308007,
]);

const THOUGHT_CONDENSE_IDS = new Set([770005, 770006, 770007, 770008, 770009]);

export function isStabilizerItem(id: number): boolean {
  return STABILIZER_IDS.has(id);
}

/** 详情页展示的完整时效规则描述 */
export function formatItemTimeLimitDetail(
  tl: ItemTimeLimitInfo | null | undefined,
  ui: ItemDisambiguationUiStrings,
): string {
  if (!tl) return ui.itemTimeLimitPermanent;
  if (tl.type === 1 && tl.absolute_expire_time) {
    return ui.itemTimeLimitExpireAt.replace('{time}', tl.absolute_expire_time);
  }
  if (tl.type === 2 && tl.expire_cd_second) {
    if (tl.expire_cd_second >= 86400 && tl.expire_cd_second % 86400 === 0) {
      return ui.itemTimeLimitCountdownDays.replace('{d}', String(tl.expire_cd_second / 86400));
    }
    const hours = Math.max(1, Math.round(tl.expire_cd_second / 3600));
    return ui.itemTimeLimitCountdownHours.replace('{h}', String(hours));
  }
  if (tl.type === 3) {
    if (tl.clear_cycle === 1) return ui.itemTimeLimitDaily;
    if (tl.clear_cycle === 2) return ui.itemTimeLimitWeekly;
    if (tl.clear_cycle === 3) return ui.itemTimeLimitMonthly;
  }
  return ui.itemTimeLimitActivity;
}

/** 列表卡片 / 搜索副标题用的紧凑时效标签 */
export function formatItemTimeLimitShort(
  tl: ItemTimeLimitInfo | null | undefined,
  ui: ItemDisambiguationUiStrings,
): string {
  if (!tl) return ui.itemSubMetaPermanent;
  if (tl.type === 1 && tl.absolute_expire_time) {
    const dateOnly = tl.absolute_expire_time.split(' ')[0] || tl.absolute_expire_time;
    return `${ui.itemSubMetaTimed} · ${dateOnly}`;
  }
  if (tl.type === 2 && tl.expire_cd_second) {
    if (tl.expire_cd_second >= 86400 && tl.expire_cd_second % 86400 === 0) {
      return ui.itemSubMetaCountdownD.replace('{d}', String(tl.expire_cd_second / 86400));
    }
    const hours = Math.max(1, Math.round(tl.expire_cd_second / 3600));
    return ui.itemSubMetaCountdownH.replace('{h}', String(hours));
  }
  if (tl.type === 3) {
    if (tl.clear_cycle === 1) return ui.itemSubMetaDaily;
    if (tl.clear_cycle === 2) return ui.itemSubMetaWeekly;
    if (tl.clear_cycle === 3) return ui.itemSubMetaMonthly;
  }
  return ui.itemSubMetaTimed;
}

/**
 * 为公开物品生成 12 语差异化副标题（用于列表卡片与全站搜索消歧）：
 * - 93 条装备聚合物品：不占用 subMeta，改由 variantBadge 展示（如 "20 规格" / "5 星级"）
 * - 32 条默契回报（ShowType=29）：关联角色名（如 "阿芙"）
 * - 7 条稳定剂（21308001–07）："+60精力 · 永久" / "+30精力 · 每日清空" 等
 * - 3 条入住招待券（31000002/07/08）：旅馆层级名（如 "辉煌岁月层级"）
 * - 5 条思维凝华（770005–09）：货币档位编号（如 "货币 #8"）
 * - 其他限时道具（如 21100012 流光之钥）：紧凑时效标签
 */
export function buildItemSubMeta(
  item: ItemDisambiguationLike,
  lang: string,
  ui: ItemDisambiguationUiStrings,
  getCharName: (charId: number, lang: string) => string,
  pickText: (map: Record<string, string | undefined> | null | undefined, lang: string) => string,
): string | null {
  if (item.type?.show_type === 29 && typeof item.affinity_character_id === 'number') {
    const cname = getCharName(item.affinity_character_id, lang);
    if (cname) return cname;
  }

  if (item.hotel_layer_names) {
    const layer = pickText(item.hotel_layer_names, lang);
    if (layer) return layer;
  }

  if (STABILIZER_IDS.has(item.id)) {
    const stamina = Array.isArray(item.params) && typeof item.params[0] === 'number' ? item.params[0] : null;
    const parts: string[] = [];
    if (stamina != null) parts.push(ui.itemSubMetaStamina.replace('{n}', String(stamina)));
    parts.push(formatItemTimeLimitShort(item.time_limit, ui));
    return parts.join(' · ');
  }

  if (THOUGHT_CONDENSE_IDS.has(item.id) && Array.isArray(item.params) && typeof item.params[0] === 'number') {
    return ui.itemSubMetaCurrencyTier.replace('{id}', String(item.params[0]));
  }

  if (item.time_limit) {
    return formatItemTimeLimitShort(item.time_limit, ui);
  }

  return null;
}

/** 为 93 条装备聚合物品生成规格/星级紧凑徽章文本 */
export function buildItemVariantBadge(
  group: EquipmentItemGroup | undefined,
  ui: ItemDisambiguationUiStrings,
): string | null {
  if (!group || group.variants.length <= 1) return null;
  return group.kind === 'sub'
    ? ui.itemVariantSpecCount.replace('{n}', String(group.variants.length))
    : ui.itemVariantRarityCount.replace('{n}', String(group.variants.length));
}
