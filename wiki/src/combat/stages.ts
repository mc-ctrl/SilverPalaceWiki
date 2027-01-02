/**
 * Silver Palace Combat Simulator — Pure Stage Preset Conversion & Source Provenance (Phase A2 / C3)
 *
 * Shared zero-DOM pure functions used identically by Workbench (`store.ts`),
 * Roster Solver (`RosterSolverPanel.tsx` / `roster-solver.ts`), CLI, and tests:
 * - Rebuilds primary enemy, extra targets (1..4), resistances, poise/stun/weaken durations,
 *   scenario duration, environment modifiers/room affixes, and opening resources from scratch
 *   so zero stale fields leak across stage switches (1->2, 2->1, 1->4, A<->B swap, reload).
 * - Resolves `lockOneHp` explicitly from rotation mode & caller policy, and strictly rejects
 *   `lockOneHp: true` in `ROTATION_MODE.Kill`.
 * - Preserves source archetype provenance whenever a stage lacks a compiled enemy move shard.
 */

import {
  ROTATION_MODE,
  type CombatScenario,
  type RotationMode,
  type ScenarioExtraTarget,
  type StagePresetDef,
} from './contracts.ts';

export type StagePresetInput = Pick<
  StagePresetDef,
  | 'id'
  | 'primaryEnemyId'
  | 'sourceArchetypeId'
  | 'hasEnemyMoveShard'
  | 'level'
  | 'targetCount'
  | 'maxHp'
  | 'atk'
  | 'defense'
  | 'maxStun'
  | 'stunTimeMs'
  | 'staticWeakenDurationMs'
  | 'abnormalThreshold'
  | 'resonanceRes'
  | 'elementRes'
  | 'envTeamAtkPctBp'
  | 'initialFullUlt'
  | 'roomAffixId'
>;

export interface ApplyStagePresetOptions {
  /**
   * Explicit lock-1-HP setting for non-kill modes (default `false`).
   * In `ROTATION_MODE.Kill`, `lockOneHp` is ALWAYS forced to `false` regardless of this option.
   */
  readonly lockOneHp?: boolean;
  /** Optional explicit rotation mode override applied before deciding `lockOneHp`. */
  readonly rotationMode?: RotationMode;
  /** Optional explicit scenario duration override in ms (clamped to valid positive finite ms). */
  readonly durationMs?: number;
}

export interface StageSourceProvenance {
  readonly stageId: string;
  readonly primaryEnemyId: string;
  readonly sourceArchetypeId: string;
  readonly hasEnemyMoveShard: boolean;
  readonly usesDummyMoveShell: boolean;
  readonly targetCount: number;
}

export function getStageSourceProvenance(stage: StagePresetInput): StageSourceProvenance {
  return {
    stageId: stage.id,
    primaryEnemyId: stage.primaryEnemyId,
    sourceArchetypeId: stage.sourceArchetypeId,
    hasEnemyMoveShard: stage.hasEnemyMoveShard,
    usesDummyMoveShell: !stage.hasEnemyMoveShard,
    targetCount: Math.max(1, Math.min(4, Math.trunc(stage.targetCount))),
  };
}

/**
 * Pure stage-to-scenario builder.
 * Always derives a fresh `CombatScenario` from `base` without mutating `base`,
 * rebuilding primary enemy, extra targets, resistances, poise/weaken durations,
 * scenario duration, environment affixes, and opening resources while stripping
 * all stale overrides, enemy scripts, and out-of-range command target references.
 */
