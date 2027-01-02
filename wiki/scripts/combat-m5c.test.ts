/**
 * Silver Palace Combat Simulator — M5c Automated Verification & Exit-Gate Suite
 *
 * Verifies every M5c hard exit criterion from Docs/CombatSimulatorM5Plan.md §3.3 & §4:
 * 1. Phase 1 Safe Cancel-Frame Compaction (`compactRotationTimings`):
 *    - Padded Munin `F45 -> F22` (`framesSaved === 23`).
 *    - Multi-character switch causality lock (`world` & `relative` anchors never cross
 *      preceding `switchCommands`), plus `compactIdleSwitches: true` safe pull-forward.
 *    - Buff-window damage-preservation guard (default `'preserve_damage'` retains buff
 *      alignment & annotates `preserved_for_buff_window`, while `'shortest_time'` allows
 *      earlier frames with damage trade-off).
 *    - Latency gate: 12–16 command rotation compacts in `< 150 ms`.
 * 2. Phase 2 Deterministic Beam Search (`optimizeRotationBeamSearch` + Worker Pool):
 *    - Single-carry continuation (`afterCommandId`), optional legal team switching
 *      (`allowSwitching: true`), and 3 objectives (`totalPopupDamage`, `dps`, `poiseEfficiency`).
 *    - Deterministic `CRIT_POLICY.ExpectedValue` default scoring.
 *    - 100% single-thread vs `W = 4` multi-worker pool parity (Mock Browser Pool + Real Node threads).
 *    - 4-ply Beam Search wall-clock latency `< 1,500 ms`.
 *    - `< 50 ms` cooperative `AbortSignal` cancellation.
 *    - Post-search Top-3 parallel Monte Carlo verification (`verifyTopCandidatesWithMonteCarlo`).
 * 3. Store, DSL, 12-Locale i18n & Isolation Gates:
 *    - Non-destructive `previewOptimizerCandidate` (zero main-axis pollution) -> A/B diff.
 *    - Atomic single-step `applyOptimizerScenario` -> single `undo()` restores 100% exact fingerprint.
 *    - Lossless DSL round-trip on optimized rotation.
 *    - 12-locale M5c strings: zero bare keys, exact placeholder parity, strict sanitization.
 *    - `WikiOutput/combat/` `packHash` unchanged; `optimizer.ts` graduated into `index.ts`;
 *      `p7-enemy-ai.ts` & `p7-spatial.ts` strictly isolated outside `index.ts`.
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
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  buildPresetScenario,
  compactRotationTimings,
  createCombatWorkerMessageHandler,
  dslCatalogFromEntityCatalog,
  extractOptimizerSkillPalette,
  materializeCandidateScenario,
  optimizeRotationBeamSearch,
  parseDslToScenario,
  runMonteCarloSimulation,
  runSimulation,
  scenarioToDsl,
  type CharacterCombatShard,
  type CombatScenario,
  type CombatShardUrlMap,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import {
  CombatWorkerPoolClient,
  type WorkerLike,
} from '../src/components/combat-sim/worker-client.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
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
const CATALOG = buildCombatSimEntityCatalog();
const DSL_CATALOG = dslCatalogFromEntityCatalog(CATALOG);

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

function createMockBrowserWorker(options?: { readonly sliceDelayMs?: number }): WorkerLike {
  const msgListeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  let terminated = false;

  const fetchJson = async <T,>(url: string): Promise<T> => {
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
    postMessage: (msg) => {
      if (terminated) return;
      queueMicrotask(() => {
        if (terminated) return;
        for (const fn of msgListeners) fn({ data: msg });
      });
    },
    scheduleYield: (fn) => {
      setTimeout(() => {
        if (!terminated) fn();
      }, options?.sliceDelayMs ?? 0);
    },
  });

  return {
    addEventListener(type, listener) {
      if (type === 'message') {
        msgListeners.push(listener as (ev: { data: WorkerResponse }) => void);
      }
    },
    postMessage(rawReq) {
      if (terminated) return;
      queueMicrotask(() => {
        if (!terminated) runtime.handleMessage(rawReq as WorkerRequest);
      });
    },
    terminate() {
      terminated = true;
    },
  };
}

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
        if (transfer && transfer.length > 0) parentPort.postMessage(msg, transfer);
        else parentPort.postMessage(msg);
      },
    });

    parentPort.on('message', (req) => runtime.handleMessage(req));
  `;

  const nw = new NodeWorker(workerSource, {
    eval: true,
    workerData: { combatDir },
    execArgv: [],
  });

  return {
    postMessage(message, transfer) {
      if (transfer && transfer.length > 0) {
        nw.postMessage(message, transfer as unknown as ArrayBuffer[]);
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
        nw.on('error', (err) => {
          (listener as (ev: { message?: string }) => void)({ message: err.message });
        });
      }
    },
    terminate() {
      void nw.terminate();
    },
  };
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!predicate()) {
    if (performance.now() > deadline) {
      throw new Error('Timed out waiting for condition');
    }
    await new Promise((r) => setTimeout(r, 8));
  }
}

// ── Test 1: Phase 1 Safe Compaction (F45->F22, Switch Lock, Buff Guard, <150ms)

test('M5c Phase 1 Compaction: F45->F22, switch causality lock, buff-window damage guard & <150ms gate', () => {
  // 1a. Padded Munin F45 -> F22
  const muninBase = buildPresetScenario('munin-na1-na2-f22', PACK);
  const paddedMunin: CombatScenario = {
    ...muninBase,
    commands: muninBase.commands.map((c, idx) =>
      idx === 1 && c.anchor.type === 'relative'
        ? { ...c, anchor: { ...c.anchor, localFrame: 45 } }
        : c,
    ),
  };
  const compMunin = compactRotationTimings(paddedMunin, PACK);
  assert.equal(compMunin.mode, 'preserve_damage');
  assert.equal(compMunin.totalFramesSaved, 23);
  const na2Step = compMunin.steps.find((st) => st.commandId === 'na2');
  assert.ok(na2Step);
  assert.equal(na2Step.reason, 'compacted');
  assert.deepEqual(na2Step.optimizedAnchor, { type: 'relative', afterCmdId: 'na1', localFrame: 22 });
  assert.ok(compMunin.optimizedDamage >= compMunin.baselineDamage);

  // 1b. Switch causality lock (commands NEVER move earlier than their preceding switchCommand)
  const duoBase = buildPresetScenario('gratia-munin-30001', PACK);
  const paddedDuo: CombatScenario = {
    ...duoBase,
    durationMs: 4500,
    switchCommands: [{ timeMs: 600, toCharacterId: '1001' }],
    commands: [
      { ...duoBase.commands[0]!, anchor: { type: 'world', timeMs: 0 } },
      { ...duoBase.commands[1]!, anchor: { type: 'world', timeMs: 1100 } },
      {
        ...duoBase.commands[2]!,
        anchor: { type: 'relative', afterCmdId: duoBase.commands[1]!.id, localFrame: 48 },
      },
    ],
  };
  const compFixedSw = compactRotationTimings(paddedDuo, PACK, {
    compactIdleSwitches: false,
    mode: 'preserve_damage',
  });
  assert.equal(compFixedSw.scenario.switchCommands?.[0]?.timeMs, 600);
  const munin1After = compFixedSw.scenario.commands[1]!;
  assert.equal(munin1After.anchor.type, 'world');
  if (munin1After.anchor.type === 'world') {
    assert.ok(
      munin1After.anchor.timeMs >= 600,
      `Command after switch@600ms must never cross switch, got ${munin1After.anchor.timeMs}ms`,
    );
    assert.ok(munin1After.anchor.timeMs < 1100, 'Expected munin_na1 to compact toward switch@600ms');
  }
  const verifyFixedRes = runSimulation(compFixedSw.scenario, PACK);
  assert.equal(verifyFixedRes.metrics.rejectedCommands, 0);
  assert.equal(verifyFixedRes.metrics.rejectedSwitches ?? 0, 0);
  assert.ok((verifyFixedRes.commandOutcomes[munin1After.id]?.worldMs ?? 0) >= 600);

  // Also verify compactIdleSwitches: true pulls an idle switch earlier legally without crossing
  const paddedIdleSw: CombatScenario = {
    ...paddedDuo,
    switchCommands: [{ timeMs: 1000, toCharacterId: '1001' }],
    commands: [
      { ...duoBase.commands[0]!, anchor: { type: 'world', timeMs: 0 } },
      { ...duoBase.commands[1]!, anchor: { type: 'world', timeMs: 1200 } },
      {
        ...duoBase.commands[2]!,
        anchor: { type: 'relative', afterCmdId: duoBase.commands[1]!.id, localFrame: 40 },
      },
    ],
  };
  const compPulledSw = compactRotationTimings(paddedIdleSw, PACK, {
    compactIdleSwitches: true,
    mode: 'preserve_damage',
  });
  assert.ok(compPulledSw.switchesCompacted >= 1, 'Expected idle switch to pull earlier');
  const pulledSwMs = compPulledSw.scenario.switchCommands![0]!.timeMs;
  assert.ok(pulledSwMs < 1000, `Expected pulled switch < 1000ms, got ${pulledSwMs}ms`);
  const verifyPulled = runSimulation(compPulledSw.scenario, PACK);
  assert.equal(verifyPulled.metrics.rejectedCommands, 0);
  assert.equal(verifyPulled.metrics.rejectedSwitches ?? 0, 0);
  assert.ok(
    (verifyPulled.commandOutcomes[compPulledSw.scenario.commands[1]!.id]?.worldMs ?? 0) >= pulledSwMs,
    'Command must still stay >= pulled switch timestamp',
  );

  // 1c. Teammate Buff-window damage-preservation guard vs shortest_time mode:
  // Gratia (1502) casts 15022011 at 0ms, switches coaxially to Munin (1001) at 500ms, and finishes
  // off-field at 1000ms materializing Team Shield -> triggering ShieldApplied (510142) Team +10% ATK.
  // Munin (1001) casts 10011011 at 1300ms (after the teammate buff lands); pulling earlier to 500ms
  // is legally accepted after the switch, but misses the teammate ATK buff!
  const gratiaBuffBase = buildPresetScenario('gratia-munin-30001', PACK);
  const buffWindowScenario: CombatScenario = {
    ...gratiaBuffBase,
    durationMs: 4500,
    enemy: { ...gratiaBuffBase.enemy, enableAutoAttacks: false },
    enemyScript: [],
    roster: [
      { ...gratiaBuffBase.roster[0]!, affixIds: ['510142'] },
      { ...gratiaBuffBase.roster[1]! },
    ],
    switchCommands: [{ timeMs: 500, toCharacterId: '1001' }],
    commands: [
      { ...gratiaBuffBase.commands[0]!, anchor: { type: 'world', timeMs: 0 } },
      {
        id: 'munin_burst_after_teammate_buff',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 1300 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const compPreserved = compactRotationTimings(buffWindowScenario, PACK, {
    mode: 'preserve_damage',
  });
  const compShortest = compactRotationTimings(buffWindowScenario, PACK, {
    mode: 'shortest_time',
  });
  const guardStep = compPreserved.steps.find(
    (st) => st.commandId === 'munin_burst_after_teammate_buff',
  );
  assert.ok(guardStep, 'Expected step diagnosis for munin_burst_after_teammate_buff');
  assert.equal(
    guardStep.damageGuardTriggered,
    true,
    'Default preserve_damage mode must detect earlier accepted frames that lose teammate buff stacks',
  );
  assert.ok(
    compPreserved.optimizedDamage >= compPreserved.baselineDamage,
    `preserve_damage must not regress damage (${compPreserved.optimizedDamage} < ${compPreserved.baselineDamage})`,
  );
  assert.ok(
    compPreserved.preservedByDamageGuardCount >= 1,
    'Expected preservedByDamageGuardCount >= 1',
  );
  assert.ok(
    compShortest.optimizedFinishMs < compPreserved.optimizedFinishMs,
    `shortest_time (${compShortest.optimizedFinishMs}ms) should move earlier than preserve_damage (${compPreserved.optimizedFinishMs}ms)`,
  );
  assert.ok(
    compShortest.optimizedDamage < compPreserved.optimizedDamage,
    `shortest_time (${compShortest.optimizedDamage}) should reflect the buff-window damage drop vs preserve_damage (${compPreserved.optimizedDamage})`,
  );
  // If already placed at the exact buff-guard boundary, step reason MUST be `preserved_for_buff_window`
  const atBoundary = compactRotationTimings(compPreserved.scenario, PACK, {
    mode: 'preserve_damage',
  });
  const boundaryStep = atBoundary.steps.find(
    (st) => st.commandId === 'munin_burst_after_teammate_buff',
  );
  assert.ok(boundaryStep);
  assert.equal(boundaryStep.framesSaved, 0);
  assert.equal(boundaryStep.reason, 'preserved_for_buff_window');

  // 1d. Honest Latency Gate: 15-command (15/15 accepted, 14 compacted steps) rotation < 150 ms
  const chain15: CombatScenario['commands'][number][] = [];
  const muninCycle = ['10011011', '10011021', '10011031'] as const;
  for (let i = 0; i < 15; i++) {
    chain15.push({
      id: `m_${i}`,
      characterId: '1001',
      skillId: muninCycle[i % 3]!,
      anchor:
        i === 0
          ? { type: 'world', timeMs: 0 }
          : i % 3 === 0
            ? { type: 'world', timeMs: Math.floor(i / 3) * 4600 }
            : { type: 'relative', afterCmdId: `m_${i - 1}`, localFrame: 45 },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
  }
  const benchSc: CombatScenario = {
    ...muninBase,
    enemy: { ...muninBase.enemy, enemyId: 'custom_dummy', enableAutoAttacks: false },
    durationMs: 25_000,
    commands: chain15,
  };
  const benchBase = runSimulation(benchSc, PACK);
  assert.equal(benchBase.metrics.acceptedCommands, 15, 'All 15 benchmark commands must be accepted');
  // Warm up JIT once, then time compaction
  compactRotationTimings(benchSc, PACK);
  const t0 = performance.now();
  const benchRes = compactRotationTimings(benchSc, PACK);
  const compMs = performance.now() - t0;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const compLimitMs = 150 * ciScale;
  console.log(
    `[M5c Phase 1 Gate] 15/15-cmd compaction: ${compMs.toFixed(1)} ms (< ${compLimitMs} ms) | steps=${benchRes.steps.length} | saved=${benchRes.totalFramesSaved}f | evals=${benchRes.evaluationsRun}`,
  );
  assert.equal(benchRes.steps.length, 14);
  assert.ok(benchRes.totalFramesSaved > 100);
  assert.ok(compMs < compLimitMs, `Expected 15-cmd compaction < ${compLimitMs} ms, got ${compMs.toFixed(1)} ms`);
});

// ── Test 2: Phase 2 Beam Search (Continuation, Switching, 3 Objectives, Parity, Abort, Top-3 MC)

test('M5c Phase 2 Beam Search: continuation, legal switching, 3 objectives, W=4 parity, <50ms abort & Top-3 MC', async () => {
  const duoBase = buildPresetScenario('gratia-munin-30001', PACK);
  const searchBase: CombatScenario = {
    ...duoBase,
    durationMs: 6_000,
    rngMode: RNG_MODE.SingleSeed,
    critPolicy: CRIT_POLICY.Roll,
    commands: [{ ...duoBase.commands[0]!, anchor: { type: 'world', timeMs: 0 } }],
    switchCommands: [],
  };

  // 2a. Single-carry continuation (`afterCommandId`) with ExpectedValue default scoring
  const contRes = await optimizeRotationBeamSearch(searchBase, PACK, {
    depth: 3,
    beamWidth: 4,
    afterCommandId: searchBase.commands[0]!.id,
    allowSwitching: false,
    objective: 'totalPopupDamage',
  });
  assert.equal(contRes.evalCritPolicy, CRIT_POLICY.ExpectedValue);
  assert.equal(contRes.pliesCompleted, 3);
  assert.equal(contRes.best.commands.length, 4);
  assert.equal(contRes.best.commands[0]!.id, searchBase.commands[0]!.id);
  assert.equal(contRes.best.switchCommands.length, 0);
  assert.equal(contRes.best.rejectedCommands, 0);
  assert.ok(contRes.best.totalPopupDamage > 0);

  // 2b. Optional team switching (`allowSwitching: true`) + 4-ply < 1.5s latency gate
  const switchSingle = await optimizeRotationBeamSearch(searchBase, PACK, {
    depth: 4,
    beamWidth: 6,
    afterCommandId: null,
    allowSwitching: true,
    objective: 'totalPopupDamage',
  });
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const beamLimitMs = 1500 * ciScale;
  console.log(
    `[M5c Phase 2 Gate] 4-ply Beam (allowSwitch): ${switchSingle.elapsedMs.toFixed(1)} ms (< ${beamLimitMs} ms) | evals=${switchSingle.totalEvaluations} | dmg=${switchSingle.best.totalPopupDamage} | switches=${switchSingle.best.switchCommands.length}`,
  );
  assert.ok(
    switchSingle.elapsedMs < beamLimitMs,
    `Expected 4-ply Beam Search < ${beamLimitMs} ms, got ${switchSingle.elapsedMs.toFixed(1)} ms`,
  );
  assert.equal(switchSingle.best.rejectedCommands, 0);
  assert.equal(switchSingle.best.rejectedSwitches ?? 0, 0);
  assert.ok(
    switchSingle.best.switchCommands.length >= 1,
    'Expected allowSwitching=true to auto-insert at least 1 legal switchCommand',
  );
  const usedChars = new Set(switchSingle.best.commands.map((c) => c.characterId));
  assert.ok(usedChars.size >= 2, 'Expected switched rotation to utilize >= 2 roster characters');

  // Verify the materialized scenario genuinely runs with 0 rejected commands/switches!
  const matSw = materializeCandidateScenario(searchBase, switchSingle.best);
  assert.equal(matSw.rngMode, searchBase.rngMode, 'Materialized scenario preserves user rngMode');
  const matRun = runSimulation(matSw, PACK);
  assert.equal(matRun.metrics.rejectedCommands, 0);
  assert.equal(matRun.metrics.rejectedSwitches ?? 0, 0);

  // 2c. Three optimization objectives (`totalPopupDamage`, `dps`, `poiseEfficiency`)
  const dpsRes = await optimizeRotationBeamSearch(searchBase, PACK, {
    depth: 3,
    beamWidth: 4,
    afterCommandId: null,
    allowSwitching: false,
    objective: 'dps',
  });
  const poiseRes = await optimizeRotationBeamSearch(searchBase, PACK, {
    depth: 3,
    beamWidth: 4,
    afterCommandId: null,
    allowSwitching: false,
    objective: 'poiseEfficiency',
  });
  assert.equal(dpsRes.objective, 'dps');
  assert.ok((dpsRes.best.effectiveDps ?? 0) > 0);
  assert.equal(poiseRes.objective, 'poiseEfficiency');
  assert.ok((poiseRes.best.poiseEfficiency ?? 0) > 0);
  assert.ok((poiseRes.best.totalStunAdded ?? 0) > 0);

  // 2d. Single-thread vs Real W=4 Multi-Worker Pool 100% equivalence
  const pool4 = new CombatWorkerPoolClient({
    maxWorkers: 4,
    evalBatchParallelThreshold: 8,
    mcParallelThreshold: 50,
    workerFactory: () => createRealNodeWorkerLike(COMBAT_DIR),
  });
  try {
    await pool4.initPack(SHARD_URLS, PACK.manifest.packHash);
    const pal = extractOptimizerSkillPalette(searchBase, PACK, { onlyDefaultSelected: false });
    const enabledKeys = pal.filter((p) => p.defaultSelected).map((p) => p.key);

    const parallelSw = await pool4.runBeamSearch(searchBase, {
      depth: 4,
      beamWidth: 6,
      afterCommandId: null,
      allowSwitching: true,
      objective: 'totalPopupDamage',
    });
    assert.equal(parallelSw.totalEvaluations, switchSingle.totalEvaluations);
    assert.equal(parallelSw.best.score, switchSingle.best.score);
    assert.equal(parallelSw.best.totalPopupDamage, switchSingle.best.totalPopupDamage);
    assert.deepEqual(parallelSw.best.commands, switchSingle.best.commands);
    assert.deepEqual(parallelSw.best.switchCommands, switchSingle.best.switchCommands);
    assert.equal(parallelSw.topK.length, switchSingle.topK.length);
    for (let k = 0; k < switchSingle.topK.length; k++) {
      assert.equal(parallelSw.topK[k]!.score, switchSingle.topK[k]!.score);
      assert.deepEqual(parallelSw.topK[k]!.commands, switchSingle.topK[k]!.commands);
    }

    // Also verify palette extraction matches direct call
    const workerPal = await pool4.getOptimizerPalette(searchBase, { onlyDefaultSelected: false });
    assert.deepEqual(
      workerPal.filter((p) => p.defaultSelected).map((p) => p.key),
      enabledKeys,
    );

    // 2f. Post-Search Top-3 Parallel MC Verification
    const mcVerified = await pool4.verifyTopCandidatesWithMonteCarlo(searchBase, parallelSw.topK, {
      topN: 3,
      iterations: 200,
    });
    assert.equal(mcVerified.length, Math.min(3, parallelSw.topK.length));
    const ranks = mcVerified.map((e) => e.mcRank).sort((a, b) => a - b);
    assert.deepEqual(ranks, [1, 2, 3].slice(0, mcVerified.length));
    for (const entry of mcVerified) {
      assert.equal(entry.mcSummary.iterations, 200);
      assert.ok(entry.mcSummary.p5Damage <= entry.mcSummary.medianDamage);
      assert.ok(entry.mcSummary.medianDamage <= entry.mcSummary.p95Damage);
      // Bit-identical to single-thread MC
      const candSc: CombatScenario = {
        ...materializeCandidateScenario(searchBase, parallelSw.topK[entry.candidateIndex]!),
        rngMode: RNG_MODE.MonteCarlo1000,
        critPolicy: CRIT_POLICY.Roll,
      };
      const refMc = runMonteCarloSimulation(candSc, PACK, 200);
      assert.equal(entry.mcSummary.meanDamage, refMc.meanDamage);
      assert.equal(entry.mcSummary.p95Damage, refMc.p95Damage);
    }
  } finally {
    pool4.dispose();
  }

  // 2e. Cooperative < 50 ms Abort Gate
  {
    const mockPool = new CombatWorkerPoolClient({
      maxWorkers: 4,
      evalBatchParallelThreshold: 8,
      workerFactory: () => createMockBrowserWorker({ sliceDelayMs: 4 }),
    });
    try {
      await mockPool.initPack(SHARD_URLS, PACK.manifest.packHash);
      const ac = new AbortController();
      let abortFiredAt = 0;
      const abortedRes = await mockPool.runBeamSearch(searchBase, {
        depth: 6,
        beamWidth: 8,
        afterCommandId: null,
        allowSwitching: true,
        objective: 'totalPopupDamage',
        signal: ac.signal,
        onProgress: (prog) => {
          if (!ac.signal.aborted && prog.completedInPly > 0) {
            abortFiredAt = performance.now();
            ac.abort();
          }
        },
      });
      const abortLatencyMs = abortFiredAt > 0 ? performance.now() - abortFiredAt : 0;
      const abortLimitMs = 50 * ciScale;
      console.log(`[M5c Abort Gate] Beam Search abort latency: ${abortLatencyMs.toFixed(1)} ms (< ${abortLimitMs} ms)`);
      assert.equal(abortedRes.cancelled, true, 'Aborted Beam Search must set cancelled=true');
      assert.ok(
        abortLatencyMs < abortLimitMs,
        `Expected abort response < ${abortLimitMs} ms, got ${abortLatencyMs.toFixed(1)} ms`,
      );
    } finally {
      mockPool.dispose();
    }
  }
});

// ── Test 3: Store A/B Preview Isolation, Atomic Single-Step Undo, DSL Round-Trip & i18n

test('M5c Store, DSL & Hygiene: zero-pollution A/B preview, atomic Undo, lossless DSL, 12-locale & isolation', async () => {
  const store = createCombatWorkbenchStore({
    poolClientFactory: (onStatusChange) =>
      new CombatWorkerPoolClient({
        maxWorkers: 2,
        evalBatchParallelThreshold: 8,
        onStatusChange,
        workerFactory: () => createMockBrowserWorker(),
      }),
  });

  try {
    await store.init(SHARD_URLS, CATALOG);
    await waitForCondition(() => store.scenario.value !== null && store.runResult.value !== null);

    // Pad command #2 to F45 on default Munin preset
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c, idx) =>
        idx === 1 && c.anchor.type === 'relative'
          ? { ...c, anchor: { ...c.anchor, localFrame: 45 } }
          : c,
      ),
    }));
    await waitForCondition(
      () =>
        !store.computing.value &&
        store.scenario.value?.commands[1]?.anchor.type === 'relative' &&
        store.scenario.value.commands[1].anchor.localFrame === 45 &&
        store.runResult.value !== null,
    );

    const paddedScenario = store.scenario.value!;
    const paddedFp = runSimulation(paddedScenario, PACK).fingerprint;
    const pastLenBefore = store.past.value.length;

    // 1. Run compaction via Worker RPC -> main scenario remains untouched!
    const compRes = await store.runOneClickCompaction('preserve_damage');
    assert.ok(compRes !== null);
    assert.equal(compRes.totalFramesSaved, 23);
    assert.equal(store.scenario.value, paddedScenario, 'Compaction must not mutate main scenario');
    assert.equal(store.past.value.length, pastLenBefore);

    // 2. Preview in A/B compare -> ZERO pollution of main scenario or Undo stack!
    store.previewOptimizerCandidate(compRes.scenario, 'Compaction Preview');
    await waitForCondition(
      () => !store.computing.value && store.runResult.value?.abComparison !== null,
    );
    assert.equal(store.scenario.value, paddedScenario, 'A/B preview must NOT mutate main scenario');
    assert.equal(store.past.value.length, pastLenBefore, 'A/B preview must NOT push Undo snapshot');
    assert.equal(store.abMode.value, 'preview');
    assert.equal(store.activeAnalyticsTab.value, 'diff');
    assert.ok(store.runResult.value?.abComparison !== null);

    // 3. Apply atomically -> 1 Undo snapshot, Canvas/DSL/Scenario updated cleanly
    store.applyOptimizerScenario(compRes.scenario);
    await waitForCondition(
      () =>
        !store.computing.value &&
        store.scenario.value !== paddedScenario &&
        store.abMode.value === 'off',
    );
    assert.equal(store.past.value.length, pastLenBefore + 1, 'Apply must record exactly 1 atomic Undo snapshot');
    assert.equal(store.previewScenario.value, null);
    const appliedSc = store.scenario.value!;
    assert.equal(
      appliedSc.commands[1]?.anchor.type === 'relative' ? appliedSc.commands[1].anchor.localFrame : -1,
      22,
    );

    // 4. Lossless DSL round-trip on applied optimized rotation
    const marked = { ...appliedSc, commands: appliedSc.commands.map(c => ({ ...c, critHits: '01-' })) };
    const markedDsl = scenarioToDsl(marked, DSL_CATALOG);
    assert.equal(parseDslToScenario(markedDsl, appliedSc, DSL_CATALOG).scenario.commands[0]?.critHits, '01-');
    const dslText = scenarioToDsl(appliedSc, DSL_CATALOG);
    const parsed = parseDslToScenario(dslText, appliedSc, DSL_CATALOG);
    assert.equal(parsed.ok, true, `DSL parse failed: ${JSON.stringify(parsed.diagnostics)}`);
    assert.equal(
      runSimulation(parsed.scenario, PACK).fingerprint,
      runSimulation(appliedSc, PACK).fingerprint,
      'Optimized rotation DSL round-trip must preserve 100% identical trace fingerprint',
    );

    // 5. Single undo() restores 100% identical scenario and trace fingerprint
    store.undo();
    await waitForCondition(() => !store.computing.value && store.scenario.value === paddedScenario);
    assert.equal(store.past.value.length, pastLenBefore);
    assert.equal(
      runSimulation(store.scenario.value!, PACK).fingerprint,
      paddedFp,
      'Single undo() must restore exact pre-apply trace fingerprint',
    );

    const pending = store.runOneClickCompaction('preserve_damage');
    store.updateScenario(prev => ({ ...prev, seed: prev.seed + 1 }));
    const edited = store.scenario.value;
    assert.equal(await pending, null);
    store.previewOptimizerCandidate(compRes.scenario);
    store.applyOptimizerScenario(compRes.scenario);
    assert.equal(store.previewScenario.value, null);
    assert.equal(store.scenario.value, edited);
  } finally {
    store.dispose();
  }

  // 6. 12-Locale M5c i18n zero-bare-key, placeholder parity & strict sanitization checks
  const m5cKeys = [
    'panelTabOptimizer',
    'optCompactBtn',
    'optCompactRunning',
    'optCompactNeedMoreCmds',
    'optCompactDoneToast',
    'optCompactPreservedToast',
    'optCompactNoChangeToast',
    'optCompactBannerTitle',
    'optCompactModePreserve',
    'optCompactModeShortest',
    'optCompactIdleSwitches',
    'optCompactSummaryFmt',
    'optCompactGuardBadgeFmt',
    'optCompactSwitchBadgeFmt',
    'optStepColCmd',
    'optStepColChange',
    'optStepColSaved',
    'optStepColStatus',
    'optStepReasonCompacted',
    'optStepReasonOptimal',
    'optStepReasonBuffGuard',
    'optStepReasonSwitchLock',
    'optHeadingPhase1',
    'optHeadingPhase2',
    'optStartModeLabel',
    'optStartSelected',
    'optStartBlank',
    'optAnchorInfoSelectedFmt',
    'optAnchorInfoEndFmt',
    'optAnchorInfoBlank',
    'optDepthLabel',
    'optBeamWidthLabel',
    'optObjectiveLabel',
    'optObjDamage',
    'optObjDps',
    'optObjPoise',
    'optAllowSwitchLabel',
    'optAllowSwitchNeedTwo',
    'optSkillPoolSummaryFmt',
    'optSkillSelectCore',
    'optSkillSelectAll',
    'optStartSearchBtn',
    'optStopBtn',
    'optProgressFmt',
    'optResultMetaFmt',
    'optCancelledBadge',
    'optBudgetBadge',
    'optCancelledToast',
    'optAppliedToast',
    'optPreviewLabel',
    'optPreviewBannerFmt',
    'optPreviewExitBtn',
    'optBtnPreviewAb',
    'optBtnApply',
    'optBtnDismiss',
    'optCandRankFmt',
    'optCandSwitchesFmt',
    'optCandEffDps',
    'optCandFinishMs',
    'optCandPoise',
    'optMcVerifyHeading',
    'optMcVerifyBtn',
    'optMcVerify200',
    'optMcVerify1000',
    'optMcVerifyRunningFmt',
    'optMcBadgeFmt',
    'optMcRankShiftBadge',
    'optEmptyCandidates',
  ] as const;

  const extractPlaceholders = (str: string): string =>
    Array.from(str.matchAll(/\{(\w+)\}/g))
      .map((m) => m[1])
      .sort()
      .join(',');
  const forbiddenLeakRe = /0x[0-9a-f]{4,}|sub_[0-9a-f]+|dword_|DT_|Pyscripts|\.cpp|\.py|\bIDA\b/i;

  for (const loc of LOCALES) {
    const pack = COMBAT_SIM_STRINGS[loc];
    for (const key of m5cKeys) {
      const val = pack[key];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${loc}.${key}`);
      assert.notEqual(val, key, `Bare key ${loc}.${key}`);
      assert.equal(
        extractPlaceholders(val),
        extractPlaceholders(COMBAT_SIM_STRINGS.zh[key]),
        `Placeholder mismatch on ${loc}.${key}`,
      );
      assert.equal(
        forbiddenLeakRe.test(val),
        false,
        `Sanitization leak in ${loc}.${key}: "${val}"`,
      );
    }
  }

  // 7. Static pack integrity & module graduation/isolation hygiene
  assert.equal(PACK.manifest.packHash, EXPECTED_COMBAT_PACK_HASH);
  const indexSrc = readFileSync(path.join(WIKI_DIR, 'src', 'combat', 'index.ts'), 'utf-8');
  assert.equal(indexSrc.includes('./optimizer.ts'), true, 'optimizer.ts must be exported by index.ts');
  assert.equal(indexSrc.includes('p7-enemy-ai'), false, 'p7-enemy-ai must stay isolated');
  assert.equal(indexSrc.includes('p7-spatial'), false, 'p7-spatial must stay isolated');
});
