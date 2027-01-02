/**
 * Multiplayer Mixed Resonance Gauge, Weighted Snapshot, Cross-Target Devour &
 * R05 Overflow Attribution Ledger (M3c).
 *
 * Implements verified Release 1.0 formulas (TheoryCrafting PART 03 & elementstateinfo.json):
 * - Compound resonance efficiency curve: effMult = trunc4(1.015^(eff / 0.015))
 * - Single-hit gauge injection with Pursuit/TrueDamage-only stun accumulation rate
 * - Per-target, per-element FIFO contribution queue & exact weighted attribute snapshot
 * - Multi-threshold single-hit trigger loop + overflow carryover
 * - Explicit R05 [Runtime-Pending] overflow/trigger attribution switch:
 *     - 'trigger_owner' (default): triggering hit actor owns proc attribution & overflow slice
 *     - 'top_contributor': round's highest contributor owns proc attribution & overflow slice
 * - All 7 elemental resonance effects (Fire, Ice, Thunder, Gravity, Radiation, Silver, BlackIron)
 *   including cross-target gauge devour (+1% scale per 200 absorbed gauge) for Gravity/Radiation/Silver
 *   and Thunder Overload reactive procs on Clock 1.
 */

import { DAMAGE_ROUTE, normalizeDamageRoute, roundHalfUp4, trunc4, type DamageRoute } from './damage.ts';

export const RESONANCE_ELEMENTS = [
  'Fire',
  'Ice',
  'Thunder',
  'Gravity',
  'Radiation',
  'Silver',
  'BlackIron',
] as const;

export type ResonanceElement = (typeof RESONANCE_ELEMENTS)[number];

const RESONANCE_ELEMENT_SET: ReadonlySet<string> = new Set(RESONANCE_ELEMENTS);

export const RESONANCE_OVERFLOW_POLICY = {
  TriggerOwner: 'trigger_owner',
  TopContributor: 'top_contributor',
} as const;

export type ResonanceOverflowPolicy =
  (typeof RESONANCE_OVERFLOW_POLICY)[keyof typeof RESONANCE_OVERFLOW_POLICY];

export interface ResonanceContributionSnapshot {
  readonly actorId: string;
  readonly attackerLevel: number;
  readonly atk: number;
  /** Tier 2 damage add ratio (all-dmg + element-dmg; excludes skill-type bonuses). */
  readonly dmgAddRatio: number;
  /** Tier 3 damage deepen ratio (global + element deepen). */
  readonly deepenAddRatio: number;
  /** Element resistance penetration ratio (e.g. ATK_Fire_Spec). */
  readonly elemPenRatio: number;
  /** Resonance resistance penetration ratio (ATK_ElementDamage_Spec). */
  readonly resPenRatio: number;
  /** Tier 4 final damage add ratio (includes single-hit snapshot overrides). */
  readonly finalDmgAddRatio: number;
  /** Tier 4 flat final damage add (ATK_FinalDamage_Add_Value, part of 65-attr whitelist). */
  readonly finalFlatAdd?: number;
  /** Resonance crit rate in basis points (ATK_Abn_CriticalChance). */
  readonly resCritRateBp: number;
  /** Resonance crit multiplier / amplitude in basis points (ATK_Abn_CriticalDamage). */
  readonly resCritAmpBp: number;
}

export interface BlendedResonanceSnapshot {
  readonly attackerLevel: number;
  readonly atk: number;
  readonly dmgAddRatio: number;
  readonly deepenAddRatio: number;
  readonly elemPenRatio: number;
  readonly resPenRatio: number;
  readonly finalDmgAddRatio: number;
  readonly finalFlatAdd: number;
  readonly resCritRateBp: number;
  readonly resCritAmpBp: number;
}

export interface ResonanceProcRecord {
  readonly procId: number;
  readonly targetId: string;
  readonly element: ResonanceElement;
  readonly combatMs: number;
  readonly worldMs: number;
  readonly threshold: number;
  readonly overflowPolicy: ResonanceOverflowPolicy;
  readonly triggerActorId: string;
  readonly topContributorId: string;
  readonly ownerId: string;
  readonly consumedByActor: Readonly<Record<string, number>>;
  readonly sharesByActor: Readonly<Record<string, number>>;
  readonly devouredGauge: number;
  readonly devourScaleAdd: number;
  readonly overflowCarryoverAmount: number;
  readonly overflowCarryoverOwnerId: string | null;
  readonly blended: BlendedResonanceSnapshot;
  strikeCount: number;
  critProcs: number;
  totalDamageRaw: number;
  totalPopupDamage: number;
}

export interface ResonanceTargetGaugeState {
  readonly targetId: string;
  readonly threshold: number;
  readonly gauges: Readonly<
    Record<
      string,
      {
        readonly current: number;
        readonly threshold: number;
        readonly ratio: number;
        readonly contributors: Readonly<Record<string, number>>;
      }
    >
  >;
}

export interface ResonanceLedgerSummary {
  readonly overflowPolicy: ResonanceOverflowPolicy;
  /** B06: [Runtime-Pending] BlackIron 4570 tick route calibration policy. */
  readonly blackIronTickRoutePolicy: 'table_default' | 'dot_override';
  /** B06: Uniform 7-element resonance scale precision policy. */
  readonly scaleRounding: 'round4' | 'raw';
  readonly runtimePendingTag: '[Runtime-Pending]';
  readonly totalProcs: number;
  readonly totalStrikes: number;
  readonly totalResonanceCrits: number;
  readonly totalResonanceRawDamage: number;
  readonly totalResonancePopupDamage: number;
  readonly procsByElement: Readonly<Record<string, number>>;
  readonly procsByOwner: Readonly<Record<string, number>>;
  readonly procs: readonly ResonanceProcRecord[];
  readonly remainingGauges: readonly ResonanceTargetGaugeState[];
}

export interface ResonanceAttackBinding {
  readonly route?: string;
  readonly scaleByLevel?: readonly number[];
}

