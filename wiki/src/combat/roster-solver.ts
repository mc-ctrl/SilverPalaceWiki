/**
 * Silver Palace Combat Simulator — 3-Stage Local Box Single-Team & Abyss Dual-Team Solver (Phase C3)
 *
 * Pure zero-DOM erasable TS engine (runs in Node 24 CLI/tests and Browser 4-core Worker Pool):
 * - Stage 1 (Template Pruning): Role-aware (`dps / resonance / breaker / support / sustain`)
 *   team composition filtering respecting required/banned characters & forced-sustain constraint,
 *   coupled with Quick or Exact unique equipment/motive/catalyst allocation.
 * - Stage 2 (Coarse Parallel Sweep): Fast 30 FPS policy evaluation across `coarseTeamLimit`
 *   (default 18) teams in a single parallel multi-worker batch to prune tail squads.
 * - Stage 3 (Full 60 FPS Refinement + Dual-Team Harmonic-Mean Pairing):
 *     - Refines Top `refineTeamLimit` (default 6) squads via C2 macro search + 60 FPS compaction
 *       + optional catalyst optimization (strictly bounded by owned catalysts & power cap).
 *     - Single-team mode: Top-K leaderboard + cost-effective `upgradeHints` (+skill/+const/+refine)
 *       + lowest-contribution `idleReplacements` table.
 *     - Abyss Dual-Team mode: mutually exclusive 8-character pairs (0 duplicate chars, 0 duplicate
 *       catalysts, and in Exact mode 0 duplicate motive/gear/epiphany instances!) ranked by
 *       Harmonic Mean DPS: `2 * dpsA * dpsB / (dpsA + dpsB)`.
 */

import type { CharacterEquipmentLoadout } from './attributes.ts';
import {
  buildCatalystCatalogFromPack,
  optimizeTeamCatalysts,
  type CatalystOptimizerCatalog,
} from './catalyst-optimizer.ts';
import {
  classifyCharacterRoles,
  getCharacterComboMacros,
  type CharacterRoleProfile,
} from './combo-macros.ts';
import {
  CONTACT_POLICY,
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  type CombatForwardChainsPack,
  type CombatScenario,
  type LoadedCombatPack,
  type RosterLoadout,
  type ScenarioCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import {
  buildLoadoutCatalogFromPack,
  type LoadoutRankingCatalog,
} from './loadout-ranking.ts';
import {
  runMacroRotationSearch,
  type MacroSearchStrategy,
} from './macro-search.ts';
import {
  extractCandidateEvalMetric,
  type CandidateBatchEvaluator,
  type CandidateEvalMetric,
} from './optimizer.ts';
import {
  buildEquipmentFromExactInstances,
  buildRosterLoadoutFromBoxEntry,
  type ExactMainGearInstance,
  type ExactMotiveInstance,
  type ExactSubGearInstance,
  type OwnedCharacterEntry,
  type PlayerBoxData,
} from './player-box.ts';
import { runSimulation } from './runtime.ts';

export type RosterSolverMode = 'single_team' | 'abyss_dual_team';

export interface RosterSolverConstraints {
  readonly requiredCharIds?: readonly string[];
  readonly requiredCharIdsB?: readonly string[];
  readonly bannedCharIds?: readonly string[];
  readonly requireSustain?: boolean;
  readonly teamSize?: number;
}

export interface RosterSolverOptions {
  readonly mode: RosterSolverMode;
  readonly box: PlayerBoxData;
  readonly stageA: CombatScenario;
  readonly stageB?: CombatScenario;
  readonly constraints?: RosterSolverConstraints;
  readonly topK?: number;
  readonly coarseTeamLimit?: number;
  readonly refineTeamLimit?: number;
  readonly strategy?: MacroSearchStrategy;
  readonly targetDurationMs?: number;
  readonly optimizeCatalysts?: boolean;
  readonly computeUpgradeHints?: boolean;
  readonly computeIdleReplacements?: boolean;
  readonly loadoutCatalog?: LoadoutRankingCatalog;
  readonly catalystCatalog?: CatalystOptimizerCatalog;
  readonly forwardChains?: CombatForwardChainsPack;
  readonly evalCritPolicy?: CritPolicy;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: RosterSolverProgress) => void;
}

export interface RosterSolverProgress {
  readonly stage: 'generating' | 'coarse' | 'refining' | 'pairing' | 'hints' | 'done';
  readonly completed: number;
  readonly total: number;
  readonly evaluated: number;
  readonly elapsedMs: number;
}

export interface AssignedInstanceIds {
  readonly motiveInstanceIds: readonly string[];
  readonly mainGearInstanceIds: readonly string[];
  readonly subGearInstanceIds: readonly string[];
  readonly catalystIds: readonly number[];
}

export interface SolvedTeamEntry {
  readonly rank: number;
  readonly rosterIds: readonly string[];
  readonly roleSummary: readonly string[];
  readonly dps: number;
  readonly repeatableDps: number;
  readonly totalPopupDamage: number;
  readonly cycleSustainable: boolean;
  readonly isLegal: boolean;
  readonly scenario: CombatScenario;
  readonly assignedInstances: AssignedInstanceIds;
  readonly damageByActor: Readonly<Record<string, number>>;
}

export interface SolvedDualTeamEntry {
  readonly rank: number;
  readonly harmonicMeanDps: number;
  readonly combinedDps: number;
  readonly teamA: SolvedTeamEntry;
  readonly teamB: SolvedTeamEntry;
  readonly exclusivityVerified: boolean;
}

export interface RosterUpgradeHint {
  readonly characterId: string;
  readonly kind: 'skill_plus_2' | 'constellation_plus_1' | 'motive_refine_plus_1';
  readonly labelZh: string;
  readonly labelEn: string;
  readonly baselineDps: number;
  readonly upgradedDps: number;
  readonly deltaDps: number;
  readonly deltaPct: number;
}

export interface IdleReplacementEntry {
  readonly replacedCharId: string;
  readonly candidateCharId: string;
  readonly baselineDps: number;
  readonly replacementDps: number;
  readonly deltaDps: number;
  readonly deltaPct: number;
}

