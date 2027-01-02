/**
 * Data contracts and strict runtime validators shared between Python IR outputs,
 * Node CLI tests, Web Worker, and Preact UI.
 */

import { getTalentNodeLockReasons, resolveEquipmentLoadout } from './attributes.ts';
import type {
  CharacterConstellationTierDef,
  CharacterEquipmentLoadout,
  CharacterLevelGrowthRow,
  CharacterTalentAttrNodeDef,
  CoreEquipmentPack,
  CuratedMotiveDef,
  MotiveLevelGrowthRow,
} from './attributes.ts';
import { CLOCK_MODE, type ClockMode, type FloatCurveKey, type SupportedFps } from './clocks.ts';
import { FIDELITY_TIER, type CharacterFidelityMeta, type FidelityTier } from './customizers.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import {
  RESONANCE_OVERFLOW_POLICY,
  type ResonanceOverflowPolicy,
} from './resonance.ts';
import { TARGET_POLICY, type CoreSummonDef, type TargetPolicy } from './summons.ts';

export const EXPECTED_SCHEMA_VERSION = '1.0.0';
export const EXPECTED_RULES_VERSION = '1.3.2';

/**
 * Compact native-JSON RPN token matching official expression parser semantics:
 * - null           -> Absent sentinel (bIsAbsent = true)
 * - number         -> Numeric operand
 * - string         -> String / enum identifier operand
 * - [op, arity]    -> Operator (negative builtin -1..-19, positive opcode, or 0-arity context op)
 */
export type RpnToken = null | number | string | readonly [op: number | string, arity: number];

export interface ShardRecord {
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}

export interface BaselineCounts {
  readonly characters: number;
  readonly actions: number;
  readonly states: number;
  readonly attacks: number;
  readonly enemiesWithMoves: number;
  readonly enemyMoves: number;
}

export interface UnresolvedAttackAuditEntry {
  readonly attackId: number;
  readonly characterId: string;
  readonly hasPositiveScale: boolean;
  readonly hasPositiveFlat: boolean;
  readonly hasPositiveElement: boolean;
}

export interface CombatManifest {
  readonly schemaVersion: string;
  readonly gameBuild: string;
  readonly platform: string;
  readonly rulesVersion: string;
  readonly packHash: string;
  readonly baselineCounts: BaselineCounts;
  readonly shards: {
    readonly core: ShardRecord;
    readonly affixIr: ShardRecord;
    readonly chars: Readonly<Record<string, ShardRecord>>;
    readonly enemies: Readonly<Record<string, ShardRecord>>;
  };
  readonly optionalShards?: {
    readonly stages?: ShardRecord;
    readonly forwardChains?: ShardRecord;
  };
  readonly fidelityRegistry: Readonly<Record<string, CharacterFidelityMeta>>;
  readonly audit: {
    readonly totalAffixes: number;
    readonly totalAtoms: number;
    readonly seenOpcodeCount: number;
    readonly unknownOpcodes: readonly number[];
    readonly missingAtomRefs: readonly string[];
    readonly missingDamageRefs: readonly number[];
    readonly anomalousAttacks?: readonly number[];
    readonly unresolvedAttacks?: readonly UnresolvedAttackAuditEntry[];
    readonly zeroVectorElidedCount?: Readonly<Record<string, number>>;
    readonly routeCounts?: Readonly<Record<string, number>>;
    readonly enemyFallbackShards?: Readonly<Record<string, readonly string[]>>;
    readonly compiledCharCount: number;
    readonly compiledEnemyCount: number;
    readonly totalShardBytes: number;
    readonly optionalShardBytes?: number;
  };
}

export interface AttributeDef {
  readonly id: number;
  readonly enumId: number;
  readonly charOnly: boolean;
  readonly monsterOnly: boolean;
  readonly isPermyriad: boolean;
  readonly min: number;
  readonly max: number;
  readonly default: number;
}

export interface HitStopConfig {
  readonly durationSec: number;
  readonly curve: string | null;
}

export interface AttackDataAnomaly {
  readonly field: 'scaleByLevel' | 'flatByLevel' | 'elementByLevel';
  readonly kind: 'corrupt_negative' | 'non_finite';
}

export interface AttackDef {
  readonly id: number;
  readonly route: string;
  readonly skillType: string;
  readonly element: string;
  readonly subType: string;
  readonly sourceAttr: string;
  readonly scaleByLevel: readonly number[];
  readonly flatByLevel: readonly number[];
  readonly elementByLevel: readonly number[];
  readonly purseRate: number;
  readonly stunHit: number;
  readonly stunAilments: number;
  readonly stagger: number;
  readonly hitLiquid: number;
  readonly energyAmount: number;
  readonly energyReduce: number;
  readonly weakIncreaseMs: number;
  readonly validHitSec: number;
  readonly counterAdd: number;
  readonly dataAnomalies?: readonly AttackDataAnomaly[];
  readonly hitStopSelf?: HitStopConfig;
  readonly hitStopTarget?: HitStopConfig;
}

export interface BuffDef {
  readonly id: number;
  readonly buffId: number;
  readonly level: number;
  readonly tag: number;
  readonly tagPriority: number;
  readonly groups: readonly number[];
  readonly durationMs: number;
  readonly intervalMs: number;
  readonly immediate: boolean;
  readonly gradeScalesValue?: boolean;
  readonly onlyActiveInFront?: boolean;
  readonly maxStacks: number;
  readonly limitRule: number;
  readonly refreshPolicy: number;
  readonly removeOnSourceDie: boolean;
  readonly removeOnSwitch: boolean;
  readonly reliedOn: readonly number[];
  readonly atomicState: string;
  readonly dotDamageId: number;
  readonly dotHealId: number;
  readonly attrTickMode: number;
  readonly shieldId: number;
  readonly modifiers: readonly { readonly attr: string; readonly value: string }[];
}

export interface ShieldDef {
  readonly id: number;
  readonly isTeamShield: boolean;
  readonly sourceAttrTarget: boolean;
  readonly sourceAttr: string;
  readonly ratesByLevel: readonly number[];
  readonly baseByLevel: readonly number[];
}

export interface CoreReactorCatalystDef {
  readonly id: number;
  readonly rarity: number;
  readonly gemType: number;
  readonly synergyGroup?: string;
  readonly synergyRole?: 'core' | 'enhancer' | 'team_payoff';
  readonly affixIds: readonly string[];
}

export interface CoreReactorSynergyGroupDef {
  readonly key: string;
  readonly gemType: number;
  readonly coreId: number;
  readonly catalystIds: readonly number[];
}

export interface CoreReactorWorldLevelCap {
  readonly worldLevel: number;
  readonly maxPower: number;
}

export interface CoreReactorPack {
  readonly maxPerCharacter: number;
  readonly slotCosts: readonly number[];
  readonly maxTeamPower?: number;
  readonly worldLevelCaps?: readonly CoreReactorWorldLevelCap[];
  readonly prerequisites?: Readonly<Record<string, number>>;
  readonly synergyGroups: readonly CoreReactorSynergyGroupDef[];
  readonly catalysts: Readonly<Record<string, CoreReactorCatalystDef>>;
}

export const DEFAULT_REACTOR_SLOT_COSTS: readonly number[] = [1, 2, 4];
export const DEFAULT_REACTOR_MAX_TEAM_POWER = 14;

export function computeMemberReactorPower(
  catalystCount: number,
  slotCosts: readonly number[] = DEFAULT_REACTOR_SLOT_COSTS,
): number {
  const n = Math.max(0, Math.trunc(catalystCount));
  let total = 0;
  const fallbackCost = slotCosts.length > 0 ? slotCosts[slotCosts.length - 1]! : 4;
  for (let i = 0; i < n; i++) {
    total += slotCosts[i] ?? fallbackCost;
  }
  return total;
}

export function computeTeamReactorPower(
  equippedByCharacter: Readonly<Record<string, readonly number[]>> | undefined,
  rosterIds: readonly string[],
  slotCosts: readonly number[] = DEFAULT_REACTOR_SLOT_COSTS,
): {
  readonly totalPower: number;
  readonly byCharacter: Readonly<Record<string, number>>;
} {
  const byCharacter: Record<string, number> = {};
  let totalPower = 0;
  const targetIds =
    rosterIds.length > 0
      ? rosterIds
      : Object.keys(equippedByCharacter ?? {});
  for (let i = 0; i < targetIds.length; i++) {
    const cid = targetIds[i]!;
    const list = equippedByCharacter?.[cid];
    const p = computeMemberReactorPower(Array.isArray(list) ? list.length : 0, slotCosts);
    byCharacter[cid] = p;
    totalPower += p;
  }
  return { totalPower, byCharacter };
}

export interface StagePresetDef {
  readonly id: string;
  readonly category: 'featured' | 'brainstorm' | 'long_term' | 'benchmark';
  readonly featured: boolean;
  readonly roomId?: number;
  readonly abyssId?: number;
  readonly layerIndex?: number;
  readonly half?: number;
  readonly primaryEnemyId: string;
  readonly sourceArchetypeId: string;
  readonly hasEnemyMoveShard: boolean;
  readonly level: number;
  readonly targetCount: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly defense: number;
  readonly maxStun: number;
  readonly stunTimeMs: number;
  readonly staticWeakenDurationMs: number;
  readonly abnormalThreshold: number;
  readonly resonanceRes: number;
  readonly elementRes: number;
  readonly envTeamAtkPctBp: number;
  readonly initialFullUlt: boolean;
  readonly roomAffixId?: string;
}

export interface CombatStagesPack {
  readonly schemaVersion: string;
  readonly stages: readonly StagePresetDef[];
}

export type ForwardChainCondition =
  | {
      readonly kind: 'depot';
      readonly weaponIndex: number;
      readonly depotId: number;
      readonly checkMode: string;
      readonly op: string;
      readonly value: number;
    }
  | {
      readonly kind: 'buff';
      readonly buffId: number;
      readonly checkMode: string;
      readonly op: string;
      readonly value: number;
    }
  | {
      readonly kind: 'ult_energy';
      readonly canCastCheck: boolean;
      readonly op: string;
      readonly targetPercent: number;
    }
  | {
      readonly kind: 'skill';
      readonly skillId: string;
    };

export type ForwardChainInputSlot = 'A' | 'E' | 'Q' | 'Dodge' | 'Chain' | 'Other';

export interface ForwardChainStep {
  readonly skillId: string;
  readonly logicKey: string;
  readonly trigger: string;
  readonly inputSlot: ForwardChainInputSlot;
  readonly preActionSkillIds?: readonly string[];
  readonly useUltAfter?: boolean;
  readonly ultSkillId?: string;
  readonly switchAfter?: boolean;
  readonly tryExecuteAfter?: boolean;
  readonly conditions?: readonly ForwardChainCondition[];
}

export type ForwardChainKind =
  | 'combo_chain'
  | 'skill_single'
  | 'basic_single'
  | 'ultimate'
  | 'chain_skill'
  | 'dodge_counter'
  | 'defuse_counter'
  | 'rogue_special'
  | 'special'
  | 'other';

export interface ForwardChainEntry {
  readonly chainId: string;
  readonly kind: ForwardChainKind;
  readonly steps: readonly ForwardChainStep[];
}

export interface CharacterForwardChainProfile {
  readonly characterId: string;
  readonly chains: readonly ForwardChainEntry[];
  readonly aeEntrySkillIds: readonly string[];
  readonly aeAllowedSkillIds: readonly string[];
  readonly aeTransitions: Readonly<Record<string, readonly string[]>>;
}

export interface CombatForwardChainsPack {
  readonly schemaVersion: string;
  readonly damageMultiplier: number;
  readonly damageMultiplierBp: number;
  readonly characters: Readonly<Record<string, CharacterForwardChainProfile>>;
}

export interface CoreResonanceElementDef {
  readonly element: string;
  readonly attackIds: readonly number[];
  readonly devourPerDmgPct: number;
  readonly devourPerRangePct: number;
}

export interface CoreResonancePack {
  readonly elements: Readonly<Record<string, CoreResonanceElementDef>>;
}

export interface CombatCore {
  readonly schemaVersion: string;
  readonly rulesVersion: string;
  readonly fps: number;
  /** Team character-switch shared cooldown in ms (SMC_Common_RoleManager.ChangeRoleCDTime = 0.4s -> 400 ms). */
  readonly switchCooldownMs?: number;
  readonly hitTypePriority: Readonly<Record<string, number>>;
  readonly attributes: Readonly<Record<string, AttributeDef>>;
  readonly characterLevelGrowth: readonly CharacterLevelGrowthRow[];
  readonly motiveLevelGrowth: readonly MotiveLevelGrowthRow[];
  readonly enemyGrowthTables?: Readonly<
    Record<string, readonly (readonly [level: number, hpBp: number, atkBp: number, defBp: number])[]>
  >;
  readonly motives: Readonly<Record<string, CuratedMotiveDef>>;
  readonly equipment?: CoreEquipmentPack;
  readonly reactor?: CoreReactorPack;
  readonly resonance?: CoreResonancePack;
  readonly pursuitLevelCoeffs: readonly number[];
  readonly timeDilationDrives: readonly {
    readonly id: number;
    readonly driveType: number;
    readonly factor: number;
    readonly dilationType: number;
  }[];
  readonly timeDilationCurves: Readonly<Record<string, readonly FloatCurveKey[]>>;
  readonly attacks: Readonly<Record<string, AttackDef>>;
  readonly buffs: Readonly<Record<string, BuffDef>>;
  readonly shields?: Readonly<Record<string, ShieldDef>>;
  readonly summons?: Readonly<Record<string, CoreSummonDef>>;
  readonly goldenFixtures: Readonly<Record<string, unknown>>;
}

