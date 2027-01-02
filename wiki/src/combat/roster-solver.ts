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

import {
  buildCatalystCatalogFromPack,
  optimizeTeamCatalysts,
  type CatalystOptimizerCatalog,
} from './catalyst-optimizer.ts';
import {
  classifyCharacterRoles,
  exportCachedCharacterMacros,
  getCharacterComboMacros,
  getCharacterComboMacrosAsync,
  hydrateCachedCharacterMacros,
  type CharacterRoleProfile,
  type ComboMacroDef,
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
import { validateOffensiveAssistRotation } from './offensive-assist.ts';
import {
  extractCandidateEvalMetric,
  yieldEventLoopSlice,
  type CandidateBatchEvaluator,
  type CandidateEvalMetric,
} from './optimizer.ts';
import {
  buildAvailableBoxInventory,
  buildEquipmentFromExactInstances,
  buildRosterLoadoutFromBoxEntry,
  computeBoxEquipmentShortfall,
  missingLoadoutSlots,
  validateTeamsAgainstBoxInventory,
  type BoxAvailableInventory,
  type EquipmentShortfallSummary,
  type InventoryMainGearItem,
  type InventoryMotiveItem,
  type InventorySubGearItem,
  type LoadoutSlotCode,
  type OwnedCharacterEntry,
  type PlayerBoxData,
} from './player-box.ts';
import { evaluateKillMode, evaluateRepeatableModeAsync } from './rotation-modes.ts';
import { runSimulation } from './runtime.ts';

export { missingLoadoutSlots };

export type RosterSolverMode = 'single_team' | 'abyss_dual_team';
export type RosterEquipmentPolicy = 'allow_empty' | 'require_full';

export type RosterSolverFailureCode =
  | 'DUPLICATE_INSTANCE_ID'
  | 'INSUFFICIENT_OWNED_CHARS'
  | 'REQUIRED_CHAR_INVALID'
  | 'NO_SUSTAIN_AVAILABLE'
  | 'STRICT_EQUIPMENT_SHORTFALL'
  | 'INVENTORY_VALIDATION_FAILED'
  | 'NO_ELIGIBLE_ROTATION'
  | 'INSUFFICIENT_OWNED_CHARS_FOR_TEAM_B'
  | 'NO_FEASIBLE_TEAM_B'
  | 'CANCELLED';

export interface RosterSolverFailureReason {
  readonly code: RosterSolverFailureCode;
  readonly detail: string;
  readonly shortfallBySlot?: Readonly<Record<LoadoutSlotCode, number>>;
}

export interface RosterSolverConstraints {
  readonly requireFullEquipment?: boolean;
  readonly requiredCharIds?: readonly string[];
  readonly requiredCharIdsB?: readonly string[];
  readonly bannedCharIds?: readonly string[];
  readonly requireSustain?: boolean;
  readonly teamSize?: number;
}

export interface SerializedExclusivePool {
  readonly usedMotiveInstanceIds: readonly string[];
  readonly usedMainGearInstanceIds: readonly string[];
  readonly usedSubGearInstanceIds: readonly string[];
  readonly usedCatalystIds: readonly number[];
}

export type RosterSolverPhase =
  | { readonly kind: 'prepare' }
  | {
      readonly kind: 'refine_team_a';
      readonly index: number;
      readonly total?: number;
      readonly rosterIds?: readonly string[];
      readonly coarseMetrics?: readonly CandidateEvalMetric[];
      readonly cachedMacros?: Readonly<Record<string, readonly ComboMacroDef[]>>;
    }
  | {
      readonly kind: 'pair_team_b';
      readonly aIdx: number;
      readonly maxA: number;
      readonly teamA: SolvedTeamEntry;
      readonly postPoolA: SerializedExclusivePool;
      readonly cachedMacros?: Readonly<Record<string, readonly ComboMacroDef[]>>;
    }
  | {
      readonly kind: 'hints';
      readonly topTeam: SolvedTeamEntry;
      readonly topDual?: SolvedDualTeamEntry;
      readonly cachedMacros?: Readonly<Record<string, readonly ComboMacroDef[]>>;
    };

export interface RosterSolverPhaseMeta {
  readonly refineLimit?: number;
  readonly preparedRosterIds?: readonly (readonly string[])[];
  readonly cachedMacros?: Readonly<Record<string, readonly ComboMacroDef[]>>;
  readonly teamAResult?: {
    readonly entry: SolvedTeamEntry;
    readonly postPool: SerializedExclusivePool;
  };
  readonly sawStrictTeamBShortfall?: boolean;
  readonly observedMinMissing?: Readonly<Partial<Record<LoadoutSlotCode, number>>>;
}

export interface RosterSolverOptions {
  /** Internal browser pool scheduling. All workers rank the same coarse metrics. */
  readonly prepareOnly?: boolean;
  readonly partition?: { index: number; count: number; metrics: readonly CandidateEvalMetric[] };
  readonly solverPhase?: RosterSolverPhase;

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
  readonly stage: 'generating' | 'coarse' | 'refining' | 'compacting' | 'pairing' | 'hints' | 'done';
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
  readonly killed?: boolean;
  readonly killCombatMs?: number | null;
  readonly scenario: CombatScenario;
  readonly assignedInstances: AssignedInstanceIds;
  readonly damageByActor: Readonly<Record<string, number>>;
  readonly missingSlotsByChar: Readonly<Record<string, readonly LoadoutSlotCode[]>>;
  readonly totalMissingSlots: number;
}

export interface SolvedDualTeamEntry {
  readonly rank: number;
  readonly harmonicMeanDps: number;
  readonly combinedDps: number;
  readonly teamA: SolvedTeamEntry;
  readonly teamB: SolvedTeamEntry;
  readonly exclusivityVerified: boolean;
  readonly totalMissingSlots: number;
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
  readonly prepared?: readonly CombatScenario[];
  readonly phaseMeta?: RosterSolverPhaseMeta;
  readonly mode: RosterSolverMode;
  readonly boxMode: PlayerBoxData['mode'];
  readonly equipmentPolicy: RosterEquipmentPolicy;
  readonly equipmentShortfall: EquipmentShortfallSummary;
  readonly failureReasons: readonly RosterSolverFailureReason[];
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

export function compareSolvedTeams(a: SolvedTeamEntry, b: SolvedTeamEntry): number {
  if (a.killed && b.killed && a.killCombatMs != null && b.killCombatMs != null && a.killCombatMs !== b.killCombatMs)
    return a.killCombatMs - b.killCombatMs;
  if (b.repeatableDps !== a.repeatableDps) return b.repeatableDps - a.repeatableDps;
  if (b.dps !== a.dps) return b.dps - a.dps;
  if (b.totalPopupDamage !== a.totalPopupDamage) return b.totalPopupDamage - a.totalPopupDamage;
  return a.rosterIds.join(',').localeCompare(b.rosterIds.join(','));
}

export function compareSolvedDualTeams(a: SolvedDualTeamEntry, b: SolvedDualTeamEntry): number {
  if (b.harmonicMeanDps !== a.harmonicMeanDps) return b.harmonicMeanDps - a.harmonicMeanDps;
  if (b.combinedDps !== a.combinedDps) return b.combinedDps - a.combinedDps;
  const cmpA = a.teamA.rosterIds.join(',').localeCompare(b.teamA.rosterIds.join(','));
  if (cmpA !== 0) return cmpA;
  return a.teamB.rosterIds.join(',').localeCompare(b.teamB.rosterIds.join(','));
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
  return yieldEventLoopSlice();
}

const PACK_LOADOUT_CATALOG_CACHE = new WeakMap<LoadedCombatPack, LoadoutRankingCatalog>();
const PACK_CATALYST_CATALOG_CACHE = new WeakMap<LoadedCombatPack, CatalystOptimizerCatalog>();

function getCachedPackLoadoutCatalog(pack: LoadedCombatPack): LoadoutRankingCatalog {
  let c = PACK_LOADOUT_CATALOG_CACHE.get(pack);
  if (!c) {
    c = buildLoadoutCatalogFromPack(pack);
    PACK_LOADOUT_CATALOG_CACHE.set(pack, c);
  }
  return c;
}

function getCachedPackCatalystCatalog(pack: LoadedCombatPack): CatalystOptimizerCatalog {
  let c = PACK_CATALYST_CATALOG_CACHE.get(pack);
  if (!c) {
    c = buildCatalystCatalogFromPack(pack);
    PACK_CATALYST_CATALOG_CACHE.set(pack, c);
  }
  return c;
}

interface ExclusivePoolState {
  readonly usedMotiveInstanceIds: Set<string>;
  readonly usedMainGearInstanceIds: Set<string>;
  readonly usedSubGearInstanceIds: Set<string>;
  readonly usedCatalystIds: Set<number>;
}

function serializePoolState(p: ExclusivePoolState): SerializedExclusivePool {
  return {
    usedMotiveInstanceIds: Array.from(p.usedMotiveInstanceIds),
    usedMainGearInstanceIds: Array.from(p.usedMainGearInstanceIds),
    usedSubGearInstanceIds: Array.from(p.usedSubGearInstanceIds),
    usedCatalystIds: Array.from(p.usedCatalystIds),
  };
}

function deserializePoolState(p: SerializedExclusivePool): ExclusivePoolState {
  return {
    usedMotiveInstanceIds: new Set(p.usedMotiveInstanceIds),
    usedMainGearInstanceIds: new Set(p.usedMainGearInstanceIds),
    usedSubGearInstanceIds: new Set(p.usedSubGearInstanceIds),
    usedCatalystIds: new Set(p.usedCatalystIds),
  };
}

function createEmptyPoolState(): ExclusivePoolState {
  return {
    usedMotiveInstanceIds: new Set(),
    usedMainGearInstanceIds: new Set(),
    usedSubGearInstanceIds: new Set(),
    usedCatalystIds: new Set(),
  };
}

function clonePoolState(p: ExclusivePoolState): ExclusivePoolState {
  return {
    usedMotiveInstanceIds: new Set(p.usedMotiveInstanceIds),
    usedMainGearInstanceIds: new Set(p.usedMainGearInstanceIds),
    usedSubGearInstanceIds: new Set(p.usedSubGearInstanceIds),
    usedCatalystIds: new Set(p.usedCatalystIds),
  };
}

function collectMissingSlotsMap(roster: readonly RosterLoadout[]): {
  readonly missingSlotsByChar: Readonly<Record<string, readonly LoadoutSlotCode[]>>;
  readonly totalMissingSlots: number;
  readonly missingCountBySlot: Record<LoadoutSlotCode, number>;
} {
  const missingSlotsByChar: Record<string, readonly LoadoutSlotCode[]> = {};
  const missingCountBySlot: Record<LoadoutSlotCode, number> = {
    M: 0,
    E: 0,
    S1: 0,
    S2: 0,
    S3: 0,
    S4: 0,
  };
  let totalMissingSlots = 0;
  for (const member of roster) {
    const slots = missingLoadoutSlots(member);
    if (slots.length > 0) {
      missingSlotsByChar[member.characterId] = slots;
      totalMissingSlots += slots.length;
      for (const sl of slots) missingCountBySlot[sl] += 1;
    }
  }
  return { missingSlotsByChar, totalMissingSlots, missingCountBySlot };
}

interface MemberGear {
  readonly characterId: string;
  motive?: InventoryMotiveItem;
  main?: InventoryMainGearItem;
  subs: InventorySubGearItem[];
}

function materializeGear(gear: readonly MemberGear[], box: PlayerBoxData) {
  const roster = gear.map(({ characterId, motive, main, subs }) => buildRosterLoadoutFromBoxEntry(
    box.characters[characterId]!,
    motive && { motiveId: motive.motiveId, level: motive.level, breakLevel: motive.breakLevel, refineLevel: motive.refineLevel },
    buildEquipmentFromExactInstances(
      main && { ...main, instanceId: main.poolKey },
      subs.map(piece => ({ ...piece, instanceId: piece.poolKey })),
    ),
  ));
  const assigned: AssignedInstanceIds = {
    motiveInstanceIds: gear.flatMap(g => g.motive ? [g.motive.poolKey] : []),
    mainGearInstanceIds: gear.flatMap(g => g.main ? [g.main.poolKey] : []),
    subGearInstanceIds: gear.flatMap(g => [...g.subs].sort((a,b) => a.slot - b.slot).map(s => s.poolKey)),
    catalystIds: [],
  };
  return { gear, roster, assigned, ...collectMissingSlotsMap(roster) };
}

// Fill compatible slots before scoring. Reassign a contested motive if its owner
// can use another free copy. Items locked by the other team never enter the match.
function allocateTeamLoadoutsFromBox(
  rosterIds: readonly string[],
  box: PlayerBoxData,
  inv: BoxAvailableInventory,
  pack: LoadedCombatPack,
  pool: ExclusivePoolState,
) {
  const gear: MemberGear[] = [];
  const available = inv.motives.filter(m => !pool.usedMotiveInstanceIds.has(m.poolKey))
    .sort((a,b) => (pack.core.motives[String(b.motiveId)]?.rarity ?? 0) -
      (pack.core.motives[String(a.motiveId)]?.rarity ?? 0) ||
      b.refineLevel - a.refineLevel || b.level - a.level || a.motiveId - b.motiveId ||
      a.poolKey.localeCompare(b.poolKey));
  const owner = new Map<string, string>();
  const match = (cid: string, seen: Set<string>): boolean => {
    const choices = available.filter(m => pack.chars[cid]?.motiveIds.includes(m.motiveId));
    for (const item of choices) {
      if (!owner.has(item.poolKey)) {
        owner.set(item.poolKey, cid);
        return true;
      }
    }
    for (const item of choices) {
      if (seen.has(item.poolKey)) continue;
      seen.add(item.poolKey);
      if (match(owner.get(item.poolKey)!, seen)) {
        owner.set(item.poolKey, cid);
        return true;
      }
    }
    return false;
  };
  for (const cid of rosterIds) match(cid, new Set());
  for (const cid of rosterIds) {
    if (!box.characters[cid]?.owned || !pack.chars[cid]) continue;
    const chosenMotive = available.find(m => owner.get(m.poolKey) === cid);
    if (chosenMotive) pool.usedMotiveInstanceIds.add(chosenMotive.poolKey);

    // 2. Main Epiphany allocation from unified inventory (strictly deducted by quantity / instanceId)
    const availMains = inv.mainGears
      .filter((g) => !pool.usedMainGearInstanceIds.has(g.poolKey))
      .sort(
        (a, b) =>
          b.rarity - a.rarity ||
          b.enchants.length - a.enchants.length ||
          a.equipId - b.equipId ||
          a.poolKey.localeCompare(b.poolKey),
      );
    const chosenMain: InventoryMainGearItem | undefined = availMains[0];
    if (chosenMain) {
      pool.usedMainGearInstanceIds.add(chosenMain.poolKey);
    }

    // 3. 4-Slot Sub-Gear allocation from unified inventory (prefer complete 4pc suit, else best available per slot)
    const availSubs = inv.subGears.filter((g) => !pool.usedSubGearInstanceIds.has(g.poolKey));
    const bySuit = new Map<number, Map<number, InventorySubGearItem[]>>();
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

    let best4pc: InventorySubGearItem[] = [];
    let bestSuitScore = -1;
    let bestSuitId = Number.MAX_SAFE_INTEGER;
    for (const [suitId, slotMap] of bySuit.entries()) {
      if (slotMap.size < 4) continue;
      const picked: InventorySubGearItem[] = [];
      let score = 0;
      for (const sl of [1, 2, 3, 4] as const) {
        const list = [...slotMap.get(sl)!].sort(
          (a, b) =>
            b.rarity - a.rarity ||
            b.level - a.level ||
            b.refineLevel - a.refineLevel ||
            a.poolKey.localeCompare(b.poolKey),
        );
        const top = list[0]!;
        picked.push(top);
        score += top.rarity * 100 + top.level * 5 + top.refineLevel * 10;
      }
      if (score > bestSuitScore || (score === bestSuitScore && suitId < bestSuitId)) {
        bestSuitScore = score;
        bestSuitId = suitId;
        best4pc = picked;
      }
    }

    let chosenSubs: InventorySubGearItem[];
    if (best4pc.length === 4) {
      chosenSubs = best4pc;
    } else {
      chosenSubs = [];
      for (const sl of [1, 2, 3, 4] as const) {
        const slCands = availSubs
          .filter((g) => g.slot === sl)
          .sort(
            (a, b) =>
              b.rarity - a.rarity ||
              b.level - a.level ||
              b.refineLevel - a.refineLevel ||
              a.suitId - b.suitId ||
              a.poolKey.localeCompare(b.poolKey),
          );
        if (slCands[0]) chosenSubs.push(slCands[0]);
      }
    }

    for (const piece of chosenSubs) {
      pool.usedSubGearInstanceIds.add(piece.poolKey);
    }
    gear.push({ characterId: cid, motive: chosenMotive, main: chosenMain, subs: chosenSubs });
  }
  return materializeGear(gear, box);
}

type GearAxis = 'motive' | 'main' | 'subs';

// A proposal either consumes a spare or swaps with its current wearer. Work on
// copies so a rejected trial cannot reserve an instance in the dual-team pool.
function gearTrials(
  gear: readonly MemberGear[], axis: GearAxis, inv: BoxAvailableInventory,
  locked: ExclusivePoolState, pack: LoadedCombatPack, damage: Readonly<Record<string, number>>,
): MemberGear[][] {
  const copy = () => gear.map(g => ({ ...g, subs: [...g.subs] }));
  const compatible = (g: MemberGear, m?: InventoryMotiveItem) =>
    !m || pack.chars[g.characterId]!.motiveIds.includes(m.motiveId);
  const worn = new Set(gear.flatMap(g => g.subs.map(piece => piece.poolKey)));
  const spares = axis === 'subs' ? inv.subGears.filter(piece =>
    !locked.usedSubGearInstanceIds.has(piece.poolKey) && !worn.has(piece.poolKey)) : [];
  const sets = new Map<number, InventorySubGearItem[]>();
  for (const piece of spares) {
    const set = sets.get(piece.suitId) ?? [];
    if (!set.some(p => p.slot === piece.slot)) set.push(piece);
    sets.set(piece.suitId, set);
  }
  const complete = [...sets.values()].filter(set => set.length === 4);
  const pieces = [...spares, ...gear.flatMap(other => other.subs)];
  const byActor = gear.map((g, i) => {
    const choices: MemberGear[][] = [];
    const cap = 32;
    const seen = new Set<string>();
    const offer = (trial: MemberGear[]) => {
      const key = JSON.stringify(trial.map(m => m[axis]),
        (k,v) => k === 'poolKey' || k === 'source' ? undefined : v);
      if (!seen.has(key)) choices.push(trial);
      seen.add(key);
    };
    if (axis !== 'subs') {
      const items = axis === 'main' ? inv.mainGears : inv.motives;
      const reserved = axis === 'main' ? locked.usedMainGearInstanceIds : locked.usedMotiveInstanceIds;
      for (const item of items) {
        if (choices.length >= cap) break;
        if (reserved.has(item.poolKey)) continue;
        const j = gear.findIndex(other => other[axis]?.poolKey === item.poolKey);
        if (j === i) continue;
        const trial = copy();
        if ('motiveId' in item) {
          if (!compatible(g, item) || (j >= 0 && !compatible(gear[j]!, g.motive))) continue;
          trial[i]!.motive = item;
          if (j >= 0) trial[j]!.motive = g.motive;
        } else {
          trial[i]!.main = item;
          if (j >= 0) trial[j]!.main = g.main;
        }
        offer(trial);
      }
    } else {
      for (let j = i + 1; j < gear.length; j++) {
        const trial = copy();
        [trial[i]!.subs, trial[j]!.subs] = [trial[j]!.subs, trial[i]!.subs];
        offer(trial);
      }
      // Interleave complete sets with single-slot changes, including exact custom stats.
      for (let k = 0; choices.length < cap && k < Math.max(complete.length, pieces.length); k++) {
        if (complete[k]) {
          const trial = copy();
          trial[i]!.subs = [...complete[k]!];
          offer(trial);
        }
        const piece = pieces[k];
        if (!piece) continue;
        const j = gear.findIndex(other => other.subs.includes(piece));
        if (i === j) continue;
        const trial = copy();
        const old = g.subs.find(p => p.slot === piece.slot);
        trial[i]!.subs = [...g.subs.filter(p => p !== old), piece];
        if (j >= 0) trial[j]!.subs = [...gear[j]!.subs.filter(p => p !== piece), ...(old ? [old] : [])];
        offer(trial);
      }
    }
    // Distribute a bounded sweep across the inventory, keeping small lists exhaustive.
    const perActor = Math.ceil((axis === 'motive' ? 12 : 24) / gear.length);
    if (choices.length > perActor) {
      const spread = Array.from({ length: perActor }, (_, k) =>
        choices[Math.round(k * (choices.length - 1) / (perActor - 1))]!);
      choices.splice(0, choices.length, ...spread, ...choices.filter(c => !spread.includes(c)));
    }
    return { choices, damage: damage[g.characterId] ?? 0 };
  }).sort((a,b) => b.damage - a.damage);
  const trials: MemberGear[][] = [];
  for (let k = 0; k < Math.max(...byActor.map(a => a.choices.length)); k++) {
    for (const actor of byActor) if (actor.choices[k]) trials.push(actor.choices[k]!);
  }
  return trials;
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
  const teamSize = Math.max(1, Math.min(4, constraints?.teamSize ?? 4));
  if (eligible.length < teamSize) return [];

  const required = (requiredOverride ?? constraints?.requiredCharIds ?? []).filter(
    (cid) => !banned.has(cid) && eligible.some((c) => c.characterId === cid),
  );
  if (required.length !== (requiredOverride ?? constraints?.requiredCharIds ?? []).length || required.length > teamSize) return [];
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

  if (requireSustain && sustains.length === 0) return [];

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
    if (requireSustain && !uniq.some((id) => rolesByChar.get(id)?.isSustain)) {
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
  const coarseTeamLimit = Math.max(1, Math.min(32, options.coarseTeamLimit ?? 18));
  const refineTeamLimit = Math.max(1, Math.min(10, options.refineTeamLimit ?? 6));
  const strategy: MacroSearchStrategy = options.strategy ?? 'standard_cycle';
  const targetDurationMs = Math.max(15_000, Math.min(60_000, options.targetDurationMs ?? 40_000));
  const evalCritPolicy: CritPolicy = options.evalCritPolicy ?? CRIT_POLICY.ExpectedValue;
  const loadoutCatalog = options.loadoutCatalog ?? getCachedPackLoadoutCatalog(pack);
  const fullCatCatalog = options.catalystCatalog ?? getCachedPackCatalystCatalog(pack);
  const fcPack = options.forwardChains ?? pack.forwardChains;
  const requireFullEquipment = Boolean(options.constraints?.requireFullEquipment);
  const equipmentPolicy: RosterEquipmentPolicy = requireFullEquipment
    ? 'require_full'
    : 'allow_empty';
  const teamSize = Math.max(1, Math.min(4, options.constraints?.teamSize ?? 4));
  const requiredMembers = mode === 'abyss_dual_team' ? teamSize * 2 : teamSize;

  const inv = buildAvailableBoxInventory(box, loadoutCatalog, fullCatCatalog);
  const ownedCatSet = new Set(inv.catalystIds);
  const boxCatCatalog: CatalystOptimizerCatalog = {
    ...fullCatCatalog,
    maxTeamPower: inv.reactorMaxTeamPower || DEFAULT_REACTOR_MAX_TEAM_POWER,
    catalysts: fullCatCatalog.catalysts.filter((c) => ownedCatSet.has(c.id)),
  };

  const checkAbort = () => Boolean(options.signal?.aborted);
  let totalEvaluations = 0;
  const failureReasons: RosterSolverFailureReason[] = [];
  const addFailure = (reason: RosterSolverFailureReason) => {
    if (!failureReasons.some((f) => f.code === reason.code && f.detail === reason.detail)) {
      failureReasons.push(reason);
    }
  };

  const solverPhase = options.solverPhase;
  if (!solverPhase) {
    options.onProgress?.({
      stage: 'generating',
      completed: 0,
      total: 1,
      evaluated: 0,
      elapsedMs: 0,
    });
  }

  const ownedChars = Object.values(box.characters).filter(
    (c) => c.owned && Boolean(pack.chars[c.characterId]),
  );
  const bannedSet = new Set(options.constraints?.bannedCharIds ?? []);
  const eligibleChars = ownedChars.filter((c) => !bannedSet.has(c.characterId));
  const compatMotiveUniverse = new Set<number>();
  for (const c of eligibleChars) {
    const sh = pack.chars[c.characterId];
    if (sh) for (const mid of sh.motiveIds) compatMotiveUniverse.add(mid);
  }
  const compatibleMotiveCount = inv.motives.filter((m) => compatMotiveUniverse.has(m.motiveId)).length;
  let equipmentShortfall = computeBoxEquipmentShortfall(inv, requiredMembers, {
    compatibleMotiveCount,
  });

  const makeEmptyResult = (
    cancelled: boolean,
    coarseCandidateCount = 0,
    refinedCount = 0,
  ): RosterSolverResult => ({
    mode,
    boxMode: box.mode,
    equipmentPolicy,
    equipmentShortfall,
    failureReasons,
    coarseCandidateCount,
    refinedCount,
    totalEvaluations,
    elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    cancelled,
    singleTeams: [],
    dualTeams: [],
    upgradeHints: [],
    idleReplacements: [],
  });

  if (checkAbort()) {
    addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return makeEmptyResult(true);
  }

  if (inv.duplicateInstanceIds.length > 0) {
    addFailure({
      code: 'DUPLICATE_INSTANCE_ID',
      detail: `Duplicate exact instance IDs in player box: ${inv.duplicateInstanceIds.join(', ')}`,
    });
    return makeEmptyResult(false);
  }

  const rolesByChar = new Map<string, CharacterRoleProfile>();
  for (const c of ownedChars) {
    rolesByChar.set(c.characterId, classifyCharacterRoles(c.characterId, pack));
  }

  if (eligibleChars.length < teamSize) {
    addFailure({
      code: 'INSUFFICIENT_OWNED_CHARS',
      detail: `Need at least ${teamSize} eligible owned characters, found ${eligibleChars.length}`,
    });
    return makeEmptyResult(false);
  }

  if (mode === 'abyss_dual_team' && eligibleChars.length < teamSize * 2) {
    addFailure({
      code: 'INSUFFICIENT_OWNED_CHARS_FOR_TEAM_B',
      detail: `Abyss dual-team mode requires at least ${teamSize * 2} eligible owned characters, found ${eligibleChars.length}`,
    });
    return makeEmptyResult(false);
  }

  if (requireFullEquipment && equipmentShortfall.totalShortfall > 0) {
    addFailure({
      code: 'STRICT_EQUIPMENT_SHORTFALL',
      detail: `Strict full-equipment mode shortfall across ${requiredMembers} slots (M:${equipmentShortfall.shortfallBySlot.M}, E:${equipmentShortfall.shortfallBySlot.E}, S1:${equipmentShortfall.shortfallBySlot.S1}, S2:${equipmentShortfall.shortfallBySlot.S2}, S3:${equipmentShortfall.shortfallBySlot.S3}, S4:${equipmentShortfall.shortfallBySlot.S4})`,
      shortfallBySlot: equipmentShortfall.shortfallBySlot,
    });
    return makeEmptyResult(false);
  }

  // Stage 1: Generate role-filtered team candidates
  const teamIdsList = generateRoleCandidateTeams(
    mode === 'abyss_dual_team'
      ? ownedChars.filter(c => !options.constraints?.requiredCharIdsB?.includes(c.characterId))
      : ownedChars,
    rolesByChar,
    options.constraints,
    options.constraints?.requiredCharIds,
    coarseTeamLimit,
  );
  if (teamIdsList.length === 0 || checkAbort()) {
    if (checkAbort()) {
      addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
      return makeEmptyResult(true);
    }
    const reqList = options.constraints?.requiredCharIds ?? [];
    const reqInvalid =
      reqList.length > teamSize ||
      reqList.some((cid) => bannedSet.has(cid) || !eligibleChars.some((c) => c.characterId === cid));
    if (reqInvalid) {
      addFailure({
        code: 'REQUIRED_CHAR_INVALID',
        detail: 'Required character filter is incompatible with owned/banned roster or team size',
      });
    } else if (
      options.constraints?.requireSustain &&
      !eligibleChars.some((c) => rolesByChar.get(c.characterId)?.isSustain)
    ) {
      addFailure({
        code: 'NO_SUSTAIN_AVAILABLE',
        detail: 'Forced sustain filter enabled but no eligible sustain character is owned',
      });
    } else {
      addFailure({
        code: 'INSUFFICIENT_OWNED_CHARS',
        detail: 'No valid team composition satisfies current roster filters',
      });
    }
    return makeEmptyResult(false);
  }

  const observedMinMissing: Partial<Record<LoadoutSlotCode, number>> = {};
  const recordObservedMissing = (counts: Record<LoadoutSlotCode, number>) => {
    for (const sl of ['M', 'E', 'S1', 'S2', 'S3', 'S4'] as const) {
      const prev = observedMinMissing[sl];
      observedMinMissing[sl] = prev === undefined ? counts[sl] : Math.min(prev, counts[sl]);
    }
  };

  // Helper to refine one team (macro search + optional bounded catalyst optimization + unified validation)
  const refineSingleTeam = async (
    rosterIds: readonly string[],
    stageBase: CombatScenario,
    prePool: ExclusivePoolState,
    preTeams: readonly {
      readonly scenario: CombatScenario;
      readonly assignedInstances: AssignedInstanceIds;
    }[],
    optimizeCats: boolean,
    progressMeta?: { readonly completed: number; readonly total: number },
  ): Promise<{ readonly entry: SolvedTeamEntry; readonly postPool: ExclusivePoolState } | null> => {
    if (checkAbort()) return null;
    let alloc = allocateTeamLoadoutsFromBox(rosterIds, box, inv, pack, clonePoolState(prePool));
    if (alloc.roster.length === 0) return null;

    const baseForMacro: CombatScenario = {
      ...stageBase,
      fps: 60,
      rngMode: RNG_MODE.Deterministic,
      critPolicy: evalCritPolicy,
      durationMs: targetDurationMs,
      roster: alloc.roster,
      reactor: undefined,
      commands: [],
      switchCommands: undefined,
    };

    const preVal = validateTeamsAgainstBoxInventory(
      [...preTeams, { scenario: baseForMacro, assignedInstances: alloc.assigned }],
      box,
      pack,
      { requireFullEquipment },
    );
    if (!preVal.ok) {
      if (requireFullEquipment && preVal.issues.some((i) => i.code === 'MISSING_REQUIRED_SLOT')) {
        recordObservedMissing(alloc.missingCountBySlot);
      }
      return null;
    }

    const isKillMode = stageBase.rotationMode === ROTATION_MODE.Kill;
    const enforceRepeatable = !isKillMode;
    const requireOa = strategy === 'offensive_assist' || Boolean(stageBase.offensiveAssist);

    await yieldSolverTick();
    if (checkAbort()) return null;

    const macroRes = await runMacroRotationSearch(
      baseForMacro,
      pack,
      {
        strategy,
        quality: 'fast',
        targetDurationMs,
        enableMicroCompaction: true,
        enforceRepeatable,
        optimizeEnergyLoadout: false,
        rosterProbe: true,
        maxCandidates: 1,
        forwardChains: fcPack,
        evalCritPolicy,
        signal: options.signal,
        onProgress: (mp) => {
          if (mp.stage === 'compacting' && !checkAbort()) {
            options.onProgress?.({
              stage: 'compacting',
              completed: progressMeta?.completed ?? 0,
              total: progressMeta?.total ?? 1,
              evaluated: totalEvaluations + mp.evaluated,
              elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
            });
          }
        },
      },
      batchEvaluator,
    );
    totalEvaluations += macroRes.totalEvaluations;
    if (!macroRes.best || checkAbort()) {
      if (!checkAbort() && macroRes.failureReasons.length > 0) {
        addFailure({
          code: 'NO_ELIGIBLE_ROTATION',
          detail: macroRes.failureReasons.map((r) => `${r.code}: ${r.detail}`).join('; '),
        });
      }
      return null;
    }

    // Fix both the timeline and the evaluation rules for every equipment change.
    // The returned scenario must also replay with these rules in the workbench.
    let axisScenario: CombatScenario = { ...macroRes.best.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: evalCritPolicy };
    const probe = (scenario: CombatScenario, assigned: AssignedInstanceIds) => {
      const sim = runSimulation(scenario, pack, { collectTrace: isKillMode, collectCarryOver: enforceRepeatable });
      totalEvaluations++;
      const metric = extractCandidateEvalMetric(scenario, sim);
      if (!metric.isLegal) return null;
      const kill = isKillMode ? evaluateKillMode(scenario, sim) : null;
      if (isKillMode && (!kill?.killed || kill.killCombatMs == null)) return null;
      const dps = metric.effectiveDps ?? metric.dps;
      const score = kill ? -kill.killCombatMs! :
        Math.round(sim.metrics.totalPopupDamage / Math.max(1e-6, sim.metrics.finalCombatMs / 1000) * 100) / 100;
      return { scenario, assigned, sim, score, dps, kill };
    };
    type Probe = NonNullable<ReturnType<typeof probe>>;
    const compare = (a: Probe, b: Probe) => b.score - a.score || b.dps - a.dps ||
      b.sim.metrics.totalPopupDamage - a.sim.metrics.totalPopupDamage;
    const verify = async (p: Probe, failedUltimates?: Set<string>) => {
      if (checkAbort()) return false;
      if (requireOa && !validateOffensiveAssistRotation(p.scenario, pack, fcPack).compliant) return false;
      if (!validateTeamsAgainstBoxInventory([...preTeams, { scenario: p.scenario, assignedInstances: p.assigned }], box, pack, { requireFullEquipment }).ok) return false;
      if (isKillMode) return true;
      const cycle = await evaluateRepeatableModeAsync(p.scenario, pack, p.sim, 8, yieldSolverTick, checkAbort);
      totalEvaluations += cycle.loopsVerified - 1;
      if (failedUltimates) {
        for (const w of cycle.warnings) {
          if (w.reasonCode === 'GATE_ULTIMATE_LIQUID_INSUFFICIENT') failedUltimates.add(w.commandId);
        }
      }
      return cycle.sustainable && !checkAbort();
    };
    let best = probe(axisScenario, alloc.assigned);
    // A full opening gauge is not replenished between loops. Repair the seed
    // before comparing gear so every trial uses the same sustainable commands.
    while (best && !checkAbort()) {
      const drop = new Set<string>();
      if (await verify(best, drop)) break;
      for (const c of axisScenario.commands) {
        if (c.anchor.type === 'relative' && drop.has(c.anchor.afterCmdId)) drop.add(c.id);
      }
      const commands = axisScenario.commands.filter(c => !drop.has(c.id));
      if (!commands.length || commands.length === axisScenario.commands.length) {
        best = null;
        break;
      }
      axisScenario = { ...axisScenario, commands };
      best = probe(axisScenario, alloc.assigned);
    }
    let sliceStart = nowMs();
    for (const axis of ['motive', 'main', 'subs'] as const) {
      if (checkAbort()) return null;
      const alternatives = gearTrials(alloc.gear, axis, inv, prePool, pack, best?.sim.damageByActor ?? {});
      const seen = new Set([JSON.stringify(alloc.roster)]);
      const ranked: { trial: Probe; allocation: typeof alloc }[] = [];
      let evaluated = 0;
      for (const gear of alternatives) {
        if (nowMs() - sliceStart >= 4) {
          await yieldSolverTick();
          sliceStart = nowMs();
        }
        if (checkAbort()) return null;
        const allocation = materializeGear(gear, box);
        const key = JSON.stringify(allocation.roster);
        if (seen.has(key)) continue;
        seen.add(key);
        const trial = probe({ ...axisScenario, roster: allocation.roster }, allocation.assigned);
        if (trial && (!best || compare(trial, best) < 0)) ranked.push({ trial, allocation });
        if (++evaluated >= (axis === 'motive' ? 12 : 24)) break;
      }
      ranked.sort((a,b) => compare(a.trial, b.trial));
      for (const { trial, allocation } of ranked) {
        if (await verify(trial)) {
          best = trial;
          alloc = allocation;
          break;
        }
      }
    }
    if (checkAbort()) return null;
    if (!best) {
      addFailure({ code: 'NO_ELIGIBLE_ROTATION', detail: 'No equipment candidate passed the final replay' });
      return null;
    }
    const bestSc = best.scenario;

    // Optional bounded catalyst optimization respecting pool exclusivity + full eligibility + box validation
    if (optimizeCats && boxCatCatalog.catalysts.length > 0 && !checkAbort()) {
      const availCats = boxCatCatalog.catalysts.filter((c) => !prePool.usedCatalystIds.has(c.id));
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
            const resList: CandidateEvalMetric[] = [];
            let sl = nowMs();
            for (let bIdx = 0; bIdx < batch.length; bIdx++) {
              if (checkAbort()) return resList;
              const s = batch[bIdx]!;
              resList.push(extractCandidateEvalMetric(s, runSimulation(s, pack, { collectTrace: false })));
              if (bIdx + 1 < batch.length && nowMs() - sl >= 4) {
                await yieldSolverTick();
                sl = nowMs();
              }
            }
            return resList;
          },
          {
            beamWidth: 2,
            maxRounds: 3,
            startMode: 'empty',
            evalCritPolicy,
            signal: options.signal,
          },
        );
        if (checkAbort()) return null;
        // The beam's displayed DPS uses the full duration. Compare its finalists
        // with the incumbent using the same loop/kill objective and legality checks.
        for (const candidate of catRes.topK) {
          if (checkAbort()) return null;
          const catalystIds = Object.values(candidate.equippedByCharacter).flat();
          if (!candidate.isLegal || !catalystIds.length) continue;
          const trial = probe({ ...bestSc, reactor: candidate.scenario.reactor }, { ...alloc.assigned, catalystIds });
          if (trial && compare(trial, best) < 0 && await verify(trial)) best = trial;
          await yieldSolverTick();
        }
      }
    }
    if (checkAbort()) return null;
    const { scenario: finalSc, sim: finalSim, assigned: finalAssigned } = best;
    // Commit only the winning reservation. A discarded seed must not lock Team B out.
    const pool = clonePoolState(prePool);
    for (const id of finalAssigned.motiveInstanceIds) pool.usedMotiveInstanceIds.add(id);
    for (const id of finalAssigned.mainGearInstanceIds) pool.usedMainGearInstanceIds.add(id);
    for (const id of finalAssigned.subGearInstanceIds) pool.usedSubGearInstanceIds.add(id);
    for (const id of finalAssigned.catalystIds) pool.usedCatalystIds.add(id);
    const finalMissing = collectMissingSlotsMap(finalSc.roster);

    const entry: SolvedTeamEntry = {
      rank: 0,
      rosterIds: [...rosterIds],
      roleSummary: rosterIds.map((cid) => rolesByChar.get(cid)?.primaryRole ?? 'dps'),
      dps: Math.round(best.dps * 100) / 100,
      repeatableDps: Math.round((isKillMode ? best.dps : best.score) * 100) / 100,
      totalPopupDamage: finalSim.metrics.totalPopupDamage,
      cycleSustainable: true,
      isLegal: true,
      ...(isKillMode ? { killed: best.kill!.killed, killCombatMs: best.kill!.killCombatMs } : {}),
      scenario: finalSc,
      assignedInstances: finalAssigned,
      damageByActor: finalSim.damageByActor ?? {},
      missingSlotsByChar: finalMissing.missingSlotsByChar,
      totalMissingSlots: finalMissing.totalMissingSlots,
    };
    return { entry, postPool: pool };
  };

  const pairTeamBForEntry = async (
    aIdx: number,
    maxA: number,
    teamAEntry: SolvedTeamEntry,
    postPoolA: ExclusivePoolState,
  ): Promise<{
    readonly pairs: SolvedDualTeamEntry[];
    readonly sawStrictShortfall: boolean;
  }> => {
    const pairs: SolvedDualTeamEntry[] = [];
    let sawStrictShortfall = false;
    if (checkAbort()) return { pairs, sawStrictShortfall };
    options.onProgress?.({
      stage: 'pairing',
      completed: aIdx,
      total: maxA,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    });

    const usedCharsA = new Set(teamAEntry.rosterIds);
    const remainingChars = ownedChars.filter((c) => !usedCharsA.has(c.characterId));
    if (remainingChars.length < teamSize) return { pairs, sawStrictShortfall };

    const bConstraints: RosterSolverConstraints = {
      ...options.constraints,
      requiredCharIds: options.constraints?.requiredCharIdsB,
      bannedCharIds: [...(options.constraints?.bannedCharIds ?? []), ...teamAEntry.rosterIds],
    };
    const teamBCands = generateRoleCandidateTeams(
      remainingChars,
      rolesByChar,
      bConstraints,
      options.constraints?.requiredCharIdsB,
      6,
    );
    if (teamBCands.length === 0) return { pairs, sawStrictShortfall };

    const bCoarseItems: { readonly bIds: readonly string[]; readonly bSc: CombatScenario }[] = [];
    let sliceT0 = nowMs();
    for (const bIds of teamBCands) {
      if (checkAbort()) return { pairs, sawStrictShortfall };
      const bPool = clonePoolState(postPoolA);
      const bAlloc = allocateTeamLoadoutsFromBox(bIds, box, inv, pack, bPool);
      const bSc = buildFastCoarseTeamScenario(
        stageB,
        bAlloc.roster,
        pack,
        strategy,
        evalCritPolicy,
        targetDurationMs,
        fcPack,
      );
      const pairVal = validateTeamsAgainstBoxInventory(
        [
          { scenario: teamAEntry.scenario, assignedInstances: teamAEntry.assignedInstances },
          { scenario: bSc, assignedInstances: bAlloc.assigned },
        ],
        box,
        pack,
        { requireFullEquipment },
      );
      if (!pairVal.ok) {
        if (requireFullEquipment && pairVal.issues.some((i) => i.code === 'MISSING_REQUIRED_SLOT')) {
          sawStrictShortfall = true;
          recordObservedMissing(bAlloc.missingCountBySlot);
        }
        continue;
      }
      bCoarseItems.push({ bIds, bSc });
      if (nowMs() - sliceT0 >= 4) {
        await yieldSolverTick();
        sliceT0 = nowMs();
      }
    }
    if (!bCoarseItems.length || checkAbort()) return { pairs, sawStrictShortfall };

    let bCoarseMetrics: readonly CandidateEvalMetric[];
    if (batchEvaluator) {
      bCoarseMetrics = await batchEvaluator(bCoarseItems.map((x) => x.bSc));
    } else {
      const mOut: CandidateEvalMetric[] = [];
      sliceT0 = nowMs();
      for (let bi = 0; bi < bCoarseItems.length; bi++) {
        if (checkAbort()) return { pairs, sawStrictShortfall };
        const x = bCoarseItems[bi]!;
        mOut.push(extractCandidateEvalMetric(x.bSc, runSimulation(x.bSc, pack, { collectTrace: false })));
        if (bi + 1 < bCoarseItems.length && nowMs() - sliceT0 >= 4) {
          await yieldSolverTick();
          sliceT0 = nowMs();
        }
      }
      bCoarseMetrics = mOut;
    }
    totalEvaluations += bCoarseItems.length;
    if (checkAbort()) return { pairs, sawStrictShortfall };

    const bestBIds = bCoarseItems
      .map((x, i) => ({
        bIds: x.bIds,
        dps: bCoarseMetrics[i]?.effectiveDps ?? bCoarseMetrics[i]?.dps ?? 0,
      }))
      .sort((a, b) => b.dps - a.dps || a.bIds.join(',').localeCompare(b.bIds.join(',')))
      .slice(0, 2);

    for (const candB of bestBIds) {
      if (checkAbort()) break;
      await yieldSolverTick();
      if (checkAbort()) break;
      const refinedB = await refineSingleTeam(
        candB.bIds,
        stageB,
        postPoolA,
        [{ scenario: teamAEntry.scenario, assignedInstances: teamAEntry.assignedInstances }],
        Boolean(options.optimizeCatalysts),
        { completed: aIdx, total: maxA },
      );
      if (!refinedB || checkAbort()) continue;
      const audit = verifyDualTeamExclusivity(teamAEntry, refinedB.entry);
      const dualBoxVal = validateTeamsAgainstBoxInventory(
        [
          { scenario: teamAEntry.scenario, assignedInstances: teamAEntry.assignedInstances },
          { scenario: refinedB.entry.scenario, assignedInstances: refinedB.entry.assignedInstances },
        ],
        box,
        pack,
        { requireFullEquipment },
      );
      if (!audit.ok || !dualBoxVal.ok) continue;
      const hMean = computeHarmonicMeanDps(teamAEntry.dps, refinedB.entry.dps);
      pairs.push({
        rank: 0,
        harmonicMeanDps: hMean,
        combinedDps: Math.round((teamAEntry.dps + refinedB.entry.dps) * 100) / 100,
        teamA: { ...teamAEntry, rank: 1 },
        teamB: { ...refinedB.entry, rank: 2 },
        exclusivityVerified: true,
        totalMissingSlots: teamAEntry.totalMissingSlots + refinedB.entry.totalMissingSlots,
      });
    }
    return { pairs, sawStrictShortfall };
  };

  const computeHintsAndReplacements = async (
    topTeam: SolvedTeamEntry,
    topDual: SolvedDualTeamEntry | undefined,
  ): Promise<{
    readonly upgradeHints: RosterUpgradeHint[];
    readonly idleReplacements: IdleReplacementEntry[];
  }> => {
    const upgradeHints: RosterUpgradeHint[] = [];
    const idleReplacements: IdleReplacementEntry[] = [];
    if (checkAbort()) return { upgradeHints, idleReplacements };

    options.onProgress?.({
      stage: 'hints',
      completed: 0,
      total: 2,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    });

    if (options.computeUpgradeHints !== false && !checkAbort()) {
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
      const sortedMembers = [...topTeam.scenario.roster].sort(
        (a, b) =>
          (topTeam.damageByActor[b.characterId] ?? 0) - (topTeam.damageByActor[a.characterId] ?? 0) ||
          a.characterId.localeCompare(b.characterId),
      );
      for (const m of sortedMembers) {
        const curSk = Math.min(...(['basic', 'skill', 'ult', 'chain'] as const).map(k => m.skillLevels[k] ?? 6));
        const upgradedLevel = (level = 6) => Math.max(level, Math.min(10, level + 2));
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
                        basic: upgradedLevel(r.skillLevels.basic),
                        skill: upgradedLevel(r.skillLevels.skill),
                        ult: upgradedLevel(r.skillLevels.ult),
                        chain: upgradedLevel(r.skillLevels.chain),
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
        if (m.motive && m.motive.refineLevel < (pack.core.motives[String(m.motive.motiveId)]?.maxRefineLevel ?? 5)) {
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

      if (hintSpecs.length > 0 && !checkAbort()) {
        let hintMetrics: readonly CandidateEvalMetric[];
        if (batchEvaluator) {
          hintMetrics = await batchEvaluator(hintSpecs.map((h) => h.scenario));
        } else {
          const outM: CandidateEvalMetric[] = [];
          let sliceT0 = nowMs();
          for (let hi = 0; hi < hintSpecs.length; hi++) {
            if (checkAbort()) break;
            const h = hintSpecs[hi]!;
            outM.push(extractCandidateEvalMetric(h.scenario, runSimulation(h.scenario, pack, { collectTrace: false })));
            if (hi + 1 < hintSpecs.length && nowMs() - sliceT0 >= 4) {
              await yieldSolverTick();
              sliceT0 = nowMs();
            }
          }
          hintMetrics = outM;
        }
        totalEvaluations += hintMetrics.length;
        if (!checkAbort()) {
          const baseDps = topTeam.dps;
          for (let i = 0; i < hintMetrics.length; i++) {
            const metric = hintMetrics[i]!;
            if (!metric.isLegal || metric.rejectedCommands > 0) continue;
            const upDps = metric.effectiveDps ?? metric.dps;
            const deltaDps = Math.round((upDps - baseDps) * 100) / 100;
            const deltaPct = baseDps > 0 ? Math.round(((upDps - baseDps) / baseDps) * 10_000) / 100 : 0;
            if (deltaDps <= 0) continue;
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
          upgradeHints.sort(
            (a, b) =>
              b.deltaPct - a.deltaPct ||
              a.characterId.localeCompare(b.characterId) ||
              a.kind.localeCompare(b.kind),
          );
        }
      }
    }

    if (options.computeIdleReplacements !== false && topTeam.rosterIds.length >= 2 && !checkAbort()) {
      const canRemove = (cid: string) => !options.constraints?.requiredCharIds?.includes(cid);
      const lowestCharId = topTeam.rosterIds.filter(canRemove).sort(
        (a, b) =>
          (topTeam.damageByActor[a] ?? 0) - (topTeam.damageByActor[b] ?? 0) ||
          a.localeCompare(b),
      )[0];
      if (!lowestCharId) return { upgradeHints, idleReplacements };
      const needSustain = options.constraints?.requireSustain &&
        !topTeam.rosterIds.some(id => id !== lowestCharId && rolesByChar.get(id)?.isSustain);
      const inTeamSet = new Set<string>([
        ...topTeam.rosterIds,
        ...(topDual ? topDual.teamB.rosterIds : []),
      ]);
      const altOwned = ownedChars
        .filter((c) => !inTeamSet.has(c.characterId) && !bannedSet.has(c.characterId) &&
          (!needSustain || rolesByChar.get(c.characterId)?.isSustain))
        .sort((a, b) => Number(a.characterId) - Number(b.characterId) || a.characterId.localeCompare(b.characterId))
        .slice(0, 4);

      const lockedByTeamB = createEmptyPoolState();
      if (topDual) {
        for (const id of topDual.teamB.assignedInstances.motiveInstanceIds) {
          lockedByTeamB.usedMotiveInstanceIds.add(id);
        }
        for (const id of topDual.teamB.assignedInstances.mainGearInstanceIds) {
          lockedByTeamB.usedMainGearInstanceIds.add(id);
        }
        for (const id of topDual.teamB.assignedInstances.subGearInstanceIds) {
          lockedByTeamB.usedSubGearInstanceIds.add(id);
        }
        for (const id of topDual.teamB.assignedInstances.catalystIds) {
          lockedByTeamB.usedCatalystIds.add(id);
        }
      }

      const validReps: { readonly alt: OwnedCharacterEntry; readonly scenario: CombatScenario }[] = [];
      for (const alt of altOwned) {
        if (checkAbort()) break;
        const nextIds = topTeam.rosterIds.map((id) => (id === lowestCharId ? alt.characterId : id));
        const pool = clonePoolState(lockedByTeamB);
        const alloc = allocateTeamLoadoutsFromBox(nextIds, box, inv, pack, pool);
        const repSc = buildFastCoarseTeamScenario(
          stageA,
          alloc.roster,
          pack,
          strategy,
          evalCritPolicy,
          targetDurationMs,
          fcPack,
        );
        const checkTeams = topDual
          ? [
              { scenario: repSc, assignedInstances: alloc.assigned },
              { scenario: topDual.teamB.scenario, assignedInstances: topDual.teamB.assignedInstances },
            ]
          : [{ scenario: repSc, assignedInstances: alloc.assigned }];
        const repVal = validateTeamsAgainstBoxInventory(checkTeams, box, pack, {
          requireFullEquipment,
        });
        if (!repVal.ok) continue;
        validReps.push({ alt, scenario: repSc });
      }

      if (validReps.length > 0 && !checkAbort()) {
        const baseCoarse = buildFastCoarseTeamScenario(
          stageA,
          topTeam.scenario.roster,
          pack,
          strategy,
          evalCritPolicy,
          targetDurationMs,
          fcPack,
        );
        const allBatch = [baseCoarse, ...validReps.map((x) => x.scenario)];
        let repMetrics: readonly CandidateEvalMetric[];
        if (batchEvaluator) {
          repMetrics = await batchEvaluator(allBatch);
        } else {
          const outM: CandidateEvalMetric[] = [];
          let sliceT0 = nowMs();
          for (let ri = 0; ri < allBatch.length; ri++) {
            if (checkAbort()) break;
            const s = allBatch[ri]!;
            outM.push(extractCandidateEvalMetric(s, runSimulation(s, pack, { collectTrace: false })));
            if (ri + 1 < allBatch.length && nowMs() - sliceT0 >= 4) {
              await yieldSolverTick();
              sliceT0 = nowMs();
            }
          }
          repMetrics = outM;
        }
        totalEvaluations += repMetrics.length;
        if (!checkAbort() && repMetrics.length === allBatch.length) {
          const baseCoarseDps = repMetrics[0]?.effectiveDps ?? repMetrics[0]?.dps ?? 1;
          for (let i = 0; i < validReps.length; i++) {
            const rDps = repMetrics[i + 1]?.effectiveDps ?? repMetrics[i + 1]?.dps ?? 0;
            const deltaDps = Math.round((rDps - baseCoarseDps) * 100) / 100;
            const deltaPct =
              baseCoarseDps > 0 ? Math.round(((rDps - baseCoarseDps) / baseCoarseDps) * 10_000) / 100 : 0;
            idleReplacements.push({
              replacedCharId: lowestCharId,
              candidateCharId: validReps[i]!.alt.characterId,
              baselineDps: Math.round(baseCoarseDps * 100) / 100,
              replacementDps: Math.round(rDps * 100) / 100,
              deltaDps,
              deltaPct,
            });
          }
          idleReplacements.sort(
            (a, b) => b.deltaPct - a.deltaPct || a.candidateCharId.localeCompare(b.candidateCharId),
          );
        }
      }
    }

    return { upgradeHints, idleReplacements };
  };

  // Hydrate pre-verified combo macro library cache from Primary Worker when provided (eliminates cold macro probing!)
  if (solverPhase && solverPhase.kind !== 'prepare' && solverPhase.cachedMacros) {
    hydrateCachedCharacterMacros(pack, fcPack, solverPhase.cachedMacros);
  }

  // Direct phase fast-paths for pool-dispatched refine_team_a (with rosterIds), pair_team_b & hints!
  if (solverPhase?.kind === 'refine_team_a' && solverPhase.rosterIds && solverPhase.rosterIds.length > 0) {
    const total = solverPhase.total ?? 1;
    let out: { readonly entry: SolvedTeamEntry; readonly postPool: ExclusivePoolState } | null = null;
    await yieldSolverTick();
    if (!checkAbort()) {
      options.onProgress?.({
        stage: 'refining',
        completed: solverPhase.index,
        total,
        evaluated: totalEvaluations,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      });
      out = await refineSingleTeam(
        solverPhase.rosterIds,
        stageA,
        createEmptyPoolState(),
        [],
        Boolean(options.optimizeCatalysts),
        { completed: solverPhase.index, total },
      );
    }
    const aborted = checkAbort();
    if (aborted) addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return {
      ...makeEmptyResult(aborted, 0, out ? 1 : 0),
      singleTeams: out ? [out.entry] : [],
      phaseMeta: {
        refineLimit: total,
        ...(out
          ? {
              teamAResult: {
                entry: out.entry,
                postPool: serializePoolState(out.postPool),
              },
            }
          : {}),
        observedMinMissing,
      },
    };
  }

  if (solverPhase?.kind === 'pair_team_b') {
    const out = await pairTeamBForEntry(
      solverPhase.aIdx,
      solverPhase.maxA,
      solverPhase.teamA,
      deserializePoolState(solverPhase.postPoolA),
    );
    const aborted = checkAbort();
    if (aborted) addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return {
      ...makeEmptyResult(aborted, 0, 0),
      dualTeams: out.pairs,
      phaseMeta: {
        sawStrictTeamBShortfall: out.sawStrictShortfall,
        observedMinMissing,
      },
    };
  }

  if (solverPhase?.kind === 'hints') {
    const out = await computeHintsAndReplacements(solverPhase.topTeam, solverPhase.topDual);
    const aborted = checkAbort();
    if (aborted) addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return {
      ...makeEmptyResult(aborted, 0, 0),
      upgradeHints: out.upgradeHints,
      idleReplacements: out.idleReplacements,
    };
  }

  // Pre-warm combo macros cooperatively for owned characters in Stage 1 so cold caches cancel in < 20ms
  for (const ch of ownedChars) {
    if (checkAbort()) {
      addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
      return makeEmptyResult(true);
    }
    await getCharacterComboMacrosAsync(ch.characterId, pack, fcPack, checkAbort);
  }

  const allocatedCoarse: {
    readonly rosterIds: readonly string[];
    readonly alloc: ReturnType<typeof allocateTeamLoadoutsFromBox>;
    readonly pool: ExclusivePoolState;
    readonly coarseSc: CombatScenario;
  }[] = [];

  let allocSliceT0 = nowMs();
  for (const rosterIds of teamIdsList) {
    if (checkAbort()) {
      addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
      return makeEmptyResult(true);
    }
    const pool = createEmptyPoolState();
    const alloc = allocateTeamLoadoutsFromBox(rosterIds, box, inv, pack, pool);
    const coarseSc = buildFastCoarseTeamScenario(
      stageA,
      alloc.roster,
      pack,
      strategy,
      evalCritPolicy,
      targetDurationMs,
      fcPack,
    );
    const val = validateTeamsAgainstBoxInventory(
      [{ scenario: coarseSc, assignedInstances: alloc.assigned }],
      box,
      pack,
      { requireFullEquipment },
    );
    if (!val.ok) {
      if (requireFullEquipment && val.issues.some((i) => i.code === 'MISSING_REQUIRED_SLOT')) {
        recordObservedMissing(alloc.missingCountBySlot);
      } else {
        addFailure({
          code: 'INVENTORY_VALIDATION_FAILED',
          detail: val.issues[0]?.detail ?? 'Coarse team failed inventory validation',
        });
      }
      continue;
    }
    allocatedCoarse.push({ rosterIds, alloc, pool, coarseSc });
    if (nowMs() - allocSliceT0 >= 4) {
      await yieldSolverTick();
      allocSliceT0 = nowMs();
    }
  }

  if (allocatedCoarse.length === 0) {
    if (requireFullEquipment && Object.keys(observedMinMissing).length > 0) {
      equipmentShortfall = computeBoxEquipmentShortfall(inv, requiredMembers, {
        compatibleMotiveCount,
        observedMinMissing,
      });
      addFailure({
        code: 'STRICT_EQUIPMENT_SHORTFALL',
        detail: `No team satisfies strict full-equipment mode (shortfall total=${equipmentShortfall.totalShortfall})`,
        shortfallBySlot: equipmentShortfall.shortfallBySlot,
      });
    }
    return makeEmptyResult(false, 0, 0);
  }

  // Stage 2: Parallel coarse evaluation across all coarse candidates
  if (!solverPhase && !options.partition) {
    options.onProgress?.({
      stage: 'coarse',
      completed: 0,
      total: allocatedCoarse.length,
      evaluated: totalEvaluations,
      elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
    });
  }

  if (options.prepareOnly || solverPhase?.kind === 'prepare') {
    return {
      ...makeEmptyResult(checkAbort(), allocatedCoarse.length, 0),
      prepared: allocatedCoarse.map((x) => x.coarseSc),
      phaseMeta: {
        refineLimit: Math.min(refineTeamLimit, allocatedCoarse.length),
        preparedRosterIds: allocatedCoarse.map((x) => x.rosterIds),
        cachedMacros: exportCachedCharacterMacros(
          ownedChars.map((c) => c.characterId),
          pack,
          fcPack,
        ),
        observedMinMissing,
      },
    };
  }

  const externalCoarse =
    solverPhase?.kind === 'refine_team_a' ? solverPhase.coarseMetrics : options.partition?.metrics;
  let coarseMetrics: readonly CandidateEvalMetric[];
  if (externalCoarse) {
    coarseMetrics = externalCoarse;
  } else if (batchEvaluator && allocatedCoarse.length) {
    coarseMetrics = await batchEvaluator(
      allocatedCoarse.map((x) => x.coarseSc),
    );
  } else {
    const outM: CandidateEvalMetric[] = [];
    let sliceT0 = nowMs();
    for (let ci = 0; ci < allocatedCoarse.length; ci++) {
      if (checkAbort()) break;
      const x = allocatedCoarse[ci]!;
      const r = runSimulation(x.coarseSc, pack, { collectTrace: false });
      outM.push(extractCandidateEvalMetric(x.coarseSc, r));
      options.onProgress?.({
        stage: 'coarse',
        completed: ci + 1,
        total: allocatedCoarse.length,
        evaluated: totalEvaluations + ci + 1,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      });
      if (ci + 1 < allocatedCoarse.length && nowMs() - sliceT0 >= 4) {
        await yieldSolverTick();
        sliceT0 = nowMs();
      }
    }
    coarseMetrics = outM;
  }
  if (!externalCoarse) totalEvaluations += coarseMetrics.length;

  if (checkAbort() || coarseMetrics.length < allocatedCoarse.length) {
    addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return makeEmptyResult(true, allocatedCoarse.length, 0);
  }

  const rankedCoarse = allocatedCoarse
    .map((item, idx) => ({
      ...item,
      coarseDps: coarseMetrics[idx]?.effectiveDps ?? coarseMetrics[idx]?.dps ?? 0,
    }))
    .sort(
      (a, b) =>
        b.coarseDps - a.coarseDps ||
        a.rosterIds.join(',').localeCompare(b.rosterIds.join(',')),
    );

  // Stage 3: Refine top `refineTeamLimit` teams
  const toRefine = rankedCoarse.slice(0, Math.min(refineTeamLimit, rankedCoarse.length));

  // Direct phase fast-path for pool-dispatched single Team A refine item
  if (solverPhase?.kind === 'refine_team_a') {
    const idx = solverPhase.index;
    let out: { readonly entry: SolvedTeamEntry; readonly postPool: ExclusivePoolState } | null = null;
    if (idx >= 0 && idx < toRefine.length && !checkAbort()) {
      options.onProgress?.({
        stage: 'refining',
        completed: idx,
        total: toRefine.length,
        evaluated: totalEvaluations,
        elapsedMs: Math.round((nowMs() - t0) * 10) / 10,
      });
      out = await refineSingleTeam(
        toRefine[idx]!.rosterIds,
        stageA,
        createEmptyPoolState(),
        [],
        Boolean(options.optimizeCatalysts),
        { completed: idx, total: toRefine.length },
      );
    }
    const aborted = checkAbort();
    if (aborted) addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });
    return {
      ...makeEmptyResult(aborted, allocatedCoarse.length, out ? 1 : 0),
      singleTeams: out ? [out.entry] : [],
      phaseMeta: {
        refineLimit: toRefine.length,
        ...(out
          ? {
              teamAResult: {
                entry: out.entry,
                postPool: serializePoolState(out.postPool),
              },
            }
          : {}),
        observedMinMissing,
      },
    };
  }

  const refinedWithPools: {
    readonly entry: SolvedTeamEntry;
    readonly postPool: ExclusivePoolState;
  }[] = [];

  for (let i = 0; i < toRefine.length; i++) {
    if (options.partition && i % options.partition.count !== options.partition.index) continue;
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
      [],
      Boolean(options.optimizeCatalysts),
      { completed: i, total: toRefine.length },
    );
    if (out) refinedWithPools.push(out);
  }

  refinedWithPools.sort((a, b) => compareSolvedTeams(a.entry, b.entry));
  const singleTeams: SolvedTeamEntry[] = refinedWithPools.slice(0, topK).map((x, idx) => ({
    ...x.entry,
    rank: idx + 1,
  }));

  // Abyss Dual-Team Mutually Exclusive Pairing (strictly zero overlap across 8 chars + equipment + catalysts!)
  const dualTeams: SolvedDualTeamEntry[] = [];
  let sawStrictTeamBShortfall = false;
  if (mode === 'abyss_dual_team' && !checkAbort()) {
    const maxA = Math.min(3, refinedWithPools.length);
    for (let aIdx = 0; aIdx < maxA; aIdx++) {
      if (checkAbort()) break;
      const teamAWrap = refinedWithPools[aIdx]!;
      const paired = await pairTeamBForEntry(aIdx, maxA, teamAWrap.entry, teamAWrap.postPool);
      if (paired.sawStrictShortfall) sawStrictTeamBShortfall = true;
      dualTeams.push(...paired.pairs);
    }

    dualTeams.sort(compareSolvedDualTeams);
    const trimmedDual = dualTeams.slice(0, topK).map((d, idx) => ({ ...d, rank: idx + 1 }));
    dualTeams.length = 0;
    dualTeams.push(...trimmedDual);

    if (dualTeams.length === 0 && !checkAbort()) {
      if (requireFullEquipment && sawStrictTeamBShortfall) {
        equipmentShortfall = computeBoxEquipmentShortfall(inv, requiredMembers, {
          compatibleMotiveCount,
          observedMinMissing,
        });
        addFailure({
          code: 'STRICT_EQUIPMENT_SHORTFALL',
          detail: `No dual-team pair satisfies strict full-equipment mode (shortfall total=${equipmentShortfall.totalShortfall})`,
          shortfallBySlot: equipmentShortfall.shortfallBySlot,
        });
      } else if (singleTeams.length > 0) {
        addFailure({
          code: 'NO_FEASIBLE_TEAM_B',
          detail: 'Team A succeeded, but no eligible disjoint Team B could be formed for Stage B',
        });
      } else if (failureReasons.length === 0) {
        addFailure({
          code: 'NO_ELIGIBLE_ROTATION',
          detail: 'No team met eligibility requirements for Stage A / Stage B',
        });
      }
    }
  } else if (mode === 'single_team' && singleTeams.length === 0 && !checkAbort() && failureReasons.length === 0) {
    addFailure({
      code: 'NO_ELIGIBLE_ROTATION',
      detail: 'No candidate team met eligibility requirements',
    });
  }

  // Upgrade Hints & Idle Replacements for the #1 valid solution
  let upgradeHints: RosterUpgradeHint[] = [];
  let idleReplacements: IdleReplacementEntry[] = [];
  const topDual = mode === 'abyss_dual_team' ? dualTeams[0] : undefined;
  const topTeam = mode === 'abyss_dual_team' ? topDual?.teamA : singleTeams[0];

  if (topTeam && !checkAbort()) {
    const hOut = await computeHintsAndReplacements(topTeam, topDual);
    upgradeHints = hOut.upgradeHints;
    idleReplacements = hOut.idleReplacements;
  }

  const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;
  const aborted = checkAbort();
  if (aborted) addFailure({ code: 'CANCELLED', detail: 'Roster solver cancelled' });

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
    equipmentPolicy,
    equipmentShortfall,
    failureReasons,
    coarseCandidateCount: allocatedCoarse.length,
    refinedCount: refinedWithPools.length,
    totalEvaluations,
    elapsedMs,
    cancelled: aborted,
    singleTeams,
    dualTeams,
    upgradeHints,
    idleReplacements,
  };
}
