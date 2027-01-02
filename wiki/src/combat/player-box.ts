/**
 * Silver Palace Combat Simulator — Local Player Warehouse Data Model (Phase C3a + C3b)
 *
 * Pure zero-DOM erasable TS module:
 * - C3a Quick Estimation Warehouse: fast toggle of owned characters (level / constellation /
 *   skills / talents), owned motives (count & refine), owned gear sets + unified star/level/refine,
 *   epiphanies + unified enchant tier, and owned catalysts.
 * - C3b Exact Per-Piece Warehouse: individual motive, epiphany (4-slot enchants), and 4-slot
 *   sub-equipment instances with unique `instanceId`s for strict single-team & Abyss dual-team
 *   exclusivity (zero cross-character or cross-team reuse).
 * - Multi-profile JSON serialization, strict schema validation, and one-click presets
 *   ("All C0 + All Motives S1" with customizable global investment caps).
 */

import {
  clampBreakLevelForLevel,
  type CharacterEquipmentLoadout,
  type EnchantSlotLoadout,
  type SubEquipmentSlotLoadout,
} from './attributes.ts';

export type EquipmentCustomSubStat = NonNullable<CharacterEquipmentLoadout['customSubStats']>[number];
export type MainEquipmentEnchantSlot = EnchantSlotLoadout;
import type { CatalystOptimizerCatalog } from './catalyst-optimizer.ts';
import {
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  DEFAULT_REACTOR_SLOT_COSTS,
  computeTeamReactorPower,
  type CombatScenario,
  type LoadedCombatPack,
  type RosterLoadout,
} from './contracts.ts';
import type { LoadoutRankingCatalog } from './loadout-ranking.ts';

export const PLAYER_BOX_SCHEMA_VERSION = 1;

export type ValidSubEquipLevel = 20 | 40 | 60 | 70;

/**
 * Normalizes quick/exact sub-equipment level to canonical in-game tiers (20/40/60/70).
 * Legacy Phase C saves stored `1..15` (pre-calibration cap), which cleanly migrate to 70.
 */
export function normalizeSuitItemLevel(raw: unknown): ValidSubEquipLevel {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 70;
  if (raw === 20 || raw === 40 || raw === 60 || raw === 70) return raw;
  if (raw <= 15) return 70;
  if (raw < 30) return 20;
  if (raw < 50) return 40;
  if (raw < 65) return 60;
  return 70;
}

export type PlayerBoxMode = 'quick' | 'exact';

export interface OwnedCharacterEntry {
  readonly characterId: string;
  readonly owned: boolean;
  readonly level: number;
  readonly breakLevel: number;
  readonly constellation: number;
  readonly skillLevels: {
    readonly basic: number;
    readonly skill: number;
    readonly ult: number;
    readonly chain: number;
  };
  readonly passiveUnlocked: boolean;
  /** Number of attribute talent nodes unlocked (0..12, mapped sequentially to nodes 6..17). */
  readonly talentNodeCount: number;
}

export interface OwnedMotiveEntry {
  readonly motiveId: number;
  readonly owned: boolean;
  readonly count: number;
  readonly level: number;
  readonly breakLevel: number;
  readonly refineLevel: number;
}

export interface QuickEquipPolicy {
  readonly ownedSuitIds: readonly number[];
  /** Optional per-suit owned 4-piece set counts (key = String(suitId)); defaults to occurrences in ownedSuitIds. */
  readonly ownedSuitCounts?: Readonly<Record<string, number>>;
  readonly suitRarity: 3 | 4 | 5;
  readonly suitItemLevel: number;
  readonly suitRefineLevel: number;
  readonly ownedMainEquipIds: readonly number[];
  /** Optional per-epiphany owned copy counts (key = String(equipId)); defaults to occurrences in ownedMainEquipIds. */
  readonly ownedMainEquipCounts?: Readonly<Record<string, number>>;
  readonly mainRarity: 3 | 4 | 5;
  readonly mainRefineLevel: number;
  /** Unified enchant tier index (0..maxLevel-1). */
  readonly enchantLevel: number;
  readonly preferredEnchantIds: readonly number[];
}

export type LoadoutSlotCode = 'M' | 'E' | 'S1' | 'S2' | 'S3' | 'S4';

export interface ExactMotiveInstance {
  readonly instanceId: string;
  readonly motiveId: number;
  readonly level: number;
  readonly breakLevel: number;
  readonly refineLevel: number;
  readonly label?: string;
}

export interface ExactSubGearInstance {
  readonly instanceId: string;
  readonly slot: 1 | 2 | 3 | 4;
  readonly suitId: number;
  readonly level: number;
  readonly rarity: 3 | 4 | 5;
  readonly refineLevel: number;
  readonly subAttrOverride?: SubEquipmentSlotLoadout['subAttrOverride'];
  readonly customSubStats?: readonly EquipmentCustomSubStat[];
  readonly label?: string;
}

export interface ExactMainGearInstance {
  readonly instanceId: string;
  readonly equipId: number;
  readonly rarity: 3 | 4 | 5;
  readonly refineLevels: readonly number[];
  readonly enchants: readonly MainEquipmentEnchantSlot[];
  readonly label?: string;
}

export interface PlayerBoxData {
  readonly schemaVersion: number;
  readonly mode: PlayerBoxMode;
  readonly characters: Readonly<Record<string, OwnedCharacterEntry>>;
  readonly motives: Readonly<Record<string, OwnedMotiveEntry>>;
  readonly quickEquip: QuickEquipPolicy;
  readonly ownedCatalystIds: readonly number[];
  readonly reactorMaxTeamPower: number;
  /** Phase C3b exact instances (used strictly when `mode === 'exact'`). */
  readonly exactMotives: readonly ExactMotiveInstance[];
  readonly exactSubGears: readonly ExactSubGearInstance[];
  readonly exactMainGears: readonly ExactMainGearInstance[];
  /** Non-empty only when migrated from a legacy save that omitted inventory fields (distinct from explicit empty `[]`). */
  readonly legacyMissingFields?: readonly string[];
}

export interface InventoryMotiveItem {
  readonly poolKey: string;
  readonly motiveId: number;
  readonly level: number;
  readonly breakLevel: number;
  readonly refineLevel: number;
  readonly source: PlayerBoxMode;
}

export interface InventoryMainGearItem {
  readonly poolKey: string;
  readonly equipId: number;
  readonly rarity: 3 | 4 | 5;
  readonly refineLevels: readonly number[];
  readonly enchants: readonly MainEquipmentEnchantSlot[];
  readonly source: PlayerBoxMode;
}

export interface InventorySubGearItem {
  readonly poolKey: string;
  readonly slot: 1 | 2 | 3 | 4;
  readonly suitId: number;
  readonly level: number;
  readonly rarity: 3 | 4 | 5;
  readonly refineLevel: number;
  readonly subAttrOverride?: SubEquipmentSlotLoadout['subAttrOverride'];
  readonly customSubStats?: readonly EquipmentCustomSubStat[];
  readonly source: PlayerBoxMode;
}

export interface BoxAvailableInventory {
  readonly mode: PlayerBoxMode;
  readonly ownedCharacterIds: readonly string[];
  readonly motives: readonly InventoryMotiveItem[];
  readonly mainGears: readonly InventoryMainGearItem[];
  readonly subGears: readonly InventorySubGearItem[];
  readonly catalystIds: readonly number[];
  readonly reactorMaxTeamPower: number;
  readonly duplicateInstanceIds: readonly string[];
  readonly legacyMissingFields: readonly string[];
  readonly explicitlyClearedFields: readonly string[];
}

export interface EquipmentShortfallSummary {
  readonly requiredMembers: number;
  readonly availableBySlot: Readonly<Record<LoadoutSlotCode, number>>;
  readonly shortfallBySlot: Readonly<Record<LoadoutSlotCode, number>>;
  readonly totalShortfall: number;
}

