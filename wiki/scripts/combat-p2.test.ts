import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  AttributeGraph,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  RNG_MODE,
  SplitMix64,
  buildCharacterAttributeGraph,
  computeDefenseZone,
  computeResonanceResMult,
  computeShieldAmount,
  resolveResonanceCrit,
  resolveStatFixed,
  runMonteCarloSimulation,
  runSimulation,
  settleDamage,
  type CombatScenario,
  type LoadedCombatPack,
  type TargetSurvivalState,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK: LoadedCombatPack = loadCombatPackFromDisk();

test('P2 panel precision: Gratia 1,664.3586 & Munin Lv.80 + Motive 6-break/7-break exact decimals', () => {
  // 1. Gratia hidden-decimal panel regression (TheoryCrafting §1.2)
  const gratiaPanel = new AttributeGraph();
  gratiaPanel.setBaseFixed('ATK', 7_838_758); // 783.8758
  gratiaPanel.addFlatWithBackProp('ATK', 'out', 360.5828);
  gratiaPanel.addFlatWithBackProp('ATK', 'in', 519.9);
  assert.equal(gratiaPanel.getCombatFloat('ATK').toFixed(4), '1664.3586');
  assert.equal(gratiaPanel.getDisplayPanelFloor('ATK'), 1664);

  // 2. Munin Lv.80 6-Break + Mirror Motive (12051001, base ATK 441, sub +16% ATK) + extra +86% ATK + 734.5 flat
  // Exact verified values from TheoryCrafting §1.3:
  //   6-break motive: 2873.0487 -> display 2873
  //   7-break motive: 2928.7250 -> display 2928 (delta 55.6763)
  const munin = PACK.chars['1001']!;
  const mirrorMotive = PACK.core.motives['12051001']!;
  assert.ok(mirrorMotive);
  assert.equal(mirrorMotive.baseAtk, 441);

  const gBreak6 = buildCharacterAttributeGraph({
    baseStats: munin.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
    motive: {
      def: mirrorMotive,
      level: 80,
      breakLevel: 6,
      refineLevel: 1,
      motiveGrowthTable: PACK.core.motiveLevelGrowth,
    },
    extraPctOutBp: { ATK: 8600 }, // 16% (motive) + 86% (equip/technique) = 102%
    extraFlatOut: { ATK: 734.5 },
  });
  assert.equal(gBreak6.getCombatFloat('ATK').toFixed(4), '2873.0487');
  assert.equal(gBreak6.getDisplayPanelFloor('ATK'), 2873);

  const gBreak7 = buildCharacterAttributeGraph({
    baseStats: munin.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
    motive: {
      def: mirrorMotive,
      level: 80,
      breakLevel: 7,
      refineLevel: 1,
      motiveGrowthTable: PACK.core.motiveLevelGrowth,
    },
    extraPctOutBp: { ATK: 8600 },
    extraFlatOut: { ATK: 734.5 },
  });
  assert.equal(gBreak7.getCombatFloat('ATK').toFixed(4), '2928.7250');
  assert.equal(gBreak7.getDisplayPanelFloor('ATK'), 2928);
  assert.equal((gBreak7.getCombatFloat('ATK') - gBreak6.getCombatFloat('ATK')).toFixed(4), '55.6763');
});

