/**
 * Silver Palace Combat Simulator — Entity Catalog Adapters & Formatting Helpers (Phase B)
 *
 * Bridges build-time 12-locale `CombatSimEntityCatalog` to the pure TS engines
 * (`LoadoutRankingCatalog`, `CatalystOptimizerCatalog`) and shared UI formatters.
 */

import type {
  CatalystOptimizerCatalog,
  CharacterEquipmentLoadout,
  LoadoutRankMainInfo,
  LoadoutRankMotiveInfo,
  LoadoutRankingCatalog,
} from '../../combat/index.ts';
import type {
  CombatSimEntityCatalog,
  SimEnchantOption,
  SimMainEquipGroupOption,
} from '../../data/combatSimCatalog.ts';
import type { Locale } from '../../data/i18n.ts';
import { getCombatSimStrings, isZhLocale } from '../../data/combatSimStrings.ts';

export function loadoutCatalogFromEntityCatalog(
  catalog: CombatSimEntityCatalog,
  locale: Locale,
): LoadoutRankingCatalog {
  const motivesByChar: Record<string, LoadoutRankMotiveInfo[]> = {};
  for (const ch of catalog.characters) {
    motivesByChar[ch.characterId] = ch.motives.map((m) => ({
      motiveId: m.motiveId,
      rarity: m.rarity,
      maxBreakLevel: m.maxBreakLevel,
      maxRefineLevel: m.maxRefineLevel,
      label: m.names[locale],
    }));
  }

  const suits = catalog.equipment.suits.map((su) => ({
    suitId: su.suitId,
    pieceCounts: su.pieceCounts,
    label: su.names[locale],
  }));

  const mains: LoadoutRankMainInfo[] = [];
  for (const grp of catalog.equipment.mainGroups) {
    for (const [rKey, variant] of Object.entries(grp.variants)) {
      mains.push({
        equipId: variant.equipId,
        groupKey: grp.key,
        rarity: Number(rKey),
        subCount: variant.subCount,
        label: grp.names[locale],
      });
    }
  }

  const enchants = catalog.equipment.enchants.map((en) => ({
    enchantId: en.enchantId,
    rarity: en.rarity,
    maxLevel: en.maxLevel,
    label: formatEnchantOptionLabel(en, locale),
  }));

  const { subProfiles, subProfileByKey, refineTable, subMainScale } = catalog.equipment;
  const slotTables = subProfiles && subProfileByKey && refineTable && subMainScale
    ? { subProfiles, subProfileByKey, refineTable, subMainScale } : undefined;
  return { motivesByChar, suits, mains, enchants, slotTables };
}

export function catalystCatalogFromEntityCatalog(
  catalog: CombatSimEntityCatalog,
  locale: Locale,
): CatalystOptimizerCatalog {
  const rx = catalog.reactor;
  return {
    maxPerCharacter: rx.maxPerCharacter,
    slotCosts: rx.slotCosts,
    maxTeamPower: rx.maxTeamPower,
    prerequisites: rx.prerequisites,
    catalysts: rx.catalysts.map((c) => ({
      id: c.id,
      rarity: c.rarity,
      gemType: c.gemType,
      synergyGroup: c.synergyGroup,
      synergyRole: c.synergyRole,
      label: c.names[locale],
    })),
  };
}

