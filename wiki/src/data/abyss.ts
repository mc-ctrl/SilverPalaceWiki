import type { Locale } from './i18n';
import { loadWikiJson, normalizeUeIcon, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import { enemies as enemyList, enemyIds } from './enemies';
import type { DungeonWaveDevice, EnemyAttributeScale, ScaleStatKey } from './dungeons';
import {
  extractAttributeScale,
  formatScalePercent,
  getNonDefaultScaleEntries,
  getScaleEntries,
  getUniformResistanceValue,
} from './dungeons';

export {
  textOf,
  extractAttributeScale,
  formatScalePercent,
  getNonDefaultScaleEntries,
  getScaleEntries,
  getUniformResistanceValue,
};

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
  ArcheTypeID?: number;
  Count: number;
  CountConfirmed?: boolean;
  CountKind?: string;
  SpawnDeviceID: number;
  SpawnDeviceIDs?: number[];
  SpawnRules?: string[];
}

export interface AbyssWave {
  WaveIndex: number;
  SpawnRules?: string[];
  HasSupplementRisk?: boolean;
  Devices?: DungeonWaveDevice[];
  NPCs: AbyssWaveNPC[];
  ConfigMemberTotal?: number;
  TotalEnemies: number;
}

export interface AbyssEnemy {
  NPCID: number;
  ArcheTypeID: number;
  Name: LocalizedText;
  IconPath: string | null;
  SpawnDeviceIDs?: number[];
  Resistances?: Record<string, number>;
  Attributes?: {
    stats_available?: boolean;
    Level: number;
    ScaleID?: number;
    ScaleBasisPoints?: Partial<Record<ScaleStatKey, number>>;
    ScaleFactors?: Partial<Record<ScaleStatKey, string>>;
    FinalStats: Record<string, number>;
  };
}

export interface AbyssEnemyDataOk {
  BattleID?: number;
  BattleFieldID?: number;
  AttributeID?: number;
  AttributeScale?: EnemyAttributeScale;
  SpawnDeviceGroupKey?: string;
  Waves: AbyssWave[];
  Enemies: AbyssEnemy[];
  _error?: undefined;
}

export interface AbyssEnemyDataError {
  _error: string;
}

export type AbyssEnemyData = AbyssEnemyDataOk | AbyssEnemyDataError;

export function isAbyssEnemyDataError(
  data: AbyssEnemyData | undefined | null,
): data is AbyssEnemyDataError | undefined | null {
  return !data || (typeof data._error === 'string' && data._error.length > 0);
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
  EnemyData?: AbyssEnemyData;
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
  _meta?: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number | boolean>;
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

export function roomEnemyEntry(room: AbyssRoom, npcId: number): AbyssEnemy | undefined {
  if (isAbyssEnemyDataError(room.EnemyData)) return undefined;
  return (
    room.EnemyData.Enemies.find((entry) => entry.NPCID === npcId) ??
    room.EnemyData.Enemies.find((entry) => entry.ArcheTypeID === npcId)
  );
}

export function roomEnemyName(room: AbyssRoom, npcId: number, lang: Locale): string {
  const enemy = roomEnemyEntry(room, npcId);
  return enemy ? textOf(enemy.Name, lang) || `Enemy ${npcId}` : `Enemy ${npcId}`;
}

/** 解析深渊波次敌怪的公开敌人原型路由 ID（补齐全部 16 条缺失链接） */
export function resolveAbyssNpcRouteId(
  room: AbyssRoom,
  npcId: number,
  explicitArcheTypeId?: number,
): number | null {
  if (enemyIds.has(npcId)) return npcId;
  if (explicitArcheTypeId != null && enemyIds.has(explicitArcheTypeId)) return explicitArcheTypeId;
  const entry = roomEnemyEntry(room, npcId);
  if (entry && enemyIds.has(entry.ArcheTypeID)) return entry.ArcheTypeID;
  return null;
}

const enemyIconById = new Map(enemyList.map((enemy) => [enemy.id, enemy.icon]));

export function abyssEnemyIcon(enemy: AbyssEnemy): string | null {
  return enemyIconById.get(enemy.ArcheTypeID) ?? normalizeUeIcon(enemy.IconPath);
}

export function roomUniqueEnemies(room: AbyssRoom): AbyssEnemy[] {
  if (isAbyssEnemyDataError(room.EnemyData)) return [];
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

export interface GroupedAbyssEnemy {
  primary: AbyssEnemy;
  members: AbyssEnemy[];
  routeId: number | null;
  deviceIds: number[];
}

export function groupRoomEnemies(room: AbyssRoom): GroupedAbyssEnemy[] {
  if (isAbyssEnemyDataError(room.EnemyData)) return [];
  const byKey = new Map<string, GroupedAbyssEnemy>();
  const ordered: GroupedAbyssEnemy[] = [];

  for (const enemy of room.EnemyData.Enemies) {
    const zhName = textOf(enemy.Name, 'zh') || `Enemy ${enemy.NPCID}`;
    const lv = enemy.Attributes?.Level ?? '';
    const statsSig =
      enemy.Attributes?.stats_available === false
        ? 'na'
        : JSON.stringify(enemy.Attributes?.FinalStats ?? {});
    const resSig = JSON.stringify(
      Object.entries(enemy.Resistances ?? {}).sort((a, b) => a[0].localeCompare(b[0])),
    );
    const sig = `${zhName}|${lv}|${statsSig}|${resSig}`;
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
      const grp: GroupedAbyssEnemy = {
        primary: enemy,
        members: [enemy],
        routeId: resolveAbyssNpcRouteId(room, enemy.NPCID, enemy.ArcheTypeID),
        deviceIds: [...devIds],
      };
      byKey.set(sig, grp);
      ordered.push(grp);
    }
  }
  return ordered;
}
