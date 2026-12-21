import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { formatAttributeValue } from './attributeRules';
import type { ExpMaterial, LevelUpCostRow } from './characters';

export { textOf };

export interface MotiveEffect {
  RefineLevel: number;
  EffectName: LocalizedText;
  EffectDescription: LocalizedText;
  DescParams: string[];
  EffectDescriptionFilled: string;
}

export interface MotiveRefineGrowth {
  RefineLevel: number;
  SubAttributeScale: number;
  Description: string;
}

export interface MotiveLevelGrowth {
  BreakLevel: number;
  Level: number;
  Scale_MAXHP: number;
  Scale_ATK: number;
}

export interface MotiveBreakCost {
  BreakLevel: number;
  Level: number | null;
  Items: { ID: number; Count: number }[];
  Money: number;
}

export interface MotiveBreakSkin {
  SkinID: number;
  UnlockBreakLevel: number;
  IconPath: string | null;
  SurfacePath: string | null;
  ArtworkPath: string | null;
  PortraitImgPath: string | null;
  BackgroundDesc: LocalizedText | null;
}

export interface Motive {
  ID: number;
  Rare: number;
  RareName: string;
  StarNum: string;
  Identity: number;
  Name: LocalizedText;
  NameBreak: LocalizedText;
  Description: LocalizedText;
  IconPath: string | null;
  SurfacePath: string | null;
  ArtworkPath: string | null;
  PortraitImgPath: string | null;
  BreakSkinID?: number | null;
  BreakSkin?: MotiveBreakSkin | null;
  BaseStats: { MAXHP: number; ATK: number };
  BaseStatIcons: { MAXHP: string | null; ATK: string | null };
  SubAttribute: { Types: string[]; Names: LocalizedText[]; Icons: (string | null)[]; Values: number[] };
  PassiveEffect: { Name: LocalizedText; Description: LocalizedText };
  Templates: { BreakTemplateID: number; RefineTemplateID: number };
  BreakCosts: MotiveBreakCost[];
  LevelGrowth: MotiveLevelGrowth[];
  Effects: MotiveEffect[];
  RefineGrowth: MotiveRefineGrowth[];
}

export interface MotiveLevelCost extends LevelUpCostRow {
  RecycleExp: number;
}

export interface MotivesData {
  _meta: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  level_up_costs: Record<string, MotiveLevelCost[]>;
  exp_materials: ExpMaterial[];
  motives: Motive[];
}

export const motivesData = loadWikiJson<MotivesData>('motives.json');

export const motiveExpMaterials = motivesData.exp_materials;

/** 动机升级消耗（按稀有度），未收录时返回空数组 */
export function motiveLevelUpCosts(motive: Motive): MotiveLevelCost[] {
  return motivesData.level_up_costs[String(motive.Rare)] ?? [];
}

/** 清理：无名称的动机不加载 */
export const motives = motivesData.motives
  .filter((motive) => (motive.Name?.zh || '').trim())
  .sort((a, b) => a.ID - b.ID);

export interface IdentityDef {
  id: number;
  names: LocalizedText;
}

const charactersData = loadWikiJson<{ identities: IdentityDef[] }>('characters.json');

export const motiveIdentities = [...charactersData.identities].sort((a, b) => a.id - b.id);
const motiveIdentityById = new Map(motiveIdentities.map((entry) => [entry.id, entry]));

export function identityName(id: number, lang: Locale): string {
  const row = motiveIdentityById.get(id);
  return textOf(row?.names, lang) || `Identity ${id}`;
}

export function motiveName(motive: Motive, lang: Locale): string {
  return textOf(motive.Name, lang) || `Motive ${motive.ID}`;
}

export function motiveLevelStats(
  motive: Motive,
  level: number,
  breakLevel?: number,
): { MAXHP: number; ATK: number } | null {
  const row =
    breakLevel == null
      ? motive.LevelGrowth.find((entry) => entry.Level === level)
      : motive.LevelGrowth.find(
          (entry) => entry.Level === level && entry.BreakLevel === breakLevel,
        );
  if (!row) return null;
  return {
    MAXHP: (motive.BaseStats.MAXHP * row.Scale_MAXHP) / 10000,
    ATK: (motive.BaseStats.ATK * row.Scale_ATK) / 10000,
  };
}

/** 成长里程碑：每个突破档的起始等级 + 最高等级。 */
export function growthMilestones(motive: Motive): number[] {
  const byBreak = new Map<number, MotiveLevelGrowth>();
  for (const growth of motive.LevelGrowth) {
    if (!byBreak.has(growth.BreakLevel)) byBreak.set(growth.BreakLevel, growth);
  }
  const levels = [...byBreak.values()].map((entry) => entry.Level).sort((a, b) => a - b);
  const maxLevel = Math.max(...motive.LevelGrowth.map((entry) => entry.Level));
  if (!levels.includes(maxLevel)) levels.push(maxLevel);
  return levels;
}

export function refineGrowthPercent(scale: number): number {
  return scale / 1000;
}

export function motiveSubAttribute(
  motive: Motive,
  lang: Locale,
): { name: string; value: string; icon: string | null } | null {
  const type = motive.SubAttribute.Types[0];
  const name = motive.SubAttribute.Names[0];
  const icon = motive.SubAttribute.Icons[0] ?? null;
  const value = motive.SubAttribute.Values[0];
  if (type == null || value == null) return null;
  return {
    name: textOf(name, lang) || type,
    value: formatAttributeValue(type, value, lang),
    icon,
  };
}
