/**
 * Enemy combat subsystem (P4):
 * - MonsterCounterattackTracker (MonsterCounterattackAudit.md & 0x9AC8A24 / 0x9AC8CC0 / 0xA319090)
 * - EnemyPoiseWeakTracker (Clock 1 SPSpecialAction_Weak 0x9C06F38)
 * - EnemyReleaseRuleEvaluator (sub_A25C790 / sub_A25C548 — standalone module ready for P7)
 * - EnemyFixedScriptRunner (30001 default 1.5s / sc1 4.0s + explicit enemyScript moves)
 */

import type {
  EnemyCombatShard,
  EnemyCounterattackConfig,
  EnemyMoveDef,
  EnemyMoveHitDef,
  EnemyMoveStateDef,
  EnemyReleaseRuleDef,
  EnemyStunConfig,
  ScenarioEnemyScriptCommand,
  StunChannelMode,
} from './contracts.ts';

// ── 1. Monster Counterattack Bar (MonsterCounterattackAudit.md) ───────────────

export interface CounterattackHitResult {
  readonly actualAdd: number;
  readonly appliedDelta: number;
  readonly currentValue: number;
  readonly reachedMax: boolean;
}

export interface CounterattackTickResult {
  /** Value written to AI blackboard MonsterIsCounterattackFull BEFORE decay (0x9AC8CC0). */
  readonly blackboardIsFull: boolean;
  /** Value AFTER decay on this tick (may be < max while blackboardIsFull === true on first decay frame!). */
  readonly currentValue: number;
  readonly decayedThisFrame: boolean;
}

export interface CounterattackSnapshot {
  readonly max: number;
  readonly currentValue: number;
  readonly blackboardIsFull: boolean;
  readonly timeSinceLastHitSec: number;
  readonly timeSinceLastCounterSec: number;
  readonly currentMultiplier: number;
  readonly canAddValue: boolean;
  readonly recoveryPaused: boolean;
}

/**
 * Exact fixed-point counterattack hit increment (0xA319090 / 0xA31914C / 0x9A52C3C):
 *   Q = floor(B * 10000 + 0.5)
 *   actual = floor(Q * max(0, 10000 + attackerAttr252Bp - defenderAttr253Bp) / 10000) / 10000
 *   result = actual * bodyPartMult
 */
export function computeActualCounterattackAdd(
  baseValueB: number,
  attackerAttr252Bp: number = 0,
  defenderAttr253Bp: number = 0,
  bodyPartMult: number = 1,
): number {
  if (!Number.isFinite(baseValueB) || baseValueB <= 0 || bodyPartMult <= 0) return 0;
  const q = Math.floor(baseValueB * 10_000 + 0.5);
  const netRate = Math.max(0, 10_000 + Math.trunc(attackerAttr252Bp) - Math.trunc(defenderAttr253Bp));
  const scaled = Math.floor((q * netRate) / 10_000) / 10_000;
  return scaled * bodyPartMult;
}

export class MonsterCounterattackTracker {
  readonly max: number;
  readonly recoveryDelaySec: number;
  readonly recoveryRatePerSec: number;
  readonly protectTimeSec: number;
  readonly defaultMultiplier: number;

  private currentValue: number = 0;
  private currentMultiplier: number;
  private timeSinceLastHitSec: number = 0;
  private timeSinceLastCounterSec: number;
  private canAddValue: boolean = true;
  private recoveryPaused: boolean = false;
  private blackboardIsFull: boolean = false;

  constructor(config?: EnemyCounterattackConfig) {
    this.max = Math.max(0, config?.max ?? 0);
    this.recoveryDelaySec = Math.max(0, config?.recoveryDelaySec ?? 0);
    this.recoveryRatePerSec = Math.max(0, config?.recoveryRatePerSec ?? 0);
    this.protectTimeSec = Math.max(0, config?.protectTimeSec ?? 0);
    this.defaultMultiplier = config?.defaultMultiplier ?? 1;
    // 0x9AC8E84: currentMultiplier = defaultMultiplier; timeSinceLastCounter = protectTime
    this.currentMultiplier = this.defaultMultiplier;
    this.timeSinceLastCounterSec = this.protectTimeSec;
  }

  reset(): void {
    this.currentValue = 0;
    this.currentMultiplier = this.defaultMultiplier;
    this.timeSinceLastHitSec = 0;
    this.timeSinceLastCounterSec = this.protectTimeSec;
    this.canAddValue = true;
    this.recoveryPaused = false;
    this.blackboardIsFull = false;
  }

  /**
   * BeHit callback (0x9AC8A24):
   * ALWAYS resets timeSinceLastHitSec = 0 FIRST (even when canAddValue=false or protected!),
   * then checks canAddValue & protectTime before accumulating actualAdd * currentMultiplier.
   */
  onHit(actualAdd: number): CounterattackHitResult {
    const prev = this.currentValue;
    this.onHitFast(actualAdd);
    return {
      actualAdd,
      appliedDelta: this.currentValue - prev,
      currentValue: this.currentValue,
      reachedMax: this.max > 0.0001 && this.currentValue >= this.max - 1e-6,
    };
  }

  /** Zero-allocation BeHit fast path for hot simulation loop. */
  onHitFast(actualAdd: number): void {
    this.timeSinceLastHitSec = 0;
    if (
      this.max <= 0.0001 ||
      !this.canAddValue ||
      this.timeSinceLastCounterSec + 1e-7 < this.protectTimeSec ||
      actualAdd <= 0
    ) {
      return;
    }
    const next = Math.min(this.max, Math.max(0, this.currentValue + actualAdd * this.currentMultiplier));
    this.currentValue = next;
  }

  /** Fast check to skip idle frame ticks when no counterattack state is changing. */
  needsTick(): boolean {
    return (
      this.max > 0.0001 &&
      (this.currentValue > 0 ||
        this.blackboardIsFull ||
        this.timeSinceLastCounterSec < this.protectTimeSec)
    );
  }

  /** Zero-Float64-arg wrapper reading dt from a Float64Array slot. */
  tickFromF64(dtBuf: Float64Array, dtIndex: number): boolean {
    const dt = dtBuf[dtIndex]!;
    if (this.max <= 0.0001 || dt <= 0) return false;
    this.timeSinceLastCounterSec = Math.min(
      this.protectTimeSec + 1,
      this.timeSinceLastCounterSec + dt,
    );
    this.blackboardIsFull = this.currentValue >= this.max - 1e-6;
    if (!this.recoveryPaused) {
      this.timeSinceLastHitSec = Math.min(
        this.recoveryDelaySec + 1,
        this.timeSinceLastHitSec + dt,
      );
      if (this.timeSinceLastHitSec >= this.recoveryDelaySec - 1e-7 && this.currentValue > 0) {
        const before = this.currentValue;
        this.currentValue = Math.max(0, this.currentValue - this.recoveryRatePerSec * dt);
        return this.currentValue < before;
      }
    }
    return false;
  }

  /**
   * Zero-allocation fast tick for simulation loop (returns true iff decayed this frame).
   */
  tickFast(dt: number): boolean {
    if (this.max <= 0.0001 || dt <= 0) return false;
    this.timeSinceLastCounterSec = Math.min(
      this.protectTimeSec + 1,
      this.timeSinceLastCounterSec + dt,
    );
    this.blackboardIsFull = this.currentValue >= this.max - 1e-6;
    if (!this.recoveryPaused) {
      this.timeSinceLastHitSec = Math.min(
        this.recoveryDelaySec + 1,
        this.timeSinceLastHitSec + dt,
      );
      if (this.timeSinceLastHitSec >= this.recoveryDelaySec - 1e-7 && this.currentValue > 0) {
        const before = this.currentValue;
        this.currentValue = Math.max(0, this.currentValue - this.recoveryRatePerSec * dt);
        return this.currentValue < before;
      }
    }
    return false;
  }

