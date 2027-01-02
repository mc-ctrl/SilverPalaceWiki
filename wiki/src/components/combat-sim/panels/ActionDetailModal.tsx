/**
 * Silver Palace Combat Simulator — Double-Click Aggregated Action Detail Modal (Phase B2)
 *
 * Displays all hits attributed to a `commandId`, per-hit 4-tier multiplier summary,
 * active buffs at cast time, resource ledger deltas, inline edits (contactPolicy,
 * holdDurationMs, critHits), and jump-to-ledger action.
 */

import { useEffect } from 'preact/hooks';
import { CONTACT_POLICY, type ScenarioCommand } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatAttackSourceLabel,
  formatResourcePoolLabel,
  formatResourceSourceLabel,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly onClose: () => void;
}

export function ActionDetailModal({ store, catalog, onClose }: Props) {
  const detail = store.commandDetail.value;
  const loading = store.commandDetailLoading.value;
  const sc = store.scenario.value;
  const s = store.strings.value;
  const locale = store.locale.value;

  useEffect(() => {
    if (!detail && !loading) return;
    if (typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detail, loading, onClose]);

  if (!sc || (!detail && !loading)) return null;

  const cmd = detail ? sc.commands.find((c) => c.id === detail.commandId) : undefined;
  const charEntry = detail
    ? catalog.characters.find((c) => c.characterId === detail.characterId)
    : undefined;
  const actorName = charEntry?.names[locale] ?? detail?.characterId ?? '';
  const skillOpt = detail ? charEntry?.skills.find((sk) => sk.skillId === detail.skillId) : undefined;
  const skillName = skillOpt
    ? locale === 'zh'
      ? skillOpt.labels.zh
      : skillOpt.labels.en
    : (detail?.skillId ?? '');

  const updateCmd = (updater: (prev: ScenarioCommand) => ScenarioCommand) => {
    if (!cmd) return;
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) => (c.id === cmd.id ? updater(c) : c)),
    }));
  };

  return (
    <div
      class="csim-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="csim-modal csim-modal--wide csim-card"
        role="dialog"
        aria-modal="true"
        aria-label={
          detail
            ? s.actionModalTitleFmt
                .replace('{actor}', actorName)
                .replace('{skill}', skillName)
                .replace('{cmdId}', detail.commandId)
            : s.detailLoading
        }
        data-testid="action-detail-modal"
      >
        <div class="csim-row-between csim-modal__head">
          <h3 class="csim-section-label">
            {detail
              ? s.actionModalTitleFmt
                  .replace('{actor}', actorName)
                  .replace('{skill}', skillName)
                  .replace('{cmdId}', detail.commandId)
              : s.detailLoading}
          </h3>
          <div class="csim-row-gap">
            {detail?.firstEventSeq !== null && detail?.firstEventSeq !== undefined && (
              <button
                type="button"
                class="csim-btn csim-btn--xs"
                data-testid="action-modal-jump-ledger"
                onClick={() => {
                  store.activeAnalyticsTab.value = 'ledger';
                  void store.selectEvent(detail.firstEventSeq!);
                  onClose();
                }}
              >
                {s.actionModalJumpLedgerBtn}
              </button>
            )}
            {cmd && (
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                data-testid="action-modal-delete"
                onClick={() => {
                  store.deleteCommands([cmd.id]);
                  onClose();
                }}
              >
                {s.actionModalDeleteBtn}
              </button>
            )}
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              data-testid="action-modal-close"
              onClick={onClose}
            >
              {s.panelModalClose}
            </button>
          </div>
        </div>

        {loading && <p class="csim-muted">{s.detailLoading}</p>}

        {!loading && detail && (
          <div class="csim-stack csim-modal__body">
            {/* KPI Summary Row */}
            <div class="csim-modal-summary">
              <div>
                <span class="csim-muted">{s.actionModalTotalDmg}</span>
                <strong class="csim-mono">{detail.totalPopupDamage.toLocaleString()}</strong>
                <small class="csim-mono csim-muted">raw {detail.totalDamageRaw.toFixed(1)}</small>
              </div>
              <div>
                <span class="csim-muted">{s.actionModalHitCount}</span>
                <strong class="csim-mono">{detail.hits.length}</strong>
                {detail.startMs !== null && (
                  <small class="csim-mono csim-muted">
                    {Math.round(detail.startMs)}–{Math.round(detail.endMs ?? detail.startMs)}ms
                  </small>
                )}
              </div>
              <div>
                <span class="csim-muted">{s.actionModalStunRes}</span>
                <strong class="csim-mono">
                  {detail.totalStunApplied.toFixed(1)} / {detail.totalResonanceGain.toFixed(1)}
                </strong>
              </div>
            </div>

            {/* Inline Quick Parameter Edits */}
            {cmd && (
              <div class="csim-subcard csim-stack csim-stack--tight">
                <span class="csim-equip-sublabel">{s.actionModalQuickEditHeading}</span>
                <div class="csim-field-grid csim-field-grid--3">
                  <label class="csim-field">
                    <span>{s.cmdContactLabel}</span>
                    <select
                      data-testid="action-modal-contact-select"
                      value={cmd.contactPolicy}
                      onChange={(e) => {
                        const pol = (e.target as HTMLSelectElement).value as ScenarioCommand['contactPolicy'];
                        updateCmd((c) => ({
                          ...c,
                          contactPolicy: pol,
                          contactFrame:
                            pol === CONTACT_POLICY.ExplicitFrame ? (c.contactFrame ?? 12) : undefined,
                        }));
                      }}
                    >
                      <option value={CONTACT_POLICY.FirstValidFrame}>{s.contactFirstValid}</option>
                      <option value={CONTACT_POLICY.ExplicitFrame}>{s.contactExplicit}</option>
                      <option value={CONTACT_POLICY.SummonOnly}>{s.contactSummonOnly}</option>
                      <option value={CONTACT_POLICY.Whiff}>{s.contactWhiff}</option>
                    </select>
                  </label>
                  <label class="csim-field">
                    <span>{s.cmdCritHitsLabel}</span>
                    <input
                      type="text"
                      placeholder="10-"
                      data-testid="action-modal-crithits-input"
                      value={cmd.critHits ?? ''}
                      onChange={(e) => {
                        const critHits = e.currentTarget.value || undefined;
                        updateCmd((c) => ({ ...c, critHits }));
                      }}
                    />
                  </label>
                  <label class="csim-field">
                    <span>{s.cmdHoldReleaseLabel}</span>
                    <input
                      type="number"
                      min={0}
                      data-testid="action-modal-hold-input"
                      value={cmd.holdDurationMs ?? ''}
                      onChange={(e) => {
                        const holdDurationMs =
                          e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value);
                        updateCmd((c) => ({ ...c, holdDurationMs }));
                      }}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Active Buffs at Cast */}
            {detail.activeBuffIdsAtCast.length > 0 && (
              <div class="csim-stack csim-stack--tight">
                <span class="csim-equip-sublabel">{s.actionModalBuffsHeading}</span>
                <div class="csim-row-gap csim-wrap">
                  {detail.activeBuffIdsAtCast.map((bid) => {
                    const meta = catalog.buffLabels?.[String(bid)];
                    return (
                      <span key={bid} class="csim-badge">
                        #{bid} {meta ? (locale === 'zh' ? meta.zh : meta.en) : s.buffCanvasPendingShort}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Per-Hit 4-Tier Multiplier Breakdown Table */}
            <div class="csim-stack csim-stack--tight">
              <span class="csim-equip-sublabel">
                {s.actionModalHitsHeading} ({detail.hits.length})
              </span>
              {detail.hits.length === 0 ? (
                <p class="csim-muted csim-subtext">—</p>
              ) : (
                <div class="csim-table-scroll">
                  <table class="csim-table csim-mono" data-testid="action-modal-hits-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>ms</th>
                        <th>{locale === 'zh' ? '来源' : 'Source'}</th>
                        <th>{locale === 'zh' ? '倍率×面板' : 'Base'}</th>
                        <th>{locale === 'zh' ? '防/抗' : 'DEF/RES'}</th>
                        <th>{locale === 'zh' ? '增/深/终' : 'T2/T3/T4'}</th>
                        <th>{locale === 'zh' ? '暴击' : 'Crit'}</th>
                        <th>{locale === 'zh' ? '跳字' : 'Popup'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.hits.map((h, i) => {
                        const bd = h.breakdown;
                        return (
                          <tr
                            key={`${h.eventSeq}-${i}`}
                            class="csim-clickable-row"
                            onClick={() => {
                              store.activeAnalyticsTab.value = 'ledger';
                              void store.selectEvent(h.eventSeq);
                              onClose();
                            }}
                          >
                            <td>#{h.eventSeq}</td>
                            <td>{Math.round(h.worldMs)}</td>
                            <td>{formatAttackSourceLabel(h.source, locale)}</td>
                            <td>{(bd.sourceValue * bd.effectiveScale).toFixed(1)}</td>
                            <td>
                              ×{bd.defZone.toFixed(3)} · ×{bd.elemResMult.toFixed(2)}
                            </td>
                            <td>
                              ×{bd.tier2Mult.toFixed(2)} · ×{bd.tier3Mult.toFixed(2)} · ×
                              {bd.finalMult.toFixed(2)}
                            </td>
                            <td>{bd.critTriggered ? `★×${bd.critMult.toFixed(2)}` : '—'}</td>
                            <td>
                              <strong>{bd.popupDamage.toLocaleString()}</strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Resource Ledger Entries */}
            {detail.resourceEntries.length > 0 && (
              <div class="csim-stack csim-stack--tight">
                <span class="csim-equip-sublabel">{s.actionModalResourcesHeading}</span>
                <ul class="csim-modal-source-list csim-mono">
                  {detail.resourceEntries.slice(0, 16).map((re, i) => (
                    <li key={`${re.frame}-${re.pool}-${i}`}>
                      <span>
                        {Math.round(re.worldMs)}ms · {formatResourcePoolLabel(re.pool, s)} ·{' '}
                        {formatResourceSourceLabel(re.source, locale)}
                      </span>
                      <span>
                        {re.appliedAmount >= 0 ? '+' : ''}
                        {re.appliedAmount.toFixed(2)} → {re.balanceAfter.toFixed(1)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
