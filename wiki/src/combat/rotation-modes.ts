/**
 * Silver Palace Combat Simulator — Rotation Evaluation Modes (Phase B4)
 *
 * Implements the 3 practical evaluation modes beyond single-pass simulation:
 * - `repeatable`: True cross-loop carry-over replay (active char, shared switch CD,
 *   real skill CDs, ultimate PermanentLiquid, weapon depots, team stamina, and optional
 *   personal reactor carry-over) up to 8 loops until state convergence or first failure.
 * - `opening_cycle`: Splits Opening vs Cycle DPS at `cycleStartWorldMs` (strictly
 *   damage-conserving) and appends one verbatim cycle continuation at the tail with
 *   full buff/summon/enemy/resource carry-over to verify seamless loop handoff.
 * - `kill`: Finite-HP Time-to-Kill (TTK) using B04 target death lifecycle, truncating
 *   lethal overkill and capping effective damage at total target HP.
 */

import { computeSharePercentages } from './analytics.ts';
import {
  ROTATION_MODE,
  type CombatScenario,
  type CommandAnchor,
  type LoadedCombatPack,
  type RotationMode,
  type ScenarioCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import {
  SIM_EVENT_KIND,
  runSimulation,
  type ClockSamplePoint,
  type RunSimulationOptions,
  type SimCarryOverState,
  type SimRunResult,
} from './runtime.ts';

export interface RotationCycleResourceDelta {
  readonly actorId: string;
  readonly pool: 'permanent_liquid' | 'personal_reactor' | 'shared_reactor' | 'team_stamina';
  readonly startValue: number;
  readonly endValue: number;
  readonly delta: number;
}

export interface RotationCycleWarning {
  readonly loopIndex: number;
  readonly commandId: string;
  readonly skillId: string;
  readonly characterId: string;
  readonly kind: 'rejected' | 'status_changed' | 'unreached' | 'switch_rejected';
  readonly reasonCode: string | null;
  readonly detail: string;
}

export interface RotationCycleReport {
  readonly sustainable: boolean;
  readonly loopsVerified: number;
  readonly convergedAtLoop: number | null;
  readonly carryPersonalReactor: boolean;
  readonly firstWarning: RotationCycleWarning | null;
  readonly warnings: readonly RotationCycleWarning[];
  readonly resourceDeltas: readonly RotationCycleResourceDelta[];
  readonly repeatableDps: number;
  readonly repeatableWallDps: number;
}

export interface OpeningCycleSegmentStats {
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
  readonly combatDurationMs: number;
  readonly totalPopupDamage: number;
  readonly dps: number;
  readonly wallDps: number;
  readonly damageByActor: Readonly<Record<string, number>>;
  readonly sharePctByActor: Readonly<Record<string, number>>;
}

export interface OpeningCycleReport {
  readonly cycleStartWorldMs: number;
  readonly opening: OpeningCycleSegmentStats;
  readonly cycle: OpeningCycleSegmentStats;
  readonly handoffChecked: boolean;
  readonly handoffOk: boolean;
  readonly handoffWarnings: readonly RotationCycleWarning[];
}

export interface KillModeReport {
  readonly lockOneHpBlocked: boolean;
  readonly killed: boolean;
  readonly targetsKilled: number;
  readonly targetsTotal: number;
  readonly totalTargetMaxHp: number;
  readonly effectiveDamage: number;
  readonly overkillDamage: number;
  readonly rawPopupDamage: number;
  readonly killWorldMs: number | null;
  readonly killCombatMs: number | null;
  readonly killDps: number;
  readonly killWallDps: number;
}

export interface RotationModeReport {
  readonly mode: RotationMode;
  readonly cycle?: RotationCycleReport;
  readonly openingCycle?: OpeningCycleReport;
  readonly kill?: KillModeReport;
}

export interface RunRotationWithModeOptions extends RunSimulationOptions {
  /** Override scenario.rotationMode without mutating scenario. */
  readonly modeOverride?: RotationMode;
  /** Maximum cross-loop replay iterations for 'repeatable' mode (default 8). */
  readonly maxRepeatLoops?: number;
}

export interface RunRotationWithModeResult {
  readonly result: SimRunResult;
  readonly modeReport: RotationModeReport;
}

/** Interpolate Clock 1 combatMs at any worldMs using trace clockSamples (O(log N)). */
export function interpolateCombatMsAtWorldMs(
  samples: readonly ClockSamplePoint[] | undefined,
  worldMs: number,
  fallbackRatio = 1,
): number {
  if (!samples || samples.length === 0) {
    return Math.max(0, worldMs * fallbackRatio);
  }
  if (worldMs <= samples[0]!.worldMs) return samples[0]!.combatMs;
  const last = samples[samples.length - 1]!;
  if (worldMs >= last.worldMs) return last.combatMs;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.worldMs <= worldMs) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!;
  const b = samples[hi]!;
  const span = b.worldMs - a.worldMs;
  if (span <= 1e-6) return a.combatMs;
  const alpha = Math.max(0, Math.min(1, (worldMs - a.worldMs) / span));
  return a.combatMs + (b.combatMs - a.combatMs) * alpha;
}

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function buildInitialCarryOverState(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
): SimCarryOverState {
  const permanentLiquidByActor: Record<string, number> = {};
  const energyByActor: Record<string, number> = {};
  const cooldownsByActor: Record<string, Record<string, number>> = {};
  for (const m of scenario.roster) {
    const shard = pack.chars[m.characterId];
    const defaultLiq =
      scenario.environment?.initialFullUlt && shard
        ? Math.min(shard.permanentLiquidMax, shard.ultimateCostLiquid ?? shard.permanentLiquidMax)
        : 0;
    permanentLiquidByActor[m.characterId] = m.initialPermanentLiquid ?? defaultLiq;
    energyByActor[m.characterId] = m.initialReactorEnergy ?? 0;
    cooldownsByActor[m.characterId] = {};
  }
  const teamResources: Record<string, number> = {
    TeamStamina: 100,
    ...(scenario.initialTeamResources ?? {}),
  };
  return {
    activeCharacterId: scenario.roster[0]?.characterId ?? '',
    switchCooldownRemainingSec: 0,
    cooldownsByActor,
    permanentLiquidByActor,
    energyByActor,
    ...(scenario.reactorMode === 'shared_hilbert'
      ? {
          sharedReactorEnergy: scenario.initialSharedReactorEnergy ?? 50,
          sharedReactorElements: scenario.initialSharedReactorElements
            ? { ...scenario.initialSharedReactorElements }
            : undefined,
        }
      : {}),
    teamResources,
  };
}