  /**
   * Per-frame update (0x9AC8CC0):
   * 1. Advance protect timer up to protectTimeSec + 1 (independent of recoveryPaused).
   * 2. Write blackboardIsFull = (currentValue >= max) BEFORE decay (0x9AC8E5C)!
   * 3. If !recoveryPaused: advance timeSinceLastHitSec up to recoveryDelaySec + 1;
   *    when >= recoveryDelaySec, decay currentValue = max(0, currentValue - recoveryRate * dt).
   */
  tick(dt: number): CounterattackTickResult {
    const decayed = this.tickFast(dt);
    return {
      blackboardIsFull: this.blackboardIsFull,
      currentValue: this.currentValue,
      decayedThisFrame: decayed,
    };
  }

  /** 0x63B7284: clears currentValue ONLY (when bResetCounterattackValue === true). */
  resetCurrentValue(): void {
    this.currentValue = 0;
  }

  /** 0x9AC8CA8: SkillType_CounterAttack (10) callback resets protect timer (separate from clear). */
  onCounterAttackSkillCast(): void {
    this.timeSinceLastCounterSec = 0;
  }

  /** Skill Task 407 CounterFreeze (0xA0EBC74). */
  setCounterFreeze(freezeAdd: boolean, pauseRecovery: boolean): void {
    this.canAddValue = !freezeAdd;
    this.recoveryPaused = pauseRecovery;
  }

  /** Skill Task 408 CounterManage (0xA0EC008). */
  manageValue(mode: 'clear' | 'add' | 'set', value: number = 0): void {
    if (mode === 'clear') {
      this.currentValue = 0;
    } else if (mode === 'add') {
      this.currentValue = Math.min(this.max, Math.max(0, this.currentValue + value));
    } else {
      this.currentValue = Math.min(this.max, Math.max(0, value));
    }
  }

  /** Skill Task 409 CounterScale (0xA0EC280). */
  setMultiplier(mult: number): void {
    this.currentMultiplier = Number.isFinite(mult) ? mult : this.defaultMultiplier;
  }

  restoreDefaultMultiplier(): void {
    this.currentMultiplier = this.defaultMultiplier;
  }

  isFullNow(): boolean {
    return this.max > 0.0001 && this.currentValue >= this.max - 1e-6;
  }

  getSnapshot(): CounterattackSnapshot {
    return {
      max: this.max,
      currentValue: this.currentValue,
      blackboardIsFull: this.blackboardIsFull,
      timeSinceLastHitSec: Math.round(this.timeSinceLastHitSec * 10_000) / 10_000,
      timeSinceLastCounterSec: Math.round(this.timeSinceLastCounterSec * 10_000) / 10_000,
      currentMultiplier: this.currentMultiplier,
      canAddValue: this.canAddValue,
      recoveryPaused: this.recoveryPaused,
    };
  }
}

// ── 2. Enemy Poise & Weak State Tracker (Clock 1: SPSpecialAction_Weak 0x9C06F38) ──

export const DEFAULT_STUN_EXTENSION_MS = 1000;

export type EnemyPoisePhase = 'normal' | 'stun';

export interface EnemyPoiseTrackerOptions {
  /** Attacks extend weakness by default. Set false for comparison runs. */
  readonly enableWeakExtension?: boolean;
  /** Optional lower per-break cap in ms, bounded by StunTime. */
  readonly weakExtensionBudgetMs?: number;
  /** Legacy share field, ignored by the simulator. StaticWeakenDuration is the base duration of a single phase. */
  readonly chainStaticWeaken?: boolean;
  /** Override the default weakened duration in ms. */
  readonly staticWeakenDurationMsOverride?: number;
  /** B08: Accepted stun channels per Guide §4.4 (default 'both'). */
  readonly stunChannelMode?: StunChannelMode;
  /** B08: Override equal-division stagger node count N (k/(N+1)). */
  readonly staggerTriggerCountOverride?: number;
}

export interface DualChannelStunInput {
  readonly baseStunHit: number;
  readonly baseStunAilments: number;
  readonly parryStunAdd?: number;
  readonly attackerStunAddBp?: number;
  readonly defenderStunSubBp?: number;
  readonly channelMode?: StunChannelMode;
  readonly isStunLocked?: boolean;
}

export interface DualChannelStunResult {
  readonly hitAdd: number;
  readonly ailmentsAdd: number;
  readonly totalAdd: number;
}

/**
 * Exact Guide §4.4 dual-channel stun formula:
 *   S_i = B_i * max(0, 1 + A_stun - D_stun) + S_parry
 *   DeltaS = sum over accepted channels (hit, ailments).
 */
export function computeDualChannelStunAdd(input: DualChannelStunInput): DualChannelStunResult {
  const mode: StunChannelMode = input.channelMode ?? 'both';
  if (input.isStunLocked || mode === 'none') {
    return { hitAdd: 0, ailmentsAdd: 0, totalAdd: 0 };
  }
  const mult = Math.max(
    0,
    1 + ((input.attackerStunAddBp ?? 0) - (input.defenderStunSubBp ?? 0)) / 10_000,
  );
  const parry = Number.isFinite(input.parryStunAdd) && (input.parryStunAdd ?? 0) > 0
    ? input.parryStunAdd!
    : 0;
  const baseHit = Number.isFinite(input.baseStunHit) && input.baseStunHit > 0 ? input.baseStunHit : 0;
  const baseAil =
    Number.isFinite(input.baseStunAilments) && input.baseStunAilments > 0
      ? input.baseStunAilments
      : 0;
  const acceptHit = mode === 'both' || mode === 'hit_only';
  const acceptAil = mode === 'both' || mode === 'ailments_only';
  const hitAdd = acceptHit && (baseHit > 0 || parry > 0) ? baseHit * mult + parry : 0;
  const ailmentsAdd = acceptAil && (baseAil > 0 || parry > 0) ? baseAil * mult + parry : 0;
  return {
    hitAdd,
    ailmentsAdd,
    totalAdd: hitAdd + ailmentsAdd,
  };
}

/**
 * Exact Guide §4.4 independent stagger formula (defender term is ADDITIVE):
 *   stagger = baseStagger * max(0, 1 + attackerStaggerAdd + defenderStaggerAmp).
 */
export function computeIndependentStaggerAdd(
  baseStagger: number,
  attackerStaggerAddBp: number = 0,
  defenderStaggerAmpBp: number = 0,
): number {
  if (!Number.isFinite(baseStagger) || baseStagger <= 0) return 0;
  const mult = Math.max(0, 1 + (attackerStaggerAddBp + defenderStaggerAmpBp) / 10_000);
  return baseStagger * mult;
}

export interface EnemyPoiseHitResult {
  readonly stunAdded: number;
  readonly currentStun: number;
  readonly enteredWeak: boolean;
  readonly weakExtendedMs: number;
  readonly triggeredStaggerNodes: readonly number[];
  readonly queuedStaggerNodes: readonly number[];
}

export interface EnemyPoiseTickResult {
  readonly exitedWeak: boolean;
}

