/**
 * Engine-faithful SPBuffSystem mounted strictly on Clock 1 (SPCombatTimeManager).
 *
 * Verified against Release 1.0 binary (SPBuffSystem: sub_A41B554 / sub_A422B5C /
 * sub_A428508 / sub_A429DC4):
 * - Driven exclusively by Clock 1 (combatDt) -> immune to Actor HitStop (PauseFrame 4/10).
 * - RefreshPolicy (0..3):
 *     0: ResetTimeAndClearAll     (refresh resets duration; expiry clears all & skips DoT)
 *     1: ResetTimeAndClearOnce    (refresh resets duration; expiry -1 stack -> if >0 reset & DoT with new stack)
 *     2: NoResetTimeAndClearAll   (refresh keeps remaining/tick timers; expiry clears all & skips DoT)
 *     3: NoResetTimeAndClearOnce  (refresh keeps remaining/tick timers; expiry -1 stack -> if >0 reset & DoT with new stack)
 * - SourceLimitRule / GroupLimitRule (0..1):
 *     0: ApplyNewFailed (reject at maxStacks)
 *     1: ReplaceFirst   (refresh & re-snapshot at maxStacks)
 * - Expiry is evaluated STRICTLY BEFORE DoT on each tick (remaining <= 1e-8f).
 * - DoT firing overwrites nextTickSec = intervalSec (discarding overflow remainder).
 * - Stacking or ReplaceFirst re-captures source DoT/HoT snapshot; if policy <= 1 and
 *   immediate === true, resets nextTickSec = 0 so next tick fires an extra immediate tick.
 * - Background suppression (onlyActiveInFront): remainingSec continues ticking down while
 *   off-field, DoT dispatch is suppressed, and Pause/Resume (reason 13/14) events fire.
 * - 3-metric coverage reporting: Time Coverage (union + weighted stacks), Hit Coverage,
 *   and Damage Coverage (including snapshot carryover).
 */

import {
  normalizeAttributeModifier,
  type AttributeGraph,
  type StatSnapshot,
} from './attributes.ts';
import type { BuffDef } from './contracts.ts';

export const BUFF_REFRESH_POLICY = {
  ResetTimeAndClearAll: 0,
  ResetTimeAndClearOnce: 1,
  NoResetTimeAndClearAll: 2,
  NoResetTimeAndClearOnce: 3,
} as const;

export type BuffRefreshPolicy = (typeof BUFF_REFRESH_POLICY)[keyof typeof BUFF_REFRESH_POLICY];

export const BUFF_LIMIT_RULE = {
  ApplyNewFailed: 0,
  ReplaceFirst: 1,
} as const;

export type BuffLimitRule = (typeof BUFF_LIMIT_RULE)[keyof typeof BUFF_LIMIT_RULE];

const EXPIRY_EPSILON_SEC = 1e-8;

interface AppliedModifierDelta {
  attr: string;
  kind: 'pctIn' | 'pctIso' | 'addIn' | 'addIso' | 'rateBp';
  appliedAmount: number;
}

export interface BuffInstance {
  instanceId: number;
  def: BuffDef;
  buffId: number;
  level: number;
  sourceId: string;
  targetId: string;
  isInfinite: boolean;
  fullDurationSec: number;
  intervalSec: number;
  appliedAtCombatSec: number;
  stacks: number;
  remainingSec: number;
  nextTickSec: number;
  pausedByBackground: boolean;
  sourceSnapshot: StatSnapshot | null;
  appliedModifiers: AppliedModifierDelta[];
  /** Internal lifecycle flag allowing O(1) removal checks during tick without Map.get(). */
  _removed?: boolean;
  /** Internal unboxed [remainingSec, nextTickSec] Float64Array to avoid per-frame HeapNumber boxing. */
  _timers?: Float64Array;
}

export interface BuffLifecycleCallbacks {
  readonly onBuffAcquired?: (inst: BuffInstance, refreshed: boolean) => void;
  readonly onBuffExpired?: (inst: BuffInstance, remainingStacks: number) => void;
  readonly onBuffRemoved?: (inst: BuffInstance, removedStacks: number, reason: string) => void;
  readonly onBuffPausedBg?: (inst: BuffInstance) => void;
  readonly onBuffResumedFg?: (inst: BuffInstance) => void;
  readonly onBuffDotTick?: (inst: BuffInstance, dotDamageId: number, dotHealId: number) => void;
}

export interface ApplyBuffInput {
  readonly targetId: string;
  readonly sourceId: string;
  readonly buffId: number;
  readonly level?: number;
  readonly count?: number;
  readonly overrideDurationMs?: number;
  readonly defOverride?: Partial<BuffDef>;
  readonly sourceAttrs?: AttributeGraph | null;
  readonly targetAttrs?: AttributeGraph | null;
  readonly combatSec: number;
  readonly callbacks?: BuffLifecycleCallbacks;
}

export interface BuffCoverageEntry {
  readonly targetId: string;
  readonly buffId: number;
  /** Active union duration in ms (Clock 1). */
  readonly activeMs: number;
  /** Time coverage ratio = activeSec / observationSec in [0, 1]. */
  readonly timeCoverageRatio: number;
  /** Stack-weighted average stacks over active time. */
  readonly avgStacksWhileActive: number;
  /** Stack-weighted average stacks over total observation time. */
  readonly weightedAvgStacks: number;
  /** Number of qualified combat hits observed. */
  readonly qualifiedHits: number;
  /** Number of qualified hits that had this buff active (or snapshot carryover). */
  readonly coveredHits: number;
  /** Hit coverage ratio = coveredHits / qualifiedHits. */
  readonly hitCoverageRatio: number;
  /** Total qualified damage observed (raw). */
  readonly qualifiedDamage: number;
  /** Qualified damage covered by this buff (raw). */
  readonly coveredDamage: number;
  /** Damage coverage ratio = coveredDamage / qualifiedDamage. */
  readonly damageCoverageRatio: number;
  readonly totalDotTicks: number;
}

interface CoverageInterval {
  readonly startSec: number;
  endSec: number | null;
  readonly stacks: number;
}

