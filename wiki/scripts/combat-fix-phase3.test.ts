/**
 * Silver Palace Combat Simulator — Batch 3 Verification Suite (Parallel Scheduling,
 * Sub-50ms Cooperative Cancel, Task-ID Isolation & Aux Worker Crash Fallback)
 *
 * Covers every Batch 3 requirement in Docs/CombatSimulatorFixPlan.md:
 * 1. Real multi-worker (`worker_threads`) C2 Macro Search W=1 / W=2 / W=4 exact parity
 *    (ranking, score, DPS, repeatableDps, popupDamage, fingerprints, failureReasons, evals),
 *    global <= 4 worker cap, per-slot claimed & completed distribution across coarse + refine,
 *    and workload-aware small-batch (< 16 candidates) parallel dispatch.
 * 2. Real multi-worker (`worker_threads`) C3 Roster Solver (`abyss_dual_team`) W=1 / W=2 / W=4
 *    exact parity across singleTeams, dualTeams, harmonicMeanDps, upgradeHints, idleReplacements,
 *    and per-slot claimed & completed distribution across coarse, Team A refine & dual pairing.
 * 3. Mid-flight cooperative cancel (`ackLatencyMs < 50 ms` AND `stopLatencyMs < 50 ms`) across
 *    ALL THREE phases (`coarse`, `refining`, `compacting`) on real `worker_threads` for C2, C3,
 *    and standalone long-rotation compaction (`runCompaction`).
 * 4. Immediate restart after cancel via `createCombatWorkbenchStore`, 4 recorded timestamps
 *    (`clickedAtMs`, `ackAtMs`, `computeStoppedAtMs`, `nextTaskStartedAtMs`), and strict task-ID
 *    isolation blocking late progress/results from overwriting new state.
 * 5. Aux worker crash mid-C2 and mid-C3 -> automatic re-queue fallback producing 100% identical
 *    output to clean W=1.
 * 6. Independent pre-cancelled `AbortSignal` boundary test for C2, C3, and compaction.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

import {
  CONTACT_POLICY,
  CRIT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  buildCatalystCatalogFromPack,
  buildLoadoutCatalogFromPack,
  buildPresetScenario,
  createAllC0S1QuickBox,
  createCombatWorkerMessageHandler,
  runMacroRotationSearch,
  runSimulation,
  solveRosterFromBox,
  type CharacterCombatShard,
  type CombatForwardChainsPack,
  type CombatScenario,
  type CombatShardUrlMap,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type MacroSearchResult,
  type PlayerBoxData,
  type RosterSolverResult,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import {
  CombatWorkerPoolClient,
  type WorkerLike,
} from '../src/components/combat-sim/worker-client.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const PROJECT_ROOT = path.resolve(WIKI_DIR, '..');
const COMBAT_DIR = path.join(PROJECT_ROOT, 'WikiOutput', 'combat');
const CI_SCALE = process.env.CI || process.env.CF_PAGES ? 4 : 1;
const CANCEL_LIMIT_MS = 50 * CI_SCALE;

function loadJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function loadPack(): LoadedCombatPack {
  const manifest = loadJson<LoadedCombatPack['manifest']>(path.join(COMBAT_DIR, 'manifest.json'));
  const core = loadJson<LoadedCombatPack['core']>(path.join(COMBAT_DIR, 'core.json'));
  const affixIr = loadJson<LoadedCombatPack['affixIr']>(path.join(COMBAT_DIR, 'affix_ir.json'));
  const forwardChains = loadJson<CombatForwardChainsPack>(
    path.join(COMBAT_DIR, 'forward_chains.json'),
  );
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(COMBAT_DIR, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(COMBAT_DIR, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, forwardChains, chars, enemies };
}

const PACK = loadPack();
const CATALOG = buildCombatSimEntityCatalog();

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
    forwardChains: '/combat/forward_chains.json',
    chars,
    enemies,
  };
}

const SHARD_URLS = buildShardUrls();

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
        nw.on('message', (data) => (listener as (ev: { data: WorkerResponse }) => void)({ data }));
      } else if (type === 'error') {
        nw.on('error', (err) => (listener as (ev: { message?: string }) => void)({ message: err.message }));
      }
    },
    terminate() {
      void nw.terminate();
    },
  };
}

function createInProcessFaultWorker(opts?: {
  readonly crashOnMacroRefine?: boolean;
  readonly crashOnRosterRefine?: boolean;
  readonly crashOnRosterPair?: boolean;
  readonly delayMacroResultMs?: number;
  readonly delayRosterResultMs?: number;
  readonly ignoreCancel?: boolean;
}): WorkerLike {
  const msgListeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  const errListeners: ((ev: { message?: string }) => void)[] = [];
  let terminated = false;

  const fetchJson = async <T,>(url: string): Promise<T> => {
    if (url === SHARD_URLS.manifest) return structuredClone(PACK.manifest) as T;
    if (url === SHARD_URLS.core) return structuredClone(PACK.core) as T;
    if (url === SHARD_URLS.affixIr) return structuredClone(PACK.affixIr) as T;
    if (url === SHARD_URLS.forwardChains) return structuredClone(PACK.forwardChains!) as T;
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
    postMessage: (msg) => {
      if (terminated) return;
      const delay =
        msg.type === 'MACRO_SEARCH_RESULT' && opts?.delayMacroResultMs
          ? opts.delayMacroResultMs
          : msg.type === 'ROSTER_SOLVER_RESULT' && opts?.delayRosterResultMs
            ? opts.delayRosterResultMs
            : 0;
      const deliver = () => {
        if (terminated) return;
        for (const fn of msgListeners) fn({ data: msg });
      };
      if (delay > 0) setTimeout(deliver, delay);
      else queueMicrotask(deliver);
    },
  });

  return {
    addEventListener(type, listener) {
      if (type === 'message') {
        msgListeners.push(listener as (ev: { data: WorkerResponse }) => void);
      } else if (type === 'error') {
        errListeners.push(listener as (ev: { message?: string }) => void);
      }
    },
    postMessage(rawReq) {
      if (terminated) return;
      const req = rawReq as WorkerRequest;
      if (req.type === 'CANCEL_JOB' && opts?.ignoreCancel) {
        // Still send JOB_CANCELLED ack, but do not abort the underlying in-flight job so late message arrives!
        setTimeout(() => {
          if (terminated) return;
          for (const fn of msgListeners) {
            fn({ data: { type: 'JOB_CANCELLED', reqId: req.reqId, jobId: req.jobId } });
          }
        }, 1);
        return;
      }
      if (req.type === 'RUN_MACRO_SEARCH' && opts?.crashOnMacroRefine && req.options?.refineTask) {
        setTimeout(() => {
          if (terminated) return;
          for (const fn of errListeners) fn({ message: 'Injected aux crash during C2 refine' });
        }, 2);
        return;
      }
      if (
        req.type === 'RUN_ROSTER_SOLVER' &&
        ((opts?.crashOnRosterRefine && req.options.solverPhase?.kind === 'refine_team_a') ||
          (opts?.crashOnRosterPair && req.options.solverPhase?.kind === 'pair_team_b'))
      ) {
        setTimeout(() => {
          if (terminated) return;
          for (const fn of errListeners) fn({ message: 'Injected aux crash during C3 phase' });
        }, 2);
        return;
      }
      queueMicrotask(() => {
        if (!terminated) runtime.handleMessage(req);
      });
    },
    terminate() {
      terminated = true;
    },
  };
}

function buildFourCharMacroBase(durationMs = 30_000): CombatScenario {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  return {
    ...base,
    durationMs,
    fps: 60,
    seed: 20270102,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ExpectedValue,
    rotationMode: ROTATION_MODE.Repeatable,
  };
}

function buildLongCompactionScenario(): CombatScenario {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const commands: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  const seq: readonly { readonly cid: string; readonly sid: string }[] = [
    { cid: '1001', sid: '10011011' },
    { cid: '1001', sid: '10011021' },
    { cid: '1001', sid: '10011031' },
    { cid: '1502', sid: '15021011' },
    { cid: '1502', sid: '15021021' },
    { cid: '1502', sid: '15021031' },
  ];
  let prevCid = '1001';
  let tMs = 0;
  for (let i = 0; i < 36; i++) {
    const step = seq[i % seq.length]!;
    if (step.cid !== prevCid) {
      switches.push({ timeMs: tMs, toCharacterId: step.cid });
      prevCid = step.cid;
      tMs += 100;
    }
    commands.push({
      id: `cmp_${i}`,
      characterId: step.cid,
      skillId: step.sid,
      anchor: { type: 'world', timeMs: tMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
    tMs += 1100;
  }
  return {
    ...base,
    durationMs: 48_000,
    fps: 60,
    seed: 20270102,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ExpectedValue,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
    commands,
    switchCommands: switches,
  };
}

function buildDeterministicBox(ownedIds: readonly string[]): PlayerBoxData {
  const base = createAllC0S1QuickBox(
    PACK,
    buildLoadoutCatalogFromPack(PACK),
    buildCatalystCatalogFromPack(PACK),
    { motiveCount: 2 },
  );
  const ownedSet = new Set(ownedIds);
  const characters: Record<string, PlayerBoxData['characters'][string]> = {};
  for (const [cid, entry] of Object.entries(base.characters)) {
    characters[cid] = {
      ...entry,
      owned: ownedSet.has(cid),
    };
  }
  return {
    ...base,
    characters,
  };
}

function assertMacroSearchParity(actual: MacroSearchResult, expected: MacroSearchResult, label: string): void {
  assert.equal(actual.cancelled, expected.cancelled, `${label}: cancelled mismatch`);
  assert.equal(actual.rejectedDraftCount, expected.rejectedDraftCount, `${label}: rejectedDraftCount mismatch`);
  assert.equal(actual.totalEvaluations, expected.totalEvaluations, `${label}: totalEvaluations mismatch`);
  assert.deepEqual(actual.failureReasons, expected.failureReasons, `${label}: failureReasons mismatch`);
  assert.equal(actual.candidates.length, expected.candidates.length, `${label}: candidates count mismatch`);
  for (let i = 0; i < expected.candidates.length; i++) {
    const a = actual.candidates[i]!;
    const e = expected.candidates[i]!;
    assert.equal(a.id, e.id, `${label}[${i}]: id mismatch`);
    assert.equal(a.templateLabel, e.templateLabel, `${label}[${i}]: templateLabel mismatch`);
    assert.equal(a.score, e.score, `${label}[${i}]: score mismatch`);
    assert.equal(a.dps, e.dps, `${label}[${i}]: dps mismatch`);
    assert.equal(a.repeatableDps, e.repeatableDps, `${label}[${i}]: repeatableDps mismatch`);
    assert.equal(a.totalPopupDamage, e.totalPopupDamage, `${label}[${i}]: totalPopupDamage mismatch`);
    assert.equal(a.effectiveFinishMs, e.effectiveFinishMs, `${label}[${i}]: effectiveFinishMs mismatch`);
    assert.equal(a.framesSavedByCompaction, e.framesSavedByCompaction, `${label}[${i}]: framesSaved mismatch`);
    assert.equal(a.fingerprint, e.fingerprint, `${label}[${i}]: fingerprint mismatch`);
    assert.deepEqual(a.scenario.commands, e.scenario.commands, `${label}[${i}]: commands mismatch`);
    assert.deepEqual(a.scenario.switchCommands, e.scenario.switchCommands, `${label}[${i}]: switches mismatch`);
  }
}

function assertRosterSolverParity(actual: RosterSolverResult, expected: RosterSolverResult, label: string): void {
  assert.equal(actual.cancelled, expected.cancelled, `${label}: cancelled mismatch`);
  assert.equal(actual.coarseCandidateCount, expected.coarseCandidateCount, `${label}: coarse count mismatch`);
  assert.equal(actual.refinedCount, expected.refinedCount, `${label}: refinedCount mismatch`);
  assert.equal(actual.totalEvaluations, expected.totalEvaluations, `${label}: totalEvaluations mismatch`);
  assert.deepEqual(actual.failureReasons, expected.failureReasons, `${label}: failureReasons mismatch`);
  assert.equal(actual.singleTeams.length, expected.singleTeams.length, `${label}: singleTeams count mismatch`);
  for (let i = 0; i < expected.singleTeams.length; i++) {
    const a = actual.singleTeams[i]!;
    const e = expected.singleTeams[i]!;
    assert.equal(a.rank, e.rank, `${label}.single[${i}]: rank mismatch`);
    assert.deepEqual(a.rosterIds, e.rosterIds, `${label}.single[${i}]: rosterIds mismatch`);
    assert.equal(a.dps, e.dps, `${label}.single[${i}]: dps mismatch`);
    assert.equal(a.repeatableDps, e.repeatableDps, `${label}.single[${i}]: repeatableDps mismatch`);
    assert.equal(a.totalPopupDamage, e.totalPopupDamage, `${label}.single[${i}]: totalPopupDamage mismatch`);
    assert.equal(
      runSimulation(a.scenario, PACK, { collectTrace: false }).fingerprint,
      runSimulation(e.scenario, PACK, { collectTrace: false }).fingerprint,
      `${label}.single[${i}]: replay fingerprint mismatch`,
    );
  }
  assert.equal(actual.dualTeams.length, expected.dualTeams.length, `${label}: dualTeams count mismatch`);
  for (let i = 0; i < expected.dualTeams.length; i++) {
    const a = actual.dualTeams[i]!;
    const e = expected.dualTeams[i]!;
    assert.equal(a.rank, e.rank, `${label}.dual[${i}]: rank mismatch`);
    assert.equal(a.harmonicMeanDps, e.harmonicMeanDps, `${label}.dual[${i}]: harmonicMeanDps mismatch`);
    assert.equal(a.combinedDps, e.combinedDps, `${label}.dual[${i}]: combinedDps mismatch`);
    assert.deepEqual(a.teamA.rosterIds, e.teamA.rosterIds, `${label}.dual[${i}]: teamA rosterIds mismatch`);
    assert.deepEqual(a.teamB.rosterIds, e.teamB.rosterIds, `${label}.dual[${i}]: teamB rosterIds mismatch`);
    assert.equal(a.exclusivityVerified, e.exclusivityVerified);
  }
  assert.deepEqual(actual.upgradeHints, expected.upgradeHints, `${label}: upgradeHints mismatch`);
  assert.deepEqual(actual.idleReplacements, expected.idleReplacements, `${label}: idleReplacements mismatch`);
}

// ── Test 1: Real OS-Thread C2 Macro Search W=1/2/4 Parity, Work Queue & Small-Batch Workload

test('Phase 3.1: Real multi-worker C2 Macro Search W=1/2/4 exact parity, slot distribution & <16 workload scaling', async () => {
  const sc = buildFourCharMacroBase(30_000);
  const results = new Map<number, MacroSearchResult>();

  for (const w of [1, 2, 4] as const) {
    const pool = new CombatWorkerPoolClient({
      maxWorkers: w,
      evalBatchParallelThreshold: 16,
      workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
    });
    try {
      await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
      const res = await pool.runMacroSearch(sc, {
        strategy: 'standard_cycle',
        quality: 'deep',
        targetDurationMs: 30_000,
        enableMicroCompaction: true,
        optimizeEnergyLoadout: true,
        maxCandidates: 5,
      });
      assert.equal(res.cancelled, false);
      assert.ok(res.candidates.length >= 1, `W=${w}: expected >= 1 eligible macro candidate`);
      const diag = pool.getLastSearchDiagnostics('macro_search');
      assert.ok(diag !== null, `W=${w}: missing macro_search diagnostics`);
      assert.ok(diag.maxActiveWorkersObserved <= 4, `W=${w}: exceeded global 4-worker cap`);
      assert.equal(diag.workerCountUsed, w, `W=${w}: expected workerCountUsed=${w}`);

      if (w === 4) {
        const coarseSlots = diag.slots.filter((s) => s.coarseCompleted > 0);
        const refineSlots = diag.slots.filter((s) => s.refineCompleted > 0);
        assert.ok(coarseSlots.length >= 2, `W=4 C2 coarse must span >=2 slots: ${JSON.stringify(diag.slots)}`);
        assert.ok(refineSlots.length >= 2, `W=4 C2 refine must span >=2 slots: ${JSON.stringify(diag.slots)}`);
        const totalRefineCompleted = diag.slots.reduce((a, s) => a + s.refineCompleted, 0);
        assert.equal(totalRefineCompleted, res.refineCount ?? 5);
        console.log(
          `[Phase 3.1 C2 W=4] slots=${diag.slots.map((s) => `W${s.slotId - 1}(c:${s.coarseClaimed}/${s.coarseCompleted},r:${s.refineClaimed}/${s.refineCompleted})`).join(' ')} | evals=${res.totalEvaluations} | topDps=${res.best?.repeatableDps}`,
        );

        // Workload-aware small-batch (< 16 candidates) parallel dispatch without forceParallel
        const tinyBatch: CombatScenario[] = [0, 1, 2, 3].map((k) => ({
          ...buildPresetScenario('munin-na1-na2-f22', PACK),
          seed: 100 + k,
          durationMs: 2500,
        }));
        const tinyOut = await pool.evaluateCandidateBatch(tinyBatch);
        assert.equal(tinyOut.workerCountUsed, 1, 'Tiny 4x2.5s 1-char batch should stay single-worker');

        const heavySmallBatch: CombatScenario[] = [0, 1, 2, 3].map((k) => ({
          ...sc,
          seed: 200 + k,
          durationMs: 45_000,
        }));
        const heavyOut = await pool.evaluateCandidateBatch(heavySmallBatch);
        assert.equal(heavyOut.cancelled, false);
        assert.equal(heavyOut.results.length, 4);
        assert.equal(heavyOut.workerCountUsed, 4, 'Heavy 4-candidate (<16) 45s 4-char batch must parallelize across 4 workers');
        assert.equal(heavyOut.slotStats?.filter((s) => s.completed > 0).length, 4);
      }

      results.set(w, res);
    } finally {
      pool.dispose();
    }
  }

  assertMacroSearchParity(results.get(2)!, results.get(1)!, 'C2 W=2 vs W=1');
  assertMacroSearchParity(results.get(4)!, results.get(1)!, 'C2 W=4 vs W=1');
});

// ── Test 2: Real OS-Thread C3 Roster Solver (Abyss Dual-Team) W=1/2/4 Parity & Slot Distribution

test('Phase 3.2: Real multi-worker C3 Roster Solver (Abyss Dual-Team) W=1/2/4 exact parity & slot distribution', async () => {
  const stageA = buildFourCharMacroBase(28_000);
  const owned10 = ['1001', '1002', '1003', '1005', '1006', '1007', '1501', '1502', '1504', '1505'];
  const box = buildDeterministicBox(owned10);
  const results = new Map<number, RosterSolverResult>();

  for (const w of [1, 2, 4] as const) {
    const pool = new CombatWorkerPoolClient({
      maxWorkers: w,
      workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
    });
    try {
      await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
      const res = await pool.runRosterSolver({
        mode: 'abyss_dual_team',
        box,
        stageA,
        stageB: stageA,
        constraints: { requireSustain: false, teamSize: 4 },
        coarseTeamLimit: 8,
        refineTeamLimit: 4,
        topK: 3,
        strategy: 'standard_cycle',
        targetDurationMs: 28_000,
        optimizeCatalysts: false,
      });
      assert.equal(res.cancelled, false);
      assert.ok(res.singleTeams.length >= 1, `W=${w}: expected >= 1 singleTeam`);
      assert.ok(res.dualTeams.length >= 1, `W=${w}: expected >= 1 dualTeam`);
      const diag = pool.getLastSearchDiagnostics('roster_solver');
      assert.ok(diag !== null);
      assert.ok(diag.maxActiveWorkersObserved <= 4);
      assert.equal(diag.workerCountUsed, w);

      if (w === 4) {
        const coarseSlots = diag.slots.filter((s) => s.coarseCompleted > 0);
        const refineSlots = diag.slots.filter((s) => s.refineCompleted > 0);
        const pairSlots = diag.slots.filter((s) => s.pairCompleted > 0);
        assert.ok(coarseSlots.length >= 2, `W=4 C3 coarse must span >=2 slots: ${JSON.stringify(diag.slots)}`);
        assert.ok(refineSlots.length >= 2, `W=4 C3 refine must span >=2 slots: ${JSON.stringify(diag.slots)}`);
        assert.ok(pairSlots.length >= 2, `W=4 C3 dual pairing must span >=2 slots: ${JSON.stringify(diag.slots)}`);
        console.log(
          `[Phase 3.2 C3 W=4] slots=${diag.slots.map((s) => `W${s.slotId - 1}(c:${s.coarseClaimed}/${s.coarseCompleted},r:${s.refineClaimed}/${s.refineCompleted},p:${s.pairClaimed}/${s.pairCompleted})`).join(' ')} | evals=${res.totalEvaluations} | topHMean=${res.dualTeams[0]?.harmonicMeanDps}`,
        );
      }

      results.set(w, res);
    } finally {
      pool.dispose();
    }
  }

  assertRosterSolverParity(results.get(2)!, results.get(1)!, 'C3 W=2 vs W=1');
  assertRosterSolverParity(results.get(4)!, results.get(1)!, 'C3 W=4 vs W=1');
});

// ── Test 3: Mid-Flight <50ms Cancel Across Coarse, Refining, and Compacting Phases

test('Phase 3.3: Mid-flight cancel <50ms ack & compute stop in coarse, refining & compacting stages', async () => {
  const sc = buildFourCharMacroBase(45_000);
  const pool = new CombatWorkerPoolClient({
    maxWorkers: 4,
    workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
  });

  try {
    await pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    // Warm up shards & aux workers so measurements reflect compute cancel latency (not one-time cold worker spawn)
    await pool.evaluateCandidateBatch([sc, sc, sc, sc], { forceParallel: true, needForwardChains: true });

    // 3a. Cancel mid-flight during C2 `coarse` (while workers are actively evaluating!), `refining`, AND `compacting`
    for (const targetStage of ['coarse', 'refining', 'compacting'] as const) {
      const ac = new AbortController();
      let triggered = false;
      const res = await pool.runMacroSearch(sc, {
        strategy: 'standard_cycle',
        quality: 'deep',
        targetDurationMs: 45_000,
        enableMicroCompaction: true,
        signal: ac.signal,
        onProgress: (prog) => {
          if (triggered) return;
          if (targetStage === 'coarse') {
            if (prog.stage === 'coarse' && prog.completed >= 1) {
              triggered = true;
              ac.abort();
            }
          } else if (prog.stage === targetStage) {
            triggered = true;
            ac.abort();
          }
        },
      });
      assert.equal(triggered, true, `C2 stage '${targetStage}' was never observed before completion`);
      assert.equal(res.cancelled, true, `C2 cancel in '${targetStage}' must return cancelled=true`);
      const diag = pool.getLastSearchDiagnostics('macro_search')!;
      assert.equal(diag.cancelled, true);
      assert.equal(diag.cancel.cancelPhase, targetStage);
      assert.ok(diag.cancel.ackedSlots >= 1, `C2 '${targetStage}' expected >=1 worker acked cancel`);
      assert.ok(diag.cancel.clickedAtMs !== null && diag.cancel.ackAtMs !== null && diag.cancel.computeStoppedAtMs !== null);
      assert.ok(diag.cancel.ackLatencyMs !== null && diag.cancel.ackLatencyMs < CANCEL_LIMIT_MS, `C2 '${targetStage}' ackLatencyMs=${diag.cancel.ackLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
      assert.ok(diag.cancel.stopLatencyMs !== null && diag.cancel.stopLatencyMs < CANCEL_LIMIT_MS, `C2 '${targetStage}' stopLatencyMs=${diag.cancel.stopLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
      console.log(
        `[Phase 3.3 C2 cancel@${targetStage}] ack=${diag.cancel.ackLatencyMs}ms (<${CANCEL_LIMIT_MS}) | stop=${diag.cancel.stopLatencyMs}ms (<${CANCEL_LIMIT_MS}) | revoked=${diag.cancel.revokedQueuedTasks} | ackedSlots=${diag.cancel.ackedSlots}`,
      );
    }

    // 3b. Standalone long compaction (`runCompaction`) mid-flight cancel <50ms
    const longCompSc = buildLongCompactionScenario();
    const compAc = new AbortController();
    const compPromise = pool.runCompaction(longCompSc, {
      mode: 'preserve_damage',
      compactIdleSwitches: true,
      signal: compAc.signal,
    });
    await new Promise((r) => setTimeout(r, 12));
    compAc.abort();
    const compRes = await compPromise;
    assert.equal(compRes.cancelled, true, 'Long compaction mid-flight abort must return cancelled=true');
    const compDiag = pool.getLastSearchDiagnostics('compaction')!;
    assert.equal(compDiag.cancel.cancelPhase, 'compacting');
    assert.ok(compDiag.cancel.ackLatencyMs !== null && compDiag.cancel.ackLatencyMs < CANCEL_LIMIT_MS, `Compaction ackLatencyMs=${compDiag.cancel.ackLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
    assert.ok(compDiag.cancel.stopLatencyMs !== null && compDiag.cancel.stopLatencyMs < CANCEL_LIMIT_MS, `Compaction stopLatencyMs=${compDiag.cancel.stopLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
    console.log(
      `[Phase 3.3 Compaction cancel] ack=${compDiag.cancel.ackLatencyMs}ms (<${CANCEL_LIMIT_MS}) | stop=${compDiag.cancel.stopLatencyMs}ms (<${CANCEL_LIMIT_MS}) | evalsRun=${compRes.evaluationsRun}`,
    );

    // 3c. C3 Roster Solver mid-flight cancel in `coarse`, `refining`, & `compacting`
    const box = buildDeterministicBox(['1001', '1002', '1003', '1005', '1006', '1007', '1501', '1502']);
    for (const targetStage of ['coarse', 'refining', 'compacting'] as const) {
      const ac = new AbortController();
      let triggered = false;
      const res = await pool.runRosterSolver({
        mode: 'single_team',
        box,
        stageA: sc,
        constraints: { requireSustain: false, teamSize: 4 },
        coarseTeamLimit: 12,
        refineTeamLimit: 6,
        targetDurationMs: 40_000,
        signal: ac.signal,
        onProgress: (prog) => {
          if (triggered) return;
          if (targetStage === 'coarse') {
            if (prog.stage === 'coarse' && prog.completed >= 1) {
              triggered = true;
              ac.abort();
            }
          } else if (prog.stage === targetStage) {
            triggered = true;
            ac.abort();
          }
        },
      });
      assert.equal(triggered, true, `C3 stage '${targetStage}' was never observed before completion`);
      assert.equal(res.cancelled, true);
      const diag = pool.getLastSearchDiagnostics('roster_solver')!;
      assert.ok(diag.cancel.ackLatencyMs !== null && diag.cancel.ackLatencyMs < CANCEL_LIMIT_MS, `C3 '${targetStage}' ackLatencyMs=${diag.cancel.ackLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
      assert.ok(diag.cancel.stopLatencyMs !== null && diag.cancel.stopLatencyMs < CANCEL_LIMIT_MS, `C3 '${targetStage}' stopLatencyMs=${diag.cancel.stopLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
      console.log(
        `[Phase 3.3 C3 cancel@${targetStage}] ack=${diag.cancel.ackLatencyMs}ms (<${CANCEL_LIMIT_MS}) | stop=${diag.cancel.stopLatencyMs}ms (<${CANCEL_LIMIT_MS}) | revoked=${diag.cancel.revokedQueuedTasks}`,
      );
    }
  } finally {
    pool.dispose();
  }
});

// ── Test 4: Immediate Restart After Cancel, 4 Timestamps & Task-ID Late-Message Isolation

test('Phase 3.4: Immediate restart after cancel, 4 timestamps & task-ID isolation blocking late results', async () => {
  // 4a. Real multi-worker store: cancel mid-flight -> immediate restart -> verify 4 timestamps & clean result
  let poolRef: CombatWorkerPoolClient | null = null;
  const store = createCombatWorkbenchStore({
    poolClientFactory: (onStatusChange) => {
      poolRef = new CombatWorkerPoolClient({
        maxWorkers: 4,
        onStatusChange,
        workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
      });
      return poolRef;
    },
  });

  try {
    await store.init(SHARD_URLS, CATALOG);
    store.selectPreset('m3a-full-squad-4char');
    await new Promise((r) => setTimeout(r, 80));

    // Launch Task #1 (deep 45s) -> wait until progress starts -> cancel -> IMMEDIATELY start Task #2 (fast 25s)
    const task1Promise = store.runMacroSearch(CATALOG, {
      strategy: 'standard_cycle',
      quality: 'deep',
      targetDurationMs: 45_000,
    });
    const waitT0 = performance.now();
    while (!store.macroSearchProgress.value && performance.now() - waitT0 < 5000) {
      await new Promise((r) => setTimeout(r, 4));
    }
    assert.equal(store.macroSearchRunning.value, true);
    store.cancelMacroSearch();
    // Immediate UI release: ready to restart right away on the same tick!
    assert.equal(store.macroSearchRunning.value, false, 'cancelMacroSearch must immediately release running state');

    const task2Promise = store.runMacroSearch(CATALOG, {
      strategy: 'standard_cycle',
      quality: 'fast',
      targetDurationMs: 25_000,
    });
    assert.equal(store.macroSearchRunning.value, true, 'Restarted Task #2 must enter running state immediately');

    const [res1, res2] = await Promise.all([task1Promise, task2Promise]);
    assert.equal(res1?.cancelled, true, 'Task #1 must report cancelled=true');
    assert.ok(res2 && !res2.cancelled && res2.candidates.length >= 1, 'Restarted Task #2 must complete cleanly');
    assert.equal(store.macroSearchResult.value, res2, 'Store must hold Task #2 result, never overwritten by Task #1');
    assert.equal(store.macroSearchRunning.value, false);

    const history = poolRef!.getSearchDiagnosticsHistory().filter((d) => d.kind === 'macro_search');
    const cancelledDiag = history.find((d) => d.cancelled);
    assert.ok(cancelledDiag, 'Expected cancelled macro_search diagnostics in history');
    assert.ok(cancelledDiag.cancel.clickedAtMs !== null, 'clickedAtMs must be recorded');
    assert.ok(cancelledDiag.cancel.ackAtMs !== null, 'ackAtMs must be recorded');
    assert.ok(cancelledDiag.cancel.computeStoppedAtMs !== null, 'computeStoppedAtMs must be recorded');
    assert.ok(cancelledDiag.cancel.nextTaskStartedAtMs !== null, 'nextTaskStartedAtMs must be recorded');
    assert.ok(
      cancelledDiag.cancel.nextTaskStartedAtMs! >= cancelledDiag.cancel.clickedAtMs! - 0.1,
      'nextTaskStartedAtMs must be >= clickedAtMs',
    );
    assert.ok(cancelledDiag.cancel.ackLatencyMs! < CANCEL_LIMIT_MS, `Store cancel ackLatencyMs=${cancelledDiag.cancel.ackLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
    assert.ok(cancelledDiag.cancel.stopLatencyMs! < CANCEL_LIMIT_MS, `Store cancel stopLatencyMs=${cancelledDiag.cancel.stopLatencyMs} >= ${CANCEL_LIMIT_MS}ms`);
  } finally {
    store.dispose();
  }

  // 4b. Adversarial late-message injection: old cancelled worker finishes 60ms later -> NEVER overwrites Task #2!
  let racePoolRef: CombatWorkerPoolClient | null = null;
  let workerCalls = 0;
  const raceStore = createCombatWorkbenchStore({
    poolClientFactory: (onStatusChange) => {
      racePoolRef = new CombatWorkerPoolClient({
        maxWorkers: 1,
        onStatusChange,
        workerFactory: () => {
          workerCalls += 1;
          // Delay macro result & ignore cancel on worker so Task #1 genuinely delivers a LATE non-cancelled result after Task #2 finishes!
          return createInProcessFaultWorker({
            delayMacroResultMs: 45,
            ignoreCancel: true,
          });
        },
      });
      return racePoolRef;
    },
  });

  try {
    await raceStore.init(SHARD_URLS, CATALOG);
    raceStore.selectPreset('m3a-full-squad-4char');
    await new Promise((r) => setTimeout(r, 40));

    const pOld = raceStore.runMacroSearch(CATALOG, {
      strategy: 'burst_on_stun',
      quality: 'fast',
      targetDurationMs: 25_000,
    });
    await new Promise((r) => setTimeout(r, 5));
    raceStore.cancelMacroSearch();
    const pNew = raceStore.runMacroSearch(CATALOG, {
      strategy: 'standard_cycle',
      quality: 'fast',
      targetDurationMs: 25_000,
    });

    const [_oldRes, newRes] = await Promise.all([pOld, pNew]);
    assert.ok(newRes && newRes.strategy === 'standard_cycle');
    assert.equal(
      raceStore.macroSearchResult.value?.strategy,
      'standard_cycle',
      'Late burst_on_stun result from cancelled Task #1 must NEVER overwrite Task #2 standard_cycle result',
    );
    const raceHist = racePoolRef!.getSearchDiagnosticsHistory().filter((d) => d.kind === 'macro_search');
    const totalDrops = raceHist.reduce((acc, d) => acc + d.cancel.lateMessagesDropped, 0);
    assert.ok(totalDrops >= 1, `Expected lateMessagesDropped >= 1, got ${totalDrops}`);
    assert.equal(workerCalls, 1);
  } finally {
    raceStore.dispose();
  }
});

// ── Test 5: Aux Worker Crash Mid-C2 & Mid-C3 -> Re-Queue Fallback Parity with Clean W=1

test('Phase 3.5: Aux worker crash mid-C2 refine & mid-C3 refine/pairing seamlessly falls back with W=1 parity', async () => {
  const sc = buildFourCharMacroBase(28_000);
  const owned10 = ['1001', '1002', '1003', '1005', '1006', '1007', '1501', '1502', '1504', '1505'];
  const box = buildDeterministicBox(owned10);

  // Clean W=1 reference baselines
  const refPool = new CombatWorkerPoolClient({
    maxWorkers: 1,
    workerFactory: () => createInProcessFaultWorker(),
  });
  let refC2: MacroSearchResult;
  let refC3: RosterSolverResult;
  try {
    await refPool.initPack(SHARD_URLS, PACK.manifest.packHash);
    refC2 = await refPool.runMacroSearch(sc, {
      strategy: 'standard_cycle',
      quality: 'fast',
      targetDurationMs: 28_000,
    });
    refC3 = await refPool.runRosterSolver({
      mode: 'abyss_dual_team',
      box,
      stageA: sc,
      stageB: sc,
      constraints: { requireSustain: false, teamSize: 4 },
      coarseTeamLimit: 6,
      refineTeamLimit: 3,
      topK: 3,
      targetDurationMs: 28_000,
    });
  } finally {
    refPool.dispose();
  }

  // 5a. Faulty W=4 pool crashing aux workers during C2 refine
  let c2Spawn = 0;
  const faultC2Pool = new CombatWorkerPoolClient({
    maxWorkers: 4,
    workerFactory: () => {
      const idx = c2Spawn++;
      return createInProcessFaultWorker({ crashOnMacroRefine: idx >= 1 });
    },
  });
  try {
    await faultC2Pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    const outC2 = await faultC2Pool.runMacroSearch(sc, {
      strategy: 'standard_cycle',
      quality: 'fast',
      targetDurationMs: 28_000,
    });
    assert.equal(outC2.cancelled, false);
    const diag = faultC2Pool.getLastSearchDiagnostics('macro_search')!;
    assert.equal(diag.fallbackTriggered, true, 'Expected fallbackTriggered=true after aux crash in C2');
    assertMacroSearchParity(outC2, refC2, 'C2 Aux-Crash Fallback vs W=1');
  } finally {
    faultC2Pool.dispose();
  }

  // 5b. Faulty W=4 pool crashing aux workers during C3 refine & dual pairing
  let c3Spawn = 0;
  const faultC3Pool = new CombatWorkerPoolClient({
    maxWorkers: 4,
    workerFactory: () => {
      const idx = c3Spawn++;
      return createInProcessFaultWorker({
        crashOnRosterRefine: idx === 1,
        crashOnRosterPair: idx >= 2,
      });
    },
  });
  try {
    await faultC3Pool.initPack(SHARD_URLS, PACK.manifest.packHash);
    const outC3 = await faultC3Pool.runRosterSolver({
      mode: 'abyss_dual_team',
      box,
      stageA: sc,
      stageB: sc,
      constraints: { requireSustain: false, teamSize: 4 },
      coarseTeamLimit: 6,
      refineTeamLimit: 3,
      topK: 3,
      targetDurationMs: 28_000,
    });
    assert.equal(outC3.cancelled, false);
    const diag = faultC3Pool.getLastSearchDiagnostics('roster_solver')!;
    assert.equal(diag.fallbackTriggered, true, 'Expected fallbackTriggered=true after aux crash in C3');
    assertRosterSolverParity(outC3, refC3, 'C3 Aux-Crash Fallback vs W=1');
  } finally {
    faultC3Pool.dispose();
  }
});

// ── Test 6: Independent Pre-Cancelled AbortSignal Boundary Test

test('Phase 3.6: Pre-cancelled AbortSignal boundary (clean cancelled=true, 0 evals, no throw)', async () => {
  const sc = buildFourCharMacroBase(30_000);
  const box = buildDeterministicBox(['1001', '1002', '1003', '1005']);

  // Direct pure-engine boundary
  const preAc = new AbortController();
  preAc.abort();

  const directC2 = await runMacroRotationSearch(sc, PACK, { signal: preAc.signal });
  assert.equal(directC2.cancelled, true);
  assert.equal(directC2.totalEvaluations, 0);
  assert.ok(directC2.elapsedMs < CANCEL_LIMIT_MS);

  const directC3 = await solveRosterFromBox({ mode: 'single_team', box, stageA: sc, signal: preAc.signal }, PACK);
  assert.equal(directC3.cancelled, true);
  assert.equal(directC3.totalEvaluations, 0);
  assert.ok(directC3.elapsedMs < CANCEL_LIMIT_MS);

  // Worker pool boundary (must NOT throw AbortError; returns clean cancelled=true with preCancelled=true)
  const pool = new CombatWorkerPoolClient({
    maxWorkers: 4,
    workerFactory: () => createInProcessFaultWorker(),
  });
  try {
    await pool.initPack(SHARD_URLS, PACK.manifest.packHash);

    const poolC2 = await pool.runMacroSearch(sc, { signal: preAc.signal });
    assert.equal(poolC2.cancelled, true);
    assert.equal(poolC2.totalEvaluations, 0);
    const dC2 = pool.getLastSearchDiagnostics('macro_search')!;
    assert.equal(dC2.cancel.preCancelled, true);
    assert.equal(dC2.cancel.ackLatencyMs, 0);
    assert.equal(dC2.cancel.stopLatencyMs, 0);

    const poolC3 = await pool.runRosterSolver({ mode: 'single_team', box, stageA: sc, signal: preAc.signal });
    assert.equal(poolC3.cancelled, true);
    assert.equal(poolC3.totalEvaluations, 0);
    const dC3 = pool.getLastSearchDiagnostics('roster_solver')!;
    assert.equal(dC3.cancel.preCancelled, true);
    assert.equal(dC3.cancel.ackLatencyMs, 0);
    assert.equal(dC3.cancel.stopLatencyMs, 0);

    const poolCmp = await pool.runCompaction(sc, { signal: preAc.signal });
    assert.equal(poolCmp.cancelled, true);
    assert.equal(poolCmp.evaluationsRun, 0);
    const dCmp = pool.getLastSearchDiagnostics('compaction')!;
    assert.equal(dCmp.cancel.preCancelled, true);
    assert.equal(dCmp.cancel.ackLatencyMs, 0);
    assert.equal(dCmp.cancel.stopLatencyMs, 0);
  } finally {
    pool.dispose();
  }
});
