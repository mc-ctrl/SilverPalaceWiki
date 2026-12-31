/**
 * M4c Verification Test Suite (Full 21/21 Roster Closure):
 * 1. M4c Affix VM Opcodes (10027 InTransformation, 10028 OutTransformation, 20021 IsInTransformation,
 *    30004 permyriad /10000 scaling, 4-arg 30048 SetDepotEnergyValue, 4[SkillKey]) + Global 0-Missing-Opcode Gate
 * 2. Character 1501 (Ashley / 厄什栗): Quenched Transformation, 624/626 Summons, C1 (20021 +80% & 30032 23/s),
 *    C2 (+40% 571/572), C3 (1501301 stacks -> 563/564/565), C4/C5/C6 (+55% DEF Ignore & +9.0 Liquid), 43045/43046 Lock
 * 3. Character 1505 (Cynthia II / 馨西亚二世): Cat Field Attacks (920/928/929), Baguette (952), Bottle (954/955 ->
 *    Passive 4402 C0 150503 vs C1 1505201), Passive 4403 (916), C6 (918 on 937), Skill QTE (5150 -> 150506/C5 1505501),
 *    Ultimate C0 5s vs C2 8s MoonFlyer (959/960) + C3 1505301, Strafe (966/968/971), Passive 4401 (EnableAutoPreDefuse)
 * 4. M4c Presets DSL Lossless Round-Trip Parity, ZH/EN Aliases & Full 21/21 Roster Exit Gates:
 *    21/21 whitelisted chars, 0 omittedNotes, 0 missing opcodes, zero leaks, pack < 4.0 MB, cold < 1.45 MB,
 *    60s 4-char M4c squad 100-cmd recompute P95 < 100 ms
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { AffixVm, type AffixRuntimeHost } from '../src/combat/affix-vm.ts';
import { AttributeGraph } from '../src/combat/attributes.ts';
import { SPBuffSystem } from '../src/combat/buffs.ts';
import { CLOCK_MODE } from '../src/combat/clocks.ts';
import {
  CONTACT_POLICY,
  RNG_MODE,
  type CharacterCombatShard,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
} from '../src/combat/contracts.ts';
import { CRIT_POLICY } from '../src/combat/damage.ts';
import { dslCatalogFromPack, parseDslToScenario, scenarioToDsl } from '../src/combat/dsl.ts';
import { SplitMix64 } from '../src/combat/math.ts';
import { buildPresetScenario, COMBAT_PRESET_LIST } from '../src/combat/presets.ts';
import { runSimulation } from '../src/combat/runtime.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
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

function makeBaseScenario(
  roster: CombatScenario['roster'],
  commands: CombatScenario['commands'],
  opts?: Partial<CombatScenario>,
): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261230,
    durationMs: 12_000,
    roster,
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands,
    ...opts,
  };
}

// ── 1. M4c Opcodes Unit Tests & Global 0-Missing-Opcode Closure Gate ─────────

test('M4c Opcodes 10027/10028/20021, 30004 (/10000), 4-arg 30048, 4[SkillKey] & Global 0-Missing-Opcode Gate', () => {
  const vm = new AffixVm(PACK.affixIr);
  const buffs = new SPBuffSystem(PACK.core.buffs);
  const attrs = new AttributeGraph();
  attrs.addBaseFloat('ATK', 2000);
  attrs.addBaseFloat('MAXHP', 15_000);
  attrs.addBaseFloat('DEF', 800);
  const rng = new SplitMix64(1);
  let inTrans = false;
  let liquid = 0;
  const depotEvents: { depotId: number; val: number; isSet?: boolean }[] = [];

  const host: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs,
    rng,
    getTeamRosterIds: () => ['1501'],
    getFrontActorId: () => '1501',
    getEnemyIds: () => ['enemy_1'],
    getActorAttrs: (id) => (id === '1501' ? attrs : null),
    getActorElementId: () => 3,
    getActorSkillLevel: () => 6,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    isActorInTransformation: (id) => id === '1501' && inTrans,
    getActorShieldValue: () => 0,
    getActorHp: () => 15_000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: (_id, amt) => {
      liquid += amt;
    },
    reduceSkillCooldown: () => {},
    onDepotModified: (_aid, depotId, _opType, val, isSet) => {
      depotEvents.push({ depotId, val, isSet });
    },
  };

  // Register Ashley's real compiled affixes: 4302 (10027/10028), 4304 (43045/43046), 515011 (20021), 515016 (30004)
  vm.registerActorAffix('1501', '4302');
  vm.registerActorAffix('1501', '4304');
  vm.registerActorAffix('1501', '515011');
  vm.registerActorAffix('1501', '515016');

  // Outside transformation: 20021[] is false -> 51501101 does NOT inject +8000 ATK_FinalDamage_Add_Rate
  const ovBefore = {
    attackerBpDelta: {} as Record<string, number>,
    targetBpDelta: {},
    attackerFlatDelta: {},
    targetFlatDelta: {},
  };
  vm.dispatchEvent(
    {
      kind: 'Immediate_DealDamage',
      sourceId: '1501',
      targetId: 'enemy_1',
      skillType: 'SelfSkill',
      hitOverride: ovBefore,
    },
    host,
  );
  assert.equal(ovBefore.attackerBpDelta['ATK_FinalDamage_Add_Rate'] ?? 0, 0);

  // Enter Transformation -> 10027 fires 43010 (150101 + 150102) & 51501602 (1501601)
  inTrans = true;
  vm.dispatchEvent({ kind: 'InTransformation', sourceId: '1501', targetId: '1501' }, host);
  assert.equal(buffs.getBuffStacks('1501', 150101), 1, '10027 must apply buff 150101');
  assert.equal(buffs.getBuffStacks('1501', 1501601), 1, '10027 must apply C6 buff 1501601');

  // Inside transformation: 20021[] is true -> 51501101 injects +8000 ATK_FinalDamage_Add_Rate on SelfSkill
  const ovDuring = {
    attackerBpDelta: {} as Record<string, number>,
    targetBpDelta: {},
    attackerFlatDelta: {},
    targetFlatDelta: {},
  };
  vm.dispatchEvent(
    {
      kind: 'Immediate_DealDamage',
      sourceId: '1501',
      targetId: 'enemy_1',
      skillType: 'SelfSkill',
      hitOverride: ovDuring,
    },
    host,
  );
  assert.equal(ovDuring.attackerBpDelta['ATK_FinalDamage_Add_Rate'], 8000);

  // Exit Transformation -> 10028 fires 43011 & 51501603 removing buffs
  inTrans = false;
  vm.dispatchEvent({ kind: 'OutTransformation', sourceId: '1501', targetId: '1501' }, host);
  assert.equal(buffs.getBuffStacks('1501', 150101), 0, '10028 must remove buff 150101');
  assert.equal(buffs.getBuffStacks('1501', 1501601), 0, '10028 must remove buff 1501601');

  // 30004 RestorePermanentLiquid (51501604): 90000 / 10000 = 9.0 permanent liquid on casting 15014102
  vm.dispatchEvent({ kind: 'ActiveSkill', sourceId: '1501', skillId: '15014102' }, host);
  assert.equal(liquid, 9, '30004[@1, 90000] must grant exactly 9.0 permanent liquid');

  // 4-arg 30048 & 4[SkillKey] (43045 & 43046)
  vm.notifyExternalDepotChange('1501', 3002, false, 1, host);
  vm.notifyExternalDepotChange('1501', 3001, true, 0.1, host);
  assert.equal(vm.getDepotState('1501', 3001).energy, 0.2, '43045 must floor depot 3001 at 0.2 via 4-arg 30048');
  assert.ok(depotEvents.some((e) => e.depotId === 3001 && Math.abs(e.val - 0.2) < 1e-6 && e.isSet === true));
  vm.dispatchEvent({ kind: 'CloseSkill', sourceId: '1501', skillId: '15014102' }, host);
  assert.equal(vm.getDepotState('1501', 3002).energy, 0, '43046 must reset depot 3002 to 0 on CloseSkill via 4[SkillKey]');
  assert.equal(vm.getIssues().filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE').length, 0);

  // Global 0-Missing-Opcode Closure Gate across ALL 21 chars + 16 suits + 175 mains + 72 motives + 21 reactors
  const activeAffixIds = new Set<string>();
  for (const ch of Object.values(PACK.chars)) {
    for (const aid of ch.affixIds) activeAffixIds.add(aid);
  }
  assert.ok(PACK.core.equipment, 'core.equipment must exist');
  assert.ok(PACK.core.reactor, 'core.reactor must exist');
  for (const s of Object.values(PACK.core.equipment.suits)) {
    for (const aid of s.affixIds) activeAffixIds.add(aid);
  }
  for (const m of Object.values(PACK.core.equipment.mains)) {
    if (m.affixId) activeAffixIds.add(m.affixId);
  }
  for (const mv of Object.values(PACK.core.motives)) {
    for (const list of Object.values(mv.affixByRefine ?? {})) {
      for (const aid of list) activeAffixIds.add(aid);
    }
  }
  for (const cat of Object.values(PACK.core.reactor.catalysts)) {
    for (const aid of cat.affixIds) activeAffixIds.add(aid);
  }

  const implementedOps = new Set<number>([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18,
    10000, 10001, 10002, 10003, 10004, 10005, 10006, 10007, 10008, 10009, 10010,
    10011, 10012, 10015, 10016, 10018, 10021, 10022, 10023, 10024, 10027, 10028,
    10030, 10031, 10033, 10034, 10037, 10039, 10040, 10041, 10042, 10043, 10044,
    10045, 10046, 10047, 10049, 10051, 10053, 10054, 10055, 10056,
    11001, 11002, 11003, 11006,
    20001, 20003, 20004, 20005, 20006, 20007, 20008, 20009, 20010, 20011, 20013,
    20014, 20015, 20018, 20021, 20022, 20023, 20024, 20025,
    30001, 30002, 30003, 30004, 30005, 30006, 30008, 30009, 30011, 30012, 30014,
    30015, 30016, 30017, 30018, 30021, 30022, 30029, 30032, 30033, 30035, 30036,
    30037, 30039, 30040, 30046, 30047, 30048, 30049, 30050, 31036, 38001,
  ]);

  const missingOps = new Set<number>();
  for (const afxId of activeAffixIds) {
    const atomIds = PACK.affixIr.affixes[afxId] ?? [];
    for (const atId of atomIds) {
      const atom = PACK.affixIr.atoms[atId];
      if (!atom) continue;
      const lists = [atom.t, ...atom.b.flatMap((br) => [br.cond, br.beh])];
      for (const toks of lists) {
        for (const tok of toks) {
          if (Array.isArray(tok)) {
            const op = Number(tok[0]);
            if (op > 0 && !implementedOps.has(op)) {
              missingOps.add(op);
            }
          }
        }
      }
    }
  }
  assert.deepEqual(
    Array.from(missingOps).sort((a, b) => a - b),
    [],
    `Expected ZERO unimplemented opcodes across all 21 chars/equipment/motives/reactors, found: ${Array.from(missingOps).join(', ')}`,
  );
});

// ── 2. Ashley (1501) Quenched Transformation, Summons & C1/C2 Golden Tests ───

test('M4c 1501 Ashley: Quenched Transformation (10027/10028), 624/626 Summons, C1 (20021 +80% & 30032 23/s) & C2 (+40% 571/572)', () => {
  const buildRun = (constellation: number, durationMs = 20_000) =>
    runSimulation(
      makeBaseScenario(
        [
          {
            characterId: '1501',
            level: 80,
            breakLevel: 6,
            constellation,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [1000],
            initialPermanentLiquid: 120,
            panelOverrides: { ATK: 2500, MAXHP: 16_000 },
          },
        ],
        [
          {
            id: 'ult',
            characterId: '1501',
            skillId: '15013001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'flare_e',
            characterId: '1501',
            skillId: '15014201',
            anchor: { type: 'world', timeMs: 4300 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'enh_e',
            characterId: '1501',
            skillId: '15014102',
            anchor: { type: 'world', timeMs: 8500 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
        { durationMs },
      ),
      PACK,
    );

  const c0 = buildRun(0);
  const c1 = buildRun(1);
  const c2 = buildRun(2);
  assert.equal(c0.status, 'ok');
  assert.equal(c1.status, 'ok');
  assert.equal(c2.status, 'ok');
  assert.equal(c0.metrics.rejectedCommands, 0);

  // Transformation entered on Ult, 624/626 spawned, and naturally expired by t=20s (3.33s pause + 12s timer = 15.33s)
  const snap0 = c0.customizerSnapshots['1501']!;
  const snap1 = c1.customizerSnapshots['1501']!;
  assert.equal(snap0.enterTransformationCount, 1);
  assert.equal(snap0.exitTransformationCount, 1);
  assert.equal(snap0.inTransformation, false);
  assert.equal(snap0.burnAllSpawnCount, 1);
  assert.equal(snap0.fireRingSpawnCount, 1);

  const hits624 = c0.damageLedger.filter((d) => d.attackId === 624);
  const hits626 = c0.damageLedger.filter((d) => d.attackId === 626);
  assert.ok(hits624.length >= 10, `Expected AshleyBurnAll 624 cyclical hits >= 10, got ${hits624.length}`);
  assert.equal(hits626.length, 1, `Expected AshleyFireRing 626 hit === 1, got ${hits626.length}`);

  // 10027 applied 150101 (+12% ATK) during Quenched mode (~15.3s active)
  assert.ok(c0.buffCoverage.some((b) => b.targetId === '1501' && b.buffId === 150101 && b.activeMs > 10_000));

  // C1: 30032 sets AffixDepotRecoverTrigger -> flareSkillEffectiveRecoverPerSec 12 -> 23/s
  assert.equal(snap0.flareSkillEffectiveRecoverPerSec, 12);
  assert.equal(snap1.flareSkillEffectiveRecoverPerSec, 23);

  // C1: 20021[] grants +80% Final DMG on FlareSelfSkill (607) during Quenched Transformation
  const c0_607 = c0.damageLedger.find((d) => d.attackId === 607);
  const c1_607 = c1.damageLedger.find((d) => d.attackId === 607);
  assert.ok(c0_607 && c1_607, 'Expected FlareSelfSkill 607 hits');
  const ratioC1 = c1_607.breakdown.finalDamageRaw / c0_607.breakdown.finalDamageRaw;
  assert.ok(
    Math.abs(ratioC1 - 1.8) < 0.02,
    `Expected C1 20021[] +80% Final DMG ratio ~1.80 on 607, got ${ratioC1.toFixed(4)}`,
  );

  // C2: +40% Final DMG on EnhancedSelfSkill (571/572)
  const c1_571 = c1.damageLedger.find((d) => d.attackId === 571);
  const c2_571 = c2.damageLedger.find((d) => d.attackId === 571);
  assert.ok(c1_571 && c2_571, 'Expected EnhancedSelfSkill 571 hits');
  const ratioC2 = c2_571.breakdown.finalDamageRaw / c1_571.breakdown.finalDamageRaw;
  assert.ok(
    Math.abs(ratioC2 - 1.4) < 0.02,
    `Expected C2 +40% Final DMG ratio ~1.40 on 571, got ${ratioC2.toFixed(4)}`,
  );
});

// ── 3. Ashley (1501) C3/C4/C5/C6 & Ultimate2 Early Exit ──────────────────────

test('M4c 1501 Ashley: C3 (1501301 -> 563/564/565), C4 Chain +30% ATK, C5 Team Fire, C6 (+55% DEF Ignore & +9 Liquid) & Ult2 10028 Exit', () => {
  const buildRun = (constellation: number) =>
    runSimulation(
      makeBaseScenario(
        [
          {
            characterId: '1501',
            level: 80,
            breakLevel: 6,
            constellation,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [1000],
            initialPermanentLiquid: 120,
            initialReactorEnergy: 100,
            panelOverrides: { ATK: 2500, MAXHP: 16_000 },
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
        ],
        [
          {
            id: 'chain',
            characterId: '1501',
            skillId: '15012301',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ult',
            characterId: '1501',
            skillId: '15013001',
            anchor: { type: 'world', timeMs: 2200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'enh_e',
            characterId: '1501',
            skillId: '15014102',
            anchor: { type: 'world', timeMs: 6500 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ult2',
            characterId: '1501',
            skillId: '15013002',
            anchor: { type: 'world', timeMs: 10_000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
        { durationMs: 18_000 },
      ),
      PACK,
    );

  const c2 = buildRun(2);
  const c3 = buildRun(3);
  const c6 = buildRun(6);
  assert.equal(c2.status, 'ok');
  assert.equal(c3.status, 'ok');
  assert.equal(c6.status, 'ok');
  assert.equal(c6.metrics.rejectedCommands, 0);

  // C3: 15014102 stacks 1501301 -> +100% Final DMG on Ultimate2 finisher 565
  const c2_565 = c2.damageLedger.find((d) => d.attackId === 565);
  const c3_565 = c3.damageLedger.find((d) => d.attackId === 565);
  assert.ok(c2_565 && c3_565, 'Expected Ultimate2 565 hit');
  const ratioC3 = c3_565.breakdown.finalDamageRaw / c2_565.breakdown.finalDamageRaw;
  assert.ok(
    Math.abs(ratioC3 - 2.0) < 0.02,
    `Expected C3 1-stack 1501301 +100% Final DMG ratio ~2.0 on 565, got ${ratioC3.toFixed(4)}`,
  );

  // C4: ChainSkill grants 1501401 (+30% ATK); C5: 10027 grants Team 1501501 (+15% Fire) to teammate 1001
  assert.ok(c6.buffCoverage.some((b) => b.targetId === '1501' && b.buffId === 1501401));
  assert.ok(c6.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1501501));

  // C6: 10027 grants 1501601 (+55% DEF Ignore) -> significantly lifts 565 over C3; 51501604 grants +9.0 Permanent Liquid
  assert.ok(c6.buffCoverage.some((b) => b.targetId === '1501' && b.buffId === 1501601));
  const c6_565 = c6.damageLedger.find((d) => d.attackId === 565);
  assert.ok(c6_565 && c6_565.breakdown.finalDamageRaw > c3_565.breakdown.finalDamageRaw * 1.4);
  assert.equal(Number((c6.permanentLiquidByActor!['1501']! - c3.permanentLiquidByActor!['1501']!).toFixed(3)), 9, 'C6 51501604 must grant +9.0 permanent liquid on 15014102');

  // Ultimate2 exits Transformation at State2 F142 (10028 removes 150101/1501301/1501601)
  const snap6 = c6.customizerSnapshots['1501']!;
  assert.equal(snap6.enterTransformationCount, 1);
  assert.equal(snap6.exitTransformationCount, 1);
  assert.equal(snap6.inTransformation, false);
});

// ── 4. Cynthia II (1505) Cat Field Attacks, Bottle Debuff (C0 vs C1), 916 & C6 918 ──

test('M4c 1505 Cynthia II: Cat Field 920/928/929, Baguette 952, Bottle 954/955 -> 4402 (C0 150503 vs C1 1505201), 4403 916 & C6 918', () => {
  const buildRun = (constellation: number) =>
    runSimulation(
      makeBaseScenario(
        [
          {
            characterId: '1505',
            level: 80,
            breakLevel: 6,
            constellation,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [1000],
            panelOverrides: { ATK: 2500, MAXHP: 16_000 },
          },
        ],
        [
          {
            id: 'bottle',
            characterId: '1505',
            skillId: '15051101',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na1',
            characterId: '1505',
            skillId: '15051011',
            anchor: { type: 'world', timeMs: 2600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na2',
            characterId: '1505',
            skillId: '15051021',
            anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 25 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na3',
            characterId: '1505',
            skillId: '15051031',
            anchor: { type: 'relative', afterCmdId: 'na2', localFrame: 36 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na4',
            characterId: '1505',
            skillId: '15051041',
            anchor: { type: 'relative', afterCmdId: 'na3', localFrame: 48 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na5',
            characterId: '1505',
            skillId: '15051051',
            anchor: { type: 'relative', afterCmdId: 'na4', localFrame: 50 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
        { durationMs: 16_500 },
      ),
      PACK,
    );

  const c0 = buildRun(0);
  const c1 = buildRun(1);
  const c6 = buildRun(6);
  assert.equal(c0.status, 'ok');
  assert.equal(c1.status, 'ok');
  assert.equal(c6.status, 'ok');
  assert.equal(c0.metrics.rejectedCommands, 0);

  // All AttackSources30 cat field attacks (920, 928, 929), Baguette (952), and Bottle (954, 955) fire
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 920).length, 1, 'Attack1 must emit Toast Cat 920');
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 928).length, 1, 'Attack2 must emit Donut Cat 928');
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 929).length, 1, 'Attack2 must emit Timbit Cat 929');
  assert.ok(c0.damageLedger.filter((d) => d.attackId === 952).length >= 4, 'Attack3 must emit Baguette 952 multi-hits');
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 954).length, 1, 'Bottle must emit 954 onSpawn burst');
  assert.ok(c0.damageLedger.filter((d) => d.attackId === 955).length >= 3, 'Bottle must emit 955 interval splashes');

  // Passive 4402: C0 applies 150503 (-15% DEF_Damage_Sub_Rate), C1 upgrades to 1505201 (-30%)
  assert.ok(c0.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 150503));
  assert.ok(c1.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 1505201));
  const c0_920 = c0.damageLedger.find((d) => d.attackId === 920)!;
  const c1_920 = c1.damageLedger.find((d) => d.attackId === 920)!;
  assert.ok(
    c1_920.breakdown.finalDamageRaw > c0_920.breakdown.finalDamageRaw * 1.12,
    `C1 1505201 (-30% DEF_Damage_Sub_Rate) must boost 920 over C0 150503 (-15%): C0=${c0_920.breakdown.finalDamageRaw}, C1=${c1_920.breakdown.finalDamageRaw}`,
  );

  // Passive 4403: Attack5 (938) vs debuffed target triggers bonus attack 916
  assert.ok(c0.damageLedger.some((d) => d.attackId === 916), 'Passive 4403 must fire bonus attack 916 after 938');

  // C6 51505602: Attack4 (937) vs debuffed target triggers bonus attack 918 (absent at C0)
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 918).length, 0, 'C0 must NOT fire C6 bonus attack 918');
  assert.ok(c6.damageLedger.some((d) => d.attackId === 918), 'C6 must fire bonus attack 918 on Attack4 (937)');
});

// ── 5. Cynthia II (1505) Ultimate C0 vs C2 MoonFlyer, Skill QTE (150506/C5 1505501), C3 & Strafe ──

test('M4c 1505 Cynthia II: Ult C0 (5s Moon) vs C2 (8s Moon + Debuff), Skill QTE (5150 + 150506/C5 1505501), C3 Team ATK & Passive 4401', () => {
  const buildRun = (constellation: number) =>
    runSimulation(
      makeBaseScenario(
        [
          {
            characterId: '1505',
            level: 80,
            breakLevel: 6,
            constellation,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [1000],
            initialPermanentLiquid: 100,
            panelOverrides: { ATK: 2500, MAXHP: 16_000 },
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
        ],
        [
          {
            id: 'skill',
            characterId: '1505',
            skillId: '15052010',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'strafe',
            characterId: '1505',
            skillId: '15054001',
            anchor: { type: 'world', timeMs: 4800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ult',
            characterId: '1505',
            skillId: '15053001',
            anchor: { type: 'world', timeMs: 9500 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
        { durationMs: 24_000 },
      ),
      PACK,
    );

  const c0 = buildRun(0);
  const c2 = buildRun(2);
  const c5 = buildRun(5);
  assert.equal(c0.status, 'ok');
  assert.equal(c2.status, 'ok');
  assert.equal(c5.status, 'ok');
  assert.equal(c5.metrics.rejectedCommands, 0);

  // Skill QTE resolves into 5150 finisher, applying Team Buff 150506 (+12% Extra DMG) & C5 1505501 (+15% All DMG)
  assert.ok(c0.damageLedger.some((d) => d.attackId === 5146), 'Skill State2 must hit 5146');
  assert.ok(c0.damageLedger.some((d) => d.attackId === 5150), 'Skill QTE must transition to State4 hitting 5150');
  assert.ok(c0.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 150506), 'Skill must grant Team Buff 150506');
  assert.ok(!c0.buffCoverage.some((b) => b.buffId === 1505501), 'C0 must NOT grant C5 Team Buff 1505501');
  assert.ok(c5.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1505501), 'C5 must grant Team Buff 1505501 via 10037[150501]');

  // Strafe_Normal spawns slingshot candy flyer (966/968/971)
  assert.ok(
    c0.damageLedger.some((d) => d.attackId === 966 || d.attackId === 968 || d.attackId === 971),
    'Strafe_Normal must spawn slingshot candy flyer',
  );

  // Ultimate: C0 spawns Cynthia_MoonFlyer (1x 959 + 5x 960), C2 spawns Cynthia_MoonFlyer_2 (1x 959 + 8x 960) + debuff 1505201
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 959).length, 1, 'C0 Moon must fire 1x 959 onSpawn');
  assert.equal(c0.damageLedger.filter((d) => d.attackId === 960).length, 5, 'C0 Moon (5s) must fire 5x 960');
  assert.equal(c2.damageLedger.filter((d) => d.attackId === 959).length, 1, 'C2 Moon must fire 1x 959 onSpawn');
  assert.equal(c2.damageLedger.filter((d) => d.attackId === 960).length, 8, 'C2 Moon (8s) must fire 8x 960');
  assert.ok(!c0.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 150503), 'C0 Moon must NOT apply 150503');
  assert.ok(c2.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 1505201), 'C2 Moon must apply 1505201 via 51505203');

  // C3 Team Buff 1505301 (+15% ATK) on Ultimate + Passive 4401 EnableAutoPreDefuse via 30032
  assert.ok(c5.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1505301), 'C3 must apply Team Buff 1505301');
  assert.equal(c0.customizerSnapshots['1505']?.autoPreDefuseEnabled, true, 'Passive 4401 must enable EnableAutoPreDefuse via 30032');
});

// ── 6. M4c Presets DSL Lossless Round-Trip, Aliases & Full 21/21 Roster Exit Gates ──

test('M4c Presets DSL Round-Trip Parity, Aliases & Full 21/21 Roster Exit Gates (< 4.0 MB, Cold < 1.45 MB, 60s 4-Char P95 < 100 ms)', () => {
  const m4cPresets = COMBAT_PRESET_LIST.filter((p) => p.group === 'm4c');
  assert.equal(m4cPresets.length, 2, 'Expected 2 curated M4c presets');
  const dslCatalog = dslCatalogFromPack(PACK);

  for (const preset of m4cPresets) {
    const sc = buildPresetScenario(preset.id, PACK);
    const r1 = runSimulation(sc, PACK);
    assert.equal(r1.status, 'ok', `Preset ${preset.id} failed: ${JSON.stringify(r1.issues)}`);
    assert.equal(r1.metrics.rejectedCommands, 0, `Preset ${preset.id} had rejected commands`);
    assert.ok(r1.metrics.totalHits >= 15, `Preset ${preset.id} expected >= 15 hits, got ${r1.metrics.totalHits}`);

    const dslText = scenarioToDsl(sc, dslCatalog);
    const parsed = parseDslToScenario(dslText, sc, dslCatalog);
    assert.equal(
      parsed.ok,
      true,
      `Preset ${preset.id} DSL parse failed: ${JSON.stringify(parsed.diagnostics)}`,
    );
    const r2 = runSimulation(parsed.scenario, PACK);
    assert.equal(
      r2.fingerprint,
      r1.fingerprint,
      `Preset ${preset.id} DSL round-trip fingerprint mismatch`,
    );
  }

  // ZH/EN character aliases + short skill aliases for Ashley & Cynthia II
  const aliasBase = makeBaseScenario(
    [
      { characterId: '1501', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1505', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
    ],
    [],
  );
  const aliasScript = [
    '@0ms     ashley:ult',
    '@4300ms  厄什栗:flare_e',
    '@8200ms  ashley:skill_enh',
    '@11800ms 厄什栗:ult2',
    '@16000ms switch -> cynthia',
    '@16100ms 馨西亚二世:focus',
    '@18500ms 馨西亚:na1',
    '@20500ms cynthia:skill_enh',
    '@23000ms cynthia:ult',
  ].join('\n');
  const aliasParsed = parseDslToScenario(aliasScript, aliasBase, dslCatalog);
  assert.equal(aliasParsed.ok, true, `Alias parse failed: ${JSON.stringify(aliasParsed.diagnostics)}`);
  assert.deepEqual(
    aliasParsed.scenario.commands.map((c) => `${c.characterId}:${c.skillId}`),
    [
      '1501:15013001',
      '1501:15014201',
      '1501:15014102',
      '1501:15013002',
      '1505:15051101',
      '1505:15051011',
      '1505:15052011',
      '1505:15053001',
    ],
  );

  // Full 21/21 Roster Whitelist Gate (100% playable characters, 0 omittedNotes)
  const allEntries = Object.values(PACK.manifest.fidelityRegistry);
  const whitelisted = allEntries.filter((f) => f.whitelisted);
  assert.equal(allEntries.length, 21);
  assert.equal(whitelisted.length, 21, `Expected 21/21 whitelisted characters, got ${whitelisted.length}`);
  for (const w of whitelisted) {
    assert.equal(w.omittedNotes.length, 0, `Char ${w.characterId} must have omittedNotes=[]`);
  }

  // Size & Cold Start Budgets
  assert.ok(
    PACK.manifest.audit.totalShardBytes < 4_000_000,
    `21-char pack must stay < 4.0 MB soft budget, got ${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB`,
  );
  const manifestBytes = readFileSync(path.join(COMBAT_DIR, 'manifest.json')).byteLength;
  const coldBytes =
    manifestBytes + PACK.manifest.shards.core.bytes + PACK.manifest.shards.affixIr.bytes;
  assert.ok(
    coldBytes < 1_450_000,
    `21-char cold INIT_PACK must stay < 1.45 MB, got ${(coldBytes / 1024).toFixed(1)} KB`,
  );

  // 12-Locale Entity Catalog & Strings Sanitization Gate
  const catalog = buildCombatSimEntityCatalog();
  assert.equal(catalog.characters.length, 21, 'Entity catalog must include all 21 characters');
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

  // Performance Gate: 60s 4-Char M4c Full-Closure Squad (1501 + 1505 + 1014 + 1504) 100-Cmd Recompute P95 < 100 ms
  const cmds: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  const rotation: readonly { readonly cid: string; readonly sid: string; readonly trig?: 'Pressed' | 'Hold' }[] = [
    { cid: '1501', sid: '15013001' },
    { cid: '1501', sid: '15014201' },
    { cid: '1501', sid: '15014102' },
    { cid: '1501', sid: '15011011' },
    { cid: '1501', sid: '15013002' },
    { cid: '1505', sid: '15051101' },
    { cid: '1505', sid: '15051011' },
    { cid: '1505', sid: '15052010' },
    { cid: '1505', sid: '15054001', trig: 'Hold' },
    { cid: '1505', sid: '15053001' },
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
  const stressScenario = makeBaseScenario(
    [
      { characterId: '1501', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
      { characterId: '1505', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
      { characterId: '1014', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2200, DEF: 1800 }, initialTags: [1000] },
      { characterId: '1504', level: 80, breakLevel: 6, constellation: 6, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2400 } },
    ],
    cmds,
    { durationMs: 60_000, switchCommands: switches },
  );

  // Warm-up + 15 timed iterations verifying deterministic fingerprint & zero unimplemented opcodes
  const warm = runSimulation(stressScenario, PACK);
  assert.equal(warm.status, 'ok');
  assert.ok(warm.metrics.totalHits >= 100, `Expected high-density M4c combat hits >= 100, got ${warm.metrics.totalHits}`);
  const unimplIssues = warm.issues.filter((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE');
  assert.equal(unimplIssues.length, 0, `Unexpected unimplemented opcodes: ${JSON.stringify(unimplIssues)}`);
  const timesMs: number[] = [];
  for (let iter = 0; iter < 15; iter++) {
    const t0 = performance.now();
    const res = runSimulation(stressScenario, PACK);
    timesMs.push(performance.now() - t0);
    assert.equal(res.status, 'ok');
    assert.equal(res.fingerprint, warm.fingerprint);
  }
  timesMs.sort((a, b) => a - b);
  const p95 = timesMs[Math.min(timesMs.length - 1, Math.floor((timesMs.length - 1) * 0.95))]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  assert.ok(p95 < p95LimitMs, `60s 4-Char M4c 100-command recompute P95 must be < ${p95LimitMs} ms, got ${p95.toFixed(1)} ms`);
  console.log(
    `[M4c Exit Gate] 21/21 chars whitelisted | 0 missing opcodes | pack=${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB | cold=${(coldBytes / 1024).toFixed(1)} KB | 60s 4-char 100-cmd P95=${p95.toFixed(1)} ms | hits=${warm.metrics.totalHits}`,
  );
});
