import type { Locale } from './i18n';
import { loadWikiJson, normalizeUeIcon, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import { enemies as enemyList } from './enemies';

export { textOf };

export interface AbyssReward {
  ItemID: number;
  Count: number;
}

export interface AbyssStarReward {
  StarsRequired: number;
  Rewards: AbyssReward[];
}

export interface AbyssTargetTask {
  TaskID: number;
  TaskType: number;
  CostTimeSec: number;
  DescKey: number;
  Description: LocalizedText;
}

export interface AbyssBuff {
  Key: number;
  Text: LocalizedText;
}

export interface AbyssWaveNPC {
  NPCID: number;
  Count: number;
  SpawnDeviceID: number;
}

export interface AbyssWave {
  WaveIndex: number;
  NPCs: AbyssWaveNPC[];
  TotalEnemies: number;
}

export interface AbyssEnemy {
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

export interface AbyssRoom {
  RoomID: number;
  BattleID: number;
  AffixID: number;
  AttributeID: number;
  MonsterLevelID: number;
  HP: number;
  Energy: number;
  SwitchSkill: number;
  BossPreview: number[];
  EnemyData: {
    Waves: AbyssWave[];
    Enemies: AbyssEnemy[];
  };
}

export interface AbyssLayer {
  LayerIndex: number;
  SerialID: number;
  LayerIcon: string | null;
  MapID: number;
  DungeonTimeMs: number;
  DungeonTimeSec: number;
  TimeLimitSec?: number;
  BuffDesc: AbyssBuff[];
  ShowSpotLight: number;
  Rooms: AbyssRoom[];
  TargetTasks: AbyssTargetTask[];
  TaskCount: number;
}

export interface Abyss {
  ID: number;
  Type: string;
  Name: LocalizedText;
  Description: LocalizedText;
  Icon: string | null;
  Background: string | null;
  StarRewards: AbyssStarReward[];
  TotalStarsPossible: number;
  SystemJumpID: number;
  UnlockCondition: number;
  StartTime: string | null;
  EndTime: string | null;
  Layers: AbyssLayer[];
}

export interface AbyssTab {
  TabID: number;
  TabName: LocalizedText;
  TabDescription: LocalizedText;
  TabIcon: string | null;
  Priority: number;
  AbyssIDs: number[];
  Abysses: Abyss[];
}

export interface AbyssData {
  display_name: LocalizedText;
  stats: Record<string, number>;
  Tabs: AbyssTab[];
}

export const abyssData = loadWikiJson<AbyssData>('abyss_wiki_data.json');

export const abyssList = [...(abyssData.Tabs[0]?.Abysses ?? [])].sort((a, b) => a.ID - b.ID);

export function abyssName(abyss: Abyss, lang: Locale): string {
  return textOf(abyss.Name, lang) || `Abyss ${abyss.ID}`;
}

export function rewardItemName(itemId: number, lang: Locale): string {
  const item = itemById.get(itemId);
  return textOf(item?.names, lang) || `Item ${itemId}`;
}

export function roomEnemyName(room: AbyssRoom, npcId: number, lang: Locale): string {
  const enemy = room.EnemyData.Enemies.find(
    (entry) => entry.ArcheTypeID === npcId || entry.NPCID === npcId,
  );
  return enemy ? textOf(enemy.Name, lang) || `Enemy ${npcId}` : `Enemy ${npcId}`;
}

const enemyIconById = new Map(enemyList.map((enemy) => [enemy.id, enemy.icon]));

export function abyssEnemyIcon(enemy: AbyssEnemy): string | null {
  return enemyIconById.get(enemy.ArcheTypeID) ?? normalizeUeIcon(enemy.IconPath);
}

export function roomUniqueEnemies(room: AbyssRoom): AbyssEnemy[] {
  const seen = new Set<number>();
  const result: AbyssEnemy[] = [];
  for (const enemy of room.EnemyData.Enemies) {
    if (!seen.has(enemy.ArcheTypeID)) {
      seen.add(enemy.ArcheTypeID);
      result.push(enemy);
    }
  }
  return result;
}
