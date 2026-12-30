import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  DualClockBus,
  FIXED_MAX,
  FIXED_MIN,
  LocalTimeDilationTracker,
  RNG_MODE,
  SplitMix64,
  TIME_DILATION_TYPE,
  applyAdditivePoolWithBackProp,
  computeSkillSubSteps,
  createDefaultCustomizerRegistry,
  displayDamageCeil,
  displayPanelFloor,
  evalTimeDilationCurve,
  mulDiv10000Trunc,
  roundToFixed10000,
  shouldTickCooldown,
  validateManifest,
  validateScenario,
  type AffixIrPack,
  type CharacterCombatShard,
  type CombatCore,
  type CombatManifest,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
} from '../src/combat/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMBAT_DIR = process.env.COMBAT_PACK_DIR || path.resolve(__dirname, '..', '..', 'WikiOutput', 'combat');

function loadRealCombatPack(): LoadedCombatPack {
  const manifest = JSON.parse(
    readFileSync(path.join(COMBAT_DIR, 'manifest.json'), 'utf-8'),
  ) as CombatManifest;
  const readShard = <T>(relPath: string, expectedSha: string): T => {
    const raw = readFileSync(path.join(COMBAT_DIR, relPath));
    const actualSha = crypto.createHash('sha256').update(raw).digest('hex');
    assert.equal(actualSha, expectedSha, `SHA-256 mismatch for ${relPath}`);
    return JSON.parse(raw.toString('utf-8')) as T;
  };
  const core = readShard<CombatCore>(manifest.shards.core.path, manifest.shards.core.sha256);
  const affixIr = readShard<AffixIrPack>(manifest.shards.affixIr.path, manifest.shards.affixIr.sha256);
  const chars: Record<string, CharacterCombatShard> = {};
  for (const [cid, rec] of Object.entries(manifest.shards.chars)) {
    chars[cid] = readShard<CharacterCombatShard>(rec.path, rec.sha256);
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const [eid, rec] of Object.entries(manifest.shards.enemies)) {
    enemies[eid] = readShard<EnemyCombatShard>(rec.path, rec.sha256);
  }
  return { manifest, core, affixIr, chars, enemies };
}

