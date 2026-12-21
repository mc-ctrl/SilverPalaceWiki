import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { motives, motiveName } from './motives';
import { numLocale } from './attributeRules';

export { textOf };

export interface CharacterStat {
  attribute: string;
  group_id: number;
  base: number;
  is_percent: boolean;
  values: number[];
}

export interface BreakItem {
  id: number;
  count: number;
}

export interface Breakthrough {
  break_level: number;
  level: number;
  items: BreakItem[];
  money: number | null;
}

export interface LevelUpCostRow {
  Level: number;
  MaxExp: number;
  Money: number;
}

export interface ExpMaterial {
  ID: number;
  Exp: number;
}

export interface SkillAttack {
  id: number;
  detail_id: number | null;
  kind: 'BasicAttack' | 'ChargeAttack' | 'Execution' | 'SelfSkill' | 'ChainSkill' | 'Ultimate';
  rates: Array<number | null>;
  buildup: Array<number | null>;
  rates_anomalous?: boolean;
  buildup_anomalous?: boolean;
  permanent: number;
  temporary: number;
  stun_hit: number;
  stun_ailment: number;
  stagger: number;
  pursuit: number;
}

export interface CharacterSkill {
  attacks: SkillAttack[];
  skill_group_id: number;
  skill_type: number;
  type_names: LocalizedText;
  name: LocalizedText;
  brief_intro: LocalizedText;
  intro: LocalizedText;
  icon: string | null;
  details: SkillDetail[];
  levels: SkillLevel[];
  skill_ids: number[];
  affix_ids: number[];
  intro_values: string[];
}

export interface SkillDetail {
  id: number;
  name: LocalizedText;
  format: LocalizedText;
  is_percent: boolean;
  values: string[];
}

export interface SkillLevel {
  node_id: number;
  level: number;
  break_level: number;
  costs: { items: BreakItem[]; money: number };
}

interface TalentCost {
  items: BreakItem[];
  money: number | null;
}

export interface TalentLevelCost {
  level: number;
  break_level: number | null;
  costs: TalentCost;
}

interface TalentNodeBase {
  node_id: number;
  unlock_level: number;
  parent_ids: number[];
  icon: string | null;
}

export type CharacterTalentNode = TalentNodeBase & (
  | {
      node_kind: 'skill';
      init_level: number;
      skill_group_id: number;
      skill_type: number;
      type_names: LocalizedText;
      max_level: number;
      levels: TalentLevelCost[];
    }
  | {
      node_kind: 'attribute';
      attribute: { key: string; names: LocalizedText; value: number; is_percent: boolean };
      costs: TalentCost;
    }
);

export interface PersonaAttributeBonus {
  key: string;
  names: LocalizedText;
  value: number;
  is_percent: boolean;
}

export interface PersonaNode {
  point: number;
  affix_ids: number[];
  attributes?: PersonaAttributeBonus[];
  names: LocalizedText;
  descriptions: LocalizedText;
  icon: string | null;
}

export interface BioEntry {
  id: number;
  title: LocalizedText;
  content: LocalizedText;
  intel_type?: number | null;
  affinity_level?: number | null;
  icon?: string | null;
  related_character_id?: number | null;
  voice_id?: number | null;
}

export interface AffinityLevel {
  level: number;
  exp: number;
  cumulative_exp?: number;
  stage: number;
  rewards: { items: BreakItem[] };
  unlock_location_id?: number[] | null;
  unlock_animation_ids?: number[];
  unlock_appointment_ids?: number[];
  unlock_functions?: LocalizedText[];
  unlock_intel?: number[];
  unlock_voices?: number[];
}

export interface AffinityRules {
  max_level: number;
  daily_gift_limit_per_char: number;
  daily_gift_limit_all: number;
  return_gift_threshold: number;
  efficiency_threshold: number;
  efficiency_extra_count: number;
  efficiency_extra_rate_pct: number;
  daily_event_cap: number;
  daily_invite_limit: number;
}

