/**
 * 启示（MainEquipment）去重分组与旧版 CBT 废弃条目识别的唯一事实源（Single Source of Truth）。
 * 由 src/data/equipment.ts、src/data/itemVisibility.ts、scripts/build-static-data.mjs、
 * scripts/build-search-index.mjs、scripts/check-links.mjs 与 src/pages/404.astro 共同消费
 * （兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 规律：
 * 1. 现行正式版启示（145 条 = 29 种 × 5 稀有度 1–5★）：
 *    ID 严格满足 `72{Rarity:1d}00{Key:03d}`（当前 Key 为 `001`–`030`，缺 `016`），
 *    EquipmentLevel 恒为 1；组内 12 语名称、已核实被动描述、背景故事、附魔续篇、
 *    图标、词缀 ID、附魔池、主/副属性类型、精炼模板与分解物品 ID 完全一致，仅主/副属性数值
 *    与分解数量随稀有度缩放。
 * 2. 旧版 CBT 废弃残留启示（30 条，全 5★）：
 *    ID 严格满足 `72{20|40|60|70|80}5{NN:02d}5`（`01`–`30` 全含），全部 30 条文案待核实且
 *    零现行掉落产出；其中 29 条可 1:1 映射至现行启示短键 `0{NN}`，已删除的 16 号旧《荒岛生存记》
 *    `72705165` 无现行对应模板，301 指向其 `noindex` 物品存档页 `/items/72705165/`。
 */

export interface MainEquipmentLike {
  ID: number;
  EquipmentLevel?: number;
  Name?: Record<string, string | undefined> | null;
  MainAttribute?: { Type: string } | null;
  SubAttributes?: ReadonlyArray<{ Type: string; RefineID?: number | null }>;
  EnchantPoolIDs?: readonly number[];
}

export interface ParsedActiveMainEquipmentId {
  rarity: number;
  key: string;
}

export interface ParsedLegacyCbtMainEquipmentId {
  oldLevel: number;
  key: string;
}

export interface MainEquipmentVariant<T extends MainEquipmentLike = MainEquipmentLike> {
  id: number;
  rarity: number;
  equip: T;
}

export interface MainEquipmentGroup<T extends MainEquipmentLike = MainEquipmentLike> {
  /** 规范路由短路径键（3 位数字，如 "001"–"030"，与行装 "011" 对称） */
  key: string;
  /** 默认展示变体（最高稀有度，当前为 5★） */
  defaultVariant: MainEquipmentVariant<T>;
  /** 组内代表对象（取 defaultVariant.equip） */
  canonical: T;
  /** 升序稀有度列表，如 [1, 2, 3, 4, 5] */
  rarities: number[];
  /** 全量变体（按 rarity 升序 → id 升序） */
  variants: MainEquipmentVariant<T>[];
  /** 快速索引：rarity -> MainEquipmentVariant */
  variantByRarity: Record<number, MainEquipmentVariant<T>>;
  /** 全部原始 8 位变体 ID（升序），用于检索与映射 */
  variantIds: number[];
}

export interface MainEquipmentVariantLookup<T extends MainEquipmentLike = MainEquipmentLike> {
  group: MainEquipmentGroup<T>;
  variant: MainEquipmentVariant<T>;
}

export type LegacyMainRedirectTarget =
  | { kind: 'main'; key: string }
  | { kind: 'item'; id: number };

export interface MainEquipmentGroupingResult<T extends MainEquipmentLike = MainEquipmentLike> {
  groups: MainEquipmentGroup<T>[];
  groupByKey: Map<string, MainEquipmentGroup<T>>;
  variantLookupById: Map<number, MainEquipmentVariantLookup<T>>;
  legacyItems: T[];
  legacyRedirectTargetById: Map<number, LegacyMainRedirectTarget>;
}

const ACTIVE_MAIN_EQUIP_ID_RE = /^72([1-5])00(\d{3})$/;
const LEGACY_CBT_MAIN_EQUIP_ID_RE = /^72(20|40|60|70|80)5(\d{2})5$/;

/** v1.0 已上线旧路由范围上限，防止未来新增变体撑爆 CF Pages 2,000 静态规则上限 */
const LEGACY_V1_RARITIES = new Set([1, 2, 3, 4, 5]);
export const MAX_LEGACY_MAIN_REDIRECTS = 240;

export function parseActiveMainEquipmentId(id: number): ParsedActiveMainEquipmentId | null {
  const match = String(id).match(ACTIVE_MAIN_EQUIP_ID_RE);
  if (!match) return null;
  return {
    rarity: Number(match[1]),
    key: match[2],
  };
}

export function parseLegacyCbtMainEquipmentId(id: number): ParsedLegacyCbtMainEquipmentId | null {
  const match = String(id).match(LEGACY_CBT_MAIN_EQUIP_ID_RE);
  if (!match) return null;
  return {
    oldLevel: Number(match[1]),
    key: `0${match[2]}`,
  };
}

export function isLegacyCbtMainEquipmentId(id: number): boolean {
  return LEGACY_CBT_MAIN_EQUIP_ID_RE.test(String(id));
}

