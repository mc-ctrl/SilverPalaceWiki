import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { formatAttributeValue, type AttributeFormat } from './attributeRules';
import { scaleMotiveSubAttribute, type ExpMaterialItem, type LevelUpCostEntry } from './cultivation';

export { textOf };

export interface MotiveEffect {
  RefineLevel: number;
  EffectName: LocalizedText;
  EffectDescription: LocalizedText;
  DescParams: string[];
  EffectDescriptionFilled: LocalizedText;
}

export interface MotiveRefineGrowth {
  RefineLevel: number;
  SubAttributeScale: number;
  ScaleMultiplier: number;
}

export interface MotiveLevelGrowth {
  BreakLevel: number;
  Level: number;
  Scale_MAXHP: number;
  Scale_ATK: number;
}

export interface MotiveBreakStep {
  FromBreakLevel: number;
  ToBreakLevel: number;
  AtLevel: number;
  NeedWorldLevel: number | null;
  Items: { ID: number; Count: number }[];
  Money: number;
  UnlocksSkin: boolean;
}

export interface MotiveUsageRules {
  can_be_level_up_cost: boolean;
  can_be_refine_cost: boolean;
  can_decompose: boolean;
  restrictions: string[];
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
  MotiveType: number; // 1 = Normal, 2 = Souvenir (深层动机 / Deep Motive)
  Rare: number;
  RareName: string;
  StarNum: string | number;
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
  RefineCostID?: number | null;
  RefineCostItems: number[];
  RefineCostResolved: Array<{ ID: number; Resolved: boolean }>;
  UsageRules: MotiveUsageRules;
  AllowedBreakLevels: number[];
  MaxBreakLevel: number;
  AllowedRefineLevels: number[];
  MaxRefineLevel: number;
  BaseStats: { MAXHP: number; ATK: number };
  BaseStatIcons: { MAXHP: string | null; ATK: string | null };
  SubAttribute: {
    Types: string[];
    Names: LocalizedText[];
    Icons: (string | null)[];
    Formats: AttributeFormat[];
    Values: number[];
  };
  PassiveEffect: { Name: LocalizedText; Description: LocalizedText };
  Templates: { BreakTemplateID: number; RefineTemplateID: number };
  BreakSteps: MotiveBreakStep[];
  RefineGrowth: MotiveRefineGrowth[];
  Effects: MotiveEffect[];
  AuditExcludedRefineLevels?: number[];
}

export interface MotiveLevelCost extends LevelUpCostEntry {
  RecycleExp: number;
}

export interface MotivesData {
  _meta: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  motive_type_names: Record<string, LocalizedText>;
  const_config: {
    level_min: number;
    break_level_min: number;
    refine_min: number;
    r_exp: number;
    sr_exp: number;
    ssr_exp: number;
    exp_recycle_rate: number;
    skin_reward_break_level: number;
    auto_lock_rare: number;
    cost_count_max: number;
  };
  break_world_limits: Record<string, number | null>;
  level_growth_table: MotiveLevelGrowth[];
  stats: Record<string, number | Record<string, number>>;
  level_up_costs: Record<string, MotiveLevelCost[]>;
  exp_materials: ExpMaterialItem[];
  motives: Motive[];
}

export const motivesData = loadWikiJson<MotivesData>('motives.json');

// 运行时轻量结构校验（C2.3）：尽早阻断损坏或不匹配 Schema
if (!Array.isArray(motivesData.level_growth_table) || motivesData.level_growth_table.length === 0) {
  throw new Error('[motives] motives.json missing shared level_growth_table (expected schema 1.3+)');
}

export const motiveLevelGrowthTable = motivesData.level_growth_table;
const motiveGrowthByKey = new Map<string, MotiveLevelGrowth>(
  motiveLevelGrowthTable.map((row) => [`${row.BreakLevel}:${row.Level}`, row]),
);
const motiveGrowthByBreak = new Map<number, MotiveLevelGrowth[]>();
for (const row of motiveLevelGrowthTable) {
  const list = motiveGrowthByBreak.get(row.BreakLevel) ?? [];
  list.push(row);
  motiveGrowthByBreak.set(row.BreakLevel, list);
}

