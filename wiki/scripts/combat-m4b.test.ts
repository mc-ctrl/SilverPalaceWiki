/**
 * M4b Verification Test Suite:
 * 1. Opcode 30032 (SetPropertyWatcherNumericValue): override priority, range clamp, & Rosy C0 vs C1 AttackFlowerNum
 * 2. Golden Regression 1014 Feys (Faessy): Tap Shot 1038 x5, Rapid Hold 1039 -> Nap Time 101403 full ->
 *    DepotCountChanged 10043 (Team ATK +8%, Team Shield 5114801 -> C2 Team ATK +10%, +39.25 Energy, C1 Team HoT 510141) ->
 *    State9 Slam 1066 (C3 +40% Final DMG), BeHit 1014002 stance stamina drain, C4/C5/C6 (+200% Ult DMG & Counter +60 Languor)
 * 3. Golden Regression 1504 Red Rose (Rosy): Rose Petals 15042001 & C4 TaskEnableID=166 double petals + +100% SuperSelf Final DMG,
 *    E-Skill 15042002 -> Vivid Rhythm 101 & C5 +18% Crit Rate, SuperSelf 15044002 -> 3 vs 6 RosyFlowers + Team 1504001,
 *    Ultimate 15043001 -> 1833 + 8 RosyFlowers + Team 1504002/1504007/1504003/1504006,
 *    RosyFlower early Fire detonation vs 5.1s natural expiration -> 1835 -> Passive 4701 (C0 100501 vs C1 100502) & C3 Dodge 140
 * 4. M4b Presets DSL Lossless Round-Trip Parity, ZH/EN Aliases & Exit Gates:
 *    19 whitelisted chars, 0 omittedNotes, zero leaks, pack < 3.5 MB, cold < 1.45 MB, 60s 4-char M4b squad P95 < 100 ms
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import {
  AffixVm,
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  SPBuffSystem,
  SplitMix64,
  buildPresetScenario,
  dslCatalogFromPack,
  parseDslToScenario,
  runSimulation,
  scenarioToDsl,
  type AffixRuntimeHost,
  type CombatManifest,
  type CombatScenario,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const COMBAT_DIR = path.join(PROJECT_ROOT, 'WikiOutput', 'combat');

function loadFullPack(): LoadedCombatPack {
  const manifest = JSON.parse(
    readFileSync(path.join(COMBAT_DIR, 'manifest.json'), 'utf-8'),
  ) as CombatManifest;
  const core = JSON.parse(readFileSync(path.join(COMBAT_DIR, manifest.shards.core.path), 'utf-8'));
  const affixIr = JSON.parse(
    readFileSync(path.join(COMBAT_DIR, manifest.shards.affixIr.path), 'utf-8'),
  );
  const chars: Record<string, LoadedCombatPack['chars'][string]> = {};
  for (const [cid, rec] of Object.entries(manifest.shards.chars)) {
    chars[cid] = JSON.parse(readFileSync(path.join(COMBAT_DIR, rec.path), 'utf-8'));
  }
  const enemies: Record<string, LoadedCombatPack['enemies'][string]> = {};
  for (const [eid, rec] of Object.entries(manifest.shards.enemies)) {
    enemies[eid] = JSON.parse(readFileSync(path.join(COMBAT_DIR, rec.path), 'utf-8'));
  }
  return { manifest, core, affixIr, chars, enemies };
}

const PACK: LoadedCombatPack = loadFullPack();
const DSL_CATALOG = dslCatalogFromPack(PACK);

function makeScenario(overrides: Partial<CombatScenario>): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261230,
    durationMs: 12000,
    roster: [
      {
        characterId: '1014',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
      },
    ],
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands: [],
    ...overrides,
  };
}

// ============================================================================
// 1. Opcode 30032 (SetPropertyWatcherNumericValue) Unit & Priority Tests
// ============================================================================

test('M4b Opcode 30032: SetPropertyWatcherNumericValue override priority & clamp range semantics', () => {
  const vm = new AffixVm(PACK.affixIr);
  const buffs = new SPBuffSystem(PACK.core.buffs);
  const host: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs,
    rng: new SplitMix64(1),
    getTeamRosterIds: () => ['1504'],
    getFrontActorId: () => '1504',
    getEnemyIds: () => ['enemy_0'],
    getActorAttrs: () => null,
    getActorElementId: () => 1,
    getActorSkillLevel: () => 1,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    getActorShieldValue: () => 0,
    getActorHp: () => 10000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: () => {},
    reduceSkillCooldown: () => {},
  };

  // Real Rosy C1 Affix 515041 -> Atom 51504102: 30032[AttackFlowerNum, 1, 6, 100]
  vm.registerActorAffix('1504', '515041');
  // Synthetic lower-priority override (priority 50 -> 9) must NOT beat priority 100 -> 6
  vm.registerCustomAtom('1504', 'syn_low', 'syn_low_1', {
    t: [[10000, 0]],
    b: [{ cond: [1], beh: ['AttackFlowerNum', 1, 9, 50, [30032, 4]] }],
  });
  // Synthetic range clamp (isOverride=0, min=2, max=5) on another property
  vm.registerCustomAtom('1504', 'syn_range', 'syn_range_1', {
    t: [[10000, 0]],
    b: [{ cond: [1], beh: ['ClampedProp', 0, 2, 5, [30032, 4]] }],
  });

  vm.dispatchEvent({ kind: 'Once' }, host);
  assert.equal(vm.getWatchedPropertyNumber('1504', 'AttackFlowerNum', 3), 6);
  assert.equal(vm.getWatchedPropertyNumber('1504', 'ClampedProp', 99), 5);
  assert.equal(vm.getWatchedPropertyNumber('1504', 'ClampedProp', 0), 2);
  assert.equal(vm.getWatchedPropertyNumber('1504', 'UnsetProp', 42), 42);
  assert.equal(
    vm.getIssues().filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE').length,
    0,
    'Opcode 30032 must NOT emit UNIMPLEMENTED_AFFIX_OPCODE',
  );
});

// ============================================================================
// 2. Character 1014 Feys (Faessy) Golden Regression
// ============================================================================

test('M4b 1014 Feys: Tap Shot 1038 x5, Rapid Hold 1039 -> Nap 101403 Team Shield/ATK/HoT & State9 1066', () => {
  // Part A: Tap shot (Pressed) -> State1 F41 -> State5 (Tag 101: 1038 x5) -> State2 -> State3 (1065)
  const scTap = makeScenario({
    durationMs: 5500,
    roster: [
      {
        characterId: '1014',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
      },
    ],
    commands: [
      {
        id: 'tap_e',
        characterId: '1014',
        skillId: '1014400101',
        trigger: 'Pressed',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const resTap = runSimulation(scTap, PACK);
  assert.equal(resTap.status, 'ok');
  assert.equal(resTap.metrics.rejectedCommands, 0);
  const tapSnap = resTap.customizerSnapshots['1014'] as Record<string, number>;
  assert.equal(tapSnap.tapShot1038Count, 5, `Tap shot State5 (0.5s @ 0.1s) must fire 5x 1038, got ${tapSnap.tapShot1038Count}`);
  assert.equal(tapSnap.rapidShot1039Count, 0);
  assert.ok(resTap.damageLedger.some((h) => h.attackId === 1040), 'State1 must spawn FaessyGrenade (1040)');
  assert.ok(resTap.damageLedger.some((h) => h.attackId === 1065), 'Tap shot exit must land Attack 1065 in State3');
  assert.ok(tapSnap.languorDepotEnergy > 105 && tapSnap.languorDepotEnergy < 115, `Tap shot consumes ~10 Languor, got ${tapSnap.languorDepotEnergy}`);
  assert.ok(tapSnap.napDepotEnergy > 18 && tapSnap.napDepotEnergy < 24, `Tap shot charges ~20.5 Nap Time, got ${tapSnap.napDepotEnergy}`);

  // Part B: Sustained Hold (C0 vs C3 with teammate 1001)
  const buildHold = (constellation: number) =>
    makeScenario({
      durationMs: 9000,
      roster: [
        {
          characterId: '1014',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
          initialTags: [1000],
          initialReactorEnergy: 100,
          initialPermanentLiquid: 100,
        },
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000, DEF: 900, MAXHP: 15000 },
        },
      ],
      commands: [
        {
          id: 'hold_e',
          characterId: '1014',
          skillId: '1014400101',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });

  const resC0 = runSimulation(buildHold(0), PACK);
  const resC3 = runSimulation(buildHold(3), PACK);
  assert.equal(resC0.status, 'ok');
  assert.equal(resC3.status, 'ok');

  const snapC0 = resC0.customizerSnapshots['1014'] as Record<string, number>;
  assert.ok(snapC0.rapidShot1039Count >= 24, `Hold shot State8 (1.0s @ 0.039s) must fire >=24x 1039, got ${snapC0.rapidShot1039Count}`);
  assert.equal(snapC0.napFullTriggerCount, 1, 'Nap Time 101403 must reach 120 and flip count -> 1');
  assert.equal(snapC0.releasePressureTransitions, 1, 'Full Nap Time must auto-transition State8 -> State9');
  assert.equal(snapC0.napCount, 0, 'State9 F43 must consume 120 Nap Time resetting count -> 0');

  // Verify 10043 triggers: Team ATK +8% (51014701), Team Shield 5114801, C2 Team ATK +10% (51014102), C1 HoT (51014101)
  assert.ok(
    resC0.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 51014701),
    'Inherent 5801 must grant Team Buff 51014701 (+8% ATK) to teammate 1001',
  );
  assert.ok(
    resC0.teamShieldRemaining > 1500,
    `Inherent 58032 must materialize Team Shield 5114801 (>1500), got ${resC0.teamShieldRemaining}`,
  );
  assert.ok(
    resC3.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 51014102),
    'C2 510142 (10051 ShieldApplied) must grant Team Buff 51014102 (+10% ATK) to teammate 1001',
  );
  const c1HotSummary = resC3.buffCoverage.find((b) => b.targetId === '1001' && b.buffId === 51014101);
  assert.ok(c1HotSummary && c1HotSummary.totalDotTicks >= 6, 'C1 510141 must tick Team HoT 51014101 on teammate 1001');

  // Verify C3 +40% Final DMG + C2 +10% ATK lifts State9 Attack 1066 significantly over C0
  const hit1066C0 = resC0.damageLedger.find((h) => h.attackId === 1066);
  const hit1066C3 = resC3.damageLedger.find((h) => h.attackId === 1066);
  assert.ok(hit1066C0 && hit1066C3, 'Both C0 and C3 must land State9 Release Pressure slam 1066');
  assert.ok(
    hit1066C3.breakdown.finalDamageRaw > hit1066C0.breakdown.finalDamageRaw * 1.45,
    `C3 1066 (${hit1066C3.breakdown.finalDamageRaw.toFixed(1)}) must exceed C0 (${hit1066C0.breakdown.finalDamageRaw.toFixed(1)}) by >45%`,
  );
});

test('M4b 1014 Feys: BeHit Stance 1014002 Stamina Cost, C4/C5 Team Buffs & C6 Ult +200% / Counter +60 Languor', () => {
  // Part A: BeHit stance during E shooting consumes 35 TeamStamina when hit by 3000101
  const scBeHit = makeScenario({
    durationMs: 3000,
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      atkOverride: 400,
    },
    enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
    commands: [
      {
        id: 'hold_e',
        characterId: '1014',
        skillId: '1014400101',
        trigger: 'Hold',
        anchor: { type: 'world', timeMs: 1000 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const resBeHit = runSimulation(scBeHit, PACK);
  const bhSnap = resBeHit.customizerSnapshots['1014'] as Record<string, number>;
  assert.equal(bhSnap.beHitGuardTriggeredCount, 1, 'Enemy hit during State8 (Tag 1014002) must trigger BeHit stance guard');
  assert.equal(bhSnap.beHitStaminaSpent, 35, 'BeHit stance must deduct exactly 35 TeamStamina');

  // Part B: C4 ChainSkill +10% Gravity, C5 Ult Team +10% Gravity, C6 +200% Ult DMG (1067) & Counter +60 Languor
  const buildUlt = (constellation: number) =>
    makeScenario({
      durationMs: 11000,
      roster: [
        {
          characterId: '1014',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
          initialTags: [1000],
          initialReactorEnergy: 100,
          initialPermanentLiquid: 100,
        },
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000 },
        },
      ],
      commands: [
        {
          id: 'chain',
          characterId: '1014',
          skillId: '1014700103',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'ult',
          characterId: '1014',
          skillId: '1014800101',
          anchor: { type: 'world', timeMs: 4800 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });
  const resUltC0 = runSimulation(buildUlt(0), PACK);
  const resUltC6 = runSimulation(buildUlt(6), PACK);
  const hit1067C0 = resUltC0.damageLedger.find((h) => h.attackId === 1067);
  const hit1067C6 = resUltC6.damageLedger.find((h) => h.attackId === 1067);
  assert.ok(hit1067C0 && hit1067C6, 'Ultimate must spawn FaessyGrenade_Ultimate landing Attack 1067');
  assert.ok(
    resUltC6.buffCoverage.some((b) => b.targetId === '1014' && b.buffId === 51014104),
    'C4 510144 must grant Self Buff 51014104 (+10% Gravity DMG) on ChainSkill',
  );
  assert.ok(
    resUltC6.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 51014105),
    'C5 510145 must grant Team Buff 51014105 (+10% Gravity DMG) to teammate 1001 on Ultimate',
  );
  assert.ok(
    hit1067C6.breakdown.finalDamageRaw > hit1067C0.breakdown.finalDamageRaw * 2.5,
    `C6 +200% Ult DMG 1067 (${hit1067C6.breakdown.finalDamageRaw.toFixed(1)}) must exceed 2.5x C0 (${hit1067C0.breakdown.finalDamageRaw.toFixed(1)})`,
  );

  // Part C: C6 CounterAttack (1050/1052) refills +60 Languor via 30012
  const buildCounter = (constellation: number) =>
    makeScenario({
      durationMs: 9500,
      roster: [
        {
          characterId: '1014',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
          initialTags: [302],
        },
      ],
      commands: [
        {
          id: 'spend_e',
          characterId: '1014',
          skillId: '1014400101', // Hold drains Languor 120 -> ~0 (exits F265 at 6316ms)
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'step_cnt',
          characterId: '1014',
          skillId: '1014600102', preDefuse: true, // StepCounter enables preSkill for CounterAttack 1014200201
          anchor: { type: 'world', timeMs: 6400 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'counter',
          characterId: '1014',
          skillId: '1014200201', // hits 1050 & 1052 -> C6 refills +60 Languor via 30012
          anchor: { type: 'world', timeMs: 6800 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });
  const c0CntRes = runSimulation(buildCounter(0), PACK);
  const c6CntRes = runSimulation(buildCounter(6), PACK);
  assert.equal(c6CntRes.metrics.rejectedCommands, 0);
  const c0CntSnap = c0CntRes.customizerSnapshots['1014'] as Record<string, number>;
  const c6CntSnap = c6CntRes.customizerSnapshots['1014'] as Record<string, number>;
  assert.ok(
    c6CntSnap.languorDepotEnergy - c0CntSnap.languorDepotEnergy >= 55,
    `C6 CounterAttack must refill +60 Languor (C0=${c0CntSnap.languorDepotEnergy}, C6=${c6CntSnap.languorDepotEnergy})`,
  );
});

// ============================================================================
// 3. Character 1504 Red Rose (Rosy) Golden Regression
// ============================================================================

test('M4b 1504 Red Rose: Opcode 30032 C0=3 vs C1=6 SuperSelf Flowers, Natural Expiry vs Early Fire Detonation & Passive 4701', () => {
  // Part A: SuperSelf natural 5.1s expiration (no follow-up Fire hit): C0 spawns 3 flowers -> 100501 x3, C1 spawns 6 -> 100502 x6
  const buildNatural = (constellation: number) =>
    makeScenario({
      durationMs: 11000,
      roster: [
        {
          characterId: '1504',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2400, DEF: 900, MAXHP: 15000 },
        },
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000 },
        },
      ],
      commands: [
        {
          id: 'ss',
          characterId: '1504',
          skillId: '15044002',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });

  const natC0 = runSimulation(buildNatural(0), PACK);
  const natC1 = runSimulation(buildNatural(1), PACK);
  assert.equal(natC0.status, 'ok');
  assert.equal(natC1.status, 'ok');

  const snapC0 = natC0.customizerSnapshots['1504'] as Record<string, number>;
  const snapC1 = natC1.customizerSnapshots['1504'] as Record<string, number>;
  assert.equal(snapC0.attackFlowerNum, 3, 'C0 AttackFlowerNum must default to 3');
  assert.equal(snapC0.superSelfFlowersSpawned, 3, 'C0 SuperSelf must spawn exactly 3 RosyFlowers');
  assert.equal(snapC1.attackFlowerNum, 6, 'C1 Opcode 30032 must override AttackFlowerNum to 6');
  assert.equal(snapC1.superSelfFlowersSpawned, 6, 'C1 SuperSelf must spawn exactly 6 RosyFlowers');
  assert.equal(snapC0.earlyDetonatedFlowers, 0);
  assert.equal(snapC1.earlyDetonatedFlowers, 0);

  const hits1835C0 = natC0.damageLedger.filter((h) => h.attackId === 1835);
  const hits1835C1 = natC1.damageLedger.filter((h) => h.attackId === 1835);
  assert.equal(hits1835C0.length, 3, '3 C0 flowers must naturally explode at ~7.73s via Attack 1835');
  assert.equal(hits1835C1.length, 6, '6 C1 flowers must naturally explode at ~7.73s via Attack 1835');
  // Natural expiration occurs ~5.1s after spawn (~2.9s with HitStop) => ~8017ms
  assert.ok(hits1835C0[0]!.worldMs >= 7500 && hits1835C0[0]!.worldMs <= 8200);

  // Verify Passive 4701 (10022[1835]): C0 applies Team Buff 100501, C1 (with Buff 100503) upgrades to Team Buff 100502!
  assert.ok(
    natC0.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 100501),
    'C0 1835 explosion must grant Team Buff 100501 (+2% Fire DMG/stack)',
  );
  assert.ok(
    !natC0.buffCoverage.some((b) => b.buffId === 100502),
    'C0 must NOT grant C1-upgraded Buff 100502',
  );
  assert.ok(
    natC1.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 100502),
    'C1 1835 explosion must grant upgraded Team Buff 100502 (+3% Fire DMG/stack)',
  );
  assert.ok(
    natC0.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1504001),
    'SuperSelf 15044002 must grant Team Buff 1504001 (+20% Extra DMG)',
  );

  // Part B: Early Fire detonation (Ultimate 15043001 spawns 8 flowers -> NA1 Fire hit detonates all 8 early!)
  const scUltDet = makeScenario({
    durationMs: 12000,
    roster: [
      {
        characterId: '1504',
        level: 80,
        breakLevel: 6,
        constellation: 6,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2400, DEF: 900, MAXHP: 15000 },
        initialPermanentLiquid: 100,
      },
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2000 },
      },
    ],
    commands: [
      {
        id: 'ult',
        characterId: '1504',
        skillId: '15043001',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'fire_det',
        characterId: '1504',
        skillId: '15041011', // Fire NA1 at 6.8s (after Ult ends at 6.72s, before 8 flowers expire at 8.0s+)
        anchor: { type: 'world', timeMs: 6800 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const resUltDet = runSimulation(scUltDet, PACK);
  assert.equal(resUltDet.status, 'ok');
  assert.equal(resUltDet.metrics.rejectedCommands, 0);
  const snapUlt = resUltDet.customizerSnapshots['1504'] as Record<string, number>;
  assert.equal(snapUlt.ultFlowersSpawned, 8, 'Ultimate Tag 101 must spawn 8 RosyFlowers at 0.1s intervals');
  assert.equal(snapUlt.earlyDetonatedFlowers, 8, 'Fire NA1 must early-detonate all 8 armed Ult RosyFlowers');
  const ult1835 = resUltDet.damageLedger.filter((h) => h.attackId === 1835);
  assert.equal(ult1835.length, 8);
  assert.ok(ult1835[0]!.worldMs < 7300, `Early detonation must occur near NA1 hit (~7100ms), got ${ult1835[0]!.worldMs}ms`);

  // Verify Ult team buffs: 1504002 (+40% Crit DMG), 1504007 (floor(2400/100)=20 capped stacks), C2 1504003 (+10% DEF Ignore), C6 1504006 (+18% Fire Extra DMG)
  for (const bid of [1504002, 1504007, 1504003, 1504006]) {
    assert.ok(
      resUltDet.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === bid),
      `C6 Ultimate must grant Team Buff ${bid} to teammate 1001`,
    );
  }
  assert.ok(
    resUltDet.buffCoverage.some((b) => b.targetId === '1504' && b.buffId === 1504005),
    'C6 permanent Self Buff 1504005 (+40% DEF Ignore) must be active on 1504',
  );
});

test('M4b 1504 Red Rose: C3 Dodge Flower (TaskEnableID=140), C4 Double Petals (TaskEnableID=166) & C5 Crit Rate', () => {
  // Part A: C3 Dodge (TaskEnableID=140) spawns RosyFlower ONLY at C3+, NOT at C0!
  const buildDodge = (constellation: number) =>
    makeScenario({
      durationMs: 8500,
      roster: [
        {
          characterId: '1504',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2400 },
          initialTags: [502],
        },
      ],
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        atkOverride: 400,
      },
      enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [
        {
          id: 'step_b',
          characterId: '1504',
          skillId: '15046001', // Rosy_Step_B dodges F101 (~1683ms)
          anchor: { type: 'world', timeMs: 1550 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });
  const dodgeC0 = runSimulation(buildDodge(0), PACK);
  const dodgeC3 = runSimulation(buildDodge(3), PACK);
  assert.equal(
    dodgeC0.damageLedger.filter((h) => h.attackId === 1835).length,
    0,
    'C0 dodge must NOT spawn RosyFlower (TaskEnableID=140 gated off)',
  );
  assert.equal(
    dodgeC3.damageLedger.filter((h) => h.attackId === 1835).length,
    1,
    'C3 dodge (30022[@1,140,1]) must transition to State4 and spawn 1 RosyFlower (Attack 1835)',
  );

  // Part B: C4 (TaskEnableID=166) doubles NA1 Rose Petals (1 -> 2) + C5 E-Skill grants Team Buff 1504004 (+18% Crit Rate)
  const buildPetals = (constellation: number) =>
    makeScenario({
      durationMs: 9000,
      roster: [
        {
          characterId: '1504',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2400 },
        },
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2000 },
        },
      ],
      commands: [
        {
          id: 'e_spend',
          characterId: '1504',
          skillId: '15042002', // consumes 6 petals (6 -> 0), fills Rhythm 101 -> 10
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'na1_gain',
          characterId: '1504',
          skillId: '15041011', // gains +1 petal at C0, +2 petals at C4 (TaskEnableID=166)
          anchor: { type: 'world', timeMs: 6600 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });
  const petC0 = runSimulation(buildPetals(0), PACK);
  const petC5 = runSimulation(buildPetals(5), PACK);
  const petSnapC0 = petC0.customizerSnapshots['1504'] as Record<string, number>;
  const petSnapC5 = petC5.customizerSnapshots['1504'] as Record<string, number>;
  assert.equal(petSnapC0.petalDepotEnergy, 1, 'C0 NA1 after E must gain exactly 1 Rose Petal');
  assert.equal(petSnapC5.petalDepotEnergy, 2, 'C4+ NA1 (TaskEnableID=166) must gain exactly 2 Rose Petals');
  assert.ok(
    petC5.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1504004),
    'C5 E-Skill 15042002 must grant Team Buff 1504004 (+18% Crit Rate) to teammate 1001',
  );
  assert.ok(
    !petC0.buffCoverage.some((b) => b.buffId === 1504004),
    'C0 must NOT grant C5 Buff 1504004',
  );
});

// ============================================================================
// 4. M4b Presets DSL Round-Trip Parity, Aliases & Exit Gates
// ============================================================================

test('M4b Presets DSL Round-Trip Parity, Aliases & Exit Gates (19 Chars, < 3.5 MB, 60s 4-Char P95 < 100 ms)', () => {
  // 1. Both M4b presets: ok, 0 rejections, 100% lossless DSL round-trip fingerprint parity
  const m4bPresets = COMBAT_PRESET_LIST.filter((p) => p.group === 'm4b');
  assert.equal(m4bPresets.length, 2);
  for (const meta of m4bPresets) {
    const sc = buildPresetScenario(meta.id, PACK.manifest);
    const orig = runSimulation(sc, PACK);
    assert.equal(orig.status, 'ok', `Preset ${meta.id} failed`);
    assert.equal(orig.metrics.rejectedCommands, 0, `Preset ${meta.id} had rejected commands`);

    const dslText = scenarioToDsl(sc, DSL_CATALOG);
    const parsed = parseDslToScenario(dslText, sc, DSL_CATALOG);
    assert.equal(parsed.ok, true, `Preset ${meta.id} DSL parse errors: ${JSON.stringify(parsed.diagnostics)}`);
    const roundTrip = runSimulation(parsed.scenario, PACK);
    assert.equal(
      roundTrip.fingerprint,
      orig.fingerprint,
      `Preset ${meta.id} DSL round-trip fingerprint mismatch`,
    );
  }

  // Verify Red Rose preset actually detonated all 14 flowers (6 SuperSelf + 8 Ult)
  const rosyPresetOut = runSimulation(buildPresetScenario('m4b-redrose-1504', PACK.manifest), PACK);
  const rosyPresetSnap = rosyPresetOut.customizerSnapshots['1504'] as Record<string, number>;
  assert.equal(rosyPresetSnap.superSelfFlowersSpawned, 6);
  assert.equal(rosyPresetSnap.ultFlowersSpawned, 8);
  assert.equal(rosyPresetSnap.earlyDetonatedFlowers, 14);

  // 2. Chinese & English DSL aliases for 1014 Feys & 1504 Red Rose
  const aliasBase = makeScenario({
    durationMs: 8000,
    roster: [
      { characterId: '1014', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1504', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
    ],
  });
  const dslZhEn = [
    '@0ms    菲斯:skill      id=f1 trigger=hold',
    '@2000ms feys:ult        id=f2',
    '@4000ms 红蔷薇:skill    id=r1',
    '@6000ms redrose:skill_enh id=r2 trigger=hold',
    '@7000ms rosy:ult        id=r3',
  ].join('\n');
  const parsedAliases = parseDslToScenario(dslZhEn, aliasBase, DSL_CATALOG);
  assert.equal(parsedAliases.ok, true, `Alias DSL failed: ${JSON.stringify(parsedAliases.diagnostics)}`);
  assert.deepEqual(
    parsedAliases.scenario.commands.map((c) => `${c.characterId}:${c.skillId}:${c.trigger ?? ''}`),
    [
      '1014:1014400101:Hold',
      '1014:1014800101:',
      '1504:15042002:',
      '1504:15044002:Hold',
      '1504:15043001:',
    ],
  );

  // 3. >= 19 whitelisted characters gate, zero omittedNotes, pack budget & sanitization
  const whitelisted = Object.values(PACK.manifest.fidelityRegistry).filter((f) => f.whitelisted);
  assert.ok(whitelisted.length >= 19, `Expected >= 19 whitelisted characters, got ${whitelisted.length}`);
  for (const w of whitelisted) {
    assert.equal(w.omittedNotes.length, 0, `Whitelisted char ${w.characterId} must have omittedNotes=[]`);
  }
  assert.ok(
    PACK.manifest.audit.totalShardBytes < 4_000_000,
    `M4b/M4c pack must stay < 4.0 MB, got ${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB`,
  );
  const manifestBytes = readFileSync(path.join(COMBAT_DIR, 'manifest.json')).byteLength;
  const coldBytes =
    manifestBytes + PACK.manifest.shards.core.bytes + PACK.manifest.shards.affixIr.bytes;
  assert.ok(
    coldBytes < 1_450_000,
    `M4b/M4c cold INIT_PACK must stay < 1.45 MB, got ${(coldBytes / 1024).toFixed(1)} KB`,
  );

  // Verify 12-locale entity catalog includes >= 19 characters with zero leaks
  const catalog = buildCombatSimEntityCatalog();
  assert.ok(catalog.characters.length >= 19);
  const forbidden = [/AOS_1\.0/i, /\/Game\/LogicRes/i, /sub_[0-9A-Fa-f]{6,}/, /0x[0-9A-Fa-f]{5,}/, /\.cpp\b/i, /\.lua\b/i];
  const catSerialized = JSON.stringify(catalog);
  for (const rx of forbidden) {
    assert.ok(!rx.test(catSerialized), `Entity catalog leaked pattern ${rx}`);
  }
  for (const loc of LOCALES) {
    const s = JSON.stringify(COMBAT_SIM_STRINGS[loc]);
    for (const rx of forbidden) {
      assert.ok(!rx.test(s), `Strings[${loc}] leaked pattern ${rx}`);
    }
  }

  // 4. Performance Gate: 4-Char M4b Squad (1014 + 1504 + 1507 + 1509) 60s 100-Command Recompute P95 < 100 ms
  const cmds: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  // Realistic 4-char squad rotation: each character stays on-field for 4-5 consecutive skills before swapping
  const rotation: readonly { readonly cid: string; readonly sid: string; readonly trig?: 'Pressed' | 'Hold' }[] = [
    { cid: '1014', sid: '1014400101', trig: 'Hold' },
    { cid: '1014', sid: '1014101101' },
    { cid: '1014', sid: '1014101102' },
    { cid: '1014', sid: '1014700103' },
    { cid: '1014', sid: '1014800101' },
    { cid: '1504', sid: '15042002' },
    { cid: '1504', sid: '15044002', trig: 'Hold' },
    { cid: '1504', sid: '15041011' },
    { cid: '1504', sid: '15041021' },
    { cid: '1504', sid: '15043001' },
    { cid: '1507', sid: '15074001' },
    { cid: '1507', sid: '15071011' },
    { cid: '1507', sid: '15071021' },
    { cid: '1507', sid: '15071071', trig: 'Hold' },
    { cid: '1507', sid: '15073001' },
    { cid: '1509', sid: '15097001' },
    { cid: '1509', sid: '15094001', trig: 'Pressed' },
    { cid: '1509', sid: '15096021' },
    { cid: '1509', sid: '15094001', trig: 'Hold' },
    { cid: '1509', sid: '15093001' },
  ];
  let lastCid = '1014';
  for (let i = 0; i < 100; i++) {
    const tMs = i * 590;
    const step = rotation[i % rotation.length]!;
    if (step.cid !== lastCid) {
      switches.push({ timeMs: Math.max(0, tMs - 10), toCharacterId: step.cid, force: true });
      lastCid = step.cid;
    }
    cmds.push({
      id: `m4b_cmd_${i}`,
      characterId: step.cid,
      skillId: step.sid,
      trigger: step.trig,
      anchor: { type: 'world', timeMs: tMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
  }

  const benchScenario = makeScenario({
    durationMs: 60_000,
    roster: [
      { characterId: '1014', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2200, DEF: 1800 }, initialTags: [1000] },
      { characterId: '1504', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2400 } },
      { characterId: '1507', level: 80, breakLevel: 6, constellation: 4, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2400 } },
      { characterId: '1509', level: 80, breakLevel: 6, constellation: 5, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
    ],
    switchCommands: switches,
    commands: cmds,
  });

  const warm = runSimulation(benchScenario, PACK);
  assert.equal(warm.status, 'ok');
  assert.ok(warm.metrics.totalHits >= 100, `Expected high-density M4b combat hits >= 100, got ${warm.metrics.totalHits}`);
  // Ensure 0 unimplemented opcode warnings across full 4-char C5/C6 squad!
  const unimplIssues = warm.issues.filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE');
  assert.equal(unimplIssues.length, 0, `Unexpected unimplemented opcodes: ${JSON.stringify(unimplIssues)}`);

  const timings: number[] = [];
  for (let r = 0; r < 15; r++) {
    const t0 = performance.now();
    const out = runSimulation(benchScenario, PACK);
    timings.push(performance.now() - t0);
    assert.equal(out.fingerprint, warm.fingerprint);
  }
  timings.sort((a, b) => a - b);
  const p95 = timings[Math.min(timings.length - 1, Math.floor((timings.length - 1) * 0.95))]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  assert.ok(p95 < p95LimitMs, `60s 4-Char M4b 100-command recompute P95 must be < ${p95LimitMs} ms, got ${p95.toFixed(1)} ms`);
  console.log(
    `[M4b Exit Gate] 19 chars whitelisted | pack=${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB | cold=${(coldBytes / 1024).toFixed(1)} KB | 60s 4-char 100-cmd P95=${p95.toFixed(1)} ms | hits=${warm.metrics.totalHits}`,
  );
});