export type BoxInventoryValidationCode =
  | 'DUPLICATE_INSTANCE_ID'
  | 'UNOWNED_CHARACTER'
  | 'DUPLICATE_CHARACTER'
  | 'UNOWNED_MOTIVE'
  | 'INCOMPATIBLE_MOTIVE'
  | 'MOTIVE_QUANTITY_EXCEEDED'
  | 'UNOWNED_MAIN_EQUIP'
  | 'MAIN_EQUIP_QUANTITY_EXCEEDED'
  | 'UNOWNED_SUB_EQUIP'
  | 'DUPLICATE_SUB_SLOT'
  | 'SUB_EQUIP_QUANTITY_EXCEEDED'
  | 'UNOWNED_CATALYST'
  | 'DUPLICATE_CATALYST'
  | 'CATALYST_POWER_EXCEEDED'
  | 'CATALYST_MISSING_PREREQ'
  | 'MISSING_REQUIRED_SLOT';

export interface BoxInventoryValidationIssue {
  readonly code: BoxInventoryValidationCode;
  readonly characterId?: string;
  readonly itemId?: string | number;
  readonly slot?: LoadoutSlotCode;
  readonly detail: string;
}

export interface BoxInventoryValidationResult {
  readonly ok: boolean;
  readonly issues: readonly BoxInventoryValidationIssue[];
  readonly missingSlotsByChar: Readonly<Record<string, readonly LoadoutSlotCode[]>>;
  readonly totalMissingSlots: number;
}

export interface BoxValidationContext {
  readonly loadoutCatalog?: LoadoutRankingCatalog;
  readonly catalystCatalog?: CatalystOptimizerCatalog;
  readonly compatibleMotivesByChar?: Readonly<Record<string, readonly number[]>>;
}

export interface PlayerBoxProfile {
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly box: PlayerBoxData;
}

export interface GlobalInvestmentCaps {
  readonly charLevel?: number;
  readonly constellation?: number;
  readonly skillLevel?: number;
  readonly talentNodeCount?: number;
  readonly motiveLevel?: number;
  readonly motiveRefineLevel?: number;
  readonly motiveCount?: number;
  readonly suitRarity?: 3 | 4 | 5;
  readonly suitItemLevel?: number;
  readonly suitRefineLevel?: number;
  readonly mainRarity?: 3 | 4 | 5;
  readonly mainRefineLevel?: number;
  readonly enchantLevel?: number;
  readonly reactorMaxTeamPower?: number;
}

/**
 * Generates an "All Characters C0 + All Motives S1" Quick Box from the combat pack
 * (or catalog), respecting optional customizable global investment caps.
 */
export function createAllC0S1QuickBox(
  pack: LoadedCombatPack,
  loadoutCatalog: LoadoutRankingCatalog,
  catalystCatalog?: CatalystOptimizerCatalog,
  caps?: GlobalInvestmentCaps,
): PlayerBoxData {
  const charLv = Math.max(1, Math.min(80, Math.round(caps?.charLevel ?? 80)));
  const charBreak = clampBreakLevelForLevel(charLv, 6, 'character');
  const constLv = Math.max(0, Math.min(6, Math.round(caps?.constellation ?? 0)));
  const skLv = Math.max(1, Math.min(10, Math.round(caps?.skillLevel ?? 6)));
  const talentCount = Math.max(0, Math.min(12, Math.round(caps?.talentNodeCount ?? 12)));
  const motLv = Math.max(1, Math.min(80, Math.round(caps?.motiveLevel ?? charLv)));
  const motBreak = clampBreakLevelForLevel(motLv, 6, 'motive');
  const motRefine = Math.max(1, Math.min(5, Math.round(caps?.motiveRefineLevel ?? 1)));
  const motCount = Math.max(1, Math.min(8, Math.round(caps?.motiveCount ?? 1)));

  const characters: Record<string, OwnedCharacterEntry> = {};
  for (const cid of Object.keys(pack.chars).sort((a, b) => Number(a) - Number(b))) {
    characters[cid] = {
      characterId: cid,
      owned: true,
      level: charLv,
      breakLevel: charBreak,
      constellation: constLv,
      skillLevels: { basic: skLv, skill: skLv, ult: skLv, chain: skLv },
      passiveUnlocked: true,
      talentNodeCount: talentCount,
    };
  }

  const motives: Record<string, OwnedMotiveEntry> = {};
  for (const [midStr, mDef] of Object.entries(pack.core.motives)) {
    const mid = Number(midStr);
    if (!Number.isFinite(mid)) continue;
    motives[midStr] = {
      motiveId: mid,
      owned: true,
      count: motCount,
      level: motLv,
      breakLevel: Math.min(motBreak, mDef.maxBreakLevel ?? 7),
      refineLevel: Math.min(motRefine, mDef.maxRefineLevel ?? 5),
    };
  }

  const suitRarity = caps?.suitRarity ?? 5;
  const mainRarity = caps?.mainRarity ?? 5;
  const ownedSuitIds = loadoutCatalog.suits.map((s) => s.suitId);
  const ownedMainEquipIds = loadoutCatalog.mains
    .filter((m) => m.rarity === mainRarity)
    .map((m) => m.equipId);
  const preferredEnchantIds = loadoutCatalog.enchants.slice(0, 4).map((e) => e.enchantId);
  const ownedCatalystIds = catalystCatalog
    ? catalystCatalog.catalysts.map((c) => c.id)
    : Object.values(pack.core.reactor?.catalysts ?? {}).map((c) => c.id);

  return {
    schemaVersion: PLAYER_BOX_SCHEMA_VERSION,
    mode: 'quick',
    characters,
    motives,
    quickEquip: {
      ownedSuitIds,
      suitRarity,
      suitItemLevel: normalizeSuitItemLevel(caps?.suitItemLevel ?? 70),
      suitRefineLevel: Math.max(0, Math.min(5, Math.round(caps?.suitRefineLevel ?? 3))),
      ownedMainEquipIds,
      mainRarity,
      mainRefineLevel: Math.max(0, Math.min(5, Math.round(caps?.mainRefineLevel ?? 3))),
      enchantLevel: Math.max(0, Math.min(4, Math.round(caps?.enchantLevel ?? 2))),
      preferredEnchantIds,
    },
    ownedCatalystIds,
    reactorMaxTeamPower: caps?.reactorMaxTeamPower ?? DEFAULT_REACTOR_MAX_TEAM_POWER,
    exactMotives: [],
    exactSubGears: [],
    exactMainGears: [],
  };
}

/**
 * Lists missing mandatory equipment slots on a roster member in canonical order:
 * `M` (motive), `E` (epiphany/main), `S1`..`S4` (4 sub-equipment slots).
 */
export function missingLoadoutSlots(member: RosterLoadout): LoadoutSlotCode[] {
  const missing: LoadoutSlotCode[] = [];
  if (!member.motive) missing.push('M');
  if (!member.equipment?.main) missing.push('E');
  for (const n of [1, 2, 3, 4] as const) {
    if (!member.equipment?.subs?.some((piece) => piece.slot === n)) {
      missing.push(`S${n}` as LoadoutSlotCode);
    }
  }
  return missing;
}

function collectQuickCounts(
  ids: readonly number[] | undefined,
  countsMap: Readonly<Record<string, number>> | undefined,
  validIdSet: ReadonlySet<number> | null,
): Map<number, number> {
  const out = new Map<number, number>();
  if (!Array.isArray(ids) || ids.length === 0) return out;
  const occurrences = new Map<number, number>();
  for (const rawId of ids) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) continue;
    if (validIdSet && !validIdSet.has(id)) continue;
    occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
  }
  for (const [id, occ] of occurrences.entries()) {
    const explicit = countsMap?.[String(id)];
    const count =
      typeof explicit === 'number' && Number.isFinite(explicit)
        ? Math.max(0, Math.trunc(explicit))
        : occ;
    if (count > 0) out.set(id, count);
  }
  return out;
}

/**
 * Unified inventory materializer shared across Quick (C3a) and Exact (C3b) warehouses.
 * - Never falls back to unowned catalog items when lists are empty or missing.
 * - Distinguishes legacy omitted fields from player-cleared empty arrays.
 * - Quick mode expands items by owned quantity; Exact mode tracks every item by unique `instanceId`.
 */
