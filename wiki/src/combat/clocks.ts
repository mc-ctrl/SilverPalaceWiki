/**
 * Dual-clock simulation scheduler & TimeDilation curve evaluator (P0 + P4 complete).
 *
 * Verified engine architecture (SPTimeDilationComponent sub_9C21DBC / sub_9C22528,
 * SPCombatTimeManager sub_A3CB398, SPSTask_TimeDilation_UltimateSpec sub_A0E4B2C / sub_A0E4CE4):
 * - Clock 1 (SPCombatTimeManager): Global dilation excluding PauseFrame (4) and
 *   PauseFrame_NoHitReaction (10), multiplied by active UltimateSpec global stop factor.
 *   Drives Buff duration/DoT, Weak decay, and regulation clock.
 * - Clock 2 (Actor DeltaTime): Local actor dilation (mask 0x594 = {2, 4, 7, 8, 10}),
 *   first-active-wins across enum 0..10 (non-multiplicative), clamped [0, 1].
 *   Curve progress is normalized u = (worldSec - startWorldSec) / (endWorldSec - startWorldSec).
 *   Drives Skill Runtime (Phased + Sub-Stepping, MaxSubSteps=4) and Skill Cooldowns
 *   (which also skip ticking on their start frame).
 */

export const TIME_DILATION_TYPE = {
  None: 0,
  PauseGame: 1,
  AbsoluteTimeDilation: 2,
  GlobalBulletTime: 3,
  PauseFrame: 4,
  AllExceptPlayer: 5,
  AllExceptSpecifiedTargets: 6,
  ImmuneToTimeDilation: 7,
  SpecifiedTargets: 8,
  AllUnits: 9,
  PauseFrameNoHitReaction: 10,
  Max: 11,
} as const;

export type TimeDilationTypeValue = (typeof TIME_DILATION_TYPE)[keyof typeof TIME_DILATION_TYPE];

/** Local TimeDilation bitmask 0x594 = {2, 4, 7, 8, 10}. */
export const LOCAL_TIME_DILATION_MASK = 0x594;

/** Global types skipped during local actor scan {0, 5, 6, 9}. */
export const GLOBAL_ONLY_DILATION_TYPES: ReadonlySet<number> = new Set([
  TIME_DILATION_TYPE.None,
  TIME_DILATION_TYPE.AllExceptPlayer,
  TIME_DILATION_TYPE.AllExceptSpecifiedTargets,
  TIME_DILATION_TYPE.AllUnits,
]);

/** Types explicitly excluded from Clock 1 (SPCombatTimeManager: sub_A3CB398 v17 != 4 && v17 != 10). */
export const COMBAT_CLOCK_EXEMPT_TYPES: ReadonlySet<number> = new Set([
  TIME_DILATION_TYPE.PauseFrame,
  TIME_DILATION_TYPE.PauseFrameNoHitReaction,
]);

export const CLOCK_MODE = {
  EngineTick: 'engine_tick',
  Ideal60Hz: 'ideal_60hz',
} as const;

export type ClockMode = (typeof CLOCK_MODE)[keyof typeof CLOCK_MODE];
export type SupportedFps = 30 | 60 | 120;

export const SKILL_RUNTIME_DEFAULTS = {
  usePhasedTick: true,
  enableSubStepTick: true,
  maxSubSteps: 4,
  subStepThresholdSec: 0.033333,
  maxChainedTransitionsPerSubStep: 21,
  startTimeEpsilonSec: 0.0001,
  endTimeEpsilonSec: 1e-8,
} as const;

export interface FloatCurveKey {
  readonly t: number;
  readonly v: number;
  readonly m: 'linear' | 'cubic' | 'constant';
  readonly at: number;
  readonly lt: number;
}

export interface TimeDilationEntry {
  readonly type: TimeDilationTypeValue;
  readonly startWorldSec: number;
  readonly endWorldSec: number;
  readonly constantFactor: number;
  readonly curve: readonly FloatCurveKey[] | null;
}

