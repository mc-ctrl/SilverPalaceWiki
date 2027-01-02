/**
 * Silver Palace Combat Simulator — Browser Multi-Worker Parallel Pool Client (M5b)
 *
 * Architecture (Docs/CombatSimulatorM5Plan.md §1.4 & §3.2):
 * - Resident Primary Worker (W0) boots on page load for fast ~1.35 MB cold start.
 * - Auxiliary Compute Workers (W1..W_{W-1}, W = clamp(min(4, cores), 1, 4)) spawn
 *   lazily on first heavy Monte Carlo or candidate batch job and hydrate via
 *   `GET_PACK_SNAPSHOT` -> `HYDRATE_PACK_SNAPSHOT` (zero duplicate HTTP fetches).
 * - Pure `Transferable ArrayBuffer` transport (zero COOP/COEP headers required).
 * - Automatic idle reclaim of auxiliary workers (default 60s), automatic graceful
 *   degradation to `W = 1` on low-core/mobile devices or worker spawn/runtime error,
 *   monotonic `runId` stale-response gating, and cooperative `CANCEL_JOB` abort.
 */

import {
  RNG_MODE,
  collectScenarioShardIds,
  collectScenariosShardIds,
  compareMacroCandidates,
  compareSolvedDualTeams,
  compareSolvedTeams,
  mergeMacroSearchRawOutcomes,
  mergeMonteCarloChunks,
  optimizeRotationBeamSearch,
  partitionCandidateBatch,
  partitionMonteCarloJobs,
  resolveBrowserPoolConcurrency,
  verifyCandidatesWithMonteCarlo,
  yieldEventLoopSlice,
  type ActionProbeResult,
  type BeamSearchOptions,
  type BeamSearchProgress,
  type BeamSearchResult,
  type CandidateEvalMetric,
  type CandidateMcVerificationEntry,
  type CombatPackSnapshot,
  type CombatScenario,
  type CombatShardUrlMap,
  type ComboMacroDef,
  type ComboMacroPreviewMetrics,
  type CommandDetailPayload,
  type CommandDetailQueryOptions,
  type CompactionOptions,
  type EquipmentShortfallSummary,
  type EvaluatedRotationCandidate,
  type EventDetailPayload,
  type ExtractPaletteOptions,
  type LoadoutSlotCode,
  type MacroSearchCandidate,
  type MacroSearchOptions,
  type MacroSearchRawOutcome,
  type MacroSearchResult,
  type MonteCarloChunkResult,
  type MonteCarloSummary,
  type OffensiveAssistAuditReport,
  type OffensiveAssistComparison,
  type OptimizerSkillMetadata,
  type PoolConcurrencyEnv,
  type RosterLoadout,
  type RosterSolverFailureReason,
  type RosterSolverOptions,
  type RosterSolverPhase,
  type RosterSolverResult,
  type RotationCompactionResult,
  type SerializedExclusivePool,
  type SolvedDualTeamEntry,
  type SolvedTeamEntry,
  type ValidationReport,
  type WorkerRequest,
  type WorkerResponse,
  type WorkerRunPayload,
} from '../../combat/index.ts';
import type { EnsureShardsAck, PackReadyMeta, RunRequestOptions, WorkerLike } from './worker-client.ts';

export const DEFAULT_POOL_IDLE_TIMEOUT_MS = 60_000;
export const DEFAULT_MC_PARALLEL_THRESHOLD = 200;
export const DEFAULT_EVAL_BATCH_PARALLEL_THRESHOLD = 16;

export interface PoolProgressEvent {
  readonly jobId: number;
  readonly completed: number;
  readonly total: number;
  readonly workers: number;
}

export interface PoolStatusSnapshot {
  readonly maxWorkers: number;
  readonly activeWorkers: number;
  readonly auxWorkersAlive: number;
  readonly degradedToSingle: boolean;
  readonly lastJobWorkerCount: number;
}

export interface PoolRunRequestOptions extends RunRequestOptions {
  /** Called immediately once single-trace + A/B diff finishes, before parallel MC completes. */
  readonly onBaseResult?: (payload: WorkerRunPayload) => void;
  /** Streaming Monte Carlo progress callback aggregated across active pool workers. */
  readonly onMcProgress?: (progress: PoolProgressEvent) => void;
  /** Called if Monte Carlo was explicitly cancelled while keeping the base trace result. */
  readonly onMcCancelled?: () => void;
  /** Optional override for worker slice size (iterations per progress report / cancel yield). */
  readonly mcProgressStep?: number;
}

export interface ParallelMonteCarloOptions {
  readonly onProgress?: (progress: PoolProgressEvent) => void;
  readonly progressStep?: number;
  /** Internal jobId override when orchestrated by `run()`. */
  readonly jobId?: number;
}

export interface ParallelMonteCarloOutcome {
  readonly summary: MonteCarloSummary | null;
  readonly cancelled: boolean;
  readonly workerCountUsed: number;
  readonly workerElapsedMs: readonly number[];
  readonly fallbackTriggered: boolean;
}

export interface ParallelEvalBatchOptions {
  readonly forceParallel?: boolean;
  readonly needForwardChains?: boolean;
  readonly skipCycleAudit?: boolean;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: PoolProgressEvent) => void;
  readonly onCancelAck?: (ackAtMs: number) => void;
  readonly progressStep?: number;
  readonly jobId?: number;
}

export interface ParallelEvalSlotStats {
  readonly slotId: number;
  readonly isPrimary: boolean;
  readonly claimed: number;
  readonly completed: number;
}

export interface ParallelEvalBatchOutcome {
  readonly results: readonly CandidateEvalMetric[];
  readonly cancelled: boolean;
  readonly workerCountUsed: number;
  readonly elapsedMs: number;
  readonly fallbackTriggered: boolean;
  readonly slotStats?: readonly ParallelEvalSlotStats[];
}

export type PoolSearchKind = 'macro_search' | 'roster_solver' | 'compaction';

export interface PoolSlotWorkStats {
  readonly slotId: number;
  readonly isPrimary: boolean;
  readonly coarseClaimed: number;
  readonly coarseCompleted: number;
  readonly refineClaimed: number;
  readonly refineCompleted: number;
  readonly pairClaimed: number;
  readonly pairCompleted: number;
  readonly totalClaimed: number;
  readonly totalCompleted: number;
}

export interface PoolCancelTiming {
  readonly clickedAtMs: number | null;
  readonly ackAtMs: number | null;
  readonly computeStoppedAtMs: number | null;
  readonly nextTaskStartedAtMs: number | null;
  readonly ackLatencyMs: number | null;
  readonly stopLatencyMs: number | null;
  readonly cancelPhase: string | null;
  readonly preCancelled: boolean;
  readonly cancelledSlots: number;
  readonly ackedSlots: number;
  readonly revokedQueuedTasks: number;
  readonly lateMessagesDropped: number;
}

export interface PoolSearchDiagnostics {
  readonly kind: PoolSearchKind;
  readonly taskId: number;
  readonly startedAtMs: number;
  readonly finishedAtMs: number;
  readonly workerCountUsed: number;
  readonly maxActiveWorkersObserved: number;
  readonly fallbackTriggered: boolean;
  readonly cancelled: boolean;
  readonly stagesSeen: readonly string[];
  readonly slots: readonly PoolSlotWorkStats[];
  readonly cancel: PoolCancelTiming;
}

export interface CombatWorkerPoolOptions {
  /** Optional pre-created Primary Worker (useful in unit tests). */
  readonly primaryWorker?: WorkerLike;
  /** Factory for creating Primary (if omitted) and lazily-spawned Auxiliary Workers. */
  readonly workerFactory?: () => WorkerLike;
  /** Explicit max worker count override (clamped to 1..4). */
  readonly maxWorkers?: number;
  /** Optional environment override for concurrency policy (useful in unit tests). */
  readonly concurrencyEnv?: PoolConcurrencyEnv;
  /** Idle timeout before auxiliary workers are reclaimed via `terminate()` (default 60s). */
  readonly idleTimeoutMs?: number;
  /** Minimum MC iterations to engage auxiliary workers (default 200). */
  readonly mcParallelThreshold?: number;
  /** Minimum batch size to engage auxiliary workers for `evaluateCandidateBatch` (default 16). */
  readonly evalBatchParallelThreshold?: number;
  /** Reactive callback fired whenever pool worker count or fallback state changes. */
  readonly onStatusChange?: (status: PoolStatusSnapshot) => void;
  /** Optional callback fired whenever search/cancel diagnostics update. */
  readonly onDiagnosticsChange?: (diag: PoolSearchDiagnostics) => void;
}

type ProgressMsg = Extract<
  WorkerResponse,
  { readonly type: 'JOB_PROGRESS' | 'MACRO_SEARCH_PROGRESS' | 'ROSTER_SOLVER_PROGRESS' }
>;

interface PendingSlotRequest {
  readonly resolve: (res: WorkerResponse) => void;
  readonly reject: (err: Error) => void;
  readonly onProgress?: (msg: ProgressMsg) => void;
}

interface ManagedWorkerSlot {
  readonly id: number;
  readonly isPrimary: boolean;
  readonly worker: WorkerLike;
  readonly pending: Map<number, PendingSlotRequest>;
  alive: boolean;
  hydratedPackHash: string | null;
  hydratedForwardChains: boolean;
  readonly hydratedCharIds: Set<string>;
  readonly hydratedEnemyIds: Set<string>;
}

