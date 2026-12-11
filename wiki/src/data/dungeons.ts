import type { Locale } from './i18n';
import { loadWikiJson, normalizeUeIcon, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import { enemies as enemyList } from './enemies';

export { textOf };

export interface DungeonRewardPreview {
  ItemID: number;
  Count: number;
}

export interface DungeonDropItem {
  ItemID: number;
  ItemCount: number;
  Odds: number | null;
  /** Weight 行（互斥备选）整合后的数量文本，如 "1–2"；Odds 行整合后为 null */
  CountText?: string | null;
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
  RewardDropID: number;
  RewardDrop: DungeonDropItem[];
  FirstPassRewards?: DungeonDropItem[];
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

export interface ItemDungeonDropSource {
  dungeon: Dungeon;
  group: DungeonGroup;
  category: DungeonCategory;
  countText: string | null;
  odds: number | null;
  isFirstReward: boolean;
}

const itemToDungeonsMap = new Map<number, ItemDungeonDropSource[]>();

for (const cat of dungeonData.Categories) {
  for (const group of cat.Groups) {
    for (const dungeon of group.Dungeons) {
      for (const drop of dungeon.RewardDrop ?? []) {
        const list = itemToDungeonsMap.get(drop.ItemID) ?? [];
        list.push({
          dungeon,
          group,
          category: cat,
          countText: drop.CountText ?? (drop.ItemCount > 1 ? String(drop.ItemCount) : null),
          odds: drop.Odds,
          isFirstReward: false,
        });
        itemToDungeonsMap.set(drop.ItemID, list);
      }
      for (const show of dungeon.RewardShow ?? []) {
        const list = itemToDungeonsMap.get(show.ItemID) ?? [];
        if (!list.some((s) => s.dungeon.ID === dungeon.ID)) {
          list.push({
            dungeon,
            group,
            category: cat,
            countText: String(show.Count),
            odds: null,
            isFirstReward: true,
          });
          itemToDungeonsMap.set(show.ItemID, list);
        }
      }
    }
  }
}

export function dungeonsDroppingItem(itemId: number): ItemDungeonDropSource[] {
  return itemToDungeonsMap.get(itemId) ?? [];
}
