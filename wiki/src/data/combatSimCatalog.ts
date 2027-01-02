/**
 * Silver Palace Combat Simulator — Build-Time 12-Locale Entity Catalog (P5)
 *
 * Reuses existing WikiOutput 12-language entity names (characters, motives, enemies)
 * so WikiOutput/combat/ shards contain ZERO duplicated localization text.
 * Pure Node/Astro dual-compatible (runs identically under Node 24 native TS & Astro 5).
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LOCALES, type Locale } from './i18n.ts';
import type {
  CharacterCombatShard,
  CombatCore,
  CombatManifest,
  CombatStagesPack,
  CoreReactorWorldLevelCap,
  EnemyCombatShard,
} from '../combat/contracts.ts';
import type { FidelityTier } from '../combat/customizers.ts';

export type LocaleNameMap = Readonly<Record<Locale, string>>;

export interface SimSkillOption {
  readonly skillId: string;
  readonly actionSlug: string;
  readonly group: string;
  readonly primarySkillType: string;
  readonly resType: string;
  readonly resCount: number;
  readonly needTag: number | null;
  readonly defaultTrigger: 'Pressed' | 'Released' | 'Hold';
  readonly labels: { readonly zh: string; readonly en: string };
}

export interface SimMotiveSubAttrOption {
  readonly attr: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly value: number;
  readonly isFlat: boolean;
}

export interface SimMotiveEffectOption {
  readonly nameZh: string;
  readonly nameEn: string;
  readonly descZh: string;
  readonly descEn: string;
}

export interface SimMotiveOption {
  readonly motiveId: number;
  readonly rarity: number;
  readonly names: LocaleNameMap;
  readonly icon?: string | null;
  readonly surface?: string | null;
  readonly identityId?: number | null;
  readonly maxBreakLevel: number;
  readonly maxRefineLevel: number;
  readonly baseAtk: number;
  readonly baseMaxHp: number;
  readonly subAttrs: readonly SimMotiveSubAttrOption[];
  readonly refineScales: readonly number[];
  readonly affixByRefine: Readonly<Record<string, readonly string[]>>;
  readonly effectsByRefine?: Readonly<Record<string, SimMotiveEffectOption>>;
  readonly sameEffectPeerIds?: readonly number[];
}

export interface SimTalentAttrNodeOption {
  readonly nodeId: number;
  readonly unlockLevel: number;
  readonly parentIds: readonly number[];
  readonly attr: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly value: number;
  readonly isFlat: boolean;
}

export interface SimConstellationAttrOption {
  readonly attr: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly value: number;
  readonly isFlat: boolean;
}

export interface SimConstellationTierOption {
  readonly tier: number;
  readonly nameZh?: string;
  readonly nameEn?: string;
  readonly descZh?: string;
  readonly descEn?: string;
  readonly attributes: readonly SimConstellationAttrOption[];
  readonly affixIds: readonly string[];
}

export interface SimElementDef {
  readonly id: number;
  readonly key: string;
  readonly names: LocaleNameMap;
  readonly icon: string | null;
  readonly colorIcon: string | null;
  readonly color: string | null;
}

export interface SimIdentityDef {
  readonly id: number;
  readonly names: LocaleNameMap;
  readonly icon: string | null;
  readonly whiteIcon: string | null;
}

export interface SimPersonaBadgePair {
  readonly normal: string | null;
  readonly selected: string | null;
}

export type SimResourceDisplayMode = 'bar' | 'pips' | 'timer';

export interface SimCharacterResourceMeta {
  readonly id: string;
  readonly names: LocaleNameMap;
  readonly displayMode: SimResourceDisplayMode;
  readonly displayMax?: number;
  readonly unit?: string;
  readonly thresholds?: readonly number[];
  readonly isInternal?: boolean;
}

export interface SimCharacterCatalogEntry {
  readonly characterId: string;
  readonly names: LocaleNameMap;
  readonly avatar: string | null;
  readonly hudBust?: string | null;
  readonly portrait?: string | null;
  readonly elementId: number | null;
  readonly identityId?: number | null;
  readonly rarity: number | null;
  readonly permanentLiquidMax: number;
  readonly ultimateCostLiquid: number;
  readonly fidelity: FidelityTier;
  readonly whitelisted: boolean;
  readonly skillIcons?: Readonly<Record<number, string | null>>;
  readonly skills: readonly SimSkillOption[];
  readonly motives: readonly SimMotiveOption[];
  readonly passiveSkillName?: LocaleNameMap | null;
  readonly passiveDescZh?: string;
  readonly passiveDescEn?: string;
  readonly passiveAffixIds?: readonly string[];
  readonly talentAttrNodes: readonly SimTalentAttrNodeOption[];
  readonly constellationTiers: readonly SimConstellationTierOption[];
}

export interface SimEnemyCatalogEntry {
  readonly elementResistancesBp?: Readonly<Record<string, number>>;
  readonly enemyId: string;
  readonly icon?: string | null;
  readonly isCustomDummy: boolean;
  readonly monsterType: string;
  readonly isBoss: boolean;
  readonly growthTableId?: number | null;
  readonly baseStats?: Readonly<Record<string, number>>;
  readonly resonanceResBp?: number;
  readonly unStunDamSubRateBp?: number;
  readonly baseTenacity: number;
  readonly maxStun: number;
  readonly resonanceThreshold: number;
  readonly names: LocaleNameMap;
  readonly scenarios: readonly {
    readonly key: string;
    readonly attackIntervalSec: number;
    readonly skillTagIds: readonly number[];
  }[];
  readonly moves: readonly {
    readonly skillTagId: number;
    readonly canClash: boolean;
    readonly parryStunAdd: number;
    readonly resetCounterattack: boolean;
    readonly hasVulnerableWindow: boolean;
    readonly labels: { readonly zh: string; readonly en: string };
  }[];
}

export interface SimReactorCatalystOption {
  readonly id: number;
  readonly rarity: number;
  readonly gemType: number;
  readonly synergyGroup: string | null;
  readonly synergyRole: 'core' | 'enhancer' | 'team_payoff' | null;
  readonly names: LocaleNameMap;
  readonly descZh: string;
  readonly descEn: string;
  readonly icon: string | null;
  readonly affixIds: readonly string[];
}

export interface SimReactorSynergyOption {
  readonly key: string;
  readonly names: LocaleNameMap;
  readonly gemType: number;
  readonly coreId: number;
  readonly catalystIds: readonly number[];
}

export interface SimReactorGemTypeDef {
  readonly id: number;
  readonly key: string;
  readonly color: string | null;
  readonly icon: string | null;
  readonly names: LocaleNameMap;
}

export interface SimReactorCatalog {
  readonly maxPerCharacter: number;
  readonly slotCosts: readonly number[];
  readonly maxTeamPower: number;
  readonly worldLevelCaps: readonly CoreReactorWorldLevelCap[];
  readonly prerequisites: Readonly<Record<string, number>>;
  readonly gemTypes?: readonly SimReactorGemTypeDef[];
  readonly synergyGroups: readonly SimReactorSynergyOption[];
  readonly catalysts: readonly SimReactorCatalystOption[];
}

export interface SimRoomAffixOption {
  readonly affixId: string;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly descZh: string;
  readonly descEn: string;
}

export interface SimStagePresetOption {
  readonly id: string;
  readonly category: 'featured' | 'benchmark' | 'brainstorm' | 'long_term';
  readonly featured: boolean;
  readonly names: LocaleNameMap;
  readonly abyssId?: number;
  readonly roomId?: number;
  readonly layerIndex?: number;
  readonly half?: number;
  readonly primaryEnemyId: string;
  readonly sourceArchetypeId: string;
  readonly hasEnemyMoveShard: boolean;
  readonly targetCount: number;
  readonly level: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly defense: number;
  readonly elementRes: number;
  readonly resonanceRes: number;
  readonly abnormalThreshold: number;
  readonly maxStun: number;
  readonly stunTimeMs: number;
  readonly staticWeakenDurationMs: number;
  readonly envTeamAtkPctBp: number;
  readonly initialFullUlt: boolean;
  readonly roomAffixId?: string;
}

export interface SimEquipSuitOption {
  readonly pieceCounts?: readonly number[];
  readonly suitId: number;
  readonly names: LocaleNameMap;
  readonly descZh: string;
  readonly descEn: string;
  readonly icon: string | null;
  readonly affixIds: readonly string[];
}

export interface SimEquipStatDef {
  readonly type: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly baseValue: number;
  readonly isFlat: boolean;
  readonly refineId?: number;
}

export interface SimMainEquipVariant {
  readonly equipId: number;
  readonly rarity: number;
  readonly subCount: number;
  readonly affixId?: string;
  readonly pools: readonly number[];
  readonly mainStat: SimEquipStatDef;
  readonly subStats: readonly SimEquipStatDef[];
}

export interface SimMainEquipGroupOption {
  readonly key: string;
  readonly names: LocaleNameMap;
  readonly descZh: string;
  readonly descEn: string;
  readonly icon: string | null;
  readonly defaultRarity: number;
  readonly variants: Readonly<Record<number, SimMainEquipVariant>>;
}

export interface SimEnchantAttrSummary {
  readonly type: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly baseValue: number;
  readonly isFlat: boolean;
}

export interface SimEnchantSkillSummary {
  readonly skillTypes: readonly number[];
  readonly nameZh: string;
  readonly nameEn: string;
  readonly baseLevel: number;
}

export interface SimEnchantOption {
  readonly enchantId: number;
  readonly rarity: number;
  readonly maxLevel: number;
  readonly factors: readonly number[];
  readonly poolIds: readonly number[];
  readonly attrs: readonly SimEnchantAttrSummary[];
  readonly skillBonuses: readonly SimEnchantSkillSummary[];
  readonly labelZh: string;
  readonly labelEn: string;
}

export interface SimCustomStatOption {
  readonly type: string;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly isFlat: boolean;
  readonly step: number;
}

export interface SimEquipAttrLabel {
  readonly zh: string;
  readonly en: string;
  readonly isFlat: boolean;
  readonly icon?: string | null;
}

export interface SimEquipmentCatalog {
  readonly slots: Readonly<Record<number, LocaleNameMap>>;
  readonly suits: readonly SimEquipSuitOption[];
  readonly mainGroups: readonly SimMainEquipGroupOption[];
  readonly subIconsByKey?: Readonly<Record<string, string | null>>;
  readonly enchants: readonly SimEnchantOption[];
  readonly autoWear: Readonly<
    Record<string, { readonly suitIds: readonly number[]; readonly mainIds: readonly number[] }>
  >;
  readonly customStats: readonly SimCustomStatOption[];
  readonly refineTable?: Readonly<Record<string, readonly number[]>>;
  readonly subMainScale?: Readonly<
    Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>
  >;
  readonly subProfiles?: readonly (readonly [string, number, number, string, number, number])[];
  readonly subProfileByKey?: Readonly<Record<string, number>>;
  readonly attrLabels?: Readonly<Record<string, SimEquipAttrLabel>>;
}

export interface SimBuffLabel {
  readonly zh: string;
  readonly en: string;
}

export interface CombatSimEntityCatalog {
  readonly packHash: string;
  readonly schemaVersion: string;
  readonly gameBuild: string;
  readonly elements?: readonly SimElementDef[];
  readonly identities?: readonly SimIdentityDef[];
  readonly personaBadges?: Readonly<Record<string, SimPersonaBadgePair>>;
  readonly characterResources?: Readonly<Record<string, readonly SimCharacterResourceMeta[]>>;
  readonly characters: readonly SimCharacterCatalogEntry[];
  readonly enemies: readonly SimEnemyCatalogEntry[];
  readonly equipment: SimEquipmentCatalog;
  readonly reactor: SimReactorCatalog;
  readonly stages?: readonly SimStagePresetOption[];
  readonly roomAffixes?: readonly SimRoomAffixOption[];
  readonly buffLabels?: Readonly<Record<string, SimBuffLabel>>;
}

function toLocaleMap(
  raw: Partial<Record<Locale, string>> | undefined,
  fallback: string,
): LocaleNameMap {
  const zh = raw?.zh?.trim() || fallback;
  const en = raw?.en?.trim() || zh;
  const out = {} as Record<Locale, string>;
  for (const loc of LOCALES) {
    out[loc] = raw?.[loc]?.trim() || (loc === 'zh' ? zh : en);
  }
  return out;
}

function toWebpIcon(p: string | null | undefined): string | null {
  if (!p) return null;
  const normalized = p.startsWith('/') ? p : `/${p}`;
  if (!normalized.startsWith('/icons/')) return normalized;
  return normalized.replace(/\.(png|jpe?g)$/i, '.webp');
}

const SLUG_LABELS: Readonly<Record<string, { zh: string; en: string }>> = {
  munin_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  munin_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  munin_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  munin_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  munin_attack5: { zh: '重击 / 普攻 5', en: 'Heavy / Basic 5' },
  munin_attack6: { zh: '普攻 6 段', en: 'Basic Attack 6' },
  munin_attack7: { zh: '普攻 7 段', en: 'Basic Attack 7' },
  munin_attack8: { zh: '普攻 8 段', en: 'Basic Attack 8' },
  munin_rushattack: { zh: '冲刺攻击', en: 'Dash Attack' },
  munin_focusattack1: { zh: '聚焦射击', en: 'Focus Shot' },
  munin_focus_fromreadyn: { zh: '蓄力射击', en: 'Ready Focus' },
  munin_chargeshoot: { zh: '特殊扫射 (6连发)', en: 'Rapid Strafe (6-Shot)' },
  munin_chainskill: { zh: '连携技', en: 'Chain Skill' },
  munin_chaininskill: { zh: '入场连携', en: 'Chain-In Skill' },
  munin_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  munin_step_i: { zh: '原地踏步/闪避', en: 'Step Dodge' },
  munin_step_f: { zh: '前闪步', en: 'Step Forward' },
  munin_step_b: { zh: '后闪步', en: 'Step Back' },
  munin_stepcounter_b: { zh: '后撤反击步 (合轴)', en: 'Counter Step B (Coaxial)' },
  munin_stepcounterattack: { zh: '反击攻击', en: 'Counter Attack' },
  munin_perfectdodgeattack: { zh: '极限闪避反击', en: 'Perfect Dodge Counter' },
  gratia_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  gratia_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  gratia_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  gratia_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  gratia_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  gratia_selfskill: { zh: '战技 · 流动之盾 (团队护盾)', en: 'Skill · Flowing Shield (Team Shield)' },
  gratia_focusskill: { zh: '蓄力重击', en: 'Focus Heavy' },
  gratia_block: { zh: '举盾格挡 (持续)', en: 'Hold Block' },
  gratia_shieldattack: { zh: '盾击反打 (消耗盾库)', en: 'Shield Bash (Depot)' },
  gratia_ultimate: { zh: '爆发 · 绝对劝诫 (时停)', en: 'Ultimate · Time Stop' },
  gratia_chainskill: { zh: '连携技', en: 'Chain Skill' },
  gratia_step_i: { zh: '踏步化解/招架', en: 'Step Defuse / Parry' },
  gratia_step_f: { zh: '前踏步', en: 'Step Forward' },
  gratia_step_b: { zh: '后踏步', en: 'Step Back' },
  gratia_perfectdodge_attack: { zh: '极限闪避反击', en: 'Perfect Dodge Counter' },
  // 1002 Hugin
  hugin_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  hugin_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  hugin_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  hugin_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  hugin_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  hugin_chargeshoot: { zh: '特殊扫射 (6连发)', en: 'Rapid Strafe (6-Shot)' },
  hugin_focusattack1: { zh: '聚焦射击', en: 'Focus Shot' },
  hugin_focus_fromreadyn: { zh: '蓄力射击', en: 'Ready Focus' },
  hugin_chainskill: { zh: '连携技', en: 'Chain Skill' },
  hugin_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1003 Firtho
  firtho_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  firtho_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  firtho_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  firtho_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  firtho_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  firtho_selfskill: { zh: '战技', en: 'Skill' },
  firtho_enhancedselfskill: { zh: '强化战技 (自扣血)', en: 'Enhanced Skill (Self-Bleed)' },
  firtho_focusskill: { zh: '蓄力重击', en: 'Focus Heavy' },
  firtho_chainskill: { zh: '连携技', en: 'Chain Skill' },
  firtho_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1006 Lorin
  lorin_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  lorin_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  lorin_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  lorin_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  lorin_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  lorin_selfskill: { zh: '战技', en: 'Skill' },
  lorin_superselfskill: { zh: '强化战技', en: 'Enhanced Skill' },
  lorin_dodge_f: { zh: '前向闪避', en: 'Forward Dodge' },
  lorin_dodge: { zh: '后向闪避', en: 'Backward Dodge' },
  lorin_dodge_l: { zh: '左向闪避', en: 'Left Dodge' },
  lorin_dodge_r: { zh: '右向闪避', en: 'Right Dodge' },
  lorin_strafedodge: { zh: '扫射闪避 (回复弹药)', en: 'Strafe Dodge (Refill Depot)' },
  lorin_chainskill: { zh: '连携技', en: 'Chain Skill' },
  lorin_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1009 Captain Kaboom
  lisa_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  lisa_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  lisa_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  lisa_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  lisa_selfskill_press: { zh: '战技', en: 'Skill' },
  lisa_focusskill_l0: { zh: '蓄力射击', en: 'Focus Shot' },
  lisa_focusskill_l3: { zh: '满蓄力炮击', en: 'Full Focus Cannon' },
  lisa_chainskill: { zh: '连携技', en: 'Chain Skill' },
  lisa_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1016 Gucia
  guna_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  guna_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  guna_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  guna_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  guna_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  guna_skill: { zh: '战技', en: 'Skill' },
  guna_focus_fromreadyn: { zh: '蓄力释放 (消耗弹药)', en: 'Focus Release (Depot)' },
  guna_chainskill: { zh: '连携技', en: 'Chain Skill' },
  guna_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1004 Alf
  alf_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  alf_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  alf_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  alf_selfskillpre: { zh: '战技预备装填', en: 'Skill Prep' },
  alf_selfskillnew: { zh: '霰弹齐射 (7 弹丸)', en: 'Shotgun Blast (7 Pellets)' },
  alf_selfslideattack: { zh: '滑铲战技', en: 'Slide Skill' },
  alf_blastattack: { zh: '蓄力爆轰 (14 弹丸)', en: 'Focus Blast (14 Pellets)' },
  alf_chainskill: { zh: '连携技', en: 'Chain Skill' },
  alf_ultimatenewnew: { zh: '爆发 · 烈焰喷射', en: 'Ultimate · Flamethrower' },
  // 1007 Argos
  argos_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  argos_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  argos_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  argos_attack4_2: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  argos_e_ultimateenhanced: { zh: '强化战技 (群体陷阱)', en: 'Enhanced Skill (AoE Trap)' },
  argos_step_i: { zh: '踏步化解/招架', en: 'Step Defuse / Parry' },
  argos_chainskill: { zh: '连携技', en: 'Chain Skill' },
  argos_ultimate: { zh: '爆发 · 凛霜领域', en: 'Ultimate · Frost Field' },
  // 1008 Bentham
  bentham_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  bentham_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  bentham_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  bentham_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  bentham_focusskill_combohold: { zh: '蓄力冰浪连斩', en: 'Focus Ice Wave Combo' },
  bentham_chainskill: { zh: '连携技', en: 'Chain Skill' },
  bentham_ultimate: { zh: '爆发 · 执法者齐射', en: 'Ultimate · 3 Enforcers' },
  // 1010 Skink
  skink_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  skink_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  skink_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  skink_selfattack_1: { zh: '飞镖战技 1', en: 'Dart Skill 1' },
  skink_selfattack_hold: { zh: '长按飞镖连射', en: 'Hold Dart Barrage' },
  skink_chainskill: { zh: '连携技', en: 'Chain Skill' },
  skink_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1013 Susan
  susan_attack1: { zh: '普攻 1 段 (投射物)', en: 'Basic Attack 1 (Flyer)' },
  susan_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  susan_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  susan_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  susan_selfskill: { zh: '战技 (牵引)', en: 'Skill (Traction)' },
  susan_chainskill: { zh: '连携技', en: 'Chain Skill' },
  susan_ultimate: { zh: '爆发 · 牵引风暴', en: 'Ultimate · Traction Storm' },
  // 1503 Rex
  rex_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  rex_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  rex_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  rex_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  rex_focusskill: { zh: '蓄力突袭', en: 'Focus Strike' },
  rex_focusskill2: { zh: '双棍重击', en: 'Dual-Baton Heavy' },
  rex_chainskill: { zh: '连携技', en: 'Chain Skill' },
  rex_ultimate: { zh: '爆发 · 双犬协同', en: 'Ultimate · Dual Hounds' },
  // 1005 Grimm
  grimm_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  grimm_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  grimm_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  grimm_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  grimm_attack5: { zh: '普攻 5 段', en: 'Basic Attack 5' },
  grimm_skill_1: { zh: '战技 1 段 · 取景', en: 'Skill 1 · Framing' },
  grimm_skill_2: { zh: '战技 2 段 · 焦点追踪', en: 'Skill 2 · Focus Tracking' },
  grimm_strafe_p08_normal: { zh: '蓄力射击 · 闪光瓶', en: 'Charged Shot · Flash Bottle' },
  grimm_self: { zh: '后台协作报道', en: 'Backstage Assist' },
  grimm_chainskill: { zh: '连携技', en: 'Chain Skill' },
  grimm_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1011 Cordelia
  cordelia_attack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  cordelia_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  cordelia_attack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  cordelia_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  cordelia_specialcharge: { zh: '特殊充能 (+40 转速)', en: 'Special Rev (+40 RPM)' },
  cordelia_selfskill: { zh: '战技 · 电锯突进', en: 'Skill · Chainsaw Rush' },
  cordelia_focusskill_full: { zh: '蓄力重锯 · 旋锯召唤', en: 'Focus Heavy · Saw Summon' },
  cordelia_focusskill_lite: { zh: '轻蓄力斩击', en: 'Focus Lite' },
  cordelia_chainskill: { zh: '连携技', en: 'Chain Skill' },
  cordelia_ultimate: { zh: '爆发终结技', en: 'Ultimate' },
  // 1507 Morgane
  morgane_normalattack1: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  morgane_normalattack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  morgane_normalattack3: { zh: '普攻 3 段', en: 'Basic Attack 3' },
  morgane_normalattack4: { zh: '普攻 4 段 (叠苦痛)', en: 'Basic Attack 4 (Torment)' },
  morgane_normalattack5: { zh: '普攻 5 段 (叠苦痛)', en: 'Basic Attack 5 (Torment)' },
  morgane_skill: { zh: '战技 · 持续激光', en: 'Skill · Channel Laser' },
  morgane_heavyattack1: { zh: '蓄力重击 (引爆苦痛)', en: 'Focus Heavy (Detonate Torment)' },
  morgane_perfectdodgeattack: { zh: '极限闪避反击 (+3 苦痛)', en: 'Perfect Dodge Counter (+3 Torment)' },
  morgane_chainskill: { zh: '连携技 (+50 思绪)', en: 'Chain Skill (+50 Thought)' },
  morgane_ultimate: { zh: '爆发 · 终焉巨树', en: 'Ultimate · Terminal Tree' },
  // 1509 Tinsley
  tinsley_attack01_light: { zh: '普攻 1 段', en: 'Basic Attack 1' },
  tinsley_attack02_light: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  tinsley_attack03_light: { zh: '普攻 3 段 (+1 弹药)', en: 'Basic Attack 3 (+1 Round)' },
  tinsley_eskill_idle: { zh: '战技 · 枪形态 (三连/重射)', en: 'Skill · Gun Mode (Triple/Heavy)' },
  tinsley_eskill_attack01: { zh: '普攻 1 派生枪形态', en: 'NA1 -> Gun Mode' },
  tinsley_eskill_attack02: { zh: '普攻 2 派生枪形态', en: 'NA2 -> Gun Mode' },
  tinsley_eskill_attack03: { zh: '普攻 3 派生枪形态', en: 'NA3 -> Gun Mode' },
  tinsley_step_i: { zh: '踏步 / 退出枪形态', en: 'Step / Exit Gun Mode' },
  tinsley_chainskill: { zh: '连携技 (+1 弹药)', en: 'Chain Skill (+1 Round)' },
  tinsley_ultimate: { zh: '爆发 · 爆裂钉全引爆', en: 'Ultimate · Detonate All Nails' },
  // 1014 Feys / Faessy
  faessy_attack1: { zh: '普攻 1 段 (+15 慵懒感)', en: 'Basic Attack 1 (+15 Languor)' },
  faessy_attack2: { zh: '普攻 2 段 (+慵懒感)', en: 'Basic Attack 2 (+Languor)' },
  faessy_attack3: { zh: '普攻 3 段 (+慵懒感)', en: 'Basic Attack 3 (+Languor)' },
  faessy_attack4: { zh: '普攻 4 段 (+慵懒感)', en: 'Basic Attack 4 (+Languor)' },
  faessy_selfattack: { zh: '战技 · 怠惰射姿 (点射/长按连射)', en: 'Skill · Languor Stance (Tap/Hold Rapid)' },
  faessy_selfattack1: { zh: '战技 · 连续倾泻 (直入连射)', en: 'Skill · Direct Rapid Fire' },
  faessy_selfattakgp: { zh: '强化反击 · 释放压力', en: 'Enhanced Counter · Release Pressure' },
  faessy_selfattakgpfree: { zh: '自由释放压力', en: 'Free Release Pressure' },
  faessy_dodgeattack: { zh: '极限闪避反击 (+30 慵懒感)', en: 'Perfect Dodge Counter (+30 Languor)' },
  faessy_counterattack: { zh: '招架反击 (C6 +60 慵懒感)', en: 'Parry Counter (C6 +60 Languor)' },
  faessy_chainskill: { zh: '连携技 (满充慵懒感)', en: 'Chain Skill (Refill Languor)' },
  faessy_ultimate: { zh: '爆发 · 终极手提箱', en: 'Ultimate · Suitcase Drop' },
  // 1504 Red Rose / Rosy
  rosy_attack1: { zh: '普攻 1 段 (+1 花瓣)', en: 'Basic Attack 1 (+1 Petal)' },
  rosy_attack2: { zh: '普攻 2 段', en: 'Basic Attack 2' },
  rosy_attack3: { zh: '普攻 3 段 (+2 花瓣)', en: 'Basic Attack 3 (+2 Petals)' },
  rosy_attack4: { zh: '普攻 4 段', en: 'Basic Attack 4' },
  rosy_attack5: { zh: '普攻 5 段 (+3 花瓣)', en: 'Basic Attack 5 (+3 Petals)' },
  rosy_focusready: { zh: '蓄力射击 (+3 花瓣)', en: 'Focus Shot (+3 Petals)' },
  rosy_superfocusready: { zh: '战技 · 盛放序曲 (消花瓣得节律)', en: 'Skill · Bloom Prelude (Petals -> Rhythm)' },
  rosy_superself: { zh: '强化战技 · 深红烂漫 (生蔷薇花)', en: 'Enhanced Skill · Crimson Bloom (RosyFlowers)' },
  rosy_step_b: { zh: '后撤闪步 (C3 闪避生花)', en: 'Step Back (C3 Dodge Flower)' },
  rosy_step_f: { zh: '前突闪步 (C3 闪避生花)', en: 'Step Forward (C3 Dodge Flower)' },
  rosy_chainskill: { zh: '连携技 (+6 花瓣)', en: 'Chain Skill (+6 Petals)' },
  rosy_ultimate: { zh: '爆发 · 幕终盛放 (8 朵蔷薇花)', en: 'Ultimate · Finale Bloom (8 RosyFlowers)' },
  // 1501 Ashley
  ashley_attack1: { zh: '普攻 1 段 (+4 复仇之火)', en: 'Basic Attack 1 (+4 Vengeance)' },
  ashley_attack2: { zh: '普攻 2 段 (+复仇之火)', en: 'Basic Attack 2 (+Vengeance)' },
  ashley_attack3: { zh: '普攻 3 段 (+复仇之火)', en: 'Basic Attack 3 (+Vengeance)' },
  ashley_attack4: { zh: '普攻 4 段 (+2.5 复仇之火)', en: 'Basic Attack 4 (+2.5 Vengeance)' },
  ashley_attack5: { zh: '普攻 5 段 (+7 复仇之火)', en: 'Basic Attack 5 (+7 Vengeance)' },
  ashley_flareattack1: { zh: '淬火普攻 1 段', en: 'Quenched Basic 1' },
  ashley_flareattack2: { zh: '淬火普攻 2 段', en: 'Quenched Basic 2' },
  ashley_flareattack3: { zh: '淬火普攻 3 段', en: 'Quenched Basic 3' },
  ashley_flareattack4: { zh: '淬火普攻 4 段', en: 'Quenched Basic 4' },
  ashley_selfskill: { zh: '战技 · 复仇之火扫射 (积热能)', en: 'Skill · Vengeance Barrage (+Heat)' },
  ashley_enhancedselfskill: { zh: '强化蓄力攻击 (消 60 热能 / C3 叠层)', en: 'Enhanced Charge (60 Heat / C3 Stack)' },
  ashley_flareselfskill: { zh: '淬火战技 (20021 C1 +80% 终伤)', en: 'Quenched Skill (C1 +80% Final DMG)' },
  ashley_chainskill: { zh: '连携技 (+30 热能 / C4 +30% 攻)', en: 'Chain Skill (+30 Heat / C4 +30% ATK)' },
  ashley_ultimate: { zh: '爆发 · 俱焚之车 (进入淬火 12s)', en: 'Ultimate · Scorching Chariot (Enter Quenched 12s)' },
  ashley_ultimate2: { zh: '二段爆发 · 共燃于烬 (退出淬火)', en: 'Ultimate II · Burn to Ash (Exit Quenched)' },
  // 1505 Cynthia II
  cynthia_attack1: { zh: '普攻 1 段 · 吐司猫突击 (920)', en: 'Basic 1 · Toast Cat Strike (920)' },
  cynthia_attack2: { zh: '普攻 2 段 · 甜甜圈/蒂姆猫 (928/929)', en: 'Basic 2 · Donut/Timbit Cats (928/929)' },
  cynthia_attack3: { zh: '普攻 3 段 · 法棍猫连击 (952)', en: 'Basic 3 · Baguette Cat Barrage (952)' },
  cynthia_attack4: { zh: '普攻 4 段 · 旋转扫击 (C6 918)', en: 'Basic 4 · Spin Sweep (C6 918)' },
  cynthia_attack5: { zh: '普攻 5 段 · 协奏收尾 (4403 916 + QTE 5150)', en: 'Basic 5 · Finale (916 + QTE 5150)' },
  cynthia_focus: { zh: '蓄力 · 投掷糖果瓶 (954/955 挂甜度过量)', en: 'Focus · Candy Bottle (954/955 Debuff)' },
  cynthia_strafe_normal: { zh: '弹弓射击 (红/黄/三色糖果)', en: 'Slingshot Strafe (Red/Yellow/Tri-Color)' },
  cynthia_skill: { zh: '战技 · 节奏抛球 (5146/5150 + 团队增伤)', en: 'Skill · Rhythm Ball (5146/5150 + Team Buff)' },
  cynthia_skill_enhanced: { zh: '强化战技 · 满槽抛球 (5150 + 团队增伤)', en: 'Enhanced Skill · Full Ball (5150 + Team Buff)' },
  cynthia_chainskill: { zh: '连携技 (+100 槽)', en: 'Chain Skill (+100 Meter)' },
  cynthia_ultimate: { zh: '爆发 · 月亮坠落 (959/960 / C2 8s)', en: 'Ultimate · Moon Drop (959/960 / C2 8s)' },
};

const CUSTOM_STAT_OPTIONS: readonly SimCustomStatOption[] = [
  { type: 'ATK_Multi', labelZh: '攻击力 (%)', labelEn: 'ATK (%)', isFlat: false, step: 100 },
  { type: 'ATK_ADD', labelZh: '攻击力 (固定)', labelEn: 'ATK (Flat)', isFlat: true, step: 10 },
  { type: 'MAXHP_Multi', labelZh: '生命上限 (%)', labelEn: 'Max HP (%)', isFlat: false, step: 100 },
  { type: 'MAXHP_Add', labelZh: '生命上限 (固定)', labelEn: 'Max HP (Flat)', isFlat: true, step: 100 },
  { type: 'DEF_Multi', labelZh: '防御力 (%)', labelEn: 'DEF (%)', isFlat: false, step: 100 },
  { type: 'DEF_Add', labelZh: '防御力 (固定)', labelEn: 'DEF (Flat)', isFlat: true, step: 10 },
  { type: 'ATK_CriticalChance', labelZh: '暴击率 (%)', labelEn: 'Crit Rate (%)', isFlat: false, step: 100 },
  { type: 'ATK_CriticalDamage', labelZh: '暴击伤害 (%)', labelEn: 'Crit DMG (%)', isFlat: false, step: 100 },
  { type: 'ATK_Damage_Add_Rate', labelZh: '全伤害加成 (%)', labelEn: 'All DMG Bonus (%)', isFlat: false, step: 100 },
  { type: 'ATK_BasicAttackDamage_Add_Rate', labelZh: '普攻增伤 (%)', labelEn: 'Basic DMG (%)', isFlat: false, step: 100 },
  { type: 'ATK_SelfSkillDamage_Add_Rate', labelZh: '战技增伤 (%)', labelEn: 'Skill DMG (%)', isFlat: false, step: 100 },
  { type: 'ATK_UltimateDamage_Add_Rate', labelZh: '绝技增伤 (%)', labelEn: 'Ultimate DMG (%)', isFlat: false, step: 100 },
  { type: 'ATK_ChainSkillDamage_Add_Rate', labelZh: '奇袭/连携增伤 (%)', labelEn: 'Chain DMG (%)', isFlat: false, step: 100 },
  ...[
    ['ATK_Damage_Extra_Rate', '全伤加深', 'DMG Deepen'],
    ['ATK_FinalDamage_Add_Rate', '最终伤害', 'Final DMG'],
    ['ATK_IgnoreTargetDefence', '无视防御', 'Ignore DEF'],
    ['ATK_NonBreakDamage', '破势', 'Non-break DMG'],
    ['ATK_Abn_CriticalChance', '谐振暴击率', 'Resonance CRIT Rate'],
    ['ATK_Abn_CriticalDamage', '谐振暴击伤害', 'Resonance CRIT DMG'],
    ...Object.entries({ Fire: '燃烧', Ice: '凝结', Thunder: '电激', Gravity: '重力',
      Radiation: '辐射', Silver: '纯化', BlackIron: '腐化' }).flatMap(([key, name]) => [
      [`ATK_${key}Damage_Add_Rate`, name + '伤害', key + ' DMG'],
      [`ATK_${key}Damage_Extra_Rate`, name + '加深', key + ' Deepen'],
    ]),
  ].map(([type, zh, en]) => ({ type: type!, labelZh: zh + ' (%)', labelEn: en + ' (%)', isFlat: false, step: 100 })),
  { type: 'ATK_Pursue_BreakDEF', labelZh: '击破增势 (点)', labelEn: 'Break Exploit (pts)', isFlat: true, step: 50 },
  { type: 'Liquid_AbsorbRate', labelZh: '永液吸收效率 (%)', labelEn: 'Liquid Absorb (%)', isFlat: false, step: 100 },
];

interface CharOfficialSkillNames {
  readonly basicZh?: string;
  readonly basicEn?: string;
  readonly skillZh?: string;
  readonly skillEn?: string;
  readonly ultZh?: string;
  readonly ultEn?: string;
  readonly chainZh?: string;
  readonly chainEn?: string;
}

const DIR_LABELS: Readonly<Record<string, { zh: string; en: string }>> = {
  b: { zh: '后向', en: 'Back' },
  f: { zh: '前向', en: 'Forward' },
  l: { zh: '左向', en: 'Left' },
  r: { zh: '右向', en: 'Right' },
  i: { zh: '原地', en: 'In-Place' },
  inplace: { zh: '原地', en: 'In-Place' },
};

const SKILL_TYPE_CLASS_LABELS: Readonly<Record<string, { zh: string; en: string }>> = {
  SkillType_BaseAttack: { zh: '常规攻击动作', en: 'Basic Attack Action' },
  SkillType_FocusAttack: { zh: '蓄力攻击动作', en: 'Focus Attack Action' },
  SkillType_Skill: { zh: '战技动作', en: 'Skill Action' },
  SkillType_Ultimate: { zh: '绝技动作', en: 'Ultimate Action' },
  SkillType_ChainSkill: { zh: '奇袭/连携动作', en: 'Chain Skill Action' },
  SkillType_Execution: { zh: '处决动作', en: 'Execution Action' },
  SkillType_CounterAttack: { zh: '反击动作', en: 'Counter Action' },
  SkillType_PerfectDodgeAttack: { zh: '极限闪避反击', en: 'Perfect Dodge Counter' },
  SkillType_Step: { zh: '闪步动作', en: 'Step Dodge Action' },
  SkillType_Block: { zh: '招架/化解动作', en: 'Parry / Defuse Action' },
  SkillType_None: { zh: '特殊/待测动作', en: 'Special / Untested Action' },
};

/**
 * Verified non-modifier state / cooldown / stack marker buff annotations (C03).
 * Derived directly from compiled affix triggers and character customizers.
 */