export interface ResonanceElementBinding {
  readonly attackIds: readonly number[];
  readonly devourPerDmgPct: number;
  readonly devourPerRangePct: number;
}

export interface ResonanceLedgerConfig {
  readonly elements?: Readonly<Record<string, ResonanceElementBinding>>;
  readonly attacks?: Readonly<Record<string, ResonanceAttackBinding>>;
  readonly blackIronTickRoutePolicy?: 'table_default' | 'dot_override';
  readonly scaleRounding?: 'round4' | 'raw';
  readonly collectProcHistory?: boolean;
}

export interface ScheduledResonanceStrike {
  procId: number;
  primaryTargetId: string;
  targetMode: 'primary' | 'other_targets' | 'all_targets';
  element: ResonanceElement;
  ownerId: string;
  attackId: number;
  route: DamageRoute;
  baseScale: number;
  fireAtCombatSec: number;
  blended: BlendedResonanceSnapshot;
  label: string;
  isOverload?: boolean;
}

interface QueueEntry {
  amount: number;
  snapshot: ResonanceContributionSnapshot;
}

interface ElementGaugeChannel {
  total: number;
  entries: QueueEntry[];
}

interface ThunderOverloadState {
  readonly procId: number;
  readonly targetId: string;
  readonly ownerId: string;
  readonly blended: BlendedResonanceSnapshot;
  readonly expireAtCombatSec: number;
  remainingProcs: number;
}

interface TargetChannelBucket {
  readonly targetId: string;
  readonly threshold: number;
  alive: boolean;
  readonly channels: Map<ResonanceElement, ElementGaugeChannel>;
  overload: ThunderOverloadState | null;
}

/**
 * Fallback table-faithful bindings matching elementstateinfo.json + damageinfo.json
 * when ResonanceLedgerManager is instantiated standalone without a loaded pack.
 * When a pack is provided, core.resonance.elements and core.attacks are the single source of truth.
 */
const DEFAULT_RESONANCE_ATTACKS: Readonly<Record<number, { readonly scale: number; readonly route: DamageRoute }>> = {
  4542: { scale: 3.9, route: DAMAGE_ROUTE.ResonanceInstant },
  4551: { scale: 0.9753, route: DAMAGE_ROUTE.ResonanceInstant },
  4554: { scale: 0.46816, route: DAMAGE_ROUTE.ResonanceInstant },
  4566: { scale: 0.936315, route: DAMAGE_ROUTE.ResonanceInstant },
  4561: { scale: 1.87263, route: DAMAGE_ROUTE.ResonanceInstant },
  4564: { scale: 1.4044725, route: DAMAGE_ROUTE.ResonanceInstant },
  4559: { scale: 0.936315, route: DAMAGE_ROUTE.ResonanceInstant },
  4556: { scale: 1.560525, route: DAMAGE_ROUTE.ResonanceInstant },
  4557: { scale: 1.560525, route: DAMAGE_ROUTE.ResonanceInstant },
  4570: { scale: 0.62421, route: DAMAGE_ROUTE.ResonanceInstant },
  4571: { scale: 4.36947, route: DAMAGE_ROUTE.ResonanceInstant },
};

const DEVOUR_ELEMENTS: ReadonlySet<ResonanceElement> = new Set([
  'Gravity',
  'Radiation',
  'Silver',
]);

const EMPTY_RESONANCE_PROCS: readonly ResonanceProcCallbackContext[] = Object.freeze([]);

/**
 * Check whether an attack element string is one of the 7 resonance elements.
 */
export function isResonanceElement(raw: string | null | undefined): raw is ResonanceElement {
  return typeof raw === 'string' && RESONANCE_ELEMENT_SET.has(raw);
}

/**
 * Compound resonance efficiency multiplier (TheoryCrafting PART 03 §3.1):
 *   effMult = trunc4(1.015^(effRatio / 0.015))
 * Example: effBp = 2400 (24%) -> 1.015^16 = 1.2689855... -> 1.2690 (rounded? Wait: 1.015^16 = 1.2689855476)
 * Using roundHalfUp4 gives 1.2690 at 24% and 1.1605 at 15%, matching the guide examples exactly!
 */
export function computeResonanceEfficiencyMult(effBp: number): number {
  if (!Number.isFinite(effBp) || effBp === 0) return 1.0;
  const effRatio = effBp / 10_000;
  const raw = Math.pow(1.015, effRatio / 0.015);
  return roundHalfUp4(raw);
}

/**
 * Exact single-hit elemental gauge gain (TheoryCrafting PART 03 §3.1):
 *   - Only Normal, Pursuit, and TrueDamage inject gauge (DoT & Resonance never inject).
 *   - Target stun accumulation rate (e.g. 1.50x) applies ONLY to Pursuit / TrueDamage, NEVER Normal!
 */
export function computeResonanceGainFast(
  route: DamageRoute,
  baseElementGain: number,
  attackerEffBp: number,
  isTargetStunned: boolean,
  targetStunAccumRate: number = 1.5,
  skillGainBonus: number = 0,
): number {
  if (
    route !== DAMAGE_ROUTE.Normal &&
    route !== DAMAGE_ROUTE.Pursuit &&
    route !== DAMAGE_ROUTE.TrueDamage
  ) {
    return 0;
  }
  if (!Number.isFinite(baseElementGain) || baseElementGain <= 0) {
    return 0;
  }
  const base4 = trunc4(baseElementGain);
  const effMult = computeResonanceEfficiencyMult(attackerEffBp);
  const step1 = trunc4(base4 * effMult);
  const step2 = skillGainBonus !== 0 ? trunc4(step1 * Math.max(0, 1 + skillGainBonus)) : step1;
  const appliesTargetRate =
    isTargetStunned &&
    (route === DAMAGE_ROUTE.Pursuit || route === DAMAGE_ROUTE.TrueDamage);
  const finalVal = appliesTargetRate ? roundHalfUp4(step2 * targetStunAccumRate) : step2;
  if (finalVal <= 1e-9) return 0;
  return Math.ceil(finalVal - 1e-9);
}