interface CoverageAccumulator {
  readonly targetId: string;
  readonly buffId: number;
  readonly segments: CoverageInterval[];
  coveredHits: number;
  coveredDamage: number;
  totalDotTicks: number;
}

const EMPTY_APPLIED_MODS: AppliedModifierDelta[] = [];

interface ParsedBuffMod {
  readonly attr: string;
  readonly kind: 'pctIn' | 'pctIso' | 'addIn' | 'addIso' | 'rateBp';
  readonly value: number;
}

const PARSED_BUFF_MODS_CACHE = new WeakMap<BuffDef, readonly ParsedBuffMod[]>();
const EMPTY_PARSED_MODS: readonly ParsedBuffMod[] = Object.freeze([]);

function getParsedBuffMods(def: BuffDef): readonly ParsedBuffMod[] {
  let cached = PARSED_BUFF_MODS_CACHE.get(def);
  if (cached !== undefined) return cached;
  if (def.modifiers.length === 0) {
    PARSED_BUFF_MODS_CACHE.set(def, EMPTY_PARSED_MODS);
    return EMPTY_PARSED_MODS;
  }
  const out: ParsedBuffMod[] = [];
  for (let i = 0; i < def.modifiers.length; i++) {
    const mod = def.modifiers[i]!;
    const rawVal = Number(mod.value);
    if (!Number.isFinite(rawVal) || rawVal === 0) continue;
    const norm = normalizeAttributeModifier(mod.attr, 'in');
    const kind: ParsedBuffMod['kind'] =
      norm.kind === 'pctOut'
        ? 'pctIn'
        : norm.kind === 'addOut'
          ? 'addIn'
          : norm.kind;
    out.push({ attr: norm.baseAttr, kind, value: rawVal });
  }
  cached = out.length > 0 ? out : EMPTY_PARSED_MODS;
  PARSED_BUFF_MODS_CACHE.set(def, cached);
  return cached;
}

function applyBuffModifiersToGraph(
  def: BuffDef,
  stacks: number,
  targetAttrs: AttributeGraph | null | undefined,
  modListPool?: AppliedModifierDelta[][][],
): AppliedModifierDelta[] {
  if (!targetAttrs || def.modifiers.length === 0 || stacks <= 0) return EMPTY_APPLIED_MODS;
  const parsed = getParsedBuffMods(def);
  const len = parsed.length;
  if (len === 0) return EMPTY_APPLIED_MODS;
  const scale = def.gradeScalesValue === false ? 1 : stacks;
  let applied: AppliedModifierDelta[] | undefined;
  if (modListPool !== undefined && len <= 4) {
    applied = modListPool[len]?.pop();
  }
  const reuse = applied !== undefined;
  if (!applied) {
    applied = new Array<AppliedModifierDelta>(len);
  }
  for (let i = 0; i < len; i++) {
    const pm = parsed[i]!;
    const delta = pm.value * scale;
    if (pm.kind === 'pctIn') {
      targetAttrs.addPctInBp(pm.attr, delta);
    } else if (pm.kind === 'pctIso') {
      targetAttrs.addPctIsoBp(pm.attr, delta);
    } else if (pm.kind === 'addIn') {
      targetAttrs.addFlatWithBackProp(pm.attr, 'in', delta);
    } else if (pm.kind === 'addIso') {
      targetAttrs.addFlatWithBackProp(pm.attr, 'iso', delta);
    } else {
      targetAttrs.addDirectRateBp(pm.attr, delta);
    }
    if (reuse) {
      const slot = applied[i]!;
      slot.attr = pm.attr;
      slot.kind = pm.kind;
      slot.appliedAmount = delta;
    } else {
      applied[i] = { attr: pm.attr, kind: pm.kind, appliedAmount: delta };
    }
  }
  return applied;
}

function revertBuffModifiersFromGraph(
  applied: readonly AppliedModifierDelta[],
  targetAttrs: AttributeGraph | null | undefined,
): void {
  if (!targetAttrs || applied.length === 0) return;
  for (let i = applied.length - 1; i >= 0; i--) {
    const mod = applied[i]!;
    if (mod.kind === 'pctIn') {
      targetAttrs.addPctInBp(mod.attr, -mod.appliedAmount);
    } else if (mod.kind === 'pctIso') {
      targetAttrs.addPctIsoBp(mod.attr, -mod.appliedAmount);
    } else if (mod.kind === 'addIn') {
      targetAttrs.addFlatWithBackProp(mod.attr, 'in', -mod.appliedAmount);
    } else if (mod.kind === 'addIso') {
      targetAttrs.addFlatWithBackProp(mod.attr, 'iso', -mod.appliedAmount);
    } else {
      targetAttrs.addDirectRateBp(mod.attr, -mod.appliedAmount);
    }
  }
}

export interface BuffDefCatalog {
  readonly defsByRowId: ReadonlyMap<number, BuffDef>;
  readonly defsByBuffLevel: ReadonlyMap<string, BuffDef>;
  readonly defsByBuffLevelInt: ReadonlyMap<number, BuffDef>;
  readonly defaultDefByBuffId: ReadonlyMap<number, BuffDef>;
}

const EMPTY_NUM_LIST: readonly number[] = Object.freeze([]);
const DEFAULT_GROUPS_LIST: readonly number[] = Object.freeze([0]);
const EMPTY_MODS_LIST: readonly { readonly attr: string; readonly value: string }[] = Object.freeze([]);

/**
 * Hydrates a compact wire BuffDef (which omits lossless defaults in core.json)
 * into a complete runtime BuffDef.
 */
