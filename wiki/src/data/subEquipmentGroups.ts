/**
 * 行装（SubEquipment）去重分组的唯一事实源（Single Source of Truth）。
 * 由 src/data/equipment.ts、scripts/build-static-data.mjs、scripts/build-search-index.mjs
 * 与 scripts/check-links.mjs 共同消费（兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 规律：原始 SubEquipment 表中每件独立行装按 (EquipmentLevel, Rarity) 展开为多条变体
 * （当前 1.0 固定 4 等级 20/40/60/70 × 5 稀有度 1–5★ = 20 变体），ID 严格满足
 * `71{EquipmentLevel:02d}{Rarity:1d}{Suffix:03d}`，且 12 语名称、描述、背景故事、图标、
 * 槽位、套装与主/副属性类型完全一致。
 */

export interface SubEquipmentLike {
  ID: number;
  Slot: number;
  EquipmentLevel: number;
  SuitID: number;
  Name?: Record<string, string | undefined> | null;
  MainAttributes?: ReadonlyArray<{ Type: string; BaseValue?: number }>;
  SubAttributes?: ReadonlyArray<{ Type: string; BaseValue?: number; RefineID?: number | null }>;
  DecomposeItems?: readonly string[];
}

export interface ParsedSubEquipmentId {
  level: number;
  rarity: number;
  suffix: string;
}

export interface SubEquipmentVariant<T extends SubEquipmentLike = SubEquipmentLike> {
  id: number;
  level: number;
  rarity: number;
  equip: T;
}

export interface SubEquipmentGroup<T extends SubEquipmentLike = SubEquipmentLike> {
  /** 规范路由短路径键（例如 "011"） */
  key: string;
  /** 默认展示变体（优先最高等级 + 最高稀有度，当前为 Lv.70 · 5★） */
  defaultVariant: SubEquipmentVariant<T>;
  /** 组内代表对象（取 defaultVariant.equip） */
  canonical: T;
  /** 升序装备等级列表，如 [20, 40, 60, 70] */
  levels: number[];
  /** 升序稀有度列表，如 [1, 2, 3, 4, 5] */
  rarities: number[];
  /** 全量变体（按 level 升序 → rarity 升序 → id 升序） */
  variants: SubEquipmentVariant<T>[];
  /** 快速索引：`${level}-${rarity}` -> SubEquipmentVariant */
  variantByKey: Record<string, SubEquipmentVariant<T>>;
  /** 全部原始 8 位变体 ID（升序），用于检索与映射 */
  variantIds: number[];
}

export interface SubEquipmentVariantLookup<T extends SubEquipmentLike = SubEquipmentLike> {
  group: SubEquipmentGroup<T>;
  variant: SubEquipmentVariant<T>;
}

export interface SubEquipmentGroupingResult<T extends SubEquipmentLike = SubEquipmentLike> {
  groups: SubEquipmentGroup<T>[];
  groupByKey: Map<string, SubEquipmentGroup<T>>;
  variantLookupById: Map<number, SubEquipmentVariantLookup<T>>;
}

const SUB_EQUIP_ID_RE = /^71(\d{2})(\d)(\d{3})$/;

/** v1.0 已上线旧路由的等级/稀有度范围（用于限制 _redirects 仅固化历史旧链接，防止未来撑爆 CF Pages 2,000 上限） */
const LEGACY_V1_LEVELS = new Set([20, 40, 60, 70]);
const LEGACY_V1_RARITIES = new Set([1, 2, 3, 4, 5]);
export const MAX_LEGACY_SUB_REDIRECTS = 1600;

export function parseSubEquipmentId(id: number): ParsedSubEquipmentId | null {
  const match = String(id).match(SUB_EQUIP_ID_RE);
  if (!match) return null;
  return {
    level: Number(match[1]),
    rarity: Number(match[2]),
    suffix: match[3],
  };
}

export function isLegacyV1SubEquipment(id: number, level: number, rarity: number): boolean {
  const parsed = parseSubEquipmentId(id);
  if (!parsed) return false;
  return (
    parsed.level === level &&
    parsed.rarity === rarity &&
    LEGACY_V1_LEVELS.has(level) &&
    LEGACY_V1_RARITIES.has(rarity)
  );
}

export function variantTierKey(level: number, rarity: number): string {
  return `${level}-${rarity}`;
}

