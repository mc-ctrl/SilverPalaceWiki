/**
 * Silver Palace Combat Simulator — Production Automatic Rotation Optimizer (M5c)
 *
 * Graduated from P7.3 research prototype (`p7-optimizer.ts` re-exports this module).
 * Pure ESNext TypeScript (`erasableSyntaxOnly: true`, zero DOM, zero Node builtins).
 *
 * Capabilities:
 * 1. Phase 1 (`compactRotationTimings`):
 *    - Legal cancel-frame compaction for 1–4 character rotations (`world` & `relative` anchors).
 *    - Strict switch causality lock (commands never cross preceding `switchCommands`).
 *    - Optional idle switch pull-forward (`compactIdleSwitches`).
 *    - Default no-damage-regression guard (`mode: 'preserve_damage'`) annotating steps
 *      preserved to stay inside buff windows (`preserved_for_buff_window`), plus
 *      `'shortest_time'` opt-in mode.
 * 2. Phase 2 (`extractOptimizerSkillPalette` + `optimizeRotationBeamSearch`):
 *    - Continuation search from blank rotation or after `afterCommandId` (`depth` 3–8).
 *    - Single-carry or optional legal team switching (`allowSwitching`, auto-inserting
 *      `switchCommands` respecting coaxial/unSwitchable windows & switch cooldowns).
 *    - Three objectives: `totalPopupDamage`, effective `dps`, `poiseEfficiency`
 *      (plus `totalDamageRaw` for P7 compatibility).
 *    - Deterministic `CRIT_POLICY.ExpectedValue` scoring with 4-level tie-breaking
 *      `(score, totalPopupDamage, fingerprint, canonicalSig)`.
 *    - Hard evaluation/time budgets, cooperative `< 50 ms` `AbortSignal` cancellation,
 *      streaming progress callbacks, and 100% single-vs-parallel worker pool parity.
 * 3. Post-Search Top-K Monte Carlo Verification (`verifyCandidatesWithMonteCarlo`).
 */

