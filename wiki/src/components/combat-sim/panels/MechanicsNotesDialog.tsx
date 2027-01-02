/**
 * Silver Palace Combat Simulator — Player-Facing Mechanics Boundaries & Calibration Notes (Phase D2)
 *
 * Displays live data coverage from `manifest.json` (`audit` + 21-character fidelity tiers)
 * alongside the transparent R01–R05 runtime-pending live-gameplay calibration checklist.
 * Strictly sanitized: zero internal paths, table names, or implementation symbols.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { CombatManifest } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly manifestUrl: string;
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

interface CalibrationChecklistItem {
  readonly id: string;
  readonly status: 'pending_capture' | 'toggle_ready';
  readonly titleKey: 'notesR01Title' | 'notesR02Title' | 'notesR03Title' | 'notesR04Title' | 'notesR05Title';
  readonly descKey: 'notesR01Desc' | 'notesR02Desc' | 'notesR03Desc' | 'notesR04Desc' | 'notesR05Desc';
}

const CALIBRATION_ITEMS: readonly CalibrationChecklistItem[] = [
  { id: 'R01', status: 'pending_capture', titleKey: 'notesR01Title', descKey: 'notesR01Desc' },
  { id: 'R02', status: 'toggle_ready', titleKey: 'notesR02Title', descKey: 'notesR02Desc' },
  { id: 'R03', status: 'pending_capture', titleKey: 'notesR03Title', descKey: 'notesR03Desc' },
  { id: 'R04', status: 'pending_capture', titleKey: 'notesR04Title', descKey: 'notesR04Desc' },
  { id: 'R05', status: 'pending_capture', titleKey: 'notesR05Title', descKey: 'notesR05Desc' },
];

export function MechanicsNotesDialog({ open, onClose, manifestUrl, store, catalog }: Props) {
  const [manifest, setManifest] = useState<CombatManifest | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const s = store.strings.value;
  const locale = store.locale.value;
  const packMeta = store.packReady.value;

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || manifest) return;
    let alive = true;
    setLoading(true);
    void fetch(manifestUrl)
      .then((r) => (r.ok ? (r.json() as Promise<CombatManifest>) : null))
      .then((data) => {
        if (alive) {
          setManifest(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, manifest, manifestUrl]);

  const fidelityStats = useMemo(() => {
    const reg = packMeta?.fidelityRegistry ?? manifest?.fidelityRegistry ?? {};
    const counts = { full: 0, standard: 0, experimental: 0 };
    const experimentalNames: string[] = [];
    for (const ch of catalog.characters) {
      const tier = reg[ch.characterId]?.fidelity ?? ch.fidelity;
      if (tier === 'customizer_implemented') counts.full += 1;
      else if (tier === 'data_only_verified') counts.standard += 1;
      else {
        counts.experimental += 1;
        experimentalNames.push(ch.names[locale] || ch.names.zh);
      }
    }
    return { counts, experimentalNames };
  }, [packMeta, manifest, catalog.characters, locale]);

  if (!open) return null;

  const audit = manifest?.audit;

  return (
    <div
      class="csim-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={s.notesDialogTitle}
      data-testid="mechanics-notes-dialog"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="csim-modal csim-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap">
            <h3 class="csim-card__title">{s.notesDialogTitle}</h3>
            <span class="csim-badge csim-badge--brass">
              {s.buildTagFmt.replace('{build}', manifest?.gameBuild ?? catalog.gameBuild)}
            </span>
          </div>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid="notes-dialog-close-btn"
            onClick={onClose}
          >
            ✕ {s.closeBtn}
          </button>
        </div>

        <div class="csim-modal__body csim-stack">
          <p class="csim-subtext csim-muted">{s.notesDialogIntro}</p>

          {/* 1. Data Pack & Fidelity Coverage Summary */}
          <section class="csim-subcard csim-stack csim-stack--tight" data-testid="notes-audit-summary">
            <strong>{s.notesCoverageTitle}</strong>
            {loading && !audit && <span class="csim-muted csim-subtext">{s.viewLoading}</span>}
            <div class="csim-notes-kpi-grid csim-mono csim-subtext">
              <div>
                <span class="csim-muted">{s.notesPlayableCharsLabel}: </span>
                <strong>{catalog.characters.length}</strong>
              </div>
              <div>
                <span class="csim-muted">{s.notesEnemiesLabel}: </span>
                <strong>{catalog.enemies.filter((e) => !e.isCustomDummy).length}</strong>
              </div>
              <div>
                <span class="csim-muted">{s.notesFidelityBreakdownLabel}: </span>
                <strong>
                  {s.fidelityImplemented} {fidelityStats.counts.full} · {s.fidelityDataOnly}{' '}
                  {fidelityStats.counts.standard} · {s.fidelityStubbed}{' '}
                  {fidelityStats.counts.experimental}
                </strong>
              </div>
              {manifest && (
                <>
                  <div>
                    <span class="csim-muted">{s.notesCompiledAttacksLabel}: </span>
                    <strong>{manifest.baselineCounts.attacks.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span class="csim-muted">{s.notesAnomalousAttacksLabel}: </span>
                    <strong>{audit?.anomalousAttacks?.length ?? 0}</strong>
                  </div>
                  <div>
                    <span class="csim-muted">{s.notesUnresolvedAttacksLabel}: </span>
                    <strong>{audit?.unresolvedAttacks?.length ?? 0}</strong>
                  </div>
                </>
              )}
            </div>
            <p class="csim-subtext csim-muted">
              {s.notesAnomalyExplainFmt
                .replace('{anomalous}', String(audit?.anomalousAttacks?.length ?? 2))
                .replace('{unresolved}', String(audit?.unresolvedAttacks?.length ?? 9))}
            </p>
          </section>

          {/* 2. R01-R05 Calibration Checklist */}
          <section class="csim-stack csim-stack--tight" data-testid="notes-calibration-list">
            <strong>{s.notesCalibrationHeading}</strong>
            {CALIBRATION_ITEMS.map((item) => (
              <div
                key={item.id}
                class="csim-subcard csim-stack csim-stack--tight"
                data-testid={`notes-item-${item.id}`}
              >
                <div class="csim-row-between csim-wrap csim-gap-xs">
                  <div class="csim-row-gap">
                    <span class="csim-badge csim-mono">{item.id}</span>
                    <strong>{s[item.titleKey]}</strong>
                  </div>
                  <span
                    class={`csim-badge ${item.status === 'toggle_ready' ? 'csim-badge--brass' : ''}`}
                  >
                    {item.status === 'toggle_ready'
                      ? s.notesStatusToggleReady
                      : s.notesStatusPendingCapture}
                  </span>
                </div>
                <p class="csim-subtext csim-muted">{s[item.descKey]}</p>
              </div>
            ))}
          </section>

          <div class="csim-callout csim-callout--warn csim-subtext">{s.notesNoindexStatusNote}</div>
        </div>
      </div>
    </div>
  );
}

export default MechanicsNotesDialog;
