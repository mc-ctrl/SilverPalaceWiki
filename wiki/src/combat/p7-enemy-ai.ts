/**
 * P7.1 Independent Research Prototype — Enemy Conditional Skill Selection,
 * Group AI Token Arbitration, 2-Tier SPAI StateMachine + StrategyTree Engine,
 * and First-Wins SkillGroup Resolution.
 *
 * All formulas and control-flow edges are grounded in ARM64 IDA Pro decompilation
 * of libUnreal_android_1.0.0.so and PC 1.0.0.41 Data/LogicRes assets:
 * - sub_A25C790 (USPMonsterSkillGroupBase::GetSkillCheck): 8-byte check + packed X1 weight
 * - sub_A25D5EC: sliding-window cast pressure / rhythm budget limiter
 * - sub_A2411B0 / sub_A2415A8: dual-pool (normal + beHit) weighted roulette (16777000.0f)
 * - sub_A1FA18C (InitSkillGroupTable): First-Wins TMap insertion across SkillGroupTableList
 * - sub_A2A598C / sub_A2A61F4 / sub_A2A64C8 / sub_A2A6EA8 / sub_A2A722C / sub_A2A745C:
 *     SPGroupAITokenService (3D distSquared cm^2 curve, InView multiplier, repeat decay)
 * - sub_A26D0B0 (SPAIStateMachineManager): lowest-priority-wins FSM transitions
 * - sub_A2B3374 / sub_A2B7DE4 (SPStrategyTreeManager / RandomStrategy):
 *     weight decay on Success, all-zero full reset, sibling auto-restore on next pick
 *
 * Pure ESNext TypeScript (erasableSyntaxOnly: true, zero DOM, zero Node builtins).
 */

import { type FloatCurveKey } from './clocks.ts';
import { SplitMix64 } from './math.ts';

/**
 * Unclamped UE FRichCurve::Eval (Constant / Linear / Cubic Hermite) for AI score & CD-scale curves
 * (unlike TimeDilation curves in clocks.ts, AI curves output arbitrary values like 0..99).
 */
export function evaluateUnclampedFloatCurve(
  keys: readonly FloatCurveKey[],
  sampleX: number,
): number {
  if (keys.length === 0) return 0;
  const first = keys[0]!;
  if (keys.length === 1 || sampleX <= first.t) return first.v;
  const last = keys[keys.length - 1]!;
  if (sampleX >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i]!;
    const k1 = keys[i + 1]!;
    if (sampleX >= k0.t && sampleX <= k1.t) {
      const span = k1.t - k0.t;
      if (span <= 1e-9 || k0.m === 'constant') return k0.v;
      const alpha = (sampleX - k0.t) / span;
      if (k0.m === 'linear') return k0.v + (k1.v - k0.v) * alpha;
      const a2 = alpha * alpha;
      const a3 = a2 * alpha;
      const h00 = 2 * a3 - 3 * a2 + 1;
      const h10 = a3 - 2 * a2 + alpha;
      const h01 = -2 * a3 + 3 * a2;
      const h11 = a3 - a2;
      return h00 * k0.v + h10 * span * k0.lt + h01 * k1.v + h11 * span * k1.at;
    }
  }
  return last.v;
}

// ── 1. First-Wins SkillGroup Table Resolution (sub_A1FA18C) ───────────────────

export interface SkillGroupTableEntry {
  readonly sourceTable: string;
  readonly skillGroupId: number;
  readonly skillList: readonly {
    readonly skillReleaseId: number;
    readonly skillTagId: number;
    readonly delaySec?: number;
    readonly checkDurationSec?: number;
    readonly branchSkillGroupIds?: readonly number[];
  }[];
  readonly startWarCooldownSec: number;
  readonly groupCooldownSec: number;
  readonly usePublicCooldown: boolean;
}

export interface ShadowedSkillGroupRecord {
  readonly skillGroupId: number;
  readonly keptTable: string;
  readonly shadowedTable: string;
  readonly identicalPayload: boolean;
}

export interface SkillGroupMergeResult {
  readonly groups: ReadonlyMap<number, SkillGroupTableEntry>;
  readonly shadowed: readonly ShadowedSkillGroupRecord[];
  readonly totalRowsProcessed: number;
}

/**
 * Mirrors sub_A1FA18C (InitSkillGroupTable):
 * Iterates DA_BattleMonsterSystemConfig.SkillGroupTableList in exact list order;
 * inserts into TMap<uint32, FSPMonsterSkillGroup> ONLY when key is not already present (First-Wins).
 */
export function mergeSkillGroupTablesFirstWins(
  orderedRows: readonly SkillGroupTableEntry[],
): SkillGroupMergeResult {
  const groups = new Map<number, SkillGroupTableEntry>();
  const keptJson = new Map<number, string>();
  const shadowed: ShadowedSkillGroupRecord[] = [];

  for (let i = 0; i < orderedRows.length; i++) {
    const row = orderedRows[i]!;
    const existing = groups.get(row.skillGroupId);
    if (!existing) {
      groups.set(row.skillGroupId, row);
      keptJson.set(row.skillGroupId, JSON.stringify({
        skillList: row.skillList,
        startWarCooldownSec: row.startWarCooldownSec,
        groupCooldownSec: row.groupCooldownSec,
        usePublicCooldown: row.usePublicCooldown,
      }));
    } else {
      const payload = JSON.stringify({
        skillList: row.skillList,
        startWarCooldownSec: row.startWarCooldownSec,
        groupCooldownSec: row.groupCooldownSec,
        usePublicCooldown: row.usePublicCooldown,
      });
      shadowed.push({
        skillGroupId: row.skillGroupId,
        keptTable: existing.sourceTable,
        shadowedTable: row.sourceTable,
        identicalPayload: payload === keptJson.get(row.skillGroupId),
      });
    }
  }

  return {
    groups,
    shadowed,
    totalRowsProcessed: orderedRows.length,
  };
}

// ── 2. Exact Release Rule & Weight Evaluation (sub_A25C790 + sub_A25D5EC) ─────