export interface RosterSolverResult {
  readonly mode: RosterSolverMode;
  readonly boxMode: PlayerBoxData['mode'];
  readonly coarseCandidateCount: number;
  readonly refinedCount: number;
  readonly totalEvaluations: number;
  readonly elapsedMs: number;
  readonly cancelled: boolean;
  readonly singleTeams: readonly SolvedTeamEntry[];
  readonly dualTeams: readonly SolvedDualTeamEntry[];
  readonly upgradeHints: readonly RosterUpgradeHint[];
  readonly idleReplacements: readonly IdleReplacementEntry[];
}

export interface ExclusivityAuditResult {
  readonly ok: boolean;
  readonly duplicateChars: readonly string[];
  readonly duplicateMotives: readonly string[];
  readonly duplicateMainGears: readonly string[];
  readonly duplicateSubGears: readonly string[];
  readonly duplicateCatalysts: readonly number[];
}

/**
 * Pure verification helper checking strict zero-overlap across two Abyss teams
 * (character IDs, catalysts, and in Exact mode motive/epiphany/sub-gear instance IDs).
 */
export function verifyDualTeamExclusivity(
  teamA: SolvedTeamEntry,
  teamB: SolvedTeamEntry,
): ExclusivityAuditResult {
  const setA = new Set(teamA.rosterIds);
  const duplicateChars = teamB.rosterIds.filter((c) => setA.has(c));

  const motA = new Set(teamA.assignedInstances.motiveInstanceIds);
  const duplicateMotives = teamB.assignedInstances.motiveInstanceIds.filter((id) => motA.has(id));

  const mainA = new Set(teamA.assignedInstances.mainGearInstanceIds);
  const duplicateMainGears = teamB.assignedInstances.mainGearInstanceIds.filter((id) => mainA.has(id));

  const subA = new Set(teamA.assignedInstances.subGearInstanceIds);
  const duplicateSubGears = teamB.assignedInstances.subGearInstanceIds.filter((id) => subA.has(id));

  const catA = new Set(teamA.assignedInstances.catalystIds);
  const duplicateCatalysts = teamB.assignedInstances.catalystIds.filter((id) => catA.has(id));

  return {
    ok:
      duplicateChars.length === 0 &&
      duplicateMotives.length === 0 &&
      duplicateMainGears.length === 0 &&
      duplicateSubGears.length === 0 &&
      duplicateCatalysts.length === 0,
    duplicateChars,
    duplicateMotives,
    duplicateMainGears,
    duplicateSubGears,
    duplicateCatalysts,
  };
}

export function computeHarmonicMeanDps(dpsA: number, dpsB: number): number {
  if (dpsA <= 0 || dpsB <= 0) return 0;
  return Math.round(((2 * dpsA * dpsB) / (dpsA + dpsB)) * 100) / 100;
}

// ── Internal Allocation & Team Synthesis Helpers ─────────────────────────────

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function yieldSolverTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

interface ExclusivePoolState {
  readonly usedMotiveInstanceIds: Set<string>;
  readonly usedMainGearInstanceIds: Set<string>;
  readonly usedSubGearInstanceIds: Set<string>;
  readonly usedQuickMotiveCounts: Map<number, number>;
  readonly usedCatalystIds: Set<number>;
}

function createEmptyPoolState(): ExclusivePoolState {
  return {
    usedMotiveInstanceIds: new Set(),
    usedMainGearInstanceIds: new Set(),
    usedSubGearInstanceIds: new Set(),
    usedQuickMotiveCounts: new Map(),
    usedCatalystIds: new Set(),
  };
}

function clonePoolState(p: ExclusivePoolState): ExclusivePoolState {
  return {
    usedMotiveInstanceIds: new Set(p.usedMotiveInstanceIds),
    usedMainGearInstanceIds: new Set(p.usedMainGearInstanceIds),
    usedSubGearInstanceIds: new Set(p.usedSubGearInstanceIds),
    usedQuickMotiveCounts: new Map(p.usedQuickMotiveCounts),
    usedCatalystIds: new Set(p.usedCatalystIds),
  };
}