export const motiveExpMaterials = motivesData.exp_materials;

/** 动机升级消耗（按稀有度），未收录时返回空数组 */
export function motiveLevelUpCosts(motive: Motive): MotiveLevelCost[] {
  return motivesData.level_up_costs[String(motive.Rare)] ?? [];
}

/** 清理：无名称的动机不加载；基础列表按 ID 排序 */
export const motives = motivesData.motives
  .filter((motive) => (motive.Name?.zh || '').trim())
  .sort((a, b) => a.ID - b.ID);

/** 与动机列表页默认顺序一致（星级降序、ID 升序），供详情上下翻页共用（B6） */
export const motivesByDefaultOrder = [...motives].sort(
  (a, b) => b.Rare - a.Rare || a.ID - b.ID,
);

export const motiveById = new Map(motives.map((m) => [m.ID, m]));

// 校验每件动机的合法档位与效果多语结构
for (const m of motives) {
  if (!Array.isArray(m.AllowedBreakLevels) || m.AllowedBreakLevels.length === 0) {
    throw new Error(`[motives] Motive ${m.ID} missing AllowedBreakLevels`);
  }
  if (!Array.isArray(m.AllowedRefineLevels) || m.AllowedRefineLevels.length === 0) {
    throw new Error(`[motives] Motive ${m.ID} missing AllowedRefineLevels`);
  }
  const allowedRefines = new Set(m.AllowedRefineLevels);
  for (const eff of m.Effects) {
    if (!allowedRefines.has(eff.RefineLevel)) {
      throw new Error(`[motives] Motive ${m.ID} contains unreachable refine effect ${eff.RefineLevel}`);
    }
    if (!eff.EffectDescriptionFilled || typeof eff.EffectDescriptionFilled !== 'object') {
      throw new Error(`[motives] Motive ${m.ID} effect ${eff.RefineLevel} missing localized EffectDescriptionFilled`);
    }
  }
}

export function isSouvenirMotive(motive: Motive): boolean {
  return motive.MotiveType === 2;
}

export function motiveTypeLabel(motiveType: number, lang: Locale): string {
  return textOf(motivesData.motive_type_names?.[String(motiveType)], lang) || '';
}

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

/** 单件动机合法的 (BreakLevel, Level) 成长行（仅取 AllowedBreakLevels 子集） */
export function motiveValidGrowthRows(motive: Motive): MotiveLevelGrowth[] {
  const allowed = new Set(motive.AllowedBreakLevels);
  return motiveLevelGrowthTable.filter((row) => allowed.has(row.BreakLevel));
}

export interface MotiveTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

/** 升格档位范围：严格按单件 AllowedBreakLevels 生成，边界重叠值由 tierValues 精确覆盖 */
export function motiveTierRangesOf(motive: Motive): MotiveTierRange[] {
  const ranges: MotiveTierRange[] = [];
  for (const tier of [...motive.AllowedBreakLevels].sort((a, b) => a - b)) {
    const rows = motiveGrowthByBreak.get(tier);
    if (!rows || rows.length === 0) {
      throw new Error(`[motives] Motive ${motive.ID} break level ${tier} missing in level_growth_table`);
    }
    ranges.push({
      tier,
      minLevel: rows[0].Level,
      maxLevel: rows[rows.length - 1].Level,
    });
  }
  return ranges;
}

export function motiveStatNumbers(
  motive: Motive,
  level: number,
  breakLevel: number,
): { MAXHP: number; ATK: number } {
  if (!motive.AllowedBreakLevels.includes(breakLevel)) {
    throw new Error(`[motives] Motive ${motive.ID} does not allow BreakLevel=${breakLevel}`);
  }
  const row = motiveGrowthByKey.get(`${breakLevel}:${level}`);
  if (!row) {
    throw new Error(`[motives] Motive ${motive.ID} missing growth state (break=${breakLevel}, level=${level})`);
  }
  return {
    MAXHP: (motive.BaseStats.MAXHP * row.Scale_MAXHP) / 10000,
    ATK: (motive.BaseStats.ATK * row.Scale_ATK) / 10000,
  };
}

