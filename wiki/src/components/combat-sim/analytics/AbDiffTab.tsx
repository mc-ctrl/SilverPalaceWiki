/**
 * Silver Palace Combat Simulator — Structured A/B Diff & Comparison Tab (Phase A4 / 3A / Batch 5)
 *
 * Aligns Baseline A and Active B across identical statistical windows, characters, actions,
 * targets, resource pools, buff coverage, and resonance elements/rounds, with strict
 * absent-vs-zero distinction, CSV export, and first-divergence event jump.
 */

import {
  formatAbComparisonCsv,
  type AbNumericDelta,
  type AbRowPresence,
} from '../../../combat/index.ts';
import {
  formatActorDisplayName,
  formatElementName,
  formatEventKindLabel,
  formatEventOutcomeHuman,
  formatResourcePoolLabel,
  formatSkillDisplayName,
  formatTargetDisplayName,
  formatTraceDiffHuman,
  isZhLocale,
  type FormatterContext,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

export interface AbDiffProps {
  readonly store: CombatWorkbenchStore;
  readonly fmtCtx: FormatterContext;
  readonly jumpToEventSeq: (seq: number) => void;
}

function fmtCellVal(
  v: number | null,
  absentLabel: string,
  opts?: { readonly digits?: number; readonly suffix?: string; readonly integer?: boolean },
): string {
  if (v === null) return absentLabel;
  const suffix = opts?.suffix ?? '';
  if (opts?.integer) return `${Math.round(v).toLocaleString()}${suffix}`;
  return `${v.toFixed(opts?.digits ?? 1)}${suffix}`;
}

function fmtDeltaText(
  d: AbNumericDelta,
  opts?: { readonly digits?: number; readonly suffix?: string; readonly integer?: boolean; readonly showPct?: boolean },
): { readonly text: string; readonly cls: string } {
  if (d.delta === null) return { text: '—', cls: 'csim-muted' };
  const suffix = opts?.suffix ?? '';
  const sign = d.delta > 0 ? '+' : '';
  const core = opts?.integer
    ? `${sign}${Math.round(d.delta).toLocaleString()}${suffix}`
    : `${sign}${d.delta.toFixed(opts?.digits ?? 1)}${suffix}`;
  const pctStr =
    opts?.showPct && d.deltaPct !== null
      ? ` (${d.deltaPct > 0 ? '+' : ''}${d.deltaPct.toFixed(1)}%)`
      : '';
  const cls =
    Math.abs(d.delta) < 1e-6 ? 'csim-muted' : d.delta > 0 ? 'csim-delta is-pos' : 'csim-delta is-neg';
  return { text: `${core}${pctStr}`, cls };
}

function PresenceTag({
  presence,
  onlyA,
  onlyB,
}: {
  readonly presence: AbRowPresence;
  readonly onlyA: string;
  readonly onlyB: string;
}) {
  if (presence === 'only_a') return <span class="csim-badge csim-badge--warn">{onlyA}</span>;
  if (presence === 'only_b') return <span class="csim-badge csim-badge--ok">{onlyB}</span>;
  return null;
}

export function AbDiffTab({ store, fmtCtx, jumpToEventSeq }: AbDiffProps) {
  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const zh = isZhLocale(locale);
  const catalog = fmtCtx.catalog;
  const sc = fmtCtx.scenario;
  const previewSc = store.previewScenario.value;
  const isPreviewMode = store.abMode.value === 'preview' && previewSc !== null;

  if (!res?.abComparison) return null;
  const ab = res.abComparison;
  const report = ab.report;

  const actorName = (id: string) => formatActorDisplayName(id, catalog, locale, sc);
  const targetName = (id: string) => formatTargetDisplayName(id, catalog, locale, sc);
  const buffName = (bid: number) => {
    const meta = catalog.buffLabels?.[String(bid)];
    return meta ? `#${bid} ${zh ? meta.zh : meta.en}` : `#${bid}`;
  };

  const handleExportAbCsv = () => {
    if (!report) return;
    const csv = formatAbComparisonCsv(report, {
      resolveCharacterName: (cid) => actorName(cid),
      resolveSkillName: (cid, skid) => formatSkillDisplayName(cid, skid, catalog, locale) || skid,
      resolveTargetName: (tid) => targetName(tid),
      resolveBuffName: (bid) => buffName(bid),
      resolvePoolName: (pool) => formatResourcePoolLabel(pool, s),
      resolveElementName: (el) => formatElementName(el, locale),
    });
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silver-palace-ab-comparison-${res.fingerprint.slice(0, 8)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div class="csim-stack csim-pad" data-testid="ab-diff-view">
      {isPreviewMode && previewSc && (
        <div class="csim-callout csim-preview-banner" data-testid="ab-preview-bar">
          <span>
            {s.optPreviewBannerFmt.replace(
              '{label}',
              store.previewLabel.value ?? s.optPreviewLabel,
            )}
          </span>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              onClick={() => store.applyOptimizerScenario(previewSc)}
              data-testid="ab-preview-apply-btn"
              disabled={store.macroSearchResult.value?.drafts?.some(
                (d) => d.candidate.scenario === previewSc,
              )}
            >
              {s.optBtnApply}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              onClick={() => store.clearOptimizerPreview()}
              data-testid="ab-preview-exit-btn"
            >
              {s.optPreviewExitBtn}
            </button>
          </div>
        </div>
      )}

      <div class="csim-row-between csim-wrap csim-gap-xs">
        <h4 class="csim-section-label">
          {s.abHeading} · {ab.label}
        </h4>
        {report && (
          <button
            type="button"
            class="csim-btn csim-btn--xs csim-btn--brass"
            data-testid="ab-export-csv-btn"
            onClick={handleExportAbCsv}
          >
            {s.abExportCsvBtn}
          </button>
        )}
      </div>

      {/* Statistical Window Alignment Strip */}
      {report && (
        <div class="csim-callout csim-mono csim-subtext" data-testid="ab-window-banner">
          {report.window.sameDuration
            ? s.abWindowSameFmt
                .replace('{sec}', (report.window.commonDurationMs / 1000).toFixed(2))
                .replace('{stunA}', (report.window.stunWindowMsA / 1000).toFixed(2))
                .replace('{stunB}', (report.window.stunWindowMsB / 1000).toFixed(2))
            : s.abWindowCommonFmt
                .replace('{durA}', (report.window.durationMsA / 1000).toFixed(2))
                .replace('{durB}', (report.window.durationMsB / 1000).toFixed(2))
                .replace('{common}', (report.window.commonDurationMs / 1000).toFixed(2))
                .replace('{dmgA}', fmtCellVal(report.window.commonWindowDamage.a, s.abAbsentShort, { integer: true }))
                .replace('{dmgB}', fmtCellVal(report.window.commonWindowDamage.b, s.abAbsentShort, { integer: true }))
                .replace('{deltaDmg}', fmtDeltaText(report.window.commonWindowDamage, { integer: true }).text)
                .replace('{dpsA}', fmtCellVal(report.window.commonWindowDps.a, s.abAbsentShort, { digits: 1 }))
                .replace('{dpsB}', fmtCellVal(report.window.commonWindowDps.b, s.abAbsentShort, { digits: 1 }))
                .replace('{deltaDps}', fmtDeltaText(report.window.commonWindowDps, { digits: 1 }).text)}
        </div>
      )}

      {/* Headline Team Delta Ribbon */}
      <div class="csim-mc-metrics">
        <span>
          {s.abDeltaDmg}:{' '}
          <b class="csim-mono">
            {ab.deltaPopupDamage >= 0 ? '+' : ''}
            {ab.deltaPopupDamage.toLocaleString()}
          </b>
        </span>
        <span>
          {s.abDeltaDps}:{' '}
          <b class="csim-mono">
            {ab.deltaDps >= 0 ? '+' : ''}
            {ab.deltaDps.toFixed(2)}
          </b>
        </span>
        <span>
          {s.abDeltaHitStops}:{' '}
          <b class="csim-mono">
            {ab.deltaHitStops >= 0 ? '+' : ''}
            {ab.deltaHitStops}
          </b>
        </span>
        {report && (
          <>
            <span>
              {s.abDeltaStun}:{' '}
              <b class={`csim-mono ${fmtDeltaText(report.team.totalStunApplied, { digits: 1 }).cls}`}>
                {fmtDeltaText(report.team.totalStunApplied, { digits: 1 }).text}
              </b>
            </span>
            <span>
              {s.abDeltaResonance}:{' '}
              <b class={`csim-mono ${fmtDeltaText(report.team.resonanceTotalDamage, { integer: true }).cls}`}>
                {fmtDeltaText(report.team.resonanceTotalDamage, { integer: true }).text}
              </b>
            </span>
            <span>
              {s.abDeltaResProcs}:{' '}
              <b class={`csim-mono ${fmtDeltaText(report.team.resonanceTotalProcs, { integer: true }).cls}`}>
                {fmtDeltaText(report.team.resonanceTotalProcs, { integer: true }).text}
              </b>
            </span>
          </>
        )}
      </div>

      {/* First Divergence Event Card */}
      {ab.diff.equal ? (
        <p class="csim-callout">{s.abIdentical}</p>
      ) : (() => {
        const diffFmt = formatTraceDiffHuman(ab.diff, fmtCtx);
        const leftEv =
          diffFmt.displayLeftEvent !== undefined ? diffFmt.displayLeftEvent : ab.diff.leftEvent;
        const rightEv =
          diffFmt.displayRightEvent !== undefined ? diffFmt.displayRightEvent : ab.diff.rightEvent;
        return (
          <div class="csim-callout csim-callout--warn" data-testid="ab-diff-card">
            {diffFmt.commandIdOnlyNote && (
              <p class="csim-subtext csim-muted" data-testid="ab-cmdid-note">
                {diffFmt.commandIdOnlyNote}
              </p>
            )}
            <div class="csim-row-between">
              <p data-testid="ab-diff-summary">{diffFmt.summaryText}</p>
              {diffFmt.jumpSeq !== null && (
                <button
                  type="button"
                  class="csim-btn csim-btn--brass csim-btn--xs"
                  data-testid="ab-jump-event-btn"
                  onClick={() => jumpToEventSeq(diffFmt.jumpSeq!)}
                >
                  {s.abJumpToEventFmt.replace('{idx}', String(diffFmt.jumpSeq))}
                </button>
              )}
            </div>
            {(leftEv || rightEv) && (
              <div class="csim-diff-pair">
                <div>
                  <strong>
                    {s.abBaselineLabel} ({ab.baselineFingerprint.slice(0, 8)}):
                  </strong>{' '}
                  {leftEv
                    ? `#${leftEv.seq} F${leftEv.frame} (${leftEv.worldMs.toFixed(1)}ms) ${formatEventKindLabel(leftEv.kind, locale)} · ${formatEventOutcomeHuman(leftEv, fmtCtx)}`
                    : '—'}
                </div>
                <div>
                  <strong>
                    {s.abActiveLabel} ({res.fingerprint.slice(0, 8)}):
                  </strong>{' '}
                  {rightEv
                    ? `#${rightEv.seq} F${rightEv.frame} (${rightEv.worldMs.toFixed(1)}ms) ${formatEventKindLabel(rightEv.kind, locale)} · ${formatEventOutcomeHuman(rightEv, fmtCtx)}`
                    : '—'}
                </div>
              </div>
            )}
            <p class="csim-subtext csim-muted">{s.abFingerprintNote}</p>
          </div>
        );
      })()}

      {/* Structured Multi-Dimension Comparison Sections */}
      {report && (
        <div class="csim-stack">
          {/* 1. Characters & Damage Share */}
          <details open class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">{s.abSectionActors}</summary>
            <div class="csim-table-wrap csim-res-table-wrap">
              <table class="csim-table csim-res-table csim-mono" data-testid="ab-actors-table">
                <thead>
                  <tr>
                    <th>{s.contribColCharacter}</th>
                    <th>{s.abColA}</th>
                    <th>{s.abColB}</th>
                    <th>{s.abColDelta}</th>
                    <th>{s.abColShare}</th>
                    <th>{s.contribColDps}</th>
                    <th>{s.contribColStun}</th>
                    <th>{s.contribColResonance}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.actors.map((a) => {
                    const dmgD = fmtDeltaText(a.totalPopupDamage, { integer: true, showPct: true });
                    const shareD = fmtDeltaText(a.damageSharePct, { digits: 1, suffix: 'pp' });
                    const dpsD = fmtDeltaText(a.dpsOnField, { digits: 1 });
                    const stunD = fmtDeltaText(a.stunApplied, { digits: 1 });
                    const resD = fmtDeltaText(a.resonanceGain, { digits: 1 });
                    return (
                      <tr key={a.characterId} data-ab-presence={a.presence}>
                        <td class="csim-res-nowrap">
                          <strong>{actorName(a.characterId)}</strong>{' '}
                          <PresenceTag
                            presence={a.presence}
                            onlyA={s.abPresenceOnlyA}
                            onlyB={s.abPresenceOnlyB}
                          />
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.totalPopupDamage.a, s.abAbsentShort, { integer: true })}
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.totalPopupDamage.b, s.abAbsentShort, { integer: true })}
                        </td>
                        <td class={`csim-res-nowrap ${dmgD.cls}`}>{dmgD.text}</td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.damageSharePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                          {fmtCellVal(a.damageSharePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                          <span class={shareD.cls}>{shareD.text}</span>)
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.dpsOnField.a, s.abAbsentShort, { digits: 1 })} →{' '}
                          {fmtCellVal(a.dpsOnField.b, s.abAbsentShort, { digits: 1 })} (
                          <span class={dpsD.cls}>{dpsD.text}</span>)
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.stunApplied.a, s.abAbsentShort, { digits: 1 })} →{' '}
                          {fmtCellVal(a.stunApplied.b, s.abAbsentShort, { digits: 1 })} (
                          <span class={stunD.cls}>{stunD.text}</span>)
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(a.resonanceGain.a, s.abAbsentShort, { digits: 1 })} →{' '}
                          {fmtCellVal(a.resonanceGain.b, s.abAbsentShort, { digits: 1 })} (
                          <span class={resD.cls}>{resD.text}</span>)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          {/* 2. Per-Action Aligned Comparison */}
          <details class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">{s.abSectionActions}</summary>
            <div class="csim-table-wrap csim-res-table-wrap">
              <table class="csim-table csim-res-table csim-mono" data-testid="ab-actions-table">
                <thead>
                  <tr>
                    <th>{s.contribColCharacter}</th>
                    <th>{s.contribColAction}</th>
                    <th>{s.abColA}</th>
                    <th>{s.abColB}</th>
                    <th>{s.abColDelta}</th>
                    <th>{s.abColHits}</th>
                    <th>{s.abColShare}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.actors.flatMap((a) =>
                    a.actions.map((act) => {
                      const d = fmtDeltaText(act.totalPopupDamage, { integer: true, showPct: true });
                      const hd = fmtDeltaText(act.hits, { integer: true });
                      const sd = fmtDeltaText(act.damageSharePct, { digits: 1, suffix: 'pp' });
                      return (
                        <tr key={`${a.characterId}:${act.skillId}`} data-ab-presence={act.presence}>
                          <td class="csim-res-nowrap">{actorName(a.characterId)}</td>
                          <td class="csim-res-nowrap">
                            {formatSkillDisplayName(a.characterId, act.skillId, catalog, locale) || act.skillId}{' '}
                            <PresenceTag
                              presence={act.presence}
                              onlyA={s.abPresenceOnlyA}
                              onlyB={s.abPresenceOnlyB}
                            />
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(act.totalPopupDamage.a, s.abAbsentShort, { integer: true })}
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(act.totalPopupDamage.b, s.abAbsentShort, { integer: true })}
                          </td>
                          <td class={`csim-res-nowrap ${d.cls}`}>{d.text}</td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(act.hits.a, s.abAbsentShort, { integer: true })} /{' '}
                            {fmtCellVal(act.hits.b, s.abAbsentShort, { integer: true })} (
                            <span class={hd.cls}>{hd.text}</span>)
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(act.damageSharePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                            {fmtCellVal(act.damageSharePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                            <span class={sd.cls}>{sd.text}</span>)
                          </td>
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </div>
          </details>

          {/* 3. Per-Target Comparison */}
          <details class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">{s.abSectionTargets}</summary>
            <div class="csim-table-wrap csim-res-table-wrap">
              <table class="csim-table csim-res-table csim-mono" data-testid="ab-targets-table">
                <thead>
                  <tr>
                    <th>{s.abColEntity}</th>
                    <th>{s.abColA}</th>
                    <th>{s.abColB}</th>
                    <th>{s.abColDelta}</th>
                    <th>{s.abColShare}</th>
                    <th>{s.abColHits}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.targets.map((t) => {
                    const dd = fmtDeltaText(t.popupDamageTaken, { integer: true, showPct: true });
                    const sd = fmtDeltaText(t.damageSharePct, { digits: 1, suffix: 'pp' });
                    const hd = fmtDeltaText(t.hitsTaken, { integer: true });
                    return (
                      <tr key={t.targetId} data-ab-presence={t.presence}>
                        <td class="csim-res-nowrap">
                          {targetName(t.targetId)}{' '}
                          <PresenceTag
                            presence={t.presence}
                            onlyA={s.abPresenceOnlyA}
                            onlyB={s.abPresenceOnlyB}
                          />
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(t.popupDamageTaken.a, s.abAbsentShort, { integer: true })}
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(t.popupDamageTaken.b, s.abAbsentShort, { integer: true })}
                        </td>
                        <td class={`csim-res-nowrap ${dd.cls}`}>{dd.text}</td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(t.damageSharePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                          {fmtCellVal(t.damageSharePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                          <span class={sd.cls}>{sd.text}</span>)
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(t.hitsTaken.a, s.abAbsentShort, { integer: true })} /{' '}
                          {fmtCellVal(t.hitsTaken.b, s.abAbsentShort, { integer: true })} (
                          <span class={hd.cls}>{hd.text}</span>)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          {/* 4. Resource Pools Comparison */}
          <details class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">{s.abSectionResources}</summary>
            <div class="csim-table-wrap csim-res-table-wrap">
              <table class="csim-table csim-res-table csim-mono" data-testid="ab-resources-table">
                <thead>
                  <tr>
                    <th>{s.resLedgerColPool}</th>
                    <th>{s.resLedgerColRecipient}</th>
                    <th>{s.abColGainSpend}</th>
                    <th>{s.abColEndBalance}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.resourcePools.map((rp) => {
                    const endD = fmtDeltaText(rp.endingBalance, { digits: 1 });
                    const recipLabel =
                      rp.recipientId === 'team:shared_reactor'
                        ? s.resLedgerPoolShared
                        : actorName(rp.recipientId);
                    return (
                      <tr key={`${rp.pool}:${rp.recipientId}`} data-ab-presence={rp.presence}>
                        <td class="csim-res-nowrap">
                          {formatResourcePoolLabel(rp.pool, s)}{' '}
                          <PresenceTag
                            presence={rp.presence}
                            onlyA={s.abPresenceOnlyA}
                            onlyB={s.abPresenceOnlyB}
                          />
                        </td>
                        <td class="csim-res-nowrap">{recipLabel}</td>
                        <td class="csim-res-nowrap">
                          +{fmtCellVal(rp.totalGained.a, s.abAbsentShort, { digits: 1 })} / -
                          {fmtCellVal(rp.totalSpent.a, s.abAbsentShort, { digits: 1 })} → +
                          {fmtCellVal(rp.totalGained.b, s.abAbsentShort, { digits: 1 })} / -
                          {fmtCellVal(rp.totalSpent.b, s.abAbsentShort, { digits: 1 })}
                        </td>
                        <td class="csim-res-nowrap">
                          {fmtCellVal(rp.endingBalance.a, s.abAbsentShort, { digits: 1 })} /{' '}
                          {fmtCellVal(rp.endingBalance.b, s.abAbsentShort, { digits: 1 })} (
                          <span class={endD.cls}>{endD.text}</span>)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          {/* 5. Buff Coverage Comparison */}
          <details open class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">
              {s.abSectionBuffs} ({report.buffCoverage.length})
            </summary>
            {report.buffCoverage.length === 0 ? (
              <p class="csim-muted csim-subtext">{s.abNoRows}</p>
            ) : (
              <div class="csim-table-wrap csim-res-table-wrap">
                <table class="csim-table csim-res-table csim-mono" data-testid="ab-buffs-table">
                  <thead>
                    <tr>
                      <th>{s.buffColTarget}</th>
                      <th>{s.buffColId}</th>
                      <th>{s.abColTimeCov}</th>
                      <th>{s.abColHitCov}</th>
                      <th>{s.abColDmgCov}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.buffCoverage.map((bf) => {
                      const td = fmtDeltaText(bf.timeCoveragePct, { digits: 1, suffix: 'pp' });
                      const hd = fmtDeltaText(bf.hitCoveragePct, { digits: 1, suffix: 'pp' });
                      const dd = fmtDeltaText(bf.damageCoveragePct, { digits: 1, suffix: 'pp' });
                      return (
                        <tr key={`${bf.targetId}:${bf.buffId}`} data-ab-presence={bf.presence}>
                          <td class="csim-res-nowrap">{actorName(bf.targetId)}</td>
                          <td class="csim-res-nowrap">
                            {buffName(bf.buffId)}{' '}
                            <PresenceTag
                              presence={bf.presence}
                              onlyA={s.abPresenceOnlyA}
                              onlyB={s.abPresenceOnlyB}
                            />
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(bf.timeCoveragePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                            {fmtCellVal(bf.timeCoveragePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                            <span class={td.cls}>{td.text}</span>)
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(bf.hitCoveragePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                            {fmtCellVal(bf.hitCoveragePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                            <span class={hd.cls}>{hd.text}</span>)
                          </td>
                          <td class="csim-res-nowrap">
                            {fmtCellVal(bf.damageCoveragePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                            {fmtCellVal(bf.damageCoveragePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                            <span class={dd.cls}>{dd.text}</span>)
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </details>

          {/* 6. Resonance Elements & Round-by-Round Procs */}
          <details open class="csim-subcard csim-stack csim-stack--tight">
            <summary class="csim-section-label">
              {s.abSectionResonance} ({report.resonanceProcs.length})
            </summary>
            {report.resonanceByElement.length === 0 ? (
              <p class="csim-muted csim-subtext">{s.abNoRows}</p>
            ) : (
              <div class="csim-stack csim-stack--tight">
                <div class="csim-table-wrap csim-res-table-wrap">
                  <table class="csim-table csim-res-table csim-mono" data-testid="ab-resonance-table">
                    <thead>
                      <tr>
                        <th>{s.resColElement}</th>
                        <th>{s.abColProcsStrikes}</th>
                        <th>{s.abColA}</th>
                        <th>{s.abColB}</th>
                        <th>{s.abColDelta}</th>
                        <th>{s.abColShare}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.resonanceByElement.map((re) => {
                        const pd = fmtDeltaText(re.procs, { integer: true });
                        const dd = fmtDeltaText(re.totalPopupDamage, { integer: true, showPct: true });
                        const sd = fmtDeltaText(re.damageSharePct, { digits: 1, suffix: 'pp' });
                        return (
                          <tr key={re.element} data-ab-presence={re.presence}>
                            <td class="csim-res-nowrap">
                              {formatElementName(re.element, locale)}{' '}
                              <PresenceTag
                                presence={re.presence}
                                onlyA={s.abPresenceOnlyA}
                                onlyB={s.abPresenceOnlyB}
                              />
                            </td>
                            <td class="csim-res-nowrap">
                              {fmtCellVal(re.procs.a, s.abAbsentShort, { integer: true })} /{' '}
                              {fmtCellVal(re.procs.b, s.abAbsentShort, { integer: true })} (
                              <span class={pd.cls}>{pd.text}</span>)
                            </td>
                            <td class="csim-res-nowrap">
                              {fmtCellVal(re.totalPopupDamage.a, s.abAbsentShort, { integer: true })}
                            </td>
                            <td class="csim-res-nowrap">
                              {fmtCellVal(re.totalPopupDamage.b, s.abAbsentShort, { integer: true })}
                            </td>
                            <td class={`csim-res-nowrap ${dd.cls}`}>{dd.text}</td>
                            <td class="csim-res-nowrap">
                              {fmtCellVal(re.damageSharePct.a, s.abAbsentShort, { digits: 1, suffix: '%' })} /{' '}
                              {fmtCellVal(re.damageSharePct.b, s.abAbsentShort, { digits: 1, suffix: '%' })} (
                              <span class={sd.cls}>{sd.text}</span>)
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {report.resonanceProcs.length > 0 && (
                  <div class="csim-table-wrap csim-res-table-wrap">
                    <table class="csim-table csim-res-table csim-mono" data-testid="ab-resonance-procs-table">
                      <thead>
                        <tr>
                          <th>{s.abColRound}</th>
                          <th>{s.abColOwner}</th>
                          <th>{s.actionModalColTime}</th>
                          <th>{s.abColA}</th>
                          <th>{s.abColB}</th>
                          <th>{s.abColDelta}</th>
                          <th>{s.abColBlendedAtk}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.resonanceProcs.map((rp) => {
                          const dd = fmtDeltaText(rp.totalPopupDamage, { integer: true });
                          const td = fmtDeltaText(rp.worldMs, { digits: 0, suffix: 'ms' });
                          const ad = fmtDeltaText(rp.blendedAtk, { digits: 1 });
                          return (
                            <tr
                              key={`${rp.targetId}:${rp.element}:${rp.roundIndex}`}
                              data-ab-presence={rp.presence}
                            >
                              <td class="csim-res-nowrap">
                                {targetName(rp.targetId)} · {formatElementName(rp.element, locale)} #
                                {rp.roundIndex}{' '}
                                <PresenceTag
                                  presence={rp.presence}
                                  onlyA={s.abPresenceOnlyA}
                                  onlyB={s.abPresenceOnlyB}
                                />
                              </td>
                              <td class="csim-res-nowrap">
                                {rp.ownerIdA ? actorName(rp.ownerIdA) : s.abAbsentShort} →{' '}
                                {rp.ownerIdB ? actorName(rp.ownerIdB) : s.abAbsentShort}
                              </td>
                              <td class="csim-res-nowrap">
                                {fmtCellVal(rp.worldMs.a, s.abAbsentShort, { digits: 0, suffix: 'ms' })} →{' '}
                                {fmtCellVal(rp.worldMs.b, s.abAbsentShort, { digits: 0, suffix: 'ms' })} (
                                <span class={td.cls}>{td.text}</span>)
                              </td>
                              <td class="csim-res-nowrap">
                                {fmtCellVal(rp.totalPopupDamage.a, s.abAbsentShort, { integer: true })}
                              </td>
                              <td class="csim-res-nowrap">
                                {fmtCellVal(rp.totalPopupDamage.b, s.abAbsentShort, { integer: true })}
                              </td>
                              <td class={`csim-res-nowrap ${dd.cls}`}>{dd.text}</td>
                              <td class="csim-res-nowrap">
                                {fmtCellVal(rp.blendedAtk.a, s.abAbsentShort, { digits: 1 })} /{' '}
                                {fmtCellVal(rp.blendedAtk.b, s.abAbsentShort, { digits: 1 })} (
                                <span class={ad.cls}>{ad.text}</span>)
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </details>
        </div>
      )}
    </div>
  );
}