function fingerprintCarryOver(state: SimCarryOverState, includePersonalReactor: boolean): string {
  const parts: string[] = [
    `a:${state.activeCharacterId}`,
    `sw:${Math.round(state.switchCooldownRemainingSec * 100)}`,
  ];
  const actorIds = Object.keys(state.permanentLiquidByActor).sort();
  for (const cid of actorIds) {
    const liq = Math.round((state.permanentLiquidByActor[cid] ?? 0) * 10);
    const en = includePersonalReactor ? Math.round((state.energyByActor?.[cid] ?? 0) * 10) : 0;
    const cds = state.cooldownsByActor[cid] ?? {};
    const cdKeys = Object.keys(cds).sort();
    const cdStr = cdKeys
      .filter((k) => (cds[k] ?? 0) > 0.01)
      .map((k) => `${k}=${Math.round((cds[k] ?? 0) * 100)}`)
      .join(',');
    const deps = state.depotsByActor?.[cid] ?? {};
    const depStr = Object.keys(deps)
      .sort()
      .map((k) => {
        const d = deps[Number(k)]!;
        return `${k}:${Math.round(d.count * 10)}/${Math.round(d.energy * 10)}`;
      })
      .join(',');
    parts.push(`${cid}|l:${liq}|e:${en}|cd:${cdStr}|dp:${depStr}`);
  }
  if (state.sharedReactorEnergy !== undefined) {
    parts.push(`sr:${Math.round(state.sharedReactorEnergy * 10)}`);
  }
  parts.push(`st:${Math.round((state.teamResources['TeamStamina'] ?? 0) * 10)}`);
  return parts.join(';');
}

