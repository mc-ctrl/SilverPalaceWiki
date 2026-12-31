import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadCombatPackFromDisk } from './combat-cli.ts';
import { fetchCombatJson } from '../src/combat/fetch.ts';
import {
  AttributeGraph,
  buildPresetScenario,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  diffSimulationRuns,
  executeCandidateEvalBatch,
  executeMonteCarloChunk,
  LazyShardPackManager,
  mergeMonteCarloChunks,
  partitionMonteCarloJobs,
  runSimulation,
  runMonteCarloSimulation,
  SkillCooldownManager,
  type CombatScenario,
} from '../src/combat/index.ts';

const pack = loadCombatPackFromDisk();
const preset = (id: string) => buildPresetScenario(id, pack);
const base = preset('munin-synth-1568');
const run = (s: CombatScenario) => runSimulation(s, pack);
const first = base.commands[0]!;
const member = base.roster[0]!;

test('H01 Lisa magazine checks, cached release, paired task layers', () => {
  const s = preset('m3a-kaboom-focus');
  function focus(rounds: number, holdDurationMs?: number, constellation = 1) {
    const result = run({
      ...s,
      initialTeamResources: { Depot10091002: rounds },
      roster: [{ ...s.roster[0]!, constellation }],
      commands: [{ ...s.commands[1]!, anchor: { type: 'world', timeMs: 0 }, holdDurationMs }],
    });
    assert.equal(result.metrics.acceptedCommands, 1);
    assert.ok(result.issues.some((i) => i.code === 'PARTIAL_SKILL_MODEL'));
    return result;
  }
  const state = (n: number, ms?: number) =>
    focus(n, ms).events.find((e) => e.kind === 'STATE_TRANSITION')?.state;
  assert.equal(state(0), 'State3');
  assert.equal(state(2), 'State2');
  assert.equal(state(3, 300), 'State3');
  assert.equal(state(3, 1500), 'State2');
  assert.equal(state(3), undefined);
  assert.equal(focus(3).finalTeamResources.Depot10091002, 0);
  for (const c of [1, 6])
    assert.equal(focus(3, undefined, c).damageLedger.filter((d) => d.attackId === 1388).length, 9);
});

test('H02 explicit window [12,17), all whiff, independent summons', () => {
  for (const contactFrame of [undefined, 1, 12, 16, 17, 99]) {
    const r = run({
      ...base,
      commands: [{ ...first, contactPolicy: CONTACT_POLICY.ExplicitFrame, contactFrame }],
    });
    if (contactFrame === 12 || contactFrame === 16)
      assert.equal(r.damageLedger[0]?.actorLocalFrame, contactFrame);
    else assert.equal(r.status, 'invalid_scenario');
  }
  for (const { id } of COMBAT_PRESET_LIST) {
    const s = preset(id);
    const r = run({ ...s, commands: s.commands.map((c) => ({ ...c, contactPolicy: CONTACT_POLICY.Whiff })) });
    assert.equal(r.status, 'ok', id);
    assert.equal(r.metrics.totalPopupDamage, 0, id);
  }
  const s = preset('m3b-bentham-enforcers');
  assert.equal(
    run({ ...s, commands: s.commands.map((c) => ({ ...c, contactPolicy: CONTACT_POLICY.SummonOnly })) })
      .metrics.totalHits,
    114,
  );
});