export function computeResonanceGain(params: {
  readonly route: DamageRoute;
  readonly baseElementGain: number;
  readonly attackerEffBp?: number;
  readonly skillGainBonus?: number;
  readonly isTargetStunned?: boolean;
  readonly targetStunAccumRate?: number;
}): number {
  return computeResonanceGainFast(
    params.route,
    params.baseElementGain,
    params.attackerEffBp ?? 0,
    Boolean(params.isTargetStunned),
    params.targetStunAccumRate ?? 1.5,
    params.skillGainBonus ?? 0,
  );
}

const FP_SAT_MAX = 21_474_836_470_000;
const FP_SAT_MIN = -21_474_836_480_000;
const MAX_SAFE_PROD = 9_007_199_254_740_991;

function clampFp64(v: number): number {
  if (v >= FP_SAT_MAX) return FP_SAT_MAX;
  if (v <= FP_SAT_MIN) return FP_SAT_MIN;
  return v;
}

function fpFromF32(x: number): number {
  const scaled = Math.fround(x) * 10_000;
  if (scaled >= FP_SAT_MAX) return FP_SAT_MAX;
  if (scaled <= FP_SAT_MIN) return FP_SAT_MIN;
  return Math.floor(scaled + 0.5);
}

/**
 * Exact 2-step truncating fixed-point slice accumulation (sub_9AE6838):
 *   v27 = clamp(trunc0(attrFp * takeFp / 10000))
 *   v30 = clamp(trunc0(10000 * v27 / thresholdFp))
 */
function blendAttrStepFp(attrFp: number, takeFp: number, thresholdFp: number): number {
  if (attrFp === 0 || takeFp === 0 || thresholdFp <= 0) return 0;
  const prod1 = attrFp * takeFp;
  let v27: number;
  if (Math.abs(prod1) <= MAX_SAFE_PROD) {
    v27 = clampFp64(Math.trunc(prod1 / 10_000));
  } else {
    const q1 = (BigInt(Math.trunc(attrFp)) * BigInt(Math.trunc(takeFp))) / 10_000n;
    v27 = clampFp64(Number(q1));
  }
  const prod2 = v27 * 10_000;
  if (Math.abs(prod2) <= MAX_SAFE_PROD) {
    return clampFp64(Math.trunc(prod2 / thresholdFp));
  }
  return clampFp64(Number((BigInt(v27) * 10_000n) / BigInt(Math.trunc(thresholdFp))));
}

function buildBlendedSnapshot(
  consumedSlices: readonly { readonly amount: number; readonly snapshot: ResonanceContributionSnapshot }[],
  threshold: number,
): BlendedResonanceSnapshot {
  const thresholdF32 = Math.fround(threshold);
  const thresholdFp = fpFromF32(thresholdF32);

  let atkFp = 0;
  let dmgAddBp = 0;
  let deepenAddBp = 0;
  let elemPenBp = 0;
  let resPenBp = 0;
  let finalDmgAddBp = 0;
  let finalFlatFp = 0;
  let resCritRateBp = 0;
  let resCritAmpBp = 0;
  let levelSum = 0;

  for (let i = 0; i < consumedSlices.length; i++) {
    const sl = consumedSlices[i]!;
    const takeF32 = Math.fround(sl.amount);
    if (takeF32 <= 1e-8 || thresholdF32 <= 1e-8) continue;
    const takeFp = fpFromF32(takeF32);
    const sn = sl.snapshot;
    atkFp += blendAttrStepFp(Math.round(sn.atk * 10_000), takeFp, thresholdFp);
    dmgAddBp += blendAttrStepFp(Math.round(sn.dmgAddRatio * 10_000), takeFp, thresholdFp);
    deepenAddBp += blendAttrStepFp(Math.round(sn.deepenAddRatio * 10_000), takeFp, thresholdFp);
    elemPenBp += blendAttrStepFp(Math.round(sn.elemPenRatio * 10_000), takeFp, thresholdFp);
    resPenBp += blendAttrStepFp(Math.round(sn.resPenRatio * 10_000), takeFp, thresholdFp);
    finalDmgAddBp += blendAttrStepFp(Math.round(sn.finalDmgAddRatio * 10_000), takeFp, thresholdFp);
    finalFlatFp += blendAttrStepFp(Math.round((sn.finalFlatAdd ?? 0) * 10_000), takeFp, thresholdFp);
    resCritRateBp += blendAttrStepFp(Math.trunc(sn.resCritRateBp), takeFp, thresholdFp);
    resCritAmpBp += blendAttrStepFp(Math.trunc(sn.resCritAmpBp), takeFp, thresholdFp);
    levelSum += sn.attackerLevel * (sl.amount / threshold);
  }

  return {
    attackerLevel: Math.max(1, Math.round(levelSum)),
    atk: atkFp / 10_000,
    dmgAddRatio: dmgAddBp / 10_000,
    deepenAddRatio: deepenAddBp / 10_000,
    elemPenRatio: elemPenBp / 10_000,
    resPenRatio: resPenBp / 10_000,
    finalDmgAddRatio: finalDmgAddBp / 10_000,
    finalFlatAdd: finalFlatFp / 10_000,
    resCritRateBp,
    resCritAmpBp,
  };
}

export interface ResonanceProcCallbackContext {
  readonly proc: ResonanceProcRecord;
  readonly immediateStrikes: readonly ScheduledResonanceStrike[];
}

const ICE_TICK_DELAYS: readonly number[] = [0.5, 0.8, 1.1, 1.4, 1.7];
const RAD_TICK_DELAYS: readonly number[] = [0.4, 0.65, 0.9, 1.15, 1.4];
const BI_TICK_DELAYS: readonly number[] = [0.2, 0.6, 1.0];
const EMPTY_RECORD: Readonly<Record<string, number>> = Object.freeze({});

