/**
 * Silver Palace Combat Simulator — Parallel Single-Character Loadout Ranking Engine (Phase B5)
 *
 * Pure zero-DOM erasable TS shared by Node 24 CLI/tests and Browser multi-worker pool (W=1..4):
 * - Evaluates all compatible Motives, all 4pc Suits (+ 2+2 / mixed stat profiles),
 *   all Epiphanies (MainEquipment), and all 22 Epiphany Enchants (Addenda) for one
 *   character while keeping the rest of the 4-member squad & rotation fixed.
 * - Preserves selected `rotationMode` (`single` | `repeatable` | `opening_cycle` | `kill`)
 *   and flags candidates that break `repeatable` sustainability (e.g. losing ER%).
 * - Re-evaluates cross-category combinations and supports Top-3 Monte Carlo verification.
 */

import {
  clampBreakLevelForLevel,
  resolveSubSlotStats,
  type SubSlotTables,
  type MainEquipmentLoadout,
  type SubEquipmentSlotLoadout,
} from './attributes.ts';
import {
  RNG_MODE,
  type CombatScenario,
  type LoadedCombatPack,
  type RosterLoadout,
} from './contracts.ts';
import { CRIT_POLICY, type CritPolicy } from './damage.ts';
import type { CandidateBatchEvaluator, CandidateEvalMetric } from './optimizer.ts';
import { executeCandidateEvalBatch } from './worker-protocol.ts';

import { buildAvailableBoxInventory, type PlayerBoxData } from './player-box.ts';

export type LoadoutRankCategory = 'motive' | 'suit' | 'main' | 'enchant';

export interface LoadoutRankMotiveInfo {
  readonly motiveId: number;
  readonly rarity: number;
  readonly maxBreakLevel: number;
  readonly maxRefineLevel: number;
  readonly label?: string;
}

export interface LoadoutRankSuitInfo {
  readonly suitId: number;
  readonly pieceCounts?: readonly number[];
  readonly label?: string;
}

export interface LoadoutRankMainInfo {
  readonly equipId: number;
  readonly groupKey: string;
  readonly rarity: number;
  readonly subCount: number;
  readonly label?: string;
}

export interface LoadoutRankEnchantInfo {
  readonly enchantId: number;
  readonly rarity: number;
  readonly maxLevel: number;
  readonly label?: string;
}

export interface LoadoutRankingCatalog {
  readonly slotTables?: SubSlotTables;
  readonly motivesByChar: Readonly<Record<string, readonly LoadoutRankMotiveInfo[]>>;
  readonly suits: readonly LoadoutRankSuitInfo[];
  readonly mains: readonly LoadoutRankMainInfo[];
  readonly enchants: readonly LoadoutRankEnchantInfo[];
}

export interface LoadoutRankCandidateDescriptor {
  readonly id: string;
  readonly category: LoadoutRankCategory;
  readonly itemId: string;
  readonly label: string;
  readonly isCurrent: boolean;
  readonly isMixedSuit?: boolean;
  readonly scenario: CombatScenario;
}

export interface LoadoutRankEntry {
  readonly id: string;
  readonly category: LoadoutRankCategory;
  readonly itemId: string;
  readonly label: string;
  readonly isCurrent: boolean;
  readonly isMixedSuit?: boolean;
  readonly teamDps: number;
  readonly teamDamage: number;
  readonly teamDeltaPct: number;
  readonly personalDamage: number;
  readonly personalDeltaPct: number;
  readonly isLegal: boolean;
  readonly rejectedCommands: number;
  readonly cycleSustainable: boolean | null;
  readonly cycleWarningCode: string | null;
  readonly killed?: boolean;
  readonly killCombatMs?: number | null;
  readonly scenario: CombatScenario;
}

