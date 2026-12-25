import type { Locale } from './i18n';
import type { SkillAttack } from './characters';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { BLESSING_STRINGS, HILBERT_STRINGS } from './hotelStrings';
import { GEM_STRINGS, RELIC_STRINGS } from './hotelExpansionStrings';
import {
  BLESSING_ARCHETYPE_ORDER,
  BLESSING_POOL_ORDER,
  BLESSING_QUALITY_ORDER,
  BLESSING_ROLE_ORDER,
  blessingQualityTier,
  classifyBlessingVisibility,
  formatFinalDamagePct,
  isPublicBlessing,
  isTalentUnlockedBlessing,
  summarizeBlessings,
  type BlessingArchetypeKey,
  type BlessingPoolFilter,
  type BlessingRoleKey,
  type BlessingStatus,
  type BlessingVisibilityDecision,
  type BlessingVisibilitySummary,
} from './hotelBlessings';
import {
  RELIC_QUALITY_ORDER,
  classifyGemVisibility,
  classifyRelicVisibility,
  isNegativeRelic,
  isPublicGem,
  isPublicRelic,
  summarizeGems,
  summarizeRelics,
  type GemStatus,
  type GemVisibilityDecision,
  type GemVisibilitySummary,
  type RelicStatus,
  type RelicVisibilityDecision,
  type RelicVisibilitySummary,
} from './hotelVisibility';

export {
  textOf,
  BLESSING_ARCHETYPE_ORDER,
  BLESSING_POOL_ORDER,
  BLESSING_QUALITY_ORDER,
  BLESSING_ROLE_ORDER,
  RELIC_QUALITY_ORDER,
  blessingQualityTier,
  classifyBlessingVisibility,
  classifyGemVisibility,
  classifyRelicVisibility,
  formatFinalDamagePct,
  isNegativeRelic,
  isPublicBlessing,
  isPublicGem,
  isPublicRelic,
  isTalentUnlockedBlessing,
  type BlessingArchetypeKey,
  type BlessingPoolFilter,
  type BlessingRoleKey,
  type BlessingStatus,
  type BlessingVisibilityDecision,
  type BlessingVisibilitySummary,
  type GemStatus,
  type GemVisibilityDecision,
  type GemVisibilitySummary,
  type RelicStatus,
  type RelicVisibilityDecision,
  type RelicVisibilitySummary,
};

export interface RoomType {
  key: string;
  text_id: number;
  names: LocalizedText;
}

export interface TalentNode {
  id: number;
  tree_id: number;
  node_consume: number;
  node_effects: number[];
  names: LocalizedText;
  tier_id: number;
  sort_id: number;
  descriptions: LocalizedText;
  desc_values: string[];
  icon_type: number;
  icon: string | null;
  pre_ids: number[];
  pre_type: number;
  gem_ids: number[];
  bless_ids: number[];
  relic_ids?: number[];
  position: number[];
}

export interface GemLevelParam {
  index: number;
  format: number;
  format_desc: string;
  value: number;
  value_formatted: string;
}

export interface GemTag {
  tag_id: number;
  names: LocalizedText;
}

export interface GemSource {
  gem_id: number;
  name_zh: string;
}

export interface GemLockInfo {
  lock_type: number;
  lock_type_desc: string;
  lock_param: number;
}

export interface Gem {
  id: number;
  sort_id: number;
  status?: GemStatus;
  in_wpshop?: boolean;
  shop_cost?: number | null;
  mode_type: number;
  gem_type: number;
  gem_type_info: {
    name: string;
    name_en: string;
    color: string;
    icon: string;
    names?: LocalizedText;
  };
  level_default: number;
  level_max: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  brief_descriptions?: LocalizedText | null;
  level_params: Record<string, GemLevelParam[]>;
  icon: string | null;
  tags: GemTag[];
  source_gems: GemSource[];
  evolution_children?: number[];
  mode_type_desc: string;
  mode_type_desc_en: string;
  cost: number[];
  affix_ids: number[];
  pool_groups: number[];
  theme_ids?: number[];
  lock_info?: GemLockInfo | null;
}

export interface BlessingLockInfo {
  lock_type: number;
  lock_type_desc: string;
  lock_param: number;
}

export interface Blessing {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  brief_descriptions?: LocalizedText | null;
  desc_values: string[];
  quality: string;
  quality_short: string;
  bless_type?: number;
  bless_mode?: number;
  team_limit_type?: number | null;
  team_limit_param?: number[];
  status?: BlessingStatus;
  in_wpshop?: boolean;
  shop_cost?: number | null;
  final_damage_bp?: number;
  archetype_key?: BlessingArchetypeKey;
  role_key?: BlessingRoleKey;
  anomalies?: string[];
  lock_info?: BlessingLockInfo | null;
  category: string;
  category_index: number;
  tier: string;
  tier_index: number;
  main_icon_id?: number;
  sub_icon_id?: number;
  icon: string | null;
  sub_icon: string | null;
}

export interface Relic {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  brief_descriptions?: LocalizedText | null;
  desc_values: string[];
  quality: number;
  quality_name: string;
  quality_short: string;
  status?: RelicStatus;
  in_wpshop?: boolean;
  shop_cost?: number | null;
  lock_info?: BlessingLockInfo | null;
  icon: string | null;
}

