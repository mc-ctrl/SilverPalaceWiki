/**
 * Phase B (B1–B5) Comprehensive Verification Suite:
 * - B1: Component decomposition <= 1,200 lines per .tsx file, 12-locale hygiene & backward-compatible #s= roundtrip
 * - B2: Live HUD snapshots (trace-only), Worker PROBE_LEGAL_ACTIONS_AT_MS
 *       (relative cancel-frame snap, unavailable reasons, smart switch & chain-switch), Worker GET_COMMAND_DETAIL
 * - B3: globalTimeStopSpans exact alignment with finalWorldMs - finalCombatMs, clockSamples interpolation,
 *       TimelineCastBar unSwitchableSpans & earliestCoaxialMs
 * - B4: Rotation modes — repeatable (Ult liquid fail, 18s Ult CD fail, sustainable convergence, carryPersonalReactor),
 *       opening_cycle (exact damage conservation & tail continuation handoff check), kill (TTK, overkill truncation,
 *       lockOneHp warning), and beam search objectives ('killTime' & 'repeatableDps')
 * - B5: Parallel single-character Loadout Ranking (Motives, 4pc+2+2 Suits, Epiphanies, 22 Enchants, combined best,
 *       cycle-break detection, 4-worker parallel parity & wall-clock timing) and Team Reactor Catalyst Optimizer
 *       (100% A1 team uniqueness, slotCosts=[1,2,4] power cap & enhancer prerequisite enforcement)
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  EventDetailRingBuffer,
  GATE_REJECTION,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  buildCatalystCatalogFromPack,
  buildLoadoutCatalogFromPack,
  buildLoadoutRankCandidates,
  createAllC0S1QuickBox,
  buildPresetScenario,
  buildTimelineVisualData,
  computeTeamReactorPower,
  createCombatWorkerMessageHandler,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  evaluateKillMode,
  interpolateCombatMsAtWorldMs,
  isCatalystAllocationValid,
  optimizeRotationBeamSearch,
  optimizeTeamCatalysts,
  rankCharacterLoadouts,
  runRotationWithMode,
  runSimulation,
  validateScenario,
  type CandidateEvalMetric,
  type CharacterCombatShard,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const PROJECT_ROOT = path.resolve(WIKI_DIR, '..');
const COMBAT_DIR = path.join(PROJECT_ROOT, 'WikiOutput', 'combat');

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
const DEFAULT_ENEMY_ID = Object.keys(PACK.enemies)[0]!;

function collectFilesRecursive(dir: string, ext: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectFilesRecursive(full, ext));
    else if (full.endsWith(ext)) out.push(full);
  }
  return out;
}

// ── B1: Component Modularity, 12-Locale Hygiene & Backward-Compatible Share Roundtrip ──

test('Phase B1: Every combat-sim .tsx component file <= 1,200 lines & 12-locale strings clean', () => {
  const uiDir = path.join(WIKI_DIR, 'src', 'components', 'combat-sim');
  const tsxFiles = collectFilesRecursive(uiDir, '.tsx');
  assert.ok(tsxFiles.length >= 20, `Expected decomposed UI components, got ${tsxFiles.length}`);

  const offenders: string[] = [];
  for (const f of tsxFiles) {
    const lineCount = readFileSync(f, 'utf-8').split(/\r?\n/).length;
    if (lineCount > 1200) {
      offenders.push(`${path.relative(WIKI_DIR, f)}: ${lineCount} lines`);
    }
  }
  assert.deepEqual(offenders, [], `Found UI .tsx files exceeding 1,200 lines: ${offenders.join(', ')}`);

  // 12-locale hygiene & non-empty check
  const forbidden = [/\bDT_[A-Za-z0-9_]+/, /\bsub_[0-9A-Fa-f]{5,}/, /\bFAttr/, /0x[0-9A-Fa-f]{5,}/];
  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    assert.ok(dict, `Missing combatSimStrings for locale ${loc}`);
    for (const [k, v] of Object.entries(dict)) {
      if (typeof v === 'string') {
        assert.ok(v.trim().length > 0, `Empty string for ${loc}.${k}`);
        for (const rx of forbidden) {
          assert.equal(rx.test(v), false, `Forbidden token in ${loc}.${k}: ${v}`);
        }
      }
    }
  }
});

test('Phase B1/B4: Share hash backward compatibility & rotationMode roundtrip', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);

  // Default single mode must roundtrip without injecting new fields
  const hashDefault = await encodeScenarioToShareHash(base);
  const decDefault = await decodeScenarioFromShareHash(hashDefault, PACK.manifest.packHash);
  assert.equal(decDefault.ok, true);
  if (decDefault.ok) {
    assert.equal(decDefault.scenario.rotationMode, undefined);
    assert.equal(decDefault.scenario.cycleStartWorldMs, undefined);
    assert.equal(decDefault.scenario.carryPersonalReactorOnRepeat, undefined);
  }

  // Opening+Cycle mode roundtrip
  const ocScenario: CombatScenario = {
    ...base,
    rotationMode: ROTATION_MODE.OpeningCycle,
    cycleStartWorldMs: 1400,
    carryPersonalReactorOnRepeat: true,
  };
  const hashOc = await encodeScenarioToShareHash(ocScenario);
  const decOc = await decodeScenarioFromShareHash(hashOc, PACK.manifest.packHash);
  assert.equal(decOc.ok, true);
  if (decOc.ok) {
    assert.equal(decOc.scenario.rotationMode, ROTATION_MODE.OpeningCycle);
    assert.equal(decOc.scenario.cycleStartWorldMs, 1400);
    assert.equal(decOc.scenario.carryPersonalReactorOnRepeat, true);
  }

  // Repeatable & Kill mode roundtrip
  for (const mode of [ROTATION_MODE.Repeatable, ROTATION_MODE.Kill] as const) {
    const h = await encodeScenarioToShareHash({ ...base, rotationMode: mode });
    const d = await decodeScenarioFromShareHash(h, PACK.manifest.packHash);
    assert.equal(d.ok, true);
    if (d.ok) assert.equal(d.scenario.rotationMode, mode);
  }
});

// ── B2: Live HUD Snapshots, Worker Action Probe & Aggregated Command Detail ──

test('Phase B2: HUD snapshots (trace-only), PROBE_LEGAL_ACTIONS_AT_MS & GET_COMMAND_DETAIL', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  assert.ok(base.roster.length >= 2);
  const frontCid = base.roster[0]!.characterId;
  const backCid = base.roster[1]!.characterId;

  // 1. HUD snapshots are collected when collectTrace=true and strictly skipped on hot path (collectTrace=false)
  const traceRes = runSimulation(base, PACK, { collectTrace: true });
  assert.equal(traceRes.status, 'ok');
  assert.ok(traceRes.hudSnapshots && traceRes.hudSnapshots.length >= 2);
  assert.equal(traceRes.hudSnapshots[0]!.worldMs, 0);
  assert.ok(traceRes.hudSnapshots[0]!.actors[frontCid]);
  assert.ok(traceRes.hudSnapshots[0]!.enemy.maxHp > 0);

  const mcPathRes = runSimulation(base, PACK, { collectTrace: false, minimalMetricsOnly: true });
  assert.equal(mcPathRes.hudSnapshots, undefined);
  assert.equal(mcPathRes.globalTimeStopSpans, undefined);
  assert.equal(mcPathRes.clockSamples, undefined);

  // 2. Worker protocol PROBE_LEGAL_ACTIONS_AT_MS & GET_COMMAND_DETAIL
  const waiters = new Map<number, (msg: WorkerResponse) => void>();
  const worker = createCombatWorkerMessageHandler({
    fetchJson: async (url) => {
      const clean = url.replace(/^\/combat\//, '');
      return loadJson(path.join(COMBAT_DIR, clean));
    },
    postMessage: (msg) => {
      const reqId = (msg as { reqId?: number }).reqId;
      if (reqId !== undefined && waiters.has(reqId)) {
        const cb = waiters.get(reqId)!;
        waiters.delete(reqId);
        cb(msg);
      }
    },
  });

  const sendReq = <T extends WorkerResponse>(req: WorkerRequest): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${req.type}`)), 5000);
      waiters.set(req.reqId, (msg) => {
        clearTimeout(timer);
        if (msg.type === 'ERROR') reject(new Error(msg.message));
        else resolve(msg as T);
      });
      worker.handleMessage(req);
    });

  const shardUrls = {
    manifest: '/combat/manifest.json',
    core: '/combat/core.json',
    affixIr: '/combat/affix_ir.json',
    chars: Object.fromEntries(
      Object.keys(PACK.manifest.shards.chars).map((c) => [c, `/combat/chars/${c}.json`]),
    ),
    enemies: Object.fromEntries(
      Object.keys(PACK.manifest.shards.enemies).map((e) => [e, `/combat/enemies/${e}.json`]),
    ),
  };

  const initMsg = await sendReq({ type: 'INIT_PACK', reqId: 1, urls: shardUrls });
  assert.equal(initMsg.type, 'PACK_READY');

  // Prepare scenario with incoming character's personal reactor full (>= 100) so background probe highlights legal chain switch!
  const probeScenario: CombatScenario = {
    ...base,
    roster: base.roster.map((m, idx) =>
      idx === 0
        ? { ...m, initialPermanentLiquid: 0 }
        : idx === 1
          ? { ...m, initialReactorEnergy: 100 }
          : m,
    ),
    commands: base.commands.slice(0, 1),
    switchCommands: [],
  };

  const runMsg = await sendReq<Extract<WorkerResponse, { type: 'RUN_RESULT' }>>({
    type: 'RUN_SIMULATION',
    reqId: 2,
    runId: 1,
    scenario: probeScenario,
    skipMonteCarlo: true,
  });
  assert.equal(runMsg.type, 'RUN_RESULT');
  assert.ok(runMsg.payload.hudSnapshots && runMsg.payload.hudSnapshots.length >= 2);

  // Probe same front actor mid-cast -> expects legal follow-up with relative cancel-frame anchor
  const firstCast = runMsg.payload.timeline.casts[0]!;
  const midCastMs = Math.round((firstCast.startMs + firstCast.endMs) / 2);
  const frontProbeMsg = await sendReq<Extract<WorkerResponse, { type: 'LEGAL_ACTIONS_PROBED' }>>({
    type: 'PROBE_LEGAL_ACTIONS_AT_MS',
    reqId: 3,
    scenario: probeScenario,
    worldMs: midCastMs,
    characterId: frontCid,
  });
  assert.equal(frontProbeMsg.type, 'LEGAL_ACTIONS_PROBED');
  assert.equal(frontProbeMsg.probe.needsSwitch, false);
  const legalFront = frontProbeMsg.probe.actions.filter((a) => a.legal);
  assert.ok(legalFront.length > 0, 'Front actor should have at least 1 legal follow-up action');
  assert.ok(
    legalFront.some((a) => a.recommendedAnchor.type === 'relative'),
    'At least one follow-up action should auto-snap to a relative cancel frame',
  );
  // Ultimate with 0 liquid must be flagged unavailable with PermanentLiquid reason
  const ultOpt = frontProbeMsg.probe.actions.find((a) => a.isUltimate);
  if (ultOpt) {
    assert.equal(ultOpt.legal, false);
    assert.equal(ultOpt.reasonCode, GATE_REJECTION.UltimateLiquidInsufficient);
    assert.ok((ultOpt.missingResourceAmount ?? 0) > 0);
  }

  // Probe background actor when front reactor = 100 -> needsSwitch + canChainSwitch!
  const backProbeMsg = await sendReq<Extract<WorkerResponse, { type: 'LEGAL_ACTIONS_PROBED' }>>({
    type: 'PROBE_LEGAL_ACTIONS_AT_MS',
    reqId: 4,
    scenario: probeScenario,
    worldMs: Math.max(500, Math.round(firstCast.endMs) + 50),
    characterId: backCid,
  });
  assert.equal(backProbeMsg.type, 'LEGAL_ACTIONS_PROBED');
  assert.equal(backProbeMsg.probe.needsSwitch, true);
  assert.equal(backProbeMsg.probe.switchAvailable, true);
  assert.equal(backProbeMsg.probe.canChainSwitch, true);
  assert.ok(backProbeMsg.probe.chainSkillId, 'Expected chainSkillId on full-reactor background probe');

  // Verify inserting the probed auto-switch + chainSkill produces 0 rejected commands in real simulation
  const chainOpt = backProbeMsg.probe.actions.find(
    (a) => a.skillId === backProbeMsg.probe.chainSkillId && a.legal,
  );
  assert.ok(chainOpt, 'Expected legal chain skill option in probe result');
  const insertedSc: CombatScenario = {
    ...probeScenario,
    roster: probeScenario.roster.map((m) =>
      m.characterId === backCid
        ? { ...m, initialTags: Array.from(new Set([...(m.initialTags ?? []), 1000])) }
        : m,
    ),
    switchCommands: [
      ...(probeScenario.switchCommands ?? []),
      { timeMs: backProbeMsg.probe.suggestedSwitchMs, toCharacterId: backCid },
    ],
    commands: [
      ...probeScenario.commands,
      {
        id: 'probed_chain_1',
        characterId: backCid,
        skillId: chainOpt.skillId,
        anchor: chainOpt.recommendedAnchor,
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const insertedRes = runSimulation(insertedSc, PACK, { collectTrace: false });
  assert.equal(insertedRes.status, 'ok');
  assert.equal(insertedRes.metrics.rejectedCommands, 0, 'Probed chain-switch macro must execute with 0 rejections');

  // Double-click aggregated command detail via GET_COMMAND_DETAIL
  const cmdDetailMsg = await sendReq<Extract<WorkerResponse, { type: 'COMMAND_DETAIL' }>>({
    type: 'GET_COMMAND_DETAIL',
    reqId: 5,
    runId: 1,
    commandId: firstCast.commandId,
  });
  assert.equal(cmdDetailMsg.type, 'COMMAND_DETAIL');
  assert.ok(cmdDetailMsg.detail);
  assert.equal(cmdDetailMsg.detail.commandId, firstCast.commandId);
  assert.ok(cmdDetailMsg.detail.hits.length > 0);
  const directHitsSum = cmdDetailMsg.detail.hits.reduce((acc, h) => acc + h.breakdown.popupDamage, 0);
  assert.equal(cmdDetailMsg.detail.totalPopupDamage, directHitsSum);
  assert.ok(cmdDetailMsg.detail.firstEventSeq !== null);

  // Direct ring buffer sanity check
  const rb = new EventDetailRingBuffer(16);
  const simForRb = runSimulation(probeScenario, PACK, { collectTrace: true });
  rb.store(7, simForRb);
  const rbCmd = rb.getCommandDetail(7, firstCast.commandId);
  assert.ok(rbCmd && rbCmd.totalPopupDamage === directHitsSum);
});

// ── B3: Global Time-Stop Overlays, Dual-Clock Mapping & Switch Markers ──

test('Phase B3: globalTimeStopSpans matches finalWorldMs - finalCombatMs & switch markers emitted', () => {
  let foundCid: string | null = null;
  let foundUltSkillId: string | null = null;
  let foundRes: ReturnType<typeof runSimulation> | null = null;

  for (const [cid, shard] of Object.entries(PACK.chars)) {
    const ultAction = shard.actions.find(
      (a) => a.primarySkillType === 'SkillType_Ultimate' && a.ultimateCostExempt !== 'derived_finisher',
    );
    if (!ultAction || ultAction.skillIds.length === 0) continue;
    const ultSid = ultAction.skillIds[0]!;
    const sc: CombatScenario = {
      schemaVersion: '1.0.0',
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      critPolicy: CRIT_POLICY.ForcedNonCrit,
      seed: 12345,
      durationMs: 4000,
      resourcePolicy: RESOURCE_POLICY.FreeSandbox,
      roster: [
        {
          characterId: cid,
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
          initialPermanentLiquid: shard.ultimateCostLiquid ?? shard.permanentLiquidMax,
        },
      ],
      enemy: { enemyId: DEFAULT_ENEMY_ID, scenarioKey: 'default', level: 80, lockOneHp: true },
      commands: [
        {
          id: 'ult_1',
          characterId: cid,
          skillId: ultSid,
          anchor: { type: 'world', timeMs: 100 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    };
    const r = runSimulation(sc, PACK, { collectTrace: true });
    if (r.status === 'ok' && (r.globalTimeStopSpans?.length ?? 0) > 0) {
      foundCid = cid;
      foundUltSkillId = ultSid;
      foundRes = r;
      break;
    }
  }

  assert.ok(foundCid && foundUltSkillId && foundRes, 'Expected at least one Ultimate with global Time-Stop');
  const spans = foundRes.globalTimeStopSpans!;
  const totalStopMs = spans.reduce((s, sp) => s + (sp.endMs - sp.startMs), 0);
  const clockDeltaMs = foundRes.metrics.finalWorldMs - foundRes.metrics.finalCombatMs;
  assert.ok(clockDeltaMs > 50, `Expected significant global time-stop drift, got ${clockDeltaMs}ms`);
  assert.ok(
    Math.abs(totalStopMs - clockDeltaMs) <= 35,
    `Time-stop span duration (${totalStopMs.toFixed(1)}ms) must align with world-combat delta (${clockDeltaMs.toFixed(1)}ms)`,
  );

  // Dual-clock interpolation check
  const samples = foundRes.clockSamples!;
  assert.ok(samples.length >= 2);
  const endCombatInterp = interpolateCombatMsAtWorldMs(samples, foundRes.metrics.finalWorldMs, 1);
  assert.ok(
    Math.abs(endCombatInterp - foundRes.metrics.finalCombatMs) <= 25,
    `Interpolated combatMs (${endCombatInterp}) must match finalCombatMs (${foundRes.metrics.finalCombatMs})`,
  );

  // TimelineVisualData preserves globalTimeStopSpans, clockSamples, and switch markers on cast bars
  const base4 = buildPresetScenario('m3a-full-squad-4char', PACK);
  const r4 = runSimulation(base4, PACK, { collectTrace: true });
  const tvd = buildTimelineVisualData(base4, PACK, r4);
  assert.ok(Array.isArray(tvd.globalTimeStopSpans));
  assert.ok(Array.isArray(tvd.clockSamples) && tvd.clockSamples.length > 0);
  assert.ok(tvd.casts.length > 0);
  for (const c of tvd.casts) {
    assert.ok('earliestCoaxialMs' in c);
    assert.ok(Array.isArray(c.unSwitchableSpans));
  }
});

// ── B4: Rotation Modes (repeatable / opening_cycle / kill) & Beam Search Objectives ──

test('Phase B4: repeatable mode catches Loop-2 Ult Liquid shortage, 18s Ult CD, and verifies convergence', () => {
  const munin = PACK.chars['1001']!;
  const ultAction = munin.actions.find(
    (a) => a.primarySkillType === 'SkillType_Ultimate' && a.ultimateCostExempt !== 'derived_finisher',
  )!;
  const na1Action = munin.actions.find((a) => a.slug === 'munin_attack1') ?? munin.actions[0]!;
  const ultSid = ultAction.skillIds[0]!;
  const na1Sid = na1Action.skillIds[0]!;
  const ultCost = munin.ultimateCostLiquid ?? munin.permanentLiquidMax;

  // Case 1: Single pass succeeds with initialPermanentLiquid=ultCost, but Loop 2 lacks liquid -> sustainable: false!
  const liquidFailScenario: CombatScenario = {
    schemaVersion: '1.0.0',
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 101,
    durationMs: 22000, // > 18s Ult CD so CD clears, isolating Liquid shortage!
    resourcePolicy: RESOURCE_POLICY.Strict,
    rotationMode: ROTATION_MODE.Repeatable,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
        initialPermanentLiquid: ultCost,
      },
    ],
    enemy: { enemyId: DEFAULT_ENEMY_ID, scenarioKey: 'default', level: 80, lockOneHp: true },
    commands: [
      {
        id: 'c_ult',
        characterId: '1001',
        skillId: ultSid,
        anchor: { type: 'world', timeMs: 100 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rLiq = runRotationWithMode(liquidFailScenario, PACK, { collectTrace: true });
  assert.equal(rLiq.result.status, 'ok');
  assert.equal(rLiq.result.commandOutcomes['c_ult']?.status, 'accepted', 'Loop 1 must accept Ult');
  assert.equal(rLiq.modeReport.mode, ROTATION_MODE.Repeatable);
  assert.equal(rLiq.modeReport.cycle?.sustainable, false);
  assert.equal(rLiq.modeReport.cycle?.firstWarning?.loopIndex, 2);
  assert.equal(
    rLiq.modeReport.cycle?.firstWarning?.reasonCode,
    GATE_REJECTION.UltimateLiquidInsufficient,
  );

  // Case 2: Short 6s loop with FreeSandbox -> Loop 2 hits 18s Ult CD -> sustainable: false!
  const cdFailScenario: CombatScenario = {
    ...liquidFailScenario,
    durationMs: 6000,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
  };
  const rCd = runRotationWithMode(cdFailScenario, PACK, { collectTrace: false });
  assert.equal(rCd.result.commandOutcomes['c_ult']?.status, 'accepted');
  assert.equal(rCd.modeReport.cycle?.sustainable, false);
  assert.equal(rCd.modeReport.cycle?.firstWarning?.loopIndex, 2);
  assert.equal(rCd.modeReport.cycle?.firstWarning?.reasonCode, GATE_REJECTION.CooldownActive);

  // Case 3: NA loops remain sustainable while charging. A whiff keeps resources stable.
  const sustainableScenario: CombatScenario = {
    ...liquidFailScenario,
    durationMs: 2500,
    roster: [
      {
        ...liquidFailScenario.roster[0]!,
        initialPermanentLiquid: 0,
        initialReactorEnergy: 0,
      },
    ],
    commands: [
      {
        id: 'na_1',
        characterId: '1001',
        skillId: na1Sid,
        anchor: { type: 'world', timeMs: 100 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rOk = runRotationWithMode(sustainableScenario, PACK, { collectTrace: true });
  assert.equal(rOk.modeReport.cycle?.sustainable, true);
  assert.ok((rOk.modeReport.cycle?.loopsVerified ?? 0) >= 2);
  // The basic attack keeps charging liquid beyond eight loops. Empty untraced
  // carry snapshots used to make this sample appear converged on the third loop.
  assert.equal(rOk.modeReport.cycle?.convergedAtLoop, null);
  assert.equal(rOk.modeReport.cycle?.loopsVerified, 8);
  assert.equal(rOk.result.finalCarryOver?.permanentLiquidByActor['1001'], 0.7334);
  const whiff = { ...sustainableScenario, commands: sustainableScenario.commands.map(cmd => ({
    ...cmd, contactPolicy: CONTACT_POLICY.Whiff,
  })) };
  const stable = runRotationWithMode(whiff, PACK, { collectTrace: false });
  assert.ok(stable.modeReport.cycle?.convergedAtLoop);
  assert.deepEqual(stable.modeReport.cycle, runRotationWithMode(whiff, PACK).modeReport.cycle);
  assert.equal(rOk.modeReport.cycle?.carryPersonalReactor, false);

  // Case 4: carryPersonalReactorOnRepeat toggle reflected in report
  const rCarry = runRotationWithMode(
    { ...sustainableScenario, carryPersonalReactorOnRepeat: true },
    PACK,
    { collectTrace: false },
  );
  assert.equal(rCarry.modeReport.cycle?.carryPersonalReactor, true);
  assert.equal(rCarry.modeReport.cycle?.sustainable, true);
});

test('Phase B4: opening_cycle exact damage conservation & tail handoff check', () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const splitMs = Math.round(base.durationMs * 0.4);
  const ocScenario: CombatScenario = {
    ...base,
    rotationMode: ROTATION_MODE.OpeningCycle,
    cycleStartWorldMs: splitMs,
  };
  const { result, modeReport } = runRotationWithMode(ocScenario, PACK, { collectTrace: true });
  assert.equal(result.status, 'ok');
  assert.equal(modeReport.mode, ROTATION_MODE.OpeningCycle);
  const oc = modeReport.openingCycle!;
  assert.ok(oc);
  assert.equal(
    oc.opening.totalPopupDamage + oc.cycle.totalPopupDamage,
    result.metrics.totalPopupDamage,
    'Opening + Cycle popup damage must strictly equal totalPopupDamage',
  );
  assert.equal(oc.handoffChecked, true);

  // Verify broken cycle handoff is detected when an Ultimate is cast inside Cycle segment with insufficient CD
  const munin = PACK.chars['1001']!;
  const ultSid = munin.actions.find(
    (a) => a.primarySkillType === 'SkillType_Ultimate' && a.ultimateCostExempt !== 'derived_finisher',
  )!.skillIds[0]!;
  const na1Sid = (munin.actions.find((a) => a.slug === 'munin_attack1') ?? munin.actions[0]!).skillIds[0]!;
  const brokenHandoffSc: CombatScenario = {
    schemaVersion: '1.0.0',
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 99,
    durationMs: 6000,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
    rotationMode: ROTATION_MODE.OpeningCycle,
    cycleStartWorldMs: 1500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
      },
    ],
    enemy: { enemyId: DEFAULT_ENEMY_ID, scenarioKey: 'default', level: 80, lockOneHp: true },
    commands: [
      {
        id: 'open_na',
        characterId: '1001',
        skillId: na1Sid,
        anchor: { type: 'world', timeMs: 100 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'cycle_ult',
        characterId: '1001',
        skillId: ultSid,
        anchor: { type: 'world', timeMs: 2000 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rBroken = runRotationWithMode(brokenHandoffSc, PACK, { collectTrace: true });
  assert.equal(rBroken.result.status, 'ok');
  assert.equal(rBroken.modeReport.openingCycle?.handoffChecked, true);
  assert.equal(
    rBroken.modeReport.openingCycle?.handoffOk,
    false,
    'Tail continuation casting 18s-CD Ult 4.5s later must fail handoff',
  );
  assert.ok((rBroken.modeReport.openingCycle?.handoffWarnings.length ?? 0) > 0);
});

test('Phase B4: kill (TTK) mode overkill truncation, lockOneHp warning & optimizer objectives', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const fullRes = runSimulation(base, PACK, { collectTrace: true });
  assert.ok(fullRes.metrics.totalPopupDamage > 1000);

  // 1. Finite HP target set below total rotation damage -> kills cleanly with overkill truncation
  const targetHp = Math.max(500, Math.floor(fullRes.metrics.totalPopupDamage * 0.55));
  const killSc: CombatScenario = {
    ...base,
    rotationMode: ROTATION_MODE.Kill,
    enemy: {
      ...base.enemy,
      lockOneHp: false,
      maxHp: targetHp,
    },
  };
  const { result: kRes, modeReport: kRep } = runRotationWithMode(killSc, PACK, { collectTrace: true });
  assert.equal(kRes.status, 'ok');
  assert.equal(kRep.mode, ROTATION_MODE.Kill);
  const km = kRep.kill!;
  assert.equal(km.killed, true);
  assert.equal(km.lockOneHpBlocked, false);
  assert.ok(km.killWorldMs !== null && km.killWorldMs > 0 && km.killWorldMs <= killSc.durationMs);
  assert.ok(km.killCombatMs !== null && km.killCombatMs > 0);
  assert.ok(km.effectiveDamage <= targetHp + 1e-6, 'Effective kill damage must be capped at target maxHp');
  assert.ok(km.killDps > 0);
  // No post-mortem damage hits after lethal death
  const postDeathHits = kRes.damageLedger.filter((d) => d.worldMs > (km.killWorldMs ?? Infinity) + 1);
  assert.equal(postDeathHits.length, 0, 'No delayed hits or resonance should fire after target death');

  // 2. lockOneHp: true emits lockOneHpBlocked warning and killed=false
  const lockedKillSc: CombatScenario = {
    ...killSc,
    enemy: { ...killSc.enemy, lockOneHp: true },
  };
  const lockedRep = evaluateKillMode(
    lockedKillSc,
    runSimulation(lockedKillSc, PACK, { collectTrace: false }),
  );
  assert.equal(lockedRep.killed, false);
  assert.equal(lockedRep.lockOneHpBlocked, true);

  // 3. Beam search supports 'killTime' & 'repeatableDps' objectives
  const searchBase: CombatScenario = {
    ...killSc,
    durationMs: 3000,
    commands: killSc.commands.slice(0, 1),
    switchCommands: [],
  };
  const optKill = await optimizeRotationBeamSearch(searchBase, PACK, {
    objective: 'killTime',
    depth: 3,
    beamWidth: 2,
    maxEvaluations: 16,
  });
  assert.ok(optKill.topK.length > 0);

  const optRep = await optimizeRotationBeamSearch(
    { ...searchBase, rotationMode: ROTATION_MODE.Repeatable, enemy: { ...searchBase.enemy, lockOneHp: true } },
    PACK,
    {
      objective: 'repeatableDps',
      depth: 3,
      beamWidth: 2,
      maxEvaluations: 16,
    },
  );
  assert.ok(optRep.topK.length > 0);
});

// ── B5: Parallel Single-Character Loadout Ranking & Team Reactor Catalyst Optimizer ──

test('Phase B5: Single-character Loadout Ranking (4 categories, combined best, 4-core parity & timing)', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const targetCharId = base.roster[0]!.characterId;
  const rankCatalog = buildLoadoutCatalogFromPack(PACK);

  // Single-thread baseline run
  const singleRes = await rankCharacterLoadouts(base, rankCatalog, targetCharId, PACK, {
    evalCritPolicy: CRIT_POLICY.ExpectedValue,
  });

  assert.equal(singleRes.characterId, targetCharId);
  assert.ok(singleRes.byCategory.motive.length > 0, 'Expected motive ranking entries');
  assert.ok(singleRes.byCategory.suit.length > 0, 'Expected 4pc + mixed suit ranking entries');
  assert.ok(
    singleRes.byCategory.suit.some((e) => e.isMixedSuit),
    'Expected 2+2 mixed suit candidates alongside 4pc sets',
  );
  assert.ok(singleRes.byCategory.main.length > 0, 'Expected epiphany ranking entries');
  assert.ok(singleRes.byCategory.enchant.length >= 20, 'Expected all ~22 enchant ranking entries');
  assert.ok(singleRes.totalCandidates >= 50, `Expected full candidate matrix, got ${singleRes.totalCandidates}`);
  assert.ok(singleRes.combinedBest, 'Expected verified combined best loadout');
  assert.ok(singleRes.combinedBest!.teamDps >= singleRes.baselineTeamDps - 1e-3);

  // Parallel 4-worker Node worker_threads pool parity & timing check
  const workerScript = `
    import { parentPort, workerData } from 'node:worker_threads';
    import { readFileSync } from 'node:fs';
    import path from 'node:path';
    import { executeCandidateEvalBatch } from ${JSON.stringify(pathToFileURL(path.join(WIKI_DIR, 'src', 'combat', 'worker-protocol.ts')).href)};
    const combatDir = workerData.combatDir;
    const loadJson = (p) => JSON.parse(readFileSync(p, 'utf-8'));
    const manifest = loadJson(path.join(combatDir, 'manifest.json'));
    const core = loadJson(path.join(combatDir, 'core.json'));
    const affixIr = loadJson(path.join(combatDir, 'affix_ir.json'));
    const chars = {};
    for (const cid of Object.keys(manifest.shards.chars)) chars[cid] = loadJson(path.join(combatDir, 'chars', cid + '.json'));
    const enemies = {};
    for (const eid of Object.keys(manifest.shards.enemies)) enemies[eid] = loadJson(path.join(combatDir, 'enemies', eid + '.json'));
    const pack = { manifest, core, affixIr, chars, enemies };
    parentPort.on('message', (msg) => {
      const metrics = executeCandidateEvalBatch(msg.scenarios, pack);
      parentPort.postMessage({ id: msg.id, metrics });
    });
    parentPort.postMessage({ ready: true });
  `;

  const numWorkers = 4;
  const workers: NodeWorker[] = [];
  await Promise.all(
    Array.from({ length: numWorkers }, () =>
      new Promise<void>((resolve, reject) => {
        const w = new NodeWorker(workerScript, { eval: true, workerData: { combatDir: COMBAT_DIR } });
        w.once('message', (m) => {
          if (m?.ready) {
            workers.push(w);
            resolve();
          }
        });
        w.once('error', reject);
      }),
    ),
  );

  try {
    let reqCounter = 0;
    const parallelEvaluator = async (
      scenarios: readonly CombatScenario[],
    ): Promise<readonly CandidateEvalMetric[]> => {
      const chunks: CombatScenario[][] = Array.from({ length: numWorkers }, () => []);
      const chunkIndices: number[][] = Array.from({ length: numWorkers }, () => []);
      scenarios.forEach((sc, idx) => {
        const bucket = idx % numWorkers;
        chunks[bucket]!.push(sc);
        chunkIndices[bucket]!.push(idx);
      });
      const out = new Array<CandidateEvalMetric>(scenarios.length);
      await Promise.all(
        chunks.map(async (chunk, wi) => {
          if (chunk.length === 0) return;
          const id = ++reqCounter;
          const metrics = await new Promise<CandidateEvalMetric[]>((resolve, reject) => {
            const w = workers[wi]!;
            const onMsg = (m: { id?: number; metrics?: CandidateEvalMetric[] }) => {
              if (m?.id === id && m.metrics) {
                w.off('message', onMsg);
                resolve(m.metrics);
              }
            };
            w.on('message', onMsg);
            w.once('error', reject);
            w.postMessage({ id, scenarios: chunk });
          });
          chunkIndices[wi]!.forEach((origIdx, j) => {
            out[origIdx] = metrics[j]!;
          });
        }),
      );
      return out;
    };

    // Warm up the 4 fresh worker threads so timing reflects steady-state parallel ranking, not cold V8 JIT
    await parallelEvaluator([base, base, base, base]);

    const t0 = performance.now();
    const parRes = await rankCharacterLoadouts(
      base,
      rankCatalog,
      targetCharId,
      parallelEvaluator,
      { evalCritPolicy: CRIT_POLICY.ExpectedValue },
    );
    const parMs = performance.now() - t0;

    // Bit-identical parity between 1-thread and 4-worker parallel ranking
    for (const cat of ['motive', 'suit', 'main', 'enchant'] as const) {
      assert.equal(parRes.byCategory[cat].length, singleRes.byCategory[cat].length);
      for (let i = 0; i < parRes.byCategory[cat].length; i++) {
        assert.equal(parRes.byCategory[cat][i]!.id, singleRes.byCategory[cat][i]!.id);
        assert.equal(parRes.byCategory[cat][i]!.teamDps, singleRes.byCategory[cat][i]!.teamDps);
        assert.equal(
          parRes.byCategory[cat][i]!.personalDamage,
          singleRes.byCategory[cat][i]!.personalDamage,
        );
      }
    }
    const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
    const parLimitMs = 600 * ciScale;
    assert.ok(
      parMs < parLimitMs,
      `4-worker parallel loadout ranking (${parRes.totalCandidates} candidates) must stay < ${parLimitMs}ms, took ${parMs.toFixed(1)}ms`,
    );
    console.log(
      `[Phase B5] 4-worker parallel loadout ranking: ${parRes.totalCandidates} candidates in ${parMs.toFixed(1)}ms (< ${parLimitMs}ms, single-thread: ${singleRes.elapsedMs.toFixed(1)}ms)`,
    );

    // Verify repeatable-mode cycle sustainability tracking in Loadout Ranking
    const repRankSc: CombatScenario = {
      ...base,
      rotationMode: ROTATION_MODE.Repeatable,
      commands: base.commands.slice(0, 1),
      switchCommands: [],
    };
    const repRankRes = await rankCharacterLoadouts(
      repRankSc,
      rankCatalog,
      targetCharId,
      PACK,
      { categories: ['motive'], evalCritPolicy: CRIT_POLICY.ExpectedValue },
    );
    assert.ok(repRankRes.byCategory.motive.length > 0);
    for (const e of repRankRes.byCategory.motive) {
      assert.equal(typeof e.cycleSustainable, 'boolean');
    }
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
});

test('Phase B5: Team Reactor Catalyst Optimizer strictly enforces A1 uniqueness, power cap & prerequisites', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const catCatalog = buildCatalystCatalogFromPack(PACK);
  assert.ok(catCatalog.catalysts.length > 0);
  const rosterIds = base.roster.map((m) => m.characterId);

  // Test under tight cap (maxTeamPower: 7) AND standard cap (maxTeamPower: 14)
  for (const cap of [7, 14] as const) {
    const optRes = await optimizeTeamCatalysts(base, catCatalog, PACK, {
      maxTeamPowerOverride: cap,
      beamWidth: 3,
      maxRounds: 4,
      evalCritPolicy: CRIT_POLICY.ExpectedValue,
    });

    assert.equal(optRes.maxTeamPower, cap);
    assert.ok(optRes.totalEvaluations > 0);
    assert.ok(optRes.best.teamDps >= optRes.baselineDps - 1e-3);

    // 1. Structural A1 validity check on EVERY returned topK allocation
    for (const cand of optRes.topK) {
      assert.equal(
        isCatalystAllocationValid(cand.equippedByCharacter, rosterIds, catCatalog, cap),
        true,
        `Candidate failed A1 catalyst invariant under cap=${cap}`,
      );
      const { totalPower } = computeTeamReactorPower(
        cand.equippedByCharacter,
        rosterIds,
        catCatalog.slotCosts,
      );
      assert.ok(totalPower <= cap, `Total power ${totalPower} exceeded cap ${cap}`);

      // Explicit team uniqueness check
      const seen = new Set<number>();
      for (const list of Object.values(cand.equippedByCharacter)) {
        assert.ok(list.length <= catCatalog.maxPerCharacter);
        for (const id of list) {
          assert.equal(seen.has(id), false, `Duplicate catalyst #${id} across characters`);
          seen.add(id);
          const req = catCatalog.prerequisites[String(id)];
          if (req !== undefined) {
            assert.ok(list.includes(req), `Enhancer #${id} missing core #${req} on same character`);
          }
        }
      }

      // 2. Full scenario validator confirms ZERO reactor warnings
      const report = validateScenario(cand.scenario, PACK);
      assert.equal(report.ok, true);
      assert.equal(
        report.issues.some((i) => i.code.startsWith('REACTOR_')),
        false,
        `Expected zero REACTOR_* warnings, got: ${JSON.stringify(report.issues)}`,
      );
    }
  }
});


test('B5: owned refinements, exhaustive slot layouts and a non-anchor optimum', async () => {
  const base = buildPresetScenario('m3a-full-squad-4char', PACK);
  const member = base.roster[0]!;
  const cid = member.characterId;
  const full = buildLoadoutCatalogFromPack(PACK);
  const motives = full.motivesByChar[cid]!;
  const first = motives[0]!;
  const box = {
    ...createAllC0S1QuickBox(PACK, full),
    mode: 'exact' as const,
    exactMotives: [1, 3, 3].map((refineLevel, i) => ({
      instanceId: String(i), motiveId: first.motiveId, level: 80, breakLevel: first.maxBreakLevel, refineLevel,
    })),
  };
  const catalog = {
    ...full, slotTables: undefined, mains: [], enchants: [],
    suits: [11, 22, 33].map(suitId => ({ suitId })),
  };
  const baseOptions = { motiveBox: box, categories: ['motive'] as const };
  const empty = buildLoadoutRankCandidates(base, catalog, cid, {
    ...baseOptions, motiveBox: { ...box, exactMotives: [] },
  });
  assert.equal(empty.candidates.length, 0);
  const trained = { ...base, roster: base.roster.map(m => ({
    ...m, skillLevels: { ...m.skillLevels, basic: 20 },
  })) };
  const enchants = buildLoadoutRankCandidates(trained, full, cid, { categories: ['enchant'] });
  assert.equal(enchants.candidates.length, 22);
  assert.ok(enchants.candidates.every(c => c.scenario.roster[0]!.skillLevels.basic === 20));
  const owned = buildLoadoutRankCandidates(base, catalog, cid, baseOptions).candidates;
  assert.deepEqual(owned.map(c => c.scenario.roster[0]!.motive!.refineLevel), [1, 3]);
  assert.equal(buildLoadoutRankCandidates(base, catalog, cid, {
    ...baseOptions, motiveRefineOverride: 2,
  }).candidates.length, 1);
  const score = (r: number, slots: number[]) =>
    r === 3 && slots.join() === '33,22,33,22' ? 999 : r === 1 ? 20 : 10;
  const result = await rankCharacterLoadouts(base, catalog, cid, async batch => batch.map(sc => {
    const m = sc.roster[0]!;
    const dps = score(m.motive?.refineLevel ?? 0, m.equipment?.subs?.map(s => s.suitId) ?? []);
    return { dps, totalDamageRaw: dps, totalPopupDamage: dps, acceptedCommands: 1,
      rejectedCommands: 0, fingerprint: '' };
  }), { motiveBox: box });
  const brute: number[] = [];
  for (const r of [1,3]) for (const a of [11,22,33]) for (const b of [11,22,33])
    for (const c of [11,22,33]) for (const d of [11,22,33]) brute.push(score(r, [a,b,c,d]));
  assert.equal(result.combinationsEvaluated, brute.length);
  assert.equal(result.combinedBest?.teamDps, Math.max(...brute));
  assert.equal(result.combinedBest?.scenario.roster[0]!.motive?.refineLevel, 3);
  assert.equal(result.byCategory.suit.length, 81);
  assert.equal(result.byCategory.suit.filter(e => e.isMixedSuit).length, 18);
  const limited = buildLoadoutRankCandidates(base, full, cid, { categories: ['suit'], mixedBudget: 512 });
  assert.equal(limited.layoutsChecked, full.suits.length + 512);
  assert.ok(limited.layoutsChecked < limited.suitLayouts);
  assert.ok(limited.candidates.length < limited.layoutsChecked);
  assert.ok(limited.candidates.some(e => e.itemId.split('+').length >= 3));
});
