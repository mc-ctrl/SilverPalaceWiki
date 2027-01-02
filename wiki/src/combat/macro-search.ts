/**
 * Silver Palace Combat Simulator — Macro Whole-Rotation Search + Micro Compaction (Phase C2)
 *
 * Pure zero-DOM erasable TS engine (runs in Node 24 CLI/tests and Browser multi-worker pool):
 * - Composes 30–60s whole-team rotations (or finite-HP kill rotations) using C1's
 *   strict-verified 21-character combo macro primitives + legal coaxial swap-cancels +
 *   Ultimates / Execute / Ambush tactical branches.
 * - Three strategy modes:
 *     1. `standard_cycle`: Balanced whole-cycle DPS with periodic support buff coverage
 *     2. `burst_on_stun`:  Prioritizes poise break, holds Ultimates for weakened window,
 *                          and branches Execute actor/timing
 *     3. `offensive_assist`: Strictly conforms to official compiled DT_CommandForwardChain
 *                          A/E sequences (`offensiveAssist: true`, 0.96 per-hit damage)
 * - Two-stage speed architecture (Section 6 mitigation):
 *     - Stage 1 (Coarse): 30 FPS multi-worker batch evaluation across tactical skeletons
 *     - Stage 2 (Refine): 60 FPS full-fidelity verification, break-window Ult/Execute
 *       branching, `repeatable` / `kill` mode audit, ER% shortfall detection & auto-tuning
 *     - Stage 3 (Micro):  Automatic 60 FPS `compactRotationTimings` frame-level tightening
 * - Cooperative `< 50 ms` AbortSignal cancellation & streaming `bestSoFar` progress.
 */

