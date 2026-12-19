/**
 * 反应釜（常规配队催化剂）目录常量与旧版 CBT 废弃条目判定（Single Source of Truth）。
 * 零外部运行时依赖，兼容 Node 24 原生 TS 导入（供 itemVisibility.ts / reactor.ts /
 * build-static-data.mjs / build-search-index.mjs / check-links.mjs 共用）。
 */

export const ACTIVE_CATALYST_ID_MIN = 21501018;
export const ACTIVE_CATALYST_ID_MAX = 21501038;

export const LEGACY_CBT_CATALYST_ID_MIN = 21501001;
export const LEGACY_CBT_CATALYST_ID_MAX = 21501017;

export function isLegacyCbtCatalystId(id: number): boolean {
  return (
    Number.isInteger(id) &&
    id >= LEGACY_CBT_CATALYST_ID_MIN &&
    id <= LEGACY_CBT_CATALYST_ID_MAX
  );
}

/**
 * 4 条与现行正式服催化剂完全重名的旧版 CBT 条目 → 现行正式服 ID 映射：
 * - 21501001 沥青铀 -> 21501037
 * - 21501002 方铅矿 -> 21501024
 * - 21501005 压缩钨 -> 21501025
 * - 21501010 黑索金 -> 21501021
 */
export const LEGACY_CATALYST_REPLACEMENT_BY_ID: Readonly<Record<number, number>> = {
  21501001: 21501037,
  21501002: 21501024,
  21501005: 21501025,
  21501010: 21501021,
};
