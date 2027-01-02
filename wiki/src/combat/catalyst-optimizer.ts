/**
 * Silver Palace Combat Simulator — Parallel Team Reactor Catalyst Optimizer (Phase B5)
 *
 * Pure zero-DOM erasable TS shared by Node 24 CLI/tests and Browser multi-worker pool:
 * - Performs multi-round beam search for team-wide Liquid Silver Reactor catalyst assignment
 *   strictly enforcing Phase A1 hard invariants:
 *     1. Team-wide catalyst uniqueness (no catalyst ID assigned to >1 character)
 *     2. Team power budget (`computeTeamReactorPower(...) <= maxTeamPower`, slotCosts = [1, 2, 4])
 *     3. Enhancer prerequisite satisfaction (`prerequisites[enhancerId] = coreId` on same character,
 *        supporting both incremental attachment and atomic 2-slot core+enhancer bundle insertion)
 *     4. Max 3 catalysts per character (`maxPerCharacter`)
 * - Evaluates every ply in parallel via `CandidateBatchEvaluator` (W=1..4 workers in browser).
 */

import {
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  DEFAULT_REACTOR_SLOT_COSTS,
  RNG_MODE,
  computeMemberReactorPower,
  computeTeamReactorPower,
  type CombatScenario,
  type LoadedCombatPack,
} from './contracts.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import type { CandidateBatchEvaluator, CandidateEvalMetric } from './optimizer.ts';
import { executeCandidateEvalBatch } from './worker-protocol.ts';

export interface CatalystOptimizerItem {
  readonly id: number;
  readonly rarity: number;
  readonly gemType: number;
  readonly synergyGroup: string | null;
  readonly synergyRole: 'core' | 'enhancer' | 'team_payoff' | null;
  readonly label?: string;
}

export interface CatalystOptimizerCatalog {
  readonly maxPerCharacter: number;
  readonly slotCosts: readonly number[];
  readonly maxTeamPower: number;
  readonly prerequisites: Readonly<Record<string, number>>;
  readonly catalysts: readonly CatalystOptimizerItem[];
}

export interface CatalystOptimizerOptions {
  /** Override max team power cap (0 = unlimited; default = scenario.reactor.maxTeamPower ?? catalog.maxTeamPower). */
  readonly maxTeamPowerOverride?: number;
  /** Beam width across rounds (default 4). */
  readonly beamWidth?: number;
  /** Maximum addition rounds (default 6). */
  readonly maxRounds?: number;
  /** Starting allocation mode: 'empty' (global search, default) or 'current' (incremental fill). */
  readonly startMode?: 'empty' | 'current';
  /** Deterministic crit policy for scoring (default ExpectedValue). */
  readonly evalCritPolicy?: CritPolicy;
  /** Cooperative abort signal. */
  readonly signal?: AbortSignal;
  /** Progress callback. */
  readonly onProgress?: (info: {
    readonly round: number;
    readonly maxRounds: number;
    readonly evaluated: number;
  }) => void;
}

export interface CatalystAllocationCandidate {
  readonly equippedByCharacter: Readonly<Record<string, readonly number[]>>;
  readonly totalPower: number;
  readonly maxTeamPower: number;
  readonly teamDps: number;
  readonly teamDamage: number;
  readonly deltaDps: number;
  readonly deltaPct: number;
  readonly isLegal: boolean;
  readonly scenario: CombatScenario;
}

export interface CatalystOptimizationResult {
  readonly baselineDps: number;
  readonly baselineDamage: number;
  readonly maxTeamPower: number;
  readonly totalEvaluations: number;
  readonly elapsedMs: number;
  readonly best: CatalystAllocationCandidate;
  readonly topK: readonly CatalystAllocationCandidate[];
}

