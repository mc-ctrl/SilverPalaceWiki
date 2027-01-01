import { DEFAULT_STUN_EXTENSION_MS } from '../combat/enemy.ts';
import type { Locale } from './i18n';

export type EnemyStatKey =
  | 'HP'
  | 'ATK'
  | 'DEF'
  | 'Tenacity'
  | 'MaxStun'
  | 'Stagger'
  | 'ResonanceRes'
  | 'ResonanceThreshold';

export type EnemyBaseStats = Record<EnemyStatKey, number>;

export interface EnemyGrowthPoint {
  level: number;
  hp_bp: number;
  atk_bp: number;
  def_bp: number;
}

export interface DerivedEnemyStats {
  level: number;
  panel: EnemyBaseStats;
  exact: EnemyBaseStats;
}

export interface NormalizedExecuteSwitch {
  archetypeAllowExecute: boolean | null;
  archetypeExecuteIdRaw: number | null;
  miaExecuteIdInit: number | null;
  instanceExecuteIdOverride: number | null;
  effectiveValue: number | null;
  source: string;
  status: 'open' | 'closed' | 'unknown';
}

export interface NormalizedInherentParams {
  inherentAttributeId: number | null;
  inherentAttributeSource: string;
  inherentMissingReason: string | null;
  stunTimeMs: number | null;
  stunRecoverTimeMs: number | null;
  stunRecoverSpeedRateBp: number | null;
  monsterSizeBp: number | null;
  monsterSizeLevel: number | null;
  isHeavy: boolean | null;
  isBoss: boolean | null;
  unStunDamSubRateBp: number | null;
  executeSwitch: NormalizedExecuteSwitch | null;
  enterStunRegainPursuitBp: number | null;
  deadlyRegainPursuitBp: number | null;
  staticWeakenDurationMs: number | null;
}

export type EnemyInherentAlertKind =
  | 'pull_immune'
  | 'un_stun_dam_sub'
  | 'stun_delay_extreme'
  | 'stun_speed_abnormal'
  | 'execute_closed';

export interface EnemyInherentAlert {
  kind: EnemyInherentAlertKind;
  sizeLevel?: number;
  damSubPct?: number;
  recoverDelayMs?: number;
  recoverSpeedBp?: number;
}

// ============================================================
// 引擎 4 位定点与极值策略常量（IDA USPBattleMonsterSystem::GetAttributeInitData）
// ============================================================

export const FP_SCALE = 10000n;
export const FP_MIN = -21474836480000n;
export const FP_MAX = 21474836470000n;

export const STAGGER_MAX_SENTINEL = 999999999;
export const TENACITY_EXTREME_VALUE = 99999;
export const STAGGER_RECOVERY_SENTINEL = 999999999;
export const STUN_RECOVER_TIME_EXTREME_MS = 99999999;
export const STUN_RECOVER_SPEED_INSTANT_BP = 1000000;
export const DEFAULT_STUN_RECOVER_SPEED_BP = 2000;

export const ENEMY_STAT_KEYS: readonly EnemyStatKey[] = [
  'HP',
  'ATK',
  'DEF',
  'Tenacity',
  'MaxStun',
  'Stagger',
  'ResonanceRes',
  'ResonanceThreshold',
];

export const ENEMY_GROWTH_STAT_KEYS: ReadonlySet<EnemyStatKey> = new Set([
  'HP',
  'ATK',
  'DEF',
]);

export const ENEMY_PERMYRIAD_STAT_KEYS: ReadonlySet<EnemyStatKey> = new Set([
  'ResonanceRes',
]);

export const ENEMY_NUM_LOCALES: Record<Locale, string> = {
  zh: 'zh-CN',
  en: 'en-US',
  ko: 'ko-KR',
  zhtw: 'zh-TW',
  ja: 'ja-JP',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  id: 'id-ID',
  pt: 'pt-BR',
  ru: 'ru-RU',
  th: 'th-TH',
};

export function isValidEnemyStatNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clampFp(v: bigint): bigint {
  if (v < FP_MIN) return FP_MIN;
  if (v > FP_MAX) return FP_MAX;
  return v;
}

/**
 * 严格按引擎 FSPFixedPoint (缩放 10000, 双处钳位, 向零截断) 派生指定等级的 8 项战斗属性：
 * - 普通字段：panel = trunc0(fp2 / 10000) 整数；exact = fp2 / 10000 (最多 4 位小数)
 * - 谐振抗性 (ResonanceRes, Allow_Permyriad=True)：
 *   输入 baseStats.ResonanceRes 为源基点 (10000)；
 *   输出 exact.ResonanceRes 为比例 (1.0 / 0.1234)；
 *   输出 panel.ResonanceRes 为百分数 (100 / 12.34)。
 * - 成长表缺该等级或输入无效时返回 null。
 */
