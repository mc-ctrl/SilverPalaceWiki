/**
 * Silver Palace Combat Simulator — Worker Protocol, Transferable Columns & Lazy RingBuffer (P5)
 *
 * Pure zero-DOM erasable TS so both Web Worker and Node 24 tests share the exact
 * binary columnar packing, RingBuffer event detail lookup, and timeline bar extraction.
 */

import type { BuffCoverageEntry } from './buffs.ts';
import {
  RNG_MODE,
  validateManifest,
  validateScenario,
  validateScenarioStructure,
  type AffixIrPack,
  type CharacterCombatShard,
  type CombatCore,
  type CombatForwardChainsPack,
  type CombatManifest,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type RosterLoadout,
  type ValidationIssue,
} from './contracts.ts';
import { CRIT_POLICY } from './damage.ts';
import { SplitMix64 } from './math.ts';
import {
  SIM_EVENT_KIND,
  buildPrecomputedSimOptions,
  diffSimulationRuns,
  runMonteCarloSimulation,
  summarizeBreaks,
  runSimulation,
  type ActionProbeResult,
  type ActorPanelSummary,
  type ClockSamplePoint,
  type CommandOutcome,
  type DamageLedgerEntry,
  type EnemyEffectiveStatsSummary,
  type EnemyStateSummary,
  type GlobalTimeStopSpan,
  type HudKeyframeSnapshot,
  type MonteCarloSummary,
  type PlayerSurvivalSummary,
  type ResourceLedgerEntry,
  type SimEvent,
  type SimEventKind,
  type SimMetrics,
  type SimRunResult,
  type TargetSlotSummary,
  type TraceDiff,
} from './runtime.ts';
import {
  runRotationWithMode,
  type RotationModeReport,
} from './rotation-modes.ts';
import type { ResonanceLedgerSummary } from './resonance.ts';
import type { SummonStatsSummary } from './summons.ts';
import {
  buildRotationContributionSummary,
  type RotationContributionSummary,
} from './analytics.ts';
import {
  buildAbComparisonReport,
  type AbComparisonReport,
} from './ab-comparison.ts';
import {
  compactInSlices,
  extractCandidateEvalMetric,
  extractOptimizerSkillPalette,
  yieldEventLoopSlice,
  type CandidateEvalMetric,
  type CompactionOptions,
  type ExtractPaletteOptions,
  type OptimizerSkillMetadata,
  type RotationCompactionResult,
} from './optimizer.ts';
import {
  previewAllCharacterMacros,
  type ComboMacroDef,
  type ComboMacroPreviewMetrics,
} from './combo-macros.ts';
import {
  compareManualVsOffensiveAssist,
  validateOffensiveAssistRotation,
  type OffensiveAssistAuditReport,
  type OffensiveAssistComparison,
} from './offensive-assist.ts';
import {
  runMacroRotationSearch,
  type MacroSearchOptions,
  type MacroSearchProgress,
  type MacroSearchResult,
} from './macro-search.ts';
import {
  solveRosterFromBox,
  type RosterSolverOptions,
  type RosterSolverProgress,
  type RosterSolverResult,
} from './roster-solver.ts';

export type { CandidateEvalMetric };

export interface CombatShardUrlMap {
  readonly manifest: string;
  readonly core: string;
  readonly affixIr: string;
  readonly forwardChains?: string;
  readonly chars: Readonly<Record<string, string>>;
  readonly enemies: Readonly<Record<string, string>>;
}

export interface TimelineCastBar {
  readonly commandId: string;
  readonly castId: number | null;
  readonly characterId: string;
  readonly skillId: string;
  readonly status: CommandOutcome['status'];
  readonly startMs: number;
  readonly endMs: number;
  readonly cancelWindows: readonly { startMs: number; endMs: number; cmdIndex: number; rangeStart?: number }[];
  readonly cancelWindowStartMs: number | null;
  readonly cancelWindowEndMs: number | null;
  readonly coaxialStartMs: number | null;
  readonly coaxialEndMs: number | null;
  readonly earliestCoaxialMs: number | null;
  readonly unSwitchableSpans: readonly { readonly startMs: number; readonly endMs: number }[];
  readonly offFieldAfterMs: number | null;
  readonly hitWorldMs: readonly number[];
  readonly hitStopWindows: readonly { readonly startMs: number; readonly endMs: number }[];
  readonly reasonCode: string | null;
  readonly anchorType: 'world' | 'relative';
  readonly parentCommandId: string | null;
  readonly anchorValue: number;
}

export interface TimelineEnemyBar {
  readonly castId: number;
  readonly skillTagId: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly warningStartMs: number | null;
  readonly warningEndMs: number | null;
  readonly warningType: string | null;
  readonly hitWorldMs: readonly number[];
}

export interface TimelineSwitchMarker {
  readonly worldMs: number;
  readonly fromId: string;
  readonly toId: string;
  readonly coaxial: boolean;
  readonly rejected: boolean;
}

export interface TimelineBuffSpan {
  readonly targetId: string;
  readonly buffId: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly maxStacks: number;
}

export interface TimelineSummonSpan {
  readonly instanceId: number;
  readonly summonId: string;
  readonly ownerId: string;
  readonly kind: 'flyer' | 'trap';
  readonly startMs: number;
  readonly endMs: number;
  readonly tickWorldMs: readonly number[];
}

export interface TimelineResonanceMarker {
  readonly procId: number;
  readonly worldMs: number;
  readonly element: string;
  readonly ownerId: string;
  readonly targetId: string;
  readonly totalPopupDamage: number;
}

export interface TimelineVisualData {
  readonly durationMs: number;
  readonly casts: readonly TimelineCastBar[];
  readonly enemyBars: readonly TimelineEnemyBar[];
  readonly switches: readonly TimelineSwitchMarker[];
  readonly buffSpans: readonly TimelineBuffSpan[];
  readonly summonSpans: readonly TimelineSummonSpan[];
  readonly weakSpans: readonly { readonly startMs: number; readonly endMs: number }[];
  readonly resonanceMarkers: readonly TimelineResonanceMarker[];
  readonly globalTimeStopSpans: readonly GlobalTimeStopSpan[];
  readonly clockSamples: readonly ClockSamplePoint[];
}

export interface TelemetryColumns {
  readonly sampleCount: number;
  readonly timeMs: Float64Array;
  readonly cumDamage: Float64Array;
  readonly dpsCurve: Float64Array;
  readonly teamShield: Float64Array;
  readonly personalShield: Float64Array;
  readonly energy: Float64Array;
  readonly stun: Float64Array;
  readonly eventCount: number;
  readonly eventSeqs: Int32Array;
  readonly eventFrames: Int32Array;
  readonly eventWorldMs: Float64Array;
}

export interface CompactEventRow {
  readonly seq: number;
  readonly frame: number;
  readonly worldMs: number;
  readonly combatMs: number;
  readonly actorLocalFrame: number | null;
  readonly kind: SimEventKind;
  readonly actorId: string;
  readonly commandId?: string;
  readonly skillId?: string;
  readonly attackId?: number;
  readonly targetId?: string;
  readonly attackSource?: DamageLedgerEntry['source'];
  readonly sourceAttr?: string;
  readonly reasonCode?: string;
  readonly detail?: string;
  readonly popupDamage?: number;
  readonly isCrit?: boolean;
  readonly hasDamageDetail: boolean;
}

export interface EventDetailPayload {
  readonly runId: number;
  readonly event: SimEvent;
  readonly damageEntry: DamageLedgerEntry | null;
  readonly neighbors: readonly SimEvent[];
}

export interface CommandDetailQueryOptions {
  readonly hitPage?: number;
  readonly hitPageSize?: number;
  readonly resourcePage?: number;
  readonly resourcePageSize?: number;
}

export interface CommandDetailHitRecord {
  readonly entry: DamageLedgerEntry;
  readonly resourceEntries: readonly ResourceLedgerEntry[];
}

export interface CommandDetailPayload {
  readonly runId: number;
  readonly commandId: string;
  readonly castId: number | null;
  readonly characterId: string;
  readonly skillId: string;
  readonly outcome: CommandOutcome | null;
  readonly startMs: number | null;
  readonly endMs: number | null;
  readonly totalPopupDamage: number;
  readonly totalDamageRaw: number;
  readonly totalStunApplied: number;
  readonly totalResonanceGain: number;
  readonly hits: readonly DamageLedgerEntry[];
  readonly hitRecords: readonly CommandDetailHitRecord[];
  readonly totalHitsCount: number;
  readonly hitPage: number;
  readonly hitPageSize: number;
  readonly hitTotalPages: number;
  readonly activeBuffIdsAtCast: readonly number[];
  readonly actorPanel: ActorPanelSummary | null;
  readonly resourceEntries: readonly ResourceLedgerEntry[];
  readonly totalResourceCount: number;
  readonly resourcePage: number;
  readonly resourcePageSize: number;
  readonly resourceTotalPages: number;
  readonly firstEventSeq: number | null;
}

export interface AbComparisonSummary {
  readonly label: string;
  readonly baselineFingerprint: string;
  readonly baselineMetrics: SimMetrics;
  readonly baselineContribution?: RotationContributionSummary;
  readonly report?: AbComparisonReport;
  readonly deltaPopupDamage: number;
  readonly deltaDps: number;
  readonly deltaHitStops: number;
  readonly diff: TraceDiff;
}

export interface WorkerRunPayload {
  readonly runId: number;
  readonly elapsedMs: number;
  readonly status: SimRunResult['status'];
  readonly packHash: string;
  readonly clockMode: CombatScenario['clockMode'];
  readonly fps: CombatScenario['fps'];
  readonly fingerprint: string;
  readonly issues: readonly ValidationIssue[];
  readonly actorPanels: Readonly<Record<string, ActorPanelSummary>>;
  readonly metrics: SimMetrics;
  readonly commandOutcomes: Readonly<Record<string, CommandOutcome>>;
  readonly buffCoverage: readonly BuffCoverageEntry[];
  readonly blackboards: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly enemyState: EnemyStateSummary;
  readonly enemyEffectiveStats?: EnemyEffectiveStatsSummary;
  readonly resonance: ResonanceLedgerSummary;
  readonly targetSummaries: readonly TargetSlotSummary[];
  readonly summonStats: SummonStatsSummary;
  readonly playerSurvival: Readonly<Record<string, PlayerSurvivalSummary>>;
  readonly teamShieldRemaining: number;
  readonly customizerSnapshots: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly energyByActor?: Readonly<Record<string, number>>;
  readonly permanentLiquidByActor?: Readonly<Record<string, number>>;
  readonly resourcePolicy?: CombatScenario['resourcePolicy'];
  readonly reactorMode?: CombatScenario['reactorMode'];
  readonly sharedReactorEnergy?: number;
  readonly sharedReactorTier?: 1 | 2 | 3;
  readonly sharedReactorElements?: Readonly<Record<string, number>>;
  readonly finalTeamResources: Readonly<Record<string, number>>;
  readonly resourceLedger?: readonly ResourceLedgerEntry[];
  readonly contribution?: RotationContributionSummary;
  readonly hudSnapshots?: readonly HudKeyframeSnapshot[];
  readonly modeReport?: RotationModeReport;
  readonly offensiveAssistAudit?: OffensiveAssistAuditReport;
  readonly mcSummary: MonteCarloSummary | null;
  /** Number of workers used to compute `mcSummary` (1 for single-worker, 2..4 for parallel pool). */
  readonly mcWorkerCount?: number;
  readonly abComparison: AbComparisonSummary | null;
  readonly timeline: TimelineVisualData;
  readonly eventRows: readonly CompactEventRow[];
  readonly columns: TelemetryColumns;
}

export interface CombatPackSnapshot {
  readonly packHash: string;
  readonly manifest?: CombatManifest;
  readonly core?: CombatCore;
  readonly affixIr?: AffixIrPack;
  readonly forwardChains?: CombatForwardChainsPack;
  readonly chars: Readonly<Record<string, CharacterCombatShard>>;
  readonly enemies: Readonly<Record<string, EnemyCombatShard>>;
}

export interface ExportPackSnapshotOptions {
  readonly includeBase?: boolean;
  readonly charIds?: readonly string[];
  readonly enemyIds?: readonly string[];
}

export interface HydratePackSnapshotResult {
  readonly packHash: string;
  readonly loadedCharIds: readonly string[];
  readonly loadedEnemyIds: readonly string[];
}

export interface MonteCarloChunkJob {
  readonly chunkIndex: number;
  readonly startIndex: number;
  readonly count: number;
  /** Exact per-iteration SplitMix64 uint32 seeds matching runtime.ts runMonteCarloSimulation. */
  readonly seeds: Uint32Array;
}

