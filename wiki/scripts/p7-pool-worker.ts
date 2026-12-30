/**
 * P7.3 Node `worker_threads` Worker Entrypoint.
 *
 * Loads `WikiOutput/combat/` shards ONCE on worker boot and stays resident to
 * execute Monte Carlo chunks (`mc_chunk`) and Beam Search scenario batches
 * (`eval_batch`) using Transferable ArrayBuffers for zero-copy results.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';

import type {
  CharacterCombatShard,
  CombatScenario,
  EnemyCombatShard,
  LoadedCombatPack,
} from '../src/combat/contracts.ts';
import {
  buildPrecomputedSimOptions,
  executeMonteCarloChunk,
  extractCandidateEvalMetric,
  type CandidateEvalMetric,
  type MonteCarloChunkJob,
} from '../src/combat/p7-optimizer.ts';
import { runSimulation } from '../src/combat/runtime.ts';

interface WorkerBootData {
  readonly combatDir: string;
}

type WorkerRequest =
  | {
      readonly reqId: number;
      readonly type: 'mc_chunk';
      readonly scenario: CombatScenario;
      readonly job: {
        readonly chunkIndex: number;
        readonly startIndex: number;
        readonly count: number;
        readonly seeds: Uint32Array;
      };
    }
  | {
      readonly reqId: number;
      readonly type: 'eval_batch';
      readonly scenarios: readonly CombatScenario[];
    };

function loadJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function loadCombatPackOnce(combatDir: string): LoadedCombatPack {
  const manifest = loadJson<LoadedCombatPack['manifest']>(path.join(combatDir, 'manifest.json'));
  const core = loadJson<LoadedCombatPack['core']>(path.join(combatDir, 'core.json'));
  const affixIr = loadJson<LoadedCombatPack['affixIr']>(path.join(combatDir, 'affix_ir.json'));
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(combatDir, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(combatDir, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, chars, enemies };
}

const port = parentPort;
if (!port) {
  throw new Error('p7-pool-worker.ts must be launched as a worker_thread');
}

const { combatDir } = workerData as WorkerBootData;
const PACK = loadCombatPackOnce(combatDir);
port.postMessage({ type: 'ready' });

port.on('message', (msg: WorkerRequest) => {
  if (msg.type === 'mc_chunk') {
    const job: MonteCarloChunkJob = {
      chunkIndex: msg.job.chunkIndex,
      startIndex: msg.job.startIndex,
      count: msg.job.count,
      seeds: msg.job.seeds instanceof Uint32Array ? msg.job.seeds : new Uint32Array(msg.job.seeds),
    };
    const res = executeMonteCarloChunk(msg.scenario, PACK, job);
    port.postMessage(
      {
        reqId: msg.reqId,
        type: 'mc_chunk_done',
        chunkIndex: res.chunkIndex,
        startIndex: res.startIndex,
        firstBreakMs: res.firstBreakMs,
      damages: res.damages,
        dpsValues: res.dpsValues,
        elapsedMs: res.elapsedMs,
      },
      [res.damages.buffer as ArrayBuffer, res.dpsValues.buffer as ArrayBuffer],
    );
    return;
  }

  if (msg.type === 'eval_batch') {
    const scenarios = msg.scenarios;
    const results: CandidateEvalMetric[] = new Array<CandidateEvalMetric>(scenarios.length);
    if (scenarios.length > 0) {
      // All beam-search candidates within a ply share identical roster/enemy/clock settings.
      const sharedOpts = buildPrecomputedSimOptions(scenarios[0]!, PACK);
      for (let i = 0; i < scenarios.length; i++) {
        const sc = scenarios[i]!;
        const r = runSimulation(sc, PACK, sharedOpts);
        results[i] = extractCandidateEvalMetric(sc, r);
      }
    }
    port.postMessage({
      reqId: msg.reqId,
      type: 'eval_batch_done',
      results,
    });
  }
});
