/**
 * Silver Palace Combat Simulator — Resource Rules & Liquid Silver Reactor Panel (A1 / B1 / V3.3)
 *
 * Upgraded with Wiki catalyst icons (`.cap-{rarity}`), gem-type colored accents,
 * localized synergy labels, and an 8-gem-type filterable `EntityPickerModal`.
 */

import { useMemo, useState } from 'preact/hooks';
import {
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  DEFAULT_REACTOR_SLOT_COSTS,
  computeMemberReactorPower,
  computeTeamReactorPower,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';
import { EntityIcon } from '../ui/EntityIcon';
import {
  EntityPickerModal,
  type EntityPickerFilterGroup,
  type EntityPickerItem,
} from '../ui/EntityPickerModal';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function ResourceRulesPanel({ store }: { readonly store: CombatWorkbenchStore }) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  if (!sc) return null;

  return (
    <div class="csim-subcard csim-stack csim-stack--tight" data-testid="resource-rules-panel">
      <span class="csim-section-label">{s.resourceRulesHeading}</span>
      <div class="csim-field-grid csim-field-grid--2">
        <label class="csim-field">
          <span>{s.resourcePolicyLabel}</span>
          <select
            data-testid="resource-policy-select"
            value={sc.resourcePolicy ?? 'strict'}
            onChange={(e) => {
              const val = (e.target as HTMLSelectElement).value as 'strict' | 'free_sandbox';
              store.updateScenario((prev) => ({
                ...prev,
                resourcePolicy: val === 'strict' ? undefined : val,
              }));
            }}
          >
            <option value="strict">{s.resourcePolicyStrict}</option>
            <option value="free_sandbox">{s.resourcePolicySandbox}</option>
          </select>
        </label>
        <label class="csim-field">
          <span>{s.reactorModeLabel}</span>
          <select
            data-testid="reactor-mode-select"
            value={sc.reactorMode ?? 'personal'}
            onChange={(e) => {
              const val = (e.target as HTMLSelectElement).value as 'personal' | 'shared_hilbert';
              store.updateScenario((prev) => ({
                ...prev,
                reactorMode: val === 'personal' ? undefined : val,
                initialSharedReactorEnergy:
                  val === 'shared_hilbert' ? (prev.initialSharedReactorEnergy ?? 50) : undefined,
              }));
            }}
          >
            <option value="personal">{s.reactorModePersonal}</option>
            <option value="shared_hilbert">{s.reactorModeShared}</option>
          </select>
        </label>
      </div>
      {sc.reactorMode === 'shared_hilbert' && (
        <div class="csim-row-between">
          <label class="csim-field csim-field--grow">
            <span>{s.sharedReactorInitLabel} (0–100)</span>
            <input
              type="number"
              min={0}
              max={100}
              step="1"
              data-testid="shared-reactor-init-input"
              value={sc.initialSharedReactorEnergy ?? 50}
              onInput={(e) => {
                const n = Math.max(0, Math.min(100, Number((e.target as HTMLInputElement).value) || 0));
                store.updateScenario((prev) => ({
                  ...prev,
                  initialSharedReactorEnergy: n,
                }));
              }}
            />
          </label>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              onClick={() => store.updateScenario((prev) => ({ ...prev, initialSharedReactorEnergy: 50 }))}
            >
              50
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              onClick={() => store.updateScenario((prev) => ({ ...prev, initialSharedReactorEnergy: 100 }))}
            >
              {s.resourceFillFullBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReactorPanel({ store, catalog }: Props) {
  const [pickerCharId, setPickerCharId] = useState<string | null>(null);
  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const isZhLike = locale === 'zh' || locale === 'zhtw';

  const gemById = useMemo(
    () => new Map((catalog.reactor.gemTypes ?? []).map((g) => [g.id, g])),
    [catalog.reactor.gemTypes],
  );
  const synergyByKey = useMemo(
    () => new Map(catalog.reactor.synergyGroups.map((sg) => [sg.key, sg])),
    [catalog.reactor.synergyGroups],
  );

  if (!sc || catalog.reactor.catalysts.length === 0) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const reactorCfg = sc.reactor;
  const isEnabled = Boolean(reactorCfg?.enabled);
  const byChar = reactorCfg?.equippedByCharacter ?? {};
  const catById = new Map(catalog.reactor.catalysts.map((c) => [c.id, c]));
  const partyEquippedIds = new Set<number>();
  for (const m of sc.roster) {
    for (const cid of byChar[m.characterId] ?? []) partyEquippedIds.add(cid);
  }
  const maxPerChar = catalog.reactor.maxPerCharacter;
  const slotCosts =
    catalog.reactor.slotCosts.length > 0
      ? catalog.reactor.slotCosts
      : DEFAULT_REACTOR_SLOT_COSTS;
  const defaultMaxPower =
    catalog.reactor.maxTeamPower ?? DEFAULT_REACTOR_MAX_TEAM_POWER;
  const maxTeamPower =
    reactorCfg?.maxTeamPower !== undefined ? reactorCfg.maxTeamPower : defaultMaxPower;
  const rosterIds = sc.roster.map((m) => m.characterId);
  const usedTeamPower = computeTeamReactorPower(byChar, rosterIds, slotCosts).totalPower;
  const isOverPower = maxTeamPower > 0 && usedTeamPower > maxTeamPower;
  const totalEquipped = Array.from(partyEquippedIds).length;
  const prereqMap = catalog.reactor.prerequisites ?? {};

  const setCharCatalysts = (charId: string, nextIds: readonly number[]) => {
    store.updateScenario((prev) => {
      const prevByChar = { ...(prev.reactor?.equippedByCharacter ?? {}) };
      if (nextIds.length > 0) prevByChar[charId] = [...nextIds];
      else delete prevByChar[charId];
      return {
        ...prev,
        reactor: {
          enabled: prev.reactor?.enabled ?? true,
          equippedByCharacter: prevByChar,
          ...(prev.reactor?.maxTeamPower !== undefined
            ? { maxTeamPower: prev.reactor.maxTeamPower }
            : {}),
        },
      };
    });
  };

  const setMaxTeamPower = (nextCap: number) => {
    store.updateScenario((prev) => ({
      ...prev,
      reactor: {
        enabled: prev.reactor?.enabled ?? true,
        equippedByCharacter: prev.reactor?.equippedByCharacter ?? {},
        maxTeamPower: nextCap,
      },
    }));
  };

  const pickerItems: EntityPickerItem[] = catalog.reactor.catalysts.map((cat) => {
    const sg = cat.synergyGroup ? synergyByKey.get(cat.synergyGroup) : undefined;
    const equippedElsewhere = partyEquippedIds.has(cat.id);
    return {
      id: String(cat.id),
      name: cat.names[locale],
      subtitle: isZhLike ? cat.descZh : cat.descEn,
      icon: cat.icon,
      rarity: Math.min(5, cat.rarity),
      fit: 'contain',
      disabled: equippedElsewhere,
      badge: equippedElsewhere
        ? s.reactorEquippedBadge
        : sg?.names[locale],
      searchText: `${cat.names.zh} ${cat.names.en}`,
      filterTags: {
        gem: String(cat.gemType),
      },
    };
  });

  const pickerFilters: EntityPickerFilterGroup[] = catalog.reactor.gemTypes?.length
    ? [
        {
          key: 'gem',
          allLabel: s.plazaFilterAll,
          options: catalog.reactor.gemTypes.map((gt) => ({
            value: String(gt.id),
            label: gt.names[locale],
            icon: gt.icon,
          })),
        },
      ]
    : [];

  return (
    <details
      class="csim-subcard csim-reactor-box"
      open={isEnabled}
      data-testid="reactor-plugin-panel"
    >
      <summary class="csim-reactor-summary">
        <span class="csim-row-gap">
          <span class="csim-disclosure-chevron" aria-hidden="true">▸</span>
          <span class="csim-section-label">{s.reactorHeading}</span>
        </span>
        {isEnabled && (
          <span
            class={`csim-badge ${isOverPower ? 'csim-badge--crimson' : 'csim-badge--ok'}`}
            data-testid="reactor-power-summary-badge"
          >
            {s.reactorOnSummaryFmt
              .replace('{count}', String(totalEquipped))
              .replace('{power}', String(usedTeamPower))
              .replace('{cap}', maxTeamPower === 0 ? '∞' : String(maxTeamPower))}
          </span>
        )}
      </summary>

      <div class="csim-stack csim-stack--tight">
        <label class="csim-checkbox">
          <input
            type="checkbox"
            checked={isEnabled}
            data-testid="reactor-enable-checkbox"
            onChange={(e) => {
              const checked = (e.target as HTMLInputElement).checked;
              store.updateScenario((prev) => ({
                ...prev,
                reactor: checked
                  ? {
                      enabled: true,
                      equippedByCharacter: prev.reactor?.equippedByCharacter ?? {},
                      ...(prev.reactor?.maxTeamPower !== undefined
                        ? { maxTeamPower: prev.reactor.maxTeamPower }
                        : {}),
                    }
                  : prev.reactor?.equippedByCharacter &&
                      Object.keys(prev.reactor.equippedByCharacter).length > 0
                    ? {
                        enabled: false,
                        equippedByCharacter: prev.reactor.equippedByCharacter,
                        ...(prev.reactor?.maxTeamPower !== undefined
                          ? { maxTeamPower: prev.reactor.maxTeamPower }
                          : {}),
                      }
                    : undefined,
              }));
            }}
          />
          <span>{s.reactorEnableToggle}</span>
        </label>

        {!isEnabled ? (
          <p class="csim-equip-desc">{s.reactorDisabledHint}</p>
        ) : (
          <>
            <div class="csim-reactor-power-bar" data-testid="reactor-power-bar">
              <div class="csim-row-between">
                <span class="csim-equip-sublabel csim-mono">
                  {s.reactorPowerUsedFmt
                    .replace('{used}', String(usedTeamPower))
                    .replace('{max}', maxTeamPower === 0 ? '∞' : String(maxTeamPower))}
                </span>
                <select
                  class="csim-reactor-select csim-reactor-cap-select"
                  aria-label={s.reactorPowerCapLabel}
                  data-testid="reactor-power-cap-select"
                  value={String(maxTeamPower)}
                  onChange={(e) => {
                    const v = Number((e.target as HTMLSelectElement).value);
                    if (Number.isFinite(v) && v >= 0) setMaxTeamPower(v);
                  }}
                >
                  <option value="1">
                    {s.reactorPowerWlFmt.replace('{wl}', '1').replace('{max}', '1')}
                  </option>
                  <option value="3">
                    {s.reactorPowerWlFmt.replace('{wl}', '2').replace('{max}', '3')}
                  </option>
                  <option value="7">
                    {s.reactorPowerWlFmt.replace('{wl}', '3').replace('{max}', '7')}
                  </option>
                  <option value="14">
                    {s.reactorPowerWlFmt.replace('{wl}', '4–7').replace('{max}', '14')}
                  </option>
                  <option value="0">{s.reactorPowerUnlimited}</option>
                </select>
              </div>
              {maxTeamPower > 0 && (
                <div class="csim-power-track" aria-hidden="true">
                  <div
                    class={`csim-power-fill ${isOverPower ? 'is-over' : ''}`}
                    style={{
                      width: `${Math.min(100, (usedTeamPower / maxTeamPower) * 100)}%`,
                    }}
                  />
                </div>
              )}
              <p class="csim-equip-desc">{s.reactorEquippedElsewhereHint}</p>
            </div>

            <div class="csim-synergy-strip">
              {catalog.reactor.synergyGroups.map((sg) => {
                const matched = sg.catalystIds.filter((id) => partyEquippedIds.has(id));
                const active = partyEquippedIds.has(sg.coreId) && matched.length >= 2;
                return (
                  <span
                    key={sg.key}
                    class={`csim-synergy-pill ${active ? 'is-active' : ''}`}
                    title={`${sg.names[locale]} (${matched.length}/${sg.catalystIds.length})`}
                  >
                    {sg.names[locale]} {matched.length}/{sg.catalystIds.length}
                    {active ? ` · ${s.reactorSynergyActive}` : ''}
                  </span>
                );
              })}
            </div>

            {sc.roster.map((member) => {
              const cEntry = charById.get(member.characterId);
              const equipped = byChar[member.characterId] ?? [];
              const eqSet = new Set(equipped);
              const charPower = computeMemberReactorPower(equipped.length, slotCosts);
              const nextSlotCost =
                equipped.length < maxPerChar
                  ? (slotCosts[equipped.length] ?? slotCosts[slotCosts.length - 1] ?? 4)
                  : 0;
              const wouldExceedCap =
                maxTeamPower > 0 && usedTeamPower + nextSlotCost > maxTeamPower;
              return (
                <div
                  key={member.characterId}
                  class="csim-stack csim-stack--tight csim-reactor-char"
                >
                  <div class="csim-row-between">
                    <span class="csim-row-gap csim-gap-xs">
                      <EntityIcon
                        src={cEntry?.avatar}
                        size={22}
                        rarity={cEntry?.rarity}
                        fallbackText={cEntry?.names[locale] ?? member.characterId}
                      />
                      <strong class="csim-equip-sublabel">
                        {cEntry?.names[locale] ?? `#${member.characterId}`}
                      </strong>
                    </span>
                    <span class="csim-muted csim-mono">
                      {s.reactorSlotLimitFmt
                        .replace('{n}', String(equipped.length))
                        .replace('{max}', String(maxPerChar))}{' '}
                      · {s.reactorPowerShortFmt.replace('{power}', String(charPower))}
                    </span>
                  </div>
                  {equipped.length > 0 && (
                    <div class="csim-reactor-pills">
                      {equipped.map((catId) => {
                        const cat = catById.get(catId);
                        const gt = cat ? gemById.get(cat.gemType) : undefined;
                        const sg = cat?.synergyGroup ? synergyByKey.get(cat.synergyGroup) : undefined;
                        const reqCoreId = prereqMap[String(catId)];
                        const missingCore =
                          reqCoreId !== undefined && !eqSet.has(reqCoreId);
                        return (
                          <span
                            key={catId}
                            class={`csim-reactor-pill ${missingCore ? 'is-warn' : ''}`}
                            style={gt?.color ? { borderLeft: `3px solid ${gt.color}` } : undefined}
                            title={
                              cat
                                ? isZhLike
                                  ? cat.descZh
                                  : cat.descEn
                                : String(catId)
                            }
                          >
                            <EntityIcon
                              src={cat?.icon}
                              size={24}
                              rarity={cat ? Math.min(5, cat.rarity) : null}
                              fit="contain"
                              fallbackText="C"
                            />
                            <span class="csim-truncate">
                              {cat ? cat.names[locale] : `#${catId}`}
                            </span>
                            {sg && <span class="csim-badge">{sg.names[locale]}</span>}
                            {missingCore && (
                              <span class="csim-badge csim-badge--crimson">
                                {s.reactorMissingPrereqBadge}
                              </span>
                            )}
                            <button
                              type="button"
                              class="csim-btn csim-btn--ghost csim-btn--xs"
                              aria-label={s.cmdDeleteBtn}
                              onClick={() =>
                                setCharCatalysts(
                                  member.characterId,
                                  equipped.filter((x) => x !== catId),
                                )
                              }
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {equipped.length < maxPerChar && (
                    <>
                      <div class="csim-row-gap">
                        <button
                          type="button"
                          class="csim-btn csim-btn--xs csim-btn--brass"
                          disabled={wouldExceedCap}
                          data-testid={`reactor-picker-btn-${member.characterId}`}
                          onClick={() => setPickerCharId(member.characterId)}
                        >
                          + {s.pickerOpenBtn}
                        </button>
                        <select
                          class="csim-reactor-select"
                          data-testid={`reactor-add-${member.characterId}`}
                          disabled={wouldExceedCap}
                          value=""
                          onChange={(e) => {
                            const raw = (e.target as HTMLSelectElement).value;
                            if (!raw) return;
                            const catId = Number(raw);
                            if (!partyEquippedIds.has(catId)) {
                              setCharCatalysts(member.characterId, [...equipped, catId]);
                            }
                            (e.target as HTMLSelectElement).value = '';
                          }}
                        >
                          <option value="">
                            {s.reactorAddCatalyst} (
                            {s.reactorNextSlotCostFmt.replace('{cost}', String(nextSlotCost))})
                          </option>
                          {catalog.reactor.catalysts
                            .filter((c) => !partyEquippedIds.has(c.id))
                            .map((cat) => {
                              const sg = cat.synergyGroup
                                ? synergyByKey.get(cat.synergyGroup)
                                : undefined;
                              return (
                                <option key={cat.id} value={cat.id}>
                                  {Math.min(5, cat.rarity)}★ {cat.names[locale]}
                                  {sg ? ` [${sg.names[locale]}]` : ''}
                                </option>
                              );
                            })}
                        </select>
                      </div>
                      {wouldExceedCap && (
                        <p class="csim-equip-desc csim-text-warn">
                          {s.reactorPowerExceededHint}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      <EntityPickerModal
        open={pickerCharId !== null}
        title={s.reactorAddCatalyst}
        items={pickerItems}
        filters={pickerFilters}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        testId="reactor-catalyst-picker"
        onSelect={(id) => {
          if (!id || !pickerCharId) return;
          const catId = Number(id);
          const cur = byChar[pickerCharId] ?? [];
          if (!partyEquippedIds.has(catId) && cur.length < maxPerChar) {
            setCharCatalysts(pickerCharId, [...cur, catId]);
          }
        }}
        onClose={() => setPickerCharId(null)}
      />
    </details>
  );
}
