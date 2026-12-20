import type { Locale } from './i18n';
import type { SkillAttack } from './characters';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { BLESSING_STRINGS, HILBERT_STRINGS } from './hotelStrings';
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

export {
  textOf,
  BLESSING_ARCHETYPE_ORDER,
  BLESSING_POOL_ORDER,
  BLESSING_QUALITY_ORDER,
  BLESSING_ROLE_ORDER,
  blessingQualityTier,
  classifyBlessingVisibility,
  formatFinalDamagePct,
  isPublicBlessing,
  isTalentUnlockedBlessing,
  type BlessingArchetypeKey,
  type BlessingPoolFilter,
  type BlessingRoleKey,
  type BlessingStatus,
  type BlessingVisibilityDecision,
  type BlessingVisibilitySummary,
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

export interface Gem {
  id: number;
  sort_id: number;
  mode_type: number;
  gem_type: number;
  gem_type_info: { name: string; name_en: string; color: string; icon: string };
  level_default: number;
  level_max: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  level_params: Record<string, GemLevelParam[]>;
  icon: string | null;
  tags: GemTag[];
  source_gems: GemSource[];
  mode_type_desc: string;
  mode_type_desc_en: string;
  cost: number[];
  affix_ids: number[];
  pool_groups: number[];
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
  desc_values: string[];
  quality: number;
  quality_name: string;
  quality_short: string;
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

export interface HotelData {
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  room_types: RoomType[];
  talent_nodes: TalentNode[];
  hilbert_tags?: HilbertTag[];
  hilbert_themes?: HilbertTheme[];
  recommended_teams?: HilbertRecommendedTeam[];
  character_profiles?: HilbertCharacterProfile[];
}

export const hotelData = loadWikiJson<HotelData>('hotel.json');

export const roomTypes = [...hotelData.room_types].sort((a, b) =>
  a.key.localeCompare(b.key),
);
export const talentNodes = [...hotelData.talent_nodes].sort((a, b) => a.id - b.id);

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

export const gemData = loadWikiJson<{
  display_name: LocalizedText;
  mode_groups: Array<{ mode_type: number; items: Gem[] }>;
}>('wpgem.json');

export const gems: Gem[] = [...gemData.mode_groups.flatMap((group) => group.items)].sort(
  (a, b) => a.id - b.id,
);
const gemById = new Map(gems.map((entry) => [entry.id, entry]));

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

export const relicData = loadWikiJson<{
  display_name: LocalizedText;
  all_relics: Relic[];
}>('wantedposterrelic.json');

export const relics: Relic[] = [...relicData.all_relics].sort((a, b) => a.id - b.id);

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
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  return isZhLike
    ? gem.gem_type_info?.name || ''
    : gem.gem_type_info?.name_en || gem.gem_type_info?.name || '';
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

export function gemModeName(gem: Gem, lang: Locale): string {
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  return isZhLike
    ? gem.mode_type_desc || ''
    : gem.mode_type_desc_en || gem.mode_type_desc || '';
}

export function sourceGemsOf(gem: Gem): Gem[] {
  const sources = gem.source_gems ?? [];
  return sources
    .map((source) => gemById.get(source.gem_id))
    .filter((entry): entry is Gem => Boolean(entry));
}

export function gemTypeOptions(): Array<{ key: number; name: string; nameEn: string; count: number }> {
  const map = new Map<number, { key: number; name: string; nameEn: string; count: number }>();
  for (const gem of gems) {
    const info = gem.gem_type_info;
    let entry = map.get(gem.gem_type);
    if (!entry) {
      entry = { key: gem.gem_type, name: info?.name || String(gem.gem_type), nameEn: info?.name_en || '', count: 0 };
      map.set(gem.gem_type, entry);
    }
    entry.count += 1;
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function gemModeOptions(): Array<{ key: number; name: string; nameEn: string; count: number }> {
  const map = new Map<number, { key: number; name: string; nameEn: string; count: number }>();
  for (const gem of gems) {
    let entry = map.get(gem.mode_type);
    if (!entry) {
      entry = { key: gem.mode_type, name: gem.mode_type_desc, nameEn: gem.mode_type_desc_en, count: 0 };
      map.set(gem.mode_type, entry);
    }
    entry.count += 1;
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function gemTagOptions(): Array<{ key: number; names: LocalizedText; count: number }> {
  const map = new Map<number, { key: number; names: LocalizedText; count: number }>();
  for (const gem of gems) {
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