export class ResonanceLedgerManager {
  private readonly overflowPolicy: ResonanceOverflowPolicy;
  private readonly elementBindings?: Readonly<Record<string, ResonanceElementBinding>>;
  private readonly attackBindings?: Readonly<Record<string, ResonanceAttackBinding>>;
  private readonly blackIronTickRoutePolicy: 'table_default' | 'dot_override';
  private readonly scaleRounding: 'round4' | 'raw';
  private collectProcHistory: boolean;
  private readonly buckets = new Map<string, TargetChannelBucket>();
  private readonly bucketList: TargetChannelBucket[] = [];
  private readonly scheduled: ScheduledResonanceStrike[] = [];
  private readonly dueScratch: ScheduledResonanceStrike[] = [];
  private readonly entryPool: QueueEntry[] = [];
  private readonly strikePool: ScheduledResonanceStrike[] = [];
  private readonly consumedSlicesScratch: QueueEntry[] = [];
  private readonly actorOrderScratch: string[] = [];
  private readonly actorAmountScratch: number[] = [];
  private readonly procs: ResonanceProcRecord[] = [];
  private readonly procById = new Map<number, ResonanceProcRecord>();
  private nextProcId = 1;
  private activeOverloadCount = 0;
  private nextScheduledCombatSec = Number.POSITIVE_INFINITY;
  private totalStrikes = 0;
  private totalResonanceCrits = 0;
  private totalResonanceRawDamage = 0;
  private totalResonancePopupDamage = 0;

  constructor(
    overflowPolicy: ResonanceOverflowPolicy = RESONANCE_OVERFLOW_POLICY.TriggerOwner,
    config?: ResonanceLedgerConfig,
  ) {
    this.overflowPolicy = overflowPolicy;
    this.elementBindings = config?.elements;
    this.attackBindings = config?.attacks;
    this.blackIronTickRoutePolicy = config?.blackIronTickRoutePolicy ?? 'table_default';
    this.scaleRounding = config?.scaleRounding ?? 'round4';
    this.collectProcHistory = config?.collectProcHistory ?? true;
  }

  setCollectProcHistory(enabled: boolean): void {
    this.collectProcHistory = enabled;
  }

  private allocEntry(amount: number, snapshot: ResonanceContributionSnapshot): QueueEntry {
    const ent = this.entryPool.pop();
    if (ent !== undefined) {
      ent.amount = amount;
      ent.snapshot = snapshot;
      return ent;
    }
    return { amount, snapshot };
  }

  private releaseEntry(ent: QueueEntry): void {
    if (this.entryPool.length < 128) {
      this.entryPool.push(ent);
    }
  }

  private allocStrike(
    procId: number,
    primaryTargetId: string,
    targetMode: 'primary' | 'other_targets' | 'all_targets',
    element: ResonanceElement,
    ownerId: string,
    attackId: number,
    route: DamageRoute,
    baseScale: number,
    fireAtCombatSec: number,
    blended: BlendedResonanceSnapshot,
    label: string,
    isOverload?: boolean,
  ): ScheduledResonanceStrike {
    const st = this.strikePool.pop();
    if (st !== undefined) {
      st.procId = procId;
      st.primaryTargetId = primaryTargetId;
      st.targetMode = targetMode;
      st.element = element;
      st.ownerId = ownerId;
      st.attackId = attackId;
      st.route = route;
      st.baseScale = baseScale;
      st.fireAtCombatSec = fireAtCombatSec;
      st.blended = blended;
      st.label = label;
      st.isOverload = isOverload;
      return st;
    }
    return {
      procId,
      primaryTargetId,
      targetMode,
      element,
      ownerId,
      attackId,
      route,
      baseScale,
      fireAtCombatSec,
      blended,
      label,
      isOverload,
    };
  }

  private releaseStrike(st: ScheduledResonanceStrike): void {
    if (this.strikePool.length < 64) {
      this.strikePool.push(st);
    }
  }

  getOverflowPolicy(): ResonanceOverflowPolicy {
    return this.overflowPolicy;
  }

  getBlackIronTickRoutePolicy(): 'table_default' | 'dot_override' {
    return this.blackIronTickRoutePolicy;
  }

  getScaleRounding(): 'round4' | 'raw' {
    return this.scaleRounding;
  }

  private resolveBoundAttackId(element: ResonanceElement, index: number, fallbackId: number): number {
    const ids = this.elementBindings?.[element]?.attackIds;
    if (ids && index >= 0 && index < ids.length && typeof ids[index] === 'number' && ids[index]! > 0) {
      return ids[index]!;
    }
    return fallbackId;
  }

  private resolveAttackSpec(
    attackId: number,
    isBlackIronTick: boolean = false,
  ): { readonly baseScale: number; readonly route: DamageRoute } {
    const bound = this.attackBindings?.[String(attackId)];
    const fallback = DEFAULT_RESONANCE_ATTACKS[attackId];
    const baseScale =
      bound?.scaleByLevel && bound.scaleByLevel.length > 0
        ? bound.scaleByLevel[0]!
        : (fallback?.scale ?? 0);
    let route: DamageRoute = bound?.route
      ? normalizeDamageRoute(bound.route)
      : (fallback?.route ?? DAMAGE_ROUTE.ResonanceInstant);
    if (isBlackIronTick && this.blackIronTickRoutePolicy === 'dot_override') {
      route = DAMAGE_ROUTE.ResonanceDot;
    }
    return { baseScale, route };
  }

  private formatScale(rawScale: number): number {
    return this.scaleRounding === 'raw' ? rawScale : roundHalfUp4(rawScale);
  }

  private resolveDevourPerDmgPct(element: ResonanceElement): number {
    const v = this.elementBindings?.[element]?.devourPerDmgPct;
    return typeof v === 'number' && v > 0 ? v : 200;
  }