function allocateTeamLoadoutsFromBox(
  rosterIds: readonly string[],
  box: PlayerBoxData,
  pack: LoadedCombatPack,
  loadoutCatalog: LoadoutRankingCatalog,
  pool: ExclusivePoolState,
): { readonly roster: RosterLoadout[]; readonly assigned: AssignedInstanceIds } {
  const roster: RosterLoadout[] = [];
  const motiveInstanceIds: string[] = [];
  const mainGearInstanceIds: string[] = [];
  const subGearInstanceIds: string[] = [];

  for (let i = 0; i < rosterIds.length; i++) {
    const cid = rosterIds[i]!;
    const entry = box.characters[cid];
    const shard = pack.chars[cid];
    if (!entry || !shard) continue;
    const compatMotiveIds = new Set<number>(shard.motiveIds);

    let assignedMotive: RosterLoadout['motive'];
    let assignedEquip: CharacterEquipmentLoadout | undefined;

    if (box.mode === 'exact') {
      // Exact Motive allocation (highest rarity -> highest refine -> highest level, strictly unique instanceId)
      const availMotives = box.exactMotives
        .filter((m) => compatMotiveIds.has(m.motiveId) && !pool.usedMotiveInstanceIds.has(m.instanceId))
        .sort((a, b) => {
          const rA = pack.core.motives[String(a.motiveId)]?.rarity ?? 0;
          const rB = pack.core.motives[String(b.motiveId)]?.rarity ?? 0;
          return rB - rA || b.refineLevel - a.refineLevel || b.level - a.level || a.instanceId.localeCompare(b.instanceId);
        });
      const chosenMotive: ExactMotiveInstance | undefined = availMotives[0];
      if (chosenMotive) {
        pool.usedMotiveInstanceIds.add(chosenMotive.instanceId);
        motiveInstanceIds.push(chosenMotive.instanceId);
        assignedMotive = {
          motiveId: chosenMotive.motiveId,
          level: chosenMotive.level,
          breakLevel: chosenMotive.breakLevel,
          refineLevel: chosenMotive.refineLevel,
        };
      }

      // Exact Main Epiphany allocation (strictly unique instanceId)
      const availMains = box.exactMainGears
        .filter((g) => !pool.usedMainGearInstanceIds.has(g.instanceId))
        .sort((a, b) => b.rarity - a.rarity || b.enchants.length - a.enchants.length || a.instanceId.localeCompare(b.instanceId));
      const chosenMain: ExactMainGearInstance | undefined = availMains[0];
      if (chosenMain) {
        pool.usedMainGearInstanceIds.add(chosenMain.instanceId);
        mainGearInstanceIds.push(chosenMain.instanceId);
      }

      // Exact 4-Slot Sub-Gear allocation (prefer completing a 4pc suit from remaining unique pieces!)
      const availSubs = box.exactSubGears.filter((g) => !pool.usedSubGearInstanceIds.has(g.instanceId));
      const bySuit = new Map<number, Map<number, ExactSubGearInstance[]>>();
      for (const piece of availSubs) {
        let slotMap = bySuit.get(piece.suitId);
        if (!slotMap) {
          slotMap = new Map();
          bySuit.set(piece.suitId, slotMap);
        }
        const arr = slotMap.get(piece.slot) ?? [];
        arr.push(piece);
        slotMap.set(piece.slot, arr);
      }
      // Pick suit with max distinct slots (prefer 4pc, then highest rarity/level)
      let best4pc: ExactSubGearInstance[] = [];
      let bestSuitScore = -1;
      for (const slotMap of bySuit.values()) {
        if (slotMap.size < 4) continue;
        const picked: ExactSubGearInstance[] = [];
        let score = 0;
        for (const sl of [1, 2, 3, 4] as const) {
          const list = slotMap.get(sl)!;
          list.sort((a, b) => b.rarity - a.rarity || b.level - a.level || b.refineLevel - a.refineLevel);
          const top = list[0]!;
          picked.push(top);
          score += top.rarity * 100 + top.level * 5 + top.refineLevel * 10;
        }
        if (score > bestSuitScore) {
          bestSuitScore = score;
          best4pc = picked;
        }
      }
      let chosenSubs: ExactSubGearInstance[];
      if (best4pc.length === 4) {
        chosenSubs = best4pc;
      } else {
        // Fallback: best unique piece per slot 1..4
        chosenSubs = [];
        for (const sl of [1, 2, 3, 4] as const) {
          const slCands = availSubs
            .filter((g) => g.slot === sl)
            .sort((a, b) => b.rarity - a.rarity || b.level - a.level || b.refineLevel - a.refineLevel);
          if (slCands[0]) chosenSubs.push(slCands[0]);
        }
      }
      for (const piece of chosenSubs) {
        pool.usedSubGearInstanceIds.add(piece.instanceId);
        subGearInstanceIds.push(piece.instanceId);
      }
      assignedEquip = buildEquipmentFromExactInstances(chosenMain, chosenSubs);
    } else {
      // Quick mode: respect motive copy count across roster/teams, use unified quickEquip policy
      const availMotives = Object.values(box.motives)
        .filter((m) => {
          if (!m.owned || m.count <= 0 || !compatMotiveIds.has(m.motiveId)) return false;
          const used = pool.usedQuickMotiveCounts.get(m.motiveId) ?? 0;
          return used < m.count;
        })
        .sort((a, b) => {
          const rA = pack.core.motives[String(a.motiveId)]?.rarity ?? 0;
          const rB = pack.core.motives[String(b.motiveId)]?.rarity ?? 0;
          return rB - rA || b.refineLevel - a.refineLevel || b.level - a.level || a.motiveId - b.motiveId;
        });
      const chosenMotive = availMotives[0];
      if (chosenMotive) {
        const usedIdx = (pool.usedQuickMotiveCounts.get(chosenMotive.motiveId) ?? 0) + 1;
        pool.usedQuickMotiveCounts.set(chosenMotive.motiveId, usedIdx);
        motiveInstanceIds.push(`qmot_${chosenMotive.motiveId}_${usedIdx}`);
        assignedMotive = {
          motiveId: chosenMotive.motiveId,
          level: chosenMotive.level,
          breakLevel: chosenMotive.breakLevel,
          refineLevel: chosenMotive.refineLevel,
        };
      }

      const qe = box.quickEquip;
      const suitId = qe.ownedSuitIds[i % Math.max(1, qe.ownedSuitIds.length)] ?? loadoutCatalog.suits[0]?.suitId;
      const mainId =
        qe.ownedMainEquipIds[i % Math.max(1, qe.ownedMainEquipIds.length)] ??
        loadoutCatalog.mains.find((m) => m.rarity === qe.mainRarity)?.equipId ??
        loadoutCatalog.mains[0]?.equipId;
      const mainInfo = loadoutCatalog.mains.find((m) => m.equipId === mainId);
      const enchants = qe.preferredEnchantIds.slice(0, 4).map((enchantId) => ({
        enchantId,
        level: qe.enchantLevel,
      }));
      assignedEquip = {
        ...(mainId
          ? {
              main: {
                equipId: mainId,
                refineLevels: Array.from({ length: mainInfo?.subCount ?? 3 }, () => qe.mainRefineLevel),
                ...(enchants.length > 0 ? { enchants } : {}),
              },
            }
          : {}),
        ...(suitId
          ? {
              subs: ([1, 2, 3, 4] as const).map((slot) => ({
                slot,
                suitId,
                level: qe.suitItemLevel,
                rarity: qe.suitRarity,
                refineLevel: qe.suitRefineLevel,
              })),
            }
          : {}),
      };
    }

    roster.push(buildRosterLoadoutFromBoxEntry(entry, assignedMotive, assignedEquip));
  }

  return {
    roster,
    assigned: {
      motiveInstanceIds,
      mainGearInstanceIds,
      subGearInstanceIds,
      catalystIds: [],
    },
  };
}

