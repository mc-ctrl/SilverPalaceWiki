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

import { omitCommands, planRotationTrials, type RotationEdit } from './rotation-tactics.ts';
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
  getCharacterComboMacrosAsync,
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
  compactInSlices,
  extractCandidateEvalMetric,
  yieldEventLoopSlice,
  type CandidateBatchEvaluator,
  type CandidateEvalMetric,
} from './optimizer.ts';
import {
  evaluateKillMode,
  evaluateRepeatableModeAsync,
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
  readonly edit?: RotationEdit;
  readonly trimmedUltimates?: number;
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

export interface PreparedMacroSkeleton {
  readonly id: string;
  readonly label: string;
  readonly scenario60: CombatScenario;
}

export interface PreparedExecMemberHint {
  readonly characterId: string;
  readonly executeSkillId: string;
  readonly requiredTags?: readonly number[];
  readonly bestDpsScore: number;
}

export interface MacroSearchRefineTask {
  readonly indices: readonly number[];
  readonly coarseMetrics: readonly CandidateEvalMetric[];
  readonly rawPerIndex?: boolean;
  readonly preparedSkeletons?: readonly PreparedMacroSkeleton[];
  readonly preparedExecHints?: readonly PreparedExecMemberHint[];
}

export interface MacroSearchRawOutcome {
  readonly refineIndex: number;
  readonly subOrder: number;
  readonly label: string;
  readonly illegalEmpty?: boolean;
  readonly dedupSig?: string;
  readonly candidate?: MacroSearchCandidate;
  readonly failures: readonly { readonly code: MacroSearchFailureCode; readonly detail: string }[];
}

export interface MacroSearchOptions {
  /** Internal browser pool scheduling. All workers rank the same coarse metrics. */
  readonly prepareOnly?: boolean;
  /** C3 compares equipment on fixed timelines in its own refinement pass. */
  readonly rosterProbe?: boolean;
  readonly partition?: { index: number; count: number; metrics: readonly CandidateEvalMetric[] };
  readonly refineTask?: MacroSearchRefineTask;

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

export type MacroSearchFailureCode =
  | 'EMPTY_ROSTER'
  | 'KILL_BLOCKED_BY_LOCK_ONE_HP'
  | 'INVALID_KILL_TARGET_HP'
  | 'ILLEGAL_ROTATION'
  | 'CYCLE_UNSUSTAINABLE'
  | 'TARGET_NOT_KILLED'
  | 'OFFENSIVE_ASSIST_NON_COMPLIANT'
  | 'CANCELLED';

export interface MacroSearchFailureReason {
  readonly code: MacroSearchFailureCode;
  readonly count: number;
  readonly detail: string;
  readonly sampleTemplateLabel?: string;
}

export interface MacroDraft {
  readonly candidate: MacroSearchCandidate;
  readonly failures: MacroSearchRawOutcome['failures'];
}

export interface MacroSearchResult {
  readonly drafts?: readonly MacroDraft[];
  readonly prepared?: readonly CombatScenario[];
  readonly preparedSkeletons?: readonly PreparedMacroSkeleton[];
  readonly preparedExecHints?: readonly PreparedExecMemberHint[];
  readonly refineCount?: number;
  readonly rawOutcomes?: readonly MacroSearchRawOutcome[];
  readonly strategy: MacroSearchStrategy;
  readonly quality: MacroSearchQuality;
  readonly targetDurationMs: number;
  readonly totalEvaluations: number;
  readonly elapsedMs: number;
  readonly cancelled: boolean;
  readonly best: MacroSearchCandidate | null;
  readonly candidates: readonly MacroSearchCandidate[];
  readonly rejectedDraftCount: number;
  readonly failureReasons: readonly MacroSearchFailureReason[];
}

/**
 * Deterministically merges raw per-index refinement outcomes in strict
 * `(refineIndex, subOrder)` order so W=1 / W=2 / W=4 deduplication, ranking,
 * rejected counts, and failure reasons are 100% identical.
 */
export function mergeMacroSearchRawOutcomes(
  rawOutcomes: readonly MacroSearchRawOutcome[],
  maxCandidates: number,
): {
  readonly best: MacroSearchCandidate | null;
  readonly candidates: readonly MacroSearchCandidate[];
  readonly drafts: readonly MacroDraft[];
  readonly rejectedDraftCount: number;
  readonly failureReasons: readonly MacroSearchFailureReason[];
} {
  const ordered = [...rawOutcomes].sort(
    (a, b) => a.refineIndex - b.refineIndex || a.subOrder - b.subOrder,
  );
  const refinedCandidates: MacroSearchCandidate[] = [];
  const drafts: MacroDraft[] = [];
  const seenFingerprints = new Set<string>();
  let rejectedDraftCount = 0;
  const failureMap = new Map<
    MacroSearchFailureCode,
    { count: number; detail: string; sampleTemplateLabel?: string }
  >();
  const recordFailure = (code: MacroSearchFailureCode, detail: string, label?: string) => {
    const prev = failureMap.get(code);
    if (prev) {
      prev.count += 1;
    } else {
      failureMap.set(code, { count: 1, detail, sampleTemplateLabel: label });
    }
  };

  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i]!;
    if (item.illegalEmpty) {
      rejectedDraftCount += 1;
      for (const f of item.failures) {
        recordFailure(f.code, f.detail, item.label);
      }
      continue;
    }
    if (item.dedupSig) {
      if (seenFingerprints.has(item.dedupSig)) continue;
      seenFingerprints.add(item.dedupSig);
    }
    if (item.failures.length > 0) {
      if (item.candidate?.isLegal && item.candidate.acceptedCommands > 0) {
        drafts.push({ candidate: item.candidate, failures: item.failures });
      }
      rejectedDraftCount += 1;
      for (const f of item.failures) {
        recordFailure(f.code, f.detail, item.label);
      }
      continue;
    }
    if (item.candidate) {
      refinedCandidates.push(item.candidate);
    }
  }

  refinedCandidates.sort(compareMacroCandidates);
  const topK = refinedCandidates.slice(0, Math.max(1, Math.min(10, maxCandidates)));
  const failureReasons: MacroSearchFailureReason[] = Array.from(failureMap.entries())
    .map(([code, info]) => ({
      code,
      count: info.count,
      detail: info.detail,
      ...(info.sampleTemplateLabel ? { sampleTemplateLabel: info.sampleTemplateLabel } : {}),
    }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  return {
    best: topK[0] ?? null,
    candidates: topK,
    drafts: drafts.sort((a,b) => compareMacroCandidates(a.candidate, b.candidate)).slice(0, 3),
    rejectedDraftCount,
    failureReasons,
  };
}

export function compareMacroCandidates(
  a: MacroSearchCandidate,
  b: MacroSearchCandidate,
): number {
  if (a.killed && b.killed && a.killCombatMs != null && b.killCombatMs != null && a.killCombatMs !== b.killCombatMs)
    return a.killCombatMs - b.killCombatMs;
  if (b.score !== a.score) return b.score - a.score;
  if (b.totalPopupDamage !== a.totalPopupDamage) return b.totalPopupDamage - a.totalPopupDamage;
  const fp = a.fingerprint.localeCompare(b.fingerprint);
  if (fp !== 0) return fp;
  return a.id.localeCompare(b.id);
}

export function evaluateMacroCandidateEligibility(
  cand: MacroSearchCandidate,
  opts: {
    readonly isKillMode: boolean;
    readonly enforceRepeatable: boolean;
    readonly requireOffensiveAssist: boolean;
  },
): readonly { readonly code: MacroSearchFailureCode; readonly detail: string }[] {
  const failures: { readonly code: MacroSearchFailureCode; readonly detail: string }[] = [];
  if (!cand.isLegal || cand.rejectedCommands > 0 || cand.acceptedCommands <= 0) {
    failures.push({
      code: 'ILLEGAL_ROTATION',
      detail: `Illegal rotation (accepted=${cand.acceptedCommands}, rejected=${cand.rejectedCommands})`,
    });
  }
  if (opts.enforceRepeatable && !cand.cycleSustainable) {
    failures.push({
      code: 'CYCLE_UNSUSTAINABLE',
      detail: cand.cycleWarningCode
        ? `Unsustainable repeatable cycle (${cand.cycleWarningCode})`
        : 'Unsustainable repeatable cycle',
    });
  }
  if (opts.isKillMode && (!cand.killed || cand.killCombatMs === null)) {
    failures.push({
      code: 'TARGET_NOT_KILLED',
      detail: `Target not killed within ${(cand.scenario.durationMs / 1000).toFixed(1)}s`,
    });
  }
  if (opts.requireOffensiveAssist && cand.offensiveAssistAudit?.compliant !== true) {
    failures.push({
      code: 'OFFENSIVE_ASSIST_NON_COMPLIANT',
      detail: cand.offensiveAssistAudit?.firstMismatch
        ? `Offensive assist mismatch at ${cand.offensiveAssistAudit.firstMismatch.commandId}`
        : 'Offensive assist forward-chain audit failed',
    });
  }
  return failures;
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
  return yieldEventLoopSlice();
}

async function analyzeRosterMembersAsync(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  forwardChains: CombatForwardChainsPack | undefined,
  checkAbort: () => boolean,
): Promise<AnalyzedMember[]> {
  const out: AnalyzedMember[] = [];
  let sliceT0 = nowMs();
  for (const loadout of scenario.roster) {
    if (checkAbort()) return [];
    const cid = loadout.characterId;
    const shard = pack.chars[cid];
    if (!shard) continue;
    const role = classifyCharacterRoles(cid, pack);
    const macros = await getCharacterComboMacrosAsync(cid, pack, forwardChains, checkAbort);
    if (checkAbort()) return [];
    sliceT0 = nowMs();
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
      if (checkAbort()) return [];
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
      if (nowMs() - sliceT0 >= 2) {
        await yieldMacroTick();
        sliceT0 = nowMs();
        if (checkAbort()) return [];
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
async function repairScenarioLegalityAsync(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  checkAbort: () => boolean,
  countEvaluation: () => void,
): Promise<{ readonly scenario: CombatScenario; readonly result: SimRunResult | null; readonly cancelled: boolean }> {
  let current = scenario;
  for (let pass = 0; pass < 4; pass++) {
    if (checkAbort()) return { scenario: current, result: null, cancelled: true };
    countEvaluation();
    const res = runSimulation(current, pack, { collectTrace: false, skipValidation: pass >= 1 });
    const metric = extractCandidateEvalMetric(current, res);
    if (metric.isLegal) {
      return { scenario: current, result: res, cancelled: false };
    }
    await yieldMacroTick();
    if (checkAbort()) return { scenario: current, result: null, cancelled: true };

    // Only collect trace when a switch was actually rejected so we locate exact rejected switch timestamps
    const rejSwitchTimesMs: number[] = [];
    if ((metric.rejectedSwitches ?? 0) > 0) {
      countEvaluation();
      const tr = runSimulation(current, pack, { collectTrace: true });
      for (const ev of tr.events) {
        if (ev.kind === SIM_EVENT_KIND.SwitchRejected) {
          rejSwitchTimesMs.push(ev.worldMs);
        }
      }
      await yieldMacroTick();
      if (checkAbort()) return { scenario: current, result: null, cancelled: true };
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
      return { scenario: current, result: res, cancelled: false };
    }
    current = {
      ...current,
      commands: nextCommands,
      switchCommands: nextSwitches.length > 0 ? nextSwitches : undefined,
    };
  }
  if (checkAbort()) return { scenario: current, result: null, cancelled: true };
  countEvaluation();
  const finalRes = runSimulation(current, pack, { collectTrace: false });
  return { scenario: current, result: finalRes, cancelled: false };
}

// Use the exported stat key, not translated names (which also match ultimate damage).
export function energyEquipmentTrials(sc: CombatScenario, pack: LoadedCombatPack, cid: string,
  catalog?: LoadoutRankingCatalog): CombatScenario[] {
  const member = sc.roster.find(m => m.characterId === cid);
  const main = member?.equipment?.main;
  const trials: CombatScenario[] = [];
  if (main) {
    for (const def of Object.values(pack.core.equipment?.enchants ?? {})) {
      if (!def.attrs.some(([attr]) => attr === 'Liquid_AbsorbRate')) continue;
      if (catalog && !catalog.enchants.some(e => e.enchantId === def.id)) continue;
      const slots = main.enchants ?? [];
      const existing = slots.findIndex(e => e.enchantId === def.id);
      const indices = existing >= 0 ? [existing] : slots.length < 4 ? [slots.length] : [0,1,2,3];
      for (const index of indices) {
        const level = Math.max(0, def.factors.length - 1);
        if (existing >= 0 && slots[index]!.level >= level) continue;
        const enchants = [...slots];
        enchants[index] = { enchantId: def.id, level };
        trials.push({ ...sc, roster: sc.roster.map(m => m !== member ? m : {
          ...m, equipment: { ...m.equipment, main: { ...main, enchants } },
        }) });
      }
    }
  }
  // Move whole groups so prerequisites, team power and uniqueness are preserved.
  const reactor = sc.reactor;
  if (reactor?.enabled) {
    const equipped = reactor.equippedByCharacter;
    for (const ally of sc.roster) {
      const other = ally.characterId;
      if (other === cid || !equipped[other]?.length) continue;
      trials.push({ ...sc, reactor: { ...reactor, equippedByCharacter: {
        ...equipped, [cid]: equipped[other]!, [other]: equipped[cid] ?? [],
      } } });
    }
  }
  return trials;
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
  const isKillMode = baseScenario.rotationMode === ROTATION_MODE.Kill;
  const enforceRepeatable = options?.enforceRepeatable ?? !isKillMode;
  const requireOffensiveAssist =
    strategy === 'offensive_assist' || Boolean(baseScenario.offensiveAssist);

  const rawTargetDur =
    options?.targetDurationMs ??
    (baseScenario.durationMs >= 20_000 && baseScenario.durationMs <= 60_000
      ? baseScenario.durationMs
      : 50_000);
  const targetDurationMs = Math.max(15_000, Math.min(60_000, Math.round(rawTargetDur)));

  const checkAbort = () => Boolean(options?.signal?.aborted);
  let totalEvaluations = 0;

  const cancelledResult = (): MacroSearchResult => {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: true,
      best: null,
      candidates: [],
      rejectedDraftCount: 0,
      failureReasons: [{ code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' }],
    };
  };

  if (checkAbort()) return cancelledResult();
  options?.onProgress?.({
    stage: 'analyzing',
    completed: 0,
    total: 1,
    evaluated: 0,
    elapsedMs: 0,
    bestSoFar: null,
  });
  if (checkAbort()) return cancelledResult();

  if (isKillMode && baseScenario.enemy.lockOneHp) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: false,
      best: null,
      candidates: [],
      rejectedDraftCount: 0,
      failureReasons: [
        {
          code: 'KILL_BLOCKED_BY_LOCK_ONE_HP',
          count: 1,
          detail: 'Kill mode rejects lockOneHp: disable lockOneHp to solve finite-HP TTK',
        },
      ],
    };
  }

  if (isKillMode && !(typeof baseScenario.enemy.maxHp === 'number' && baseScenario.enemy.maxHp > 0)) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: false,
      best: null,
      candidates: [],
      rejectedDraftCount: 0,
      failureReasons: [
        {
          code: 'INVALID_KILL_TARGET_HP',
          count: 1,
          detail: 'Kill mode requires positive finite enemy maxHp',
        },
      ],
    };
  }

  let preparedSkeletonsList: readonly PreparedMacroSkeleton[];
  let execHintsList: readonly PreparedExecMemberHint[];
  let coarseScenarios: readonly CombatScenario[];
  let targetRefineCount: number;

  if (options?.refineTask?.preparedSkeletons && options.refineTask.preparedSkeletons.length > 0) {
    // Fast worker path: reuse Primary's prepared 60fps skeletons & execute hints (zero redundant macro probing!)
    preparedSkeletonsList = options.refineTask.preparedSkeletons;
    execHintsList = options.refineTask.preparedExecHints ?? [];
    coarseScenarios = [];
    targetRefineCount =
      quality === 'deep'
        ? Math.min(5, preparedSkeletonsList.length)
        : Math.min(3, preparedSkeletonsList.length);
  } else {
    const members = checkAbort()
      ? []
      : await analyzeRosterMembersAsync(baseScenario, pack, fcPack, checkAbort);
    if (members.length === 0 || checkAbort()) {
      const aborted = checkAbort();
      return {
        strategy,
        quality,
        targetDurationMs,
        totalEvaluations,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
        cancelled: aborted,
        best: null,
        candidates: [],
        rejectedDraftCount: 0,
        failureReasons: [
          aborted
            ? { code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' }
            : { code: 'EMPTY_ROSTER', count: 1, detail: 'No eligible roster characters available' },
        ],
      };
    }

    const membersById = new Map<string, AnalyzedMember>(members.map((m) => [m.characterId, m]));
    const cmpCharId = (a: AnalyzedMember, b: AnalyzedMember): number =>
      Number(a.characterId) - Number(b.characterId) || a.characterId.localeCompare(b.characterId);
    const byDpsDesc = [...members]
      .sort((a, b) => b.bestDpsScore - a.bestDpsScore || cmpCharId(a, b))
      .map((m) => m.characterId);
    const byStunDesc = [...members]
      .sort((a, b) => b.bestStunPerSec - a.bestStunPerSec || cmpCharId(a, b))
      .map((m) => m.characterId);
    const supportFirst = [
      ...members
        .filter((m) => m.role.primaryRole === 'support' || m.role.primaryRole === 'sustain')
        .sort(cmpCharId)
        .map((m) => m.characterId),
      ...members
        .filter((m) => m.role.primaryRole !== 'support' && m.role.primaryRole !== 'sustain')
        .sort((a, b) => b.bestDpsScore - a.bestDpsScore || cmpCharId(a, b))
        .map((m) => m.characterId),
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

    // Stage 1: Synthesize 30 FPS coarse + 60 FPS skeleton plans
    coarseScenarios = skeletons.map((sp) =>
      synthesizeRotationFromSkeleton(baseScenario, membersById, sp, evalCritPolicy, isKillMode, 30),
    );
    preparedSkeletonsList = skeletons.map((sp) => ({
      id: sp.id,
      label: sp.label,
      scenario60: synthesizeRotationFromSkeleton(baseScenario, membersById, sp, evalCritPolicy, isKillMode, 60),
    }));
    execHintsList = members
      .filter((m) => m.executeMacro !== null && m.role.executeSkillId !== null)
      .map((m) => ({
        characterId: m.characterId,
        executeSkillId: m.role.executeSkillId!,
        ...(m.executeMacro!.requiredTags ? { requiredTags: m.executeMacro!.requiredTags } : {}),
        bestDpsScore: m.bestDpsScore,
      }));
    targetRefineCount =
      quality === 'deep' ? Math.min(5, coarseScenarios.length) : Math.min(3, coarseScenarios.length);
  }

  if (!options?.refineTask && !options?.partition) {
    options?.onProgress?.({
      stage: 'coarse',
      completed: 0,
      total: coarseScenarios.length,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      bestSoFar: null,
    });
  }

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
      rejectedDraftCount: 0,
      failureReasons: [{ code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' }],
    };
  }

  if (options?.prepareOnly) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: checkAbort(),
      candidates: [],
      best: null,
      prepared: coarseScenarios,
      preparedSkeletons: preparedSkeletonsList,
      preparedExecHints: execHintsList,
      refineCount: targetRefineCount,
      rejectedDraftCount: 0,
      failureReasons: [],
    };
  }

  const externalCoarse = options?.refineTask?.coarseMetrics ?? options?.partition?.metrics;
  let coarseMetrics: readonly CandidateEvalMetric[];
  if (externalCoarse) {
    coarseMetrics = externalCoarse;
  } else if (batchEvaluator) {
    coarseMetrics = await batchEvaluator(coarseScenarios);
  } else {
    const outCoarse: CandidateEvalMetric[] = [];
    let sliceT0 = nowMs();
    for (let cIdx = 0; cIdx < coarseScenarios.length; cIdx++) {
      if (checkAbort()) break;
      const sc = coarseScenarios[cIdx]!;
      const r = runSimulation(sc, pack, { collectTrace: false });
      outCoarse.push(extractCandidateEvalMetric(sc, r));
      options?.onProgress?.({
        stage: 'coarse',
        completed: cIdx + 1,
        total: coarseScenarios.length,
        evaluated: totalEvaluations + cIdx + 1,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
        bestSoFar: null,
      });
      if (cIdx + 1 < coarseScenarios.length && nowMs() - sliceT0 >= 4) {
        await yieldMacroTick();
        sliceT0 = nowMs();
      }
    }
    coarseMetrics = outCoarse;
  }
  if (!externalCoarse) totalEvaluations += coarseMetrics.length;

  if (checkAbort() || coarseMetrics.length < preparedSkeletonsList.length) {
    return {
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: true,
      best: null,
      candidates: [],
      rejectedDraftCount: 0,
      failureReasons: [{ code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' }],
    };
  }

  // Rank coarse candidates by rough DPS / TTK with stable tie-breaking
  const coarseRanked = preparedSkeletonsList
    .map((spec, idx) => ({
      spec,
      metric30: coarseMetrics[idx]!,
      roughScore:
        isKillMode && coarseMetrics[idx]!.killed && coarseMetrics[idx]!.killCombatMs
          ? 1e9 / Math.max(100, coarseMetrics[idx]!.killCombatMs!)
          : coarseMetrics[idx]!.effectiveDps ?? coarseMetrics[idx]!.dps,
    }))
    .sort((a, b) => b.roughScore - a.roughScore || a.spec.id.localeCompare(b.spec.id));

  const refineCount = targetRefineCount;
  const rawPerIndex = Boolean(options?.refineTask?.rawPerIndex);
  const rawOutcomes: MacroSearchRawOutcome[] = [];
  let bestSoFar: MacroSearchCandidate | null = null;
  const seeds = new Map<number, { scenario: CombatScenario; trace: SimRunResult }>();

  // Stage 2 & 3: 60 FPS Repair, Break-Execute Branching, Repeatable/Kill Audit, ER Fix, & Micro Compaction
  const evalAndRecord60 = async (
    refineIndex: number,
    subOrder: number,
    id: string,
    label: string,
    raw60: CombatScenario,
    allowCompact: boolean,
    edit?: RotationEdit,
    insertedId?: string,
  ): Promise<MacroSearchCandidate | null> => {
    if (checkAbort()) return null;
    const repaired = await repairScenarioLegalityAsync(raw60, pack, checkAbort, () => totalEvaluations++);
    if (repaired.cancelled || checkAbort()) return null;
    await yieldMacroTick();
    if (checkAbort()) return null;
    const legalSc = repaired.scenario;
    if (legalSc.commands.length === 0 || (insertedId && !legalSc.commands.some(c => c.id === insertedId))) {
      rawOutcomes.push({
        refineIndex,
        subOrder,
        label,
        illegalEmpty: true,
        failures: [
          {
            code: 'ILLEGAL_ROTATION',
            detail: insertedId ? 'Inserted action failed admission' : 'No legal commands survived legality repair',
          },
        ],
      });
      return null;
    }

    // Optional 60 FPS micro frame compaction (with cooperative per-candidate budget & observable compacting stage)
    let finalSc = legalSc;
    let framesSaved = 0;
    if (allowCompact && enableCompaction && !checkAbort() && legalSc.commands.length >= 2) {
      options?.onProgress?.({
        stage: 'compacting',
        completed: refineIndex,
        total: refineCount,
        evaluated: totalEvaluations,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
        bestSoFar,
      });
      await yieldMacroTick();
      if (checkAbort()) return null;
      let probes = 0;
      const probeLimit = quality === 'deep' ? 100 : 42;
      const compRes = await compactInSlices(legalSc, pack, {
        mode: 'preserve_damage',
        compactIdleSwitches: true,
        isCancelled: () => checkAbort() || ++probes > probeLimit,
      });
      if (checkAbort()) return null;
      finalSc = compRes.scenario;
      framesSaved = compRes.totalFramesSaved;
      totalEvaluations += compRes.evaluationsRun;
    }

    if (checkAbort()) return null;
    // Every scored variant uses the same eight-loop carry and trace as workbench replay.
    const simulate = (sc: CombatScenario) => {
      totalEvaluations++;
      return runSimulation(sc, pack, { collectTrace: true, collectCarryOver: enforceRepeatable });
    };
    const audit = async (sc: CombatScenario, result: SimRunResult) => {
      const cycle = await evaluateRepeatableModeAsync(sc, pack, result, 8, yieldMacroTick, checkAbort);
      totalEvaluations += cycle.loopsVerified - 1;
      return cycle;
    };
    let simRes = simulate(finalSc);
    if (!edit && allowCompact && !options?.rosterProbe) {
      seeds.set(refineIndex, { scenario: finalSc, trace: simRes });
    }
    await yieldMacroTick();
    if (checkAbort()) return null;
    const erNotes: MacroSearchErNote[] = [];
    let trimmedUltimates = 0;
    let cycleReport = enforceRepeatable && !isKillMode ? await audit(finalSc, simRes) : null;
    const killReport = isKillMode ? evaluateKillMode(finalSc, simRes) : null;
    const attempted = new Set<string>();
    while (cycleReport && !cycleReport.sustainable && !checkAbort()) {
      const warnings = cycleReport.warnings.filter(w => w.reasonCode === 'GATE_ULTIMATE_LIQUID_INSUFFICIENT');
      if (!warnings.length) break;
      const chars = [...new Set(warnings.map(w => w.characterId))];
      let replacement: { sc: CombatScenario; sim: SimRunResult; cycle: RotationCycleReport } | null = null;
      if (optimizeEnergy && !edit) {
        const summary = buildRotationContributionSummary(finalSc, simRes, pack);
        for (const cid of chars) {
          if (attempted.has(cid)) continue;
          attempted.add(cid);
          const efficiency = summary.actors.find(a => a.characterId === cid)?.ultimateEfficiency;
          const currentErPct = efficiency?.currentErPct ?? 100;
          const requiredErPct = efficiency?.minimumLoopPct ?? null;
          for (const sc of energyEquipmentTrials(finalSc, pack, cid, options?.loadoutCatalog)) {
            await yieldMacroTick();
            if (checkAbort()) return null;
            const sim = simulate(sc);
            if (!extractCandidateEvalMetric(sc, sim).isLegal) continue;
            const cycle = await audit(sc, sim);
            if (cycle.sustainable && (!replacement || cycle.repeatableDps > replacement.cycle.repeatableDps))
              replacement = { sc, sim, cycle };
          }
          erNotes.push({ characterId: cid, currentErPct, requiredErPct, adjustedLoadout: false,
            summary: 'Insufficient energy on repeat' });
        }
      }
      if (replacement) {
        finalSc = replacement.sc;
        simRes = replacement.sim;
        cycleReport = replacement.cycle;
        for (const [i,note] of erNotes.entries()) {
          const changed = finalSc.roster.find(m => m.characterId === note.characterId) !==
            legalSc.roster.find(m => m.characterId === note.characterId) || finalSc.reactor !== legalSc.reactor;
          if (changed) erNotes[i] = { ...note, adjustedLoadout: true, summary: 'Energy loadout verified' };
        }
        break;
      }
      const trimmed = omitCommands(finalSc, warnings.map(w => w.commandId));
      if (!trimmed.commands.length || trimmed.commands.length === finalSc.commands.length ||
          (insertedId && !trimmed.commands.some(c => c.id === insertedId))) break;
      trimmedUltimates += warnings.length;
      finalSc = trimmed;
      simRes = simulate(finalSc);
      await yieldMacroTick();
      if (checkAbort()) return null;
      cycleReport = await audit(finalSc, simRes);
    }
    if (checkAbort()) return null;
    const metric = extractCandidateEvalMetric(finalSc, simRes);
    const position = new Map(finalSc.commands.map((cmd, index) => [cmd.id, index]));
    const timings = finalSc.commands.map(({ id, anchor, ...cmd }) => ({
      ...cmd, anchor: anchor.type === 'world' ? anchor : { ...anchor, afterCmdId: position.get(anchor.afterCmdId) },
    }));
    const dedupSig = JSON.stringify([finalSc.durationMs, timings, finalSc.switchCommands,
      finalSc.roster, finalSc.reactor]);


    const oaAudit = requireOffensiveAssist
      ? validateOffensiveAssistRotation(finalSc, pack, fcPack)
      : undefined;

    const score = scoreMacroCandidate(isKillMode, enforceRepeatable, metric, cycleReport, killReport);
    const coaxialCount = metric.coaxialSwitchCount ?? simRes.metrics.coaxialSwitchCount ?? 0;

    const cand: MacroSearchCandidate = {
      id,
      templateLabel: label,
      scenario: finalSc,
      ...(edit ? { edit } : {}),
      ...(trimmedUltimates ? { trimmedUltimates } : {}),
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

    const eligibilityFailures = evaluateMacroCandidateEligibility(cand, {
      isKillMode,
      enforceRepeatable,
      requireOffensiveAssist,
    });
    rawOutcomes.push({
      refineIndex,
      subOrder,
      label,
      dedupSig,
      candidate: cand,
      failures: eligibilityFailures,
    });
    if (eligibilityFailures.length === 0) {
      if (!bestSoFar || compareMacroCandidates(cand, bestSoFar) < 0) {
        bestSoFar = cand;
      }
    }
    return cand;
  };

  const targetIndices: number[] = [];
  if (options?.refineTask) {
    for (const idx of options.refineTask.indices) {
      if (idx >= 0 && idx < refineCount) targetIndices.push(idx);
    }
  } else {
    for (let i = 0; i < refineCount; i++) {
      if (options?.partition && i % options.partition.count !== options.partition.index) continue;
      targetIndices.push(i);
    }
  }

  for (let tIdx = 0; tIdx < targetIndices.length; tIdx++) {
    const i = targetIndices[tIdx]!;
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

    const sc60 = item.spec.scenario60;
    // Only compact Top 2 in fast mode, Top 3 in deep mode to hit <4s / <12s targets comfortably
    const shouldCompact = quality === 'deep' ? i < 3 : i < 2;
    const mainCand = await evalAndRecord60(i, 0, item.spec.id, item.spec.label, sc60, shouldCompact);

    if (!mainCand || options?.rosterProbe || !shouldCompact || checkAbort()) continue;
    // Probe the pre-trim timeline too, so moving an energy-starved ultimate can
    // compete with dropping it. All edits re-enter admission and cycle checks.
    const { scenario: seed, trace } = seeds.get(i)!;
    seeds.delete(i);
    const ults = new Map<string, string>();
    for (const member of seed.roster) {
      const sid = classifyCharacterRoles(member.characterId, pack).ultSkillId;
      if (sid) ults.set(member.characterId, sid);
    }
    const hints = [...execHintsList].sort((a,b) => b.bestDpsScore - a.bestDpsScore);
    const trials = planRotationTrials(seed, trace, ults, hints, allowSwapBack, quality === 'deep');
    const edits: MacroSearchCandidate[] = [];
    for (const [j,trial] of trials.entries()) {
      if (checkAbort()) break;
      const id = item.spec.id + '_' + trial.kind + '_' + j;
      const candidate = await evalAndRecord60(i, j + 1, id, item.spec.label, trial.scenario,
        false, trial.kind, trial.insertedId);
      if (candidate && !evaluateMacroCandidateEligibility(candidate,
        { isKillMode, enforceRepeatable, requireOffensiveAssist }).length) edits.push(candidate);
    }
    // Keep the uncompressed version eligible if tightening loses a buff or breaks a loop.
    const leader = edits.sort(compareMacroCandidates)[0];
    if (leader && enableCompaction && !checkAbort() && (quality === 'deep' || i === 0)) {
      await evalAndRecord60(i, trials.length + 1, leader.id + '_compact', leader.templateLabel,
        leader.scenario, true, leader.edit, leader.scenario.commands.find(c => c.id.startsWith('trial_'))?.id);
    }
  }

  const merged = mergeMacroSearchRawOutcomes(rawOutcomes, maxCandidates);
  const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;
  const aborted = checkAbort();
  const failureReasons: MacroSearchFailureReason[] = [...merged.failureReasons];
  if (aborted && !failureReasons.some((f) => f.code === 'CANCELLED')) {
    failureReasons.push({ code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' });
    failureReasons.sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  }

  if (!rawPerIndex) {
    options?.onProgress?.({
      stage: 'done',
      completed: refineCount,
      total: refineCount,
      evaluated: totalEvaluations,
      elapsedMs,
      bestSoFar: merged.best,
    });
  }

  return {
    ...(rawPerIndex ? { rawOutcomes } : {}),
    refineCount,
    strategy,
    quality,
    targetDurationMs,
    totalEvaluations,
    elapsedMs,
    cancelled: aborted,
    best: merged.best,
    candidates: merged.candidates,
    drafts: merged.drafts,
    rejectedDraftCount: merged.rejectedDraftCount,
    failureReasons,
  };
}
