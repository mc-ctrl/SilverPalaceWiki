/**
 * Skill input gate (7 engine rejection codes), cancel window evaluator,
 * resource strict-GT check, ProtectDuration tracker, and cooldown manager.
 */

import { shouldTickCooldown } from './clocks.ts';
import type {
  CharacterActionDef,
  CharacterActionState,
  ScenarioCommand,
  StateTransitionDef,
  CharacterCommandDef,
  FrameRange,
} from './contracts.ts';

/**
 * Mirrors skill admission rejection codes (1..7) plus granular local gate diagnostics.
 */
export const GATE_REJECTION = {
  InvalidActor: 'REJ_1_INVALID_ACTOR',
  NoSkillComp: 'REJ_2_NO_SKILL_COMP',
  SpaceMismatch: 'REJ_3_SPACE_MISMATCH',
  MissingNeedTag: 'REJ_4_MISSING_NEED_TAG',
  PreSkillAndProtectFailed: 'REJ_5_PRE_SKILL_OR_PROTECT_FAILED',
  PostureDefuseGate: 'REJ_6_POSTURE_OR_DEFUSE_GATE',
  ExtraStateMismatch: 'REJ_7_EXTRA_STATE_MISMATCH',
  GroupLocked: 'GATE_GROUP_LOCKED',
  Inoperable: 'GATE_INOPERABLE',
  CancelWindowClosed: 'GATE_CANCEL_WINDOW_CLOSED',
  DenyPreActive: 'GATE_DENY_PRE_ACTIVE',
  ResourceStrictGtFailed: 'GATE_RESOURCE_STRICT_GT_FAILED',
  ResourceGeFailed: 'GATE_RESOURCE_GE_FAILED',
  CooldownActive: 'GATE_COOLDOWN_ACTIVE',
  MoveCancelBlocked: 'GATE_MOVE_CANCEL_BLOCKED',
  UnknownCommand: 'GATE_UNKNOWN_COMMAND',
  OffFieldNotFront: 'GATE_OFF_FIELD_NOT_FRONT',
  SwitchCooldownActive: 'SWITCH_COOLDOWN_ACTIVE',
  UltimateLiquidInsufficient: 'GATE_ULTIMATE_LIQUID_INSUFFICIENT',
  ReactorEnergyInsufficient: 'GATE_REACTOR_ENERGY_INSUFFICIENT',
  DerivedStateRequired: 'REJ_7_EXTRA_STATE_MISMATCH',
} as const;

export const TEAM_SWITCH_COOLDOWN_MS = 400;
export const TEAM_SWITCH_COOLDOWN_SEC = 0.4;
export const REACTOR_MAX_ENERGY = 100;
export const DEFAULT_PERSONAL_CHAIN_COST = 100;
export const DEFAULT_SHARED_CHAIN_COST = 50;
export const DEFAULT_SHARED_REACTOR_INITIAL = 50;
/** Inclusive >= epsilon for ultimate liquid & reactor energy (strictly smaller than 0.0001). */
export const INCLUSIVE_RESOURCE_EPSILON = 1e-9;

export type GateRejectionCode = (typeof GATE_REJECTION)[keyof typeof GATE_REJECTION];

export interface GateCheckResult {
  readonly passed: boolean;
  readonly code: GateRejectionCode | null;
  readonly detail: string;
  readonly matchedPrePath?: boolean;
  readonly localFrame?: number;
}

export function isFrameInRanges(
  frame: number,
  ranges: readonly FrameRange[] | undefined,
): boolean {
  if (!ranges || ranges.length === 0) return false;
  for (const [start, end] of ranges) {
    if (frame >= start && frame < end) return true;
  }
  return false;
}

/**
 * Engine-verified resource threshold rule (CancelFrameJudgement.md):
 * When required > 0:
 * - If current > 0 and read is stable, engine requires STRICTLY GREATER (current > required)!
 *   (e.g. Dodge requiring TeamStamina=1 FAILS when current TeamStamina === 1.0!)
 * - Otherwise requires current >= required.
 */
export function checkTeamResourceGate(
  resType: string,
  required: number,
  currentValue: number,
  readStable: boolean = true,
): GateCheckResult {
  if (!resType || required <= 0) {
    return { passed: true, code: null, detail: 'no_resource_requirement' };
  }
  if (currentValue > 0 && readStable) {
    if (currentValue > required) {
      return {
        passed: true,
        code: null,
        detail: `${resType} ${currentValue} > ${required} (strict-GT pass)`,
      };
    }
    return {
      passed: false,
      code: GATE_REJECTION.ResourceStrictGtFailed,
      detail: `${resType} ${currentValue} <= ${required} (positive stable read requires strict >)`,
    };
  }
  if (currentValue >= required) {
    return {
      passed: true,
      code: null,
      detail: `${resType} ${currentValue} >= ${required}`,
    };
  }
  return {
    passed: false,
    code: GATE_REJECTION.ResourceGeFailed,
    detail: `${resType} ${currentValue} < ${required}`,
  };
}

