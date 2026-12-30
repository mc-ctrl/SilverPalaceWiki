/**
 * P7.3 Multi-Worker Parallel Pool Controller (Node `worker_threads`).
 *
 * Lives under `wiki/scripts/` so `wiki/src/combat/*.ts` remains 100% pure ESNext
 * with zero Node builtins. Uses the exact same deterministic chunking & merge
 * primitives (`partitionMonteCarloJobs` / `mergeMonteCarloChunks`) that a browser
 * Web Worker pool would use.
 */

import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

import type { CombatScenario } from '../src/combat/contracts.ts';
import {
  mergeMonteCarloChunks,
  partitionMonteCarloJobs,
  type CandidateEvalMetric,
  type MonteCarloChunkResult,
} from '../src/combat/p7-optimizer.ts';
import type { MonteCarloSummary } from '../src/combat/runtime.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_COMBAT_DIR = path.resolve(SCRIPT_DIR, '..', '..', 'WikiOutput', 'combat');
const WORKER_SCRIPT_URL = new URL('./p7-pool-worker.ts', import.meta.url);

interface PendingRequest {
  readonly resolve: (value: unknown) => void;
  readonly reject: (err: Error) => void;
}

interface WorkerSlot {
  readonly worker: Worker;
  readonly pending: Map<number, PendingRequest>;
}

export class CombatWorkerPool {
  readonly workerCount: number;
  private readonly slots: WorkerSlot[];
  private nextReqId = 1;
  private closed = false;

  private constructor(slots: WorkerSlot[]) {
    this.slots = slots;
    this.workerCount = slots.length;
  }

  static async create(
    workerCount: number,
    combatDir: string = DEFAULT_COMBAT_DIR,
  ): Promise<CombatWorkerPool> {
    const w = Math.max(1, Math.trunc(workerCount));
    const readyPromises: Promise<WorkerSlot>[] = [];
    for (let i = 0; i < w; i++) {
      readyPromises.push(
        new Promise<WorkerSlot>((resolve, reject) => {
          const worker = new Worker(WORKER_SCRIPT_URL, {
            workerData: { combatDir },
            execArgv: [],
          });
          const pending = new Map<number, PendingRequest>();
          const slot: WorkerSlot = { worker, pending };

          const onMessage = (msg: { readonly type?: string; readonly reqId?: number }) => {
            if (msg.type === 'ready') {
              resolve(slot);
              return;
            }
            if (typeof msg.reqId === 'number') {
              const req = pending.get(msg.reqId);
              if (req) {
                pending.delete(msg.reqId);
                req.resolve(msg);
              }
            }
          };

          worker.on('message', onMessage);
          worker.on('error', (err) => {
            for (const req of pending.values()) req.reject(err);
            pending.clear();
            reject(err);
          });
        }),
      );
    }
    const slots = await Promise.all(readyPromises);
    return new CombatWorkerPool(slots);
  }

  private send<T>(slotIdx: number, payload: Record<string, unknown>, transferList?: readonly ArrayBuffer[]): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Error('CombatWorkerPool is closed'));
    }
    const slot = this.slots[slotIdx]!;
    const reqId = this.nextReqId++;
    return new Promise<T>((resolve, reject) => {
      slot.pending.set(reqId, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      slot.worker.postMessage({ ...payload, reqId }, transferList as never);
    });
  }

  /**
   * Executes N Monte Carlo simulations across W workers with 100% bit-identical
   * output to single-thread `runMonteCarloSimulation(scenario, pack, N)`.
   */
  async runParallelMonteCarlo(
    scenario: CombatScenario,
    totalRuns: number,
  ): Promise<{
    readonly summary: MonteCarloSummary;
    readonly workerElapsedMs: readonly number[];
  }> {
    const t0 = performance.now();
    const jobs = partitionMonteCarloJobs(scenario.seed, totalRuns, this.workerCount);
    const promises = jobs.map((job, idx) => {
      // Copy seeds buffer so transfer does not detach caller arrays
      const seedsCopy = new Uint32Array(job.seeds);
      return this.send<{
        readonly chunkIndex: number;
        readonly startIndex: number;
        readonly damages: Float64Array;
        readonly firstBreakMs?: Float64Array;
        readonly dpsValues: Float64Array;
        readonly elapsedMs: number;
      }>(
        idx % this.workerCount,
        {
          type: 'mc_chunk',
          scenario,
          job: {
            chunkIndex: job.chunkIndex,
            startIndex: job.startIndex,
            count: job.count,
            seeds: seedsCopy,
          },
        },
        [seedsCopy.buffer],
      );
    });

    const rawChunks = await Promise.all(promises);
    const chunks: MonteCarloChunkResult[] = rawChunks.map((c) => ({
      chunkIndex: c.chunkIndex,
      startIndex: c.startIndex,
      firstBreakMs: c.firstBreakMs,
      damages: c.damages instanceof Float64Array ? c.damages : new Float64Array(c.damages),
      dpsValues: c.dpsValues instanceof Float64Array ? c.dpsValues : new Float64Array(c.dpsValues),
      elapsedMs: c.elapsedMs,
    }));
    const wallMs = performance.now() - t0;
    const summary = mergeMonteCarloChunks(chunks, scenario.seed, wallMs);
    return {
      summary,
      workerElapsedMs: chunks.map((c) => c.elapsedMs),
    };
  }

  /**
   * Evaluates a batch of candidate scenarios (e.g. one ply of Beam Search) in
   * parallel across W workers, preserving exact input order.
   */
  async evaluateCandidateBatch(
    scenarios: readonly CombatScenario[],
  ): Promise<readonly CandidateEvalMetric[]> {
    const n = scenarios.length;
    if (n === 0) return [];
    const w = Math.min(this.workerCount, n);
    const base = Math.floor(n / w);
    const rem = n % w;
    const slices: { readonly start: number; readonly items: CombatScenario[] }[] = [];
    let cursor = 0;
    for (let i = 0; i < w; i++) {
      const len = base + (i < rem ? 1 : 0);
      slices.push({ start: cursor, items: scenarios.slice(cursor, cursor + len) });
      cursor += len;
    }

    const replies = await Promise.all(
      slices.map((s, idx) =>
        this.send<{ readonly results: readonly CandidateEvalMetric[] }>(idx % this.workerCount, {
          type: 'eval_batch',
          scenarios: s.items,
        }),
      ),
    );

    const out: CandidateEvalMetric[] = new Array<CandidateEvalMetric>(n);
    for (let i = 0; i < slices.length; i++) {
      const start = slices[i]!.start;
      const items = replies[i]!.results;
      for (let j = 0; j < items.length; j++) {
        out[start + j] = items[j]!;
      }
    }
    return out;
  }

  async destroy(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await Promise.all(this.slots.map((s) => s.worker.terminate()));
  }
}