export function deriveEnemyStatsAtLevel(
  baseStats: EnemyBaseStats | null | undefined,
  growthTable: readonly EnemyGrowthPoint[] | null | undefined,
  level: number,
  scaleBp?: Partial<Record<EnemyStatKey, number>>,
): DerivedEnemyStats | null {
  if (!baseStats || !Array.isArray(growthTable) || growthTable.length === 0) return null;
  if (!isValidEnemyStatNumber(level)) return null;

  const growthRow = growthTable.find((row) => row.level === level);
  if (!growthRow) return null;
  if (
    !isValidEnemyStatNumber(growthRow.hp_bp) ||
    !isValidEnemyStatNumber(growthRow.atk_bp) ||
    !isValidEnemyStatNumber(growthRow.def_bp)
  ) {
    return null;
  }

  for (const key of ENEMY_STAT_KEYS) {
    if (!isValidEnemyStatNumber(baseStats[key])) return null;
  }

  const panel = {} as EnemyBaseStats;
  const exact = {} as EnemyBaseStats;

  for (const key of ENEMY_STAT_KEYS) {
    const rawInt = BigInt(Math.round(baseStats[key]));
    const isPermyriad = ENEMY_PERMYRIAD_STAT_KEYS.has(key);
    const fp0 = isPermyriad ? rawInt : rawInt * FP_SCALE;

    let fp1: bigint;
    if (ENEMY_GROWTH_STAT_KEYS.has(key)) {
      const gBp =
        key === 'HP'
          ? BigInt(Math.round(growthRow.hp_bp))
          : key === 'ATK'
            ? BigInt(Math.round(growthRow.atk_bp))
            : BigInt(Math.round(growthRow.def_bp));
      // BigInt 除法天然向零截断，严禁在此阶段提前截去 4 位小数
      fp1 = clampFp((fp0 * gBp) / FP_SCALE);
    } else {
      fp1 = clampFp(fp0);
    }

    const rawScale = scaleBp?.[key];
    const effScale =
      isValidEnemyStatNumber(rawScale) && Math.trunc(rawScale) !== 0
        ? BigInt(Math.trunc(rawScale))
        : FP_SCALE;
    const fp2 = clampFp((fp1 * effScale) / FP_SCALE);

    if (isPermyriad) {
      exact[key] = Number(fp2) / 10000;
      panel[key] = Number(fp2) / 100;
    } else {
      exact[key] = Number(fp2) / 10000;
      panel[key] = Number(fp2 / FP_SCALE);
    }
  }

  return { level, panel, exact };
}

// ============================================================
// 三端共用极值判定与格式化器（所有判定均基于原始未格式化数值）
// ============================================================

export function isHiddenStagger(raw: number | null | undefined): boolean {
  return isValidEnemyStatNumber(raw) && raw === STAGGER_MAX_SENTINEL;
}

export function isExtremeTenacity(raw: number | null | undefined): boolean {
  return isValidEnemyStatNumber(raw) && raw === TENACITY_EXTREME_VALUE;
}