import {
  CONTACT_POLICY,
  RNG_MODE,
  type CharacterActionDef,
  type CharacterActionState,
  type CombatScenario,
  type LoadedCombatPack,
  type ScenarioCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import {
  evaluateKillMode,
  evaluateRepeatableMode,
} from './rotation-modes.ts';
import {
  buildPrecomputedSimOptions,
  runSimulation,
  type MonteCarloSummary,
  type SimRunResult,
} from './runtime.ts';

// ── 0. Cooperative Event-Loop Slice Yielding (Zero-Clamp Macrotask) ──────────

type YieldMessagePortLike = {
  postMessage(value: unknown): void;
  onmessage: (() => void) | null;
  unref?: () => void;
};

let sharedYieldPort1: YieldMessagePortLike | null = null;
let sharedYieldPort2: YieldMessagePortLike | null = null;
const pendingYieldWaiters: (() => void)[] = [];
let yieldFlushScheduled = false;

function ensureYieldChannel(): boolean {
  if (sharedYieldPort1 && sharedYieldPort2) return true;
  const g = globalThis as {
    readonly MessageChannel?: new () => {
      readonly port1: YieldMessagePortLike;
      readonly port2: YieldMessagePortLike;
    };
  };
  if (typeof g.MessageChannel !== 'function') return false;
  try {
    const ch = new g.MessageChannel();
    ch.port1.unref?.();
    ch.port2.unref?.();
    ch.port1.onmessage = () => {
      yieldFlushScheduled = false;
      const batch = pendingYieldWaiters.splice(0, pendingYieldWaiters.length);
      for (let i = 0; i < batch.length; i++) {
        batch[i]!();
      }
    };
    sharedYieldPort1 = ch.port1;
    sharedYieldPort2 = ch.port2;
    return true;
  } catch {
    return false;
  }
}

/**
 * Yields a single macrotask turn without hitting the 4 ms nested `setTimeout(..., 0)`
 * browser timer clamp, allowing incoming `CANCEL_JOB` worker messages to interleave
 * within `< 1 ms` while keeping Node.js process exit unblocked.
 */
export function yieldEventLoopSlice(): Promise<void> {
  const g = globalThis as { readonly setImmediate?: (cb: () => void) => unknown };
  if (typeof g.setImmediate === 'function') {
    return new Promise<void>((resolve) => {
      g.setImmediate!(resolve);
    });
  }
  if (ensureYieldChannel() && sharedYieldPort2) {
    return new Promise<void>((resolve) => {
      pendingYieldWaiters.push(resolve);
      if (!yieldFlushScheduled) {
        yieldFlushScheduled = true;
        sharedYieldPort2!.postMessage(0);
      }
    });
  }
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

// ── 1. Shared Candidate Evaluation Metrics ───────────────────────────────────

export interface CandidateCommandFailure {
  readonly commandId: string;
  readonly status: 'rejected' | 'skipped_parent_failed' | 'unreached';
  readonly reasonCode: string | null;
}

export interface CandidateEvalMetric {
  readonly hasCritTriggers?: boolean;
  readonly totalPopupDamage: number;
  readonly totalDamageRaw: number;
  readonly dps: number;
  readonly acceptedCommands: number;
  readonly rejectedCommands: number;
  readonly skippedCommands?: number;
  readonly unreachedCommands?: number;
  readonly expectedCommands?: number;
  readonly acceptedSwitches?: number;
  readonly coaxialSwitchCount?: number;
  readonly rejectedSwitches?: number;
  readonly expectedSwitches?: number;
  readonly isLegal?: boolean;
  readonly failedCommands?: readonly CandidateCommandFailure[];
  readonly fingerprint: string;
  readonly lastActivityWorldMs?: number;
  readonly effectiveFinishMs?: number;
  readonly effectiveDps?: number;
  readonly totalStunAdded?: number;
  readonly maxStun?: number;
  readonly weakEnterCount?: number;
  readonly firstWeakWorldMs?: number | null;
  readonly poiseEfficiency?: number;
  readonly damageByActor?: Readonly<Record<string, number>>;
  readonly killed?: boolean;
  readonly killWorldMs?: number | null;
  readonly killCombatMs?: number | null;
  readonly effectiveKillDamage?: number;
  readonly cycleSustainable?: boolean;
  readonly cycleFirstWarningCode?: string | null;
  readonly repeatableDps?: number;
}

function getLastAcceptedCommandWorldMs(res: SimRunResult): number {
  let maxMs = 0;
  for (const oc of Object.values(res.commandOutcomes)) {
    if (oc.status === 'accepted' && oc.worldMs !== null && oc.worldMs > maxMs) {
      maxMs = oc.worldMs;
    }
  }
  return maxMs;
}

/**
 * Extracts deterministic candidate evaluation metrics (damage, effective DPS,
 * poise efficiency, switch acceptance, command failure diagnostics, and legality)
 * shared across single-thread and multi-worker pool.
 */
export function extractCandidateEvalMetric(
  scenario: CombatScenario,
  r: SimRunResult,
  pack?: LoadedCombatPack,
): CandidateEvalMetric {
  const lastCmdMs = getLastAcceptedCommandWorldMs(r);
  const lastActivityWorldMs = r.metrics.lastActivityWorldMs ?? 0;
  const rawFinishMs =
    lastActivityWorldMs > 0
      ? Math.max(lastActivityWorldMs, lastCmdMs)
      : lastCmdMs > 0
        ? lastCmdMs
        : scenario.durationMs;
  const effectiveFinishMs = Math.min(scenario.durationMs, Math.max(0, Math.round(rawFinishMs)));
  const effSec = Math.max(0.25, Math.min(scenario.durationMs, Math.max(250, effectiveFinishMs)) / 1000);

  let skippedCommands = 0;
  let unreachedCommands = 0;
  const failedCommands: CandidateCommandFailure[] = [];
  for (let i = 0; i < scenario.commands.length; i++) {
    const cmd = scenario.commands[i]!;
    const oc = r.commandOutcomes[cmd.id];
    if (!oc) {
      unreachedCommands += 1;
      failedCommands.push({
        commandId: cmd.id,
        status: 'unreached',
        reasonCode: 'UNREACHED_WITHIN_DURATION',
      });
    } else if (oc.status !== 'accepted') {
      if (oc.status === 'skipped_parent_failed') skippedCommands += 1;
      else if (oc.status === 'unreached') unreachedCommands += 1;
      failedCommands.push({
        commandId: cmd.id,
        status: oc.status,
        reasonCode: oc.reasonCode,
      });
    }
  }
  const expectedCommands = scenario.commands.length;
  const expectedSwitches = scenario.switchCommands?.length ?? 0;
  const acceptedSwitches = r.metrics.acceptedSwitches ?? 0;
  const coaxialSwitchCount = r.metrics.coaxialSwitchCount ?? 0;
  const rejectedSwitches = r.metrics.rejectedSwitches ?? 0;
  const isLegal =
    r.status === 'ok' &&
    r.metrics.acceptedCommands === expectedCommands &&
    r.metrics.rejectedCommands === 0 &&
    skippedCommands === 0 &&
    unreachedCommands === 0 &&
    failedCommands.length === 0 &&
    rejectedSwitches === 0 &&
    acceptedSwitches === expectedSwitches;

  const hasAccepted = r.metrics.acceptedCommands > 0;
  const effectiveDps = hasAccepted ? r.metrics.totalPopupDamage / effSec : 0;

  const poise = r.enemyState.poise;
  const totalStunAdded = poise.totalStunAdded ?? poise.currentStun;
  const maxStun = poise.maxStun;
  const weakEnterCount = poise.weakEnterCount;
  const firstWeakWorldMs = poise.firstWeakWorldMs ?? null;
  const stunPerSec = hasAccepted ? totalStunAdded / effSec : 0;
  const weakLeadBonus =
    weakEnterCount > 0 && firstWeakWorldMs !== null
      ? Math.max(0, (scenario.durationMs - firstWeakWorldMs) / Math.max(1, scenario.durationMs)) * 500
      : 0;
  const poiseEfficiency = hasAccepted
    ? Math.round((stunPerSec + weakEnterCount * 1000 + weakLeadBonus) * 100) / 100
    : 0;

  let killed: boolean | undefined;
  let killWorldMs: number | null | undefined;
  let killCombatMs: number | null | undefined;
  let effectiveKillDamage: number | undefined;
  if (scenario.rotationMode === 'kill' || r.targetSummaries.some((t) => t.isDead)) {
    const km = evaluateKillMode(scenario, r);
    killed = km.killed;
    killWorldMs = km.killWorldMs;
    killCombatMs = km.killCombatMs;
    effectiveKillDamage = km.effectiveDamage;
  }

  let cycleSustainable: boolean | undefined;
  let cycleFirstWarningCode: string | null | undefined;
  let repeatableDps: number | undefined;
  if (scenario.rotationMode === 'repeatable' && pack && r.status === 'ok') {
    const cyc = evaluateRepeatableMode(scenario, pack, r, 6);
    cycleSustainable = cyc.sustainable;
    cycleFirstWarningCode = cyc.firstWarning?.reasonCode ?? null;
    repeatableDps = cyc.repeatableDps;
  }

  return {
    totalPopupDamage: r.metrics.totalPopupDamage,
    totalDamageRaw: r.metrics.totalDamageRaw,
    dps: r.metrics.dps,
    acceptedCommands: r.metrics.acceptedCommands,
    rejectedCommands: r.metrics.rejectedCommands,
    skippedCommands,
    unreachedCommands,
    expectedCommands,
    acceptedSwitches,
    coaxialSwitchCount,
    rejectedSwitches,
    expectedSwitches,
    isLegal,
    failedCommands,
    hasCritTriggers: r.hasCritTriggers,
    fingerprint: r.fingerprint,
    lastActivityWorldMs,
    effectiveFinishMs,
    effectiveDps,
    totalStunAdded,
    maxStun,
    weakEnterCount,
    firstWeakWorldMs,
    poiseEfficiency,
    ...(r.damageByActor ? { damageByActor: r.damageByActor } : {}),
    ...(killed !== undefined ? { killed, killWorldMs, killCombatMs, effectiveKillDamage } : {}),
    ...(cycleSustainable !== undefined
      ? { cycleSustainable, cycleFirstWarningCode, repeatableDps }
      : {}),
  };
}

// ── 2. Phase 1 Auto-Optimizer: Safe Legal Cancel-Frame Compaction ────────────

export type CompactionMode = 'preserve_damage' | 'shortest_time';

export type CompactionStepReason =
  | 'compacted'
  | 'already_optimal'
  | 'preserved_for_buff_window'
  | 'locked_by_switch';

export interface CompactionOptions {
  readonly minRelativeFrame?: number;
  readonly minWorldGapMs?: number;
  /** Default `'preserve_damage'` (M5c Decision #5). Set `'shortest_time'` to allow damage drops for shorter duration. */
  readonly mode?: CompactionMode;
  /** Convenience boolean alias (`false` -> `'shortest_time'`). Defaults to `true`. */
  readonly preserveDamage?: boolean;
  /** Pull idle preceding `switchCommands` earlier while respecting `unSwitchable`, order & damage guard (default `false`). */
  readonly compactIdleSwitches?: boolean;
  /** Optional cooperative cancellation probe. */
  readonly isCancelled?: () => boolean;
}

export interface CompactionStepResult {
  readonly commandId: string;
  readonly originalAnchor: ScenarioCommand['anchor'];
  readonly optimizedAnchor: ScenarioCommand['anchor'];
  readonly framesSaved: number;
  readonly reason: CompactionStepReason;
  readonly damageGuardTriggered: boolean;
  readonly switchLocked: boolean;
}

export interface RotationCompactionResult {
  readonly scenario: CombatScenario;
  readonly mode: CompactionMode;
  readonly baselineDamage: number;
  readonly optimizedDamage: number;
  readonly baselineDps: number;
  readonly optimizedDps: number;
  readonly baselineFinishMs: number;
  readonly optimizedFinishMs: number;
  readonly totalFramesSaved: number;
  readonly switchesCompacted: number;
  readonly preservedByDamageGuardCount: number;
  readonly evaluationsRun: number;
  readonly elapsedMs: number;
  readonly cancelled: boolean;
  readonly steps: readonly CompactionStepResult[];
}

function resolveCompactionEvalCritPolicy(scenario: CombatScenario): CritPolicy {
  if (
    scenario.rngMode === RNG_MODE.Deterministic &&
    scenario.critPolicy &&
    scenario.critPolicy !== CRIT_POLICY.Roll
  ) {
    return scenario.critPolicy;
  }
  if (scenario.rngMode === RNG_MODE.Deterministic && !scenario.critPolicy) {
    return CRIT_POLICY.ForcedNonCrit;
  }
  return CRIT_POLICY.ExpectedValue;
}

/**
 * Safely compacts command timings in an existing 1–4 character rotation:
 * - Strictly respects `switchCommands` causal ordering (no command moves earlier than
 *   its preceding switch timestamp).
 * - Optionally pulls idle preceding switches earlier (`compactIdleSwitches: true`).
 * - By default (`mode: 'preserve_damage'`), guards total popup damage against dropping
 *   below baseline (e.g. moving a burst cast earlier before a teammate buff lands),
 *   annotating preserved steps with `reason: 'preserved_for_buff_window'`.
 */
export function compactRotationTimings(...args: Parameters<typeof compactSteps>): RotationCompactionResult {
  const steps = compactSteps(...args);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}

// Drive the same binary searches cooperatively in Worker jobs so CANCEL can be delivered.
export async function compactInSlices(
  ...args: Parameters<typeof compactSteps>
): Promise<RotationCompactionResult> {
  const steps = compactSteps(...args);
  let slice = performance.now();
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
    if (performance.now() - slice >= 2) {
      await yieldEventLoopSlice();
      slice = performance.now();
    }
  }
}

function* compactSteps(
  baseScenario: CombatScenario,
  pack: LoadedCombatPack,
  options?: CompactionOptions,
): Generator<void, RotationCompactionResult> {
  const t0 = performance.now();
  const minRelFrame = Math.max(0, options?.minRelativeFrame ?? 1);
  const minWorldGapMs = Math.max(0, options?.minWorldGapMs ?? 50);
  const mode: CompactionMode =
    options?.mode ?? (options?.preserveDamage === false ? 'shortest_time' : 'preserve_damage');
  const preserveDamage = mode === 'preserve_damage';
  const compactIdleSwitches = Boolean(options?.compactIdleSwitches);
  const frameMs = 1000 / Math.max(1, baseScenario.fps || 60);

  if (options?.isCancelled?.()) {
    return {
      scenario: baseScenario,
      mode,
      baselineDamage: 0,
      optimizedDamage: 0,
      baselineDps: 0,
      optimizedDps: 0,
      baselineFinishMs: 0,
      optimizedFinishMs: 0,
      totalFramesSaved: 0,
      switchesCompacted: 0,
      preservedByDamageGuardCount: 0,
      evaluationsRun: 0,
      elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
      cancelled: true,
      steps: [],
    };
  }

  const evalCritPolicy = resolveCompactionEvalCritPolicy(baseScenario);
  const evalTemplate: CombatScenario = {
    ...baseScenario,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
  };
  const simOpts = buildPrecomputedSimOptions(evalTemplate, pack, false);

  let evals = 0;
  const evalRun = (
    cmds: readonly ScenarioCommand[],
    sws: readonly ScenarioSwitchCommand[],
  ): SimRunResult => {
    evals += 1;
    return runSimulation(
      materializeCandidateScenario(
        baseScenario,
        { commands: cmds, switchCommands: sws },
        { rngMode: RNG_MODE.Deterministic, critPolicy: evalCritPolicy },
      ),
      pack,
      simOpts,
    );
  };

  const origSwitches: ScenarioSwitchCommand[] = (baseScenario.switchCommands ?? [])
    .map((sw) => ({ ...sw }))
    .sort((a, b) => a.timeMs - b.timeMs);
  const switches: ScenarioSwitchCommand[] = origSwitches.map((sw) => ({ ...sw }));
  const commands: ScenarioCommand[] = baseScenario.commands.map((c) => ({ ...c }));

  const baseRes = evalRun(commands, switches);
  const baselineDamage = baseRes.metrics.totalPopupDamage;
  const baselineDps = baseRes.metrics.dps;
  const baselineFinishMs = getLastAcceptedCommandWorldMs(baseRes);
  const baseRejectedSwitches = baseRes.metrics.rejectedSwitches ?? 0;

  yield;
  if (options?.isCancelled?.()) {
    return {
      scenario: baseScenario,
      mode,
      baselineDamage,
      optimizedDamage: baselineDamage,
      baselineDps,
      optimizedDps: baselineDps,
      baselineFinishMs,
      optimizedFinishMs: baselineFinishMs,
      totalFramesSaved: 0,
      switchesCompacted: 0,
      preservedByDamageGuardCount: 0,
      evaluationsRun: evals,
      elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
      cancelled: true,
      steps: [],
    };
  }

  const baselineAcceptedIds = new Set<string>();
  const baseCmdWorldMs = new Map<string, number>();
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i]!;
    const oc = baseRes.commandOutcomes[cmd.id];
    if (oc?.status === 'accepted') {
      baselineAcceptedIds.add(cmd.id);
      if (oc.worldMs !== null) baseCmdWorldMs.set(cmd.id, oc.worldMs);
    }
  }

  // Record causal switch dependency for each command based on original chronological order:
  // `precedingSwitchIdx[i]` = index in `switches` of the latest switch that fired at or before cmd[i].
  const precedingSwitchIdx: number[] = new Array<number>(commands.length).fill(-1);
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i]!;
    const cmdStart =
      baseCmdWorldMs.get(cmd.id) ?? (cmd.anchor.type === 'world' ? cmd.anchor.timeMs : -1);
    if (cmdStart < 0) continue;
    let latestSw = -1;
    for (let s = 0; s < origSwitches.length; s++) {
      if (origSwitches[s]!.timeMs <= cmdStart + 1e-3) {
        latestSw = s;
      } else {
        break;
      }
    }
    precedingSwitchIdx[i] = latestSw;
  }

  const allAcceptedUpTo = (res: SimRunResult, maxIdx: number): boolean => {
    for (let k = 0; k <= maxIdx; k++) {
      const id = commands[k]!.id;
      if (baselineAcceptedIds.has(id) && res.commandOutcomes[id]?.status !== 'accepted') {
        return false;
      }
    }
    return true;
  };

  const allBaselineAccepted = (res: SimRunResult): boolean => {
    for (const id of baselineAcceptedIds) {
      if (res.commandOutcomes[id]?.status !== 'accepted') return false;
    }
    return true;
  };

  let currentBestDamage = baselineDamage;
  let switchesCompacted = 0;
  let cancelled = false;
  const steps: CompactionStepResult[] = [];

  // Helper to optionally compact an idle switch `swIdx` immediately before command `cmdIdx`
  const compactedSwitchSet = new Set<number>();
  function* tryCompactSwitch(swIdx: number, prevCmdIdx: number): Generator<void> {
    if (!compactIdleSwitches || swIdx < 0 || compactedSwitchSet.has(swIdx)) return;
    compactedSwitchSet.add(swIdx);
    const sw = switches[swIdx]!;
    const prevSwMs = swIdx > 0 ? switches[swIdx - 1]!.timeMs + frameMs : 0;
    let minSwMs = prevSwMs;
    if (prevCmdIdx >= 0) {
      yield;
      if (options?.isCancelled?.()) {
        cancelled = true;
        return;
      }
      const prevCmd = commands[prevCmdIdx]!;
      const prevRes = evalRun(commands, switches);
      const prevActualMs = prevRes.commandOutcomes[prevCmd.id]?.worldMs;
      if (prevActualMs !== null && prevActualMs !== undefined) {
        minSwMs = Math.max(minSwMs, prevActualMs + frameMs);
      }
    }

    const hiFrame = Math.round(sw.timeMs / frameMs);
    const loFrame = Math.max(0, Math.ceil(minSwMs / frameMs));
    if (hiFrame <= loFrame) return;

    let lo = loFrame;
    let hi = hiFrame;
    let bestFrame = hiFrame;
    let bestDmg = currentBestDamage;

    while (lo <= hi) {
      yield;
      if (options?.isCancelled?.()) {
        cancelled = true;
        break;
      }
      const mid = (lo + hi) >> 1;
      const candMs = Math.round(mid * frameMs);
      switches[swIdx] = { ...sw, timeMs: candMs };
      const trial = evalRun(commands, switches);
      const swOk = (trial.metrics.rejectedSwitches ?? 0) <= baseRejectedSwitches;
      const cmdsOk = allBaselineAccepted(trial);
      const dmgOk = !preserveDamage || trial.metrics.totalPopupDamage + 1e-6 >= currentBestDamage;
      if (swOk && cmdsOk && dmgOk) {
        bestFrame = mid;
        bestDmg = trial.metrics.totalPopupDamage;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    const bestMs = Math.round(bestFrame * frameMs);
    switches[swIdx] = { ...sw, timeMs: bestMs };
    if (bestFrame < hiFrame) {
      switchesCompacted += 1;
      if (preserveDamage && bestDmg > currentBestDamage) {
        currentBestDamage = bestDmg;
      }
    }
  };

  for (let i = 1; i < commands.length; i++) {
    yield;
      if (options?.isCancelled?.()) {
      cancelled = true;
      break;
    }

    const cmd = commands[i]!;
    if (!baselineAcceptedIds.has(cmd.id)) continue;

    const prev = commands[i - 1]!;
    const origAnchor = cmd.anchor;
    const precSwIdx = precedingSwitchIdx[i]!;
    if (precSwIdx >= 0) {
      yield* tryCompactSwitch(precSwIdx, i - 1);
      if (cancelled) break;
    }

    const switchMinMs = precSwIdx >= 0 ? switches[precSwIdx]!.timeMs : -1;

    if (origAnchor.type === 'relative') {
      const hiInit = origAnchor.localFrame;
      if (hiInit <= minRelFrame) {
        steps.push({
          commandId: cmd.id,
          originalAnchor: origAnchor,
          optimizedAnchor: origAnchor,
          framesSaved: 0,
          reason: 'already_optimal',
          damageGuardTriggered: false,
          switchLocked: false,
        });
        continue;
      }

      let lo = minRelFrame;
      let hi = hiInit;
      let best = hiInit;
      let bestDmg = currentBestDamage;
      let sawAcceptedLowerDamage = false;
      let sawBlockedBySwitchLock = false;

      while (lo <= hi) {
        yield;
      if (options?.isCancelled?.()) {
          cancelled = true;
          break;
        }
        const mid = (lo + hi) >> 1;
        commands[i] = {
          ...cmd,
          anchor: { type: 'relative', afterCmdId: origAnchor.afterCmdId, localFrame: mid },
        };
        const trial = evalRun(commands, switches);
        const okUpToI = allAcceptedUpTo(trial, i);
        const swOk = (trial.metrics.rejectedSwitches ?? 0) <= baseRejectedSwitches;
        const trialWorldMs = trial.commandOutcomes[cmd.id]?.worldMs ?? null;
        const respectsSwitchLock =
          switchMinMs < 0 || (trialWorldMs !== null && trialWorldMs + 1e-3 >= switchMinMs);

        if (okUpToI && swOk && !respectsSwitchLock) {
          sawBlockedBySwitchLock = true;
          lo = mid + 1;
          continue;
        }

        if (okUpToI && swOk && respectsSwitchLock) {
          const allOk = !preserveDamage || allBaselineAccepted(trial);
          const dmgOk =
            !preserveDamage ||
            (allOk && trial.metrics.totalPopupDamage + 1e-6 >= currentBestDamage);
          if (dmgOk) {
            best = mid;
            bestDmg = trial.metrics.totalPopupDamage;
            hi = mid - 1;
          } else {
            sawAcceptedLowerDamage = true;
            lo = mid + 1;
          }
        } else {
          lo = mid + 1;
        }
      }

      const finalAnchor: ScenarioCommand['anchor'] = {
        type: 'relative',
        afterCmdId: origAnchor.afterCmdId,
        localFrame: best,
      };
      commands[i] = { ...cmd, anchor: finalAnchor };
      const saved = hiInit - best;
      if (preserveDamage && saved > 0 && bestDmg > currentBestDamage) {
        currentBestDamage = bestDmg;
      }

      let reason: CompactionStepReason = 'already_optimal';
      if (saved > 0) reason = 'compacted';
      else if (sawAcceptedLowerDamage) reason = 'preserved_for_buff_window';
      else if (sawBlockedBySwitchLock) reason = 'locked_by_switch';

      steps.push({
        commandId: cmd.id,
        originalAnchor: origAnchor,
        optimizedAnchor: finalAnchor,
        framesSaved: saved,
        reason,
        damageGuardTriggered: sawAcceptedLowerDamage,
        switchLocked: sawBlockedBySwitchLock,
      });
      if (cancelled) break;
    } else {
      const sameCharAsPrev = prev.characterId === cmd.characterId;
      const prevTimeMs =
        prev.anchor.type === 'world'
          ? prev.anchor.timeMs
          : (baseCmdWorldMs.get(prev.id) ?? 0);
      const baseLoMs = sameCharAsPrev ? prevTimeMs + minWorldGapMs : prevTimeMs;
      const constrainedBySwitch = switchMinMs >= 0 && switchMinMs > baseLoMs;
      const effectiveLoMs = Math.max(0, baseLoMs, switchMinMs);

      const hiFrame = Math.round(origAnchor.timeMs / frameMs);
      const loFrame = Math.max(0, Math.ceil(effectiveLoMs / frameMs));
      if (hiFrame <= loFrame) {
        steps.push({
          commandId: cmd.id,
          originalAnchor: origAnchor,
          optimizedAnchor: origAnchor,
          framesSaved: 0,
          reason: constrainedBySwitch ? 'locked_by_switch' : 'already_optimal',
          damageGuardTriggered: false,
          switchLocked: constrainedBySwitch,
        });
        continue;
      }

      let lo = loFrame;
      let hi = hiFrame;
      let bestFrame = hiFrame;
      let bestDmg = currentBestDamage;
      let sawAcceptedLowerDamage = false;

      while (lo <= hi) {
        yield;
      if (options?.isCancelled?.()) {
          cancelled = true;
          break;
        }
        const mid = (lo + hi) >> 1;
        const candidateMs = Math.round(mid * frameMs);
        commands[i] = { ...cmd, anchor: { type: 'world', timeMs: candidateMs } };
        const trial = evalRun(commands, switches);
        const okUpToI = allAcceptedUpTo(trial, i);
        const swOk = (trial.metrics.rejectedSwitches ?? 0) <= baseRejectedSwitches;
        const trialWorldMs = trial.commandOutcomes[cmd.id]?.worldMs ?? null;
        const respectsSwitchLock =
          switchMinMs < 0 || (trialWorldMs !== null && trialWorldMs + 1e-3 >= switchMinMs);

        if (okUpToI && swOk && respectsSwitchLock) {
          const allOk = !preserveDamage || allBaselineAccepted(trial);
          const dmgOk =
            !preserveDamage ||
            (allOk && trial.metrics.totalPopupDamage + 1e-6 >= currentBestDamage);
          if (dmgOk) {
            bestFrame = mid;
            bestDmg = trial.metrics.totalPopupDamage;
            hi = mid - 1;
          } else {
            sawAcceptedLowerDamage = true;
            lo = mid + 1;
          }
        } else {
          lo = mid + 1;
        }
      }

      const bestMs = Math.round(bestFrame * frameMs);
      const finalAnchor: ScenarioCommand['anchor'] = { type: 'world', timeMs: bestMs };
      commands[i] = { ...cmd, anchor: finalAnchor };
      const saved = hiFrame - bestFrame;
      if (preserveDamage && saved > 0 && bestDmg > currentBestDamage) {
        currentBestDamage = bestDmg;
      }

      let reason: CompactionStepReason = 'already_optimal';
      if (saved > 0) reason = 'compacted';
      else if (sawAcceptedLowerDamage) reason = 'preserved_for_buff_window';
      else if (constrainedBySwitch) reason = 'locked_by_switch';

      steps.push({
        commandId: cmd.id,
        originalAnchor: origAnchor,
        optimizedAnchor: finalAnchor,
        framesSaved: saved,
        reason,
        damageGuardTriggered: sawAcceptedLowerDamage,
        switchLocked: constrainedBySwitch,
      });
      if (cancelled) break;
    }
  }

  let totalFramesSaved = 0;
  let preservedByDamageGuardCount = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]!;
    totalFramesSaved += st.framesSaved;
    if (st.damageGuardTriggered) preservedByDamageGuardCount += 1;
  }

  const optimizedScenario: CombatScenario = materializeCandidateScenario(baseScenario, {
    commands,
    switchCommands: switches,
  });

  if (cancelled) {
    return {
      scenario: optimizedScenario,
      mode,
      baselineDamage,
      optimizedDamage: currentBestDamage,
      baselineDps,
      optimizedDps: baselineDps,
      baselineFinishMs,
      optimizedFinishMs: baselineFinishMs,
      totalFramesSaved,
      switchesCompacted,
      preservedByDamageGuardCount,
      evaluationsRun: evals,
      elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
      cancelled: true,
      steps,
    };
  }

  const optRes = evalRun(commands, switches);

  return {
    scenario: optimizedScenario,
    mode,
    baselineDamage,
    optimizedDamage: optRes.metrics.totalPopupDamage,
    baselineDps,
    optimizedDps: optRes.metrics.dps,
    baselineFinishMs,
    optimizedFinishMs: getLastAcceptedCommandWorldMs(optRes),
    totalFramesSaved,
    switchesCompacted,
    preservedByDamageGuardCount,
    evaluationsRun: evals,
    elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
    cancelled,
    steps,
  };
}

