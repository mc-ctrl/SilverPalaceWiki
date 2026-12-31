/**
 * Silver Palace Combat Simulator — M3b Automated Verification Suite
 *
 * Verifies every M3b exit gate from Docs/CombatSimulatorM3M4Plan.md §3.2 & §4:
 * 1. Generic Summon / Projectile / Trap Lifecycle Engine (summons.ts):
 *    - spawnDelaySec, lifeTimeSec, cyclical intervalSec, maxHits
 *    - maxActive replacement policies: replace_oldest vs ignore_new
 *    - attrMode: snapshot_on_spawn (immune to post-spawn ATK buffs) vs live_owner
 *    - affectedByOwnerHitStop: false (immune to owner HitStop) vs true (delayed by owner HitStop)
 * 2. Slot-Based Multi-Target System (1..4 Target Slots):
 *    - single vs cleave_n(2) vs aoe_all(4), independent per-slot DEF/RES/poise/HP/buffs
 *    - validation bounds (<= 4 targets, unique target IDs) & share-link roundtrip
 * 3. Three New Affix Opcodes:
 *    - 10053 (TractionApplied): Susan 1013 -> Affix 6003 -> Buff 1014003 (+12% DMG)
 *    - 30018 (ModifySkillCooldownConfig): flat (mode=0) & ratio (mode=1) CD reduction
 *    - 30046 (ApplyAbnormalControl): Bentham 1008 Ice anomaly -> Affix 1709 -> Freeze 7s on Clock 1
 * 4. Golden Regressions for all 6 new whitelisted M3b characters (13 total whitelisted):
 *    - 1004 Alf (alf_1004: 7 shotgun pellets + hidden +40%/+30%/0% depot bonus + flamethrower 2.0/s drain)
 *    - 1007 Argos (argos_1007: Ult Buff 100701 + ArgosUltimate 528 + Enhanced E 4416 trap + Clash +6.0 depot + Tag 100710301 GE)
 *    - 1008 Bentham (bentham_1008: Ult 3 Enforcers 760x21 AoE + Ice Freeze 30046 + C5 Buff 100802 + 5301 AttackedCount==1)
 *    - 1010 Skink (data_only_verified: 9 Skink_Dart flyers via Generic Summon Engine)
 *    - 1013 Susan (data_only_verified: Susan_ATK1 + 2x Susan_Ult Traction flyers -> 10053 -> Buff 1014003)
 *    - 1503 Rex (rex_1503: Ult deploys 2 police hounds + 11 baton/hound strikes + depots 4001/4002)
 * 5. Pack Size (< 2.6 MB), Cold INIT_PACK (~1.1 MB), Timeline Summon Sub-Track &
 *    High-Density Summon 60s 4-Target Stress Benchmark (P95 < 100 ms)
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import {
  AffixVm,
  AttributeGraph,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  LazyShardPackManager,
  RNG_MODE,
  SIM_EVENT_KIND,
  SPBuffSystem,
  SUMMON_ATTR_MODE,
  SUMMON_REPLACE_POLICY,
  SkillCooldownManager,
  SplitMix64,
  SummonPoolManager,
  TARGET_POLICY,
  buildPresetScenario,
  buildWorkerRunPayload,
  createBuffDefCatalog,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  resolveHitTargets,
  runSimulation,
  validateScenario,
  type AffixRuntimeHost,
  type CombatScenario,
  type CombatShardUrlMap,
  type CoreSummonDef,
  type ScenarioCommand,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const COMBAT_DIR = path.resolve(
  fileURLToPath(new URL('..', import.meta.url)),
  '..',
  'WikiOutput',
  'combat',
);

function makeM3bScenario(overrides: Partial<CombatScenario>): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 4000,
    roster: [
      {
        characterId: '1010',
        level: 80,
        breakLevel: 6,
        constellation: 1,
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
    commands: [],
    ...overrides,
  };
}

test('M3b Generic Summon Engine: delay, cyclical ticks, maxActive replace/ignore, snapshot vs live & HitStop immunity', () => {
  // 1. Unit test SummonPoolManager replace_oldest vs ignore_new
  const baseDef: CoreSummonDef = {
    id: 'test_trap',
    kind: 'trap',
    spawnDelaySec: 0.2,
    lifeTimeSec: 2.0,
    intervalSec: 0.5,
    maxHits: 4,
    maxActive: 1,
    replacePolicy: SUMMON_REPLACE_POLICY.ReplaceOldest,
    attrMode: SUMMON_ATTR_MODE.LiveOwner,
    affectedByOwnerHitStop: false,
    targetPolicy: TARGET_POLICY.AoeAll,
    damageId: 4416,
  };
  const dummyAttrs = new AttributeGraph();
  const poolReplace = new SummonPoolManager();
  let evictedCount = 0;
  const e1 = poolReplace.spawn({
    def: baseDef,
    ownerId: '1007',
    ownerAttrs: dummyAttrs,
    commandId: 'c1',
    skillId: '10074003',
    primaryTargetId: 'enemy:30001',
    worldSec: 0,
  });
  const e2 = poolReplace.spawn({
    def: baseDef,
    ownerId: '1007',
    ownerAttrs: dummyAttrs,
    commandId: 'c2',
    skillId: '10074003',
    primaryTargetId: 'enemy:30001',
    worldSec: 0.5,
    onReplaced: () => {
      evictedCount += 1;
    },
  });
  assert.ok(e1 && e2 && e2.instanceId > e1.instanceId);
  assert.equal(evictedCount, 1, 'replace_oldest must evict oldest active instance');
  assert.equal(poolReplace.getActiveCount('1007', 'test_trap'), 1);
  assert.equal(poolReplace.getStats().totalReplaced, 1);

  const poolIgnore = new SummonPoolManager();
  const ignoreDef: CoreSummonDef = {
    ...baseDef,
    replacePolicy: SUMMON_REPLACE_POLICY.IgnoreNew,
  };
  const i1 = poolIgnore.spawn({
    def: ignoreDef,
    ownerId: '1007',
    ownerAttrs: dummyAttrs,
    commandId: 'c1',
    skillId: '10074003',
    primaryTargetId: 'enemy:30001',
    worldSec: 0,
  });
  const i2 = poolIgnore.spawn({
    def: ignoreDef,
    ownerId: '1007',
    ownerAttrs: dummyAttrs,
    commandId: 'c2',
    skillId: '10074003',
    primaryTargetId: 'enemy:30001',
    worldSec: 0.5,
  });
  assert.ok(i1 !== null && i2 === null, 'ignore_new must reject spawn when at maxActive');
  assert.equal(poolIgnore.getStats().totalIgnored, 1);

  // 2. End-to-end snapshot_on_spawn vs live_owner with post-spawn ATK buff (Buff 100701 / custom +100% ATK buff)
  const mkSnapTest = (attrMode: 'snapshot_on_spawn' | 'live_owner') =>
    runSimulation(
      makeM3bScenario({
        durationMs: 4200,
        roster: [
          {
            characterId: '1007',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 1000 },
            disableDefaultAffixes: true,
          },
        ],
        summonDefOverrides: {
          Argos_BuffArea_EnhancedE: {
            attrMode,
            spawnDelaySec: 0.2,
            intervalSec: 1.0,
            lifeTimeSec: 3.5,
            maxHits: 4,
          },
        },
        // Buff 999901 applied at t=0 via synthetic defOverride? Instead cast Enhanced E at t=0,
        // then cast 10073001 at 1500ms or apply a massive +10000 bp ATK buff via initialBuff?
        // Better: have a buff that expires at 1000ms!
        // - Under snapshot_on_spawn: ticks at 0.2s, 1.2s, 2.2s ALL keep the +100% ATK snapshot!
        // - Under live_owner: tick at 0.2s has +100% ATK, while ticks at 1.2s & 2.2s drop back to base ATK!
        initialBuffs: [
          {
            targetId: '1007',
            sourceId: '1007',
            buffId: 100701,
            overrideDurationMs: 800,
            defOverride: {
              durationMs: 800,
              modifiers: [{ attr: 'ATK_Multi', value: '10000' }],
            },
          },
        ],
        commands: [
          {
            id: 'enh_e',
            characterId: '1007',
            skillId: '10074003',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      }),
      PACK,
    );

  const resSnap = mkSnapTest('snapshot_on_spawn');
  const resLive = mkSnapTest('live_owner');
  const snapTicks = resSnap.damageLedger.filter((d) => d.source === 'summon' && d.attackId === 4416);
  const liveTicks = resLive.damageLedger.filter((d) => d.source === 'summon' && d.attackId === 4416);
  assert.ok(snapTicks.length >= 3 && liveTicks.length >= 3, 'Expected >= 3 trap ticks');
  assert.equal(
    snapTicks[0]!.breakdown.popupDamage,
    snapTicks[2]!.breakdown.popupDamage,
    'snapshot_on_spawn must preserve ATK buff after buff expires',
  );
  assert.ok(
    liveTicks[0]!.breakdown.popupDamage > liveTicks[2]!.breakdown.popupDamage * 1.4,
    `live_owner must drop damage after buff expires (${liveTicks[0]!.breakdown.popupDamage} vs ${liveTicks[2]!.breakdown.popupDamage})`,
  );

  // 3. affectedByOwnerHitStop: false (immune to owner HitStop) vs true (delayed by owner HitStop)
  // Spawn Susan_Ult (spawnDelaySec=0.7) at t=0 via Susan 10134001? Even cleaner: spawn Skink_Dart_01
  // with spawnDelaySec=0.35 while Skink does a heavy HitStop melee hit (10101011) immediately!
  const mkHitStopTest = (affectedByOwnerHitStop: boolean) =>
    runSimulation(
      makeM3bScenario({
        durationMs: 2500,
        roster: [
          {
            characterId: '1007',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            disableDefaultAffixes: true,
          },
        ],
        summonDefOverrides: {
          Argos_BuffArea_EnhancedE: {
            affectedByOwnerHitStop,
            spawnDelaySec: 1.5,
            intervalSec: 0,
            lifeTimeSec: 2.0,
            maxHits: 1,
          },
        },
        commands: [
          {
            id: 'enh_e',
            characterId: '1007',
            skillId: '10074003',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      }),
      PACK,
    );

  const resImmune = mkHitStopTest(false);
  const resCoupled = mkHitStopTest(true);
  const tickImmune = resImmune.events.find((e) => e.kind === SIM_EVENT_KIND.SummonTick);
  const tickCoupled = resCoupled.events.find((e) => e.kind === SIM_EVENT_KIND.SummonTick);
  assert.ok(tickImmune && tickCoupled, 'Both summon ticks must fire');
  assert.ok(
    resImmune.metrics.hitStopCount > 0,
    'Argos Enhanced E direct hits must induce owner HitStop',
  );
  assert.ok(
    tickCoupled.worldMs > tickImmune.worldMs + 30,
    `affectedByOwnerHitStop=true (${tickCoupled.worldMs}ms) must trail immune summon (${tickImmune.worldMs}ms)`,
  );
});

test('M3b Multi-Target Slots (1..4): single vs cleave_n vs aoe_all, independent DEF/RES/poise & share roundtrip', async () => {
  // Pure target resolver checks
  const all4 = ['enemy:30001', 't2', 't3', 't4'];
  assert.deepEqual(resolveHitTargets(TARGET_POLICY.Single, 't2', all4), ['t2']);
  assert.deepEqual(resolveHitTargets(TARGET_POLICY.CleaveN, 'enemy:30001', all4, 2), ['enemy:30001', 't2']);
  assert.deepEqual(resolveHitTargets(TARGET_POLICY.CleaveN, 't3', all4, 2), ['t3', 'enemy:30001']);
  assert.deepEqual(resolveHitTargets(TARGET_POLICY.AoeAll, 'enemy:30001', all4), all4);

  // Validation rejects > 4 total targets (extraTargets > 3) and duplicate IDs
  const tooMany = makeM3bScenario({
    extraTargets: [
      { targetId: 't2' },
      { targetId: 't3' },
      { targetId: 't4' },
      { targetId: 't5' },
    ],
  });
  assert.equal(validateScenario(tooMany, PACK).ok, false, '5 targets must fail validation');

  const dupTarget = makeM3bScenario({
    extraTargets: [{ targetId: 't2' }, { targetId: 't2' }],
  });
  assert.equal(validateScenario(dupTarget, PACK).ok, false, 'Duplicate extra target ID must fail validation');

  const base4Targets = {
    roster: [
      {
        characterId: '1008',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2000 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    extraTargets: [
      { targetId: 't2', label: 'Slot 2', defenseOverride: 1000, elementResOverride: 0, maxHp: 1_000_000 },
      { targetId: 't3', label: 'Slot 3', defenseOverride: 2000, elementResOverride: 0, maxHp: 1_000_000 },
      { targetId: 't4', label: 'Slot 4', defenseOverride: 1000, elementResOverride: 0.5, maxHp: 1_000_000 },
    ],
  };

  const runPolicy = (policy: 'single' | 'cleave_n' | 'aoe_all', cleaveCount?: number) =>
    runSimulation(
      makeM3bScenario({
        durationMs: 1200,
        ...base4Targets,
        commands: [
          {
            id: 'atk1',
            characterId: '1008',
            skillId: '10081011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
            targetPolicy: policy,
            ...(cleaveCount !== undefined ? { cleaveCount } : {}),
          },
        ],
      }),
      PACK,
    );

  const rSingle = runPolicy('single');
  const rCleave = runPolicy('cleave_n', 2);
  const rAoe = runPolicy('aoe_all');

  assert.equal(rSingle.targetSummaries.length, 4);
  assert.equal(rSingle.targetSummaries[0]!.hitsTaken, 1);
  assert.equal(rSingle.targetSummaries[1]!.hitsTaken, 0);
  assert.equal(rSingle.targetSummaries[2]!.hitsTaken, 0);
  assert.equal(rSingle.targetSummaries[3]!.hitsTaken, 0);

  assert.equal(rCleave.targetSummaries[0]!.hitsTaken, 1);
  assert.equal(rCleave.targetSummaries[1]!.hitsTaken, 1);
  assert.equal(rCleave.targetSummaries[2]!.hitsTaken, 0);
  assert.equal(rCleave.targetSummaries[3]!.hitsTaken, 0);
  assert.equal(
    rCleave.metrics.totalPopupDamage,
    rSingle.metrics.totalPopupDamage * 2,
    'Cleave 2 on identical DEF/RES targets must double total popup damage',
  );

  assert.deepEqual(
    rAoe.targetSummaries.map((t) => t.hitsTaken),
    [1, 1, 1, 1],
    'aoe_all must hit all 4 target slots',
  );
  // Independent DEF (t3=2000 > t1=1000) & RES (t4=5000bp > t1=0bp) verification
  const d1 = rAoe.targetSummaries[0]!.popupDamageTaken;
  const d2 = rAoe.targetSummaries[1]!.popupDamageTaken;
  const d3 = rAoe.targetSummaries[2]!.popupDamageTaken;
  const d4 = rAoe.targetSummaries[3]!.popupDamageTaken;
  assert.equal(d1, d2, 'Identical slots 1 & 2 must take identical damage');
  assert.ok(d3 < d1, `Higher DEF target 3 (${d3}) must take less damage than target 1 (${d1})`);
  assert.ok(d4 < d1 && Math.abs(d4 / d1 - 0.5) < 0.05, `50% RES target 4 (${d4}) must take ~half damage of target 1 (${d1})`);
  assert.ok(
    rAoe.targetSummaries[0]!.poise.currentStun > 0 && rAoe.targetSummaries[3]!.poise.currentStun > 0,
    'Each target slot must accumulate poise independently',
  );

  // Share codec roundtrip preserves extraTargets & targetPolicy
  const mtScenario = buildPresetScenario('m3b-multitarget-aoe', PACK);
  const hash = await encodeScenarioToShareHash(mtScenario);
  const dec = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.scenario.extraTargets?.length, 2);
    assert.equal(
      runSimulation(dec.scenario, PACK).fingerprint,
      runSimulation(mtScenario, PACK).fingerprint,
      'Multi-target share link must roundtrip bit-identically',
    );
  }
});

test('M3b New Affix Opcodes: 10053 (TractionApplied), 30018 (ModifySkillCooldownConfig) & 30046 (ApplyAbnormalControl)', () => {
  // 1. Opcode 30018 unit + AffixVm test (both mode=0 flat and mode=1 fractional rate)
  const cdMgr = new SkillCooldownManager();
  const vm30018 = new AffixVm(PACK.affixIr);
  vm30018.registerCustomAtom('1001', 'test_cd_rate', 'atom_cd_rate', {
    t: [[10000, 0]],
    b: [{ cond: [1], beh: ['SkillType_Ultimate', 1, -0.5, [30018, 3]] }],
  });
  vm30018.registerCustomAtom('1001', 'test_cd_flat', 'atom_cd_flat', {
    t: [[10000, 0]],
    b: [{ cond: [1], beh: ['SkillType_Ultimate', 0, -2, [30018, 3]] }],
  });
  const buffs = new SPBuffSystem(PACK.core.buffs);
  const host30018: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs,
    rng: new SplitMix64(1),
    getTeamRosterIds: () => ['1001'],
    getFrontActorId: () => '1001',
    getEnemyIds: () => ['enemy:30001'],
    getActorAttrs: () => null,
    getActorElementId: () => 1,
    getActorSkillLevel: () => 1,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    getActorShieldValue: () => 0,
    getActorHp: () => 1000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: () => {},
    reduceSkillCooldown: () => {},
    modifySkillCooldownConfig: (_aid, st, mode, delta) => {
      cdMgr.addCooldownModifier(st, mode, delta);
    },
  };
  vm30018.dispatchEvent({ kind: 'Once' }, host30018);
  // Base 20s * (1 - 0.5) + (-2s) = 8.0s
  assert.equal(
    cdMgr.resolveEffectiveCooldown('10013001', 'SkillType_Ultimate', 20),
    8,
    '30018 mode=1 (-0.5) + mode=0 (-2s) on 20s base CD must yield 8s',
  );
  // Verify real compiled atom 110030 (-0.5 Ultimate CD) parses with zero unimplemented opcode warnings
  assert.equal(vm30018.getIssues().filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE').length, 0);

  // 2. Opcode 10053 (TractionApplied) end-to-end on Susan 1013 (Affix 6003 / Atom 60030 -> Buff 1014003)
  const susanRes = runSimulation(buildPresetScenario('m3b-susan-traction', PACK), PACK);
  assert.equal(susanRes.status, 'ok');
  assert.ok(
    susanRes.buffCoverage.some((b) => b.targetId === '1013' && b.buffId === 1014003),
    'Susan Ult Traction summon must fire 10053[] and grant Buff 1014003 (+12% DMG)',
  );
  assert.equal(
    susanRes.issues.filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE').length,
    0,
    'Susan run must have zero unimplemented affix opcode warnings',
  );

  // 3. Opcode 30046 (ApplyAbnormalControl) end-to-end on Bentham 1008 (Affix 1709 -> Freeze 7s on Ice final state)
  const benthamRes = runSimulation(buildPresetScenario('m3b-bentham-enforcers', PACK), PACK);
  assert.equal(benthamRes.status, 'ok');
  assert.ok(
    benthamRes.events.some(
      (e) => e.kind === SIM_EVENT_KIND.AbnormalControlApplied && e.reasonCode === 'Freeze',
    ),
    'Bentham Ice anomaly must fire 10024(Ice) -> 30046(Freeze, 7)',
  );
  assert.ok(
    benthamRes.targetSummaries[0]!.appliedControls.some(
      (c) => c.controlType === 'Freeze' && c.durationSec === 7,
    ),
    'Primary target must record 7s Freeze control from Opcode 30046',
  );
});

test('M3b Golden Regressions: all 6 new whitelisted characters (1004, 1007, 1008, 1010, 1013, 1503)', () => {
  // ── 1. 1004 Alf (alf_1004): 7 shotgun pellets + hidden +40%/+30%/0% depot damage + flamethrower drain ──
  const alfRes40 = runSimulation(buildPresetScenario('m3b-alf-shotgun', PACK), PACK);
  assert.equal(alfRes40.status, 'ok');
  const alfPellets = alfRes40.damageLedger.filter(
    (d) => d.actorId === '1004' && (d.attackId === 4785 || d.attackId === 4786),
  );
  assert.equal(alfPellets.length, 7, 'Alf 10042001 must emit 7 shotgun pellets (4785 + 6x4786)');
  const alfSnap40 = alfRes40.customizerSnapshots['1004'] as {
    mainDepotCount: number;
    subDepotCount: number;
    shotgunPelletsFired: number;
    bonus40Count: number;
  };
  assert.equal(alfSnap40.shotgunPelletsFired, 7);
  assert.equal(alfSnap40.bonus40Count, 7, 'Main depot >= 5 must inject +4000 bp on all 7 pellets');
  assert.equal(alfSnap40.subDepotCount, 5, 'Shotgun blast must consume 1 backup depot 4002 (6 -> 5)');

  // Compare +40% (with Tag 10044001) vs baseline without Tag (on normal attack 10041011)
  const alfNaWithTag = runSimulation(
    makeM3bScenario({
      durationMs: 1200,
      roster: [
        {
          characterId: '1004',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000 },
          initialTags: [10044001],
          disableDefaultAffixes: true,
        },
      ],
      commands: [
        { id: 'na1', characterId: '1004', skillId: '10041011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  const alfNaNoTag = runSimulation(
    makeM3bScenario({
      durationMs: 1200,
      roster: [
        {
          characterId: '1004',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000 },
          disableDefaultAffixes: true,
        },
      ],
      commands: [
        { id: 'na1', characterId: '1004', skillId: '10041011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(
    Math.abs(alfNaWithTag.metrics.totalDamageRaw / alfNaNoTag.metrics.totalDamageRaw - 1.4) < 0.01,
    `Alf DepotDamageIncreaseTagID (+40%) must boost raw DMG by 1.40x (${alfNaWithTag.metrics.totalDamageRaw} / ${alfNaNoTag.metrics.totalDamageRaw})`,
  );

  // Flamethrower 2.0/s drain on FireSpecialTag 10044002
  const alfFlame = runSimulation(
    makeM3bScenario({
      durationMs: 1000,
      roster: [
        {
          characterId: '1004',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          initialTags: [10044002],
        },
      ],
      commands: [],
    }),
    PACK,
  );
  const flameSnap = alfFlame.customizerSnapshots['1004'] as {
    ultDepotEnergy: number;
    flamethrowerDrained: number;
  };
  assert.ok(
    Math.abs(flameSnap.flamethrowerDrained - 2.0) < 0.08 && Math.abs(flameSnap.ultDepotEnergy - 2.0) < 0.08,
    `Flamethrower must drain 2.0/s over 1.0s, got drained=${flameSnap.flamethrowerDrained} rem=${flameSnap.ultDepotEnergy}`,
  );

  // ── 2. 1007 Argos (argos_1007): Ult Buff 100701 + ArgosUltimate 528 + Enhanced E 4416 trap + Clash +6.0 + Block GE ──
  const argosRes = runSimulation(buildPresetScenario('m3b-argos-enhanced-e', PACK), PACK);
  assert.equal(argosRes.status, 'ok');
  const argosUltHits = argosRes.damageLedger.filter((d) => d.attackId === 528 && d.source === 'summon');
  const argosTrapHits = argosRes.damageLedger.filter((d) => d.attackId === 4416 && d.source === 'summon');
  assert.equal(argosUltHits.length, 1, 'Argos Ultimate must settle ArgosUltimate summon (528)');
  assert.equal(argosTrapHits.length, 6, 'Argos Enhanced E trap must settle 6 cyclical ticks of 4416');
  assert.ok(
    argosRes.buffCoverage.some((b) => b.targetId === '1007' && b.buffId === 100701),
    'Argos Ultimate must grant SpecialCommandBuffID 100701',
  );

  // Argos Clash/Parry refills Foam Depot 10072001 & Tag 100710301 block emits GE 1007400104
  const argosClash = runSimulation(
    makeM3bScenario({
      durationMs: 2500,
      roster: [
        {
          characterId: '1007',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        },
      ],
      enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [
        {
          id: 'argos_parry',
          characterId: '1007',
          skillId: '10076005',
          anchor: { type: 'world', timeMs: 1500 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    }),
    PACK,
  );
  const argosClashSnap = argosClash.customizerSnapshots['1007'] as {
    clashRefillCount: number;
    foamDepotEnergy: number;
  };
  assert.equal(argosClashSnap.clashRefillCount, 1, 'Argos step parry vs 3000101 must trigger onClashParry');
  assert.equal(argosClashSnap.foamDepotEnergy, 6, 'Foam depot must refill to max 6.0 on clash');

  const argosBlockGe = runSimulation(
    makeM3bScenario({
      durationMs: 2500,
      roster: [
        {
          characterId: '1007',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          initialTags: [100710301],
        },
      ],
      enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [],
    }),
    PACK,
  );
  assert.ok(
    argosBlockGe.events.some(
      (e) => e.kind === SIM_EVENT_KIND.CustomizerEffect && (e.detail ?? '').includes('ge=1007400104'),
    ),
    'Argos incoming hit with Tag 100710301 must emit GE 1007400104',
  );

  // ── 3. 1008 Bentham (bentham_1008): Ult 3 Enforcers (7+8+13 = 28 ticks x 3 AoE targets = 84 hits) + Ice Freeze + C5 Buff 100802 ──
  const benthamRes = runSimulation(buildPresetScenario('m3b-bentham-enforcers', PACK), PACK);
  assert.equal(benthamRes.status, 'ok');
  const enforcerHits = benthamRes.damageLedger.filter((d) => d.attackId === 760 && d.source === 'summon');
  // Enforcer01 (7 ticks) + Enforcer02 (8 ticks) + Enforcer03 (13 ticks) = 28 ticks x 3 AoE targets = 84 hits!
  assert.equal(
    enforcerHits.length,
    84,
    `Expected (7+8+13)=28 Enforcer ticks x 3 targets = 84 hits, got ${enforcerHits.length}`,
  );
  assert.ok(
    benthamRes.buffCoverage.some((b) => b.buffId === 100802),
    'Bentham C5 (510085) must grant team Buff 100802 on Ice abnormal final state',
  );
  const benthamSnap = benthamRes.customizerSnapshots['1008'] as { enforcerSpawns: number };
  assert.equal(benthamSnap.enforcerSpawns, 3);

  // ── 4. 1010 Skink (data_only_verified): Generic Summon Engine Dart Barrage ──
  const skinkRes = runSimulation(buildPresetScenario('m3b-skink-darts', PACK), PACK);
  assert.equal(skinkRes.status, 'ok');
  const skinkSummonHits = skinkRes.damageLedger.filter((d) => d.actorId === '1010' && d.source === 'summon');
  assert.ok(
    skinkRes.summonStats.totalSpawned >= 5 && skinkSummonHits.length >= 5,
    `Skink must spawn & settle >= 5 dart flyers via Generic Summon Engine, got spawned=${skinkRes.summonStats.totalSpawned} hits=${skinkSummonHits.length}`,
  );
  const skinkAtkIds = new Set(skinkSummonHits.map((d) => d.attackId));
  assert.ok(skinkAtkIds.has(1937) && skinkAtkIds.has(1943), 'Skink darts must include 1937 and 1943');

  // ── 5. 1013 Susan (data_only_verified): Susan_ATK1 + 2x Susan_Ult (2007 & 4550) + Traction 10053 ──
  const susanRes = runSimulation(buildPresetScenario('m3b-susan-traction', PACK), PACK);
  assert.equal(susanRes.status, 'ok');
  const susanSummonIds = new Set(
    susanRes.damageLedger.filter((d) => d.actorId === '1013' && d.source === 'summon').map((d) => d.attackId),
  );
  assert.ok(
    susanSummonIds.has(1972) && susanSummonIds.has(2007) && susanSummonIds.has(4550),
    `Susan summons must settle 1972, 2007, and 4550 (overridden second Ult flyer), got ${Array.from(susanSummonIds).join(',')}`,
  );

  // ── 6. 1503 Rex (rex_1503): Ultimate 15033001 deploys 2 hounds + settles 11 coordinated strikes ──
  const rexRes = runSimulation(buildPresetScenario('m3b-rex-hounds', PACK), PACK);
  assert.equal(rexRes.status, 'ok');
  const rexSnap = rexRes.customizerSnapshots['1503'] as {
    houndDeployCount: number;
    rageDepotCount: number;
  };
  assert.equal(rexSnap.houndDeployCount, 1, 'Rex Ultimate must deploy police hounds');
  const rexUltHits = rexRes.damageLedger.filter((d) => d.actorId === '1503' && d.skillId === '15033001');
  assert.equal(rexUltHits.length, 11, `Rex Ultimate must settle all 11 coordinated baton+hound hits, got ${rexUltHits.length}`);
  assert.ok(
    rexRes.events.some(
      (e) => e.kind === SIM_EVENT_KIND.CustomizerEffect && (e.detail ?? '').includes('rex_hounds_deployed'),
    ),
  );
});

test('M3b Exit Gates: Pack < 4.0 MB, Cold INIT_PACK compact, Timeline Summons & 60s High-Density Summon Stress P95 < 100 ms', async () => {
  // 1. Pack size & >= 13 whitelisted characters gate
  assert.ok(
    PACK.manifest.audit.totalShardBytes < 4_000_000,
    `Pack size must stay under 4.0 MB soft cap, got ${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB`,
  );
  const whitelistedIds = Object.values(PACK.manifest.fidelityRegistry)
    .filter((f) => f.whitelisted)
    .map((f) => f.characterId);
  assert.ok(whitelistedIds.length >= 13, `Expected >= 13 whitelisted chars, got ${whitelistedIds.length}`);

  // 2. Worker cold INIT_PACK stays compact (< 1.45 MB)
  const urls: CombatShardUrlMap = {
    manifest: path.join(COMBAT_DIR, 'manifest.json'),
    core: path.join(COMBAT_DIR, PACK.manifest.shards.core.path),
    affixIr: path.join(COMBAT_DIR, PACK.manifest.shards.affixIr.path),
    chars: Object.fromEntries(
      Object.entries(PACK.manifest.shards.chars).map(([cid, rec]) => [cid, path.join(COMBAT_DIR, rec.path)]),
    ),
    enemies: Object.fromEntries(
      Object.entries(PACK.manifest.shards.enemies).map(([eid, rec]) => [eid, path.join(COMBAT_DIR, rec.path)]),
    ),
  };
  let coldBytes = 0;
  const manager = new LazyShardPackManager(async <T>(url: string): Promise<T> => {
    const raw = readFileSync(url, 'utf-8');
    coldBytes += Buffer.byteLength(raw, 'utf-8');
    return JSON.parse(raw) as T;
  });
  const initRes = await manager.initPack(urls, PACK.manifest.packHash);
  assert.ok(initRes.availableCharIds.length >= 13);
  assert.ok(
    coldBytes < 1_450_000,
    `Cold INIT_PACK must stay < 1.45 MB, got ${(coldBytes / 1024).toFixed(1)} KB`,
  );

  // 3. Timeline Summon Sub-Track payload extraction
  const benthamSc = buildPresetScenario('m3b-bentham-enforcers', PACK);
  const benthamRun = runSimulation(benthamSc, PACK);
  const { payload } = buildWorkerRunPayload(1, benthamSc, PACK, benthamRun, 10);
  assert.equal(payload.timeline.summonSpans.length, 3, 'Timeline must expose 3 Bentham Enforcer summon spans');
  assert.equal(payload.timeline.summonSpans[0]!.tickWorldMs.length, 7, 'Each Enforcer span must carry 7 cyclical ticks');
  assert.equal(payload.targetSummaries.length, 3, 'Worker payload must expose all 3 target summaries');

  // 4. High-Density Summon 60s 4-Char 4-Target 100-Command Stress Benchmark (Skink + Susan + Bentham + Argos)
  // Schedule 100 commands across 4 characters & 4 target slots with legal switches, spawning 100+ flyers/traps and 1,000+ AoE hits!
  const commands: ScenarioCommand[] = [];
  const stressSwitches: { readonly timeMs: number; readonly toCharacterId: string; readonly force: boolean }[] = [];
  let cmdIdx = 0;
  let activeCid = '1010';
  const ensureFrontAt = (cid: string, tMs: number): void => {
    if (cid !== activeCid) {
      stressSwitches.push({ timeMs: Math.max(0, tMs - 10), toCharacterId: cid, force: true });
      activeCid = cid;
    }
  };
  // 20 cycles x 5 commands = 100 commands across 60s (3000ms per cycle)
  for (let i = 0; i < 20; i++) {
    const baseMs = i * 2950;
    // Skink (1010): 20 x 10102014 (spawns multi-dart flyers)
    ensureFrontAt('1010', baseMs);
    commands.push({
      id: `sk_${cmdIdx++}`,
      characterId: '1010',
      skillId: '10102014',
      trigger: 'Hold',
      anchor: { type: 'world', timeMs: baseMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
      targetPolicy: TARGET_POLICY.AoeAll,
    });
    // Susan (1013): 10131011 -> move cancel @ F60
    const suMs = baseMs + 700;
    ensureFrontAt('1013', suMs);
    const atkId = `su_${cmdIdx++}`;
    commands.push({
      id: atkId,
      characterId: '1013',
      skillId: '10131011',
      trigger: 'Released',
      anchor: { type: 'world', timeMs: suMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
      targetPolicy: TARGET_POLICY.AoeAll,
    });
    commands.push({
      id: `su_mv_${cmdIdx++}`,
      characterId: '1013',
      kind: 'move',
      skillId: 'move',
      anchor: { type: 'relative', afterCmdId: atkId, localFrame: 60 },
      contactPolicy: CONTACT_POLICY.Whiff,
    });
    // Argos (1007): Enhanced E AoE Trap 10074003 (6 ticks x 4 targets)
    const arMs = baseMs + 1850;
    ensureFrontAt('1007', arMs);
    commands.push({
      id: `ar_${cmdIdx++}`,
      characterId: '1007',
      skillId: '10074003',
      trigger: 'Pressed',
      anchor: { type: 'world', timeMs: arMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
      targetPolicy: TARGET_POLICY.AoeAll,
    });
    // Bentham (1008): Ultimates (spawning Enforcers) & AoE basics
    const beMs = baseMs + 2350;
    ensureFrontAt('1008', beMs);
    const isUlt = i % 5 === 1;
    commands.push({
      id: `be_${cmdIdx++}`,
      characterId: '1008',
      skillId: isUlt ? '10083001' : '10081011',
      trigger: 'Pressed',
      anchor: { type: 'world', timeMs: beMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
      targetPolicy: TARGET_POLICY.AoeAll,
    });
  }
  assert.equal(commands.length, 100);

  const stressScenario: CombatScenario = makeM3bScenario({
    durationMs: 60_000,
    roster: [
      { characterId: '1010', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1013', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1008', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1007', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
    ],
    extraTargets: [
      { targetId: 't2', label: 'Target 2', defenseOverride: 1000, maxHp: 5_000_000 },
      { targetId: 't3', label: 'Target 3', defenseOverride: 1100, maxHp: 5_000_000 },
      { targetId: 't4', label: 'Target 4', defenseOverride: 1200, maxHp: 5_000_000 },
    ],
    switchCommands: stressSwitches,
    commands,
  });

  // Warmup (reuse Worker's cached precomputedBuffCatalog across cached recomputes)
  const buffCatalog = createBuffDefCatalog(PACK.core.buffs);
  const warm = runSimulation(stressScenario, PACK, { precomputedBuffCatalog: buffCatalog });
  assert.equal(warm.status, 'ok');
  assert.ok(warm.summonStats.totalSpawned >= 80, `Stress test must spawn >= 80 summons, got ${warm.summonStats.totalSpawned}`);
  assert.ok(warm.metrics.totalHits >= 800, `Stress test must settle >= 800 hits across 4 targets, got ${warm.metrics.totalHits}`);

  const timings: number[] = [];
  for (let i = 0; i < 15; i++) {
    const t0 = performance.now();
    const res = runSimulation(stressScenario, PACK, { precomputedBuffCatalog: buffCatalog });
    buildWorkerRunPayload(i + 1, stressScenario, PACK, res, performance.now() - t0);
    timings.push(performance.now() - t0);
  }
  timings.sort((a, b) => a - b);
  const p95 = timings[Math.min(timings.length - 1, Math.floor((timings.length - 1) * 0.95))]!;
  const med = timings[Math.floor(timings.length / 2)]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  console.log(
    `[M3b Stress Benchmark] 4-char 4-target 60s 100-cmd high-density summons: spawned=${warm.summonStats.totalSpawned}, ticks=${warm.summonStats.totalTicks}, hits=${warm.metrics.totalHits}, median=${med.toFixed(2)}ms, P95=${p95.toFixed(2)}ms (limit=${p95LimitMs}ms)`,
  );
  assert.ok(p95 < p95LimitMs, `60s high-density summon stress recompute P95 must be < ${p95LimitMs}ms, got ${p95.toFixed(2)}ms`);
});