test('H03 contact grants, positive-to-zero kill, lock, isolated cooldown', () => {
  const r = run(base);
  assert.equal(r.energyByActor?.['1001'], 1.8334);
  assert.equal(r.permanentLiquidByActor?.['1001'], 0.7334);
  for (const lockOneHp of [true, false]) {
    const result = run({
      ...base,
      enemy: { ...base.enemy, maxHp: 1, lockOneHp },
      roster: [
        {
          ...member,
          disableDefaultAffixes: false,
          motive: { motiveId: 12032002, level: 80, breakLevel: 6, refineLevel: 1 },
        },
      ],
      commands: [first, { ...first, id: 'second', anchor: { type: 'world', timeMs: 3500 } }],
      durationMs: 5000,
    });
    // B04: Dead finite-HP target (lockOneHp=false) receives lethal hit 1 only; lockOneHp=true keeps taking hit 2
    assert.equal(result.metrics.totalHits, lockOneHp ? 2 : 1);
    assert.equal(
      result.events.filter((e) => e.kind === 'BUFF_ACQUIRED' && e.detail?.includes('buff=730001')).length,
      lockOneHp ? 0 : 1,
    );
  }
  const cd = new SkillCooldownManager();
  cd.start('one', 4, 1);
  cd.start('two', 4, 1);
  cd.reduce('one', 2);
  assert.deepEqual([cd.remaining('one'), cd.remaining('two')], [2, 4]);
});

test('H04 reject fractional or unavailable levels, clamp writeback and lock', () => {
  for (const patch of [
    { skillLevels: { basic: 1.5 } },
    { skillLevels: { basic: 999 } },
    { level: 80, breakLevel: 0 },
  ])
    assert.equal(run({ ...base, roster: [{ ...member, ...patch }] }).status, 'invalid_scenario');
  const g = new AttributeGraph();
  g.setBaseFixed('ATK', 1000000);
  g.configureBounds('ATK', 0, 110);
  g.addPctInBp('ATK', 2000);
  assert.equal(g.getCombatFloat('ATK'), 110);
  g.setLocked('ATK', true);
  g.addPctInBp('ATK', -1000);
  g.setLocked('ATK', false);
  assert.equal(g.getCombatFloat('ATK'), 110);
  g.addPctInBp('ATK', -1000);
  assert.equal(g.getCombatFloat('ATK'), 100);
});

test('H05 shard resistance, explicit zero and idle recovery', () => {
  assert.equal(run(base).metrics.totalPopupDamage, 166);
  const r = run({ ...base, durationMs: 30000, enemy: { ...base.enemy, elementResOverride: undefined } });
  assert.equal(r.metrics.totalPopupDamage, 150);
  assert.equal(r.enemyState.poise.currentStun, 0);
  assert.equal(r.enemyState.poise.currentStagger, 0);
});

test('H06 measured cancel intervals and parent actor clock', () => {
  const s = preset('munin-na1-na2-f22');
  for (const fps of [30, 60, 120] as const)
    for (const contactPolicy of [CONTACT_POLICY.FirstValidFrame, CONTACT_POLICY.Whiff]) {
      const r = run({ ...s, fps, commands: [{ ...s.commands[0]!, contactPolicy }, s.commands[1]!] });
      assert.equal(r.cancelWindows?.[1]?.[0]?.startMs, r.commandOutcomes.na2?.worldMs);
    }
  const squad = preset('m3a-full-squad-4char');
  const r = run({
    ...squad,
    commands: [
      squad.commands[0]!,
      {
        ...squad.commands.find((c) => c.id === 'g_e')!,
        anchor: { type: 'relative', afterCmdId: 'm_na1', localFrame: 22 },
      },
    ],
    switchCommands: [{ timeMs: 350, toCharacterId: '1502' }],
  });
  assert.equal(r.commandOutcomes.g_e?.status, 'accepted');
  assert.equal(r.commandOutcomes.g_e?.worldMs, 516.667);
});

test('H07 heterogeneous batch order and partition invariance', () => {
  const b = {
    ...base,
    roster: [{ ...member, panelOverrides: { ...member.panelOverrides, ATK: 3328.7172 } }],
  };
  for (const list of [
    [base, b, b, base],
    [b, base, b, base],
  ])
    for (const w of [1, 2, 4]) {
      const results = Array.from({ length: w }, (_, i) =>
        executeCandidateEvalBatch(list.slice((i * 4) / w, ((i + 1) * 4) / w), pack),
      ).flat();
      assert.deepEqual(
        results.map((r) => r.totalPopupDamage),
        list.map((s) => run(s).metrics.totalPopupDamage),
      );
    }
});

