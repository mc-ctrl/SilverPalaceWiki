import type { Locale } from './i18n';
import { loadWikiJson, normalizeUeIcon, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import { classifyItemVisibility } from './itemVisibility';
import { enemies as enemyList, enemyIds } from './enemies';
import { suits as equipmentSuits } from './equipment';
import {
  DUNGEON_STRINGS,
  ITEM_SOURCE_TO_DUNGEON_GROUP,
  formatLocaleNumber,
} from './dungeonStrings';
import {
  groupBattleEnemyEntries,
  resolveEnemyNpcRouteId,
} from './enemyStats';

export { textOf, DUNGEON_STRINGS, ITEM_SOURCE_TO_DUNGEON_GROUP, formatLocaleNumber };

export interface DungeonRewardPreview {
  Kind?: 'preview';
  ItemID: number;
  Count: number;
  CountUnknown?: boolean;
  DropID?: number | null;
  SourceTable?: string;
}

export interface DungeonDropOutcome {
  RowID?: number | null;
  GroupID?: number | null;
  ItemCount: number;
  Weight: number;
}

export interface DungeonDropItem {
  Kind?: 'fixed' | 'probability' | 'weighted' | 'zero_odds' | 'first_pass';
  Confidence?: 'fixed' | 'preview' | 'legacy_drop';
  ItemID: number;
  ItemCount: number;
  CountUnknown?: boolean;
  Odds: number | null;
  /** 同组单物品可归一化权重整合后的数量区间，如 "2–3"；跨组未证实互斥时为 null */
  CountText?: string | null;
  DropID?: number | null;
  GroupID?: number | null;
  GroupIDs?: number[];
  RowID?: number | null;
  RowIDs?: number[];
  MinCount?: number;
  MaxCount?: number;
  TotalWeight?: number;
  SingleGroup?: boolean;
  PoolItemIDs?: number[];
  PoolItemCount?: number;
  HasMixedModes?: boolean;
  GroupTotalWeight?: number | null;
  CanNormalizePercent?: boolean;
  RangeConfirmed?: boolean;
  Outcomes?: DungeonDropOutcome[];
  SourceTable?: string;
}

export interface DungeonRewardConflict {
  ItemID: number;
  PreviewCount: number;
  DropCount: number;
  PreviewSource: string;
  DropSource: string;
}

export interface DungeonOneSidedItem {
  ItemID: number;
  PreviewCount?: number;
  DropID?: number | null;
  SourceTable?: string;
}

export interface DungeonRewards {
  Preview: DungeonRewardPreview[];
  Fixed: DungeonDropItem[];
  Probability: DungeonDropItem[];
  Weighted: DungeonDropItem[];
  ZeroOdds: DungeonDropItem[];
  FirstPass: DungeonDropItem[];
  Conflicts: DungeonRewardConflict[];
  OneSidedPreviewOnly?: DungeonOneSidedItem[];
  OneSidedDropOnly?: DungeonOneSidedItem[];
  SourceComparison?: Array<{
    DropID: number;
    PrimarySource: string | null;
    MainTableStatus: string;
    SystemItemIDs?: number[];
    MainItemIDs?: number[];
  }>;
  RawDropRows?: Array<Record<string, unknown>>;
}

export interface DungeonLimitRule {
  LimitType: number;
  LimitTypeKey: 'none' | 'week' | 'day' | 'unknown';
  LimitParam: number;
  SharedByDungeonType: boolean;
  LabelKey?: number | null;
}

export interface DungeonUnlockEntry {
  ConditionID: number;
  EventIDs: number[];
  DangerLevel?: number | null;
  TextKey?: number;
  Text?: LocalizedText;
  VerifiedText: boolean;
}

export interface DungeonUnlockConditions {
  Stage: DungeonUnlockEntry[];
  Group: DungeonUnlockEntry[];
  Type: DungeonUnlockEntry[];
}

export interface DungeonBattleTarget {
  BattleID: number;
  BattleFieldID: number;
  TextKey: number;
  Text: LocalizedText;
}

export type ScaleStatKey =
  | 'HP'
  | 'ATK'
  | 'DEF'
  | 'Tenacity'
  | 'MaxStun'
  | 'Stagger'
  | 'ResonanceRes'
  | 'ResonanceThreshold';

export interface EnemyAttributeScale {
  ScaleID: number;
  RequestedScaleID?: number;
  EffectiveScaleID?: number;
  ScaleAttributeID?: number | null;
  Source?: string;
  SourceTable?: string | null;
  ScaleResolved?: boolean;
  ScaleWarning?: string | null;
  ZeroScaleFields?: string[];
  HasNonDefault: boolean;
  BasisPoints: Record<ScaleStatKey, number>;
  Factors: Record<ScaleStatKey, string>;
}

export interface DungeonEnemyAttributes {
  stats_available?: boolean;
  FightAttributeID?: number | null;
  FightAttributeSource?: string;
  GrowthID?: number | null;
  RequestedLevelID?: number;
  EffectiveLevelID?: number;
  LevelSource?: string;
  WorldLevel?: number | null;
  Level: number | null;
  LevelAmbiguousReason?: string | null;
  ScaleID?: number;
  RequestedScaleID?: number;
  EffectiveScaleID?: number;
  ScaleSource?: string;
  ScaleResolved?: boolean;
  ScaleWarning?: string | null;
  ScaleBasisPoints?: Partial<Record<ScaleStatKey, number>>;
  ScaleFactors?: Partial<Record<ScaleStatKey, string>>;
  StaggerTriggerCount?: number | null;
  BaseStats?: Partial<Record<ScaleStatKey, number>> | null;
  FinalStatsExact?: Record<string, number>;
  FinalStats: Record<string, number>;
  MissingReason?: string | null;
}

export interface DungeonEnemy {
  NPCID: number;
  ArcheTypeID: number;
  Name: LocalizedText;
  IconPath: string | null;
  SpawnDeviceIDs?: number[];
  InherentAttributeID?: number | null;
  InherentAttributeSource?: string;
  InherentMissingReason?: string | null;
  ArmorID?: number | null;
  ArmorMissingReason?: string | null;
  Resistances?: Record<string, number>;
  ResistancesBp?: Record<string, number> | null;
  NormalResBp?: number | null;
  StunTime?: number | null;
  StunRecoverTime?: number | null;
  StunRecoverSpeed?: number | null;
  InherentParams?: Record<string, unknown> | null;
  Attributes?: DungeonEnemyAttributes;
}

export interface DungeonWaveDeviceMember {
  NPCID: number;
  ArcheTypeID: number;
  Count: number | null;
  CountKind?: string;
  Weight?: number | null;
  Order?: number;
  DelayTime?: number;
}

export interface DungeonWaveDevice {
  SpawnDeviceID: number;
  SpawnRule: 'Formation' | 'Sequence' | 'Random' | 'Unknown' | string;
  FormationType?: string;
  UseTimes: number;
  FirstCreateCount: number;
  SupplementCount: number;
  MaxSupplementTimes: number;
  RoundType?: string;
  HasSupplementRisk?: boolean;
  IsRandomPool?: boolean;
  TotalWeight?: number | null;
  FallbackUsed?: boolean;
  Members: DungeonWaveDeviceMember[];
}

export interface DungeonWaveNPC {
  NPCID: number;
  ArcheTypeID?: number;
  Count: number;
  CountConfirmed?: boolean;
  CountKind?: string;
  SpawnDeviceID: number;
  SpawnDeviceIDs?: number[];
  SpawnRules?: string[];
}

export interface DungeonWave {
  WaveIndex: number;
  SpawnRules?: string[];
  HasSupplementRisk?: boolean;
  Devices?: DungeonWaveDevice[];
  NPCs: DungeonWaveNPC[];
  ConfigMemberTotal?: number;
  TotalEnemies: number;
}

export interface DungeonBattleOk {
  BattleID: number;
  BattleFieldID?: number;
  BattleTargetKey?: number;
  BattleTarget?: LocalizedText;
  LimitTimeSec?: number;
  SpawnDeviceGroupKey?: string;
  MonsterLevelID?: number;
  AttributeID?: number;
  AttributeScale?: EnemyAttributeScale;
  StatsAvailable?: boolean;
  StatsCoverage?: {
    all_available: boolean;
    available_count: number;
    total_count: number;
  };
  Waves: DungeonWave[];
  Enemies: DungeonEnemy[];
  _error?: undefined;
}

export interface DungeonBattleError {
  BattleID: number;
  BattleFieldID?: number;
  _error: string;
}

export type DungeonBattle = DungeonBattleOk | DungeonBattleError;

export function isDungeonBattleError(battle: DungeonBattle): battle is DungeonBattleError {
  return typeof battle._error === 'string' && battle._error.length > 0;
}

export interface Dungeon {
  ID: number;
  DungeonGroupID?: number;
  DungeonTypeID?: number;
  Name: LocalizedText;
  Description: LocalizedText;
  RecommendLevel: number;
  Difficult: number;
  DifficultLabel: string;
  MonsterLevel: number;
  DangerLevel?: number | null;
  VitalityCost?: number | null;
  MultiReward?: number | null;
  RepeatSupport?: boolean | null;
  LimitRule?: DungeonLimitRule;
  RawDungeonTime?: number;
  DungeonTime: number;
  LimitTimeSec?: number;
  LimitTimeSource?: string | null;
  PerBattleLimitTimes?: number[];
  DungeonTimeSec: number;
  MapID: number;
  UnlockCondition: number;
  UnlockConditions?: DungeonUnlockConditions;
  Background: string | null;
  RewardShow: DungeonRewardPreview[];
  RewardDropID: number | number[];
  RewardDropIDs?: number[];
  FirstPassRewardDropIDs?: number[];
  RewardDrop: DungeonDropItem[];
  FirstPassRewards?: DungeonDropItem[];
  Rewards?: DungeonRewards;
  BattleIDs: number[];
  BattleTargets?: DungeonBattleTarget[];
  Enemies: DungeonBattle[];
}

export interface DungeonGroup {
  GroupID: number;
  Priority: number;
  GroupName: LocalizedText;
  GroupDesc: LocalizedText;
  /** 副本组列表立绘（行装整顿/手法积累/重案回顾 有 EnemyBust 敌人立绘，其余为空字符串） */
  ListIcon: string;
  TeleportPointID?: number | null;
  AutoUnlock?: boolean | null;
  GroupUnlockCondition?: DungeonUnlockEntry | null;
  Dungeons: Dungeon[];
}

export interface DungeonCategory {
  CatID: number;
  Priority: number;
  TabName: LocalizedText;
  TabDesc: LocalizedText;
  TabIcon: string | null;
  GroupIDs: number[];
  Groups: DungeonGroup[];
}

export interface DungeonStats {
  category_count: number;
  group_count: number;
  dungeon_count: number;
  battle_count: number;
  enemy_trace_ok: number;
  enemy_trace_fail: number;
  scaled_battle_count?: number;
  drop_trace_ok: number;
  drop_has_preview_count?: number;
  drop_has_detail_count?: number;
  drop_preview_only_count?: number;
  drop_conflict_dungeons?: number;
  drop_one_sided_preview_dungeons?: number;
  drop_one_sided_drop_dungeons?: number;
  drop_zero_odds_rows?: number;
  drop_cross_group_weighted_count?: number;
  drop_unresolved_item_rows?: number;
  drop_unresolved_item_ids_count?: number;
  drop_unresolved_item_dungeons_count?: number;
  enemy_stats_available?: boolean;
}

export interface DungeonData {
  _meta?: {
    schema_version: string;
    game_version?: string;
    generated_at: string;
    enemy_stats_available?: boolean;
    source_tables?: string[];
  };
  display_name: LocalizedText;
  stats: DungeonStats;
  Categories: DungeonCategory[];
}

export const dungeonData = loadWikiJson<DungeonData>('dungeons_wiki_data.json');

export const dungeonList = dungeonData.Categories.flatMap((cat) =>
  cat.Groups.flatMap((group) => group.Dungeons),
);

export interface DungeonContext {
  category: DungeonCategory;
  group: DungeonGroup;
  dungeon: Dungeon;
  tierIndex: number;
  prevInGroup: Dungeon | null;
  nextInGroup: Dungeon | null;
}

export const dungeonContextById = new Map<number, DungeonContext>();
export const dungeonGroupById = new Map<number, { category: DungeonCategory; group: DungeonGroup }>();

for (const category of dungeonData.Categories) {
  for (const group of category.Groups) {
    dungeonGroupById.set(group.GroupID, { category, group });
    group.Dungeons.forEach((dungeon, tierIndex) => {
      dungeonContextById.set(dungeon.ID, {
        category,
        group,
        dungeon,
        tierIndex,
        prevInGroup: tierIndex > 0 ? group.Dungeons[tierIndex - 1] : null,
        nextInGroup: tierIndex < group.Dungeons.length - 1 ? group.Dungeons[tierIndex + 1] : null,
      });
    });
  }
}

export function dungeonName(dungeon: Dungeon, lang: Locale): string {
  return textOf(dungeon.Name, lang) || `Dungeon ${dungeon.ID}`;
}

export function categoryName(category: DungeonCategory, lang: Locale): string {
  return textOf(category.TabName, lang) || `Category ${category.CatID}`;
}

export function groupName(group: DungeonGroup, lang: Locale): string {
  return textOf(group.GroupName, lang) || `Group ${group.GroupID}`;
}

export function rewardItemName(itemId: number, lang: Locale): string {
  const item = itemById.get(itemId);
  return textOf(item?.names, lang) || `Item ${itemId}`;
}

export function dungeonLimitTimeSec(dungeon: Dungeon): number {
  return dungeon.LimitTimeSec ?? dungeon.DungeonTimeSec ?? 0;
}

export function battleEnemyEntry(battle: DungeonBattleOk, npcId: number): DungeonEnemy | undefined {
  return (
    battle.Enemies.find((entry) => entry.NPCID === npcId) ??
    battle.Enemies.find((entry) => entry.ArcheTypeID === npcId)
  );
}

export function battleEnemyName(battle: DungeonBattleOk, npcId: number, lang: Locale): string {
  const enemy = battleEnemyEntry(battle, npcId);
  return enemy ? textOf(enemy.Name, lang) || `Enemy ${npcId}` : `Enemy ${npcId}`;
}

/** 优先按原型 ArcheTypeID 解析公开敌人页路由，仅在无实例映射记录时回退同号 npcId */
export function resolveBattleNpcRouteId(
  battle: DungeonBattleOk,
  npcId: number,
  explicitArcheTypeId?: number,
): number | null {
  const exactEntry = battle.Enemies.find((entry) => entry.NPCID === npcId);
  return resolveEnemyNpcRouteId(
    npcId,
    explicitArcheTypeId,
    exactEntry?.ArcheTypeID,
    enemyIds,
  );
}

const enemyIconById = new Map(enemyList.map((enemy) => [enemy.id, enemy.icon]));

export function dungeonEnemyIcon(enemy: DungeonEnemy): string | null {
  return enemyIconById.get(enemy.ArcheTypeID) ?? normalizeUeIcon(enemy.IconPath);
}

export function battleUniqueEnemies(battle: DungeonBattleOk): DungeonEnemy[] {
  const seen = new Set<number>();
  const result: DungeonEnemy[] = [];
  for (const enemy of battle.Enemies) {
    if (!seen.has(enemy.ArcheTypeID)) {
      seen.add(enemy.ArcheTypeID);
      result.push(enemy);
    }
  }
  return result;
}

export interface GroupedBattleEnemy {
  primary: DungeonEnemy;
  members: DungeonEnemy[];
  routeId: number | null;
  deviceIds: number[];
}

/**
 * B1 同名多实例折叠：按中文名、实际等级、完整 8 项 FinalStats、等分踉跄次数、展示固有特性
 * （体型/重型/常态减伤/晕眩三项/有效处决开关状态）与护甲抗性分组，不将纯编号 FA/IA 纳入分卡键。
 */
export function groupBattleEnemies(battle: DungeonBattleOk): GroupedBattleEnemy[] {
  return groupBattleEnemyEntries(battle.Enemies, (enemy) =>
    resolveBattleNpcRouteId(battle, enemy.NPCID, enemy.ArcheTypeID),
  );
}

/** 检测七项元素抗性是否全部一致（当前历练 294/294、深渊 56/56 均全为 10%） */
export function getUniformResistanceValue(resistances?: Record<string, number>): number | null {
  if (!resistances) return null;
  const values = Object.values(resistances);
  if (values.length === 0) return null;
  const first = values[0];
  return values.every((v) => v === first) ? first : null;
}

export const SCALE_STAT_ORDER: readonly ScaleStatKey[] = [
  'HP',
  'ATK',
  'DEF',
  'Tenacity',
  'MaxStun',
  'Stagger',
  'ResonanceRes',
  'ResonanceThreshold',
];

export interface FormattedScaleEntry {
  key: ScaleStatKey;
  bp: number;
  dir: 'up' | 'down' | 'normal';
}

export function extractAttributeScale(
  battleScale?: EnemyAttributeScale,
  enemyAttrs?: DungeonEnemy['Attributes'],
): EnemyAttributeScale {
  if (battleScale) return battleScale;
  const bp: Record<ScaleStatKey, number> = {
    HP: 10000,
    ATK: 10000,
    DEF: 10000,
    Tenacity: 10000,
    MaxStun: 10000,
    Stagger: 10000,
    ResonanceRes: 10000,
    ResonanceThreshold: 10000,
  };
  const factors: Record<ScaleStatKey, string> = {
    HP: '1.0000',
    ATK: '1.0000',
    DEF: '1.0000',
    Tenacity: '1.0000',
    MaxStun: '1.0000',
    Stagger: '1.0000',
    ResonanceRes: '1.0000',
    ResonanceThreshold: '1.0000',
  };
  for (const k of SCALE_STAT_ORDER) {
    const rawBp = enemyAttrs?.ScaleBasisPoints?.[k];
    if (typeof rawBp === 'number') {
      bp[k] = rawBp;
      factors[k] = (rawBp / 10000).toFixed(4);
    } else if (enemyAttrs?.ScaleFactors?.[k]) {
      const parsed = Math.round(Number(enemyAttrs.ScaleFactors[k]) * 10000);
      if (Number.isFinite(parsed)) {
        bp[k] = parsed;
        factors[k] = enemyAttrs.ScaleFactors[k]!;
      }
    }
  }
  const hasNonDefault = SCALE_STAT_ORDER.some((k) => bp[k] !== 10000);
  return {
    ScaleID: enemyAttrs?.ScaleID ?? 0,
    Source: enemyAttrs?.ScaleID ? 'battlefield' : 'default',
    SourceTable: null,
    HasNonDefault: hasNonDefault,
    BasisPoints: bp,
    Factors: factors,
  };
}

export function getScaleEntries(scale: EnemyAttributeScale): FormattedScaleEntry[] {
  return SCALE_STAT_ORDER.map((key) => {
    const bp = scale.BasisPoints?.[key] ?? 10000;
    const dir: 'up' | 'down' | 'normal' = bp > 10000 ? 'up' : bp < 10000 ? 'down' : 'normal';
    return { key, bp, dir };
  });
}

export function getNonDefaultScaleEntries(scale: EnemyAttributeScale): FormattedScaleEntry[] {
  return getScaleEntries(scale).filter((e) => e.dir !== 'normal');
}

export function formatScalePercent(bp: number, lang: Locale): string {
  return `${formatLocaleNumber(bp / 100, lang, 2)}%`;
}

/** 汇总单关首个非默认敌方倍率（用于列表卡片与六阶对比表提示） */
export function getDungeonPrimaryScaleBadges(dungeon: Dungeon): FormattedScaleEntry[] {
  for (const bat of dungeon.Enemies) {
    if (isDungeonBattleError(bat)) continue;
    const sc = extractAttributeScale(bat.AttributeScale, bat.Enemies[0]?.Attributes);
    if (sc.HasNonDefault) return getNonDefaultScaleEntries(sc);
  }
  return [];
}

export function formatDropCount(
  count: number | null | undefined,
  countText?: string | null,
  countUnknown?: boolean,
  lang: Locale = 'zh',
): string | undefined {
  if (countText != null && countText !== '' && countText !== '0') {
    return countText;
  }
  if (countUnknown || count == null || count <= 0) {
    return undefined;
  }
  return formatLocaleNumber(count, lang, 0);
}

export function formatDropOdds(odds: number | null | undefined, lang: Locale = 'zh'): string {
  if (odds == null) return '';
  return `${formatLocaleNumber(odds / 100, lang, 2)}%`;
}

export function isWeightedNormalizable(drop: DungeonDropItem): boolean {
  if (typeof drop.CanNormalizePercent === 'boolean') return drop.CanNormalizePercent;
  const gids = drop.GroupIDs ?? [];
  return gids.length <= 1 && Boolean(drop.TotalWeight && drop.TotalWeight > 0);
}

/**
 * 统一权重明细文本（A3 + B5）：
 * - 同组单物品可归一化（如 206023）：展示 `×2 (70% · 权重 7,000) / ×3 (30% · 权重 3,000)`
 * - 跨组不可归一化（如 206013）：隐藏未证实百分比，仅展示各原始记录的组号、数量与原始权重
 */
export function formatWeightedBreakdown(drop: DungeonDropItem, lang: Locale): string | null {
  if (!drop.Outcomes?.length) return null;
  const s = DUNGEON_STRINGS[lang];
  if (isWeightedNormalizable(drop) && drop.TotalWeight) {
    const denom = drop.GroupTotalWeight && drop.GroupTotalWeight > 0 ? drop.GroupTotalWeight : drop.TotalWeight;
    return drop.Outcomes.map((o) => {
      const pct = formatLocaleNumber((o.Weight * 100) / denom, lang, 1);
      const cnt = formatLocaleNumber(o.ItemCount, lang, 0);
      const wt = s.weightValueFmt.replace('{w}', formatLocaleNumber(o.Weight, lang, 0));
      return `×${cnt} (${pct}% · ${wt})`;
    }).join(' / ');
  }
  return drop.Outcomes.map((o) => {
    const cnt = formatLocaleNumber(o.ItemCount, lang, 0);
    const wt = s.weightValueFmt.replace('{w}', formatLocaleNumber(o.Weight, lang, 0));
    const grp = o.GroupID != null ? `${s.weightRowGroupFmt.replace('{g}', String(o.GroupID))} ` : '';
    return `${grp}×${cnt} (${wt})`;
  }).join(' / ');
}

export type DropDisplayKind = 'first_pass' | 'fixed' | 'probability' | 'weighted' | 'preview';

export interface FormattedDropCondition {
  kind: DropDisplayKind;
  itemId: number;
  rawCount: number | null;
  countText: string | undefined;
  countUnknown: boolean;
  odds: number | null;
  oddsText: string | null;
  canNormalizePercent: boolean;
  weightedItem?: DungeonDropItem;
  dropId?: number | null;
  groupId?: number | null;
  groupIds?: number[];
  rowId?: number | null;
  rowIds?: number[];
  sourceTable?: string;
  oneSidedPreviewOnly?: boolean;
  oneSidedDropOnly?: boolean;
}

export type RawAuditCategory = 'internal_box' | 'unresolved_id' | 'zero_odds';

export interface RawDropAuditRecord {
  category: RawAuditCategory;
  itemId: number;
  hasRoute: boolean;
  visibilityStatus: string;
  visibilityReason: string | null;
  rawCount: number | null;
  countText: string | undefined;
  odds: number | null;
  oddsText: string | null;
  dropId?: number | null;
  groupId?: number | null;
  rowId?: number | null;
  sourceTable?: string;
}

export interface DungeonRewardDisplay {
  dataStatus: 'detail' | 'preview_only';
  firstPass: FormattedDropCondition[];
  preview: FormattedDropCondition[];
  /** 主视图「掉落表参考」：仅保留可解析且非 needs_review / 非未收录编号的有效掉落 */
  activeDrops: FormattedDropCondition[];
  /** 统一折叠区「原始掉落记录与待核查」：内部掉落箱 + 未解析 818… 编号 + 0% 记录 */
  rawAuditInternalAndUnresolved: RawDropAuditRecord[];
  rawAuditZeroOdds: RawDropAuditRecord[];
  /** 保留兼容：所有 0% 原始条件 */
  zeroOdds: FormattedDropCondition[];
  conflicts: DungeonRewardConflict[];
  conflictByItemId: Map<number, DungeonRewardConflict>;
  oneSidedPreviewIds: Set<number>;
  oneSidedDropIds: Set<number>;
}

export function classifyDungeonDropTarget(itemId: number): {
  isMainDrop: boolean;
  auditCategory: 'internal_box' | 'unresolved_id' | null;
  hasRoute: boolean;
  visibilityStatus: string;
  visibilityReason: string | null;
} {
  const item = itemById.get(itemId);
  if (!item) {
    return {
      isMainDrop: false,
      auditCategory: 'unresolved_id',
      hasRoute: false,
      visibilityStatus: 'unresolved',
      visibilityReason: 'missing_from_item_table',
    };
  }
  const decision = classifyItemVisibility(item);
  if (decision.status === 'needs_review' || decision.status === 'id_only' || decision.status === 'excluded') {
    return {
      isMainDrop: false,
      auditCategory: 'internal_box',
      hasRoute: decision.status !== 'excluded',
      visibilityStatus: decision.status,
      visibilityReason: decision.reason,
    };
  }
  return {
    isMainDrop: true,
    auditCategory: null,
    hasRoute: true,
    visibilityStatus: decision.status,
    visibilityReason: decision.reason,
  };
}

/** 统一构造副本详情页与物品来源页共用的奖励展示结构（A1 / A2 / A3） */
export function getDungeonRewardDisplay(dungeon: Dungeon): DungeonRewardDisplay {
  const rw = dungeon.Rewards;
  const rawPreview = rw?.Preview ?? dungeon.RewardShow ?? [];
  const rawFirstPass = rw?.FirstPass ?? dungeon.FirstPassRewards ?? [];
  const rawFixed = rw?.Fixed ?? (dungeon.RewardDrop ?? []).filter((d) => d.Odds != null && d.Odds >= 10000);
  const rawProb =
    rw?.Probability ??
    (dungeon.RewardDrop ?? []).filter((d) => d.Odds != null && d.Odds > 0 && d.Odds < 10000);
  const rawWeighted =
    rw?.Weighted ?? (dungeon.RewardDrop ?? []).filter((d) => d.Odds == null && (d.CountText || d.ItemCount > 0));
  const rawZero = rw?.ZeroOdds ?? [];
  const conflicts = rw?.Conflicts ?? [];
  const conflictByItemId = new Map(conflicts.map((c) => [c.ItemID, c]));

  const hasAnyActiveTableRows = rawFixed.length + rawProb.length + rawWeighted.length > 0;
  const dataStatus: 'detail' | 'preview_only' = hasAnyActiveTableRows ? 'detail' : 'preview_only';

  const oneSidedPreviewIds = new Set<number>(
    (rw?.OneSidedPreviewOnly ?? []).map((x) => x.ItemID),
  );
  const oneSidedDropIds = new Set<number>((rw?.OneSidedDropOnly ?? []).map((x) => x.ItemID));

  const firstPass: FormattedDropCondition[] = rawFirstPass.map((d) => ({
    kind: 'first_pass',
    itemId: d.ItemID,
    rawCount: d.CountUnknown || d.ItemCount <= 0 ? null : d.ItemCount,
    countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
    countUnknown: Boolean(d.CountUnknown || d.ItemCount <= 0),
    odds: d.Odds,
    oddsText: d.Odds != null ? formatDropOdds(d.Odds) : null,
    canNormalizePercent: false,
    dropId: d.DropID,
    sourceTable: d.SourceTable,
  }));

  const preview: FormattedDropCondition[] = rawPreview.map((p) => ({
    kind: 'preview',
    itemId: p.ItemID,
    rawCount: p.CountUnknown || p.Count <= 0 ? null : p.Count,
    countText: formatDropCount(p.Count, null, p.CountUnknown),
    countUnknown: Boolean(p.CountUnknown || p.Count <= 0),
    odds: null,
    oddsText: null,
    canNormalizePercent: false,
    dropId: p.DropID,
    sourceTable: p.SourceTable,
    oneSidedPreviewOnly: oneSidedPreviewIds.has(p.ItemID),
  }));

  const activeDrops: FormattedDropCondition[] = [];
  const rawAuditInternalAndUnresolved: RawDropAuditRecord[] = [];

  const pushOrIsolate = (d: DungeonDropItem, kind: 'fixed' | 'probability' | 'weighted') => {
    const cls = classifyDungeonDropTarget(d.ItemID);
    const canNorm = kind === 'weighted' ? isWeightedNormalizable(d) : false;
    const effectiveCountText =
      kind === 'weighted' && !canNorm
        ? undefined
        : formatDropCount(d.ItemCount, d.CountText, d.CountUnknown);
    const effectiveOdds = kind === 'fixed' ? (d.Odds ?? 10000) : kind === 'probability' ? d.Odds : null;
    const effectiveOddsText = effectiveOdds != null ? formatDropOdds(effectiveOdds) : null;

    if (!cls.isMainDrop && cls.auditCategory) {
      rawAuditInternalAndUnresolved.push({
        category: cls.auditCategory,
        itemId: d.ItemID,
        hasRoute: cls.hasRoute,
        visibilityStatus: cls.visibilityStatus,
        visibilityReason: cls.visibilityReason,
        rawCount: d.CountUnknown || d.ItemCount <= 0 ? null : d.ItemCount,
        countText: effectiveCountText,
        odds: effectiveOdds,
        oddsText: effectiveOddsText,
        dropId: d.DropID,
        groupId: d.GroupID ?? (d.GroupIDs?.[0] ?? null),
        rowId: d.RowID ?? (d.RowIDs?.[0] ?? null),
        sourceTable: d.SourceTable,
      });
      return;
    }

    activeDrops.push({
      kind,
      itemId: d.ItemID,
      rawCount: d.CountUnknown || d.ItemCount <= 0 ? null : d.ItemCount,
      countText: effectiveCountText,
      countUnknown: Boolean(d.CountUnknown || d.ItemCount <= 0),
      odds: effectiveOdds,
      oddsText: effectiveOddsText,
      canNormalizePercent: canNorm,
      weightedItem: kind === 'weighted' ? d : undefined,
      dropId: d.DropID,
      groupId: d.GroupID,
      groupIds: d.GroupIDs,
      rowId: d.RowID,
      rowIds: d.RowIDs,
      sourceTable: d.SourceTable,
      oneSidedDropOnly: oneSidedDropIds.has(d.ItemID),
    });
  };

  for (const d of rawFixed) pushOrIsolate(d, 'fixed');
  for (const d of rawProb) pushOrIsolate(d, 'probability');
  for (const d of rawWeighted) pushOrIsolate(d, 'weighted');

  const zeroOdds: FormattedDropCondition[] = [];
  const rawAuditZeroOdds: RawDropAuditRecord[] = [];
  for (const d of rawZero) {
    const cls = classifyDungeonDropTarget(d.ItemID);
    const cntText = formatDropCount(d.ItemCount, d.CountText, d.CountUnknown);
    zeroOdds.push({
      kind: 'probability',
      itemId: d.ItemID,
      rawCount: d.CountUnknown || d.ItemCount <= 0 ? null : d.ItemCount,
      countText: cntText,
      countUnknown: Boolean(d.CountUnknown || d.ItemCount <= 0),
      odds: 0,
      oddsText: '0%',
      canNormalizePercent: false,
      dropId: d.DropID,
      groupId: d.GroupID,
      rowId: d.RowID,
      sourceTable: d.SourceTable,
    });
    rawAuditZeroOdds.push({
      category: 'zero_odds',
      itemId: d.ItemID,
      hasRoute: cls.hasRoute,
      visibilityStatus: cls.visibilityStatus,
      visibilityReason: cls.visibilityReason,
      rawCount: d.CountUnknown || d.ItemCount <= 0 ? null : d.ItemCount,
      countText: cntText,
      odds: 0,
      oddsText: '0%',
      dropId: d.DropID,
      groupId: d.GroupID,
      rowId: d.RowID,
      sourceTable: d.SourceTable,
    });
  }

  return {
    dataStatus,
    firstPass,
    preview,
    activeDrops,
    rawAuditInternalAndUnresolved,
    rawAuditZeroOdds,
    zeroOdds,
    conflicts,
    conflictByItemId,
    oneSidedPreviewIds,
    oneSidedDropIds,
  };
}

export interface ItemDungeonDropSource {
  dungeon: Dungeon;
  group: DungeonGroup;
  category: DungeonCategory;
  /** 'detail' = 有掉落表有效明细；'preview_only' = 仅预览；'zero_only' = 仅有 0% 记录 */
  tier: 'detail' | 'preview_only' | 'zero_only';
  /** 该副本对此物品的所有有效来源条件（保留多概率拆分、首通与冲突预览，含内部箱在物品核查页上的原始条件） */
  conditions: FormattedDropCondition[];
  /** 若该副本对本物品有 0% 掉落表条目（含纯 0% 与混合 0%），收纳于此 */
  zeroOddsConditions: FormattedDropCondition[];
  conflict: DungeonRewardConflict | null;
}

const itemToDungeonsMap = new Map<number, ItemDungeonDropSource[]>();

for (const cat of dungeonData.Categories) {
  for (const group of cat.Groups) {
    for (const dungeon of group.Dungeons) {
      const disp = getDungeonRewardDisplay(dungeon);
      const itemIds = new Set<number>();
      for (const c of disp.firstPass) itemIds.add(c.itemId);
      for (const c of disp.preview) itemIds.add(c.itemId);
      for (const c of disp.activeDrops) itemIds.add(c.itemId);
      for (const r of disp.rawAuditInternalAndUnresolved) itemIds.add(r.itemId);
      for (const c of disp.zeroOdds) itemIds.add(c.itemId);

      for (const itemId of itemIds) {
        const fp = disp.firstPass.filter((c) => c.itemId === itemId);
        const active = disp.activeDrops.filter((c) => c.itemId === itemId);
        // 内部箱自己的核查页（/items/81403001/ 等）仍需可追溯各关原始掉落条件（保留 100% + 25% 拆分）
        const rawInternalForItem: FormattedDropCondition[] = disp.rawAuditInternalAndUnresolved
          .filter((r) => r.itemId === itemId)
          .map((r) => ({
            kind: r.odds != null && r.odds >= 10000 ? 'fixed' : 'probability',
            itemId: r.itemId,
            rawCount: r.rawCount,
            countText: r.countText,
            countUnknown: r.rawCount == null,
            odds: r.odds,
            oddsText: r.oddsText,
            canNormalizePercent: false,
            dropId: r.dropId,
            groupId: r.groupId,
            rowId: r.rowId,
            sourceTable: r.sourceTable,
          }));
        const prev = disp.preview.filter((c) => c.itemId === itemId);
        const zeros = disp.zeroOdds.filter((c) => c.itemId === itemId);
        const conflict = disp.conflictByItemId.get(itemId) ?? null;

        const detailConds: FormattedDropCondition[] = [...fp, ...active, ...rawInternalForItem];
        const conditions: FormattedDropCondition[] = [...detailConds];
        if ((conditions.length === 0 || conflict != null) && prev.length > 0) {
          conditions.push(...prev);
        }

        const tier: ItemDungeonDropSource['tier'] =
          detailConds.length > 0 ? 'detail' : prev.length > 0 ? 'preview_only' : 'zero_only';

        if (conditions.length > 0 || zeros.length > 0) {
          const list = itemToDungeonsMap.get(itemId) ?? [];
          list.push({
            dungeon,
            group,
            category: cat,
            tier,
            conditions,
            zeroOddsConditions: zeros,
            conflict,
          });
          itemToDungeonsMap.set(itemId, list);
        }
      }
    }
  }
}

export function dungeonsDroppingItem(itemId: number): ItemDungeonDropSource[] {
  return itemToDungeonsMap.get(itemId) ?? [];
}

// ---------- C1 跨模块反查索引 ----------

export interface SuitDungeonGroupRef {
  category: DungeonCategory;
  group: DungeonGroup;
  minDangerLevel: number | null;
  maxDangerLevel: number | null;
  vitalityCost: number | null;
}

const existingSuitIds = new Set(equipmentSuits.map((s) => s.SuitID));
const suitToDungeonGroupsMap = new Map<number, SuitDungeonGroupRef[]>();

for (const cat of dungeonData.Categories) {
  for (const group of cat.Groups) {
    const suitIdsInGroup = new Set<number>();
    for (const dun of group.Dungeons) {
      for (const rw of dun.RewardShow) {
        if (rw.ItemID >= 72010000 && rw.ItemID < 72070000) {
          const sid = rw.ItemID % 100;
          if (existingSuitIds.has(sid)) suitIdsInGroup.add(sid);
        }
      }
    }
    if (suitIdsInGroup.size === 0) continue;
    const dls = group.Dungeons.map((d) => d.DangerLevel).filter((v): v is number => v != null);
    const ref: SuitDungeonGroupRef = {
      category: cat,
      group,
      minDangerLevel: dls.length ? Math.min(...dls) : null,
      maxDangerLevel: dls.length ? Math.max(...dls) : null,
      vitalityCost: group.Dungeons[0]?.VitalityCost ?? null,
    };
    for (const sid of suitIdsInGroup) {
      const list = suitToDungeonGroupsMap.get(sid) ?? [];
      list.push(ref);
      suitToDungeonGroupsMap.set(sid, list);
    }
  }
}

/** C1：获取全部 16 套行装套装（1–16）对应的行装整顿历练组（预览） */
export function dungeonGroupsBySuitId(suitId: number): SuitDungeonGroupRef[] {
  return suitToDungeonGroupsMap.get(suitId) ?? [];
}

export interface EnemyDungeonAppearance {
  category: DungeonCategory;
  group: DungeonGroup;
  dungeons: Dungeon[];
  tierLabels: string[];
}

const enemyToDungeonAppearancesMap = new Map<number, EnemyDungeonAppearance[]>();

for (const cat of dungeonData.Categories) {
  for (const group of cat.Groups) {
    const archToDungeons = new Map<number, Dungeon[]>();
    for (const dun of group.Dungeons) {
      const archSet = new Set<number>();
      for (const battle of dun.Enemies) {
        if (isDungeonBattleError(battle)) continue;
        for (const enemy of battle.Enemies) {
          if (enemyIds.has(enemy.ArcheTypeID)) {
            archSet.add(enemy.ArcheTypeID);
          }
        }
      }
      for (const aid of archSet) {
        const list = archToDungeons.get(aid) ?? [];
        list.push(dun);
        archToDungeons.set(aid, list);
      }
    }
    for (const [aid, duns] of archToDungeons.entries()) {
      const list = enemyToDungeonAppearancesMap.get(aid) ?? [];
      list.push({
        category: cat,
        group,
        dungeons: duns,
        tierLabels: duns.map((d) => d.DifficultLabel).filter(Boolean),
      });
      enemyToDungeonAppearancesMap.set(aid, list);
    }
  }
}

/** C1：获取公开敌人（按原型 ArcheTypeID）出现的历练副本组清单 */
export function dungeonAppearancesByEnemyId(enemyId: number): EnemyDungeonAppearance[] {
  return enemyToDungeonAppearancesMap.get(enemyId) ?? [];
}

/** C1：物品自然语言来源（AccessPathID）核验后的历练组映射 */
export function verifiedDungeonGroupForItemSource(sourceId: number): number | null {
  const gid = ITEM_SOURCE_TO_DUNGEON_GROUP[sourceId];
  if (gid != null && dungeonGroupById.has(gid)) return gid;
  return null;
}
