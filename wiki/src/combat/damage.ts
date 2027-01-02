/**
 * 7-route damage, heal, shield absorption, lock-1-HP, and resonance crit engine.
 *
 * Implements exact Release 1.0 formulas verified in TheoryCrafting v4.0 & IDA:
 *   1. Normal Direct (常规直伤)
 *   2. Pursuit Direct (追击直伤 — stun switch + Lv.1~120 flat coeff + breakDefLoss)
 *   3. Normal DoT (常规持续伤害)
 *   4. True Damage (真实伤害 — still absorbed by shields!)
 *   5. Resonance Instant (谐振瞬伤 — resonanceRes AFTER shield, SplitMix64 resonance crit)
 *   6. Resonance DoT (谐振持续伤害 — resonanceRes BEFORE shield, skips state & final)
 *   7. Heal (治疗 — bilateral heal bonuses, effective vs overheal, preserves fraction)
 */

import { distribution, resonanceWeights } from '../data/resonance.mjs';
import {
  FIXED_SCALE,
  SplitMix64,
  displayDamageCeil,
  mulDiv10000Trunc,
  roundToFixed10000,
} from './math.ts';

export const DAMAGE_ROUTE = {
  Normal: 'Normal',
  Pursuit: 'Pursuit',
  NormalDot: 'NormalDot',
  TrueDamage: 'Truth_Damage',
  ResonanceInstant: 'AbnElement_Damage',
  ResonanceDot: 'AbnElement_Dot',
  Heal: 'Heal',
} as const;

export type DamageRoute = (typeof DAMAGE_ROUTE)[keyof typeof DAMAGE_ROUTE];

export const CRIT_POLICY = {
  Roll: 'roll',
  ForcedCrit: 'forced_crit',
  ForcedNonCrit: 'forced_non_crit',
  ExpectedValue: 'expected_value',
} as const;

export type CritPolicy = (typeof CRIT_POLICY)[keyof typeof CRIT_POLICY];

export interface ShieldInstance {
  readonly id: string;
  readonly isTeamShield: boolean;
  remaining: number;
  readonly absorbFactor?: number;
  /** Optional shield table ID when materialized by a Buff (e.g. 150202, 5114801). */
  readonly shieldId?: number;
  /** Source kind distinguishing buff-bound shields from independent affix/initial shields. */
  readonly sourceKind?: 'buff' | 'affix' | 'initial';
  /** Active BuffInstance IDs sustaining this shield pool entry (for sourceKind === 'buff'). */
  readonly boundBuffInstanceIds?: Set<number>;
  /** Deduplication key for AllTeam buff application within the same tick/cast. */
  lastMaterializedKey?: string;
}

export interface TargetSurvivalState {
  maxHp: number;
  currentHp: number;
  readonly lockOneHp: boolean;
  readonly teamShields: ShieldInstance[];
  readonly personalShields: ShieldInstance[];
}

export interface DamageInput {
  readonly route: DamageRoute;
  readonly attackerLevel: number;
  /** Source attribute value as decimal float (e.g. ATK=1664.3586, MAXHP=25000). */
  readonly sourceValue: number;
  readonly baseScale: number;
  readonly baseFlat: number;
  readonly summonExtraScale?: number;
  readonly scaleAmp?: number;
  readonly scaleAdd?: number;
  readonly extraFlat?: number;
  /** Pursuit flat-damage Lv.1..120 coefficient (defaults to 1.0 if omitted). */
  readonly pursuitLevelCoeff?: number;
  readonly resonanceLevelCoeff?: number;
  readonly stacks?: number;
  // Defense
  readonly targetDef: number;
  readonly ignoreDefRatio?: number;
  // Tier 2: Damage Add pool
  readonly dmgAdd?: number;
  readonly dmgSub?: number;
  readonly targetVuln?: number;
  readonly targetDmgRed?: number;
  // Tier 3: Damage Deepen pool
  readonly deepenAdd?: number;
  readonly deepenSub?: number;
  // Element & Resonance Resistance
  readonly elemPen?: number;
  readonly targetElemRes?: number;
  readonly resPen?: number;
  readonly targetResRes?: number;
  // Crit & Non-Break
  readonly critChanceBp?: number;
  readonly critDamageBp?: number;
  readonly targetCritDamageResBp?: number;
  readonly critPolicy: CritPolicy;
  readonly nonBreakDmgRatio?: number;
  readonly charBreakCoeffRatio?: number;
  // Resonance Crit (for AbnElement_Damage / AbnElement_Dot)
  readonly resonanceCritRateBp?: number;
  readonly resonanceCritAmpBp?: number;
  // Target State & Defense Reactions
  readonly targetStunned?: boolean;
  readonly targetNormalDmgRed?: number;
  readonly targetStunDmgAmp?: number;
  readonly targetBreakDefLoss?: number; // e.g. 1.50 for 150%
  readonly defuseReduction?: number;
  // Tier 4: Final Damage, Part, Block
  readonly finalDmgAdd?: number;
  readonly finalDmgSub?: number;
  readonly finalFlatNet?: number;
  readonly partMult?: number;
  readonly blockReduction?: number;
  readonly partBreakBonus?: number;
  readonly difficultyMult?: number;
  /** Phase C1: Official Offensive Assist per-hit 0.96 damage factor (trunc4 precision; skipped for Heal). */
  readonly offensiveAssist?: boolean;
  // Heal-only bilateral bonuses
  readonly healerOutHealBonus?: number;
  readonly targetInHealBonus?: number;
  // Optional RNG stream & mutable target survival state
  readonly rng?: SplitMix64;
  readonly targetSurvival?: TargetSurvivalState;
}