function computeResourceDeltas(
  start: SimCarryOverState,
  end: SimCarryOverState,
  scenario: CombatScenario,
): RotationCycleResourceDelta[] {
  const deltas: RotationCycleResourceDelta[] = [];
  for (const m of scenario.roster) {
    const cid = m.characterId;
    const sLiq = start.permanentLiquidByActor[cid] ?? 0;
    const eLiq = end.permanentLiquidByActor[cid] ?? 0;
    deltas.push({
      actorId: cid,
      pool: 'permanent_liquid',
      startValue: r2(sLiq),
      endValue: r2(eLiq),
      delta: r2(eLiq - sLiq),
    });
    if (scenario.reactorMode !== 'shared_hilbert') {
      const sEn = start.energyByActor?.[cid] ?? 0;
      const eEn = end.energyByActor?.[cid] ?? 0;
      deltas.push({
        actorId: cid,
        pool: 'personal_reactor',
        startValue: r2(sEn),
        endValue: r2(eEn),
        delta: r2(eEn - sEn),
      });
    }
  }
  if (scenario.reactorMode === 'shared_hilbert') {
    const sShared = start.sharedReactorEnergy ?? 0;
    const eShared = end.sharedReactorEnergy ?? 0;
    deltas.push({
      actorId: 'team',
      pool: 'shared_reactor',
      startValue: r2(sShared),
      endValue: r2(eShared),
      delta: r2(eShared - sShared),
    });
  }
  const sStam = start.teamResources['TeamStamina'] ?? 100;
  const eStam = end.teamResources['TeamStamina'] ?? 100;
  deltas.push({
    actorId: 'team',
    pool: 'team_stamina',
    startValue: r2(sStam),
    endValue: r2(eStam),
    delta: r2(eStam - sStam),
  });
  return deltas;
}

function inspectLoopWarnings(
  loopIndex: number,
  scenario: CombatScenario,
  loopResult: SimRunResult,
  baselineResult?: SimRunResult,
): RotationCycleWarning[] {
  const warnings: RotationCycleWarning[] = [];
  for (const cmd of scenario.commands) {
    const out = loopResult.commandOutcomes[cmd.id];
    const baseOut = baselineResult?.commandOutcomes[cmd.id];
    if (!out || out.status === 'unreached') {
      warnings.push({
        loopIndex,
        commandId: cmd.id,
        skillId: cmd.skillId,
        characterId: cmd.characterId,
        kind: 'unreached',
        reasonCode: out?.reasonCode ?? 'UNREACHED_WITHIN_DURATION',
        detail: out?.detail ?? 'Command did not trigger in loop',
      });
    } else if (out.status === 'rejected' || out.status === 'skipped_parent_failed') {
      warnings.push({
        loopIndex,
        commandId: cmd.id,
        skillId: cmd.skillId,
        characterId: cmd.characterId,
        kind: 'rejected',
        reasonCode: out.reasonCode,
        detail: out.detail,
      });
    } else if (baseOut && baseOut.status === 'accepted' && out.status !== 'accepted') {
      warnings.push({
        loopIndex,
        commandId: cmd.id,
        skillId: cmd.skillId,
        characterId: cmd.characterId,
        kind: 'status_changed',
        reasonCode: out.reasonCode,
        detail: `Changed from accepted to ${out.status}: ${out.detail}`,
      });
    }
  }
  const baseRejSw = baselineResult?.metrics.rejectedSwitches ?? 0;
  const curRejSw = loopResult.metrics.rejectedSwitches ?? 0;
  if (curRejSw > (baselineResult ? baseRejSw : 0)) {
    warnings.push({
      loopIndex,
      commandId: 'switch',
      skillId: 'switch',
      characterId: scenario.roster[0]?.characterId ?? '',
      kind: 'switch_rejected',
      reasonCode: 'GATE_SWITCH_COOLDOWN_ACTIVE',
      detail: `Rejected switches increased to ${curRejSw}`,
    });
  }
  return warnings;
}

