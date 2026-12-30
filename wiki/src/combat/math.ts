/**
 * Pure fixed-point math and deterministic PRNG for the Silver Palace combat kernel.
 *
 * Verified against Release 1.0 binary:
 * - Attributes stored at scale 10,000, hard-clamped to [-21474836470000, +21474836470000]
 *   (strictly within JS Number.MAX_SAFE_INTEGER = 9,007,199,254,740,991).
 * - Write rounding: floor(x * 10000 + 0.5).
 * - Multiply-divide: signed truncation toward zero, using BigInt only if intermediate
 *   product exceeds safe int53 range.
 * - Clamp back-propagation writes excess clamping delta back into the modified pool.
 * - Official PRNG: SplitMix64 (0xBF58476D1CE4E5B9, 0x94D049BB133111EB).
 */

export const FIXED_SCALE = 10_000;
export const FIXED_MIN = -21_474_836_470_000;
export const FIXED_MAX = 21_474_836_470_000;

export function roundToFixed10000(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Non-finite fixed-point input: ${String(value)}`);
  }
  return clampFixed10000(Math.floor(value * FIXED_SCALE + 0.5));
}

export function clampFixed10000(
  value: number,
  minFixed: number = FIXED_MIN,
  maxFixed: number = FIXED_MAX,
): number {
  const lo = Math.max(FIXED_MIN, Math.trunc(minFixed));
  const hi = Math.min(FIXED_MAX, Math.trunc(maxFixed));
  if (value < lo) return lo;
  if (value > hi) return hi;
  return Math.trunc(value);
}

/**
 * Exact signed trunc-toward-zero (a * b) / 10000.
 * Fast-path uses int53 arithmetic; falls back to BigInt whenever |a * b| > MAX_SAFE_INTEGER.
 */
export function mulDiv10000Trunc(a: number, b: number): number {
  const ai = Math.trunc(a);
  const bi = Math.trunc(b);
  const prod = ai * bi;
  if (Math.abs(prod) <= Number.MAX_SAFE_INTEGER) {
    return Math.trunc(prod / FIXED_SCALE);
  }
  return Number((BigInt(ai) * BigInt(bi)) / 10_000n);
}

export interface AttributeClampResult {
  readonly finalFixed: number;
  readonly unclampedFixed: number;
  readonly excessFixed: number;
  readonly updatedPoolFixed: number;
}

/**
 * Mirrors battle attribute clamp back-propagation:
 * When modifying an additive pool causes final value to exceed [minFixed, maxFixed],
 * the overflow excess is written back to reduce/adjust the modified pool.
 */
export function applyAdditivePoolWithBackProp(
  otherTotalFixed: number,
  poolFixed: number,
  deltaFixed: number,
  minFixed: number = FIXED_MIN,
  maxFixed: number = FIXED_MAX,
): AttributeClampResult {
  const nextPool = clampFixed10000(poolFixed + deltaFixed);
  const unclamped = otherTotalFixed + nextPool;
  const clamped = clampFixed10000(unclamped, minFixed, maxFixed);
  const excess = unclamped - clamped;
  const adjustedPool = excess !== 0 ? clampFixed10000(nextPool - excess) : nextPool;
  return {
    finalFixed: clamped,
    unclampedFixed: unclamped,
    excessFixed: excess,
    updatedPoolFixed: adjustedPool,
  };
}

/** Panel display uses floor; damage popups use ceil (internal HP never derived from popup). */
export function displayPanelFloor(fixedValue: number): number {
  return Math.floor(fixedValue / FIXED_SCALE);
}

export function displayDamageCeil(rawDamage: number): number {
  return Math.ceil(rawDamage);
}

const SM64_GAMMA_HI = 0x9e3779b9;
const SM64_GAMMA_LO = 0x7f4a7c15;
const SM64_MUL1_HI = 0xbf58476d;
const SM64_MUL1_LO = 0x1ce4e5b9;
const SM64_MUL2_HI = 0x94d049bb;
const SM64_MUL2_LO = 0x133111eb;

/**
 * Deterministic SplitMix64 PRNG matching the engine's resonance/crit RNG.
 * Implemented with exact unsigned 32-bit (hi, lo) arithmetic to avoid per-draw BigInt allocations.
 */
export class SplitMix64 {
  private hi: number;
  private lo: number;
  private outHi: number = 0;
  private outLo: number = 0;
  private draws: number;

  constructor(seed: bigint | number) {
    this.hi = 0;
    this.lo = 0;
    this.draws = 0;
    this.reseed(seed);
  }

  reseed(seed: bigint | number): void {
    if (typeof seed === 'bigint') {
      const s = BigInt.asUintN(64, seed);
      this.lo = Number(s & 0xffff_ffffn);
      this.hi = Number((s >> 32n) & 0xffff_ffffn);
    } else {
      const t = Math.trunc(seed);
      if (t >= 0 && t <= 0x1f_ffff_ffff_ffff) {
        this.lo = t >>> 0;
        this.hi = Math.floor(t / 0x1_0000_0000) >>> 0;
      } else {
        const s = BigInt.asUintN(64, BigInt(t));
        this.lo = Number(s & 0xffff_ffffn);
        this.hi = Number((s >> 32n) & 0xffff_ffffn);
      }
    }
    this.outHi = 0;
    this.outLo = 0;
    this.draws = 0;
  }

  get drawCount(): number {
    return this.draws;
  }

  private stepRaw(): void {
    const nLo = (this.lo + SM64_GAMMA_LO) >>> 0;
    const nHi = (this.hi + SM64_GAMMA_HI + (nLo < this.lo ? 1 : 0)) >>> 0;
    this.lo = nLo;
    this.hi = nHi;

    // z = (z ^ (z >> 30)) * SM64_MUL1
    let zLo = (nLo ^ ((nLo >>> 30) | (nHi << 2))) >>> 0;
    let zHi = (nHi ^ (nHi >>> 30)) >>> 0;
    {
      const a0 = zLo & 0xffff;
      const a1 = zLo >>> 16;
      const b0 = SM64_MUL1_LO & 0xffff;
      const b1 = SM64_MUL1_LO >>> 16;
      const p00 = a0 * b0;
      const p01 = a0 * b1;
      const p10 = a1 * b0;
      const p11 = a1 * b1;
      const mid1 = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
      const outLo = ((p00 & 0xffff) | ((mid1 & 0xffff) << 16)) >>> 0;
      const carry = (mid1 >>> 16) + (p01 >>> 16) + (p10 >>> 16);
      zHi = (p11 + carry + Math.imul(zHi, SM64_MUL1_LO) + Math.imul(zLo, SM64_MUL1_HI)) >>> 0;
      zLo = outLo;
    }

    // z = (z ^ (z >> 27)) * SM64_MUL2
    zLo = (zLo ^ ((zLo >>> 27) | (zHi << 5))) >>> 0;
    zHi = (zHi ^ (zHi >>> 27)) >>> 0;
    {
      const a0 = zLo & 0xffff;
      const a1 = zLo >>> 16;
      const b0 = SM64_MUL2_LO & 0xffff;
      const b1 = SM64_MUL2_LO >>> 16;
      const p00 = a0 * b0;
      const p01 = a0 * b1;
      const p10 = a1 * b0;
      const p11 = a1 * b1;
      const mid1 = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
      const outLo = ((p00 & 0xffff) | ((mid1 & 0xffff) << 16)) >>> 0;
      const carry = (mid1 >>> 16) + (p01 >>> 16) + (p10 >>> 16);
      zHi = (p11 + carry + Math.imul(zHi, SM64_MUL2_LO) + Math.imul(zLo, SM64_MUL2_HI)) >>> 0;
      zLo = outLo;
    }

    // z = z ^ (z >> 31)
    this.outLo = (zLo ^ ((zLo >>> 31) | (zHi << 1))) >>> 0;
    this.outHi = (zHi ^ (zHi >>> 31)) >>> 0;
    this.draws += 1;
  }

  nextUint64(): bigint {
    this.stepRaw();
    return (BigInt(this.outHi) << 32n) | BigInt(this.outLo);
  }

  nextUint32(): number {
    this.stepRaw();
    return this.outLo;
  }

  /** Uniform integer in [0, mod - 1] using engine-style modulo (e.g. mod = 10001). */
  nextMod(mod: number): number {
    if (!Number.isInteger(mod) || mod <= 0) {
      throw new RangeError(`Invalid modulo: ${String(mod)}`);
    }
    this.stepRaw();
    if (mod <= 0x100_0000) {
      return (((this.outHi % mod) * (0x1_0000_0000 % mod)) + (this.outLo % mod)) % mod;
    }
    const z = (BigInt(this.outHi) << 32n) | BigInt(this.outLo);
    return Number(z % BigInt(mod));
  }

  /** Float in [0, 1) with 53-bit precision. */
  nextFloat01(): number {
    this.stepRaw();
    const hi53 = this.outHi * 0x200000 + (this.outLo >>> 11);
    return hi53 / 2 ** 53;
  }

  /** Derive an independent deterministic stream without perturbing parent state. */
  fork(streamSalt: bigint | number): SplitMix64 {
    const cur = (BigInt(this.hi) << 32n) | BigInt(this.lo);
    const salt = BigInt.asUintN(64, typeof streamSalt === 'bigint' ? streamSalt : BigInt(Math.trunc(streamSalt)));
    const gamma = (BigInt(SM64_GAMMA_HI) << 32n) | BigInt(SM64_GAMMA_LO);
    const mixed = (cur ^ (salt * gamma)) & 0xffff_ffff_ffff_ffffn;
    return new SplitMix64(mixed);
  }
}
