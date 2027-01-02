import assert from 'node:assert/strict';
import test from 'node:test';
import { listPlayerBoxProfiles, savePlayerBoxProfile } from '../src/components/combat-sim/storage/indexeddb.ts';
import {
  AffixVm,
  SPBuffSystem,
  SplitMix64,
  SkillCooldownManager,
  GATE_REJECTION,
  validateScenarioAgainstBox,
  CONTACT_POLICY,
  RESOURCE_POLICY,
  SIM_EVENT_KIND,
  buildPresetScenario,
  runSimulation,
  evaluateBranch,
  buildLoadoutCatalogFromPack,
  createAllC0S1QuickBox,
  buildEquipmentFromExactInstances,
  parsePlayerBoxProfileJson,
  serializePlayerBoxProfile,
  buildCharacterAttributeGraphWithBreakdown,
  encodeScenarioToShareHash,
  decodeScenarioFromShareHash,
  scenarioToDsl,
  parseDslToScenario,
  dslCatalogFromPack,
  type AffixRuntimeHost,
  type CombatScenario,
  type ExactSubGearInstance,
  type StateTransitionDef,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const pack = loadCombatPackFromDisk();
const base = buildPresetScenario('munin-na1-na2-f22', pack);
function solo(skillId: string, overrides?: Partial<CombatScenario>): CombatScenario {
  const characterId = skillId.slice(0, 4);
  return {
    ...base,
    durationMs: 1500,
    roster: [{ ...base.roster[0]!, characterId, initialTags: [302] }],
    commands: [{ ...base.commands[0]!, id: 'a', characterId, skillId, contactPolicy: CONTACT_POLICY.FirstValidFrame }],
    ...overrides,
  };
}

test('H01 outgoing named field hit (MatchedFieldAttackHitCheck_Condition) transitions once, whiff stays in State1', () => {
  // Alf 10041003 (Alf_DodgeAttack): State1 FieldAttack dmg=440 (AttackName=AlfSlideTrackAtt) [15..49]
  // ComplexConditionCheck [11..49] -> State2 (7 shotgun pellets: 4787 + 6x4788).
  const sc = solo('10041003', {
    durationMs: 2500,
    roster: [{ ...base.roster[0]!, characterId: '1004', initialTags: [100401] }],
  });
  const hitRun = runSimulation({ ...sc, commands: [{ ...sc.commands[0]!, contactPolicy: CONTACT_POLICY.FirstValidFrame }] }, pack);
  const whiffRun = runSimulation({ ...sc, commands: [{ ...sc.commands[0]!, contactPolicy: CONTACT_POLICY.Whiff }] }, pack);
  assert.deepEqual(
    hitRun.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition).map(e => [e.frame, e.detail]),
    [[15, 'State1 -> State2']],
  );
  assert.equal(hitRun.damageLedger.filter(d => d.attackId === 440).length, 1);
  assert.equal(hitRun.damageLedger.filter(d => d.attackId === 4787 || d.attackId === 4788).length, 7);
  assert.deepEqual(whiffRun.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition), []);
  assert.equal(whiffRun.metrics.totalPopupDamage, 0);
});