export interface HilbertTag {
  id: number;
  kind: 'momentum' | 'damage_type' | 'assist_role' | 'recommend_only';
  names: LocalizedText;
}

export interface HilbertThemeGroup {
  group_id: number;
  difficulties: number[];
  recommend_levels: number[];
}

export interface HilbertTheme {
  id: number;
  names: LocalizedText;
  team_groups: HilbertThemeGroup[];
}

export interface HilbertRecommendedTeam {
  id: number;
  group: number;
  theme_id: number | null;
  main: number;
  assists: number[];
}

export interface HilbertGemRecommendSlot {
  priority: number;
  tags: number[];
}

export interface HilbertMainBalance {
  tier: 'dps_0' | 'breaker_10_100' | 'support_60';
  bf_affix_id: number | null;
  final_damage_bp: number;
  stun_add_bp: number;
}

export interface HilbertMainSkillDiff {
  has_baseline_swap: boolean;
  normal_skill_id: number | null;
  rogue_skill_id: number | null;
  diff_code: string | null;
}

export interface HilbertSummon {
  name: string;
  birth_sec: number;
  loop_sec: number;
  destroy_sec: number;
  period_sec: number | null;
}

export interface HilbertAssistAttack extends SkillAttack {
  detail_name: LocalizedText | null;
  source: 'field' | 'trap' | 'flyer';
  interval_sec: number | null;
  growth_skill_group_id: number | null;
  growth_skill_type: number | null;
  growth_type_names: LocalizedText | null;
  growth_skill_names: LocalizedText | null;
}

export interface HilbertEmbeddedBuff {
  buff_id: number;
  target: string;
  duration_sec: number;
  kind: 'hot_causer_hp' | 'team_shield_causer_hp';
  scale_rates: number[];
  flat_values: number[];
  tenacity: number;
  super_armor: boolean;
  growth_skill_group_id: number | null;
  growth_skill_type: number | null;
  growth_type_names: LocalizedText | null;
}

export interface HilbertBfEffect {
  atom_id: number;
  trigger: string;
  cooldown_sec: number;
  target: string;
  kind: 'stat_buff' | 'shield_causer_hp' | 'hot_causer_hp' | 'instant_heal_causer_hp' | 'stun_flat';
  stat: string | null;
  value: number;
  duration_sec: number;
  tick_sec: number;
  buff_id: number | null;
}

export interface HilbertAnomaly {
  code: string;
  params: Record<string, unknown>;
}

export interface HilbertCharacterProfile {
  character_id: number;
  cost: number;
  master_tags: number[];
  assist_tags: number[];
  catalyst_boost_tag: number | null;
  momentum_swapped: boolean;
  gem_recommend: {
    main: HilbertGemRecommendSlot | null;
    assist: HilbertGemRecommendSlot | null;
  };
  main_balance: HilbertMainBalance;
  main_skill_diff: HilbertMainSkillDiff;
  assist_skill: {
    skill_id: number | null;
    name: LocalizedText;
    intro: LocalizedText;
    icon: string | null;
    summons: HilbertSummon[];
    attacks: HilbertAssistAttack[];
    embedded_buffs: HilbertEmbeddedBuff[];
    bf_affix_id: number | null;
    bf_effects: HilbertBfEffect[];
  };
  exclusive_blessing_ids: number[];
  anomalies: HilbertAnomaly[];
}

// ============================================================
// v2.0 New Hotel Submodules (Events / Tiers / Routes / Rewards / Rules)
// ============================================================

export interface HotelEventSpeaker {
  text_id: number;
  names: LocalizedText;
}

export interface HotelEventLine {
  id: number;
  speaker_type: number;
  is_player: boolean;
  speaker: LocalizedText | null;
  text: LocalizedText;
}

export interface HotelEventBattleWaveEnemyInstance {
  npc_id: number;
  count: number;
}

export interface HotelEventBattleWaveEnemy {
  monster_id: number;
  archetype_id?: number;
  npc_id?: number;
  count: number;
  instances?: HotelEventBattleWaveEnemyInstance[];
  level?: number | null;
}

export interface HotelEventBattleWave {
  wave_index: number;
  enemies: HotelEventBattleWaveEnemy[];
}

export interface HotelEventOption {
  id: number;
  title: LocalizedText;
  has_cost: boolean;
  cost_ids: number[];
  has_effect: boolean;
  effect_ids: number[];
  effect_count: number;
  success_next_content_id: number | null;
  fail_next_content_id: number | null;
  has_fail_branch: boolean;
  battle_npc_id: number | null;
  battle_field_id: number | null;
  battle_waves: HotelEventBattleWave[];
  resolved_costs: unknown[] | null;
  resolved_effects: unknown[] | null;
}

export interface HotelEventNode {
  content_id: number;
  kind: 'dialog' | 'option';
  next_content_id?: number | null;
  lines?: HotelEventLine[];
  options?: HotelEventOption[];
}

export interface HotelAdventureEvent {
  id: number;
  scope: 'common' | 'theme';
  theme_ids: number[];
  title_kind: 'short_title' | 'synopsis';
  names: LocalizedText;
  tutorial_alias_id: number | null;
  head_content_id: number;
  primary_speakers: HotelEventSpeaker[];
  stats: {
    dialog_count: number;
    option_count: number;
    cost_option_count: number;
    fail_branch_count: number;
    battle_option_count: number;
    has_gender_tags: boolean;
  };
  nodes: HotelEventNode[];
}

