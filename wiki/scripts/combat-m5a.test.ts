/**
 * M5a Verification & Exit-Gate Test Suite:
 * 1. Bit-Identity Parity:
 *    - Zero-allocation 32-bit SplitMix64 matches reference BigInt SplitMix64 across 2,000 draws.
 *    - All 33 presets match v1.3 golden fingerprints, popup damages, and hit counts (trace & traceless).
 *    - 60s 4-char 100-cmd stress trace & MC-200 quantiles match v1.3 baseline bit-for-bit.
 * 2. V8 All-GC Heap Allocation & Throughput Gates:
 *    - V8 HeapProfiler (major + minor GC) on 60s 4-char stress precomputed MC < 2.5 MB/run (baseline 13.51 MB/run).
 *    - Single-thread 60s 4-char Trace recompute P95 < 30 ms (baseline 47.9 ms).
 *    - Single-thread 60s 4-char MC throughput < 5.5 ms/run (equiv. N=1,000 < 5,500 ms; baseline 13,410 ms).
 * 3. P7.1 sub_A25C790 Mainline Backport (contracts.ts + enemy.ts):
 *    - Byte 5 (bOutsideFOVForbidden, ignore key 6), Byte 6 (bCheckNumOfAliveAI per-type + global dword_EC36484, ignore key 7),
 *      soft weight deltas gated strictly on bytes 0..4, ignoreSkillLoadState, and legacy P4 token aliases.
 * 4. Static Shard Integrity & Isolation Hygiene:
 *    - WikiOutput/combat/ packHash unchanged from v1.3 baseline; p7-enemy-ai & p7-spatial isolated from index.ts.
 *
 * Clean-environment safe: depends ONLY on WikiOutput/combat/ shards and self-contained fixtures.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLOCK_MODE } from '../src/combat/clocks.ts';
import {
  CONTACT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  type CharacterCombatShard,
  type CombatScenario,
  type EnemyCombatShard,
  type EnemyReleaseRuleDef,
  type LoadedCombatPack,
} from '../src/combat/contracts.ts';
import { CRIT_POLICY } from '../src/combat/damage.ts';
import { evaluateEnemyReleaseRule } from '../src/combat/enemy.ts';
import { SplitMix64 } from '../src/combat/math.ts';
import { buildPrecomputedSimOptions } from '../src/combat/p7-optimizer.ts';
import { buildPresetScenario, COMBAT_PRESET_LIST } from '../src/combat/presets.ts';
import { runMonteCarloSimulation, runSimulation } from '../src/combat/runtime.ts';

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

const GOLDEN_33_PRESETS: Readonly<Record<string, { readonly fp: string; readonly popup: number; readonly hits: number }>> = {
  'munin-na1-na2-f22': { fp: '8be7b09172c56830', popup: 200, hits: 4 },
  'munin-na1-na2-f21-reject': { fp: '9ae3b3e970af5c1c', popup: 54, hits: 1 },
  'munin-synth-1568': { fp: '455788b81cf8a14b', popup: 166, hits: 1 },
  'munin-c3-510013': { fp: '373e5f2bc4f68f04', popup: 58310, hits: 24 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'munin-strafe-10014002': { fp: '9307cc6c1ce73879', popup: 6166, hits: 12 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'gratia-munin-30001': { fp: '99e4b682e2a509f2', popup: 827, hits: 4 }, // Fourth-review P1 B01/B08: Gratia E Depot 999 CD + stagger node
  'gratia-c4-parry-30001': { fp: '7ff8efdcff2bb7cf', popup: 279, hits: 1 },
  'enemy-30001-counter': { fp: '68da3b61b713e9dc', popup: 0, hits: 0 },
  'm3a-full-squad-4char': { fp: '448bca150ebac756', popup: 3740, hits: 14 }, // Fourth-review P1 B01/B08: Gratia/Lorin E CDs + stagger nodes
  'm3a-hugin-strafe': { fp: '56056acc05d6431d', popup: 42843, hits: 20 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm3a-firtho-bleed': { fp: '4168d069c5d51b6f', popup: 1851, hits: 1 }, // Fourth-review P1 B08: stagger node
  'm3a-lorin-strafe-dodge': { fp: '72fe4ed55173cdbe', popup: 0, hits: 0 },
  'm3a-gucia-depot-transfer': { fp: '372131307de16bff', popup: 23, hits: 1 },
  'm3a-kaboom-focus': { fp: 'b13ce17df8cf0735', popup: 2540, hits: 16 }, // Fourth-review P1 B08: stagger nodes
  'm3b-alf-shotgun': { fp: 'ded7b07e71990b35', popup: 336, hits: 7 },
  'm3b-argos-enhanced-e': { fp: '8523534182d19167', popup: 274, hits: 17 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm3b-bentham-enforcers': { fp: '475abd2cdcc43ece', popup: 5285, hits: 114 }, // Fourth-review P1 B01/B08: Ult Depot 99 CD + stagger nodes
  'm3b-skink-darts': { fp: '700986e44ceb2c3a', popup: 592, hits: 9 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm3b-susan-traction': { fp: 'ca26b16a2731017f', popup: 275, hits: 3 }, // Fourth-review P1 B01/B08: Ult Depot 99 CD + stagger node
  'm3b-rex-hounds': { fp: '664e26f6805be11c', popup: 2289, hits: 16 }, // Fourth-review P1 B01/B08: Ult Depot 99 CD + stagger node
  'm3b-multitarget-aoe': { fp: '4b4a65c4941b2e29', popup: 3547, hits: 106 }, // Fourth-review P1 B01/B08: Ult Depot 99 CD + stagger nodes
  'm3c-mixed-resonance-r05': { fp: '512687a15de48cb4', popup: 289240, hits: 66 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm3c-boss-rex-clash': { fp: '09fdb743774f955b', popup: 369, hits: 1 }, // Fourth-review P1 B08: Rex move 7100103 (per-hit 3686 parryStunAdd=0.5, parryBleedAdd=0.5)
  'm3c-boss-scorpion-poise': { fp: 'a43b506941103082', popup: 660, hits: 3 },
  'm3c-reactor-synergy': { fp: '7804cd258eb453ee', popup: 3869, hits: 9 }, // Fourth-review P0 A02: explicit initialReactorEnergy=100
  'm4a-grimm-1005': { fp: 'df82810feb0248e0', popup: 18441, hits: 19 }, // Fourth-review P0 A02: explicit initialPermanentLiquid=100
  'm4a-cordelia-1011': { fp: '307b525508afc158', popup: 3289, hits: 24 },
  'm4a-morgane-1507': { fp: '9cc5bc70396c0bc0', popup: 3632, hits: 60 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm4a-tinsley-1509': { fp: 'e8024cc4284368bc', popup: 51594, hits: 18 }, // Fourth-review P1 B01/B02: Ult Depot 99 CD + SKILL_RECOVER_ENERGY_MISSING warning
  'm4b-feys-1014': { fp: '38455728a0553333', popup: 2585, hits: 31 }, // Fourth-review P1 B01: Ult Depot 99 CD
  'm4b-redrose-1504': { fp: 'e0fb1ea6a9fc9dd3', popup: 36361, hits: 35 }, // 3bc45c0 EnemyWeakExtend + capMs detail
  'm4c-ashley-1501': { fp: '54a4066245eeceed', popup: 73754, hits: 34 }, // Fourth-review P1 B01: Ult Depot 99 CD
  'm4c-cynthia-1505': { fp: '4ba6a759bd0cb15c', popup: 29888, hits: 31 }, // Fourth-review P1 B01/B03: Ult Depot 99 CD + bonus 918/916 Silver gauge early proc #1
};

function buildStress60sScenario(): CombatScenario {
  const cmds: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  const rotation: readonly { readonly cid: string; readonly sid: string; readonly trig?: 'Hold' | 'Pressed' | 'Released' }[] = [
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
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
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

function refBigIntSplitMix64(seed: bigint | number) {
  const MASK_64 = 0xffff_ffff_ffff_ffffn;
  const GAMMA = 0x9e37_79b9_7f4a_7c15n;
  const MUL1 = 0xbf58_476d_1ce4_e5b9n;
  const MUL2 = 0x94d0_49bb_1331_11ebn;
  let state = BigInt.asUintN(64, typeof seed === 'bigint' ? seed : BigInt(Math.trunc(seed)));
  const nextUint64 = (): bigint => {
    state = (state + GAMMA) & MASK_64;
    let z = state;
    z = ((z ^ (z >> 30n)) * MUL1) & MASK_64;
    z = ((z ^ (z >> 27n)) * MUL2) & MASK_64;
    return (z ^ (z >> 31n)) & MASK_64;
  };
  return { nextUint64 };
}

test('M5a SplitMix64 32-bit zero-alloc implementation matches reference BigInt bit-for-bit', () => {
  const seeds: (number | bigint)[] = [0, 1, -1, 42, 20261230, 0x7fff_ffff, 0xffff_ffff_ffff_ffffn, 0x1234_5678_9abc_def0n];
  for (const s of seeds) {
    const fast = new SplitMix64(s);
    const ref = refBigIntSplitMix64(s);
    for (let i = 0; i < 250; i++) {
      const a = fast.nextUint64();
      const b = ref.nextUint64();
      assert.equal(a, b, `nextUint64 mismatch at seed=${String(s)} draw=${i}`);
    }
    const fastMod = new SplitMix64(s);
    const refMod = refBigIntSplitMix64(s);
    for (let i = 0; i < 250; i++) {
      assert.equal(fastMod.nextMod(10_001), Number(refMod.nextUint64() % 10_001n));
      const fVal = fastMod.nextFloat01();
      const rVal = Number(refMod.nextUint64() >> 11n) / 2 ** 53;
      assert.equal(fVal, rVal);
    }
    const forkedA = fast.fork(999);
    const forkedB = fast.fork(999);
    assert.equal(forkedA.nextUint64(), forkedB.nextUint64());
  }
});

test('M5a Bit-Identity Gate: all 33 presets + 60s 4-char stress trace & MC-200 match v1.3 baseline', () => {
  assert.equal(COMBAT_PRESET_LIST.length, 33);
  for (const meta of COMBAT_PRESET_LIST) {
    const expected = GOLDEN_33_PRESETS[meta.id];
    assert.ok(expected, `Missing golden digest for preset ${meta.id}`);
    const sc = buildPresetScenario(meta.id, PACK);
    const traced = runSimulation(sc, PACK, { collectTrace: true });
    assert.equal(traced.fingerprint, expected.fp, `Fingerprint drift on ${meta.id}`);
    assert.equal(traced.metrics.totalPopupDamage, expected.popup, `Popup drift on ${meta.id}`);
    assert.equal(traced.metrics.totalHits, expected.hits, `Hits drift on ${meta.id}`);

    const traceless = runSimulation(sc, PACK, { collectTrace: false, skipValidation: true });
    assert.equal(traceless.metrics.totalPopupDamage, traced.metrics.totalPopupDamage, `Traceless popup drift on ${meta.id}`);
    assert.equal(traceless.metrics.totalDamageRaw, traced.metrics.totalDamageRaw, `Traceless raw drift on ${meta.id}`);
    assert.equal(traceless.metrics.totalHits, traced.metrics.totalHits, `Traceless hits drift on ${meta.id}`);
    assert.equal(traceless.metrics.acceptedCommands, traced.metrics.acceptedCommands, `Traceless accepted drift on ${meta.id}`);
    assert.equal(traceless.metrics.rejectedCommands, traced.metrics.rejectedCommands, `Traceless rejected drift on ${meta.id}`);
  }

  const stress = buildStress60sScenario();
  const sRes = runSimulation(stress, PACK);
  assert.equal(sRes.fingerprint, '76a1e01abce25c25'); // 3bc45c0 +1 ENEMY_WEAK_EXTEND event; popup/raw/hits/mc200 bit-identical
  // Fourth-review P1: B01 real 18s Ult CD unlocks Ashley follow-up skills + B03 Cynthia 918/916 Silver gauge -> 8 resonance procs
  assert.equal(sRes.metrics.totalPopupDamage, 303349);
  assert.equal(sRes.metrics.totalDamageRaw, 303292.76745552395);
  assert.equal(sRes.metrics.totalHits, 145);
  assert.equal(sRes.metrics.totalEvents, 1415);

  const mc200 = runMonteCarloSimulation(
    { ...stress, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
    PACK,
    200,
  );
  assert.equal(mc200.meanDamage, 335903.77);
  assert.equal(mc200.medianDamage, 333305);
  assert.equal(mc200.p5Damage, 319965);
  assert.equal(mc200.p95Damage, 364168);
  assert.equal(mc200.minDamage, 312548);
  assert.equal(mc200.maxDamage, 415582);
});

test('M5a Performance & Heap Allocation Gates: < 1.5 MB/run all-GC heap, Trace P95 < 25 ms, MC < 5.5 ms/run', async () => {
  const stress = buildStress60sScenario();
  const stressMc: CombatScenario = {
    ...stress,
    rngMode: RNG_MODE.MonteCarlo1000,
    critPolicy: CRIT_POLICY.Roll,
  };
  const pre = buildPrecomputedSimOptions(stressMc, PACK);

  // Warmup JIT
  for (let i = 0; i < 10; i++) {
    runSimulation(stressMc, PACK, { ...pre, collectTrace: false, seedOverride: 20261230 + i });
  }

  // 1. V8 All-GC HeapProfiler sampling (includeObjectsCollectedByMajorGC + MinorGC)
  const session = new Session();
  session.connect();
  let totalSampledBytes = 0;
  const HEAP_N = 30;
  try {
    await session.post('HeapProfiler.enable');
    await session.post('HeapProfiler.startSampling', {
      samplingInterval: 16384,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    for (let i = 0; i < HEAP_N; i++) {
      runSimulation(stressMc, PACK, {
        ...pre,
        collectTrace: false,
        seedOverride: 20261330 + i,
      });
    }
    const { profile } = await session.post('HeapProfiler.stopSampling');
    await session.post('HeapProfiler.disable');
    const sumNode = (node: { selfSize?: number; children?: unknown[] }): void => {
      if (node.selfSize && node.selfSize > 0) totalSampledBytes += node.selfSize;
      if (node.children) {
        for (const child of node.children) {
          sumNode(child as { selfSize?: number; children?: unknown[] });
        }
      }
    };
    sumNode(profile.head);
  } finally {
    session.disconnect();
  }
  const mbPerRun = totalSampledBytes / HEAP_N / (1024 * 1024);

  // 2. Single-thread Trace Recompute P95
  for (let i = 0; i < 6; i++) runSimulation(stress, PACK);
  const traceSamples: number[] = [];
  for (let i = 0; i < 15; i++) {
    const t0 = performance.now();
    runSimulation(stress, PACK);
    traceSamples.push(performance.now() - t0);
  }
  traceSamples.sort((a, b) => a - b);
  const traceP95 = traceSamples[Math.min(traceSamples.length - 1, Math.floor(traceSamples.length * 0.95))]!;

  // 3. Single-thread MC throughput (N=200 timed -> scaled to N=1,000 ms)
  const mcN = 200;
  const tMc0 = performance.now();
  runMonteCarloSimulation(stressMc, PACK, mcN);
  const mcMsPerRun = (performance.now() - tMc0) / mcN;

  console.log(
    `[M5a Exit Gate] heap=${mbPerRun.toFixed(3)} MB/run (< 1.5) | traceP95=${traceP95.toFixed(2)} ms (< 25) | mc=${mcMsPerRun.toFixed(2)} ms/run (est 1k=${(mcMsPerRun * 1000).toFixed(0)} ms < 5500)`,
  );

  assert.ok(mbPerRun < 1.5, `Expected all-GC heap < 1.5 MB/run, got ${mbPerRun.toFixed(3)} MB/run`);
  assert.ok(traceP95 < 25, `Expected stress60s Trace P95 < 25 ms, got ${traceP95.toFixed(2)} ms`);
  assert.ok(mcMsPerRun < 5.5, `Expected single-thread MC < 5.5 ms/run, got ${mcMsPerRun.toFixed(2)} ms/run`);
});

test('M5a sub_A25C790 Backport (enemy.ts): Byte 5 FOV, Byte 6 AliveAI cap, soft weight deltas & legacy compat', () => {
  const rule: EnemyReleaseRuleDef = {
    ruleId: 50001,
    distanceCm: [100, 600],
    angleDeg: [0, 60],
    direction: 'Right',
    hpRatio: [0.2, 1.0],
    softDistanceCm: [150, 350],
    distanceWeightDelta: 50,
    softAngleDeg: [0, 30],
    angleWeightDelta: 25,
    softHpRatio: [0.4, 0.8],
    hpWeightDelta: 15,
    onlyBeHitState: false,
    counterFullAndBeHit: false,
    outsideFOVForbidden: true,
    checkNumOfAliveAI: true,
    aliveAIChecks: [{ monsterTypeId: 3001, spawnCount: 2, maxTypeAlive: 4 }],
    ignoreSkillLoadState: true,
    requireRegulationLevels: [2, 3],
    baseWeight: 100,
  };

  // All 8 bytes pass & all 3 soft intervals match -> finalWeight = 100 + 50 + 25 + 15 = 190
  const ok = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50], // dist ~304.14 - 50 = 254.14cm (soft [150,350]), angle ~9.46 deg (Right, soft [0,30])
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000, // 0.6 in soft [0.4, 0.8]
    isBeHitState: false,
    isCounterattackFull: false,
    isOutsidePlayerFOV: false,
    aliveCountByType: { 3001: 2 }, // 2 + 2 <= 4 OK
    totalAliveAI: 5,
    globalMaxAliveAI: 8, // 5 + 2 <= 8 OK
    combatRegulationLevel: 2,
  });
  assert.equal(ok.eligible, true);
  assert.equal(ok.checks.fovGate, true);
  assert.equal(ok.checks.aliveAICapGate, true);
  assert.equal(ok.checks.tokenQuota, true);
  assert.equal(ok.softMatches.distanceSoft, true);
  assert.equal(ok.softMatches.angleSoft, true);
  assert.equal(ok.softMatches.hpSoft, true);
  assert.equal(ok.finalWeight, 190);
  assert.equal(ok.ignoreSkillLoadState, true);

  // Byte 5 fails (outside player FOV) -> ineligible, YET soft weight deltas STILL apply because bytes 0..4 pass!
  const fovBlocked = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isOutsidePlayerFOV: true,
    aliveCountByType: { 3001: 2 },
    totalAliveAI: 5,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
  });
  assert.equal(fovBlocked.eligible, false);
  assert.equal(fovBlocked.checks.fovGate, false);
  assert.equal(fovBlocked.finalWeight, 190);

  // Ignore key 6 (outsideFOV) bypasses Byte 5
  const fovIgnored = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isOutsidePlayerFOV: true,
    aliveCountByType: { 3001: 2 },
    totalAliveAI: 5,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
    ignoreMask: { outsideFOV: true },
  });
  assert.equal(fovIgnored.eligible, true);
  assert.equal(fovIgnored.checks.fovGate, true);

  // Byte 6 fails on per-type cap (3 + 2 > 4) AND global cap (7 + 2 > 8); ignore key 7 (aliveAI) overrides
  const typeCapFail = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    aliveCountByType: { 3001: 3 },
    totalAliveAI: 5,
    globalMaxAliveAI: 10,
    combatRegulationLevel: 2,
  });
  assert.equal(typeCapFail.eligible, false);
  assert.equal(typeCapFail.checks.aliveAICapGate, false);
  assert.equal(typeCapFail.checks.tokenQuota, false);

  const globalCapFail = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    aliveCountByType: { 3001: 1 },
    totalAliveAI: 7,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
  });
  assert.equal(globalCapFail.eligible, false);
  assert.equal(globalCapFail.checks.aliveAICapGate, false);

  const aliveIgnored = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    aliveCountByType: { 3001: 4 },
    totalAliveAI: 8,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
    ignoreMask: { aliveAI: true },
  });
  assert.equal(aliveIgnored.eligible, true);
  assert.equal(aliveIgnored.checks.aliveAICapGate, true);

  // Byte 0 fails (too far) -> soft weights MUST NOT be added (finalWeight stays baseWeight=100)
  const hardDistFail = evaluateEnemyReleaseRule({
    rule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [900, 50],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    aliveCountByType: { 3001: 1 },
    totalAliveAI: 2,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
  });
  assert.equal(hardDistFail.eligible, false);
  assert.equal(hardDistFail.checks.distanceHard, false);
  assert.equal(hardDistFail.softMatches.hpSoft, false);
  assert.equal(hardDistFail.finalWeight, 100);

  // Backward-compatible legacy P4 token fields still work when checkNumOfAliveAI is omitted
  const legacyRule: EnemyReleaseRuleDef = {
    ruleId: 50002,
    distanceCm: [0, 500],
    angleDeg: [0, 180],
    direction: 'Any',
    hpRatio: [0, 1],
    counterFullAndBeHit: false,
    baseWeight: 50,
  };
  const legacyBlocked = evaluateEnemyReleaseRule({
    rule: legacyRule,
    enemyPosCm: [0, 0],
    playerPosCm: [200, 0],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 1000,
    enemyMaxHp: 1000,
    usedTeamTokens: 3,
    tokenCost: 1,
    maxTeamTokens: 3,
  });
  assert.equal(legacyBlocked.eligible, false);
  assert.equal(legacyBlocked.checks.tokenQuota, false);
  assert.equal(legacyBlocked.checks.aliveAICapGate, false);
});

test('M5a Static Pack Integrity & P7 Prototype Isolation Hygiene', () => {
  // Zero changes to WikiOutput/combat/ shards or packHash
  assert.equal(PACK.manifest.packHash, EXPECTED_COMBAT_PACK_HASH);

  let totalBytes = 0;
  const walk = (dir: string): void => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else totalBytes += statSync(full).size;
    }
  };
  walk(COMBAT_DIR);
  assert.ok(totalBytes < 4 * 1024 * 1024, `WikiOutput/combat/ exceeded 4 MiB: ${totalBytes}`);

  // p7-enemy-ai.ts & p7-spatial.ts MUST stay isolated from index.ts and browser worker bundles
  const indexSrc = readFileSync(path.join(WIKI_DIR, 'src', 'combat', 'index.ts'), 'utf-8');
  assert.equal(indexSrc.includes('p7-enemy-ai'), false, 'p7-enemy-ai must not be exported from index.ts');
  assert.equal(indexSrc.includes('p7-spatial'), false, 'p7-spatial must not be exported from index.ts');
});