function defaultWorkerFactory(): WorkerLike {
  return new Worker(new URL('./combat-sim.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
}

function detectBrowserConcurrencyEnv(): PoolConcurrencyEnv {
  if (typeof navigator === 'undefined') {
    return { hardwareConcurrency: 1 };
  }
  const nav = navigator as Navigator & { readonly deviceMemory?: number };
  return {
    hardwareConcurrency: nav.hardwareConcurrency || 1,
    userAgent: nav.userAgent,
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
  };
}

export class CombatWorkerPoolClient {
  private readonly workerFactory: () => WorkerLike;
  private readonly configuredMaxWorkers: number;
  private readonly idleTimeoutMs: number;
  private readonly mcParallelThreshold: number;
  private readonly evalBatchParallelThreshold: number;
  private readonly onStatusChange?: (status: PoolStatusSnapshot) => void;
  private readonly onDiagnosticsChange?: (diag: PoolSearchDiagnostics) => void;

  private readonly primary: ManagedWorkerSlot;
  private auxSlots: ManagedWorkerSlot[] = [];
  private nextSlotId = 1;
  private nextReqId = 1;
  private nextJobId = 1;
  private autoTaskSeq = 1;
  private latestRunId = 0;

  private readonly lastDiagnosticsByKind = new Map<PoolSearchKind, PoolSearchDiagnostics>();
  private readonly diagnosticsHistory: PoolSearchDiagnostics[] = [];
  private readonly pendingCancelClickByKind = new Map<
    PoolSearchKind,
    { readonly taskId: number; readonly clickedAtMs: number }
  >();
  private readonly pendingNextStartByKind = new Map<PoolSearchKind, number>();
  private readonly activeLateDropCounters = new Map<string, () => void>();

  private primaryPackHash: string | null = null;
  private readonly primaryAvailableChars = new Set<string>();
  private readonly primaryAvailableEnemies = new Set<string>();
  private readonly primaryLoadedChars = new Set<string>();
  private readonly primaryLoadedEnemies = new Set<string>();

  private degradedToSingle = false;
  private lastJobWorkerCount = 1;
  private activeParallelJobs = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  private readonly activeJobs = new Map<
    number,
    {
      readonly slots: Set<ManagedWorkerSlot>;
      cancelled: boolean;
    }
  >();
  private activeRunMcJobId: number | null = null;

  constructor(options?: CombatWorkerPoolOptions) {
    this.workerFactory = options?.workerFactory ?? defaultWorkerFactory;
    this.idleTimeoutMs = Math.max(10, options?.idleTimeoutMs ?? DEFAULT_POOL_IDLE_TIMEOUT_MS);
    this.mcParallelThreshold = Math.max(
      1,
      options?.mcParallelThreshold ?? DEFAULT_MC_PARALLEL_THRESHOLD,
    );
    this.evalBatchParallelThreshold = Math.max(
      1,
      options?.evalBatchParallelThreshold ?? DEFAULT_EVAL_BATCH_PARALLEL_THRESHOLD,
    );
    this.onStatusChange = options?.onStatusChange;
    this.onDiagnosticsChange = options?.onDiagnosticsChange;

    const env = options?.concurrencyEnv ?? detectBrowserConcurrencyEnv();
    this.configuredMaxWorkers = resolveBrowserPoolConcurrency({
      ...env,
      maxWorkersOverride: options?.maxWorkers ?? env.maxWorkersOverride,
    });

    const primaryWorker = options?.primaryWorker ?? this.workerFactory();
    this.primary = this.createSlot(primaryWorker, true);
  }

  private createSlot(worker: WorkerLike, isPrimary: boolean): ManagedWorkerSlot {
    const slot: ManagedWorkerSlot = {
      id: this.nextSlotId++,
      isPrimary,
      worker,
      pending: new Map(),
      alive: true,
      hydratedPackHash: null,
      hydratedForwardChains: false,
      hydratedCharIds: new Set(),
      hydratedEnemyIds: new Set(),
    };

    worker.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      const entry = slot.pending.get(msg.reqId);
      if (!entry) return;
      if (
        msg.type === 'JOB_PROGRESS' ||
        msg.type === 'MACRO_SEARCH_PROGRESS' ||
        msg.type === 'ROSTER_SOLVER_PROGRESS'
      ) {
        entry.onProgress?.(msg);
        return;
      }
      slot.pending.delete(msg.reqId);
      if (msg.type === 'ERROR') {
        entry.reject(new Error(`[${msg.code}] ${msg.message}`));
      } else {
        entry.resolve(msg);
      }
    });

    worker.addEventListener('error', (ev) => {
      slot.alive = false;
      const err = new Error(ev.message || 'Combat simulation worker crashed');
      for (const entry of slot.pending.values()) {
        entry.reject(err);
      }
      slot.pending.clear();
      if (!isPrimary) {
        this.removeAuxSlot(slot);
      }
    });

    return slot;
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getPoolStatus());
  }

  getPoolStatus(): PoolStatusSnapshot {
    const auxAlive = this.auxSlots.filter((s) => s.alive).length;
    const effectiveMax = this.degradedToSingle ? 1 : this.configuredMaxWorkers;
    return {
      maxWorkers: effectiveMax,
      activeWorkers: (this.primary.alive ? 1 : 0) + auxAlive,
      auxWorkersAlive: auxAlive,
      degradedToSingle: this.degradedToSingle,
      lastJobWorkerCount: this.lastJobWorkerCount,
    };
  }

  getLatestRunId(): number {
    return this.latestRunId;
  }

  recordCancelClicked(kind: PoolSearchKind, taskId: number, clickedAtMs = performance.now()): void {
    this.pendingCancelClickByKind.set(kind, { taskId, clickedAtMs });
  }

  recordNextTaskStarted(kind: PoolSearchKind, startedAtMs = performance.now()): void {
    const rounded = Math.round(startedAtMs * 100) / 100;
    this.pendingNextStartByKind.set(kind, rounded);
    const prev = this.lastDiagnosticsByKind.get(kind);
    if (prev && prev.cancelled && prev.cancel.nextTaskStartedAtMs === null) {
      const updated: PoolSearchDiagnostics = {
        ...prev,
        cancel: {
          ...prev.cancel,
          nextTaskStartedAtMs: rounded,
        },
      };
      this.lastDiagnosticsByKind.set(kind, updated);
      const histIdx = this.diagnosticsHistory.lastIndexOf(prev);
      if (histIdx !== -1) this.diagnosticsHistory[histIdx] = updated;
      this.pendingNextStartByKind.delete(kind);
      this.onDiagnosticsChange?.(updated);
    }
  }

  recordLateDrop(kind: PoolSearchKind, taskId: number): void {
    const key = `${kind}:${taskId}`;
    const fn = this.activeLateDropCounters.get(key);
    if (fn) {
      fn();
      return;
    }
    for (let i = this.diagnosticsHistory.length - 1; i >= 0; i--) {
      const d = this.diagnosticsHistory[i]!;
      if (d.kind === kind && d.taskId === taskId) {
        const updated: PoolSearchDiagnostics = {
          ...d,
          cancel: {
            ...d.cancel,
            lateMessagesDropped: d.cancel.lateMessagesDropped + 1,
          },
        };
        this.diagnosticsHistory[i] = updated;
        if (this.lastDiagnosticsByKind.get(kind) === d) {
          this.lastDiagnosticsByKind.set(kind, updated);
        }
        this.onDiagnosticsChange?.(updated);
        break;
      }
    }
  }

  getLastSearchDiagnostics(kind?: PoolSearchKind): PoolSearchDiagnostics | null {
    if (kind) return this.lastDiagnosticsByKind.get(kind) ?? null;
    return this.diagnosticsHistory[this.diagnosticsHistory.length - 1] ?? null;
  }

  getSearchDiagnosticsHistory(): readonly PoolSearchDiagnostics[] {
    return this.diagnosticsHistory;
  }

  private saveDiagnostics(diag: PoolSearchDiagnostics): void {
    let finalDiag = diag;
    if (diag.cancelled && diag.cancel.nextTaskStartedAtMs === null) {
      const pendingNext = this.pendingNextStartByKind.get(diag.kind);
      if (
        pendingNext !== undefined &&
        (diag.cancel.clickedAtMs === null || pendingNext >= diag.cancel.clickedAtMs - 0.1)
      ) {
        finalDiag = {
          ...diag,
          cancel: {
            ...diag.cancel,
            nextTaskStartedAtMs: pendingNext,
          },
        };
        this.pendingNextStartByKind.delete(diag.kind);
      }
    }
    this.lastDiagnosticsByKind.set(finalDiag.kind, finalDiag);
    this.diagnosticsHistory.push(finalDiag);
    if (this.diagnosticsHistory.length > 32) {
      this.diagnosticsHistory.shift();
    }
    this.onDiagnosticsChange?.(finalDiag);
  }

  private consumeCancelClickedAt(kind: PoolSearchKind, taskId: number): number | null {
    const rec = this.pendingCancelClickByKind.get(kind);
    if (rec && (rec.taskId === taskId || rec.taskId === 0)) {
      this.pendingCancelClickByKind.delete(kind);
      return rec.clickedAtMs;
    }
    return null;
  }

  private computeBatchWorkloadUnits(scenarios: readonly CombatScenario[]): number {
    let total = 0;
    for (let i = 0; i < scenarios.length; i++) {
      const sc = scenarios[i]!;
      const rosterMul = Math.max(1, sc.roster.length);
      const fpsMul = (sc.fps ?? 60) >= 60 ? 1 : 0.6;
      const modeMul = sc.rotationMode === 'repeatable' ? 1.5 : 1;
      total += Math.max(1000, sc.durationMs) * rosterMul * fpsMul * modeMul;
    }
    return total;
  }

  private sendToSlot(
    slot: ManagedWorkerSlot,
    req: WorkerRequest,
    transfer?: ArrayBuffer[],
    onProgress?: (msg: ProgressMsg) => void,
  ): Promise<WorkerResponse> {
    if (this.disposed) {
      return Promise.reject(new Error('Worker pool client disposed'));
    }
    if (!slot.alive) {
      return Promise.reject(new Error('Target worker slot is not alive'));
    }
    return new Promise((resolve, reject) => {
      slot.pending.set(req.reqId, { resolve, reject, onProgress });
      try {
        if (transfer && transfer.length > 0) {
          slot.worker.postMessage(req, transfer as unknown as Transferable[]);
        } else {
          slot.worker.postMessage(req);
        }
      } catch (err) {
        slot.pending.delete(req.reqId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private fireCancelToSlot(
    slot: ManagedWorkerSlot,
    jobId: number,
    onAck?: (ackAtMs: number) => void,
  ): boolean {
    if (!slot.alive || this.disposed) return false;
    try {
      const reqId = this.nextReqId++;
      if (onAck) {
        slot.pending.set(reqId, {
          resolve: () => onAck(performance.now()),
          reject: () => onAck(performance.now()),
        });
      }
      slot.worker.postMessage({
        type: 'CANCEL_JOB',
        reqId,
        jobId,
      } satisfies WorkerRequest);
      return true;
    } catch {
      return false;
    }
  }

  private removeAuxSlot(slot: ManagedWorkerSlot): void {
    const idx = this.auxSlots.indexOf(slot);
    if (idx !== -1) {
      this.auxSlots.splice(idx, 1);
    }
    slot.alive = false;
    try {
      slot.worker.terminate();
    } catch {
      // Ignore terminate errors
    }
    this.emitStatus();
  }

  private cancelIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleReclaimIfNeeded(): void {
    this.cancelIdleTimer();
    if (this.disposed || this.activeParallelJobs > 0 || this.auxSlots.length === 0) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.reclaimAuxWorkers();
    }, this.idleTimeoutMs);
  }

  /**
   * Immediately terminates idle auxiliary workers while keeping the Primary Worker resident.
   */
  reclaimAuxWorkers(): void {
    if (this.activeParallelJobs > 0 || this.auxSlots.length === 0) return;
    const toClose = this.auxSlots;
    this.auxSlots = [];
    for (let i = 0; i < toClose.length; i++) {
      const slot = toClose[i]!;
      slot.alive = false;
      for (const entry of slot.pending.values()) {
        entry.reject(new Error('Auxiliary worker reclaimed after idle timeout'));
      }
      slot.pending.clear();
      try {
        slot.worker.terminate();
      } catch {
        // Ignore terminate error
      }
    }
    this.emitStatus();
  }

  async initPack(
    urls: CombatShardUrlMap,
    expectedPackHash?: string | null,
    initialCharIds?: readonly string[],
    initialEnemyIds?: readonly string[],
  ): Promise<PackReadyMeta> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'INIT_PACK',
      reqId,
      urls,
      expectedPackHash,
      initialCharIds,
      initialEnemyIds,
    });
    if (res.type !== 'PACK_READY') {
      throw new Error(`Unexpected response to INIT_PACK: ${res.type}`);
    }
    if (this.primaryPackHash !== res.packHash) {
      this.primaryLoadedChars.clear();
      this.primaryLoadedEnemies.clear();
    }
    this.primaryPackHash = res.packHash;
    this.primaryAvailableChars.clear();
    this.primaryAvailableEnemies.clear();
    for (const cid of res.charIds ?? []) this.primaryAvailableChars.add(cid);
    for (const eid of res.enemyIds ?? []) this.primaryAvailableEnemies.add(eid);
    for (const cid of res.loadedCharIds ?? []) this.primaryLoadedChars.add(cid);
    for (const eid of res.loadedEnemyIds ?? []) this.primaryLoadedEnemies.add(eid);

    return {
      packHash: res.packHash,
      schemaVersion: res.schemaVersion,
      rulesVersion: res.rulesVersion,
      gameBuild: res.gameBuild,
      charIds: res.charIds,
      enemyIds: res.enemyIds,
      loadedCharIds: res.loadedCharIds,
      loadedEnemyIds: res.loadedEnemyIds,
      fidelityRegistry: res.fidelityRegistry,
    };
  }

  async ensureShards(
    charIds: readonly string[],
    enemyIds: readonly string[] = [],
  ): Promise<EnsureShardsAck> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'ENSURE_SHARDS',
      reqId,
      charIds,
      enemyIds,
    });
    if (res.type !== 'SHARDS_READY') {
      throw new Error(`Unexpected response to ENSURE_SHARDS: ${res.type}`);
    }
    for (const cid of res.loadedCharIds) this.primaryLoadedChars.add(cid);
    for (const eid of res.loadedEnemyIds) this.primaryLoadedEnemies.add(eid);
    return {
      loadedCharIds: res.loadedCharIds,
      loadedEnemyIds: res.loadedEnemyIds,
      fetchedCharIds: res.fetchedCharIds,
      fetchedEnemyIds: res.fetchedEnemyIds,
    };
  }

  private async ensurePrimaryHasShards(
    charIds: readonly string[],
    enemyIds: readonly string[],
  ): Promise<void> {
    const missingChars = charIds.filter((c) => !this.primaryLoadedChars.has(c));
    const missingEnemies = enemyIds.filter((e) => !this.primaryLoadedEnemies.has(e));
    if (missingChars.length === 0 && missingEnemies.length === 0) return;
    await this.ensureShards(missingChars, missingEnemies);
  }

  private async getPrimaryPackSnapshot(
    includeBase: boolean,
    charIds: readonly string[],
    enemyIds: readonly string[],
  ): Promise<CombatPackSnapshot> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_PACK_SNAPSHOT',
      reqId,
      includeBase,
      charIds,
      enemyIds,
    });
    if (res.type !== 'PACK_SNAPSHOT') {
      throw new Error(`Unexpected response to GET_PACK_SNAPSHOT: ${res.type}`);
    }
    return res.snapshot;
  }

  /**
   * Lazily spawns and hydrates up to `configuredMaxWorkers - 1` auxiliary workers
   * using snapshots exported from Primary Worker (zero duplicate HTTP requests).
   * Automatically degrades to `W = 1` if spawning or hydration fails.
   */
  private async ensureAuxPoolReady(
    neededCharIds: readonly string[],
    neededEnemyIds: readonly string[],
    desiredTotalWorkers: number,
    needForwardChains = false,
    isCancelled?: () => boolean,
    abortSignal?: AbortSignal,
  ): Promise<{ readonly workers: ManagedWorkerSlot[]; readonly fallbackTriggered: boolean }> {
    await this.ensurePrimaryHasShards(neededCharIds, neededEnemyIds);
    if (isCancelled?.() || abortSignal?.aborted) {
      return { workers: [this.primary], fallbackTriggered: false };
    }

    const cappedTotal = this.degradedToSingle
      ? 1
      : Math.max(1, Math.min(this.configuredMaxWorkers, desiredTotalWorkers));
    const targetAux = cappedTotal - 1;
    if (targetAux <= 0 || !this.primaryPackHash) {
      return { workers: [this.primary], fallbackTriggered: false };
    }

    // Prune dead aux slots
    this.auxSlots = this.auxSlots.filter((s) => s.alive);

    let fallbackTriggered = false;
    while (this.auxSlots.length < targetAux) {
      if (isCancelled?.() || abortSignal?.aborted) {
        return { workers: [this.primary], fallbackTriggered };
      }
      try {
        const w = this.workerFactory();
        this.auxSlots.push(this.createSlot(w, false));
      } catch {
        fallbackTriggered = true;
        break;
      }
      if (this.auxSlots.length < targetAux) {
        await yieldEventLoopSlice();
      }
    }

    if (this.auxSlots.length === 0) {
      if (fallbackTriggered) {
        this.degradedToSingle = true;
        this.emitStatus();
      }
      return { workers: [this.primary], fallbackTriggered };
    }

    const activeAux = this.auxSlots.slice(0, targetAux);
    const needFullBase: ManagedWorkerSlot[] = [];
    const needDelta: ManagedWorkerSlot[] = [];
    const deltaCharSet = new Set<string>();
    const deltaEnemySet = new Set<string>();

    for (let i = 0; i < activeAux.length; i++) {
      const slot = activeAux[i]!;
      if (slot.hydratedPackHash !== this.primaryPackHash) {
        needFullBase.push(slot);
      } else {
        let missingAny = false;
        for (const cid of neededCharIds) {
          if (!slot.hydratedCharIds.has(cid)) {
            deltaCharSet.add(cid);
            missingAny = true;
          }
        }
        for (const eid of neededEnemyIds) {
          if (!slot.hydratedEnemyIds.has(eid)) {
            deltaEnemySet.add(eid);
            missingAny = true;
          }
        }
        if (needForwardChains && !slot.hydratedForwardChains) {
          missingAny = true;
        }
        if (missingAny) needDelta.push(slot);
      }
    }

    const hydrateSlots = async (
      slots: ManagedWorkerSlot[],
      snapshot: CombatPackSnapshot,
    ): Promise<void> => {
      const settled = await Promise.allSettled(
        slots.map(async (slot) => {
          const reqId = this.nextReqId++;
          const res = await this.sendToSlot(slot, {
            type: 'HYDRATE_PACK_SNAPSHOT',
            reqId,
            snapshot,
          });
          if (res.type !== 'PACK_HYDRATED') {
            throw new Error(`Unexpected response to HYDRATE_PACK_SNAPSHOT: ${res.type}`);
          }
          slot.hydratedPackHash = res.packHash;
          if (snapshot.forwardChains) slot.hydratedForwardChains = true;
          slot.hydratedCharIds.clear();
          slot.hydratedEnemyIds.clear();
          for (const cid of res.loadedCharIds) slot.hydratedCharIds.add(cid);
          for (const eid of res.loadedEnemyIds) slot.hydratedEnemyIds.add(eid);
        }),
      );
      for (let i = 0; i < settled.length; i++) {
        if (settled[i]!.status === 'rejected') {
          fallbackTriggered = true;
          this.removeAuxSlot(slots[i]!);
        }
      }
    };

    const raceWithCancel = async <R>(promise: Promise<R>): Promise<R | null> => {
      if (!isCancelled && !abortSignal) return await promise;
      if (isCancelled?.() || abortSignal?.aborted) return null;
      return await new Promise<R | null>((resolve, reject) => {
        let done = false;
        const finishCancel = () => {
          if (!done) {
            done = true;
            clearInterval(timer);
            abortSignal?.removeEventListener('abort', finishCancel);
            resolve(null);
          }
        };
        const timer = setInterval(() => {
          if (isCancelled?.() || abortSignal?.aborted) finishCancel();
        }, 2);
        abortSignal?.addEventListener('abort', finishCancel, { once: true });
        promise.then(
          (val) => {
            if (!done) {
              done = true;
              clearInterval(timer);
              abortSignal?.removeEventListener('abort', finishCancel);
              resolve(val);
            }
          },
          (err) => {
            if (!done) {
              done = true;
              clearInterval(timer);
              abortSignal?.removeEventListener('abort', finishCancel);
              reject(err);
            }
          },
        );
      });
    };

    if (needFullBase.length > 0) {
      if (isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
      const fullSnap = await raceWithCancel(
        this.getPrimaryPackSnapshot(true, neededCharIds, neededEnemyIds),
      );
      if (!fullSnap || isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
      await raceWithCancel(hydrateSlots(needFullBase, fullSnap));
      if (isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
    }

    if (needDelta.length > 0) {
      if (isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
      const deltaSnap = await raceWithCancel(
        this.getPrimaryPackSnapshot(
          false,
          Array.from(deltaCharSet),
          Array.from(deltaEnemySet),
        ),
      );
      if (!deltaSnap || isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
      await raceWithCancel(hydrateSlots(needDelta, deltaSnap));
      if (isCancelled?.()) return { workers: [this.primary], fallbackTriggered };
    }

    const healthyAux = activeAux.filter((s) => s.alive && s.hydratedPackHash === this.primaryPackHash);
    if (healthyAux.length === 0 && fallbackTriggered) {
      this.degradedToSingle = true;
    }
    this.emitStatus();
    return {
      workers: [this.primary, ...healthyAux],
      fallbackTriggered,
    };
  }

  cancelJob(jobId: number, onSlotAck?: (ackAtMs: number) => void): number {
    const job = this.activeJobs.get(jobId);
    if (!job || job.cancelled) return 0;
    job.cancelled = true;
    let notified = 0;
    for (const slot of job.slots) {
      if (this.fireCancelToSlot(slot, jobId, onSlotAck)) {
        notified += 1;
      }
    }
    return notified;
  }

  cancelActiveJobs(): void {
    for (const jobId of Array.from(this.activeJobs.keys())) {
      this.cancelJob(jobId);
    }
  }

  /**
   * Executes Monte Carlo sampling across `W` workers (`1..4`) with 100% bit-identical
   * output to single-thread `runMonteCarloSimulation()`, streaming progress, cooperative
   * cancellation, and automatic fallback to `W = 1` on auxiliary worker failure.
   */
  async runParallelMonteCarlo(
    scenario: CombatScenario,
    totalRuns: number,
    options?: ParallelMonteCarloOptions,
  ): Promise<ParallelMonteCarloOutcome> {
    const n = Math.max(1, Math.trunc(totalRuns));
    const jobId = options?.jobId ?? this.nextJobId++;
    const needed = collectScenarioShardIds(scenario);

    this.cancelIdleTimer();
    this.activeParallelJobs += 1;
    const jobRecord = { slots: new Set<ManagedWorkerSlot>(), cancelled: false };
    this.activeJobs.set(jobId, jobRecord);

    const t0 = performance.now();
    let fallbackTriggered = false;

    const executeOnWorkers = async (
      workers: ManagedWorkerSlot[],
    ): Promise<ParallelMonteCarloOutcome> => {
      const wCount = Math.max(1, Math.min(workers.length, n));
      const selected = workers.slice(0, wCount);
      jobRecord.slots.clear();
      for (const s of selected) jobRecord.slots.add(s);

      this.lastJobWorkerCount = wCount;
      this.emitStatus();

      const jobs = partitionMonteCarloJobs(scenario.seed, n, wCount);
      const completedByChunk = new Int32Array(jobs.length);
      options?.onProgress?.({ jobId, completed: 0, total: n, workers: wCount });

      let auxFailedEarly = false;
      const chunkPromises = jobs.map(async (job, idx) => {
        const slot = selected[idx]!;
        const reqId = this.nextReqId++;
        const seedsCopy = new Uint32Array(job.seeds);
        try {
          const res = await this.sendToSlot(
            slot,
            {
              type: 'RUN_MC_CHUNK',
              reqId,
              jobId,
              scenario,
              chunkIndex: job.chunkIndex,
              startIndex: job.startIndex,
              count: job.count,
              seeds: seedsCopy,
              progressStep: options?.progressStep,
            },
            [seedsCopy.buffer as ArrayBuffer],
            (prog) => {
              if (prog.type !== 'JOB_PROGRESS' || jobRecord.cancelled || auxFailedEarly) return;
              completedByChunk[job.chunkIndex] = prog.completed;
              let doneSum = 0;
              for (let k = 0; k < completedByChunk.length; k++) doneSum += completedByChunk[k]!;
              options?.onProgress?.({
                jobId,
                completed: Math.min(n, doneSum),
                total: n,
                workers: wCount,
              });
            },
          );
          if (res.type !== 'MC_CHUNK_DONE') {
            throw new Error(`Unexpected response to RUN_MC_CHUNK: ${res.type}`);
          }
          completedByChunk[job.chunkIndex] = res.damages.length;
          return res;
        } catch (err) {
          if (!slot.isPrimary && !jobRecord.cancelled && !auxFailedEarly) {
            auxFailedEarly = true;
            for (const sibling of selected) {
              if (sibling !== slot && sibling.alive) {
                this.fireCancelToSlot(sibling, jobId);
              }
            }
          }
          throw err;
        }
      });

      const settled = await Promise.allSettled(chunkPromises);
      const failedAuxSlots: ManagedWorkerSlot[] = [];
      let primaryError: Error | null = null;
      const doneChunks: MonteCarloChunkResult[] = [];
      let anyChunkCancelled = false;

      for (let i = 0; i < settled.length; i++) {
        const st = settled[i]!;
        const slot = selected[i]!;
        if (st.status === 'fulfilled') {
          const r = st.value;
          if (r.cancelled) anyChunkCancelled = true;
          doneChunks.push({
            chunkIndex: r.chunkIndex,
            startIndex: r.startIndex,
            firstBreakMs: r.firstBreakMs,
      damages: r.damages instanceof Float64Array ? r.damages : new Float64Array(r.damages),
            dpsValues:
              r.dpsValues instanceof Float64Array ? r.dpsValues : new Float64Array(r.dpsValues),
            elapsedMs: r.elapsedMs,
            cancelled: r.cancelled,
          });
        } else {
          const err = st.reason instanceof Error ? st.reason : new Error(String(st.reason));
          if (slot.isPrimary) {
            primaryError = err;
          } else {
            failedAuxSlots.push(slot);
          }
        }
      }

      if (jobRecord.cancelled || (anyChunkCancelled && failedAuxSlots.length === 0)) {
        return {
          summary: null,
          cancelled: true,
          workerCountUsed: wCount,
          workerElapsedMs: doneChunks.map((c) => c.elapsedMs),
          fallbackTriggered,
        };
      }

      if (failedAuxSlots.length > 0) {
        fallbackTriggered = true;
        for (const bad of failedAuxSlots) {
          this.removeAuxSlot(bad);
        }
        // Cancel any lingering sibling work and seamlessly retry full job on Primary (W = 1)
        for (const s of selected) {
          if (s.alive) this.fireCancelToSlot(s, jobId);
        }
        if (this.auxSlots.length === 0) {
          this.degradedToSingle = true;
          this.emitStatus();
        }
        if (!primaryError && wCount > 1 && this.primary.alive) {
          const retryJobId = this.nextJobId++;
          const retryRec = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
          this.activeJobs.set(retryJobId, retryRec);
          try {
            const retryRes = await this.executeSingleWorkerMcRetry(
              scenario,
              n,
              retryJobId,
              options?.progressStep,
              (prog) => {
                if (prog.type !== 'JOB_PROGRESS') return;
                if (jobRecord.cancelled || retryRec.cancelled) {
                  this.fireCancelToSlot(this.primary, retryJobId);
                  return;
                }
                options?.onProgress?.({
                  jobId,
                  completed: prog.completed,
                  total: n,
                  workers: 1,
                });
              },
            );
            if (retryRes.cancelled || jobRecord.cancelled) {
              return {
                summary: null,
                cancelled: true,
                workerCountUsed: 1,
                workerElapsedMs: [retryRes.elapsedMs],
                fallbackTriggered: true,
              };
            }
            const wallMs = performance.now() - t0;
            const summary = mergeMonteCarloChunks([retryRes], scenario.seed, wallMs);
            options?.onProgress?.({ jobId, completed: n, total: n, workers: 1 });
            return {
              summary,
              cancelled: false,
              workerCountUsed: 1,
              workerElapsedMs: [retryRes.elapsedMs],
              fallbackTriggered: true,
            };
          } finally {
            this.activeJobs.delete(retryJobId);
          }
        }
      }

      if (primaryError) {
        throw primaryError;
      }

      const wallMs = performance.now() - t0;
      const summary = mergeMonteCarloChunks(doneChunks, scenario.seed, wallMs);
      options?.onProgress?.({ jobId, completed: n, total: n, workers: wCount });
      return {
        summary,
        cancelled: false,
        workerCountUsed: wCount,
        workerElapsedMs: doneChunks.map((c) => c.elapsedMs),
        fallbackTriggered,
      };
    };

    try {
      const desiredWorkers = n >= this.mcParallelThreshold ? this.configuredMaxWorkers : 1;
      const ready = await this.ensureAuxPoolReady(needed.charIds, needed.enemyIds, desiredWorkers);
      if (ready.fallbackTriggered) fallbackTriggered = true;
      if (jobRecord.cancelled) {
        return {
          summary: null,
          cancelled: true,
          workerCountUsed: ready.workers.length,
          workerElapsedMs: [],
          fallbackTriggered,
        };
      }
      return await executeOnWorkers(ready.workers);
    } finally {
      this.activeJobs.delete(jobId);
      this.activeParallelJobs = Math.max(0, this.activeParallelJobs - 1);
      this.scheduleIdleReclaimIfNeeded();
    }
  }

  private async executeSingleWorkerMcRetry(
    scenario: CombatScenario,
    totalRuns: number,
    retryJobId: number,
    progressStep: number | undefined,
    onProgress: (msg: ProgressMsg) => void,
  ): Promise<MonteCarloChunkResult> {
    const [singleJob] = partitionMonteCarloJobs(scenario.seed, totalRuns, 1);
    const reqId = this.nextReqId++;
    const seedsCopy = new Uint32Array(singleJob!.seeds);
    this.lastJobWorkerCount = 1;
    this.emitStatus();
    const res = await this.sendToSlot(
      this.primary,
      {
        type: 'RUN_MC_CHUNK',
        reqId,
        jobId: retryJobId,
        scenario,
        chunkIndex: 0,
        startIndex: 0,
        count: singleJob!.count,
        seeds: seedsCopy,
        progressStep,
      },
      [seedsCopy.buffer as ArrayBuffer],
      onProgress,
    );
    if (res.type !== 'MC_CHUNK_DONE') {
      throw new Error(`Unexpected response to fallback RUN_MC_CHUNK: ${res.type}`);
    }
    return {
      chunkIndex: res.chunkIndex,
      startIndex: res.startIndex,
      firstBreakMs: res.firstBreakMs,
      damages: res.damages instanceof Float64Array ? res.damages : new Float64Array(res.damages),
      dpsValues: res.dpsValues instanceof Float64Array ? res.dpsValues : new Float64Array(res.dpsValues),
      elapsedMs: res.elapsedMs,
      cancelled: res.cancelled,
    };
  }

  /**
   * Evaluates a batch of candidate scenarios (for M5c Beam Search) in parallel across
   * `W` workers while preserving exact input order and supporting cancellation + fallback.
   */
  async evaluateCandidateBatch(
    scenarios: readonly CombatScenario[],
    options?: ParallelEvalBatchOptions,
  ): Promise<ParallelEvalBatchOutcome> {
    const n = scenarios.length;
    if (n === 0) {
      return {
        results: [],
        cancelled: false,
        workerCountUsed: 1,
        elapsedMs: 0,
        fallbackTriggered: false,
      };
    }

    const jobId = options?.jobId ?? this.nextJobId++;
    const needed = collectScenariosShardIds(scenarios);

    this.cancelIdleTimer();
    this.activeParallelJobs += 1;
    const jobRecord = { slots: new Set<ManagedWorkerSlot>(), cancelled: false };
    this.activeJobs.set(jobId, jobRecord);

    const t0 = performance.now();
    let fallbackTriggered = false;

    try {
      let desiredWorkers = 1;
      if (n >= 2) {
        if (options?.forceParallel || n >= this.evalBatchParallelThreshold) {
          desiredWorkers = Math.min(this.configuredMaxWorkers, n);
        } else {
          const workload = this.computeBatchWorkloadUnits(scenarios);
          if (workload >= 50_000) {
            desiredWorkers = Math.min(
              this.configuredMaxWorkers,
              n,
              Math.max(2, Math.floor(workload / 25_000)),
            );
          }
        }
      }
      const needForwardChains =
        options?.needForwardChains ?? scenarios.some((s) => Boolean(s.offensiveAssist));
      const ready = await this.ensureAuxPoolReady(
        needed.charIds,
        needed.enemyIds,
        desiredWorkers,
        needForwardChains,
        () => jobRecord.cancelled || Boolean(options?.signal?.aborted),
        options?.signal,
      );
      if (ready.fallbackTriggered) fallbackTriggered = true;

      if (jobRecord.cancelled) {
        return {
          results: [],
          cancelled: true,
          workerCountUsed: ready.workers.length,
          elapsedMs: performance.now() - t0,
          fallbackTriggered,
          slotStats: [],
        };
      }

      const wCount = Math.max(1, Math.min(ready.workers.length, n));
      const selected = ready.workers.slice(0, wCount);
      for (const s of selected) jobRecord.slots.add(s);

      this.lastJobWorkerCount = wCount;
      this.emitStatus();

      const slices = partitionCandidateBatch(scenarios, wCount);
      const completedBySlice = new Int32Array(slices.length);
      const slotStatsMut: { slotId: number; isPrimary: boolean; claimed: number; completed: number }[] =
        slices.map((slice, idx) => ({
          slotId: selected[idx]!.id,
          isPrimary: selected[idx]!.isPrimary,
          claimed: slice.scenarios.length,
          completed: 0,
        }));
      options?.onProgress?.({ jobId, completed: 0, total: n, workers: wCount });

      let auxFailedEarly = false;
      const settled = await Promise.allSettled(
        slices.map(async (slice, idx) => {
          const slot = selected[idx]!;
          const reqId = this.nextReqId++;
          try {
            const res = await this.sendToSlot(
              slot,
              {
                type: 'RUN_EVAL_BATCH',
                reqId,
                jobId,
                chunkIndex: slice.chunkIndex,
                scenarios: slice.scenarios,
                progressStep: options?.progressStep,
                skipCycleAudit: options?.skipCycleAudit,
              },
              undefined,
              (prog) => {
                if (prog.type !== 'JOB_PROGRESS' || jobRecord.cancelled || auxFailedEarly) return;
                completedBySlice[slice.chunkIndex] = prog.completed;
                slotStatsMut[idx]!.completed = prog.completed;
                let doneSum = 0;
                for (let k = 0; k < completedBySlice.length; k++) doneSum += completedBySlice[k]!;
                options?.onProgress?.({
                  jobId,
                  completed: Math.min(n, doneSum),
                  total: n,
                  workers: wCount,
                });
              },
            );
            if (res.type !== 'EVAL_BATCH_DONE') {
              throw new Error(`Unexpected response to RUN_EVAL_BATCH: ${res.type}`);
            }
            slotStatsMut[idx]!.completed = res.results.length;
            return { slice, res };
          } catch (err) {
            if (!slot.isPrimary && !jobRecord.cancelled && !auxFailedEarly) {
              auxFailedEarly = true;
              for (const sibling of selected) {
                if (sibling !== slot && sibling.alive) {
                  this.fireCancelToSlot(sibling, jobId);
                }
              }
            }
            throw err;
          }
        }),
      );

      let anySliceCancelled = false;
      const failedAux: ManagedWorkerSlot[] = [];
      let primaryError: Error | null = null;
      const out = new Array<CandidateEvalMetric>(n);

      for (let i = 0; i < settled.length; i++) {
        const st = settled[i]!;
        const slot = selected[i]!;
        if (st.status === 'fulfilled') {
          const { slice, res } = st.value;
          if (res.cancelled) anySliceCancelled = true;
          for (let j = 0; j < res.results.length; j++) {
            out[slice.startIndex + j] = res.results[j]!;
          }
        } else {
          const err = st.reason instanceof Error ? st.reason : new Error(String(st.reason));
          if (slot.isPrimary) primaryError = err;
          else failedAux.push(slot);
        }
      }

      if (jobRecord.cancelled || (anySliceCancelled && failedAux.length === 0)) {
        return {
          results: [],
          cancelled: true,
          workerCountUsed: wCount,
          elapsedMs: performance.now() - t0,
          fallbackTriggered,
          slotStats: slotStatsMut,
        };
      }

      if (failedAux.length > 0) {
        fallbackTriggered = true;
        for (const bad of failedAux) this.removeAuxSlot(bad);
        for (const s of selected) {
          if (s.alive) this.fireCancelToSlot(s, jobId);
        }
        if (this.auxSlots.length === 0) {
          this.degradedToSingle = true;
          this.emitStatus();
        }
        if (!primaryError && wCount > 1 && this.primary.alive) {
          const retryJobId = this.nextJobId++;
          const retryRec = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
          this.activeJobs.set(retryJobId, retryRec);
          const reqId = this.nextReqId++;
          this.lastJobWorkerCount = 1;
          this.emitStatus();
          try {
            const retryRes = await this.sendToSlot(this.primary, {
              type: 'RUN_EVAL_BATCH',
              reqId,
              jobId: retryJobId,
              chunkIndex: 0,
              scenarios,
              progressStep: options?.progressStep,
              skipCycleAudit: options?.skipCycleAudit,
            });
            if (retryRes.type !== 'EVAL_BATCH_DONE') {
              throw new Error(`Unexpected response to fallback RUN_EVAL_BATCH: ${retryRes.type}`);
            }
            options?.onProgress?.({ jobId, completed: n, total: n, workers: 1 });
            return {
              results: retryRes.results,
              cancelled: retryRes.cancelled || jobRecord.cancelled,
              workerCountUsed: 1,
              elapsedMs: performance.now() - t0,
              fallbackTriggered: true,
              slotStats: [
                {
                  slotId: this.primary.id,
                  isPrimary: true,
                  claimed: n,
                  completed: retryRes.results.length,
                },
              ],
            };
          } finally {
            this.activeJobs.delete(retryJobId);
          }
        }
      }

      if (primaryError) throw primaryError;

      options?.onProgress?.({ jobId, completed: n, total: n, workers: wCount });
      return {
        results: out,
        cancelled: false,
        workerCountUsed: wCount,
        elapsedMs: performance.now() - t0,
        fallbackTriggered,
        slotStats: slotStatsMut,
      };
    } finally {
      this.activeJobs.delete(jobId);
      this.activeParallelJobs = Math.max(0, this.activeParallelJobs - 1);
      this.scheduleIdleReclaimIfNeeded();
    }
  }

  /**
   * Executes a simulation run (trace + A/B diff + optional multi-worker Monte Carlo).
   * Returns `null` if a newer `run()` call superseded this request before completion.
   */
  async run(
    scenario: CombatScenario,
    options?: PoolRunRequestOptions,
  ): Promise<WorkerRunPayload | null> {
    const runId = ++this.latestRunId;

    // Preempt any in-flight MC job from an older run (rapid drag / edit)
    if (this.activeRunMcJobId !== null) {
      this.cancelJob(this.activeRunMcJobId);
      this.activeRunMcJobId = null;
    }

    const wantMc = Boolean(
      options?.runMonteCarlo || scenario.rngMode === RNG_MODE.MonteCarlo1000,
    );
    const mcIter = options?.mcIterations ?? 1000;
    const usePoolMc =
      wantMc && (mcIter >= this.mcParallelThreshold || options?.onMcProgress !== undefined);

    const t0 = performance.now();
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'RUN_SIMULATION',
      reqId,
      runId,
      scenario,
      runMonteCarlo: usePoolMc ? false : wantMc,
      mcIterations: mcIter,
      skipMonteCarlo: usePoolMc,
      compareScenario: options?.compareScenario ?? null,
      compareLabel: options?.compareLabel,
    });

    // Primary Worker implicitly ensured shards for scenario & compareScenario
    const usedShards = collectScenarioShardIds(scenario, options?.compareScenario);
    for (const cid of usedShards.charIds) this.primaryLoadedChars.add(cid);
    for (const eid of usedShards.enemyIds) this.primaryLoadedEnemies.add(eid);

    if (runId !== this.latestRunId) {
      return null; // Stale response strictly discarded!
    }
    if (res.type !== 'RUN_RESULT') {
      throw new Error(`Unexpected response to RUN_SIMULATION: ${res.type}`);
    }

    const basePayload = res.payload;
    if (!usePoolMc || basePayload.status !== 'ok') {
      return basePayload;
    }

    // Deliver immediate single-trace payload so UI stays responsive while MC streams
    options?.onBaseResult?.(basePayload);

    const mcJobId = this.nextJobId++;
    this.activeRunMcJobId = mcJobId;
    try {
      const mcOutcome = await this.runParallelMonteCarlo(scenario, mcIter, {
        jobId: mcJobId,
        progressStep: options?.mcProgressStep,
        onProgress: (prog) => {
          if (runId === this.latestRunId) {
            options?.onMcProgress?.(prog);
          }
        },
      });
      if (this.activeRunMcJobId === mcJobId) {
        this.activeRunMcJobId = null;
      }
      if (runId !== this.latestRunId) {
        return null; // Stale response strictly discarded!
      }
      if (mcOutcome.cancelled || !mcOutcome.summary) {
        options?.onMcCancelled?.();
        return {
          ...basePayload,
          mcSummary: null,
          mcWorkerCount: mcOutcome.workerCountUsed,
        };
      }
      const totalElapsedMs = performance.now() - t0;
      return {
        ...basePayload,
        elapsedMs: Math.round(totalElapsedMs * 100) / 100,
        mcSummary: mcOutcome.summary,
        mcWorkerCount: mcOutcome.workerCountUsed,
      };
    } catch (err) {
      if (this.activeRunMcJobId === mcJobId) {
        this.activeRunMcJobId = null;
      }
      if (runId !== this.latestRunId) {
        return null;
      }
      throw err;
    }
  }

  async validateScenario(scenario: CombatScenario): Promise<ValidationReport> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'VALIDATE_SCENARIO',
      reqId,
      scenario,
    });
    if (res.type !== 'VALIDATION_RESULT') {
      throw new Error(`Unexpected response to VALIDATE_SCENARIO: ${res.type}`);
    }
    if (res.ok) {
      const used = collectScenarioShardIds(scenario);
      for (const cid of used.charIds) this.primaryLoadedChars.add(cid);
      for (const eid of used.enemyIds) this.primaryLoadedEnemies.add(eid);
    }
    return { ok: res.ok, issues: res.issues };
  }

  async getEventDetail(runId: number, eventSeq: number): Promise<EventDetailPayload | null> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_EVENT_DETAIL',
      reqId,
      runId,
      eventSeq,
    });
    if (res.type !== 'EVENT_DETAIL') {
      throw new Error(`Unexpected response to GET_EVENT_DETAIL: ${res.type}`);
    }
    return res.detail;
  }

  async getCommandDetail(
    runId: number,
    commandId: string,
    query?: CommandDetailQueryOptions,
  ): Promise<CommandDetailPayload | null> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_COMMAND_DETAIL',
      reqId,
      runId,
      commandId,
      query,
    });
    if (res.type !== 'COMMAND_DETAIL') {
      throw new Error(`Unexpected response to GET_COMMAND_DETAIL: ${res.type}`);
    }
    return res.detail;
  }

  async probeLegalActionsAtMs(
    scenario: CombatScenario,
    worldMs: number,
    characterId: string,
  ): Promise<ActionProbeResult> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'PROBE_LEGAL_ACTIONS_AT_MS',
      reqId,
      scenario,
      worldMs,
      characterId,
    });
    const used = collectScenarioShardIds(scenario);
    for (const cid of used.charIds) this.primaryLoadedChars.add(cid);
    for (const eid of used.enemyIds) this.primaryLoadedEnemies.add(eid);
    if (res.type !== 'LEGAL_ACTIONS_PROBED') {
      throw new Error(`Unexpected response to PROBE_LEGAL_ACTIONS_AT_MS: ${res.type}`);
    }
    return res.probe;
  }

  /**
   * Executes Phase 1 legal cancel-frame compaction asynchronously on Primary Worker
   * in cooperative slices with `< 50 ms` AbortSignal cancellation and timing telemetry.
   */
  async runCompaction(
    scenario: CombatScenario,
    options?: Omit<CompactionOptions, 'isCancelled'> & {
      readonly signal?: AbortSignal;
      readonly taskId?: number;
    },
  ): Promise<RotationCompactionResult> {
    const startedAtMs = performance.now();
    const taskId = options?.taskId ?? ++this.autoTaskSeq;
    const { signal, taskId: _ignoredTaskId, ...workerOpts } = options ?? {};
    const mode =
      workerOpts.mode ?? (workerOpts.preserveDamage === false ? 'shortest_time' : 'preserve_damage');
    this.recordNextTaskStarted('compaction', startedAtMs);

    if (signal?.aborted) {
      const clickedAtMs = this.consumeCancelClickedAt('compaction', taskId) ?? startedAtMs;
      const now = performance.now();
      this.saveDiagnostics({
        kind: 'compaction',
        taskId,
        startedAtMs,
        finishedAtMs: now,
        workerCountUsed: 0,
        maxActiveWorkersObserved: 0,
        fallbackTriggered: false,
        cancelled: true,
        stagesSeen: [],
        slots: [],
        cancel: {
          clickedAtMs: Math.round(clickedAtMs * 100) / 100,
          ackAtMs: Math.round(now * 100) / 100,
          computeStoppedAtMs: Math.round(now * 100) / 100,
          nextTaskStartedAtMs: null,
          ackLatencyMs: 0,
          stopLatencyMs: 0,
          cancelPhase: 'pre_cancelled',
          preCancelled: true,
          cancelledSlots: 0,
          ackedSlots: 0,
          revokedQueuedTasks: 0,
          lateMessagesDropped: 0,
        },
      });
      return {
        scenario,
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
        elapsedMs: 0,
        cancelled: true,
        steps: [],
      };
    }

    const reqId = this.nextReqId++;
    const jobId = this.nextJobId++;
    const jobRec = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
    this.activeJobs.set(jobId, jobRec);

    let clickedAtMs: number | null = null;
    let ackAtMs: number | null = null;
    let cancelledSlots = 0;
    let ackedSlots = 0;
    let lateMessagesDropped = 0;
    const lateKey = `compaction:${taskId}`;
    this.activeLateDropCounters.set(lateKey, () => {
      lateMessagesDropped += 1;
    });

    const onAbort = () => {
      if (clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('compaction', taskId) ?? performance.now();
      }
      cancelledSlots += this.cancelJob(jobId, (at) => {
        ackedSlots += 1;
        ackAtMs = ackAtMs === null ? at : Math.max(ackAtMs, at);
      });
      if (cancelledSlots === 0 && ackAtMs === null) {
        ackAtMs = performance.now();
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await this.sendToSlot(this.primary, {
        type: 'RUN_COMPACTION',
        reqId,
        jobId,
        scenario,
        options: workerOpts,
      });
      const used = collectScenarioShardIds(scenario);
      for (const cid of used.charIds) this.primaryLoadedChars.add(cid);
      for (const eid of used.enemyIds) this.primaryLoadedEnemies.add(eid);
      if (res.type !== 'COMPACTION_RESULT') {
        throw new Error(`Unexpected response to RUN_COMPACTION: ${res.type}`);
      }
      const finishedAtMs = performance.now();
      const wasCancelled = Boolean(res.result.cancelled || jobRec.cancelled || signal?.aborted);
      if (wasCancelled && clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('compaction', taskId) ?? finishedAtMs;
      }
      const finalAckAt = wasCancelled ? (ackAtMs ?? finishedAtMs) : null;
      const finalStopAt = wasCancelled ? finishedAtMs : null;
      this.saveDiagnostics({
        kind: 'compaction',
        taskId,
        startedAtMs,
        finishedAtMs,
        workerCountUsed: 1,
        maxActiveWorkersObserved: 1,
        fallbackTriggered: false,
        cancelled: wasCancelled,
        stagesSeen: ['compacting'],
        slots: [
          {
            slotId: this.primary.id,
            isPrimary: true,
            coarseClaimed: 0,
            coarseCompleted: 0,
            refineClaimed: 1,
            refineCompleted: wasCancelled ? 0 : 1,
            pairClaimed: 0,
            pairCompleted: 0,
            totalClaimed: 1,
            totalCompleted: wasCancelled ? 0 : 1,
          },
        ],
        cancel: {
          clickedAtMs: clickedAtMs !== null ? Math.round(clickedAtMs * 100) / 100 : null,
          ackAtMs: finalAckAt !== null ? Math.round(finalAckAt * 100) / 100 : null,
          computeStoppedAtMs: finalStopAt !== null ? Math.round(finalStopAt * 100) / 100 : null,
          nextTaskStartedAtMs: null,
          ackLatencyMs:
            clickedAtMs !== null && finalAckAt !== null
              ? Math.round(Math.max(0, finalAckAt - clickedAtMs) * 100) / 100
              : null,
          stopLatencyMs:
            clickedAtMs !== null && finalStopAt !== null
              ? Math.round(Math.max(0, finalStopAt - clickedAtMs) * 100) / 100
              : null,
          cancelPhase: wasCancelled ? 'compacting' : null,
          preCancelled: false,
          cancelledSlots,
          ackedSlots,
          revokedQueuedTasks: 0,
          lateMessagesDropped,
        },
      });
      return res.result;
    } finally {
      this.activeJobs.delete(jobId);
      this.activeLateDropCounters.delete(lateKey);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  /**
   * Extracts castable skill palette & cancel/coaxial timing hints from Primary Worker shards.
   */
  async getOptimizerPalette(
    scenario: CombatScenario,
    options?: ExtractPaletteOptions,
  ): Promise<readonly OptimizerSkillMetadata[]> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_OPTIMIZER_PALETTE',
      reqId,
      scenario,
      options,
    });
    const used = collectScenarioShardIds(scenario);
    for (const cid of used.charIds) this.primaryLoadedChars.add(cid);
    for (const eid of used.enemyIds) this.primaryLoadedEnemies.add(eid);
    if (res.type !== 'OPTIMIZER_PALETTE') {
      throw new Error(`Unexpected response to GET_OPTIMIZER_PALETTE: ${res.type}`);
    }
    return res.palette;
  }

  /**
   * Executes Phase 2 deterministic Beam Search across the multi-worker pool (W = 1..4)
   * with streaming progress, cooperative `< 50 ms` AbortSignal cancellation, and automatic
   * fallback to W = 1.
   */
  async runBeamSearch(
    scenario: CombatScenario,
    options: BeamSearchOptions,
  ): Promise<BeamSearchResult> {
    let palette = options.palette;
    let enabledSkillKeys = options.enabledSkillKeys;
    if (!palette || palette.length === 0) {
      const extracted = await this.getOptimizerPalette(scenario, { onlyDefaultSelected: false });
      palette = extracted;
      if (!enabledSkillKeys || enabledSkillKeys.length === 0) {
        enabledSkillKeys = extracted.filter((it) => it.defaultSelected).map((it) => it.key);
      }
    }

    let currentBatchJobId: number | null = null;
    let lastProgress: BeamSearchProgress | null = null;
    let lastWorkersUsed = this.getPoolStatus().maxWorkers;

    const onAbort = (): void => {
      if (currentBatchJobId !== null) {
        this.cancelJob(currentBatchJobId);
      }
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      return await optimizeRotationBeamSearch(
        scenario,
        null,
        {
          ...options,
          onDeadline: onAbort,
          palette,
          enabledSkillKeys,
          onProgress: (prog) => {
            lastProgress = prog;
            options.onProgress?.({ ...prog, workers: lastWorkersUsed });
          },
        },
        async (batchScenarios) => {
          if (options.signal?.aborted || options.isCancelled?.()) return [];
          const jobId = this.nextJobId++;
          currentBatchJobId = jobId;
          try {
            const out = await this.evaluateCandidateBatch(batchScenarios, {
              jobId,
              progressStep: Math.max(2, Math.min(8, Math.ceil(batchScenarios.length / 8))),
              onProgress: (bp) => {
                lastWorkersUsed = bp.workers;
                if (lastProgress) {
                  options.onProgress?.({
                    ...lastProgress,
                    completedInPly: bp.completed,
                    totalInPly: bp.total,
                    workers: bp.workers,
                  });
                }
              },
            });
            lastWorkersUsed = out.workerCountUsed;
            if (out.cancelled) return [];
            return out.results;
          } finally {
            if (currentBatchJobId === jobId) currentBatchJobId = null;
          }
        },
      );
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
    }
  }

  /**
   * Runs post-search Monte Carlo verification across Top-K Beam Search candidates
   * through the M5b multi-worker pool.
   */
  async verifyTopCandidatesWithMonteCarlo(
    baseScenario: CombatScenario,
    candidates: readonly EvaluatedRotationCandidate[],
    options?: {
      readonly topN?: number;
      readonly iterations?: number;
      readonly signal?: AbortSignal;
      readonly onProgress?: (info: {
        readonly candidateIndex: number;
        readonly topN: number;
        readonly completed: number;
        readonly total: number;
        readonly workers: number;
      }) => void;
    },
  ): Promise<readonly CandidateMcVerificationEntry[]> {
    const topN = Math.max(1, Math.min(candidates.length, options?.topN ?? 3));
    let currentMcJobId: number | null = null;
    const onAbort = (): void => {
      if (currentMcJobId !== null) this.cancelJob(currentMcJobId);
    };
    options?.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      return await verifyCandidatesWithMonteCarlo(
        baseScenario,
        candidates,
        async (sc, iterations, candIdx) => {
          if (options?.signal?.aborted) return null;
          const jobId = this.nextJobId++;
          currentMcJobId = jobId;
          try {
            const out = await this.runParallelMonteCarlo(sc, iterations, {
              jobId,
              onProgress: (p) => {
                options?.onProgress?.({
                  candidateIndex: candIdx,
                  topN,
                  completed: p.completed,
                  total: p.total,
                  workers: p.workers,
                });
              },
            });
            return out.cancelled ? null : out.summary;
          } finally {
            if (currentMcJobId === jobId) currentMcJobId = null;
          }
        },
        {
          topN,
          iterations: options?.iterations ?? 200,
          signal: options?.signal,
        },
      );
    } finally {
      options?.signal?.removeEventListener('abort', onAbort);
    }
  }

  async getCharacterMacros(
    characterId: string,
    opts?: {
      readonly loadout?: RosterLoadout;
      readonly offensiveAssist?: boolean;
      readonly scenarioForAudit?: CombatScenario;
    },
  ): Promise<{
    readonly entries: readonly { readonly macro: ComboMacroDef; readonly preview: ComboMacroPreviewMetrics }[];
    readonly offensiveAssistAudit?: OffensiveAssistAuditReport;
  }> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_CHAR_MACROS',
      reqId,
      characterId,
      loadout: opts?.loadout,
      offensiveAssist: opts?.offensiveAssist,
      scenarioForAudit: opts?.scenarioForAudit,
    });
    if (res.type !== 'CHAR_MACROS_RESULT') {
      throw new Error(`Unexpected response to GET_CHAR_MACROS: ${res.type}`);
    }
    return {
      entries: res.entries,
      offensiveAssistAudit: res.offensiveAssistAudit,
    };
  }

  async compareOffensiveAssist(scenario: CombatScenario): Promise<OffensiveAssistComparison> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'COMPARE_OFFENSIVE_ASSIST',
      reqId,
      scenario,
    });
    if (res.type !== 'OFFENSIVE_ASSIST_COMPARE_RESULT') {
      throw new Error(`Unexpected response to COMPARE_OFFENSIVE_ASSIST: ${res.type}`);
    }
    return res.comparison;
  }

  private buildSlotStatsList(
    statsBySlotId: ReadonlyMap<
      number,
      {
        readonly slotId: number;
        readonly isPrimary: boolean;
        coarseClaimed: number;
        coarseCompleted: number;
        refineClaimed: number;
        refineCompleted: number;
        pairClaimed: number;
        pairCompleted: number;
      }
    >,
  ): readonly PoolSlotWorkStats[] {
    return Array.from(statsBySlotId.values())
      .sort((a, b) => a.slotId - b.slotId)
      .map((s) => ({
        slotId: s.slotId,
        isPrimary: s.isPrimary,
        coarseClaimed: s.coarseClaimed,
        coarseCompleted: s.coarseCompleted,
        refineClaimed: s.refineClaimed,
        refineCompleted: s.refineCompleted,
        pairClaimed: s.pairClaimed,
        pairCompleted: s.pairCompleted,
        totalClaimed: s.coarseClaimed + s.refineClaimed + s.pairClaimed,
        totalCompleted: s.coarseCompleted + s.refineCompleted + s.pairCompleted,
      }));
  }

  /**
   * Executes C2 Macro Whole-Rotation Search using the unified worker pool (global max 4)
   * with main-thread dynamic work-queue dispatch across coarse + refine phases,
   * 100% deterministic W=1/W=2/W=4 parity, aux crash re-queue fallback, and `< 50 ms` cancel.
   */
  async runMacroSearch(
    scenario: CombatScenario,
    options?: Omit<MacroSearchOptions, 'forwardChains'> & { readonly taskId?: number },
  ): Promise<MacroSearchResult> {
    const startedAtMs = performance.now();
    const taskId = options?.taskId ?? ++this.autoTaskSeq;
    const { signal, onProgress, taskId: _ignoredTaskId, ...opts } = options ?? {};
    const strategy = opts.strategy ?? 'standard_cycle';
    const quality = opts.quality ?? 'fast';
    const rawTargetDur =
      opts.targetDurationMs ??
      (scenario.durationMs >= 20_000 && scenario.durationMs <= 60_000 ? scenario.durationMs : 50_000);
    const targetDurationMs = Math.max(15_000, Math.min(60_000, Math.round(rawTargetDur)));
    const maxCandidates = Math.max(1, Math.min(10, opts.maxCandidates ?? 5));

    this.recordNextTaskStarted('macro_search', startedAtMs);

    const makeCancelledResult = (totalEvaluations = 0): MacroSearchResult => ({
      strategy,
      quality,
      targetDurationMs,
      totalEvaluations,
      elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
      cancelled: true,
      best: null,
      candidates: [],
      rejectedDraftCount: 0,
      failureReasons: [{ code: 'CANCELLED', count: 1, detail: 'Macro search cancelled' }],
    });

    if (signal?.aborted) {
      const clickedAtMs = this.consumeCancelClickedAt('macro_search', taskId) ?? startedAtMs;
      const now = performance.now();
      this.saveDiagnostics({
        kind: 'macro_search',
        taskId,
        startedAtMs,
        finishedAtMs: now,
        workerCountUsed: 0,
        maxActiveWorkersObserved: 0,
        fallbackTriggered: false,
        cancelled: true,
        stagesSeen: [],
        slots: [],
        cancel: {
          clickedAtMs: Math.round(clickedAtMs * 100) / 100,
          ackAtMs: Math.round(now * 100) / 100,
          computeStoppedAtMs: Math.round(now * 100) / 100,
          nextTaskStartedAtMs: null,
          ackLatencyMs: 0,
          stopLatencyMs: 0,
          cancelPhase: 'pre_cancelled',
          preCancelled: true,
          cancelledSlots: 0,
          ackedSlots: 0,
          revokedQueuedTasks: 0,
          lateMessagesDropped: 0,
        },
      });
      return makeCancelledResult(0);
    }

    const jobId = this.nextJobId++;
    const job = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
    this.activeJobs.set(jobId, job);
    let batchId: number | undefined;
    let activeQueue: number[] | null = null;
    let currentStage = 'analyzing';
    const stagesSeen = new Set<string>();
    const recordStage = (st: string) => {
      currentStage = st;
      stagesSeen.add(st);
    };

    const slotStatsMap = new Map<
      number,
      {
        readonly slotId: number;
        readonly isPrimary: boolean;
        coarseClaimed: number;
        coarseCompleted: number;
        refineClaimed: number;
        refineCompleted: number;
        pairClaimed: number;
        pairCompleted: number;
      }
    >();
    const touchSlot = (slotId: number, isPrimary: boolean) => {
      let st = slotStatsMap.get(slotId);
      if (!st) {
        st = {
          slotId,
          isPrimary,
          coarseClaimed: 0,
          coarseCompleted: 0,
          refineClaimed: 0,
          refineCompleted: 0,
          pairClaimed: 0,
          pairCompleted: 0,
        };
        slotStatsMap.set(slotId, st);
      }
      return st;
    };

    let clickedAtMs: number | null = null;
    let ackAtMs: number | null = null;
    let cancelPhase: string | null = null;
    let cancelledSlots = 0;
    let ackedSlots = 0;
    let revokedQueuedTasks = 0;
    let lateMessagesDropped = 0;
    let fallbackTriggered = false;
    let workerCountUsed = 1;
    let maxActiveWorkersObserved = 1;

    const lateKey = `macro_search:${taskId}`;
    this.activeLateDropCounters.set(lateKey, () => {
      lateMessagesDropped += 1;
    });

    const onAckSlot = (at: number) => {
      ackedSlots += 1;
      ackAtMs = ackAtMs === null ? at : Math.max(ackAtMs, at);
    };

    const abort = () => {
      if (clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('macro_search', taskId) ?? performance.now();
        cancelPhase = currentStage;
      }
      if (activeQueue && activeQueue.length > 0) {
        revokedQueuedTasks += activeQueue.length;
        activeQueue.length = 0;
      }
      let sent = this.cancelJob(jobId, onAckSlot);
      if (batchId !== undefined) {
        sent += this.cancelJob(batchId, onAckSlot);
      }
      cancelledSlots += sent;
      if (sent === 0 && ackAtMs === null) {
        ackAtMs = performance.now();
      }
    };
    signal?.addEventListener('abort', abort, { once: true });

    const finalizeDiagnostics = (cancelled: boolean) => {
      const finishedAtMs = performance.now();
      if (cancelled && clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('macro_search', taskId) ?? finishedAtMs;
        cancelPhase = cancelPhase ?? currentStage;
      }
      const finalAckAt = cancelled ? (ackAtMs ?? finishedAtMs) : null;
      const finalStopAt = cancelled ? finishedAtMs : null;
      this.saveDiagnostics({
        kind: 'macro_search',
        taskId,
        startedAtMs,
        finishedAtMs,
        workerCountUsed,
        maxActiveWorkersObserved,
        fallbackTriggered,
        cancelled,
        stagesSeen: Array.from(stagesSeen),
        slots: this.buildSlotStatsList(slotStatsMap),
        cancel: {
          clickedAtMs: clickedAtMs !== null ? Math.round(clickedAtMs * 100) / 100 : null,
          ackAtMs: finalAckAt !== null ? Math.round(finalAckAt * 100) / 100 : null,
          computeStoppedAtMs: finalStopAt !== null ? Math.round(finalStopAt * 100) / 100 : null,
          nextTaskStartedAtMs: null,
          ackLatencyMs:
            clickedAtMs !== null && finalAckAt !== null
              ? Math.round(Math.max(0, finalAckAt - clickedAtMs) * 100) / 100
              : null,
          stopLatencyMs:
            clickedAtMs !== null && finalStopAt !== null
              ? Math.round(Math.max(0, finalStopAt - clickedAtMs) * 100) / 100
              : null,
          cancelPhase,
          preCancelled: false,
          cancelledSlots,
          ackedSlots,
          revokedQueuedTasks,
          lateMessagesDropped,
        },
      });
    };

    const sendMacroTask = async (
      slot: ManagedWorkerSlot,
      taskOpts: Omit<MacroSearchOptions, 'forwardChains' | 'signal' | 'onProgress'>,
      handleProgress?: (prog: NonNullable<Parameters<NonNullable<MacroSearchOptions['onProgress']>>[0]>) => void,
    ): Promise<MacroSearchResult> => {
      const res = await this.sendToSlot(
        slot,
        {
          type: 'RUN_MACRO_SEARCH',
          reqId: this.nextReqId++,
          jobId,
          scenario,
          options: taskOpts,
        },
        undefined,
        (msg) => {
          if (msg.type !== 'MACRO_SEARCH_PROGRESS') return;
          if (job.cancelled || signal?.aborted) {
            lateMessagesDropped += 1;
            return;
          }
          handleProgress?.(msg.progress);
        },
      );
      if (res.type !== 'MACRO_SEARCH_RESULT') {
        throw new Error(`Unexpected response to RUN_MACRO_SEARCH: ${res.type}`);
      }
      return res.result;
    };

    this.cancelIdleTimer();
    this.activeParallelJobs += 1;
    let totalEvalCount = 0;

    try {
      // Single-worker fast path (W=1 or already degraded)
      if (this.configuredMaxWorkers === 1 || this.degradedToSingle) {
        const w0 = touchSlot(this.primary.id, true);
        let coarseSeenTotal = 0;
        let refineSeenTotal = 0;
        const singleRes = await sendMacroTask(this.primary, opts, (prog) => {
          recordStage(prog.stage);
          if (prog.stage === 'coarse') {
            coarseSeenTotal = Math.max(coarseSeenTotal, prog.total);
            w0.coarseClaimed = coarseSeenTotal;
            w0.coarseCompleted = Math.max(w0.coarseCompleted, prog.completed);
          } else if (prog.stage === 'refining') {
            refineSeenTotal = Math.max(refineSeenTotal, prog.total);
            w0.refineClaimed = refineSeenTotal;
            w0.refineCompleted = Math.max(w0.refineCompleted, prog.completed);
          }
          onProgress?.(prog);
        });
        const cancelled = Boolean(singleRes.cancelled || job.cancelled || signal?.aborted);
        if (!cancelled) {
          if (coarseSeenTotal > 0) w0.coarseCompleted = coarseSeenTotal;
          if (singleRes.refineCount) {
            w0.refineClaimed = singleRes.refineCount;
            w0.refineCompleted = singleRes.refineCount;
          }
        }
        finalizeDiagnostics(cancelled);
        return singleRes;
      }

      // Phase 1: Fast skeleton preparation on Primary Worker (does NOT block Primary on sub-tasks)
      recordStage('analyzing');
      const draft = await sendMacroTask(this.primary, { ...opts, prepareOnly: true }, (prog) => {
        if (prog.stage === 'analyzing') {
          recordStage(prog.stage);
          onProgress?.(prog);
        }
      });
      const {
        prepared,
        preparedSkeletons,
        preparedExecHints,
        refineCount: preparedRefineCount,
        ...emptyMeta
      } = draft;
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.totalEvaluations);
      }
      if (!prepared || prepared.length === 0) {
        finalizeDiagnostics(Boolean(draft.cancelled));
        return { ...emptyMeta, cancelled: Boolean(draft.cancelled) };
      }

      // Phase 2: Parallel coarse evaluation across unified pool (<= 4 workers)
      recordStage('coarse');
      onProgress?.({
        stage: 'coarse',
        completed: 0,
        total: prepared.length,
        evaluated: 0,
        elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
        bestSoFar: null,
      });
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(totalEvalCount);
      }

      batchId = this.nextJobId++;
      const batch = await this.evaluateCandidateBatch(prepared, {
        jobId: batchId,
        forceParallel: true,
        needForwardChains: true,
        skipCycleAudit: true,
        signal,
        progressStep: 1,
        onProgress: (bp) => {
          if (job.cancelled || signal?.aborted) {
            lateMessagesDropped += 1;
            return;
          }
          onProgress?.({
            stage: 'coarse',
            completed: bp.completed,
            total: bp.total,
            evaluated: bp.completed,
            elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
            bestSoFar: null,
          });
        },
      });
      batchId = undefined;
      if (batch.fallbackTriggered) fallbackTriggered = true;
      workerCountUsed = Math.max(workerCountUsed, batch.workerCountUsed);
      maxActiveWorkersObserved = Math.max(maxActiveWorkersObserved, batch.workerCountUsed);
      for (const ss of batch.slotStats ?? []) {
        const st = touchSlot(ss.slotId, ss.isPrimary);
        st.coarseClaimed += ss.claimed;
        st.coarseCompleted += ss.completed;
      }
      totalEvalCount += prepared.length;

      if (batch.cancelled || job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(totalEvalCount);
      }

      // Phase 3: Main-thread dynamic work-queue refinement across <= 4 pool workers
      const refineCount = Math.max(
        1,
        preparedRefineCount ?? (quality === 'deep' ? Math.min(5, prepared.length) : Math.min(3, prepared.length)),
      );
      const ids = collectScenariosShardIds([...prepared, scenario]);
      const validCharIds = ids.charIds.filter(
        (c) => this.primaryAvailableChars.size === 0 || this.primaryAvailableChars.has(c),
      );
      const validEnemyIds = Array.from(new Set([...ids.enemyIds, 'custom_dummy'])).filter(
        (e) => this.primaryAvailableEnemies.size === 0 || this.primaryAvailableEnemies.has(e),
      );
      const ready = await this.ensureAuxPoolReady(
        validCharIds,
        validEnemyIds,
        Math.min(this.configuredMaxWorkers, refineCount),
        true,
        () => job.cancelled || Boolean(signal?.aborted),
        signal,
      );
      if (ready.fallbackTriggered) fallbackTriggered = true;
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(totalEvalCount);
      }

      const activeSlots = ready.workers.slice(0, Math.min(this.configuredMaxWorkers, refineCount));
      for (const slot of activeSlots) job.slots.add(slot);
      workerCountUsed = Math.max(workerCountUsed, activeSlots.length);
      maxActiveWorkersObserved = Math.max(maxActiveWorkersObserved, activeSlots.length);
      this.lastJobWorkerCount = activeSlots.length;
      this.emitStatus();

      recordStage('refining');
      const queue = Array.from({ length: refineCount }, (_, i) => i);
      activeQueue = queue;
      const partsByIndex = new Map<number, MacroSearchResult>();
      let completedRefines = 0;
      let liveBest: MacroSearchCandidate | null = null;

      const runWorkerLoop = async (slot: ManagedWorkerSlot): Promise<void> => {
        while (!job.cancelled && !signal?.aborted) {
          const nextIdx = queue.shift();
          if (nextIdx === undefined) break;
          const st = touchSlot(slot.id, slot.isPrimary);
          st.refineClaimed += 1;
          try {
            const part = await sendMacroTask(
              slot,
              {
                ...opts,
                refineTask: {
                  indices: [nextIdx],
                  coarseMetrics: batch.results,
                  rawPerIndex: true,
                  preparedSkeletons,
                  preparedExecHints,
                },
              },
              (prog) => {
                if (prog.stage === 'done') return;
                if (prog.stage === 'compacting') {
                  recordStage('compacting');
                  onProgress?.({
                    stage: 'compacting',
                    completed: completedRefines,
                    total: refineCount,
                    evaluated: totalEvalCount + prog.evaluated,
                    elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
                    bestSoFar: liveBest,
                  });
                } else if (prog.stage === 'refining') {
                  recordStage('refining');
                  onProgress?.({
                    stage: 'refining',
                    completed: completedRefines,
                    total: refineCount,
                    evaluated: totalEvalCount + prog.evaluated,
                    elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
                    bestSoFar: liveBest,
                  });
                }
              },
            );
            if (job.cancelled || signal?.aborted || part.cancelled) {
              break;
            }
            st.refineCompleted += 1;
            completedRefines += 1;
            totalEvalCount += part.totalEvaluations;
            partsByIndex.set(nextIdx, part);
            for (const cand of part.candidates) {
              if (!liveBest || compareMacroCandidates(cand, liveBest) < 0) {
                liveBest = cand;
              }
            }
            recordStage('refining');
            onProgress?.({
              stage: 'refining',
              completed: completedRefines,
              total: refineCount,
              evaluated: totalEvalCount,
              elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
              bestSoFar: liveBest,
            });
          } catch (err) {
            if (job.cancelled || signal?.aborted) break;
            if (!slot.isPrimary) {
              fallbackTriggered = true;
              this.removeAuxSlot(slot);
              if (this.auxSlots.length === 0) {
                this.degradedToSingle = true;
                this.emitStatus();
              }
              queue.unshift(nextIdx);
              return;
            }
            throw err;
          }
        }
      };

      let emittedRefineStart = false;
      while (queue.length > 0 && !job.cancelled && !signal?.aborted) {
        const aliveSlots = activeSlots.filter((s) => s.alive);
        if (aliveSlots.length === 0) {
          throw new Error('All combat worker slots terminated during macro search');
        }
        const wave = Promise.all(aliveSlots.map((slot) => runWorkerLoop(slot)));
        if (!emittedRefineStart) {
          emittedRefineStart = true;
          onProgress?.({
            stage: 'refining',
            completed: 0,
            total: refineCount,
            evaluated: totalEvalCount,
            elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
            bestSoFar: null,
          });
        }
        await wave;
      }
      activeQueue = null;

      if (job.cancelled || signal?.aborted || partsByIndex.size < refineCount) {
        finalizeDiagnostics(true);
        return makeCancelledResult(totalEvalCount);
      }

      // Deterministic merge in strict 0..refineCount-1 order -> 100% identical to W=1!
      const orderedRaw: MacroSearchRawOutcome[] = [];
      for (let i = 0; i < refineCount; i++) {
        const part = partsByIndex.get(i);
        if (part?.rawOutcomes) {
          for (const raw of part.rawOutcomes) orderedRaw.push(raw);
        }
      }
      const merged = mergeMacroSearchRawOutcomes(orderedRaw, maxCandidates);
      const elapsedMs = Math.round((performance.now() - startedAtMs) * 10) / 10;

      recordStage('done');
      onProgress?.({
        stage: 'done',
        completed: refineCount,
        total: refineCount,
        evaluated: totalEvalCount,
        elapsedMs,
        bestSoFar: merged.best,
      });

      finalizeDiagnostics(false);
      return {
        refineCount,
        strategy,
        quality,
        targetDurationMs,
        totalEvaluations: totalEvalCount,
        elapsedMs,
        cancelled: false,
        best: merged.best,
        candidates: merged.candidates,
        drafts: merged.drafts,
        rejectedDraftCount: merged.rejectedDraftCount,
        failureReasons: merged.failureReasons,
      };
    } catch (error) {
      abort();
      finalizeDiagnostics(Boolean(job.cancelled || signal?.aborted));
      throw error;
    } finally {
      activeQueue = null;
      this.activeJobs.delete(jobId);
      this.activeLateDropCounters.delete(lateKey);
      signal?.removeEventListener('abort', abort);
      this.activeParallelJobs = Math.max(0, this.activeParallelJobs - 1);
      this.scheduleIdleReclaimIfNeeded();
    }
  }

  /**
   * Executes C3 Roster Solver using the unified worker pool (global max 4) with
   * main-thread dynamic work-queue dispatch across coarse, Team A refine, and
   * Abyss dual-team pairing, 100% deterministic W=1/W=2/W=4 parity, aux crash
   * re-queue fallback, and `< 50 ms` cancel.
   */
  async runRosterSolver(
    options: Omit<RosterSolverOptions, 'forwardChains'> & { readonly taskId?: number },
  ): Promise<RosterSolverResult> {
    const startedAtMs = performance.now();
    const taskId = options.taskId ?? ++this.autoTaskSeq;
    const { signal, onProgress, taskId: _ignoredTaskId, ...opts } = options;
    const topK = Math.max(1, Math.min(8, opts.topK ?? 5));
    const requireFullEquipment = Boolean(opts.constraints?.requireFullEquipment);
    const equipmentPolicy = requireFullEquipment ? 'require_full' : 'allow_empty';
    const teamSize = Math.max(1, Math.min(4, opts.constraints?.teamSize ?? 4));
    const requiredMembers = opts.mode === 'abyss_dual_team' ? teamSize * 2 : teamSize;

    this.recordNextTaskStarted('roster_solver', startedAtMs);

    const zeroShortfall: EquipmentShortfallSummary = {
      requiredMembers,
      availableBySlot: { M: 0, E: 0, S1: 0, S2: 0, S3: 0, S4: 0 },
      shortfallBySlot: { M: 0, E: 0, S1: 0, S2: 0, S3: 0, S4: 0 },
      totalShortfall: 0,
    };

    const makeCancelledResult = (
      baseShortfall: EquipmentShortfallSummary = zeroShortfall,
      coarseCount = 0,
      refinedCount = 0,
      totalEvaluations = 0,
    ): RosterSolverResult => ({
      mode: opts.mode,
      boxMode: opts.box.mode,
      equipmentPolicy,
      equipmentShortfall: baseShortfall,
      failureReasons: [{ code: 'CANCELLED', detail: 'Roster solver cancelled' }],
      coarseCandidateCount: coarseCount,
      refinedCount,
      totalEvaluations,
      elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
      cancelled: true,
      singleTeams: [],
      dualTeams: [],
      upgradeHints: [],
      idleReplacements: [],
    });

    if (signal?.aborted) {
      const clickedAtMs = this.consumeCancelClickedAt('roster_solver', taskId) ?? startedAtMs;
      const now = performance.now();
      this.saveDiagnostics({
        kind: 'roster_solver',
        taskId,
        startedAtMs,
        finishedAtMs: now,
        workerCountUsed: 0,
        maxActiveWorkersObserved: 0,
        fallbackTriggered: false,
        cancelled: true,
        stagesSeen: [],
        slots: [],
        cancel: {
          clickedAtMs: Math.round(clickedAtMs * 100) / 100,
          ackAtMs: Math.round(now * 100) / 100,
          computeStoppedAtMs: Math.round(now * 100) / 100,
          nextTaskStartedAtMs: null,
          ackLatencyMs: 0,
          stopLatencyMs: 0,
          cancelPhase: 'pre_cancelled',
          preCancelled: true,
          cancelledSlots: 0,
          ackedSlots: 0,
          revokedQueuedTasks: 0,
          lateMessagesDropped: 0,
        },
      });
      return makeCancelledResult();
    }

    const jobId = this.nextJobId++;
    const job = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
    this.activeJobs.set(jobId, job);
    let batchId: number | undefined;
    let activeQueue: number[] | null = null;
    let currentStage = 'generating';
    const stagesSeen = new Set<string>();
    const recordStage = (st: string) => {
      currentStage = st;
      stagesSeen.add(st);
    };

    const slotStatsMap = new Map<
      number,
      {
        readonly slotId: number;
        readonly isPrimary: boolean;
        coarseClaimed: number;
        coarseCompleted: number;
        refineClaimed: number;
        refineCompleted: number;
        pairClaimed: number;
        pairCompleted: number;
      }
    >();
    const touchSlot = (slotId: number, isPrimary: boolean) => {
      let st = slotStatsMap.get(slotId);
      if (!st) {
        st = {
          slotId,
          isPrimary,
          coarseClaimed: 0,
          coarseCompleted: 0,
          refineClaimed: 0,
          refineCompleted: 0,
          pairClaimed: 0,
          pairCompleted: 0,
        };
        slotStatsMap.set(slotId, st);
      }
      return st;
    };

    let clickedAtMs: number | null = null;
    let ackAtMs: number | null = null;
    let cancelPhase: string | null = null;
    let cancelledSlots = 0;
    let ackedSlots = 0;
    let revokedQueuedTasks = 0;
    let lateMessagesDropped = 0;
    let fallbackTriggered = false;
    let workerCountUsed = 1;
    let maxActiveWorkersObserved = 1;

    const lateKey = `roster_solver:${taskId}`;
    this.activeLateDropCounters.set(lateKey, () => {
      lateMessagesDropped += 1;
    });

    const onAckSlot = (at: number) => {
      ackedSlots += 1;
      ackAtMs = ackAtMs === null ? at : Math.max(ackAtMs, at);
    };

    const abort = () => {
      if (clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('roster_solver', taskId) ?? performance.now();
        cancelPhase = currentStage;
      }
      if (activeQueue && activeQueue.length > 0) {
        revokedQueuedTasks += activeQueue.length;
        activeQueue.length = 0;
      }
      let sent = this.cancelJob(jobId, onAckSlot);
      if (batchId !== undefined) {
        sent += this.cancelJob(batchId, onAckSlot);
      }
      cancelledSlots += sent;
      if (sent === 0 && ackAtMs === null) {
        ackAtMs = performance.now();
      }
    };
    signal?.addEventListener('abort', abort, { once: true });

    const finalizeDiagnostics = (cancelled: boolean) => {
      const finishedAtMs = performance.now();
      if (cancelled && clickedAtMs === null) {
        clickedAtMs = this.consumeCancelClickedAt('roster_solver', taskId) ?? finishedAtMs;
        cancelPhase = cancelPhase ?? currentStage;
      }
      const finalAckAt = cancelled ? (ackAtMs ?? finishedAtMs) : null;
      const finalStopAt = cancelled ? finishedAtMs : null;
      this.saveDiagnostics({
        kind: 'roster_solver',
        taskId,
        startedAtMs,
        finishedAtMs,
        workerCountUsed,
        maxActiveWorkersObserved,
        fallbackTriggered,
        cancelled,
        stagesSeen: Array.from(stagesSeen),
        slots: this.buildSlotStatsList(slotStatsMap),
        cancel: {
          clickedAtMs: clickedAtMs !== null ? Math.round(clickedAtMs * 100) / 100 : null,
          ackAtMs: finalAckAt !== null ? Math.round(finalAckAt * 100) / 100 : null,
          computeStoppedAtMs: finalStopAt !== null ? Math.round(finalStopAt * 100) / 100 : null,
          nextTaskStartedAtMs: null,
          ackLatencyMs:
            clickedAtMs !== null && finalAckAt !== null
              ? Math.round(Math.max(0, finalAckAt - clickedAtMs) * 100) / 100
              : null,
          stopLatencyMs:
            clickedAtMs !== null && finalStopAt !== null
              ? Math.round(Math.max(0, finalStopAt - clickedAtMs) * 100) / 100
              : null,
          cancelPhase,
          preCancelled: false,
          cancelledSlots,
          ackedSlots,
          revokedQueuedTasks,
          lateMessagesDropped,
        },
      });
    };

    const sendSolverTask = async (
      slot: ManagedWorkerSlot,
      solverPhase: RosterSolverPhase | undefined,
      handleProgress?: (prog: NonNullable<Parameters<NonNullable<RosterSolverOptions['onProgress']>>[0]>) => void,
    ): Promise<RosterSolverResult> => {
      const res = await this.sendToSlot(
        slot,
        {
          type: 'RUN_ROSTER_SOLVER',
          reqId: this.nextReqId++,
          jobId,
          options: solverPhase ? { ...opts, solverPhase } : opts,
        },
        undefined,
        (msg) => {
          if (msg.type !== 'ROSTER_SOLVER_PROGRESS') return;
          if (job.cancelled || signal?.aborted) {
            lateMessagesDropped += 1;
            return;
          }
          handleProgress?.(msg.progress);
        },
      );
      if (res.type !== 'ROSTER_SOLVER_RESULT') {
        throw new Error(`Unexpected response to RUN_ROSTER_SOLVER: ${res.type}`);
      }
      return res.result;
    };

    this.cancelIdleTimer();
    this.activeParallelJobs += 1;
    let totalEvalCount = 0;

    try {
      // Single-worker fast path (W=1 or already degraded)
      if (this.configuredMaxWorkers === 1 || this.degradedToSingle) {
        const w0 = touchSlot(this.primary.id, true);
        let coarseTotal = 0;
        let refineTotal = 0;
        let pairTotal = 0;
        const singleRes = await sendSolverTask(this.primary, undefined, (prog) => {
          recordStage(prog.stage);
          if (prog.stage === 'coarse') {
            coarseTotal = Math.max(coarseTotal, prog.total);
            w0.coarseClaimed = coarseTotal;
            w0.coarseCompleted = Math.max(w0.coarseCompleted, prog.completed);
          } else if (prog.stage === 'refining') {
            refineTotal = Math.max(refineTotal, prog.total);
            w0.refineClaimed = refineTotal;
            w0.refineCompleted = Math.max(w0.refineCompleted, prog.completed);
          } else if (prog.stage === 'pairing') {
            pairTotal = Math.max(pairTotal, prog.total);
            w0.pairClaimed = pairTotal;
            w0.pairCompleted = Math.max(w0.pairCompleted, prog.completed);
          }
          onProgress?.(prog);
        });
        const cancelled = Boolean(singleRes.cancelled || job.cancelled || signal?.aborted);
        if (!cancelled) {
          w0.coarseClaimed = singleRes.coarseCandidateCount;
          w0.coarseCompleted = singleRes.coarseCandidateCount;
          if (refineTotal > 0) {
            w0.refineClaimed = refineTotal;
            w0.refineCompleted = refineTotal;
          }
          if (pairTotal > 0) {
            w0.pairClaimed = pairTotal;
            w0.pairCompleted = pairTotal;
          }
        }
        finalizeDiagnostics(cancelled);
        return singleRes;
      }

      // Phase 1: Prepare coarse candidates & inventory checks on Primary
      recordStage('generating');
      onProgress?.({
        stage: 'generating',
        completed: 0,
        total: 1,
        evaluated: 0,
        elapsedMs: 0,
      });
      const draft = await sendSolverTask(this.primary, { kind: 'prepare' });
      const { prepared, phaseMeta: prepMeta, ...emptyBase } = draft;
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.equipmentShortfall, draft.coarseCandidateCount, 0, draft.totalEvaluations);
      }
      if (!prepared || prepared.length === 0) {
        finalizeDiagnostics(Boolean(draft.cancelled));
        return { ...emptyBase, cancelled: Boolean(draft.cancelled) };
      }

      const failureReasons: RosterSolverFailureReason[] = [...draft.failureReasons];
      const addFailure = (reason: RosterSolverFailureReason) => {
        if (!failureReasons.some((f) => f.code === reason.code && f.detail === reason.detail)) {
          failureReasons.push(reason);
        }
      };
      const observedMinMissing: Partial<Record<LoadoutSlotCode, number>> = {
        ...(prepMeta?.observedMinMissing ?? {}),
      };
      const mergeObservedMissing = (src: Readonly<Partial<Record<LoadoutSlotCode, number>>> | undefined) => {
        if (!src) return;
        for (const sl of ['M', 'E', 'S1', 'S2', 'S3', 'S4'] as const) {
          const val = src[sl];
          if (val === undefined) continue;
          const prev = observedMinMissing[sl];
          observedMinMissing[sl] = prev === undefined ? val : Math.min(prev, val);
        }
      };

      // Phase 2: Parallel coarse sweep across unified pool (<= 4 workers)
      recordStage('coarse');
      onProgress?.({
        stage: 'coarse',
        completed: 0,
        total: prepared.length,
        evaluated: totalEvalCount,
        elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
      });
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.equipmentShortfall, prepared.length, 0, totalEvalCount);
      }

      batchId = this.nextJobId++;
      const batch = await this.evaluateCandidateBatch(prepared, {
        jobId: batchId,
        forceParallel: true,
        needForwardChains: true,
        skipCycleAudit: true,
        signal,
        progressStep: 1,
        onProgress: (bp) => {
          if (job.cancelled || signal?.aborted) {
            lateMessagesDropped += 1;
            return;
          }
          onProgress?.({
            stage: 'coarse',
            completed: bp.completed,
            total: bp.total,
            evaluated: bp.completed,
            elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
          });
        },
      });
      batchId = undefined;
      if (batch.fallbackTriggered) fallbackTriggered = true;
      workerCountUsed = Math.max(workerCountUsed, batch.workerCountUsed);
      maxActiveWorkersObserved = Math.max(maxActiveWorkersObserved, batch.workerCountUsed);
      for (const ss of batch.slotStats ?? []) {
        const st = touchSlot(ss.slotId, ss.isPrimary);
        st.coarseClaimed += ss.claimed;
        st.coarseCompleted += ss.completed;
      }
      totalEvalCount += prepared.length;

      if (batch.cancelled || job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.equipmentShortfall, prepared.length, 0, totalEvalCount);
      }

      // Hydrate pool with all owned chars + Stage A/B enemies + forwardChains for refine & pairing
      const refineCount = Math.max(
        1,
        prepMeta?.refineLimit ?? Math.min(Math.max(1, Math.min(10, opts.refineTeamLimit ?? 6)), prepared.length),
      );
      const ownedCharIds = Object.values(opts.box.characters)
        .filter((c) => c.owned)
        .map((c) => c.characterId);
      const prepIds = collectScenariosShardIds(prepared);
      const validCharIds = Array.from(new Set([...prepIds.charIds, ...ownedCharIds])).filter(
        (c) => this.primaryAvailableChars.size === 0 || this.primaryAvailableChars.has(c),
      );
      const validEnemyIds = Array.from(
        new Set([
          ...prepIds.enemyIds,
          opts.stageA.enemy.enemyId,
          ...(opts.stageB ? [opts.stageB.enemy.enemyId] : []),
          'custom_dummy',
        ]),
      ).filter((e) => this.primaryAvailableEnemies.size === 0 || this.primaryAvailableEnemies.has(e));

      const ready = await this.ensureAuxPoolReady(
        validCharIds,
        validEnemyIds,
        Math.min(this.configuredMaxWorkers, refineCount),
        true,
        () => job.cancelled || Boolean(signal?.aborted),
        signal,
      );
      if (ready.fallbackTriggered) fallbackTriggered = true;
      if (job.cancelled || signal?.aborted) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.equipmentShortfall, prepared.length, 0, totalEvalCount);
      }

      const activeSlots = ready.workers.slice(0, Math.min(this.configuredMaxWorkers, refineCount));
      for (const slot of activeSlots) job.slots.add(slot);
      workerCountUsed = Math.max(workerCountUsed, activeSlots.length);
      maxActiveWorkersObserved = Math.max(maxActiveWorkersObserved, activeSlots.length);
      this.lastJobWorkerCount = activeSlots.length;
      this.emitStatus();

      // Phase 3: Dynamic Work-Queue Team A Refinement (rank globally from preparedRosterIds + coarse batch!)
      const cachedMacros = prepMeta?.cachedMacros;
      const preparedRosterIds = prepMeta?.preparedRosterIds;
      const rankedRosterIds =
        preparedRosterIds && preparedRosterIds.length === batch.results.length
          ? preparedRosterIds
              .map((rosterIds, idx) => ({
                rosterIds,
                coarseDps: batch.results[idx]?.effectiveDps ?? batch.results[idx]?.dps ?? 0,
              }))
              .sort(
                (a, b) =>
                  b.coarseDps - a.coarseDps ||
                  a.rosterIds.join(',').localeCompare(b.rosterIds.join(',')),
              )
              .slice(0, refineCount)
              .map((x) => x.rosterIds)
          : null;

      recordStage('refining');
      const refineQueue = Array.from({ length: refineCount }, (_, i) => i);
      activeQueue = refineQueue;
      const refineResultsByIndex = new Map<number, RosterSolverResult>();
      let completedRefines = 0;

      const runRefineLoop = async (slot: ManagedWorkerSlot): Promise<void> => {
        while (!job.cancelled && !signal?.aborted) {
          const nextIdx = refineQueue.shift();
          if (nextIdx === undefined) break;
          const st = touchSlot(slot.id, slot.isPrimary);
          st.refineClaimed += 1;
          try {
            const part = await sendSolverTask(
              slot,
              rankedRosterIds
                ? {
                    kind: 'refine_team_a',
                    index: nextIdx,
                    total: refineCount,
                    rosterIds: rankedRosterIds[nextIdx]!,
                    cachedMacros,
                  }
                : {
                    kind: 'refine_team_a',
                    index: nextIdx,
                    coarseMetrics: batch.results,
                    cachedMacros,
                  },
              (prog) => {
                if (prog.stage === 'done') return;
                if (prog.stage === 'compacting') {
                  recordStage('compacting');
                  onProgress?.({
                    stage: 'compacting',
                    completed: completedRefines,
                    total: refineCount,
                    evaluated: totalEvalCount + prog.evaluated,
                    elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
                  });
                } else if (prog.stage === 'refining') {
                  recordStage('refining');
                }
              },
            );
            if (job.cancelled || signal?.aborted || part.cancelled) {
              break;
            }
            st.refineCompleted += 1;
            completedRefines += 1;
            totalEvalCount += part.totalEvaluations;
            refineResultsByIndex.set(nextIdx, part);
            recordStage('refining');
            onProgress?.({
              stage: 'refining',
              completed: completedRefines,
              total: refineCount,
              evaluated: totalEvalCount,
              elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
            });
          } catch (err) {
            if (job.cancelled || signal?.aborted) break;
            if (!slot.isPrimary) {
              fallbackTriggered = true;
              this.removeAuxSlot(slot);
              if (this.auxSlots.length === 0) {
                this.degradedToSingle = true;
                this.emitStatus();
              }
              refineQueue.unshift(nextIdx);
              return;
            }
            throw err;
          }
        }
      };

      let emittedRefineStart = false;
      while (refineQueue.length > 0 && !job.cancelled && !signal?.aborted) {
        const alive = activeSlots.filter((s) => s.alive);
        if (alive.length === 0) {
          throw new Error('All combat worker slots terminated during roster refinement');
        }
        const wave = Promise.all(alive.map((slot) => runRefineLoop(slot)));
        if (!emittedRefineStart) {
          emittedRefineStart = true;
          onProgress?.({
            stage: 'refining',
            completed: 0,
            total: refineCount,
            evaluated: totalEvalCount,
            elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
          });
        }
        await wave;
      }
      activeQueue = null;

      if (job.cancelled || signal?.aborted || refineResultsByIndex.size < refineCount) {
        finalizeDiagnostics(true);
        return makeCancelledResult(draft.equipmentShortfall, prepared.length, refineResultsByIndex.size, totalEvalCount);
      }

      // Deterministic Team A aggregation in strict 0..refineCount-1 order
      const refinedWithPools: {
        readonly entry: SolvedTeamEntry;
        readonly postPool: SerializedExclusivePool;
      }[] = [];
      for (let i = 0; i < refineCount; i++) {
        const part = refineResultsByIndex.get(i)!;
        for (const fr of part.failureReasons) addFailure(fr);
        mergeObservedMissing(part.phaseMeta?.observedMinMissing);
        if (part.phaseMeta?.teamAResult) {
          refinedWithPools.push(part.phaseMeta.teamAResult);
        }
      }
      refinedWithPools.sort((a, b) => compareSolvedTeams(a.entry, b.entry));
      const singleTeams: SolvedTeamEntry[] = refinedWithPools.slice(0, topK).map((x, idx) => ({
        ...x.entry,
        rank: idx + 1,
      }));

      // Phase 4: Abyss Dual-Team Mutually Exclusive Pairing Work-Queue (global Top-3 Team A!)
      let dualTeams: SolvedDualTeamEntry[] = [];
      let sawStrictTeamBShortfall = false;
      let equipmentShortfall = draft.equipmentShortfall;

      if (opts.mode === 'abyss_dual_team' && !job.cancelled && !signal?.aborted) {
        const maxA = Math.min(3, refinedWithPools.length);
        if (maxA > 0) {
          recordStage('pairing');
          const pairQueue = Array.from({ length: maxA }, (_, i) => i);
          activeQueue = pairQueue;
          const pairResultsByA = new Map<number, RosterSolverResult>();
          let completedPairs = 0;

          onProgress?.({
            stage: 'pairing',
            completed: 0,
            total: maxA,
            evaluated: totalEvalCount,
            elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
          });

          const pairSlots = activeSlots.filter((s) => s.alive).slice(0, Math.min(this.configuredMaxWorkers, maxA));
          const runPairLoop = async (slot: ManagedWorkerSlot): Promise<void> => {
            while (!job.cancelled && !signal?.aborted) {
              const aIdx = pairQueue.shift();
              if (aIdx === undefined) break;
              const teamAWrap = refinedWithPools[aIdx]!;
              const st = touchSlot(slot.id, slot.isPrimary);
              st.pairClaimed += 1;
              try {
                const part = await sendSolverTask(
                  slot,
                  {
                    kind: 'pair_team_b',
                    aIdx,
                    maxA,
                    teamA: teamAWrap.entry,
                    postPoolA: teamAWrap.postPool,
                    cachedMacros,
                  },
                  (prog) => {
                    if (prog.stage === 'done') return;
                    if (prog.stage === 'compacting') {
                      recordStage('compacting');
                      onProgress?.({
                        stage: 'compacting',
                        completed: completedPairs,
                        total: maxA,
                        evaluated: totalEvalCount + prog.evaluated,
                        elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
                      });
                    }
                  },
                );
                if (job.cancelled || signal?.aborted || part.cancelled) {
                  break;
                }
                st.pairCompleted += 1;
                completedPairs += 1;
                totalEvalCount += part.totalEvaluations;
                pairResultsByA.set(aIdx, part);
                recordStage('pairing');
                onProgress?.({
                  stage: 'pairing',
                  completed: completedPairs,
                  total: maxA,
                  evaluated: totalEvalCount,
                  elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
                });
              } catch (err) {
                if (job.cancelled || signal?.aborted) break;
                if (!slot.isPrimary) {
                  fallbackTriggered = true;
                  this.removeAuxSlot(slot);
                  if (this.auxSlots.length === 0) {
                    this.degradedToSingle = true;
                    this.emitStatus();
                  }
                  pairQueue.unshift(aIdx);
                  return;
                }
                throw err;
              }
            }
          };

          while (pairQueue.length > 0 && !job.cancelled && !signal?.aborted) {
            const alive = pairSlots.filter((s) => s.alive);
            if (alive.length === 0) {
              throw new Error('All combat worker slots terminated during dual-team pairing');
            }
            await Promise.all(alive.map((slot) => runPairLoop(slot)));
          }
          activeQueue = null;

          if (job.cancelled || signal?.aborted || pairResultsByA.size < maxA) {
            finalizeDiagnostics(true);
            return makeCancelledResult(equipmentShortfall, prepared.length, refinedWithPools.length, totalEvalCount);
          }

          const collectedDual: SolvedDualTeamEntry[] = [];
          for (let aIdx = 0; aIdx < maxA; aIdx++) {
            const part = pairResultsByA.get(aIdx)!;
            for (const fr of part.failureReasons) addFailure(fr);
            if (part.phaseMeta?.sawStrictTeamBShortfall) sawStrictTeamBShortfall = true;
            mergeObservedMissing(part.phaseMeta?.observedMinMissing);
            for (const d of part.dualTeams) collectedDual.push(d);
          }
          collectedDual.sort(compareSolvedDualTeams);
          dualTeams = collectedDual.slice(0, topK).map((d, idx) => ({ ...d, rank: idx + 1 }));
        }

        if (dualTeams.length === 0) {
          if (requireFullEquipment && sawStrictTeamBShortfall) {
            const baseBySlot = equipmentShortfall.shortfallBySlot;
            const mergedBySlot: Record<LoadoutSlotCode, number> = {
              M: Math.max(baseBySlot.M, observedMinMissing.M ?? 0),
              E: Math.max(baseBySlot.E, observedMinMissing.E ?? 0),
              S1: Math.max(baseBySlot.S1, observedMinMissing.S1 ?? 0),
              S2: Math.max(baseBySlot.S2, observedMinMissing.S2 ?? 0),
              S3: Math.max(baseBySlot.S3, observedMinMissing.S3 ?? 0),
              S4: Math.max(baseBySlot.S4, observedMinMissing.S4 ?? 0),
            };
            const mergedTotal =
              mergedBySlot.M +
              mergedBySlot.E +
              mergedBySlot.S1 +
              mergedBySlot.S2 +
              mergedBySlot.S3 +
              mergedBySlot.S4;
            equipmentShortfall = {
              ...equipmentShortfall,
              shortfallBySlot: mergedBySlot,
              totalShortfall: mergedTotal,
            };
            addFailure({
              code: 'STRICT_EQUIPMENT_SHORTFALL',
              detail: `No dual-team pair satisfies strict full-equipment mode (shortfall total=${equipmentShortfall.totalShortfall})`,
              shortfallBySlot: equipmentShortfall.shortfallBySlot,
            });
          } else if (singleTeams.length > 0) {
            addFailure({
              code: 'NO_FEASIBLE_TEAM_B',
              detail: 'Team A succeeded, but no eligible disjoint Team B could be formed for Stage B',
            });
          } else if (failureReasons.length === 0) {
            addFailure({
              code: 'NO_ELIGIBLE_ROTATION',
              detail: 'No team met eligibility requirements for Stage A / Stage B',
            });
          }
        }
      } else if (opts.mode === 'single_team' && singleTeams.length === 0 && failureReasons.length === 0) {
        addFailure({
          code: 'NO_ELIGIBLE_ROTATION',
          detail: 'No candidate team met eligibility requirements',
        });
      }

      // Phase 5: Upgrade Hints & Idle Replacements (computed ONCE on global #1 winner)
      let upgradeHints: RosterSolverResult['upgradeHints'] = [];
      let idleReplacements: RosterSolverResult['idleReplacements'] = [];
      const topDual = opts.mode === 'abyss_dual_team' ? dualTeams[0] : undefined;
      const topTeam = opts.mode === 'abyss_dual_team' ? topDual?.teamA : singleTeams[0];

      if (
        topTeam &&
        !job.cancelled &&
        !signal?.aborted &&
        (opts.computeUpgradeHints !== false || opts.computeIdleReplacements !== false)
      ) {
        recordStage('hints');
        const hintsRes = await sendSolverTask(
          this.primary,
          { kind: 'hints', topTeam, topDual, cachedMacros },
          (prog) => {
            if (prog.stage === 'hints') {
              onProgress?.({
                ...prog,
                evaluated: totalEvalCount + prog.evaluated,
                elapsedMs: Math.round((performance.now() - startedAtMs) * 10) / 10,
              });
            }
          },
        );
        totalEvalCount += hintsRes.totalEvaluations;
        if (hintsRes.cancelled || job.cancelled || signal?.aborted) {
          finalizeDiagnostics(true);
          return makeCancelledResult(equipmentShortfall, prepared.length, refinedWithPools.length, totalEvalCount);
        }
        upgradeHints = hintsRes.upgradeHints;
        idleReplacements = hintsRes.idleReplacements;
      }

      const elapsedMs = Math.round((performance.now() - startedAtMs) * 10) / 10;
      recordStage('done');
      onProgress?.({
        stage: 'done',
        completed: 1,
        total: 1,
        evaluated: totalEvalCount,
        elapsedMs,
      });

      finalizeDiagnostics(false);
      return {
        mode: opts.mode,
        boxMode: opts.box.mode,
        equipmentPolicy,
        equipmentShortfall,
        failureReasons,
        coarseCandidateCount: prepared.length,
        refinedCount: refinedWithPools.length,
        totalEvaluations: totalEvalCount,
        elapsedMs,
        cancelled: false,
        singleTeams,
        dualTeams,
        upgradeHints,
        idleReplacements,
      };
    } catch (error) {
      abort();
      finalizeDiagnostics(Boolean(job.cancelled || signal?.aborted));
      throw error;
    } finally {
      activeQueue = null;
      this.activeJobs.delete(jobId);
      this.activeLateDropCounters.delete(lateKey);
      signal?.removeEventListener('abort', abort);
      this.activeParallelJobs = Math.max(0, this.activeParallelJobs - 1);
      this.scheduleIdleReclaimIfNeeded();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelIdleTimer();
    this.cancelActiveJobs();

    const allSlots: ManagedWorkerSlot[] = [this.primary, ...this.auxSlots];
    this.auxSlots = [];
    for (let i = 0; i < allSlots.length; i++) {
      const slot = allSlots[i]!;
      slot.alive = false;
      for (const entry of slot.pending.values()) {
        entry.reject(new Error('Worker pool client disposed'));
      }
      slot.pending.clear();
      try {
        slot.worker.terminate();
      } catch {
        // Ignore terminate errors
      }
    }
  }
}