/**
 * UE FloatCurve evaluation (Constant / Linear / Cubic Hermite), clamped to [0, 1].
 * Note: Per sub_9C22528 and sub_A0E4CE4, TimeDilation curves are evaluated at
 * normalized progress u = (t - start) / (end - start) in [0, 1].
 */
export function evalTimeDilationCurve(
  keys: readonly FloatCurveKey[],
  sampleX: number,
): number {
  if (keys.length === 0) return 1.0;
  const first = keys[0]!;
  if (keys.length === 1 || sampleX <= first.t) {
    return clamp01(first.v);
  }
  const last = keys[keys.length - 1]!;
  if (sampleX >= last.t) {
    return clamp01(last.v);
  }

  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i]!;
    const k1 = keys[i + 1]!;
    if (sampleX >= k0.t && sampleX <= k1.t) {
      const span = k1.t - k0.t;
      if (span <= 1e-9 || k0.m === 'constant') {
        return clamp01(k0.v);
      }
      const alpha = (sampleX - k0.t) / span;
      if (k0.m === 'linear') {
        return clamp01(k0.v + (k1.v - k0.v) * alpha);
      }
      // Cubic Hermite spline matching UE FRichCurve::Eval
      const a2 = alpha * alpha;
      const a3 = a2 * alpha;
      const h00 = 2 * a3 - 3 * a2 + 1;
      const h10 = a3 - 2 * a2 + alpha;
      const h01 = -2 * a3 + 3 * a2;
      const h11 = a3 - a2;
      const val = h00 * k0.v + h10 * span * k0.lt + h01 * k1.v + h11 * span * k1.at;
      return clamp01(val);
    }
  }
  return clamp01(last.v);
}