// ── 3. Phase 2 Auto-Optimizer: Skill Palette Extraction & Beam Search ────────

export interface CandidateSkillOption {
  readonly characterId: string;
  readonly skillId: string;
  readonly label?: string;
  readonly trigger?: 'Pressed' | 'Released' | 'Hold';
  /** Earliest local frames to try relative to previous command. */
  readonly candidateRelativeFrames?: readonly number[];
  /** Or explicit world step offsets in ms if not relative. */
  readonly candidateWorldGapMs?: readonly number[];
  /** Optional metadata extracted from shards for smart cancel/switch placement. */
  readonly cmdIndex?: number;
  readonly cmdIndices?: readonly number[];
  readonly cancelPairStartByCmdIndex?: Readonly<Record<number, number>>;
  readonly earliestCancelFrame?: number;
  readonly horizonFrames?: number;
  readonly coaxialFrame?: number | null;
  readonly unSwitchableEndFrame?: number | null;
  readonly preSkills?: readonly string[];
}

export interface OptimizerSkillMetadata extends CandidateSkillOption {
  readonly key: string;
  readonly actionSlug: string;
  readonly primarySkillType: string;
  readonly hasDamage: boolean;
  readonly hasPoise: boolean;
  readonly isUtility: boolean;
  readonly defaultSelected: boolean;
  readonly cooldownSec: number;
  readonly resCount: number;
}