test('H08 timing equality does not mask numeric divergence', () => {
  const a = run(base),
    b = run({ ...base, critPolicy: CRIT_POLICY.ForcedCrit });
  assert.equal(a.fingerprint, b.fingerprint);
  assert.equal(diffSimulationRuns(a, a).equal, true);
  assert.match(diffSimulationRuns(a, b).reason, /ledger/);
});

test('H09 CLI shared presets and fail-closed parsing', () => {
  const cli = fileURLToPath(new URL('combat-cli.ts', import.meta.url));
  const exec = (...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args, '--json'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  for (const { id } of COMBAT_PRESET_LIST) {
    const out = exec('--preset', id);
    assert.equal(out.status, 0, id);
    const parsed = JSON.parse(out.stdout);
    assert.deepEqual(parsed.scenario, JSON.parse(JSON.stringify(preset(id))));
    assert.deepEqual(parsed.damageLedger, JSON.parse(JSON.stringify(run(preset(id)).damageLedger)));
  }
  assert.notEqual(exec('--preset', 'unknown').status, 0);
  assert.notEqual(exec('--mc', '0').status, 0);
  assert.notEqual(
    exec('--scenario', fileURLToPath(new URL('../package.json', import.meta.url)), '--mc', '3').status,
    0,
  );
});

test('H10 expected crit is not a proc, MC break samples match chunk merge', () => {
  const expected = run({
    ...base,
    critPolicy: CRIT_POLICY.ExpectedValue,
    roster: [{ ...member, panelOverrides: { ...member.panelOverrides, ATK_CriticalChance: 1 } }],
  });
  assert.equal(expected.metrics.critHits, 0);
  assert.ok(expected.damageLedger[0]!.breakdown.critMult > 1);
  for (const maxStun of [10, 1000]) {
    const s = { ...base, enemy: { ...base.enemy, maxStunOverride: maxStun } };
    const mc = runMonteCarloSimulation(s, pack, 8);
    const chunks = partitionMonteCarloJobs(s.seed, 8, 4).map((job) => executeMonteCarloChunk(s, pack, job));
    assert.deepEqual(mergeMonteCarloChunks(chunks.reverse(), s.seed, 0).firstBreak, mc.firstBreak);
    assert.equal(mc.firstBreak?.unbrokenRatio, maxStun === 10 ? 0 : 1);
  }
});

test('H11 published byte digest, stale response, ID mismatch, missing and retry', async () => {
  const bytes = JSON.stringify(pack.chars['1001']);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const data = (s: string) => 'data:application/json,' + encodeURIComponent(s);
  await assert.rejects(fetchCombatJson(data(bytes + ' '), hash), /SHA-256/);
  assert.deepEqual(await fetchCombatJson(data(bytes), hash), pack.chars['1001']);
  const fixtures: Record<string, unknown> = { manifest: pack.manifest, core: pack.core, affix: pack.affixIr };
  const mgr = new LazyShardPackManager(async <T>(url: string) => {
    if (!fixtures[url]) throw new Error('404');
    return fixtures[url] as T;
  });
  await mgr.initPack({
    manifest: 'manifest',
    core: 'core',
    affixIr: 'affix',
    chars: { 1001: 'char' },
    enemies: {},
  });
  await assert.rejects(mgr.ensureShards(['1001'], []), /404/);
  fixtures.char = { ...pack.chars['1001'], characterId: '9999' };
  await assert.rejects(mgr.ensureShards(['1001'], []), /Invalid/);
  assert.deepEqual(mgr.getLoadedCharIds(), []);
  fixtures.char = pack.chars['1001'];
  await mgr.ensureShards(['1001'], []);
  assert.deepEqual(mgr.getLoadedCharIds(), ['1001']);
});