export interface P7ReleaseRuleDef {
  readonly id: number;
  readonly baseWeight: number;
  readonly minReleaseDistanceCm: number;
  readonly maxReleaseDistanceCm: number;
  readonly directionSelect: 'None' | 'Left' | 'Right';
  readonly minReleaseAngleDeg: number;
  readonly maxReleaseAngleDeg: number;
  readonly minReleaseHpRatio: number;
  readonly maxReleaseHpRatio: number;
  readonly softMinDistanceCm: number;
  readonly softMaxDistanceCm: number;
  readonly distanceWeightDelta: number;
  readonly softMinAngleDeg: number;
  readonly softMaxAngleDeg: number;
  readonly angleWeightDelta: number;
  readonly softMinHpRatio: number;
  readonly softMaxHpRatio: number;
  readonly hpWeightDelta: number;
  readonly onlyBeHitState: boolean;
  readonly outsideFOVForbidden: boolean;
  readonly checkNumOfAliveAI: boolean;
  readonly counterFullAndBeHit: boolean;
  readonly ignoreSkillLoadState: boolean;
  /** Map of monsterTypeId -> { spawnCount, maxTypeAlive }. */
  readonly aliveAIChecks?: readonly {
    readonly monsterTypeId: number;
    readonly spawnCount: number;
    readonly maxTypeAlive: number;
  }[];
  readonly requireRegulationLevels?: readonly number[];
}

export interface P7ReleaseRuleIgnoreMask {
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
  /** Ignore key 10: RequireRegulationLevelArray (+168) */
  readonly regulationLevel?: boolean;
}

export interface P7ReleaseRuleContext {
  readonly enemyPosCm: readonly [number, number];
  readonly enemyForwardXY?: readonly [number, number];
  readonly playerPosCm: readonly [number, number];
  /** Deducted via sub_A25C548 (player capsule collision radius). */
  readonly playerCollisionRadiusCm: number;
  readonly enemyCurrentHp: number;
  readonly enemyMaxHp: number;
  readonly isBeHitState: boolean;
  readonly isCounterattackFull: boolean;
  /** True when the monster is outside player camera FOV (sub_A1FEE98 -> sub_A6581CC). */
  readonly isOutsidePlayerFOV?: boolean;
  /** Current alive monster count by monsterTypeId (sub_A20146C). */
  readonly aliveCountByType?: Readonly<Record<number, number>>;
  /** Total alive AI count (sub_A1D27B0). */
  readonly totalAliveAI?: number;
  /** Global alive AI ceiling (dword_EC36484). */
  readonly globalMaxAliveAI?: number;
  /** Current combat regulation level (sub_A1F5584). */
  readonly combatRegulationLevel?: number;
  readonly ignoreMask?: P7ReleaseRuleIgnoreMask;
}

export interface P7ReleaseRuleResult {
  readonly eligible: boolean;
  readonly effectiveDistanceCm: number;
  readonly angleDeg: number;
  readonly lateralSide: 'left' | 'right' | 'center';
  /** Exact 8 booleans packed into ARM64 X0 (bytes 0..7). */
  readonly checks: {
    readonly distanceHard: boolean;
    readonly angleAndDirectionHard: boolean;
    readonly hpHard: boolean;
    readonly onlyBeHitGate: boolean;
    readonly counterFullAndBeHitGate: boolean;
    readonly fovGate: boolean;
    readonly aliveAICapGate: boolean;
    readonly regulationLevelGate: boolean;
  };
  /** Exact soft interval bonuses applied when bytes 0..4 all pass. */
  readonly softBonuses: {
    readonly distanceMatched: boolean;
    readonly angleMatched: boolean;
    readonly hpMatched: boolean;
  };
  /** Exact uint32 FinalWeight returned in low 32 bits of ARM64 X1. */
  readonly finalWeight: number;
  /** Exact flag returned in bit 32 of ARM64 X1. */
  readonly ignoreSkillLoadState: boolean;
}

function inClosedRange(value: number, min: number, max: number): boolean {
  // Mirrors sub_7E47814(1, 1, value, min, max): min <= value <= max
  return value >= min - 1e-6 && value <= max + 1e-6;
}

/**
 * Exact ARM64 faithful evaluator for USPMonsterSkillGroupBase::GetSkillCheck (sub_A25C790).
 */