export interface ExtractPaletteOptions {
  /** Restrict extraction to specific roster character IDs (defaults to entire roster). */
  readonly characterIds?: readonly string[];
  /** When true, return only `defaultSelected` core skills (default false -> return all with flags). */
  readonly onlyDefaultSelected?: boolean;
}

function getEntryState(action: CharacterActionDef | undefined): CharacterActionState | undefined {
  if (!action || action.states.length === 0) return undefined;
  return action.states.find((s) => s.isEntry) ?? action.states[0];
}

function extractStateTimingHints(state: CharacterActionState | undefined): {
  readonly earliestCancelFrame: number;
  readonly horizonFrames: number;
  readonly coaxialFrame: number | null;
  readonly unSwitchableEndFrame: number | null;
  readonly cancelPairStartByCmdIndex: Readonly<Record<number, number>>;
} {
  if (!state) {
    return {
      earliestCancelFrame: 22,
      horizonFrames: 40,
      coaxialFrame: null,
      unSwitchableEndFrame: null,
      cancelPairStartByCmdIndex: {},
    };
  }
  const horizon = Math.max(8, Math.round(state.horizon || 40));
  let earliest = Number.POSITIVE_INFINITY;
  const pairs = state.cancelPairs ?? [];
  const cancelPairStartByCmdIndex: Record<number, number> = {};
  for (let i = 0; i < pairs.length; i++) {
    const [targetCmdIdx, preFlag, ranges] = pairs[i]!;
    if (ranges.length > 0) {
      let minStart = Number.POSITIVE_INFINITY;
      for (let r = 0; r < ranges.length; r++) {
        const sf = ranges[r]![0];
        if (sf < minStart) minStart = sf;
      }
      if (Number.isFinite(minStart)) {
        const rounded = Math.round(minStart);
        const existing = cancelPairStartByCmdIndex[targetCmdIdx];
        if (existing === undefined || rounded < existing) {
          cancelPairStartByCmdIndex[targetCmdIdx] = rounded;
        }
      }
    }
    if (preFlag === 1 && ranges.length > 0) {
      const sf = ranges[0]![0];
      if (sf >= 4 && sf < earliest) earliest = sf;
    }
  }
  if (!Number.isFinite(earliest)) {
    for (let i = 0; i < pairs.length; i++) {
      const ranges = pairs[i]![2];
      if (ranges.length > 0) {
        const sf = ranges[0]![0];
        if (sf >= 4 && sf < earliest) earliest = sf;
      }
    }
  }
  const earliestCancelFrame = Number.isFinite(earliest)
    ? Math.max(6, Math.min(horizon, Math.round(earliest)))
    : Math.max(10, Math.min(horizon, Math.round(horizon * 0.55)));

  let coaxialFrame: number | null = null;
  const cws = state.cancelGates?.coaxialWindows;
  if (cws && cws.length > 0) {
    let explicitStart = Number.POSITIVE_INFINITY;
    let fallbackCoax: number | null = null;
    for (let i = 0; i < cws.length; i++) {
      const cw = cws[i]!;
      if (cw.startFrame !== null && cw.startFrame !== undefined && cw.startFrame > 0) {
        if (cw.startFrame < explicitStart) explicitStart = cw.startFrame;
      } else if (cw.endFrame !== null && cw.endFrame !== undefined && cw.endFrame > 2) {
        const cand = Math.max(6, Math.min(cw.endFrame - 1, Math.round(cw.endFrame * 0.25)));
        if (fallbackCoax === null || cand < fallbackCoax) fallbackCoax = cand;
      }
    }
    coaxialFrame = Number.isFinite(explicitStart) ? Math.round(explicitStart) : fallbackCoax;
  }

  let unSwitchableEndFrame: number | null = null;
  const unSw = state.cancelGates?.unSwitchable;
  if (unSw && unSw.length > 0) {
    let maxEnd = 0;
    for (let i = 0; i < unSw.length; i++) {
      const e = unSw[i]![1];
      if (e > maxEnd) maxEnd = e;
    }
    unSwitchableEndFrame = maxEnd;
  }

  return {
    earliestCancelFrame,
    horizonFrames: horizon,
    coaxialFrame,
    unSwitchableEndFrame,
    cancelPairStartByCmdIndex,
  };
}

/**
 * Extracts castable combat skills and cancel/switch timing hints for roster characters
 * directly from `LoadedCombatPack` shards.
 */
export function extractOptimizerSkillPalette(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  options?: ExtractPaletteOptions,
): readonly OptimizerSkillMetadata[] {
  const filterCharSet = options?.characterIds ? new Set(options.characterIds) : null;
  const result: OptimizerSkillMetadata[] = [];

  for (let ri = 0; ri < scenario.roster.length; ri++) {
    const member = scenario.roster[ri]!;
    if (filterCharSet && !filterCharSet.has(member.characterId)) continue;
    const shard = pack.chars[member.characterId];
    if (!shard) continue;

    const actionBySlug = new Map<string, CharacterActionDef>();
    const actionBySkill = new Map<string, CharacterActionDef>();
    for (let ai = 0; ai < shard.actions.length; ai++) {
      const act = shard.actions[ai]!;
      actionBySlug.set(act.slug, act);
      for (let si = 0; si < act.skillIds.length; si++) {
        actionBySkill.set(act.skillIds[si]!, act);
      }
    }

    const memberTags = new Set<number>(member.initialTags ?? []);
    const cmdIndicesBySkill = new Map<string, number[]>();
    for (let ci = 0; ci < shard.commands.length; ci++) {
      const c = shard.commands[ci]!;
      let list = cmdIndicesBySkill.get(c.skillId);
      if (!list) {
        list = [];
        cmdIndicesBySkill.set(c.skillId, list);
      }
      if (!list.includes(c.cmdIndex)) list.push(c.cmdIndex);
    }
    const seen = new Set<string>();
    const charItems: OptimizerSkillMetadata[] = [];

    for (let ci = 0; ci < shard.commands.length; ci++) {
      const cmd = shard.commands[ci]!;
      if (seen.has(cmd.skillId)) continue;
      if (/forstory|rogue/i.test(cmd.actionSlug)) continue;
      const action = actionBySlug.get(cmd.actionSlug) ?? actionBySkill.get(cmd.skillId);
      const entry = getEntryState(action);
      if (!action || !entry) continue;
      seen.add(cmd.skillId);

      let hasDamage = action.linkedDamageIds.length > 0;
      let hasPoise = false;
      for (let di = 0; di < action.linkedDamageIds.length; di++) {
        const atk = pack.core.attacks[String(action.linkedDamageIds[di]!)];
        if (atk && ((atk.stunHit ?? 0) > 0 || (atk.stunAilments ?? 0) > 0)) {
          hasPoise = true;
          break;
        }
      }
      if (!hasDamage && entry.attacks) {
        for (let ti = 0; ti < entry.attacks.length; ti++) {
          const t = entry.attacks[ti]!;
          if ((t.damageId !== null && t.damageId !== undefined) || t.summonId) {
            hasDamage = true;
            break;
          }
        }
      }
      if (!hasDamage && /chargeshoot|strafe|selfskill|ultimate|chainskill/i.test(action.slug)) {
        hasDamage = true;
      }

      const pType = action.primarySkillType ?? 'BasicAttack';
      const isUtility =
        pType === 'SelfSkill' ||
        pType === 'Ultimate' ||
        pType === 'ChainSkill' ||
        Boolean(entry.tier2Tasks?.modifyBuffs?.length) ||
        Boolean(entry.tier2Tasks?.depotOps?.length) ||
        Boolean(entry.tier2Tasks?.triggerAffixes?.length);

      const isDodgeOrMove =
        cmd.group === 'Dodge' ||
        /(^|_)(step|dodge|block|walk|run|dash|perfectdodge|counter)(_|$)/i.test(action.slug);

      const needTagBlocked =
        cmd.needTag !== null &&
        cmd.needTag !== undefined &&
        cmd.needTag !== 0 &&
        !memberTags.has(cmd.needTag);

      const hints = extractStateTimingHints(entry);
      const defaultTrigger: 'Pressed' | 'Released' | 'Hold' | undefined =
        cmd.trigger === 'Hold' || cmd.trigger === 'Released' ? cmd.trigger : 'Pressed';

      const defaultSelected = (hasDamage || isUtility) && !isDodgeOrMove && !needTagBlocked;

      charItems.push({
        key: `${member.characterId}:${cmd.skillId}`,
        characterId: member.characterId,
        skillId: cmd.skillId,
        actionSlug: cmd.actionSlug,
        primarySkillType: pType,
        trigger: defaultTrigger,
        hasDamage,
        hasPoise,
        isUtility,
        defaultSelected,
        cooldownSec: cmd.cooldownSec ?? 0,
        resCount: cmd.resCount ?? 0,
        cmdIndex: cmd.cmdIndex,
        cmdIndices: cmdIndicesBySkill.get(cmd.skillId) ?? [cmd.cmdIndex],
        cancelPairStartByCmdIndex: hints.cancelPairStartByCmdIndex,
        earliestCancelFrame: hints.earliestCancelFrame,
        horizonFrames: hints.horizonFrames,
        coaxialFrame: hints.coaxialFrame,
        unSwitchableEndFrame: hints.unSwitchableEndFrame,
        preSkills: cmd.preSkills && cmd.preSkills.length > 0 ? cmd.preSkills : undefined,
      });
    }

    // Keep default-selected core set compact (~7 skills per character) for fast 4-ply search
    // while still returning every castable skill so users can toggle anything in UI.
    const priorityRank = (it: OptimizerSkillMetadata): number => {
      if (/_(attack1|normalattack1|attack01_light)$/.test(it.actionSlug)) return 1;
      if (/_(attack2|normalattack2|attack02_light)$/.test(it.actionSlug)) return 2;
      if (/_(attack3|normalattack3|attack03_light)$/.test(it.actionSlug)) return 3;
      if (it.primarySkillType === 'SelfSkill') return 4;
      if (it.primarySkillType === 'Ultimate') return 5;
      if (it.primarySkillType === 'ChainSkill') return 6;
      if (/focus|strafe|chargeshoot|heavy/i.test(it.actionSlug)) return 7;
      if (!it.preSkills || it.preSkills.length === 0) return 8;
      if (it.primarySkillType === 'BasicAttack') return 9;
      return 10;
    };

    charItems.sort((a, b) => priorityRank(a) - priorityRank(b) || a.skillId.localeCompare(b.skillId));
    let selectedCount = 0;
    for (let i = 0; i < charItems.length; i++) {
      const it = charItems[i]!;
      const keepDefault = it.defaultSelected && selectedCount < 7;
      if (keepDefault) selectedCount += 1;
      const finalized: OptimizerSkillMetadata =
        keepDefault === it.defaultSelected ? it : { ...it, defaultSelected: keepDefault };
      if (!options?.onlyDefaultSelected || finalized.defaultSelected) {
        result.push(finalized);
      }
    }
  }

  return result;
}