/**
 * Inclusive >= payability check for Ultimate PermanentLiquid and Reactor Energy (§6.2, §6.4).
 * Explicitly does NOT inherit TeamStamina's strict-GT gate:
 * - `cost - 0.0001` FAILS (0.0001 >> 1e-9)
 * - exact `cost` PASSES
 * - `> cost` PASSES
 */
export function checkInclusiveResourceGate(
  resType: string,
  required: number,
  currentValue: number,
  failCode: GateRejectionCode,
): GateCheckResult {
  if (!resType || required <= 0) {
    return { passed: true, code: null, detail: 'no_resource_requirement' };
  }
  if (currentValue + INCLUSIVE_RESOURCE_EPSILON >= required) {
    return {
      passed: true,
      code: null,
      detail: `${resType} ${currentValue.toFixed(4)} >= ${required} (inclusive-GE pass)`,
    };
  }
  return {
    passed: false,
    code: failCode,
    detail: `${resType} ${currentValue.toFixed(4)} < ${required} (short by ${(required - currentValue).toFixed(4)})`,
  };
}

/**
 * TheoryCrafting §6.4 Reactor internal tier:
 *   tier = 1 + [S > 34] + [S > 67]
 * Exact boundaries: 34 -> Tier 1, 67 -> Tier 2, > 67 -> Tier 3.
 */
export function getReactorTier(totalEnergy: number): 1 | 2 | 3 {
  if (totalEnergy > 67) return 3;
  if (totalEnergy > 34) return 2;
  return 1;
}

/**
 * TheoryCrafting §6.4 proportional 7-element reactor deduction:
 *   x' = max(0, x - C * x / S) when S > 0 and C > 0.
 */
export function deductReactorElementsProportionally(
  elements: Record<string, number>,
  totalBefore: number,
  cost: number,
): void {
  if (totalBefore <= 1e-9 || cost <= 0) return;
  const ratio = Math.min(1, cost / totalBefore);
  for (const k of Object.keys(elements)) {
    const prev = elements[k] ?? 0;
    if (prev <= 0) {
      elements[k] = 0;
    } else {
      const next = Math.max(0, prev - prev * ratio);
      elements[k] = Math.abs(next) <= 1e-9 ? 0 : Math.round(next * 1e8) / 1e8;
    }
  }
}

export interface ProtectWindowState {
  lastSkillId: string | null;
  elapsedSec: number;
  durationSec: number;
  /** Internal unboxed [elapsedSec, durationSec] Float64Array to avoid per-frame HeapNumber boxing. */
  readonly _f64: Float64Array;
}

export function createProtectWindowState(): ProtectWindowState {
  return { lastSkillId: null, elapsedSec: 0, durationSec: 0, _f64: new Float64Array(2) };
}

export function recordCastProtectWindow(
  state: ProtectWindowState,
  skillId: string,
  protectDurationSec: number,
): void {
  const dur = Math.max(0, protectDurationSec);
  state.lastSkillId = skillId;
  state.elapsedSec = 0;
  state.durationSec = dur;
  state._f64[0] = 0;
  state._f64[1] = dur;
}

export function advanceProtectWindow(state: ProtectWindowState, actorDt: number): void {
  if (state.lastSkillId !== null && actorDt > 0) {
    const next = state._f64[0]! + actorDt;
    state._f64[0] = next;
    state.elapsedSec = next;
  }
}

export function isWithinProtectWindow(state: ProtectWindowState): boolean {
  if (state.lastSkillId === null || state._f64[1]! <= 0) return false;
  return state._f64[0]! <= state._f64[1]! + 1e-6;
}

export interface SkillCooldownEntry {
  skillId: string;
  totalSec: number;
  remainingSec: number;
  startFrame: number;
  readonly _f64: Float64Array;
}

function normalizeCooldownSkillKey(raw: string): string {
  const s = raw.trim();
  switch (s) {
    case 'SkillType_BaseAttack':
    case 'SkillType_BasicAttack':
    case 'BasicAttack':
      return 'BasicAttack';
    case 'SkillType_ChargeAttack':
    case 'ChargeAttack':
      return 'ChargeAttack';
    case 'SkillType_Skill':
    case 'SelfSkill':
      return 'SelfSkill';
    case 'SkillType_Ultimate':
    case 'Ultimate':
      return 'Ultimate';
    case 'SkillType_ChainSkill':
    case 'ChainSkill':
      return 'ChainSkill';
    case 'SkillType_FocusAttack':
    case 'FocusAttack':
      return 'FocusAttack';
    case 'SkillType_Dodge':
    case 'Dodge':
      return 'Dodge';
    default:
      return s;
  }
}

export interface ScsCooldownState {
  attackSkillCdSec: number;
  remainingSec: number;
  hasAttackSkills: boolean;
  hasReducedCdOnce: boolean;
  startFrame: number;
}