export interface HotelRewardEntry {
  item_id: number;
  count: number;
}

export interface HotelTierModifier {
  id: number;
  side: 'player' | 'enemy';
  bf_affix_id: number | null;
  desc: LocalizedText;
}

export interface HotelTierDifficulty {
  entry_id: number;
  difficulty: number;
  recommend_level: number;
  monster_level: number;
  max_world_level: number | null;
  route_id: number;
  step_count: number;
  has_double_boss: boolean;
  exp_award: number;
  talent_point: number;
  weekly_score: number;
  gem_pool_group: number | null;
  team_recommend_group: number | null;
  unlock_desc: LocalizedText | null;
  first_clear_rewards: HotelRewardEntry[];
  optional_preview_rewards: HotelRewardEntry[];
  has_choose_epiphany: boolean;
  choose_count: number;
}

export interface HotelTier {
  id: number;
  names: LocalizedText;
  currency_item_id: number | null;
  stamina_cost: number;
  gem_limit: number[];
  assist_count: number;
  unlock_desc: LocalizedText | null;
  battle_modifiers: HotelTierModifier[];
  featured_monster_ids: number[];
  choose_epiphany_ids: number[];
  choose_count: number;
  exclusive_event_ids: number[];
  difficulties: HotelTierDifficulty[];
}

export interface HotelRouteStep {
  step: number;
  event_type: number;
  award_type: number | null;
}

export interface HotelRoute {
  route_id: number;
  step_count: number;
  steps: HotelRouteStep[];
}

export interface HotelMapEventIcon {
  id: number;
  show_side: boolean;
  names: LocalizedText;
  step_icon: string | null;
  nav_icon: string | null;
}

export interface HotelStepScale {
  step: number;
  scale_id: number;
  hp_bp: number;
  atk_bp: number;
  def_bp: number;
}

export interface HotelBattlePassLevel {
  level: number;
  exp_need: number;
  landmark: boolean;
  awards: HotelRewardEntry[];
}

export interface HotelBattlePass {
  id: number;
  names: LocalizedText;
  exp_item_id: number;
  start_time: string;
  end_time: string;
  max_level: number;
  total_exp: number;
  totals: HotelRewardEntry[];
  levels: HotelBattlePassLevel[];
}

export interface HotelWeeklyCreditMilestone {
  id: number;
  target: number;
  awards: HotelRewardEntry[];
}

export interface HotelWeeklyCreditGroup {
  group_id: number;
  world_level_min: number;
  world_level_max: number | null;
  credit_max_week: number;
  totals: HotelRewardEntry[];
  milestones: HotelWeeklyCreditMilestone[];
}

export interface HotelWeeklyCredits {
  credit_item_id: number;
  groups: HotelWeeklyCreditGroup[];
}

export interface HotelOfficialRule {
  key: string;
  id: number;
  title: LocalizedText;
  content: LocalizedText;
}

export interface HotelEconomyConfig {
  refresh_costs: number[];
  revive_costs: number[];
  revive_hp_bp: number;
  talent_total_cost: number;
  talent_currency_item_id: number;
  talent_need_entry_id: number;
  initial_hp_bp: number;
  initial_permanent_liquid_bp: number;
  initial_temporary_liquid_bp: number;
  gem_limit: number[];
  momentum_base_scales: {
    high_freq: number;
    low_freq: number;
    break: number;
    dot: number;
  };
  shop_shelves: {
    early: { gems_min: number; gems_max: number; blessings: number; relics: number };
    late: { gems_min: number; gems_max: number; blessings: number; relics: number };
  };
  external_voucher_item_id: number;
  external_shop_active: boolean;
}

export interface HotelCrossLinks {
  achievement_ids: number[];
  sparrow_mail_ids: number[];
  commission_ids: number[];
}

export interface HotelData {
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  room_types: RoomType[];
  talent_nodes: TalentNode[];
  hilbert_tags?: HilbertTag[];
  hilbert_themes?: HilbertTheme[];
  recommended_teams?: HilbertRecommendedTeam[];
  character_profiles?: HilbertCharacterProfile[];
  adventure_events?: {
    awards_available: boolean;
    tutorial_variant_map: Record<string, number>;
    items: HotelAdventureEvent[];
  };
  tiers?: HotelTier[];
  routes?: HotelRoute[];
  map_event_icons?: HotelMapEventIcon[];
  step_scaling?: HotelStepScale[];
  battle_pass?: HotelBattlePass;
  weekly_credits?: HotelWeeklyCredits;
  official_rules?: HotelOfficialRule[];
  economy_config?: HotelEconomyConfig;
  cross_links?: HotelCrossLinks;
}

export const hotelData = loadWikiJson<HotelData>('hotel.json');

export const roomTypes = [...hotelData.room_types].sort((a, b) =>
  a.key.localeCompare(b.key),
);
export const talentNodes = [...hotelData.talent_nodes].sort((a, b) => a.id - b.id);
export const talentNodeById = new Map<number, TalentNode>(talentNodes.map((n) => [n.id, n]));