export type BeamSearchObjective =
  | 'totalPopupDamage'
  | 'totalDamageRaw'
  | 'dps'
  | 'poiseEfficiency'
  | 'killTime'
  | 'repeatableDps';

export interface BeamSearchProgress {
  readonly ply: number;
  readonly totalPlies: number;
  readonly completedInPly: number;
  readonly totalInPly: number;
  readonly totalEvaluations: number;
  readonly maxEvaluations: number;
  readonly workers: number;
  readonly bestSoFar: EvaluatedRotationCandidate | null;
  readonly elapsedMs: number;
}

export interface BeamSearchOptions {
  readonly depth: number;
  readonly beamWidth: number;
  /** Optional explicit palette; auto-extracted from `pack` when omitted. */
  readonly palette?: readonly CandidateSkillOption[];
  /** Optional whitelist of `characterId:skillId` keys when auto-extracting or filtering palette. */
  readonly enabledSkillKeys?: readonly string[];
  readonly objective?: BeamSearchObjective;
  /**
   * Continuation anchor:
   * - `undefined`: append after existing `baseScenario.commands` (P7 back-compat)
   * - `null`: start from empty rotation (`commands: []`, `switchCommands: []`)
   * - `string` (commandId): preserve prefix through `afterCommandId` and extend from there
   */
  readonly afterCommandId?: string | null;
  /** Allow inserting legal `switchCommands` to swap characters during search (default `false`). */
  readonly allowSwitching?: boolean;
  /** Search heuristic preference (ms) before switching back to the same character (default 1000 ms; NOT an engine rule). */
  readonly minSwitchCooldownMs?: number;
  /** Minimum gap (ms) between any two normal switches — mirrors engine 400 ms team switch CD (ChangeRoleCDTime). */
  readonly minGlobalSwitchGapMs?: number;
  /** Reject penalty per rejected command or rejected switch (default 1e9). */
  readonly rejectPenalty?: number;
  /** Deterministic crit policy for scoring (M5c Decision #6 default: `CRIT_POLICY.ExpectedValue`). */
  readonly evalCritPolicy?: CritPolicy;
  /** Hard evaluation cap across all plies (default 1200). */
  readonly maxEvaluations?: number;
  /** Hard wall-clock time cap in ms (default 15000). */
  readonly maxTimeMs?: number;
  readonly onDeadline?: () => void;
  /** Cooperative abort signal for `< 50 ms` cancellation. */
  readonly signal?: AbortSignal;
  readonly isCancelled?: () => boolean;
  /** Per-ply streaming progress callback. */
  readonly onProgress?: (progress: BeamSearchProgress) => void;
}

export interface EvaluatedRotationCandidate extends CandidateEvalMetric {
  readonly commands: readonly ScenarioCommand[];
  readonly switchCommands: readonly ScenarioSwitchCommand[];
  readonly score: number;
  readonly sampledScore?: number;
}

export interface BeamSearchResult {
  readonly best: EvaluatedRotationCandidate;
  readonly topK: readonly EvaluatedRotationCandidate[];
  readonly totalEvaluations: number;
  readonly elapsedMs: number;
  readonly objective: BeamSearchObjective;
  readonly evalCritPolicy: CritPolicy;
  readonly pliesCompleted: number;
  readonly totalPlies: number;
  readonly cancelled: boolean;
  readonly budgetExhausted: boolean;
  /** True when full depth could not be legally completed and a legal partial solution is returned. */
  readonly partialSolution?: boolean;
  /** Diagnostic reason explaining why full depth could not be legally completed. */
  readonly incompleteReason?: string | null;
}

export type CandidateBatchEvaluator = (
  scenarios: readonly CombatScenario[],
) => Promise<readonly CandidateEvalMetric[]>;

/**
 * Single unified candidate serializer shared by Beam Search evaluation, Compaction,
 * UI A/B Preview, Apply, and Monte Carlo re-ranking.
 * Always explicitly replaces `commands` and `switchCommands` (never inherits base switches when empty).
 */
export function materializeCandidateScenario(
  baseScenario: CombatScenario,
  candidate: Pick<EvaluatedRotationCandidate, 'commands' | 'switchCommands'>,
  overrides?: {
    readonly rngMode?: CombatScenario['rngMode'];
    readonly critPolicy?: CritPolicy;
  },
): CombatScenario {
  return {
    ...baseScenario,
    ...(overrides?.rngMode !== undefined ? { rngMode: overrides.rngMode } : {}),
    ...(overrides?.critPolicy !== undefined ? { critPolicy: overrides.critPolicy } : {}),
    commands: candidate.commands.map((c) => ({ ...c })),
    switchCommands:
      candidate.switchCommands.length > 0
        ? candidate.switchCommands.map((sw) => ({ ...sw }))
        : undefined,
  };
}

function canonicalCandidateSignature(
  cmds: readonly ScenarioCommand[],
  switches: readonly ScenarioSwitchCommand[],
): string {
  const swPart =
    switches.length > 0
      ? switches.map((sw) => `sw@${sw.timeMs}->${sw.toCharacterId}`).join(',') + '||'
      : '';
  const cmdPart = cmds
    .map((c) =>
      c.anchor.type === 'world'
        ? `${c.characterId}:${c.skillId}@${c.anchor.timeMs}`
        : `${c.characterId}:${c.skillId}+F${c.anchor.localFrame}`,
    )
    .join('|');
  return swPart + cmdPart;
}

interface InternalBeamNode {
  readonly candidate: EvaluatedRotationCandidate;
  readonly frontActorId: string;
  readonly estWorldMs: number;
  readonly lastSwitchMs: number;
  readonly lastSwitchOutMs: Readonly<Record<string, number>>;
}

function resolvePrefixStart(
  baseScenario: CombatScenario,
  afterCommandId: string | null | undefined,
): {
  readonly commands: readonly ScenarioCommand[];
  readonly switchCommands: readonly ScenarioSwitchCommand[];
  readonly frontActorId: string;
  readonly estWorldMs: number;
  readonly lastSwitchMs: number;
  readonly lastSwitchOutMs: Record<string, number>;
} {
  const rosterFirst = baseScenario.roster[0]?.characterId ?? '';
  if (afterCommandId === null) {
    return {
      commands: [],
      switchCommands: [],
      frontActorId: rosterFirst,
      estWorldMs: 0,
      lastSwitchMs: -1,
      lastSwitchOutMs: {},
    };
  }

  let prefixCmds: ScenarioCommand[];
  if (typeof afterCommandId === 'string') {
    const idx = baseScenario.commands.findIndex((c) => c.id === afterCommandId);
    prefixCmds =
      idx >= 0 ? baseScenario.commands.slice(0, idx + 1).map((c) => ({ ...c })) : [];
  } else {
    prefixCmds = baseScenario.commands.map((c) => ({ ...c }));
  }

  const estById = new Map<string, number>();
  let estWorldMs = 0;
  for (let i = 0; i < prefixCmds.length; i++) {
    const c = prefixCmds[i]!;
    let t: number;
    if (c.anchor.type === 'world') {
      t = c.anchor.timeMs;
    } else {
      const parentT = estById.get(c.anchor.afterCmdId) ?? estWorldMs;
      t = Math.round(parentT + c.anchor.localFrame * (1000 / 60));
    }
    estById.set(c.id, t);
    if (t > estWorldMs) estWorldMs = t;
  }

  const allSwitches = (baseScenario.switchCommands ?? [])
    .map((sw) => ({ ...sw }))
    .sort((a, b) => a.timeMs - b.timeMs);
  const prefixSwitches =
    typeof afterCommandId === 'string'
      ? allSwitches.filter((sw) => sw.timeMs <= estWorldMs + 1e-3)
      : allSwitches;

  let front = rosterFirst;
  let lastSwitchMs = -1;
  const lastSwitchOutMs: Record<string, number> = {};
  for (let i = 0; i < prefixSwitches.length; i++) {
    const sw = prefixSwitches[i]!;
    if (sw.toCharacterId !== front) {
      lastSwitchOutMs[front] = sw.timeMs;
      front = sw.toCharacterId;
      lastSwitchMs = sw.timeMs;
    }
  }
  return {
    commands: prefixCmds,
    switchCommands: prefixSwitches,
    frontActorId: front,
    estWorldMs,
    lastSwitchMs,
    lastSwitchOutMs,
  };
}

