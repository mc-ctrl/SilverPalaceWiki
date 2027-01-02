/**
 * Fourth Independent Review — P0 Remediation Regression Suite (A01, A02, A03).
 *
 * Covers every acceptance criterion from Docs/CombatSimulatorFourthIndependentReview.md §2 & §7.2:
 * - A01: Team 400 ms switch cooldown (30/60/120 FPS exact execution-frame boundaries, quantized 399->400ms,
 *        same-frame 2nd switch, A->B->C, A->B->A, rejection before exit/coaxial/buff/affix without refreshing CD,
 *        unSwitchable fail retry, HitStop & UltimateSpec raw worldDt immunity, coaxial start & rejection,
 *        force & Morgane F286 customizer exemptions, MC batch reset, optimizer candidate legality & compaction).
 * - A02: Ultimate PermanentLiquid & ChainSkill Reactor Energy payability gates & deduction
 *        (21 chars x 29 SkillType_Ultimate zero-prep rejection, Ashley 15013002/15013003 derived finishers,
 *        active weapon cost Munin Sword01=120 != EmptyHand=130, inclusive >= boundaries: cost-0.0001 / exact /
 *        excess / duplicate / rejected-by-other-gate zero deduction, personal 100 vs Hilbert shared 50 +
 *        7-element proportional deduction + tier boundaries 34/67, strict training vs free_sandbox mode,
 *        per-resource coaxial free scoping, share/JSON roundtrip & MC batch reset).
 * - A03: Enemy percentage True Damage sourceAttr dispatch (70101 70101011/70101017/70101018: 3391 3% & 3392 5%
 *        Target_MAXHP bidirectional controls vs enemy ATK & player HP, 3398 Normal ATK/DEF variance, shield & overkill).
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONTACT_POLICY,
  CRIT_POLICY,
  GATE_REJECTION,
  REACTOR_MODE,
  RESOURCE_POLICY,
  RNG_MODE,
  SIM_EVENT_KIND,
  TEAM_SWITCH_COOLDOWN_MS,
  buildPresetScenario,
  checkInclusiveResourceGate,
  compactRotationTimings,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  extractCandidateEvalMetric,
  getReactorTier,
  parseScenarioJson,
  runMonteCarloSimulation,
  runSimulation,
  type CharacterCombatShard,
  type CombatScenario,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK: LoadedCombatPack = loadCombatPackFromDisk();

function makeBaseSolo(
  characterId: string,
  skillId: string,
  memberOverrides?: Partial<CombatScenario['roster'][number]>,
  scenarioOverrides?: Partial<CombatScenario>,
): CombatScenario {
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  return {
    ...base,
    roster: [
      {
        ...base.roster[0]!,
        characterId,
        ...memberOverrides,
      },
    ],
    commands: [
      {
        ...base.commands[0]!,
        characterId,
        skillId,
      },
    ],
    ...scenarioOverrides,
  };
}

// ── A01: Team 400 ms Switch Cooldown ─────────────────────────────────────────

test('A01-1: Team 400ms switch CD across 30/60/120 FPS (exact frames, same-frame, 399->400ms quantization, A->B->C)', () => {
  assert.equal(PACK.core.switchCooldownMs, TEAM_SWITCH_COOLDOWN_MS);
  assert.equal(TEAM_SWITCH_COOLDOWN_MS, 400);

  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const roster = ['1001', '1502', '1006'].map((characterId) => ({
    ...base.roster[0]!,
    characterId,
  }));

  for (const fps of [30, 60, 120] as const) {
    const preBoundaryGap = Math.floor(400 - 1000 / fps);
    const expectedRem: Readonly<Record<number, number>> = {
      0: 400,
      1: Math.round((400 - 1000 / fps) * 1000) / 1000,
      200: 200,
      [preBoundaryGap]: Math.round((1000 / fps) * 1000) / 1000,
    };

    for (const gap of [0, 1, 200, preBoundaryGap, 400, 401]) {
      const r = runSimulation(
        {
          ...base,
          fps,
          durationMs: 900,
          roster,
          commands: [],
          switchCommands: [
            { timeMs: 100, toCharacterId: '1502' },
            { timeMs: 100 + gap, toCharacterId: '1006' },
          ],
        },
        PACK,
      );
      assert.equal(r.status, 'ok');
      const shouldPass = gap >= 400;
      assert.equal(
        r.metrics.acceptedSwitches,
        shouldPass ? 2 : 1,
        `fps=${fps} gap=${gap} acceptedSwitches mismatch`,
      );
      assert.equal(
        r.metrics.rejectedSwitches,
        shouldPass ? 0 : 1,
        `fps=${fps} gap=${gap} rejectedSwitches mismatch`,
      );
      if (!shouldPass) {
        const rejEv = r.events.find((e) => e.kind === SIM_EVENT_KIND.SwitchRejected);
        assert.ok(rejEv, `fps=${fps} gap=${gap} must emit SwitchRejected`);
        assert.equal(rejEv.reasonCode, GATE_REJECTION.SwitchCooldownActive);
        const remM = (rejEv.detail ?? '').match(/remainingMs=([0-9.]+)/);
        assert.ok(remM, `Missing remainingMs in ${rejEv.detail}`);
        const gotRem = Number(remM[1]);
        assert.ok(
          Math.abs(gotRem - expectedRem[gap]!) < 0.01,
          `fps=${fps} gap=${gap} expected remainingMs=${expectedRem[gap]}, got ${gotRem}`,
        );
      }
    }
  }

  // Execution-frame boundary: at 60 FPS, Switch 1 executes at F6 (100ms); Switch 2 input at 499ms
  // quantizes to F30 (500ms, execution delta = 400ms) -> MUST BE ACCEPTED (not falsely flagged early).
  const quantRun = runSimulation(
    {
      ...base,
      fps: 60,
      durationMs: 900,
      roster,
      commands: [],
      switchCommands: [
        { timeMs: 100, toCharacterId: '1502' },
        { timeMs: 499, toCharacterId: '1006' },
      ],
    },
    PACK,
  );
  assert.equal(quantRun.metrics.acceptedSwitches, 2);
  assert.equal(quantRun.metrics.rejectedSwitches, 0);
});

test('A01-2: A->B->A switch-back rejected, candidate legality=false, compaction guard, no side-effects & no CD refresh', () => {
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const duo = ['1001', '1502'].map((characterId) => ({ ...base.roster[0]!, characterId }));

  // 1. Review repro: 100ms switch out, 200ms switch back, 300ms Munin NA1
  const illegalBack: CombatScenario = {
    ...base,
    durationMs: 1200,
    roster: duo,
    switchCommands: [
      { timeMs: 100, toCharacterId: '1502' },
      { timeMs: 200, toCharacterId: '1001' },
    ],
    commands: [{ ...base.commands[0]!, anchor: { type: 'world', timeMs: 300 } }],
  };
  const backRes = runSimulation(illegalBack, PACK);
  assert.equal(backRes.metrics.acceptedSwitches, 1);
  assert.equal(backRes.metrics.rejectedSwitches, 1);
  assert.equal(backRes.commandOutcomes['na1']?.status, 'rejected');
  assert.equal(backRes.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.OffFieldNotFront);
  assert.equal(backRes.metrics.totalPopupDamage, 0);

  const metric = extractCandidateEvalMetric(illegalBack, backRes);
  assert.equal(metric.isLegal, false, 'Optimizer legality check MUST reject < 400ms switch-back');
  assert.equal(metric.rejectedSwitches, 1);

  // 2. Compaction with compactIdleSwitches must respect the 400ms shared switch CD
  const trio = ['1001', '1502', '1006'].map((characterId) => ({ ...base.roster[0]!, characterId }));
  const wideSwitchSc: CombatScenario = {
    ...base,
    durationMs: 4000,
    roster: trio,
    switchCommands: [
      { timeMs: 200, toCharacterId: '1502' },
      { timeMs: 1600, toCharacterId: '1006' },
    ],
    commands: [
      { id: 'c0', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'c1', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 300 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'c2', characterId: '1006', skillId: '10061011', anchor: { type: 'world', timeMs: 1800 }, contactPolicy: CONTACT_POLICY.Whiff },
    ],
  };
  const comp = compactRotationTimings(wideSwitchSc, PACK, {
    compactIdleSwitches: true,
    mode: 'shortest_time',
  });
  const compSws = comp.scenario.switchCommands ?? [];
  assert.equal(compSws.length, 2);
  assert.ok(
    compSws[1]!.timeMs - compSws[0]!.timeMs >= 400 - 1e-6,
    `Compacted switches must remain >= 400ms apart, got ${compSws[0]!.timeMs} -> ${compSws[1]!.timeMs}`,
  );
  const compReplay = runSimulation(comp.scenario, PACK);
  assert.equal(compReplay.metrics.rejectedSwitches, 0);
  assert.equal(compReplay.metrics.acceptedSwitches, 2);

  // 3. Rejection occurs BEFORE cast exit / coaxial / buffs / CharacterStageChanged AND does NOT refresh CD
  const noRefreshSc: CombatScenario = {
    ...base,
    durationMs: 1500,
    roster: trio,
    switchCommands: [
      { timeMs: 100, toCharacterId: '1502' }, // Accepted at 100ms -> CD until 500ms
      { timeMs: 300, toCharacterId: '1006' }, // Rejected (200ms remaining) -> MUST NOT exit 1502 cast or refresh CD
      { timeMs: 500, toCharacterId: '1006' }, // Exactly 400ms after Switch 1 (only 200ms after rejected Switch 2) -> MUST SUCCEED
    ],
    commands: [
      {
        id: 'gratia_e',
        characterId: '1502',
        skillId: '15022011',
        anchor: { type: 'world', timeMs: 150 },
        contactPolicy: CONTACT_POLICY.Whiff,
      },
    ],
  };
  const noRefreshRes = runSimulation(noRefreshSc, PACK);
  assert.equal(noRefreshRes.metrics.acceptedSwitches, 2);
  assert.equal(noRefreshRes.metrics.rejectedSwitches, 1);
  // At 300ms (rejected switch), Gratia's E cast MUST NOT exit or trigger coaxial
  assert.equal(
    noRefreshRes.events.some((e) => e.kind === SIM_EVENT_KIND.CastExit && Math.abs(e.worldMs - 300) < 20),
    false,
    'Rejected switch must NOT exit outgoing cast',
  );
  assert.equal(
    noRefreshRes.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered && Math.abs(e.worldMs - 300) < 20),
    false,
    'Rejected switch must NOT trigger coaxial window',
  );
  const swEvents = noRefreshRes.events.filter((e) => e.kind === SIM_EVENT_KIND.CharacterSwitch);
  assert.deepEqual(
    swEvents.map((e) => [e.worldMs, e.actorId]),
    [
      [100, '1502'],
      [500, '1006'],
    ],
  );
});

test('A01-3: unSwitchable retry, HitStop raw worldDt clock, coaxial CD, force & Morgane F286 exemptions, MC batch reset', () => {
  const baseDuo = buildPresetScenario('gratia-munin-30001', PACK);

  // 1. unSwitchable rejection does NOT start 400ms CD -> immediate retry after unSwitchable ends succeeds!
  const unswShard = PACK.chars['1502']!;
  const ultAct = unswShard.actions.find((a) => a.skillIds.includes('15023001'))!;
  const ultEntry = ultAct.states.find((s) => s.isEntry) ?? ultAct.states[0]!;
  const unswRange = ultEntry.cancelGates?.unSwitchable?.[0];
  assert.ok(unswRange, 'Expected unSwitchable window on Gratia Ult 15023001');
  const retryMs = Math.ceil(((unswRange[1] + 2) / 60) * 1000);
  // Pick a fail point close to the end of unSwitchable so retry is strictly < 400ms later
  const lateFailMs = Math.max(0, Math.floor(((unswRange[1] - 3) / 60) * 1000));
  assert.ok(retryMs - lateFailMs < 400 && retryMs > lateFailMs, `Expected retry gap < 400ms (${lateFailMs} -> ${retryMs})`);

  const retryRun = runSimulation(
    {
      ...baseDuo,
      durationMs: Math.max(4000, retryMs + 600),
      enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
      enemyScript: [],
      roster: [
        { ...baseDuo.roster[0]!, initialPermanentLiquid: 100 },
        baseDuo.roster[1]!,
      ],
      switchCommands: [
        { timeMs: lateFailMs, toCharacterId: '1001' },
        { timeMs: retryMs, toCharacterId: '1001' },
      ],
      commands: [
        { id: 'gratia_ult', characterId: '1502', skillId: '15023001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    },
    PACK,
  );
  assert.equal(retryRun.metrics.rejectedSwitches, 1);
  assert.equal(retryRun.metrics.acceptedSwitches, 1, 'Retry immediately after unSwitchable ends must succeed (< 400ms after failed switch)');
  assert.equal(
    retryRun.events.find((e) => e.kind === SIM_EVENT_KIND.SwitchRejected)?.reasonCode,
    'SWITCH_BLOCKED_UNSWITCHABLE',
  );

  // 2. HitStop immunity: Munin hits 30001 right after switching in (triggering PauseFrame HitStop on Clock 2);
  // Switch CD still expires at exact 400ms raw world time!
  const hitStopRun = runSimulation(
    {
      ...baseDuo,
      durationMs: 1200,
      enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
      enemyScript: [],
      switchCommands: [
        { timeMs: 100, toCharacterId: '1001' },
        { timeMs: 500, toCharacterId: '1502' }, // Exactly 400ms raw world time despite Munin 1568 HitStop!
      ],
      commands: [
        { id: 'm_na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 120 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    },
    PACK,
  );
  assert.ok(hitStopRun.metrics.hitStopCount >= 1, 'Expected Munin NA1 HitStop during switch CD window');
  assert.equal(hitStopRun.metrics.acceptedSwitches, 2, 'HitStop must not freeze raw worldDt switch CD');
  assert.equal(hitStopRun.metrics.rejectedSwitches, 0);

  // 3. Coaxial switch starts 400ms CD -> second switch 200ms later is rejected
  const coaxCdRun = runSimulation(
    {
      ...baseDuo,
      durationMs: 2000,
      enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
      enemyScript: [],
      switchCommands: [
        { timeMs: 500, toCharacterId: '1001' }, // Coaxial out of Gratia E -> starts 400ms CD
        { timeMs: 700, toCharacterId: '1502' }, // Only 200ms later -> REJECTED
      ],
      commands: [
        { id: 'gratia_e', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    },
    PACK,
  );
  assert.ok(coaxCdRun.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered));
  assert.equal(coaxCdRun.metrics.acceptedSwitches, 1);
  assert.equal(coaxCdRun.metrics.rejectedSwitches, 1);
  assert.equal(
    coaxCdRun.events.find((e) => e.kind === SIM_EVENT_KIND.SwitchRejected)?.reasonCode,
    GATE_REJECTION.SwitchCooldownActive,
  );

  // 4. Forced switch (`force: true`) bypasses CD AND does NOT start/reset CD
  const trio = [baseDuo.roster[0]!, baseDuo.roster[1]!, { ...baseDuo.roster[0]!, characterId: '1006' }];
  const forceRun = runSimulation(
    {
      ...baseDuo,
      durationMs: 1200,
      enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
      enemyScript: [],
      roster: trio,
      commands: [],
      switchCommands: [
        { timeMs: 100, toCharacterId: '1001', force: true }, // Force switch: does NOT start CD
        { timeMs: 200, toCharacterId: '1006' }, // Normal switch 100ms later: MUST SUCCEED & start CD
        { timeMs: 300, toCharacterId: '1502', force: true }, // Force switch during active CD: bypasses & does NOT reset CD
        { timeMs: 600, toCharacterId: '1001' }, // Normal switch 400ms after 200ms (only 300ms after 300ms force): MUST SUCCEED!
      ],
    },
    PACK,
  );
  assert.equal(forceRun.metrics.acceptedSwitches, 4);
  assert.equal(forceRun.metrics.rejectedSwitches, 0);

  // 5. Morgane F286 customizer forceSwitchFromActor is exempt & does not start/reset CD
  const morgBase = buildPresetScenario('m4a-morgane-1507', PACK);
  const morgUltOnly: CombatScenario = {
    ...morgBase,
    durationMs: 8000,
    commands: [
      { id: 'morg_ult', characterId: '1507', skillId: '15073001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
    // Morgane F286 (~4767ms) auto-switches 1507 -> 1001; a normal switch 100ms later (4900ms) back to 1507 must NOT be blocked by CD!
    switchCommands: [{ timeMs: 4900, toCharacterId: '1507' }],
  };
  const morgRes = runSimulation(morgUltOnly, PACK);
  const forceEv = morgRes.events.find(
    (e) => e.kind === SIM_EVENT_KIND.CharacterSwitch && (e.detail ?? '').includes('force_switch=true'),
  );
  assert.ok(forceEv, 'Expected Morgane F286 customizer force switch');
  assert.equal(morgRes.metrics.rejectedSwitches, 0, 'Customizer force switch must not start team switch CD');
  assert.equal(morgRes.metrics.acceptedSwitches, 1, 'Normal switch 100ms after Morgane force switch must succeed');

  // 6. MC Batch Reset: active switch CD at end of iteration i must NOT leak into iteration i+1!
  const mcResetSc: CombatScenario = {
    ...baseDuo,
    durationMs: 600,
    rngMode: RNG_MODE.MonteCarlo1000,
    critPolicy: CRIT_POLICY.Roll,
    enemy: { ...baseDuo.enemy, enableAutoAttacks: false },
    enemyScript: [],
    switchCommands: [
      { timeMs: 50, toCharacterId: '1001' }, // Accepted at 50ms -> CD until 450ms
      { timeMs: 500, toCharacterId: '1502' }, // Accepted at 500ms -> ends run at 600ms with 300ms CD still active!
    ],
    commands: [
      { id: 'm_hit', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 100 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  };
  const singleRef = runSimulation({ ...mcResetSc, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ForcedNonCrit }, PACK);
  assert.equal(singleRef.metrics.acceptedSwitches, 2);
  assert.ok(singleRef.metrics.totalPopupDamage > 0);
  const mcRes = runMonteCarloSimulation(mcResetSc, PACK, 8);
  assert.ok(
    mcRes.minDamage >= singleRef.metrics.totalPopupDamage,
    `MC batch must reset switchCdActive between runs (if leaked, iteration >= 1 would block 50ms switch and yield 0 damage; got minDamage=${mcRes.minDamage})`,
  );
});

// ── A02: Ultimate PermanentLiquid & ChainSkill Reactor Energy Gates ──────────

test('A02-1: All 21 chars x 29 SkillType_Ultimate rejected at zero prep in strict mode; Ashley 15013002/15013003 derived finisher', () => {
  let tested = 0;
  let ultInsufficientCount = 0;
  const derivedFinishers: string[] = [];

  for (const shard of Object.values(PACK.chars)) {
    // Active combat weapon cost must match permanentLiquidMax (Munin Sword01=120, NOT EmptyHand=130)
    assert.equal(shard.ultimateCostLiquid, shard.permanentLiquidMax, `Char ${shard.characterId} weapon cost mismatch`);
    if (shard.characterId === '1001') {
      assert.equal(shard.ultimateCostLiquid, 120, 'Munin must use Sword01 cost 120, not EmptyHand 130');
    }

    for (const act of shard.actions) {
      if (act.primarySkillType !== 'SkillType_Ultimate') continue;
      for (const sid of act.skillIds) {
        tested += 1;
        const r = runSimulation(makeBaseSolo(shard.characterId, sid, undefined, { durationMs: 10_000 }), PACK);
        assert.equal(r.status, 'ok');
        assert.equal(r.metrics.acceptedCommands, 0, `${shard.characterId}/${sid} must be rejected from 0 prep`);
        assert.equal(r.metrics.totalPopupDamage, 0, `${shard.characterId}/${sid} must deal 0 damage from 0 prep`);
        assert.equal(r.permanentLiquidByActor?.[shard.characterId], 0);
        const oc = r.commandOutcomes['na1'];
        assert.equal(oc?.status, 'rejected');
        if (act.ultimateCostExempt === 'derived_finisher') {
          derivedFinishers.push(sid);
          assert.equal(oc.reasonCode, GATE_REJECTION.DerivedStateRequired);
        } else {
          ultInsufficientCount += 1;
          assert.equal(oc.reasonCode, GATE_REJECTION.UltimateLiquidInsufficient);
        }
      }
    }
  }

  assert.equal(tested, 29);
  assert.equal(ultInsufficientCount, 27);
  assert.deepEqual(derivedFinishers.sort(), ['15013002', '15013003']);

  // Ashley 15013001 (cost 120) enters Transformation -> 15013002 (derived finisher) succeeds with 0 ultimate cost!
  const ashleyPreset = buildPresetScenario('m4c-ashley-1501', PACK);
  const ashRes = runSimulation(ashleyPreset, PACK);
  assert.equal(ashRes.commandOutcomes['ashley_ult']?.status, 'accepted');
  assert.equal(ashRes.commandOutcomes['ashley_ult2']?.status, 'accepted');
  const ult1ResEv = ashRes.events.find(
    (e) => e.kind === SIM_EVENT_KIND.ResourceConsumed && e.commandId === 'ashley_ult' && (e.detail ?? '').startsWith('PermanentLiquid:'),
  );
  const ult2ResEv = ashRes.events.find(
    (e) => e.kind === SIM_EVENT_KIND.ResourceConsumed && e.commandId === 'ashley_ult2' && (e.detail ?? '').startsWith('PermanentLiquid:'),
  );
  assert.ok((ult1ResEv?.detail ?? '').includes('120.0000 -> 0.0000') && (ult1ResEv?.detail ?? '').includes('source=weapon_depot'));
  assert.ok((ult2ResEv?.detail ?? '').includes('exempt=derived_finisher'));
});

test('A02-2: Inclusive >= boundaries (cost-0.0001 / exact / excess / duplicate / other-gate reject) for Ultimate, Personal & Shared Reactor', () => {
  // 1. Direct helper check: cost - 0.0001 fails, exact cost passes, excess passes (NEVER strict-GT!)
  assert.equal(
    checkInclusiveResourceGate('PermanentLiquid', 120, 119.9999, GATE_REJECTION.UltimateLiquidInsufficient).passed,
    false,
  );
  assert.equal(
    checkInclusiveResourceGate('PermanentLiquid', 120, 120, GATE_REJECTION.UltimateLiquidInsufficient).passed,
    true,
  );
  assert.equal(
    checkInclusiveResourceGate('PermanentLiquid', 120, 145, GATE_REJECTION.UltimateLiquidInsufficient).passed,
    true,
  );

  // 2. Ultimate runtime boundaries (Munin 10013001, cost=120)
  const ultShort = runSimulation(
    makeBaseSolo('1001', '10013001', { initialPermanentLiquid: 119.9999 }, { durationMs: 6000 }),
    PACK,
  );
  assert.equal(ultShort.commandOutcomes['na1']?.status, 'rejected');
  assert.equal(ultShort.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.UltimateLiquidInsufficient);
  assert.equal(ultShort.permanentLiquidByActor?.['1001'], 119.9999, 'Rejected ult must deduct 0');

  const ultExact = runSimulation(
    makeBaseSolo('1001', '10013001', { initialPermanentLiquid: 120 }, { durationMs: 6000 }),
    PACK,
  );
  assert.equal(ultExact.commandOutcomes['na1']?.status, 'accepted');
  assert.equal(ultExact.permanentLiquidByActor?.['1001'], 0);
  assert.ok(ultExact.metrics.totalPopupDamage > 0);

  // Excess initial value (clamped to cap 120 -> deducts 120 -> 0):
  // - 9000ms cast is blocked by Depot 99's real 18s Ultimate CD (B01),
  // - 19000ms cast (after 18s CD expires) is rejected by GATE_ULTIMATE_LIQUID_INSUFFICIENT!
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const twiceRes = runSimulation(
    {
      ...base,
      durationMs: 25_000,
      roster: [{ ...base.roster[0]!, initialPermanentLiquid: 150 }],
      commands: [0, 9000, 19_000].map((timeMs, i) => ({
        ...base.commands[0]!,
        id: `u${i}`,
        skillId: '10013001',
        anchor: { type: 'world' as const, timeMs },
      })),
    },
    PACK,
  );
  assert.equal(twiceRes.commandOutcomes['u0']?.status, 'accepted');
  assert.equal(twiceRes.commandOutcomes['u1']?.status, 'rejected');
  assert.equal(twiceRes.commandOutcomes['u1']?.reasonCode, GATE_REJECTION.CooldownActive);
  assert.equal(twiceRes.commandOutcomes['u2']?.status, 'rejected');
  assert.equal(twiceRes.commandOutcomes['u2']?.reasonCode, GATE_REJECTION.UltimateLiquidInsufficient);
  assert.equal(twiceRes.metrics.acceptedCommands, 1);

  // Rejection by another gate (off-field) deducts ZERO ultimate liquid
  const offFieldUlt = runSimulation(
    {
      ...base,
      durationMs: 1000,
      roster: [
        { ...base.roster[0]!, characterId: '1502' },
        { ...base.roster[0]!, characterId: '1001', initialPermanentLiquid: 120 },
      ],
      commands: [{ ...base.commands[0]!, id: 'off_ult', characterId: '1001', skillId: '10013001' }],
    },
    PACK,
  );
  assert.equal(offFieldUlt.commandOutcomes['off_ult']?.reasonCode, GATE_REJECTION.OffFieldNotFront);
  assert.equal(offFieldUlt.permanentLiquidByActor?.['1001'], 120, 'Off-field rejection must deduct 0 permanentLiquid');

  // 3. Personal Reactor (100 cost) boundaries & tag isolation (Munin 10012012)
  const chainNoTag = runSimulation(
    makeBaseSolo('1001', '10012012', { initialTags: [], initialReactorEnergy: 100 }),
    PACK,
  );
  assert.equal(chainNoTag.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.MissingNeedTag);
  assert.equal(chainNoTag.energyByActor?.['1001'], 100, 'Tag rejection must deduct 0 reactor energy');

  const chainZero = runSimulation(
    makeBaseSolo('1001', '10012012', { initialTags: [1000], initialReactorEnergy: 0 }),
    PACK,
  );
  assert.equal(chainZero.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.ReactorEnergyInsufficient);
  assert.equal(chainZero.metrics.totalPopupDamage, 0);

  const chainShort = runSimulation(
    makeBaseSolo('1001', '10012012', { initialTags: [1000], initialReactorEnergy: 99.9999 }),
    PACK,
  );
  assert.equal(chainShort.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.ReactorEnergyInsufficient);
  assert.equal(chainShort.energyByActor?.['1001'], 99.9999, '99.9999 rejection must deduct 0');

  const chainExact = runSimulation(
    makeBaseSolo('1001', '10012012', { initialTags: [1000], initialReactorEnergy: 100 }, { commands: [{ ...base.commands[0]!, skillId: '10012012', contactPolicy: CONTACT_POLICY.Whiff }] }),
    PACK,
  );
  assert.equal(chainExact.commandOutcomes['na1']?.status, 'accepted');
  assert.equal(chainExact.energyByActor?.['1001'], 0);

  // Reactor tier boundaries (§6.4: <=34 Tier 1, >34..<=67 Tier 2, >67 Tier 3)
  assert.equal(getReactorTier(0), 1);
  assert.equal(getReactorTier(34), 1);
  assert.equal(getReactorTier(34.0001), 2);
  assert.equal(getReactorTier(67), 2);
  assert.equal(getReactorTier(67.0001), 3);
  assert.equal(getReactorTier(100), 3);

  // 4. Hilbert Hotel Shared Reactor (50 cost, default 50, excess 100 -> 2 casts + 7-element proportional deduction)
  const sharedShort = runSimulation(
    makeBaseSolo(
      '1001',
      '10012012',
      { initialTags: [1000] },
      {
        reactorMode: REACTOR_MODE.SharedHilbert,
        initialSharedReactorEnergy: 49.9999,
        commands: [{ ...base.commands[0]!, skillId: '10012012', contactPolicy: CONTACT_POLICY.Whiff }],
      },
    ),
    PACK,
  );
  assert.equal(sharedShort.commandOutcomes['na1']?.reasonCode, GATE_REJECTION.ReactorEnergyInsufficient);
  assert.equal(sharedShort.sharedReactorEnergy, 49.9999);

  // Default Hilbert start = 50 -> exact 1 cast passes (50 -> 0)
  const sharedDefault = runSimulation(
    makeBaseSolo(
      '1001',
      '10012012',
      { initialTags: [1000] },
      {
        reactorMode: REACTOR_MODE.SharedHilbert,
        commands: [{ ...base.commands[0]!, skillId: '10012012', contactPolicy: CONTACT_POLICY.Whiff }],
      },
    ),
    PACK,
  );
  assert.equal(sharedDefault.commandOutcomes['na1']?.status, 'accepted');
  assert.equal(sharedDefault.sharedReactorEnergy, 0);

  // Guide §6.4 7-element proportional deduction example: (40, 25, 15, 10, 5, 3, 2) -> (20, 12.5, 7.5, 5, 2.5, 1.5, 1) -> 0
  const elems7 = { Fire: 40, Ice: 25, Thunder: 15, Gravity: 10, Radiation: 5, Silver: 3, BlackIron: 2 };
  const sharedOne = runSimulation(
    makeBaseSolo(
      '1001',
      '10012012',
      { initialTags: [1000] },
      {
        durationMs: 4000,
        reactorMode: REACTOR_MODE.SharedHilbert,
        initialSharedReactorElements: elems7,
        commands: [{ ...base.commands[0]!, id: 'q1', skillId: '10012012', contactPolicy: CONTACT_POLICY.Whiff }],
      },
    ),
    PACK,
  );
  assert.equal(sharedOne.sharedReactorEnergy, 50);
  assert.equal(sharedOne.sharedReactorTier, 2);
  assert.deepEqual(sharedOne.sharedReactorElements, {
    Fire: 20,
    Ice: 12.5,
    Thunder: 7.5,
    Gravity: 5,
    Radiation: 2.5,
    Silver: 1.5,
    BlackIron: 1,
  });

  // Excess 100 supports 2 consecutive 50-cost ChainSkills and rejects the 3rd
  const sharedThree = runSimulation(
    makeBaseSolo(
      '1001',
      '10012012',
      { initialTags: [1000] },
      {
        durationMs: 14_000,
        reactorMode: REACTOR_MODE.SharedHilbert,
        initialSharedReactorElements: elems7,
        commands: [0, 4500, 9000].map((timeMs, i) => ({
          ...base.commands[0]!,
          id: `q${i}`,
          skillId: '10012012',
          anchor: { type: 'world' as const, timeMs },
          contactPolicy: CONTACT_POLICY.Whiff,
        })),
      },
    ),
    PACK,
  );
  assert.equal(sharedThree.commandOutcomes['q0']?.status, 'accepted');
  assert.equal(sharedThree.commandOutcomes['q1']?.status, 'accepted');
  assert.equal(sharedThree.commandOutcomes['q2']?.status, 'rejected');
  assert.equal(sharedThree.commandOutcomes['q2']?.reasonCode, GATE_REJECTION.ReactorEnergyInsufficient);
  assert.equal(sharedThree.sharedReactorEnergy, 0);
  assert.equal(sharedThree.sharedReactorTier, 1);
});

test('A02-3: Strict training vs free_sandbox, per-resource coaxial free scoping, share roundtrip & MC batch reset', async () => {
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);

  // 1. Strict vs Free Sandbox
  const zeroUltChain: CombatScenario = {
    ...base,
    durationMs: 14_000,
    roster: [{ ...base.roster[0]!, initialTags: [1000] }],
    commands: [
      { id: 'u', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'c', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 8500 }, contactPolicy: CONTACT_POLICY.Whiff },
    ],
  };
  const strictRes = runSimulation({ ...zeroUltChain, resourcePolicy: RESOURCE_POLICY.Strict }, PACK);
  assert.equal(strictRes.metrics.acceptedCommands, 0);
  assert.equal(strictRes.metrics.rejectedCommands, 2);

  const sandboxRes = runSimulation({ ...zeroUltChain, resourcePolicy: RESOURCE_POLICY.FreeSandbox }, PACK);
  assert.equal(sandboxRes.metrics.acceptedCommands, 2);
  assert.equal(sandboxRes.metrics.rejectedCommands, 0);
  assert.equal(
    sandboxRes.events.filter(
      (e) => e.kind === SIM_EVENT_KIND.ResourceConsumed && (e.detail ?? '').includes('exempt=free_sandbox'),
    ).length,
    2,
  );

  // 2. Coaxial free scoping:
  // Regular CoaxialTrigger (continueEnable=true, NOT FreeChainSkill) MUST NOT waive Ultimate OR ChainSkill!
  const coaxBase: CombatScenario = {
    ...base,
    durationMs: 1500,
    roster: [
      { ...base.roster[0]!, characterId: '1001', initialTags: [302] },
      { ...base.roster[0]!, characterId: '1502', initialTags: [1000] },
    ],
    switchCommands: [{ timeMs: 180, toCharacterId: '1502' }],
    commands: [
      { id: 'm_sc', characterId: '1001', skillId: '10016101', preDefuse: true, anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
      { id: 'g_ult', characterId: '1502', skillId: '15023001', anchor: { type: 'world', timeMs: 200 }, contactPolicy: CONTACT_POLICY.Whiff },
    ],
  };
  const coaxUltRes = runSimulation(coaxBase, PACK);
  assert.ok(coaxUltRes.events.some((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered));
  assert.equal(
    coaxUltRes.commandOutcomes['g_ult']?.reasonCode,
    GATE_REJECTION.UltimateLiquidInsufficient,
    'Coaxial window must NEVER waive Ultimate cost',
  );

  const coaxChainRes = runSimulation(
    {
      ...coaxBase,
      commands: [
        coaxBase.commands[0]!,
        { id: 'g_chain', characterId: '1502', skillId: '15022021', anchor: { type: 'world', timeMs: 200 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    },
    PACK,
  );
  assert.equal(
    coaxChainRes.commandOutcomes['g_chain']?.reasonCode,
    GATE_REJECTION.ReactorEnergyInsufficient,
    'Generic CoaxialTrigger (continueEnable) must NOT waive ChainSkill reactor energy',
  );

  // Explicit FreeChainSkill coaxial window waives ChainSkill ONLY (still never waives Ultimate!)
  const orig1001 = PACK.chars['1001']!;
  const patched1001: CharacterCombatShard = {
    ...orig1001,
    actions: orig1001.actions.map((a) =>
      a.skillIds.includes('10016101')
        ? {
            ...a,
            states: a.states.map((st) =>
              st.cancelGates?.coaxialWindows
                ? {
                    ...st,
                    cancelGates: {
                      ...st.cancelGates,
                      coaxialWindows: st.cancelGates.coaxialWindows.map((cw) => ({
                        ...cw,
                        type: 'FreeChainSkill',
                      })),
                    },
                  }
                : st,
            ),
          }
        : a,
    ),
  };
  const freeChainPack: LoadedCombatPack = {
    ...PACK,
    chars: { ...PACK.chars, '1001': patched1001 },
  };
  const freeChainRes = runSimulation(
    {
      ...coaxBase,
      commands: [
        coaxBase.commands[0]!,
        { id: 'g_chain', characterId: '1502', skillId: '15022021', anchor: { type: 'world', timeMs: 200 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    },
    freeChainPack,
  );
  assert.equal(freeChainRes.commandOutcomes['g_chain']?.status, 'accepted');
  assert.ok(
    freeChainRes.events.some(
      (e) => e.kind === SIM_EVENT_KIND.ResourceConsumed && (e.detail ?? '').includes('exempt=coaxial_free_chain'),
    ),
  );
  // Even on FreeChainSkill window, Ultimate is STILL NOT waived!
  const freeChainUltRes = runSimulation(coaxBase, freeChainPack);
  assert.equal(freeChainUltRes.commandOutcomes['g_ult']?.reasonCode, GATE_REJECTION.UltimateLiquidInsufficient);

  // 3. Share link & JSON roundtrip of new A02 scenario/roster fields
  const richSc: CombatScenario = {
    ...base,
    resourcePolicy: RESOURCE_POLICY.FreeSandbox,
    reactorMode: REACTOR_MODE.SharedHilbert,
    initialSharedReactorEnergy: 75,
    initialSharedReactorElements: { Fire: 50, Gravity: 25 },
    roster: [{ ...base.roster[0]!, initialPermanentLiquid: 120, initialReactorEnergy: 80 }],
  };
  const hash = await encodeScenarioToShareHash(richSc);
  const dec = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.scenario.resourcePolicy, RESOURCE_POLICY.FreeSandbox);
    assert.equal(dec.scenario.reactorMode, REACTOR_MODE.SharedHilbert);
    assert.equal(dec.scenario.initialSharedReactorEnergy, 75);
    assert.deepEqual(dec.scenario.initialSharedReactorElements, { Fire: 50, Gravity: 25 });
    assert.equal(dec.scenario.roster[0]?.initialPermanentLiquid, 120);
    assert.equal(dec.scenario.roster[0]?.initialReactorEnergy, 80);
  }
  const parsed = parseScenarioJson(JSON.stringify(richSc), PACK.manifest.packHash);
  assert.equal(parsed.ok, true);

  // 4. MC batch reset preserves initialPermanentLiquid & initialSharedReactorEnergy across every iteration
  const mcUltSc: CombatScenario = {
    ...base,
    durationMs: 6000,
    rngMode: RNG_MODE.MonteCarlo1000,
    critPolicy: CRIT_POLICY.Roll,
    roster: [{ ...base.roster[0]!, initialPermanentLiquid: 120 }],
    commands: [{ ...base.commands[0]!, skillId: '10013001' }],
  };
  const mcUlt = runMonteCarloSimulation(mcUltSc, PACK, 6);
  assert.ok(mcUlt.minDamage > 2000, `Every MC iteration must reset initialPermanentLiquid=120, got minDamage=${mcUlt.minDamage}`);
});

// ── A03: Enemy Percentage True Damage sourceAttr Dispatch ────────────────────

test('A03: Enemy Target_MAXHP percentage True Damage (70101 3391 3% & 3392 5%) vs Causer_ATK 3398, shields & overkill', () => {
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const parseIncomingByAttack = (r: ReturnType<typeof runSimulation>, attackId: number) =>
    r.events
      .filter((e) => e.kind === SIM_EVENT_KIND.PlayerDamageTaken && e.attackId === attackId)
      .map((e) => {
        const inc = Number((e.detail ?? '').match(/incoming=([0-9.]+)/)?.[1] ?? NaN);
        const sh = Number((e.detail ?? '').match(/shieldAbs=([0-9.]+)/)?.[1] ?? NaN);
        const hp = Number((e.detail ?? '').match(/hpLoss=([0-9.]+)/)?.[1] ?? NaN);
        return { worldMs: e.worldMs, incoming: inc, shieldAbs: sh, hpLoss: hp, detail: e.detail ?? '' };
      });

  // 1. 70101011 (2x 3391 = 3% Target_MAXHP + 3398 Normal Causer_ATK):
  //    Fixed player HP (Munin default 5145.2352), varying enemy ATK 450 -> 900
  const run70101 = (skillTagId: number, durationMs: number, opts: {
    enemyAtk: number;
    playerMaxHp?: number;
    playerDef?: number;
    teamShield?: boolean;
  }) => {
    const ovr: Record<string, number> = {};
    if (opts.playerMaxHp !== undefined) ovr.MAXHP = opts.playerMaxHp;
    if (opts.playerDef !== undefined) ovr.DEF = opts.playerDef;
    const sc: CombatScenario = {
      ...base,
      durationMs,
      commands: [],
      roster: [
        {
          ...base.roster[0]!,
          ...(Object.keys(ovr).length > 0 ? { panelOverrides: ovr } : {}),
        },
      ],
      enemy: {
        ...base.enemy,
        enemyId: '70101',
        atkOverride: opts.enemyAtk,
      },
      enemyScript: [{ id: 'm1', skillTagId, startWorldMs: 0 }],
      ...(opts.teamShield
        ? {
            initialBuffs: [
              { targetId: '1001', sourceId: '1001', buffId: 150202, level: 1, overrideDurationMs: 20_000 },
            ],
          }
        : {}),
    };
    return runSimulation(sc, PACK);
  };

  const r11_450 = run70101(70101011, 5600, { enemyAtk: 450 });
  const r11_900 = run70101(70101011, 5600, { enemyAtk: 900 });
  const muninHp = r11_450.playerSurvival['1001']!.maxHp;
  assert.ok(Math.abs(muninHp - 5145.2352) < 1e-4);
  const expected3Pct = Number((muninHp * 0.03).toFixed(2)); // 154.36

  const h3391_450 = parseIncomingByAttack(r11_450, 3391);
  const h3391_900 = parseIncomingByAttack(r11_900, 3391);
  assert.equal(h3391_450.length, 2);
  assert.equal(h3391_900.length, 2);
  for (let i = 0; i < 2; i++) {
    assert.equal(h3391_450[i]!.incoming, expected3Pct, `3391 hit #${i} @ATK=450 must equal 3% MaxHP (${expected3Pct})`);
    assert.equal(h3391_900[i]!.incoming, expected3Pct, `3391 hit #${i} @ATK=900 must stay invariant (${expected3Pct})`);
    assert.ok(h3391_450[i]!.detail.includes('src=Target_MAXHP'));
  }

  // 3398 Normal hits on 70101011 MUST vary with enemy ATK and player DEF, while remaining invariant to player HP
  const r11_hp10k_atk450 = run70101(70101011, 5600, { enemyAtk: 450, playerMaxHp: 10_000, playerDef: 1000 });
  const r11_hp10k_atk900 = run70101(70101011, 5600, { enemyAtk: 900, playerMaxHp: 10_000, playerDef: 1000 });
  const r11_hp20k_atk450 = run70101(70101011, 5600, { enemyAtk: 450, playerMaxHp: 20_000, playerDef: 1000 });
  const r11_hp10k_def2000 = run70101(70101011, 5600, { enemyAtk: 450, playerMaxHp: 10_000, playerDef: 2000 });
  const n3398_a450 = parseIncomingByAttack(r11_hp10k_atk450, 3398)[0]!.incoming;
  const n3398_a900 = parseIncomingByAttack(r11_hp10k_atk900, 3398)[0]!.incoming;
  const n3398_hp20k = parseIncomingByAttack(r11_hp20k_atk450, 3398)[0]!.incoming;
  const n3398_def2k = parseIncomingByAttack(r11_hp10k_def2000, 3398)[0]!.incoming;
  assert.ok(Math.abs(n3398_a900 / n3398_a450 - 2.0) < 0.01);
  assert.equal(n3398_hp20k, n3398_a450);
  assert.ok(n3398_def2k < n3398_a450, 'Higher player DEF must reduce Normal 3398 damage');

  // 2. 70101017 (2x 3391 3% + 1x 3392 5%): bidirectional controls on enemy ATK, player HP & player DEF
  const r17_hp10k_atk450 = run70101(70101017, 7500, { enemyAtk: 450, playerMaxHp: 10_000, playerDef: 1000 });
  const r17_hp10k_atk900 = run70101(70101017, 7500, { enemyAtk: 900, playerMaxHp: 10_000, playerDef: 1000 });
  const r17_hp20k_atk450 = run70101(70101017, 7500, { enemyAtk: 450, playerMaxHp: 20_000, playerDef: 1000 });
  const r17_hp10k_def2000 = run70101(70101017, 7500, { enemyAtk: 450, playerMaxHp: 10_000, playerDef: 2000 });

  assert.equal(parseIncomingByAttack(r17_hp10k_atk450, 3391)[0]!.incoming, 300);
  assert.equal(parseIncomingByAttack(r17_hp10k_atk900, 3391)[0]!.incoming, 300);
  assert.equal(parseIncomingByAttack(r17_hp10k_def2000, 3391)[0]!.incoming, 300);
  assert.equal(parseIncomingByAttack(r17_hp20k_atk450, 3391)[0]!.incoming, 600);

  assert.equal(parseIncomingByAttack(r17_hp10k_atk450, 3392)[0]!.incoming, 500);
  assert.equal(parseIncomingByAttack(r17_hp10k_atk900, 3392)[0]!.incoming, 500);
  assert.equal(parseIncomingByAttack(r17_hp10k_def2000, 3392)[0]!.incoming, 500);
  assert.equal(parseIncomingByAttack(r17_hp20k_atk450, 3392)[0]!.incoming, 1000);

  // 3. 70101018 (2x 3391 3%)
  const r18 = run70101(70101018, 7500, { enemyAtk: 450, playerMaxHp: 10_000 });
  const h18 = parseIncomingByAttack(r18, 3391);
  assert.equal(h18.length, 2);
  assert.equal(h18[0]!.incoming, 300);
  assert.equal(h18[1]!.incoming, 300);

  // 4. Shield absorption on 3391 / 3392 True Damage (Buff 150202 grants team shield)
  const rShield = run70101(70101011, 5600, { enemyAtk: 450, playerMaxHp: 10_000, teamShield: true });
  const shieldHits = parseIncomingByAttack(rShield, 3391);
  assert.equal(shieldHits[0]!.incoming, 300);
  assert.ok(shieldHits[0]!.shieldAbs > 0, 'Team shield must absorb percentage True Damage');
  assert.ok(Math.abs(shieldHits[0]!.shieldAbs + shieldHits[0]!.hpLoss - 300) < 0.02);

  // 5. Overkill vs ATK-invariance:
  //    On 70101017 (pure Target_MAXHP 3%+3%+5%=11%), even enemyAtk=20,000 deals exact 22 HP (200 -> 178)!
  const rPctOnly = run70101(70101017, 7500, { enemyAtk: 20_000, playerMaxHp: 200, playerDef: 100 });
  assert.equal(rPctOnly.playerSurvival['1001']!.currentHp, 178);
  assert.equal(rPctOnly.playerSurvival['1001']!.actualHpLoss, 22);
  //    On 70101011 (includes Causer_ATK Normal 3398), enemyAtk=20,000 overkills cleanly: currentHp floors at 0
  const rOverkill = run70101(70101011, 5600, { enemyAtk: 20_000, playerMaxHp: 200, playerDef: 100 });
  const surv = rOverkill.playerSurvival['1001']!;
  assert.equal(surv.currentHp, 0);
  assert.equal(surv.actualHpLoss, 200);
  assert.ok(surv.damageTakenRaw > 200, `Expected overkill damageTakenRaw > 200, got ${surv.damageTakenRaw}`);
});