export interface DamageBreakdown {
  readonly route: DamageRoute;
  readonly sourceValue: number;
  readonly defZone: number;
  readonly ignoreDefRatio: number;
  readonly baseScale: number;
  readonly effectiveScale: number;
  readonly baseFlat: number;
  readonly extraFlat: number;
  readonly pursuitLevelCoeff: number;
  readonly resonanceLevelCoeff: number;
  readonly stacks: number;
  readonly tier2Mult: number;
  readonly tier2AtkAdd: number;
  readonly tier2DefSub: number;
  readonly tier3Mult: number;
  readonly tier3AtkExtra: number;
  readonly tier3DefLess: number;
  readonly elemResMult: number;
  readonly elemPen: number;
  readonly targetElemRes: number;
  readonly resResMult: number;
  readonly resPen: number;
  readonly targetResRes: number;
  readonly critTriggered: boolean;
  readonly critMult: number;
  readonly nonBreakBonus: number;
  readonly stateMult: number;
  readonly preShieldDamage: number;
  readonly shieldAbsorbed: number;
  readonly postShieldRemainder: number;
  readonly finalMult: number;
  readonly finalAtkRate: number;
  readonly finalDefSubRate: number;
  readonly finalFlatNet: number;
  readonly partMult: number;
  readonly blockRemain: number;
  readonly partBreakBonus: number;
  readonly difficultyMult: number;
  readonly finalDamageRaw: number;
  readonly popupDamage: number;
  readonly actualHpLoss: number;
  readonly overkillDamage: number;
  readonly lockedAtOneHp: boolean;
  readonly healerOutHealBonus: number;
  readonly targetInHealBonus: number;
  readonly effectiveHeal: number;
  readonly overheal: number;
}

export interface MutableDamageBreakdown {
  route: DamageRoute;
  sourceValue: number;
  defZone: number;
  ignoreDefRatio: number;
  baseScale: number;
  effectiveScale: number;
  baseFlat: number;
  extraFlat: number;
  pursuitLevelCoeff: number;
  resonanceLevelCoeff: number;
  stacks: number;
  tier2Mult: number;
  tier2AtkAdd: number;
  tier2DefSub: number;
  tier3Mult: number;
  tier3AtkExtra: number;
  tier3DefLess: number;
  elemResMult: number;
  elemPen: number;
  targetElemRes: number;
  resResMult: number;
  resPen: number;
  targetResRes: number;
  critTriggered: boolean;
  critMult: number;
  nonBreakBonus: number;
  stateMult: number;
  preShieldDamage: number;
  shieldAbsorbed: number;
  postShieldRemainder: number;
  finalMult: number;
  finalAtkRate: number;
  finalDefSubRate: number;
  finalFlatNet: number;
  partMult: number;
  blockRemain: number;
  partBreakBonus: number;
  difficultyMult: number;
  finalDamageRaw: number;
  popupDamage: number;
  actualHpLoss: number;
  overkillDamage: number;
  lockedAtOneHp: boolean;
  healerOutHealBonus: number;
  targetInHealBonus: number;
  effectiveHeal: number;
  overheal: number;
}

export function createMutableDamageBreakdown(): MutableDamageBreakdown {
  return {
    route: DAMAGE_ROUTE.Normal,
    sourceValue: 0,
    defZone: 1,
    ignoreDefRatio: 0,
    baseScale: 0,
    effectiveScale: 0,
    baseFlat: 0,
    extraFlat: 0,
    pursuitLevelCoeff: 1,
    resonanceLevelCoeff: 1,
    stacks: 1,
    tier2Mult: 1,
    tier2AtkAdd: 0,
    tier2DefSub: 0,
    tier3Mult: 1,
    tier3AtkExtra: 0,
    tier3DefLess: 0,
    elemResMult: 1,
    elemPen: 0,
    targetElemRes: 0,
    resResMult: 1,
    resPen: 0,
    targetResRes: 0,
    critTriggered: false,
    critMult: 1,
    nonBreakBonus: 0,
    stateMult: 1,
    preShieldDamage: 0,
    shieldAbsorbed: 0,
    postShieldRemainder: 0,
    finalMult: 1,
    finalAtkRate: 0,
    finalDefSubRate: 0,
    finalFlatNet: 0,
    partMult: 1,
    blockRemain: 1,
    partBreakBonus: 0,
    difficultyMult: 1,
    finalDamageRaw: 0,
    popupDamage: 0,
    actualHpLoss: 0,
    overkillDamage: 0,
    lockedAtOneHp: false,
    healerOutHealBonus: 0,
    targetInHealBonus: 0,
    effectiveHeal: 0,
    overheal: 0,
  };
}

const MAX_POPUP_DAMAGE = 900_000_000;
const NEGATIVE_MAIN_FALLBACK = 9_999_999;
const ZERO_THRESHOLD = 1e-8;

export const OFFENSIVE_ASSIST_DAMAGE_MULT = 0.96;
export const OFFENSIVE_ASSIST_DAMAGE_BP = 9_600;

export function trunc4(v: number): number {
  return Math.trunc(v * FIXED_SCALE) / FIXED_SCALE;
}

export function applyOffensiveAssistDamageTrunc4(rawDamage: number): number {
  if (rawDamage <= 0) return 0;
  return Math.trunc(rawDamage * OFFENSIVE_ASSIST_DAMAGE_BP) / FIXED_SCALE;
}

export function roundHalfUp4(v: number): number {
  return Math.floor(v * FIXED_SCALE + 0.5) / FIXED_SCALE;
}

/**
 * Compute exact defense zone:
 *   levelBase = 10 * attackerLevel + 200
 *   effDef = trunc4(targetDef * (1 - clamp(ignoreDef, 0, 1)))
 *   defZone = trunc4(levelBase / (levelBase + effDef))
 */
