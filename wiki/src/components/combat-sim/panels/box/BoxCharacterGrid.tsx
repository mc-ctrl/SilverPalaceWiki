/**
 * Silver Palace Combat Simulator — Player Box: Character Archive Grid (Phase V3.1)
 *
 * Victorian specimen cards with Wiki square avatars, official element icons,
 * 2px rarity bars, element/rarity filters, bulk select/clear, and compact Lv/C/Sk controls.
 */

import { useMemo, useState } from 'preact/hooks';
import type { OwnedCharacterEntry, PlayerBoxData } from '../../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../../data/combatSimCatalog';
import type { Locale } from '../../../../data/i18n';
import { withBase } from '../../../../data/paths';
import type { CombatSimStrings } from '../../../../data/combatSimStrings';
import { ElementBadge } from '../../ui/ElementBadge';
import { EntityIcon } from '../../ui/EntityIcon';
import { RarityStars } from '../../ui/RarityStars';

interface Props {
  readonly catalog: CombatSimEntityCatalog;
  readonly box: PlayerBoxData;
  readonly locale: Locale;
  readonly s: CombatSimStrings;
  readonly capSkill: number;
  readonly onUpdateChar: (cid: string, patch: Partial<OwnedCharacterEntry>) => void;
  readonly onBulkOwned: (cids: readonly string[], owned: boolean) => void;
}

export function BoxCharacterGrid({
  catalog,
  box,
  locale,
  s,
  capSkill,
  onUpdateChar,
  onBulkOwned,
}: Props) {
  const [elemFilter, setElemFilter] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>('');

  const filteredChars = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.characters.filter((ch) => {
      if (elemFilter !== 'all' && String(ch.elementId) !== elemFilter) return false;
      if (rarityFilter !== 'all' && String(ch.rarity) !== rarityFilter) return false;
      if (!q) return true;
      const hay = `${ch.names[locale]} ${ch.names.zh} ${ch.names.en} ${ch.characterId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [catalog.characters, elemFilter, rarityFilter, query, locale]);

  const filteredIds = filteredChars.map((c) => c.characterId);
  const allFilteredOwned =
    filteredChars.length > 0 && filteredChars.every((c) => Boolean(box.characters[c.characterId]?.owned));

  return (
    <div class="csim-stack csim-stack--tight" data-testid="box-char-section">
      {/* Filter & Bulk Action Bar */}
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
            class={`csim-pill csim-pill--xs ${elemFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setElemFilter('all')}
          >
            {s.plazaFilterAll}
          </button>
          {(catalog.elements ?? []).map((el) => (
            <button
              key={el.id}
              type="button"
              class={`csim-pill csim-pill--xs ${elemFilter === String(el.id) ? 'is-active' : ''}`}
              title={el.names[locale]}
              onClick={() => setElemFilter(String(el.id))}
            >
              {el.colorIcon && (
                <img src={withBase(el.colorIcon)} alt="" width={13} height={13} loading="lazy" />
              )}
              <span>{el.names[locale]}</span>
            </button>
          ))}
        </div>
        <div class="csim-row-gap csim-wrap">
          {(['all', '5', '4'] as const).map((rf) => (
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
            disabled={filteredIds.length === 0}
            onClick={() => onBulkOwned(filteredIds, !allFilteredOwned)}
          >
            {allFilteredOwned ? s.boxClearAllBtn : s.boxSelectAllBtn}
          </button>
        </div>
      </div>

      {/* Character Archive Cards */}
      <div class="csim-box-char-grid" data-testid="box-char-grid">
        {filteredChars.map((ch) => {
          const entry = box.characters[ch.characterId];
          const owned = Boolean(entry?.owned);
          const skLv = entry?.skillLevels.basic ?? capSkill;
          const rar = Math.max(1, Math.min(5, Math.round(ch.rarity ?? 4)));
          return (
            <div
              key={ch.characterId}
              class={`csim-box-char-card csim-elem-${ch.elementId} ${owned ? 'is-owned' : ''}`}
              data-testid={`box-char-${ch.characterId}`}
            >
              <button
                type="button"
                class="csim-box-char-head"
                aria-pressed={owned}
                onClick={() => onUpdateChar(ch.characterId, { owned: !owned })}
              >
                <EntityIcon
                  src={ch.avatar}
                  alt={ch.names[locale]}
                  size={40}
                  rarity={ch.rarity}
                  fallbackText={ch.names[locale]}
                  className={owned ? '' : 'is-dimmed'}
                />
                <div class="csim-box-char-meta">
                  <strong class="csim-box-char-name" title={ch.names[locale]}>
                    {ch.names[locale]}
                  </strong>
                  <div class="csim-row-gap csim-gap-xs">
                    <ElementBadge elementId={ch.elementId} catalog={catalog} locale={locale} iconOnly />
                    <RarityStars rarity={ch.rarity} />
                  </div>
                </div>
                <span class={`csim-box-own-dot ${owned ? 'is-owned' : ''}`} aria-hidden="true">
                  {owned ? '✓' : '+'}
                </span>
              </button>

              {owned && (
                <div class="csim-box-char-inputs">
                  <label class="csim-mini-field">
                    <span>{s.boxStatLvShort}</span>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={entry?.level ?? 80}
                      class="csim-input-xs csim-mono"
                      onInput={(e) =>
                        onUpdateChar(ch.characterId, {
                          level: Math.max(1, Math.min(80, Number((e.target as HTMLInputElement).value) || 1)),
                        })
                      }
                    />
                  </label>
                  <label class="csim-mini-field">
                    <span>{s.boxStatConstShort}</span>
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={entry?.constellation ?? 0}
                      class="csim-input-xs csim-mono"
                      onInput={(e) =>
                        onUpdateChar(ch.characterId, {
                          constellation: Math.max(0, Math.min(6, Number((e.target as HTMLInputElement).value) || 0)),
                        })
                      }
                    />
                  </label>
                  <label class="csim-mini-field">
                    <span>{s.boxStatSkillShort}</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={skLv}
                      class="csim-input-xs csim-mono"
                      onInput={(e) => {
                        const v = Math.max(1, Math.min(10, Number((e.target as HTMLInputElement).value) || 1));
                        onUpdateChar(ch.characterId, {
                          skillLevels: { basic: v, skill: v, ult: v, chain: v },
                        });
                      }}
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