export interface AffinityGiftDef {
  item_id: number;
  rarity: number;
  basic_exp: number;
  extra_exp: number;
  prefer_character_ids: number[];
  limit_character_ids: number[];
  kind: 'exclusive' | 'regular' | 'universal';
}

export interface AffinityLocationDef {
  id: number;
  name: LocalizedText;
  district: LocalizedText;
  icon: string | null;
  bg: string | null;
}

export interface AffinityDailyEvent {
  id: number;
  event_type: number;
  event_key: string;
  target: 'single' | 'team';
  exp: number;
  limit_type: 'none' | 'daily' | 'lifetime';
  limit_value: number;
  int_args?: number[];
}

export interface AffinityAssistantPosition {
  id: number;
  floor: number;
  names: LocalizedText;
}

export interface AffinityOfficialGuide {
  id: number;
  key: string;
  title: LocalizedText;
  content: LocalizedText;
}

export interface BioSpecialLetterFollowUp {
  id: number;
  title: LocalizedText;
  receiver: LocalizedText;
  sender: LocalizedText;
  content: LocalizedText;
}

export interface BioSpecialLetterReply {
  option_id: number;
  title: LocalizedText;
  content: LocalizedText;
  follow_up: BioSpecialLetterFollowUp | null;
}

export interface BioSpecialLetter {
  id: number;
  unlock_level: number;
  title: LocalizedText;
  receiver: LocalizedText;
  sender: LocalizedText;
  content: LocalizedText;
  replies: BioSpecialLetterReply[];
  reply_temp_mismatch?: boolean;
}

export interface BioStrollLocation {
  location_id: number;
  unlock_level: number;
}

export interface BioAppointment {
  id: number;
  unlock_level: number | null;
  name: LocalizedText;
  location: LocalizedText;
  desc: LocalizedText;
  icon: string | null;
  task_ids: number[];
  unlock_task_ids: number[];
  rewards: { items: BreakItem[] };
  memoir_photo_id: number | null;
}

export interface BioAnimation {
  id: number;
  unlock_level: number;
  name: LocalizedText;
  icon: string | null;
  interaction_type: number | null;
}

export interface BioMemoir {
  id: number;
  priority: number;
  female_img: string | null;
  male_img: string | null;
  has_gender_variant: boolean;
  source_kind: 'appointment' | 'action' | null;
  source_id: number | null;
  source_name: LocalizedText;
  unlock_level: number | null;
}

export interface BioMemoirEvent {
  id: string;
  event_type: number;
  sub_key?: string;
  title: LocalizedText;
  content: LocalizedText;
}

export interface CharacterBio {
  identity?: LocalizedText;
  birthday?: LocalizedText;
  skills?: LocalizedText;
  likes?: LocalizedText;
  dislikes?: LocalizedText;
  impressions?: LocalizedText[];
  greetings?: {
    idle: LocalizedText[];
    summon: LocalizedText[];
  };
  gifts?: {
    exclusive_ids: number[];
    preferred_ids: number[];
    universal_ids: number[];
  };
  intel?: BioEntry[];
  voicelines?: BioEntry[];
  affinity_levels?: AffinityLevel[];
  special_letter_id?: number | null;
  special_letter_unlock_level?: number | null;
  character_task_id?: number | null;
  stroll_locations?: BioStrollLocation[];
  appointments?: BioAppointment[];
  animations?: BioAnimation[];
  memoirs?: BioMemoir[];
  memoir_events?: BioMemoirEvent[];
}

export interface CharacterSkin {
  id: number;
  order: number;
  is_default: boolean;
  skin_type: number;
  can_battle: boolean;
  names: LocalizedText;
  descriptions: LocalizedText;
  unlock_item_id: number | null;
  unlock_gain_items: number[];
  unlock_performance: boolean;
  icons: Record<string, string | null>;
}