export function evaluateEnemyReleaseRuleV2(
  rule: P7ReleaseRuleDef,
  ctx: P7ReleaseRuleContext,
): P7ReleaseRuleResult {
  const ign = ctx.ignoreMask ?? {};

  // Byte 0: Distance with sub_A25C548 player capsule radius deduction
  const dx = ctx.playerPosCm[0] - ctx.enemyPosCm[0];
  const dy = ctx.playerPosCm[1] - ctx.enemyPosCm[1];
  const centerDist = Math.hypot(dx, dy);
  const effectiveDistanceCm = centerDist - ctx.playerCollisionRadiusCm;
  const distOk = inClosedRange(
    effectiveDistanceCm,
    rule.minReleaseDistanceCm,
    rule.maxReleaseDistanceCm,
  );
  const distanceHard = Boolean(ign.distance) || distOk;

  // Byte 1: Angle + Left/Right local Y sign (sub_A25D50C)
  const fx0 = ctx.enemyForwardXY?.[0] ?? 1;
  const fy0 = ctx.enemyForwardXY?.[1] ?? 0;
  const fLen = Math.hypot(fx0, fy0) || 1;
  const fx = fx0 / fLen;
  const fy = fy0 / fLen;
  let angleDeg = 0;
  let localY = 0;
  if (centerDist > 1e-6) {
    const ux = dx / centerDist;
    const uy = dy / centerDist;
    const dot = Math.max(-1, Math.min(1, ux * fx + uy * fy));
    angleDeg = Math.acos(dot) * (180 / Math.PI);
    // UE left-handed Z-up: Right = (-fy, fx); localY > 0 is Right, localY < 0 is Left
    localY = fx * uy - fy * ux;
  }
  const lateralSide: 'left' | 'right' | 'center' =
    Math.abs(localY) <= 1e-6 ? 'center' : localY > 0 ? 'right' : 'left';
  let angOk = inClosedRange(angleDeg, rule.minReleaseAngleDeg, rule.maxReleaseAngleDeg);
  if (angOk) {
    if (rule.directionSelect === 'Left') angOk = localY <= 1e-6;
    else if (rule.directionSelect === 'Right') angOk = localY >= -1e-6;
  }
  const angleAndDirectionHard = Boolean(ign.angle) || angOk;

  // Byte 2: HP hard range [MinReleaseHP * MaxHP, MaxReleaseHP * MaxHP]
  const hpOk = inClosedRange(
    ctx.enemyCurrentHp,
    rule.minReleaseHpRatio * ctx.enemyMaxHp,
    rule.maxReleaseHpRatio * ctx.enemyMaxHp,
  );
  const hpHard = Boolean(ign.hp) || hpOk;

  // Byte 3: bOnlyBeHitState (+80): passes if rule doesn't require BeHit OR enemy is in BeHit (!= NormalStand)
  const onlyBeHitGate = Boolean(ign.onlyBeHit) || !rule.onlyBeHitState || ctx.isBeHitState;

  // Byte 4: bCounterFullandBeHit (+84): when counterattack is full & enemy is in BeHit, requires flag == true
  const counterFullAndBeHitGate =
    Boolean(ign.counterFullAndBeHit) ||
    !(ctx.isCounterattackFull && ctx.isBeHitState) ||
    rule.counterFullAndBeHit;

  // Soft weight deltas (0xA25CF60..0xA25CFF8): ONLY evaluated when bytes 0..4 all pass!
  let finalWeight = Math.trunc(rule.baseWeight);
  let distanceMatched = false;
  let angleMatched = false;
  let hpMatched = false;
  if (
    distanceHard &&
    angleAndDirectionHard &&
    hpHard &&
    onlyBeHitGate &&
    counterFullAndBeHitGate
  ) {
    if (
      rule.distanceWeightDelta !== 0 &&
      inClosedRange(effectiveDistanceCm, rule.softMinDistanceCm, rule.softMaxDistanceCm)
    ) {
      distanceMatched = true;
      finalWeight += Math.trunc(rule.distanceWeightDelta);
    }
    if (
      rule.angleWeightDelta !== 0 &&
      inClosedRange(angleDeg, rule.softMinAngleDeg, rule.softMaxAngleDeg)
    ) {
      angleMatched = true;
      finalWeight += Math.trunc(rule.angleWeightDelta);
    }
    if (
      rule.hpWeightDelta !== 0 &&
      inClosedRange(
        ctx.enemyCurrentHp,
        rule.softMinHpRatio * ctx.enemyMaxHp,
        rule.softMaxHpRatio * ctx.enemyMaxHp,
      )
    ) {
      hpMatched = true;
      finalWeight += Math.trunc(rule.hpWeightDelta);
    }
  }

  // Byte 5: bOutsideFOVForbidden (+82) -> !sub_A1FEE98(mgr, actorUid)
  const fovGate =
    Boolean(ign.outsideFOV) || !rule.outsideFOVForbidden || !Boolean(ctx.isOutsidePlayerFOV);

  // Byte 6: bCheckNumOfAliveAI (+83) -> AINumberCheckMap vs sub_A20146C & sub_A1D27B0 <= dword_EC36484
  let aliveAICapGate = true;
  if (!ign.aliveAI && rule.checkNumOfAliveAI && rule.aliveAIChecks && rule.aliveAIChecks.length > 0) {
    const aliveMap = ctx.aliveCountByType ?? {};
    const totalAlive = ctx.totalAliveAI ?? 0;
    const globalCap = ctx.globalMaxAliveAI ?? Number.POSITIVE_INFINITY;
    for (let i = 0; i < rule.aliveAIChecks.length; i++) {
      const chk = rule.aliveAIChecks[i]!;
      const curTypeAlive = aliveMap[chk.monsterTypeId] ?? 0;
      if (curTypeAlive + chk.spawnCount > chk.maxTypeAlive || totalAlive + chk.spawnCount > globalCap) {
        aliveAICapGate = false;
      }
    }
  }

  // Byte 7: RequireRegulationLevelArray (+168)
  const reqLevels = rule.requireRegulationLevels ?? [];
  const regulationLevelGate =
    Boolean(ign.regulationLevel) ||
    reqLevels.length === 0 ||
    (ctx.combatRegulationLevel !== undefined && reqLevels.includes(ctx.combatRegulationLevel));

  const eligible =
    distanceHard &&
    angleAndDirectionHard &&
    hpHard &&
    onlyBeHitGate &&
    counterFullAndBeHitGate &&
    fovGate &&
    aliveAICapGate &&
    regulationLevelGate;

  return {
    eligible,
    effectiveDistanceCm,
    angleDeg,
    lateralSide,
    checks: {
      distanceHard,
      angleAndDirectionHard,
      hpHard,
      onlyBeHitGate,
      counterFullAndBeHitGate,
      fovGate,
      aliveAICapGate,
      regulationLevelGate,
    },
    softBonuses: {
      distanceMatched,
      angleMatched,
      hpMatched,
    },
    finalWeight,
    ignoreSkillLoadState: rule.ignoreSkillLoadState,
  };
}

// ── 3. Sliding-Window Skill Rhythm Pressure Budget (sub_A25D5EC) ──────────────

/**
 * Exact model of sub_A25D5EC (called inside sub_A241A48):
 * Counts accepted cast timestamps in (nowSec - windowSec, nowSec].
 * Passes iff budget - (recentCount + max(0, skillCost)) >= 0.
 */
export class SkillRhythmBudgetLimiter {
  readonly enabled: boolean;
  readonly windowSec: number;
  readonly maxBudget: number;
  private readonly castTimestampsSec: number[] = [];
  private readonly rejectedTimestampsSec: number[] = [];

  constructor(params: { readonly enabled: boolean; readonly windowSec: number; readonly maxBudget: number }) {
    this.enabled = params.enabled;
    this.windowSec = Math.max(0, params.windowSec);
    this.maxBudget = Math.max(0, Math.trunc(params.maxBudget));
  }

  countRecent(nowSec: number): number {
    if (!this.enabled) return 0;
    const cutoff = nowSec - this.windowSec;
    let count = 0;
    for (let i = 0; i < this.castTimestampsSec.length; i++) {
      const ts = this.castTimestampsSec[i]!;
      if (ts <= nowSec && ts > cutoff) count += 1;
    }
    return count;
  }

  check(nowSec: number, skillCost: number): { readonly allowed: boolean; readonly remainingBudget: number } {
    const cost = Math.max(0, Math.trunc(skillCost));
    const recent = this.countRecent(nowSec);
    if (cost <= 0) {
      return { allowed: true, remainingBudget: this.maxBudget - recent };
    }
    const rem = this.maxBudget - (recent + cost);
    if (rem >= 0) {
      return { allowed: true, remainingBudget: rem };
    }
    this.rejectedTimestampsSec.push(nowSec);
    return { allowed: false, remainingBudget: rem };
  }

  recordCast(nowSec: number, count: number = 1): void {
    for (let i = 0; i < count; i++) {
      this.castTimestampsSec.push(nowSec);
    }
  }

  getRejectedCount(): number {
    return this.rejectedTimestampsSec.length;
  }
}

// ── 4. Weighted Skill Roulette & Dual-Pool Selection (sub_A2411B0 / sub_A2415A8)

export interface WeightedSkillCandidate {
  readonly skillGroupId: number;
  readonly releaseRuleId: number;
  readonly skillTagId: number;
  readonly weight: number;
  readonly onlyBeHitState?: boolean;
}