export const hilbertTags: HilbertTag[] = [...(hotelData.hilbert_tags ?? [])].sort((a, b) => a.id - b.id);
export const hilbertTagById = new Map<number, HilbertTag>(hilbertTags.map((t) => [t.id, t]));
export const hilbertThemes: HilbertTheme[] = [...(hotelData.hilbert_themes ?? [])].sort((a, b) => a.id - b.id);
export const hilbertThemeById = new Map<number, HilbertTheme>(hilbertThemes.map((t) => [t.id, t]));
export const hilbertTeams: HilbertRecommendedTeam[] = [...(hotelData.recommended_teams ?? [])].sort(
  (a, b) => a.id - b.id,
);
export const hilbertCharacterProfiles: HilbertCharacterProfile[] = [
  ...(hotelData.character_profiles ?? []),
].sort((a, b) => a.character_id - b.character_id);
export const hilbertCharacterById = new Map<number, HilbertCharacterProfile>(
  hilbertCharacterProfiles.map((entry) => [entry.character_id, entry]),
);

// v2.0 exports
export const hotelAwardsAvailable: boolean = Boolean(hotelData.adventure_events?.awards_available);
export const adventureEvents: HotelAdventureEvent[] = [
  ...(hotelData.adventure_events?.items ?? []),
].sort((a, b) => a.id - b.id);
export const adventureEventById = new Map<number, HotelAdventureEvent>(
  adventureEvents.map((ev) => [ev.id, ev]),
);
export const hotelTiers: HotelTier[] = [...(hotelData.tiers ?? [])].sort((a, b) => a.id - b.id);
export const hotelTierById = new Map<number, HotelTier>(hotelTiers.map((t) => [t.id, t]));
export const hotelRoutes: HotelRoute[] = [...(hotelData.routes ?? [])].sort(
  (a, b) => a.route_id - b.route_id,
);
export const hotelRouteById = new Map<number, HotelRoute>(hotelRoutes.map((r) => [r.route_id, r]));
export const mapEventIcons: HotelMapEventIcon[] = [...(hotelData.map_event_icons ?? [])].sort(
  (a, b) => a.id - b.id,
);
export const mapEventIconById = new Map<number, HotelMapEventIcon>(
  mapEventIcons.map((m) => [m.id, m]),
);
export const stepScaling: HotelStepScale[] = [...(hotelData.step_scaling ?? [])].sort(
  (a, b) => a.step - b.step,
);
export const hotelBattlePass: HotelBattlePass = hotelData.battle_pass!;
export const hotelWeeklyCredits: HotelWeeklyCredits = hotelData.weekly_credits!;
export const hotelOfficialRules: HotelOfficialRule[] = hotelData.official_rules ?? [];
export const hotelEconomyConfig: HotelEconomyConfig = hotelData.economy_config!;
export const hotelCrossLinks: HotelCrossLinks = hotelData.cross_links ?? {
  achievement_ids: [],
  sparrow_mail_ids: [],
  commission_ids: [],
};

// Reverse cross-link lookup indices
const epiphanyToTierMap = new Map<number, HotelTier>();
const enemyToTiersMap = new Map<number, HotelTier[]>();
const enemyToEventsMap = new Map<number, Array<{ event: HotelAdventureEvent; optionId: number }>>();

for (const tier of hotelTiers) {
  for (const eid of tier.choose_epiphany_ids) {
    epiphanyToTierMap.set(eid, tier);
  }
  for (const mid of tier.featured_monster_ids) {
    const arr = enemyToTiersMap.get(mid) ?? [];
    arr.push(tier);
    enemyToTiersMap.set(mid, arr);
  }
}

for (const ev of adventureEvents) {
  for (const node of ev.nodes) {
    for (const opt of node.options ?? []) {
      if (!opt.battle_waves || opt.battle_waves.length === 0) continue;
      const seen = new Set<number>();
      for (const w of opt.battle_waves) {
        for (const e of w.enemies) {
          const archId = e.archetype_id ?? e.monster_id;
          if (seen.has(archId)) continue;
          seen.add(archId);
          const arr = enemyToEventsMap.get(archId) ?? [];
          arr.push({ event: ev, optionId: opt.id });
          enemyToEventsMap.set(archId, arr);
        }
      }
    }
  }
}

export function hotelTierOfEpiphany(mainEquipId: number): HotelTier | null {
  return epiphanyToTierMap.get(mainEquipId) ?? null;
}

export function hotelRefsOfEnemy(monsterId: number): {
  tiers: HotelTier[];
  events: Array<{ event: HotelAdventureEvent; optionId: number }>;
} {
  return {
    tiers: enemyToTiersMap.get(monsterId) ?? [],
    events: enemyToEventsMap.get(monsterId) ?? [],
  };
}

export function hotelRefsOfItem(itemId: number): Array<{
  kind: 'tier_currency' | 'talent_seal' | 'bp_exp' | 'weekly_credit' | 'bp_cosmetic';
  tierId?: number;
}> {
  const out: Array<{
    kind: 'tier_currency' | 'talent_seal' | 'bp_exp' | 'weekly_credit' | 'bp_cosmetic';
    tierId?: number;
  }> = [];
  for (const tier of hotelTiers) {
    if (tier.currency_item_id === itemId) {
      out.push({ kind: 'tier_currency', tierId: tier.id });
    }
  }
  if (hotelEconomyConfig?.talent_currency_item_id === itemId) {
    out.push({ kind: 'talent_seal' });
  }
  if (hotelBattlePass?.exp_item_id === itemId) {
    out.push({ kind: 'bp_exp' });
  }
  if (hotelWeeklyCredits?.credit_item_id === itemId) {
    out.push({ kind: 'weekly_credit' });
  }
  if (itemId === 22220004 || itemId === 22240004) {
    out.push({ kind: 'bp_cosmetic' });
  }
  return out;
}