function clamp01(v: number): number {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

function evalEntryRate(
  ent: {
    readonly startWorldSec: number;
    readonly endWorldSec: number;
    readonly constantFactor: number;
    readonly curve: readonly FloatCurveKey[] | null;
  },
  worldSec: number,
): number {
  if (!ent.curve) return ent.constantFactor;
  const span = ent.endWorldSec - ent.startWorldSec;
  const progress = span > 1e-9 ? clamp01((worldSec - ent.startWorldSec) / span) : 1.0;
  return evalTimeDilationCurve(ent.curve, progress);
}

export function isLocalTimeDilationAllowed(type: number): boolean {
  if (type < 0 || type >= TIME_DILATION_TYPE.Max) return false;
  return ((1 << type) & LOCAL_TIME_DILATION_MASK) !== 0;
}

const NO_DILATION_RESULT: {
  readonly rate: number;
  readonly winningType: TimeDilationTypeValue;
} = Object.freeze({
  rate: 1.0,
  winningType: TIME_DILATION_TYPE.None,
});

/**
 * Per-actor TimeDilation tracker:
 * - Accepts only mask 0x594 types ({2, 4, 7, 8, 10}).
 * - Same type overwrites (last-writer-wins; no stacking/extending).
 * - First active non-expired enum wins (non-multiplicative).
 * - Curves sample normalized progress (worldSec - start) / (end - start) per sub_9C22528.
 */
interface MutableLocalDilationSlot {
  active: boolean;
  type: TimeDilationTypeValue;
  startWorldSec: number;
  endWorldSec: number;
  constantFactor: number;
  curve: readonly FloatCurveKey[] | null;
}

export class LocalTimeDilationTracker {
  private readonly slots: (MutableLocalDilationSlot | undefined)[] = new Array<
    MutableLocalDilationSlot | undefined
  >(TIME_DILATION_TYPE.Max);
  private activeCount: number = 0;
  private readonly evalOut: { rate: number; winningType: TimeDilationTypeValue } = {
    rate: 1.0,
    winningType: TIME_DILATION_TYPE.None,
  };
  readonly evalRateF64: Float64Array = new Float64Array([1.0]);
  evalWinningType: TimeDilationTypeValue = TIME_DILATION_TYPE.None;

  hasActive(): boolean {
    return this.activeCount > 0;
  }

  apply(
    type: TimeDilationTypeValue,
    worldSec: number,
    durationSec: number,
    factorOrCurve: number | readonly FloatCurveKey[],
  ): boolean {
    if (!isLocalTimeDilationAllowed(type)) return false;
    if (!Number.isFinite(durationSec) || durationSec <= 0) return false;
    let slot = this.slots[type];
    const isNum = typeof factorOrCurve === 'number';
    if (slot === undefined) {
      slot = {
        active: true,
        type,
        startWorldSec: worldSec,
        endWorldSec: worldSec + durationSec,
        constantFactor: isNum ? clamp01(factorOrCurve) : 1.0,
        curve: isNum ? null : factorOrCurve,
      };
      this.slots[type] = slot;
      this.activeCount += 1;
    } else {
      if (!slot.active) {
        slot.active = true;
        this.activeCount += 1;
      }
      slot.startWorldSec = worldSec;
      slot.endWorldSec = worldSec + durationSec;
      slot.constantFactor = isNum ? clamp01(factorOrCurve) : 1.0;
      slot.curve = isNum ? null : factorOrCurve;
    }
    return true;
  }

  remove(type: TimeDilationTypeValue): void {
    const slot = this.slots[type];
    if (slot !== undefined && slot.active) {
      slot.active = false;
      this.activeCount -= 1;
    }
  }

  pruneExpired(worldSec: number): void {
    if (this.activeCount === 0) return;
    for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) {
      const ent = this.slots[t];
      if (ent !== undefined && ent.active && worldSec >= ent.endWorldSec - 1e-9) {
        ent.active = false;
        this.activeCount -= 1;
      }
    }
  }

  /**
   * Scan enum 0..10 in priority order, returning the FIRST active non-expired entry's rate.
   */
  evaluate(worldSec: number): { readonly rate: number; readonly winningType: TimeDilationTypeValue } {
    this.evaluateFast(worldSec);
    if (this.evalWinningType === TIME_DILATION_TYPE.None) return NO_DILATION_RESULT;
    this.evalOut.rate = this.evalRateF64[0]!;
    this.evalOut.winningType = this.evalWinningType;
    return this.evalOut;
  }

  /** Zero-HeapNumber evaluation writing into `evalRateF64[0]` & `evalWinningType`. */
  evaluateFast(worldSec: number): void {
    if (this.activeCount === 0) {
      this.evalRateF64[0] = 1.0;
      this.evalWinningType = TIME_DILATION_TYPE.None;
      return;
    }
    this.pruneExpired(worldSec);
    if (this.activeCount === 0) {
      this.evalRateF64[0] = 1.0;
      this.evalWinningType = TIME_DILATION_TYPE.None;
      return;
    }
    for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) {
      const ent = this.slots[t];
      if (ent === undefined || !ent.active) continue;
      if (worldSec < ent.startWorldSec - 1e-9 || worldSec >= ent.endWorldSec - 1e-9) continue;
      this.evalRateF64[0] = clamp01(evalEntryRate(ent, worldSec));
      this.evalWinningType = ent.type;
      return;
    }
    this.evalRateF64[0] = 1.0;
    this.evalWinningType = TIME_DILATION_TYPE.None;
  }

  evaluateFastFromF64(buf: Float64Array, index: number): void {
    this.evaluateFast(buf[index]!);
  }

  clear(): void {
    if (this.activeCount === 0) return;
    for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) {
      const ent = this.slots[t];
      if (ent !== undefined) ent.active = false;
    }
    this.activeCount = 0;
  }
}

export interface SubStepPlan {
  readonly count: number;
  readonly subStepDt: number;
}

/**
 * Exact Phased Skill Runtime sub-stepping calculation:
 *   N = clamp(ceil(max(dt, 0) / 0.033333f), 1, clamp(MaxSubSteps, 1, 8))
 * At 60 FPS -> 1 substep; at 30 FPS -> 2 substeps (~60 Hz); at 15 FPS -> 3 substeps.
 */