/**
 * Exact replica of sub_A2415A8:
 * - Builds prefix sums P[i] = sum_{0..i} weight[k], S = P[n - 1]
 * - Single candidate returns index 0 without calling RNG
 * - Draws 24-bit integer r in [0, 0xFFFFFF], roll = min(S, floor((r / 16777000.0) * (S + 1)))
 * - Selects first i with roll <= P[i] (reproducing exact 0-inclusive candidate-0 bias!).
 */
export function selectWeightedEnemySkill(
  candidates: readonly WeightedSkillCandidate[],
  nextRand24: () => number,
): WeightedSkillCandidate | null {
  const n = candidates.length;
  if (n === 0) return null;
  if (n === 1) return candidates[0]!;

  const prefix: number[] = new Array(n);
  let running = 0;
  for (let i = 0; i < n; i++) {
    running = (running + Math.trunc(candidates[i]!.weight)) | 0;
    prefix[i] = running;
  }
  const total = prefix[n - 1]!;
  let roll = 0;
  if (total >= 0) {
    const r24 = nextRand24() & 0xffffff;
    const raw = Math.trunc(Math.fround((Math.fround(r24 / 16_777_000.0)) * (total + 1)));
    roll = raw > total ? total : raw;
  }
  for (let i = 0; i < n; i++) {
    if (roll <= prefix[i]!) {
      return candidates[i]!;
    }
  }
  return candidates[0]!;
}

/**
 * Exact analytical probabilities of sub_A2415A8 under uniform 24-bit RNG,
 * exposing the exact (W_0 + 1) vs W_k candidate-0 bias and 16777000 saturation.
 */
export function computeExactSkillSelectionProbabilities(
  candidates: readonly WeightedSkillCandidate[],
): readonly { readonly skillGroupId: number; readonly skillTagId: number; readonly weight: number; readonly probability: number }[] {
  const n = candidates.length;
  if (n === 0) return [];
  if (n === 1) {
    const c = candidates[0]!;
    return [{ skillGroupId: c.skillGroupId, skillTagId: c.skillTagId, weight: c.weight, probability: 1 }];
  }
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.trunc(candidates[i]!.weight);
  if (total < 0) {
    return candidates.map((c, idx) => ({
      skillGroupId: c.skillGroupId,
      skillTagId: c.skillTagId,
      weight: c.weight,
      probability: idx === 0 ? 1 : 0,
    }));
  }
  // Exact discrete probability over r in [0, 16777215]:
  // For roll in 0..total, count how many r map to each integer roll
  const denom = total + 1;
  // Exact bucket shares including 0-inclusive candidate-0 and 216 clamped tail states at roll=total:
  const totalStates = 16_777_216;
  const clampedTail = totalStates - 16_777_000; // 216 states where r >= 16777000 -> roll = total
  const perRollApprox = 16_777_000 / denom;
  const out: { readonly skillGroupId: number; readonly skillTagId: number; readonly weight: number; readonly probability: number }[] = [];
  let prevEnd = -1;
  for (let i = 0; i < n; i++) {
    const c = candidates[i]!;
    const w = Math.trunc(c.weight);
    const curEnd = prevEnd + w + (i === 0 ? 1 : 0);
    const intSlots = Math.max(0, curEnd - prevEnd);
    let states = intSlots * perRollApprox;
    if (curEnd >= total && prevEnd < total) {
      states += clampedTail;
    }
    prevEnd = Math.max(prevEnd, curEnd);
    out.push({
      skillGroupId: c.skillGroupId,
      skillTagId: c.skillTagId,
      weight: w,
      probability: states / totalStates,
    });
  }
  return out;
}

/**
 * Mirrors sub_A2411B0: evaluates all off-cooldown skill groups, splitting passing
 * candidates into primary pool and bOnlyBeHitState reaction pool, then rolling each.
 */
export function selectEnemySkillFromPool(params: {
  readonly groups: readonly {
    readonly skillGroupId: number;
    readonly skillTagId: number;
    readonly cooldownRemainingSec: number;
    readonly rule: P7ReleaseRuleDef;
    readonly rhythmCost?: number;
  }[];
  readonly context: P7ReleaseRuleContext;
  readonly rhythmLimiter?: SkillRhythmBudgetLimiter;
  readonly nowSec?: number;
  readonly nextRand24: () => number;
}): {
  readonly primarySelected: WeightedSkillCandidate | null;
  readonly beHitSelected: WeightedSkillCandidate | null;
  readonly eligibleCandidates: readonly WeightedSkillCandidate[];
} {
  const normalPool: WeightedSkillCandidate[] = [];
  const beHitPool: WeightedSkillCandidate[] = [];
  const nowSec = params.nowSec ?? 0;

  for (let i = 0; i < params.groups.length; i++) {
    const g = params.groups[i]!;
    if (g.cooldownRemainingSec > 0) continue;
    const evalRes = evaluateEnemyReleaseRuleV2(g.rule, params.context);
    if (!evalRes.eligible) continue;
    if (params.rhythmLimiter) {
      const lim = params.rhythmLimiter.check(nowSec, g.rhythmCost ?? 1);
      if (!lim.allowed) continue;
    }
    const cand: WeightedSkillCandidate = {
      skillGroupId: g.skillGroupId,
      releaseRuleId: g.rule.id,
      skillTagId: g.skillTagId,
      weight: evalRes.finalWeight,
      onlyBeHitState: g.rule.onlyBeHitState,
    };
    normalPool.push(cand);
    if (g.rule.onlyBeHitState) {
      beHitPool.push(cand);
    }
  }

  const primarySelected = selectWeightedEnemySkill(normalPool, params.nextRand24);
  const beHitSelected =
    beHitPool.length > 0 ? selectWeightedEnemySkill(beHitPool, params.nextRand24) : null;

  return {
    primarySelected,
    beHitSelected,
    eligibleCandidates: normalPool,
  };
}

// ── 5. Group AI Token Pool Service (sub_A2A598C / sub_A2A64C8 / sub_A2A6EA8) ──

export const TOKEN_POOL_TYPE = {
  Attack: 0,
  Counter: 1,
  Idle: 2,
  Awkward: 3,
} as const;

export type TokenPoolType = (typeof TOKEN_POOL_TYPE)[keyof typeof TOKEN_POOL_TYPE];