export function evaluateRepeatableMode(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  baseResult: SimRunResult,
  maxLoops = 8,
): RotationCycleReport {
  const carryPersonal = Boolean(scenario.carryPersonalReactorOnRepeat);
  const loop1CombatSec = Math.max(1e-6, baseResult.metrics.finalCombatMs / 1000);
  const loop1WallSec = Math.max(1e-6, baseResult.metrics.finalWorldMs / 1000);
  const repeatableDps = r2(baseResult.metrics.totalPopupDamage / loop1CombatSec);
  const repeatableWallDps = r2(baseResult.metrics.totalPopupDamage / loop1WallSec);

  const initialCarry = buildInitialCarryOverState(scenario, pack);
  const loop1Carry = baseResult.finalCarryOver ?? initialCarry;
  const resourceDeltas = computeResourceDeltas(initialCarry, loop1Carry, scenario);

  const loop1Warnings = inspectLoopWarnings(1, scenario, baseResult);
  if (loop1Warnings.length > 0) {
    return {
      sustainable: false,
      loopsVerified: 1,
      convergedAtLoop: null,
      carryPersonalReactor: carryPersonal,
      firstWarning: loop1Warnings[0]!,
      warnings: loop1Warnings,
      resourceDeltas,
      repeatableDps,
      repeatableWallDps,
    };
  }

  const seenStates = new Map<string, number>();
  seenStates.set(fingerprintCarryOver(initialCarry, carryPersonal), 1);

  let prevCarry = loop1Carry;
  const clampedMaxLoops = Math.max(2, Math.min(8, Math.trunc(maxLoops)));

  for (let loopIdx = 2; loopIdx <= clampedMaxLoops; loopIdx++) {
    // Prepare next loop carry-over; personal reactor resets to opening baseline unless explicitly opted in
    const nextCarry: SimCarryOverState = {
      ...prevCarry,
      ...(carryPersonal
        ? {}
        : {
            energyByActor: initialCarry.energyByActor,
          }),
    };

    const fp = fingerprintCarryOver(nextCarry, carryPersonal);
    if (seenStates.has(fp)) {
      return {
        sustainable: true,
        loopsVerified: loopIdx - 1,
        convergedAtLoop: loopIdx,
        carryPersonalReactor: carryPersonal,
        firstWarning: null,
        warnings: [],
        resourceDeltas,
        repeatableDps,
        repeatableWallDps,
      };
    }

    const loopRes = runSimulation(scenario, pack, {
      collectTrace: false,
      collectCarryOver: true,
      skipValidation: true,
      initialCarryOver: nextCarry,
    });

    const warnings = inspectLoopWarnings(loopIdx, scenario, loopRes, baseResult);
    if (warnings.length > 0) {
      return {
        sustainable: false,
        loopsVerified: loopIdx,
        convergedAtLoop: null,
        carryPersonalReactor: carryPersonal,
        firstWarning: warnings[0]!,
        warnings,
        resourceDeltas,
        repeatableDps,
        repeatableWallDps,
      };
    }

    seenStates.set(fp, loopIdx);
    prevCarry = loopRes.finalCarryOver ?? nextCarry;
  }

  return {
    sustainable: true,
    loopsVerified: clampedMaxLoops,
    convergedAtLoop: null,
    carryPersonalReactor: carryPersonal,
    firstWarning: null,
    warnings: [],
    resourceDeltas,
    repeatableDps,
    repeatableWallDps,
  };
}

/**
 * Cooperative async version of `evaluateRepeatableMode` that yields between
 * multi-loop verification passes so long 45–60s cycles cancel in `< 50 ms`.
 */
