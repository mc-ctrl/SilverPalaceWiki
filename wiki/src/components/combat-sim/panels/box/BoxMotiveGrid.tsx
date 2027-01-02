/**
 * Silver Palace Combat Simulator — Player Box: Motive Archive & Exact Instances Grid (Phase V3.1)
 *
 * - Quick Mode: 72 unique motives with Wiki rarity capsules, identity & rarity filters,
 *   toggle owned, refine R1–R5 & copy count.
 * - Exact Mode: Cardified motive instances with real localized names, icons, inline Lv/R
 *   editing, duplicate & delete, visual EntityPickerModal add flow — zero #ID & zero truncation.
 */

import { useMemo, useState } from 'preact/hooks';
import {
  clampBreakLevelForLevel,
  type ExactMotiveInstance,
  type OwnedMotiveEntry,
  type PlayerBoxData,
} from '../../../../combat/index.ts';
import type { CombatSimEntityCatalog, SimMotiveOption } from '../../../../data/combatSimCatalog';
import type { Locale } from '../../../../data/i18n';
import { withBase } from '../../../../data/paths';
import type { CombatSimStrings } from '../../../../data/combatSimStrings';
import { EntityIcon } from '../../ui/EntityIcon';
import {
  EntityPickerModal,
  type EntityPickerFilterGroup,
  type EntityPickerItem,
} from '../../ui/EntityPickerModal';
import { RarityStars } from '../../ui/RarityStars';

interface Props {
  readonly catalog: CombatSimEntityCatalog;
  readonly box: PlayerBoxData;
  readonly locale: Locale;
  readonly s: CombatSimStrings;
  readonly capLv: number;
  readonly capMotRef: number;
  readonly onCommitBox: (nextBox: PlayerBoxData) => void;
}

