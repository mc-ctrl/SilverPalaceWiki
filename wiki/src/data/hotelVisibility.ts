/**
 * 希尔伯特旅馆「纪念品（Relic）」与「催化剂（Gem/Catalyst）」实装状态与公开集过滤的唯一事实源（Single Source of Truth）。
 * 由 src/data/hotel.ts、scripts/build-static-data.mjs、scripts/build-search-index.mjs、
 * astro.config.mjs（sitemap 过滤）与 scripts/check-links.mjs 共同消费（兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 纪念品状态分级（54 件总计）：
 * - active_shop           ：25 件现行旅馆商店纪念品（p/wpshop ShopType=3, Group=301，含天赋 1118 解锁 2029）→ 公开
 * - active_negative_event ：3 件现行版本事件负面纪念品（2006 / 2009 / 2010，Quality=1）→ 公开
 * - legacy_cbt            ：26 件旧版 CBT 纪念品（1001–1026，未入现行商店与事件池，存在 14 组同名碰撞）→ 归档（保留直达页 + noindex）
 *
 * 催化剂状态分级（269 枚总计）：
 * - active_pool    ：78 枚现行版本主池催化剂（39 基础 + 39 进化，全部位于 P_WPGemPool 101–302，含天赋 1122/1130/1132 解锁）→ 公开
 * - unpooled_draft ：24 枚未入主池的现行编号草稿（ModeType=3 或不在现行刷新池）→ 归档（保留直达页 + noindex）
 * - legacy_cbt     ：167 枚旧版 CBT 催化剂（ID < 10000，存在 98 组同名碰撞）→ 归档（保留直达页 + noindex）
 */

export type RelicStatus = 'active_shop' | 'active_negative_event' | 'legacy_cbt';
export type GemStatus = 'active_pool' | 'unpooled_draft' | 'legacy_cbt';
export type HotelVisibilityStatus = 'public' | 'archived';

export interface RelicLikeForVisibility {
  id: number;
  status?: string | null;
  quality?: number | null;
  in_wpshop?: boolean | null;
  shop_cost?: number | null;
  lock_info?: {
    lock_type?: number | null;
    lock_param?: number | null;
  } | null;
}

export interface RelicVisibilityDecision {
  status: HotelVisibilityStatus;
  reason: RelicStatus | 'unknown';
}

export interface RelicVisibilitySummary {
  total: number;
  public: number;
  archived: number;
  activeShop: number;
  activeNegativeEvent: number;
  legacyCbt: number;
  byStatus: Record<string, number>;
}

export const PUBLIC_RELIC_STATUSES: ReadonlySet<string> = new Set<RelicStatus>([
  'active_shop',
  'active_negative_event',
]);

export const RELIC_QUALITY_ORDER: readonly (1 | 2 | 3 | 4)[] = [4, 3, 2, 1];

export function isPublicRelic(r: RelicLikeForVisibility): boolean {
  return typeof r.status === 'string' && PUBLIC_RELIC_STATUSES.has(r.status);
}

export function isNegativeRelic(r: RelicLikeForVisibility): boolean {
  return r.status === 'active_negative_event' || r.quality === 1;
}

export function classifyRelicVisibility(r: RelicLikeForVisibility): RelicVisibilityDecision {
  const st = r.status;
  if (st === 'active_shop' || st === 'active_negative_event') {
    return { status: 'public', reason: st };
  }
  if (st === 'legacy_cbt') {
    return { status: 'archived', reason: st };
  }
  return { status: 'archived', reason: 'unknown' };
}

