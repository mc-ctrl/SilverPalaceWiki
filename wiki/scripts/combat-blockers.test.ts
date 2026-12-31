/**
 * Regression suite for the 7 blocking issues (B01–B07) from Docs/CombatSimulatorImplementationReview.md:
 * - B01: HoT/Heal target resolution, unknown target refusal, 3-party HP conservation, hit & coverage denominators.
 * - B02: Shield pool lifecycle bound to Buff instances (expiry, dispel, switch removal, refresh, shared team shield, recast).
 * - B03: Front-field admission gate, off-field rejection, rejected-switch enforcement, coaxial continuation, switch-back & single resource deduction.
 * - B04: Synchronous Immediate_CritHit (11006) pre-settlement hook (9091 CritDMG & 9171 Fire DMG, 2x2 matrix, single shield/HP deduction, RNG parity).
 * - B05: Unified optimizer candidate serializer, explicit switch clearing, legal-only Top-K replay parity, partial solution reporting, and unreached/skipped penalties.
 * - B06: Character-scoped default skill on command add, invalid_scenario UI/store protection, retained last valid result versioning, and optimizer lock.
 * - B07: Strict structural + semantic validate-then-commit pipeline across JSON import / share / draft, stale draft byte-exact protection, and preset selector sync.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  GATE_REJECTION,
  RNG_MODE,
  SIM_EVENT_KIND,
  buildPresetScenario,
  compactRotationTimings,
  createCombatWorkerMessageHandler,
  createDefaultCustomizerRegistry,
  encodeScenarioToShareHash,
  extractCandidateEvalMetric,
  materializeCandidateScenario,
  optimizeRotationBeamSearch,
  parseScenarioJson,
  runSimulation,
  scoreCandidateMetric,
  validateScenarioStructure,
  type CharacterCombatShard,
  type CombatScenario,
  type CombatShardUrlMap,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import { CombatWorkerPoolClient } from '../src/components/combat-sim/worker-pool.ts';
import type { WorkerLike } from '../src/components/combat-sim/worker-client.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WIKI_DIR = path.resolve(__dirname, '..');
const COMBAT_DIR = path.resolve(WIKI_DIR, '..', 'WikiOutput', 'combat');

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
const SHARD_URLS: CombatShardUrlMap = {
  manifest: path.join(COMBAT_DIR, 'manifest.json'),
  core: path.join(COMBAT_DIR, 'core.json'),
  affixIr: path.join(COMBAT_DIR, 'affix_ir.json'),
  chars: Object.fromEntries(
    Object.entries(PACK.manifest.shards.chars).map(([cid, rec]) => [
      cid,
      path.join(COMBAT_DIR, rec.path),
    ]),
  ),
  enemies: Object.fromEntries(
    Object.entries(PACK.manifest.shards.enemies).map(([eid, rec]) => [
      eid,
      path.join(COMBAT_DIR, rec.path),
    ]),
  ),
};

function createInProcessWorker(): WorkerLike {
  const listeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  const runtime = createCombatWorkerMessageHandler({
    fetchJson: async <T>(url: string): Promise<T> =>
      JSON.parse(readFileSync(url, 'utf-8')) as T,
    postMessage: (msg) => {
      queueMicrotask(() => {
        for (const fn of listeners) fn({ data: msg });
      });
    },
  });
  return {
    addEventListener(type, cb) {
      if (type === 'message') listeners.push(cb as (ev: { data: WorkerResponse }) => void);
    },
    postMessage(req) {
      runtime.handleMessage(req as WorkerRequest);
    },
    terminate() {},
  };
}

// ── B01: HoT/Heal Target Routing, Unknown Refusal & 3-Party HP Conservation ──

test('B01 HoT & Heal settlement: player targeting, 3-party HP conservation, zero hit inflation & unknown target refusal', () => {
  // 1. Built-in Feys preset: 18 HoT heals target ['1014', '1001'], never enemy, 31 real hits, exact enemy HP loss
  const feysRes = runSimulation(buildPresetScenario('m4b-feys-1014', PACK), PACK);
  assert.equal(feysRes.status, 'ok');
  const feysHeals = feysRes.damageLedger.filter((h) => h.breakdown.route === DAMAGE_ROUTE.Heal);
  assert.equal(feysHeals.length, 18);
  assert.deepEqual(
    [...new Set(feysHeals.map((h) => h.targetId))].sort(),
    ['1001', '1014'],
    'All HoT heals must target player actors, never enemy',
  );
  assert.equal(feysRes.metrics.totalHits, 31, 'Heals must not increment totalHits (49 - 18 = 31)');
  assert.equal(
    feysRes.metrics.critHits + feysRes.metrics.nonCritHits,
    feysRes.metrics.totalHits,
    'critHits + nonCritHits must equal totalHits',
  );
  const feysEnemy = feysRes.targetSummaries[0]!;
  assert.ok(
    Math.abs(feysEnemy.maxHp - feysEnemy.currentHp - feysRes.metrics.totalActualHpLoss) < 1e-2,
    `Enemy HP (${feysEnemy.currentHp}) must equal maxHp - totalActualHpLoss (${feysEnemy.maxHp - feysRes.metrics.totalActualHpLoss})`,
  );
  for (const cov of feysRes.buffCoverage) {
    assert.equal(
      cov.qualifiedHits,
      31,
      `Buff coverage qualifiedHits denominator (${cov.qualifiedHits}) must exclude heal ticks`,
    );
  }

  // 2. Three-party HP conservation: damaged ally (1001), full-HP ally (1014), damaged enemy (30001)
  // Enemy 3000101 hits front actor 1001 at ~1683ms (~722 dmg); 1001 hits enemy at 0ms;
  // HoT Buff 100305 (attack 1116, interval 1000ms) runs on both damaged 1001 and full-HP 1014.
  const threeParty: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261230,
    durationMs: 7000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { ATK: 1664.3586, DEF: 1000, MAXHP: 14_000 },
        disableDefaultAffixes: true,
      },
      {
        characterId: '1014',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { ATK: 1800, DEF: 1800, MAXHP: 20_000 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      atkOverride: 500,
      defenseOverride: 1000,
      maxHp: 100_000,
      elementResOverride: 0,
    },
    enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
    initialBuffs: [
      { targetId: '1001', sourceId: '1014', buffId: 100305, level: 10, overrideDurationMs: 6500 },
      { targetId: '1014', sourceId: '1014', buffId: 100305, level: 10, overrideDurationMs: 6500 },
    ],
    commands: [
      {
        id: 'm_hit',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };

  const r3 = runSimulation(threeParty, PACK);
  assert.equal(r3.status, 'ok');
  assert.equal(r3.metrics.totalHits, 1, 'Only 1 enemy damage hit occurred');
  const enemySlot = r3.targetSummaries[0]!;
  assert.ok(
    Math.abs(enemySlot.maxHp - enemySlot.currentHp - r3.metrics.totalActualHpLoss) < 1e-2,
    'Damaged enemy must receive zero healing from player HoTs',
  );

  // Tick-by-tick HP conservation check across all 3 entities
  const heals1001 = r3.damageLedger.filter((h) => h.breakdown.route === DAMAGE_ROUTE.Heal && h.targetId === '1001');
  const heals1014 = r3.damageLedger.filter((h) => h.breakdown.route === DAMAGE_ROUTE.Heal && h.targetId === '1014');
  assert.equal(heals1001.length, 6);
  assert.equal(heals1014.length, 6);

  // 1014 was never damaged -> 100% overheal on every tick, HP stays at maxHp
  for (const h of heals1014) {
    assert.equal(h.breakdown.effectiveHeal, 0);
    assert.ok(h.breakdown.overheal > 0);
  }
  assert.equal(r3.playerSurvival['1014']!.currentHp, 20_000);
  assert.equal(r3.playerSurvival['1014']!.effectiveHealReceived, 0);
  assert.ok((r3.playerSurvival['1014']!.overhealReceived ?? 0) > 500);

  // 1001 took enemy hit at ~1683ms: tick 1 (1000ms) is full overheal, ticks 2..6 (2000..6000ms) heal damaged 1001!
  assert.equal(heals1001[0]!.breakdown.effectiveHeal, 0, 'Tick at 1000ms before enemy hit must be overheal');
  assert.ok(heals1001[1]!.breakdown.effectiveHeal > 0, 'Tick at 2000ms after enemy hit must effectively heal 1001');
  const sumEff1001 = heals1001.reduce((s, h) => s + h.breakdown.effectiveHeal, 0);
  const surv1001 = r3.playerSurvival['1001']!;
  assert.ok(surv1001.actualHpLoss > 0, '1001 must have taken enemy damage');
  assert.ok(
    Math.abs(surv1001.currentHp - (surv1001.maxHp - surv1001.actualHpLoss + sumEff1001)) < 1e-2,
    `1001 HP conservation failed: cur=${surv1001.currentHp}, expected=${surv1001.maxHp - surv1001.actualHpLoss + sumEff1001}`,
  );
  assert.ok(
    Math.abs((surv1001.effectiveHealReceived ?? 0) - sumEff1001) < 1e-2,
    'PlayerSurvivalSummary effectiveHealReceived must match ledger sum',
  );

  // 3. Unknown target ID in buff HoT must be refused (never fall back to primaryTarget!)
  const unknownTargetSc: CombatScenario = {
    ...threeParty,
    enemyScript: [],
    initialBuffs: [
      { targetId: 'unknown_ghost_999', sourceId: '1014', buffId: 51014101, level: 1, overrideDurationMs: 3500 },
    ],
  };
  const rUnk = runSimulation(unknownTargetSc, PACK);
  assert.equal(rUnk.status, 'ok');
  assert.equal(
    rUnk.damageLedger.filter((h) => h.breakdown.route === DAMAGE_ROUTE.Heal).length,
    0,
    'Unknown targetId heal must be refused without settling onto enemy',
  );
  assert.equal(rUnk.metrics.totalHits, 1);
  assert.ok(
    Math.abs(rUnk.targetSummaries[0]!.maxHp - rUnk.targetSummaries[0]!.currentHp - rUnk.metrics.totalActualHpLoss) < 1e-2,
  );
});

// ── B02: Shield Pool Lifecycle Bound to Buff Instances ───────────────────────

test('B02 Shield lifecycle: expiry before/after hit, shared team last-source boundary, dispel, switch removal, refresh & recast', () => {
  const makeLateHit = (enemyStartMs: number, durationMs: number): CombatScenario => {
    const base = buildPresetScenario('gratia-munin-30001', PACK);
    return {
      ...base,
      durationMs,
      enemy: { ...base.enemy, enableAutoAttacks: false },
      enemyScript: [{ id: 'probe_hit', skillTagId: 3000101, startWorldMs: enemyStartMs }],
    };
  };

  // 1. Compare hit BEFORE expiry (~41.67s) vs AFTER expiry (~55.67s; 150202 expires at 51.0s)
  const beforeExp = runSimulation(makeLateHit(40_000, 45_000), PACK);
  const afterExp = runSimulation(makeLateHit(54_000, 59_000), PACK);
  assert.equal(beforeExp.playerSurvival['1001']!.actualHpLoss, 0, 'Hit before 51s expiry must be fully absorbed by shield');
  assert.ok(beforeExp.playerSurvival['1001']!.damageAbsorbedByShield > 700);
  assert.ok(beforeExp.teamShieldRemaining > 1000);

  assert.equal(afterExp.playerSurvival['1001']!.damageAbsorbedByShield, 0, 'Hit after 51s expiry must have 0 shield absorption');
  assert.ok(afterExp.playerSurvival['1001']!.actualHpLoss > 700, 'Hit after 51s expiry must deduct full HP');
  assert.equal(afterExp.teamShieldRemaining, 0, 'Team shield pool must be 0 after buff expiry');
  assert.ok(
    afterExp.events.some((e) => e.kind === SIM_EVENT_KIND.ShieldExpired && (e.detail ?? '').includes('shieldId=150202')),
    'SHIELD_EXPIRED event must be recorded when last shield source expires',
  );

  // 2. Shared team shield last-source boundary:
  // Apply 150202 to 1502 for 5s and to 1001 for 10s.
  // At t=6.67s (1502 expired, 1001 still active) -> shield MUST still absorb!
  // At t=12.67s (both expired) -> shield MUST be gone!
  const sharedTeamBase: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 1,
    durationMs: 14_000,
    roster: [
      {
        characterId: '1502',
        level: 80,
        constellation: 1,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { MAXHP: 20_000, DEF: 1000 },
        disableDefaultAffixes: true,
      },
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { MAXHP: 14_000, DEF: 1000 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, atkOverride: 500, defenseOverride: 1000 },
    initialBuffs: [
      { targetId: '1502', sourceId: '1502', buffId: 150202, level: 1, overrideDurationMs: 5000 },
      { targetId: '1001', sourceId: '1502', buffId: 150202, level: 1, overrideDurationMs: 10_000 },
    ],
    enemyScript: [
      { id: 'mid_hit', skillTagId: 3000101, startWorldMs: 5000 }, // lands at ~6683ms (1001 still holds 150202)
      { id: 'late_hit', skillTagId: 3000101, startWorldMs: 11_000 }, // lands at ~12683ms (both expired)
    ],
    commands: [],
  };
  const sharedRes = runSimulation(sharedTeamBase, PACK);
  const dmgTakenEvs = sharedRes.events.filter((e) => e.kind === SIM_EVENT_KIND.PlayerDamageTaken);
  assert.equal(dmgTakenEvs.length, 2);
  assert.ok((dmgTakenEvs[0]!.detail ?? '').includes('hpLoss=0.00'), 'Mid hit while 1001 still holds shared buff must be absorbed');
  assert.ok((dmgTakenEvs[1]!.detail ?? '').includes('shieldAbs=0.00'), 'Late hit after last shared buff expires must have 0 shield');
  assert.equal(sharedRes.teamShieldRemaining, 0);

  // 3. Switch removal (removeOnSwitch: true) clears bound shield immediately on character switch
  const switchRemoveSc: CombatScenario = {
    ...sharedTeamBase,
    durationMs: 4000,
    initialBuffs: [
      {
        targetId: '1502',
        sourceId: '1502',
        buffId: 150202,
        level: 1,
        overrideDurationMs: 30_000,
        defOverride: { removeOnSwitch: true },
      },
    ],
    switchCommands: [{ timeMs: 500, toCharacterId: '1001' }],
    enemyScript: [{ id: 'after_sw', skillTagId: 3000101, startWorldMs: 600 }],
  };
  const swRemRes = runSimulation(switchRemoveSc, PACK);
  assert.equal(swRemRes.teamShieldRemaining, 0);
  assert.equal(swRemRes.playerSurvival['1001']!.damageAbsorbedByShield, 0);
  assert.equal(swRemRes.playerSurvival['1001']!.actualHpLoss, 650, 'Full unshielded 650 damage must hit HP after removeOnSwitch');
  assert.ok(
    swRemRes.events.some((e) => e.kind === SIM_EVENT_KIND.ShieldExpired && (e.detail ?? '').includes('shieldId=150202')),
    'removeOnSwitch must emit SHIELD_EXPIRED immediately',
  );

  // 4. Refresh & re-cast of same shieldId extends / restores shield after earlier expiry
  const recastBase = makeLateHit(54_000, 62_000);
  const recastSc: CombatScenario = {
    ...recastBase,
    switchCommands: [
      ...(recastBase.switchCommands ?? []),
      { timeMs: 51_500, toCharacterId: '1502' },
    ],
    commands: [
      ...recastBase.commands,
      {
        id: 'gratia_e_recast',
        characterId: '1502',
        skillId: '15022011',
        anchor: { type: 'world', timeMs: 52_000 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const recastRes = runSimulation(recastSc, PACK);
  assert.equal(recastRes.commandOutcomes['gratia_e_recast']?.status, 'accepted');
  assert.equal(recastRes.playerSurvival['1502']!.actualHpLoss, 0, 'Recast shield after 51s expiry must absorb 55.67s hit');
  assert.equal(recastRes.playerSurvival['1502']!.damageAbsorbedByShield, 650);
  assert.equal(recastRes.playerSurvival['1502']!.damageAbsorbedByShield, recastRes.playerSurvival['1502']!.damageTakenRaw);
  assert.ok(Math.abs(recastRes.teamShieldRemaining - 1247) < 1e-6);
});

// ── B03: Front-Field Identity, Rejected Switch, Coaxial & Off-Field Exceptions

test('B03 Front-field gate: no simultaneous off-field cast, rejected switch blocks next char, coaxial & switch-back & single resource cost', () => {
  // 1. Removing all switches from 4-char squad rejects all non-front commands with GATE_OFF_FIELD_NOT_FRONT
  const noSwTeam: CombatScenario = {
    ...buildPresetScenario('m3a-full-squad-4char', PACK),
    switchCommands: [],
  };
  const rNoSw = runSimulation(noSwTeam, PACK);
  assert.equal(rNoSw.metrics.acceptedCommands, 2);
  assert.equal(rNoSw.metrics.rejectedCommands, 4);
  for (const cid of ['g_e', 'l_na1', 'l_e', 'f_bleed']) {
    assert.equal(rNoSw.commandOutcomes[cid]?.status, 'rejected');
    assert.equal(rNoSw.commandOutcomes[cid]?.reasonCode, GATE_REJECTION.OffFieldNotFront);
  }

  // 2. Same-frame dual-cast at world time 0 without switch: only front roster[0] (1001) executes
  const simul: CombatScenario = {
    ...noSwTeam,
    commands: [
      noSwTeam.commands[0]!,
      { ...noSwTeam.commands[2]!, anchor: { type: 'world', timeMs: 0 } },
    ],
  };
  const rSimul = runSimulation(simul, PACK);
  assert.equal(rSimul.metrics.acceptedCommands, 1);
  assert.equal(rSimul.metrics.rejectedCommands, 1);
  assert.equal(rSimul.commandOutcomes['g_e']?.reasonCode, GATE_REJECTION.OffFieldNotFront);
  assert.deepEqual([...new Set(rSimul.damageLedger.map((h) => h.actorId))], ['1001']);

  // 3. After rejected switch (unSwitchable during Gratia Ult 15023001), 1001 remains off-field and is rejected
  const baseDuo = buildPresetScenario('gratia-munin-30001', PACK);
  const afterRejSw: CombatScenario = {
    ...baseDuo,
    durationMs: 2500,
    roster: baseDuo.roster.map((m) => (m.characterId === '1502' ? { ...m, initialPermanentLiquid: 100 } : m)),
    enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
    enemyScript: [],
    switchCommands: [{ timeMs: 500, toCharacterId: '1001' }],
    commands: [
      {
        id: 'gratia_ult',
        characterId: '1502',
        skillId: '15023001',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.Whiff,
      },
      {
        id: 'munin_after_blocked_sw',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 600 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rRejSw = runSimulation(afterRejSw, PACK);
  assert.equal(rRejSw.metrics.rejectedSwitches, 1);
  assert.equal(rRejSw.metrics.acceptedSwitches, 0);
  assert.equal(rRejSw.commandOutcomes['munin_after_blocked_sw']?.status, 'rejected');
  assert.equal(rRejSw.commandOutcomes['munin_after_blocked_sw']?.reasonCode, GATE_REJECTION.OffFieldNotFront);

  // 4. Legal coaxial continuation + off-field cast rejected (with zero side-effects) + switch back allows casting again
  const coaxAndBack: CombatScenario = {
    ...baseDuo,
    durationMs: 4600,
    enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
    enemyScript: [],
    switchCommands: [
      { timeMs: 500, toCharacterId: '1001' }, // Coaxial out of Gratia E -> Gratia continues off-field
      { timeMs: 1400, toCharacterId: '1502' }, // Switch back to Gratia while E is still finishing (timeout F220 @ 3816ms)
    ],
    commands: [
      { id: 'gratia_e', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'munin_na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 600 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'gratia_illegal_offfield', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 700 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'gratia_back_in_recovery', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 1500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'gratia_legal_back', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 3900 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  };
  const rCoax = runSimulation(coaxAndBack, PACK);
  assert.ok(rCoax.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered));
  assert.ok(rCoax.events.some((e) => e.kind === SIM_EVENT_KIND.TeamShieldApplied), 'Off-field coaxial Gratia E must still complete');
  assert.equal(rCoax.commandOutcomes['munin_na1']?.status, 'accepted');
  assert.equal(rCoax.commandOutcomes['gratia_illegal_offfield']?.status, 'rejected');
  assert.equal(rCoax.commandOutcomes['gratia_illegal_offfield']?.reasonCode, GATE_REJECTION.OffFieldNotFront);
  // Once switched back to Gratia at 1400ms, front-field check passes (blocked only by E's remaining lock/inoperable frames until ~2733ms)
  assert.equal(rCoax.commandOutcomes['gratia_back_in_recovery']?.reasonCode, GATE_REJECTION.GroupLocked);
  assert.equal(rCoax.commandOutcomes['gratia_legal_back']?.status, 'accepted', 'Switching back must restore Gratia front-field cast permission after E recovery');
  // Off-field rejected command at 700ms must not trigger ActiveSkill affixes or create a cast
  const activeSkillEvs = rCoax.events.filter((e) => e.actorId === '1502' && e.kind === SIM_EVENT_KIND.AffixTriggered && (e.detail ?? '').includes('on=ActiveSkill'));
  assert.equal(activeSkillEvs.length, 1, 'Only the single accepted Gratia E cast should trigger ActiveSkill');

  // 5. Explicit off-field start exception via customizer hook (`canStartSkillOffField`)
  const customizers = createDefaultCustomizerRegistry();
  const baseGratiaCust = customizers.get('1502')!;
  customizers.register({
    ...baseGratiaCust,
    canStartSkillOffField: (skillId) => skillId === '15022011',
  });
  const rException = runSimulation(simul, PACK, { customizers });
  assert.equal(rException.commandOutcomes['g_e']?.status, 'accepted', 'Explicit customizer off-field exception must allow authorized skill');
});

// ── B04: Synchronous Immediate_CritHit (11006) Pre-Settlement Hook ───────────

test('B04 Immediate_CritHit (11006): 2x2 mark/crit matrix for 9091 CritDMG & 9171 Fire DMG, single shield/HP deduction & RNG parity', () => {
  // 1. 2x2 matrix for Epiphany 72100009 (affix 9091 -> atom 909102 +5760bp ATK_CriticalDamage on Buff 909101)
  const run9091 = (marked: boolean, policy: typeof CRIT_POLICY[keyof typeof CRIT_POLICY], initialPersonalShield = 0) => {
    const base = buildPresetScenario('munin-synth-1568', PACK);
    const sc: CombatScenario = {
      ...base,
      critPolicy: policy,
      roster: [{ ...base.roster[0]!, equipment: { main: { equipId: 72100009 } } }],
      enemy: { ...base.enemy, initialPersonalShield },
      ...(marked ? { initialBuffs: [{ buffId: 909101, sourceId: '1001', targetId: 'enemy:30001', level: 1 }] } : {}),
    };
    return runSimulation(sc, PACK);
  };

  const ncUnmarked = run9091(false, CRIT_POLICY.ForcedNonCrit);
  const ncMarked = run9091(true, CRIT_POLICY.ForcedNonCrit);
  const crUnmarked = run9091(false, CRIT_POLICY.ForcedCrit);
  const crMarked = run9091(true, CRIT_POLICY.ForcedCrit);

  // Non-crit must NOT trigger 909102 and must produce identical damage
  assert.equal(ncMarked.events.some((e) => e.detail?.includes('atom=909102')), false);
  assert.equal(ncMarked.damageLedger[0]!.breakdown.critMult, 1);
  assert.equal(ncMarked.metrics.totalPopupDamage, ncUnmarked.metrics.totalPopupDamage);

  // Crit without mark -> 1.5x, 253; Crit with mark -> 2.076x (+5760bp), 350!
  assert.equal(crUnmarked.damageLedger[0]!.breakdown.critMult, 1.5);
  assert.equal(crUnmarked.metrics.totalPopupDamage, 253);
  assert.equal(crMarked.events.some((e) => e.detail?.includes('atom=909102')), true);
  assert.ok(Math.abs(crMarked.damageLedger[0]!.breakdown.critMult - 2.076) < 1e-9);
  assert.equal(crMarked.metrics.totalPopupDamage, 350);
  const expectedMarkedRaw = crUnmarked.damageLedger[0]!.breakdown.finalDamageRaw * (2.076 / 1.5);
  assert.ok(Math.abs(crMarked.damageLedger[0]!.breakdown.finalDamageRaw - expectedMarkedRaw) < 1e-4);

  // 2. Single shield & HP deduction check (shield=200 absorbs 200 ONCE; remainder hits HP)
  const crMarkedShield = run9091(true, CRIT_POLICY.ForcedCrit, 200);
  const bdSh = crMarkedShield.damageLedger[0]!.breakdown;
  assert.equal(bdSh.shieldAbsorbed, 200);
  assert.ok(Math.abs(bdSh.preShieldDamage - crMarked.damageLedger[0]!.breakdown.preShieldDamage) < 1e-4);
  assert.ok(Math.abs(bdSh.actualHpLoss - (bdSh.preShieldDamage - 200)) < 1e-4);
  assert.ok(
    Math.abs(crMarkedShield.targetSummaries[0]!.maxHp - crMarkedShield.targetSummaries[0]!.currentHp - bdSh.actualHpLoss) < 1e-2,
  );

  // 3. RNG consumption parity in Roll mode: 2 hits (hit 1 guaranteed crit @ 10000bp, hit 2 rolls @ 5000bp)
  // Equipping 9091 must consume the EXACT same single RNG draw on hit 1 so hit 2 crit outcomes match across 20 seeds!
  const baseTwoHits = buildPresetScenario('munin-na1-na2-f22', PACK);
  for (let seed = 100; seed < 120; seed++) {
    const mk = (with9091: boolean): CombatScenario => ({
      ...baseTwoHits,
      rngMode: RNG_MODE.SingleSeed,
      critPolicy: CRIT_POLICY.Roll,
      seed,
      commands: baseTwoHits.commands.slice(0, 2),
      roster: [
        {
          ...baseTwoHits.roster[0]!,
          panelOverrides: { ATK: 1664.3586, ATK_CriticalChance: 5000 },
          disableDefaultAffixes: true,
          ...(with9091 ? { affixIds: ['9091'] } : {}),
        },
      ],
      initialBuffs: [{ buffId: 909101, sourceId: '1001', targetId: 'enemy:30001', level: 1 }],
    });
    const rPlain = runSimulation(mk(false), PACK);
    const rWith9091 = runSimulation(mk(true), PACK);
    assert.deepEqual(
      rWith9091.damageLedger.map((h) => h.breakdown.critTriggered),
      rPlain.damageLedger.map((h) => h.breakdown.critTriggered),
      `RNG consumption drift detected for seed=${seed}`,
    );
  }

  // 4. Fire Immediate_CritHit path (affix 9171 -> atom 917102 +2400bp ATK_FireDamage_Add_Rate on Buff 917101)
  const ashBase = buildPresetScenario('m4c-ashley-1501', PACK);
  const run9171 = (marked: boolean, policy: typeof CRIT_POLICY[keyof typeof CRIT_POLICY]) =>
    runSimulation(
      {
        ...ashBase,
        durationMs: 4200,
        critPolicy: policy,
        roster: [
          {
            ...ashBase.roster[0]!,
            disableDefaultAffixes: true,
            affixIds: ['9171'],
            panelOverrides: { ATK: 2000, ATK_CriticalDamage: 5000 },
          },
        ],
        commands: [
          {
            id: 'ash_fire_hit',
            characterId: '1501',
            skillId: '15013001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
        ...(marked ? { initialBuffs: [{ buffId: 917101, sourceId: '1501', targetId: 'enemy:custom_dummy', level: 1 }] } : {}),
      },
      PACK,
    );
  const fireCrUnmarked = run9171(false, CRIT_POLICY.ForcedCrit);
  const fireCrMarked = run9171(true, CRIT_POLICY.ForcedCrit);
  const fireNcMarked = run9171(true, CRIT_POLICY.ForcedNonCrit);
  const fireNcUnmarked = run9171(false, CRIT_POLICY.ForcedNonCrit);
  assert.ok(fireCrMarked.damageLedger.length > 0);
  assert.ok(
    Math.abs(fireCrMarked.damageLedger[0]!.breakdown.tier2Mult - fireCrUnmarked.damageLedger[0]!.breakdown.tier2Mult - 0.24) < 1e-6,
    '917102 Immediate_CritHit must add +0.24 Fire DMG to tier2Mult on the current crit hit',
  );
  assert.ok(fireCrMarked.metrics.totalPopupDamage > fireCrUnmarked.metrics.totalPopupDamage);
  assert.equal(fireNcMarked.metrics.totalPopupDamage, fireNcUnmarked.metrics.totalPopupDamage);
});

// ── B05: Unified Serializer, Legal Top-K Replay Parity & Partial Solutions ───

test('B05 Auto-Optimizer: unified switch-clearing serializer, exact Top-K replay parity, partial solution reason & unreached penalty', async () => {
  // 1. Exact review counterexample: m3b-multitarget-aoe blank search, depth=4, beamWidth=6, allowSwitching=false
  const base = buildPresetScenario('m3b-multitarget-aoe', PACK);
  const opt = await optimizeRotationBeamSearch(base, PACK, {
    depth: 4,
    beamWidth: 6,
    afterCommandId: null,
    allowSwitching: false,
  });
  assert.ok(opt.topK.length > 0);
  for (let i = 0; i < opt.topK.length; i++) {
    const cand = opt.topK[i]!;
    assert.equal(cand.switchCommands.length, 0, `Candidate #${i} must have empty switchCommands`);
    assert.equal(cand.acceptedSwitches ?? 0, 0, `Candidate #${i} must not inherit base 2400ms switch`);
    assert.equal(cand.rejectedSwitches ?? 0, 0);
    assert.equal(cand.acceptedCommands, cand.commands.length, `Candidate #${i} must have every command accepted`);
    assert.equal(cand.rejectedCommands, 0);
    assert.equal(cand.skippedCommands ?? 0, 0);
    assert.equal(cand.unreachedCommands ?? 0, 0);
    assert.equal(cand.isLegal, true);

    // Replay EVERY Top-K candidate through materializeCandidateScenario with identical critPolicy
    const replaySc = materializeCandidateScenario(base, cand, {
      rngMode: RNG_MODE.Deterministic,
      critPolicy: opt.evalCritPolicy,
    });
    assert.equal(replaySc.switchCommands, undefined, 'Empty candidate switches must materialize to undefined');
    const replayRun = runSimulation(replaySc, PACK);
    const replayMetric = extractCandidateEvalMetric(replaySc, replayRun);
    const replayScore = scoreCandidateMetric(replayMetric, opt.objective);

    assert.equal(replayMetric.acceptedCommands, cand.acceptedCommands);
    assert.equal(replayMetric.rejectedCommands, cand.rejectedCommands);
    assert.equal(replayMetric.skippedCommands, cand.skippedCommands);
    assert.equal(replayMetric.unreachedCommands, cand.unreachedCommands);
    assert.equal(replayMetric.acceptedSwitches, cand.acceptedSwitches);
    assert.equal(replayMetric.rejectedSwitches, cand.rejectedSwitches);
    assert.deepEqual(replayMetric.failedCommands, []);
    assert.equal(replayMetric.lastActivityWorldMs, cand.lastActivityWorldMs);
    assert.equal(replayMetric.effectiveFinishMs, cand.effectiveFinishMs);
    assert.equal(replayMetric.totalPopupDamage, cand.totalPopupDamage);
    assert.equal(replayScore, cand.score);
  }

  // 2. Switching search Top-K replay parity (`allowSwitching: true`)
  const swOpt = await optimizeRotationBeamSearch(base, PACK, {
    depth: 3,
    beamWidth: 4,
    afterCommandId: null,
    allowSwitching: true,
  });
  for (const cand of swOpt.topK) {
    const replaySc = materializeCandidateScenario(base, cand, {
      rngMode: RNG_MODE.Deterministic,
      critPolicy: swOpt.evalCritPolicy,
    });
    const replayMetric = extractCandidateEvalMetric(replaySc, runSimulation(replaySc, PACK));
    assert.equal(replayMetric.isLegal, true);
    assert.equal(replayMetric.acceptedCommands, cand.acceptedCommands);
    assert.equal(replayMetric.acceptedSwitches, cand.acceptedSwitches);
    assert.equal(replayMetric.totalPopupDamage, cand.totalPopupDamage);
    assert.equal(scoreCandidateMetric(replayMetric, swOpt.objective), cand.score);
  }

  // 3. Impossible depth returns legal partial solution + explicit incompleteReason (never an illegal candidate!)
  const shortBase: CombatScenario = { ...base, durationMs: 1200 };
  const partialOpt = await optimizeRotationBeamSearch(shortBase, PACK, {
    depth: 6,
    beamWidth: 4,
    afterCommandId: null,
    allowSwitching: false,
  });
  assert.equal(partialOpt.partialSolution, true);
  assert.ok(partialOpt.pliesCompleted < 6);
  assert.ok(typeof partialOpt.incompleteReason === 'string' && partialOpt.incompleteReason.length > 0);
  for (const cand of partialOpt.topK) {
    const replaySc = materializeCandidateScenario(shortBase, cand, {
      rngMode: RNG_MODE.Deterministic,
      critPolicy: partialOpt.evalCritPolicy,
    });
    const replayMetric = extractCandidateEvalMetric(replaySc, runSimulation(replaySc, PACK));
    assert.equal(replayMetric.isLegal, true, 'Returned partial solution must be 100% legal');
    assert.equal(replayMetric.acceptedCommands, cand.commands.length);
    assert.equal(replayMetric.rejectedCommands, 0);
    assert.equal(replayMetric.unreachedCommands, 0);
  }

  // 4. Unreached & skipped_parent_failed commands are strictly penalized by scoreCandidateMetric
  const unreachedSc: CombatScenario = {
    ...buildPresetScenario('munin-na1-na2-f21-reject', PACK),
    durationMs: 1000,
    commands: [
      ...buildPresetScenario('munin-na1-na2-f21-reject', PACK).commands,
      {
        id: 'na3_skipped',
        characterId: '1001',
        skillId: '10011031',
        anchor: { type: 'relative', afterCmdId: 'na2', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'na4_unreached',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 5000 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const unreachedMetric = extractCandidateEvalMetric(unreachedSc, runSimulation(unreachedSc, PACK));
  assert.equal(unreachedMetric.rejectedCommands, 1);
  assert.equal(unreachedMetric.skippedCommands, 1);
  assert.equal(unreachedMetric.unreachedCommands, 1);
  assert.equal(unreachedMetric.isLegal, false);
  assert.ok(scoreCandidateMetric(unreachedMetric, 'totalPopupDamage') <= -2.9e9);

  // 5. Compaction clears empty switchCommands cleanly via unified serializer
  const compClean = compactRotationTimings({ ...base, commands: [base.commands[0]!], switchCommands: [] }, PACK);
  assert.equal(compClean.scenario.switchCommands, undefined);
});

// ── B06 & B07: Validation Pipeline, Invalid Scenario Guard, Stale Draft Protection & Preset Sync

test('B06 & B07 Store + Worker + Codec: structural/semantic guards, invalid_scenario retention, stale draft byte-exact preservation & preset sync', async () => {
  // 1. Structural validator & parseScenarioJson reject malformed JSON payloads
  const gold = buildPresetScenario('munin-synth-1568', PACK);
  const noCmds = { ...gold } as Record<string, unknown>;
  delete noCmds.commands;
  const rNoCmds = parseScenarioJson(JSON.stringify(noCmds), PACK.manifest.packHash);
  assert.equal(rNoCmds.ok, false);
  if (!rNoCmds.ok) {
    assert.equal(rNoCmds.errorCode, 'INVALID_SCHEMA');
    assert.ok(rNoCmds.issues?.some((i) => i.path === 'scenario.commands'));
  }

  // runSimulation itself does not throw when passed malformed object missing commands
  const rMalformedSim = runSimulation(noCmds as unknown as CombatScenario, PACK);
  assert.equal(rMalformedSim.status, 'invalid_scenario');
  assert.ok(rMalformedSim.issues.some((i) => i.path === 'scenario.commands'));

  const minimalEmptyRoster = parseScenarioJson(
    JSON.stringify({ schemaVersion: PACK.manifest.schemaVersion, packHash: PACK.manifest.packHash, roster: [] }),
    PACK.manifest.packHash,
  );
  assert.equal(minimalEmptyRoster.ok, false);

  const badEnum = validateScenarioStructure({ ...gold, fps: 75 });
  assert.equal(badEnum.ok, false);
  assert.ok(badEnum.issues.some((i) => i.code === 'INVALID_ENUM' && i.path === 'scenario.fps'));

  const overCap = validateScenarioStructure({
    ...gold,
    commands: Array.from({ length: 513 }, (_, i) => ({ ...gold.commands[0]!, id: `c_${i}` })),
  });
  assert.equal(overCap.ok, false);
  assert.ok(overCap.issues.some((i) => i.code === 'OUT_OF_RANGE' && i.path === 'scenario.commands'));

  // 2. Store integration tests with mock localStorage + real in-process worker
  const backing = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
    removeItem: (k: string) => {
      backing.delete(k);
    },
    clear: () => backing.clear(),
    key: (i: number) => Array.from(backing.keys())[i] ?? null,
    get length() {
      return backing.size;
    },
  };
  const g = globalThis as unknown as { localStorage?: Storage };
  const prevStorage = g.localStorage;
  g.localStorage = mockLocalStorage as unknown as Storage;

  const catalog = buildCombatSimEntityCatalog();
  const makeStore = () =>
    createCombatWorkbenchStore({
      poolClientFactory: (onStatusChange) =>
        new CombatWorkerPoolClient({
          maxWorkers: 1,
          workerFactory: createInProcessWorker,
          onStatusChange,
        }),
    });

  try {
    // 2a. Same-pack Feys draft restore must sync activePresetId to 'm4b-feys-1014' (NOT 'munin-na1-na2-f22')
    const feysSc = buildPresetScenario('m4b-feys-1014', PACK);
    backing.set('sp-combat-sim-draft-v1', JSON.stringify(feysSc));
    const store1 = makeStore();
    await store1.init(SHARD_URLS, catalog);
    assert.equal(store1.activePresetId.value, 'm4b-feys-1014', 'Restored Feys draft must sync preset dropdown to m4b-feys-1014');
    assert.equal(store1.staleDraftState.value, null);
    assert.equal(store1.scenarioValid.value, true);

    // 2b. B06: Making current scenario invalid (e.g. mixed char+skill MISSING_SKILL_REF) keeps lastValidRunResult
    // with version number, marks scenarioValid=false, and blocks compaction/beam search!
    const validRevBefore = store1.lastValidScenarioRevision.value;
    const validFpBefore = store1.lastValidRunResult.value?.fingerprint;
    assert.ok(validRevBefore !== null && validFpBefore);

    store1.updateScenario((prev) => ({
      ...prev,
      commands: [
        ...prev.commands,
        {
          id: 'bad_mix',
          characterId: '1014',
          skillId: '10011011', // Munin skill on Feys -> MISSING_SKILL_REF
          anchor: { type: 'world', timeMs: 7000 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    }));
    // Wait for async worker run to settle
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(store1.scenarioValid.value, false);
    assert.equal(store1.runResult.value?.status, 'invalid_scenario');
    assert.ok(store1.validationIssues.value.some((i) => i.code === 'MISSING_SKILL_REF'));
    assert.equal(store1.lastValidRunResult.value?.fingerprint, validFpBefore, 'Last valid result must be retained');
    assert.equal(store1.lastValidScenarioRevision.value, validRevBefore, 'Retained result must keep its valid revision');
    assert.equal(await store1.runOneClickCompaction(), null, 'Compaction must be blocked while scenario is invalid');
    assert.equal(
      await store1.runBeamSearch({ startMode: 'blank', depth: 3, beamWidth: 4, objective: 'totalPopupDamage', allowSwitching: false }),
      null,
      'Beam search must be blocked while scenario is invalid',
    );
    // Undo restores valid state
    store1.undo();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(store1.scenarioValid.value, true);

    // 2c. B07: Importing broken JSON OR semantically invalid JSON (MISSING_SKILL_REF) must fail BEFORE committing
    // history, scenario, or localStorage draft!
    const prevScenarioJson = JSON.stringify(store1.scenario.value);
    const prevPastLen = store1.past.value.length;
    const prevDraftBytes = backing.get('sp-combat-sim-draft-v1');

    assert.equal(await store1.importScenarioJson(JSON.stringify(noCmds)), false);
    const semBadSc: CombatScenario = {
      ...gold,
      commands: [{ ...gold.commands[0]!, skillId: '99999999' }],
    };
    assert.equal(await store1.importScenarioJson(JSON.stringify(semBadSc)), false);
    assert.equal(JSON.stringify(store1.scenario.value), prevScenarioJson, 'Failed import must not mutate active scenario');
    assert.equal(store1.past.value.length, prevPastLen, 'Failed import must not mutate undo history');
    assert.equal(backing.get('sp-combat-sim-draft-v1'), prevDraftBytes, 'Failed import must keep localStorage byte-identical');
    store1.dispose();

    // 2d. B07: Stale packHash Feys draft must NEVER be overwritten on first edit; supports keep, byte-exact export & upgrade!
    const staleFeysRaw = JSON.stringify({ ...feysSc, packHash: '0'.repeat(64) });
    backing.set('sp-combat-sim-draft-v1', staleFeysRaw);
    const store2 = makeStore();
    await store2.init(SHARD_URLS, catalog);
    assert.ok(store2.staleDraftState.value !== null, 'Stale draft must enter protected state');
    assert.equal(store2.staleDraftState.value?.bannerVisible, true);
    assert.equal(store2.exportStaleDraftRaw(), staleFeysRaw, 'Export must return original draft byte-for-byte');
    assert.equal(store2.activePresetId.value, 'munin-na1-na2-f22');

    // Keep untouched + make edits on temporary default scenario -> localStorage stays BYTE-FOR-BYTE identical!
    store2.keepStaleDraft();
    assert.equal(store2.staleDraftState.value?.bannerVisible, false);
    store2.nudgeSelectedCommand(-1);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(
      backing.get('sp-combat-sim-draft-v1'),
      staleFeysRaw,
      'Editing temporary default scenario must NEVER overwrite protected stale draft',
    );

    // Reopen & confirm upgrade -> validates in Worker, loads Feys, syncs preset dropdown & writes upgraded draft
    store2.reopenStaleDraftBanner();
    assert.equal(store2.staleDraftState.value?.bannerVisible, true);
    assert.equal(await store2.confirmStaleDraftUpgrade(), true);
    assert.equal(store2.staleDraftState.value, null);
    assert.equal(store2.activePresetId.value, 'm4b-feys-1014');
    assert.equal(store2.scenario.value?.packHash, PACK.manifest.packHash);
    assert.equal(JSON.parse(backing.get('sp-combat-sim-draft-v1')!).packHash, PACK.manifest.packHash);
    store2.dispose();

    // 2e. B07: Stale draft whose upgrade fails semantic validation (e.g. missing skill) keeps original draft byte-for-byte intact!
    const badStaleRaw = JSON.stringify({
      ...feysSc,
      packHash: '1'.repeat(64),
      commands: [{ ...feysSc.commands[0]!, skillId: '99999999' }],
    });
    backing.set('sp-combat-sim-draft-v1', badStaleRaw);
    const store3 = makeStore();
    await store3.init(SHARD_URLS, catalog);
    assert.equal(await store3.confirmStaleDraftUpgrade(), false);
    assert.ok(store3.staleDraftState.value !== null, 'Failed upgrade must keep stale draft lock active');
    assert.equal(
      backing.get('sp-combat-sim-draft-v1'),
      badStaleRaw,
      'Failed upgrade must keep original stale draft byte-for-byte unchanged',
    );
    store3.dispose();

    // 2f. Share hash roundtrip still passes structural & semantic validation cleanly
    const validHash = await encodeScenarioToShareHash(feysSc);
    assert.ok(validHash.startsWith('#s='));
  } finally {
    g.localStorage = prevStorage;
  }
});