export function scoreCandidateMetric(
  metric: CandidateEvalMetric,
  objective: BeamSearchObjective,
  rejectPenalty: number = 1e9,
): number {
  let rawMetric: number;
  if (objective === 'dps') {
    rawMetric = metric.effectiveDps ?? metric.dps;
  } else if (objective === 'poiseEfficiency') {
    rawMetric = metric.poiseEfficiency ?? 0;
  } else if (objective === 'killTime') {
    // Prefer confirmed kill (1e7 base bonus) and minimize kill time (shorter = higher score),
    // falling back to effective damage dealt when target is not yet dead.
    if (metric.killed && metric.killCombatMs !== null && metric.killCombatMs !== undefined) {
      rawMetric = 1e7 - metric.killCombatMs;
    } else {
      rawMetric = metric.effectiveKillDamage ?? metric.totalPopupDamage;
    }
  } else if (objective === 'repeatableDps') {
    const baseDps = metric.repeatableDps ?? metric.effectiveDps ?? metric.dps;
    rawMetric = metric.cycleSustainable === false ? baseDps - rejectPenalty * 0.5 : baseDps;
  } else if (objective === 'totalDamageRaw') {
    rawMetric = metric.totalDamageRaw;
  } else {
    rawMetric = metric.totalPopupDamage;
  }
  const unacceptedCommands = Math.max(
    metric.rejectedCommands + (metric.skippedCommands ?? 0) + (metric.unreachedCommands ?? 0),
    (metric.expectedCommands ?? metric.acceptedCommands) - metric.acceptedCommands,
  );
  const unacceptedSwitches = Math.max(
    metric.rejectedSwitches ?? 0,
    (metric.expectedSwitches ?? (metric.acceptedSwitches ?? 0)) - (metric.acceptedSwitches ?? 0),
  );
  const invalidFallback =
    metric.isLegal === false && unacceptedCommands + unacceptedSwitches === 0 ? 1 : 0;
  const totalRejects = unacceptedCommands + unacceptedSwitches + invalidFallback;
  return rawMetric - totalRejects * rejectPenalty;
}

function isCandidateMetricLegal(
  metric: CandidateEvalMetric,
  expectedCmdCount: number,
  expectedSwitchCount: number,
): boolean {
  if (metric.isLegal !== undefined) {
    return (
      metric.isLegal &&
      metric.acceptedCommands === expectedCmdCount &&
      (metric.acceptedSwitches ?? 0) === expectedSwitchCount &&
      metric.rejectedCommands === 0 &&
      (metric.skippedCommands ?? 0) === 0 &&
      (metric.unreachedCommands ?? 0) === 0 &&
      (metric.rejectedSwitches ?? 0) === 0
    );
  }
  return (
    metric.acceptedCommands === expectedCmdCount &&
    metric.rejectedCommands === 0 &&
    (metric.skippedCommands ?? 0) === 0 &&
    (metric.unreachedCommands ?? 0) === 0 &&
    (metric.rejectedSwitches ?? 0) === 0 &&
    (metric.acceptedSwitches ?? 0) === expectedSwitchCount
  );
}

function summarizeRejectionReasons(metrics: readonly CandidateEvalMetric[]): string {
  const counts = new Map<string, number>();
  for (let i = 0; i < metrics.length; i++) {
    const m = metrics[i]!;
    if (m.failedCommands && m.failedCommands.length > 0) {
      for (let j = 0; j < m.failedCommands.length; j++) {
        const f = m.failedCommands[j]!;
        const code = f.reasonCode ?? f.status.toUpperCase();
        counts.set(code, (counts.get(code) ?? 0) + 1);
      }
    } else if ((m.rejectedSwitches ?? 0) > 0) {
      counts.set('SWITCH_REJECTED', (counts.get('SWITCH_REJECTED') ?? 0) + 1);
    } else if ((m.acceptedSwitches ?? 0) < (m.expectedSwitches ?? 0)) {
      counts.set('SWITCH_UNREACHED', (counts.get('SWITCH_UNREACHED') ?? 0) + 1);
    } else if (m.acceptedCommands < (m.expectedCommands ?? m.acceptedCommands)) {
      counts.set('COMMAND_NOT_ACCEPTED', (counts.get('COMMAND_NOT_ACCEPTED') ?? 0) + 1);
    }
  }
  if (counts.size === 0) return 'no_legal_extension';
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `no_legal_extension:${sorted
    .slice(0, 3)
    .map(([code, n]) => `${code}(${n})`)
    .join(',')}`;
}

/**
 * Deterministic Beam Search rotation optimizer supporting:
 * - Blank or continuation (`afterCommandId`) search across `depth` 3..8 plies.
 * - Single-carry mode or optional legal team switching (`allowSwitching: true`).
 * - Three objectives (`totalPopupDamage`, effective `dps`, `poiseEfficiency`).
 * - `CRIT_POLICY.ExpectedValue` scoring (Decision #6), hard eval/time budgets,
 *   `< 50 ms` `AbortSignal` cancellation, and 100% single-vs-parallel Worker Pool parity.
 */