export interface AffixAtomIr {
  readonly t: readonly RpnToken[];
  readonly b: readonly {
    readonly cond: readonly RpnToken[];
    readonly beh: readonly RpnToken[];
  }[];
}

export interface AffixIrPack {
  readonly schemaVersion: string;
  readonly opcodeCount: number;
  readonly affixes: Readonly<Record<string, readonly string[]>>;
  readonly atoms: Readonly<Record<string, AffixAtomIr>>;
}

export type CancelPairTuple = readonly [
  cmdIndex: number,
  preFlag: 0 | 1,
  passRanges: readonly (readonly [number, number])[],
];

export type FrameRange = readonly [start: number, end: number];

export interface CancelGatesDef {
  readonly inoperable?: readonly FrameRange[];
  readonly setInvalid?: readonly FrameRange[];
  readonly moveCancel?: readonly FrameRange[];
  readonly unSwitchable?: readonly FrameRange[];
  readonly canCombo?: readonly FrameRange[];
  readonly denyPre?: readonly FrameRange[];
  readonly groupLocks?: Readonly<Record<string, readonly FrameRange[]>>;
  readonly coaxialWindows?: readonly {
    readonly type: string;
    readonly startFrame: number | null;
    readonly endFrame: number | null;
    readonly continueEnable?: boolean;
    readonly forbidElemEnough?: boolean;
    readonly forbidElemNotEnough?: boolean;
    readonly conditional?: boolean;
  }[];
}

export type ConditionNode =
  | readonly ['And' | 'Or', number, number]
  | readonly ['input', string, string]
  | readonly ['resource' | 'sector', string, number]
  | readonly ['preTag', number, boolean]
  | readonly ['depot', number, number | null, number | null]
  | readonly ['namedField', string]
  | readonly ['unknown'];

export interface StateTransitionDef {
  readonly operands?: {
    readonly source?: 'incoming_field' | 'incoming_presim' | 'field' | 'prediction' | 'incoming';
    readonly hitTypes?: readonly string[];
    readonly causerFilter?: string;
    readonly rangeCm?: number;
    readonly toleranceCm?: number;
    readonly horizontal?: boolean;
    readonly nodes?: readonly ConditionNode[];
    readonly root?: number;
    readonly depotId?: number;
    readonly magazineCount?: number;
    readonly energyValue?: number;
    readonly cost?: boolean;
    readonly checkEqual?: boolean;
    readonly trigger?: string;
    readonly comparison?: string;
    readonly mode?: string;
    readonly logicKey?: string;
  };
  readonly taskType: string;
  readonly targetState: string;
  readonly startFrame?: number | null;
  readonly endFrame?: number | null;
  readonly conditional?: boolean;
}

export interface Tier2TimeDilationSpec {
  readonly startFrame: number;
  readonly endFrame: number | null;
  readonly curve: string | null;
  readonly taskEnableId?: number;
}

export interface Tier2TeamResourceMod {
  readonly startFrame: number;
  readonly endFrame: number | null;
  readonly mode: 'instant' | 'per_frame';
  readonly value: number;
  readonly resource: string;
  readonly taskEnableId?: number;
}

export interface Tier2ModifyBuff {
  readonly startFrame: number;
  readonly endFrame: number | null;
  readonly buffId: number;
  readonly targetType: string;
  readonly taskEnableId?: number;
}

export interface Tier2DepotOp {
  readonly startFrame: number;
  readonly endFrame: number | null;
  readonly depotId: number;
  readonly op: string;
  readonly isEnergy: boolean;
  readonly value: number;
  readonly taskEnableId?: number;
}

export interface Tier2TriggerAffix {
  readonly startFrame: number;
  readonly endFrame: number | null;
  readonly triggerId: number;
  readonly taskEnableId?: number;
}

export interface Tier2StateTasks {
  readonly timeDilationSpecs?: readonly Tier2TimeDilationSpec[];
  readonly forbidStamina?: readonly FrameRange[];
  readonly teamResourceMods?: readonly Tier2TeamResourceMod[];
  readonly modifyBuffs?: readonly Tier2ModifyBuff[];
  readonly preBlockDefense?: readonly FrameRange[];
  readonly depotOps?: readonly Tier2DepotOp[];
  readonly triggerAffixes?: readonly Tier2TriggerAffix[];
}

export interface PoiseWindowItem {
  readonly start_frame: number | null;
  readonly end_frame: number | null;
  readonly conditional?: boolean;
  readonly task?: string;
}

export interface CharacterPoiseDefenseDef {
  readonly tenacity?: readonly {
    readonly start: number;
    readonly end: number;
    readonly delta: number;
    readonly effective: number;
  }[];
  readonly damageSub?: readonly {
    readonly start: number;
    readonly end: number;
    readonly bp: number;
  }[];
  readonly superArmor?: readonly PoiseWindowItem[];
  readonly superArmorNormal?: readonly PoiseWindowItem[];
  readonly invincible?: readonly PoiseWindowItem[];
  readonly dodge?: readonly PoiseWindowItem[];
  readonly perfectDodge?: readonly PoiseWindowItem[];
  readonly preDefuse?: readonly PoiseWindowItem[];
  readonly defuse?: readonly PoiseWindowItem[];
}

export interface CharacterActionState {
  readonly state: string;
  readonly isEntry?: boolean;
  readonly horizon: number;
  readonly timeoutFrames?: readonly number[];
  readonly attacks?: readonly {
    /** Omitted for ANConfigFieldAttack. */
    readonly taskType?: string;
    readonly kind?: string;
    readonly damageId?: number | null;
    readonly startFrame?: number | null;
    readonly endFrame?: number | null;
    readonly summonId?: string | number | null;
    readonly conditional?: boolean;
    readonly taskEnableId?: number;
    readonly targetBuffId?: number;
    readonly causerBuffId?: number;
    readonly attackName?: string;
  }[];
  readonly poise?: CharacterPoiseDefenseDef;
  readonly cancelGates?: CancelGatesDef;
  readonly transitions?: readonly StateTransitionDef[];
  readonly cancelPairs?: readonly CancelPairTuple[];
  readonly tier2Tasks?: Tier2StateTasks;
}

export type SkillCooldownSource =
  | 'depot_ultimate_99'
  | 'depot_skill_cd'
  | 'depot_multi_charge'
  | 'depot_resource_gauge'
  | 'protect_window'
  | 'team_resource'
  | 'generic';

export interface SkillRecoverEnergyDef {
  readonly id: number;
  readonly reactorFlat?: number;
  readonly reactorRateBp?: number;
  readonly permanentLiquidFlat?: number;
  readonly permanentLiquidRateBp?: number;
}

export interface CharacterCommandDef {
  readonly requiresPreDefuse?: boolean;
  readonly cmdIndex: number;
  readonly skillId: string;
  readonly group: string;
  readonly key: string;
  readonly trigger: string;
  readonly actionSlug: string;
  readonly needTag?: number | null;
  readonly space?: string;
  readonly breakCombo?: boolean;
  readonly waitCombo?: boolean;
  readonly protectDurationSec?: number;
  readonly stickTimeSec?: number;
  readonly resType?: string;
  readonly resCount?: number;
  readonly preSkills?: readonly string[];
  readonly cooldownSec?: number;
  readonly cdCapacity?: number;
  /** B01: Audited cooldown/gating source classification (active weapon AmmoDepot, protect window, team resource, etc.). */
  readonly cdSource?: SkillCooldownSource;
  /** B01: Weapon AmmoDepot ID backing this skill's cooldown or charge/gauge. */
  readonly cdDepotId?: number;
  /** B02: Fixed skill energy recovery node from DT_SkillData_Hero.SkillRecoverEnergyID -> skillrecoverenergy. */
  readonly recoverEnergy?: SkillRecoverEnergyDef;
  /** B02: Present when SkillRecoverEnergyID > 0 has no matching row in skillrecoverenergy (e.g. Tinsley 15093001 -> 150901). */
  readonly recoverEnergyMissingId?: number;
}

export interface CharacterActionDef {
  readonly slug: string;
  readonly skillIds: readonly string[];
  readonly skillTypes: readonly string[];
  readonly primarySkillType: string;
  readonly skillGroupId: number | null;
  readonly entryState: string;
  readonly linkedDamageIds: readonly number[];
  /** Present when an Ultimate action does not consume DepotID 99 (e.g. Ashley 15013002/15013003 derived finishers). */
  readonly ultimateCostExempt?: 'derived_finisher' | 'free';
  readonly states: readonly CharacterActionState[];
}

export interface CharacterCombatShard {
  readonly schemaVersion: string;
  readonly characterId: string;
  readonly elementId: number | null;
  readonly rarity: number | null;
  readonly baseTenacity: number;
  readonly breakCoefficientBp: number;
  readonly permanentLiquidMax: number;
  /** Ultimate liquid cost from active combat weapon depot (e.g. Munin Sword01=120, not EmptyHand=130). */
  readonly ultimateCostLiquid?: number;
  /** Standard personal reactor ChainSkill cost (default 100 per TheoryCrafting §6.4). */
  readonly chainCostPersonal?: number;
  /** Hilbert Hotel shared reactor ChainSkill base cost (wpcharacterliquidcost, default 50). */
  readonly chainCostShared?: number;
  readonly baseStats: Readonly<Record<string, number>>;
  readonly talentAttrNodes?: readonly CharacterTalentAttrNodeDef[];
  readonly constellationTiers?: readonly CharacterConstellationTierDef[];
  readonly passiveAffixIds?: readonly string[];
  readonly innateAffixIds?: readonly string[];
  readonly motiveIds: readonly number[];
  readonly fps: number;
  readonly fidelity: FidelityTier;
  readonly customizerParams: Readonly<Record<string, unknown>>;
  readonly affixIds: readonly string[];
  readonly commands: readonly CharacterCommandDef[];
  readonly actions: readonly CharacterActionDef[];
}

export interface EnemyAliveAICheckEntry {
  readonly monsterTypeId: number;
  readonly spawnCount: number;
  readonly maxTypeAlive: number;
}

export interface EnemyReleaseRuleDef {
  readonly ruleId: number;
  readonly distanceCm: readonly number[];
  readonly angleDeg: readonly number[];
  readonly direction: string;
  readonly hpRatio: readonly number[];
  readonly softDistanceCm?: readonly number[];
  readonly softAngleDeg?: readonly number[];
  readonly softHpRatio?: readonly number[];
  /** Soft additive weight deltas applied in sub_A25C790 (0xA25CF60..0xA25CFF8) when bytes 0..4 pass. */
  readonly distanceWeightDelta?: number;
  readonly angleWeightDelta?: number;
  readonly hpWeightDelta?: number;
  readonly onlyBeHitState?: boolean;
  readonly counterFullAndBeHit: boolean;
  /** Byte 5 (sub_A25C790 +82): forbid casting while outside player camera FOV (sub_A1FEE98). */
  readonly outsideFOVForbidden?: boolean;
  /** Byte 6 (sub_A25C790 +83): enforce per-type + global alive AI cap (dword_EC36484). */
  readonly checkNumOfAliveAI?: boolean;
  /** Per-type spawn/cap checks (AINumberCheckMap) evaluated when checkNumOfAliveAI is true. */
  readonly aliveAIChecks?: readonly EnemyAliveAICheckEntry[];
  /** Bit 32 of sub_A25C790 X1 return: bypass skill load state check. */
  readonly ignoreSkillLoadState?: boolean;
  readonly requireRegulationLevels?: readonly number[];
  readonly baseWeight: number;
}

export interface EnemyMoveWarningDef {
  readonly type: string;
  readonly startFrame: number | null;
  readonly endFrame: number | null;
  readonly conditional: boolean;
}

export interface EnemyMoveHitDef {
  readonly kind: string;
  readonly startFrame: number | null;
  readonly endFrame: number | null;
  readonly damageId: number | null;
  readonly scale: number;
  readonly flatAdd: number;
  readonly route: string;
  readonly sourceAttr: string;
  readonly breakForce: number;
  readonly breakSuperArmorNormal: boolean;
  /** B08: Per-hit Stun_Add_Value_Parry from damageinfo (omitted when 0). */
  readonly parryStunAdd?: number;
  /** B08: Per-hit Bleed_Add_Value_Parry from damageinfo (omitted when 0). */
  readonly parryBleedAdd?: number;
}

export interface EnemyMoveTenacitySegment {
  readonly start: number;
  readonly end: number;
  readonly delta: number;
  readonly effective: number;
  readonly vulnerable?: boolean;
}

