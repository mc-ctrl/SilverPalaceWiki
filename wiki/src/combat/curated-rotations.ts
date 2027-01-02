/**
 * Silver Palace Combat Simulator — Static Curated Rotation Plaza Contract & Auditor (Phase D2/D3)
 *
 * Pure zero-DOM erasable TS module shared by CI (`combat-cli.ts audit-curated`) and
 * Browser View 4 (`PlazaView.tsx`):
 * - Defines the zero-backend static `curated_rotations.json` schema.
 * - Re-runs every curated entry live against the current engine version (so displayed DPS
 *   is NEVER stale across patches!) and verifies 0 schema issues, 0 command/switch rejections,
 *   repeatable cycle closure, and offensive-assist compliance when flagged.
 */

import {
  ROTATION_MODE,
  validateScenario,
  type CombatScenario,
  type LoadedCombatPack,
  type RotationMode,
} from './contracts.ts';
import {
  computeSquadInvestmentCost,
  investmentLookupFromPack,
  type SquadInvestmentCost,
} from './investment-cost.ts';
import { validateOffensiveAssistRotation } from './offensive-assist.ts';
import { extractCandidateEvalMetric } from './optimizer.ts';
import { runRotationWithMode } from './rotation-modes.ts';

export interface CuratedRotationEntry {
  readonly id: string;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly author: string;
  readonly version: string;
  readonly tags: readonly string[];
  readonly stagePresetId: string;
  readonly rotationMode: RotationMode;
  readonly offensiveAssist?: boolean;
  readonly notesZh: string;
  readonly notesEn: string;
  readonly scenario: CombatScenario;
}

export interface CuratedRotationsPack {
  readonly schemaVersion: string;
  readonly gameBuild: string;
  readonly updatedAt: string;
  readonly entries: readonly CuratedRotationEntry[];
}

export interface CuratedEntryAuditResult {
  readonly id: string;
  readonly ok: boolean;
  readonly dps: number;
  readonly repeatableDps: number;
  readonly totalPopupDamage: number;
  readonly isLegal: boolean;
  readonly acceptedCommands: number;
  readonly rejectedCommands: number;
  readonly acceptedSwitches: number;
  readonly rejectedSwitches: number;
  readonly cycleSustainable: boolean | null;
  readonly killed: boolean | null;
  readonly killCombatMs: number | null;
  readonly offensiveAssistCompliant: boolean | null;
  readonly investmentCost: SquadInvestmentCost;
  readonly errors: readonly string[];
}

export interface CuratedPackAuditSummary {
  readonly ok: boolean;
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  readonly results: readonly CuratedEntryAuditResult[];
}

/**
 * Re-simulates a single curated rotation entry at current pack/engine version and
 * verifies 0 errors, 0 rejected commands/switches, cycle sustainability, and assist compliance.
 */
export function auditCuratedRotationEntry(
  entry: CuratedRotationEntry,
  pack: LoadedCombatPack,
): CuratedEntryAuditResult {
  const errors: string[] = [];
  // Normalize packHash to current pack so curated entries survive incremental shard rebuilds
  const scenario: CombatScenario = {
    ...entry.scenario,
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
  };
  const investmentCost = computeSquadInvestmentCost(scenario, investmentLookupFromPack(pack));

  const valReport = validateScenario(scenario, pack);
  if (!valReport.ok) {
    for (const iss of valReport.issues) {
      if (iss.severity === 'error') errors.push(`VALIDATE[${iss.code}]: ${iss.message}`);
    }
  }

  const { result, modeReport } = runRotationWithMode(scenario, pack, {
    collectTrace: scenario.rotationMode === ROTATION_MODE.Kill,
  });
  const metric = extractCandidateEvalMetric(scenario, result);
  if (result.status !== 'ok') {
    errors.push(`SIM_STATUS: ${result.status}`);
  }
  if (!metric.isLegal) {
    errors.push(
      `ILLEGAL_ROTATION: accepted=${metric.acceptedCommands}/${metric.expectedCommands}, rejCmd=${metric.rejectedCommands}, rejSw=${metric.rejectedSwitches}`,
    );
  }

  let cycleSustainable: boolean | null = null;
  if (scenario.rotationMode === ROTATION_MODE.Repeatable && modeReport.cycle) {
    cycleSustainable = modeReport.cycle.sustainable;
    if (!modeReport.cycle.sustainable) {
      errors.push(
        `CYCLE_BROKEN: ${modeReport.cycle.firstWarning?.reasonCode ?? 'unknown'} (${modeReport.cycle.firstWarning?.detail ?? ''})`,
      );
    }
  }

  let killed: boolean | null = null;
  let killCombatMs: number | null = null;
  if (scenario.rotationMode === ROTATION_MODE.Kill && modeReport.kill) {
    killed = modeReport.kill.killed;
    killCombatMs = modeReport.kill.killCombatMs;
    if (!modeReport.kill.killed) {
      errors.push('KILL_NOT_REACHED: target did not die within scenario duration');
    }
  }

  let offensiveAssistCompliant: boolean | null = null;
  if (scenario.offensiveAssist) {
    const oa = validateOffensiveAssistRotation(scenario, pack);
    offensiveAssistCompliant = oa.compliant;
    if (!oa.compliant) {
      errors.push(
        `OFFENSIVE_ASSIST_MISMATCH: ${oa.firstMismatch?.commandId ?? ''} (${oa.firstMismatch?.reason ?? ''})`,
      );
    }
  }

  return {
    id: entry.id,
    ok: errors.length === 0,
    dps: Math.round(result.metrics.dps * 100) / 100,
    repeatableDps:
      Math.round((modeReport.cycle?.repeatableDps ?? result.metrics.dps) * 100) / 100,
    totalPopupDamage: result.metrics.totalPopupDamage,
    isLegal: Boolean(metric.isLegal),
    acceptedCommands: metric.acceptedCommands,
    rejectedCommands: metric.rejectedCommands,
    acceptedSwitches: metric.acceptedSwitches ?? 0,
    rejectedSwitches: metric.rejectedSwitches ?? 0,
    cycleSustainable,
    killed,
    killCombatMs,
    offensiveAssistCompliant,
    investmentCost,
    errors,
  };
}

export function auditCuratedRotationsPack(
  curatedPack: CuratedRotationsPack,
  pack: LoadedCombatPack,
): CuratedPackAuditSummary {
  const results = curatedPack.entries.map((entry) => auditCuratedRotationEntry(entry, pack));
  const passed = results.filter((r) => r.ok).length;
  return {
    ok: passed === results.length && results.length > 0,
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}