export function summarizeRelics<T extends RelicLikeForVisibility>(items: readonly T[]): {
  summary: RelicVisibilitySummary;
  publicRelics: T[];
  archivedRelics: T[];
  archivedRelicIds: Set<number>;
} {
  const publicRelics: T[] = [];
  const archivedRelics: T[] = [];
  const archivedRelicIds = new Set<number>();
  const byStatus: Record<string, number> = {};

  let activeShop = 0;
  let activeNegativeEvent = 0;
  let legacyCbt = 0;

  for (const item of items) {
    const decision = classifyRelicVisibility(item);
    byStatus[decision.reason] = (byStatus[decision.reason] ?? 0) + 1;
    if (decision.reason === 'active_shop') activeShop += 1;
    else if (decision.reason === 'active_negative_event') activeNegativeEvent += 1;
    else if (decision.reason === 'legacy_cbt') legacyCbt += 1;

    if (decision.status === 'public') {
      publicRelics.push(item);
    } else {
      archivedRelics.push(item);
      archivedRelicIds.add(item.id);
    }
  }

  return {
    summary: {
      total: items.length,
      public: publicRelics.length,
      archived: archivedRelics.length,
      activeShop,
      activeNegativeEvent,
      legacyCbt,
      byStatus,
    },
    publicRelics,
    archivedRelics,
    archivedRelicIds,
  };
}

export interface GemLikeForVisibility {
  id: number;
  status?: string | null;
  mode_type?: number | null;
  gem_type?: number | null;
  in_wpshop?: boolean | null;
  shop_cost?: number | null;
  theme_ids?: number[] | null;
  lock_info?: {
    lock_type?: number | null;
    lock_param?: number | null;
  } | null;
}

export interface GemVisibilityDecision {
  status: HotelVisibilityStatus;
  reason: GemStatus | 'unknown';
}

export interface GemVisibilitySummary {
  total: number;
  public: number;
  archived: number;
  activePool: number;
  activeBase: number;
  activeEvolution: number;
  unpooledDraft: number;
  legacyCbt: number;
  byStatus: Record<string, number>;
}

export const PUBLIC_GEM_STATUSES: ReadonlySet<string> = new Set<GemStatus>(['active_pool']);

export function isPublicGem(g: GemLikeForVisibility): boolean {
  return typeof g.status === 'string' && PUBLIC_GEM_STATUSES.has(g.status);
}

export function classifyGemVisibility(g: GemLikeForVisibility): GemVisibilityDecision {
  const st = g.status;
  if (st === 'active_pool') {
    return { status: 'public', reason: st };
  }
  if (st === 'unpooled_draft' || st === 'legacy_cbt') {
    return { status: 'archived', reason: st };
  }
  return { status: 'archived', reason: 'unknown' };
}

export function summarizeGems<T extends GemLikeForVisibility>(items: readonly T[]): {
  summary: GemVisibilitySummary;
  publicGems: T[];
  archivedGems: T[];
  archivedGemIds: Set<number>;
} {
  const publicGems: T[] = [];
  const archivedGems: T[] = [];
  const archivedGemIds = new Set<number>();
  const byStatus: Record<string, number> = {};

  let activePool = 0;
  let activeBase = 0;
  let activeEvolution = 0;
  let unpooledDraft = 0;
  let legacyCbt = 0;

  for (const item of items) {
    const decision = classifyGemVisibility(item);
    byStatus[decision.reason] = (byStatus[decision.reason] ?? 0) + 1;
    if (decision.reason === 'active_pool') {
      activePool += 1;
      if (item.mode_type === 1) activeBase += 1;
      else if (item.mode_type === 2) activeEvolution += 1;
    } else if (decision.reason === 'unpooled_draft') {
      unpooledDraft += 1;
    } else if (decision.reason === 'legacy_cbt') {
      legacyCbt += 1;
    }

    if (decision.status === 'public') {
      publicGems.push(item);
    } else {
      archivedGems.push(item);
      archivedGemIds.add(item.id);
    }
  }

  return {
    summary: {
      total: items.length,
      public: publicGems.length,
      archived: archivedGems.length,
      activePool,
      activeBase,
      activeEvolution,
      unpooledDraft,
      legacyCbt,
      byStatus,
    },
    publicGems,
    archivedGems,
    archivedGemIds,
  };
}