export interface EnemyPoiseSnapshot {
  readonly maxStun: number;
  readonly currentStun: number;
  readonly isWeak: boolean;
  readonly poisePhase: EnemyPoisePhase;
  readonly weakRemainingMs: number;
  readonly stunTimeMs: number;
  readonly staticWeakenDurationMs: number;
  readonly chainStaticWeaken: boolean;
  readonly enableWeakExtension: boolean;
  readonly weakExtensionBudgetMs: number;
  readonly weakExtensionUsedMs: number;
  readonly weakExtendBlockedByCapCount: number;
  readonly weakExtendBlockedByBudgetCount: number;
  readonly weakEnterCount: number;
  readonly weakExtendedTotalMs: number;
  readonly currentStagger: number;
  readonly staggerTriggerCount: number;
  readonly nextStaggerNodeIndex: number;
  readonly triggeredStaggerNodes: number;
  readonly deferredStaggerTriggers: number;
  readonly pendingStaggerNodeCount: number;
  readonly stunChannelMode: StunChannelMode;
  /** Cumulative poise/stun dealt across the run before weak breaks (M5c poiseEfficiency). */
  readonly totalStunAdded?: number;
  /** World timestamp (ms) of the first weak/poise break, or null if never broken (M5c). */
  readonly firstWeakWorldMs?: number | null;
}

const NO_WEAK_EXIT: EnemyPoiseTickResult = Object.freeze({ exitedWeak: false });
const WEAK_EXITED: EnemyPoiseTickResult = Object.freeze({ exitedWeak: true });

export class EnemyPoiseWeakTracker {
  readonly maxStun: number;
  readonly stunTimeMs: number;
  readonly staticWeakenDurationMs: number;
  readonly staggerMax: number;
  readonly staggerTriggerCount: number;
  readonly stunChannelMode: StunChannelMode;
  readonly enableWeakExtension: boolean;
  readonly weakExtensionBudgetMs: number;
  readonly chainStaticWeaken: boolean;

  private currentStun: number = 0;
  private currentStagger: number = 0;
  private staggerIdle = 0;
  private stunIdle = 0;

  readonly hasRecovery: boolean;
  private readonly recovery: EnemyStunConfig | undefined;
  private isWeak: boolean = false;
  private poisePhase: EnemyPoisePhase = 'normal';
  private weakRemainingMs: number = 0;
  private weakDecayPerMs: number = 0;
  private weakExtensionUsedMs: number = 0;
  private weakExtendBlockedByCapCount: number = 0;
  private weakExtendBlockedByBudgetCount: number = 0;
  private weakEnterCount: number = 0;
  private weakExtendedTotalMs: number = 0;
  private totalStunAdded: number = 0;
  private firstWeakWorldMs: number | null = null;
  private nextStaggerNodeIndex: number = 1;
  private readonly pendingStaggerNodes: number[] = [];
  private triggeredStaggerNodes: number = 0;
  private deferredStaggerTriggers: number = 0;

  constructor(
    config?: EnemyStunConfig,
    initiallyStunned: boolean = false,
    options?: EnemyPoiseTrackerOptions,
  ) {
    this.maxStun = Math.max(0, config?.maxStun ?? 0);
    this.recovery = config;
    this.hasRecovery = config !== undefined;
    this.stunTimeMs = Math.max(0, config?.stunTimeMs ?? DEFAULT_STUN_EXTENSION_MS);
    this.staticWeakenDurationMs = Math.max(
      0,
      options?.staticWeakenDurationMsOverride ?? config?.staticWeakenDurationMs ?? 11000,
    );
    this.staggerMax = Math.max(0, config?.staggerMax ?? 999_999_999);
    this.staggerTriggerCount = Math.max(
      0,
      Math.trunc(options?.staggerTriggerCountOverride ?? config?.staggerTriggerCount ?? 0),
    );
    this.stunChannelMode = options?.stunChannelMode ?? config?.stunChannelMode ?? 'both';
    this.enableWeakExtension = options?.enableWeakExtension ?? true;
    this.weakExtensionBudgetMs = Math.max(0, Math.min(this.stunTimeMs, options?.weakExtensionBudgetMs ?? this.stunTimeMs));
    this.chainStaticWeaken = false;
    if (initiallyStunned && this.staticWeakenDurationMs > 0) {
      this.enterWeakPhase();
    }
  }

  private enterWeakPhase(): void {
    this.isWeak = true;
    this.poisePhase = 'stun';
    this.weakExtensionUsedMs = 0;
    this.currentStun = this.maxStun;
    this.weakRemainingMs = this.staticWeakenDurationMs;
    this.weakDecayPerMs = this.maxStun / this.staticWeakenDurationMs;
    this.pendingStaggerNodes.length = 0;
  }

  /** Zero-Float64-arg recovery tick reading dtSec directly from a Float64Array slot. */
  tickRecoveryFromF64(dtBuf: Float64Array, dtIndex: number): void {
    const cfg = this.recovery;
    if (cfg === undefined || (this.currentStagger <= 0 && (this.currentStun <= 0 || this.isWeak))) return;
    const dtSec = dtBuf[dtIndex]!;
    if (dtSec <= 0) return;
    this.staggerIdle += dtSec;
    const staggerDt = Math.max(0, Math.min(dtSec, this.staggerIdle - cfg.staggerRecoveryDelaySec));
    this.currentStagger = Math.max(0, this.currentStagger - staggerDt * cfg.staggerRecoveryRatePerSec);
    if (this.isWeak) return;
    this.stunIdle += dtSec;
    const stunDt = Math.max(0, Math.min(dtSec, this.stunIdle - cfg.stunRecoverTimeMs / 1000));
    const prevStun = this.currentStun;
    this.currentStun = Math.max(0, this.currentStun - stunDt * this.maxStun * cfg.stunRecoverSpeedBp / 10000);
    if (prevStun > 0 && this.currentStun <= 1e-9) {
      this.currentStun = 0;
      this.nextStaggerNodeIndex = 1;
      this.pendingStaggerNodes.length = 0;
    }
  }

  tickRecovery(dtSec: number): void {
    if ((this.currentStagger <= 0 && (this.currentStun <= 0 || this.isWeak)) || dtSec <= 0 || !this.recovery) return;
    const cfg = this.recovery;
    this.staggerIdle += dtSec;
    const staggerDt = Math.max(0, Math.min(dtSec, this.staggerIdle - cfg.staggerRecoveryDelaySec));
    this.currentStagger = Math.max(0, this.currentStagger - staggerDt * cfg.staggerRecoveryRatePerSec);
    if (this.isWeak) return;
    this.stunIdle += dtSec;
    const stunDt = Math.max(0, Math.min(dtSec, this.stunIdle - cfg.stunRecoverTimeMs / 1000));
    const prevStun = this.currentStun;
    this.currentStun = Math.max(0, this.currentStun - stunDt * this.maxStun * cfg.stunRecoverSpeedBp / 10000);
    // Guide §4.4: when stun gauge decays completely back to 0, equal-division stagger nodes reset
    if (prevStun > 0 && this.currentStun <= 1e-9) {
      this.currentStun = 0;
      this.nextStaggerNodeIndex = 1;
      this.pendingStaggerNodes.length = 0;
    }
  }

  reset(initiallyStunned: boolean = false): void {
    this.currentStun = 0;
    this.currentStagger = 0;
    this.staggerIdle = this.stunIdle = 0;
    this.isWeak = false;
    this.poisePhase = 'normal';
    this.weakRemainingMs = 0;
    this.weakDecayPerMs = 0;
    this.weakExtensionUsedMs = 0;
    this.weakExtendBlockedByCapCount = 0;
    this.weakExtendBlockedByBudgetCount = 0;
    this.weakEnterCount = 0;
    this.weakExtendedTotalMs = 0;
    this.totalStunAdded = 0;
    this.firstWeakWorldMs = null;
    this.nextStaggerNodeIndex = 1;
    this.pendingStaggerNodes.length = 0;
    this.triggeredStaggerNodes = 0;
    this.deferredStaggerTriggers = 0;
    if (initiallyStunned && this.staticWeakenDurationMs > 0) {
      this.enterWeakPhase();
    }
  }

