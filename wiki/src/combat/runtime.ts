/**
 * Engine-faithful Phased + Sub-Stepping skill runtime & simulation runner (P1).
 *
 * Implements verified engine semantics:
 * - DualClockBus (Clock 1: SPCombatTimeManager vs Clock 2: Actor DeltaTime)
 * - Phased sub-stepping (N = clamp(ceil(dt / 0.033333), 1, 4))
 * - Up to 21 chained state transitions per substep
 * - State transition resets localTime and immediately adds substep_dt (sub_8BDAC70)
 * - Ordinary tasks start at localTime >= start - 0.0001 (not ending same tick) and
 *   execute 1 final tick before OnEnd when endTime > 1e-8 && localTime >= endTime
 * - Active cast cancellation increments epoch, preventing any residual body hits
 * - Dual-anchor command resolution (world time + action-relative local frame surviving HitStop)
 * - Hit ledger deduplication + HitStop curve injection into Clock 2
 * - Pure JS deterministic 64-bit FNV-1a trace fingerprint & first-divergence diff
 */

import {
  AffixVm,
  elementIdToBloodType,
  normalizeSkillTypeAlias,
  type ActiveHitSnapshotOverride,
  type AffixRuntimeHost,
} from './affix-vm.ts';
import {
  AttributeGraph,
  buildCharacterAttributeGraph,
  buildCharacterAttributeGraphWithBreakdown,
  collectActiveConstellationPermanentAttrs,
  deriveEnemyGrowthStats,
  normalizeAttributeModifier,
  resolveEquipmentLoadout,
  type ConstellationPermanentAttrEntry,
  type PanelAttributeBreakdown,
} from './attributes.ts';
import {
  SPBuffSystem,
  createBuffDefCatalog,
  type BuffCoverageEntry,
  type BuffDefCatalog,
  type BuffInstance,
  type BuffLifecycleCallbacks,
} from './buffs.ts';
import {
  DualClockBus,
  SKILL_RUNTIME_DEFAULTS,
  TIME_DILATION_TYPE,
  computeSkillSubSteps,
  createFastFrameStepBuffer,
  evalTimeDilationCurve,
} from './clocks.ts';
import {
  BLACK_IRON_TICK_ROUTE_POLICY,
  CONTACT_POLICY,
  REACTOR_MODE,
  RESONANCE_SCALE_ROUNDING,
  RESOURCE_POLICY,
  RESOURCE_SEQUENCE_SCOPE,
  RNG_MODE,
  validateScenario,
  type AttackDataAnomaly,
  type AttackDef,
  type BlackIronTickRoutePolicy,
  type CharacterActionDef,
  type CharacterActionState,
  type CharacterCombatShard,
  type CharacterCommandDef,
  type CombatScenario,
  type CommandAnchor,
  type LoadedCombatPack,
  type PoiseWindowItem,
  type ReactorMode,
  type ResonanceScaleRounding,
  type ResourcePolicy,
  type ResourceSequenceScope,
  type ScenarioCommand,
  type ValidationIssue,
} from './contracts.ts';
import {
  createDefaultCustomizerRegistry,
  type CustomizerHookContext,
  type CustomizerRegistry,
  type ICharacterCustomizer,
} from './customizers.ts';
import {
  CRIT_POLICY,
  DAMAGE_ROUTE,
  absorbWithShields,
  computeShieldAmount,
  createMutableDamageBreakdown,
  normalizeDamageRoute,
  settleDamage,
  settleDamageInto,
  trunc4,
  type CritPolicy,
  type DamageBreakdown,
  type ShieldInstance,
  type TargetSurvivalState,
} from './damage.ts';
import {
  RESONANCE_OVERFLOW_POLICY,
  ResonanceLedgerManager,
  computeResonanceGainFast,
  isResonanceElement,
  type ResonanceContributionSnapshot,
  type ResonanceLedgerSummary,
  type ScheduledResonanceStrike,
} from './resonance.ts';
import {
  DEFAULT_STUN_EXTENSION_MS,
  EnemyFixedScriptRunner,
  EnemyPoiseWeakTracker,
  MonsterCounterattackTracker,
  computeActualCounterattackAdd,
  type CounterattackSnapshot,
  type EnemyPoiseSnapshot,
  type EnemyRunnerCallbacks,
} from './enemy.ts';
import {
  DEFAULT_PERSONAL_CHAIN_COST,
  DEFAULT_SHARED_CHAIN_COST,
  DEFAULT_SHARED_REACTOR_INITIAL,
  GATE_REJECTION,
  REACTOR_MAX_ENERGY,
  SkillCooldownManager,
  TEAM_SWITCH_COOLDOWN_MS,
  checkInclusiveResourceGate,
  createProtectWindowState,
  deductReactorElementsProportionally,
  evaluateMoveCancelGate,
  evaluateBranch,
  evaluateSkillAdmissionGate,
  getReactorTier,
  isFrameInRanges,
  recordCastProtectWindow,
  type ProtectWindowState,
} from './gates.ts';
import { SplitMix64 } from './math.ts';
import {
  SummonPoolManager,
  resolveHitTargets,
  type ActiveSummonEntity,
  type CoreSummonDef,
  type SummonStatsSummary,
  type TargetPolicy,
} from './summons.ts';

export const SIM_EVENT_KIND = {
  InputReleased: 'INPUT_RELEASED',
  CommandAccepted: 'COMMAND_ACCEPTED',
  CommandRejected: 'COMMAND_REJECTED',
  CommandSkippedParentFailed: 'COMMAND_SKIPPED_PARENT_FAILED',
  MoveCancelAccepted: 'MOVE_CANCEL_ACCEPTED',
  CastStart: 'CAST_START',
  StateEnter: 'STATE_ENTER',
  StateTransition: 'STATE_TRANSITION',
  CastExit: 'CAST_EXIT',
  TaskStart: 'TASK_START',
  TaskEnd: 'TASK_END',
  HitContact: 'HIT_CONTACT',
  DamageSettled: 'DAMAGE_SETTLED',
  HitStopApplied: 'HITSTOP_APPLIED',
  CustomizerAttack: 'CUSTOMIZER_ATTACK',
  CustomizerEffect: 'CUSTOMIZER_EFFECT',
  CooldownStart: 'COOLDOWN_START',
  ResourceConsumed: 'RESOURCE_CONSUMED',
  BuffAcquired: 'BUFF_ACQUIRED',
  BuffExpired: 'BUFF_EXPIRED',
  BuffRemoved: 'BUFF_REMOVED',
  BuffPausedBg: 'BUFF_PAUSED_BG',
  BuffResumedFg: 'BUFF_RESUMED_FG',
  BuffDotTick: 'BUFF_DOT_TICK',
  AffixTriggered: 'AFFIX_TRIGGERED',
  BonusAttackApplied: 'BONUS_ATTACK_APPLIED',
  CharacterSwitch: 'CHARACTER_SWITCH',
  SwitchRejected: 'SWITCH_REJECTED',
  CoaxialTriggered: 'COAXIAL_TRIGGERED',
  TeamShieldApplied: 'TEAM_SHIELD_APPLIED',
  ShieldExpired: 'SHIELD_EXPIRED',
  UltimateTimeStopStart: 'ULTIMATE_TIME_STOP_START',
  UltimateTimeStopEnd: 'ULTIMATE_TIME_STOP_END',
  EnemyCastStart: 'ENEMY_CAST_START',
  EnemyWarningStart: 'ENEMY_WARNING_START',
  EnemyWarningEnd: 'ENEMY_WARNING_END',
  EnemyHitContact: 'ENEMY_HIT_CONTACT',
  EnemyCastEnd: 'ENEMY_CAST_END',
  EnemyWeakEnter: 'ENEMY_WEAK_ENTER',
  EnemyWeakExtend: 'ENEMY_WEAK_EXTEND',
  EnemyWeakExit: 'ENEMY_WEAK_EXIT',
  EnemyStaggerNode: 'ENEMY_STAGGER_NODE',
  EnemyPoiseWindow: 'ENEMY_POISE_WINDOW',
  TargetDied: 'TARGET_DIED',
  SummonSpawn: 'SUMMON_SPAWN',
  SummonTick: 'SUMMON_TICK',
  SummonDespawn: 'SUMMON_DESPAWN',
  AbnormalFinalState: 'ABNORMAL_FINAL_STATE',
  ResonanceStrike: 'RESONANCE_STRIKE',
  AbnormalControlApplied: 'ABNORMAL_CONTROL_APPLIED',
  PlayerDefenseReaction: 'PLAYER_DEFENSE_REACTION',
  PlayerDamageTaken: 'PLAYER_DAMAGE_TAKEN',
  GuardTriggered: 'GUARD_TRIGGERED',
} as const;

export type SimEventKind = (typeof SIM_EVENT_KIND)[keyof typeof SIM_EVENT_KIND];

export interface SimEvent {
  readonly seq: number;
  readonly frame: number;
  readonly subStep: number;
  readonly worldMs: number;
  readonly combatMs: number;
  readonly actorLocalFrame: number | null;
  readonly buffChange?: { instanceId: number; buffId: number; stacks: number; sourceId?: string; durationSec?: number };
  readonly hitStopMs?: number;
  readonly kind: SimEventKind;
  readonly actorId: string;
  readonly castId?: number;
  readonly epoch?: number;
  readonly commandId?: string;
  readonly skillId?: string;
  readonly state?: string;
  readonly attackId?: number;
  readonly reasonCode?: string;
  readonly detail?: string;
}

export interface CancelWindow {
  readonly cmdIndex: number;
  readonly rangeStart: number;
  readonly epoch: number;
  readonly startMs: number;
  endMs: number;
}

export interface CommandOutcome {
  readonly commandId: string;
  readonly status: 'accepted' | 'rejected' | 'skipped_parent_failed' | 'unreached';
  readonly frame: number | null;
  readonly worldMs: number | null;
  readonly actorLocalFrame: number | null;
  readonly castId: number | null;
  readonly reasonCode: string | null;
  readonly detail: string;
}

export interface HitMomentBuffSnapshot {
  readonly buffId: number;
  readonly stacks: number;
  readonly remainingSec: number;
  readonly targetScope: 'attacker' | 'target';
}

export interface HitMomentPanelSnapshot {
  readonly atk: number;
  readonly maxHp: number;
  readonly def: number;
  readonly critChanceBp: number;
  readonly critDamageBp: number;
  readonly dmgAddRatio: number;
  readonly deepenAddRatio: number;
  readonly finalDmgAddRatio: number;
  readonly ignoreDefRatio: number;
  readonly elemPenRatio: number;
  readonly targetDef: number;
  readonly targetElemRes: number;
  readonly targetStunned: boolean;
}

export interface HitMomentSnapshot {
  readonly panel: HitMomentPanelSnapshot;
  readonly attackerBuffs: readonly HitMomentBuffSnapshot[];
  readonly targetBuffs: readonly HitMomentBuffSnapshot[];
  readonly targetHpBefore: number;
  readonly targetHpAfter: number;
  readonly targetMaxHp: number;
  readonly targetShieldBefore: number;
  readonly targetShieldAfter: number;
  readonly targetPoiseBefore: number;
  targetPoiseAfter: number;
  readonly targetMaxPoise: number;
}

export interface DamageLedgerEntry {
  readonly eventSeq: number;
  readonly frame: number;
  readonly worldMs: number;
  readonly actorLocalFrame: number;
  readonly actorId: string;
  readonly targetId: string;
  readonly commandId: string;
  readonly castId?: number;
  readonly hitIndex?: number;
  readonly skillId: string;
  readonly attackId: number;
  readonly skillLevel: number;
  readonly sourceAttr?: string;
  readonly source:
    | 'direct'
    | 'customizer'
    | 'bonus_30035'
    | 'buff_dot'
    | 'summon'
    | 'resonance_instant'
    | 'resonance_dot';
  readonly parentCommandId?: string;
  readonly parentCastId?: number;
  readonly parentSkillId?: string;
  readonly parentSource?: string;
  readonly parentEventSeq?: number;
  readonly summonId?: string;
  readonly breakdown: DamageBreakdown;
  /** Trace-only exact moment snapshot (panel, active buffs, target HP/shield/poise; undefined when collectTrace === false). */
  readonly hitSnapshot?: HitMomentSnapshot;
  /** Trace-only exact stun added by this hit (undefined when 0 or collectTrace === false). */
  readonly stunApplied?: number;
  /** Trace-only exact resonance gauge added by this hit (undefined when 0 or collectTrace === false). */
  readonly resonanceGain?: number;
}

export interface ActorPanelSummary {
  readonly characterId: string;
  readonly level: number;
  readonly atkRaw: number;
  readonly atkDisplay: number;
  readonly maxHpRaw: number;
  readonly maxHpDisplay: number;
  readonly defRaw: number;
  readonly defDisplay: number;
  readonly critChanceBp: number;
  readonly critDamageBp: number;
  readonly allDmgBp?: number;
  readonly elemDmgBp?: number;
  readonly elemName?: string;
  readonly deepenBp?: number;
  readonly finalDmgBp?: number;
  readonly ignoreDefBp?: number;
  readonly nonBreakBp?: number;
  readonly breakCoeffBp?: number;
  readonly resCritRateBp?: number;
  readonly resCritAmpBp?: number;
  readonly resEffBp?: number;
  readonly resPenBp?: number;
  readonly ultDmgBp?: number;
  readonly pursueBreakDef?: number;
  readonly liquidAbsorbBp?: number;
  readonly healOutBp?: number;
  readonly talentNodesSelected?: number;
  readonly talentNodesTotal?: number;
  readonly constellationPermanentAttrs?: readonly ConstellationPermanentAttrEntry[];
  readonly effectiveSkillLevels?: Readonly<Record<string, number>>;
  readonly breakdowns?: Readonly<Record<string, PanelAttributeBreakdown>>;
}

export interface SimMetrics {
  readonly totalFrames: number;
  readonly finalWorldMs: number;
  readonly finalCombatMs: number;
  readonly totalEvents: number;
  readonly acceptedCommands: number;
  readonly rejectedCommands: number;
  readonly totalHits: number;
  readonly critHits: number;
  readonly nonCritHits: number;
  readonly totalDamageRaw: number;
  readonly totalPopupDamage: number;
  readonly totalActualHpLoss: number;
  readonly totalShieldAbsorbed: number;
  readonly dps: number;
  readonly hitStopCount: number;
  readonly totalActorTimeLostToHitStopMs: number;
  /** M5c: accepted/rejected character switches & last active cast/hit timestamp (zero-alloc scalars). */
  readonly acceptedSwitches?: number;
  readonly coaxialSwitchCount?: number;
  readonly rejectedSwitches?: number;
  readonly lastActivityWorldMs?: number;
  /** B01/B05: heal ledger totals & skipped/unreached command counts. */
  readonly totalEffectiveHeal?: number;
  readonly totalOverheal?: number;
  readonly skippedCommands?: number;
  readonly unreachedCommands?: number;
}

export interface PlayerSurvivalSummary {
  readonly characterId: string;
  readonly maxHp: number;
  readonly currentHp: number;
  readonly personalShieldRemaining: number;
  readonly damageTakenRaw: number;
  readonly damageAbsorbedByShield: number;
  readonly actualHpLoss: number;
  readonly effectiveHealReceived?: number;
  readonly overhealReceived?: number;
  readonly perfectDodges: number;
  readonly defuses: number;
  readonly dodges: number;
  readonly blocks: number;
}

export interface EnemyStateSummary {
  readonly enemyId: string;
  readonly scenarioKey: string;
  readonly attackIntervalSec: number;
  readonly poise: EnemyPoiseSnapshot;
  readonly counterattack: CounterattackSnapshot;
  readonly enemyCastCount: number;
  readonly warningCount: number;
  readonly enemyHitCount: number;
  readonly vulnerableWindowCount: number;
  readonly clashParryCount: number;
  readonly activeTenacity: number;
}

export type EnemyStatSource = 'override' | 'growth' | 'dummy' | 'shard' | 'fallback_estimate';

export interface EnemyEffectiveStatsSummary {
  readonly statMode: 'dummy' | 'level_growth';
  readonly level: number;
  readonly growthTableId: number | null;
  readonly maxHp: number;
  readonly maxHpSource: EnemyStatSource;
  readonly atk: number;
  readonly atkSource: EnemyStatSource;
  readonly defense: number;
  readonly defenseSource: EnemyStatSource;
  readonly elementResistances: Readonly<
    Record<string, { readonly value: number; readonly source: EnemyStatSource; readonly shardDefault: number }>
  >;
  readonly resonanceRes: number;
  readonly resonanceResSource: EnemyStatSource;
  readonly resonanceResDefault: number;
  readonly normalDmgRed: number;
  readonly normalDmgRedSource: EnemyStatSource;
  readonly abnormalThreshold: number;
  readonly abnormalThresholdSource: EnemyStatSource;
  readonly maxStun: number;
  readonly maxStunSource: EnemyStatSource;
  readonly stunTimeMs: number;
  readonly stunTimeMsSource: EnemyStatSource;
  readonly breakDefLossInitial: number;
  readonly breakDefLossFinal: number;
  readonly stunAccumRateFinal: number;
  /** C02: Active fallback estimation reasons by field name when prototype lacks a base stat row. */
  readonly fallbackReasons?: Readonly<Record<string, string>>;
}

export interface ResourceLedgerEntry {
  readonly frame: number;
  readonly worldMs: number;
  readonly eventSeq?: number;
  readonly commandId?: string;
  readonly castId?: number;
  readonly parentCommandId?: string;
  readonly parentCastId?: number;
  readonly parentSource?: string;
  readonly hitEventSeq?: number;
  readonly hitIndex?: number;
  readonly sequenceKey: string;
  readonly source:
    | 'direct_hit'
    | 'customizer_hit'
    | 'summon_hit'
    | 'bonus_30035_hit'
    | 'skill_recover_node'
    | 'kill_drop'
    | 'parry_bleed'
    | 'affix_direct'
    | 'cast_deduct';
  readonly pool: 'reactor_personal' | 'reactor_shared' | 'permanent_liquid';
  readonly actorId: string;
  readonly recipientId: string;
  readonly targetId?: string;
  readonly skillId?: string;
  readonly attackId?: number;
  readonly seqHitIndex: number;
  readonly rawAmount: number;
  readonly decayAmount: number;
  readonly multiplier: number;
  readonly appliedAmount: number;
  readonly overflowAmount: number;
  readonly balanceAfter: number;
}

export type AttackSeriesLookupStatus =
  | 'exact'
  | 'single_constant'
  | 'legitimate_zero'
  | 'corrupt_negative'
  | 'non_finite'
  | 'missing_level_clamped'
  | 'out_of_bounds';

export interface AttackSeriesLookupResult {
  readonly value: number;
  readonly status: AttackSeriesLookupStatus;
  readonly indexUsed: number | null;
}

/**
 * B05: Strict per-level vector lookup distinguishing legitimate zero, single-value constants,
 * compile-time or runtime corrupt negative/non-finite sentinels, missing high levels, and out-of-bounds levels.
 */
export function resolveAttackLevelSeriesValue(
  series: readonly number[] | undefined,
  skillLv: number,
  field: 'scaleByLevel' | 'flatByLevel' | 'elementByLevel',
  anomalies?: readonly AttackDataAnomaly[],
): AttackSeriesLookupResult {
  if (anomalies && anomalies.length > 0) {
    for (let i = 0; i < anomalies.length; i++) {
      const a = anomalies[i]!;
      if (a.field === field) {
        return { value: 0, status: a.kind, indexUsed: null };
      }
    }
  }
  if (series && series.length > 0) {
    for (let i = 0; i < series.length; i++) {
      const v = series[i]!;
      if (!Number.isFinite(v)) {
        return { value: 0, status: 'non_finite', indexUsed: null };
      }
      if (v < 0) {
        return { value: 0, status: 'corrupt_negative', indexUsed: null };
      }
    }
  }
  if (!series || series.length === 0) {
    return { value: 0, status: 'legitimate_zero', indexUsed: null };
  }
  if (!Number.isFinite(skillLv) || !Number.isInteger(skillLv) || skillLv < 1) {
    return { value: 0, status: 'out_of_bounds', indexUsed: null };
  }
  if (series.length === 1) {
    return { value: series[0]!, status: 'single_constant', indexUsed: 0 };
  }
  if (skillLv > series.length) {
    const lastIdx = series.length - 1;
    return { value: series[lastIdx]!, status: 'missing_level_clamped', indexUsed: lastIdx };
  }
  return { value: series[skillLv - 1]!, status: 'exact', indexUsed: skillLv - 1 };
}

export interface TargetSlotSummary {
  readonly targetId: string;
  readonly label: string;
  readonly maxHp: number;
  readonly currentHp: number;
  readonly isDead?: boolean;
  readonly deathWorldMs?: number | null;
  readonly damageTakenRaw: number;
  readonly popupDamageTaken: number;
  readonly hitsTaken: number;
  readonly poise: EnemyPoiseSnapshot;
  readonly finalBreakDefLoss?: number;
  readonly finalStunAccumRate?: number;
  readonly activeControls: Readonly<Record<string, number>>;
  readonly appliedControls: readonly {
    readonly controlType: string;
    readonly startCombatMs: number;
    readonly durationSec: number;
  }[];
}

export interface SimCarryOverState {
  readonly activeCharacterId: string;
  readonly switchCooldownRemainingSec: number;
  readonly cooldownsByActor: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly permanentLiquidByActor: Readonly<Record<string, number>>;
  readonly energyByActor?: Readonly<Record<string, number>>;
  readonly sharedReactorEnergy?: number;
  readonly sharedReactorElements?: Readonly<Record<string, number>>;
  readonly teamResources: Readonly<Record<string, number>>;
  readonly depotsByActor?: Readonly<
    Record<string, Readonly<Record<number, { readonly count: number; readonly energy: number }>>>
  >;
}

export interface GlobalTimeStopSpan {
  readonly startMs: number;
  readonly endMs: number;
  readonly actorId?: string;
  readonly skillId?: string;
}

export interface ClockSamplePoint {
  readonly worldMs: number;
  readonly combatMs: number;
}

export type HudResourceDisplayMode = 'bar' | 'pips' | 'timer';

export interface HudActorResourceGauge {
  /** Stable resource ID matching `catalog.characterResources[characterId][].id`. */
  readonly key: string;
  /** Player-facing scaled current value (clamped to `[0, max]` when `max` is defined). */
  readonly current: number;
  /** Player-facing real cap (omitted only when unbounded). */
  readonly max?: number;
  /** Visual gauge mode aligned with in-game mechanics. */
  readonly displayMode?: HudResourceDisplayMode;
  /** Optional unit suffix (e.g. `'s'` for countdown timers). */
  readonly unit?: string;
  /** Optional stage/threshold tick positions in display scale (e.g. `[40, 80]`). */
  readonly thresholds?: readonly number[];
  /** True for internal state-machine helper depots or inactive conditional bars (hidden unless debug is enabled). */
  readonly isInternal?: boolean;
  /** Raw unscaled engine depot/state label for hover tooltip & debug readout. */
  readonly rawKey?: string;
  /** Raw unscaled engine current value. */
  readonly rawCurrent?: number;
  /** Raw unscaled engine cap. */
  readonly rawMax?: number;
}

/** Backward-compatible alias for `HudActorResourceGauge`. */
export type HudActorAmmoGauge = HudActorResourceGauge;

export interface HudActorActiveBuff {
  readonly buffId: number;
  readonly stacks: number;
  /** Remaining duration in seconds (`-1` denotes infinite / permanent). */
  readonly remainingSec: number;
}

export interface HudActorSnapshot {
  readonly characterId: string;
  readonly permanentLiquid: number;
  readonly permanentLiquidMax: number;
  readonly ultimateCostLiquid: number;
  readonly personalReactor: number;
  readonly activeBuffIds: readonly number[];
  readonly activeBuffs?: readonly HudActorActiveBuff[];
  readonly ammo: readonly HudActorResourceGauge[];
  readonly activeSkillId: string | null;
}

export interface HudEnemySnapshot {
  readonly enemyId: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly isDead: boolean;
  readonly stun: number;
  readonly maxStun: number;
  readonly isWeak: boolean;
  readonly weakRemainingMs: number;
  readonly canExecute: boolean;
  readonly resonanceGauges: Readonly<
    Record<string, { readonly current: number; readonly threshold: number }>
  >;
}

export interface HudKeyframeSnapshot {
  readonly worldMs: number;
  readonly combatMs: number;
  readonly activeCharacterId: string;
  readonly switchCdRemainingMs: number;
  readonly teamStamina: number;
  readonly maxTeamStamina: number;
  readonly sharedReactorEnergy?: number;
  readonly sharedReactorTier?: 1 | 2 | 3;
  readonly enemy: HudEnemySnapshot;
  readonly actors: Readonly<Record<string, HudActorSnapshot>>;
}

export interface ProbedActionOption {
  readonly skillId: string;
  readonly actionSlug: string;
  readonly group: string;
  readonly primarySkillType: string;
  readonly legal: boolean;
  readonly isChainSkill: boolean;
  readonly isUltimate: boolean;
  readonly requiresSwitch: boolean;
  readonly recommendedAnchor: CommandAnchor;
  readonly earliestLegalMs: number;
  readonly reasonCode: string | null;
  readonly detail: string;
  readonly cooldownRemainingSec?: number;
  readonly missingResourceAmount?: number;
  readonly missingResourceKind?: 'PermanentLiquid' | 'ReactorEnergy' | 'TeamStamina' | 'Depot';
}

export interface ActionProbeResult {
  readonly worldMs: number;
  readonly targetCharacterId: string;
  readonly currentActiveCharacterId: string;
  readonly needsSwitch: boolean;
  readonly switchAvailable: boolean;
  readonly switchBlockedReason: string | null;
  readonly suggestedSwitchMs: number;
  readonly frontPersonalReactor: number;
  readonly targetPersonalReactor: number;
  readonly sharedReactorEnergy?: number;
  readonly coaxialFreeChain: boolean;
  readonly coaxialFreeStamina: boolean;
  readonly canChainSwitch: boolean;
  readonly chainSkillId: string | null;
  readonly suggestedParentCmdId: string | null;
  readonly suggestedRelativeFrame: number | null;
  readonly actions: readonly ProbedActionOption[];
}

export interface SimRunResult {
  readonly status: 'ok' | 'invalid_scenario' | 'guard_aborted';
  readonly packHash: string;
  readonly clockMode: CombatScenario['clockMode'];
  readonly fps: CombatScenario['fps'];
  readonly fingerprint: string;
  readonly issues: readonly ValidationIssue[];
  readonly actorPanels: Readonly<Record<string, ActorPanelSummary>>;
  readonly metrics: SimMetrics;
  readonly commandOutcomes: Readonly<Record<string, CommandOutcome>>;
  readonly stateSamples?: readonly { worldMs: number; teamShield: number; personalShield: number; energy: number; stun: number }[];
  readonly globalTimeStopSpans?: readonly GlobalTimeStopSpan[];
  readonly clockSamples?: readonly ClockSamplePoint[];
  readonly hudSnapshots?: readonly HudKeyframeSnapshot[];
  readonly finalCarryOver?: SimCarryOverState;
  readonly actionProbe?: ActionProbeResult;
  readonly damageByActor?: Readonly<Record<string, number>>;
  readonly cancelWindows?: Readonly<Record<number, readonly CancelWindow[]>>;
  readonly hasCritTriggers?: boolean;
  readonly damageLedger: readonly DamageLedgerEntry[];
  readonly buffCoverage: readonly BuffCoverageEntry[];
  readonly blackboards: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly enemyState: EnemyStateSummary;
  readonly enemyEffectiveStats?: EnemyEffectiveStatsSummary;
  readonly resonance: ResonanceLedgerSummary;
  readonly targetSummaries: readonly TargetSlotSummary[];
  readonly summonStats: SummonStatsSummary;
  readonly playerSurvival: Readonly<Record<string, PlayerSurvivalSummary>>;
  readonly teamShieldRemaining: number;
  readonly customizerSnapshots: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly energyByActor?: Readonly<Record<string, number>>;
  readonly permanentLiquidByActor?: Readonly<Record<string, number>>;
  readonly resourceLedger?: readonly ResourceLedgerEntry[];
  readonly resourcePolicy?: ResourcePolicy;
  readonly resourceSequenceScope?: ResourceSequenceScope;
  readonly reactorMode?: ReactorMode;
  readonly sharedReactorEnergy?: number;
  readonly sharedReactorTier?: 1 | 2 | 3;
  readonly sharedReactorElements?: Readonly<Record<string, number>>;
  readonly finalTeamResources: Readonly<Record<string, number>>;
  readonly events: readonly SimEvent[];
}

export function summarizeBreaks(samples: ArrayLike<number>) {
  const values = Array.from(samples).filter(Number.isFinite).sort((a,b) => a - b);
  const pct = (p: number) => values[Math.floor((values.length - 1) * p)] ?? null;
  return { p5Ms: pct(0.05), medianMs: pct(0.5), p95Ms: pct(0.95),
    unbrokenRatio: samples.length ? 1 - values.length / samples.length : null };
}

export interface MonteCarloSummary {
  readonly firstBreak?: ReturnType<typeof summarizeBreaks>;
  readonly iterations: number;
  readonly seedBase: number;
  readonly elapsedMs: number;
  readonly meanDamage: number;
  readonly medianDamage: number;
  readonly p5Damage: number;
  readonly p95Damage: number;
  readonly minDamage: number;
  readonly maxDamage: number;
  readonly meanDps: number;
  readonly medianDps: number;
  readonly p5Dps: number;
  readonly p95Dps: number;
}

export interface TraceDiff {
  readonly equal: boolean;
  readonly leftFingerprint: string;
  readonly rightFingerprint: string;
  readonly firstDiffIndex: number | null;
  readonly firstDiffLeftSeq?: number | null;
  readonly firstDiffRightSeq?: number | null;
  readonly diffKind?: 'identical' | 'ledger' | 'summary' | 'event' | 'trace_length' | 'fingerprint';
  readonly diffField?: string;
  readonly leftValue?: string;
  readonly rightValue?: string;
  readonly reason: string;
  readonly leftEvent: SimEvent | null;
  readonly rightEvent: SimEvent | null;
  // C04: When the first diff is only an auto-generated commandId change, separate the first actual combat divergence.
  readonly firstCombatDiffIndex?: number | null;
  readonly firstCombatDiffLeftSeq?: number | null;
  readonly firstCombatDiffRightSeq?: number | null;
  readonly firstCombatDiffKind?: 'identical' | 'ledger' | 'summary' | 'event' | 'trace_length';
  readonly firstCombatDiffField?: string;
  readonly firstCombatLeftValue?: string;
  readonly firstCombatRightValue?: string;
  readonly firstCombatLeftEvent?: SimEvent | null;
  readonly firstCombatRightEvent?: SimEvent | null;
}

interface StateTaskTemplate {
  readonly conditional: boolean;
  readonly index: number;
  readonly startSec: number;
  readonly endSec: number;
  readonly damageId: number | null;
  readonly summonId: string | null;
  readonly taskType: string;
  readonly kind: string;
  readonly taskEnableId?: number;
  readonly targetBuffId?: number;
  readonly causerBuffId?: number;
  readonly attackName?: string;
}

interface StateFastMeta {
  readonly fps: number;
  readonly invFps: number;
  readonly horizonFrames: number;
  readonly horizonSec: number;
  readonly timeoutTransSec: number;
  readonly timeoutTargetStateName: string | null;
  readonly activeDepotOps:
    | readonly NonNullable<NonNullable<CharacterActionState['tier2Tasks']>['depotOps']>[number][]
    | null;
  readonly hasStopRecoveryDepotOps: boolean;
  readonly hasAnyTier2StepWork: boolean;
  readonly hasContinuousTier2: boolean;
  readonly continuousTier2MinStartSec: number;
  readonly continuousTier2MaxEndSec: number;
  readonly hasDynamicBranch: boolean;
  readonly hasExecutePreCheck: boolean;
  readonly hasIncomingFieldBranch: boolean;
  readonly hasFieldBranch: boolean;
  readonly hasRangeBranch: boolean;
  readonly rangeMinStartSec: number;
  readonly hasNodesBranch: boolean;
  readonly nodesMinStartSec: number;
  readonly nodesMaxEndSec: number;
  readonly hasReleaseBranch: boolean;
  readonly taskTemplates: readonly StateTaskTemplate[];
}

interface ActiveCast {
  command: ScenarioCommand;
  incomingHitEpoch?: number;
  outgoingFieldHitEpoch?: number;
  outgoingFieldHitNames?: Set<string>;
  pendingInput?: { key: string; trigger: string };
  released: boolean;
  releaseSec: number;
  logicKey: string;
  castId: number;
  commandId: string;
  skillId: string;
  trigger?: string;
  action: CharacterActionDef;
  contactPolicy: ScenarioCommand['contactPolicy'];
  contactFrame?: number;
  targetId: string;
  targetPolicy?: TargetPolicy;
  cleaveCount?: number;
  epoch: number;
  stateDef: CharacterActionState;
  stateMeta: StateFastMeta;
  /** Unboxed [localTimeSec, nextWakeSec, holdElapsedSec, skippedCustDt] */
  readonly timeF64: Float64Array;
  justEnteredThisSubStep: boolean;
  taskTemplates: readonly StateTaskTemplate[];
  taskStates: Uint8Array;
  taskHitFired: Uint8Array;
  pendingTasks: number;
  hitLedger: Set<string> | null;
  primaryAttackedCount: number;
  attackedCountByTarget: Map<string, number> | null;
  skillAttackCount: number;
  tier2FiredMask: number;
  tier2Fired: Set<number> | null;
  tier2PerFrameAcc: Map<number, number> | null;
  activeUltHandles: Set<string> | null;
  ultHandleCache?: string[];
}

interface ActorRuntime {
  readonly characterId: string;
  readonly level: number;
  readonly shard: CharacterCombatShard;
  readonly attrs: AttributeGraph;
  readonly customizer: ICharacterCustomizer | undefined;
  readonly skillLevels: Readonly<Record<string, number>>;
  readonly space: string;
  readonly tags: Set<number>;
  readonly cooldowns: SkillCooldownManager;
  readonly protect: ProtectWindowState;
  readonly survival: TargetSurvivalState;
  activeCast: ActiveCast | null;
  inCoaxialOffField: boolean;
  coaxialFreeStamina: boolean;
  coaxialFreeChain: boolean;
  lastMaxHp: number;
  cumulativeActorTimeSec: number;
  energy: number;
  permanentLiquid: number;
  inTransformation: boolean;
  damageTakenRaw: number;
  damageAbsorbedByShield: number;
  actualHpLoss: number;
  effectiveHealReceived: number;
  overhealReceived: number;
  perfectDodges: number;
  defuses: number;
  dodges: number;
  blocks: number;
  worldCmds: readonly ScenarioCommand[];
  worldCmdCursor: number;
  relCmds: readonly ScenarioCommand[];
  customizerCtx?: unknown;
  readonly customizerOnFrameTick: ((ctx: CustomizerHookContext, actorDt: number) => void) | null;
  readonly customizerOnFrameTickFast: ((ctx: CustomizerHookContext) => void) | null;
  readonly customizerHasFrameTickWork: ((teamStaminaFull?: boolean) => boolean) | null;
  readonly customizerNeedsPositiveDt: boolean;
  readonly customizerOnSubStepTick: ((ctx: CustomizerHookContext) => void) | null;
  readonly customizerNeedsSubStepTick: ((activeSkillId: string) => boolean) | null;
  readonly customizerGetNextSubStepWakeDeltaSec:
    | ((activeSkillId: string, activeStateId: string) => number)
    | null;
  reusableCast: ActiveCast | null;
  readonly castTimeF64: Float64Array;
  castTaskStates: Uint8Array;
  castTaskHitFired: Uint8Array;
  cachedResSnapVersion: number;
  cachedResSnapElem: string;
  cachedResSnap: ResonanceContributionSnapshot | null;
}

interface TargetRuntime {
  readonly targetId: string;
  readonly label: string;
  readonly level: number;
  readonly attrs: AttributeGraph;
  readonly defense: number;
  readonly elementRes: number | undefined;
  readonly resonanceRes: number;
  readonly normalDmgRed: number;
  stunAccumRate: number;
  stunned: boolean;
  breakDefLoss: number;
  readonly survival: TargetSurvivalState;
  isDead: boolean;
  deathWorldMs: number | null;
  readonly deathBleedValue: number;
  readonly bleedTypeCoeff: number;
  readonly stunSubRateBpOverride: number;
  readonly poise: EnemyPoiseWeakTracker;
  readonly counterattack: MonsterCounterattackTracker;
  readonly abnormalThreshold: number;
  activeControls: Map<string, number> | null;
  appliedControls: {
    readonly controlType: string;
    readonly startCombatMs: number;
    readonly durationSec: number;
  }[] | null;
  damageTakenRaw: number;
  popupDamageTaken: number;
  hitsTaken: number;
}

const MAX_EVENTS_PER_RUN = 200_000;

const BLOOD_TYPE_NAMES: readonly string[] = [
  'Neutral',
  'Silver',
  'BlackIron',
  'Fire',
  'Ice',
  'Thunder',
  'Gravity',
  'Radiation',
];

function resolveActorElemName(elementId: number | null | undefined): string {
  const b = elementIdToBloodType(elementId);
  return b > 0 && b < BLOOD_TYPE_NAMES.length ? BLOOD_TYPE_NAMES[b]! : 'Neutral';
}

interface ElemAttrKeyGroup {
  readonly dmgAdd: string;
  readonly deepen: string;
  readonly pen: string;
  readonly defSub: string;
  readonly defLess: string;
  readonly defRes: string;
}

const ELEM_ATTR_KEY_CACHE = new Map<string, ElemAttrKeyGroup>();
for (const el of ['Fire', 'Ice', 'Thunder', 'Gravity', 'Radiation', 'Silver', 'BlackIron', 'Physical']) {
  ELEM_ATTR_KEY_CACHE.set(el, {
    dmgAdd: `ATK_${el}Damage_Add_Rate`,
    deepen: `ATK_${el}Damage_Extra_Rate`,
    pen: `ATK_${el}_Spec`,
    defSub: `DEF_${el}Damage_Sub_Rate`,
    defLess: `DEF_${el}Damage_Less_Rate`,
    defRes: `DEF_${el}_Res`,
  });
}

function getElemAttrKeys(element: string | undefined): ElemAttrKeyGroup | null {
  if (!element || element === 'None') return null;
  let g = ELEM_ATTR_KEY_CACHE.get(element);
  if (!g) {
    g = {
      dmgAdd: `ATK_${element}Damage_Add_Rate`,
      deepen: `ATK_${element}Damage_Extra_Rate`,
      pen: `ATK_${element}_Spec`,
      defSub: `DEF_${element}Damage_Sub_Rate`,
      defLess: `DEF_${element}Damage_Less_Rate`,
      defRes: `DEF_${element}_Res`,
    };
    ELEM_ATTR_KEY_CACHE.set(element, g);
  }
  return g;
}

interface SkillAttrKeyGroup {
  /** Tier 1 multiplicative scale amp (0x7B-gated: skips Strafe & AbnAttack). */
  readonly scaleAmp: string;
  /** Tier 1 additive scale bonus (permyriad). */
  readonly scaleAdd: string;
  /** Tier 1 flat extra damage (non-permyriad). */
  readonly extraFlat: string;
  /** Tier 2 attacker skill DMG bonus. */
  readonly dmgAdd: string;
  /** Tier 2 defender skill DMG reduction / vuln. */
  readonly defSub: string;
  /** Tier 3 attacker skill deepen (0x7B-gated). */
  readonly deepen: string;
  /** Tier 3 defender skill deepen less / vuln (0x7B-gated). */
  readonly defLess: string;
}

const SKILL_ATTR_KEY_CACHE = new Map<string, SkillAttrKeyGroup>([
  [
    'BasicAttack',
    {
      scaleAmp: 'ATK_BasicAttack_Multi_Rate',
      scaleAdd: 'ATK_BasicAttack_Add_Rate',
      extraFlat: 'ATK_BasicAttack_Add_Value',
      dmgAdd: 'ATK_BasicAttackDamage_Add_Rate',
      defSub: 'DEF_BasicAttackDamage_Sub_Rate',
      deepen: 'ATK_BasicAttackDamage_Extra_Rate',
      defLess: 'DEF_BasicAttackDamage_Less_Rate',
    },
  ],
  [
    'ChargeAttack',
    {
      scaleAmp: 'ATK_ChargedAttack_Multi_Rate',
      scaleAdd: 'ATK_ChargedAttack_Add_Rate',
      extraFlat: 'ATK_ChargedAttack_Add_Value',
      dmgAdd: 'ATK_ChargedAttackDamage_Add_Rate',
      defSub: 'DEF_ChargedAttackDamage_Sub_Rate',
      deepen: 'ATK_ChargedAttackDamage_Extra_Rate',
      defLess: 'DEF_ChargedAttackDamage_Less_Rate',
    },
  ],
  [
    'Strafe',
    {
      scaleAmp: '',
      scaleAdd: 'ATK_Strafe_Add_Rate',
      extraFlat: 'ATK_Strafe_Add_Value',
      dmgAdd: 'ATK_StrafeDamage_Add_Rate',
      defSub: 'DEF_StrafeDamage_Sub_Rate',
      deepen: '',
      defLess: '',
    },
  ],
  [
    'Execution',
    {
      scaleAmp: 'ATK_Execution_Multi_Rate',
      scaleAdd: 'ATK_Execution_Add_Rate',
      extraFlat: 'ATK_Execution_Add_Value',
      dmgAdd: 'ATK_ExecutionDamage_Add_Rate',
      defSub: 'DEF_ExecutionDamage_Sub_Rate',
      deepen: 'ATK_ExecutionDamage_Extra_Rate',
      defLess: 'DEF_ExecutionDamage_Less_Rate',
    },
  ],
  [
    'Ultimate',
    {
      scaleAmp: 'ATK_Ultimate_Multi_Rate',
      scaleAdd: 'ATK_Ultimate_Add_Rate',
      extraFlat: 'ATK_Ultimate_Add_Value',
      dmgAdd: 'ATK_UltimateDamage_Add_Rate',
      defSub: 'DEF_UltimateDamage_Sub_Rate',
      deepen: 'ATK_UltimateDamage_Extra_Rate',
      defLess: 'DEF_UltimateDamage_Less_Rate',
    },
  ],
  [
    'ChainSkill',
    {
      scaleAmp: 'ATK_ChainSkill_Multi_Rate',
      scaleAdd: 'ATK_ChainSkill_Add_Rate',
      extraFlat: 'ATK_ChainSkill_Add_Value',
      dmgAdd: 'ATK_ChainSkillDamage_Add_Rate',
      defSub: 'DEF_ChainSkillDamage_Sub_Rate',
      deepen: 'ATK_ChainSkillDamage_Extra_Rate',
      defLess: 'DEF_ChainSkillDamage_Less_Rate',
    },
  ],
  [
    'SelfSkill',
    {
      scaleAmp: 'ATK_SelfSkill_Multi_Rate',
      scaleAdd: 'ATK_SelfSkill_Add_Rate',
      extraFlat: 'ATK_SelfSkill_Add_Value',
      dmgAdd: 'ATK_SelfSkillDamage_Add_Rate',
      defSub: 'DEF_SelfSkillDamage_Sub_Rate',
      deepen: 'ATK_SelfSkillDamage_Extra_Rate',
      defLess: 'DEF_SelfSkillDamage_Less_Rate',
    },
  ],
]);

function getSkillAttrKeys(skillType: string | undefined): SkillAttrKeyGroup | null {
  if (!skillType || skillType === 'None' || skillType === 'AbnAttack') return null;
  return SKILL_ATTR_KEY_CACHE.get(normalizeSkillTypeAlias(skillType)) ?? null;
}

const CORE_BUFF_CATALOG_CACHE = new WeakMap<
  LoadedCombatPack['core']['buffs'],
  BuffDefCatalog
>();

function getCoreBuffCatalog(buffs: LoadedCombatPack['core']['buffs']): BuffDefCatalog {
  let cat = CORE_BUFF_CATALOG_CACHE.get(buffs);
  if (!cat) {
    cat = createBuffDefCatalog(buffs);
    CORE_BUFF_CATALOG_CACHE.set(buffs, cat);
  }
  return cat;
}

const CORE_CURVE_MAP_CACHE = new WeakMap<
  LoadedCombatPack['core'],
  Map<string, LoadedCombatPack['core']['timeDilationCurves'][string]>
>();

function getCoreTimeDilationCurveMap(
  core: LoadedCombatPack['core'],
): Map<string, LoadedCombatPack['core']['timeDilationCurves'][string]> {
  let map = CORE_CURVE_MAP_CACHE.get(core);
  if (!map) {
    map = new Map();
    for (const [k, v] of Object.entries(core.timeDilationCurves)) {
      map.set(k, v);
    }
    CORE_CURVE_MAP_CACHE.set(core, map);
  }
  return map;
}

function clearStringRecord(rec: Record<string, number>): void {
  for (const k in rec) {
    delete rec[k];
  }
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

function roundMs(sec: number): number {
  return r3(sec * 1000);
}

function localTimeToFrame(localTimeSec: number, fps: number = 60): number {
  return Math.floor(localTimeSec * fps + 1e-6);
}

function isFrameInPoiseWindows(
  frame: number,
  windows: readonly PoiseWindowItem[] | undefined,
  horizon: number,
): boolean {
  if (!windows || windows.length === 0) return false;
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i]!;
    const sf = w.start_frame ?? 0;
    const ef = w.end_frame ?? horizon;
    if (frame >= sf && frame < ef) return true;
  }
  return false;
}

const EMPTY_TASK_TEMPLATES: readonly StateTaskTemplate[] = Object.freeze([]);
const EMPTY_STRING_SET: ReadonlySet<string> = new Set<string>();
const branchHitScratch: {
  incomingFieldHit: boolean;
  outgoingFieldHitNames: ReadonlySet<string>;
} = {
  incomingFieldHit: false,
  outgoingFieldHitNames: EMPTY_STRING_SET,
};

function allowsContact(cast: ActiveCast, fps: number): boolean {
  return cast.contactPolicy === CONTACT_POLICY.FirstValidFrame ||
    (cast.contactPolicy === CONTACT_POLICY.ExplicitFrame && cast.epoch === 1 &&
      localTimeToFrame(cast.timeF64[0]!, fps) === cast.contactFrame);
}

function buildStateTaskTemplates(stateDef: CharacterActionState, fps: number): readonly StateTaskTemplate[] {
  const attacks = stateDef.attacks;
  if (!attacks || attacks.length === 0) return EMPTY_TASK_TEMPLATES;
  const invFps = 1 / fps;
  const out = new Array<StateTaskTemplate>(attacks.length);
  for (let i = 0; i < attacks.length; i++) {
    const atk = attacks[i]!;
    const startFrame = atk.startFrame ?? null;
    const endFrame = atk.endFrame ?? null;
    const effStartFrame = startFrame === null ? 0 : startFrame;
    const effEndFrame = endFrame === null ? stateDef.horizon : endFrame;
    out[i] = {
      index: i,
      startSec: effStartFrame * invFps,
      endSec: effEndFrame * invFps,
      damageId: atk.damageId ?? null,
      summonId:
        atk.summonId !== undefined && atk.summonId !== null ? String(atk.summonId) : null,
      taskType: atk.taskType ?? 'ANConfigFieldAttack',
      conditional: Boolean(atk.conditional),
      kind: atk.kind ?? 'direct_hit',
      taskEnableId: atk.taskEnableId,
      targetBuffId: atk.targetBuffId,
      causerBuffId: atk.causerBuffId,
      attackName: atk.attackName,
    };
  }
  return out;
}

function resetActorTaskBuffers(actor: ActorRuntime, nTasks: number): void {
  if (actor.castTaskStates.length < nTasks) {
    actor.castTaskStates = new Uint8Array(nTasks);
    actor.castTaskHitFired = new Uint8Array(nTasks);
  }
  const st = actor.castTaskStates;
  const hf = actor.castTaskHitFired;
  for (let i = 0; i < nTasks; i++) {
    st[i] = 0;
    hf[i] = 0;
  }
}

function findEntryState(action: CharacterActionDef): CharacterActionState | null {
  if (action.entryState) {
    const byName = action.states.find((s) => s.state === action.entryState);
    if (byName) return byName;
  }
  const byFlag = action.states.find((s) => s.isEntry);
  if (byFlag) return byFlag;
  return action.states[0] ?? null;
}

interface ShardLookupIndex {
  readonly commandsBySkillId: Map<string, readonly CharacterCommandDef[]>;
  readonly actionBySlug: Map<string, CharacterActionDef>;
  readonly actionBySkillId: Map<string, CharacterActionDef>;
  readonly entryStateBySlug: Map<string, CharacterActionState | null>;
  readonly stateByActionAndName: Map<string, Map<string, CharacterActionState>>;
  readonly stateMeta: WeakMap<CharacterActionState, StateFastMeta>;
  readonly siblingSkillIdsByCdDepot: Map<number, string[]>;
}

const SHARD_LOOKUP_CACHE = new WeakMap<CharacterCombatShard, ShardLookupIndex>();

function buildStateFastMeta(stateDef: CharacterActionState, fps: number): StateFastMeta {
  const invFps = 1 / fps;
  const horizonFrames = stateDef.timeoutFrames?.[0] ?? stateDef.horizon;
  const horizonSec = horizonFrames > 0 ? horizonFrames * invFps - 1e-6 : -1;

  let timeoutTransSec = Number.POSITIVE_INFINITY;
  let timeoutTargetStateName: string | null = null;
  let hasDynamicBranch = false;
  let hasExecutePreCheck = false;
  let hasIncomingFieldBranch = false;
  let hasFieldBranch = false;
  let hasRangeBranch = false;
  let rangeMinStartSec = Number.POSITIVE_INFINITY;
  let hasNodesBranch = false;
  let nodesMinStartSec = Number.POSITIVE_INFINITY;
  let nodesMaxEndSec = -1;
  let hasReleaseBranch = false;
  const transitions = stateDef.transitions;
  if (transitions && transitions.length > 0) {
    for (let i = 0; i < transitions.length; i++) {
      const tr = transitions[i]!;
      if (!tr.conditional && tr.targetState) {
        if (tr.taskType === 'ExecutePreCheck') {
          hasDynamicBranch = true;
          hasExecutePreCheck = true;
        } else if (tr.operands?.source === 'incoming_field') {
          hasDynamicBranch = true;
          hasIncomingFieldBranch = true;
        } else if (tr.operands?.source === 'field') {
          hasDynamicBranch = true;
          hasFieldBranch = true;
        } else if (tr.operands?.rangeCm !== undefined) {
          hasDynamicBranch = true;
          hasRangeBranch = true;
          const rs = (tr.startFrame ?? 0) * invFps;
          if (rs < rangeMinStartSec) rangeMinStartSec = rs;
        } else if (tr.operands?.nodes) {
          hasDynamicBranch = true;
          hasNodesBranch = true;
          const ns = (tr.startFrame ?? 0) * invFps;
          const ne = (tr.endFrame ?? horizonFrames) * invFps;
          if (ns < nodesMinStartSec) nodesMinStartSec = ns;
          if (ne > nodesMaxEndSec) nodesMaxEndSec = ne;
        } else if (
          tr.taskType === 'CachedSkillCommandCheck' &&
          tr.operands?.trigger === 'Released'
        ) {
          hasReleaseBranch = true;
        }
      }
      if (
        timeoutTargetStateName === null &&
        !tr.conditional &&
        tr.taskType === 'SkillStateTimeOut' &&
        tr.targetState &&
        tr.endFrame !== undefined &&
        tr.endFrame !== null
      ) {
        timeoutTransSec = tr.endFrame * invFps - 1e-6;
        timeoutTargetStateName = tr.targetState;
      }
    }
  }

  const t2 = stateDef.tier2Tasks;
  let activeDepotOps: NonNullable<NonNullable<CharacterActionState['tier2Tasks']>['depotOps']>[number][] | null =
    null;
  let hasStopRecoveryDepotOps = false;
  if (t2?.depotOps && t2.depotOps.length > 0) {
    for (let i = 0; i < t2.depotOps.length; i++) {
      const dop = t2.depotOps[i]!;
      if (dop.op === 'StopRecovery') {
        hasStopRecoveryDepotOps = true;
      } else {
        if (!activeDepotOps) activeDepotOps = [];
        activeDepotOps.push(dop);
      }
    }
  }
  const hasAnyTier2StepWork =
    t2 !== undefined &&
    ((t2.timeDilationSpecs !== undefined && t2.timeDilationSpecs.length > 0) ||
      (t2.teamResourceMods !== undefined && t2.teamResourceMods.length > 0) ||
      (t2.modifyBuffs !== undefined && t2.modifyBuffs.length > 0) ||
      activeDepotOps !== null ||
      (t2.triggerAffixes !== undefined && t2.triggerAffixes.length > 0));

  let hasContinuousTier2 = false;
  let continuousTier2MinStartSec = Number.POSITIVE_INFINITY;
  let continuousTier2MaxEndSec = -1;
  if (t2?.timeDilationSpecs) {
    for (let i = 0; i < t2.timeDilationSpecs.length; i++) {
      const sp = t2.timeDilationSpecs[i]!;
      if (sp.curve) {
        hasContinuousTier2 = true;
        const s = sp.startFrame * invFps;
        const e = (sp.endFrame ?? stateDef.horizon) * invFps;
        if (s < continuousTier2MinStartSec) continuousTier2MinStartSec = s;
        if (e > continuousTier2MaxEndSec) continuousTier2MaxEndSec = e;
      }
    }
  }
  if (t2?.teamResourceMods) {
    for (let i = 0; i < t2.teamResourceMods.length; i++) {
      const mod = t2.teamResourceMods[i]!;
      if (mod.mode !== 'instant') {
        hasContinuousTier2 = true;
        const s = mod.startFrame * invFps;
        const e = (mod.endFrame ?? stateDef.horizon) * invFps;
        if (s < continuousTier2MinStartSec) continuousTier2MinStartSec = s;
        if (e > continuousTier2MaxEndSec) continuousTier2MaxEndSec = e;
      }
    }
  }
  if (activeDepotOps !== null) {
    for (let i = 0; i < activeDepotOps.length; i++) {
      const dop = activeDepotOps[i]!;
      if (dop.op === 'RegainContinuous' || dop.op === 'ConsumeContinuous') {
        hasContinuousTier2 = true;
        const s = dop.startFrame * invFps;
        const e = (dop.endFrame ?? stateDef.horizon) * invFps;
        if (s < continuousTier2MinStartSec) continuousTier2MinStartSec = s;
        if (e > continuousTier2MaxEndSec) continuousTier2MaxEndSec = e;
      }
    }
  }

  return {
    fps,
    invFps,
    horizonFrames,
    horizonSec,
    timeoutTransSec,
    timeoutTargetStateName,
    activeDepotOps,
    hasStopRecoveryDepotOps,
    hasAnyTier2StepWork,
    hasContinuousTier2,
    continuousTier2MinStartSec,
    continuousTier2MaxEndSec,
    hasDynamicBranch,
    hasExecutePreCheck,
    hasIncomingFieldBranch,
    hasFieldBranch,
    hasRangeBranch,
    rangeMinStartSec,
    hasNodesBranch,
    nodesMinStartSec,
    nodesMaxEndSec,
    hasReleaseBranch,
    taskTemplates: buildStateTaskTemplates(stateDef, fps),
  };
}

function getShardLookupIndex(shard: CharacterCombatShard): ShardLookupIndex {
  let idx = SHARD_LOOKUP_CACHE.get(shard);
  if (idx) return idx;
  const commandsBySkillId = new Map<string, CharacterCommandDef[]>();
  const siblingSkillIdsByCdDepot = new Map<number, string[]>();
  for (let i = 0; i < shard.commands.length; i++) {
    const c = shard.commands[i]!;
    let list = commandsBySkillId.get(c.skillId);
    if (!list) {
      list = [];
      commandsBySkillId.set(c.skillId, list);
    }
    list.push(c);
    if (
      c.cdDepotId !== undefined &&
      (c.cdSource === 'depot_ultimate_99' || c.cdSource === 'depot_skill_cd')
    ) {
      let sibs = siblingSkillIdsByCdDepot.get(c.cdDepotId);
      if (!sibs) {
        sibs = [];
        siblingSkillIdsByCdDepot.set(c.cdDepotId, sibs);
      }
      if (!sibs.includes(c.skillId)) sibs.push(c.skillId);
    }
  }
  const actionBySlug = new Map<string, CharacterActionDef>();
  const actionBySkillId = new Map<string, CharacterActionDef>();
  const entryStateBySlug = new Map<string, CharacterActionState | null>();
  const stateByActionAndName = new Map<string, Map<string, CharacterActionState>>();
  const stateMeta = new WeakMap<CharacterActionState, StateFastMeta>();
  for (let i = 0; i < shard.actions.length; i++) {
    const a = shard.actions[i]!;
    if (!actionBySlug.has(a.slug)) {
      actionBySlug.set(a.slug, a);
    }
    for (let j = 0; j < a.skillIds.length; j++) {
      const sid = a.skillIds[j]!;
      if (!actionBySkillId.has(sid)) {
        actionBySkillId.set(sid, a);
      }
    }
    entryStateBySlug.set(a.slug, findEntryState(a));
    const stMap = new Map<string, CharacterActionState>();
    for (let si = 0; si < a.states.length; si++) {
      const st = a.states[si]!;
      stMap.set(st.state, st);
      stateMeta.set(st, buildStateFastMeta(st, shard.fps));
    }
    stateByActionAndName.set(a.slug, stMap);
  }
  idx = {
    commandsBySkillId,
    actionBySlug,
    actionBySkillId,
    entryStateBySlug,
    stateByActionAndName,
    stateMeta,
    siblingSkillIdsByCdDepot,
  };
  SHARD_LOOKUP_CACHE.set(shard, idx);
  return idx;
}

function partitionScenarioCommandsByActor(
  scenario: CombatScenario,
): Map<string, { readonly worldCmds: readonly ScenarioCommand[]; readonly relCmds: readonly ScenarioCommand[] }> {
  const byActor = new Map<
    string,
    { readonly worldCmds: readonly ScenarioCommand[]; readonly relCmds: readonly ScenarioCommand[] }
  >();
  for (let i = 0; i < scenario.roster.length; i++) {
    const cid = scenario.roster[i]!.characterId;
    const wList: ScenarioCommand[] = [];
    const rList: ScenarioCommand[] = [];
    for (let ci = 0; ci < scenario.commands.length; ci++) {
      const c = scenario.commands[ci]!;
      if (c.characterId !== cid) continue;
      if (c.anchor.type === 'world') wList.push(c);
      else rList.push(c);
    }
    if (wList.length > 1) {
      wList.sort((x, y) =>
        x.anchor.type === 'world' && y.anchor.type === 'world'
          ? x.anchor.timeMs - y.anchor.timeMs
          : 0,
      );
    }
    byActor.set(cid, { worldCmds: wList, relCmds: rList });
  }
  return byActor;
}

function selectCommandDef(
  shard: CharacterCombatShard,
  skillId: string,
  preferredTrigger?: string,
  activeState?: CharacterActionState | null,
): CharacterCommandDef | null {
  const candidates = getShardLookupIndex(shard).commandsBySkillId.get(skillId);
  if (!candidates || candidates.length === 0) return null;
  if (preferredTrigger) {
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i]!.trigger === preferredTrigger) return candidates[i]!;
    }
  }
  // If an active state exists, prefer a command variant that has an entry in activeState.cancelPairs
  if (activeState && activeState.cancelPairs && activeState.cancelPairs.length > 0) {
    const cancelPairs = activeState.cancelPairs;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]!;
      for (let j = 0; j < cancelPairs.length; j++) {
        if (cancelPairs[j]![0] === c.cmdIndex) return c;
      }
    }
  }
  return candidates[0] ?? null;
}

/**
 * Pure deterministic 64-bit FNV-1a fingerprint over normalized trace events
 * (identical across Node 24 CLI and Browser Web Worker without crypto imports).
 * Computed in pure 32-bit unsigned integer arithmetic (bit-identical to BigInt FNV-1a 64-bit).
 */
function fnvFeedStr(state: Uint32Array, s: string): void {
  let hi = state[0]!;
  let lo = state[1]!;
  for (let i = 0; i < s.length; i++) {
    lo = (lo ^ s.charCodeAt(i)) >>> 0;
    const p0 = (lo & 0xffff) * 435;
    const p1 = (lo >>> 16) * 435 + (p0 >>> 16);
    const nextHi = (Math.imul(hi, 435) + (p1 >>> 16) + ((lo & 0xffffff) << 8)) >>> 0;
    lo = (((p1 & 0xffff) << 16) | (p0 & 0xffff)) >>> 0;
    hi = nextHi;
  }
  state[0] = hi;
  state[1] = lo;
}

function fnvFeedChar(state: Uint32Array, code: number): void {
  let hi = state[0]!;
  let lo = (state[1]! ^ code) >>> 0;
  const p0 = (lo & 0xffff) * 435;
  const p1 = (lo >>> 16) * 435 + (p0 >>> 16);
  const nextHi = (Math.imul(hi, 435) + (p1 >>> 16) + ((lo & 0xffffff) << 8)) >>> 0;
  state[1] = (((p1 & 0xffff) << 16) | (p0 & 0xffff)) >>> 0;
  state[0] = nextHi;
}

const FNV_STATE_SCRATCH = new Uint32Array(2);
const FNV_DIGIT_SCRATCH = new Uint8Array(16);

function fnvFeedInt(state: Uint32Array, n: number): void {
  if (n >= 0 && n <= 0x7fffffff && (n | 0) === n) {
    if (n === 0) {
      fnvFeedChar(state, 48);
      return;
    }
    let v = n;
    let len = 0;
    while (v > 0) {
      const q = (v / 10) | 0;
      FNV_DIGIT_SCRATCH[len++] = 48 + (v - q * 10);
      v = q;
    }
    let hi = state[0]!;
    let lo = state[1]!;
    for (let i = len - 1; i >= 0; i--) {
      lo = (lo ^ FNV_DIGIT_SCRATCH[i]!) >>> 0;
      const p0 = (lo & 0xffff) * 435;
      const p1 = (lo >>> 16) * 435 + (p0 >>> 16);
      const nextHi = (Math.imul(hi, 435) + (p1 >>> 16) + ((lo & 0xffffff) << 8)) >>> 0;
      lo = (((p1 & 0xffff) << 16) | (p0 & 0xffff)) >>> 0;
      hi = nextHi;
    }
    state[0] = hi;
    state[1] = lo;
    return;
  }
  fnvFeedStr(state, String(n));
}

export function computeTraceFingerprint(events: readonly SimEvent[]): string {
  const st = FNV_STATE_SCRATCH;
  st[0] = 0xcbf29ce4;
  st[1] = 0x84222325;

  for (let ei = 0; ei < events.length; ei++) {
    const ev = events[ei]!;
    fnvFeedInt(st, ev.seq);
    fnvFeedChar(st, 124);
    fnvFeedInt(st, ev.frame);
    fnvFeedChar(st, 124);
    fnvFeedInt(st, ev.subStep);
    fnvFeedChar(st, 124);
    fnvFeedInt(st, ev.worldMs);
    fnvFeedChar(st, 124);
    fnvFeedInt(st, ev.combatMs);
    fnvFeedChar(st, 124);
    if (ev.actorLocalFrame !== null && ev.actorLocalFrame !== undefined) {
      fnvFeedInt(st, ev.actorLocalFrame);
    }
    fnvFeedChar(st, 124);
    fnvFeedStr(st, ev.kind);
    fnvFeedChar(st, 124);
    fnvFeedStr(st, ev.actorId);
    fnvFeedChar(st, 124);
    if (ev.castId !== undefined) fnvFeedInt(st, ev.castId);
    fnvFeedChar(st, 124);
    if (ev.epoch !== undefined) fnvFeedInt(st, ev.epoch);
    fnvFeedChar(st, 124);
    if (ev.commandId !== undefined) fnvFeedStr(st, ev.commandId);
    fnvFeedChar(st, 124);
    if (ev.skillId !== undefined) fnvFeedStr(st, ev.skillId);
    fnvFeedChar(st, 124);
    if (ev.state !== undefined) fnvFeedStr(st, ev.state);
    fnvFeedChar(st, 124);
    if (ev.attackId !== undefined) fnvFeedInt(st, ev.attackId);
    fnvFeedChar(st, 124);
    if (ev.reasonCode !== undefined) fnvFeedStr(st, ev.reasonCode);
    fnvFeedChar(st, 0x1f);
  }
  return st[0]!.toString(16).padStart(8, '0') + st[1]!.toString(16).padStart(8, '0');
}

export function diffSimulationRuns(left: SimRunResult, right: SimRunResult): TraceDiff {
  const ledgerPriorityKeys = [
    'critTriggered',
    'popupDamage',
    'finalDamageRaw',
    'critMult',
    'effectiveHeal',
    'sourceValue',
    'defZone',
    'tier2Mult',
    'tier3Mult',
    'elemResMult',
    'stateMult',
    'finalMult',
    'effectiveScale',
    'skillLevel',
    'targetId',
    'attackId',
  ] as const;

  const findFirstLedgerDiff = (ignoreCommandId: boolean) => {
    for (let i = 0; i < Math.max(left.damageLedger.length, right.damageLedger.length); i++) {
      const a = left.damageLedger[i], b = right.damageLedger[i];
      if (JSON.stringify(a) === JSON.stringify(b)) continue;
      const targetSeq = (a ?? b)!.eventSeq;
      const index = left.events.findIndex(e => e.seq === targetSeq);
      const values = (row: DamageLedgerEntry | undefined): Record<string, unknown> => ({ ...row, ...row?.breakdown });
      const x = values(a), y = values(b);
      let key: string | undefined = ledgerPriorityKeys.find(
        (k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]),
      );
      if (!key) {
        key = Object.keys({ ...x, ...y }).find(
          (k) =>
            k !== 'breakdown' &&
            (!ignoreCommandId || k !== 'commandId') &&
            JSON.stringify(x[k]) !== JSON.stringify(y[k]),
        );
      }
      if (!key) continue;
      const leftEv = index >= 0 ? (left.events[index] ?? null) : null;
      const rightEv = index >= 0 ? (right.events[index] ?? null) : null;
      return {
        index: index >= 0 ? index : null,
        leftSeq: leftEv?.seq ?? a?.eventSeq ?? targetSeq,
        rightSeq: rightEv?.seq ?? b?.eventSeq ?? targetSeq,
        field: key,
        leftValue: String(x[key]),
        rightValue: String(y[key]),
        reason: `ledger[${i}].${key} differs: ${x[key]} vs ${y[key]}`,
        leftEvent: leftEv,
        rightEvent: rightEv,
      };
    }
    return null;
  };

  const findFirstSummaryDiff = () => {
    for (const key of ['playerSurvival', 'targetSummaries', 'teamShieldRemaining', 'energyByActor', 'permanentLiquidByActor', 'sharedReactorEnergy', 'finalTeamResources'] as const) {
      if (JSON.stringify(left[key]) !== JSON.stringify(right[key])) {
        return { field: key, reason: `summary.${key} differs` };
      }
    }
    return null;
  };

  const timingEqual = left.fingerprint === right.fingerprint && left.events.length === right.events.length;
  if (timingEqual) {
    const ledgerCombatDiff = findFirstLedgerDiff(true);
    if (ledgerCombatDiff) {
      return {
        equal: false,
        leftFingerprint: left.fingerprint,
        rightFingerprint: right.fingerprint,
        firstDiffIndex: ledgerCombatDiff.index,
        firstDiffLeftSeq: ledgerCombatDiff.leftSeq,
        firstDiffRightSeq: ledgerCombatDiff.rightSeq,
        diffKind: 'ledger',
        diffField: ledgerCombatDiff.field,
        leftValue: ledgerCombatDiff.leftValue,
        rightValue: ledgerCombatDiff.rightValue,
        reason: ledgerCombatDiff.reason,
        leftEvent: ledgerCombatDiff.leftEvent,
        rightEvent: ledgerCombatDiff.rightEvent,
      };
    }
    const summaryDiff = findFirstSummaryDiff();
    if (summaryDiff) {
      return {
        equal: false,
        leftFingerprint: left.fingerprint,
        rightFingerprint: right.fingerprint,
        firstDiffIndex: null,
        firstDiffLeftSeq: null,
        firstDiffRightSeq: null,
        diffKind: 'summary',
        diffField: summaryDiff.field,
        reason: summaryDiff.reason,
        leftEvent: null,
        rightEvent: null,
      };
    }
  }
  if (timingEqual && JSON.stringify(left.events) === JSON.stringify(right.events) &&
      JSON.stringify(left.metrics) === JSON.stringify(right.metrics)) {
    return {
      equal: true,
      leftFingerprint: left.fingerprint,
      rightFingerprint: right.fingerprint,
      firstDiffIndex: null,
      firstDiffLeftSeq: null,
      firstDiffRightSeq: null,
      diffKind: 'identical',
      reason: 'identical',
      leftEvent: null,
      rightEvent: null,
    };
  }

  // Compare semantic combat fields first at each event; if only commandId differs, keep scanning
  // to locate the first actual combat divergence so auto-generated command IDs do not mask real diffs (C04).
  const semanticKeys: readonly (keyof SimEvent)[] = [
    'frame',
    'subStep',
    'worldMs',
    'combatMs',
    'actorLocalFrame',
    'kind',
    'actorId',
    'skillId',
    'state',
    'attackId',
    'reasonCode',
    'detail',
    'castId',
    'epoch',
  ];
  let firstCmdIdOnly: { readonly index: number; readonly a: SimEvent; readonly b: SimEvent } | null = null;
  const maxLen = Math.max(left.events.length, right.events.length);
  for (let i = 0; i < maxLen; i++) {
    const a = left.events[i] ?? null;
    const b = right.events[i] ?? null;
    if (!a || !b) {
      if (firstCmdIdOnly) {
        return {
          equal: false,
          leftFingerprint: left.fingerprint,
          rightFingerprint: right.fingerprint,
          firstDiffIndex: firstCmdIdOnly.index,
          firstDiffLeftSeq: firstCmdIdOnly.a.seq,
          firstDiffRightSeq: firstCmdIdOnly.b.seq,
          diffKind: 'event',
          diffField: 'commandId',
          leftValue: String(firstCmdIdOnly.a.commandId),
          rightValue: String(firstCmdIdOnly.b.commandId),
          reason: `event[${firstCmdIdOnly.index}].commandId differs: ${String(firstCmdIdOnly.a.commandId)} vs ${String(firstCmdIdOnly.b.commandId)}`,
          leftEvent: firstCmdIdOnly.a,
          rightEvent: firstCmdIdOnly.b,
          firstCombatDiffIndex: i,
          firstCombatDiffLeftSeq: a?.seq ?? null,
          firstCombatDiffRightSeq: b?.seq ?? null,
          firstCombatDiffKind: 'trace_length',
          firstCombatLeftEvent: a,
          firstCombatRightEvent: b,
        };
      }
      return {
        equal: false,
        leftFingerprint: left.fingerprint,
        rightFingerprint: right.fingerprint,
        firstDiffIndex: i,
        firstDiffLeftSeq: a?.seq ?? null,
        firstDiffRightSeq: b?.seq ?? null,
        diffKind: 'trace_length',
        reason: !a ? 'left_trace_ended_early' : 'right_trace_ended_early',
        leftEvent: a,
        rightEvent: b,
      };
    }
    for (const k of semanticKeys) {
      if (a[k] !== b[k]) {
        if (firstCmdIdOnly) {
          return {
            equal: false,
            leftFingerprint: left.fingerprint,
            rightFingerprint: right.fingerprint,
            firstDiffIndex: firstCmdIdOnly.index,
            firstDiffLeftSeq: firstCmdIdOnly.a.seq,
            firstDiffRightSeq: firstCmdIdOnly.b.seq,
            diffKind: 'event',
            diffField: 'commandId',
            leftValue: String(firstCmdIdOnly.a.commandId),
            rightValue: String(firstCmdIdOnly.b.commandId),
            reason: `event[${firstCmdIdOnly.index}].commandId differs: ${String(firstCmdIdOnly.a.commandId)} vs ${String(firstCmdIdOnly.b.commandId)}`,
            leftEvent: firstCmdIdOnly.a,
            rightEvent: firstCmdIdOnly.b,
            firstCombatDiffIndex: i,
            firstCombatDiffLeftSeq: a.seq,
            firstCombatDiffRightSeq: b.seq,
            firstCombatDiffKind: 'event',
            firstCombatDiffField: String(k),
            firstCombatLeftValue: String(a[k]),
            firstCombatRightValue: String(b[k]),
            firstCombatLeftEvent: a,
            firstCombatRightEvent: b,
          };
        }
        return {
          equal: false,
          leftFingerprint: left.fingerprint,
          rightFingerprint: right.fingerprint,
          firstDiffIndex: i,
          firstDiffLeftSeq: a.seq,
          firstDiffRightSeq: b.seq,
          diffKind: 'event',
          diffField: String(k),
          leftValue: String(a[k]),
          rightValue: String(b[k]),
          reason: `event[${i}].${k} differs: ${String(a[k])} vs ${String(b[k])}`,
          leftEvent: a,
          rightEvent: b,
        };
      }
    }
    if (!firstCmdIdOnly && a.commandId !== b.commandId) {
      firstCmdIdOnly = { index: i, a, b };
    }
  }
  if (firstCmdIdOnly) {
    const combatLedger = findFirstLedgerDiff(true);
    if (combatLedger) {
      return {
        equal: false,
        leftFingerprint: left.fingerprint,
        rightFingerprint: right.fingerprint,
        firstDiffIndex: firstCmdIdOnly.index,
        firstDiffLeftSeq: firstCmdIdOnly.a.seq,
        firstDiffRightSeq: firstCmdIdOnly.b.seq,
        diffKind: 'event',
        diffField: 'commandId',
        leftValue: String(firstCmdIdOnly.a.commandId),
        rightValue: String(firstCmdIdOnly.b.commandId),
        reason: `event[${firstCmdIdOnly.index}].commandId differs: ${String(firstCmdIdOnly.a.commandId)} vs ${String(firstCmdIdOnly.b.commandId)}`,
        leftEvent: firstCmdIdOnly.a,
        rightEvent: firstCmdIdOnly.b,
        firstCombatDiffIndex: combatLedger.index,
        firstCombatDiffLeftSeq: combatLedger.leftSeq,
        firstCombatDiffRightSeq: combatLedger.rightSeq,
        firstCombatDiffKind: 'ledger',
        firstCombatDiffField: combatLedger.field,
        firstCombatLeftValue: combatLedger.leftValue,
        firstCombatRightValue: combatLedger.rightValue,
        firstCombatLeftEvent: combatLedger.leftEvent,
        firstCombatRightEvent: combatLedger.rightEvent,
      };
    }
    const combatSummary = findFirstSummaryDiff();
    return {
      equal: false,
      leftFingerprint: left.fingerprint,
      rightFingerprint: right.fingerprint,
      firstDiffIndex: firstCmdIdOnly.index,
      firstDiffLeftSeq: firstCmdIdOnly.a.seq,
      firstDiffRightSeq: firstCmdIdOnly.b.seq,
      diffKind: 'event',
      diffField: 'commandId',
      leftValue: String(firstCmdIdOnly.a.commandId),
      rightValue: String(firstCmdIdOnly.b.commandId),
      reason: `event[${firstCmdIdOnly.index}].commandId differs: ${String(firstCmdIdOnly.a.commandId)} vs ${String(firstCmdIdOnly.b.commandId)}`,
      leftEvent: firstCmdIdOnly.a,
      rightEvent: firstCmdIdOnly.b,
      firstCombatDiffIndex: null,
      firstCombatDiffLeftSeq: null,
      firstCombatDiffRightSeq: null,
      firstCombatDiffKind: combatSummary ? 'summary' : 'identical',
      ...(combatSummary ? { firstCombatDiffField: combatSummary.field } : {}),
      firstCombatLeftEvent: null,
      firstCombatRightEvent: null,
    };
  }
  return {
    equal: false,
    leftFingerprint: left.fingerprint,
    rightFingerprint: right.fingerprint,
    firstDiffIndex: null,
    firstDiffLeftSeq: null,
    firstDiffRightSeq: null,
    diffKind: 'fingerprint',
    reason: 'fingerprint_mismatch',
    leftEvent: null,
    rightEvent: null,
  };
}

export interface RunSimulationOptions {
  readonly customizers?: CustomizerRegistry;
  /** Set false for fast trace-less Monte Carlo iterations. Defaults to true. */
  readonly collectTrace?: boolean;
  /** Optional explicit crit policy override (used by Monte Carlo runner). */
  readonly critPolicyOverride?: CritPolicy;
  /** Optional explicit RNG seed override. */
  readonly seedOverride?: number;
  /** Skip scenario validation when caller already validated once (e.g. Monte Carlo loop). */
  readonly skipValidation?: boolean;
  /** Pre-built AttributeGraph templates per characterId (cloned per run). */
  readonly precomputedAttrs?: ReadonlyMap<string, AttributeGraph>;
  /** Reusable working AttributeGraph instances reset in-place via copyFrom(precomputedAttrs). */
  readonly reusableWorkingAttrs?: ReadonlyMap<string, AttributeGraph>;
  /** Pre-built BuffDef catalog shared read-only across Monte Carlo runs. */
  readonly precomputedBuffCatalog?: BuffDefCatalog;
  /** Pre-registered AffixVm reused across Monte Carlo runs via resetRunState(). */
  readonly precomputedAffixVm?: AffixVm;
  /** Pre-built DualClockBus reused across Monte Carlo runs via reset(). */
  readonly precomputedBus?: DualClockBus;
  /** Pre-built SPBuffSystem reused across Monte Carlo runs via resetRunState(). */
  readonly precomputedBuffSystem?: SPBuffSystem;
  /** Pre-built SummonPoolManager reused across Monte Carlo runs via reset(). */
  readonly precomputedSummonPool?: SummonPoolManager;
  /** Pre-built ResonanceLedgerManager reused across Monte Carlo runs via reset(). */
  readonly precomputedResonance?: ResonanceLedgerManager;
  /** Pre-hydrated AttackDef cache shared read-only across Monte Carlo / batch runs. */
  readonly precomputedAttackDefCache?: Map<number, AttackDef>;
  /** Pre-sorted switch commands shared read-only across Monte Carlo runs of the same scenario. */
  readonly precomputedSwitches?: readonly NonNullable<CombatScenario['switchCommands']>[number][];
  /** Pre-partitioned world/relative commands per actorId for Monte Carlo reuse. */
  readonly precomputedCmdsByActor?: ReadonlyMap<
    string,
    { readonly worldCmds: readonly ScenarioCommand[]; readonly relCmds: readonly ScenarioCommand[] }
  >;
  /**
   * Internal MC fast-teardown flag: skips building unreached commandOutcomes,
   * resonance summary, and enemy poise/counterattack snapshots when caller only reads `metrics`.
   */
  readonly minimalMetricsOnly?: boolean;
  /** Phase B4: Seed end-of-loop carry-over state for repeatable cycle verification (undefined on normal/MC runs). */
  readonly initialCarryOver?: SimCarryOverState;
  /** Phase B4: Collect end-of-loop carry-over state (default false; zero cost on normal/MC runs). */
  readonly collectCarryOver?: boolean;
  /** Phase B2: Early-exit live legal-action probe at target worldMs for target characterId. */
  readonly probeAtWorldMs?: {
    readonly worldMs: number;
    readonly characterId: string;
  };
  /**
   * Internal persistent-closure Monte Carlo batch hook (M5b): runs `[startIndex, endIndex)`
   * seeds inside a single `runSimulation` closure invocation, eliminating per-iteration
   * closure/Map/Context allocation and V8 compiler churn while preserving 100% bit-identity.
   */
  readonly mcBatch?: {
    readonly seeds: Uint32Array;
    readonly startIndex: number;
    readonly endIndex: number;
    readonly firstBreakMs?: Float64Array;
    readonly damages: Float64Array;
    readonly dpsValues: Float64Array;
  };
}

function resolveSkillLevelByType(
  skillLevels: Readonly<Record<string, number>>,
  skillType: string,
): number {
  const norm = normalizeSkillTypeAlias(skillType);
  if (norm === 'BasicAttack' || norm === 'ChargeAttack') {
    return Math.max(1, skillLevels['basic'] ?? skillLevels['BasicAttack'] ?? 1);
  }
  if (norm === 'SelfSkill') {
    return Math.max(1, skillLevels['skill'] ?? skillLevels['SelfSkill'] ?? 1);
  }
  if (norm === 'Ultimate') {
    return Math.max(1, skillLevels['ult'] ?? skillLevels['Ultimate'] ?? 1);
  }
  if (norm === 'ChainSkill') {
    return Math.max(1, skillLevels['chain'] ?? skillLevels['ChainSkill'] ?? 1);
  }
  return Math.max(1, skillLevels['basic'] ?? 1);
}

function resolveSkillLevel(
  skillLevels: Readonly<Record<string, number>>,
  attackDef: AttackDef,
): number {
  return resolveSkillLevelByType(skillLevels, attackDef.skillType);
}

function collectDmgAddBonusRatio(
  attacker: AttributeGraph,
  skillType: string,
  element: string,
  hitOverride?: ActiveHitSnapshotOverride,
): number {
  const bpDelta = hitOverride?.attackerBpDelta;
  let totalBp = attacker.getRateBp('ATK_Damage_Add_Rate') + (bpDelta?.['ATK_Damage_Add_Rate'] ?? 0);
  const skillKeys = getSkillAttrKeys(skillType);
  if (skillKeys !== null && skillKeys.dmgAdd) {
    totalBp += attacker.getRateBp(skillKeys.dmgAdd) + (bpDelta?.[skillKeys.dmgAdd] ?? 0);
  }
  const elemKeys = getElemAttrKeys(element);
  if (elemKeys !== null) {
    totalBp += attacker.getRateBp(elemKeys.dmgAdd) + (bpDelta?.[elemKeys.dmgAdd] ?? 0);
  }
  return totalBp / 10_000;
}

function resolveRosterAffixIds(
  member: CombatScenario['roster'][number],
  shard: CharacterCombatShard,
  pack: LoadedCombatPack,
  reactor?: CombatScenario['reactor'],
  environment?: CombatScenario['environment'],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (id: string): void => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (!member.disableDefaultAffixes) {
    const hasStructuredSources =
      shard.innateAffixIds !== undefined ||
      shard.passiveAffixIds !== undefined ||
      shard.constellationTiers !== undefined;
    if (hasStructuredSources) {
      const allowedCharAffixes = new Set<string>();
      for (const axId of shard.innateAffixIds ?? []) allowedCharAffixes.add(axId);
      if (member.passiveUnlocked !== false) {
        for (const axId of shard.passiveAffixIds ?? []) allowedCharAffixes.add(axId);
      }
      for (const tierDef of shard.constellationTiers ?? []) {
        if (tierDef.tier <= member.constellation) {
          for (const axId of tierDef.affixIds ?? []) allowedCharAffixes.add(axId);
        }
      }
      // Preserve canonical shard.affixIds registration order for deterministic trace identity
      for (const axId of shard.affixIds) {
        if (allowedCharAffixes.has(axId)) add(axId);
      }
      for (const axId of allowedCharAffixes) add(axId);
    } else {
      const constPrefix = `5${member.characterId}`;
      for (const axId of shard.affixIds) {
        if (axId.startsWith(constPrefix) && axId.length === constPrefix.length + 1) {
          const tier = Number(axId.slice(-1));
          if (Number.isInteger(tier) && tier >= 1 && tier <= 6) {
            if (tier <= member.constellation) add(axId);
            continue;
          }
        }
        add(axId);
      }
    }
    if (member.motive) {
      const mDef = pack.core.motives[String(member.motive.motiveId)];
      const maxRef = mDef?.maxRefineLevel ?? 5;
      const effRef = Math.min(Math.max(1, Math.trunc(member.motive.refineLevel)), maxRef);
      const mAffixes = mDef?.affixByRefine?.[String(effRef)] ?? [];
      for (const axId of mAffixes) add(axId);
    }
  }
  if (member.equipment) {
    const eqRes = resolveEquipmentLoadout(member.equipment, pack.core.equipment);
    for (const axId of eqRes.affixIds) add(axId);
  }
  // M3c optional Liquid Silver Reactor catalysts (opt-in via scenario.reactor.enabled)
  if (reactor?.enabled && pack.core.reactor) {
    const catIds = reactor.equippedByCharacter?.[member.characterId] ?? [];
    for (let i = 0; i < catIds.length; i++) {
      const catDef = pack.core.reactor.catalysts[String(catIds[i]!)];
      if (!catDef) continue;
      for (const axId of catDef.affixIds) add(axId);
    }
  }
  if (member.affixIds) {
    for (const axId of member.affixIds) add(axId);
  }
  if (environment?.roomAffixId && pack.affixIr.affixes[environment.roomAffixId]) {
    add(environment.roomAffixId);
  }
  return out;
}

function resolveSourceAttrValue(
  sourceAttr: string,
  attacker: AttributeGraph,
  targetSurvival: TargetSurvivalState,
): number {
  switch (sourceAttr) {
    case 'Causer_MAXHP':
    case 'Owner_MAXHP':
      return attacker.getCombatFloat('MAXHP');
    case 'Causer_DEF':
    case 'Owner_DEF':
      return attacker.getCombatFloat('DEF');
    case 'Target_MAXHP':
      return targetSurvival.maxHp;
    case 'Causer_ATK':
    case 'Owner_ATK':
    default:
      return attacker.getCombatFloat('ATK');
  }
}

/**
 * A03: Dispatches enemy incoming attack source attribute by attacker/target and `sourceAttr`.
 * Ensures percentage True Damage (e.g. 70101 3391 3% / 3392 5% Target_MAXHP) reads front
 * actor max HP rather than hardcoded enemy ATK.
 */
function resolveEnemyIncomingSourceValue(
  sourceAttr: string | undefined,
  enemyAtk: number,
  enemyMaxHp: number,
  enemyDef: number,
  targetActor: ActorRuntime,
): number {
  switch (sourceAttr) {
    case 'Target_MAXHP':
      return targetActor.survival.maxHp;
    case 'Target_ATK':
      return targetActor.attrs.getCombatFloat('ATK');
    case 'Target_DEF':
      return targetActor.attrs.getCombatFloat('DEF');
    case 'Causer_MAXHP':
    case 'Owner_MAXHP':
      return enemyMaxHp;
    case 'Causer_DEF':
    case 'Owner_DEF':
      return enemyDef;
    case 'Causer_ATK':
    case 'Owner_ATK':
    default:
      return enemyAtk;
  }
}

function roundHud2(val: number): number {
  return Math.round(val * 100) / 100;
}

function makeHudGauge(
  key: string,
  displayMode: HudResourceDisplayMode,
  rawCurrent: number,
  opts?: {
    readonly scale?: number;
    readonly displayMax?: number;
    readonly rawMax?: number;
    readonly unit?: string;
    readonly thresholds?: readonly number[];
    readonly isInternal?: boolean;
    readonly rawKey?: string;
  },
): HudActorResourceGauge {
  const safeRaw = Number.isFinite(rawCurrent) ? (rawCurrent > 0 ? rawCurrent : 0) : 0;
  let scaled = opts?.scale !== undefined ? safeRaw * opts.scale : safeRaw;
  let maxVal: number | undefined;
  if (opts?.displayMax !== undefined && Number.isFinite(opts.displayMax) && opts.displayMax > 0) {
    maxVal = roundHud2(opts.displayMax);
    if (scaled < 0) scaled = 0;
    else if (scaled > maxVal) scaled = maxVal;
  }
  const out: {
    key: string;
    current: number;
    max?: number;
    displayMode: HudResourceDisplayMode;
    unit?: string;
    thresholds?: readonly number[];
    isInternal?: boolean;
    rawKey?: string;
    rawCurrent: number;
    rawMax?: number;
  } = {
    key,
    current: roundHud2(scaled),
    displayMode,
    rawCurrent: roundHud2(safeRaw),
  };
  if (maxVal !== undefined) out.max = maxVal;
  if (opts?.unit) out.unit = opts.unit;
  if (opts?.thresholds) out.thresholds = opts.thresholds;
  if (opts?.isInternal) out.isInternal = true;
  if (opts?.rawKey) out.rawKey = opts.rawKey;
  if (opts?.rawMax !== undefined && Number.isFinite(opts.rawMax) && opts.rawMax > 0) {
    out.rawMax = roundHud2(opts.rawMax);
  }
  return out;
}

function numSnap(snap: Readonly<Record<string, unknown>> | undefined, prop: string): number {
  const v = snap?.[prop];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/**
 * Phase V2.1: Authoritative 21-character HUD exclusive resource extractor (strictly trace-only).
 * Routes explicitly by `characterId` across customizer snapshots, `AffixVm` depots, `teamResources`,
 * and target buffs, outputting player-facing official scales alongside raw engine telemetry.
 */
function extractActorHudResources(
  actor: ActorRuntime,
  primaryTarget: TargetRuntime,
  teamResources: Readonly<Record<string, number>>,
  affixVm: AffixVm,
  buffs: SPBuffSystem,
): HudActorResourceGauge[] {
  const cid = actor.characterId;
  const snap = actor.customizer?.getSnapshot?.();
  const depotVal = (depotId: number, prefer: 'energy' | 'count' | 'max' = 'max'): number => {
    const st = affixVm.getDepotState(cid, depotId);
    if (prefer === 'energy') return st.energy;
    if (prefer === 'count') return st.count;
    return Math.max(st.energy, st.count);
  };

  switch (cid) {
    case '1001': // Munin / 雾宁
    case '1002': // Hugin / 海基
      return [
        makeHudGauge('ammo', 'pips', depotVal(102, 'max'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:102',
        }),
        makeHudGauge('gravity_overdrive', 'bar', depotVal(101, 'energy'), {
          scale: 5,
          displayMax: 100,
          rawMax: 20,
          rawKey: 'depot:101',
        }),
      ];

    case '1003': // Firtho / 法索
      return [
        makeHudGauge('special_serum', 'bar', depotVal(101, 'energy'), {
          scale: 0.1,
          displayMax: 18,
          rawMax: 180,
          rawKey: 'depot:101',
        }),
        makeHudGauge('depot_window', 'bar', numSnap(snap, 'depot100Count'), {
          displayMax: 10,
          rawMax: 10,
          isInternal: true,
          rawKey: 'depot:100',
        }),
      ];

    case '1004': { // Alf / 阿芙
      const ultFuel = numSnap(snap, 'ultDepotEnergy');
      const ultActive = actor.activeCast?.skillId === '10043001' || ultFuel < 3.99;
      return [
        makeHudGauge('special_ammo', 'pips', numSnap(snap, 'mainDepotCount'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:4001',
        }),
        makeHudGauge('reserve_ammo', 'pips', numSnap(snap, 'subDepotCount'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:4002',
        }),
        makeHudGauge('flame_fuel', 'bar', ultFuel, {
          displayMax: 4,
          rawMax: 4,
          isInternal: !ultActive,
          rawKey: 'depot:10044002',
        }),
      ];
    }

    case '1005': // Grimm / 格林
      return [
        makeHudGauge('first_hand_intel', 'bar', numSnap(snap, 'intelDepotEnergy'), {
          displayMax: 60,
          rawMax: 60,
          rawKey: 'depot:10054001',
        }),
        makeHudGauge('camera_batteries', 'pips', numSnap(snap, 'batteryDepotEnergy'), {
          scale: 0.1,
          displayMax: 3,
          rawMax: 30,
          rawKey: 'depot:10054002',
        }),
        makeHudGauge('derive_energy', 'bar', numSnap(snap, 'deriveDepotEnergy'), {
          displayMax: 10,
          rawMax: 10,
          isInternal: true,
          rawKey: 'depot:10053001',
        }),
      ];

    case '1006': // Lorin / 劳伦
      return [
        makeHudGauge('street_smarts', 'bar', numSnap(snap, 'gauntletDepotEnergy'), {
          displayMax: 60,
          rawMax: 60,
          rawKey: 'depot:10062002',
        }),
        makeHudGauge('combat_instinct', 'pips', depotVal(10062004, 'energy'), {
          scale: 1 / 3,
          displayMax: 2,
          rawMax: 6,
          rawKey: 'depot:10062004',
        }),
      ];

    case '1007': // Argos / 尔阁
      return [
        makeHudGauge('champagne_bubbles', 'pips', numSnap(snap, 'foamDepotEnergy'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:10072001',
        }),
      ];

    case '1008': // Bentham / 边沁 (10084001 = Funds 0..80, 10082001 = Liquid Assets 0..6)
      return [
        makeHudGauge('funds', 'bar', numSnap(snap, 'flowDepotCount'), {
          scale: 40,
          displayMax: 80,
          rawMax: 2,
          thresholds: [40],
          rawKey: 'depot:10084001',
        }),
        makeHudGauge('liquid_assets', 'pips', numSnap(snap, 'fundDepotCount'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:10082001',
        }),
      ];

    case '1009': { // Captain Kaboom / 咯噔队长
      const pEnergy = depotVal(10091002, 'energy');
      const teamMag = teamResources['Depot10091002'];
      const useTeamMag = pEnergy <= 0 && typeof teamMag === 'number' && Number.isFinite(teamMag);
      const curState = affixVm.getDepotState(cid, 10091001);
      const curVal = curState.energy > 0 ? curState.energy : curState.count * 60;
      return [
        useTeamMag
          ? makeHudGauge('pressure', 'bar', teamMag, {
              scale: 30,
              displayMax: 90,
              rawMax: 3,
              rawKey: 'Depot10091002',
            })
          : makeHudGauge('pressure', 'bar', pEnergy, {
              scale: 3,
              displayMax: 90,
              rawMax: 30,
              rawKey: 'depot:10091002',
            }),
        makeHudGauge('max_current', 'bar', curVal, {
          displayMax: 60,
          rawMax: 60,
          rawKey: 'depot:10091001',
        }),
      ];
    }

    case '1010': // Skink / 蓝舌
      return [
        makeHudGauge('short_darts', 'pips', depotVal(1001, 'max'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:1001',
        }),
      ];

    case '1011': // Cordelia / 考狄莱
      return [
        makeHudGauge('chainsaw_speed', 'bar', numSnap(snap, 'rpmDepotEnergy'), {
          displayMax: 120,
          rawMax: 120,
          thresholds: [40, 80],
          rawKey: 'depot:100',
        }),
      ];

    case '1013': // Susan / 梭闪
      return [
        makeHudGauge('single_delivery', 'pips', depotVal(10133001, 'max'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:10133001',
        }),
        makeHudGauge('multi_delivery', 'pips', depotVal(10133002, 'max'), {
          displayMax: 2,
          rawMax: 2,
          rawKey: 'depot:10133002',
        }),
        makeHudGauge('joint_delivery', 'pips', depotVal(10133003, 'max'), {
          displayMax: 1,
          rawMax: 1,
          rawKey: 'depot:10133003',
        }),
      ];

    case '1014': // Feys / 菲斯
      return [
        makeHudGauge('languor', 'bar', numSnap(snap, 'languorDepotEnergy'), {
          displayMax: 120,
          rawMax: 120,
          rawKey: 'depot:101401',
        }),
        makeHudGauge('snooze', 'bar', numSnap(snap, 'napDepotEnergy'), {
          displayMax: 120,
          rawMax: 120,
          rawKey: 'depot:101403',
        }),
      ];

    case '1016': // Gucia / 古科
      return [
        makeHudGauge('working_hypothesis', 'bar', numSnap(snap, 'basicDepotEnergy'), {
          displayMax: 300,
          rawMax: 300,
          rawKey: 'depot:101',
        }),
        makeHudGauge('intellectual_zeal', 'bar', numSnap(snap, 'regainDepotAEnergy'), {
          displayMax: 300,
          rawMax: 300,
          rawKey: 'depot:1',
        }),
        makeHudGauge('research_findings', 'bar', numSnap(snap, 'regainDepotBEnergy'), {
          displayMax: 300,
          rawMax: 300,
          rawKey: 'depot:102',
        }),
      ];

    case '1501': { // Ashley / 厄什栗
      const timerVal = numSnap(snap, 'flareTimerEnergy');
      const inTrans = Boolean(snap?.['inTransformation']) || timerVal > 0.001;
      return [
        makeHudGauge('vengeful_flame', 'bar', numSnap(snap, 'vengeanceDepotEnergy'), {
          displayMax: 80,
          rawMax: 80,
          rawKey: 'depot:15014101',
        }),
        makeHudGauge('overheat', 'bar', numSnap(snap, 'heatDepotEnergy'), {
          displayMax: 120,
          rawMax: 120,
          thresholds: [60],
          rawKey: 'depot:15014102',
        }),
        makeHudGauge('blazing_ash', 'bar', numSnap(snap, 'flareSkillDepotEnergy'), {
          displayMax: 102,
          rawMax: 102,
          rawKey: 'depot:15014201',
        }),
        makeHudGauge('quenched_timer', 'timer', timerVal, {
          displayMax: 12,
          rawMax: 12,
          unit: 's',
          isInternal: !inTrans,
          rawKey: 'depot:3001',
        }),
        makeHudGauge('flare_pause_lock', 'bar', numSnap(snap, 'flarePauseLockEnergy'), {
          displayMax: 1,
          rawMax: 1,
          isInternal: true,
          rawKey: 'depot:3002',
        }),
      ];
    }

    case '1502': { // Gratia / 库拉蒂 (selfSkillEnergy real cap is 100, NOT depot ID 999)
      const shieldMax = numSnap(snap, 'shieldDepotMax');
      return [
        makeHudGauge('frostshield', 'bar', numSnap(snap, 'shieldDepotCurrent'), {
          ...(shieldMax > 0 ? { displayMax: shieldMax, rawMax: shieldMax } : {}),
          rawKey: 'depot:202',
        }),
        makeHudGauge('muscle_memory', 'bar', numSnap(snap, 'selfSkillEnergy'), {
          displayMax: 100,
          rawMax: 100,
          rawKey: 'depot:999',
        }),
        makeHudGauge('stalwart_fury', 'bar', numSnap(snap, 'blockCounterEnergy'), {
          displayMax: 100,
          rawMax: 100,
          rawKey: 'depot:100',
        }),
      ];
    }

    case '1503': // Rex / 雷可司
      return [
        makeHudGauge('rage', 'bar', numSnap(snap, 'rageDepotCount'), {
          scale: 60,
          displayMax: 120,
          rawMax: 2,
          thresholds: [60],
          rawKey: 'depot:4001',
        }),
        makeHudGauge('volt_charge', 'pips', numSnap(snap, 'voltDepotCount'), {
          displayMax: 1,
          rawMax: 1,
          rawKey: 'depot:4002',
        }),
      ];

    case '1504': // Red Rose / 红蔷薇
      return [
        makeHudGauge('rose_petals', 'pips', numSnap(snap, 'petalDepotEnergy'), {
          displayMax: 6,
          rawMax: 6,
          rawKey: 'depot:15042001',
        }),
        makeHudGauge('bright_rhythm', 'timer', numSnap(snap, 'rhythmDepotEnergy'), {
          displayMax: 10,
          rawMax: 10,
          unit: 's',
          rawKey: 'depot:101',
        }),
      ];

    case '1505': // Cynthia II / 馨西亚二世 (candy 0..200 -> Sweetness 0..100; 107 is internal QTE dial)
      return [
        makeHudGauge('sweetness', 'bar', numSnap(snap, 'candyDepotEnergy'), {
          scale: 0.5,
          displayMax: 100,
          rawMax: 200,
          rawKey: 'depot:101',
        }),
        makeHudGauge('fluffiness', 'bar', numSnap(snap, 'comboDepotEnergy'), {
          displayMax: 100,
          rawMax: 100,
          rawKey: 'depot:106',
        }),
        makeHudGauge('qte_dial', 'bar', numSnap(snap, 'rhythmDepotEnergy'), {
          displayMax: 100,
          rawMax: 100,
          isInternal: true,
          rawKey: 'depot:107',
        }),
      ];

    case '1507': // Morgane / 摩戈
      return [
        makeHudGauge('thoughts', 'bar', numSnap(snap, 'thoughtDepotEnergy'), {
          displayMax: 150,
          rawMax: 150,
          rawKey: 'depot:1',
        }),
        makeHudGauge('torment', 'pips', buffs.getBuffStacks(primaryTarget.targetId, 150701), {
          displayMax: 10,
          rawMax: 10,
          rawKey: 'targetBuff:150701',
        }),
      ];

    case '1509': // Tinsley / 汀思黎
      return [
        makeHudGauge('triple_steel_shot', 'pips', numSnap(snap, 'ammoDepotCount'), {
          displayMax: 3,
          rawMax: 3,
          rawKey: 'depot:1',
        }),
        makeHudGauge('piercing_gaze', 'bar', numSnap(snap, 'plantedNailsTotal'), {
          displayMax: 20,
          rawMax: 20,
          thresholds: [12],
          rawKey: 'plantedNails',
        }),
      ];

    default:
      return [];
  }
}

function buildHudKeyframeSnapshot(
  worldMs: number,
  combatMs: number,
  frontActorId: string,
  switchCdActive: boolean,
  switchCdTotalSec: number,
  switchCdElapsedSec: number,
  teamResources: Readonly<Record<string, number>>,
  maxTeamStamina: number,
  reactorMode: ReactorMode,
  sharedReactorEnergy: number,
  enemyId: string,
  primaryTarget: TargetRuntime,
  actorList: readonly ActorRuntime[],
  buffs: SPBuffSystem,
  resonance: ResonanceLedgerManager,
  affixVm: AffixVm,
): HudKeyframeSnapshot {
  const poiseSnap = primaryTarget.poise;
  const actorSnaps: Record<string, HudActorSnapshot> = {};
  for (let ai = 0; ai < actorList.length; ai++) {
    const a = actorList[ai]!;
    const activeBuffList = buffs.getActiveBuffs(a.characterId);
    const buffIdSet: number[] = [];
    const activeBuffs: { buffId: number; stacks: number; remainingSec: number }[] = [];
    for (let bi = 0; bi < activeBuffList.length; bi++) {
      const inst = activeBuffList[bi]!;
      const bid = inst.buffId;
      const rem = Number.isFinite(inst.remainingSec) ? roundHud2(Math.max(0, inst.remainingSec)) : -1;
      const existingIdx = buffIdSet.indexOf(bid);
      if (existingIdx < 0) {
        buffIdSet.push(bid);
        activeBuffs.push({ buffId: bid, stacks: inst.stacks, remainingSec: rem });
      } else {
        const prev = activeBuffs[existingIdx]!;
        if (inst.stacks > prev.stacks) prev.stacks = inst.stacks;
        prev.remainingSec = prev.remainingSec < 0 || rem < 0 ? -1 : Math.max(prev.remainingSec, rem);
      }
    }
    actorSnaps[a.characterId] = {
      characterId: a.characterId,
      permanentLiquid: Math.round(a.permanentLiquid * 100) / 100,
      permanentLiquidMax: a.shard.permanentLiquidMax,
      ultimateCostLiquid: a.shard.ultimateCostLiquid ?? a.shard.permanentLiquidMax,
      personalReactor: Math.round(a.energy * 100) / 100,
      activeBuffIds: buffIdSet,
      activeBuffs,
      ammo: extractActorHudResources(a, primaryTarget, teamResources, affixVm, buffs),
      activeSkillId: a.activeCast?.skillId ?? null,
    };
  }
  const switchRemMs = switchCdActive
    ? Math.max(0, Math.round((switchCdTotalSec - switchCdElapsedSec) * 1000))
    : 0;
  const weakRemMs = poiseSnap.stunned
    ? Math.max(0, Math.round(poiseSnap.getSnapshot().weakRemainingMs))
    : 0;
  return {
    worldMs: Math.round(worldMs * 100) / 100,
    combatMs: Math.round(combatMs * 100) / 100,
    activeCharacterId: frontActorId,
    switchCdRemainingMs: switchRemMs,
    teamStamina: Math.round((teamResources['TeamStamina'] ?? 0) * 10) / 10,
    maxTeamStamina,
    ...(reactorMode === REACTOR_MODE.SharedHilbert
      ? {
          sharedReactorEnergy: Math.round(sharedReactorEnergy * 100) / 100,
          sharedReactorTier: getReactorTier(sharedReactorEnergy),
        }
      : {}),
    enemy: {
      enemyId,
      hp: Math.round(primaryTarget.survival.currentHp),
      maxHp: Math.round(primaryTarget.survival.maxHp),
      isDead: primaryTarget.isDead,
      stun: Math.round(poiseSnap.stunValue * 10) / 10,
      maxStun: Math.round(poiseSnap.maxStun * 10) / 10,
      isWeak: poiseSnap.stunned,
      weakRemainingMs: weakRemMs,
      canExecute: poiseSnap.stunned && !primaryTarget.isDead,
      resonanceGauges: resonance.getTargetGaugesSnapshot(primaryTarget.targetId),
    },
    actors: actorSnaps,
  };
}

function computeActionProbeSnapshot(
  targetCharacterId: string,
  probeWorldMs: number,
  scenario: CombatScenario,
  actors: ReadonlyMap<string, ActorRuntime>,
  actorList: readonly ActorRuntime[],
  frontActorId: string,
  switchCdActive: boolean,
  switchCdTotalSec: number,
  switchCdElapsedSec: number,
  teamResources: Readonly<Record<string, number>>,
  primaryTarget: TargetRuntime,
  resourcePolicy: ResourcePolicy,
  reactorMode: ReactorMode,
  sharedReactorEnergy: number,
): ActionProbeResult {
  const targetActor = actors.get(targetCharacterId) ?? actorList[0]!;
  const frontActor = actors.get(frontActorId) ?? actorList[0]!;
  const needsSwitch = targetActor.characterId !== frontActor.characterId;

  let switchAvailable = !needsSwitch;
  let switchBlockedReason: string | null = null;
  let suggestedSwitchMs = Math.round(probeWorldMs);
  let coaxialFreeChain = false;
  let coaxialFreeStamina = false;

  if (needsSwitch) {
    const prevCast = frontActor.activeCast;
    const prevFrame = prevCast
      ? localTimeToFrame(prevCast.timeF64[0]!, frontActor.shard.fps)
      : -1;
    if (switchCdActive) {
      switchAvailable = false;
      switchBlockedReason = GATE_REJECTION.SwitchCooldownActive;
      const remMs = Math.max(1, Math.ceil((switchCdTotalSec - switchCdElapsedSec) * 1000));
      suggestedSwitchMs = Math.min(scenario.durationMs, Math.round(probeWorldMs + remMs));
    } else if (prevCast && isFrameInRanges(prevFrame, prevCast.stateDef.cancelGates?.unSwitchable)) {
      switchAvailable = false;
      switchBlockedReason = 'SWITCH_BLOCKED_UNSWITCHABLE';
      const unsw = prevCast.stateDef.cancelGates?.unSwitchable ?? [];
      let endF = prevFrame + 1;
      for (let i = 0; i < unsw.length; i++) {
        const [sf, ef] = unsw[i]!;
        if (prevFrame >= sf && prevFrame < ef) {
          endF = Math.max(endF, ef);
        }
      }
      const waitMs = Math.ceil(((endF - prevFrame) / frontActor.shard.fps) * 1000);
      suggestedSwitchMs = Math.min(scenario.durationMs, Math.round(probeWorldMs + waitMs));
    } else {
      switchAvailable = true;
    }

    if (prevCast) {
      const cws = prevCast.stateDef.cancelGates?.coaxialWindows;
      if (cws) {
        for (let ci = 0; ci < cws.length; ci++) {
          const cw = cws[ci]!;
          const sf = cw.startFrame ?? 0;
          const ef = cw.endFrame ?? prevCast.stateDef.horizon;
          if (prevFrame >= sf && prevFrame < ef) {
            if (cw.continueEnable) coaxialFreeStamina = true;
            if (cw.type === 'FreeChainSkill' || cw.type === 'FreeSupportSkill') {
              coaxialFreeChain = true;
            }
          }
        }
      }
    }
  }

  const activeCast = needsSwitch ? null : targetActor.activeCast;
  const activeLocalFrame = activeCast
    ? localTimeToFrame(activeCast.timeF64[0]!, targetActor.shard.fps)
    : null;
  const activeCtx =
    activeCast && activeLocalFrame !== null
      ? {
          activeSkillId: activeCast.skillId,
          activeState: activeCast.stateDef,
          localFrame: activeLocalFrame,
        }
      : null;

  const shardIdx = getShardLookupIndex(targetActor.shard);
  const seenSkills = new Set<string>();
  const optionsList: ProbedActionOption[] = [];
  let bestChainSkillId: string | null = null;
  let canChainSwitch = false;
  let suggestedParentCmdId: string | null = activeCast ? activeCast.commandId : null;
  let suggestedRelativeFrame: number | null = activeLocalFrame;

  for (let ai = 0; ai < targetActor.shard.actions.length; ai++) {
    const action = targetActor.shard.actions[ai]!;
    const entryState = shardIdx.entryStateBySlug.get(action.slug) ?? action.states[0];
    if (!entryState) continue;
    for (let si = 0; si < action.skillIds.length; si++) {
      const skillId = action.skillIds[si]!;
      if (seenSkills.has(skillId)) continue;
      seenSkills.add(skillId);

      const cmdDef = selectCommandDef(
        targetActor.shard,
        skillId,
        undefined,
        activeCtx?.activeState,
      );
      if (!cmdDef) continue;

      const isChainSkill = action.primarySkillType === 'SkillType_ChainSkill';
      const isUltimate = action.primarySkillType === 'SkillType_Ultimate';
      const isDerivedFinisher = isUltimate && action.ultimateCostExempt === 'derived_finisher';

      let recommendedAnchor: CommandAnchor = {
        type: 'world',
        timeMs: needsSwitch ? suggestedSwitchMs : Math.round(probeWorldMs),
      };
      let earliestLegalMs = needsSwitch ? suggestedSwitchMs : Math.round(probeWorldMs);
      let probeCtx = activeCtx;

      if (!needsSwitch && activeCast && activeLocalFrame !== null) {
        const pairs = activeCast.stateDef.cancelPairs ?? [];
        let foundFrame: number | null = null;
        for (let pi = 0; pi < pairs.length; pi++) {
          const [cIdx, , ranges] = pairs[pi]!;
          if (cIdx !== cmdDef.cmdIndex) continue;
          for (let ri = 0; ri < ranges.length; ri++) {
            const [sf, ef] = ranges[ri]!;
            if (activeLocalFrame >= sf && activeLocalFrame < ef) {
              foundFrame = activeLocalFrame;
              break;
            }
            if (sf > activeLocalFrame && (foundFrame === null || sf < foundFrame)) {
              foundFrame = sf;
            }
          }
          if (foundFrame === activeLocalFrame) break;
        }
        if (foundFrame !== null) {
          recommendedAnchor = {
            type: 'relative',
            afterCmdId: activeCast.commandId,
            localFrame: foundFrame,
          };
          earliestLegalMs = Math.round(
            probeWorldMs + Math.max(0, ((foundFrame - activeLocalFrame) / targetActor.shard.fps) * 1000),
          );
          if (foundFrame > activeLocalFrame) {
            probeCtx = {
              activeSkillId: activeCast.skillId,
              activeState: activeCast.stateDef,
              localFrame: foundFrame,
            };
          }
        } else {
          const remFrames = Math.max(0, activeCast.stateDef.horizon - activeLocalFrame);
          earliestLegalMs = Math.min(
            scenario.durationMs,
            Math.round(probeWorldMs + (remFrames / targetActor.shard.fps) * 1000),
          );
        }
      }

      const allowOffField = Boolean(targetActor.customizer?.canStartSkillOffField?.(skillId));
      const groundExecute = action.primarySkillType === 'SkillType_Execution' && action.slug.includes('stand');
      const probeTags =
        groundExecute && primaryTarget.poise.stunned && cmdDef.needTag
          ? new Set([...targetActor.tags, cmdDef.needTag])
          : needsSwitch && isChainSkill && cmdDef.needTag === 1000 && !targetActor.tags.has(1000)
          ? new Set<number>([...targetActor.tags, 1000])
          : targetActor.tags;
      const gate = evaluateSkillAdmissionGate({
        command: cmdDef,
        actorSpace: targetActor.space,
        actorTags: probeTags,
        teamResources:
          coaxialFreeStamina && cmdDef.resType === 'TeamStamina'
            ? { ...teamResources, TeamStamina: Math.max(teamResources['TeamStamina'] ?? 0, cmdDef.resCount ?? 0) }
            : teamResources,
        cooldowns: targetActor.cooldowns,
        protectState: targetActor.protect,
        active: probeCtx,
        skipDetail: false,
        isFront: true,
        allowOffFieldStart: allowOffField,
      });

      let legal = gate.passed;
      let reasonCode: string | null = gate.code;
      let detail = gate.detail;
      let cooldownRemainingSec: number | undefined;
      let missingResourceAmount: number | undefined;
      let missingResourceKind: ProbedActionOption['missingResourceKind'];

      if (!legal && reasonCode === GATE_REJECTION.CooldownActive) {
        const rem = targetActor.cooldowns.remaining(cmdDef.skillId);
        if (rem > 0) cooldownRemainingSec = Math.round(rem * 100) / 100;
      }
      if (
        !legal &&
        (reasonCode === GATE_REJECTION.ResourceStrictGtFailed ||
          reasonCode === GATE_REJECTION.ResourceGeFailed) &&
        cmdDef.resType
      ) {
        const curRes = teamResources[cmdDef.resType] ?? 0;
        const needRes = cmdDef.resCount ?? 0;
        missingResourceAmount = Math.max(0, Math.round((needRes - curRes) * 100) / 100);
        missingResourceKind = 'TeamStamina';
      }

      if (
        legal &&
        skillId === '15024002' &&
        targetActor.customizer?.isShieldAttackReady &&
        !targetActor.customizer.isShieldAttackReady()
      ) {
        legal = false;
        reasonCode = 'GATE_SHIELD_DEPOT_INSUFFICIENT';
        detail = 'Shield depot below WrapCheckValue (1870)';
        missingResourceKind = 'Depot';
      }

      if (legal && (cmdDef.group === 'execute' || action.primarySkillType === 'SkillType_Execute' || groundExecute)) {
        if (!primaryTarget.poise.stunned) {
          legal = false;
          reasonCode = 'GATE_REQUIRES_ENEMY_WEAK';
          detail = 'Target must be broken / weakened before execution';
        }
      }

      if (legal && isUltimate && resourcePolicy !== RESOURCE_POLICY.FreeSandbox) {
        if (isDerivedFinisher && !targetActor.inTransformation) {
          legal = false;
          reasonCode = GATE_REJECTION.DerivedStateRequired;
          detail = 'Requires active transformation state';
        } else if (!isDerivedFinisher) {
          const ultCost = targetActor.shard.ultimateCostLiquid ?? targetActor.shard.permanentLiquidMax;
          if (ultCost > 0) {
            const ug = checkInclusiveResourceGate(
              'PermanentLiquid',
              ultCost,
              targetActor.permanentLiquid,
              GATE_REJECTION.UltimateLiquidInsufficient,
            );
            if (!ug.passed) {
              legal = false;
              reasonCode = ug.code;
              missingResourceAmount = Math.max(0, Math.round((ultCost - targetActor.permanentLiquid) * 100) / 100);
              missingResourceKind = 'PermanentLiquid';
              detail = `PermanentLiquid ${targetActor.permanentLiquid.toFixed(1)} / ${ultCost}`;
            }
          }
        }
      }

      if (legal && isChainSkill) {
        const isShared = reactorMode === REACTOR_MODE.SharedHilbert;
        const chainCost = isShared
          ? (targetActor.shard.chainCostShared ?? DEFAULT_SHARED_CHAIN_COST)
          : (targetActor.shard.chainCostPersonal ?? DEFAULT_PERSONAL_CHAIN_COST);
        const waived = coaxialFreeChain || targetActor.coaxialFreeChain || resourcePolicy === RESOURCE_POLICY.FreeSandbox;
        if (chainCost > 0 && !waived) {
          const poolBal = isShared ? sharedReactorEnergy : targetActor.energy;
          const cg = checkInclusiveResourceGate(
            isShared ? 'SharedReactorEnergy' : 'PersonalReactorEnergy',
            chainCost,
            poolBal,
            GATE_REJECTION.ReactorEnergyInsufficient,
          );
          if (!cg.passed) {
            legal = false;
            reasonCode = cg.code;
            missingResourceAmount = Math.max(0, Math.round((chainCost - poolBal) * 100) / 100);
            missingResourceKind = 'ReactorEnergy';
            detail = `Reactor ${poolBal.toFixed(1)} / ${chainCost}`;
          }
        }
        if (legal && bestChainSkillId === null) {
          bestChainSkillId = skillId;
          if (needsSwitch) canChainSwitch = true;
        }
      }

      if (isChainSkill && bestChainSkillId === null) {
        bestChainSkillId = skillId;
      }

      optionsList.push({
        skillId,
        actionSlug: action.slug,
        group: cmdDef.group,
        primarySkillType: action.primarySkillType,
        legal,
        isChainSkill,
        isUltimate,
        requiresSwitch: needsSwitch && !allowOffField,
        recommendedAnchor,
        earliestLegalMs,
        reasonCode,
        detail,
        ...(cooldownRemainingSec !== undefined ? { cooldownRemainingSec } : {}),
        ...(missingResourceAmount !== undefined ? { missingResourceAmount } : {}),
        ...(missingResourceKind !== undefined ? { missingResourceKind } : {}),
      });
    }
  }

  if (needsSwitch && bestChainSkillId !== null && !canChainSwitch) {
    if (
      (reactorMode === REACTOR_MODE.SharedHilbert && sharedReactorEnergy >= DEFAULT_SHARED_CHAIN_COST - 1e-6) ||
      frontActor.energy >= REACTOR_MAX_ENERGY - 1e-6 ||
      coaxialFreeChain
    ) {
      canChainSwitch = optionsList.some((o) => o.skillId === bestChainSkillId && o.legal);
    }
  }

  optionsList.sort((a, b) => {
    if (a.legal !== b.legal) return a.legal ? -1 : 1;
    if (a.legal && needsSwitch && a.isChainSkill !== b.isChainSkill) {
      return a.isChainSkill ? -1 : 1;
    }
    if (a.legal && a.recommendedAnchor.type !== b.recommendedAnchor.type) {
      return a.recommendedAnchor.type === 'relative' ? -1 : 1;
    }
    return a.earliestLegalMs - b.earliestLegalMs;
  });

  const firstRel = optionsList.find((o) => o.legal && o.recommendedAnchor.type === 'relative');
  if (firstRel && firstRel.recommendedAnchor.type === 'relative') {
    suggestedParentCmdId = firstRel.recommendedAnchor.afterCmdId;
    suggestedRelativeFrame = firstRel.recommendedAnchor.localFrame;
  }

  return {
    worldMs: Math.round(probeWorldMs * 100) / 100,
    targetCharacterId: targetActor.characterId,
    currentActiveCharacterId: frontActor.characterId,
    needsSwitch,
    switchAvailable,
    switchBlockedReason,
    suggestedSwitchMs,
    frontPersonalReactor: Math.round(frontActor.energy * 100) / 100,
    targetPersonalReactor: Math.round(targetActor.energy * 100) / 100,
    ...(reactorMode === REACTOR_MODE.SharedHilbert
      ? { sharedReactorEnergy: Math.round(sharedReactorEnergy * 100) / 100 }
      : {}),
    coaxialFreeChain,
    coaxialFreeStamina,
    canChainSwitch,
    chainSkillId: bestChainSkillId,
    suggestedParentCmdId,
    suggestedRelativeFrame,
    actions: optionsList,
  };
}

/**
 * Execute a deterministic combat simulation run (P1 actions/clocks + P2 attributes/damage/survival).
 */
export function runSimulation(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  options?: RunSimulationOptions,
): SimRunResult {
  const collectTrace = options?.collectTrace ?? true;
  const minimalMetricsOnly = Boolean(options?.minimalMetricsOnly && !collectTrace);
  const report = options?.skipValidation
    ? { ok: true, issues: [] as readonly ValidationIssue[] }
    : validateScenario(scenario, pack);
  if (!report.ok) {
    return {
      status: 'invalid_scenario',
      packHash: pack.manifest.packHash,
      clockMode: scenario?.clockMode ?? 'engine_tick',
      fps: scenario?.fps ?? 60,
      fingerprint: '0000000000000000',
      issues: report.issues,
      actorPanels: {},
      metrics: {
        totalFrames: 0,
        finalWorldMs: 0,
        finalCombatMs: 0,
        totalEvents: 0,
        acceptedCommands: 0,
        rejectedCommands: 0,
        totalHits: 0,
        critHits: 0,
        nonCritHits: 0,
        totalDamageRaw: 0,
        totalPopupDamage: 0,
        totalActualHpLoss: 0,
        totalShieldAbsorbed: 0,
        dps: 0,
        hitStopCount: 0,
        totalActorTimeLostToHitStopMs: 0,
        totalEffectiveHeal: 0,
        totalOverheal: 0,
        skippedCommands: 0,
        unreachedCommands: 0,
      },
      commandOutcomes: {},
      damageLedger: [],
      buffCoverage: [],
      blackboards: {},
      enemyState: {
        enemyId: scenario?.enemy?.enemyId ?? '',
        scenarioKey: scenario?.enemy?.scenarioKey ?? '',
        attackIntervalSec: 0,
        poise: {
          maxStun: 0,
          currentStun: 0,
          isWeak: false,
          poisePhase: 'normal',
          weakRemainingMs: 0,
          stunTimeMs: 0,
          staticWeakenDurationMs: 0,
          chainStaticWeaken: false,
          enableWeakExtension: false,
          weakExtensionBudgetMs: 0,
          weakExtensionUsedMs: 0,
          weakExtendBlockedByCapCount: 0,
          weakExtendBlockedByBudgetCount: 0,
          weakEnterCount: 0,
          weakExtendedTotalMs: 0,
          currentStagger: 0,
          staggerTriggerCount: 0,
          nextStaggerNodeIndex: 1,
          triggeredStaggerNodes: 0,
          deferredStaggerTriggers: 0,
          pendingStaggerNodeCount: 0,
          stunChannelMode: 'both',
        },
        counterattack: {
          max: 0,
          currentValue: 0,
          blackboardIsFull: false,
          timeSinceLastHitSec: 0,
          timeSinceLastCounterSec: 0,
          currentMultiplier: 1,
          canAddValue: true,
          recoveryPaused: false,
        },
        enemyCastCount: 0,
        warningCount: 0,
        enemyHitCount: 0,
        vulnerableWindowCount: 0,
        clashParryCount: 0,
        activeTenacity: 0,
      },
      resonance: {
        overflowPolicy: scenario?.resonanceOverflowPolicy ?? RESONANCE_OVERFLOW_POLICY.TriggerOwner,
        blackIronTickRoutePolicy:
          scenario?.blackIronTickRoutePolicy ?? BLACK_IRON_TICK_ROUTE_POLICY.TableDefault,
        scaleRounding: scenario?.resonanceScaleRounding ?? RESONANCE_SCALE_ROUNDING.Round4,
        runtimePendingTag: '[Runtime-Pending]',
        totalProcs: 0,
        totalStrikes: 0,
        totalResonanceCrits: 0,
        totalResonanceRawDamage: 0,
        totalResonancePopupDamage: 0,
        procsByElement: {},
        procsByOwner: {},
        procs: [],
        remainingGauges: [],
      },
      targetSummaries: [],
      summonStats: {
        totalSpawned: 0,
        totalTicks: 0,
        totalDespawned: 0,
        totalReplaced: 0,
        totalIgnored: 0,
        peakActive: 0,
        activeAtEnd: 0,
      },
      playerSurvival: {},
      teamShieldRemaining: 0,
      customizerSnapshots: {},
      finalTeamResources: {},
      events: [],
    };
  }
  let hasAnyRelativeCmds = false;
  for (let i = 0; i < scenario.commands.length; i++) {
    if (scenario.commands[i]!.anchor.type === 'relative') {
      hasAnyRelativeCmds = true;
      break;
    }
  }
  const skipOutcomeRecords = minimalMetricsOnly && !hasAnyRelativeCmds;

  let customizers = options?.customizers;
  if (!customizers) {
    const customizerParamsByChar: Record<string, Readonly<Record<string, unknown>>> = {};
    for (const [cid, shard] of Object.entries(pack.chars)) {
      customizerParamsByChar[cid] = shard.customizerParams;
    }
    customizers = createDefaultCustomizerRegistry(customizerParamsByChar);
  }
  customizers.resetAll();

  const bus = options?.precomputedBus
    ? (options.precomputedBus.reset(), options.precomputedBus)
    : new DualClockBus({
        mode: scenario.clockMode,
        fps: scenario.fps,
        maxSubSteps: SKILL_RUNTIME_DEFAULTS.maxSubSteps,
      });

  const critPolicy: CritPolicy =
    options?.critPolicyOverride ??
    scenario.critPolicy ??
    (scenario.rngMode === RNG_MODE.Deterministic ? CRIT_POLICY.ForcedNonCrit : CRIT_POLICY.Roll);
  const mcBatch = !collectTrace ? options?.mcBatch : undefined;
  const initialSeed =
    mcBatch && mcBatch.startIndex < mcBatch.endIndex
      ? mcBatch.seeds[mcBatch.startIndex]!
      : (options?.seedOverride ?? scenario.seed);
  const rng = new SplitMix64(initialSeed);
  const resonanceRng = new SplitMix64(BigInt(initialSeed) ^ 0x524553n);
  const affixRng = new SplitMix64(BigInt(initialSeed) ^ 0x414646n);

  const teamResources: Record<string, number> = {
    TeamStamina: 100,
    ...(scenario.initialTeamResources ?? {}),
  };
  const maxTeamStamina = scenario.maxTeamStamina ?? 100;
  const staminaRegenPerSec = scenario.staminaRegenPerSec ?? 0;

  const playerTeamShields: ShieldInstance[] = [];
  const actors = new Map<string, ActorRuntime>();
  const actorList: ActorRuntime[] = [];
  const actorPanels: Record<string, ActorPanelSummary> = {};
  const actorIds: string[] = [];

  // Hydrate lossless wire-omitted AttackDef defaults once per attackId (shared across MC runs when provided)
  const attackDefCache = options?.precomputedAttackDefCache ?? new Map<number, AttackDef>();
  const timeDilationCurveMap = getCoreTimeDilationCurveMap(pack.core);
  const runtimeIssues: ValidationIssue[] = [];
  const diagnosticWarnings: ValidationIssue[] = [];
  const seenDiagnosticKeys = new Set<string>();
  const pushDiagnosticWarning = (key: string, code: string, message: string, path?: string): void => {
    if (seenDiagnosticKeys.has(key)) return;
    seenDiagnosticKeys.add(key);
    diagnosticWarnings.push({ severity: 'warning', code, message, path });
  };
  const getAttackDef = (attackId: number, origin?: string): AttackDef | undefined => {
    const cached = attackDefCache.get(attackId);
    if (cached) return cached;
    const raw = pack.core.attacks[String(attackId)] as Partial<AttackDef> | undefined;
    if (!raw) {
      const path = origin ?? 'core.attacks.' + attackId;
      if (!runtimeIssues.some(i => i.path === path)) runtimeIssues.push({
        code: 'MISSING_ATTACK', severity: 'error', path,
        message: `Missing attack ${attackId} from ${path} at frame ${curFrame}`,
      });
      return undefined;
    }
    const hydrated: AttackDef = {
      id: raw.id ?? attackId,
      route: raw.route ?? 'Normal',
      skillType: raw.skillType ?? 'None',
      element: raw.element ?? 'None',
      subType: raw.subType ?? 'Default',
      sourceAttr: raw.sourceAttr ?? 'Causer_ATK',
      scaleByLevel: raw.scaleByLevel ?? [],
      flatByLevel: raw.flatByLevel ?? [],
      elementByLevel: raw.elementByLevel ?? [],
      purseRate: raw.purseRate ?? 0,
      stunHit: raw.stunHit ?? 0,
      stunAilments: raw.stunAilments ?? 0,
      stagger: raw.stagger ?? 0,
      hitLiquid: raw.hitLiquid ?? 0,
      energyAmount: raw.energyAmount ?? 0,
      energyReduce: raw.energyReduce ?? 0,
      weakIncreaseMs: raw.weakIncreaseMs ?? 0,
      validHitSec: raw.validHitSec ?? 0,
      counterAdd: raw.counterAdd ?? 0,
      dataAnomalies: raw.dataAnomalies,
      hitStopSelf: raw.hitStopSelf,
      hitStopTarget: raw.hitStopTarget,
    };
    attackDefCache.set(attackId, hydrated);
    return hydrated;
  };
  for (const member of scenario.roster) {
    const shard = pack.chars[member.characterId]!;
    const precomputed = options?.precomputedAttrs?.get(member.characterId);
    const working = options?.reusableWorkingAttrs?.get(member.characterId);
    let panelBreakdowns: Readonly<Record<string, PanelAttributeBreakdown>> | undefined;
    const attrs =
      precomputed && working
        ? (working.copyFrom(precomputed), working)
        : precomputed
          ? precomputed.clone()
          : (() => {
          const motiveDef = member.motive
            ? pack.core.motives[String(member.motive.motiveId)]
            : undefined;
          const graphInput = {
            baseStats: shard.baseStats,
            level: member.level,
            breakLevel: member.breakLevel ?? 6,
            bounds: pack.core.attributes,
            charGrowthTable: pack.core.characterLevelGrowth,
            talentAttrNodes: shard.talentAttrNodes,
            selectedTalentNodes: member.talentNodes,
            constellation: member.constellation,
            constellationTiers: shard.constellationTiers,
            motive:
              member.motive && motiveDef
                ? {
                    def: motiveDef,
                    level: member.motive.level,
                    breakLevel: member.motive.breakLevel,
                    refineLevel: member.motive.refineLevel,
                    motiveGrowthTable: pack.core.motiveLevelGrowth,
                  }
                : undefined,
            equipment: member.equipment,
            coreEquipment: pack.core.equipment,
            extraPctOutBp: member.extraPctOutBp,
            extraFlatOut: member.extraFlatOut,
            extraRatesBp: member.extraRatesBp,
            envTeamAtkPctBp: scenario.environment?.envTeamAtkPctBp,
            panelOverrides: member.panelOverrides,
          };
          if (collectTrace) {
            const builtWithTrace = buildCharacterAttributeGraphWithBreakdown(graphInput);
            panelBreakdowns = builtWithTrace.breakdowns;
            return builtWithTrace.graph;
          }
          return buildCharacterAttributeGraph(graphInput);
        })();
    const eqResolved = member.equipment
      ? resolveEquipmentLoadout(member.equipment, pack.core.equipment)
      : null;
    const effectiveSkillLevels: Record<string, number> = { ...member.skillLevels };
    if (eqResolved) {
      const sb = eqResolved.skillLevelBonuses;
      if (sb.basic > 0) {
        effectiveSkillLevels['basic'] = (effectiveSkillLevels['basic'] ?? 1) + sb.basic;
      }
      if (sb.skill > 0) {
        effectiveSkillLevels['skill'] = (effectiveSkillLevels['skill'] ?? 1) + sb.skill;
      }
      if (sb.ult > 0) {
        effectiveSkillLevels['ult'] = (effectiveSkillLevels['ult'] ?? 1) + sb.ult;
      }
      if (sb.chain > 0) {
        effectiveSkillLevels['chain'] = (effectiveSkillLevels['chain'] ?? 1) + sb.chain;
      }
    }
    const initMaxHp = Math.max(1, attrs.getCombatFloat('MAXHP'));
    if (collectTrace) {
      const ELEMENT_ID_TO_NAME: Readonly<Record<number, string>> = {
        1: 'Fire',
        2: 'Ice',
        3: 'Thunder',
        4: 'Gravity',
        5: 'Radiation',
        6: 'Silver',
        7: 'BlackIron',
      };
      const elemName =
        shard.elementId !== null ? ELEMENT_ID_TO_NAME[shard.elementId] : undefined;
      const elemKeysPanel = getElemAttrKeys(elemName);
      actorPanels[member.characterId] = {
        characterId: member.characterId,
        level: member.level,
        atkRaw: attrs.getCombatFloat('ATK'),
        atkDisplay: attrs.getDisplayPanelFloor('ATK'),
        maxHpRaw: initMaxHp,
        maxHpDisplay: attrs.getDisplayPanelFloor('MAXHP'),
        defRaw: attrs.getCombatFloat('DEF'),
        defDisplay: attrs.getDisplayPanelFloor('DEF'),
        critChanceBp: attrs.getRateBp('ATK_CriticalChance'),
        critDamageBp: attrs.getRateBp('ATK_CriticalDamage'),
        allDmgBp: attrs.getRateBp('ATK_Damage_Add_Rate'),
        elemDmgBp: elemKeysPanel ? attrs.getRateBp(elemKeysPanel.dmgAdd) : 0,
        elemName,
        deepenBp:
          attrs.getRateBp('ATK_Damage_Extra_Rate') +
          (elemKeysPanel ? attrs.getRateBp(elemKeysPanel.deepen) : 0),
        finalDmgBp: attrs.getRateBp('ATK_FinalDamage_Add_Rate'),
        ignoreDefBp: attrs.getRateBp('ATK_IgnoreTargetDefence'),
        nonBreakBp: attrs.getRateBp('ATK_NonBreakDamage'),
        breakCoeffBp: shard.breakCoefficientBp,
        resCritRateBp: attrs.getRateBp('ATK_Abn_CriticalChance'),
        resCritAmpBp: attrs.getRateBp('ATK_Abn_CriticalDamage'),
        resEffBp: attrs.getRateBp('ATK_AbnElemAccumEfficiency'),
        resPenBp: attrs.getRateBp('ATK_ElementDamage_Spec'),
        ultDmgBp: attrs.getRateBp('ATK_UltimateDamage_Add_Rate'),
        pursueBreakDef: attrs.getRateBp('ATK_Pursue_BreakDEF'),
        liquidAbsorbBp: attrs.getRateBp('Liquid_AbsorbRate') || 10_000,
        healOutBp: attrs.getRateBp('ATK_Heal_Add_Rate'),
        talentNodesSelected: member.talentNodes?.length ?? 0,
        talentNodesTotal: shard.talentAttrNodes?.length ?? 0,
        constellationPermanentAttrs: collectActiveConstellationPermanentAttrs(
          shard.constellationTiers,
          member.constellation,
        ),
        effectiveSkillLevels: { ...effectiveSkillLevels },
        ...(panelBreakdowns ? { breakdowns: panelBreakdowns } : {}),
      };
    }
    const actorCustomizer = customizers.get(member.characterId);
    const initEnergy = Math.min(
      REACTOR_MAX_ENERGY,
      Math.max(0, member.initialReactorEnergy ?? 0),
    );
    const defaultPermLiquid = scenario.environment?.initialFullUlt
      ? Math.min(shard.permanentLiquidMax, shard.ultimateCostLiquid ?? shard.permanentLiquidMax)
      : 0;
    const initPermLiquid = Math.min(
      shard.permanentLiquidMax,
      Math.max(0, member.initialPermanentLiquid ?? defaultPermLiquid),
    );
    const actorRuntime: ActorRuntime = {
      characterId: member.characterId,
      level: member.level,
      shard,
      attrs,
      customizer: actorCustomizer,
      skillLevels: effectiveSkillLevels,
      space: member.initialSpace ?? 'OnGround',
      tags: new Set(member.initialTags ?? []),
      cooldowns: new SkillCooldownManager(),
      protect: createProtectWindowState(),
      survival: {
        maxHp: initMaxHp,
        currentHp: initMaxHp,
        lockOneHp: false,
        teamShields: playerTeamShields,
        personalShields: [],
      },
      activeCast: null,
      inCoaxialOffField: false,
      coaxialFreeStamina: false,
      coaxialFreeChain: false,
      lastMaxHp: initMaxHp,
      cumulativeActorTimeSec: 0,
      energy: initEnergy,
      permanentLiquid: initPermLiquid,
      inTransformation: false,
      damageTakenRaw: 0,
      damageAbsorbedByShield: 0,
      actualHpLoss: 0,
      effectiveHealReceived: 0,
      overhealReceived: 0,
      perfectDodges: 0,
      defuses: 0,
      dodges: 0,
      blocks: 0,
      worldCmds: [],
      worldCmdCursor: 0,
      relCmds: [],
      customizerOnFrameTick: actorCustomizer?.onFrameTick ?? null,
      customizerOnFrameTickFast: actorCustomizer?.onFrameTickFast ?? null,
      customizerHasFrameTickWork: actorCustomizer?.hasFrameTickWork ?? null,
      customizerNeedsPositiveDt: Boolean(actorCustomizer?.frameTickRequiresPositiveDt),
      customizerOnSubStepTick: actorCustomizer?.onSubStepTick ?? null,
      customizerNeedsSubStepTick: actorCustomizer?.needsSubStepTick ?? null,
      customizerGetNextSubStepWakeDeltaSec: actorCustomizer?.getNextSubStepWakeDeltaSec ?? null,
      reusableCast: null,
      castTimeF64: new Float64Array(4),
      castTaskStates: new Uint8Array(16),
      castTaskHitFired: new Uint8Array(16),
      cachedResSnapVersion: -1,
      cachedResSnapElem: '',
      cachedResSnap: null,
    };
    actors.set(member.characterId, actorRuntime);
    actorList.push(actorRuntime);
    actorIds.push(member.characterId);
    actorCustomizer?.initFromActor?.(initMaxHp);
  }
  bus.registerPlayerActorIds(actorIds);

  const enemyShard = pack.enemies[scenario.enemy.enemyId]!;
  const enemyActorId = `enemy:${scenario.enemy.enemyId}`;
  actorIds.push(enemyActorId);

  const enemyStatMode: 'dummy' | 'level_growth' =
    scenario.enemy.statMode === 'level_growth' ? 'level_growth' : 'dummy';
  const growthTableId = enemyShard.growthTableId ?? null;
  const enemyGrowthTable =
    growthTableId !== null ? pack.core.enemyGrowthTables?.[String(growthTableId)] : undefined;
  const derivedEnemyGrowth =
    enemyStatMode === 'level_growth' && enemyGrowthTable
      ? deriveEnemyGrowthStats(enemyShard.baseStats, enemyGrowthTable, scenario.enemy.level)
      : null;

  const enemyFallbackFields = enemyShard.fallbackFields;
  const enemyMaxHp = scenario.enemy.maxHp ?? (derivedEnemyGrowth ? derivedEnemyGrowth.hp : 1_000_000);
  const enemyMaxHpSource: EnemyStatSource =
    scenario.enemy.maxHp !== undefined ? 'override' : derivedEnemyGrowth ? 'growth' : 'dummy';
  const baseDefense = enemyShard.baseStats['DEF'] ?? 200;
  const enemyDef =
    scenario.enemy.defenseOverride ??
    (derivedEnemyGrowth ? derivedEnemyGrowth.def : baseDefense * (1 + 0.05 * scenario.enemy.level));
  const enemyDefSource: EnemyStatSource =
    scenario.enemy.defenseOverride !== undefined
      ? 'override'
      : derivedEnemyGrowth
        ? 'growth'
        : enemyFallbackFields?.['defense']
          ? 'fallback_estimate'
          : 'dummy';
  const enemyElemRes = scenario.enemy.elementResOverride;
  const resistance = (t: TargetRuntime, element: string) =>
    t.elementRes ?? (enemyShard.elementResistancesBp?.[element] ?? 0) / 10000;
  const enemyResonanceResDefault = (enemyShard.resonanceResBp ?? 0) / 10_000;
  const enemyResonanceRes = scenario.enemy.resonanceResOverride ?? enemyResonanceResDefault;
  const enemyNormalDmgRed =
    scenario.enemy.normalDmgRedOverride ?? (enemyShard.unStunDamSubRateBp ?? 0) / 10_000;
  const enemyAtk =
    scenario.enemy.atkOverride ??
    (derivedEnemyGrowth
      ? derivedEnemyGrowth.atk
      : (enemyShard.baseStats['ATK'] ?? 33) * (1 + 0.05 * scenario.enemy.level));
  const enemyAtkSource: EnemyStatSource =
    scenario.enemy.atkOverride !== undefined
      ? 'override'
      : derivedEnemyGrowth
        ? 'growth'
        : enemyFallbackFields?.['atk']
          ? 'fallback_estimate'
          : 'dummy';

  const primaryStunCfg =
    scenario.enemy.maxStunOverride !== undefined || scenario.enemy.stunTimeMsOverride !== undefined
      ? {
          maxStun: scenario.enemy.maxStunOverride ?? enemyShard.stunConfig?.maxStun ?? 5000,
          stunTimeMs: scenario.enemy.stunTimeMsOverride ?? enemyShard.stunConfig?.stunTimeMs ?? DEFAULT_STUN_EXTENSION_MS,
          stunRecoverTimeMs: enemyShard.stunConfig?.stunRecoverTimeMs ?? 20000,
          stunRecoverSpeedBp: enemyShard.stunConfig?.stunRecoverSpeedBp ?? 2000,
          staticWeakenDurationMs: enemyShard.stunConfig?.staticWeakenDurationMs ?? 11000,
          staggerMax: enemyShard.stunConfig?.staggerMax ?? 999999999,
          staggerRecoveryDelaySec: enemyShard.stunConfig?.staggerRecoveryDelaySec ?? 5,
          staggerRecoveryRatePerSec: enemyShard.stunConfig?.staggerRecoveryRatePerSec ?? 2000,
          staggerTriggerCount: enemyShard.stunConfig?.staggerTriggerCount ?? 0,
          stunChannelMode: enemyShard.stunConfig?.stunChannelMode,
        }
      : enemyShard.stunConfig;

  const primaryPoiseOpts = {
    enableWeakExtension: scenario.enemy.enableWeakExtension ?? true,
    weakExtensionBudgetMs: scenario.enemy.weakExtensionBudgetMs,
    staticWeakenDurationMsOverride: scenario.enemy.staticWeakenDurationMsOverride,
    stunChannelMode: scenario.enemy.stunChannelMode,
    staggerTriggerCountOverride: scenario.enemy.staggerTriggerCountOverride,
  };

  const targets = new Map<string, TargetRuntime>();
  const defaultAbnormalThreshold =
    scenario.enemy.abnormalThreshold ?? enemyShard.resonanceThreshold ?? 1000;
  const defaultStunAccumRate =
    enemyShard.baseStats['DEF_Pursue_Catalyst'] !== undefined &&
    enemyShard.baseStats['DEF_Pursue_Catalyst'] > 0
      ? enemyShard.baseStats['DEF_Pursue_Catalyst'] / 10_000
      : 1.0;
  const primaryInitialBreakDefLoss = scenario.enemy.breakDefLoss ?? 1.0;
  const primaryInitialStunAccumRate = scenario.enemy.breakDefLoss ?? defaultStunAccumRate;
  const defaultDeathBleed = enemyShard.deathBleedValue ?? 10;
  const primaryTargetAttrs = new AttributeGraph();
  primaryTargetAttrs.addBaseFloat('DEF', enemyDef);
  primaryTargetAttrs.addBaseFloat('MAXHP', enemyMaxHp);
  primaryTargetAttrs.addBaseFloat('ATK', enemyAtk);
  const primaryTarget: TargetRuntime = {
    targetId: enemyActorId,
    label: 'Target 1',
    level: scenario.enemy.level,
    attrs: primaryTargetAttrs,
    defense: enemyDef,
    elementRes: enemyElemRes,
    resonanceRes: enemyResonanceRes,
    normalDmgRed: enemyNormalDmgRed,
    stunAccumRate: primaryInitialStunAccumRate,
    stunned: Boolean(scenario.enemy.stunned),
    breakDefLoss: primaryInitialBreakDefLoss,
    survival: {
      maxHp: enemyMaxHp,
      currentHp: enemyMaxHp,
      lockOneHp: Boolean(scenario.enemy.lockOneHp),
      teamShields:
        (scenario.enemy.initialTeamShield ?? 0) > 0
          ? [{ id: 'init_team', isTeamShield: true, remaining: scenario.enemy.initialTeamShield! }]
          : [],
      personalShields:
        (scenario.enemy.initialPersonalShield ?? 0) > 0
          ? [{ id: 'init_personal', isTeamShield: false, remaining: scenario.enemy.initialPersonalShield! }]
          : [],
    },
    isDead: false,
    deathWorldMs: null,
    deathBleedValue: defaultDeathBleed,
    bleedTypeCoeff: Math.max(1, scenario.enemy.bleedTypeCoeff ?? 1),
    stunSubRateBpOverride: scenario.enemy.stunSubRateBpOverride ?? 0,
    poise: new EnemyPoiseWeakTracker(primaryStunCfg, Boolean(scenario.enemy.stunned), primaryPoiseOpts),
    counterattack: new MonsterCounterattackTracker(enemyShard.counterattackConfig),
    abnormalThreshold: defaultAbnormalThreshold,
    activeControls: null,
    appliedControls: null,
    damageTakenRaw: 0,
    popupDamageTaken: 0,
    hitsTaken: 0,
  };
  targets.set(enemyActorId, primaryTarget);
  if (scenario.extraTargets) {
    for (let ti = 0; ti < scenario.extraTargets.length; ti++) {
      const et = scenario.extraTargets[ti]!;
      const slotLevel = et.level ?? scenario.enemy.level;
      const slotGrowth =
        enemyStatMode === 'level_growth' && enemyGrowthTable
          ? deriveEnemyGrowthStats(enemyShard.baseStats, enemyGrowthTable, slotLevel)
          : null;
      const mhp = et.maxHp ?? (slotGrowth ? slotGrowth.hp : enemyMaxHp);
      const baseStunCfg = primaryStunCfg;
      const slotStunCfg =
        et.maxStun !== undefined || et.stunTimeMs !== undefined
          ? {
              maxStun: et.maxStun ?? baseStunCfg?.maxStun ?? 100,
              stunTimeMs: et.stunTimeMs ?? baseStunCfg?.stunTimeMs ?? DEFAULT_STUN_EXTENSION_MS,
              stunRecoverTimeMs: baseStunCfg?.stunRecoverTimeMs ?? 2000,
              stunRecoverSpeedBp: baseStunCfg?.stunRecoverSpeedBp ?? 1000,
              staticWeakenDurationMs: baseStunCfg?.staticWeakenDurationMs ?? 11000,
              staggerMax: baseStunCfg?.staggerMax ?? 100,
              staggerRecoveryDelaySec: baseStunCfg?.staggerRecoveryDelaySec ?? 3,
              staggerRecoveryRatePerSec: baseStunCfg?.staggerRecoveryRatePerSec ?? 10,
              staggerTriggerCount: baseStunCfg?.staggerTriggerCount ?? 0,
              stunChannelMode: baseStunCfg?.stunChannelMode,
            }
          : baseStunCfg;
      const slotPoiseOpts = {
        enableWeakExtension: et.enableWeakExtension ?? primaryPoiseOpts.enableWeakExtension,
        weakExtensionBudgetMs: et.weakExtensionBudgetMs ?? primaryPoiseOpts.weakExtensionBudgetMs,
        staticWeakenDurationMsOverride:
          et.staticWeakenDurationMsOverride ?? primaryPoiseOpts.staticWeakenDurationMsOverride,
        stunChannelMode: et.stunChannelMode ?? primaryPoiseOpts.stunChannelMode,
        staggerTriggerCountOverride:
          et.staggerTriggerCountOverride ?? primaryPoiseOpts.staggerTriggerCountOverride,
      };
      const slotDef =
        et.defenseOverride ??
        (slotGrowth
          ? slotGrowth.def
          : et.level !== undefined
            ? baseDefense * (1 + 0.05 * slotLevel)
            : enemyDef);
      const slotInitBreakDefLoss = et.breakDefLoss ?? 1.0;
      const slotInitStunAccumRate = et.breakDefLoss ?? defaultStunAccumRate;
      const slotAttrs = new AttributeGraph();
      slotAttrs.addBaseFloat('DEF', slotDef);
      slotAttrs.addBaseFloat('MAXHP', mhp);
      slotAttrs.addBaseFloat('ATK', enemyAtk);
      targets.set(et.targetId, {
        targetId: et.targetId,
        label: et.label ?? `Target ${ti + 2}`,
        level: slotLevel,
        attrs: slotAttrs,
        defense: slotDef,
        elementRes: et.elementResOverride ?? enemyElemRes,
        resonanceRes: et.resonanceResOverride ?? enemyResonanceRes,
        normalDmgRed: et.normalDmgRedOverride ?? enemyNormalDmgRed,
        stunAccumRate: slotInitStunAccumRate,
        stunned: Boolean(et.stunned),
        breakDefLoss: slotInitBreakDefLoss,
        survival: {
          maxHp: mhp,
          currentHp: mhp,
          lockOneHp: Boolean(et.lockOneHp),
          teamShields: [],
          personalShields: [],
        },
        isDead: false,
        deathWorldMs: null,
        deathBleedValue: defaultDeathBleed,
        bleedTypeCoeff: Math.max(1, et.bleedTypeCoeff ?? scenario.enemy.bleedTypeCoeff ?? 1),
        stunSubRateBpOverride: et.stunSubRateBpOverride ?? scenario.enemy.stunSubRateBpOverride ?? 0,
        poise: new EnemyPoiseWeakTracker(slotStunCfg, Boolean(et.stunned), slotPoiseOpts),
        counterattack: new MonsterCounterattackTracker(enemyShard.counterattackConfig),
        abnormalThreshold: et.abnormalThreshold ?? defaultAbnormalThreshold,
        activeControls: null,
        appliedControls: null,
        damageTakenRaw: 0,
        popupDamageTaken: 0,
        hitsTaken: 0,
      });
      actorIds.push(et.targetId);
    }
  }
  const targetList: TargetRuntime[] = Array.from(targets.values());
  const enemyTargetIds = targetList.map((t) => t.targetId);
  const overflowPolicy =
    scenario.resonanceOverflowPolicy ?? RESONANCE_OVERFLOW_POLICY.TriggerOwner;
  const blackIronTickRoutePolicy: BlackIronTickRoutePolicy =
    scenario.blackIronTickRoutePolicy ?? BLACK_IRON_TICK_ROUTE_POLICY.TableDefault;
  const resonanceScaleRounding: ResonanceScaleRounding =
    scenario.resonanceScaleRounding ?? RESONANCE_SCALE_ROUNDING.Round4;
  const resonance = options?.precomputedResonance
    ? options.precomputedResonance
    : new ResonanceLedgerManager(overflowPolicy, {
        elements: pack.core.resonance?.elements,
        attacks: pack.core.attacks,
        blackIronTickRoutePolicy,
        scaleRounding: resonanceScaleRounding,
        collectProcHistory: !minimalMetricsOnly,
      });
  resonance.setCollectProcHistory(!minimalMetricsOnly);
  resonance.reset(
    targetList.map((t) => ({ targetId: t.targetId, threshold: t.abnormalThreshold })),
  );
  const summonPool = options?.precomputedSummonPool
    ? (options.precomputedSummonPool.reset(), options.precomputedSummonPool)
    : new SummonPoolManager();
  const rosterIds = actorList.map((a) => a.characterId);
  let frontActorId = rosterIds[0] ?? '';

  const hasEnemyScript =
    Boolean(scenario.enemy.enableAutoAttacks) || (scenario.enemyScript?.length ?? 0) > 0;
  const enemyRunner = hasEnemyScript
    ? new EnemyFixedScriptRunner({
        shard: enemyShard,
        scenarioKey: scenario.enemy.scenarioKey,
        enableAutoAttacks: scenario.enemy.enableAutoAttacks,
        autoAttackMoveTagId: scenario.enemy.autoAttackMoveTagId,
        autoAttackStartWorldMs: scenario.enemy.autoAttackStartWorldMs,
        explicitScript: scenario.enemyScript,
      })
    : null;
  const enemyScenarioDef =
    enemyShard.scenarios.find((s) => s.key === scenario.enemy.scenarioKey) ??
    enemyShard.scenarios[0];

  // P3: SPBuffSystem (Clock 1) & Official RPN Affix VM
  const buffs = options?.precomputedBuffSystem
    ? (options.precomputedBuffSystem.resetRunState(), options.precomputedBuffSystem)
    : new SPBuffSystem(options?.precomputedBuffCatalog ?? getCoreBuffCatalog(pack.core.buffs), {
        collectCoverage: collectTrace,
      });
  for (const actor of actorList) {
    buffs.bindActorAttributes(actor.characterId, actor.attrs);
  }
  for (const tgt of targets.values()) {
    buffs.bindActorAttributes(tgt.targetId, tgt.attrs);
  }
  let affixVm: AffixVm;
  if (options?.precomputedAffixVm) {
    affixVm = options.precomputedAffixVm;
    affixVm.resetRunState();
  } else {
    affixVm = new AffixVm(pack.affixIr);
    for (const member of scenario.roster) {
      const shard = pack.chars[member.characterId]!;
      const axIds = resolveRosterAffixIds(
        member,
        shard,
        pack,
        scenario.reactor,
        scenario.environment,
      );
      for (const axId of axIds) {
        affixVm.registerActorAffix(member.characterId, axId);
      }
    }
  }

  const resourcePolicy: ResourcePolicy = scenario.resourcePolicy ?? RESOURCE_POLICY.Strict;
  const resourceSequenceScope: ResourceSequenceScope =
    scenario.resourceSequenceScope ?? RESOURCE_SEQUENCE_SCOPE.PerTask;
  const reactorMode: ReactorMode = scenario.reactorMode ?? REACTOR_MODE.Personal;
  const initSharedReactorElements: Record<string, number> = {};
  let initSharedReactorEnergy = 0;
  if (reactorMode === REACTOR_MODE.SharedHilbert) {
    const rawElems = scenario.initialSharedReactorElements;
    if (rawElems && Object.keys(rawElems).length > 0) {
      let elemSum = 0;
      for (const [k, v] of Object.entries(rawElems)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          initSharedReactorElements[k] = v;
          elemSum += v;
        }
      }
      const targetTotal = Math.min(
        REACTOR_MAX_ENERGY,
        Math.max(0, scenario.initialSharedReactorEnergy ?? elemSum),
      );
      if (elemSum > 1e-9 && Math.abs(elemSum - targetTotal) > 1e-6) {
        const scale = targetTotal / elemSum;
        for (const k of Object.keys(initSharedReactorElements)) {
          initSharedReactorElements[k] = Math.round(initSharedReactorElements[k]! * scale * 1e8) / 1e8;
        }
      }
      initSharedReactorEnergy = targetTotal;
    } else {
      initSharedReactorEnergy = Math.min(
        REACTOR_MAX_ENERGY,
        Math.max(0, scenario.initialSharedReactorEnergy ?? DEFAULT_SHARED_REACTOR_INITIAL),
      );
      if (initSharedReactorEnergy > 0) {
        initSharedReactorElements['Neutral'] = initSharedReactorEnergy;
      }
    }
  }
  let sharedReactorEnergy = initSharedReactorEnergy;
  let sharedReactorElements: Record<string, number> = { ...initSharedReactorElements };
  const switchCdTotalSec = Math.max(0, (pack.core.switchCooldownMs ?? TEAM_SWITCH_COOLDOWN_MS) / 1000);
  let switchCdActive = false;
  let initSwitchCdElapsedSec = 0;

  // Phase B4: Seed end-of-loop carry-over state when running repeatable cycle checks (undefined on normal/MC runs)
  const initialCarryOver = options?.initialCarryOver;
  if (initialCarryOver) {
    if (actors.has(initialCarryOver.activeCharacterId)) {
      frontActorId = initialCarryOver.activeCharacterId;
    }
    if (initialCarryOver.switchCooldownRemainingSec > 1e-7 && switchCdTotalSec > 0) {
      switchCdActive = true;
      initSwitchCdElapsedSec = Math.max(0, switchCdTotalSec - initialCarryOver.switchCooldownRemainingSec);
    }
    for (let ai = 0; ai < actorList.length; ai++) {
      const a = actorList[ai]!;
      const cid = a.characterId;
      const cdMap = initialCarryOver.cooldownsByActor[cid];
      if (cdMap) {
        for (const [sid, remSec] of Object.entries(cdMap)) {
          if (Number.isFinite(remSec) && remSec > 1e-7) {
            a.cooldowns.start(sid, remSec, -1);
          }
        }
      }
      const liq = initialCarryOver.permanentLiquidByActor[cid];
      if (liq !== undefined && Number.isFinite(liq)) {
        a.permanentLiquid = Math.min(a.shard.permanentLiquidMax, Math.max(0, liq));
      }
      const en = initialCarryOver.energyByActor?.[cid];
      if (en !== undefined && Number.isFinite(en)) {
        a.energy = Math.min(REACTOR_MAX_ENERGY, Math.max(0, en));
      }
      const depMap = initialCarryOver.depotsByActor?.[cid];
      if (depMap) {
        for (const [didStr, st] of Object.entries(depMap)) {
          const did = Number(didStr);
          if (!Number.isFinite(did)) continue;
          affixVm.seedDepotState(cid, did, st.count, st.energy);
          a.customizer?.onDepotOperation?.(did, 'Set', st.energy, true);
          a.customizer?.onDepotOperation?.(did, 'Set', st.count, false);
        }
      }
    }
    if (
      reactorMode === REACTOR_MODE.SharedHilbert &&
      initialCarryOver.sharedReactorEnergy !== undefined &&
      Number.isFinite(initialCarryOver.sharedReactorEnergy)
    ) {
      sharedReactorEnergy = Math.min(
        REACTOR_MAX_ENERGY,
        Math.max(0, initialCarryOver.sharedReactorEnergy),
      );
      if (initialCarryOver.sharedReactorElements) {
        sharedReactorElements = { ...initialCarryOver.sharedReactorElements };
      }
    }
    for (const [rk, rv] of Object.entries(initialCarryOver.teamResources)) {
      if (Number.isFinite(rv)) {
        teamResources[rk] = rv;
      }
    }
  }

  type MutableDamageLedgerEntry = DamageLedgerEntry & {
    stunApplied?: number;
    resonanceGain?: number;
  };
  interface TraceHitContext {
    readonly commandId: string;
    readonly castId?: number;
    readonly skillId: string;
    readonly source: DamageLedgerEntry['source'];
    readonly attackId: number;
    readonly eventSeq: number;
    readonly hitIndex: number;
    readonly parentCommandId?: string;
    readonly parentCastId?: number;
    readonly parentSkillId?: string;
    readonly parentSource?: string;
    readonly summonId?: string;
  }
  interface TraceResourceAttribution {
    readonly eventSeq?: number;
    readonly commandId?: string;
    readonly castId?: number;
    readonly parentCommandId?: string;
    readonly parentCastId?: number;
    readonly parentSource?: string;
    readonly hitEventSeq?: number;
    readonly hitIndex?: number;
  }

  const events: SimEvent[] = [];
  const damageLedger: MutableDamageLedgerEntry[] = [];
  let lastDamageLedgerEntry: MutableDamageLedgerEntry | null = null;
  const hitIndexByCommand = collectTrace ? new Map<string, number>() : null;
  const traceHitStack: TraceHitContext[] | null = collectTrace ? [] : null;
  const nextCommandHitIndex = (key: string): number => {
    const prev = hitIndexByCommand!.get(key) ?? 0;
    const next = prev + 1;
    hitIndexByCommand!.set(key, next);
    return next;
  };
  const sumSurvivalShields = (surv: TargetSurvivalState): number => {
    let total = 0;
    for (let i = 0; i < surv.teamShields.length; i++) total += surv.teamShields[i]!.remaining;
    for (let i = 0; i < surv.personalShields.length; i++) total += surv.personalShields[i]!.remaining;
    return Math.round(total * 100) / 100;
  };
  const EMPTY_HIT_BUFFS: readonly HitMomentBuffSnapshot[] = [];
  const panelCoreCache = collectTrace
    ? new WeakMap<AttributeGraph, { ver: number; atk: number; maxHp: number; def: number }>()
    : null;
  const getCachedCorePanel = (
    attrs: AttributeGraph,
  ): { ver: number; atk: number; maxHp: number; def: number } => {
    const ver = attrs.getMutationVersion();
    let entry = panelCoreCache!.get(attrs);
    if (entry !== undefined && entry.ver === ver) return entry;
    const atk = attrs.getCombatFloat('ATK');
    const maxHp = attrs.getCombatFloat('MAXHP');
    const def = attrs.getCombatFloat('DEF');
    if (entry === undefined) {
      entry = { ver, atk, maxHp, def };
      panelCoreCache!.set(attrs, entry);
    } else {
      entry.ver = ver;
      entry.atk = atk;
      entry.maxHp = maxHp;
      entry.def = def;
    }
    return entry;
  };
  const snapshotEntityBuffs = (
    entityId: string,
    scope: 'attacker' | 'target',
  ): readonly HitMomentBuffSnapshot[] => {
    const list = buffs.getActiveBuffs(entityId);
    const n = list.length;
    if (n === 0) return EMPTY_HIT_BUFFS;
    if (n === 1) {
      const inst = list[0]!;
      const rem = Number.isFinite(inst.remainingSec)
        ? Math.round(Math.max(0, inst.remainingSec) * 100) / 100
        : -1;
      return [{ buffId: inst.buffId, stacks: inst.stacks, remainingSec: rem, targetScope: scope }];
    }
    const out: { buffId: number; stacks: number; remainingSec: number; targetScope: 'attacker' | 'target' }[] = [];
    for (let i = 0; i < n; i++) {
      const inst = list[i]!;
      const rem = Number.isFinite(inst.remainingSec)
        ? Math.round(Math.max(0, inst.remainingSec) * 100) / 100
        : -1;
      let existing: (typeof out)[number] | undefined;
      for (let j = 0; j < out.length; j++) {
        if (out[j]!.buffId === inst.buffId) {
          existing = out[j];
          break;
        }
      }
      if (!existing) {
        out.push({ buffId: inst.buffId, stacks: inst.stacks, remainingSec: rem, targetScope: scope });
      } else {
        if (inst.stacks > existing.stacks) existing.stacks = inst.stacks;
        existing.remainingSec = existing.remainingSec < 0 || rem < 0 ? -1 : Math.max(existing.remainingSec, rem);
      }
    }
    return out;
  };
  const resourceLedger: ResourceLedgerEntry[] = [];
  const hitSeqCounts = new Map<string, number>();
  const activeBonusKeys = new Set<string>();
  let bonusAttackDepth = 0;
  const staggerNodesScratch: number[] = [];
  const commandOutcomes: Record<string, CommandOutcome> = {};
  const dispatchedCommands = new Set<string>();
  const stateSamples: NonNullable<SimRunResult['stateSamples']>[number][] = [];
  const globalTimeStopSpans: GlobalTimeStopSpan[] = [];
  let openTimeStopStartMs: number | null = null;
  let openTimeStopActorId: string | undefined;
  let openTimeStopSkillId: string | undefined;
  const clockSamples: ClockSamplePoint[] = [];
  let lastClockSampleWorldMs = -1e9;
  let lastClockDriftMs = 0;
  const hudSnapshots: HudKeyframeSnapshot[] = [];
  let lastHudSampleWorldMs = -1e9;
  let lastHudFrontId = '';
  let lastHudStunned = false;
  let lastHudDead = false;
  const probeSpec = options?.probeAtWorldMs;
  const probeTargetSec = probeSpec !== undefined ? Math.min(scenario.durationMs, Math.max(0, probeSpec.worldMs)) * 0.001 : Infinity;
  let capturedActionProbe: ActionProbeResult | undefined;

  function sampleState(worldMs: number) {
    let teamShield = 0, personalShield = 0, energy = 0;
    for (const sh of playerTeamShields) teamShield += sh.remaining;
    for (const actor of actorList) {
      for (const sh of actor.survival.personalShields) personalShield += sh.remaining;
      if (reactorMode !== REACTOR_MODE.SharedHilbert) {
        energy += actor.energy;
      }
    }
    if (reactorMode === REACTOR_MODE.SharedHilbert) {
      energy = sharedReactorEnergy;
    }
    const stun = primaryTarget.poise.stunValue;
    const last = stateSamples.at(-1);
    if (!last || teamShield !== last.teamShield || personalShield !== last.personalShield ||
        energy !== last.energy || stun !== last.stun)
      stateSamples.push({ worldMs, teamShield, personalShield, energy, stun });
  }
  const cancelWindows: Record<number, CancelWindow[]> = {};
  // Sample before dispatch, at exactly the local clock used by the admission gate.
  function sampleWindows(actor: ActorRuntime, worldMs: number): void {
    const cast = actor.activeCast;
    if (!cast) return;
    const frame = localTimeToFrame(cast.timeF64[0]!, actor.shard.fps);
    const windows = cancelWindows[cast.castId] ??= [];
    for (const [cmdIndex, pre, ranges] of cast.stateDef.cancelPairs ?? []) {
      if (!pre) continue;
      const range = ranges.find(([start, end]) => frame >= start && frame < end);
      if (!range) continue;
      const last = windows.findLast(w => w.cmdIndex === cmdIndex);
      if (!last || last.epoch !== cast.epoch || last.rangeStart !== range[0]) {
        windows.push({ cmdIndex, rangeStart: range[0], epoch: cast.epoch, startMs: worldMs, endMs: worldMs });
      } else last.endMs = worldMs;
    }
  }
  const parentActors = new Map(scenario.commands.map(c => [c.id, actors.get(c.characterId)]));
  const crossParents = new Map<ActorRuntime, { id: number; frame: number }>();
  for (const cmd of scenario.commands) {
    if (cmd.anchor.type !== 'relative') continue;
    const parent = parentActors.get(cmd.anchor.afterCmdId);
    if (parent && parent.characterId !== cmd.characterId) crossParents.set(parent, { id: -1, frame: 0 });
  }
  const castIdByCommandId = new Map<string, number>();

  let seq = 0;
  let nextCastId = 1;
  // Unboxed hot scalars: [0]=combatSec, [1]=worldSec, [2]=subWorldSec, [3]=subDt, [4]=switchCdElapsedSec, [5]=lastActivityWorldSec, [6]=teamStamina
  const simClockF64 = new Float64Array([0, 0, 0, 0, initSwitchCdElapsedSec, 0, teamResources['TeamStamina'] ?? 100]);
  const depotValScratch = new Float64Array(1);
  const simClock = {
    get combatSec(): number {
      return simClockF64[0]!;
    },
    set combatSec(v: number) {
      simClockF64[0] = v;
    },
    get worldSec(): number {
      return simClockF64[1]!;
    },
    set worldSec(v: number) {
      simClockF64[1] = v;
    },
  };
  const silverCreatureBloodTypes: number[] = [];
  for (let i = 0; i < actorList.length; i++) {
    const bt = elementIdToBloodType(actorList[i]!.shard.elementId);
    if (bt > 0) silverCreatureBloodTypes.push(bt);
  }
  const reusableBreakdown = createMutableDamageBreakdown();
  const reusableDotBreakdown = createMutableDamageBreakdown();
  const isTargetAlive = (t: TargetRuntime): boolean =>
    t.survival.lockOneHp || (!t.isDead && t.survival.currentHp > 1e-6);

  const resolveLivingHitTargets = (
    policy: TargetPolicy | undefined,
    primaryTargetId: string,
    cleaveCount?: number,
  ): readonly string[] => {
    const rawIds = resolveHitTargets(policy, primaryTargetId, enemyTargetIds, cleaveCount);
    if (rawIds.length === 1) {
      const only = targets.get(rawIds[0]!);
      return only && isTargetAlive(only) ? rawIds : [];
    }
    const living: string[] = [];
    for (let i = 0; i < rawIds.length; i++) {
      const tid = rawIds[i]!;
      const t = targets.get(tid);
      if (t && isTargetAlive(t)) living.push(tid);
    }
    return living;
  };

  const creditReactorEnergy = (
    actor: ActorRuntime | undefined,
    rawAmount: number,
    elemKey: string,
    frame: number,
    worldSec: number,
    sequenceKey: string,
    source: ResourceLedgerEntry['source'],
    targetId: string | undefined,
    skillId: string | undefined,
    attackId: number | undefined,
    seqHitIndex: number,
    decayAmount: number = 0,
    multiplier: number = 1,
    traceAttr?: TraceResourceAttribution,
  ): number => {
    if (!Number.isFinite(rawAmount) || rawAmount <= 1e-9) return 0;
    const isShared = reactorMode === REACTOR_MODE.SharedHilbert;
    if (!isShared && !actor) return 0;
    const before = isShared ? sharedReactorEnergy : actor!.energy;
    const room = Math.max(0, REACTOR_MAX_ENERGY - before);
    const applied = Math.min(room, rawAmount);
    const overflow = Math.max(0, rawAmount - applied);
    const after = Math.min(REACTOR_MAX_ENERGY, Math.round((before + applied) * 1e8) / 1e8);
    if (isShared) {
      sharedReactorEnergy = after;
      if (applied > 0) {
        const k = elemKey && elemKey !== 'None' ? elemKey : 'Neutral';
        sharedReactorElements[k] = Math.round(((sharedReactorElements[k] ?? 0) + applied) * 1e8) / 1e8;
      }
    } else {
      actor!.energy = after;
    }
    if (collectTrace) {
      const topHit = traceHitStack && traceHitStack.length > 0 ? traceHitStack[traceHitStack.length - 1] : undefined;
      const evSeq = traceAttr?.eventSeq ?? topHit?.eventSeq ?? (seq > 0 ? seq : undefined);
      const cmdId = traceAttr?.commandId ?? topHit?.commandId ?? actor?.activeCast?.commandId;
      const cId = traceAttr?.castId ?? topHit?.castId ?? actor?.activeCast?.castId;
      const pCmdId = traceAttr?.parentCommandId ?? topHit?.parentCommandId;
      const pCastId = traceAttr?.parentCastId ?? topHit?.parentCastId;
      const pSrc = traceAttr?.parentSource ?? topHit?.parentSource;
      const hSeq = traceAttr?.hitEventSeq ?? topHit?.eventSeq;
      const hIdx = traceAttr?.hitIndex ?? topHit?.hitIndex;
      resourceLedger.push({
        frame,
        worldMs: roundMs(worldSec),
        ...(evSeq !== undefined ? { eventSeq: evSeq } : {}),
        ...(cmdId !== undefined ? { commandId: cmdId } : {}),
        ...(cId !== undefined ? { castId: cId } : {}),
        ...(pCmdId !== undefined ? { parentCommandId: pCmdId } : {}),
        ...(pCastId !== undefined ? { parentCastId: pCastId } : {}),
        ...(pSrc !== undefined ? { parentSource: pSrc } : {}),
        ...(hSeq !== undefined ? { hitEventSeq: hSeq } : {}),
        ...(hIdx !== undefined ? { hitIndex: hIdx } : {}),
        sequenceKey,
        source,
        pool: isShared ? 'reactor_shared' : 'reactor_personal',
        actorId: actor?.characterId ?? frontActorId,
        recipientId: isShared ? 'team:shared_reactor' : actor!.characterId,
        targetId,
        skillId,
        attackId,
        seqHitIndex,
        rawAmount: Math.round(rawAmount * 1e6) / 1e6,
        decayAmount: Math.round(decayAmount * 1e6) / 1e6,
        multiplier: Math.round(multiplier * 1e6) / 1e6,
        appliedAmount: Math.round(applied * 1e6) / 1e6,
        overflowAmount: Math.round(overflow * 1e6) / 1e6,
        balanceAfter: after,
      });
    }
    return applied;
  };

  const creditPermanentLiquid = (
    recipient: ActorRuntime,
    rawBeforeMult: number,
    multiplier: number,
    frame: number,
    worldSec: number,
    sequenceKey: string,
    source: ResourceLedgerEntry['source'],
    actorId: string,
    targetId: string | undefined,
    skillId: string | undefined,
    attackId: number | undefined,
    seqHitIndex: number,
    decayAmount: number = 0,
    traceAttr?: TraceResourceAttribution,
  ): number => {
    if (recipient.survival.currentHp <= 0 || rawBeforeMult <= 1e-9 || multiplier <= 0) return 0;
    const scaled = trunc4(rawBeforeMult * multiplier);
    if (scaled <= 1e-9) return 0;
    const cap = recipient.shard.permanentLiquidMax;
    const before = recipient.permanentLiquid;
    const room = Math.max(0, cap - before);
    const applied = Math.min(room, scaled);
    const overflow = Math.max(0, scaled - applied);
    const after = Math.min(cap, Math.round((before + applied) * 10_000) / 10_000);
    recipient.permanentLiquid = after;
    if (collectTrace) {
      const topHit = traceHitStack && traceHitStack.length > 0 ? traceHitStack[traceHitStack.length - 1] : undefined;
      const srcActorObj = actors.get(actorId);
      const evSeq = traceAttr?.eventSeq ?? topHit?.eventSeq ?? (seq > 0 ? seq : undefined);
      const cmdId = traceAttr?.commandId ?? topHit?.commandId ?? srcActorObj?.activeCast?.commandId;
      const cId = traceAttr?.castId ?? topHit?.castId ?? srcActorObj?.activeCast?.castId;
      const pCmdId = traceAttr?.parentCommandId ?? topHit?.parentCommandId;
      const pCastId = traceAttr?.parentCastId ?? topHit?.parentCastId;
      const pSrc = traceAttr?.parentSource ?? topHit?.parentSource;
      const hSeq = traceAttr?.hitEventSeq ?? topHit?.eventSeq;
      const hIdx = traceAttr?.hitIndex ?? topHit?.hitIndex;
      resourceLedger.push({
        frame,
        worldMs: roundMs(worldSec),
        ...(evSeq !== undefined ? { eventSeq: evSeq } : {}),
        ...(cmdId !== undefined ? { commandId: cmdId } : {}),
        ...(cId !== undefined ? { castId: cId } : {}),
        ...(pCmdId !== undefined ? { parentCommandId: pCmdId } : {}),
        ...(pCastId !== undefined ? { parentCastId: pCastId } : {}),
        ...(pSrc !== undefined ? { parentSource: pSrc } : {}),
        ...(hSeq !== undefined ? { hitEventSeq: hSeq } : {}),
        ...(hIdx !== undefined ? { hitIndex: hIdx } : {}),
        sequenceKey,
        source,
        pool: 'permanent_liquid',
        actorId,
        recipientId: recipient.characterId,
        targetId,
        skillId,
        attackId,
        seqHitIndex,
        rawAmount: Math.round(rawBeforeMult * 1e6) / 1e6,
        decayAmount: Math.round(decayAmount * 1e6) / 1e6,
        multiplier: Math.round(multiplier * 1e6) / 1e6,
        appliedAmount: Math.round(applied * 1e6) / 1e6,
        overflowAmount: Math.round(overflow * 1e6) / 1e6,
        balanceAfter: after,
      });
    }
    return applied;
  };

  /**
   * B02: Unified hit resource grant across direct, customizer, summon, and bonus_30035 hits.
   * Applies identical same-sequence decay D = seqHitIndex * energyReduce to BOTH bleed energy (§6.3)
   * and permanent liquid (§6.2), credits owner + independent 50% living off-field teammates,
   * respects caps/overflow, and logs every transaction when collectTrace is enabled.
   */
  const grantHitResources = (
    actor: ActorRuntime,
    hitTarget: TargetRuntime,
    atkDef: AttackDef,
    sequenceKey: string,
    source: 'direct_hit' | 'customizer_hit' | 'summon_hit' | 'bonus_30035_hit',
    frame: number,
    worldSec: number,
    skillId: string | undefined,
    attackId: number,
    ledgerEntry?: MutableDamageLedgerEntry,
  ): void => {
    if (atkDef.route === 'Heal') return;
    if (atkDef.energyAmount <= 0 && atkDef.hitLiquid <= 0) return;
    const hitTraceAttr: TraceResourceAttribution | undefined =
      collectTrace && ledgerEntry
        ? {
            eventSeq: ledgerEntry.eventSeq,
            commandId: ledgerEntry.commandId,
            castId: ledgerEntry.castId,
            parentCommandId: ledgerEntry.parentCommandId,
            parentCastId: ledgerEntry.parentCastId,
            parentSource: ledgerEntry.parentSource,
            hitEventSeq: ledgerEntry.eventSeq,
            hitIndex: ledgerEntry.hitIndex,
          }
        : undefined;

    let seqHitIndex = 0;
    let decay = 0;
    if (atkDef.energyReduce > 0 || collectTrace) {
      seqHitIndex = hitSeqCounts.get(sequenceKey) ?? 0;
      hitSeqCounts.set(sequenceKey, seqHitIndex + 1);
      if (seqHitIndex > 0 && atkDef.energyReduce > 0) {
        decay = seqHitIndex * atkDef.energyReduce;
      }
    }

    // 1. Bleed energy -> Reactor pool (§6.3)
    if (atkDef.energyAmount > 0) {
      const targetCoeff = Math.max(1, hitTarget.bleedTypeCoeff);
      const srcBleedBp = actor.attrs.getRateBp('ATK_Bleed_Add_Rate');
      const tgtBleedBp = hitTarget.attrs.getRateBp('DEF_Bleed_Add_Rate');
      const bleedBonusMult = Math.max(0, 1 + (srcBleedBp + tgtBleedBp) / 10_000);
      const step1 = trunc4(atkDef.energyAmount * targetCoeff);
      const step2 = trunc4(step1 * bleedBonusMult);
      const netBleed = Math.max(0, step2 - decay);
      if (netBleed > 1e-9) {
        const elemKey = atkDef.element && atkDef.element !== 'None' ? atkDef.element : 'Neutral';
        creditReactorEnergy(
          actor,
          netBleed,
          elemKey,
          frame,
          worldSec,
          sequenceKey,
          source,
          hitTarget.targetId,
          skillId,
          attackId,
          seqHitIndex,
          decay,
          targetCoeff * bleedBonusMult,
          hitTraceAttr,
        );
      }
    }

    // 2. Permanent liquid -> Owner + independent 50% per living off-field teammate (§6.2)
    if (atkDef.hitLiquid > 0) {
      const rawLiq = Math.max(0, atkDef.hitLiquid - decay);
      if (rawLiq > 1e-9) {
        const absorbBp = actor.attrs.getRateBp('Liquid_AbsorbRate');
        const absorbMult = absorbBp > 0 ? absorbBp / 10_000 : 1.0;
        if (!collectTrace) {
          if (actor.survival.currentHp > 0 && absorbMult > 0) {
            const sc = trunc4(rawLiq * absorbMult);
            if (sc > 1e-9) {
              const cap = actor.shard.permanentLiquidMax;
              const bef = actor.permanentLiquid;
              const rm = cap - bef;
              if (rm > 0) {
                const app = rm < sc ? rm : sc;
                const aft = Math.round((bef + app) * 10_000) / 10_000;
                actor.permanentLiquid = aft < cap ? aft : cap;
              }
            }
          }
          if (actorList.length > 1) {
            const mateScaled = trunc4(rawLiq * 0.5);
            if (mateScaled > 1e-9) {
              for (let ai = 0; ai < actorList.length; ai++) {
                const mate = actorList[ai]!;
                if (mate === actor || mate.survival.currentHp <= 0) continue;
                const cap = mate.shard.permanentLiquidMax;
                const bef = mate.permanentLiquid;
                const rm = cap - bef;
                if (rm > 0) {
                  const app = rm < mateScaled ? rm : mateScaled;
                  const aft = Math.round((bef + app) * 10_000) / 10_000;
                  mate.permanentLiquid = aft < cap ? aft : cap;
                }
              }
            }
          }
        } else {
          creditPermanentLiquid(
            actor,
            rawLiq,
            absorbMult,
            frame,
            worldSec,
            sequenceKey,
            source,
            actor.characterId,
            hitTarget.targetId,
            skillId,
            attackId,
            seqHitIndex,
            decay,
            hitTraceAttr,
          );
          if (actorList.length > 1) {
            for (let ai = 0; ai < actorList.length; ai++) {
              const mate = actorList[ai]!;
              if (mate === actor || mate.survival.currentHp <= 0) continue;
              creditPermanentLiquid(
                mate,
                rawLiq,
                0.5,
                frame,
                worldSec,
                sequenceKey,
                source,
                actor.characterId,
                hitTarget.targetId,
                skillId,
                attackId,
                seqHitIndex,
                decay,
                hitTraceAttr,
              );
            }
          }
        }
      }
    }
  };

  function notifyKill(t: TargetRuntime, before: number, sourceId: string): void {
    if (before > 0 && t.survival.currentHp <= 0 && !t.survival.lockOneHp && !t.isDead) {
      t.isDead = true;
      t.deathWorldMs = roundMs(simClockF64[1]!);
      resonance.markTargetDead(t.targetId);
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClockF64[1]!, null, SIM_EVENT_KIND.TargetDied, t.targetId, {
          detail: `killedBy=${sourceId} deathBleed=${t.deathBleedValue}`,
        });
      }
      if (t.deathBleedValue > 0) {
        const killer = actors.get(sourceId) ?? actors.get(frontActorId);
        creditReactorEnergy(
          killer,
          t.deathBleedValue,
          resolveActorElemName(killer?.shard.elementId),
          curFrame,
          simClockF64[1]!,
          collectTrace ? `kill:${t.targetId}` : '',
          'kill_drop',
          t.targetId,
          undefined,
          undefined,
          0,
        );
      }
      if (affixVm.hasListeners('KillMonster')) {
        affixVm.dispatchEvent({ kind: 'KillMonster', sourceId, targetId: t.targetId }, affixHost);
      }
    }
  }

  const offensiveAssistActive = Boolean(scenario.offensiveAssist);
  const reusableDotDmgInput = {
    route: DAMAGE_ROUTE.Normal as ReturnType<typeof normalizeDamageRoute>,
    attackerLevel: 1,
    sourceValue: 0,
    baseScale: 0,
    baseFlat: 0,
    scaleAmp: 0,
    scaleAdd: 0,
    extraFlat: 0,
    stacks: 1,
    targetDef: 0,
    ignoreDefRatio: 0,
    dmgAdd: 0,
    targetDmgRed: 0,
    deepenAdd: 0,
    deepenSub: 0,
    elemPen: 0,
    targetElemRes: 0,
    resPen: 0,
    targetResRes: 0,
    critChanceBp: 500,
    critDamageBp: 5000,
    critPolicy: CRIT_POLICY.ForcedNonCrit as CritPolicy,
    nonBreakDmgRatio: 0,
    charBreakCoeffRatio: 0,
    resonanceCritRateBp: 500,
    resonanceCritAmpBp: 5000,
    targetStunned: false,
    targetBreakDefLoss: 1,
    finalDmgAdd: 0,
    finalDmgSub: 0,
    finalFlatNet: 0,
    healerOutHealBonus: 0,
    targetInHealBonus: 0,
    offensiveAssist: false,
    rng,
    targetSurvival: primaryTarget.survival,
  };
  const reusableResBreakdown = createMutableDamageBreakdown();
  const reusableResDmgInput = {
    route: DAMAGE_ROUTE.ResonanceInstant as ReturnType<typeof normalizeDamageRoute>,
    attackerLevel: 1,
    sourceValue: 0,
    baseScale: 0,
    baseFlat: 0,
    targetDef: 0,
    dmgAdd: 0,
    targetDmgRed: 0,
    deepenAdd: 0,
    deepenSub: 0,
    elemPen: 0,
    targetElemRes: 0,
    resPen: 0,
    targetResRes: 0,
    finalDmgAdd: 0,
    finalDmgSub: 0,
    finalFlatNet: 0,
    critPolicy: CRIT_POLICY.ForcedNonCrit as CritPolicy,
    resonanceCritRateBp: 500,
    resonanceCritAmpBp: 5000,
    targetStunned: false,
    targetNormalDmgRed: 0,
    offensiveAssist: offensiveAssistActive,
    rng: resonanceRng,
    targetSurvival: primaryTarget.survival,
  };
  const reusableApplyBuffReq = {
    targetId: '',
    sourceId: '',
    buffId: 0,
    level: 1,
    count: 1,
    overrideDurationMs: undefined as number | undefined,
    sourceAttrs: null as AttributeGraph | null,
    targetAttrs: null as AttributeGraph | null,
    combatSec: 0,
    callbacks: undefined as BuffLifecycleCallbacks | undefined,
  };
  const reusablePostEv = {
    kind: 'DealDamage' as 'HitTarget' | 'DealDamage' | 'ReceiveDamage' | 'WasHit' | 'CritHit',
    sourceId: '',
    targetId: '',
    skillId: '',
    skillType: '',
    damageId: 0,
    damageCalType: '',
    damageSubType: '',
    element: '',
    damageValue: 0,
    attackedCount: 0,
    skillAttackCount: 0,
    isCritical: false,
  };
  let postEvInUse = false;
  const reusableInjectReq = {
    targetId: '',
    element: 'Fire' as Parameters<ResonanceLedgerManager['injectGauge']>[0]['element'],
    gain: 0,
    snapshot: undefined as unknown as ResonanceContributionSnapshot,
    combatSec: 0,
    worldSec: 0,
  };
  const reusableDmgInput: {
    route: ReturnType<typeof normalizeDamageRoute>;
    attackerLevel: number;
    sourceValue: number;
    baseScale: number;
    baseFlat: number;
    scaleAmp: number;
    scaleAdd: number;
    extraFlat: number;
    pursuitLevelCoeff: number;
    targetDef: number;
    ignoreDefRatio: number;
    elemPen: number;
    targetElemRes: number;
    resPen: number;
    targetResRes: number;
    dmgAdd: number;
    targetDmgRed: number;
    deepenAdd: number;
    deepenSub: number;
    finalDmgAdd: number;
    finalDmgSub: number;
    finalFlatNet: number;
    critChanceBp: number;
    critDamageBp: number;
    critPolicy: CritPolicy;
    nonBreakDmgRatio: number;
    charBreakCoeffRatio: number;
    resonanceCritRateBp: number;
    resonanceCritAmpBp: number;
    targetStunned: boolean;
    targetNormalDmgRed: number;
    targetBreakDefLoss: number;
    offensiveAssist: boolean;
    rng: SplitMix64;
    targetSurvival: TargetSurvivalState;
  } = {
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 1,
    sourceValue: 0,
    baseScale: 0,
    baseFlat: 0,
    scaleAmp: 0,
    scaleAdd: 0,
    extraFlat: 0,
    pursuitLevelCoeff: 1,
    targetDef: 0,
    ignoreDefRatio: 0,
    elemPen: 0,
    targetElemRes: 0,
    resPen: 0,
    targetResRes: 0,
    dmgAdd: 0,
    targetDmgRed: 0,
    deepenAdd: 0,
    deepenSub: 0,
    finalDmgAdd: 0,
    finalDmgSub: 0,
    finalFlatNet: 0,
    critChanceBp: 500,
    critDamageBp: 5000,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    nonBreakDmgRatio: 0,
    charBreakCoeffRatio: 0,
    resonanceCritRateBp: 500,
    resonanceCritAmpBp: 5000,
    targetStunned: false,
    targetNormalDmgRed: 0,
    targetBreakDefLoss: 1,
    offensiveAssist: offensiveAssistActive,
    rng,
    targetSurvival: primaryTarget.survival,
  };
  const reusableGateActive: {
    activeSkillId: string;
    activeState: CharacterActionState;
    localFrame: number;
  } = {
    activeSkillId: '',
    activeState: undefined as unknown as CharacterActionState,
    localFrame: 0,
  };
  const reusableGateInput: {
    command: CharacterCommandDef;
    actorSpace: string;
    preDefuse: boolean | undefined;
    actorTags: ReadonlySet<number>;
    teamResources: Readonly<Record<string, number>>;
    cooldowns: SkillCooldownManager;
    protectState: ProtectWindowState;
    active: { readonly activeSkillId: string; readonly activeState: CharacterActionState; readonly localFrame: number } | null;
    skipDetail: boolean;
    isFront: boolean;
    allowOffFieldStart: boolean;
  } = {
    command: undefined as unknown as CharacterCommandDef,
    actorSpace: '',
    preDefuse: undefined,
    actorTags: undefined as unknown as ReadonlySet<number>,
    teamResources,
    cooldowns: undefined as unknown as SkillCooldownManager,
    protectState: undefined as unknown as ProtectWindowState,
    active: null,
    skipDetail: skipOutcomeRecords,
    isFront: true,
    allowOffFieldStart: false,
  };
  let settleDepth = 0;
  interface MutableSettleParams {
    actor: ActorRuntime;
    targetId: string;
    attackId: number;
    skillId: string;
    commandId: string;
    castId: number | undefined;
    omitEventCastId: boolean;
    epoch: number | undefined;
    stateName: string | undefined;
    localFrame: number;
    skillLevelOverride: number | undefined;
    dynamicFlatOverride: number | undefined;
    dynamicScaleOverride: number | undefined;
    attrsOverride: AttributeGraph | undefined;
    sourceKind: 'direct' | 'customizer' | 'bonus_30035' | 'summon';
    attackedCount: number;
    skillAttackCount: number;
    manualCrit: string | undefined;
    parentCommandId: string | undefined;
    parentCastId: number | undefined;
    parentSkillId: string | undefined;
    parentSource: string | undefined;
    parentEventSeq: number | undefined;
    summonId: string | undefined;
  }
  const settleParamsPool: MutableSettleParams[] = [];
  const settleResultPool: {
    skillLv: number;
    settled: boolean;
    lastHitOverride: ActiveHitSnapshotOverride | undefined;
    ledgerEntry: MutableDamageLedgerEntry | undefined;
  }[] = [];
  const preEvPool: {
    kind: 'Immediate_DealDamage' | 'Immediate_ReceiveDamage' | 'Immediate_CritHit';
    sourceId: string;
    targetId: string;
    skillId: string;
    skillType: string;
    damageId: number;
    damageCalType: string;
    damageSubType: string;
    element: string;
    attackedCount: number;
    skillAttackCount: number;
    isCritical: boolean | undefined;
    hitOverride: ActiveHitSnapshotOverride | undefined;
  }[] = [];
  for (let d = 0; d < 8; d++) {
    settleParamsPool[d] = {
      actor: undefined as unknown as ActorRuntime,
      targetId: '',
      attackId: 0,
      skillId: '',
      commandId: '',
      castId: undefined,
      omitEventCastId: false,
      epoch: undefined,
      stateName: undefined,
      localFrame: 0,
      skillLevelOverride: undefined,
      dynamicFlatOverride: undefined,
      dynamicScaleOverride: undefined,
      attrsOverride: undefined,
      sourceKind: 'direct',
      attackedCount: 0,
      skillAttackCount: 0,
      manualCrit: undefined,
      parentCommandId: undefined,
      parentCastId: undefined,
      parentSkillId: undefined,
      parentSource: undefined,
      parentEventSeq: undefined,
      summonId: undefined,
    };
    settleResultPool[d] = { skillLv: 1, settled: false, lastHitOverride: undefined, ledgerEntry: undefined };
    preEvPool[d] = {
      kind: 'Immediate_DealDamage',
      sourceId: '',
      targetId: '',
      skillId: '',
      skillType: '',
      damageId: 0,
      damageCalType: '',
      damageSubType: '',
      element: '',
      attackedCount: 0,
      skillAttackCount: 0,
      isCritical: undefined,
      hitOverride: undefined,
    };
  }
  const acquireSettleParams = (): MutableSettleParams => {
    const p = settleParamsPool[settleDepth];
    if (p !== undefined) {
      p.castId = undefined;
      p.omitEventCastId = false;
      p.epoch = undefined;
      p.stateName = undefined;
      p.skillLevelOverride = undefined;
      p.dynamicFlatOverride = undefined;
      p.dynamicScaleOverride = undefined;
      p.attrsOverride = undefined;
      p.manualCrit = undefined;
      p.parentCommandId = undefined;
      p.parentCastId = undefined;
      p.parentSkillId = undefined;
      p.parentSource = undefined;
      p.parentEventSeq = undefined;
      p.summonId = undefined;
      return p;
    }
    return {
      actor: undefined as unknown as ActorRuntime,
      targetId: '',
      attackId: 0,
      skillId: '',
      commandId: '',
      castId: undefined,
      omitEventCastId: false,
      epoch: undefined,
      stateName: undefined,
      localFrame: 0,
      skillLevelOverride: undefined,
      dynamicFlatOverride: undefined,
      dynamicScaleOverride: undefined,
      attrsOverride: undefined,
      sourceKind: 'direct',
      attackedCount: 0,
      skillAttackCount: 0,
      manualCrit: undefined,
      parentCommandId: undefined,
      parentCastId: undefined,
      parentSkillId: undefined,
      parentSource: undefined,
      parentEventSeq: undefined,
      summonId: undefined,
    };
  };
  let simpleEvDepth = 0;
  const simpleEvPool: {
    kind: 'ActiveSkill' | 'CloseSkill' | 'AcquireBuff' | 'BuffExpire' | 'AbnormalEnterFinalState';
    sourceId: string | undefined;
    targetId: string | undefined;
    skillId: string | undefined;
    skillType: string | undefined;
    buffId: number | undefined;
    element: string | undefined;
    damageId: number | undefined;
  }[] = [];
  for (let d = 0; d < 8; d++) {
    simpleEvPool[d] = {
      kind: 'ActiveSkill',
      sourceId: undefined,
      targetId: undefined,
      skillId: undefined,
      skillType: undefined,
      buffId: undefined,
      element: undefined,
      damageId: undefined,
    };
  }
  const dispatchSimpleAffixEv = (
    kind: 'ActiveSkill' | 'CloseSkill' | 'AcquireBuff' | 'BuffExpire' | 'AbnormalEnterFinalState',
    sourceId?: string,
    targetId?: string,
    skillId?: string,
    skillType?: string,
    buffId?: number,
    element?: string,
    damageId?: number,
  ): void => {
    const d = simpleEvDepth++;
    const ev = simpleEvPool[d] ?? {
      kind,
      sourceId,
      targetId,
      skillId,
      skillType,
      buffId,
      element,
      damageId,
    };
    ev.kind = kind;
    ev.sourceId = sourceId;
    ev.targetId = targetId;
    ev.skillId = skillId;
    ev.skillType = skillType;
    ev.buffId = buffId;
    ev.element = element;
    ev.damageId = damageId;
    try {
      affixVm.dispatchEvent(ev, affixHost);
    } finally {
      simpleEvDepth -= 1;
    }
  };
  let hitOverrideDepth = 0;
  const hitOverridePool: ActiveHitSnapshotOverride[] = [];
  const acquireHitOverride = (): ActiveHitSnapshotOverride => {
    const d = hitOverrideDepth++;
    let obj = hitOverridePool[d];
    if (!obj) {
      obj = {
        attackerBpDelta: {},
        targetBpDelta: {},
        attackerFlatDelta: {},
        targetFlatDelta: {},
      };
      hitOverridePool[d] = obj;
    } else {
      clearStringRecord(obj.attackerBpDelta);
      clearStringRecord(obj.targetBpDelta);
      clearStringRecord(obj.attackerFlatDelta);
      clearStringRecord(obj.targetFlatDelta);
      obj.forceCrit = undefined;
      obj.routeOverride = undefined;
    }
    return obj;
  };
  const releaseHitOverride = (): void => {
    hitOverrideDepth -= 1;
  };
  let curFrame = 0;
  let curSubStep = 0;
  let acceptedCommands = 0;
  let rejectedCommands = 0;
  let skippedCommands = 0;
  let unreachedCommands = 0;
  let acceptedSwitches = 0;
  let coaxialSwitchCount = 0;
  let rejectedSwitches = 0;
  let totalHits = 0;
  let critHits = 0;
  let nonCritHits = 0;
  let totalDamageRaw = 0;
  let totalPopupDamage = 0;
  const actorPopupDmg = new Float64Array(Math.max(1, actorList.length));
  const addActorPopupDmg = (aid: string, dmg: number): void => {
    if (minimalMetricsOnly) return;
    for (let i = 0; i < actorList.length; i++) {
      if (actorList[i]!.characterId === aid) {
        actorPopupDmg[i]! += dmg;
        return;
      }
    }
  };
  let totalActualHpLoss = 0;
  let totalShieldAbsorbed = 0;
  let totalEffectiveHeal = 0;
  let totalOverheal = 0;
  let hitStopCount = 0;
  let enemyCastCount = 0;
  let enemyWarningCount = 0;
  let enemyHitCount = 0;
  let enemyVulnerableWindowCount = 0;
  let enemyClashParryCount = 0;
  let lastEnemyWarningType: string | null = null;
  let guardAborted = false;
  let frameEvents = 0;
  let runEvents = 0;
  let lastCommand = '';
  const limitReached = new Error('Combat event limit');
  const commandsById = new Map(scenario.commands.map(c => [c.id, c]));
  // Charge before allocating trace payloads, including in headless and MC runs.
  function recordEvent(): boolean {
    if (++frameEvents > 4096 || ++runEvents > MAX_EVENTS_PER_RUN) {
      guardAborted = true;
      const chain: string[] = [];
      let cmd = commandsById.get(lastCommand);
      while (cmd && chain.length < commandsById.size) {
        chain.push(cmd.id);
        cmd = cmd.anchor.type === 'relative' ? commandsById.get(cmd.anchor.afterCmdId) : undefined;
      }
      const message = `Frame ${curFrame}, events ${frameEvents}, run ${runEvents}, command chain ${chain.reverse().join(' -> ')}`;
      runtimeIssues.push({ severity: 'error', code: frameEvents > 4096 ? 'GUARD_FRAME_EVENTS_EXCEEDED' : 'GUARD_RUN_EVENTS_EXCEEDED', message });
      throw limitReached;
    }
    return collectTrace;
  }

  const syncActorMaxHpChange = (actorId: string): void => {
    const a = actors.get(actorId);
    if (!a) return;
    const curMaxHp = Math.max(1, a.attrs.getCombatFloat('MAXHP'));
    if (Math.abs(curMaxHp - a.lastMaxHp) > 1e-6) {
      const delta = curMaxHp - a.lastMaxHp;
      a.lastMaxHp = curMaxHp;
      a.survival.maxHp = curMaxHp;
      if (delta > 0) a.survival.currentHp = Math.min(curMaxHp, a.survival.currentHp + delta);
      else a.survival.currentHp = Math.min(curMaxHp, a.survival.currentHp);
      customizers.get(actorId)?.onMaxHpChanged?.(curMaxHp);
    }
  };

  const applyBuffShieldIfPresent = (inst: BuffInstance): void => {
    const shieldId = inst.def.shieldId;
    if (shieldId <= 0) return;
    const shDef = pack.core.shields?.[String(shieldId)];
    if (!shDef) return;
    const srcActor = actors.get(shDef.sourceAttrTarget ? inst.targetId : inst.sourceId);
    if (!srcActor) return;
    const lvIdx = Math.min(Math.max(0, inst.level - 1), Math.max(0, shDef.ratesByLevel.length - 1));
    const ratePct = shDef.ratesByLevel[lvIdx] ?? 0;
    const baseFlat = shDef.baseByLevel[lvIdx] ?? 0;
    const srcVal =
      shDef.sourceAttr === 'DEF'
        ? srcActor.attrs.getCombatFloat('DEF')
        : shDef.sourceAttr === 'ATK'
          ? srcActor.attrs.getCombatFloat('ATK')
          : shDef.sourceAttr === 'MAXHP'
            ? srcActor.attrs.getCombatFloat('MAXHP')
            : 0;
    const amount = computeShieldAmount(srcVal, ratePct / 100, baseFlat, 1);
    if (amount <= 0) return;

    const shieldKey = `shield_${shieldId}`;
    if (shDef.isTeamShield) {
      const matKey = `${curFrame}:${curSubStep}:${simClock.combatSec}:${inst.buffId}:${inst.sourceId}`;
      const existing = playerTeamShields.find((s) => s.id === shieldKey && s.sourceKind === 'buff');
      if (existing && existing.lastMaterializedKey === matKey) {
        // Same AllTeam buff application attaching additional team members: bind source instance without double-applying
        existing.boundBuffInstanceIds?.add(inst.instanceId);
        return;
      }
      if (existing) {
        existing.remaining = amount;
        existing.lastMaterializedKey = matKey;
        existing.boundBuffInstanceIds?.add(inst.instanceId);
      } else {
        playerTeamShields.push({
          id: shieldKey,
          isTeamShield: true,
          remaining: amount,
          shieldId,
          sourceKind: 'buff',
          boundBuffInstanceIds: new Set([inst.instanceId]),
          lastMaterializedKey: matKey,
        });
      }
    } else {
      const tgtActor = actors.get(inst.targetId);
      const tgtEnemy = !tgtActor ? targets.get(inst.targetId) : undefined;
      const pool = tgtActor ? tgtActor.survival.personalShields : tgtEnemy?.survival.personalShields;
      if (!pool) return;
      const existing = pool.find((s) => s.id === shieldKey && s.sourceKind === 'buff');
      if (existing) {
        existing.remaining = amount;
        existing.boundBuffInstanceIds?.add(inst.instanceId);
      } else {
        pool.push({
          id: shieldKey,
          isTeamShield: false,
          remaining: amount,
          shieldId,
          sourceKind: 'buff',
          boundBuffInstanceIds: new Set([inst.instanceId]),
        });
      }
    }

    if (recordEvent()) {
      pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.TeamShieldApplied, inst.sourceId, {
        detail: `shieldId=${shieldId} team=${shDef.isTeamShield} lv=${inst.level} amount=${amount.toFixed(4)}`,
      });
    }
    const eventTargetId =
      shDef.isTeamShield && actors.has(inst.sourceId) ? inst.sourceId : inst.targetId;
    affixVm.dispatchEvent(
      { kind: 'ShieldAdded', sourceId: inst.sourceId, targetId: eventTargetId, shieldValue: amount },
      makeAffixHost(),
    );
    affixVm.dispatchEvent(
      { kind: 'ShieldApplied', sourceId: inst.sourceId, targetId: eventTargetId, shieldValue: amount },
      makeAffixHost(),
    );
  };

  const detachBuffShieldSource = (inst: BuffInstance, reason: string): void => {
    const shieldId = inst.def.shieldId;
    if (shieldId <= 0) return;
    const shDef = pack.core.shields?.[String(shieldId)];
    const pool = shDef?.isTeamShield
      ? playerTeamShields
      : (actors.get(inst.targetId)?.survival.personalShields ??
          targets.get(inst.targetId)?.survival.personalShields);
    if (!pool || pool.length === 0) return;
    for (let i = pool.length - 1; i >= 0; i--) {
      const sh = pool[i]!;
      if (sh.sourceKind !== 'buff' || !sh.boundBuffInstanceIds?.has(inst.instanceId)) continue;
      sh.boundBuffInstanceIds.delete(inst.instanceId);
      if (sh.boundBuffInstanceIds.size === 0) {
        const lostRemaining = sh.remaining;
        sh.remaining = 0;
        pool.splice(i, 1);
        if (lostRemaining > 1e-8 && recordEvent()) {
          pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.ShieldExpired, inst.targetId, {
            reasonCode: reason,
            detail: `shieldId=${shieldId} team=${sh.isTeamShield} buff=${inst.buffId} expiredRemaining=${lostRemaining.toFixed(4)}`,
          });
        }
      }
    }
  };

  const pushEvent = (
    frame: number,
    subStep: number,
    worldSec: number,
    actorLocalFrame: number | null,
    kind: SimEventKind,
    actorId: string,
    extra?: Omit<
      SimEvent,
      'seq' | 'frame' | 'subStep' | 'worldMs' | 'combatMs' | 'actorLocalFrame' | 'kind' | 'actorId'
    >,
  ): void => {
    seq += 1;
    events.push({
      seq,
      frame,
      subStep,
      worldMs: roundMs(worldSec),
      combatMs: roundMs(simClockF64[0]!),
      actorLocalFrame,
      kind,
      actorId,
      ...extra,
    });
  };

  const setCmdOutcome = (
    commandId: string,
    status: CommandOutcome['status'],
    frame: number | null,
    worldMs: number | null,
    actorLocalFrame: number | null,
    castId: number | null,
    reasonCode: string | null,
    detail: string,
  ): void => {
    commandOutcomes[commandId] = {
      commandId,
      status,
      frame,
      worldMs,
      actorLocalFrame,
      castId,
      reasonCode,
      detail,
    };
  };

  const isSupportedEnemyTargetModAttr = (rawAttr: string): boolean => {
    const norm = normalizeAttributeModifier(rawAttr, 'in');
    if (
      norm.kind !== 'rateBp' &&
      (norm.baseAttr === 'DEF' || norm.baseAttr === 'MAXHP' || norm.baseAttr === 'ATK')
    ) {
      return true;
    }
    const base = norm.baseAttr;
    if (
      base === 'DEF_Damage_Sub_Rate' ||
      base === 'DEF_Damage_Less_Rate' ||
      base === 'DEF_FinalDamage_Sub_Rate' ||
      base === 'DEF_FinalDamage_Sub_Value' ||
      base === 'DEF_ElementDamage_Res' ||
      base === 'DEF_Stun_Sub_Rate' ||
      base === 'DEF_Stagger_Add_Rate' ||
      base === 'DEF_Bleed_Add_Rate' ||
      base === 'DEF_Pursue_Catalyst'
    ) {
      return true;
    }
    return /^DEF_(Fire|Ice|Thunder|Gravity|Radiation|Silver|BlackIron|BaseAttack|ChargeAttack|FocusAttack|SelfSkill|Ultimate|ChainSkill|Execute)(Damage_Sub_Rate|Damage_Less_Rate|_Res|Damage_Res)$/.test(
      base,
    );
  };

  const buffCallbacks: BuffLifecycleCallbacks = {
    onBuffAcquired(inst, refreshed) {
      syncActorMaxHpChange(inst.targetId);
      if (inst.def.shieldId > 0) {
        applyBuffShieldIfPresent(inst);
      }
      if (!minimalMetricsOnly && targets.has(inst.targetId)) {
        const relied = inst.def.reliedOn;
        if (relied.length > 0 && !relied.some((rid) => buffs.getBuffStacks(inst.targetId, rid) > 0)) {
          pushDiagnosticWarning(
            `relied:${inst.targetId}:${inst.buffId}`,
            'BUFF_PREREQUISITE_UNMET',
            `Target ${inst.targetId} acquired buff ${inst.buffId} without active prerequisite [${relied.join(',')}]`,
            `enemy.${inst.targetId}.buff.${inst.buffId}`,
          );
        }
        for (let mi = 0; mi < inst.def.modifiers.length; mi++) {
          const mod = inst.def.modifiers[mi]!;
          if (!isSupportedEnemyTargetModAttr(mod.attr)) {
            pushDiagnosticWarning(
              `unsupmod:${inst.targetId}:${inst.buffId}:${mod.attr}`,
              'TARGET_BUFF_MODIFIER_UNSUPPORTED',
              `Target ${inst.targetId} buff ${inst.buffId} modifier ${mod.attr} does not affect enemy damage-taken settlement`,
              `enemy.${inst.targetId}.buff.${inst.buffId}`,
            );
          }
        }
      }
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffAcquired, inst.targetId, {
          buffChange: { instanceId: inst.instanceId, buffId: inst.buffId, stacks: inst.stacks,
            sourceId: inst.sourceId, durationSec: inst.isInfinite ? undefined : inst.fullDurationSec },
          detail: `buff=${inst.buffId} stacks=${inst.stacks} src=${inst.sourceId} refreshed=${refreshed}`,
        });
      }
    },
    onBuffExpired(inst, remainingStacks) {
      syncActorMaxHpChange(inst.targetId);
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffExpired, inst.targetId, {
          buffChange: { instanceId: inst.instanceId, buffId: inst.buffId, stacks: remainingStacks },
          detail: `buff=${inst.buffId} remainingStacks=${remainingStacks}`,
        });
      }
      if (inst.def.shieldId > 0 && (inst._removed || remainingStacks === 0)) {
        detachBuffShieldSource(inst, 'BUFF_EXPIRED');
      }
      if (affixVm.hasListeners('BuffExpire')) {
        dispatchSimpleAffixEv('BuffExpire', inst.sourceId, inst.targetId, undefined, undefined, inst.buffId);
      }
    },
    onBuffRemoved(inst, removedStacks, reason) {
      syncActorMaxHpChange(inst.targetId);
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffRemoved, inst.targetId, {
          buffChange: { instanceId: inst.instanceId, buffId: inst.buffId, stacks: inst._removed ? 0 : inst.stacks },
          reasonCode: reason,
          detail: `buff=${inst.buffId} removedStacks=${removedStacks}`,
        });
      }
      if (inst.def.shieldId > 0 && inst._removed) {
        detachBuffShieldSource(inst, reason);
      }
    },
    onBuffPausedBg(inst) {
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffPausedBg, inst.targetId, {
          reasonCode: 'BUFF_PAUSED_BG_13',
          detail: `buff=${inst.buffId}`,
        });
      }
    },
    onBuffResumedFg(inst) {
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffResumedFg, inst.targetId, {
          reasonCode: 'BUFF_RESUMED_FG_14',
          detail: `buff=${inst.buffId}`,
        });
      }
    },
    onBuffDotTick(inst, dotDamageId, dotHealId) {
      const atkId = dotDamageId > 0 ? dotDamageId : dotHealId;
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.BuffDotTick, inst.targetId, {
          attackId: atkId > 0 ? atkId : undefined,
          detail: `buff=${inst.buffId} stacks=${inst.stacks} src=${inst.sourceId}`,
        });
      }
      if (atkId > 0) {
        const atkDef = getAttackDef(atkId, pack.core.attacks[atkId] ? undefined : 'buff.' + inst.buffId);
        const srcActor = actors.get(inst.sourceId);
        const targetEnemy = targets.get(inst.targetId);
        const targetPlayer = !targetEnemy ? actors.get(inst.targetId) : undefined;
        if (targetEnemy && !isTargetAlive(targetEnemy)) {
          // B04: Dead finite-HP targets do not receive subsequent DoT ticks
        } else if (atkDef && srcActor && (targetEnemy || targetPlayer)) {
          const targetSurvival = targetPlayer ? targetPlayer.survival : targetEnemy!.survival;
          const targetAttrs = targetPlayer ? targetPlayer.attrs : targetEnemy!.attrs;
          const resolvedTargetId = targetPlayer ? targetPlayer.characterId : targetEnemy!.targetId;
          const snap = inst.sourceSnapshot;
          const sourceValue =
            snap && (atkDef.sourceAttr === 'Causer_ATK' || atkDef.sourceAttr === 'Owner_ATK') && snap['ATK'] !== undefined
              ? snap['ATK'] / 10_000
              : snap && (atkDef.sourceAttr === 'Causer_DEF' || atkDef.sourceAttr === 'Owner_DEF') && snap['DEF'] !== undefined
                ? snap['DEF'] / 10_000
                : snap && (atkDef.sourceAttr === 'Causer_MAXHP' || atkDef.sourceAttr === 'Owner_MAXHP') && snap['MAXHP'] !== undefined
                  ? snap['MAXHP'] / 10_000
                  : resolveSourceAttrValue(atkDef.sourceAttr, srcActor.attrs, targetSurvival);
          const lv = Math.max(1, Math.trunc(inst.level));
          const scaleIdx = Math.min(Math.max(0, lv - 1), Math.max(0, atkDef.scaleByLevel.length - 1));
          const flatIdx = Math.min(Math.max(0, lv - 1), Math.max(0, atkDef.flatByLevel.length - 1));
          const baseScale = atkDef.scaleByLevel[scaleIdx] ?? 0;
          const baseFlat = atkDef.flatByLevel[flatIdx] ?? 0;
          const route =
            dotHealId > 0 && dotDamageId <= 0
              ? DAMAGE_ROUTE.Heal
              : normalizeDamageRoute(atkDef.route);

          const dotElemKeys = getElemAttrKeys(atkDef.element);
          const dotSkillKeys = getSkillAttrKeys(atkDef.skillType);
          const readDotSrcBp = (attr: string): number =>
            snap !== null ? (snap[attr] ?? 0) : srcActor.attrs.getRateBp(attr);
          const dotScaleAmp =
            dotSkillKeys && dotSkillKeys.scaleAmp
              ? readDotSrcBp(dotSkillKeys.scaleAmp) / 10_000
              : 0;
          const dotScaleAdd =
            dotSkillKeys && dotSkillKeys.scaleAdd
              ? readDotSrcBp(dotSkillKeys.scaleAdd) / 10_000
              : 0;
          const dotExtraFlat =
            dotSkillKeys && dotSkillKeys.extraFlat ? readDotSrcBp(dotSkillKeys.extraFlat) : 0;
          const dotDmgAdd =
            (readDotSrcBp('ATK_Damage_Add_Rate') +
              (dotSkillKeys && dotSkillKeys.dmgAdd ? readDotSrcBp(dotSkillKeys.dmgAdd) : 0) +
              (dotElemKeys ? readDotSrcBp(dotElemKeys.dmgAdd) : 0)) /
            10_000;
          const dotTargetDmgRed =
            (targetAttrs.getRateBp('DEF_Damage_Sub_Rate') +
              (dotSkillKeys && dotSkillKeys.defSub ? targetAttrs.getRateBp(dotSkillKeys.defSub) : 0) +
              (dotElemKeys ? targetAttrs.getRateBp(dotElemKeys.defSub) : 0)) /
            10_000;
          const dotDeepenAdd =
            (readDotSrcBp('ATK_Damage_Extra_Rate') +
              (dotSkillKeys && dotSkillKeys.deepen ? readDotSrcBp(dotSkillKeys.deepen) : 0) +
              (dotElemKeys ? readDotSrcBp(dotElemKeys.deepen) : 0)) /
            10_000;
          const dotDeepenSub =
            (targetAttrs.getRateBp('DEF_Damage_Less_Rate') +
              (dotSkillKeys && dotSkillKeys.defLess ? targetAttrs.getRateBp(dotSkillKeys.defLess) : 0) +
              (dotElemKeys ? targetAttrs.getRateBp(dotElemKeys.defLess) : 0)) /
            10_000;
          const dotElemPen = dotElemKeys ? readDotSrcBp(dotElemKeys.pen) / 10_000 : 0;
          const dotTargetElemRes =
            (targetPlayer ? 0 : resistance(targetEnemy!, atkDef.element)) +
            (dotElemKeys ? targetAttrs.getRateBp(dotElemKeys.defRes) / 10_000 : 0);
          const dotResPen = readDotSrcBp('ATK_ElementDamage_Spec') / 10_000;
          const dotTargetResRes =
            (targetPlayer ? 0 : targetEnemy!.resonanceRes) +
            targetAttrs.getRateBp('DEF_ElementDamage_Res') / 10_000;

          reusableDotDmgInput.route = route;
          reusableDotDmgInput.attackerLevel = srcActor.level;
          reusableDotDmgInput.sourceValue = sourceValue;
          reusableDotDmgInput.baseScale = baseScale;
          reusableDotDmgInput.baseFlat = baseFlat;
          reusableDotDmgInput.scaleAmp = dotScaleAmp;
          reusableDotDmgInput.scaleAdd = dotScaleAdd;
          reusableDotDmgInput.extraFlat = dotExtraFlat;
          reusableDotDmgInput.stacks = inst.stacks;
          reusableDotDmgInput.targetDef = targetPlayer
            ? targetPlayer.attrs.getCombatFloat('DEF')
            : Math.max(0, targetEnemy!.attrs.getCombatFloat('DEF'));
          reusableDotDmgInput.ignoreDefRatio = readDotSrcBp('ATK_IgnoreTargetDefence') / 10_000;
          reusableDotDmgInput.dmgAdd = dotDmgAdd;
          reusableDotDmgInput.targetDmgRed = dotTargetDmgRed;
          reusableDotDmgInput.deepenAdd = dotDeepenAdd;
          reusableDotDmgInput.deepenSub = dotDeepenSub;
          reusableDotDmgInput.elemPen = dotElemPen;
          reusableDotDmgInput.targetElemRes = dotTargetElemRes;
          reusableDotDmgInput.resPen = dotResPen;
          reusableDotDmgInput.targetResRes = dotTargetResRes;
          reusableDotDmgInput.critChanceBp = readDotSrcBp('ATK_CriticalChance');
          reusableDotDmgInput.critDamageBp = readDotSrcBp('ATK_CriticalDamage');
          reusableDotDmgInput.critPolicy = critPolicy;
          reusableDotDmgInput.nonBreakDmgRatio = readDotSrcBp('ATK_NonBreakDamage') / 10_000;
          reusableDotDmgInput.charBreakCoeffRatio = srcActor.shard.breakCoefficientBp / 10_000;
          reusableDotDmgInput.resonanceCritRateBp = readDotSrcBp('ATK_Abn_CriticalChance');
          reusableDotDmgInput.resonanceCritAmpBp = readDotSrcBp('ATK_Abn_CriticalDamage');
          reusableDotDmgInput.targetStunned = targetPlayer ? false : targetEnemy!.stunned;
          reusableDotDmgInput.targetBreakDefLoss = targetPlayer ? 1 : targetEnemy!.breakDefLoss;
          reusableDotDmgInput.finalDmgAdd = readDotSrcBp('ATK_FinalDamage_Add_Rate') / 10_000;
          reusableDotDmgInput.finalDmgSub = targetAttrs.getRateBp('DEF_FinalDamage_Sub_Rate') / 10_000;
          reusableDotDmgInput.finalFlatNet =
            readDotSrcBp('ATK_FinalDamage_Add_Value') - targetAttrs.getRateBp('DEF_FinalDamage_Sub_Value');
          reusableDotDmgInput.healerOutHealBonus =
            route === DAMAGE_ROUTE.Heal ? readDotSrcBp('ATK_Heal_Add_Rate') / 10_000 : 0;
          reusableDotDmgInput.targetInHealBonus =
            route === DAMAGE_ROUTE.Heal ? targetAttrs.getRateBp('DEF_Heal_Add_Rate') / 10_000 : 0;
          reusableDotDmgInput.offensiveAssist =
            offensiveAssistActive && !targetPlayer && route !== DAMAGE_ROUTE.Heal;
          reusableDotDmgInput.targetSurvival = targetSurvival;

          const beforeHp = targetSurvival.currentHp;
          const breakdown = collectTrace
            ? settleDamage(reusableDotDmgInput)
            : settleDamageInto(reusableDotDmgInput, reusableDotBreakdown);
          if (targetEnemy) notifyKill(targetEnemy, beforeHp, srcActor.characterId);

          if (route === DAMAGE_ROUTE.Heal) {
            totalEffectiveHeal += breakdown.effectiveHeal;
            totalOverheal += breakdown.overheal;
            if (targetPlayer) {
              targetPlayer.effectiveHealReceived += breakdown.effectiveHeal;
              targetPlayer.overhealReceived += breakdown.overheal;
            }
            if (recordEvent()) {
              pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.DamageSettled, srcActor.characterId, {
                attackId: atkId,
                detail: `dot heal buff=${inst.buffId} tgt=${resolvedTargetId} stacks=${inst.stacks} effHeal=${breakdown.effectiveHeal.toFixed(4)} overheal=${breakdown.overheal.toFixed(4)}`,
              });
              damageLedger.push({
                eventSeq: seq,
                frame: curFrame,
                worldMs: roundMs(simClock.worldSec),
                actorLocalFrame: 0,
                actorId: srcActor.characterId,
                targetId: resolvedTargetId,
                commandId: `buff:${inst.buffId}`,
                skillId: `buff:${inst.buffId}`,
                attackId: atkId,
                skillLevel: inst.level,
                sourceAttr: atkDef.sourceAttr,
                source: 'buff_dot',
                breakdown,
              });
            }
            const totalHealed = breakdown.effectiveHeal + breakdown.overheal;
            if (Math.abs(targetSurvival.currentHp - beforeHp) > 1e-6 && affixVm.hasListeners('AttributeChanged')) {
              affixVm.dispatchEvent(
                {
                  kind: 'AttributeChanged',
                  sourceId: srcActor.characterId,
                  targetId: resolvedTargetId,
                  attributeName: 'HP',
                  oldValue: beforeHp,
                  newValue: targetSurvival.currentHp,
                },
                makeAffixHost(),
              );
            }
            if (totalHealed > 0) {
              if (affixVm.hasListeners('ApplyHeal')) {
                affixVm.dispatchEvent(
                  { kind: 'ApplyHeal', sourceId: srcActor.characterId, targetId: resolvedTargetId, healValue: totalHealed },
                  makeAffixHost(),
                );
              }
              if (affixVm.hasListeners('ReceiveHeal')) {
                affixVm.dispatchEvent(
                  { kind: 'ReceiveHeal', sourceId: srcActor.characterId, targetId: resolvedTargetId, healValue: totalHealed },
                  makeAffixHost(),
                );
              }
            }
          } else if (targetPlayer) {
            targetPlayer.damageTakenRaw += breakdown.finalDamageRaw;
            targetPlayer.damageAbsorbedByShield += breakdown.shieldAbsorbed;
            targetPlayer.actualHpLoss += breakdown.actualHpLoss;
            if (recordEvent()) {
              pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.PlayerDamageTaken, targetPlayer.characterId, {
                attackId: atkId,
                detail: `dot buff=${inst.buffId} incoming=${breakdown.preShieldDamage.toFixed(2)} shieldAbs=${breakdown.shieldAbsorbed.toFixed(2)} hpLoss=${breakdown.actualHpLoss.toFixed(2)}`,
              });
            }
            if (Math.abs(targetPlayer.survival.currentHp - beforeHp) > 1e-6 && affixVm.hasListeners('AttributeChanged')) {
              affixVm.dispatchEvent(
                {
                  kind: 'AttributeChanged',
                  sourceId: srcActor.characterId,
                  targetId: targetPlayer.characterId,
                  attributeName: 'HP',
                  oldValue: beforeHp,
                  newValue: targetPlayer.survival.currentHp,
                },
                makeAffixHost(),
              );
            }
          } else if (targetEnemy) {
            totalHits += 1;
            if (breakdown.critTriggered) critHits += 1;
            else nonCritHits += 1;
            totalDamageRaw += breakdown.finalDamageRaw;
            totalPopupDamage += breakdown.popupDamage;
            addActorPopupDmg(srcActor.characterId, breakdown.popupDamage);
            if (simClockF64[1]! > simClockF64[5]!) simClockF64[5] = simClockF64[1]!;
            totalActualHpLoss += breakdown.actualHpLoss;
            totalShieldAbsorbed += breakdown.shieldAbsorbed;
            targetEnemy.damageTakenRaw += breakdown.finalDamageRaw;
            targetEnemy.popupDamageTaken += breakdown.popupDamage;
            targetEnemy.hitsTaken += 1;
            if (recordEvent()) {
              buffs.recordQualifiedHit(srcActor.characterId, targetEnemy.targetId, breakdown.finalDamageRaw);
              pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.DamageSettled, srcActor.characterId, {
                attackId: atkId,
                detail: `dot buff=${inst.buffId} stacks=${inst.stacks} popup=${breakdown.popupDamage} raw=${breakdown.finalDamageRaw.toFixed(4)}`,
              });
              damageLedger.push({
                eventSeq: seq,
                frame: curFrame,
                worldMs: roundMs(simClock.worldSec),
                actorLocalFrame: 0,
                actorId: srcActor.characterId,
                targetId: targetEnemy.targetId,
                commandId: `buff:${inst.buffId}`,
                skillId: `buff:${inst.buffId}`,
                attackId: atkId,
                skillLevel: inst.level,
                sourceAttr: atkDef.sourceAttr,
                source: 'buff_dot',
                breakdown,
              });
            }
          }
        }
      }
      if (affixVm.hasListeners('BuffDotSettle')) {
        affixVm.dispatchEvent(
          {
            kind: 'BuffDotSettle',
            sourceId: inst.sourceId,
            targetId: inst.targetId,
            buffId: inst.buffId,
            dotDamageId,
            dotHealId,
          },
          makeAffixHost(),
        );
      }
    },
  };

  const settleResonanceStrike = (strike: ScheduledResonanceStrike): void => {
    const isPrimaryOnly = strike.targetMode === 'primary';
    const isOtherOnly = strike.targetMode === 'other_targets';
    const nDest = isPrimaryOnly ? 1 : enemyTargetIds.length;
    if (nDest === 0) return;

    const sourceKind: DamageLedgerEntry['source'] =
      strike.route === DAMAGE_ROUTE.ResonanceDot ? 'resonance_dot' : 'resonance_instant';

    for (let ti = 0; ti < nDest; ti++) {
      const tid = isPrimaryOnly ? strike.primaryTargetId : enemyTargetIds[ti]!;
      if (isOtherOnly && tid === strike.primaryTargetId) continue;
      const tgt = targets.get(tid);
      if (!tgt || !isTargetAlive(tgt)) continue;
      const elemKeys = getElemAttrKeys(strike.element);
      const tgtElemRes =
        resistance(tgt, strike.element) +
        (elemKeys ? tgt.attrs.getRateBp(elemKeys.defRes) / 10_000 : 0);
      const tgtResRes =
        tgt.resonanceRes + tgt.attrs.getRateBp('DEF_ElementDamage_Res') / 10_000;
      const tgtElemDmgRed =
        (tgt.attrs.getRateBp('DEF_Damage_Sub_Rate') +
          (elemKeys ? tgt.attrs.getRateBp(elemKeys.defSub) : 0)) /
        10_000;
      const tgtDeepenSub =
        (tgt.attrs.getRateBp('DEF_Damage_Less_Rate') +
          (elemKeys ? tgt.attrs.getRateBp(elemKeys.defLess) : 0)) /
        10_000;
      const tgtFinalSub = tgt.attrs.getRateBp('DEF_FinalDamage_Sub_Rate') / 10_000;
      const resFinalFlatNet =
        strike.blended.finalFlatAdd - tgt.attrs.getRateBp('DEF_FinalDamage_Sub_Value');
      reusableResDmgInput.route = strike.route;
      reusableResDmgInput.attackerLevel = strike.blended.attackerLevel;
      reusableResDmgInput.sourceValue = strike.blended.atk;
      reusableResDmgInput.baseScale = strike.baseScale;
      reusableResDmgInput.targetDef = Math.max(0, tgt.attrs.getCombatFloat('DEF'));
      reusableResDmgInput.dmgAdd = strike.blended.dmgAddRatio;
      reusableResDmgInput.targetDmgRed = tgtElemDmgRed;
      reusableResDmgInput.deepenAdd = strike.blended.deepenAddRatio;
      reusableResDmgInput.deepenSub = tgtDeepenSub;
      reusableResDmgInput.elemPen = strike.blended.elemPenRatio;
      reusableResDmgInput.targetElemRes = tgtElemRes;
      reusableResDmgInput.resPen = strike.blended.resPenRatio;
      reusableResDmgInput.targetResRes = tgtResRes;
      reusableResDmgInput.finalDmgAdd = strike.blended.finalDmgAddRatio;
      reusableResDmgInput.finalDmgSub = tgtFinalSub;
      reusableResDmgInput.finalFlatNet = resFinalFlatNet;
      reusableResDmgInput.critPolicy = critPolicy;
      reusableResDmgInput.resonanceCritRateBp = strike.blended.resCritRateBp;
      reusableResDmgInput.resonanceCritAmpBp = strike.blended.resCritAmpBp;
      reusableResDmgInput.targetStunned = tgt.stunned;
      reusableResDmgInput.targetNormalDmgRed = tgt.normalDmgRed;
      reusableResDmgInput.targetSurvival = tgt.survival;
      const hpBeforeStrike = tgt.survival.currentHp;
      const breakdown = collectTrace
        ? settleDamage(reusableResDmgInput)
        : settleDamageInto(reusableResDmgInput, reusableResBreakdown);
      notifyKill(tgt, hpBeforeStrike, strike.ownerId);
      const resRaw = breakdown.finalDamageRaw;
      const resPopup = breakdown.popupDamage;
      const resCrit = breakdown.critTriggered;

      totalHits += 1;
      if (resCrit) critHits += 1;
      else nonCritHits += 1;
      totalDamageRaw += resRaw;
      totalPopupDamage += resPopup;
      addActorPopupDmg(strike.ownerId, resPopup);
      if (simClockF64[1]! > simClockF64[5]!) simClockF64[5] = simClockF64[1]!;
      totalActualHpLoss += breakdown.actualHpLoss;
      totalShieldAbsorbed += breakdown.shieldAbsorbed;
      tgt.damageTakenRaw += resRaw;
      tgt.popupDamageTaken += resPopup;
      tgt.hitsTaken += 1;
      resonance.recordStrikeSettlement(strike.procId, resRaw, resPopup, resCrit);

      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.ResonanceStrike, strike.ownerId, {
          attackId: strike.attackId,
          detail: `proc=#${strike.procId} elem=${strike.element} route=${strike.route} tgt=${tgt.targetId} popup=${resPopup} raw=${resRaw.toFixed(4)} crit=${resCrit}(${breakdown.critMult.toFixed(2)}x) ${strike.label}`,
        });
        damageLedger.push({
          eventSeq: seq,
          frame: curFrame,
          worldMs: roundMs(simClock.worldSec),
          actorLocalFrame: 0,
          actorId: strike.ownerId,
          targetId: tgt.targetId,
          commandId: `res:${strike.procId}:${strike.label}`,
          skillId: `res:${strike.element}`,
          attackId: strike.attackId,
          skillLevel: 1,
          sourceAttr: 'Causer_ATK',
          source: sourceKind,
          breakdown,
        });
      }

      if (resCrit && affixVm.hasListeners('AbnCriticalHit')) {
        affixVm.dispatchEvent(
          {
            kind: 'AbnCriticalHit',
            sourceId: strike.ownerId,
            targetId: tgt.targetId,
            element: strike.element,
            damageId: strike.attackId,
            damageCalType: strike.route,
            damageValue: resRaw,
            isCritical: true,
          },
          makeAffixHost(),
        );
      }

      // Thunder Overload triggers on positive ResonanceInstant too (recursion-guarded via isOverload, living targets only)
      const overloadStrike = isTargetAlive(tgt)
        ? resonance.consumeThunderOverloadOnDamage(
            tgt.targetId,
            strike.route,
            resRaw,
            simClockF64[0]!,
            Boolean(strike.isOverload),
          )
        : null;
      if (overloadStrike) {
        settleResonanceStrike(overloadStrike);
      }
    }
  };

  const settleAttackEvent = (params: {
    readonly actor: ActorRuntime;
    readonly targetId: string;
    readonly attackId: number;
    readonly skillId: string;
    readonly commandId: string;
    readonly castId?: number;
    readonly omitEventCastId?: boolean;
    readonly epoch?: number;
    readonly stateName?: string;
    readonly localFrame: number;
    readonly skillLevelOverride?: number;
    readonly dynamicFlatOverride?: number;
    readonly dynamicScaleOverride?: number;
    readonly attrsOverride?: AttributeGraph;
    readonly sourceKind: 'direct' | 'customizer' | 'bonus_30035' | 'summon';
    readonly attackedCount: number;
    readonly skillAttackCount: number;
    readonly manualCrit?: string;
    readonly parentCommandId?: string;
    readonly parentCastId?: number;
    readonly parentSkillId?: string;
    readonly parentSource?: string;
    readonly parentEventSeq?: number;
    readonly summonId?: string;
  }): {
    readonly skillLv: number;
    readonly settled: boolean;
    readonly lastHitOverride?: ActiveHitSnapshotOverride;
    readonly ledgerEntry?: MutableDamageLedgerEntry;
  } => {
    const curDepth = settleDepth++;
    const resObj = settleResultPool[curDepth] ?? {
      skillLv: 1,
      settled: false,
      lastHitOverride: undefined,
      ledgerEntry: undefined,
    };
    resObj.skillLv = 1;
    resObj.settled = false;
    resObj.lastHitOverride = undefined;
    resObj.ledgerEntry = undefined;
    try {
    const { actor, targetId, attackId, skillId, commandId } = params;
    const atkDef = getAttackDef(attackId, pack.core.attacks[attackId] ? undefined :
      `${params.sourceKind}.${params.commandId}.${params.skillId}.${attackId}`);
    if (!atkDef) return resObj;

    const targetEnemy = targets.get(targetId);
    const targetPlayer = !targetEnemy ? actors.get(targetId) : undefined;
    if (!targetEnemy && !targetPlayer) {
      return resObj;
    }
    // B04: Finite-HP dead targets stop receiving subsequent attacks
    if (targetEnemy && !isTargetAlive(targetEnemy)) {
      return resObj;
    }

    // Handle player-targeted attacks/heals (e.g. Reactor self-bleed 5387 / self-heal 5373)
    if (targetPlayer) {
      const routeSelf = normalizeDamageRoute(atkDef.route);
      const skillLvSelf = params.skillLevelOverride ?? resolveSkillLevel(actor.skillLevels, atkDef);
      const lvIdxSelf = Math.min(Math.max(0, Math.trunc(skillLvSelf) - 1), Math.max(0, atkDef.scaleByLevel.length - 1));
      const flatIdxSelf = Math.min(Math.max(0, Math.trunc(skillLvSelf) - 1), Math.max(0, atkDef.flatByLevel.length - 1));
      const baseScaleSelf = params.dynamicScaleOverride ?? (atkDef.scaleByLevel[lvIdxSelf] ?? 0);
      const baseFlatSelf = params.dynamicFlatOverride ?? (atkDef.flatByLevel[flatIdxSelf] ?? 0);
      const srcValSelf = resolveSourceAttrValue(atkDef.sourceAttr, actor.attrs, targetPlayer.survival);
      const beforeHp = targetPlayer.survival.currentHp;
      const bdSelf = settleDamage({
        route: routeSelf,
        attackerLevel: actor.level,
        sourceValue: srcValSelf,
        baseScale: baseScaleSelf,
        baseFlat: baseFlatSelf,
        targetDef: targetPlayer.attrs.getCombatFloat('DEF'),
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        healerOutHealBonus:
          routeSelf === DAMAGE_ROUTE.Heal ? actor.attrs.getRateBp('ATK_Heal_Add_Rate') / 10_000 : 0,
        targetInHealBonus:
          routeSelf === DAMAGE_ROUTE.Heal ? targetPlayer.attrs.getRateBp('DEF_Heal_Add_Rate') / 10_000 : 0,
        targetSurvival: targetPlayer.survival,
      });
      if (routeSelf === DAMAGE_ROUTE.Heal) {
        totalEffectiveHeal += bdSelf.effectiveHeal;
        totalOverheal += bdSelf.overheal;
        targetPlayer.effectiveHealReceived += bdSelf.effectiveHeal;
        targetPlayer.overhealReceived += bdSelf.overheal;
        if (recordEvent()) {
          pushEvent(curFrame, curSubStep, simClockF64[1]!, params.localFrame, SIM_EVENT_KIND.DamageSettled, actor.characterId, {
            castId: params.castId,
            epoch: params.epoch,
            commandId,
            skillId,
            state: params.stateName,
            attackId,
            detail: `heal tgt=${targetPlayer.characterId} effHeal=${bdSelf.effectiveHeal.toFixed(4)} overheal=${bdSelf.overheal.toFixed(4)}`,
          });
          damageLedger.push({
            eventSeq: seq,
            frame: curFrame,
            worldMs: roundMs(simClockF64[1]!),
            actorLocalFrame: params.localFrame,
            actorId: actor.characterId,
            targetId: targetPlayer.characterId,
            commandId,
            skillId,
            attackId,
            skillLevel: skillLvSelf,
            source: params.sourceKind,
            breakdown: bdSelf,
          });
        }
      } else {
        targetPlayer.damageTakenRaw += bdSelf.finalDamageRaw;
        targetPlayer.damageAbsorbedByShield += bdSelf.shieldAbsorbed;
        targetPlayer.actualHpLoss += bdSelf.actualHpLoss;
      }
      if (Math.abs(targetPlayer.survival.currentHp - beforeHp) > 1e-6) {
        affixVm.dispatchEvent(
          {
            kind: 'AttributeChanged',
            sourceId: actor.characterId,
            targetId: targetPlayer.characterId,
            attributeName: 'HP',
            oldValue: beforeHp,
            newValue: targetPlayer.survival.currentHp,
          },
          makeAffixHost(),
        );
      }
      resObj.skillLv = skillLvSelf;
      return resObj;
    }

    const atkAttrs = params.attrsOverride ?? actor.attrs;
    const tgt = targetEnemy!;
    const skillLv = params.skillLevelOverride ?? resolveSkillLevel(actor.skillLevels, atkDef);
    const scaleIdx = Math.min(Math.max(0, skillLv - 1), Math.max(0, atkDef.scaleByLevel.length - 1));
    const flatIdx = Math.min(Math.max(0, skillLv - 1), Math.max(0, atkDef.flatByLevel.length - 1));
    const baseScale = params.dynamicScaleOverride ?? (atkDef.scaleByLevel[scaleIdx] ?? 0);
    const baseFlat = params.dynamicFlatOverride ?? (atkDef.flatByLevel[flatIdx] ?? 0);
    const pursuitIdx = Math.min(119, Math.max(0, Math.ceil(actor.level) - 1));
    const pursuitCoeff = pack.core.pursuitLevelCoeffs[pursuitIdx] ?? 1.0;

    // 1. Synchronous 11xxx pre-damage interceptors (31036 ModifyAttributeSnapshot, 30016/30017 ForceCrit)
    const hasPreDeal = affixVm.hasListeners('Immediate_DealDamage');
    const hasPreRecv = affixVm.hasListeners('Immediate_ReceiveDamage');
    const hasPreCrit = affixVm.hasListeners('Immediate_CritHit');
    const hasCustPre = actor.customizer?.onDamagePreCalc !== undefined;
    const needHitOverride = hasPreDeal || hasPreRecv || hasPreCrit || hasCustPre;
    const hitOverride: ActiveHitSnapshotOverride | undefined = needHitOverride
      ? acquireHitOverride()
      : undefined;
    const preEv =
      hasPreDeal || hasPreRecv || hasPreCrit
        ? (preEvPool[curDepth] ?? {
            kind: 'Immediate_DealDamage' as const,
            sourceId: '',
            targetId: '',
            skillId: '',
            skillType: '',
            damageId: 0,
            damageCalType: '',
            damageSubType: '',
            element: '',
            attackedCount: 0,
            skillAttackCount: 0,
            isCritical: undefined as boolean | undefined,
            hitOverride: undefined as ActiveHitSnapshotOverride | undefined,
          })
        : null;
    if (preEv !== null) {
      preEv.sourceId = actor.characterId;
      preEv.targetId = tgt.targetId;
      preEv.skillId = skillId;
      preEv.skillType = atkDef.skillType;
      preEv.damageId = attackId;
      preEv.damageCalType = atkDef.route;
      preEv.damageSubType = atkDef.subType;
      preEv.element = atkDef.element;
      preEv.attackedCount = params.attackedCount;
      preEv.skillAttackCount = params.skillAttackCount;
      preEv.isCritical = undefined;
      preEv.hitOverride = hitOverride;
    }
    try {
    const host = makeAffixHost();
    if (hasPreDeal) {
      preEv!.kind = 'Immediate_DealDamage';
      affixVm.dispatchEvent(preEv!, host);
    }
    if (hasPreRecv) {
      preEv!.kind = 'Immediate_ReceiveDamage';
      affixVm.dispatchEvent(preEv!, host);
    }

    if (hasCustPre) {
      actor.customizer!.onDamagePreCalc!(
        buildActorCustomizerContext(
          actor,
          curFrame,
          curSubStep,
          simClockF64[1]!,
          0,
          actor.activeCast,
        ),
        attackId,
        hitOverride,
      );
    }

    const preRoute = normalizeDamageRoute(hitOverride?.routeOverride ?? atkDef.route);
    const { manualCrit } = params;
    const effCritPolicy: CritPolicy =
      manualCrit === '1' ? CRIT_POLICY.ForcedCrit :
      manualCrit === '0' ? CRIT_POLICY.ForcedNonCrit :
      hitOverride?.forceCrit === 'crit'
        ? CRIT_POLICY.ForcedCrit
        : hitOverride?.forceCrit === 'non_crit'
          ? CRIT_POLICY.ForcedNonCrit
          : critPolicy;

    // B04: Resolve crit decision ONCE before Immediate_CritHit (11006) so synchronous
    // on-crit modifiers (e.g. 909102 +5760bp CritDMG, 917102 +2400bp Fire DMG) apply to THIS hit
    // with a single shield/HP deduction and identical RNG consumption.
    let resolvedCritPolicy: CritPolicy = effCritPolicy;
    if (hasPreCrit && (preRoute === DAMAGE_ROUTE.Normal || preRoute === DAMAGE_ROUTE.Pursuit)) {
      let critWillTrigger = false;
      if (effCritPolicy === CRIT_POLICY.ForcedCrit) {
        critWillTrigger = true;
      } else if (effCritPolicy === CRIT_POLICY.ForcedNonCrit) {
        critWillTrigger = false;
      } else if (effCritPolicy === CRIT_POLICY.ExpectedValue) {
        critWillTrigger = false; // A weighted multiplier is not a sampled event.
      } else {
        const preChanceBp =
          atkAttrs.getRateBp('ATK_CriticalChance') +
          (hitOverride?.attackerBpDelta['ATK_CriticalChance'] ?? 0);
        const clampedChanceBp = Math.max(0, Math.min(10_000, Math.trunc(preChanceBp)));
        critWillTrigger = rng.nextMod(10_001) <= clampedChanceBp;
        resolvedCritPolicy = critWillTrigger ? CRIT_POLICY.ForcedCrit : CRIT_POLICY.ForcedNonCrit;
      }
      if (critWillTrigger) {
        preEv!.kind = 'Immediate_CritHit';
        preEv!.isCritical = true;
        affixVm.dispatchEvent(preEv!, host);
      }
    }

    const route = normalizeDamageRoute(hitOverride?.routeOverride ?? atkDef.route);
    const baseSrc = resolveSourceAttrValue(atkDef.sourceAttr, atkAttrs, tgt.survival);
    const srcFlatAdd = hitOverride
      ? atkDef.sourceAttr === 'Causer_ATK' || atkDef.sourceAttr === 'Owner_ATK'
        ? (hitOverride.attackerFlatDelta['ATK'] ?? 0)
        : atkDef.sourceAttr === 'Causer_MAXHP' || atkDef.sourceAttr === 'Owner_MAXHP'
          ? (hitOverride.attackerFlatDelta['MAXHP'] ?? 0)
          : atkDef.sourceAttr === 'Causer_DEF' || atkDef.sourceAttr === 'Owner_DEF'
            ? (hitOverride.attackerFlatDelta['DEF'] ?? 0)
            : 0
      : 0;

    const dmgAdd = collectDmgAddBonusRatio(atkAttrs, atkDef.skillType, atkDef.element, hitOverride);
    const elemKeys = getElemAttrKeys(atkDef.element);
    const skillKeys = getSkillAttrKeys(atkDef.skillType);
    const atkBpDelta = hitOverride?.attackerBpDelta;
    const tgtBpDelta = hitOverride?.targetBpDelta;
    const deepenAdd =
      (atkAttrs.getRateBp('ATK_Damage_Extra_Rate') +
        (atkBpDelta?.['ATK_Damage_Extra_Rate'] ?? 0) +
        (elemKeys
          ? atkAttrs.getRateBp(elemKeys.deepen) + (atkBpDelta?.[elemKeys.deepen] ?? 0)
          : 0) +
        (skillKeys && skillKeys.deepen
          ? atkAttrs.getRateBp(skillKeys.deepen) + (atkBpDelta?.[skillKeys.deepen] ?? 0)
          : 0)) /
      10_000;
    const deepenSub =
      (tgt.attrs.getRateBp('DEF_Damage_Less_Rate') +
        (tgtBpDelta?.['DEF_Damage_Less_Rate'] ?? 0) +
        (elemKeys
          ? tgt.attrs.getRateBp(elemKeys.defLess) + (tgtBpDelta?.[elemKeys.defLess] ?? 0)
          : 0) +
        (skillKeys && skillKeys.defLess
          ? tgt.attrs.getRateBp(skillKeys.defLess) + (tgtBpDelta?.[skillKeys.defLess] ?? 0)
          : 0)) /
      10_000;
    const elemPen =
      elemKeys !== null
        ? (atkAttrs.getRateBp(elemKeys.pen) + (atkBpDelta?.[elemKeys.pen] ?? 0)) / 10_000
        : 0;
    const targetElemRes =
      resistance(tgt, atkDef.element) +
      (elemKeys !== null
        ? (tgt.attrs.getRateBp(elemKeys.defRes) + (tgtBpDelta?.[elemKeys.defRes] ?? 0)) / 10_000
        : 0);
    const resPen =
      (atkAttrs.getRateBp('ATK_ElementDamage_Spec') +
        (atkBpDelta?.['ATK_ElementDamage_Spec'] ?? 0)) /
      10_000;
    const targetResRes =
      tgt.resonanceRes +
      (tgt.attrs.getRateBp('DEF_ElementDamage_Res') +
        (tgtBpDelta?.['DEF_ElementDamage_Res'] ?? 0)) /
        10_000;
    const targetDmgRed =
      (tgt.attrs.getRateBp('DEF_Damage_Sub_Rate') +
        (tgtBpDelta?.['DEF_Damage_Sub_Rate'] ?? 0) +
        (elemKeys
          ? tgt.attrs.getRateBp(elemKeys.defSub) + (tgtBpDelta?.[elemKeys.defSub] ?? 0)
          : 0) +
        (skillKeys && skillKeys.defSub
          ? tgt.attrs.getRateBp(skillKeys.defSub) + (tgtBpDelta?.[skillKeys.defSub] ?? 0)
          : 0)) /
      10_000;
    const finalDmgAdd =
      (atkAttrs.getRateBp('ATK_FinalDamage_Add_Rate') +
        (atkBpDelta?.['ATK_FinalDamage_Add_Rate'] ?? 0)) /
      10_000;
    const finalDmgSub =
      (tgt.attrs.getRateBp('DEF_FinalDamage_Sub_Rate') +
        (tgtBpDelta?.['DEF_FinalDamage_Sub_Rate'] ?? 0)) /
      10_000;
    const finalFlatNet =
      atkAttrs.getRateBp('ATK_FinalDamage_Add_Value') +
      (atkBpDelta?.['ATK_FinalDamage_Add_Value'] ?? 0) -
      (tgt.attrs.getRateBp('DEF_FinalDamage_Sub_Value') +
        (tgtBpDelta?.['DEF_FinalDamage_Sub_Value'] ?? 0));
    const ignoreDefRatio =
      (atkAttrs.getRateBp('ATK_IgnoreTargetDefence') +
        (atkBpDelta?.['ATK_IgnoreTargetDefence'] ?? 0)) /
      10_000;
    const nonBreakDmgRatio =
      (atkAttrs.getRateBp('ATK_NonBreakDamage') +
        (atkBpDelta?.['ATK_NonBreakDamage'] ?? 0)) /
      10_000;
    const scaleAmp =
      skillKeys !== null && skillKeys.scaleAmp
        ? (atkAttrs.getRateBp(skillKeys.scaleAmp) + (atkBpDelta?.[skillKeys.scaleAmp] ?? 0)) /
          10_000
        : 0;
    const scaleAdd =
      skillKeys !== null && skillKeys.scaleAdd
        ? (atkAttrs.getRateBp(skillKeys.scaleAdd) + (atkBpDelta?.[skillKeys.scaleAdd] ?? 0)) /
          10_000
        : 0;
    const extraFlat =
      skillKeys !== null && skillKeys.extraFlat
        ? atkAttrs.getRateBp(skillKeys.extraFlat) + (atkBpDelta?.[skillKeys.extraFlat] ?? 0)
        : 0;

    reusableDmgInput.route = route;
    reusableDmgInput.attackerLevel = actor.level;
    reusableDmgInput.sourceValue = baseSrc + srcFlatAdd;
    reusableDmgInput.baseScale = baseScale;
    reusableDmgInput.baseFlat = baseFlat;
    reusableDmgInput.scaleAmp = scaleAmp;
    reusableDmgInput.scaleAdd = scaleAdd;
    reusableDmgInput.extraFlat = extraFlat;
    reusableDmgInput.pursuitLevelCoeff = pursuitCoeff;
    reusableDmgInput.targetDef = Math.max(
      0,
      tgt.attrs.getCombatFloat('DEF') + (tgtBpDelta?.['DEF'] ?? 0),
    );
    reusableDmgInput.ignoreDefRatio = ignoreDefRatio;
    reusableDmgInput.elemPen = elemPen;
    reusableDmgInput.targetElemRes = targetElemRes;
    reusableDmgInput.resPen = resPen;
    reusableDmgInput.targetResRes = targetResRes;
    reusableDmgInput.dmgAdd = dmgAdd;
    reusableDmgInput.targetDmgRed = targetDmgRed;
    reusableDmgInput.deepenAdd = deepenAdd;
    reusableDmgInput.deepenSub = deepenSub;
    reusableDmgInput.finalDmgAdd = finalDmgAdd;
    reusableDmgInput.finalDmgSub = finalDmgSub;
    reusableDmgInput.finalFlatNet = finalFlatNet;
    reusableDmgInput.critChanceBp =
      atkAttrs.getRateBp('ATK_CriticalChance') +
      (atkBpDelta?.['ATK_CriticalChance'] ?? 0);
    reusableDmgInput.critDamageBp =
      atkAttrs.getRateBp('ATK_CriticalDamage') +
      (atkBpDelta?.['ATK_CriticalDamage'] ?? 0);
    reusableDmgInput.critPolicy = resolvedCritPolicy;
    reusableDmgInput.nonBreakDmgRatio = nonBreakDmgRatio;
    reusableDmgInput.charBreakCoeffRatio = actor.shard.breakCoefficientBp / 10_000;
    reusableDmgInput.resonanceCritRateBp =
      atkAttrs.getRateBp('ATK_Abn_CriticalChance') +
      (atkBpDelta?.['ATK_Abn_CriticalChance'] ?? 0);
    reusableDmgInput.resonanceCritAmpBp =
      atkAttrs.getRateBp('ATK_Abn_CriticalDamage') +
      (atkBpDelta?.['ATK_Abn_CriticalDamage'] ?? 0);
    reusableDmgInput.targetStunned = tgt.stunned;
    reusableDmgInput.targetNormalDmgRed = tgt.normalDmgRed;
    reusableDmgInput.targetBreakDefLoss = tgt.breakDefLoss;
    reusableDmgInput.targetSurvival = tgt.survival;
    const hpBeforeAttack = tgt.survival.currentHp;
    const shieldBeforeAttack = collectTrace ? sumSurvivalShields(tgt.survival) : 0;
    const poiseBeforeAttack = collectTrace ? Math.round(tgt.poise.stunValue * 100) / 100 : 0;
    const breakdown = collectTrace
      ? settleDamage(reusableDmgInput)
      : settleDamageInto(reusableDmgInput, reusableBreakdown);

    if (route === DAMAGE_ROUTE.Heal) {
      totalEffectiveHeal += breakdown.effectiveHeal;
      totalOverheal += breakdown.overheal;
      if (recordEvent()) {
        const hitIdxKey = params.parentCommandId ?? commandId;
        const hitIdx = nextCommandHitIndex(hitIdxKey);
        pushEvent(curFrame, curSubStep, simClockF64[1]!, params.localFrame, SIM_EVENT_KIND.DamageSettled, actor.characterId, {
          castId: params.omitEventCastId ? undefined : params.castId,
          epoch: params.epoch,
          commandId,
          skillId,
          state: params.stateName,
          attackId,
          detail: `heal tgt=${tgt.targetId} effHeal=${breakdown.effectiveHeal.toFixed(4)} overheal=${breakdown.overheal.toFixed(4)}`,
        });
        const healEntry: MutableDamageLedgerEntry = {
          eventSeq: seq,
          frame: curFrame,
          worldMs: roundMs(simClockF64[1]!),
          actorLocalFrame: params.localFrame,
          actorId: actor.characterId,
          targetId: tgt.targetId,
          commandId,
          ...(params.castId !== undefined ? { castId: params.castId } : {}),
          hitIndex: hitIdx,
          skillId,
          attackId,
          skillLevel: skillLv,
          sourceAttr: atkDef.sourceAttr,
          source: params.sourceKind,
          ...(params.parentCommandId !== undefined ? { parentCommandId: params.parentCommandId } : {}),
          ...(params.parentCastId !== undefined ? { parentCastId: params.parentCastId } : {}),
          ...(params.parentSkillId !== undefined ? { parentSkillId: params.parentSkillId } : {}),
          ...(params.parentSource !== undefined ? { parentSource: params.parentSource } : {}),
          ...(params.parentEventSeq !== undefined ? { parentEventSeq: params.parentEventSeq } : {}),
          ...(params.summonId !== undefined ? { summonId: params.summonId } : {}),
          breakdown,
        };
        damageLedger.push(healEntry);
        resObj.ledgerEntry = healEntry;
      }
      resObj.skillLv = skillLv;
      resObj.lastHitOverride = hitOverride;
      return resObj;
    }

    totalHits += 1;
    if (breakdown.critTriggered) {
      critHits += 1;
    } else {
      nonCritHits += 1;
    }
    const finalDmgRaw = breakdown.finalDamageRaw;
    const popupDmg = breakdown.popupDamage;
    const critTrig = breakdown.critTriggered;
    totalDamageRaw += finalDmgRaw;
    totalPopupDamage += popupDmg;
    addActorPopupDmg(actor.characterId, popupDmg);
    if (simClockF64[1]! > simClockF64[5]!) simClockF64[5] = simClockF64[1]!;
    totalActualHpLoss += breakdown.actualHpLoss;
    totalShieldAbsorbed += breakdown.shieldAbsorbed;
    tgt.damageTakenRaw += finalDmgRaw;
    tgt.popupDamageTaken += popupDmg;
    tgt.hitsTaken += 1;

    // Record qualified hit for 3-metric buff coverage BEFORE post-hit removals (e.g. 30006)
    let pushedTraceHit = false;
    if (recordEvent()) {
      buffs.recordQualifiedHit(actor.characterId, tgt.targetId, finalDmgRaw);
      pushEvent(curFrame, curSubStep, simClockF64[1]!, params.localFrame, SIM_EVENT_KIND.DamageSettled, actor.characterId, {
        castId: params.omitEventCastId ? undefined : params.castId,
        epoch: params.epoch,
        commandId,
        skillId,
        state: params.stateName,
        attackId,
        detail: `tgt=${tgt.targetId} popup=${popupDmg} raw=${finalDmgRaw.toFixed(4)} crit=${critTrig} shield=${breakdown.shieldAbsorbed.toFixed(2)}`,
      });
      const hitIdxKey = params.parentCommandId ?? commandId;
      const hitIdx = nextCommandHitIndex(hitIdxKey);
      const corePanel = getCachedCorePanel(atkAttrs);
      const ovFlat = hitOverride?.attackerFlatDelta;
      const hitSnapshot: HitMomentSnapshot = {
        panel: {
          atk: Math.round((corePanel.atk + (ovFlat?.['ATK'] ?? 0)) * 10000) / 10000,
          maxHp: Math.round((corePanel.maxHp + (ovFlat?.['MAXHP'] ?? 0)) * 100) / 100,
          def: Math.round((corePanel.def + (ovFlat?.['DEF'] ?? 0)) * 100) / 100,
          critChanceBp: reusableDmgInput.critChanceBp,
          critDamageBp: reusableDmgInput.critDamageBp,
          dmgAddRatio: Math.round(dmgAdd * 10000) / 10000,
          deepenAddRatio: Math.round(deepenAdd * 10000) / 10000,
          finalDmgAddRatio: Math.round(finalDmgAdd * 10000) / 10000,
          ignoreDefRatio: Math.round(ignoreDefRatio * 10000) / 10000,
          elemPenRatio: Math.round(elemPen * 10000) / 10000,
          targetDef: Math.round(reusableDmgInput.targetDef * 100) / 100,
          targetElemRes: Math.round(targetElemRes * 10000) / 10000,
          targetStunned: tgt.stunned,
        },
        attackerBuffs: snapshotEntityBuffs(actor.characterId, 'attacker'),
        targetBuffs: snapshotEntityBuffs(tgt.targetId, 'target'),
        targetHpBefore: Math.round(hpBeforeAttack * 100) / 100,
        targetHpAfter: Math.round(tgt.survival.currentHp * 100) / 100,
        targetMaxHp: Math.round(tgt.survival.maxHp * 100) / 100,
        targetShieldBefore: shieldBeforeAttack,
        targetShieldAfter: sumSurvivalShields(tgt.survival),
        targetPoiseBefore: poiseBeforeAttack,
        targetPoiseAfter: poiseBeforeAttack,
        targetMaxPoise: Math.round(tgt.poise.maxStun * 100) / 100,
      };
      const ledgerEntry: MutableDamageLedgerEntry = {
        eventSeq: seq,
        frame: curFrame,
        worldMs: roundMs(simClockF64[1]!),
        actorLocalFrame: params.localFrame,
        actorId: actor.characterId,
        targetId: tgt.targetId,
        commandId,
        ...(params.castId !== undefined ? { castId: params.castId } : {}),
        hitIndex: hitIdx,
        skillId,
        attackId,
        skillLevel: skillLv,
        sourceAttr: atkDef.sourceAttr,
        source: params.sourceKind,
        ...(params.parentCommandId !== undefined ? { parentCommandId: params.parentCommandId } : {}),
        ...(params.parentCastId !== undefined ? { parentCastId: params.parentCastId } : {}),
        ...(params.parentSkillId !== undefined ? { parentSkillId: params.parentSkillId } : {}),
        ...(params.parentSource !== undefined ? { parentSource: params.parentSource } : {}),
        ...(params.parentEventSeq !== undefined ? { parentEventSeq: params.parentEventSeq } : {}),
        ...(params.summonId !== undefined ? { summonId: params.summonId } : {}),
        breakdown,
        hitSnapshot,
      };
      damageLedger.push(ledgerEntry);
      lastDamageLedgerEntry = ledgerEntry;
      resObj.ledgerEntry = ledgerEntry;
      if (traceHitStack !== null) {
        traceHitStack.push({
          commandId,
          castId: params.castId,
          skillId: skillId || params.parentSkillId || '',
          source: params.sourceKind,
          attackId,
          eventSeq: seq,
          hitIndex: hitIdx,
          parentCommandId: params.parentCommandId ?? commandId,
          parentCastId: params.parentCastId ?? params.castId,
          parentSkillId: params.parentSkillId ?? (skillId || undefined),
          parentSource: params.parentSource ?? params.sourceKind,
          summonId: params.summonId,
        });
        pushedTraceHit = true;
      }
    }

    // 2. Post-damage 10xxx event dispatches (listener-guarded to avoid per-hit object spreads)
    try {
    const wantHitTarget =
      (params.sourceKind === 'direct' || params.sourceKind === 'summon') &&
      affixVm.hasListeners('HitTarget');
    notifyKill(tgt, hpBeforeAttack, actor.characterId);
    const wantDeal = affixVm.hasListeners('DealDamage');
    const wantRecv = affixVm.hasListeners('ReceiveDamage');
    const wantWasHit = affixVm.hasListeners('WasHit');
    const wantCrit = critTrig && affixVm.hasListeners('CritHit');
    if (wantHitTarget || wantDeal || wantRecv || wantWasHit || wantCrit) {
      const useReusable = !postEvInUse;
      const postEv = useReusable
        ? reusablePostEv
        : {
            kind: 'DealDamage' as 'HitTarget' | 'DealDamage' | 'ReceiveDamage' | 'WasHit' | 'CritHit',
            sourceId: actor.characterId,
            targetId: tgt.targetId,
            skillId,
            skillType: atkDef.skillType,
            damageId: attackId,
            damageCalType: atkDef.route,
            damageSubType: atkDef.subType,
            element: atkDef.element,
            damageValue: finalDmgRaw,
            attackedCount: params.attackedCount + 1,
            skillAttackCount: params.skillAttackCount,
            isCritical: critTrig,
          };
      if (useReusable) {
        postEvInUse = true;
        postEv.sourceId = actor.characterId;
        postEv.targetId = tgt.targetId;
        postEv.skillId = skillId;
        postEv.skillType = atkDef.skillType;
        postEv.damageId = attackId;
        postEv.damageCalType = atkDef.route;
        postEv.damageSubType = atkDef.subType;
        postEv.element = atkDef.element;
        postEv.damageValue = finalDmgRaw;
        postEv.attackedCount = params.attackedCount + 1;
        postEv.skillAttackCount = params.skillAttackCount;
        postEv.isCritical = critTrig;
      }
      if (wantHitTarget) {
        postEv.kind = 'HitTarget';
        affixVm.dispatchEvent(postEv, host);
      }
      if (wantDeal) {
        postEv.kind = 'DealDamage';
        affixVm.dispatchEvent(postEv, host);
      }
      if (wantRecv) {
        postEv.kind = 'ReceiveDamage';
        affixVm.dispatchEvent(postEv, host);
      }
      if (wantWasHit) {
        postEv.kind = 'WasHit';
        affixVm.dispatchEvent(postEv, host);
      }
      if (wantCrit) {
        postEv.kind = 'CritHit';
        affixVm.dispatchEvent(postEv, host);
      }
      if (useReusable) postEvInUse = false;
    }
    if (affixVm.isGuardAborted()) {
      guardAborted = true;
    }

    // Thunder Overload reactive strike on positive hit damage (M3c, living targets only)
    const overloadStrike = isTargetAlive(tgt)
      ? resonance.consumeThunderOverloadOnDamage(
          tgt.targetId,
          route,
          finalDmgRaw,
          simClockF64[0]!,
          false,
        )
      : null;
    if (overloadStrike) {
      settleResonanceStrike(overloadStrike);
    }
    } finally {
      if (pushedTraceHit && traceHitStack !== null) traceHitStack.pop();
    }

    resObj.skillLv = skillLv;
    resObj.settled = true;
    resObj.lastHitOverride = hitOverride;
    return resObj;
    } finally {
      if (needHitOverride) releaseHitOverride();
    }
    } finally {
      settleDepth -= 1;
    }
  };

  const affixHost: AffixRuntimeHost = {
    get combatSec() {
      return simClockF64[0]!;
    },
    get worldSec() {
      return simClockF64[1]!;
    },
    buffs,
    rng: affixRng,
    getTeamRosterIds: () => rosterIds,
    getFrontActorId: () => frontActorId,
    getEnemyIds: () => enemyTargetIds,
    getActorAttrs: (aid) => actors.get(aid)?.attrs ?? targets.get(aid)?.attrs ?? null,
    getActorElementId: (aid) => elementIdToBloodType(actors.get(aid)?.shard.elementId),
    getSilverCreatureBloodTypes: () => silverCreatureBloodTypes,
    getActorPoise: (aid) => {
      const t = targets.get(aid);
      if (t) {
        return { currentStun: t.poise.stunValue, maxStun: t.poise.maxStun };
      }
      return null;
    },
    getActorLevel: (aid) => {
      const a = actors.get(aid);
      if (a) return a.level;
      const t = targets.get(aid);
      if (t) return t.level;
      return 1;
    },
    getActorSkillLevel: (aid, skillType) => {
      const a = actors.get(aid);
      return a ? resolveSkillLevelByType(a.skillLevels, skillType) : 1;
    },
    getActorRunningSkillId: (aid) => {
      const sid = actors.get(aid)?.activeCast?.skillId;
      return sid ? Number(sid) || 0 : 0;
    },
    getActorRunningSkillType: (aid) =>
      actors.get(aid)?.activeCast?.action.primarySkillType ?? '',
    isActorStunned: (aid) => targets.get(aid)?.stunned ?? false,
    isActorInTransformation: (aid) => actors.get(aid)?.inTransformation ?? false,
    getActorShieldValue: (aid) => {
      const t = targets.get(aid);
      if (t) {
        let sum = 0;
        for (const s of t.survival.teamShields) sum += s.remaining;
        for (const s of t.survival.personalShields) sum += s.remaining;
        return sum;
      }
      const a = actors.get(aid);
      if (!a) return 0;
      let sum = 0;
      for (const s of a.survival.teamShields) sum += s.remaining;
      for (const s of a.survival.personalShields) sum += s.remaining;
      return sum;
    },
    getActorHp: (aid) => {
      const t = targets.get(aid);
      if (t) return t.survival.currentHp;
      return actors.get(aid)?.survival.currentHp ?? 0;
    },
    applyBonusAttack: (causerId, targetId, attackId, skillLevel, dynFlat, dynScale) => {
      const causer = actors.get(causerId);
      if (!causer) return;
      const enemyTgt = targets.get(targetId);
      if (enemyTgt && !isTargetAlive(enemyTgt)) return;
      // B03 recursion guard: prevent self-retriggering the same (causer, target, attackId) or exceeding max depth
      const bonusKey = `${causerId}:${targetId}:${attackId}`;
      if (bonusAttackDepth >= 4 || activeBonusKeys.has(bonusKey)) return;
      bonusAttackDepth += 1;
      activeBonusKeys.add(bonusKey);
      try {
        const bonusLocalFrame = causer.activeCast
          ? localTimeToFrame(causer.activeCast.timeF64[0]!, causer.shard.fps)
          : 0;
        if (recordEvent()) {
          pushEvent(
            curFrame,
            curSubStep,
            simClock.worldSec,
            causer.activeCast ? bonusLocalFrame : null,
            SIM_EVENT_KIND.BonusAttackApplied,
            causerId,
            {
              attackId,
              detail: `30035 target=${targetId} skillLv=${skillLevel}`,
            },
          );
        }
        const parentHit =
          collectTrace && traceHitStack && traceHitStack.length > 0
            ? traceHitStack[traceHitStack.length - 1]
            : undefined;
        const sp = acquireSettleParams();
        sp.actor = causer;
        sp.targetId = targetId;
        sp.attackId = attackId;
        // 30035 ApplyAttack spawns an affix-origin attack (SkillID = 0, not the active cast's skillId),
        // matching C++ and preventing self-retrigger recursion on SkillID-filtered 10001 triggers like 51001302.
        sp.skillId = '';
        sp.commandId = parentHit?.commandId ?? causer.activeCast?.commandId ?? 'affix_30035';
        sp.castId = parentHit?.castId ?? causer.activeCast?.castId;
        sp.epoch = causer.activeCast?.epoch;
        sp.stateName = causer.activeCast?.stateDef.state;
        sp.localFrame = bonusLocalFrame;
        sp.skillLevelOverride = skillLevel;
        sp.dynamicFlatOverride = dynFlat;
        sp.dynamicScaleOverride = dynScale;
        sp.sourceKind = 'bonus_30035';
        sp.attackedCount = 0;
        sp.skillAttackCount = 0;
        if (collectTrace) {
          sp.parentCommandId = parentHit?.parentCommandId ?? causer.activeCast?.commandId;
          sp.parentCastId = parentHit?.parentCastId ?? causer.activeCast?.castId;
          sp.parentSkillId = parentHit?.parentSkillId ?? causer.activeCast?.skillId;
          sp.parentSource = parentHit ? `bonus_30035:${parentHit.parentSource ?? parentHit.source}` : 'bonus_30035';
          sp.parentEventSeq = parentHit?.eventSeq;
          sp.summonId = parentHit?.summonId;
        }
        const settled = settleAttackEvent(sp);
        const settledOk = settled.settled;
        const settledSkillLv = settled.skillLv;
        const settledOverride = settled.lastHitOverride;
        const settledLedger = settled.ledgerEntry;
        const atkDef = getAttackDef(attackId);
        if (atkDef && settledOk && enemyTgt && atkDef.route !== 'Heal') {
          grantHitResources(
            causer,
            enemyTgt,
            atkDef,
            collectTrace || atkDef.energyReduce > 0
              ? `bonus:${causerId}:${attackId}:${curFrame}:${curSubStep}:${seq}`
              : '',
            'bonus_30035_hit',
            curFrame,
            simClockF64[1]!,
            parentHit?.parentSkillId ?? causer.activeCast?.skillId ?? '',
            attackId,
            settledLedger,
          );
          if (isTargetAlive(enemyTgt)) {
            applyTargetHitSideEffects(
              causer,
              enemyTgt,
              atkDef,
              settledSkillLv,
              attackId,
              curFrame,
              curSubStep,
              simClockF64[1]!,
              causer.activeCast ? bonusLocalFrame : null,
              settledOverride,
              parentHit?.parentSkillId ?? causer.activeCast?.skillId ?? 'affix_30035',
              settledLedger,
            );
          }
        }
      } finally {
        activeBonusKeys.delete(bonusKey);
        bonusAttackDepth -= 1;
      }
    },
    applyHeal: (causerId, targetId, amount) => {
      if (amount <= 0) return;
      const t = targets.get(targetId);
      const a = !t ? actors.get(targetId) : undefined;
      if (!t && !a) return;
      const survival = t ? t.survival : a!.survival;
      const missing = Math.max(0, survival.maxHp - survival.currentHp);
      const eff = Math.min(amount, missing);
      const ov = Math.max(0, amount - eff);
      survival.currentHp += eff;
      totalEffectiveHeal += eff;
      totalOverheal += ov;
      if (a) {
        a.effectiveHealReceived += eff;
        a.overhealReceived += ov;
      }
      affixVm.dispatchEvent(
        { kind: 'ApplyHeal', sourceId: causerId, targetId, healValue: amount },
        makeAffixHost(),
      );
      affixVm.dispatchEvent(
        { kind: 'ReceiveHeal', sourceId: causerId, targetId, healValue: amount },
        makeAffixHost(),
      );
    },
    addShield: (_causerId, targetId, amount, isTeam) => {
      if (amount <= 0) return;
      const t = targets.get(targetId);
      if (t) {
        if (isTeam) {
          t.survival.teamShields.push({ id: `affix_team_${seq}`, isTeamShield: true, remaining: amount, sourceKind: 'affix' });
        } else {
          t.survival.personalShields.push({ id: `affix_pers_${seq}`, isTeamShield: false, remaining: amount, sourceKind: 'affix' });
        }
        return;
      }
      const a = actors.get(targetId);
      if (!a) return;
      if (isTeam) {
        playerTeamShields.push({ id: `affix_team_${seq}`, isTeamShield: true, remaining: amount, sourceKind: 'affix' });
      } else {
        a.survival.personalShields.push({ id: `affix_pers_${seq}`, isTeamShield: false, remaining: amount, sourceKind: 'affix' });
      }
    },
    addEnergy: (aid, amount) => {
      const a = actors.get(aid);
      if (amount > 0) {
        creditReactorEnergy(
          a,
          amount,
          resolveActorElemName(a?.shard.elementId),
          curFrame,
          simClockF64[1]!,
          collectTrace ? `affix:energy:${aid}:${curFrame}:${seq}` : '',
          'affix_direct',
          undefined,
          undefined,
          undefined,
          0,
        );
        return;
      }
      if (amount < 0) {
        if (reactorMode === REACTOR_MODE.SharedHilbert) {
          const deduct = Math.min(sharedReactorEnergy, -amount);
          deductReactorElementsProportionally(sharedReactorElements, sharedReactorEnergy, deduct);
          sharedReactorEnergy = Math.max(0, sharedReactorEnergy - deduct);
          return;
        }
        if (a) a.energy = Math.max(0, Math.min(REACTOR_MAX_ENERGY, a.energy + amount));
      }
    },
    addPermanentLiquid: (aid, amount) => {
      const a = actors.get(aid);
      if (!a) return;
      if (amount > 0) {
        creditPermanentLiquid(
          a,
          amount,
          1.0,
          curFrame,
          simClockF64[1]!,
          collectTrace ? `affix:liquid:${aid}:${curFrame}:${seq}` : '',
          'affix_direct',
          aid,
          undefined,
          undefined,
          undefined,
          0,
        );
      } else if (amount < 0) {
        a.permanentLiquid = Math.max(0, Math.min(a.shard.permanentLiquidMax, a.permanentLiquid + amount));
      }
    },
    reduceSkillCooldown: (aid, skillOrType, amountSec) => {
      const a = actors.get(aid);
      if (!a || amountSec <= 0) return;
      a.cooldowns.reduceSelected(skillOrType, amountSec, a.shard.actions);
    },
    modifyScsAttackCooldown: (aid, isMultiply, onceOnly, value) => {
      const a = actors.get(aid);
      if (!a) return false;
      return a.cooldowns.modifyScsAttackCooldown(isMultiply, onceOnly, value);
    },
    modifySkillCooldownConfig: (aid, skillTypeOrId, mode, delta) => {
      const a = actors.get(aid);
      if (!a) return;
      a.cooldowns.addCooldownModifier(skillTypeOrId, mode, delta);
      a.cooldowns.applyMaxCooldownClamp(skillTypeOrId, a.shard.actions);
    },
    removeSkillCooldownConfig: (aid, skillTypeOrId, mode, delta) => {
      const a = actors.get(aid);
      if (!a) return;
      a.cooldowns.removeCooldownModifier(skillTypeOrId, mode, delta);
    },
    applyAbnormalControl: (sourceId, targetId, controlType, durationSec) => {
      const t = targets.get(targetId);
      if (!t || !controlType || durationSec <= 0) return;
      if (!t.activeControls) t.activeControls = new Map();
      const prevRem = t.activeControls.get(controlType) ?? 0;
      t.activeControls.set(controlType, Math.max(prevRem, durationSec));
      if (!t.appliedControls) t.appliedControls = [];
      t.appliedControls.push({
        controlType,
        startCombatMs: roundMs(simClock.combatSec),
        durationSec,
      });
      if (recordEvent()) {
        pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.AbnormalControlApplied, t.targetId, {
          reasonCode: controlType,
          detail: `src=${sourceId} control=${controlType} dur=${durationSec}s`,
        });
      }
    },
    applyTimeDilation: (aid, tdType, durSec) => {
      if (durSec > 0) {
        bus.applyActorDilation(aid, tdType as 4, durSec, 0.05);
      }
    },
    onDepotModified: (aid, depotId, opType, delta, isSet) => {
      const customizer = customizers.get(aid);
      if (customizer?.onDepotOperation) {
        const op = isSet ? 'Set' : delta >= 0 ? 'Regain' : 'Consume';
        customizer.onDepotOperation(depotId, op, isSet ? delta : Math.abs(delta), opType !== 4);
      }
    },
    onTaskLayerChanged: (aid) => {
      const ac = actors.get(aid)?.activeCast;
      if (ac !== null && ac !== undefined) {
        ac.timeF64[1] = -1;
      }
    },
    onAffixEvent: recordEvent,
    onAffixTrace: collectTrace
      ? (tr) => {
          pushEvent(curFrame, curSubStep, simClock.worldSec, null, SIM_EVENT_KIND.AffixTriggered, tr.ownerId, {
            detail: `affix=${tr.affixId} atom=${tr.atomId} br=${tr.branchIndex} on=${tr.eventKind} ${tr.detail}`,
          });
        }
      : undefined,
  };
  const makeAffixHost = (): AffixRuntimeHost => affixHost;
  buffs.setDefaultCallbacks(buffCallbacks);

  const applyExternalDepotOp = (
    actor: ActorRuntime,
    depotId: number,
    op: string,
    value: number,
    isEnergy: boolean,
  ): number => {
    if (depotId === 10091002 && op === 'Consume' && isEnergy) {
      teamResources['Depot10091002'] = Math.max(0, (teamResources['Depot10091002'] ?? 0) - value / 10);
    }
    const custVal = actor.customizer?.onDepotOperation?.(depotId, op, value, isEnergy);
    if (custVal !== undefined) {
      if (actor.customizer?.isTaskLayerEnabled !== undefined && actor.activeCast !== null) {
        actor.activeCast.timeF64[1] = -1;
      }
      depotValScratch[0] = custVal;
      affixVm.notifyExternalDepotChangeFromF64(
        actor.characterId,
        depotId,
        isEnergy,
        depotValScratch,
        0,
        affixHost,
      );
      return custVal;
    }
    const cur = affixVm.getDepotState(actor.characterId, depotId);
    const oldVal = isEnergy ? cur.energy : cur.count;
    let nextVal = oldVal;
    if (op === 'Consume') nextVal = Math.max(0, oldVal - value);
    else if (op === 'Regain' || op === 'RegainContinuous') nextVal = oldVal + value;
    else if (op === 'Set') nextVal = Math.max(0, value);
    else if (op === 'Reset') nextVal = 0;
    depotValScratch[0] = nextVal;
    affixVm.notifyExternalDepotChangeFromF64(
      actor.characterId,
      depotId,
      isEnergy,
      depotValScratch,
      0,
      affixHost,
    );
    return nextVal;
  };

  const spawnSummonInstance = (params: {
    readonly actor: ActorRuntime;
    readonly summonId: string;
    readonly commandId: string;
    readonly skillId: string;
    readonly castId?: number;
    readonly primaryTargetId: string;
    readonly frame: number;
    readonly subStep: number;
    readonly worldSec: number;
    readonly localFrame: number | null;
    readonly damageIdOverride?: number;
    readonly targetPolicyOverride?: TargetPolicy;
    readonly cleaveCountOverride?: number;
  }): ActiveSummonEntity | null => {
    const baseDef = pack.core.summons?.[params.summonId];
    const override = scenario.summonDefOverrides?.[params.summonId];
    if (!baseDef && !override) return null;
    const def: CoreSummonDef = override
      ? {
          id: params.summonId,
          kind: baseDef?.kind ?? 'flyer',
          spawnDelaySec: baseDef?.spawnDelaySec ?? 0,
          lifeTimeSec: baseDef?.lifeTimeSec ?? 1,
          intervalSec: baseDef?.intervalSec ?? 0,
          maxHits: baseDef?.maxHits ?? 1,
          maxActive: baseDef?.maxActive ?? 12,
          replacePolicy: baseDef?.replacePolicy ?? 'replace_oldest',
          attrMode: baseDef?.attrMode ?? 'live_owner',
          affectedByOwnerHitStop: baseDef?.affectedByOwnerHitStop ?? false,
          targetPolicy: baseDef?.targetPolicy ?? 'single',
          cleaveCount: baseDef?.cleaveCount,
          damageId: baseDef?.damageId,
          onSpawnDamageId: baseDef?.onSpawnDamageId,
          onSpawnDelaySec: baseDef?.onSpawnDelaySec,
          onDespawnDamageId: baseDef?.onDespawnDamageId,
          targetBuffId: baseDef?.targetBuffId,
          isTraction: baseDef?.isTraction,
          auraBuffId: baseDef?.auraBuffId,
          ...override,
        }
      : baseDef!;

    const ent = summonPool.spawn({
      def,
      ownerId: params.actor.characterId,
      ownerAttrs: params.actor.attrs,
      commandId: params.commandId,
      skillId: params.skillId,
      castId: params.castId,
      primaryTargetId: params.primaryTargetId,
      worldSec: params.worldSec,
      damageIdOverride: params.damageIdOverride,
      targetPolicyOverride: params.targetPolicyOverride,
      cleaveCountOverride: params.cleaveCountOverride,
      onReplaced: (evicted) => {
        if (recordEvent()) {
          pushEvent(params.frame, params.subStep, params.worldSec, params.localFrame, SIM_EVENT_KIND.SummonDespawn, evicted.ownerId, {
            castId: evicted.castId,
            skillId: evicted.skillId,
            reasonCode: 'REPLACED',
            detail: `inst=${evicted.instanceId} summon=${evicted.summonId} kind=${evicted.def.kind} hits=${evicted.hitsDone}`,
          });
        }
      },
    });
    if (ent && recordEvent()) {
      pushEvent(params.frame, params.subStep, params.worldSec, params.localFrame, SIM_EVENT_KIND.SummonSpawn, ent.ownerId, {
        castId: ent.castId,
        commandId: ent.commandId,
        skillId: ent.skillId,
        attackId: ent.damageId ?? undefined,
        detail: `inst=${ent.instanceId} summon=${ent.summonId} kind=${ent.def.kind} life=${ent.def.lifeTimeSec}s mode=${ent.def.attrMode}`,
      });
    }
    return ent;
  };

  const isActorTaskLayerEnabled = (
    actor: ActorRuntime,
    layerId: number | undefined,
  ): boolean => {
    if (layerId === undefined || layerId <= 0) return true;
    const explicit = affixVm.getExplicitTaskLayer(actor.characterId, layerId);
    const custOverride = actor.customizer?.isTaskLayerEnabled?.(layerId, explicit);
    if (custOverride !== undefined) return custOverride;
    return affixVm.isTaskLayerEnabled(actor.characterId, layerId);
  };

  const applyExternalBuff = (
    sourceActor: ActorRuntime,
    targetId: string,
    buffId: number,
    stacks: number = 1,
    level: number = 1,
    overrideDurationMs?: number,
  ): boolean => {
    if (buffId <= 0) return false;
    reusableApplyBuffReq.targetId = targetId;
    reusableApplyBuffReq.sourceId = sourceActor.characterId;
    reusableApplyBuffReq.buffId = buffId;
    reusableApplyBuffReq.level = level;
    reusableApplyBuffReq.count = stacks;
    reusableApplyBuffReq.overrideDurationMs = overrideDurationMs;
    reusableApplyBuffReq.sourceAttrs = sourceActor.attrs;
    reusableApplyBuffReq.targetAttrs = actors.get(targetId)?.attrs ?? targets.get(targetId)?.attrs ?? null;
    reusableApplyBuffReq.combatSec = simClockF64[0]!;
    reusableApplyBuffReq.callbacks = buffCallbacks;
    const applied = buffs.applyBuff(reusableApplyBuffReq);
    if (applied && affixVm.hasListeners('AcquireBuff')) {
      dispatchSimpleAffixEv('AcquireBuff', sourceActor.characterId, targetId, undefined, undefined, buffId);
    }
    return Boolean(applied);
  };

  const emitStandaloneCustomizerAttack = (
    actor: ActorRuntime,
    frame: number,
    subStep: number,
    worldSec: number,
    attackId: number,
    label: string,
    targetIdOverride?: string,
  ): void => {
    const tid = targetIdOverride ?? enemyActorId;
    const enemyTgt = targets.get(tid);
    if (enemyTgt && !isTargetAlive(enemyTgt)) return;
    curFrame = frame;
    curSubStep = subStep;
    simClock.worldSec = worldSec;
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, null, SIM_EVENT_KIND.CustomizerAttack, actor.characterId, {
        attackId,
        detail: label,
      });
    }
    const parentHit =
      collectTrace && traceHitStack && traceHitStack.length > 0
        ? traceHitStack[traceHitStack.length - 1]
        : undefined;
    const sp = acquireSettleParams();
    sp.actor = actor;
    sp.targetId = tid;
    sp.attackId = attackId;
    sp.skillId = actor.activeCast?.skillId ?? '';
    sp.commandId = `customizer:${actor.characterId}:${label}`;
    sp.castId = actor.activeCast?.castId ?? parentHit?.castId;
    sp.omitEventCastId = true;
    sp.localFrame = 0;
    sp.sourceKind = 'customizer';
    sp.attackedCount = 0;
    sp.skillAttackCount = 0;
    if (collectTrace) {
      sp.parentCommandId = actor.activeCast?.commandId ?? parentHit?.parentCommandId;
      sp.parentCastId = actor.activeCast?.castId ?? parentHit?.parentCastId;
      sp.parentSkillId = actor.activeCast?.skillId ?? parentHit?.parentSkillId;
      sp.parentSource = `customizer:${label}`;
      sp.parentEventSeq = parentHit?.eventSeq;
    }
    const settled = settleAttackEvent(sp);
    const settledOk = settled.settled;
    const settledSkillLv = settled.skillLv;
    const settledOverride = settled.lastHitOverride;
    const settledLedger = settled.ledgerEntry;
    const atkDef = getAttackDef(attackId);
    if (atkDef && settledOk && enemyTgt) {
      grantHitResources(
        actor,
        enemyTgt,
        atkDef,
        collectTrace || atkDef.energyReduce > 0
          ? `customizer:${actor.characterId}:${label}:${attackId}:${frame}:${subStep}`
          : '',
        'customizer_hit',
        frame,
        worldSec,
        actor.activeCast?.skillId ?? '',
        attackId,
        settledLedger,
      );
      if (isTargetAlive(enemyTgt)) {
        applyTargetHitSideEffects(
          actor,
          enemyTgt,
          atkDef,
          settledSkillLv,
          attackId,
          frame,
          subStep,
          worldSec,
          null,
          settledOverride,
          actor.activeCast?.skillId ?? label,
          settledLedger,
        );
      }
      const hitElem = atkDef.element ?? 'None';
      if (anyHitListenerActors.length > 0) {
        for (let oi = 0; oi < anyHitListenerActors.length; oi++) {
          const other = anyHitListenerActors[oi]!;
          other.customizer!.onAnyActorAttackHit!(
            buildActorCustomizerContext(other, frame, subStep, worldSec, 0, other.activeCast),
            actor.characterId,
            attackId,
            hitElem,
          );
        }
      }
    }
  };

  const forceSwitchFromActor = (
    actor: ActorRuntime,
    frame: number,
    subStep: number,
    worldSec: number,
  ): void => {
    if (rosterIds.length <= 1 || frontActorId !== actor.characterId) return;
    const curIdx = rosterIds.indexOf(actor.characterId);
    const nextId = rosterIds[(curIdx + 1) % rosterIds.length]!;
    if (!nextId || nextId === frontActorId) return;
    const prevId = frontActorId;
    actor.coaxialFreeStamina = false;
    actor.coaxialFreeChain = false;
    if (actor.activeCast !== null) {
      actor.inCoaxialOffField = true;
    }
    const nextActor = actors.get(nextId);
    if (nextActor) {
      nextActor.inCoaxialOffField = false;
      nextActor.coaxialFreeStamina = false;
      nextActor.coaxialFreeChain = false;
    }
    frontActorId = nextId;
    buffs.onCharacterSwitch(prevId, simClock.combatSec, buffCallbacks);
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, null, SIM_EVENT_KIND.CharacterSwitch, frontActorId, {
        detail: `${prevId} -> ${frontActorId} force_switch=true cd_exempt=customizer_force_switch`,
      });
    }
    affixVm.dispatchEvent(
      { kind: 'CharacterStageChanged', sourceId: prevId, targetId: frontActorId, stageValue: 0 },
      makeAffixHost(),
    );
    affixVm.dispatchEvent(
      { kind: 'CharacterStageChanged', sourceId: prevId, targetId: frontActorId, stageValue: 1 },
      makeAffixHost(),
    );
  };

  interface MutableCustomizerCtx {
    frameCounter: number;
    readonly _f64: Float64Array;
    readonly worldSec: number;
    readonly subStepDt: number;
    readonly actorId: string;
    activeSkillId: string | null;
    activeStateId: string | null;
    castId: number | null;
    trigger?: string;
    inputReleased?: boolean;
    isFront: boolean;
    targetId: string;
    readonly emitCustomizerAttack: (
      attackId: number,
      label: string,
      targetIdOverride?: string,
    ) => void;
    readonly emitDepotEvent: (depotId: number, kind: 'count' | 'energy', newValue: number) => void;
    readonly emitDepotEventFromF64: (
      depotId: number,
      isEnergy: boolean,
      buf: Float64Array,
      index: number,
    ) => void;
    readonly emitCustomizerEffect: (effectId: number, label: string) => void;
    readonly spawnSummon: (summonId: string, damageIdOverride?: number) => void;
    readonly applyBuff: (buffId: number, stacks?: number, overrideDurationMs?: number) => void;
    readonly applyBuffToTarget: (
      targetId: string,
      buffId: number,
      stacks?: number,
      overrideDurationMs?: number,
    ) => void;
    readonly emitTriggerAffix: (triggerId: number) => void;
    readonly forceSwitchNextAlly: () => void;
    readonly hasAffix: (affixId: string) => boolean;
    readonly isDepotStopRecovery: (depotId: number) => boolean;
    readonly drainSelfHpPercent: (percent: number, minHp?: number) => number;
    readonly addBlackboardValue: (key: string, delta: number) => number;
    readonly hasActorTag: (tagId: number) => boolean;
    readonly addActorTag: (tagId: number) => void;
    readonly removeActorTag: (tagId: number) => void;
    readonly getWatchedProperty: (propName: string, fallback: number) => number;
    readonly requestStateTransition: (targetState: string) => boolean;
    readonly detonateSummons: (summonId: string, minAgeSec?: number) => number;
    readonly getTeamStamina: () => { readonly current: number; readonly max: number };
    readonly modifyTeamStamina: (delta: number) => number;
    readonly isTaskLayerEnabled: (layerId: number) => boolean;
    readonly isInTransformation: () => boolean;
    readonly setTransformationState: (active: boolean) => void;
    readonly modifyDepot: (
      depotId: number,
      op: 'Consume' | 'Regain' | 'Set' | 'Reset',
      value: number,
      isEnergy?: boolean,
    ) => number;
    _subStep: number;
    _activeCast: ActiveCast | null;
    _useSubStepEmitAttack: boolean;
    _hasStopRecovery: boolean;
  }

  let handleSummonDespawnFn: (
    ent: ActiveSummonEntity,
    reason: 'expired' | 'max_hits' | 'replaced' | 'detonated',
    frame: number,
    subStep: number,
    worldSec: number,
  ) => void = () => {};

  let transitionActorStateFn: (
    actor: ActorRuntime,
    targetState: string,
    frame: number,
    subStep: number,
    worldSec: number,
    subDt: number,
  ) => boolean = () => false;

  const anyHitListenerActors = actorList.filter((a) => Boolean(a.customizer?.onAnyActorAttackHit));

  const reusableStaminaView = { current: 0, max: maxTeamStamina };
  const reusableCustomizerCtxByActor = new Map<string, MutableCustomizerCtx>();
  for (let ai = 0; ai < actorList.length; ai++) {
    const actor = actorList[ai]!;
    const ctxF64 = new Float64Array(2); // [0]=worldSec, [1]=subStepDt
    const ctx: MutableCustomizerCtx = {
      frameCounter: 0,
      _f64: ctxF64,
      get worldSec() {
        return ctxF64[0]!;
      },
      get subStepDt() {
        return ctxF64[1]!;
      },
      actorId: actor.characterId,
      activeSkillId: null,
      activeStateId: null,
      castId: null,
      trigger: undefined,
      isFront: actor.characterId === frontActorId,
      targetId: enemyActorId,
      _subStep: 0,
      _activeCast: null,
      _useSubStepEmitAttack: false,
      _hasStopRecovery: false,
      emitCustomizerAttack: (attackId, label, targetIdOverride) => {
        if (ctx._useSubStepEmitAttack) {
          hoistedSubStepEmitAttack(attackId, label);
        } else {
          if (ctx._activeCast && !allowsContact(ctx._activeCast, actor.shard.fps)) return;
          emitStandaloneCustomizerAttack(
            actor,
            ctx.frameCounter,
            ctx._subStep,
            ctxF64[0]!,
            attackId,
            label,
            targetIdOverride ?? ctx.targetId,
          );
        }
      },
      emitDepotEvent: (depotId, kind, newValue) => {
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClockF64[1] = ctxF64[0]!;
        affixVm.notifyExternalDepotChange(
          actor.characterId,
          depotId,
          kind === 'energy',
          newValue,
          affixHost,
        );
      },
      emitDepotEventFromF64: (depotId, isEnergy, buf, index) => {
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClockF64[1] = ctxF64[0]!;
        affixVm.notifyExternalDepotChangeFromF64(
          actor.characterId,
          depotId,
          isEnergy,
          buf,
          index,
          affixHost,
        );
      },
      emitCustomizerEffect: (effectId, label) => {
        if (recordEvent()) {
          const ac = ctx._activeCast;
          pushEvent(ctx.frameCounter, ctx._subStep, ctx.worldSec, ac
              ? localTimeToFrame(ac.timeF64[0]!, actor.shard.fps)
              : null, SIM_EVENT_KIND.CustomizerEffect, actor.characterId, {
            castId: ac?.castId,
            skillId: ac?.skillId,
            detail: `ge=${effectId} ${label}`,
          });
        }
      },
      spawnSummon: (summonId, damageIdOverride) => {
        const ac = ctx._activeCast;
        if (ac && ac.contactPolicy !== CONTACT_POLICY.SummonOnly && !allowsContact(ac, actor.shard.fps)) return;
        spawnSummonInstance({
          actor,
          summonId,
          commandId: ac?.commandId ?? `customizer:${actor.characterId}`,
          skillId: ac?.skillId ?? ctx.activeSkillId ?? '',
          castId: ac?.castId,
          primaryTargetId: ac?.targetId ?? enemyActorId,
          frame: ctx.frameCounter,
          subStep: ctx._subStep,
          worldSec: ctx.worldSec,
          localFrame: ac ? localTimeToFrame(ac.timeF64[0]!, actor.shard.fps) : null,
          damageIdOverride,
          targetPolicyOverride: ac?.targetPolicy,
          cleaveCountOverride: ac?.cleaveCount,
        });
      },
      applyBuff: (buffId, stacks = 1, overrideDurationMs) => {
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        applyExternalBuff(actor, actor.characterId, buffId, stacks, 1, overrideDurationMs);
      },
      applyBuffToTarget: (targetId, buffId, stacks = 1, overrideDurationMs) => {
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        applyExternalBuff(actor, targetId, buffId, stacks, 1, overrideDurationMs);
      },
      emitTriggerAffix: (triggerId) => {
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        const ac = ctx._activeCast;
        affixVm.dispatchEvent(
          {
            kind: 'CustomTriggerAffix',
            sourceId: actor.characterId,
            targetId: ac?.targetId ?? ctx.targetId,
            skillId: ac?.skillId ?? ctx.activeSkillId ?? '',
            skillType: ac?.action.primarySkillType ?? '',
            triggerId,
          },
          makeAffixHost(),
        );
      },
      forceSwitchNextAlly: () => {
        forceSwitchFromActor(actor, ctx.frameCounter, ctx._subStep, ctx.worldSec);
      },
      hasAffix: (affixId) => affixVm.hasActorAffix(actor.characterId, affixId),
      isDepotStopRecovery: (depotId) => {
        const ac = actor.activeCast;
        if (!ac || !ac.stateMeta.hasStopRecoveryDepotOps) return false;
        const dops = ac.stateDef.tier2Tasks!.depotOps!;
        const f = Math.floor(ac.timeF64[0]! * ac.stateMeta.fps + 1e-6);
        for (let i = 0; i < dops.length; i++) {
          const d = dops[i]!;
          if (d.op === 'StopRecovery' && d.depotId === depotId) {
            const ef = d.endFrame ?? ac.stateDef.horizon;
            if (f >= d.startFrame && f < ef) return true;
          }
        }
        return false;
      },
      drainSelfHpPercent: (percent, minHp = 1.0) => {
        const beforeHp = actor.survival.currentHp;
        const drain = beforeHp * (percent / 100);
        const nextHp = Math.max(minHp, beforeHp - drain);
        const actualLoss = Math.max(0, beforeHp - nextHp);
        actor.survival.currentHp = nextHp;
        actor.actualHpLoss += actualLoss;
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        affixVm.dispatchEvent(
          {
            kind: 'AttributeChanged',
            sourceId: actor.characterId,
            targetId: actor.characterId,
            attributeName: 'HP',
            oldValue: beforeHp,
            newValue: nextHp,
          },
          makeAffixHost(),
        );
        return actualLoss;
      },
      addBlackboardValue: (key, delta) => {
        const prev = affixVm.getBlackboardValue(actor.characterId, key);
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        return affixVm.setBlackboardValueExternal(actor.characterId, key, prev + delta, makeAffixHost());
      },
      hasActorTag: (tagId) => actor.tags.has(tagId),
      addActorTag: (tagId) => {
        actor.tags.add(tagId);
      },
      removeActorTag: (tagId) => {
        actor.tags.delete(tagId);
      },
      getWatchedProperty: (propName, fallback) =>
        affixVm.getWatchedPropertyNumber(actor.characterId, propName, fallback),
      requestStateTransition: (targetState) =>
        transitionActorStateFn(
          actor,
          targetState,
          ctx.frameCounter,
          ctx._subStep,
          ctx.worldSec,
          ctx._useSubStepEmitAttack ? simClockF64[3]! : ctx.subStepDt,
        ),
      detonateSummons: (summonId, minAgeSec = 0) =>
        summonPool.detonateMatching(
          (ent) =>
            ent.ownerId === actor.characterId &&
            ent.summonId === summonId &&
            ent.ageSec + 1e-6 >= minAgeSec,
          (ent, reason) =>
            handleSummonDespawnFn(ent, reason, ctx.frameCounter, ctx._subStep, ctx.worldSec),
        ),
      getTeamStamina: () => {
        reusableStaminaView.current = simClockF64[6]!;
        reusableStaminaView.max = maxTeamStamina;
        return reusableStaminaView;
      },
      modifyTeamStamina: (delta) => {
        const before = simClockF64[6]!;
        const after = Math.max(0, Math.min(maxTeamStamina, before + delta));
        simClockF64[6] = after;
        teamResources['TeamStamina'] = after;
        if (Math.abs(after - before) > 1e-9) {
          curFrame = ctx.frameCounter;
          curSubStep = ctx._subStep;
          simClock.worldSec = ctx.worldSec;
          affixVm.dispatchEvent(
            {
              kind: 'TeamStaminaChanged',
              sourceId: actor.characterId,
              oldValue: before,
              newValue: after,
            },
            makeAffixHost(),
          );
        }
        return after;
      },
      isTaskLayerEnabled: (layerId) => isActorTaskLayerEnabled(actor, layerId),
      isInTransformation: () => actor.inTransformation,
      setTransformationState: (active) => {
        if (actor.inTransformation === active) return;
        actor.inTransformation = active;
        curFrame = ctx.frameCounter;
        curSubStep = ctx._subStep;
        simClock.worldSec = ctx.worldSec;
        affixVm.dispatchEvent(
          {
            kind: active ? 'InTransformation' : 'OutTransformation',
            sourceId: actor.characterId,
            targetId: actor.characterId,
          },
          makeAffixHost(),
        );
      },
      modifyDepot: (depotId, op, value, isEnergy = false) =>
        applyExternalDepotOp(actor, depotId, op, value, isEnergy),
    };
    reusableCustomizerCtxByActor.set(actor.characterId, ctx);
    actor.customizerCtx = ctx;
  }

  const buildActorCustomizerContext = (
    actor: ActorRuntime,
    frame: number,
    subStep: number,
    worldSec: number,
    subStepDt: number,
    activeCast: ActiveCast | null,
    useSubStepEmitAttack: boolean = false,
  ): CustomizerHookContext => {
    const ctx = actor.customizerCtx as MutableCustomizerCtx;
    ctx.frameCounter = frame;
    ctx._f64[0] = worldSec;
    ctx._f64[1] = subStepDt;
    ctx._useSubStepEmitAttack = useSubStepEmitAttack;
    ctx.activeSkillId = activeCast?.skillId ?? null;
    ctx.activeStateId = activeCast?.stateDef.state ?? null;
    ctx.castId = activeCast?.castId ?? null;
    ctx.trigger = activeCast?.trigger;
    ctx.isFront = actor.characterId === frontActorId;
    ctx.targetId = activeCast?.targetId ?? enemyActorId;
    ctx._subStep = subStep;
    ctx.inputReleased = activeCast?.released;
    ctx._activeCast = activeCast;
    ctx._hasStopRecovery = activeCast !== null && activeCast.stateMeta.hasStopRecoveryDepotOps;
    return ctx;
  };

  // Apply initial buffs (if configured) and fire 10000 Once triggers at t=0
  const runInitialTriggers = (): void => {
    if (scenario.initialBuffs) {
      for (const ib of scenario.initialBuffs) {
        buffs.applyBuff({
          targetId: ib.targetId,
          sourceId: ib.sourceId,
          buffId: ib.buffId,
          level: ib.level ?? 1,
          count: ib.stacks ?? 1,
          overrideDurationMs: ib.overrideDurationMs,
          defOverride: ib.defOverride,
          sourceAttrs: actors.get(ib.sourceId)?.attrs ?? null,
          targetAttrs: actors.get(ib.targetId)?.attrs ?? null,
          combatSec: 0,
          callbacks: buffCallbacks,
        });
      }
    }
    affixVm.dispatchEvent({ kind: 'Once' }, makeAffixHost());
  };
  // Initial triggers run inside the same guard boundary as the frame loop.

  /**
   * B07/B08: Single unified poise/stun/stagger/weak commit helper shared across regular hits,
   * summons, customizer hits, 30035 bonus attacks, AND clash/parry reactions.
   * Always records worldMs for firstWeakWorldMs, emits stagger nodes (immediate or deferred),
   * and fires all 3 weak-enter affix events (ApplyStun / BeStunned / StunWeakSwitch).
   */
  const commitEnemyPoiseHit = (
    actor: ActorRuntime,
    hitTarget: TargetRuntime,
    baseStunHit: number,
    baseStunAilments: number,
    parryStunAdd: number,
    baseStagger: number,
    weakIncreaseMs: number,
    frame: number,
    subStep: number,
    worldSec: number,
    localFrame: number | null,
    attackId?: number,
    hitOverride?: ActiveHitSnapshotOverride,
    reasonPrefix?: string,
    targetLedgerEntry?: MutableDamageLedgerEntry,
  ): boolean => {
    if (!isTargetAlive(hitTarget)) return false;

    const activeEnemyPoise =
      hitTarget.targetId === enemyActorId ? enemyRunner?.getActivePoiseState() : undefined;
    const stunLocked = Boolean(activeEnemyPoise?.isStunLocked);
    const isSuperArmored = Boolean(
      activeEnemyPoise?.hasSuperArmor || activeEnemyPoise?.hasSuperArmorNormal,
    );

    const attackerStunAddBp =
      actor.attrs.getRateBp('ATK_Stun_Add_Rate') +
      (hitOverride?.attackerBpDelta['ATK_Stun_Add_Rate'] ?? 0);
    const defenderStunSubBp =
      hitTarget.attrs.getRateBp('DEF_Stun_Sub_Rate') + hitTarget.stunSubRateBpOverride;
    const attackerStaggerAddBp =
      actor.attrs.getRateBp('ATK_Stagger_Add_Rate') +
      (hitOverride?.attackerBpDelta['ATK_Stagger_Add_Rate'] ?? 0);
    const defenderStaggerAmpBp = hitTarget.attrs.getRateBp('DEF_Stagger_Add_Rate');

    staggerNodesScratch.length = 0;
    const previousExtension = hitTarget.poise.currentExtensionMs;
    const prevStunAdded = collectTrace ? hitTarget.poise.totalStunAddedValue : 0;
    const enteredWeak = hitTarget.poise.onHitFast(
      stunLocked ? 0 : baseStunHit,
      stunLocked ? 0 : baseStunAilments,
      baseStagger,
      weakIncreaseMs,
      worldSec * 1000,
      isSuperArmored,
      stunLocked ? 0 : parryStunAdd,
      attackerStunAddBp,
      defenderStunSubBp,
      attackerStaggerAddBp,
      defenderStaggerAmpBp,
      staggerNodesScratch,
    );
    if (collectTrace) {
      const entryRef = targetLedgerEntry ?? lastDamageLedgerEntry;
      if (entryRef !== null) {
        const stunDelta = hitTarget.poise.totalStunAddedValue - prevStunAdded;
        if (
          entryRef.actorId === actor.characterId &&
          entryRef.targetId === hitTarget.targetId &&
          entryRef.attackId === attackId &&
          entryRef.frame === frame
        ) {
          if (stunDelta > 0) {
            entryRef.stunApplied =
              Math.round(((entryRef.stunApplied ?? 0) + stunDelta) * 10_000) / 10_000;
          }
          if (entryRef.hitSnapshot) {
            entryRef.hitSnapshot.targetPoiseAfter = Math.round(hitTarget.poise.stunValue * 100) / 100;
          }
        }
      }
    }
    hitTarget.stunned = hitTarget.poise.stunned;

    const extendedMs = hitTarget.poise.currentExtensionMs - previousExtension;
    if (extendedMs > 0 && recordEvent()) {
      pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.EnemyWeakExtend, hitTarget.targetId, {
        attackId,
        detail: `extendedMs=${extendedMs.toFixed(3)} usedMs=${hitTarget.poise.currentExtensionMs.toFixed(3)} capMs=${hitTarget.poise.weakExtensionBudgetMs}`,
      });
    }
    if (staggerNodesScratch.length > 0 && recordEvent()) {
      for (let ni = 0; ni < staggerNodesScratch.length; ni++) {
        const nodeIdx = staggerNodesScratch[ni]!;
        pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.EnemyStaggerNode, hitTarget.targetId, {
          attackId,
          detail: `node=${nodeIdx}/${hitTarget.poise.staggerTriggerCount} stun=${hitTarget.poise.stunValue.toFixed(2)}/${hitTarget.poise.maxStun} deferred=false`,
        });
      }
    }

    if (enteredWeak) {
      for (let ai = 0; ai < actorList.length; ai++) {
        const ac = actorList[ai]!.activeCast;
        if (ac !== null && ac.stateMeta.hasExecutePreCheck) {
          ac.timeF64[1] = -1;
        }
      }
      if (recordEvent()) {
        const prefix = reasonPrefix ? `${reasonPrefix} ` : '';
        pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.EnemyWeakEnter, hitTarget.targetId, {
          attackId,
          detail: `${prefix}stun=${hitTarget.poise.stunValue}/${hitTarget.poise.maxStun} weakMs=${hitTarget.poise.staticWeakenDurationMs} capMs=${hitTarget.poise.weakExtensionBudgetMs} phase=${hitTarget.poise.phase}`,
        });
      }
      affixVm.dispatchEvent(
        { kind: 'ApplyStun', sourceId: actor.characterId, targetId: hitTarget.targetId },
        makeAffixHost(),
      );
      affixVm.dispatchEvent(
        { kind: 'BeStunned', sourceId: actor.characterId, targetId: hitTarget.targetId },
        makeAffixHost(),
      );
      affixVm.dispatchEvent(
        { kind: 'StunWeakSwitch', sourceId: actor.characterId, targetId: hitTarget.targetId, newValue: 1 },
        makeAffixHost(),
      );
    }
    return enteredWeak;
  };

  const applyTargetHitSideEffects = (
    actor: ActorRuntime,
    hitTarget: TargetRuntime,
    atkDef: AttackDef,
    skillLv: number,
    attackId: number,
    frame: number,
    subStep: number,
    worldSec: number,
    localFrame: number | null,
    hitOverride?: ActiveHitSnapshotOverride,
    skillIdForDiag?: string,
    targetLedgerEntry?: MutableDamageLedgerEntry,
  ): void => {
    // B04: Do not apply poise/stun/break/resonance to a target killed on this hit or already dead
    if (!isTargetAlive(hitTarget)) return;

    // Capture pre-hit target stun & break multipliers so breaking hits settle with pre-hit state (§4.5)
    const preHitStunned = hitTarget.stunned;
    const preHitCatalystBp = hitTarget.attrs.getRateBp('DEF_Pursue_Catalyst');
    const preHitStunAccumRate =
      preHitCatalystBp > 0 ? preHitCatalystBp / 10_000 : hitTarget.stunAccumRate;
    const atkRoute = normalizeDamageRoute(hitOverride?.routeOverride ?? atkDef.route);

    // P4 + B07 + B08: Unified enemy poise/stun, equal-division stagger nodes & weak entry
    commitEnemyPoiseHit(
      actor,
      hitTarget,
      atkDef.stunHit,
      atkDef.stunAilments,
      0,
      atkDef.stagger,
      atkDef.weakIncreaseMs,
      frame,
      subStep,
      worldSec,
      localFrame,
      attackId,
      hitOverride,
      undefined,
      targetLedgerEntry,
    );

    // B03 (§4.5): Dynamic Break Exploit progression — Normal attacks with purseRate > 0 advance
    // both per-target breakDefLoss and stunAccumRate from 1.00 up to 1.50 (reset only on EnemyWeakExit).
    if (atkDef.purseRate > 0 && atkRoute === DAMAGE_ROUTE.Normal) {
      const breakExploitPts = Math.max(
        0,
        actor.attrs.getRateBp('ATK_Pursue_BreakDEF') +
          (hitOverride?.attackerBpDelta['ATK_Pursue_BreakDEF'] ?? 0),
      );
      if (breakExploitPts > 0) {
        const purseRatio = trunc4(atkDef.purseRate) / 10_000;
        const deltaRatio = trunc4(breakExploitPts * purseRatio) / 10_000;
        if (deltaRatio > 0) {
          hitTarget.breakDefLoss = Math.min(
            1.5,
            Math.max(1.0, Math.round((hitTarget.breakDefLoss + deltaRatio) * 1e8) / 1e8),
          );
          hitTarget.stunAccumRate = Math.min(
            1.5,
            Math.max(1.0, Math.round((hitTarget.stunAccumRate + deltaRatio) * 1e8) / 1e8),
          );
        }
      }
    }

    // P4: Monster counterattack bar accumulation (MonsterCounterattackAudit.md 0xA319090 + 0x9AC8A24)
    if (hitTarget.counterattack.max > 0.0001) {
      const atk252Bp = actor.attrs.getRateBp('Counterattack_Add_Rate');
      const def253Bp = scenario.enemy.counterattackAttr253Bp ?? 0;
      const actualCounter = computeActualCounterattackAdd(
        atkDef.counterAdd,
        atk252Bp,
        def253Bp,
        1,
      );
      hitTarget.counterattack.onHitFast(actualCounter);
    }

    // M3c + B05: Multiplayer Mixed Resonance Gauge Ledger + Anomaly Diagnostics (zero-alloc fast path)
    if (isResonanceElement(atkDef.element)) {
      let baseElemGain = 0;
      const elemSeries = atkDef.elementByLevel;
      const elemAnoms = atkDef.dataAnomalies;
      if (elemSeries && elemSeries.length > 0 && !(elemAnoms && elemAnoms.length > 0)) {
        const sLen = elemSeries.length;
        const lvIdx = Math.trunc(skillLv) - 1;
        if (lvIdx >= 0 && lvIdx < sLen) {
          const v = elemSeries[lvIdx]!;
          if (Number.isFinite(v) && v >= 0) {
            baseElemGain = v;
          } else {
            const elemLookup = resolveAttackLevelSeriesValue(elemSeries, skillLv, 'elementByLevel', elemAnoms);
            if (elemLookup.status === 'corrupt_negative' || elemLookup.status === 'non_finite') {
              pushDiagnosticWarning(
                `elem_anom:${actor.characterId}:${skillIdForDiag ?? ''}:${attackId}`,
                'ATTACK_ELEMENT_DATA_ANOMALY',
                `Character ${actor.characterId} skill ${skillIdForDiag || 'unknown'} attack ${attackId} has corrupt/missing BloodDamageElement (${elemLookup.status}); resonance injection kept at 0 without fabricating fallback values`,
                `core.attacks.${attackId}.elementByLevel`,
              );
            }
            baseElemGain = elemLookup.value;
          }
        } else if (sLen === 1 && Number.isFinite(elemSeries[0]!) && elemSeries[0]! >= 0) {
          baseElemGain = elemSeries[0]!;
        } else {
          const elemLookup = resolveAttackLevelSeriesValue(elemSeries, skillLv, 'elementByLevel', elemAnoms);
          if (elemLookup.status === 'corrupt_negative' || elemLookup.status === 'non_finite') {
            pushDiagnosticWarning(
              `elem_anom:${actor.characterId}:${skillIdForDiag ?? ''}:${attackId}`,
              'ATTACK_ELEMENT_DATA_ANOMALY',
              `Character ${actor.characterId} skill ${skillIdForDiag || 'unknown'} attack ${attackId} has corrupt/missing BloodDamageElement (${elemLookup.status}); resonance injection kept at 0 without fabricating fallback values`,
              `core.attacks.${attackId}.elementByLevel`,
            );
          } else if (elemLookup.status === 'out_of_bounds' || elemLookup.status === 'missing_level_clamped') {
            pushDiagnosticWarning(
              `elem_oob:${actor.characterId}:${attackId}:${skillLv}`,
              'ATTACK_LEVEL_SERIES_BOUNDS',
              `Character ${actor.characterId} attack ${attackId} skillLv=${skillLv} triggered BloodDamageElement lookup status=${elemLookup.status}`,
              `core.attacks.${attackId}.elementByLevel`,
            );
          }
          baseElemGain = elemLookup.value;
        }
      } else if (elemAnoms && elemAnoms.length > 0) {
        const elemLookup = resolveAttackLevelSeriesValue(elemSeries, skillLv, 'elementByLevel', elemAnoms);
        if (elemLookup.status === 'corrupt_negative' || elemLookup.status === 'non_finite') {
          pushDiagnosticWarning(
            `elem_anom:${actor.characterId}:${skillIdForDiag ?? ''}:${attackId}`,
            'ATTACK_ELEMENT_DATA_ANOMALY',
            `Character ${actor.characterId} skill ${skillIdForDiag || 'unknown'} attack ${attackId} has corrupt/missing BloodDamageElement (${elemLookup.status}); resonance injection kept at 0 without fabricating fallback values`,
            `core.attacks.${attackId}.elementByLevel`,
          );
        }
        baseElemGain = elemLookup.value;
      }
      if (baseElemGain > 0) {
      const effBp =
        actor.attrs.getRateBp('ATK_AbnElemAccumEfficiency') +
        (hitOverride?.attackerBpDelta['ATK_AbnElemAccumEfficiency'] ?? 0);
      const resSkillKeys = getSkillAttrKeys(atkDef.skillType);
      const skillGainBonus =
        resSkillKeys !== null && resSkillKeys.scaleAmp
          ? (actor.attrs.getRateBp(resSkillKeys.scaleAmp) +
              (hitOverride?.attackerBpDelta[resSkillKeys.scaleAmp] ?? 0)) /
            10_000
          : 0;
      const gain = computeResonanceGainFast(
        atkRoute,
        baseElemGain,
        effBp,
        preHitStunned,
        preHitStunAccumRate,
        skillGainBonus,
      );
      if (gain > 0 && hitTarget.abnormalThreshold > 0) {
        if (collectTrace) {
          const entryRef = targetLedgerEntry ?? lastDamageLedgerEntry;
          if (
            entryRef !== null &&
            entryRef.actorId === actor.characterId &&
            entryRef.targetId === hitTarget.targetId &&
            entryRef.attackId === attackId &&
            entryRef.frame === frame
          ) {
            entryRef.resonanceGain =
              Math.round(((entryRef.resonanceGain ?? 0) + gain) * 10_000) / 10_000;
          }
        }
        const el = atkDef.element;
        const attrsVer = actor.attrs.getMutationVersion();
        let snap: ResonanceContributionSnapshot;
        if (
          hitOverride === undefined &&
          actor.cachedResSnap !== null &&
          actor.cachedResSnapVersion === attrsVer &&
          actor.cachedResSnapElem === el
        ) {
          snap = actor.cachedResSnap;
        } else {
          const elemKeys = getElemAttrKeys(el);
          const elemDmgAddBp =
            actor.attrs.getRateBp('ATK_Damage_Add_Rate') +
            (hitOverride?.attackerBpDelta['ATK_Damage_Add_Rate'] ?? 0) +
            (elemKeys
              ? actor.attrs.getRateBp(elemKeys.dmgAdd) + (hitOverride?.attackerBpDelta[elemKeys.dmgAdd] ?? 0)
              : 0);
          const deepenBp =
            actor.attrs.getRateBp('ATK_Damage_Extra_Rate') +
            (hitOverride?.attackerBpDelta['ATK_Damage_Extra_Rate'] ?? 0) +
            (elemKeys
              ? actor.attrs.getRateBp(elemKeys.deepen) + (hitOverride?.attackerBpDelta[elemKeys.deepen] ?? 0)
              : 0);
          const elemPenBp = elemKeys
            ? actor.attrs.getRateBp(elemKeys.pen) + (hitOverride?.attackerBpDelta[elemKeys.pen] ?? 0)
            : 0;
          const resPenBp =
            actor.attrs.getRateBp('ATK_ElementDamage_Spec') +
            (hitOverride?.attackerBpDelta['ATK_ElementDamage_Spec'] ?? 0);
          const finalAddBp =
            actor.attrs.getRateBp('ATK_FinalDamage_Add_Rate') +
            (hitOverride?.attackerBpDelta['ATK_FinalDamage_Add_Rate'] ?? 0);
          const finalFlatAdd =
            actor.attrs.getRateBp('ATK_FinalDamage_Add_Value') +
            (hitOverride?.attackerBpDelta['ATK_FinalDamage_Add_Value'] ?? 0);
          snap = {
            actorId: actor.characterId,
            attackerLevel: actor.level,
            atk:
              actor.attrs.getCombatFloat('ATK') + (hitOverride?.attackerFlatDelta['ATK'] ?? 0),
            dmgAddRatio: elemDmgAddBp / 10_000,
            deepenAddRatio: deepenBp / 10_000,
            elemPenRatio: elemPenBp / 10_000,
            resPenRatio: resPenBp / 10_000,
            finalDmgAddRatio: finalAddBp / 10_000,
            finalFlatAdd,
            resCritRateBp:
              actor.attrs.getRateBp('ATK_Abn_CriticalChance') +
              (hitOverride?.attackerBpDelta['ATK_Abn_CriticalChance'] ?? 0),
            resCritAmpBp:
              actor.attrs.getRateBp('ATK_Abn_CriticalDamage') +
              (hitOverride?.attackerBpDelta['ATK_Abn_CriticalDamage'] ?? 0),
          };
          if (hitOverride === undefined) {
            actor.cachedResSnapVersion = attrsVer;
            actor.cachedResSnapElem = el;
            actor.cachedResSnap = snap;
          }
        }
        reusableInjectReq.targetId = hitTarget.targetId;
        reusableInjectReq.element = el;
        reusableInjectReq.gain = gain;
        reusableInjectReq.snapshot = snap;
        reusableInjectReq.combatSec = simClockF64[0]!;
        reusableInjectReq.worldSec = worldSec;
        const triggered = resonance.injectGauge(reusableInjectReq);
        for (let pi = 0; pi < triggered.length; pi++) {
          const item = triggered[pi]!;
          const p = item.proc;
          if (recordEvent()) {
            pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.AbnormalFinalState, p.ownerId, {
              attackId,
              reasonCode: p.overflowPolicy,
              detail: `proc=#${p.procId} elem=${p.element} tgt=${p.targetId} owner=${p.ownerId} trigger=${p.triggerActorId} top=${p.topContributorId} atk=${p.blended.atk.toFixed(2)} devour=${p.devouredGauge} overflow=${p.overflowCarryoverAmount}`,
            });
          }
          if (affixVm.hasListeners('AbnormalEnterFinalState')) {
            dispatchSimpleAffixEv(
              'AbnormalEnterFinalState',
              p.ownerId,
              p.targetId,
              undefined,
              undefined,
              undefined,
              p.element,
              attackId,
            );
          }
          for (let si = 0; si < item.immediateStrikes.length; si++) {
            settleResonanceStrike(item.immediateStrikes[si]!);
          }
        }
      }
      }
    }
  };

  const applyHitContact = (
    actor: ActorRuntime,
    cast: ActiveCast,
    frame: number,
    subStep: number,
    worldSec: number,
    attackId: number,
    ledgerKey: string,
    detail: string,
    sourceKind: 'direct' | 'customizer' = 'direct',
    targetBuffId?: number,
    causerBuffId?: number,
    attackName?: string,
  ): void => {
    const resolvedTargets = resolveLivingHitTargets(
      cast.targetPolicy,
      cast.targetId,
      cast.cleaveCount,
    );
    if (resolvedTargets.length === 0) return;
    const localFrame = localTimeToFrame(cast.timeF64[0]!, actor.shard.fps);
    const atkDef = getAttackDef(attackId);
    let anyHitApplied = false;
    const hitSeqKey =
      collectTrace || (atkDef !== undefined && atkDef.energyReduce > 0)
        ? resourceSequenceScope === RESOURCE_SEQUENCE_SCOPE.PerCast
          ? `cast:${cast.castId}`
          : `cast:${cast.castId}:${ledgerKey || `atk:${attackId}`}`
        : '';

    const singleTargetDirect = resolvedTargets.length === 1 && sourceKind === 'direct' && ledgerKey === '';
    for (let ti = 0; ti < resolvedTargets.length; ti++) {
      const targetId = resolvedTargets[ti]!;
      if (!singleTargetDirect) {
        if (cast.hitLedger === null) cast.hitLedger = new Set();
        const perTargetKey = `${ledgerKey}:tgt:${targetId}`;
        if (cast.hitLedger.has(perTargetKey)) continue;
        cast.hitLedger.add(perTargetKey);
      }
      anyHitApplied = true;
      curFrame = frame;
      curSubStep = subStep;
      simClockF64[1] = worldSec;

      let prevAttacked: number;
      if (targetList.length === 1 && targetId === enemyActorId) {
        prevAttacked = cast.primaryAttackedCount;
        cast.primaryAttackedCount = prevAttacked + 1;
      } else {
        if (cast.attackedCountByTarget === null) cast.attackedCountByTarget = new Map();
        prevAttacked = cast.attackedCountByTarget.get(targetId) ?? 0;
        cast.attackedCountByTarget.set(targetId, prevAttacked + 1);
      }
      const prevSkillAtk = cast.skillAttackCount;
      cast.skillAttackCount = prevSkillAtk + 1;

      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.HitContact, actor.characterId, {
          castId: cast.castId,
          epoch: cast.epoch,
          commandId: cast.commandId,
          skillId: cast.skillId,
          state: cast.stateDef.state,
          attackId,
          detail,
        });
      }

      const sp = acquireSettleParams();
      sp.actor = actor;
      sp.targetId = targetId;
      sp.attackId = attackId;
      sp.skillId = cast.skillId;
      sp.commandId = cast.commandId;
      sp.castId = cast.castId;
      sp.epoch = cast.epoch;
      sp.stateName = cast.stateDef.state;
      sp.localFrame = localFrame;
      sp.sourceKind = sourceKind;
      sp.attackedCount = prevAttacked + ti;
      sp.skillAttackCount = prevSkillAtk;
      sp.manualCrit = cast.command.critHits?.[prevSkillAtk];
      const settled = settleAttackEvent(sp);
      const settledOk = settled.settled;
      const settledSkillLv = settled.skillLv;
      const settledOverride = settled.lastHitOverride;
      const settledLedger = settled.ledgerEntry;

      const hitTarget = targets.get(targetId);
      if (atkDef && settledOk && hitTarget) {
        if (sourceKind === 'direct' && attackName) {
          if (cast.outgoingFieldHitEpoch !== cast.epoch) {
            cast.outgoingFieldHitEpoch = cast.epoch;
            if (cast.outgoingFieldHitNames) cast.outgoingFieldHitNames.clear();
            else cast.outgoingFieldHitNames = new Set();
          }
          cast.outgoingFieldHitNames!.add(attackName);
          cast.timeF64[1] = -1;
        }
        // B02: Unified same-sequence resource settlement (both bleed energy & permanent liquid share hitSeqKey)
        grantHitResources(
          actor,
          hitTarget,
          atkDef,
          hitSeqKey,
          sourceKind === 'customizer' ? 'customizer_hit' : 'direct_hit',
          frame,
          worldSec,
          cast.skillId,
          attackId,
          settledLedger,
        );
        if (isTargetAlive(hitTarget)) {
          applyTargetHitSideEffects(
            actor,
            hitTarget,
            atkDef,
            settledSkillLv,
            attackId,
            frame,
            subStep,
            worldSec,
            localFrame,
            settledOverride,
            cast.skillId,
            settledLedger,
          );
        }
      }
      if (targetBuffId && targetBuffId > 0) {
        applyExternalBuff(actor, targetId, targetBuffId, 1, settledSkillLv);
      }
      if (atkDef?.hitStopTarget && atkDef.hitStopTarget.durationSec > 0) {
        const curveKeys = atkDef.hitStopTarget.curve
          ? timeDilationCurveMap.get(atkDef.hitStopTarget.curve)
          : undefined;
        bus.applyActorHitStop(
          targetId,
          atkDef.hitStopTarget.durationSec,
          curveKeys ?? 0.05,
          TIME_DILATION_TYPE.PauseFrame,
        );
      }
    }

    if (!anyHitApplied) return;

    if (causerBuffId && causerBuffId > 0) {
      applyExternalBuff(actor, actor.characterId, causerBuffId, 1, 1);
    }

    if (atkDef?.hitStopSelf && atkDef.hitStopSelf.durationSec > 0) {
      const curveKeys = atkDef.hitStopSelf.curve
        ? timeDilationCurveMap.get(atkDef.hitStopSelf.curve)
        : undefined;
      const applied = bus.applyActorHitStop(
        actor.characterId,
        atkDef.hitStopSelf.durationSec,
        curveKeys ?? 0.05,
        TIME_DILATION_TYPE.PauseFrame,
      );
      if (applied) {
        hitStopCount += 1;
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.HitStopApplied, actor.characterId, {
            castId: cast.castId,
            attackId,
            hitStopMs: atkDef.hitStopSelf.durationSec * 1000,
            detail: `self PauseFrame ${atkDef.hitStopSelf.durationSec}s (${atkDef.hitStopSelf.curve ?? 'const'})`,
          });
        }
      }
    }

    const customizer = customizers.get(actor.characterId);
    customizer?.onAttackHit?.(
      buildActorCustomizerContext(actor, frame, subStep, worldSec, 0, cast),
      attackId,
    );
    if (anyHitListenerActors.length > 0) {
      const hitElem = atkDef?.element ?? 'None';
      for (let oi = 0; oi < anyHitListenerActors.length; oi++) {
        const other = anyHitListenerActors[oi]!;
        other.customizer!.onAnyActorAttackHit!(
          buildActorCustomizerContext(other, frame, subStep, worldSec, 0, other.activeCast),
          actor.characterId,
          attackId,
          hitElem,
        );
      }
    }
  };

  handleSummonDespawnFn = (ent, reason, frame, subStep, worldSec) => {
    if (
      (reason === 'expired' || reason === 'max_hits' || reason === 'detonated') &&
      ent.def.onDespawnDamageId &&
      ent.def.onDespawnDamageId > 0
    ) {
      const owner = actors.get(ent.ownerId);
      const despawnAtkId = ent.def.onDespawnDamageId;
      const atkDef = getAttackDef(despawnAtkId);
      if (owner && atkDef) {
        const hitTargets = resolveLivingHitTargets(
          ent.targetPolicyOverride ?? ent.def.targetPolicy,
          ent.primaryTargetId,
          ent.cleaveCountOverride ?? ent.def.cleaveCount,
        );
        curFrame = frame;
        curSubStep = subStep;
        simClock.worldSec = worldSec;
        const despawnSeqKey =
          collectTrace || atkDef.energyReduce > 0
            ? `summon:${ent.instanceId}:despawn:${despawnAtkId}`
            : '';
        for (let ti = 0; ti < hitTargets.length; ti++) {
          const tid = hitTargets[ti]!;
          const sp = acquireSettleParams();
          sp.actor = owner;
          sp.targetId = tid;
          sp.attackId = despawnAtkId;
          sp.skillId = ent.skillId;
          sp.commandId = ent.commandId;
          sp.castId = ent.castId;
          sp.localFrame = 0;
          sp.attrsOverride = ent.snapshotAttrs ?? undefined;
          sp.sourceKind = 'summon';
          sp.attackedCount = ti;
          sp.skillAttackCount = ent.hitsDone;
          if (collectTrace) {
            sp.parentCommandId = ent.commandId;
            sp.parentCastId = ent.castId;
            sp.parentSkillId = ent.skillId;
            sp.parentSource = `summon:${ent.summonId}`;
            sp.summonId = ent.summonId;
          }
          const settled = settleAttackEvent(sp);
          const settledOk = settled.settled;
          const settledSkillLv = settled.skillLv;
          const settledOverride = settled.lastHitOverride;
          const settledLedger = settled.ledgerEntry;
          const enemyTgt = targets.get(tid);
          if (settledOk && enemyTgt) {
            grantHitResources(
              owner,
              enemyTgt,
              atkDef,
              despawnSeqKey,
              'summon_hit',
              frame,
              worldSec,
              ent.skillId,
              despawnAtkId,
              settledLedger,
            );
            if (isTargetAlive(enemyTgt)) {
              applyTargetHitSideEffects(
                owner,
                enemyTgt,
                atkDef,
                settledSkillLv,
                despawnAtkId,
                frame,
                subStep,
                worldSec,
                null,
                settledOverride,
                ent.skillId,
                settledLedger,
              );
            }
          }
        }
        // Notify owner on natural/expired despawn explosions (detonation already accounted by caller)
        if (reason !== 'detonated') {
          owner.customizer?.onAnyActorAttackHit?.(
            buildActorCustomizerContext(owner, frame, subStep, worldSec, 0, owner.activeCast),
            owner.characterId,
            despawnAtkId,
            atkDef.element ?? 'None',
          );
        }
      }
    }
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, null, SIM_EVENT_KIND.SummonDespawn, ent.ownerId, {
        castId: ent.castId,
        commandId: ent.commandId,
        skillId: ent.skillId,
        attackId: ent.def.onDespawnDamageId,
        reasonCode: reason.toUpperCase(),
        detail: `inst=${ent.instanceId} summon=${ent.summonId} kind=${ent.def.kind} hits=${ent.hitsDone}`,
      });
    }
  };

  transitionActorStateFn = (actor, targetState, frame, subStep, worldSec, subDt) => {
    const cast = actor.activeCast;
    if (!cast) return false;
    const shardIdx = getShardLookupIndex(actor.shard);
    const nextState =
      shardIdx.stateByActionAndName.get(cast.action.slug)?.get(targetState) ??
      cast.action.states.find((st) => st.state === targetState);
    if (!nextState) return false;
    clearCastUltimateHandles(cast, actor.characterId, frame, subStep, worldSec);
    const prevName = cast.stateDef.state;
    cast.epoch += 1;
    cast.stateDef = nextState;
    cast.stateMeta = shardIdx.stateMeta.get(nextState) ?? buildStateFastMeta(nextState, actor.shard.fps);
    cast.timeF64[0] = subDt > 0 ? subDt : 0;
    cast.timeF64[1] = -1;
    cast.timeF64[3] = 0;
    cast.justEnteredThisSubStep = true;
    const nextTemplates = cast.stateMeta.taskTemplates;
    resetActorTaskBuffers(actor, nextTemplates.length);
    cast.taskTemplates = nextTemplates;
    cast.taskStates = actor.castTaskStates;
    cast.taskHitFired = actor.castTaskHitFired;
    cast.pendingTasks = nextTemplates.length;
    cast.tier2FiredMask = 0;
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, localTimeToFrame(cast.timeF64[0]!, actor.shard.fps), SIM_EVENT_KIND.StateTransition, actor.characterId, {
        castId: cast.castId,
        epoch: cast.epoch,
        commandId: cast.commandId,
        skillId: cast.skillId,
        state: nextState.state,
        detail: `${prevName} -> ${nextState.state}`,
      });
    }
    actor.customizer?.onSkillStateEnter?.(
      buildActorCustomizerContext(actor, frame, subStep, worldSec, subDt, cast),
      nextState.state,
    );
    return true;
  };

  const clearCastUltimateHandles = (
    cast: ActiveCast,
    actorId: string,
    frame: number,
    subStep: number,
    worldSec: number,
  ): void => {
    if (!cast.activeUltHandles || cast.activeUltHandles.size === 0) return;
    for (const h of cast.activeUltHandles) {
      bus.clearUltimateSpec(h);
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, localTimeToFrame(cast.timeF64[0]!, 60), SIM_EVENT_KIND.UltimateTimeStopEnd, actorId, {
          castId: cast.castId,
          skillId: cast.skillId,
          detail: `handle=${h}`,
        });
      }
    }
    cast.activeUltHandles.clear();
  };

  const exitActiveCast = (
    actor: ActorRuntime,
    frame: number,
    subStep: number,
    worldSec: number,
    reason: string,
  ): void => {
    const prev = actor.activeCast;
    if (!prev) return;
    clearCastUltimateHandles(prev, actor.characterId, frame, subStep, worldSec);
    prev.epoch += 1;
    const localFrame = localTimeToFrame(prev.timeF64[0]!, actor.shard.fps);
    const customizer = customizers.get(actor.characterId);
    customizer?.onSkillCastExit?.(
      buildActorCustomizerContext(actor, frame, subStep, worldSec, 0, prev),
      prev.skillId,
    );
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, localFrame, SIM_EVENT_KIND.CastExit, actor.characterId, {
        castId: prev.castId,
        epoch: prev.epoch,
        commandId: prev.commandId,
        skillId: prev.skillId,
        state: prev.stateDef.state,
        detail: reason,
      });
    }
    if (worldSec > simClockF64[5]!) simClockF64[5] = worldSec;
    actor.activeCast = null;
    actor.inCoaxialOffField = false;
    curFrame = frame;
    curSubStep = subStep;
    simClockF64[1] = worldSec;
    if (affixVm.hasListeners('CloseSkill')) {
      dispatchSimpleAffixEv('CloseSkill', actor.characterId, undefined, prev.skillId, prev.action.primarySkillType);
    }
  };

  const tryDispatchCommand = (
    cmd: ScenarioCommand,
    actor: ActorRuntime,
    frame: number,
    subStep: number,
    worldSec: number,
    subStepDt: number,
  ): void => {
    lastCommand = cmd.id;
    dispatchedCommands.add(cmd.id);
    const isFront = actor.characterId === frontActorId;
    const allowOffFieldStart =
      cmd.kind !== 'move' && Boolean(actor.customizer?.canStartSkillOffField?.(cmd.skillId));
    const activeCastNow = actor.activeCast;
    let active: {
      readonly activeSkillId: string;
      readonly activeState: CharacterActionState;
      readonly localFrame: number;
    } | null = null;
    if (activeCastNow !== null) {
      reusableGateActive.activeSkillId = activeCastNow.skillId;
      reusableGateActive.activeState = activeCastNow.stateDef;
      reusableGateActive.localFrame = localTimeToFrame(activeCastNow.timeF64[0]!, actor.shard.fps);
      active = reusableGateActive;
    }

    if (cmd.kind === 'move') {
      const moveGate = evaluateMoveCancelGate(active, isFront);
      if (!moveGate.passed) {
        rejectedCommands += 1;
        setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, moveGate.code, moveGate.detail);
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            reasonCode: moveGate.code ?? undefined,
            detail: moveGate.detail,
          });
        }
        return;
      }
      acceptedCommands += 1;
      if (worldSec > simClockF64[5]!) simClockF64[5] = worldSec;
      if (actor.activeCast) {
        exitActiveCast(actor, frame, subStep, worldSec, `cancelled_by_move:${cmd.id}`);
      }
      setCmdOutcome(cmd.id, 'accepted', frame, roundMs(worldSec), active?.localFrame ?? null, null, null, moveGate.detail);
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.MoveCancelAccepted, actor.characterId, {
          commandId: cmd.id,
          detail: moveGate.detail,
        });
      }
      return;
    }

    if (!isFront && !allowOffFieldStart) {
      const offFieldDetail = `actor ${actor.characterId} is off-field (front=${frontActorId}) and cannot start skill ${cmd.skillId}`;
      rejectedCommands += 1;
      if (!skipOutcomeRecords) {
        setCmdOutcome(
          cmd.id,
          'rejected',
          frame,
          roundMs(worldSec),
          active?.localFrame ?? null,
          null,
          GATE_REJECTION.OffFieldNotFront,
          offFieldDetail,
        );
      }
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
          commandId: cmd.id,
          skillId: cmd.skillId,
          reasonCode: GATE_REJECTION.OffFieldNotFront,
          detail: offFieldDetail,
        });
      }
      return;
    }

    const cmdDef = selectCommandDef(actor.shard, cmd.skillId, cmd.trigger, active?.activeState);
    if (cmdDef) {
      if (actor.activeCast) actor.activeCast.pendingInput = {
        key: cmdDef.key, trigger: cmd.trigger ?? cmdDef.trigger,
      };
      actor.customizer?.onCommandInput?.(
        buildActorCustomizerContext(actor, frame, subStep, worldSec, subStepDt, actor.activeCast),
        cmdDef.key,
        cmdDef.trigger || cmd.trigger || 'Pressed',
      );
    }
    if (!cmdDef) {
      rejectedCommands += 1;
      setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, GATE_REJECTION.UnknownCommand, `No command definition for skill ${cmd.skillId}`);
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
          commandId: cmd.id,
          skillId: cmd.skillId,
          reasonCode: GATE_REJECTION.UnknownCommand,
          detail: `No command definition for skill ${cmd.skillId}`,
        });
      }
      return;
    }

    teamResources['TeamStamina'] = simClockF64[6]!;
    reusableGateInput.command = cmdDef;
    reusableGateInput.actorSpace = actor.space;
    reusableGateInput.preDefuse = cmd.preDefuse;
    // A ground execution is available during the actual break only. Never persist
    // its input tag on the character or add it to the opening loadout.
    const execution = cmdDef.needTag && targets.get(cmd.targetId ?? enemyActorId)?.stunned &&
      getShardLookupIndex(actor.shard).actionBySkillId.get(cmd.skillId);
    reusableGateInput.actorTags = execution && execution.primarySkillType === 'SkillType_Execution' &&
      execution.slug.includes('stand') ? new Set([...actor.tags, cmdDef.needTag!]) : actor.tags;
    reusableGateInput.teamResources = teamResources;
    reusableGateInput.cooldowns = actor.cooldowns;
    reusableGateInput.protectState = actor.protect;
    reusableGateInput.active = active;
    reusableGateInput.skipDetail = skipOutcomeRecords;
    reusableGateInput.isFront = isFront;
    reusableGateInput.allowOffFieldStart = allowOffFieldStart;
    const gate = evaluateSkillAdmissionGate(reusableGateInput);

    // Layer 5 Gratia Shield Attack readiness gate (sub_9C6EB68: WrapCheckValue = 1870)
    const gateCust = actor.customizer;
    if (
      gate.passed &&
      cmd.skillId === '15024002' &&
      gateCust?.isShieldAttackReady &&
      !gateCust.isShieldAttackReady()
    ) {
      rejectedCommands += 1;
      if (!skipOutcomeRecords) {
        setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, 'GATE_SHIELD_DEPOT_INSUFFICIENT', `Gratia shield depot below WrapCheckValue (1870) for ${cmd.skillId}`);
      }
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
          commandId: cmd.id,
          skillId: cmd.skillId,
          reasonCode: 'GATE_SHIELD_DEPOT_INSUFFICIENT',
          detail: `Gratia shield depot below WrapCheckValue (1870)`,
        });
      }
      return;
    }

    if (!gate.passed) {
      rejectedCommands += 1;
      if (!skipOutcomeRecords) {
        setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, gate.code, gate.detail);
      }
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
          commandId: cmd.id,
          skillId: cmd.skillId,
          reasonCode: gate.code ?? undefined,
          detail: gate.detail,
        });
      }
      return;
    }

    const shardIdx = getShardLookupIndex(actor.shard);
    const action =
      shardIdx.actionBySlug.get(cmdDef.actionSlug) ??
      shardIdx.actionBySkillId.get(cmd.skillId);
    const entryState = action ? (shardIdx.entryStateBySlug.get(action.slug) ?? null) : null;
    if (!action || !entryState) {
      rejectedCommands += 1;
      setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, GATE_REJECTION.ExtraStateMismatch, `Action or entry state missing for skill ${cmd.skillId}`);
      return;
    }

    // A02: Ultimate PermanentLiquid & Derived-Finisher payability gate (inclusive >=, never strict >)
    const isUltimateAction = action.primarySkillType === 'SkillType_Ultimate';
    const isDerivedFinisher = isUltimateAction && action.ultimateCostExempt === 'derived_finisher';
    const ultCost = isUltimateAction && !isDerivedFinisher
      ? (actor.shard.ultimateCostLiquid ?? actor.shard.permanentLiquidMax)
      : 0;
    if (isDerivedFinisher && resourcePolicy !== RESOURCE_POLICY.FreeSandbox && !actor.inTransformation) {
      rejectedCommands += 1;
      const dDetail = `derived finisher ${cmd.skillId} requires active transformation state (0 deducted)`;
      if (!skipOutcomeRecords) {
        setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, GATE_REJECTION.DerivedStateRequired, dDetail);
      }
      if (recordEvent()) {
        pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
          commandId: cmd.id,
          skillId: cmd.skillId,
          reasonCode: GATE_REJECTION.DerivedStateRequired,
          detail: dDetail,
        });
      }
      return;
    }
    if (ultCost > 0 && resourcePolicy !== RESOURCE_POLICY.FreeSandbox) {
      const ultGate = checkInclusiveResourceGate(
        'PermanentLiquid',
        ultCost,
        actor.permanentLiquid,
        GATE_REJECTION.UltimateLiquidInsufficient,
      );
      if (!ultGate.passed) {
        rejectedCommands += 1;
        const uDetail = `PermanentLiquid before=${actor.permanentLiquid.toFixed(4)} cost=${ultCost} source=weapon_depot (short by ${(ultCost - actor.permanentLiquid).toFixed(4)})`;
        if (!skipOutcomeRecords) {
          setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, ultGate.code, uDetail);
        }
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            reasonCode: ultGate.code ?? undefined,
            detail: uDetail,
          });
        }
        return;
      }
    }

    // A02: ChainSkill Reactor Energy gate (personal 100 vs Hilbert shared 50; inclusive >=; waived ONLY by FreeChain/FreeSupport or free_sandbox)
    const isChainAction = action.primarySkillType === 'SkillType_ChainSkill';
    const isSharedReactor = reactorMode === REACTOR_MODE.SharedHilbert;
    const chainCost = isChainAction
      ? (isSharedReactor
          ? (actor.shard.chainCostShared ?? DEFAULT_SHARED_CHAIN_COST)
          : (actor.shard.chainCostPersonal ?? DEFAULT_PERSONAL_CHAIN_COST))
      : 0;
    const chainCostSource = isSharedReactor ? 'hilbert_shared_reactor' : 'personal_reactor';
    const chainWaivedByCoaxial = isChainAction && actor.coaxialFreeChain;
    if (chainCost > 0 && !chainWaivedByCoaxial && resourcePolicy !== RESOURCE_POLICY.FreeSandbox) {
      const poolBal = isSharedReactor ? sharedReactorEnergy : actor.energy;
      const chainGate = checkInclusiveResourceGate(
        isSharedReactor ? 'SharedReactorEnergy' : 'PersonalReactorEnergy',
        chainCost,
        poolBal,
        GATE_REJECTION.ReactorEnergyInsufficient,
      );
      if (!chainGate.passed) {
        rejectedCommands += 1;
        const cDetail = `ReactorEnergy(${reactorMode}) before=${poolBal.toFixed(4)} cost=${chainCost} source=${chainCostSource} (short by ${(chainCost - poolBal).toFixed(4)})`;
        if (!skipOutcomeRecords) {
          setCmdOutcome(cmd.id, 'rejected', frame, roundMs(worldSec), active?.localFrame ?? null, null, chainGate.code, cDetail);
        }
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, active?.localFrame ?? null, SIM_EVENT_KIND.CommandRejected, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            reasonCode: chainGate.code ?? undefined,
            detail: cDetail,
          });
        }
        return;
      }
    }

    // Command accepted! Exit previous cast (cancels all pending body tasks)
    acceptedCommands += 1;
    if (worldSec > simClockF64[5]!) simClockF64[5] = worldSec;
    if (actor.activeCast) {
      exitActiveCast(actor, frame, subStep, worldSec, `cancelled_by_skill:${cmd.skillId}`);
    }

    // Consume team resource if applicable (TeamStamina activation check waived ONLY by coaxial continueEnable)
    const hadFreeStamina = actor.coaxialFreeStamina;
    const hadFreeChain = actor.coaxialFreeChain;
    actor.coaxialFreeStamina = false;
    actor.coaxialFreeChain = false;

    if (cmdDef.resType && (cmdDef.resCount ?? 0) > 0) {
      if (cmdDef.resType === 'TeamStamina' && hadFreeStamina) {
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `${cmdDef.resType}: waived_by_coaxial_free_window (0 deducted)`,
          });
        }
      } else {
        const before =
          cmdDef.resType === 'TeamStamina' ? simClockF64[6]! : (teamResources[cmdDef.resType] ?? 0);
        const cost = cmdDef.resCount ?? 0;
        const afterRes = Math.max(0, before - cost);
        teamResources[cmdDef.resType] = afterRes;
        if (cmdDef.resType === 'TeamStamina') simClockF64[6] = afterRes;
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `${cmdDef.resType}: ${before} -> ${afterRes}`,
          });
        }
      }
    }

    // Deduct Ultimate PermanentLiquid on cast admission (never waived by coaxial windows)
    if (isUltimateAction) {
      const before = actor.permanentLiquid;
      if (isDerivedFinisher) {
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `PermanentLiquid: ${before.toFixed(4)} -> ${before.toFixed(4)} (cost=0 exempt=derived_finisher)`,
          });
        }
      } else if (resourcePolicy === RESOURCE_POLICY.FreeSandbox) {
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `PermanentLiquid: ${before.toFixed(4)} -> ${before.toFixed(4)} (cost=${ultCost} source=weapon_depot exempt=free_sandbox)`,
          });
        }
      } else if (ultCost > 0) {
        const after = Math.max(0, Math.round((before - ultCost) * 10_000) / 10_000);
        actor.permanentLiquid = after;
        if (collectTrace) {
          resourceLedger.push({
            frame,
            worldMs: roundMs(worldSec),
            eventSeq: seq + 1,
            commandId: cmd.id,
            castId: nextCastId,
            sequenceKey: `deduct:${cmd.id}`,
            source: 'cast_deduct',
            pool: 'permanent_liquid',
            actorId: actor.characterId,
            recipientId: actor.characterId,
            skillId: cmd.skillId,
            seqHitIndex: 0,
            rawAmount: Math.round(ultCost * 1e6) / 1e6,
            decayAmount: 0,
            multiplier: 1,
            appliedAmount: -Math.round((before - after) * 1e6) / 1e6,
            overflowAmount: 0,
            balanceAfter: after,
          });
        }
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `PermanentLiquid: ${before.toFixed(4)} -> ${after.toFixed(4)} (cost=${ultCost} source=weapon_depot)`,
          });
        }
      }
    }

    // Deduct ChainSkill Reactor Energy on cast admission (waived ONLY by FreeChainSkill/FreeSupportSkill or free_sandbox)
    if (isChainAction && chainCost > 0) {
      const before = isSharedReactor ? sharedReactorEnergy : actor.energy;
      if (hadFreeChain) {
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `ReactorEnergy(${reactorMode}): ${before.toFixed(4)} -> ${before.toFixed(4)} (cost=${chainCost} source=${chainCostSource} exempt=coaxial_free_chain)`,
          });
        }
      } else if (resourcePolicy === RESOURCE_POLICY.FreeSandbox) {
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `ReactorEnergy(${reactorMode}): ${before.toFixed(4)} -> ${before.toFixed(4)} (cost=${chainCost} source=${chainCostSource} exempt=free_sandbox)`,
          });
        }
      } else {
        const beforeTier = getReactorTier(before);
        const after = Math.max(0, Math.round((before - chainCost) * 10_000) / 10_000);
        const afterTier = getReactorTier(after);
        if (isSharedReactor) {
          deductReactorElementsProportionally(sharedReactorElements, before, chainCost);
          sharedReactorEnergy = after;
        } else {
          actor.energy = after;
        }
        if (collectTrace) {
          resourceLedger.push({
            frame,
            worldMs: roundMs(worldSec),
            eventSeq: seq + 1,
            commandId: cmd.id,
            castId: nextCastId,
            sequenceKey: `deduct:${cmd.id}`,
            source: 'cast_deduct',
            pool: isSharedReactor ? 'reactor_shared' : 'reactor_personal',
            actorId: actor.characterId,
            recipientId: isSharedReactor ? 'team:shared_reactor' : actor.characterId,
            skillId: cmd.skillId,
            seqHitIndex: 0,
            rawAmount: Math.round(chainCost * 1e6) / 1e6,
            decayAmount: 0,
            multiplier: 1,
            appliedAmount: -Math.round((before - after) * 1e6) / 1e6,
            overflowAmount: 0,
            balanceAfter: after,
          });
        }
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `ReactorEnergy(${reactorMode}): ${before.toFixed(4)} -> ${after.toFixed(4)} (cost=${chainCost} source=${chainCostSource} tier=${beforeTier}->${afterTier})`,
          });
        }
      }
    }

    // B02: Fixed skill energy recovery node (DT_SkillData_Hero.SkillRecoverEnergyID -> skillrecoverenergy)
    if (cmdDef.recoverEnergy) {
      const rec = cmdDef.recoverEnergy;
      const elemKey = resolveActorElemName(actor.shard.elementId);
      const recoverTraceAttr: TraceResourceAttribution | undefined = collectTrace
        ? { eventSeq: seq, commandId: cmd.id, castId: nextCastId }
        : undefined;
      const reactorGain =
        (rec.reactorFlat ?? 0) + ((rec.reactorRateBp ?? 0) / 10_000) * REACTOR_MAX_ENERGY;
      if (reactorGain > 0) {
        creditReactorEnergy(
          actor,
          reactorGain,
          elemKey,
          frame,
          worldSec,
          collectTrace ? `recover:${cmd.id}:${rec.id}` : '',
          'skill_recover_node',
          undefined,
          cmd.skillId,
          undefined,
          0,
          0,
          1,
          recoverTraceAttr,
        );
      }
      const liqGain =
        (rec.permanentLiquidFlat ?? 0) +
        ((rec.permanentLiquidRateBp ?? 0) / 10_000) * actor.shard.permanentLiquidMax;
      if (liqGain > 0) {
        creditPermanentLiquid(
          actor,
          liqGain,
          1.0,
          frame,
          worldSec,
          collectTrace ? `recover:${cmd.id}:${rec.id}:liq` : '',
          'skill_recover_node',
          actor.characterId,
          undefined,
          cmd.skillId,
          undefined,
          0,
          0,
          recoverTraceAttr,
        );
      }
    } else if (cmdDef.recoverEnergyMissingId) {
      pushDiagnosticWarning(
        `rec_missing:${actor.characterId}:${cmd.skillId}:${cmdDef.recoverEnergyMissingId}`,
        'SKILL_RECOVER_ENERGY_MISSING',
        `Character ${actor.characterId} skill ${cmd.skillId} references SkillRecoverEnergyID=${cmdDef.recoverEnergyMissingId} which has no definition in skillrecoverenergy`,
        `chars.${actor.characterId}.commands.${cmd.skillId}.recoverEnergyMissingId`,
      );
    }

    // B01: Start cooldown (Depot 99 / dedicated skill CD depot / generic / Opcode 30018 modifiers, skipping start frame per sub_9BC0D68)
    const baseCdSec = cmdDef.cooldownSec ?? 0;
    if (baseCdSec > 0 || actor.cooldowns.hasCooldownModifier(cmd.skillId, action.primarySkillType)) {
      const effCdSec = actor.cooldowns.resolveEffectiveCooldown(
        cmd.skillId,
        action.primarySkillType,
        baseCdSec,
      );
      if (effCdSec > 1e-6) {
        actor.cooldowns.start(cmd.skillId, effCdSec, frame);
        if (
          cmdDef.cdDepotId !== undefined &&
          (cmdDef.cdSource === 'depot_ultimate_99' || cmdDef.cdSource === 'depot_skill_cd')
        ) {
          const sibs = shardIdx.siblingSkillIdsByCdDepot.get(cmdDef.cdDepotId);
          if (sibs) {
            for (let si = 0; si < sibs.length; si++) {
              const sibId = sibs[si]!;
              if (sibId !== cmd.skillId) actor.cooldowns.start(sibId, effCdSec, frame);
            }
          }
        }
        if (recordEvent()) {
          pushEvent(frame, subStep, worldSec, 0, SIM_EVENT_KIND.CooldownStart, actor.characterId, {
            commandId: cmd.id,
            skillId: cmd.skillId,
            detail: `cd=${effCdSec}s source=${cmdDef.cdSource ?? 'generic'} depot=${cmdDef.cdDepotId ?? 'none'} startFrame=${frame}`,
          });
        }
      }
    }

    // Record ProtectDuration (sub_9AC6C44)
    recordCastProtectWindow(actor.protect, cmd.skillId, cmdDef.protectDurationSec ?? 0);

    const castId = nextCastId++;
    castIdByCommandId.set(cmd.id, castId);

    // Verified sub_8BDAC70 rule: on state transition/entry, localTime resets then immediately adds substep_dt
    actor.castTimeF64[0] = subStepDt;
    actor.castTimeF64[1] = -1;
    actor.castTimeF64[2] = 0;
    actor.castTimeF64[3] = 0;
    const entryMeta =
      shardIdx.stateMeta.get(entryState) ?? buildStateFastMeta(entryState, actor.shard.fps);
    const entryTemplates = entryMeta.taskTemplates;
    resetActorTaskBuffers(actor, entryTemplates.length);
    let newCast = actor.reusableCast;
    if (newCast === null) {
      newCast = {
        command: cmd,
        castId,
        commandId: cmd.id,
        skillId: cmd.skillId,
        trigger: cmd.trigger ?? cmdDef.trigger,
        action,
        contactPolicy: cmd.contactPolicy,
        contactFrame: cmd.contactFrame,
        released: false,
        logicKey: cmdDef.key,
        releaseSec: cmd.trigger === 'Released' ? 0 : (cmd.holdDurationMs ?? Infinity) / 1000,
        targetId: cmd.targetId ?? enemyActorId,
        targetPolicy: cmd.targetPolicy,
        cleaveCount: cmd.cleaveCount,
        epoch: 1,
        stateDef: entryState,
        stateMeta: entryMeta,
        timeF64: actor.castTimeF64,
        justEnteredThisSubStep: true,
        taskTemplates: entryTemplates,
        taskStates: actor.castTaskStates,
        taskHitFired: actor.castTaskHitFired,
        pendingTasks: entryTemplates.length,
        hitLedger: null,
        primaryAttackedCount: 0,
        attackedCountByTarget: null,
        skillAttackCount: 0,
        tier2FiredMask: 0,
        tier2Fired: null,
        tier2PerFrameAcc: null,
        activeUltHandles: null,
      };
      actor.reusableCast = newCast;
    } else {
      newCast.command = cmd;
      newCast.incomingHitEpoch = undefined;
      newCast.outgoingFieldHitEpoch = undefined;
      if (newCast.outgoingFieldHitNames) newCast.outgoingFieldHitNames.clear();
      newCast.pendingInput = undefined;
      newCast.released = false;
      newCast.releaseSec = cmd.trigger === 'Released' ? 0 : (cmd.holdDurationMs ?? Infinity) / 1000;
      newCast.logicKey = cmdDef.key;
      newCast.castId = castId;
      newCast.commandId = cmd.id;
      newCast.skillId = cmd.skillId;
      newCast.trigger = cmd.trigger ?? cmdDef.trigger;
      newCast.action = action;
      newCast.contactPolicy = cmd.contactPolicy;
      newCast.contactFrame = cmd.contactFrame;
      newCast.targetId = cmd.targetId ?? enemyActorId;
      newCast.targetPolicy = cmd.targetPolicy;
      newCast.cleaveCount = cmd.cleaveCount;
      newCast.epoch = 1;
      newCast.stateDef = entryState;
      newCast.stateMeta = entryMeta;
      newCast.justEnteredThisSubStep = true;
      newCast.taskTemplates = entryTemplates;
      newCast.taskStates = actor.castTaskStates;
      newCast.taskHitFired = actor.castTaskHitFired;
      newCast.pendingTasks = entryTemplates.length;
      if (newCast.hitLedger) newCast.hitLedger.clear();
      newCast.primaryAttackedCount = 0;
      if (newCast.attackedCountByTarget) newCast.attackedCountByTarget.clear();
      newCast.skillAttackCount = 0;
      newCast.tier2FiredMask = 0;
      if (newCast.tier2Fired) newCast.tier2Fired.clear();
      if (newCast.tier2PerFrameAcc) newCast.tier2PerFrameAcc.clear();
      if (newCast.activeUltHandles) newCast.activeUltHandles.clear();
      if (newCast.ultHandleCache) newCast.ultHandleCache.length = 0;
    }
    actor.activeCast = newCast;

    if (!skipOutcomeRecords) {
      setCmdOutcome(cmd.id, 'accepted', frame, roundMs(worldSec), active?.localFrame ?? 0, castId, null, gate.detail);
    }

    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, active?.localFrame ?? 0, SIM_EVENT_KIND.CommandAccepted, actor.characterId, {
        castId,
        epoch: newCast.epoch,
        commandId: cmd.id,
        skillId: cmd.skillId,
        state: entryState.state,
        detail: gate.detail,
      });

    }
    if (recordEvent()) {
      pushEvent(frame, subStep, worldSec, localTimeToFrame(newCast.timeF64[0]!, actor.shard.fps), SIM_EVENT_KIND.CastStart, actor.characterId, {
        castId,
        epoch: newCast.epoch,
        commandId: cmd.id,
        skillId: cmd.skillId,
        state: entryState.state,
      });
    }

    curFrame = frame;
    curSubStep = subStep;
    simClockF64[1] = worldSec;
    if (affixVm.hasListeners('ActiveSkill')) {
      dispatchSimpleAffixEv('ActiveSkill', actor.characterId, undefined, cmd.skillId, action.primarySkillType);
    }

    const customizer = customizers.get(actor.characterId);
    if (customizer) {
      const startCtx = buildActorCustomizerContext(actor, frame, subStep, worldSec, subStepDt, newCast);
      customizer.onSkillCastStart?.(startCtx, cmd.skillId);
      customizer.onSkillStateEnter?.(startCtx, entryState.state);
    }

    // Notify off-field/ally customizers (e.g. Grimm Backstage Assist on teammate Chain Skill)
    for (let oi = 0; oi < actorList.length; oi++) {
      const other = actorList[oi]!;
      if (other.characterId === actor.characterId) continue;
      if (other.customizer?.onAllySkillCastStart && allowsContact(newCast, actor.shard.fps)) {
        const otherCtx = buildActorCustomizerContext(
          other,
          frame,
          subStep,
          worldSec,
          subStepDt,
          other.activeCast,
        );
        other.customizer.onAllySkillCastStart(
          otherCtx,
          actor.characterId,
          cmd.skillId,
          action.primarySkillType,
        );
      }
    }
  };

  const resolveEnemyHitOnFrontActor = (
    enemyMoveTagId: number,
    hit: {
      readonly damageId: number | null;
      readonly scale: number;
      readonly flatAdd: number;
      readonly route: string;
      readonly sourceAttr?: string;
      readonly breakForce: number;
      readonly parryStunAdd?: number;
      readonly parryBleedAdd?: number;
    },
    frame: number,
    worldSec: number,
  ): void => {
    const front = actors.get(frontActorId);
    if (!front) return;
    const cast = front.activeCast;
    // SPSTask_AttackEventCheck(bCheckFieldAttack=true) subscribes to SPSDefenseComponent + 256
    // on incoming attack contact (fires even during Invincible/PerfectDodge/Block windows,
    // e.g. Gratia 15022021 State4 Invincible counter & Tinsley 15091012 State1 PerfectDodge counter).
    if (cast !== null) {
      cast.incomingHitEpoch = cast.epoch;
      cast.timeF64[1] = -1;
    }
    const localFrame = cast ? localTimeToFrame(cast.timeF64[0]!, front.shard.fps) : -1;
    const poise = cast?.stateDef.poise;
    const horizon = cast?.stateDef.horizon ?? 0;
    const tier2 = cast?.stateDef.tier2Tasks;

    // 1. Invincible frame
    if (cast && isFrameInPoiseWindows(localFrame, poise?.invincible, horizon)) {
      if (front.characterId === '1006' && (cast.skillId === '10066003' || cast.skillId === '10066004')) {
        front.customizer?.onIncomingEnemyHit?.(
          buildActorCustomizerContext(front, frame, 0, worldSec, 0, cast),
          {
            warningType: lastEnemyWarningType,
            incomingDamage: 0,
            activeSkillId: cast.skillId,
          },
        );
      }
      if (recordEvent()) {
        pushEvent(frame, 0, worldSec, localFrame, SIM_EVENT_KIND.PlayerDefenseReaction, front.characterId, {
          attackId: hit.damageId ?? undefined,
          reasonCode: 'INVINCIBLE',
          detail: `enemyMove=${enemyMoveTagId} evaded via invincible`,
        });
      }
      return;
    }

    // 2. Defuse / Parry window (preDefuse / defuse -> triggers 10007 Parry & 10055 ClashWindowTriggered!)
    if (
      cast &&
      (isFrameInPoiseWindows(localFrame, poise?.preDefuse, horizon) ||
        isFrameInPoiseWindows(localFrame, poise?.defuse, horizon))
    ) {
      front.defuses += 1;
      const enemyPoiseState = enemyRunner?.getActivePoiseState();
      const canClash = Boolean(enemyPoiseState?.canClash);
      // B08: Per-hit Stun_Add_Value_Parry & Bleed_Add_Value_Parry (fallback to move summary only on synthetic damageId=null hits)
      const parryStunAdd =
        hit.parryStunAdd !== undefined
          ? hit.parryStunAdd
          : (hit.damageId === null ? (enemyPoiseState?.parryStunAdd ?? 0) : 0);
      const parryBleedAdd =
        hit.parryBleedAdd !== undefined
          ? hit.parryBleedAdd
          : (hit.damageId === null ? (enemyPoiseState?.parryBleedAdd ?? 0) : 0);
      if (canClash) {
        enemyClashParryCount += 1;
        if (parryStunAdd > 0 && isTargetAlive(primaryTarget)) {
          commitEnemyPoiseHit(
            front,
            primaryTarget,
            0,
            0,
            parryStunAdd,
            0,
            0,
            frame,
            0,
            worldSec,
            localFrame,
            hit.damageId ?? undefined,
            undefined,
            'parry_clash_break',
          );
        }
      }
      if (parryBleedAdd > 0) {
        creditReactorEnergy(
          front,
          parryBleedAdd,
          resolveActorElemName(front.shard.elementId),
          frame,
          worldSec,
          collectTrace ? `parry:${enemyMoveTagId}:${hit.damageId ?? 0}:${frame}` : '',
          'parry_bleed',
          enemyActorId,
          undefined,
          hit.damageId ?? undefined,
          0,
        );
      }
      const clashCurve = pack.core.timeDilationCurves['TimeDilation_BaseClash'];
      bus.applyActorDilation(
        enemyActorId,
        TIME_DILATION_TYPE.SpecifiedTargets,
        0.15,
        clashCurve ?? 0.05,
      );
      if (recordEvent()) {
        pushEvent(frame, 0, worldSec, localFrame, SIM_EVENT_KIND.PlayerDefenseReaction, front.characterId, {
          attackId: hit.damageId ?? undefined,
          reasonCode: 'DEFUSE_PARRY',
          detail: `enemyMove=${enemyMoveTagId} parried/defused clash=${canClash} parryStunAdd=${parryStunAdd} parryBleedAdd=${parryBleedAdd}`,
        });
      }
      affixVm.dispatchEvent(
        {
          kind: 'Parry',
          sourceId: enemyActorId,
          targetId: front.characterId,
          damageId: hit.damageId ?? undefined,
        },
        makeAffixHost(),
      );
      affixVm.dispatchEvent(
        {
          kind: 'ClashWindowTriggered',
          sourceId: front.characterId,
          targetId: enemyActorId,
          damageId: hit.damageId ?? undefined,
        },
        makeAffixHost(),
      );
      front.customizer?.onClashParry?.(
        buildActorCustomizerContext(front, frame, 0, worldSec, 0, cast),
      );
      return;
    }

    // 3. Perfect Dodge window (triggers 10031 OnPerfectDodge & PerfectDodgeEnemy slow-mo!)
    if (cast && isFrameInPoiseWindows(localFrame, poise?.perfectDodge, horizon)) {
      front.perfectDodges += 1;
      const pdEnemyCurve = pack.core.timeDilationCurves['PerfectDodgeEnemy'];
      bus.applyActorDilation(
        enemyActorId,
        TIME_DILATION_TYPE.SpecifiedTargets,
        0.6,
        pdEnemyCurve ?? 0.1,
      );
      if (recordEvent()) {
        pushEvent(frame, 0, worldSec, localFrame, SIM_EVENT_KIND.PlayerDefenseReaction, front.characterId, {
          attackId: hit.damageId ?? undefined,
          reasonCode: 'PERFECT_DODGE',
          detail: `enemyMove=${enemyMoveTagId} perfect dodged`,
        });
      }
      affixVm.dispatchEvent(
        {
          kind: 'OnPerfectDodge',
          sourceId: front.characterId,
          targetId: enemyActorId,
          damageId: hit.damageId ?? undefined,
        },
        makeAffixHost(),
      );
      front.customizer?.onIncomingEnemyHit?.(
        buildActorCustomizerContext(front, frame, 0, worldSec, 0, cast),
        {
          warningType: lastEnemyWarningType,
          incomingDamage: 0,
          activeSkillId: cast.skillId,
        },
      );
      return;
    }

    // 4. Regular Dodge window
    if (cast && isFrameInPoiseWindows(localFrame, poise?.dodge, horizon)) {
      front.dodges += 1;
      if (recordEvent()) {
        pushEvent(frame, 0, worldSec, localFrame, SIM_EVENT_KIND.PlayerDefenseReaction, front.characterId, {
          attackId: hit.damageId ?? undefined,
          reasonCode: 'DODGE',
          detail: `enemyMove=${enemyMoveTagId} dodged`,
        });
      }
      front.customizer?.onIncomingEnemyHit?.(
        buildActorCustomizerContext(front, frame, 0, worldSec, 0, cast),
        {
          warningType: lastEnemyWarningType,
          incomingDamage: 0,
          activeSkillId: cast.skillId,
        },
      );
      return;
    }

    // A03: Compute raw incoming damage dispatching sourceValue by (attacker, target, hit.sourceAttr)
    const playerDef = front.attrs.getCombatFloat('DEF');
    const incomingSourceAttr = hit.sourceAttr ?? 'Causer_ATK';
    const incomingSourceVal = resolveEnemyIncomingSourceValue(
      incomingSourceAttr,
      enemyAtk,
      enemyMaxHp,
      enemyDef,
      front,
    );
    const preDmg = settleDamage({
      route: normalizeDamageRoute(hit.route),
      attackerLevel: scenario.enemy.level,
      sourceValue: incomingSourceVal,
      baseScale: hit.scale,
      baseFlat: hit.flatAdd,
      targetDef: playerDef,
      critPolicy: CRIT_POLICY.ForcedNonCrit,
    });
    let incomingDamage = preDmg.finalDamageRaw;

    // 5. Block Defense / Gratia Shield Depot (sub_9C6E744)
    const inBlock =
      cast !== null &&
      (isFrameInRanges(localFrame, tier2?.preBlockDefense) ||
        cast.skillId === '15024001' ||
        cast.skillId === '15024203');
    if (inBlock) {
      front.blocks += 1;
      const customizer = customizers.get(front.characterId);
      if (customizer?.onBlockedIncomingDamage) {
        const blk = customizer.onBlockedIncomingDamage(incomingDamage);
        incomingDamage = blk.mitigatedDamage;
        if (recordEvent()) {
          pushEvent(frame, 0, worldSec, localFrame, SIM_EVENT_KIND.PlayerDefenseReaction, front.characterId, {
            attackId: hit.damageId ?? undefined,
            reasonCode: blk.shieldBroken ? 'BLOCK_SHIELD_BROKEN' : 'BLOCK_SUCCESS',
            detail: `enemyMove=${enemyMoveTagId} depotCost=${blk.depotCost} rem=${blk.remainingDepot} mitigatedDmg=${incomingDamage.toFixed(2)}`,
          });
        }
      } else {
        incomingDamage *= 0.5;
      }
    }

    // 6. Absorb through Team Shields (FIFO) -> Personal Shields (FIFO) -> Front Character HP
    const shieldRes = absorbWithShields(incomingDamage, front.survival);
    const hpLoss = Math.min(front.survival.currentHp, shieldRes.remainder);
    front.survival.currentHp = Math.max(0, front.survival.currentHp - hpLoss);
    front.damageTakenRaw += incomingDamage;
    front.damageAbsorbedByShield += shieldRes.absorbed;
    front.actualHpLoss += hpLoss;

    if (recordEvent()) {
      pushEvent(frame, 0, worldSec, cast ? localFrame : null, SIM_EVENT_KIND.PlayerDamageTaken, front.characterId, {
        attackId: hit.damageId ?? undefined,
        detail: `enemyMove=${enemyMoveTagId} incoming=${incomingDamage.toFixed(2)} shieldAbs=${shieldRes.absorbed.toFixed(2)} hpLoss=${hpLoss.toFixed(2)} src=${incomingSourceAttr}`,
      });
    }

    affixVm.dispatchEvent(
      {
        kind: 'ReceiveDamage',
        sourceId: enemyActorId,
        targetId: front.characterId,
        damageId: hit.damageId ?? undefined,
        damageValue: incomingDamage,
      },
      makeAffixHost(),
    );
    affixVm.dispatchEvent(
      {
        kind: 'WasHit',
        sourceId: enemyActorId,
        targetId: front.characterId,
        damageId: hit.damageId ?? undefined,
        damageValue: incomingDamage,
      },
      makeAffixHost(),
    );
    front.customizer?.onIncomingEnemyHit?.(
      buildActorCustomizerContext(front, frame, 0, worldSec, 0, cast),
      {
        warningType: lastEnemyWarningType,
        incomingDamage,
        activeSkillId: cast?.skillId ?? null,
      },
    );
  };

  const enemyRunnerCallbacks: EnemyRunnerCallbacks = {
    onCastStart(castId, move, st) {
      enemyCastCount += 1;
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, 0, SIM_EVENT_KIND.EnemyCastStart, enemyActorId, {
          castId,
          skillId: String(move.skillTagId),
          state: st.state,
        });
      }
    },
    onWarningStart(ev) {
      enemyWarningCount += 1;
      lastEnemyWarningType = ev.warningType;
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, ev.localFrame, SIM_EVENT_KIND.EnemyWarningStart, enemyActorId, {
          castId: ev.castId,
          skillId: String(ev.skillTagId),
          detail: `${ev.warningType} F${ev.localFrame}..F${ev.endFrame ?? '?'}`,
        });
      }
    },
    onWarningEnd(ev) {
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, ev.localFrame, SIM_EVENT_KIND.EnemyWarningEnd, enemyActorId, {
          castId: ev.castId,
          skillId: String(ev.skillTagId),
          detail: ev.warningType,
        });
      }
    },
    onHitContact(ev) {
      enemyHitCount += 1;
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, ev.localFrame, SIM_EVENT_KIND.EnemyHitContact, enemyActorId, {
          castId: ev.castId,
          skillId: String(ev.skillTagId),
          attackId: ev.hit.damageId ?? undefined,
          detail: `hit[${ev.hitIndex}] F${ev.localFrame} scale=${ev.hit.scale}`,
        });
      }
      resolveEnemyHitOnFrontActor(ev.skillTagId, ev.hit, curFrame, simClock.worldSec);
    },
    onPoiseWindowStart(ev) {
      enemyVulnerableWindowCount += 1;
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, ev.localFrame, SIM_EVENT_KIND.EnemyPoiseWindow, enemyActorId, {
          castId: ev.castId,
          skillId: String(ev.skillTagId),
          state: ev.stateName,
          reasonCode: 'VULNERABLE_TENACITY',
          detail: `F${ev.localFrame}..F${ev.endFrame} effTenacity=${ev.effectiveTenacity} delta=${ev.delta}`,
        });
      }
    },
    onCastEnd(castId, move, reason) {
      lastEnemyWarningType = null;
      if (recordEvent()) {
        pushEvent(curFrame, 0, simClock.worldSec, null, SIM_EVENT_KIND.EnemyCastEnd, enemyActorId, {
          castId,
          skillId: String(move.skillTagId),
          detail: reason,
        });
      }
    },
  };

  const pendingSwitches =
    options?.precomputedSwitches ??
    (scenario.switchCommands
      ? [...scenario.switchCommands].sort((a, b) => a.timeMs - b.timeMs)
      : []);
  let switchCursor = 0;

  // Partition commands per actor directly onto ActorRuntime for zero-Map-lookup hot-loop checks
  const cmdsByActor = options?.precomputedCmdsByActor ?? partitionScenarioCommandsByActor(scenario);
  for (let ai = 0; ai < actorList.length; ai++) {
    const a = actorList[ai]!;
    const pre = cmdsByActor.get(a.characterId);
    if (pre) {
      a.worldCmds = pre.worldCmds;
      a.relCmds = pre.relCmds;
    }
    a.worldCmdCursor = 0;
  }
  const enemyActorIdx = actorList.length;
  const isActorFront = (aid: string): boolean => aid === frontActorId || !actors.has(aid);

  // Hoist sub-step customizer emitAttack handler & summon tick callbacks outside the 3,600-frame loop!
  let subStepEmitActor: ActorRuntime | null = null;
  let subStepEmitCast: ActiveCast | null = null;
  let subStepEmitFrame = 0;
  let subStepEmitSubStep = 0;
  let subStepEmitCurFrame = 0;
  const hoistedSubStepEmitAttack = (attackId: number, label: string): void => {
    const actor = subStepEmitActor!;
    const cast = subStepEmitCast!;
    const subWorldSec = simClockF64[2]!;
    if (recordEvent()) {
      pushEvent(subStepEmitFrame, subStepEmitSubStep, subWorldSec, subStepEmitCurFrame, SIM_EVENT_KIND.CustomizerAttack, actor.characterId, {
        castId: cast.castId,
        epoch: cast.epoch,
        commandId: cast.commandId,
        skillId: cast.skillId,
        state: cast.stateDef.state,
        attackId,
        detail: label,
      });
    }
    if (allowsContact(cast, actor.shard.fps)) {
      applyHitContact(
        actor,
        cast,
        subStepEmitFrame,
        subStepEmitSubStep,
        subWorldSec,
        attackId,
        `customizer:${cast.castId}:${label}`,
        label,
        'customizer',
      );
    }
  };

  // Main frame loop (zero-HeapNumber Float64Array step buffer)
  const stepFast = createFastFrameStepBuffer(actorIds.length);
  const stepF64 = stepFast.f64;
  const actorIdxById = new Map<string, number>();
  for (let i = 0; i < actorIds.length; i++) {
    actorIdxById.set(actorIds[i]!, i);
  }

  const hoistedSummonTickCallbacks = {
    onSpawnBurst: (ent: ActiveSummonEntity): void => {
      const burstAtkId = ent.def.onSpawnDamageId;
      if (!burstAtkId || burstAtkId <= 0) return;
      const owner = actors.get(ent.ownerId);
      const atkDef = getAttackDef(burstAtkId);
      if (!owner || !atkDef) return;
      const hitTargets = resolveLivingHitTargets(
        ent.targetPolicyOverride ?? ent.def.targetPolicy,
        ent.primaryTargetId,
        ent.cleaveCountOverride ?? ent.def.cleaveCount,
      );
      if (hitTargets.length === 0) return;
      const wSecNow = stepF64[0]!;
      const spawnSeqKey =
        collectTrace || atkDef.energyReduce > 0
          ? `summon:${ent.instanceId}:spawn:${burstAtkId}`
          : '';
      if (recordEvent()) {
        pushEvent(stepFast.frameCounter, 0, wSecNow, null, SIM_EVENT_KIND.SummonTick, ent.ownerId, {
          castId: ent.castId,
          commandId: ent.commandId,
          skillId: ent.skillId,
          attackId: burstAtkId,
          detail: `inst=${ent.instanceId} summon=${ent.summonId} kind=${ent.def.kind} burst=spawn`,
        });
      }
      for (let ti = 0; ti < hitTargets.length; ti++) {
        const tid = hitTargets[ti]!;
        const sp = acquireSettleParams();
        sp.actor = owner;
        sp.targetId = tid;
        sp.attackId = burstAtkId;
        sp.skillId = ent.skillId;
        sp.commandId = ent.commandId;
        sp.castId = ent.castId;
        sp.localFrame = 0;
        sp.attrsOverride = ent.snapshotAttrs ?? undefined;
        sp.sourceKind = 'summon';
        sp.attackedCount = ti;
        sp.skillAttackCount = 0;
        if (collectTrace) {
          sp.parentCommandId = ent.commandId;
          sp.parentCastId = ent.castId;
          sp.parentSkillId = ent.skillId;
          sp.parentSource = `summon:${ent.summonId}`;
          sp.summonId = ent.summonId;
        }
        const settled = settleAttackEvent(sp);
        const settledOk = settled.settled;
        const settledSkillLv = settled.skillLv;
        const settledOverride = settled.lastHitOverride;
        const settledLedger = settled.ledgerEntry;
        const enemyTgt = targets.get(tid);
        if (settledOk && enemyTgt) {
          grantHitResources(
            owner,
            enemyTgt,
            atkDef,
            spawnSeqKey,
            'summon_hit',
            stepFast.frameCounter,
            wSecNow,
            ent.skillId,
            burstAtkId,
            settledLedger,
          );
          if (isTargetAlive(enemyTgt)) {
            applyTargetHitSideEffects(
              owner,
              enemyTgt,
              atkDef,
              settledSkillLv,
              burstAtkId,
              stepFast.frameCounter,
              0,
              wSecNow,
              null,
              settledOverride,
              ent.skillId,
              settledLedger,
            );
          }
        }
        if (ent.def.targetBuffId && ent.def.targetBuffId > 0 && enemyTgt && isTargetAlive(enemyTgt)) {
          applyExternalBuff(owner, tid, ent.def.targetBuffId, 1, settledSkillLv);
        }
      }
      if (hitTargets.length > 0 && anyHitListenerActors.length > 0) {
        const hitElem = atkDef.element ?? 'None';
        for (let oi = 0; oi < anyHitListenerActors.length; oi++) {
          const other = anyHitListenerActors[oi]!;
          other.customizer!.onAnyActorAttackHit!(
            buildActorCustomizerContext(other, stepFast.frameCounter, 0, wSecNow, 0, other.activeCast),
            owner.characterId,
            burstAtkId,
            hitElem,
          );
        }
      }
    },
    onTick: (ent: ActiveSummonEntity, tickIndex: number): void => {
      const owner = actors.get(ent.ownerId);
      if (!owner) return;
      const wSecNow = stepF64[0]!;
      const hitTargets = resolveLivingHitTargets(
        ent.targetPolicyOverride ?? ent.def.targetPolicy,
        ent.primaryTargetId,
        ent.cleaveCountOverride ?? ent.def.cleaveCount,
      );
      if (ent.def.auraBuffId) {
        buffs.applyBuff({
          targetId: ent.ownerId,
          sourceId: ent.ownerId,
          buffId: ent.def.auraBuffId,
          level: 1,
          count: 1,
          sourceAttrs: ent.snapshotAttrs ?? owner.attrs,
          targetAttrs: owner.attrs,
          combatSec: simClockF64[0]!,
          callbacks: buffCallbacks,
        });
      }
      if (hitTargets.length === 0) return;
      if (recordEvent()) {
        pushEvent(stepFast.frameCounter, 0, wSecNow, null, SIM_EVENT_KIND.SummonTick, ent.ownerId, {
          castId: ent.castId,
          commandId: ent.commandId,
          skillId: ent.skillId,
          attackId: ent.damageId ?? undefined,
          detail: `inst=${ent.instanceId} summon=${ent.summonId} kind=${ent.def.kind} tick=${tickIndex}`,
        });
      }
      if (ent.damageId !== null) {
        const atkDef = getAttackDef(ent.damageId);
        const tickSeqKey =
          collectTrace || (atkDef !== undefined && atkDef.energyReduce > 0)
            ? `summon:${ent.instanceId}:tick:${ent.damageId}`
            : '';
        for (let ti = 0; ti < hitTargets.length; ti++) {
          const tid = hitTargets[ti]!;
          const sp = acquireSettleParams();
          sp.actor = owner;
          sp.targetId = tid;
          sp.attackId = ent.damageId;
          sp.skillId = ent.skillId;
          sp.commandId = ent.commandId;
          sp.castId = ent.castId;
          sp.localFrame = 0;
          sp.attrsOverride = ent.snapshotAttrs ?? undefined;
          sp.sourceKind = 'summon';
          sp.attackedCount = ti;
          sp.skillAttackCount = tickIndex - 1;
          if (collectTrace) {
            sp.parentCommandId = ent.commandId;
            sp.parentCastId = ent.castId;
            sp.parentSkillId = ent.skillId;
            sp.parentSource = `summon:${ent.summonId}`;
            sp.summonId = ent.summonId;
          }
          const settled = settleAttackEvent(sp);
          const settledOk = settled.settled;
          const settledSkillLv = settled.skillLv;
          const settledOverride = settled.lastHitOverride;
          const settledLedger = settled.ledgerEntry;
          const enemyTgt = targets.get(tid);
          if (atkDef && settledOk && enemyTgt) {
            grantHitResources(
              owner,
              enemyTgt,
              atkDef,
              tickSeqKey,
              'summon_hit',
              stepFast.frameCounter,
              wSecNow,
              ent.skillId,
              ent.damageId,
              settledLedger,
            );
            if (isTargetAlive(enemyTgt)) {
              applyTargetHitSideEffects(
                owner,
                enemyTgt,
                atkDef,
                settledSkillLv,
                ent.damageId,
                stepFast.frameCounter,
                0,
                wSecNow,
                null,
                settledOverride,
                ent.skillId,
                settledLedger,
              );
            }
          }
          if (ent.def.targetBuffId && ent.def.targetBuffId > 0 && enemyTgt && isTargetAlive(enemyTgt)) {
            applyExternalBuff(owner, tid, ent.def.targetBuffId, 1, settledSkillLv);
          }
        }
        if (atkDef && hitTargets.length > 0 && anyHitListenerActors.length > 0) {
          const hitElem = atkDef.element ?? 'None';
          for (let oi = 0; oi < anyHitListenerActors.length; oi++) {
            const other = anyHitListenerActors[oi]!;
            other.customizer!.onAnyActorAttackHit!(
              buildActorCustomizerContext(other, stepFast.frameCounter, 0, wSecNow, 0, other.activeCast),
              owner.characterId,
              ent.damageId,
              hitElem,
            );
          }
        }
      }
      if (ent.def.isTraction && hitTargets.length > 0) {
        affixVm.dispatchEvent(
          {
            kind: 'TractionApplied',
            sourceId: ent.ownerId,
            targetId: hitTargets[0],
            skillId: ent.skillId,
            damageId: ent.damageId ?? undefined,
          },
          makeAffixHost(),
        );
      }
    },
    onDespawn: (ent: ActiveSummonEntity, reason: 'expired' | 'max_hits' | 'replaced' | 'detonated'): void => {
      handleSummonDespawnFn(ent, reason, stepFast.frameCounter, 0, stepF64[0]!);
    },
  };
  const stepSwitches = (): void => {
    const wSecNow = stepF64[0]!;
    while (
      switchCursor < pendingSwitches.length &&
      pendingSwitches[switchCursor]!.timeMs / 1000 <= wSecNow + 1e-7
    ) {
      const sw = pendingSwitches[switchCursor]!;
      switchCursor += 1;
      if (sw.toCharacterId !== frontActorId && actors.has(sw.toCharacterId)) {
        const prevActor = actors.get(frontActorId)!;
        const nextActor = actors.get(sw.toCharacterId)!;
        const prevCast = prevActor.activeCast;
        const prevFrame = prevCast
          ? localTimeToFrame(prevCast.timeF64[0]!, prevActor.shard.fps)
          : -1;

        // A01: Team 400ms switch cooldown gate (s_CSM_RoleManager_CharacterOperator L698/741).
        // Checked strictly BEFORE unSwitchable, coaxial, cast exit, buff/resource/affix events;
        // rejection NEVER refreshes the cooldown timer.
        if (!sw.force && switchCdActive) {
          rejectedSwitches += 1;
          const remMs = Math.max(
            0,
            Math.round((switchCdTotalSec - simClockF64[4]!) * 1_000_000) / 1000,
          );
          if (recordEvent()) {
            pushEvent(stepFast.frameCounter, 0, wSecNow, prevCast ? prevFrame : null, SIM_EVENT_KIND.SwitchRejected, prevActor.characterId, {
              reasonCode: GATE_REJECTION.SwitchCooldownActive,
              detail: `blocked ${prevActor.characterId} -> ${nextActor.characterId} cooldown remainingMs=${remMs} clock=raw_world_dt`,
            });
          }
          continue;
        }

        if (!sw.force && prevCast && isFrameInRanges(prevFrame, prevCast.stateDef.cancelGates?.unSwitchable)) {
          rejectedSwitches += 1;
          if (recordEvent()) {
            pushEvent(stepFast.frameCounter, 0, wSecNow, prevFrame, SIM_EVENT_KIND.SwitchRejected, prevActor.characterId, {
              reasonCode: 'SWITCH_BLOCKED_UNSWITCHABLE',
              detail: `blocked ${prevActor.characterId} -> ${nextActor.characterId} at F${prevFrame}`,
            });
          }
          continue;
        }

        // Check coaxial window on outgoing actor (ANConfigSetCoaxialWindow) — scoped by resource type (A02)
        let coaxialTriggered = false;
        let hasFreeStaminaWindow = false;
        let hasFreeChainWindow = false;
        if (prevCast) {
          const cws = prevCast.stateDef.cancelGates?.coaxialWindows;
          if (cws) {
            for (let ci = 0; ci < cws.length; ci++) {
              const cw = cws[ci]!;
              const sf = cw.startFrame ?? 0;
              const ef = cw.endFrame ?? prevCast.stateDef.horizon;
              if (prevFrame >= sf && prevFrame < ef) {
                coaxialTriggered = true;
                if (cw.continueEnable) {
                  hasFreeStaminaWindow = true;
                }
                if (cw.type === 'FreeChainSkill' || cw.type === 'FreeSupportSkill') {
                  hasFreeChainWindow = true;
                }
              }
            }
          }
          if (coaxialTriggered) {
            coaxialSwitchCount++;
            prevActor.inCoaxialOffField = true;
            nextActor.coaxialFreeStamina = hasFreeStaminaWindow;
            nextActor.coaxialFreeChain = hasFreeChainWindow;
            if (recordEvent()) {
              pushEvent(stepFast.frameCounter, 0, wSecNow, prevFrame, SIM_EVENT_KIND.CoaxialTriggered, prevActor.characterId, {
                castId: prevCast.castId,
                skillId: prevCast.skillId,
                detail: `${prevActor.characterId} -> ${nextActor.characterId} at F${prevFrame} freeStamina=${hasFreeStaminaWindow} freeChain=${hasFreeChainWindow}`,
              });
            }
          } else {
            nextActor.coaxialFreeStamina = false;
            nextActor.coaxialFreeChain = false;
            exitActiveCast(
              prevActor,
              stepFast.frameCounter,
              0,
              wSecNow,
              `cancelled_by_switch:${nextActor.characterId}`,
            );
          }
        } else {
          nextActor.coaxialFreeStamina = false;
          nextActor.coaxialFreeChain = false;
        }

        const prevId = frontActorId;
        prevActor.coaxialFreeStamina = false;
        prevActor.coaxialFreeChain = false;
        nextActor.inCoaxialOffField = false;
        frontActorId = sw.toCharacterId;
        acceptedSwitches += 1;
        // A01: Shared switch CD starts ONLY after a successful normal (non-forced) switch.
        if (!sw.force && switchCdTotalSec > 0) {
          switchCdActive = true;
          simClockF64[4] = 0;
        }
        if (wSecNow > simClockF64[5]!) simClockF64[5] = wSecNow;
        buffs.onCharacterSwitch(prevId, simClockF64[0]!, buffCallbacks);
        if (recordEvent()) {
          pushEvent(stepFast.frameCounter, 0, wSecNow, null, SIM_EVENT_KIND.CharacterSwitch, frontActorId, {
            detail: sw.force
              ? `${prevId} -> ${frontActorId} coaxial=${coaxialTriggered} exemption=force_switch`
              : `${prevId} -> ${frontActorId} coaxial=${coaxialTriggered} cdStartMs=${Math.round(switchCdTotalSec * 1000)} clock=raw_world_dt`,
          });
        }
        affixVm.dispatchEvent(
          { kind: 'CharacterStageChanged', sourceId: prevId, targetId: frontActorId, stageValue: 0 },
          makeAffixHost(),
        );
        affixVm.dispatchEvent(
          { kind: 'CharacterStageChanged', sourceId: prevId, targetId: frontActorId, stageValue: 1 },
          makeAffixHost(),
        );
      }
    }
  };

  const computeNextCastWakeSec = (
    actor: ActorRuntime,
    cast: ActiveCast,
    meta: StateFastMeta,
    tF64: Float64Array,
  ): void => {
    const curTime = tF64[0]!;
    if (
      cast.skillId === '10092002' ||
      cast.contactPolicy === CONTACT_POLICY.ExplicitFrame
    ) {
      tF64[1] = -1;
      return;
    }
    let nextWake = Number.POSITIVE_INFINITY;
    if (meta.hasContinuousTier2) {
      const cStart = meta.continuousTier2MinStartSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
      const cEnd = meta.continuousTier2MaxEndSec + 1e-6;
      if (curTime >= cStart && curTime <= cEnd) {
        tF64[1] = -1;
        return;
      }
      if (curTime < cStart && cStart < nextWake) {
        nextWake = cStart;
      }
    }
    const onSubStep = actor.customizerOnSubStepTick;
    if (
      onSubStep !== null &&
      (actor.customizerNeedsSubStepTick === null ||
        actor.customizerNeedsSubStepTick(cast.skillId))
    ) {
      const getCustDelta = actor.customizerGetNextSubStepWakeDeltaSec;
      if (getCustDelta === null) {
        tF64[1] = -1;
        return;
      }
      const custDelta = getCustDelta(cast.skillId, cast.stateDef.state);
      if (custDelta === 0) {
        tF64[1] = -1;
        return;
      }
      if (custDelta > 0) {
        const custWake = curTime + custDelta - 1e-6;
        if (custWake < nextWake) nextWake = custWake;
      }
    }
    if (meta.hasExecutePreCheck) {
      const execTarget = targets.get(cast.targetId);
      if (execTarget?.stunned) {
        tF64[1] = -1;
        return;
      }
    }
    if (meta.hasNodesBranch && curTime >= meta.nodesMinStartSec - 1e-6 && curTime < meta.nodesMaxEndSec) {
      tF64[1] = -1;
      return;
    }
    if (meta.hasRangeBranch && curTime >= meta.rangeMinStartSec - 1e-6) {
      tF64[1] = -1;
      return;
    }
    if (meta.hasFieldBranch && cast.outgoingFieldHitEpoch === cast.epoch) {
      tF64[1] = -1;
      return;
    }
    if (cast.released && meta.hasReleaseBranch) {
      tF64[1] = -1;
      return;
    }
    const invStateFps = meta.invFps;
    if (meta.hasNodesBranch && curTime < meta.nodesMinStartSec - 1e-6 && meta.nodesMinStartSec < nextWake) {
      nextWake = meta.nodesMinStartSec;
    }
    if (meta.hasRangeBranch && meta.rangeMinStartSec < nextWake) {
      nextWake = meta.rangeMinStartSec;
    }
    if (!cast.released && cast.releaseSec < Infinity && meta.hasReleaseBranch) {
      const remHold = cast.releaseSec - tF64[2]!;
      const relWake = curTime + (remHold > 0 ? remHold : 0);
      if (relWake < nextWake) nextWake = relWake;
    }
    if (meta.timeoutTargetStateName !== null && meta.timeoutTransSec < nextWake) {
      nextWake = meta.timeoutTransSec;
    }
    if (meta.horizonSec >= 0 && meta.horizonSec < nextWake) {
      nextWake = meta.horizonSec;
    }
    if (cast.pendingTasks > 0) {
      const templates = cast.taskTemplates;
      const tStates = cast.taskStates;
      const tFired = cast.taskHitFired;
      for (let tki = 0; tki < templates.length; tki++) {
        const st = tStates[tki]!;
        if (st === 2) continue;
        const task = templates[tki]!;
        if (task.taskEnableId !== undefined && task.taskEnableId > 0) {
          if (!isActorTaskLayerEnabled(actor, task.taskEnableId)) {
            continue;
          }
          if (st === 0) {
            const w = task.startSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
            if (curTime < w) {
              if (w < nextWake) nextWake = w;
              continue;
            }
          } else if (tFired[tki] === 1 && task.endSec > SKILL_RUNTIME_DEFAULTS.endTimeEpsilonSec) {
            if (task.endSec < nextWake) nextWake = task.endSec;
            continue;
          }
          tF64[1] = -1;
          return;
        }
        if (st === 0) {
          const w = task.startSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          if (w < nextWake) nextWake = w;
        } else if (task.endSec > SKILL_RUNTIME_DEFAULTS.endTimeEpsilonSec) {
          if (task.endSec < nextWake) nextWake = task.endSec;
        }
      }
    }
    if (meta.hasAnyTier2StepWork) {
      const t2 = cast.stateDef.tier2Tasks!;
      if (t2.timeDilationSpecs) {
        for (let idx = 0; idx < t2.timeDilationSpecs.length; idx++) {
          const spec = t2.timeDilationSpecs[idx]!;
          if (spec.taskEnableId !== undefined && spec.taskEnableId > 0) {
            if (!isActorTaskLayerEnabled(actor, spec.taskEnableId)) continue;
          }
          const sSec = spec.startFrame * invStateFps - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          const eSec =
            (spec.endFrame ?? cast.stateDef.horizon) * invStateFps -
            SKILL_RUNTIME_DEFAULTS.endTimeEpsilonSec;
          if (curTime < sSec && sSec < nextWake) nextWake = sSec;
          else if (curTime < eSec && eSec < nextWake) nextWake = eSec;
        }
      }
      if (t2.teamResourceMods) {
        for (let idx = 0; idx < t2.teamResourceMods.length; idx++) {
          const bit = idx < 8 ? 1 << idx : 0;
          if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
          const mod = t2.teamResourceMods[idx]!;
          if (mod.taskEnableId !== undefined && mod.taskEnableId > 0) {
            if (!isActorTaskLayerEnabled(actor, mod.taskEnableId)) continue;
          }
          const w = mod.startFrame * invStateFps - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          if (bit === 0) {
            if (curTime < w) {
              if (w < nextWake) nextWake = w;
              continue;
            }
            tF64[1] = -1;
            return;
          }
          if (w > curTime && w < nextWake) nextWake = w;
        }
      }
      if (t2.modifyBuffs) {
        for (let idx = 0; idx < t2.modifyBuffs.length; idx++) {
          const bit = idx < 8 ? 1 << (8 + idx) : 0;
          if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
          const mb = t2.modifyBuffs[idx]!;
          if (mb.taskEnableId !== undefined && mb.taskEnableId > 0) {
            if (!isActorTaskLayerEnabled(actor, mb.taskEnableId)) continue;
          }
          const w = mb.startFrame * invStateFps - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          if (bit === 0) {
            if (curTime < w) {
              if (w < nextWake) nextWake = w;
              continue;
            }
            tF64[1] = -1;
            return;
          }
          if (w > curTime && w < nextWake) nextWake = w;
        }
      }
      if (meta.activeDepotOps !== null) {
        const activeDops = meta.activeDepotOps;
        for (let idx = 0; idx < activeDops.length; idx++) {
          const bit = idx < 8 ? 1 << (16 + idx) : 0;
          if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
          const dop = activeDops[idx]!;
          if (dop.op === 'RegainContinuous' || dop.op === 'ConsumeContinuous') continue;
          if (dop.taskEnableId !== undefined && dop.taskEnableId > 0) {
            if (!isActorTaskLayerEnabled(actor, dop.taskEnableId)) continue;
          }
          const w = dop.startFrame * invStateFps - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          if (bit === 0) {
            if (curTime < w) {
              if (w < nextWake) nextWake = w;
              continue;
            }
            tF64[1] = -1;
            return;
          }
          if (w > curTime && w < nextWake) nextWake = w;
        }
      }
      if (t2.triggerAffixes) {
        for (let idx = 0; idx < t2.triggerAffixes.length; idx++) {
          const bit = idx < 6 ? 1 << (24 + idx) : 0;
          if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
          const ta = t2.triggerAffixes[idx]!;
          if (ta.taskEnableId !== undefined && ta.taskEnableId > 0) {
            if (!isActorTaskLayerEnabled(actor, ta.taskEnableId)) continue;
          }
          const w = ta.startFrame * invStateFps - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec;
          if (bit === 0) {
            if (curTime < w) {
              if (w < nextWake) nextWake = w;
              continue;
            }
            tF64[1] = -1;
            return;
          }
          if (w > curTime && w < nextWake) nextWake = w;
        }
      }
    }
    tF64[1] = nextWake;
  };

  const stepActiveCastSubStep = (
    actor: ActorRuntime,
    s: number,
  ): void => {
    const subWorldSec = simClockF64[2]!;
    const subDt = simClockF64[3]!;
    const fc = stepFast.frameCounter;
    let chainCount = 0;
    while (actor.activeCast && !guardAborted) {
      const cast = actor.activeCast;
      const tF64 = cast.timeF64;
      let curTime = tF64[0]!;
      let skippedCustDt = 0;
      if (cast.justEnteredThisSubStep) {
        cast.justEnteredThisSubStep = false;
        tF64[3] = 0;
      } else {
        curTime += subDt;
        tF64[0] = curTime;
        skippedCustDt = tF64[3]!;
        tF64[3] = 0;
      }

      const meta = cast.stateMeta;
      const stateFps = meta.fps;
      const invStateFps = meta.invFps;
      const curFrame = Math.floor(curTime * stateFps + 1e-6);

      // 2a. Evaluate ordinary attack tasks (sub_8BE117C boundaries)
      if (cast.pendingTasks > 0) {
        const templates = cast.taskTemplates;
        const tStates = cast.taskStates;
        const tFired = cast.taskHitFired;
        for (let tki = 0; tki < templates.length; tki++) {
          let tState = tStates[tki]!;
          if (tState === 2) continue;
          const task = templates[tki]!;
          if (task.conditional && !task.taskEnableId) {
            // Lisa has paired collision tasks. Use the ordinary variant only when
            // the matching 510096 layer is disabled. Other predicates lack operands.
            const fallback = actor.characterId === '1009' && cast.stateDef.attacks?.some(
              t => t.taskEnableId === 510096 && t.damageId === task.damageId &&
                t.startFrame === cast.stateDef.attacks?.[task.index]?.startFrame);
            if (!fallback || isActorTaskLayerEnabled(actor, 510096)) continue;
          }
          if (
            task.taskEnableId !== undefined &&
            task.taskEnableId > 0 &&
            !isActorTaskLayerEnabled(actor, task.taskEnableId)
          ) {
            continue;
          }
          let startedThisTick = false;
          if (
            tState === 0 &&
            curTime >= task.startSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec
          ) {
            tState = 1;
            tStates[tki] = 1;
            startedThisTick = true;
            if (recordEvent()) {
              pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.TaskStart, actor.characterId, {
                castId: cast.castId,
                epoch: cast.epoch,
                commandId: cast.commandId,
                skillId: cast.skillId,
                state: cast.stateDef.state,
                attackId: task.damageId ?? undefined,
                detail: `${task.taskType}[${task.index}]`,
              });
            }
          }

          if (
            tState === 1 &&
            tFired[tki] === 0 &&
            task.damageId !== null &&
            task.kind === 'direct_hit'
          ) {
            if (cast.contactPolicy === CONTACT_POLICY.FirstValidFrame) {
              tFired[tki] = 1;
              applyHitContact(
                actor,
                cast,
                fc,
                s,
                subWorldSec,
                task.damageId,
                enemyTargetIds.length === 1 ? '' : `cast:${cast.castId}:ep:${cast.epoch}:task:${task.index}`,
                collectTrace ? `first_valid_frame F${curFrame}` : '',
                'direct',
                task.targetBuffId,
                task.causerBuffId,
                task.attackName,
              );
            } else if (
              cast.contactPolicy === CONTACT_POLICY.ExplicitFrame &&
              cast.contactFrame !== undefined &&
              cast.epoch === 1 && curFrame === cast.contactFrame
            ) {
              tFired[tki] = 1;
              applyHitContact(
                actor,
                cast,
                fc,
                s,
                subWorldSec,
                task.damageId,
                enemyTargetIds.length === 1 ? '' : `cast:${cast.castId}:ep:${cast.epoch}:task:${task.index}`,
                collectTrace ? `explicit_frame F${curFrame}` : '',
                'direct',
                task.targetBuffId,
                task.causerBuffId,
                task.attackName,
              );
            }
          } else if (
            tState === 1 &&
            tFired[tki] === 0 &&
            task.kind === 'summon_spawn' &&
            task.summonId !== null
          ) {
            if (cast.contactPolicy === CONTACT_POLICY.SummonOnly || allowsContact(cast, actor.shard.fps)) {
              tFired[tki] = 1;
              spawnSummonInstance({
                actor,
                summonId: task.summonId,
                commandId: cast.commandId,
                skillId: cast.skillId,
                castId: cast.castId,
                primaryTargetId: cast.targetId,
                frame: fc,
                subStep: s,
                worldSec: subWorldSec,
                localFrame: curFrame,
                damageIdOverride: task.damageId ?? undefined,
                targetPolicyOverride: cast.targetPolicy,
                cleaveCountOverride: cast.cleaveCount,
              });
            }
          }

          // Ordinary tasks do NOT end on the exact tick they start; when end reached, run final tick then end
          if (
            tState === 1 &&
            !startedThisTick &&
            task.endSec > SKILL_RUNTIME_DEFAULTS.endTimeEpsilonSec &&
            curTime >= task.endSec
          ) {
            tStates[tki] = 2;
            cast.pendingTasks -= 1;
            if (recordEvent()) {
              pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.TaskEnd, actor.characterId, {
                castId: cast.castId,
                epoch: cast.epoch,
                commandId: cast.commandId,
                skillId: cast.skillId,
                state: cast.stateDef.state,
                attackId: task.damageId ?? undefined,
                detail: `${task.taskType}[${task.index}]`,
              });
            }
          }
        }
      }

      // 2a-bis. Evaluate Tier 2 skill tasks (TimeDilation_UltimateSpec, TeamResourcesModify, ModifyBuff, ConsumeDepot)
      if (meta.hasAnyTier2StepWork) {
        const t2 = cast.stateDef.tier2Tasks!;
        if (t2.timeDilationSpecs) {
          if (!cast.activeUltHandles) cast.activeUltHandles = new Set();
          let handleCache = cast.ultHandleCache;
          if (!handleCache) {
            handleCache = [];
            cast.ultHandleCache = handleCache;
          }
          for (let idx = 0; idx < t2.timeDilationSpecs.length; idx++) {
            const spec = t2.timeDilationSpecs[idx]!;
            if (
              spec.taskEnableId !== undefined &&
              spec.taskEnableId > 0 &&
              !isActorTaskLayerEnabled(actor, spec.taskEnableId)
            ) {
              continue;
            }
            const cacheSlot = (cast.epoch << 4) | idx;
            let handleId = handleCache[cacheSlot];
            if (!handleId) {
              handleId = `ult:${cast.castId}:${cast.epoch}:${idx}`;
              handleCache[cacheSlot] = handleId;
            }
            const sSec = spec.startFrame * invStateFps;
            const eSec = (spec.endFrame ?? cast.stateDef.horizon) * invStateFps;
            if (
              curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec &&
              curTime < eSec - SKILL_RUNTIME_DEFAULTS.endTimeEpsilonSec
            ) {
              const wasActive = cast.activeUltHandles.has(handleId);
              if (!wasActive || Boolean(spec.curve)) {
                let factor = 0.0; // sub_A0E4B2C: null DilationCurve => 0.0 full time stop!
                if (spec.curve) {
                  const keys = timeDilationCurveMap.get(spec.curve);
                  if (keys && keys.length > 0) {
                    const span = eSec - sSec;
                    const u = span > 1e-9 ? Math.max(0, Math.min(1, (curTime - sSec) / span)) : 1.0;
                    factor = evalTimeDilationCurve(keys, u);
                  }
                }
                if (!wasActive) cast.activeUltHandles.add(handleId);
                bus.setUltimateSpec(handleId, actor.characterId, factor);
                if (!wasActive && recordEvent()) {
                  pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.UltimateTimeStopStart, actor.characterId, {
                    castId: cast.castId,
                    skillId: cast.skillId,
                    detail: `curve=${spec.curve ?? 'null(0.0)'} factor=${factor.toFixed(4)}`,
                  });
                }
              }
            } else if (cast.activeUltHandles.has(handleId)) {
              cast.activeUltHandles.delete(handleId);
              bus.clearUltimateSpec(handleId);
              if (recordEvent()) {
                pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.UltimateTimeStopEnd, actor.characterId, {
                  castId: cast.castId,
                  skillId: cast.skillId,
                  detail: `handle=${handleId}`,
                });
              }
            }
          }
        }

        if (t2.teamResourceMods) {
          for (let idx = 0; idx < t2.teamResourceMods.length; idx++) {
            const mod = t2.teamResourceMods[idx]!;
            if (mod.mode === 'instant') {
              const bit = idx < 8 ? 1 << idx : 0;
              if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
              const key = (1 << 20) | (cast.epoch << 8) | idx;
              if (bit === 0 && cast.tier2Fired !== null && cast.tier2Fired.has(key)) continue;
              if (
                mod.taskEnableId !== undefined &&
                mod.taskEnableId > 0 &&
                !isActorTaskLayerEnabled(actor, mod.taskEnableId)
              ) {
                continue;
              }
              const sSec = mod.startFrame * invStateFps;
              if (curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec) {
                if (bit !== 0) {
                  cast.tier2FiredMask |= bit;
                } else {
                  if (!cast.tier2Fired) cast.tier2Fired = new Set();
                  cast.tier2Fired.add(key);
                }
                if (actor.inCoaxialOffField && mod.value < 0) continue;
                const before =
                  mod.resource === 'TeamStamina' ? simClockF64[6]! : (teamResources[mod.resource] ?? 0);
                const after = Math.max(0, Math.min(maxTeamStamina, before + mod.value));
                teamResources[mod.resource] = after;
                if (mod.resource === 'TeamStamina') simClockF64[6] = after;
                if (recordEvent()) {
                  pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.ResourceConsumed, actor.characterId, {
                    castId: cast.castId,
                    skillId: cast.skillId,
                    detail: `tier2_instant ${mod.resource}: ${before.toFixed(2)} -> ${after.toFixed(2)}`,
                  });
                }
                if (affixVm.hasListeners('TeamStaminaChanged')) {
                  affixVm.dispatchEvent(
                    {
                      kind: 'TeamStaminaChanged',
                      sourceId: actor.characterId,
                      oldValue: before,
                      newValue: after,
                    },
                    makeAffixHost(),
                  );
                }
              }
            } else {
              if (
                mod.taskEnableId !== undefined &&
                mod.taskEnableId > 0 &&
                !isActorTaskLayerEnabled(actor, mod.taskEnableId)
              ) {
                continue;
              }
              const sSec = mod.startFrame * invStateFps;
              const eSec = (mod.endFrame ?? cast.stateDef.horizon) * invStateFps;
              if (
                chainCount === 0 &&
                curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec &&
                curTime <= eSec + 1e-6 &&
                subDt > 0
              ) {
                if (actor.inCoaxialOffField && mod.value < 0) continue;
                const key = (1 << 20) | (cast.epoch << 8) | idx;
                if (!cast.tier2PerFrameAcc) cast.tier2PerFrameAcc = new Map();
                const span = Math.max(invStateFps, eSec - sSec);
                const totalTarget = Math.abs(mod.value);
                const already = cast.tier2PerFrameAcc.get(key) ?? 0;
                const stepMag = Math.min(totalTarget - already, (totalTarget * subDt) / span);
                if (stepMag > 1e-9) {
                  cast.tier2PerFrameAcc.set(key, already + stepMag);
                  const signedDelta = mod.value < 0 ? -stepMag : stepMag;
                  const before =
                    mod.resource === 'TeamStamina' ? simClockF64[6]! : (teamResources[mod.resource] ?? 0);
                  const after = Math.max(0, Math.min(maxTeamStamina, before + signedDelta));
                  teamResources[mod.resource] = after;
                  if (mod.resource === 'TeamStamina') simClockF64[6] = after;
                }
              }
            }
          }
        }

        if (t2.modifyBuffs) {
          for (let idx = 0; idx < t2.modifyBuffs.length; idx++) {
            const bit = idx < 8 ? 1 << (8 + idx) : 0;
            if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
            const key = (2 << 20) | (cast.epoch << 8) | idx;
            if (bit === 0 && cast.tier2Fired !== null && cast.tier2Fired.has(key)) continue;
            const mb = t2.modifyBuffs[idx]!;
            if (
              mb.taskEnableId !== undefined &&
              mb.taskEnableId > 0 &&
              !isActorTaskLayerEnabled(actor, mb.taskEnableId)
            ) {
              continue;
            }
            const sSec = mb.startFrame * invStateFps;
            if (curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec) {
              if (bit !== 0) {
                cast.tier2FiredMask |= bit;
              } else {
                if (!cast.tier2Fired) cast.tier2Fired = new Set();
                cast.tier2Fired.add(key);
              }
              const buffLv = resolveSkillLevelByType(
                actor.skillLevels,
                cast.action.primarySkillType || 'SelfSkill',
              );
              if (mb.targetType === 'AllTeam') {
                for (let ri = 0; ri < rosterIds.length; ri++) {
                  applyExternalBuff(actor, rosterIds[ri]!, mb.buffId, 1, buffLv);
                }
              } else {
                const tid =
                  mb.targetType === 'ForegroundCharacter'
                    ? frontActorId
                    : mb.targetType === 'Target'
                      ? cast.targetId
                      : actor.characterId;
                applyExternalBuff(actor, tid, mb.buffId, 1, buffLv);
              }
            }
          }
        }

        if (meta.activeDepotOps !== null) {
          const activeDops = meta.activeDepotOps;
          for (let idx = 0; idx < activeDops.length; idx++) {
            const dop = activeDops[idx]!;
            const isContinuous = dop.op === 'RegainContinuous' || dop.op === 'ConsumeContinuous';
            const bit = !isContinuous && idx < 8 ? 1 << (16 + idx) : 0;
            if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
            const key = (3 << 20) | (cast.epoch << 8) | idx;
            if (!isContinuous && bit === 0 && cast.tier2Fired !== null && cast.tier2Fired.has(key)) continue;
            if (
              dop.taskEnableId !== undefined &&
              dop.taskEnableId > 0 &&
              !isActorTaskLayerEnabled(actor, dop.taskEnableId)
            ) {
              continue;
            }
            const sSec = dop.startFrame * invStateFps;
            if (isContinuous) {
              const eSec = (dop.endFrame ?? cast.stateDef.horizon) * invStateFps;
              if (
                chainCount === 0 &&
                curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec &&
                curTime <= eSec + 1e-6 &&
                subDt > 0
              ) {
                const stepVal = dop.value * subDt;
                if (stepVal > 1e-9) {
                  applyExternalDepotOp(actor, dop.depotId, dop.op, stepVal, dop.isEnergy);
                }
              }
            } else if (curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec) {
              if (bit !== 0) {
                cast.tier2FiredMask |= bit;
              } else {
                if (!cast.tier2Fired) cast.tier2Fired = new Set();
                cast.tier2Fired.add(key);
              }
              applyExternalDepotOp(actor, dop.depotId, dop.op, dop.value, dop.isEnergy);
            }
          }
        }

        if (t2.triggerAffixes) {
          for (let idx = 0; idx < t2.triggerAffixes.length; idx++) {
            const bit = idx < 6 ? 1 << (24 + idx) : 0;
            if (bit !== 0 && (cast.tier2FiredMask & bit) !== 0) continue;
            const key = (4 << 20) | (cast.epoch << 8) | idx;
            if (bit === 0 && cast.tier2Fired !== null && cast.tier2Fired.has(key)) continue;
            const ta = t2.triggerAffixes[idx]!;
            if (
              ta.taskEnableId !== undefined &&
              ta.taskEnableId > 0 &&
              !isActorTaskLayerEnabled(actor, ta.taskEnableId)
            ) {
              continue;
            }
            const sSec = ta.startFrame * invStateFps;
            if (curTime >= sSec - SKILL_RUNTIME_DEFAULTS.startTimeEpsilonSec) {
              if (bit !== 0) {
                cast.tier2FiredMask |= bit;
              } else {
                if (!cast.tier2Fired) cast.tier2Fired = new Set();
                cast.tier2Fired.add(key);
              }
              curSubStep = s;
              simClockF64[1] = subWorldSec;
              if (affixVm.hasListeners('CustomTriggerAffix')) {
                affixVm.dispatchEvent(
                  {
                    kind: 'CustomTriggerAffix',
                    sourceId: actor.characterId,
                    targetId: cast.targetId,
                    skillId: cast.skillId,
                    skillType: cast.action.primarySkillType,
                    triggerId: ta.triggerId,
                  },
                  makeAffixHost(),
                );
              }
            }
          }
        }
      }

      // 2b. Layer 5 Character Customizer sub-step tick
      const customizer = actor.customizer;
      const incomingFieldHit = cast.incomingHitEpoch === cast.epoch;
      const outgoingFieldHitNames =
        cast.outgoingFieldHitEpoch === cast.epoch ? cast.outgoingFieldHitNames : undefined;
      const input = cast.pendingInput;
      cast.incomingHitEpoch = undefined;
      cast.pendingInput = undefined;
      const epochBeforeCustomizer = cast.epoch;
      const onSubStep = actor.customizerOnSubStepTick;
      if (
        onSubStep !== null &&
        (actor.customizerNeedsSubStepTick === null || actor.customizerNeedsSubStepTick(cast.skillId))
      ) {
        subStepEmitActor = actor;
        subStepEmitCast = cast;
        subStepEmitFrame = fc;
        subStepEmitSubStep = s;
        subStepEmitCurFrame = curFrame;
        const cCtx = actor.customizerCtx as MutableCustomizerCtx;
        cCtx.frameCounter = fc;
        cCtx._f64[0] = subWorldSec;
        cCtx._f64[1] = subDt + skippedCustDt;
        cCtx._useSubStepEmitAttack = true;
        cCtx.activeSkillId = cast.skillId;
        cCtx.activeStateId = cast.stateDef.state;
        cCtx.castId = cast.castId;
        cCtx.trigger = cast.trigger;
        cCtx.inputReleased = cast.released;
        cCtx.isFront = actor.characterId === frontActorId;
        cCtx.targetId = cast.targetId;
        cCtx._subStep = s;
        cCtx._activeCast = cast;
        onSubStep(cCtx);
        cCtx._useSubStepEmitAttack = false;
        cCtx._subStep = 0;
      }
      if (cast.epoch !== epochBeforeCustomizer) {
        chainCount += 1;
        if (chainCount > SKILL_RUNTIME_DEFAULTS.maxChainedTransitionsPerSubStep) {
          guardAborted = true;
          break;
        }
        continue;
      }

      // Only evaluate branches with known operands (plus ExecutePreCheck when target is stunned).
      // Input release is cached on the original command key. A missing magazine source is not an empty depot.
      let transition = curTime >= meta.timeoutTransSec ? meta.timeoutTargetStateName : null;
      const stateTransitions = cast.stateDef.transitions;
      if (
        stateTransitions !== undefined &&
        (cast.skillId === '10092002' || cast.released || meta.hasDynamicBranch)
      ) {
        for (let tri = 0; tri < stateTransitions.length; tri++) {
          const t = stateTransitions[tri]!;
          if (t.conditional || curFrame < (t.startFrame ?? 0) ||
              curFrame >= (t.endFrame ?? meta.horizonFrames)) continue;
          if (t.taskType === 'ExecutePreCheck') {
            const execTarget = targets.get(cast.targetId);
            if (execTarget?.stunned) {
              transition = t.targetState;
              break;
            }
            continue;
          }
          const op = t.operands;
          if (!op) continue;
          if (op.source || op.rangeCm !== undefined || op.nodes) {
            teamResources['TeamStamina'] = simClockF64[6]!;
            branchHitScratch.incomingFieldHit = incomingFieldHit;
            branchHitScratch.outgoingFieldHitNames = outgoingFieldHitNames ?? EMPTY_STRING_SET;
            if (evaluateBranch(t, cast.command, branchHitScratch, teamResources, actor.tags, input)) {
              transition = t.targetState;
              break;
            }
          }
          const release = t.taskType === 'CachedSkillCommandCheck' && op.trigger === 'Released' &&
            op.logicKey === cast.logicKey && cast.released;
          const insufficient = t.taskType === 'DepotCheck' && op.depotId === 10091002 &&
            op.mode === 'EMagazine' && op.comparison === 'LessThan' && !op.cost &&
            op.magazineCount !== undefined && (teamResources['Depot10091002'] ?? 0) < op.magazineCount;
          if (release || insufficient) {
            transition = t.targetState;
            break;
          }
        }
      }
      if (transition !== null) {
        const shardIdx = getShardLookupIndex(actor.shard);
        const nextState = shardIdx.stateByActionAndName
          .get(cast.action.slug)
          ?.get(transition);
        if (nextState) {
          chainCount += 1;
          if (chainCount > SKILL_RUNTIME_DEFAULTS.maxChainedTransitionsPerSubStep) {
            if (recordEvent()) {
              pushEvent(fc, s, subWorldSec, curFrame, SIM_EVENT_KIND.GuardTriggered, actor.characterId, {
                castId: cast.castId,
                reasonCode: 'MAX_CHAINED_TRANSITIONS_EXCEEDED',
              });
            }
            guardAborted = true;
            break;
          }
          clearCastUltimateHandles(cast, actor.characterId, fc, s, subWorldSec);
          const prevName = cast.stateDef.state;
          cast.epoch += 1;
          cast.stateDef = nextState;
          const nextMeta =
            shardIdx.stateMeta.get(nextState) ?? buildStateFastMeta(nextState, actor.shard.fps);
          cast.stateMeta = nextMeta;
          tF64[0] = subDt;
          tF64[1] = -1;
          tF64[3] = 0;
          cast.justEnteredThisSubStep = true;
          const nextTemplates = nextMeta.taskTemplates;
          resetActorTaskBuffers(actor, nextTemplates.length);
          cast.taskTemplates = nextTemplates;
          cast.taskStates = actor.castTaskStates;
          cast.taskHitFired = actor.castTaskHitFired;
          cast.pendingTasks = nextTemplates.length;
          cast.tier2FiredMask = 0;
          if (recordEvent()) {
            pushEvent(fc, s, subWorldSec, localTimeToFrame(tF64[0]!, actor.shard.fps), SIM_EVENT_KIND.StateTransition, actor.characterId, {
              castId: cast.castId,
              epoch: cast.epoch,
              commandId: cast.commandId,
              skillId: cast.skillId,
              state: nextState.state,
              detail: `${prevName} -> ${nextState.state}`,
            });
          }
          customizer?.onSkillStateEnter?.(
            buildActorCustomizerContext(
              actor,
              fc,
              s,
              subWorldSec,
              subDt,
              cast,
            ),
            nextState.state,
          );
          continue;
        }
      }

      // 2d. State natural horizon timeout -> exit cast
      if (meta.horizonSec >= 0 && curTime >= meta.horizonSec) {
        exitActiveCast(actor, fc, s, subWorldSec, collectTrace ? `timeout_F${meta.horizonFrames}` : '');
        break;
      }

      // 2e. Compute exact next-event wake time for O(1) lossless substep skipping
      computeNextCastWakeSec(actor, cast, meta, tF64);
      break;
    }
  };

  const totalFrames = Math.max(1, Math.ceil((scenario.durationMs * bus.fps) / 1000 - 1e-9));
  const numPendingSwitches = pendingSwitches.length;
  const numActors = actorList.length;
  const numTargets = targetList.length;
  const actorCumTime = new Float64Array(numActors);
  const actorNextCmdSec = new Float64Array(numActors);
  for (let ai = 0; ai < numActors; ai++) {
    const wList = actorList[ai]!.worldCmds;
    actorNextCmdSec[ai] =
      wList.length > 0 && wList[0]!.anchor.type === 'world'
        ? wList[0]!.anchor.timeMs * 0.001
        : Number.POSITIVE_INFINITY;
  }
  const dispatchActorFrameTick = (
    actor: ActorRuntime,
    fc: number,
    uniformDt: boolean,
    ai: number,
    teamStaminaFull: boolean,
  ): void => {
    const hasWork = actor.customizerHasFrameTickWork;
    if (hasWork !== null && !hasWork(teamStaminaFull)) return;
    const cCtx = actor.customizerCtx as MutableCustomizerCtx;
    const ac = actor.activeCast;
    const actorDt = uniformDt ? stepF64[1]! : stepFast.actorDtF64[ai]!;
    cCtx.frameCounter = fc;
    cCtx._f64[0] = stepF64[0]!;
    cCtx._f64[1] = actorDt;
    cCtx.isFront = actor.characterId === frontActorId;
    if (ac !== null || cCtx._activeCast !== null) {
      cCtx.activeSkillId = ac !== null ? ac.skillId : null;
      cCtx.activeStateId = ac !== null ? ac.stateDef.state : null;
      cCtx.castId = ac !== null ? ac.castId : null;
      cCtx.trigger = ac !== null ? ac.trigger : undefined;
      cCtx.targetId = ac !== null ? ac.targetId : enemyActorId;
      cCtx._activeCast = ac;
      cCtx._hasStopRecovery = ac !== null && ac.stateMeta.hasStopRecoveryDepotOps;
    }
    const onTickFast = actor.customizerOnFrameTickFast;
    if (onTickFast !== null) {
      onTickFast(cCtx);
    } else {
      actor.customizerOnFrameTick!(cCtx, actorDt);
    }
  };
  const executeMainFrameLoop = (): void => {
    const loopFrames = totalFrames;
    const loopBus = bus;
    const loopActorIds = actorIds;
    const loopStep = stepFast;
    const loopStepF64 = stepF64;
    const loopDtF64 = stepFast.actorDtF64;
    const loopClockF64 = simClockF64;
    const loopAffixVm = affixVm;
    const loopAffixHost = affixHost;
    const loopBuffs = buffs;
    const loopBuffCbs = buffCallbacks;
    const loopIsFront = isActorFront;
    const loopSwitches = pendingSwitches;
    const loopNumSwitches = numPendingSwitches;
    const loopTargets = targetList;
    const loopNumTargets = numTargets;
    const loopResonance = resonance;
    const loopEnemyRunner = enemyRunner;
    const loopEnemyIdx = enemyActorIdx;
    const loopActors = actorList;
    const loopNumActors = numActors;
    const loopCumTime = actorCumTime;
    const loopNextCmdSec = actorNextCmdSec;
    const loopDispatched = dispatchedCommands;
    const loopSummons = summonPool;
    const loopSummonCbs = hoistedSummonTickCallbacks;
    const loopActorIdxById = actorIdxById;
    const loopStaminaRegen = staminaRegenPerSec;
    const loopMaxStamina = maxTeamStamina;
    const loopSubStepThresh = SKILL_RUNTIME_DEFAULTS.subStepThresholdSec;

    for (let f = 0; f < loopFrames && !guardAborted; f++) {
      loopBus.stepFrameFast(loopActorIds, loopStep);
      const wSec = loopStepF64[0]!;
      const wDt = loopStepF64[1]!;
      const cDt = loopStepF64[2]!;
      const fc = loopStep.frameCounter;
      const cSec = loopClockF64[0]! + cDt;
      loopClockF64[0] = cSec;
      curFrame = fc;
      curSubStep = 0;
      loopClockF64[1] = wSec;
      frameEvents = 0;
      loopAffixVm.beginFrame();

      // A01: Advance shared team switch CD on raw world dt (before global/local dilation, matching OnCoreTickFast rawDeltaTime)
      if (switchCdActive) {
        const nextSwCd = loopClockF64[4]! + wDt;
        loopClockF64[4] = nextSwCd;
        if (switchCdTotalSec - nextSwCd <= 1e-7) {
          switchCdActive = false;
          loopClockF64[4] = 0;
        }
      }

      if (switchCursor < loopNumSwitches && loopSwitches[switchCursor]!.timeMs * 0.001 <= wSec + 1e-7) {
        stepSwitches();
      }

      if (cDt > 0) {
        if (
          loopBuffs.tickableCount > 0 &&
          (loopBuffs.frontOnlyCount > 0 || cSec >= loopBuffs.nextEventCombatSec - 1e-5)
        ) {
          loopBuffs.tickFromF64(loopClockF64, loopStepF64, loopIsFront, loopBuffCbs);
        }

        // Clock 1: Multi-Target Weak countdown & Controls
        for (let ti = 0; ti < loopNumTargets; ti++) {
          const tgt = loopTargets[ti]!;
          if (!isTargetAlive(tgt)) continue;
          if (tgt.poise.stunned) {
            const weakTick = tgt.poise.tickClock1(cDt);
            tgt.stunned = tgt.poise.stunned;
            if (weakTick.exitedWeak) {
              tgt.breakDefLoss = 1.0;
              tgt.stunAccumRate = 1.0;
              if (recordEvent()) {
                pushEvent(fc, 0, wSec, null, SIM_EVENT_KIND.EnemyWeakExit, tgt.targetId, {
                  detail: 'weak_expired_clock1',
                });
              }
              loopAffixVm.dispatchEvent(
                { kind: 'StunWeakSwitch', targetId: tgt.targetId, newValue: 0 },
                loopAffixHost,
              );
            }
          }
          if (tgt.activeControls !== null && tgt.activeControls.size > 0) {
            for (const [ctrlKey, remSec] of tgt.activeControls.entries()) {
              const nextRem = remSec - cDt;
              if (nextRem <= 1e-7) {
                tgt.activeControls.delete(ctrlKey);
              } else {
                tgt.activeControls.set(ctrlKey, nextRem);
              }
            }
          }
        }
      }

      const uniformDt = loopStep.uniformWorldDt;
      for (let ti = 0; ti < loopNumTargets; ti++) {
        const tgt = loopTargets[ti]!;
        if (!isTargetAlive(tgt)) continue;
        if (tgt.poise.hasRecovery) {
          tgt.poise.tickRecoveryFromF64(uniformDt ? loopStepF64 : loopDtF64, uniformDt ? 1 : loopNumActors + ti);
        }
        if (tgt.counterattack.needsTick()) {
          tgt.counterattack.tickFromF64(uniformDt ? loopStepF64 : loopDtF64, uniformDt ? 1 : loopNumActors + ti);
        }
        if (tgt.poise.hasPendingStaggerNodes) {
          const activePoise =
            tgt.targetId === enemyActorId ? loopEnemyRunner?.getActivePoiseState() : undefined;
          const isSA = Boolean(activePoise?.hasSuperArmor || activePoise?.hasSuperArmorNormal);
          staggerNodesScratch.length = 0;
          const flushed = tgt.poise.flushDeferredStaggerNodes(isSA, staggerNodesScratch);
          if (flushed > 0 && recordEvent()) {
            for (let ni = 0; ni < staggerNodesScratch.length; ni++) {
              const nodeIdx = staggerNodesScratch[ni]!;
              pushEvent(fc, 0, wSec, null, SIM_EVENT_KIND.EnemyStaggerNode, tgt.targetId, {
                detail: `node=${nodeIdx}/${tgt.poise.staggerTriggerCount} stun=${tgt.poise.stunValue.toFixed(2)}/${tgt.poise.maxStun} deferred=true`,
              });
            }
          }
        }
      }

      if (loopAffixVm.hasActiveTimers()) {
        loopAffixVm.tickTimers(loopAffixHost);
      }

      if (cDt > 0 && loopResonance.hasPendingWork()) {
        loopResonance.tickClock1FromF64(loopClockF64, settleResonanceStrike);
      }

      if (loopEnemyRunner !== null && isTargetAlive(primaryTarget)) {
        const enemyDt = uniformDt ? wDt : loopDtF64[loopEnemyIdx]!;
        loopEnemyRunner.tick(
          enemyDt,
          wSec,
          primaryTarget.poise.stunned,
          primaryTarget.counterattack,
          enemyRunnerCallbacks,
        );
      }

      const teamStaminaFull = loopClockF64[6]! >= loopMaxStamina - 1e-6;
      // Snapshot cross-actor anchors before any actor advances in this tick.
      if (crossParents.size) for (const [owner, clock] of crossParents) {
        const cast = owner.activeCast;
        clock.id = cast?.castId ?? -1;
        clock.frame = cast ? localTimeToFrame(cast.timeF64[0]!, owner.shard.fps) : 0;
      }
      for (let ai = 0; ai < loopNumActors; ai++) {
        const actor = loopActors[ai]!;
        const actorDt = uniformDt ? wDt : loopDtF64[ai]!;
        loopCumTime[ai] = loopCumTime[ai]! + actorDt;

        if (actorDt > 0) {
          const cd = actor.cooldowns;
          if (cd.activeListCount > 0 || cd.hasActiveScs) {
            if (!cd.hasActiveScs && cd.sameFrameGuardFrame !== fc) {
              const lf = cd.lazyF64;
              const nextPending = lf[0]! + actorDt;
              lf[0] = nextPending;
              if (nextPending >= lf[1]! - 1e-7) {
                cd.flushPending();
              }
            } else {
              cd.tickFromF64(uniformDt ? loopStepF64 : loopDtF64, uniformDt ? 1 : ai, fc);
            }
          }
          if (actor.protect.lastSkillId !== null) {
            const p = actor.protect;
            const pF64 = p._f64;
            const nextEl = pF64[0]! + actorDt;
            pF64[0] = nextEl;
            if (nextEl > pF64[1]! + 1e-7) {
              p.lastSkillId = null;
              p.durationSec = 0;
              p.elapsedSec = 0;
              pF64[0] = 0;
              pF64[1] = 0;
            }
          }
        }
        if (
          (actor.customizerOnFrameTickFast !== null || actor.customizerOnFrameTick !== null) &&
          (actorDt > 0 || !actor.customizerNeedsPositiveDt)
        ) {
          dispatchActorFrameTick(actor, fc, uniformDt, ai, teamStaminaFull);
        }

        const wList = actor.worldCmds;
        const rList = actor.relCmds;
        const nextCmdSec = loopNextCmdSec[ai]!;
        const worldDueThisFrame =
          nextCmdSec <= wSec + 1e-7 || (f === 0 && nextCmdSec === 0);
        const hasRel = rList.length > 0;
        const curCast = actor.activeCast;
        if (
          !worldDueThisFrame &&
          !hasRel &&
          (curCast === null || (actorDt <= 0 && !curCast.justEnteredThisSubStep))
        ) {
          continue;
        }
        let subCount = 1;
        // R02 experiment affects only the skill state clock, never cooldowns or world time.
        const speed = scenario.applyAttackSpeed ? Math.max(0.01, 1 + actor.attrs.getRateBp('AttackSpeedRatio') / 10000) : 1;
        let subDt = actorDt > 0 ? actorDt * speed : 0;
        if (subDt > loopSubStepThresh) {
          const subPlan = computeSkillSubSteps(subDt, loopBus.maxSubSteps);
          subCount = subPlan.count;
          subDt = subPlan.subStepDt;
        }
        const frameStartWorldSec = subCount > 1 || worldDueThisFrame ? wSec - wDt : 0;
        for (let s = 0; s < subCount && !guardAborted; s++) {
          const subWorldSec =
            subCount === 1
              ? wSec
              : frameStartWorldSec + (wDt * (s + 1)) / subCount;

          if (collectTrace) sampleWindows(actor, roundMs(subWorldSec));
          if (worldDueThisFrame && actor.worldCmdCursor < wList.length) {
            const subStartSec = frameStartWorldSec + (wDt * s) / subCount + 1e-7;
            while (actor.worldCmdCursor < wList.length) {
              const targetSec = loopNextCmdSec[ai]!;
              if (targetSec <= subStartSec || (f === 0 && s === 0 && targetSec === 0)) {
                const cmd = wList[actor.worldCmdCursor]!;
                const nextIdx = actor.worldCmdCursor + 1;
                actor.worldCmdCursor = nextIdx;
                loopNextCmdSec[ai] =
                  nextIdx < wList.length && wList[nextIdx]!.anchor.type === 'world'
                    ? wList[nextIdx]!.anchor.timeMs * 0.001
                    : Number.POSITIVE_INFINITY;
                if (!loopDispatched.has(cmd.id)) {
                  tryDispatchCommand(cmd, actor, fc, s, subWorldSec, subDt);
                }
              } else {
                break;
              }
            }
          }
          if (hasRel) {
            for (let ri = 0; ri < rList.length; ri++) {
              const cmd = rList[ri]!;
              if (loopDispatched.has(cmd.id) || cmd.anchor.type !== 'relative') continue;
              const parentOutcome = commandOutcomes[cmd.anchor.afterCmdId];
              if (!parentOutcome) continue;
              if (parentOutcome.status !== 'accepted') {
                loopDispatched.add(cmd.id);
                skippedCommands += 1;
                setCmdOutcome(cmd.id, 'skipped_parent_failed', fc, roundMs(subWorldSec), null, null, 'PARENT_COMMAND_FAILED', `parent '${cmd.anchor.afterCmdId}' ended with status=${parentOutcome.status}`);
                if (recordEvent()) {
                  pushEvent(fc, s, subWorldSec, null, SIM_EVENT_KIND.CommandSkippedParentFailed, actor.characterId, {
                    commandId: cmd.id,
                    skillId: cmd.skillId,
                    reasonCode: 'PARENT_COMMAND_FAILED',
                    detail: `parent '${cmd.anchor.afterCmdId}' failed`,
                  });
                }
                continue;
              }
              const parentCastId = castIdByCommandId.get(cmd.anchor.afterCmdId);
              const parent = parentActors.get(cmd.anchor.afterCmdId);
              const clock = parent && parent !== actor ? crossParents.get(parent) : undefined;
              if (clock ? clock.id === parentCastId && clock.frame >= cmd.anchor.localFrame :
                  parent?.activeCast && parent.activeCast.castId === parentCastId &&
                  localTimeToFrame(parent.activeCast.timeF64[0]!, parent.shard.fps) >= cmd.anchor.localFrame) {
                tryDispatchCommand(cmd, actor, fc, s, subWorldSec, subDt);
              }
            }
          }

          const acStep = actor.activeCast;
          if (acStep !== null) {
            const tF64 = acStep.timeF64;
            if (!acStep.released && acStep.releaseSec !== Infinity) {
              const nextHold = tF64[2]! + subDt;
              tF64[2] = nextHold;
              if (nextHold + 1e-7 >= acStep.releaseSec) {
                acStep.released = true;
                tF64[1] = -1;
                if (recordEvent()) {
                  pushEvent(fc, s, subWorldSec, localTimeToFrame(tF64[0]!, actor.shard.fps),
                    SIM_EVENT_KIND.InputReleased, actor.characterId, {
                      castId: acStep.castId, commandId: acStep.commandId, skillId: acStep.skillId,
                    });
                }
              }
            }
            if (!acStep.justEnteredThisSubStep && tF64[1]! > 0) {
              const nextTime = tF64[0]! + subDt;
              if (nextTime < tF64[1]! - 1e-7) {
                tF64[0] = nextTime;
                tF64[3] = tF64[3]! + subDt;
                continue;
              }
            }
            loopClockF64[2] = subWorldSec;
            loopClockF64[3] = subDt;
            stepActiveCastSubStep(actor, s);
          }
        }
      }

      if (loopSummons.hasActive()) {
        curFrame = fc;
        curSubStep = 0;
        loopClockF64[1] = wSec;
        loopSummons.tickFromF64(
          loopStepF64,
          loopSummonCbs,
          uniformDt ? null : loopDtF64,
          uniformDt ? null : loopActorIdxById,
        );
      }

      if (collectTrace) {
        const curWorldMs = Math.min(scenario.durationMs, roundMs(wSec));
        const curCombatMs = roundMs(cSec);
        sampleState(curWorldMs);
        // Track exact global time-stop spans (UltimateSpec / global Clock 1 freeze)
        const isTimeStopped = wDt > 1e-9 && (loopStepF64[4]! < 0.999 || cDt < wDt * 0.999);
        if (isTimeStopped && openTimeStopStartMs === null) {
          openTimeStopStartMs = Math.max(0, Math.round((wSec - wDt) * 1000 * 100) / 100);
          const frontAct = actors.get(frontActorId);
          openTimeStopActorId = frontAct?.characterId;
          openTimeStopSkillId = frontAct?.activeCast?.skillId;
        } else if (!isTimeStopped && openTimeStopStartMs !== null) {
          const endMs = Math.max(openTimeStopStartMs, Math.round((wSec - wDt) * 1000 * 100) / 100);
          if (endMs > openTimeStopStartMs + 0.5) {
            globalTimeStopSpans.push({
              startMs: openTimeStopStartMs,
              endMs,
              ...(openTimeStopActorId ? { actorId: openTimeStopActorId } : {}),
              ...(openTimeStopSkillId ? { skillId: openTimeStopSkillId } : {}),
            });
          }
          openTimeStopStartMs = null;
          openTimeStopActorId = undefined;
          openTimeStopSkillId = undefined;
        }
        const driftMs = curWorldMs - curCombatMs;
        if (
          clockSamples.length === 0 ||
          Math.abs(driftMs - lastClockDriftMs) > 0.25 ||
          curWorldMs - lastClockSampleWorldMs >= 250
        ) {
          clockSamples.push({
            worldMs: Math.round(curWorldMs * 100) / 100,
            combatMs: Math.round(curCombatMs * 100) / 100,
          });
          lastClockSampleWorldMs = curWorldMs;
          lastClockDriftMs = driftMs;
        }
        const poiseSnap = primaryTarget.poise;
        const stateChanged =
          frontActorId !== lastHudFrontId ||
          poiseSnap.stunned !== lastHudStunned ||
          primaryTarget.isDead !== lastHudDead;
        const minIntervalMs = hudSnapshots.length >= 240 ? 400 : 250;
        if (stateChanged || hudSnapshots.length === 0 || curWorldMs - lastHudSampleWorldMs >= minIntervalMs) {
          lastHudSampleWorldMs = curWorldMs;
          lastHudFrontId = frontActorId;
          lastHudStunned = poiseSnap.stunned;
          lastHudDead = primaryTarget.isDead;
          teamResources['TeamStamina'] = loopClockF64[6]!;
          hudSnapshots.push(
            buildHudKeyframeSnapshot(
              curWorldMs, curCombatMs, frontActorId, switchCdActive, switchCdTotalSec, loopClockF64[4]!,
              teamResources, maxTeamStamina, reactorMode, sharedReactorEnergy, scenario.enemy.enemyId,
              primaryTarget, actorList, buffs, resonance, affixVm,
            ),
          );
        }
      }
      if (wSec >= probeTargetSec - 1e-9 && probeSpec !== undefined && !capturedActionProbe) {
        teamResources['TeamStamina'] = loopClockF64[6]!;
        capturedActionProbe = computeActionProbeSnapshot(
          probeSpec.characterId, Math.min(scenario.durationMs, roundMs(wSec)),
          scenario, actors, actorList, frontActorId, switchCdActive, switchCdTotalSec, loopClockF64[4]!,
          teamResources, primaryTarget, resourcePolicy, reactorMode, sharedReactorEnergy,
        );
        break;
      }
      if (cDt > 0 && loopStaminaRegen > 0 && loopClockF64[6]! < loopMaxStamina) {
        const frontA = actors.get(frontActorId);
        const frontCast = frontA?.activeCast;
        const frontFrame = frontCast
          ? localTimeToFrame(frontCast.timeF64[0]!, frontA!.shard.fps)
          : -1;
        const staminaForbidden =
          frontCast !== null &&
          frontCast !== undefined &&
          isFrameInRanges(frontFrame, frontCast.stateDef.tier2Tasks?.forbidStamina);
        if (!staminaForbidden) {
          const nextStam = loopClockF64[6]! + loopStaminaRegen * cDt;
          loopClockF64[6] = nextStam < loopMaxStamina ? nextStam : loopMaxStamina;
        }
      }
    }
  };
  const runMcBatchLoop = (batch: NonNullable<RunSimulationOptions['mcBatch']>): void => {
    const emptyTargetAttrsTemplate = new AttributeGraph();
    const resInitTargets = targetList.map((t) => ({
      targetId: t.targetId,
      threshold: t.abnormalThreshold,
    }));
    const actorInitAttrs = actorList.map(
      (a) => options?.precomputedAttrs?.get(a.characterId) ?? a.attrs.clone(),
    );
    const actorInitMaxHp = actorList.map((a) => a.lastMaxHp);
    const actorInitEnergy = actorList.map((a) => a.energy);
    const actorInitPermLiquid = actorList.map((a) => a.permanentLiquid);
    const targetInitStunned = targetList.map((_t, ti) =>
      ti === 0 ? Boolean(scenario.enemy.stunned) : Boolean(scenario.extraTargets?.[ti - 1]?.stunned),
    );
    const targetInitBreakDefLoss = targetList.map((_t, ti) =>
      ti === 0 ? primaryInitialBreakDefLoss : (scenario.extraTargets?.[ti - 1]?.breakDefLoss ?? 1.0),
    );
    const targetInitStunAccumRate = targetList.map((_t, ti) =>
      ti === 0
        ? primaryInitialStunAccumRate
        : (scenario.extraTargets?.[ti - 1]?.breakDefLoss ?? defaultStunAccumRate),
    );
    const initTeamResEntries = Object.entries(scenario.initialTeamResources ?? {});

    const hasExtraTeamResKeys =
      Object.keys(teamResources).length > 1 || initTeamResEntries.length > 0;
    for (let bi = batch.startIndex; bi < batch.endIndex; bi++) {
      if (bi > batch.startIndex) {
        rng.reseed(batch.seeds[bi]!);
        resonanceRng.reseed(BigInt(batch.seeds[bi]!) ^ 0x524553n);
        affixRng.reseed(BigInt(batch.seeds[bi]!) ^ 0x414646n);
        for (let ai = 0; ai < numActors; ai++) {
          actorList[ai]!.customizer?.reset?.();
        }
        bus.reset();
        bus.registerPlayerActorIds(actorIds);
        if (hasExtraTeamResKeys) {
          for (const k in teamResources) {
            if (k !== 'TeamStamina') delete teamResources[k];
          }
        }
        teamResources['TeamStamina'] = 100;
        for (let ri = 0; ri < initTeamResEntries.length; ri++) {
          const pair = initTeamResEntries[ri]!;
          teamResources[pair[0]] = pair[1];
        }
        simClockF64[6] = teamResources['TeamStamina'] ?? 100;
        playerTeamShields.length = 0;

        for (let ai = 0; ai < numActors; ai++) {
          const a = actorList[ai]!;
          const member = scenario.roster[ai]!;
          const initHp = actorInitMaxHp[ai]!;
          a.attrs.copyFrom(actorInitAttrs[ai]!);
          a.tags.clear();
          if (member.initialTags) {
            for (let tgi = 0; tgi < member.initialTags.length; tgi++) {
              a.tags.add(member.initialTags[tgi]!);
            }
          }
          a.cooldowns.reset();
          a.protect.lastSkillId = null;
          a.protect.elapsedSec = 0;
          a.protect.durationSec = 0;
          a.protect._f64[0] = 0;
          a.protect._f64[1] = 0;
          a.survival.maxHp = initHp;
          a.survival.currentHp = initHp;
          a.survival.personalShields.length = 0;
          a.activeCast = null;
          a.inCoaxialOffField = false;
          a.coaxialFreeStamina = false;
          a.coaxialFreeChain = false;
          a.lastMaxHp = initHp;
          a.cumulativeActorTimeSec = 0;
          a.energy = actorInitEnergy[ai]!;
          a.permanentLiquid = actorInitPermLiquid[ai]!;
          a.inTransformation = false;
          a.damageTakenRaw = 0;
          a.damageAbsorbedByShield = 0;
          a.actualHpLoss = 0;
          a.effectiveHealReceived = 0;
          a.overhealReceived = 0;
          a.perfectDodges = 0;
          a.defuses = 0;
          a.dodges = 0;
          a.blocks = 0;
          a.worldCmdCursor = 0;
          a.castTimeF64[0] = 0;
          a.castTimeF64[1] = -1;
          a.castTimeF64[2] = 0;
          a.castTimeF64[3] = 0;
          a.cachedResSnapVersion = -1;
          a.cachedResSnapElem = '';
          a.cachedResSnap = null;
          actorCumTime[ai] = 0;
          const wl = a.worldCmds;
          actorNextCmdSec[ai] =
            wl.length > 0 && wl[0]!.anchor.type === 'world'
              ? wl[0]!.anchor.timeMs * 0.001
              : Number.POSITIVE_INFINITY;
          const cCtx = a.customizerCtx as MutableCustomizerCtx;
          cCtx.activeSkillId = null;
          cCtx.activeStateId = null;
          cCtx.castId = null;
          cCtx.trigger = undefined;
          cCtx.targetId = enemyActorId;
          cCtx._activeCast = null;
          cCtx._useSubStepEmitAttack = false;
          cCtx._hasStopRecovery = false;
          a.customizer?.initFromActor?.(initHp);
        }

        for (let ti = 0; ti < numTargets; ti++) {
          const t = targetList[ti]!;
          const stInit = targetInitStunned[ti]!;
          t.attrs.copyFrom(emptyTargetAttrsTemplate);
          t.attrs.addBaseFloat('DEF', t.defense);
          t.attrs.addBaseFloat('MAXHP', t.survival.maxHp);
          t.attrs.addBaseFloat('ATK', enemyAtk);
          t.stunned = stInit;
          t.breakDefLoss = targetInitBreakDefLoss[ti]!;
          t.stunAccumRate = targetInitStunAccumRate[ti]!;
          t.survival.currentHp = t.survival.maxHp;
          t.isDead = false;
          t.deathWorldMs = null;
          t.survival.teamShields.length = 0;
          t.survival.personalShields.length = 0;
          if (ti === 0) {
            if ((scenario.enemy.initialTeamShield ?? 0) > 0) {
              t.survival.teamShields.push({
                id: 'init_team',
                isTeamShield: true,
                remaining: scenario.enemy.initialTeamShield!,
              });
            }
            if ((scenario.enemy.initialPersonalShield ?? 0) > 0) {
              t.survival.personalShields.push({
                id: 'init_personal',
                isTeamShield: false,
                remaining: scenario.enemy.initialPersonalShield!,
              });
            }
          }
          t.poise.reset(stInit);
          t.counterattack.reset();
          t.activeControls = null;
          t.appliedControls = null;
          t.damageTakenRaw = 0;
          t.popupDamageTaken = 0;
          t.hitsTaken = 0;
        }

        resonance.reset(resInitTargets);
        summonPool.reset();
        frontActorId = rosterIds[0] ?? '';
        enemyRunner?.reset();
        buffs.resetRunState();
        for (let ai = 0; ai < numActors; ai++) {
          const a = actorList[ai]!;
          buffs.bindActorAttributes(a.characterId, a.attrs);
        }
        for (let ti = 0; ti < numTargets; ti++) {
          const t = targetList[ti]!;
          buffs.bindActorAttributes(t.targetId, t.attrs);
        }
        affixVm.resetRunState();

        simClockF64[0] = 0;
        simClockF64[1] = 0;
        simClockF64[2] = 0;
        simClockF64[3] = 0;
        simClockF64[4] = 0;
        simClockF64[5] = 0;
        settleDepth = 0;
        simpleEvDepth = 0;
        hitOverrideDepth = 0;
        curFrame = 0;
        curSubStep = 0;
        acceptedCommands = 0;
        rejectedCommands = 0;
        skippedCommands = 0;
        unreachedCommands = 0;
        acceptedSwitches = 0;
        coaxialSwitchCount = 0;
        rejectedSwitches = 0;
        totalHits = 0;
        critHits = 0;
        nonCritHits = 0;
        totalDamageRaw = 0;
        totalPopupDamage = 0;
        if (!minimalMetricsOnly) actorPopupDmg.fill(0);
        totalActualHpLoss = 0;
        totalShieldAbsorbed = 0;
        totalEffectiveHeal = 0;
        totalOverheal = 0;
        hitStopCount = 0;
        enemyCastCount = 0;
        enemyWarningCount = 0;
        enemyHitCount = 0;
        enemyVulnerableWindowCount = 0;
        enemyClashParryCount = 0;
        lastEnemyWarningType = null;
        runEvents = frameEvents = 0;
        lastCommand = '';
        guardAborted = false;
        seq = 0;
        nextCastId = 1;
        switchCursor = 0;
        switchCdActive = false;
        sharedReactorEnergy = initSharedReactorEnergy;
        sharedReactorElements = { ...initSharedReactorElements };
        hitSeqCounts.clear();
        activeBonusKeys.clear();
        bonusAttackDepth = 0;
        subStepEmitActor = null;
        subStepEmitCast = null;
        dispatchedCommands.clear();
        castIdByCommandId.clear();
        if (!skipOutcomeRecords) {
          for (const k in commandOutcomes) delete commandOutcomes[k];
        }
        runInitialTriggers();
      }

      executeMainFrameLoop();
      if (guardAborted || affixVm.isGuardAborted() || runtimeIssues.length)
        throw new Error(`Incomplete MC sample ${bi} at frame ${curFrame}: ${runtimeIssues[0]?.message ?? affixVm.getIssues()[0]?.message ?? 'transition guard'}`);
      if (batch.firstBreakMs) batch.firstBreakMs[bi] = primaryTarget.poise.getSnapshot().firstWeakWorldMs ?? NaN;
      batch.damages[bi] = totalPopupDamage;
      batch.dpsValues[bi] = totalPopupDamage / Math.max(1e-6, bus.worldSec);
    }
  };
  try {
    runInitialTriggers();
    if (collectTrace) {
      sampleState(0);
      clockSamples.push({ worldMs: 0, combatMs: 0 });
      lastClockSampleWorldMs = 0;
      lastClockDriftMs = 0;
      lastHudSampleWorldMs = 0;
      lastHudFrontId = frontActorId;
      lastHudStunned = primaryTarget.poise.stunned;
      lastHudDead = primaryTarget.isDead;
      teamResources['TeamStamina'] = simClockF64[6]!;
      hudSnapshots.push(
        buildHudKeyframeSnapshot(
          0, 0, frontActorId, switchCdActive, switchCdTotalSec, simClockF64[4]!,
          teamResources, maxTeamStamina, reactorMode, sharedReactorEnergy, scenario.enemy.enemyId,
          primaryTarget, actorList, buffs, resonance, affixVm,
        ),
      );
    }
    if (probeSpec && probeSpec.worldMs <= 0) {
      teamResources['TeamStamina'] = simClockF64[6]!;
      capturedActionProbe = computeActionProbeSnapshot(
        probeSpec.characterId, 0,
        scenario, actors, actorList, frontActorId, switchCdActive, switchCdTotalSec, simClockF64[4]!,
        teamResources, primaryTarget, resourcePolicy, reactorMode, sharedReactorEnergy,
      );
    } else if (mcBatch && mcBatch.startIndex < mcBatch.endIndex) {
      runMcBatchLoop(mcBatch);
    } else {
      executeMainFrameLoop();
    }
    if (collectTrace) {
      const finalW = roundMs(bus.worldSec);
      const finalC = roundMs(simClock.combatSec);
      if (openTimeStopStartMs !== null && finalW > openTimeStopStartMs + 0.5) {
        globalTimeStopSpans.push({
          startMs: openTimeStopStartMs,
          endMs: finalW,
          ...(openTimeStopActorId ? { actorId: openTimeStopActorId } : {}),
          ...(openTimeStopSkillId ? { skillId: openTimeStopSkillId } : {}),
        });
        openTimeStopStartMs = null;
      }
      clockSamples.push({ worldMs: Math.round(finalW * 100) / 100, combatMs: Math.round(finalC * 100) / 100 });
      teamResources['TeamStamina'] = simClockF64[6]!;
      hudSnapshots.push(
        buildHudKeyframeSnapshot(
          finalW, finalC, frontActorId, switchCdActive, switchCdTotalSec, simClockF64[4]!,
          teamResources, maxTeamStamina, reactorMode, sharedReactorEnergy, scenario.enemy.enemyId,
          primaryTarget, actorList, buffs, resonance, affixVm,
        ),
      );
    }
    if (probeSpec && !capturedActionProbe) {
      teamResources['TeamStamina'] = simClockF64[6]!;
      capturedActionProbe = computeActionProbeSnapshot(
        probeSpec.characterId, roundMs(bus.worldSec),
        scenario, actors, actorList, frontActorId, switchCdActive, switchCdTotalSec, simClockF64[4]!,
        teamResources, primaryTarget, resourcePolicy, reactorMode, sharedReactorEnergy,
      );
    }
  } catch (error) {
    if (error !== limitReached) throw error;
    if (mcBatch) throw new Error('Incomplete MC sample: ' + runtimeIssues.at(-1)?.message);
  }
  guardAborted ||= affixVm.isGuardAborted() || runtimeIssues.length > 0;
  if (guardAborted && !runtimeIssues.length && !affixVm.isGuardAborted())
    runtimeIssues.push({severity:'error',code:'GUARD_TRANSITIONS',message:`Frame ${curFrame}, command ${lastCommand}`});
  for (let ai = 0; ai < numActors; ai++) {
    actorList[ai]!.cumulativeActorTimeSec = actorCumTime[ai]!;
  }

  // Mark any commands never triggered within durationMs
  if (!minimalMetricsOnly) {
    for (const cmd of scenario.commands) {
      if (!commandOutcomes[cmd.id]) {
        unreachedCommands += 1;
        setCmdOutcome(cmd.id, 'unreached', null, null, null, null, 'UNREACHED_WITHIN_DURATION', `Command did not trigger before durationMs=${scenario.durationMs}`);
      }
    }
  }

  const firstActor = scenario.roster[0] ? actors.get(scenario.roster[0].characterId) : undefined;
  const totalActorTimeLostMs = firstActor
    ? Math.max(0, roundMs(bus.worldSec - firstActor.cumulativeActorTimeSec))
    : 0;

  const durationSec = Math.max(1e-6, bus.worldSec);
  const fidelityIssues: ValidationIssue[] = [];
  if (collectTrace) {
    const seen = new Set<string>();
    for (const cmd of scenario.commands) {
      if (seen.has(cmd.skillId)) continue;
      seen.add(cmd.skillId);
      const action = pack.chars[cmd.characterId]?.actions.find(a => a.skillIds.includes(cmd.skillId));
      const uncertain = new Set<string>();
      for (const state of action?.states ?? []) {
        for (const t of state.transitions ?? []) {
          if (t.taskType === 'SkillStateTimeOut' && !t.conditional) continue;
          if (t.taskType === 'ExecutePreCheck' && !t.conditional) continue;
          if (!t.conditional && (t.operands?.source === 'incoming_field' || t.operands?.source === 'field') &&
              !t.operands.hitTypes?.length && !t.operands.causerFilter) continue;
          if (t.taskType === 'RangeCheck' && evaluateBranch(t, cmd, false, {}, new Set()) !== undefined) continue;
          if (!t.conditional && t.taskType === 'CachedSkillCommandCheck' && t.operands?.trigger === 'Released' &&
              t.operands.logicKey === pack.chars[cmd.characterId]?.commands.find(c => c.skillId === cmd.skillId)?.key) continue;
          if (cmd.skillId === '10092002' && t.taskType === 'DepotCheck' && t.operands?.depotId === 10091002) continue;
          uncertain.add(t.taskType);
        }
        if (state.attacks?.some(t => t.conditional && !t.taskEnableId))
          uncertain.add(cmd.characterId === '1009' ? '510096 fallback (estimated)' : 'conditional hit skipped');
      }
      if (uncertain.size) fidelityIssues.push({ severity: 'warning', code: 'PARTIAL_SKILL_MODEL',
        path: `scenario.commands.${cmd.id}`, message: `${cmd.skillId} · ${[...uncertain].join(', ')}` });
    }
  }
  const allIssues =
    affixVm.getIssues().length > 0
      ? [...report.issues, ...affixVm.getIssues()]
      : report.issues;

  const playerSurvival: Record<string, PlayerSurvivalSummary> = {};
  const customizerSnapshots: Record<string, Readonly<Record<string, unknown>>> = {};
  const permanentLiquidByActor: Record<string, number> = {};
  if (collectTrace || options?.collectCarryOver) {
    for (const a of actorList) {
      permanentLiquidByActor[a.characterId] = Math.round(a.permanentLiquid * 10000) / 10000;
      if (!collectTrace) continue;
      let persShield = 0;
      for (const sh of a.survival.personalShields) persShield += sh.remaining;
      playerSurvival[a.characterId] = {
        characterId: a.characterId,
        maxHp: a.survival.maxHp,
        currentHp: r3(a.survival.currentHp),
        personalShieldRemaining: r3(persShield),
        damageTakenRaw: r3(a.damageTakenRaw),
        damageAbsorbedByShield: r3(a.damageAbsorbedByShield),
        actualHpLoss: r3(a.actualHpLoss),
        effectiveHealReceived: r3(a.effectiveHealReceived),
        overhealReceived: r3(a.overhealReceived),
        perfectDodges: a.perfectDodges,
        defuses: a.defuses,
        dodges: a.dodges,
        blocks: a.blocks,
      };
      const cust = a.customizer;
      if (cust?.syncBeforeSnapshot) {
        cust.syncBeforeSnapshot(
          buildActorCustomizerContext(a, bus.frameCounter, 0, bus.worldSec, 0, a.activeCast),
        );
      }
      const snap = cust?.getSnapshot?.();
      if (snap) customizerSnapshots[a.characterId] = snap;
    }
  }
  let teamShieldRemaining = 0;
  for (const sh of playerTeamShields) teamShieldRemaining += sh.remaining;

  const targetSummaries: TargetSlotSummary[] = collectTrace
    ? targetList.map((t) => {
        const activeCtrls: Record<string, number> = {};
        if (t.activeControls) {
          for (const [k, v] of t.activeControls.entries()) {
            activeCtrls[k] = r3(v);
          }
        }
        return {
          targetId: t.targetId,
          label: t.label,
          maxHp: t.survival.maxHp,
          currentHp: r3(t.survival.currentHp),
          isDead: t.isDead,
          deathWorldMs: t.deathWorldMs,
          damageTakenRaw: r3(t.damageTakenRaw),
          popupDamageTaken: t.popupDamageTaken,
          hitsTaken: t.hitsTaken,
          poise: t.poise.getSnapshot(),
          finalBreakDefLoss: t.breakDefLoss,
          finalStunAccumRate: t.stunAccumRate,
          activeControls: activeCtrls,
          appliedControls: t.appliedControls ?? [],
        };
      })
    : [];

  const enemyEffectiveStats: EnemyEffectiveStatsSummary | undefined = minimalMetricsOnly
    ? undefined
    : (() => {
        const elems = ['Fire', 'Ice', 'Thunder', 'Gravity', 'Radiation', 'Silver', 'BlackIron'] as const;
        const elementResistances: Record<
          string,
          { readonly value: number; readonly source: EnemyStatSource; readonly shardDefault: number }
        > = {};
        const fallbackReasons: Record<string, string> = {};
        if (enemyAtkSource === 'fallback_estimate' && enemyFallbackFields?.['atk']) {
          fallbackReasons['atk'] = enemyFallbackFields['atk'];
        }
        if (enemyDefSource === 'fallback_estimate' && enemyFallbackFields?.['defense']) {
          fallbackReasons['defense'] = enemyFallbackFields['defense'];
        }
        const elemFallbackReason = enemyFallbackFields?.['elementResistances'];
        for (const el of elems) {
          const shardDef = (enemyShard.elementResistancesBp?.[el] ?? 0) / 10_000;
          if (scenario.enemy.elementResOverride !== undefined) {
            elementResistances[el] = { value: scenario.enemy.elementResOverride, source: 'override', shardDefault: shardDef };
          } else if (elemFallbackReason) {
            elementResistances[el] = { value: shardDef, source: 'fallback_estimate', shardDefault: shardDef };
            fallbackReasons['elementResistances'] = elemFallbackReason;
          } else {
            elementResistances[el] = { value: shardDef, source: 'shard', shardDefault: shardDef };
          }
        }
        const resonanceResSource: EnemyStatSource =
          scenario.enemy.resonanceResOverride !== undefined
            ? 'override'
            : enemyFallbackFields?.['resonanceRes']
              ? 'fallback_estimate'
              : 'shard';
        if (resonanceResSource === 'fallback_estimate' && enemyFallbackFields?.['resonanceRes']) {
          fallbackReasons['resonanceRes'] = enemyFallbackFields['resonanceRes'];
        }
        const normalDmgRedSource: EnemyStatSource =
          scenario.enemy.normalDmgRedOverride !== undefined ? 'override' : 'shard';
        const abnormalThresholdSource: EnemyStatSource =
          scenario.enemy.abnormalThreshold !== undefined
            ? 'override'
            : enemyFallbackFields?.['abnormalThreshold']
              ? 'fallback_estimate'
              : enemyShard.resonanceThreshold !== undefined
                ? 'shard'
                : 'dummy';
        if (abnormalThresholdSource === 'fallback_estimate' && enemyFallbackFields?.['abnormalThreshold']) {
          fallbackReasons['abnormalThreshold'] = enemyFallbackFields['abnormalThreshold'];
        }
        const maxStunSource: EnemyStatSource =
          scenario.enemy.maxStunOverride !== undefined
            ? 'override'
            : enemyFallbackFields?.['maxStun']
              ? 'fallback_estimate'
              : enemyShard.stunConfig?.maxStun !== undefined
                ? 'shard'
                : 'dummy';
        if (maxStunSource === 'fallback_estimate' && enemyFallbackFields?.['maxStun']) {
          fallbackReasons['maxStun'] = enemyFallbackFields['maxStun'];
        }
        const stunTimeMsSource: EnemyStatSource =
          scenario.enemy.stunTimeMsOverride !== undefined
            ? 'override'
            : enemyFallbackFields?.['stunTimeMs']
              ? 'fallback_estimate'
              : enemyShard.stunConfig?.stunTimeMs !== undefined
                ? 'shard'
                : 'dummy';
        if (stunTimeMsSource === 'fallback_estimate' && enemyFallbackFields?.['stunTimeMs']) {
          fallbackReasons['stunTimeMs'] = enemyFallbackFields['stunTimeMs'];
        }
        const fbKeys = Object.keys(fallbackReasons);
        if (fbKeys.length > 0) {
          pushDiagnosticWarning(
            `enemy_fb:${enemyShard.enemyId}`,
            'ENEMY_STAT_FALLBACK_ESTIMATE',
            `Enemy ${enemyShard.enemyId} lacks a prototype base stat table; using Elite fallback estimates for [${fbKeys.join(', ')}]`,
            `scenario.enemy.${enemyShard.enemyId}`,
          );
        }
        return {
          statMode: enemyStatMode,
          level: scenario.enemy.level,
          growthTableId,
          maxHp: enemyMaxHp,
          maxHpSource: enemyMaxHpSource,
          atk: enemyAtk,
          atkSource: enemyAtkSource,
          defense: enemyDef,
          defenseSource: enemyDefSource,
          elementResistances,
          resonanceRes: enemyResonanceRes,
          resonanceResSource,
          resonanceResDefault: enemyResonanceResDefault,
          normalDmgRed: enemyNormalDmgRed,
          normalDmgRedSource,
          abnormalThreshold: defaultAbnormalThreshold,
          abnormalThresholdSource,
          maxStun: primaryStunCfg?.maxStun ?? 5000,
          maxStunSource,
          stunTimeMs: primaryStunCfg?.stunTimeMs ?? DEFAULT_STUN_EXTENSION_MS,
          stunTimeMsSource,
          breakDefLossInitial: primaryInitialBreakDefLoss,
          breakDefLossFinal: primaryTarget.breakDefLoss,
          stunAccumRateFinal: primaryTarget.stunAccumRate,
          ...(fbKeys.length > 0 ? { fallbackReasons } : {}),
        };
      })();

  teamResources['TeamStamina'] = simClockF64[6]!;
  let finalCarryOver: SimCarryOverState | undefined;
  if (options?.collectCarryOver) {
    const cooldownsByActor: Record<string, Readonly<Record<string, number>>> = {};
    const energyCarry: Record<string, number> = {};
    for (let ai = 0; ai < actorList.length; ai++) {
      const a = actorList[ai]!;
      cooldownsByActor[a.characterId] = a.cooldowns.snapshot();
      energyCarry[a.characterId] = Math.round(a.energy * 1e8) / 1e8;
    }
    finalCarryOver = {
      activeCharacterId: frontActorId,
      switchCooldownRemainingSec: switchCdActive ? Math.max(0, switchCdTotalSec - simClockF64[4]!) : 0,
      cooldownsByActor,
      permanentLiquidByActor,
      energyByActor: energyCarry,
      ...(reactorMode === REACTOR_MODE.SharedHilbert
        ? {
            sharedReactorEnergy: Math.round(sharedReactorEnergy * 10_000) / 10_000,
            sharedReactorElements: { ...sharedReactorElements },
          }
        : {}),
      teamResources: { ...teamResources },
      depotsByActor: affixVm.getAllDepotStatesSnapshot(),
    };
  }

  return {
    status: guardAborted ? 'guard_aborted' : 'ok',
    packHash: pack.manifest.packHash,
    clockMode: scenario.clockMode,
    fps: scenario.fps,
    fingerprint: collectTrace ? computeTraceFingerprint(events) : '0000000000000000',
    issues: [...allIssues, ...runtimeIssues, ...diagnosticWarnings, ...fidelityIssues],
    actorPanels,
    metrics: {
      totalFrames: bus.frameCounter,
      finalWorldMs: roundMs(bus.worldSec),
      finalCombatMs: roundMs(simClock.combatSec),
      totalEvents: runEvents,
      acceptedCommands,
      rejectedCommands,
      totalHits,
      critHits,
      nonCritHits,
      totalDamageRaw,
      totalPopupDamage,
      totalActualHpLoss,
      totalShieldAbsorbed,
      dps: totalPopupDamage / durationSec,
      hitStopCount,
      totalActorTimeLostToHitStopMs: totalActorTimeLostMs,
      acceptedSwitches,
      coaxialSwitchCount,
      rejectedSwitches,
      lastActivityWorldMs: roundMs(simClockF64[5]!),
      totalEffectiveHeal: r3(totalEffectiveHeal),
      totalOverheal: r3(totalOverheal),
      skippedCommands,
      unreachedCommands,
    },
    commandOutcomes,
    hasCritTriggers: affixVm.hasListeners('Immediate_CritHit') || affixVm.hasListeners('CritHit') ||
      affixVm.hasListeners('AbnCriticalHit'),
    stateSamples,
    ...(collectTrace ? { globalTimeStopSpans, clockSamples, hudSnapshots } : {}),
    ...(finalCarryOver ? { finalCarryOver } : {}),
    ...(capturedActionProbe ? { actionProbe: capturedActionProbe } : {}),
    ...(!minimalMetricsOnly
      ? {
          damageByActor: Object.fromEntries(
            actorList.map((a, idx) => [a.characterId, actorPopupDmg[idx]!]),
          ),
        }
      : {}),
    cancelWindows,
    damageLedger,
    buffCoverage: collectTrace ? buffs.buildCoverageReport(simClock.combatSec) : [],
    blackboards: collectTrace ? affixVm.getBlackboardSnapshot() : {},
    enemyState: {
      enemyId: scenario.enemy.enemyId,
      scenarioKey: scenario.enemy.scenarioKey,
      attackIntervalSec: enemyScenarioDef?.attackIntervalSec ?? 1.5,
      poise: minimalMetricsOnly
        ? {
            maxStun: 0,
            currentStun: 0,
            isWeak: false,
            poisePhase: 'normal',
            weakRemainingMs: 0,
            stunTimeMs: 0,
            staticWeakenDurationMs: 0,
            chainStaticWeaken: false,
            enableWeakExtension: false,
            weakExtensionBudgetMs: 0,
            weakExtensionUsedMs: 0,
            weakExtendBlockedByCapCount: 0,
            weakExtendBlockedByBudgetCount: 0,
            weakEnterCount: 0,
            weakExtendedTotalMs: 0,
            currentStagger: 0,
            staggerTriggerCount: 0,
            nextStaggerNodeIndex: 1,
            triggeredStaggerNodes: 0,
            deferredStaggerTriggers: 0,
            pendingStaggerNodeCount: 0,
            stunChannelMode: 'both',
          }
        : primaryTarget.poise.getSnapshot(),
      counterattack: minimalMetricsOnly
        ? {
            max: 0,
            currentValue: 0,
            blackboardIsFull: false,
            timeSinceLastHitSec: 0,
            timeSinceLastCounterSec: 0,
            currentMultiplier: 1,
            canAddValue: true,
            recoveryPaused: false,
          }
        : primaryTarget.counterattack.getSnapshot(),
      enemyCastCount,
      warningCount: enemyWarningCount,
      enemyHitCount,
      vulnerableWindowCount: enemyVulnerableWindowCount,
      clashParryCount: enemyClashParryCount,
      activeTenacity: minimalMetricsOnly
        ? scenario.enemy.tenacityOverride ?? enemyShard.baseTenacity
        : enemyRunner?.getActivePoiseState().effectiveTenacity ??
          scenario.enemy.tenacityOverride ??
          enemyShard.baseTenacity,
    },
    enemyEffectiveStats,
    resonance: minimalMetricsOnly
      ? {
          overflowPolicy: scenario.resonanceOverflowPolicy ?? RESONANCE_OVERFLOW_POLICY.TriggerOwner,
          blackIronTickRoutePolicy,
          scaleRounding: resonanceScaleRounding,
          runtimePendingTag: '[Runtime-Pending]',
          totalProcs: 0,
          totalStrikes: 0,
          totalResonanceCrits: 0,
          totalResonanceRawDamage: 0,
          totalResonancePopupDamage: 0,
          procsByElement: {},
          procsByOwner: {},
          procs: [],
          remainingGauges: [],
        }
      : resonance.buildSummary(),
    targetSummaries,
    summonStats: summonPool.getStats(),
    playerSurvival,
    teamShieldRemaining: r3(teamShieldRemaining),
    customizerSnapshots,
    energyByActor: Object.fromEntries(actorList.map((a) => [a.characterId, Math.round(a.energy * 1e8) / 1e8])),
    permanentLiquidByActor,
    ...(collectTrace ? { resourceLedger } : {}),
    resourcePolicy,
    resourceSequenceScope,
    reactorMode,
    ...(reactorMode === REACTOR_MODE.SharedHilbert
      ? {
          sharedReactorEnergy: Math.round(sharedReactorEnergy * 10_000) / 10_000,
          sharedReactorTier: getReactorTier(sharedReactorEnergy),
          sharedReactorElements: { ...sharedReactorElements },
        }
      : {}),
    finalTeamResources: minimalMetricsOnly ? teamResources : { ...teamResources },
    events,
  };
}

/**
 * Builds reusable precomputed engine objects (AttributeGraphs, BuffCatalog,
 * AffixVm, DualClockBus, SummonPool, ResonanceLedger, CustomizerRegistry,
 * AttackDef cache) once per worker/batch — shared across single-thread MC,
 * parallel MC chunks, and Beam Search candidate batch evaluation.
 */
export function buildPrecomputedSimOptions(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  includeScenarioCommands: boolean = false,
): RunSimulationOptions {
  const customizerParamsByChar: Record<string, Readonly<Record<string, unknown>>> = {};
  for (const [cid, shard] of Object.entries(pack.chars)) {
    customizerParamsByChar[cid] = shard.customizerParams;
  }
  const customizers = createDefaultCustomizerRegistry(customizerParamsByChar);

  const precomputedAttrs = new Map<string, AttributeGraph>();
  const reusableWorkingAttrs = new Map<string, AttributeGraph>();
  for (const member of scenario.roster) {
    const shard = pack.chars[member.characterId]!;
    const motiveDef = member.motive
      ? pack.core.motives[String(member.motive.motiveId)]
      : undefined;
    const built = buildCharacterAttributeGraph({
      baseStats: shard.baseStats,
      level: member.level,
      breakLevel: member.breakLevel ?? 6,
      bounds: pack.core.attributes,
      charGrowthTable: pack.core.characterLevelGrowth,
      talentAttrNodes: shard.talentAttrNodes,
      selectedTalentNodes: member.talentNodes,
      constellation: member.constellation,
      constellationTiers: shard.constellationTiers,
      motive:
        member.motive && motiveDef
          ? {
              def: motiveDef,
              level: member.motive.level,
              breakLevel: member.motive.breakLevel,
              refineLevel: member.motive.refineLevel,
              motiveGrowthTable: pack.core.motiveLevelGrowth,
            }
          : undefined,
      equipment: member.equipment,
      coreEquipment: pack.core.equipment,
      extraPctOutBp: member.extraPctOutBp,
      extraFlatOut: member.extraFlatOut,
      extraRatesBp: member.extraRatesBp,
      envTeamAtkPctBp: scenario.environment?.envTeamAtkPctBp,
      panelOverrides: member.panelOverrides,
    });
    precomputedAttrs.set(member.characterId, built);
    reusableWorkingAttrs.set(member.characterId, built.clone());
  }

  const precomputedBuffCatalog = getCoreBuffCatalog(pack.core.buffs);
  const precomputedBuffSystem = new SPBuffSystem(precomputedBuffCatalog, {
    collectCoverage: false,
  });
  const precomputedBus = new DualClockBus({
    mode: scenario.clockMode,
    fps: scenario.fps,
    maxSubSteps: SKILL_RUNTIME_DEFAULTS.maxSubSteps,
  });
  const precomputedSummonPool = new SummonPoolManager();
  const precomputedResonance = new ResonanceLedgerManager(
    scenario.resonanceOverflowPolicy ?? RESONANCE_OVERFLOW_POLICY.TriggerOwner,
    {
      elements: pack.core.resonance?.elements,
      attacks: pack.core.attacks,
      blackIronTickRoutePolicy:
        scenario.blackIronTickRoutePolicy ?? BLACK_IRON_TICK_ROUTE_POLICY.TableDefault,
      scaleRounding: scenario.resonanceScaleRounding ?? RESONANCE_SCALE_ROUNDING.Round4,
    },
  );
  const precomputedAffixVm = new AffixVm(pack.affixIr);
  for (const member of scenario.roster) {
    const shard = pack.chars[member.characterId]!;
    const axIds = resolveRosterAffixIds(member, shard, pack, scenario.reactor);
    for (const axId of axIds) {
      precomputedAffixVm.registerActorAffix(member.characterId, axId);
    }
  }

  const precomputedAttackDefCache = new Map<number, AttackDef>();

  return {
    customizers,
    collectTrace: false,
    skipValidation: true,
    precomputedAttrs,
    reusableWorkingAttrs,
    precomputedBuffCatalog,
    precomputedBuffSystem,
    precomputedBus,
    precomputedSummonPool,
    precomputedResonance,
    precomputedAffixVm,
    precomputedAttackDefCache,
    ...(includeScenarioCommands
      ? {
          precomputedSwitches: scenario.switchCommands
            ? [...scenario.switchCommands].sort((a, b) => a.timeMs - b.timeMs)
            : [],
          precomputedCmdsByActor: partitionScenarioCommandsByActor(scenario),
        }
      : {}),
  };
}

/**
 * Trace-less lightweight SplitMix64 Monte Carlo runner (default 1,000 iterations).
 */
export function runMonteCarloSimulation(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  iterations: number = 1000,
): MonteCarloSummary {
  const n = Math.max(1, Math.trunc(iterations));
  const t0 = Date.now();
  const report = validateScenario(scenario, pack);
  if (!report.ok) {
    return {
      iterations: 0,
      seedBase: scenario.seed,
      elapsedMs: Date.now() - t0,
      meanDamage: 0,
      medianDamage: 0,
      p5Damage: 0,
      p95Damage: 0,
      minDamage: 0,
      maxDamage: 0,
      meanDps: 0,
      medianDps: 0,
      p5Dps: 0,
      p95Dps: 0,
    };
  }

  const baseOpts = buildPrecomputedSimOptions(scenario, pack, true);
  const seedGen = new SplitMix64(scenario.seed);
  const seeds = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    seeds[i] = seedGen.nextUint32();
  }
  const firstBreakMs = new Float64Array(n).fill(NaN);
  const damages = new Float64Array(n);
  const dpsList = new Float64Array(n);

  runSimulation(scenario, pack, {
    ...baseOpts,
    minimalMetricsOnly: true,
    critPolicyOverride: CRIT_POLICY.Roll,
    mcBatch: {
      seeds,
      startIndex: 0,
      endIndex: n,
      damages,
      firstBreakMs,
      dpsValues: dpsList,
    },
  });

  let sumDmg = 0;
  let sumDps = 0;
  for (let i = 0; i < n; i++) {
    sumDmg += damages[i]!;
    sumDps += dpsList[i]!;
  }

  damages.sort();
  dpsList.sort();
  const elapsedMs = Date.now() - t0;

  const pct = (sorted: Float64Array, p: number): number => {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx]!;
  };

  return {
    iterations: n,
    seedBase: scenario.seed,
    elapsedMs,
    meanDamage: sumDmg / n,
    firstBreak: summarizeBreaks(firstBreakMs),
    medianDamage: pct(damages, 0.5),
    p5Damage: pct(damages, 0.05),
    p95Damage: pct(damages, 0.95),
    minDamage: damages[0] ?? 0,
    maxDamage: damages[n - 1] ?? 0,
    meanDps: sumDps / n,
    medianDps: pct(dpsList, 0.5),
    p5Dps: pct(dpsList, 0.05),
    p95Dps: pct(dpsList, 0.95),
  };
}