export async function evaluateRepeatableModeAsync(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  baseResult: SimRunResult,
  maxLoops = 8,
  yieldSlice?: () => Promise<void>,
  isCancelled?: () => boolean,
): Promise<RotationCycleReport> {
  const carryPersonal = Boolean(scenario.carryPersonalReactorOnRepeat);
  const loop1CombatSec = Math.max(1e-6, baseResult.metrics.finalCombatMs / 1000);
  const loop1WallSec = Math.max(1e-6, baseResult.metrics.finalWorldMs / 1000);
  const repeatableDps = r2(baseResult.metrics.totalPopupDamage / loop1CombatSec);
  const repeatableWallDps = r2(baseResult.metrics.totalPopupDamage / loop1WallSec);

  const initialCarry = buildInitialCarryOverState(scenario, pack);
  const loop1Carry = baseResult.finalCarryOver ?? initialCarry;
  const resourceDeltas = computeResourceDeltas(initialCarry, loop1Carry, scenario);

  const loop1Warnings = inspectLoopWarnings(1, scenario, baseResult);
  if (loop1Warnings.length > 0) {
    return {
      sustainable: false,
      loopsVerified: 1,
      convergedAtLoop: null,
      carryPersonalReactor: carryPersonal,
      firstWarning: loop1Warnings[0]!,
      warnings: loop1Warnings,
      resourceDeltas,
      repeatableDps,
      repeatableWallDps,
    };
  }

  const seenStates = new Map<string, number>();
  seenStates.set(fingerprintCarryOver(initialCarry, carryPersonal), 1);

  let prevCarry = loop1Carry;
  const clampedMaxLoops = Math.max(2, Math.min(8, Math.trunc(maxLoops)));

  for (let loopIdx = 2; loopIdx <= clampedMaxLoops; loopIdx++) {
    if (isCancelled?.()) {
      return {
        sustainable: false,
        loopsVerified: loopIdx - 1,
        convergedAtLoop: null,
        carryPersonalReactor: carryPersonal,
        firstWarning: null,
        warnings: [],
        resourceDeltas,
        repeatableDps,
        repeatableWallDps,
      };
    }

    const nextCarry: SimCarryOverState = {
      ...prevCarry,
      ...(carryPersonal
        ? {}
        : {
            energyByActor: initialCarry.energyByActor,
          }),
    };

    const fp = fingerprintCarryOver(nextCarry, carryPersonal);
    if (seenStates.has(fp)) {
      return {
        sustainable: true,
        loopsVerified: loopIdx - 1,
        convergedAtLoop: loopIdx,
        carryPersonalReactor: carryPersonal,
        firstWarning: null,
        warnings: [],
        resourceDeltas,
        repeatableDps,
        repeatableWallDps,
      };
    }

    if (yieldSlice) {
      await yieldSlice();
      if (isCancelled?.()) {
        return {
          sustainable: false,
          loopsVerified: loopIdx - 1,
          convergedAtLoop: null,
          carryPersonalReactor: carryPersonal,
          firstWarning: null,
          warnings: [],
          resourceDeltas,
          repeatableDps,
          repeatableWallDps,
        };
      }
    }

    const loopRes = runSimulation(scenario, pack, {
      collectTrace: false,
      collectCarryOver: true,
      skipValidation: true,
      initialCarryOver: nextCarry,
    });

    const warnings = inspectLoopWarnings(loopIdx, scenario, loopRes, baseResult);
    if (warnings.length > 0) {
      return {
        sustainable: false,
        loopsVerified: loopIdx,
        convergedAtLoop: null,
        carryPersonalReactor: carryPersonal,
        firstWarning: warnings[0]!,
        warnings,
        resourceDeltas,
        repeatableDps,
        repeatableWallDps,
      };
    }

    seenStates.set(fp, loopIdx);
    prevCarry = loopRes.finalCarryOver ?? nextCarry;
  }

  return {
    sustainable: true,
    loopsVerified: clampedMaxLoops,
    convergedAtLoop: null,
    carryPersonalReactor: carryPersonal,
    firstWarning: null,
    warnings: [],
    resourceDeltas,
    repeatableDps,
    repeatableWallDps,
  };
}

function buildSegmentStats(
  startMs: number,
  endMs: number,
  combatDurationMs: number,
  rosterIds: readonly string[],
  damageByActor: Record<string, number>,
): OpeningCycleSegmentStats {
  let total = 0;
  const normalized: Record<string, number> = {};
  for (const cid of rosterIds) {
    const v = damageByActor[cid] ?? 0;
    normalized[cid] = v;
    total += v;
  }
  for (const [cid, v] of Object.entries(damageByActor)) {
    if (!(cid in normalized)) {
      normalized[cid] = v;
      total += v;
    }
  }
  const durationMs = Math.max(0, endMs - startMs);
  const combatSec = Math.max(1e-6, combatDurationMs / 1000);
  const wallSec = Math.max(1e-6, durationMs / 1000);
  const keys = Object.keys(normalized);
  const pctList = computeSharePercentages(keys.map((k) => normalized[k] ?? 0));
  const shares: Record<string, number> = {};
  for (let i = 0; i < keys.length; i++) {
    shares[keys[i]!] = pctList[i] ?? 0;
  }
  return {
    startMs: r2(startMs),
    endMs: r2(endMs),
    durationMs: r2(durationMs),
    combatDurationMs: r2(combatDurationMs),
    totalPopupDamage: total,
    dps: durationMs > 0 ? r2(total / combatSec) : 0,
    wallDps: durationMs > 0 ? r2(total / wallSec) : 0,
    damageByActor: normalized,
    sharePctByActor: shares,
  };
}