export interface EnemyMovePoiseDef {
  readonly tenacity?: readonly EnemyMoveTenacitySegment[];
  readonly superArmor?: readonly FrameRange[];
  readonly superArmorNormal?: readonly FrameRange[];
  readonly invincible?: readonly FrameRange[];
  readonly lockStun?: readonly FrameRange[];
  readonly blockDefense?: readonly FrameRange[];
}

export interface EnemyMoveStateDef {
  readonly state: string;
  readonly isEntry: boolean;
  readonly horizon: number;
  readonly timeoutFrames: readonly number[];
  readonly warnings: readonly EnemyMoveWarningDef[];
  readonly hits: readonly EnemyMoveHitDef[];
  readonly poise?: EnemyMovePoiseDef;
}

export interface EnemyMoveDef {
  readonly skillTagId: number;
  readonly inDefaultAi: boolean;
  readonly cooldown: {
    readonly groupSec: number;
    readonly startWarSec: number;
    readonly startOnActivate: boolean;
    readonly publicCd: boolean;
  };
  readonly releaseRules: readonly EnemyReleaseRuleDef[];
  readonly branchTargets: readonly number[];
  readonly resetCounterattack: boolean;
  readonly canClash?: boolean;
  readonly parryStunAdd?: number;
  readonly parryBleedAdd?: number;
  readonly hasUndefusable?: boolean;
  readonly states: readonly EnemyMoveStateDef[];
}

export type StunChannelMode = 'both' | 'hit_only' | 'ailments_only' | 'none';

export interface EnemyStunConfig {
  readonly maxStun: number;
  /** StunTime: maximum cumulative extension per break (ms). */
  readonly stunTimeMs: number;
  readonly stunRecoverTimeMs: number;
  readonly stunRecoverSpeedBp: number;
  /** StaticWeakenDuration: default weakened duration (ms). */
  readonly staticWeakenDurationMs: number;
  readonly staggerMax: number;
  readonly staggerRecoveryDelaySec: number;
  readonly staggerRecoveryRatePerSec: number;
  /** B08: Number of equal-division stagger nodes across [0, maxStun] (e.g. 2 -> 1/3 and 2/3). */
  readonly staggerTriggerCount?: number;
  /** B08: Accepted stun channels per Guide §4.4 (default 'both'). */
  readonly stunChannelMode?: StunChannelMode;
}

export interface EnemyCounterattackConfig {
  readonly max: number;
  readonly recoveryDelaySec: number;
  readonly recoveryRatePerSec: number;
  readonly protectTimeSec: number;
  readonly defaultMultiplier: number;
}

export interface EnemyCombatShard {
  readonly schemaVersion: string;
  readonly enemyId: string;
  readonly isCustomDummy?: boolean;
  readonly monsterType?: string;
  readonly isBoss?: boolean;
  readonly growthTableId?: number;
  /** C02: Per-field fallback reasons when prototype lacks base stat table rows (e.g., Werewolf 1). */
  readonly fallbackFields?: Readonly<Record<string, string>>;
  readonly fps: number;
  readonly baseTenacity: number;
  readonly defaultCollisionRadiusCm: number;
  readonly unStunDamSubRateBp?: number;
  readonly resonanceThreshold?: number;
  readonly resonanceResBp?: number;
  readonly elementResistancesBp?: Readonly<Record<string, number>>;
  /** B02: Reactor bleed drop on kill from monsterinherentattributetable.DeathBleedValue (default 10). */
  readonly deathBleedValue?: number;
  /** B02/B08: Reactor bleed bonus on parry/defuse from monsterinherentattributetable.ParrySuccessBleedValue (default 10). */
  readonly parrySuccessBleedValue?: number;
  readonly baseStats: Readonly<Record<string, number>>;
  readonly stunConfig?: EnemyStunConfig;
  readonly counterattackConfig?: EnemyCounterattackConfig;
  readonly scenarios: readonly {
    readonly key: string;
    readonly kind: string;
    readonly attackIntervalSec: number;
    readonly skillTagIds: readonly number[];
    readonly cooldownOverrides: Readonly<Record<string, unknown>>;
  }[];
  readonly moves: readonly EnemyMoveDef[];
}

export const RNG_MODE = {
  Deterministic: 'deterministic',
  SingleSeed: 'single_seed',
  MonteCarlo1000: 'monte_carlo_1000',
} as const;

export type RngMode = (typeof RNG_MODE)[keyof typeof RNG_MODE];

export const CONTACT_POLICY = {
  FirstValidFrame: 'first_valid_frame',
  ExplicitFrame: 'explicit_frame',
  Whiff: 'whiff',
  SummonOnly: 'summon_only',
} as const;

export type ContactPolicy = (typeof CONTACT_POLICY)[keyof typeof CONTACT_POLICY];

export const RESOURCE_POLICY = {
  Strict: 'strict',
  FreeSandbox: 'free_sandbox',
} as const;

export type ResourcePolicy = (typeof RESOURCE_POLICY)[keyof typeof RESOURCE_POLICY];

export const REACTOR_MODE = {
  Personal: 'personal',
  SharedHilbert: 'shared_hilbert',
} as const;

export type ReactorMode = (typeof REACTOR_MODE)[keyof typeof REACTOR_MODE];

export const ROTATION_MODE = {
  Single: 'single',
  Repeatable: 'repeatable',
  OpeningCycle: 'opening_cycle',
  Kill: 'kill',
} as const;

export type RotationMode = (typeof ROTATION_MODE)[keyof typeof ROTATION_MODE];

export const RESOURCE_SEQUENCE_SCOPE = {
  PerTask: 'per_task',
  PerCast: 'per_cast',
} as const;

export type ResourceSequenceScope =
  (typeof RESOURCE_SEQUENCE_SCOPE)[keyof typeof RESOURCE_SEQUENCE_SCOPE];

export const BLACK_IRON_TICK_ROUTE_POLICY = {
  TableDefault: 'table_default',
  DotOverride: 'dot_override',
} as const;

export type BlackIronTickRoutePolicy =
  (typeof BLACK_IRON_TICK_ROUTE_POLICY)[keyof typeof BLACK_IRON_TICK_ROUTE_POLICY];

export const RESONANCE_SCALE_ROUNDING = {
  Round4: 'round4',
  Raw: 'raw',
} as const;

export type ResonanceScaleRounding =
  (typeof RESONANCE_SCALE_ROUNDING)[keyof typeof RESONANCE_SCALE_ROUNDING];

export type CommandAnchor =
  | { readonly type: 'world'; readonly timeMs: number }
  | { readonly type: 'relative'; readonly afterCmdId: string; readonly localFrame: number };

export interface ScenarioCommand {
  /** Explicit scalar distances at cast time. Missing measurements never imply zero. */
  readonly distanceCm?: number;
  readonly horizontalDistanceCm?: number;
  /** Observed PreDefuse state at input, for scripts that start inside a reaction. */
  readonly preDefuse?: boolean;
  readonly moveSector?: { readonly mode: 'Camera' | 'Character'; readonly index: number };
  readonly id: string;
  readonly characterId: string;
  readonly kind?: 'skill' | 'move';
  readonly skillId: string;
  readonly trigger?: 'Pressed' | 'Released' | 'Hold';
  readonly anchor: CommandAnchor;
  readonly contactPolicy: ContactPolicy;
  readonly contactFrame?: number;
  readonly holdDurationMs?: number;
  /** Per cast contact, including each target. 1 = crit, 0 = non-crit, - = inherit. */
  readonly critHits?: string;
  /** Optional explicit target ID for multi-target scenarios (defaults to primary enemy). */
  readonly targetId?: string;
  /** Optional multi-target hit policy (single | aoe_all | cleave_n). */
  readonly targetPolicy?: TargetPolicy;
  /** Max targets hit when targetPolicy === 'cleave_n' (default 2). */
  readonly cleaveCount?: number;
}

export interface RosterLoadout {
  readonly characterId: string;
  readonly level: number;
  readonly breakLevel?: number;
  readonly constellation: number;
  readonly skillLevels: Readonly<Record<string, number>>;
  /** Selected attribute talent node IDs (nodes 6..17). Omitted/empty = 0/12 (preserves legacy saves & golden presets). */
  readonly talentNodes?: readonly number[];
  /** Whether passive skill node 5 is unlocked (defaults to true when omitted for legacy/preset compatibility). */
  readonly passiveUnlocked?: boolean;
  readonly motive?: {
    readonly motiveId: number;
    readonly level: number;
    readonly breakLevel: number;
    readonly refineLevel: number;
  };
  /** Full M3a equipment loadout: 1 MainEquipment (Epiphany) + up to 4 SubEquipment slots + Enchants + custom sub-stats. */
  readonly equipment?: CharacterEquipmentLoadout;
  readonly extraPctOutBp?: Readonly<Record<string, number>>;
  readonly extraFlatOut?: Readonly<Record<string, number>>;
  readonly extraRatesBp?: Readonly<Record<string, number>>;
  readonly panelOverrides?: Readonly<Record<string, number>>;
  readonly initialTags?: readonly number[];
  readonly initialSpace?: string;
  /** Initial ultimate preparation charge (0..permanentLiquidMax; defaults to 0 in training/strict mode). */
  readonly initialPermanentLiquid?: number;
  /** Initial personal reactor energy (0..100; defaults to 0 in training/strict mode). */
  readonly initialReactorEnergy?: number;
  /** Optional explicit extra affix IDs activated on this character. */
  readonly affixIds?: readonly string[];
  /** Set true to skip auto-activating passive/constellation/motive affixes. */
  readonly disableDefaultAffixes?: boolean;
}

export interface ScenarioInitialBuff {
  readonly targetId: string;
  readonly sourceId: string;
  readonly buffId: number;
  readonly level?: number;
  readonly stacks?: number;
  readonly overrideDurationMs?: number;
  readonly defOverride?: Partial<BuffDef>;
}

export interface ScenarioExtraTarget {
  readonly targetId: string;
  readonly label?: string;
  readonly level?: number;
  readonly defenseOverride?: number;
  readonly maxHp?: number;
  readonly elementResOverride?: number;
  readonly resonanceResOverride?: number;
  readonly normalDmgRedOverride?: number;
  readonly stunned?: boolean;
  readonly breakDefLoss?: number;
  readonly maxStun?: number;
  readonly stunTimeMs?: number;
  readonly abnormalThreshold?: number;
  readonly lockOneHp?: boolean;
  readonly enableWeakExtension?: boolean;
  readonly weakExtensionBudgetMs?: number;
  readonly chainStaticWeaken?: boolean;
  readonly staticWeakenDurationMsOverride?: number;
  readonly stunChannelMode?: StunChannelMode;
  readonly staggerTriggerCountOverride?: number;
  readonly stunSubRateBpOverride?: number;
  readonly bleedTypeCoeff?: number;
}

export interface ScenarioReactorConfig {
  readonly enabled: boolean;
  /** Map of characterId -> equipped catalyst IDs (up to 3 per character). */
  readonly equippedByCharacter: Readonly<Record<string, readonly number[]>>;
  /** Optional team power budget cap override (defaults to core.reactor.maxTeamPower = 14; 0 = unlimited). */
  readonly maxTeamPower?: number;
}

export interface ScenarioEnvironmentConfig {
  /** Selected practical stage preset ID (e.g. 'hypothetical_exp_max_neutral', 'abyss_200601'). */
  readonly stagePresetId?: string;
  /** Environment permanent team ATK% bonus in basis points (e.g. 2000 = +20%). */
  readonly envTeamAtkPctBp?: number;
  /** When true, initializes each roster member's opening ultimate charge to their ultimateCostLiquid (unless explicitly overridden). */
  readonly initialFullUlt?: boolean;
  /** Optional compiled Abyss/Stage room affix ID activated on all roster actors (e.g. '61011' -> +100% DMG 20s on ChainSkill). */
  readonly roomAffixId?: string;
}

export interface ScenarioSwitchCommand {
  readonly timeMs: number;
  readonly toCharacterId: string;
  /** Optional bypass of unSwitchable gate for deterministic tests. */
  readonly force?: boolean;
}

export interface ScenarioEnemyScriptCommand {
  readonly id: string;
  readonly skillTagId: number;
  readonly startWorldMs: number;
}

