import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  GATE_REJECTION,
  RNG_MODE,
  SIM_EVENT_KIND,
  SkillCooldownManager,
  checkTeamResourceGate,
  diffSimulationRuns,
  runSimulation,
  type CombatScenario,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK: LoadedCombatPack = loadCombatPackFromDisk();

function muninBaseScenario(
  commands: CombatScenario['commands'],
  overrides?: Partial<CombatScenario>,
): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    seed: 20261229,
    durationMs: 3500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1 },
        initialTags: [501, 502],
      },
    ],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000 },
    commands,
    ...overrides,
  };
}

test('P1 Munin 10011011 -> 10011021 exact cancel boundaries: F21 reject, F22 pass, F89 pass, F90 reject', () => {
  const runAtFrame = (na2Frame: number) =>
    runSimulation(
      muninBaseScenario([
        {
          id: 'na1',
          characterId: '1001',
          skillId: '10011011',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
        {
          id: 'na2',
          characterId: '1001',
          skillId: '10011021',
          anchor: { type: 'relative', afterCmdId: 'na1', localFrame: na2Frame },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ]),
      PACK,
    );

  const r21 = runAtFrame(21);
  assert.equal(r21.status, 'ok');
  assert.equal(r21.commandOutcomes['na1']?.status, 'accepted');
  assert.equal(r21.commandOutcomes['na2']?.status, 'rejected');
  assert.equal(r21.commandOutcomes['na2']?.reasonCode, GATE_REJECTION.GroupLocked);

  const r22 = runAtFrame(22);
  assert.equal(r22.commandOutcomes['na2']?.status, 'accepted');
  assert.equal(r22.commandOutcomes['na2']?.actorLocalFrame, 22);

  const r89 = runAtFrame(89);
  assert.equal(r89.commandOutcomes['na2']?.status, 'accepted');
  assert.equal(r89.commandOutcomes['na2']?.actorLocalFrame, 89);

  const r90 = runAtFrame(90);
  assert.equal(r90.commandOutcomes['na2']?.status, 'rejected');
  assert.equal(r90.commandOutcomes['na2']?.reasonCode, GATE_REJECTION.DenyPreActive);
});

test('P1 Munin 10011011 move-cancel boundary: F39 rejected, F40 accepted', () => {
  const runMoveAt = (frame: number) =>
    runSimulation(
      muninBaseScenario([
        {
          id: 'na1',
          characterId: '1001',
          skillId: '10011011',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
        {
          id: 'move_cancel',
          characterId: '1001',
          kind: 'move',
          skillId: 'MOVE',
          anchor: { type: 'relative', afterCmdId: 'na1', localFrame: frame },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ]),
      PACK,
    );

  const r39 = runMoveAt(39);
  assert.equal(r39.commandOutcomes['move_cancel']?.status, 'rejected');
  assert.equal(r39.commandOutcomes['move_cancel']?.reasonCode, GATE_REJECTION.MoveCancelBlocked);

  const r40 = runMoveAt(40);
  assert.equal(r40.commandOutcomes['move_cancel']?.status, 'accepted');
  assert.ok(r40.events.some((e) => e.kind === SIM_EVENT_KIND.MoveCancelAccepted));
});

test('P1 resource strict-GT rule: positive resource equal to threshold rejects (TeamStamina=1 vs 1.01)', () => {
  // Direct unit check
  assert.equal(checkTeamResourceGate('TeamStamina', 1, 1, true).passed, false);
  assert.equal(
    checkTeamResourceGate('TeamStamina', 1, 1, true).code,
    GATE_REJECTION.ResourceStrictGtFailed,
  );
  assert.equal(checkTeamResourceGate('TeamStamina', 1, 1.01, true).passed, true);

  // End-to-end with Munin step_f (10016004: NeedTag=501, TeamStamina required=1)
  const stepCmd: CombatScenario['commands'] = [
    {
      id: 'step_f',
      characterId: '1001',
      skillId: '10016004',
      anchor: { type: 'world', timeMs: 0 },
      contactPolicy: CONTACT_POLICY.Whiff,
    },
  ];

  const rEqual = runSimulation(
    muninBaseScenario(stepCmd, { initialTeamResources: { TeamStamina: 1 } }),
    PACK,
  );
  assert.equal(rEqual.commandOutcomes['step_f']?.status, 'rejected');
  assert.equal(
    rEqual.commandOutcomes['step_f']?.reasonCode,
    GATE_REJECTION.ResourceStrictGtFailed,
  );
  assert.equal(
    rEqual.events.some((e) => e.kind === SIM_EVENT_KIND.ResourceConsumed),
    false,
    'Rejected skill must not consume resources',
  );

  const rGreater = runSimulation(
    muninBaseScenario(stepCmd, { initialTeamResources: { TeamStamina: 1.5 } }),
    PACK,
  );
  assert.equal(rGreater.commandOutcomes['step_f']?.status, 'accepted');
  assert.equal(
    rGreater.events.some((e) => e.kind === SIM_EVENT_KIND.ResourceConsumed),
    true,
  );
});

test('P1 cancel before hit window leaves zero residual body hits from cancelled skill', () => {
  // NA1 attack 1568 starts at F12; cancel NA1 with Ultimate (10013001, pass [[0, 138]]) at F8
  const baseSc = muninBaseScenario([
    {
      id: 'na1',
      characterId: '1001',
      skillId: '10011011',
      anchor: { type: 'world', timeMs: 0 },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    },
    {
      id: 'ult_cancel',
      characterId: '1001',
      skillId: '10013001',
      anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 8 },
      contactPolicy: CONTACT_POLICY.Whiff,
    },
  ]);
  const res = runSimulation(
    {
      ...baseSc,
      roster: [{ ...baseSc.roster[0]!, initialPermanentLiquid: 120 }],
    },
    PACK,
  );

  assert.equal(res.commandOutcomes['na1']?.status, 'accepted');
  assert.equal(res.commandOutcomes['ult_cancel']?.status, 'accepted');
  const hitsFrom1568 = res.events.filter(
    (e) => e.kind === SIM_EVENT_KIND.HitContact && e.attackId === 1568,
  );
  assert.equal(hitsFrom1568.length, 0, 'Cancelled NA1 must produce zero residual hits from 1568');
});

test('P1 dual-clock HitStop shifts world time of relative-anchored NA2 while Clock 1 stays 1.0x', () => {
  const build = (policy: CombatScenario['commands'][number]['contactPolicy']) =>
    runSimulation(
      muninBaseScenario([
        {
          id: 'na1',
          characterId: '1001',
          skillId: '10011011',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: policy,
        },
        {
          id: 'na2',
          characterId: '1001',
          skillId: '10011021',
          anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 22 },
          contactPolicy: policy,
        },
      ]),
      PACK,
    );

  const whiffRun = build(CONTACT_POLICY.Whiff);
  const hitRun = build(CONTACT_POLICY.FirstValidFrame);

  assert.equal(whiffRun.metrics.hitStopCount, 0);
  assert.ok(hitRun.metrics.hitStopCount >= 1, '1568 hit must apply Fcurve_HitFrozen_Slash HitStop');
  assert.ok(
    hitRun.metrics.totalActorTimeLostToHitStopMs > 50,
    `Expected >50ms lost to 150ms slash hitstop, got ${hitRun.metrics.totalActorTimeLostToHitStopMs}ms`,
  );

  // Relative anchor @F22 stays at local frame 22, but fires strictly LATER in world time due to HitStop!
  assert.equal(whiffRun.commandOutcomes['na2']?.actorLocalFrame, 22);
  assert.equal(hitRun.commandOutcomes['na2']?.actorLocalFrame, 22);
  assert.ok(
    (hitRun.commandOutcomes['na2']?.worldMs ?? 0) > (whiffRun.commandOutcomes['na2']?.worldMs ?? 0) + 50,
    'HitStop must push NA2 world timestamp later while preserving local frame F22',
  );

  // Clock 1 (SPCombatTimeManager) is strictly immune to PauseFrame!
  assert.equal(hitRun.metrics.finalCombatMs, hitRun.metrics.finalWorldMs);

  // Trace diff identifies exact first divergence (HIT_CONTACT on 1568)
  const diff = diffSimulationRuns(whiffRun, hitRun);
  assert.equal(diff.equal, false);
  assert.equal(diff.rightEvent?.kind, SIM_EVENT_KIND.HitContact);
  assert.equal(diff.rightEvent?.attackId, 1568);
});

test('P1 Layer 5 munin_1001 customizer fires 6 rapid shots on 10014002 and stops cleanly on cancel', () => {
  // 1. Uncancelled strafe (Whiff): 6 shots at 0.06s + 5 * 0.15s = 0.81s within 1200ms
  const whiffStrafe = runSimulation(
    muninBaseScenario(
      [
        {
          id: 'strafe',
          characterId: '1001',
          skillId: '10014002',
          trigger: 'Hold',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.Whiff,
        },
      ],
      { durationMs: 1200 },
    ),
    PACK,
  );
  const whiffShots = whiffStrafe.events.filter((e) => e.kind === SIM_EVENT_KIND.CustomizerAttack);
  assert.equal(whiffShots.length, 6, 'Whiff special strafe must fire exactly maxFireCount=6 shots');

  // 2. Uncancelled strafe (FirstValidFrame): 1620 HitFrozen_Self stretches 6 shots to ~1.92s within 2500ms
  const hitStrafe = runSimulation(
    muninBaseScenario(
      [
        {
          id: 'strafe',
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
  const hitShots = hitStrafe.events.filter((e) => e.kind === SIM_EVENT_KIND.CustomizerAttack);
  assert.equal(hitShots.length, 6, 'Hit special strafe must fire all 6 shots within 2500ms');
  assert.ok(
    (hitShots[5]?.worldMs ?? 0) > (whiffShots[5]?.worldMs ?? 0) + 500,
    'HitStop on 1620 must noticeably extend world duration of 6-shot strafe',
  );

  // 3. Cancelled mid-strafe at 400ms by Ultimate (10013001) -> stops firing immediately (< 6 shots)
  const cancelBase = muninBaseScenario(
    [
      {
        id: 'strafe',
        characterId: '1001',
        skillId: '10014002',
        trigger: 'Hold',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.Whiff,
      },
      {
        id: 'ult',
        characterId: '1001',
        skillId: '10013001',
        anchor: { type: 'world', timeMs: 400 },
        contactPolicy: CONTACT_POLICY.Whiff,
      },
    ],
    { durationMs: 1500 },
  );
  const cancelledRun = runSimulation(
    {
      ...cancelBase,
      roster: [{ ...cancelBase.roster[0]!, initialPermanentLiquid: 120 }],
    },
    PACK,
  );
  const cancelledShots = cancelledRun.events.filter(
    (e) => e.kind === SIM_EVENT_KIND.CustomizerAttack,
  );
  assert.equal(cancelledRun.commandOutcomes['ult']?.status, 'accepted');
  assert.ok(
    cancelledShots.length >= 2 && cancelledShots.length < 6,
    `Cancelled strafe should stop mid-sequence, got ${cancelledShots.length} shots`,
  );
});

test('P1 30 FPS sub-stepping, cooldown frame-skip, and 100x repeatability determinism', () => {
  // Cooldown manager skips start frame and ticks on subsequent frames
  const cd = new SkillCooldownManager();
  cd.start('10014001', 1.0, 5);
  cd.tick(1 / 60, 5);
  assert.equal(cd.remaining('10014001'), 1.0, 'Cooldown must skip decrement on start frame');
  cd.tick(1 / 60, 6);
  assert.ok(cd.remaining('10014001') < 1.0, 'Cooldown must tick on frame > startFrame');

  // 30 FPS engine_tick automatically sub-steps to 2 substeps (~60 Hz)
  const scenario30 = muninBaseScenario(
    [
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
    { fps: 30, durationMs: 2000 },
  );
  const r30 = runSimulation(scenario30, PACK);
  assert.equal(r30.commandOutcomes['na2']?.status, 'accepted');
  assert.ok(r30.events.some((e) => e.subStep === 1), '30 FPS must produce subStep=1 (2 substeps/frame)');

  // 100 repeated runs must yield identical fingerprints
  const scenario60 = { ...scenario30, fps: 60 as const };
  const expectedFp = runSimulation(scenario60, PACK).fingerprint;
  for (let i = 0; i < 100; i++) {
    const cur = runSimulation(scenario60, PACK);
    assert.equal(cur.fingerprint, expectedFp, `Determinism broken at run #${i}`);
  }
});

test('P1 Node 24 CLI smoke test (--preset and --diff-preset JSON output)', () => {
  const cliPath = path.resolve(__dirname, 'combat-cli.ts');
  const outRaw = execFileSync(
    process.execPath,
    [cliPath, '--diff-preset', 'munin-f21-vs-f22', '--json'],
    { encoding: 'utf-8' },
  );
  const parsed = JSON.parse(outRaw) as {
    diff: { equal: boolean; firstDiffIndex: number | null };
    left: { rejectedCommands: number };
    right: { acceptedCommands: number };
  };
  assert.equal(parsed.diff.equal, false);
  assert.equal(parsed.left.rejectedCommands, 1);
  assert.equal(parsed.right.acceptedCommands, 2);
});