/** 按共感档位获取精确副属性数值（s_CSM_PDD_MotiveData.lua:814-823,1710-1719：base * SubAttributeScale / 10000） */
export function motiveSubAttributeAtRefine(
  motive: Motive,
  refineLevel: number,
  lang: Locale,
): {
  type: string;
  name: string;
  rawValue: number;
  formatted: string;
  icon: string | null;
  scale: number;
} | null {
  const type = motive.SubAttribute.Types[0];
  const name = motive.SubAttribute.Names[0];
  const icon = motive.SubAttribute.Icons[0] ?? null;
  const baseValue = motive.SubAttribute.Values[0];
  if (type == null || baseValue == null) return null;

  const refineRow =
    motive.RefineGrowth.find((r) => r.RefineLevel === refineLevel) ?? motive.RefineGrowth[0];
  const scale = refineRow?.SubAttributeScale ?? 10000;
  const scaledValue = scaleMotiveSubAttribute(baseValue, scale);
  return {
    type,
    name: textOf(name, lang) || type,
    rawValue: scaledValue,
    formatted: formatAttributeValue(type, scaledValue, lang),
    icon,
    scale,
  };
}

export function motiveSubAttribute(
  motive: Motive,
  lang: Locale,
): { name: string; value: string; icon: string | null } | null {
  const res = motiveSubAttributeAtRefine(motive, motive.AllowedRefineLevels[0] ?? 1, lang);
  if (!res) return null;
  return { name: res.name, value: res.formatted, icon: res.icon };
}

/** 结构化动机自选礼盒反查（UseType = 28，直接读 items.json 的 params，无自然语言拼接） */
export interface MotiveChoiceBoxRef {
  itemId: number;
  names: LocalizedText;
  rarity: number;
  icon: string | null;
  pickCount: number;
  motiveIds: number[];
}

interface RawItemForBox {
  id: number;
  names?: LocalizedText;
  rarity?: number;
  icon?: string | null;
  use_type?: number | null;
  params?: number[] | null;
}

const rawItemsForBoxes = loadWikiJson<{ items: RawItemForBox[] }>('items.json');
const choiceBoxesByMotive = new Map<number, MotiveChoiceBoxRef[]>();
export const motiveChoiceBoxByItemId = new Map<number, MotiveChoiceBoxRef>();

for (const item of rawItemsForBoxes.items ?? []) {
  if (item.use_type !== 28 || !Array.isArray(item.params) || item.params.length < 3) continue;
  const zhName = (item.names?.zh ?? '').trim();
  if (!zhName || zhName === '作废') continue;
  const pickCount = Number(item.params[0]) || 1;
  const containedMotives: number[] = [];
  for (let i = 1; i + 1 < item.params.length; i += 2) {
    const candidateId = Number(item.params[i]);
    if (motiveById.has(candidateId) && !containedMotives.includes(candidateId)) {
      containedMotives.push(candidateId);
    }
  }
  if (containedMotives.length === 0) continue;
  const ref: MotiveChoiceBoxRef = {
    itemId: item.id,
    names: item.names as LocalizedText,
    rarity: item.rarity ?? 4,
    icon: item.icon ?? null,
    pickCount,
    motiveIds: containedMotives,
  };
  motiveChoiceBoxByItemId.set(item.id, ref);
  for (const mid of containedMotives) {
    const list = choiceBoxesByMotive.get(mid) ?? [];
    list.push(ref);
    choiceBoxesByMotive.set(mid, list);
  }
}

export function motiveChoiceBoxesOf(motiveId: number): MotiveChoiceBoxRef[] {
  return choiceBoxesByMotive.get(motiveId) ?? [];
}