function buildFastCoarseTeamScenario(
  stageBase: CombatScenario,
  roster: readonly RosterLoadout[],
  pack: LoadedCombatPack,
  strategy: MacroSearchStrategy,
  evalCritPolicy: CritPolicy,
  targetDurationMs: number,
  forwardChains?: CombatForwardChainsPack,
): CombatScenario {
  const commands: ScenarioCommand[] = [];
  const switches: ScenarioSwitchCommand[] = [];
  const durationMs = Math.min(targetDurationMs, 24_000); // Fast 24s coarse probe at 30 FPS!
  let curWorldMs = 0;
  let activeId = roster[0]?.characterId ?? '';
  let cmdIdx = 0;

  for (let round = 0; round < 3 && curWorldMs < durationMs - 1_500; round++) {
    for (let mIdx = 0; mIdx < roster.length && curWorldMs < durationMs - 1_200; mIdx++) {
      const member = roster[mIdx]!;
      const macros = getCharacterComboMacros(member.characterId, pack, forwardChains);
      const chosen =
        strategy === 'offensive_assist'
          ? macros.find((m) => m.role === 'assist_chain') ?? macros[0]
          : macros.find((m) => m.role === 'loop') ?? macros.find((m) => m.role === 'assist_chain') ?? macros[0];
      if (!chosen) continue;

      if (member.characterId !== activeId) {
        switches.push({ timeMs: Math.round(curWorldMs), toCharacterId: member.characterId });
        activeId = member.characterId;
        curWorldMs += 60;
      }

      for (let s = 0; s < chosen.steps.length; s++) {
        const st = chosen.steps[s]!;
        const id = `rs_${++cmdIdx}`;
        commands.push({
          id,
          characterId: member.characterId,
          skillId: st.skillId,
          ...(st.trigger ? { trigger: st.trigger } : {}),
          ...(st.holdDurationMs ? { holdDurationMs: st.holdDurationMs } : {}),
          anchor:
            s === 0
              ? { type: 'world', timeMs: Math.round(curWorldMs) }
              : { type: 'relative', afterCmdId: `rs_${cmdIdx - 1}`, localFrame: st.localFrame },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        });
      }
      curWorldMs += Math.max(1_100, chosen.steps.length * 680);
    }
  }

  return {
    ...stageBase,
    fps: 30,
    durationMs,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: evalCritPolicy,
    resourcePolicy: stageBase.resourcePolicy ?? RESOURCE_POLICY.Strict,
    rotationMode: stageBase.rotationMode ?? ROTATION_MODE.Repeatable,
    ...(strategy === 'offensive_assist' ? { offensiveAssist: true } : { offensiveAssist: false }),
    roster,
    reactor: undefined,
    switchCommands: switches.length > 0 ? switches : undefined,
    commands,
  };
}

/**
 * Generates diverse role-balanced candidate teams from owned box characters respecting
 * required/banned characters and optional forced sustain.
 */
function generateRoleCandidateTeams(
  ownedChars: readonly OwnedCharacterEntry[],
  rolesByChar: ReadonlyMap<string, CharacterRoleProfile>,
  constraints: RosterSolverConstraints | undefined,
  requiredOverride: readonly string[] | undefined,
  limit: number,
): readonly (readonly string[])[] {
  const banned = new Set(constraints?.bannedCharIds ?? []);
  const eligible = ownedChars.filter((c) => c.owned && !banned.has(c.characterId));
  const teamSize = Math.max(1, Math.min(4, constraints?.teamSize ?? 4, eligible.length));
  if (eligible.length < teamSize) return [];

  const required = (requiredOverride ?? constraints?.requiredCharIds ?? []).filter(
    (cid) => !banned.has(cid) && eligible.some((c) => c.characterId === cid),
  );
  const requireSustain = Boolean(constraints?.requireSustain);

  // Rank eligible chars by investment score (level + constellation + skillAvg)
  const investScore = (c: OwnedCharacterEntry): number =>
    c.level * 10 +
    c.constellation * 45 +
    (c.skillLevels.basic + c.skillLevels.skill + c.skillLevels.ult + c.skillLevels.chain) * 8;
  const sorted = [...eligible].sort((a, b) => investScore(b) - investScore(a) || Number(a.characterId) - Number(b.characterId));

  const carries = sorted.filter((c) => {
    const r = rolesByChar.get(c.characterId)?.primaryRole;
    return r === 'dps' || r === 'resonance';
  });
  const breakers = sorted.filter((c) => rolesByChar.get(c.characterId)?.tags.includes('breaker'));
  const supports = sorted.filter((c) => rolesByChar.get(c.characterId)?.tags.includes('support'));
  const sustains = sorted.filter((c) => rolesByChar.get(c.characterId)?.isSustain);

  const seenKey = new Set<string>();
  const teams: string[][] = [];

  const tryAddTeam = (rawIds: readonly string[]): void => {
    if (teams.length >= limit) return;
    const uniq: string[] = [];
    for (const id of [...required, ...rawIds]) {
      if (!uniq.includes(id) && eligible.some((c) => c.characterId === id)) {
        uniq.push(id);
      }
      if (uniq.length >= teamSize) break;
    }
    if (uniq.length < teamSize) {
      for (const c of sorted) {
        if (!uniq.includes(c.characterId)) uniq.push(c.characterId);
        if (uniq.length >= teamSize) break;
      }
    }
    if (uniq.length !== teamSize) return;
    if (requireSustain && sustains.length > 0 && !uniq.some((id) => rolesByChar.get(id)?.isSustain)) {
      // Swap last non-required slot for top available sustain
      const topSus = sustains.find((s) => !uniq.includes(s.characterId));
      if (!topSus) return;
      for (let i = uniq.length - 1; i >= 0; i--) {
        if (!required.includes(uniq[i]!)) {
          uniq[i] = topSus.characterId;
          break;
        }
      }
      if (!uniq.some((id) => rolesByChar.get(id)?.isSustain)) return;
    }
    const key = [...uniq].sort().join(',');
    if (seenKey.has(key)) return;
    seenKey.add(key);
    teams.push(uniq);
  };

  // Generate structured role combinations: (Carry, Secondary/Resonance, Breaker/Support, Sustain/Flex)
  const carryPool = (carries.length > 0 ? carries : sorted).slice(0, 8);
  const flexPool = sorted.slice(0, 10);
  const susPool = sustains.length > 0 ? sustains : sorted.slice(0, 4);
  const brkSupPool = Array.from(new Set([...supports, ...breakers, ...sorted.slice(0, 6)])).slice(0, 8);

  // Archetype 1: Hypercarry + Support/Breaker + Flex + Sustain
  for (let i = 0; i < carryPool.length && teams.length < limit; i++) {
    const c1 = carryPool[i]!;
    const s1 = brkSupPool.find((x) => x.characterId !== c1.characterId);
    const f1 = flexPool.find((x) => x.characterId !== c1.characterId && x.characterId !== s1?.characterId);
    const sus = susPool[i % susPool.length];
    tryAddTeam([c1.characterId, ...(s1 ? [s1.characterId] : []), ...(f1 ? [f1.characterId] : []), ...(sus ? [sus.characterId] : [])]);
  }

  // Archetype 2: Same-element or Resonance Duo + Support + Sustain
  for (let i = 0; i < carryPool.length && teams.length < limit; i++) {
    for (let j = i + 1; j < Math.min(carryPool.length, i + 4) && teams.length < limit; j++) {
      const c1 = carryPool[i]!;
      const c2 = carryPool[j]!;
      const s1 = brkSupPool.find((x) => x.characterId !== c1.characterId && x.characterId !== c2.characterId);
      const sus = susPool[(i + j) % susPool.length];
      tryAddTeam([c1.characterId, c2.characterId, ...(s1 ? [s1.characterId] : []), ...(sus ? [sus.characterId] : [])]);
    }
  }

  // Archetype 3: Fill remaining up to `limit` with diverse top-invested permutations (ensuring deep disjoint coverage for dual-team!)
  for (let offset = 0; offset < sorted.length && teams.length < limit; offset++) {
    const slice: string[] = [];
    for (let k = 0; k < teamSize; k++) {
      slice.push(sorted[(offset + k) % sorted.length]!.characterId);
    }
    tryAddTeam(slice);
  }
  // Extra disjoint pool explicitly using the lower-half owned roster so Dual-Team always has plenty of disjoint Team B candidates!
  if (sorted.length >= teamSize * 2 && teams.length < limit) {
    const secondHalf = sorted.slice(teamSize);
    for (let offset = 0; offset < secondHalf.length && teams.length < limit; offset++) {
      const slice: string[] = [];
      for (let k = 0; k < teamSize; k++) {
        slice.push(secondHalf[(offset + k) % secondHalf.length]!.characterId);
      }
      tryAddTeam(slice);
    }
  }

  return teams;
}