export interface MonteCarloChunkResult {
  readonly chunkIndex: number;
  readonly startIndex: number;
  readonly damages: Float64Array;
  readonly firstBreakMs?: Float64Array;
  readonly dpsValues: Float64Array;
  readonly elapsedMs: number;
  readonly cancelled?: boolean;
}

export interface CandidateBatchSlice {
  readonly chunkIndex: number;
  readonly startIndex: number;
  readonly scenarios: readonly CombatScenario[];
}

export interface PoolConcurrencyEnv {
  readonly hardwareConcurrency?: number;
  readonly userAgent?: string;
  readonly deviceMemory?: number;
  readonly maxWorkersOverride?: number;
}

export type WorkerRequest =
  | {
      readonly type: 'INIT_PACK';
      readonly reqId: number;
      readonly urls: CombatShardUrlMap;
      readonly expectedPackHash?: string | null;
      /** Optional shard IDs to pre-warm during INIT_PACK; default empty for ~1.1 MB cold load. */
      readonly initialCharIds?: readonly string[];
      readonly initialEnemyIds?: readonly string[];
    }
  | {
      readonly type: 'ENSURE_SHARDS';
      readonly reqId: number;
      readonly charIds: readonly string[];
      readonly enemyIds: readonly string[];
    }
  | {
      readonly type: 'GET_PACK_SNAPSHOT';
      readonly reqId: number;
      readonly includeBase?: boolean;
      readonly charIds?: readonly string[];
      readonly enemyIds?: readonly string[];
    }
  | {
      readonly type: 'HYDRATE_PACK_SNAPSHOT';
      readonly reqId: number;
      readonly snapshot: CombatPackSnapshot;
    }
  | {
      readonly type: 'RUN_SIMULATION';
      readonly reqId: number;
      readonly runId: number;
      readonly scenario: CombatScenario;
      readonly runMonteCarlo?: boolean;
      readonly mcIterations?: number;
      /** When true, Primary Worker runs only single trace + A/B diff while Pool dispatches parallel MC. */
      readonly skipMonteCarlo?: boolean;
      readonly compareScenario?: CombatScenario | null;
      readonly compareLabel?: string;
    }
  | {
      readonly type: 'RUN_MC_CHUNK';
      readonly reqId: number;
      readonly jobId: number;
      readonly scenario: CombatScenario;
      readonly chunkIndex: number;
      readonly startIndex: number;
      readonly count: number;
      readonly seeds: Uint32Array;
      /** Optional number of iterations per streaming progress report / cancel yield. */
      readonly progressStep?: number;
    }
  | {
      readonly type: 'RUN_EVAL_BATCH';
      readonly reqId: number;
      readonly jobId: number;
      readonly chunkIndex?: number;
      readonly scenarios: readonly CombatScenario[];
      readonly progressStep?: number;
      /** Skip multi-loop repeatable cycle audit during coarse screening batches. */
      readonly skipCycleAudit?: boolean;
    }
  | {
      readonly type: 'CANCEL_JOB';
      readonly reqId: number;
      readonly jobId: number;
    }
  | {
      readonly type: 'RUN_COMPACTION';
      readonly reqId: number;
      readonly jobId?: number;
      readonly scenario: CombatScenario;
      readonly options?: Omit<CompactionOptions, 'isCancelled'>;
    }
  | {
      readonly type: 'GET_OPTIMIZER_PALETTE';
      readonly reqId: number;
      readonly scenario: CombatScenario;
      readonly options?: ExtractPaletteOptions;
    }
  | {
      readonly type: 'VALIDATE_SCENARIO';
      readonly reqId: number;
      readonly scenario: CombatScenario;
    }
  | {
      readonly type: 'GET_EVENT_DETAIL';
      readonly reqId: number;
      readonly runId: number;
      readonly eventSeq: number;
    }
  | {
      readonly type: 'GET_COMMAND_DETAIL';
      readonly reqId: number;
      readonly runId: number;
      readonly commandId: string;
      readonly query?: CommandDetailQueryOptions;
    }
  | {
      readonly type: 'PROBE_LEGAL_ACTIONS_AT_MS';
      readonly reqId: number;
      readonly scenario: CombatScenario;
      readonly worldMs: number;
      readonly characterId: string;
    }
  | {
      readonly type: 'GET_CHAR_MACROS';
      readonly reqId: number;
      readonly characterId: string;
      readonly loadout?: RosterLoadout;
      readonly offensiveAssist?: boolean;
      readonly scenarioForAudit?: CombatScenario;
    }
  | {
      readonly type: 'COMPARE_OFFENSIVE_ASSIST';
      readonly reqId: number;
      readonly scenario: CombatScenario;
    }
  | {
      readonly type: 'RUN_MACRO_SEARCH';
      readonly reqId: number;
      readonly jobId: number;
      readonly scenario: CombatScenario;
      readonly options?: Omit<MacroSearchOptions, 'signal' | 'onProgress' | 'forwardChains'>;
    }
  | {
      readonly type: 'RUN_ROSTER_SOLVER';
      readonly reqId: number;
      readonly jobId: number;
      readonly options: Omit<RosterSolverOptions, 'signal' | 'onProgress' | 'forwardChains'>;
    };

export type WorkerResponse =
  | {
      readonly type: 'PACK_READY';
      readonly reqId: number;
      readonly packHash: string;
      readonly schemaVersion: string;
      readonly rulesVersion: string;
      readonly gameBuild: string;
      readonly charIds: readonly string[];
      readonly enemyIds: readonly string[];
      readonly loadedCharIds?: readonly string[];
      readonly loadedEnemyIds?: readonly string[];
      readonly fidelityRegistry: LoadedCombatPack['manifest']['fidelityRegistry'];
    }
  | {
      readonly type: 'SHARDS_READY';
      readonly reqId: number;
      readonly loadedCharIds: readonly string[];
      readonly loadedEnemyIds: readonly string[];
      readonly fetchedCharIds: readonly string[];
      readonly fetchedEnemyIds: readonly string[];
    }
  | {
      readonly type: 'PACK_SNAPSHOT';
      readonly reqId: number;
      readonly snapshot: CombatPackSnapshot;
    }
  | {
      readonly type: 'PACK_HYDRATED';
      readonly reqId: number;
      readonly packHash: string;
      readonly loadedCharIds: readonly string[];
      readonly loadedEnemyIds: readonly string[];
    }
  | {
      readonly type: 'VALIDATION_RESULT';
      readonly reqId: number;
      readonly ok: boolean;
      readonly issues: readonly ValidationIssue[];
    }
  | {
      readonly type: 'RUN_RESULT';
      readonly reqId: number;
      readonly payload: WorkerRunPayload;
    }
  | {
      readonly type: 'JOB_PROGRESS';
      readonly reqId: number;
      readonly jobId: number;
      readonly chunkIndex: number;
      readonly completed: number;
      readonly total: number;
    }
  | {
      readonly type: 'MC_CHUNK_DONE';
      readonly reqId: number;
      readonly jobId: number;
      readonly chunkIndex: number;
      readonly startIndex: number;
      readonly cancelled: boolean;
      readonly damages: Float64Array;
      readonly firstBreakMs?: Float64Array;
  readonly dpsValues: Float64Array;
      readonly elapsedMs: number;
    }
  | {
      readonly type: 'EVAL_BATCH_DONE';
      readonly reqId: number;
      readonly jobId: number;
      readonly chunkIndex: number;
      readonly cancelled: boolean;
      readonly results: readonly CandidateEvalMetric[];
      readonly elapsedMs: number;
    }
  | {
      readonly type: 'JOB_CANCELLED';
      readonly reqId: number;
      readonly jobId: number;
    }
  | {
      readonly type: 'COMPACTION_RESULT';
      readonly reqId: number;
      readonly result: RotationCompactionResult;
    }
  | {
      readonly type: 'OPTIMIZER_PALETTE';
      readonly reqId: number;
      readonly palette: readonly OptimizerSkillMetadata[];
    }
  | {
      readonly type: 'EVENT_DETAIL';
      readonly reqId: number;
      readonly detail: EventDetailPayload | null;
    }
  | {
      readonly type: 'COMMAND_DETAIL';
      readonly reqId: number;
      readonly detail: CommandDetailPayload | null;
    }
  | {
      readonly type: 'LEGAL_ACTIONS_PROBED';
      readonly reqId: number;
      readonly probe: ActionProbeResult;
    }
  | {
      readonly type: 'CHAR_MACROS_RESULT';
      readonly reqId: number;
      readonly characterId: string;
      readonly entries: readonly { readonly macro: ComboMacroDef; readonly preview: ComboMacroPreviewMetrics }[];
      readonly offensiveAssistAudit?: OffensiveAssistAuditReport;
    }
  | {
      readonly type: 'OFFENSIVE_ASSIST_COMPARE_RESULT';
      readonly reqId: number;
      readonly comparison: OffensiveAssistComparison;
    }
  | {
      readonly type: 'MACRO_SEARCH_PROGRESS';
      readonly reqId: number;
      readonly jobId: number;
      readonly progress: MacroSearchProgress;
    }
  | {
      readonly type: 'MACRO_SEARCH_RESULT';
      readonly reqId: number;
      readonly jobId: number;
      readonly result: MacroSearchResult;
    }
  | {
      readonly type: 'ROSTER_SOLVER_PROGRESS';
      readonly reqId: number;
      readonly jobId: number;
      readonly progress: RosterSolverProgress;
    }
  | {
      readonly type: 'ROSTER_SOLVER_RESULT';
      readonly reqId: number;
      readonly jobId: number;
      readonly result: RosterSolverResult;
    }
  | {
      readonly type: 'ERROR';
      readonly reqId: number;
      readonly code: string;
      readonly message: string;
    };

/**
 * Extracts compact Transferable TypedArrays (curves + event indices) from a SimRunResult.
 */
export function packTelemetryColumns(
  scenario: CombatScenario,
  result: SimRunResult,
): { readonly columns: TelemetryColumns; readonly transferList: ArrayBuffer[] } {
  const durationMs = Math.max(100, scenario.durationMs);
  const sampleCount = Math.min(360, Math.max(40, Math.ceil(durationMs / 50) + 1));
  const timeMs = new Float64Array(sampleCount);
  const cumDamage = new Float64Array(sampleCount);
  const dpsCurve = new Float64Array(sampleCount);
  // One transferable buffer, four separate series.
  const states = new Float64Array(sampleCount * 4);
  const teamShield = states.subarray(0, sampleCount);
  const personalShield = states.subarray(sampleCount, sampleCount * 2);
  const energy = states.subarray(sampleCount * 2, sampleCount * 3);
  const stun = states.subarray(sampleCount * 3);

  // Build sorted damage timestamps
  const dmgPoints = result.damageLedger;
  let dmgIdx = 0;
  let runningDmg = 0;

  const samples = result.stateSamples ?? [];
  let sampleIdx = -1;
  for (let i = 0; i < sampleCount; i++) {
    const t = sampleCount === 1 ? 0 : (i / (sampleCount - 1)) * durationMs;
    timeMs[i] = t;
    while (dmgIdx < dmgPoints.length && dmgPoints[dmgIdx]!.worldMs <= t + 1e-6) {
      runningDmg += dmgPoints[dmgIdx]!.breakdown.popupDamage;
      dmgIdx++;
    }
    while (sampleIdx + 1 < samples.length && samples[sampleIdx + 1]!.worldMs <= t + 1e-6) sampleIdx++;
    const state = samples[sampleIdx];
    teamShield[i] = state?.teamShield ?? 0;
    personalShield[i] = state?.personalShield ?? 0;
    energy[i] = state?.energy ?? 0;
    stun[i] = state?.stun ?? 0;
    cumDamage[i] = runningDmg;
    dpsCurve[i] = t > 1 ? (runningDmg * 1000) / t : 0;

  }

  const evCount = result.events.length;
  const eventSeqs = new Int32Array(evCount);
  const eventFrames = new Int32Array(evCount);
  const eventWorldMs = new Float64Array(evCount);
  for (let i = 0; i < evCount; i++) {
    const ev = result.events[i]!;
    eventSeqs[i] = ev.seq;
    eventFrames[i] = ev.frame;
    eventWorldMs[i] = ev.worldMs;
  }

  const columns: TelemetryColumns = {
    sampleCount,
    timeMs,
    cumDamage,
    dpsCurve,
    teamShield, personalShield, energy, stun,
    eventCount: evCount,
    eventSeqs,
    eventFrames,
    eventWorldMs,
  };
  const transferList: ArrayBuffer[] = [
    timeMs.buffer,
    cumDamage.buffer,
    dpsCurve.buffer,
    teamShield.buffer,
    eventSeqs.buffer,
    eventFrames.buffer,
    eventWorldMs.buffer,
  ];
  return { columns, transferList };
}

