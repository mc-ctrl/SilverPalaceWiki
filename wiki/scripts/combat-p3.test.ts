import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  AffixVm,
  AttributeGraph,
  BUFF_LIMIT_RULE,
  BUFF_REFRESH_POLICY,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  SIM_EVENT_KIND,
  SPBuffSystem,
  SplitMix64,
  evaluatePureRpnExpression,
  runSimulation,
  type AffixAtomIr,
  type BuffDef,
  type CombatScenario,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK = loadCombatPackFromDisk();

function makeBaseMuninC3Scenario(
  commands: CombatScenario['commands'],
  overrides?: Partial<CombatScenario>,
): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 6500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 3,
        skillLevels: { basic: 1, skill: 5, chain: 1 },
        panelOverrides: { ATK: 2000 },
        initialTags: [1000],
        initialReactorEnergy: 100,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands,
    ...overrides,
  };
}

test('P3 Munin C3 (510013) 4-way golden regression: no mark / same target / target swap / multi-hit', () => {
  // 1. No mark: 10014002 directly on unmarked target -> ZERO 1560 bonus attacks
  const noMark = runSimulation(
    makeBaseMuninC3Scenario(
      [
        {
          id: 'strafe_only',
          characterId: '1001',
          skillId: '10014002',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
      { durationMs: 2500 },
    ),
    PACK,
  );
  assert.equal(noMark.status, 'ok');
  const noMark1560 = noMark.damageLedger.filter((d) => d.attackId === 1560);
  const noMark1620 = noMark.damageLedger.filter((d) => d.attackId === 1620);
  assert.equal(noMark1620.length, 6, '10014002 must land all 6 shots');
  assert.equal(noMark1560.length, 0, 'Unmarked target must never proc 1560');

  // 2 & 4. Same target + Multi-hit: ChainSkill 10012012 marks enemy:30001 with Buff 100104,
  // then 10014002 fires 6 shots -> EXACTLY ONE 1560 at dynamic SelfSkill Lv.5, strictly BEFORE 30006 removes 100104!
  const sameTarget = runSimulation(
    makeBaseMuninC3Scenario([
      {
        id: 'chain_mark',
        characterId: '1001',
        skillId: '10012012',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'strafe_detonate',
        characterId: '1001',
        skillId: '10014002',
        trigger: 'Hold',
        anchor: { type: 'world', timeMs: 4050 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ]),
    PACK,
  );
  assert.equal(sameTarget.status, 'ok');
  const hits1620 = sameTarget.damageLedger.filter((d) => d.attackId === 1620);
  const hits1560 = sameTarget.damageLedger.filter((d) => d.attackId === 1560);
  assert.equal(hits1620.length, 6, '10014002 must fire all 6 shots');
  assert.equal(hits1560.length, 1, 'Multi-hit 10014002 must detonate 100104 EXACTLY ONCE on shot 1');
  assert.equal(hits1560[0]!.skillLevel, 5, '12[SelfSkill] must resolve dynamic SelfSkill Lv.5');
  assert.equal(hits1560[0]!.source, 'bonus_30035');
  // Verify exact math: shot 1 gives 1 stack of Buff 100101 (+6% ATK_Multi -> 2120),
  // 1560 Lv.5 scale = 0.4752, C1 510011 +58% DMG -> 2120 * 0.5 * 0.4752 * 1.58 = 795.86496 -> popup 796
  assert.equal(hits1560[0]!.breakdown.popupDamage, 796);
  assert.ok(Math.abs(hits1560[0]!.breakdown.finalDamageRaw - 795.86496) < 1e-4);

  // Strict ordering proof: 30035 (BONUS_ATTACK_APPLIED + DAMAGE_SETTLED atk=1560) BEFORE 30006 (BUFF_REMOVED 100104)
  const bonusEv = sameTarget.events.find(
    (e) => e.kind === SIM_EVENT_KIND.BonusAttackApplied && e.attackId === 1560,
  );
  const dmg1560Ev = sameTarget.events.find(
    (e) => e.kind === SIM_EVENT_KIND.DamageSettled && e.attackId === 1560,
  );
  const remove100104Ev = sameTarget.events.find(
    (e) =>
      e.kind === SIM_EVENT_KIND.BuffRemoved &&
      e.actorId === 'enemy:30001' &&
      (e.detail ?? '').includes('buff=100104'),
  );
  assert.ok(bonusEv && dmg1560Ev && remove100104Ev, 'Must record 30035, 1560 damage, and 30006 removal');
  assert.ok(
    bonusEv.seq < dmg1560Ev.seq && dmg1560Ev.seq < remove100104Ev.seq,
    `30035 (${bonusEv.seq}) -> 1560 settled (${dmg1560Ev.seq}) must precede 30006 remove (${remove100104Ev.seq})`,
  );

  // 3. Target swap: mark target A (enemy:30001), strafe hits target B (enemy:dummy_b) -> 0 procs on B, mark stays on A
  const swapTarget = runSimulation(
    makeBaseMuninC3Scenario(
      [
        {
          id: 'chain_mark_a',
          characterId: '1001',
          skillId: '10012012',
          targetId: 'enemy:30001',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'strafe_hit_b',
          characterId: '1001',
          skillId: '10014002',
          trigger: 'Hold',
          targetId: 'enemy:dummy_b',
          anchor: { type: 'world', timeMs: 4050 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
      {
        extraTargets: [{ targetId: 'enemy:dummy_b', defenseOverride: 1000, elementResOverride: 0 }],
      },
    ),
    PACK,
  );
  assert.equal(swapTarget.status, 'ok');
  assert.equal(
    swapTarget.damageLedger.filter((d) => d.attackId === 1560).length,
    0,
    'Hitting unmarked target B must not trigger 1560',
  );
  assert.equal(
    swapTarget.events.filter((e) => e.kind === SIM_EVENT_KIND.BuffRemoved).length,
    0,
    'Target A must retain Buff 100104 untouched when hitting target B',
  );
});

test('P3 Buff 1501 (150101) golden DoT regression: Immediate=1 -> 5 ticks vs Immediate=0 -> 4 ticks (expiry before DoT)', () => {
  const makeDotScenario = (immediate: boolean, extraHitStopCmd: boolean = false): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 5500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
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
    initialBuffs: [
      {
        targetId: 'enemy:30001',
        sourceId: '1001',
        buffId: 1501,
        level: 1,
        stacks: 1,
        defOverride: { immediate },
      },
    ],
    commands: extraHitStopCmd
      ? [
          {
            id: 'strafe_hitstop',
            characterId: '1001',
            skillId: '10014002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 100 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ]
      : [],
  });

  const imm1 = runSimulation(makeDotScenario(true, false), PACK);
  const imm1Ticks = imm1.events.filter((e) => e.kind === SIM_EVENT_KIND.BuffDotTick);
  assert.equal(imm1Ticks.length, 5, 'Buff 1501 Immediate=1 must fire exactly 5 ticks before t=5.0s expiry');
  assert.deepEqual(
    imm1Ticks.map((e) => e.frame),
    [1, 61, 121, 181, 241],
  );
  const imm1Exp = imm1.events.find((e) => e.kind === SIM_EVENT_KIND.BuffExpired);
  assert.equal(imm1Exp?.frame, 300, 'Buff 1501 must expire at frame 300 (5000ms)');

  const imm0 = runSimulation(makeDotScenario(false, false), PACK);
  const imm0Ticks = imm0.events.filter((e) => e.kind === SIM_EVENT_KIND.BuffDotTick);
  assert.equal(imm0Ticks.length, 4, 'Buff 1501 Immediate=0 must fire exactly 4 ticks (expiry skips 5th at t=5.0s)');
  assert.deepEqual(
    imm0Ticks.map((e) => e.frame),
    [60, 120, 180, 240],
  );

  // Clock 1 HitStop immunity: 6 heavy 0.4s HitStops (>1.1s Actor Clock 2 lost) do NOT freeze Buff 1501 ticks or expiry!
  const withHitStop = runSimulation(makeDotScenario(true, true), PACK);
  assert.ok(
    withHitStop.metrics.totalActorTimeLostToHitStopMs > 1000,
    'Actor Clock 2 must lose >1000ms to PauseFrame HitStop',
  );
  const hsTicks = withHitStop.events.filter((e) => e.kind === SIM_EVENT_KIND.BuffDotTick);
  assert.deepEqual(
    hsTicks.map((e) => e.frame),
    [1, 61, 121, 181, 241],
    'Clock 1 Buff DoT ticks must be 100% immune to Actor PauseFrame HitStop',
  );
  const hsExp = withHitStop.events.find((e) => e.kind === SIM_EVENT_KIND.BuffExpired);
  assert.equal(hsExp?.frame, 300, 'Clock 1 Buff expiry must remain at F300 despite >1s HitStop');
});

test('P3 SPBuffSystem C++ rules: ClearOnce vs ClearAll, refresh extra immediate tick + re-snapshot, remainder discard, and background suppression', () => {
  const baseDef: BuffDef = {
    id: 990001001,
    buffId: 990001,
    level: 1,
    tag: 0,
    tagPriority: 0,
    groups: [],
    durationMs: 2000,
    intervalMs: 1000,
    immediate: false,
    gradeScalesValue: true,
    onlyActiveInFront: false,
    maxStacks: 3,
    limitRule: BUFF_LIMIT_RULE.ReplaceFirst,
    refreshPolicy: BUFF_REFRESH_POLICY.NoResetTimeAndClearOnce,
    removeOnSourceDie: false,
    removeOnSwitch: false,
    reliedOn: [],
    atomicState: 'NoCare',
    dotDamageId: 182,
    dotHealId: 0,
    attrTickMode: 0,
    shieldId: 0,
    modifiers: [],
  };

  // 1. ClearOnce (Policy 3): 2 stacks at t=0, duration=2000ms, interval=1000ms, immediate=false.
  // At t=1.0s (F60): tick with 2 stacks.
  // At t=2.0s (F120): expires -> drops 2->1 stack, resets duration to 2.0s, AND fires DoT on F120 with NEW stack count (1)!
  // At t=3.0s (F180): tick with 1 stack.
  // At t=4.0s (F240): expires 1->0 -> removed, SKIPS DoT!
  const sys1 = new SPBuffSystem({ '990001001': baseDef });
  const srcGraph = new AttributeGraph();
  srcGraph.setBaseFixed('ATK', 1000 * 10_000);
  sys1.applyBuff({
    targetId: 'enemy:1',
    sourceId: '1001',
    buffId: 990001,
    count: 2,
    sourceAttrs: srcGraph,
    combatSec: 0,
  });
  const observedStacks: { frame: number; stacks: number }[] = [];
  let tSec = 0;
  for (let f = 1; f <= 260; f++) {
    tSec = f / 60;
    sys1.tick(1 / 60, tSec, () => true, {
      onBuffDotTick(inst) {
        observedStacks.push({ frame: f, stacks: inst.stacks });
      },
    });
  }
  assert.deepEqual(
    observedStacks,
    [
      { frame: 60, stacks: 2 },
      { frame: 120, stacks: 1 },
      { frame: 180, stacks: 1 },
    ],
    'ClearOnce (Policy 3) must decrement 2->1 on expiry and fire DoT with new stack count (1) on F120',
  );

  // 2. Policy 0 (ResetTimeAndClearAll) + Immediate=1: refreshing after ATK change re-snapshots ATK
  // AND resets nextTickSec=0 so the very next tick fires an EXTRA immediate tick at the new ATK!
  const policy0Def: BuffDef = {
    ...baseDef,
    id: 990002001,
    buffId: 990002,
    immediate: true,
    refreshPolicy: BUFF_REFRESH_POLICY.ResetTimeAndClearAll,
  };
  const sys2 = new SPBuffSystem({ '990002001': policy0Def });
  const atkGraph = new AttributeGraph();
  atkGraph.setBaseFixed('ATK', 1000 * 10_000);
  sys2.applyBuff({
    targetId: 'enemy:1',
    sourceId: '1001',
    buffId: 990002,
    sourceAttrs: atkGraph,
    combatSec: 0,
  });
  const snapTicks: { frame: number; atkSnap: number }[] = [];
  for (let f = 1; f <= 35; f++) {
    if (f === 20) {
      // Buff refreshed mid-cycle after ATK doubles to 2000 -> must re-snapshot & trigger extra immediate tick on F20!
      atkGraph.setBaseFixed('ATK', 2000 * 10_000);
      sys2.applyBuff({
        targetId: 'enemy:1',
        sourceId: '1001',
        buffId: 990002,
        sourceAttrs: atkGraph,
        combatSec: (f - 1) / 60,
      });
    }
    sys2.tick(1 / 60, f / 60, () => true, {
      onBuffDotTick(inst) {
        snapTicks.push({ frame: f, atkSnap: (inst.sourceSnapshot?.['ATK'] ?? 0) / 10_000 });
      },
    });
  }
  assert.deepEqual(snapTicks, [
    { frame: 1, atkSnap: 1000 },
    { frame: 20, atkSnap: 2000 },
  ]);

  // 3. Remainder discard drift: 30 FPS (dt = 1/30 = 33.333ms) with Interval=550ms (16.5 frames).
  // Tick 1 fires at frame 17 (566.67ms), discarding 16.67ms overflow -> Tick 2 fires at frame 34 (NOT 33)!
  const driftDef: BuffDef = {
    ...baseDef,
    id: 990003001,
    buffId: 990003,
    durationMs: 2000,
    intervalMs: 550,
    immediate: false,
    refreshPolicy: BUFF_REFRESH_POLICY.ResetTimeAndClearAll,
  };
  const sys3 = new SPBuffSystem({ '990003001': driftDef });
  sys3.applyBuff({ targetId: 'enemy:1', sourceId: '1001', buffId: 990003, combatSec: 0 });
  const driftFrames: number[] = [];
  for (let f = 1; f <= 60; f++) {
    sys3.tick(1 / 30, f / 30, () => true, {
      onBuffDotTick() {
        driftFrames.push(f);
      },
    });
  }
  assert.deepEqual(
    driftFrames,
    [17, 34, 51],
    'Remainder discard must quantize 550ms@30fps to F17, F34, F51 (not F33, F50)',
  );

  // 4. Background suppression (onlyActiveInFront=true) + removeOnSwitch=true
  const bgScenario: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 5500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        panelOverrides: { ATK: 2000 },
        disableDefaultAffixes: true,
      },
      {
        characterId: '1502',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        panelOverrides: { ATK: 1500 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000 },
    initialBuffs: [
      {
        targetId: '1001',
        sourceId: '1001',
        buffId: 1501,
        level: 1,
        defOverride: { immediate: true, onlyActiveInFront: true },
      },
      {
        targetId: '1001',
        sourceId: '1001',
        buffId: 100101,
        level: 1,
        defOverride: { removeOnSwitch: true },
      },
    ],
    switchCommands: [
      { timeMs: 500, toCharacterId: '1502' }, // 1001 moves off-field -> pauses 1501 DoT & removes 100101
      { timeMs: 2500, toCharacterId: '1001' }, // 1001 returns -> resumes 1501 DoT, but duration STILL expired at t=5.0s!
    ],
    commands: [],
  };
  const bgRes = runSimulation(bgScenario, PACK);
  assert.ok(
    bgRes.events.some((e) => e.kind === SIM_EVENT_KIND.BuffPausedBg && e.reasonCode === 'BUFF_PAUSED_BG_13'),
    'Moving off-field must emit BUFF_PAUSED_BG_13',
  );
  assert.ok(
    bgRes.events.some((e) => e.kind === SIM_EVENT_KIND.BuffResumedFg && e.reasonCode === 'BUFF_RESUMED_FG_14'),
    'Returning on-field must emit BUFF_RESUMED_FG_14',
  );
  assert.ok(
    bgRes.events.some(
      (e) =>
        e.kind === SIM_EVENT_KIND.BuffRemoved &&
        e.reasonCode === 'removed_on_switch' &&
        (e.detail ?? '').includes('buff=100101'),
    ),
    'removeOnSwitch buff must be removed immediately when character leaves front',
  );
  const bgDotFrames = bgRes.events
    .filter((e) => e.kind === SIM_EVENT_KIND.BuffDotTick)
    .map((e) => e.frame);
  // Ticks during [500ms..2500ms] (F61, F121) were suppressed while off-field; F1 ran before swap,
  // and F151+ resumed, while duration STILL expired at F300 (5000ms) -> fewer than 5 ticks!
  assert.ok(bgDotFrames.includes(1) && !bgDotFrames.includes(61) && !bgDotFrames.includes(121));
  assert.ok(bgDotFrames.length < 5, `Off-field suppression must drop suppressed ticks, got ${bgDotFrames.join(',')}`);
  const bgExp = bgRes.events.find(
    (e) => e.kind === SIM_EVENT_KIND.BuffExpired && (e.detail ?? '').includes('buff=1501'),
  );
  assert.equal(bgExp?.frame, 300, 'Off-field duration must still expire at F300 (5000ms)');
});

test('P3 Official RPN Affix VM: & == | quirk, 5-branch chain, isolated blackboards, 11xxx C1/C6 boosts, and unimplemented opcode warning', () => {
  // 1. Official '&' == '|' equal-precedence left-associative quirk:
  // "1 | 0 & 0" compiles in rpn_compiler.py to [1, 0, [-6, 2], 0, [-5, 2]] -> ((1 | 0) & 0) = 0!
  // (Standard C/JS precedence where & > | would wrongly evaluate 1 | (0 & 0) = 1.)
  assert.equal(evaluatePureRpnExpression([1, 0, [-6, 2], 0, [-5, 2]]), 0);
  // "0 & 0 | 1" -> ((0 & 0) | 1) = 1
  assert.equal(evaluatePureRpnExpression([0, 0, [-5, 2], 1, [-6, 2]]), 1);

  // 2. Native 5-segment chain execution + isolated per-character Blackboards + unimplemented opcode warning
  const vm = new AffixVm(PACK.affixIr);
  const fiveBranchAtom: AffixAtomIr = {
    t: [[10000, 0]],
    b: [
      { cond: [1], beh: [[1, 0], 'chain_sum', 10, [30011, 3]] },
      { cond: [0], beh: [[1, 0], 'chain_sum', 999, [30011, 3]] },
      { cond: [1], beh: [[1, 0], 'chain_sum', [1, 0], 'chain_sum', [7, 2], 5, [-1, 2], [30011, 3]] },
      { cond: [0], beh: [[1, 0], 'chain_sum', 888, [30011, 3]] },
      { cond: [1], beh: [[1, 0], 'chain_sum', [1, 0], 'chain_sum', [7, 2], 2, [-1, 2], [30011, 3]] },
    ],
  };
  const unknownOpAtom: AffixAtomIr = {
    t: [[10000, 0]],
    b: [{ cond: [[49999, 0]], beh: [[1, 0], 'should_not_run', 1, [30011, 3]] }],
  };
  vm.registerCustomAtom('1001', 'test_5chain', 'test_5chain_01', fiveBranchAtom);
  vm.registerCustomAtom('1502', 'test_iso', 'test_iso_01', {
    t: [[10000, 0]],
    b: [{ cond: [1], beh: [[1, 0], 'chain_sum', 42, [30011, 3]] }],
  });
  vm.registerCustomAtom('1001', 'test_unimpl', 'test_unimpl_01', unknownOpAtom);

  const buffs = new SPBuffSystem({});
  const rng = new SplitMix64(1);
  vm.dispatchEvent(
    { kind: 'Once' },
    {
      combatSec: 0,
      worldSec: 0,
      buffs,
      rng,
      getTeamRosterIds: () => ['1001', '1502'],
      getFrontActorId: () => '1001',
      getEnemyIds: () => ['enemy:30001'],
      getActorAttrs: () => null,
      getActorElementId: () => 0,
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
    },
  );
  assert.equal(vm.getBlackboardValue('1001', 'chain_sum'), 17, '5-branch chain must run branches 1, 3, 5 (10+5+2=17)');
  assert.equal(vm.getBlackboardValue('1502', 'chain_sum'), 42, 'Blackboard must be strictly isolated per actor');
  assert.equal(vm.getBlackboardValue('1001', 'should_not_run'), 0, 'Unimplemented opcode condition must degrade to false');
  assert.ok(
    vm.getIssues().some((i) => i.code === 'UNIMPLEMENTED_AFFIX_OPCODE' && i.message.includes('49999')),
    'Unimplemented opcode must explicitly emit UNIMPLEMENTED_AFFIX_OPCODE warning',
  );

  // 3. Munin C6 (510016): 11001 + 31036 injects +50% ATK_FinalDamage_Add_Rate ONLY on AttackedCount < 1 (shot 1),
  // NOT on shots 2..6!
  const c6Res = runSimulation(
    makeBaseMuninC3Scenario(
      [
        {
          id: 'strafe_c6',
          characterId: '1001',
          skillId: '10014002',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
      {
        durationMs: 2500,
        roster: [
          {
            characterId: '1001',
            level: 80,
            constellation: 6,
            skillLevels: { basic: 1, skill: 5, chain: 1 },
            panelOverrides: { ATK: 2000 },
          },
        ],
      },
    ),
    PACK,
  );
  const c6Shots = c6Res.damageLedger.filter((d) => d.attackId === 1620);
  assert.equal(c6Shots.length, 6);
  // Shot 1: ATK=2000, scale=2.6402, def=0.5, finalDmgAdd=+0.50 -> 2000*0.5*2.6402*1.5 = 3960.3000
  assert.ok(Math.abs(c6Shots[0]!.breakdown.finalDamageRaw - 3960.3) < 1e-3);
  // Shot 2: AttackedCount=1 (no +50% FinalDMG!), ATK=2120 (1 stack 100101) -> 2120*0.5*2.6402 = 2798.6120
  assert.ok(Math.abs(c6Shots[1]!.breakdown.finalDamageRaw - 2798.612) < 1e-3);

  // 4. 3-metric coverage report sanity (time, hit, damage)
  const cov100101 = c6Res.buffCoverage.find((c) => c.targetId === '1001' && c.buffId === 100101);
  assert.ok(cov100101, 'Must report 3-metric coverage for Buff 100101');
  assert.ok(cov100101.timeCoverageRatio > 0 && cov100101.timeCoverageRatio <= 1);
  assert.equal(cov100101.coveredHits, 5, 'Shots 2..6 (5 of 6 hits) benefited from Buff 100101');
  assert.equal(cov100101.qualifiedHits, 6);
  assert.ok(cov100101.damageCoverageRatio > 0.7 && cov100101.damageCoverageRatio < 0.9);
});

test('P3 CLI smoke test (--preset munin-c3-510013 and --preset buff-150101-dot JSON output)', () => {
  const cliPath = path.resolve(__dirname, 'combat-cli.ts');
  const c3Json = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'munin-c3-510013', '--json'],
    { encoding: 'utf-8' },
  );
  const c3 = JSON.parse(c3Json) as {
    status: string;
    damageLedger: { attackId: number; breakdown: { popupDamage: number } }[];
    buffCoverage: { buffId: number }[];
    blackboards: Record<string, Record<string, number>>;
  };
  assert.equal(c3.status, 'ok');
  assert.equal(c3.damageLedger.filter((d) => d.attackId === 1560).length, 1);
  assert.equal(c3.blackboards['1001']?.['self_510011_count'], 2);
  assert.ok(c3.buffCoverage.some((b) => b.buffId === 100104));

  const dotJson = execFileSync(
    process.execPath,
    [cliPath, '--preset', 'buff-150101-dot', '--json'],
    { encoding: 'utf-8' },
  );
  const dot = JSON.parse(dotJson) as {
    status: string;
    metrics: { totalHits: number };
    buffCoverage: { buffId: number; totalDotTicks: number }[];
  };
  assert.equal(dot.status, 'ok');
  assert.equal(dot.metrics.totalHits, 5);
  assert.equal(dot.buffCoverage.find((b) => b.buffId === 1501)?.totalDotTicks, 5);
});