export function computeDefenseZone(
  attackerLevel: number,
  targetDef: number,
  ignoreDefRatio: number = 0,
): number {
  const levelBase = 10 * attackerLevel + 200;
  const clampedIgnore = Math.max(0, Math.min(1, ignoreDefRatio));
  const effDef = trunc4(targetDef * (1 - clampedIgnore));
  const denom = levelBase + effDef;
  if (denom <= 1e-6) return 1.0;
  return trunc4(levelBase / denom);
}

/**
 * Compute resonance resistance multiplier:
 *   M_res = 1 + roundHalfUp4((resPen - targetResRes) / 2)
 */
export function computeResonanceResMult(resPen: number = 0, targetResRes: number = 0): number {
  return 1 + roundHalfUp4((resPen - targetResRes) / 2);
}

/**
 * Compute newly added shield value per TheoryCrafting §2.9:
 *   shieldScale4 = roundHalfUp4(scale), baseInt = trunc(basePerStack)
 *   added = (trunc4(sourceValue * shieldScale4) + baseInt) * addedStacks
 */
export function computeShieldAmount(
  sourceValue: number,
  shieldScale: number,
  basePerStack: number,
  addedStacks: number = 1,
): number {
  const scale4 = roundHalfUp4(shieldScale);
  const baseInt = Math.trunc(basePerStack);
  const perStack = trunc4(sourceValue * scale4) + baseInt;
  return perStack * Math.max(0, addedStacks);
}

/**
 * Resolve normal crit via SplitMix64 `% 10001` (exact p = (critChanceBp + 1) / 10001).
 */
export function resolveNormalCrit(
  critChanceBp: number,
  critDamageBp: number,
  targetCritDamageResBp: number,
  policy: CritPolicy,
  rng?: SplitMix64,
): { readonly triggered: boolean; readonly mult: number } {
  const triggered = resolveNormalCritFast(
    critChanceBp,
    critDamageBp,
    targetCritDamageResBp,
    policy,
    rng,
    SCRATCH_CRIT_F64,
  );
  return { triggered, mult: SCRATCH_CRIT_F64[0]! };
}

/**
 * Resolve resonance crit multiplier using verified resonance.mjs tables + SplitMix64 two-stage % 10001.
 */
export function resolveResonanceCrit(
  rateBp: number,
  ampBp: number,
  policy: CritPolicy,
  rng?: SplitMix64,
): { readonly triggered: boolean; readonly mult: number } {
  if (policy === CRIT_POLICY.ForcedNonCrit) {
    return { triggered: false, mult: 1.0 };
  }
  const clampedRate = Math.max(0, Math.min(10_000, Math.trunc(rateBp)));
  const clampedAmp = Math.max(0, Math.trunc(ampBp));

  if (policy === CRIT_POLICY.ExpectedValue) {
    const rows = distribution(clampedAmp, clampedRate);
    const mean = rows.reduce((sum, r) => sum + r.x * r.f, 0);
    return { triggered: false, mult: mean };
  }

  const { offset, weights } = resonanceWeights(clampedAmp);
  if (policy === CRIT_POLICY.ForcedCrit) {
    // Expected tier conditional on crit when no RNG, or highest-weight tier
    const rows = distribution(clampedAmp, 10_000);
    const meanCrit = rows.reduce((sum, r) => sum + r.x * r.c, 0);
    return { triggered: true, mult: meanCrit };
  }

  if (!rng) {
    throw new Error('SplitMix64 rng instance required for resonance crit roll');
  }
  // Stage 1: trigger check (roll in 0..10000 <= rateBp)
  const roll1 = rng.nextMod(10_001);
  if (roll1 > clampedRate) {
    return { triggered: false, mult: 1.0 };
  }
  // Stage 2: tier pick from weights over 0..10000 (inclusive upper bound per resonance.mjs: x = 1 + offset + i)
  const roll2 = rng.nextMod(10_001);
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]!;
    if (roll2 <= acc) {
      return { triggered: true, mult: 1 + offset + i };
    }
  }
  return { triggered: true, mult: 1 + offset + weights.length - 1 };
}

/**
 * Consume shields in exact engine order:
 *   Team shields (FIFO) -> Personal shields (FIFO).
 *   Fragile shatter: remaining < 1.0 shatters cleanly to 0 with 0 overflow!
 */
function consumeShieldPoolInto(
  pool: ShieldInstance[],
  rem: number,
  absorbedAcc: number,
  out: Float64Array,
): void {
  for (let i = 0; i < pool.length && rem > ZERO_THRESHOLD; ) {
    const sh = pool[i]!;
    const k = sh.absorbFactor ?? 1.0;
    if (k <= 0 || sh.remaining <= ZERO_THRESHOLD) {
      i += 1;
      continue;
    }
    const scaledIncoming = rem * k;
    if (sh.remaining >= scaledIncoming) {
      sh.remaining -= scaledIncoming;
      absorbedAcc += rem;
      rem = 0;
      // Fragile shatter: shield with remaining strictly < 1.0 breaks with 0 overflow
      if (sh.remaining < 1.0) {
        sh.remaining = 0;
        pool.splice(i, 1);
      } else {
        i += 1;
      }
    } else {
      const absorbedDmg = sh.remaining / k;
      absorbedAcc += absorbedDmg;
      rem = Math.max(0, (scaledIncoming - sh.remaining) / k);
      sh.remaining = 0;
      pool.splice(i, 1);
    }
  }
  out[0] = absorbedAcc;
  out[1] = rem;
}

const SCRATCH_SHIELD_F64 = new Float64Array(2);
const SCRATCH_CRIT_F64 = new Float64Array(2);