export interface LoadoutRankOptions {
  /** Which categories to rank (defaults to all 4). */
  readonly categories?: readonly LoadoutRankCategory[];
  /** Use the selected profile's compatible motive instances, independent of catalog gear comparisons. */
  readonly motiveBox?: PlayerBoxData;
  /** Maximum additional slot layouts beyond all four-piece sets. */
  readonly mixedBudget?: number;
  /** Override motive refine tier (1..5, clamped per motive.maxRefineLevel). Undefined = keep current refine (default 1). */
  readonly motiveRefineOverride?: number;
  /** Override motive level (default: current motive level or member level). */
  readonly motiveLevelOverride?: number;
  /** Include 2+2 and loose-piece candidates alongside 4pc suits (default true). */
  readonly includeMixedSuits?: boolean;
  /** Override epiphany rarity (default: current main rarity or 5). */
  readonly mainRarityOverride?: number;
  /** Target enchant slot index (0..3) when all 4 enchant slots are full (default 3). */
  readonly enchantReplaceSlot?: number;
  /** Deterministic crit policy for scoring (default ExpectedValue unless ForcedCrit/ForcedNonCrit requested). */
  readonly evalCritPolicy?: CritPolicy;
  /** Cooperative abort signal. */
  readonly signal?: AbortSignal;
  /** Progress callback. */
  readonly onProgress?: (info: { readonly completed: number; readonly total: number }) => void;
}

export interface LoadoutRankingResult {
  readonly characterId: string;
  readonly evalCritPolicy: CritPolicy;
  readonly baselineTeamDps: number;
  readonly baselineTeamDamage: number;
  readonly baselinePersonalDamage: number;
  readonly baselineCycleSustainable: boolean | null;
  readonly totalCandidates: number;
  readonly suitLayouts: number;
  readonly layoutsChecked: number;
  readonly combinationCount: number;
  readonly combinationsEvaluated: number;
  readonly elapsedMs: number;
  readonly byCategory: Readonly<Record<LoadoutRankCategory, readonly LoadoutRankEntry[]>>;
  readonly combinedBest: {
    readonly scenario: CombatScenario;
    readonly teamDps: number;
    readonly teamDamage: number;
    readonly teamDeltaPct: number;
    readonly personalDamage: number;
    readonly personalDeltaPct: number;
    readonly isLegal: boolean;
    readonly cycleSustainable: boolean | null;
    readonly appliedItems: Readonly<Partial<Record<LoadoutRankCategory, string>>>;
  } | null;
}

/**
 * Builds a LoadoutRankingCatalog directly from a LoadedCombatPack (for Node 24 CLI & tests).
 */
export function buildLoadoutCatalogFromPack(pack: LoadedCombatPack): LoadoutRankingCatalog {
  const motivesByChar: Record<string, LoadoutRankMotiveInfo[]> = {};
  for (const [cid, shard] of Object.entries(pack.chars)) {
    const list: LoadoutRankMotiveInfo[] = [];
    for (const mid of shard.motiveIds) {
      const mDef = pack.core.motives[String(mid)];
      if (!mDef) continue;
      list.push({
        motiveId: mid,
        rarity: mDef.rarity,
        maxBreakLevel: mDef.maxBreakLevel ?? 7,
        maxRefineLevel: mDef.maxRefineLevel ?? 5,
        label: `Motive #${mid}`,
      });
    }
    motivesByChar[cid] = list;
  }

  const eq = pack.core.equipment;
  const suits: LoadoutRankSuitInfo[] = eq
    ? Object.values(eq.suits)
        .map((s) => ({ suitId: s.id, pieceCounts: s.pieceCounts, label: `Suit #${s.id}` }))
        .sort((a, b) => a.suitId - b.suitId)
    : [];

  const mains: LoadoutRankMainInfo[] = [];
  if (eq) {
    // Group mains by shared affixId/main stat so each rarity tier has clean templates
    for (const m of Object.values(eq.mains)) {
      mains.push({
        equipId: m.id,
        groupKey: m.affixId ? `ax_${m.affixId}` : `m_${m.id}`,
        rarity: m.rare,
        subCount: m.subs.length,
        label: `Epiphany #${m.id}`,
      });
    }
    mains.sort((a, b) => b.rarity - a.rarity || a.equipId - b.equipId);
  }

  const enchants: LoadoutRankEnchantInfo[] = eq
    ? Object.values(eq.enchants)
        .map((e) => ({
          enchantId: e.id,
          rarity: e.rare,
          maxLevel: Math.max(0, e.factors.length - 1),
          label: `Enchant #${e.id}`,
        }))
        .sort((a, b) => b.rarity - a.rarity || a.enchantId - b.enchantId)
    : [];

  return { motivesByChar, suits, mains, enchants, slotTables: eq };
}