export async function optimizeRotationBeamSearch(
  baseScenario: CombatScenario,
  pack: LoadedCombatPack | null,
  options: BeamSearchOptions,
  batchEvaluator?: CandidateBatchEvaluator,
): Promise<BeamSearchResult> {
  const t0 = performance.now();
  const objective: BeamSearchObjective = options.objective ?? 'totalPopupDamage';
  const rejectPenalty = options.rejectPenalty ?? 1e9;
  const beamWidth = Math.max(1, Math.trunc(options.beamWidth));
  const depth = Math.max(1, Math.trunc(options.depth));
  const allowSwitching = Boolean(options.allowSwitching) && baseScenario.roster.length > 1;
  const minSwitchCooldownMs = Math.max(0, options.minSwitchCooldownMs ?? 1000);
  const minGlobalSwitchGapMs = Math.max(0, options.minGlobalSwitchGapMs ?? 400);
  const evalCritPolicy: CritPolicy = options.evalCritPolicy ?? CRIT_POLICY.ExpectedValue;
  const maxEvaluations = Math.max(1, Math.trunc(options.maxEvaluations ?? 1200));
  const maxTimeMs = Math.max(1, options.maxTimeMs ?? 15_000);
  const deadline = t0 + maxTimeMs;
  const frameMs = 1000 / Math.max(1, baseScenario.fps || 60);

  const isAborted = (): boolean => Boolean(options.signal?.aborted || options.isCancelled?.());

  // Resolve skill palette (explicit or auto-extracted from pack)
  let rawPalette: readonly CandidateSkillOption[];
  if (options.palette && options.palette.length > 0) {
    rawPalette = options.palette;
  } else if (pack) {
    rawPalette = extractOptimizerSkillPalette(baseScenario, pack, { onlyDefaultSelected: true });
  } else {
    rawPalette = [];
  }

  const enabledSet =
    options.enabledSkillKeys && options.enabledSkillKeys.length > 0
      ? new Set(options.enabledSkillKeys)
      : null;
  const palette = enabledSet
    ? rawPalette.filter((opt) => enabledSet.has(`${opt.characterId}:${opt.skillId}`))
    : rawPalette;

  const metaByKey = new Map<string, CandidateSkillOption>();
  for (let i = 0; i < rawPalette.length; i++) {
    const opt = rawPalette[i]!;
    metaByKey.set(`${opt.characterId}:${opt.skillId}`, opt);
  }
  // Enrich lookup with full shard metadata when pack is available
  if (pack) {
    const fullMeta = extractOptimizerSkillPalette(baseScenario, pack, {
      onlyDefaultSelected: false,
    });
    for (let i = 0; i < fullMeta.length; i++) {
      const m = fullMeta[i]!;
      if (!metaByKey.has(m.key)) metaByKey.set(m.key, m);
    }
  }

  const evalOverrides = {
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
  } as const;
  const evalBaseScenario: CombatScenario = materializeCandidateScenario(
    baseScenario,
    { commands: [], switchCommands: [] },
    evalOverrides,
  );

  const sharedOpts =
    !batchEvaluator && pack ? buildPrecomputedSimOptions(evalBaseScenario, pack, false) : undefined;
  const defaultBatchEval: CandidateBatchEvaluator = async (scenarios) => {
    if (!pack) {
      throw new Error('optimizeRotationBeamSearch requires either `pack` or `batchEvaluator`');
    }
    const out = new Array<CandidateEvalMetric>(scenarios.length);
    for (let i = 0; i < scenarios.length; i++) {
      if (performance.now() >= deadline || isAborted()) return out.slice(0, i);
      const sc = scenarios[i]!;
      const r = runSimulation(sc, pack, sharedOpts);
      out[i] = extractCandidateEvalMetric(sc, r);
    }
    return out;
  };
  const evaluate = batchEvaluator ?? defaultBatchEval;
  let timedOut = false;
  const expire = () => {
    if (!timedOut) options.onDeadline?.();
    timedOut = true;
    budgetExhausted = true;
    incompleteReason = 'deadline_exceeded';
  };
  // Only complete plies may enter the beam. A slow worker can finish late,
  // but its stale results must never be scored or returned.
  const evalBatch: CandidateBatchEvaluator = async scenarios => {
    const done: CandidateEvalMetric[] = [];
    for (let i = 0; i < scenarios.length && !isAborted(); i += 32) {
      const remaining = deadline - performance.now();
      if (remaining <= 0) { expire(); break; }
      const part = scenarios.slice(i, i + 32);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          evaluate(part),
          new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), remaining); }),
        ]);
        if (!result || performance.now() >= deadline) { expire(); break; }
        done.push(...result);
        if (result.length < part.length) break;
      } finally {
        clearTimeout(timer);
      }
    }
    return done;
  };

  const prefix = resolvePrefixStart(baseScenario, options.afterCommandId);
  const existingIds = new Set<string>(prefix.commands.map((c) => c.id));
  const idPrefix = existingIds.has('opt_0_0_0') ? `opt${prefix.commands.length}` : 'opt';

  let totalEvaluations = 0;
  let pliesCompleted = 0;
  let cancelled = false;
  let budgetExhausted = false;
  let incompleteReason: string | null = null;

  let rootCandidate: EvaluatedRotationCandidate = {
    commands: prefix.commands,
    switchCommands: prefix.switchCommands,
    score: 0,
    totalPopupDamage: 0,
    totalDamageRaw: 0,
    dps: 0,
    effectiveDps: 0,
    lastActivityWorldMs: prefix.estWorldMs,
    effectiveFinishMs: prefix.commands.length > 0 ? prefix.estWorldMs : baseScenario.durationMs,
    poiseEfficiency: 0,
    totalStunAdded: 0,
    maxStun: 0,
    weakEnterCount: 0,
    firstWeakWorldMs: null,
    acceptedCommands: prefix.commands.length,
    rejectedCommands: 0,
    skippedCommands: 0,
    unreachedCommands: 0,
    expectedCommands: prefix.commands.length,
    acceptedSwitches: prefix.switchCommands.length,
    rejectedSwitches: 0,
    expectedSwitches: prefix.switchCommands.length,
    isLegal: true,
    failedCommands: [],
    fingerprint: '',
  };

  let beam: InternalBeamNode[] = [
    {
      candidate: rootCandidate,
      frontActorId: prefix.frontActorId,
      estWorldMs: prefix.estWorldMs,
      lastSwitchMs: prefix.lastSwitchMs,
      lastSwitchOutMs: prefix.lastSwitchOutMs,
    },
  ];

  for (let ply = 0; ply < depth; ply++) {
    if (isAborted()) {
      cancelled = true;
      incompleteReason = 'cancelled';
      break;
    }
    if (totalEvaluations >= maxEvaluations || performance.now() - t0 >= maxTimeMs) {
      budgetExhausted = true;
      incompleteReason = 'budget_exhausted';
      break;
    }

    const candidateScenarios: CombatScenario[] = [];
    const candidateNodesMeta: {
      readonly commands: ScenarioCommand[];
      readonly switchCommands: ScenarioSwitchCommand[];
      readonly frontActorId: string;
      readonly estWorldMs: number;
      readonly lastSwitchMs: number;
      readonly lastSwitchOutMs: Record<string, number>;
    }[] = [];
    const dedup = new Set<string>();

    for (let b = 0; b < beam.length; b++) {
      const parent = beam[b]!;
      const parentCmds = parent.candidate.commands;
      const parentSwitches = parent.candidate.switchCommands;
      const prevCmd = parentCmds[parentCmds.length - 1];
      const prevMeta = prevCmd
        ? metaByKey.get(`${prevCmd.characterId}:${prevCmd.skillId}`)
        : undefined;

      for (let p = 0; p < palette.length; p++) {
        const opt = palette[p]!;
        const needsSwitch = opt.characterId !== parent.frontActorId;
        if (needsSwitch && !allowSwitching) continue;

        // Skip impossible combo follow-ups when preSkills metadata is present
        if (opt.preSkills && opt.preSkills.length > 0) {
          if (
            needsSwitch ||
            !prevCmd ||
            prevCmd.characterId !== opt.characterId ||
            !opt.preSkills.includes(prevCmd.skillId)
          ) {
            continue;
          }
        }

        if (needsSwitch) {
          let switchMs: number;
          if (!prevCmd) {
            switchMs = Math.max(0, Math.round(parent.estWorldMs));
          } else {
            const switchOffsetFrame =
              prevMeta?.coaxialFrame ??
              (prevMeta?.unSwitchableEndFrame !== null && prevMeta?.unSwitchableEndFrame !== undefined
                ? prevMeta.unSwitchableEndFrame + 1
                : null) ??
              prevMeta?.earliestCancelFrame ??
              22;
            switchMs = Math.round(parent.estWorldMs + switchOffsetFrame * (1000 / 60));
          }

          if (parent.lastSwitchMs >= 0 && switchMs < parent.lastSwitchMs + minGlobalSwitchGapMs) {
            switchMs = Math.round(parent.lastSwitchMs + minGlobalSwitchGapMs);
          }
          const lastOut = parent.lastSwitchOutMs[opt.characterId];
          if (lastOut !== undefined && switchMs < lastOut + minSwitchCooldownMs) {
            continue;
          }
          const cmdTimeMs = Math.round(switchMs + frameMs);
          if (cmdTimeMs >= baseScenario.durationMs) continue;

          const nextSwitches: ScenarioSwitchCommand[] = [
            ...parentSwitches,
            { timeMs: switchMs, toCharacterId: opt.characterId },
          ];
          const nextCmd: ScenarioCommand = {
            id: `${idPrefix}_${ply}_${p}_sw`,
            characterId: opt.characterId,
            skillId: opt.skillId,
            ...(opt.trigger ? { trigger: opt.trigger } : {}),
            anchor: { type: 'world', timeMs: cmdTimeMs },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          };
          const nextCmds = [...parentCmds, nextCmd];
          const sig = canonicalCandidateSignature(nextCmds, nextSwitches);
          if (dedup.has(sig)) continue;
          dedup.add(sig);

          const nextSwitchOut: Record<string, number> = {
            ...parent.lastSwitchOutMs,
            [parent.frontActorId]: switchMs,
          };
          candidateNodesMeta.push({
            commands: nextCmds,
            switchCommands: nextSwitches,
            frontActorId: opt.characterId,
            estWorldMs: cmdTimeMs,
            lastSwitchMs: switchMs,
            lastSwitchOutMs: nextSwitchOut,
          });
          candidateScenarios.push(
            materializeCandidateScenario(
              baseScenario,
              { commands: nextCmds, switchCommands: nextSwitches },
              evalOverrides,
            ),
          );
          continue;
        }

        // Same on-field character expansion
        const anchors: { readonly anchor: ScenarioCommand['anchor']; readonly estMs: number }[] = [];
        if (!prevCmd) {
          anchors.push({ anchor: { type: 'world', timeMs: 0 }, estMs: 0 });
        } else if (opt.candidateWorldGapMs && opt.candidateWorldGapMs.length > 0) {
          for (let g = 0; g < opt.candidateWorldGapMs.length; g++) {
            const t = Math.round(parent.estWorldMs + opt.candidateWorldGapMs[g]!);
            if (t < baseScenario.durationMs) {
              anchors.push({ anchor: { type: 'world', timeMs: t }, estMs: t });
            }
          }
        } else {
          const optMeta = metaByKey.get(`${opt.characterId}:${opt.skillId}`);
          const prevPairs = prevMeta?.cancelPairStartByCmdIndex;
          const hasPairMap = Boolean(prevPairs && Object.keys(prevPairs).length > 0);
          const optCmdIndices =
            opt.cmdIndices ??
            optMeta?.cmdIndices ??
            (opt.cmdIndex !== undefined
              ? [opt.cmdIndex]
              : optMeta?.cmdIndex !== undefined
                ? [optMeta.cmdIndex]
                : undefined);
          const explicitRel = opt.candidateRelativeFrames && opt.candidateRelativeFrames.length > 0;
          let pairStartFrame: number | undefined;
          if (hasPairMap && optCmdIndices) {
            for (let ci = 0; ci < optCmdIndices.length; ci++) {
              const sf = prevPairs![optCmdIndices[ci]!];
              if (sf !== undefined && (pairStartFrame === undefined || sf < pairStartFrame)) {
                pairStartFrame = sf;
              }
            }
          }

          if (!explicitRel && prevCmd.characterId === opt.characterId && hasPairMap && optCmdIndices && pairStartFrame === undefined) {
            // Skill cannot cancel `prevCmd` mid-animation; propose a single post-cast idle world anchor
            // right after `prevCmd` naturally completes (accounting for typical HitStop).
            const horizonFrames = prevMeta?.horizonFrames ?? 40;
            const postCastMs = Math.max(
              Math.round(parent.estWorldMs + (horizonFrames + 12) * frameMs),
              Math.round((parent.candidate.lastActivityWorldMs || 0) + frameMs),
            );
            if (postCastMs < baseScenario.durationMs) {
              anchors.push({ anchor: { type: 'world', timeMs: postCastMs }, estMs: postCastMs });
            }
          } else {
            let relFrames: readonly number[];
            if (explicitRel) {
              relFrames = opt.candidateRelativeFrames!;
            } else if (pairStartFrame !== undefined) {
              const e1 = Math.max(1, pairStartFrame);
              const e2 =
                prevMeta?.horizonFrames && prevMeta.horizonFrames > e1 + 8
                  ? Math.min(prevMeta.horizonFrames - 1, e1 + 12)
                  : null;
              relFrames = e2 !== null && e2 !== e1 ? [e1, e2] : [e1];
            } else if (prevMeta?.earliestCancelFrame) {
              const e1 = prevMeta.earliestCancelFrame;
              const e2 =
                prevMeta.horizonFrames && prevMeta.horizonFrames > e1 + 8
                  ? Math.min(prevMeta.horizonFrames, e1 + 12)
                  : null;
              relFrames = e2 !== null && e2 !== e1 ? [e1, e2] : [e1];
            } else {
              relFrames = [22, 34];
            }

            for (let rf = 0; rf < relFrames.length; rf++) {
              const f = relFrames[rf]!;
              const estMs = Math.round(parent.estWorldMs + f * (1000 / 60));
              if (estMs >= baseScenario.durationMs) continue;
              if (prevCmd.characterId === opt.characterId) {
                anchors.push({
                  anchor: { type: 'relative', afterCmdId: prevCmd.id, localFrame: f },
                  estMs,
                });
              } else {
                anchors.push({ anchor: { type: 'world', timeMs: estMs }, estMs });
              }
            }
          }
        }

        for (let a = 0; a < anchors.length; a++) {
          const item = anchors[a]!;
          const nextCmd: ScenarioCommand = {
            id: `${idPrefix}_${ply}_${p}_${a}`,
            characterId: opt.characterId,
            skillId: opt.skillId,
            ...(opt.trigger ? { trigger: opt.trigger } : {}),
            anchor: item.anchor,
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          };
          const nextCmds = [...parentCmds, nextCmd];
          const sig = canonicalCandidateSignature(nextCmds, parentSwitches);
          if (dedup.has(sig)) continue;
          dedup.add(sig);

          const clonedSwitches = parentSwitches.map((sw) => ({ ...sw }));
          candidateNodesMeta.push({
            commands: nextCmds,
            switchCommands: clonedSwitches,
            frontActorId: parent.frontActorId,
            estWorldMs: item.estMs,
            lastSwitchMs: parent.lastSwitchMs,
            lastSwitchOutMs: { ...parent.lastSwitchOutMs },
          });
          candidateScenarios.push(
            materializeCandidateScenario(
              baseScenario,
              { commands: nextCmds, switchCommands: clonedSwitches },
              evalOverrides,
            ),
          );
        }
      }
    }

    if (candidateScenarios.length === 0) {
      incompleteReason = palette.length === 0 ? 'empty_palette' : 'no_candidate_within_duration';
      break;
    }

    const remainingBudget = maxEvaluations - totalEvaluations;
    if (remainingBudget <= 0) {
      budgetExhausted = true;
      incompleteReason = 'budget_exhausted';
      break;
    }
    const cappedCount = Math.min(candidateScenarios.length, remainingBudget);
    const hitBudgetOnThisPly = cappedCount < candidateScenarios.length;
    const batchScenarios = hitBudgetOnThisPly
      ? candidateScenarios.slice(0, cappedCount)
      : candidateScenarios;

    options.onProgress?.({
      ply: ply + 1,
      totalPlies: depth,
      completedInPly: 0,
      totalInPly: batchScenarios.length,
      totalEvaluations,
      maxEvaluations,
      workers: 1,
      bestSoFar: beam[0]?.candidate ?? null,
      elapsedMs: performance.now() - t0,
    });

    const results = await evalBatch(batchScenarios);
    if (timedOut) { totalEvaluations += results.length; break; }
    if (isAborted() || results.length < batchScenarios.length) {
      cancelled = true;
      incompleteReason = 'cancelled';
      totalEvaluations += results.length;
      break;
    }
    totalEvaluations += results.length;

    // Keep replay metrics intact. Rank nonlinear builds using common random
    // numbers before pruning, only when the entire ply fits the remaining budget.
    const sampleScores = new Map<number, number>();
    const eligible = results.flatMap((r, i) => isCandidateMetricLegal(r,
      candidateNodesMeta[i]!.commands.length, candidateNodesMeta[i]!.switchCommands.length) ? [i] : []);
    const seeds = [0, 1, 2, 3].map(i => (baseScenario.seed + i) >>> 0);
    if (evalCritPolicy === CRIT_POLICY.ExpectedValue && results.some(r => r.hasCritTriggers) &&
        eligible.length && totalEvaluations + eligible.length * seeds.length <= maxEvaluations) {
      const trials = eligible.flatMap(i => seeds.map(seed => ({
        ...batchScenarios[i]!, seed, critPolicy: CRIT_POLICY.Roll,
      })));
      const sampled = await evalBatch(trials);
      totalEvaluations += sampled.length;
      if (timedOut) break;
      if (isAborted() || sampled.length !== trials.length) {
        cancelled = true;
        incompleteReason = 'cancelled';
        break;
      }
      eligible.forEach((index, j) => {
        const group = sampled.slice(j * seeds.length, (j + 1) * seeds.length);
        sampleScores.set(index, group.reduce((sum, m) =>
          sum + scoreCandidateMetric(m, objective, rejectPenalty), 0) / group.length);
      });
    }
    const legalScored: InternalBeamNode[] = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i]!;
      const meta = candidateNodesMeta[i]!;
      if (!isCandidateMetricLegal(r, meta.commands.length, meta.switchCommands.length)) {
        continue;
      }
      const score = scoreCandidateMetric(r, objective, rejectPenalty);
      legalScored.push({
        candidate: {
          ...r,
          commands: meta.commands,
          switchCommands: meta.switchCommands,
          score,
          sampledScore: sampleScores.get(i),
        },
        frontActorId: meta.frontActorId,
        estWorldMs: meta.estWorldMs,
        lastSwitchMs: meta.lastSwitchMs,
        lastSwitchOutMs: meta.lastSwitchOutMs,
      });
    }

    if (legalScored.length === 0) {
      incompleteReason = summarizeRejectionReasons(results);
      break;
    }

    // Strict 4-level deterministic tie-breaking:
    // 1. higher score -> 2. higher totalPopupDamage -> 3. fingerprint -> 4. canonical command+switch signature
    legalScored.sort((a, b) => {
      const ca = a.candidate;
      const cb = b.candidate;
      const delta = (cb.sampledScore ?? cb.score) - (ca.sampledScore ?? ca.score);
      if (delta) return delta;
      if (cb.score !== ca.score) return cb.score - ca.score;
      if (cb.totalPopupDamage !== ca.totalPopupDamage) {
        return cb.totalPopupDamage - ca.totalPopupDamage;
      }
      // Trace-less candidates have no event fingerprint. Use the actual axis.
      if (ca.lastActivityWorldMs !== cb.lastActivityWorldMs)
        return (ca.lastActivityWorldMs ?? 0) - (cb.lastActivityWorldMs ?? 0);
      return canonicalCandidateSignature(ca.commands, ca.switchCommands).localeCompare(
        canonicalCandidateSignature(cb.commands, cb.switchCommands),
      );
    });

    beam = legalScored.slice(0, beamWidth);
    pliesCompleted = ply + 1;

    options.onProgress?.({
      ply: pliesCompleted,
      totalPlies: depth,
      completedInPly: batchScenarios.length,
      totalInPly: batchScenarios.length,
      totalEvaluations,
      maxEvaluations,
      workers: 1,
      bestSoFar: beam[0]?.candidate ?? null,
      elapsedMs: performance.now() - t0,
    });

    if (hitBudgetOnThisPly) {
      budgetExhausted = true;
      if (pliesCompleted < depth) {
        incompleteReason = 'budget_exhausted';
      }
      break;
    }
  }

  // If no ply succeeded legally (pliesCompleted === 0), evaluate root prefix via the same
  // unified serializer so returned partial solution matches materialized replay 1:1.
  if (pliesCompleted === 0 && !cancelled && !timedOut && totalEvaluations < maxEvaluations) {
    const rootScenario = materializeCandidateScenario(baseScenario, rootCandidate, evalOverrides);
    const rootEval = await evalBatch([rootScenario]);
    totalEvaluations += rootEval.length;
    if (rootEval.length === 1) {
      const rm = rootEval[0]!;
      rootCandidate = {
        ...rm,
        commands: rootCandidate.commands,
        switchCommands: rootCandidate.switchCommands,
        score: scoreCandidateMetric(rm, objective, rejectPenalty),
      };
      beam = [
        {
          candidate: rootCandidate,
          frontActorId: prefix.frontActorId,
          estWorldMs: prefix.estWorldMs,
          lastSwitchMs: prefix.lastSwitchMs,
          lastSwitchOutMs: prefix.lastSwitchOutMs,
        },
      ];
    }
  }

  const partialSolution = pliesCompleted < depth;
  const topK = pliesCompleted === 0 && (timedOut || cancelled || !rootCandidate.isLegal) ? [] : beam.map((n) => n.candidate);
  return {
    best: topK[0] ?? rootCandidate,
    topK,
    totalEvaluations,
    elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
    objective,
    evalCritPolicy,
    pliesCompleted,
    totalPlies: depth,
    cancelled,
    budgetExhausted,
    partialSolution,
    incompleteReason: partialSolution ? (incompleteReason ?? 'incomplete') : null,
  };
}