test('P2 AttributeGraph anti-feedback isolated pool, cycle detection, and 3-layer snapshot priority', () => {
  // TheoryCrafting §1.5 example: base 1000, regular +40%, isolated +20%
  const g = new AttributeGraph();
  g.addBaseFloat('ATK', 1000);
  g.addPctInBp('ATK', 4000);
  g.addPctIsoBp('ATK', 2000);
  assert.equal(g.getCombatFloat('ATK'), 1600);
  assert.equal(g.getConversionQueryFixed('ATK') / 10_000, 1400);

  // Direct rate stat (e.g. Fire dmg 20% + 15%) is NOT isolated for conversion queries
  g.addDirectRateBp('ATK_FireDamage_Add_Rate', 2000);
  g.addDirectRateBp('ATK_FireDamage_Add_Rate', 1500);
  assert.equal(g.getConversionQueryFixed('ATK_FireDamage_Add_Rate'), 3500);

  // Conversion rule: 15% of MAXHP (20000) -> isolated ATK (+3000)
  g.addBaseFloat('MAXHP', 20_000);
  g.addConversionRule({
    id: 'hp_to_atk',
    sourceAttr: 'MAXHP',
    targetAttr: 'ATK',
    ratioBp: 1500,
    targetPool: 'addIso',
  });
  assert.equal(g.getCombatFloat('ATK'), 4600); // 1600 + 3000
  assert.equal(g.getConversionQueryFixed('ATK') / 10_000, 1400); // isolated excluded from query

  // Circular conversion throws explicit dependency chain
  assert.throws(
    () =>
      g.addConversionRule({
        id: 'atk_to_hp_cycle',
        sourceAttr: 'ATK',
        targetAttr: 'MAXHP',
        ratioBp: 1000,
        targetPool: 'addIso',
      }),
    /Circular stat conversion detected/,
  );

  // 3-layer read priority: tempHitOverride > snapshot > liveGraph
  const snap = g.captureSnapshot();
  g.addFlatWithBackProp('ATK', 'in', 500); // live becomes 5100, snapshot stays 4600
  assert.equal(resolveStatFixed('ATK', g, null, null) / 10_000, 5100);
  assert.equal(resolveStatFixed('ATK', g, snap, null) / 10_000, 4600);
  assert.equal(resolveStatFixed('ATK', g, snap, { ATK: 12_000_000 }) / 10_000, 1200);
});

test('P2 synthetic 1568 golden bill (ATK 1664.3586, Lv.80, DEF 1000 -> 166) and integer boundary', () => {
  const buildSynth = (atk: number, critPolicy: CombatScenario['critPolicy']) =>
    runSimulation(
      {
        schemaVersion: PACK.manifest.schemaVersion,
        packHash: PACK.manifest.packHash,
        clockMode: CLOCK_MODE.EngineTick,
        fps: 60,
        rngMode: RNG_MODE.Deterministic,
        critPolicy,
        seed: 42,
        durationMs: 1000,
        roster: [
          {
            characterId: '1001',
            level: 80,
            constellation: 0,
            skillLevels: { basic: 1 },
            panelOverrides: { ATK: atk },
          },
        ],
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      },
      PACK,
    );

  // Plan P2 exact synthetic example: 1664.3586 * 0.5 * 0.1992 = 165.77011656 -> popup 166
  const res = buildSynth(1664.3586, CRIT_POLICY.ForcedNonCrit);
  assert.equal(res.status, 'ok');
  assert.equal(res.damageLedger.length, 1);
  const hit = res.damageLedger[0]!;
  assert.equal(hit.attackId, 1568);
  assert.equal(hit.breakdown.defZone, 0.5);
  assert.equal(hit.breakdown.effectiveScale, 0.1992);
  assert.ok(Math.abs(hit.breakdown.finalDamageRaw - 165.77011656) < 1e-6);
  assert.equal(hit.breakdown.popupDamage, 166);

  // Integer boundary sensitivity: 1666.6667 * 0.5 * 0.1992 = 166.0000 -> 166 vs 1666.8 -> 166.013 -> 167
  const atEdge = buildSynth(1666.6666, CRIT_POLICY.ForcedNonCrit);
  const overEdge = buildSynth(1666.8, CRIT_POLICY.ForcedNonCrit);
  assert.equal(atEdge.damageLedger[0]!.breakdown.popupDamage, 166);
  assert.equal(overEdge.damageLedger[0]!.breakdown.popupDamage, 167);

  // Forced crit (default 50% CD -> 1.5x): 165.77011656 * 1.5 = 248.65517 -> popup 249
  const resCrit = buildSynth(1664.3586, CRIT_POLICY.ForcedCrit);
  assert.equal(resCrit.damageLedger[0]!.breakdown.critTriggered, true);
  assert.equal(resCrit.damageLedger[0]!.breakdown.popupDamage, 249);
});

