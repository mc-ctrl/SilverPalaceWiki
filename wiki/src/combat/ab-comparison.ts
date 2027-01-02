/**
 * Silver Palace Combat Simulator — Structured A/B Alignment & Comparison Engine (Phase A4 / 3A / Batch 5)
 *
 * Pure zero-DOM erasable TS aligning two trace-enabled runs across:
 * 1. Identical statistical window (full window, normal non-stun window, and common [0, min(durA, durB)] overlap)
 * 2. Characters & Actions (all columns + damage/stun/resonance share deltas + ER% states)
 * 3. Targets (primary & extra targets)
 * 4. Resource Pools (permanent_liquid, reactor_personal, reactor_shared)
 * 5. Buff Coverage (time%, hit%, dmg%, activeMs, stacks, DoT ticks)
 * 6. Resonance Elements & Procs (round-by-round alignment by target + element + roundIndex)
 * 7. Full RFC-4180 CSV export strictly distinguishing absent (`null` -> empty) vs zero (`0` -> `"0"`).
 */

import {
  buildRotationContributionSummary,
  computeSharePercentages,
  type ActionContributionSummary,
  type ActorContributionSummary,
  type RotationContributionSummary,
  type UltimateEfficiencySummary,
} from './analytics.ts';
import type { BuffCoverageEntry } from './buffs.ts';
import { REACTOR_MODE, type CombatScenario, type LoadedCombatPack } from './contracts.ts';
import type { ResonanceProcRecord } from './resonance.ts';
import type { ResourceLedgerEntry, SimRunResult, TargetSlotSummary } from './runtime.ts';

export type AbRowPresence = 'both' | 'only_a' | 'only_b';

export interface AbNumericDelta {
  readonly a: number | null;
  readonly b: number | null;
  readonly delta: number | null;
  readonly deltaPct: number | null;
}

export type AbErCellState = 'absent' | 'unused' | 'impossible' | 'value';

export interface AbErDelta {
  readonly aState: AbErCellState;
  readonly bState: AbErCellState;
  readonly a: number | null;
  readonly b: number | null;
  readonly delta: number | null;
}

export interface AbWindowAlignment {
  readonly durationMsA: number;
  readonly durationMsB: number;
  readonly commonDurationMs: number;
  readonly sameDuration: boolean;
  readonly stunWindowMsA: number;
  readonly stunWindowMsB: number;
  readonly normalWindowMsA: number;
  readonly normalWindowMsB: number;
  readonly commonWindowDamage: AbNumericDelta;
  readonly commonWindowDps: AbNumericDelta;
}

export interface AbTeamComparison {
  readonly totalPopupDamage: AbNumericDelta;
  readonly normalWindowDamage: AbNumericDelta;
  readonly stunWindowDamage: AbNumericDelta;
  readonly directDamage: AbNumericDelta;
  readonly resonanceDamage: AbNumericDelta;
  readonly summonDamage: AbNumericDelta;
  readonly bonusDamage: AbNumericDelta;
  readonly dotDamage: AbNumericDelta;
  readonly teamDps: AbNumericDelta;
  readonly normalTeamDps: AbNumericDelta;
  readonly totalStunApplied: AbNumericDelta;
  readonly totalResonanceGain: AbNumericDelta;
  readonly resonanceTotalProcs: AbNumericDelta;
  readonly resonanceTotalStrikes: AbNumericDelta;
  readonly resonanceTotalCrits: AbNumericDelta;
  readonly resonanceTotalDamage: AbNumericDelta;
  readonly totalHits: AbNumericDelta;
  readonly critHits: AbNumericDelta;
  readonly hitStopCount: AbNumericDelta;
}

export interface AbActionComparisonRow {
  readonly skillId: string;
  readonly presence: AbRowPresence;
  readonly casts: AbNumericDelta;
  readonly hits: AbNumericDelta;
  readonly fieldSec: AbNumericDelta;
  readonly normalFieldSec: AbNumericDelta;
  readonly totalPopupDamage: AbNumericDelta;
  readonly normalWindowDamage: AbNumericDelta;
  readonly damageSharePct: AbNumericDelta;
  readonly stunApplied: AbNumericDelta;
  readonly stunSharePct: AbNumericDelta;
  readonly resonanceGain: AbNumericDelta;
  readonly resonanceSharePct: AbNumericDelta;
  readonly dpsOnField: AbNumericDelta;
  readonly stunPerSecOnField: AbNumericDelta;
  readonly resonancePerSecOnField: AbNumericDelta;
}

export interface AbActorComparisonRow {
  readonly characterId: string;
  readonly presence: AbRowPresence;
  readonly fieldSec: AbNumericDelta;
  readonly normalFieldSec: AbNumericDelta;
  readonly fieldSharePct: AbNumericDelta;
  readonly casts: AbNumericDelta;
  readonly hits: AbNumericDelta;
  readonly critHits: AbNumericDelta;
  readonly totalPopupDamage: AbNumericDelta;
  readonly normalWindowDamage: AbNumericDelta;
  readonly damageSharePct: AbNumericDelta;
  readonly normalDamageSharePct: AbNumericDelta;
  readonly directDamage: AbNumericDelta;
  readonly resonanceDamage: AbNumericDelta;
  readonly summonDamage: AbNumericDelta;
  readonly bonusDamage: AbNumericDelta;
  readonly dotDamage: AbNumericDelta;
  readonly dpsTeam: AbNumericDelta;
  readonly dpsOnField: AbNumericDelta;
  readonly dpsNormalField: AbNumericDelta;
  readonly stunApplied: AbNumericDelta;
  readonly stunSharePct: AbNumericDelta;
  readonly stunPerSecOnField: AbNumericDelta;
  readonly stunPerSecNormalField: AbNumericDelta;
  readonly resonanceGain: AbNumericDelta;
  readonly resonanceSharePct: AbNumericDelta;
  readonly resonanceProcsOwned: AbNumericDelta;
  readonly erCurrentPct: AbNumericDelta;
  readonly erMinSingle: AbErDelta;
  readonly erMinLoop: AbErDelta;
  readonly actions: readonly AbActionComparisonRow[];
}

export interface AbTargetComparisonRow {
  readonly targetId: string;
  readonly label: string;
  readonly presence: AbRowPresence;
  readonly popupDamageTaken: AbNumericDelta;
  readonly damageSharePct: AbNumericDelta;
  readonly damageTakenRaw: AbNumericDelta;
  readonly hitsTaken: AbNumericDelta;
  readonly hpRemaining: AbNumericDelta;
  readonly maxHp: AbNumericDelta;
  readonly stunEnd: AbNumericDelta;
  readonly maxStun: AbNumericDelta;
  readonly breakDefLoss: AbNumericDelta;
}

