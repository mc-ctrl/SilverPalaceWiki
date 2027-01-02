/**
 * Silver Palace Combat Simulator — Player Box: Equipment Suits & Epiphanies Grid (Phase V3.1)
 *
 * - Quick Mode: Unified Suit/Main rarity/Lv(20/40/60/70)/refine + visual toggle grids for
 *   all 16 Suits (`suit.icon`) and all 29 Epiphanies (`mainGroup.icon`).
 * - Exact Mode: Cardified Epiphany instances (with real names, icons & enchant summaries) and
 *   4-slot Sub-Equipment instances grouped by S1–S4 using all 64 unique `subIconsByKey` —
 *   zero #ID & zero silent truncation.
 */

import { useMemo, useState } from 'preact/hooks';
import {
  normalizeSuitItemLevel,
  type ExactMainGearInstance,
  type ExactSubGearInstance,
  type PlayerBoxData,
} from '../../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../../data/combatSimCatalog';
import type { Locale } from '../../../../data/i18n';
import type { CombatSimStrings } from '../../../../data/combatSimStrings';
import { buildMainGroupByEquipIdMap } from '../../catalogAdapters';
import { EntityIcon } from '../../ui/EntityIcon';
import { EntityPickerModal, type EntityPickerItem } from '../../ui/EntityPickerModal';
import { RarityStars } from '../../ui/RarityStars';

import { SlotOverride } from '../SlotOverride';

interface Props {
  readonly catalog: CombatSimEntityCatalog;
  readonly box: PlayerBoxData;
  readonly locale: Locale;
  readonly s: CombatSimStrings;
  readonly capSuitStar: 3 | 4 | 5;
  readonly capSuitLv: 20 | 40 | 60 | 70;
  readonly onCommitBox: (nextBox: PlayerBoxData) => void;
}