export function hydrateBuffDef(raw: Partial<BuffDef> & Pick<BuffDef, 'id' | 'buffId' | 'durationMs'>): BuffDef {
  return {
    id: raw.id,
    buffId: raw.buffId,
    level: raw.level ?? 1,
    tag: raw.tag ?? 0,
    tagPriority: raw.tagPriority ?? 1,
    groups: raw.groups ?? DEFAULT_GROUPS_LIST,
    durationMs: raw.durationMs,
    intervalMs: raw.intervalMs ?? -1,
    immediate: raw.immediate ?? true,
    gradeScalesValue: raw.gradeScalesValue ?? true,
    onlyActiveInFront: raw.onlyActiveInFront ?? false,
    maxStacks: raw.maxStacks ?? 1,
    limitRule: raw.limitRule ?? 1,
    refreshPolicy: raw.refreshPolicy ?? 0,
    removeOnSourceDie: raw.removeOnSourceDie ?? true,
    removeOnSwitch: raw.removeOnSwitch ?? false,
    reliedOn: raw.reliedOn ?? EMPTY_NUM_LIST,
    atomicState: raw.atomicState ?? 'NoCare',
    dotDamageId: raw.dotDamageId ?? 0,
    dotHealId: raw.dotHealId ?? 0,
    attrTickMode: raw.attrTickMode ?? 0,
    shieldId: raw.shieldId ?? 0,
    modifiers: raw.modifiers ?? EMPTY_MODS_LIST,
  };
}

export function createBuffDefCatalog(buffDefs: Readonly<Record<string, BuffDef>>): BuffDefCatalog {
  const defsByRowId = new Map<number, BuffDef>();
  const defsByBuffLevel = new Map<string, BuffDef>();
  const defsByBuffLevelInt = new Map<number, BuffDef>();
  const defaultDefByBuffId = new Map<number, BuffDef>();
  for (const rawDef of Object.values(buffDefs)) {
    const def = hydrateBuffDef(rawDef);
    defsByRowId.set(def.id, def);
    defsByBuffLevel.set(`${def.buffId}:${def.level}`, def);
    if (def.level >= 0 && def.level < 1024) {
      defsByBuffLevelInt.set(def.buffId * 1024 + def.level, def);
    }
    const existing = defaultDefByBuffId.get(def.buffId);
    if (!existing || def.level < existing.level) {
      defaultDefByBuffId.set(def.buffId, def);
    }
  }
  return { defsByRowId, defsByBuffLevel, defsByBuffLevelInt, defaultDefByBuffId };
}

export class SPBuffSystem {
  private readonly defsByRowId: Map<number, BuffDef>;
  private readonly defsByBuffLevel: Map<string, BuffDef>;
  private readonly defsByBuffLevelInt: Map<number, BuffDef>;
  private readonly defaultDefByBuffId: Map<number, BuffDef>;
  private readonly baseCatalog: BuffDefCatalog | null;
  private readonly instances: Map<number, BuffInstance> = new Map();
  private readonly tickableList: BuffInstance[] = [];
  private readonly tickScratchList: BuffInstance[] = [];
  private readonly freeTimers: Float64Array[] = [];
  private readonly freeInstances: BuffInstance[] = [];
  private readonly freeModLists: AppliedModifierDelta[][][] = [[], [], [], [], []];
  private readonly instancesByTarget: Map<string, BuffInstance[]> = new Map();
  private readonly attrGraphByActor: Map<string, AttributeGraph> = new Map();
  private readonly coverage: Map<string, CoverageAccumulator> = new Map();
  private nextInstanceId: number = 1;
  private totalQualifiedHits: number = 0;
  private totalQualifiedDamage: number = 0;
  private readonly collectCoverage: boolean;
  private defaultCallbacks?: BuffLifecycleCallbacks;
  /** Public O(1) scheduling metadata for hot-loop wake checks (avoiding per-frame tick calls). */
  tickableCount: number = 0;
  frontOnlyCount: number = 0;
  nextEventCombatSec: number = Number.POSITIVE_INFINITY;
  private lastTickCombatSec: number = 0;
  private inTick: boolean = false;

  constructor(
    buffDefsOrCatalog: Readonly<Record<string, BuffDef>> | BuffDefCatalog,
    options?: {
      readonly collectCoverage?: boolean;
      readonly defaultCallbacks?: BuffLifecycleCallbacks;
    },
  ) {
    this.collectCoverage = options?.collectCoverage ?? true;
    this.defaultCallbacks = options?.defaultCallbacks;
    if (
      'defsByRowId' in buffDefsOrCatalog &&
      buffDefsOrCatalog.defsByRowId instanceof Map
    ) {
      this.baseCatalog = buffDefsOrCatalog as BuffDefCatalog;
      this.defsByRowId = new Map();
      this.defsByBuffLevel = new Map();
      this.defsByBuffLevelInt = new Map();
      this.defaultDefByBuffId = new Map();
    } else {
      this.baseCatalog = null;
      this.defsByRowId = new Map();
      this.defsByBuffLevel = new Map();
      this.defsByBuffLevelInt = new Map();
      this.defaultDefByBuffId = new Map();
      for (const def of Object.values(buffDefsOrCatalog as Readonly<Record<string, BuffDef>>)) {
        this.registerBuffDef(hydrateBuffDef(def));
      }
    }
  }

  setDefaultCallbacks(callbacks: BuffLifecycleCallbacks): void {
    this.defaultCallbacks = callbacks;
  }

  hasActiveBuffs(): boolean {
    return this.instances.size > 0;
  }

  /** Fast O(1) check whether any active buff needs per-frame duration, DoT, or front/back checks. */
  hasTickableBuffs(): boolean {
    return this.tickableList.length > 0;
  }

  private allocTimerPair(rem: number, nextTick: number): Float64Array {
    const t = this.freeTimers.pop() ?? new Float64Array(2);
    t[0] = rem;
    t[1] = nextTick;
    return t;
  }

  private releaseModList(mods: AppliedModifierDelta[]): void {
    const len = mods.length;
    if (len >= 1 && len <= 4 && mods !== EMPTY_APPLIED_MODS) {
      const bucket = this.freeModLists[len]!;
      if (bucket.length < 64) bucket.push(mods);
    }
  }