export class SkillCooldownManager {
  private readonly entries: Map<string, SkillCooldownEntry> = new Map();
  private readonly activeList: SkillCooldownEntry[] = [];
  private readonly flatMods: Map<string, number> = new Map();
  private readonly rateMods: Map<string, number> = new Map();
  private scs: ScsCooldownState | null = null;
  /** Unboxed [pendingDt, minRemainingSec] for O(1) lazy cooldown ticking between expirations. */
  readonly lazyF64: Float64Array = new Float64Array([0, Number.POSITIVE_INFINITY]);
  sameFrameGuardFrame: number = -1;
  activeListCount: number = 0;
  hasActiveScs: boolean = false;
  private readonly entryPool: SkillCooldownEntry[] = [];

  private releaseEntry(ent: SkillCooldownEntry): void {
    if (this.entryPool.length < 32) {
      this.entryPool.push(ent);
    }
  }

  private recomputeMinRemaining(): void {
    let minRem = Number.POSITIVE_INFINITY;
    const list = this.activeList;
    for (let i = 0; i < list.length; i++) {
      const rem = list[i]!._f64[0]!;
      if (rem < minRem) minRem = rem;
    }
    this.lazyF64[1] = minRem;
    this.activeListCount = list.length;
  }

  flushPending(): void {
    const dt = this.lazyF64[0]!;
    if (dt <= 0) return;
    this.lazyF64[0] = 0;
    const list = this.activeList;
    let writeIdx = 0;
    let minRem = Number.POSITIVE_INFINITY;
    for (let i = 0; i < list.length; i++) {
      const ent = list[i]!;
      const nextRem = ent._f64[0]! - dt;
      ent._f64[0] = nextRem;
      if (nextRem <= 1e-7) {
        ent.remainingSec = nextRem;
        this.entries.delete(ent.skillId);
        this.releaseEntry(ent);
      } else {
        list[writeIdx++] = ent;
        if (nextRem < minRem) minRem = nextRem;
      }
    }
    list.length = writeIdx;
    this.activeListCount = writeIdx;
    this.lazyF64[1] = minRem;
  }

  /**
   * Configures Silver Creature AI (SPSSCSAIComponent) attack cooldown state
   * targeted by opcodes 30014 (SCConditionalReduceSkillCD) and 30015 (SCOnceReduceSkillCD).
   */
  configureScsCooldown(attackSkillCdSec: number, hasAttackSkills: boolean = true): void {
    this.scs = {
      attackSkillCdSec: Number.isFinite(attackSkillCdSec) && attackSkillCdSec > 0 ? attackSkillCdSec : 0,
      remainingSec: 0,
      hasAttackSkills,
      hasReducedCdOnce: false,
      startFrame: -1,
    };
  }

  startScsCooldown(currentFrameCounter: number): void {
    if (!this.scs || !(this.scs.attackSkillCdSec > 0)) return;
    this.scs.remainingSec = this.scs.attackSkillCdSec;
    this.scs.startFrame = currentFrameCounter;
    this.hasActiveScs = true;
  }

  /**
   * Binary-verified SPSSCSAIComponent cooldown modifier (sub_9CD0CD8):
   * - Guarded by hasAttackSkills (+0x318 != 0) and (!onceOnly || !hasReducedCdOnce [+0x160]).
   * - Sets hasReducedCdOnce = true on every applied call.
   * - isMultiply=false (arg1=0): AttackSkillCD = max(0, AttackSkillCD + value) in seconds.
   * - isMultiply=true  (arg1=1): AttackSkillCD = |AttackSkillCD * value| ratio.
   */
  modifyScsAttackCooldown(isMultiply: boolean, onceOnly: boolean, value: number): boolean {
    if (!this.scs || !this.scs.hasAttackSkills || !Number.isFinite(value)) return false;
    if (onceOnly && this.scs.hasReducedCdOnce) return false;
    const cur = this.scs.attackSkillCdSec;
    this.scs.hasReducedCdOnce = true;
    this.scs.attackSkillCdSec = isMultiply ? Math.abs(cur * value) : Math.max(0, cur + value);
    return true;
  }

  getScsCooldownState(): Readonly<ScsCooldownState> | null {
    return this.scs;
  }

  /**
   * Opcode 30018 (ModifySkillMaxCD, sub_9BCA63C -> sub_9CE1258):
   * - mode === 0: flat seconds delta (e.g. -1.0s)
   * - mode === 1: fractional rate delta (e.g. -0.1 => 10% CD reduction)
   */
  addCooldownModifier(skillOrType: string, mode: number, delta: number): void {
    if (!skillOrType || !Number.isFinite(delta)) return;
    const key = normalizeCooldownSkillKey(skillOrType);
    if (mode === 0) {
      this.flatMods.set(key, (this.flatMods.get(key) ?? 0) + delta);
    } else {
      this.rateMods.set(key, (this.rateMods.get(key) ?? 0) + delta);
    }
  }