export function BoxEquipmentGrid({
  catalog,
  box,
  locale,
  s,
  capSuitStar,
  capSuitLv,
  onCommitBox,
}: Props) {
  const [activeSubSlot, setActiveSubSlot] = useState<1 | 2 | 3 | 4>(1);
  const [mainPickerOpen, setMainPickerOpen] = useState(false);
  const [subPickerOpen, setSubPickerOpen] = useState(false);

  const eq = catalog.equipment;
  const suitById = useMemo(() => new Map(eq.suits.map((su) => [su.suitId, su])), [eq.suits]);
  const mainGroupByEquipId = useMemo(() => buildMainGroupByEquipIdMap(catalog), [catalog]);
  const enchantById = useMemo(() => new Map(eq.enchants.map((en) => [en.enchantId, en])), [eq.enchants]);

  const ownedSuitSet = useMemo(() => new Set(box.quickEquip.ownedSuitIds), [box.quickEquip.ownedSuitIds]);
  const ownedMainSet = useMemo(() => new Set(box.quickEquip.ownedMainEquipIds), [box.quickEquip.ownedMainEquipIds]);

  const mainPickerItems: EntityPickerItem[] = useMemo(
    () =>
      eq.mainGroups.map((g) => {
        const v = g.variants[capSuitStar] ?? g.variants[5] ?? Object.values(g.variants)[0];
        return {
          id: String(v?.equipId ?? 0),
          name: g.names[locale],
          subtitle: locale === 'zh' || locale === 'zhtw' ? g.descZh : g.descEn,
          icon: g.icon,
          rarity: capSuitStar,
          fit: 'contain',
          searchText: `${g.names.zh} ${g.names.en}`,
        };
      }),
    [eq.mainGroups, capSuitStar, locale],
  );

  const subPickerItems: EntityPickerItem[] = useMemo(
    () =>
      eq.suits.map((su) => ({
        id: String(su.suitId),
        name: su.names[locale],
        subtitle: locale === 'zh' || locale === 'zhtw' ? su.descZh : su.descEn,
        icon: eq.subIconsByKey?.[`${su.suitId}:${activeSubSlot}`] ?? su.icon,
        rarity: capSuitStar,
        fit: 'contain',
        searchText: `${su.names.zh} ${su.names.en}`,
      })),
    [eq.suits, eq.subIconsByKey, activeSubSlot, capSuitStar, locale],
  );

  const patchMain = (gear: ExactMainGearInstance, patch: Partial<ExactMainGearInstance>) =>
    onCommitBox({ ...box, exactMainGears: box.exactMainGears.map(g => g === gear ? { ...g, ...patch } : g) });
  const patchSub = (gear: ExactSubGearInstance, patch: Partial<ExactSubGearInstance>) =>
    onCommitBox({ ...box, exactSubGears: box.exactSubGears.map(g => g === gear ? { ...g, ...patch } : g) });
  const addExactMain = (equipId: number, template?: ExactMainGearInstance) => {
    if (!equipId) return;
    const meta = mainGroupByEquipId.get(equipId);
    const variant = meta?.grp.variants[meta.rarity];
    const defaults = [...new Set(box.quickEquip.preferredEnchantIds)].flatMap(enchantId => {
      const option = enchantById.get(enchantId);
      return option?.poolIds.some(id => variant?.pools.includes(id))
        ? [{ enchantId, level: Math.min(box.quickEquip.enchantLevel, option.maxLevel) }] : [];
    });
    const next: ExactMainGearInstance = {
      instanceId: `main_${equipId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      equipId,
      rarity: template?.rarity ?? (meta && (meta.rarity === 3 || meta.rarity === 4 || meta.rarity === 5) ? meta.rarity : capSuitStar),
      refineLevels: template ? [...template.refineLevels] :
        Array.from({ length: variant?.subCount ?? 3 }, () => box.quickEquip.mainRefineLevel),
      enchants: template ? template.enchants.map(e => ({ ...e })) : defaults.slice(0, 4),
    };
    onCommitBox({ ...box, exactMainGears: [...box.exactMainGears, next] });
  };

  const addExactSub = (suitId: number, slot: 1 | 2 | 3 | 4, template?: ExactSubGearInstance) => {
    const next: ExactSubGearInstance = {
      instanceId: `sub_${suitId}_s${slot}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      slot,
      suitId,
      level: normalizeSuitItemLevel(template?.level ?? capSuitLv),
      rarity: template?.rarity ?? capSuitStar,
      ...(template?.subAttrOverride ? { subAttrOverride: { ...template.subAttrOverride } } : {}),
      ...(template?.customSubStats ? { customSubStats: template.customSubStats.map(stat => ({ ...stat })) } : {}),
      refineLevel: template?.refineLevel ?? box.quickEquip.suitRefineLevel,
    };
    onCommitBox({ ...box, exactSubGears: [...box.exactSubGears, next] });
  };

  if (box.mode === 'exact') {
    const slotCounts = ([1, 2, 3, 4] as const).map(
      (sl) => box.exactSubGears.filter((x) => x.slot === sl).length,
    );
    const activeSlotPieces = box.exactSubGears.filter((x) => x.slot === activeSubSlot);

    return (
      <div class="csim-stack" data-testid="box-exact-equipment">
        {/* Exact Epiphanies */}
        <div class="csim-subcard csim-stack csim-stack--tight">
          <div class="csim-row-between csim-wrap">
            <strong>
              {s.boxExactMainsHeading} ({box.exactMainGears.length})
            </strong>
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              data-testid="box-add-exact-main"
              onClick={() => setMainPickerOpen(true)}
            >
              + {s.boxAddInstanceBtn}
            </button>
          </div>
          {box.exactMainGears.length === 0 ? (
            <p class="csim-muted csim-subtext">{s.boxNoInstances}</p>
          ) : (
            <div class="csim-box-exact-grid csim-box-scroll-area">
              {box.exactMainGears.map((inst) => {
                const meta = mainGroupByEquipId.get(inst.equipId);
                const name = meta?.grp.names[locale] ?? `#${inst.equipId}`;
                const variant = meta?.grp.variants[meta.rarity];
                const enchSummary = inst.enchants
                  .map((en) => {
                    const info = enchantById.get(en.enchantId);
                    const lbl = info?.attrs[0]
                      ? locale === 'zh' || locale === 'zhtw'
                        ? info.attrs[0].nameZh
                        : info.attrs[0].nameEn
                      : info?.skillBonuses[0]
                        ? locale === 'zh' || locale === 'zhtw'
                          ? info.skillBonuses[0].nameZh
                          : info.skillBonuses[0].nameEn
                        : `#${en.enchantId}`;
                    return `${lbl} Lv.${en.level + 1}`;
                  })
                  .join(' · ');
                return (
                  <div key={inst.instanceId} class="csim-box-inst-card">
                    <EntityIcon
                      src={meta?.grp.icon}
                      alt={name}
                      size={38}
                      rarity={inst.rarity}
                      fit="contain"
                      fallbackText={name}
                    />
                    <div class="csim-box-inst-body">
                      <div class="csim-row-between csim-gap-xs">
                        <strong class="csim-truncate" title={name}>{name}</strong>
                        <RarityStars rarity={inst.rarity} />
                      </div>
                      <details>
                        <summary>{s.equipMainRefineLabel} · {s.equipEnchantsHeading}</summary>
                        {Array.from({ length: variant?.subCount ?? inst.refineLevels.length }, (_, i) =>
                          <label key={i}>{i + 1}
                            <select value={inst.refineLevels[i] ?? 0} onChange={e => {
                              const refineLevels = Array.from({ length: variant?.subCount ?? inst.refineLevels.length },
                                (_, j) => j === i ? Number(e.currentTarget.value) : inst.refineLevels[j] ?? 0);
                              patchMain(inst, { refineLevels });
                            }}>{[0,1,2,3,4,5].map(n => <option value={n}>+{n}</option>)}</select>
                          </label>)}
                        {Array.from({ length: Math.min(4, inst.enchants.length + 1) }, (_, i) => {
                          const item = inst.enchants[i];
                          const max = enchantById.get(item?.enchantId ?? 0)?.maxLevel ?? 4;
                          return <div key={i} class="csim-row-gap csim-wrap">
                            <select aria-label={s.equipEnchantsHeading} style={{ maxWidth: '100%' }} value={item?.enchantId ?? 0}
                              onChange={e => {
                                const choice = enchantById.get(Number(e.currentTarget.value));
                                const enchants = [...inst.enchants];
                                if (!choice) enchants.splice(i, 1);
                                else enchants[i] = { enchantId: choice.enchantId, level: Math.min(item?.level ?? 1, choice.maxLevel) };
                                patchMain(inst, { enchants });
                              }}>
                              <option value={0}>{s.equipEnchantNone}</option>
                              {eq.enchants.filter(x => item?.enchantId === x.enchantId ||
                                (x.poolIds.some(id => variant?.pools.includes(id)) &&
                                !inst.enchants.some(en => en.enchantId === x.enchantId))).map(x =>
                                <option value={x.enchantId}>{locale === 'zh' || locale === 'zhtw' ? x.labelZh : x.labelEn}</option>)}
                            </select>
                            {item && <select aria-label={s.equipEnchantLvLabel} value={item.level} onChange={e =>
                              patchMain(inst, { enchants: inst.enchants.map((x,j) => i === j ? { ...x, level: Number(e.currentTarget.value) } : x) })}>
                              {Array.from({ length: max + 1 }, (_, j) => <option key={j} value={j}>Lv.{j+1}</option>)}
                            </select>}
                          </div>;
                        })}
                      </details>
                      <div class="csim-row-between csim-gap-xs">
                        <span class="csim-subtext csim-muted csim-truncate" title={enchSummary}>
                          {enchSummary || `${inst.enchants.length} ${s.equipEnchantsHeading}`}
                        </span>
                        <div class="csim-row-gap csim-gap-xs">
                          <button
                            type="button"
                            class="csim-btn csim-btn--ghost csim-btn--xs"
                            title={s.boxDuplicateInstanceBtn}
                            onClick={() => addExactMain(inst.equipId, inst)}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            class="csim-btn csim-btn--ghost csim-btn--xs"
                            aria-label={s.cmdDeleteBtn}
                            onClick={() =>
                              onCommitBox({
                                ...box,
                                exactMainGears: box.exactMainGears.filter((x) => x.instanceId !== inst.instanceId),
                              })
                            }
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Exact 4-Slot Sub-Gear Pieces */}
        <div class="csim-subcard csim-stack csim-stack--tight">
          <div class="csim-row-between csim-wrap">
            <strong>
              {s.boxExactSubsHeading} ({box.exactSubGears.length})
            </strong>
            <div class="csim-row-gap csim-wrap">
              {([1, 2, 3, 4] as const).map((sl, idx) => (
                <button
                  key={sl}
                  type="button"
                  class={`csim-pill csim-pill--xs ${activeSubSlot === sl ? 'is-active' : ''}`}
                  onClick={() => setActiveSubSlot(sl)}
                >
                  S{sl} {eq.slots[sl]?.[locale] ?? ''} ({slotCounts[idx]})
                </button>
              ))}
              <button
                type="button"
                class="csim-btn csim-btn--xs csim-btn--brass"
                data-testid="box-add-exact-sub"
                onClick={() => setSubPickerOpen(true)}
              >
                + {s.boxAddInstanceBtn} (S{activeSubSlot})
              </button>
            </div>
          </div>

          {activeSlotPieces.length === 0 ? (
            <p class="csim-muted csim-subtext">{s.boxNoInstances}</p>
          ) : (
            <div class="csim-box-exact-grid csim-box-scroll-area">
              {activeSlotPieces.map((inst) => {
                const su = suitById.get(inst.suitId);
                const suitName = su?.names[locale] ?? `#${inst.suitId}`;
                const subIcon = eq.subIconsByKey?.[`${inst.suitId}:${inst.slot}`] ?? su?.icon;
                return (
                  <div key={inst.instanceId} class="csim-box-inst-card">
                    <EntityIcon
                      src={subIcon}
                      alt={suitName}
                      size={38}
                      rarity={inst.rarity}
                      fit="contain"
                      fallbackText={suitName}
                    />
                    <div class="csim-box-inst-body">
                      <div class="csim-row-between csim-gap-xs">
                        <strong class="csim-truncate" title={suitName}>{suitName}</strong>
                        <RarityStars rarity={inst.rarity} />
                      </div>
                      <div class="csim-row-between csim-gap-xs">
                        <details>
                          <summary>{s.equipSubRefineLabel}</summary>
                          <select aria-label={s.equipSubLvLabel} value={inst.level} onChange={e =>
                            patchSub(inst, { level: Number(e.currentTarget.value) })}>
                            {[20,40,60,70].map(n => <option value={n}>{n}</option>)}
                          </select>
                          <select aria-label={s.equipSubRefineLabel} value={inst.refineLevel} onChange={e =>
                            patchSub(inst, { refineLevel: Number(e.currentTarget.value) })}>
                            {[0,1,2,3,4,5].map(n => <option value={n}>+{n}</option>)}
                          </select>
                          <SlotOverride label={s.equipCustomStatsHeading} options={eq.customStats} value={inst.subAttrOverride}
                            chinese={locale === 'zh' || locale === 'zhtw'} change={subAttrOverride => patchSub(inst, { subAttrOverride })} />
                        </details>
                        <span class="csim-mono csim-subtext csim-muted">
                          S{inst.slot} · Lv.{normalizeSuitItemLevel(inst.level)} · +{inst.refineLevel}
                        </span>
                        <div class="csim-row-gap csim-gap-xs">
                          <button
                            type="button"
                            class="csim-btn csim-btn--ghost csim-btn--xs"
                            title={s.boxDuplicateInstanceBtn}
                            onClick={() => addExactSub(inst.suitId, inst.slot, inst)}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            class="csim-btn csim-btn--ghost csim-btn--xs"
                            aria-label={s.cmdDeleteBtn}
                            onClick={() =>
                              onCommitBox({
                                ...box,
                                exactSubGears: box.exactSubGears.filter((x) => x.instanceId !== inst.instanceId),
                              })
                            }
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <EntityPickerModal
          open={mainPickerOpen}
          title={s.boxExactMainsHeading}
          items={mainPickerItems}
          searchPlaceholder={s.boxSearchPlaceholder}
          closeLabel={s.closeBtn}
          testId="box-main-picker"
          onSelect={(id) => {
            if (id) addExactMain(Number(id));
          }}
          onClose={() => setMainPickerOpen(false)}
        />
        <EntityPickerModal
          open={subPickerOpen}
          title={`${s.boxExactSubsHeading} · S${activeSubSlot}`}
          items={subPickerItems}
          searchPlaceholder={s.boxSearchPlaceholder}
          closeLabel={s.closeBtn}
          testId="box-sub-picker"
          onSelect={(id) => {
            if (id) addExactSub(Number(id), activeSubSlot);
          }}
          onClose={() => setSubPickerOpen(false)}
        />
      </div>
    );
  }

  // Quick Mode: unified gear quality bar + 16 Suits grid + 29 Epiphanies grid
  const allSuitsOwned = eq.suits.every((su) => ownedSuitSet.has(su.suitId));
  const toggleSuit = (suitId: number) => {
    const next = ownedSuitSet.has(suitId)
      ? box.quickEquip.ownedSuitIds.filter((x) => x !== suitId)
      : [...box.quickEquip.ownedSuitIds, suitId];
    onCommitBox({ ...box, quickEquip: { ...box.quickEquip, ownedSuitIds: next } });
  };

  const resolveMainEquipId = (g: (typeof eq.mainGroups)[number]): number | null => {
    const v =
      g.variants[box.quickEquip.mainRarity] ??
      g.variants[5] ??
      Object.values(g.variants)[0];
    return v ? v.equipId : null;
  };
  const allMainIds = eq.mainGroups
    .map((g) => resolveMainEquipId(g))
    .filter((id): id is number => id !== null);
  const allMainsOwned = allMainIds.length > 0 && allMainIds.every((id) => ownedMainSet.has(id));
  const toggleMain = (equipId: number) => {
    const next = ownedMainSet.has(equipId)
      ? box.quickEquip.ownedMainEquipIds.filter((x) => x !== equipId)
      : [...box.quickEquip.ownedMainEquipIds, equipId];
    onCommitBox({ ...box, quickEquip: { ...box.quickEquip, ownedMainEquipIds: next } });
  };

  return (
    <div class="csim-stack" data-testid="box-equip-quick-section">
      {/* Unified Quick Gear Quality Row */}
      <div class="csim-subcard csim-row-gap csim-wrap">
        <label class="csim-inline-field">
          <span>{s.boxCapSuitStar}</span>
          <select
            class="csim-select csim-select--xs"
            value={box.quickEquip.suitRarity}
            onChange={(e) => {
              const r = Number((e.target as HTMLSelectElement).value) as 3 | 4 | 5;
              onCommitBox({ ...box, quickEquip: { ...box.quickEquip, suitRarity: r, mainRarity: r } });
            }}
          >
            <option value={5}>5★</option>
            <option value={4}>4★</option>
            <option value={3}>3★</option>
          </select>
        </label>
        <label class="csim-inline-field">
          <span>{s.boxCapSuitLv}</span>
          <select
            class="csim-select csim-select--xs"
            value={normalizeSuitItemLevel(box.quickEquip.suitItemLevel)}
            onChange={(e) =>
              onCommitBox({
                ...box,
                quickEquip: {
                  ...box.quickEquip,
                  suitItemLevel: normalizeSuitItemLevel(Number((e.target as HTMLSelectElement).value)),
                },
              })
            }
          >
            <option value={70}>Lv.70</option>
            <option value={60}>Lv.60</option>
            <option value={40}>Lv.40</option>
            <option value={20}>Lv.20</option>
          </select>
        </label>
        <label class="csim-inline-field">
          <span>{s.equipSubRefineLabel}</span>
          <select
            class="csim-select csim-select--xs"
            value={box.quickEquip.suitRefineLevel}
            onChange={(e) => {
              const rf = Number((e.target as HTMLSelectElement).value) || 0;
              onCommitBox({ ...box, quickEquip: { ...box.quickEquip, suitRefineLevel: rf, mainRefineLevel: rf } });
            }}
          >
            {[0, 1, 2, 3, 4, 5].map((rf) => (
              <option key={rf} value={rf}>
                +{rf}
              </option>
            ))}
          </select>
        </label>
        <label class="csim-inline-field">
          <span>{s.equipEnchantLvLabel}</span>
          <select
            class="csim-select csim-select--xs"
            value={box.quickEquip.enchantLevel}
            onChange={(e) =>
              onCommitBox({
                ...box,
                quickEquip: { ...box.quickEquip, enchantLevel: Number((e.target as HTMLSelectElement).value) || 0 },
              })
            }
          >
            <option value={0}>Lv.0</option>
            <option value={1}>Lv.1</option>
            <option value={2}>Lv.2</option>
          </select>
        </label>
      </div>

      {/* 16 Suits Visual Grid */}
      <div class="csim-subcard csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <strong>
            {s.equipSuitLabel} ({ownedSuitSet.size}/{eq.suits.length})
          </strong>
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            onClick={() =>
              onCommitBox({
                ...box,
                quickEquip: {
                  ...box.quickEquip,
                  ownedSuitIds: allSuitsOwned ? [] : eq.suits.map((su) => su.suitId),
                },
              })
            }
          >
            {allSuitsOwned ? s.boxClearAllBtn : s.boxSelectAllBtn}
          </button>
        </div>
        <div class="csim-box-asset-grid">
          {eq.suits.map((su) => {
            const owned = ownedSuitSet.has(su.suitId);
            return (
              <button
                key={su.suitId}
                type="button"
                aria-pressed={owned}
                class={`csim-box-toggle-card ${owned ? 'is-owned' : ''}`}
                title={locale === 'zh' || locale === 'zhtw' ? su.descZh : su.descEn}
                onClick={() => toggleSuit(su.suitId)}
              >
                <EntityIcon
                  src={su.icon}
                  alt={su.names[locale]}
                  size={34}
                  rarity={box.quickEquip.suitRarity}
                  fit="contain"
                  fallbackText={su.names[locale]}
                  className={owned ? '' : 'is-dimmed'}
                />
                <span class="csim-box-toggle-card__name">{su.names[locale]}</span>
                <span class={`csim-box-own-dot ${owned ? 'is-owned' : ''}`} aria-hidden="true">
                  {owned ? '✓' : '+'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 29 Epiphanies Visual Grid */}
      <div class="csim-subcard csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <strong>
            {s.equipMainLabel} ({ownedMainSet.size}/{eq.mainGroups.length})
          </strong>
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            onClick={() =>
              onCommitBox({
                ...box,
                quickEquip: {
                  ...box.quickEquip,
                  ownedMainEquipIds: allMainsOwned ? [] : allMainIds,
                },
              })
            }
          >
            {allMainsOwned ? s.boxClearAllBtn : s.boxSelectAllBtn}
          </button>
        </div>
        <div class="csim-box-asset-grid csim-box-scroll-area">
          {eq.mainGroups.map((g) => {
            const eid = resolveMainEquipId(g);
            if (eid === null) return null;
            const owned = ownedMainSet.has(eid);
            return (
              <button
                key={g.key}
                type="button"
                aria-pressed={owned}
                class={`csim-box-toggle-card ${owned ? 'is-owned' : ''}`}
                title={locale === 'zh' || locale === 'zhtw' ? g.descZh : g.descEn}
                onClick={() => toggleMain(eid)}
              >
                <EntityIcon
                  src={g.icon}
                  alt={g.names[locale]}
                  size={34}
                  rarity={box.quickEquip.mainRarity}
                  fit="contain"
                  fallbackText={g.names[locale]}
                  className={owned ? '' : 'is-dimmed'}
                />
                <span class="csim-box-toggle-card__name">{g.names[locale]}</span>
                <span class={`csim-box-own-dot ${owned ? 'is-owned' : ''}`} aria-hidden="true">
                  {owned ? '✓' : '+'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
