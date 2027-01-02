/**
 * Battle attribute dependency graph (int53 x 10000 fixed-point + Clamp Back-Prop +
 * anti-feedback isolated conversion pools + 3-layer snapshot read priority).
 *
 * Verified against Release 1.0 binary (sub_9A26224) and TheoryCrafting v4.0:
 *   V_combat = trunc0(B * (10000 + P_out + P_in + P_iso) / 10000) + A_out + A_in + A_iso + A_direct
 *   V_query  = trunc0(B * (10000 + P_out + P_in) / 10000) + A_out + A_in + A_direct  (for MAXHP/ATK/DEF)
 * Read priority: tempHitOverride > snapshot > liveGraph.
 */

import {
  FIXED_MAX,
  FIXED_MIN,
  FIXED_SCALE,
  applyAdditivePoolWithBackProp,
  clampFixed10000,
  displayPanelFloor,
  mulDiv10000Trunc,
  roundToFixed10000,
} from './math.ts';

export const CORE_SCALED_ATTRS: ReadonlySet<string> = new Set([
  'MAXHP',
  'ATK',
  'DEF',
]);

export interface AttributePoolState {
  baseFixed: number;
  pctOutBp: number;
  pctInBp: number;
  pctIsoBp: number;
  addOutFixed: number;
  addInFixed: number;
  addIsoFixed: number;
  addDirectFixed: number;
  minFixed: number;
  maxFixed: number;
  locked: boolean;
  lockedValueFixed: number | null;
}

export interface ConversionRule {
  readonly id: string;
  readonly sourceAttr: string;
  readonly targetAttr: string;
  /** Conversion ratio in basis points (e.g. 1500 = 15% of source -> target). */
  readonly ratioBp: number;
  readonly targetPool: 'addIso' | 'pctIso';
}

export type StatSnapshot = Readonly<Record<string, number>>;

export interface PanelProvenanceEntry {
  readonly attr: string;
  readonly rawFixed: number;
  readonly rawFloat: number;
  readonly displayFloor: number;
  readonly baseFloat: number;
  readonly totalPctBp: number;
  readonly totalAddFloat: number;
}

export type PanelSourceKind =
  | 'char_base'
  | 'motive_base'
  | 'motive_sub'
  | 'main_equip_main'
  | 'main_equip_sub'
  | 'main_equip_affix'
  | 'enchant'
  | 'sub_equip_main'
  | 'sub_equip_sub'
  | 'custom_substat'
  | 'talent'
  | 'constellation'
  | 'extra'
  | 'stage_env'
  | 'override';

export interface PanelSourceEntry {
  readonly kind: PanelSourceKind;
  readonly pool: 'base' | 'pct' | 'flat' | 'rate';
  /** Decimal float for core 'base'/'flat'; basis points (int) for 'pct'/'rate'. */
  readonly value: number;
  readonly refId?: string;
  readonly meta?: number;
}

export interface PanelAttributeBreakdown {
  readonly attr: string;
  readonly isCoreScaled: boolean;
  readonly rawFixed: number;
  readonly rawFloat: number;
  readonly displayFloor: number;
  readonly baseFloat: number;
  readonly totalPctBp: number;
  readonly totalFlatFloat: number;
  readonly sources: readonly PanelSourceEntry[];
}

export type PanelContributionRecorder = (
  attr: string,
  pool: 'base' | 'pct' | 'flat' | 'rate',
  value: number,
  kind: PanelSourceKind,
  refId?: string,
  meta?: number,
) => void;

export class AttributeGraph {
  private readonly pools: Map<string, AttributePoolState> = new Map();
  private readonly poolKeys: string[] = [];
  private readonly poolVals: AttributePoolState[] = [];
  private readonly conversions: ConversionRule[] = [];
  private readonly dirtyConversions: Set<string> = new Set();
  private conversionsDirty: boolean = false;
  private mutationVersion: number = 0;
  private cachedSnapshotVersion: number = -1;
  private cachedSnapshot: StatSnapshot | null = null;

  private ensurePool(attr: string): AttributePoolState {
    let pool = this.pools.get(attr);
    if (!pool) {
      pool = {
        baseFixed: 0,
        pctOutBp: 0,
        pctInBp: 0,
        pctIsoBp: 0,
        addOutFixed: 0,
        addInFixed: 0,
        addIsoFixed: 0,
        addDirectFixed: 0,
        minFixed: FIXED_MIN,
        maxFixed: FIXED_MAX,
        locked: false,
        lockedValueFixed: null,
      };
      this.pools.set(attr, pool);
      this.poolKeys.push(attr);
      this.poolVals.push(pool);
    }
    return pool;
  }

  configureBounds(attr: string, minFloat: number, maxFloat: number): void {
    const pool = this.ensurePool(attr);
    pool.minFixed = clampFixed10000(roundToFixed10000(minFloat));
    pool.maxFixed = clampFixed10000(roundToFixed10000(maxFloat));
    this.mutationVersion += 1;
  }

