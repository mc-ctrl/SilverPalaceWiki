import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DualClockBus,
  EnemyPoiseWeakTracker,
  LocalTimeDilationTracker,
  MonsterCounterattackTracker,
  RNG_MODE,
  SIM_EVENT_KIND,
  SkillCooldownManager,
  TIME_DILATION_TYPE,
  computeActualCounterattackAdd,
  computeShieldAmount,
  createGratia1502Customizer,
  evaluateEnemyReleaseRule,
  runSimulation,
  type CombatScenario,
  type GratiaShieldDepotSnapshot,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK = loadCombatPackFromDisk();

test('P4 Enemy 30001: default (1.5s) vs sc1 (4.0s) interval switch & 3000101 F66 warning -> F101 hit (35-frame lead)', () => {
  const makeEnemyAuto = (scenarioKey: 'default' | 'sc1'): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 12_000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        panelOverrides: { MAXHP: 50_000, DEF: 1000 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey,
      level: 80,
      atkOverride: 300,
      defenseOverride: 1000,
      enableAutoAttacks: true,
      autoAttackMoveTagId: 3000101,
      autoAttackStartWorldMs: 0,
    },
    commands: [],
  });

  const defRun = runSimulation(makeEnemyAuto('default'), PACK);
  const sc1Run = runSimulation(makeEnemyAuto('sc1'), PACK);

  assert.equal(defRun.status, 'ok');
  assert.equal(sc1Run.status, 'ok');
  assert.equal(defRun.enemyState.attackIntervalSec, 1.5);
  assert.equal(sc1Run.enemyState.attackIntervalSec, 4.0);

  // Verify 3000101 exact F66 yellow warning -> F101 direct hit -> 35-frame lead & F106 end!
  const warnStart = defRun.events.find((e) => e.kind === SIM_EVENT_KIND.EnemyWarningStart);
  const warnEnd = defRun.events.find((e) => e.kind === SIM_EVENT_KIND.EnemyWarningEnd);
  const hitEv = defRun.events.find((e) => e.kind === SIM_EVENT_KIND.EnemyHitContact);
  assert.ok(warnStart && warnEnd && hitEv, 'Must emit warning start, warning end, and hit contact');
  assert.equal(warnStart.actorLocalFrame, 66, '3000101 yellow warning must start at F66');
  assert.equal(hitEv.actorLocalFrame, 101, '3000101 attack 3939 must hit at F101');
  assert.equal(warnEnd.actorLocalFrame, 106, '3000101 warning/hit window must end at F106');
  assert.equal(
    (hitEv.actorLocalFrame ?? 0) - (warnStart.actorLocalFrame ?? 0),
    35,
    '3000101 warning must lead hit contact by exactly 35 frames (~583ms)',
  );
  assert.equal(hitEv.attackId, 3939);

  // Verify interval gap between Cast 1 end (horizon F195 = 3250ms) and Cast 2 start:
  // default: 3250 + 1500 = 4750ms -> 3 casts in 12s; sc1: 3250 + 4000 = 7250ms -> 2 casts in 12s!
  const defCasts = defRun.events.filter((e) => e.kind === SIM_EVENT_KIND.EnemyCastStart);
  const sc1Casts = sc1Run.events.filter((e) => e.kind === SIM_EVENT_KIND.EnemyCastStart);
  assert.equal(defCasts.length, 3, `default (1.5s interval) should start 3 casts in 12s, got ${defCasts.length}`);
  assert.equal(sc1Casts.length, 2, `sc1 (4.0s interval) should start 2 casts in 12s, got ${sc1Casts.length}`);
  const defGapMs = (defCasts[1]!.worldMs ?? 0) - 3250;
  const sc1GapMs = (sc1Casts[1]!.worldMs ?? 0) - 3250;
  assert.ok(Math.abs(defGapMs - 1500) <= 25, `default gap expected ~1500ms, got ${defGapMs}ms`);
  assert.ok(Math.abs(sc1GapMs - 4000) <= 25, `sc1 gap expected ~4000ms, got ${sc1GapMs}ms`);
});

