import type { Locale } from './i18n';
import { loadWikiJson, rawTextOf, textOf, type LocalizedText } from './shared';
import { resolveInlineText, type InlineGender } from './richText';
import { motives, motiveName } from './motives';
import { formatStatNumber, type AttributeFormat } from './attributeRules';
import {
  buildActionSlugDirectory,
  type ActionDirectoryEntry,
  type CharacterActionsIndex,
  type CharacterActionsIndexCharSummary,
  type RawCharacterActionShard,
  type SkillAttackInfo,
  type SkillAttackSourceSummary,
} from './characterActions';
import {
  decomposeExpOptimal,
  type ExpMaterialItem,
  type LevelUpCostEntry,
} from './cultivation';

export { textOf, decomposeExpOptimal };

export interface CharacterLevelGrowth {
  break_level: number;
  level: number;
  scale_maxhp: number;
  scale_atk: number;
  scale_def: number;
}

export interface CharacterStat {
  attribute: string;
  group_id: number;
  base: number;
  scales_with_level: boolean;
  format: AttributeFormat;
  is_percent: boolean;
}

export interface BreakItem {
  id: number;
  count: number;
}

export interface BreakthroughStep {
  from_break: number;
  to_break: number;
  at_level: number;
  need_world_level: number | null;
  items: BreakItem[];
  money: number;
}

export type LevelUpCostRow = LevelUpCostEntry;
export type ExpMaterial = ExpMaterialItem;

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
  counterattack: number;
  weak_increase_ms: number | null;
  valid_hit_sec: number;
  cal_type?: string | null;
  blood_type?: string | null;
  sub_type?: string | null;
  source_attr?: string | null;
  attack_info?: SkillAttackInfo | null;
  source_summary?: SkillAttackSourceSummary | null;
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
      attribute: {
        key: string;
        names: LocalizedText;
        value: number;
        format?: AttributeFormat;
        is_percent: boolean;
      };
      costs: TalentCost;
    }
);

export interface PersonaAttributeBonus {
  key: string;
  names: LocalizedText;
  value: number;
  format?: AttributeFormat;
  is_percent: boolean;
}

export interface PersonaNode {
  point: number;
  affix_ids: number[];
  attributes?: PersonaAttributeBonus[];
  names: LocalizedText;
  descriptions: LocalizedText;
  icon: string | null;
  art?: string | null;
}