  /** Reverts a previously applied Opcode 30018 modifier (sub_A134280 passes -delta). */
  removeCooldownModifier(skillOrType: string, mode: number, delta: number): void {
    this.addCooldownModifier(skillOrType, mode, -delta);
  }

  /**
   * Clamps currently active cooldowns matching skillOrType to their updated max CD (sub_9CE1258).
   */
  applyMaxCooldownClamp(
    skillOrType: string,
    actions: readonly CharacterActionDef[],
    baseCdBySkillId?: ReadonlyMap<string, number>,
  ): void {
    this.flushPending();
    if (!skillOrType || this.activeList.length === 0) return;
    const normTarget = normalizeCooldownSkillKey(skillOrType);
    const matched = new Map<string, string>();
    for (const action of actions) {
      const normPrimary = normalizeCooldownSkillKey(action.primarySkillType);
      const typeMatch =
        normPrimary === normTarget ||
        action.skillTypes.some((st) => normalizeCooldownSkillKey(st) === normTarget);
      for (const sid of action.skillIds) {
        if (typeMatch || sid === skillOrType) {
          matched.set(sid, action.primarySkillType);
        }
      }
    }
    if (this.entries.has(skillOrType) && !matched.has(skillOrType)) {
      matched.set(skillOrType, skillOrType);
    }
    for (const [sid, skType] of matched.entries()) {
      const ent = this.entries.get(sid);
      if (!ent) continue;
      const baseCd = baseCdBySkillId?.get(sid) ?? ent.totalSec;
      const effMax = this.resolveEffectiveCooldown(sid, skType, baseCd);
      if (ent._f64[0]! > effMax) {
        ent.remainingSec = ent._f64[0] = Math.max(0, effMax);
        if (ent.remainingSec <= 1e-7) {
          this.entries.delete(sid);
          const idx = this.activeList.indexOf(ent);
          if (idx >= 0) this.activeList.splice(idx, 1);
        }
      }
    }
    this.recomputeMinRemaining();
  }

  hasCooldownModifier(skillId: string, skillType: string): boolean {
    const normType = normalizeCooldownSkillKey(skillType);
    if (this.flatMods.has(skillId) || this.rateMods.has(skillId)) return true;
    if (normType && (this.flatMods.has(normType) || this.rateMods.has(normType))) return true;
    return false;
  }

  resolveEffectiveCooldown(skillId: string, skillType: string, baseCdSec: number): number {
    const safeBase = Number.isFinite(baseCdSec) && baseCdSec > 0 ? baseCdSec : 0;
    const normType = normalizeCooldownSkillKey(skillType);
    let flat = this.flatMods.get(skillId) ?? 0;
    let rate = this.rateMods.get(skillId) ?? 0;
    if (normType && normType !== skillId) {
      flat += this.flatMods.get(normType) ?? 0;
      rate += this.rateMods.get(normType) ?? 0;
    }
    if (safeBase <= 0 && flat <= 0) return 0;
    return Math.max(0, safeBase * (1 + rate) + flat);
  }

  getCooldownModifiers(): {
    readonly flat: Readonly<Record<string, number>>;
    readonly rate: Readonly<Record<string, number>>;
  } {
    const flat: Record<string, number> = {};
    const rate: Record<string, number> = {};
    for (const [k, v] of this.flatMods.entries()) flat[k] = v;
    for (const [k, v] of this.rateMods.entries()) rate[k] = v;
    return { flat, rate };
  }

  start(skillId: string, durationSec: number, currentFrameCounter: number): void {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    this.flushPending();
    if (currentFrameCounter > this.sameFrameGuardFrame) {
      this.sameFrameGuardFrame = currentFrameCounter;
    }
    const existing = this.entries.get(skillId);
    if (existing) {
      existing.totalSec = durationSec;
      existing.remainingSec = durationSec;
      existing._f64[0] = durationSec;
      existing.startFrame = currentFrameCounter;
      this.recomputeMinRemaining();
      return;
    }
    const pooled = this.entryPool.pop();
    let ent: SkillCooldownEntry;
    if (pooled !== undefined) {
      pooled.skillId = skillId;
      pooled.totalSec = durationSec;
      pooled.remainingSec = durationSec;
      pooled.startFrame = currentFrameCounter;
      pooled._f64[0] = durationSec;
      ent = pooled;
    } else {
      const f64 = new Float64Array(1);
      f64[0] = durationSec;
      ent = {
        skillId,
        totalSec: durationSec,
        remainingSec: durationSec,
        startFrame: currentFrameCounter,
        _f64: f64,
      };
    }
    this.entries.set(skillId, ent);
    this.activeList.push(ent);
    this.activeListCount = this.activeList.length;
    if (durationSec < this.lazyF64[1]!) {
      this.lazyF64[1] = durationSec;
    }
  }