export interface CombatScenario {
  readonly schemaVersion: string;
  readonly packHash: string;
  readonly clockMode: ClockMode;
  readonly fps: SupportedFps;
  readonly rngMode: RngMode;
  readonly critPolicy?: CritPolicy;
  readonly applyAttackSpeed?: boolean;
  readonly seed: number;
  readonly durationMs: number;
  readonly allowExperimentalCharacters?: boolean;
  /** Resource enforcement policy: 'strict' (training ground / live rules, default) vs 'free_sandbox' (waives ult/chain payment). */
  readonly resourcePolicy?: ResourcePolicy;
  /** Reactor energy ledger mode: 'personal' (100-cost per actor, default) vs 'shared_hilbert' (50-cost team shared reactor). */
  readonly reactorMode?: ReactorMode;
  /** Initial shared reactor energy when reactorMode === 'shared_hilbert' (0..100; defaults to 50 per §7.1). */
  readonly initialSharedReactorEnergy?: number;
  /** Optional initial 7-element breakdown for proportional reactor deduction (§6.4). */
  readonly initialSharedReactorElements?: Readonly<Record<string, number>>;
  /** B02: Same-sequence decay scope across multi-task casts ('per_task' default vs 'per_cast'). */
  readonly resourceSequenceScope?: ResourceSequenceScope;
  /** B06: [Runtime-Pending] BlackIron 4570 tick route ('table_default' = AbnElement_Damage vs 'dot_override' = ResonanceDot). */
  readonly blackIronTickRoutePolicy?: BlackIronTickRoutePolicy;
  /** B06: Uniform 7-element resonance baseScale precision ('round4' matching Guide Table 3.2 vs 'raw' damageinfo floats). */
  readonly resonanceScaleRounding?: ResonanceScaleRounding;
  readonly initialTeamResources?: Readonly<Record<string, number>>;
  /** Optional TeamStamina regen rate per second when ForbidStamina is inactive (default 0 unless enabled). */
  readonly staminaRegenPerSec?: number;
  readonly maxTeamStamina?: number;
  readonly roster: readonly RosterLoadout[];
  readonly enemy: {
    readonly enemyId: string;
    readonly scenarioKey: string;
    readonly level: number;
    /** B05: 'dummy' (default 1,000,000 HP + linear estimate) vs 'level_growth' (exact enemy growth table). */
    readonly statMode?: 'dummy' | 'level_growth';
    readonly atkOverride?: number;
    readonly defenseOverride?: number;
    readonly maxHp?: number;
    readonly elementResOverride?: number;
    readonly resonanceResOverride?: number;
    readonly normalDmgRedOverride?: number;
    readonly maxStunOverride?: number;
    readonly stunTimeMsOverride?: number;
    readonly tenacityOverride?: number;
    readonly initialTeamShield?: number;
    readonly initialPersonalShield?: number;
    readonly lockOneHp?: boolean;
    readonly stunned?: boolean;
    readonly breakDefLoss?: number;
    readonly enableAutoAttacks?: boolean;
    readonly autoAttackMoveTagId?: number;
    readonly autoAttackStartWorldMs?: number;
    readonly counterattackAttr253Bp?: number;
    readonly abnormalThreshold?: number;
    /** Attacks extend weakness by default. Set false for comparison runs. */
    readonly enableWeakExtension?: boolean;
    /** Optional lower per-break cap in ms, bounded by StunTime. */
    readonly weakExtensionBudgetMs?: number;
    /** Legacy share field, ignored by the simulator. StaticWeakenDuration is the base duration of a single phase. */
    readonly chainStaticWeaken?: boolean;
    /** Override the default weakened duration in ms. */
    readonly staticWeakenDurationMsOverride?: number;
    /** B08: Accepted stun channels ('both' default | 'hit_only' | 'ailments_only' | 'none'). */
    readonly stunChannelMode?: StunChannelMode;
    /** B08: Override equal-division stagger node count N (k/(N+1)). */
    readonly staggerTriggerCountOverride?: number;
    /** B08: Optional target stun reduction (DEF_Stun_Sub_Rate in bp). */
    readonly stunSubRateBpOverride?: number;
    /** B02: §6.3 target bleed type coefficient K (min 1, default 1). */
    readonly bleedTypeCoeff?: number;
  };
  /** R05 [Runtime-Pending] multiplayer resonance overflow & trigger attribution policy (default: 'trigger_owner'). */
  readonly resonanceOverflowPolicy?: ResonanceOverflowPolicy;
  /** Optional Liquid Silver Reactor catalyst plugin (M3c, default disabled). */
  readonly reactor?: ScenarioReactorConfig;
  /** Optional practical stage / abyss environment configuration (Phase A2). */
  readonly environment?: ScenarioEnvironmentConfig;
  /** Phase B4: Evaluation mode ('single' default | 'repeatable' | 'opening_cycle' | 'kill'). */
  readonly rotationMode?: RotationMode;
  /** Phase B4: Opening vs Cycle split boundary in world ms (used when rotationMode === 'opening_cycle'). */
  readonly cycleStartWorldMs?: number;
  /** Phase B4: Optional toggle to carry personal reactor energy across loops in 'repeatable' mode (default false). */
  readonly carryPersonalReactorOnRepeat?: boolean;
  /** Phase C1: Official Offensive Assist mode (A/E forward-chain order + per-hit 0.96 damage multiplier). */
  readonly offensiveAssist?: boolean;
  readonly enemyScript?: readonly ScenarioEnemyScriptCommand[];
  readonly extraTargets?: readonly ScenarioExtraTarget[];
  readonly summonDefOverrides?: Readonly<Record<string, Partial<CoreSummonDef>>>;
  readonly initialBuffs?: readonly ScenarioInitialBuff[];
  readonly switchCommands?: readonly ScenarioSwitchCommand[];
  readonly commands: readonly ScenarioCommand[];
}

export interface LoadedCombatPack {
  readonly manifest: CombatManifest;
  readonly core: CombatCore;
  readonly affixIr: AffixIrPack;
  readonly chars: Readonly<Record<string, CharacterCombatShard>>;
  readonly enemies: Readonly<Record<string, EnemyCombatShard>>;
  readonly forwardChains?: CombatForwardChainsPack;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  readonly severity: ValidationSeverity;
  readonly code: string;
  readonly message: string;
  readonly path?: string;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

const VALID_CLOCK_MODES: ReadonlySet<string> = new Set(Object.values(CLOCK_MODE));
const VALID_FPS: ReadonlySet<number> = new Set([30, 60, 120]);
const VALID_RNG_MODES: ReadonlySet<string> = new Set(Object.values(RNG_MODE));
const VALID_CRIT_POLICIES: ReadonlySet<string> = new Set(Object.values(CRIT_POLICY));
const VALID_CONTACT_POLICIES: ReadonlySet<string> = new Set(Object.values(CONTACT_POLICY));
const VALID_TARGET_POLICIES: ReadonlySet<string> = new Set(Object.values(TARGET_POLICY));
const VALID_OVERFLOW_POLICIES: ReadonlySet<string> = new Set(
  Object.values(RESONANCE_OVERFLOW_POLICY),
);
const VALID_COMMAND_KINDS: ReadonlySet<string> = new Set(['skill', 'move']);
const VALID_TRIGGERS: ReadonlySet<string> = new Set(['Pressed', 'Released', 'Hold']);
const VALID_RESOURCE_POLICIES: ReadonlySet<string> = new Set(Object.values(RESOURCE_POLICY));
const VALID_REACTOR_MODES: ReadonlySet<string> = new Set(Object.values(REACTOR_MODE));
const VALID_ROTATION_MODES: ReadonlySet<string> = new Set(Object.values(ROTATION_MODE));
const VALID_RESOURCE_SEQUENCE_SCOPES: ReadonlySet<string> = new Set(
  Object.values(RESOURCE_SEQUENCE_SCOPE),
);
const VALID_BLACK_IRON_TICK_POLICIES: ReadonlySet<string> = new Set(
  Object.values(BLACK_IRON_TICK_ROUTE_POLICY),
);
const VALID_RESONANCE_SCALE_ROUNDING: ReadonlySet<string> = new Set(
  Object.values(RESONANCE_SCALE_ROUNDING),
);
const VALID_STUN_CHANNEL_MODES: ReadonlySet<string> = new Set([
  'both',
  'hit_only',
  'ailments_only',
  'none',
]);

export const SCENARIO_CAPACITY_LIMITS = {
  maxRoster: 4,
  maxCommands: 512,
  maxSwitches: 512,
  maxEnemyScript: 512,
  maxExtraTargets: 3,
  maxInitialBuffs: 128,
  maxTagsPerMember: 64,
  maxAffixesPerMember: 128,
  maxDurationMs: 600_000,
} as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function hasPrototypePollutionKeys(obj: unknown, depth: number = 0): boolean {
  if (depth > 16 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasPrototypePollutionKeys(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const rec = obj as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return true;
    if (hasPrototypePollutionKeys(rec[key], depth + 1)) return true;
  }
  return false;
}

function validateNumericMap(
  raw: unknown,
  path: string,
  issues: ValidationIssue[],
  minValue?: number,
): void {
  if (!isPlainObject(raw)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_TYPE',
      message: `${path} must be an object of finite numbers`,
      path,
    });
    return;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      issues.push({
        severity: 'error',
        code: 'NON_FINITE_NUMBER',
        message: `${path}.${k} must be a finite number`,
        path: `${path}.${k}`,
      });
    } else if (minValue !== undefined && v < minValue) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: `${path}.${k} must be >= ${minValue}, got ${v}`,
        path: `${path}.${k}`,
      });
    }
  }
}

/**
 * Pack-independent structural, type, enum, finite-number, reference, and capacity validator.
 * Shared across JSON import, URL share decode, LocalStorage draft hydration, Worker validation,
 * and `validateScenario()`. Never throws on malformed or partial inputs.
 */
