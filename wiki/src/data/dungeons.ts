import type { Locale } from './i18n';
import { loadWikiJson, normalizeUeIcon, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import { enemies as enemyList } from './enemies';

export { textOf };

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
  ItemID: number;
  ItemCount: number;
  CountUnknown?: boolean;
  Odds: number | null;
  /** Weight 行（互斥备选）整合后的数量文本，如 "15–16"；Odds 行整合后为 null */
  CountText?: string | null;
  DropID?: number | null;
  GroupID?: number | null;
  GroupIDs?: number[];
  RowID?: number | null;
  RowIDs?: number[];
  MinCount?: number;
  MaxCount?: number;
  TotalWeight?: number;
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

export interface DungeonRewards {
  Preview: DungeonRewardPreview[];
  Fixed: DungeonDropItem[];
  Probability: DungeonDropItem[];
  Weighted: DungeonDropItem[];
  ZeroOdds: DungeonDropItem[];
  FirstPass: DungeonDropItem[];
  Conflicts: DungeonRewardConflict[];
  RawDropRows?: Array<Record<string, unknown>>;
}

export interface DungeonEnemy {
  NPCID: number;
  ArcheTypeID: number;
  Name: LocalizedText;
  IconPath: string | null;
  Resistances?: Record<string, number>;
  Attributes?: {
    stats_available?: boolean;
    Level: number;
    FinalStats: Record<string, number>;
  };
}

export interface DungeonWaveNPC {
  NPCID: number;
  Count: number;
  SpawnDeviceID: number;
}

export interface DungeonWave {
  WaveIndex: number;
  NPCs: DungeonWaveNPC[];
  TotalEnemies: number;
}

export interface DungeonBattle {
  BattleID: number;
  SpawnDeviceGroupKey?: string;
  MonsterLevelID?: number;
  AttributeID?: number;
  Waves: DungeonWave[];
  Enemies: DungeonEnemy[];
  _error?: string;
}

export interface Dungeon {
  ID: number;
  Name: LocalizedText;
  Description: LocalizedText;
  RecommendLevel: number;
  Difficult: number;
  DifficultLabel: string;
  MonsterLevel: number;
  DungeonTime: number;
  DungeonTimeSec: number;
  MapID: number;
  UnlockCondition: number;
  Background: string | null;
  RewardShow: DungeonRewardPreview[];
  RewardDropID: number | number[];
  RewardDropIDs?: number[];
  FirstPassRewardDropIDs?: number[];
  RewardDrop: DungeonDropItem[];
  FirstPassRewards?: DungeonDropItem[];
  Rewards?: DungeonRewards;
  BattleIDs: number[];
  Enemies: DungeonBattle[];
}

export interface DungeonGroup {
  GroupID: number;
  Priority: number;
  GroupName: LocalizedText;
  GroupDesc: LocalizedText;
  /** 副本组列表立绘（行装整顿/手法积累/重案回顾 有 EnemyBust 敌人立绘，其余为空字符串） */
  ListIcon: string;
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

export interface DungeonData {
  _meta?: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number>;
  Categories: DungeonCategory[];
}

export const dungeonData = loadWikiJson<DungeonData>('dungeons_wiki_data.json');

export const dungeonList = dungeonData.Categories.flatMap((cat) =>
  cat.Groups.flatMap((group) => group.Dungeons),
);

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

export function battleEnemyName(battle: DungeonBattle, npcId: number, lang: Locale): string {
  const enemy = battle.Enemies.find(
    (entry) => entry.ArcheTypeID === npcId || entry.NPCID === npcId,
  );
  return enemy ? textOf(enemy.Name, lang) || `Enemy ${npcId}` : `Enemy ${npcId}`;
}

const enemyIconById = new Map(enemyList.map((enemy) => [enemy.id, enemy.icon]));

export function dungeonEnemyIcon(enemy: DungeonEnemy): string | null {
  return enemyIconById.get(enemy.ArcheTypeID) ?? normalizeUeIcon(enemy.IconPath);
}

export function battleUniqueEnemies(battle: DungeonBattle): DungeonEnemy[] {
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

const dropNumFmt = new Intl.NumberFormat('zh-CN');

export function formatDropCount(
  count: number | null | undefined,
  countText?: string | null,
  countUnknown?: boolean,
): string | undefined {
  if (countText != null && countText !== '' && countText !== '0') {
    return countText;
  }
  if (countUnknown || count == null || count <= 0) {
    return undefined;
  }
  return dropNumFmt.format(count);
}

export function formatDropOdds(odds: number | null | undefined): string {
  if (odds == null) return '';
  return `${dropNumFmt.format(odds / 100)}%`;
}

export function formatWeightedDetail(drop: DungeonDropItem): string | null {
  if (!drop.Outcomes?.length || !drop.TotalWeight) return null;
  return drop.Outcomes.map((o) => {
    const pct = dropNumFmt.format((o.Weight * 100) / drop.TotalWeight!);
    return `×${dropNumFmt.format(o.ItemCount)} (${pct}%)`;
  }).join(' / ');
}

export type DropDisplayKind = 'first_pass' | 'fixed' | 'probability' | 'weighted' | 'preview';

export interface FormattedDropCondition {
  kind: DropDisplayKind;
  itemId: number;
  countText: string | undefined;
  odds: number | null;
  oddsText: string | null;
  weightDetail: string | null;
  sourceTable?: string;
}

export interface DungeonRewardDisplay {
  firstPass: FormattedDropCondition[];
  preview: FormattedDropCondition[];
  activeDrops: FormattedDropCondition[];
  zeroOdds: FormattedDropCondition[];
  conflicts: DungeonRewardConflict[];
  conflictByItemId: Map<number, DungeonRewardConflict>;
}

/** 统一构造副本详情页与物品来源页共用的奖励展示结构 */
export function getDungeonRewardDisplay(dungeon: Dungeon): DungeonRewardDisplay {
  const rw = dungeon.Rewards;
  const rawPreview = rw?.Preview ?? dungeon.RewardShow ?? [];
  const rawFirstPass = rw?.FirstPass ?? dungeon.FirstPassRewards ?? [];
  const rawFixed = rw?.Fixed ?? (dungeon.RewardDrop ?? []).filter((d) => d.Odds != null && d.Odds >= 10000);
  const rawProb = rw?.Probability ?? (dungeon.RewardDrop ?? []).filter((d) => d.Odds != null && d.Odds > 0 && d.Odds < 10000);
  const rawWeighted = rw?.Weighted ?? (dungeon.RewardDrop ?? []).filter((d) => d.Odds == null && (d.CountText || d.ItemCount > 0));
  const rawZero = rw?.ZeroOdds ?? [];
  const conflicts = rw?.Conflicts ?? [];
  const conflictByItemId = new Map(conflicts.map((c) => [c.ItemID, c]));

  const firstPass: FormattedDropCondition[] = rawFirstPass.map((d) => ({
    kind: 'first_pass',
    itemId: d.ItemID,
    countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
    odds: d.Odds,
    oddsText: null,
    weightDetail: null,
    sourceTable: d.SourceTable,
  }));

  const preview: FormattedDropCondition[] = rawPreview.map((p) => ({
    kind: 'preview',
    itemId: p.ItemID,
    countText: formatDropCount(p.Count, null, p.CountUnknown),
    odds: null,
    oddsText: null,
    weightDetail: null,
    sourceTable: p.SourceTable,
  }));

  const activeDrops: FormattedDropCondition[] = [
    ...rawFixed.map((d): FormattedDropCondition => ({
      kind: 'fixed',
      itemId: d.ItemID,
      countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
      odds: d.Odds ?? 10000,
      oddsText: formatDropOdds(d.Odds ?? 10000),
      weightDetail: null,
      sourceTable: d.SourceTable,
    })),
    ...rawProb.map((d): FormattedDropCondition => ({
      kind: 'probability',
      itemId: d.ItemID,
      countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
      odds: d.Odds,
      oddsText: formatDropOdds(d.Odds),
      weightDetail: null,
      sourceTable: d.SourceTable,
    })),
    ...rawWeighted.map((d): FormattedDropCondition => ({
      kind: 'weighted',
      itemId: d.ItemID,
      countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
      odds: null,
      oddsText: null,
      weightDetail: formatWeightedDetail(d),
      sourceTable: d.SourceTable,
    })),
  ];

  const zeroOdds: FormattedDropCondition[] = rawZero.map((d) => ({
    kind: 'probability',
    itemId: d.ItemID,
    countText: formatDropCount(d.ItemCount, d.CountText, d.CountUnknown),
    odds: 0,
    oddsText: '0%',
    weightDetail: null,
    sourceTable: d.SourceTable,
  }));

  return {
    firstPass,
    preview,
    activeDrops,
    zeroOdds,
    conflicts,
    conflictByItemId,
  };
}

export interface ItemDungeonDropSource {
  dungeon: Dungeon;
  group: DungeonGroup;
  category: DungeonCategory;
  /** 该副本对此物品的所有有效来源条件（保留多概率拆分、首通与冲突预览） */
  conditions: FormattedDropCondition[];
  /** 若该副本对本物品仅有 0% 掉落表条目，则单独收纳于此 */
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
      for (const c of disp.zeroOdds) itemIds.add(c.itemId);

      for (const itemId of itemIds) {
        const fp = disp.firstPass.filter((c) => c.itemId === itemId);
        const active = disp.activeDrops.filter((c) => c.itemId === itemId);
        const prev = disp.preview.filter((c) => c.itemId === itemId);
        const zeros = disp.zeroOdds.filter((c) => c.itemId === itemId);
        const conflict = disp.conflictByItemId.get(itemId) ?? null;

        const conditions: FormattedDropCondition[] = [...fp, ...active];
        // 仅出现在预览中，或预览与掉落表正数冲突时，保留预览条件以便玩家两端对照
        if ((conditions.length === 0 || conflict != null) && prev.length > 0) {
          conditions.push(...prev);
        }

        if (conditions.length > 0 || zeros.length > 0) {
          const list = itemToDungeonsMap.get(itemId) ?? [];
          list.push({
            dungeon,
            group,
            category: cat,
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