function absorbWithShieldsFast(
  incomingDamage: number,
  survival: TargetSurvivalState | undefined,
  outF64: Float64Array,
): void {
  if (!survival || incomingDamage <= 0) {
    outF64[0] = 0;
    outF64[1] = incomingDamage > 0 ? incomingDamage : 0;
    return;
  }
  if (survival.teamShields.length === 0 && survival.personalShields.length === 0) {
    outF64[0] = 0;
    outF64[1] = incomingDamage;
    return;
  }
  outF64[0] = 0;
  outF64[1] = incomingDamage;
  if (survival.teamShields.length > 0) {
    consumeShieldPoolInto(survival.teamShields, outF64[1]!, outF64[0]!, outF64);
  }
  if (survival.personalShields.length > 0 && outF64[1]! > ZERO_THRESHOLD) {
    consumeShieldPoolInto(survival.personalShields, outF64[1]!, outF64[0]!, outF64);
  }
}

export function absorbWithShields(
  incomingDamage: number,
  survival?: TargetSurvivalState,
): { readonly absorbed: number; readonly remainder: number } {
  absorbWithShieldsFast(incomingDamage, survival, SCRATCH_SHIELD_F64);
  return { absorbed: SCRATCH_SHIELD_F64[0]!, remainder: SCRATCH_SHIELD_F64[1]! };
}

function resolveNormalCritFast(
  critChanceBp: number,
  critDamageBp: number,
  targetCritDamageResBp: number,
  policy: CritPolicy,
  rng: SplitMix64 | undefined,
  outF64: Float64Array,
): boolean {
  const netCritDmg = Math.max(0, (critDamageBp - targetCritDamageResBp) / FIXED_SCALE);
  const critMult = 1 + netCritDmg;
  if (policy === CRIT_POLICY.ForcedNonCrit) {
    outF64[0] = 1.0;
    return false;
  }
  if (policy === CRIT_POLICY.ForcedCrit) {
    outF64[0] = critMult;
    return true;
  }
  const clampedChanceBp = Math.max(0, Math.min(10_000, Math.trunc(critChanceBp)));
  if (policy === CRIT_POLICY.ExpectedValue) {
    const p = (clampedChanceBp + 1) / 10_001;
    outF64[0] = 1 + p * netCritDmg;
    return false;
  }
  if (!rng) {
    throw new Error('SplitMix64 rng instance required when critPolicy="roll"');
  }
  const roll = rng.nextMod(10_001);
  const triggered = roll <= clampedChanceBp;
  outF64[0] = triggered ? critMult : 1.0;
  return triggered;
}

function applyHpDeductionInto(
  eventDamage: number,
  survival: TargetSurvivalState | undefined,
  out: MutableDamageBreakdown,
): void {
  if (!survival || eventDamage <= 0) {
    out.actualHpLoss = eventDamage > 0 ? eventDamage : 0;
    out.overkillDamage = 0;
    out.lockedAtOneHp = false;
    return;
  }
  if (survival.lockOneHp) {
    const maxAllowedLoss = Math.max(0, survival.currentHp - 1);
    const actual = Math.min(eventDamage, maxAllowedLoss);
    const locked = eventDamage > maxAllowedLoss;
    survival.currentHp = Math.max(1, survival.currentHp - actual);
    out.actualHpLoss = actual;
    out.overkillDamage = 0;
    out.lockedAtOneHp = locked;
    return;
  }
  const actual = Math.min(eventDamage, survival.currentHp);
  const overkill = Math.max(0, eventDamage - survival.currentHp);
  survival.currentHp = Math.max(0, survival.currentHp - actual);
  out.actualHpLoss = actual;
  out.overkillDamage = overkill;
  out.lockedAtOneHp = false;
}

/**
 * Settle one hit / tick / heal into a caller-provided MutableDamageBreakdown (zero-allocation).
 */