export function isLegacyV1ActiveMainEquipment(id: number, rarity: number): boolean {
  const parsed = parseActiveMainEquipmentId(id);
  if (!parsed) return false;
  return parsed.rarity === rarity && LEGACY_V1_RARITIES.has(rarity);
}

export function groupMainEquipment<T extends MainEquipmentLike>(
  mains: readonly T[],
  getRarity: (id: number) => number,
): MainEquipmentGroupingResult<T> {
  const buckets = new Map<string, { sig: string; items: MainEquipmentVariant<T>[] }>();
  const legacyItems: T[] = [];

  for (const equip of mains) {
    if (isLegacyCbtMainEquipmentId(equip.ID)) {
      legacyItems.push(equip);
      continue;
    }

    const rarity = getRarity(equip.ID);
    const parsed = parseActiveMainEquipmentId(equip.ID);
    const matchesPattern = parsed !== null && parsed.rarity === rarity;
    const zhName = (equip.Name?.zh ?? '').trim();
    const sig = zhName;
    let key = matchesPattern ? parsed.key : `g-${equip.ID}`;

    const existing = buckets.get(key);
    if (existing && existing.sig !== sig) {
      // 若未来版本出现不同启示共用模板后缀，自动拆分子键避免误合并
      key = `${key}-${equip.ID}`;
    }

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { sig, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push({
      id: equip.ID,
      rarity,
      equip,
    });
  }

  const groups: MainEquipmentGroup<T>[] = [];
  for (const [key, bucket] of buckets) {
    const variants = bucket.items.sort((a, b) => a.rarity - b.rarity || a.id - b.id);
    const rarities = Array.from(new Set(variants.map((v) => v.rarity))).sort((a, b) => a - b);

    const variantByRarity: Record<number, MainEquipmentVariant<T>> = {};
    for (const v of variants) {
      if (v.rarity in variantByRarity) {
        throw new Error(
          `[mainEquipmentGroups] Duplicate rarity ${v.rarity} in group "${key}": #${variantByRarity[v.rarity].id} vs #${v.id}`,
        );
      }
      variantByRarity[v.rarity] = v;
    }

    const maxRarity = rarities[rarities.length - 1];
    const defaultVariant = variantByRarity[maxRarity];
    if (!defaultVariant) {
      throw new Error(
        `[mainEquipmentGroups] Missing default rarity ${maxRarity} in group "${key}"`,
      );
    }

    // C3 构建期不变量校验：同组主/副属性类型、精炼模板与附记池一致
    const expectedMainType = defaultVariant.equip.MainAttribute?.Type ?? '';
    const expectedSubSig = (defaultVariant.equip.SubAttributes ?? [])
      .map((a) => `${a.Type}:${a.RefineID ?? ''}`)
      .join(',');
    const expectedPools = (defaultVariant.equip.EnchantPoolIDs ?? []).join(',');
    for (const v of variants) {
      const mType = v.equip.MainAttribute?.Type ?? '';
      const sSig = (v.equip.SubAttributes ?? [])
        .map((a) => `${a.Type}:${a.RefineID ?? ''}`)
        .join(',');
      const pools = (v.equip.EnchantPoolIDs ?? []).join(',');
      if (expectedMainType && mType !== expectedMainType) {
        throw new Error(
          `[mainEquipmentGroups] Main attribute type mismatch in group "${key}" (#${v.id}): "${mType}" !== "${expectedMainType}"`,
        );
      }
      if (expectedSubSig && sSig !== expectedSubSig) {
        throw new Error(
          `[mainEquipmentGroups] Sub attribute signature mismatch in group "${key}" (#${v.id}): "${sSig}" !== "${expectedSubSig}"`,
        );
      }
      if (expectedPools && pools !== expectedPools) {
        throw new Error(
          `[mainEquipmentGroups] EnchantPoolIDs mismatch in group "${key}" (#${v.id}): "${pools}" !== "${expectedPools}"`,
        );
      }
    }
    const variantIds = variants.map((v) => v.id).sort((a, b) => a - b);

    groups.push({
      key,
      defaultVariant,
      canonical: defaultVariant.equip,
      rarities,
      variants,
      variantByRarity,
      variantIds,
    });
  }

  // 按短键升序排序（001 → 030）
  groups.sort((a, b) => a.key.localeCompare(b.key, 'en'));

  const groupByKey = new Map<string, MainEquipmentGroup<T>>();
  const variantLookupById = new Map<number, MainEquipmentVariantLookup<T>>();

  for (const group of groups) {
    groupByKey.set(group.key, group);
    for (const variant of group.variants) {
      variantLookupById.set(variant.id, { group, variant });
    }
  }

  legacyItems.sort((a, b) => a.ID - b.ID);
  const legacyRedirectTargetById = new Map<number, LegacyMainRedirectTarget>();
  for (const legacy of legacyItems) {
    const parsed = parseLegacyCbtMainEquipmentId(legacy.ID);
    if (parsed && groupByKey.has(parsed.key)) {
      legacyRedirectTargetById.set(legacy.ID, { kind: 'main', key: parsed.key });
    } else {
      legacyRedirectTargetById.set(legacy.ID, { kind: 'item', id: legacy.ID });
    }
  }

  return {
    groups,
    groupByKey,
    variantLookupById,
    legacyItems,
    legacyRedirectTargetById,
  };
}