  isOnCooldown(skillId: string): boolean {
    const ent = this.entries.get(skillId);
    if (ent === undefined) return false;
    return ent._f64[0]! - this.lazyF64[0]! > 1e-7;
  }

  hasActive(): boolean {
    return this.activeListCount > 0 || this.hasActiveScs;
  }

  reset(): void {
    for (let i = 0; i < this.activeList.length; i++) {
      this.releaseEntry(this.activeList[i]!);
    }
    this.entries.clear();
    this.activeList.length = 0;
    this.activeListCount = 0;
    this.flatMods.clear();
    this.rateMods.clear();
    this.scs = null;
    this.hasActiveScs = false;
    this.lazyF64[0] = 0;
    this.lazyF64[1] = Number.POSITIVE_INFINITY;
    this.sameFrameGuardFrame = -1;
  }

  reduceSelected(selector: string, seconds: number, actions: readonly CharacterActionDef[]): void {
    if (!selector || selector === '0' || selector === '1' || !(seconds > 0) || !Number.isFinite(seconds)) return;
    if (this.isOnCooldown(selector)) return this.reduce(selector, seconds);
    const normSelector = normalizeCooldownSkillKey(selector);
    const ids = new Set<string>();
    for (const action of actions) {
      if (
        action.primarySkillType === selector ||
        normalizeCooldownSkillKey(action.primarySkillType) === normSelector ||
        action.skillTypes.some((st) => st === selector || normalizeCooldownSkillKey(st) === normSelector)
      ) {
        for (const id of action.skillIds) ids.add(id);
      }
    }
    for (const id of ids) this.reduce(id, seconds);
  }

  reduce(skillId: string, seconds: number): void {
    this.flushPending();
    const entry = this.entries.get(skillId);
    if (!entry || !(seconds > 0)) return;
    entry.remainingSec = entry._f64[0] = Math.max(0, entry._f64[0]! - seconds);
    if (entry.remainingSec <= 1e-7) {
      this.entries.delete(skillId);
      this.activeList.splice(this.activeList.indexOf(entry), 1);
      this.releaseEntry(entry);
    }
    this.recomputeMinRemaining();
  }

  remaining(skillId: string): number {
    const ent = this.entries.get(skillId);
    if (ent === undefined) return 0;
    const rem = ent._f64[0]! - this.lazyF64[0]!;
    return rem > 1e-7 ? rem : 0;
  }

  private readonly scratchDtF64: Float64Array = new Float64Array(1);

  /**
   * Advances all active cooldowns on Actor Clock 2 (actorDt),
   * skipping any cooldown started on the exact same frame (sub_9BC0D68).
   */
  tick(actorDt: number, currentFrameCounter: number): void {
    this.scratchDtF64[0] = actorDt;
    this.tickFromF64(this.scratchDtF64, 0, currentFrameCounter);
  }

  /** Zero-Float64-arg variant reading actorDt directly from a Float64Array slot. */
  tickFromF64(dtBuf: Float64Array, dtIndex: number, currentFrameCounter: number): void {
    const actorDt = dtBuf[dtIndex]!;
    if (actorDt <= 0) return;
    if (this.scs !== null && this.scs.remainingSec > 1e-7 && shouldTickCooldown(this.scs.startFrame, currentFrameCounter)) {
      const nextScs = this.scs.remainingSec - actorDt;
      if (nextScs <= 1e-7) {
        this.scs.remainingSec = 0;
        this.hasActiveScs = false;
      } else {
        this.scs.remainingSec = nextScs;
      }
    }
    const list = this.activeList;
    if (list.length === 0) return;
    // O(1) lazy fast path when no cooldown was started on this exact frame
    if (currentFrameCounter !== this.sameFrameGuardFrame) {
      const nextPending = this.lazyF64[0]! + actorDt;
      this.lazyF64[0] = nextPending;
      if (nextPending >= this.lazyF64[1]! - 1e-7) {
        this.flushPending();
      }
      return;
    }
    this.flushPending();
    let writeIdx = 0;
    let minRem = Number.POSITIVE_INFINITY;
    for (let i = 0; i < list.length; i++) {
      const ent = list[i]!;
      if (!shouldTickCooldown(ent.startFrame, currentFrameCounter)) {
        list[writeIdx++] = ent;
        const r = ent._f64[0]!;
        if (r < minRem) minRem = r;
        continue;
      }
      const nextRem = ent._f64[0]! - actorDt;
      ent._f64[0] = nextRem;
      if (nextRem <= 1e-7) {
        ent.remainingSec = nextRem;
        this.entries.delete(ent.skillId);
        this.releaseEntry(ent);
      } else {
        list[writeIdx++] = ent;
        if (nextRem < minRem) minRem = nextRem;
      }
    }
    list.length = writeIdx;
    this.activeListCount = writeIdx;
    this.lazyF64[1] = minRem;
  }