const MARKER_BUFF_LABELS: Readonly<Record<string, SimBuffLabel>> = {
  '3049': { zh: '液银催化 · 奇袭触发计数标记', en: 'Reactor Catalyst · Chain Proc Mark' },
  '4011': { zh: '被动回能内置冷却标记', en: 'Passive Energy Regen CD Mark' },
  '4014': { zh: '普攻回能内置冷却标记', en: 'Basic Energy Regen CD Mark' },
  '10207': { zh: '库拉蒂 C4 · 招架/化解终伤增益标记', en: 'Gratia C4 · Parry Bonus Mark' },
  '100104': { zh: '雾宁/海基 C3 · 战技追加攻击标记', en: 'Munin/Hugin C3 · Skill Follow-Up Mark' },
  '100309': { zh: '法索 · 被动/命座层数标记', en: 'Firtho · Passive/Persona Stack Mark' },
  '100503': { zh: '红蔷薇 · 蔷薇花引爆增益冷却标记', en: 'Red Rose · Flower Detonation CD Mark' },
  '100701': { zh: '尔阁 · 爆发强化指令状态标记', en: 'Argos · Enhanced Ult Stance Mark' },
  '100710': { zh: '尔阁 · 冰霜陷阱触发冷却标记', en: 'Argos · Trap Trigger CD Mark' },
  '100803': { zh: '边沁 · 执法者入场初始化标记', en: 'Bentham · Enforcer Init Mark' },
  '150102': { zh: '厄什栗 · 淬火变身状态标记', en: 'Ashley · Quenched Stance Mark' },
  '1501301': { zh: '厄什栗 C3 · 强化蓄力叠层标记（赋能二段爆发）', en: 'Ashley C3 · Enhanced Charge Stack Mark' },
  '150701': { zh: '摩戈 · 苦痛层数标记（满层引爆/持续伤）', en: 'Morgane · Torment Stack Mark' },
  '150712': { zh: '摩戈 · 被动苦痛增幅解锁标记', en: 'Morgane · Torment Passive Flag' },
  '150713': { zh: '摩戈 C1 · 苦痛机制强化标记', en: 'Morgane C1 · Torment Upgrade Flag' },
  '150714': { zh: '摩戈 C3 · 终焉巨树强化标记', en: 'Morgane C3 · Terminal Tree Upgrade Flag' },
};

function stripRichTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function labelForActionSlug(
  slug: string,
  skillId: string,
  primarySkillType: string,
  officialNames?: CharOfficialSkillNames,
): { zh: string; en: string } {
  const hit = SLUG_LABELS[slug];
  if (hit) return { zh: `${hit.zh} (${skillId})`, en: `${hit.en} (${skillId})` };

  const fmt = (zh: string, en: string) => ({ zh: `${zh} (${skillId})`, en: `${en} (${skillId})` });
  const skillTagZh = officialNames?.skillZh ? `·${officialNames.skillZh}` : '';
  const chainTagZh = officialNames?.chainZh ? `·${officialNames.chainZh}` : '';
  const ultTagZh = officialNames?.ultZh ? `·${officialNames.ultZh}` : '';

  const stem = slug === 'skinkchainin' ? 'chainin' : slug.replace(/^[a-z0-9]+_/, '').toLowerCase();

  // 1. Executions (execution[N]_(stand|air|normal)[_(predator|werewolf)])
  const execM = stem.match(/^execution(\d*)_(stand|air|normal)(?:_(predator|werewolf))?$/);
  if (execM) {
    const stage = execM[1] ? ` ${execM[1]} 段` : '';
    const stageEn = execM[1] ? ` ${execM[1]}` : '';
    const posZh = execM[2] === 'air' ? '空中' : execM[2] === 'stand' ? '地面' : '常规';
    const posEn = execM[2] === 'air' ? 'Air' : execM[2] === 'stand' ? 'Ground' : 'Normal';
    const formZh = execM[3] === 'predator' ? ' · 捕食形态' : execM[3] === 'werewolf' ? ' · 狼人形态' : '';
    const formEn = execM[3] === 'predator' ? ' · Predator' : execM[3] === 'werewolf' ? ' · Werewolf' : '';
    return fmt(`处决${stage} · ${posZh}${formZh}`, `Execution${stageEn} · ${posEn}${formEn}`);
  }

  // 2. Step counters & follow-up counters
  if (stem === 'stepcounterattack' || stem === 'stepcounter_attack') {
    return fmt('踏步反击攻击', 'Step Counter Attack');
  }
  if (stem === 'stepcounterspecial' || stem === 'stepcounter_special') {
    return fmt('踏步反击 · 特殊派生', 'Step Counter · Special');
  }
  if (stem === 'stepcounter_auto_sp') {
    return fmt('踏步反击 · 自动特殊', 'Step Counter · Auto Special');
  }
  const scAutoM = stem.match(/^stepcounter_([blrf])_auto$/);
  if (scAutoM) {
    const d = DIR_LABELS[scAutoM[1]!]!;
    return fmt(`踏步反击 · ${d.zh}（自动）`, `Step Counter · ${d.en} (Auto)`);
  }
  const scFollowM = stem.match(/^stepcounter_follow(\d+)$/);
  if (scFollowM) {
    return fmt(`踏步反击 · 追击 ${scFollowM[1]} 段`, `Step Counter · Follow-Up ${scFollowM[1]}`);
  }
  const scM = stem.match(/^stepcounter_(b|f|l|r|i|inplace|heavy|\d+)$/);
  if (scM) {
    const tok = scM[1]!;
    if (tok === 'heavy') return fmt('踏步反击 · 重击派生', 'Step Counter · Heavy');
    if (/^\d+$/.test(tok)) return fmt(`踏步反击 ${tok} 段`, `Step Counter ${tok}`);
    const d = DIR_LABELS[tok]!;
    return fmt(`踏步反击 · ${d.zh}`, `Step Counter · ${d.en}`);
  }
  const fcM = stem.match(/^followcounter_(b|f|l|r|special|sp|\d+)$/);
  if (fcM) {
    const tok = fcM[1]!;
    if (tok === 'special' || tok === 'sp') {
      return fmt('连携反击 · 特殊派生', 'Follow-Up Counter · Special');
    }
    if (/^\d+$/.test(tok)) return fmt(`连携反击 ${tok} 段`, `Follow-Up Counter ${tok}`);
    const d = DIR_LABELS[tok]!;
    return fmt(`连携反击 · ${d.zh}`, `Follow-Up Counter · ${d.en}`);
  }

  // 3. Steps & dodges
  if (stem === 'step') return fmt('踏步闪避', 'Step Dodge');
  if (stem === 'stepinplace') return fmt('原地踏步化解', 'In-Place Step Defuse');
  const spStepM = stem.match(/^specialstep_([bflri])$/);
  if (spStepM) {
    const d = DIR_LABELS[spStepM[1]!]!;
    return fmt(`特殊踏步 · ${d.zh}`, `Special Step · ${d.en}`);
  }
  const stepDirM = stem.match(/^step_([bflri])$/);
  if (stepDirM) {
    const d = DIR_LABELS[stepDirM[1]!]!;
    return fmt(
      stepDirM[1] === 'i' ? '原地踏步/化解' : `踏步闪避 · ${d.zh}`,
      stepDirM[1] === 'i' ? 'Step Defuse' : `Step Dodge · ${d.en}`,
    );
  }
  const dodgeDirM = stem.match(/^dodge_([bflr])$/);
  if (dodgeDirM) {
    const d = DIR_LABELS[dodgeDirM[1]!]!;
    return fmt(`闪避 · ${d.zh}`, `Dodge · ${d.en}`);
  }

  // 4. Perfect dodge / parry counter / rush / dash / roll attacks
  if (stem === 'perfectdodgeattack' || stem === 'perfectdodge_attack') {
    return fmt('极限闪避反击', 'Perfect Dodge Counter');
  }
  if (stem === 'perfectdodgecounter') return fmt('极限闪避反击（派生）', 'Perfect Dodge Counter');
  if (stem === 'dodgeattack' || stem === 'dodge_attack') return fmt('闪避反击攻击', 'Dodge Attack');
  if (stem === 'perfectattack') return fmt('精准反击攻击', 'Perfect Counter Attack');
  if (stem === 'counterattack' || stem === 'counterattacknew') return fmt('招架反击', 'Parry Counter');
  if (stem === 'specialcounter') return fmt('特殊化解反击', 'Special Counter');
  if (stem === 'rushattack') return fmt('冲刺攻击', 'Dash Attack');
  if (stem === 'specialrushattack') return fmt('特殊冲刺攻击', 'Special Dash Attack');
  if (stem === 'dashattack') return fmt('突进攻击', 'Dash Attack');
  if (stem === 'rollingattack') return fmt('翻滚攻击', 'Rolling Attack');

  // 5. Chain / Showcase / Test actions
  if (stem === 'chainin' || stem === 'chaininskill') {
    return fmt(`入场连携${chainTagZh}`, 'Chain-In Entry');
  }
  if (stem === 'chainout') return fmt(`离场连携${chainTagZh}`, 'Chain-Out Exit');
  if (stem === 'solochainskill') return fmt(`单人奇袭技${chainTagZh}`, 'Solo Chain Skill');
  if (stem === 'chainskill_rouge' || stem === 'rougechain') {
    return fmt(`特殊探索奇袭技${chainTagZh}`, 'Special Mode Chain Skill');
  }
  if (stem === 'showingskill') return fmt('展示动作（非战斗）', 'Showcase Action (Non-Combat)');
  if (stem === 'sprintstoptest') return fmt('急停测试动作（内部测试）', 'Sprint Stop (Test Action)');
  if (stem === 'tps_listenregainammo_reload') return fmt('瞄准补弹（特殊动作）', 'Aim Reload (Special)');

  // 6. Basic attack variants
  const naFromM = stem.match(/^normalattack(\d+)_from(\d+)$/);
  if (naFromM) {
    return fmt(`普攻 ${naFromM[1]} 段（自第 ${naFromM[2]} 段衔接）`, `Basic ${naFromM[1]} (from NA${naFromM[2]})`);
  }
  const atkVarM = stem.match(/^attack0?(\d+)(?:_(2|counter|first|light))?$/);
  if (atkVarM) {
    const seg = Number(atkVarM[1]);
    const varTag = atkVarM[2];
    const sufZh =
      varTag === '2'
        ? '（派生二段）'
        : varTag === 'counter'
          ? '（反击派生）'
          : varTag === 'first'
            ? '（首段起手）'
            : varTag === 'light'
              ? '（轻击）'
              : '';
    const sufEn =
      varTag === '2'
        ? ' (Alt)'
        : varTag === 'counter'
          ? ' (Counter)'
          : varTag === 'first'
            ? ' (Opener)'
            : varTag === 'light'
              ? ' (Light)'
              : '';
    return fmt(`普攻 ${seg} 段${sufZh}`, `Basic Attack ${seg}${sufEn}`);
  }
  const atkFdM = stem.match(/^attack(\d+)fd$/);
  if (atkFdM) {
    return fmt(`普攻 ${atkFdM[1]} 段（强化派生）`, `Basic ${atkFdM[1]} (Enhanced)`);
  }
  if (stem === 'attack_hold') return fmt('长按蓄力普攻', 'Hold Basic Attack');
  if (stem === 'attack_flareskillderived') return fmt('淬火战技派生攻击', 'Quenched Skill Follow-Up');

  // 7. Focus / Charge skills
  if (stem === 'focusready') return fmt('蓄力起手', 'Focus Ready');
  if (stem === 'focusreadyn') return fmt('闪避衔接蓄力', 'Focus Ready (Dodge)');
  if (stem === 'focusready_dodge') return fmt('闪避蓄力射击', 'Dodge Focus Shot');
  if (stem === 'focusready_perfectdodgeattack') return fmt('极限闪避蓄力反击', 'Perfect Dodge Focus');
  const frAtkM = stem.match(/^focusready(\d+)_attack(\d+)$/);
  if (frAtkM) {
    return fmt(`蓄力派生攻击 ${frAtkM[2]} 段`, `Focus Derived Attack ${frAtkM[2]}`);
  }
  if (stem === 'focusskill') return fmt('蓄力重击', 'Focus Heavy');
  const fcComboM = stem.match(/^focusskill_combo(\d+)$/);
  if (fcComboM) return fmt(`蓄力连斩 ${fcComboM[1]} 段`, `Focus Combo ${fcComboM[1]}`);
  const fcQuickM = stem.match(/^focusskill_l(\d+)_quick$/);
  if (fcQuickM) return fmt(`快速 ${fcQuickM[1]} 阶蓄力炮击`, `Quick L${fcQuickM[1]} Focus Cannon`);
  if (stem === 'blastattacklow') return fmt('低段蓄力爆轰', 'Low Focus Blast');

  // 8. Skill / Strafe / Stance / Ultimate variants (reusing official Wiki skill group name)
  if (stem === 'atkself') return fmt(`普攻派生战技${skillTagZh}`, 'NA-Derived Skill');
  if (stem === 'atk4self') return fmt(`普攻 4 段派生战技${skillTagZh}`, 'NA4-Derived Skill');
  if (stem === 'self') return fmt(`战技${skillTagZh}`, 'Skill');
  const selfAtkM = stem.match(/^selfattack(\d+)$/);
  if (selfAtkM) return fmt(`战技${skillTagZh} ${selfAtkM[1]} 段`, `Skill Strike ${selfAtkM[1]}`);
  const selfSkAtkM = stem.match(/^selfskill_attack(\d+)$/);
  if (selfSkAtkM) return fmt(`战技派生普攻 ${selfSkAtkM[1]} 段`, `Skill -> Basic ${selfSkAtkM[1]}`);
  if (stem === 'selfskill_reload') return fmt(`战技${skillTagZh} · 装填`, 'Skill · Reload');
  if (stem === 'selfskill_rush') return fmt(`战技${skillTagZh} · 突进`, 'Skill · Rush');
  if (stem === 'selfskillnewfd') return fmt(`强化战技${skillTagZh}（强化派生）`, 'Enhanced Skill (Alt)');
  if (stem === 'selfskillprefd') return fmt(`战技预备${skillTagZh}（强化派生）`, 'Skill Prep (Alt)');
  if (stem === 'e_enhanced') return fmt(`强化战技${skillTagZh}`, 'Enhanced Skill');
  if (stem === 'e_empty') return fmt(`空槽战技${skillTagZh}`, 'Empty-Gauge Skill');
  if (stem === 'skill_auto') return fmt(`战技${skillTagZh} · 自动持续`, 'Skill · Auto Channel');
  if (stem === 'skill_movestop') return fmt(`战技${skillTagZh} · 定点释放`, 'Skill · Stationary');
  const stickM = stem.match(/^stickattack(\d+)$/);
  if (stickM) return fmt(`战技${skillTagZh} · 双棍 ${stickM[1]} 段`, `Dual-Baton Strike ${stickM[1]}`);
  const transM = stem.match(/^transattack(\d+)$/);
  if (transM) return fmt(`战技${skillTagZh} · 形态斩击 ${transM[1]} 段`, `Form Strike ${transM[1]}`);
  if (stem === 'strafe') return fmt(`战技${skillTagZh} · 连射`, 'Skill · Strafe');
  const strafeNumM = stem.match(/^strafe_(\d+)$/);
  if (strafeNumM) return fmt(`战技${skillTagZh} · 连射 ${strafeNumM[1]} 段`, `Skill · Strafe ${strafeNumM[1]}`);
  if (stem === 'strafe_revolver_special') return fmt(`战技${skillTagZh} · 左轮特射`, 'Skill · Special Revolver');
  if (stem === 'ultimate2_auto') return fmt(`二段爆发${ultTagZh} · 自动触发`, 'Ultimate II · Auto');

  // 9. Clean category fallback (guaranteed Chinese text, never raw English-only slug)
  const cls = SKILL_TYPE_CLASS_LABELS[primarySkillType] ?? SKILL_TYPE_CLASS_LABELS.SkillType_None!;
  const cleanEn = stem.replace(/_/g, ' ');
  return fmt(`${cls.zh} · ${cleanEn}`, `${cls.en} · ${cleanEn}`);
}