export function evaluateOpeningCycleMode(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  baseResult: SimRunResult,
): OpeningCycleReport {
  const durationMs = scenario.durationMs;
  const splitMs = Math.max(
    0,
    Math.min(durationMs, scenario.cycleStartWorldMs ?? Math.round(durationMs * 0.4)),
  );
  const rosterIds = scenario.roster.map((m) => m.characterId);

  const openDmg: Record<string, number> = {};
  const cycleDmg: Record<string, number> = {};
  for (const entry of baseResult.damageLedger) {
    if (entry.worldMs < splitMs - 1e-6) {
      openDmg[entry.actorId] = (openDmg[entry.actorId] ?? 0) + entry.breakdown.popupDamage;
    } else {
      cycleDmg[entry.actorId] = (cycleDmg[entry.actorId] ?? 0) + entry.breakdown.popupDamage;
    }
  }

  const fallbackRatio =
    baseResult.metrics.finalWorldMs > 1e-6
      ? baseResult.metrics.finalCombatMs / baseResult.metrics.finalWorldMs
      : 1;
  const splitCombatMs = interpolateCombatMsAtWorldMs(
    baseResult.clockSamples,
    splitMs,
    fallbackRatio,
  );
  const openingCombatMs = Math.max(0, splitCombatMs);
  const cycleCombatMs = Math.max(0, baseResult.metrics.finalCombatMs - splitCombatMs);

  const opening = buildSegmentStats(0, splitMs, openingCombatMs, rosterIds, openDmg);
  const cycle = buildSegmentStats(splitMs, durationMs, cycleCombatMs, rosterIds, cycleDmg);

  // Append one verbatim cycle continuation at the tail (carrying full buffs/summons/enemy/resources)
  const cycleDurMs = durationMs - splitMs;
  if (cycleDurMs < 50) {
    return {
      cycleStartWorldMs: splitMs,
      opening,
      cycle,
      handoffChecked: false,
      handoffOk: true,
      handoffWarnings: [],
    };
  }

  const cycleCmdIds = new Set<string>();
  const resolvedStartByCmd = new Map<string, number>();
  for (const cmd of scenario.commands) {
    const out = baseResult.commandOutcomes[cmd.id];
    const startMs =
      out?.worldMs ??
      (cmd.anchor.type === 'world'
        ? cmd.anchor.timeMs
        : (resolvedStartByCmd.get(cmd.anchor.afterCmdId) ?? 0) + (cmd.anchor.localFrame / 60) * 1000);
    resolvedStartByCmd.set(cmd.id, startMs);
    if (startMs >= splitMs - 1e-6) {
      cycleCmdIds.add(cmd.id);
    }
  }

  const clonedCommands: ScenarioCommand[] = [];
  const cloneIdMap = new Map<string, string>();
  for (const cmd of scenario.commands) {
    if (!cycleCmdIds.has(cmd.id)) continue;
    const cloneId = `${cmd.id}__cyc2`;
    cloneIdMap.set(cmd.id, cloneId);
  }
  for (const cmd of scenario.commands) {
    if (!cycleCmdIds.has(cmd.id)) continue;
    const cloneId = cloneIdMap.get(cmd.id)!;
    let anchor: CommandAnchor;
    if (cmd.anchor.type === 'relative' && cloneIdMap.has(cmd.anchor.afterCmdId)) {
      anchor = {
        type: 'relative',
        afterCmdId: cloneIdMap.get(cmd.anchor.afterCmdId)!,
        localFrame: cmd.anchor.localFrame,
      };
    } else {
      const origStart = resolvedStartByCmd.get(cmd.id) ?? splitMs;
      anchor = {
        type: 'world',
        timeMs: Math.round(origStart + cycleDurMs),
      };
    }
    clonedCommands.push({
      ...cmd,
      id: cloneId,
      anchor,
    });
  }

  const clonedSwitches: ScenarioSwitchCommand[] = [];
  for (const sw of scenario.switchCommands ?? []) {
    if (sw.timeMs >= splitMs - 1e-6) {
      clonedSwitches.push({
        ...sw,
        timeMs: Math.round(sw.timeMs + cycleDurMs),
      });
    }
  }

  if (clonedCommands.length === 0) {
    return {
      cycleStartWorldMs: splitMs,
      opening,
      cycle,
      handoffChecked: true,
      handoffOk: true,
      handoffWarnings: [],
    };
  }

  const extendedScenario: CombatScenario = {
    ...scenario,
    durationMs: Math.min(600_000, Math.round(durationMs + cycleDurMs)),
    commands: [...scenario.commands, ...clonedCommands],
    ...(clonedSwitches.length > 0
      ? { switchCommands: [...(scenario.switchCommands ?? []), ...clonedSwitches] }
      : {}),
  };

  const extRes = runSimulation(extendedScenario, pack, {
    collectTrace: false,
    skipValidation: true,
  });

  const handoffWarnings: RotationCycleWarning[] = [];
  for (const cCmd of clonedCommands) {
    const out = extRes.commandOutcomes[cCmd.id];
    const origId = cCmd.id.replace(/__cyc2$/, '');
    const origOut = baseResult.commandOutcomes[origId];
    if (!out || out.status === 'unreached') {
      handoffWarnings.push({
        loopIndex: 2,
        commandId: origId,
        skillId: cCmd.skillId,
        characterId: cCmd.characterId,
        kind: 'unreached',
        reasonCode: out?.reasonCode ?? 'UNREACHED_WITHIN_DURATION',
        detail: out?.detail ?? 'Cloned cycle command did not trigger on handoff',
      });
    } else if (out.status === 'rejected' || out.status === 'skipped_parent_failed') {
      handoffWarnings.push({
        loopIndex: 2,
        commandId: origId,
        skillId: cCmd.skillId,
        characterId: cCmd.characterId,
        kind: 'rejected',
        reasonCode: out.reasonCode,
        detail: out.detail,
      });
    } else if (origOut && origOut.status === 'accepted' && out.status !== 'accepted') {
      handoffWarnings.push({
        loopIndex: 2,
        commandId: origId,
        skillId: cCmd.skillId,
        characterId: cCmd.characterId,
        kind: 'status_changed',
        reasonCode: out.reasonCode,
        detail: `Cycle handoff changed status to ${out.status}`,
      });
    }
  }
  const baseRejSw = baseResult.metrics.rejectedSwitches ?? 0;
  const extRejSw = extRes.metrics.rejectedSwitches ?? 0;
  if (extRejSw > baseRejSw) {
    handoffWarnings.push({
      loopIndex: 2,
      commandId: 'switch',
      skillId: 'switch',
      characterId: scenario.roster[0]?.characterId ?? '',
      kind: 'switch_rejected',
      reasonCode: 'GATE_SWITCH_COOLDOWN_ACTIVE',
      detail: `Cycle handoff rejected ${extRejSw - baseRejSw} switch(es)`,
    });
  }

  return {
    cycleStartWorldMs: splitMs,
    opening,
    cycle,
    handoffChecked: true,
    handoffOk: handoffWarnings.length === 0,
    handoffWarnings,
  };
}