function replaceRosterMember(
  scenario: CombatScenario,
  characterId: string,
  updater: (member: RosterLoadout) => RosterLoadout,
): CombatScenario {
  return {
    ...scenario,
    roster: scenario.roster.map((m) => (m.characterId === characterId ? updater(m) : m)),
  };
}

function normalizeEvalScenario(scenario: CombatScenario, critPolicy: CritPolicy): CombatScenario {
  return {
    ...scenario,
    rngMode: RNG_MODE.Deterministic,
    critPolicy,
  };
}

function metricEffectiveDps(scenario: CombatScenario, m: CandidateEvalMetric): number {
  if (scenario.rotationMode === 'repeatable' && m.repeatableDps !== undefined) {
    return m.repeatableDps;
  }
  if (
    scenario.rotationMode === 'kill' &&
    m.killed &&
    m.killCombatMs !== null &&
    m.killCombatMs !== undefined &&
    m.killCombatMs > 0
  ) {
    return (m.effectiveKillDamage ?? m.totalPopupDamage) / (m.killCombatMs / 1000);
  }
  return m.dps;
}

function scoreRankEntry(scenario: CombatScenario, e: LoadoutRankEntry): number {
  const illegalityPenalty = e.isLegal ? 0 : 1e12 + e.rejectedCommands * 1e9;
  const cyclePenalty = e.cycleSustainable === false ? 1e11 : 0;
  if (scenario.rotationMode === 'kill' && e.killed && e.killCombatMs != null) {
    return 1e9 - e.killCombatMs - illegalityPenalty - cyclePenalty;
  }
  return e.teamDps - illegalityPenalty - cyclePenalty;
}

/**
 * Generates the deterministic candidate matrix for a single character across
 * Motives, Suits (4pc + 2+2 mixes), Epiphanies, and Enchants.
 */