  snapshot(): Readonly<Record<string, number>> {
    this.flushPending();
    const out: Record<string, number> = {};
    for (const [sid, ent] of this.entries.entries()) {
      const rem = ent._f64[0]!;
      ent.remainingSec = rem;
      out[sid] = Math.max(0, rem);
    }
    return out;
  }
}

export interface ActiveSkillGateContext {
  readonly activeSkillId: string;
  readonly activeState: CharacterActionState;
  readonly localFrame: number;
}

export interface SkillAdmissionInput {
  readonly preDefuse?: boolean;
  readonly command: CharacterCommandDef;
  readonly actorSpace: string;
  readonly actorTags: ReadonlySet<number>;
  readonly teamResources: Readonly<Record<string, number>>;
  readonly cooldowns: SkillCooldownManager;
  readonly protectState: ProtectWindowState;
  readonly active: ActiveSkillGateContext | null;
  readonly skipDetail?: boolean;
  /** Whether this actor is currently the active front-field character (defaults to true). */
  readonly isFront?: boolean;
  /** Whether this command is explicitly authorized to start while off-field. */
  readonly allowOffFieldStart?: boolean;
}

const GATE_IDLE_ALLOWED: GateCheckResult = Object.freeze({
  passed: true,
  code: null,
  detail: 'idle_cast_allowed',
  matchedPrePath: false,
});

const GATE_FAST_PASS: GateCheckResult = Object.freeze({
  passed: true,
  code: null,
  detail: '',
  matchedPrePath: false,
});

const GATE_FAST_PASS_PRE: GateCheckResult = Object.freeze({
  passed: true,
  code: null,
  detail: '',
  matchedPrePath: true,
});

const GATE_FAST_FAIL_SPACE: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.SpaceMismatch,
  detail: '',
});

const GATE_FAST_FAIL_TAG: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.MissingNeedTag,
  detail: '',
});

const GATE_FAST_FAIL_CD: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.CooldownActive,
  detail: '',
});

const GATE_FAST_FAIL_PRE: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.PreSkillAndProtectFailed,
  detail: '',
});

const GATE_FAST_FAIL_CANCEL: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.CancelWindowClosed,
  detail: '',
});

const GATE_FAST_FAIL_OFF_FIELD: GateCheckResult = Object.freeze({
  passed: false,
  code: GATE_REJECTION.OffFieldNotFront,
  detail: '',
});

const EMPTY_CANCEL_GATES: NonNullable<CharacterActionState['cancelGates']> = Object.freeze({});

/**
 * Evaluates full admission + cancel window gates for a candidate skill command.
 */
export interface BranchRuntimeState {
  readonly incomingFieldHit?: boolean;
  readonly incomingHitType?: string;
  readonly incomingFromSummon?: boolean;
  readonly outgoingFieldHitNames?: ReadonlySet<string>;
}

// Undefined means a required observation is missing. Unknown operands never pass by negation.
export function evaluateBranch(
  t: StateTransitionDef, cmd: ScenarioCommand, hitState: boolean | BranchRuntimeState,
  resources: Readonly<Record<string, number>>, tags: ReadonlySet<number>,
  input?: { key: string; trigger: string },
): boolean | undefined {
  const op = t.operands;
  if (!op || t.conditional) return undefined;
  const incomingHit = typeof hitState === 'boolean' ? hitState : Boolean(hitState.incomingFieldHit);
  const incomingHitType = typeof hitState === 'boolean' ? undefined : hitState.incomingHitType;
  const incomingFromSummon = typeof hitState === 'boolean' ? undefined : hitState.incomingFromSummon;
  const outgoingHitNames = typeof hitState === 'boolean' ? undefined : hitState.outgoingFieldHitNames;

  if (t.taskType === 'AttackEventCheck') {
    // SPSTask_AttackEventCheck::Start (0xa0f6e54) subscribes to SPSDefenseComponent:
    // incoming_field (+256) checks incoming enemy hit; incoming_presim (+280) checks PreSimulation.
    if (op.source !== 'incoming_field' && op.source !== 'field') return undefined;
    if (op.causerFilter === 'SummonedOnly') {
      if (incomingFromSummon === undefined) return undefined;
      if (!incomingFromSummon) return false;
    } else if (op.causerFilter === 'NonSummonedOnly') {
      if (incomingFromSummon === undefined) return undefined;
      if (incomingFromSummon) return false;
    }
    if (op.hitTypes?.length) {
      if (!incomingHitType) return undefined;
      if (!op.hitTypes.includes(incomingHitType)) return false;
    }
    return incomingHit;
  }
  if (t.taskType === 'RangeCheck' && op.rangeCm !== undefined) {
    // SPSTask_RangeCheck::Tick (0xa0febcc) + ANConfigRangeCheck ctor default tolerance=1.0f (0x94df660).
    const d = op.horizontal ? cmd.horizontalDistanceCm : cmd.distanceCm;
    if (d === undefined || !Number.isFinite(d) || d < 0) return undefined;
    const tol = op.toleranceCm ?? 1;
    switch (op.comparison) {
      case 'Equal': return Math.abs(d - op.rangeCm) <= tol;
      case 'NotEqual': return Math.abs(d - op.rangeCm) > tol;
      case 'LessThan': return d < op.rangeCm + tol;
      case 'GreaterThan': return d > op.rangeCm - tol;
      default: return undefined;
    }
  }
  if (t.taskType !== 'ComplexConditionCheck' || !op.nodes || op.root === undefined) return undefined;
  const values: (boolean | undefined)[] = [];
  for (const n of op.nodes) {
    let value: boolean | undefined;
    switch (n[0]) {
      case 'And': {
        const a = values[n[1]], b = values[n[2]];
        value = a === false || b === false ? false : a && b;
        break;
      }
      case 'Or': {
        const a = values[n[1]], b = values[n[2]];
        value = a || b ? true : a === false && b === false ? false : undefined;
        break;
      }
      case 'sector':
        if (cmd.moveSector?.mode === n[1]) value = n[2] === -1 ? true : cmd.moveSector.index === n[2];
        break;
      case 'input':
        if (input) value = input.key === n[1] && input.trigger === n[2];
        break;
      case 'preTag': value = tags.has(n[1]) !== n[2]; break;
      case 'resource':
        if (Number.isFinite(resources[n[1]])) value = resources[n[1]]! >= n[2];
        break;
      case 'namedField':
        if (n[1] && outgoingHitNames !== undefined) value = outgoingHitNames.has(n[1]);
        break;
    }
    values.push(value);
  }
  return values[op.root];
}