export function computeSkillSubSteps(
  actorDt: number,
  maxSubSteps: number = SKILL_RUNTIME_DEFAULTS.maxSubSteps,
): SubStepPlan {
  const safeDt = Math.max(actorDt, 0);
  const clampedMax = Math.min(8, Math.max(1, Math.trunc(maxSubSteps)));
  const rawSteps = safeDt > 0 ? Math.ceil(safeDt / SKILL_RUNTIME_DEFAULTS.subStepThresholdSec) : 1;
  const count = Math.min(clampedMax, Math.max(1, rawSteps));
  return {
    count,
    subStepDt: safeDt / count,
  };
}

/**
 * Skill cooldowns skip decrementing on the exact frame they were started (sub_9BC0D68).
 */
export function shouldTickCooldown(cdStartFrame: number, currentFrameCounter: number): boolean {
  return cdStartFrame !== currentFrameCounter;
}

export interface GlobalTimeDilationEntry {
  readonly type: TimeDilationTypeValue;
  readonly startWorldSec: number;
  readonly endWorldSec: number;
  readonly constantFactor: number;
  readonly curve: readonly FloatCurveKey[] | null;
  readonly exemptActorIds: ReadonlySet<string> | null;
}

export interface UltimateSpecHandle {
  readonly handleId: string;
  readonly casterActorId: string;
  factor: number;
}

export interface FrameStepDeltas {
  readonly frameCounter: number;
  readonly worldSec: number;
  readonly worldDt: number;
  /** Clock 1: SPCombatTimeManager (immune to PauseFrame 4 & PauseFrame_NoHitReaction 10). */
  readonly combatDt: number;
  readonly globalRate: number;
  readonly winningGlobalType: TimeDilationTypeValue;
  readonly ultimateSpecFactor: number;
  /** Clock 2: Per-actor dilated dt (subject to local PauseFrame & global dilation). */
  readonly actorDtById: Readonly<Record<string, number>>;
}

export interface MutableFrameStepDeltas {
  frameCounter: number;
  worldSec: number;
  worldDt: number;
  combatDt: number;
  globalRate: number;
  winningGlobalType: TimeDilationTypeValue;
  ultimateSpecFactor: number;
  /** True when all actors share exact `worldDt` (no active local, global, or ult dilation). */
  uniformWorldDt: boolean;
  /** Parallel numeric dt list indexed by `actorIds` position (avoids string-keyed dict lookups). */
  actorDtList: number[];
  actorDtById: Record<string, number>;
}

/**
 * Zero-HeapNumber typed-array frame buffer used by the hot runtime loop.
 * `f64` layout: [0]=worldSec, [1]=worldDt, [2]=combatDt, [3]=globalRate, [4]=ultimateSpecFactor.
 */
export interface FastFrameStepBuffer {
  frameCounter: number;
  winningGlobalType: TimeDilationTypeValue;
  uniformWorldDt: boolean;
  readonly f64: Float64Array;
  actorDtF64: Float64Array;
}

export function createFastFrameStepBuffer(actorCount: number): FastFrameStepBuffer {
  return {
    frameCounter: 0,
    winningGlobalType: TIME_DILATION_TYPE.None,
    uniformWorldDt: true,
    f64: new Float64Array(5),
    actorDtF64: new Float64Array(Math.max(1, actorCount)),
  };
}

export interface DualClockConfig {
  readonly mode: ClockMode;
  readonly fps: SupportedFps;
  readonly maxSubSteps?: number;
  readonly playerActorIds?: readonly string[];
}

const NO_GLOBAL_DILATION: {
  readonly rate: number;
  readonly winningType: TimeDilationTypeValue;
  readonly entry: GlobalTimeDilationEntry | null;
} = { rate: 1.0, winningType: TIME_DILATION_TYPE.None, entry: null };