export interface TokenPoolConfig {
  readonly poolId: number;
  readonly poolType: TokenPoolType;
  readonly tokenCount: number;
  readonly priority: number;
  readonly tokenBlockCdSec: number;
  readonly cdScaleCurve?: readonly FloatCurveKey[];
  readonly minIntervalSec: number;
  readonly maxHoldTimeSec: number;
  readonly resendOnInterrupt: boolean;
  readonly resendCdSec: number;
  /** Evaluated with SQUARED 3D distance (cm^2) per sub_A2A6EA8! */
  readonly distanceScoreCurve?: readonly FloatCurveKey[];
  /** Evaluated with angle to camera/player forward in degrees. */
  readonly angleScoreCurve?: readonly FloatCurveKey[];
  /** Evaluated with monster in-screen duration (sec) per sub_A2A722C. */
  readonly inViewScoreCurve?: readonly FloatCurveKey[];
  readonly hitAllowToken: boolean;
  readonly hitScoreDelta: number;
  readonly multiTokenScoreRatio: number;
  readonly specialStateScores?: readonly {
    readonly state: string;
    readonly allowToken: boolean;
    readonly scoreDelta: number;
  }[];
  readonly monsterTypeScoreBonus?: Readonly<Record<string, number>>;
  readonly monitoredTokenPoolIds?: readonly number[];
  readonly maxTokenListIdleTimeSec?: number;
}

export interface TokenMonsterCandidate {
  readonly monsterUid: number;
  readonly monsterType: string;
  readonly posCm: readonly [number, number, number];
  readonly isBeHit: boolean;
  readonly isOffScreenBlocked: boolean;
  readonly inScreenDurationSec: number;
  readonly activeSpecialStates: readonly string[];
  readonly heldTokenPoolId: number;
  readonly poolIds: readonly number[];
}

interface ActiveTokenSlot {
  monsterUid: number;
  blockCdRemainingSec: number;
  holdTimeRemainingSec: number;
}

interface RuntimeTokenPool {
  readonly config: TokenPoolConfig;
  poolCdRemainingSec: number;
  resendCdRemainingSec: number;
  resendCount: number;
  idleMonitorRemainingSec: number;
  lastHolderUid: number;
  repeatScoreMultiplier: number;
  readonly slots: ActiveTokenSlot[];
  readonly registeredMonsters: number[];
}

export interface TokenGrantEvent {
  readonly poolId: number;
  readonly monsterUid: number;
  readonly score: number;
  readonly worldSec: number;
}

/**
 * Exact replica of SPGroupAITokenService (sub_A2A598C + sub_A2A61F4 + sub_A2A64C8 + sub_A2A6EA8 + sub_A2A722C + sub_A2A745C).
 */
export class GroupAITokenService {
  private readonly pools = new Map<number, RuntimeTokenPool>();
  private readonly orderedPoolIds: number[] = [];

  registerPool(config: TokenPoolConfig): void {
    this.pools.set(config.poolId, {
      config,
      poolCdRemainingSec: 0,
      resendCdRemainingSec: 0,
      resendCount: 0,
      idleMonitorRemainingSec: config.maxTokenListIdleTimeSec ?? 0,
      lastHolderUid: 0,
      repeatScoreMultiplier: 1.0,
      slots: [],
      registeredMonsters: [],
    });
    this.rebuildPriorityOrder();
  }

  registerMonster(monsterUid: number, poolIds: readonly number[]): void {
    for (let i = 0; i < poolIds.length; i++) {
      const pool = this.pools.get(poolIds[i]!);
      if (pool && !pool.registeredMonsters.includes(monsterUid)) {
        pool.registeredMonsters.push(monsterUid);
      }
    }
  }

  private rebuildPriorityOrder(): void {
    this.orderedPoolIds.length = 0;
    const list = [...this.pools.values()];
    list.sort((a, b) => b.config.priority - a.config.priority || a.config.poolId - b.config.poolId);
    for (let i = 0; i < list.length; i++) {
      this.orderedPoolIds.push(list[i]!.config.poolId);
    }
  }

  /**
   * Release a monster's token back to its pool (e.g. attack finished or interrupted).
   * Applies TokenBlockCD * CDScaleCurve(registeredMonsterCount) per sub_A2A61F4.
   */
  returnToken(poolId: number, monsterUid: number, wasInterrupted: boolean = false): boolean {
    const pool = this.pools.get(poolId);
    if (!pool) return false;
    for (let i = 0; i < pool.slots.length; i++) {
      const slot = pool.slots[i]!;
      if (slot.monsterUid === monsterUid) {
        slot.monsterUid = 0;
        slot.holdTimeRemainingSec = 0;
        const scale =
          pool.config.cdScaleCurve && pool.config.cdScaleCurve.length > 0
            ? evaluateUnclampedFloatCurve(pool.config.cdScaleCurve, pool.registeredMonsters.length)
            : 1.0;
        slot.blockCdRemainingSec = pool.config.tokenBlockCdSec * scale;
        if (pool.config.resendOnInterrupt && wasInterrupted) {
          pool.resendCount += 1;
        }
        return true;
      }
    }
    return false;
  }

  /**
   * Exact base score formula from sub_A2A6EA8:
   * - DistanceScoreCurve(distSquaredCm2)  <-- SQUARED 3D distance in cm^2!
   * - + AngleScoreCurve(angleDeg)
   * - BeHit check (!hitAllowToken -> -1; else +hitScoreDelta)
   * - SpecialStateScoreList (!allowToken -> -1; else +scoreDelta)
   * - + MonsterTypeScoreChangeMap[monsterType]
   */
  computeBaseScore(
    pool: TokenPoolConfig,
    monster: TokenMonsterCandidate,
    playerPosCm: readonly [number, number, number],
    camForwardXYZ: readonly [number, number, number],
  ): number {
    const dx = monster.posCm[0] - playerPosCm[0];
    const dy = monster.posCm[1] - playerPosCm[1];
    const dz = monster.posCm[2] - playerPosCm[2];
    const distSq = dx * dx + dy * dy + dz * dz;

    let score = 0;
    if (pool.distanceScoreCurve && pool.distanceScoreCurve.length > 0) {
      score += evaluateUnclampedFloatCurve(pool.distanceScoreCurve, distSq);
    }
    if (pool.angleScoreCurve && pool.angleScoreCurve.length > 0) {
      const dLen = Math.sqrt(distSq);
      const fLen = Math.hypot(camForwardXYZ[0], camForwardXYZ[1], camForwardXYZ[2]) || 1;
      let angleDeg = 0;
      if (dLen > 1e-5) {
        const dot = Math.max(
          -1,
          Math.min(
            1,
            (dx * camForwardXYZ[0] + dy * camForwardXYZ[1] + dz * camForwardXYZ[2]) / (dLen * fLen),
          ),
        );
        angleDeg = Math.acos(dot) * (180 / Math.PI);
      }
      score += evaluateUnclampedFloatCurve(pool.angleScoreCurve, angleDeg);
    }

    if (monster.isBeHit) {
      if (!pool.hitAllowToken) return -1;
      score += pool.hitScoreDelta;
    }

    if (pool.specialStateScores) {
      for (let i = 0; i < pool.specialStateScores.length; i++) {
        const ss = pool.specialStateScores[i]!;
        if (monster.activeSpecialStates.includes(ss.state)) {
          if (!ss.allowToken) return -1;
          score += ss.scoreDelta;
        }
      }
    }

    if (pool.monsterTypeScoreBonus && monster.monsterType in pool.monsterTypeScoreBonus) {
      score += pool.monsterTypeScoreBonus[monster.monsterType]!;
    }

    return score;
  }