  get stunned(): boolean {
    return this.isWeak;
  }

  get phase(): EnemyPoisePhase {
    return this.poisePhase;
  }

  get currentExtensionMs(): number {
    return this.weakExtensionUsedMs;
  }

  get stunValue(): number {
    return this.currentStun;
  }

  get totalStunAddedValue(): number {
    return this.totalStunAdded;
  }

  get hasPendingStaggerNodes(): boolean {
    return this.pendingStaggerNodes.length > 0;
  }

  /**
   * Flush equal-division stagger nodes that were queued while target had Super Armor (§4.4).
   */
  flushDeferredStaggerNodes(isSuperArmored: boolean, outNodes?: number[]): number {
    if (this.isWeak || isSuperArmored || this.pendingStaggerNodes.length === 0) {
      return 0;
    }
    const count = this.pendingStaggerNodes.length;
    for (let i = 0; i < count; i++) {
      outNodes?.push(this.pendingStaggerNodes[i]!);
    }
    this.pendingStaggerNodes.length = 0;
    this.triggeredStaggerNodes += count;
    this.deferredStaggerTriggers += count;
    return count;
  }

  /**
   * Apply hit stun (Guide §4.4 dual-channel + parry add + modifiers) & stagger + B07 weak extension.
   */
  onHit(
    stunHit: number,
    stunAilments: number,
    stagger: number = 0,
    weakIncreaseMs: number = 0,
    worldMs?: number,
    isSuperArmored: boolean = false,
    parryStunAdd: number = 0,
    attackerStunAddBp: number = 0,
    defenderStunSubBp: number = 0,
    attackerStaggerAddBp: number = 0,
    defenderStaggerAmpBp: number = 0,
  ): EnemyPoiseHitResult {
    const wasWeak = this.isWeak;
    const prevExt = this.weakExtendedTotalMs;
    const prevStunAdded = this.totalStunAdded;
    const trigNodes: number[] = [];
    const prevQueuedLen = this.pendingStaggerNodes.length;
    const enteredWeak = this.onHitFast(
      stunHit,
      stunAilments,
      stagger,
      weakIncreaseMs,
      worldMs,
      isSuperArmored,
      parryStunAdd,
      attackerStunAddBp,
      defenderStunSubBp,
      attackerStaggerAddBp,
      defenderStaggerAmpBp,
      trigNodes,
    );
    const queuedNodes =
      this.pendingStaggerNodes.length > prevQueuedLen
        ? this.pendingStaggerNodes.slice(prevQueuedLen)
        : [];
    return {
      stunAdded: !wasWeak ? this.totalStunAdded - prevStunAdded : 0,
      currentStun: this.currentStun,
      enteredWeak,
      weakExtendedMs: this.weakExtendedTotalMs - prevExt,
      triggeredStaggerNodes: trigNodes,
      queuedStaggerNodes: queuedNodes,
    };
  }

  /** Zero-allocation hit poise update returning `enteredWeak` directly. */
  onHitFast(
    stunHit: number,
    stunAilments: number,
    stagger: number = 0,
    weakIncreaseMs: number = 0,
    worldMs?: number,
    isSuperArmored: boolean = false,
    parryStunAdd: number = 0,
    attackerStunAddBp: number = 0,
    defenderStunSubBp: number = 0,
    attackerStaggerAddBp: number = 0,
    defenderStaggerAmpBp: number = 0,
    outTriggeredNodes?: number[],
  ): boolean {
    const effStagger = computeIndependentStaggerAdd(
      stagger,
      attackerStaggerAddBp,
      defenderStaggerAmpBp,
    );
    if (effStagger > 0 && this.staggerMax > 0) {
      this.staggerIdle = 0;
      this.currentStagger = Math.min(this.staggerMax, this.currentStagger + effStagger);
    }
    if (stunHit > 0 || stunAilments > 0 || parryStunAdd > 0) {
      this.stunIdle = 0;
    }

    // B07: Weak-phase refill governed by SP.GameFramework.EnableWeakStunAccumulation, budget B, and room (M - 1 - S)
    if (this.isWeak) {
      if (weakIncreaseMs > 0 && Number.isFinite(this.weakRemainingMs)) {
        if (!this.enableWeakExtension || this.weakDecayPerMs <= 0 || this.currentStun <= 0) {
          return false;
        }
        const remainingBudget = this.weakExtensionBudgetMs - this.weakExtensionUsedMs;
        if (remainingBudget <= 1e-9) {
          this.weakExtendBlockedByBudgetCount += 1;
          return false;
        }
        const roomMs = (this.maxStun - 1 - this.currentStun) / this.weakDecayPerMs;
        const actualExtendMs = Math.max(0, Math.min(weakIncreaseMs, remainingBudget, roomMs));
        if (roomMs < Math.min(weakIncreaseMs, remainingBudget)) {
          this.weakExtendBlockedByCapCount += 1;
        }
        if (actualExtendMs <= 0) return false;
        this.currentStun = Math.min(this.maxStun - 1, this.currentStun + actualExtendMs * this.weakDecayPerMs);
        this.weakExtensionUsedMs += actualExtendMs;
        this.weakExtendedTotalMs += actualExtendMs;
        this.weakRemainingMs += actualExtendMs;
        if (this.weakExtensionBudgetMs - this.weakExtensionUsedMs <= 1e-9) {
          this.weakExtendBlockedByBudgetCount += 1;
        }
      }
      return false;
    }

    // B08: Dual-channel stun with Guide §4.4 modifiers & channel acceptance
    const stunCalc = computeDualChannelStunAdd({
      baseStunHit: stunHit,
      baseStunAilments: stunAilments,
      parryStunAdd,
      attackerStunAddBp,
      defenderStunSubBp,
      channelMode: this.stunChannelMode,
      isStunLocked: false,
    });
    const totalStunAdd = stunCalc.totalAdd;
    if (this.staticWeakenDurationMs <= 0 || this.maxStun <= 0 || totalStunAdd <= 0) {
      return false;
    }
    this.totalStunAdded += totalStunAdd;
    this.currentStun = Math.min(this.maxStun, this.currentStun + totalStunAdd);

    if (this.currentStun >= this.maxStun - 1e-6) {
      this.enterWeakPhase();
      this.weakEnterCount += 1;
      if (this.firstWeakWorldMs === null && worldMs !== undefined) {
        this.firstWeakWorldMs = worldMs;
      }
      return true;
    }

    // B08: Equal-division stagger nodes k * maxStun / (N + 1), deferred if target has Super Armor
    if (this.staggerTriggerCount > 0) {
      while (this.nextStaggerNodeIndex <= this.staggerTriggerCount) {
        const threshold = (this.maxStun * this.nextStaggerNodeIndex) / (this.staggerTriggerCount + 1);
        if (this.currentStun + 1e-6 >= threshold) {
          if (isSuperArmored) {
            this.pendingStaggerNodes.push(this.nextStaggerNodeIndex);
          } else {
            this.triggeredStaggerNodes += 1;
            outTriggeredNodes?.push(this.nextStaggerNodeIndex);
          }
          this.nextStaggerNodeIndex += 1;
        } else {
          break;
        }
      }
    }
    return false;
  }

