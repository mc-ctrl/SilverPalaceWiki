import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import type { EnemyMovesIndexData, EnemyMovesIndexEntry } from './enemyMoves';
import {
  deriveEnemyStatsAtLevel,
  type DerivedEnemyStats,
  type EnemyBaseStats,
  type EnemyGrowthPoint,
} from './enemyStats';

export { textOf };
export type { DerivedEnemyStats, EnemyBaseStats, EnemyGrowthPoint };

export interface EnemyStats extends EnemyBaseStats {}

export interface EnemyExecuteSwitchData {
  archetype_allow_execute: boolean | null;
  archetype_execute_id_raw: number | null;
  mia_execute_id_init: number | null;
  instance_execute_id_override: number | null;
  effective_execute_switch_value: number | null;
  execute_switch_source: string;
  execute_switch_status: 'open' | 'closed' | 'unknown';
}

export interface EnemyInherentParamsData {
  inherent_attribute_id: number | null;
  inherent_attribute_source: string;
  inherent_missing_reason: string | null;
  stun_time_ms: number | null;
  stun_recover_time_ms: number | null;
  stun_recover_speed_rate_bp: number | null;
  monster_size_bp: number | null;
  monster_size_level: number | null;
  is_heavy: boolean | null;
  is_boss: boolean | null;
  un_stun_dam_sub_rate_bp: number | null;
  execute_switch: EnemyExecuteSwitchData;
  enter_stun_regain_pursuit_bp: number | null;
  deadly_regain_pursuit_bp: number | null;
  static_weaken_duration_ms: number | null;
}

export interface EnemyNpcLevelOverride {
  level_id: number;
  level: number | null;
  ambiguous_reason: string | null;
}

export interface EnemyInstanceOverride {
  npc_id: number;
  fight_attribute_override: number | null;
  inherent_attribute_override: number | null;
  execute_id_override: number | null;
  execute_switch_status: 'open' | 'closed' | 'unknown';
  level_id_override: number | null;
  resolved_level: number | null;
  level_ambiguous_reason: string | null;
}

export interface EnemyVariant {
  variant_key: string;
  npc_ids: number[];
  npc_level_overrides: Record<string, EnemyNpcLevelOverride>;
  npc_execute_overrides?: Record<string, number>;
  fight_attribute_id: number | null;
  inherent_attribute_id: number | null;
  inherent_missing_reason: string | null;
  execute_switch: EnemyExecuteSwitchData;
  has_base_stats: boolean;
  growth_id: number;
  base_stats: EnemyBaseStats | null;
  stagger_trigger_count: number | null;
  armor_id: number | null;
  armor_missing_reason: string | null;
  resistances: Record<string, number>;
  resistances_bp: Record<string, number> | null;
  normal_res_bp: number | null;
  stun_params: {
    StunTime: number | null;
    StunRecoverTime: number | null;
    StunRecoverSpeed: number | null;
  };
  inherent_params: EnemyInherentParamsData;
  missing_reason: string | null;
}

export interface Enemy {
  id: number;
  names: LocalizedText;
  name_key: number;
  descriptions?: LocalizedText;
  monster_type: string;
  exterior_id: number;
  icon: string | null;
  has_base_stats: boolean;
  fight_attribute_id?: number | null;
  inherent_attribute_id?: number | null;
  inherent_missing_reason?: string | null;
  armor_id?: number | null;
  armor_missing_reason?: string | null;
  growth_id: number;
  base_stats: EnemyBaseStats | null;
  stagger_trigger_count?: number | null;
  stat_icons: Record<string, string>;
  resistances: Record<string, number>;
  resistances_bp?: Record<string, number> | null;
  normal_res_bp?: number | null;
  resistance_icons: Record<string, string>;
  stun_params: {
    StunTime: number | null;
    StunRecoverTime: number | null;
    StunRecoverSpeed: number | null;
  };
  inherent_params?: EnemyInherentParamsData | null;
  missing_reason?: string | null;
  instance_overrides?: EnemyInstanceOverride[];
  variants?: EnemyVariant[];
  valid_variant_count?: number;
}

export interface EnemiesData {
  _meta: {
    schema_version: string;
    generated_at: string;
  };
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  growth_tables?: Record<string, EnemyGrowthPoint[]>;
  enemies: Enemy[];
}

export const enemiesData = loadWikiJson<EnemiesData>('enemies.json');