export function buildAvailableBoxInventory(
  box: PlayerBoxData,
  loadoutCatalog?: LoadoutRankingCatalog,
  catalystCatalog?: CatalystOptimizerCatalog,
): BoxAvailableInventory {
  const legacyMissingFields: string[] = [...(box.legacyMissingFields ?? [])];
  const explicitlyClearedFields: string[] = [];
  const addLegacy = (field: string) => {
    if (!legacyMissingFields.includes(field)) legacyMissingFields.push(field);
  };
  const addCleared = (field: string) => {
    if (!explicitlyClearedFields.includes(field)) explicitlyClearedFields.push(field);
  };

  const qeRaw = box.quickEquip as unknown as Record<string, unknown> | undefined;
  if (!qeRaw || !Array.isArray(qeRaw.ownedSuitIds)) {
    addLegacy('quickEquip.ownedSuitIds');
  } else if (qeRaw.ownedSuitIds.length === 0 && !legacyMissingFields.includes('quickEquip.ownedSuitIds')) {
    addCleared('quickEquip.ownedSuitIds');
  }
  if (!qeRaw || !Array.isArray(qeRaw.ownedMainEquipIds)) {
    addLegacy('quickEquip.ownedMainEquipIds');
  } else if (
    qeRaw.ownedMainEquipIds.length === 0 &&
    !legacyMissingFields.includes('quickEquip.ownedMainEquipIds')
  ) {
    addCleared('quickEquip.ownedMainEquipIds');
  }
  if (!Array.isArray(box.ownedCatalystIds)) {
    addLegacy('ownedCatalystIds');
  } else if (box.ownedCatalystIds.length === 0 && !legacyMissingFields.includes('ownedCatalystIds')) {
    addCleared('ownedCatalystIds');
  }

  const ownedCharacterIds = Object.values(box.characters ?? {})
    .filter((c) => Boolean(c?.owned && c.characterId))
    .map((c) => c.characterId)
    .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));

  const validSuitSet = loadoutCatalog
    ? new Set(loadoutCatalog.suits.map((s) => s.suitId))
    : null;
  const mainInfoById = loadoutCatalog
    ? new Map(loadoutCatalog.mains.map((m) => [m.equipId, m]))
    : null;
  const validEnchantSet = loadoutCatalog
    ? new Set(loadoutCatalog.enchants.map((e) => e.enchantId))
    : null;
  const validCatSet = catalystCatalog
    ? new Set(catalystCatalog.catalysts.map((c) => c.id))
    : null;

  const catalystIds = Array.from(
    new Set(
      (Array.isArray(box.ownedCatalystIds) ? box.ownedCatalystIds : []).filter(
        (id) => Number.isInteger(id) && id > 0 && (!validCatSet || validCatSet.has(id)),
      ),
    ),
  ).sort((a, b) => a - b);

  const motives: InventoryMotiveItem[] = [];
  const mainGears: InventoryMainGearItem[] = [];
  const subGears: InventorySubGearItem[] = [];
  const duplicateInstanceIds: string[] = [];

  if (box.mode === 'exact') {
    const seenIds = new Set<string>();
    const trackId = (rawId: unknown): string | null => {
      if (typeof rawId !== 'string' || !rawId.trim()) return null;
      const id = rawId.trim();
      if (seenIds.has(id)) {
        if (!duplicateInstanceIds.includes(id)) duplicateInstanceIds.push(id);
        return null;
      }
      seenIds.add(id);
      return id;
    };

    for (const inst of Array.isArray(box.exactMotives) ? box.exactMotives : []) {
      const poolKey = trackId(inst?.instanceId);
      if (!poolKey || !Number.isInteger(inst.motiveId) || inst.motiveId <= 0) continue;
      motives.push({
        poolKey,
        motiveId: inst.motiveId,
        level: Math.max(1, Math.min(80, Math.trunc(inst.level))),
        breakLevel: Math.max(0, Math.trunc(inst.breakLevel)),
        refineLevel: Math.max(1, Math.min(5, Math.trunc(inst.refineLevel))),
        source: 'exact',
      });
    }

    for (const inst of Array.isArray(box.exactMainGears) ? box.exactMainGears : []) {
      const poolKey = trackId(inst?.instanceId);
      if (!poolKey || !Number.isInteger(inst.equipId) || inst.equipId <= 0) continue;
      if (mainInfoById && !mainInfoById.has(inst.equipId)) continue;
      const seenEnch = new Set<number>();
      const enchants: MainEquipmentEnchantSlot[] = [];
      for (const e of Array.isArray(inst.enchants) ? inst.enchants.slice(0, 4) : []) {
        if (!e || !Number.isInteger(e.enchantId) || e.enchantId <= 0 || seenEnch.has(e.enchantId)) continue;
        if (validEnchantSet && !validEnchantSet.has(e.enchantId)) continue;
        seenEnch.add(e.enchantId);
        enchants.push({ enchantId: e.enchantId, level: Math.max(0, Math.trunc(e.level)) });
      }
      const info = mainInfoById?.get(inst.equipId);
      const subCount = info?.subCount ?? (Array.isArray(inst.refineLevels) ? inst.refineLevels.length : 3);
      const refineLevels = Array.from({ length: subCount }, (_, i) =>
        Math.max(0, Math.min(5, Math.trunc(inst.refineLevels?.[i] ?? 0))),
      );
      mainGears.push({
        poolKey,
        equipId: inst.equipId,
        rarity: inst.rarity === 3 || inst.rarity === 4 || inst.rarity === 5 ? inst.rarity : 5,
        refineLevels,
        enchants,
        source: 'exact',
      });
    }

    for (const inst of Array.isArray(box.exactSubGears) ? box.exactSubGears : []) {
      const poolKey = trackId(inst?.instanceId);
      if (!poolKey || !Number.isInteger(inst.suitId) || inst.suitId <= 0) continue;
      if (inst.slot !== 1 && inst.slot !== 2 && inst.slot !== 3 && inst.slot !== 4) continue;
      if (validSuitSet && !validSuitSet.has(inst.suitId)) continue;
      subGears.push({
        poolKey,
        slot: inst.slot,
        suitId: inst.suitId,
        level: normalizeSuitItemLevel(inst.level),
        rarity: inst.rarity === 3 || inst.rarity === 4 || inst.rarity === 5 ? inst.rarity : 5,
        refineLevel: Math.max(0, Math.min(5, Math.trunc(inst.refineLevel))),
        ...(inst.subAttrOverride ? { subAttrOverride: { ...inst.subAttrOverride } } : {}),
        ...(inst.customSubStats
          ? { customSubStats: inst.customSubStats.map((cs: EquipmentCustomSubStat) => ({ ...cs })) }
          : {}),
        source: 'exact',
      });
    }
  } else {
    // Quick mode: strictly honor owned copy counts (zero catalog fallback)
    const motiveEntries = Object.values(box.motives ?? {})
      .filter((m) => m && m.owned && Number.isFinite(m.count) && m.count > 0)
      .sort((a, b) => a.motiveId - b.motiveId);
    for (const m of motiveEntries) {
      const cnt = Math.max(0, Math.trunc(m.count));
      for (let c = 1; c <= cnt; c++) {
        motives.push({
          poolKey: `qmot_${m.motiveId}_${c}`,
          motiveId: m.motiveId,
          level: Math.max(1, Math.min(80, Math.trunc(m.level))),
          breakLevel: Math.max(0, Math.trunc(m.breakLevel)),
          refineLevel: Math.max(1, Math.min(5, Math.trunc(m.refineLevel))),
          source: 'quick',
        });
      }
    }

    const qe = box.quickEquip;
    const enchants: MainEquipmentEnchantSlot[] = [];
    const seenEnch = new Set<number>();
    for (const rawEid of Array.isArray(qe?.preferredEnchantIds) ? qe.preferredEnchantIds : []) {
      const eid = Number(rawEid);
      if (!Number.isInteger(eid) || eid <= 0 || seenEnch.has(eid)) continue;
      if (validEnchantSet && !validEnchantSet.has(eid)) continue;
      seenEnch.add(eid);
      enchants.push({ enchantId: eid, level: Math.max(0, Math.min(4, Math.trunc(qe.enchantLevel ?? 0))) });
      if (enchants.length >= 4) break;
    }

    const mainCounts = collectQuickCounts(
      qe?.ownedMainEquipIds,
      qe?.ownedMainEquipCounts,
      mainInfoById ? new Set(mainInfoById.keys()) : null,
    );
    for (const [eqId, count] of mainCounts.entries()) {
      const info = mainInfoById?.get(eqId);
      const subCount = info?.subCount ?? 3;
      const rarity = (
        info?.rarity === 3 || info?.rarity === 4 || info?.rarity === 5
          ? info.rarity
          : qe.mainRarity === 3 || qe.mainRarity === 4 || qe.mainRarity === 5
            ? qe.mainRarity
            : 5
      ) as 3 | 4 | 5;
      const refineLevels = Array.from({ length: subCount }, () =>
        Math.max(0, Math.min(5, Math.trunc(qe.mainRefineLevel ?? 0))),
      );
      for (let c = 1; c <= count; c++) {
        mainGears.push({
          poolKey: `qmain_${eqId}_${c}`,
          equipId: eqId,
          rarity,
          refineLevels,
          enchants: enchants.map((e) => ({ ...e })),
          source: 'quick',
        });
      }
    }

    const suitCounts = collectQuickCounts(qe?.ownedSuitIds, qe?.ownedSuitCounts, validSuitSet);
    const suitItemLevel = normalizeSuitItemLevel(qe?.suitItemLevel);
    const suitRarity = (
      qe?.suitRarity === 3 || qe?.suitRarity === 4 || qe?.suitRarity === 5 ? qe.suitRarity : 5
    ) as 3 | 4 | 5;
    const suitRefineLevel = Math.max(0, Math.min(5, Math.trunc(qe?.suitRefineLevel ?? 0)));
    for (const [suitId, count] of suitCounts.entries()) {
      for (let c = 1; c <= count; c++) {
        for (const slot of [1, 2, 3, 4] as const) {
          subGears.push({
            poolKey: `qsub_${suitId}_s${slot}_${c}`,
            slot,
            suitId,
            level: suitItemLevel,
            rarity: suitRarity,
            refineLevel: suitRefineLevel,
            source: 'quick',
          });
        }
      }
    }
  }

  return {
    mode: box.mode,
    ownedCharacterIds,
    motives,
    mainGears,
    subGears,
    catalystIds,
    reactorMaxTeamPower:
      typeof box.reactorMaxTeamPower === 'number' && Number.isFinite(box.reactorMaxTeamPower)
        ? Math.max(0, Math.round(box.reactorMaxTeamPower))
        : DEFAULT_REACTOR_MAX_TEAM_POWER,
    duplicateInstanceIds,
    legacyMissingFields,
    explicitlyClearedFields,
  };
}