export class DualClockBus {
  readonly mode: ClockMode;
  readonly fps: SupportedFps;
  readonly maxSubSteps: number;
  private readonly fixedWorldDt: number;

  private frame: number = 0;
  private readonly timeF64: Float64Array = new Float64Array(1);
  private readonly playerActorIds: Set<string>;
  private readonly globalSlots: (GlobalTimeDilationEntry | undefined)[] = new Array<
    GlobalTimeDilationEntry | undefined
  >(TIME_DILATION_TYPE.Max);
  private globalCount: number = 0;
  private activeLocalTrackerCount: number = 0;
  private readonly globalOut: {
    rate: number;
    winningType: TimeDilationTypeValue;
    entry: GlobalTimeDilationEntry | null;
  } = { rate: 1.0, winningType: TIME_DILATION_TYPE.None, entry: null };
  private readonly actorTrackers: Map<string, LocalTimeDilationTracker> = new Map();
  private readonly actorTrackerList: LocalTimeDilationTracker[] = [];
  private cachedActorIdsRef: readonly string[] | null = null;
  private cachedTrackersByIdx: (LocalTimeDilationTracker | undefined)[] = [];
  private readonly ultimateSpecHandles: Map<string, UltimateSpecHandle> = new Map();
  private readonly ultimateSpecList: UltimateSpecHandle[] = [];

  constructor(config: DualClockConfig) {
    this.mode = config.mode;
    this.fps = config.mode === CLOCK_MODE.Ideal60Hz ? 60 : config.fps;
    this.fixedWorldDt = 1 / this.fps;
    this.maxSubSteps = config.maxSubSteps ?? SKILL_RUNTIME_DEFAULTS.maxSubSteps;
    this.playerActorIds = new Set(config.playerActorIds ?? []);
  }

  get frameCounter(): number {
    return this.frame;
  }