export function hilbertTagName(tagId: number, lang: Locale): string {
  const tag = hilbertTagById.get(tagId);
  return tag ? textOf(tag.names, lang) || `#${tagId}` : `#${tagId}`;
}

export function hilbertTeamsOfCharacter(charId: number): Array<{
  team: HilbertRecommendedTeam;
  role: 'main' | 'assist';
}> {
  const out: Array<{ team: HilbertRecommendedTeam; role: 'main' | 'assist' }> = [];
  for (const team of hilbertTeams) {
    if (team.main === charId) {
      out.push({ team, role: 'main' });
    } else if (team.assists.includes(charId)) {
      out.push({ team, role: 'assist' });
    }
  }
  return out;
}

export function formatPctBp(bp: number): string {
  const pct = bp / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, '');
}

export function formatHilbertBfEffect(eff: HilbertBfEffect, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  const trig = pack.trigger[eff.trigger] ?? pack.trigger.other;
  const tgt = pack.target[eff.target] ?? eff.target;
  let core = '';
  if (eff.kind === 'stat_buff' && eff.stat) {
    if (eff.stat === 'DEF_Damage_Sub_Rate' && eff.value < 0) {
      core = `${pack.vulnLabel} +${formatPctBp(Math.abs(eff.value))}%`;
    } else if (eff.stat === 'DEF_Damage_Sub_Rate' && eff.value > 0) {
      core = `${pack.dmgReduceLabel} +${formatPctBp(eff.value)}%`;
    } else if (eff.stat === 'DEF_Multi' && eff.value < 0) {
      core = `${pack.defShredLabel} -${formatPctBp(Math.abs(eff.value))}%`;
    } else {
      const sname = pack.stat[eff.stat] ?? eff.stat;
      const sign = eff.value >= 0 ? '+' : '-';
      core = `${sname} ${sign}${formatPctBp(Math.abs(eff.value))}%`;
    }
  } else if (eff.kind === 'shield_causer_hp') {
    core = pack.shieldCauserHp.replace('{pct}', formatPctBp(eff.value));
  } else if (eff.kind === 'hot_causer_hp') {
    core = pack.hotCauserHp
      .replace('{pct}', formatPctBp(eff.value))
      .replace('{tick}', String(eff.tick_sec || 1));
  } else if (eff.kind === 'instant_heal_causer_hp') {
    core = pack.instantHealCauserHp.replace('{pct}', formatPctBp(eff.value));
  } else if (eff.kind === 'stun_flat') {
    core = pack.stunFlat.replace('{val}', String(eff.value));
  }

  const tail: string[] = [];
  if (eff.duration_sec > 0) {
    tail.push(pack.durationSec.replace('{sec}', String(eff.duration_sec)));
  } else if (eff.duration_sec < 0) {
    tail.push(pack.permanent);
  }
  if (eff.cooldown_sec > 0) {
    tail.push(pack.cooldownSec.replace('{cd}', String(eff.cooldown_sec)));
  }
  const suffix = tail.length > 0 ? ` (${tail.join(' · ')})` : '';
  return `${trig} → ${tgt}: ${core}${suffix}`;
}

export function formatHilbertBfEffectShort(eff: HilbertBfEffect, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  const tgt = pack.target[eff.target] ?? eff.target;
  let core = '';
  if (eff.kind === 'stat_buff' && eff.stat) {
    if (eff.stat === 'DEF_Damage_Sub_Rate' && eff.value < 0) {
      core = `${pack.vulnLabel} +${formatPctBp(Math.abs(eff.value))}%`;
    } else if (eff.stat === 'DEF_Damage_Sub_Rate' && eff.value > 0) {
      core = `${pack.dmgReduceLabel} +${formatPctBp(eff.value)}%`;
    } else if (eff.stat === 'DEF_Multi' && eff.value < 0) {
      core = `${pack.defShredLabel} -${formatPctBp(Math.abs(eff.value))}%`;
    } else {
      const sname = pack.stat[eff.stat] ?? eff.stat;
      const sign = eff.value >= 0 ? '+' : '-';
      core = `${sname} ${sign}${formatPctBp(Math.abs(eff.value))}%`;
    }
  } else if (eff.kind === 'shield_causer_hp') {
    core = pack.shieldCauserHp.replace('{pct}', formatPctBp(eff.value));
  } else if (eff.kind === 'hot_causer_hp') {
    core = pack.hotCauserHp
      .replace('{pct}', formatPctBp(eff.value))
      .replace('{tick}', String(eff.tick_sec || 1));
  } else if (eff.kind === 'instant_heal_causer_hp') {
    core = pack.instantHealCauserHp.replace('{pct}', formatPctBp(eff.value));
  } else if (eff.kind === 'stun_flat') {
    core = pack.stunFlat.replace('{val}', String(eff.value));
  }
  const dur =
    eff.duration_sec > 0
      ? ` · ${pack.durationSec.replace('{sec}', String(eff.duration_sec))}`
      : eff.duration_sec < 0
        ? ` · ${pack.permanent}`
        : '';
  return `${tgt} ${core}${dur}`;
}