/**
 * Computes per-slot equipment availability and shortfall for `requiredMembers`
 * (e.g. 4 for single team, 8 for dual team). Optionally merges minimum observed
 * missing counts from candidate allocation attempts (e.g. motive compatibility limits).
 */
export function computeBoxEquipmentShortfall(
  inventory: BoxAvailableInventory,
  requiredMembers: number,
  opts?: {
    readonly compatibleMotiveCount?: number;
    readonly observedMinMissing?: Partial<Readonly<Record<LoadoutSlotCode, number>>>;
  },
): EquipmentShortfallSummary {
  const req = Math.max(0, Math.trunc(requiredMembers));
  const availM = opts?.compatibleMotiveCount ?? inventory.motives.length;
  const availE = inventory.mainGears.length;
  const availS1 = inventory.subGears.filter((g) => g.slot === 1).length;
  const availS2 = inventory.subGears.filter((g) => g.slot === 2).length;
  const availS3 = inventory.subGears.filter((g) => g.slot === 3).length;
  const availS4 = inventory.subGears.filter((g) => g.slot === 4).length;

  const availableBySlot: Record<LoadoutSlotCode, number> = {
    M: availM,
    E: availE,
    S1: availS1,
    S2: availS2,
    S3: availS3,
    S4: availS4,
  };
  const shortfallBySlot: Record<LoadoutSlotCode, number> = {
    M: Math.max(0, req - availM, opts?.observedMinMissing?.M ?? 0),
    E: Math.max(0, req - availE, opts?.observedMinMissing?.E ?? 0),
    S1: Math.max(0, req - availS1, opts?.observedMinMissing?.S1 ?? 0),
    S2: Math.max(0, req - availS2, opts?.observedMinMissing?.S2 ?? 0),
    S3: Math.max(0, req - availS3, opts?.observedMinMissing?.S3 ?? 0),
    S4: Math.max(0, req - availS4, opts?.observedMinMissing?.S4 ?? 0),
  };
  const totalShortfall =
    shortfallBySlot.M +
    shortfallBySlot.E +
    shortfallBySlot.S1 +
    shortfallBySlot.S2 +
    shortfallBySlot.S3 +
    shortfallBySlot.S4;

  return {
    requiredMembers: req,
    availableBySlot,
    shortfallBySlot,
    totalShortfall,
  };
}

function isLoadedPack(v: LoadedCombatPack | BoxValidationContext | undefined): v is LoadedCombatPack {
  return Boolean(v && 'manifest' in v && 'core' in v && 'chars' in v);
}

/**
 * Shared validator enforcing strict warehouse ownership, quantity/instance exclusivity,
 * catalyst uniqueness/power/prerequisites, and optional `requireFullEquipment` across
 * single-team or dual-team scenarios (used by coarse, refine, catalyst opt, idle replacement & pre-apply).
 */
function sameSubGear(g: ExactSubGearInstance | InventorySubGearItem, sub: SubEquipmentSlotLoadout): boolean {
  const a = g.subAttrOverride, b = sub.subAttrOverride;
  return g.slot === sub.slot && g.suitId === sub.suitId && g.rarity === sub.rarity &&
    g.level === normalizeSuitItemLevel(sub.level) && g.refineLevel === (sub.refineLevel ?? 0) &&
    a?.type === b?.type && a?.baseValue === b?.baseValue && a?.refineId === b?.refineId;
}

function sameMainGear(g: ExactMainGearInstance | InventoryMainGearItem,
  main: NonNullable<CharacterEquipmentLoadout['main']>): boolean {
  const levels = main.refineLevels ?? [];
  if (g.equipId !== main.equipId || g.enchants.length !== (main.enchants?.length ?? 0)) return false;
  for (let i = 0; i < Math.max(levels.length, g.refineLevels.length); i++)
    if ((levels[i] ?? 0) !== (g.refineLevels[i] ?? 0)) return false;
  return g.enchants.every((e, i) => e.enchantId === main.enchants?.[i]?.enchantId && e.level === main.enchants[i]?.level);
}