const ELEMENT_KEY_BY_ID: Readonly<Record<number, string>> = {
  1: 'Fire',
  2: 'Ice',
  3: 'Thunder',
  4: 'Gravity',
  5: 'Radiation',
  6: 'Silver',
  7: 'BlackIron',
};

const ELEMENT_ATTR_TO_ID: Readonly<Record<string, number>> = {
  ATK_FireDamage_Add_Rate: 1,
  ATK_IceDamage_Add_Rate: 2,
  ATK_ThunderDamage_Add_Rate: 3,
  ATK_GravityDamage_Add_Rate: 4,
  ATK_RadiationDamage_Add_Rate: 5,
  ATK_SilverDamage_Add_Rate: 6,
  ATK_BlackIronDamage_Add_Rate: 7,
};

function buildCharacterResourceCatalog(): Readonly<Record<string, readonly SimCharacterResourceMeta[]>> {
  const mk = (
    id: string,
    zh: string,
    en: string,
    displayMode: SimResourceDisplayMode,
    displayMax?: number,
    extra?: { readonly unit?: string; readonly thresholds?: readonly number[]; readonly isInternal?: boolean },
  ): SimCharacterResourceMeta => ({
    id,
    names: toLocaleMap({ zh, zhtw: zh, en }, zh),
    displayMode,
    ...(displayMax !== undefined ? { displayMax } : {}),
    ...(extra?.unit ? { unit: extra.unit } : {}),
    ...(extra?.thresholds ? { thresholds: extra.thresholds } : {}),
    ...(extra?.isInternal ? { isInternal: true } : {}),
  });

  return {
    '1001': [
      mk('ammo', '子弹', 'Ammunition', 'pips', 6),
      mk('gravity_overdrive', '重力势能', 'Gravity Overdrive', 'bar', 100),
    ],
    '1002': [
      mk('ammo', '子弹', 'Ammunition', 'pips', 6),
      mk('gravity_overdrive', '重力势能', 'Gravity Overdrive', 'bar', 100),
    ],
    '1003': [
      mk('special_serum', '特制针剂', 'Special Serum', 'bar', 18),
      mk('depot_window', '针剂状态仓', 'Serum Window', 'bar', 10, { isInternal: true }),
    ],
    '1004': [
      mk('special_ammo', '专属弹药', 'Special Ammo', 'pips', 6),
      mk('reserve_ammo', '备用弹药', 'Reserve Ammo', 'pips', 6),
      mk('flame_fuel', '烈焰余量', 'Flame Fuel', 'bar', 4),
    ],
    '1005': [
      mk('first_hand_intel', '一手情报', 'First-Hand Intel', 'bar', 60),
      mk('camera_batteries', '相机电池', 'Camera Batteries', 'pips', 3),
      mk('derive_energy', '派生计数', 'Derived Counter', 'bar', 10, { isInternal: true }),
    ],
    '1006': [
      mk('street_smarts', '街头经验', 'Street Smarts', 'bar', 60),
      mk('combat_instinct', '战斗本能', 'Combat Instinct', 'pips', 2),
    ],
    '1007': [
      mk('champagne_bubbles', '香槟泡沫', 'Champagne Bubbles', 'pips', 6),
    ],
    '1008': [
      mk('funds', '资金', 'Funds', 'bar', 80, { thresholds: [40] }),
      mk('liquid_assets', '流动资产', 'Liquid Assets', 'pips', 6),
    ],
    '1009': [
      mk('pressure', '压力值', 'Pressure', 'bar', 90),
      mk('max_current', '气泵电量', 'Maximum Current', 'bar', 60),
    ],
    '1010': [
      mk('short_darts', '短镖', 'Short Darts', 'pips', 6),
    ],
    '1011': [
      mk('chainsaw_speed', '链锯转速', 'Chainsaw Speed', 'bar', 120, { thresholds: [40, 80] }),
    ],
    '1013': [
      mk('single_delivery', '单点送递', 'Single Delivery', 'pips', 6),
      mk('multi_delivery', '多线送递', 'Multi-Line Delivery', 'pips', 2),
      mk('joint_delivery', '联合送递', 'Joint Delivery', 'pips', 1),
    ],
    '1014': [
      mk('languor', '慵懒感', 'Languor', 'bar', 120),
      mk('snooze', '小憩时间', 'Snooze', 'bar', 120),
    ],
    '1016': [
      mk('working_hypothesis', '理论构想', 'Working Hypothesis', 'bar', 300),
      mk('intellectual_zeal', '学术热忱', 'Intellectual Zeal', 'bar', 300),
      mk('research_findings', '研究结论', 'Research Findings', 'bar', 300),
    ],
    '1501': [
      mk('vengeful_flame', '复仇之火', 'Vengeful Flame', 'bar', 80),
      mk('overheat', '热能', 'Overheat', 'bar', 120, { thresholds: [60] }),
      mk('blazing_ash', '烈焰灰烟', 'Blazing Ash', 'bar', 102),
      mk('quenched_timer', '淬火状态', 'Quenched', 'timer', 12, { unit: 's' }),
      mk('flare_pause_lock', '停表锁', 'Timer Lock', 'bar', 1, { isInternal: true }),
    ],
    '1502': [
      mk('frostshield', '霜盾耐久', 'Frostshield', 'bar'),
      mk('muscle_memory', '肌肉记忆', 'Muscle Memory', 'bar', 100),
      mk('stalwart_fury', '守护之力', 'Stalwart Fury', 'bar', 100),
    ],
    '1503': [
      mk('rage', '怒意', 'Rage', 'bar', 120, { thresholds: [60] }),
      mk('volt_charge', '电能', 'Volt Charge', 'pips', 1),
    ],
    '1504': [
      mk('rose_petals', '玫瑰花瓣', 'Rose Petals', 'pips', 6),
      mk('bright_rhythm', '明快节律', 'Bright Rhythm', 'timer', 10, { unit: 's' }),
    ],
    '1505': [
      mk('sweetness', '糖分', 'Sweetness', 'bar', 100),
      mk('fluffiness', '蓬松度', 'Fluffiness', 'bar', 100),
      mk('qte_dial', '转盘计数', 'QTE Dial', 'bar', 100, { isInternal: true }),
    ],
    '1507': [
      mk('thoughts', '思绪', 'Thoughts', 'bar', 150),
      mk('torment', '苦痛', 'Torment', 'pips', 10),
    ],
    '1509': [
      mk('triple_steel_shot', '三发钢弹', 'Triple Steel Shot', 'pips', 3),
      mk('piercing_gaze', '弱点击破', 'Piercing Gaze', 'bar', 20, { thresholds: [12] }),
    ],
  };
}