  resetRunState(): void {
    for (const inst of this.instances.values()) {
      if (inst._timers !== undefined && this.freeTimers.length < 64) {
        this.freeTimers.push(inst._timers);
        inst._timers = undefined;
      }
      this.releaseModList(inst.appliedModifiers);
      inst.appliedModifiers = EMPTY_APPLIED_MODS;
      inst.sourceSnapshot = null;
      if (this.freeInstances.length < 64) {
        this.freeInstances.push(inst);
      }
    }
    this.instances.clear();
    this.tickableList.length = 0;
    for (const list of this.instancesByTarget.values()) {
      list.length = 0;
    }
    this.attrGraphByActor.clear();
    this.coverage.clear();
    this.nextInstanceId = 1;
    this.totalQualifiedHits = 0;
    this.totalQualifiedDamage = 0;
    this.tickableCount = 0;
    this.frontOnlyCount = 0;
    this.nextEventCombatSec = Number.POSITIVE_INFINITY;
    this.lastTickCombatSec = 0;
    this.inTick = false;
  }

  private syncTickableTimersTo(combatSec: number): void {
    if (this.inTick || combatSec <= this.lastTickCombatSec) return;
    const elapsed = combatSec - this.lastTickCombatSec;
    this.lastTickCombatSec = combatSec;
    const list = this.tickableList;
    for (let i = 0; i < list.length; i++) {
      const inst = list[i]!;
      const t = inst._timers;
      if (!t) continue;
      if (!inst.isInfinite) {
        t[0] = t[0]! - elapsed;
      }
      if (inst.intervalSec > 0 && !inst.pausedByBackground) {
        t[1] = t[1]! - elapsed;
      }
    }
  }

  private registerDeadline(combatSec: number, inst: BuffInstance): void {
    const t = inst._timers;
    if (!t) return;
    if (!inst.isInfinite) {
      const expAt = combatSec + t[0]!;
      if (expAt < this.nextEventCombatSec) this.nextEventCombatSec = expAt;
    }
    if (inst.intervalSec > 0) {
      const dotAt = combatSec + t[1]!;
      if (dotAt < this.nextEventCombatSec) this.nextEventCombatSec = dotAt;
    }
  }

  private recomputeNextEventSec(combatSec: number): void {
    let minSec = Number.POSITIVE_INFINITY;
    const list = this.tickableList;
    for (let i = 0; i < list.length; i++) {
      const inst = list[i]!;
      const t = inst._timers;
      if (!t) continue;
      if (!inst.isInfinite) {
        const expAt = combatSec + t[0]!;
        if (expAt < minSec) minSec = expAt;
      }
      if (inst.intervalSec > 0) {
        const dotAt = combatSec + t[1]!;
        if (dotAt < minSec) minSec = dotAt;
      }
    }
    this.nextEventCombatSec = minSec;
  }

  registerBuffDef(def: BuffDef): void {
    this.defsByRowId.set(def.id, def);
    this.defsByBuffLevel.set(`${def.buffId}:${def.level}`, def);
    if (def.level >= 0 && def.level < 1024) {
      this.defsByBuffLevelInt.set(def.buffId * 1024 + def.level, def);
    }
    const existing = this.defaultDefByBuffId.get(def.buffId);
    if (!existing || def.level < existing.level) {
      this.defaultDefByBuffId.set(def.buffId, def);
    }
  }

  bindActorAttributes(actorId: string, attrs: AttributeGraph): void {
    this.attrGraphByActor.set(actorId, attrs);
  }

  resolveBuffDef(buffId: number, level: number = 1): BuffDef | null {
    if (level >= 0 && level < 1024) {
      const intKey = buffId * 1024 + level;
      const found =
        this.defsByBuffLevelInt.get(intKey) ??
        this.baseCatalog?.defsByBuffLevelInt.get(intKey);
      if (found !== undefined) return found;
    } else {
      const key = `${buffId}:${level}`;
      const found =
        this.defsByBuffLevel.get(key) ??
        this.baseCatalog?.defsByBuffLevel.get(key);
      if (found !== undefined) return found;
    }
    return (
      this.defaultDefByBuffId.get(buffId) ??
      this.baseCatalog?.defaultDefByBuffId.get(buffId) ??
      this.defsByRowId.get(buffId) ??
      this.baseCatalog?.defsByRowId.get(buffId) ??
      null
    );
  }

  private getOrCreateCoverage(targetId: string, buffId: number): CoverageAccumulator {
    const key = `${targetId}:${buffId}`;
    let acc = this.coverage.get(key);
    if (!acc) {
      acc = {
        targetId,
        buffId,
        segments: [],
        coveredHits: 0,
        coveredDamage: 0,
        totalDotTicks: 0,
      };
      this.coverage.set(key, acc);
    }
    return acc;
  }

  private openCoverageSegment(targetId: string, buffId: number, stacks: number, combatSec: number): void {
    if (!this.collectCoverage) return;
    const acc = this.getOrCreateCoverage(targetId, buffId);
    const last = acc.segments[acc.segments.length - 1];
    if (last && last.endSec === null) {
      if (last.stacks === stacks) return;
      last.endSec = combatSec;
    }
    if (stacks > 0) {
      acc.segments.push({ startSec: combatSec, endSec: null, stacks });
    }
  }

  private closeCoverageSegment(targetId: string, buffId: number, combatSec: number): void {
    if (!this.collectCoverage) return;
    const acc = this.coverage.get(`${targetId}:${buffId}`);
    if (!acc) return;
    const last = acc.segments[acc.segments.length - 1];
    if (last && last.endSec === null) {
      last.endSec = combatSec;
    }
  }

