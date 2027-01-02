import {
  applyStagePresetToScenario,
  getStageSourceProvenance,
  type ApplyStagePresetOptions,
  type StagePresetInput,
  type StageSourceProvenance,
} from '../../combat/stages.ts';
import type { CombatScenario } from '../../combat/contracts.ts';

export {
  applyStagePresetToScenario,
  getStageSourceProvenance,
  type ApplyStagePresetOptions,
  type StagePresetInput,
  type StageSourceProvenance,
};

/**
 * Compatibility wrapper around `applyStagePresetToScenario`.
 * Prefer passing explicit `ApplyStagePresetOptions` (`{ lockOneHp, durationMs, rotationMode }`).
 */
export function withStage(
  prev: CombatScenario,
  stage: StagePresetInput,
  optionsOrLock: boolean | ApplyStagePresetOptions = false,
): CombatScenario {
  const opts: ApplyStagePresetOptions =
    typeof optionsOrLock === 'boolean' ? { lockOneHp: optionsOrLock } : optionsOrLock;
  return applyStagePresetToScenario(prev, stage, opts);
}
