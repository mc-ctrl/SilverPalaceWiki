/**
 * 物品公开状态与排除口径的唯一事实来源（Single Source of Truth）。
 * 由 src/data/items.ts、scripts/build-static-data.mjs、scripts/build-search-index.mjs、
 * astro.config.mjs（sitemap 过滤）与 scripts/check-links.mjs 共同消费（兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 状态分级：
 * - public         ：默认展示，纳入物品列表、分页、首页统计、全局搜索与站点地图（当前 1,323 件，含 93 条装备聚合物品）
 * - merged_variant ：已并入规范装备物品页的非默认变体（1,216 行装 + 116 启示 = 1,332 件）；不生成独立 HTML，旧 URL 由 404.astro 客户端跳转
 * - preview_only   ：96 条活跃副本掉落预览假道具（ShowType=30, 7201–7206）；保留直达 /items/<id>/ 路由（附 noindex、预览说明与套装跳转），不进入公开列表/搜索/站点地图
 * - id_only        ：所有 12 语名称均为空（383 条）；保留直达 /items/<id>/ 路由（附 noindex 与说明），不进入公开列表/搜索/站点地图
 * - needs_review   ：测试/废弃/内部掉落箱/旧 CBT 预览/旧仿生人/占位头像头衔收藏品等（347 条）；保留直达 /items/<id>/ 路由供核查（附 noindex 与说明），不进入公开列表/搜索/站点地图
 * - excluded       ：中文名为“作废”（5 条）；完全排除，不生成路由
 */

import { isLegacyCbtMainEquipmentId } from './mainEquipmentGroups.ts';
import { isLegacyCbtCatalystId } from './reactorCatalog.ts';

export type ItemVisibilityStatus =
  | 'public'
  | 'preview_only'
  | 'merged_variant'
  | 'id_only'
  | 'needs_review'
  | 'excluded';

export interface ItemVisibilityDecision {
  status: ItemVisibilityStatus;
  reason: string | null;
}

export interface ItemLikeForVisibility {
  id: number;
  names?: Record<string, string | undefined> | null;
  descriptions?: Record<string, string | undefined> | null;
  type?: {
    show_type?: number | null;
  } | null;
}

export interface ItemVisibilityOptions {
  collapsedVariantIds?: ReadonlySet<number>;
}

const INTERNAL_EQUIP_DROP_BOX_RE = /^(?:81|82|130001)/;
const ACTIVE_SUIT_PREVIEW_RE = /^720[1-6]\d{4}$/;
const LEGACY_SUIT_PREVIEW_RE = /^72(?:00|20|40|60|70|80)/;

/** 精准核查后的 13 条内部/重复占位头像（白名单保留 22210029 拾星入夜 等合法活动头像） */
const PLACEHOLDER_AVATAR_IDS: ReadonlySet<number> = new Set([
  22210016, 22210017, 22210024, 22210025,
  22210050, 22210051, 22210052, 22210053, 22210054,
  22210055, 22210056, 22210057, 22210058,
]);

/** 精准核查后的 3 条重复占位头衔（白名单保留 22230003 战术通达者、22230012 Nice to CU） */
const PLACEHOLDER_TITLE_IDS: ReadonlySet<number> = new Set([
  22230007, 22230008, 22230009,
]);

/** 9 条描述为「……」且零来源的占位收藏品 */
const PLACEHOLDER_ELLIPSIS_COLLECTIBLE_IDS: ReadonlySet<number> = new Set([
  21700043, 21700044, 21700045, 21700046, 21700047,
  21700052, 21700053, 21700054, 21700055,
]);

export function classifyItemVisibility(
  item: ItemLikeForVisibility,
  opts?: ItemVisibilityOptions,
): ItemVisibilityDecision {
  const names = item.names ?? {};
  const zh = (names.zh ?? '').trim();

  if (zh === '作废') {
    return { status: 'excluded', reason: 'deprecated_zuofei' };
  }

  if (opts?.collapsedVariantIds?.has(item.id)) {
    return { status: 'merged_variant', reason: 'equipment_variant_collapsed' };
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

  const showType = item.type?.show_type ?? null;
  const idStr = String(item.id);

  if (showType === 30) {
    if (LEGACY_SUIT_PREVIEW_RE.test(idStr)) {
      return { status: 'needs_review', reason: 'legacy_suit_preview_cbt' };
    }
    if (ACTIVE_SUIT_PREVIEW_RE.test(idStr)) {
      return { status: 'preview_only', reason: 'dungeon_suit_preview' };
    }
  }

  if (showType === 25 && INTERNAL_EQUIP_DROP_BOX_RE.test(idStr)) {
    return { status: 'needs_review', reason: 'internal_equip_drop_box' };
  }

  if (showType === 12) {
    return { status: 'needs_review', reason: 'legacy_bionic_not_show' };
  }

  const descZh = (item.descriptions?.zh ?? '').trim();
  if (descZh.includes('测试')) {
    return { status: 'needs_review', reason: 'test_desc_zh' };
  }

  if (PLACEHOLDER_AVATAR_IDS.has(item.id)) {
    return { status: 'needs_review', reason: 'placeholder_avatar' };
  }

  if (PLACEHOLDER_TITLE_IDS.has(item.id)) {
    return { status: 'needs_review', reason: 'placeholder_title' };
  }

  if (PLACEHOLDER_ELLIPSIS_COLLECTIBLE_IDS.has(item.id)) {
    return { status: 'needs_review', reason: 'placeholder_ellipsis_collectible' };
  }

  return { status: 'public', reason: null };
}

export interface ItemVisibilitySummary {
  raw: number;
  public: number;
  previewOnly: number;
  mergedVariant: number;
  idOnly: number;
  needsReview: number;
  excluded: number;
  routable: number;
  reasons: Record<string, number>;
}

export function summarizeItemVisibility<T extends ItemLikeForVisibility>(
  items: readonly T[],
  opts?: ItemVisibilityOptions,
): {
  summary: ItemVisibilitySummary;
  publicItems: T[];
  routableItems: T[];
  nonPublicRoutableIds: Set<number>;
} {
  const publicItems: T[] = [];
  const routableItems: T[] = [];
  const nonPublicRoutableIds = new Set<number>();
  const reasons: Record<string, number> = {};

  let previewOnly = 0;
  let mergedVariant = 0;
  let idOnly = 0;
  let needsReview = 0;
  let excluded = 0;

  for (const item of items) {
    const decision = classifyItemVisibility(item, opts);
    if (decision.reason) {
      reasons[decision.reason] = (reasons[decision.reason] ?? 0) + 1;
    }
    if (decision.status === 'excluded') {
      excluded += 1;
      continue;
    }
    if (decision.status === 'merged_variant') {
      mergedVariant += 1;
      continue;
    }
    routableItems.push(item);
    if (decision.status === 'public') {
      publicItems.push(item);
    } else {
      nonPublicRoutableIds.add(item.id);
      if (decision.status === 'preview_only') previewOnly += 1;
      else if (decision.status === 'id_only') idOnly += 1;
      else if (decision.status === 'needs_review') needsReview += 1;
    }
  }

  return {
    summary: {
      raw: items.length,
      public: publicItems.length,
      previewOnly,
      mergedVariant,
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
