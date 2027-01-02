/**
 * Silver Palace Combat Simulator — Parallel Single-Character Loadout Ranking Engine (Phase B5)
 *
 * Pure zero-DOM erasable TS shared by Node 24 CLI/tests and Browser multi-worker pool (W=1..4):
 * - Evaluates all compatible Motives, all 4pc Suits (+ 2+2 / mixed stat profiles),
 *   all Epiphanies (MainEquipment), and all 22 Epiphany Enchants (Addenda) for one
 *   character while keeping the rest of the 4-member squad & rotation fixed.
 * - Preserves selected `rotationMode` (`single` | `repeatable` | `opening_cycle` | `kill`)
 *   and flags candidates that break `repeatable` sustainability (e.g. losing ER%).
 * - Constructs & verifies a combined optimal loadout applying the #1 legal candidate
 *   from each category, and supports Top-3 Monte Carlo confidence verification.
 */

import {
  clampBreakLevelForLevel,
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
  /** Override motive refine tier (1..5, clamped per motive.maxRefineLevel). Undefined = keep current refine (default 1). */
  readonly motiveRefineOverride?: number;
  /** Override motive level (default: current motive level or member level). */
  readonly motiveLevelOverride?: number;
  /** Include top 2+2 mixed-suit candidates alongside 4pc suits (default true). */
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
        .map((s) => ({ suitId: s.id, label: `Suit #${s.id}` }))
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

  return { motivesByChar, suits, mains, enchants };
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
    return { baselineScenario, evalCritPolicy, candidates: [] };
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
    const desiredRefine = options?.motiveRefineOverride ?? curMotive?.refineLevel ?? 1;

    for (const mInfo of motives) {
      const effRefine = Math.max(1, Math.min(mInfo.maxRefineLevel, Math.trunc(desiredRefine)));
      const effBreak = clampBreakLevelForLevel(
        targetLv,
        curMotive?.breakLevel ?? mInfo.maxBreakLevel,
        'motive',
        mInfo.maxBreakLevel,
      );
      const isCurrent =
        curMotive?.motiveId === mInfo.motiveId &&
        curMotive.refineLevel === effRefine &&
        curMotive.level === targetLv;
      const candSc = replaceRosterMember(baselineScenario, characterId, (rm) => ({
        ...rm,
        motive: {
          motiveId: mInfo.motiveId,
          level: targetLv,
          breakLevel: effBreak,
          refineLevel: effRefine,
        },
      }));
      candidates.push({
        id: `motive:${mInfo.motiveId}:r${effRefine}`,
        category: 'motive',
        itemId: String(mInfo.motiveId),
        label: mInfo.label ?? `Motive #${mInfo.motiveId}`,
        isCurrent,
        scenario: candSc,
      });
    }
  }

  // 2. Suits (all 4pc + representative 2+2 mixes)
  if (wantedCats.has('suit') && catalog.suits.length > 0) {
    const curSubs = member.equipment?.subs ?? [];
    const templateSub = curSubs[0];
    const subLv = templateSub?.level ?? 70;
    const subRare = templateSub?.rarity ?? 5;
    const subRef = templateSub?.refineLevel ?? 5;

    const cur4pcId =
      curSubs.length === 4 && curSubs.every((s) => s.suitId === curSubs[0]!.suitId)
        ? curSubs[0]!.suitId
        : null;

    for (const suit of catalog.suits) {
      const nextSubs: SubEquipmentSlotLoadout[] = ([1, 2, 3, 4] as const).map((slot) => {
        const existing = curSubs.find((s) => s.slot === slot);
        return {
          slot,
          suitId: suit.suitId,
          level: existing?.level ?? subLv,
          rarity: existing?.rarity ?? subRare,
          refineLevel: existing?.refineLevel ?? subRef,
          ...(existing?.subAttrOverride ? { subAttrOverride: existing.subAttrOverride } : {}),
        };
      });
      const candSc = replaceRosterMember(baselineScenario, characterId, (rm) => ({
        ...rm,
        equipment: {
          ...(rm.equipment ?? {}),
          subs: nextSubs,
        },
      }));
      candidates.push({
        id: `suit:4pc:${suit.suitId}`,
        category: 'suit',
        itemId: String(suit.suitId),
        label: suit.label ?? `Suit #${suit.suitId}`,
        isCurrent: cur4pcId === suit.suitId,
        isMixedSuit: false,
        scenario: candSc,
      });
    }

    // Representative 2+2 mixed-stat candidates pairing current/first suit with high-value alternate suits
    if (options?.includeMixedSuits !== false && catalog.suits.length >= 2) {
      const anchorSuit =
        catalog.suits.find((s) => s.suitId === cur4pcId) ?? catalog.suits[0]!;
      const altSuits = catalog.suits
        .filter((s) => s.suitId !== anchorSuit.suitId)
        .slice(0, 3);
      for (const alt of altSuits) {
        const mixSubs: SubEquipmentSlotLoadout[] = ([1, 2, 3, 4] as const).map((slot) => {
          const existing = curSubs.find((s) => s.slot === slot);
          return {
            slot,
            suitId: slot <= 2 ? anchorSuit.suitId : alt.suitId,
            level: existing?.level ?? subLv,
            rarity: existing?.rarity ?? subRare,
            refineLevel: existing?.refineLevel ?? subRef,
          };
        });
        const isCurrentMix =
          curSubs.length === 4 &&
          curSubs.filter((s) => s.suitId === anchorSuit.suitId).length === 2 &&
          curSubs.filter((s) => s.suitId === alt.suitId).length === 2;
        const candSc = replaceRosterMember(baselineScenario, characterId, (rm) => ({
          ...rm,
          equipment: {
            ...(rm.equipment ?? {}),
            subs: mixSubs,
          },
        }));
        candidates.push({
          id: `suit:2+2:${anchorSuit.suitId}+${alt.suitId}`,
          category: 'suit',
          itemId: `${anchorSuit.suitId}+${alt.suitId}`,
          label: `2+2 (${anchorSuit.label ?? `#${anchorSuit.suitId}`} + ${alt.label ?? `#${alt.suitId}`})`,
          isCurrent: isCurrentMix,
          isMixedSuit: true,
          scenario: candSc,
        });
      }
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

        // Guard against skillLevel + enchant bonus > 20 validation error
        const candSc = replaceRosterMember(baselineScenario, characterId, (rm) => {
          const safeSkillLevels: Record<string, number> = { ...rm.skillLevels };
          for (const k of Object.keys(safeSkillLevels)) {
            if ((safeSkillLevels[k] ?? 1) > 18) safeSkillLevels[k] = 18;
          }
          return {
            ...rm,
            skillLevels: safeSkillLevels,
            equipment: {
              ...(rm.equipment ?? {}),
              main: {
                ...baseMain,
                enchants: nextEnchants,
              },
            },
          };
        });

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

  return { baselineScenario, evalCritPolicy, candidates };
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

  const { baselineScenario, evalCritPolicy, candidates } = buildLoadoutRankCandidates(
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

  // Construct & verify Combined Best across all ranked categories
  let combinedBest: LoadoutRankingResult['combinedBest'] = null;
  if (!options?.signal?.aborted) {
    const appliedItems: Partial<Record<LoadoutRankCategory, string>> = {};
    let combined = baselineScenario;
    const bestMotive = grouped.motive.find((e) => e.isLegal && e.cycleSustainable !== false);
    const bestSuit = grouped.suit.find((e) => e.isLegal && e.cycleSustainable !== false);
    const bestMain = grouped.main.find((e) => e.isLegal && e.cycleSustainable !== false);
    const bestEnchant = grouped.enchant.find((e) => e.isLegal && e.cycleSustainable !== false);

    if (bestMotive) {
      const bm = bestMotive.scenario.roster.find((r) => r.characterId === characterId)?.motive;
      if (bm) {
        combined = replaceRosterMember(combined, characterId, (rm) => ({ ...rm, motive: bm }));
        appliedItems.motive = bestMotive.label;
      }
    }
    if (bestSuit) {
      const bs = bestSuit.scenario.roster.find((r) => r.characterId === characterId)?.equipment?.subs;
      if (bs) {
        combined = replaceRosterMember(combined, characterId, (rm) => ({
          ...rm,
          equipment: { ...(rm.equipment ?? {}), subs: bs },
        }));
        appliedItems.suit = bestSuit.label;
      }
    }
    if (bestMain) {
      const bmEq = bestMain.scenario.roster.find((r) => r.characterId === characterId)?.equipment?.main;
      if (bmEq) {
        combined = replaceRosterMember(combined, characterId, (rm) => ({
          ...rm,
          equipment: { ...(rm.equipment ?? {}), main: bmEq },
        }));
        appliedItems.main = bestMain.label;
      }
    }
    if (bestEnchant) {
      const beEnch = bestEnchant.scenario.roster.find((r) => r.characterId === characterId)?.equipment?.main?.enchants;
      if (beEnch) {
        combined = replaceRosterMember(combined, characterId, (rm) => {
          const curM = rm.equipment?.main;
          if (!curM) return rm;
          return {
            ...rm,
            equipment: {
              ...(rm.equipment ?? {}),
              main: { ...curM, enchants: beEnch },
            },
          };
        });
        appliedItems.enchant = bestEnchant.label;
      }
    }

    if (Object.keys(appliedItems).length > 0) {
      const [combMetric] = await evaluator([combined]);
      if (combMetric) {
        const cDps = metricEffectiveDps(combined, combMetric);
        const cPers = combMetric.damageByActor?.[characterId] ?? 0;
        combinedBest = {
          scenario: {
            ...scenario,
            roster: combined.roster,
          },
          teamDps: Math.round(cDps * 100) / 100,
          teamDamage: combMetric.totalPopupDamage,
          teamDeltaPct:
            baselineTeamDps > 1e-6
              ? Math.round(((cDps - baselineTeamDps) / baselineTeamDps) * 10000) / 100
              : 0,
          personalDamage: cPers,
          personalDeltaPct:
            baselinePersonalDamage > 1e-6
              ? Math.round(((cPers - baselinePersonalDamage) / baselinePersonalDamage) * 10000) / 100
              : 0,
          isLegal: combMetric.isLegal !== false && combMetric.rejectedCommands === 0,
          cycleSustainable:
            combMetric.cycleSustainable !== undefined ? combMetric.cycleSustainable : null,
          appliedItems,
        };
      }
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
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
    byCategory: grouped,
    combinedBest,
  };
}
