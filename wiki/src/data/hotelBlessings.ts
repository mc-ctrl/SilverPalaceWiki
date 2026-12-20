/**
 * 希尔伯特旅馆「礼宾卡」（WantedPosterBless）实装状态与公开集过滤的唯一事实源（Single Source of Truth）。
 * 由 src/data/hotel.ts、scripts/build-static-data.mjs、scripts/build-search-index.mjs、
 * astro.config.mjs（sitemap 过滤）与 scripts/check-links.mjs 共同消费（兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 状态分级（Release 1.0 客户端表与 Lua 脚本交叉验证）：
 * - active_shop          ：96 张现行礼宾商店常规卡（p/wpshop ShopType=1, Group=201，全 12 语齐全）→ 公开
 * - char_exclusive       ：30 张角色专属礼宾卡（15 名角色 × 2，TeamLimitType=2，全 12 语齐全）→ 公开
 * - unpooled_legacy_shop ：16 张仅存于未调用旧表 p/wpblessshop 的遗留卡（含 5 张缺多语、无效词缀等）→ 降级归档（保留直达页 + noindex）
 * - legacy_cbt_tiered    ：39 张旧版 CBT Ⅰ/Ⅱ/Ⅲ 纯数值三档卡（1001–1039，BriefDesc="占位配置"）→ 降级归档（保留直达页 + noindex）
 */

export type BlessingStatus =
  | 'active_shop'
  | 'char_exclusive'
  | 'unpooled_legacy_shop'
  | 'legacy_cbt_tiered';

export type BlessingArchetypeKey =
  | 'high_freq'
  | 'low_freq'
  | 'break'
  | 'dot'
  | 'crit_direct'
  | 'resonance_abn'
  | 'attack'
  | 'hp_heal'
  | 'def_shield'
  | 'general_mech'
  | 'skill_enhance'
  | 'char_exclusive'
  | 'legacy_stat';

export type BlessingRoleKey =
  | 'attack'
  | 'defense'
  | 'debuff'
  | 'buff'
  | 'recovery'
  | 'general';

export type BlessingVisibilityStatus = 'public' | 'archived';

export interface BlessingLikeForVisibility {
  id: number;
  status?: string | null;
  bless_type?: number | null;
  quality_short?: string | null;
  archetype_key?: string | null;
  role_key?: string | null;
  lock_info?: {
    lock_type?: number | null;
    lock_param?: number | null;
  } | null;
}

export interface BlessingVisibilityDecision {
  status: BlessingVisibilityStatus;
  reason: BlessingStatus | 'unknown';
}

export interface BlessingVisibilitySummary {
  total: number;
  public: number;
  archived: number;
  activeShop: number;
  charExclusive: number;
  unpooledLegacyShop: number;
  legacyCbtTiered: number;
  talentUnlocked: number;
  byStatus: Record<string, number>;
}

export const PUBLIC_BLESSING_STATUSES: ReadonlySet<string> = new Set<BlessingStatus>([
  'active_shop',
  'char_exclusive',
]);

/** 筛选器品质展示顺序（蓝 2 / 紫 3 / 金 4） */
export const BLESSING_QUALITY_ORDER: readonly (2 | 3 | 4)[] = [2, 3, 4];

/** 公开礼宾卡流派体系下拉顺序（12 体系） */
export const BLESSING_ARCHETYPE_ORDER: readonly BlessingArchetypeKey[] = [
  'high_freq',
  'low_freq',
  'break',
  'dot',
  'crit_direct',
  'resonance_abn',
  'attack',
  'hp_heal',
  'def_shield',
  'general_mech',
  'skill_enhance',
  'char_exclusive',
];

/** 公开礼宾卡角标定位下拉顺序（5 定位） */
export const BLESSING_ROLE_ORDER: readonly BlessingRoleKey[] = [
  'attack',
  'defense',
  'debuff',
  'buff',
  'recovery',
];

/** 公开卡池类型筛选顺序 */
export const BLESSING_POOL_ORDER = [
  'active_shop',
  'char_exclusive',
  'talent_unlock',
] as const;

export type BlessingPoolFilter = (typeof BLESSING_POOL_ORDER)[number];

export function blessingQualityTier(
  b: Pick<BlessingLikeForVisibility, 'bless_type' | 'quality_short'>,
): 2 | 3 | 4 {
  if (b.bless_type === 4 || b.quality_short === '金') return 4;
  if (b.bless_type === 3 || b.quality_short === '紫') return 3;
  return 2;
}

export function isTalentUnlockedBlessing(b: BlessingLikeForVisibility): boolean {
  return b.lock_info?.lock_type === 2 && typeof b.lock_info?.lock_param === 'number' && b.lock_info.lock_param > 0;
}

export function isPublicBlessing(b: BlessingLikeForVisibility): boolean {
  return typeof b.status === 'string' && PUBLIC_BLESSING_STATUSES.has(b.status);
}

export function classifyBlessingVisibility(b: BlessingLikeForVisibility): BlessingVisibilityDecision {
  const st = b.status;
  if (st === 'active_shop' || st === 'char_exclusive') {
    return { status: 'public', reason: st };
  }
  if (st === 'unpooled_legacy_shop' || st === 'legacy_cbt_tiered') {
    return { status: 'archived', reason: st };
  }
  return { status: 'archived', reason: 'unknown' };
}

export function summarizeBlessings<T extends BlessingLikeForVisibility>(items: readonly T[]): {
  summary: BlessingVisibilitySummary;
  publicBlessings: T[];
  archivedBlessings: T[];
  archivedBlessingIds: Set<number>;
} {
  const publicBlessings: T[] = [];
  const archivedBlessings: T[] = [];
  const archivedBlessingIds = new Set<number>();
  const byStatus: Record<string, number> = {};

  let activeShop = 0;
  let charExclusive = 0;
  let unpooledLegacyShop = 0;
  let legacyCbtTiered = 0;
  let talentUnlocked = 0;

  for (const item of items) {
    const decision = classifyBlessingVisibility(item);
    byStatus[decision.reason] = (byStatus[decision.reason] ?? 0) + 1;
    if (decision.reason === 'active_shop') activeShop += 1;
    else if (decision.reason === 'char_exclusive') charExclusive += 1;
    else if (decision.reason === 'unpooled_legacy_shop') unpooledLegacyShop += 1;
    else if (decision.reason === 'legacy_cbt_tiered') legacyCbtTiered += 1;

    if (decision.status === 'public') {
      publicBlessings.push(item);
      if (isTalentUnlockedBlessing(item)) talentUnlocked += 1;
    } else {
      archivedBlessings.push(item);
      archivedBlessingIds.add(item.id);
    }
  }

  return {
    summary: {
      total: items.length,
      public: publicBlessings.length,
      archived: archivedBlessings.length,
      activeShop,
      charExclusive,
      unpooledLegacyShop,
      legacyCbtTiered,
      talentUnlocked,
      byStatus,
    },
    publicBlessings,
    archivedBlessings,
    archivedBlessingIds,
  };
}

/** 格式化万分比最终伤害加成（例如 500 -> "5%", 750 -> "7.5%", 1125 -> "11.25%", 2250 -> "22.5%"） */
export function formatFinalDamagePct(bp: number): string {
  const pct = bp / 100;
  if (Number.isInteger(pct)) return `${pct}%`;
  return `${Number(pct.toFixed(2))}%`;
}
