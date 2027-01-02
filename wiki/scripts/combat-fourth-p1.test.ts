/**
 * Silver Palace Combat Simulator — Fourth Independent Review P1 Regression Suite (B01–B08)
 *
 * Covers every P1 acceptance criterion from Docs/CombatSimulatorFourthIndependentReview.md:
 * - B01: Real active-weapon AmmoDepot CDs (21/21 Depot 99 Ult 18s + dedicated skill CDs),
 *        Clock 2 HitStop CD slowdown, shared-depot sibling CD sync, Opcode 30018 on real & 0-base CDs.
 * - B02: Unified hit-resource settlement + resourceLedger, same-sequence decay across BOTH bleed & liquid,
 *        resourceSequenceScope ('per_task' vs 'per_cast'), SkillRecoverEnergyID fixed nodes (+ Tinsley missing warning),
 *        summon handoff (Cordelia 912 tick 1 vs ticks 2..18, off-field owner, dead teammate exclusion, cap/overflow),
 *        §6.3 bleed multiplier, kill drop (DeathBleedValue=10), and parry bleed (parryBleedAdd).
 * - B03: Affix bonus attacks (Opcode 30035) routed through target-side poise/stagger/counter/pursuit/resonance
 *        and resource settlement with recursion guard; Munin 1560 zero-value negative control.
 * - B04: Dead finite-HP target exclusion (lethal overkill preserved, TargetDied + kill_drop, skips subsequent
 *        hits/DoTs/poise/resonance/cross-target devour), lockOneHp=true control, and MC batch reset.
 * - B05: Corrupt negative BloodDamageElement (Bentham 752/754) flagged at compile time + runtime diagnostic
 *        warning (ATTACK_ELEMENT_DATA_ANOMALY) preserving normal damage & zeroing gauge; 5-case lookup helper.
 * - B06: Unified resonance bindings & scales from core.resonance + core.attacks, uniform scale rounding
 *        ('round4' vs 'raw'), BlackIron 4570 dual policy ('table_default' vs 'dot_override') & share roundtrip.
 * - B07: Single weak phase, attack extensions, refill room and per-break cap.
 * - B08: Parry break unified through commitEnemyPoiseHit (exact firstWeakWorldMs, zero NaN in MC firstBreak,
 *        ApplyStun/BeStunned/StunWeakSwitch affixes, per-hit parryStunAdd/parryBleedAdd), §4.4 dual-channel stun
 *        & additive-defender stagger, and equal-division stagger nodes (k/(N+1)) with Super Armor deferred queue
 *        and zero-decay reset.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BLACK_IRON_TICK_ROUTE_POLICY,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  EnemyPoiseWeakTracker,
  GATE_REJECTION,
  RESONANCE_OVERFLOW_POLICY,
  RESONANCE_SCALE_ROUNDING,
  RESOURCE_SEQUENCE_SCOPE,
  RNG_MODE,
  ResonanceLedgerManager,
  SIM_EVENT_KIND,
  SkillCooldownManager,
  TARGET_POLICY,
  buildPresetScenario,
  computeDualChannelStunAdd,
  computeIndependentStaggerAdd,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  resolveAttackLevelSeriesValue,
  runMonteCarloSimulation,
  runSimulation,
  settleDamage,
  type CombatScenario,
  type LoadedCombatPack,
  type ResonanceContributionSnapshot,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK: LoadedCombatPack = loadCombatPackFromDisk();

function makeBaseSolo(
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
    durationMs: 6000,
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
// B01: General Skill Cooldowns, Depot CDs, Clock 2 HitStop & Opcode 30018
// ============================================================================

test('B01: Real Depot CDs (Ult 18s & dedicated skill CDs), Clock 2 HitStop slowdown, sibling sync & Opcode 30018', () => {
  // 1. All 21 heroes have Depot 99 18s Ultimate CD + dedicated skill CDs exist
  let ultCdHeroCount = 0;
  let positiveCdCommands = 0;
  for (const shard of Object.values(PACK.chars)) {
    let hasUltCd = false;
    for (const cmd of shard.commands) {
      if ((cmd.cooldownSec ?? 0) > 0) positiveCdCommands += 1;
      if (cmd.cdSource === 'depot_ultimate_99') {
        assert.equal(cmd.cooldownSec, 18);
        assert.equal(cmd.cdDepotId, 99);
        hasUltCd = true;
      }
    }
    if (hasUltCd) ultCdHeroCount += 1;
  }
  assert.equal(ultCdHeroCount, 21, 'All 21 heroes must compile Depot 99 18s Ult CD');
  assert.ok(positiveCdCommands >= 28, `Expected >= 28 positive-CD commands, got ${positiveCdCommands}`);

  // 2. End-to-end Lorin E (10062002, Depot 10062002 = 10.0s CD): cast -> reject during CD -> accept after expiry
  const lorinCd = makeBaseSolo('1006', '10062002', {}, {
    durationMs: 13_000,
    commands: [
      { id: 'e1', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'e2_blocked', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 5000 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'e3_ready', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 10_200 }, contactPolicy: CONTACT_POLICY.Whiff },
    ],
  });
  const lorinRes = runSimulation(lorinCd, PACK, { collectTrace: true });
  assert.equal(lorinRes.commandOutcomes['e1']?.status, 'accepted');
  assert.equal(lorinRes.commandOutcomes['e2_blocked']?.status, 'rejected');
  assert.equal(lorinRes.commandOutcomes['e2_blocked']?.reasonCode, GATE_REJECTION.CooldownActive);
  assert.equal(lorinRes.commandOutcomes['e3_ready']?.status, 'accepted');
  const cdEv = lorinRes.events.find((e) => e.kind === SIM_EVENT_KIND.CooldownStart && e.skillId === '10062002');
  assert.ok(cdEv && (cdEv.detail ?? '').includes('cd=10s') && (cdEv.detail ?? '').includes('depot_skill_cd'));

  // 3. Clock 2 HitStop slowdown extends real-world CD expiration
  // With Whiff (no HitStop), Lorin E cast at 0ms (frame 1 = 16.67ms) finishes 10s CD right after 10017ms.
  // With FirstValidFrame (HitStop slows Clock 2), at 10050ms the CD is STILL active!
  const lorinWhiffEdge = runSimulation(
    makeBaseSolo('1006', '10062002', {}, {
      durationMs: 11_000,
      commands: [
        { id: 'e1', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'e2', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 10_050 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    }),
    PACK,
  );
  const lorinHitStopEdge = runSimulation(
    makeBaseSolo('1006', '10062002', {}, {
      durationMs: 11_000,
      commands: [
        { id: 'e1', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'e2', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 10_050 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.equal(lorinWhiffEdge.commandOutcomes['e2']?.status, 'accepted', 'Without HitStop, 10s CD expires by 10050ms');
  assert.ok(lorinHitStopEdge.metrics.totalActorTimeLostToHitStopMs > 50, 'Lorin E hit should apply > 50ms self HitStop');
  assert.equal(
    lorinHitStopEdge.commandOutcomes['e2']?.reasonCode,
    GATE_REJECTION.CooldownActive,
    'Clock 2 HitStop must delay CD expiration past 10050ms',
  );

  // 4. Shared Depot CD sync between sibling skills sharing Depot 999 (Gratia 15022011 -> 15022012)
  const gratiaSync = runSimulation(
    makeBaseSolo('1502', '15022011', { initialTags: [15021051] }, {
      durationMs: 12_000,
      commands: [
        { id: 'g1', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'g2_sib', characterId: '1502', skillId: '15022012', anchor: { type: 'world', timeMs: 5000 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    }),
    PACK,
  );
  assert.equal(gratiaSync.commandOutcomes['g1']?.status, 'accepted');
  assert.equal(gratiaSync.commandOutcomes['g2_sib']?.status, 'rejected');
  assert.equal(gratiaSync.commandOutcomes['g2_sib']?.reasonCode, GATE_REJECTION.CooldownActive);

  // 5. Opcode 30018: rate reduction on real 18s Ult CD AND flat modifier on 0-base CD
  const mgr = new SkillCooldownManager();
  mgr.addCooldownModifier('SkillType_Ultimate', 1, -0.5);
  assert.equal(mgr.resolveEffectiveCooldown('10013001', 'SkillType_Ultimate', 18), 9);
  mgr.addCooldownModifier('10011011', 0, 2.5);
  assert.equal(mgr.hasCooldownModifier('10011011', 'SkillType_BaseAttack'), true);
  assert.equal(mgr.resolveEffectiveCooldown('10011011', 'SkillType_BaseAttack', 0), 2.5);
});

// ============================================================================
// B02: Unified Hit Resource Settlement, Sequence Decay, Summons & Fixed Nodes
// ============================================================================

test('B02: Unified resourceLedger, cleave sequence decay, per_task vs per_cast, fixed nodes, summon handoff, kill drop & parry bleed', () => {
  // 1. Same-sequence cleave decay: 2 targets hit by ONE attack sequence -> ONLY target #1 grants bleed & liquid
  const soloOne = runSimulation(
    makeBaseSolo('1001', '10011011', {}, { durationMs: 1200 }),
    PACK,
    { collectTrace: true },
  );
  const cleaveTwo = runSimulation(
    makeBaseSolo('1001', '10011011', {}, {
      durationMs: 1200,
      extraTargets: [{ targetId: 't2', defenseOverride: 1000 }],
      commands: [
        {
          id: 'c0',
          characterId: '1001',
          skillId: '10011011',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
          targetPolicy: TARGET_POLICY.AoeAll,
        },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(cleaveTwo.metrics.totalHits, 2);
  assert.equal(
    cleaveTwo.energyByActor?.['1001'],
    soloOne.energyByActor?.['1001'],
    'Same-sequence 2nd target hit must decay bleed energy to 0',
  );
  assert.equal(
    cleaveTwo.permanentLiquidByActor?.['1001'],
    soloOne.permanentLiquidByActor?.['1001'],
    'Same-sequence 2nd target hit must decay permanentLiquid identically to bleed energy',
  );

  // 2. Munin 10014002 6-shot strafe: per_task (default: 6 independent shots) vs per_cast (decays after shot 1)
  const strafeBase = buildPresetScenario('munin-strafe-10014002', PACK);
  const strafePerTask = runSimulation(
    { ...strafeBase, resourceSequenceScope: RESOURCE_SEQUENCE_SCOPE.PerTask },
    PACK,
    { collectTrace: true },
  );
  const strafePerCast = runSimulation(
    { ...strafeBase, resourceSequenceScope: RESOURCE_SEQUENCE_SCOPE.PerCast },
    PACK,
    { collectTrace: true },
  );
  assert.equal(strafePerTask.energyByActor?.['1001'], 87);
  assert.equal(strafePerTask.permanentLiquidByActor?.['1001'], 90);
  assert.equal(strafePerCast.energyByActor?.['1001'], 14.5);
  assert.equal(strafePerCast.permanentLiquidByActor?.['1001'], 15);

  // 3. SkillRecoverEnergyID fixed recovery nodes: Firtho 10031001 (+5 fixed + 5.3 hit = 10.3) & Tinsley 15093001 missing warning
  const firthoRes = runSimulation(
    makeBaseSolo('1003', '10031001', {}, { durationMs: 1500 }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(firthoRes.energyByActor?.['1003'], 10.3);
  assert.ok(
    firthoRes.resourceLedger?.some(
      (e) => e.source === 'skill_recover_node' && e.appliedAmount === 5 && e.recipientId === '1003',
    ),
    'resourceLedger must record skill_recover_node +5 for Firtho 10031001',
  );

  const tinsleyRes = runSimulation(
    makeBaseSolo('1509', '15093001', { initialPermanentLiquid: 120 }, { durationMs: 2500 }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(tinsleyRes.status, 'ok');
  assert.ok(
    tinsleyRes.issues.some((i) => i.code === 'SKILL_RECOVER_ENERGY_MISSING' && i.message.includes('150901')),
    'Tinsley 15093001 must emit SKILL_RECOVER_ENERGY_MISSING naming missing ID 150901',
  );

  // 4. Summon resource handoff: Cordelia_Saw (912) tick 1 grants +0.2587 liquid / +0.368 bleed; ticks 2..18 decay to 0!
  const cordeliaBase = buildPresetScenario('m4a-cordelia-1011', PACK);
  const cordeliaRes = runSimulation(cordeliaBase, PACK, { collectTrace: true });
  const sawLiquidEntries = (cordeliaRes.resourceLedger ?? []).filter(
    (e) => e.source === 'summon_hit' && e.pool === 'permanent_liquid' && e.attackId === 912 && e.appliedAmount > 0,
  );
  const sawBleedEntries = (cordeliaRes.resourceLedger ?? []).filter(
    (e) => e.source === 'summon_hit' && e.pool === 'reactor_personal' && e.attackId === 912 && e.appliedAmount > 0,
  );
  assert.equal(sawLiquidEntries.length, 1, 'Cordelia_Saw 912 must grant liquid ONLY on tick 1 (ticks 2..18 decay to 0)');
  assert.equal(sawLiquidEntries[0]!.appliedAmount, 0.2587);
  assert.equal(sawBleedEntries.length, 1, 'Cordelia_Saw 912 must grant bleed energy ONLY on tick 1');
  assert.equal(sawBleedEntries[0]!.appliedAmount, 0.368);

  // 5. Off-field owner summon handoff (80% off-field liquid rate on despawn 913 after switching at 8500ms) & cap/overflow accounting
  const cordeliaOffField = runSimulation(
    {
      ...cordeliaBase,
      roster: [
        cordeliaBase.roster[0]!,
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          disableDefaultAffixes: true,
        },
      ],
      switchCommands: [{ timeMs: 8500, toCharacterId: '1001', force: true }],
    },
    PACK,
    { collectTrace: true },
  );
  const onField913Liq = (cordeliaRes.resourceLedger ?? []).find(
    (e) => e.source === 'summon_hit' && e.pool === 'permanent_liquid' && e.attackId === 913 && e.recipientId === '1011',
  );
  const offFieldOwner913Liq = (cordeliaOffField.resourceLedger ?? []).find(
    (e) => e.source === 'summon_hit' && e.pool === 'permanent_liquid' && e.attackId === 913 && e.recipientId === '1011',
  );
  const teammate913Liq = (cordeliaOffField.resourceLedger ?? []).find(
    (e) => e.source === 'summon_hit' && e.pool === 'permanent_liquid' && e.attackId === 913 && e.recipientId === '1001',
  );
  assert.ok(onField913Liq && offFieldOwner913Liq && teammate913Liq, 'Summon despawn 913 must credit off-field owner 1011 (100%) and teammate 1001 (50%)');
  assert.equal(offFieldOwner913Liq!.appliedAmount, onField913Liq!.rawAmount, 'Summon owner receives 100% even while off-field');
  assert.equal(
    teammate913Liq!.appliedAmount,
    Math.trunc((Math.round(onField913Liq!.rawAmount * 10_000) * 5000) / 10_000) / 10_000,
    `Teammate must receive 50% shared factor (fixed-point trunc4) per §6.2 (raw=${onField913Liq!.rawAmount}, got=${teammate913Liq!.appliedAmount})`,
  );

  // Cap & overflow ledger check
  const capRes = runSimulation(
    makeBaseSolo('1003', '10031001', { initialReactorEnergy: 98 }, { durationMs: 1500 }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(capRes.energyByActor?.['1003'], 100);
  const cappedNode = (capRes.resourceLedger ?? []).find(
    (e) => e.source === 'skill_recover_node' && e.overflowAmount > 0,
  );
  assert.ok(cappedNode && cappedNode.appliedAmount === 2 && cappedNode.overflowAmount === 3);

  // 6. §6.3 bleed multiplier: TargetTypeCoeff has floor 1 (0.5 -> clamped to 1), K=2 doubles bleed; plus ATK_Bleed_Add_Rate (+50%)
  const bleedFloorRes = runSimulation(
    makeBaseSolo(
      '1001',
      '10011011',
      { extraRatesBp: { ATK_Bleed_Add_Rate: 5000 } },
      {
        durationMs: 1500,
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
          bleedTypeCoeff: 0.5, // Guide §6.3: floor 1
        },
      },
    ),
    PACK,
  );
  assert.equal(bleedFloorRes.energyByActor?.['1001'], 2.75, 'bleedTypeCoeff < 1 clamps to 1 per Guide §6.3');
  const bleedDoubleRes = runSimulation(
    makeBaseSolo(
      '1001',
      '10011011',
      { extraRatesBp: { ATK_Bleed_Add_Rate: 5000 } },
      {
        durationMs: 1500,
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
          bleedTypeCoeff: 2,
        },
      },
    ),
    PACK,
  );
  assert.equal(bleedDoubleRes.energyByActor?.['1001'], 5.5001, 'bleedTypeCoeff=2 + ATK_Bleed_Add_Rate=50% yields exact 5.5001 per §6.3 trunc4');

  const killDropRes = runSimulation(
    makeBaseSolo('1001', '10011011', {}, {
      durationMs: 1500,
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        elementResOverride: 0,
        maxHp: 1,
        lockOneHp: false,
      },
    }),
    PACK,
    { collectTrace: true },
  );
  assert.ok(
    (killDropRes.resourceLedger ?? []).some((e) => e.source === 'kill_drop' && e.appliedAmount === 10),
    'Killing enemy 30001 must credit DeathBleedValue=10 via kill_drop',
  );
  assert.equal(killDropRes.energyByActor?.['1001'], 11.8334);
});

// ============================================================================
// B03: Affix Bonus Attack (30035) Target-Side Settlement & Recursion Guard
// ============================================================================

test('B03: Affix 30035 bonus attacks enter poise/stagger/counter/resonance/resources + recursion guard & 1560 control', () => {
  // 1. Cynthia m4c-cynthia-1505 (abnormalThreshold=1400, maxStun=2400):
  // Bonus 918/916 add Silver gauge & stun (916 adds 226 stun -> pushes totalStunAdded >= 2490 > 2400 -> breaks!)
  const cynBase = buildPresetScenario('m4c-cynthia-1505', PACK);
  const cynRes = runSimulation(
    {
      ...cynBase,
      enemy: { ...cynBase.enemy, abnormalThreshold: 1400, maxStunOverride: 2400 },
    },
    PACK,
    { collectTrace: true },
  );
  const bonusHits = cynRes.damageLedger.filter((d) => d.source === 'bonus_30035');
  assert.ok(bonusHits.some((d) => d.attackId === 918), 'Must settle C6 bonus 918');
  assert.ok(bonusHits.some((d) => d.attackId === 916), 'Must settle bonus 916');
  assert.ok(cynRes.enemyState.poise.weakEnterCount >= 1, 'Bonus 916 stun must push enemy over maxStun=2400');
  assert.ok(cynRes.resonance.totalProcs >= 3, `Bonus 918/916 Silver gauge must reach 3rd proc (got ${cynRes.resonance.totalProcs})`);
  assert.ok(
    (cynRes.resourceLedger ?? []).some(
      (e) => e.source === 'bonus_30035_hit' && e.attackId === 916 && e.pool === 'permanent_liquid' && e.rawAmount === 1.6684,
    ),
    'Bonus 916 must enter unified resource ledger for hitLiquid (raw=1.6684)',
  );
  assert.ok(
    (cynRes.resourceLedger ?? []).some(
      (e) => e.source === 'bonus_30035_hit' && e.attackId === 916 && e.pool === 'reactor_personal' && e.appliedAmount === 12.8,
    ),
    'Bonus 916 must credit reactor energy (12.8) via unified resource ledger',
  );

  // 2. Negative control: Munin 1560 (0 stun, 0 element gauge) must add 0 stun & 0 gauge
  const atk1560 = PACK.core.attacks['1560']!;
  assert.equal(atk1560.stunHit ?? 0, 0);
  assert.equal(atk1560.stunAilments ?? 0, 0);
  assert.equal(atk1560.elementByLevel?.length ?? 0, 0);

  // 3. Recursion guard: synthetic self-retriggering 30035 on DealDamage must terminate cleanly without guardAbort
  const clonedPack: LoadedCombatPack = {
    ...PACK,
    affixIr: {
      ...PACK.affixIr,
      affixes: {
        ...PACK.affixIr.affixes,
        '999035': ['99903501'],
      },
      atoms: {
        ...PACK.affixIr.atoms,
        '99903501': {
          t: [[1, 0], null, null, null, null, 'Default', [10001, 6]],
          b: [{ cond: [1], beh: [[1, 0], [3, 0], 916, 1, [30035, 4]] }],
        },
      },
    },
  };
  const recRes = runSimulation(
    makeBaseSolo('1001', '10011011', { affixIds: ['999035'] }, { durationMs: 1200 }),
    clonedPack,
    { collectTrace: true },
  );
  assert.equal(recRes.status, 'ok', 'Recursion guard must bound self-retriggering 30035 without guard_aborted');
  const recBonuses = recRes.damageLedger.filter((d) => d.source === 'bonus_30035');
  assert.equal(recBonuses.length, 1, 'Active bonus key guard must stop same-attack 916 infinite loop at depth 1');
});

// ============================================================================
// B04: Dead Finite-HP Target Exclusion, Overkill & lockOneHp=true Control
// ============================================================================

test('B04: Finite-HP dead target exclusion, overkill preservation, devour skip, lockOneHp=true control & MC reset', () => {
  // 1. Single target maxHp=1, lockOneHp=false: only lethal hit 1 settles (overkill preserved), subsequent hits/break/procs skipped
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const deadSc: CombatScenario = {
    ...base,
    enemy: {
      ...base.enemy,
      maxHp: 1,
      lockOneHp: false,
      maxStunOverride: 40,
      abnormalThreshold: 40,
    },
  };
  const deadRes = runSimulation(deadSc, PACK, { collectTrace: true });
  assert.equal(deadRes.metrics.totalHits, 1, 'Corpse must not receive hits 2..4');
  assert.equal(deadRes.metrics.totalPopupDamage, 54, 'Lethal hit must preserve full popup (overkill)');
  assert.equal(deadRes.damageLedger[0]!.breakdown.actualHpLoss, 1);
  assert.ok(deadRes.damageLedger[0]!.breakdown.overkillDamage > 50);
  assert.equal(deadRes.enemyState.poise.weakEnterCount, 0, 'Lethal hit must not break dead target');
  assert.equal(deadRes.resonance.totalProcs, 0, 'Dead target must not trigger resonance');
  assert.ok(deadRes.events.some((e) => e.kind === SIM_EVENT_KIND.TargetDied));

  // 2. Control: lockOneHp=true stays alive and takes all 4 direct hits + break + Gravity resonance procs
  const aliveRes = runSimulation(
    { ...deadSc, enemy: { ...deadSc.enemy, lockOneHp: true } },
    PACK,
    { collectTrace: true },
  );
  assert.equal(aliveRes.damageLedger.filter((d) => d.source === 'direct').length, 4);
  assert.ok(aliveRes.resonance.totalProcs >= 1, 'lockOneHp=true control must continue triggering resonance');
  assert.ok(aliveRes.enemyState.poise.weakEnterCount >= 1);
  assert.equal(aliveRes.events.some((e) => e.kind === SIM_EVENT_KIND.TargetDied), false);

  // 3. Multi-target Gravity devour skips dead target (§3.4)
  const mgr = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner);
  mgr.registerTarget('t_dead', 1000);
  mgr.registerTarget('t_alive', 1000);
  const snap: ResonanceContributionSnapshot = {
    actorId: '1001',
    attackerLevel: 80,
    atk: 2000,
    dmgAddRatio: 0,
    deepenAddRatio: 0,
    elemPenRatio: 0,
    resPenRatio: 0,
    finalDmgAddRatio: 0,
    resCritRateBp: 0,
    resCritAmpBp: 0,
  };
  mgr.injectGauge({ targetId: 't_dead', element: 'Gravity', gain: 600, combatSec: 0, worldSec: 0, snapshot: snap });
  mgr.markTargetDead('t_dead');
  // Further gauge injection on dead target is ignored
  assert.equal(
    mgr.injectGauge({ targetId: 't_dead', element: 'Gravity', gain: 1000, combatSec: 0.1, worldSec: 0.1, snapshot: snap }).length,
    0,
  );
  // Triggering Gravity on t_alive must NOT devour anything from t_dead
  const procs = mgr.injectGauge({ targetId: 't_alive', element: 'Gravity', gain: 1000, combatSec: 0.2, worldSec: 0.2, snapshot: snap });
  assert.equal(procs.length, 1);
  assert.equal(procs[0]!.proc.devouredGauge, 0, 'Cross-target devour must skip dead target');

  // 4. MC batch reset restores dead target cleanly on every sample (non-crit 54 or crit 80 on lethal hit 1, never 4 hits!)
  const mc = runMonteCarloSimulation(
    { ...deadSc, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
    PACK,
    10,
  );
  assert.ok(mc.minDamage === 54 || mc.minDamage === 80);
  assert.ok(mc.maxDamage <= 80, `Every MC sample must terminate at lethal hit 1 (<=80), got ${mc.maxDamage}`);
});

// ============================================================================
// B05: Corrupt Source Data Anomaly Diagnostic & 5-Case Lookup Classifier
// ============================================================================

test('B05: Bentham 752/754 corrupt BloodDamageElement diagnostic warning & 5-case series lookup classifier', () => {
  // 1. Unit test all 5+ lookup cases in resolveAttackLevelSeriesValue
  // (a) Legitimate zero attacks (1299, 1302, 1560, 5213)
  for (const id of ['1299', '1302', '1560', '5213']) {
    const atk = PACK.core.attacks[id]!;
    const r = resolveAttackLevelSeriesValue(atk.elementByLevel, 6, 'elementByLevel', atk.dataAnomalies);
    assert.equal(r.status, 'legitimate_zero', `Attack ${id} must be legitimate_zero`);
    assert.equal(r.value, 0);
  }
  // (b) Single-value constant series
  const single = resolveAttackLevelSeriesValue([3.9], 10, 'scaleByLevel');
  assert.equal(single.status, 'single_constant');
  assert.equal(single.value, 3.9);
  // (c) Corrupt negative / non-finite anomaly (752, 754 + direct raw vectors)
  for (const id of ['752', '754']) {
    const atk = PACK.core.attacks[id]!;
    const r = resolveAttackLevelSeriesValue(atk.elementByLevel, 6, 'elementByLevel', atk.dataAnomalies);
    assert.equal(r.status, 'corrupt_negative', `Attack ${id} must classify as corrupt_negative`);
    assert.equal(r.value, 0);
  }
  assert.equal(resolveAttackLevelSeriesValue([-2.99e63], 1, 'elementByLevel').status, 'corrupt_negative');
  assert.equal(resolveAttackLevelSeriesValue([Number.NaN], 1, 'elementByLevel').status, 'non_finite');
  // (d) Missing high level -> missing_level_clamped
  const clamped = resolveAttackLevelSeriesValue([10, 20, 30], 8, 'elementByLevel');
  assert.equal(clamped.status, 'missing_level_clamped');
  assert.equal(clamped.value, 30);
  // (e) Out-of-bounds low / invalid level
  assert.equal(resolveAttackLevelSeriesValue([10, 20], 0, 'elementByLevel').status, 'out_of_bounds');
  assert.equal(resolveAttackLevelSeriesValue([10, 20], -3, 'elementByLevel').status, 'out_of_bounds');

  // 2. Live Bentham 10086101 (attack 752, requires initialTag 302) emits ATTACK_ELEMENT_DATA_ANOMALY warning, keeps normal damage, gauge stays 0
  const benthamSc = makeBaseSolo('1008', '10086101', { initialTags: [302] }, { durationMs: 2000 });
  assert.equal(runSimulation(benthamSc, PACK).commandOutcomes[benthamSc.commands[0]!.id]?.reasonCode,
    'REJ_6_POSTURE_OR_DEFUSE_GATE');
  const benthamRes = runSimulation({ ...benthamSc,
    commands: benthamSc.commands.map(cmd => ({ ...cmd, preDefuse: true })),
  }, PACK, { collectTrace: true });
  assert.equal(benthamRes.status, 'ok');
  assert.equal(benthamRes.events.some((e) => e.kind === SIM_EVENT_KIND.GuardTriggered), false);
  assert.ok(benthamRes.metrics.totalPopupDamage > 0, 'Normal damage on 752 must remain intact');
  const anomWarn = benthamRes.issues.find((i) => i.code === 'ATTACK_ELEMENT_DATA_ANOMALY');
  assert.ok(anomWarn, 'Must emit ATTACK_ELEMENT_DATA_ANOMALY warning');
  assert.ok(anomWarn.message.includes('Character 1008'));
  assert.ok(anomWarn.message.includes('skill 10086101'));
  assert.ok(anomWarn.message.includes('attack 752'));
  assert.ok(anomWarn.message.includes('BloodDamageElement'));
  const iceGauge = benthamRes.resonance.remainingGauges[0]?.gauges['Ice']?.current ?? 0;
  assert.equal(iceGauge, 0, 'Corrupt 752 must accumulate 0 Ice gauge');

  // Normal Bentham attack (10081011) must NOT be fabricated or emit anomaly warnings
  const benthamNa1 = runSimulation(makeBaseSolo('1008', '10081011', {}, { durationMs: 1200 }), PACK);
  assert.equal(benthamNa1.issues.some((i) => i.code === 'ATTACK_ELEMENT_DATA_ANOMALY'), false);
  assert.ok((benthamNa1.resonance.remainingGauges[0]?.gauges['Ice']?.current ?? 0) > 0);
});

// ============================================================================
// B06: Unified Resonance Source of Truth, Uniform Rounding & BlackIron 4570
// ============================================================================

test('B06: Resonance single source of truth, uniform round4 vs raw, BlackIron 4570 dual policy & share roundtrip', async () => {
  // 1. Bindings & scales flow directly from core.resonance + core.attacks
  const customAttacks = {
    ...PACK.core.attacks,
    '4554': { ...PACK.core.attacks['4554']!, scaleByLevel: [1.23456] },
  };
  const mgrRound = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner, {
    elements: PACK.core.resonance!.elements,
    attacks: customAttacks,
    scaleRounding: RESONANCE_SCALE_ROUNDING.Round4,
  });
  const mgrRaw = new ResonanceLedgerManager(RESONANCE_OVERFLOW_POLICY.TriggerOwner, {
    elements: PACK.core.resonance!.elements,
    attacks: customAttacks,
    scaleRounding: RESONANCE_SCALE_ROUNDING.Raw,
  });
  const snap: ResonanceContributionSnapshot = {
    actorId: '1008',
    attackerLevel: 80,
    atk: 10000,
    dmgAddRatio: 0,
    deepenAddRatio: 0,
    elemPenRatio: 0,
    resPenRatio: 0,
    finalDmgAddRatio: 0,
    resCritRateBp: 0,
    resCritAmpBp: 0,
  };
  mgrRound.registerTarget('t1', 100);
  mgrRaw.registerTarget('t1', 100);
  const pRound = mgrRound.injectGauge({ targetId: 't1', element: 'Ice', gain: 100, combatSec: 0, worldSec: 0, snapshot: snap });
  const pRaw = mgrRaw.injectGauge({ targetId: 't1', element: 'Ice', gain: 100, combatSec: 0, worldSec: 0, snapshot: snap });
  const sRound = [...pRound[0]!.immediateStrikes];
  const sRaw = [...pRaw[0]!.immediateStrikes];
  mgrRound.tickClock1(10, (st) => sRound.push(st));
  mgrRaw.tickClock1(10, (st) => sRaw.push(st));
  assert.ok(sRound.length > 0 && sRaw.length > 0);
  assert.equal(sRound[0]!.baseScale, 1.2346, 'round4 must round 1.23456 -> 1.2346');
  assert.equal(sRaw[0]!.baseScale, 1.23456, 'raw must preserve exact 1.23456');

  // 2. Live Morgane BlackIron 4570: round4 (6242) vs raw (6243) at ATK=10000
  const morganeBase = buildPresetScenario('m4a-morgane-1507', PACK);
  const mkMorganeBi = (
    policy: CombatScenario['blackIronTickRoutePolicy'],
    rounding: CombatScenario['resonanceScaleRounding'],
    initialPersonalShield = 0,
    resonanceResOverride = 0,
    finalDmgAddBp = 0,
  ): CombatScenario => ({
    ...morganeBase,
    durationMs: 12_000,
    blackIronTickRoutePolicy: policy,
    resonanceScaleRounding: rounding,
    roster: [
      {
        ...morganeBase.roster[0]!,
        disableDefaultAffixes: true,
        panelOverrides: { ATK: 10_000 },
        ...(finalDmgAddBp ? { extraRatesBp: { ATK_FinalDamage_Add_Rate: finalDmgAddBp } } : {}),
      },
    ],
    enemy: {
      ...morganeBase.enemy,
      abnormalThreshold: 100,
      elementResOverride: 0,
      resonanceResOverride,
      initialPersonalShield,
    },
    commands: [morganeBase.commands[0]!],
  });

  const biRound4 = runSimulation(mkMorganeBi(BLACK_IRON_TICK_ROUTE_POLICY.TableDefault, RESONANCE_SCALE_ROUNDING.Round4), PACK, { collectTrace: true });
  const biRaw = runSimulation(mkMorganeBi(BLACK_IRON_TICK_ROUTE_POLICY.TableDefault, RESONANCE_SCALE_ROUNDING.Raw), PACK, { collectTrace: true });
  const tick4570Round = biRound4.damageLedger.find((d) => d.attackId === 4570)!;
  const tick4570Raw = biRaw.damageLedger.find((d) => d.attackId === 4570)!;
  assert.equal(tick4570Round.breakdown.route, DAMAGE_ROUTE.ResonanceInstant);
  assert.equal(tick4570Round.breakdown.baseScale, 0.6242);
  assert.equal(tick4570Round.breakdown.popupDamage, 6242);
  assert.equal(tick4570Raw.breakdown.baseScale, 0.62421);
  assert.equal(tick4570Raw.breakdown.popupDamage, 6243);

  // 3. Shield + ResRES + FinalDMG route discriminator for 4570: table_default (363) vs dot_override (293)
  const mkShield = () => ({
    maxHp: 100_000,
    currentHp: 100_000,
    lockOneHp: false,
    teamShields: [],
    personalShields: [{ id: 's1', isTeamShield: false, remaining: 400 }],
  });
  const discBase = {
    attackerLevel: 80,
    sourceValue: 1200,
    baseScale: 0.6242,
    baseFlat: 0,
    targetDef: 1000,
    targetElemRes: 0,
    targetResRes: 0.5,
    finalDmgAdd: 0.2,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  } as const;
  const asTableDefault = settleDamage({ ...discBase, route: DAMAGE_ROUTE.ResonanceInstant, targetSurvival: mkShield() });
  const asDotOverride = settleDamage({ ...discBase, route: DAMAGE_ROUTE.ResonanceDot, targetSurvival: mkShield() });
  assert.equal(asTableDefault.popupDamage, 315);
  assert.equal(asDotOverride.popupDamage, 162);

  // Also verify live dot_override routes 4570 through ResonanceDot
  const biDotLive = runSimulation(mkMorganeBi(BLACK_IRON_TICK_ROUTE_POLICY.DotOverride, RESONANCE_SCALE_ROUNDING.Round4), PACK, { collectTrace: true });
  const tick4570Dot = biDotLive.damageLedger.find((d) => d.attackId === 4570)!;
  assert.equal(tick4570Dot.breakdown.route, DAMAGE_ROUTE.ResonanceDot);

  // 4. Share codec roundtrip preserves P1 scenario policies
  const shareSc: CombatScenario = {
    ...mkMorganeBi(BLACK_IRON_TICK_ROUTE_POLICY.DotOverride, RESONANCE_SCALE_ROUNDING.Raw),
    resourceSequenceScope: RESOURCE_SEQUENCE_SCOPE.PerCast,
  };
  const hash = await encodeScenarioToShareHash(shareSc);
  const dec = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.scenario.blackIronTickRoutePolicy, BLACK_IRON_TICK_ROUTE_POLICY.DotOverride);
    assert.equal(dec.scenario.resonanceScaleRounding, RESONANCE_SCALE_ROUNDING.Raw);
    assert.equal(dec.scenario.resourceSequenceScope, RESOURCE_SEQUENCE_SCOPE.PerCast);
  }
});

// ============================================================================
// B07: Default duration + actual attack extensions
// ============================================================================

test('B07: Munin strafe extends weakness by actual gauge refill until the Clock 1 exit', async () => {
  const strafe = buildPresetScenario('munin-strafe-10014002', PACK);
  const defRes = runSimulation({ ...strafe, durationMs: 3100 }, PACK, { collectTrace: true });
  const poise = defRes.enemyState.poise;
  assert.equal(poise.poisePhase, 'stun');
  assert.equal(poise.enableWeakExtension, true);
  assert.equal(poise.weakExtensionBudgetMs, 5000);
  assert.equal(poise.weakExtensionUsedMs, 1258.519);
  assert.equal(poise.weakRemainingMs, 11000 - 2200 + poise.weakExtensionUsedMs);
  const hits = defRes.events.filter(e => e.kind === SIM_EVENT_KIND.EnemyWeakExtend);
  assert.deepEqual(hits.map(e => e.attackId), [1620, 1620, 1620]);
  const full = runSimulation({ ...strafe, durationMs: 18000 }, PACK, { collectTrace: true });
  const exit = full.events.find(e => e.kind === SIM_EVENT_KIND.EnemyWeakExit)!;
  const duration = exit.combatMs - full.events.find(e => e.kind === SIM_EVENT_KIND.EnemyWeakEnter)!.combatMs;
  assert.ok(Math.abs(duration - 11000 - poise.weakExtensionUsedMs) < 1000 / strafe.fps);

  // R = 0.1, so after 100 ms only 90 ms fit under M - 1.
  const config = { ...PACK.enemies['30001']!.stunConfig!, maxStun: 1100, stunTimeMs: 500 };
  const partial = new EnemyPoiseWeakTracker(config, true);
  partial.tickClock1(0.1);
  assert.equal(partial.onHit(0, 0, 0, 800).weakExtendedMs, 90);
  assert.equal(partial.onHit(0, 0, 0, 800).weakExtendedMs, 0);
  partial.tickClock1(1);
  assert.equal(partial.onHit(0, 0, 0, 800).weakExtendedMs, 410);
  assert.equal(partial.tickClock1(10.4).exitedWeak, true);
  assert.equal(partial.onHit(1100, 0, 0, 800).enteredWeak, true);
  assert.equal(partial.currentExtensionMs, 0);
  partial.tickClock1(1);
  assert.equal(partial.onHit(0, 0, 0, 800).weakExtendedMs, 500);
  assert.equal(new EnemyPoiseWeakTracker().weakExtensionBudgetMs, 1000);
  const dummy = runSimulation({
    ...strafe,
    durationMs: 3100,
    enemy: { ...strafe.enemy, enemyId: 'custom_dummy', maxStunOverride: 1350 },
  }, PACK, { collectTrace: false });
  assert.equal(dummy.enemyState.poise.stunTimeMs, 1000);
  assert.equal(dummy.enemyState.poise.weakExtensionUsedMs, 1000);
  const zero = new EnemyPoiseWeakTracker({ ...config, stunTimeMs: 0 }, true);
  zero.tickClock1(1);
  assert.equal(zero.onHit(0, 0, 0, 800).weakExtendedMs, 0);
  assert.equal(zero.tickClock1(10).exitedWeak, true);

  const tracker = new EnemyPoiseWeakTracker(PACK.enemies['30001']!.stunConfig, false, {
    enableWeakExtension: true,
    weakExtensionBudgetMs: 1000,
  });
  assert.equal(tracker.onHit(700, 650, 0, 0, 100).enteredWeak, true);
  assert.equal(tracker.stunValue, 1350);
  // Immediately after break, S = M = 1350 -> room = M - 1 - S = -1 -> blocked by cap!
  const blockedCap = tracker.onHit(10, 10, 0, 500, 116);
  assert.equal(blockedCap.weakExtendedMs, 0);
  assert.equal(tracker.getSnapshot().weakExtendBlockedByCapCount, 1);
  tracker.tickClock1(2.0);
  assert.equal(tracker.getSnapshot().weakRemainingMs, 9000);
  const ext1 = tracker.onHit(10, 10, 0, 800, 2116);
  assert.equal(ext1.weakExtendedMs, 800);
  // Request 500ms more -> budget remaining is 200ms -> clamped to 200ms!
  const ext2 = tracker.onHit(10, 10, 0, 500, 2132);
  assert.equal(ext2.weakExtendedMs, 200);
  // Next request -> budget exhausted -> blocked by budget! (ext2 clamped + blockedBudget = 2 budget-cap events)
  const blockedBudget = tracker.onHit(10, 10, 0, 500, 2150);
  assert.equal(blockedBudget.weakExtendedMs, 0);
  assert.equal(tracker.getSnapshot().weakExtendBlockedByBudgetCount, 2);

  // Legacy chain flag must not add a second phase.
  const chainSc = makeBaseSolo(
    '1006',
    '10061011',
    {
      talentNodes: PACK.chars['1006']!.talentAttrNodes!.map((n) => n.nodeId),
    },
    {
      durationMs: 18_000,
      enemy: {
        enemyId: '30001',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        elementResOverride: 0,
        maxStunOverride: 30,
        stunTimeMsOverride: 2000,
        chainStaticWeaken: true,
        staticWeakenDurationMsOverride: 4000,
      },
    },
  );
  const mid = runSimulation({ ...chainSc, durationMs: 3500 }, PACK, { collectTrace: true });
  assert.equal(mid.enemyState.poise.poisePhase, 'stun');
  assert.equal(mid.enemyState.poise.chainStaticWeaken, false);
  assert.ok((mid.targetSummaries[0]!.finalBreakDefLoss ?? 1) > 1.0);
  const postExit = runSimulation({ ...chainSc, durationMs: 8000 }, PACK, { collectTrace: true });
  assert.equal(postExit.enemyState.poise.isWeak, false);
  assert.equal(postExit.enemyState.poise.poisePhase, 'normal');
  assert.equal(postExit.targetSummaries[0]!.finalBreakDefLoss, 1.0);
  assert.equal(postExit.targetSummaries[0]!.finalStunAccumRate, 1.0);

  // 4. Share roundtrip for B07 enemy options
  const hash = await encodeScenarioToShareHash({
    ...chainSc,
    enemy: { ...chainSc.enemy, enableWeakExtension: true, weakExtensionBudgetMs: 1200 },
  });
  const dec = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.scenario.enemy.enableWeakExtension, true);
    assert.equal(dec.scenario.enemy.weakExtensionBudgetMs, 1200);
    assert.equal(dec.scenario.enemy.chainStaticWeaken, true);
    assert.equal(dec.scenario.enemy.staticWeakenDurationMsOverride, 4000);
  }
});

// ============================================================================
// B08: Parry Break Unified Path, §4.4 Dual-Channel Stun & Equal-Division Nodes
// ============================================================================

test('B08: Parry break firstWeakWorldMs & affixes, per-hit parry data, §4.4 dual-channel stun & equal-division stagger nodes', async () => {
  // 1. Rex m3c-boss-rex-clash (7100103 hit 3686: parryStunAdd=0.5, parryBleedAdd=0.5) with maxStunOverride=0.5
  const rexBase = buildPresetScenario('m3c-boss-rex-clash', PACK);
  const rexBreakSc: CombatScenario = {
    ...rexBase,
    enemy: { ...rexBase.enemy, maxStunOverride: 0.5 },
  };
  const rexBreakRes = runSimulation(rexBreakSc, PACK, { collectTrace: true });
  assert.equal(rexBreakRes.enemyState.poise.weakEnterCount, 1);
  assert.equal(rexBreakRes.enemyState.poise.firstWeakWorldMs, 866.667, 'Parry break must record exact firstWeakWorldMs');
  assert.ok(
    rexBreakRes.events.some((e) => e.kind === SIM_EVENT_KIND.EnemyWeakEnter && (e.detail ?? '').includes('parry_clash_break')),
  );
  assert.ok(
    (rexBreakRes.resourceLedger ?? []).some((e) => e.source === 'parry_bleed' && e.appliedAmount === 0.5),
    'Parry on 3686 must credit parryBleedAdd=0.5',
  );
  // MC batch firstBreak stats must have zero NaN!
  const rexMc = runMonteCarloSimulation(
    { ...rexBreakSc, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.ForcedNonCrit },
    PACK,
    5,
  );
  assert.ok(rexMc.firstBreak && !Number.isNaN(rexMc.firstBreak.medianMs) && rexMc.firstBreak.medianMs === 866.667);

  // 2. Verify ApplyStun / BeStunned / StunWeakSwitch affix hooks fire on parry break!
  const syntheticAffixPack: LoadedCombatPack = {
    ...PACK,
    affixIr: {
      ...PACK.affixIr,
      affixes: {
        ...PACK.affixIr.affixes,
        '998001': ['99800101', '99800102', '99800103'],
      },
      atoms: {
        ...PACK.affixIr.atoms,
        '99800101': { t: [[1, 0], [10016, 1]], b: [{ cond: [1], beh: [] }] },
        '99800102': { t: [null, [10046, 1]], b: [{ cond: [1], beh: [] }] },
        '99800103': { t: [null, [10044, 1]], b: [{ cond: [1], beh: [] }] },
      },
    },
  };
  const rexAffixRes = runSimulation(
    {
      ...rexBreakSc,
      roster: [{ ...rexBreakSc.roster[0]!, affixIds: ['998001'] }],
    },
    syntheticAffixPack,
    { collectTrace: true },
  );
  const triggeredAtoms = new Set(
    rexAffixRes.events
      .filter((e) => e.kind === SIM_EVENT_KIND.AffixTriggered)
      .map((e) => e.detail?.match(/atom=(\d+)/)?.[1]),
  );
  assert.ok(triggeredAtoms.has('99800101'), 'ApplyStun must fire on parry break');
  assert.ok(triggeredAtoms.has('99800102'), 'BeStunned must fire on parry break');
  assert.ok(triggeredAtoms.has('99800103'), 'StunWeakSwitch must fire on parry break');

  // 3. Per-hit parry data check on Rex 7100101 hit 0 (bgid 3685: parryStunAdd=0, parryBleedAdd=1.2)
  const rex7100101 = runSimulation(
    {
      ...rexBreakSc,
      enemyScript: [{ id: 'rex_101', skillTagId: 7100101, startWorldMs: 0 }],
      commands: [rexBreakSc.commands[0]!], // parry only, no punish
    },
    PACK,
    { collectTrace: true },
  );
  assert.equal(rex7100101.enemyState.poise.currentStun, 0, '7100101 hit 0 (3685) has parryStunAdd=0 and must NOT inherit move-level 0.5');
  assert.ok(
    (rex7100101.resourceLedger ?? []).some((e) => e.source === 'parry_bleed' && e.appliedAmount === 1.2),
    '7100101 hit 0 (3685) must credit per-hit parryBleedAdd=1.2',
  );

  // 4. §4.4 dual-channel stun & additive-defender stagger formulas
  const both = computeDualChannelStunAdd({
    baseStunHit: 100,
    baseStunAilments: 60,
    parryStunAdd: 10,
    attackerStunAddBp: 2500,
    defenderStunSubBp: 500,
    channelMode: 'both',
  });
  // mult = 1 + 0.25 - 0.05 = 1.2 -> hit = 100*1.2+10 = 130, ail = 60*1.2+10 = 82, total = 212
  assert.equal(both.hitAdd, 130);
  assert.equal(both.ailmentsAdd, 82);
  assert.equal(both.totalAdd, 212);
  assert.equal(
    computeDualChannelStunAdd({ baseStunHit: 100, baseStunAilments: 60, channelMode: 'hit_only' }).totalAdd,
    100,
  );
  assert.equal(
    computeDualChannelStunAdd({ baseStunHit: 100, baseStunAilments: 60, channelMode: 'ailments_only' }).totalAdd,
    60,
  );
  assert.equal(
    computeDualChannelStunAdd({ baseStunHit: 100, baseStunAilments: 60, channelMode: 'none' }).totalAdd,
    0,
  );
  assert.equal(
    computeDualChannelStunAdd({ baseStunHit: 100, baseStunAilments: 60, isStunLocked: true }).totalAdd,
    0,
  );
  // Stagger defender modifier is ADDITIVE: 100 * (1 + 0.2 + 0.15) = 135
  assert.equal(computeIndependentStaggerAdd(100, 2000, 1500), 135);

  // 5. Equal-division stagger nodes (30001: maxStun=1350, N=2 -> thresholds 450 and 900)
  const nodeTracker = new EnemyPoiseWeakTracker(PACK.enemies['30001']!.stunConfig);
  assert.equal(nodeTracker.staggerTriggerCount, 2);
  // Single heavy hit crossing BOTH 450 and 900 emits [1, 2]
  const multiNode = nodeTracker.onHit(500, 500, 0, 0, 100, false);
  assert.deepEqual(multiNode.triggeredStaggerNodes, [1, 2]);
  // Decay stun completely back to 0 -> resets stagger nodes so 1 & 2 can trigger again!
  nodeTracker.tickRecovery(30);
  assert.equal(nodeTracker.stunValue, 0);
  assert.equal(nodeTracker.getSnapshot().nextStaggerNodeIndex, 1);

  // Super Armor defers crossed nodes into queue and flushes upon SA exit
  const saHit = nodeTracker.onHit(250, 250, 0, 0, 200, true); // stun=500 >= 450 under SA
  assert.deepEqual(saHit.triggeredStaggerNodes, []);
  assert.deepEqual(saHit.queuedStaggerNodes, [1]);
  assert.equal(nodeTracker.hasPendingStaggerNodes, true);
  const flushed: number[] = [];
  const flushedCount = nodeTracker.flushDeferredStaggerNodes(false, flushed);
  assert.equal(flushedCount, 1);
  assert.deepEqual(flushed, [1]);
  assert.equal(nodeTracker.getSnapshot().deferredStaggerTriggers, 1);

  // Share roundtrip for B08 enemy options
  const b08Sc = makeBaseSolo('1001', '10011011', {}, {
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      stunChannelMode: 'hit_only',
      staggerTriggerCountOverride: 3,
      stunSubRateBpOverride: 1500,
      bleedTypeCoeff: 0.75,
    },
  });
  const hash = await encodeScenarioToShareHash(b08Sc);
  const dec = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.scenario.enemy.stunChannelMode, 'hit_only');
    assert.equal(dec.scenario.enemy.staggerTriggerCountOverride, 3);
    assert.equal(dec.scenario.enemy.stunSubRateBpOverride, 1500);
    assert.equal(dec.scenario.enemy.bleedTypeCoeff, 0.75);
  }
});