export function buildLoadoutRankCandidates(
  scenario: CombatScenario,
  catalog: LoadoutRankingCatalog,
  characterId: string,
  options?: LoadoutRankOptions,
): {
  readonly suitLayouts: number;
  readonly layoutsChecked: number;
  readonly baselineScenario: CombatScenario;
  readonly evalCritPolicy: CritPolicy;
  readonly candidates: readonly LoadoutRankCandidateDescriptor[];
} {
  const member = scenario.roster.find((m) => m.characterId === characterId);
  const evalCritPolicy: CritPolicy =
    options?.evalCritPolicy ??
    (scenario.rngMode === RNG_MODE.Deterministic &&
    (scenario.critPolicy === CRIT_POLICY.ForcedCrit ||
      scenario.critPolicy === CRIT_POLICY.ForcedNonCrit)
      ? scenario.critPolicy
      : CRIT_POLICY.ExpectedValue);
  const baselineScenario = normalizeEvalScenario(scenario, evalCritPolicy);
  if (!member) {
    return { baselineScenario, evalCritPolicy, suitLayouts: 0, layoutsChecked: 0, candidates: [] };
  }

  const wantedCats = new Set<LoadoutRankCategory>(
    options?.categories ?? ['motive', 'suit', 'main', 'enchant'],
  );
  const candidates: LoadoutRankCandidateDescriptor[] = [];

  // 1. Motives
  if (wantedCats.has('motive')) {
    const motives = catalog.motivesByChar[characterId] ?? [];
    const curMotive = member.motive;
    const targetLv = Math.max(
      1,
      Math.min(80, Math.trunc(options?.motiveLevelOverride ?? curMotive?.level ?? member.level ?? 80)),
    );
    const owned = options?.motiveBox && buildAvailableBoxInventory(options.motiveBox, catalog).motives;
    const seen = new Set<string>();
    for (const info of motives) {
      const variants = owned?.filter(m => m.motiveId === info.motiveId) ?? [curMotive];
      for (const variant of variants) {
        const level = owned && variant && options?.motiveLevelOverride == null ? variant.level : targetLv;
        const refineLevel = Math.max(1, Math.min(info.maxRefineLevel,
          Math.trunc(options?.motiveRefineOverride ?? variant?.refineLevel ?? 1)));
        const breakLevel = clampBreakLevelForLevel(level, variant?.breakLevel ?? info.maxBreakLevel,
          'motive', info.maxBreakLevel);
        const motiveId = info.motiveId;
        const id = `motive:${motiveId}:r${refineLevel}:lv${level}:b${breakLevel}`;
        if (seen.has(id)) continue;
        seen.add(id);
        candidates.push({
          id, category: 'motive', itemId: String(motiveId),
          label: `${info.label ?? '#' + motiveId} R${refineLevel} Lv.${level} B${breakLevel}`,
          isCurrent: curMotive?.motiveId === motiveId && curMotive.refineLevel === refineLevel &&
            curMotive.level === level && curMotive.breakLevel === breakLevel,
          scenario: replaceRosterMember(baselineScenario, characterId, rm => ({
            ...rm, motive: { motiveId, level, breakLevel, refineLevel },
          })),
        });
      }
    }
  }

  // Slot order matters because profiles and overrides can differ between slots.
  let suitLayouts = 0;
  let layoutsChecked = 0;
  if (wantedCats.has('suit') && catalog.suits.length) {
    const suits = [...new Map(catalog.suits.map(s => [s.suitId, s])).values()];
    const n = suits.length;
    const mixed = options?.includeMixedSuits !== false;
    suitLayouts = mixed ? n ** 4 : n;
    const budget = options?.mixedBudget ?? 512;
    const limit = Math.min(suitLayouts, n + (Number.isFinite(budget) ? Math.max(0, Math.trunc(budget)) : 512));
    const cur = member.equipment?.subs ?? [];
    const seen = new Set<string>();
    const statKeys = new Set<string>();
    const add = (indices: number[]) => {
      const layout = indices.map(i => suits[i]!);
      const ids = layout.map(s => s.suitId);
      const key = ids.join('/');
      if (seen.has(key) || seen.size >= limit) return;
      seen.add(key);
      const unique = [...new Set(ids)];
      const pair = unique.length === 2 && ids.filter(id => id === ids[0]).length === 2;
      const subs = ([1,2,3,4] as const).map((slot): SubEquipmentSlotLoadout => ({
        level: cur[0]?.level ?? 70, rarity: cur[0]?.rarity ?? 5, refineLevel: cur[0]?.refineLevel ?? 5,
        ...cur.find(s => s.slot === slot), slot, suitId: ids[slot - 1]!,
      }));
      layoutsChecked++;
      if (catalog.slotTables && layout.every(s => s.pieceCounts)) {
        const stats = subs.map(sub => resolveSubSlotStats(sub, catalog.slotTables!));
        const bonuses = unique.map(id => {
          const count = ids.filter(x => x === id).length;
          const tiers = layout.find(s => s.suitId === id)!.pieceCounts!.filter(t => t <= count);
          return tiers.length ? [id, ...tiers] : null;
        }).filter(Boolean);
        const signature = JSON.stringify([stats, bonuses]);
        if (stats.every(Boolean) && statKeys.has(signature)) return;
        statKeys.add(signature);
      }
      const names = layout.map(s => s.label ?? '#' + s.suitId);
      candidates.push({
        id: unique.length === 1 ? `suit:4pc:${ids[0]}` : `suit:slots:${key}`,
        category: 'suit', itemId: unique.join('+'),
        label: unique.length === 1 ? names[0]! : names.join(' / '),
        isCurrent: subs.every(s => cur.some(c => c.slot === s.slot && c.suitId === s.suitId)),
        isMixedSuit: pair,
        scenario: replaceRosterMember(baselineScenario, characterId, rm => ({
          ...rm, equipment: { ...rm.equipment, subs },
        })),
      });
    };
    for (let i = 0; i < n; i++) add([i,i,i,i]);
    // Spread the budget across pairs before revisiting a pair with different slots.
    const pairBudget = Math.ceil((limit - n) * 0.75);
    pairs: for (const mask of [3,5,9,6,10,12]) {
      for (let gap = 1; gap <= Math.floor(n / 2); gap++) {
        for (let i = 0; i < n; i++) {
          if (seen.size >= n + pairBudget) break pairs;
          const j = (i + gap) % n;
          if (i > j && gap * 2 === n) continue;
          add([1,2,4,8].map(bit => mask & bit ? i : j));
        }
      }
    }
    // A stride coprime to n visits every base-n layout once, without allocating n^4 entries.
    let code = 0;
    const stride = Math.floor(n ** 3 * 0.618) * n + 1;
    for (let k = 0; seen.size < limit && k < suitLayouts; k++) {
      code = (code + stride) % suitLayouts;
      let digits = code;
      const indices = [];
      for (let i = 0; i < 4; i++) {
        indices.push(digits % n);
        digits = Math.floor(digits / n);
      }
      add(indices);
    }
  }

  // 3. Epiphanies (MainEquipment)
  if (wantedCats.has('main') && catalog.mains.length > 0) {
    const curMain = member.equipment?.main;
    const curMainMeta = curMain
      ? catalog.mains.find((m) => m.equipId === curMain.equipId)
      : undefined;
    const targetRarity = options?.mainRarityOverride ?? curMainMeta?.rarity ?? 5;
    const curRefVal = curMain?.refineLevels?.[0] ?? 5;

    // Pick one variant per groupKey matching targetRarity (fallback to highest rarity <= targetRarity)
    const byGroup = new Map<string, LoadoutRankMainInfo>();
    for (const m of catalog.mains) {
      const prev = byGroup.get(m.groupKey);
      if (!prev) {
        byGroup.set(m.groupKey, m);
      } else {
        const curExact = m.rarity === targetRarity;
        const prevExact = prev.rarity === targetRarity;
        if (curExact && !prevExact) {
          byGroup.set(m.groupKey, m);
        } else if (!prevExact && !curExact && Math.abs(m.rarity - targetRarity) < Math.abs(prev.rarity - targetRarity)) {
          byGroup.set(m.groupKey, m);
        }
      }
    }

    for (const mInfo of byGroup.values()) {
      const nextMain: MainEquipmentLoadout = {
        equipId: mInfo.equipId,
        refineLevels: Array.from({ length: mInfo.subCount }, (_, i) =>
          curMain?.refineLevels?.[i] ?? curRefVal,
        ),
        ...(curMain?.enchants && curMain.enchants.length > 0
          ? { enchants: curMain.enchants }
          : {}),
      };
      const candSc = replaceRosterMember(baselineScenario, characterId, (rm) => ({
        ...rm,
        equipment: {
          ...(rm.equipment ?? {}),
          main: nextMain,
        },
      }));
      candidates.push({
        id: `main:${mInfo.equipId}`,
        category: 'main',
        itemId: String(mInfo.equipId),
        label: mInfo.label ?? `Epiphany #${mInfo.equipId}`,
        isCurrent: curMain?.equipId === mInfo.equipId,
        scenario: candSc,
      });
    }
  }

  // 4. Epiphany Enchants (Addenda — all 22)
  if (wantedCats.has('enchant') && catalog.enchants.length > 0) {
    // Requires a main equipment slot to attach enchants; if absent, attach first 5★ epiphany as carrier
    const fallbackMain =
      catalog.mains.find((m) => m.rarity === 5) ?? catalog.mains[0];
    const baseMain: MainEquipmentLoadout | undefined =
      member.equipment?.main ??
      (fallbackMain
        ? {
            equipId: fallbackMain.equipId,
            refineLevels: Array.from({ length: fallbackMain.subCount }, () => 5),
          }
        : undefined);

    if (baseMain) {
      const curEnchants = baseMain.enchants ?? [];
      const replaceIdx = Math.max(0, Math.min(3, options?.enchantReplaceSlot ?? Math.max(0, curEnchants.length - 1)));
      const curIdSet = new Set(curEnchants.map((e) => e.enchantId));

      for (const ench of catalog.enchants) {
        const isAlreadyEquipped = curIdSet.has(ench.enchantId);
        let nextEnchants: readonly { readonly enchantId: number; readonly level: number }[];
        if (isAlreadyEquipped) {
          // Keep as-is at max level to compare current slot cleanly
          nextEnchants = curEnchants.map((e) =>
            e.enchantId === ench.enchantId ? { enchantId: e.enchantId, level: Math.max(e.level, ench.maxLevel) } : e,
          );
        } else if (curEnchants.length < 4) {
          nextEnchants = [...curEnchants, { enchantId: ench.enchantId, level: ench.maxLevel }];
        } else {
          nextEnchants = curEnchants.map((e, idx) =>
            idx === replaceIdx ? { enchantId: ench.enchantId, level: ench.maxLevel } : e,
          );
        }

        // Keep trained skills fixed. The evaluator rejects an overflowing enchant.
        const candSc = replaceRosterMember(baselineScenario, characterId, rm => ({
          ...rm,
          equipment: { ...rm.equipment, main: { ...baseMain, enchants: nextEnchants } },
        }));

        candidates.push({
          id: `enchant:${ench.enchantId}`,
          category: 'enchant',
          itemId: String(ench.enchantId),
          label: ench.label ?? `Enchant #${ench.enchantId}`,
          isCurrent: isAlreadyEquipped,
          scenario: candSc,
        });
      }
    }
  }

  return { baselineScenario, evalCritPolicy, suitLayouts, layoutsChecked, candidates };
}