export function formatHilbertAnomaly(anom: HilbertAnomaly, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  let tpl = pack.anomalies[anom.code] ?? anom.code;
  const p = anom.params ?? {};
  if (p.pct != null) tpl = tpl.replace('{pct}', String(p.pct));
  if (p.value != null) tpl = tpl.replace('{value}', String(p.value));
  if (typeof p.master_tag === 'number') tpl = tpl.replace('{master}', hilbertTagName(p.master_tag, lang));
  if (typeof p.recommend_tag === 'number') tpl = tpl.replace('{rec}', hilbertTagName(p.recommend_tag, lang));
  return tpl;
}

export function formatHilbertSummon(s: HilbertSummon, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  const parts: string[] = [];
  if (s.birth_sec > 0) parts.push(pack.summonBirth.replace('{s}', String(s.birth_sec)));
  if (s.loop_sec > 0) parts.push(pack.summonLoop.replace('{s}', String(s.loop_sec)));
  if (s.destroy_sec > 0) parts.push(pack.summonDestroy.replace('{s}', String(s.destroy_sec)));
  if (s.period_sec != null && s.period_sec > 0) parts.push(pack.summonPeriod.replace('{s}', String(s.period_sec)));
  return parts.join(' · ') || '—';
}

export function formatHilbertEmbeddedBuff(b: HilbertEmbeddedBuff, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  const minR = b.scale_rates[0] ?? 0;
  const maxR = b.scale_rates[b.scale_rates.length - 1] ?? minR;
  const minF = Math.round(b.flat_values[0] ?? 0);
  const maxF = Math.round(b.flat_values[b.flat_values.length - 1] ?? minF);
  const tpl = b.kind === 'team_shield_causer_hp' ? pack.embeddedTeamShield : pack.embeddedHot;
  let text = tpl
    .replace('{min}', Number(minR.toFixed(2)).toString())
    .replace('{max}', Number(maxR.toFixed(2)).toString())
    .replace('{fmin}', String(minF))
    .replace('{fmax}', String(maxF))
    .replace('{dur}', String(b.duration_sec));
  if (b.super_armor) text += ` · ${pack.superArmor}`;
  return text;
}

export function formatHilbertGroupBadge(group: HilbertThemeGroup, lang: Locale): string {
  const pack = HILBERT_STRINGS[lang];
  const diffs = group.difficulties;
  const lvs = group.recommend_levels;
  const dRange = diffs.length > 1 ? `${diffs[0]}–${diffs[diffs.length - 1]}` : String(diffs[0] ?? '');
  const lRange = lvs.length > 1 ? `${lvs[0]}–${lvs[lvs.length - 1]}` : String(lvs[0] ?? '');
  const parts: string[] = [];
  if (dRange) parts.push(pack.diffRange.replace('{range}', dRange));
  if (lRange) parts.push(pack.recLvRange.replace('{range}', lRange));
  return parts.join(' · ');
}

// ============================================================
// Catalysts (Gems) — 269 total -> 78 public active_pool + 191 archived
// ============================================================

export const gemData = loadWikiJson<{
  display_name: LocalizedText;
  status_counts?: Record<string, number>;
  mode_groups: Array<{ mode_type: number; items: Gem[] }>;
}>('wpgem.json');

export const allGems: Gem[] = [...gemData.mode_groups.flatMap((group) => group.items)].sort(
  (a, b) => a.id - b.id,
);
const gemVis = summarizeGems(allGems);

export const publicGems: Gem[] = gemVis.publicGems;
export const archivedGems: Gem[] = gemVis.archivedGems;
export const gemVisibilitySummary: GemVisibilitySummary = gemVis.summary;
export const gemById = new Map<number, Gem>(allGems.map((entry) => [entry.id, entry]));
export const publicGemIndexById = new Map<number, number>(
  publicGems.map((entry, idx) => [entry.id, idx]),
);
/** 默认公开催化剂集合（78 枚 active_pool） */
export const gems: Gem[] = publicGems;

// Talent backlinks for gems & relics
const gemUnlockTalentsMap = new Map<number, TalentNode[]>();
const relicUnlockTalentsMap = new Map<number, TalentNode[]>();
for (const tn of talentNodes) {
  for (const gid of tn.gem_ids ?? []) {
    const arr = gemUnlockTalentsMap.get(gid) ?? [];
    arr.push(tn);
    gemUnlockTalentsMap.set(gid, arr);
  }
  for (const rid of tn.relic_ids ?? []) {
    const arr = relicUnlockTalentsMap.get(rid) ?? [];
    arr.push(tn);
    relicUnlockTalentsMap.set(rid, arr);
  }
}

export function talentsUnlockingGem(gemId: number): TalentNode[] {
  return gemUnlockTalentsMap.get(gemId) ?? [];
}

export function talentsUnlockingRelic(relicId: number): TalentNode[] {
  return relicUnlockTalentsMap.get(relicId) ?? [];
}

// ============================================================
// Blessings (Privilege Cards) — 181 total -> 126 public + 55 archived
// ============================================================