test('P4 Dual-Clock & ETimeDilationType (0..11): normalized curves, priority shadowing, UltimateSpec stop, and Buff vs Skill/CD split', () => {
  // 1. Verify sub_9C22528 normalized progress [0, 1] sampling on real Fcurve_HitFrozen_Slash:
  // keys: (0.0 -> 0.15, lt=-0.0074), (0.85 -> 0.15, at=0.0058), (1.0 -> 1.0). For duration=0.15s:
  // at t=0.075s -> u=0.5 -> ~0.15 (cubic Hermite ~0.1486); at t=0.1425s -> u=0.95 -> ramps toward 1.0!
  const slashCurve = PACK.core.timeDilationCurves['Fcurve_HitFrozen_Slash'];
  assert.ok(slashCurve && slashCurve.length >= 3);
  const localTracker = new LocalTimeDilationTracker();
  localTracker.apply(TIME_DILATION_TYPE.PauseFrame, 0, 0.15, slashCurve);
  assert.ok(
    Math.abs(localTracker.evaluate(0.075).rate - 0.15) < 0.005,
    `u=0.5 must sample ~0.15, got ${localTracker.evaluate(0.075).rate}`,
  );
  assert.ok(
    localTracker.evaluate(0.1425).rate > 0.35,
    `u=0.95 must ramp up toward 1.0 (normalized X!), got ${localTracker.evaluate(0.1425).rate}`,
  );

  // Same-type overwrite (last-writer-wins, no duration stacking)
  localTracker.apply(TIME_DILATION_TYPE.PauseFrame, 0.05, 0.05, 0.25);
  assert.equal(localTracker.evaluate(0.06).rate, 0.25);
  assert.equal(localTracker.evaluate(0.11).winningType, TIME_DILATION_TYPE.None);

  // 2. Full ETimeDilationType (0..11) coverage on DualClockBus:
  const bus = new DualClockBus({
    mode: CLOCK_MODE.EngineTick,
    fps: 60,
    playerActorIds: ['1001', '1502'],
  });

  // Global AllExceptPlayer (5) slows enemy:30001 & Clock 1, NOT players!
  bus.applyGlobalDilation(TIME_DILATION_TYPE.AllExceptPlayer, 1.0, 0.2);
  let s = bus.stepFrame(['1001', '1502', 'enemy:30001']);
  assert.equal(s.winningGlobalType, TIME_DILATION_TYPE.AllExceptPlayer);
  assert.ok(Math.abs(s.combatDt - (1 / 60) * 0.2) < 1e-9);
  assert.ok(Math.abs((s.actorDtById['1001'] ?? 0) - 1 / 60) < 1e-9, 'AllExceptPlayer exempts 1001');
  assert.ok(Math.abs((s.actorDtById['enemy:30001'] ?? 0) - (1 / 60) * 0.2) < 1e-9);

  // Higher priority GlobalBulletTime (3) shadows AllExceptPlayer (5) without multiplying!
  bus.applyGlobalDilation(TIME_DILATION_TYPE.GlobalBulletTime, 1.0, 0.5);
  // ImmuneToTimeDilation (7) on 1502 overrides GlobalBulletTime (3) to 1.0x!
  bus.applyActorDilation('1502', TIME_DILATION_TYPE.ImmuneToTimeDilation, 1.0, 1.0);
  // AbsoluteTimeDilation (2) on 1001 overrides GlobalBulletTime (3) to exact 0.8x (non-multiplicative)!
  bus.applyActorDilation('1001', TIME_DILATION_TYPE.AbsoluteTimeDilation, 1.0, 0.8);
  s = bus.stepFrame(['1001', '1502', 'enemy:30001']);
  assert.equal(s.winningGlobalType, TIME_DILATION_TYPE.GlobalBulletTime);
  assert.ok(Math.abs((s.actorDtById['1502'] ?? 0) - 1 / 60) < 1e-9, 'Type 7 Immune -> 1.0x');
  assert.ok(Math.abs((s.actorDtById['1001'] ?? 0) - (1 / 60) * 0.8) < 1e-9, 'Type 2 Absolute -> 0.8x');
  assert.ok(Math.abs((s.actorDtById['enemy:30001'] ?? 0) - (1 / 60) * 0.5) < 1e-9);

  // AllExceptSpecifiedTargets (6) exempts specified target IDs
  const bus6 = new DualClockBus({ mode: CLOCK_MODE.EngineTick, fps: 60 });
  bus6.applyGlobalDilation(TIME_DILATION_TYPE.AllExceptSpecifiedTargets, 1.0, 0.1, ['1502']);
  const s6 = bus6.stepFrame(['1001', '1502', 'enemy:30001']);
  assert.ok(Math.abs((s6.actorDtById['1502'] ?? 0) - 1 / 60) < 1e-9, 'Type 6 exempts specified actor 1502');
  assert.ok(Math.abs((s6.actorDtById['1001'] ?? 0) - (1 / 60) * 0.1) < 1e-9);
  assert.ok(Math.abs((s6.actorDtById['enemy:30001'] ?? 0) - (1 / 60) * 0.1) < 1e-9);

  // 3. Dual-clock split: during HitStop (PauseFrame 4), Buff decays normally on Clock 1 while Skill & CD
  // slow down on Clock 2 AND Cooldown strictly skips its start frame (sub_9BC0D68)!
  const splitBus = new DualClockBus({ mode: CLOCK_MODE.EngineTick, fps: 60 });
  const cdMgr = new SkillCooldownManager();
  splitBus.applyActorHitStop('1001', 0.15, 0.05, TIME_DILATION_TYPE.PauseFrame);
  let combatElapsed = 0;
  let actorElapsed = 0;
  for (let i = 0; i < 9; i++) {
    const step = splitBus.stepFrame(['1001']);
    combatElapsed += step.combatDt;
    actorElapsed += step.actorDtById['1001'] ?? 0;
    if (step.frameCounter === 1) {
      cdMgr.start('test_skill', 1.0, step.frameCounter);
    }
    cdMgr.tick(step.actorDtById['1001'] ?? 0, step.frameCounter);
  }
  // 9 frames = 150ms world/combat time; Clock 1 untouched (150ms), Clock 2 = 9 * (1/60)*0.05 = 7.5ms;
  // Cooldown skipped F1 so only ticked 8 frames = 8 * (1/60)*0.05 = 6.667ms -> remaining = 0.993333s!
  assert.ok(Math.abs(combatElapsed - 0.15) < 1e-9, 'Clock 1 must advance full 150ms during HitStop');
  assert.ok(Math.abs(actorElapsed - 0.0075) < 1e-9, 'Clock 2 must slow to 7.5ms during 0.05x HitStop');
  assert.ok(
    Math.abs(cdMgr.remaining('test_skill') - (1.0 - (8 / 60) * 0.05)) < 1e-9,
    'Cooldown must slow with Clock 2 AND skip its start frame F1',
  );

  // 4. End-to-end Gratia Ultimate (15023001) ANConfigTimeDilation_UltimateSpec (curve=null -> 0.0x):
  // Freezes Clock 1 (SPCombatTimeManager) and Enemy 30001 while Gratia continues her Ultimate!
  const ultStopScenario: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 2500,
    roster: [
      {
        characterId: '1502',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1 },
        panelOverrides: { MAXHP: 20_000, ATK: 1664.3586 },
        disableDefaultAffixes: true,
        initialPermanentLiquid: 100,
      },
    ],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000 },
    enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
    commands: [
      {
        id: 'gratia_ult',
        characterId: '1502',
        skillId: '15023001',
        anchor: { type: 'world', timeMs: 100 },
        contactPolicy: CONTACT_POLICY.Whiff,
      },
    ],
  };
  const ultRes = runSimulation(ultStopScenario, PACK);
  assert.ok(
    ultRes.events.some((e) => e.kind === SIM_EVENT_KIND.UltimateTimeStopStart),
    'Gratia Ultimate 15023001 must trigger UltimateSpec null-curve 0.0x time stop',
  );
  assert.ok(
    ultRes.metrics.finalCombatMs < 250,
    `Null-curve UltimateSpec must freeze Clock 1 (~100ms elapsed before ult), got ${ultRes.metrics.finalCombatMs}ms`,
  );
  assert.equal(
    ultRes.enemyState.enemyHitCount,
    0,
    'Enemy 3000101 must remain frozen during Gratia Ultimate time stop and never reach F101',
  );
});