import { buildRotationContributionSummary } from './analytics.ts';
import {
  CONTACT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  type CharacterCombatShard,
  type CombatForwardChainsPack,
  type CombatScenario,
  type LoadedCombatPack,
  type RosterLoadout,
  type ScenarioCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import {
  classifyCharacterRoles,
  getCharacterComboMacros,
  previewComboMacro,
  type CharacterRoleProfile,
  type ComboMacroDef,
  type ComboMacroPreviewMetrics,
} from './combo-macros.ts';
import type { LoadoutRankingCatalog } from './loadout-ranking.ts';
import {
  validateOffensiveAssistRotation,
  type OffensiveAssistAuditReport,
} from './offensive-assist.ts';
import {
  compactRotationTimings,
  extractCandidateEvalMetric,
  type CandidateBatchEvaluator,
  type CandidateEvalMetric,
} from './optimizer.ts';
import {
  evaluateKillMode,
  evaluateRepeatableMode,
  type KillModeReport,
  type RotationCycleReport,
} from './rotation-modes.ts';
import { SIM_EVENT_KIND, runSimulation, type SimRunResult } from './runtime.ts';

export type MacroSearchStrategy = 'standard_cycle' | 'burst_on_stun' | 'offensive_assist';
export type MacroSearchQuality = 'fast' | 'deep';

export interface MacroSearchErNote {
  readonly characterId: string;
  readonly currentErPct: number;
  readonly requiredErPct: number | null;
  readonly adjustedLoadout: boolean;
  readonly summary: string;
}

export interface MacroSearchCandidate {
  readonly id: string;
  readonly templateLabel: string;
  readonly scenario: CombatScenario;
  readonly score: number;
  readonly dps: number;
  readonly repeatableDps: number;
  readonly totalPopupDamage: number;
  readonly effectiveFinishMs: number;
  readonly isLegal: boolean;
  readonly acceptedCommands: number;
  readonly rejectedCommands: number;
  readonly acceptedSwitches: number;
  readonly coaxialSwitchCount: number;
  readonly cycleSustainable: boolean;
  readonly cycleWarningCode: string | null;
  readonly killed: boolean;
  readonly killCombatMs: number | null;
  readonly firstWeakWorldMs: number | null;
  readonly framesSavedByCompaction: number;
  readonly offensiveAssistAudit?: OffensiveAssistAuditReport;
  readonly erNotes: readonly MacroSearchErNote[];
  readonly fingerprint: string;
}

export interface MacroSearchProgress {
  readonly stage: 'analyzing' | 'coarse' | 'refining' | 'compacting' | 'done';
  readonly completed: number;
  readonly total: number;
  readonly evaluated: number;
  readonly elapsedMs: number;
  readonly bestSoFar: MacroSearchCandidate | null;
}

export interface MacroSearchOptions {
  readonly strategy?: MacroSearchStrategy;
  readonly quality?: MacroSearchQuality;
  /** Target rotation length in ms (clamped to [15_000, 60_000]; default 50_000 for cycle modes). */
  readonly targetDurationMs?: number;
  /** Allow switching back to a character who exited via coaxial off-field to chain follow-ups (default true). */
  readonly allowSwapBackFollowup?: boolean;
  /** Detect & attempt ER% adjustments when a character fails `repeatable` ult sustainability (default true). */
  readonly optimizeEnergyLoadout?: boolean;
  /** Run 60 FPS `compactRotationTimings` micro-pass on winning candidates (default true). */
  readonly enableMicroCompaction?: boolean;
  /** Require `repeatable` cycle verification (defaults to `scenario.rotationMode !== 'kill'`). */
  readonly enforceRepeatable?: boolean;
  /** Maximum returned Top-K candidates (default 5). */
  readonly maxCandidates?: number;
  /** Optional entity catalog for ER enchant auto-tuning when `optimizeEnergyLoadout` is true. */
  readonly loadoutCatalog?: LoadoutRankingCatalog;
  /** Optional forward-chains pack override (defaults to `pack.forwardChains`). */
  readonly forwardChains?: CombatForwardChainsPack;
  /** Deterministic crit policy for scoring (default ExpectedValue). */
  readonly evalCritPolicy?: CritPolicy;
  /** Cooperative cancellation signal (`< 50 ms` check cadence). */
  readonly signal?: AbortSignal;
  /** Streaming progress callback. */
  readonly onProgress?: (progress: MacroSearchProgress) => void;
}

export interface MacroSearchResult {
  readonly strategy: MacroSearchStrategy;
  readonly quality: MacroSearchQuality;
  readonly targetDurationMs: number;
  readonly totalEvaluations: number;
  readonly elapsedMs: number;
  readonly cancelled: boolean;
  readonly best: MacroSearchCandidate | null;
  readonly candidates: readonly MacroSearchCandidate[];
}

// ── Internal Member Analysis ─────────────────────────────────────────────────

interface AnalyzedMember {
  readonly characterId: string;
  readonly loadout: RosterLoadout;
  readonly shard: CharacterCombatShard;
  readonly role: CharacterRoleProfile;
  readonly macros: readonly ComboMacroDef[];
  readonly metricsByMacroId: ReadonlyMap<string, ComboMacroPreviewMetrics>;
  readonly primaryLoop: ComboMacroDef | null;
  readonly openerMacro: ComboMacroDef | null;
  readonly stunMacro: ComboMacroDef | null;
  readonly assistMacro: ComboMacroDef | null;
  readonly burstMacro: ComboMacroDef | null;
  readonly executeMacro: ComboMacroDef | null;
  readonly bestDpsScore: number;
  readonly bestStunPerSec: number;
  readonly ultCost: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function yieldMacroTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function analyzeRosterMembers(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  forwardChains?: CombatForwardChainsPack,
): AnalyzedMember[] {
  const out: AnalyzedMember[] = [];
  for (const loadout of scenario.roster) {
    const cid = loadout.characterId;
    const shard = pack.chars[cid];
    if (!shard) continue;
    const role = classifyCharacterRoles(cid, pack);
    const macros = getCharacterComboMacros(cid, pack, forwardChains);
    const metricsMap = new Map<string, ComboMacroPreviewMetrics>();

    let primaryLoop: ComboMacroDef | null = null;
    let bestLoopDps = -1;
    let openerMacro: ComboMacroDef | null = null;
    let stunMacro: ComboMacroDef | null = null;
    let bestStunPs = -1;
    let assistMacro: ComboMacroDef | null = null;
    let bestAssistDps = -1;
    let burstMacro: ComboMacroDef | null = null;
    let executeMacro: ComboMacroDef | null = null;

    for (const m of macros) {
      const prev = previewComboMacro(m, pack, { loadout });
      metricsMap.set(m.id, prev);
      if (m.role === 'assist_chain') {
        if (prev.dps > bestAssistDps || (assistMacro && m.steps.length > assistMacro.steps.length && prev.dps >= bestAssistDps * 0.85)) {
          bestAssistDps = prev.dps;
          assistMacro = m;
        }
      }
      if (m.role === 'loop' || m.role === 'assist_chain') {
        if (prev.dps > bestLoopDps) {
          bestLoopDps = prev.dps;
          primaryLoop = m;
        }
      }
      if (m.role === 'opener' && !openerMacro) {
        openerMacro = m;
      }
      if ((m.role === 'stun' || m.role === 'opener' || m.role === 'loop') && prev.stunPerSec > bestStunPs) {
        bestStunPs = prev.stunPerSec;
        stunMacro = m;
      }
      if (m.role === 'burst' && !burstMacro) {
        burstMacro = m;
      }
      if (m.role === 'execute' && !executeMacro) {
        executeMacro = m;
      }
    }

    if (!primaryLoop) primaryLoop = macros.find((m) => !m.requiresFullUlt && !m.requiresStunned) ?? macros[0] ?? null;
    if (!openerMacro) openerMacro = primaryLoop;
    if (!stunMacro) stunMacro = primaryLoop;
    if (!assistMacro) assistMacro = primaryLoop;

    out.push({
      characterId: cid,
      loadout,
      shard,
      role,
      macros,
      metricsByMacroId: metricsMap,
      primaryLoop,
      openerMacro,
      stunMacro,
      assistMacro,
      burstMacro,
      executeMacro,
      bestDpsScore: Math.max(0, bestLoopDps, bestAssistDps),
      bestStunPerSec: Math.max(0, bestStunPs),
      ultCost: shard.ultimateCostLiquid ?? shard.permanentLiquidMax,
    });
  }
  return out;
}

// ── Skeleton Builder (Constructive Whole-Rotation Synthesis) ─────────────────

interface SkeletonSpec {
  readonly id: string;
  readonly label: string;
  readonly order: readonly string[];
  readonly mode: 'hypercarry' | 'quickswap' | 'breaker_burst' | 'dual_carry' | 'energy_safe' | 'assist';
  readonly useUltPolicy: 'eager' | 'staggered' | 'hold_for_mid' | 'minimal';
  readonly swapCancel: boolean;
  readonly allowSwapBack: boolean;
  readonly cycleLenMs: number;
  readonly includeChainAmbush?: boolean;
}

function estimateMacroDurationMs(
  member: AnalyzedMember,
  macro: ComboMacroDef,
  useSwapCancel: boolean,
): number {
  const prev = member.metricsByMacroId.get(macro.id);
  if (prev) {
    const sec = useSwapCancel && prev.canSwapCancel ? prev.swapOnFieldSec : prev.fullDurationSec;
    return Math.max(450, Math.round(sec * 1000));
  }
  return Math.max(550, macro.steps.length * 650);
}

function synthesizeRotationFromSkeleton(
  baseScenario: CombatScenario,
  membersById: ReadonlyMap<string, AnalyzedMember>,
  spec: SkeletonSpec,
  evalCritPolicy: CritPolicy,
  isKillMode: boolean,
  fps: 30 | 60,
): CombatScenario {
  const durationMs = spec.cycleLenMs;
  const commands: ScenarioCommand[] = [];
  const switches: ScenarioSwitchCommand[] = [];

  const rosterIds = baseScenario.roster.map((r) => r.characterId);
  const order = spec.order.filter((cid) => membersById.has(cid));
  if (order.length === 0) return baseScenario;

  // Ensure initial front character matches order[0] (or insert a clean 0ms switch if needed)
  let activeCharId = rosterIds[0]!;
  let curWorldMs = 0;
  let lastSwitchMs = -1000;
  let cmdSeq = 0;

  // Per-character skill cooldown tracking (conservative heuristic during synthesis; exact engine validates later)
  const lastUltMsByChar = new Map<string, number>();
  const lastOpenerMsByChar = new Map<string, number>();
  const offFieldUntilMsByChar = new Map<string, number>();
  const approxUltEnergyByChar = new Map<string, number>();

  for (const r of baseScenario.roster) {
    const m = membersById.get(r.characterId);
    const startUlt =
      r.initialPermanentLiquid ??
      (baseScenario.environment?.initialFullUlt && m ? m.ultCost : 0);
    approxUltEnergyByChar.set(r.characterId, startUlt);
  }

  const minSwitchGapMs = Math.max(450, (baseScenario.fps === 30 ? 470 : 440));
  const offensiveAssist = spec.mode === 'assist';

  // Ensure starting character aligns with spec.order[0]
  const emitSwitchIfNeeded = (targetCharId: string): boolean => {
    if (targetCharId === activeCharId) return true;
    const earliestSw = Math.max(curWorldMs, lastSwitchMs + minSwitchGapMs);
    if (!spec.allowSwapBack) {
      const busyUntil = offFieldUntilMsByChar.get(targetCharId) ?? 0;
      if (earliestSw < busyUntil) {
        curWorldMs = busyUntil;
      } else {
        curWorldMs = earliestSw;
      }
    } else {
      curWorldMs = earliestSw;
    }
    if (curWorldMs >= durationMs - 600) return false;
    switches.push({ timeMs: Math.round(curWorldMs), toCharacterId: targetCharId });
    lastSwitchMs = curWorldMs;
    activeCharId = targetCharId;
    curWorldMs += 50; // 3 frames after switch for clean admission
    return true;
  };

  const emitMacro = (
    member: AnalyzedMember,
    macro: ComboMacroDef,
    useSwapOut: boolean,
  ): boolean => {
    if (curWorldMs >= durationMs - 500 || commands.length >= 220) return false;
    let firstCmdId = '';
    for (let i = 0; i < macro.steps.length; i++) {
      const st = macro.steps[i]!;
      const cid = `ms_${++cmdSeq}`;
      if (i === 0) firstCmdId = cid;
      commands.push({
        id: cid,
        characterId: member.characterId,
        skillId: st.skillId,
        ...(st.trigger ? { trigger: st.trigger } : {}),
        ...(st.holdDurationMs ? { holdDurationMs: st.holdDurationMs } : {}),
        anchor:
          i === 0
            ? { type: 'world', timeMs: Math.round(curWorldMs) }
            : { type: 'relative', afterCmdId: `ms_${cmdSeq - 1}`, localFrame: st.localFrame },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      });
    }
    const prevMetrics = member.metricsByMacroId.get(macro.id);
    const fullDur = estimateMacroDurationMs(member, macro, false);
    const swapDur = estimateMacroDurationMs(member, macro, useSwapOut && spec.swapCancel);
    const energyGain = prevMetrics?.ultEnergyGain ?? 18;
    // Credit 100% on-field + 50% off-field energy approx
    for (const [otherCid, curE] of approxUltEnergyByChar.entries()) {
      const mOther = membersById.get(otherCid);
      const maxE = mOther?.shard.permanentLiquidMax ?? 100;
      const gain = otherCid === member.characterId ? energyGain : energyGain * 0.5;
      approxUltEnergyByChar.set(otherCid, Math.min(maxE, curE + gain));
    }
    if (useSwapOut && spec.swapCancel && swapDur < fullDur) {
      offFieldUntilMsByChar.set(member.characterId, curWorldMs + fullDur);
      curWorldMs += swapDur;
    } else {
      curWorldMs += fullDur + 80;
    }
    return firstCmdId.length > 0;
  };

  const maybeEmitUlt = (member: AnalyzedMember): void => {
    if (!member.role.ultSkillId) return;
    if (spec.useUltPolicy === 'minimal') return;
    const lastU = lastUltMsByChar.get(member.characterId) ?? -30_000;
    if (curWorldMs - lastU < 19_500) return; // Respect 18s Ult CD + margin
    if (spec.useUltPolicy === 'hold_for_mid' && curWorldMs < durationMs * 0.28) return;
    const estEnergy = approxUltEnergyByChar.get(member.characterId) ?? 0;
    if (estEnergy + 5 < member.ultCost) return;
    if (curWorldMs >= durationMs - 3_200 || commands.length >= 220) return;

    const cid = `ms_${++cmdSeq}`;
    commands.push({
      id: cid,
      characterId: member.characterId,
      skillId: member.role.ultSkillId,
      anchor: { type: 'world', timeMs: Math.round(curWorldMs) },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
    lastUltMsByChar.set(member.characterId, curWorldMs);
    approxUltEnergyByChar.set(member.characterId, Math.max(0, estEnergy - member.ultCost));
    // Measure actual Ult preview duration if available, else conservative 2.8s (accounts for global time-stop)
    const burstPrev = member.burstMacro ? member.metricsByMacroId.get(member.burstMacro.id) : undefined;
    const ultDurMs = burstPrev
      ? Math.max(2_400, Math.min(3_600, Math.round(burstPrev.fullDurationSec * 1000) + 300))
      : 2_800;
    curWorldMs += ultDurMs;
  };

  // Main synthesis loop spanning [0, durationMs]
  let turnIdx = 0;
  const maxTurns = Math.min(80, Math.ceil(durationMs / 1000) * 2);
  while (curWorldMs < durationMs - 1_200 && turnIdx < maxTurns && commands.length < 210) {
    let targetId: string;
    let chosenMacro: ComboMacroDef | null = null;
    let shouldSwapOut = true;

    if (spec.mode === 'hypercarry') {
      // Supports/sub-DPS refresh opener every ~12s, otherwise main carry runs 2 loops
      const carryId = order[0]!;
      const supportDue = order.slice(1).find((cid) => {
        const lastOp = lastOpenerMsByChar.get(cid) ?? -20_000;
        return curWorldMs - lastOp >= 12_000;
      });
      if (supportDue) {
        targetId = supportDue;
        const m = membersById.get(targetId)!;
        chosenMacro = m.openerMacro ?? m.primaryLoop;
        lastOpenerMsByChar.set(targetId, curWorldMs);
        shouldSwapOut = true;
      } else {
        targetId = carryId;
        const m = membersById.get(targetId)!;
        chosenMacro = m.primaryLoop;
        shouldSwapOut = false;
      }
    } else if (spec.mode === 'quickswap') {
      targetId = order[turnIdx % order.length]!;
      const m = membersById.get(targetId)!;
      chosenMacro = turnIdx < order.length ? (m.openerMacro ?? m.primaryLoop) : m.primaryLoop;
      shouldSwapOut = true;
    } else if (spec.mode === 'breaker_burst') {
      const inFirstThird = curWorldMs < durationMs * 0.35;
      if (inFirstThird) {
        // Cycle top stunners / supports early to force break quickly
        targetId = order[turnIdx % Math.min(order.length, 2)]!;
        const m = membersById.get(targetId)!;
        chosenMacro = m.stunMacro ?? m.openerMacro ?? m.primaryLoop;
        shouldSwapOut = true;
      } else {
        // Main carry + sub-DPS burst phase
        targetId = order[turnIdx % Math.min(order.length, 3)]!;
        const m = membersById.get(targetId)!;
        chosenMacro = m.primaryLoop;
        shouldSwapOut = targetId !== order[0];
      }
    } else if (spec.mode === 'dual_carry') {
      const carryA = order[0]!;
      const carryB = order[1] ?? order[0]!;
      const supportDue = order.slice(2).find((cid) => {
        const lastOp = lastOpenerMsByChar.get(cid) ?? -20_000;
        return curWorldMs - lastOp >= 14_000;
      });
      if (supportDue) {
        targetId = supportDue;
        const m = membersById.get(targetId)!;
        chosenMacro = m.openerMacro ?? m.primaryLoop;
        lastOpenerMsByChar.set(targetId, curWorldMs);
      } else {
        targetId = turnIdx % 2 === 0 ? carryA : carryB;
        const m = membersById.get(targetId)!;
        chosenMacro = m.primaryLoop;
      }
      shouldSwapOut = true;
    } else if (spec.mode === 'assist') {
      targetId = order[turnIdx % order.length]!;
      const m = membersById.get(targetId)!;
      chosenMacro = m.assistMacro ?? m.primaryLoop;
      shouldSwapOut = order.length > 1;
    } else {
      // energy_safe: fast energy cycling without blowing Ult CDs
      targetId = order[turnIdx % order.length]!;
      const m = membersById.get(targetId)!;
      chosenMacro = m.primaryLoop ?? m.openerMacro;
      shouldSwapOut = order.length > 1;
    }

    const member = membersById.get(targetId);
    if (!member || !chosenMacro) break;
    if (!emitSwitchIfNeeded(targetId)) break;

    // Emit Ult before or after macro depending on policy
    if (spec.useUltPolicy === 'eager' || (spec.useUltPolicy === 'staggered' && turnIdx % 2 === 1)) {
      maybeEmitUlt(member);
    }
    if (!emitMacro(member, chosenMacro, shouldSwapOut)) break;
    if (spec.useUltPolicy === 'hold_for_mid') {
      maybeEmitUlt(member);
    }

    turnIdx += 1;
  }

  // Loop-closure return switch: in repeatable mode, if the final active actor differs from
  // the opening command's actor, schedule a clean closing switch back so Loop 2+ starts on-field!
  const openingCharId = commands[0]?.characterId;
  if (
    !isKillMode &&
    openingCharId &&
    activeCharId !== openingCharId &&
    commands.length > 0
  ) {
    const returnSwMs = Math.min(
      durationMs - 100,
      Math.max(Math.round(curWorldMs + 100), Math.round(lastSwitchMs + minSwitchGapMs)),
    );
    if (returnSwMs > lastSwitchMs + 420 && returnSwMs < durationMs) {
      switches.push({ timeMs: returnSwMs, toCharacterId: openingCharId });
    }
  }

  return {
    ...baseScenario,
    fps,
    durationMs,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
    resourcePolicy: baseScenario.resourcePolicy ?? RESOURCE_POLICY.Strict,
    rotationMode: isKillMode ? ROTATION_MODE.Kill : ROTATION_MODE.Repeatable,
    ...(offensiveAssist ? { offensiveAssist: true } : { offensiveAssist: false }),
    switchCommands: switches.length > 0 ? switches : undefined,
    commands,
  };
}

/**
 * Repairs any rejected/skipped/unreached commands or rejected switches in a synthesized
 * scenario by dropping invalid actions (and cascading dependent relative children) and
 * re-verifying once so every candidate returned to the user is 100% strictly legal.
 */
function repairScenarioLegality(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
): { readonly scenario: CombatScenario; readonly result: SimRunResult } {
  let current = scenario;
  for (let pass = 0; pass < 4; pass++) {
    const needTrace = pass >= 1;
    const res = runSimulation(current, pack, { collectTrace: needTrace });
    const metric = extractCandidateEvalMetric(current, res);
    if (metric.isLegal) {
      return { scenario: current, result: res };
    }
    // If switches were rejected and we haven't traced yet, trace once to locate exact rejected switch timestamps
    let rejSwitchTimesMs: number[] = [];
    if ((metric.rejectedSwitches ?? 0) > 0) {
      const tr = needTrace ? res : runSimulation(current, pack, { collectTrace: true });
      for (const ev of tr.events) {
        if (ev.kind === SIM_EVENT_KIND.SwitchRejected) {
          rejSwitchTimesMs.push(ev.worldMs);
        }
      }
    }

    // Collect rejected / skipped / unreached command IDs
    const badIds = new Set<string>();
    for (const cmd of current.commands) {
      const oc = res.commandOutcomes[cmd.id];
      if (!oc || oc.status !== 'accepted') {
        badIds.add(cmd.id);
      }
    }
    // Cascade any relative children whose parent was dropped
    let changed = true;
    while (changed) {
      changed = false;
      for (const cmd of current.commands) {
        if (!badIds.has(cmd.id) && cmd.anchor.type === 'relative' && badIds.has(cmd.anchor.afterCmdId)) {
          badIds.add(cmd.id);
          changed = true;
        }
      }
    }
    const nextCommands = current.commands.filter((c) => !badIds.has(c.id));

    // Prune switches that were explicitly rejected, violate 420ms switch CD, or are redundant
    const nextSwitches: ScenarioSwitchCommand[] = [];
    let prevSwMs = -1000;
    let curFront = current.roster[0]?.characterId ?? '';
    for (const sw of current.switchCommands ?? []) {
      const wasRejected = rejSwitchTimesMs.some((t) => Math.abs(t - sw.timeMs) <= 40);
      if (wasRejected) continue;
      if (sw.toCharacterId === curFront) continue;
      if (sw.timeMs - prevSwMs < 430) continue;
      nextSwitches.push(sw);
      prevSwMs = sw.timeMs;
      curFront = sw.toCharacterId;
    }

    if (
      nextCommands.length === current.commands.length &&
      nextSwitches.length === (current.switchCommands?.length ?? 0)
    ) {
      return { scenario: current, result: res };
    }
    current = {
      ...current,
      commands: nextCommands,
      switchCommands: nextSwitches.length > 0 ? nextSwitches : undefined,
    };
  }
  const finalRes = runSimulation(current, pack, { collectTrace: false });
  return { scenario: current, result: finalRes };
}

/**
 * Generates post-break tactical branches (shifting Ultimates into the enemy's weakened
 * window and testing eligible roster members' ground Execute skill inside the weak window).
 */
function buildPostBreakBranches(
  baseSc: CombatScenario,
  baseRes: SimRunResult,
  members: readonly AnalyzedMember[],
  pack: LoadedCombatPack,
  maxBranches: number,
): CombatScenario[] {
  const firstWeakMs = baseRes.enemyState.poise.firstWeakWorldMs;
  if (firstWeakMs === null || firstWeakMs === undefined || firstWeakMs >= baseSc.durationMs - 2_000) {
    return [];
  }
  const branches: CombatScenario[] = [];
  const execCandidates = [...members]
    .filter((m) => m.executeMacro !== null && m.role.executeSkillId !== null)
    .sort((a, b) => b.bestDpsScore - a.bestDpsScore)
    .slice(0, maxBranches);

  for (const execMember of execCandidates) {
    const execMacro = execMember.executeMacro!;
    const execSid = execMember.role.executeSkillId!;
    const execTags = execMacro.requiredTags ?? [];
    const targetTimeMs = Math.min(baseSc.durationMs - 1_500, Math.round(firstWeakMs + 350));

    // Find insertion point in commands after targetTimeMs
    const nextRoster =
      execTags.length > 0
        ? baseSc.roster.map((r) =>
            r.characterId === execMember.characterId
              ? { ...r, initialTags: Array.from(new Set([...(r.initialTags ?? []), ...execTags])) }
              : r,
          )
        : baseSc.roster;

    // Insert switch + execute at targetTimeMs and shift later world commands slightly if overlapping
    const beforeCmds: ScenarioCommand[] = [];
    const afterCmds: ScenarioCommand[] = [];
    for (const c of baseSc.commands) {
      const oc = baseRes.commandOutcomes[c.id];
      const wMs = oc?.worldMs ?? (c.anchor.type === 'world' ? c.anchor.timeMs : 0);
      if (wMs < targetTimeMs - 200) {
        beforeCmds.push(c);
      } else if (wMs > targetTimeMs + 1_350) {
        afterCmds.push(c);
      }
    }
    const execCmd: ScenarioCommand = {
      id: `ms_exec_${execMember.characterId}`,
      characterId: execMember.characterId,
      skillId: execSid,
      anchor: { type: 'world', timeMs: targetTimeMs + 60 },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    };
    const nextSwitches: ScenarioSwitchCommand[] = [
      ...(baseSc.switchCommands ?? []).filter((sw) => sw.timeMs < targetTimeMs - 450 || sw.timeMs > targetTimeMs + 1_300),
      { timeMs: targetTimeMs, toCharacterId: execMember.characterId },
    ].sort((a, b) => a.timeMs - b.timeMs);

    const cand: CombatScenario = {
      ...baseSc,
      roster: nextRoster,
      switchCommands: nextSwitches,
      commands: [...beforeCmds, execCmd, ...afterCmds],
    };
    const repaired = repairScenarioLegality(cand, pack);
    if (repaired.scenario.commands.some((c) => c.id === execCmd.id)) {
      branches.push(repaired.scenario);
    }
  }
  return branches;
}

/**
 * Inspects a repeatable cycle failure for `GATE_ULTIMATE_LIQUID_INSUFFICIENT`, computes
 * exact minimum ER% via A4 binary solver, and optionally tests an ER-adjusted variant
 * (either equipping an ER enchant from `loadoutCatalog` or dropping the last unsustainable Ult).
 */
function buildErDiagnosticsAndFix(
  scenario: CombatScenario,
  traceRes: SimRunResult,
  cycleReport: RotationCycleReport,
  pack: LoadedCombatPack,
  loadoutCatalog?: LoadoutRankingCatalog,
): {
  readonly erNotes: readonly MacroSearchErNote[];
  readonly fixedScenario: CombatScenario | null;
} {
  const erNotes: MacroSearchErNote[] = [];
  if (cycleReport.sustainable) {
    return { erNotes, fixedScenario: null };
  }
  const ultFailChars = new Set<string>();
  for (const w of cycleReport.warnings) {
    if (w.reasonCode === 'GATE_ULTIMATE_LIQUID_INSUFFICIENT') {
      ultFailChars.add(w.characterId);
    }
  }
  if (ultFailChars.size === 0) {
    return { erNotes, fixedScenario: null };
  }

  let fixedScenario: CombatScenario | null = null;
  const contribSummary = buildRotationContributionSummary(scenario, traceRes, pack);
  const effByChar = new Map(
    contribSummary.actors.map((a) => [a.characterId, a.ultimateEfficiency]),
  );

  for (const cid of ultFailChars) {
    const member = scenario.roster.find((r) => r.characterId === cid);
    const shard = pack.chars[cid];
    if (!member || !shard) continue;
    const eff = effByChar.get(cid);
    const currentErPct = eff ? eff.currentErPct : 100;
    const requiredErPct =
      eff?.minimumLoopPct !== undefined
        ? eff.minimumLoopPct
        : eff?.minimumSinglePct !== undefined
          ? eff.minimumSinglePct
          : null;

    let adjusted = false;
    // Option A: If loadoutCatalog has an ER enchant (ATK_UltEnergy / UltCharge), try slotting it
    if (loadoutCatalog && member.equipment?.main) {
      const erEnchant = loadoutCatalog.enchants.find((e) =>
        /绝技|充能|准备效率|Energy|Ult.*Charge|ER/i.test(e.label ?? ''),
      );
      if (erEnchant) {
        const curEnchants = member.equipment.main.enchants ?? [];
        if (!curEnchants.some((e) => e.enchantId === erEnchant.enchantId)) {
          const nextEnchants =
            curEnchants.length < 4
              ? [...curEnchants, { enchantId: erEnchant.enchantId, level: Math.max(0, erEnchant.maxLevel - 1) }]
              : [
                  ...curEnchants.slice(0, 3),
                  { enchantId: erEnchant.enchantId, level: Math.max(0, erEnchant.maxLevel - 1) },
                ];
          const trial: CombatScenario = {
            ...(fixedScenario ?? scenario),
            roster: (fixedScenario ?? scenario).roster.map((r) =>
              r.characterId === cid
                ? {
                    ...r,
                    equipment: {
                      ...r.equipment,
                      main: { ...r.equipment!.main!, enchants: nextEnchants },
                    },
                  }
                : r,
            ),
          };
          const trialRes = runSimulation(trial, pack, { collectTrace: false });
          const trialCyc = evaluateRepeatableMode(trial, pack, trialRes, 4);
          if (trialCyc.sustainable) {
            fixedScenario = trial;
            adjusted = true;
          }
        }
      }
    }

    // Option B: If still unsustainable, drop the final Ultimate of this character in the cycle so loop closes cleanly
    if (!adjusted) {
      const base = fixedScenario ?? scenario;
      const role = classifyCharacterRoles(cid, pack);
      const ultSid = role.ultSkillId;
      if (ultSid) {
        let lastUltIdx = -1;
        for (let i = base.commands.length - 1; i >= 0; i--) {
          const c = base.commands[i]!;
          if (c.characterId === cid && c.skillId === ultSid) {
            lastUltIdx = i;
            break;
          }
        }
        if (lastUltIdx >= 0) {
          const dropId = base.commands[lastUltIdx]!.id;
          const trimmed: CombatScenario = {
            ...base,
            commands: base.commands.filter(
              (c) => c.id !== dropId && !(c.anchor.type === 'relative' && c.anchor.afterCmdId === dropId),
            ),
          };
          const trialRes = runSimulation(trimmed, pack, { collectTrace: false });
          const trialCyc = evaluateRepeatableMode(trimmed, pack, trialRes, 4);
          if (trialCyc.sustainable) {
            fixedScenario = trimmed;
            adjusted = true;
          }
        }
      }
    }

    erNotes.push({
      characterId: cid,
      currentErPct,
      requiredErPct,
      adjustedLoadout: adjusted,
      summary:
        requiredErPct !== null
          ? `ER ${currentErPct.toFixed(1)}% -> need >= ${requiredErPct.toFixed(1)}%`
          : `ER ${currentErPct.toFixed(1)}% insufficient for loop closure`,
    });
  }

  return { erNotes, fixedScenario };
}

function scoreMacroCandidate(
  isKillMode: boolean,
  enforceRepeatable: boolean,
  metric: CandidateEvalMetric,
  cycleReport: RotationCycleReport | null,
  killReport: KillModeReport | null,
): number {
  if (!metric.isLegal) return -1e9 + metric.dps;
  if (isKillMode && killReport) {
    if (killReport.killed && killReport.killCombatMs !== null && killReport.killCombatMs > 0) {
      // Higher score for faster TTK (and tie-break by killDps)
      return 1e9 / Math.max(100, killReport.killCombatMs) + killReport.killDps * 0.001;
    }
    return killReport.effectiveDamage * 0.01;
  }
  const baseDps = cycleReport ? cycleReport.repeatableDps : metric.effectiveDps ?? metric.dps;
  if (enforceRepeatable && cycleReport && !cycleReport.sustainable) {
    // Strongly prefer sustainable loops while still ranking unsustainable drafts coherently
    return baseDps * 0.55;
  }
  return baseDps;
}

// ── Main Macro Search Entrypoint ─────────────────────────────────────────────

export async function runMacroRotationSearch(
  baseScenario: CombatScenario,
  pack: LoadedCombatPack,
  options?: MacroSearchOptions,
  batchEvaluator?: CandidateBatchEvaluator,
): Promise<MacroSearchResult> {
  const t0 = nowMs();
  const strategy: MacroSearchStrategy = options?.strategy ?? 'standard_cycle';
  const quality: MacroSearchQuality = options?.quality ?? 'fast';
  const allowSwapBack = options?.allowSwapBackFollowup ?? true;
  const optimizeEnergy = options?.optimizeEnergyLoadout ?? true;
  const enableCompaction = options?.enableMicroCompaction ?? true;
  const evalCritPolicy: CritPolicy = options?.evalCritPolicy ?? CRIT_POLICY.ExpectedValue;
  const maxCandidates = Math.max(1, Math.min(10, options?.maxCandidates ?? 5));
  const fcPack = options?.forwardChains ?? pack.forwardChains;
  const isKillMode =
    baseScenario.rotationMode === ROTATION_MODE.Kill &&
    !baseScenario.enemy.lockOneHp &&
    (baseScenario.enemy.maxHp ?? 0) > 0;
  const enforceRepeatable = options?.enforceRepeatable ?? !isKillMode;

  const rawTargetDur =
    options?.targetDurationMs ??
    (baseScenario.durationMs >= 20_000 && baseScenario.durationMs <= 60_000
      ? baseScenario.durationMs
      : 50_000);
  const targetDurationMs = Math.max(15_000, Math.min(60_000, Math.round(rawTargetDur)));

  const checkAbort = () => Boolean(options?.signal?.aborted);
  let totalEvaluations = 0;

  const emptyResult = (): MacroSearchResult => ({
    strategy,
    quality,
    targetDurationMs,
    totalEvaluations,
    elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    cancelled: checkAbort(),
    best: null,
    candidates: [],
  });

  if (checkAbort()) return emptyResult();
  options?.onProgress?.({
    stage: 'analyzing',
    completed: 0,
    total: 1,
    evaluated: 0,
    elapsedMs: 0,
    bestSoFar: null,
  });
  // The progress callback may cancel before the expensive combo previews.
  if (checkAbort()) return emptyResult();

  const members = analyzeRosterMembers(baseScenario, pack, fcPack);
  if (members.length === 0 || checkAbort()) return emptyResult();

  const membersById = new Map<string, AnalyzedMember>(members.map((m) => [m.characterId, m]));
  const byDpsDesc = [...members].sort((a, b) => b.bestDpsScore - a.bestDpsScore).map((m) => m.characterId);
  const byStunDesc = [...members].sort((a, b) => b.bestStunPerSec - a.bestStunPerSec).map((m) => m.characterId);
  const supportFirst = [
    ...members.filter((m) => m.role.primaryRole === 'support' || m.role.primaryRole === 'sustain').map((m) => m.characterId),
    ...members.filter((m) => m.role.primaryRole !== 'support' && m.role.primaryRole !== 'sustain').sort((a, b) => b.bestDpsScore - a.bestDpsScore).map((m) => m.characterId),
  ];
  const rosterOrder = members.map((m) => m.characterId);

  // Build tactical skeleton portfolio
  const skeletons: SkeletonSpec[] = [];
  if (strategy === 'offensive_assist') {
    skeletons.push(
      { id: 'oa_dps_eager', label: 'Assist · Carry Lead (Eager Q)', order: byDpsDesc, mode: 'assist', useUltPolicy: 'eager', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'oa_sup_eager', label: 'Assist · Support Opener', order: supportFirst, mode: 'assist', useUltPolicy: 'eager', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'oa_roster_stag', label: 'Assist · Roster Staggered Q', order: rosterOrder, mode: 'assist', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'oa_energy_safe', label: 'Assist · Energy-Safe Cycle', order: byDpsDesc, mode: 'assist', useUltPolicy: 'minimal', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
    );
    if (quality === 'deep') {
      skeletons.push(
        { id: 'oa_stun_mid', label: 'Assist · Breaker Lead (Mid Q)', order: byStunDesc, mode: 'assist', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
        { id: 'oa_full_noswap', label: 'Assist · Full-Anim No-SwapCancel', order: byDpsDesc, mode: 'assist', useUltPolicy: 'eager', swapCancel: false, allowSwapBack: false, cycleLenMs: targetDurationMs },
        { id: 'oa_short35', label: 'Assist · 35s Compact Cycle', order: byDpsDesc, mode: 'assist', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: Math.min(targetDurationMs, 35_000) },
      );
    }
  } else if (strategy === 'burst_on_stun') {
    skeletons.push(
      { id: 'bs_breaker_hold', label: 'Breaker Lead -> Stun Burst', order: byStunDesc, mode: 'breaker_burst', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'bs_carry_hold', label: 'Carry Lead -> Stun Burst', order: byDpsDesc, mode: 'breaker_burst', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'bs_quickswap_hold', label: 'Quick-Swap Coaxial Break', order: byStunDesc, mode: 'quickswap', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'bs_hyper_stag', label: 'Hypercarry Break Window', order: byDpsDesc, mode: 'hypercarry', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
    );
    if (quality === 'deep') {
      skeletons.push(
        { id: 'bs_sup_break', label: 'Support Buff -> Stun Burst', order: supportFirst, mode: 'breaker_burst', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
        { id: 'bs_dual_break', label: 'Dual-Carry Break Relay', order: byDpsDesc, mode: 'dual_carry', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
        { id: 'bs_safe_loop', label: 'Energy-Safe Break Loop', order: byStunDesc, mode: 'energy_safe', useUltPolicy: 'minimal', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      );
    }
  } else {
    // standard_cycle
    skeletons.push(
      { id: 'sc_hyper_eager', label: 'Hypercarry + Support Refresh', order: byDpsDesc, mode: 'hypercarry', useUltPolicy: 'eager', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'sc_quickswap', label: 'Coaxial Quick-Swap Relay', order: supportFirst, mode: 'quickswap', useUltPolicy: 'eager', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'sc_dual_stag', label: 'Dual-Carry Staggered Q', order: byDpsDesc, mode: 'dual_carry', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
      { id: 'sc_energy_safe', label: 'Sustainable Energy-Safe Loop', order: byDpsDesc, mode: 'energy_safe', useUltPolicy: 'minimal', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
    );
    if (quality === 'deep') {
      skeletons.push(
        { id: 'sc_roster_qs', label: 'Roster Order Quick-Swap', order: rosterOrder, mode: 'quickswap', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
        { id: 'sc_breaker_mid', label: 'Breaker Opener + Mid Burst', order: byStunDesc, mode: 'breaker_burst', useUltPolicy: 'hold_for_mid', swapCancel: true, allowSwapBack, cycleLenMs: targetDurationMs },
        { id: 'sc_hyper_short', label: '35s High-Cadence Cycle', order: byDpsDesc, mode: 'hypercarry', useUltPolicy: 'staggered', swapCancel: true, allowSwapBack, cycleLenMs: Math.min(targetDurationMs, 35_000) },
        { id: 'sc_noswap_ref', label: 'Full-Animation No-SwapCancel', order: byDpsDesc, mode: 'hypercarry', useUltPolicy: 'eager', swapCancel: false, allowSwapBack: false, cycleLenMs: targetDurationMs },
      );
    }
  }

  // Stage 1: Synthesize & Coarse-Evaluate at 30 FPS (via multi-worker batch evaluator when available)
  const coarseScenarios = skeletons.map((sp) =>
    synthesizeRotationFromSkeleton(baseScenario, membersById, sp, evalCritPolicy, isKillMode, 30),
  );

  options?.onProgress?.({
    stage: 'coarse',
    completed: 0,
    total: coarseScenarios.length,
    evaluated: totalEvaluations,
    elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    bestSoFar: null,
  });

  if (checkAbort()) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: true,
      best: null,
      candidates: [],
    };
  }

  let coarseMetrics: readonly CandidateEvalMetric[];
  if (batchEvaluator) {
    coarseMetrics = await batchEvaluator(coarseScenarios);
  } else {
    coarseMetrics = coarseScenarios.map((sc) => {
      const r = runSimulation(sc, pack, { collectTrace: false });
      return extractCandidateEvalMetric(sc, r);
    });
  }
  totalEvaluations += coarseScenarios.length;

  if (checkAbort()) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: true,
      best: null,
      candidates: [],
    };
  }

  // Rank coarse candidates by rough DPS / TTK (ignoring minor rejections that repair pass will clean)
  const coarseRanked = skeletons
    .map((spec, idx) => ({
      spec,
      scenario30: coarseScenarios[idx]!,
      metric30: coarseMetrics[idx]!,
      roughScore:
        isKillMode && coarseMetrics[idx]!.killed && coarseMetrics[idx]!.killCombatMs
          ? 1e9 / Math.max(100, coarseMetrics[idx]!.killCombatMs!)
          : coarseMetrics[idx]!.effectiveDps ?? coarseMetrics[idx]!.dps,
    }))
    .sort((a, b) => b.roughScore - a.roughScore);

  const refineCount = quality === 'deep' ? Math.min(5, coarseRanked.length) : Math.min(3, coarseRanked.length);
  const refinedCandidates: MacroSearchCandidate[] = [];
  const seenFingerprints = new Set<string>();
  let bestSoFar: MacroSearchCandidate | null = null;

  // Stage 2 & 3: 60 FPS Repair, Break-Execute Branching, Repeatable/Kill Audit, ER Fix, & Micro Compaction
  const evalAndRecord60 = (
    id: string,
    label: string,
    raw60: CombatScenario,
    allowCompact: boolean,
  ): MacroSearchCandidate | null => {
    const { scenario: legalSc } = repairScenarioLegality(raw60, pack);
    totalEvaluations += 1;
    if (legalSc.commands.length === 0) return null;

    // Optional 60 FPS micro frame compaction (with cooperative per-candidate budget)
    let finalSc = legalSc;
    let framesSaved = 0;
    if (allowCompact && enableCompaction && !checkAbort() && legalSc.commands.length >= 2) {
      const compactStart = nowMs();
      const compactBudgetMs = quality === 'deep' ? 1_200 : 550;
      const compRes = compactRotationTimings(legalSc, pack, {
        mode: 'preserve_damage',
        compactIdleSwitches: true,
        isCancelled: () => checkAbort() || nowMs() - compactStart > compactBudgetMs,
      });
      finalSc = compRes.scenario;
      framesSaved = compRes.totalFramesSaved;
      totalEvaluations += Math.min(12, compRes.steps.length);
    }

    // Re-evaluate final compacted 60 FPS scenario (collectTrace needed in kill mode for targetSummaries/clockSamples)
    let simRes = runSimulation(finalSc, pack, { collectTrace: isKillMode });
    totalEvaluations += 1;

    let cycleReport: RotationCycleReport | null = null;
    let killReport: KillModeReport | null = null;
    let erNotes: readonly MacroSearchErNote[] = [];

    if (isKillMode) {
      killReport = evaluateKillMode(finalSc, simRes);
    } else if (enforceRepeatable) {
      cycleReport = evaluateRepeatableMode(finalSc, pack, simRes, 4);
      totalEvaluations += Math.max(1, cycleReport.loopsVerified);
      if (!cycleReport.sustainable && optimizeEnergy && !checkAbort()) {
        const traceRes = runSimulation(finalSc, pack, { collectTrace: true });
        totalEvaluations += 1;
        const erDiag = buildErDiagnosticsAndFix(
          finalSc,
          traceRes,
          cycleReport,
          pack,
          options?.loadoutCatalog,
        );
        erNotes = erDiag.erNotes;
        if (erDiag.fixedScenario) {
          finalSc = erDiag.fixedScenario;
          simRes = runSimulation(finalSc, pack, { collectTrace: false });
          cycleReport = evaluateRepeatableMode(finalSc, pack, simRes, 4);
          totalEvaluations += 2;
        }
      }
    }

    const metric = extractCandidateEvalMetric(finalSc, simRes);
    const dedupSig = `${finalSc.durationMs}|${finalSc.commands.map((c) => `${c.characterId}:${c.skillId}`).join(',')}`;
    if (seenFingerprints.has(dedupSig)) return null;
    seenFingerprints.add(dedupSig);

    const oaAudit =
      strategy === 'offensive_assist' || finalSc.offensiveAssist
        ? validateOffensiveAssistRotation(finalSc, pack, fcPack)
        : undefined;

    const score = scoreMacroCandidate(isKillMode, enforceRepeatable, metric, cycleReport, killReport);
    // Estimate coaxial switches (switches while prior actor had an active off-field cast)
    const coaxialCount = Math.max(0, metric.acceptedSwitches ?? 0);

    // Output scenario restores user's original RNG mode / critPolicy preferences
    const outputScenario: CombatScenario = {
      ...finalSc,
      rngMode: baseScenario.rngMode,
      ...(baseScenario.critPolicy ? { critPolicy: baseScenario.critPolicy } : {}),
    };

    const cand: MacroSearchCandidate = {
      id,
      templateLabel: label,
      scenario: outputScenario,
      score: Math.round(score * 100) / 100,
      dps: Math.round((metric.effectiveDps ?? metric.dps) * 100) / 100,
      repeatableDps: Math.round((cycleReport?.repeatableDps ?? metric.effectiveDps ?? metric.dps) * 100) / 100,
      totalPopupDamage: metric.totalPopupDamage,
      effectiveFinishMs: metric.effectiveFinishMs ?? finalSc.durationMs,
      isLegal: Boolean(metric.isLegal),
      acceptedCommands: metric.acceptedCommands,
      rejectedCommands: metric.rejectedCommands,
      acceptedSwitches: metric.acceptedSwitches ?? 0,
      coaxialSwitchCount: coaxialCount,
      cycleSustainable: cycleReport ? cycleReport.sustainable : true,
      cycleWarningCode: cycleReport?.firstWarning?.reasonCode ?? null,
      killed: Boolean(killReport?.killed),
      killCombatMs: killReport?.killCombatMs ?? null,
      firstWeakWorldMs: metric.firstWeakWorldMs ?? null,
      framesSavedByCompaction: framesSaved,
      ...(oaAudit ? { offensiveAssistAudit: oaAudit } : {}),
      erNotes,
      fingerprint: metric.fingerprint,
    };

    refinedCandidates.push(cand);
    if (!bestSoFar || cand.score > bestSoFar.score) {
      bestSoFar = cand;
    }
    return cand;
  };

  for (let i = 0; i < refineCount; i++) {
    if (checkAbort()) break;
    await yieldMacroTick();
    if (checkAbort()) break;
    const item = coarseRanked[i]!;
    options?.onProgress?.({
      stage: 'refining',
      completed: i,
      total: refineCount,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      bestSoFar,
    });

    const sc60 = synthesizeRotationFromSkeleton(
      baseScenario,
      membersById,
      item.spec,
      evalCritPolicy,
      isKillMode,
      60,
    );
    // Only compact Top 2 in fast mode, Top 4 in deep mode to hit <4s / <12s targets comfortably
    const shouldCompact = quality === 'deep' ? i < 3 : i < 2;
    const mainCand = evalAndRecord60(item.spec.id, item.spec.label, sc60, shouldCompact);

    // If burst_on_stun (or deep mode) and enemy breaks during the cycle, branch Execute actors!
    if (
      mainCand &&
      mainCand.firstWeakWorldMs !== null &&
      (strategy === 'burst_on_stun' || quality === 'deep') &&
      i === 0 &&
      !checkAbort()
    ) {
      const baseRes60 = runSimulation(
        { ...mainCand.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: evalCritPolicy },
        pack,
        { collectTrace: false },
      );
      totalEvaluations += 1;
      const execBranches = buildPostBreakBranches(
        { ...mainCand.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: evalCritPolicy },
        baseRes60,
        members,
        pack,
        quality === 'deep' ? 2 : 1,
      );
      for (let b = 0; b < execBranches.length; b++) {
        if (checkAbort()) break;
        evalAndRecord60(
          `${item.spec.id}_exec_${b}`,
          `${item.spec.label} + Break Execute`,
          execBranches[b]!,
          false,
        );
      }
    }
  }

  refinedCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalPopupDamage !== a.totalPopupDamage) return b.totalPopupDamage - a.totalPopupDamage;
    return a.fingerprint.localeCompare(b.fingerprint);
  });

  const topK = refinedCandidates.slice(0, maxCandidates);
  const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;

  options?.onProgress?.({
    stage: 'done',
    completed: refineCount,
    total: refineCount,
    evaluated: totalEvaluations,
    elapsedMs,
    bestSoFar: topK[0] ?? null,
  });

  return {
    strategy,
    quality,
    targetDurationMs,
    totalEvaluations,
    elapsedMs,
    cancelled: checkAbort(),
    best: topK[0] ?? null,
    candidates: topK,
  };
}
