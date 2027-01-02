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
  mergeMonteCarloChunks,
  optimizeRotationBeamSearch,
  partitionCandidateBatch,
  partitionMonteCarloJobs,
  resolveBrowserPoolConcurrency,
  verifyCandidatesWithMonteCarlo,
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
  type CompactionOptions,
  type EvaluatedRotationCandidate,
  type EventDetailPayload,
  type ExtractPaletteOptions,
  type MacroSearchOptions,
  type MacroSearchResult,
  type MonteCarloChunkResult,
  type MonteCarloSummary,
  type OffensiveAssistAuditReport,
  type OffensiveAssistComparison,
  type OptimizerSkillMetadata,
  type PoolConcurrencyEnv,
  type RosterLoadout,
  type RosterSolverOptions,
  type RosterSolverResult,
  type RotationCompactionResult,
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
  readonly onProgress?: (progress: PoolProgressEvent) => void;
  readonly progressStep?: number;
  readonly jobId?: number;
}

export interface ParallelEvalBatchOutcome {
  readonly results: readonly CandidateEvalMetric[];
  readonly cancelled: boolean;
  readonly workerCountUsed: number;
  readonly elapsedMs: number;
  readonly fallbackTriggered: boolean;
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

  private readonly primary: ManagedWorkerSlot;
  private auxSlots: ManagedWorkerSlot[] = [];
  private nextSlotId = 1;
  private nextReqId = 1;
  private nextJobId = 1;
  private latestRunId = 0;

  private primaryPackHash: string | null = null;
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