// ── Main 3-Stage Solver Entrypoint ───────────────────────────────────────────

export async function solveRosterFromBox(
  options: RosterSolverOptions,
  pack: LoadedCombatPack,
  batchEvaluator?: CandidateBatchEvaluator,
): Promise<RosterSolverResult> {
  const t0 = nowMs();
  const { mode, box, stageA } = options;
  const stageB = options.stageB ?? stageA;
  const topK = Math.max(1, Math.min(8, options.topK ?? 5));
  const coarseTeamLimit = Math.max(4, Math.min(32, options.coarseTeamLimit ?? 18));
  const refineTeamLimit = Math.max(2, Math.min(10, options.refineTeamLimit ?? 6));
  const strategy: MacroSearchStrategy = options.strategy ?? 'standard_cycle';
  const targetDurationMs = Math.max(15_000, Math.min(60_000, options.targetDurationMs ?? 40_000));
  const evalCritPolicy: CritPolicy = options.evalCritPolicy ?? CRIT_POLICY.ExpectedValue;
  const loadoutCatalog = options.loadoutCatalog ?? buildLoadoutCatalogFromPack(pack);
  const fullCatCatalog = options.catalystCatalog ?? buildCatalystCatalogFromPack(pack);
  const fcPack = options.forwardChains ?? pack.forwardChains;
  const ownedCatSet = new Set(box.ownedCatalystIds);
  const boxCatCatalog: CatalystOptimizerCatalog = {
    ...fullCatCatalog,
    maxTeamPower: box.reactorMaxTeamPower || DEFAULT_REACTOR_MAX_TEAM_POWER,
    catalysts: fullCatCatalog.catalysts.filter((c) => ownedCatSet.has(c.id)),
  };

  const checkAbort = () => Boolean(options.signal?.aborted);
  let totalEvaluations = 0;

  options.onProgress?.({
    stage: 'generating',
    completed: 0,
    total: 1,
    evaluated: 0,
    elapsedMs: 0,
  });

  const ownedChars = Object.values(box.characters).filter(
    (c) => c.owned && Boolean(pack.chars[c.characterId]),
  );
  const rolesByChar = new Map<string, CharacterRoleProfile>();
  for (const c of ownedChars) {
    rolesByChar.set(c.characterId, classifyCharacterRoles(c.characterId, pack));
  }

  // Stage 1: Generate role-filtered team candidates
  const teamIdsList = generateRoleCandidateTeams(
    ownedChars,
    rolesByChar,
    options.constraints,
    options.constraints?.requiredCharIds,
    coarseTeamLimit,
  );
  if (teamIdsList.length === 0 || checkAbort()) {
    return {
      mode,
      boxMode: box.mode,
      coarseCandidateCount: 0,
      refinedCount: 0,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: checkAbort(),
      singleTeams: [],
      dualTeams: [],
      upgradeHints: [],
      idleReplacements: [],
    };
  }

  const allocatedCoarse = teamIdsList.map((rosterIds) => {
    const pool = createEmptyPoolState();
    const alloc = allocateTeamLoadoutsFromBox(rosterIds, box, pack, loadoutCatalog, pool);
    const coarseSc = buildFastCoarseTeamScenario(
      stageA,
      alloc.roster,
      pack,
      strategy,
      evalCritPolicy,
      targetDurationMs,
      fcPack,
    );
    return { rosterIds, alloc, pool, coarseSc };
  });

  // Stage 2: Parallel coarse evaluation across all coarse candidates
  options.onProgress?.({
    stage: 'coarse',
    completed: 0,
    total: allocatedCoarse.length,
    evaluated: totalEvaluations,
    elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
  });

  let coarseMetrics: readonly CandidateEvalMetric[];
  if (batchEvaluator) {
    coarseMetrics = await batchEvaluator(
      allocatedCoarse.map((x) => x.coarseSc),
    );
  } else {
    coarseMetrics = allocatedCoarse.map((x) => {
      const r = runSimulation(x.coarseSc, pack, { collectTrace: false });
      return extractCandidateEvalMetric(x.coarseSc, r);
    });
  }
  totalEvaluations += allocatedCoarse.length;

  if (checkAbort()) {
    return {
      mode,
      boxMode: box.mode,
      coarseCandidateCount: allocatedCoarse.length,
      refinedCount: 0,
      totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      cancelled: true,
      singleTeams: [],
      dualTeams: [],
      upgradeHints: [],
      idleReplacements: [],
    };
  }

  const rankedCoarse = allocatedCoarse
    .map((item, idx) => ({
      ...item,
      coarseDps: coarseMetrics[idx]?.effectiveDps ?? coarseMetrics[idx]?.dps ?? 0,
    }))
    .sort((a, b) => b.coarseDps - a.coarseDps);

  // Helper to refine one team (macro search + optional catalyst optimization respecting `excludedCatalystIds`)
  const refineSingleTeam = async (
    rosterIds: readonly string[],
    stageBase: CombatScenario,
    prePool: ExclusivePoolState,
    optimizeCats: boolean,
  ): Promise<{ readonly entry: SolvedTeamEntry; readonly postPool: ExclusivePoolState } | null> => {
    const pool = clonePoolState(prePool);
    const alloc = allocateTeamLoadoutsFromBox(rosterIds, box, pack, loadoutCatalog, pool);
    if (alloc.roster.length === 0) return null;

    const baseForMacro: CombatScenario = {
      ...stageBase,
      fps: 60,
      durationMs: targetDurationMs,
      roster: alloc.roster,
      reactor: undefined,
      commands: [],
      switchCommands: undefined,
    };

    const macroRes = await runMacroRotationSearch(
      baseForMacro,
      pack,
      {
        strategy,
        quality: 'fast',
        targetDurationMs,
        enableMicroCompaction: true,
        enforceRepeatable: stageBase.rotationMode !== ROTATION_MODE.Kill,
        optimizeEnergyLoadout: false,
        maxCandidates: 1,
        forwardChains: fcPack,
        evalCritPolicy,
        signal: options.signal,
      },
      batchEvaluator,
    );
    totalEvaluations += macroRes.totalEvaluations;
    if (!macroRes.best || checkAbort()) return null;

    let bestSc = macroRes.best.scenario;
    let bestDps = macroRes.best.dps;
    let bestRepDps = macroRes.best.repeatableDps;
    let bestDmg = macroRes.best.totalPopupDamage;
    const assignedCats: number[] = [];

    // Optional bounded catalyst optimization respecting pool exclusivity
    if (optimizeCats && boxCatCatalog.catalysts.length > 0 && !checkAbort()) {
      const availCats = boxCatCatalog.catalysts.filter((c) => !pool.usedCatalystIds.has(c.id));
      if (availCats.length > 0) {
        const subCatCatalog: CatalystOptimizerCatalog = {
          ...boxCatCatalog,
          catalysts: availCats,
        };
        const catRes = await optimizeTeamCatalysts(
          bestSc,
          subCatCatalog,
          async (batch) => {
            totalEvaluations += batch.length;
            if (batchEvaluator) return batchEvaluator(batch);
            return batch.map((s) => extractCandidateEvalMetric(s, runSimulation(s, pack, { collectTrace: false })));
          },
          {
            beamWidth: 2,
            maxRounds: 3,
            startMode: 'empty',
            evalCritPolicy,
            signal: options.signal,
          },
        );
        if (catRes.best && catRes.best.teamDps > bestDps) {
          bestSc = catRes.best.scenario;
          bestDps = catRes.best.teamDps;
          bestRepDps = catRes.best.teamDps;
          bestDmg = catRes.best.teamDamage;
          for (const list of Object.values(catRes.best.equippedByCharacter)) {
            for (const catId of list) {
              pool.usedCatalystIds.add(catId);
              assignedCats.push(catId);
            }
          }
        }
      }
    }

    // Grab per-actor damage breakdown for idle-slot replacement analysis
    const finalSim = runSimulation(
      { ...bestSc, rngMode: RNG_MODE.Deterministic, critPolicy: evalCritPolicy },
      pack,
      { collectTrace: false },
    );
    totalEvaluations += 1;

    const entry: SolvedTeamEntry = {
      rank: 0,
      rosterIds: [...rosterIds],
      roleSummary: rosterIds.map((cid) => rolesByChar.get(cid)?.primaryRole ?? 'dps'),
      dps: Math.round(bestDps * 100) / 100,
      repeatableDps: Math.round(bestRepDps * 100) / 100,
      totalPopupDamage: bestDmg,
      cycleSustainable: macroRes.best.cycleSustainable,
      isLegal: macroRes.best.isLegal,
      scenario: bestSc,
      assignedInstances: {
        motiveInstanceIds: alloc.assigned.motiveInstanceIds,
        mainGearInstanceIds: alloc.assigned.mainGearInstanceIds,
        subGearInstanceIds: alloc.assigned.subGearInstanceIds,
        catalystIds: assignedCats,
      },
      damageByActor: finalSim.damageByActor ?? {},
    };
    return { entry, postPool: pool };
  };

  // Stage 3: Refine top `refineTeamLimit` teams
  const toRefine = rankedCoarse.slice(0, Math.min(refineTeamLimit, rankedCoarse.length));
  const refinedWithPools: { readonly entry: SolvedTeamEntry; readonly postPool: ExclusivePoolState }[] = [];

  for (let i = 0; i < toRefine.length; i++) {
    if (checkAbort()) break;
    await yieldSolverTick();
    if (checkAbort()) break;
    options.onProgress?.({
      stage: 'refining',
      completed: i,
      total: toRefine.length,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    });
    const out = await refineSingleTeam(
      toRefine[i]!.rosterIds,
      stageA,
      createEmptyPoolState(),
      Boolean(options.optimizeCatalysts),
    );
    if (out) refinedWithPools.push(out);
  }

  refinedWithPools.sort((a, b) => b.entry.repeatableDps - a.entry.repeatableDps || b.entry.dps - a.entry.dps);
  const singleTeams: SolvedTeamEntry[] = refinedWithPools.slice(0, topK).map((x, idx) => ({
    ...x.entry,
    rank: idx + 1,
  }));

  // Abyss Dual-Team Mutually Exclusive Pairing (strictly zero overlap across 8 chars + equipment + catalysts!)
  const dualTeams: SolvedDualTeamEntry[] = [];
  if (mode === 'abyss_dual_team' && !checkAbort()) {
    const teamSize = Math.max(1, Math.min(4, options.constraints?.teamSize ?? 4));
    const maxA = Math.min(3, refinedWithPools.length);
    for (let aIdx = 0; aIdx < maxA; aIdx++) {
      if (checkAbort()) break;
      options.onProgress?.({
        stage: 'pairing',
        completed: aIdx,
        total: maxA,
        evaluated: totalEvaluations,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      });

      const teamAWrap = refinedWithPools[aIdx]!;
      const usedCharsA = new Set(teamAWrap.entry.rosterIds);
      const remainingChars = ownedChars.filter((c) => !usedCharsA.has(c.characterId));
      if (remainingChars.length < teamSize) continue;

      // Build disjoint Team B candidates from remaining owned characters
      const bConstraints: RosterSolverConstraints = {
        ...options.constraints,
        requiredCharIds: options.constraints?.requiredCharIdsB,
        bannedCharIds: [...(options.constraints?.bannedCharIds ?? []), ...teamAWrap.entry.rosterIds],
      };
      const teamBCands = generateRoleCandidateTeams(
        remainingChars,
        rolesByChar,
        bConstraints,
        options.constraints?.requiredCharIdsB,
        6,
      );
      if (teamBCands.length === 0) continue;

      // Coarse rank Team B candidates using ONLY remaining exclusive pool instances after Team A!
      const bCoarseItems = teamBCands.map((bIds) => {
        const bPool = clonePoolState(teamAWrap.postPool);
        const bAlloc = allocateTeamLoadoutsFromBox(bIds, box, pack, loadoutCatalog, bPool);
        const bSc = buildFastCoarseTeamScenario(
          stageB,
          bAlloc.roster,
          pack,
          strategy,
          evalCritPolicy,
          targetDurationMs,
          fcPack,
        );
        return { bIds, bSc };
      });
      let bCoarseMetrics: readonly CandidateEvalMetric[];
      if (batchEvaluator) {
        bCoarseMetrics = await batchEvaluator(
          bCoarseItems.map((x) => x.bSc),
        );
      } else {
        bCoarseMetrics = bCoarseItems.map((x) =>
          extractCandidateEvalMetric(x.bSc, runSimulation(x.bSc, pack, { collectTrace: false })),
        );
      }
      totalEvaluations += bCoarseItems.length;

      const bestBIds = bCoarseItems
        .map((x, i) => ({ bIds: x.bIds, dps: bCoarseMetrics[i]?.effectiveDps ?? bCoarseMetrics[i]?.dps ?? 0 }))
        .sort((a, b) => b.dps - a.dps)
        .slice(0, 2);

      for (const candB of bestBIds) {
        if (checkAbort()) break;
        const refinedB = await refineSingleTeam(
          candB.bIds,
          stageB,
          teamAWrap.postPool,
          Boolean(options.optimizeCatalysts),
        );
        if (!refinedB) continue;
        const audit = verifyDualTeamExclusivity(teamAWrap.entry, refinedB.entry);
        if (!audit.ok) continue;
        const hMean = computeHarmonicMeanDps(teamAWrap.entry.dps, refinedB.entry.dps);
        dualTeams.push({
          rank: 0,
          harmonicMeanDps: hMean,
          combinedDps: Math.round((teamAWrap.entry.dps + refinedB.entry.dps) * 100) / 100,
          teamA: { ...teamAWrap.entry, rank: 1 },
          teamB: { ...refinedB.entry, rank: 2 },
          exclusivityVerified: audit.ok,
        });
      }
    }

    dualTeams.sort((a, b) => b.harmonicMeanDps - a.harmonicMeanDps || b.combinedDps - a.combinedDps);
    const trimmedDual = dualTeams.slice(0, topK).map((d, idx) => ({ ...d, rank: idx + 1 }));
    dualTeams.length = 0;
    dualTeams.push(...trimmedDual);
  }

  // Upgrade Hints & Idle Replacements for the #1 team (fast single parallel batch!)
  const upgradeHints: RosterUpgradeHint[] = [];
  const idleReplacements: IdleReplacementEntry[] = [];
  const topTeam = mode === 'abyss_dual_team' ? dualTeams[0]?.teamA ?? singleTeams[0] : singleTeams[0];

  if (topTeam && !checkAbort()) {
    options.onProgress?.({
      stage: 'hints',
      completed: 0,
      total: 2,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    });

    if (options.computeUpgradeHints !== false) {
      const hintSpecs: {
        readonly characterId: string;
        readonly kind: RosterUpgradeHint['kind'];
        readonly labelZh: string;
        readonly labelEn: string;
        readonly scenario: CombatScenario;
      }[] = [];

      const evalBaseSc: CombatScenario = {
        ...topTeam.scenario,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: evalCritPolicy,
      };
      // Focus on top 2 damage dealers in the winning team for crisp, actionable hints
      const sortedMembers = [...topTeam.scenario.roster].sort(
        (a, b) => (topTeam.damageByActor[b.characterId] ?? 0) - (topTeam.damageByActor[a.characterId] ?? 0),
      );
      for (const m of sortedMembers.slice(0, 2)) {
        const curSk = m.skillLevels.basic ?? 6;
        if (curSk < 10) {
          const nextLv = Math.min(10, curSk + 2);
          hintSpecs.push({
            characterId: m.characterId,
            kind: 'skill_plus_2',
            labelZh: `技能等级 +2 (Lv.${nextLv})`,
            labelEn: `Skill Levels +2 (Lv.${nextLv})`,
            scenario: {
              ...evalBaseSc,
              roster: evalBaseSc.roster.map((r) =>
                r.characterId === m.characterId
                  ? {
                      ...r,
                      skillLevels: {
                        basic: Math.min(10, (r.skillLevels.basic ?? 6) + 2),
                        skill: Math.min(10, (r.skillLevels.skill ?? 6) + 2),
                        ult: Math.min(10, (r.skillLevels.ult ?? 6) + 2),
                        chain: Math.min(10, (r.skillLevels.chain ?? 6) + 2),
                      },
                    }
                  : r,
              ),
            },
          });
        }
        if (m.constellation < 6) {
          const nextC = m.constellation + 1;
          hintSpecs.push({
            characterId: m.characterId,
            kind: 'constellation_plus_1',
            labelZh: `本性 +1 (${nextC}命)`,
            labelEn: `Nature +1 (C${nextC})`,
            scenario: {
              ...evalBaseSc,
              roster: evalBaseSc.roster.map((r) =>
                r.characterId === m.characterId ? { ...r, constellation: nextC } : r,
              ),
            },
          });
        }
        if (m.motive && m.motive.refineLevel < 5) {
          const nextRef = m.motive.refineLevel + 1;
          hintSpecs.push({
            characterId: m.characterId,
            kind: 'motive_refine_plus_1',
            labelZh: `动机共感 +1 (S${nextRef})`,
            labelEn: `Motive Resonance +1 (S${nextRef})`,
            scenario: {
              ...evalBaseSc,
              roster: evalBaseSc.roster.map((r) =>
                r.characterId === m.characterId && r.motive
                  ? { ...r, motive: { ...r.motive, refineLevel: nextRef } }
                  : r,
              ),
            },
          });
        }
      }

      if (hintSpecs.length > 0) {
        const hintMetrics = batchEvaluator
          ? await batchEvaluator(hintSpecs.map((h) => h.scenario))
          : hintSpecs.map((h) =>
              extractCandidateEvalMetric(h.scenario, runSimulation(h.scenario, pack, { collectTrace: false })),
            );
        totalEvaluations += hintSpecs.length;
        const baseDps = topTeam.dps;
        for (let i = 0; i < hintSpecs.length; i++) {
          const upDps = hintMetrics[i]?.effectiveDps ?? hintMetrics[i]?.dps ?? baseDps;
          const deltaDps = Math.round((upDps - baseDps) * 100) / 100;
          const deltaPct = baseDps > 0 ? Math.round(((upDps - baseDps) / baseDps) * 10_000) / 100 : 0;
          upgradeHints.push({
            characterId: hintSpecs[i]!.characterId,
            kind: hintSpecs[i]!.kind,
            labelZh: hintSpecs[i]!.labelZh,
            labelEn: hintSpecs[i]!.labelEn,
            baselineDps: baseDps,
            upgradedDps: Math.round(upDps * 100) / 100,
            deltaDps,
            deltaPct,
          });
        }
        upgradeHints.sort((a, b) => b.deltaPct - a.deltaPct);
      }
    }

    if (options.computeIdleReplacements !== false && topTeam.rosterIds.length >= 2) {
      // Find lowest-damage member in topTeam and test substituting up to 4 other owned characters
      const lowestCharId = [...topTeam.rosterIds].sort(
        (a, b) => (topTeam.damageByActor[a] ?? 0) - (topTeam.damageByActor[b] ?? 0),
      )[0]!;
      const inTeamSet = new Set(topTeam.rosterIds);
      const banned = new Set(options.constraints?.bannedCharIds ?? []);
      const altOwned = ownedChars
        .filter((c) => !inTeamSet.has(c.characterId) && !banned.has(c.characterId))
        .slice(0, 4);

      if (altOwned.length > 0) {
        const repScenarios = altOwned.map((alt) => {
          const nextIds = topTeam.rosterIds.map((id) => (id === lowestCharId ? alt.characterId : id));
          const pool = createEmptyPoolState();
          const alloc = allocateTeamLoadoutsFromBox(nextIds, box, pack, loadoutCatalog, pool);
          return buildFastCoarseTeamScenario(
            stageA,
            alloc.roster,
            pack,
            strategy,
            evalCritPolicy,
            targetDurationMs,
            fcPack,
          );
        });
        const baseCoarse = buildFastCoarseTeamScenario(
          stageA,
          topTeam.scenario.roster,
          pack,
          strategy,
          evalCritPolicy,
          targetDurationMs,
          fcPack,
        );
        const allBatch = [baseCoarse, ...repScenarios];
        const repMetrics = batchEvaluator
          ? await batchEvaluator(allBatch)
          : allBatch.map((s) =>
              extractCandidateEvalMetric(s, runSimulation(s, pack, { collectTrace: false })),
            );
        totalEvaluations += allBatch.length;
        const baseCoarseDps = repMetrics[0]?.effectiveDps ?? repMetrics[0]?.dps ?? 1;
        for (let i = 0; i < altOwned.length; i++) {
          const rDps = repMetrics[i + 1]?.effectiveDps ?? repMetrics[i + 1]?.dps ?? 0;
          const deltaDps = Math.round((rDps - baseCoarseDps) * 100) / 100;
          const deltaPct =
            baseCoarseDps > 0 ? Math.round(((rDps - baseCoarseDps) / baseCoarseDps) * 10_000) / 100 : 0;
          idleReplacements.push({
            replacedCharId: lowestCharId,
            candidateCharId: altOwned[i]!.characterId,
            baselineDps: Math.round(baseCoarseDps * 100) / 100,
            replacementDps: Math.round(rDps * 100) / 100,
            deltaDps,
            deltaPct,
          });
        }
        idleReplacements.sort((a, b) => b.deltaPct - a.deltaPct);
      }
    }
  }

  const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;
  options.onProgress?.({
    stage: 'done',
    completed: 1,
    total: 1,
    evaluated: totalEvaluations,
    elapsedMs,
  });

  return {
    mode,
    boxMode: box.mode,
    coarseCandidateCount: allocatedCoarse.length,
    refinedCount: refinedWithPools.length,
    totalEvaluations,
    elapsedMs,
    cancelled: checkAbort(),
    singleTeams,
    dualTeams,
    upgradeHints,
    idleReplacements,
  };
}
