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
  readonly suitRarity: 3 | 4 | 5;
  readonly suitItemLevel: number;
  readonly suitRefineLevel: number;
  readonly ownedMainEquipIds: readonly number[];
  readonly mainRarity: 3 | 4 | 5;
  readonly mainRefineLevel: number;
  /** Unified enchant tier index (0..maxLevel-1). */
  readonly enchantLevel: number;
  readonly preferredEnchantIds: readonly number[];
}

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
 * Generates an Exact-mode warehouse populated with individual unique instances
 * derived from a Quick box (e.g. 1 unique motive instance per owned copy,
 * 2 full 4-slot sub-gear sets per owned suit up to 16 pieces, and 1 epiphany instance
 * per owned epiphany) — convenient for seeding C3b Exact editing or testing.
 */
export function seedExactInstancesFromQuickBox(
  box: PlayerBoxData,
  loadoutCatalog: LoadoutRankingCatalog,
): PlayerBoxData {
  const exactMotives: ExactMotiveInstance[] = [];
  for (const m of Object.values(box.motives)) {
    if (!m.owned || m.count <= 0) continue;
    for (let c = 0; c < m.count; c++) {
      exactMotives.push({
        instanceId: `mot_${m.motiveId}_${c + 1}`,
        motiveId: m.motiveId,
        level: m.level,
        breakLevel: m.breakLevel,
        refineLevel: m.refineLevel,
      });
    }
  }

  const exactSubGears: ExactSubGearInstance[] = [];
  const suitIds = box.quickEquip.ownedSuitIds.slice(0, 8);
  for (const suitId of suitIds) {
    for (const slot of [1, 2, 3, 4] as const) {
      exactSubGears.push({
        instanceId: `sub_${suitId}_s${slot}_1`,
        slot,
        suitId,
        level: box.quickEquip.suitItemLevel,
        rarity: box.quickEquip.suitRarity,
        refineLevel: box.quickEquip.suitRefineLevel,
      });
    }
  }

  const exactMainGears: ExactMainGearInstance[] = [];
  const enchants: MainEquipmentEnchantSlot[] = box.quickEquip.preferredEnchantIds
    .slice(0, 4)
    .map((enchantId) => ({
      enchantId,
      level: box.quickEquip.enchantLevel,
    }));
  const mainIds =
    box.quickEquip.ownedMainEquipIds.length > 0
      ? box.quickEquip.ownedMainEquipIds.slice(0, 12)
      : loadoutCatalog.mains.slice(0, 8).map((m) => m.equipId);
  for (const eqId of mainIds) {
    const info = loadoutCatalog.mains.find((m) => m.equipId === eqId);
    const subCount = info?.subCount ?? 3;
    exactMainGears.push({
      instanceId: `main_${eqId}_1`,
      equipId: eqId,
      rarity: (info?.rarity === 3 || info?.rarity === 4 || info?.rarity === 5
        ? info.rarity
        : box.quickEquip.mainRarity) as 3 | 4 | 5,
      refineLevels: Array.from({ length: subCount }, () => box.quickEquip.mainRefineLevel),
      enchants,
    });
  }

  return {
    ...box,
    mode: 'exact',
    exactMotives,
    exactSubGears,
    exactMainGears,
  };
}

/**
 * Seeds or merges a PlayerBoxData from an existing CombatScenario's roster & reactor.
 */