export function formatEnemyNumber(value: number, lang: Locale, maxFractionDigits = 0): string {
  const numLocale = ENEMY_NUM_LOCALES[lang] ?? 'en-US';
  return new Intl.NumberFormat(numLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatEnemyExactNumber(value: number, lang: Locale): string {
  const rounded = Math.round(value * 10000) / 10000;
  return formatEnemyNumber(rounded, lang, 4);
}

/** 源基点层（如 BaseStats.ResonanceRes = 10000）-> "100%" / "12.34%" */
export function formatResonanceResFromBp(rawBp: number, lang: Locale): string {
  const pct = Math.round((rawBp / 100) * 10000) / 10000;
  return `${formatEnemyNumber(pct, lang, 2)}%`;
}

/** 百分数层（如 FinalStats.ResonanceRes = 100 或 12.34）-> "100%" / "12.34%" */
export function formatResonanceResFromPercent(pct: number, lang: Locale): string {
  const clean = Math.round(pct * 10000) / 10000;
  return `${formatEnemyNumber(clean, lang, 2)}%`;
}

/** 护甲抗性万分比 -> 最多 2 位去尾零百分比（如 1000 -> "10%", 1234 -> "12.34%"） */
export function formatResistancePercent(rawBp: number, lang: Locale): string {
  const pct = Math.round((rawBp / 100) * 10000) / 10000;
  return `${formatEnemyNumber(pct, lang, 2)}%`;
}

export function formatStunExtensionSec(rawMs: number | null | undefined, lang: Locale): string {
  return formatStunDurationSec(rawMs ?? DEFAULT_STUN_EXTENSION_MS, lang, 's');
}

export function formatStunDurationSec(
  rawMs: number | null | undefined,
  lang: Locale,
  secUnit: string,
): string {
  if (!isValidEnemyStatNumber(rawMs)) return '—';
  const sec = Math.round((rawMs / 1000) * 1000) / 1000;
  return `${formatEnemyNumber(sec, lang, 3)} ${secUnit}`;
}

export function formatStunRecoverDelay(
  rawMs: number | null | undefined,
  lang: Locale,
  secUnit: string,
  extremeLabel: string,
): { text: string; isExtreme: boolean; rawMs: number | null } {
  if (!isValidEnemyStatNumber(rawMs)) {
    return { text: '—', isExtreme: false, rawMs: null };
  }
  if (rawMs >= STUN_RECOVER_TIME_EXTREME_MS) {
    return { text: extremeLabel, isExtreme: true, rawMs };
  }
  const sec = Math.round((rawMs / 1000) * 1000) / 1000;
  return { text: `${formatEnemyNumber(sec, lang, 3)} ${secUnit}`, isExtreme: false, rawMs };
}

export function formatStunRecoverSpeedRate(
  rawBp: number | null | undefined,
  lang: Locale,
  perSecUnit: string,
  instantLabel: string,
): { text: string; isInstant: boolean; isAbnormal: boolean; rawBp: number | null } {
  if (!isValidEnemyStatNumber(rawBp)) {
    return { text: '—', isInstant: false, isAbnormal: false, rawBp: null };
  }
  const isAbnormal = rawBp !== DEFAULT_STUN_RECOVER_SPEED_BP;
  if (rawBp >= STUN_RECOVER_SPEED_INSTANT_BP) {
    return { text: instantLabel, isInstant: true, isAbnormal: true, rawBp };
  }
  const pct = Math.round((rawBp / 100) * 10000) / 10000;
  return {
    text: `${formatEnemyNumber(pct, lang, 2)}%/${perSecUnit}`,
    isInstant: false,
    isAbnormal,
    rawBp,
  };
}

/** 处决冷却缩时（万分比秒）：缺失保持 '—'，绝不按 0 算 */
export function formatPursuitRegainSec(
  rawBp: number | null | undefined,
  lang: Locale,
  secUnit: string,
): string {
  if (!isValidEnemyStatNumber(rawBp)) return '—';
  const sec = Math.round((rawBp / 10000) * 1000) / 1000;
  return `${formatEnemyNumber(sec, lang, 3)} ${secUnit}`;
}

// ============================================================
// 固有属性归一化与非默认实战机制徽标提取（兼容 snake_case 与 PascalCase）
// ============================================================

function numOrNull(v: unknown): number | null {
  return isValidEnemyStatNumber(v) ? v : null;
}

function boolOrNull(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function normalizeExecuteSwitch(raw: Record<string, unknown> | null | undefined): NormalizedExecuteSwitch | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawStatus =
    (raw.execute_switch_status as string | undefined) ??
    (raw.ExecuteSwitchStatus as string | undefined);
  const status: 'open' | 'closed' | 'unknown' =
    rawStatus === 'open' || rawStatus === 'closed' ? rawStatus : 'unknown';

  return {
    archetypeAllowExecute: boolOrNull(raw.archetype_allow_execute ?? raw.ArchetypeAllowExecute),
    archetypeExecuteIdRaw: numOrNull(raw.archetype_execute_id_raw ?? raw.ArchetypeExecuteIDRaw),
    miaExecuteIdInit: numOrNull(raw.mia_execute_id_init ?? raw.MiaExecuteIDInit),
    instanceExecuteIdOverride: numOrNull(
      raw.instance_execute_id_override ?? raw.InstanceExecuteIDOverride,
    ),
    effectiveValue: numOrNull(
      raw.effective_execute_switch_value ?? raw.EffectiveExecuteSwitchValue,
    ),
    source: String(raw.execute_switch_source ?? raw.ExecuteSwitchSource ?? 'missing'),
    status,
  };
}

export function normalizeInherentParams(
  raw: Record<string, unknown> | null | undefined,
): NormalizedInherentParams | null {
  if (!raw || typeof raw !== 'object') return null;
  const execRaw = (raw.execute_switch ?? raw.ExecuteSwitch) as Record<string, unknown> | null | undefined;
  return {
    inherentAttributeId: numOrNull(raw.inherent_attribute_id ?? raw.InherentAttributeID),
    inherentAttributeSource: String(raw.inherent_attribute_source ?? raw.InherentAttributeSource ?? 'missing'),
    inherentMissingReason: strOrNull(raw.inherent_missing_reason ?? raw.InherentMissingReason),
    stunTimeMs: numOrNull(raw.stun_time_ms ?? raw.StunTimeMs),
    stunRecoverTimeMs: numOrNull(raw.stun_recover_time_ms ?? raw.StunRecoverTimeMs),
    stunRecoverSpeedRateBp: numOrNull(raw.stun_recover_speed_rate_bp ?? raw.StunRecoverSpeedRateBp),
    monsterSizeBp: numOrNull(raw.monster_size_bp ?? raw.MonsterSizeBp),
    monsterSizeLevel: numOrNull(raw.monster_size_level ?? raw.MonsterSizeLevel),
    isHeavy: boolOrNull(raw.is_heavy ?? raw.IsHeavy),
    isBoss: boolOrNull(raw.is_boss ?? raw.IsBoss),
    unStunDamSubRateBp: numOrNull(raw.un_stun_dam_sub_rate_bp ?? raw.UnStunDamSubRateBp),
    executeSwitch: normalizeExecuteSwitch(execRaw),
    enterStunRegainPursuitBp: numOrNull(raw.enter_stun_regain_pursuit_bp ?? raw.EnterStunRegainPursuitBp),
    deadlyRegainPursuitBp: numOrNull(raw.deadly_regain_pursuit_bp ?? raw.DeadlyRegainPursuitBp),
    staticWeakenDurationMs: numOrNull(raw.static_weaken_duration_ms ?? raw.StaticWeakenDurationMs),
  };
}

/**
 * 提取关卡卡片按需直显的「非默认固有实战机制徽标」：
 * - MonsterSize >= 3 级 -> 免疫默认聚怪牵引
 * - UnStunDamSubRateBp > 0 -> 常态减伤 N%
 * - StunRecoverTimeMs >= 99,999,999 -> 脱击延迟极长
 * - StunRecoverSpeedRateBp != 2000 -> 回退速率异常
 * - ExecuteSwitch.status === 'closed' -> 处决开关关闭（绝不将 -1 或 unknown 判为关闭）
 */
export function extractNonDefaultInherentAlerts(
  inherent: NormalizedInherentParams | Record<string, unknown> | null | undefined,
): EnemyInherentAlert[] {
  if (!inherent) return [];
  const norm =
    'executeSwitch' in inherent
      ? (inherent as NormalizedInherentParams)
      : normalizeInherentParams(inherent as Record<string, unknown>);
  if (!norm) return [];

  const alerts: EnemyInherentAlert[] = [];
  if (norm.monsterSizeLevel != null && norm.monsterSizeLevel >= 3) {
    alerts.push({ kind: 'pull_immune', sizeLevel: norm.monsterSizeLevel });
  }
  if (norm.unStunDamSubRateBp != null && norm.unStunDamSubRateBp > 0) {
    alerts.push({ kind: 'un_stun_dam_sub', damSubPct: norm.unStunDamSubRateBp / 100 });
  }
  if (norm.stunRecoverTimeMs != null && norm.stunRecoverTimeMs >= STUN_RECOVER_TIME_EXTREME_MS) {
    alerts.push({ kind: 'stun_delay_extreme', recoverDelayMs: norm.stunRecoverTimeMs });
  }
  if (
    norm.stunRecoverSpeedRateBp != null &&
    norm.stunRecoverSpeedRateBp !== DEFAULT_STUN_RECOVER_SPEED_BP
  ) {
    alerts.push({ kind: 'stun_speed_abnormal', recoverSpeedBp: norm.stunRecoverSpeedRateBp });
  }
  if (norm.executeSwitch?.status === 'closed') {
    alerts.push({ kind: 'execute_closed' });
  }
  return alerts;
}

// ============================================================
// 关卡敌人路由优先级与同名合并签名（历练 & 深渊共用）
// ============================================================

/**
 * 严格按「显式原型 -> 精确实例记录的原型 -> 无实例记录时同号回退」解析公开敌人页路由：
 * 修复深渊 100201 中 NPC 30002 (ArcheTypeID=30001) 被误链向 /enemies/30002/ 的错链。
 */
export function resolveEnemyNpcRouteId(
  npcId: number,
  explicitArcheTypeId: number | null | undefined,
  entryArcheTypeId: number | null | undefined,
  publicEnemyIds: ReadonlySet<number>,
): number | null {
  if (explicitArcheTypeId != null && publicEnemyIds.has(explicitArcheTypeId)) {
    return explicitArcheTypeId;
  }
  if (entryArcheTypeId != null && publicEnemyIds.has(entryArcheTypeId)) {
    return entryArcheTypeId;
  }
  if (explicitArcheTypeId == null && entryArcheTypeId == null && publicEnemyIds.has(npcId)) {
    return npcId;
  }
  return null;
}

export interface GroupableBattleEnemy {
  NPCID: number;
  ArcheTypeID: number;
  Name?: Record<string, string>;
  Resistances?: Record<string, number>;
  ResistancesBp?: Record<string, number> | null;
  NormalResBp?: number | null;
  ArmorMissingReason?: string | null;
  InherentParams?: Record<string, unknown> | null;
  Attributes?: {
    stats_available?: boolean;
    Level?: number | null;
    StaggerTriggerCount?: number | null;
    FinalStats?: Record<string, number>;
  };
}

/**
 * 按「中文名 + 实际等级 + stats_available + 完整 8 项 FinalStats + StaggerTriggerCount +
 * 展示固有属性（体型/重型/常态减伤/晕眩三项/有效处决开关状态）+ 护甲抗性」构造分组键。
 * 不将纯编号差异 (FightAttributeID / InherentAttributeID) 纳入分卡键，防止同值同名怪爆卡。
 */
export function buildBattleEnemyGroupSignature(enemy: GroupableBattleEnemy): string {
  const zhName = enemy.Name?.zh?.trim() || `Enemy ${enemy.NPCID}`;
  const lv = enemy.Attributes?.Level ?? '';
  const statsAvail = enemy.Attributes?.stats_available === true;
  const fs = enemy.Attributes?.FinalStats ?? {};
  const statsSig = statsAvail
    ? ENEMY_STAT_KEYS.map((k) => `${k}:${fs[k] ?? ''}`).join(',')
    : 'na';
  const trig = statsAvail ? (enemy.Attributes?.StaggerTriggerCount ?? '') : '';

  const inh = normalizeInherentParams(enemy.InherentParams);
  const inhSig = inh
    ? [
        inh.monsterSizeLevel ?? '',
        inh.isHeavy ?? '',
        inh.unStunDamSubRateBp ?? '',
        inh.staticWeakenDurationMs ?? '',
        inh.stunTimeMs ?? '',
        inh.stunRecoverTimeMs ?? '',
        inh.stunRecoverSpeedRateBp ?? '',
        inh.executeSwitch?.status ?? 'unknown',
      ].join(',')
    : 'none';

  const resSource = enemy.ResistancesBp ?? enemy.Resistances ?? {};
  const resSig =
    enemy.ResistancesBp === null && enemy.ArmorMissingReason
      ? `missing:${enemy.ArmorMissingReason}`
      : Object.entries(resSource)
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([k, v]) => `${k}:${v}`)
          .join(',');
  const normRes = enemy.NormalResBp ?? '';

  return `${zhName}|${lv}|${statsAvail ? 1 : 0}|${statsSig}|${trig}|${inhSig}|${resSig}|${normRes}`;
}

/** 供滑块缺级保护与变体切换复用：从已排序等级表中寻找目标等级或最近有效离散等级 */
export function resolveNearestSliderLevel(levels: readonly number[], targetLevel: number): number | null {
  if (levels.length === 0) return null;
  if (levels.includes(targetLevel)) return targetLevel;
  let best = levels[0];
  let bestDist = Math.abs(levels[0] - targetLevel);
  for (let i = 1; i < levels.length; i += 1) {
    const d = Math.abs(levels[i] - targetLevel);
    if (d < bestDist || (d === bestDist && levels[i] < best)) {
      best = levels[i];
      bestDist = d;
    }
  }
  return best;
}

// ============================================================
// 来源、告警与缺失原因白名单投影（严禁向页面回显内部文件路径或原始诊断串）
// ============================================================

export type ScaleSourceKind = 'battlefield' | 'abyss_room' | 'default' | 'explicit' | 'unknown';
export type AttrSourceKind = 'instance_override' | 'archetype_default' | 'battle_config' | 'unknown';
export type MissingReasonKind =
  | 'mfa_row_missing'
  | 'growth_point_missing'
  | 'world_level_divergent'
  | 'unknown_level_id'
  | 'generic';
export type ScaleWarningKind = 'scale_row_missing' | 'zero_scale_fallback' | 'generic';

export function projectScaleSourceKind(raw: string | null | undefined): ScaleSourceKind {
  if (!raw) return 'default';
  const v = raw.trim().toLowerCase();
  if (v === 'battlefield') return 'battlefield';
  if (v === 'abyss_room') return 'abyss_room';
  if (v === 'default') return 'default';
  if (v === 'explicit') return 'explicit';
  return 'unknown';
}

export function projectAttrSourceKind(raw: string | null | undefined): AttrSourceKind {
  if (!raw) return 'unknown';
  const v = raw.trim().toLowerCase();
  if (v === 'instance_override') return 'instance_override';
  if (v === 'archetype_default') return 'archetype_default';
  if (v === 'battle_config' || v === 'requested') return 'battle_config';
  return 'unknown';
}

export function projectMissingReasonKind(raw: string | null | undefined): MissingReasonKind {
  if (!raw) return 'generic';
  const v = raw.trim().toLowerCase();
  if (
    v.startsWith('mfa_row_missing') ||
    v === 'fight_attr_id_missing' ||
    v.startsWith('mfa_missing_field') ||
    v.startsWith('mfa_invalid_field')
  ) {
    return 'mfa_row_missing';
  }
  if (v.startsWith('growth_point_missing') || v.startsWith('growth_missing_field')) {
    return 'growth_point_missing';
  }
  if (v === 'world_level_divergent' || v.startsWith('invalid_world_level')) {
    return 'world_level_divergent';
  }
  if (v.startsWith('unknown_level_id') || v === 'missing_level_id' || v.startsWith('empty_level_row')) {
    return 'unknown_level_id';
  }
  return 'generic';
}

export function projectScaleWarningKind(raw: string | null | undefined): ScaleWarningKind | null {
  if (!raw || !raw.trim()) return null;
  const v = raw.trim().toLowerCase();
  if (v.startsWith('scale_row_missing')) return 'scale_row_missing';
  if (v.startsWith('zero_scale_fallback')) return 'zero_scale_fallback';
  return 'generic';
}

/** 固定 4 位小数本地化格式器（用于谐振抗性比例 1.0000 / 0,1234） */
export function formatEnemyFixed4(value: number, lang: Locale): string {
  const numLocale = ENEMY_NUM_LOCALES[lang] ?? 'en-US';
  return new Intl.NumberFormat(numLocale, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(value);
}

// ============================================================
// 历练 & 深渊共用的真实敌怪合卡函数（生产代码与单测同源）
// ============================================================

export interface GroupedBattleEnemyEntry<T extends GroupableBattleEnemy> {
  primary: T;
  members: T[];
  routeId: number | null;
  deviceIds: number[];
}

export function groupBattleEnemyEntries<T extends GroupableBattleEnemy & { SpawnDeviceIDs?: number[] }>(
  enemies: readonly T[],
  resolveRouteId: (enemy: T) => number | null,
): GroupedBattleEnemyEntry<T>[] {
  const byKey = new Map<string, GroupedBattleEnemyEntry<T>>();
  const ordered: GroupedBattleEnemyEntry<T>[] = [];

  for (const enemy of enemies) {
    const sig = buildBattleEnemyGroupSignature(enemy);
    const existing = byKey.get(sig);
    const devIds = enemy.SpawnDeviceIDs ?? [];
    if (existing) {
      if (!existing.members.some((m) => m.NPCID === enemy.NPCID)) {
        existing.members.push(enemy);
      }
      for (const d of devIds) {
        if (!existing.deviceIds.includes(d)) existing.deviceIds.push(d);
      }
    } else {
      const grp: GroupedBattleEnemyEntry<T> = {
        primary: enemy,
        members: [enemy],
        routeId: resolveRouteId(enemy),
        deviceIds: [...devIds],
      };
      byKey.set(sig, grp);
      ordered.push(grp);
    }
  }
  return ordered;
}

// ============================================================
// 图鉴变体切换纯状态投影（覆盖处决开关、护甲/固有缺失清空与 12 语同步）
// ============================================================

export interface VariantProfileData {
  key: string;
  isDefault: boolean;
  hasBaseStats: boolean;
  fightAttributeId: number | null;
  growthId: number;
  baseStats: EnemyBaseStats | null;
  staggerTriggerCount: number | null;
  missingReason: string | null;
  npcIds: number[];
  npcLevelOverrides: Record<
    string,
    { level_id: number; level: number | null; ambiguous_reason: string | null }
  >;
  sliderLevels: Array<{ level: number; values: number[] }>;
  armorId: number | null;
  armorMissingReason: string | null;
  resistancesBp: Record<string, number> | null;
  normalResBp: number | null;
  inherentMissingReason: string | null;
  staticWeakenDurationMs: number | null;
  inherentAttributeId: number | null;
  stunTimeMs: number | null;
  stunRecoverTimeMs: number | null;
  stunRecoverSpeedRateBp: number | null;
  monsterSizeLevel: number | null;
  isHeavy: boolean | null;
  unStunDamSubRateBp: number | null;
  enterStunRegainPursuitBp: number | null;
  deadlyRegainPursuitBp: number | null;
  executeSwitchStatus: 'open' | 'closed' | 'unknown';
}

export interface VariantViewState {
  showSlider: boolean;
  showMissingStats: boolean;
  missingStatsText: string;
  presetText: string | null;
  baseNoteText: string | null;
  showCombatParams: boolean;
  tenacityText: string;
  tenacityExtreme: boolean;
  tenacityTitle: string | null;
  maxStunText: string;
  staggerTriggerText: string;
  showStaggerRow: boolean;
  staggerText: string;
  resonanceResText: string;
  resonanceThresholdText: string;
  inherentMissing: boolean;
  armorMissing: boolean;
  resistMissingText: string | null;
  inherentMissingText: string | null;
  resistancesByElem: Record<string, string>;
  normalResNoteText: string | null;
  weakenDurationText: string;
  stunTimeText: string;
  stunDelayText: string;
  stunDelayExtreme: boolean;
  stunDelayTitle: string | null;
  stunSpeedText: string;
  stunSpeedAbnormal: boolean;
  stunSpeedTitle: string | null;
  sizeText: string;
  showPullImmune: boolean;
  heavyText: string;
  unStunDrText: string;
  hasUnStunDr: boolean;
  pursuitText: string;
  showExecClosed: boolean;
}

function fmtVars(template: string | undefined, vars: Record<string, string | number>, fallback = ''): string {
  let out = template || fallback;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}

export function computeVariantViewState(
  prof: VariantProfileData,
  lang: Locale,
  ui: Record<string, string>,
  knownElemKeys: readonly string[] = [],
): VariantViewState {
  const entries = Object.entries(prof.npcLevelOverrides ?? {});
  const presetText =
    entries.length > 0
      ? fmtVars(
          ui.enemyVariantPresetLevelFmt,
          {
            list: entries
              .map(([nid, ov]) =>
                ov.level != null ? `NPC #${nid} Lv.${ov.level}` : `NPC #${nid} (LevelID #${ov.level_id})`,
              )
              .join(' / '),
          },
          '',
        )
      : null;

  const showSlider = prof.hasBaseStats;
  const showMissingStats = !prof.hasBaseStats;
  const missingStatsText = prof.hasBaseStats
    ? ''
    : prof.fightAttributeId != null
      ? fmtVars(ui.enemyStatsPendingAttrFmt, { fa: prof.fightAttributeId }, ui.enemyStatsPending || '')
      : ui.enemyStatsPending || '';

  const bs = prof.hasBaseStats ? prof.baseStats : null;
  const baseNoteText = bs
    ? fmtVars(
        ui.enemyBaseStatsSourceNoteFmt,
        {
          fa: prof.fightAttributeId ?? '—',
          gid: prof.growthId,
          hp: formatEnemyNumber(bs.HP, lang, 0),
          atk: formatEnemyNumber(bs.ATK, lang, 0),
          def: formatEnemyNumber(bs.DEF, lang, 0),
        },
        '',
      )
    : null;

  const tenacityExtreme = bs != null && isExtremeTenacity(bs.Tenacity);
  const tenacityText =
    bs == null
      ? '—'
      : tenacityExtreme
        ? ui.tenacityExtremeLabel || '极高'
        : formatEnemyNumber(bs.Tenacity, lang, 0);
  const maxStunText = bs != null ? formatEnemyNumber(bs.MaxStun, lang, 0) : '—';
  const staggerTriggerText =
    prof.staggerTriggerCount == null
      ? '—'
      : prof.staggerTriggerCount > 0
        ? fmtVars(ui.staggerTriggerCountFmt, { n: prof.staggerTriggerCount }, `${prof.staggerTriggerCount}`)
        : ui.staggerTriggerNone || '无';
  const showStaggerRow = bs != null && !isHiddenStagger(bs.Stagger);
  const staggerText = bs != null && showStaggerRow ? formatEnemyNumber(bs.Stagger, lang, 0) : '—';
  const resonanceResText = bs != null ? formatResonanceResFromBp(bs.ResonanceRes, lang) : '—';
  const thrUnit = ui.resonanceThresholdUnit || '';
  const resonanceThresholdText =
    bs != null ? `${formatEnemyNumber(bs.ResonanceThreshold, lang, 0)}${thrUnit ? ` ${thrUnit}` : ''}` : '—';

  const inherentMissing = Boolean(prof.inherentMissingReason);
  const armorMissing = !inherentMissing && Boolean(prof.armorMissingReason) && prof.resistancesBp == null;
  const inherentMissingText = inherentMissing
    ? fmtVars(ui.enemyInherentMissingFmt, { ia: prof.inherentAttributeId ?? '—' }, '')
    : null;
  const resistMissingText = inherentMissing
    ? inherentMissingText
    : armorMissing
      ? fmtVars(ui.enemyArmorMissingFmt, { id: prof.armorId ?? '—' }, '')
      : null;

  // 缺失护甲或固有属性时显式清空全部元素抗性为 '—'，杜绝残留旧变体数值
  const resistancesByElem: Record<string, string> = {};
  for (const elem of knownElemKeys) {
    resistancesByElem[elem] = '—';
  }
  if (!inherentMissing && !armorMissing && prof.resistancesBp) {
    for (const [elem, rawBp] of Object.entries(prof.resistancesBp)) {
      resistancesByElem[elem] = formatResistancePercent(rawBp, lang);
    }
  }

  const normalResNoteText =
    !inherentMissing && !armorMissing && prof.armorId != null && isValidEnemyStatNumber(prof.normalResBp)
      ? fmtVars(
          ui.enemyNormalResNoteFmt,
          {
            v: formatEnemyNumber(Math.round((prof.normalResBp / 100) * 10000) / 10000, lang, 2),
            id: prof.armorId,
          },
          '',
        )
      : null;

  const stunTimeText = formatStunExtensionSec(prof.stunTimeMs, lang);
  const delayRes = inherentMissing
    ? { text: '—', isExtreme: false, rawMs: null }
    : formatStunRecoverDelay(prof.stunRecoverTimeMs, lang, 's', ui.stunRecoverDelayExtreme || '极长（几乎不回退）');
  const speedRes = inherentMissing
    ? { text: '—', isInstant: false, isAbnormal: false, rawBp: null }
    : formatStunRecoverSpeedRate(prof.stunRecoverSpeedRateBp, lang, 's', ui.stunRecoverSpeedInstant || '瞬间清零');

  const sizeText =
    !inherentMissing && prof.monsterSizeLevel != null
      ? fmtVars(ui.enemyMonsterSizeFmt, { n: prof.monsterSizeLevel }, `${prof.monsterSizeLevel}`)
      : '—';
  const showPullImmune = !inherentMissing && prof.monsterSizeLevel != null && prof.monsterSizeLevel >= 3;
  const heavyText =
    !inherentMissing && prof.isHeavy != null
      ? prof.isHeavy
        ? ui.enemyHeavyYes || '重型单位'
        : ui.enemyHeavyNo || '普通单位'
      : '—';
  const hasUnStunDr =
    !inherentMissing && prof.unStunDamSubRateBp != null && prof.unStunDamSubRateBp > 0;
  const unStunDrText =
    !inherentMissing && prof.unStunDamSubRateBp != null
      ? formatResistancePercent(prof.unStunDamSubRateBp, lang)
      : '—';
  const pursuitText = inherentMissing
    ? '— / —'
    : `${formatPursuitRegainSec(prof.enterStunRegainPursuitBp, lang, 's')} / ${formatPursuitRegainSec(
        prof.deadlyRegainPursuitBp,
        lang,
        's',
      )}`;
  const showExecClosed = !inherentMissing && prof.executeSwitchStatus === 'closed';

  return {
    showSlider,
    showMissingStats,
    missingStatsText,
    presetText,
    baseNoteText,
    showCombatParams: bs != null,
    tenacityText,
    tenacityExtreme,
    tenacityTitle: tenacityExtreme && bs != null ? String(bs.Tenacity) : null,
    maxStunText,
    staggerTriggerText,
    showStaggerRow,
    staggerText,
    resonanceResText,
    resonanceThresholdText,
    inherentMissing,
    armorMissing,
    resistMissingText,
    inherentMissingText,
    resistancesByElem,
    normalResNoteText,
    weakenDurationText: inherentMissing ? '—' : formatStunDurationSec(prof.staticWeakenDurationMs, lang, 's'),
    stunTimeText,
    stunDelayText: delayRes.text,
    stunDelayExtreme: delayRes.isExtreme,
    stunDelayTitle: delayRes.isExtreme && delayRes.rawMs != null ? `${delayRes.rawMs} ms` : null,
    stunSpeedText: speedRes.text,
    stunSpeedAbnormal: speedRes.isAbnormal,
    stunSpeedTitle: speedRes.isInstant && speedRes.rawBp != null ? `${speedRes.rawBp} bp/s` : null,
    sizeText,
    showPullImmune,
    heavyText,
    unStunDrText,
    hasUnStunDr,
    pursuitText,
    showExecClosed,
  };
}