/** 清理：无名称/无图标/临时怪物名称（含 Ext_ 占位名）的敌人不加载 */
export const enemies = enemiesData.enemies
  .filter((enemy) => {
    const name = enemy.names?.zh?.trim() || '';
    if (!name || !enemy.icon) return false;
    if (name === '临时怪物名称') return false;
    if (name.startsWith('Ext_')) return false;
    return true;
  })
  .sort((a, b) => a.id - b.id);

export const enemyIds = new Set(enemies.map((enemy) => enemy.id));

export interface ElementDef {
  id: number;
  names: LocalizedText;
}

const charactersData = loadWikiJson<{ elements: ElementDef[] }>('characters.json');

const elementByZh = new Map<string, LocalizedText>();
for (const element of charactersData.elements) {
  elementByZh.set(element.names.zh, element.names);
}

export function resistanceName(zhKey: string, lang: Locale): string {
  return elementByZh.get(zhKey)?.[lang]?.trim() || zhKey;
}

export function enemyName(enemy: Enemy, lang: Locale): string {
  return textOf(enemy.names, lang) || `Enemy ${enemy.id}`;
}

const MONSTER_TYPE_RARITY: Record<string, number> = {
  Normal: 1,
  Elite: 2,
  SBoss: 3,
  Boss: 4,
  TBoss: 5,
};

/** 敌人类型 -> 稀有度（Normal 1 / Elite 2 / SBoss 3 / Boss 4 / TBoss 5，其他按 1） */
export function monsterTypeRarity(type: string): number {
  return MONSTER_TYPE_RARITY[type] ?? 1;
}

export function enemyRarity(enemy: Enemy): number {
  return monsterTypeRarity(enemy.monster_type);
}

export function monsterTypes(): string[] {
  const seen = new Set<string>();
  for (const enemy of enemies) seen.add(enemy.monster_type);
  return [...seen].sort();
}

export function enemiesOfType(type: string): Enemy[] {
  return enemies.filter((enemy) => enemy.monster_type === type);
}

export function enemyGrowthTable(growthId: number): EnemyGrowthPoint[] {
  if (!growthId) return [];
  return enemiesData.growth_tables?.[String(growthId)] ?? [];
}

export function enemyLevels(enemy: Enemy, variant?: EnemyVariant | null): number[] {
  const target = variant ?? enemy;
  if (!target.has_base_stats || !target.base_stats) return [];
  return enemyGrowthTable(target.growth_id).map((pt) => pt.level);
}

export function enemyDerivedStatsAt(
  enemy: Enemy,
  level: number,
  variant?: EnemyVariant | null,
): DerivedEnemyStats | null {
  const target = variant ?? enemy;
  if (!target.has_base_stats || !target.base_stats) return null;
  return deriveEnemyStatsAtLevel(target.base_stats, enemyGrowthTable(target.growth_id), level);
}

export function enemyStatsAt(
  enemy: Enemy,
  level: number,
  variant?: EnemyVariant | null,
): EnemyStats | null {
  return enemyDerivedStatsAt(enemy, level, variant)?.panel ?? null;
}

/** 仅返回当前具备有效 MFA 数值的覆写变体，供图鉴主面板下拉切换使用 */
export function enemyValidVariants(enemy: Enemy): EnemyVariant[] {
  return (enemy.variants ?? []).filter((v) => v.has_base_stats && v.base_stats != null);
}

/** 敌人基础属性图标（HP/ATK/DEF，来自 outsideattributedisplaytable） */
export function enemyStatIcon(key: string): string | null {
  return enemies[0]?.stat_icons?.[key] ?? null;
}

/** 敌人抗性图标（燃烧/凝结/电激/重力/辐射/纯化/腐化） */
export function enemyResistanceIcon(key: string): string | null {
  return enemies[0]?.resistance_icons?.[key] ?? null;
}

export const enemyMovesIndex = loadWikiJson<EnemyMovesIndexData>('enemy_moves/index.json');
const enemyMovesSummaryById = new Map<number, EnemyMovesIndexEntry>(
  (enemyMovesIndex.enemies ?? []).map((entry) => [entry.enemy_id, entry]),
);

/** 返回指定公开敌人的招式汇总（无技能资产时返回 null 或 has_moves=false） */
export function enemyMovesSummary(enemyId: number): EnemyMovesIndexEntry | null {
  return enemyMovesSummaryById.get(enemyId) ?? null;
}