  /**
   * Exact InView multiplier from sub_A2A722C.
   */
  computeInViewMultiplier(pool: TokenPoolConfig, monster: TokenMonsterCandidate): number {
    if (monster.isOffScreenBlocked) return -1.0;
    if (pool.inViewScoreCurve && pool.inViewScoreCurve.length > 0) {
      return evaluateUnclampedFloatCurve(pool.inViewScoreCurve, monster.inScreenDurationSec);
    }
    return 1.0;
  }

  /**
   * Advance all pools by dtSec, returning any tokens granted this tick (sub_A2A598C).
   */
  tick(params: {
    readonly dtSec: number;
    readonly worldSec: number;
    readonly playerPosCm: readonly [number, number, number];
    readonly camForwardXYZ: readonly [number, number, number];
    readonly monsters: readonly TokenMonsterCandidate[];
    readonly nextRand24: () => number;
  }): readonly TokenGrantEvent[] {
    const monsterById = new Map<number, TokenMonsterCandidate>();
    for (let i = 0; i < params.monsters.length; i++) {
      monsterById.set(params.monsters[i]!.monsterUid, params.monsters[i]!);
    }

    // Phase 1: sub_A2A61F4 — decay timers & reclaim expired held tokens
    for (let i = 0; i < this.orderedPoolIds.length; i++) {
      const pool = this.pools.get(this.orderedPoolIds[i]!)!;
      pool.poolCdRemainingSec = Math.max(0, pool.poolCdRemainingSec - params.dtSec);
      pool.resendCdRemainingSec = Math.max(0, pool.resendCdRemainingSec - params.dtSec);
      for (let s = pool.slots.length - 1; s >= 0; s--) {
        const slot = pool.slots[s]!;
        slot.blockCdRemainingSec = Math.max(0, slot.blockCdRemainingSec - params.dtSec);
        if (slot.monsterUid > 0) {
          slot.holdTimeRemainingSec -= params.dtSec;
          if (slot.holdTimeRemainingSec <= 0) {
            this.returnToken(pool.config.poolId, slot.monsterUid, false);
          }
        } else if (slot.blockCdRemainingSec <= 0) {
          pool.slots.splice(s, 1);
        }
      }
    }

    const granted: TokenGrantEvent[] = [];
    const grantedThisTick = new Set<number>();

    // Phase 2: sub_A2A598C — normal pools first (poolType != Awkward), then Awkward pools (poolType == 3)
    for (let pass = 0; pass < 2; pass++) {
      const wantAwkward = pass === 1;
      for (let i = 0; i < this.orderedPoolIds.length; i++) {
        const pool = this.pools.get(this.orderedPoolIds[i]!)!;
        const isAwkward = pool.config.poolType === TOKEN_POOL_TYPE.Awkward;
        if (isAwkward !== wantAwkward) continue;

        if (pool.slots.length >= pool.config.tokenCount) continue;

        if (isAwkward) {
          // Monitor MonitoredTokenPoolIDs: reset idle timer if ANY monitored pool has an active holder
          let anyMonitoredActive = false;
          for (const mid of pool.config.monitoredTokenPoolIds ?? []) {
            const mp = this.pools.get(mid);
            if (mp && mp.slots.some((sl) => sl.monsterUid > 0)) {
              anyMonitoredActive = true;
              break;
            }
          }
          if (anyMonitoredActive) {
            pool.idleMonitorRemainingSec = pool.config.maxTokenListIdleTimeSec ?? 0;
            continue;
          }
          pool.idleMonitorRemainingSec = Math.max(0, pool.idleMonitorRemainingSec - params.dtSec);
          if (pool.idleMonitorRemainingSec > 0) continue;
        }

        const canResend =
          pool.config.resendOnInterrupt && pool.resendCount >= 1 && pool.resendCdRemainingSec <= 0;
        if (pool.poolCdRemainingSec > 0 && !canResend) continue;

        const scored: { readonly uid: number; readonly score: number }[] = [];
        for (let m = 0; m < pool.registeredMonsters.length; m++) {
          const uid = pool.registeredMonsters[m]!;
          const mon = monsterById.get(uid);
          if (!mon || mon.heldTokenPoolId > 0 || grantedThisTick.has(uid)) continue;
          if (pool.config.poolType === TOKEN_POOL_TYPE.Counter && !mon.isBeHit) continue;

          let score = this.computeBaseScore(
            pool.config,
            mon,
            params.playerPosCm,
            params.camForwardXYZ,
          );
          const inViewMult = this.computeInViewMultiplier(pool.config, mon);
          if (score < 0 || inViewMult < 0) continue;
          if (score > 0) {
            score *= inViewMult;
            if (score > 0 && pool.lastHolderUid === uid) {
              const nextMult = Math.max(
                pool.config.multiTokenScoreRatio * pool.repeatScoreMultiplier,
                0.01,
              );
              score *= nextMult;
              pool.repeatScoreMultiplier = nextMult;
            }
          }
          if (score >= 0) {
            scored.push({ uid, score: Math.trunc(score) });
          }
        }

        if (scored.length === 0) continue;

        // sub_A2A745C weighted roulette
        const winnerIdx = pickTokenWinnerIndex(scored, params.nextRand24);
        if (winnerIdx < 0 || winnerIdx >= scored.length) continue;

        const winner = scored[winnerIdx]!;
        if (pool.lastHolderUid !== winner.uid) {
          pool.repeatScoreMultiplier = 1.0;
        }
        pool.lastHolderUid = winner.uid;
        pool.slots.push({
          monsterUid: winner.uid,
          blockCdRemainingSec: 0,
          holdTimeRemainingSec: pool.config.maxHoldTimeSec,
        });
        pool.poolCdRemainingSec = pool.config.minIntervalSec;
        if (canResend) {
          pool.resendCdRemainingSec = pool.config.resendCdSec;
          pool.resendCount = Math.max(0, pool.resendCount - 1);
        }
        grantedThisTick.add(winner.uid);
        granted.push({
          poolId: pool.config.poolId,
          monsterUid: winner.uid,
          score: winner.score,
          worldSec: params.worldSec,
        });
      }
    }

    return granted;
  }