  registerTarget(targetId: string, threshold: number): void {
    const existing = this.buckets.get(targetId);
    const bucket: TargetChannelBucket = {
      targetId,
      threshold: Math.max(1, threshold),
      alive: true,
      channels: new Map(),
      overload: null,
    };
    this.buckets.set(targetId, bucket);
    if (existing) {
      const idx = this.bucketList.indexOf(existing);
      if (idx >= 0) this.bucketList[idx] = bucket;
      else this.bucketList.push(bucket);
    } else {
      this.bucketList.push(bucket);
    }
  }

  /**
   * B04: Exclude a dead finite-HP target from future gauge injection, cross-target devour (§3.4),
   * Thunder Overload reactions, and pending primary-only scheduled resonance strikes.
   */
  markTargetDead(targetId: string): void {
    const bucket = this.buckets.get(targetId);
    if (!bucket || !bucket.alive) return;
    bucket.alive = false;
    bucket.channels.clear();
    if (bucket.overload !== null) {
      bucket.overload = null;
      this.activeOverloadCount = Math.max(0, this.activeOverloadCount - 1);
    }
    if (this.scheduled.length > 0) {
      let writeIdx = 0;
      let nextMin = Number.POSITIVE_INFINITY;
      for (let i = 0; i < this.scheduled.length; i++) {
        const s = this.scheduled[i]!;
        if (s.targetMode === 'primary' && s.primaryTargetId === targetId) {
          continue;
        }
        this.scheduled[writeIdx++] = s;
        if (s.fireAtCombatSec < nextMin) nextMin = s.fireAtCombatSec;
      }
      this.scheduled.length = writeIdx;
      this.nextScheduledCombatSec = nextMin;
    }
  }

  reset(targets: readonly { readonly targetId: string; readonly threshold: number }[]): void {
    for (let i = 0; i < this.bucketList.length; i++) {
      const b = this.bucketList[i]!;
      for (const ch of b.channels.values()) {
        for (let j = 0; j < ch.entries.length; j++) {
          this.releaseEntry(ch.entries[j]!);
        }
        ch.entries.length = 0;
        ch.total = 0;
      }
      b.overload = null;
    }
    for (let i = 0; i < this.scheduled.length; i++) {
      this.releaseStrike(this.scheduled[i]!);
    }
    this.buckets.clear();
    this.bucketList.length = 0;
    this.scheduled.length = 0;
    this.dueScratch.length = 0;
    this.procs.length = 0;
    this.procById.clear();
    this.nextProcId = 1;
    this.activeOverloadCount = 0;
    this.nextScheduledCombatSec = Number.POSITIVE_INFINITY;
    this.totalStrikes = 0;
    this.totalResonanceCrits = 0;
    this.totalResonanceRawDamage = 0;
    this.totalResonancePopupDamage = 0;
    for (let i = 0; i < targets.length; i++) {
      this.registerTarget(targets[i]!.targetId, targets[i]!.threshold);
    }
  }

  hasPendingWork(): boolean {
    return this.scheduled.length > 0 || this.activeOverloadCount > 0;
  }

  private pushScheduled(strike: ScheduledResonanceStrike): void {
    this.scheduled.push(strike);
    if (strike.fireAtCombatSec < this.nextScheduledCombatSec) {
      this.nextScheduledCombatSec = strike.fireAtCombatSec;
    }
  }

  private getOrCreateChannel(
    bucket: TargetChannelBucket,
    element: ResonanceElement,
  ): ElementGaugeChannel {
    let ch = bucket.channels.get(element);
    if (!ch) {
      ch = { total: 0, entries: [] };
      bucket.channels.set(element, ch);
    }
    return ch;
  }