  private removeInstanceInternal(
    inst: BuffInstance,
    combatSec: number,
    reason: string,
    callbacks?: BuffLifecycleCallbacks,
    isExpiry: boolean = false,
  ): void {
    const targetAttrs = this.attrGraphByActor.get(inst.targetId);
    revertBuffModifiersFromGraph(inst.appliedModifiers, targetAttrs);
    this.releaseModList(inst.appliedModifiers);
    inst.appliedModifiers = EMPTY_APPLIED_MODS;
    inst._removed = true;
    this.instances.delete(inst.instanceId);
    if (!inst.isInfinite || inst.intervalSec > 0 || inst.def.onlyActiveInFront) {
      const idx = this.tickableList.indexOf(inst);
      if (idx >= 0) {
        this.tickableList.splice(idx, 1);
        this.tickableCount = this.tickableList.length;
      }
      if (inst.def.onlyActiveInFront && this.frontOnlyCount > 0) {
        this.frontOnlyCount -= 1;
      }
      if (inst._timers !== undefined && this.freeTimers.length < 64) {
        this.freeTimers.push(inst._timers);
        inst._timers = undefined;
      }
    }
    const list = this.instancesByTarget.get(inst.targetId);
    if (list) {
      const idx = list.indexOf(inst);
      if (idx >= 0) list.splice(idx, 1);
    }
    const remainingTotal = this.getBuffStacks(inst.targetId, inst.buffId);
    if (remainingTotal <= 0) {
      this.closeCoverageSegment(inst.targetId, inst.buffId, combatSec);
    } else {
      this.openCoverageSegment(inst.targetId, inst.buffId, remainingTotal, combatSec);
    }
    const cb = callbacks ?? this.defaultCallbacks;
    if (isExpiry) {
      cb?.onBuffExpired?.(inst, 0);
    } else {
      cb?.onBuffRemoved?.(inst, inst.stacks, reason);
    }
    inst.sourceSnapshot = null;
    if (!this.collectCoverage && this.freeInstances.length < 64) {
      this.freeInstances.push(inst);
    }
  }

  private updateInstanceStacks(inst: BuffInstance, newStacks: number, combatSec: number): void {
    const targetAttrs = this.attrGraphByActor.get(inst.targetId);
    const applied = inst.appliedModifiers;
    if (targetAttrs && applied.length > 0 && newStacks > 0) {
      if (inst.def.gradeScalesValue === false) {
        inst.stacks = newStacks;
      } else {
        revertBuffModifiersFromGraph(applied, targetAttrs);
        inst.stacks = newStacks;
        const parsed = getParsedBuffMods(inst.def);
        for (let i = 0; i < parsed.length; i++) {
          const pm = parsed[i]!;
          const delta = pm.value * newStacks;
          const mod = applied[i]!;
          mod.appliedAmount = delta;
          if (mod.kind === 'pctIn') {
            targetAttrs.addPctInBp(mod.attr, delta);
          } else if (mod.kind === 'pctIso') {
            targetAttrs.addPctIsoBp(mod.attr, delta);
          } else if (mod.kind === 'addIn') {
            targetAttrs.addFlatWithBackProp(mod.attr, 'in', delta);
          } else if (mod.kind === 'addIso') {
            targetAttrs.addFlatWithBackProp(mod.attr, 'iso', delta);
          } else {
            targetAttrs.addDirectRateBp(mod.attr, delta);
          }
        }
      }
    } else {
      revertBuffModifiersFromGraph(applied, targetAttrs);
      this.releaseModList(applied);
      inst.stacks = newStacks;
      inst.appliedModifiers = applyBuffModifiersToGraph(inst.def, newStacks, targetAttrs, this.freeModLists);
    }
    if (this.collectCoverage) {
      const total = this.getBuffStacks(inst.targetId, inst.buffId);
      this.openCoverageSegment(inst.targetId, inst.buffId, total, combatSec);
    }
  }

  /**
   * Apply a buff (up to `count` applications, clamped [1, 255] matching sub_A12FB64).
   * Returns true if at least one application succeeded.
   */
  applyBuff(input: ApplyBuffInput): boolean {
    const baseDef = this.resolveBuffDef(input.buffId, input.level ?? 1);
    if (!baseDef && !input.defOverride) return false;
    const def: BuffDef = input.defOverride
      ? {
          id: baseDef?.id ?? input.buffId * 1000 + (input.level ?? 1),
          buffId: baseDef?.buffId ?? input.buffId,
          level: baseDef?.level ?? (input.level ?? 1),
          tag: baseDef?.tag ?? 0,
          tagPriority: baseDef?.tagPriority ?? 0,
          groups: baseDef?.groups ?? [],
          durationMs: baseDef?.durationMs ?? -1,
          intervalMs: baseDef?.intervalMs ?? -1,
          immediate: baseDef?.immediate ?? true,
          gradeScalesValue: baseDef?.gradeScalesValue ?? true,
          onlyActiveInFront: baseDef?.onlyActiveInFront ?? false,
          maxStacks: baseDef?.maxStacks ?? 1,
          limitRule: baseDef?.limitRule ?? BUFF_LIMIT_RULE.ReplaceFirst,
          refreshPolicy: baseDef?.refreshPolicy ?? BUFF_REFRESH_POLICY.ResetTimeAndClearAll,
          removeOnSourceDie: baseDef?.removeOnSourceDie ?? false,
          removeOnSwitch: baseDef?.removeOnSwitch ?? false,
          reliedOn: baseDef?.reliedOn ?? [],
          atomicState: baseDef?.atomicState ?? 'NoCare',
          dotDamageId: baseDef?.dotDamageId ?? 0,
          dotHealId: baseDef?.dotHealId ?? 0,
          attrTickMode: baseDef?.attrTickMode ?? 0,
          shieldId: baseDef?.shieldId ?? 0,
          modifiers: baseDef?.modifiers ?? [],
          ...input.defOverride,
        }
      : baseDef!;

    const count = Math.min(255, Math.max(1, Math.trunc(input.count ?? 1)));
    // Each stack consumes an event and may trigger callbacks even without a trace.
    let anySuccess = false;
    for (let i = 0; i < count; i++) {
      if (this.applySingleBuff(def, input, 1)) {
        anySuccess = true;
      }
    }
    return anySuccess;
  }