export function evaluateKillMode(
  scenario: CombatScenario,
  baseResult: SimRunResult,
): KillModeReport {
  const targets = baseResult.targetSummaries;
  const lockOneHpBlocked =
    Boolean(scenario.enemy.lockOneHp) ||
    Boolean(scenario.extraTargets?.some((et) => et.lockOneHp));

  let totalTargetMaxHp = 0;
  let totalHpLost = 0;
  let targetsKilled = 0;
  let latestDeathWorldMs: number | null = null;

  for (const t of targets) {
    totalTargetMaxHp += Math.max(0, t.maxHp);
    const lost = Math.max(0, Math.min(t.maxHp, t.maxHp - t.currentHp));
    totalHpLost += lost;
    if (t.isDead) {
      targetsKilled += 1;
      if (t.deathWorldMs !== null && t.deathWorldMs !== undefined) {
        if (latestDeathWorldMs === null || t.deathWorldMs > latestDeathWorldMs) {
          latestDeathWorldMs = t.deathWorldMs;
        }
      }
    }
  }

  const targetsTotal = Math.max(1, targets.length);
  const killed = !lockOneHpBlocked && targets.length > 0 && targetsKilled === targets.length && totalTargetMaxHp > 0;
  const rawPopupDamage = baseResult.metrics.totalPopupDamage;
  // Cap effective damage strictly at totalTargetMaxHp (truncates lethal blow overkill!)
  const effectiveDamage = lockOneHpBlocked
    ? Math.min(rawPopupDamage, totalTargetMaxHp)
    : Math.min(totalTargetMaxHp, Math.round(totalHpLost));
  const overkillDamage = Math.max(0, rawPopupDamage - effectiveDamage);

  let killWorldMs: number | null = null;
  let killCombatMs: number | null = null;
  if (killed && latestDeathWorldMs !== null) {
    killWorldMs = latestDeathWorldMs;
    // Prefer exact combatMs recorded on the latest TargetDied event if trace was collected
    let eventCombatMs: number | null = null;
    for (let i = baseResult.events.length - 1; i >= 0; i--) {
      const ev = baseResult.events[i]!;
      if (ev.kind === SIM_EVENT_KIND.TargetDied && Math.abs(ev.worldMs - latestDeathWorldMs) <= 1.0) {
        eventCombatMs = ev.combatMs;
        break;
      }
    }
    if (eventCombatMs !== null) {
      killCombatMs = r2(eventCombatMs);
    } else {
      const ratio =
        baseResult.metrics.finalWorldMs > 1e-6
          ? baseResult.metrics.finalCombatMs / baseResult.metrics.finalWorldMs
          : 1;
      killCombatMs = r2(interpolateCombatMsAtWorldMs(baseResult.clockSamples, latestDeathWorldMs, ratio));
    }
  }

  const denomCombatSec = Math.max(
    1e-6,
    (killCombatMs !== null && killCombatMs > 0 ? killCombatMs : baseResult.metrics.finalCombatMs) / 1000,
  );
  const denomWallSec = Math.max(
    1e-6,
    (killWorldMs !== null && killWorldMs > 0 ? killWorldMs : baseResult.metrics.finalWorldMs) / 1000,
  );

  return {
    lockOneHpBlocked,
    killed,
    targetsKilled,
    targetsTotal,
    totalTargetMaxHp: Math.round(totalTargetMaxHp),
    effectiveDamage: Math.round(effectiveDamage),
    overkillDamage: Math.round(overkillDamage),
    rawPopupDamage,
    killWorldMs,
    killCombatMs,
    killDps: r2(effectiveDamage / denomCombatSec),
    killWallDps: r2(effectiveDamage / denomWallSec),
  };
}

