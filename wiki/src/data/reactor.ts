import rawReactor from '../../../WikiOutput/reactor.json';
import type { Locale } from './i18n';
import { textOf, type LocalizedText } from './shared';
import {
  isLegacyCbtCatalystId,
  LEGACY_CATALYST_REPLACEMENT_BY_ID,
} from './reactorCatalog';

export { isLegacyCbtCatalystId, LEGACY_CATALYST_REPLACEMENT_BY_ID };

export interface ReactorWorldLevelCap {
  world_level: number;
  require_team_level: number;
  max_team_level: number;
  max_character_level: number;
  max_cost: number;
  quest_id: number | null;
}

export interface ReactorConfig {
  max_per_character: number;
  slot_costs: number[];
  cumulative_costs: number[];
  element_lock_active: boolean;
  world_level_caps: ReactorWorldLevelCap[];
  official_rule_title: LocalizedText;
  official_rule_body: LocalizedText;
}

export interface ReactorGemType {
  id: number;
  key: string;
  color: string;
  icon: string | null;
  names: LocalizedText;
  count: number;
}

export interface ReactorEffectTag {
  id: number;
  key: string;
  is_synergy: boolean;
  names: LocalizedText;
}

export interface ReactorSynergyGroup {
  tag_id: number;
  key: string;
  names: LocalizedText;
  gem_type: number;
  core_id: number;
  catalyst_ids: number[];
}

export interface ReactorSource {
  kind: 'poi_boss' | 'commission' | 'main_quest';
  task_id: number;
  commission_id: number | null;
  step_id?: number;
  task_type_id?: number | null;
  title: LocalizedText;
  region_id?: number | null;
  region_names?: LocalizedText | null;
  subregion_id?: number | null;
  subregion_names?: LocalizedText | null;
  coords?: [number, number, number] | null;
}

export interface ReactorCatalyst {
  id: number;
  rarity: number;
  gem_type: number;
  icon: string | null;
  names: LocalizedText;
  descriptions: LocalizedText;
  desc_params: string[];
  effect_tag_ids: number[];
  synergy_group: string | null;
  synergy_role: 'core' | 'enhancer' | 'team_payoff' | null;
  affix_ids: number[];
  affix_atom_count: number;
  related_catalyst_ids: number[];
  hidden_synergy_notes: string[];
  sources: ReactorSource[];
}

export interface ReactorCharacterRecommend {
  character_id: number;
  priority: number;
  max_num: number;
  batch1: number[];
  batch2: number[];
}

interface ReactorDataset {
  _meta: { generated_at: string };
  stats: {
    catalyst_count: number;
    synergy_group_count: number;
    standalone_count: number;
    character_recommend_count: number;
    source_covered_count: number;
    legacy_cbt_count: number;
  };
  config: ReactorConfig;
  gem_types: ReactorGemType[];
  effect_tags: ReactorEffectTag[];
  synergy_groups: ReactorSynergyGroup[];
  catalysts: ReactorCatalyst[];
  character_recommends: ReactorCharacterRecommend[];
  legacy_cbt_ids: number[];
}

export const reactorData = rawReactor as unknown as ReactorDataset;
export const reactorConfig = reactorData.config;
export const reactorTypes = reactorData.gem_types;
export const reactorActiveTypes = reactorTypes.filter((t) => t.count > 0);
export const reactorTypeById = new Map<number, ReactorGemType>(
  reactorTypes.map((t) => [t.id, t]),
);
export const reactorEffectTags = reactorData.effect_tags;
export const reactorEffectTagById = new Map<number, ReactorEffectTag>(
  reactorEffectTags.map((t) => [t.id, t]),
);
export const reactorSynergies = reactorData.synergy_groups;
export const reactorSynergyByKey = new Map<string, ReactorSynergyGroup>(
  reactorSynergies.map((s) => [s.key, s]),
);
export const reactorCatalysts = [...reactorData.catalysts].sort((a, b) => a.id - b.id);
export const reactorCatalystById = new Map<number, ReactorCatalyst>(
  reactorCatalysts.map((c) => [c.id, c]),
);
export const reactorRecommends = reactorData.character_recommends;
export const reactorRecommendByCharId = new Map<number, ReactorCharacterRecommend>(
  reactorRecommends.map((r) => [r.character_id, r]),
);

export function reactorCatalystName(cat: ReactorCatalyst, lang: Locale): string {
  return textOf(cat.names, lang) || `#${cat.id}`;
}

export function reactorTypeName(typeId: number, lang: Locale): string {
  const t = reactorTypeById.get(typeId);
  return t ? textOf(t.names, lang) : `#${typeId}`;
}

export function reactorTagName(tagId: number, lang: Locale): string {
  const t = reactorEffectTagById.get(tagId);
  return t ? textOf(t.names, lang) : `#${tagId}`;
}

/** 反查在 C_GemRecommend 第一批次（核心推荐）中包含该催化剂的角色 ID 列表（按优先级降序）。 */
export function reactorBatch1CharsOf(catalystId: number): number[] {
  return reactorRecommends
    .filter((r) => r.batch1.includes(catalystId))
    .sort((a, b) => b.priority - a.priority || a.character_id - b.character_id)
    .map((r) => r.character_id);
}

export function legacyCatalystReplacement(itemId: number): ReactorCatalyst | null {
  const targetId = LEGACY_CATALYST_REPLACEMENT_BY_ID[itemId];
  return targetId ? (reactorCatalystById.get(targetId) ?? null) : null;
}

export { textOf };