export interface PersonaBadgePair {
  normal: string | null;
  selected: string | null;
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
  butler: { interval_hours: number; storage_hours: number; gain: number; max_gain: number };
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

export type SkinBattleScope = 'restricted' | 'unrestricted' | 'unknown';

export interface CharacterSkin {
  id: number;
  order: number;
  is_default: boolean;
  skin_type: number | null;
  battle_scope: SkinBattleScope;
  has_battle_vfx: boolean;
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
  gender?: number | null; // DataEnumTypeConfig.lua:1844: Female=1, Male=2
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
  guide_motive_ids?: number[];
  stats: CharacterStat[];
  max_break_level: number;
  max_level: number;
  breakthrough_steps: BreakthroughStep[];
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
  format?: AttributeFormat;
  is_percent: boolean;
}

export interface CharactersData {
  stats: Record<string, number | number[]>;
  elements: ElementDef[];
  identities: IdentityDef[];
  tags: TagDef[];
  attributes: AttributeDef[];
  persona_badges?: Record<string, PersonaBadgePair>;
  level_growth_table: CharacterLevelGrowth[];
  break_world_limits: Record<string, number | null>;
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

if (!Array.isArray(charactersData.level_growth_table) || charactersData.level_growth_table.length === 0) {
  throw new Error('[characters] characters.json missing shared level_growth_table (expected schema 1.7+)');
}

export const characterLevelGrowthTable = charactersData.level_growth_table;
export const personaBadges: Record<string, PersonaBadgePair> = charactersData.persona_badges ?? {};
export const PERSONA_TITLE_ICON = '/icons/Title/T_Title_Character_Constellation.png';
const charGrowthByKey = new Map<string, CharacterLevelGrowth>(
  characterLevelGrowthTable.map((row) => [`${row.break_level}:${row.level}`, row]),
);
const charGrowthByBreak = new Map<number, CharacterLevelGrowth[]>();
for (const row of characterLevelGrowthTable) {
  const list = charGrowthByBreak.get(row.break_level) ?? [];
  list.push(row);
  charGrowthByBreak.set(row.break_level, list);
}

/** 清理：无技能信息的角色不加载；基础数组按 ID 排序 */
export const characters = charactersData.characters
  .filter((character) => (character.skills ?? []).length > 0)
  .sort((a, b) => a.id - b.id);

/** 与角色列表页默认顺序一致（星级降序、ID 升序），供详情上下翻页共用（B6） */
export const charactersByDefaultOrder = [...characters].sort(
  (a, b) => b.rarity - a.rarity || a.id - b.id,
);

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

/** DataEnumTypeConfig.lua:1844 — Female = 1, Male = 2 */
export function characterSelfGender(character: Pick<Character, 'gender'>): InlineGender {
  return character.gender === 1 ? 'F' : 'M';
}

/** 仅用于角色自身字段（称号、默认时装名、技能风味句），避免干扰剧情玩家视角（B6） */
export function characterTextOf(
  text: Partial<LocalizedText> | null | undefined,
  lang: Locale,
  character: Pick<Character, 'gender'>,
): string {
  return resolveInlineText(rawTextOf(text, lang), { gender: characterSelfGender(character) });
}

/** 角色升级消耗（按稀有度），未收录时返回空数组 */
export function characterLevelUpCosts(character: Character): LevelUpCostRow[] {
  return charactersData.level_up_costs[String(character.rarity)] ?? [];
}

/** 兼容导出：已统一升级为动态规划最优经验书换算（B2） */
export function decomposeExpFilled(
  totalExp: number,
  materials: ExpMaterial[],
): { parts: Array<{ item: ExpMaterial; count: number }>; overflow: number } {
  const res = decomposeExpOptimal(totalExp, materials);
  return { parts: res.parts, overflow: res.overflow };
}

const attributeByKey = new Map(attributes.map((attribute) => [attribute.key, attribute]));
const elementById = new Map(elements.map((entry) => [entry.id, entry]));
const identityById = new Map(identities.map((entry) => [entry.id, entry]));
const tagById = new Map(characterTags.map((entry) => [entry.id, entry]));
const motiveById = new Map(motives.map((motive) => [motive.ID, motive]));

const charsByIdentity = new Map<number, Character[]>();
const charsByAwakenItem = new Map<number, Character[]>();
for (const c of charactersByDefaultOrder) {
  const byIdent = charsByIdentity.get(c.identity_id) ?? [];
  byIdent.push(c);
  charsByIdentity.set(c.identity_id, byIdent);

  if (c.awaken_item_id) {
    const byAwaken = charsByAwakenItem.get(c.awaken_item_id) ?? [];
    byAwaken.push(c);
    charsByAwakenItem.set(c.awaken_item_id, byAwaken);
  }
}

export function charactersByIdentity(identityId: number): Character[] {
  return charsByIdentity.get(identityId) ?? [];
}

export function charactersByAwakenItemId(itemId: number): Character[] {
  return charsByAwakenItem.get(itemId) ?? [];
}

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

export interface CharacterTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

/** 严格按共享 86 档成长表推导角色各突破等阶等级区间（含 20/30/40/50/60/70 重叠边界） */
export function characterTierRangesOf(character: Character): CharacterTierRange[] {
  const maxBreak = character.max_break_level ?? 6;
  const ranges: CharacterTierRange[] = [];
  for (let tier = 0; tier <= maxBreak; tier++) {
    const rows = charGrowthByBreak.get(tier);
    if (!rows || rows.length === 0) {
      throw new Error(`[characters] Character ${character.id} break_level ${tier} missing in level_growth_table`);
    }
    ranges.push({
      tier,
      minLevel: rows[0].level,
      maxLevel: rows[rows.length - 1].level,
    });
  }
  return ranges;
}

/**
 * 计算角色在精确 (breakLevel, level) 下的单属性数值：
 * - MAXHP / ATK / DEF：base * scale / 10000（精确原值，面板整数由 Math.floor 取整）
 * - 固定百分比副属性：保留原始万分比（由 formatStatNumber 除以 10000 渲染）
 * - 固定点数属性（如 ATK_Pursue_BreakDEF 击破增势）：原样返回 base
 */
export function characterStatNumber(
  characterId: number,
  stat: CharacterStat,
  level: number,
  breakLevel: number,
): number {
  if (!stat.scales_with_level) {
    return stat.base;
  }
  const row = charGrowthByKey.get(`${breakLevel}:${level}`);
  if (!row) {
    throw new Error(
      `[characters] Character ${characterId} missing growth state (break=${breakLevel}, level=${level})`,
    );
  }
  const scale =
    stat.attribute === 'MAXHP'
      ? row.scale_maxhp
      : stat.attribute === 'ATK'
        ? row.scale_atk
        : row.scale_def;
  return (stat.base * scale) / 10000;
}

export function formatCharacterStat(
  characterId: number,
  stat: CharacterStat,
  level: number,
  breakLevel: number,
  lang: Locale,
  mode: 'panel' | 'exact' = 'panel',
): string {
  const value = characterStatNumber(characterId, stat, level, breakLevel);
  return formatStatNumber(value, stat.format, lang, mode);
}

/** 按 skill_group_id 查找对应的天赋树技能节点 ID（105/105 精确 1:1） */
export function characterSkillTalentNodeId(
  character: Character,
  skillGroupId: number,
): number | null {
  const node = character.talent_nodes.find(
    (n) => n.node_kind === 'skill' && n.skill_group_id === skillGroupId,
  );
  return node ? node.node_id : null;
}

/** 同身份动机列表（按默认星级降序、ID 升序返回） */
export function sameIdentityMotives(character: Character) {
  return character.motive_ids
    .map((motiveId) => motiveById.get(motiveId))
    .filter((motive): motive is (typeof motives)[number] => Boolean(motive))
    .sort((a, b) => b.Rare - a.Rare || a.ID - b.ID);
}

/** 兼容旧符号名 */
export const signatureMotives = sameIdentityMotives;

export function motiveLabel(motive: (typeof motives)[number], lang: Locale): string {
  return motiveName(motive, lang);
}

export function characterIcon(character: Character, key: string): string | null {
  return character.icons?.[key] ?? null;
}

export const characterActionsIndex = loadWikiJson<CharacterActionsIndex>('character_actions/index.json');

export function characterActionSummary(characterId: number): CharacterActionsIndexCharSummary | null {
  return characterActionsIndex.stats.characters[String(characterId)] ?? null;
}

const actionDirectoryCache = new Map<number, Map<string, ActionDirectoryEntry>>();

export function characterActionDirectory(characterId: number): Map<string, ActionDirectoryEntry> {
  const cached = actionDirectoryCache.get(characterId);
  if (cached) return cached;
  if (!characterActionSummary(characterId)) {
    const empty = new Map<string, ActionDirectoryEntry>();
    actionDirectoryCache.set(characterId, empty);
    return empty;
  }
  const raw = loadWikiJson<RawCharacterActionShard>(`character_actions/${characterId}.json`);
  const dir = buildActionSlugDirectory(raw);
  actionDirectoryCache.set(characterId, dir);
  return dir;
}