export function applyStagePresetToScenario(
  base: CombatScenario,
  stage: StagePresetInput,
  options?: ApplyStagePresetOptions,
): CombatScenario {
  const effectiveRotationMode: RotationMode | undefined =
    options?.rotationMode ?? base.rotationMode;
  const isKillMode = effectiveRotationMode === ROTATION_MODE.Kill;
  // Kill mode strictly refuses lockOneHp; non-kill modes take explicit lockOneHp (default false).
  const resolvedLockOneHp = isKillMode ? false : Boolean(options?.lockOneHp);

  const clampedTargetCount = Math.max(1, Math.min(4, Math.trunc(stage.targetCount || 1)));
  const nextDurationMs =
    typeof options?.durationMs === 'number' && Number.isFinite(options.durationMs) && options.durationMs > 0
      ? Math.max(1_000, Math.min(600_000, Math.round(options.durationMs)))
      : base.durationMs;

  // Rebuild primary enemy cleanly from stage data (strips all stale overrides from prior stage)
  const nextEnemy: CombatScenario['enemy'] = {
    enemyId: stage.primaryEnemyId,
    scenarioKey: 'default',
    statMode: 'dummy',
    level: stage.level,
    maxHp: stage.maxHp,
    atkOverride: stage.atk,
    defenseOverride: stage.defense,
    elementResOverride: stage.elementRes,
    resonanceResOverride: stage.resonanceRes,
    abnormalThreshold: stage.abnormalThreshold,
    maxStunOverride: stage.maxStun,
    stunTimeMsOverride: stage.stunTimeMs,
    staticWeakenDurationMsOverride: stage.staticWeakenDurationMs,
    lockOneHp: resolvedLockOneHp,
  };

  // Rebuild extra targets cleanly using canonical ScenarioExtraTarget fields
  const nextExtraTargets: ScenarioExtraTarget[] | undefined =
    clampedTargetCount > 1
      ? Array.from({ length: clampedTargetCount - 1 }, (_, i) => ({
          targetId: `target_${i + 2}`,
          label: `Target ${i + 2}`,
          level: stage.level,
          maxHp: stage.maxHp,
          defenseOverride: stage.defense,
          elementResOverride: stage.elementRes,
          resonanceResOverride: stage.resonanceRes,
          abnormalThreshold: stage.abnormalThreshold,
          maxStun: stage.maxStun,
          stunTimeMs: stage.stunTimeMs,
          staticWeakenDurationMsOverride: stage.staticWeakenDurationMs,
          lockOneHp: resolvedLockOneHp,
        }))
      : undefined;

  const validExtraTargetIds = new Set<string>(
    (nextExtraTargets ?? []).map((t) => t.targetId),
  );

  // Strip stale per-member opening liquid/reactor overrides so stage opening resources apply cleanly
  const nextRoster = base.roster.map((member) => {
    if (
      member.initialPermanentLiquid === undefined &&
      member.initialReactorEnergy === undefined
    ) {
      return member;
    }
    const {
      initialPermanentLiquid: _dropLiq,
      initialReactorEnergy: _dropReac,
      ...rest
    } = member;
    return rest;
  });

  // Drop stale command targetId references that no longer exist after shrinking targetCount (e.g. 4->1 or 2->1)
  const nextCommands = base.commands.map((cmd) => {
    if (
      cmd.targetId !== undefined &&
      cmd.targetId !== 'enemy' &&
      !validExtraTargetIds.has(cmd.targetId)
    ) {
      const { targetId: _dropTarget, ...rest } = cmd;
      return rest;
    }
    return cmd;
  });

  const nextCycleStartWorldMs =
    base.cycleStartWorldMs !== undefined && base.cycleStartWorldMs < nextDurationMs
      ? base.cycleStartWorldMs
      : undefined;

  return {
    ...base,
    durationMs: nextDurationMs,
    ...(effectiveRotationMode !== undefined ? { rotationMode: effectiveRotationMode } : {}),
    cycleStartWorldMs: nextCycleStartWorldMs,
    roster: nextRoster,
    enemy: nextEnemy,
    enemyScript: undefined,
    extraTargets: nextExtraTargets,
    environment: {
      stagePresetId: stage.id,
      envTeamAtkPctBp: stage.envTeamAtkPctBp,
      initialFullUlt: stage.initialFullUlt,
      ...(stage.roomAffixId ? { roomAffixId: stage.roomAffixId } : {}),
    },
    commands: nextCommands,
  };
}