  /**
   * Clock 1 tick (sub_9C06F38 -> sub_A3CA060):
   * Weak countdown drains currentStun continuously at rate R = maxStun / phaseDurationMs
   * using SPCombatTimeManager combatDt (immune to local PauseFrame 4/10!).
   */
  tickClock1(combatDt: number): EnemyPoiseTickResult {
    if (!this.isWeak || combatDt <= 0 || !Number.isFinite(this.weakRemainingMs)) {
      return NO_WEAK_EXIT;
    }
    const elapsedMs = combatDt * 1000;
    this.weakRemainingMs -= elapsedMs;
    if (this.weakDecayPerMs > 0) {
      this.currentStun = Math.max(0, this.currentStun - this.weakDecayPerMs * elapsedMs);
    }
    if (this.weakRemainingMs <= 1e-5) {
      this.isWeak = false;
      this.poisePhase = 'normal';
      this.weakRemainingMs = 0;
      this.weakDecayPerMs = 0;
      this.currentStun = 0;
      this.weakExtensionUsedMs = 0;
      this.nextStaggerNodeIndex = 1;
      this.pendingStaggerNodes.length = 0;
      return WEAK_EXITED;
    }
    return NO_WEAK_EXIT;
  }

  getSnapshot(): EnemyPoiseSnapshot {
    return {
      maxStun: this.maxStun,
      currentStun: Math.round(this.currentStun * 1000) / 1000,
      isWeak: this.isWeak,
      poisePhase: this.poisePhase,
      weakRemainingMs: Number.isFinite(this.weakRemainingMs)
        ? Math.round(this.weakRemainingMs * 1000) / 1000
        : -1,
      stunTimeMs: this.stunTimeMs,
      staticWeakenDurationMs: this.staticWeakenDurationMs,
      chainStaticWeaken: this.chainStaticWeaken,
      enableWeakExtension: this.enableWeakExtension,
      weakExtensionBudgetMs: this.weakExtensionBudgetMs,
      weakExtensionUsedMs: Math.round(this.weakExtensionUsedMs * 1000) / 1000,
      weakExtendBlockedByCapCount: this.weakExtendBlockedByCapCount,
      weakExtendBlockedByBudgetCount: this.weakExtendBlockedByBudgetCount,
      weakEnterCount: this.weakEnterCount,
      weakExtendedTotalMs: Math.round(this.weakExtendedTotalMs * 1000) / 1000,
      currentStagger: Math.round(this.currentStagger * 1000) / 1000,
      staggerTriggerCount: this.staggerTriggerCount,
      nextStaggerNodeIndex: this.nextStaggerNodeIndex,
      triggeredStaggerNodes: this.triggeredStaggerNodes,
      deferredStaggerTriggers: this.deferredStaggerTriggers,
      pendingStaggerNodeCount: this.pendingStaggerNodes.length,
      stunChannelMode: this.stunChannelMode,
      totalStunAdded: Math.round(this.totalStunAdded * 1000) / 1000,
      firstWeakWorldMs:
        this.firstWeakWorldMs !== null ? Math.round(this.firstWeakWorldMs * 1000) / 1000 : null,
    };
  }
}

// ── 3. Standalone Enemy Release Rule Evaluator (sub_A25C790 / sub_A25C548) ───

export interface EnemyReleaseRuleEvalInput {
  readonly rule: EnemyReleaseRuleDef;
  readonly enemyPosCm: readonly [x: number, y: number];
  /** Unit forward vector of enemy in XY plane (defaults to [1, 0]). */
  readonly enemyForwardXY?: readonly [fx: number, fy: number];
  readonly playerPosCm: readonly [x: number, y: number];
  /** Player target capsule collision radius deducted by sub_A25C548 (default 50cm). */
  readonly playerCollisionRadiusCm: number;
  readonly enemyCurrentHp: number;
  readonly enemyMaxHp: number;
  readonly isBeHitState?: boolean;
  readonly isCounterattackFull?: boolean;
  /** Byte 5 (sub_A25C790 +82): true when monster is outside player camera FOV (sub_A1FEE98). */
  readonly isOutsidePlayerFOV?: boolean;
  /** Byte 6 (sub_A25C790 +83): current alive count per monsterTypeId (sub_A20146C). */
  readonly aliveCountByType?: Readonly<Record<number, number>>;
  /** Byte 6 (sub_A25C790 +83): total alive AI count (sub_A1D27B0). */
  readonly totalAliveAI?: number;
  /** Byte 6 (sub_A25C790 +83): global alive AI cap (dword_EC36484). */
  readonly globalMaxAliveAI?: number;
  readonly combatRegulationLevel?: number;
  /** Legacy P4 alias (superseded by checkNumOfAliveAI + aliveAIChecks in Byte 6). */
  readonly usedTeamTokens?: number;
  /** Legacy P4 alias (superseded by checkNumOfAliveAI + aliveAIChecks in Byte 6). */
  readonly tokenCost?: number;
  /** Legacy P4 alias (superseded by globalMaxAliveAI in Byte 6). */
  readonly maxTeamTokens?: number;
  readonly ignoreMask?: {
    /** Ignore key 3: hard distance */
    readonly distance?: boolean;
    /** Ignore key 4: hard HP */
    readonly hp?: boolean;
    /** Ignore key 5: hard angle & lateral sector */
    readonly angle?: boolean;
    /** Ignore key 6: bOutsideFOVForbidden (+82) */
    readonly outsideFOV?: boolean;
    /** Ignore key 7: bCheckNumOfAliveAI (+83) */
    readonly aliveAI?: boolean;
    /** Ignore key 8: bOnlyBeHitState (+80) */
    readonly onlyBeHit?: boolean;
    /** Ignore key 9: bCounterFullandBeHit (+84) */
    readonly counterFullAndBeHit?: boolean;
    /** Legacy P4 alias for ignoreMask.aliveAI (key 7). */
    readonly tokens?: boolean;
    /** Ignore key 10: RequireRegulationLevelArray (+168) */
    readonly regulationLevel?: boolean;
  };
}

export interface EnemyReleaseRuleEvalResult {
  readonly eligible: boolean;
  readonly effectiveDistanceCm: number;
  readonly angleDeg: number;
  readonly lateralSide: 'left' | 'right' | 'center';
  /** Exact 8 booleans packed into ARM64 X0 (bytes 0..7) of sub_A25C790. */
  readonly checks: {
    readonly distanceHard: boolean;
    readonly angleAndDirectionHard: boolean;
    readonly hpHard: boolean;
    readonly beHitGate: boolean;
    readonly counterFullAndBeHitGate: boolean;
    /** Byte 5 (sub_A25C790 +82): passes unless outsideFOVForbidden && isOutsidePlayerFOV. */
    readonly fovGate: boolean;
    /** Byte 6 (sub_A25C790 +83): per-type + global alive AI cap (dword_EC36484). */
    readonly aliveAICapGate: boolean;
    /** Legacy P4 mirror of checks.aliveAICapGate. */
    readonly tokenQuota: boolean;
    readonly regulationLevel: boolean;
  };
  readonly softMatches: {
    readonly distanceSoft: boolean;
    readonly angleSoft: boolean;
    readonly hpSoft: boolean;
  };
  /** Final weighted roulette score (low 32 bits of X1 return): baseWeight + soft deltas when bytes 0..4 pass. */
  readonly finalWeight: number;
  /** Bit 32 of X1 return: bypasses skill load state check when true. */
  readonly ignoreSkillLoadState: boolean;
}

function inInclusiveRange(val: number, min: number, max: number): boolean {
  // sub_7E47814(1, 1, val, min, max): min <= value <= max
  return val >= min - 1e-6 && val <= max + 1e-6;
}

/**
 * Exact static evaluator matching ARM64 USPMonsterSkillGroupBase::GetSkillCheck
 * (sub_A25C790 + sub_A25C548), including Byte 5 (FOV), Byte 6 (AliveAI cap),
 * and soft weight deltas gated strictly on bytes 0..4.
 */
