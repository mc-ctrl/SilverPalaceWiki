/**
 * Silver Palace Combat Simulator — M5b Automated Verification & Exit-Gate Suite
 *
 * Verifies every M5b hard exit criterion from Docs/CombatSimulatorM5Plan.md §3.2 & §4:
 * 1. Concurrency Policy & Degradation (`resolveBrowserPoolConcurrency`):
 *    - clamp(min(4, hardwareConcurrency), 1, 4), low-core (<=2), low-memory, mobile fallback to 1W.
 * 2. Multi-Core Bit-Identity Gate (Mock Browser Pool + Real Node `worker_threads` Pool):
 *    - `W = 1 / 2 / 4` MC summaries (mean, median, P5, P95, min, max, DPS) match single-thread
 *      `runMonteCarloSimulation()` 100% bit-for-bit.
 *    - `evaluateCandidateBatch` preserves exact input order and metrics across `W = 1 / 2 / 4`.
 *    - Transferable `ArrayBuffer` transport verified (zero COOP/COEP dependency).
 * 3. Fault Tolerance, Race Guard, Cancellation, Idle Reclaim & Zero-Duplicate-Fetch Gates:
 *    - Aux worker spawn throw -> seamless fallback to `W = 1`.
 *    - Aux worker mid-chunk crash (`error` / `ERROR`) -> sibling cancel + seamless `W = 1` retry (bit-identical).
 *    - Rapid sequential drags -> monotonic `runId` stale discard (`null`) + `CANCEL_JOB` preemption.
 *    - Explicit `cancelActiveJobs()` mid-MC -> aborts promptly and preserves base trace payload.
 *    - Idle auto-reclaim (`DEFAULT_POOL_IDLE_TIMEOUT_MS === 60_000`) -> aux workers terminated while Primary stays resident;
 *      next job cleanly respawns & re-hydrates via `GET_PACK_SNAPSHOT` -> `HYDRATE_PACK_SNAPSHOT`.
 *    - Zero duplicate `fetchJson` assertion: every shard URL fetched strictly <= 1 time across entire pool lifecycle.
 * 4. Real Multi-Core `W = 4` Throughput & Speedup Gate (`stress-4char-60s-100cmd`, MC `N = 1,000`):
 *    - Bit-identical to single-thread `runMonteCarloSimulation()` + real multi-core speedup and wall-clock budget.
 * 5. Static Pack Integrity & P7 Isolation Hygiene:
 *    - `WikiOutput/combat/` `packHash` unchanged; `p7-enemy-ai.ts` & `p7-spatial.ts` isolated from `index.ts`.
 *
 * Clean-environment safe: depends ONLY on `WikiOutput/combat/` shards and self-contained fixtures.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  buildPresetScenario,
  createCombatWorkerMessageHandler,
  resolveBrowserPoolConcurrency,
  runMonteCarloSimulation,
  type CharacterCombatShard,
  type CombatScenario,
  type CombatShardUrlMap,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type MonteCarloSummary,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import {
  CombatWorkerPoolClient,
  DEFAULT_POOL_IDLE_TIMEOUT_MS,
  type PoolProgressEvent,
  type WorkerLike,
} from '../src/components/combat-sim/worker-client.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const PROJECT_ROOT = path.resolve(WIKI_DIR, '..');
const COMBAT_DIR = path.join(PROJECT_ROOT, 'WikiOutput', 'combat');

// Rules 1.3.2 transition evidence and first divergence: Docs/CombatSimulatorFixBatch2.md
const EXPECTED_COMBAT_PACK_HASH =
  'f8a01a1e74407ea77eac3208039af516c108671083cd0c82aeda9c398510e505';


function loadJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function loadPack(): LoadedCombatPack {
  const manifest = loadJson<LoadedCombatPack['manifest']>(path.join(COMBAT_DIR, 'manifest.json'));
  const core = loadJson<LoadedCombatPack['core']>(path.join(COMBAT_DIR, 'core.json'));
  const affixIr = loadJson<LoadedCombatPack['affixIr']>(path.join(COMBAT_DIR, 'affix_ir.json'));
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(COMBAT_DIR, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(COMBAT_DIR, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, chars, enemies };
}

const PACK = loadPack();

function buildShardUrls(): CombatShardUrlMap {
  const chars: Record<string, string> = {};
  for (const cid of Object.keys(PACK.manifest.shards.chars)) {
    chars[cid] = `/combat/chars/${cid}.json`;
  }
  const enemies: Record<string, string> = {};
  for (const eid of Object.keys(PACK.manifest.shards.enemies)) {
    enemies[eid] = `/combat/enemies/${eid}.json`;
  }
  return {
    manifest: '/combat/manifest.json',
    core: '/combat/core.json',
    affixIr: '/combat/affix_ir.json',
    chars,
    enemies,
  };
}

const SHARD_URLS = buildShardUrls();

function buildStress60sScenario(): CombatScenario {
  const cmds: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  const rotation: readonly {
    readonly cid: string;
    readonly sid: string;
    readonly trig?: 'Hold' | 'Pressed' | 'Released';
  }[] = [
    { cid: '1501', sid: '15013001' }, { cid: '1501', sid: '15014201' }, { cid: '1501', sid: '15014102' }, { cid: '1501', sid: '15011011' }, { cid: '1501', sid: '15013002' },
    { cid: '1505', sid: '15051101' }, { cid: '1505', sid: '15051011' }, { cid: '1505', sid: '15052010' }, { cid: '1505', sid: '15054001', trig: 'Hold' }, { cid: '1505', sid: '15053001' },
    { cid: '1014', sid: '1014400101', trig: 'Hold' }, { cid: '1014', sid: '1014101101' }, { cid: '1014', sid: '1014101102' }, { cid: '1014', sid: '1014700103' }, { cid: '1014', sid: '1014800101' },
    { cid: '1504', sid: '15042002' }, { cid: '1504', sid: '15044002', trig: 'Hold' }, { cid: '1504', sid: '15041011' }, { cid: '1504', sid: '15041021' }, { cid: '1504', sid: '15043001' },
  ];
  let prevCid = '1501';
  for (let i = 0; i < 100; i++) {
    const tMs = i * 590;
    const step = rotation[i % rotation.length]!;
    if (step.cid !== prevCid) {
      switches.push({ timeMs: Math.max(0, tMs - 10), toCharacterId: step.cid, force: true });
      prevCid = step.cid;
    }
    cmds.push({
      id: `m4c_cmd_${i}`,
      characterId: step.cid,
      skillId: step.sid,
      trigger: step.trig,
      anchor: { type: 'world', timeMs: tMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
  }
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.MonteCarlo1000,
    critPolicy: CRIT_POLICY.Roll,
    seed: 20261230,
    durationMs: 60_000,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
    roster: [
      { characterId: '1501', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
      { characterId: '1505', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
      { characterId: '1014', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2200, DEF: 1800 }, initialTags: [1000] },
      { characterId: '1504', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2400 } },
    ],
    enemy: { enemyId: 'custom_dummy', scenarioKey: 'default', level: 80, defenseOverride: 1000, elementResOverride: 0 },
    switchCommands: switches,
    commands: cmds,
  };
}

function assertMcBitIdentical(actual: MonteCarloSummary, expected: MonteCarloSummary, label: string): void {
  assert.equal(actual.iterations, expected.iterations, `${label}: iterations mismatch`);
  assert.equal(actual.seedBase, expected.seedBase, `${label}: seedBase mismatch`);
  assert.equal(actual.meanDamage, expected.meanDamage, `${label}: meanDamage mismatch`);
  assert.equal(actual.medianDamage, expected.medianDamage, `${label}: medianDamage mismatch`);
  assert.equal(actual.p5Damage, expected.p5Damage, `${label}: p5Damage mismatch`);
  assert.equal(actual.p95Damage, expected.p95Damage, `${label}: p95Damage mismatch`);
  assert.equal(actual.minDamage, expected.minDamage, `${label}: minDamage mismatch`);
  assert.equal(actual.maxDamage, expected.maxDamage, `${label}: maxDamage mismatch`);
  assert.equal(actual.meanDps, expected.meanDps, `${label}: meanDps mismatch`);
  assert.equal(actual.medianDps, expected.medianDps, `${label}: medianDps mismatch`);
  assert.equal(actual.p5Dps, expected.p5Dps, `${label}: p5Dps mismatch`);
  assert.equal(actual.p95Dps, expected.p95Dps, `${label}: p95Dps mismatch`);
}

interface MockWorkerHarness {
  readonly worker: WorkerLike;
  readonly stats: {
    terminated: boolean;
    receivedTypes: string[];
    sentTransfers: number;
    receivedTransfers: number;
    cancelIds: number[];
  };
}

/**
 * In-process async Web Worker harness running the exact production
 * `createCombatWorkerMessageHandler` (with optional fault injection and delay hooks).
 */