  private applySingleBuff(def: BuffDef, input: ApplyBuffInput, stackDelta: number = 1): boolean {
    if (this.tickableList.length > 0 && input.combatSec > this.lastTickCombatSec) {
      this.syncTickableTimersTo(input.combatSec);
    } else if (!this.inTick && input.combatSec > this.lastTickCombatSec) {
      this.lastTickCombatSec = input.combatSec;
    }
    const targetList = this.instancesByTarget.get(input.targetId) ?? [];
    if (!this.instancesByTarget.has(input.targetId)) {
      this.instancesByTarget.set(input.targetId, targetList);
    }

    // 1. Same-tag priority exclusivity check (Buff_Tag + SameTagPriority)
    if (def.tag > 0) {
      let hasSameTag = false;
      for (let i = 0; i < targetList.length; i++) {
        const b = targetList[i]!;
        if (b.def.tag === def.tag && b.buffId !== def.buffId) {
          hasSameTag = true;
          if (b.def.tagPriority > def.tagPriority) {
            return false;
          }
        }
      }
      if (hasSameTag) {
        for (let i = targetList.length - 1; i >= 0; i--) {
          const b = targetList[i]!;
          if (b.def.tag === def.tag && b.buffId !== def.buffId) {
            this.removeInstanceInternal(b, input.combatSec, 'replaced_by_tag_priority', input.callbacks);
          }
        }
      }
    }

    // 2. Duration calculation (verified sub_A421434: overrideDurationMs === 0 uses table BuffDuration)
    const rawDurMs =
      input.overrideDurationMs !== undefined && input.overrideDurationMs !== 0
        ? input.overrideDurationMs
        : def.durationMs;
    const isInfinite = rawDurMs < 0;
    const fullDurationSec = isInfinite ? Number.POSITIVE_INFINITY : rawDurMs / 1000;
    const intervalSec = def.intervalMs > 0 ? def.intervalMs / 1000 : -1;

    const srcAttrs = input.sourceAttrs ?? this.attrGraphByActor.get(input.sourceId) ?? null;
    const tgtAttrs = input.targetAttrs ?? this.attrGraphByActor.get(input.targetId) ?? null;
    if (tgtAttrs && !this.attrGraphByActor.has(input.targetId)) {
      this.attrGraphByActor.set(input.targetId, tgtAttrs);
    }

    // 3. Check existing instance of same buffId on target
    let existing: BuffInstance | undefined;
    for (let i = 0; i < targetList.length; i++) {
      const b = targetList[i]!;
      if (b.buffId === def.buffId) {
        existing = b;
        break;
      }
    }
    const maxStacks = Math.max(1, def.maxStacks);
    const needsSnapshot =
      srcAttrs !== null && (intervalSec > 0 || def.dotDamageId > 0 || def.dotHealId > 0);
    if (existing) {
      const canStack = existing.stacks < maxStacks;
      if (!canStack && def.limitRule === BUFF_LIMIT_RULE.ApplyNewFailed) {
        return false;
      }

      // Re-capture DoT/HoT attacker snapshot on stack or ReplaceFirst (sub_A41B554 / sub_A422B5C)
      if (needsSnapshot) {
        existing.sourceSnapshot = srcAttrs!.captureSnapshot();
      }
      if (canStack) {
        this.updateInstanceStacks(existing, Math.min(maxStacks, existing.stacks + stackDelta), input.combatSec);
      }

      // RefreshPolicy <= 1 resets remaining time AND (if immediate && DoT) resets nextTickSec = 0!
      if (
        def.refreshPolicy === BUFF_REFRESH_POLICY.ResetTimeAndClearAll ||
        def.refreshPolicy === BUFF_REFRESH_POLICY.ResetTimeAndClearOnce
      ) {
        existing.remainingSec = fullDurationSec;
        if (existing._timers) existing._timers[0] = fullDurationSec;
        if (def.immediate && existing.intervalSec > 0) {
          existing.nextTickSec = 0;
          if (existing._timers) existing._timers[1] = 0;
        }
        this.registerDeadline(input.combatSec, existing);
      }
      // RefreshPolicy 2 or 3 explicitly leaves remainingSec & nextTickSec untouched!

      (input.callbacks ?? this.defaultCallbacks)?.onBuffAcquired?.(existing, true);
      return true;
    }

    // 4. Create brand-new instance (or reuse pooled instance in non-coverage MC mode)
    const initStacks = Math.min(maxStacks, stackDelta);
    const initNextTick = intervalSec > 0 ? (def.immediate ? 0 : intervalSec) : Number.POSITIVE_INFINITY;
    const needsTick = !isInfinite || intervalSec > 0 || def.onlyActiveInFront;
    const timers = needsTick ? this.allocTimerPair(fullDurationSec, initNextTick) : undefined;
    const pooled = !this.collectCoverage ? this.freeInstances.pop() : undefined;
    let inst: BuffInstance;
    if (pooled !== undefined) {
      pooled.instanceId = this.nextInstanceId++;
      pooled.def = def;
      pooled.buffId = def.buffId;
      pooled.level = def.level;
      pooled.sourceId = input.sourceId;
      pooled.targetId = input.targetId;
      pooled.isInfinite = isInfinite;
      pooled.fullDurationSec = fullDurationSec;
      pooled.intervalSec = intervalSec;
      pooled.appliedAtCombatSec = input.combatSec;
      pooled.stacks = initStacks;
      pooled.remainingSec = fullDurationSec;
      pooled.nextTickSec = initNextTick;
      pooled.pausedByBackground = false;
      pooled.sourceSnapshot = needsSnapshot ? srcAttrs!.captureSnapshot() : null;
      pooled.appliedModifiers = EMPTY_APPLIED_MODS;
      pooled._removed = false;
      pooled._timers = timers;
      inst = pooled;
    } else {
      inst = {
        instanceId: this.nextInstanceId++,
        def,
        buffId: def.buffId,
        level: def.level,
        sourceId: input.sourceId,
        targetId: input.targetId,
        isInfinite,
        fullDurationSec,
        intervalSec,
        appliedAtCombatSec: input.combatSec,
        stacks: initStacks,
        remainingSec: fullDurationSec,
        nextTickSec: initNextTick,
        pausedByBackground: false,
        sourceSnapshot: needsSnapshot ? srcAttrs!.captureSnapshot() : null,
        appliedModifiers: EMPTY_APPLIED_MODS,
        _removed: false,
        _timers: timers,
      };
    }
    inst.appliedModifiers = applyBuffModifiersToGraph(def, initStacks, tgtAttrs, this.freeModLists);
    this.instances.set(inst.instanceId, inst);
    if (needsTick) {
      this.tickableList.push(inst);
      this.tickableCount = this.tickableList.length;
      if (def.onlyActiveInFront) this.frontOnlyCount += 1;
      this.registerDeadline(input.combatSec, inst);
    }
    targetList.push(inst);
    if (this.collectCoverage) {
      this.openCoverageSegment(input.targetId, def.buffId, this.getBuffStacks(input.targetId, def.buffId), input.combatSec);
    }
    (input.callbacks ?? this.defaultCallbacks)?.onBuffAcquired?.(inst, false);
    return true;
  }

