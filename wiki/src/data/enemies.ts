import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';

export { textOf };

export interface EnemyStats {
  HP: number;
  ATK: number;
  DEF: number;
  Tenacity: number;
  MaxStun: number;
  Stagger: number;
}

export interface Enemy {
  id: number;
  names: LocalizedText;
  name_key: number;
  descriptions?: LocalizedText;
  monster_type: string;
  exterior_id: number;
  icon: string | null;
  has_base_stats?: boolean;
  growth_id: number;
  base_stats: EnemyStats | null;
  stat_icons: Record<string, string>;
  resistances: Record<string, number>;
  resistance_icons: Record<string, string>;
  stun_params: {
    StunTime: number | null;
    StunRecoverTime: number | null;
    StunRecoverSpeed: number | null;
  };
  stats_by_level: Record<string, EnemyStats>;
}

export interface EnemiesData {
  _meta: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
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

export function enemyLevels(enemy: Enemy): number[] {
  return Object.keys(enemy.stats_by_level ?? {})
    .map(Number)
    .sort((a, b) => a - b);
}

export function enemyStatsAt(enemy: Enemy, level: number): EnemyStats | null {
  return enemy.stats_by_level?.[String(level)] ?? null;
}

/** 敌人基础属性图标（HP/ATK/DEF，来自 outsideattributedisplaytable） */
export function enemyStatIcon(key: string): string | null {
  return enemies[0]?.stat_icons?.[key] ?? null;
}

/** 敌人抗性图标（燃烧/凝结/电激/重力/辐射/纯化/腐化） */
export function enemyResistanceIcon(key: string): string | null {
  return enemies[0]?.resistance_icons?.[key] ?? null;
}