/**
 * Extracts lightweight Canvas2D swimlane geometry so the UI renders at 60 FPS without rescanning raw traces.
 */
export function buildTimelineVisualData(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  result: SimRunResult,
): TimelineVisualData {
  const durationMs = Math.max(100, scenario.durationMs);
  const castExitByCastId = new Map<number, number>();
  const castStartByCastId = new Map<number, number>();
  const hitsByCastId = new Map<number, number[]>();
  const hitStopsByCastId = new Map<number, { startMs: number; endMs: number }[]>();
  const offFieldByCastId = new Map<number, number>();

  const enemyStart = new Map<number, { skillTagId: string; startMs: number }>();
  const enemyEnd = new Map<number, number>();
  const enemyWarn = new Map<number, { startMs: number; endMs: number | null; type: string }>();
  const enemyHits = new Map<number, number[]>();

  const switches: TimelineSwitchMarker[] = [];
  const buffOpen = new Map<string, { targetId: string; buffId: number; startMs: number; maxStacks: number }>();
  const buffSpans: TimelineBuffSpan[] = [];
  const summonOpen = new Map<
    number,
    {
      instanceId: number;
      summonId: string;
      ownerId: string;
      kind: 'flyer' | 'trap';
      startMs: number;
      tickWorldMs: number[];
    }
  >();
  const summonSpans: TimelineSummonSpan[] = [];
  const weakSpans: { startMs: number; endMs: number }[] = [];
  let weakStartMs: number | null = null;

  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i]!;
    if (ev.kind === SIM_EVENT_KIND.CastStart && ev.castId !== undefined) {
      castStartByCastId.set(ev.castId, ev.worldMs);
    } else if (ev.kind === SIM_EVENT_KIND.CastExit && ev.castId !== undefined) {
      castExitByCastId.set(ev.castId, ev.worldMs);
    } else if (
      (ev.kind === SIM_EVENT_KIND.HitContact || ev.kind === SIM_EVENT_KIND.CustomizerAttack) &&
      ev.castId !== undefined
    ) {
      const list = hitsByCastId.get(ev.castId) ?? [];
      list.push(ev.worldMs);
      hitsByCastId.set(ev.castId, list);
    } else if (ev.kind === SIM_EVENT_KIND.HitStopApplied && ev.hitStopMs !== undefined) {
      const durMs = ev.hitStopMs;
      if (ev.castId !== undefined) {
        const hs = hitStopsByCastId.get(ev.castId) ?? [];
        hs.push({ startMs: ev.worldMs, endMs: ev.worldMs + durMs });
        hitStopsByCastId.set(ev.castId, hs);
      }
    } else if (ev.kind === SIM_EVENT_KIND.CoaxialTriggered && ev.castId !== undefined) {
      offFieldByCastId.set(ev.castId, ev.worldMs);
    } else if (ev.kind === SIM_EVENT_KIND.CharacterSwitch && ev.detail) {
      const m = /^(\S+)\s*->\s*(\S+)\s+coaxial=(true|false)/.exec(ev.detail);
      if (m) {
        switches.push({
          worldMs: ev.worldMs,
          fromId: m[1]!,
          toId: m[2]!,
          coaxial: m[3] === 'true',
          rejected: false,
        });
      }
    } else if (ev.kind === SIM_EVENT_KIND.SwitchRejected && ev.detail) {
      const m = /blocked\s+(\S+)\s*->\s*(\S+)/.exec(ev.detail);
      switches.push({
        worldMs: ev.worldMs,
        fromId: m ? m[1]! : ev.actorId,
        toId: m ? m[2]! : '',
        coaxial: false,
        rejected: true,
      });
    } else if (ev.kind === SIM_EVENT_KIND.EnemyCastStart && ev.castId !== undefined) {
      enemyStart.set(ev.castId, { skillTagId: ev.skillId ?? '?', startMs: ev.worldMs });
    } else if (ev.kind === SIM_EVENT_KIND.EnemyCastEnd && ev.castId !== undefined) {
      enemyEnd.set(ev.castId, ev.worldMs);
    } else if (ev.kind === SIM_EVENT_KIND.EnemyWarningStart && ev.castId !== undefined) {
      const wtype = (ev.detail ?? '').split(' ')[0] ?? 'Warning';
      enemyWarn.set(ev.castId, { startMs: ev.worldMs, endMs: null, type: wtype });
    } else if (ev.kind === SIM_EVENT_KIND.EnemyWarningEnd && ev.castId !== undefined) {
      const w = enemyWarn.get(ev.castId);
      if (w) w.endMs = ev.worldMs;
    } else if (ev.kind === SIM_EVENT_KIND.EnemyHitContact && ev.castId !== undefined) {
      const list = enemyHits.get(ev.castId) ?? [];
      list.push(ev.worldMs);
      enemyHits.set(ev.castId, list);
    } else if (ev.buffChange) {
      const {instanceId, buffId, stacks} = ev.buffChange;
      const key = String(instanceId);
      const cur = buffOpen.get(key);
      if (cur && cur.maxStacks !== stacks) {
        buffSpans.push({ ...cur, endMs: ev.worldMs });
        buffOpen.delete(key);
      }
      if (stacks > 0 && !buffOpen.has(key))
        buffOpen.set(key, { targetId: ev.actorId, buffId, startMs: ev.worldMs, maxStacks: stacks });
    } else if (ev.kind === SIM_EVENT_KIND.SummonSpawn && ev.detail) {
      const m = /inst=(\d+)\s+summon=(\S+)\s+kind=(flyer|trap)/.exec(ev.detail);
      if (m) {
        const instId = Number(m[1]);
        summonOpen.set(instId, {
          instanceId: instId,
          summonId: m[2]!,
          ownerId: ev.actorId,
          kind: m[3] === 'trap' ? 'trap' : 'flyer',
          startMs: ev.worldMs,
          tickWorldMs: [],
        });
      }
    } else if (ev.kind === SIM_EVENT_KIND.SummonTick && ev.detail) {
      const m = /inst=(\d+)/.exec(ev.detail);
      if (m) {
        const open = summonOpen.get(Number(m[1]));
        if (open) open.tickWorldMs.push(ev.worldMs);
      }
    } else if (ev.kind === SIM_EVENT_KIND.SummonDespawn && ev.detail) {
      const m = /inst=(\d+)/.exec(ev.detail);
      if (m) {
        const instId = Number(m[1]);
        const open = summonOpen.get(instId);
        if (open) {
          summonSpans.push({ ...open, endMs: Math.max(open.startMs + 25, ev.worldMs) });
          summonOpen.delete(instId);
        }
      }
    } else if (ev.kind === SIM_EVENT_KIND.EnemyWeakEnter) {
      weakStartMs = ev.worldMs;
    } else if (ev.kind === SIM_EVENT_KIND.EnemyWeakExit && weakStartMs !== null) {
      weakSpans.push({ startMs: weakStartMs, endMs: ev.worldMs });
      weakStartMs = null;
    }
  }
  for (const cur of buffOpen.values()) {
    buffSpans.push({ ...cur, endMs: durationMs });
  }
  for (const cur of summonOpen.values()) {
    summonSpans.push({ ...cur, endMs: Math.max(cur.startMs + 25, durationMs) });
  }
  summonSpans.sort((a, b) => a.startMs - b.startMs || a.instanceId - b.instanceId);
  if (weakStartMs !== null) {
    weakSpans.push({ startMs: weakStartMs, endMs: durationMs });
  }

  // Build command/cast bars (including rejected/unreached commands so users can drag them!)
  const actionMapByChar = new Map<string, Map<string, LoadedCombatPack['chars'][string]['actions'][number]>>();
  for (const m of scenario.roster) {
    const sh = pack.chars[m.characterId];
    if (!sh) continue;
    const am = new Map<string, LoadedCombatPack['chars'][string]['actions'][number]>();
    for (let ai = 0; ai < sh.actions.length; ai++) {
      const act = sh.actions[ai]!;
      for (let si = 0; si < act.skillIds.length; si++) {
        am.set(act.skillIds[si]!, act);
      }
    }
    actionMapByChar.set(m.characterId, am);
  }
  const startMsByCmd = new Map<string, number>();
  const casts: TimelineCastBar[] = [];
  for (const cmd of scenario.commands) {
    const outcome = result.commandOutcomes[cmd.id];
    const shard = pack.chars[cmd.characterId];
    const fps = shard?.fps ?? 60;
    const action = actionMapByChar.get(cmd.characterId)?.get(cmd.skillId);
    const entryState =
      action?.states.find((s) => s.isEntry) ?? action?.states[0];

    let startMs = outcome?.worldMs ?? null;
    if (startMs === null) {
      if (cmd.anchor.type === 'world') startMs = cmd.anchor.timeMs;
      else {
        const parentStart = startMsByCmd.get(cmd.anchor.afterCmdId) ?? 0;
        startMs = parentStart + (cmd.anchor.localFrame / fps) * 1000;
      }
    }
    startMsByCmd.set(cmd.id, startMs);

    const castId = outcome?.castId ?? null;
    const actualStart = castId !== null ? (castStartByCastId.get(castId) ?? startMs) : startMs;
    const nominalMs = entryState ? (entryState.horizon / fps) * 1000 : 400;
    const actualEnd =
      castId !== null
        ? (castExitByCastId.get(castId) ?? Math.min(durationMs, actualStart + nominalMs))
        : actualStart + 140;

    const cancelWindows = castId === null ? [] : result.cancelWindows?.[castId] ?? [];
    const cancelStart = cancelWindows[0]?.startMs ?? null;
    const cancelEnd = cancelWindows[0]?.endMs ?? null;

    let coaxStart: number | null = null;
    let coaxEnd: number | null = null;
    let earliestCoaxialMs: number | null = null;
    const cws = entryState?.cancelGates?.coaxialWindows;
    if (cws && cws.length > 0) {
      const cw = cws[0]!;
      coaxStart = actualStart + ((cw.startFrame ?? 0) / fps) * 1000;
      coaxEnd = actualStart + ((cw.endFrame ?? entryState!.horizon) / fps) * 1000;
      for (const w of cws) {
        const wMs = actualStart + ((w.startFrame ?? 0) / fps) * 1000;
        if (earliestCoaxialMs === null || wMs < earliestCoaxialMs) {
          earliestCoaxialMs = wMs;
        }
      }
    }

    const unSwitchableSpans: { startMs: number; endMs: number }[] = [];
    const unsw = entryState?.cancelGates?.unSwitchable;
    if (unsw && unsw.length > 0) {
      for (let ui = 0; ui < unsw.length; ui++) {
        const [sf, ef] = unsw[ui]!;
        const sMs = actualStart + (sf / fps) * 1000;
        const eMs = Math.min(Math.max(actualStart + 30, actualEnd), actualStart + (ef / fps) * 1000);
        if (eMs > sMs + 0.5) {
          unSwitchableSpans.push({ startMs: sMs, endMs: eMs });
        }
      }
    }
    // If no explicit coaxial window exists, earliest switchable point after initial unSwitchable lock is a helpful off-field hint
    if (earliestCoaxialMs === null && unSwitchableSpans.length > 0) {
      const firstLock = unSwitchableSpans[0]!;
      if (firstLock.startMs <= actualStart + 25 && firstLock.endMs < actualEnd - 15) {
        earliestCoaxialMs = firstLock.endMs;
      }
    }

    casts.push({
      commandId: cmd.id,
      castId,
      characterId: cmd.characterId,
      skillId: cmd.skillId,
      status: outcome?.status ?? 'unreached',
      startMs: actualStart,
      endMs: Math.max(actualStart + 30, actualEnd),
      cancelWindows,
      cancelWindowStartMs: cancelStart,
      cancelWindowEndMs: cancelEnd,
      coaxialStartMs: coaxStart,
      coaxialEndMs: coaxEnd,
      earliestCoaxialMs,
      unSwitchableSpans,
      offFieldAfterMs: castId !== null ? (offFieldByCastId.get(castId) ?? null) : null,
      hitWorldMs: castId !== null ? (hitsByCastId.get(castId) ?? []) : [],
      hitStopWindows: castId !== null ? (hitStopsByCastId.get(castId) ?? []) : [],
      reasonCode: outcome?.reasonCode ?? null,
      anchorType: cmd.anchor.type,
      parentCommandId: cmd.anchor.type === 'relative' ? cmd.anchor.afterCmdId : null,
      anchorValue:
        cmd.anchor.type === 'relative' ? cmd.anchor.localFrame : cmd.anchor.timeMs,
    });
  }

  const enemyBars: TimelineEnemyBar[] = [];
  for (const [cid, st] of enemyStart.entries()) {
    const warn = enemyWarn.get(cid);
    const hits = enemyHits.get(cid) ?? [];
    const endMs =
      enemyEnd.get(cid) ??
      Math.min(
        durationMs,
        Math.max(st.startMs + 800, warn?.endMs ?? 0, ...(hits.length ? hits.map((h) => h + 200) : [0])),
      );
    enemyBars.push({
      castId: cid,
      skillTagId: st.skillTagId,
      startMs: st.startMs,
      endMs,
      warningStartMs: warn?.startMs ?? null,
      warningEndMs: warn?.endMs ?? (warn ? Math.min(endMs, warn.startMs + 667) : null),
      warningType: warn?.type ?? null,
      hitWorldMs: hits,
    });
  }

  const resonanceMarkers: TimelineResonanceMarker[] = result.resonance.procs.map((p) => ({
    procId: p.procId,
    worldMs: p.worldMs,
    element: p.element,
    ownerId: p.ownerId,
    targetId: p.targetId,
    totalPopupDamage: p.totalPopupDamage,
  }));

  return {
    durationMs,
    casts,
    enemyBars,
    switches,
    buffSpans,
    summonSpans,
    weakSpans,
    resonanceMarkers,
    globalTimeStopSpans: result.globalTimeStopSpans ?? [],
    clockSamples: result.clockSamples ?? [],
  };
}