export function groupSubEquipment<T extends SubEquipmentLike>(
  subs: readonly T[],
  getRarity: (id: number) => number,
): SubEquipmentGroupingResult<T> {
  const buckets = new Map<string, { sig: string; items: SubEquipmentVariant<T>[] }>();

  for (const equip of subs) {
    const rarity = getRarity(equip.ID);
    const parsed = parseSubEquipmentId(equip.ID);
    const matchesPattern =
      parsed !== null && parsed.level === equip.EquipmentLevel && parsed.rarity === rarity;

    const zhName = (equip.Name?.zh ?? '').trim();
    const sig = `${equip.Slot}|${equip.SuitID}|${zhName}`;
    let key = matchesPattern ? parsed.suffix : `g-${equip.SuitID}-${equip.Slot}-${equip.ID}`;

    const existing = buckets.get(key);
    if (existing && existing.sig !== sig) {
      // 若未来版本出现不同装备共用后缀，自动拆分子键避免误合并
      key = `${key}-s${equip.SuitID}-p${equip.Slot}`;
    }

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { sig, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push({
      id: equip.ID,
      level: equip.EquipmentLevel,
      rarity,
      equip,
    });
  }

  const groups: SubEquipmentGroup<T>[] = [];
  for (const [key, bucket] of buckets) {
    const variants = bucket.items.sort(
      (a, b) => a.level - b.level || a.rarity - b.rarity || a.id - b.id,
    );
    const levels = Array.from(new Set(variants.map((v) => v.level))).sort((a, b) => a - b);
    const rarities = Array.from(new Set(variants.map((v) => v.rarity))).sort((a, b) => a - b);

    const variantByKey: Record<string, SubEquipmentVariant<T>> = {};
    for (const v of variants) {
      const tk = variantTierKey(v.level, v.rarity);
      if (tk in variantByKey) {
        throw new Error(
          `[subEquipmentGroups] Duplicate variant tier "${tk}" in group "${key}": #${variantByKey[tk].id} vs #${v.id}`,
        );
      }
      variantByKey[tk] = v;
    }

    // 默认变体：最高等级 + 最高稀有度（若恰好缺该格，取排序最后一项）
    const maxLevel = levels[levels.length - 1];
    const maxRarity = rarities[rarities.length - 1];
    const defaultVariant = variantByKey[variantTierKey(maxLevel, maxRarity)];
    if (!defaultVariant) {
      throw new Error(
        `[subEquipmentGroups] Missing default tier (${maxLevel}-${maxRarity}) in group "${key}"`,
      );
    }

    // C3 构建期不变量校验：同组属性类型一致；同星级跨等级副属性初值/精炼模板/分解物一致
    const expectedMainTypes = (defaultVariant.equip.MainAttributes ?? []).map((a) => a.Type).join(',');
    const expectedSubTypes = (defaultVariant.equip.SubAttributes ?? []).map((a) => a.Type).join(',');
    const rareSubSig = new Map<number, string>();
    for (const v of variants) {
      const mTypes = (v.equip.MainAttributes ?? []).map((a) => a.Type).join(',');
      const sTypes = (v.equip.SubAttributes ?? []).map((a) => a.Type).join(',');
      if (expectedMainTypes && mTypes !== expectedMainTypes) {
        throw new Error(
          `[subEquipmentGroups] Main attribute type mismatch in group "${key}" (#${v.id}): "${mTypes}" !== "${expectedMainTypes}"`,
        );
      }
      if (expectedSubTypes && sTypes !== expectedSubTypes) {
        throw new Error(
          `[subEquipmentGroups] Sub attribute type mismatch in group "${key}" (#${v.id}): "${sTypes}" !== "${expectedSubTypes}"`,
        );
      }
      if (v.equip.SubAttributes || v.equip.DecomposeItems) {
        const subSig = JSON.stringify({
          sub: (v.equip.SubAttributes ?? []).map((a) => [a.Type, a.BaseValue ?? null, a.RefineID ?? null]),
          dec: v.equip.DecomposeItems ?? [],
        });
        const prevSig = rareSubSig.get(v.rarity);
        if (prevSig !== undefined && prevSig !== subSig) {
          throw new Error(
            `[subEquipmentGroups] Same-rarity sub-attr/decompose mismatch across levels in group "${key}" (rarity=${v.rarity}, #${v.id})`,
          );
        }
        rareSubSig.set(v.rarity, subSig);
      }
    }

    const variantIds = variants.map((v) => v.id).sort((a, b) => a - b);

    groups.push({
      key,
      defaultVariant,
      canonical: defaultVariant.equip,
      levels,
      rarities,
      variants,
      variantByKey,
      variantIds,
    });
  }

  // 默认按 套装 ID -> 槽位 -> 模板号 排序，使同套 4 件行装连续排列
  groups.sort(
    (a, b) =>
      a.canonical.SuitID - b.canonical.SuitID ||
      a.canonical.Slot - b.canonical.Slot ||
      a.key.localeCompare(b.key, 'en'),
  );

  const groupByKey = new Map<string, SubEquipmentGroup<T>>();
  const variantLookupById = new Map<number, SubEquipmentVariantLookup<T>>();

  for (const group of groups) {
    groupByKey.set(group.key, group);
    for (const variant of group.variants) {
      variantLookupById.set(variant.id, { group, variant });
    }
  }

  return { groups, groupByKey, variantLookupById };
}