// ── 4. Post-Search Top-K Monte Carlo Re-Ranking Verification ─────────────────

export interface CandidateMcVerificationEntry {
  readonly candidateIndex: number;
  readonly expectedValueDamage: number;
  readonly mcSummary: MonteCarloSummary;
  /** 1-indexed rank sorted by Monte Carlo `meanDamage` descending. */
  readonly mcRank: number;
}

/**
 * Runs Monte Carlo verification across Top-K Beam Search candidates (default Top-3)
 * using an arbitrary single-thread or M5b parallel pool MC runner, returning
 * mean/P5/P95 quantiles and MC re-ranked order (capturing nonlinear 11006 crit-hook builds).
 */
export async function verifyCandidatesWithMonteCarlo(
  baseScenario: CombatScenario,
  candidates: readonly EvaluatedRotationCandidate[],
  mcRunner: (
    scenario: CombatScenario,
    iterations: number,
    candidateIndex: number,
  ) => Promise<MonteCarloSummary | null>,
  options?: {
    readonly topN?: number;
    readonly iterations?: number;
    readonly signal?: AbortSignal;
  },
): Promise<readonly CandidateMcVerificationEntry[]> {
  const topN = Math.max(1, Math.min(candidates.length, options?.topN ?? 3));
  const iterations = Math.max(1, Math.trunc(options?.iterations ?? 200));
  const raw: {
    readonly candidateIndex: number;
    readonly expectedValueDamage: number;
    readonly mcSummary: MonteCarloSummary;
  }[] = [];

  for (let i = 0; i < topN; i++) {
    if (options?.signal?.aborted) break;
    const cand = candidates[i]!;
    const sc: CombatScenario = materializeCandidateScenario(baseScenario, cand, {
      rngMode: RNG_MODE.MonteCarlo1000,
      critPolicy: CRIT_POLICY.Roll,
    });
    const summary = await mcRunner(sc, iterations, i);
    if (!summary || options?.signal?.aborted) break;
    raw.push({
      candidateIndex: i,
      expectedValueDamage: cand.totalPopupDamage,
      mcSummary: summary,
    });
  }

  const rankOrder = [...raw].sort(
    (a, b) =>
      b.mcSummary.meanDamage - a.mcSummary.meanDamage ||
      b.mcSummary.medianDamage - a.mcSummary.medianDamage ||
      a.candidateIndex - b.candidateIndex,
  );
  const rankByIdx = new Map<number, number>();
  for (let r = 0; r < rankOrder.length; r++) {
    rankByIdx.set(rankOrder[r]!.candidateIndex, r + 1);
  }

  return raw.map((entry) => ({
    ...entry,
    mcRank: rankByIdx.get(entry.candidateIndex) ?? entry.candidateIndex + 1,
  }));
}