export function evaluateEnemyReleaseRule(
  input: EnemyReleaseRuleEvalInput,
): EnemyReleaseRuleEvalResult {
  const { rule } = input;
  const ign = input.ignoreMask ?? {};

  // Byte 0: Distance with sub_A25C548 player capsule collision radius subtraction
  const dx = input.playerPosCm[0] - input.enemyPosCm[0];
  const dy = input.playerPosCm[1] - input.enemyPosCm[1];
  const centerDist = Math.hypot(dx, dy);
  const effectiveDistanceCm = centerDist - input.playerCollisionRadiusCm;
  const distMin = rule.distanceCm[0] ?? 0;
  const distMax = rule.distanceCm[1] ?? 0;
  const distanceHard = Boolean(ign.distance) || inInclusiveRange(effectiveDistanceCm, distMin, distMax);

  // Byte 1: Angle & Left/Right lateral sector (UE coordinate convention: forward x right -> Y > 0 is right, Y < 0 is left)
  const fx0 = input.enemyForwardXY?.[0] ?? 1;
  const fy0 = input.enemyForwardXY?.[1] ?? 0;
  const fLen = Math.hypot(fx0, fy0) || 1;
  const fx = fx0 / fLen;
  const fy = fy0 / fLen;

  let angleDeg = 0;
  let cross = 0;
  if (centerDist > 1e-6) {
    const ux = dx / centerDist;
    const uy = dy / centerDist;
    const dot = Math.max(-1, Math.min(1, ux * fx + uy * fy));
    angleDeg = Math.acos(dot) * (180 / Math.PI);
    // In UE left-handed Z-up: Right = (-fy, fx) or standard 2D cross = fx * uy - fy * ux
    cross = fx * uy - fy * ux;
  }
  const lateralSide: 'left' | 'right' | 'center' =
    Math.abs(cross) <= 1e-6 ? 'center' : cross > 0 ? 'right' : 'left';

  const angMin = rule.angleDeg[0] ?? 0;
  const angMax = rule.angleDeg[1] ?? 180;
  let angleAndDirOk = inInclusiveRange(angleDeg, angMin, angMax);
  if (angleAndDirOk) {
    if (rule.direction === 'Left') {
      angleAndDirOk = cross <= 1e-6;
    } else if (rule.direction === 'Right') {
      angleAndDirOk = cross >= -1e-6;
    }
  }
  const angleAndDirectionHard = Boolean(ign.angle) || angleAndDirOk;

  // Byte 2: HP hard range (sub_A25C790 L269: compares currentHP against [minRatio * maxHp, maxRatio * maxHp])
  const hpMin = (rule.hpRatio[0] ?? 0) * input.enemyMaxHp;
  const hpMax = (rule.hpRatio[1] ?? 1) * input.enemyMaxHp;
  const hpHard = Boolean(ign.hp) || inInclusiveRange(input.enemyCurrentHp, hpMin, hpMax);

  // Byte 3: OnlyBeHitState gate (+80, ignore key 8)
  const isBeHit = Boolean(input.isBeHitState);
  const beHitGate = Boolean(ign.onlyBeHit) || !rule.onlyBeHitState || isBeHit;

  // Byte 4: CounterattackFull & BeHit gate (+84, 0xA25CF30, ignore key 9)
  const counterFullAndBeHitGate =
    Boolean(ign.counterFullAndBeHit) ||
    !(input.isCounterattackFull && isBeHit) ||
    Boolean(rule.counterFullAndBeHit);

  // Soft preference intervals & weight deltas (0xA25CF60..0xA25CFF8): ONLY evaluated when bytes 0..4 pass!
  const bytes0To4Pass =
    distanceHard &&
    angleAndDirectionHard &&
    hpHard &&
    beHitGate &&
    counterFullAndBeHitGate;

  let finalWeight = Math.trunc(rule.baseWeight);
  const softDist = rule.softDistanceCm;
  const softAng = rule.softAngleDeg;
  const softHp = rule.softHpRatio;
  const distDelta = Math.trunc(rule.distanceWeightDelta ?? 0);
  const angDelta = Math.trunc(rule.angleWeightDelta ?? 0);
  const hpDelta = Math.trunc(rule.hpWeightDelta ?? 0);

  const distanceSoft =
    bytes0To4Pass &&
    softDist !== undefined &&
    ((softDist[1] ?? 0) > (softDist[0] ?? 0) || distDelta !== 0) &&
    inInclusiveRange(effectiveDistanceCm, softDist[0] ?? 0, softDist[1] ?? 0);
  if (distanceSoft && distDelta !== 0) {
    finalWeight += distDelta;
  }

  const angleSoft =
    bytes0To4Pass &&
    softAng !== undefined &&
    ((softAng[1] ?? 0) > (softAng[0] ?? 0) || angDelta !== 0) &&
    inInclusiveRange(angleDeg, softAng[0] ?? 0, softAng[1] ?? 0);
  if (angleSoft && angDelta !== 0) {
    finalWeight += angDelta;
  }

  const hpSoft =
    bytes0To4Pass &&
    softHp !== undefined &&
    inInclusiveRange(
      input.enemyCurrentHp,
      (softHp[0] ?? 0) * input.enemyMaxHp,
      (softHp[1] ?? 1) * input.enemyMaxHp,
    );
  if (hpSoft && hpDelta !== 0) {
    finalWeight += hpDelta;
  }

  // Byte 5: bOutsideFOVForbidden (+82, ignore key 6) -> !sub_A1FEE98(mgr, actorUid)
  const fovGate =
    Boolean(ign.outsideFOV) ||
    !rule.outsideFOVForbidden ||
    !Boolean(input.isOutsidePlayerFOV);

  // Byte 6: bCheckNumOfAliveAI (+83, ignore key 7) -> per-type AINumberCheckMap & global dword_EC36484
  // Also honors deprecated legacy usedTeamTokens/tokenCost/maxTeamTokens inputs for backward compatibility.
  const ignoreAliveAI = Boolean(ign.aliveAI || ign.tokens);
  let aliveAICapGate = true;
  if (!ignoreAliveAI) {
    if (rule.checkNumOfAliveAI && rule.aliveAIChecks && rule.aliveAIChecks.length > 0) {
      const aliveMap = input.aliveCountByType ?? {};
      const totalAlive = input.totalAliveAI ?? 0;
      const globalCap = input.globalMaxAliveAI ?? Number.POSITIVE_INFINITY;
      for (let i = 0; i < rule.aliveAIChecks.length; i++) {
        const chk = rule.aliveAIChecks[i]!;
        const curTypeAlive = aliveMap[chk.monsterTypeId] ?? 0;
        if (
          curTypeAlive + chk.spawnCount > chk.maxTypeAlive ||
          totalAlive + chk.spawnCount > globalCap
        ) {
          aliveAICapGate = false;
          break;
        }
      }
    } else if (
      input.maxTeamTokens !== undefined ||
      input.usedTeamTokens !== undefined ||
      input.tokenCost !== undefined
    ) {
      const maxTokens = input.maxTeamTokens ?? Number.POSITIVE_INFINITY;
      const usedTokens = input.usedTeamTokens ?? 0;
      const cost = input.tokenCost ?? 0;
      aliveAICapGate = usedTokens + cost <= maxTokens;
    }
  }

  // Byte 7: CombatRegulationLevel allow-list (sub_A1F5584, ignore key 10)
  const reqLevels = rule.requireRegulationLevels ?? [];
  const regulationLevel =
    Boolean(ign.regulationLevel) ||
    reqLevels.length === 0 ||
    (input.combatRegulationLevel !== undefined && reqLevels.includes(input.combatRegulationLevel));

  const eligible = bytes0To4Pass && fovGate && aliveAICapGate && regulationLevel;

  return {
    eligible,
    effectiveDistanceCm,
    angleDeg,
    lateralSide,
    checks: {
      distanceHard,
      angleAndDirectionHard,
      hpHard,
      beHitGate,
      counterFullAndBeHitGate,
      fovGate,
      aliveAICapGate,
      tokenQuota: aliveAICapGate,
      regulationLevel,
    },
    softMatches: {
      distanceSoft,
      angleSoft,
      hpSoft,
    },
    finalWeight,
    ignoreSkillLoadState: Boolean(rule.ignoreSkillLoadState),
  };
}