test('P2 all 7 settlement routes match TheoryCrafting v4.0 hand-calculated golden vectors', () => {
  // 1a. 4-tier Direct + Summon (TheoryCrafting §2.3)
  const actor4Tier = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 10,
    sourceValue: 2000,
    baseScale: 2.0,
    baseFlat: 0,
    scaleAmp: 0.2,
    scaleAdd: 0.3,
    targetDef: 300,
    dmgAdd: 1.2,
    deepenAdd: 0.25,
    finalDmgAdd: 0.1,
    finalFlatNet: 100,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  assert.equal(actor4Tier.popupDamage, 8268);

  const summon4Tier = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 10,
    sourceValue: 2000,
    baseScale: 2.0,
    summonExtraScale: 0.5,
    baseFlat: 0,
    scaleAmp: 0.2,
    scaleAdd: 0.3,
    targetDef: 300,
    dmgAdd: 1.2,
    deepenAdd: 0.25,
    finalDmgAdd: 0.1,
    finalFlatNet: 100,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  assert.equal(summon4Tier.popupDamage, 10083);

  // 1b. High-DEF IgnoreDef + Non-Break + Stun comparison (Lauren §2.5)
  assert.equal(computeDefenseZone(80, 1300, 0), 0.4347);
  assert.equal(computeDefenseZone(80, 1300, 0.3), 0.5235);
  const laurenBase = {
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 2400,
    baseScale: 2.5,
    baseFlat: 0,
    targetDef: 1300,
    ignoreDefRatio: 0.3,
    dmgAdd: 0.6,
    deepenAdd: 0.2,
    elemPen: 0.2,
    targetElemRes: 0.1,
    critDamageBp: 15_000, // 2.50x crit
    nonBreakDmgRatio: 0.8,
    charBreakCoeffRatio: 2.5994,
  } as const;
  assert.equal(
    settleDamage({ ...laurenBase, targetStunned: false, critPolicy: CRIT_POLICY.ForcedNonCrit }).popupDamage,
    20429,
  );
  assert.equal(
    settleDamage({ ...laurenBase, targetStunned: false, critPolicy: CRIT_POLICY.ForcedCrit }).popupDamage,
    30380,
  );
  assert.equal(
    settleDamage({ ...laurenBase, targetStunned: true, targetStunDmgAmp: 0, critPolicy: CRIT_POLICY.ForcedCrit }).popupDamage,
    16585,
  );
  assert.equal(
    settleDamage({ ...laurenBase, targetStunned: true, targetStunDmgAmp: 0.3, critPolicy: CRIT_POLICY.ForcedCrit }).popupDamage,
    21560,
  );

  // 2. Pursuit Direct: unstunned shuts off attribute term; stunned opens + breakDefLoss (§2.1)
  const pursuitNormal = settleDamage({
    route: DAMAGE_ROUTE.Pursuit,
    attackerLevel: 10,
    sourceValue: 100_000,
    baseScale: 0.0125,
    baseFlat: 10,
    pursuitLevelCoeff: 1.5,
    targetDef: 300,
    targetStunned: false,
    targetBreakDefLoss: 1.5,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  assert.equal(pursuitNormal.popupDamage, 15);

  const pursuitStunned = settleDamage({
    route: DAMAGE_ROUTE.Pursuit,
    attackerLevel: 10,
    sourceValue: 100_000,
    baseScale: 0.0125,
    baseFlat: 10,
    pursuitLevelCoeff: 1.5,
    targetDef: 300,
    targetStunned: true,
    targetBreakDefLoss: 1.5,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  assert.equal(pursuitStunned.popupDamage, 960);

  // 3. Normal DoT: skips defense & crit, multiplies by stacks (§2.8)
  const dotTick = settleDamage({
    route: DAMAGE_ROUTE.NormalDot,
    attackerLevel: 80,
    sourceValue: 1000,
    baseScale: 0.1,
    baseFlat: 0,
    stacks: 3,
    targetDef: 5000, // ignored
    critPolicy: CRIT_POLICY.ForcedCrit, // ignored
  });
  assert.equal(dotTick.popupDamage, 300);

  // 4. True Damage: skips def/res/tier2, STILL absorbed by shields (§2.8)
  const trueShield: TargetSurvivalState = {
    maxHp: 10_000,
    currentHp: 10_000,
    lockOneHp: false,
    teamShields: [{ id: 's1', isTeamShield: true, remaining: 400 }],
    personalShields: [],
  };
  const trueHit = settleDamage({
    route: DAMAGE_ROUTE.TrueDamage,
    attackerLevel: 80,
    sourceValue: 1000,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 5000,
    targetElemRes: 0.9,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: trueShield,
  });
  assert.equal(trueHit.shieldAbsorbed, 400);
  assert.equal(trueHit.popupDamage, 600);

  // 5 & 6. Resonance Instant (resRes AFTER shield) vs Resonance DoT (resRes BEFORE shield) + resonance.mjs EV
  assert.equal(computeResonanceResMult(0.08, 0.5), 0.79);
  const resEv = resolveResonanceCrit(8000, 15_000, CRIT_POLICY.ExpectedValue);
  assert.equal(resEv.mult.toFixed(6), '2.199910');

  const survInst: TargetSurvivalState = {
    maxHp: 10_000,
    currentHp: 10_000,
    lockOneHp: false,
    teamShields: [{ id: 'sh', isTeamShield: true, remaining: 500 }],
    personalShields: [],
  };
  const resInst = settleDamage({
    route: DAMAGE_ROUTE.ResonanceInstant,
    attackerLevel: 80,
    sourceValue: 1000,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000,
    resPen: 0.08,
    targetResRes: 0.5, // 0.79x AFTER shield
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: survInst,
  });
  // (1000 - 500 shield) * 0.79 = 395
  assert.equal(resInst.popupDamage, 395);

  const survDot: TargetSurvivalState = {
    maxHp: 10_000,
    currentHp: 10_000,
    lockOneHp: false,
    teamShields: [{ id: 'sh', isTeamShield: true, remaining: 500 }],
    personalShields: [],
  };
  const resDot = settleDamage({
    route: DAMAGE_ROUTE.ResonanceDot,
    attackerLevel: 80,
    sourceValue: 1000,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000,
    resPen: 0.08,
    targetResRes: 0.5, // 0.79x BEFORE shield -> 790 - 500 = 290
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: survDot,
  });
  assert.equal(resDot.popupDamage, 290);

  // 7. Heal (effective vs overheal), Gratia shield formula, Team->Personal FIFO, fragile shatter, post-shield pierce, Lock-1-HP (§2.9)
  const healTarget: TargetSurvivalState = {
    maxHp: 18_000,
    currentHp: 15_500,
    lockOneHp: false,
    teamShields: [],
    personalShields: [],
  };
  const healRes = settleDamage({
    route: DAMAGE_ROUTE.Heal,
    attackerLevel: 80,
    sourceValue: 25_000,
    baseScale: 0.12,
    baseFlat: 400,
    targetDef: 0,
    healerOutHealBonus: 0.2,
    targetInHealBonus: 0.15,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: healTarget,
  });
  assert.equal(healRes.effectiveHeal, 2500);
  assert.equal(healRes.overheal, 2192);
  assert.equal(healTarget.currentHp, 18_000);

  // Gratia Lv.10 shield values (C0 = 3660, C1 = 4392.5)
  assert.equal(computeShieldAmount(25_000, 0.0994, 1175, 1), 3660);
  assert.equal(computeShieldAmount(25_000, 0.11928, 1410, 1), 4392.5);

  // Post-shield flat final pierce & fragile < 1.0 shatter
  const shieldSurv: TargetSurvivalState = {
    maxHp: 10_000,
    currentHp: 5_000,
    lockOneHp: false,
    teamShields: [{ id: 'team', isTeamShield: true, remaining: 3660 }],
    personalShields: [{ id: 'pers', isTeamShield: false, remaining: 1500 }],
  };
  const hit1 = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 6000,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000, // preShield = 3000
    finalFlatNet: 120, // pierces shield in Stage 3!
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: shieldSurv,
  });
  assert.equal(hit1.shieldAbsorbed, 3000);
  assert.equal(shieldSurv.teamShields[0]?.remaining, 660);
  assert.equal(shieldSurv.personalShields[0]?.remaining, 1500);
  assert.equal(hit1.popupDamage, 120);
  assert.equal(shieldSurv.currentHp, 4880);

  // Fragile shatter: 659.60 against 660 leaves 0.40 < 1.0 -> shatters to 0 with 0 overflow!
  const hit2 = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 1319.2,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000, // preShield = 659.60
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: shieldSurv,
  });
  assert.equal(shieldSurv.teamShields.length, 0);
  assert.equal(hit2.postShieldRemainder, 0);
  assert.equal(hit2.popupDamage, 0);

  // Dual shield break + Lock-1-HP (§2.9)
  const lockSurv: TargetSurvivalState = {
    maxHp: 10_000,
    currentHp: 1200,
    lockOneHp: true,
    teamShields: [{ id: 'team', isTeamShield: true, remaining: 3660 }],
    personalShields: [{ id: 'pers', isTeamShield: false, remaining: 1500 }],
  };
  const hit3 = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 12_920,
    baseScale: 1.0,
    baseFlat: 0,
    targetDef: 1000, // preShield = 6460 -> 5160 absorbed, 1300 overflow * 1.20 = 1560
    finalDmgAdd: 0.2,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    targetSurvival: lockSurv,
  });
  assert.equal(hit3.popupDamage, 1560);
  assert.equal(hit3.actualHpLoss, 1199);
  assert.equal(hit3.lockedAtOneHp, true);
  assert.equal(lockSurv.currentHp, 1);

  // SplitMix64 resonance crit roll returns integer tier >= 1
  const rng = new SplitMix64(999n);
  const rolled = resolveResonanceCrit(10_000, 15_000, CRIT_POLICY.Roll, rng);
  assert.equal(rolled.triggered, true);
  assert.ok(Number.isInteger(rolled.mult) && rolled.mult >= 2);
});