/**
 * Compact event rows for ARIA virtualized table (full DamageBreakdown stays in Worker RingBuffer).
 */
export function buildCompactEventRows(result: SimRunResult): CompactEventRow[] {
  const dmgBySeq = new Map<number, DamageLedgerEntry>();
  for (let i = 0; i < result.damageLedger.length; i++) {
    const d = result.damageLedger[i]!;
    dmgBySeq.set(d.eventSeq, d);
  }
  const rows: CompactEventRow[] = new Array(result.events.length);
  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i]!;
    const dmg = dmgBySeq.get(ev.seq);
    rows[i] = {
      seq: ev.seq,
      frame: ev.frame,
      worldMs: ev.worldMs,
      combatMs: ev.combatMs,
      actorLocalFrame: ev.actorLocalFrame,
      kind: ev.kind,
      actorId: ev.actorId,
      ...(ev.commandId !== undefined ? { commandId: ev.commandId } : {}),
      ...(ev.skillId !== undefined ? { skillId: ev.skillId } : {}),
      ...(ev.attackId !== undefined ? { attackId: ev.attackId } : {}),
      ...(ev.reasonCode !== undefined ? { reasonCode: ev.reasonCode } : {}),
      ...(ev.detail !== undefined ? { detail: ev.detail } : {}),
      ...(dmg
        ? {
            targetId: dmg.targetId,
            attackSource: dmg.source,
            ...(dmg.sourceAttr ? { sourceAttr: dmg.sourceAttr } : {}),
            popupDamage: dmg.breakdown.popupDamage,
            isCrit: dmg.breakdown.critTriggered,
            hasDamageDetail: true,
          }
        : { hasDamageDetail: false }),
    };
  }
  return rows;
}

/**
 * Fixed-capacity Worker RingBuffer storing full SimRunResults for lazy GET_EVENT_DETAIL queries.
 */
export class EventDetailRingBuffer {
  private readonly capacity: number;
  private readonly order: number[] = [];
  private readonly runs = new Map<
    number,
    {
      readonly events: readonly SimEvent[];
      readonly eventIndexBySeq: Map<number, number>;
      readonly damageBySeq: Map<number, DamageLedgerEntry>;
      readonly damageLedger: readonly DamageLedgerEntry[];
      readonly commandOutcomes: Readonly<Record<string, CommandOutcome>>;
      readonly actorPanels: Readonly<Record<string, ActorPanelSummary>>;
      readonly resourceLedger: readonly ResourceLedgerEntry[];
      readonly hudSnapshots: readonly HudKeyframeSnapshot[];
    }
  >();

  constructor(capacity = 8) {
    this.capacity = Math.max(1, capacity);
  }

  store(runId: number, result: SimRunResult): void {
    if (!this.runs.has(runId)) {
      this.order.push(runId);
      while (this.order.length > this.capacity) {
        const evicted = this.order.shift()!;
        this.runs.delete(evicted);
      }
    }
    const eventIndexBySeq = new Map<number, number>();
    for (let i = 0; i < result.events.length; i++) {
      eventIndexBySeq.set(result.events[i]!.seq, i);
    }
    const damageBySeq = new Map<number, DamageLedgerEntry>();
    for (let i = 0; i < result.damageLedger.length; i++) {
      const d = result.damageLedger[i]!;
      damageBySeq.set(d.eventSeq, d);
    }
    this.runs.set(runId, {
      events: result.events,
      eventIndexBySeq,
      damageBySeq,
      damageLedger: result.damageLedger,
      commandOutcomes: result.commandOutcomes,
      actorPanels: result.actorPanels,
      resourceLedger: result.resourceLedger ?? [],
      hudSnapshots: result.hudSnapshots ?? [],
    });
  }

  getDetail(runId: number, eventSeq: number): EventDetailPayload | null {
    const entry = this.runs.get(runId);
    if (!entry) return null;
    const idx = entry.eventIndexBySeq.get(eventSeq);
    if (idx === undefined) return null;
    const event = entry.events[idx]!;
    const damageEntry = entry.damageBySeq.get(eventSeq) ?? null;
    const start = Math.max(0, idx - 2);
    const end = Math.min(entry.events.length, idx + 3);
    const neighbors = entry.events.slice(start, end);
    return { runId, event, damageEntry, neighbors };
  }

  getCommandDetail(
    runId: number,
    commandId: string,
    query?: CommandDetailQueryOptions,
  ): CommandDetailPayload | null {
    const entry = this.runs.get(runId);
    if (!entry) return null;
    const outcome = entry.commandOutcomes[commandId] ?? null;
    const castId = outcome?.castId ?? null;
    let characterId = '';
    let skillId = '';
    let startMs: number | null = outcome?.worldMs ?? null;
    let endMs: number | null = null;
    let firstEventSeq: number | null = null;
    for (let i = 0; i < entry.events.length; i++) {
      const ev = entry.events[i]!;
      if (ev.commandId === commandId || (castId !== null && ev.castId === castId)) {
        if (firstEventSeq === null) firstEventSeq = ev.seq;
        if (!characterId) characterId = ev.actorId;
        if (!skillId && ev.skillId) skillId = ev.skillId;
        if (ev.kind === SIM_EVENT_KIND.CastStart && startMs === null) startMs = ev.worldMs;
        if (ev.kind === SIM_EVENT_KIND.CastExit) endMs = ev.worldMs;
      }
    }
    const allHits = entry.damageLedger.filter(
      (d) =>
        d.commandId === commandId ||
        d.parentCommandId === commandId ||
        (castId !== null && (d.castId === castId || d.parentCastId === castId)),
    );
    const hitEventSeqs = new Set<number>();
    let totalPopupDamage = 0;
    let totalDamageRaw = 0;
    let totalStunApplied = 0;
    let totalResonanceGain = 0;
    for (let i = 0; i < allHits.length; i++) {
      const h = allHits[i]!;
      hitEventSeqs.add(h.eventSeq);
      if (!characterId) characterId = h.actorId;
      if (!skillId) skillId = h.parentSkillId ?? h.skillId;
      totalPopupDamage += h.breakdown.popupDamage;
      totalDamageRaw += h.breakdown.finalDamageRaw;
      totalStunApplied += h.stunApplied ?? 0;
      totalResonanceGain += h.resonanceGain ?? 0;
      if (firstEventSeq === null) firstEventSeq = h.eventSeq;
    }
    // Find active buff IDs at cast start from closest HUD snapshot
    let activeBuffIdsAtCast: readonly number[] = [];
    if (startMs !== null && entry.hudSnapshots.length > 0 && characterId) {
      let bestSnap = entry.hudSnapshots[0]!;
      for (let i = 1; i < entry.hudSnapshots.length; i++) {
        if (entry.hudSnapshots[i]!.worldMs <= startMs + 2) {
          bestSnap = entry.hudSnapshots[i]!;
        } else {
          break;
        }
      }
      activeBuffIdsAtCast = bestSnap.actors[characterId]?.activeBuffIds ?? [];
    }
    // Strictly attribute resource entries by command/cast/parent/hitEventSeq in exact event order
    const allResources = entry.resourceLedger.filter(
      (r) =>
        r.commandId === commandId ||
        r.parentCommandId === commandId ||
        (castId !== null && (r.castId === castId || r.parentCastId === castId)) ||
        (r.hitEventSeq !== undefined && hitEventSeqs.has(r.hitEventSeq)),
    );
    const resourcesByHitSeq = new Map<number, ResourceLedgerEntry[]>();
    for (let i = 0; i < allResources.length; i++) {
      const r = allResources[i]!;
      if (r.hitEventSeq !== undefined) {
        const list = resourcesByHitSeq.get(r.hitEventSeq);
        if (list) list.push(r);
        else resourcesByHitSeq.set(r.hitEventSeq, [r]);
      }
    }

    const totalHitsCount = allHits.length;
    const useHitPaging = query?.hitPageSize !== undefined && query.hitPageSize > 0;
    const hitPageSize = useHitPaging
      ? Math.max(1, Math.trunc(query!.hitPageSize!))
      : Math.max(1, totalHitsCount);
    const hitTotalPages = useHitPaging ? Math.max(1, Math.ceil(totalHitsCount / hitPageSize)) : 1;
    const hitPage = useHitPaging
      ? Math.max(1, Math.min(hitTotalPages, Math.trunc(query?.hitPage ?? 1)))
      : 1;
    const pagedHits = useHitPaging
      ? allHits.slice((hitPage - 1) * hitPageSize, hitPage * hitPageSize)
      : allHits;
    const hitRecords: CommandDetailHitRecord[] = pagedHits.map((h) => ({
      entry: h,
      resourceEntries: resourcesByHitSeq.get(h.eventSeq) ?? [],
    }));

    const totalResourceCount = allResources.length;
    const useResPaging = query?.resourcePageSize !== undefined && query.resourcePageSize > 0;
    const resourcePageSize = useResPaging
      ? Math.max(1, Math.trunc(query!.resourcePageSize!))
      : Math.max(1, totalResourceCount);
    const resourceTotalPages = useResPaging
      ? Math.max(1, Math.ceil(totalResourceCount / resourcePageSize))
      : 1;
    const resourcePage = useResPaging
      ? Math.max(1, Math.min(resourceTotalPages, Math.trunc(query?.resourcePage ?? 1)))
      : 1;
    const pagedResources = useResPaging
      ? allResources.slice((resourcePage - 1) * resourcePageSize, resourcePage * resourcePageSize)
      : allResources;

    return {
      runId,
      commandId,
      castId,
      characterId,
      skillId,
      outcome,
      startMs,
      endMs,
      totalPopupDamage,
      totalDamageRaw: Math.round(totalDamageRaw * 100) / 100,
      totalStunApplied: Math.round(totalStunApplied * 100) / 100,
      totalResonanceGain: Math.round(totalResonanceGain * 100) / 100,
      hits: pagedHits,
      hitRecords,
      totalHitsCount,
      hitPage,
      hitPageSize,
      hitTotalPages,
      activeBuffIdsAtCast,
      actorPanel: characterId ? (entry.actorPanels[characterId] ?? null) : null,
      resourceEntries: pagedResources,
      totalResourceCount,
      resourcePage,
      resourcePageSize,
      resourceTotalPages,
      firstEventSeq,
    };
  }

  hasRun(runId: number): boolean {
    return this.runs.has(runId);
  }

  size(): number {
    return this.runs.size;
  }
}