interface RawWikiChar {
  id: number;
  names?: Partial<Record<Locale, string>>;
  identity_id?: number | null;
  icons?: Readonly<Record<string, string | null>> | null;
  skills?: {
    skill_type?: number;
    icon?: string | null;
    name?: Partial<Record<Locale, string>>;
    type_names?: Partial<Record<Locale, string>>;
    brief_intro?: Partial<Record<Locale, string>>;
    intro?: Partial<Record<Locale, string>>;
  }[];
  persona?: {
    point?: number;
    names?: Partial<Record<Locale, string>>;
    descriptions?: Partial<Record<Locale, string>>;
  }[];
}

interface RawWikiElement {
  id: number;
  names?: Partial<Record<Locale, string>>;
  icon?: string | null;
  element_icon_color?: string | null;
  color?: string | null;
}

interface RawWikiIdentity {
  id: number;
  names?: Partial<Record<Locale, string>>;
  icon?: string | null;
  white_icon?: string | null;
}

interface RawWikiMotive {
  ID: number;
  Rare: number;
  Identity?: number;
  Name?: Partial<Record<Locale, string>>;
  IconPath?: string | null;
  SurfacePath?: string | null;
  MaxBreakLevel?: number;
  MaxRefineLevel?: number;
  AllowedRefineLevels?: readonly number[];
  BaseStats?: Readonly<Record<string, number>>;
  Effects?: readonly {
    RefineLevel?: number;
    EffectName?: Partial<Record<Locale, string>>;
    EffectDescriptionFilled?: Partial<Record<Locale, string>>;
  }[];
}

interface RawWikiEnemy {
  id: number;
  names?: Partial<Record<Locale, string>>;
  icon?: string | null;
}

function resolveWikiOutputDir(): string {
  const candidates = [
    fileURLToPath(new URL('../../../WikiOutput', import.meta.url)),
    fileURLToPath(new URL('../../../../WikiOutput', import.meta.url)),
    path.resolve(process.cwd(), '..', 'WikiOutput'),
    path.resolve(process.cwd(), 'WikiOutput'),
  ];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'combat', 'manifest.json'))) {
      return dir;
    }
  }
  return candidates[0]!;
}

/**
 * Builds the sanitized 12-locale entity catalog directly from WikiOutput JSONs.
 */