export const blessingData = loadWikiJson<{
  display_name: LocalizedText;
  status_counts?: Record<string, number>;
  categories: Array<{ category_index: number; items: Blessing[] }>;
}>('wantedposterbless.json');

/** 全部非占位礼宾卡（181 张，按 ID 排序；供全量直达路由与历史查考使用） */
export const allBlessings: Blessing[] = [
  ...blessingData.categories.flatMap((category) => category.items),
].sort((a, b) => a.id - b.id);

const blessingVis = summarizeBlessings(allBlessings);

/** 公开实装礼宾卡（126 张 = 96 现行商店 + 30 角色专属；供列表、统计、搜索、站点地图与上下页流转统一消费） */
export const publicBlessings: Blessing[] = blessingVis.publicBlessings;
export const archivedBlessings: Blessing[] = blessingVis.archivedBlessings;
export const blessingVisibilitySummary: BlessingVisibilitySummary = blessingVis.summary;
export const blessingById = new Map<number, Blessing>(allBlessings.map((entry) => [entry.id, entry]));
export const publicBlessingIndexById = new Map<number, number>(
  publicBlessings.map((entry, idx) => [entry.id, idx]),
);
/** 默认公开礼宾卡集合别名（等价于 publicBlessings） */
export const blessings: Blessing[] = publicBlessings;

export function blessingVisibilityOf(blessing: Blessing): BlessingVisibilityDecision {
  return classifyBlessingVisibility(blessing);
}

export function blessingQualityLabel(blessing: Blessing, lang: Locale): string {
  const tier = blessingQualityTier(blessing);
  return BLESSING_STRINGS[lang].quality[tier] ?? BLESSING_STRINGS.en.quality[tier];
}

export function blessingArchetypeLabel(key: string | null | undefined, lang: Locale): string {
  if (!key) return '';
  return BLESSING_STRINGS[lang].archetype[key] ?? BLESSING_STRINGS.en.archetype[key] ?? key;
}

export function blessingRoleLabel(key: string | null | undefined, lang: Locale): string {
  if (!key) return '';
  return BLESSING_STRINGS[lang].role[key] ?? BLESSING_STRINGS.en.role[key] ?? key;
}

export function blessingStatusLabel(status: string | null | undefined, lang: Locale): string {
  if (!status) return '';
  return BLESSING_STRINGS[lang].status[status] ?? BLESSING_STRINGS.en.status[status] ?? status;
}

export function blessingArchiveNotice(status: string | null | undefined, lang: Locale): string {
  const pack = BLESSING_STRINGS[lang].archiveNotice;
  if (status === 'legacy_cbt_tiered') return pack.legacy_cbt_tiered;
  return pack.unpooled_legacy_shop;
}

export function blessingAnomalyText(code: string, lang: Locale): string {
  return BLESSING_STRINGS[lang].anomalies[code] ?? BLESSING_STRINGS.en.anomalies[code] ?? code;
}

export function blessingDescText(blessing: Blessing, lang: Locale): string {
  return fillParams(textOf(blessing.descriptions, lang), blessing.desc_values ?? []);
}

export function blessingBriefText(blessing: Blessing, lang: Locale): string {
  const brief = blessing.brief_descriptions ? textOf(blessing.brief_descriptions, lang) : '';
  if (brief) return fillParams(brief, blessing.desc_values ?? []);
  return blessingDescText(blessing, lang);
}

// ============================================================
// Relics (Mementos) — 54 total -> 28 public + 26 archived
// ============================================================

export const relicData = loadWikiJson<{
  display_name: LocalizedText;
  status_counts?: Record<string, number>;
  all_relics: Relic[];
}>('wantedposterrelic.json');

export const allRelics: Relic[] = [...relicData.all_relics].sort((a, b) => a.id - b.id);
const relicVis = summarizeRelics(allRelics);

export const publicRelics: Relic[] = relicVis.publicRelics;
export const archivedRelics: Relic[] = relicVis.archivedRelics;
export const relicVisibilitySummary: RelicVisibilitySummary = relicVis.summary;
export const relicById = new Map<number, Relic>(allRelics.map((entry) => [entry.id, entry]));
export const publicRelicIndexById = new Map<number, number>(
  publicRelics.map((entry, idx) => [entry.id, idx]),
);
/** 默认公开纪念品集合（28 件 = 25 active_shop + 3 active_negative_event） */
export const relics: Relic[] = publicRelics;

export function relicQualityLabel(quality: number, lang: Locale): string {
  const q = (quality >= 1 && quality <= 4 ? quality : 2) as 1 | 2 | 3 | 4;
  return RELIC_STRINGS[lang].quality[q] ?? RELIC_STRINGS.en.quality[q];
}

export function relicStatusLabel(status: string | null | undefined, lang: Locale): string {
  if (!status) return '';
  const pack = RELIC_STRINGS[lang].status as Record<string, string>;
  return pack[status] ?? (RELIC_STRINGS.en.status as Record<string, string>)[status] ?? status;
}

export function relicArchiveNotice(lang: Locale): string {
  return RELIC_STRINGS[lang].archiveNotice;
}

export function relicDescText(relic: Relic, lang: Locale): string {
  return fillParams(textOf(relic.descriptions, lang), relic.desc_values ?? []);
}