test('H01 incoming AttackEventCheck (SPSDefenseComponent +256) requires real enemy hit, never false-triggers on own swing', () => {
  // 1. Tinsley 15091012: State1 AttackEventCheck(bCheckFieldAttack=true) [0..30] -> State2 (guard-point counter dmg=2020).
  //    Against a passive dummy, her own F27 attack (dmg=2017) MUST NOT trigger State2!
  const passiveTinsley = runSimulation(solo('15091012', { durationMs: 2000 }), pack);
  assert.deepEqual(
    passiveTinsley.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition),
    [],
    'Own outgoing swing must never trigger SPSDefenseComponent AttackEventCheck',
  );
  assert.deepEqual(passiveTinsley.damageLedger.map(d => d.attackId), [2017, 2018]);

  //    When enemy 30001 move 3000101 hits at F101 (~1683ms) during Tinsley [0..30] (cast at 1500ms -> F11),
  //    SPSDefenseComponent +256 triggers State1 -> State2 counter (dmg=2020).
  const activeTinsley = runSimulation(
    {
      ...solo('15091012', { durationMs: 3200 }),
      enemy: { ...base.enemy, enemyId: '30001', atkOverride: 200 },
      enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [{ ...base.commands[0]!, id: 'a', characterId: '1509', skillId: '15091012', anchor: { type: 'world', timeMs: 1500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame }],
    },
    pack,
  );
  assert.deepEqual(
    activeTinsley.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition).map(e => e.detail),
    ['State1 -> State2'],
  );
  assert.ok(activeTinsley.damageLedger.some(d => d.attackId === 2020), 'Counter hit 2020 must fire in State2');

  // 2. Gratia 15022021 (ChainSkill): State4 AttackEventCheck [2..58] -> State3 ("以暴制暴")
  const gratiaBase: CombatScenario = {
    ...base,
    durationMs: 3500,
    initialSharedReactorEnergy: 100,
    roster: [{ ...base.roster[0]!, characterId: '1502', initialTags: [1000], initialReactorEnergy: 100 }],
    enemy: { ...base.enemy, enemyId: '30001', atkOverride: 200 },
    commands: [{ ...base.commands[0]!, id: 'g_chain', characterId: '1502', skillId: '15022021', anchor: { type: 'world', timeMs: 1500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame }],
  };
  const gratiaPassive = runSimulation({ ...gratiaBase, enemyScript: [] }, pack);
  assert.deepEqual(gratiaPassive.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition), []);
  const gratiaCounter = runSimulation(
    { ...gratiaBase, enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 0 }] },
    pack,
  );
  assert.deepEqual(
    gratiaCounter.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition).map(e => e.detail),
    ['State4 -> State3'],
  );

  // 3. Unit filter coverage: incoming_presim -> undefined; hitTypes/causerFilter enforced strictly.
  const cmd = base.commands[0]!;
  const presim: StateTransitionDef = { taskType: 'AttackEventCheck', targetState: 'State3', operands: { source: 'incoming_presim' } };
  assert.equal(evaluateBranch(presim, cmd, { incomingFieldHit: true }, {}, new Set()), undefined);
  const filtered: StateTransitionDef = {
    taskType: 'AttackEventCheck',
    targetState: 'State6',
    operands: { source: 'incoming_field', hitTypes: ['HEAVY'], causerFilter: 'NonSummonedOnly' },
  };
  assert.equal(evaluateBranch(filtered, cmd, { incomingFieldHit: true, incomingFromSummon: false }, {}, new Set()), undefined);
  assert.equal(evaluateBranch(filtered, cmd, { incomingFieldHit: true, incomingHitType: 'LIGHT', incomingFromSummon: false }, {}, new Set()), false);
  assert.equal(evaluateBranch(filtered, cmd, { incomingFieldHit: true, incomingHitType: 'HEAVY', incomingFromSummon: true }, {}, new Set()), false);
  assert.equal(evaluateBranch(filtered, cmd, { incomingFieldHit: true, incomingHitType: 'HEAVY', incomingFromSummon: false }, {}, new Set()), true);
});