function buildValidBaseScenario(pack: LoadedCombatPack): CombatScenario {
  return {
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    seed: 20261229,
    durationMs: 10_000,
    roster: [
      { characterId: '1001', level: 80, constellation: 3, skillLevels: { basic: 1, skill: 1 } },
      { characterId: '1502', level: 80, constellation: 0, skillLevels: { basic: 1, skill: 1 } },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
    },
    commands: [
      {
        id: 'cmd_na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'cmd_na2',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'relative', afterCmdId: 'cmd_na1', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
}

test('P0 pack integrity: SHA-256 hashes, baseline counts, and golden fixtures match', () => {
  const pack = loadRealCombatPack();
  const mReport = validateManifest(pack.manifest);
  assert.equal(mReport.ok, true, JSON.stringify(mReport.issues));

  assert.deepEqual(pack.manifest.baselineCounts, {
    characters: 21,
    actions: 789,
    states: 1343,
    attacks: 740,
    enemiesWithMoves: 98,
    enemyMoves: 1054,
  });
  assert.equal(pack.manifest.audit.unknownOpcodes.length, 0);
  assert.equal(pack.manifest.audit.totalAffixes, 2127);
  assert.equal(pack.manifest.audit.totalAtoms, 3606);

  // Verify Munin (1001) NA1 10011011 & special strafe params
  const munin = pack.chars['1001'];
  assert.ok(munin);
  assert.equal(munin.customizerParams.specialStrafeSkillId, '10014002');
  const na1 = munin.actions.find((a) => a.skillIds.includes('10011011'));
  assert.ok(na1);
  assert.equal(na1.states[0]?.attacks?.[0]?.damageId, 1568);
  assert.equal(na1.states[0]?.attacks[0]?.startFrame, 12);
  assert.equal(na1.states[0]?.attacks[0]?.endFrame, 17);

  // Verify Munin affix 510013 RPN compiled atoms
  assert.deepEqual(pack.affixIr.affixes['510013'], ['51001301', '51001302', '51001303']);
  const atom51001302 = pack.affixIr.atoms['51001302'];
  assert.ok(atom51001302);
  assert.equal(atom51001302.b.length, 1);

  // Verify Gratia (1502) & Bandit Bruiser (30001)
  assert.ok(pack.chars['1502']);
  const enemy30001 = pack.enemies['30001'];
  assert.ok(enemy30001);
  const scDefault = enemy30001.scenarios.find((s) => s.key === 'default');
  const sc1 = enemy30001.scenarios.find((s) => s.key === 'sc1');
  assert.equal(scDefault?.attackIntervalSec, 1.5);
  assert.equal(sc1?.attackIntervalSec, 4);
});

test('P0 contract fixtures (4 mandatory cases): valid, missing ref, version mismatch, cyclic anchor', () => {
  const pack = loadRealCombatPack();

  // Case 1: Valid scenario
  const valid = buildValidBaseScenario(pack);
  const rValid = validateScenario(valid, pack);
  assert.equal(rValid.ok, true, JSON.stringify(rValid.issues));
  assert.equal(rValid.issues.length, 0);

  // Case 2: Missing references (char, enemy, skill, anchor)
  const missingRef: CombatScenario = {
    ...valid,
    roster: [
      ...valid.roster,
      { characterId: '9999', level: 80, constellation: 0, skillLevels: {} },
    ],
    enemy: { ...valid.enemy, enemyId: '99999' },
    commands: [
      {
        id: 'cmd_bad',
        characterId: '1001',
        skillId: '99999999',
        anchor: { type: 'relative', afterCmdId: 'cmd_nonexistent', localFrame: 10 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rMissing = validateScenario(missingRef, pack);
  assert.equal(rMissing.ok, false);
  const missingCodes = new Set(rMissing.issues.map((i) => i.code));
  assert.ok(missingCodes.has('MISSING_CHAR_SHARD'));
  assert.ok(missingCodes.has('MISSING_ENEMY_SHARD'));
  assert.ok(missingCodes.has('MISSING_SKILL_REF'));
  assert.ok(missingCodes.has('MISSING_ANCHOR_REF'));

  // Case 3: Version / packHash mismatch
  const versionMismatch: CombatScenario = {
    ...valid,
    schemaVersion: '0.9.0',
    packHash: '0'.repeat(64),
  };
  const rVer = validateScenario(versionMismatch, pack);
  assert.equal(rVer.ok, false);
  const verCodes = new Set(rVer.issues.map((i) => i.code));
  assert.ok(verCodes.has('SCHEMA_VERSION_MISMATCH'));
  assert.ok(verCodes.has('PACK_HASH_MISMATCH'));

  // Case 4: Cyclic relative anchors (cmd_a -> cmd_b -> cmd_a)
  const cyclic: CombatScenario = {
    ...valid,
    commands: [
      {
        id: 'cmd_a',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'relative', afterCmdId: 'cmd_b', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'cmd_b',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'relative', afterCmdId: 'cmd_a', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rCycle = validateScenario(cyclic, pack);
  assert.equal(rCycle.ok, false);
  assert.ok(rCycle.issues.some((i) => i.code === 'CYCLIC_COMMAND_ANCHOR'));
});

test('P0 fixed-point math, BigInt overflow guard, clamp back-prop, and SplitMix64', () => {
  // Gratia 1,664.3586 display floor & synthetic 1568 damage ceil
  const gratiaFixed = roundToFixed10000(1664.3586);
  assert.equal(gratiaFixed, 16_643_586);
  assert.equal(displayPanelFloor(gratiaFixed), 1664);
  assert.equal(displayDamageCeil(1664.3586 * 0.5 * 0.1992), 166);

  // Truncation toward zero (positive & negative)
  assert.equal(mulDiv10000Trunc(12_345, 5_000), 6_172);
  assert.equal(mulDiv10000Trunc(-12_345, 5_000), -6_172);

  // BigInt fallback when |a * b| exceeds Number.MAX_SAFE_INTEGER
  const hugeBase = 2_000_000_000_000; // 2e12 (safe int53, within FIXED_MAX)
  const hugePct = 20_000_000; // product = 4e19 > 9e15
  assert.equal(mulDiv10000Trunc(hugeBase, hugePct), 4_000_000_000_000_000);
  assert.equal(FIXED_MAX < Number.MAX_SAFE_INTEGER, true);
  assert.equal(Math.abs(FIXED_MIN) < Number.MAX_SAFE_INTEGER, true);

  // Clamp back-propagation writes excess back into modified pool
  const bp = applyAdditivePoolWithBackProp(800_000, 100_000, 300_000, 0, 1_000_000);
  assert.equal(bp.unclampedFixed, 1_200_000);
  assert.equal(bp.finalFixed, 1_000_000);
  assert.equal(bp.excessFixed, 200_000);
  assert.equal(bp.updatedPoolFixed, 200_000);

  // SplitMix64 determinism and stream forking
  const rng1 = new SplitMix64(123456789n);
  const rng2 = new SplitMix64(123456789n);
  for (let i = 0; i < 16; i++) {
    assert.equal(rng1.nextUint64(), rng2.nextUint64());
  }
  const modVal = rng1.nextMod(10001);
  assert.ok(modVal >= 0 && modVal <= 10000);
  const childA = rng1.fork(1n);
  const childB = rng1.fork(2n);
  assert.notEqual(childA.nextUint64(), childB.nextUint64());
});

test('P0 dual-clock split, TimeDilation priority shadowing, sub-stepping, and cooldown frame skip', () => {
  const pack = loadRealCombatPack();

  // 1. Sub-step formula at 60 / 30 / 15 / 5 FPS
  assert.equal(computeSkillSubSteps(1 / 60).count, 1);
  assert.equal(computeSkillSubSteps(1 / 30).count, 2); // ceil(0.03333333 / 0.033333) == 2
  assert.equal(computeSkillSubSteps(1 / 15).count, 3);
  assert.equal(computeSkillSubSteps(0.2, 4).count, 4); // clamped at MaxSubSteps=4

  // 2. Cooldown skips decrement on start frame
  assert.equal(shouldTickCooldown(10, 10), false);
  assert.equal(shouldTickCooldown(10, 11), true);

  // 3. LocalTimeDilationTracker mask 0x594 + priority non-multiplicative shadowing
  const tracker = new LocalTimeDilationTracker();
  assert.equal(tracker.apply(TIME_DILATION_TYPE.AllUnits, 0, 1.0, 0.2), false); // rejected (not in 0x594)
  assert.equal(tracker.apply(TIME_DILATION_TYPE.PauseFrameNoHitReaction, 0, 0.5, 0.5), true);
  assert.equal(tracker.apply(TIME_DILATION_TYPE.PauseFrame, 0, 0.1, 0.05), true);
  // PauseFrame (4) shadows PauseFrameNoHitReaction (10); does NOT multiply to 0.025!
  const at005 = tracker.evaluate(0.05);
  assert.equal(at005.winningType, TIME_DILATION_TYPE.PauseFrame);
  assert.equal(at005.rate, 0.05);
  // After PauseFrame expires at 0.1s, PauseFrameNoHitReaction takes over
  const at020 = tracker.evaluate(0.2);
  assert.equal(at020.winningType, TIME_DILATION_TYPE.PauseFrameNoHitReaction);
  assert.equal(at020.rate, 0.5);

  // 4. DualClockBus: HitStop freezes Actor Clock 2 while Clock 1 (SPCombatTimeManager) stays 1.0x!
  const bus = new DualClockBus({ mode: CLOCK_MODE.EngineTick, fps: 60 });
  bus.applyActorHitStop('1001', 0.15, 0.05);
  const step1 = bus.stepFrame(['1001', '1502']);
  assert.equal(step1.frameCounter, 1);
  assert.ok(Math.abs(step1.combatDt - 1 / 60) < 1e-12); // Clock 1 unaffected by PauseFrame!
  assert.ok(Math.abs((step1.actorDtById['1001'] ?? 0) - (1 / 60) * 0.05) < 1e-12); // Munin slowed!
  assert.ok(Math.abs((step1.actorDtById['1502'] ?? 0) - 1 / 60) < 1e-12); // Gratia unaffected!

  // 5. Real compiled FloatCurve evaluation from core.json (NormalDodgeAll)
  const dodgeCurve = pack.core.timeDilationCurves['NormalDodgeAll'];
  assert.ok(dodgeCurve && dodgeCurve.length > 0);
  assert.equal(evalTimeDilationCurve(dodgeCurve, 0.0), 1.0);
  const midRate = evalTimeDilationCurve(dodgeCurve, 0.25);
  assert.ok(midRate >= 0 && midRate <= 1 && midRate < 0.4);
  assert.equal(evalTimeDilationCurve(dodgeCurve, 0.5), 1.0);
});

test('P0 Layer 5 customizer registry defaults', () => {
  const reg = createDefaultCustomizerRegistry();
  assert.deepEqual(reg.listRegisteredIds(), [
    '1001',
    '1002',
    '1003',
    '1004',
    '1005',
    '1006',
    '1007',
    '1008',
    '1011',
    '1014',
    '1016',
    '1501',
    '1502',
    '1503',
    '1504',
    '1505',
    '1507',
    '1509',
  ]);
  assert.equal(reg.get('1001')?.pluginId, 'munin_1001');
  assert.equal(reg.get('1002')?.pluginId, 'hugin_1002');
  assert.equal(reg.get('1003')?.pluginId, 'firtho_1003');
  assert.equal(reg.get('1014')?.pluginId, 'faessy_1014');
  assert.equal(reg.get('1501')?.pluginId, 'ashley_1501');
  assert.equal(reg.get('1504')?.pluginId, 'rosy_1504');
  assert.equal(reg.get('1505')?.pluginId, 'cynthia_1505');
  assert.equal(reg.get('1004')?.pluginId, 'alf_1004');
  assert.equal(reg.get('1005')?.pluginId, 'grimm_1005');
  assert.equal(reg.get('1006')?.pluginId, 'lorin_1006');
  assert.equal(reg.get('1007')?.pluginId, 'argos_1007');
  assert.equal(reg.get('1008')?.pluginId, 'bentham_1008');
  assert.equal(reg.get('1011')?.pluginId, 'cordelia_1011');
  assert.equal(reg.get('1016')?.pluginId, 'gucia_1016');
  assert.equal(reg.get('1502')?.pluginId, 'gratia_1502');
  assert.equal(reg.get('1503')?.pluginId, 'rex_1503');
  assert.equal(reg.get('1507')?.pluginId, 'morgane_1507');
  assert.equal(reg.get('1509')?.pluginId, 'tinsley_1509');
});