  /**
   * Remove buff stacks (verified sub_A130864: removeCount < 0 removes ALL stacks; >= 1 removes N stacks).
   */
  removeBuff(
    targetId: string,
    buffId: number,
    removeCount: number = -1,
    combatSec: number = 0,
    reason: string = 'removed_by_affix',
    callbacks?: BuffLifecycleCallbacks,
  ): boolean {
    const list = this.instancesByTarget.get(targetId);
    if (!list || list.length === 0) return false;
    let inst: BuffInstance | undefined;
    for (let i = 0; i < list.length; i++) {
      if (list[i]!.buffId === buffId) {
        inst = list[i];
        break;
      }
    }
    if (!inst) return false;

    if (removeCount < 0 || removeCount >= inst.stacks) {
      this.removeInstanceInternal(inst, combatSec, reason, callbacks, false);
      return true;
    }
    const newStacks = inst.stacks - Math.trunc(removeCount);
    this.updateInstanceStacks(inst, newStacks, combatSec);
    (callbacks ?? this.defaultCallbacks)?.onBuffRemoved?.(inst, Math.trunc(removeCount), reason);
    return true;
  }

  /** Modify buff stacks directly (30037 ModifyBuffGrade). */
  modifyBuffStacks(
    targetId: string,
    buffId: number,
    deltaStacks: number,
    combatSec: number,
    callbacks?: BuffLifecycleCallbacks,
  ): boolean {
    const list = this.instancesByTarget.get(targetId);
    if (!list || list.length === 0) return false;
    let inst: BuffInstance | undefined;
    for (let i = 0; i < list.length; i++) {
      if (list[i]!.buffId === buffId) {
        inst = list[i];
        break;
      }
    }
    if (!inst) return false;
    const next = Math.min(Math.max(1, inst.def.maxStacks), inst.stacks + Math.trunc(deltaStacks));
    if (next <= 0) {
      this.removeInstanceInternal(inst, combatSec, 'stacks_depleted', callbacks, false);
      return true;
    }
    this.updateInstanceStacks(inst, next, combatSec);
    return true;
  }