  setBaseFixed(attr: string, baseFixed: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.baseFixed = clampFixed10000(baseFixed);
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  addBaseFloat(attr: string, deltaFloat: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.baseFixed = clampFixed10000(pool.baseFixed + roundToFixed10000(deltaFloat));
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  private clampPercent(pool: AttributePoolState, key: 'pctOutBp' | 'pctInBp' | 'pctIsoBp'): void {
    if (pool.baseFixed <= 0) return;
    const scale = FIXED_SCALE + pool.pctOutBp + pool.pctInBp + pool.pctIsoBp;
    const adds = pool.addOutFixed + pool.addInFixed + pool.addIsoFixed + pool.addDirectFixed;
    const raw = mulDiv10000Trunc(pool.baseFixed, scale) + adds;
    const clamped = clampFixed10000(raw, pool.minFixed, pool.maxFixed);
    if (raw === clamped) return;
    const bound = (clamped - adds) * FIXED_SCALE / pool.baseFixed;
    pool[key] += (raw > clamped ? Math.floor(bound) : Math.ceil(bound)) - scale;
  }

  addPctOutBp(attr: string, deltaBp: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.pctOutBp = Math.trunc(pool.pctOutBp + deltaBp);
    this.clampPercent(pool, 'pctOutBp');
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  addPctInBp(attr: string, deltaBp: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.pctInBp = Math.trunc(pool.pctInBp + deltaBp);
    this.clampPercent(pool, 'pctInBp');
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  addPctIsoBp(attr: string, deltaBp: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.pctIsoBp = Math.trunc(pool.pctIsoBp + deltaBp);
    this.clampPercent(pool, 'pctIsoBp');
    this.mutationVersion += 1;
  }

  /**
   * Adds to additive pool with exact sub_9A26224 clamp back-propagation:
   * if resulting attribute exceeds [minFixed, maxFixed], excess is written back.
   */
  addFlatWithBackProp(
    attr: string,
    poolKind: 'out' | 'in' | 'iso' | 'direct',
    deltaFloat: number,
  ): number {
    const pool = this.ensurePool(attr);
    if (pool.locked) return this.getCombatFixed(attr);
    const deltaFixed = roundToFixed10000(deltaFloat);
    const scaledBase = mulDiv10000Trunc(
      pool.baseFixed,
      FIXED_SCALE + pool.pctOutBp + pool.pctInBp + pool.pctIsoBp,
    );

    const curPoolVal =
      poolKind === 'out'
        ? pool.addOutFixed
        : poolKind === 'in'
          ? pool.addInFixed
          : poolKind === 'iso'
            ? pool.addIsoFixed
            : pool.addDirectFixed;
    const otherAdds =
      pool.addOutFixed + pool.addInFixed + pool.addIsoFixed + pool.addDirectFixed - curPoolVal;

    const res = applyAdditivePoolWithBackProp(
      scaledBase + otherAdds,
      curPoolVal,
      deltaFixed,
      pool.minFixed,
      pool.maxFixed,
    );

    if (poolKind === 'out') pool.addOutFixed = res.updatedPoolFixed;
    else if (poolKind === 'in') pool.addInFixed = res.updatedPoolFixed;
    else if (poolKind === 'iso') pool.addIsoFixed = res.updatedPoolFixed;
    else pool.addDirectFixed = res.updatedPoolFixed;

    if (poolKind !== 'iso') {
      this.conversionsDirty = true;
    }
    this.mutationVersion += 1;
    return res.finalFixed;
  }

  /** Set a direct basis-point / rate attribute (e.g. ATK_CriticalChance=500 -> 5.00% = 500 fixed units if bp, or float). */
  setDirectRateBp(attr: string, bp: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.addDirectFixed = Math.trunc(bp);
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  addDirectRateBp(attr: string, deltaBp: number): void {
    const pool = this.ensurePool(attr);
    if (pool.locked) return;
    pool.addDirectFixed = Math.trunc(pool.addDirectFixed + deltaBp);
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  setLocked(attr: string, locked: boolean): void {
    const pool = this.ensurePool(attr);
    if (locked && !pool.locked) {
      pool.lockedValueFixed = this.getCombatFixed(attr);
      pool.locked = true;
      this.mutationVersion += 1;
    } else if (!locked) {
      pool.locked = false;
      pool.lockedValueFixed = null;
      this.mutationVersion += 1;
    }
  }

  /**
   * Register a stat conversion rule (e.g. 15% MAXHP -> isolated ATK).
   * Detects circular conversion graphs immediately and throws with the cycle chain.
   */
  addConversionRule(rule: ConversionRule): void {
    this.conversions.push(rule);
    this.assertAcyclicConversions();
    this.conversionsDirty = true;
    this.mutationVersion += 1;
  }

  private assertAcyclicConversions(): void {
    const adj = new Map<string, string[]>();
    for (const r of this.conversions) {
      const list = adj.get(r.sourceAttr) ?? [];
      list.push(r.targetAttr);
      adj.set(r.sourceAttr, list);
    }
    const color = new Map<string, 0 | 1 | 2>();
    const dfs = (node: string, trail: string[]): void => {
      const c = color.get(node) ?? 0;
      if (c === 2) return;
      if (c === 1) {
        const start = trail.indexOf(node);
        const cycle = [...trail.slice(start), node];
        throw new Error(`Circular stat conversion detected: ${cycle.join(' -> ')}`);
      }
      color.set(node, 1);
      for (const next of adj.get(node) ?? []) {
        dfs(next, [...trail, node]);
      }
      color.set(node, 2);
    };
    for (const node of adj.keys()) {
      if ((color.get(node) ?? 0) === 0) dfs(node, []);
    }
  }

  private recomputeConversionsIfNeeded(): void {
    if (!this.conversionsDirty || this.conversions.length === 0) return;
    this.conversionsDirty = false;
    this.dirtyConversions.clear();

    // Reset isolated pools owned by conversion rules before recomputing
    for (const r of this.conversions) {
      const tgt = this.ensurePool(r.targetAttr);
      if (r.targetPool === 'addIso') tgt.addIsoFixed = 0;
      else tgt.pctIsoBp = 0;
    }

    for (const r of this.conversions) {
      const srcQuery = this.getConversionQueryFixed(r.sourceAttr);
      const converted = mulDiv10000Trunc(srcQuery, r.ratioBp);
      const tgt = this.ensurePool(r.targetAttr);
      if (r.targetPool === 'addIso') {
        tgt.addIsoFixed = clampFixed10000(tgt.addIsoFixed + converted);
      } else {
        tgt.pctIsoBp = Math.trunc(tgt.pctIsoBp + converted);
      }
      this.dirtyConversions.add(r.targetAttr);
    }
  }

  /**
   * Non-isolated query used as input by conversion rules (prevents infinite feedback loops).
   * Core stats (MAXHP/ATK/DEF) exclude pctIsoBp and addIsoFixed; direct rate stats include full value.
   */
  getConversionQueryFixed(attr: string): number {
    const pool = this.pools.get(attr);
    if (!pool) return 0;
    if (pool.locked && pool.lockedValueFixed !== null) return pool.lockedValueFixed;
    if (CORE_SCALED_ATTRS.has(attr)) {
      const scaled = mulDiv10000Trunc(
        pool.baseFixed,
        FIXED_SCALE + pool.pctOutBp + pool.pctInBp,
      );
      return clampFixed10000(
        scaled + pool.addOutFixed + pool.addInFixed + pool.addDirectFixed,
        pool.minFixed,
        pool.maxFixed,
      );
    }
    return this.getCombatFixedRaw(pool);
  }

  private getCombatFixedRaw(pool: AttributePoolState): number {
    if (pool.locked && pool.lockedValueFixed !== null) return pool.lockedValueFixed;
    const scaled = mulDiv10000Trunc(
      pool.baseFixed,
      FIXED_SCALE + pool.pctOutBp + pool.pctInBp + pool.pctIsoBp,
    );
    return clampFixed10000(
      scaled + pool.addOutFixed + pool.addInFixed + pool.addIsoFixed + pool.addDirectFixed,
      pool.minFixed,
      pool.maxFixed,
    );
  }

  getMutationVersion(): number {
    return this.mutationVersion;
  }

  /** Live combat attribute value at scale 10,000 (includes isolated conversion pools). */
  getCombatFixed(attr: string): number {
    this.recomputeConversionsIfNeeded();
    const pool = this.pools.get(attr);
    if (!pool) return 0;
    return this.getCombatFixedRaw(pool);
  }

  /** Live combat attribute value as decimal float (for core scaled stats like ATK/MAXHP/DEF). */
  getCombatFloat(attr: string): number {
    return this.getCombatFixed(attr) / FIXED_SCALE;
  }

  /** Live basis-point rate value (e.g. 500 = 5.00% crit chance -> returns 0.05 as ratio or 500 as bp). */
  getRateBp(attr: string): number {
    this.recomputeConversionsIfNeeded();
    const pool = this.pools.get(attr);
    if (!pool) return 0;
    return this.getCombatFixedRaw(pool);
  }

  getRateRatio(attr: string): number {
    return this.getRateBp(attr) / FIXED_SCALE;
  }

  getDisplayPanelFloor(attr: string): number {
    return displayPanelFloor(this.getCombatFixed(attr));
  }

  captureSnapshot(): StatSnapshot {
    this.recomputeConversionsIfNeeded();
    if (this.cachedSnapshot !== null && this.cachedSnapshotVersion === this.mutationVersion) {
      return this.cachedSnapshot;
    }
    const snap: Record<string, number> = {};
    for (const [attr, pool] of this.pools.entries()) {
      snap[attr] = this.getCombatFixedRaw(pool);
    }
    this.cachedSnapshot = snap;
    this.cachedSnapshotVersion = this.mutationVersion;
    return snap;
  }

  getProvenance(attr: string): PanelProvenanceEntry {
    this.recomputeConversionsIfNeeded();
    const pool = this.ensurePool(attr);
    const rawFixed = this.getCombatFixedRaw(pool);
    return {
      attr,
      rawFixed,
      rawFloat: rawFixed / FIXED_SCALE,
      displayFloor: displayPanelFloor(rawFixed),
      baseFloat: pool.baseFixed / FIXED_SCALE,
      totalPctBp: pool.pctOutBp + pool.pctInBp + pool.pctIsoBp,
      totalAddFloat:
        (pool.addOutFixed + pool.addInFixed + pool.addIsoFixed + pool.addDirectFixed) / FIXED_SCALE,
    };
  }

  /** Fast deep copy for Monte Carlo iterations without re-parsing growth tables. */
  clone(): AttributeGraph {
    this.recomputeConversionsIfNeeded();
    const copy = new AttributeGraph();
    const keys = this.poolKeys;
    const vals = this.poolVals;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]!;
      const p = { ...vals[i]! };
      copy.pools.set(k, p);
      copy.poolKeys.push(k);
      copy.poolVals.push(p);
    }
    for (let i = 0; i < this.conversions.length; i++) {
      copy.conversions.push(this.conversions[i]!);
    }
    copy.conversionsDirty = false;
    return copy;
  }

  /** Zero-allocation in-place reset from a template AttributeGraph (for Monte Carlo reuse). */
  copyFrom(source: AttributeGraph): void {
    source.recomputeConversionsIfNeeded();
    const sKeys = source.poolKeys;
    const sVals = source.poolVals;
    const n = sKeys.length;
    const dKeys = this.poolKeys;
    const dVals = this.poolVals;
    const dLen = dKeys.length;
    if (dLen >= n) {
      let aligned = true;
      for (let i = 0; i < n; i++) {
        if (dKeys[i] !== sKeys[i]) {
          aligned = false;
          break;
        }
      }
      if (aligned) {
        for (let i = 0; i < n; i++) {
          const sp = sVals[i]!;
          const dp = dVals[i]!;
          dp.baseFixed = sp.baseFixed;
          dp.pctOutBp = sp.pctOutBp;
          dp.pctInBp = sp.pctInBp;
          dp.pctIsoBp = sp.pctIsoBp;
          dp.addOutFixed = sp.addOutFixed;
          dp.addInFixed = sp.addInFixed;
          dp.addIsoFixed = sp.addIsoFixed;
          dp.addDirectFixed = sp.addDirectFixed;
          dp.minFixed = sp.minFixed;
          dp.maxFixed = sp.maxFixed;
          dp.locked = sp.locked;
          dp.lockedValueFixed = sp.lockedValueFixed;
        }
        for (let i = n; i < dLen; i++) {
          const dp = dVals[i]!;
          dp.baseFixed = 0;
          dp.pctOutBp = 0;
          dp.pctInBp = 0;
          dp.pctIsoBp = 0;
          dp.addOutFixed = 0;
          dp.addInFixed = 0;
          dp.addIsoFixed = 0;
          dp.addDirectFixed = 0;
          dp.minFixed = FIXED_MIN;
          dp.maxFixed = FIXED_MAX;
          dp.locked = false;
          dp.lockedValueFixed = null;
        }
        this.conversions.length = 0;
        for (let i = 0; i < source.conversions.length; i++) {
          this.conversions.push(source.conversions[i]!);
        }
        this.conversionsDirty = false;
        this.mutationVersion += 1;
        this.cachedSnapshot = null;
        this.cachedSnapshotVersion = -1;
        return;
      }
    }
    this.pools.clear();
    this.poolKeys.length = 0;
    this.poolVals.length = 0;
    for (let i = 0; i < n; i++) {
      const k = sKeys[i]!;
      const p = { ...sVals[i]! };
      this.pools.set(k, p);
      this.poolKeys.push(k);
      this.poolVals.push(p);
    }
    this.conversions.length = 0;
    for (let i = 0; i < source.conversions.length; i++) {
      this.conversions.push(source.conversions[i]!);
    }
    this.conversionsDirty = false;
    this.mutationVersion += 1;
    this.cachedSnapshot = null;
    this.cachedSnapshotVersion = -1;
  }
}

/**
 * 3-layer combat read priority: tempHitOverride > snapshot > liveGraph.
 */
export function resolveStatFixed(
  attr: string,
  liveGraph: AttributeGraph,
  snapshot?: StatSnapshot | null,
  tempHitOverrides?: Readonly<Record<string, number>> | null,
): number {
  if (tempHitOverrides && attr in tempHitOverrides) {
    return tempHitOverrides[attr]!;
  }
  if (snapshot && attr in snapshot) {
    return snapshot[attr]!;
  }
  return liveGraph.getCombatFixed(attr);
}

export interface CharacterLevelGrowthRow {
  readonly breakLevel: number;
  readonly level: number;
  readonly scaleMaxHp: number;
  readonly scaleAtk: number;
  readonly scaleDef: number;
}

export interface MotiveLevelGrowthRow {
  readonly breakLevel: number;
  readonly level: number;
  readonly scaleMaxHp: number;
  readonly scaleAtk: number;
}

export interface CuratedMotiveDef {
  readonly id: number;
  readonly rarity: number;
  readonly maxBreakLevel: number;
  readonly maxRefineLevel?: number;
  readonly baseMaxHp: number;
  readonly baseAtk: number;
  readonly subAttrs: readonly { readonly type: string; readonly value: number }[];
  readonly refineScales: readonly number[];
  readonly affixByRefine?: Readonly<Record<string, readonly string[]>>;
}

export interface CoreEquipmentSuit {
  readonly id: number;
  readonly pieceCounts: readonly number[];
  readonly affixIds: readonly string[];
}

export interface CoreMainEquipmentDef {
  readonly id: number;
  readonly key?: string;
  readonly rare: number;
  readonly lv: number;
  readonly main: readonly [type: string, value: number];
  readonly subs: readonly (readonly [type: string, baseValue: number, refineId: number])[];
  readonly affixId?: string;
  readonly affixAttr?: readonly [type: string, value: number];
  readonly pools: readonly number[];
}

export type CoreSubEquipmentProfile = readonly [
  mainType: string,
  mainBaseValue: number,
  mainScaleId: number,
  subType: string,
  subBaseValue: number,
  subRefineId: number,
];

export interface CoreEnchantSkillBonus {
  readonly skillTypes: readonly number[];
  readonly baseLevel: number;
}

export interface CoreEnchantDef {
  readonly id: number;
  readonly rare: number;
  readonly attrs: readonly (readonly [type: string, value: number])[];
  readonly skillBonuses?: readonly CoreEnchantSkillBonus[];
  readonly factors: readonly number[];
}

export interface CoreEnchantPoolDef {
  readonly poolType: number;
  readonly enchantIds: readonly number[];
}

export interface CoreAutoWearEntry {
  readonly suitIds: readonly number[];
  readonly mainIds: readonly number[];
}

export interface CoreEquipmentPack {
  readonly refineTable: Readonly<Record<string, readonly number[]>>;
  readonly subMainScale: Readonly<
    Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>
  >;
  readonly suits: Readonly<Record<string, CoreEquipmentSuit>>;
  readonly mains: Readonly<Record<string, CoreMainEquipmentDef>>;
  readonly subProfiles: readonly CoreSubEquipmentProfile[];
  readonly subProfileByKey: Readonly<Record<string, number>>;
  readonly enchants: Readonly<Record<string, CoreEnchantDef>>;
  readonly enchantPools: Readonly<Record<string, CoreEnchantPoolDef>>;
  readonly autoWear: Readonly<Record<string, CoreAutoWearEntry>>;
}

export interface EnchantSlotLoadout {
  readonly enchantId: number;
  /** Upgrade level (0..4 for stat enchants, 0..2 for skill level enchants). */
  readonly level: number;
}

export interface MainEquipmentLoadout {
  readonly equipId: number;
  /** Per-sub-attribute refine levels (0..5, length up to 3). Defaults to [0,0,0]. */
  readonly refineLevels?: readonly number[];
  /** Up to 4 distinct enchant slots. */
  readonly enchants?: readonly EnchantSlotLoadout[];
}

export interface SubEquipmentSlotLoadout {
  /** Slot 1=Head, 2=Neck, 3=Secondary Weapon, 4=Accessory. */
  readonly slot: 1 | 2 | 3 | 4;
  readonly suitId: number;
  /** EquipmentLevel: 20 | 40 | 60 | 70. */
  readonly level: number;
  /** Rarity: 1..5. */
  readonly rarity: number;
  /** Sub-attribute refine level (0..5). Defaults to 0. */
  readonly refineLevel?: number;
  /** Optional custom override replacing this piece's sub-attribute. */
  readonly subAttrOverride?: {
    readonly type: string;
    readonly baseValue: number;
    readonly refineId?: number;
  };
}

export interface CustomSubStatEntry {
  readonly type: string;
  /** Raw config unit: flat for *_Add / BreakDEF, basis points (1000 = 10%) for *_Multi & rate attrs. */
  readonly value: number;
}

export interface CharacterEquipmentLoadout {
  readonly main?: MainEquipmentLoadout;
  readonly subs?: readonly SubEquipmentSlotLoadout[];
  /** Optional free-form extra sub-stat pool edits. */
  readonly customSubStats?: readonly CustomSubStatEntry[];
}

export interface ResolvedEquipmentResult {
  readonly activeSuitIds: readonly number[];
  readonly affixIds: readonly string[];
  readonly skillLevelBonuses: {
    readonly basic: number;
    readonly skill: number;
    readonly ult: number;
    readonly chain: number;
  };
}

const FLAT_ADD_CORE_MAP: Readonly<Record<string, 'ATK' | 'MAXHP' | 'DEF'>> = {
  ATK_Add: 'ATK',
  ATK_ADD: 'ATK',
  MAXHP_Add: 'MAXHP',
  MAXHP_ADD: 'MAXHP',
  DEF_Add: 'DEF',
  DEF_ADD: 'DEF',
};

const PCT_CORE_MAP: Readonly<Record<string, 'ATK' | 'MAXHP' | 'DEF'>> = {
  ATK_Multi: 'ATK',
  ATK_Add_Rate: 'ATK',
  MAXHP_Multi: 'MAXHP',
  MAXHP_Add_Rate: 'MAXHP',
  DEF_Multi: 'DEF',
  DEF_Add_Rate: 'DEF',
};

export interface NormalizedAttrModifier {
  readonly baseAttr: string;
  readonly kind: 'pctOut' | 'pctIn' | 'pctIso' | 'addOut' | 'addIn' | 'addIso' | 'rateBp';
}

/**
 * Normalizes buff / affix / equipment attribute names into canonical AttributeGraph pools.
 * Handles `_Temp` (isolated pool), core `*_Multi` / `*_Add_Rate` / `*_Add`, and non-core `*_Add`
 * suffixes (e.g. `ATK_CriticalDamage_Add`, `ATK_ThunderDamage_Add_Rate_Add`, `ATK_Multi_Temp`,
 * `ATK_CriticalChance_Add_Temp`, `Liquid_AbsorbRate_Add`).
 */
const NORM_ATTR_CACHE_IN = new Map<string, NormalizedAttrModifier>();
const NORM_ATTR_CACHE_OUT = new Map<string, NormalizedAttrModifier>();
const NORM_ATTR_CACHE_ISO = new Map<string, NormalizedAttrModifier>();

export function normalizeAttributeModifier(
  attr: string,
  defaultPool: 'out' | 'in' | 'iso' = 'in',
): NormalizedAttrModifier {
  const cache =
    defaultPool === 'in'
      ? NORM_ATTR_CACHE_IN
      : defaultPool === 'out'
        ? NORM_ATTR_CACHE_OUT
        : NORM_ATTR_CACHE_ISO;
  const cached = cache.get(attr);
  if (cached !== undefined) return cached;

  let isTemp = false;
  let core = attr;
  if (core.endsWith('_Temp')) {
    isTemp = true;
    core = core.slice(0, -5);
  }
  let res: NormalizedAttrModifier;
  const flatCore = FLAT_ADD_CORE_MAP[core];
  if (flatCore) {
    const kind =
      isTemp || defaultPool === 'iso'
        ? 'addIso'
        : defaultPool === 'out'
          ? 'addOut'
          : 'addIn';
    res = { baseAttr: flatCore, kind };
  } else {
    const pctCore = PCT_CORE_MAP[core];
    if (pctCore) {
      const kind =
        isTemp || defaultPool === 'iso'
          ? 'pctIso'
          : defaultPool === 'out'
            ? 'pctOut'
            : 'pctIn';
      res = { baseAttr: pctCore, kind };
    } else {
      if (core.endsWith('_Add') || core.endsWith('_ADD')) {
        core = core.slice(0, -4);
      }
      res = { baseAttr: core, kind: 'rateBp' };
    }
  }
  if (cache.size < 1024) {
    cache.set(attr, res);
  }
  return res;
}

/**
 * Valid breakthrough (ascension) tiers for a given Character level (1..80),
 * matching `core.characterLevelGrowth`.
 */
export function getValidCharBreakLevels(level: number): readonly number[] {
  const lv = Math.max(1, Math.min(80, Math.trunc(level)));
  if (lv < 20) return [0];
  if (lv === 20) return [0, 1];
  if (lv < 30) return [1];
  if (lv === 30) return [1, 2];
  if (lv < 40) return [2];
  if (lv === 40) return [2, 3];
  if (lv < 50) return [3];
  if (lv === 50) return [3, 4];
  if (lv < 60) return [4];
  if (lv === 60) return [4, 5];
  if (lv < 70) return [5];
  if (lv === 70) return [5, 6];
  return [6];
}

/**
 * Max base active skill level reachable at a given character breakthrough tier (0..6).
 * Matches talentskillcontenttable across all 21 characters (init 1 + upgrades requiring break 2..6).
 */
export function getMaxReachableSkillLevelForBreak(breakLevel: number): number {
  const b = Math.trunc(breakLevel);
  if (b <= 1) return 1;
  if (b === 2) return 3;
  if (b === 3) return 5;
  if (b === 4) return 7;
  if (b === 5) return 9;
  return 10;
}

/**
 * Valid breakthrough (ascension) tiers for a given Motive level (1..80),
 * intersected with the motive's own `maxBreakLevel` (e.g. 6 for deep motives 12042004 / 12044008).
 */
export function getValidMotiveBreakLevels(
  level: number,
  maxBreakLevel: number = 7,
): readonly number[] {
  const lv = Math.max(1, Math.min(80, Math.trunc(level)));
  const cap = Math.max(0, Math.min(7, Math.trunc(maxBreakLevel)));
  const base = lv === 80 ? [6, 7] : getValidCharBreakLevels(lv);
  const filtered = base.filter((b) => b <= cap);
  return filtered.length > 0 ? filtered : [Math.min(cap, base[0]!)];
}

/**
 * Valid refine tiers for a motive given its `maxRefineLevel` (1 for deep motives, 1..5 otherwise).
 */
export function getValidMotiveRefineLevels(maxRefineLevel: number = 5): readonly number[] {
  const cap = Math.max(1, Math.min(5, Math.trunc(maxRefineLevel)));
  const out: number[] = [];
  for (let i = 1; i <= cap; i++) out.push(i);
  return out;
}

/**
 * Clamps a breakthrough level to the closest valid tier for the target level (and optional maxBreakLevel).
 */
export function clampBreakLevelForLevel(
  level: number,
  breakLevel: number,
  kind: 'character' | 'motive',
  maxBreakLevel?: number,
): number {
  const valid =
    kind === 'motive'
      ? getValidMotiveBreakLevels(level, maxBreakLevel)
      : getValidCharBreakLevels(level);
  const cur = Math.trunc(breakLevel);
  if (valid.includes(cur)) return cur;
  const minB = valid[0]!;
  const maxB = valid[valid.length - 1]!;
  return cur < minB ? minB : maxB;
}

const ENEMY_FP_SCALE = 10_000n;
const ENEMY_FP_MIN = -21_474_836_480_000n;
const ENEMY_FP_MAX = 21_474_836_470_000n;

function clampEnemyFp(v: bigint): bigint {
  return v < ENEMY_FP_MIN ? ENEMY_FP_MIN : v > ENEMY_FP_MAX ? ENEMY_FP_MAX : v;
}

/**
 * Exact engine fixed-point enemy HP/ATK/DEF level growth (mirrors src/data/enemyStats.ts bit-for-bit).
 */
export function deriveEnemyGrowthStats(
  baseStats: Readonly<Record<string, number>>,
  growthTable: readonly (readonly [level: number, hpBp: number, atkBp: number, defBp: number])[] | undefined,
  level: number,
): { readonly hp: number; readonly atk: number; readonly def: number } | null {
  if (!growthTable || growthTable.length === 0) return null;
  const lv = Math.trunc(level);
  const row = growthTable.find((r) => r[0] === lv);
  if (!row) return null;
  const baseHp = baseStats['HP'];
  const baseAtk = baseStats['ATK'];
  const baseDef = baseStats['DEF'];
  if (
    typeof baseHp !== 'number' ||
    typeof baseAtk !== 'number' ||
    typeof baseDef !== 'number' ||
    !Number.isFinite(baseHp) ||
    !Number.isFinite(baseAtk) ||
    !Number.isFinite(baseDef)
  ) {
    return null;
  }
  const scaleOne = (base: number, bp: number): number => {
    const fp0 = BigInt(Math.round(base)) * ENEMY_FP_SCALE;
    const fp1 = clampEnemyFp((fp0 * BigInt(Math.round(bp))) / ENEMY_FP_SCALE);
    return Number(fp1) / 10_000;
  };
  return {
    hp: scaleOne(baseHp, row[1]),
    atk: scaleOne(baseAtk, row[2]),
    def: scaleOne(baseDef, row[3]),
  };
}

export function applyEquipmentStatToGraph(
  graph: AttributeGraph,
  attrType: string,
  value: number,
): void {
  if (!attrType || !Number.isFinite(value) || value === 0) return;
  const norm = normalizeAttributeModifier(attrType, 'out');
  if (norm.kind === 'addOut') {
    graph.addFlatWithBackProp(norm.baseAttr, 'out', value);
  } else if (norm.kind === 'addIso') {
    graph.addFlatWithBackProp(norm.baseAttr, 'iso', value);
  } else if (norm.kind === 'pctOut') {
    graph.addPctOutBp(norm.baseAttr, Math.trunc(value));
  } else if (norm.kind === 'pctIso') {
    graph.addPctIsoBp(norm.baseAttr, Math.trunc(value));
  } else {
    graph.addDirectRateBp(norm.baseAttr, Math.trunc(value));
  }
}

function applyEquipmentStatTracked(
  graph: AttributeGraph,
  attrType: string,
  value: number,
  record: PanelContributionRecorder | undefined,
  kind: PanelSourceKind,
  refId?: string,
  meta?: number,
): void {
  if (!attrType || !Number.isFinite(value) || value === 0) return;
  if (!record) {
    applyEquipmentStatToGraph(graph, attrType, value);
    return;
  }
  const norm = normalizeAttributeModifier(attrType, 'out');
  if (norm.kind === 'addOut') {
    graph.addFlatWithBackProp(norm.baseAttr, 'out', value);
    record(norm.baseAttr, 'flat', roundToFixed10000(value) / FIXED_SCALE, kind, refId, meta);
  } else if (norm.kind === 'addIso') {
    graph.addFlatWithBackProp(norm.baseAttr, 'iso', value);
    record(norm.baseAttr, 'flat', roundToFixed10000(value) / FIXED_SCALE, kind, refId, meta);
  } else if (norm.kind === 'pctOut') {
    const bp = Math.trunc(value);
    graph.addPctOutBp(norm.baseAttr, bp);
    if (bp !== 0) record(norm.baseAttr, 'pct', bp, kind, refId, meta);
  } else if (norm.kind === 'pctIso') {
    const bp = Math.trunc(value);
    graph.addPctIsoBp(norm.baseAttr, bp);
    if (bp !== 0) record(norm.baseAttr, 'pct', bp, kind, refId, meta);
  } else {
    const bp = Math.trunc(value);
    graph.addDirectRateBp(norm.baseAttr, bp);
    if (bp !== 0) record(norm.baseAttr, 'rate', bp, kind, refId, meta);
  }
}

function getRefineScale(
  eqPack: Pick<CoreEquipmentPack, 'refineTable'>,
  refineId: number,
  refineLevel: number,
): number {
  const curve = eqPack.refineTable[String(refineId)];
  if (!curve || curve.length === 0) return FIXED_SCALE;
  const idx = Math.max(0, Math.min(curve.length - 1, Math.trunc(refineLevel)));
  return curve[idx] ?? FIXED_SCALE;
}

function scaleEquipmentValue(attrType: string, baseValue: number, scaleBp: number): number {
  if (FLAT_ADD_CORE_MAP[attrType]) {
    // Preserve exact 4-decimal int53 precision (EquipmentData.lua: base * scale * 1e-4)
    return mulDiv10000Trunc(roundToFixed10000(baseValue), scaleBp) / FIXED_SCALE;
  }
  return mulDiv10000Trunc(Math.trunc(baseValue), scaleBp);
}

export type SubSlotTables = Pick<CoreEquipmentPack,
  'subProfileByKey' | 'subProfiles' | 'subMainScale' | 'refineTable'>;

export function resolveSubSlotStats(sub: SubEquipmentSlotLoadout, tables: SubSlotTables) {
  const index = tables.subProfileByKey[`${sub.suitId}:${sub.slot}:${sub.rarity}`];
  const profile = index === undefined ? undefined : tables.subProfiles[index];
  if (!profile) return undefined;
  const [mainType, base, scaleId, type, value, refineId] = profile;
  const scale = tables.subMainScale[String(scaleId)]?.[String(sub.rarity)]?.[String(sub.level)] ?? FIXED_SCALE;
  const subType = sub.subAttrOverride?.type ?? type;
  const refine = getRefineScale(tables, sub.subAttrOverride?.refineId ?? refineId, sub.refineLevel ?? 0);
  return {
    mainType, mainValue: scaleEquipmentValue(mainType, base, scale),
    subType, subValue: scaleEquipmentValue(subType, sub.subAttrOverride?.baseValue ?? value, refine),
  };
}

/**
 * Resolves a CharacterEquipmentLoadout against CoreEquipmentPack, optionally applying
 * all MainEquipment, SubEquipment, Refine, Enchant, and custom sub-stat contributions
 * directly to `graph` via exact int53 + mulDiv10000Trunc arithmetic.
 */
export function resolveEquipmentLoadout(
  equipment: CharacterEquipmentLoadout | undefined,
  eqPack: CoreEquipmentPack | undefined,
  graph?: AttributeGraph,
  record?: PanelContributionRecorder,
): ResolvedEquipmentResult {
  const activeSuitIds: number[] = [];
  const affixIds: string[] = [];
  const seenAffix = new Set<string>();
  const addAffix = (id: string | undefined): void => {
    if (!id || seenAffix.has(id)) return;
    seenAffix.add(id);
    affixIds.push(id);
  };
  let bonusBasic = 0;
  let bonusSkill = 0;
  let bonusUlt = 0;
  let bonusChain = 0;

  if (!equipment) {
    return {
      activeSuitIds,
      affixIds,
      skillLevelBonuses: { basic: 0, skill: 0, ult: 0, chain: 0 },
    };
  }

  // 1. MainEquipment (Slot 5: Epiphany)
  if (equipment.main && eqPack) {
    const mDef = eqPack.mains[String(equipment.main.equipId)];
    if (mDef) {
      const mRef = String(mDef.id);
      if (graph && mDef.main[0]) {
        applyEquipmentStatTracked(graph, mDef.main[0], mDef.main[1], record, 'main_equip_main', mRef);
      }
      const rLevels = equipment.main.refineLevels ?? [];
      for (let i = 0; i < mDef.subs.length; i++) {
        const [sType, sBase, sRefId] = mDef.subs[i]!;
        const rLv = rLevels[i] ?? 0;
        const scale = getRefineScale(eqPack, sRefId, rLv);
        const scaledVal = scaleEquipmentValue(sType, sBase, scale);
        if (graph) {
          applyEquipmentStatTracked(graph, sType, scaledVal, record, 'main_equip_sub', mRef, rLv);
        }
      }
      // Static AffixAttribute bonus (EquipmentData.lua L541-555)
      if (graph && mDef.affixAttr && mDef.affixAttr[0]) {
        applyEquipmentStatTracked(
          graph,
          mDef.affixAttr[0],
          mDef.affixAttr[1],
          record,
          'main_equip_affix',
          mRef,
        );
      }
      // Combat AffixID
      addAffix(mDef.affixId);

      // Enchants (up to 4 distinct EnchantIDs; EquipmentData.lua L517-539 uses floor(val * factor * 1e-4))
      const seenEnchants = new Set<number>();
      for (const slot of (equipment.main.enchants ?? []).slice(0, 4)) {
        if (!slot || slot.enchantId <= 0 || seenEnchants.has(slot.enchantId)) continue;
        seenEnchants.add(slot.enchantId);
        const eDef = eqPack.enchants[String(slot.enchantId)];
        if (!eDef) continue;
        const lvIdx = Math.max(0, Math.min(eDef.factors.length - 1, Math.trunc(slot.level)));
        const factor = eDef.factors[lvIdx] ?? FIXED_SCALE;
        if (graph) {
          for (const [eType, eVal] of eDef.attrs) {
            const effVal = Math.floor((eVal * factor) / FIXED_SCALE);
            applyEquipmentStatTracked(
              graph,
              eType,
              effVal,
              record,
              'enchant',
              String(slot.enchantId),
              lvIdx,
            );
          }
        }
        if (eDef.skillBonuses) {
          for (const sb of eDef.skillBonuses) {
            const lvAdd = Math.floor((sb.baseLevel * factor) / FIXED_SCALE);
            for (const st of sb.skillTypes) {
              if (st === 1) bonusBasic += lvAdd;
              else if (st === 2) bonusSkill += lvAdd;
              else if (st === 3) bonusUlt += lvAdd;
              else if (st === 4) bonusChain += lvAdd;
            }
          }
        }
      }
    }
  }

  // 2. SubEquipment (Slots 1..4) & 4-piece Suit detection
  const suitPieceCounts = new Map<number, number>();
  const usedSlots = new Set<number>();
  if (equipment.subs && eqPack) {
    for (const sub of equipment.subs) {
      if (sub.slot < 1 || sub.slot > 4 || usedSlots.has(sub.slot)) continue;
      usedSlots.add(sub.slot);
      if (sub.suitId > 0) {
        suitPieceCounts.set(sub.suitId, (suitPieceCounts.get(sub.suitId) ?? 0) + 1);
      }
      if (!graph) continue;
      const stats = resolveSubSlotStats(sub, eqPack);
      if (!stats) continue;
      const subRef = `${sub.suitId}:${sub.slot}`;
      applyEquipmentStatTracked(graph, stats.mainType, stats.mainValue, record, 'sub_equip_main', subRef, sub.level);
      applyEquipmentStatTracked(graph, stats.subType, stats.subValue, record, 'sub_equip_sub', subRef, sub.refineLevel ?? 0);
    }

    // Activate Suit bonuses (all 16 suits are 4-piece sets)
    for (const [suitId, count] of suitPieceCounts.entries()) {
      const suitDef = eqPack.suits[String(suitId)];
      if (!suitDef) continue;
      for (let i = 0; i < suitDef.pieceCounts.length; i++) {
        if (count >= suitDef.pieceCounts[i]!) {
          if (!activeSuitIds.includes(suitId)) activeSuitIds.push(suitId);
          const afx = suitDef.affixIds[i];
          if (afx) addAffix(afx);
        }
      }
    }
    activeSuitIds.sort((a, b) => a - b);
  }

  // 3. Free-form custom sub-stat pool
  if (graph && equipment.customSubStats) {
    for (const entry of equipment.customSubStats) {
      applyEquipmentStatTracked(graph, entry.type, entry.value, record, 'custom_substat', entry.type);
    }
  }

  return {
    activeSuitIds,
    affixIds,
    skillLevelBonuses: {
      basic: bonusBasic,
      skill: bonusSkill,
      ult: bonusUlt,
      chain: bonusChain,
    },
  };
}

/**
 * Generates an official one-click AutoWear equipment loadout for a character
 * using C_EquipmentAutoWearTable priority (top Suit 4-piece + top MainEquipment).
 */
export function buildAutoWearEquipment(
  characterId: string,
  eqPack: CoreEquipmentPack | undefined,
  opts?: {
    readonly suitRank?: number;
    readonly mainRank?: number;
    readonly subLevel?: number;
    readonly rarity?: number;
    readonly refineLevel?: number;
  },
): CharacterEquipmentLoadout | undefined {
  if (!eqPack) return undefined;
  const aw = eqPack.autoWear[characterId];
  if (!aw) return undefined;
  const suitId = aw.suitIds[opts?.suitRank ?? 0] ?? aw.suitIds[0];
  const mainId = aw.mainIds[opts?.mainRank ?? 0] ?? aw.mainIds[0];
  const subLevel = opts?.subLevel ?? 70;
  const rarity = opts?.rarity ?? 5;
  const refineLevel = opts?.refineLevel ?? 5;

  const subs: SubEquipmentSlotLoadout[] = suitId
    ? ([1, 2, 3, 4] as const).map((slot) => ({
        slot,
        suitId,
        level: subLevel,
        rarity,
        refineLevel,
      }))
    : [];

  const mainDef = mainId ? eqPack.mains[String(mainId)] : undefined;
  const main: MainEquipmentLoadout | undefined = mainDef
    ? {
        equipId: mainDef.id,
        refineLevels: mainDef.subs.map(() => refineLevel),
      }
    : undefined;

  return { main, subs };
}

export interface CharacterTalentAttrNodeDef {
  readonly nodeId: number;
  readonly unlockLevel: number;
  readonly parentIds?: readonly number[];
  readonly attr: string;
  readonly value: number;
  readonly isFlat?: boolean;
}

export interface CharacterConstellationAttrDef {
  readonly attr: string;
  readonly value: number;
  readonly isFlat?: boolean;
}

export interface CharacterConstellationTierDef {
  readonly tier: number;
  readonly attributes?: readonly CharacterConstellationAttrDef[];
  readonly affixIds?: readonly string[];
}

export type TalentNodeLockReason =
  | { readonly kind: 'level'; readonly requiredLevel: number; readonly currentLevel: number }
  | { readonly kind: 'parent_attr'; readonly parentNodeId: number }
  | { readonly kind: 'parent_passive'; readonly parentNodeId: number };

export interface TalentAttrBonusSummaryEntry {
  readonly attr: string;
  readonly totalValue: number;
  readonly isFlat: boolean;
  readonly count: number;
}

export interface ConstellationPermanentAttrEntry {
  readonly tier: number;
  readonly attr: string;
  readonly value: number;
  readonly isFlat: boolean;
}

/**
 * Computes unmet level / prerequisite reasons for a single attribute talent node.
 */
export function getTalentNodeLockReasons(
  node: CharacterTalentAttrNodeDef,
  allNodes: readonly CharacterTalentAttrNodeDef[],
  level: number,
  selectedIds: ReadonlySet<number>,
  opts?: { readonly passiveUnlocked?: boolean },
): TalentNodeLockReason[] {
  const reasons: TalentNodeLockReason[] = [];
  if (level < node.unlockLevel) {
    reasons.push({ kind: 'level', requiredLevel: node.unlockLevel, currentLevel: level });
  }
  const attrNodeIds = new Set(allNodes.map((n) => n.nodeId));
  for (const pid of node.parentIds ?? []) {
    if (attrNodeIds.has(pid)) {
      if (!selectedIds.has(pid)) {
        reasons.push({ kind: 'parent_attr', parentNodeId: pid });
      }
    } else if (opts?.passiveUnlocked === false) {
      reasons.push({ kind: 'parent_passive', parentNodeId: pid });
    }
  }
  return reasons;
}

/**
 * Returns all attribute talent node IDs currently unlockable at `level` (transitive over parents).
 */
export function getUnlockableTalentNodeIds(
  nodes: readonly CharacterTalentAttrNodeDef[],
  level: number,
  opts?: { readonly passiveUnlocked?: boolean },
): number[] {
  const unlocked = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (unlocked.has(node.nodeId)) continue;
      if (getTalentNodeLockReasons(node, nodes, level, unlocked, opts).length === 0) {
        unlocked.add(node.nodeId);
        changed = true;
      }
    }
  }
  return Array.from(unlocked).sort((a, b) => a - b);
}

/**
 * Previews and computes cascading talent node removals when unchecking a parent node,
 * lowering character level, or disabling passive prerequisite node 5.
 */
export function getCascadeRemovedTalentNodes(
  nodes: readonly CharacterTalentAttrNodeDef[],
  selectedIds: readonly number[],
  action:
    | { readonly kind: 'uncheck'; readonly nodeId: number; readonly level: number; readonly passiveUnlocked?: boolean }
    | { readonly kind: 'level'; readonly nextLevel: number; readonly passiveUnlocked?: boolean }
    | { readonly kind: 'passive'; readonly level: number; readonly passiveUnlocked: boolean },
): { readonly remaining: number[]; readonly removed: number[] } {
  const nodeById = new Map(nodes.map((n) => [n.nodeId, n]));
  const original = Array.from(new Set(selectedIds)).filter((id) => nodeById.has(id));
  const remaining = new Set<number>(original);
  const effLevel = action.kind === 'level' ? action.nextLevel : action.level;
  const effPassive = action.passiveUnlocked !== false;

  if (action.kind === 'uncheck') {
    remaining.delete(action.nodeId);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const nid of Array.from(remaining)) {
      const node = nodeById.get(nid)!;
      if (
        getTalentNodeLockReasons(node, nodes, effLevel, remaining, { passiveUnlocked: effPassive })
          .length > 0
      ) {
        remaining.delete(nid);
        changed = true;
      }
    }
  }

  const removed = original.filter((id) => !remaining.has(id)).sort((a, b) => a - b);
  return {
    remaining: Array.from(remaining).sort((a, b) => a - b),
    removed,
  };
}

/**
 * Aggregates selected attribute talent nodes by attribute key (for live UI summary only; never persisted).
 */
export function summarizeTalentAttrBonuses(
  nodes: readonly CharacterTalentAttrNodeDef[],
  selectedIds: readonly number[] | undefined,
): TalentAttrBonusSummaryEntry[] {
  if (!selectedIds || selectedIds.length === 0) return [];
  const selected = new Set(selectedIds);
  const byAttr = new Map<string, { totalValue: number; isFlat: boolean; count: number }>();
  for (const node of nodes) {
    if (!selected.has(node.nodeId)) continue;
    const prev = byAttr.get(node.attr);
    if (prev) {
      prev.totalValue += node.value;
      prev.count += 1;
    } else {
      byAttr.set(node.attr, {
        totalValue: node.value,
        isFlat: Boolean(node.isFlat),
        count: 1,
      });
    }
  }
  return Array.from(byAttr.entries()).map(([attr, rec]) => ({
    attr,
    totalValue: rec.totalValue,
    isFlat: rec.isFlat,
    count: rec.count,
  }));
}

/**
 * Collects all permanent static attributes unlocked up to `constellation` tier (additive across unlocked tiers).
 */
export function collectActiveConstellationPermanentAttrs(
  constellationTiers: readonly CharacterConstellationTierDef[] | undefined,
  constellation: number,
): ConstellationPermanentAttrEntry[] {
  if (!constellationTiers || constellation <= 0) return [];
  const out: ConstellationPermanentAttrEntry[] = [];
  for (const tierDef of constellationTiers) {
    if (tierDef.tier < 1 || tierDef.tier > constellation || !tierDef.attributes) continue;
    for (const a of tierDef.attributes) {
      out.push({
        tier: tierDef.tier,
        attr: a.attr,
        value: a.value,
        isFlat: Boolean(a.isFlat),
      });
    }
  }
  return out;
}

export interface BuildCharacterGraphInput {
  readonly bounds?: Readonly<Record<string, { min: number; max: number; isPermyriad: boolean }>>;
  readonly baseStats: Readonly<Record<string, number>>;
  readonly level: number;
  readonly breakLevel: number;
  readonly charGrowthTable: readonly CharacterLevelGrowthRow[];
  /** Attribute talent definitions from character shard + selected node IDs (nodes 6..17). */
  readonly talentAttrNodes?: readonly CharacterTalentAttrNodeDef[];
  readonly selectedTalentNodes?: readonly number[];
  /** Current constellation tier (0..6) + per-tier permanent attribute definitions from character shard. */
  readonly constellation?: number;
  readonly constellationTiers?: readonly CharacterConstellationTierDef[];
  readonly motive?: {
    readonly def: CuratedMotiveDef;
    readonly level: number;
    readonly breakLevel: number;
    readonly refineLevel: number;
    readonly motiveGrowthTable: readonly MotiveLevelGrowthRow[];
  };
  /** Full M3a equipment loadout (1 MainEquipment + 4 SubEquipment + Enchants + custom sub-stats). */
  readonly equipment?: CharacterEquipmentLoadout;
  readonly coreEquipment?: CoreEquipmentPack;
  /** Extra equipment / technique flat & pct bonuses (e.g. { ATK_Multi: 10200, ATK_ADD: 734.5 }). */
  readonly extraPctOutBp?: Readonly<Record<string, number>>;
  readonly extraFlatOut?: Readonly<Record<string, number>>;
  readonly extraRatesBp?: Readonly<Record<string, number>>;
  /** Optional stage/environment team-wide ATK% bonus in basis points (e.g. 2000 = +20% ATK). */
  readonly envTeamAtkPctBp?: number;
  /** Direct final panel overrides (e.g. { ATK: 1664.3586 }) for exact screenshot regression. */
  readonly panelOverrides?: Readonly<Record<string, number>>;
}

function findCharGrowth(
  table: readonly CharacterLevelGrowthRow[],
  level: number,
  breakLevel: number,
): CharacterLevelGrowthRow {
  const exact = table.find((r) => r.level === level && r.breakLevel === breakLevel);
  if (exact) return exact;
  // Fallback: highest breakLevel matching level
  const byLv = table.filter((r) => r.level === level);
  if (byLv.length > 0) return byLv[byLv.length - 1]!;
  return table[table.length - 1] ?? { breakLevel: 0, level: 1, scaleMaxHp: 1000, scaleAtk: 1000, scaleDef: 1000 };
}

function findMotiveGrowth(
  table: readonly MotiveLevelGrowthRow[],
  level: number,
  breakLevel: number,
): MotiveLevelGrowthRow {
  const exact = table.find((r) => r.level === level && r.breakLevel === breakLevel);
  if (exact) return exact;
  const byLv = table.filter((r) => r.level === level);
  if (byLv.length > 0) return byLv[byLv.length - 1]!;
  return table[table.length - 1] ?? { breakLevel: 0, level: 1, scaleMaxHp: 10000, scaleAtk: 10000 };
}

const DEFAULT_BREAKDOWN_ATTRS: readonly string[] = [
  'ATK',
  'MAXHP',
  'DEF',
  'ATK_CriticalChance',
  'ATK_CriticalDamage',
  'Liquid_AbsorbRate',
];

function buildCharacterAttributeGraphInternal(
  input: BuildCharacterGraphInput,
  record?: PanelContributionRecorder,
): AttributeGraph {
  const graph = new AttributeGraph();
  // DataEnumTypeConfig.Attr_Enum (attribute_parse_rules.json).
  for (const [name, id] of Object.entries({ MAXHP: 101, ATK: 102, DEF: 103, ATK_CriticalChance: 104, ATK_CriticalDamage: 105 })) {
    const bound = input.bounds?.[id];
    if (bound) {
      const unit = bound.isPermyriad ? FIXED_SCALE : 1;
      graph.configureBounds(name, bound.min / unit, bound.max / unit);
    }
  }
  const cg = findCharGrowth(input.charGrowthTable, input.level, input.breakLevel);

  // Character white stats: base * scale / 10000 (trunc toward zero)
  const charHpFixed = mulDiv10000Trunc(roundToFixed10000(input.baseStats['MAXHP'] ?? 0), cg.scaleMaxHp);
  const charAtkFixed = mulDiv10000Trunc(roundToFixed10000(input.baseStats['ATK'] ?? 0), cg.scaleAtk);
  const charDefFixed = mulDiv10000Trunc(roundToFixed10000(input.baseStats['DEF'] ?? 0), cg.scaleDef);

  let totalBaseHpFixed = charHpFixed;
  let totalBaseAtkFixed = charAtkFixed;
  const totalBaseDefFixed = charDefFixed;

  if (record) {
    if (charHpFixed !== 0) record('MAXHP', 'base', charHpFixed / FIXED_SCALE, 'char_base', undefined, input.level);
    if (charAtkFixed !== 0) record('ATK', 'base', charAtkFixed / FIXED_SCALE, 'char_base', undefined, input.level);
    if (charDefFixed !== 0) record('DEF', 'base', charDefFixed / FIXED_SCALE, 'char_base', undefined, input.level);
  }

  // Motive white stats + scaled sub-attribute
  if (input.motive) {
    const mg = findMotiveGrowth(
      input.motive.motiveGrowthTable,
      input.motive.level,
      input.motive.breakLevel,
    );
    const motHpFixed = mulDiv10000Trunc(
      roundToFixed10000(input.motive.def.baseMaxHp),
      mg.scaleMaxHp,
    );
    const motAtkFixed = mulDiv10000Trunc(
      roundToFixed10000(input.motive.def.baseAtk),
      mg.scaleAtk,
    );
    totalBaseHpFixed += motHpFixed;
    totalBaseAtkFixed += motAtkFixed;
    const motRef = String(input.motive.def.id);
    if (record) {
      if (motHpFixed !== 0) record('MAXHP', 'base', motHpFixed / FIXED_SCALE, 'motive_base', motRef, input.motive.level);
      if (motAtkFixed !== 0) record('ATK', 'base', motAtkFixed / FIXED_SCALE, 'motive_base', motRef, input.motive.level);
    }

    const refIdx = Math.max(
      0,
      Math.min(input.motive.def.refineScales.length - 1, input.motive.refineLevel - 1),
    );
    const refScaleBp = input.motive.def.refineScales[refIdx] ?? 10000;
    for (const sa of input.motive.def.subAttrs) {
      const scaledBp = mulDiv10000Trunc(sa.value, refScaleBp);
      if (sa.type === 'ATK_Multi') {
        graph.addPctOutBp('ATK', scaledBp);
        if (scaledBp !== 0) record?.('ATK', 'pct', scaledBp, 'motive_sub', motRef, input.motive.refineLevel);
      } else if (sa.type === 'MAXHP_Multi') {
        graph.addPctOutBp('MAXHP', scaledBp);
        if (scaledBp !== 0) record?.('MAXHP', 'pct', scaledBp, 'motive_sub', motRef, input.motive.refineLevel);
      } else if (sa.type === 'DEF_Multi') {
        graph.addPctOutBp('DEF', scaledBp);
        if (scaledBp !== 0) record?.('DEF', 'pct', scaledBp, 'motive_sub', motRef, input.motive.refineLevel);
      } else {
        graph.addDirectRateBp(sa.type, scaledBp);
        if (scaledBp !== 0) record?.(sa.type, 'rate', scaledBp, 'motive_sub', motRef, input.motive.refineLevel);
      }
    }
  }

  graph.setBaseFixed('MAXHP', totalBaseHpFixed);
  graph.setBaseFixed('ATK', totalBaseAtkFixed);
  graph.setBaseFixed('DEF', totalBaseDefFixed);

  // Non-scaled base rates (crit chance 500bp, crit dmg 5000bp, resonance crit 500bp / 5000bp, etc.)
  for (const [k, v] of Object.entries(input.baseStats)) {
    if (CORE_SCALED_ATTRS.has(k)) continue;
    const bp = Math.trunc(v);
    graph.addDirectRateBp(k, bp);
    if (bp !== 0) record?.(k, 'rate', bp, 'char_base');
  }

  // Attribute talent nodes (nodes 6..17: pctOut for ATK/MAXHP/DEF, direct rates, and flat Break Exploit points)
  if (input.talentAttrNodes && input.selectedTalentNodes && input.selectedTalentNodes.length > 0) {
    const selectedSet = new Set(input.selectedTalentNodes);
    for (const node of input.talentAttrNodes) {
      if (!selectedSet.has(node.nodeId)) continue;
      applyEquipmentStatTracked(graph, node.attr, node.value, record, 'talent', String(node.nodeId));
    }
  }

  // Permanent static constellation attributes (e.g. Rex C2/C6 Resonance PEN, Cynthia C2 Liquid Absorb / C4 Ult DMG)
  if (input.constellationTiers && input.constellation && input.constellation > 0) {
    for (const entry of collectActiveConstellationPermanentAttrs(
      input.constellationTiers,
      input.constellation,
    )) {
      applyEquipmentStatTracked(
        graph,
        entry.attr,
        entry.value,
        record,
        'constellation',
        String(entry.tier),
        entry.tier,
      );
    }
  }

  // Full M3a equipment contributions (1 MainEquipment + 4 SubEquipment + Enchants + custom sub-stats)
  if (input.equipment) {
    resolveEquipmentLoadout(input.equipment, input.coreEquipment, graph, record);
  }

  if (input.extraPctOutBp) {
    for (const [attr, bp] of Object.entries(input.extraPctOutBp)) {
      const tBp = Math.trunc(bp);
      graph.addPctOutBp(attr, tBp);
      if (tBp !== 0) record?.(attr, 'pct', tBp, 'extra');
    }
  }
  if (input.extraFlatOut) {
    for (const [attr, val] of Object.entries(input.extraFlatOut)) {
      graph.addFlatWithBackProp(attr, 'out', val);
      if (val !== 0) record?.(attr, 'flat', roundToFixed10000(val) / FIXED_SCALE, 'extra');
    }
  }
  if (input.extraRatesBp) {
    for (const [attr, bp] of Object.entries(input.extraRatesBp)) {
      const tBp = Math.trunc(bp);
      graph.addDirectRateBp(attr, tBp);
      if (tBp !== 0) record?.(attr, 'rate', tBp, 'extra');
    }
  }

  // Phase A2: Stage / environment team-wide ATK% bonus (out-of-combat ATK% pool)
  if (input.envTeamAtkPctBp && Number.isFinite(input.envTeamAtkPctBp)) {
    const envBp = Math.trunc(input.envTeamAtkPctBp);
    if (envBp !== 0) {
      graph.addPctOutBp('ATK', envBp);
      record?.('ATK', 'pct', envBp, 'stage_env');
    }
  }

  // Direct panel override (replaces final value cleanly for screenshot/golden regression)
  if (input.panelOverrides) {
    for (const [attr, val] of Object.entries(input.panelOverrides)) {
      if (CORE_SCALED_ATTRS.has(attr)) {
        const prevBaseFixed = record ? Math.round(graph.getProvenance(attr).baseFloat * FIXED_SCALE) : 0;
        const targetFixed = roundToFixed10000(val);
        graph.setBaseFixed(attr, targetFixed);
        if (record && targetFixed !== prevBaseFixed) {
          record(attr, 'base', (targetFixed - prevBaseFixed) / FIXED_SCALE, 'override');
        }
        const curFixed = graph.getCombatFixed(attr);
        if (curFixed !== targetFixed) {
          const deltaFloat = (targetFixed - curFixed) / FIXED_SCALE;
          graph.addFlatWithBackProp(attr, 'direct', deltaFloat);
          if (record) {
            record(attr, 'flat', roundToFixed10000(deltaFloat) / FIXED_SCALE, 'override');
          }
        }
      } else {
        const prevBp = record ? graph.getRateBp(attr) : 0;
        const nextBp = Math.trunc(val);
        graph.setDirectRateBp(attr, nextBp);
        if (record && nextBp !== prevBp) {
          record(attr, 'rate', nextBp - prevBp, 'override');
        }
      }
    }
  }

  return graph;
}

/**
 * Constructs a character's AttributeGraph from base growth + optional curated motive +
 * equipment bonuses + stage environment ATK% + optional direct panel overrides.
 * Zero breakdown allocations on the hot Monte Carlo path.
 */
export function buildCharacterAttributeGraph(input: BuildCharacterGraphInput): AttributeGraph {
  return buildCharacterAttributeGraphInternal(input, undefined);
}

/**
 * Trace-path variant returning both the AttributeGraph and per-attribute source provenance
 * breakdowns (for the Panel Provenance Inspector UI in Phase A3).
 */
export function buildCharacterAttributeGraphWithBreakdown(input: BuildCharacterGraphInput): {
  readonly graph: AttributeGraph;
  readonly breakdowns: Readonly<Record<string, PanelAttributeBreakdown>>;
} {
  const byAttr = new Map<string, PanelSourceEntry[]>();
  const record: PanelContributionRecorder = (attr, pool, value, kind, refId, meta) => {
    if (!Number.isFinite(value) || value === 0) return;
    let list = byAttr.get(attr);
    if (!list) {
      list = [];
      byAttr.set(attr, list);
    }
    list.push({
      kind,
      pool,
      value,
      ...(refId !== undefined ? { refId } : {}),
      ...(meta !== undefined ? { meta } : {}),
    });
  };

  const graph = buildCharacterAttributeGraphInternal(input, record);
  const allAttrs = new Set<string>(DEFAULT_BREAKDOWN_ATTRS);
  for (const attr of byAttr.keys()) allAttrs.add(attr);

  const breakdowns: Record<string, PanelAttributeBreakdown> = {};
  for (const attr of allAttrs) {
    const prov = graph.getProvenance(attr);
    const isCoreScaled = CORE_SCALED_ATTRS.has(attr);
    breakdowns[attr] = {
      attr,
      isCoreScaled,
      rawFixed: prov.rawFixed,
      rawFloat: prov.rawFloat,
      displayFloor: prov.displayFloor,
      baseFloat: prov.baseFloat,
      totalPctBp: prov.totalPctBp,
      totalFlatFloat: prov.totalAddFloat,
      sources: byAttr.get(attr) ?? [],
    };
  }

  return { graph, breakdowns };
}