test('H01 RangeCheck default GreaterThan + 1.0cm tolerance (0x94df660/0xa0febcc), same-frame conflict, customizer 6-shot parity', () => {
  // Munin 10014002 State2 order: Equal 800 -> State4, GreaterThan 800 -> State4, LessThan 800 -> State1.
  // With C++ ctor default RangeCheckErrorTolerance = 1.0f:
  //   d=798: |798-800|=2>1 (Equal F), 798>799 (GT F), 798<801 (LT T) -> State1
  //   d=799: |799-800|=1<=1 (Equal T) -> State4
  //   d=800: |800-800|=0<=1 (Equal T) -> State4
  //   d=801: |801-800|=1<=1 (Equal T) -> State4
  //   d=802: |802-800|=2>1 (Equal F), 802>799 (GT T) -> State4
  //   undefined -> timeout fallback F2 -> State1
  const sc = solo('10014002');
  for (const [horizontalDistanceCm, frame, target] of [
    [798, 1, 'State1'],
    [799, 1, 'State4'],
    [800, 1, 'State4'],
    [801, 1, 'State4'],
    [802, 1, 'State4'],
    [undefined, 2, 'State1'],
  ] as const) {
    const r = runSimulation({ ...sc, commands: [{ ...sc.commands[0]!, horizontalDistanceCm }] }, pack);
    const first = r.events.find(e => e.kind === SIM_EVENT_KIND.StateTransition);
    assert.deepEqual([first?.frame, first?.state], [frame, target], `d=${horizontalDistanceCm}`);
  }

  // Explicit toleranceCm=50 & NotEqual unit boundaries
  const cmd = base.commands[0]!;
  const ltTol50: StateTransitionDef = {
    taskType: 'RangeCheck',
    targetState: 'State7',
    operands: { rangeCm: 300, horizontal: true, comparison: 'LessThan', toleranceCm: 50 },
  };
  assert.equal(evaluateBranch(ltTol50, { ...cmd, horizontalDistanceCm: 349.9 }, false, {}, new Set()), true);
  assert.equal(evaluateBranch(ltTol50, { ...cmd, horizontalDistanceCm: 350 }, false, {}, new Set()), false);
  const neTol1: StateTransitionDef = {
    taskType: 'RangeCheck',
    targetState: 'State2',
    operands: { rangeCm: 500, horizontal: false, comparison: 'NotEqual', toleranceCm: 1 },
  };
  assert.equal(evaluateBranch(neTol1, { ...cmd, distanceCm: 501 }, false, {}, new Set()), false);
  assert.equal(evaluateBranch(neTol1, { ...cmd, distanceCm: 501.1 }, false, {}, new Set()), true);

  // A competing branch targeting State1 must not run after the first match to State4; customizer still fires 6 shots once.
  const shard = pack.chars['1001']!;
  const actions = shard.actions.map(a => a.slug !== 'munin_chargeshoot' ? a : {
    ...a,
    states: a.states.map(s => {
      const equal = s.transitions?.find(t => t.operands?.comparison === 'Equal');
      return !equal ? s : { ...s, transitions: [equal, { ...equal, targetState: 'State1' }] };
    }),
  });
  const result = runSimulation(
    { ...sc, commands: [{ ...sc.commands[0]!, trigger: 'Hold', horizontalDistanceCm: 800, contactPolicy: CONTACT_POLICY.Whiff }] },
    { ...pack, chars: { ...pack.chars, '1001': { ...shard, actions } } },
  );
  assert.deepEqual(
    result.events.filter(e => e.kind === SIM_EVENT_KIND.StateTransition && e.frame === 1).map(e => e.state),
    ['State4'],
  );
  assert.equal(result.events.filter(e => e.kind === SIM_EVENT_KIND.CustomizerAttack).length, 6);
});

test('H01 ComplexConditionCheck precedence, SectorPreset::Any, namedField, and rejection codes 6/7', () => {
  const t: StateTransitionDef = {
    taskType: 'ComplexConditionCheck',
    targetState: 'State2',
    operands: {
      root: 4,
      nodes: [
        ['resource', 'TeamStamina', 1],
        ['input', 'LK_Key_LeftShift', 'Pressed'],
        ['And', 0, 1],
        ['unknown'],
        ['Or', 2, 3],
      ],
    },
  };
  const cmd = base.commands[0]!;
  assert.equal(evaluateBranch(t, cmd, false, { TeamStamina: 1 }, new Set(), { key: 'LK_Key_LeftShift', trigger: 'Pressed' }), true);
  assert.equal(evaluateBranch(t, cmd, false, { TeamStamina: 0 }, new Set()), undefined);

  // SectorPreset::Any (-1) matches any sector index under matching coordinate mode
  const anySector: StateTransitionDef = {
    taskType: 'ComplexConditionCheck',
    targetState: 'State4',
    operands: { root: 0, nodes: [['sector', 'Character', -1]] },
  };
  assert.equal(evaluateBranch(anySector, { ...cmd, moveSector: { mode: 'Character', index: 3 } }, false, {}, new Set()), true);
  assert.equal(evaluateBranch(anySector, { ...cmd, moveSector: { mode: 'Camera', index: 0 } }, false, {}, new Set()), undefined);

  // Rejection code 6 (REJ_6_POSTURE_OR_DEFUSE_GATE): Bentham 10086101 rejected without PreDefuse, accepted with preDefuse=true
  const rej6 = runSimulation(solo('10086101'), pack);
  assert.equal(rej6.commandOutcomes.a?.status, 'rejected');
  assert.equal(rej6.commandOutcomes.a?.reasonCode, GATE_REJECTION.PostureDefuseGate);
  const ok6 = runSimulation({ ...solo('10086101'), commands: [{ ...solo('10086101').commands[0]!, preDefuse: true }] }, pack);
  assert.equal(ok6.commandOutcomes.a?.status, 'accepted');

  // Rejection code 7 (REJ_7_EXTRA_STATE_MISMATCH): Ashley 15013002 derived finisher rejected outside transformation
  const rej7 = runSimulation(solo('15013002'), pack);
  assert.equal(rej7.commandOutcomes.a?.status, 'rejected');
  assert.equal(rej7.commandOutcomes.a?.reasonCode, GATE_REJECTION.DerivedStateRequired);
});

