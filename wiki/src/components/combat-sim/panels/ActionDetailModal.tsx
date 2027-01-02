/**
 * Silver Palace Combat Simulator — Double-Click Aggregated Action Detail Modal (Phase B2)
 *
 * Displays on-demand paginated hits attributed to a `commandId` (preserving parent source
 * for summons, bonus strikes, and coaxial off-field follow-ups), expandable per-hit moment
 * snapshots (live panel, attacker/target buffs, 4-tier multipliers, target HP/shield/poise,
 * and per-hit resource deltas), full paginated command resource ledger, inline quick edits,
 * and jump-to-ledger navigation.
 */

import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  CONTACT_POLICY,
  type CommandDetailHitRecord,
  type ScenarioCommand,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatActorDisplayName,
  formatAttackSourceLabel,
  formatResourcePoolLabel,
  formatResourceSourceLabel,
  formatSkillDisplayName,
  formatSummonDisplayName,
  formatTargetDisplayName,
  isZhLocale,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly onClose: () => void;
}

const DEFAULT_PAGE_SIZE = 16;

export function ActionDetailModal({ store, catalog, onClose }: Props) {
  const detail = store.commandDetail.value;
  const loading = store.commandDetailLoading.value;
  const sc = store.scenario.value;
  const s = store.strings.value;
  const locale = store.locale.value;
  const zh = isZhLocale(locale);

  const [expandedHitSeq, setExpandedHitSeq] = useState<number | null>(null);
  const [hitPageSize, setHitPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [resPageSize, setResPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    setExpandedHitSeq(null);
  }, [detail?.commandId, detail?.runId]);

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
  const skillName = detail
    ? formatSkillDisplayName(detail.characterId, detail.skillId, catalog, locale) || detail.skillId
    : '';

  const updateCmd = (updater: (prev: ScenarioCommand) => ScenarioCommand) => {
    if (!cmd) return;
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) => (c.id === cmd.id ? updater(c) : c)),
    }));
  };

  const queryDetailPage = (next: {
    hitPage?: number;
    hitPageSize?: number;
    resourcePage?: number;
    resourcePageSize?: number;
  }) => {
    if (!detail) return;
    const nextHitSize = next.hitPageSize ?? hitPageSize;
    const nextResSize = next.resourcePageSize ?? resPageSize;
    if (next.hitPageSize !== undefined) setHitPageSize(nextHitSize);
    if (next.resourcePageSize !== undefined) setResPageSize(nextResSize);
    void store.openCommandDetail(detail.commandId, {
      hitPage: next.hitPage ?? detail.hitPage,
      hitPageSize: nextHitSize,
      resourcePage: next.resourcePage ?? detail.resourcePage,
      resourcePageSize: nextResSize,
    });
  };

  const formatBuffChip = (buffId: number, stacks?: number, remainingSec?: number): string => {
    const meta = catalog.buffLabels?.[String(buffId)];
    const label = meta ? (zh ? meta.zh : meta.en) : s.buffCanvasPendingShort;
    const stackStr = stacks && stacks > 1 ? ` ×${stacks}` : '';
    const remStr =
      remainingSec !== undefined && remainingSec >= 0 ? ` (${remainingSec.toFixed(1)}s)` : '';
    return `#${buffId} ${label}${stackStr}${remStr}`;
  };

  const formatParentSourceText = (rec: CommandDetailHitRecord): string | null => {
    const h = rec.entry;
    if (h.summonId) {
      return formatSummonDisplayName(h.summonId, locale);
    }
    if (h.parentSource && h.parentSource !== h.source) {
      if (h.parentSource.startsWith('summon:')) {
        return formatSummonDisplayName(h.parentSource.slice(7), locale);
      }
      if (h.parentSource.startsWith('bonus_30035:')) {
        const inner = h.parentSource.slice('bonus_30035:'.length);
        const innerLabel = inner.startsWith('summon:')
          ? formatSummonDisplayName(inner.slice(7), locale)
          : formatAttackSourceLabel(inner as CommandDetailHitRecord['entry']['source'], locale);
        return `${formatAttackSourceLabel('bonus_30035', locale)} ← ${innerLabel}`;
      }
      return h.parentSource;
    }
    return null;
  };

  const hitRecords: readonly CommandDetailHitRecord[] =
    detail?.hitRecords ??
    (detail?.hits ?? []).map((entry) => ({ entry, resourceEntries: [] }));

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
          <div class="csim-row-gap csim-wrap">
            <h3 class="csim-section-label">
              {detail
                ? s.actionModalTitleFmt
                    .replace('{actor}', actorName)
                    .replace('{skill}', skillName)
                    .replace('{cmdId}', detail.commandId)
                : s.detailLoading}
            </h3>
            {detail?.castId !== null && detail?.castId !== undefined && (
              <span class="csim-badge csim-mono" data-testid="action-modal-cast-badge">
                {s.actionModalCastIdFmt.replace('{castId}', String(detail.castId))}
              </span>
            )}
          </div>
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
                <small class="csim-mono csim-muted">
                  {s.actionModalRawDmgFmt.replace('{val}', detail.totalDamageRaw.toFixed(1))}
                </small>
              </div>
              <div>
                <span class="csim-muted">{s.actionModalHitCount}</span>
                <strong class="csim-mono">{detail.totalHitsCount}</strong>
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
                  {detail.activeBuffIdsAtCast.map((bid) => (
                    <span key={bid} class="csim-badge">
                      {formatBuffChip(bid)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Per-Hit 4-Tier Multiplier & Instantaneous Moment Breakdown Table (Paginated) */}
            <div class="csim-stack csim-stack--tight">
              <div class="csim-row-between csim-wrap csim-gap-xs">
                <span class="csim-equip-sublabel">
                  {s.actionModalHitsHeading} ({detail.totalHitsCount})
                </span>
                {detail.totalHitsCount > 0 && (
                  <div
                    class="csim-row-gap csim-mono csim-subtext"
                    data-testid="action-modal-hits-pagination"
                  >
                    <span>
                      {s.actionModalPageInfoFmt
                        .replace('{page}', String(detail.hitPage))
                        .replace('{totalPages}', String(detail.hitTotalPages))
                        .replace('{total}', String(detail.totalHitsCount))}
                    </span>
                    <select
                      class="csim-select csim-input-xs"
                      value={String(hitPageSize)}
                      data-testid="action-modal-hits-pagesize"
                      onChange={(e) => {
                        const sz = Number((e.target as HTMLSelectElement).value);
                        queryDetailPage({ hitPage: 1, hitPageSize: sz });
                      }}
                    >
                      <option value="16">16</option>
                      <option value="32">32</option>
                      <option value="0">{s.actionModalPageSizeAll}</option>
                    </select>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      disabled={detail.hitPage <= 1}
                      data-testid="action-modal-hits-prev"
                      onClick={() => queryDetailPage({ hitPage: detail.hitPage - 1 })}
                    >
                      {s.actionModalPrevPageBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      disabled={detail.hitPage >= detail.hitTotalPages}
                      data-testid="action-modal-hits-next"
                      onClick={() => queryDetailPage({ hitPage: detail.hitPage + 1 })}
                    >
                      {s.actionModalNextPageBtn}
                    </button>
                  </div>
                )}
              </div>

              {hitRecords.length === 0 ? (
                <p class="csim-muted csim-subtext">—</p>
              ) : (
                <div class="csim-table-scroll">
                  <table class="csim-table csim-mono" data-testid="action-modal-hits-table">
                    <thead>
                      <tr>
                        <th>{s.actionModalColHit}</th>
                        <th>{s.actionModalColTime}</th>
                        <th>{s.actionModalColTarget}</th>
                        <th>{s.actionModalColSource}</th>
                        <th>{s.actionModalColBase}</th>
                        <th>{s.actionModalColDefRes}</th>
                        <th>{s.actionModalColTiers}</th>
                        <th>{s.actionModalColCrit}</th>
                        <th>{s.actionModalColPopup}</th>
                        <th>{s.actionModalColDetail}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hitRecords.map((rec, i) => {
                        const h = rec.entry;
                        const bd = h.breakdown;
                        const snap = h.hitSnapshot;
                        const isOpen = expandedHitSeq === h.eventSeq;
                        const parentText = formatParentSourceText(rec);
                        const targetLabel = formatTargetDisplayName(h.targetId, catalog, locale, sc);
                        const hitNum = h.hitIndex ?? (detail.hitPage - 1) * detail.hitPageSize + i + 1;
                        return (
                          <Fragment key={`${h.eventSeq}-${i}`}>
                            <tr
                              class={`csim-clickable-row ${isOpen ? 'is-selected' : ''}`}
                              data-testid={`action-modal-hit-row-${h.eventSeq}`}
                              onClick={() => setExpandedHitSeq(isOpen ? null : h.eventSeq)}
                            >
                              <td>
                                #{hitNum}
                                <span class="csim-muted csim-subtext"> (E{h.eventSeq})</span>
                              </td>
                              <td>{Math.round(h.worldMs)}ms</td>
                              <td>{targetLabel}</td>
                              <td>
                                <div>{formatAttackSourceLabel(h.source, locale)}</div>
                                {parentText && (
                                  <div class="csim-muted csim-subtext">
                                    {s.actionModalHitParentFmt.replace('{source}', parentText)}
                                  </div>
                                )}
                              </td>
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
                              <td>
                                <button
                                  type="button"
                                  class="csim-btn csim-btn--ghost csim-btn--xs"
                                  aria-expanded={isOpen}
                                  data-testid={`action-modal-hit-expand-${h.eventSeq}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedHitSeq(isOpen ? null : h.eventSeq);
                                  }}
                                >
                                  {isOpen ? s.actionModalCollapseHitBtn : s.actionModalExpandHitBtn}
                                </button>
                              </td>
                            </tr>
                            {isOpen && (
                              <tr
                                class="csim-res-detail-row"
                                data-testid={`action-modal-hit-detail-${h.eventSeq}`}
                              >
                                <td colSpan={10}>
                                  <div class="csim-res-inline-detail csim-stack csim-stack--tight">
                                    <div class="csim-row-between csim-wrap csim-gap-xs">
                                      <span class="csim-subtext csim-mono">
                                        #{hitNum} · E{h.eventSeq} · F{h.frame} · {h.worldMs.toFixed(1)}ms · {targetLabel}
                                        {parentText ? ` · ${s.actionModalHitParentFmt.replace('{source}', parentText)}` : ''}
                                      </span>
                                      <button
                                        type="button"
                                        class="csim-btn csim-btn--xs"
                                        data-testid={`action-modal-hit-jump-${h.eventSeq}`}
                                        onClick={() => {
                                          store.activeAnalyticsTab.value = 'ledger';
                                          void store.selectEvent(h.eventSeq);
                                          onClose();
                                        }}
                                      >
                                        {s.actionModalJumpEventBtn.replace('{seq}', String(h.eventSeq))}
                                      </button>
                                    </div>

                                    {snap && (
                                      <div class="csim-res-detail-grid">
                                        <div class="csim-stack csim-stack--tight">
                                          <span class="csim-equip-sublabel">{s.actionModalHitPanelHeading}</span>
                                          <div class="csim-subtext csim-mono">
                                            {s.attrAtk} {snap.panel.atk.toFixed(2)} · {s.attrMaxHp}{' '}
                                            {Math.round(snap.panel.maxHp).toLocaleString()} · {s.attrDef}{' '}
                                            {Math.round(snap.panel.def).toLocaleString()}
                                          </div>
                                          <div class="csim-subtext csim-mono">
                                            {s.attrCritRate} {(snap.panel.critChanceBp / 100).toFixed(1)}% ·{' '}
                                            {s.attrCritDmg} {(snap.panel.critDamageBp / 100).toFixed(1)}%
                                          </div>
                                          <div class="csim-subtext csim-mono">
                                            T2 {(snap.panel.dmgAddRatio * 100).toFixed(1)}% · T3{' '}
                                            {(snap.panel.deepenAddRatio * 100).toFixed(1)}% · T4{' '}
                                            {(snap.panel.finalDmgAddRatio * 100).toFixed(1)}%
                                          </div>
                                          <div class="csim-subtext csim-mono">
                                            {s.enemyDefLabel} {Math.round(snap.panel.targetDef)} ·{' '}
                                            {s.enemyResLabel} {(snap.panel.targetElemRes * 100).toFixed(1)}%
                                          </div>
                                        </div>

                                        <div class="csim-stack csim-stack--tight">
                                          <span class="csim-equip-sublabel">{s.actionModalHitVitalsHeading}</span>
                                          <div class="csim-subtext csim-mono">
                                            {s.actionModalHitHpDeltaFmt
                                              .replace('{before}', Math.round(snap.targetHpBefore).toLocaleString())
                                              .replace('{after}', Math.round(snap.targetHpAfter).toLocaleString())}
                                          </div>
                                          {(snap.targetShieldBefore > 0 || snap.targetShieldAfter > 0) && (
                                            <div class="csim-subtext csim-mono">
                                              {s.actionModalHitShieldDeltaFmt
                                                .replace('{before}', snap.targetShieldBefore.toFixed(1))
                                                .replace('{after}', snap.targetShieldAfter.toFixed(1))}
                                            </div>
                                          )}
                                          <div class="csim-subtext csim-mono">
                                            {s.actionModalHitPoiseDeltaFmt
                                              .replace('{before}', snap.targetPoiseBefore.toFixed(1))
                                              .replace('{after}', snap.targetPoiseAfter.toFixed(1))
                                              .replace('{max}', snap.targetMaxPoise.toFixed(0))}
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {snap && (
                                      <div class="csim-res-detail-grid">
                                        <div class="csim-stack csim-stack--tight">
                                          <span class="csim-equip-sublabel">{s.actionModalHitBuffsHeading}</span>
                                          {snap.attackerBuffs.length === 0 ? (
                                            <span class="csim-muted csim-subtext">{s.actionModalHitNoBuffs}</span>
                                          ) : (
                                            <div class="csim-row-gap csim-wrap">
                                              {snap.attackerBuffs.map((bf) => (
                                                <span key={`a-${bf.buffId}`} class="csim-badge">
                                                  {formatBuffChip(bf.buffId, bf.stacks, bf.remainingSec)}
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                        <div class="csim-stack csim-stack--tight">
                                          <span class="csim-equip-sublabel">{s.actionModalHitTargetBuffsHeading}</span>
                                          {snap.targetBuffs.length === 0 ? (
                                            <span class="csim-muted csim-subtext">{s.actionModalHitNoBuffs}</span>
                                          ) : (
                                            <div class="csim-row-gap csim-wrap">
                                              {snap.targetBuffs.map((bf) => (
                                                <span key={`t-${bf.buffId}`} class="csim-badge">
                                                  {formatBuffChip(bf.buffId, bf.stacks, bf.remainingSec)}
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}

                                    {rec.resourceEntries.length > 0 && (
                                      <div class="csim-stack csim-stack--tight">
                                        <span class="csim-equip-sublabel">{s.actionModalHitResourcesHeading}</span>
                                        <ul class="csim-modal-source-list csim-mono">
                                          {rec.resourceEntries.map((re, ri) => {
                                            const recip =
                                              re.recipientId === 'team:shared_reactor'
                                                ? s.resLedgerPoolShared
                                                : formatActorDisplayName(re.recipientId, catalog, locale, sc);
                                            return (
                                              <li key={`${re.frame}-${re.pool}-${ri}`}>
                                                <span>
                                                  {formatResourcePoolLabel(re.pool, s)} · {recip} ·{' '}
                                                  {formatResourceSourceLabel(re.source, locale)}
                                                </span>
                                                <span>
                                                  {re.appliedAmount >= 0 ? '+' : ''}
                                                  {re.appliedAmount.toFixed(2)} → {re.balanceAfter.toFixed(1)}
                                                </span>
                                              </li>
                                            );
                                          })}
                                        </ul>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Command-Attributed Resource Ledger Entries (Full On-Demand Pagination) */}
            {detail.totalResourceCount > 0 && (
              <div class="csim-stack csim-stack--tight">
                <div class="csim-row-between csim-wrap csim-gap-xs">
                  <span class="csim-equip-sublabel">
                    {s.actionModalResourcesHeading} ({detail.totalResourceCount})
                  </span>
                  <div
                    class="csim-row-gap csim-mono csim-subtext"
                    data-testid="action-modal-resources-pagination"
                  >
                    <span>
                      {s.actionModalPageInfoFmt
                        .replace('{page}', String(detail.resourcePage))
                        .replace('{totalPages}', String(detail.resourceTotalPages))
                        .replace('{total}', String(detail.totalResourceCount))}
                    </span>
                    <select
                      class="csim-select csim-input-xs"
                      value={String(resPageSize)}
                      data-testid="action-modal-resources-pagesize"
                      onChange={(e) => {
                        const sz = Number((e.target as HTMLSelectElement).value);
                        queryDetailPage({ resourcePage: 1, resourcePageSize: sz });
                      }}
                    >
                      <option value="16">16</option>
                      <option value="32">32</option>
                      <option value="0">{s.actionModalPageSizeAll}</option>
                    </select>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      disabled={detail.resourcePage <= 1}
                      data-testid="action-modal-resources-prev"
                      onClick={() => queryDetailPage({ resourcePage: detail.resourcePage - 1 })}
                    >
                      {s.actionModalPrevPageBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      disabled={detail.resourcePage >= detail.resourceTotalPages}
                      data-testid="action-modal-resources-next"
                      onClick={() => queryDetailPage({ resourcePage: detail.resourcePage + 1 })}
                    >
                      {s.actionModalNextPageBtn}
                    </button>
                  </div>
                </div>
                <ul class="csim-modal-source-list csim-mono" data-testid="action-modal-resources-list">
                  {detail.resourceEntries.map((re, i) => {
                    const recip =
                      re.recipientId === 'team:shared_reactor'
                        ? s.resLedgerPoolShared
                        : formatActorDisplayName(re.recipientId, catalog, locale, sc);
                    return (
                      <li key={`${re.frame}-${re.pool}-${re.recipientId}-${i}`}>
                        <span>
                          {Math.round(re.worldMs)}ms
                          {re.hitIndex !== undefined ? ` · #${re.hitIndex}` : ''} ·{' '}
                          {formatResourcePoolLabel(re.pool, s)} · {recip} ·{' '}
                          {formatResourceSourceLabel(re.source, locale)}
                        </span>
                        <span>
                          {re.appliedAmount >= 0 ? '+' : ''}
                          {re.appliedAmount.toFixed(2)} → {re.balanceAfter.toFixed(1)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