export function formatStatValue(val: number, isFlat: boolean): string {
  if (isFlat) {
    const rounded = Math.round(val * 10) / 10;
    return `+${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
  }
  return `+${(val / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
}

export function scaleEquipPreview(baseValue: number, isFlat: boolean, scaleBp: number): number {
  if (isFlat) {
    return Math.trunc((Math.round(baseValue * 10_000) * scaleBp) / 10_000) / 10_000;
  }
  return Math.trunc((Math.trunc(baseValue) * scaleBp) / 10_000);
}

export function getRefineScaleBp(
  catalog: CombatSimEntityCatalog,
  refineId: number | undefined,
  refineLevel: number,
): number {
  const curve = catalog.equipment.refineTable?.[String(refineId ?? 0)];
  if (!curve || curve.length === 0) return 10_000;
  const clamped = Math.max(0, Math.min(curve.length - 1, Math.trunc(refineLevel)));
  return curve[clamped] ?? 10_000;
}

export function formatSubSlotStats(
  catalog: CombatSimEntityCatalog,
  locale: Locale,
  slot: number,
  suitId: number,
  level: number,
  rarity: number,
  refineLevel: number,
): string | null {
  const eqCatalog = catalog.equipment;
  const pIdx = eqCatalog.subProfileByKey?.[`${suitId}:${slot}:${rarity}`];
  if (pIdx === undefined) return null;
  const profile = eqCatalog.subProfiles?.[pIdx];
  if (!profile) return null;
  const [mType, mBase, mScaleId, sType, sBase, sRefId] = profile;
  const mMeta = eqCatalog.attrLabels?.[mType];
  const sMeta = eqCatalog.attrLabels?.[sType];
  const mFlat = mMeta?.isFlat ?? /_(Add|ADD)$/.test(mType);
  const sFlat = sMeta?.isFlat ?? /_(Add|ADD)$/.test(sType);
  const mScale =
    eqCatalog.subMainScale?.[String(mScaleId)]?.[String(rarity)]?.[String(level)] ?? 10_000;
  const sScale = getRefineScaleBp(catalog, sRefId, refineLevel);
  const mVal = scaleEquipPreview(mBase, mFlat, mScale);
  const sVal = scaleEquipPreview(sBase, sFlat, sScale);
  const zh = isZhLocale(locale);
  const mLabel = zh ? (mMeta?.zh ?? mType) : (mMeta?.en ?? mType);
  const sLabel = zh ? (sMeta?.zh ?? sType) : (sMeta?.en ?? sType);
  return `${mLabel} ${formatStatValue(mVal, mFlat)} · ${sLabel} ${formatStatValue(sVal, sFlat)}`;
}

export function formatEnchantEffectAtLevel(
  en: SimEnchantOption,
  levelIdx: number,
  loc: string,
): string {
  const idx = Math.max(0, Math.min(en.factors.length - 1, Math.trunc(levelIdx)));
  const factor = en.factors[idx] ?? 10_000;
  const parts: string[] = [];
  for (const a of en.attrs) {
    const effVal = Math.floor((a.baseValue * factor) / 10_000);
    const valStr = a.isFlat
      ? `+${effVal}`
      : `+${(effVal / 100).toFixed(2).replace(/\.00$/, '')}%`;
    parts.push(valStr);
  }
  for (const sb of en.skillBonuses) {
    const lvAdd = Math.floor((sb.baseLevel * factor) / 10_000);
    parts.push(`Lv+${lvAdd}`);
  }
  const tierLabel = getCombatSimStrings(loc as Locale).tierShortFmt.replace('{n}', String(idx + 1));
  if (parts.length === 0) {
    return tierLabel;
  }
  if (en.skillBonuses.length > 0 && en.attrs.length === 0) {
    return parts.join('/');
  }
  return `${tierLabel} (${parts.join(' ')})`;
}

export function formatEnchantOptionLabel(en: SimEnchantOption, loc: string): string {
  const zh = isZhLocale(loc);
  const parts: string[] = [];
  for (const a of en.attrs) {
    const name = zh ? a.nameZh : a.nameEn;
    const minVal = Math.floor((a.baseValue * (en.factors[0] ?? 10_000)) / 10_000);
    const maxVal = Math.floor(
      (a.baseValue * (en.factors[en.factors.length - 1] ?? 10_000)) / 10_000,
    );
    const fmt = (v: number) =>
      a.isFlat ? `+${v}` : `+${(v / 100).toFixed(2).replace(/\.00$/, '')}%`;
    parts.push(minVal === maxVal ? `${name} ${fmt(minVal)}` : `${name} ${fmt(minVal)}~${fmt(maxVal)}`);
  }
  for (const sb of en.skillBonuses) {
    const name = zh ? sb.nameZh : sb.nameEn;
    const minLv = Math.floor((sb.baseLevel * (en.factors[0] ?? 10_000)) / 10_000);
    const maxLv = Math.floor(
      (sb.baseLevel * (en.factors[en.factors.length - 1] ?? 10_000)) / 10_000,
    );
    parts.push(minLv === maxLv ? `${name} Lv+${minLv}` : `${name} Lv+${minLv}~+${maxLv}`);
  }
  return parts.join(' · ') || (zh ? en.labelZh : en.labelEn);
}

export function computeEquipSkillBonuses(
  eq: CharacterEquipmentLoadout | undefined,
  enchantById: ReadonlyMap<number, SimEnchantOption>,
  locale: string,
): {
  readonly basic: number;
  readonly skill: number;
  readonly ult: number;
  readonly chain: number;
  readonly sources: readonly string[];
} {
  const out = { basic: 0, skill: 0, ult: 0, chain: 0 };
  const sources: string[] = [];
  if (!eq?.main?.enchants?.length) return { ...out, sources };
  const seen = new Set<number>();
  const zh = isZhLocale(locale);
  for (const slot of eq.main.enchants.slice(0, 4)) {
    if (!slot || slot.enchantId <= 0 || seen.has(slot.enchantId)) continue;
    seen.add(slot.enchantId);
    const opt = enchantById.get(slot.enchantId);
    if (!opt || opt.skillBonuses.length === 0) continue;
    const idx = Math.max(0, Math.min(opt.factors.length - 1, Math.trunc(slot.level)));
    const factor = opt.factors[idx] ?? 10_000;
    for (const sb of opt.skillBonuses) {
      const add = Math.floor((sb.baseLevel * factor) / 10_000);
      if (add <= 0) continue;
      const sbName = zh ? sb.nameZh : sb.nameEn;
      sources.push(`${sbName} +${add}`);
      for (const st of sb.skillTypes) {
        if (st === 1) out.basic += add;
        else if (st === 2) out.skill += add;
        else if (st === 3) out.ult += add;
        else if (st === 4) out.chain += add;
      }
    }
  }
  return { ...out, sources };
}

export function buildMainGroupByEquipIdMap(
  catalog: CombatSimEntityCatalog,
): Map<number, { grp: SimMainEquipGroupOption; rarity: number }> {
  const map = new Map<number, { grp: SimMainEquipGroupOption; rarity: number }>();
  for (const grp of catalog.equipment.mainGroups) {
    for (const [rKey, variant] of Object.entries(grp.variants)) {
      map.set(variant.equipId, { grp, rarity: Number(rKey) });
    }
  }
  return map;
}