export function evaluateSkillAdmissionGate(input: SkillAdmissionInput): GateCheckResult {
  const { command, actorSpace, actorTags, teamResources, cooldowns, protectState, active, skipDetail } = input;

  // 0. Front-field identity gate (off-field characters cannot start new skills unless explicitly authorized)
  if (input.isFront === false && !input.allowOffFieldStart) {
    if (skipDetail) return GATE_FAST_FAIL_OFF_FIELD;
    return {
      passed: false,
      code: GATE_REJECTION.OffFieldNotFront,
      detail: `actor is off-field (not front character) and cannot start skill ${command.skillId}`,
    };
  }

  // 1. Space state gate (code 3)
  if (command.space && command.space !== 'NoCare' && command.space !== actorSpace) {
    if (skipDetail) return GATE_FAST_FAIL_SPACE;
    return {
      passed: false,
      code: GATE_REJECTION.SpaceMismatch,
      detail: `requires space=${command.space}, actor is ${actorSpace}`,
    };
  }

  if (command.requiresPreDefuse && input.preDefuse !== true && !active?.activeState.poise?.preDefuse?.some(w =>
    active.localFrame >= (w.start_frame ?? 0) &&
    active.localFrame < (w.end_frame ?? active.activeState.horizon))) {
    return { passed: false, code: GATE_REJECTION.PostureDefuseGate, detail: 'Requires PreDefuse window' };
  }

  // 2. NeedTag gate (code 4)
  if (command.needTag !== undefined && command.needTag !== null && command.needTag !== 0 && !actorTags.has(command.needTag)) {
    if (skipDetail) return GATE_FAST_FAIL_TAG;
    return {
      passed: false,
      code: GATE_REJECTION.MissingNeedTag,
      detail: `missing NeedTag ${command.needTag}`,
    };
  }

  // 3. Cooldown gate
  if (cooldowns.isOnCooldown(command.skillId)) {
    if (skipDetail) return GATE_FAST_FAIL_CD;
    return {
      passed: false,
      code: GATE_REJECTION.CooldownActive,
      detail: `skill ${command.skillId} cooldown remaining ${cooldowns.remaining(command.skillId).toFixed(4)}s`,
    };
  }

  // 4. Team resource gate (strict > when current > 0 and stable)
  if (command.resType && (command.resCount ?? 0) > 0) {
    const curVal = teamResources[command.resType] ?? 0;
    const resCheck = checkTeamResourceGate(command.resType, command.resCount ?? 0, curVal, true);
    if (!resCheck.passed) {
      return resCheck;
    }
  }

  // 5. If actor is idle (no active cast), check PreSkills + ProtectDuration (code 5)
  if (!active) {
    const preSkills = command.preSkills;
    if (preSkills && preSkills.length > 0) {
      const preMatch =
        protectState.lastSkillId !== null &&
        preSkills.includes(protectState.lastSkillId) &&
        isWithinProtectWindow(protectState);
      if (!preMatch) {
        if (skipDetail) return GATE_FAST_FAIL_PRE;
        return {
          passed: false,
          code: GATE_REJECTION.PreSkillAndProtectFailed,
          detail: `requires preSkill in [${preSkills.join(',')}] within ProtectDuration (${protectState.durationSec}s)`,
        };
      }
      if (skipDetail) return GATE_FAST_PASS_PRE;
      return {
        passed: true,
        code: null,
        detail: `idle follow-up via ProtectDuration from ${protectState.lastSkillId}`,
        matchedPrePath: true,
      };
    }
    return GATE_IDLE_ALLOWED;
  }

  // 6. Active cast cancel gate evaluation (CancelFrameJudgement.md)
  const { activeState, localFrame } = active;
  const gates = activeState.cancelGates ?? EMPTY_CANCEL_GATES;
  const cancelPairs = activeState.cancelPairs;
  let pair: NonNullable<typeof cancelPairs>[number] | undefined;
  if (cancelPairs) {
    for (let i = 0; i < cancelPairs.length; i++) {
      if (cancelPairs[i]![0] === command.cmdIndex) {
        pair = cancelPairs[i];
        break;
      }
    }
  }

  if (pair) {
    const [, preFlag, passRanges] = pair;
    if (isFrameInRanges(localFrame, passRanges)) {
      if (skipDetail) return preFlag === 1 ? GATE_FAST_PASS_PRE : GATE_FAST_PASS;
      return {
        passed: true,
        code: null,
        detail: `cancel_pair pass at F${localFrame} (pre=${preFlag === 1})`,
        matchedPrePath: preFlag === 1,
        localFrame,
      };
    }
    if (skipDetail) return GATE_FAST_FAIL_CANCEL;
    // Diagnose exact blocking reason for clear UI / CLI evidence
    const groupLockRanges = command.group ? gates.groupLocks?.[command.group] : undefined;
    if (isFrameInRanges(localFrame, groupLockRanges)) {
      return {
        passed: false,
        code: GATE_REJECTION.GroupLocked,
        detail: `group '${command.group}' locked at F${localFrame}`,
        localFrame,
      };
    }
    if (preFlag === 1 && isFrameInRanges(localFrame, gates.denyPre)) {
      return {
        passed: false,
        code: GATE_REJECTION.DenyPreActive,
        detail: `pre-skill chain denied at F${localFrame} (denyPre active)`,
        localFrame,
      };
    }
    if (isFrameInRanges(localFrame, gates.inoperable)) {
      return {
        passed: false,
        code: GATE_REJECTION.Inoperable,
        detail: `inoperable window active at F${localFrame}`,
        localFrame,
      };
    }
    return {
      passed: false,
      code: GATE_REJECTION.CancelWindowClosed,
      detail: `cancel window closed for cmd[${command.cmdIndex}] (${command.skillId}) at F${localFrame}`,
      localFrame,
    };
  }

  // Fallback when no precomputed cancelPair exists for this command in active state
  if (skipDetail) return GATE_FAST_FAIL_CANCEL;
  const preSkills = command.preSkills ?? [];
  if (preSkills.length > 0 && !preSkills.includes(active.activeSkillId)) {
    return {
      passed: false,
      code: GATE_REJECTION.PreSkillAndProtectFailed,
      detail: `active skill ${active.activeSkillId} not in preSkills [${preSkills.join(',')}]`,
      localFrame,
    };
  }
  const groupLockRanges = command.group ? gates.groupLocks?.[command.group] : undefined;
  if (isFrameInRanges(localFrame, groupLockRanges)) {
    return {
      passed: false,
      code: GATE_REJECTION.GroupLocked,
      detail: `group '${command.group}' locked at F${localFrame}`,
      localFrame,
    };
  }
  if (isFrameInRanges(localFrame, gates.inoperable)) {
    return {
      passed: false,
      code: GATE_REJECTION.Inoperable,
      detail: `inoperable window active at F${localFrame}`,
      localFrame,
    };
  }
  return {
    passed: false,
    code: GATE_REJECTION.CancelWindowClosed,
    detail: `no valid cancel path from ${active.activeSkillId}:${activeState.state} to ${command.skillId} at F${localFrame}`,
    localFrame,
  };
}

/**
 * Evaluates move-cancel gate (e.g. Munin 10011011: F39 rejected, F40 accepted via moveCancel [40, 138)).
 */
export function evaluateMoveCancelGate(
  active: ActiveSkillGateContext | null,
  isFront: boolean = true,
): GateCheckResult {
  if (!isFront) {
    return {
      passed: false,
      code: GATE_REJECTION.OffFieldNotFront,
      detail: 'actor is off-field (not front character) and cannot start move cancel',
    };
  }
  if (!active) {
    return { passed: true, code: null, detail: 'idle_move_allowed' };
  }
  const { activeState, localFrame } = active;
  if (isFrameInRanges(localFrame, activeState.cancelGates?.moveCancel)) {
    return {
      passed: true,
      code: null,
      detail: `moveCancel open at F${localFrame}`,
      localFrame,
    };
  }
  return {
    passed: false,
    code: GATE_REJECTION.MoveCancelBlocked,
    detail: `moveCancel closed at F${localFrame} in ${active.activeSkillId}:${activeState.state}`,
    localFrame,
  };
}