test('P4 Gratia 1502 (gratia_1502.ts) IDA-verified Shield Depot: init, MAXHP delta, drain/recover, blocked hit, WrapCheckValue 1870 & attack cost 1875', () => {
  const params1502 = PACK.chars['1502']!.customizerParams;
  const gratia = createGratia1502Customizer(params1502);
  const snap = (): GratiaShieldDepotSnapshot =>
    gratia.getSnapshot!() as unknown as GratiaShieldDepotSnapshot;

  // 1. sub_9C6E09C Init: MAXHP = 20000 -> shieldDepotMax = trunc(0.25 * 20000) = 5000, starts full
  gratia.initFromActor!(20_000);
  assert.equal(snap().shieldDepotId, 202);
  assert.equal(snap().shieldDepotMax, 5000);
  assert.equal(snap().shieldDepotCurrent, 5000);
  assert.equal(snap().shieldAttackReady, true);

  // 2. sub_9C6E47C MAXHP change delta: +12% MAXHP (20000 -> 22400) -> max=5600, current+=600 -> 5600
  gratia.onMaxHpChanged!(22_400);
  assert.equal(snap().shieldDepotMax, 5600);
  assert.equal(snap().shieldDepotCurrent, 5600);

  // 3. sub_9C6EC38 Shield attack (15024002) deducts ComsumeCountPerAttack = 1875
  const dummyCtx = {
    frameCounter: 1,
    worldSec: 0,
    subStepDt: 1 / 60,
    actorId: '1502',
    activeSkillId: '15024002',
    activeStateId: 'State1',
    castId: 1,
  };
  gratia.onSkillCastStart!(dummyCtx, '15024002');
  assert.equal(snap().shieldDepotCurrent, 5600 - 1875); // 3725

  // 4. sub_9C6E7F8 Holding Block (15024001) drains ComsumeCountPerTick=20 every 0.033s
  gratia.onSkillCastStart!(dummyCtx, '15024001');
  for (let i = 0; i < 6; i++) {
    gratia.onFrameTick!(dummyCtx, 1 / 60); // 6 frames = 0.100s -> 3 consume ticks (0.033, 0.066, 0.099)
  }
  assert.equal(snap().shieldDepotCurrent, 3725 - 60); // 3665

  // 5. sub_9C6E744 Blocked hit deducts trunc(current - 0.1 * dmg) & mitigates 50%
  const blk1 = gratia.onBlockedIncomingDamage!(20_000);
  assert.equal(blk1.shieldBroken, false);
  assert.equal(blk1.depotCost, 2000); // 0.1 * 20000
  assert.equal(blk1.remainingDepot, 1665); // 3665 - 2000 = 1665 (< WrapCheckValue 1870!)
  assert.equal(blk1.mitigatedDamage, 10_000); // 50% mitigation
  // sub_9C6EB68: 1665 < WrapCheckValue (1870) -> shield attack NOT ready!
  assert.equal(gratia.isShieldAttackReady!(), false);

  // 6. Leaving Block starts Recovery (sub_9C6EB00): +8 every 0.033s until >= 1870!
  gratia.onSkillCastExit!(dummyCtx, '15024001');
  for (let i = 0; i < 60; i++) {
    gratia.onFrameTick!(dummyCtx, 1 / 60); // 1.0s -> ~30 recovery ticks -> +240 -> 1905 >= 1870!
  }
  assert.ok(snap().shieldDepotCurrent >= 1870, `Expected recovery >= 1870, got ${snap().shieldDepotCurrent}`);
  assert.equal(gratia.isShieldAttackReady!(), true);

  // 7. Overwhelming blocked hit breaks shield depot cleanly (clamps to 0, shieldBroken=true)
  const blkBreak = gratia.onBlockedIncomingDamage!(50_000);
  assert.equal(blkBreak.shieldBroken, true);
  assert.equal(blkBreak.remainingDepot, 0);
  assert.equal(snap().shieldBrokenCount, 1);

  // 8. End-to-end WrapCheckValue gate in runSimulation: low MAXHP=4000 -> max=1000 < 1870 rejects 15024002!
  const lowHpReject = runSimulation(
    {
      schemaVersion: PACK.manifest.schemaVersion,
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      seed: 1,
      durationMs: 500,
      roster: [
        {
          characterId: '1502',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          panelOverrides: { MAXHP: 4000 },
          disableDefaultAffixes: true,
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80 },
      commands: [
        {
          id: 'sh_atk',
          characterId: '1502',
          skillId: '15024002',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    },
    PACK,
  );
  assert.equal(lowHpReject.commandOutcomes['sh_atk']?.status, 'rejected');
  assert.equal(lowHpReject.commandOutcomes['sh_atk']?.reasonCode, 'GATE_SHIELD_DEPOT_INSUFFICIENT');
});

test('P4 Dual-Char Coaxial Synergy (1502 Gratia + 1001 Munin): C0 vs C1 Team Shield, off-field coaxial, unSwitchable, ForbidStamina, and zero double-deduction', () => {
  const buildCoaxial = (gratiaConstellation: number): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 3000,
    roster: [
      {
        characterId: '1502',
        level: 80,
        constellation: gratiaConstellation,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { MAXHP: 20_000, ATK: 1664.3586, DEF: 1000 },
      },
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1 },
        panelOverrides: { MAXHP: 14_000, ATK: 2000, DEF: 1000 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      atkOverride: 500,
      defenseOverride: 1000,
    },
    // Enemy 3000101 starts at 200ms -> hits at 200ms + 101/60s = ~1883ms (AFTER Gratia applies Team Shield at ~1000ms!)
    enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 200 }],
    // Switch from Gratia -> Munin at 500ms (F30, inside gratia_selfskill CoaxialTrigger [0, 130)!)
    switchCommands: [{ timeMs: 500, toCharacterId: '1001' }],
    commands: [
      {
        id: 'gratia_e',
        characterId: '1502',
        skillId: '15022011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'munin_na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 600 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });

  const c0Run = runSimulation(buildCoaxial(0), PACK);
  const c1Run = runSimulation(buildCoaxial(1), PACK);

  // 1. Coaxial triggered -> Gratia continues off-field and materializes Team Shield at F60!
  assert.ok(c0Run.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered));
  const c0ShieldEv = c0Run.events.find((e) => e.kind === SIM_EVENT_KIND.TeamShieldApplied);
  const c1ShieldEv = c1Run.events.find((e) => e.kind === SIM_EVENT_KIND.TeamShieldApplied);
  assert.ok(c0ShieldEv && c1ShieldEv, 'Off-field Gratia SelfSkill must apply Team Shield via Coaxial');
  assert.ok((c0ShieldEv.detail ?? '').includes('shieldId=150201'), 'C0 Gratia must apply shield 150201');
  assert.ok((c1ShieldEv.detail ?? '').includes('shieldId=150202'), 'C1 Gratia (515021 30022) must apply upgraded shield 150202');

  // Verify exact Team Shield math (TheoryCrafting §2.9 rounds scale to 4 decimals half-up):
  // C0 150201 Lv.1: round4(0.0497)=0.0497 -> 20000*0.0497 + 588 = 1582
  // C1 150202 Lv.1: round4(0.05964)=0.0596 -> 20000*0.0596 + 705 = 1897
  const expectedC0Shield = computeShieldAmount(20_000, 0.0497, 588, 1);
  const expectedC1Shield = computeShieldAmount(20_000, 0.05964, 705, 1);
  assert.equal(expectedC0Shield, 1582);
  assert.equal(expectedC1Shield, 1897);

  // 2. Munin (on-field) takes 3000101 hit -> absorbed COMPLETELY by Gratia's shared Team Shield (0 HP loss)!
  const muninC1Surv = c1Run.playerSurvival['1001']!;
  assert.ok(muninC1Surv.damageTakenRaw > 0, 'Enemy 3000101 must hit Munin');
  assert.equal(muninC1Surv.actualHpLoss, 0, 'Gratia Team Shield must fully absorb 3000101 hit for Munin');
  assert.ok(
    Math.abs(muninC1Surv.damageAbsorbedByShield - muninC1Surv.damageTakenRaw) < 1e-2,
    'Shield absorption must equal incoming damage',
  );
  assert.ok(
    c1Run.teamShieldRemaining > c0Run.teamShieldRemaining + 300,
    'C1 Team Shield (1897.8) must leave ~315.8 more remaining shield than C0 (1582)',
  );

  // 3. unSwitchable gate blocks switch during Gratia Ultimate (15023001, unSwitchable [0, 210))
  const unSwBase = buildCoaxial(0);
  const unSwRun = runSimulation(
    {
      ...unSwBase,
      durationMs: 1500,
      roster: unSwBase.roster.map((m) => (m.characterId === '1502' ? { ...m, initialPermanentLiquid: 100 } : m)),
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
      ],
    },
    PACK,
  );
  assert.ok(
    unSwRun.events.some(
      (e) => e.kind === SIM_EVENT_KIND.SwitchRejected && e.reasonCode === 'SWITCH_BLOCKED_UNSWITCHABLE',
    ),
    'Switch during unSwitchable [0, 210) must be rejected',
  );

  // 4. ForbidStamina blocks stamina regen during Gratia Block (15024001), PerFrame caps at -15,
  // and coaxial free window NEVER double-deducts resources!
  const blockStaminaRun = runSimulation(
    {
      schemaVersion: PACK.manifest.schemaVersion,
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      seed: 1,
      durationMs: 2200,
      initialTeamResources: { TeamStamina: 60 },
      staminaRegenPerSec: 25,
      maxTeamStamina: 100,
      roster: [
        {
          characterId: '1502',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          panelOverrides: { MAXHP: 20_000 },
          disableDefaultAffixes: true,
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80 },
      commands: [
        {
          id: 'block',
          characterId: '1502',
          skillId: '15024001',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    },
    PACK,
  );
  // Start 60 - 10 (activation cost) - 15 (State2 epoch 1 PerFrame 0..2.0s) - 1.5 (State2 self-loop epoch 2 2.0..2.2s)
  // = 33.5 exact, with ForbidStamina [0, 120] completely blocking 25/s regen across all 132 frames!
  const finalStam = blockStaminaRun.finalTeamResources['TeamStamina'] ?? 0;
  assert.ok(
    Math.abs(finalStam - 33.5) < 1e-6,
    `ForbidStamina + exact -15/2.0s PerFrame drain across looping State2 expected 33.5, got ${finalStam}`,
  );
  // Also verify single full 2.0s State2 loop (120 frames) drains exact -10 activation -15 PerFrame = 35.0
  const block2sRun = runSimulation(
    {
      schemaVersion: PACK.manifest.schemaVersion,
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      seed: 1,
      durationMs: 2000,
      initialTeamResources: { TeamStamina: 60 },
      staminaRegenPerSec: 25,
      maxTeamStamina: 100,
      roster: [
        {
          characterId: '1502',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          panelOverrides: { MAXHP: 20_000 },
          disableDefaultAffixes: true,
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80 },
      commands: [
        {
          id: 'block',
          characterId: '1502',
          skillId: '15024001',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    },
    PACK,
  );
  assert.ok(
    Math.abs((block2sRun.finalTeamResources['TeamStamina'] ?? 0) - 35.0) < 1e-6,
    `Single 2.0s State2 loop must yield exact 35.0 stamina (60 - 10 - 15, zero regen), got ${block2sRun.finalTeamResources['TeamStamina']}`,
  );

  // Coaxial zero double-deduction: Munin stepcounter_b (10016101, CoaxialTrigger continueEnable=true [0, 30))
  // switches to Gratia at F10 -> Gratia's coaxial entry cast (15026004, TeamStamina=1) waives duplicate activation cost!
  const zeroDoubleDeduct = runSimulation(
    {
      schemaVersion: PACK.manifest.schemaVersion,
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      seed: 1,
      durationMs: 1000,
      initialTeamResources: { TeamStamina: 50 },
      roster: [
        {
          characterId: '1001',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          initialTags: [302],
          disableDefaultAffixes: true,
        },
        {
          characterId: '1502',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          initialTags: [501],
          disableDefaultAffixes: true,
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80 },
      switchCommands: [{ timeMs: 180, toCharacterId: '1502' }],
      commands: [
        {
          id: 'munin_sc',
          characterId: '1001',
          skillId: '10016101',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
        {
          id: 'gratia_coax_step',
          characterId: '1502',
          skillId: '15026004',
          anchor: { type: 'world', timeMs: 200 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    },
    PACK,
  );
  assert.ok(zeroDoubleDeduct.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered));
  assert.ok(
    zeroDoubleDeduct.events.some(
      (e) =>
        e.kind === SIM_EVENT_KIND.ResourceConsumed &&
        (e.detail ?? '').includes('waived_by_coaxial_free_window'),
    ),
    'Coaxial free window must waive duplicate activation cost (zero double-deduction)',
  );
  // 50 + 50 (10016101 counter-step restore, capped at 100) - 0 (15026004 activation cost waived by coaxial)
  // - 20 (15026004 State1 dash ANConfigTeamResourcesModify) = 80 (NOT 79!)
  assert.equal(
    zeroDoubleDeduct.finalTeamResources['TeamStamina'],
    80,
    'TeamStamina must be exact 80 (100 - 20) with 15026004 activation cost waived by coaxial free window',
  );
});

test('P4 Gratia C4 (515024) Parry/Defuse (10007) & Perfect Dodge (10031) against 3000101', () => {
  // 1. Gratia C4 parries 3000101 (starts t=0, hits F101 = 1683.33ms) with gratia_step_i (15026005, preDefuse [0, 35))
  // started at t=1500ms -> at 1683ms localFrame is F11 (inside preDefuse [0, 35)!)
  // -> Triggers 10007 Parry -> applies Buff 10207 onto enemy:30001 -> Gratia NA1 deals +24% Final DMG!
  const makeParryRun = (withParry: boolean): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 3800,
    roster: [
      {
        characterId: '1502',
        level: 80,
        constellation: 4,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        panelOverrides: { MAXHP: 20_000, ATK: 2000, DEF: 1000 },
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      atkOverride: 400,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
    commands: withParry
      ? [
          {
            id: 'parry_step',
            characterId: '1502',
            skillId: '15026005',
            anchor: { type: 'world', timeMs: 1500 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'gratia_na1',
            characterId: '1502',
            skillId: '15021011',
            anchor: { type: 'world', timeMs: 2800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ]
      : [
          {
            id: 'gratia_na1',
            characterId: '1502',
            skillId: '15021011',
            anchor: { type: 'world', timeMs: 2800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
  });

  const noParry = runSimulation(makeParryRun(false), PACK);
  const withParry = runSimulation(makeParryRun(true), PACK);

  assert.equal(withParry.playerSurvival['1502']!.defuses, 1, '15026005 must defuse/parry 3000101');
  assert.equal(withParry.playerSurvival['1502']!.actualHpLoss, 0, 'Successful parry must take 0 damage');
  assert.ok(
    withParry.events.some(
      (e) => e.kind === SIM_EVENT_KIND.BuffAcquired && e.actorId === 'enemy:30001' && (e.detail ?? '').includes('buff=10207'),
    ),
    'Gratia C4 515024 (10007 Parry) must apply Buff 10207 onto enemy:30001',
  );
  const dmgNoParry = noParry.damageLedger[0]!.breakdown.finalDamageRaw;
  const dmgWithParry = withParry.damageLedger[0]!.breakdown.finalDamageRaw;
  assert.ok(
    Math.abs(dmgWithParry / dmgNoParry - 1.24) < 1e-4,
    `Gratia C4 Buff 10207 must boost Final DMG by exact 1.24x, got ${(dmgWithParry / dmgNoParry).toFixed(4)}`,
  );

  // 2. Perfect Dodge: Munin step_b (10016001) at t=1550ms -> dodges 3000101 F101 hit with PERFECT_DODGE!
  const pdRun = runSimulation(
    {
      schemaVersion: PACK.manifest.schemaVersion,
      packHash: PACK.manifest.packHash,
      clockMode: CLOCK_MODE.EngineTick,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      seed: 1,
      durationMs: 2500,
      roster: [
        {
          characterId: '1001',
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1 },
          initialTags: [502],
          disableDefaultAffixes: true,
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, atkOverride: 400 },
      enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [
        {
          id: 'pd_step',
          characterId: '1001',
          skillId: '10016001',
          anchor: { type: 'world', timeMs: 1550 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
    },
    PACK,
  );
  assert.equal(pdRun.playerSurvival['1001']!.perfectDodges, 1);
  assert.equal(pdRun.playerSurvival['1001']!.actualHpLoss, 0);
});

test('P4 Counterattack Bar (MonsterCounterattackAudit.md): first-decay-frame dual value, fixed-point formula, delay reset, and Enemy Weak on Clock 1', () => {
  // 1. Exact fixed-point increment formula (0xA319090 / 0xA31914C / 0x9A52C3C)
  assert.equal(computeActualCounterattackAdd(0.3667, 0, 0, 1), 0.3667);
  // Q = floor(0.3667 * 10000 + 0.5) = 3667; scaled = floor(3667 * 11000 / 10000) / 10000 = 0.4033
  assert.equal(computeActualCounterattackAdd(0.3667, 2000, 1000, 1), 0.4033);
  // Block body part 3800102 has bodyPartMult = 0 -> 0 add
  assert.equal(computeActualCounterattackAdd(1.0, 0, 0, 0), 0);

  // 2. CRITICAL P4 EXIT CRITERION: Counterattack bar decay first-frame DUAL-VALUE check (0x9AC8CC0)!
  // Enemy 30001 config: max=6, recoveryDelaySec=5, recoveryRatePerSec=2000, protectTimeSec=0, defaultMultiplier=1
  const cfg30001 = PACK.enemies['30001']!.counterattackConfig!;
  const ca = new MonsterCounterattackTracker(cfg30001);
  ca.onHit(6.0);
  assert.equal(ca.isFullNow(), true);

  // Tick 299 frames at 60 Hz (4.9833s < 5.0s delay): still full, not decayed
  for (let f = 1; f <= 299; f++) {
    const r = ca.tick(1 / 60);
    assert.equal(r.blackboardIsFull, true);
    assert.equal(r.currentValue, 6.0);
    assert.equal(r.decayedThisFrame, false);
  }
  // Frame 300 (t = 5.000s, EXACT FIRST DECAY FRAME):
  // Blackboard MonsterIsCounterattackFull is written BEFORE decay -> blackboardIsFull === true,
  // WHILE decay executes on the SAME frame (6 - 2000/60 = 0) -> currentValue === 0 (< 6)!
  const firstDecayFrame = ca.tick(1 / 60);
  assert.equal(
    firstDecayFrame.blackboardIsFull,
    true,
    'First decay frame MUST report blackboardIsFull=true (written before decay per 0x9AC8CC0)',
  );
  assert.equal(
    firstDecayFrame.currentValue,
    0,
    'First decay frame MUST already have decayed currentValue (6 - 33.33 -> 0)',
  );
  assert.equal(firstDecayFrame.decayedThisFrame, true);

  // Frame 301: blackboard now reflects decayed value -> false!
  const nextFrame = ca.tick(1 / 60);
  assert.equal(nextFrame.blackboardIsFull, false);
  assert.equal(nextFrame.currentValue, 0);

  // 3. 0x9AC8A24: BeHit resets recovery delay EVEN WHEN canAddValue=false (Task 407 CounterFreeze) or protected!
  const ca2 = new MonsterCounterattackTracker({
    max: 6,
    recoveryDelaySec: 5,
    recoveryRatePerSec: 2000,
    protectTimeSec: 2,
    defaultMultiplier: 1,
  });
  ca2.onHit(3.0);
  for (let f = 0; f < 240; f++) ca2.tick(1 / 60); // 4.0s elapsed
  ca2.onCounterAttackSkillCast(); // starts 2.0s protect window (separate from clearing value!)
  const blockedHit = ca2.onHit(2.0); // blocked by protect window, BUT MUST reset timeSinceLastHitSec = 0!
  assert.equal(blockedHit.appliedDelta, 0);
  assert.equal(ca2.getSnapshot().timeSinceLastHitSec, 0);
  assert.equal(ca2.getSnapshot().currentValue, 3.0);

  // Tasks 408 CounterManage & 409 CounterScale
  ca2.setMultiplier(2.0);
  ca2.manageValue('add', 1.0);
  assert.equal(ca2.getSnapshot().currentValue, 4.0);
  ca2.restoreDefaultMultiplier();
  assert.equal(ca2.getSnapshot().currentMultiplier, 1.0);
  ca2.resetCurrentValue();
  assert.equal(ca2.getSnapshot().currentValue, 0);

  // 4. Enemy Poise & Weak (Clock 1 SPSpecialAction_Weak 0x9C06F38):
  // Conservative default disables unverified weak extension (`enableWeakExtension: false`) and drains currentStun continuously.
  const poise = new EnemyPoiseWeakTracker(PACK.enemies['30001']!.stunConfig);
  const h1 = poise.onHit(700, 650, 10, 0); // 1350 == maxStun -> enters Weak (5000ms)!
  assert.equal(h1.enteredWeak, true);
  assert.equal(poise.stunned, true);
  const extDefault = poise.onHit(13, 13, 0, 366);
  assert.equal(extDefault.weakExtendedMs, 0);
  assert.equal(poise.getSnapshot().weakRemainingMs, 5000);
  assert.equal(poise.tickClock1(4.9).exitedWeak, false);
  assert.equal(poise.tickClock1(0.2).exitedWeak, true);
  assert.equal(poise.stunned, false);

  // Opt-in comparison switch (`enableWeakExtension: true`): blocked at full gauge (room M - 1 - S = 0), extends after partial decay within budget!
  const poiseExt = new EnemyPoiseWeakTracker(PACK.enemies['30001']!.stunConfig, false, {
    enableWeakExtension: true,
    weakExtensionBudgetMs: 1000,
  });
  assert.equal(poiseExt.onHit(700, 650, 10, 0).enteredWeak, true);
  assert.equal(poiseExt.onHit(13, 13, 0, 366).weakExtendedMs, 0, 'Blocked at full gauge by M - 1 - S cap');
  poiseExt.tickClock1(1.0); // drains 270 stun (remaining 4000ms, currentStun=1080, room=269)
  const ext = poiseExt.onHit(13, 13, 0, 366); // Munin 1568 weakIncreaseMs = 366ms -> 4366ms!
  assert.equal(ext.weakExtendedMs, 366);
  assert.equal(poiseExt.getSnapshot().weakRemainingMs, 4366);
  assert.equal(poiseExt.tickClock1(4.0).exitedWeak, false);
  assert.equal(poiseExt.stunned, true);
  assert.equal(poiseExt.tickClock1(0.4).exitedWeak, true);
  assert.equal(poiseExt.stunned, false);
});

test('P4 Standalone Enemy Release Rule Evaluator (sub_A25C790 / sub_A25C548)', () => {
  const rule3000101 = PACK.enemies['30001']!.moves[0]!.releaseRules[0]!; // distance [0, 400], angle [0, 120]

  // Center distance 440cm - 50cm player capsule radius = 390cm <= 400cm -> PASS!
  const passRes = evaluateEnemyReleaseRule({
    rule: rule3000101,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [440, 0],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 1000,
    enemyMaxHp: 1000,
    usedTeamTokens: 1,
    tokenCost: 1,
    maxTeamTokens: 3,
  });
  assert.equal(passRes.effectiveDistanceCm, 390);
  assert.equal(passRes.eligible, true);
  assert.equal(passRes.checks.distanceHard, true);

  // Center distance 460cm - 50cm = 410cm > 400cm -> FAIL!
  const tooFar = evaluateEnemyReleaseRule({
    rule: rule3000101,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [460, 0],
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 1000,
    enemyMaxHp: 1000,
  });
  assert.equal(tooFar.effectiveDistanceCm, 410);
  assert.equal(tooFar.eligible, false);
  assert.equal(tooFar.checks.distanceHard, false);

  // Left/Right direction sector, Regulation level, and Team attack token quota
  const leftRule = {
    ...rule3000101,
    direction: 'Left',
    requireRegulationLevels: [2, 3],
  };
  const onRightFail = evaluateEnemyReleaseRule({
    rule: leftRule,
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [200, 100], // cross > 0 -> Right side
    playerCollisionRadiusCm: 50,
    enemyCurrentHp: 500,
    enemyMaxHp: 1000,
    combatRegulationLevel: 1,
    usedTeamTokens: 3,
    tokenCost: 1,
    maxTeamTokens: 3,
  });
  assert.equal(onRightFail.lateralSide, 'right');
  assert.equal(onRightFail.checks.angleAndDirectionHard, false);
  assert.equal(onRightFail.checks.regulationLevel, false);
  assert.equal(onRightFail.checks.tokenQuota, false);
  assert.equal(onRightFail.eligible, false);
});

test('P4 CLI smoke test (--preset gratia-munin-30001 and --preset enemy-30001-counter JSON output)', () => {
  const cliPath = path.resolve(__dirname, 'combat-cli.ts');
  const gmRaw = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'gratia-munin-30001', '--json'],
    { encoding: 'utf-8' },
  );
  const gm = JSON.parse(gmRaw) as {
    status: string;
    teamShieldRemaining: number;
    playerSurvival: Record<string, { actualHpLoss: number; damageAbsorbedByShield: number }>;
    customizerSnapshots: Record<string, { shieldDepotId?: number; shieldDepotMax?: number }>;
  };
  assert.equal(gm.status, 'ok');
  assert.ok(gm.teamShieldRemaining > 0);
  assert.equal(gm.playerSurvival['1001']?.actualHpLoss, 0);
  assert.ok((gm.playerSurvival['1001']?.damageAbsorbedByShield ?? 0) > 0);
  assert.equal(gm.customizerSnapshots['1502']?.shieldDepotId, 202);

  const ecRaw = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'enemy-30001-counter', '--enemy-scenario', 'sc1', '--json'],
    { encoding: 'utf-8' },
  );
  const ec = JSON.parse(ecRaw) as {
    status: string;
    enemyState: { attackIntervalSec: number; enemyCastCount: number; warningCount: number };
  };
  assert.equal(ec.status, 'ok');
  assert.equal(ec.enemyState.attackIntervalSec, 4);
  assert.ok(ec.enemyState.enemyCastCount >= 2);
});
