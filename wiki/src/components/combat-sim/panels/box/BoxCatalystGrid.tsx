/**
 * Silver Palace Combat Simulator — Player Box: Reactor Catalysts Grid (Phase V3.1)
 *
 * Displays all 21 reactor catalysts grouped/filterable by the 8 official gem types
 * (`catalog.reactor.gemTypes`) with Wiki capsule icons, gem accent borders & synergy badges.
 */

import { useMemo, useState } from 'preact/hooks';
import type { PlayerBoxData } from '../../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../../data/combatSimCatalog';
import type { Locale } from '../../../../data/i18n';
import { withBase } from '../../../../data/paths';
import type { CombatSimStrings } from '../../../../data/combatSimStrings';
import { EntityIcon } from '../../ui/EntityIcon';
import { RarityStars } from '../../ui/RarityStars';

interface Props {
  readonly catalog: CombatSimEntityCatalog;
  readonly box: PlayerBoxData;
  readonly locale: Locale;
  readonly s: CombatSimStrings;
  readonly onCommitBox: (nextBox: PlayerBoxData) => void;
}

export function BoxCatalystGrid({ catalog, box, locale, s, onCommitBox }: Props) {
  const [gemFilter, setGemFilter] = useState<string>('all');

  const gemById = useMemo(
    () => new Map((catalog.reactor.gemTypes ?? []).map((g) => [g.id, g])),
    [catalog.reactor.gemTypes],
  );
  const synergyByKey = useMemo(
    () => new Map(catalog.reactor.synergyGroups.map((sg) => [sg.key, sg])),
    [catalog.reactor.synergyGroups],
  );
  const ownedSet = useMemo(() => new Set(box.ownedCatalystIds), [box.ownedCatalystIds]);

  const filteredCats = useMemo(
    () =>
      catalog.reactor.catalysts.filter(
        (c) => gemFilter === 'all' || String(c.gemType) === gemFilter,
      ),
    [catalog.reactor.catalysts, gemFilter],
  );

  const allFilteredOwned =
    filteredCats.length > 0 && filteredCats.every((c) => ownedSet.has(c.id));

  const toggleCat = (id: number) => {
    const next = ownedSet.has(id)
      ? box.ownedCatalystIds.filter((x) => x !== id)
      : [...box.ownedCatalystIds, id];
    onCommitBox({ ...box, ownedCatalystIds: next });
  };

  const handleBulk = (owned: boolean) => {
    const set = new Set(box.ownedCatalystIds);
    for (const c of filteredCats) {
      if (owned) set.add(c.id);
      else set.delete(c.id);
    }
    onCommitBox({ ...box, ownedCatalystIds: Array.from(set) });
  };

  return (
    <div class="csim-stack csim-stack--tight" data-testid="box-catalyst-grid">
      <div class="csim-box-filter-bar">
        <div class="csim-picker-filters" role="group">
          <button
            type="button"
            class={`csim-pill csim-pill--xs ${gemFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setGemFilter('all')}
          >
            {s.plazaFilterAll} ({catalog.reactor.catalysts.length})
          </button>
          {(catalog.reactor.gemTypes ?? []).map((gt) => (
            <button
              key={gt.id}
              type="button"
              class={`csim-pill csim-pill--xs ${gemFilter === String(gt.id) ? 'is-active' : ''}`}
              onClick={() => setGemFilter(String(gt.id))}
            >
              {gt.icon && (
                <img src={withBase(gt.icon)} alt="" width={13} height={13} loading="lazy" />
              )}
              <span>{gt.names[locale]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          class="csim-btn csim-btn--xs"
          disabled={filteredCats.length === 0}
          onClick={() => handleBulk(!allFilteredOwned)}
        >
          {allFilteredOwned ? s.boxClearAllBtn : s.boxSelectAllBtn}
        </button>
      </div>

      <div class="csim-box-asset-grid">
        {filteredCats.map((cat) => {
          const owned = ownedSet.has(cat.id);
          const gt = gemById.get(cat.gemType);
          const sg = cat.synergyGroup ? synergyByKey.get(cat.synergyGroup) : undefined;
          const accent = gt?.color ?? undefined;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={owned}
              class={`csim-box-toggle-card csim-box-cat-card ${owned ? 'is-owned' : ''}`}
              style={accent ? { borderLeftColor: accent } : undefined}
              title={locale === 'zh' || locale === 'zhtw' ? cat.descZh : cat.descEn}
              onClick={() => toggleCat(cat.id)}
            >
              <EntityIcon
                src={cat.icon}
                alt={cat.names[locale]}
                size={38}
                rarity={Math.min(5, cat.rarity)}
                fit="contain"
                fallbackText={cat.names[locale]}
                className={owned ? '' : 'is-dimmed'}
              />
              <div class="csim-box-char-meta">
                <strong class="csim-box-char-name">{cat.names[locale]}</strong>
                <div class="csim-row-gap csim-gap-xs csim-wrap">
                  <RarityStars rarity={Math.min(5, cat.rarity)} />
                  {sg && <span class="csim-badge">{sg.names[locale]}</span>}
                </div>
              </div>
              <span class={`csim-box-own-dot ${owned ? 'is-owned' : ''}`} aria-hidden="true">
                {owned ? '✓' : '+'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
