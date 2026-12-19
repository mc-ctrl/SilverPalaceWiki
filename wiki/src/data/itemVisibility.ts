/**
 * 物品公开状态与排除口径的唯一事实来源（Single Source of Truth）。
 * 由 src/data/items.ts、scripts/build-static-data.mjs、scripts/build-search-index.mjs、
 * astro.config.mjs（sitemap 过滤）与 scripts/check-links.mjs 共同消费。
 *
 * 状态分级：
 * - public       ：默认展示，纳入物品列表、分页、首页统计、全局搜索与站点地图
 * - id_only      ：所有 12 语名称均为空；保留直达 /items/<id>/ 路由（附 noindex 与说明），不进入列表/搜索/站点地图
 * - needs_review ：中文名含“测试”，或为旧版 CBT 废弃启示（72{20/40/60/70/80}5{NN}5）或旧版 CBT 废弃催化剂（21501001–21501017）；保留直达 /items/<id>/ 路由供人工核查（附 noindex 与说明），不进入公开列表/搜索/站点地图
 * - excluded     ：中文名为“作废”；完全排除，不生成路由
 */

import { isLegacyCbtMainEquipmentId } from './mainEquipmentGroups.ts';
import { isLegacyCbtCatalystId } from './reactorCatalog.ts';

export type ItemVisibilityStatus = 'public' | 'id_only' | 'needs_review' | 'excluded';

export interface ItemVisibilityDecision {
  status: ItemVisibilityStatus;
  reason: string | null;
}

export interface ItemLikeForVisibility {
  id: number;
  names?: Record<string, string | undefined> | null;
}

export function classifyItemVisibility(item: ItemLikeForVisibility): ItemVisibilityDecision {
  const names = item.names ?? {};
  const zh = (names.zh ?? '').trim();

  if (zh === '作废') {
    return { status: 'excluded', reason: 'deprecated_zuofei' };
  }

  const hasAnyName = Object.values(names).some((v) => typeof v === 'string' && v.trim().length > 0);
  if (!hasAnyName) {
    return { status: 'id_only', reason: 'missing_all_names' };
  }

  if (zh.includes('测试')) {
    return { status: 'needs_review', reason: 'test_name_zh' };
  }

  if (isLegacyCbtMainEquipmentId(item.id)) {
    return { status: 'needs_review', reason: 'legacy_epiphany_cbt' };
  }

  if (isLegacyCbtCatalystId(item.id)) {
    return { status: 'needs_review', reason: 'legacy_catalyst_cbt' };
  }

  return { status: 'public', reason: null };
}

export interface ItemVisibilitySummary {
  raw: number;
  public: number;
  idOnly: number;
  needsReview: number;
  excluded: number;
  routable: number;
  reasons: Record<string, number>;
}

export function summarizeItemVisibility<T extends ItemLikeForVisibility>(items: T[]): {
  summary: ItemVisibilitySummary;
  publicItems: T[];
  routableItems: T[];
  nonPublicRoutableIds: Set<number>;
} {
  const publicItems: T[] = [];
  const routableItems: T[] = [];
  const nonPublicRoutableIds = new Set<number>();
  const reasons: Record<string, number> = {};

  let idOnly = 0;
  let needsReview = 0;
  let excluded = 0;

  for (const item of items) {
    const decision = classifyItemVisibility(item);
    if (decision.reason) {
      reasons[decision.reason] = (reasons[decision.reason] ?? 0) + 1;
    }
    if (decision.status === 'excluded') {
      excluded += 1;
      continue;
    }
    routableItems.push(item);
    if (decision.status === 'public') {
      publicItems.push(item);
    } else {
      nonPublicRoutableIds.add(item.id);
      if (decision.status === 'id_only') idOnly += 1;
      else if (decision.status === 'needs_review') needsReview += 1;
    }
  }

  return {
    summary: {
      raw: items.length,
      public: publicItems.length,
      idOnly,
      needsReview,
      excluded,
      routable: routableItems.length,
      reasons,
    },
    publicItems,
    routableItems,
    nonPublicRoutableIds,
  };
}