test('P2 1,000-run trace-less SplitMix64 Monte Carlo is deterministic and runs under 300ms', () => {
  const scenario: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.MonteCarlo1000,
    seed: 20261229,
    durationMs: 2000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        panelOverrides: { ATK: 2000, ATK_CriticalChance: 5000, ATK_CriticalDamage: 10_000 },
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands: [
      {
        id: 'na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'na2',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };

  const mc1 = runMonteCarloSimulation(scenario, PACK, 1000);
  const mc2 = runMonteCarloSimulation(scenario, PACK, 1000);

  assert.equal(mc1.iterations, 1000);
  assert.equal(mc1.meanDamage, mc2.meanDamage);
  assert.equal(mc1.p5Damage, mc2.p5Damage);
  assert.equal(mc1.p95Damage, mc2.p95Damage);
  assert.ok(mc1.minDamage <= mc1.p5Damage && mc1.p5Damage <= mc1.medianDamage);
  assert.ok(mc1.medianDamage <= mc1.p95Damage && mc1.p95Damage <= mc1.maxDamage);
  assert.ok(mc1.maxDamage > mc1.minDamage, '50% crit rate over 3 hits must produce variance');
  const bestElapsedMs = Math.min(mc1.elapsedMs, mc2.elapsedMs);
  const mcLimitMs = 300 * (process.env.CI || process.env.CF_PAGES ? 4 : 1);
  assert.ok(
    bestElapsedMs < mcLimitMs,
    `1,000-run trace-less Monte Carlo must complete < ${mcLimitMs}ms (warm), got mc1=${mc1.elapsedMs.toFixed(2)}ms mc2=${mc2.elapsedMs.toFixed(2)}ms`,
  );
});

test('P2 CLI smoke test (--preset munin-synth-1568 and --mc 100)', () => {
  const cliPath = path.resolve(__dirname, 'combat-cli.ts');
  const synthJson = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'munin-synth-1568', '--json'],
    { encoding: 'utf-8' },
  );
  const parsed = JSON.parse(synthJson) as {
    metrics: { totalPopupDamage: number };
    damageLedger: { attackId: number; breakdown: { popupDamage: number } }[];
  };
  assert.equal(parsed.metrics.totalPopupDamage, 166);
  assert.equal(parsed.damageLedger[0]?.attackId, 1568);
  assert.equal(parsed.damageLedger[0]?.breakdown.popupDamage, 166);

  const mcJson = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'munin-na1-na2', '--mc', '100', '--json'],
    { encoding: 'utf-8' },
  );
  const mc = JSON.parse(mcJson) as { iterations: number; meanDamage: number };
  assert.equal(mc.iterations, 100);
  assert.ok(mc.meanDamage > 0);
});
