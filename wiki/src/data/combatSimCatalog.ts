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

export interface SimMotiveOption {
  readonly motiveId: number;
  readonly rarity: number;
  readonly names: LocaleNameMap;
}

export interface SimCharacterCatalogEntry {
  readonly characterId: string;
  readonly names: LocaleNameMap;
  readonly avatar: string | null;
  readonly elementId: number | null;
  readonly rarity: number | null;
  readonly fidelity: FidelityTier;
  readonly whitelisted: boolean;
  readonly skills: readonly SimSkillOption[];
  readonly motives: readonly SimMotiveOption[];
}

export interface SimEnemyCatalogEntry {
  readonly elementResistancesBp?: Readonly<Record<string, number>>;
  readonly enemyId: string;
  readonly isCustomDummy: boolean;
  readonly monsterType: string;
  readonly isBoss: boolean;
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

export interface SimReactorCatalog {
  readonly maxPerCharacter: number;
  readonly slotCosts: readonly number[];
  readonly synergyGroups: readonly SimReactorSynergyOption[];
  readonly catalysts: readonly SimReactorCatalystOption[];
}

export interface SimEquipSuitOption {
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
}

export interface SimEquipmentCatalog {
  readonly slots: Readonly<Record<number, LocaleNameMap>>;
  readonly suits: readonly SimEquipSuitOption[];
  readonly mainGroups: readonly SimMainEquipGroupOption[];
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
  readonly characters: readonly SimCharacterCatalogEntry[];
  readonly enemies: readonly SimEnemyCatalogEntry[];
  readonly equipment: SimEquipmentCatalog;
  readonly reactor: SimReactorCatalog;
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
  { type: 'ATK_Pursue_BreakDEF', labelZh: '追击破防 (点)', labelEn: 'Pursuit DEF Shred', isFlat: true, step: 50 },
  { type: 'Liquid_AbsorbRate', labelZh: '液银吸收效率 (%)', labelEn: 'Liquid Absorb (%)', isFlat: false, step: 100 },
];

function labelForActionSlug(slug: string, skillId: string): { zh: string; en: string } {
  const hit = SLUG_LABELS[slug];
  if (hit) return { zh: `${hit.zh} (${skillId})`, en: `${hit.en} (${skillId})` };
  const clean = slug.replace(/^[a-z]+_/, '').replace(/_/g, ' ');
  return { zh: `${clean} (${skillId})`, en: `${clean} (${skillId})` };
}

interface RawWikiChar {
  id: number;
  names?: Partial<Record<Locale, string>>;
  avatar?: string | null;
}

interface RawWikiMotive {
  ID: number;
  Rare: number;
  Name?: Partial<Record<Locale, string>>;
}

interface RawWikiEnemy {
  id: number;
  names?: Partial<Record<Locale, string>>;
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
  ) as { characters?: RawWikiChar[] };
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
            names?: Partial<Record<Locale, string>>;
          }
        >;
      })
    : {};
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
    if (zh && en) {
      attrLabels[k] = {
        zh,
        en,
        isFlat: r.format === 'flat' || /_(Add|ADD|Value)$/.test(k) || k === 'ATK_Pursue_BreakDEF',
      };
    }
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

    const seenSkill = new Set<string>();
    const skills: SimSkillOption[] = [];
    for (const cmd of shard.commands) {
      if (seenSkill.has(cmd.skillId)) continue;
      seenSkill.add(cmd.skillId);
      if (/forstory|rogue/i.test(cmd.actionSlug)) continue;
      skills.push({
        skillId: cmd.skillId,
        actionSlug: cmd.actionSlug,
        group: cmd.group,
        primarySkillType: actionTypeBySlug.get(cmd.actionSlug) ?? 'BasicAttack',
        resType: cmd.resType ?? '',
        resCount: cmd.resCount ?? 0,
        needTag: cmd.needTag ?? null,
        defaultTrigger:
          cmd.trigger === 'Hold' || cmd.trigger === 'Released' ? cmd.trigger : 'Pressed',
        labels: labelForActionSlug(cmd.actionSlug, cmd.skillId),
      });
    }
    skills.sort((a, b) => a.skillId.localeCompare(b.skillId));

    const motiveOpts: SimMotiveOption[] = [];
    for (const mid of shard.motiveIds) {
      const m = motiveById.get(mid);
      if (!m) continue;
      motiveOpts.push({
        motiveId: m.ID,
        rarity: m.Rare,
        names: toLocaleMap(m.Name, `Motive #${m.ID}`),
      });
    }
    motiveOpts.sort((a, b) => b.rarity - a.rarity || a.motiveId - b.motiveId);

    const reg = manifest.fidelityRegistry[cid];
    const fidelity: FidelityTier =
      typeof reg === 'string' ? (reg as FidelityTier) : (reg?.fidelity ?? shard.fidelity);
    const whitelisted =
      typeof reg === 'object' && reg !== null && typeof reg.whitelisted === 'boolean'
        ? reg.whitelisted
        : fidelity === 'customizer_implemented' || fidelity === 'data_only_verified';

    charEntries.push({
      characterId: cid,
      names: toLocaleMap(wikiChar?.names, `Character #${cid}`),
      avatar: toWebpIcon(wikiChar?.avatar),
      elementId: shard.elementId,
      rarity: shard.rarity,
      fidelity,
      whitelisted,
      skills,
      motives: motiveOpts,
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
      isCustomDummy,
      monsterType: shard.monsterType ?? (isCustomDummy ? 'Dummy' : 'Normal'),
      isBoss: Boolean(shard.isBoss),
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
  const reactorCatalog: SimReactorCatalog = {
    maxPerCharacter: rawReactor.config?.max_per_character ?? 3,
    slotCosts: rawReactor.config?.slot_costs ?? [3, 6, 9],
    synergyGroups: reactorSynergies,
    catalysts: reactorCatalysts,
  };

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

  return {
    packHash: manifest.packHash,
    schemaVersion: manifest.schemaVersion,
    gameBuild: manifest.gameBuild,
    characters: charEntries,
    enemies: enemyEntries,
    equipment: {
      slots: slotsMap,
      suits,
      mainGroups,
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
    buffLabels,
  };
}
