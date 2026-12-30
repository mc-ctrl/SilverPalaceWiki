import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCombatPackFromDisk } from './combat-cli.ts';
import {
  COMBAT_PRESET_LIST,
  buildPresetScenario,
  runSimulation,
  runMonteCarloSimulation,
  validateManifest,
  optimizeRotationBeamSearch,
  buildTimelineVisualData,
  packTelemetryColumns,
  type SimEvent,
  type CombatScenario,
} from '../src/combat/index.ts';

const pack = loadCombatPackFromDisk();
const preset = (id: string) => buildPresetScenario(id, pack);
const base = preset('munin-synth-1568');

// Expected accepted count and required combat mechanisms (attack IDs or event names).
// The only intended rejection is the F21 boundary example. No preset skips a parent.
const expectations: Record<string, [number, ...(string | number)[]]> = {
  'munin-na1-na2-f22': [3, 1568, 1570, 1573],
  'munin-na1-na2-f21-reject': [1, 1568, 'COMMAND_REJECTED'],
  'munin-synth-1568': [1, 1568],
  'munin-c3-510013': [2, 1560, 'ABNORMAL_FINAL_STATE'],
  'munin-strafe-10014002': [1, 1620],
  'gratia-munin-30001': [3, 'TEAM_SHIELD_APPLIED', 'CHARACTER_SWITCH'],
  'gratia-c4-parry-30001': [2, 'PLAYER_DEFENSE_REACTION'],
  'enemy-30001-counter': [0, 'ENEMY_HIT_CONTACT'],
  'm3a-full-squad-4char': [6, 'TEAM_SHIELD_APPLIED', 'CHARACTER_SWITCH'],
  'm3a-hugin-strafe': [1, 1360],
  'm3a-firtho-bleed': [1, 1104],
  'm3a-lorin-strafe-dodge': [3, 'PLAYER_DEFENSE_REACTION'],
  'm3a-gucia-depot-transfer': [2, 1258],
  'm3a-kaboom-focus': [2, 1388, 1389],
  'm3b-alf-shotgun': [2, 4785, 4786],
  'm3b-argos-enhanced-e': [2, 'SUMMON_SPAWN', 528],
  'm3b-bentham-enforcers': [1, 'SUMMON_SPAWN', 760],
  'm3b-skink-darts': [2, 'SUMMON_SPAWN', 1943],
  'm3b-susan-traction': [2, 2007],
  'm3b-rex-hounds': [1, 1740],
  'm3b-multitarget-aoe': [3, 'CHARACTER_SWITCH', 'SUMMON_SPAWN'],
  'm3c-mixed-resonance-r05': [2, 'ABNORMAL_FINAL_STATE', 'CHARACTER_SWITCH'],
  'm3c-boss-rex-clash': [2, 'PLAYER_DEFENSE_REACTION', 1150],
  'm3c-boss-scorpion-poise': [2, 'ENEMY_HIT_CONTACT'],
  'm3c-reactor-synergy': [3, 1588, 1568, 1571],
  'm4a-grimm-1005': [3, 1233, 'SUMMON_SPAWN'],
  'm4a-cordelia-1011': [3, 912, 913],
  'm4a-morgane-1507': [3, 1513, 1514, 1509],
  'm4a-tinsley-1509': [5, 2038, 2039],
  'm4b-feys-1014': [2, 1039, 510141, 1066],
  'm4b-redrose-1504': [5, 'SUMMON_SPAWN', 1826],
  'm4c-ashley-1501': [4, 624, 626],
  'm4c-cynthia-1505': [7, 954, 955, 952],
};
test('M02 all presets admit the expected commands and trigger the stated mechanisms', () => {
  const admitted = new Set<string>();
  const ledgerActors = new Set<string>();
  for (const { id } of COMBAT_PRESET_LIST) {
    const [accepted, ...required] = expectations[id]!;
    const s = preset(id),
      r = runSimulation(s, pack);
    assert.equal(r.status, 'ok', id);
    for (const c of s.commands) if (r.commandOutcomes[c.id]?.status === 'accepted') admitted.add(c.characterId);
    for (const d of r.damageLedger) ledgerActors.add(d.actorId);
    const actual = r.metrics;
    assert.equal(r.damageLedger.reduce((sum, d) => sum + d.breakdown.popupDamage, 0), actual.totalPopupDamage, id);
    assert.equal(actual.acceptedCommands, accepted, id);
    assert.equal(actual.rejectedCommands, id === 'munin-na1-na2-f21-reject' ? 1 : 0, id);
    assert.equal(actual.skippedCommands, 0, id);
    assert.equal(actual.unreachedCommands, 0, id);
    for (const c of s.commands)
      assert.equal(
        r.commandOutcomes[c.id]?.status,
        id === 'munin-na1-na2-f21-reject' && c.id === 'na2' ? 'rejected' : 'accepted',
        id,
      );
    for (const trigger of required)
      assert.ok(
        typeof trigger === 'number'
          ? r.damageLedger.some((d) => d.attackId === trigger)
          : r.events.some((e) => e.kind === trigger),
        id + ' ' + trigger,
      );
    assert.equal(runSimulation(s, pack, { collectTrace: false }).metrics.totalEvents, r.events.length, id);
  }
  assert.deepEqual(admitted, new Set(Object.keys(pack.chars)));
  assert.deepEqual(ledgerActors, admitted);
});
test('M02 Feys consumes a release across state transitions', () => {
  const s = preset('m4b-feys-1014');
  const shots = (holdDurationMs: number) => {
    const r = runSimulation(
      { ...s, commands: s.commands.map((c, i) => (i ? c : { ...c, holdDurationMs })) },
      pack,
    );
    assert.equal(r.events.filter((e) => e.kind === 'INPUT_RELEASED').length, 1);
    return r.damageLedger.filter((d) => d.attackId === 1039).length;
  };
  assert.equal(shots(100), 0);
  assert.ok(shots(1400) > 0 && shots(1400) < shots(5000));
});
test('M03 dangling attack IDs fail both the manifest gate and runtime with provenance', () => {
  assert.deepEqual(pack.manifest.audit.missingDamageRefs, []);
  assert.equal(pack.core.summons?.Cynthia_SlingFlyer_White, undefined);
  assert.equal(
    validateManifest({ ...pack.manifest, audit: { ...pack.manifest.audit, missingDamageRefs: [964] } }).ok,
    false,
  );
  const attacks = { ...pack.core.attacks };
  delete attacks['1568'];
  const r = runSimulation(base, { ...pack, core: { ...pack.core, attacks } });
  assert.equal(r.status, 'guard_aborted');
  assert.ok(r.issues.some((i) => i.code === 'MISSING_ATTACK' && i.message.includes(base.commands[0]!.id)));
});
test('M04 frame guard is independent of trace and excludes incomplete MC samples', () => {
  const s: CombatScenario = {
    ...base,
    commands: Array.from({ length: 4100 }, (_, i) => ({ ...base.commands[0]!, id: 'cmd' + i })),
  };
  for (const collectTrace of [true, false]) {
    const r = runSimulation(s, pack, { collectTrace });
    assert.equal(r.status, 'guard_aborted');
    assert.equal(r.metrics.totalEvents, 4096);
    assert.match(r.issues[0]!.message, /Frame 1.*cmd4095/);
  }
  assert.throws(() => runMonteCarloSimulation(s, pack, 2), /Incomplete MC sample/);
});
test('M04 discard the unfinished ply on a slow evaluator deadline', async () => {
  let expired = false;
  const result = await optimizeRotationBeamSearch(
    base,
    pack,
    {
      depth: 3,
      beamWidth: 5,
      maxTimeMs: 25,
      afterCommandId: null,
      onDeadline: () => {
        expired = true;
      },
    },
    async () => new Promise(() => {}),
  );
  assert.equal(expired, true);
  assert.equal(result.incompleteReason, 'deadline_exceeded');
  assert.equal(result.partialSolution, true);
  assert.deepEqual(result.topK, []);
});
test('M05 state sampling, partial buff removal and R02 clock experiment', () => {
  const s = preset('gratia-munin-30001'),
    r = runSimulation(s, pack);
  const cols = packTelemetryColumns(s, { ...r, events: [] }).columns;
  assert.ok(Math.max(...cols.teamShield) > 0);
  assert.equal(Number(cols.teamShield.at(-1)!.toFixed(3)), r.teamShieldRemaining);
  assert.ok(Math.max(...cols.stun) > 0);
  assert.ok(Math.max(...cols.energy) > 0);
  const events: SimEvent[] = [3, 2, 0].map((stacks, i) => ({
    ...r.events[0]!,
    kind: i === 0 ? 'BUFF_ACQUIRED' : 'BUFF_REMOVED',
    detail: undefined,
    worldMs: i * 100,
    buffChange: { instanceId: 1, buffId: 42, stacks },
  }));
  const bars = buildTimelineVisualData(s, pack, { ...r, events }).buffSpans;
  assert.deepEqual(
    bars.map((b) => [b.startMs, b.endMs, b.maxStacks]),
    [
      [0, 100, 3],
      [100, 200, 2],
    ],
  );
  const speed = { ...base, roster: [{ ...base.roster[0]!, extraRatesBp: { AttackSpeedRatio: 5000 } }] };
  const firstHit = (applyAttackSpeed: boolean) =>
    runSimulation({ ...speed, applyAttackSpeed }, pack).damageLedger[0]!.worldMs;
  assert.ok(firstHit(true) < firstHit(false));
});

test('M05 contact crit overrides take precedence and survive sharing', async () => {
  const { encodeScenarioToShareHash, decodeScenarioFromShareHash } = await import('../src/combat/share.ts');
  const s = { ...base, applyAttackSpeed: true, commands: base.commands.map(c => ({ ...c, critHits: '1' })) };
  const decoded = await decodeScenarioFromShareHash(await encodeScenarioToShareHash(s), base.packHash);
  assert.ok(decoded.ok);
  assert.equal(decoded.scenario.applyAttackSpeed, true);
  assert.equal(runSimulation(decoded.scenario, pack).metrics.totalPopupDamage, 249);
  assert.equal(runSimulation(base, pack).metrics.totalPopupDamage, 166);
});
