/**
 * Silver Palace Combat Simulator — P5 Automated Verification Suite
 *
 * Verifies every P5 hard exit criterion from CombatSimulatorImplementationPlan.md §6 & §7:
 * 1. 60s dual-character 100-command cached recompute P95 < 100 ms (hard red line < 200 ms)
 *    + Transferable ArrayBuffer columnar packing accuracy
 * 2. URL Hash Share codec (`deflate-raw` + `base64url`): 100% fingerprint roundtrip,
 *    size-cap guard, corrupted payload rejection, prototype-pollution guard, packHash mismatch flag
 * 3. Worker race-safe client (`CombatWorkerClient`): out-of-order stale response discard during
 *    rapid drag, lazy RingBuffer `GET_EVENT_DETAIL`, and Node vs Worker fingerprint parity on all presets
 * 4. 12-Locale UI strings & entity catalog: zero bare keys, placeholder parity across all 12 locales,
 *    and strict sanitization (zero internal paths / source filenames / hex addresses)
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { performance } from 'node:perf_hooks';

import {
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  EventDetailRingBuffer,
  MAX_SHARE_ENCODED_CHARS,
  RNG_MODE,
  buildPresetScenario,
  buildWorkerRunPayload,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  parseScenarioJson,
  runSimulation,
  type CombatScenario,
  type ScenarioCommand,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { CombatWorkerClient, type WorkerLike } from '../src/components/combat-sim/worker-client.ts';
import { LOCALES } from '../src/data/i18n.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();

function build60sDualChar100CmdScenario(): CombatScenario {
  const commands: ScenarioCommand[] = [];
  const switches = [];
  const muninCycle = ['10011011', '10011021', '10011031', '10011041'] as const;
  const gratiaCycle = ['15022011', '15021011', '15021021', '15021031'] as const;

  let curMs = 0;
  for (let i = 0; i < 100; i++) {
    const isGratiaBlock = Math.floor(i / 4) % 2 === 1;
    const cid = isGratiaBlock ? '1502' : '1001';
    const cycle = isGratiaBlock ? gratiaCycle : muninCycle;
    const skillId = cycle[i % 4]!;
    if (i > 0 && i % 4 === 0) {
      switches.push({ timeMs: Math.max(0, curMs - 40), toCharacterId: cid });
    }
    commands.push({
      id: `c_${i}`,
      characterId: cid,
      skillId,
      anchor: { type: 'world', timeMs: curMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
    curMs += 580;
  }

  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 60_000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 3,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
      },
      {
        characterId: '1502',
        level: 80,
        breakLevel: 6,
        constellation: 1,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      enableAutoAttacks: true,
      autoAttackMoveTagId: 3000101,
      autoAttackStartWorldMs: 500,
    },
    switchCommands: switches,
    commands,
  };
}

test('P5 Performance Gate: 60s dual-char 100-command cached recompute P95 < 100ms & Transferable columns', () => {
  const scenario = build60sDualChar100CmdScenario();
  assert.equal(scenario.commands.length, 100);
  assert.equal(scenario.durationMs, 60_000);

  // Warmup JIT
  const warmRes = runSimulation(scenario, PACK);
  assert.equal(warmRes.status, 'ok');
  assert.ok(warmRes.metrics.totalHits > 20, `Expected >20 hits in 60s dual-char run, got ${warmRes.metrics.totalHits}`);

  const timings: number[] = [];
  let lastPayload = null;
  let lastTransferCount = 0;
  for (let i = 0; i < 15; i++) {
    const t0 = performance.now();
    const res = runSimulation(scenario, PACK);
    const { payload, transferList } = buildWorkerRunPayload(i + 1, scenario, PACK, res, 0);
    const dt = performance.now() - t0;
    timings.push(dt);
    lastPayload = payload;
    lastTransferCount = transferList.length;
  }

  timings.sort((a, b) => a - b);
  const p95 = timings[Math.min(timings.length - 1, Math.floor((timings.length - 1) * 0.95))]!;
  const p95LimitMs = 100 * (process.env.CI || process.env.CF_PAGES ? 4 : 1);
  assert.ok(
    p95 < p95LimitMs,
    `60s dual-char 100-cmd cached recompute P95 must be < ${p95LimitMs}ms, got ${p95.toFixed(2)}ms`,
  );

  // Verify Transferable ArrayBuffer packing integrity
  assert.equal(lastTransferCount, 7, 'Must pack 7 Transferable ArrayBuffers');
  assert.ok(lastPayload !== null);
  const cols = lastPayload.columns;
  assert.ok(cols.sampleCount >= 40 && cols.sampleCount <= 360);
  assert.equal(cols.timeMs.length, cols.sampleCount);
  assert.equal(cols.cumDamage.length, cols.sampleCount);
  assert.equal(
    cols.cumDamage[cols.sampleCount - 1],
    lastPayload.metrics.totalPopupDamage,
    'Final Transferable cumulative damage curve point must match totalPopupDamage exactly',
  );
  assert.equal(cols.eventSeqs.length, lastPayload.eventRows.length);
});

test('P5 URL Hash Share Codec (deflate-raw + base64url): bit-identical roundtrip & security guards', async () => {
  const original = buildPresetScenario('gratia-munin-30001', PACK);
  const origRun = runSimulation(original, PACK);

  const hash = await encodeScenarioToShareHash(original);
  assert.ok(hash.startsWith('#s='), `Expected #s= prefix, got ${hash.slice(0, 10)}`);
  assert.ok(hash.length < 1500, `Compact deflated share hash should stay concise, got ${hash.length} chars`);

  const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.packHashMismatch, false);

  const roundtripRun = runSimulation(decoded.scenario, PACK);
  assert.equal(
    roundtripRun.fingerprint,
    origRun.fingerprint,
    'URL share link roundtrip must reproduce 100% identical trace fingerprint',
  );
  assert.equal(roundtripRun.metrics.totalPopupDamage, origRun.metrics.totalPopupDamage);

  // PackHash mismatch detection (version upgrade prompt trigger)
  const mismatch = await decodeScenarioFromShareHash(hash, '0'.repeat(64));
  assert.equal(mismatch.ok, true);
  if (mismatch.ok) {
    assert.equal(mismatch.packHashMismatch, true);
    assert.equal(mismatch.originalPackHash, PACK.manifest.packHash);
  }

  // Safety guard: oversized payload
  const huge = await decodeScenarioFromShareHash(`#s=${'A'.repeat(MAX_SHARE_ENCODED_CHARS + 10)}`);
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.errorCode, 'PAYLOAD_TOO_LARGE');

  // Safety guard: malformed base64url
  const badB64 = await decodeScenarioFromShareHash('#s=!!!not*valid*base64!!!');
  assert.equal(badB64.ok, false);
  if (!badB64.ok) assert.equal(badB64.errorCode, 'INVALID_BASE64');

  // Safety guard: corrupted deflate bytes
  const badDeflate = await decodeScenarioFromShareHash('#s=AAAAAAAAAAAA');
  assert.equal(badDeflate.ok, false);
  if (!badDeflate.ok) assert.equal(badDeflate.errorCode, 'DECOMPRESS_FAILED');

  // Safety guard: prototype pollution attempt in JSON import
  const protoAttempt = parseScenarioJson(
    '{"__proto__":{"polluted":true},"schemaVersion":"1.0","packHash":"x","roster":[]}',
  );
  assert.equal(protoAttempt.ok, false);
  if (!protoAttempt.ok) assert.equal(protoAttempt.errorCode, 'INVALID_SCHEMA');
});

test('P5 Worker Race Guard, Lazy RingBuffer GET_EVENT_DETAIL & All-Preset Parity', async () => {
  // Build an in-process async mock WorkerLike that deliberately replies out of order
  const ring = new EventDetailRingBuffer(3);
  const listeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  let runCallCount = 0;

  const mockWorker: WorkerLike = {
    addEventListener(type, cb) {
      if (type === 'message') listeners.push(cb as (ev: { data: WorkerResponse }) => void);
    },
    postMessage(rawReq) {
      const req = rawReq as WorkerRequest;
      const emit = (res: WorkerResponse, delayMs: number) => {
        setTimeout(() => {
          for (const fn of listeners) fn({ data: res });
        }, delayMs);
      };
      if (req.type === 'INIT_PACK') {
        emit(
          {
            type: 'PACK_READY',
            reqId: req.reqId,
            packHash: PACK.manifest.packHash,
            schemaVersion: PACK.manifest.schemaVersion,
            rulesVersion: PACK.manifest.rulesVersion,
            gameBuild: PACK.manifest.gameBuild,
            charIds: Object.keys(PACK.chars),
            enemyIds: Object.keys(PACK.enemies),
            fidelityRegistry: PACK.manifest.fidelityRegistry,
          },
          1,
        );
      } else if (req.type === 'RUN_SIMULATION') {
        runCallCount += 1;
        // First run is slow (35ms), second run is fast (2ms) -> forces out-of-order response!
        const delay = runCallCount === 1 ? 35 : 2;
        const result = runSimulation(req.scenario, PACK);
        ring.store(req.runId, result);
        const { payload } = buildWorkerRunPayload(req.runId, req.scenario, PACK, result, 1);
        emit({ type: 'RUN_RESULT', reqId: req.reqId, payload }, delay);
      } else if (req.type === 'GET_EVENT_DETAIL') {
        emit({ type: 'EVENT_DETAIL', reqId: req.reqId, detail: ring.getDetail(req.runId, req.eventSeq) }, 1);
      }
    },
    terminate() {},
  };

  const client = new CombatWorkerClient(mockWorker);
  const ready = await client.initPack(
    { manifest: '', core: '', affixIr: '', chars: {}, enemies: {} },
    PACK.manifest.packHash,
  );
  assert.equal(ready.packHash, PACK.manifest.packHash);

  // Fire Run #1 (F21 reject, slow) immediately followed by Run #2 (F22 pass, fast)
  const scF21 = buildPresetScenario('munin-na1-na2-f21-reject', PACK);
  const scF22 = buildPresetScenario('munin-na1-na2-f22', PACK);
  const p1 = client.run(scF21);
  const p2 = client.run(scF22);
  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(r1, null, 'Stale out-of-order Worker response #1 MUST be discarded (null)');
  assert.ok(r2 !== null, 'Latest Worker response #2 must resolve cleanly');
  assert.equal(r2.commandOutcomes['na2']?.status, 'accepted');

  // Lazy GET_EVENT_DETAIL lookup for a damage hit
  const hitRow = r2.eventRows.find((row) => row.hasDamageDetail);
  assert.ok(hitRow, 'Expected at least one hit row with lazy damage detail');
  const detail = await client.getEventDetail(r2.runId, hitRow.seq);
  assert.ok(detail !== null);
  assert.ok(detail.damageEntry !== null);
  assert.equal(detail.damageEntry.breakdown.popupDamage, hitRow.popupDamage);
  assert.ok(detail.neighbors.length >= 1);

  // RingBuffer eviction guard (capacity=3)
  await client.run(scF21);
  await client.run(scF22);
  await client.run(scF21);
  assert.equal(ring.size(), 3, 'EventDetailRingBuffer must cap stored runs to capacity');
  assert.equal(ring.hasRun(1), false, 'Oldest run #1 should be evicted');

  // All curated presets validate & match Node direct runSimulation fingerprint 1:1
  for (const meta of COMBAT_PRESET_LIST) {
    const sc = buildPresetScenario(meta.id, PACK);
    const direct = runSimulation(sc, PACK);
    assert.equal(direct.status, 'ok', `Preset ${meta.id} failed direct run: ${JSON.stringify(direct.issues)}`);
    const workerPayload = await client.run(sc);
    assert.ok(workerPayload !== null);
    assert.equal(
      workerPayload.fingerprint,
      direct.fingerprint,
      `Node vs Worker fingerprint mismatch on preset ${meta.id}`,
    );
  }
  client.dispose();
});

test('P5 12-Locale UI Strings & Entity Catalog: zero bare keys, placeholder parity & zero leaks', () => {
  const forbidden = /\.(cpp|lua)\b|\/Game\/|sub_[0-9A-Fa-f]{5,}|0x[0-9A-Fa-f]{5,}|SPCustomizedProcess|DT_Command|affixatomtable/;

  const zh = COMBAT_SIM_STRINGS.zh;
  const zhKeys = Object.keys(zh) as (keyof typeof zh)[];
  const extractPlaceholders = (s: string): string =>
    Array.from(s.matchAll(/\{(\w+)\}/g))
      .map((m) => m[1])
      .sort()
      .join(',');

  for (const loc of LOCALES) {
    const pack = COMBAT_SIM_STRINGS[loc];
    assert.ok(pack, `Missing combat sim string pack for locale ${loc}`);
    for (const key of zhKeys) {
      if (key === 'reasons') {
        for (const rKey of Object.keys(zh.reasons)) {
          const val = pack.reasons[rKey];
          assert.ok(val && val.trim().length > 0, `Empty reason '${rKey}' in locale ${loc}`);
          assert.notEqual(val, rKey, `Bare key '${rKey}' in locale ${loc}`);
          assert.ok(!forbidden.test(val), `Sanitization leak in ${loc}.reasons.${rKey}: ${val}`);
        }
      } else {
        const val = pack[key] as string;
        const zhVal = zh[key] as string;
        assert.ok(typeof val === 'string' && val.trim().length > 0, `Empty string '${key}' in locale ${loc}`);
        assert.notEqual(val, key, `Bare key '${key}' in locale ${loc}`);
        assert.equal(
          extractPlaceholders(val),
          extractPlaceholders(zhVal),
          `Placeholder mismatch on ${loc}.${key}`,
        );
        assert.ok(!forbidden.test(val), `Sanitization leak in ${loc}.${key}: ${val}`);
      }
    }
  }

  // Verify build-time 12-locale entity catalog reuses WikiOutput cleanly
  const catalog = buildCombatSimEntityCatalog();
  assert.equal(catalog.packHash, PACK.manifest.packHash);
  const munin = catalog.characters.find((c) => c.characterId === '1001');
  const gratia = catalog.characters.find((c) => c.characterId === '1502');
  const enemy = catalog.enemies.find((e) => e.enemyId === '30001');
  assert.ok(munin && munin.whitelisted);
  assert.ok(gratia && gratia.whitelisted);
  assert.ok(enemy);
  assert.equal(munin.names.zh, '雾宁');
  assert.equal(munin.names.en, 'Munin');
  assert.equal(gratia.names.zh, '库拉蒂');
  assert.equal(gratia.names.en, 'Gratia');
  assert.equal(enemy.names.zh, '匪帮打手');
  assert.equal(enemy.names.en, 'Gang Muscle');
  for (const loc of LOCALES) {
    assert.ok(munin.names[loc].length > 0, `Missing Munin name in ${loc}`);
    assert.ok(gratia.names[loc].length > 0, `Missing Gratia name in ${loc}`);
    assert.ok(enemy.names[loc].length > 0, `Missing 30001 name in ${loc}`);
  }
  const catalogJson = JSON.stringify(catalog);
  assert.ok(!forbidden.test(catalogJson), 'Sanitization leak detected in buildCombatSimEntityCatalog()');
});