export function validateScenarioStructure(
  raw: unknown,
  options?: { readonly maxCommands?: number },
): ValidationReport {
  const issues: ValidationIssue[] = [];
  const maxCommands = options?.maxCommands ?? SCENARIO_CAPACITY_LIMITS.maxCommands;

  if (!isPlainObject(raw)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_TYPE',
      message: 'Scenario root must be a JSON object',
      path: 'scenario',
    });
    return { ok: false, issues };
  }
  if (hasPrototypePollutionKeys(raw)) {
    issues.push({
      severity: 'error',
      code: 'UNSAFE_KEYS',
      message: 'Scenario contains forbidden prototype keys',
      path: 'scenario',
    });
    return { ok: false, issues };
  }

  // Required top-level scalars
  if (typeof raw.schemaVersion !== 'string' || raw.schemaVersion.trim().length === 0) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FIELD',
      message: 'scenario.schemaVersion must be a non-empty string',
      path: 'scenario.schemaVersion',
    });
  }
  if (typeof raw.packHash !== 'string' || raw.packHash.trim().length === 0) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FIELD',
      message: 'scenario.packHash must be a non-empty string',
      path: 'scenario.packHash',
    });
  }
  if (typeof raw.clockMode !== 'string' || !VALID_CLOCK_MODES.has(raw.clockMode)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported clockMode: ${String(raw.clockMode)}`,
      path: 'scenario.clockMode',
    });
  }
  if (typeof raw.fps !== 'number' || !VALID_FPS.has(raw.fps)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported fps: ${String(raw.fps)}`,
      path: 'scenario.fps',
    });
  }
  if (typeof raw.rngMode !== 'string' || !VALID_RNG_MODES.has(raw.rngMode)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported rngMode: ${String(raw.rngMode)}`,
      path: 'scenario.rngMode',
    });
  }
  if (raw.critPolicy !== undefined && (typeof raw.critPolicy !== 'string' || !VALID_CRIT_POLICIES.has(raw.critPolicy))) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported critPolicy: ${String(raw.critPolicy)}`,
      path: 'scenario.critPolicy',
    });
  }
  if (typeof raw.seed !== 'number' || !Number.isSafeInteger(raw.seed)) {
    issues.push({
      severity: 'error',
      code: 'NON_FINITE_NUMBER',
      message: 'scenario.seed must be a safe integer',
      path: 'scenario.seed',
    });
  }
  if (
    typeof raw.durationMs !== 'number' ||
    !Number.isFinite(raw.durationMs) ||
    raw.durationMs <= 0 ||
    raw.durationMs > SCENARIO_CAPACITY_LIMITS.maxDurationMs
  ) {
    issues.push({
      severity: 'error',
      code: 'OUT_OF_RANGE',
      message: `durationMs must be finite in (0, ${SCENARIO_CAPACITY_LIMITS.maxDurationMs}], got ${String(raw.durationMs)}`,
      path: 'scenario.durationMs',
    });
  }
  if (
    raw.staminaRegenPerSec !== undefined &&
    (typeof raw.staminaRegenPerSec !== 'number' || !Number.isFinite(raw.staminaRegenPerSec) || raw.staminaRegenPerSec < 0)
  ) {
    issues.push({
      severity: 'error',
      code: 'OUT_OF_RANGE',
      message: 'staminaRegenPerSec must be a finite number >= 0',
      path: 'scenario.staminaRegenPerSec',
    });
  }
  if (
    raw.maxTeamStamina !== undefined &&
    (typeof raw.maxTeamStamina !== 'number' || !Number.isFinite(raw.maxTeamStamina) || raw.maxTeamStamina <= 0)
  ) {
    issues.push({
      severity: 'error',
      code: 'OUT_OF_RANGE',
      message: 'maxTeamStamina must be a finite number > 0',
      path: 'scenario.maxTeamStamina',
    });
  }
  if (raw.applyAttackSpeed !== undefined && typeof raw.applyAttackSpeed !== 'boolean')
    issues.push({severity:'error',code:'INVALID_TYPE',path:'scenario.applyAttackSpeed',message:'Expected a boolean'});
  if (raw.offensiveAssist !== undefined && typeof raw.offensiveAssist !== 'boolean')
    issues.push({severity:'error',code:'INVALID_TYPE',path:'scenario.offensiveAssist',message:'Expected a boolean'});
  if (
    raw.resourcePolicy !== undefined &&
    (typeof raw.resourcePolicy !== 'string' || !VALID_RESOURCE_POLICIES.has(raw.resourcePolicy))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported resourcePolicy: ${String(raw.resourcePolicy)}`,
      path: 'scenario.resourcePolicy',
    });
  }
  if (
    raw.reactorMode !== undefined &&
    (typeof raw.reactorMode !== 'string' || !VALID_REACTOR_MODES.has(raw.reactorMode))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported reactorMode: ${String(raw.reactorMode)}`,
      path: 'scenario.reactorMode',
    });
  }
  if (
    raw.rotationMode !== undefined &&
    (typeof raw.rotationMode !== 'string' || !VALID_ROTATION_MODES.has(raw.rotationMode))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported rotationMode: ${String(raw.rotationMode)}`,
      path: 'scenario.rotationMode',
    });
  }
  if (
    raw.cycleStartWorldMs !== undefined &&
    (typeof raw.cycleStartWorldMs !== 'number' ||
      !Number.isFinite(raw.cycleStartWorldMs) ||
      raw.cycleStartWorldMs < 0 ||
      (typeof raw.durationMs === 'number' &&
        Number.isFinite(raw.durationMs) &&
        raw.cycleStartWorldMs > raw.durationMs))
  ) {
    issues.push({
      severity: 'error',
      code: 'OUT_OF_RANGE',
      message: `cycleStartWorldMs must be finite in [0, durationMs], got ${String(raw.cycleStartWorldMs)}`,
      path: 'scenario.cycleStartWorldMs',
    });
  }
  if (
    raw.carryPersonalReactorOnRepeat !== undefined &&
    typeof raw.carryPersonalReactorOnRepeat !== 'boolean'
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_TYPE',
      message: 'carryPersonalReactorOnRepeat must be a boolean',
      path: 'scenario.carryPersonalReactorOnRepeat',
    });
  }
  if (
    raw.initialSharedReactorEnergy !== undefined &&
    (typeof raw.initialSharedReactorEnergy !== 'number' ||
      !Number.isFinite(raw.initialSharedReactorEnergy) ||
      raw.initialSharedReactorEnergy < 0 ||
      raw.initialSharedReactorEnergy > 100)
  ) {
    issues.push({
      severity: 'error',
      code: 'OUT_OF_RANGE',
      message: `initialSharedReactorEnergy must be finite in [0, 100], got ${String(raw.initialSharedReactorEnergy)}`,
      path: 'scenario.initialSharedReactorEnergy',
    });
  }
  if (raw.initialSharedReactorElements !== undefined) {
    validateNumericMap(
      raw.initialSharedReactorElements,
      'scenario.initialSharedReactorElements',
      issues,
      0,
    );
  }
  if (
    raw.resourceSequenceScope !== undefined &&
    (typeof raw.resourceSequenceScope !== 'string' ||
      !VALID_RESOURCE_SEQUENCE_SCOPES.has(raw.resourceSequenceScope))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported resourceSequenceScope: ${String(raw.resourceSequenceScope)}`,
      path: 'scenario.resourceSequenceScope',
    });
  }
  if (
    raw.blackIronTickRoutePolicy !== undefined &&
    (typeof raw.blackIronTickRoutePolicy !== 'string' ||
      !VALID_BLACK_IRON_TICK_POLICIES.has(raw.blackIronTickRoutePolicy))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported blackIronTickRoutePolicy: ${String(raw.blackIronTickRoutePolicy)}`,
      path: 'scenario.blackIronTickRoutePolicy',
    });
  }
  if (
    raw.resonanceScaleRounding !== undefined &&
    (typeof raw.resonanceScaleRounding !== 'string' ||
      !VALID_RESONANCE_SCALE_ROUNDING.has(raw.resonanceScaleRounding))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported resonanceScaleRounding: ${String(raw.resonanceScaleRounding)}`,
      path: 'scenario.resonanceScaleRounding',
    });
  }
  if (raw.initialTeamResources !== undefined) {
    if (isPlainObject(raw.initialTeamResources)) {
      const count = raw.initialTeamResources['Depot10091002'];
      if (count !== undefined && (!Number.isSafeInteger(count) || Number(count) < 0))
        issues.push({severity: 'error', code: 'INVALID_DEPOT_COUNT', path: 'scenario.initialTeamResources.Depot10091002', message: 'Magazine count must be a non-negative integer'});
    }
    validateNumericMap(raw.initialTeamResources, 'scenario.initialTeamResources', issues);
  }
  if (
    raw.resonanceOverflowPolicy !== undefined &&
    (typeof raw.resonanceOverflowPolicy !== 'string' || !VALID_OVERFLOW_POLICIES.has(raw.resonanceOverflowPolicy))
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_ENUM',
      message: `Unsupported resonanceOverflowPolicy: ${String(raw.resonanceOverflowPolicy)}`,
      path: 'scenario.resonanceOverflowPolicy',
    });
  }

  // Roster array
  const rosterIds = new Set<string>();
  if (!Array.isArray(raw.roster)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FIELD',
      message: 'scenario.roster must be a non-empty array',
      path: 'scenario.roster',
    });
  } else {
    if (raw.roster.length === 0 || raw.roster.length > SCENARIO_CAPACITY_LIMITS.maxRoster) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: `scenario.roster must contain 1..${SCENARIO_CAPACITY_LIMITS.maxRoster} members, got ${raw.roster.length}`,
        path: 'scenario.roster',
      });
    }
    for (let i = 0; i < raw.roster.length; i++) {
      const m = raw.roster[i];
      const basePath = `scenario.roster[${i}]`;
      if (!isPlainObject(m)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: `${basePath} must be an object`,
          path: basePath,
        });
        continue;
      }
      if (typeof m.characterId !== 'string' || m.characterId.trim().length === 0) {
        issues.push({
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `${basePath}.characterId must be a non-empty string`,
          path: `${basePath}.characterId`,
        });
      } else {
        if (rosterIds.has(m.characterId)) {
          issues.push({
            severity: 'error',
            code: 'DUPLICATE_ROSTER_MEMBER',
            message: `Duplicate characterId ${m.characterId} in roster`,
            path: basePath,
          });
        }
        rosterIds.add(m.characterId);
      }
      if (typeof m.level !== 'number' || !Number.isFinite(m.level) || m.level < 1 || m.level > 120) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${basePath}.level must be finite in [1, 120]`,
          path: `${basePath}.level`,
        });
      }
      if (
        m.breakLevel !== undefined &&
        (typeof m.breakLevel !== 'number' || !Number.isFinite(m.breakLevel) || m.breakLevel < 0 || m.breakLevel > 12)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${basePath}.breakLevel must be finite in [0, 12]`,
          path: `${basePath}.breakLevel`,
        });
      }
      if (
        typeof m.constellation !== 'number' ||
        !Number.isFinite(m.constellation) ||
        m.constellation < 0 ||
        m.constellation > 6
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${basePath}.constellation must be finite in [0, 6]`,
          path: `${basePath}.constellation`,
        });
      }
      if (!isPlainObject(m.skillLevels)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `${basePath}.skillLevels must be an object`,
          path: `${basePath}.skillLevels`,
        });
      } else {
        for (const [key, level] of Object.entries(m.skillLevels)) {
          if (!Number.isInteger(level) || Number(level) > 20) issues.push({
            severity: 'error', code: 'INVALID_SKILL_LEVEL', path: `${basePath}.skillLevels.${key}`,
            message: 'Skill level must be an integer from 1 to 20',
          });
        }
        validateNumericMap(m.skillLevels, `${basePath}.skillLevels`, issues, 1);
      }
      if (m.panelOverrides !== undefined) {
        validateNumericMap(m.panelOverrides, `${basePath}.panelOverrides`, issues);
      }
      if (m.extraPctOutBp !== undefined) {
        validateNumericMap(m.extraPctOutBp, `${basePath}.extraPctOutBp`, issues);
      }
      if (m.extraFlatOut !== undefined) {
        validateNumericMap(m.extraFlatOut, `${basePath}.extraFlatOut`, issues);
      }
      if (m.extraRatesBp !== undefined) {
        validateNumericMap(m.extraRatesBp, `${basePath}.extraRatesBp`, issues);
      }
      if (m.talentNodes !== undefined) {
        if (!Array.isArray(m.talentNodes) || m.talentNodes.length > 16) {
          issues.push({
            severity: 'error',
            code: 'INVALID_TALENT_NODES',
            message: `${basePath}.talentNodes must be an array of <= 16 integer node IDs`,
            path: `${basePath}.talentNodes`,
          });
        } else {
          const seenTalent = new Set<number>();
          for (let ti = 0; ti < m.talentNodes.length; ti++) {
            const nid = m.talentNodes[ti];
            if (typeof nid !== 'number' || !Number.isInteger(nid) || nid <= 0) {
              issues.push({
                severity: 'error',
                code: 'INVALID_TALENT_NODES',
                message: `${basePath}.talentNodes[${ti}] must be a positive integer`,
                path: `${basePath}.talentNodes[${ti}]`,
              });
            } else if (seenTalent.has(nid)) {
              issues.push({
                severity: 'error',
                code: 'DUPLICATE_TALENT_NODE',
                message: `Duplicate talent node ID ${nid} in ${basePath}.talentNodes`,
                path: `${basePath}.talentNodes[${ti}]`,
              });
            } else {
              seenTalent.add(nid);
            }
          }
        }
      }
      if (m.passiveUnlocked !== undefined && typeof m.passiveUnlocked !== 'boolean') {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: `${basePath}.passiveUnlocked must be a boolean`,
          path: `${basePath}.passiveUnlocked`,
        });
      }
      if (m.motive !== undefined) {
        if (!isPlainObject(m.motive)) {
          issues.push({
            severity: 'error',
            code: 'INVALID_TYPE',
            message: `${basePath}.motive must be an object`,
            path: `${basePath}.motive`,
          });
        } else {
          for (const mk of ['motiveId', 'level', 'breakLevel', 'refineLevel'] as const) {
            if (typeof m.motive[mk] !== 'number' || !Number.isFinite(m.motive[mk] as number)) {
              issues.push({
                severity: 'error',
                code: 'NON_FINITE_NUMBER',
                message: `${basePath}.motive.${mk} must be a finite number`,
                path: `${basePath}.motive.${mk}`,
              });
            }
          }
        }
      }
      if (m.equipment !== undefined && !isPlainObject(m.equipment)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: `${basePath}.equipment must be an object`,
          path: `${basePath}.equipment`,
        });
      }
      if (m.initialTags !== undefined) {
        if (!Array.isArray(m.initialTags) || m.initialTags.length > SCENARIO_CAPACITY_LIMITS.maxTagsPerMember) {
          issues.push({
            severity: 'error',
            code: 'OUT_OF_RANGE',
            message: `${basePath}.initialTags must be an array of <= ${SCENARIO_CAPACITY_LIMITS.maxTagsPerMember} finite numbers`,
            path: `${basePath}.initialTags`,
          });
        } else if (m.initialTags.some((t) => typeof t !== 'number' || !Number.isFinite(t))) {
          issues.push({
            severity: 'error',
            code: 'NON_FINITE_NUMBER',
            message: `${basePath}.initialTags entries must be finite numbers`,
            path: `${basePath}.initialTags`,
          });
        }
      }
      if (
        m.initialPermanentLiquid !== undefined &&
        (typeof m.initialPermanentLiquid !== 'number' ||
          !Number.isFinite(m.initialPermanentLiquid) ||
          m.initialPermanentLiquid < 0)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${basePath}.initialPermanentLiquid must be a finite number >= 0`,
          path: `${basePath}.initialPermanentLiquid`,
        });
      }
      if (
        m.initialReactorEnergy !== undefined &&
        (typeof m.initialReactorEnergy !== 'number' ||
          !Number.isFinite(m.initialReactorEnergy) ||
          m.initialReactorEnergy < 0 ||
          m.initialReactorEnergy > 100)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${basePath}.initialReactorEnergy must be a finite number in [0, 100]`,
          path: `${basePath}.initialReactorEnergy`,
        });
      }
      if (m.affixIds !== undefined) {
        if (!Array.isArray(m.affixIds) || m.affixIds.length > SCENARIO_CAPACITY_LIMITS.maxAffixesPerMember) {
          issues.push({
            severity: 'error',
            code: 'OUT_OF_RANGE',
            message: `${basePath}.affixIds must be an array of <= ${SCENARIO_CAPACITY_LIMITS.maxAffixesPerMember} strings`,
            path: `${basePath}.affixIds`,
          });
        } else if (m.affixIds.some((a) => typeof a !== 'string' || a.length === 0)) {
          issues.push({
            severity: 'error',
            code: 'INVALID_TYPE',
            message: `${basePath}.affixIds entries must be non-empty strings`,
            path: `${basePath}.affixIds`,
          });
        }
      }
    }
  }

  // Enemy object
  let primaryEnemyId = '';
  if (!isPlainObject(raw.enemy)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FIELD',
      message: 'scenario.enemy must be an object',
      path: 'scenario.enemy',
    });
  } else {
    if (typeof raw.enemy.enemyId !== 'string' || raw.enemy.enemyId.trim().length === 0) {
      issues.push({
        severity: 'error',
        code: 'MISSING_FIELD',
        message: 'scenario.enemy.enemyId must be a non-empty string',
        path: 'scenario.enemy.enemyId',
      });
    } else {
      primaryEnemyId = raw.enemy.enemyId;
    }
    if (typeof raw.enemy.scenarioKey !== 'string' || raw.enemy.scenarioKey.trim().length === 0) {
      issues.push({
        severity: 'error',
        code: 'MISSING_FIELD',
        message: 'scenario.enemy.scenarioKey must be a non-empty string',
        path: 'scenario.enemy.scenarioKey',
      });
    }
    if (
      typeof raw.enemy.level !== 'number' ||
      !Number.isInteger(raw.enemy.level) ||
      raw.enemy.level < 1 ||
      raw.enemy.level > 200
    ) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: 'scenario.enemy.level must be finite in [1, 200]',
        path: 'scenario.enemy.level',
      });
    }
    if (
      raw.enemy.statMode !== undefined &&
      raw.enemy.statMode !== 'dummy' &&
      raw.enemy.statMode !== 'level_growth'
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_ENUM',
        message: `Unsupported enemy statMode: ${String(raw.enemy.statMode)}`,
        path: 'scenario.enemy.statMode',
      });
    }
    const optNumFields = [
      'atkOverride',
      'defenseOverride',
      'maxHp',
      'elementResOverride',
      'resonanceResOverride',
      'normalDmgRedOverride',
      'maxStunOverride',
      'stunTimeMsOverride',
      'tenacityOverride',
      'initialTeamShield',
      'initialPersonalShield',
      'breakDefLoss',
      'autoAttackMoveTagId',
      'autoAttackStartWorldMs',
      'counterattackAttr253Bp',
      'abnormalThreshold',
      'weakExtensionBudgetMs',
      'staticWeakenDurationMsOverride',
      'staggerTriggerCountOverride',
      'stunSubRateBpOverride',
      'bleedTypeCoeff',
    ] as const;
    for (const k of optNumFields) {
      const val = raw.enemy[k];
      if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val))) {
        issues.push({
          severity: 'error',
          code: 'NON_FINITE_NUMBER',
          message: `scenario.enemy.${k} must be a finite number`,
          path: `scenario.enemy.${k}`,
        });
      }
    }
    if (
      raw.enemy.stunChannelMode !== undefined &&
      (typeof raw.enemy.stunChannelMode !== 'string' ||
        !VALID_STUN_CHANNEL_MODES.has(raw.enemy.stunChannelMode))
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_ENUM',
        message: `Unsupported enemy stunChannelMode: ${String(raw.enemy.stunChannelMode)}`,
        path: 'scenario.enemy.stunChannelMode',
      });
    }
    if (
      raw.enemy.weakExtensionBudgetMs !== undefined &&
      typeof raw.enemy.weakExtensionBudgetMs === 'number' &&
      raw.enemy.weakExtensionBudgetMs < 0
    ) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: 'scenario.enemy.weakExtensionBudgetMs must be >= 0',
        path: 'scenario.enemy.weakExtensionBudgetMs',
      });
    }
    if (
      raw.enemy.staticWeakenDurationMsOverride !== undefined &&
      typeof raw.enemy.staticWeakenDurationMsOverride === 'number' &&
      raw.enemy.staticWeakenDurationMsOverride < 0
    ) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: 'scenario.enemy.staticWeakenDurationMsOverride must be >= 0',
        path: 'scenario.enemy.staticWeakenDurationMsOverride',
      });
    }
    if (
      raw.enemy.staggerTriggerCountOverride !== undefined &&
      typeof raw.enemy.staggerTriggerCountOverride === 'number' &&
      (!Number.isInteger(raw.enemy.staggerTriggerCountOverride) ||
        raw.enemy.staggerTriggerCountOverride < 0)
    ) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: 'scenario.enemy.staggerTriggerCountOverride must be a non-negative integer',
        path: 'scenario.enemy.staggerTriggerCountOverride',
      });
    }
    if (typeof raw.enemy.maxHp === 'number' && raw.enemy.maxHp <= 0) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: 'scenario.enemy.maxHp must be > 0',
        path: 'scenario.enemy.maxHp',
      });
    }
  }

  // Optional extraTargets
  if (raw.extraTargets !== undefined) {
    if (!Array.isArray(raw.extraTargets)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TYPE',
        message: 'scenario.extraTargets must be an array',
        path: 'scenario.extraTargets',
      });
    } else {
      if (raw.extraTargets.length > SCENARIO_CAPACITY_LIMITS.maxExtraTargets) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `extraTargets supports at most ${SCENARIO_CAPACITY_LIMITS.maxExtraTargets} additional target slots (4 total), got ${raw.extraTargets.length}`,
          path: 'scenario.extraTargets',
        });
      }
      const seenTargets = new Set<string>(primaryEnemyId ? [`enemy:${primaryEnemyId}`] : []);
      for (let i = 0; i < raw.extraTargets.length; i++) {
        const et = raw.extraTargets[i];
        const tp = `scenario.extraTargets[${i}]`;
        if (!isPlainObject(et)) {
          issues.push({ severity: 'error', code: 'INVALID_TYPE', message: `${tp} must be an object`, path: tp });
          continue;
        }
        if (typeof et.targetId !== 'string' || et.targetId.trim().length === 0 || seenTargets.has(et.targetId)) {
          issues.push({
            severity: 'error',
            code: 'DUPLICATE_TARGET_ID',
            message: `Extra target '${String(et.targetId)}' is empty or duplicates an existing target slot`,
            path: `${tp}.targetId`,
          });
        } else {
          seenTargets.add(et.targetId);
        }
      }
    }
  }

  // Optional switchCommands
  if (raw.switchCommands !== undefined) {
    if (!Array.isArray(raw.switchCommands)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TYPE',
        message: 'scenario.switchCommands must be an array',
        path: 'scenario.switchCommands',
      });
    } else {
      if (raw.switchCommands.length > SCENARIO_CAPACITY_LIMITS.maxSwitches) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `switchCommands exceeds cap ${SCENARIO_CAPACITY_LIMITS.maxSwitches}`,
          path: 'scenario.switchCommands',
        });
      }
      for (let i = 0; i < raw.switchCommands.length; i++) {
        const sw = raw.switchCommands[i];
        const sp = `scenario.switchCommands[${i}]`;
        if (!isPlainObject(sw)) {
          issues.push({ severity: 'error', code: 'INVALID_TYPE', message: `${sp} must be an object`, path: sp });
          continue;
        }
        if (typeof sw.timeMs !== 'number' || !Number.isFinite(sw.timeMs) || sw.timeMs < 0) {
          issues.push({
            severity: 'error',
            code: 'OUT_OF_RANGE',
            message: `${sp}.timeMs must be a finite number >= 0`,
            path: `${sp}.timeMs`,
          });
        }
        if (typeof sw.toCharacterId !== 'string' || sw.toCharacterId.trim().length === 0) {
          issues.push({
            severity: 'error',
            code: 'MISSING_FIELD',
            message: `${sp}.toCharacterId must be a non-empty string`,
            path: `${sp}.toCharacterId`,
          });
        } else if (rosterIds.size > 0 && !rosterIds.has(sw.toCharacterId)) {
          issues.push({
            severity: 'error',
            code: 'SWITCH_CHAR_NOT_IN_ROSTER',
            message: `Switch target '${sw.toCharacterId}' is not in roster`,
            path: `${sp}.toCharacterId`,
          });
        }
      }
    }
  }

  // Optional enemyScript
  if (raw.enemyScript !== undefined) {
    if (!Array.isArray(raw.enemyScript)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TYPE',
        message: 'scenario.enemyScript must be an array',
        path: 'scenario.enemyScript',
      });
    } else {
      if (raw.enemyScript.length > SCENARIO_CAPACITY_LIMITS.maxEnemyScript) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `enemyScript exceeds cap ${SCENARIO_CAPACITY_LIMITS.maxEnemyScript}`,
          path: 'scenario.enemyScript',
        });
      }
      for (let i = 0; i < raw.enemyScript.length; i++) {
        const es = raw.enemyScript[i];
        const ep = `scenario.enemyScript[${i}]`;
        if (!isPlainObject(es)) {
          issues.push({ severity: 'error', code: 'INVALID_TYPE', message: `${ep} must be an object`, path: ep });
          continue;
        }
        if (typeof es.id !== 'string' || es.id.length === 0) {
          issues.push({ severity: 'error', code: 'MISSING_FIELD', message: `${ep}.id must be a non-empty string`, path: `${ep}.id` });
        }
        if (typeof es.skillTagId !== 'number' || !Number.isFinite(es.skillTagId)) {
          issues.push({ severity: 'error', code: 'NON_FINITE_NUMBER', message: `${ep}.skillTagId must be finite`, path: `${ep}.skillTagId` });
        }
        if (typeof es.startWorldMs !== 'number' || !Number.isFinite(es.startWorldMs) || es.startWorldMs < 0) {
          issues.push({ severity: 'error', code: 'OUT_OF_RANGE', message: `${ep}.startWorldMs must be >= 0`, path: `${ep}.startWorldMs` });
        }
      }
    }
  }

  // Optional initialBuffs
  if (raw.initialBuffs !== undefined) {
    if (!Array.isArray(raw.initialBuffs)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TYPE',
        message: 'scenario.initialBuffs must be an array',
        path: 'scenario.initialBuffs',
      });
    } else {
      if (raw.initialBuffs.length > SCENARIO_CAPACITY_LIMITS.maxInitialBuffs) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `initialBuffs exceeds cap ${SCENARIO_CAPACITY_LIMITS.maxInitialBuffs}`,
          path: 'scenario.initialBuffs',
        });
      }
      for (let i = 0; i < raw.initialBuffs.length; i++) {
        const ib = raw.initialBuffs[i];
        const bp = `scenario.initialBuffs[${i}]`;
        if (!isPlainObject(ib)) {
          issues.push({ severity: 'error', code: 'INVALID_TYPE', message: `${bp} must be an object`, path: bp });
          continue;
        }
        if (typeof ib.targetId !== 'string' || ib.targetId.length === 0) {
          issues.push({ severity: 'error', code: 'MISSING_FIELD', message: `${bp}.targetId must be a non-empty string`, path: `${bp}.targetId` });
        }
        if (typeof ib.sourceId !== 'string' || ib.sourceId.length === 0) {
          issues.push({ severity: 'error', code: 'MISSING_FIELD', message: `${bp}.sourceId must be a non-empty string`, path: `${bp}.sourceId` });
        }
        if (typeof ib.buffId !== 'number' || !Number.isFinite(ib.buffId)) {
          issues.push({ severity: 'error', code: 'NON_FINITE_NUMBER', message: `${bp}.buffId must be a finite number`, path: `${bp}.buffId` });
        }
      }
    }
  }

  // Optional reactor
  if (raw.reactor !== undefined) {
    if (!isPlainObject(raw.reactor)) {
      issues.push({ severity: 'error', code: 'INVALID_TYPE', message: 'scenario.reactor must be an object', path: 'scenario.reactor' });
    } else {
      if (typeof raw.reactor.enabled !== 'boolean') {
        issues.push({ severity: 'error', code: 'INVALID_TYPE', message: 'scenario.reactor.enabled must be boolean', path: 'scenario.reactor.enabled' });
      }
      if (
        raw.reactor.maxTeamPower !== undefined &&
        (typeof raw.reactor.maxTeamPower !== 'number' ||
          !Number.isFinite(raw.reactor.maxTeamPower) ||
          raw.reactor.maxTeamPower < 0)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: 'scenario.reactor.maxTeamPower must be a finite number >= 0',
          path: 'scenario.reactor.maxTeamPower',
        });
      }
      if (!isPlainObject(raw.reactor.equippedByCharacter)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: 'scenario.reactor.equippedByCharacter must be an object',
          path: 'scenario.reactor.equippedByCharacter',
        });
      } else {
        for (const [cid, list] of Object.entries(raw.reactor.equippedByCharacter)) {
          if (!Array.isArray(list) || list.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
            issues.push({
              severity: 'error',
              code: 'INVALID_TYPE',
              message: `scenario.reactor.equippedByCharacter.${cid} must be an array of finite numbers`,
              path: `scenario.reactor.equippedByCharacter.${cid}`,
            });
          }
        }
      }
    }
  }

  // Optional environment (Phase A2)
  if (raw.environment !== undefined) {
    if (!isPlainObject(raw.environment)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TYPE',
        message: 'scenario.environment must be an object',
        path: 'scenario.environment',
      });
    } else {
      if (
        raw.environment.stagePresetId !== undefined &&
        typeof raw.environment.stagePresetId !== 'string'
      ) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: 'scenario.environment.stagePresetId must be a string',
          path: 'scenario.environment.stagePresetId',
        });
      }
      if (
        raw.environment.envTeamAtkPctBp !== undefined &&
        (typeof raw.environment.envTeamAtkPctBp !== 'number' ||
          !Number.isFinite(raw.environment.envTeamAtkPctBp))
      ) {
        issues.push({
          severity: 'error',
          code: 'NON_FINITE_NUMBER',
          message: 'scenario.environment.envTeamAtkPctBp must be a finite number',
          path: 'scenario.environment.envTeamAtkPctBp',
        });
      }
      if (
        raw.environment.initialFullUlt !== undefined &&
        typeof raw.environment.initialFullUlt !== 'boolean'
      ) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: 'scenario.environment.initialFullUlt must be boolean',
          path: 'scenario.environment.initialFullUlt',
        });
      }
      if (
        raw.environment.roomAffixId !== undefined &&
        typeof raw.environment.roomAffixId !== 'string'
      ) {
        issues.push({
          severity: 'error',
          code: 'INVALID_TYPE',
          message: 'scenario.environment.roomAffixId must be a string',
          path: 'scenario.environment.roomAffixId',
        });
      }
    }
  }

  // Required commands array + reference & cycle validation
  if (!Array.isArray(raw.commands)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FIELD',
      message: 'scenario.commands must be an array',
      path: 'scenario.commands',
    });
  } else {
    if (raw.commands.length > maxCommands) {
      issues.push({
        severity: 'error',
        code: 'OUT_OF_RANGE',
        message: `scenario.commands exceeds capacity limit (${maxCommands}), got ${raw.commands.length}`,
        path: 'scenario.commands',
      });
    }
    const cmdById = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < raw.commands.length; i++) {
      const cmd = raw.commands[i];
      const cp = `scenario.commands[${i}]`;
      if (!isPlainObject(cmd)) {
        issues.push({ severity: 'error', code: 'INVALID_TYPE', message: `${cp} must be an object`, path: cp });
        continue;
      }
      if (typeof cmd.id !== 'string' || cmd.id.trim().length === 0) {
        issues.push({ severity: 'error', code: 'MISSING_FIELD', message: `${cp}.id must be a non-empty string`, path: `${cp}.id` });
      } else {
        if (cmdById.has(cmd.id)) {
          issues.push({
            severity: 'error',
            code: 'DUPLICATE_COMMAND_ID',
            message: `Duplicate command id '${cmd.id}'`,
            path: `${cp}.id`,
          });
        }
        cmdById.set(cmd.id, cmd);
      }
      if (typeof cmd.characterId !== 'string' || cmd.characterId.trim().length === 0) {
        issues.push({
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `${cp}.characterId must be a non-empty string`,
          path: `${cp}.characterId`,
        });
      } else if (rosterIds.size > 0 && !rosterIds.has(cmd.characterId)) {
        issues.push({
          severity: 'error',
          code: 'COMMAND_CHAR_NOT_IN_ROSTER',
          message: `Command '${String(cmd.id)}' references character ${cmd.characterId} not in roster`,
          path: `${cp}.characterId`,
        });
      }
      if (cmd.kind !== undefined && (typeof cmd.kind !== 'string' || !VALID_COMMAND_KINDS.has(cmd.kind))) {
        issues.push({
          severity: 'error',
          code: 'INVALID_ENUM',
          message: `Invalid command kind '${String(cmd.kind)}'`,
          path: `${cp}.kind`,
        });
      }
      if (typeof cmd.skillId !== 'string' || (cmd.kind !== 'move' && cmd.skillId.trim().length === 0)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `${cp}.skillId must be a non-empty string`,
          path: `${cp}.skillId`,
        });
      }
      if (cmd.critHits !== undefined && (typeof cmd.critHits !== 'string' || !/^[01-]{1,4096}$/.test(cmd.critHits))) {
        issues.push({ severity: 'error', code: 'INVALID_CRIT_HITS', path: `${cp}.critHits`, message: 'Expected 1–4096 characters (1, 0, -)' });
      }
      if (cmd.trigger !== undefined && (typeof cmd.trigger !== 'string' || !VALID_TRIGGERS.has(cmd.trigger))) {
        issues.push({
          severity: 'error',
          code: 'INVALID_ENUM',
          message: `Invalid trigger '${String(cmd.trigger)}'`,
          path: `${cp}.trigger`,
        });
      }
      if (typeof cmd.contactPolicy !== 'string' || !VALID_CONTACT_POLICIES.has(cmd.contactPolicy)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_ENUM',
          message: `Invalid contactPolicy '${String(cmd.contactPolicy)}'`,
          path: `${cp}.contactPolicy`,
        });
      }
      for (const key of ['distanceCm', 'horizontalDistanceCm'] as const) {
        const d = cmd[key];
        if (d !== undefined && (typeof d !== 'number' || !Number.isFinite(d) || d < 0))
          issues.push({ severity: 'error', code: 'OUT_OF_RANGE', message: 'Expected non-negative cm', path: `${cp}.${key}` });
      }
      if (cmd.preDefuse !== undefined && typeof cmd.preDefuse !== 'boolean')
        issues.push({ severity: 'error', code: 'OUT_OF_RANGE', message: 'Expected boolean', path: `${cp}.preDefuse` });
      const sector = cmd.moveSector;
      if (sector !== undefined && (!sector || typeof sector !== 'object' || !('mode' in sector) ||
          (sector.mode !== 'Camera' && sector.mode !== 'Character') || !('index' in sector) ||
          typeof sector.index !== 'number' || ![0, 1, 2, 3].includes(sector.index)))
        issues.push({ severity: 'error', code: 'OUT_OF_RANGE', message: 'Expected four-way sector', path: `${cp}.moveSector` });
      if (
        cmd.contactFrame !== undefined &&
        (typeof cmd.contactFrame !== 'number' || !Number.isFinite(cmd.contactFrame) || cmd.contactFrame < 0)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `${cp}.contactFrame must be finite >= 0`,
          path: `${cp}.contactFrame`,
        });
      }
      if (
        cmd.targetPolicy !== undefined &&
        (typeof cmd.targetPolicy !== 'string' || !VALID_TARGET_POLICIES.has(cmd.targetPolicy))
      ) {
        issues.push({
          severity: 'error',
          code: 'INVALID_ENUM',
          message: `Invalid targetPolicy '${String(cmd.targetPolicy)}'`,
          path: `${cp}.targetPolicy`,
        });
      }
      if (
        cmd.cleaveCount !== undefined &&
        (typeof cmd.cleaveCount !== 'number' || !Number.isFinite(cmd.cleaveCount) || cmd.cleaveCount < 1)
      ) {
        issues.push({
          severity: 'error',
          code: 'OUT_OF_RANGE',
          message: `cleaveCount must be finite >= 1, got ${String(cmd.cleaveCount)}`,
          path: `${cp}.cleaveCount`,
        });
      }
      if (!isPlainObject(cmd.anchor)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `${cp}.anchor must be an object`,
          path: `${cp}.anchor`,
        });
      } else if (cmd.anchor.type === 'world') {
        if (typeof cmd.anchor.timeMs !== 'number' || !Number.isFinite(cmd.anchor.timeMs) || cmd.anchor.timeMs < 0) {
          issues.push({
            severity: 'error',
            code: 'OUT_OF_RANGE',
            message: `Command '${String(cmd.id)}' world timeMs must be >= 0`,
            path: `${cp}.anchor.timeMs`,
          });
        }
      } else if (cmd.anchor.type === 'relative') {
        if (typeof cmd.anchor.afterCmdId !== 'string' || cmd.anchor.afterCmdId.trim().length === 0) {
          issues.push({
            severity: 'error',
            code: 'MISSING_FIELD',
            message: `Command '${String(cmd.id)}' relative afterCmdId must be a non-empty string`,
            path: `${cp}.anchor.afterCmdId`,
          });
        }
        if (
          typeof cmd.anchor.localFrame !== 'number' ||
          !Number.isFinite(cmd.anchor.localFrame) ||
          cmd.anchor.localFrame < 0
        ) {
          issues.push({
            severity: 'error',
            code: 'OUT_OF_RANGE',
            message: `Command '${String(cmd.id)}' relative localFrame must be >= 0`,
            path: `${cp}.anchor.localFrame`,
          });
        }
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_ENUM',
          message: `Invalid anchor type '${String(cmd.anchor.type)}'`,
          path: `${cp}.anchor.type`,
        });
      }
    }

    // Relative anchor ref & cycle check (3-color DFS)
    for (const [id, cmd] of cmdById.entries()) {
      const anc = cmd.anchor;
      if (isPlainObject(anc) && anc.type === 'relative' && typeof anc.afterCmdId === 'string' && anc.afterCmdId.length > 0) {
        if (!cmdById.has(anc.afterCmdId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_ANCHOR_REF',
            message: `Command '${id}' anchors after unknown command '${anc.afterCmdId}'`,
            path: `scenario.commands.${id}.anchor.afterCmdId`,
          });
        }
      }
    }

    const color = new Map<string, 0 | 1 | 2>();
    const reportedCycleNodes = new Set<string>();
    const dfs = (id: string, trail: string[]): void => {
      const state = color.get(id) ?? 0;
      if (state === 2) return;
      if (state === 1) {
        const start = trail.indexOf(id);
        const cycle = [...trail.slice(start), id];
        if (!reportedCycleNodes.has(id)) {
          for (const node of cycle) reportedCycleNodes.add(node);
          issues.push({
            severity: 'error',
            code: 'CYCLIC_COMMAND_ANCHOR',
            message: `Cyclic relative command anchor detected: ${cycle.join(' -> ')}`,
            path: `scenario.commands.${id}.anchor`,
          });
        }
        return;
      }
      color.set(id, 1);
      const cur = cmdById.get(id);
      const anc = cur?.anchor;
      if (isPlainObject(anc) && anc.type === 'relative' && typeof anc.afterCmdId === 'string' && cmdById.has(anc.afterCmdId)) {
        dfs(anc.afterCmdId, [...trail, id]);
      }
      color.set(id, 2);
    };
    for (const id of cmdById.keys()) {
      if ((color.get(id) ?? 0) === 0) dfs(id, []);
    }
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

export function validateManifest(manifest: CombatManifest): ValidationReport {
  const issues: ValidationIssue[] = [];

  if (manifest.rulesVersion !== EXPECTED_RULES_VERSION)
    issues.push({ severity: 'error', code: 'RULES_VERSION_MISMATCH', path: 'manifest.rulesVersion', message: 'Unsupported simulation rules version' });
  if (manifest.schemaVersion !== EXPECTED_SCHEMA_VERSION) {
    issues.push({
      severity: 'error',
      code: 'SCHEMA_VERSION_MISMATCH',
      message: `Expected schemaVersion ${EXPECTED_SCHEMA_VERSION}, got ${manifest.schemaVersion}`,
      path: 'manifest.schemaVersion',
    });
  }
  if (!/^[a-f0-9]{64}$/.test(manifest.packHash)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_PACK_HASH',
      message: `packHash must be 64 lowercase hex characters`,
      path: 'manifest.packHash',
    });
  }
  if (manifest.audit.unknownOpcodes.length > 0) {
    issues.push({
      severity: 'error',
      code: 'UNKNOWN_AFFIX_OPCODES',
      message: `Unknown affix opcodes present: ${manifest.audit.unknownOpcodes.join(', ')}`,
      path: 'manifest.audit.unknownOpcodes',
    });
  }
  if (manifest.audit.missingDamageRefs.length) {
    issues.push({severity: 'error', code: 'MISSING_DAMAGE_REFS', path: 'manifest.audit.missingDamageRefs',
      message: 'Missing attacks: ' + manifest.audit.missingDamageRefs.join(', ')});
  }
  if (manifest.audit.missingAtomRefs.length > 0) {
    issues.push({
      severity: 'error',
      code: 'MISSING_ATOM_REFS',
      message: `Missing atom refs: ${manifest.audit.missingAtomRefs.slice(0, 5).join(', ')}`,
      path: 'manifest.audit.missingAtomRefs',
    });
  }
  if (manifest.audit.totalShardBytes >= 5_000_000) {
    issues.push({
      severity: 'error',
      code: 'SHARD_BUDGET_EXCEEDED',
      message: `Total shard size ${manifest.audit.totalShardBytes} exceeds 5 MB hard cap`,
      path: 'manifest.audit.totalShardBytes',
    });
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

export function validateScenario(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
): ValidationReport {
  const struct = validateScenarioStructure(scenario, { maxCommands: 10_000 });
  const issues: ValidationIssue[] = [...struct.issues];
  if (!isPlainObject(scenario)) {
    return { ok: false, issues };
  }

  // 1. Version & packHash consistency
  if (typeof scenario.schemaVersion === 'string' && scenario.schemaVersion !== EXPECTED_SCHEMA_VERSION) {
    issues.push({
      severity: 'error',
      code: 'SCHEMA_VERSION_MISMATCH',
      message: `Scenario schemaVersion ${scenario.schemaVersion} != ${EXPECTED_SCHEMA_VERSION}`,
      path: 'scenario.schemaVersion',
    });
  }
  if (typeof scenario.packHash === 'string' && scenario.packHash !== pack.manifest.packHash) {
    issues.push({
      severity: 'error',
      code: 'PACK_HASH_MISMATCH',
      message: `Scenario packHash ${scenario.packHash} does not match loaded pack ${pack.manifest.packHash}`,
      path: 'scenario.packHash',
    });
  }

  // 2. Roster shard & fidelity checks
  if (Array.isArray(scenario.roster)) {
    for (let i = 0; i < scenario.roster.length; i++) {
      const member = scenario.roster[i];
      if (!isPlainObject(member) || typeof member.characterId !== 'string' || !member.characterId) continue;
      const shard = pack.chars[member.characterId];
      if (!shard) {
        issues.push({
          severity: 'error',
          code: 'MISSING_CHAR_SHARD',
          message: `Character shard ${member.characterId} is not present in loaded pack`,
          path: `scenario.roster[${i}].characterId`,
        });
      } else {
        if (!pack.core.characterLevelGrowth.some(r => r.level === member.level && r.breakLevel === (member.breakLevel ?? 6)))
          issues.push({ severity: 'error', code: 'INVALID_GROWTH', path: `scenario.roster[${i}].level`, message: 'Invalid character level / breakthrough' });
        const motive = member.motive;
        if (isPlainObject(motive)) {
          if (!pack.core.motiveLevelGrowth.some(r => r.level === motive.level && r.breakLevel === motive.breakLevel)) {
            issues.push({ severity: 'error', code: 'INVALID_GROWTH', path: `scenario.roster[${i}].motive.level`, message: 'Invalid motive level / breakthrough' });
          }
          const mDef = pack.core.motives[String(motive.motiveId)];
          if (!mDef) {
            issues.push({
              severity: 'error',
              code: 'UNKNOWN_MOTIVE',
              path: `scenario.roster[${i}].motive.motiveId`,
              message: `Unknown motive ID ${String(motive.motiveId)}`,
            });
          } else {
            const maxBreak = mDef.maxBreakLevel ?? 7;
            const maxRefine = mDef.maxRefineLevel ?? 5;
            if (Number(motive.breakLevel) > maxBreak) {
              issues.push({
                severity: 'error',
                code: 'MOTIVE_BREAK_EXCEEDS_MAX',
                path: `scenario.roster[${i}].motive.breakLevel`,
                message: `Motive #${mDef.id} caps breakthrough at ${maxBreak} (got ${String(motive.breakLevel)})`,
              });
            }
            if (
              !Number.isInteger(Number(motive.refineLevel)) ||
              Number(motive.refineLevel) < 1 ||
              Number(motive.refineLevel) > maxRefine
            ) {
              issues.push({
                severity: 'error',
                code: 'MOTIVE_REFINE_EXCEEDS_MAX',
                path: `scenario.roster[${i}].motive.refineLevel`,
                message: `Motive #${mDef.id} allows refine 1..${maxRefine} (got ${String(motive.refineLevel)})`,
              });
            }
          }
        }
        if (struct.ok && member.equipment) {
          const bonuses = resolveEquipmentLoadout(member.equipment, pack.core.equipment).skillLevelBonuses;
          for (const [key, bonus] of Object.entries(bonuses)) {
            if (((member.skillLevels as Record<string, number>)[key] ?? 1) + bonus > 20)
              issues.push({ severity: 'error', code: 'SKILL_LEVEL_OVERFLOW', path: `scenario.roster[${i}].skillLevels.${key}`,
                message: 'Skill level including equipment exceeds 20' });
          }
        }
        if (struct.ok && Array.isArray(member.talentNodes) && member.talentNodes.length > 0) {
          const attrNodes = shard.talentAttrNodes ?? [];
          const nodeById = new Map(attrNodes.map((n) => [n.nodeId, n]));
          const selectedIds = member.talentNodes.map((x) => Number(x));
          const selectedSet = new Set<number>(selectedIds);
          const memberLevel = Number(member.level);
          const passiveUnlocked = member.passiveUnlocked !== false;
          for (const nid of selectedIds) {
            const node = nodeById.get(nid);
            if (!node) {
              issues.push({
                severity: 'error',
                code: 'UNKNOWN_TALENT_NODE',
                path: `scenario.roster[${i}].talentNodes`,
                message: `Unknown attribute talent node #${nid} on character ${member.characterId}`,
              });
              continue;
            }
            const lockReasons = getTalentNodeLockReasons(node, attrNodes, memberLevel, selectedSet, {
              passiveUnlocked,
            });
            for (const r of lockReasons) {
              if (r.kind === 'level') {
                issues.push({
                  severity: 'error',
                  code: 'TALENT_NODE_LOCKED_LEVEL',
                  path: `scenario.roster[${i}].talentNodes`,
                  message: `Talent node #${nid} requires Lv.${r.requiredLevel} (current Lv.${r.currentLevel})`,
                });
              } else if (r.kind === 'parent_attr') {
                issues.push({
                  severity: 'error',
                  code: 'TALENT_NODE_MISSING_PARENT',
                  path: `scenario.roster[${i}].talentNodes`,
                  message: `Talent node #${nid} requires prerequisite talent node #${r.parentNodeId}`,
                });
              } else if (r.kind === 'parent_passive') {
                issues.push({
                  severity: 'error',
                  code: 'TALENT_NODE_MISSING_PASSIVE',
                  path: `scenario.roster[${i}].talentNodes`,
                  message: `Talent node #${nid} requires passive node #${r.parentNodeId} to be unlocked`,
                });
              }
            }
          }
        }
        const fid = pack.manifest.fidelityRegistry[member.characterId];
        if (fid && !fid.whitelisted) {
          if (!scenario.allowExperimentalCharacters) {
            issues.push({
              severity: 'error',
              code: 'CHARACTER_NOT_WHITELISTED',
              message: `Character ${member.characterId} (${fid.fidelity}) requires allowExperimentalCharacters=true`,
              path: `scenario.roster[${i}].characterId`,
            });
          } else {
            issues.push({
              severity: 'warning',
              code:
                fid.fidelity === FIDELITY_TIER.UnsupportedBpVm
                  ? 'UNSUPPORTED_BP_VM'
                  : 'CUSTOMIZER_NOT_IMPLEMENTED',
              message: `Character ${member.characterId} omits: ${fid.omittedNotes.join(', ')}`,
              path: `scenario.roster[${i}].characterId`,
            });
          }
        }
      }
    }
  }

  // 3. Enemy shard & scenario key check
  if (isPlainObject(scenario.enemy) && typeof scenario.enemy.enemyId === 'string' && scenario.enemy.enemyId) {
    const enemyShard = pack.enemies[scenario.enemy.enemyId];
    if (!enemyShard) {
      issues.push({
        severity: 'error',
        code: 'MISSING_ENEMY_SHARD',
        message: `Enemy shard ${scenario.enemy.enemyId} is not present in loaded pack`,
        path: 'scenario.enemy.enemyId',
      });
    } else if (
      typeof scenario.enemy.scenarioKey === 'string' &&
      !enemyShard.scenarios.some((s) => s.key === scenario.enemy.scenarioKey)
    ) {
      issues.push({
        severity: 'error',
        code: 'MISSING_ENEMY_SCENARIO',
        message: `Enemy ${scenario.enemy.enemyId} has no scenario '${scenario.enemy.scenarioKey}'`,
        path: 'scenario.enemy.scenarioKey',
      });
    }
  }

  // 4. Liquid Silver Reactor plugin validation (M3c + Phase A1 uniqueness, power budget & prerequisites)
  if (isPlainObject(scenario.reactor) && scenario.reactor.enabled && isPlainObject(scenario.reactor.equippedByCharacter)) {
    const reactorPack = pack.core.reactor;
    const maxPerChar = reactorPack?.maxPerCharacter ?? 3;
    const slotCosts = reactorPack?.slotCosts ?? DEFAULT_REACTOR_SLOT_COSTS;
    const maxTeamPower =
      scenario.reactor.maxTeamPower !== undefined
        ? scenario.reactor.maxTeamPower
        : (reactorPack?.maxTeamPower ?? DEFAULT_REACTOR_MAX_TEAM_POWER);
    const rosterIds = Array.isArray(scenario.roster)
      ? scenario.roster.map((m) => String(m.characterId))
      : [];
    const rosterIdSet = new Set(rosterIds);
    const seenTeamCatalysts = new Map<number, string>();
    const prereqMap = reactorPack?.prerequisites ?? {};

    for (const [cid, catIds] of Object.entries(scenario.reactor.equippedByCharacter)) {
      if (!Array.isArray(catIds)) continue;
      if (rosterIdSet.size > 0 && !rosterIdSet.has(cid)) continue;
      if (catIds.length > maxPerChar) {
        issues.push({
          severity: 'warning',
          code: 'REACTOR_SLOT_CAP_EXCEEDED',
          message: `Character ${cid} equips ${catIds.length} catalysts (game limit is ${maxPerChar})`,
          path: `scenario.reactor.equippedByCharacter.${cid}`,
        });
      }
      const charCatSet = new Set<number>();
      for (const catId of catIds) {
        if (reactorPack && !reactorPack.catalysts[String(catId)]) {
          issues.push({
            severity: 'warning',
            code: 'UNKNOWN_REACTOR_CATALYST',
            message: `Unknown reactor catalyst ID ${catId} on character ${cid}`,
            path: `scenario.reactor.equippedByCharacter.${cid}`,
          });
        }
        const prevOwner = seenTeamCatalysts.get(catId);
        if (prevOwner !== undefined) {
          issues.push({
            severity: 'warning',
            code: 'REACTOR_DUPLICATE_CATALYST',
            message: `Catalyst #${catId} is duplicated across team (${prevOwner} & ${cid}); each catalyst is unique per team`,
            path: `scenario.reactor.equippedByCharacter.${cid}`,
          });
        } else {
          seenTeamCatalysts.set(catId, cid);
        }
        charCatSet.add(catId);
      }
      for (const catId of charCatSet) {
        const reqCoreId = prereqMap[String(catId)];
        if (reqCoreId !== undefined && !charCatSet.has(reqCoreId)) {
          issues.push({
            severity: 'warning',
            code: 'REACTOR_MISSING_PREREQUISITE',
            message: `Enhancer catalyst #${catId} on character ${cid} requires core catalyst #${reqCoreId} on the same character`,
            path: `scenario.reactor.equippedByCharacter.${cid}`,
          });
        }
      }
    }

    if (maxTeamPower > 0) {
      const { totalPower } = computeTeamReactorPower(
        scenario.reactor.equippedByCharacter,
        rosterIds,
        slotCosts,
      );
      if (totalPower > maxTeamPower) {
        issues.push({
          severity: 'warning',
          code: 'REACTOR_POWER_EXCEEDED',
          message: `Team reactor catalyst power ${totalPower} exceeds cap ${maxTeamPower}`,
          path: 'scenario.reactor.equippedByCharacter',
        });
      }
    }
  }

  // 4b. Practical stage environment validation (Phase A2)
  if (isPlainObject(scenario.environment) && scenario.environment.roomAffixId) {
    const rid = String(scenario.environment.roomAffixId);
    if (!pack.affixIr.affixes[rid]) {
      issues.push({
        severity: 'warning',
        code: 'UNKNOWN_ROOM_AFFIX',
        message: `Unknown stage room affix ID ${rid}`,
        path: 'scenario.environment.roomAffixId',
      });
    }
  }

  // 5. Command skill reference checks against loaded character shards
  if (Array.isArray(scenario.commands)) {
    const rawCommands: readonly unknown[] = scenario.commands;
    for (let i = 0; i < rawCommands.length; i++) {
      const cmd: unknown = rawCommands[i];
      if (!isPlainObject(cmd) || typeof cmd.characterId !== 'string' || typeof cmd.skillId !== 'string') continue;
      const cid = cmd.characterId;
      const sid = cmd.skillId;
      const charShard = pack.chars[cid];
      if (charShard && cmd.kind !== 'move') {
        if (cmd.holdDurationMs !== undefined && (!Number.isFinite(cmd.holdDurationMs) || Number(cmd.holdDurationMs) < 0))
          issues.push({ severity: 'error', code: 'INVALID_HOLD_DURATION', path: `scenario.commands[${i}].holdDurationMs`, message: 'Expected non-negative hold duration' });
        const action = charShard.actions.find(a => a.skillIds.includes(sid));
        if (cmd.contactPolicy === CONTACT_POLICY.ExplicitFrame) {
          const f = Number(cmd.contactFrame);
          const state = action?.states.find(s => s.state === action.entryState) ?? action?.states[0];
          if (!Number.isInteger(f) || !state?.attacks?.some(t => f >= (t.startFrame ?? 0) && f < (t.endFrame ?? state.horizon)))
            issues.push({ severity: 'error', code: 'INVALID_CONTACT_FRAME', path: `scenario.commands[${i}].contactFrame`,
              message: 'Explicit contact requires an integer frame inside an entry-state attack window' });
        }
        const hasSkill =
          charShard.actions.some((a) => a.skillIds.includes(sid)) ||
          charShard.commands.some((c) => c.skillId === sid);
        if (!hasSkill) {
          issues.push({
            severity: 'error',
            code: 'MISSING_SKILL_REF',
            message: `Skill '${sid}' not found in character shard ${cid}`,
            path: `scenario.commands[${i}].skillId`,
          });
        }
      }
    }
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