export interface AbResourcePoolComparisonRow {
  readonly pool: ResourceLedgerEntry['pool'];
  readonly recipientId: string;
  readonly presence: AbRowPresence;
  readonly openingBalance: AbNumericDelta;
  readonly totalGained: AbNumericDelta;
  readonly totalSpent: AbNumericDelta;
  readonly totalOverflow: AbNumericDelta;
  readonly netDelta: AbNumericDelta;
  readonly endingBalance: AbNumericDelta;
}

export interface AbBuffCoverageComparisonRow {
  readonly targetId: string;
  readonly buffId: number;
  readonly presence: AbRowPresence;
  readonly activeMs: AbNumericDelta;
  readonly timeCoveragePct: AbNumericDelta;
  readonly hitCoveragePct: AbNumericDelta;
  readonly damageCoveragePct: AbNumericDelta;
  readonly avgStacksWhileActive: AbNumericDelta;
  readonly totalDotTicks: AbNumericDelta;
}

export interface AbResonanceElementComparisonRow {
  readonly element: string;
  readonly presence: AbRowPresence;
  readonly procs: AbNumericDelta;
  readonly strikes: AbNumericDelta;
  readonly crits: AbNumericDelta;
  readonly totalPopupDamage: AbNumericDelta;
  readonly damageSharePct: AbNumericDelta;
}

export interface AbResonanceProcComparisonRow {
  readonly targetId: string;
  readonly element: string;
  readonly roundIndex: number;
  readonly presence: AbRowPresence;
  readonly ownerIdA: string | null;
  readonly ownerIdB: string | null;
  readonly worldMs: AbNumericDelta;
  readonly strikeCount: AbNumericDelta;
  readonly critProcs: AbNumericDelta;
  readonly totalPopupDamage: AbNumericDelta;
  readonly blendedAtk: AbNumericDelta;
}

export interface AbComparisonReport {
  readonly window: AbWindowAlignment;
  readonly team: AbTeamComparison;
  readonly actors: readonly AbActorComparisonRow[];
  readonly targets: readonly AbTargetComparisonRow[];
  readonly resourcePools: readonly AbResourcePoolComparisonRow[];
  readonly buffCoverage: readonly AbBuffCoverageComparisonRow[];
  readonly resonanceByElement: readonly AbResonanceElementComparisonRow[];
  readonly resonanceProcs: readonly AbResonanceProcComparisonRow[];
}

export interface AbCsvLabels {
  readonly resolveCharacterName?: (characterId: string) => string;
  readonly resolveSkillName?: (characterId: string, skillId: string) => string;
  readonly resolveTargetName?: (targetId: string) => string;
  readonly resolveBuffName?: (buffId: number) => string;
  readonly resolvePoolName?: (pool: ResourceLedgerEntry['pool']) => string;
  readonly resolveElementName?: (element: string) => string;
}