  /**
   * Inject elemental gauge points into a target slot.
   * Returns all resonance procs triggered by this hit (supports multi-threshold overflow).
   */
  injectGauge(params: {
    readonly targetId: string;
    readonly element: ResonanceElement;
    readonly gain: number;
    readonly snapshot: ResonanceContributionSnapshot;
    readonly combatSec: number;
    readonly worldSec: number;
  }): readonly ResonanceProcCallbackContext[] {
    if (params.gain <= 0) return EMPTY_RESONANCE_PROCS;
    const bucket = this.buckets.get(params.targetId);
    if (!bucket || !bucket.alive || bucket.threshold <= 0) return EMPTY_RESONANCE_PROCS;

    const ch = this.getOrCreateChannel(bucket, params.element);
    ch.entries.push(this.allocEntry(params.gain, params.snapshot));
    ch.total += params.gain;

    if (ch.total < bucket.threshold - 1e-6) {
      return EMPTY_RESONANCE_PROCS;
    }

    const collectHist = this.collectProcHistory;
    const results: ResonanceProcCallbackContext[] = [];
    const consumedSlices = this.consumedSlicesScratch;
    const actorOrder = this.actorOrderScratch;
    const actorAmounts = this.actorAmountScratch;
    while (ch.total >= bucket.threshold - 1e-6) {
      let remaining = bucket.threshold;
      consumedSlices.length = 0;
      actorOrder.length = 0;
      actorAmounts.length = 0;

      while (remaining > 1e-6 && ch.entries.length > 0) {
        const head = ch.entries[0]!;
        const take = remaining < head.amount ? remaining : head.amount;
        consumedSlices.push(this.allocEntry(take, head.snapshot));
        const aid = head.snapshot.actorId;
        let aIdx = -1;
        for (let ai = 0; ai < actorOrder.length; ai++) {
          if (actorOrder[ai] === aid) {
            aIdx = ai;
            break;
          }
        }
        if (aIdx < 0) {
          actorOrder.push(aid);
          actorAmounts.push(take);
        } else {
          actorAmounts[aIdx] = actorAmounts[aIdx]! + take;
        }
        head.amount -= take;
        remaining -= take;
        ch.total = ch.total > take ? ch.total - take : 0;
        if (head.amount <= 1e-6) {
          const dead = ch.entries.shift()!;
          this.releaseEntry(dead);
        }
      }

      // Compute per-actor contribution shares & identify top contributor (deterministic earliest tie-break)
      const consumedByActor: Record<string, number> = collectHist ? {} : (EMPTY_RECORD as Record<string, number>);
      const sharesByActor: Record<string, number> = collectHist ? {} : (EMPTY_RECORD as Record<string, number>);
      let topContributorId = params.snapshot.actorId;
      let topAmount = -1;
      for (let i = 0; i < actorOrder.length; i++) {
        const aid = actorOrder[i]!;
        const amt = actorAmounts[i]!;
        if (collectHist) {
          consumedByActor[aid] = amt;
          sharesByActor[aid] = Math.round((amt / bucket.threshold) * 10_000) / 10_000;
        }
        if (amt > topAmount + 1e-6) {
          topAmount = amt;
          topContributorId = aid;
        }
      }

      const ownerId =
        this.overflowPolicy === RESONANCE_OVERFLOW_POLICY.TopContributor
          ? topContributorId
          : params.snapshot.actorId;

      // Overflow carryover (sub_9AE6CDC): always preserve the original contributor's snapshot
      // on remaining carryover slices; overflowPolicy only governs proc attribution (ownerId).
      const overflowCarryoverAmount = Math.round(ch.total * 1000) / 1000;
      const overflowCarryoverOwnerId =
        ch.entries.length > 0 && overflowCarryoverAmount > 1e-6
          ? ch.entries[0]!.snapshot.actorId
          : null;

      // Cross-target gauge devour for Gravity (暗星), Radiation (衰变), Silver (净化) — strictly living enemies (§3.4)
      let devouredGauge = 0;
      if (this.bucketList.length > 1 && DEVOUR_ELEMENTS.has(params.element)) {
        for (let bi = 0; bi < this.bucketList.length; bi++) {
          const other = this.bucketList[bi]!;
          if (other.targetId === bucket.targetId || !other.alive) continue;
          const otherCh = other.channels.get(params.element);
          if (otherCh && otherCh.total > 0) {
            devouredGauge += otherCh.total;
            otherCh.total = 0;
            for (let ej = 0; ej < otherCh.entries.length; ej++) {
              this.releaseEntry(otherCh.entries[ej]!);
            }
            otherCh.entries.length = 0;
          }
        }
      }
      const devourPerPct = this.resolveDevourPerDmgPct(params.element);
      const devourScaleAdd = devouredGauge > 0 ? devouredGauge / (devourPerPct * 100) : 0;

      const blended = buildBlendedSnapshot(consumedSlices, bucket.threshold);
      for (let si = 0; si < consumedSlices.length; si++) {
        this.releaseEntry(consumedSlices[si]!);
      }
      consumedSlices.length = 0;
      const procId = this.nextProcId++;
      const proc: ResonanceProcRecord = {
        procId,
        targetId: bucket.targetId,
        element: params.element,
        combatMs: collectHist ? Math.round(params.combatSec * 1000 * 1000) / 1000 : 0,
        worldMs: collectHist ? Math.round(params.worldSec * 1000 * 1000) / 1000 : 0,
        threshold: bucket.threshold,
        overflowPolicy: this.overflowPolicy,
        triggerActorId: params.snapshot.actorId,
        topContributorId,
        ownerId,
        consumedByActor,
        sharesByActor,
        devouredGauge,
        devourScaleAdd,
        overflowCarryoverAmount,
        overflowCarryoverOwnerId,
        blended,
        strikeCount: 0,
        critProcs: 0,
        totalDamageRaw: 0,
        totalPopupDamage: 0,
      };
      if (collectHist) {
        this.procs.push(proc);
        this.procById.set(procId, proc);
      }

      const immediateStrikes = this.scheduleElementEffect(
        bucket,
        proc,
        params.combatSec,
        devourScaleAdd,
      );
      results.push({ proc, immediateStrikes });
    }

    return results;
  }