export function buildWorkerRunPayload(
  runId: number,
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  result: SimRunResult,
  elapsedMs: number,
  mcSummary: MonteCarloSummary | null = null,
  abComparison: AbComparisonSummary | null = null,
  mcWorkerCount?: number,
  modeReport?: RotationModeReport,
): { readonly payload: WorkerRunPayload; readonly transferList: ArrayBuffer[] } {
  const { columns, transferList } = packTelemetryColumns(scenario, result);
  const timeline = buildTimelineVisualData(scenario, pack, result);
  const eventRows = buildCompactEventRows(result);
  const contribution =
    result.status === 'ok'
      ? buildRotationContributionSummary(scenario, result, pack)
      : undefined;
  const offensiveAssistAudit =
    scenario.offensiveAssist && pack.forwardChains
      ? validateOffensiveAssistRotation(scenario, pack, pack.forwardChains)
      : undefined;
  const payload: WorkerRunPayload = {
    runId,
    elapsedMs: Math.round(elapsedMs * 100) / 100,
    status: result.status,
    packHash: result.packHash,
    clockMode: result.clockMode,
    fps: result.fps,
    fingerprint: result.fingerprint,
    issues: result.issues,
    actorPanels: result.actorPanels,
    metrics: result.metrics,
    commandOutcomes: result.commandOutcomes,
    buffCoverage: result.buffCoverage,
    blackboards: result.blackboards,
    enemyState: result.enemyState,
    ...(result.enemyEffectiveStats ? { enemyEffectiveStats: result.enemyEffectiveStats } : {}),
    resonance: result.resonance,
    targetSummaries: result.targetSummaries,
    summonStats: result.summonStats,
    playerSurvival: result.playerSurvival,
    teamShieldRemaining: result.teamShieldRemaining,
    customizerSnapshots: result.customizerSnapshots,
    energyByActor: result.energyByActor,
    permanentLiquidByActor: result.permanentLiquidByActor,
    ...(result.resourcePolicy ? { resourcePolicy: result.resourcePolicy } : {}),
    ...(result.reactorMode ? { reactorMode: result.reactorMode } : {}),
    ...(result.sharedReactorEnergy !== undefined ? { sharedReactorEnergy: result.sharedReactorEnergy } : {}),
    ...(result.sharedReactorTier !== undefined ? { sharedReactorTier: result.sharedReactorTier } : {}),
    ...(result.sharedReactorElements ? { sharedReactorElements: result.sharedReactorElements } : {}),
    finalTeamResources: result.finalTeamResources,
    ...(result.resourceLedger ? { resourceLedger: result.resourceLedger } : {}),
    ...(contribution ? { contribution } : {}),
    ...(result.hudSnapshots ? { hudSnapshots: result.hudSnapshots } : {}),
    ...(modeReport ? { modeReport } : {}),
    ...(offensiveAssistAudit ? { offensiveAssistAudit } : {}),
    mcSummary,
    ...(mcWorkerCount !== undefined ? { mcWorkerCount } : {}),
    abComparison,
    timeline,
    eventRows,
    columns,
  };
  return { payload, transferList };
}

export interface EnsureShardsResult {
  readonly loadedCharIds: readonly string[];
  readonly loadedEnemyIds: readonly string[];
  readonly fetchedCharIds: readonly string[];
  readonly fetchedEnemyIds: readonly string[];
}

export interface InitPackResult {
  readonly manifest: CombatManifest;
  readonly availableCharIds: readonly string[];
  readonly availableEnemyIds: readonly string[];
  readonly loadedCharIds: readonly string[];
  readonly loadedEnemyIds: readonly string[];
}

export function collectScenariosShardIds(
  scenarios: readonly CombatScenario[],
): { readonly charIds: readonly string[]; readonly enemyIds: readonly string[] } {
  const charSet = new Set<string>();
  const enemySet = new Set<string>();
  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i]!;
    for (let j = 0; j < sc.roster.length; j++) {
      const cid = sc.roster[j]!.characterId;
      if (cid) charSet.add(cid);
    }
    if (sc.enemy?.enemyId) enemySet.add(sc.enemy.enemyId);
  }
  return {
    charIds: Array.from(charSet),
    enemyIds: Array.from(enemySet),
  };
}

export function collectScenarioShardIds(
  scenario: CombatScenario,
  compareScenario?: CombatScenario | null,
): { readonly charIds: readonly string[]; readonly enemyIds: readonly string[] } {
  const charSet = new Set<string>();
  const enemySet = new Set<string>();
  const collect = (sc: CombatScenario | null | undefined): void => {
    if (!sc) return;
    for (const member of sc.roster) {
      if (member.characterId) charSet.add(member.characterId);
    }
    if (sc.enemy?.enemyId) enemySet.add(sc.enemy.enemyId);
  };
  collect(scenario);
  collect(compareScenario);
  return {
    charIds: Array.from(charSet),
    enemyIds: Array.from(enemySet),
  };
}

/**
 * Pure zero-DOM on-demand lazy shard manager shared by the Web Worker and Node 24 tests (M3a).
 *
 * - `initPack()` fetches ONLY `manifest + core + affixIr` (plus optional explicit initial IDs),
 *   keeping cold-load payload around ~1.1 MB even when 21+ characters are compiled.
 * - `ensureShards()` lazily fetches only missing char/enemy shards with in-flight deduplication
 *   and caches them in memory keyed by ID until a new `packHash` is initialized.
 */
export class LazyShardPackManager {
  private readonly fetchJson: <T>(url: string, expectedSha?: string) => Promise<T>;
  private urls: CombatShardUrlMap | null = null;
  private manifest: CombatManifest | null = null;
  private core: CombatCore | null = null;
  private affixIr: AffixIrPack | null = null;
  private forwardChains: CombatForwardChainsPack | null = null;
  private chars: Record<string, CharacterCombatShard> = {};
  private enemies: Record<string, EnemyCombatShard> = {};
  private loadedPackView: LoadedCombatPack | null = null;
  private readonly inFlightChars = new Map<string, Promise<CharacterCombatShard>>();
  private readonly inFlightEnemies = new Map<string, Promise<EnemyCombatShard>>();
  private inFlightForwardChains: Promise<CombatForwardChainsPack | null> | null = null;

  constructor(fetchJson: <T>(url: string, expectedSha?: string) => Promise<T>) {
    this.fetchJson = fetchJson;
  }

  isInitialized(): boolean {
    return this.loadedPackView !== null;
  }

  getPack(): LoadedCombatPack | null {
    return this.loadedPackView;
  }

  getLoadedCharIds(): readonly string[] {
    return Object.keys(this.chars);
  }

  getLoadedEnemyIds(): readonly string[] {
    return Object.keys(this.enemies);
  }

  async initPack(
    urls: CombatShardUrlMap,
    expectedPackHash?: string | null,
    initialCharIds: readonly string[] = [],
    initialEnemyIds: readonly string[] = [],
  ): Promise<InitPackResult> {
    if (
      this.manifest &&
      this.core &&
      this.affixIr &&
      (!expectedPackHash || this.manifest.packHash === expectedPackHash)
    ) {
      this.urls = urls;
      if (initialCharIds.length > 0 || initialEnemyIds.length > 0) {
        await this.ensureShards(initialCharIds, initialEnemyIds);
      }
      return {
        manifest: this.manifest,
        availableCharIds: Object.keys(urls.chars),
        availableEnemyIds: Object.keys(urls.enemies),
        loadedCharIds: this.getLoadedCharIds(),
        loadedEnemyIds: this.getLoadedEnemyIds(),
      };
    }

    const manifest = await this.fetchJson<CombatManifest>(urls.manifest);
    const v = validateManifest(manifest);
    if (!v.ok) {
      throw new Error(`Invalid combat manifest: ${v.issues.map((i) => i.code).join(', ')}`);
    }
    if (expectedPackHash && manifest.packHash !== expectedPackHash) {
      throw new Error(
        `Pack hash mismatch: manifest=${manifest.packHash} expected=${expectedPackHash}`,
      );
    }

    const [core, affixIr] = await Promise.all([
      this.fetchJson<CombatCore>(urls.core, manifest.shards.core.sha256),
      this.fetchJson<AffixIrPack>(urls.affixIr, manifest.shards.affixIr.sha256),
    ]);

    if (core.schemaVersion !== manifest.schemaVersion || affixIr.schemaVersion !== manifest.schemaVersion ||
        core.rulesVersion !== manifest.rulesVersion) throw new Error('Combat pack version mismatch');
    this.urls = urls;
    this.manifest = manifest;
    this.core = core;
    this.affixIr = affixIr;
    this.chars = {};
    this.enemies = {};
    this.forwardChains = null;
    this.inFlightChars.clear();
    this.inFlightEnemies.clear();
    this.inFlightForwardChains = null;
    this.loadedPackView = {
      manifest: this.manifest,
      core: this.core,
      affixIr: this.affixIr,
      chars: this.chars,
      enemies: this.enemies,
    };

    if (initialCharIds.length > 0 || initialEnemyIds.length > 0) {
      await this.ensureShards(initialCharIds, initialEnemyIds);
    }

    return {
      manifest,
      availableCharIds: Object.keys(urls.chars),
      availableEnemyIds: Object.keys(urls.enemies),
      loadedCharIds: this.getLoadedCharIds(),
      loadedEnemyIds: this.getLoadedEnemyIds(),
    };
  }

  async ensureShards(
    charIds: readonly string[],
    enemyIds: readonly string[],
  ): Promise<EnsureShardsResult> {
    if (!this.loadedPackView) {
      throw new Error('Combat pack has not been initialized yet');
    }
    const fetchedCharIds: string[] = [];
    const fetchedEnemyIds: string[] = [];
    const tasks: Promise<unknown>[] = [];

    const uniqueChars = Array.from(new Set(charIds));
    for (const cid of uniqueChars) {
      if (this.chars[cid]) continue;
      if (!this.urls) throw new Error('Combat pack has not been initialized yet');
      const url = this.urls.chars[cid];
      if (!url) throw new Error('Missing chars shard ' + cid);
      let promise = this.inFlightChars.get(cid);
      if (!promise) {
        fetchedCharIds.push(cid);
        promise = this.fetchJson<CharacterCombatShard>(url, this.manifest!.shards.chars[cid]!.sha256)
          .then((shard) => {
            if (shard.characterId !== cid || shard.schemaVersion !== this.manifest?.schemaVersion)
              throw new Error('Invalid chars shard ' + cid);
            this.chars[cid] = shard;
            this.inFlightChars.delete(cid);
            return shard;
          })
          .catch((err) => {
            this.inFlightChars.delete(cid);
            throw err;
          });
        this.inFlightChars.set(cid, promise);
      }
      tasks.push(promise);
    }

    const uniqueEnemies = Array.from(new Set(enemyIds));
    for (const eid of uniqueEnemies) {
      if (this.enemies[eid]) continue;
      if (!this.urls) throw new Error('Combat pack has not been initialized yet');
      const url = this.urls.enemies[eid];
      if (!url) throw new Error('Missing enemies shard ' + eid);
      let promise = this.inFlightEnemies.get(eid);
      if (!promise) {
        fetchedEnemyIds.push(eid);
        promise = this.fetchJson<EnemyCombatShard>(url, this.manifest!.shards.enemies[eid]!.sha256)
          .then((shard) => {
            if (shard.enemyId !== eid || shard.schemaVersion !== this.manifest?.schemaVersion)
              throw new Error('Invalid enemies shard ' + eid);
            this.enemies[eid] = shard;
            this.inFlightEnemies.delete(eid);
            return shard;
          })
          .catch((err) => {
            this.inFlightEnemies.delete(eid);
            throw err;
          });
        this.inFlightEnemies.set(eid, promise);
      }
      tasks.push(promise);
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }

    return {
      loadedCharIds: this.getLoadedCharIds(),
      loadedEnemyIds: this.getLoadedEnemyIds(),
      fetchedCharIds,
      fetchedEnemyIds,
    };
  }

  async ensureForwardChains(): Promise<CombatForwardChainsPack | null> {
    if (this.forwardChains) return this.forwardChains;
    if (!this.urls?.forwardChains || !this.manifest || !this.loadedPackView) return null;
    if (!this.inFlightForwardChains) {
      const expectedSha = this.manifest.optionalShards?.forwardChains?.sha256;
      this.inFlightForwardChains = this.fetchJson<CombatForwardChainsPack>(
        this.urls.forwardChains,
        expectedSha,
      )
        .then((fc) => {
          this.forwardChains = fc;
          this.loadedPackView = {
            ...this.loadedPackView!,
            forwardChains: fc,
          };
          this.inFlightForwardChains = null;
          return fc;
        })
        .catch(() => {
          this.inFlightForwardChains = null;
          return null;
        });
    }
    return this.inFlightForwardChains;
  }