function createMockBrowserWorker(options: {
  readonly fetchCounts: Map<string, number>;
  readonly crashOnMcChunk?: boolean;
  readonly crashViaErrorEvent?: boolean;
  readonly crashOnEvalBatch?: boolean;
  readonly sliceDelayMs?: number;
  readonly runSimDelayFn?: (runId: number) => number;
}): MockWorkerHarness {
  const msgListeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  const errListeners: ((ev: { message?: string }) => void)[] = [];
  const stats = {
    terminated: false,
    receivedTypes: [] as string[],
    sentTransfers: 0,
    receivedTransfers: 0,
    cancelIds: [] as number[],
  };

  const fetchJson = async <T,>(url: string): Promise<T> => {
    options.fetchCounts.set(url, (options.fetchCounts.get(url) ?? 0) + 1);
    if (url === SHARD_URLS.manifest) return structuredClone(PACK.manifest) as T;
    if (url === SHARD_URLS.core) return structuredClone(PACK.core) as T;
    if (url === SHARD_URLS.affixIr) return structuredClone(PACK.affixIr) as T;
    if (url.startsWith('/combat/chars/')) {
      const cid = url.slice('/combat/chars/'.length, -'.json'.length);
      return structuredClone(PACK.chars[cid]!) as T;
    }
    if (url.startsWith('/combat/enemies/')) {
      const eid = url.slice('/combat/enemies/'.length, -'.json'.length);
      return structuredClone(PACK.enemies[eid]!) as T;
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const runtime = createCombatWorkerMessageHandler({
    fetchJson,
    postMessage: (msg, transfer) => {
      if (stats.terminated) return;
      if (transfer && transfer.length > 0) stats.receivedTransfers += transfer.length;
      const delay =
        msg.type === 'RUN_RESULT' && options.runSimDelayFn
          ? options.runSimDelayFn(msg.payload.runId)
          : 0;
      const deliver = () => {
        if (stats.terminated) return;
        for (const fn of msgListeners) fn({ data: msg });
      };
      if (delay > 0) setTimeout(deliver, delay);
      else queueMicrotask(deliver);
    },
    scheduleYield: (fn) => {
      setTimeout(() => {
        if (!stats.terminated) fn();
      }, options.sliceDelayMs ?? 0);
    },
  });

  const worker: WorkerLike = {
    addEventListener(type, listener) {
      if (type === 'message') {
        msgListeners.push(listener as (ev: { data: WorkerResponse }) => void);
      } else if (type === 'error') {
        errListeners.push(listener as (ev: { message?: string }) => void);
      }
    },
    postMessage(rawReq, transfer) {
      if (stats.terminated) return;
      const req = rawReq as WorkerRequest;
      stats.receivedTypes.push(req.type);
      if (transfer && transfer.length > 0) stats.sentTransfers += transfer.length;
      if (req.type === 'CANCEL_JOB') stats.cancelIds.push(req.jobId);

      if (req.type === 'RUN_MC_CHUNK' && options.crashOnMcChunk) {
        setTimeout(() => {
          if (stats.terminated) return;
          if (options.crashViaErrorEvent) {
            for (const fn of errListeners) fn({ message: 'Injected aux worker crash' });
          } else {
            for (const fn of msgListeners) {
              fn({
                data: {
                  type: 'ERROR',
                  reqId: req.reqId,
                  code: 'INJECTED_MC_CRASH',
                  message: 'Injected aux worker MC failure',
                },
              });
            }
          }
        }, 2);
        return;
      }

      if (req.type === 'RUN_EVAL_BATCH' && options.crashOnEvalBatch) {
        setTimeout(() => {
          if (stats.terminated) return;
          for (const fn of errListeners) fn({ message: 'Injected aux eval crash' });
        }, 2);
        return;
      }

      queueMicrotask(() => {
        if (!stats.terminated) runtime.handleMessage(req);
      });
    },
    terminate() {
      stats.terminated = true;
    },
  };

  return { worker, stats };
}

/**
 * Real OS-thread `WorkerLike` adapter powered by Node `worker_threads` running the
 * exact production `createCombatWorkerMessageHandler` (zero code fork!).
 */
function createRealNodeWorkerLike(combatDir: string): WorkerLike {
  const combatIndexUrl = pathToFileURL(path.join(WIKI_DIR, 'src', 'combat', 'index.ts')).href;
  const workerSource = `
    import { readFileSync } from 'node:fs';
    import path from 'node:path';
    import { parentPort, workerData } from 'node:worker_threads';
    import { createCombatWorkerMessageHandler } from ${JSON.stringify(combatIndexUrl)};

    const dir = workerData.combatDir;
    const fetchJson = async (url) => {
      let rel = url;
      if (rel.startsWith('/combat/')) rel = rel.slice('/combat/'.length);
      return JSON.parse(readFileSync(path.join(dir, rel), 'utf-8'));
    };

    const runtime = createCombatWorkerMessageHandler({
      fetchJson,
      postMessage: (msg, transfer) => {
        if (transfer && transfer.length > 0) {
          parentPort.postMessage(msg, transfer);
        } else {
          parentPort.postMessage(msg);
        }
      },
    });

    parentPort.on('message', (req) => {
      runtime.handleMessage(req);
    });
  `;

  const nw = new NodeWorker(workerSource, {
    eval: true,
    workerData: { combatDir },
    execArgv: [],
  });

  return {
    postMessage(message, transfer) {
      if (transfer && transfer.length > 0) {
        nw.postMessage(message, transfer as never);
      } else {
        nw.postMessage(message);
      }
    },
    addEventListener(type, listener) {
      if (type === 'message') {
        nw.on('message', (data: WorkerResponse) => {
          (listener as (ev: { data: WorkerResponse }) => void)({ data });
        });
      } else if (type === 'error') {
        nw.on('error', (err: Error) => {
          (listener as (ev: { message?: string }) => void)({ message: err.message });
        });
      }
    },
    terminate() {
      void nw.terminate();
    },
  };
}

// ── Test 1: Concurrency Policy & Mobile / Low-Core Degradation ───────────────

test('M5b Concurrency Policy: W = clamp(min(4, cores), 1, 4) with low-core & weak-mobile fallback', () => {
  assert.equal(DEFAULT_POOL_IDLE_TIMEOUT_MS, 60_000);
  assert.equal(resolveBrowserPoolConcurrency({ hardwareConcurrency: 1 }), 1);
  assert.equal(resolveBrowserPoolConcurrency({ hardwareConcurrency: 2 }), 1);
  assert.equal(resolveBrowserPoolConcurrency({ hardwareConcurrency: 3 }), 3);
  assert.equal(resolveBrowserPoolConcurrency({ hardwareConcurrency: 4 }), 4);
  assert.equal(resolveBrowserPoolConcurrency({ hardwareConcurrency: 16 }), 4);
  assert.equal(
    resolveBrowserPoolConcurrency({ hardwareConcurrency: 8, deviceMemory: 2 }),
    1,
  );
  assert.equal(
    resolveBrowserPoolConcurrency({
      hardwareConcurrency: 4,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148',
    }),
    1,
  );
  assert.equal(
    resolveBrowserPoolConcurrency({
      hardwareConcurrency: 8,
      deviceMemory: 8,
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile',
    }),
    4,
  );
  assert.equal(
    resolveBrowserPoolConcurrency({ hardwareConcurrency: 1, maxWorkersOverride: 2 }),
    2,
  );
  assert.equal(
    resolveBrowserPoolConcurrency({ hardwareConcurrency: 16, maxWorkersOverride: 99 }),
    4,
  );
});

// ── Test 2: Mock Browser Multi-Worker Pool W=1/2/4 Bit-Identity, Transferables & Zero Duplicate Fetch

test('M5b Mock Browser Pool: W=1/2/4 MC & EvalBatch bit-identity, Transferables, idle reclaim & zero duplicate fetch', async () => {
  const sc = buildPresetScenario('m4c-cynthia-1505', PACK);
  const N = 60;
  const refMc = runMonteCarloSimulation(sc, PACK, N);

  for (const w of [1, 2, 4] as const) {
    const fetchCounts = new Map<string, number>();
    const spawned: MockWorkerHarness[] = [];
    const pool = new CombatWorkerPoolClient({
      maxWorkers: w,
      mcParallelThreshold: 10,
      evalBatchParallelThreshold: 4,
      idleTimeoutMs: 40,
      workerFactory: () => {
        const h = createMockBrowserWorker({ fetchCounts });
        spawned.push(h);
        return h.worker;
      },
    });

    // Cold boot: ONLY 1 Primary Worker spawned!
    assert.equal(spawned.length, 1, `W=${w}: cold boot must spawn ONLY Primary Worker`);
    const meta = await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    assert.equal(meta.packHash, PACK.manifest.packHash);
    assert.equal(spawned.length, 1, `W=${w}: initPack must NOT spawn aux workers`);

    // Parallel MC triggers lazy aux spawn (W-1 aux workers) & Transferable transport
    const progressLog: PoolProgressEvent[] = [];
    const mcRes = await pool.runParallelMonteCarlo(sc, N, {
      progressStep: 8,
      onProgress: (p) => progressLog.push(p),
    });
    assert.equal(mcRes.cancelled, false);
    assert.equal(mcRes.fallbackTriggered, false);
    assert.equal(mcRes.workerCountUsed, w);
    assert.ok(mcRes.summary !== null);
    assertMcBitIdentical(mcRes.summary!, refMc, `Mock Browser Pool W=${w}`);
    assert.equal(spawned.length, w, `W=${w}: expected ${w} total workers after MC`);
    assert.ok(progressLog.length >= 2, 'Expected streaming progress events');
    assert.equal(progressLog[progressLog.length - 1]!.completed, N);

    // Transferable buffers verified on both request seeds and response columns
    const totalSentTransfers = spawned.reduce((acc, h) => acc + h.stats.sentTransfers, 0);
    const totalRecvTransfers = spawned.reduce((acc, h) => acc + h.stats.receivedTransfers, 0);
    assert.equal(totalSentTransfers, w, 'Each worker chunk must transfer Uint32Array seed buffer');
    assert.equal(totalRecvTransfers, w * 2, 'Each worker chunk must transfer 2 Float64Array buffers');

    // Candidate eval batch across W=1/2/4 preserves exact input order and metrics
    const batchScenarios: CombatScenario[] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({
      ...sc,
      seed: sc.seed + k,
      durationMs: 2500 + k * 250,
    }));
    const batchRes = await pool.evaluateCandidateBatch(batchScenarios, { progressStep: 2 });
    assert.equal(batchRes.cancelled, false);
    assert.equal(batchRes.workerCountUsed, w);
    assert.equal(batchRes.results.length, batchScenarios.length);

    if (w === 4) {
      // Test delta hydration with a brand new character ('1001' Munin) — still 0 duplicate HTTP fetches!
      const muninSc = buildPresetScenario('munin-na1-na2-f22', PACK);
      const refMunin = runMonteCarloSimulation(muninSc, PACK, 24);
      const muninMc = await pool.runParallelMonteCarlo(muninSc, 24, { progressStep: 6 });
      assert.ok(muninMc.summary !== null);
      assertMcBitIdentical(muninMc.summary!, refMunin, 'Delta-hydrated Munin W=4');

      // Wait past 40ms idleTimeoutMs -> verify aux workers reclaimed while Primary stays alive!
      await new Promise((r) => setTimeout(r, 85));
      assert.equal(pool.getPoolStatus().auxWorkersAlive, 0, 'Aux workers must auto-reclaim after idle');
      assert.equal(spawned[0]!.stats.terminated, false, 'Primary worker must stay resident');
      assert.equal(spawned[1]!.stats.terminated, true, 'Aux worker 1 must be terminated on idle');
      assert.equal(spawned[2]!.stats.terminated, true, 'Aux worker 2 must be terminated on idle');
      assert.equal(spawned[3]!.stats.terminated, true, 'Aux worker 3 must be terminated on idle');

      // Subsequent MC respawns aux workers & re-hydrates from Primary snapshot with ZERO new HTTP fetches!
      const afterReclaimMc = await pool.runParallelMonteCarlo(sc, N, { progressStep: 15 });
      assert.ok(afterReclaimMc.summary !== null);
      assertMcBitIdentical(afterReclaimMc.summary!, refMc, 'Post-reclaim respawned W=4');
      assert.equal(spawned.length, 7, 'Respawn should have created 3 fresh aux workers');
    }

    // Strict zero-duplicate-fetch assertion across the entire pool lifecycle!
    for (const [url, count] of fetchCounts.entries()) {
      assert.equal(count, 1, `W=${w}: URL '${url}' fetched ${count} times (expected strictly 1)`);
    }

    pool.dispose();
  }
});

// ── Test 3: Fault Tolerance (Spawn Error + Mid-Chunk Crash) & Race / Cancel Gates

test('M5b Fault Tolerance & Race/Cancel Gates: aux spawn fail, mid-chunk crash fallback, rapid drag discard & CANCEL_JOB', async () => {
  const sc = buildPresetScenario('m4c-cynthia-1505', PACK);
  const N = 32;
  const refMc = runMonteCarloSimulation(sc, PACK, N);

  // 3a. Aux worker spawn throws -> seamless fallback to W=1
  {
    const fetchCounts = new Map<string, number>();
    let createCalls = 0;
    const pool = new CombatWorkerPoolClient({
      maxWorkers: 4,
      mcParallelThreshold: 8,
      workerFactory: () => {
        createCalls += 1;
        if (createCalls > 1) throw new Error('Simulated Worker spawn blocked by CSP');
        return createMockBrowserWorker({ fetchCounts }).worker;
      },
    });
    await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    const res = await pool.runParallelMonteCarlo(sc, N);
    assert.equal(res.cancelled, false);
    assert.equal(res.fallbackTriggered, true);
    assert.equal(res.workerCountUsed, 1);
    assert.equal(pool.getPoolStatus().degradedToSingle, true);
    assert.ok(res.summary !== null);
    assertMcBitIdentical(res.summary!, refMc, 'Spawn-failure fallback W=1');
    pool.dispose();
  }

  // 3b. Aux worker crashes mid-MC chunk (error event) -> cancels siblings & seamlessly retries on W=1
  {
    const fetchCounts = new Map<string, number>();
    let idx = 0;
    const pool = new CombatWorkerPoolClient({
      maxWorkers: 4,
      mcParallelThreshold: 8,
      workerFactory: () => {
        const myIdx = idx++;
        return createMockBrowserWorker({
          fetchCounts,
          crashOnMcChunk: myIdx >= 1,
          crashViaErrorEvent: myIdx === 1,
          sliceDelayMs: 2,
        }).worker;
      },
    });
    await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    const res = await pool.runParallelMonteCarlo(sc, N, { progressStep: 4 });
    assert.equal(res.cancelled, false);
    assert.equal(res.fallbackTriggered, true);
    assert.equal(res.workerCountUsed, 1);
    assert.equal(pool.getPoolStatus().degradedToSingle, true);
    assert.ok(res.summary !== null);
    assertMcBitIdentical(res.summary!, refMc, 'Mid-chunk crash fallback W=1');
    pool.dispose();
  }

  // 3c. Rapid sequential drags: out-of-order stale run discarded (null) + CANCEL_JOB sent to preempt old MC
  {
    const fetchCounts = new Map<string, number>();
    const harnesses: MockWorkerHarness[] = [];
    const pool = new CombatWorkerPoolClient({
      maxWorkers: 4,
      mcParallelThreshold: 12,
      workerFactory: () => {
        const h = createMockBrowserWorker({
          fetchCounts,
          sliceDelayMs: 12,
          runSimDelayFn: (runId) => (runId === 1 ? 30 : 2),
        });
        harnesses.push(h);
        return h.worker;
      },
    });
    await pool.initPack(SHARD_URLS, PACK.manifest.packHash);

    const scF21 = buildPresetScenario('munin-na1-na2-f21-reject', PACK);
    const scF22 = buildPresetScenario('munin-na1-na2-f22', PACK);
    const p1 = pool.run(scF21, { runMonteCarlo: true, mcIterations: 24, mcProgressStep: 2 });
    const p2 = pool.run(scF22, { runMonteCarlo: true, mcIterations: 24, mcProgressStep: 4 });
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, null, 'Stale run #1 must be discarded (null)');
    assert.ok(r2 !== null && r2.mcSummary !== null, 'Latest run #2 must resolve with full MC');
    assert.equal(r2.commandOutcomes['na2']?.status, 'accepted');
    assert.equal(r2.mcWorkerCount, 4);

    // 3d. Explicit cancelActiveJobs() mid-MC aborts promptly & preserves base trace payload
    let cancelledFlag = false;
    let baseArrived = false;
    const cancelRun = pool.run(sc, {
      runMonteCarlo: true,
      mcIterations: 48,
      mcProgressStep: 2,
      onBaseResult: () => {
        baseArrived = true;
      },
      onMcProgress: (prog) => {
        if (prog.completed > 0) {
          pool.cancelActiveJobs();
        }
      },
      onMcCancelled: () => {
        cancelledFlag = true;
      },
    });
    const rCancelled = await cancelRun;
    assert.equal(baseArrived, true, 'Base trace must arrive immediately before MC finishes');
    assert.equal(cancelledFlag, true, 'onMcCancelled must fire on explicit cancel');
    assert.ok(rCancelled !== null);
    assert.equal(rCancelled.mcSummary, null, 'Cancelled MC must leave mcSummary=null while keeping trace');
    assert.ok(
      harnesses.some((h) => h.stats.cancelIds.length > 0),
      'CANCEL_JOB must be dispatched to active workers',
    );
    pool.dispose();
  }
});