export function buildCombatSimEntityCatalog(): CombatSimEntityCatalog {
  const wikiOutDir = resolveWikiOutputDir();
  const combatDir = path.join(wikiOutDir, 'combat');
  const manifest = JSON.parse(
    readFileSync(path.join(combatDir, 'manifest.json'), 'utf-8'),
  ) as CombatManifest;

  const rawChars = JSON.parse(
    readFileSync(path.join(wikiOutDir, 'characters.json'), 'utf-8'),
  ) as {
    characters?: RawWikiChar[];
    elements?: RawWikiElement[];
    identities?: RawWikiIdentity[];
    persona_badges?: Readonly<Record<string, { normal?: string | null; selected?: string | null }>>;
  };
  const rawMotives = JSON.parse(
    readFileSync(path.join(wikiOutDir, 'motives.json'), 'utf-8'),
  ) as { motives?: RawWikiMotive[] };
  const rawEnemies = JSON.parse(
    readFileSync(path.join(wikiOutDir, 'enemies.json'), 'utf-8'),
  ) as { enemies?: RawWikiEnemy[] };
  const rawReactorPath = path.join(wikiOutDir, 'reactor.json');
  const rawReactor = existsSync(rawReactorPath)
    ? (JSON.parse(readFileSync(rawReactorPath, 'utf-8')) as {
        config?: { max_per_character?: number; slot_costs?: number[] };
        gem_types?: {
          id: number;
          key: string;
          color?: string | null;
          icon?: string | null;
          names?: Partial<Record<Locale, string>>;
        }[];
        synergy_groups?: {
          key: string;
          names?: Partial<Record<Locale, string>>;
          gem_type: number;
          core_id: number;
          catalyst_ids: number[];
        }[];
        catalysts?: {
          id: number;
          rarity: number;
          gem_type: number;
          icon?: string | null;
          names?: Partial<Record<Locale, string>>;
          descriptions?: Partial<Record<Locale, string>>;
          synergy_group?: string | null;
          synergy_role?: 'core' | 'enhancer' | 'team_payoff' | null;
          affix_ids?: number[];
        }[];
      })
    : {};
  const rawEquip = JSON.parse(
    readFileSync(path.join(wikiOutDir, 'equipment.json'), 'utf-8'),
  ) as {
    Slots?: { ID: number; Name?: Partial<Record<Locale, string>> }[];
    Suits?: {
      SuitID: number;
      Name?: Partial<Record<Locale, string>>;
      Description?: Partial<Record<Locale, string>>;
      Icon?: string | null;
    }[];
    SubEquipment?: {
      SuitID: number;
      Slot: number;
      Icon?: string | null;
    }[];
    MainEquipment?: {
      ID: number;
      Name?: Partial<Record<Locale, string>>;
      Description?: Partial<Record<Locale, string>>;
      Icon?: string | null;
    }[];
    EnchantPools?: Record<
      string,
      {
        PoolID: number;
        Entries?: {
          EnchantID: number;
          Rare: number;
          Attributes?: { Type: string; Name?: Partial<Record<Locale, string>>; Value: number }[];
          SkillBonuses?: {
            SkillTypes?: readonly number[];
            Name?: Partial<Record<Locale, string>>;
            BaseLevel?: number;
          }[];
          UpgradeLevels?: { Level: number; Factor: number }[];
        }[];
      }
    >;
  };
  const corePack = JSON.parse(
    readFileSync(path.join(combatDir, manifest.shards.core.path), 'utf-8'),
  ) as CombatCore;
  const attrRulesPath = path.join(wikiOutDir, 'attribute_parse_rules.json');
  const rawAttrRules = existsSync(attrRulesPath)
    ? (JSON.parse(readFileSync(attrRulesPath, 'utf-8')) as {
        rules?: Record<
          string,
          {
            format?: string;
            icon?: string | null;
            names?: Partial<Record<Locale, string>>;
          }
        >;
      })
    : {};

  const elementsList: SimElementDef[] = (rawChars.elements ?? [])
    .map((el) => ({
      id: el.id,
      key: ELEMENT_KEY_BY_ID[el.id] ?? `Element${el.id}`,
      names: toLocaleMap(el.names, ELEMENT_KEY_BY_ID[el.id] ?? `Element #${el.id}`),
      icon: toWebpIcon(el.icon),
      colorIcon: toWebpIcon(el.element_icon_color),
      color: el.color ?? null,
    }))
    .sort((a, b) => a.id - b.id);
  const elementColorIconById = new Map(elementsList.map((e) => [e.id, e.colorIcon]));

  const identitiesList: SimIdentityDef[] = (rawChars.identities ?? [])
    .map((idDef) => ({
      id: idDef.id,
      names: toLocaleMap(idDef.names, `Identity #${idDef.id}`),
      icon: toWebpIcon(idDef.icon),
      whiteIcon: toWebpIcon(idDef.white_icon),
    }))
    .sort((a, b) => a.id - b.id);

  const personaBadges: Record<string, SimPersonaBadgePair> = {};
  for (const [tierKey, pair] of Object.entries(rawChars.persona_badges ?? {})) {
    personaBadges[tierKey] = {
      normal: toWebpIcon(pair?.normal),
      selected: toWebpIcon(pair?.selected),
    };
  }
  const FALLBACK_ATTR_LABELS: Readonly<Record<string, SimEquipAttrLabel>> = {
    ATK_IgnoreTargetDefence: { zh: '无视防御', en: 'Ignore DEF', isFlat: false },
    ATK_NonBreakDamage: { zh: '破势伤害', en: 'Non-Break DMG', isFlat: false },
    ATK_Damage_Add_Rate: { zh: '全伤害加成', en: 'All DMG Bonus', isFlat: false },
    ATK_Damage_Extra_Rate: { zh: '全伤害加深', en: 'All DMG Deepen', isFlat: false },
    ATK_FinalDamage_Add_Rate: { zh: '最终伤害', en: 'Final DMG', isFlat: false },
    ATK_FinalDamage_Add_Value: { zh: '固定最终伤害', en: 'Flat Final DMG', isFlat: true },
    ATK_ElementDamage_Spec: { zh: '谐振抗性穿透', en: 'Resonance PEN', isFlat: false },
    ATK_AbnElemAccumEfficiency: { zh: '谐振效率', en: 'Resonance Eff.', isFlat: false },
    ATK_FireDamage_Extra_Rate: { zh: '燃烧伤害加深', en: 'Fire Deepen', isFlat: false },
    ATK_IceDamage_Extra_Rate: { zh: '凝结伤害加深', en: 'Ice Deepen', isFlat: false },
    ATK_ThunderDamage_Extra_Rate: { zh: '电激伤害加深', en: 'Thunder Deepen', isFlat: false },
    ATK_GravityDamage_Extra_Rate: { zh: '重力伤害加深', en: 'Gravity Deepen', isFlat: false },
    ATK_RadiationDamage_Extra_Rate: { zh: '辐射伤害加深', en: 'Radiation Deepen', isFlat: false },
    ATK_SilverDamage_Extra_Rate: { zh: '纯化伤害加深', en: 'Silver Deepen', isFlat: false },
    ATK_BlackIronDamage_Extra_Rate: { zh: '腐化伤害加深', en: 'BlackIron Deepen', isFlat: false },
    ATK_ChargedAttack_Add_Rate: { zh: '蓄力倍率加成', en: 'Charged Scale', isFlat: false },
    ATK_Ultimate_Add_Value: { zh: '绝技固定伤害', en: 'Ultimate Flat', isFlat: true },
    DEF_Damage_Sub_Rate: { zh: '受击伤害减免', en: 'DMG Reduction', isFlat: false },
    DEF_IceDamage_Sub_Rate: { zh: '受凝结伤害减免', en: 'Ice DMG Red.', isFlat: false },
    DEF_ThunderDamage_Sub_Rate: { zh: '受电激伤害减免', en: 'Thunder DMG Red.', isFlat: false },
    DEF_SilverDamage_Sub_Rate: { zh: '受纯化伤害减免', en: 'Silver DMG Red.', isFlat: false },
    DEF_Gravity_Res: { zh: '重力抗性', en: 'Gravity RES', isFlat: false },
    DEF_Radiation_Res: { zh: '辐射抗性', en: 'Radiation RES', isFlat: false },
    DEF_Strike_Res: { zh: '打击抗性', en: 'Strike RES', isFlat: false },
    DEF_Tenacity: { zh: '韧性', en: 'Tenacity', isFlat: true },
    DEF_Bleed_Add_Rate: { zh: '流血受击增幅', en: 'Bleed Taken', isFlat: false },
    ATK_Multi_Temp: { zh: '临时攻击力%', en: 'Temp ATK%', isFlat: false },
    ATK_CriticalDamage_Add: { zh: '暴击伤害', en: 'CRIT DMG', isFlat: false },
    ATK_ThunderDamage_Add_Rate_Add: { zh: '电激伤害加成', en: 'Thunder DMG', isFlat: false },
    ATK_ADD: { zh: '攻击力', en: 'ATK', isFlat: true },
  };
  const attrLabels: Record<string, SimEquipAttrLabel> = { ...FALLBACK_ATTR_LABELS };
  for (const [k, r] of Object.entries(rawAttrRules.rules ?? {})) {
    const zh = r.names?.zh?.trim();
    const en = r.names?.en?.trim() || zh;
    const elemIdForAttr = ELEMENT_ATTR_TO_ID[k];
    const resolvedIcon =
      (elemIdForAttr !== undefined ? elementColorIconById.get(elemIdForAttr) : undefined) ??
      toWebpIcon(r.icon);
    if (zh && en) {
      attrLabels[k] = {
        zh,
        en,
        isFlat: r.format === 'flat' || /_(Add|ADD|Value)$/.test(k) || k === 'ATK_Pursue_BreakDEF',
        ...(resolvedIcon ? { icon: resolvedIcon } : {}),
      };
    } else if (attrLabels[k] && resolvedIcon) {
      attrLabels[k] = { ...attrLabels[k]!, icon: resolvedIcon };
    }
  }
  // Ensure common fallback alias keys inherit icons from their canonical counterparts
  if (attrLabels.ATK?.icon && !attrLabels.ATK_ADD?.icon) {
    attrLabels.ATK_ADD = { ...attrLabels.ATK_ADD!, icon: attrLabels.ATK.icon };
  }
  if (attrLabels.ATK?.icon && !attrLabels.ATK_Multi_Temp?.icon) {
    attrLabels.ATK_Multi_Temp = { ...attrLabels.ATK_Multi_Temp!, icon: attrLabels.ATK.icon };
  }
  if (attrLabels.ATK_CriticalDamage?.icon && !attrLabels.ATK_CriticalDamage_Add?.icon) {
    attrLabels.ATK_CriticalDamage_Add = {
      ...attrLabels.ATK_CriticalDamage_Add!,
      icon: attrLabels.ATK_CriticalDamage.icon,
    };
  }
  const resolveAttrLabel = (attrType: string): SimEquipAttrLabel => {
    const exact = attrLabels[attrType];
    if (exact) return exact;
    const stripped = attrType.replace(/_Temp$/, '').replace(/_(Add|ADD)$/, '');
    if (attrLabels[stripped]) return attrLabels[stripped]!;
    const isFlat = /_(Add|ADD|Value)$/.test(attrType) || attrType === 'ATK_Pursue_BreakDEF';
    return { zh: attrType, en: attrType, isFlat };
  };

  const charById = new Map((rawChars.characters ?? []).map((c) => [String(c.id), c]));
  const motiveById = new Map((rawMotives.motives ?? []).map((m) => [m.ID, m]));
  const enemyById = new Map((rawEnemies.enemies ?? []).map((e) => [String(e.id), e]));

  const charEntries: SimCharacterCatalogEntry[] = [];
  for (const [cid, rec] of Object.entries(manifest.shards.chars)) {
    const shard = JSON.parse(
      readFileSync(path.join(combatDir, rec.path), 'utf-8'),
    ) as CharacterCombatShard;
    const wikiChar = charById.get(cid);
    const actionTypeBySlug = new Map(shard.actions.map((a) => [a.slug, a.primarySkillType]));
    const wikiSkillsByType = new Map(
      (wikiChar?.skills ?? [])
        .filter((sk) => typeof sk.skill_type === 'number')
        .map((sk) => [sk.skill_type!, sk]),
    );
    const officialNames: CharOfficialSkillNames = {
      basicZh: wikiSkillsByType.get(1)?.name?.zh?.trim(),
      basicEn: wikiSkillsByType.get(1)?.name?.en?.trim(),
      skillZh: wikiSkillsByType.get(2)?.name?.zh?.trim(),
      skillEn: wikiSkillsByType.get(2)?.name?.en?.trim(),
      ultZh: wikiSkillsByType.get(3)?.name?.zh?.trim(),
      ultEn: wikiSkillsByType.get(3)?.name?.en?.trim(),
      chainZh: wikiSkillsByType.get(4)?.name?.zh?.trim(),
      chainEn: wikiSkillsByType.get(4)?.name?.en?.trim(),
    };

    const seenSkill = new Set<string>();
    const skills: SimSkillOption[] = [];
    for (const cmd of shard.commands) {
      if (seenSkill.has(cmd.skillId)) continue;
      seenSkill.add(cmd.skillId);
      if (/forstory|rogue/i.test(cmd.actionSlug)) continue;
      const primaryType = actionTypeBySlug.get(cmd.actionSlug) ?? 'SkillType_BaseAttack';
      skills.push({
        skillId: cmd.skillId,
        actionSlug: cmd.actionSlug,
        group: cmd.group,
        primarySkillType: primaryType,
        resType: cmd.resType ?? '',
        resCount: cmd.resCount ?? 0,
        needTag: cmd.needTag ?? null,
        defaultTrigger:
          cmd.trigger === 'Hold' || cmd.trigger === 'Released' ? cmd.trigger : 'Pressed',
        labels: labelForActionSlug(cmd.actionSlug, cmd.skillId, primaryType, officialNames),
      });
    }
    skills.sort((a, b) => a.skillId.localeCompare(b.skillId));

    const motiveOpts: SimMotiveOption[] = [];
    for (const mid of shard.motiveIds) {
      const m = motiveById.get(mid);
      if (!m) continue;
      const coreM = corePack.motives?.[String(mid)];
      const maxBreakLevel = coreM?.maxBreakLevel ?? m.MaxBreakLevel ?? 7;
      const maxRefineLevel = coreM?.maxRefineLevel ?? m.MaxRefineLevel ?? 5;
      const subAttrs: SimMotiveSubAttrOption[] = (coreM?.subAttrs ?? []).map((sa) => {
        const lbl = resolveAttrLabel(sa.type);
        return {
          attr: sa.type,
          nameZh: lbl.zh,
          nameEn: lbl.en,
          value: sa.value,
          isFlat: lbl.isFlat,
        };
      });
      const effectsByRefine: Record<string, SimMotiveEffectOption> = {};
      for (const ef of m.Effects ?? []) {
        const rlv = Number(ef.RefineLevel ?? 0);
        if (!Number.isInteger(rlv) || rlv < 1 || rlv > maxRefineLevel) continue;
        const nZh = ef.EffectName?.zh?.trim() ?? '';
        const nEn = ef.EffectName?.en?.trim() || nZh;
        const dZh = ef.EffectDescriptionFilled?.zh?.trim() ?? '';
        const dEn = ef.EffectDescriptionFilled?.en?.trim() || dZh;
        if (nZh || dZh) {
          effectsByRefine[String(rlv)] = { nameZh: nZh, nameEn: nEn, descZh: dZh, descEn: dEn };
        }
      }
      motiveOpts.push({
        motiveId: m.ID,
        rarity: m.Rare,
        names: toLocaleMap(m.Name, `Motive #${m.ID}`),
        icon: toWebpIcon(m.IconPath),
        surface: toWebpIcon(m.SurfacePath),
        ...(typeof m.Identity === 'number' ? { identityId: m.Identity } : {}),
        maxBreakLevel,
        maxRefineLevel,
        baseAtk: coreM?.baseAtk ?? m.BaseStats?.ATK ?? 0,
        baseMaxHp: coreM?.baseMaxHp ?? m.BaseStats?.MAXHP ?? 0,
        subAttrs,
        refineScales: coreM?.refineScales ?? [],
        affixByRefine: coreM?.affixByRefine ?? {},
        ...(Object.keys(effectsByRefine).length > 0 ? { effectsByRefine } : {}),
      });
    }
    // Annotate same-name motives that have identical simulation stats & affixes in this build (B02)
    const motiveSigKey = (opt: SimMotiveOption): string =>
      JSON.stringify({
        zh: opt.names.zh,
        maxBreak: opt.maxBreakLevel,
        maxRefine: opt.maxRefineLevel,
        atk: opt.baseAtk,
        hp: opt.baseMaxHp,
        sub: opt.subAttrs.map((sa) => [sa.attr, sa.value]),
        rs: opt.refineScales,
        ax: opt.affixByRefine,
      });
    const bySig = new Map<string, number[]>();
    for (const opt of motiveOpts) {
      const k = motiveSigKey(opt);
      const list = bySig.get(k) ?? [];
      list.push(opt.motiveId);
      bySig.set(k, list);
    }
    const annotatedMotives: SimMotiveOption[] = motiveOpts
      .map((opt) => {
        const peers = (bySig.get(motiveSigKey(opt)) ?? []).filter((id) => id !== opt.motiveId);
        return peers.length > 0 ? { ...opt, sameEffectPeerIds: peers } : opt;
      })
      .sort((a, b) => b.rarity - a.rarity || a.motiveId - b.motiveId);

    const rawPassive = (wikiChar?.skills ?? []).find((sk) => sk.skill_type === 6);
    const passiveSkillName = rawPassive?.name
      ? toLocaleMap(rawPassive.name, rawPassive.type_names?.zh ?? '被动技能')
      : null;
    const passiveDescZh = stripRichTags(rawPassive?.intro?.zh ?? rawPassive?.brief_intro?.zh);
    const passiveDescEn = stripRichTags(
      rawPassive?.intro?.en ?? rawPassive?.brief_intro?.en ?? passiveDescZh,
    );
    const personaByPoint = new Map(
      (wikiChar?.persona ?? [])
        .filter((p) => typeof p.point === 'number')
        .map((p) => [p.point!, p]),
    );

    const reg = manifest.fidelityRegistry[cid];
    const fidelity: FidelityTier =
      typeof reg === 'string' ? (reg as FidelityTier) : (reg?.fidelity ?? shard.fidelity);
    const whitelisted =
      typeof reg === 'object' && reg !== null && typeof reg.whitelisted === 'boolean'
        ? reg.whitelisted
        : fidelity === 'customizer_implemented' || fidelity === 'data_only_verified';

    const talentAttrNodes: SimTalentAttrNodeOption[] = (shard.talentAttrNodes ?? []).map((tn) => {
      const lbl = resolveAttrLabel(tn.attr);
      return {
        nodeId: tn.nodeId,
        unlockLevel: tn.unlockLevel,
        parentIds: tn.parentIds ?? [],
        attr: tn.attr,
        nameZh: lbl.zh,
        nameEn: lbl.en,
        value: tn.value,
        isFlat: Boolean(tn.isFlat || lbl.isFlat),
      };
    });

    const constellationTiers: SimConstellationTierOption[] = (shard.constellationTiers ?? []).map(
      (ct) => {
        const pInfo = personaByPoint.get(ct.tier);
        const nameZh = pInfo?.names?.zh?.trim() ?? '';
        const nameEn = pInfo?.names?.en?.trim() || nameZh;
        const descZh = stripRichTags(pInfo?.descriptions?.zh);
        const descEn = stripRichTags(pInfo?.descriptions?.en) || descZh;
        return {
          tier: ct.tier,
          ...(nameZh ? { nameZh, nameEn } : {}),
          ...(descZh ? { descZh, descEn } : {}),
          attributes: (ct.attributes ?? []).map((pa) => {
            const lbl = resolveAttrLabel(pa.attr);
            return {
              attr: pa.attr,
              nameZh: lbl.zh,
              nameEn: lbl.en,
              value: pa.value,
              isFlat: Boolean(pa.isFlat || lbl.isFlat),
            };
          }),
          affixIds: ct.affixIds ?? [],
        };
      },
    );

    const skillIcons: Record<number, string | null> = {};
    for (const sk of wikiChar?.skills ?? []) {
      if (typeof sk.skill_type === 'number' && sk.icon) {
        skillIcons[sk.skill_type] = toWebpIcon(sk.icon);
      }
    }

    charEntries.push({
      characterId: cid,
      names: toLocaleMap(wikiChar?.names, `Character #${cid}`),
      avatar: toWebpIcon(
        wikiChar?.icons?.head ?? wikiChar?.icons?.team_head ?? wikiChar?.icons?.card ?? null,
      ),
      hudBust: toWebpIcon(wikiChar?.icons?.team_head ?? wikiChar?.icons?.head ?? null),
      portrait: toWebpIcon(wikiChar?.icons?.portrait ?? wikiChar?.icons?.card ?? null),
      elementId: shard.elementId,
      identityId: wikiChar?.identity_id ?? null,
      rarity: shard.rarity,
      permanentLiquidMax: shard.permanentLiquidMax,
      ultimateCostLiquid: shard.ultimateCostLiquid ?? shard.permanentLiquidMax,
      fidelity,
      whitelisted,
      ...(Object.keys(skillIcons).length > 0 ? { skillIcons } : {}),
      skills,
      motives: annotatedMotives,
      passiveSkillName,
      ...(passiveDescZh ? { passiveDescZh, passiveDescEn } : {}),
      passiveAffixIds: shard.passiveAffixIds ?? [],
      talentAttrNodes,
      constellationTiers,
    });
  }
  charEntries.sort((a, b) => Number(a.characterId) - Number(b.characterId));

  const enemyEntries: SimEnemyCatalogEntry[] = [];
  for (const [eid, rec] of Object.entries(manifest.shards.enemies)) {
    const shard = JSON.parse(
      readFileSync(path.join(combatDir, rec.path), 'utf-8'),
    ) as EnemyCombatShard;
    const wikiEnemy = enemyById.get(eid);
    const isCustomDummy = Boolean(shard.isCustomDummy || eid === 'custom_dummy');
    const dummyNames: LocaleNameMap = toLocaleMap(
      { zh: '自定义属性木桩', en: 'Custom Training Dummy' },
      'Custom Training Dummy',
    );
    enemyEntries.push({
      enemyId: eid,
      icon: isCustomDummy ? null : toWebpIcon(wikiEnemy?.icon),
      isCustomDummy,
      monsterType: shard.monsterType ?? (isCustomDummy ? 'Dummy' : 'Normal'),
      isBoss: Boolean(shard.isBoss),
      growthTableId: shard.growthTableId ?? null,
      baseStats: shard.baseStats,
      resonanceResBp: shard.resonanceResBp ?? 0,
      unStunDamSubRateBp: shard.unStunDamSubRateBp ?? 0,
      baseTenacity: shard.baseTenacity,
      elementResistancesBp: shard.elementResistancesBp,
      maxStun: shard.stunConfig?.maxStun ?? 0,
      resonanceThreshold: shard.resonanceThreshold ?? 1000,
      names: isCustomDummy ? dummyNames : toLocaleMap(wikiEnemy?.names, `Enemy #${eid}`),
      scenarios: shard.scenarios.map((sc) => ({
        key: sc.key,
        attackIntervalSec: sc.attackIntervalSec,
        skillTagIds: sc.skillTagIds,
      })),
      moves: shard.moves.map((mv) => {
        const entrySt = mv.states.find((st) => st.isEntry) ?? mv.states[0];
        const firstWarn = entrySt?.warnings[0];
        const firstHit = entrySt?.hits[0];
        const hasVuln = mv.states.some((st) =>
          Boolean(st.poise?.tenacity?.some((seg) => seg.vulnerable)),
        );
        const tagBadgesZh: string[] = [];
        const tagBadgesEn: string[] = [];
        if (firstWarn?.startFrame !== undefined && firstWarn?.startFrame !== null) {
          tagBadgesZh.push(`F${firstWarn.startFrame}预警`);
          tagBadgesEn.push(`F${firstWarn.startFrame} warn`);
        }
        if (firstHit?.startFrame !== undefined && firstHit?.startFrame !== null) {
          tagBadgesZh.push(`F${firstHit.startFrame}判定`);
          tagBadgesEn.push(`F${firstHit.startFrame} hit`);
        }
        if (mv.canClash) {
          tagBadgesZh.push('可弹反');
          tagBadgesEn.push('Clash');
        }
        if (hasVuln) {
          tagBadgesZh.push('韧性破绽窗');
          tagBadgesEn.push('Poise Window');
        }
        const suffixZh = tagBadgesZh.length > 0 ? ` · ${tagBadgesZh.join(' / ')}` : '';
        const suffixEn = tagBadgesEn.length > 0 ? ` · ${tagBadgesEn.join(' / ')}` : '';
        let labels: { zh: string; en: string };
        if (mv.skillTagId === 3000101) {
          labels = {
            zh: '重击挥打 (3000101 · F66黄光→F101直击)',
            en: 'Heavy Strike (3000101 · F66 Warn -> F101 Hit)',
          };
        } else if (mv.skillTagId === 999001) {
          labels = {
            zh: '木桩标准挥击 (999001 · F60黄光→F95直击)',
            en: 'Dummy Standard Strike (999001 · F60 Warn -> F95 Hit)',
          };
        } else {
          labels = {
            zh: `招式 #${mv.skillTagId}${suffixZh}`,
            en: `Move #${mv.skillTagId}${suffixEn}`,
          };
        }
        return {
          skillTagId: mv.skillTagId,
          canClash: Boolean(mv.canClash),
          parryStunAdd: mv.parryStunAdd ?? 0,
          resetCounterattack: mv.resetCounterattack,
          hasVulnerableWindow: hasVuln,
          labels,
        };
      }),
    });
  }
  enemyEntries.sort((a, b) => {
    // Keep 30001 first, custom_dummy second, then Bosses -> Elites by numeric ID
    if (a.enemyId === '30001') return -1;
    if (b.enemyId === '30001') return 1;
    if (a.isCustomDummy) return -1;
    if (b.isCustomDummy) return 1;
    if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
    return Number(a.enemyId) - Number(b.enemyId);
  });

  // Build 12-locale Liquid Silver Reactor catalyst catalog (M3c)
  const reactorCatalysts: SimReactorCatalystOption[] = (rawReactor.catalysts ?? [])
    .map((cat) => ({
      id: cat.id,
      rarity: cat.rarity,
      gemType: cat.gem_type,
      synergyGroup: cat.synergy_group ?? null,
      synergyRole: cat.synergy_role ?? null,
      names: toLocaleMap(cat.names, `Catalyst #${cat.id}`),
      descZh: (cat.descriptions?.zh ?? '').trim(),
      descEn: (cat.descriptions?.en ?? cat.descriptions?.zh ?? '').trim(),
      icon: toWebpIcon(cat.icon),
      affixIds: (cat.affix_ids ?? []).map(String),
    }))
    .sort((a, b) => a.id - b.id);
  const reactorSynergies: SimReactorSynergyOption[] = (rawReactor.synergy_groups ?? []).map(
    (sg) => ({
      key: sg.key,
      names: toLocaleMap(sg.names, sg.key),
      gemType: sg.gem_type,
      coreId: sg.core_id,
      catalystIds: sg.catalyst_ids,
    }),
  );
  const reactorGemTypes: SimReactorGemTypeDef[] = (rawReactor.gem_types ?? [])
    .map((gt) => ({
      id: gt.id,
      key: gt.key,
      color: gt.color ?? null,
      icon: toWebpIcon(gt.icon),
      names: toLocaleMap(gt.names, gt.key),
    }))
    .sort((a, b) => a.id - b.id);
  const reactorCatalog: SimReactorCatalog = {
    maxPerCharacter: corePack.reactor?.maxPerCharacter ?? rawReactor.config?.max_per_character ?? 3,
    slotCosts: corePack.reactor?.slotCosts ?? rawReactor.config?.slot_costs ?? [1, 2, 4],
    maxTeamPower: corePack.reactor?.maxTeamPower ?? 14,
    worldLevelCaps: corePack.reactor?.worldLevelCaps ?? [
      { worldLevel: 1, maxPower: 1 },
      { worldLevel: 2, maxPower: 3 },
      { worldLevel: 3, maxPower: 7 },
      { worldLevel: 4, maxPower: 14 },
      { worldLevel: 5, maxPower: 14 },
      { worldLevel: 6, maxPower: 14 },
      { worldLevel: 7, maxPower: 14 },
    ],
    prerequisites: corePack.reactor?.prerequisites ?? {},
    ...(reactorGemTypes.length > 0 ? { gemTypes: reactorGemTypes } : {}),
    synergyGroups: reactorSynergies,
    catalysts: reactorCatalysts,
  };

  // Build 12-locale practical endgame Stage Presets & Room Affix catalog (Phase A2)
  const stagesPath = path.join(combatDir, 'stages.json');
  const rawStagesPack = existsSync(stagesPath)
    ? (JSON.parse(readFileSync(stagesPath, 'utf-8')) as CombatStagesPack)
    : null;
  const abyssPath = path.join(wikiOutDir, 'abyss_wiki_data.json');
  const rawAbyss = existsSync(abyssPath)
    ? (JSON.parse(readFileSync(abyssPath, 'utf-8')) as {
        Tabs?: {
          Abysses?: {
            ID?: number;
            Name?: Partial<Record<Locale, string>>;
          }[];
        }[];
      })
    : null;
  const abyssNamesById = new Map<number, Partial<Record<Locale, string>>>();
  for (const tab of rawAbyss?.Tabs ?? []) {
    for (const ab of tab.Abysses ?? []) {
      if (typeof ab.ID === 'number' && ab.Name) {
        abyssNamesById.set(ab.ID, ab.Name);
      }
    }
  }
  const FEATURED_STAGE_NAMES: Readonly<Record<string, Partial<Record<Locale, string>>>> = {
    hypothetical_exp_max_neutral: {
      zh: '假想实验最高层 · 无环境增益（Lv.110）',
      en: 'Thought Experiment Max · Neutral (Lv.110)',
    },
    hypothetical_exp_max_buff: {
      zh: '假想实验最高层 · +20% 攻击（Lv.110）',
      en: 'Thought Experiment Max · +20% ATK (Lv.110)',
    },
    standard_boss_80: {
      zh: '标准 Lv.80 首领木桩（DEF 1000）',
      en: 'Standard Lv.80 Boss Target (DEF 1000)',
    },
  };
  const enemyNameById = new Map((rawEnemies.enemies ?? []).map((e) => [e.id, e.names]));
  const stagePresets: SimStagePresetOption[] = (rawStagesPack?.stages ?? []).map((st) => {
    let names: LocaleNameMap;
    const presetOverride = FEATURED_STAGE_NAMES[st.id];
    if (presetOverride) {
      names = toLocaleMap(presetOverride, st.id);
    } else {
      const abRaw = st.abyssId !== undefined ? abyssNamesById.get(st.abyssId) : undefined;
      const enemyRaw = enemyNameById.get(Number(st.sourceArchetypeId));
      const built = {} as Record<Locale, string>;
      for (const loc of LOCALES) {
        const abLabel =
          abRaw?.[loc]?.trim() ||
          abRaw?.en?.trim() ||
          abRaw?.zh?.trim() ||
          (loc === 'zh' ? '假想实验' : 'Thought Experiment');
        const enLabel =
          enemyRaw?.[loc]?.trim() ||
          enemyRaw?.en?.trim() ||
          enemyRaw?.zh?.trim() ||
          `#${st.sourceArchetypeId}`;
        const layerPart =
          st.layerIndex !== undefined
            ? st.half !== undefined
              ? `${st.layerIndex}-${st.half}`
              : `${st.layerIndex}`
            : String(st.roomId ?? st.id);
        const countPart = st.targetCount > 1 ? ` ×${st.targetCount}` : '';
        built[loc] = `${abLabel} ${layerPart} · ${enLabel}${countPart} (Lv.${st.level})`;
      }
      names = built;
    }
    return {
      ...st,
      names,
    };
  });

  const roomAffixes: SimRoomAffixOption[] = [
    {
      affixId: '61001',
      labelZh: '长期课题 · 全队攻击 +30%（60s）',
      labelEn: 'Ongoing Project · Team ATK +30% (60s)',
      descZh: '战斗开始后，全队攻击力提升 30%，持续 60 秒。',
      descEn: 'When battle starts, all team members gain +30% ATK for 60s.',
    },
    {
      affixId: '61011',
      labelZh: '头脑风暴 I · 奇袭后全伤 +100%（20s）',
      labelEn: 'Brainstorm I · Chain Skill DMG +100% (20s)',
      descZh: '释放奇袭技后，伤害增加 100%，持续 20 秒。',
      descEn: 'After casting a Tactical Assault (Chain Skill), DMG increases by 100% for 20s.',
    },
    {
      affixId: '61012',
      labelZh: '头脑风暴 I · 暴击降敌燃抗 -45%（20s）',
      labelEn: 'Brainstorm I · Crit -45% Burn RES (20s)',
      descZh: '对敌人造成暴击时，减少敌人 45% 燃烧属性抗性，持续 20 秒。',
      descEn: 'Landing a CRIT reduces enemy Burn (Fire) RES by 45% for 20s.',
    },
    {
      affixId: '161013',
      labelZh: '头脑风暴 II · 高血量攻击 +100%',
      labelEn: 'Brainstorm II · HP > 80% ATK +100%',
      descZh: '生命值在 80% 以上时，攻击力提升 100%。',
      descEn: 'Increases ATK by 100% while HP is above 80%.',
    },
    {
      affixId: '161014',
      labelZh: '头脑风暴 II · 绝技后燃伤 +120%（20s）',
      labelEn: 'Brainstorm II · Ult Burn DMG +120% (20s)',
      descZh: '释放绝技后，燃烧伤害增加 120%，持续 20 秒。',
      descEn: 'Increases Burn (Fire) DMG by 120% for 20s after using an Ultimate.',
    },
  ];

  // Build 12-locale equipment catalog from WikiOutput/equipment.json + core.equipment
  const coreEq = corePack.equipment;
  const slotsMap: Record<number, LocaleNameMap> = {};
  for (const sl of rawEquip.Slots ?? []) {
    if (sl.ID >= 1 && sl.ID <= 4) {
      slotsMap[sl.ID] = toLocaleMap(sl.Name, `Slot ${sl.ID}`);
    }
  }
  const suits: SimEquipSuitOption[] = (rawEquip.Suits ?? [])
    .map((su) => {
      const coreSuit = coreEq?.suits?.[String(su.SuitID)];
      return {
        suitId: su.SuitID,
        pieceCounts: coreSuit?.pieceCounts,
        names: toLocaleMap(su.Name, `Suit #${su.SuitID}`),
        descZh: (su.Description?.zh ?? '').trim(),
        descEn: (su.Description?.en ?? su.Description?.zh ?? '').trim(),
        icon: toWebpIcon(su.Icon),
        affixIds: coreSuit?.affixIds ?? [],
      };
    })
    .sort((a, b) => a.suitId - b.suitId);

  const rawMainById = new Map((rawEquip.MainEquipment ?? []).map((m) => [m.ID, m]));
  const mainGroupMap = new Map<
    string,
    {
      key: string;
      repId: number;
      repRare: number;
      variants: Record<number, SimMainEquipVariant>;
    }
  >();
  for (const mCore of Object.values(coreEq?.mains ?? {})) {
    // Only surface active Release MainEquipment (72100xxx..72500xxx with canonical key); legacy CBT IDs stay supported in runtime
    if (!mCore.key) continue;
    let grp = mainGroupMap.get(mCore.key);
    if (!grp) {
      grp = { key: mCore.key, repId: mCore.id, repRare: mCore.rare, variants: {} };
      mainGroupMap.set(mCore.key, grp);
    }
    const mainAttrLbl = resolveAttrLabel(mCore.main[0]);
    grp.variants[mCore.rare] = {
      equipId: mCore.id,
      rarity: mCore.rare,
      subCount: mCore.subs.length,
      ...(mCore.affixId ? { affixId: mCore.affixId } : {}),
      pools: mCore.pools,
      mainStat: {
        type: mCore.main[0],
        nameZh: mainAttrLbl.zh,
        nameEn: mainAttrLbl.en,
        baseValue: mCore.main[1],
        isFlat: mainAttrLbl.isFlat,
      },
      subStats: mCore.subs.map(([stType, stBase, stRefId]) => {
        const lbl = resolveAttrLabel(stType);
        return {
          type: stType,
          nameZh: lbl.zh,
          nameEn: lbl.en,
          baseValue: stBase,
          isFlat: lbl.isFlat,
          refineId: stRefId,
        };
      }),
    };
    if (mCore.rare >= grp.repRare) {
      grp.repRare = mCore.rare;
      grp.repId = mCore.id;
    }
  }
  const mainGroups: SimMainEquipGroupOption[] = Array.from(mainGroupMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((grp) => {
      const rawM = rawMainById.get(grp.repId);
      return {
        key: grp.key,
        names: toLocaleMap(rawM?.Name, `Epiphany #${grp.key}`),
        descZh: (rawM?.Description?.zh ?? '').trim(),
        descEn: (rawM?.Description?.en ?? rawM?.Description?.zh ?? '').trim(),
        icon: toWebpIcon(rawM?.Icon),
        defaultRarity: grp.repRare,
        variants: grp.variants,
      };
    });

  const SKILL_TYPE_FALLBACK_LABELS: Readonly<Record<number, { zh: string; en: string }>> = {
    1: { zh: '常规攻击等级', en: 'Standard Attack Lv' },
    2: { zh: '技能等级', en: 'Skill Lv' },
    3: { zh: '绝技等级', en: 'Ultimate Lv' },
    4: { zh: '奇袭技等级', en: 'Tactical Assault Lv' },
  };
  const enchantMap = new Map<
    number,
    {
      rarity: number;
      maxLevel: number;
      factors: readonly number[];
      poolIds: Set<number>;
      attrs: SimEnchantAttrSummary[];
      skillBonuses: SimEnchantSkillSummary[];
      labelZh: string;
      labelEn: string;
    }
  >();
  for (const pool of Object.values(rawEquip.EnchantPools ?? {})) {
    for (const ent of pool.Entries ?? []) {
      let rec = enchantMap.get(ent.EnchantID);
      if (!rec) {
        const zhParts: string[] = [];
        const enParts: string[] = [];
        const attrsSummary: SimEnchantAttrSummary[] = [];
        const skillSummary: SimEnchantSkillSummary[] = [];
        for (const a of ent.Attributes ?? []) {
          const azh = a.Name?.zh?.trim() || a.Type;
          const aen = a.Name?.en?.trim() || azh;
          const isFlat = /_(Add|ADD)$/.test(a.Type) || a.Type === 'ATK_Pursue_BreakDEF';
          const valStr = isFlat ? `+${a.Value}` : `+${(a.Value / 100).toFixed(2).replace(/\.00$/, '')}%`;
          zhParts.push(`${azh} ${valStr}`);
          enParts.push(`${aen} ${valStr}`);
          attrsSummary.push({
            type: a.Type,
            nameZh: azh,
            nameEn: aen,
            baseValue: a.Value,
            isFlat,
          });
        }
        for (const sb of ent.SkillBonuses ?? []) {
          const rawTypes = (sb.SkillTypes ?? []).filter((n): n is number => typeof n === 'number');
          const fallbackZh = rawTypes
            .map((id) => SKILL_TYPE_FALLBACK_LABELS[id]?.zh ?? `技能类型#${id}`)
            .join('/');
          const fallbackEn = rawTypes
            .map((id) => SKILL_TYPE_FALLBACK_LABELS[id]?.en ?? `SkillType#${id}`)
            .join('/');
          const stZh = sb.Name?.zh?.trim() || fallbackZh || '技能等级';
          const stEn = sb.Name?.en?.trim() || sb.Name?.zh?.trim() || fallbackEn || 'Skill Lv';
          const baseLv = sb.BaseLevel ?? 1;
          zhParts.push(`${stZh} +${baseLv}`);
          enParts.push(`${stEn} +${baseLv}`);
          skillSummary.push({
            skillTypes: rawTypes,
            nameZh: stZh,
            nameEn: stEn,
            baseLevel: baseLv,
          });
        }
        const factors =
          ent.UpgradeLevels && ent.UpgradeLevels.length > 0
            ? ent.UpgradeLevels.map((u) => u.Factor)
            : [10_000];
        rec = {
          rarity: ent.Rare,
          maxLevel: Math.max(0, factors.length - 1),
          factors,
          poolIds: new Set<number>(),
          attrs: attrsSummary,
          skillBonuses: skillSummary,
          labelZh: zhParts.join(' · ') || `附魔 #${ent.EnchantID}`,
          labelEn: enParts.join(' · ') || `Enchant #${ent.EnchantID}`,
        };
        enchantMap.set(ent.EnchantID, rec);
      }
      rec.poolIds.add(pool.PoolID);
    }
  }
  const enchants: SimEnchantOption[] = Array.from(enchantMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([enchantId, r]) => ({
      enchantId,
      rarity: r.rarity,
      maxLevel: r.maxLevel,
      factors: r.factors,
      poolIds: Array.from(r.poolIds).sort((a, b) => a - b),
      attrs: r.attrs,
      skillBonuses: r.skillBonuses,
      labelZh: r.labelZh,
      labelEn: r.labelEn,
    }));

  const autoWear: Record<string, { readonly suitIds: readonly number[]; readonly mainIds: readonly number[] }> = {};
  for (const [cid, rec] of Object.entries(coreEq?.autoWear ?? {})) {
    autoWear[cid] = {
      suitIds: rec.suitIds.slice(0, 4),
      mainIds: rec.mainIds.slice(0, 4),
    };
  }

  // Build human-readable sanitized buff labels from core.buffs
  const buffLabels: Record<string, SimBuffLabel> = {};
  for (const b of Object.values(corePack.buffs ?? {})) {
    const key = String(b.buffId);
    if (buffLabels[key]) continue;
    const zhParts: string[] = [];
    const enParts: string[] = [];
    for (const mod of b.modifiers ?? []) {
      const val = Number(mod.value);
      if (!Number.isFinite(val) || val === 0) continue;
      // Clarify negative DEF_*Damage_Sub_Rate as target vulnerability ("受击增伤" / "DMG Taken +")
      if (/^DEF_.*Damage_Sub_Rate$/.test(mod.attr) && val < 0) {
        const pct = (-val / 100).toFixed(1).replace(/\.0$/, '');
        const elemTag = mod.attr.replace(/^DEF_/, '').replace(/Damage_Sub_Rate$/, '');
        const elemZh =
          elemTag === 'Ice'
            ? '凝结'
            : elemTag === 'Thunder'
              ? '电激'
              : elemTag === 'Fire'
                ? '燃烧'
                : elemTag === 'Gravity'
                  ? '重力'
                  : elemTag === 'Radiation'
                    ? '辐射'
                    : elemTag === 'Silver'
                      ? '纯化'
                      : elemTag === 'BlackIron'
                        ? '腐化'
                        : '';
        zhParts.push(`受${elemZh}伤 +${pct}%`);
        enParts.push(`${elemTag ? `${elemTag} ` : ''}DMG Taken +${pct}%`);
        continue;
      }
      const lbl = resolveAttrLabel(mod.attr);
      const sign = val > 0 ? '+' : '';
      const valStr = lbl.isFlat
        ? `${sign}${val}`
        : `${sign}${(val / 100).toFixed(1).replace(/\.0$/, '')}%`;
      zhParts.push(`${lbl.zh} ${valStr}`);
      enParts.push(`${lbl.en} ${valStr}`);
    }
    if ((b.shieldId ?? 0) > 0) {
      zhParts.unshift('护盾');
      enParts.unshift('Shield');
    }
    if ((b.dotDamageId ?? 0) > 0) {
      zhParts.push('持续伤害');
      enParts.push('DoT');
    }
    if ((b.dotHealId ?? 0) > 0) {
      zhParts.push('持续治疗');
      enParts.push('HoT');
    }
    if (zhParts.length > 0) {
      buffLabels[key] = {
        zh: zhParts.slice(0, 2).join(' · '),
        en: enParts.slice(0, 2).join(' · '),
      };
    }
  }
  for (const [bid, lbl] of Object.entries(MARKER_BUFF_LABELS)) {
    if (!buffLabels[bid]) {
      buffLabels[bid] = lbl;
    }
  }

  const subIconsByKey: Record<string, string | null> = {};
  for (const se of rawEquip.SubEquipment ?? []) {
    const k = `${se.SuitID}:${se.Slot}`;
    if (!subIconsByKey[k] && se.Icon) {
      subIconsByKey[k] = toWebpIcon(se.Icon);
    }
  }

  return {
    packHash: manifest.packHash,
    schemaVersion: manifest.schemaVersion,
    gameBuild: manifest.gameBuild,
    ...(elementsList.length > 0 ? { elements: elementsList } : {}),
    ...(identitiesList.length > 0 ? { identities: identitiesList } : {}),
    ...(Object.keys(personaBadges).length > 0 ? { personaBadges } : {}),
    characterResources: buildCharacterResourceCatalog(),
    characters: charEntries,
    enemies: enemyEntries,
    equipment: {
      slots: slotsMap,
      suits,
      mainGroups,
      ...(Object.keys(subIconsByKey).length > 0 ? { subIconsByKey } : {}),
      enchants,
      autoWear,
      customStats: CUSTOM_STAT_OPTIONS,
      ...(coreEq
        ? {
            refineTable: coreEq.refineTable,
            subMainScale: coreEq.subMainScale,
            subProfiles: coreEq.subProfiles,
            subProfileByKey: coreEq.subProfileByKey,
            attrLabels,
          }
        : {}),
    },
    reactor: reactorCatalog,
    stages: stagePresets,
    roomAffixes,
    buffLabels,
  };
}