export function relicBriefText(relic: Relic, lang: Locale): string {
  const brief = relic.brief_descriptions ? textOf(relic.brief_descriptions, lang) : '';
  if (brief) return fillParams(brief, relic.desc_values ?? []);
  return relicDescText(relic, lang);
}

// ============================================================
// Shared helpers & Gem helpers
// ============================================================

export function fillParams(text: string, values: string[]): string {
  let result = text;
  values.forEach((value, index) => {
    result = result.replace(new RegExp(`\\{${index}\\}`, 'g'), value);
  });
  return result;
}

export function gemName(gem: Gem, lang: Locale): string {
  return textOf(gem.names, lang) || `Gem ${gem.id}`;
}

export function gemTypeName(gem: Gem, lang: Locale): string {
  if (gem.gem_type_info?.names) {
    const resolved = textOf(gem.gem_type_info.names, lang);
    if (resolved) return resolved;
  }
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  return isZhLike
    ? gem.gem_type_info?.name || ''
    : gem.gem_type_info?.name_en || gem.gem_type_info?.name || '';
}

export function gemModeName(gem: Gem, lang: Locale): string {
  const m = (gem.mode_type === 1 || gem.mode_type === 2 || gem.mode_type === 3 ? gem.mode_type : 1) as 1 | 2 | 3;
  return GEM_STRINGS[lang].mode[m] ?? GEM_STRINGS.en.mode[m];
}

export function gemStatusLabel(status: string | null | undefined, lang: Locale): string {
  if (!status) return '';
  const pack = GEM_STRINGS[lang].status as Record<string, string>;
  return pack[status] ?? (GEM_STRINGS.en.status as Record<string, string>)[status] ?? status;
}

export function gemArchiveNotice(status: string | null | undefined, lang: Locale): string {
  const pack = GEM_STRINGS[lang].archiveNotice;
  if (status === 'unpooled_draft') return pack.unpooled_draft;
  return pack.legacy_cbt;
}

export function gemDescriptionAtLevel(
  gem: Gem,
  level: number,
  lang: Locale,
): string {
  const base = textOf(gem.descriptions, lang);
  const params = gem.level_params?.[String(level)] ?? [];
  let result = base;
  for (const param of params) {
    result = result.replace(new RegExp(`\\{${param.index - 1}\\}`, 'g'), param.value_formatted);
  }
  return result;
}

export function gemBriefText(gem: Gem, lang: Locale): string {
  const brief = gem.brief_descriptions ? textOf(gem.brief_descriptions, lang) : '';
  if (brief) return brief;
  return gemDescriptionAtLevel(gem, gem.level_default, lang);
}

export function gemLevels(gem: Gem): number[] {
  const levels: number[] = [];
  for (let level = gem.level_default; level <= gem.level_max; level += 1) levels.push(level);
  return levels;
}

export function gemTags(gem: Gem, lang: Locale): string[] {
  return (gem.tags ?? [])
    .map((tag) => textOf(tag.names, lang))
    .filter(Boolean);
}

export function sourceGemsOf(gem: Gem): Gem[] {
  const sources = gem.source_gems ?? [];
  return sources
    .map((source) => gemById.get(source.gem_id))
    .filter((entry): entry is Gem => Boolean(entry));
}

export function evolutionChildrenOf(gem: Gem): Gem[] {
  return (gem.evolution_children ?? [])
    .map((cid) => gemById.get(cid))
    .filter((entry): entry is Gem => Boolean(entry));
}

export function gemTypeOptions(): Array<{ key: number; names: Partial<LocalizedText>; color: string; count: number }> {
  const map = new Map<number, { key: number; names: Partial<LocalizedText>; color: string; count: number }>();
  for (const gem of publicGems) {
    const info = gem.gem_type_info;
    let entry = map.get(gem.gem_type);
    if (!entry) {
      entry = {
        key: gem.gem_type,
        names: info?.names ?? { zh: info?.name || String(gem.gem_type), en: info?.name_en || info?.name || '' },
        color: info?.color ? `#${info.color.replace(/^#/, '')}` : '',
        count: 0,
      };
      map.set(gem.gem_type, entry);
    }
    entry.count += 1;
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function gemModeOptions(): Array<{ key: 1 | 2; count: number }> {
  const counts = new Map<number, number>();
  for (const gem of publicGems) {
    counts.set(gem.mode_type, (counts.get(gem.mode_type) ?? 0) + 1);
  }
  return ([1, 2] as const)
    .filter((k) => (counts.get(k) ?? 0) > 0)
    .map((key) => ({ key, count: counts.get(key)! }));
}

export function gemTagOptions(): Array<{ key: number; names: LocalizedText; count: number }> {
  const map = new Map<number, { key: number; names: LocalizedText; count: number }>();
  for (const gem of publicGems) {
    for (const tag of gem.tags ?? []) {
      let entry = map.get(tag.tag_id);
      if (!entry) {
        entry = { key: tag.tag_id, names: tag.names, count: 0 };
        map.set(tag.tag_id, entry);
      }
      entry.count += 1;
    }
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function blessingName(blessing: Blessing, lang: Locale): string {
  return textOf(blessing.names, lang) || `Blessing ${blessing.id}`;
}

export function relicName(relic: Relic, lang: Locale): string {
  return textOf(relic.names, lang) || `Relic ${relic.id}`;
}