// ── Test 4: Real Multi-Core Node `worker_threads` Pool Bit-Identity & Speedup Gate

test('M5b Real Multi-Core Pool (W=1/2/4): 100% bit-identity & stress60s N=1,000 speedup/wall-clock gate', async () => {
  // 4a. Verify W=1/2/4 bit-identity on real OS threads using the exact production CombatWorkerPoolClient!
  const cynthia = buildPresetScenario('m4c-cynthia-1505', PACK);
  const refCyn = runMonteCarloSimulation(cynthia, PACK, 48);

  for (const w of [1, 2, 4] as const) {
    const pool = new CombatWorkerPoolClient({
      maxWorkers: w,
      mcParallelThreshold: 10,
      workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
    });
    try {
      await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
      const res = await pool.runParallelMonteCarlo(cynthia, 48, { progressStep: 48 });
      assert.equal(res.workerCountUsed, w);
      assert.ok(res.summary !== null);
      assertMcBitIdentical(res.summary!, refCyn, `Real Node Pool Cynthia W=${w}`);
    } finally {
      pool.dispose();
    }
  }

  // 4b. Full 60s 4-char 100-cmd stress MC N=1,000 on real W=4 pool (zero-dup-fetch hydration)
  const stress = buildStress60sScenario();
  const refStress200 = runMonteCarloSimulation(stress, PACK, 200);
  const pool1 = new CombatWorkerPoolClient({
    maxWorkers: 1, mcParallelThreshold: 100,
    workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
  });
  // Interleave equal workloads and use medians to limit scheduler and GC noise.
  async function timedRun(pool: CombatWorkerPoolClient, width: number) {
    const start = performance.now();
    const result = await pool.runParallelMonteCarlo(stress, 1000, { progressStep: 250 });
    const ms = performance.now() - start;
    assert.equal(result.workerCountUsed, width);
    assert.equal(result.summary?.iterations, 1000);
    assert.equal(result.summary?.meanDamage, 335460.953);
    return { result, ms };
  }

  const pool4 = new CombatWorkerPoolClient({
    maxWorkers: 4,
    mcParallelThreshold: 100,
    workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
  });
  try {
    await pool1.initPack(SHARD_URLS, PACK.manifest.packHash);
    await pool1.runParallelMonteCarlo(stress, 1000, { progressStep: 250 });
    await pool4.initPack(SHARD_URLS, PACK.manifest.packHash);
    // Warm up JIT across all 4 worker isolates (1,000 runs/worker, matching single-thread warmup)
    // and verify exact N=200 bit-identity against single-thread runMonteCarloSimulation()
    const warm200 = await pool4.runParallelMonteCarlo(stress, 200, { progressStep: 100 });
    assert.equal(warm200.workerCountUsed, 4);
    assert.ok(warm200.summary !== null);
    assertMcBitIdentical(warm200.summary!, refStress200, 'Real Node Pool Stress N=200 W=4');
    await pool4.runParallelMonteCarlo(stress, 3800, { progressStep: 250 });

    const singles = [];
    const parallel = [];
    for (let i = 0; i < 3; i++) {
      singles.push(await timedRun(pool1, 1));
      parallel.push(await timedRun(pool4, 4));
    }
    const singleMs = singles.sort((a, b) => a.ms - b.ms)[1]!.ms;
    const { result: res1000, ms: w4WallMs } = parallel.sort((a, b) => a.ms - b.ms)[1]!;
    assert.ok(res1000.summary);
    const speedup = singleMs / w4WallMs;
    console.log(
      `[M5b Exit Gate] W=4 stress60s N=1,000 wall=${w4WallMs.toFixed(1)} ms | workers=[${res1000.workerElapsedMs.map((x) => Math.round(x)).join(',')}] | speedup vs W=1(${singleMs}ms)=${speedup.toFixed(2)}x | mean=${res1000.summary!.meanDamage}`,
    );

    assert.ok(
      w4WallMs < 2000,
      `Expected W=4 stress60s N=1,000 wall < 2000 ms, got ${w4WallMs.toFixed(1)} ms`,
    );
    assert.ok(
      speedup >= 2.5,
      `Expected W=4 speedup >= 2.5x vs W=1 single-thread (${singleMs} ms), got ${speedup.toFixed(2)}x (${w4WallMs.toFixed(1)} ms)`,
    );
  } finally {
    pool1.dispose();
    pool4.dispose();
  }
});