test('P1 command observations survive DSL and short links', async () => {
  const sc = solo('10086101');
  const cmd = {
    ...sc.commands[0]!,
    horizontalDistanceCm: 0,
    distanceCm: 25,
    preDefuse: true,
    moveSector: { mode: 'Camera' as const, index: 3 },
  };
  const scenario = { ...sc, commands: [cmd] };
  const catalog = dslCatalogFromPack(pack);
  const parsed = parseDslToScenario(scenarioToDsl(scenario, catalog), sc, catalog);
  assert.ok(parsed.ok, JSON.stringify(parsed.diagnostics));
  const link = await decodeScenarioFromShareHash(await encodeScenarioToShareHash(scenario));
  assert.ok(link.ok);
  for (const c of [link.scenario.commands[0], parsed.scenario?.commands[0]]) {
    assert.deepEqual([c?.horizontalDistanceCm, c?.distanceCm, c?.preDefuse, c?.moveSector], [0, 25, true, cmd.moveSector]);
  }
});

test('H03 binary-verified 30014/30015 (SPSSCSAIComponent sub_9CD0CD8): mode 0 add, mode 1 mul, once-guard & absent SCS warning', () => {
  // 1. Direct SkillCooldownManager + real AffixVm atoms (110670/110672 for 30014, 100640/100650 for 30015)
  const cd = new SkillCooldownManager();
  cd.configureScsCooldown(10, true);
  const vm = new AffixVm(pack.affixIr);
  vm.registerActorAffix('scs_1', '10064'); // 30015[@1, 1, 0.7]
  vm.registerActorAffix('scs_1', '10065'); // 30015[@1, 1, 0.5]
  const dummyHost: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs: new SPBuffSystem(pack.core.buffs),
    rng: new SplitMix64(1n),
    getTeamRosterIds: () => ['scs_1'],
    getFrontActorId: () => 'scs_1',
    getEnemyIds: () => ['enemy'],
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
    modifyScsAttackCooldown: (_aid, isMul, onceOnly, val) => cd.modifyScsAttackCooldown(isMul, onceOnly, val),
  };
  // Once (10000) fires 100640 (10 * 0.7 = 7.0, sets hasReducedCdOnce=true), then 100650 (onceOnly=true) is blocked!
  vm.dispatchEvent({ kind: 'Once', sourceId: 'scs_1', targetId: 'scs_1' }, dummyHost);
  assert.equal(cd.getScsCooldownState()?.attackSkillCdSec, 7);
  assert.equal(cd.getScsCooldownState()?.hasReducedCdOnce, true);

  // 30014 (onceFlag=0, repeatable) still runs even after hasReducedCdOnce=true, clamps at 0, and supports +5 restore:
  assert.equal(cd.modifyScsAttackCooldown(false, false, -5), true); // 7 - 5 = 2
  assert.equal(cd.getScsCooldownState()?.attackSkillCdSec, 2);
  assert.equal(cd.modifyScsAttackCooldown(false, false, -5), true); // max(0, 2 - 5) = 0
  assert.equal(cd.getScsCooldownState()?.attackSkillCdSec, 0);
  assert.equal(cd.modifyScsAttackCooldown(false, false, 5), true);  // 0 + 5 = 5
  assert.equal(cd.getScsCooldownState()?.attackSkillCdSec, 5);

  // SCS cooldown timer ticks on Actor Clock 2 (skips start frame, freezes on HitStop actorDt=0)
  cd.startScsCooldown(10);
  cd.tick(0.5, 10); // same start frame -> skipped
  assert.equal(cd.getScsCooldownState()?.remainingSec, 5);
  cd.tick(0, 11);   // HitStop -> frozen
  assert.equal(cd.getScsCooldownState()?.remainingSec, 5);
  cd.tick(1.5, 12); // advances
  assert.equal(cd.getScsCooldownState()?.remainingSec, 3.5);

  // 2. Standard playable hero without SPSSCSAIComponent emits SCS_COMPONENT_ABSENT per atom and never mutates player CDs
  const r = runSimulation(
    {
      ...base,
      durationMs: 17000,
      roster: [{ ...base.roster[0]!, affixIds: ['10064', '10065', '11067'] }],
    },
    pack,
  );
  assert.deepEqual(
    r.issues.filter(i => i.code === 'SCS_COMPONENT_ABSENT').map(i => i.path).sort(),
    [
      'affixes.10064.atoms.100640',
      'affixes.10065.atoms.100650',
      'affixes.11067.atoms.110670',
      'affixes.11067.atoms.110671',
      'affixes.11067.atoms.110672',
    ],
  );
});