export function buildCatalystCatalogFromPack(pack: LoadedCombatPack): CatalystOptimizerCatalog {
  const rx = pack.core.reactor;
  if (!rx) {
    return {
      maxPerCharacter: 3,
      slotCosts: DEFAULT_REACTOR_SLOT_COSTS,
      maxTeamPower: DEFAULT_REACTOR_MAX_TEAM_POWER,
      prerequisites: {},
      catalysts: [],
    };
  }
  const catalysts: CatalystOptimizerItem[] = Object.values(rx.catalysts)
    .map((c) => ({
      id: c.id,
      rarity: c.rarity,
      gemType: c.gemType,
      synergyGroup: c.synergyGroup ?? null,
      synergyRole: c.synergyRole ?? null,
      label: `Catalyst #${c.id}`,
    }))
    .sort((a, b) => b.rarity - a.rarity || a.id - b.id);

  return {
    maxPerCharacter: rx.maxPerCharacter ?? 3,
    slotCosts: rx.slotCosts ?? DEFAULT_REACTOR_SLOT_COSTS,
    maxTeamPower: rx.maxTeamPower ?? DEFAULT_REACTOR_MAX_TEAM_POWER,
    prerequisites: rx.prerequisites ?? {},
    catalysts,
  };
}

function canonicalAllocationKey(
  equippedByCharacter: Readonly<Record<string, readonly number[]>>,
  rosterIds: readonly string[],
): string {
  return rosterIds
    .map((cid) => `${cid}:${[...(equippedByCharacter[cid] ?? [])].sort((a, b) => a - b).join(',')}`)
    .join('|');
}

function cloneAllocation(
  src: Readonly<Record<string, readonly number[]>>,
  rosterIds: readonly string[],
): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const cid of rosterIds) {
    out[cid] = [...(src[cid] ?? [])];
  }
  return out;
}

function buildScenarioWithAllocation(
  baseScenario: CombatScenario,
  evalCritPolicy: CritPolicy,
  equippedByCharacter: Readonly<Record<string, readonly number[]>>,
  maxTeamPower: number,
  forOutput = false,
): CombatScenario {
  const hasAny = Object.values(equippedByCharacter).some((list) => list.length > 0);
  const reactor = {
    enabled: hasAny || Boolean(baseScenario.reactor?.enabled),
    equippedByCharacter,
    ...(maxTeamPower !== DEFAULT_REACTOR_MAX_TEAM_POWER ? { maxTeamPower } : {}),
  };
  if (forOutput) {
    return { ...baseScenario, reactor };
  }
  return {
    ...baseScenario,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
    reactor,
  };
}

/**
 * Validates that a candidate allocation satisfies all Phase A1 reactor invariants:
 * uniqueness, per-character slot limit, team power cap, and enhancer prerequisites.
 */
export function isCatalystAllocationValid(
  equippedByCharacter: Readonly<Record<string, readonly number[]>>,
  rosterIds: readonly string[],
  catalog: CatalystOptimizerCatalog,
  maxTeamPower: number,
): boolean {
  const used = new Set<number>();
  for (const cid of rosterIds) {
    const list = equippedByCharacter[cid] ?? [];
    if (list.length > catalog.maxPerCharacter) return false;
    const charSet = new Set<number>();
    for (const id of list) {
      if (used.has(id) || charSet.has(id)) return false;
      used.add(id);
      charSet.add(id);
    }
    for (const id of list) {
      const req = catalog.prerequisites[String(id)];
      if (req !== undefined && !charSet.has(req)) return false;
    }
  }
  if (maxTeamPower > 0) {
    const power = computeTeamReactorPower(
      equippedByCharacter,
      rosterIds,
      catalog.slotCosts,
    ).totalPower;
    if (power > maxTeamPower) return false;
  }
  return true;
}

function metricDpsForOpt(scenario: CombatScenario, m: CandidateEvalMetric): number {
  if (scenario.rotationMode === 'repeatable' && m.repeatableDps !== undefined) {
    return m.cycleSustainable === false ? m.repeatableDps - 1e9 : m.repeatableDps;
  }
  return m.isLegal === false || m.rejectedCommands > 0 ? m.dps - 1e9 : m.dps;
}