  /**
   * Exports already-fetched pack objects (full base or shard delta) so auxiliary
   * pool workers can be hydrated with zero duplicate HTTP requests (M5b).
   */
  exportSnapshot(options?: ExportPackSnapshotOptions): CombatPackSnapshot {
    if (!this.manifest || !this.core || !this.affixIr) {
      throw new Error('Combat pack has not been initialized yet');
    }
    const includeBase = options?.includeBase !== false;
    const chars: Record<string, CharacterCombatShard> = {};
    if (options?.charIds) {
      for (let i = 0; i < options.charIds.length; i++) {
        const cid = options.charIds[i]!;
        const sh = this.chars[cid];
        if (sh) chars[cid] = sh;
      }
    } else {
      for (const [cid, sh] of Object.entries(this.chars)) {
        chars[cid] = sh;
      }
    }
    const enemies: Record<string, EnemyCombatShard> = {};
    if (options?.enemyIds) {
      for (let i = 0; i < options.enemyIds.length; i++) {
        const eid = options.enemyIds[i]!;
        const sh = this.enemies[eid];
        if (sh) enemies[eid] = sh;
      }
    } else {
      for (const [eid, sh] of Object.entries(this.enemies)) {
        enemies[eid] = sh;
      }
    }
    return includeBase
      ? {
          packHash: this.manifest.packHash,
          manifest: this.manifest,
          core: this.core,
          affixIr: this.affixIr,
          ...(this.forwardChains ? { forwardChains: this.forwardChains } : {}),
          chars,
          enemies,
        }
      : {
          packHash: this.manifest.packHash,
          ...(this.forwardChains ? { forwardChains: this.forwardChains } : {}),
          chars,
          enemies,
        };
  }

  /**
   * Hydrates an auxiliary worker directly from a primary-exported CombatPackSnapshot
   * (full base or incremental shard delta) with zero network fetches (M5b).
   */
  hydrateSnapshot(snapshot: CombatPackSnapshot): HydratePackSnapshotResult {
    const schema = snapshot.manifest?.schemaVersion ?? this.manifest?.schemaVersion;
    if (snapshot.core && (snapshot.core.schemaVersion !== schema ||
        snapshot.core.rulesVersion !== snapshot.manifest?.rulesVersion || snapshot.affixIr?.schemaVersion !== schema))
      throw new Error('Invalid snapshot version');
    for (const [id, shard] of Object.entries(snapshot.chars))
      if (shard.characterId !== id || shard.schemaVersion !== schema) throw new Error('Invalid character snapshot ' + id);
    for (const [id, shard] of Object.entries(snapshot.enemies))
      if (shard.enemyId !== id || shard.schemaVersion !== schema) throw new Error('Invalid enemy snapshot ' + id);
    const hasBase =
      snapshot.manifest !== undefined &&
      snapshot.core !== undefined &&
      snapshot.affixIr !== undefined;

    if (hasBase) {
      const v = validateManifest(snapshot.manifest!);
      if (!v.ok) {
        throw new Error(`Invalid combat manifest: ${v.issues.map((i) => i.code).join(', ')}`);
      }
      if (snapshot.manifest!.packHash !== snapshot.packHash) {
        throw new Error(
          `Snapshot packHash mismatch: manifest=${snapshot.manifest!.packHash} snapshot=${snapshot.packHash}`,
        );
      }
      if (!this.manifest || this.manifest.packHash !== snapshot.packHash) {
        this.chars = {};
        this.enemies = {};
        this.inFlightChars.clear();
        this.inFlightEnemies.clear();
      }
      this.manifest = snapshot.manifest!;
      this.core = snapshot.core!;
      this.affixIr = snapshot.affixIr!;
      this.loadedPackView = {
        manifest: this.manifest,
        core: this.core,
        affixIr: this.affixIr,
        chars: this.chars,
        enemies: this.enemies,
      };
    } else {
      if (!this.manifest || !this.loadedPackView) {
        throw new Error('Cannot apply delta pack snapshot before base hydration');
      }
      if (this.manifest.packHash !== snapshot.packHash) {
        throw new Error(
          `Delta snapshot packHash mismatch: hydrated=${this.manifest.packHash} snapshot=${snapshot.packHash}`,
        );
      }
    }

    for (const [cid, sh] of Object.entries(snapshot.chars)) {
      this.chars[cid] = sh;
    }
    for (const [eid, sh] of Object.entries(snapshot.enemies)) {
      this.enemies[eid] = sh;
    }
    if (snapshot.forwardChains && this.loadedPackView) {
      this.forwardChains = snapshot.forwardChains;
      this.loadedPackView = {
        ...this.loadedPackView,
        forwardChains: snapshot.forwardChains,
      };
    }

    return {
      packHash: this.manifest.packHash,
      loadedCharIds: this.getLoadedCharIds(),
      loadedEnemyIds: this.getLoadedEnemyIds(),
    };
  }
}

// ── M5b Unified Deterministic Parallel Pool Primitives ────────────────────────

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile|Mobi/i;

/**
 * Resolves browser multi-worker pool size per M5b charter:
 * - Default cap: `clamp(min(4, hardwareConcurrency), 1, 4)`
 * - Low-core (`hardwareConcurrency <= 2`), low-memory (`deviceMemory <= 2`),
 *   or weak mobile devices automatically degrade to `W = 1` (primary worker only).
 * - Explicit `maxWorkersOverride` clamps to `[1, 4]` for testing or manual tuning.
 */
export function resolveBrowserPoolConcurrency(env?: PoolConcurrencyEnv): number {
  if (env?.maxWorkersOverride !== undefined && Number.isFinite(env.maxWorkersOverride)) {
    return Math.max(1, Math.min(4, Math.trunc(env.maxWorkersOverride)));
  }
  const cores = Math.max(1, Math.trunc(env?.hardwareConcurrency ?? 1));
  if (cores <= 2) return 1;
  if (env?.deviceMemory !== undefined && env.deviceMemory <= 2) return 1;
  if (
    env?.userAgent &&
    MOBILE_UA_RE.test(env.userAgent) &&
    (cores <= 4 || (env.deviceMemory !== undefined && env.deviceMemory <= 4))
  ) {
    return 1;
  }
  return Math.max(1, Math.min(4, cores));
}

/**
 * Generates the exact SplitMix64(seedBase) uint32 seed sequence used by
 * runtime.ts `runMonteCarloSimulation()` and partitions it across W workers.
 * Because every iteration gets the identical seed regardless of W, parallel
 * runs produce 100% bit-identical statistics vs single-thread runs.
 */
export function partitionMonteCarloJobs(
  seedBase: number,
  totalRuns: number,
  workerCount: number,
): readonly MonteCarloChunkJob[] {
  const n = Math.max(1, Math.trunc(totalRuns));
  const w = Math.max(1, Math.min(n, Math.trunc(workerCount)));
  const seedGen = new SplitMix64(seedBase);
  const allSeeds = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    allSeeds[i] = seedGen.nextUint32();
  }

  const jobs: MonteCarloChunkJob[] = [];
  const baseSize = Math.floor(n / w);
  const rem = n % w;
  let offset = 0;
  for (let i = 0; i < w; i++) {
    const count = baseSize + (i < rem ? 1 : 0);
    jobs.push({
      chunkIndex: i,
      startIndex: offset,
      count,
      seeds: allSeeds.slice(offset, offset + count),
    });
    offset += count;
  }
  return jobs;
}

export interface MonteCarloChunkStepOutcome {
  readonly done: boolean;
  readonly completed: number;
  readonly total: number;
  readonly result?: MonteCarloChunkResult;
}

export interface MonteCarloChunkStepper {
  readonly total: number;
  step(maxIterations: number): MonteCarloChunkStepOutcome;
  abort(): MonteCarloChunkResult;
}

/**
 * Cooperative chunk stepper allowing Web Workers to emit streaming progress and
 * handle `CANCEL_JOB` between micro-slices while sharing one precomputed context.
 */
export function createMonteCarloChunkStepper(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  job: MonteCarloChunkJob,
): MonteCarloChunkStepper {
  const t0 = performance.now();
  const report = validateScenario(scenario, pack);
  if (!report.ok || job.count <= 0) {
    const emptyRes: MonteCarloChunkResult = {
      chunkIndex: job.chunkIndex,
      startIndex: job.startIndex,
      damages: new Float64Array(0),
      dpsValues: new Float64Array(0),
      elapsedMs: performance.now() - t0,
      cancelled: false,
    };
    return {
      total: 0,
      step: () => ({ done: true, completed: 0, total: 0, result: emptyRes }),
      abort: () => ({ ...emptyRes, cancelled: true }),
    };
  }

  const baseOpts = buildPrecomputedSimOptions(scenario, pack, true);
  const total = job.count;
  const firstBreakMs = new Float64Array(total).fill(NaN);
  const damages = new Float64Array(total);
  const dpsValues = new Float64Array(total);
  let cursor = 0;

  return {
    total,
    step(maxIterations: number): MonteCarloChunkStepOutcome {
      const limit = Math.min(total, cursor + Math.max(1, Math.trunc(maxIterations)));
      if (cursor < limit) {
        runSimulation(scenario, pack, {
          ...baseOpts,
          minimalMetricsOnly: true,
          critPolicyOverride: CRIT_POLICY.Roll,
          mcBatch: {
            seeds: job.seeds,
            startIndex: cursor,
            endIndex: limit,
            damages,
            firstBreakMs,
            dpsValues,
          },
        });
        cursor = limit;
      }
      if (cursor >= total) {
        return {
          done: true,
          completed: total,
          total,
          result: {
            chunkIndex: job.chunkIndex,
            startIndex: job.startIndex,
            damages,
            firstBreakMs,
            dpsValues,
            elapsedMs: performance.now() - t0,
            cancelled: false,
          },
        };
      }
      return { done: false, completed: cursor, total };
    },
    abort(): MonteCarloChunkResult {
      return {
        chunkIndex: job.chunkIndex,
        startIndex: job.startIndex,
        firstBreakMs: firstBreakMs.slice(0, cursor),
        damages: damages.slice(0, cursor),
        dpsValues: dpsValues.slice(0, cursor),
        elapsedMs: performance.now() - t0,
        cancelled: true,
      };
    },
  };
}

/**
 * Executes a single Monte Carlo chunk synchronously using exact precomputed context + seed sequence,
 * returning Transferable Float64Array buffers (`totalPopupDamage` & `dps`) matching
 * runtime.ts `runMonteCarloSimulation()` bit-for-bit.
 */
export function executeMonteCarloChunk(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  job: MonteCarloChunkJob,
): MonteCarloChunkResult {
  const stepper = createMonteCarloChunkStepper(scenario, pack, job);
  return stepper.step(Math.max(1, job.count)).result!;
}

function percentileSortedF64(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx]!;
}

/**
 * Deterministically merges parallel Monte Carlo chunks in chunkIndex order
 * so summation order is 100% bit-identical to single-thread `runMonteCarloSimulation()`.
 */