  reset(): void {
    this.frame = 0;
    this.timeF64[0] = 0;
    if (this.globalCount > 0) {
      for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) this.globalSlots[t] = undefined;
      this.globalCount = 0;
    }
    for (let i = 0; i < this.actorTrackerList.length; i++) {
      this.actorTrackerList[i]!.clear();
    }
    this.activeLocalTrackerCount = 0;
    this.ultimateSpecHandles.clear();
    this.ultimateSpecList.length = 0;
  }

  get worldSec(): number {
    return this.timeF64[0]!;
  }

  registerPlayerActorIds(ids: readonly string[]): void {
    for (let i = 0; i < ids.length; i++) this.playerActorIds.add(ids[i]!);
  }

  getActorTracker(actorId: string): LocalTimeDilationTracker {
    let tracker = this.actorTrackers.get(actorId);
    if (!tracker) {
      tracker = new LocalTimeDilationTracker();
      this.actorTrackers.set(actorId, tracker);
      this.actorTrackerList.push(tracker);
      this.cachedActorIdsRef = null;
    }
    return tracker;
  }

  /**
   * Apply a global time dilation entry (supports PauseGame 1, GlobalBulletTime 3,
   * AllExceptPlayer 5, AllExceptSpecifiedTargets 6, AllUnits 9; same type overwrites).
   */
  applyGlobalDilation(
    type: TimeDilationTypeValue,
    durationSec: number,
    factorOrCurve: number | readonly FloatCurveKey[],
    exemptActorIds?: readonly string[],
  ): void {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    if (this.globalSlots[type] === undefined) this.globalCount += 1;
    const nowSec = this.timeF64[0]!;
    this.globalSlots[type] = {
      type,
      startWorldSec: nowSec,
      endWorldSec: nowSec + durationSec,
      constantFactor: typeof factorOrCurve === 'number' ? clamp01(factorOrCurve) : 1.0,
      curve: typeof factorOrCurve === 'number' ? null : factorOrCurve,
      exemptActorIds: exemptActorIds && exemptActorIds.length > 0 ? new Set(exemptActorIds) : null,
    };
  }

  clearGlobalDilation(type: TimeDilationTypeValue): void {
    if (this.globalSlots[type] !== undefined) {
      this.globalSlots[type] = undefined;
      this.globalCount -= 1;
    }
  }

  /**
   * Apply a local per-actor time dilation (mask 0x594: 2, 4, 7, 8, 10).
   */
  applyActorDilation(
    actorId: string,
    type: TimeDilationTypeValue,
    durationSec: number,
    factorOrCurve: number | readonly FloatCurveKey[],
  ): boolean {
    const tracker = this.getActorTracker(actorId);
    const wasActive = tracker.hasActive();
    const applied = tracker.apply(type, this.timeF64[0]!, durationSec, factorOrCurve);
    if (!wasActive && tracker.hasActive()) {
      this.activeLocalTrackerCount += 1;
    }
    return applied;
  }

  applyActorHitStop(
    actorId: string,
    durationSec: number,
    factorOrCurve: number | readonly FloatCurveKey[],
    type: TimeDilationTypeValue = TIME_DILATION_TYPE.PauseFrame,
  ): boolean {
    return this.applyActorDilation(actorId, type, durationSec, factorOrCurve);
  }

  /**
   * Set/update an active ANConfigTimeDilation_UltimateSpec time-stop channel
   * (sub_A0E4B2C / sub_AA076AC -> sub_AA07218 -> sub_A3CB398).
   * Slows Clock 1 (SPCombatTimeManager) & non-caster actors while caster runs unaffected.
   */
  setUltimateSpec(handleId: string, casterActorId: string, factor: number): void {
    const existing = this.ultimateSpecHandles.get(handleId);
    const clamped = clamp01(factor);
    if (existing) {
      if (existing.factor !== clamped) existing.factor = clamped;
      return;
    }
    const handle: UltimateSpecHandle = {
      handleId,
      casterActorId,
      factor: clamped,
    };
    this.ultimateSpecHandles.set(handleId, handle);
    this.ultimateSpecList.push(handle);
  }

  clearUltimateSpec(handleId: string): void {
    const existing = this.ultimateSpecHandles.get(handleId);
    if (!existing) return;
    this.ultimateSpecHandles.delete(handleId);
    const idx = this.ultimateSpecList.indexOf(existing);
    if (idx >= 0) {
      const last = this.ultimateSpecList.pop()!;
      if (idx < this.ultimateSpecList.length) {
        this.ultimateSpecList[idx] = last;
      }
    }
  }

  private evaluateActiveGlobal(worldSec: number): {
    readonly rate: number;
    readonly winningType: TimeDilationTypeValue;
    readonly entry: GlobalTimeDilationEntry | null;
  } {
    if (this.globalCount === 0) {
      return NO_GLOBAL_DILATION;
    }
    for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) {
      const ent = this.globalSlots[t];
      if (ent !== undefined && worldSec >= ent.endWorldSec - 1e-9) {
        this.globalSlots[t] = undefined;
        this.globalCount -= 1;
      }
    }
    if (this.globalCount === 0) {
      return NO_GLOBAL_DILATION;
    }
    for (let t = 0; t < TIME_DILATION_TYPE.Max; t++) {
      // Clock 1 & global scan explicitly exclude PauseFrame (4) and PauseFrame_NoHitReaction (10)
      if (t === TIME_DILATION_TYPE.PauseFrame || t === TIME_DILATION_TYPE.PauseFrameNoHitReaction) {
        continue;
      }
      const ent = this.globalSlots[t];
      if (ent === undefined || worldSec < ent.startWorldSec - 1e-9 || worldSec >= ent.endWorldSec - 1e-9) {
        continue;
      }
      this.globalOut.rate = clamp01(evalEntryRate(ent, worldSec));
      this.globalOut.winningType = ent.type;
      this.globalOut.entry = ent;
      return this.globalOut;
    }
    return NO_GLOBAL_DILATION;
  }

  private evaluateUltimateSpec(forActorId?: string): number {
    const n = this.ultimateSpecList.length;
    if (n === 0) return 1.0;
    let minFactor = 1.0;
    for (let i = 0; i < n; i++) {
      const h = this.ultimateSpecList[i]!;
      if (forActorId !== undefined && h.casterActorId === forActorId) {
        continue;
      }
      if (h.factor < minFactor) minFactor = h.factor;
    }
    return minFactor;
  }

  private globalRateForActor(
    actorId: string,
    globalRes: {
      readonly rate: number;
      readonly winningType: TimeDilationTypeValue;
      readonly entry: GlobalTimeDilationEntry | null;
    },
  ): number {
    if (!globalRes.entry) return 1.0;
    if (
      globalRes.winningType === TIME_DILATION_TYPE.AllExceptPlayer &&
      this.playerActorIds.has(actorId)
    ) {
      return 1.0;
    }
    if (
      globalRes.winningType === TIME_DILATION_TYPE.AllExceptSpecifiedTargets &&
      globalRes.entry.exemptActorIds?.has(actorId)
    ) {
      return 1.0;
    }
    return globalRes.rate;
  }

  /**
   * Zero-HeapNumber fast frame step writing all floating-point outputs into Float64Arrays.
   * Semantically 100% bit-identical to `stepFrameInto` / `stepFrame`.
   */
  stepFrameFast(actorIds: readonly string[], out: FastFrameStepBuffer): void {
    const worldDt = this.fixedWorldDt;
    const sampleTime = this.timeF64[0]!;
    const f64 = out.f64;

    if (
      this.activeLocalTrackerCount === 0 &&
      this.globalCount === 0 &&
      this.ultimateSpecList.length === 0
    ) {
      const nextFrame = this.frame + 1;
      const nextWorldSec = sampleTime + worldDt;
      this.frame = nextFrame;
      this.timeF64[0] = nextWorldSec;
      out.frameCounter = nextFrame;
      out.winningGlobalType = TIME_DILATION_TYPE.None;
      out.uniformWorldDt = true;
      f64[0] = nextWorldSec;
      f64[1] = worldDt;
      f64[2] = worldDt;
      f64[3] = 1;
      f64[4] = 1;
      return;
    }

    const hasGlobalSlots = this.globalCount > 0;
    const hasUlt = this.ultimateSpecList.length > 0;
    const hasLocal = this.activeLocalTrackerCount > 0;

    const globalRes = hasGlobalSlots ? this.evaluateActiveGlobal(sampleTime) : NO_GLOBAL_DILATION;
    const ultCombatFactor = hasUlt ? this.evaluateUltimateSpec(undefined) : 1.0;
    const combatRate = clamp01(globalRes.rate * ultCombatFactor);
    const combatDt = worldDt * combatRate;

    const nActors = actorIds.length;
    if (out.actorDtF64.length < nActors) {
      out.actorDtF64 = new Float64Array(nActors);
    }
    const dtF64 = out.actorDtF64;
    const hasGlobal = globalRes.entry !== null;

    if (!hasLocal && !hasGlobal && !hasUlt) {
      out.uniformWorldDt = true;
    } else if (!hasLocal && !hasGlobal && this.ultimateSpecList.length === 1) {
      out.uniformWorldDt = false;
      const ult = this.ultimateSpecList[0]!;
      const casterId = ult.casterActorId;
      const otherDt = worldDt * ult.factor;
      for (let i = 0; i < nActors; i++) {
        dtF64[i] = actorIds[i] === casterId ? worldDt : otherDt;
      }
    } else {
      out.uniformWorldDt = false;
      let trackersByIdx = this.cachedTrackersByIdx;
      if (hasLocal && this.cachedActorIdsRef !== actorIds) {
        if (trackersByIdx.length !== nActors) {
          trackersByIdx = new Array<LocalTimeDilationTracker | undefined>(nActors);
          this.cachedTrackersByIdx = trackersByIdx;
        }
        for (let i = 0; i < nActors; i++) {
          trackersByIdx[i] = this.actorTrackers.get(actorIds[i]!);
        }
        this.cachedActorIdsRef = actorIds;
      }
      for (let i = 0; i < nActors; i++) {
        const actorId = actorIds[i]!;
        let localRate = 1.0;
        let localWin: TimeDilationTypeValue = TIME_DILATION_TYPE.None;
        if (hasLocal) {
          const tracker = trackersByIdx[i];
          if (tracker !== undefined && tracker.hasActive()) {
            tracker.evaluateFast(sampleTime);
            localRate = tracker.evalRateF64[0]!;
            localWin = tracker.evalWinningType;
          }
        }

        let effectiveRate: number;
        if (localWin === TIME_DILATION_TYPE.ImmuneToTimeDilation) {
          effectiveRate = 1.0;
        } else if (localWin === TIME_DILATION_TYPE.AbsoluteTimeDilation) {
          effectiveRate = localRate;
        } else {
          const gRate = hasGlobal ? this.globalRateForActor(actorId, globalRes) : 1.0;
          const uRate = hasUlt ? this.evaluateUltimateSpec(actorId) : 1.0;
          effectiveRate = clamp01(localRate * gRate * uRate);
        }
        dtF64[i] = worldDt * effectiveRate;
      }
      if (hasLocal) {
        let remainingActive = 0;
        const trackers = this.actorTrackerList;
        for (let i = 0; i < trackers.length; i++) {
          if (trackers[i]!.hasActive()) remainingActive += 1;
        }
        this.activeLocalTrackerCount = remainingActive;
      }
    }

    const nextFrame = this.frame + 1;
    const nextWorldSec = sampleTime + worldDt;
    this.frame = nextFrame;
    this.timeF64[0] = nextWorldSec;
    out.frameCounter = nextFrame;
    out.winningGlobalType = globalRes.winningType;
    f64[0] = nextWorldSec;
    f64[1] = worldDt;
    f64[2] = combatDt;
    f64[3] = globalRes.rate;
    f64[4] = ultCombatFactor;
  }

  private readonly compatStepBuf: FastFrameStepBuffer = createFastFrameStepBuffer(8);

  stepFrameInto(actorIds: readonly string[], out: MutableFrameStepDeltas): void {
    const buf = this.compatStepBuf;
    this.stepFrameFast(actorIds, buf);
    const f64 = buf.f64;
    out.frameCounter = buf.frameCounter;
    out.worldSec = f64[0]!;
    out.worldDt = f64[1]!;
    out.combatDt = f64[2]!;
    out.globalRate = f64[3]!;
    out.winningGlobalType = buf.winningGlobalType;
    out.ultimateSpecFactor = f64[4]!;
    out.uniformWorldDt = buf.uniformWorldDt;
    if (!buf.uniformWorldDt) {
      const dtMap = out.actorDtById;
      const dtList = out.actorDtList;
      const dtF64 = buf.actorDtF64;
      if (dtList.length !== actorIds.length) {
        dtList.length = actorIds.length;
      }
      for (let i = 0; i < actorIds.length; i++) {
        const aDt = dtF64[i]!;
        dtList[i] = aDt;
        dtMap[actorIds[i]!] = aDt;
      }
    }
  }

  stepFrame(actorIds: readonly string[]): FrameStepDeltas {
    const out: MutableFrameStepDeltas = {
      frameCounter: 0,
      worldSec: 0,
      worldDt: 0,
      combatDt: 0,
      globalRate: 1,
      winningGlobalType: TIME_DILATION_TYPE.None,
      ultimateSpecFactor: 1,
      uniformWorldDt: true,
      actorDtList: [],
      actorDtById: {},
    };
    this.stepFrameInto(actorIds, out);
    if (out.uniformWorldDt) {
      for (let i = 0; i < actorIds.length; i++) {
        out.actorDtById[actorIds[i]!] = out.worldDt;
      }
    }
    return out;
  }
}