/**
 * Multi-round parallel Beam Search optimizer for team-wide reactor catalysts.
 */
export async function optimizeTeamCatalysts(
  scenario: CombatScenario,
  catalog: CatalystOptimizerCatalog,
  packOrEvaluator: LoadedCombatPack | CandidateBatchEvaluator,
  options?: CatalystOptimizerOptions,
): Promise<CatalystOptimizationResult> {
  const t0 = performance.now();
  const evaluator: CandidateBatchEvaluator =
    typeof packOrEvaluator === 'function'
      ? packOrEvaluator
      : async (batch) => executeCandidateEvalBatch(batch, packOrEvaluator);

  const rosterIds = scenario.roster.map((m) => m.characterId);
  const maxTeamPower =
    options?.maxTeamPowerOverride ??
    scenario.reactor?.maxTeamPower ??
    catalog.maxTeamPower ??
    DEFAULT_REACTOR_MAX_TEAM_POWER;
  const beamWidth = Math.max(1, Math.min(8, Math.trunc(options?.beamWidth ?? 4)));
  const maxRounds = Math.max(1, Math.min(10, Math.trunc(options?.maxRounds ?? 6)));
  const evalCritPolicy: CritPolicy =
    options?.evalCritPolicy ??
    (scenario.rngMode === RNG_MODE.Deterministic &&
    (scenario.critPolicy === CRIT_POLICY.ForcedCrit ||
      scenario.critPolicy === CRIT_POLICY.ForcedNonCrit)
      ? scenario.critPolicy
      : CRIT_POLICY.ExpectedValue);

  // Baseline evaluation (current scenario as-is)
  const baselineEvalSc = {
    ...scenario,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
  };
  const [baseMet] = await evaluator([baselineEvalSc]);
  const baselineDps = baseMet?.dps ?? 0;
  const baselineDamage = baseMet?.totalPopupDamage ?? 0;

  // Determine which characters actually act in this rotation (prioritize active actors first)
  const activeCharSet = new Set(scenario.commands.map((c) => c.characterId));
  const targetRosterIds =
    activeCharSet.size > 0
      ? [...rosterIds].sort((a, b) => Number(activeCharSet.has(b)) - Number(activeCharSet.has(a)))
      : [...rosterIds];

  // Starting seed allocation
  const seedAlloc: Record<string, number[]> = {};
  for (const cid of rosterIds) {
    seedAlloc[cid] =
      options?.startMode === 'current' && scenario.reactor?.enabled
        ? [...(scenario.reactor.equippedByCharacter[cid] ?? [])]
        : [];
  }
  const seedValid = isCatalystAllocationValid(seedAlloc, rosterIds, catalog, maxTeamPower);
  if (!seedValid) {
    for (const cid of rosterIds) seedAlloc[cid] = [];
  }

  let totalEvaluations = 1;
  const seedPower = computeTeamReactorPower(seedAlloc, rosterIds, catalog.slotCosts).totalPower;
  const seedEvalSc = buildScenarioWithAllocation(
    scenario,
    evalCritPolicy,
    seedAlloc,
    maxTeamPower,
    false,
  );
  const [seedMet] =
    options?.startMode === 'current' && seedValid ? [baseMet] : await evaluator([seedEvalSc]);
  if (!(options?.startMode === 'current' && seedValid)) totalEvaluations += 1;

  const makeCandidate = (
    alloc: Readonly<Record<string, readonly number[]>>,
    met: CandidateEvalMetric,
  ): CatalystAllocationCandidate => {
    const power = computeTeamReactorPower(alloc, rosterIds, catalog.slotCosts).totalPower;
    const teamDps = Math.round(met.dps * 100) / 100;
    const deltaDps = Math.round((met.dps - baselineDps) * 100) / 100;
    const deltaPct =
      baselineDps > 1e-6 ? Math.round(((met.dps - baselineDps) / baselineDps) * 10000) / 100 : 0;
    return {
      equippedByCharacter: alloc,
      totalPower: power,
      maxTeamPower,
      teamDps,
      teamDamage: met.totalPopupDamage,
      deltaDps,
      deltaPct,
      isLegal: met.isLegal !== false && met.rejectedCommands === 0,
      scenario: buildScenarioWithAllocation(scenario, evalCritPolicy, alloc, maxTeamPower, true),
    };
  };

  const seedCandidate: CatalystAllocationCandidate = seedMet
    ? makeCandidate(seedAlloc, seedMet)
    : {
        equippedByCharacter: seedAlloc,
        totalPower: seedPower,
        maxTeamPower,
        teamDps: baselineDps,
        teamDamage: baselineDamage,
        deltaDps: 0,
        deltaPct: 0,
        isLegal: true,
        scenario: buildScenarioWithAllocation(scenario, evalCritPolicy, seedAlloc, maxTeamPower, true),
      };

  const visited = new Set<string>([canonicalAllocationKey(seedAlloc, rosterIds)]);
  const allBest = new Map<string, CatalystAllocationCandidate>([
    [canonicalAllocationKey(seedAlloc, rosterIds), seedCandidate],
  ]);

  // Round 1 screening: evaluate each standalone catalyst (no missing prereq) on each active character
  // so subsequent rounds focus on high-yield catalysts and stay super fast (< 500ms)!
  const standaloneCatalysts = catalog.catalysts.filter(
    (c) => catalog.prerequisites[String(c.id)] === undefined,
  );
  const enhancerByCore = new Map<number, CatalystOptimizerItem[]>();
  for (const c of catalog.catalysts) {
    const req = catalog.prerequisites[String(c.id)];
    if (req !== undefined) {
      const list = enhancerByCore.get(req) ?? [];
      list.push(c);
      enhancerByCore.set(req, list);
    }
  }

  let frontier: CatalystAllocationCandidate[] = [seedCandidate];
  // Track top-scoring catalysts per character from Round 1 to prune later plies cleanly
  const shortlistedByChar = new Map<string, number[]>();

  for (let round = 1; round <= maxRounds; round++) {
    if (options?.signal?.aborted) break;
    const nextAllocs: Record<string, number[]>[] = [];
    const nextScenarios: CombatScenario[] = [];
    const nextMeta: { cid: string; catId: number }[] = [];

    for (const parent of frontier) {
      const usedSet = new Set<number>();
      for (const cid of rosterIds) {
        for (const id of parent.equippedByCharacter[cid] ?? []) usedSet.add(id);
      }
      const curPower = parent.totalPower;

      for (const cid of targetRosterIds) {
        const curList = parent.equippedByCharacter[cid] ?? [];
        if (curList.length >= catalog.maxPerCharacter) continue;
        const curCharPower = computeMemberReactorPower(curList.length, catalog.slotCosts);
        const nextCharPower = computeMemberReactorPower(curList.length + 1, catalog.slotCosts);
        const addCost = nextCharPower - curCharPower;
        if (maxTeamPower > 0 && curPower + addCost > maxTeamPower) continue;

        const poolToTry: CatalystOptimizerItem[] = [];
        if (round === 1) {
          poolToTry.push(...standaloneCatalysts);
        } else {
          // 1) Any enhancers whose core is already equipped on this character!
          for (const equippedId of curList) {
            const enhs = enhancerByCore.get(equippedId);
            if (enhs) poolToTry.push(...enhs);
          }
          // 2) Shortlisted high-impact standalone catalysts for this character
          const shortIds = shortlistedByChar.get(cid);
          if (shortIds) {
            for (const sid of shortIds) {
              const item = standaloneCatalysts.find((c) => c.id === sid);
              if (item) poolToTry.push(item);
            }
          } else {
            poolToTry.push(...standaloneCatalysts.slice(0, 8));
          }
        }

        const seenInChar = new Set<number>();
        for (const cat of poolToTry) {
          if (usedSet.has(cat.id) || seenInChar.has(cat.id)) continue;
          seenInChar.add(cat.id);
          const req = catalog.prerequisites[String(cat.id)];
          if (req !== undefined && !curList.includes(req)) continue;

          const nextAlloc = cloneAllocation(parent.equippedByCharacter, rosterIds);
          nextAlloc[cid] = [...curList, cat.id];
          if (!isCatalystAllocationValid(nextAlloc, rosterIds, catalog, maxTeamPower)) continue;
          const key = canonicalAllocationKey(nextAlloc, rosterIds);
          if (visited.has(key)) continue;
          visited.add(key);

          nextAllocs.push(nextAlloc);
          nextScenarios.push(
            buildScenarioWithAllocation(scenario, evalCritPolicy, nextAlloc, maxTeamPower, false),
          );
          nextMeta.push({ cid, catId: cat.id });
        }
      }
    }

    if (nextScenarios.length === 0) break;

    const metrics = await evaluator(nextScenarios);
    totalEvaluations += metrics.length;
    options?.onProgress?.({ round, maxRounds, evaluated: totalEvaluations });

    const roundCandidates: CatalystAllocationCandidate[] = [];
    const roundGainByChar = new Map<string, { catId: number; gain: number }[]>();

    for (let i = 0; i < metrics.length; i++) {
      const met = metrics[i]!;
      const alloc = nextAllocs[i]!;
      const meta = nextMeta[i]!;
      const cand = makeCandidate(alloc, met);
      roundCandidates.push(cand);
      allBest.set(canonicalAllocationKey(alloc, rosterIds), cand);

      if (round === 1) {
        const gain = metricDpsForOpt(scenario, met) - seedCandidate.teamDps;
        const arr = roundGainByChar.get(meta.cid) ?? [];
        arr.push({ catId: meta.catId, gain });
        roundGainByChar.set(meta.cid, arr);
      }
    }

    if (round === 1) {
      for (const [cid, arr] of roundGainByChar.entries()) {
        arr.sort((a, b) => b.gain - a.gain || a.catId - b.catId);
        // Keep top 6 positive-gain catalysts (or top 4 overall) per character for deeper rounds
        const positive = arr.filter((x) => x.gain > 1e-4).slice(0, 6);
        shortlistedByChar.set(
          cid,
          (positive.length > 0 ? positive : arr.slice(0, 4)).map((x) => x.catId),
        );
      }
    }

    roundCandidates.sort(
      (a, b) =>
        b.teamDps - a.teamDps ||
        a.totalPower - b.totalPower ||
        canonicalAllocationKey(a.equippedByCharacter, rosterIds).localeCompare(
          canonicalAllocationKey(b.equippedByCharacter, rosterIds),
        ),
    );

    const bestInRound = roundCandidates[0];
    const bestPrev = frontier[0];
    if (!bestInRound || (bestPrev && bestInRound.teamDps <= bestPrev.teamDps + 1e-4)) {
      // No improvement found in this round — stop early!
      break;
    }

    frontier = roundCandidates.slice(0, beamWidth);
  }

  const ranked = Array.from(allBest.values()).sort(
    (a, b) =>
      Number(b.isLegal) - Number(a.isLegal) ||
      b.teamDps - a.teamDps ||
      a.totalPower - b.totalPower ||
      canonicalAllocationKey(a.equippedByCharacter, rosterIds).localeCompare(
        canonicalAllocationKey(b.equippedByCharacter, rosterIds),
      ),
  );

  const topK = ranked.slice(0, 5);
  const best = topK[0] ?? seedCandidate;

  return {
    baselineDps: Math.round(baselineDps * 100) / 100,
    baselineDamage,
    maxTeamPower,
    totalEvaluations,
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
    best,
    topK,
  };
}