  private fireCancelToSlot(slot: ManagedWorkerSlot, jobId: number): void {
    if (!slot.alive || this.disposed) return;
    try {
      const reqId = this.nextReqId++;
      slot.worker.postMessage({
        type: 'CANCEL_JOB',
        reqId,
        jobId,
      } satisfies WorkerRequest);
    } catch {
      // Ignore best-effort cancel dispatch error on terminating worker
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
  ): Promise<{ readonly workers: ManagedWorkerSlot[]; readonly fallbackTriggered: boolean }> {
    await this.ensurePrimaryHasShards(neededCharIds, neededEnemyIds);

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
      try {
        const w = this.workerFactory();
        this.auxSlots.push(this.createSlot(w, false));
      } catch {
        fallbackTriggered = true;
        break;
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

    if (needFullBase.length > 0) {
      const fullSnap = await this.getPrimaryPackSnapshot(true, neededCharIds, neededEnemyIds);
      await hydrateSlots(needFullBase, fullSnap);
    }

    if (needDelta.length > 0) {
      const deltaSnap = await this.getPrimaryPackSnapshot(
        false,
        Array.from(deltaCharSet),
        Array.from(deltaEnemySet),
      );
      await hydrateSlots(needDelta, deltaSnap);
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

  cancelJob(jobId: number): void {
    const job = this.activeJobs.get(jobId);
    if (!job || job.cancelled) return;
    job.cancelled = true;
    for (const slot of job.slots) {
      this.fireCancelToSlot(slot, jobId);
    }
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
      const desiredWorkers = n >= this.evalBatchParallelThreshold ? this.configuredMaxWorkers : 1;
      const ready = await this.ensureAuxPoolReady(needed.charIds, needed.enemyIds, desiredWorkers);
      if (ready.fallbackTriggered) fallbackTriggered = true;

      if (jobRecord.cancelled) {
        return {
          results: [],
          cancelled: true,
          workerCountUsed: ready.workers.length,
          elapsedMs: performance.now() - t0,
          fallbackTriggered,
        };
      }

      const wCount = Math.max(1, Math.min(ready.workers.length, n));
      const selected = ready.workers.slice(0, wCount);
      for (const s of selected) jobRecord.slots.add(s);

      this.lastJobWorkerCount = wCount;
      this.emitStatus();

      const slices = partitionCandidateBatch(scenarios, wCount);
      const completedBySlice = new Int32Array(slices.length);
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
              },
              undefined,
              (prog) => {
                if (prog.type !== 'JOB_PROGRESS' || jobRecord.cancelled || auxFailedEarly) return;
                completedBySlice[slice.chunkIndex] = prog.completed;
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
          const reqId = this.nextReqId++;
          this.lastJobWorkerCount = 1;
          this.emitStatus();
          const retryRes = await this.sendToSlot(this.primary, {
            type: 'RUN_EVAL_BATCH',
            reqId,
            jobId: retryJobId,
            chunkIndex: 0,
            scenarios,
            progressStep: options?.progressStep,
          });
          if (retryRes.type !== 'EVAL_BATCH_DONE') {
            throw new Error(`Unexpected response to fallback RUN_EVAL_BATCH: ${retryRes.type}`);
          }
          options?.onProgress?.({ jobId, completed: n, total: n, workers: 1 });
          return {
            results: retryRes.results,
            cancelled: retryRes.cancelled,
            workerCountUsed: 1,
            elapsedMs: performance.now() - t0,
            fallbackTriggered: true,
          };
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

  async getCommandDetail(runId: number, commandId: string): Promise<CommandDetailPayload | null> {
    const reqId = this.nextReqId++;
    const res = await this.sendToSlot(this.primary, {
      type: 'GET_COMMAND_DETAIL',
      reqId,
      runId,
      commandId,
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
   * Executes Phase 1 legal cancel-frame compaction asynchronously on Primary Worker.
   */
  async runCompaction(
    scenario: CombatScenario,
    options?: Omit<CompactionOptions, 'isCancelled'>,
  ): Promise<RotationCompactionResult> {
    const reqId = this.nextReqId++;
    const jobId = this.nextJobId++;
    const jobRec = { slots: new Set<ManagedWorkerSlot>([this.primary]), cancelled: false };
    this.activeJobs.set(jobId, jobRec);
    try {
      const res = await this.sendToSlot(this.primary, {
        type: 'RUN_COMPACTION',
        reqId,
        jobId,
        scenario,
        options,
      });
      const used = collectScenarioShardIds(scenario);
      for (const cid of used.charIds) this.primaryLoadedChars.add(cid);
      for (const eid of used.enemyIds) this.primaryLoadedEnemies.add(eid);
      if (res.type !== 'COMPACTION_RESULT') {
        throw new Error(`Unexpected response to RUN_COMPACTION: ${res.type}`);
      }
      return res.result;
    } finally {
      this.activeJobs.delete(jobId);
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

  async runMacroSearch(
    scenario: CombatScenario,
    options?: Omit<MacroSearchOptions, 'forwardChains'>,
  ): Promise<MacroSearchResult> {
    const jobId = this.nextJobId++;
    const reqId = this.nextReqId++;
    this.activeJobs.set(jobId, { slots: new Set([this.primary]), cancelled: false });
    const onAbort = (): void => {
      this.cancelJob(jobId);
    };
    options?.signal?.addEventListener('abort', onAbort, { once: true });
    const { signal: _sig, onProgress, ...workerOpts } = options ?? {};
    try {
      const res = await this.sendToSlot(
        this.primary,
        {
          type: 'RUN_MACRO_SEARCH',
          reqId,
          jobId,
          scenario,
          options: workerOpts,
        },
        undefined,
        (msg) => {
          if (msg.type === 'MACRO_SEARCH_PROGRESS') {
            onProgress?.(msg.progress);
          }
        },
      );
      if (res.type !== 'MACRO_SEARCH_RESULT') {
        throw new Error(`Unexpected response to RUN_MACRO_SEARCH: ${res.type}`);
      }
      return res.result;
    } finally {
      this.activeJobs.delete(jobId);
      options?.signal?.removeEventListener('abort', onAbort);
    }
  }

  async runRosterSolver(
    options: Omit<RosterSolverOptions, 'forwardChains'>,
  ): Promise<RosterSolverResult> {
    const jobId = this.nextJobId++;
    const reqId = this.nextReqId++;
    this.activeJobs.set(jobId, { slots: new Set([this.primary]), cancelled: false });
    const onAbort = (): void => {
      this.cancelJob(jobId);
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const { signal: _sig, onProgress, ...workerOpts } = options;
    try {
      const res = await this.sendToSlot(
        this.primary,
        {
          type: 'RUN_ROSTER_SOLVER',
          reqId,
          jobId,
          options: workerOpts,
        },
        undefined,
        (msg) => {
          if (msg.type === 'ROSTER_SOLVER_PROGRESS') {
            onProgress?.(msg.progress);
          }
        },
      );
      if (res.type !== 'ROSTER_SOLVER_RESULT') {
        throw new Error(`Unexpected response to RUN_ROSTER_SOLVER: ${res.type}`);
      }
      return res.result;
    } finally {
      this.activeJobs.delete(jobId);
      options.signal?.removeEventListener('abort', onAbort);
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
