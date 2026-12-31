import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  SIM_EVENT_KIND,
  buildPresetScenario,
  dslCatalogFromPack,
  parseDslToScenario,
  runSimulation,
  scenarioToDsl,
  type CombatManifest,
  type CombatScenario,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMBAT_DIR = path.resolve(__dirname, '../../WikiOutput/combat');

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

const PACK = loadFullPack();
const DSL_CATALOG = dslCatalogFromPack(PACK);

function makeScenario(partial: Partial<CombatScenario>): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261230,
    durationMs: 10_000,
    roster: [
      {
        characterId: '1005',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2200 },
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
    ...partial,
  };
}

// ============================================================================
// 1. M4a New Affix Opcodes: 10022 (OnSpecificDamageHit) & 10037 (SkillTriggerAffix)
// ============================================================================

test('M4a New Affix Opcodes: 10022 (Morgane 41720 -> Team 150705) & 10037 (Tinsley C5 51509501 -> Team 51509501)', () => {
  // 1. Opcode 10022: Morgane C0 Ult Tree final explosion 1556 triggers 41720 -> Team Buff 150705
  // (Use C0 so C3 5150730 doesn't also grant 150705 on ult cast; prove 150705 comes ONLY from 1556 via 10022!)
  const sc10022 = makeScenario({
    durationMs: 22_000,
    roster: [
      {
        characterId: '1507',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2400 },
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
        id: 'morg_ult',
        characterId: '1507',
        skillId: '15073001',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const res10022 = runSimulation(sc10022, PACK);
  assert.equal(res10022.status, 'ok');

  const hit1554 = res10022.damageLedger.filter((d) => d.attackId === 1554);
  const hit1556 = res10022.damageLedger.filter((d) => d.attackId === 1556);
  assert.ok(hit1554.length >= 20, `Morgane_Ultimate_Tree should tick 1554 >= 20 times, got ${hit1554.length}`);
  assert.equal(hit1556.length, 1, `Morgane_Ultimate_Tree should detonate 1556 exactly once on despawn, got ${hit1556.length}`);

  const affix41720 = res10022.events.filter(
    (e) => e.kind === SIM_EVENT_KIND.AffixTriggered && (e.detail ?? '').includes('atom=41720'),
  );
  assert.equal(affix41720.length, 1, `Opcode 10022 atom 41720 should fire once on 1556, got ${affix41720.length}`);
  assert.ok(
    res10022.buffCoverage.some((b) => b.targetId === '1507' && b.buffId === 150705),
    'Morgane should receive Team Buff 150705 from Opcode 10022',
  );
  assert.ok(
    res10022.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 150705),
    'Ally 1001 should receive Team Buff 150705 from Opcode 10022',
  );

  // Before tree despawn (at 10s), 1556 has NOT fired yet so 150705 must NOT exist at C0
  const resEarly = runSimulation({ ...sc10022, durationMs: 10_000 }, PACK);
  assert.equal(
    resEarly.buffCoverage.some((b) => b.buffId === 150705),
    false,
    'Opcode 10022 must NOT fire on 1554 ticks before 1556 explosion',
  );

  // 2. Opcode 10037: Tinsley C5 Hold Heavy Shot triggers ANConfigTriggerAffix 150901 -> Team Buff 51509501
  const makeTinsleySc = (constellation: number, trigger: 'Pressed' | 'Hold') =>
    makeScenario({
      durationMs: 4000,
      roster: [
        {
          characterId: '1509',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2500 },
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
          id: 'tin_gun',
          characterId: '1509',
          skillId: '15094001',
          trigger,
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    });

  const resC5Hold = runSimulation(makeTinsleySc(5, 'Hold'), PACK);
  assert.equal(resC5Hold.status, 'ok');
  const atom51509501 = resC5Hold.events.filter(
    (e) => e.kind === SIM_EVENT_KIND.AffixTriggered && (e.detail ?? '').includes('atom=51509501'),
  );
  assert.equal(atom51509501.length, 1, 'Opcode 10037 atom 51509501 must fire on Hold Heavy Shot');
  assert.ok(
    resC5Hold.buffCoverage.some((b) => b.targetId === '1509' && b.buffId === 51509501),
    'Tinsley should receive C5 Team Buff 51509501',
  );
  assert.ok(
    resC5Hold.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 51509501),
    'Ally 1001 should receive C5 Team Buff 51509501',
  );

  // Triple Shot (Pressed) must NOT fire 10037[150901], and C0 Hold must NOT grant C5 buff
  const resC5Pressed = runSimulation(makeTinsleySc(5, 'Pressed'), PACK);
  assert.equal(
    resC5Pressed.buffCoverage.some((b) => b.buffId === 51509501),
    false,
    'Triple Shot (Pressed) must not trigger Heavy Shot 10037[150901]',
  );
  const resC0Hold = runSimulation(makeTinsleySc(0, 'Hold'), PACK);
  assert.equal(
    resC0Hold.buffCoverage.some((b) => b.buffId === 51509501),
    false,
    'C0 Tinsley must not have C5 affix 515095',
  );
});

// ============================================================================
// 2. Golden Regression: 1005 格林 (Grimm)
// ============================================================================

test('M4a Golden Regression: 1005 Grimm (Depots, Focus Tracking Debuff, Charged Bottle & Backstage Assist C2)', () => {
  const sc = buildPresetScenario('m4a-grimm-1005', PACK.manifest);
  const res = runSimulation(sc, PACK);
  assert.equal(res.status, 'ok');
  assert.equal(res.metrics.rejectedCommands, 0);

  // Skill2 spawns 5 Grimm_Focus_05 flyers (attack 4203) applying 1005001 + C1 1005005 to enemy
  const hits4203 = res.damageLedger.filter((d) => d.attackId === 4203);
  assert.equal(hits4203.length, 5, `Skill2 should spawn 5 Focus_05 flyers (4203), got ${hits4203.length}`);
  assert.ok(
    res.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 1005001),
    'Grimm_Focus_05 must apply Tracking debuff 1005001 (-10% Thunder DMG sub-rate) to target',
  );
  assert.ok(
    res.buffCoverage.some((b) => b.targetId === 'enemy:custom_dummy' && b.buffId === 1005005),
    'Grimm C1 (510051) must apply extra debuff 1005005 on 4203 hit',
  );

  // Off-field Backstage Assist triggered when Munin casts ChainSkill 10012012
  const snap = res.customizerSnapshots['1005'] as Record<string, number>;
  assert.equal(snap.backstageAssistCount, 1, 'Grimm should trigger 1 off-field Backstage Assist');
  assert.equal(snap.batteryDepotEnergy, 20, 'Battery should be 10 (E1) + 20 (E2) - 10 (Assist) = 20');
  assert.ok(
    res.damageLedger.some((d) => d.actorId === '1005' && d.attackId === 1233),
    'Backstage Assist should settle attack 1233',
  );
  assert.ok(
    res.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1005002),
    'Backstage Assist should grant Buff 1005002 to active ally 1001',
  );
  assert.ok(
    res.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 1005009),
    'Grimm C2 (510052 via 10034) should grant Buff 1005009 (+10% Thunder DMG) to ally 1001',
  );

  // Charged Attack 10054001 spawns enhanced Grimm_Focus_02 (1247) & grants self Buff 1005003 (+40% Thunder DMG)
  const scCharge = makeScenario({
    durationMs: 7500,
    roster: [
      {
        characterId: '1005',
        level: 80,
        breakLevel: 6,
        constellation: 6,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2200 },
      },
    ],
    commands: [
      { id: 'e2', characterId: '1005', skillId: '10053003', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'chg', characterId: '1005', skillId: '10054001', trigger: 'Hold', anchor: { type: 'world', timeMs: 3000 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  });
  const resCharge = runSimulation(scCharge, PACK);
  assert.equal(resCharge.status, 'ok');
  const snapCharge = resCharge.customizerSnapshots['1005'] as Record<string, number>;
  assert.equal(snapCharge.enhancedBottlesSpawned, 1, 'Charged attack should spawn enhanced Grimm_Focus_02');
  assert.ok(
    resCharge.damageLedger.some((d) => d.attackId === 1247),
    'Grimm_Focus_02 summon should settle attack 1247',
  );
  assert.ok(
    resCharge.buffCoverage.some((b) => b.targetId === '1005' && b.buffId === 1005003),
    'Charged attack should grant Buff 1005003 (+40% Thunder DMG)',
  );

  // Verify C1 debuff 1005005 + 1005001 strictly increases subsequent Thunder damage vs C0
  const resC0 = runSimulation({
    ...sc,
    roster: [{ ...sc.roster[0]!, constellation: 0 }, sc.roster[1]!],
  }, PACK);
  assert.ok(
    res.metrics.totalDamageRaw > resC0.metrics.totalDamageRaw,
    `Grimm C2 (${res.metrics.totalDamageRaw.toFixed(1)}) should out-damage C0 (${resC0.metrics.totalDamageRaw.toFixed(1)})`,
  );
});

// ============================================================================
// 3. Golden Regression: 1011 考狄莱 (Cordelia)
// ============================================================================

test('M4a Golden Regression: 1011 Cordelia (RPM Tiers, TaskEnableID 101 Extra 863, C1 Zero Decay & Saw Finisher)', () => {
  // 1. At RPM = 0 (< 40), NA1 fires ONLY 862 (zero 863 extra chainsaw hits)
  const scLowRpm = makeScenario({
    durationMs: 3000,
    roster: [
      {
        characterId: '1011',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2300 },
      },
    ],
    commands: [
      { id: 'na1', characterId: '1011', skillId: '10111011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  });
  const resLow = runSimulation(scLowRpm, PACK);
  assert.equal(resLow.status, 'ok');
  assert.equal(resLow.damageLedger.filter((d) => d.attackId === 862).length, 1);
  assert.equal(resLow.damageLedger.filter((d) => d.attackId === 863).length, 0, 'TaskEnableID=101 extra hit 863 must stay locked when RPM < 40');

  // 2. Preset C1: SpecialCharge (+40 RPM) unlocks Stage 1 & TaskEnableID=101 -> NA1 fires 862 + 863,
  // C1 prevents idle decay, and Focus 10112011 spawns Cordelia_SawSingle (912 x 18 + 913 despawn finisher!)
  const scC1 = buildPresetScenario('m4a-cordelia-1011', PACK.manifest);
  const resC1 = runSimulation(scC1, PACK);
  assert.equal(resC1.status, 'ok');
  assert.equal(resC1.metrics.rejectedCommands, 0);

  const snapC1 = resC1.customizerSnapshots['1011'] as Record<string, number | boolean>;
  assert.equal(snapC1.c1NoDecayActive, true);
  assert.equal(snapC1.totalRpmDecayed, 0, 'C1 affix 510111 must eliminate idle RPM decay');
  assert.ok((snapC1.stage1Entries as number) >= 1, 'Cordelia should enter Stage 1 (RPM >= 40)');
  assert.equal(resC1.damageLedger.filter((d) => d.attackId === 863).length, 1, 'NA1 at RPM >= 40 must fire extra hit 863');

  const hits912 = resC1.damageLedger.filter((d) => d.attackId === 912);
  const hits913 = resC1.damageLedger.filter((d) => d.attackId === 913);
  assert.equal(hits912.length, 18, `Cordelia_SawSingle should tick 912 18 times, got ${hits912.length}`);
  assert.equal(hits913.length, 1, `Cordelia_SawSingle should detonate 913 once on despawn, got ${hits913.length}`);

  // 3. Compare C0 vs C1 idle decay over 3s after SpecialCharge
  const scDecayCheck = (constellation: number) =>
    makeScenario({
      durationMs: 6000,
      roster: [
        {
          characterId: '1011',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2300 },
          initialTags: [101101],
        },
      ],
      commands: [
        { id: 'rev', characterId: '1011', skillId: '10114011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'na1_late', characterId: '1011', skillId: '10111011', anchor: { type: 'world', timeMs: 4000 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    });
  const resDecayC0 = runSimulation(scDecayCheck(0), PACK);
  const resDecayC1 = runSimulation(scDecayCheck(1), PACK);
  const snapDecayC0 = resDecayC0.customizerSnapshots['1011'] as Record<string, number>;
  const snapDecayC1 = resDecayC1.customizerSnapshots['1011'] as Record<string, number>;
  assert.ok(snapDecayC0.totalRpmDecayed > 10, `C0 should decay RPM during idle (got ${snapDecayC0.totalRpmDecayed})`);
  assert.equal(snapDecayC1.totalRpmDecayed, 0, 'C1 must keep totalRpmDecayed === 0');
  assert.equal(resDecayC0.damageLedger.filter((d) => d.attackId === 863).length, 0, 'C0 decayed below 40 RPM -> 863 re-locks');
  assert.equal(resDecayC1.damageLedger.filter((d) => d.attackId === 863).length, 1, 'C1 preserved >= 40 RPM -> 863 fires');
});

// ============================================================================
// 4. Golden Regression: 1507 摩戈 (Morgane)
// ============================================================================

test('M4a Golden Regression: 1507 Morgane (Laser 1513->1514, Torment DoTs 1508/1509, Ult Tree Force Switch & C4)', () => {
  const sc = buildPresetScenario('m4a-morgane-1507', PACK.manifest);
  const res = runSimulation(sc, PACK);
  assert.equal(res.status, 'ok');
  assert.equal(res.metrics.rejectedCommands, 0);

  // Laser 1513 (first 0.5s) -> Enhanced Laser 1514 (after 0.5s)
  const snap = res.customizerSnapshots['1507'] as Record<string, number>;
  assert.equal(snap.defaultLaserTicks, 3, `Expected 3 default laser ticks (0.0/0.2/0.4s), got ${snap.defaultLaserTicks}`);
  assert.ok(snap.enhancedLaserTicks >= 10, `Expected >= 10 enhanced laser ticks, got ${snap.enhancedLaserTicks}`);
  assert.equal(res.damageLedger.filter((d) => d.attackId === 1513).length, snap.defaultLaserTicks);
  assert.equal(res.damageLedger.filter((d) => d.attackId === 1514).length, snap.enhancedLaserTicks);

  // Focus Heavy 15071071 detonates 10 Torment stacks -> C3 upgrades 150710 (tagPriority 0) to 150711 (tagPriority 2, DoT 1509) + Team 150706 & C1 150707
  assert.ok(res.buffCoverage.some((b) => b.buffId === 150701), 'Laser must stack Torment 150701');
  assert.ok(res.buffCoverage.some((b) => b.buffId === 150711), 'C3 Focus detonation must apply upgraded DoT Buff 150711');
  assert.ok(res.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 150706), 'Team must receive Res Crit Rate Buff 150706');
  assert.ok(res.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 150707), 'C1 Team must receive Res Crit DMG Buff 150707');
  assert.ok(res.damageLedger.filter((d) => d.attackId === 1509).length >= 10, 'C3 upgraded DoT 1509 should tick >= 10 times');

  // Verify C0 Focus detonation applies base DoT Buff 150710 (DoT 1508 >= 10 ticks, zero 1509)
  const resC0 = runSimulation({
    ...sc,
    durationMs: 10_000,
    roster: [{ ...sc.roster[0]!, constellation: 0 }, sc.roster[1]!],
  }, PACK);
  assert.ok(resC0.buffCoverage.some((b) => b.buffId === 150710), 'C0 Focus detonation must apply base DoT Buff 150710');
  assert.ok(resC0.damageLedger.filter((d) => d.attackId === 1508).length >= 10, 'C0 DoT 1508 should tick >= 10 times');
  assert.equal(resC0.damageLedger.filter((d) => d.attackId === 1509).length, 0, 'C0 must not trigger C3 DoT 1509');

  // Ultimate 15073001 spawns Morgane_Ultimate_Tree + auto-switches to ally 1001 at F286 while tree finishes off-field
  assert.equal(snap.forceSwitchCount, 1, 'Morgane Ultimate should trigger automatic ally switch at F286');
  assert.ok(
    res.events.some((e) => e.kind === SIM_EVENT_KIND.CharacterSwitch && (e.detail ?? '').includes('force_switch=true')),
    'Trace should record force_switch CharacterSwitch event',
  );
  assert.equal(res.damageLedger.filter((d) => d.attackId === 1556).length, 1, 'Ult Tree must detonate 1556 off-field');

  // C4 (515074) boosts 1513 & 1514 laser damage by +42% Final DMG vs C3
  const scLaserOnly = (constellation: number) =>
    makeScenario({
      durationMs: 3600,
      roster: [
        {
          characterId: '1507',
          level: 80,
          breakLevel: 6,
          constellation,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          panelOverrides: { ATK: 2400 },
        },
      ],
      commands: [
        { id: 'laser', characterId: '1507', skillId: '15074001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    });
  const resLaserC3 = runSimulation(scLaserOnly(3), PACK);
  const resLaserC4 = runSimulation(scLaserOnly(4), PACK);
  const ratio = resLaserC4.metrics.totalDamageRaw / resLaserC3.metrics.totalDamageRaw;
  assert.ok(
    Math.abs(ratio - 1.42) < 0.01,
    `Morgane C4 (+42% Final DMG on 1513/1514) expected ratio ~1.42, got ${ratio.toFixed(4)}`,
  );
});

// ============================================================================
// 5. Golden Regression: 1509 汀思黎 (Tinsley)
// ============================================================================

test('M4a Golden Regression: 1509 Tinsley (Gun Mode Triple/Heavy, C1/C2/C5, Sequential 0.1s Nail Detonation & Warning)', () => {
  const sc = buildPresetScenario('m4a-tinsley-1509', PACK.manifest);
  const res = runSimulation(sc, PACK);
  assert.equal(res.status, 'ok');
  assert.equal(res.metrics.rejectedCommands, 0);

  const snap = res.customizerSnapshots['1509'] as Record<string, number>;
  assert.equal(snap.tripleShotsFired, 3, 'Pressed Gun Mode must fire 3 Triple Shots (2043)');
  assert.equal(snap.heavyShotsFired, 1, 'Hold Gun Mode must fire 1 Alloy Heavy Shot (2042)');
  assert.equal(snap.totalNailsPlanted, 6, '3x1 (Triple) + 3 (Heavy) = 6 planted Exploded Nails');
  assert.equal(snap.nailsDetonated, 6, 'Ultimate 2011 must detonate all 6 planted nails');
  assert.equal(snap.plantedNailsTotal, 0, 'All planted nails should be cleared after Ultimate detonation');

  const hits2043 = res.damageLedger.filter((d) => d.attackId === 2043);
  const hits2042 = res.damageLedger.filter((d) => d.attackId === 2042);
  const hits2011 = res.damageLedger.filter((d) => d.attackId === 2011);
  const hits2012 = res.damageLedger.filter((d) => d.attackId === 2012);
  assert.equal(hits2043.length, 3);
  assert.equal(hits2042.length, 1);
  assert.equal(hits2011.length, 1);
  assert.equal(hits2012.length, 6);

  // Verify sequential 0.1s (100 ms) detonation spacing between consecutive 2012 hits
  for (let i = 1; i < hits2012.length; i++) {
    const gapMs = hits2012[i]!.worldMs - hits2012[i - 1]!.worldMs;
    assert.ok(
      gapMs >= 80 && gapMs <= 125,
      `Nail detonation gap[${i}] expected ~100ms, got ${gapMs.toFixed(1)}ms`,
    );
  }

  // Verify C1 (51509101), C2 (51509201), and C5 (51509501 via Opcode 10037) buffs
  assert.ok(res.buffCoverage.some((b) => b.targetId === '1509' && b.buffId === 51509101));
  assert.ok(res.buffCoverage.some((b) => b.targetId === '1509' && b.buffId === 51509201));
  assert.ok(res.buffCoverage.some((b) => b.targetId === '1001' && b.buffId === 51509501));

  // Verify C5 out-damages C0 cleanly
  const resC0 = runSimulation({
    ...sc,
    roster: [{ ...sc.roster[0]!, constellation: 0 }, sc.roster[1]!],
  }, PACK);
  assert.ok(
    res.metrics.totalDamageRaw > resC0.metrics.totalDamageRaw * 1.15,
    `Tinsley C5 (${res.metrics.totalDamageRaw.toFixed(1)}) should significantly exceed C0 (${resC0.metrics.totalDamageRaw.toFixed(1)})`,
  );

  // Verify Resident Warning threshold (>= 12 planted nails triggers GE 1509005)
  const scWarn = makeScenario({
    durationMs: 12_000,
    roster: [
      {
        characterId: '1509',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2500 },
      },
    ],
    commands: [
      { id: 't1', characterId: '1509', skillId: '15094001', trigger: 'Pressed', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 's1', characterId: '1509', skillId: '15096021', anchor: { type: 'world', timeMs: 1000 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 't2', characterId: '1509', skillId: '15094001', trigger: 'Pressed', anchor: { type: 'world', timeMs: 1600 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 's2', characterId: '1509', skillId: '15096021', anchor: { type: 'world', timeMs: 2600 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 't3', characterId: '1509', skillId: '15094001', trigger: 'Pressed', anchor: { type: 'world', timeMs: 3200 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 's3', characterId: '1509', skillId: '15096021', anchor: { type: 'world', timeMs: 4200 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 't4', characterId: '1509', skillId: '15094001', trigger: 'Pressed', anchor: { type: 'world', timeMs: 4800 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  });
  const resWarn = runSimulation(scWarn, PACK);
  const snapWarn = resWarn.customizerSnapshots['1509'] as Record<string, number>;
  assert.equal(snapWarn.totalNailsPlanted, 12);
  assert.equal(snapWarn.warningThresholdHits, 1, 'Reaching 12 nails must fire warning threshold effect 1509005');
});

// ============================================================================
// 6. M4a Bidirectional Text DSL Round-Trip & Exit Gates
// ============================================================================

test('M4a Presets DSL Round-Trip Parity, Aliases & Exit Gates (17 Chars, < 3.5 MB, 60s 4-Char P95 < 100 ms)', () => {
  // 1. All 4 M4a presets: ok, 0 rejections, 100% lossless DSL round-trip fingerprint parity
  const m4aPresets = COMBAT_PRESET_LIST.filter((p) => p.group === 'm4a');
  assert.equal(m4aPresets.length, 4);
  for (const meta of m4aPresets) {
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

  // 2. Chinese & English DSL aliases for all 4 M4a characters
  const aliasBase = makeScenario({
    durationMs: 8000,
    roster: [
      { characterId: '1005', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1011', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1507', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
      { characterId: '1509', level: 80, breakLevel: 6, constellation: 0, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 } },
    ],
  });
  const dslZhEn = [
    '@0ms    格林:skill      id=g1',
    '@1500ms 考狄莱:na1      id=c1',
    '@3000ms 摩戈:skill      id=m1',
    '@5000ms 汀思黎:skill    id=t1 trigger=hold',
  ].join('\n');
  const parsedAliases = parseDslToScenario(dslZhEn, aliasBase, DSL_CATALOG);
  assert.equal(parsedAliases.ok, true, `Alias DSL failed: ${JSON.stringify(parsedAliases.diagnostics)}`);
  assert.deepEqual(
    parsedAliases.scenario.commands.map((c) => `${c.characterId}:${c.skillId}:${c.trigger ?? ''}`),
    ['1005:10053002:', '1011:10111011:', '1507:15074001:', '1509:15094001:Hold'],
  );

  // 3. >= 17 whitelisted characters gate, zero omittedNotes on all whitelisted, pack budget & sanitization
  const whitelisted = Object.values(PACK.manifest.fidelityRegistry).filter((f) => f.whitelisted);
  assert.ok(whitelisted.length >= 17, `Expected >= 17 whitelisted characters, got ${whitelisted.length}`);
  for (const w of whitelisted) {
    assert.equal(w.omittedNotes.length, 0, `Whitelisted char ${w.characterId} must have omittedNotes=[]`);
  }
  assert.ok(
    PACK.manifest.audit.totalShardBytes < 3_500_000,
    `M4a pack must stay < 3.5 MB, got ${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)} KB`,
  );
  const manifestBytes = readFileSync(path.join(COMBAT_DIR, 'manifest.json')).byteLength;
  const coldBytes =
    manifestBytes + PACK.manifest.shards.core.bytes + PACK.manifest.shards.affixIr.bytes;
  assert.ok(
    coldBytes < 1_450_000,
    `M4a cold INIT_PACK must stay < 1.45 MB, got ${(coldBytes / 1024).toFixed(1)} KB`,
  );

  // Verify 12-locale entity catalog includes >= 17 characters with zero leaks
  const catalog = buildCombatSimEntityCatalog();
  assert.ok(catalog.characters.length >= 17);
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

  // 4. Performance Gate: 4-Char M4a Full Squad (1005 + 1011 + 1507 + 1509) 60s 100-Command Recompute P95 < 100 ms
  const cmds: CombatScenario['commands'][number][] = [];
  const switches: NonNullable<CombatScenario['switchCommands']>[number][] = [];
  // Build 100 realistic commands across 60s rotating all 4 M4a characters with switches & skills/summons
  const rotation: readonly { readonly cid: string; readonly sid: string; readonly trig?: 'Pressed' | 'Hold' }[] = [
    { cid: '1005', sid: '10053002' },
    { cid: '1005', sid: '10053003' },
    { cid: '1011', sid: '10114011' },
    { cid: '1011', sid: '10111011' },
    { cid: '1011', sid: '10112011', trig: 'Hold' },
    { cid: '1507', sid: '15074001' },
    { cid: '1507', sid: '15071071', trig: 'Hold' },
    { cid: '1507', sid: '15073001' },
    { cid: '1509', sid: '15097001' },
    { cid: '1509', sid: '15094001', trig: 'Pressed' },
    { cid: '1509', sid: '15096021' },
    { cid: '1509', sid: '15094001', trig: 'Hold' },
    { cid: '1509', sid: '15093001' },
  ];
  let lastCid = '1005';
  for (let i = 0; i < 100; i++) {
    const tMs = i * 590;
    const step = rotation[i % rotation.length]!;
    if (step.cid !== lastCid) {
      switches.push({ timeMs: Math.max(0, tMs - 10), toCharacterId: step.cid, force: true });
      lastCid = step.cid;
    }
    cmds.push({
      id: `m4a_cmd_${i}`,
      characterId: step.cid,
      skillId: step.sid,
      trigger: step.trig,
      anchor: { type: 'world', timeMs: tMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
  }

  const benchScenario = makeScenario({
    durationMs: 60_000,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
    roster: [
      { characterId: '1005', level: 80, breakLevel: 6, constellation: 2, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2200 } },
      { characterId: '1011', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2300 }, initialTags: [101101, 10111041] },
      { characterId: '1507', level: 80, breakLevel: 6, constellation: 4, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2400 } },
      { characterId: '1509', level: 80, breakLevel: 6, constellation: 5, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, panelOverrides: { ATK: 2500 }, initialTags: [1000] },
    ],
    switchCommands: switches,
    commands: cmds,
  });

  // Warmup + 15 timed runs
  const warm = runSimulation(benchScenario, PACK);
  assert.equal(warm.status, 'ok');
  assert.ok(warm.metrics.totalHits >= 100, `Expected high-density M4a combat hits >= 100, got ${warm.metrics.totalHits}`);

  const timings: number[] = [];
  for (let r = 0; r < 15; r++) {
    const t0 = performance.now();
    const out = runSimulation(benchScenario, PACK);
    timings.push(performance.now() - t0);
    assert.equal(out.fingerprint, warm.fingerprint);
  }
  timings.sort((a, b) => a - b);
  const p50 = timings[Math.floor(timings.length * 0.5)]!;
  const p95 = timings[Math.min(timings.length - 1, Math.floor((timings.length - 1) * 0.95))]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  console.log(
    `[M4a Benchmark] 4-char M4a squad (1005+1011+1507+1509) 60s 100-cmd: hits=${warm.metrics.totalHits}, median=${p50.toFixed(2)}ms, P95=${p95.toFixed(2)}ms (limit=${p95LimitMs}ms); pack=${(PACK.manifest.audit.totalShardBytes / 1024).toFixed(1)}KB, cold=${(coldBytes / 1024).toFixed(1)}KB`,
  );
  assert.ok(p95 < p95LimitMs, `M4a 60s 4-char 100-cmd recompute P95 must be < ${p95LimitMs} ms, got ${p95.toFixed(2)} ms`);
});
