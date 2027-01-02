/**
 * Silver Palace Combat Simulator — Reusable Visual Entity Picker Modal (Phase V1)
 *
 * Powers icon-rich grid picking with keyword search & pill filters for Characters,
 * Motives, Equipment Suits, Epiphanies, Reactor Catalysts, and Enemies.
 */

import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { withBase } from '../../../data/paths';
import { EntityIcon } from './EntityIcon';
import { RarityStars } from './RarityStars';

export interface EntityPickerFilterOption {
  readonly value: string;
  readonly label: string;
  readonly icon?: string | null;
}

export interface EntityPickerFilterGroup {
  readonly key: string;
  readonly allLabel: string;
  readonly options: readonly EntityPickerFilterOption[];
}

export interface EntityPickerItem {
  readonly id: string;
  readonly name: string;
  readonly subtitle?: string;
  readonly icon?: string | null;
  readonly rarity?: number | null;
  readonly fit?: 'cover' | 'contain';
  readonly monoPlate?: boolean;
  readonly disabled?: boolean;
  readonly badge?: string;
  readonly searchText?: string;
  readonly filterTags?: Readonly<Record<string, string>>;
}

export interface EntityPickerModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly items: readonly EntityPickerItem[];
  readonly selectedId?: string | null;
  readonly filters?: readonly EntityPickerFilterGroup[];
  readonly searchPlaceholder?: string;
  readonly emptyText?: string;
  readonly closeLabel?: string;
  readonly allowNoneLabel?: string;
  readonly testId?: string;
  readonly onSelect: (id: string | null) => void;
  readonly onClose: () => void;
}

export function EntityPickerModal({
  open,
  title,
  items,
  selectedId,
  filters,
  searchPlaceholder = 'Search…',
  emptyText = '—',
  closeLabel = 'Close',
  allowNoneLabel,
  testId = 'entity-picker-modal',
  onSelect,
  onClose,
}: EntityPickerModalProps) {
  const [query, setQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<Readonly<Record<string, string>>>({});
  const searchRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveFilters({});
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      for (const [fk, fv] of Object.entries(activeFilters)) {
        if (fv && fv !== 'all' && it.filterTags?.[fk] !== fv) return false;
      }
      if (!q) return true;
      const hay = `${it.name} ${it.subtitle ?? ''} ${it.searchText ?? ''} ${it.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query, activeFilters]);

  if (!open) return null;

  return (
    <div
      class="csim-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="csim-modal csim-picker-modal csim-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
      >
        <div class="csim-picker-head">
          <h3 class="csim-card__title">{title}</h3>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid={`${testId}-close`}
            onClick={onClose}
          >
            ✕ {closeLabel}
          </button>
        </div>

        <div class="csim-picker-controls">
          <input
            ref={searchRef}
            type="search"
            class="csim-picker-search"
            placeholder={searchPlaceholder}
            value={query}
            data-testid={`${testId}-search`}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          {filters?.map((grp) => {
            const curVal = activeFilters[grp.key] ?? 'all';
            return (
              <div key={grp.key} class="csim-picker-filters" role="group">
                <button
                  type="button"
                  class={`csim-pill csim-pill--xs ${curVal === 'all' ? 'is-active' : ''}`}
                  onClick={() => setActiveFilters((prev) => ({ ...prev, [grp.key]: 'all' }))}
                >
                  {grp.allLabel}
                </button>
                {grp.options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    class={`csim-pill csim-pill--xs ${curVal === opt.value ? 'is-active' : ''}`}
                    onClick={() => setActiveFilters((prev) => ({ ...prev, [grp.key]: opt.value }))}
                  >
                    {opt.icon && (
                      <img
                        src={withBase(opt.icon)}
                        alt=""
                        width={13}
                        height={13}
                        style={{ objectFit: 'contain' }}
                      />
                    )}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>

        <div class="csim-picker-body">
          <div class="csim-picker-grid">
            {allowNoneLabel && (
              <button
                type="button"
                class={`csim-picker-item ${!selectedId ? 'is-selected' : ''}`}
                data-testid={`${testId}-item-none`}
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
              >
                <EntityIcon size={40} fallbackText="—" />
                <div class="csim-picker-item__info">
                  <span class="csim-picker-item__title">{allowNoneLabel}</span>
                </div>
              </button>
            )}
            {filteredItems.map((it) => {
              const isSel = selectedId === it.id;
              const rar =
                typeof it.rarity === 'number'
                  ? Math.max(1, Math.min(5, Math.round(it.rarity)))
                  : null;
              return (
                <button
                  key={it.id}
                  type="button"
                  disabled={it.disabled}
                  class={`csim-picker-item ${isSel ? 'is-selected' : ''}`}
                  data-testid={`${testId}-item-${it.id}`}
                  onClick={() => {
                    onSelect(it.id);
                    onClose();
                  }}
                >
                  <EntityIcon
                    src={it.icon}
                    size={40}
                    rarity={it.rarity}
                    fit={it.fit ?? 'cover'}
                    monoPlate={it.monoPlate}
                    fallbackText={it.name}
                  />
                  <div class="csim-picker-item__info">
                    <span class="csim-picker-item__title" title={it.name}>
                      {it.name}
                    </span>
                    <div class="csim-row-gap csim-gap-xs">
                      <RarityStars rarity={it.rarity} />
                      {it.badge && <span class="csim-badge">{it.badge}</span>}
                    </div>
                    {it.subtitle && (
                      <span class="csim-picker-item__sub" title={it.subtitle}>
                        {it.subtitle}
                      </span>
                    )}
                  </div>
                  {rar && <span class={`csim-picker-item__bar csim-rarity-bar--${rar}`} />}
                </button>
              );
            })}
          </div>
          {filteredItems.length === 0 && <p class="csim-empty">{emptyText}</p>}
        </div>
      </div>
    </div>
  );
}