export function settleDamageInto(
  input: DamageInput,
  out: MutableDamageBreakdown,
): DamageBreakdown {
  const route = input.route;
  const stacks = input.stacks ?? 1;
  const summonScale = input.summonExtraScale ?? 0;
  const scaleAmp = input.scaleAmp ?? 0;
  const scaleAdd = input.scaleAdd ?? 0;
  const extraFlat = input.extraFlat ?? 0;
  const effScale = (input.baseScale + summonScale) * (1 + scaleAmp) + scaleAdd;
  const diffMult = input.difficultyMult ?? 1.0;
  const applyOa = input.offensiveAssist === true;

  // Route 7: Heal (preserves fractional precision, splits effective vs overheal)
  if (route === DAMAGE_ROUTE.Heal) {
    let baseMain = input.sourceValue * input.baseScale + input.baseFlat;
    if (baseMain < 0) baseMain = NEGATIVE_MAIN_FALLBACK;
    const outBonusRate = input.healerOutHealBonus ?? 0;
    const inBonusRate = input.targetInHealBonus ?? 0;
    const outBonus = 1 + outBonusRate;
    const inBonus = 1 + inBonusRate;
    const totalHeal = Math.max(0, baseMain * outBonus * inBonus * stacks);
    let effectiveHeal = totalHeal;
    let overheal = 0;
    if (input.targetSurvival) {
      const missing = Math.max(0, input.targetSurvival.maxHp - input.targetSurvival.currentHp);
      effectiveHeal = Math.min(totalHeal, missing);
      overheal = Math.max(0, totalHeal - effectiveHeal);
      input.targetSurvival.currentHp += effectiveHeal;
    }
    out.route = route;
    out.sourceValue = input.sourceValue;
    out.defZone = 1;
    out.ignoreDefRatio = 0;
    out.baseScale = input.baseScale;
    out.effectiveScale = input.baseScale;
    out.baseFlat = input.baseFlat;
    out.extraFlat = 0;
    out.pursuitLevelCoeff = 1;
    out.resonanceLevelCoeff = 1;
    out.stacks = stacks;
    out.tier2Mult = outBonus;
    out.tier2AtkAdd = outBonusRate;
    out.tier2DefSub = 0;
    out.tier3Mult = inBonus;
    out.tier3AtkExtra = inBonusRate;
    out.tier3DefLess = 0;
    out.elemResMult = 1;
    out.elemPen = 0;
    out.targetElemRes = 0;
    out.resResMult = 1;
    out.resPen = 0;
    out.targetResRes = 0;
    out.critTriggered = false;
    out.critMult = 1;
    out.nonBreakBonus = 0;
    out.stateMult = 1;
    out.preShieldDamage = 0;
    out.shieldAbsorbed = 0;
    out.postShieldRemainder = 0;
    out.finalMult = 1;
    out.finalAtkRate = 0;
    out.finalDefSubRate = 0;
    out.finalFlatNet = 0;
    out.partMult = 1;
    out.blockRemain = 1;
    out.partBreakBonus = 0;
    out.difficultyMult = 1;
    out.finalDamageRaw = 0;
    out.popupDamage = 0;
    out.actualHpLoss = 0;
    out.overkillDamage = 0;
    out.lockedAtOneHp = false;
    out.healerOutHealBonus = outBonusRate;
    out.targetInHealBonus = inBonusRate;
    out.effectiveHeal = effectiveHeal;
    out.overheal = overheal;
    return out;
  }

  // Route 4: True Damage (skips def/crit/tier2-4/res, STILL absorbed by shields, applies part)
  if (route === DAMAGE_ROUTE.TrueDamage) {
    const rawPreShield = Math.max(
      0,
      input.sourceValue * (input.baseScale + summonScale) + input.baseFlat,
    );
    absorbWithShieldsFast(rawPreShield, input.targetSurvival, SCRATCH_SHIELD_F64);
    const absorbed = SCRATCH_SHIELD_F64[0]!;
    const remainder = SCRATCH_SHIELD_F64[1]!;
    const partMult = input.partMult ?? 1.0;
    const partBreak = input.partBreakBonus ?? 0;
    const rawAfterDiff = (remainder * partMult + partBreak) * diffMult;
    const finalRaw = applyOa ? applyOffensiveAssistDamageTrunc4(rawAfterDiff) : rawAfterDiff;
    const popup =
      finalRaw > ZERO_THRESHOLD
        ? displayDamageCeil(Math.min(MAX_POPUP_DAMAGE, Math.max(1, finalRaw)))
        : 0;
    out.route = route;
    out.sourceValue = input.sourceValue;
    out.defZone = 1;
    out.ignoreDefRatio = 0;
    out.baseScale = input.baseScale;
    out.effectiveScale = input.baseScale + summonScale;
    out.baseFlat = input.baseFlat;
    out.extraFlat = 0;
    out.pursuitLevelCoeff = 1;
    out.resonanceLevelCoeff = 1;
    out.stacks = stacks;
    out.tier2Mult = 1;
    out.tier2AtkAdd = 0;
    out.tier2DefSub = 0;
    out.tier3Mult = 1;
    out.tier3AtkExtra = 0;
    out.tier3DefLess = 0;
    out.elemResMult = 1;
    out.elemPen = 0;
    out.targetElemRes = 0;
    out.resResMult = 1;
    out.resPen = 0;
    out.targetResRes = 0;
    out.critTriggered = false;
    out.critMult = 1;
    out.nonBreakBonus = 0;
    out.stateMult = 1;
    out.preShieldDamage = rawPreShield;
    out.shieldAbsorbed = absorbed;
    out.postShieldRemainder = remainder;
    out.finalMult = 1;
    out.finalAtkRate = 0;
    out.finalDefSubRate = 0;
    out.finalFlatNet = 0;
    out.partMult = partMult;
    out.blockRemain = 1;
    out.partBreakBonus = partBreak;
    out.difficultyMult = diffMult;
    out.finalDamageRaw = finalRaw;
    out.popupDamage = popup;
    applyHpDeductionInto(finalRaw, input.targetSurvival, out);
    out.healerOutHealBonus = 0;
    out.targetInHealBonus = 0;
    out.effectiveHeal = 0;
    out.overheal = 0;
    return out;
  }

  const tier2AtkAdd = (input.dmgAdd ?? 0) - (input.dmgSub ?? 0);
  const tier2DefSub = (input.targetDmgRed ?? 0) - (input.targetVuln ?? 0);
  const tier2Mult = Math.max(0, 1 + tier2AtkAdd - tier2DefSub);
  const tier3AtkExtra = input.deepenAdd ?? 0;
  const tier3DefLess = input.deepenSub ?? 0;
  const tier3Mult = Math.max(0, 1 + tier3AtkExtra - tier3DefLess);
  const elemPen = input.elemPen ?? 0;
  const targetElemRes = input.targetElemRes ?? 0;
  const elemResMult = Math.max(0, 1 + elemPen - targetElemRes);

  // Route 3: Normal DoT (skips def/crit/state/final; eats tier2/tier3/elemRes * stacks -> shield)
  if (route === DAMAGE_ROUTE.NormalDot) {
    const baseMain = input.sourceValue * effScale + (input.baseFlat + extraFlat);
    const preShield = Math.max(0, baseMain * tier2Mult * tier3Mult * elemResMult * stacks);
    absorbWithShieldsFast(preShield, input.targetSurvival, SCRATCH_SHIELD_F64);
    const absorbed = SCRATCH_SHIELD_F64[0]!;
    const remainder = SCRATCH_SHIELD_F64[1]!;
    const rawAfterDiff = remainder * diffMult;
    const finalRaw = applyOa ? applyOffensiveAssistDamageTrunc4(rawAfterDiff) : rawAfterDiff;
    const popup =
      finalRaw > ZERO_THRESHOLD
        ? displayDamageCeil(Math.min(MAX_POPUP_DAMAGE, Math.max(1, finalRaw)))
        : 0;
    out.route = route;
    out.sourceValue = input.sourceValue;
    out.defZone = 1;
    out.ignoreDefRatio = 0;
    out.baseScale = input.baseScale;
    out.effectiveScale = effScale;
    out.baseFlat = input.baseFlat;
    out.extraFlat = extraFlat;
    out.pursuitLevelCoeff = 1;
    out.resonanceLevelCoeff = 1;
    out.stacks = stacks;
    out.tier2Mult = tier2Mult;
    out.tier2AtkAdd = tier2AtkAdd;
    out.tier2DefSub = tier2DefSub;
    out.tier3Mult = tier3Mult;
    out.tier3AtkExtra = tier3AtkExtra;
    out.tier3DefLess = tier3DefLess;
    out.elemResMult = elemResMult;
    out.elemPen = elemPen;
    out.targetElemRes = targetElemRes;
    out.resResMult = 1;
    out.resPen = 0;
    out.targetResRes = 0;
    out.critTriggered = false;
    out.critMult = 1;
    out.nonBreakBonus = 0;
    out.stateMult = 1;
    out.preShieldDamage = preShield;
    out.shieldAbsorbed = absorbed;
    out.postShieldRemainder = remainder;
    out.finalMult = 1;
    out.finalAtkRate = 0;
    out.finalDefSubRate = 0;
    out.finalFlatNet = 0;
    out.partMult = 1;
    out.blockRemain = 1;
    out.partBreakBonus = 0;
    out.difficultyMult = diffMult;
    out.finalDamageRaw = finalRaw;
    out.popupDamage = popup;
    applyHpDeductionInto(finalRaw, input.targetSurvival, out);
    out.healerOutHealBonus = 0;
    out.targetInHealBonus = 0;
    out.effectiveHeal = 0;
    out.overheal = 0;
    return out;
  }

  // Route 6: Resonance DoT (resRes BEFORE shield, skips state & tier4 final)
  if (route === DAMAGE_ROUTE.ResonanceDot) {
    const resPen = input.resPen ?? 0;
    const targetResRes = input.targetResRes ?? 0;
    const resResMult = computeResonanceResMult(resPen, targetResRes);
    const resCrit = resolveResonanceCrit(
      input.resonanceCritRateBp ?? 500,
      input.resonanceCritAmpBp ?? 5000,
      input.critPolicy,
      input.rng,
    );
    const resLv = input.resonanceLevelCoeff ?? 1.0;
    const baseMain = input.sourceValue * resLv * effScale + (input.baseFlat + extraFlat);
    const preShield = Math.max(
      0,
      baseMain * tier2Mult * tier3Mult * elemResMult * resResMult * stacks * resCrit.mult,
    );
    absorbWithShieldsFast(preShield, input.targetSurvival, SCRATCH_SHIELD_F64);
    const absorbed = SCRATCH_SHIELD_F64[0]!;
    const remainder = SCRATCH_SHIELD_F64[1]!;
    const rawAfterDiff = remainder * diffMult;
    const finalRaw = applyOa ? applyOffensiveAssistDamageTrunc4(rawAfterDiff) : rawAfterDiff;
    const popup =
      finalRaw > ZERO_THRESHOLD
        ? displayDamageCeil(Math.min(MAX_POPUP_DAMAGE, Math.max(1, finalRaw)))
        : 0;
    out.route = route;
    out.sourceValue = input.sourceValue;
    out.defZone = 1;
    out.ignoreDefRatio = 0;
    out.baseScale = input.baseScale;
    out.effectiveScale = effScale;
    out.baseFlat = input.baseFlat;
    out.extraFlat = extraFlat;
    out.pursuitLevelCoeff = 1;
    out.resonanceLevelCoeff = resLv;
    out.stacks = stacks;
    out.tier2Mult = tier2Mult;
    out.tier2AtkAdd = tier2AtkAdd;
    out.tier2DefSub = tier2DefSub;
    out.tier3Mult = tier3Mult;
    out.tier3AtkExtra = tier3AtkExtra;
    out.tier3DefLess = tier3DefLess;
    out.elemResMult = elemResMult;
    out.elemPen = elemPen;
    out.targetElemRes = targetElemRes;
    out.resResMult = resResMult;
    out.resPen = resPen;
    out.targetResRes = targetResRes;
    out.critTriggered = resCrit.triggered;
    out.critMult = resCrit.mult;
    out.nonBreakBonus = 0;
    out.stateMult = 1;
    out.preShieldDamage = preShield;
    out.shieldAbsorbed = absorbed;
    out.postShieldRemainder = remainder;
    out.finalMult = 1;
    out.finalAtkRate = 0;
    out.finalDefSubRate = 0;
    out.finalFlatNet = 0;
    out.partMult = 1;
    out.blockRemain = 1;
    out.partBreakBonus = 0;
    out.difficultyMult = diffMult;
    out.finalDamageRaw = finalRaw;
    out.popupDamage = popup;
    applyHpDeductionInto(finalRaw, input.targetSurvival, out);
    out.healerOutHealBonus = 0;
    out.targetInHealBonus = 0;
    out.effectiveHeal = 0;
    out.overheal = 0;
    return out;
  }

  // Shared Stage 2/3 parameters for Normal Direct, Pursuit Direct, and Resonance Instant
  const targetStunned = Boolean(input.targetStunned);
  const defuseRemain = Math.max(0, 1 - (input.defuseReduction ?? 0));
  const finalAtkRate = input.finalDmgAdd ?? 0;
  const finalDefSubRate = input.finalDmgSub ?? 0;
  const finalMult = 1 + finalAtkRate - finalDefSubRate;
  const finalFlatNet = input.finalFlatNet ?? 0;
  const partMult = input.partMult ?? 1.0;
  const blockRemain = Math.max(0, 1 - (input.blockReduction ?? 0));
  const partBreak = input.partBreakBonus ?? 0;

  // Route 5: Resonance Instant (resRes AFTER shield, then Tier 4 final/part/block)
  if (route === DAMAGE_ROUTE.ResonanceInstant) {
    const resPen = input.resPen ?? 0;
    const targetResRes = input.targetResRes ?? 0;
    const resResMult = computeResonanceResMult(resPen, targetResRes);
    const resCrit = resolveResonanceCrit(
      input.resonanceCritRateBp ?? 500,
      input.resonanceCritAmpBp ?? 5000,
      input.critPolicy,
      input.rng,
    );
    const resLv = input.resonanceLevelCoeff ?? 1.0;
    const stateBase = targetStunned
      ? 1 + (input.targetStunDmgAmp ?? 0)
      : 1 - (input.targetNormalDmgRed ?? 0);
    const stateMult = stateBase * defuseRemain;

    const baseMain = input.sourceValue * resLv * effScale + (input.baseFlat + extraFlat);
    const preShield = Math.max(
      0,
      baseMain * tier2Mult * tier3Mult * elemResMult * resCrit.mult * stateMult,
    );
    absorbWithShieldsFast(preShield, input.targetSurvival, SCRATCH_SHIELD_F64);
    const absorbed = SCRATCH_SHIELD_F64[0]!;
    const remainder = SCRATCH_SHIELD_F64[1]!;
    const postTier4 = (remainder * resResMult * finalMult + finalFlatNet) * partMult * blockRemain + partBreak;
    const rawAfterDiff = Math.max(0, postTier4 * diffMult);
    const finalRaw = applyOa ? applyOffensiveAssistDamageTrunc4(rawAfterDiff) : rawAfterDiff;
    const popup =
      finalRaw > ZERO_THRESHOLD
        ? displayDamageCeil(Math.min(MAX_POPUP_DAMAGE, Math.max(1, finalRaw)))
        : 0;
    out.route = route;
    out.sourceValue = input.sourceValue;
    out.defZone = 1;
    out.ignoreDefRatio = 0;
    out.baseScale = input.baseScale;
    out.effectiveScale = effScale;
    out.baseFlat = input.baseFlat;
    out.extraFlat = extraFlat;
    out.pursuitLevelCoeff = 1;
    out.resonanceLevelCoeff = resLv;
    out.stacks = stacks;
    out.tier2Mult = tier2Mult;
    out.tier2AtkAdd = tier2AtkAdd;
    out.tier2DefSub = tier2DefSub;
    out.tier3Mult = tier3Mult;
    out.tier3AtkExtra = tier3AtkExtra;
    out.tier3DefLess = tier3DefLess;
    out.elemResMult = elemResMult;
    out.elemPen = elemPen;
    out.targetElemRes = targetElemRes;
    out.resResMult = resResMult;
    out.resPen = resPen;
    out.targetResRes = targetResRes;
    out.critTriggered = resCrit.triggered;
    out.critMult = resCrit.mult;
    out.nonBreakBonus = 0;
    out.stateMult = stateMult;
    out.preShieldDamage = preShield;
    out.shieldAbsorbed = absorbed;
    out.postShieldRemainder = remainder;
    out.finalMult = finalMult;
    out.finalAtkRate = finalAtkRate;
    out.finalDefSubRate = finalDefSubRate;
    out.finalFlatNet = finalFlatNet;
    out.partMult = partMult;
    out.blockRemain = blockRemain;
    out.partBreakBonus = partBreak;
    out.difficultyMult = diffMult;
    out.finalDamageRaw = finalRaw;
    out.popupDamage = popup;
    applyHpDeductionInto(finalRaw, input.targetSurvival, out);
    out.healerOutHealBonus = 0;
    out.targetInHealBonus = 0;
    out.effectiveHeal = 0;
    out.overheal = 0;
    return out;
  }

  // Route 1 (Normal Direct) & Route 2 (Pursuit Direct)
  const ignoreDefRatio = Math.max(0, Math.min(1, input.ignoreDefRatio ?? 0));
  const defZone = computeDefenseZone(
    input.attackerLevel,
    input.targetDef,
    ignoreDefRatio,
  );
  const isPursuit = route === DAMAGE_ROUTE.Pursuit;
  const pLvCoeff = isPursuit ? (input.pursuitLevelCoeff ?? 1.0) : 1.0;

  let baseMain: number;
  if (isPursuit) {
    const stunSwitch = targetStunned ? 1 : 0;
    baseMain = stunSwitch * input.sourceValue * defZone * effScale + input.baseFlat * pLvCoeff + extraFlat;
  } else {
    baseMain = input.sourceValue * defZone * effScale + (input.baseFlat + extraFlat);
  }
  if (baseMain < 0) baseMain = NEGATIVE_MAIN_FALLBACK;

  const critTriggered = resolveNormalCritFast(
    input.critChanceBp ?? 500,
    input.critDamageBp ?? 5000,
    input.targetCritDamageResBp ?? 0,
    input.critPolicy,
    input.rng,
    SCRATCH_CRIT_F64,
  );
  const critMult = SCRATCH_CRIT_F64[0]!;
  const nonBreakBonus = targetStunned
    ? 0
    : trunc4((input.nonBreakDmgRatio ?? 0) * (input.charBreakCoeffRatio ?? 0));

  let stateBase: number;
  if (targetStunned) {
    const stunAmp = 1 + (input.targetStunDmgAmp ?? 0);
    stateBase = isPursuit ? (input.targetBreakDefLoss ?? 1.0) * stunAmp : stunAmp;
  } else {
    stateBase = 1 - (input.targetNormalDmgRed ?? 0);
  }
  const stateMult = stateBase * defuseRemain;

  const preCrit = baseMain * tier2Mult * tier3Mult * elemResMult;
  let preShield = Math.max(0, preCrit * (critMult + nonBreakBonus) * stateMult);
  if (isPursuit && targetStunned && (input.targetBreakDefLoss ?? 1.0) !== 1.0) {
    // Half-up writeback rounding after breakDefLoss per TheoryCrafting §2.7
    preShield = roundHalfUp4(preShield);
  }

  absorbWithShieldsFast(preShield, input.targetSurvival, SCRATCH_SHIELD_F64);
  const absorbed = SCRATCH_SHIELD_F64[0]!;
  const remainder = SCRATCH_SHIELD_F64[1]!;
  const postTier4 = (remainder * finalMult + finalFlatNet) * partMult * blockRemain + partBreak;
  const rawAfterDiff = Math.max(0, postTier4 * diffMult);
  const finalRaw = applyOa ? applyOffensiveAssistDamageTrunc4(rawAfterDiff) : rawAfterDiff;
  const popup =
    finalRaw > ZERO_THRESHOLD
      ? displayDamageCeil(Math.min(MAX_POPUP_DAMAGE, Math.max(1, finalRaw)))
      : 0;

  out.route = route;
  out.sourceValue = input.sourceValue;
  out.defZone = defZone;
  out.ignoreDefRatio = ignoreDefRatio;
  out.baseScale = input.baseScale;
  out.effectiveScale = effScale;
  out.baseFlat = input.baseFlat;
  out.extraFlat = extraFlat;
  out.pursuitLevelCoeff = pLvCoeff;
  out.resonanceLevelCoeff = 1;
  out.stacks = stacks;
  out.tier2Mult = tier2Mult;
  out.tier2AtkAdd = tier2AtkAdd;
  out.tier2DefSub = tier2DefSub;
  out.tier3Mult = tier3Mult;
  out.tier3AtkExtra = tier3AtkExtra;
  out.tier3DefLess = tier3DefLess;
  out.elemResMult = elemResMult;
  out.elemPen = elemPen;
  out.targetElemRes = targetElemRes;
  out.resResMult = 1;
  out.resPen = 0;
  out.targetResRes = 0;
  out.critTriggered = critTriggered;
  out.critMult = critMult;
  out.nonBreakBonus = nonBreakBonus;
  out.stateMult = stateMult;
  out.preShieldDamage = preShield;
  out.shieldAbsorbed = absorbed;
  out.postShieldRemainder = remainder;
  out.finalMult = finalMult;
  out.finalAtkRate = finalAtkRate;
  out.finalDefSubRate = finalDefSubRate;
  out.finalFlatNet = finalFlatNet;
  out.partMult = partMult;
  out.blockRemain = blockRemain;
  out.partBreakBonus = partBreak;
  out.difficultyMult = diffMult;
  out.finalDamageRaw = finalRaw;
  out.popupDamage = popup;
  applyHpDeductionInto(finalRaw, input.targetSurvival, out);
  out.healerOutHealBonus = 0;
  out.targetInHealBonus = 0;
  out.effectiveHeal = 0;
  out.overheal = 0;
  return out;
}

