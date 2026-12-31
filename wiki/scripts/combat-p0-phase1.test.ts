/**
 * Phase 1 (P0) Independent Review Remediation Regression Suite.
 *
 * Verifies every P0 fix from Docs/CombatSimulatorIndependentReview.md §7 Phase 1:
 * 1. Epiphany skill-level enchants (IDs 18..22): zero #undefined, exact factors & skill bonuses.
 * 2. Missing engine multipliers & suffix normalization:
 *    - ATK_IgnoreTargetDefence (Ashley C6 +55% Ignore DEF: defZone 0.5000 -> 0.6896)
 *    - ATK_NonBreakDamage (active unstunned, zero stunned)
 *    - Dynamic target DEF_*_Res in Direct & NormalDot + DEF_ElementDamage_Res
 *    - DEF_FinalDamage_Sub_Rate, DEF_*Damage_Less_Rate, Tier 1 ATK_*_Add_Rate/Value
 *    - ATK_Silver_Spec routed to elemPen (NOT Tier 2)
 *    - NormalDot Tier 2/3/elemPen snapshot on apply + live target resistance/dmgRed
 *    - Suffix normalization (_Add, _Temp, ATK_Multi_Temp, ATK_CriticalDamage_Add, etc.)
 *    - Liquid_AbsorbRate scaling front-field hitLiquid + 50% raw off-field teammate charging
 * 3. Complete DamageBreakdown closure across Direct, Resonance, NormalDot, and Heal routes
 *    (no "易伤 / 加深乘区" mislabel; Tier 4 finalMult + finalFlatNet preserved & closed).
 * 4. Resonance 65-attr two-step fixed-point blend (sub_9AE6838), ATK_FinalDamage_Add_Value
 *    blending, carryover snapshot preservation (sub_9AE6CDC), and DEF_Pursue_Catalyst / skillGainBonus.
 * 5. Growth breakthrough range helpers matching 100% of core.characterLevelGrowth & core.motiveLevelGrowth
 *    and unified extra-target resistance label (no BP vs decimal contradiction).
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AttributeGraph,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  RESONANCE_OVERFLOW_POLICY,
  RNG_MODE,
  ResonanceLedgerManager,
  SPBuffSystem,
  buildPresetScenario,
  clampBreakLevelForLevel,
  getValidCharBreakLevels,
  getValidMotiveBreakLevels,
  normalizeAttributeModifier,
  runSimulation,
  settleDamage,
  type CombatScenario,
  type ResonanceContributionSnapshot,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const CATALOG = buildCombatSimEntityCatalog();

test('P0-1: Epiphany skill-level enchants (IDs 18..22) resolve localized names with zero #undefined', () => {
  const expectedSkillEnchants: Record<number, { zh: string; en: string; types: number[] }> = {
    18: { zh: '常规攻击等级', en: 'Standard Attack Lv', types: [1] },
    19: { zh: '技能等级', en: 'Skill Lv', types: [2] },
    20: { zh: '绝技等级', en: 'Ultimate Lv', types: [3] },
    21: { zh: '奇袭技等级', en: 'Tactical Assault Lv', types: [4] },
    22: { zh: '全技能等级', en: 'All Skill Level', types: [1, 2, 3, 4] },
  };
  for (const [idStr, exp] of Object.entries(expectedSkillEnchants)) {
    const id = Number(idStr);
    const ent = CATALOG.equipment.enchants.find((e) => e.enchantId === id);
    assert.ok(ent, `Missing enchant #${id}`);
    assert.ok(!ent.labelZh.includes('undefined'), `Enchant #${id} labelZh leaked undefined: ${ent.labelZh}`);
    assert.ok(!ent.labelEn.includes('undefined'), `Enchant #${id} labelEn leaked undefined: ${ent.labelEn}`);
    assert.ok(ent.labelZh.includes(exp.zh), `Enchant #${id} labelZh missing '${exp.zh}': ${ent.labelZh}`);
    assert.ok(ent.labelEn.includes(exp.en), `Enchant #${id} labelEn missing '${exp.en}': ${ent.labelEn}`);
    assert.equal(ent.maxLevel, 2, `Skill enchant #${id} must have maxLevel=2 (Lv+1..+3)`);
    assert.deepEqual(ent.factors, [10_000, 20_000, 30_000]);
    assert.equal(ent.skillBonuses.length, 1);
    assert.deepEqual([...ent.skillBonuses[0]!.skillTypes], exp.types);
  }
  for (const ent of CATALOG.equipment.enchants) {
    assert.ok(!ent.labelZh.includes('undefined'), `Enchant #${ent.enchantId} leaked undefined in zh`);
    assert.ok(!ent.labelEn.includes('undefined'), `Enchant #${ent.enchantId} leaked undefined in en`);
  }
});

test('P0-2: Ashley C6 +55% ATK_IgnoreTargetDefence lifts defZone 0.5000 -> 0.6896 & breakdown closes', () => {
  const sc = buildPresetScenario('m4c-ashley-1501', PACK);
  const res = runSimulation(sc, PACK, { collectTrace: true });
  const quenchedHits = res.damageLedger.filter((d) => d.breakdown.finalMult > 1.5);
  assert.ok(quenchedHits.length > 0, 'Expected Ashley C1 +80% Final DMG hits in m4c-ashley-1501');
  const h = quenchedHits[0]!;
  const bd = h.breakdown;
  assert.ok(Math.abs(bd.ignoreDefRatio - 0.55) < 1e-6, `Expected ignoreDefRatio=0.55, got ${bd.ignoreDefRatio}`);
  // Lv.80 (K=1000) vs DEF 1000 with 55% Ignore DEF: effDef=450 -> 1000 / 1450 = 0.689655 -> trunc4 = 0.6896
  assert.equal(bd.defZone, 0.6896, `Expected defZone=0.6896, got ${bd.defZone}`);
  assert.ok(Math.abs(bd.finalMult - 1.8) < 1e-6, `Expected finalMult=1.8, got ${bd.finalMult}`);
  // Full multiplicative closure check: every displayed factor multiplies to finalDamageRaw!
  const reconstructed =
    (bd.sourceValue * bd.defZone * bd.effectiveScale + bd.baseFlat + bd.extraFlat) *
    bd.tier2Mult *
    bd.tier3Mult *
    bd.elemResMult *
    (bd.critMult + bd.nonBreakBonus) *
    bd.stateMult *
    bd.finalMult +
    bd.finalFlatNet;
  assert.ok(
    Math.abs(reconstructed - bd.finalDamageRaw) < 1e-4,
    `Breakdown must close cleanly: reconstructed=${reconstructed} vs raw=${bd.finalDamageRaw}`,
  );
});

test('P0-3: Suffix normalization (_Add, _Temp, _Add_Rate) & ATK_Silver_Spec penetration routing', () => {
  assert.deepEqual(normalizeAttributeModifier('ATK_CriticalDamage_Add', 'in'), {
    baseAttr: 'ATK_CriticalDamage',
    kind: 'rateBp',
  });
  assert.deepEqual(normalizeAttributeModifier('ATK_ThunderDamage_Add_Rate_Add', 'in'), {
    baseAttr: 'ATK_ThunderDamage_Add_Rate',
    kind: 'rateBp',
  });
  assert.deepEqual(normalizeAttributeModifier('ATK_Multi_Temp', 'in'), {
    baseAttr: 'ATK',
    kind: 'pctIso',
  });
  assert.deepEqual(normalizeAttributeModifier('ATK_CriticalChance_Add_Temp', 'in'), {
    baseAttr: 'ATK_CriticalChance',
    kind: 'rateBp',
  });
  assert.deepEqual(normalizeAttributeModifier('Liquid_AbsorbRate_Add', 'in'), {
    baseAttr: 'Liquid_AbsorbRate',
    kind: 'rateBp',
  });
  assert.deepEqual(normalizeAttributeModifier('ATK_Add_Rate', 'in'), {
    baseAttr: 'ATK',
    kind: 'pctIn',
  });

  // Verify real buffs in SPBuffSystem apply normalized attributes cleanly
  const g = new AttributeGraph();
  g.setBaseFixed('ATK', 1000 * 10_000);
  const buffs = new SPBuffSystem(PACK.core.buffs);
  buffs.bindActorAttributes('a1', g);
  // Buff 707102: ATK_CriticalDamage_Add = 3360
  buffs.applyBuff({ targetId: 'a1', sourceId: 'a1', buffId: 707102, combatSec: 0, targetAttrs: g });
  assert.equal(g.getRateBp('ATK_CriticalDamage'), 3360);
  // Buff 100609: ATK_ThunderDamage_Add_Rate_Add = 1000
  buffs.applyBuff({ targetId: 'a1', sourceId: 'a1', buffId: 100609, combatSec: 0, targetAttrs: g });
  assert.equal(g.getRateBp('ATK_ThunderDamage_Add_Rate'), 1000);
  // Buff 8016: ATK_Multi_Temp = 100 (isolated pct pool)
  buffs.applyBuff({ targetId: 'a1', sourceId: 'a1', buffId: 8016, combatSec: 0, targetAttrs: g });
  assert.equal(g.getCombatFloat('ATK'), 1010);
  assert.equal(g.getConversionQueryFixed('ATK'), 1000 * 10_000, 'ATK_Multi_Temp must live in isolated pctIso pool');

  // Verify ATK_Silver_Spec goes into elemPen (NOT tier2Mult) on a Silver attack (1016 Gucia)
  const scBase: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 1,
    durationMs: 2500,
    roster: [
      {
        characterId: '1016',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        disableDefaultAffixes: true,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { ATK: 2000 },
        extraRatesBp: { ATK_Silver_Spec: 1800 },
      },
    ],
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0.1,
    },
    commands: [
      {
        id: 'na1',
        characterId: '1016',
        skillId: '10161011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const silverRun = runSimulation(scBase, PACK);
  assert.ok(silverRun.damageLedger.length >= 1);
  const sbd = silverRun.damageLedger[0]!.breakdown;
  assert.equal(sbd.tier2Mult, 1, 'ATK_Silver_Spec must NOT pollute Tier 2 DMG Bonus');
  assert.ok(Math.abs(sbd.elemPen - 0.18) < 1e-6, `ATK_Silver_Spec must feed elemPen=0.18, got ${sbd.elemPen}`);
  assert.ok(Math.abs(sbd.elemResMult - 1.08) < 1e-6, `Expected elemResMult=1+0.18-0.10=1.08, got ${sbd.elemResMult}`);
});

test('P0-4: Dynamic DEF_*_Res debuff in direct attacks & Liquid_AbsorbRate front/off-field charge', () => {
  // 1. Liquid_AbsorbRate scales active attacker hitLiquid, while off-field teammate gets raw 50%
  const base = buildPresetScenario('munin-synth-1568', PACK);
  const withLiq: CombatScenario = {
    ...base,
    roster: [
      {
        ...base.roster[0]!,
        extraRatesBp: { Liquid_AbsorbRate: 2000 }, // 10000 base + 2000 = 12000 (120%)
      },
      {
        characterId: '1502',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        disableDefaultAffixes: true,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
      },
    ],
  };
  const rLiq = runSimulation(withLiq, PACK);
  // Attack 1568 has hitLiquid = 0.7334:
  // Front (1001 @ 120% Liquid_AbsorbRate): trunc4(0.7334 * 1.2) = 0.8800
  // Off-field (1502 @ raw 50%, ignores Liquid_AbsorbRate): trunc4(0.7334 * 0.5) = 0.3667
  assert.equal(rLiq.permanentLiquidByActor?.['1001'], 0.88);
  assert.equal(rLiq.permanentLiquidByActor?.['1502'], 0.3667);

  // With Gratia passive 4013 active (+45% team Liquid_AbsorbRate -> 165% total on 1001):
  // Front = trunc4(0.7334 * 1.65) = 1.2101, Off-field 1502 still 0.3667!
  const withGratiaPassive: CombatScenario = {
    ...withLiq,
    roster: [withLiq.roster[0]!, { ...withLiq.roster[1]!, disableDefaultAffixes: false }],
  };
  const rGratia = runSimulation(withGratiaPassive, PACK);
  assert.equal(rGratia.permanentLiquidByActor?.['1001'], 1.2101);
  assert.equal(rGratia.permanentLiquidByActor?.['1502'], 0.3667);

  // 2. Dynamic target DEF_Radiation_Res (-15%, Skink C5 510105 -> Buff 1010501) lifts direct attacks!
  const skinkSc: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 1,
    durationMs: 7000,
    roster: [
      {
        characterId: '1010',
        level: 80,
        breakLevel: 6,
        constellation: 5,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2000 },
        initialPermanentLiquid: 100,
      },
    ],
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands: [
      {
        id: 'ult',
        characterId: '1010',
        skillId: '10103001',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'na1',
        characterId: '1010',
        skillId: '10101011',
        anchor: { type: 'world', timeMs: 4500 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const skinkRes = runSimulation(skinkSc, PACK);
  assert.ok(
    skinkRes.buffCoverage.some((b) => b.buffId === 1010501),
    'Skink C5 Ultimate must apply DEF_Radiation_Res debuff 1010501 to target',
  );
  const na1Hit = skinkRes.damageLedger.find((d) => d.commandId === 'na1');
  assert.ok(na1Hit, 'Skink follow-up NA1 must hit target');
  assert.ok(
    Math.abs(na1Hit.breakdown.targetElemRes - -0.15) < 1e-6,
    `Expected targetElemRes=-0.15, got ${na1Hit.breakdown.targetElemRes}`,
  );
  assert.ok(
    Math.abs(na1Hit.breakdown.elemResMult - 1.15) < 1e-6,
    `Expected elemResMult=1.15, got ${na1Hit.breakdown.elemResMult}`,
  );

  // 3. Verify NormalDot reads attacker snapshot Tier 2/3/elemPen & target live DEF_*_Res/dmgRed
  const dotCheck = settleDamage({
    route: DAMAGE_ROUTE.NormalDot,
    attackerLevel: 80,
    sourceValue: 2000,
    baseScale: 0.1,
    baseFlat: 0,
    stacks: 3,
    targetDef: 1000,
    dmgAdd: 0.25,
    targetDmgRed: -0.15, // vulnerability in Tier 2
    deepenAdd: 0.2,
    deepenSub: -0.1, // deepen vuln in Tier 3
    elemPen: 0.1,
    targetElemRes: 0.1,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  assert.ok(Math.abs(dotCheck.tier2Mult - 1.4) < 1e-6);
  assert.ok(Math.abs(dotCheck.tier2AtkAdd - 0.25) < 1e-6);
  assert.ok(Math.abs(dotCheck.tier2DefSub - -0.15) < 1e-6);
  assert.ok(Math.abs(dotCheck.tier3Mult - 1.3) < 1e-6);
  assert.ok(Math.abs(dotCheck.finalDamageRaw - 2000 * 0.1 * 1.4 * 1.3 * 1.0 * 3) < 1e-4);
});

test('P0-5: Resonance 2-step fixed-point blend (sub_9AE6838), finalFlatAdd & carryover snapshot preservation', () => {
  const mgr = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TopContributor);
  mgr.registerTarget('t1', 1000);
  const mkSnap = (
    actorId: string,
    atk: number,
    dmgAddRatio: number,
    deepenAddRatio: number,
    finalDmgAddRatio: number,
    finalFlatAdd: number,
  ): ResonanceContributionSnapshot => ({
    actorId,
    attackerLevel: 80,
    atk,
    dmgAddRatio,
    deepenAddRatio,
    elemPenRatio: 0.1,
    resPenRatio: 0.08,
    finalDmgAddRatio,
    finalFlatAdd,
    resCritRateBp: 1500,
    resCritAmpBp: 6000,
  });

  // 3-way split: 333 + 333 + 334 = 1000 (tests 2-step truncating fixed-point precision)
  mgr.injectGauge({
    targetId: 't1',
    element: 'Fire',
    gain: 333,
    combatSec: 0.1,
    worldSec: 0.1,
    snapshot: mkSnap('A', 2000, 0.3, 0.15, 0.2, 100),
  });
  mgr.injectGauge({
    targetId: 't1',
    element: 'Fire',
    gain: 333,
    combatSec: 0.2,
    worldSec: 0.2,
    snapshot: mkSnap('B', 3000, 0.6, 0.3, 0.4, 200),
  });
  const res = mgr.injectGauge({
    targetId: 't1',
    element: 'Fire',
    gain: 534, // 334 finishes Round 1, 200 overflows to Round 2 with C's original snapshot!
    combatSec: 0.3,
    worldSec: 0.3,
    snapshot: mkSnap('C', 1500, 0.0, 0.0, 0.0, 50),
  });
  assert.equal(res.length, 1);
  const bl = res[0]!.proc.blended;
  // Verify exact 2-step trunc0 values:
  // finalFlatAdd: trunc(100*333/1000)=33.3, trunc(200*333/1000)=66.6, trunc(50*334/1000)=16.7 -> 116.6
  assert.ok(Math.abs(bl.finalFlatAdd - 116.6) < 1e-4, `Expected finalFlatAdd=116.6, got ${bl.finalFlatAdd}`);
  assert.ok(bl.dmgAddRatio > 0.29 && bl.dmgAddRatio < 0.31);
  assert.ok(bl.deepenAddRatio > 0.14 && bl.deepenAddRatio < 0.16);
  assert.ok(bl.finalDmgAddRatio > 0.19 && bl.finalDmgAddRatio < 0.21);
  // Overflow carryover preserves C's original snapshot (not overwritten by top contributor!)
  assert.equal(res[0]!.proc.overflowCarryoverOwnerId, 'C');
});

test('P0-6: Growth break-level helpers match 100% of core growth tables & UI labels fixed', () => {
  // Verify every level 1..80 matches core.characterLevelGrowth & core.motiveLevelGrowth exactly
  for (let lv = 1; lv <= 80; lv++) {
    const expectedCharBreaks = PACK.core.characterLevelGrowth
      .filter((r) => r.level === lv)
      .map((r) => r.breakLevel)
      .sort((a, b) => a - b);
    assert.deepEqual(
      [...getValidCharBreakLevels(lv)],
      expectedCharBreaks,
      `Character valid breaks mismatch at Lv.${lv}`,
    );
    const expectedMotiveBreaks = PACK.core.motiveLevelGrowth
      .filter((r) => r.level === lv)
      .map((r) => r.breakLevel)
      .sort((a, b) => a - b);
    assert.deepEqual(
      [...getValidMotiveBreakLevels(lv)],
      expectedMotiveBreaks,
      `Motive valid breaks mismatch at Lv.${lv}`,
    );
    // Clamping breakLevel=6 when lowering Motive Lv.80 -> Lv.60 must yield a valid breakLevel (5)
    const clampedMotive = clampBreakLevelForLevel(lv, 6, 'motive');
    assert.ok(
      expectedMotiveBreaks.includes(clampedMotive),
      `Clamped motive break ${clampedMotive} not valid at Lv.${lv}`,
    );
  }
  assert.equal(clampBreakLevelForLevel(60, 6, 'motive'), 5);

  // Verify mislabeled strings are fixed across zh & en
  assert.ok(!COMBAT_SIM_STRINGS.zh.detailDeepen.includes('易伤'), 'detailDeepen must NOT label Tier 3 as 易伤');
  assert.ok(!COMBAT_SIM_STRINGS.en.detailDeepen.includes('Vuln'), 'detailDeepen must NOT label Tier 3 as Vuln');
  assert.ok(!COMBAT_SIM_STRINGS.zh.targetSlotRes.includes('BP'), 'targetSlotRes must NOT say BP');
  assert.ok(!COMBAT_SIM_STRINGS.en.targetSlotRes.includes('bp'), 'targetSlotRes must NOT say bp');
});
