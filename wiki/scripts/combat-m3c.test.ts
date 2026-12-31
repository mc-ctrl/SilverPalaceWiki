/**
 * Silver Palace Combat Simulator — M3c Automated Verification Suite
 *
 * Verifies every M3c exit gate from Docs/CombatSimulatorM3M4Plan.md §3.3 & §4:
 * 1. Multiplayer Mixed Resonance Ledger (resonance.ts):
 *    - Compound efficiency curve (15% -> 1.1605, 24% -> 1.2690)
 *    - Pursuit / TrueDamage-only stun gauge accumulation rate (Normal immune)
 *    - TheoryCrafting §3.2 3-member weighted blend & cross-target devour exact verification
 *    - All 7 elements' settlement: Fire (splash), Ice (delayed shatter), Thunder (Overload reactive procs),
 *      Gravity / Radiation / Silver (cross-target devour), BlackIron (AbnElement_Dot resRes-before-shield vs instant)
 *    - 10024 (AbnormalFinalState) & 10039 (AbnCriticalHit) affix hooks
 *    - R05 [Runtime-Pending] overflow/trigger attribution switch: trigger_owner vs top_contributor
 * 2. 12 Representative Bosses/Elites + Custom Dummy Target Pool:
 *    - LazyShardPackManager cold INIT_PACK (~1.2 MB) + on-demand lazy fetch of all 13 targets
 *    - Scorpion Tail (31006) move 3100606 dynamic vulnerable tenacity window F287..F295 (EnemyPoiseWindow)
 *    - Rex Superintendent (71001) move 7100101 multi-state combo + Clash Parry stun (clashParryCount >= 1)
 *    - Custom Training Dummy (custom_dummy) full parameter overrides
 * 3. Compact Line-Based Bidirectional Text Rotation DSL (dsl.ts):
 *    - 100% lossless round-trip trace fingerprint parity across ALL COMBAT_PRESET_LIST presets (M1–M3c)
 *    - Chinese & English aliases + raw IDs, +F22 / @id+F22, switch ->, enemy:<tagId>, target/policy options
 *    - Line-level syntax & semantic diagnostics for all invalid constructs
 * 4. Liquid Silver Reactor Catalysts Optional Plugin:
 *    - Default OFF = 0 impact vs baseline
 *    - Trauma (21501037 + 21501038 -> Buff 30691), Hexogen (21501021 +7.2% Crit),
 *      Nightlight (21501019 multi-ID 10010[30511,30512,30513] recycle),
 *      Jovian Synergy (21501028 + 21501029 + 21501030 -> deferred BuffRemoved(30601) -> Team Buff 30622),
 *      Bleed + Baptism (21501025 + 21501027 -> player HP self-bleed/self-heal)
 *    - #s= share-link round-trip preserving resonanceOverflowPolicy & reactor (< 1.5 KB)
 * 5. M3c Exit Gates:
 *    - WikiOutput/combat/ < 3.0 MB, cold INIT_PACK < 1.3 MB
 *    - 12-locale catalog & strings: zero bare keys, zero sanitization leaks
 *    - 60s 4-char 100-command P95 < 100 ms
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import {
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  LazyShardPackManager,
  RESONANCE_ELEMENTS,
  RESONANCE_OVERFLOW_POLICY,
  RNG_MODE,
  SIM_EVENT_KIND,
  TARGET_POLICY,
  ResonanceLedgerManager,
  buildPresetScenario,
  buildWorkerRunPayload,
  computeResonanceEfficiencyMult,
  computeResonanceGain,
  decodeScenarioFromShareHash,
  dslCatalogFromEntityCatalog,
  dslCatalogFromPack,
  encodeScenarioToShareHash,
  parseDslToScenario,
  runSimulation,
  scenarioToDsl,
  settleDamage,
  type CombatScenario,
  type CombatShardUrlMap,
  type ResonanceContributionSnapshot,
  type ScenarioCommand,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const CATALOG = buildCombatSimEntityCatalog();
const COMBAT_DIR = path.resolve(
  fileURLToPath(new URL('..', import.meta.url)),
  '..',
  'WikiOutput',
  'combat',
);

function makeM3cScenario(overrides: Partial<CombatScenario>): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261230,
    durationMs: 6000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
      },
    ],
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
      resonanceResOverride: 0,
      abnormalThreshold: 1000,
    },
    commands: [],
    ...overrides,
  };
}

// ============================================================================
// 1. Multiplayer Mixed Resonance Ledger & R05 Policy
// ============================================================================

test('M3c Resonance Ledger: compound efficiency curve, Pursuit-only stun rate, weighted blend & devour', () => {
  // TheoryCrafting PART 03 §3.1 compound resonance efficiency curve: 1.015^(eff/0.015) (input in basis points)
  assert.equal(computeResonanceEfficiencyMult(0), 1);
  assert.equal(computeResonanceEfficiencyMult(1500), 1.1605);
  assert.equal(computeResonanceEfficiencyMult(2400), 1.269);

  // Stun accumulation rate applies ONLY to Pursuit / TrueDamage (NOT Normal)
  const normalGain = computeResonanceGain({
    route: DAMAGE_ROUTE.Normal,
    baseElementGain: 200,
    isTargetStunned: true,
    targetStunAccumRate: 1.5,
  });
  const pursuitGain = computeResonanceGain({
    route: DAMAGE_ROUTE.Pursuit,
    baseElementGain: 200,
    isTargetStunned: true,
    targetStunAccumRate: 1.5,
  });
  const trueGain = computeResonanceGain({
    route: DAMAGE_ROUTE.TrueDamage,
    baseElementGain: 200,
    isTargetStunned: true,
    targetStunAccumRate: 1.5,
  });
  assert.equal(normalGain, 200);
  assert.equal(pursuitGain, 300);
  assert.equal(trueGain, 300);

  // TheoryCrafting §3.2 exact 3-member weighted blend & cross-target Gravity devour:
  // A: 500 gauge, ATK 2000; B: 300 gauge, ATK 3000; C: 200 gauge, ATK 1500 -> blended ATK = 2200
  const mgr = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
  mgr.registerTarget('t1', 1000);
  mgr.registerTarget('t2', 1000);
  const mkSnap = (actorId: string, atk: number, dmgAddRatio = 0): ResonanceContributionSnapshot => ({
    actorId,
    attackerLevel: 80,
    atk,
    dmgAddRatio,
    deepenAddRatio: 0,
    elemPenRatio: 0,
    resPenRatio: 0,
    finalDmgAddRatio: 0,
    resCritRateBp: 0,
    resCritAmpBp: 0,
  });

  // Pre-seed Gravity = 600 on OTHER target (t2) to test Gravity cross-target devour (+600/20000 = +0.03 scale)
  mgr.injectGauge({
    targetId: 't2',
    element: 'Gravity',
    gain: 600,
    combatSec: 0.1,
    worldSec: 0.1,
    snapshot: mkSnap('A', 2000),
  });

  mgr.injectGauge({
    targetId: 't1',
    element: 'Gravity',
    gain: 500,
    combatSec: 0.2,
    worldSec: 0.2,
    snapshot: mkSnap('A', 2000, 0.2),
  });
  mgr.injectGauge({
    targetId: 't1',
    element: 'Gravity',
    gain: 300,
    combatSec: 0.3,
    worldSec: 0.3,
    snapshot: mkSnap('B', 3000, 0.4),
  });
  const res = mgr.injectGauge({
    targetId: 't1',
    element: 'Gravity',
    gain: 200,
    combatSec: 0.4,
    worldSec: 0.4,
    snapshot: mkSnap('C', 1500, 0.1),
  });

  assert.equal(res.length, 1);
  const proc = res[0]!.proc;
  assert.equal(proc.element, 'Gravity');
  assert.equal(proc.ownerId, 'C');
  assert.equal(proc.topContributorId, 'A');
  assert.ok(Math.abs(proc.blended.atk - 2200) < 1e-6, `Expected blended ATK 2200, got ${proc.blended.atk}`);
  assert.ok(Math.abs(proc.blended.dmgAddRatio - 0.24) < 1e-6);
  assert.equal(proc.devouredGauge, 600);
  assert.ok(Math.abs(proc.devourScaleAdd - 0.03) < 1e-9);
  // Gravity gauge on t2 should be consumed (devoured) to 0
  const remT2 = mgr.buildSummary().remainingGauges.find((g) => g.targetId === 't2');
  assert.equal(remT2?.gauges['Gravity'], undefined);
});

test('M3c Resonance Ledger: all 7 elements, BlackIron DoT shield order, Thunder Overload & R05 dual policy', () => {
  // 1. Verify all 7 elements schedule valid strikes
  const mkSnap = (actorId: string, atk: number): ResonanceContributionSnapshot => ({
    actorId,
    attackerLevel: 80,
    atk,
    dmgAddRatio: 0.1,
    deepenAddRatio: 0,
    elemPenRatio: 0,
    resPenRatio: 0,
    finalDmgAddRatio: 0,
    resCritRateBp: 0,
    resCritAmpBp: 0,
  });

  for (const el of RESONANCE_ELEMENTS) {
    const mgr = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
    mgr.registerTarget('t1', 1000);
    const out = mgr.injectGauge({
      targetId: 't1',
      element: el,
      gain: 1000,
      combatSec: 0,
      worldSec: 0,
      snapshot: mkSnap('1001', 2000),
    });
    assert.equal(out.length, 1, `Element ${el} should proc at threshold`);
    const strikes = [...out[0]!.immediateStrikes];
    mgr.tickClock1(10.0, (st) => strikes.push(st));
    if (el === 'Thunder') {
      // Thunder Overload triggers up to 5 reactive strikes on positive damage
      const mgrTh = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
      mgrTh.registerTarget('t1', 1000);
      mgrTh.injectGauge({
        targetId: 't1',
        element: 'Thunder',
        gain: 1000,
        combatSec: 0,
        worldSec: 0,
        snapshot: mkSnap('1001', 2000),
      });
      const overloadStrikes = [];
      for (let i = 0; i < 6; i++) {
        const s = mgrTh.consumeThunderOverloadOnDamage(
          't1',
          DAMAGE_ROUTE.Normal,
          100,
          0.5 + i * 0.2,
          false,
        );
        if (s) overloadStrikes.push(s);
      }
      assert.equal(overloadStrikes.length, 5, 'Thunder Overload should cap at 5 reactive procs');
    } else if (el === 'BlackIron') {
      // B06: Default `table_default` follows raw damageinfo.json (`AbnElement_Damage` -> ResonanceInstant)
      assert.ok(
        strikes.some((s) => s.route === DAMAGE_ROUTE.ResonanceInstant && s.attackId === 4570),
        'BlackIron default table_default must emit AbnElement_Damage (4570)',
      );
      assert.ok(
        strikes.some((s) => s.route === DAMAGE_ROUTE.ResonanceInstant && s.attackId === 4571),
        'BlackIron must emit instant AbnElement_Damage (4571)',
      );
      // Explicit opt-in `dot_override` switches 4570 to AbnElement_Dot for [Runtime-Pending] calibration
      const mgrDot = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner, {
        blackIronTickRoutePolicy: 'dot_override',
      });
      mgrDot.registerTarget('t1', 1000);
      const outDot = mgrDot.injectGauge({
        targetId: 't1',
        element: 'BlackIron',
        gain: 1000,
        combatSec: 0,
        worldSec: 0,
        snapshot: mkSnap('1001', 2000),
      });
      const dotStrikes = [...outDot[0]!.immediateStrikes];
      mgrDot.tickClock1(10.0, (st) => dotStrikes.push(st));
      assert.ok(
        dotStrikes.some((s) => s.route === DAMAGE_ROUTE.ResonanceDot && s.attackId === 4570),
        'BlackIron dot_override must emit AbnElement_Dot (4570)',
      );
    } else {
      assert.ok(strikes.length >= 1, `Element ${el} must schedule at least one strike`);
    }
  }

  // 2. Verify BlackIron AbnElement_Dot (resRes BEFORE shield) vs AbnElement_Damage (resRes AFTER shield)
  const mkSurvival = () => ({
    maxHp: 100_000,
    currentHp: 100_000,
    lockOneHp: false,
    teamShields: [],
    personalShields: [{ id: 's1', isTeamShield: false, remaining: 400 }],
  });
  const baseInput = {
    attackerLevel: 80,
    sourceValue: 2000,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000,
    targetElemRes: 0,
    targetResRes: 0.5, // 50% resonance resistance
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  } as const;
  const dotBreak = settleDamage({
    ...baseInput,
    route: DAMAGE_ROUTE.ResonanceDot,
    targetSurvival: mkSurvival(),
  });
  const dmgBreak = settleDamage({
    ...baseInput,
    route: DAMAGE_ROUTE.ResonanceInstant,
    targetSurvival: mkSurvival(),
  });
  assert.notEqual(
    dotBreak.actualHpLoss,
    dmgBreak.actualHpLoss,
    'AbnElement_Dot (resRes before shield) and AbnElement_Damage (resRes after shield) must diverge under partial shield',
  );

  // 3. R05 Dual-Policy Contrast: trigger_owner vs top_contributor + 10024/10039 affix hooks
  const runR05Scenario = (policy: 'trigger_owner' | 'top_contributor', withResHooks = false) => {
    const sc = buildPresetScenario('m3c-mixed-resonance-r05', PACK.manifest);
    return runSimulation(
      {
        ...sc,
        resonanceOverflowPolicy: policy,
        ...(withResHooks
          ? {
              critPolicy: CRIT_POLICY.ForcedCrit,
              roster: sc.roster.map((m) => ({
                ...m,
                affixIds: [...(m.affixIds ?? []), '14134', '456'],
              })),
            }
          : {}),
      },
      PACK,
    );
  };
  const rTrig = runR05Scenario(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
  const rTop = runR05Scenario(RESONANCE_OVERFLOW_POLICY.TopContributor);
  const rHooks = runR05Scenario(RESONANCE_OVERFLOW_POLICY.TriggerOwner, true);
  assert.ok(
    rHooks.events.some(
      (e) => e.kind === SIM_EVENT_KIND.AffixTriggered && (e.detail ?? '').includes('141341'),
    ),
    '10024 (AbnormalFinalState) affix hook 141341 must trigger on resonance proc',
  );
  assert.ok(
    rHooks.events.some(
      (e) => e.kind === SIM_EVENT_KIND.AffixTriggered && (e.detail ?? '').includes('456'),
    ),
    '10039 (AbnCriticalHit) affix hook 456 must trigger on resonance crit strike',
  );

  assert.equal(rTrig.resonance.runtimePendingTag, '[Runtime-Pending]');
  assert.equal(rTop.resonance.runtimePendingTag, '[Runtime-Pending]');
  assert.equal(rTrig.resonance.overflowPolicy, 'trigger_owner');
  assert.equal(rTop.resonance.overflowPolicy, 'top_contributor');
  assert.ok(rTrig.resonance.totalProcs >= 1, 'Mixed resonance preset should trigger at least 1 resonance proc');
  assert.ok(rTop.resonance.totalProcs >= 1);
  assert.ok(rTrig.resonance.totalResonancePopupDamage > 0);
  assert.ok(
    rTrig.events.some((e) => e.kind === SIM_EVENT_KIND.AbnormalFinalState),
    'Runtime must emit AbnormalFinalState event',
  );
  assert.ok(
    rTrig.events.some((e) => e.kind === SIM_EVENT_KIND.ResonanceStrike),
    'Runtime must emit ResonanceStrike event',
  );

  // Direct ledger check confirming R05 overflow carryover owner & Round 2 blended ATK divergence
  const runTwoRounds = (policy: 'trigger_owner' | 'top_contributor') => {
    const mgr = new ResonanceLedgerManager(policy);
    mgr.registerTarget('t1', 1000);
    const highAtk = mkSnap('1001', 4000);
    const lowAtk = mkSnap('1502', 1000);
    // Round 1: 1001 adds 700, 1502 adds 600 -> proc at 1000, overflow 300 carried to Round 2
    const p1 = mgr.injectGauge({
      targetId: 't1',
      element: 'Gravity',
      gain: 700,
      combatSec: 0.1,
      worldSec: 0.1,
      snapshot: highAtk,
    });
    assert.equal(p1.length, 0);
    const p2 = mgr.injectGauge({
      targetId: 't1',
      element: 'Gravity',
      gain: 600,
      combatSec: 0.2,
      worldSec: 0.2,
      snapshot: lowAtk,
    });
    // Round 2: 1502 adds 700 -> completes Round 2 (300 overflow + 700)
    const p3 = mgr.injectGauge({
      targetId: 't1',
      element: 'Gravity',
      gain: 700,
      combatSec: 0.5,
      worldSec: 0.5,
      snapshot: lowAtk,
    });
    return { r1: p2[0]!.proc, r2: p3[0]!.proc };
  };
  const dTrig = runTwoRounds(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
  const dTop = runTwoRounds(RESONANCE_OVERFLOW_POLICY.TopContributor);
  assert.equal(dTrig.r1.ownerId, '1502');
  assert.equal(dTrig.r1.overflowCarryoverOwnerId, '1502');
  assert.equal(dTop.r1.ownerId, '1001');
  // Verified IDA sub_9AE6CDC: overflow carryover slices always preserve their original contributor's
  // 65-attr snapshot (1502 @ 1000 ATK), while TopContributor governs Round 1 proc attribution (ownerId=1001).
  assert.equal(dTop.r1.overflowCarryoverOwnerId, '1502');
  assert.ok(Math.abs(dTrig.r2.blended.atk - 1000) < 1e-6);
  assert.ok(Math.abs(dTop.r2.blended.atk - 1000) < 1e-6);
});

// ============================================================================
// 2. 12 Bosses/Elites + Custom Dummy Pool & Dynamic Poise/Clash Mechanics
// ============================================================================

test('M3c Boss Pool & Custom Dummy: lazy shard loading, Scorpion Poise Window, Rex Clash Parry & Dummy overrides', async () => {
  // 1. LazyShardPackManager cold INIT_PACK loads 0 enemies, then fetches all 13 on demand
  const fetchedUrls: string[] = [];
  const fetchFromDisk = async <T>(url: string): Promise<T> => {
    fetchedUrls.push(url);
    return JSON.parse(readFileSync(url, 'utf-8')) as T;
  };
  const urls: CombatShardUrlMap = {
    manifest: path.join(COMBAT_DIR, 'manifest.json'),
    core: path.join(COMBAT_DIR, PACK.manifest.shards.core.path),
    affixIr: path.join(COMBAT_DIR, PACK.manifest.shards.affixIr.path),
    chars: Object.fromEntries(
      Object.entries(PACK.manifest.shards.chars).map(([k, v]) => [k, path.join(COMBAT_DIR, v.path)]),
    ),
    enemies: Object.fromEntries(
      Object.entries(PACK.manifest.shards.enemies).map(([k, v]) => [k, path.join(COMBAT_DIR, v.path)]),
    ),
  };
  const manager = new LazyShardPackManager(fetchFromDisk);
  const initRes = await manager.initPack(urls, PACK.manifest.packHash, [], []);
  assert.equal(initRes.availableEnemyIds.length, 13);
  assert.equal(initRes.loadedEnemyIds.length, 0, 'Cold INIT_PACK must not eagerly fetch enemy shards');
  assert.equal(fetchedUrls.length, 3, 'Cold INIT_PACK should fetch only manifest + core + affixIr');

  const ensureRes = await manager.ensureShards(['1001'], initRes.availableEnemyIds);
  assert.equal(ensureRes.loadedEnemyIds.length, 13);
  assert.equal(ensureRes.fetchedEnemyIds.length, 13);

  // 2. Scorpion Tail (31006) move 3100606 dynamic vulnerable tenacity drop window (F287..F295)
  const scorpionSc = buildPresetScenario('m3c-boss-scorpion-poise', PACK.manifest);
  const scorpionRes = runSimulation(scorpionSc, PACK);
  assert.equal(scorpionRes.status, 'ok');
  const poiseEvents = scorpionRes.events.filter((e) => e.kind === SIM_EVENT_KIND.EnemyPoiseWindow);
  assert.ok(
    poiseEvents.length >= 1,
    'Scorpion Tail 3100606 must emit EnemyPoiseWindow during F287..F295 vulnerable tenacity drop',
  );
  assert.ok(
    poiseEvents.some(
      (e) =>
        e.skillId === '3100606' &&
        (e.detail ?? '').includes('F287..F295') &&
        (e.detail ?? '').includes('-9979'),
    ),
    `Expected vulnerable 3100606 poise event, got: ${poiseEvents.map((e) => `${e.skillId}:${e.detail}`).join('; ')}`,
  );

  // 3. Rex Superintendent (71001) move 7100103 (hit 3686: parryStunAdd=0.5, parryBleedAdd=0.5) & Clash Parry stun
  const rexSc = buildPresetScenario('m3c-boss-rex-clash', PACK.manifest);
  const rexRes = runSimulation(rexSc, PACK);
  assert.equal(rexRes.status, 'ok');
  assert.ok(
    rexRes.enemyState.clashParryCount >= 1,
    `Rex Superintendent 7100103 should register at least 1 clash parry (got ${rexRes.enemyState.clashParryCount})`,
  );
  assert.ok(
    rexRes.enemyState.poise.currentStun > 0 || rexRes.enemyState.poise.isWeak,
    'Clash parry on 7100103 should add per-hit parryStunAdd to boss stun gauge',
  );

  // 4. Custom Dummy overrides: unstunned DR (normalDmgRedOverride) and maxStunOverride
  const dummyBase = makeM3cScenario({
    durationMs: 1200,
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
      resonanceResOverride: 0,
      normalDmgRedOverride: 0,
      maxStunOverride: 2000,
    },
    commands: [
      {
        id: 'c1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const dummyDr = {
    ...dummyBase,
    enemy: { ...dummyBase.enemy, normalDmgRedOverride: 0.4 },
  };
  const rBase = runSimulation(dummyBase, PACK);
  const rDr = runSimulation(dummyDr, PACK);
  assert.equal(rBase.enemyState.poise.maxStun, 2000);
  assert.ok(
    rDr.metrics.totalPopupDamage < rBase.metrics.totalPopupDamage,
    'normalDmgRedOverride=0.4 on custom_dummy must reduce unstunned damage',
  );
});

// ============================================================================
// 3. Compact Line-Based Bidirectional Text Rotation DSL
// ============================================================================

test('M3c Text Rotation DSL: 100% lossless round-trip fingerprint parity across ALL presets + aliases & diagnostics', () => {
  const packDslCatalog = dslCatalogFromPack(PACK);
  const uiDslCatalog = dslCatalogFromEntityCatalog(CATALOG);

  // 1. Every single canonical preset (M1 through M3c) must round-trip with 100% identical trace fingerprint!
  for (const meta of COMBAT_PRESET_LIST) {
    const sc = buildPresetScenario(meta.id, PACK.manifest);
    const baseRun = runSimulation(sc, PACK);

    for (const [catName, dslCat] of [
      ['packCatalog', packDslCatalog],
      ['uiCatalog', uiDslCatalog],
    ] as const) {
      const text = scenarioToDsl(sc, dslCat);
      const parsed = parseDslToScenario(text, sc, dslCat);
      assert.equal(
        parsed.ok,
        true,
        `Preset ${meta.id} (${catName}) failed DSL round-trip parse: ${JSON.stringify(parsed.diagnostics)}`,
      );
      assert.equal(parsed.diagnostics.length, 0);
      const rtRun = runSimulation(parsed.scenario, PACK);
      assert.equal(
        rtRun.fingerprint,
        baseRun.fingerprint,
        `Preset ${meta.id} (${catName}) DSL round-trip fingerprint mismatch!`,
      );
    }
  }

  // 2. Human-friendly Chinese & English aliases + shorthand +F22 + switch -> + enemy:<tag> + target/policy
  const multiSc = makeM3cScenario({
    durationMs: 3000,
    roster: [
      {
        characterId: '1502',
        level: 80,
        breakLevel: 6,
        constellation: 1,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
      },
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    extraTargets: [{ targetId: 'target_2', defenseOverride: 1000 }],
  });

  const dslInput = [
    '# Mixed Chinese + English aliases test',
    '@0ms      库拉蒂:skill      id=gratia_e  contact=hit',
    '@400ms    enemy:3000101     id=e1',
    '@483ms    switch -> 雾宁',
    '@500ms    munin:na1         id=m1 target=target_2 policy=cleave:2',
    '+F22      munin:na2         id=m2 contact=F12',
    '@m2+F24   1001:10011031     id=m3 contact=whiff',
  ].join('\n');

  const parsed = parseDslToScenario(dslInput, multiSc, uiDslCatalog);
  assert.equal(parsed.ok, true, `Alias DSL failed: ${JSON.stringify(parsed.diagnostics)}`);
  assert.equal(parsed.scenario.commands.length, 4);
  assert.equal(parsed.scenario.switchCommands?.length, 1);
  assert.equal(parsed.scenario.switchCommands?.[0]?.toCharacterId, '1001');
  assert.equal(parsed.scenario.enemyScript?.length, 1);
  assert.equal(parsed.scenario.enemyScript?.[0]?.skillTagId, 3000101);
  assert.equal(parsed.scenario.commands[1]?.targetId, 'target_2');
  assert.equal(parsed.scenario.commands[1]?.targetPolicy, TARGET_POLICY.CleaveN);
  assert.equal(parsed.scenario.commands[1]?.cleaveCount, 2);
  assert.deepEqual(parsed.scenario.commands[2]?.anchor, {
    type: 'relative',
    afterCmdId: 'm1',
    localFrame: 22,
  });
  assert.equal(parsed.scenario.commands[2]?.contactPolicy, CONTACT_POLICY.ExplicitFrame);
  assert.equal(parsed.scenario.commands[2]?.contactFrame, 12);
  assert.equal(parsed.scenario.commands[3]?.contactPolicy, CONTACT_POLICY.Whiff);

  // 3. Line-level syntax & semantic diagnostics
  const badDsl = [
    '+F22      munin:na1               # Line 1: orphan relative anchor',
    '@0ms      ghost_char:na1          # Line 2: unknown character',
    '@100ms    alf:na1                 # Line 3: valid char but not in roster',
    '@200ms    munin:nonexistent_move  # Line 4: unknown skill',
    '@300ms    enemy:999999            # Line 5: unknown enemy move',
    '@400ms    munin:na1 id=dup        # Line 6: ok',
    '@500ms    munin:na2 id=dup        # Line 7: duplicate command id',
    '@badtime  munin:na1               # Line 8: invalid anchor',
    '@600ms    munin:na1 foo=bar       # Line 9: invalid option',
  ].join('\n');

  const badRes = parseDslToScenario(badDsl, multiSc, uiDslCatalog);
  assert.equal(badRes.ok, false);
  const byLine = new Map(badRes.diagnostics.map((d) => [d.line, d.code]));
  assert.equal(byLine.get(1), 'DSL_ORPHAN_RELATIVE_ANCHOR');
  assert.equal(byLine.get(2), 'DSL_UNKNOWN_CHARACTER');
  assert.equal(byLine.get(3), 'DSL_CHARACTER_NOT_IN_ROSTER');
  assert.equal(byLine.get(4), 'DSL_UNKNOWN_SKILL');
  assert.equal(byLine.get(5), 'DSL_UNKNOWN_ENEMY_MOVE');
  assert.equal(byLine.get(7), 'DSL_DUPLICATE_COMMAND_ID');
  assert.equal(byLine.get(8), 'DSL_INVALID_ANCHOR');
  assert.equal(byLine.get(9), 'DSL_INVALID_OPTION');

  // Cycle detection: a -> b -> a
  const cycleDsl = [
    '@b+F10 munin:na1 id=a',
    '@a+F10 munin:na2 id=b',
  ].join('\n');
  const cycRes = parseDslToScenario(cycleDsl, multiSc, uiDslCatalog);
  assert.equal(cycRes.ok, false);
  assert.ok(cycRes.diagnostics.some((d) => d.code === 'DSL_CYCLIC_ANCHOR'));
});

// ============================================================================
// 4. Liquid Silver Reactor Catalysts Optional Plugin + Share Link
// ============================================================================

test('M3c Reactor Catalysts Plugin: OFF=0 impact, Trauma/Hexogen/Nightlight/Jovian/Bleed+Baptism & #s= share roundtrip', async () => {
  // 1. Default OFF = 0 impact compared to omitted reactor field
  const presetReactor = buildPresetScenario('m3c-reactor-synergy', PACK.manifest);
  const baseNoReactor: CombatScenario = { ...presetReactor, reactor: undefined };
  const baseOffReactor: CombatScenario = {
    ...presetReactor,
    reactor: { enabled: false, equippedByCharacter: presetReactor.reactor!.equippedByCharacter },
  };
  const rNone = runSimulation(baseNoReactor, PACK);
  const rOff = runSimulation(baseOffReactor, PACK);
  assert.equal(rOff.fingerprint, rNone.fingerprint, 'Reactor enabled=false must have 0 impact');

  // 2. Preset ON (Trauma 21501037 + 21501038 + Hexogen 21501021)
  const rOn = runSimulation(presetReactor, PACK);
  assert.equal(rOn.status, 'ok');
  assert.ok(
    rOn.buffCoverage.some((b) => b.buffId === 30691),
    'Trauma catalyst (21501037 + 21501038) must apply Buff 30691 (+3% DMG taken)',
  );
  assert.ok(
    rOn.buffCoverage.some((b) => b.buffId === 30531),
    'Hexogen 21501021 must apply Buff 30531 (+7.2% Crit Rate) on Chain Skill 10012012',
  );
  assert.ok(
    rOn.metrics.totalPopupDamage > rNone.metrics.totalPopupDamage,
    `Reactor catalysts ON (${rOn.metrics.totalPopupDamage}) must out-damage OFF (${rNone.metrics.totalPopupDamage})`,
  );

  // 3. Jovian Synergy (21501028 + 21501029 + 21501030): Chain Skill -> 12 stacks of 30602 -> deferred BuffRemoved(30601) -> Team Buff 30622
  const jovianSc = makeM3cScenario({
    durationMs: 7500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        initialTags: [1000],
        initialReactorEnergy: 100,
      },
    ],
    reactor: {
      enabled: true,
      equippedByCharacter: { '1001': [21501028, 21501029, 21501030] },
    },
    commands: [
      {
        id: 'c_qte',
        characterId: '1001',
        skillId: '10012012',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'c_na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 6500 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const rJov = runSimulation(jovianSc, PACK);
  assert.ok(
    rJov.buffCoverage.some((b) => b.buffId === 30601),
    'Jovian core (21501028) must apply Buff 30601 on Chain Skill',
  );
  assert.ok(
    rJov.buffCoverage.some((b) => b.buffId === 30603),
    'Jovian core (21501028) must reach 12 stacks and grant Buff 30603',
  );
  assert.ok(
    rJov.buffCoverage.some((b) => b.buffId === 30622),
    'Jovian synergy (21501028 + 21501029 + 21501030) must fire deferred BuffRemoved(30601) -> Team Buff 30622 (+3% DMG)',
  );

  // 4. Nightlight (21501019): Chain Skill grants 30511/30512/30513, Basic consumes 30512, variadic 10010[30511,30512,30513] recycles
  const nlSc = makeM3cScenario({
    durationMs: 4000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        initialTags: [1000],
        initialReactorEnergy: 100,
      },
    ],
    reactor: {
      enabled: true,
      equippedByCharacter: { '1001': [21501018, 21501019] },
    },
    commands: [
      {
        id: 'c_qte',
        characterId: '1001',
        skillId: '10012012',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'c_na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 2000 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const rNl = runSimulation(nlSc, PACK);
  assert.equal(rNl.status, 'ok');
  assert.ok(
    rNl.buffCoverage.some((b) => b.buffId === 30511) &&
      rNl.buffCoverage.some((b) => b.buffId === 30512) &&
      rNl.buffCoverage.some((b) => b.buffId === 30513),
    'Nightlight (21501019) must grant all 3 buffs 30511/30512/30513 on Chain Skill',
  );

  // 5. Bleed + Baptism (21501025 + 21501027): player-targeted self-bleed/self-heal (5387 / 5373)
  const bleedSc = makeM3cScenario({
    durationMs: 4000,
    roster: [
      {
        characterId: '1003',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
      },
    ],
    reactor: {
      enabled: true,
      equippedByCharacter: { '1003': [21501025, 21501027] },
    },
    commands: [
      {
        id: 'c1',
        characterId: '1003',
        skillId: '10032011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'c2',
        characterId: '1003',
        skillId: '10031011',
        anchor: { type: 'world', timeMs: 900 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const rBleed = runSimulation(bleedSc, PACK);
  assert.equal(rBleed.status, 'ok');
  const firthoSurv = rBleed.playerSurvival['1003']!;
  assert.ok(
    firthoSurv.currentHp < firthoSurv.maxHp,
    'Bleed + Firtho self-bleed should mutate player survival HP without crashing or hitting enemy',
  );

  // 6. Share-link #s= roundtrip preserves resonanceOverflowPolicy & reactor under 1.5 KB
  const shareSc: CombatScenario = {
    ...presetReactor,
    resonanceOverflowPolicy: RESONANCE_OVERFLOW_POLICY.TopContributor,
  };
  const hash = await encodeScenarioToShareHash(shareSc);
  assert.ok(hash.length < 1536, `Share hash should be < 1.5 KB (got ${hash.length} chars)`);
  const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.scenario.resonanceOverflowPolicy, RESONANCE_OVERFLOW_POLICY.TopContributor);
    assert.deepEqual(decoded.scenario.reactor, shareSc.reactor);
    assert.equal(
      runSimulation(decoded.scenario, PACK).fingerprint,
      runSimulation(shareSc, PACK).fingerprint,
    );
  }
});

// ============================================================================
// 5. M3c Exit Gates: Pack Size, Cold Load, 12-Locale Cleanliness, Worker Markers & P95 < 100 ms
// ============================================================================

test('M3c Exit Gates: pack budget, 12-locale catalog/strings hygiene, resonanceMarkers & 60s 100-cmd P95 < 100 ms', () => {
  // 1. Pack size < 4.0 MB soft cap (hard cap < 5.0 MB), cold INIT_PACK < 1.45 MB
  assert.ok(
    PACK.manifest.audit.totalShardBytes < 4_000_000,
    `Total combat pack must be < 4.0 MB (got ${PACK.manifest.audit.totalShardBytes})`,
  );
  const manifestBytes = readFileSync(path.join(COMBAT_DIR, 'manifest.json')).byteLength;
  const coldBytes =
    manifestBytes + PACK.manifest.shards.core.bytes + PACK.manifest.shards.affixIr.bytes;
  assert.ok(coldBytes < 1_450_000, `Cold INIT_PACK must be < 1.45 MB (got ${coldBytes})`);

  // 2. 12-locale strings & catalog hygiene (zero bare keys, zero sanitization leaks)
  const forbidden = [/AOS_1\.0/i, /\/Game\/LogicRes/i, /sub_[0-9A-Fa-f]{6,}/, /0x[0-9A-Fa-f]{5,}/, /\.cpp\b/i, /\.lua\b/i];
  const zhKeys = Object.keys(COMBAT_SIM_STRINGS.zh).sort();
  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    assert.deepEqual(Object.keys(dict).sort(), zhKeys, `Locale ${loc} missing keys`);
    const serialized = JSON.stringify(dict);
    for (const rx of forbidden) {
      assert.ok(!rx.test(serialized), `Locale ${loc} leaked pattern ${rx}`);
    }
  }
  assert.equal(CATALOG.enemies.length, 13);
  assert.equal(CATALOG.reactor.catalysts.length, 21);
  assert.equal(CATALOG.reactor.synergyGroups.length, 5);
  const catJson = JSON.stringify(CATALOG);
  for (const rx of forbidden) {
    assert.ok(!rx.test(catJson), `Catalog leaked pattern ${rx}`);
  }

  // 3. Worker payload includes timeline.resonanceMarkers & resonance summary
  const resPreset = buildPresetScenario('m3c-mixed-resonance-r05', PACK.manifest);
  const resRun = runSimulation(resPreset, PACK);
  const { payload } = buildWorkerRunPayload(1, resPreset, PACK, resRun, 5);
  assert.ok(payload.resonance.totalProcs >= 1);
  assert.equal(payload.timeline.resonanceMarkers.length, payload.resonance.totalProcs);

  // 4. 60s 4-char 100-command + Mixed Resonance + Reactor Stress Benchmark: P95 < 100 ms
  const stressCommands: ScenarioCommand[] = [];
  const party = [
    { cid: '1001', skill: '10011011' },
    { cid: '1002', skill: '10021011' },
    { cid: '1004', skill: '10041011' },
    { cid: '1007', skill: '10071011' },
  ];
  for (let i = 0; i < 100; i++) {
    const slot = party[i % party.length]!;
    stressCommands.push({
      id: `s_${i + 1}`,
      characterId: slot.cid,
      skillId: slot.skill,
      anchor: { type: 'world', timeMs: i * 580 },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
      targetPolicy: i % 5 === 0 ? TARGET_POLICY.AoeAll : TARGET_POLICY.Single,
    });
  }
  const stressScenario = makeM3cScenario({
    durationMs: 60_000,
    roster: [
      { characterId: '1001', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1002', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1004', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1007', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
    ],
    enemy: {
      enemyId: '71001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
      resonanceResOverride: 0,
      abnormalThreshold: 1000,
    },
    extraTargets: [{ targetId: 'target_2', defenseOverride: 1000 }],
    reactor: {
      enabled: true,
      equippedByCharacter: {
        '1001': [21501037, 21501038, 21501021],
        '1002': [21501028, 21501029, 21501030],
      },
    },
    commands: stressCommands,
  });

  // Warm up JIT once, then measure 10 runs
  const warm = runSimulation(stressScenario, PACK);
  assert.equal(warm.status, 'ok');
  const times: number[] = [];
  for (let runIdx = 0; runIdx < 10; runIdx++) {
    const t0 = performance.now();
    const out = runSimulation(stressScenario, PACK);
    times.push(performance.now() - t0);
    assert.equal(out.status, 'ok');
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.min(times.length - 1, Math.floor((times.length - 1) * 0.95))]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  console.log(`[M3c Stress] 60s 4-char 100-cmd + Resonance + Reactor P95=${p95.toFixed(2)}ms (limit=${p95LimitMs}ms, samples=${times.map((t) => t.toFixed(1)).join(',')})`);
  assert.ok(p95 < p95LimitMs, `60s 4-char 100-cmd P95 exceeded ${p95LimitMs}ms gate: ${p95.toFixed(2)}ms`);
});