/**
 * Settle one hit / tick / heal across all 7 official routes.
 */
export function settleDamage(input: DamageInput): DamageBreakdown {
  return settleDamageInto(input, createMutableDamageBreakdown());
}

export const KNOWN_DAMAGE_ROUTE_ALIASES: Readonly<Record<string, DamageRoute>> = Object.freeze({
  Normal: DAMAGE_ROUTE.Normal,
  Normal_Damage: DAMAGE_ROUTE.Normal,
  Pursuit: DAMAGE_ROUTE.Pursuit,
  Pursue: DAMAGE_ROUTE.Pursuit,
  Pursue_Damage: DAMAGE_ROUTE.Pursuit,
  Dot: DAMAGE_ROUTE.NormalDot,
  NormalDot: DAMAGE_ROUTE.NormalDot,
  Dot_Damage: DAMAGE_ROUTE.NormalDot,
  Truth_Damage: DAMAGE_ROUTE.TrueDamage,
  TrueDamage: DAMAGE_ROUTE.TrueDamage,
  AbnElement_Damage: DAMAGE_ROUTE.ResonanceInstant,
  ResonanceInstant: DAMAGE_ROUTE.ResonanceInstant,
  AbnElement_Dot: DAMAGE_ROUTE.ResonanceDot,
  AbnElement_Dot_Damage: DAMAGE_ROUTE.ResonanceDot,
  ResonanceDot: DAMAGE_ROUTE.ResonanceDot,
  Heal: DAMAGE_ROUTE.Heal,
  Heal_Damage: DAMAGE_ROUTE.Heal,
});

export function isKnownDamageRoute(rawRoute: string): boolean {
  return Object.prototype.hasOwnProperty.call(KNOWN_DAMAGE_ROUTE_ALIASES, rawRoute);
}

/**
 * Strictly maps core.json / raw DamageCalType route strings to canonical DamageRoute.
 * C03: Rejects unknown routes explicitly (never silently falls back to Normal).
 */
export function normalizeDamageRoute(rawRoute: string): DamageRoute {
  const mapped = KNOWN_DAMAGE_ROUTE_ALIASES[rawRoute];
  if (mapped === undefined) {
    throw new RangeError(`Unknown damage route: "${String(rawRoute)}"`);
  }
  return mapped;
}

export function scaleFixedByFactor(fixedVal: number, bpFactor: number): number {
  return mulDiv10000Trunc(fixedVal, bpFactor);
}

export function toFixed10000(v: number): number {
  return roundToFixed10000(v);
}