  getActiveHolders(poolId: number): readonly number[] {
    const pool = this.pools.get(poolId);
    if (!pool) return [];
    return pool.slots.filter((s) => s.monsterUid > 0).map((s) => s.monsterUid);
  }
}

/**
 * Exact replica of sub_A2A745C:
 * - If sum == 0: uniform random index floor((rand24 / 16777000) * n) clamped to n - 1
 * - Else: threshold = (sum - 0.0001) * (rand24 / 16777000), first index with cumulative > threshold
 */
function pickTokenWinnerIndex(
  scored: readonly { readonly uid: number; readonly score: number }[],
  nextRand24: () => number,
): number {
  const n = scored.length;
  if (n === 0) return -1;
  let total = 0;
  for (let i = 0; i < n; i++) total += scored[i]!.score;
  const r24 = nextRand24() & 0xffffff;
  const u = Math.fround(r24 / 16_777_000.0);
  if (total === 0) {
    const idx = Math.trunc(Math.fround(u * n));
    return idx >= n ? n - 1 : idx;
  }
  const threshold = Math.fround(Math.fround(total - 0.0001) * u);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc = Math.fround(acc + scored[i]!.score);
    if (threshold < acc) return i;
  }
  return -1;
}

// ── 6. 2-Tier SPAI StateMachine + StrategyTree Prototype (sub_A26D0B0 / sub_A2B7DE4)

export type STNodeStatus = 'running' | 'success' | 'failure';

export interface StrategyTreeBlackboard {
  readonly bools: Record<string, boolean>;
  readonly numbers: Record<string, number>;
  readonly strings: Record<string, string>;
}

export type STNodeDef =
  | {
      readonly id: string;
      readonly type: 'selector' | 'sequence';
      readonly children: readonly STNodeDef[];
    }
  | {
      readonly id: string;
      readonly type: 'random_strategy';
      readonly baseWeights: readonly number[];
      readonly enableWeightDecay: boolean;
      readonly weightDecayStep: number;
      readonly regulationWeights?: Readonly<Record<number, readonly number[]>>;
      readonly children: readonly STNodeDef[];
    }
  | {
      readonly id: string;
      readonly type: 'condition_bb';
      readonly key: string;
      readonly expectedBool?: boolean;
      readonly minNumber?: number;
      readonly maxNumber?: number;
      readonly child: STNodeDef;
    }
  | {
      readonly id: string;
      readonly type: 'cooldown';
      readonly cooldownSec: number;
      readonly child: STNodeDef;
    }
  | {
      readonly id: string;
      readonly type: 'do_once';
      readonly child: STNodeDef;
    }
  | {
      readonly id: string;
      readonly type: 'cast_skill';
      readonly skillGroupId: number;
      readonly skillTagId: number;
      readonly resetCounterattack: boolean;
    }
  | {
      readonly id: string;
      readonly type: 'combo_cast';
      readonly steps: readonly {
        readonly skillGroupId: number;
        readonly skillTagId: number;
        readonly resetCounterattack: boolean;
      }[];
    };

export interface AIStateMachineStateDef {
  readonly index: number;
  readonly name: string;
  readonly treeTickIntervalSec: number;
  readonly tree: STNodeDef;
  readonly transitions: readonly {
    /** Lowest priority integer wins per sub_A26D0B0! */
    readonly priority: number;
    readonly targetStateIndex: number;
    readonly conditionKey: string;
    readonly expectedBool?: boolean;
    readonly minNumber?: number;
    readonly maxNumber?: number;
  }[];
}

export interface STExecutionTraceEvent {
  readonly worldSec: number;
  readonly stateName: string;
  readonly nodeId: string;
  readonly action: 'state_enter' | 'random_pick' | 'cast_skill' | 'transition';
  readonly detail: string;
}

/**
 * Exact runtime state for SPStrategyTreeRandomStrategy (sub_A2B7DE4):
 * - Decay chosen child's weight by weightDecayStep upon Success
 * - If all weights <= 0, restore all to baseWeights
 * - When picking child k, restore any OTHER child j != k whose weight <= 0 back to baseWeights[j]!
 */
export class StrategyTreeRandomState {
  readonly baseWeights: number[];
  readonly currentWeights: number[];
  readonly pickCounts: number[];
  readonly enableWeightDecay: boolean;
  readonly weightDecayStep: number;

  constructor(baseWeights: readonly number[], enableWeightDecay: boolean, weightDecayStep: number) {
    this.baseWeights = [...baseWeights];
    this.currentWeights = [...baseWeights];
    this.pickCounts = baseWeights.map(() => 0);
    this.enableWeightDecay = enableWeightDecay;
    this.weightDecayStep = weightDecayStep;
  }

  onChildFinished(childIdx: number, status: STNodeStatus): void {
    if (this.enableWeightDecay && status === 'success' && childIdx >= 0 && childIdx < this.currentWeights.length) {
      this.currentWeights[childIdx] = Math.max(
        this.currentWeights[childIdx]! - this.weightDecayStep,
        0,
      );
    }
  }

  pickNextChild(nextRand24: () => number): number {
    const n = this.currentWeights.length;
    if (n === 0) return -1;

    // If all weights <= 0, restore all to baseWeights (sub_A2B7DE4 L173..184)
    let anyPositive = false;
    for (let i = 0; i < n; i++) {
      if (this.currentWeights[i]! > 0) {
        anyPositive = true;
        break;
      }
    }
    if (!anyPositive) {
      for (let i = 0; i < n; i++) {
        this.currentWeights[i] = this.baseWeights[i] ?? 1.0;
      }
    }

    let sum = 0;
    for (let i = 0; i < n; i++) sum = Math.fround(sum + this.currentWeights[i]!);
    if (sum <= 0) return -1;

    const r24 = nextRand24() & 0xffffff;
    const target = Math.fround(sum * Math.fround(r24 / 16_777_000.0));
    let acc = 0;
    let chosen = -1;
    for (let i = 0; i < n; i++) {
      const w = this.currentWeights[i]!;
      if (w <= 0) continue;
      acc = Math.fround(acc + w);
      if (acc >= target) {
        chosen = i;
        break;
      }
    }
    if (chosen < 0) return -1;

    // Critical sub_A2B7DE4 anti-starvation rule: restore OTHER zeroed siblings immediately
    if (this.enableWeightDecay) {
      for (let k = 0; k < n; k++) {
        if (k !== chosen && this.currentWeights[k]! <= 0) {
          this.currentWeights[k] = this.baseWeights[k] ?? 1.0;
        }
      }
    }
    this.pickCounts[chosen] = (this.pickCounts[chosen] ?? 0) + 1;
    return chosen;
  }
}

/**
 * 2-Tier SPAI StateMachine + StrategyTree Prototype Runner.
 */