export interface Character {
  id: number;
  names: LocalizedText;
  name_with_job: LocalizedText;
  title: LocalizedText;
  rarity: number;
  item_id: number;
  default_skin_id?: number;
  icons: Record<string, string | null>;
  skins?: CharacterSkin[];
  tag_ids: number[];
  element_id: number;
  identity_id: number;
  develop_attribute_id: number;
  fixed_attribute_id: number;
  fixed_stats: {
    break_coefficient_bp: number;
    permanent_liquid_max: number;
    tenacity: number;
  };
  break_up_template_id: number;
  awaken_item_id: number;
  gem_tags: number[];
  effective_attributes: string;
  motive_ids: number[];
  stats: CharacterStat[];
  breakthrough: Breakthrough[];
  skills: CharacterSkill[];
  talent_nodes: CharacterTalentNode[];
  persona: PersonaNode[];
  bio: CharacterBio | null;
}

export interface ElementDef {
  id: number;
  names: LocalizedText;
}

export interface IdentityDef {
  id: number;
  names: LocalizedText;
  icon: string | null;
  white_icon: string | null;
  new_icon: string | null;
}

export interface TagDef {
  id: number;
  names: LocalizedText;
}

export interface AttributeDef {
  key: string;
  names: LocalizedText;
  icon: string | null;
  is_percent: boolean;
}

export interface CharactersData {
  stats: Record<string, number>;
  elements: ElementDef[];
  identities: IdentityDef[];
  tags: TagDef[];
  attributes: AttributeDef[];
  affinity_rules?: AffinityRules;
  affinity_gifts?: AffinityGiftDef[];
  affinity_locations?: AffinityLocationDef[];
  affinity_daily_events?: AffinityDailyEvent[];
  affinity_assistant_positions?: AffinityAssistantPosition[];
  affinity_official_guides?: AffinityOfficialGuide[];
  affinity_ui_terms?: Record<string, LocalizedText>;
  level_up_costs: Record<string, LevelUpCostRow[]>;
  exp_materials: ExpMaterial[];
  characters: Character[];
}

export const charactersData = loadWikiJson<CharactersData>('characters.json');

/** 清理：无技能信息的角色不加载 */
export const characters = charactersData.characters
  .filter((character) => (character.skills ?? []).length > 0)
  .sort((a, b) => a.id - b.id);
export const characterById = new Map(characters.map((c) => [c.id, c]));
export const elements = [...charactersData.elements].sort((a, b) => a.id - b.id);
export const identities = [...charactersData.identities].sort((a, b) => a.id - b.id);
export const characterTags = [...charactersData.tags].sort((a, b) => a.id - b.id);
export const attributes = charactersData.attributes;
export const expMaterials = charactersData.exp_materials;
export const affinityRules: AffinityRules | null = charactersData.affinity_rules ?? null;
export const affinityGifts: AffinityGiftDef[] = charactersData.affinity_gifts ?? [];
export const affinityGiftByItemId = new Map(affinityGifts.map((g) => [g.item_id, g]));
export const affinityLocations: AffinityLocationDef[] = charactersData.affinity_locations ?? [];
export const affinityLocationById = new Map(affinityLocations.map((l) => [l.id, l]));
export const affinityDailyEvents: AffinityDailyEvent[] = charactersData.affinity_daily_events ?? [];
export const affinityAssistantPositions: AffinityAssistantPosition[] =
  charactersData.affinity_assistant_positions ?? [];
export const affinityOfficialGuides: AffinityOfficialGuide[] =
  charactersData.affinity_official_guides ?? [];
export const affinityUiTerms: Record<string, LocalizedText> = charactersData.affinity_ui_terms ?? {};

export function affinityTerm(key: string, lang: Locale, fallback = ''): string {
  return textOf(affinityUiTerms[key], lang) || fallback;
}