export function validateTeamsAgainstBoxInventory(
  teams: readonly {
    readonly scenario: CombatScenario;
    readonly assignedInstances?: {
      readonly motiveInstanceIds?: readonly string[];
      readonly mainGearInstanceIds?: readonly string[];
      readonly subGearInstanceIds?: readonly string[];
      readonly catalystIds?: readonly number[];
    };
  }[],
  box: PlayerBoxData,
  packOrContext?: LoadedCombatPack | BoxValidationContext,
  options?: {
    readonly requireFullEquipment?: boolean;
  },
): BoxInventoryValidationResult {
  const pack = isLoadedPack(packOrContext) ? packOrContext : undefined;
  const ctx: BoxValidationContext = isLoadedPack(packOrContext) ? {} : (packOrContext ?? {});
  const inv = buildAvailableBoxInventory(box, ctx.loadoutCatalog, ctx.catalystCatalog);
  const issues: BoxInventoryValidationIssue[] = [];
  const missingSlotsByChar: Record<string, readonly LoadoutSlotCode[]> = {};
  let totalMissingSlots = 0;

  for (const dupId of inv.duplicateInstanceIds) {
    issues.push({
      code: 'DUPLICATE_INSTANCE_ID',
      itemId: dupId,
      detail: `Duplicate exact instance ID in warehouse: ${dupId}`,
    });
  }

  const ownedCharSet = new Set(inv.ownedCharacterIds);
  const ownedCatSet = new Set(inv.catalystIds);
  const usedChars = new Set<string>();
  const usedMotiveKeys = new Set<string>();
  const usedMainKeys = new Set<string>();
  const usedSubKeys = new Set<string>();
  const usedCatalysts = new Set<number>();

  const slotCosts =
    ctx.catalystCatalog?.slotCosts ??
    pack?.core.reactor?.slotCosts ??
    DEFAULT_REACTOR_SLOT_COSTS;
  const prereqs =
    ctx.catalystCatalog?.prerequisites ??
    pack?.core.reactor?.prerequisites ??
    {};

  const compatMotivesFor = (cid: string): ReadonlySet<number> | null => {
    if (pack?.chars[cid]) return new Set(pack.chars[cid]!.motiveIds);
    const list = ctx.compatibleMotivesByChar?.[cid];
    return list ? new Set(list) : null;
  };

  for (const team of teams) {
    const sc = team.scenario;
    const assigned = team.assignedInstances;
    const preferredMotKeys = new Set(assigned?.motiveInstanceIds ?? []);
    const preferredMainKeys = new Set(assigned?.mainGearInstanceIds ?? []);
    // Solver reservations follow roster order and ascending slot within each member.
    // This distinguishes exact copies that differ only in their free-form stat pool.
    let subOffset = 0;

    for (const member of sc.roster) {
      const cid = member.characterId;
      if (!ownedCharSet.has(cid)) {
        issues.push({
          code: 'UNOWNED_CHARACTER',
          characterId: cid,
          detail: `Character ${cid} is not owned in player box`,
        });
      }
      if (usedChars.has(cid)) {
        issues.push({
          code: 'DUPLICATE_CHARACTER',
          characterId: cid,
          detail: `Character ${cid} is duplicated across roster/teams`,
        });
      } else {
        usedChars.add(cid);
      }

      // Motive ownership & exclusivity
      if (member.motive) {
        const mid = member.motive.motiveId;
        const compat = compatMotivesFor(cid);
        if (compat && !compat.has(mid)) {
          issues.push({
            code: 'INCOMPATIBLE_MOTIVE',
            characterId: cid,
            itemId: mid,
            slot: 'M',
            detail: `Motive ${mid} is incompatible with character ${cid}`,
          });
        }
        const candidates = inv.motives.filter(
          (m) =>
            m.motiveId === mid &&
            (!assigned?.motiveInstanceIds || preferredMotKeys.has(m.poolKey)) &&
            ((box.mode === 'quick' && !assigned?.motiveInstanceIds) ||
              (m.level === member.motive!.level &&
                m.breakLevel === member.motive!.breakLevel &&
                m.refineLevel === member.motive!.refineLevel)),
        );
        const unused = candidates.filter((m) => !usedMotiveKeys.has(m.poolKey));
        const chosen =
          unused.find((m) => preferredMotKeys.has(m.poolKey)) ?? unused[0];
        if (!chosen) {
          issues.push({
            code: candidates.length === 0 ? 'UNOWNED_MOTIVE' : 'MOTIVE_QUANTITY_EXCEEDED',
            characterId: cid,
            itemId: mid,
            slot: 'M',
            detail:
              candidates.length === 0
                ? `Motive ${mid} is not owned in player box`
                : `Motive ${mid} quantity exceeded across teams`,
          });
        } else {
          usedMotiveKeys.add(chosen.poolKey);
        }
      }

      // Main equipment (Epiphany) ownership & exclusivity
      if (member.equipment?.main) {
        const eqId = member.equipment.main.equipId;
        const candidates = inv.mainGears.filter(g => {
          if (assigned?.mainGearInstanceIds && !preferredMainKeys.has(g.poolKey)) return false;
          if (g.source === 'quick' && !assigned?.mainGearInstanceIds) return g.equipId === eqId;
          // Pack-only validation has no UI catalog to expand quick refinement slots.
          const count = pack?.core.equipment?.mains[String(g.equipId)]?.subs.length;
          const main = g.source === 'quick' && count !== undefined && !ctx.loadoutCatalog
            ? { ...g, refineLevels: Array.from({ length: count }, () => g.refineLevels[0] ?? 0) } : g;
          return sameMainGear(main, member.equipment!.main!);
        });
        const unused = candidates.filter((g) => !usedMainKeys.has(g.poolKey));
        const chosen =
          unused.find((g) => preferredMainKeys.has(g.poolKey)) ?? unused[0];
        if (!chosen) {
          issues.push({
            code: candidates.length === 0 ? 'UNOWNED_MAIN_EQUIP' : 'MAIN_EQUIP_QUANTITY_EXCEEDED',
            characterId: cid,
            itemId: eqId,
            slot: 'E',
            detail:
              candidates.length === 0
                ? `Epiphany ${eqId} is not owned in player box`
                : `Epiphany ${eqId} quantity exceeded across teams`,
          });
        } else {
          usedMainKeys.add(chosen.poolKey);
        }
      }

      // Sub equipment (S1..S4) ownership & exclusivity
      const seenSlots = new Set<number>();
      const custom: EquipmentCustomSubStat[] = [];
      for (const sub of [...(member.equipment?.subs ?? [])].sort((a,b) => a.slot - b.slot)) {
        if (seenSlots.has(sub.slot)) {
          issues.push({
            code: 'DUPLICATE_SUB_SLOT',
            characterId: cid,
            itemId: sub.suitId,
            slot: `S${sub.slot}` as LoadoutSlotCode,
            detail: `Duplicate sub-equipment slot S${sub.slot} on character ${cid}`,
          });
          continue;
        }
        seenSlots.add(sub.slot);
        const reserved = assigned?.subGearInstanceIds?.[subOffset++];
        const candidates = inv.subGears.filter(g =>
          assigned?.subGearInstanceIds ? g.poolKey === reserved && sameSubGear(g, sub)
            : g.source === 'quick' ? g.slot === sub.slot && g.suitId === sub.suitId : sameSubGear(g, sub),
        );
        const chosen = candidates.find(g => !usedSubKeys.has(g.poolKey));
        if (!chosen) {
          issues.push({
            code: candidates.length === 0 ? 'UNOWNED_SUB_EQUIP' : 'SUB_EQUIP_QUANTITY_EXCEEDED',
            characterId: cid,
            itemId: sub.suitId,
            slot: `S${sub.slot}` as LoadoutSlotCode,
            detail:
              candidates.length === 0
                ? `Suit ${sub.suitId} slot S${sub.slot} is not owned in player box`
                : `Suit ${sub.suitId} slot S${sub.slot} quantity exceeded across teams`,
          });
        } else {
          usedSubKeys.add(chosen.poolKey);
          custom.push(...(chosen.customSubStats ?? []));
        }
      }
      const applied = member.equipment?.customSubStats ?? [];
      if (assigned?.subGearInstanceIds && (custom.length !== applied.length ||
        custom.some((stat,i) => stat.type !== applied[i]?.type || stat.value !== applied[i]?.value))) {
        issues.push({ code: 'UNOWNED_SUB_EQUIP', characterId: cid,
          detail: 'Reserved sub-equipment stats changed since the recommendation' });
      }

      // Missing slots & optional strict full-equipment gate
      const missing = missingLoadoutSlots(member);
      if (missing.length > 0) {
        missingSlotsByChar[cid] = missing;
        totalMissingSlots += missing.length;
        if (options?.requireFullEquipment) {
          for (const sl of missing) {
            issues.push({
              code: 'MISSING_REQUIRED_SLOT',
              characterId: cid,
              slot: sl,
              detail: `Strict full equipment requires slot ${sl} on character ${cid}`,
            });
          }
        }
      }
    }

    // Reactor catalysts ownership, uniqueness, prerequisites & power budget
    if (sc.reactor?.enabled && sc.reactor.equippedByCharacter) {
      const rosterIds = sc.roster.map((m) => m.characterId);
      for (const cid of rosterIds) {
        const list = sc.reactor.equippedByCharacter[cid] ?? [];
        const charCats = new Set<number>();
        for (const catId of list) {
          if (!ownedCatSet.has(catId)) {
            issues.push({
              code: 'UNOWNED_CATALYST',
              characterId: cid,
              itemId: catId,
              detail: `Catalyst ${catId} is not owned in player box`,
            });
          }
          if (usedCatalysts.has(catId)) {
            issues.push({
              code: 'DUPLICATE_CATALYST',
              characterId: cid,
              itemId: catId,
              detail: `Catalyst ${catId} is duplicated across characters/teams`,
            });
          } else {
            usedCatalysts.add(catId);
          }
          charCats.add(catId);
        }
        for (const catId of list) {
          const req = prereqs[String(catId)];
          if (req !== undefined && !charCats.has(req)) {
            issues.push({
              code: 'CATALYST_MISSING_PREREQ',
              characterId: cid,
              itemId: catId,
              detail: `Catalyst ${catId} requires core catalyst ${req} on character ${cid}`,
            });
          }
        }
      }
      if (inv.reactorMaxTeamPower > 0) {
        const power = computeTeamReactorPower(
          sc.reactor.equippedByCharacter,
          rosterIds,
          slotCosts,
        ).totalPower;
        if (power > inv.reactorMaxTeamPower) {
          issues.push({
            code: 'CATALYST_POWER_EXCEEDED',
            detail: `Reactor power ${power} exceeds box cap ${inv.reactorMaxTeamPower}`,
          });
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    missingSlotsByChar,
    totalMissingSlots,
  };
}

export function validateScenarioAgainstBox(
  scenario: CombatScenario,
  box: PlayerBoxData,
  packOrContext?: LoadedCombatPack | BoxValidationContext,
  options?: {
    readonly requireFullEquipment?: boolean;
    readonly assignedInstances?: {
      readonly motiveInstanceIds?: readonly string[];
      readonly mainGearInstanceIds?: readonly string[];
      readonly subGearInstanceIds?: readonly string[];
      readonly catalystIds?: readonly number[];
    };
  },
): BoxInventoryValidationResult {
  return validateTeamsAgainstBoxInventory(
    [{ scenario, assignedInstances: options?.assignedInstances }],
    box,
    packOrContext,
    { requireFullEquipment: options?.requireFullEquipment },
  );
}

/**
 * Generates an Exact-mode warehouse populated with individual unique instances
 * derived strictly from the Quick box's owned inventory (zero catalog fallback).
 */
export function seedExactInstancesFromQuickBox(
  box: PlayerBoxData,
  loadoutCatalog: LoadoutRankingCatalog,
): PlayerBoxData {
  const inv = buildAvailableBoxInventory({ ...box, mode: 'quick' }, loadoutCatalog);

  const exactMotives: ExactMotiveInstance[] = inv.motives.map((m) => ({
    instanceId: m.poolKey.replace(/^qmot_/, 'mot_'),
    motiveId: m.motiveId,
    level: m.level,
    breakLevel: m.breakLevel,
    refineLevel: m.refineLevel,
  }));

  const exactSubGears: ExactSubGearInstance[] = inv.subGears.map((s) => ({
    instanceId: s.poolKey.replace(/^qsub_/, 'sub_'),
    slot: s.slot,
    suitId: s.suitId,
    level: s.level,
    rarity: s.rarity,
    refineLevel: s.refineLevel,
    ...(s.subAttrOverride ? { subAttrOverride: { ...s.subAttrOverride } } : {}),
    ...(s.customSubStats
      ? { customSubStats: s.customSubStats.map((cs) => ({ ...cs })) }
      : {}),
  }));

  const exactMainGears: ExactMainGearInstance[] = inv.mainGears.map((g) => ({
    instanceId: g.poolKey.replace(/^qmain_/, 'main_'),
    equipId: g.equipId,
    rarity: g.rarity,
    refineLevels: [...g.refineLevels],
    enchants: g.enchants.map((e) => ({ ...e })),
  }));

  return {
    ...box,
    mode: 'exact',
    exactMotives,
    exactSubGears,
    exactMainGears,
  };
}

/**
 * Seeds or merges a PlayerBoxData from an existing CombatScenario's roster, equipment & reactor.
 * Never invents items that are not equipped on `scenario.roster`.
 */
export function mergeScenarioIntoBox(
  baseBox: PlayerBoxData,
  scenario: CombatScenario,
): PlayerBoxData {
  const nextChars: Record<string, OwnedCharacterEntry> = { ...baseBox.characters };
  const nextMotives: Record<string, OwnedMotiveEntry> = { ...baseBox.motives };
  const catSet = new Set<number>(baseBox.ownedCatalystIds);

  const scenarioMotiveUse = new Map<number, number>();
  const scenarioMainUse = new Map<number, number>();
  const scenarioSuitUse = new Map<number, number>();

  for (const r of scenario.roster) {
    nextChars[r.characterId] = {
      characterId: r.characterId,
      owned: true,
      level: r.level,
      breakLevel: r.breakLevel ?? clampBreakLevelForLevel(r.level, 6, 'character'),
      constellation: r.constellation,
      skillLevels: {
        basic: r.skillLevels.basic ?? 6,
        skill: r.skillLevels.skill ?? 6,
        ult: r.skillLevels.ult ?? 6,
        chain: r.skillLevels.chain ?? 6,
      },
      passiveUnlocked: r.passiveUnlocked !== false,
      talentNodeCount: r.talentNodes?.length ?? 0,
    };
    if (r.motive) {
      const used = (scenarioMotiveUse.get(r.motive.motiveId) ?? 0) + 1;
      scenarioMotiveUse.set(r.motive.motiveId, used);
      const k = String(r.motive.motiveId);
      const prev = nextMotives[k];
      nextMotives[k] = {
        motiveId: r.motive.motiveId,
        owned: true,
        count: Math.max(prev?.owned ? prev.count : 0, used),
        level: Math.max(prev?.level ?? 1, r.motive.level),
        breakLevel: Math.max(prev?.breakLevel ?? 0, r.motive.breakLevel),
        refineLevel: Math.max(prev?.refineLevel ?? 1, r.motive.refineLevel),
      };
    }
    if (r.equipment?.main) {
      const eid = r.equipment.main.equipId;
      scenarioMainUse.set(eid, (scenarioMainUse.get(eid) ?? 0) + 1);
    }
    if (r.equipment?.subs && r.equipment.subs.length > 0) {
      const memberSuits = new Set<number>(r.equipment.subs.map((s) => s.suitId).filter((id) => id > 0));
      for (const sid of memberSuits) {
        scenarioSuitUse.set(sid, (scenarioSuitUse.get(sid) ?? 0) + 1);
      }
    }
  }
  if (scenario.reactor?.equippedByCharacter) {
    for (const list of Object.values(scenario.reactor.equippedByCharacter)) {
      for (const cid of list) catSet.add(cid);
    }
  }

  // Sync quickEquip IDs & counts strictly from items actually equipped on scenario.roster
  const nextOwnedSuitIds = [...baseBox.quickEquip.ownedSuitIds];
  const nextSuitCounts: Record<string, number> = { ...(baseBox.quickEquip.ownedSuitCounts ?? {}) };
  for (const [sid, needed] of scenarioSuitUse.entries()) {
    const existingCount = collectQuickCounts(nextOwnedSuitIds, nextSuitCounts, null).get(sid) ?? 0;
    if (!nextOwnedSuitIds.includes(sid)) nextOwnedSuitIds.push(sid);
    if (needed > Math.max(1, existingCount)) {
      nextSuitCounts[String(sid)] = needed;
    }
  }

  const nextOwnedMainIds = [...baseBox.quickEquip.ownedMainEquipIds];
  const nextMainCounts: Record<string, number> = {
    ...(baseBox.quickEquip.ownedMainEquipCounts ?? {}),
  };
  for (const [eid, needed] of scenarioMainUse.entries()) {
    const existingCount = collectQuickCounts(nextOwnedMainIds, nextMainCounts, null).get(eid) ?? 0;
    if (!nextOwnedMainIds.includes(eid)) nextOwnedMainIds.push(eid);
    if (needed > Math.max(1, existingCount)) {
      nextMainCounts[String(eid)] = needed;
    }
  }

  // In exact mode, also ensure unique exact instances cover items equipped on scenario.roster
  let nextExactMotives = baseBox.exactMotives;
  let nextExactMainGears = baseBox.exactMainGears;
  let nextExactSubGears = baseBox.exactSubGears;
  if (baseBox.mode === 'exact') {
    const usedIds = new Set<string>([
      ...baseBox.exactMotives.map((m) => m.instanceId),
      ...baseBox.exactMainGears.map((g) => g.instanceId),
      ...baseBox.exactSubGears.map((g) => g.instanceId),
    ]);
    const allocId = (prefix: string): string => {
      let n = 1;
      while (usedIds.has(`${prefix}_${n}`)) n += 1;
      const id = `${prefix}_${n}`;
      usedIds.add(id);
      return id;
    };

    const motArr = [...baseBox.exactMotives];
    const mainArr = [...baseBox.exactMainGears];
    const subArr = [...baseBox.exactSubGears];
    const matchedMot = new Set<string>();
    const matchedMain = new Set<string>();
    const matchedSub = new Set<string>();

    for (const r of scenario.roster) {
      if (r.motive) {
        const hit = motArr.find(
          (m) =>
            !matchedMot.has(m.instanceId) &&
            m.motiveId === r.motive!.motiveId &&
            m.level === r.motive!.level &&
            m.breakLevel === r.motive!.breakLevel &&
            m.refineLevel === r.motive!.refineLevel,
        );
        if (hit) {
          matchedMot.add(hit.instanceId);
        } else {
          const id = allocId(`sync_mot_${r.motive.motiveId}`);
          matchedMot.add(id);
          motArr.push({
            instanceId: id,
            motiveId: r.motive.motiveId,
            level: r.motive.level,
            breakLevel: r.motive.breakLevel,
            refineLevel: r.motive.refineLevel,
          });
        }
      }
      if (r.equipment?.main) {
        const m = r.equipment.main;
        const hit = mainArr.find(
          (g) => !matchedMain.has(g.instanceId) && sameMainGear(g, m),
        );
        if (hit) {
          matchedMain.add(hit.instanceId);
        } else {
          const id = allocId(`sync_main_${m.equipId}`);
          matchedMain.add(id);
          mainArr.push({
            instanceId: id,
            equipId: m.equipId,
            rarity: baseBox.quickEquip.mainRarity,
            refineLevels: [...(m.refineLevels ?? [0, 0, 0])],
            enchants: (m.enchants ?? []).slice(0, 4).map((e) => ({ ...e })),
          });
        }
      }
      for (const s of r.equipment?.subs ?? []) {
        const hit = subArr.find(
          (g) => !matchedSub.has(g.instanceId) && sameSubGear(g, s),
        );
        if (hit) {
          matchedSub.add(hit.instanceId);
        } else {
          const id = allocId(`sync_sub_${s.suitId}_s${s.slot}`);
          matchedSub.add(id);
          subArr.push({
            instanceId: id,
            slot: s.slot,
            suitId: s.suitId,
            level: normalizeSuitItemLevel(s.level),
            rarity: s.rarity === 3 || s.rarity === 4 || s.rarity === 5 ? s.rarity : 5,
            refineLevel: s.refineLevel ?? 0,
            ...(s.subAttrOverride ? { subAttrOverride: { ...s.subAttrOverride } } : {}),
          });
        }
      }
    }
    nextExactMotives = motArr;
    nextExactMainGears = mainArr;
    nextExactSubGears = subArr;
  }

  return {
    ...baseBox,
    characters: nextChars,
    motives: nextMotives,
    quickEquip: {
      ...baseBox.quickEquip,
      ownedSuitIds: nextOwnedSuitIds,
      ...(Object.keys(nextSuitCounts).length > 0 ? { ownedSuitCounts: nextSuitCounts } : {}),
      ownedMainEquipIds: nextOwnedMainIds,
      ...(Object.keys(nextMainCounts).length > 0 ? { ownedMainEquipCounts: nextMainCounts } : {}),
    },
    ownedCatalystIds: Array.from(catSet).sort((a, b) => a - b),
    reactorMaxTeamPower: scenario.reactor?.maxTeamPower ?? baseBox.reactorMaxTeamPower,
    exactMotives: nextExactMotives,
    exactMainGears: nextExactMainGears,
    exactSubGears: nextExactSubGears,
    legacyMissingFields: undefined,
  };
}

/**
 * Converts an OwnedCharacterEntry + assigned motive/equipment into a `RosterLoadout`.
 */
export function buildRosterLoadoutFromBoxEntry(
  entry: OwnedCharacterEntry,
  motive?: RosterLoadout['motive'],
  equipment?: CharacterEquipmentLoadout,
): RosterLoadout {
  const talentCount = Math.max(0, Math.min(12, Math.trunc(entry.talentNodeCount)));
  const talentNodes: number[] = [];
  for (let i = 0; i < talentCount; i++) {
    talentNodes.push(6 + i);
  }
  return {
    characterId: entry.characterId,
    level: entry.level,
    breakLevel: entry.breakLevel,
    constellation: entry.constellation,
    skillLevels: {
      basic: entry.skillLevels.basic,
      skill: entry.skillLevels.skill,
      ult: entry.skillLevels.ult,
      chain: entry.skillLevels.chain,
    },
    passiveUnlocked: entry.passiveUnlocked,
    ...(talentNodes.length > 0 ? { talentNodes } : {}),
    ...(motive ? { motive } : {}),
    ...(equipment ? { equipment } : {}),
  };
}

export function buildEquipmentFromExactInstances(
  mainInst: ExactMainGearInstance | undefined,
  subInsts: readonly ExactSubGearInstance[],
): CharacterEquipmentLoadout | undefined {
  const equipped = subInsts.filter((s, i) => subInsts.findIndex(other => other.slot === s.slot) === i).slice(0, 4);
  const subs: SubEquipmentSlotLoadout[] = equipped
    .sort((a, b) => a.slot - b.slot)
    .map((s) => ({
      slot: s.slot,
      suitId: s.suitId,
      level: s.level,
      rarity: s.rarity,
      refineLevel: s.refineLevel,
      ...(s.subAttrOverride ? { subAttrOverride: { ...s.subAttrOverride } } : {}),
    }));
  const customSubStats: EquipmentCustomSubStat[] = [];
  for (const s of equipped) {
    if (s.customSubStats) {
      for (const cs of s.customSubStats) customSubStats.push({ ...cs });
    }
  }
  if (!mainInst && subs.length === 0) return undefined;
  return {
    ...(mainInst
      ? {
          main: {
            equipId: mainInst.equipId,
            refineLevels: [...mainInst.refineLevels],
            enchants: mainInst.enchants.map((e) => ({ ...e })),
          },
        }
      : {}),
    ...(subs.length > 0 ? { subs } : {}),
    ...(customSubStats.length > 0 ? { customSubStats } : {}),
  };
}

// ── Strict JSON Import / Export Codec ────────────────────────────────────────

function hasUnsafeProtoKey(obj: unknown, depth = 0): boolean {
  if (depth > 12 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some((x) => hasUnsafeProtoKey(x, depth + 1));
  for (const k of Object.keys(obj as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
    if (hasUnsafeProtoKey((obj as Record<string, unknown>)[k], depth + 1)) return true;
  }
  return false;
}

export function serializePlayerBoxProfile(profile: PlayerBoxProfile): string {
  return JSON.stringify(profile, null, 2);
}

function parseCountMap(raw: unknown): Record<string, number> | null | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return null;
    out[k] = v;
  }
  return out;
}

export interface ParsePlayerBoxResult {
  readonly ok: boolean;
  readonly profile: PlayerBoxProfile | null;
  readonly error: string | null;
  /** Fields omitted in a legacy save (normalized to empty without fabricating catalog items). */
  readonly legacyMissingFields: readonly string[];
  /** Fields explicitly cleared (`[]`) by the player. */
  readonly explicitlyClearedFields: readonly string[];
}

export function parsePlayerBoxProfileJson(raw: string): ParsePlayerBoxResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      profile: null,
      error: err instanceof Error ? err.message : 'Invalid JSON',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      profile: null,
      error: 'Root must be a JSON object',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }
  if (hasUnsafeProtoKey(parsed)) {
    return {
      ok: false,
      profile: null,
      error: 'Forbidden prototype key detected',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }

  const obj = parsed as Record<string, unknown>;
  // Accept either a full PlayerBoxProfile or a bare PlayerBoxData
  const boxRaw = (obj.box && typeof obj.box === 'object' ? obj.box : obj) as Record<string, unknown>;
  if (
    !boxRaw.characters ||
    typeof boxRaw.characters !== 'object' ||
    Array.isArray(boxRaw.characters) ||
    !boxRaw.quickEquip ||
    typeof boxRaw.quickEquip !== 'object' ||
    Array.isArray(boxRaw.quickEquip)
  ) {
    return {
      ok: false,
      profile: null,
      error: 'Missing required player box fields (characters / quickEquip)',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }

  if ((boxRaw.schemaVersion !== undefined && boxRaw.schemaVersion !== PLAYER_BOX_SCHEMA_VERSION && boxRaw.schemaVersion !== 0) ||
      (boxRaw.mode !== undefined && boxRaw.mode !== 'exact' && boxRaw.mode !== 'quick') ||
      ['exactMotives', 'exactMainGears', 'exactSubGears'].some(k => boxRaw[k] !== undefined && !Array.isArray(boxRaw[k]))) {
    return { ok: false, profile: null, error: 'Invalid inventory version, mode or instance list',
      legacyMissingFields: [], explicitlyClearedFields: [] };
  }
  const mode: PlayerBoxMode = boxRaw.mode === 'exact' ? 'exact' : 'quick';
  const qeRaw = boxRaw.quickEquip as Record<string, unknown>;
  const clampR = (v: unknown): 3 | 4 | 5 => (v === 3 || v === 4 || v === 5 ? v : 5);

  const legacyMissingFields: string[] = [];
  const explicitlyClearedFields: string[] = [];

  if (boxRaw.schemaVersion === undefined) legacyMissingFields.push('schemaVersion');
  if (boxRaw.motives === undefined) legacyMissingFields.push('motives');

  const parseIdArray = (
    rawVal: unknown,
    fieldPath: string,
  ): { readonly ok: true; readonly values: number[] } | { readonly ok: false } => {
    if (rawVal === undefined) {
      legacyMissingFields.push(fieldPath);
      return { ok: true, values: [] };
    }
    if (!Array.isArray(rawVal)) return { ok: false };
    const values: number[] = [];
    for (const el of rawVal) {
      const n = Number(el);
      if (!Number.isInteger(n) || n <= 0) return { ok: false };
      values.push(n);
    }
    if (values.length === 0) explicitlyClearedFields.push(fieldPath);
    return { ok: true, values };
  };

  const parsedSuits = parseIdArray(qeRaw.ownedSuitIds, 'quickEquip.ownedSuitIds');
  const parsedMains = parseIdArray(qeRaw.ownedMainEquipIds, 'quickEquip.ownedMainEquipIds');
  const parsedEnchants = parseIdArray(qeRaw.preferredEnchantIds, 'quickEquip.preferredEnchantIds');
  const parsedCats = parseIdArray(boxRaw.ownedCatalystIds, 'ownedCatalystIds');
  const parsedSuitCounts = parseCountMap(qeRaw.ownedSuitCounts);
  const parsedMainCounts = parseCountMap(qeRaw.ownedMainEquipCounts);

  if (
    !parsedSuits.ok ||
    !parsedMains.ok ||
    !parsedEnchants.ok ||
    !parsedCats.ok ||
    parsedSuitCounts === null ||
    parsedMainCounts === null
  ) {
    return {
      ok: false,
      profile: null,
      error: 'Invalid equipment or catalyst ID/count list',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }

  const box: PlayerBoxData = {
    schemaVersion: PLAYER_BOX_SCHEMA_VERSION,
    mode,
    characters: boxRaw.characters as Readonly<Record<string, OwnedCharacterEntry>>,
    motives:
      boxRaw.motives && typeof boxRaw.motives === 'object' && !Array.isArray(boxRaw.motives)
        ? (boxRaw.motives as Readonly<Record<string, OwnedMotiveEntry>>)
        : {},
    quickEquip: {
      ownedSuitIds: parsedSuits.values,
      ...(parsedSuitCounts && Object.keys(parsedSuitCounts).length > 0
        ? { ownedSuitCounts: parsedSuitCounts }
        : {}),
      suitRarity: clampR(qeRaw.suitRarity),
      suitItemLevel: normalizeSuitItemLevel(qeRaw.suitItemLevel),
      suitRefineLevel:
        typeof qeRaw.suitRefineLevel === 'number' && Number.isFinite(qeRaw.suitRefineLevel)
          ? Math.max(0, Math.min(5, Math.trunc(qeRaw.suitRefineLevel)))
          : 3,
      ownedMainEquipIds: parsedMains.values,
      ...(parsedMainCounts && Object.keys(parsedMainCounts).length > 0
        ? { ownedMainEquipCounts: parsedMainCounts }
        : {}),
      mainRarity: clampR(qeRaw.mainRarity),
      mainRefineLevel:
        typeof qeRaw.mainRefineLevel === 'number' && Number.isFinite(qeRaw.mainRefineLevel)
          ? Math.max(0, Math.min(5, Math.trunc(qeRaw.mainRefineLevel)))
          : 3,
      enchantLevel:
        typeof qeRaw.enchantLevel === 'number' && Number.isFinite(qeRaw.enchantLevel)
          ? Math.max(0, Math.min(4, Math.trunc(qeRaw.enchantLevel)))
          : 2,
      preferredEnchantIds: parsedEnchants.values,
    },
    ownedCatalystIds: parsedCats.values,
    reactorMaxTeamPower:
      typeof boxRaw.reactorMaxTeamPower === 'number' && Number.isFinite(boxRaw.reactorMaxTeamPower)
        ? Math.max(0, Math.round(boxRaw.reactorMaxTeamPower))
        : DEFAULT_REACTOR_MAX_TEAM_POWER,
    exactMotives: Array.isArray(boxRaw.exactMotives)
      ? (boxRaw.exactMotives as ExactMotiveInstance[])
      : [],
    exactSubGears: Array.isArray(boxRaw.exactSubGears)
      ? (boxRaw.exactSubGears as ExactSubGearInstance[])
      : [],
    exactMainGears: Array.isArray(boxRaw.exactMainGears)
      ? (boxRaw.exactMainGears as ExactMainGearInstance[])
      : [],
    ...(legacyMissingFields.length > 0 ? { legacyMissingFields } : {}),
  };

  const ids = new Set<string>();
  for (const item of [...box.exactMotives, ...box.exactMainGears, ...box.exactSubGears]) {
    if (!item || typeof item.instanceId !== 'string' || !item.instanceId.trim() || ids.has(item.instanceId)) {
      return {
        ok: false,
        profile: null,
        error: 'Invalid or duplicate instance ID',
        legacyMissingFields: [],
        explicitlyClearedFields: [],
      };
    }
    ids.add(item.instanceId);
  }
  if (
    box.exactMainGears.some(
      (g) =>
        !Number.isSafeInteger(g.equipId) || g.equipId <= 0 || ![3, 4, 5].includes(g.rarity) ||
        !Array.isArray(g.refineLevels) || g.refineLevels.some(v => !Number.isInteger(v) || v < 0 || v > 5) ||
        !Array.isArray(g.enchants) ||
        g.enchants.length > 4 ||
        g.enchants.some((e) => !e || !Number.isInteger(e.enchantId) || e.enchantId <= 0 || !Number.isInteger(e.level) || e.level < 0) ||
        new Set(g.enchants.map((e) => e.enchantId)).size !== g.enchants.length,
    ) ||
    box.exactSubGears.some(
      (g) =>
        !Number.isSafeInteger(g.suitId) || g.suitId <= 0 || ![3, 4, 5].includes(g.rarity) ||
        !Number.isInteger(g.level) || g.level < 1 || !Number.isInteger(g.refineLevel) || g.refineLevel < 0 || g.refineLevel > 5 ||
        (g.customSubStats !== undefined && (!Array.isArray(g.customSubStats) ||
          g.customSubStats.some(s => !s || typeof s.type !== 'string' || !s.type.trim() || !Number.isFinite(s.value)))) ||
        ![1, 2, 3, 4].includes(g.slot) ||
        (g.subAttrOverride &&
          (!Number.isFinite(g.subAttrOverride.baseValue) || typeof g.subAttrOverride.type !== 'string' ||
           !g.subAttrOverride.type.trim() || (g.subAttrOverride.refineId !== undefined &&
             !Number.isSafeInteger(g.subAttrOverride.refineId)))),
    )
  ) {
    return {
      ok: false,
      profile: null,
      error: 'Invalid equipment slots or duplicate enchants',
      legacyMissingFields: [],
      explicitlyClearedFields: [],
    };
  }

  const profile: PlayerBoxProfile = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `box_${Date.now().toString(36)}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Box',
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
        ? obj.updatedAt.trim()
        : new Date().toISOString().slice(0, 16).replace('T', ' '),
    box,
  };

  return {
    ok: true,
    profile,
    error: null,
    legacyMissingFields,
    explicitlyClearedFields,
  };
}
