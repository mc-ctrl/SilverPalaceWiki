/**
 * Silver Palace Combat Simulator — Accessible Per-Source Panel Provenance Modal (Phase A3 / B1)
 */

import { useEffect } from 'preact/hooks';
import type { PanelAttributeBreakdown } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { formatPanelSourceLabel } from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

export interface InspectedPanelTarget {
  readonly characterId: string;
  readonly attr: string;
  readonly label: string;
}

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly inspected: InspectedPanelTarget;
  readonly onClose: () => void;
}

export function StatBreakdownModal({ store, catalog, inspected, onClose }: Props) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const panelObj = res?.actorPanels[inspected.characterId];
  const bd: PanelAttributeBreakdown | undefined = panelObj?.breakdowns?.[inspected.attr];
  const actorName =
    catalog.characters.find((c) => c.characterId === inspected.characterId)?.names[locale] ??
    `#${inspected.characterId}`;
  const isBreakDefFlat = inspected.attr === 'ATK_Pursue_BreakDEF';

  const fmtVal = (pool: 'base' | 'pct' | 'flat' | 'rate', val: number): string => {
    const sign = val >= 0 ? '+' : '';
    if (pool === 'base' || pool === 'flat') {
      return `${pool === 'flat' ? sign : ''}${val.toFixed(4)}`;
    }
    if (isBreakDefFlat) {
      return `${sign}${Math.trunc(val)}`;
    }
    return `${sign}${(val / 100).toFixed(2)}%`;
  };

  const baseSources = bd?.sources.filter((x) => x.pool === 'base') ?? [];
  const pctSources = bd?.sources.filter((x) => x.pool === 'pct') ?? [];
  const flatSources = bd?.sources.filter((x) => x.pool === 'flat') ?? [];
  const rateSources = bd?.sources.filter((x) => x.pool === 'rate') ?? [];
  const groups = bd?.isCoreScaled
    ? [
        { key: 'base', title: s.panelModalGroupBase, items: baseSources },
        { key: 'pct', title: s.panelModalGroupPct, items: pctSources },
        { key: 'flat', title: s.panelModalGroupFlat, items: flatSources },
      ]
    : [{ key: 'rate', title: s.panelModalGroupRate, items: rateSources }];

  return (
    <div
      class="csim-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        class="csim-modal csim-card"
        role="dialog"
        aria-modal="true"
        aria-label={s.panelModalTitleFmt
          .replace('{actor}', actorName)
          .replace('{attr}', inspected.label)}
        data-testid="panel-provenance-modal"
      >
        <div class="csim-row-between csim-modal__head">
          <h3 class="csim-section-label">
            {s.panelModalTitleFmt
              .replace('{actor}', actorName)
              .replace('{attr}', inspected.label)}
          </h3>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid="panel-provenance-close"
            onClick={onClose}
          >
            {s.panelModalClose}
          </button>
        </div>
        {bd ? (
          <div class="csim-stack csim-stack--tight csim-modal__body">
            <div class="csim-modal-summary">
              <div>
                <span class="csim-muted">{s.panelModalFinalValue}</span>
                <strong class="csim-mono">
                  {bd.isCoreScaled
                    ? bd.rawFloat.toFixed(4)
                    : isBreakDefFlat
                      ? String(Math.trunc(bd.rawFixed))
                      : `${(bd.rawFixed / 100).toFixed(2)}%`}
                </strong>
              </div>
              {bd.isCoreScaled && (
                <div>
                  <span class="csim-muted">{s.panelModalDisplayFloor}</span>
                  <strong class="csim-mono">{bd.displayFloor}</strong>
                </div>
              )}
              <div class="csim-modal-formula">
                <span class="csim-muted">{s.panelModalFormulaLabel}</span>
                <code class="csim-mono">
                  {bd.isCoreScaled
                    ? `${bd.baseFloat.toFixed(4)} × (1 + ${(bd.totalPctBp / 100).toFixed(2)}%) + ${bd.totalFlatFloat.toFixed(4)} = ${bd.rawFloat.toFixed(4)}`
                    : isBreakDefFlat
                      ? `Σ = ${Math.trunc(bd.rawFixed)}`
                      : `Σ = ${(bd.rawFixed / 100).toFixed(2)}%`}
                </code>
              </div>
            </div>
            {groups.map((grp) => (
              <div key={grp.key} class="csim-modal-group">
                <h4 class="csim-equip-sublabel">{grp.title}</h4>
                {grp.items.length === 0 ? (
                  <p class="csim-muted csim-subtext">{s.panelModalNoSources}</p>
                ) : (
                  <ul class="csim-modal-source-list">
                    {grp.items.map((entry, idx) => (
                      <li key={`${entry.kind}-${entry.refId ?? idx}-${idx}`}>
                        <span>{formatPanelSourceLabel(entry, catalog, locale)}</span>
                        <span class="csim-mono">{fmtVal(entry.pool, entry.value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p class="csim-muted">{s.panelModalNoSources}</p>
        )}
      </div>
    </div>
  );
}