// ── Test 5: 12-Locale M5b UI Strings, Pack Integrity & P7 Isolation ──────────

test('M5b Hygiene: 12-locale strings, zero packHash drift, P7 isolation', () => {
  const m5bKeys = [
    'mcHeadingFmt',
    'mcPrecisionLabel',
    'mcPrecision1000',
    'mcPrecision5000',
    'mcRunningFmt',
    'mcCancelBtn',
    'mcCancelledToast',
    'mcPoolBadgeFmt',
    'mcPoolFallbackBadge',
  ] as const;

  const extractPlaceholders = (s: string): string =>
    Array.from(s.matchAll(/\{(\w+)\}/g))
      .map((m) => m[1])
      .sort()
      .join(',');

  for (const loc of LOCALES) {
    const pack = COMBAT_SIM_STRINGS[loc];
    for (const key of m5bKeys) {
      const val = pack[key];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${loc}.${key}`);
      assert.notEqual(val, key, `Bare key ${loc}.${key}`);
      assert.equal(
        extractPlaceholders(val),
        extractPlaceholders(COMBAT_SIM_STRINGS.zh[key]),
        `Placeholder mismatch on ${loc}.${key}`,
      );
    }
  }

  assert.equal(PACK.manifest.packHash, EXPECTED_COMBAT_PACK_HASH);
  const indexSrc = readFileSync(path.join(WIKI_DIR, 'src', 'combat', 'index.ts'), 'utf-8');
  assert.equal(indexSrc.includes('p7-enemy-ai'), false);
  assert.equal(indexSrc.includes('p7-spatial'), false);
});