  private scheduleElementEffect(
    bucket: TargetChannelBucket,
    proc: ResonanceProcRecord,
    combatSec: number,
    devourScaleAdd: number,
  ): ScheduledResonanceStrike[] {
    const immediate: ScheduledResonanceStrike[] = [];
    const pid = proc.procId;
    const tid = proc.targetId;
    const el = proc.element;
    const oid = proc.ownerId;
    const bl = proc.blended;

    switch (el) {
      case 'Fire': {
        // 极温: Immediate primary burst (4542) + same-frame splash (4551) to other living targets
        const burstId = this.resolveBoundAttackId('Fire', 0, 4542);
        const splashId = this.resolveBoundAttackId('Fire', 1, 4551);
        const burstSpec = this.resolveAttackSpec(burstId);
        const splashSpec = this.resolveAttackSpec(splashId);
        immediate.push(
          this.allocStrike(
            pid, tid, 'primary', el, oid, burstId, burstSpec.route,
            this.formatScale(burstSpec.baseScale), combatSec, bl, `fire_burst_${burstId}`,
          ),
        );
        if (this.bucketList.length > 1) {
          immediate.push(
            this.allocStrike(
              pid, tid, 'other_targets', el, oid, splashId, splashSpec.route,
              this.formatScale(splashSpec.baseScale), combatSec, bl, `fire_splash_${splashId}`,
            ),
          );
        }
        break;
      }
      case 'Ice': {
        // 零度: 5 strikes (4554) at +0.5, 0.8, 1.1, 1.4, 1.7s
        const iceId = this.resolveBoundAttackId('Ice', 0, 4554);
        const iceSpec = this.resolveAttackSpec(iceId);
        const scale = this.formatScale(iceSpec.baseScale);
        for (let i = 0; i < ICE_TICK_DELAYS.length; i++) {
          this.pushScheduled(
            this.allocStrike(
              pid, tid, 'primary', el, oid, iceId, iceSpec.route,
              scale, combatSec + ICE_TICK_DELAYS[i]!, bl, `ice_tick_${i + 1}`,
            ),
          );
        }
        break;
      }
      case 'Thunder': {
        // 超导: Overload state up to 10s, up to 5 reactive strikes (4566) on positive damage
        if (bucket.overload === null) this.activeOverloadCount += 1;
        bucket.overload = {
          procId: pid,
          targetId: bucket.targetId,
          ownerId: oid,
          blended: bl,
          expireAtCombatSec: combatSec + 10.0,
          remainingProcs: 5,
        };
        break;
      }
      case 'Gravity': {
        // 暗星: 3 AoE pulses at +0.20s (4561), +0.35s & +0.85s (4564) + devour
        const p1Id = this.resolveBoundAttackId('Gravity', 0, 4561);
        const p2Id = this.resolveBoundAttackId('Gravity', 1, 4564);
        const p1Spec = this.resolveAttackSpec(p1Id);
        const p2Spec = this.resolveAttackSpec(p2Id);
        const s1 = this.formatScale(p1Spec.baseScale + devourScaleAdd);
        const s2 = this.formatScale(p2Spec.baseScale + devourScaleAdd);
        this.pushScheduled(this.allocStrike(pid, tid, 'all_targets', el, oid, p1Id, p1Spec.route, s1, combatSec + 0.2, bl, 'gravity_pulse_1'));
        this.pushScheduled(this.allocStrike(pid, tid, 'all_targets', el, oid, p2Id, p2Spec.route, s2, combatSec + 0.35, bl, 'gravity_pulse_2'));
        this.pushScheduled(this.allocStrike(pid, tid, 'all_targets', el, oid, p2Id, p2Spec.route, s2, combatSec + 0.85, bl, 'gravity_pulse_3'));
        break;
      }
      case 'Radiation': {
        // 衰变: 5 AoE pulses at +0.40, 0.65, 0.90, 1.15, 1.40s (4559 + devour)
        const radId = this.resolveBoundAttackId('Radiation', 0, 4559);
        const radSpec = this.resolveAttackSpec(radId);
        const scale = this.formatScale(radSpec.baseScale + devourScaleAdd);
        for (let i = 0; i < RAD_TICK_DELAYS.length; i++) {
          this.pushScheduled(
            this.allocStrike(
              pid, tid, 'all_targets', el, oid, radId, radSpec.route,
              scale, combatSec + RAD_TICK_DELAYS[i]!, bl, `radiation_tick_${i + 1}`,
            ),
          );
        }
        break;
      }
      case 'Silver': {
        // 净化: 2 AoE shocks at +0.10s (4556) and +1.10s (4557) + devour
        const s1Id = this.resolveBoundAttackId('Silver', 0, 4556);
        const s2Id = this.resolveBoundAttackId('Silver', 1, 4557);
        const s1Spec = this.resolveAttackSpec(s1Id);
        const s2Spec = this.resolveAttackSpec(s2Id);
        this.pushScheduled(this.allocStrike(pid, tid, 'all_targets', el, oid, s1Id, s1Spec.route, this.formatScale(s1Spec.baseScale + devourScaleAdd), combatSec + 0.1, bl, 'silver_shock_1'));
        this.pushScheduled(this.allocStrike(pid, tid, 'all_targets', el, oid, s2Id, s2Spec.route, this.formatScale(s2Spec.baseScale + devourScaleAdd), combatSec + 1.1, bl, 'silver_shock_2'));
        break;
      }
      case 'BlackIron': {
        // 解离: 3 periodic ticks at +0.2, 0.6, 1.0s (4570) + final detonation at +1.0s (4571).
        const tickId = this.resolveBoundAttackId('BlackIron', 0, 4570);
        const detId = this.resolveBoundAttackId('BlackIron', 1, 4571);
        const tickSpec = this.resolveAttackSpec(tickId, true);
        const detSpec = this.resolveAttackSpec(detId, false);
        const tickScale = this.formatScale(tickSpec.baseScale);
        const detScale = this.formatScale(detSpec.baseScale);
        for (let i = 0; i < BI_TICK_DELAYS.length; i++) {
          this.pushScheduled(
            this.allocStrike(
              pid, tid, 'primary', el, oid, tickId, tickSpec.route,
              tickScale, combatSec + BI_TICK_DELAYS[i]!, bl, `blackiron_dot_${i + 1}`,
            ),
          );
        }
        this.pushScheduled(
          this.allocStrike(
            pid, tid, 'primary', el, oid, detId, detSpec.route,
            detScale, combatSec + 1.0, bl, `blackiron_detonate_${detId}`,
          ),
        );
        break;
      }
    }
    return immediate;
  }

  /** Zero-Float64-arg wrapper reading combatSec from clockF64[0]. */
  tickClock1FromF64(
    clockF64: Float64Array,
    onStrike: (strike: ScheduledResonanceStrike) => void,
  ): void {
    const combatSec = clockF64[0]!;
    if (this.activeOverloadCount === 0 && combatSec < this.nextScheduledCombatSec - 1e-6) {
      return;
    }
    this.tickClock1(combatSec, onStrike);
  }

  /**
   * Advance Clock 1 scheduled resonance strikes and expire Thunder Overload states.
   */
  tickClock1(
    combatSec: number,
    onStrike: (strike: ScheduledResonanceStrike) => void,
  ): void {
    if (this.activeOverloadCount === 0 && combatSec < this.nextScheduledCombatSec - 1e-6) {
      return;
    }
    if (this.activeOverloadCount > 0) {
      const list = this.bucketList;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (b.overload !== null && combatSec >= b.overload.expireAtCombatSec - 1e-7) {
          b.overload = null;
          this.activeOverloadCount -= 1;
        }
      }
    }
    const sched = this.scheduled;
    if (sched.length === 0 || combatSec < this.nextScheduledCombatSec - 1e-6) return;