export function BoxMotiveGrid({
  catalog,
  box,
  locale,
  s,
  capLv,
  capMotRef,
  onCommitBox,
}: Props) {
  const [identityFilter, setIdentityFilter] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);

  const { allMotives, motiveById } = useMemo(() => {
    const map = new Map<number, SimMotiveOption>();
    for (const ch of catalog.characters) {
      for (const m of ch.motives) {
        if (!map.has(m.motiveId)) map.set(m.motiveId, m);
      }
    }
    const sorted = Array.from(map.values()).sort(
      (a, b) => b.rarity - a.rarity || a.motiveId - b.motiveId,
    );
    return { allMotives: sorted, motiveById: map };
  }, [catalog.characters]);

  const identityById = useMemo(
    () => new Map((catalog.identities ?? []).map((idDef) => [idDef.id, idDef])),
    [catalog.identities],
  );

  const filteredMotives = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMotives.filter((m) => {
      if (identityFilter !== 'all' && String(m.identityId ?? '') !== identityFilter) return false;
      if (rarityFilter !== 'all' && String(m.rarity) !== rarityFilter) return false;
      if (!q) return true;
      const hay = `${m.names[locale]} ${m.names.zh} ${m.names.en} ${m.motiveId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allMotives, identityFilter, rarityFilter, query, locale]);

  const pickerItems: EntityPickerItem[] = useMemo(
    () =>
      allMotives.map((m) => {
        const idDef = typeof m.identityId === 'number' ? identityById.get(m.identityId) : undefined;
        return {
          id: String(m.motiveId),
          name: m.names[locale],
          subtitle: idDef
            ? `${idDef.names[locale]} · ${s.exportStatAtkShort} ${m.baseAtk}`
            : `${s.exportStatAtkShort} ${m.baseAtk}`,
          icon: m.icon,
          rarity: m.rarity,
          fit: 'contain',
          searchText: `${m.names.zh} ${m.names.en}`,
          filterTags: {
            rarity: String(m.rarity),
            ...(m.identityId !== undefined ? { identity: String(m.identityId) } : {}),
          },
        };
      }),
    [allMotives, identityById, locale],
  );

  const pickerFilters: EntityPickerFilterGroup[] = useMemo(() => {
    const groups: EntityPickerFilterGroup[] = [
      {
        key: 'rarity',
        allLabel: s.plazaFilterAll,
        options: [
          { value: '5', label: '5★' },
          { value: '4', label: '4★' },
          { value: '3', label: '3★' },
        ],
      },
    ];
    if (catalog.identities && catalog.identities.length > 0) {
      groups.push({
        key: 'identity',
        allLabel: s.plazaFilterAll,
        options: catalog.identities.map((idDef) => ({
          value: String(idDef.id),
          label: idDef.names[locale],
          icon: idDef.icon,
        })),
      });
    }
    return groups;
  }, [catalog.identities, locale, s.plazaFilterAll]);

  const updateQuickMotive = (m: SimMotiveOption, patch: Partial<OwnedMotiveEntry>) => {
    const key = String(m.motiveId);
    const prev = box.motives[key] ?? {
      motiveId: m.motiveId,
      owned: false,
      count: 1,
      level: capLv,
      breakLevel: clampBreakLevelForLevel(capLv, 6, 'motive', m.maxBreakLevel),
      refineLevel: Math.min(capMotRef, m.maxRefineLevel),
    };
    onCommitBox({
      ...box,
      motives: {
        ...box.motives,
        [key]: { ...prev, ...patch },
      },
    });
  };

  const handleBulkOwned = (owned: boolean) => {
    const nextMotives = { ...box.motives };
    for (const m of filteredMotives) {
      const key = String(m.motiveId);
      const prev = nextMotives[key] ?? {
        motiveId: m.motiveId,
        owned: false,
        count: 1,
        level: capLv,
        breakLevel: clampBreakLevelForLevel(capLv, 6, 'motive', m.maxBreakLevel),
        refineLevel: Math.min(capMotRef, m.maxRefineLevel),
      };
      nextMotives[key] = { ...prev, owned };
    }
    onCommitBox({ ...box, motives: nextMotives });
  };

  const addExactMotive = (motiveId: number, template?: ExactMotiveInstance) => {
    const m = motiveById.get(motiveId);
    const maxBrk = m?.maxBreakLevel ?? 7;
    const maxRef = m?.maxRefineLevel ?? 5;
    const lv = template?.level ?? capLv;
    const next: ExactMotiveInstance = {
      instanceId: `mot_${motiveId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      motiveId,
      level: lv,
      breakLevel: clampBreakLevelForLevel(lv, template?.breakLevel ?? 6, 'motive', maxBrk),
      refineLevel: Math.min(maxRef, Math.max(1, template?.refineLevel ?? capMotRef)),
    };
    onCommitBox({ ...box, exactMotives: [...box.exactMotives, next] });
  };

  const updateExactMotive = (instanceId: string, patch: Partial<ExactMotiveInstance>) => {
    onCommitBox({
      ...box,
      exactMotives: box.exactMotives.map((inst) => {
        if (inst.instanceId !== instanceId) return inst;
        const m = motiveById.get(inst.motiveId);
        const nextLv = patch.level ?? inst.level;
        return {
          ...inst,
          ...patch,
          breakLevel: clampBreakLevelForLevel(
            nextLv,
            patch.breakLevel ?? inst.breakLevel,
            'motive',
            m?.maxBreakLevel ?? 7,
          ),
        };
      }),
    });
  };

  if (box.mode === 'exact') {
    const q = query.trim().toLowerCase();
    const filteredExact = box.exactMotives.filter((inst) => {
      const m = motiveById.get(inst.motiveId);
      if (rarityFilter !== 'all' && String(m?.rarity ?? '') !== rarityFilter) return false;
      if (!q) return true;
      const hay = `${m?.names[locale] ?? ''} ${m?.names.zh ?? ''} ${m?.names.en ?? ''} ${inst.motiveId}`.toLowerCase();
      return hay.includes(q);
    });

    return (
      <div class="csim-stack csim-stack--tight" data-testid="box-exact-motives">
        <div class="csim-box-filter-bar">
          <input
            type="search"
            class="csim-picker-search csim-box-search"
            placeholder={s.boxSearchPlaceholder}
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          <div class="csim-row-gap csim-wrap">
            {(['all', '5', '4', '3'] as const).map((rf) => (
              <button
                key={rf}
                type="button"
                class={`csim-pill csim-pill--xs ${rarityFilter === rf ? 'is-active' : ''}`}
                onClick={() => setRarityFilter(rf)}
              >
                {rf === 'all' ? s.plazaFilterAll : `${rf}★`}
              </button>
            ))}
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              data-testid="box-add-exact-motive"
              onClick={() => setPickerOpen(true)}
            >
              + {s.boxAddInstanceBtn}
            </button>
          </div>
        </div>

        {filteredExact.length === 0 ? (
          <p class="csim-muted csim-subtext">{s.boxNoInstances}</p>
        ) : (
          <div class="csim-box-exact-grid csim-box-scroll-area">
            {filteredExact.map((inst) => {
              const m = motiveById.get(inst.motiveId);
              const name = m?.names[locale] ?? `#${inst.motiveId}`;
              const maxRef = m?.maxRefineLevel ?? 5;
              return (
                <div key={inst.instanceId} class="csim-box-inst-card">
                  <EntityIcon
                    src={m?.icon}
                    alt={name}
                    size={38}
                    rarity={m?.rarity}
                    fit="contain"
                    fallbackText={name}
                  />
                  <div class="csim-box-inst-body">
                    <div class="csim-row-between csim-gap-xs">
                      <strong class="csim-truncate" title={name}>{name}</strong>
                      <RarityStars rarity={m?.rarity} />
                    </div>
                    <div class="csim-row-gap csim-gap-xs csim-wrap">
                      <label class="csim-mini-field">
                        <span>{s.boxStatLvShort}</span>
                        <input
                          type="number"
                          min={1}
                          max={80}
                          value={inst.level}
                          class="csim-input-xs csim-mono"
                          onInput={(e) =>
                            updateExactMotive(inst.instanceId, {
                              level: Math.max(1, Math.min(80, Number((e.target as HTMLInputElement).value) || 1)),
                            })
                          }
                        />
                      </label>
                      <label class="csim-mini-field">
                        <span>{s.boxStatRefineShort}</span>
                        <select
                          class="csim-select csim-select--xs"
                          value={inst.refineLevel}
                          onChange={(e) =>
                            updateExactMotive(inst.instanceId, {
                              refineLevel: Number((e.target as HTMLSelectElement).value) || 1,
                            })
                          }
                        >
                          {Array.from({ length: maxRef }, (_, i) => i + 1).map((rf) => (
                            <option key={rf} value={rf}>
                              R{rf}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        class="csim-btn csim-btn--ghost csim-btn--xs"
                        title={s.boxDuplicateInstanceBtn}
                        onClick={() => addExactMotive(inst.motiveId, inst)}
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
                            exactMotives: box.exactMotives.filter((x) => x.instanceId !== inst.instanceId),
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <EntityPickerModal
          open={pickerOpen}
          title={s.boxExactMotivesHeading}
          items={pickerItems}
          filters={pickerFilters}
          searchPlaceholder={s.boxSearchPlaceholder}
          closeLabel={s.closeBtn}
          testId="box-motive-picker"
          onSelect={(id) => {
            if (id) addExactMotive(Number(id));
          }}
          onClose={() => setPickerOpen(false)}
        />
      </div>
    );
  }

  const allFilteredOwned =
    filteredMotives.length > 0 &&
    filteredMotives.every((m) => Boolean(box.motives[String(m.motiveId)]?.owned));

  return (
    <div class="csim-stack csim-stack--tight" data-testid="box-motive-grid">
      <div class="csim-box-filter-bar">
        <input
          type="search"
          class="csim-picker-search csim-box-search"
          placeholder={s.boxSearchPlaceholder}
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        />
        <div class="csim-picker-filters" role="group">
          <button
            type="button"
            class={`csim-pill csim-pill--xs ${identityFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setIdentityFilter('all')}
          >
            {s.plazaFilterAll}
          </button>
          {(catalog.identities ?? []).map((idDef) => (
            <button
              key={idDef.id}
              type="button"
              class={`csim-pill csim-pill--xs ${identityFilter === String(idDef.id) ? 'is-active' : ''}`}
              onClick={() => setIdentityFilter(String(idDef.id))}
            >
              {idDef.icon && (
                <img src={withBase(idDef.icon)} alt="" width={13} height={13} loading="lazy" />
              )}
              <span>{idDef.names[locale]}</span>
            </button>
          ))}
        </div>
        <div class="csim-row-gap csim-wrap">
          {(['all', '5', '4', '3'] as const).map((rf) => (
            <button
              key={rf}
              type="button"
              class={`csim-pill csim-pill--xs ${rarityFilter === rf ? 'is-active' : ''}`}
              onClick={() => setRarityFilter(rf)}
            >
              {rf === 'all' ? s.plazaFilterAll : `${rf}★`}
            </button>
          ))}
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            disabled={filteredMotives.length === 0}
            onClick={() => handleBulkOwned(!allFilteredOwned)}
          >
            {allFilteredOwned ? s.boxClearAllBtn : s.boxSelectAllBtn}
          </button>
        </div>
      </div>

      <div class="csim-box-asset-grid csim-box-scroll-area">
        {filteredMotives.map((m) => {
          const entry = box.motives[String(m.motiveId)];
          const owned = Boolean(entry?.owned);
          const rar = Math.max(1, Math.min(5, Math.round(m.rarity)));
          const idDef = typeof m.identityId === 'number' ? identityById.get(m.identityId) : undefined;
          return (
            <div
              key={m.motiveId}
              class={`csim-box-char-card ${owned ? 'is-owned' : ''}`}
              data-testid={`box-motive-${m.motiveId}`}
            >
              <button
                type="button"
                class="csim-box-char-head"
                aria-pressed={owned}
                onClick={() => updateQuickMotive(m, { owned: !owned })}
              >
                <EntityIcon
                  src={m.icon}
                  alt={m.names[locale]}
                  size={38}
                  rarity={m.rarity}
                  fit="contain"
                  fallbackText={m.names[locale]}
                  className={owned ? '' : 'is-dimmed'}
                />
                <div class="csim-box-char-meta">
                  <strong class="csim-box-char-name" title={m.names[locale]}>
                    {m.names[locale]}
                  </strong>
                  <div class="csim-row-gap csim-gap-xs">
                    <RarityStars rarity={m.rarity} />
                    {idDef && <span class="csim-muted csim-subtext">{idDef.names[locale]}</span>}
                  </div>
                </div>
                <span class={`csim-box-own-dot ${owned ? 'is-owned' : ''}`} aria-hidden="true">
                  {owned ? '✓' : '+'}
                </span>
              </button>
              {owned && (
                <div class="csim-box-char-inputs">
                  <label class="csim-mini-field">
                    <span>{s.boxStatRefineShort}</span>
                    <select
                      class="csim-select csim-select--xs"
                      value={entry?.refineLevel ?? 1}
                      onChange={(e) =>
                        updateQuickMotive(m, {
                          refineLevel: Number((e.target as HTMLSelectElement).value) || 1,
                        })
                      }
                    >
                      {Array.from({ length: m.maxRefineLevel }, (_, i) => i + 1).map((rf) => (
                        <option key={rf} value={rf}>
                          R{rf}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label class="csim-mini-field">
                    <span>×</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={entry?.count ?? 1}
                      class="csim-input-xs csim-mono"
                      onInput={(e) =>
                        updateQuickMotive(m, {
                          count: Math.max(1, Math.min(8, Number((e.target as HTMLInputElement).value) || 1)),
                        })
                      }
                    />
                  </label>
                </div>
              )}
              <span class={`csim-rarity-bar csim-rarity-bar--${rar}`} aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