export function mergeMonteCarloChunks(
  chunks: readonly MonteCarloChunkResult[],
  seedBase: number,
  wallElapsedMs: number,
): MonteCarloSummary {
  const ordered = [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
  let total = 0;
  for (let i = 0; i < ordered.length; i++) total += ordered[i]!.damages.length;

  const breaks = new Float64Array(total).fill(NaN);
  const allDmg = new Float64Array(total);
  const allDps = new Float64Array(total);
  let cursor = 0;
  let sumDmg = 0;
  let sumDps = 0;
  for (let i = 0; i < ordered.length; i++) {
    const c = ordered[i]!;
    if (c.firstBreakMs) breaks.set(c.firstBreakMs, cursor);
    allDmg.set(c.damages, cursor);
    allDps.set(c.dpsValues, cursor);
    for (let j = 0; j < c.damages.length; j++) {
      sumDmg += c.damages[j]!;
      sumDps += c.dpsValues[j]!;
    }
    cursor += c.damages.length;
  }

  allDmg.sort();
  allDps.sort();
  return {
    firstBreak: summarizeBreaks(breaks),
    iterations: total,
    seedBase,
    elapsedMs: wallElapsedMs,
    meanDamage: total > 0 ? sumDmg / total : 0,
    medianDamage: percentileSortedF64(allDmg, 0.5),
    p5Damage: percentileSortedF64(allDmg, 0.05),
    p95Damage: percentileSortedF64(allDmg, 0.95),
    minDamage: allDmg[0] ?? 0,
    maxDamage: allDmg[total - 1] ?? 0,
    meanDps: total > 0 ? sumDps / total : 0,
    medianDps: percentileSortedF64(allDps, 0.5),
    p5Dps: percentileSortedF64(allDps, 0.05),
    p95Dps: percentileSortedF64(allDps, 0.95),
  };
}

/**
 * Deterministically partitions a candidate scenario batch across W workers while
 * preserving exact input indices for order-invariant merging.
 */
export function partitionCandidateBatch(
  scenarios: readonly CombatScenario[],
  workerCount: number,
): readonly CandidateBatchSlice[] {
  const n = scenarios.length;
  if (n === 0) return [];
  const w = Math.max(1, Math.min(n, Math.trunc(workerCount)));
  const base = Math.floor(n / w);
  const rem = n % w;
  const slices: CandidateBatchSlice[] = [];
  let cursor = 0;
  for (let i = 0; i < w; i++) {
    const len = base + (i < rem ? 1 : 0);
    slices.push({
      chunkIndex: i,
      startIndex: cursor,
      scenarios: scenarios.slice(cursor, cursor + len),
    });
    cursor += len;
  }
  return slices;
}

function canSharePrecomputedBase(a: CombatScenario, b: CombatScenario): boolean {
  // Only scheduling inputs may differ within a precomputed batch.
  const key = ({ commands, switchCommands, ...base }: CombatScenario) => JSON.stringify(base);
  return key(a) === key(b);
}

export interface CandidateEvalBatchStepOutcome {
  readonly done: boolean;
  readonly completed: number;
  readonly total: number;
  readonly results?: readonly CandidateEvalMetric[];
  readonly elapsedMs?: number;
}

export interface CandidateEvalBatchStepper {
  readonly total: number;
  step(maxItems: number): CandidateEvalBatchStepOutcome;
  abort(): { readonly results: readonly CandidateEvalMetric[]; readonly elapsedMs: number };
}

/**
 * Cooperative stepper for Beam Search / candidate batch evaluation.
 * Shares `buildPrecomputedSimOptions` across homogeneous scenarios (e.g. one Beam Search ply).
 */
export function createCandidateEvalBatchStepper(
  scenarios: readonly CombatScenario[],
  pack: LoadedCombatPack,
  options?: { readonly skipCycleAudit?: boolean },
): CandidateEvalBatchStepper {
  const t0 = performance.now();
  const total = scenarios.length;
  const skipCycleAudit = Boolean(options?.skipCycleAudit);
  if (total === 0) {
    return {
      total: 0,
      step: () => ({ done: true, completed: 0, total: 0, results: [], elapsedMs: 0 }),
      abort: () => ({ results: [], elapsedMs: 0 }),
    };
  }
  const anchor = scenarios[0]!;
  let homogeneous = true;
  for (let i = 1; i < total; i++) {
    if (!canSharePrecomputedBase(anchor, scenarios[i]!)) {
      homogeneous = false;
      break;
    }
  }
  const sharedOpts = homogeneous ? buildPrecomputedSimOptions(anchor, pack, false) : undefined;
  const results: CandidateEvalMetric[] = new Array<CandidateEvalMetric>(total);
  let cursor = 0;

  return {
    total,
    step(maxItems: number): CandidateEvalBatchStepOutcome {
      const limit = Math.min(total, cursor + Math.max(1, Math.trunc(maxItems)));
      for (; cursor < limit; cursor++) {
        const sc = scenarios[cursor]!;
        const needCarry = !skipCycleAudit && sc.rotationMode === 'repeatable';
        const r = runSimulation(
          sc,
          pack,
          sharedOpts
            ? { ...sharedOpts, collectCarryOver: needCarry }
            : { collectTrace: false, skipValidation: false, collectCarryOver: needCarry },
        );
        results[cursor] = extractCandidateEvalMetric(sc, r, skipCycleAudit ? undefined : pack);
      }
      if (cursor >= total) {
        return {
          done: true,
          completed: total,
          total,
          results,
          elapsedMs: performance.now() - t0,
        };
      }
      return { done: false, completed: cursor, total };
    },
    abort() {
      return {
        results: results.slice(0, cursor),
        elapsedMs: performance.now() - t0,
      };
    },
  };
}

export function executeCandidateEvalBatch(
  scenarios: readonly CombatScenario[],
  pack: LoadedCombatPack,
): readonly CandidateEvalMetric[] {
  const stepper = createCandidateEvalBatchStepper(scenarios, pack);
  return stepper.step(Math.max(1, scenarios.length)).results ?? [];
}

export interface CombatWorkerRuntimeDeps {
  readonly fetchJson: <T>(url: string, expectedSha?: string) => Promise<T>;
  readonly postMessage: (msg: WorkerResponse, transfer?: ArrayBuffer[]) => void;
  readonly ringCapacity?: number;
  /** Optional slice yield scheduler (defaults to setTimeout(..., 0) for cooperative CANCEL_JOB). */
  readonly scheduleYield?: (fn: () => void) => void;
}

/**
 * Pure zero-DOM message handler powering both the browser Web Worker (`combat-sim.worker.ts`)
 * and in-process multi-worker unit tests (`combat-m5b.test.ts`).
 */
export function createCombatWorkerMessageHandler(deps: CombatWorkerRuntimeDeps): {
  readonly handleMessage: (req: WorkerRequest) => void;
  readonly packManager: LazyShardPackManager;
  readonly detailRing: EventDetailRingBuffer;
} {
  const packManager = new LazyShardPackManager(deps.fetchJson);
  const detailRing = new EventDetailRingBuffer(deps.ringCapacity ?? 8);
  const cancelledJobs = new Set<number>();
  const cancelledOrder: number[] = [];
  const jobAbortControllers = new Map<number, AbortController>();
  const yieldSlice =
    deps.scheduleYield ??
    ((fn: () => void) => {
      void yieldEventLoopSlice().then(fn);
    });

  const markCancelled = (jobId: number): void => {
    const ac = jobAbortControllers.get(jobId);
    if (ac) {
      ac.abort();
      jobAbortControllers.delete(jobId);
    }
    if (!cancelledJobs.has(jobId)) {
      cancelledJobs.add(jobId);
      cancelledOrder.push(jobId);
      if (cancelledOrder.length > 64) {
        const evicted = cancelledOrder.shift()!;
        cancelledJobs.delete(evicted);
      }
    }
  };

  const postErr = (reqId: number, code: string, err: unknown): void => {
    deps.postMessage({
      type: 'ERROR',
      reqId,
      code,
      message: err instanceof Error ? err.message : String(err),
    });
  };

  const handleMessage = (req: WorkerRequest): void => {
    if (!req || typeof req !== 'object') return;

    if (req.type === 'CANCEL_JOB') {
      markCancelled(req.jobId);
      deps.postMessage({ type: 'JOB_CANCELLED', reqId: req.reqId, jobId: req.jobId });
      return;
    }

    if (req.type === 'INIT_PACK') {
      packManager
        .initPack(
          req.urls,
          req.expectedPackHash,
          req.initialCharIds ?? [],
          req.initialEnemyIds ?? [],
        )
        .then((initRes) => {
          deps.postMessage({
            type: 'PACK_READY',
            reqId: req.reqId,
            packHash: initRes.manifest.packHash,
            schemaVersion: initRes.manifest.schemaVersion,
            rulesVersion: initRes.manifest.rulesVersion,
            gameBuild: initRes.manifest.gameBuild,
            charIds: initRes.availableCharIds,
            enemyIds: initRes.availableEnemyIds,
            loadedCharIds: initRes.loadedCharIds,
            loadedEnemyIds: initRes.loadedEnemyIds,
            fidelityRegistry: initRes.manifest.fidelityRegistry,
          });
        })
        .catch((err) => postErr(req.reqId, 'PACK_LOAD_FAILED', err));
      return;
    }

    if (req.type === 'ENSURE_SHARDS') {
      packManager
        .ensureShards(req.charIds, req.enemyIds)
        .then((res) => {
          deps.postMessage({
            type: 'SHARDS_READY',
            reqId: req.reqId,
            loadedCharIds: res.loadedCharIds,
            loadedEnemyIds: res.loadedEnemyIds,
            fetchedCharIds: res.fetchedCharIds,
            fetchedEnemyIds: res.fetchedEnemyIds,
          });
        })
        .catch((err) => postErr(req.reqId, 'SHARD_LOAD_FAILED', err));
      return;
    }

    if (req.type === 'GET_PACK_SNAPSHOT') {
      try {
        const snapshot = packManager.exportSnapshot({
          includeBase: req.includeBase,
          charIds: req.charIds,
          enemyIds: req.enemyIds,
        });
        deps.postMessage({ type: 'PACK_SNAPSHOT', reqId: req.reqId, snapshot });
      } catch (err) {
        postErr(req.reqId, 'PACK_SNAPSHOT_FAILED', err);
      }
      return;
    }

    if (req.type === 'HYDRATE_PACK_SNAPSHOT') {
      try {
        const res = packManager.hydrateSnapshot(req.snapshot);
        deps.postMessage({
          type: 'PACK_HYDRATED',
          reqId: req.reqId,
          packHash: res.packHash,
          loadedCharIds: res.loadedCharIds,
          loadedEnemyIds: res.loadedEnemyIds,
        });
      } catch (err) {
        postErr(req.reqId, 'PACK_HYDRATE_FAILED', err);
      }
      return;
    }

    if (req.type === 'GET_EVENT_DETAIL') {
      const detail = detailRing.getDetail(req.runId, req.eventSeq);
      deps.postMessage({ type: 'EVENT_DETAIL', reqId: req.reqId, detail });
      return;
    }

    if (req.type === 'GET_COMMAND_DETAIL') {
      const detail = detailRing.getCommandDetail(req.runId, req.commandId, req.query);
      deps.postMessage({ type: 'COMMAND_DETAIL', reqId: req.reqId, detail });
      return;
    }

    if (req.type === 'PROBE_LEGAL_ACTIONS_AT_MS') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const needed = collectScenarioShardIds(req.scenario);
      packManager
        .ensureShards(needed.charIds, needed.enemyIds)
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) {
            throw new Error('Combat pack not available after shard fetch');
          }
          const res = runSimulation(req.scenario, cachedPack, {
            collectTrace: false,
            probeAtWorldMs: {
              worldMs: req.worldMs,
              characterId: req.characterId,
            },
          });
          if (!res.actionProbe) {
            throw new Error('Failed to capture legal action probe');
          }
          deps.postMessage({
            type: 'LEGAL_ACTIONS_PROBED',
            reqId: req.reqId,
            probe: res.actionProbe,
          });
        })
        .catch((err) => postErr(req.reqId, 'ACTION_PROBE_FAILED', err));
      return;
    }

    if (req.type === 'RUN_MC_CHUNK') {
      const cachedPack = packManager.getPack();
      if (!cachedPack) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been hydrated yet');
        return;
      }
      try {
        const seeds =
          req.seeds instanceof Uint32Array ? req.seeds : new Uint32Array(req.seeds);
        const stepper = createMonteCarloChunkStepper(req.scenario, cachedPack, {
          chunkIndex: req.chunkIndex,
          startIndex: req.startIndex,
          count: req.count,
          seeds,
        });
        const sliceSize =
          req.progressStep !== undefined && req.progressStep > 0
            ? Math.trunc(req.progressStep)
            : Math.max(16, Math.min(64, Math.ceil(Math.max(1, req.count) / 8)));

        const postChunk = (res: MonteCarloChunkResult, cancelled: boolean): void => {
          deps.postMessage(
            {
              type: 'MC_CHUNK_DONE',
              reqId: req.reqId,
              jobId: req.jobId,
              chunkIndex: res.chunkIndex,
              startIndex: res.startIndex,
              cancelled,
              firstBreakMs: res.firstBreakMs,
              damages: res.damages,
              dpsValues: res.dpsValues,
              elapsedMs: res.elapsedMs,
            },
            [res.damages.buffer as ArrayBuffer, res.dpsValues.buffer as ArrayBuffer],
          );
        };
        const runSlice = (): void => {
          if (cancelledJobs.has(req.jobId)) {
            postChunk(stepper.abort(), true);
            return;
          }
          const out = stepper.step(sliceSize);
          if (out.done && out.result) {
            postChunk(out.result, false);
            return;
          }
          deps.postMessage({
            type: 'JOB_PROGRESS',
            reqId: req.reqId,
            jobId: req.jobId,
            chunkIndex: req.chunkIndex,
            completed: out.completed,
            total: out.total,
          });
          yieldSlice(runSlice);
        };
        runSlice();
      } catch (err) {
        postErr(req.reqId, 'MC_CHUNK_FAILED', err);
      }
      return;
    }

    if (req.type === 'RUN_EVAL_BATCH') {
      const cachedPack = packManager.getPack();
      if (!cachedPack) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been hydrated yet');
        return;
      }
      try {
        const chunkIndex = req.chunkIndex ?? 0;
        const stepper = createCandidateEvalBatchStepper(req.scenarios, cachedPack, {
          skipCycleAudit: req.skipCycleAudit,
        });
        const sliceSize =
          req.progressStep !== undefined && req.progressStep > 0
            ? Math.trunc(req.progressStep)
            : Math.max(4, Math.min(16, Math.ceil(Math.max(1, req.scenarios.length) / 4)));

        const postBatch = (results: readonly CandidateEvalMetric[], elapsedMs: number, cancelled: boolean): void => {
          deps.postMessage({
            type: 'EVAL_BATCH_DONE',
            reqId: req.reqId,
            jobId: req.jobId,
            chunkIndex,
            cancelled,
            results,
            elapsedMs,
          });
        };
        const runSlice = (): void => {
          if (cancelledJobs.has(req.jobId)) {
            const aborted = stepper.abort();
            postBatch(aborted.results, aborted.elapsedMs, true);
            return;
          }
          const sliceT0 = performance.now();
          let stepped = 0;
          let out: CandidateEvalBatchStepOutcome | null = null;
          while (stepped < sliceSize) {
            if (cancelledJobs.has(req.jobId)) {
              const aborted = stepper.abort();
              postBatch(aborted.results, aborted.elapsedMs, true);
              return;
            }
            out = stepper.step(1);
            stepped += 1;
            if (out.done && out.results) {
              postBatch(out.results, out.elapsedMs ?? 0, false);
              return;
            }
            if (performance.now() - sliceT0 >= 6) break;
          }
          if (out) {
            deps.postMessage({
              type: 'JOB_PROGRESS',
              reqId: req.reqId,
              jobId: req.jobId,
              chunkIndex,
              completed: out.completed,
              total: out.total,
            });
          }
          yieldSlice(runSlice);
        };
        runSlice();
      } catch (err) {
        postErr(req.reqId, 'EVAL_BATCH_FAILED', err);
      }
      return;
    }

    if (req.type === 'RUN_COMPACTION') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const needed = collectScenarioShardIds(req.scenario);
      packManager
        .ensureShards(needed.charIds, needed.enemyIds)
        .then(async () => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) {
            throw new Error('Combat pack not available after shard fetch');
          }
          const jobId = req.jobId;
          const result = await compactInSlices(req.scenario, cachedPack, {
            ...req.options,
            isCancelled: jobId !== undefined ? () => cancelledJobs.has(jobId) : undefined,
          });
          deps.postMessage({ type: 'COMPACTION_RESULT', reqId: req.reqId, result });
        })
        .catch((err) => postErr(req.reqId, 'COMPACTION_FAILED', err));
      return;
    }

    if (req.type === 'GET_OPTIMIZER_PALETTE') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const needed = collectScenarioShardIds(req.scenario);
      packManager
        .ensureShards(needed.charIds, needed.enemyIds)
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) {
            throw new Error('Combat pack not available after shard fetch');
          }
          const palette = extractOptimizerSkillPalette(req.scenario, cachedPack, req.options);
          deps.postMessage({ type: 'OPTIMIZER_PALETTE', reqId: req.reqId, palette });
        })
        .catch((err) => postErr(req.reqId, 'OPTIMIZER_PALETTE_FAILED', err));
      return;
    }

    if (req.type === 'VALIDATE_SCENARIO') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const struct = validateScenarioStructure(req.scenario);
      if (!struct.ok) {
        deps.postMessage({
          type: 'VALIDATION_RESULT',
          reqId: req.reqId,
          ok: false,
          issues: struct.issues,
        });
        return;
      }
      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const needed = collectScenarioShardIds(req.scenario);
      const validCharIds = needed.charIds.filter((cid) => cid in manifestChars);
      const validEnemyIds = needed.enemyIds.filter((eid) => eid in manifestEnemies);
      const fcTask = req.scenario.offensiveAssist
        ? packManager.ensureForwardChains()
        : Promise.resolve(null);
      Promise.all([packManager.ensureShards(validCharIds, validEnemyIds), fcTask])
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) {
            throw new Error('Combat pack not available after shard fetch');
          }
          const report = validateScenario(req.scenario, cachedPack);
          deps.postMessage({
            type: 'VALIDATION_RESULT',
            reqId: req.reqId,
            ok: report.ok,
            issues: report.issues,
          });
        })
        .catch((err) => postErr(req.reqId, 'VALIDATION_FAILED', err));
      return;
    }

    if (req.type === 'RUN_SIMULATION') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }

      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const needed = collectScenarioShardIds(req.scenario, req.compareScenario);
      const validCharIds = needed.charIds.filter((cid) => cid in manifestChars);
      const validEnemyIds = needed.enemyIds.filter((eid) => eid in manifestEnemies);
      const fcTask = req.scenario.offensiveAssist
        ? packManager.ensureForwardChains()
        : Promise.resolve(null);
      Promise.all([packManager.ensureShards(validCharIds, validEnemyIds), fcTask])
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) {
            throw new Error('Combat pack not available after shard fetch');
          }
          const t0 = performance.now();
          const { result, modeReport } = runRotationWithMode(req.scenario, cachedPack);
          detailRing.store(req.runId, result);

          let mcSummary: MonteCarloSummary | null = null;
          let mcWorkerCount: number | undefined;
          if (
            result.status === 'ok' &&
            !req.skipMonteCarlo &&
            (req.runMonteCarlo || req.scenario.rngMode === RNG_MODE.MonteCarlo1000)
          ) {
            mcSummary = runMonteCarloSimulation(
              req.scenario,
              cachedPack,
              req.mcIterations ?? 1000,
            );
            mcWorkerCount = 1;
          }

          let abComparison: AbComparisonSummary | null = null;
          if (result.status === 'ok' && req.compareScenario) {
            const baseRes = runSimulation(req.compareScenario, cachedPack);
            const diff = diffSimulationRuns(baseRes, result);
            const baselineContribution =
              baseRes.status === 'ok'
                ? buildRotationContributionSummary(req.compareScenario, baseRes, cachedPack)
                : undefined;
            const abReport =
              baseRes.status === 'ok'
                ? buildAbComparisonReport(
                    req.compareScenario,
                    baseRes,
                    req.scenario,
                    result,
                    cachedPack,
                    { contributionA: baselineContribution },
                  )
                : undefined;
            abComparison = {
              label: req.compareLabel ?? 'A/B',
              baselineFingerprint: baseRes.fingerprint,
              baselineMetrics: baseRes.metrics,
              ...(baselineContribution ? { baselineContribution } : {}),
              ...(abReport ? { report: abReport } : {}),
              deltaPopupDamage: result.metrics.totalPopupDamage - baseRes.metrics.totalPopupDamage,
              deltaDps: result.metrics.dps - baseRes.metrics.dps,
              deltaHitStops: result.metrics.hitStopCount - baseRes.metrics.hitStopCount,
              diff,
            };
          }

          const elapsedMs = performance.now() - t0;
          const { payload, transferList } = buildWorkerRunPayload(
            req.runId,
            req.scenario,
            cachedPack,
            result,
            elapsedMs,
            mcSummary,
            abComparison,
            mcWorkerCount,
            modeReport,
          );
          deps.postMessage({ type: 'RUN_RESULT', reqId: req.reqId, payload }, transferList);
        })
        .catch((err) => postErr(req.reqId, 'SIMULATION_CRASHED', err));
      return;
    }

    if (req.type === 'GET_CHAR_MACROS') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const neededChars = new Set<string>([req.characterId]);
      const neededEnemies = new Set<string>(['custom_dummy']);
      if (req.scenarioForAudit) {
        const sIds = collectScenarioShardIds(req.scenarioForAudit);
        for (const c of sIds.charIds) neededChars.add(c);
        for (const e of sIds.enemyIds) neededEnemies.add(e);
      }
      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const validChars = Array.from(neededChars).filter((c) => c in manifestChars);
      const validEnemies = Array.from(neededEnemies).filter((e) => e in manifestEnemies);
      Promise.all([packManager.ensureShards(validChars, validEnemies), packManager.ensureForwardChains()])
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) throw new Error('Combat pack not available');
          const entries = previewAllCharacterMacros(req.characterId, cachedPack, {
            loadout: req.loadout,
            offensiveAssist: req.offensiveAssist,
          });
          const offensiveAssistAudit = req.scenarioForAudit
            ? validateOffensiveAssistRotation(req.scenarioForAudit, cachedPack)
            : undefined;
          deps.postMessage({
            type: 'CHAR_MACROS_RESULT',
            reqId: req.reqId,
            characterId: req.characterId,
            entries,
            ...(offensiveAssistAudit ? { offensiveAssistAudit } : {}),
          });
        })
        .catch((err) => postErr(req.reqId, 'CHAR_MACROS_FAILED', err));
      return;
    }

    if (req.type === 'COMPARE_OFFENSIVE_ASSIST') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const needed = collectScenarioShardIds(req.scenario);
      const validChars = needed.charIds.filter((c) => c in manifestChars);
      const validEnemies = needed.enemyIds.filter((e) => e in manifestEnemies);
      Promise.all([packManager.ensureShards(validChars, validEnemies), packManager.ensureForwardChains()])
        .then(() => {
          const cachedPack = packManager.getPack();
          if (!cachedPack) throw new Error('Combat pack not available');
          const comparison = compareManualVsOffensiveAssist(req.scenario, cachedPack);
          deps.postMessage({
            type: 'OFFENSIVE_ASSIST_COMPARE_RESULT',
            reqId: req.reqId,
            comparison,
          });
        })
        .catch((err) => postErr(req.reqId, 'OFFENSIVE_ASSIST_COMPARE_FAILED', err));
      return;
    }

    if (req.type === 'RUN_MACRO_SEARCH') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const ac = new AbortController();
      if (cancelledJobs.has(req.jobId)) {
        ac.abort();
      } else {
        jobAbortControllers.set(req.jobId, ac);
      }
      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const needed = collectScenarioShardIds(req.scenario);
      const validChars = needed.charIds.filter((c) => c in manifestChars);
      const validEnemies = Array.from(
        new Set([...needed.enemyIds, 'custom_dummy']),
      ).filter((e) => e in manifestEnemies);
      Promise.all([packManager.ensureShards(validChars, validEnemies), packManager.ensureForwardChains()])
        .then(async () => {
          if (cancelledJobs.has(req.jobId)) ac.abort();
          const cachedPack = packManager.getPack();
          if (!cachedPack) throw new Error('Combat pack not available');
          const result = await runMacroRotationSearch(req.scenario, cachedPack, {
            ...req.options,
            signal: ac.signal,
            onProgress: (progress) => {
              if (ac.signal.aborted || cancelledJobs.has(req.jobId)) return;
              deps.postMessage({
                type: 'MACRO_SEARCH_PROGRESS',
                reqId: req.reqId,
                jobId: req.jobId,
                progress,
              });
            },
          });
          jobAbortControllers.delete(req.jobId);
          deps.postMessage({
            type: 'MACRO_SEARCH_RESULT',
            reqId: req.reqId,
            jobId: req.jobId,
            result,
          });
        })
        .catch((err) => {
          jobAbortControllers.delete(req.jobId);
          postErr(req.reqId, 'MACRO_SEARCH_FAILED', err);
        });
      return;
    }

    if (req.type === 'RUN_ROSTER_SOLVER') {
      if (!packManager.isInitialized()) {
        postErr(req.reqId, 'PACK_NOT_INITIALIZED', 'Combat pack has not been loaded yet');
        return;
      }
      const ac = new AbortController();
      if (cancelledJobs.has(req.jobId)) {
        ac.abort();
      } else {
        jobAbortControllers.set(req.jobId, ac);
      }
      const packBefore = packManager.getPack();
      const manifestChars = packBefore?.manifest.shards.chars ?? {};
      const manifestEnemies = packBefore?.manifest.shards.enemies ?? {};
      const ownedCharIds = Object.values(req.options.box.characters)
        .filter((c) => c.owned && c.characterId in manifestChars)
        .map((c) => c.characterId);
      const enemyIds = Array.from(
        new Set([
          req.options.stageA.enemy.enemyId,
          ...(req.options.stageB ? [req.options.stageB.enemy.enemyId] : []),
          'custom_dummy',
        ]),
      ).filter((e) => e in manifestEnemies);
      Promise.all([packManager.ensureShards(ownedCharIds, enemyIds), packManager.ensureForwardChains()])
        .then(async () => {
          if (cancelledJobs.has(req.jobId)) ac.abort();
          const cachedPack = packManager.getPack();
          if (!cachedPack) throw new Error('Combat pack not available');
          const result = await solveRosterFromBox(
            {
              ...req.options,
              signal: ac.signal,
              onProgress: (progress) => {
                if (ac.signal.aborted || cancelledJobs.has(req.jobId)) return;
                deps.postMessage({
                  type: 'ROSTER_SOLVER_PROGRESS',
                  reqId: req.reqId,
                  jobId: req.jobId,
                  progress,
                });
              },
            },
            cachedPack,
          );
          jobAbortControllers.delete(req.jobId);
          deps.postMessage({
            type: 'ROSTER_SOLVER_RESULT',
            reqId: req.reqId,
            jobId: req.jobId,
            result,
          });
        })
        .catch((err) => {
          jobAbortControllers.delete(req.jobId);
          postErr(req.reqId, 'ROSTER_SOLVER_FAILED', err);
        });
      return;
    }
  };

  return { handleMessage, packManager, detailRing };
}