    let writeIdx = 0;
    let nextMin = Number.POSITIVE_INFINITY;
    const due = this.dueScratch;
    due.length = 0;
    for (let i = 0; i < sched.length; i++) {
      const item = sched[i]!;
      if (combatSec >= item.fireAtCombatSec - 1e-7) {
        due.push(item);
      } else {
        sched[writeIdx++] = item;
        if (item.fireAtCombatSec < nextMin) nextMin = item.fireAtCombatSec;
      }
    }
    sched.length = writeIdx;
    this.nextScheduledCombatSec = nextMin;
    for (let i = 0; i < due.length; i++) {
      const st = due[i]!;
      onStrike(st);
      this.releaseStrike(st);
    }
    due.length = 0;
  }

  /**
   * Trigger Thunder Overload reactive strike when a target takes positive eligible damage
   * (Normal, Pursuit, TrueDamage, or non-Overload ResonanceInstant).
   */
  consumeThunderOverloadOnDamage(
    targetId: string,
    route: DamageRoute,
    damageRaw: number,
    combatSec: number,
    isOverloadStrike: boolean,
  ): ScheduledResonanceStrike | null {
    if (this.activeOverloadCount === 0 || isOverloadStrike || damageRaw <= 1e-8) return null;
    if (
      route !== DAMAGE_ROUTE.Normal &&
      route !== DAMAGE_ROUTE.Pursuit &&
      route !== DAMAGE_ROUTE.TrueDamage &&
      route !== DAMAGE_ROUTE.ResonanceInstant
    ) {
      return null;
    }
    const bucket = this.buckets.get(targetId);
    const ov = bucket?.overload;
    if (!bucket || !bucket.alive || !ov) return null;
    if (combatSec >= ov.expireAtCombatSec - 1e-7 || ov.remainingProcs <= 0) {
      bucket.overload = null;
      this.activeOverloadCount -= 1;
      return null;
    }
    ov.remainingProcs -= 1;
    const procIdx = 5 - ov.remainingProcs;
    if (ov.remainingProcs <= 0) {
      bucket.overload = null;
      this.activeOverloadCount -= 1;
    }
    const thunderId = this.resolveBoundAttackId('Thunder', 0, 4566);
    const thunderSpec = this.resolveAttackSpec(thunderId);
    return {
      procId: ov.procId,
      primaryTargetId: targetId,
      targetMode: 'primary',
      element: 'Thunder',
      ownerId: ov.ownerId,
      attackId: thunderId,
      route: thunderSpec.route,
      baseScale: this.formatScale(thunderSpec.baseScale),
      fireAtCombatSec: combatSec,
      blended: ov.blended,
      label: `thunder_overload_${procIdx}`,
      isOverload: true,
    };
  }

  recordStrikeSettlement(
    procId: number,
    damageRaw: number,
    popupDamage: number,
    critTriggered: boolean,
  ): void {
    this.totalStrikes += 1;
    this.totalResonanceRawDamage += damageRaw;
    this.totalResonancePopupDamage += popupDamage;
    if (critTriggered) this.totalResonanceCrits += 1;
    const proc = this.procById.get(procId);
    if (proc) {
      proc.strikeCount += 1;
      proc.totalDamageRaw += damageRaw;
      proc.totalPopupDamage += popupDamage;
      if (critTriggered) proc.critProcs += 1;
    }
  }

  getTargetGaugesSnapshot(
    targetId: string,
  ): Readonly<Record<string, { readonly current: number; readonly threshold: number }>> {
    const bucket = this.buckets.get(targetId);
    if (!bucket) return {};
    const out: Record<string, { current: number; threshold: number }> = {};
    for (const [el, ch] of bucket.channels.entries()) {
      if (ch.total <= 1e-6) continue;
      out[el] = {
        current: Math.round(ch.total * 100) / 100,
        threshold: bucket.threshold,
      };
    }
    return out;
  }

  buildSummary(): ResonanceLedgerSummary {
    const procsByElement: Record<string, number> = {};
    const procsByOwner: Record<string, number> = {};
    for (let i = 0; i < this.procs.length; i++) {
      const p = this.procs[i]!;
      procsByElement[p.element] = (procsByElement[p.element] ?? 0) + 1;
      procsByOwner[p.ownerId] = (procsByOwner[p.ownerId] ?? 0) + 1;
    }

    const remainingGauges: ResonanceTargetGaugeState[] = [];
    for (const bucket of this.buckets.values()) {
      const gauges: Record<
        string,
        {
          readonly current: number;
          readonly threshold: number;
          readonly ratio: number;
          readonly contributors: Readonly<Record<string, number>>;
        }
      > = {};
      for (const [el, ch] of bucket.channels.entries()) {
        if (ch.total <= 1e-6) continue;
        const contribs: Record<string, number> = {};
        for (let i = 0; i < ch.entries.length; i++) {
          const ent = ch.entries[i]!;
          contribs[ent.snapshot.actorId] =
            (contribs[ent.snapshot.actorId] ?? 0) + Math.round(ent.amount * 100) / 100;
        }
        gauges[el] = {
          current: Math.round(ch.total * 100) / 100,
          threshold: bucket.threshold,
          ratio: Math.min(1, Math.round((ch.total / bucket.threshold) * 10_000) / 10_000),
          contributors: contribs,
        };
      }
      remainingGauges.push({
        targetId: bucket.targetId,
        threshold: bucket.threshold,
        gauges,
      });
    }

    return {
      overflowPolicy: this.overflowPolicy,
      blackIronTickRoutePolicy: this.blackIronTickRoutePolicy,
      scaleRounding: this.scaleRounding,
      runtimePendingTag: '[Runtime-Pending]',
      totalProcs: this.procs.length,
      totalStrikes: this.totalStrikes,
      totalResonanceCrits: this.totalResonanceCrits,
      totalResonanceRawDamage: Math.round(this.totalResonanceRawDamage * 10_000) / 10_000,
      totalResonancePopupDamage: this.totalResonancePopupDamage,
      procsByElement,
      procsByOwner,
      procs: this.procs.map((p) => ({
        ...p,
        totalDamageRaw: Math.round(p.totalDamageRaw * 10_000) / 10_000,
      })),
      remainingGauges,
    };
  }
}
