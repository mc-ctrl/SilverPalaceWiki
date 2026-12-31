/**
 * Silver Palace Combat Simulator — Fourth Independent Review P2 Regression Suite (C01–C03)
 *
 * Covers every P2 acceptance criterion from Docs/CombatSimulatorFourthIndependentReview.md:
 * - C01: Target dynamic DEF AttributeGraph across all 3 enemy damage paths (direct/bonus, resonance, Buff DoT),
 *        independent regressions for % DEF reduction (30532 DEF_Multi -1500 -> defZone 0.5405), flat DEF reduction
 *        & 0-floor clamp, Ignore DEF (ATK_IgnoreTargetDefence) + stacking with DEF reduction, vulnerability
 *        (10205 DEF_Damage_Sub_Rate -600 -> tier2 1.06), expiry restore & MC batch reset, plus explicit diagnostic
 *        warnings BUFF_PREREQUISITE_UNMET and TARGET_BUFF_MODIFIER_UNSUPPORTED.
 * - C02: Enemy 1 (Werewolf) missing base-attribute row explicitly marked as 'fallback_estimate' (atk/defense/
 *        maxStun/abnormalThreshold/resonanceRes) with fallbackReasons + ENEMY_STAT_FALLBACK_ESTIMATE warning,
 *        keeping real inherent/resistance fields as 'shard'; partial/full overrides clear fallback cleanly;
 *        real enemies (30001, 71001) report zero fallback estimates.
 * - C03: Strict 7-route whitelist & AbnElement_Dot_Damage -> DAMAGE_ROUTE.ResonanceDot (rejecting unknown routes
 *        with RangeError instead of falling back to Normal), native Dot_Damage vs AbnElement_Dot_Damage end-to-end
 *        Buff DoT settlement, manifest.audit provenance separation (9 unresolvedAttacks incl. zero-value 5213,
 *        zeroVectorElidedCount, anomalousAttacks, routeCounts, enemyFallbackShards), real affix trigger -> condition
 *        -> before/after -> final bill matrix (30035 bonus attack, 30029 direct energy recovery unconditional &
 *        conditional, 10005 WasHit & 10007 Parry, plus runtime UNIMPLEMENTED_AFFIX_OPCODE), and an all-21-character
 *        minimal runnable verification matrix (legal precondition -> contact -> source -> route -> exact popup).
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  KNOWN_DAMAGE_ROUTE_ALIASES,
  RESOURCE_POLICY,
  RNG_MODE,
  buildPresetScenario,
  isKnownDamageRoute,
  normalizeDamageRoute,
  runMonteCarloSimulation,
  runSimulation,
  type CombatScenario,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK: LoadedCombatPack = loadCombatPackFromDisk();

function makeSoloScenario(
  charId: string,
  skillId: string,
  memberOverrides?: Partial<CombatScenario['roster'][number]>,
  scenarioOverrides?: Partial<CombatScenario>,
): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261231,
    durationMs: 4000,
    roster: [
      {
        characterId: charId,
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2000, MAXHP: 20_000, DEF: 1000 },
        disableDefaultAffixes: true,
        ...memberOverrides,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
      resonanceResOverride: 0,
      normalDmgRedOverride: 0,
      abnormalThreshold: 100_000,
    },
    commands: [
      {
        id: 'c0',
        characterId: charId,
        skillId,
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
    ...scenarioOverrides,
  };
}

// ============================================================================
// C01: Dynamic Target DEF, Independent Factor Regressions & Target Buff Audits
// ============================================================================

test('C01: Target dynamic DEF (% / flat / clamp / Ignore DEF / expiry / DoT / MC) & prerequisite/unsupported diagnostics', () => {
  // 1. Baseline (DEF=1000, no buff) -> defZone=0.5, tier2=1, popup=293 (2000 * 0.2926 * 0.5 = 292.6)
  const baseRes = runSimulation(makeSoloScenario('1001', '10011011'), PACK, { collectTrace: true });
  const baseHit = baseRes.damageLedger.find((h) => h.attackId === 1568)!;
  assert.ok(baseHit, 'Baseline Munin 1568 hit must settle');
  assert.equal(baseHit.breakdown.defZone, 0.5);
  assert.equal(baseHit.breakdown.tier2Mult, 1);
  assert.equal(baseHit.breakdown.popupDamage, 293);
  assert.equal(baseRes.issues.length, 0);

  // 2. Real % DEF reduction Buff 30532 (DEF_Multi=-1500, reliedOn=[3049]):
  // Without 3049 -> DEF 1000->850 (defZone=0.5405, popup=317) + BUFF_PREREQUISITE_UNMET warning
  const defRedUnmet = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      initialBuffs: [{ targetId: 'enemy:30001', sourceId: '1001', buffId: 30532, level: 1, stacks: 1 }],
    }),
    PACK,
    { collectTrace: true },
  );
  const defRedHit = defRedUnmet.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(defRedHit.breakdown.defZone, 0.5405);
  assert.equal(defRedHit.breakdown.tier2Mult, 1);
  assert.equal(defRedHit.breakdown.popupDamage, 317);
  assert.ok(
    defRedUnmet.issues.some((w) => w.code === 'BUFF_PREREQUISITE_UNMET' && w.message.includes('30532')),
    '30532 without prerequisite 3049 must emit BUFF_PREREQUISITE_UNMET',
  );

  // With prerequisite 3049 active first -> identical defZone=0.5405, popup=317, zero BUFF_PREREQUISITE_UNMET!
  const defRedMet = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      initialBuffs: [
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 3049, level: 1, stacks: 1 },
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 30532, level: 1, stacks: 1 },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  const defRedMetHit = defRedMet.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(defRedMetHit.breakdown.defZone, 0.5405);
  assert.equal(defRedMetHit.breakdown.popupDamage, 317);
  assert.equal(
    defRedMet.issues.some((w) => w.code === 'BUFF_PREREQUISITE_UNMET'),
    false,
    '30532 with prerequisite 3049 active must not warn',
  );

  // 3. Real vulnerability Buff 10205 (DEF_Damage_Sub_Rate=-600): independent from DEF!
  const vulnRes = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      initialBuffs: [{ targetId: 'enemy:30001', sourceId: '1001', buffId: 10205, level: 1, stacks: 1 }],
    }),
    PACK,
    { collectTrace: true },
  );
  const vulnHit = vulnRes.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(vulnHit.breakdown.defZone, 0.5);
  assert.equal(vulnHit.breakdown.tier2Mult, 1.06);
  assert.equal(vulnHit.breakdown.popupDamage, 311);
  assert.equal(vulnRes.issues.length, 0);

  // 4. Independent Ignore DEF (50%) vs stacked Ignore DEF (50%) + % DEF reduction (-15%):
  // Ignore DEF alone: effDef = 1000 * 0.5 = 500 -> defZone = trunc4(1000 / 1500) = 0.6666 (popup = ceil(2000*0.2926*0.6666)=391)
  const ignoreOnly = runSimulation(
    makeSoloScenario('1001', '10011011', { extraRatesBp: { ATK_IgnoreTargetDefence: 5000 } }),
    PACK,
    { collectTrace: true },
  );
  const ignoreHit = ignoreOnly.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(ignoreHit.breakdown.defZone, 0.6666);
  assert.equal(ignoreHit.breakdown.popupDamage, 391);

  // Combined DEF_Multi -15% (DEF=850) + Ignore DEF 50% -> effDef = 425 -> defZone = trunc4(1000 / 1425) = 0.7017
  const stackedDefIgnore = runSimulation(
    makeSoloScenario('1001', '10011011', { extraRatesBp: { ATK_IgnoreTargetDefence: 5000 } }, {
      initialBuffs: [
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 3049, level: 1, stacks: 1 },
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 30532, level: 1, stacks: 1 },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  const stackedHit = stackedDefIgnore.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(stackedHit.breakdown.defZone, 0.7017);
  assert.ok(stackedHit.breakdown.popupDamage > ignoreHit.breakdown.popupDamage);

  // 5. Flat DEF reduction, 0-floor clamp, expiry restore, and live Buff DoT DEF reading
  const tmplAtk = PACK.core.attacks['1568']!;
  const tmplBuff = PACK.core.buffs['3049001']!;
  const syntheticPack: LoadedCombatPack = {
    ...PACK,
    core: {
      ...PACK.core,
      attacks: {
        ...PACK.core.attacks,
        '999801': {
          ...tmplAtk,
          id: 999801,
          route: 'Normal',
          skillType: 'SkillType_BaseAttack',
          element: 'Fire',
          subType: 'Default',
          sourceAttr: 'Causer_ATK',
          scaleByLevel: [0.5],
          flatByLevel: [],
          elementByLevel: [],
        },
      },
      buffs: {
        ...PACK.core.buffs,
        // Flat -150 DEF expiring after 800ms
        '999501001': {
          ...tmplBuff,
          id: 999501001,
          buffId: 999501,
          level: 1,
          durationMs: 800,
          intervalMs: 0,
          immediate: false,
          modifiers: [{ attr: 'DEF_Add', value: '-150' }],
        },
        // Extreme -135% DEF -> raw -350 must clamp safely to DEF=0 (defZone=1.0)
        '999502001': {
          ...tmplBuff,
          id: 999502001,
          buffId: 999502,
          level: 1,
          durationMs: 5000,
          intervalMs: 0,
          immediate: false,
          modifiers: [{ attr: 'DEF_Multi', value: '-13500' }],
        },
        // Buff DoT ticking at 500ms & 1000ms using live enemy DEF
        '999503001': {
          ...tmplBuff,
          id: 999503001,
          buffId: 999503,
          level: 1,
          durationMs: 1500,
          intervalMs: 500,
          immediate: false,
          dotDamageId: 999801,
          modifiers: [],
        },
      },
    },
  };

  // Flat DEF -150 active on hit 1 (t=0 -> ~200ms) then expired at 800ms before hit 2 (t=2500ms -> ~2700ms)
  const flatAndExpire = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      durationMs: 3600,
      initialBuffs: [{ targetId: 'enemy:30001', sourceId: '1001', buffId: 999501, level: 1, stacks: 1 }],
      commands: [
        { id: 'h1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'h2', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 2500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    syntheticPack,
    { collectTrace: true },
  );
  const h1568 = flatAndExpire.damageLedger.filter((h) => h.attackId === 1568);
  assert.equal(h1568.length, 2);
  assert.equal(h1568[0]!.breakdown.defZone, 0.5405, 'Flat DEF -150 must lower DEF 1000->850 (defZone=0.5405)');
  assert.equal(h1568[0]!.breakdown.popupDamage, 317);
  assert.equal(h1568[1]!.breakdown.defZone, 0.5, 'After flat DEF buff expires at 800ms, enemy DEF must restore to 1000');
  assert.equal(h1568[1]!.breakdown.popupDamage, 293);

  // Extreme negative DEF clamps to 0 -> defZone = 1.0
  const clampRes = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      initialBuffs: [{ targetId: 'enemy:30001', sourceId: '1001', buffId: 999502, level: 1, stacks: 1 }],
    }),
    syntheticPack,
    { collectTrace: true },
  );
  const clampHit = clampRes.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(clampHit.breakdown.defZone, 1.0, 'Negative effective enemy DEF must clamp to 0 (defZone=1.0)');
  assert.equal(clampHit.breakdown.popupDamage, 586);

  // Buff DoT path reads live enemy DEF (tick 1 at 500ms while 999501 active -> defZone 0.5405; tick 2 at 1000ms after expiry -> defZone 0.5)
  const dotDefRes = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      durationMs: 1600,
      commands: [],
      initialBuffs: [
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 999501, level: 1, stacks: 1 },
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 999503, level: 1, stacks: 1 },
      ],
    }),
    syntheticPack,
    { collectTrace: true },
  );
  const dotTicks = dotDefRes.damageLedger.filter((h) => h.attackId === 999801);
  assert.ok(dotTicks.length >= 2, `Expected >=2 Buff DoT ticks, got ${dotTicks.length}`);
  assert.equal(dotTicks[0]!.breakdown.defZone, 0.5405, 'Buff DoT tick while DEF debuff active must see DEF=850');
  assert.equal(dotTicks[1]!.breakdown.defZone, 0.5, 'Buff DoT tick after DEF debuff expiry must see restored DEF=1000');

  // MC batch reset: running Monte Carlo with 30532 & 0% crit must give identical 317 every iteration (zero DEF leak!)
  const mcDef = runMonteCarloSimulation(
    makeSoloScenario(
      '1001',
      '10011011',
      { extraRatesBp: { ATK_CriticalChance: -500 } },
      {
        rngMode: RNG_MODE.MonteCarlo1000,
        initialBuffs: [
          { targetId: 'enemy:30001', sourceId: '1001', buffId: 3049, level: 1, stacks: 1 },
          { targetId: 'enemy:30001', sourceId: '1001', buffId: 30532, level: 1, stacks: 1 },
        ],
      },
    ),
    PACK,
    8,
  );
  assert.equal(mcDef.minDamage, mcDef.maxDamage, 'MC batch must reset enemy DEF graph cleanly every iteration');
  assert.equal(mcDef.minDamage, defRedMet.metrics.totalPopupDamage);

  // 6. Unsupported enemy-target buff modifier warning (e.g., player ATK_Damage_Add_Rate buff 733001 applied to enemy)
  const unsupRes = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      initialBuffs: [{ targetId: 'enemy:30001', sourceId: '1001', buffId: 733001, level: 1, stacks: 1 }],
    }),
    PACK,
    { collectTrace: true },
  );
  assert.ok(
    unsupRes.issues.some((w) => w.code === 'TARGET_BUFF_MODIFIER_UNSUPPORTED' && w.message.includes('ATK_Damage_Add_Rate')),
    'Unsupported enemy-target buff modifier must emit TARGET_BUFF_MODIFIER_UNSUPPORTED',
  );
  const unsupHit = unsupRes.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(unsupHit.breakdown.popupDamage, 293, 'Unsupported enemy-target buff modifier must not alter damage');
});

// ============================================================================
// C02: Werewolf (Enemy 1) Missing Base-Table Fallback Provenance & UI Contract
// ============================================================================

test('C02: Werewolf (Enemy 1) fallback_estimate provenance, override clearing & real-enemy control', () => {
  // 1. Shard-level provenance on Enemy 1 vs real enemies (30001, 71001)
  const e1 = PACK.enemies['1']!;
  assert.deepEqual(
    Object.keys(e1.fallbackFields ?? {}).sort(),
    ['abnormalThreshold', 'atk', 'defense', 'maxHp', 'maxStun', 'resonanceRes'],
  );
  assert.equal(PACK.enemies['30001']!.fallbackFields, undefined);
  assert.equal(PACK.enemies['71001']!.fallbackFields, undefined);

  // 2. Enemy 1 default level_growth Lv.80: 5 active fallback fields + maxHp='dummy' + stunTimeMs/normalDmgRed/elemRes='shard'
  const wolfDefault = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      enemy: { enemyId: '1', scenarioKey: 'default', level: 80, statMode: 'level_growth' },
    }),
    PACK,
    { collectTrace: true },
  );
  const eff = wolfDefault.enemyEffectiveStats!;
  assert.ok(eff, 'wolfDefault.enemyEffectiveStats must be populated');
  assert.equal(eff.maxHpSource, 'dummy');
  assert.equal(eff.atkSource, 'fallback_estimate');
  assert.equal(eff.defenseSource, 'fallback_estimate');
  assert.equal(eff.maxStunSource, 'fallback_estimate');
  assert.equal(eff.abnormalThresholdSource, 'fallback_estimate');
  assert.equal(eff.resonanceResSource, 'fallback_estimate');
  assert.equal(eff.stunTimeMsSource, 'shard');
  assert.equal(eff.normalDmgRedSource, 'shard');
  assert.equal(eff.elementResistances['Fire']?.source, 'shard');
  assert.deepEqual(
    Object.keys(eff.fallbackReasons ?? {}).sort(),
    ['abnormalThreshold', 'atk', 'defense', 'maxStun', 'resonanceRes'],
  );
  assert.ok(
    wolfDefault.issues.some((w) => w.code === 'ENEMY_STAT_FALLBACK_ESTIMATE'),
    'Enemy 1 without overrides must emit ENEMY_STAT_FALLBACK_ESTIMATE',
  );

  // 3. Partial override flips overridden fields to 'override' and removes them from fallbackReasons
  const wolfPartial = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      enemy: {
        enemyId: '1',
        scenarioKey: 'default',
        level: 80,
        statMode: 'level_growth',
        defenseOverride: 500,
        maxStunOverride: 6000,
      },
    }),
    PACK,
    { collectTrace: true },
  );
  const partialEff = wolfPartial.enemyEffectiveStats!;
  assert.equal(partialEff.defenseSource, 'override');
  assert.equal(partialEff.maxStunSource, 'override');
  assert.deepEqual(
    Object.keys(partialEff.fallbackReasons ?? {}).sort(),
    ['abnormalThreshold', 'atk', 'resonanceRes'],
  );
  assert.ok(wolfPartial.issues.some((w) => w.code === 'ENEMY_STAT_FALLBACK_ESTIMATE'));

  // 4. Overriding all 5 fallback fields clears fallbackReasons and ENEMY_STAT_FALLBACK_ESTIMATE
  const wolfFullOverride = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      enemy: {
        enemyId: '1',
        scenarioKey: 'default',
        level: 80,
        statMode: 'level_growth',
        atkOverride: 300,
        defenseOverride: 500,
        maxStunOverride: 6000,
        abnormalThreshold: 2000,
        resonanceResOverride: 0.2,
      },
    }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(wolfFullOverride.enemyEffectiveStats!.fallbackReasons, undefined);
  assert.equal(
    wolfFullOverride.issues.some((w) => w.code === 'ENEMY_STAT_FALLBACK_ESTIMATE'),
    false,
    'Overriding every fallback field must clear ENEMY_STAT_FALLBACK_ESTIMATE',
  );

  // 5. Real enemy 71001 in level_growth reports real growth/shard sources and zero fallback warning
  const rexReal = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      enemy: { enemyId: '71001', scenarioKey: 'default', level: 80, statMode: 'level_growth' },
    }),
    PACK,
    { collectTrace: true },
  );
  const rexEff = rexReal.enemyEffectiveStats!;
  assert.equal(rexEff.defenseSource, 'growth');
  assert.equal(rexEff.maxStunSource, 'shard');
  assert.equal(rexEff.fallbackReasons, undefined);
  assert.equal(rexReal.issues.some((w) => w.code === 'ENEMY_STAT_FALLBACK_ESTIMATE'), false);
});

// ============================================================================
// C03-1: Strict 7-Route Whitelist, Native Dot Routes & Manifest Audit
// ============================================================================

test('C03-1: Strict 7-route normalization (AbnElement_Dot_Damage / Dot_Damage), runtime DoT routes & manifest audit', () => {
  // 1. All 7 raw DamageCalType strings map deterministically without silent Normal fallback
  assert.equal(normalizeDamageRoute('Normal'), DAMAGE_ROUTE.Normal);
  assert.equal(normalizeDamageRoute('Pursue_Damage'), DAMAGE_ROUTE.Pursuit);
  assert.equal(normalizeDamageRoute('Dot_Damage'), DAMAGE_ROUTE.NormalDot);
  assert.equal(normalizeDamageRoute('Truth_Damage'), DAMAGE_ROUTE.TrueDamage);
  assert.equal(normalizeDamageRoute('AbnElement_Damage'), DAMAGE_ROUTE.ResonanceInstant);
  assert.equal(normalizeDamageRoute('AbnElement_Dot_Damage'), DAMAGE_ROUTE.ResonanceDot);
  assert.equal(normalizeDamageRoute('Heal'), DAMAGE_ROUTE.Heal);

  for (const alias of Object.keys(KNOWN_DAMAGE_ROUTE_ALIASES)) {
    assert.equal(isKnownDamageRoute(alias), true, `Known route alias ${alias} must pass isKnownDamageRoute`);
  }
  assert.equal(isKnownDamageRoute('Unknown_Route'), false);
  assert.equal(isKnownDamageRoute(''), false);
  assert.throws(() => normalizeDamageRoute('Unknown_Route'), RangeError);
  assert.throws(() => normalizeDamageRoute(''), RangeError);

  // 2. End-to-end runtime Buff DoT settlement for native Dot_Damage vs AbnElement_Dot_Damage
  // On the same target with elemRes=0 and resRes=0.5 (50%), NormalDot uses elemRes (mult=1.0)
  // while ResonanceDot uses resRes (mult=0.5) AND resonanceLevelCoeff (at Lv.80)!
  const tmplDotAtk = PACK.core.attacks['1568']!;
  const tmplDotBuff = PACK.core.buffs['3049001']!;
  const dotRoutePack: LoadedCombatPack = {
    ...PACK,
    core: {
      ...PACK.core,
      attacks: {
        ...PACK.core.attacks,
        '999811': {
          ...tmplDotAtk,
          id: 999811,
          route: 'Dot_Damage',
          skillType: 'None',
          element: 'Fire',
          subType: 'Default',
          sourceAttr: 'Causer_ATK',
          scaleByLevel: [1.0],
          flatByLevel: [],
          elementByLevel: [],
        },
        '999812': {
          ...tmplDotAtk,
          id: 999812,
          route: 'AbnElement_Dot_Damage',
          skillType: 'None',
          element: 'Fire',
          subType: 'Default',
          sourceAttr: 'Causer_ATK',
          scaleByLevel: [1.0],
          flatByLevel: [],
          elementByLevel: [],
        },
      },
      buffs: {
        ...PACK.core.buffs,
        '999611001': {
          ...tmplDotBuff,
          id: 999611001,
          buffId: 999611,
          level: 1,
          durationMs: 1200,
          intervalMs: 500,
          immediate: false,
          dotDamageId: 999811,
          modifiers: [],
        },
        '999612001': {
          ...tmplDotBuff,
          id: 999612001,
          buffId: 999612,
          level: 1,
          durationMs: 1200,
          intervalMs: 500,
          immediate: false,
          dotDamageId: 999812,
          modifiers: [],
        },
      },
    },
  };

  const dotRoutesRes = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      durationMs: 1000,
      commands: [],
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        elementResOverride: 0,
        resonanceResOverride: 0.5,
        normalDmgRedOverride: 0,
        abnormalThreshold: 100_000,
      },
      initialBuffs: [
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 999611, level: 1, stacks: 1 },
        { targetId: 'enemy:30001', sourceId: '1001', buffId: 999612, level: 1, stacks: 1 },
      ],
    }),
    dotRoutePack,
    { collectTrace: true },
  );
  const normalDotHit = dotRoutesRes.damageLedger.find((h) => h.attackId === 999811)!;
  const resDotHit = dotRoutesRes.damageLedger.find((h) => h.attackId === 999812)!;
  assert.ok(normalDotHit && resDotHit, 'Both native Dot_Damage and AbnElement_Dot_Damage DoT ticks must settle');
  assert.equal(normalDotHit.breakdown.route, DAMAGE_ROUTE.NormalDot);
  assert.equal(resDotHit.breakdown.route, DAMAGE_ROUTE.ResonanceDot);
  assert.equal(normalDotHit.breakdown.elemResMult, 1);
  assert.equal(normalDotHit.breakdown.resResMult, 1);
  assert.equal(
    resDotHit.breakdown.resResMult,
    0.75,
    'AbnElement_Dot_Damage must apply target resonanceRes=0.5 via M_res = 1 + roundHalfUp4((0 - 0.5)/2) = 0.75',
  );
  assert.notEqual(
    normalDotHit.breakdown.popupDamage,
    resDotHit.breakdown.popupDamage,
    'Dot_Damage and AbnElement_Dot_Damage must compute distinct route bills under resRes=0.5',
  );

  // 3. Manifest audit separates unresolvedAttacks (9), zeroVectorElidedCount, anomalousAttacks, routeCounts & enemyFallbackShards
  const audit = PACK.manifest.audit;
  assert.deepEqual(
    (audit.unresolvedAttacks ?? []).map((u) => u.attackId),
    [905, 906, 907, 1208, 1209, 2041, 4793, 4794, 5213],
  );
  const u5213 = (audit.unresolvedAttacks ?? []).find((u) => u.attackId === 5213)!;
  assert.equal(u5213.characterId, '1507');
  assert.equal(u5213.hasPositiveScale, false);
  assert.equal(u5213.hasPositiveFlat, false);
  assert.equal(u5213.hasPositiveElement, false);
  assert.ok((audit.zeroVectorElidedCount?.scaleByLevel ?? 0) > 0);
  assert.ok((audit.zeroVectorElidedCount?.flatByLevel ?? 0) > 0);
  assert.ok((audit.zeroVectorElidedCount?.elementByLevel ?? 0) > 0);
  assert.deepEqual(audit.anomalousAttacks, [752, 754]);
  assert.deepEqual(audit.missingDamageRefs, []);
  const routeSum = Object.values(audit.routeCounts ?? {}).reduce((a, b) => a + b, 0);
  assert.equal(routeSum, Object.keys(PACK.core.attacks).length);
  assert.deepEqual(audit.enemyFallbackShards, {
    '1': ['abnormalThreshold', 'atk', 'defense', 'maxHp', 'maxStun', 'resonanceRes'],
  });
});

// ============================================================================
// C03-2: Real Affix Trigger -> Condition -> Before/After -> Final Bill Matrix
// ============================================================================

test('C03-2: Real affix trigger->condition->before/after->bill matrix (30035, 30029, 10005 WasHit, 10007 Parry, unimpl)', () => {
  // (a) 30035 Bonus Attack: Cynthia C0 (515056 OFF) vs C6 (515056 ON) on m4c-cynthia-1505
  const cynBase = buildPresetScenario('m4c-cynthia-1505', PACK);
  const cynC0 = runSimulation(
    {
      ...cynBase,
      roster: cynBase.roster.map((m) => (m.characterId === '1505' ? { ...m, constellation: 0 } : m)),
    },
    PACK,
    { collectTrace: true },
  );
  const cynC6 = runSimulation(cynBase, PACK, { collectTrace: true });
  assert.equal(
    cynC0.damageLedger.filter((d) => d.source === 'bonus_30035' && d.attackId === 918).length,
    0,
    'Cynthia C0 (affix 515056 OFF) must not emit C6 bonus attack 918',
  );
  const cyn918 = cynC6.damageLedger.filter((d) => d.source === 'bonus_30035' && d.attackId === 918);
  assert.ok(cyn918.length >= 1, 'Cynthia C6 (affix 515056 ON + CynthiaDeBuffID active) must emit bonus attack 918');
  assert.ok(
    cynC6.metrics.totalPopupDamage > cynC0.metrics.totalPopupDamage,
    `Cynthia C6 bonus attack 918 must strictly increase final damage bill over C0 (${cynC6.metrics.totalPopupDamage} vs ${cynC0.metrics.totalPopupDamage})`,
  );

  // (b) 30029 Direct Energy Recovery:
  // (b1) Unconditional real affix 115 (10011 Ultimate -> ChargeUltimateDepot +50) OFF vs ON
  const ultOff = runSimulation(
    makeSoloScenario(
      '1001',
      '10013001',
      { initialPermanentLiquid: 120 },
      { durationMs: 3000, resourcePolicy: RESOURCE_POLICY.Strict },
    ),
    PACK,
    { collectTrace: true },
  );
  const ultOn = runSimulation(
    makeSoloScenario(
      '1001',
      '10013001',
      { initialPermanentLiquid: 120, affixIds: ['115'] },
      { durationMs: 3000, resourcePolicy: RESOURCE_POLICY.Strict },
    ),
    PACK,
    { collectTrace: true },
  );
  assert.equal(ultOff.commandOutcomes['c0']?.status, 'accepted');
  assert.equal(ultOn.commandOutcomes['c0']?.status, 'accepted');
  const enOff = ultOff.energyByActor?.['1001'] ?? 0;
  const enOn = ultOn.energyByActor?.['1001'] ?? 0;
  assert.ok(
    Math.abs(enOn - enOff - 50) < 0.001,
    `Affix 115 (30029) must recover exactly +50 reactor energy on Ult (off=${enOff}, on=${enOn})`,
  );
  assert.ok(
    (ultOn.resourceLedger ?? []).some((e) => e.source === 'affix_direct' && e.pool === 'reactor_personal' && e.appliedAmount === 50),
    'Affix 115 direct energy recovery must be recorded in resourceLedger as affix_direct (+50)',
  );

  // (b2) Conditional timer-gated real affix 3016 (ChainSkill sets 16s timer -> AbnElementTriggered recovers +10 energy):
  // Without ChainSkill (timer=0, condition FALSE) -> resonance grants +0 extra energy;
  // With ChainSkill (timer>0, condition TRUE) -> resonance grants exactly +10 extra energy vs control without 3016!
  const condFalseNo3016 = runSimulation(
    makeSoloScenario('1001', '10011011', {}, {
      durationMs: 2500,
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        elementResOverride: 0,
        resonanceResOverride: 0,
        normalDmgRedOverride: 0,
        abnormalThreshold: 1,
      },
    }),
    PACK,
    { collectTrace: true },
  );
  const condFalseWith3016 = runSimulation(
    makeSoloScenario('1001', '10011011', { affixIds: ['3016'] }, {
      durationMs: 2500,
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        elementResOverride: 0,
        resonanceResOverride: 0,
        normalDmgRedOverride: 0,
        abnormalThreshold: 1,
      },
    }),
    PACK,
    { collectTrace: true },
  );
  assert.ok(condFalseWith3016.resonance.totalProcs >= 1, 'Low abnormalThreshold=1 must trigger resonance');
  assert.equal(
    condFalseWith3016.energyByActor?.['1001'],
    condFalseNo3016.energyByActor?.['1001'],
    'Affix 3016 condition FALSE (no prior ChainSkill timer) must add +0 energy',
  );
  const makeCondTrue3016 = (with3016: boolean): CombatScenario =>
    makeSoloScenario(
      '1001',
      '10012012',
      {
        initialReactorEnergy: 100,
        initialTags: [1000],
        ...(with3016 ? { affixIds: ['3016'] } : {}),
      },
      {
        durationMs: 3500,
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
          resonanceResOverride: 0,
          normalDmgRedOverride: 0,
          abnormalThreshold: 500,
        },
        commands: [
          { id: 'cs', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        ],
      },
    );
  const condTrueOff = runSimulation(makeCondTrue3016(false), PACK, { collectTrace: true });
  const condTrueOn = runSimulation(makeCondTrue3016(true), PACK, { collectTrace: true });
  assert.equal(condTrueOn.commandOutcomes['cs']?.status, 'accepted');
  assert.equal(condTrueOn.resonance.totalProcs, 1, 'abnormalThreshold=500 should trigger exactly 1 resonance proc on ChainSkill');
  // 30162 executes 30009[@1, 12] & 30029[@1, 10] -> exact +22 reactor energy when timer > 0 & AbnElementType matches!
  const condTrueOffEn = condTrueOff.energyByActor?.['1001'] ?? 0;
  const condTrueOnEn = condTrueOn.energyByActor?.['1001'] ?? 0;
  assert.ok(
    Math.abs(condTrueOnEn - condTrueOffEn - 22) < 0.001,
    `Affix 3016 condition TRUE (ChainSkill -> Resonance) must add +22 energy (12+10) (off=${condTrueOffEn}, on=${condTrueOnEn})`,
  );
  assert.ok(
    (condTrueOn.resourceLedger ?? []).some((e) => e.source === 'affix_direct' && e.pool === 'reactor_personal' && e.appliedAmount === 12) &&
      (condTrueOn.resourceLedger ?? []).some((e) => e.source === 'affix_direct' && e.pool === 'reactor_personal' && e.appliedAmount === 10),
    'Affix 3016 condition TRUE must credit +12 (30009) and +10 (30029) via affix_direct in resourceLedger',
  );

  // (c) 10005 WasHit received-hit affix: real affix 7211 (WasHit -> Buff 733001 ATK_Damage_Add_Rate +1000 bp)
  // Enemy 3000101 starts at t=0 and hits Munin at F101 (~1683ms):
  // - Hit 1 at t=0ms (before enemy hit): tier2Mult=1.0, popup=293 (both OFF & ON)
  // - Hit 2 at t=2200ms (after enemy hit): OFF stays tier2Mult=1.0 / popup=293; ON gets Buff 733001 -> tier2Mult=1.1 / popup=322!
  const makeWasHitSc = (withAffix7211: boolean): CombatScenario =>
    makeSoloScenario(
      '1001',
      '10011011',
      withAffix7211 ? { affixIds: ['7211'] } : {},
      {
        durationMs: 3600,
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          atkOverride: 400,
          defenseOverride: 1000,
          elementResOverride: 0,
          resonanceResOverride: 0,
          normalDmgRedOverride: 0,
          abnormalThreshold: 100_000,
        },
        enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
        commands: [
          { id: 'before_hit', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'after_hit', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 2500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        ],
      },
    );
  const wasHitOff = runSimulation(makeWasHitSc(false), PACK, { collectTrace: true });
  const wasHitOn = runSimulation(makeWasHitSc(true), PACK, { collectTrace: true });
  assert.ok(wasHitOn.playerSurvival['1001']!.damageTakenRaw > 0, 'Enemy 3000101 must hit Munin to fire WasHit');
  const off1568 = wasHitOff.damageLedger.filter((h) => h.attackId === 1568);
  const on1568 = wasHitOn.damageLedger.filter((h) => h.attackId === 1568);
  assert.equal(off1568.length, 2);
  assert.equal(on1568.length, 2);
  assert.equal(on1568[0]!.breakdown.tier2Mult, 1, 'Before WasHit, 7211 must not have granted Buff 733001');
  assert.equal(on1568[0]!.breakdown.popupDamage, 293);
  assert.equal(off1568[1]!.breakdown.tier2Mult, 1, 'Control without 7211 stays at tier2Mult=1 after WasHit');
  assert.equal(off1568[1]!.breakdown.popupDamage, 293);
  assert.equal(on1568[1]!.breakdown.tier2Mult, 1.1, 'After WasHit, 7211 grants Buff 733001 (+10% Tier 2)');
  assert.equal(on1568[1]!.breakdown.popupDamage, 322);

  // (d) 10007 Parry affix: Gratia C4 (515024: Parry -> Buff 10207 -> +24% FinalDamage on BeforeDamage 11001)
  const makeParryC4 = (constellation: number): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261231,
    durationMs: 4200,
    roster: [
      {
        characterId: '1502',
        level: 80,
        breakLevel: 6,
        constellation,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2000, MAXHP: 20_000, DEF: 1000 },
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      atkOverride: 400,
      defenseOverride: 1000,
      elementResOverride: 0,
      resonanceResOverride: 0,
      normalDmgRedOverride: 0,
      abnormalThreshold: 100_000,
    },
    enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
    commands: [
      { id: 'parry', characterId: '1502', skillId: '15026005', anchor: { type: 'world', timeMs: 1500 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'punish', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 2800 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  });
  const parryC0 = runSimulation(makeParryC4(0), PACK, { collectTrace: true });
  const parryC4 = runSimulation(makeParryC4(4), PACK, { collectTrace: true });
  assert.equal(parryC4.playerSurvival['1502']!.defuses, 1);
  const pHitC0 = parryC0.damageLedger.find((h) => h.commandId === 'punish')!;
  const pHitC4 = parryC4.damageLedger.find((h) => h.commandId === 'punish')!;
  assert.ok(pHitC0 && pHitC4, 'Punish hit after Parry must settle for both C0 and C4');
  assert.equal(pHitC0.breakdown.finalMult, 1);
  assert.equal(pHitC4.breakdown.finalMult, 1.24, 'Gratia C4 515024 must grant +24% FinalDamage after Parry');
  assert.ok(pHitC4.breakdown.popupDamage > pHitC0.breakdown.popupDamage);

  // (e) Runtime UNIMPLEMENTED_AFFIX_OPCODE: explicit warning + conservative degradation (no silent mutation)
  const unimplPack: LoadedCombatPack = {
    ...PACK,
    affixIr: {
      ...PACK.affixIr,
      affixes: {
        ...PACK.affixIr.affixes,
        '999999': ['99999901'],
      },
      atoms: {
        ...PACK.affixIr.atoms,
        '99999901': {
          t: [[1, 0], null, null, null, null, 'Default', [10001, 6]],
          b: [{ cond: [1], beh: [[1, 0], [99999, 1]] }],
        },
      },
    },
  };
  const unimplRes = runSimulation(
    makeSoloScenario('1001', '10011011', { affixIds: ['999999'] }),
    unimplPack,
    { collectTrace: true },
  );
  assert.equal(unimplRes.status, 'ok');
  assert.ok(
    unimplRes.issues.some((w) => w.code === 'UNIMPLEMENTED_AFFIX_OPCODE' && w.message.includes('99999')),
    'Unimplemented runtime opcode must emit UNIMPLEMENTED_AFFIX_OPCODE',
  );
  const unimplHit = unimplRes.damageLedger.find((h) => h.attackId === 1568)!;
  assert.equal(unimplHit.breakdown.popupDamage, 293, 'Degraded unimplemented branch must leave damage untouched');
});

// ============================================================================
// C03-3: All 21 Characters Minimal Runnable Verification Matrix
// ============================================================================

test('C03-3: All 21 characters minimal runnable matrix (legal precondition -> contact -> source -> route -> exact bill)', () => {
  const expected21: ReadonlyArray<{
    readonly cid: string;
    readonly skillId: string;
    readonly attackId: number;
    readonly source: 'direct' | 'summon' | 'customizer';
    readonly route: string;
    readonly popupDamage: number;
  }> = [
    { cid: '1001', skillId: '10011011', attackId: 1568, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 293 },
    { cid: '1002', skillId: '10021011', attackId: 1309, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 399 },
    { cid: '1003', skillId: '10031011', attackId: 1088, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 207 },
    { cid: '1004', skillId: '10041011', attackId: 422, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 199 },
    { cid: '1005', skillId: '10051011', attackId: 1235, source: 'summon', route: DAMAGE_ROUTE.Normal, popupDamage: 191 },
    { cid: '1006', skillId: '10061011', attackId: 1412, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 107 },
    { cid: '1007', skillId: '10071011', attackId: 470, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 155 },
    { cid: '1008', skillId: '10081011', attackId: 687, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 145 },
    { cid: '1009', skillId: '10091011', attackId: 1369, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 340 },
    { cid: '1010', skillId: '10101011', attackId: 1898, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 111 },
    { cid: '1011', skillId: '10111011', attackId: 862, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 333 },
    { cid: '1013', skillId: '10131011', attackId: 1972, source: 'summon', route: DAMAGE_ROUTE.Normal, popupDamage: 255 },
    { cid: '1014', skillId: '1014101101', attackId: 1042, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 203 },
    { cid: '1016', skillId: '10161011', attackId: 1258, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 161 },
    { cid: '1501', skillId: '15011011', attackId: 535, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 363 },
    { cid: '1502', skillId: '15021011', attackId: 1150, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 330 },
    { cid: '1503', skillId: '15031011', attackId: 1679, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 103 },
    { cid: '1504', skillId: '15041011', attackId: 1780, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 232 },
    { cid: '1505', skillId: '15051011', attackId: 920, source: 'customizer', route: DAMAGE_ROUTE.Normal, popupDamage: 135 },
    { cid: '1507', skillId: '15071011', attackId: 1527, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 148 },
    { cid: '1509', skillId: '15091011', attackId: 2019, source: 'direct', route: DAMAGE_ROUTE.Normal, popupDamage: 431 },
  ];

  // Verify the matrix covers 100% of compiled characters in the pack
  const packCharIds = Object.keys(PACK.chars).sort((a, b) => Number(a) - Number(b));
  assert.deepEqual(
    expected21.map((x) => x.cid),
    packCharIds,
    'Minimal runnable verification matrix must cover all 21 compiled characters',
  );

  for (const row of expected21) {
    const sc = makeSoloScenario(
      row.cid,
      row.skillId,
      { disableDefaultAffixes: false },
      { durationMs: 3000, resourcePolicy: RESOURCE_POLICY.Strict },
    );
    const res = runSimulation(sc, PACK, { collectTrace: true });
    assert.equal(res.status, 'ok', `Char ${row.cid} (${row.skillId}) simulation failed`);
    assert.equal(
      res.commandOutcomes['c0']?.status,
      'accepted',
      `Char ${row.cid} (${row.skillId}) must be legally accepted under strict_training (got ${JSON.stringify(res.commandOutcomes['c0'])})`,
    );
    const first = res.damageLedger.find((h) => h.actorId === row.cid && h.attackId === row.attackId);
    assert.ok(
      first,
      `Char ${row.cid} (${row.skillId}) must settle expected attackId ${row.attackId} (got ${JSON.stringify(res.damageLedger.map((x) => [x.attackId, x.source]))})`,
    );
    assert.equal(first.source, row.source, `Char ${row.cid} hit source mismatch`);
    assert.equal(first.breakdown.route, row.route, `Char ${row.cid} hit route mismatch`);
    assert.equal(first.breakdown.defZone, 0.5, `Char ${row.cid} hit at DEF=1000 must have defZone=0.5`);
    assert.equal(
      first.breakdown.popupDamage,
      row.popupDamage,
      `Char ${row.cid} (${row.skillId}) popupDamage mismatch`,
    );
    assert.equal(
      first.breakdown.popupDamage,
      Math.ceil(first.breakdown.finalDamageRaw),
      `Char ${row.cid} popupDamage must match ceil(finalDamageRaw)`,
    );
  }
});