  /** Handle front character swap: remove buffs marked removeOnSwitch on leaving character. */
  onCharacterSwitch(
    prevFrontId: string,
    combatSec: number,
    callbacks?: BuffLifecycleCallbacks,
  ): void {
    const list = this.instancesByTarget.get(prevFrontId);
    if (!list || list.length === 0) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const inst = list[i]!;
      if (inst.def.removeOnSwitch) {
        this.removeInstanceInternal(inst, combatSec, 'removed_on_switch', callbacks, false);
      }
    }
  }

  /** Zero-Float64-arg wrapper reading combatDt=stepF64[2] and combatSec=clockF64[0]. */
  tickFromF64(
    clockF64: Float64Array,
    stepF64: Float64Array,
    isActorInFront: (actorId: string) => boolean,
    callbacks?: BuffLifecycleCallbacks,
  ): void {
    this.tick(stepF64[2]!, clockF64[0]!, isActorInFront, callbacks);
  }

  /**
   * Clock 1 tick (verified SPBuffSystem::Tick 0xA429DC4 L1933-2102):
   * 1. Expiry checked FIRST (remaining -= combatDt <= 1e-8)
   *    - ClearAll (0, 2): remove & SKIP DoT on this frame
   *    - ClearOnce (1, 3): stacks -= 1; if >0 reset duration & execute DoT with NEW stack count
   * 2. Background suppression (onlyActiveInFront): duration decays normally; DoT suppressed
   * 3. DoT tick (nextTick -= combatDt <= 1e-8): fire DoT, then overwrite nextTick = intervalSec (discard remainder)
   */
  tick(
    combatDt: number,
    combatSec: number,
    isActorInFront: (actorId: string) => boolean,
    callbacks?: BuffLifecycleCallbacks,
  ): void {
    const n = this.tickableList.length;
    if (combatDt <= 0 || n === 0) return;
    if (
      this.frontOnlyCount === 0 &&
      combatSec > this.lastTickCombatSec &&
      combatSec < this.nextEventCombatSec - 1e-5
    ) {
      return;
    }
    const stepDt =
      combatSec > this.lastTickCombatSec ? combatSec - this.lastTickCombatSec : combatDt;
    if (combatSec > this.lastTickCombatSec) {
      this.lastTickCombatSec = combatSec;
    }

    const cb = callbacks ?? this.defaultCallbacks;
    const scratch = this.tickScratchList;
    for (let i = 0; i < n; i++) {
      scratch[i] = this.tickableList[i]!;
    }

    this.inTick = true;
    try {
    for (let i = 0; i < n; i++) {
      const inst = scratch[i]!;
      if (inst._removed) continue;
      const t = inst._timers!;

      // 1. Duration countdown & Expiry BEFORE DoT
      if (!inst.isInfinite) {
        const nextRem = t[0]! - stepDt;
        t[0] = nextRem;
        if (nextRem <= EXPIRY_EPSILON_SEC) {
          const policy = inst.def.refreshPolicy;
          if (
            policy === BUFF_REFRESH_POLICY.ResetTimeAndClearOnce ||
            policy === BUFF_REFRESH_POLICY.NoResetTimeAndClearOnce
          ) {
            if (inst.stacks > 1) {
              this.updateInstanceStacks(inst, inst.stacks - 1, combatSec);
              t[0] = inst.fullDurationSec;
              inst.remainingSec = inst.fullDurationSec;
              cb?.onBuffExpired?.(inst, inst.stacks);
              // Fall through -> DoT executes with NEW reduced stack count!
            } else {
              inst.remainingSec = nextRem;
              this.removeInstanceInternal(inst, combatSec, 'expired_clear_once', cb, true);
              continue;
            }
          } else {
            // Policy 0 or 2 (ClearAll): remove all stacks & SKIP DoT on expiry frame
            inst.remainingSec = nextRem;
            this.removeInstanceInternal(inst, combatSec, 'expired_clear_all', cb, true);
            continue;
          }
        }
      }

      // 2. Background suppression check (onlyActiveInFront) — skip isActorInFront lookup when false!
      if (inst.def.onlyActiveInFront) {
        if (!isActorInFront(inst.targetId)) {
          if (!inst.pausedByBackground) {
            inst.pausedByBackground = true;
            cb?.onBuffPausedBg?.(inst);
          }
          continue;
        } else if (inst.pausedByBackground) {
          inst.pausedByBackground = false;
          cb?.onBuffResumedFg?.(inst);
        }
      }

      // 3. DoT / HoT countdown with exact remainder discard (overwrite nextTickSec = intervalSec)
      if (inst.intervalSec > 0) {
        const nextTick = t[1]! - stepDt;
        t[1] = nextTick;
        if (nextTick <= EXPIRY_EPSILON_SEC) {
          t[1] = inst.intervalSec;
          inst.nextTickSec = inst.intervalSec;
          if (this.collectCoverage) {
            this.getOrCreateCoverage(inst.targetId, inst.buffId).totalDotTicks += 1;
          }
          cb?.onBuffDotTick?.(inst, inst.def.dotDamageId, inst.def.dotHealId);
        }
      }
    }
    } finally {
      this.inTick = false;
      this.recomputeNextEventSec(combatSec);
    }
  }

  getBuffStacks(targetId: string, buffId: number): number {
    const list = this.instancesByTarget.get(targetId);
    if (!list) return 0;
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]!;
      if (b.buffId === buffId) total += b.stacks;
    }
    return total;
  }

  getActiveBuffs(targetId?: string): readonly BuffInstance[] {
    const syncTimers = (list: readonly BuffInstance[]): void => {
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (b._timers) {
          b.remainingSec = b._timers[0]!;
          b.nextTickSec = b._timers[1]!;
        }
      }
    };
    if (targetId !== undefined) {
      const list = this.instancesByTarget.get(targetId) ?? [];
      syncTimers(list);
      return list;
    }
    const all = Array.from(this.instances.values());
    syncTimers(all);
    return all;
  }

  /**
   * Record a qualified combat hit for Hit Coverage & Damage Coverage metrics.
   * Covers all buffs active on attacker and target, plus optional snapshot-carryover buffs.
   */
  recordQualifiedHit(
    attackerId: string,
    targetId: string,
    damageRaw: number,
    carryoverBuffs?: readonly { readonly targetId: string; readonly buffId: number }[],
  ): void {
    if (!this.collectCoverage) return;
    this.totalQualifiedHits += 1;
    this.totalQualifiedDamage += damageRaw;

    const seen = new Set<string>();
    const mark = (tid: string, bid: number): void => {
      const key = `${tid}:${bid}`;
      if (seen.has(key)) return;
      seen.add(key);
      const acc = this.getOrCreateCoverage(tid, bid);
      acc.coveredHits += 1;
      acc.coveredDamage += damageRaw;
    };

    for (const b of this.instancesByTarget.get(attackerId) ?? []) {
      mark(attackerId, b.buffId);
    }
    for (const b of this.instancesByTarget.get(targetId) ?? []) {
      mark(targetId, b.buffId);
    }
    if (carryoverBuffs) {
      for (const cb of carryoverBuffs) {
        mark(cb.targetId, cb.buffId);
      }
    }
  }

  /**
   * Compute 3-metric coverage report (Time Coverage + Weighted Stacks, Hit Coverage, Damage Coverage).
   */
  buildCoverageReport(totalCombatSec: number): readonly BuffCoverageEntry[] {
    if (!this.collectCoverage) return [];
    const obsSec = Math.max(1e-6, totalCombatSec);
    const out: BuffCoverageEntry[] = [];

    for (const acc of this.coverage.values()) {
      // Compute interval union & stack-weighted area
      let activeSec = 0;
      let weightedStackSec = 0;
      const closed = acc.segments
        .map((s) => ({
          start: Math.max(0, s.startSec),
          end: Math.min(obsSec, s.endSec ?? obsSec),
          stacks: s.stacks,
        }))
        .filter((s) => s.end > s.start)
        .sort((a, b) => a.start - b.start);

      let curStart = -1;
      let curEnd = -1;
      for (const seg of closed) {
        weightedStackSec += (seg.end - seg.start) * seg.stacks;
        if (curStart < 0) {
          curStart = seg.start;
          curEnd = seg.end;
        } else if (seg.start <= curEnd) {
          curEnd = Math.max(curEnd, seg.end);
        } else {
          activeSec += curEnd - curStart;
          curStart = seg.start;
          curEnd = seg.end;
        }
      }
      if (curStart >= 0) {
        activeSec += curEnd - curStart;
      }

      out.push({
        targetId: acc.targetId,
        buffId: acc.buffId,
        activeMs: Math.round(activeSec * 1000 * 1000) / 1000,
        timeCoverageRatio: Math.min(1, activeSec / obsSec),
        avgStacksWhileActive: activeSec > 1e-9 ? weightedStackSec / activeSec : 0,
        weightedAvgStacks: weightedStackSec / obsSec,
        qualifiedHits: this.totalQualifiedHits,
        coveredHits: acc.coveredHits,
        hitCoverageRatio:
          this.totalQualifiedHits > 0 ? acc.coveredHits / this.totalQualifiedHits : 0,
        qualifiedDamage: this.totalQualifiedDamage,
        coveredDamage: acc.coveredDamage,
        damageCoverageRatio:
          this.totalQualifiedDamage > 1e-9 ? acc.coveredDamage / this.totalQualifiedDamage : 0,
        totalDotTicks: acc.totalDotTicks,
      });
    }

    out.sort((a, b) =>
      a.targetId !== b.targetId ? a.targetId.localeCompare(b.targetId) : a.buffId - b.buffId,
    );
    return out;
  }
}