test('H03 two simultaneous cooldowns: targeted selector & 30018 clamp/revert, floor=0, off-field background & HitStop freeze', () => {
  const cd = new SkillCooldownManager();
  const actions = pack.chars['1001']!.actions;
  const skillAct = actions.find(x => x.skillIds.includes('10014002'))!;
  const ultAct = actions.find(x => x.skillIds.includes('10013001'))!;
  cd.start('10014002', 5, 1);
  cd.start('10013001', 10, 1);

  // Start frame skipped (sub_9BC0D68)
  cd.tick(1, 1);
  assert.deepEqual([cd.remaining('10014002'), cd.remaining('10013001')], [5, 10]);

  // Explicit selector deduplicates [skillAct, skillAct] and modifies ONLY SelfSkill, leaving Ultimate untouched
  cd.reduceSelected(skillAct.primarySkillType, 2, [skillAct, skillAct, ultAct]);
  cd.reduceSelected('0', 5, actions);
  cd.reduceSelected('1', 0.7, actions);
  assert.deepEqual([cd.remaining('10014002'), cd.remaining('10013001')], [3, 10]);

  // HitStop (actorDt = 0) freezes BOTH cooldowns
  cd.tick(0, 2);
  assert.deepEqual([cd.remaining('10014002'), cd.remaining('10013001')], [3, 10]);

  // Opcode 30018 (ModifySkillMaxCD) on SkillType_Ultimate clamps ONLY Ultimate (10 * 0.5 = 5), leaves SelfSkill untouched
  cd.addCooldownModifier('SkillType_Ultimate', 1, -0.5);
  cd.applyMaxCooldownClamp('SkillType_Ultimate', actions);
  assert.deepEqual([cd.remaining('10014002'), cd.remaining('10013001')], [3, 5]);
  assert.equal(cd.resolveEffectiveCooldown('10013001', 'SkillType_Ultimate', 10), 5);
  cd.removeCooldownModifier('SkillType_Ultimate', 1, -0.5);
  assert.equal(cd.resolveEffectiveCooldown('10013001', 'SkillType_Ultimate', 10), 10);

  // Floor at 0 on excess reduction
  cd.tick(0.5, 3);
  cd.reduceSelected('10014002', 5, [skillAct]);
  assert.equal(cd.remaining('10014002'), 0);
  assert.equal(cd.remaining('10013001'), 4.5);

  // Full simulation verification: off-field background cooldown continues ticking after switching characters
  const squad = buildPresetScenario('m3a-full-squad-4char', pack);
  const bgRun = runSimulation(
    {
      ...squad,
      resourcePolicy: RESOURCE_POLICY.FreeSandbox,
      durationMs: 20500,
      roster: squad.roster.slice(0, 2).map(m => ({ ...m, initialPermanentLiquid: 120 })),
      commands: [
        { id: 'u1', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'u2_early', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 10000 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'u3_ready', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 19500 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
      switchCommands: [
        { timeMs: 5000, toCharacterId: '1502' },
        { timeMs: 9500, toCharacterId: '1001' },
        { timeMs: 10500, toCharacterId: '1502' },
        { timeMs: 19000, toCharacterId: '1001' },
      ],
    },
    pack,
  );
  assert.equal(bgRun.commandOutcomes.u1?.status, 'accepted');
  assert.equal(bgRun.commandOutcomes.u2_early?.reasonCode, GATE_REJECTION.CooldownActive);
  assert.equal(bgRun.commandOutcomes.u3_ready?.status, 'accepted', 'Off-field Ultimate CD must finish ticking in background');
});

test('C3b separate copies, slot replacement, provenance sum, enchant dedupe, exclusivity, import and replay', async () => {
  const quick = createAllC0S1QuickBox(pack, buildLoadoutCatalogFromPack(pack));
  const type = 'ATK_FinalDamage_Add_Rate';
  const gear: ExactSubGearInstance = {
    instanceId: 'a',
    suitId: 1,
    slot: 1,
    rarity: 5,
    level: 70,
    refineLevel: 0,
    subAttrOverride: { type, baseValue: 1234 },
    customSubStats: [{ type, value: 50 }],
  };
  const copy = structuredClone(gear);
  const box = {
    ...quick,
    mode: 'exact' as const,
    exactSubGears: [gear, { ...copy, instanceId: 'b', subAttrOverride: { type, baseValue: 900 } }],
  };
  const raw = serializePlayerBoxProfile({ box, name: 'test', id: 'test', updatedAt: '2027-01-02' });
  const result = parsePlayerBoxProfileJson(raw);
  assert.ok(result.profile);
  assert.equal(parsePlayerBoxProfileJson(raw.replace('1234', 'null')).ok, false);
  const items = result.profile.box.exactSubGears;
  for (const [i, value] of [1234, 900].entries()) {
    const equipment = buildEquipmentFromExactInstances(undefined, [items[i]!, items[1 - i]!])!;
    assert.equal(equipment.subs?.length, 1);
    assert.equal(equipment.customSubStats?.length, 1);
    const { graph, breakdowns } = buildCharacterAttributeGraphWithBreakdown({
      baseStats: pack.chars['1001']!.baseStats,
      level: 80,
      breakLevel: 6,
      charGrowthTable: pack.core.characterLevelGrowth,
      equipment,
      coreEquipment: pack.core.equipment,
    });
    assert.equal(graph.getRateBp(type), value + 50);
    // Provenance sum matches total attribute value with zero double-counting
    const srcSum = (breakdowns[type]?.sources ?? []).reduce((acc, s) => acc + s.value, 0);
    assert.equal(srcSum, value + 50);
    const sc = { ...base, roster: [{ ...base.roster[0]!, equipment }] };
    assert.equal(
      validateScenarioAgainstBox(sc, box, pack, { assignedInstances: { subGearInstanceIds: [items[i]!.instanceId] } }).ok,
      true,
    );
    assert.equal(
      validateScenarioAgainstBox(sc, box, pack, { assignedInstances: { subGearInstanceIds: [items[1 - i]!.instanceId] } }).ok,
      false,
    );
    const link = await decodeScenarioFromShareHash(await encodeScenarioToShareHash(sc));
    assert.ok(link.ok);
    assert.deepEqual(link.scenario.roster[0]?.equipment, equipment);
    assert.equal(runSimulation(link.scenario, pack).metrics.totalPopupDamage, runSimulation(sc, pack).metrics.totalPopupDamage);
  }
});

test('C3b save and reload validates before migration, preserving malformed rows and raw text', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>();
  const key = 'sp-combat-sim-boxes-v1';
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  });
  try {
    const box = createAllC0S1QuickBox(pack, buildLoadoutCatalogFromPack(pack));
    const profile = { id: 'valid', updatedAt: '2027-01-02', name: 'test', box };
    store.set(key, '{bad');
    await savePlayerBoxProfile(profile);
    assert.equal(store.get(key + ':backup:raw'), '{bad');
    const invalid = { ...profile, id: 'bad', box: { ...box, exactSubGears: 'unexpected' } };
    store.set(key, JSON.stringify([invalid, profile]));
    const rows = await listPlayerBoxProfiles();
    assert.deepEqual(rows.map(p => p.id), ['valid']);
    assert.equal(store.get(key + ':backup:bad'), JSON.stringify(invalid));
    assert.equal(store.get(key), JSON.stringify([invalid, profile]));
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
