/**
 * Silver Palace Combat Simulator — Race-Safe Worker Client (P5)
 *
 * Guarantees stale out-of-order Worker responses during rapid drag/scrubbing
 * are strictly discarded via monotonic `latestRunId` gating.
 */

import type {
  ActionProbeResult,
  CombatScenario,
  CombatShardUrlMap,
  CommandDetailPayload,
  CommandDetailQueryOptions,
  EventDetailPayload,
  LoadedCombatPack,
  ValidationReport,
  WorkerRequest,
  WorkerResponse,
  WorkerRunPayload,
} from '../../combat/index.ts';

export interface PackReadyMeta {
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

export interface EnsureShardsAck {
  readonly loadedCharIds: readonly string[];
  readonly loadedEnemyIds: readonly string[];
  readonly fetchedCharIds: readonly string[];
  readonly fetchedEnemyIds: readonly string[];
}

export interface RunRequestOptions {
  readonly runMonteCarlo?: boolean;
  readonly mcIterations?: number;
  readonly compareScenario?: CombatScenario | null;
  readonly compareLabel?: string;
}

export interface WorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (ev: { data: WorkerResponse }) => void): void;
  addEventListener(type: 'error', listener: (ev: { message?: string }) => void): void;
  terminate(): void;
}

export class CombatWorkerClient {
  private readonly worker: WorkerLike;
  private nextReqId = 1;
  private latestRunId = 0;
  private pending = new Map<
    number,
    {
      resolve: (res: WorkerResponse) => void;
      reject: (err: Error) => void;
    }
  >();

  constructor(worker?: WorkerLike) {
    this.worker =
      worker ??
      new Worker(new URL('./combat-sim.worker.ts', import.meta.url), {
        type: 'module',
      });
    this.worker.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      const entry = this.pending.get(msg.reqId);
      if (!entry) return;
      this.pending.delete(msg.reqId);
      if (msg.type === 'ERROR') {
        entry.reject(new Error(`[${msg.code}] ${msg.message}`));
      } else {
        entry.resolve(msg);
      }
    });
    this.worker.addEventListener('error', (ev) => {
      const err = new Error(ev.message || 'Combat simulation worker crashed');
      for (const entry of this.pending.values()) entry.reject(err);
      this.pending.clear();
    });
  }

  private send(req: WorkerRequest): Promise<WorkerResponse> {
    return new Promise((resolve, reject) => {
      this.pending.set(req.reqId, { resolve, reject });
      this.worker.postMessage(req);
    });
  }

  async initPack(
    urls: CombatShardUrlMap,
    expectedPackHash?: string | null,
    initialCharIds?: readonly string[],
    initialEnemyIds?: readonly string[],
  ): Promise<PackReadyMeta> {
    const reqId = this.nextReqId++;
    const res = await this.send({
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
    const res = await this.send({ type: 'ENSURE_SHARDS', reqId, charIds, enemyIds });
    if (res.type !== 'SHARDS_READY') {
      throw new Error(`Unexpected response to ENSURE_SHARDS: ${res.type}`);
    }
    return {
      loadedCharIds: res.loadedCharIds,
      loadedEnemyIds: res.loadedEnemyIds,
      fetchedCharIds: res.fetchedCharIds,
      fetchedEnemyIds: res.fetchedEnemyIds,
    };
  }

  /**
   * Executes a simulation run. Returns `null` if a newer `run()` call superseded
   * this request before its response arrived (prevents stale drag pollution!).
   */
  async run(
    scenario: CombatScenario,
    options?: RunRequestOptions,
  ): Promise<WorkerRunPayload | null> {
    const reqId = this.nextReqId++;
    const runId = ++this.latestRunId;
    const res = await this.send({
      type: 'RUN_SIMULATION',
      reqId,
      runId,
      scenario,
      runMonteCarlo: options?.runMonteCarlo,
      mcIterations: options?.mcIterations,
      compareScenario: options?.compareScenario ?? null,
      compareLabel: options?.compareLabel,
    });
    if (runId !== this.latestRunId) {
      return null; // Stale response strictly discarded!
    }
    if (res.type !== 'RUN_RESULT') {
      throw new Error(`Unexpected response to RUN_SIMULATION: ${res.type}`);
    }
    return res.payload;
  }

  async validateScenario(scenario: CombatScenario): Promise<ValidationReport> {
    const reqId = this.nextReqId++;
    const res = await this.send({ type: 'VALIDATE_SCENARIO', reqId, scenario });
    if (res.type !== 'VALIDATION_RESULT') {
      throw new Error(`Unexpected response to VALIDATE_SCENARIO: ${res.type}`);
    }
    return { ok: res.ok, issues: res.issues };
  }

  async getEventDetail(runId: number, eventSeq: number): Promise<EventDetailPayload | null> {
    const reqId = this.nextReqId++;
    const res = await this.send({ type: 'GET_EVENT_DETAIL', reqId, runId, eventSeq });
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
    const res = await this.send({ type: 'GET_COMMAND_DETAIL', reqId, runId, commandId, query });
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
    const res = await this.send({
      type: 'PROBE_LEGAL_ACTIONS_AT_MS',
      reqId,
      scenario,
      worldMs,
      characterId,
    });
    if (res.type !== 'LEGAL_ACTIONS_PROBED') {
      throw new Error(`Unexpected response to PROBE_LEGAL_ACTIONS_AT_MS: ${res.type}`);
    }
    return res.probe;
  }

  getLatestRunId(): number {
    return this.latestRunId;
  }

  dispose(): void {
    for (const entry of this.pending.values()) {
      entry.reject(new Error('Worker client disposed'));
    }
    this.pending.clear();
    this.worker.terminate();
  }
}

export {
  CombatWorkerPoolClient,
  DEFAULT_EVAL_BATCH_PARALLEL_THRESHOLD,
  DEFAULT_MC_PARALLEL_THRESHOLD,
  DEFAULT_POOL_IDLE_TIMEOUT_MS,
  type CombatWorkerPoolOptions,
  type ParallelEvalBatchOptions,
  type ParallelEvalBatchOutcome,
  type ParallelEvalSlotStats,
  type ParallelMonteCarloOptions,
  type ParallelMonteCarloOutcome,
  type PoolCancelTiming,
  type PoolProgressEvent,
  type PoolRunRequestOptions,
  type PoolSearchDiagnostics,
  type PoolSearchKind,
  type PoolSlotWorkStats,
  type PoolStatusSnapshot,
} from './worker-pool.ts';