/**
 * Runs single-character loadout ranking via `batchEvaluator` (4-core Worker Pool in browser,
 * synchronous `executeCandidateEvalBatch` when `pack` is passed directly).
 */
export async function rankCharacterLoadouts(
  scenario: CombatScenario,
  catalog: LoadoutRankingCatalog,
  characterId: string,
  packOrEvaluator: LoadedCombatPack | CandidateBatchEvaluator,
  options?: LoadoutRankOptions,
): Promise<LoadoutRankingResult> {
  const t0 = performance.now();
  const evaluator: CandidateBatchEvaluator =
    typeof packOrEvaluator === 'function'
      ? packOrEvaluator
      : async (batch) => executeCandidateEvalBatch(batch, packOrEvaluator);

  const { baselineScenario, evalCritPolicy, suitLayouts, layoutsChecked, candidates } = buildLoadoutRankCandidates(
    scenario,
    catalog,
    characterId,
    options,
  );

  // Evaluate [baseline, ...candidates] in one parallel batch!
  const allScenarios: CombatScenario[] = [baselineScenario, ...candidates.map((c) => c.scenario)];
  options?.onProgress?.({ completed: 0, total: allScenarios.length });
  const allMetrics = await evaluator(allScenarios);
  options?.onProgress?.({ completed: allMetrics.length, total: allScenarios.length });

  const baseMetric = allMetrics[0];
  const baselineTeamDps = baseMetric ? metricEffectiveDps(baselineScenario, baseMetric) : 0;
  const baselineTeamDamage = baseMetric?.totalPopupDamage ?? 0;
  const baselinePersonalDamage = baseMetric?.damageByActor?.[characterId] ?? 0;
  const baselineCycleSustainable =
    baseMetric?.cycleSustainable !== undefined ? baseMetric.cycleSustainable : null;

  const grouped: Record<LoadoutRankCategory, LoadoutRankEntry[]> = {
    motive: [],
    suit: [],
    main: [],
    enchant: [],
  };

  for (let i = 0; i < candidates.length; i++) {
    const desc = candidates[i]!;
    const met = allMetrics[i + 1];
    if (!met) continue;
    const teamDps = metricEffectiveDps(desc.scenario, met);
    const teamDamage = met.totalPopupDamage;
    const personalDamage = met.damageByActor?.[characterId] ?? 0;
    const teamDeltaPct =
      baselineTeamDps > 1e-6 ? ((teamDps - baselineTeamDps) / baselineTeamDps) * 100 : 0;
    const personalDeltaPct =
      baselinePersonalDamage > 1e-6
        ? ((personalDamage - baselinePersonalDamage) / baselinePersonalDamage) * 100
        : personalDamage > 0
          ? 100
          : 0;
    const entry: LoadoutRankEntry = {
      id: desc.id,
      category: desc.category,
      itemId: desc.itemId,
      label: desc.label,
      isCurrent: desc.isCurrent,
      ...(desc.isMixedSuit !== undefined ? { isMixedSuit: desc.isMixedSuit } : {}),
      teamDps: Math.round(teamDps * 100) / 100,
      teamDamage,
      teamDeltaPct: Math.round(teamDeltaPct * 100) / 100,
      personalDamage,
      personalDeltaPct: Math.round(personalDeltaPct * 100) / 100,
      isLegal: met.isLegal !== false && met.rejectedCommands === 0,
      rejectedCommands: met.rejectedCommands,
      cycleSustainable: met.cycleSustainable !== undefined ? met.cycleSustainable : null,
      cycleWarningCode: met.cycleFirstWarningCode ?? null,
      ...(met.killed !== undefined ? { killed: met.killed, killCombatMs: met.killCombatMs ?? null } : {}),
      scenario: desc.scenario,
    };
    grouped[desc.category].push(entry);
  }

  for (const cat of ['motive', 'suit', 'main', 'enchant'] as const) {
    grouped[cat].sort((a, b) => {
      const diff = scoreRankEntry(baselineScenario, b) - scoreRankEntry(baselineScenario, a);
      if (Math.abs(diff) > 1e-6) return diff;
      return a.id.localeCompare(b.id);
    });
  }

  // Re-evaluate interactions. Exhaust small products even when an individual change
  // breaks the cycle, since a second change may restore it.
  let combinedBest: LoadoutRankingResult['combinedBest'] = null;
  const axes = Object.values(grouped).filter(entries => entries.length);
  const combinationCount = axes.length ? axes.reduce((n, axis) => n * axis.length, 1) : 0;
  let combinationsEvaluated = 0;
  if (combinationCount && !options?.signal?.aborted) {
    const member = baselineScenario.roster.find(r => r.characterId === characterId)!;
    const exhaustive = axes.length === 1 || combinationCount <= 512;
    const width = exhaustive ? Infinity : Math.floor(64 ** (1 / axes.length));
    const selections = axes.reduce<LoadoutRankEntry[][]>((rows, axis) =>
      rows.flatMap(row => axis.slice(0, width).map(entry => [...row, entry])), [[]]);
    const trials = selections.map(entries => {
      let next = member;
      const appliedItems: Partial<Record<LoadoutRankCategory, string>> = {};
      for (const entry of entries) {
        const source = entry.scenario.roster.find(r => r.characterId === characterId)!;
        appliedItems[entry.category] = entry.label;
        switch (entry.category) {
          case 'motive': next = { ...next, motive: source.motive }; break;
          case 'suit': next = { ...next, equipment: { ...next.equipment, subs: source.equipment!.subs } }; break;
          case 'main': next = { ...next, equipment: { ...next.equipment, main: source.equipment!.main } }; break;
          case 'enchant': {
            const carrier = source.equipment!.main!;
            next = { ...next, equipment: { ...next.equipment,
              main: { ...(next.equipment?.main ?? carrier), enchants: carrier.enchants } } };
            break;
          }
        }
      }
      return { appliedItems, combined: replaceRosterMember(baselineScenario, characterId, () => next) };
    });
    const byId = new Map(candidates.map((c, i) => [c.id, allMetrics[i + 1]]));
    const metrics = axes.length === 1
      ? selections.map(([entry]) => byId.get(entry!.id))
      : await evaluator(trials.map(t => t.combined));
    let bestScore = -Infinity;
    for (const [i, metric] of metrics.entries()) {
      if (!metric) continue;
      combinationsEvaluated++;
      if (metric.isLegal === false || metric.rejectedCommands || metric.cycleSustainable === false) continue;
      const { combined, appliedItems } = trials[i]!;
      const dps = metricEffectiveDps(combined, metric);
      const score = combined.rotationMode === 'kill' && metric.killed && metric.killCombatMs != null
        ? 1e9 - metric.killCombatMs : dps;
      if (score <= bestScore) continue;
      bestScore = score;
      const personalDamage = metric.damageByActor?.[characterId] ?? 0;
      combinedBest = {
        scenario: { ...scenario, roster: combined.roster },
        teamDps: Math.round(dps * 100) / 100,
        teamDamage: metric.totalPopupDamage,
        teamDeltaPct: baselineTeamDps > 1e-6 ? Math.round((dps / baselineTeamDps - 1) * 10000) / 100 : 0,
        personalDamage,
        personalDeltaPct: baselinePersonalDamage > 1e-6
          ? Math.round((personalDamage / baselinePersonalDamage - 1) * 10000) / 100 : 0,
        isLegal: true,
        cycleSustainable: metric.cycleSustainable ?? null,
        appliedItems,
      };
    }
  }

  return {
    characterId,
    evalCritPolicy,
    baselineTeamDps: Math.round(baselineTeamDps * 100) / 100,
    baselineTeamDamage,
    baselinePersonalDamage,
    baselineCycleSustainable,
    totalCandidates: candidates.length,
    suitLayouts, layoutsChecked, combinationCount, combinationsEvaluated,
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
    byCategory: grouped,
    combinedBest,
  };
}