export function mergeScenarioIntoBox(
  baseBox: PlayerBoxData,
  scenario: CombatScenario,
): PlayerBoxData {
  const nextChars: Record<string, OwnedCharacterEntry> = { ...baseBox.characters };
  const nextMotives: Record<string, OwnedMotiveEntry> = { ...baseBox.motives };
  const catSet = new Set<number>(baseBox.ownedCatalystIds);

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
      const k = String(r.motive.motiveId);
      const prev = nextMotives[k];
      nextMotives[k] = {
        motiveId: r.motive.motiveId,
        owned: true,
        count: Math.max(prev?.count ?? 1, 1),
        level: Math.max(prev?.level ?? 1, r.motive.level),
        breakLevel: Math.max(prev?.breakLevel ?? 0, r.motive.breakLevel),
        refineLevel: Math.max(prev?.refineLevel ?? 1, r.motive.refineLevel),
      };
    }
  }
  if (scenario.reactor?.equippedByCharacter) {
    for (const list of Object.values(scenario.reactor.equippedByCharacter)) {
      for (const cid of list) catSet.add(cid);
    }
  }

  return {
    ...baseBox,
    characters: nextChars,
    motives: nextMotives,
    ownedCatalystIds: Array.from(catSet).sort((a, b) => a - b),
    reactorMaxTeamPower: scenario.reactor?.maxTeamPower ?? baseBox.reactorMaxTeamPower,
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
  const subs: SubEquipmentSlotLoadout[] = subInsts
    .slice(0, 4)
    .sort((a, b) => a.slot - b.slot)
    .map((s) => ({
      slot: s.slot,
      suitId: s.suitId,
      level: s.level,
      rarity: s.rarity,
      refineLevel: s.refineLevel,
    }));
  const customSubStats: EquipmentCustomSubStat[] = [];
  for (const s of subInsts) {
    if (s.customSubStats) {
      for (const cs of s.customSubStats) customSubStats.push(cs);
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

export function parsePlayerBoxProfileJson(raw: string): {
  readonly ok: boolean;
  readonly profile: PlayerBoxProfile | null;
  readonly error: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, profile: null, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, profile: null, error: 'Root must be a JSON object' };
  }
  if (hasUnsafeProtoKey(parsed)) {
    return { ok: false, profile: null, error: 'Forbidden prototype key detected' };
  }

  const obj = parsed as Record<string, unknown>;
  // Accept either a full PlayerBoxProfile or a bare PlayerBoxData
  const boxRaw = (obj.box && typeof obj.box === 'object' ? obj.box : obj) as Record<string, unknown>;
  if (
    !boxRaw.characters ||
    typeof boxRaw.characters !== 'object' ||
    Array.isArray(boxRaw.characters) ||
    !boxRaw.quickEquip ||
    typeof boxRaw.quickEquip !== 'object'
  ) {
    return { ok: false, profile: null, error: 'Missing required player box fields (characters / quickEquip)' };
  }

  const mode: PlayerBoxMode = boxRaw.mode === 'exact' ? 'exact' : 'quick';
  const qeRaw = boxRaw.quickEquip as Record<string, unknown>;
  const clampR = (v: unknown): 3 | 4 | 5 => (v === 3 || v === 4 || v === 5 ? v : 5);

  const box: PlayerBoxData = {
    schemaVersion: PLAYER_BOX_SCHEMA_VERSION,
    mode,
    characters: boxRaw.characters as Readonly<Record<string, OwnedCharacterEntry>>,
    motives:
      boxRaw.motives && typeof boxRaw.motives === 'object' && !Array.isArray(boxRaw.motives)
        ? (boxRaw.motives as Readonly<Record<string, OwnedMotiveEntry>>)
        : {},
    quickEquip: {
      ownedSuitIds: Array.isArray(qeRaw.ownedSuitIds) ? qeRaw.ownedSuitIds.map(Number) : [],
      suitRarity: clampR(qeRaw.suitRarity),
      suitItemLevel: normalizeSuitItemLevel(qeRaw.suitItemLevel),
      suitRefineLevel: typeof qeRaw.suitRefineLevel === 'number' ? Math.max(0, Math.min(5, qeRaw.suitRefineLevel)) : 3,
      ownedMainEquipIds: Array.isArray(qeRaw.ownedMainEquipIds) ? qeRaw.ownedMainEquipIds.map(Number) : [],
      mainRarity: clampR(qeRaw.mainRarity),
      mainRefineLevel: typeof qeRaw.mainRefineLevel === 'number' ? Math.max(0, Math.min(5, qeRaw.mainRefineLevel)) : 3,
      enchantLevel: typeof qeRaw.enchantLevel === 'number' ? Math.max(0, Math.min(4, qeRaw.enchantLevel)) : 2,
      preferredEnchantIds: Array.isArray(qeRaw.preferredEnchantIds) ? qeRaw.preferredEnchantIds.map(Number) : [],
    },
    ownedCatalystIds: Array.isArray(boxRaw.ownedCatalystIds) ? boxRaw.ownedCatalystIds.map(Number) : [],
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
  };

  const profile: PlayerBoxProfile = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `box_${Date.now().toString(36)}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Box',
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
        ? obj.updatedAt.trim()
        : new Date().toISOString().slice(0, 16).replace('T', ' '),
    box,
  };

  return { ok: true, profile, error: null };
}