// ── 4. Fixed-Script & Interval Enemy Move Runner (30001 default / sc1) ────────

export interface EnemyWarningEvent {
  readonly castId: number;
  readonly skillTagId: number;
  readonly warningType: string;
  readonly localFrame: number;
  readonly endFrame: number | null;
}

export interface EnemyHitEvent {
  readonly castId: number;
  readonly skillTagId: number;
  readonly hitIndex: number;
  readonly hit: EnemyMoveHitDef;
  readonly localFrame: number;
}

export interface EnemyPoiseWindowEvent {
  readonly castId: number;
  readonly skillTagId: number;
  readonly stateName: string;
  readonly localFrame: number;
  readonly endFrame: number;
  readonly effectiveTenacity: number;
  readonly delta: number;
  readonly vulnerable: boolean;
}

export interface EnemyActivePoiseState {
  readonly activeMoveTagId: number | null;
  readonly stateName: string | null;
  readonly localFrame: number;
  readonly baseTenacity: number;
  readonly effectiveTenacity: number;
  readonly tenacityDelta: number;
  readonly isVulnerableWindow: boolean;
  readonly hasSuperArmor: boolean;
  readonly hasSuperArmorNormal: boolean;
  readonly isInvincible: boolean;
  readonly isStunLocked: boolean;
  readonly isBlocking: boolean;
  readonly canClash: boolean;
  readonly parryStunAdd: number;
  readonly parryBleedAdd: number;
  readonly resetCounterattack: boolean;
}

export interface EnemyRunnerCallbacks {
  readonly onCastStart: (castId: number, move: EnemyMoveDef, state: EnemyMoveStateDef) => void;
  readonly onWarningStart: (ev: EnemyWarningEvent) => void;
  readonly onWarningEnd: (ev: EnemyWarningEvent) => void;
  readonly onHitContact: (ev: EnemyHitEvent) => void;
  readonly onPoiseWindowStart?: (ev: EnemyPoiseWindowEvent) => void;
  readonly onCastEnd: (castId: number, move: EnemyMoveDef, reason: string) => void;
}

interface ActiveEnemyCast {
  readonly castId: number;
  readonly move: EnemyMoveDef;
  stateIndex: number;
  state: EnemyMoveStateDef;
  localTimeSec: number;
  warningStarted: boolean[];
  warningEnded: boolean[];
  hitFired: boolean[];
  vulnWindowFired: boolean[];
}

export class EnemyFixedScriptRunner {
  readonly shard: EnemyCombatShard;
  readonly scenarioKey: string;
  readonly attackIntervalSec: number;
  readonly enableAutoAttacks: boolean;
  readonly autoAttackMoveTagId: number;
  readonly autoAttackStartWorldSec: number;

  private readonly movesByTag: Map<number, EnemyMoveDef> = new Map();
  private readonly cooldownOverrides: Readonly<Record<string, number>>;
  private readonly explicitQueue: readonly ScenarioEnemyScriptCommand[];
  private explicitCursor: number = 0;

  private readonly groupCdRemaining: Map<number, number> = new Map();
  private nextAutoCastReadySec: number;
  private nextCastId: number = 1;
  private activeCast: ActiveEnemyCast | null = null;

  constructor(params: {
    readonly shard: EnemyCombatShard;
    readonly scenarioKey: string;
    readonly enableAutoAttacks?: boolean;
    readonly autoAttackMoveTagId?: number;
    readonly autoAttackStartWorldMs?: number;
    readonly explicitScript?: readonly ScenarioEnemyScriptCommand[];
  }) {
    this.shard = params.shard;
    this.scenarioKey = params.scenarioKey;
    const sc =
      params.shard.scenarios.find((s) => s.key === params.scenarioKey) ??
      params.shard.scenarios[0];
    this.attackIntervalSec = sc?.attackIntervalSec ?? 1.5;
    const cdOvr: Record<string, number> = {};
    for (const [k, v] of Object.entries(sc?.cooldownOverrides ?? {})) {
      if (typeof v === 'number') cdOvr[k] = v;
    }
    this.cooldownOverrides = cdOvr;
    this.enableAutoAttacks = Boolean(params.enableAutoAttacks);
    this.autoAttackMoveTagId =
      params.autoAttackMoveTagId ?? sc?.skillTagIds[0] ?? params.shard.moves[0]?.skillTagId ?? 0;
    this.autoAttackStartWorldSec = (params.autoAttackStartWorldMs ?? 0) / 1000;
    this.nextAutoCastReadySec = this.autoAttackStartWorldSec;

    for (const mv of params.shard.moves) {
      this.movesByTag.set(mv.skillTagId, mv);
      if (mv.cooldown.startWarSec > 0) {
        this.groupCdRemaining.set(mv.skillTagId, mv.cooldown.startWarSec);
      }
    }
    this.explicitQueue = params.explicitScript
      ? [...params.explicitScript].sort((a, b) => a.startWorldMs - b.startWorldMs)
      : [];
  }

  reset(): void {
    this.explicitCursor = 0;
    this.groupCdRemaining.clear();
    for (const mv of this.shard.moves) {
      if (mv.cooldown.startWarSec > 0) {
        this.groupCdRemaining.set(mv.skillTagId, mv.cooldown.startWarSec);
      }
    }
    this.nextAutoCastReadySec = this.autoAttackStartWorldSec;
    this.nextCastId = 1;
    this.activeCast = null;
  }

  getActiveMoveTagId(): number | null {
    return this.activeCast?.move.skillTagId ?? null;
  }

  getActivePoiseState(): EnemyActivePoiseState {
    const baseTen = this.shard.baseTenacity ?? 20;
    const cast = this.activeCast;
    if (!cast) {
      return {
        activeMoveTagId: null,
        stateName: null,
        localFrame: -1,
        baseTenacity: baseTen,
        effectiveTenacity: baseTen,
        tenacityDelta: 0,
        isVulnerableWindow: false,
        hasSuperArmor: false,
        hasSuperArmorNormal: false,
        isInvincible: false,
        isStunLocked: false,
        isBlocking: false,
        canClash: false,
        parryStunAdd: 0,
        parryBleedAdd: 0,
        resetCounterattack: false,
      };
    }
    const fps = this.shard.fps || 60;
    const f = Math.floor(cast.localTimeSec * fps + 1e-6);
    const poise = cast.state.poise;
    let effTen = baseTen;
    let tenDelta = 0;
    let isVuln = false;
    if (poise?.tenacity) {
      for (let i = 0; i < poise.tenacity.length; i++) {
        const seg = poise.tenacity[i]!;
        if (f >= seg.start && f < seg.end) {
          effTen = seg.effective;
          tenDelta = seg.delta;
          if (seg.vulnerable) isVuln = true;
        }
      }
    }
    const inRanges = (ranges: readonly (readonly [number, number])[] | undefined): boolean => {
      if (!ranges) return false;
      for (let i = 0; i < ranges.length; i++) {
        const r = ranges[i]!;
        if (f >= r[0] && f < r[1]) return true;
      }
      return false;
    };
    return {
      activeMoveTagId: cast.move.skillTagId,
      stateName: cast.state.state,
      localFrame: f,
      baseTenacity: baseTen,
      effectiveTenacity: effTen,
      tenacityDelta: tenDelta,
      isVulnerableWindow: isVuln,
      hasSuperArmor: inRanges(poise?.superArmor),
      hasSuperArmorNormal: inRanges(poise?.superArmorNormal),
      isInvincible: inRanges(poise?.invincible),
      isStunLocked: inRanges(poise?.lockStun),
      isBlocking: inRanges(poise?.blockDefense),
      canClash: Boolean(cast.move.canClash),
      parryStunAdd: cast.move.parryStunAdd ?? 0,
      parryBleedAdd: cast.move.parryBleedAdd ?? 0,
      resetCounterattack: cast.move.resetCounterattack,
    };
  }

