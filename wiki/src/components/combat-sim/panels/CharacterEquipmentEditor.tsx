/**
 * Silver Palace Combat Simulator — Character Equipment Builder Panel (M3a / B1)
 *
 * Full MainEquipment (Epiphany) + 4-Slot SubEquipment (16 Suits) + Enchants + Custom Sub-Stats.
 */

import { useMemo, useState } from 'preact/hooks';
import type {
  CharacterEquipmentLoadout,
  EnchantSlotLoadout,
  RosterLoadout,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { withBase } from '../../../data/paths';
import {
  buildMainGroupByEquipIdMap,
  formatEnchantEffectAtLevel,
  formatEnchantOptionLabel,
  formatStatValue,
  formatSubSlotStats,
  getRefineScaleBp,
  scaleEquipPreview,
} from '../catalogAdapters';
import type { CombatWorkbenchStore } from '../store';
import { EntityIcon } from '../ui/EntityIcon';
import { EntityPickerModal, type EntityPickerItem } from '../ui/EntityPickerModal';

import { SlotOverride } from './SlotOverride';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly member: RosterLoadout;
  readonly rosterIdx: number;
}

export function CharacterEquipmentEditor({ store, catalog, member, rosterIdx }: Props) {
  const [unitResetHintKey, setUnitResetHintKey] = useState<string | null>(null);
  const [suitPickerOpen, setSuitPickerOpen] = useState<boolean>(false);
  const [mainPickerOpen, setMainPickerOpen] = useState<boolean>(false);

  const s = store.strings.value;
  const locale = store.locale.value;
  const eqCatalog = catalog.equipment;

  const mainGroupByEquipId = useMemo(() => buildMainGroupByEquipIdMap(catalog), [catalog]);
  const suitById = useMemo(() => new Map(eqCatalog.suits.map((su) => [su.suitId, su])), [eqCatalog]);
  const enchantById = useMemo(
    () => new Map(eqCatalog.enchants.map((en) => [en.enchantId, en])),
    [eqCatalog],
  );
  const customStatByType = useMemo(
    () => new Map(eqCatalog.customStats.map((st) => [st.type, st])),
    [eqCatalog],
  );

  const updateMemberEquipment = (
    updater: (prev: CharacterEquipmentLoadout | undefined) => CharacterEquipmentLoadout | undefined,
  ) => {
    store.updateScenario((prev) => ({
      ...prev,
      roster: prev.roster.map((m, i) =>
        i === rosterIdx ? { ...m, equipment: updater(m.equipment) } : m,
      ),
    }));
  };

  const applyAutoWear = () => {
    const rec = eqCatalog.autoWear[member.characterId];
    const suitId = rec?.suitIds[0] ?? eqCatalog.suits[0]?.suitId ?? 1;
    const mainId = rec?.mainIds[0] ?? eqCatalog.mainGroups[0]?.variants[5]?.equipId;
    const mainInfo = mainId ? mainGroupByEquipId.get(mainId) : undefined;
    const subCount = mainInfo?.grp.variants[mainInfo.rarity]?.subCount ?? 4;
    updateMemberEquipment(() => ({
      ...(mainId
        ? {
            main: {
              equipId: mainId,
              refineLevels: Array.from({ length: subCount }, () => 5),
            },
          }
        : {}),
      subs: ([1, 2, 3, 4] as const).map((slot) => ({
        slot,
        suitId,
        level: 70,
        rarity: 5,
        refineLevel: 5,
      })),
    }));
  };

  const eq = member.equipment;
  const curMainMeta = eq?.main ? mainGroupByEquipId.get(eq.main.equipId) : undefined;
  const curMainGrp = curMainMeta?.grp;
  const curMainRare = curMainMeta?.rarity ?? curMainGrp?.defaultRarity ?? 5;
  const curMainVar = curMainGrp?.variants[curMainRare];
  const curMainRefines = eq?.main?.refineLevels ?? [];
  const curEnchants = eq?.main?.enchants ?? [];

  const curSubs = eq?.subs ?? [];
  const subBySlot = new Map(curSubs.map((sl) => [sl.slot, sl]));
  const firstSub = curSubs[0];
  const distinctSuits = new Set(curSubs.map((sl) => sl.suitId).filter((id) => id > 0));
  const isMixedSuits = distinctSuits.size > 1;
  const curSuitId = isMixedSuits ? -1 : (firstSub?.suitId ?? 0);
  const curSubLv = firstSub?.level ?? 70;
  const curSubRare = firstSub?.rarity ?? 5;
  const curSubRefine = firstSub?.refineLevel ?? 5;
  const is4pcActive =
    curSubs.length === 4 &&
    curSuitId > 0 &&
    curSubs.every((sl) => sl.suitId === curSuitId);
  const curSuitInfo = curSuitId > 0 ? suitById.get(curSuitId) : undefined;
  const curCustomStats = eq?.customSubStats ?? [];
  const hasAnyEq = Boolean(
    eq?.main || (eq?.subs && eq.subs.length > 0) || curCustomStats.length > 0,
  );

  const updateSingleSubSlot = (
    slotNum: 1 | 2 | 3 | 4,
    patch: Partial<NonNullable<CharacterEquipmentLoadout['subs']>[number]> | null,
  ) => {
    updateMemberEquipment((prev) => {
      const prevMap = new Map((prev?.subs ?? []).map((sl) => [sl.slot, sl]));
      if (patch === null || patch.suitId === 0) {
        prevMap.delete(slotNum);
      } else {
        const existing = prevMap.get(slotNum);
        prevMap.set(slotNum, {
          slot: slotNum,
          suitId: patch.suitId ?? existing?.suitId ?? eqCatalog.suits[0]?.suitId ?? 1,
          level: patch.level ?? existing?.level ?? 70,
          rarity: patch.rarity ?? existing?.rarity ?? 5,
          subAttrOverride: 'subAttrOverride' in patch ? patch.subAttrOverride : existing?.subAttrOverride,
          refineLevel: patch.refineLevel ?? existing?.refineLevel ?? 5,
        });
      }
      const nextSubs = ([1, 2, 3, 4] as const)
        .map((sl) => prevMap.get(sl))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      const merged: CharacterEquipmentLoadout = {
        ...(prev?.main ? { main: prev.main } : {}),
        ...(nextSubs.length > 0 ? { subs: nextSubs } : {}),
        ...(prev?.customSubStats?.length ? { customSubStats: prev.customSubStats } : {}),
      };
      return merged.main || merged.subs || merged.customSubStats ? merged : undefined;
    });
  };

  const isZhLike = locale === 'zh' || locale === 'zhtw';

  const applySuit4pc = (nextSuitId: number) => {
    updateMemberEquipment((prev) => {
      const nextSubs = nextSuitId
        ? ([1, 2, 3, 4] as const).map((slot) => ({
            slot,
            suitId: nextSuitId,
            level: curSubLv,
            rarity: curSubRare,
            refineLevel: curSubRefine,
          }))
        : undefined;
      const merged: CharacterEquipmentLoadout = {
        ...(prev?.main ? { main: prev.main } : {}),
        ...(nextSubs ? { subs: nextSubs } : {}),
        ...(prev?.customSubStats?.length ? { customSubStats: prev.customSubStats } : {}),
      };
      return merged.main || merged.subs || merged.customSubStats ? merged : undefined;
    });
  };

  const applyMainGroupKey = (key: string | null) => {
    const grp = key ? eqCatalog.mainGroups.find((g) => g.key === key) : undefined;
    updateMemberEquipment((prev) => {
      if (!grp) {
        const next: CharacterEquipmentLoadout = {
          ...(prev?.subs?.length ? { subs: prev.subs } : {}),
          ...(prev?.customSubStats?.length ? { customSubStats: prev.customSubStats } : {}),
        };
        return next.subs || next.customSubStats ? next : undefined;
      }
      const v = grp.variants[grp.defaultRarity] ?? Object.values(grp.variants)[0]!;
      return {
        ...prev,
        main: {
          equipId: v.equipId,
          refineLevels: Array.from({ length: v.subCount }, () => 5),
          ...(prev?.main?.enchants?.length ? { enchants: prev.main.enchants } : {}),
        },
      };
    });
  };

  const suitPickerItems: EntityPickerItem[] = useMemo(
    () =>
      eqCatalog.suits.map((su) => ({
        id: String(su.suitId),
        name: su.names[locale],
        subtitle: isZhLike ? su.descZh : su.descEn,
        icon: su.icon,
        rarity: curSubRare,
        fit: 'contain',
        searchText: `${su.names.zh} ${su.names.en}`,
      })),
    [eqCatalog.suits, curSubRare, isZhLike, locale],
  );

  const mainPickerItems: EntityPickerItem[] = useMemo(
    () =>
      eqCatalog.mainGroups.map((g) => ({
        id: g.key,
        name: g.names[locale],
        subtitle: isZhLike ? g.descZh : g.descEn,
        icon: g.icon,
        rarity: curMainRare,
        fit: 'contain',
        searchText: `${g.names.zh} ${g.names.en}`,
      })),
    [eqCatalog.mainGroups, curMainRare, isZhLike, locale],
  );

  return (
    <div class="csim-equip-box" data-testid={`equip-builder-${member.characterId}`}>
      <div class="csim-row-between">
        <span class="csim-section-label">{s.equipHeading}</span>
        <div class="csim-row-gap">
          <button
            type="button"
            class="csim-btn csim-btn--brass csim-btn--xs"
            data-testid={`autowear-btn-${member.characterId}`}
            onClick={applyAutoWear}
          >
            {s.equipAutoWearBtn}
          </button>
          {hasAnyEq && (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              onClick={() => updateMemberEquipment(() => undefined)}
            >
              {s.equipClearBtn}
            </button>
          )}
        </div>
      </div>

      {/* 16-Suit 4-Piece SubEquipment Switcher */}
      <div class="csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <span class="csim-equip-sublabel">{s.equipSuit4pcLabel}</span>
          <div class="csim-row-gap">
            {is4pcActive && (
              <span class="csim-badge csim-badge--ok">{s.equipSuitActiveBadge}</span>
            )}
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              data-testid={`suit-picker-btn-${member.characterId}`}
              onClick={() => setSuitPickerOpen(true)}
            >
              {s.pickerOpenBtn}
            </button>
            {curSuitId > 0 && (
              <a
                class="csim-wiki-link"
                href={withBase(`/equipment/suit/${curSuitId}/`)}
                target="_blank"
                rel="noopener"
                data-testid={`suit-wiki-link-${member.characterId}`}
              >
                {s.wikiDetailLinkLabel} ↗
              </a>
            )}
          </div>
        </div>
        <div class="csim-entity-showcase">
          <EntityIcon
            src={curSuitInfo?.icon}
            alt={curSuitInfo?.names[locale] ?? s.equipSuitNone}
            size={36}
            rarity={curSuitId > 0 ? curSubRare : null}
            fit="contain"
            fallbackText={curSuitInfo?.names[locale] ?? '—'}
          />
          <div class="csim-entity-showcase__body">
            <select
              class="csim-select csim-entity-showcase__select"
              aria-label={s.equipSuit4pcLabel}
              value={isMixedSuits ? '__mixed__' : curSuitId || ''}
              onChange={(e) => {
                const raw = (e.target as HTMLSelectElement).value;
                if (raw === '__mixed__') return;
                applySuit4pc(raw ? Number(raw) : 0);
              }}
            >
              <option value="">{s.equipSuitNone}</option>
              {isMixedSuits && (
                <option value="__mixed__">
                  {s.equipCustomMixOpt}
                </option>
              )}
              {eqCatalog.suits.map((su) => (
                <option key={su.suitId} value={su.suitId}>
                  #{su.suitId} {su.names[locale]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {curSuitId > 0 && (
          <>
            <div class="csim-field-grid csim-field-grid--3">
              <label class="csim-field">
                <span>{s.equipSubLvLabel}</span>
                <select
                  value={curSubLv}
                  onChange={(e) => {
                    const lv = Number((e.target as HTMLSelectElement).value) || 70;
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      subs: (prev?.subs ?? []).map((sl) => ({ ...sl, level: lv })),
                    }));
                  }}
                >
                  <option value={20}>20</option>
                  <option value={40}>40</option>
                  <option value={60}>60</option>
                  <option value={70}>70</option>
                </select>
              </label>
              <label class="csim-field">
                <span>{s.equipSubRareLabel}</span>
                <select
                  data-testid={`equip-sub-rare-${member.characterId}`}
                  value={curSubRare}
                  onChange={(e) => {
                    const rare = Number((e.target as HTMLSelectElement).value) || 5;
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      subs: (prev?.subs ?? []).map((sl) => ({ ...sl, rarity: rare })),
                    }));
                  }}
                >
                  <option value={5}>5★</option>
                  <option value={4}>4★</option>
                  <option value={3}>3★</option>
                  <option value={2}>2★</option>
                  <option value={1}>1★</option>
                </select>
              </label>
              <label class="csim-field">
                <span>{s.equipSubRefineLabel}</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={curSubRefine}
                  onInput={(e) => {
                    const rf = Math.max(
                      0,
                      Math.min(5, Number((e.target as HTMLInputElement).value) || 0),
                    );
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      subs: (prev?.subs ?? []).map((sl) => ({ ...sl, refineLevel: rf })),
                    }));
                  }}
                />
              </label>
            </div>
            {curSuitInfo && (
              <p class="csim-equip-desc">
                {isZhLike ? curSuitInfo.descZh : curSuitInfo.descEn}
              </p>
            )}
          </>
        )}

        <details class="csim-equip-subslots" data-testid={`equip-subslots-${member.characterId}`}>
          <summary class="csim-equip-sublabel">
            {s.equipSubSlotsToggle} ({curSubs.length}/4)
          </summary>
          <div class="csim-stack csim-stack--tight csim-slot-list">
            {([1, 2, 3, 4] as const).map((slotNum) => {
              const sl = subBySlot.get(slotNum);
              const slotTitle = eqCatalog.slots[slotNum]?.[locale] ?? `#${slotNum}`;
              const statText = sl
                ? formatSubSlotStats(
                    catalog,
                    locale,
                    slotNum,
                    sl.suitId,
                    sl.level,
                    sl.rarity,
                    sl.refineLevel ?? 0,
                  )
                : null;
              const pieceIcon = sl
                ? (eqCatalog.subIconsByKey?.[`${sl.suitId}:${slotNum}`] ?? suitById.get(sl.suitId)?.icon)
                : null;
              return (
                <div key={slotNum} class="csim-slot-card">
                  <div class="csim-row-between">
                    <span class="csim-row-gap csim-gap-xs">
                      <EntityIcon
                        src={pieceIcon}
                        size={26}
                        rarity={sl?.rarity}
                        fit="contain"
                        fallbackText={`S${slotNum}`}
                      />
                      <strong class="csim-equip-sublabel">
                        {slotNum}. {slotTitle}
                      </strong>
                    </span>
                    {statText && <span class="csim-mono csim-subtext csim-muted">{statText}</span>}
                  </div>
                  <div class="csim-slot-controls">
                    <select
                      aria-label={`${slotTitle} ${s.equipSuit4pcLabel}`}
                      value={sl?.suitId ?? ''}
                      onChange={(e) => {
                        const raw = (e.target as HTMLSelectElement).value;
                        if (!raw) updateSingleSubSlot(slotNum, null);
                        else updateSingleSubSlot(slotNum, { suitId: Number(raw) });
                      }}
                    >
                      <option value="">{s.equipSuitNone}</option>
                      {eqCatalog.suits.map((su) => (
                        <option key={su.suitId} value={su.suitId}>
                          #{su.suitId} {su.names[locale]}
                        </option>
                      ))}
                    </select>
                    {sl && (
                      <>
                        <select
                          aria-label={`${slotTitle} ${s.equipSubLvLabel}`}
                          value={sl.level}
                          onChange={(e) =>
                            updateSingleSubSlot(slotNum, {
                              level: Number((e.target as HTMLSelectElement).value) || 70,
                            })
                          }
                        >
                          <option value={20}>Lv20</option>
                          <option value={40}>Lv40</option>
                          <option value={60}>Lv60</option>
                          <option value={70}>Lv70</option>
                        </select>
                        <select
                          aria-label={`${slotTitle} ${s.equipSubRareLabel}`}
                          value={sl.rarity}
                          onChange={(e) =>
                            updateSingleSubSlot(slotNum, {
                              rarity: Number((e.target as HTMLSelectElement).value) || 5,
                            })
                          }
                        >
                          <option value={5}>5★</option>
                          <option value={4}>4★</option>
                          <option value={3}>3★</option>
                          <option value={2}>2★</option>
                          <option value={1}>1★</option>
                        </select>
                        <select
                          aria-label={`${slotTitle} ${s.equipSubRefineLabel}`}
                          value={sl.refineLevel ?? 0}
                          onChange={(e) =>
                            updateSingleSubSlot(slotNum, {
                              refineLevel: Number((e.target as HTMLSelectElement).value) || 0,
                            })
                          }
                        >
                          {[0, 1, 2, 3, 4, 5].map((rf) => (
                            <option key={rf} value={rf}>
                              +{rf}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>
                  {sl && <SlotOverride value={sl.subAttrOverride} label={s.equipCustomStatsHeading}
                    options={eqCatalog.customStats} chinese={isZhLike}
                    change={subAttrOverride => updateSingleSubSlot(slotNum, { subAttrOverride })} />}
                </div>
              );
            })}
          </div>
        </details>
      </div>

      {/* Slot 5 MainEquipment (Epiphany) + Rarity + Refine + Enchants */}
      <div class="csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <span class="csim-equip-sublabel">{s.equipMainLabel}</span>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              data-testid={`main-picker-btn-${member.characterId}`}
              onClick={() => setMainPickerOpen(true)}
            >
              {s.pickerOpenBtn}
            </button>
            {curMainGrp && (
              <a
                class="csim-wiki-link"
                href={withBase(`/equipment/main/${curMainGrp.key}/`)}
                target="_blank"
                rel="noopener"
                data-testid={`main-equip-wiki-link-${member.characterId}`}
              >
                {s.wikiDetailLinkLabel} ↗
              </a>
            )}
          </div>
        </div>
        <div class="csim-entity-showcase">
          <EntityIcon
            src={curMainGrp?.icon}
            alt={curMainGrp?.names[locale] ?? s.equipMainNone}
            size={36}
            rarity={curMainGrp ? curMainRare : null}
            fit="contain"
            fallbackText={curMainGrp?.names[locale] ?? '—'}
          />
          <div class="csim-entity-showcase__body">
            <select
              class="csim-select csim-entity-showcase__select"
              aria-label={s.equipMainLabel}
              value={curMainGrp?.key ?? ''}
              onChange={(e) => {
                const key = (e.target as HTMLSelectElement).value;
                applyMainGroupKey(key || null);
              }}
            >
              <option value="">{s.equipMainNone}</option>
              {eqCatalog.mainGroups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.names[locale]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {curMainGrp && curMainVar && (
          <>
            <div class="csim-row-between">
              <label class="csim-field csim-field--grow">
                <span>{s.equipMainRareLabel}</span>
                <select
                  data-testid={`equip-main-rare-${member.characterId}`}
                  value={curMainRare}
                  onChange={(e) => {
                    const rare = Number((e.target as HTMLSelectElement).value) || 5;
                    const nextVar = curMainGrp.variants[rare];
                    if (!nextVar) return;
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      main: {
                        equipId: nextVar.equipId,
                        refineLevels: Array.from(
                          { length: nextVar.subCount },
                          (_, si) => curMainRefines[si] ?? curMainRefines[0] ?? 5,
                        ),
                        ...(prev?.main?.enchants?.length ? { enchants: prev.main.enchants } : {}),
                      },
                    }));
                  }}
                >
                  {Object.keys(curMainGrp.variants)
                    .map(Number)
                    .sort((a, b) => b - a)
                    .map((r) => (
                      <option key={r} value={r}>
                        {r}★
                      </option>
                    ))}
                </select>
              </label>
              <button
                type="button"
                class="csim-btn csim-btn--xs csim-equip-4pc-badge"
                onClick={() => {
                  updateMemberEquipment((prev) =>
                    prev?.main
                      ? {
                          ...prev,
                          main: {
                            ...prev.main,
                            refineLevels: Array.from({ length: curMainVar.subCount }, () => 5),
                          },
                        }
                      : prev,
                  );
                }}
              >
                {s.equipRefineAllMaxBtn}
              </button>
            </div>

            <div class="csim-equip-stat-list" data-testid={`equip-main-stats-${member.characterId}`}>
              <span class="csim-equip-sublabel">{s.equipMainStatsHeading}</span>
              {curMainVar.mainStat.type && (
                <div class="csim-equip-stat-row is-main">
                  <span>
                    {isZhLike ? curMainVar.mainStat.nameZh : curMainVar.mainStat.nameEn}
                  </span>
                  <b class="csim-mono">
                    {formatStatValue(curMainVar.mainStat.baseValue, curMainVar.mainStat.isFlat)}
                  </b>
                </div>
              )}
              {curMainVar.subStats.map((sub, si) => {
                const rf = curMainRefines[si] ?? 0;
                const scale = getRefineScaleBp(catalog, sub.refineId, rf);
                const effVal = scaleEquipPreview(sub.baseValue, sub.isFlat, scale);
                const sName = isZhLike ? sub.nameZh : sub.nameEn;
                return (
                  <div key={`${sub.type}-${si}`} class="csim-equip-stat-row">
                    <span class="csim-truncate" title={sName}>
                      {sName}
                    </span>
                    <div class="csim-row-gap">
                      <b class="csim-mono">{formatStatValue(effVal, sub.isFlat)}</b>
                      <select
                        class="csim-refine-select"
                        aria-label={`${sName} ${s.equipMainRefineLabel}`}
                        value={rf}
                        onChange={(e) => {
                          const nextRf = Math.max(
                            0,
                            Math.min(5, Number((e.target as HTMLSelectElement).value) || 0),
                          );
                          updateMemberEquipment((prev) => {
                            if (!prev?.main) return prev;
                            const nextArr = Array.from(
                              { length: curMainVar.subCount },
                              (_, j) => (j === si ? nextRf : (prev.main?.refineLevels?.[j] ?? 0)),
                            );
                            return { ...prev, main: { ...prev.main, refineLevels: nextArr } };
                          });
                        }}
                      >
                        {[0, 1, 2, 3, 4, 5].map((lv) => (
                          <option key={lv} value={lv}>
                            +{lv}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            <p class="csim-equip-desc">
              {isZhLike ? curMainGrp.descZh : curMainGrp.descEn}
            </p>

            {/* Up to 4 Enchant Slots */}
            <div class="csim-stack csim-stack--tight">
              <div class="csim-row-between">
                <span class="csim-equip-sublabel">{s.equipEnchantsHeading}</span>
                {curEnchants.length < 4 && (
                  <button
                    type="button"
                    class="csim-btn csim-btn--ghost csim-btn--xs"
                    onClick={() => {
                      const used = new Set(curEnchants.map((x) => x.enchantId));
                      const poolSet = new Set(curMainVar.pools);
                      const pick =
                        eqCatalog.enchants.find(
                          (en) =>
                            !used.has(en.enchantId) && en.poolIds.some((pid) => poolSet.has(pid)),
                        ) ?? eqCatalog.enchants.find((en) => !used.has(en.enchantId));
                      if (!pick) return;
                      const nextSlot: EnchantSlotLoadout = {
                        enchantId: pick.enchantId,
                        level: pick.maxLevel,
                      };
                      updateMemberEquipment((prev) =>
                        prev?.main
                          ? { ...prev, main: { ...prev.main, enchants: [...curEnchants, nextSlot] } }
                          : prev,
                      );
                    }}
                  >
                    {s.equipAddEnchantBtn}
                  </button>
                )}
              </div>
              {curEnchants.map((slot, ei) => {
                const eOpt = enchantById.get(slot.enchantId);
                const poolSet = new Set(curMainVar.pools);
                const usedOtherIds = new Set(
                  curEnchants.filter((_, idxOther) => idxOther !== ei).map((x) => x.enchantId),
                );
                const eligibleEnchants = eqCatalog.enchants.filter(
                  (en) =>
                    en.enchantId === slot.enchantId ||
                    poolSet.size === 0 ||
                    en.poolIds.some((pid) => poolSet.has(pid)),
                );
                const clampedLv = Math.max(0, Math.min(eOpt?.maxLevel ?? 4, Math.trunc(slot.level)));
                return (
                  <div key={`${slot.enchantId}-${ei}`} class="csim-equip-row">
                    <select
                      value={slot.enchantId}
                      onChange={(e) => {
                        const nextId = Number((e.target as HTMLSelectElement).value);
                        const nextOpt = enchantById.get(nextId);
                        const nextMax = nextOpt?.maxLevel ?? 4;
                        updateMemberEquipment((prev) => {
                          if (!prev?.main) return prev;
                          const nextList = (prev.main.enchants ?? []).map((it, i) =>
                            i === ei
                              ? { ...it, enchantId: nextId, level: Math.min(it.level, nextMax) }
                              : it,
                          );
                          return { ...prev, main: { ...prev.main, enchants: nextList } };
                        });
                      }}
                    >
                      {eligibleEnchants.map((en) => (
                        <option
                          key={en.enchantId}
                          value={en.enchantId}
                          disabled={usedOtherIds.has(en.enchantId)}
                        >
                          {formatEnchantOptionLabel(en, locale)}
                        </option>
                      ))}
                    </select>
                    <select
                      class="csim-equip-lv-select"
                      aria-label={s.equipEnchantLvLabel}
                      title={s.equipEnchantLvLabel}
                      value={clampedLv}
                      onChange={(e) => {
                        const lv = Math.max(
                          0,
                          Math.min(
                            eOpt?.maxLevel ?? 4,
                            Number((e.target as HTMLSelectElement).value) || 0,
                          ),
                        );
                        updateMemberEquipment((prev) => {
                          if (!prev?.main) return prev;
                          const nextList = (prev.main.enchants ?? []).map((it, i) =>
                            i === ei ? { ...it, level: lv } : it,
                          );
                          return { ...prev, main: { ...prev.main, enchants: nextList } };
                        });
                      }}
                    >
                      {Array.from({ length: (eOpt?.maxLevel ?? 4) + 1 }, (_, lvIdx) => (
                        <option key={lvIdx} value={lvIdx}>
                          {eOpt
                            ? formatEnchantEffectAtLevel(eOpt, lvIdx, locale)
                            : `Lv ${lvIdx + 1}`}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      aria-label={s.cmdDeleteBtn}
                      onClick={() => {
                        updateMemberEquipment((prev) => {
                          if (!prev?.main) return prev;
                          const nextList = (prev.main.enchants ?? []).filter((_, i) => i !== ei);
                          return {
                            ...prev,
                            main: {
                              ...prev.main,
                              enchants: nextList.length > 0 ? nextList : undefined,
                            },
                          };
                        });
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Free Custom Sub-Stats Editor */}
      <div class="csim-stack csim-stack--tight">
        <div class="csim-row-between">
          <span class="csim-equip-sublabel">{s.equipCustomStatsHeading}</span>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid={`custom-stat-add-${member.characterId}`}
            onClick={() => {
              updateMemberEquipment((prev) => ({
                ...prev,
                customSubStats: [
                  ...(prev?.customSubStats ?? []),
                  { type: 'ATK_CriticalChance', value: 1000 },
                ],
              }));
            }}
          >
            {s.equipAddStatBtn}
          </button>
        </div>
        {curCustomStats.map((st, si) => {
          const isFlatType = (t: string): boolean => {
            const m = customStatByType.get(t);
            return m?.isFlat ?? (/(_Add|_ADD)$/.test(t) || t === 'ATK_Pursue_BreakDEF');
          };
          const isFlat = isFlatType(st.type);
          const uiVal = isFlat ? st.value : Number((st.value / 100).toFixed(2));
          const rowHintKey = `${member.characterId}:${si}`;
          return (
            <div key={si} class="csim-stack csim-stack--tight">
              <div class="csim-equip-row">
                <select
                  data-testid={`custom-stat-type-${member.characterId}-${si}`}
                  value={st.type}
                  onChange={(e) => {
                    const nextType = (e.target as HTMLSelectElement).value;
                    const nextIsFlat = isFlatType(nextType);
                    let didUnitChange = isFlat !== nextIsFlat;
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      customSubStats: (prev?.customSubStats ?? []).map((it, i) => {
                        if (i !== si) return it;
                        didUnitChange = isFlatType(it.type) !== nextIsFlat;
                        return { ...it, type: nextType, value: didUnitChange ? 0 : it.value };
                      }),
                    }));
                    if (didUnitChange) setUnitResetHintKey(rowHintKey);
                    else if (unitResetHintKey === rowHintKey) setUnitResetHintKey(null);
                  }}
                >
                  {eqCatalog.customStats.map((opt) => (
                    <option key={opt.type} value={opt.type}>
                      {isZhLike ? opt.labelZh : opt.labelEn}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  class="csim-equip-val-input"
                  data-testid={`custom-stat-val-${member.characterId}-${si}`}
                  step={isFlat ? '1' : '0.1'}
                  value={uiVal}
                  onInput={(e) => {
                    const rawStr = (e.target as HTMLInputElement).value.trim();
                    if (rawStr === '' || rawStr === '-') return;
                    const num = Number(rawStr);
                    if (!Number.isFinite(num)) return;
                    if (unitResetHintKey === rowHintKey) setUnitResetHintKey(null);
                    updateMemberEquipment((prev) => ({
                      ...prev,
                      customSubStats: (prev?.customSubStats ?? []).map((it, i) => {
                        if (i !== si) return it;
                        const rawVal = isFlatType(it.type) ? num : Math.round(num * 100);
                        return { ...it, value: rawVal };
                      }),
                    }));
                  }}
                />
                <button
                  type="button"
                  class="csim-btn csim-btn--ghost csim-btn--xs"
                  aria-label={s.cmdDeleteBtn}
                  onClick={() => {
                    updateMemberEquipment((prev) => {
                      const nextStats = (prev?.customSubStats ?? []).filter((_, i) => i !== si);
                      const merged: CharacterEquipmentLoadout = {
                        ...(prev?.main ? { main: prev.main } : {}),
                        ...(prev?.subs?.length ? { subs: prev.subs } : {}),
                        ...(nextStats.length > 0 ? { customSubStats: nextStats } : {}),
                      };
                      return merged.main || merged.subs || merged.customSubStats
                        ? merged
                        : undefined;
                    });
                  }}
                >
                  ×
                </button>
              </div>
              {unitResetHintKey === rowHintKey && (
                <span
                  class="csim-subtext csim-highlight"
                  data-testid={`custom-stat-unit-hint-${member.characterId}-${si}`}
                >
                  {s.customStatUnitResetHint}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <EntityPickerModal
        open={suitPickerOpen}
        title={s.equipSuit4pcLabel}
        items={suitPickerItems}
        selectedId={curSuitId > 0 ? String(curSuitId) : null}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        allowNoneLabel={s.equipSuitNone}
        testId={`suit-picker-${member.characterId}`}
        onSelect={(id) => applySuit4pc(id ? Number(id) : 0)}
        onClose={() => setSuitPickerOpen(false)}
      />

      <EntityPickerModal
        open={mainPickerOpen}
        title={s.equipMainLabel}
        items={mainPickerItems}
        selectedId={curMainGrp?.key ?? null}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        allowNoneLabel={s.equipMainNone}
        testId={`main-picker-${member.characterId}`}
        onSelect={(id) => applyMainGroupKey(id)}
        onClose={() => setMainPickerOpen(false)}
      />
    </div>
  );
}