/**
 * Unified rotation evaluator supporting all 4 modes ('single' | 'repeatable' | 'opening_cycle' | 'kill').
 */
export function runRotationWithMode(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  options?: RunRotationWithModeOptions,
): RunRotationWithModeResult {
  const mode: RotationMode = options?.modeOverride ?? scenario.rotationMode ?? ROTATION_MODE.Single;
  const needCarry = mode === ROTATION_MODE.Repeatable;
  const result = runSimulation(scenario, pack, {
    ...options,
    collectCarryOver: needCarry || options?.collectCarryOver,
  });

  if (result.status !== 'ok' || mode === ROTATION_MODE.Single) {
    return {
      result,
      modeReport: { mode },
    };
  }

  if (mode === ROTATION_MODE.Repeatable) {
    const cycle = evaluateRepeatableMode(scenario, pack, result, options?.maxRepeatLoops ?? 8);
    return {
      result,
      modeReport: { mode, cycle },
    };
  }

  if (mode === ROTATION_MODE.OpeningCycle) {
    const openingCycle = evaluateOpeningCycleMode(scenario, pack, result);
    return {
      result,
      modeReport: { mode, openingCycle },
    };
  }

  const kill = evaluateKillMode(scenario, result);
  return {
    result,
    modeReport: { mode, kill },
  };
}