function roundTo(v: number, digits: number): number {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

export function makeAbNumericDelta(
  a: number | null,
  b: number | null,
  digits = 2,
): AbNumericDelta {
  const va = a === null || !Number.isFinite(a) ? null : roundTo(a, digits);
  const vb = b === null || !Number.isFinite(b) ? null : roundTo(b, digits);
  if (va === null || vb === null) {
    return { a: va, b: vb, delta: null, deltaPct: null };
  }
  const delta = roundTo(vb - va, digits);
  const deltaPct = Math.abs(va) > 1e-9 ? roundTo(((vb - va) / va) * 100, 2) : null;
  return { a: va, b: vb, delta, deltaPct };
}

function makeAbErDelta(
  aPresent: boolean,
  aVal: number | null | undefined,
  bPresent: boolean,
  bVal: number | null | undefined,
): AbErDelta {
  const classify = (present: boolean, v: number | null | undefined): [AbErCellState, number | null] => {
    if (!present) return ['absent', null];
    if (v === undefined) return ['unused', null];
    if (v === null) return ['impossible', null];
    return ['value', roundTo(v, 1)];
  };
  const [aState, aNum] = classify(aPresent, aVal);
  const [bState, bNum] = classify(bPresent, bVal);
  const delta = aNum !== null && bNum !== null ? roundTo(bNum - aNum, 1) : null;
  return { aState, bState, a: aNum, b: bNum, delta };
}

function resolvePresence(hasA: boolean, hasB: boolean): AbRowPresence {
  if (hasA && hasB) return 'both';
  return hasB ? 'only_b' : 'only_a';
}

function sumDamageWithinMs(result: SimRunResult, maxWorldMs: number): number {
  let total = 0;
  for (let i = 0; i < result.damageLedger.length; i++) {
    const d = result.damageLedger[i]!;
    if (d.breakdown.route === 'Heal') continue;
    if (d.worldMs <= maxWorldMs + 1e-6) {
      total += d.breakdown.popupDamage;
    }
  }
  return Math.round(total);
}

interface ResourcePoolSnapshot {
  readonly pool: ResourceLedgerEntry['pool'];
  readonly recipientId: string;
  readonly openingBalance: number;
  readonly totalGained: number;
  readonly totalSpent: number;
  readonly totalOverflow: number;
  readonly netDelta: number;
  readonly endingBalance: number;
}

function collectResourcePoolSnapshots(
  scenario: CombatScenario,
  result: SimRunResult,
  pack: LoadedCombatPack,
): Map<string, ResourcePoolSnapshot> {
  const ledger = result.resourceLedger ?? [];
  const agg = new Map<
    string,
    {
      pool: ResourceLedgerEntry['pool'];
      recipientId: string;
      gained: number;
      spent: number;
      overflow: number;
    }
  >();

  const ensure = (pool: ResourceLedgerEntry['pool'], recipientId: string) => {
    const key = `${pool}::${recipientId}`;
    let rec = agg.get(key);
    if (!rec) {
      rec = { pool, recipientId, gained: 0, spent: 0, overflow: 0 };
      agg.set(key, rec);
    }
    return rec;
  };

  const isShared = result.reactorMode === REACTOR_MODE.SharedHilbert;
  for (const m of scenario.roster) {
    ensure('permanent_liquid', m.characterId);
    if (!isShared) {
      ensure('reactor_personal', m.characterId);
    }
  }
  if (isShared) {
    ensure('reactor_shared', 'team:shared_reactor');
  }

  for (let i = 0; i < ledger.length; i++) {
    const e = ledger[i]!;
    const rec = ensure(e.pool, e.recipientId);
    if (e.appliedAmount >= 0) rec.gained += e.appliedAmount;
    else rec.spent += -e.appliedAmount;
    if (e.overflowAmount > 0) rec.overflow += e.overflowAmount;
  }

  const out = new Map<string, ResourcePoolSnapshot>();
  for (const [key, rec] of agg.entries()) {
    let opening = 0;
    let ending = 0;
    if (rec.pool === 'permanent_liquid') {
      const m = scenario.roster.find((r) => r.characterId === rec.recipientId);
      const shard = pack.chars[rec.recipientId];
      const cap = shard?.permanentLiquidMax ?? 100;
      const ultCost = shard?.ultimateCostLiquid ?? cap;
      const defOpen = scenario.environment?.initialFullUlt ? Math.min(cap, ultCost) : 0;
      opening = Math.min(cap, Math.max(0, m?.initialPermanentLiquid ?? defOpen));
      ending = result.permanentLiquidByActor?.[rec.recipientId] ?? opening;
    } else if (rec.pool === 'reactor_personal') {
      const m = scenario.roster.find((r) => r.characterId === rec.recipientId);
      opening = Math.max(0, m?.initialReactorEnergy ?? 0);
      ending = result.energyByActor?.[rec.recipientId] ?? opening;
    } else {
      opening = Math.max(0, scenario.initialSharedReactorEnergy ?? 0);
      ending = result.sharedReactorEnergy ?? opening;
    }
    out.set(key, {
      pool: rec.pool,
      recipientId: rec.recipientId,
      openingBalance: roundTo(opening, 2),
      totalGained: roundTo(rec.gained, 2),
      totalSpent: roundTo(rec.spent, 2),
      totalOverflow: roundTo(rec.overflow, 2),
      netDelta: roundTo(ending - opening, 2),
      endingBalance: roundTo(ending, 2),
    });
  }
  return out;
}

export function buildAbComparisonReport(
  scenarioA: CombatScenario,
  resultA: SimRunResult,
  scenarioB: CombatScenario,
  resultB: SimRunResult,
  pack: LoadedCombatPack,
  precomputed?: {
    readonly contributionA?: RotationContributionSummary;
    readonly contributionB?: RotationContributionSummary;
  },
): AbComparisonReport {
  const contribA =
    precomputed?.contributionA ?? buildRotationContributionSummary(scenarioA, resultA, pack);
  const contribB =
    precomputed?.contributionB ?? buildRotationContributionSummary(scenarioB, resultB, pack);

  // 1. Statistical window alignment
  const durA = Math.max(1, contribA.durationMs);
  const durB = Math.max(1, contribB.durationMs);
  const commonDurationMs = Math.min(durA, durB);
  const sameDuration = Math.abs(durA - durB) <= 1;
  const commonDmgA = sameDuration ? contribA.totalPopupDamage : sumDamageWithinMs(resultA, commonDurationMs);
  const commonDmgB = sameDuration ? contribB.totalPopupDamage : sumDamageWithinMs(resultB, commonDurationMs);
  const commonSec = commonDurationMs / 1000;
  const commonDpsA = commonSec > 1e-6 ? commonDmgA / commonSec : 0;
  const commonDpsB = commonSec > 1e-6 ? commonDmgB / commonSec : 0;

  const window: AbWindowAlignment = {
    durationMsA: roundTo(durA, 1),
    durationMsB: roundTo(durB, 1),
    commonDurationMs: roundTo(commonDurationMs, 1),
    sameDuration,
    stunWindowMsA: roundTo(contribA.stunWindowMs, 1),
    stunWindowMsB: roundTo(contribB.stunWindowMs, 1),
    normalWindowMsA: roundTo(contribA.normalWindowMs, 1),
    normalWindowMsB: roundTo(contribB.normalWindowMs, 1),
    commonWindowDamage: makeAbNumericDelta(commonDmgA, commonDmgB, 0),
    commonWindowDps: makeAbNumericDelta(commonDpsA, commonDpsB, 2),
  };

  // 2. Team comparison
  const normalDpsA =
    contribA.normalWindowMs > 1e-6 ? (contribA.normalWindowDamage * 1000) / contribA.normalWindowMs : 0;
  const normalDpsB =
    contribB.normalWindowMs > 1e-6 ? (contribB.normalWindowDamage * 1000) / contribB.normalWindowMs : 0;

  const team: AbTeamComparison = {
    totalPopupDamage: makeAbNumericDelta(contribA.totalPopupDamage, contribB.totalPopupDamage, 0),
    normalWindowDamage: makeAbNumericDelta(contribA.normalWindowDamage, contribB.normalWindowDamage, 0),
    stunWindowDamage: makeAbNumericDelta(contribA.stunWindowDamage, contribB.stunWindowDamage, 0),
    directDamage: makeAbNumericDelta(contribA.directDamage, contribB.directDamage, 0),
    resonanceDamage: makeAbNumericDelta(contribA.resonanceDamage, contribB.resonanceDamage, 0),
    summonDamage: makeAbNumericDelta(contribA.summonDamage, contribB.summonDamage, 0),
    bonusDamage: makeAbNumericDelta(contribA.bonusDamage, contribB.bonusDamage, 0),
    dotDamage: makeAbNumericDelta(contribA.dotDamage, contribB.dotDamage, 0),
    teamDps: makeAbNumericDelta(contribA.teamDps, contribB.teamDps, 2),
    normalTeamDps: makeAbNumericDelta(normalDpsA, normalDpsB, 2),
    totalStunApplied: makeAbNumericDelta(contribA.totalStunApplied, contribB.totalStunApplied, 2),
    totalResonanceGain: makeAbNumericDelta(contribA.totalResonanceGain, contribB.totalResonanceGain, 2),
    resonanceTotalProcs: makeAbNumericDelta(resultA.resonance.totalProcs, resultB.resonance.totalProcs, 0),
    resonanceTotalStrikes: makeAbNumericDelta(resultA.resonance.totalStrikes, resultB.resonance.totalStrikes, 0),
    resonanceTotalCrits: makeAbNumericDelta(resultA.resonance.totalResonanceCrits, resultB.resonance.totalResonanceCrits, 0),
    resonanceTotalDamage: makeAbNumericDelta(
      resultA.resonance.totalResonancePopupDamage,
      resultB.resonance.totalResonancePopupDamage,
      0,
    ),
    totalHits: makeAbNumericDelta(resultA.metrics.totalHits, resultB.metrics.totalHits, 0),
    critHits: makeAbNumericDelta(resultA.metrics.critHits, resultB.metrics.critHits, 0),
    hitStopCount: makeAbNumericDelta(resultA.metrics.hitStopCount, resultB.metrics.hitStopCount, 0),
  };

  // 3. Per-character & per-action alignment
  const actorMapA = new Map<string, ActorContributionSummary>(
    contribA.actors.map((a) => [a.characterId, a]),
  );
  const actorMapB = new Map<string, ActorContributionSummary>(
    contribB.actors.map((a) => [a.characterId, a]),
  );
  const normalSharesA = computeSharePercentages(
    contribA.actors.map((a) => a.normalWindowDamage),
    1,
  );
  const normalShareMapA = new Map<string, number>(
    contribA.actors.map((a, i) => [a.characterId, normalSharesA[i] ?? 0]),
  );
  const normalSharesB = computeSharePercentages(
    contribB.actors.map((a) => a.normalWindowDamage),
    1,
  );
  const normalShareMapB = new Map<string, number>(
    contribB.actors.map((a, i) => [a.characterId, normalSharesB[i] ?? 0]),
  );

  const orderedActorIds: string[] = [];
  const seenActorIds = new Set<string>();
  for (const a of contribB.actors) {
    if (!seenActorIds.has(a.characterId)) {
      seenActorIds.add(a.characterId);
      orderedActorIds.push(a.characterId);
    }
  }
  for (const a of contribA.actors) {
    if (!seenActorIds.has(a.characterId)) {
      seenActorIds.add(a.characterId);
      orderedActorIds.push(a.characterId);
    }
  }

  const actors: AbActorComparisonRow[] = orderedActorIds.map((characterId) => {
    const a = actorMapA.get(characterId) ?? null;
    const b = actorMapB.get(characterId) ?? null;
    const presence = resolvePresence(a !== null, b !== null);

    const actMapA = new Map<string, ActionContributionSummary>(
      (a?.actions ?? []).map((x) => [x.skillId, x]),
    );
    const actMapB = new Map<string, ActionContributionSummary>(
      (b?.actions ?? []).map((x) => [x.skillId, x]),
    );
    const skillIds: string[] = [];
    const seenSkills = new Set<string>();
    for (const x of b?.actions ?? []) {
      if (!seenSkills.has(x.skillId)) {
        seenSkills.add(x.skillId);
        skillIds.push(x.skillId);
      }
    }
    for (const x of a?.actions ?? []) {
      if (!seenSkills.has(x.skillId)) {
        seenSkills.add(x.skillId);
        skillIds.push(x.skillId);
      }
    }

    const actions: AbActionComparisonRow[] = skillIds.map((skillId) => {
      const sa = actMapA.get(skillId) ?? null;
      const sb = actMapB.get(skillId) ?? null;
      return {
        skillId,
        presence: resolvePresence(sa !== null, sb !== null),
        casts: makeAbNumericDelta(sa ? sa.casts : null, sb ? sb.casts : null, 0),
        hits: makeAbNumericDelta(sa ? sa.hits : null, sb ? sb.hits : null, 0),
        fieldSec: makeAbNumericDelta(sa ? sa.fieldMs / 1000 : null, sb ? sb.fieldMs / 1000 : null, 2),
        normalFieldSec: makeAbNumericDelta(
          sa ? sa.normalFieldMs / 1000 : null,
          sb ? sb.normalFieldMs / 1000 : null,
          2,
        ),
        totalPopupDamage: makeAbNumericDelta(
          sa ? sa.totalPopupDamage : null,
          sb ? sb.totalPopupDamage : null,
          0,
        ),
        normalWindowDamage: makeAbNumericDelta(
          sa ? sa.normalWindowDamage : null,
          sb ? sb.normalWindowDamage : null,
          0,
        ),
        damageSharePct: makeAbNumericDelta(
          sa ? sa.damageSharePct : null,
          sb ? sb.damageSharePct : null,
          1,
        ),
        stunApplied: makeAbNumericDelta(sa ? sa.stunApplied : null, sb ? sb.stunApplied : null, 2),
        stunSharePct: makeAbNumericDelta(
          sa ? sa.stunSharePct : null,
          sb ? sb.stunSharePct : null,
          1,
        ),
        resonanceGain: makeAbNumericDelta(
          sa ? sa.resonanceGain : null,
          sb ? sb.resonanceGain : null,
          2,
        ),
        resonanceSharePct: makeAbNumericDelta(
          sa ? sa.resonanceSharePct : null,
          sb ? sb.resonanceSharePct : null,
          1,
        ),
        dpsOnField: makeAbNumericDelta(sa ? sa.dpsOnField : null, sb ? sb.dpsOnField : null, 2),
        stunPerSecOnField: makeAbNumericDelta(
          sa ? sa.stunPerSecOnField : null,
          sb ? sb.stunPerSecOnField : null,
          2,
        ),
        resonancePerSecOnField: makeAbNumericDelta(
          sa ? sa.resonancePerSecOnField : null,
          sb ? sb.resonancePerSecOnField : null,
          2,
        ),
      };
    });

    const ueA: UltimateEfficiencySummary | undefined = a?.ultimateEfficiency;
    const ueB: UltimateEfficiencySummary | undefined = b?.ultimateEfficiency;

    return {
      characterId,
      presence,
      fieldSec: makeAbNumericDelta(a ? a.fieldMs / 1000 : null, b ? b.fieldMs / 1000 : null, 2),
      normalFieldSec: makeAbNumericDelta(
        a ? a.normalFieldMs / 1000 : null,
        b ? b.normalFieldMs / 1000 : null,
        2,
      ),
      fieldSharePct: makeAbNumericDelta(a ? a.fieldSharePct : null, b ? b.fieldSharePct : null, 1),
      casts: makeAbNumericDelta(a ? a.casts : null, b ? b.casts : null, 0),
      hits: makeAbNumericDelta(a ? a.hits : null, b ? b.hits : null, 0),
      critHits: makeAbNumericDelta(a ? a.critHits : null, b ? b.critHits : null, 0),
      totalPopupDamage: makeAbNumericDelta(
        a ? a.totalPopupDamage : null,
        b ? b.totalPopupDamage : null,
        0,
      ),
      normalWindowDamage: makeAbNumericDelta(
        a ? a.normalWindowDamage : null,
        b ? b.normalWindowDamage : null,
        0,
      ),
      damageSharePct: makeAbNumericDelta(
        a ? a.damageSharePct : null,
        b ? b.damageSharePct : null,
        1,
      ),
      normalDamageSharePct: makeAbNumericDelta(
        a ? (normalShareMapA.get(characterId) ?? 0) : null,
        b ? (normalShareMapB.get(characterId) ?? 0) : null,
        1,
      ),
      directDamage: makeAbNumericDelta(a ? a.directDamage : null, b ? b.directDamage : null, 0),
      resonanceDamage: makeAbNumericDelta(
        a ? a.resonanceDamage : null,
        b ? b.resonanceDamage : null,
        0,
      ),
      summonDamage: makeAbNumericDelta(a ? a.summonDamage : null, b ? b.summonDamage : null, 0),
      bonusDamage: makeAbNumericDelta(a ? a.bonusDamage : null, b ? b.bonusDamage : null, 0),
      dotDamage: makeAbNumericDelta(a ? a.dotDamage : null, b ? b.dotDamage : null, 0),
      dpsTeam: makeAbNumericDelta(a ? a.dpsTeam : null, b ? b.dpsTeam : null, 2),
      dpsOnField: makeAbNumericDelta(a ? a.dpsOnField : null, b ? b.dpsOnField : null, 2),
      dpsNormalField: makeAbNumericDelta(a ? a.dpsNormalField : null, b ? b.dpsNormalField : null, 2),
      stunApplied: makeAbNumericDelta(a ? a.stunApplied : null, b ? b.stunApplied : null, 2),
      stunSharePct: makeAbNumericDelta(a ? a.stunSharePct : null, b ? b.stunSharePct : null, 1),
      stunPerSecOnField: makeAbNumericDelta(
        a ? a.stunPerSecOnField : null,
        b ? b.stunPerSecOnField : null,
        2,
      ),
      stunPerSecNormalField: makeAbNumericDelta(
        a ? a.stunPerSecNormalField : null,
        b ? b.stunPerSecNormalField : null,
        2,
      ),
      resonanceGain: makeAbNumericDelta(a ? a.resonanceGain : null, b ? b.resonanceGain : null, 2),
      resonanceSharePct: makeAbNumericDelta(
        a ? a.resonanceSharePct : null,
        b ? b.resonanceSharePct : null,
        1,
      ),
      resonanceProcsOwned: makeAbNumericDelta(
        a ? a.resonanceProcsOwned : null,
        b ? b.resonanceProcsOwned : null,
        0,
      ),
      erCurrentPct: makeAbNumericDelta(
        ueA ? ueA.currentErPct : null,
        ueB ? ueB.currentErPct : null,
        1,
      ),
      erMinSingle: makeAbErDelta(a !== null, ueA?.minimumSinglePct, b !== null, ueB?.minimumSinglePct),
      erMinLoop: makeAbErDelta(a !== null, ueA?.minimumLoopPct, b !== null, ueB?.minimumLoopPct),
      actions,
    };
  });

  // 4. Target alignment
  const tMapA = new Map<string, TargetSlotSummary>(resultA.targetSummaries.map((t) => [t.targetId, t]));
  const tMapB = new Map<string, TargetSlotSummary>(resultB.targetSummaries.map((t) => [t.targetId, t]));
  const tSharesA = computeSharePercentages(
    resultA.targetSummaries.map((t) => t.popupDamageTaken),
    1,
  );
  const tShareMapA = new Map<string, number>(
    resultA.targetSummaries.map((t, i) => [t.targetId, tSharesA[i] ?? 0]),
  );
  const tSharesB = computeSharePercentages(
    resultB.targetSummaries.map((t) => t.popupDamageTaken),
    1,
  );
  const tShareMapB = new Map<string, number>(
    resultB.targetSummaries.map((t, i) => [t.targetId, tSharesB[i] ?? 0]),
  );
  const targetIds: string[] = [];
  const seenTargets = new Set<string>();
  for (const t of resultB.targetSummaries) {
    if (!seenTargets.has(t.targetId)) {
      seenTargets.add(t.targetId);
      targetIds.push(t.targetId);
    }
  }
  for (const t of resultA.targetSummaries) {
    if (!seenTargets.has(t.targetId)) {
      seenTargets.add(t.targetId);
      targetIds.push(t.targetId);
    }
  }
  const targets: AbTargetComparisonRow[] = targetIds.map((targetId) => {
    const ta = tMapA.get(targetId) ?? null;
    const tb = tMapB.get(targetId) ?? null;
    return {
      targetId,
      label: tb?.label ?? ta?.label ?? targetId,
      presence: resolvePresence(ta !== null, tb !== null),
      popupDamageTaken: makeAbNumericDelta(
        ta ? ta.popupDamageTaken : null,
        tb ? tb.popupDamageTaken : null,
        0,
      ),
      damageSharePct: makeAbNumericDelta(
        ta ? (tShareMapA.get(targetId) ?? 0) : null,
        tb ? (tShareMapB.get(targetId) ?? 0) : null,
        1,
      ),
      damageTakenRaw: makeAbNumericDelta(
        ta ? ta.damageTakenRaw : null,
        tb ? tb.damageTakenRaw : null,
        2,
      ),
      hitsTaken: makeAbNumericDelta(ta ? ta.hitsTaken : null, tb ? tb.hitsTaken : null, 0),
      hpRemaining: makeAbNumericDelta(ta ? ta.currentHp : null, tb ? tb.currentHp : null, 1),
      maxHp: makeAbNumericDelta(ta ? ta.maxHp : null, tb ? tb.maxHp : null, 0),
      stunEnd: makeAbNumericDelta(
        ta ? ta.poise.currentStun : null,
        tb ? tb.poise.currentStun : null,
        1,
      ),
      maxStun: makeAbNumericDelta(ta ? ta.poise.maxStun : null, tb ? tb.poise.maxStun : null, 0),
      breakDefLoss: makeAbNumericDelta(
        ta ? (ta.finalBreakDefLoss ?? 1) * 100 : null,
        tb ? (tb.finalBreakDefLoss ?? 1) * 100 : null,
        2,
      ),
    };
  });

  // 5. Resource pool alignment
  const poolsA = collectResourcePoolSnapshots(scenarioA, resultA, pack);
  const poolsB = collectResourcePoolSnapshots(scenarioB, resultB, pack);
  const poolKeys: string[] = [];
  const seenPools = new Set<string>();
  for (const k of poolsB.keys()) {
    if (!seenPools.has(k)) {
      seenPools.add(k);
      poolKeys.push(k);
    }
  }
  for (const k of poolsA.keys()) {
    if (!seenPools.has(k)) {
      seenPools.add(k);
      poolKeys.push(k);
    }
  }
  const resourcePools: AbResourcePoolComparisonRow[] = poolKeys.map((k) => {
    const pa = poolsA.get(k) ?? null;
    const pb = poolsB.get(k) ?? null;
    const meta = pb ?? pa!;
    return {
      pool: meta.pool,
      recipientId: meta.recipientId,
      presence: resolvePresence(pa !== null, pb !== null),
      openingBalance: makeAbNumericDelta(pa ? pa.openingBalance : null, pb ? pb.openingBalance : null, 2),
      totalGained: makeAbNumericDelta(pa ? pa.totalGained : null, pb ? pb.totalGained : null, 2),
      totalSpent: makeAbNumericDelta(pa ? pa.totalSpent : null, pb ? pb.totalSpent : null, 2),
      totalOverflow: makeAbNumericDelta(pa ? pa.totalOverflow : null, pb ? pb.totalOverflow : null, 2),
      netDelta: makeAbNumericDelta(pa ? pa.netDelta : null, pb ? pb.netDelta : null, 2),
      endingBalance: makeAbNumericDelta(pa ? pa.endingBalance : null, pb ? pb.endingBalance : null, 2),
    };
  });

  // 6. Buff coverage alignment
  const buffKey = (b: BuffCoverageEntry) => `${b.targetId}::${b.buffId}`;
  const bMapA = new Map<string, BuffCoverageEntry>(resultA.buffCoverage.map((b) => [buffKey(b), b]));
  const bMapB = new Map<string, BuffCoverageEntry>(resultB.buffCoverage.map((b) => [buffKey(b), b]));
  const buffKeys: string[] = [];
  const seenBuffs = new Set<string>();
  for (const b of resultB.buffCoverage) {
    const k = buffKey(b);
    if (!seenBuffs.has(k)) {
      seenBuffs.add(k);
      buffKeys.push(k);
    }
  }
  for (const b of resultA.buffCoverage) {
    const k = buffKey(b);
    if (!seenBuffs.has(k)) {
      seenBuffs.add(k);
      buffKeys.push(k);
    }
  }
  const buffCoverage: AbBuffCoverageComparisonRow[] = buffKeys.map((k) => {
    const ba = bMapA.get(k) ?? null;
    const bb = bMapB.get(k) ?? null;
    const ref = bb ?? ba!;
    return {
      targetId: ref.targetId,
      buffId: ref.buffId,
      presence: resolvePresence(ba !== null, bb !== null),
      activeMs: makeAbNumericDelta(ba ? ba.activeMs : null, bb ? bb.activeMs : null, 1),
      timeCoveragePct: makeAbNumericDelta(
        ba ? ba.timeCoverageRatio * 100 : null,
        bb ? bb.timeCoverageRatio * 100 : null,
        1,
      ),
      hitCoveragePct: makeAbNumericDelta(
        ba ? ba.hitCoverageRatio * 100 : null,
        bb ? bb.hitCoverageRatio * 100 : null,
        1,
      ),
      damageCoveragePct: makeAbNumericDelta(
        ba ? ba.damageCoverageRatio * 100 : null,
        bb ? bb.damageCoverageRatio * 100 : null,
        1,
      ),
      avgStacksWhileActive: makeAbNumericDelta(
        ba ? ba.avgStacksWhileActive : null,
        bb ? bb.avgStacksWhileActive : null,
        2,
      ),
      totalDotTicks: makeAbNumericDelta(ba ? ba.totalDotTicks : null, bb ? bb.totalDotTicks : null, 0),
    };
  });

  // 7. Resonance by element & round-by-round proc alignment
  interface ResElemAgg {
    procs: number;
    strikes: number;
    crits: number;
    dmg: number;
  }
  const aggResElements = (procs: readonly ResonanceProcRecord[]): Map<string, ResElemAgg> => {
    const m = new Map<string, ResElemAgg>();
    for (let i = 0; i < procs.length; i++) {
      const p = procs[i]!;
      const cur = m.get(p.element) ?? { procs: 0, strikes: 0, crits: 0, dmg: 0 };
      cur.procs += 1;
      cur.strikes += p.strikeCount;
      cur.crits += p.critProcs;
      cur.dmg += p.totalPopupDamage;
      m.set(p.element, cur);
    }
    return m;
  };
  const rElemA = aggResElements(resultA.resonance.procs);
  const rElemB = aggResElements(resultB.resonance.procs);
  const elemListA = Array.from(rElemA.keys());
  const elemListB = Array.from(rElemB.keys());
  const elemSharesA = computeSharePercentages(
    elemListA.map((e) => rElemA.get(e)!.dmg),
    1,
  );
  const elemShareMapA = new Map(elemListA.map((e, i) => [e, elemSharesA[i] ?? 0]));
  const elemSharesB = computeSharePercentages(
    elemListB.map((e) => rElemB.get(e)!.dmg),
    1,
  );
  const elemShareMapB = new Map(elemListB.map((e, i) => [e, elemSharesB[i] ?? 0]));
  const allElems: string[] = [];
  const seenElems = new Set<string>();
  for (const e of elemListB) {
    if (!seenElems.has(e)) {
      seenElems.add(e);
      allElems.push(e);
    }
  }
  for (const e of elemListA) {
    if (!seenElems.has(e)) {
      seenElems.add(e);
      allElems.push(e);
    }
  }
  const resonanceByElement: AbResonanceElementComparisonRow[] = allElems.map((element) => {
    const ra = rElemA.get(element) ?? null;
    const rb = rElemB.get(element) ?? null;
    return {
      element,
      presence: resolvePresence(ra !== null, rb !== null),
      procs: makeAbNumericDelta(ra ? ra.procs : null, rb ? rb.procs : null, 0),
      strikes: makeAbNumericDelta(ra ? ra.strikes : null, rb ? rb.strikes : null, 0),
      crits: makeAbNumericDelta(ra ? ra.crits : null, rb ? rb.crits : null, 0),
      totalPopupDamage: makeAbNumericDelta(ra ? ra.dmg : null, rb ? rb.dmg : null, 0),
      damageSharePct: makeAbNumericDelta(
        ra ? (elemShareMapA.get(element) ?? 0) : null,
        rb ? (elemShareMapB.get(element) ?? 0) : null,
        1,
      ),
    };
  });

  const indexProcs = (procs: readonly ResonanceProcRecord[]) => {
    const counts = new Map<string, number>();
    const map = new Map<string, { proc: ResonanceProcRecord; roundIndex: number }>();
    const order: string[] = [];
    for (let i = 0; i < procs.length; i++) {
      const p = procs[i]!;
      const base = `${p.targetId}::${p.element}`;
      const roundIndex = (counts.get(base) ?? 0) + 1;
      counts.set(base, roundIndex);
      const key = `${base}::${roundIndex}`;
      map.set(key, { proc: p, roundIndex });
      order.push(key);
    }
    return { map, order };
  };
  const pIdxA = indexProcs(resultA.resonance.procs);
  const pIdxB = indexProcs(resultB.resonance.procs);
  const procKeys: string[] = [];
  const seenProcKeys = new Set<string>();
  for (const k of pIdxB.order) {
    if (!seenProcKeys.has(k)) {
      seenProcKeys.add(k);
      procKeys.push(k);
    }
  }
  for (const k of pIdxA.order) {
    if (!seenProcKeys.has(k)) {
      seenProcKeys.add(k);
      procKeys.push(k);
    }
  }
  const resonanceProcs: AbResonanceProcComparisonRow[] = procKeys.map((k) => {
    const pa = pIdxA.map.get(k) ?? null;
    const pb = pIdxB.map.get(k) ?? null;
    const ref = (pb ?? pa)!;
    return {
      targetId: ref.proc.targetId,
      element: ref.proc.element,
      roundIndex: ref.roundIndex,
      presence: resolvePresence(pa !== null, pb !== null),
      ownerIdA: pa ? pa.proc.ownerId : null,
      ownerIdB: pb ? pb.proc.ownerId : null,
      worldMs: makeAbNumericDelta(pa ? pa.proc.worldMs : null, pb ? pb.proc.worldMs : null, 1),
      strikeCount: makeAbNumericDelta(
        pa ? pa.proc.strikeCount : null,
        pb ? pb.proc.strikeCount : null,
        0,
      ),
      critProcs: makeAbNumericDelta(pa ? pa.proc.critProcs : null, pb ? pb.proc.critProcs : null, 0),
      totalPopupDamage: makeAbNumericDelta(
        pa ? pa.proc.totalPopupDamage : null,
        pb ? pb.proc.totalPopupDamage : null,
        0,
      ),
      blendedAtk: makeAbNumericDelta(
        pa ? pa.proc.blended.atk : null,
        pb ? pb.proc.blended.atk : null,
        2,
      ),
    };
  });

  return {
    window,
    team,
    actors,
    targets,
    resourcePools,
    buffCoverage,
    resonanceByElement,
    resonanceProcs,
  };
}

function csvEsc(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const s = String(val);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Formats a full `AbComparisonReport` into RFC-4180 CSV across all aligned dimensions:
 * WINDOW, TEAM, ACTOR, ACTION, TARGET, RESOURCE_POOL, BUFF_COVERAGE, RESONANCE_ELEMENT, RESONANCE_PROC.
 * Strictly keeps absent cells empty (`""`) and zero values numeric (`"0"`).
 */
export function formatAbComparisonCsv(
  report: AbComparisonReport,
  labels?: AbCsvLabels,
): string {
  const rows: string[] = [
    [
      'Section',
      'Presence',
      'EntityId',
      'EntityLabel',
      'SubId',
      'SubLabel',
      'Window',
      'Metric',
      'ValueA',
      'ValueB',
      'Delta',
      'DeltaPct',
    ].join(','),
  ];

  const pushNum = (
    section: string,
    presence: AbRowPresence,
    eId: string,
    eLabel: string,
    subId: string,
    subLabel: string,
    win: string,
    metric: string,
    d: AbNumericDelta,
  ) => {
    rows.push(
      [
        section,
        presence,
        eId,
        eLabel,
        subId,
        subLabel,
        win,
        metric,
        d.a,
        d.b,
        d.delta,
        d.deltaPct,
      ]
        .map(csvEsc)
        .join(','),
    );
  };

  const pushEr = (
    presence: AbRowPresence,
    cid: string,
    cName: string,
    metric: string,
    er: AbErDelta,
  ) => {
    const fmt = (st: AbErCellState, v: number | null) =>
      st === 'absent' ? '' : st === 'unused' ? 'UNUSED' : st === 'impossible' ? 'IMPOSSIBLE' : v;
    rows.push(
      ['ACTOR', presence, cid, cName, '', '', 'full', metric, fmt(er.aState, er.a), fmt(er.bState, er.b), er.delta, '']
        .map(csvEsc)
        .join(','),
    );
  };

  const charName = (id: string) => labels?.resolveCharacterName?.(id) ?? id;
  const skillName = (cid: string, sid: string) => labels?.resolveSkillName?.(cid, sid) ?? sid;
  const targetName = (tid: string) => labels?.resolveTargetName?.(tid) ?? tid;
  const buffName = (bid: number) => labels?.resolveBuffName?.(bid) ?? `#${bid}`;
  const poolName = (p: ResourceLedgerEntry['pool']) => labels?.resolvePoolName?.(p) ?? p;
  const elemName = (el: string) => labels?.resolveElementName?.(el) ?? el;

  // WINDOW
  pushNum('WINDOW', 'both', 'WINDOW', 'ALL', '', '', 'common', 'DurationMs', makeAbNumericDelta(report.window.durationMsA, report.window.durationMsB, 1));
  pushNum('WINDOW', 'both', 'WINDOW', 'ALL', '', '', 'common', 'CommonWindowDamage', report.window.commonWindowDamage);
  pushNum('WINDOW', 'both', 'WINDOW', 'ALL', '', '', 'common', 'CommonWindowDps', report.window.commonWindowDps);

  // TEAM
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'TotalPopupDamage', report.team.totalPopupDamage);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'normal', 'NormalWindowDamage', report.team.normalWindowDamage);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'stun', 'StunWindowDamage', report.team.stunWindowDamage);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'DirectDamage', report.team.directDamage);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'ResonanceDamage', report.team.resonanceDamage);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'TeamDps', report.team.teamDps);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'normal', 'NormalTeamDps', report.team.normalTeamDps);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'TotalStunApplied', report.team.totalStunApplied);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'TotalResonanceGain', report.team.totalResonanceGain);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'ResonanceTotalProcs', report.team.resonanceTotalProcs);
  pushNum('TEAM', 'both', 'TEAM', 'ALL', '', '', 'full', 'HitStopCount', report.team.hitStopCount);

  // ACTORS & ACTIONS
  for (const a of report.actors) {
    const cn = charName(a.characterId);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'FieldSec', a.fieldSec);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'FieldSharePct', a.fieldSharePct);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'TotalPopupDamage', a.totalPopupDamage);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'normal', 'NormalWindowDamage', a.normalWindowDamage);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'DamageSharePct', a.damageSharePct);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'normal', 'NormalDamageSharePct', a.normalDamageSharePct);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'DpsOnField', a.dpsOnField);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'normal', 'DpsNormalField', a.dpsNormalField);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'StunApplied', a.stunApplied);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'ResonanceGain', a.resonanceGain);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'ResonanceProcsOwned', a.resonanceProcsOwned);
    pushNum('ACTOR', a.presence, a.characterId, cn, '', '', 'full', 'CurrentErPct', a.erCurrentPct);
    pushEr(a.presence, a.characterId, cn, 'MinErSinglePct', a.erMinSingle);
    pushEr(a.presence, a.characterId, cn, 'MinErLoopPct', a.erMinLoop);

    for (const act of a.actions) {
      const sn = skillName(a.characterId, act.skillId);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'Casts', act.casts);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'Hits', act.hits);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'FieldSec', act.fieldSec);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'TotalPopupDamage', act.totalPopupDamage);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'DamageSharePct', act.damageSharePct);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'StunApplied', act.stunApplied);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'ResonanceGain', act.resonanceGain);
      pushNum('ACTION', act.presence, a.characterId, cn, act.skillId, sn, 'full', 'DpsOnField', act.dpsOnField);
    }
  }

  // TARGETS
  for (const t of report.targets) {
    const tn = targetName(t.targetId);
    pushNum('TARGET', t.presence, t.targetId, tn, '', '', 'full', 'PopupDamageTaken', t.popupDamageTaken);
    pushNum('TARGET', t.presence, t.targetId, tn, '', '', 'full', 'DamageSharePct', t.damageSharePct);
    pushNum('TARGET', t.presence, t.targetId, tn, '', '', 'full', 'HitsTaken', t.hitsTaken);
    pushNum('TARGET', t.presence, t.targetId, tn, '', '', 'full', 'HpRemaining', t.hpRemaining);
    pushNum('TARGET', t.presence, t.targetId, tn, '', '', 'full', 'StunEnd', t.stunEnd);
  }

  // RESOURCE POOLS
  for (const rp of report.resourcePools) {
    const rLabel =
      rp.recipientId === 'team:shared_reactor' ? poolName(rp.pool) : charName(rp.recipientId);
    pushNum('RESOURCE_POOL', rp.presence, rp.recipientId, rLabel, rp.pool, poolName(rp.pool), 'full', 'OpeningBalance', rp.openingBalance);
    pushNum('RESOURCE_POOL', rp.presence, rp.recipientId, rLabel, rp.pool, poolName(rp.pool), 'full', 'TotalGained', rp.totalGained);
    pushNum('RESOURCE_POOL', rp.presence, rp.recipientId, rLabel, rp.pool, poolName(rp.pool), 'full', 'TotalSpent', rp.totalSpent);
    pushNum('RESOURCE_POOL', rp.presence, rp.recipientId, rLabel, rp.pool, poolName(rp.pool), 'full', 'TotalOverflow', rp.totalOverflow);
    pushNum('RESOURCE_POOL', rp.presence, rp.recipientId, rLabel, rp.pool, poolName(rp.pool), 'full', 'EndingBalance', rp.endingBalance);
  }

  // BUFF COVERAGE
  for (const bf of report.buffCoverage) {
    const tn = targetName(bf.targetId);
    const bn = buffName(bf.buffId);
    pushNum('BUFF_COVERAGE', bf.presence, bf.targetId, tn, String(bf.buffId), bn, 'full', 'ActiveMs', bf.activeMs);
    pushNum('BUFF_COVERAGE', bf.presence, bf.targetId, tn, String(bf.buffId), bn, 'full', 'TimeCoveragePct', bf.timeCoveragePct);
    pushNum('BUFF_COVERAGE', bf.presence, bf.targetId, tn, String(bf.buffId), bn, 'full', 'HitCoveragePct', bf.hitCoveragePct);
    pushNum('BUFF_COVERAGE', bf.presence, bf.targetId, tn, String(bf.buffId), bn, 'full', 'DamageCoveragePct', bf.damageCoveragePct);
    pushNum('BUFF_COVERAGE', bf.presence, bf.targetId, tn, String(bf.buffId), bn, 'full', 'TotalDotTicks', bf.totalDotTicks);
  }

  // RESONANCE BY ELEMENT & PROCS
  for (const re of report.resonanceByElement) {
    const en = elemName(re.element);
    pushNum('RESONANCE_ELEMENT', re.presence, re.element, en, '', '', 'full', 'Procs', re.procs);
    pushNum('RESONANCE_ELEMENT', re.presence, re.element, en, '', '', 'full', 'Strikes', re.strikes);
    pushNum('RESONANCE_ELEMENT', re.presence, re.element, en, '', '', 'full', 'TotalPopupDamage', re.totalPopupDamage);
    pushNum('RESONANCE_ELEMENT', re.presence, re.element, en, '', '', 'full', 'DamageSharePct', re.damageSharePct);
  }
  for (const rp of report.resonanceProcs) {
    const tn = targetName(rp.targetId);
    const en = elemName(rp.element);
    const subId = `${rp.element}#${rp.roundIndex}`;
    const subLbl = `${en} #${rp.roundIndex}`;
    pushNum('RESONANCE_PROC', rp.presence, rp.targetId, tn, subId, subLbl, 'full', 'WorldMs', rp.worldMs);
    pushNum('RESONANCE_PROC', rp.presence, rp.targetId, tn, subId, subLbl, 'full', 'StrikeCount', rp.strikeCount);
    pushNum('RESONANCE_PROC', rp.presence, rp.targetId, tn, subId, subLbl, 'full', 'TotalPopupDamage', rp.totalPopupDamage);
    pushNum('RESONANCE_PROC', rp.presence, rp.targetId, tn, subId, subLbl, 'full', 'BlendedAtk', rp.blendedAtk);
  }

  return rows.join('\r\n');
}