  private startMove(
    move: EnemyMoveDef,
    counterattack: MonsterCounterattackTracker,
    callbacks: EnemyRunnerCallbacks,
  ): boolean {
    const entryIdx = Math.max(
      0,
      move.states.findIndex((s) => s.isEntry),
    );
    const entry = move.states[entryIdx] ?? move.states[0];
    if (!entry) return false;
    const castId = this.nextCastId++;
    this.activeCast = {
      castId,
      move,
      stateIndex: entryIdx,
      state: entry,
      localTimeSec: 0,
      warningStarted: entry.warnings.map(() => false),
      warningEnded: entry.warnings.map(() => false),
      hitFired: entry.hits.map(() => false),
      vulnWindowFired: (entry.poise?.tenacity ?? []).map(() => false),
    };
    const groupCd =
      this.cooldownOverrides[String(move.skillTagId)] ?? move.cooldown.groupSec;
    if (groupCd > 0) {
      this.groupCdRemaining.set(move.skillTagId, groupCd);
    }
    if (move.resetCounterattack) {
      counterattack.resetCurrentValue();
    }
    callbacks.onCastStart(castId, move, entry);
    return true;
  }

  /**
   * Interrupt current enemy move (e.g. when entering Weak/Stun).
   */
  interruptActiveCast(reason: string, callbacks: EnemyRunnerCallbacks): void {
    if (!this.activeCast) return;
    const prev = this.activeCast;
    this.activeCast = null;
    callbacks.onCastEnd(prev.castId, prev.move, reason);
  }

  /**
   * Advance enemy state machine by enemy Actor Clock 2 dt.
   */
  tick(
    actorDt: number,
    worldSec: number,
    isWeak: boolean,
    counterattack: MonsterCounterattackTracker,
    callbacks: EnemyRunnerCallbacks,
  ): void {
    if (actorDt <= 0) return;

    // 1. Advance move group cooldowns
    for (const [tag, rem] of this.groupCdRemaining.entries()) {
      const next = rem - actorDt;
      if (next <= 1e-7) this.groupCdRemaining.delete(tag);
      else this.groupCdRemaining.set(tag, next);
    }

    if (isWeak) {
      if (this.activeCast) {
        this.interruptActiveCast('interrupted_by_weak', callbacks);
      }
      return;
    }

    // 2. Trigger explicit enemyScript commands when idle (or due)
    while (
      this.explicitCursor < this.explicitQueue.length &&
      this.explicitQueue[this.explicitCursor]!.startWorldMs / 1000 <= worldSec + 1e-7
    ) {
      const req = this.explicitQueue[this.explicitCursor]!;
      this.explicitCursor += 1;
      const mv = this.movesByTag.get(req.skillTagId);
      if (mv) {
        if (this.activeCast) {
          this.interruptActiveCast(`replaced_by_${req.id}`, callbacks);
        }
        this.startMove(mv, counterattack, callbacks);
      }
    }

    // 3. Auto-attack fixed interval scheduler (30001 default 1.5s vs sc1 4.0s)
    if (!this.activeCast && this.enableAutoAttacks && worldSec >= this.nextAutoCastReadySec - 1e-7) {
      const mv = this.movesByTag.get(this.autoAttackMoveTagId);
      if (mv && !this.groupCdRemaining.has(mv.skillTagId)) {
        this.startMove(mv, counterattack, callbacks);
      }
    }

    // 4. Advance active move local time, warnings, hits, and horizon
    const cast = this.activeCast;
    if (!cast) return;

    cast.localTimeSec += actorDt;
    const fps = this.shard.fps || 60;
    const localFrame = Math.floor(cast.localTimeSec * fps + 1e-6);

    for (let i = 0; i < cast.state.warnings.length; i++) {
      const w = cast.state.warnings[i]!;
      const sf = w.startFrame ?? 0;
      const ef = w.endFrame ?? cast.state.horizon;
      if (!cast.warningStarted[i] && localFrame >= sf) {
        cast.warningStarted[i] = true;
        callbacks.onWarningStart({
          castId: cast.castId,
          skillTagId: cast.move.skillTagId,
          warningType: w.type,
          localFrame,
          endFrame: w.endFrame,
        });
      }
      if (cast.warningStarted[i] && !cast.warningEnded[i] && localFrame >= ef) {
        cast.warningEnded[i] = true;
        callbacks.onWarningEnd({
          castId: cast.castId,
          skillTagId: cast.move.skillTagId,
          warningType: w.type,
          localFrame,
          endFrame: w.endFrame,
        });
      }
    }

    for (let i = 0; i < cast.state.hits.length; i++) {
      const h = cast.state.hits[i]!;
      const sf = h.startFrame ?? 0;
      if (!cast.hitFired[i] && localFrame >= sf) {
        cast.hitFired[i] = true;
        callbacks.onHitContact({
          castId: cast.castId,
          skillTagId: cast.move.skillTagId,
          hitIndex: i,
          hit: h,
          localFrame,
        });
      }
    }

    // Dynamic poise / vulnerable tenacity window notifications (e.g. Scorpion Tail 31006)
    const tenSegs = cast.state.poise?.tenacity;
    if (tenSegs && callbacks.onPoiseWindowStart) {
      for (let i = 0; i < tenSegs.length; i++) {
        const seg = tenSegs[i]!;
        if (seg.vulnerable && !cast.vulnWindowFired[i] && localFrame >= seg.start) {
          cast.vulnWindowFired[i] = true;
          callbacks.onPoiseWindowStart({
            castId: cast.castId,
            skillTagId: cast.move.skillTagId,
            stateName: cast.state.state,
            localFrame,
            endFrame: seg.end,
            effectiveTenacity: seg.effective,
            delta: seg.delta,
            vulnerable: true,
          });
        }
      }
    }

    const horizon = cast.state.timeoutFrames[0] ?? cast.state.horizon;
    if (horizon > 0 && localFrame >= horizon) {
      const nextState = cast.move.states[cast.stateIndex + 1];
      if (nextState) {
        cast.stateIndex += 1;
        cast.state = nextState;
        cast.localTimeSec = 0;
        cast.warningStarted = nextState.warnings.map(() => false);
        cast.warningEnded = nextState.warnings.map(() => false);
        cast.hitFired = nextState.hits.map(() => false);
        cast.vulnWindowFired = (nextState.poise?.tenacity ?? []).map(() => false);
      } else {
        const finishedMove = cast.move;
        const finishedId = cast.castId;
        this.activeCast = null;
        this.nextAutoCastReadySec = worldSec + this.attackIntervalSec;
        callbacks.onCastEnd(finishedId, finishedMove, `timeout_F${horizon}`);
      }
    }
  }
}