/** 角色升级消耗（按稀有度），未收录时返回空数组 */
export function characterLevelUpCosts(character: Character): LevelUpCostRow[] {
  return charactersData.level_up_costs[String(character.rarity)] ?? [];
}

/** 将总经验按最大经验材料贪心拆解为材料数量（余量保留为经验） */
export function decomposeExp(
  totalExp: number,
  materials: ExpMaterial[],
): Array<{ item: ExpMaterial; count: number }> {
  const sorted = [...materials].sort((a, b) => b.Exp - a.Exp);
  let rest = totalExp;
  const parts: Array<{ item: ExpMaterial; count: number }> = [];
  for (const material of sorted) {
    if (material.Exp <= 0) continue;
    const count = Math.floor(rest / material.Exp);
    if (count > 0) {
      parts.push({ item: material, count });
      rest -= count * material.Exp;
    }
  }
  return parts;
}

/** 贪心拆解后，用溢出经验最少的材料补足剩余经验；返回材料列表与溢出经验 */
export function decomposeExpFilled(
  totalExp: number,
  materials: ExpMaterial[],
): { parts: Array<{ item: ExpMaterial; count: number }>; overflow: number } {
  const parts = decomposeExp(totalExp, materials);
  const used = parts.reduce((sum, part) => sum + part.count * part.item.Exp, 0);
  const rest = totalExp - used;
  if (rest <= 0) {
    return { parts, overflow: 0 };
  }
  let best: ExpMaterial | null = null;
  let bestOverflow = Infinity;
  for (const material of materials) {
    if (material.Exp >= rest && material.Exp - rest < bestOverflow) {
      best = material;
      bestOverflow = material.Exp - rest;
    }
  }
  if (best) {
    const existing = parts.find((part) => part.item.ID === best!.ID);
    if (existing) {
      existing.count += 1;
    } else {
      parts.push({ item: best, count: 1 });
    }
    return { parts, overflow: bestOverflow };
  }
  return { parts, overflow: 0 };
}

const attributeByKey = new Map(attributes.map((attribute) => [attribute.key, attribute]));
const elementById = new Map(elements.map((entry) => [entry.id, entry]));
const identityById = new Map(identities.map((entry) => [entry.id, entry]));
const tagById = new Map(characterTags.map((entry) => [entry.id, entry]));
const motiveById = new Map(motives.map((motive) => [motive.ID, motive]));

export function characterName(character: Character, lang: Locale): string {
  return textOf(character.names, lang) || `Character ${character.id}`;
}

export function elementName(id: number, lang: Locale): string {
  return textOf(elementById.get(id)?.names, lang) || `Element ${id}`;
}

export function identityName(id: number, lang: Locale): string {
  return textOf(identityById.get(id)?.names, lang) || `Identity ${id}`;
}

export function identityIcon(id: number): string | null {
  return identityById.get(id)?.icon ?? null;
}

export function tagName(id: number, lang: Locale): string {
  return textOf(tagById.get(id)?.names, lang) || `Tag ${id}`;
}

export function attributeOf(key: string): AttributeDef | undefined {
  return attributeByKey.get(key);
}

export function statValue(stat: CharacterStat, level: number): number {
  return stat.values[level - 1] ?? stat.base;
}

export function formatStat(stat: CharacterStat, level: number, lang: Locale): string {
  const value = statValue(stat, level);
  if (stat.is_percent) {
    return new Intl.NumberFormat(numLocale(lang), {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value / 100);
  }
  return new Intl.NumberFormat(numLocale(lang)).format(value);
}

export function signatureMotives(character: Character) {
  return character.motive_ids
    .map((motiveId) => motiveById.get(motiveId))
    .filter((motive): motive is (typeof motives)[number] => Boolean(motive));
}

export function motiveLabel(motive: (typeof motives)[number], lang: Locale): string {
  return motiveName(motive, lang);
}

export function characterIcon(character: Character, key: string): string | null {
  return character.icons?.[key] ?? null;
}