export class SPAIStateMachineRunner {
  private readonly states: readonly AIStateMachineStateDef[];
  private readonly rng: SplitMix64;
  private readonly randomStates = new Map<string, StrategyTreeRandomState>();
  private readonly cooldownReadyAt = new Map<string, number>();
  private readonly doOnceDone = new Set<string>();
  private currentStateIdx: number = 0;
  private treeTickAccumSec: number = 0;
  readonly blackboard: StrategyTreeBlackboard = { bools: {}, numbers: {}, strings: {} };
  readonly trace: STExecutionTraceEvent[] = [];
  readonly emittedSkillCasts: {
    readonly worldSec: number;
    readonly stateName: string;
    readonly skillGroupId: number;
    readonly skillTagId: number;
    readonly resetCounterattack: boolean;
  }[] = [];

  constructor(states: readonly AIStateMachineStateDef[], seed: number = 1) {
    this.states = states;
    this.rng = new SplitMix64(BigInt(Math.max(1, Math.trunc(seed))));
  }

  private nextRand24 = (): number => {
    return Number(this.rng.nextUint64() & 0xffffffn);
  };

  getCurrentStateIndex(): number {
    return this.currentStateIdx;
  }

  getRandomState(nodeId: string): StrategyTreeRandomState | undefined {
    return this.randomStates.get(nodeId);
  }

  private evalCondition(
    key: string,
    expectedBool?: boolean,
    minNumber?: number,
    maxNumber?: number,
  ): boolean {
    if (expectedBool !== undefined) {
      return Boolean(this.blackboard.bools[key]) === expectedBool;
    }
    const v = this.blackboard.numbers[key] ?? 0;
    if (minNumber !== undefined && v < minNumber) return false;
    if (maxNumber !== undefined && v > maxNumber) return false;
    return true;
  }

  private evalNode(node: STNodeDef, worldSec: number, stateName: string): STNodeStatus {
    switch (node.type) {
      case 'selector': {
        for (let i = 0; i < node.children.length; i++) {
          const st = this.evalNode(node.children[i]!, worldSec, stateName);
          if (st !== 'failure') return st;
        }
        return 'failure';
      }
      case 'sequence': {
        for (let i = 0; i < node.children.length; i++) {
          const st = this.evalNode(node.children[i]!, worldSec, stateName);
          if (st !== 'success') return st;
        }
        return 'success';
      }
      case 'random_strategy': {
        let rs = this.randomStates.get(node.id);
        if (!rs) {
          const regLvl = this.blackboard.numbers.CombatRegulationLevel;
          const weights =
            regLvl !== undefined && node.regulationWeights && node.regulationWeights[regLvl]
              ? node.regulationWeights[regLvl]!
              : node.baseWeights;
          rs = new StrategyTreeRandomState(weights, node.enableWeightDecay, node.weightDecayStep);
          this.randomStates.set(node.id, rs);
        }
        const idx = rs.pickNextChild(this.nextRand24);
        if (idx < 0 || idx >= node.children.length) return 'failure';
        this.trace.push({
          worldSec,
          stateName,
          nodeId: node.id,
          action: 'random_pick',
          detail: `child=${idx} weights=[${rs.currentWeights.join(',')}]`,
        });
        const status = this.evalNode(node.children[idx]!, worldSec, stateName);
        rs.onChildFinished(idx, status);
        return status;
      }
      case 'condition_bb': {
        if (!this.evalCondition(node.key, node.expectedBool, node.minNumber, node.maxNumber)) {
          return 'failure';
        }
        return this.evalNode(node.child, worldSec, stateName);
      }
      case 'cooldown': {
        const ready = this.cooldownReadyAt.get(node.id) ?? -Infinity;
        if (worldSec + 1e-6 < ready) return 'failure';
        const status = this.evalNode(node.child, worldSec, stateName);
        if (status === 'success') {
          this.cooldownReadyAt.set(node.id, worldSec + node.cooldownSec);
        }
        return status;
      }
      case 'do_once': {
        if (this.doOnceDone.has(node.id)) return 'failure';
        const status = this.evalNode(node.child, worldSec, stateName);
        if (status === 'success') this.doOnceDone.add(node.id);
        return status;
      }
      case 'cast_skill': {
        this.emittedSkillCasts.push({
          worldSec,
          stateName,
          skillGroupId: node.skillGroupId,
          skillTagId: node.skillTagId,
          resetCounterattack: node.resetCounterattack,
        });
        this.trace.push({
          worldSec,
          stateName,
          nodeId: node.id,
          action: 'cast_skill',
          detail: `group=${node.skillGroupId} tag=${node.skillTagId}`,
        });
        return 'success';
      }
      case 'combo_cast': {
        for (let i = 0; i < node.steps.length; i++) {
          const s = node.steps[i]!;
          this.emittedSkillCasts.push({
            worldSec,
            stateName,
            skillGroupId: s.skillGroupId,
            skillTagId: s.skillTagId,
            resetCounterattack: s.resetCounterattack,
          });
        }
        return 'success';
      }
    }
  }

  /**
   * Mirrors SPAIStateMachineManager::Tick (sub_A26D0B0):
   * 1. Accumulate tree tick timer; when >= interval, tick active StrategyTree and reset to 0.
   * 2. Evaluate all outgoing transitions; select the passing transition with LOWEST priority integer.
   * 3. On transition, exit current tree & enter target state resetting tree tick accumulator.
   */
  tick(dtSec: number, worldSec: number): void {
    const st = this.states[this.currentStateIdx];
    if (!st) return;

    this.treeTickAccumSec += dtSec;
    if (this.treeTickAccumSec + 1e-7 >= st.treeTickIntervalSec) {
      this.evalNode(st.tree, worldSec, st.name);
      this.treeTickAccumSec = 0;
    }

    let bestTarget = -1;
    let bestPriority = 0x7fffffff;
    for (let i = 0; i < st.transitions.length; i++) {
      const tr = st.transitions[i]!;
      if (
        this.evalCondition(tr.conditionKey, tr.expectedBool, tr.minNumber, tr.maxNumber) &&
        tr.priority < bestPriority
      ) {
        bestPriority = tr.priority;
        bestTarget = tr.targetStateIndex;
      }
    }

    if (bestTarget >= 0 && bestTarget < this.states.length) {
      const nextState = this.states[bestTarget]!;
      this.trace.push({
        worldSec,
        stateName: st.name,
        nodeId: `fsm:${st.index}->${nextState.index}`,
        action: 'transition',
        detail: `${st.name} -> ${nextState.name} (priority=${bestPriority})`,
      });
      this.currentStateIdx = bestTarget;
      this.treeTickAccumSec = 0;
    }
  }
}
