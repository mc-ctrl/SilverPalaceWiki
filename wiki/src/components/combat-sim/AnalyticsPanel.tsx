/**
 * Silver Palace Combat Simulator — KPI Ribbon, Monte Carlo Bar, ARIA Virtualized Ledger & Lazy Event Inspector (P5)
 *
 * Uses constant-DOM-node virtualized scrolling (`role="grid"`) for arbitrary-length event traces
 * and lazily queries the Worker RingBuffer (`GET_EVENT_DETAIL`) on row click.
 */

import { Fragment } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import {
  DAMAGE_ROUTE,
  RNG_MODE,
  SIM_EVENT_KIND,
  type CompactEventRow,
  type DamageBreakdown,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { OptimizerPanel } from './OptimizerPanel';
import {
  buildRejectionGuidance,
  formatActorDisplayName,
  formatAttackSourceLabel,
  formatEventKindLabel,
  formatEventOutcomeHuman,
  formatSimulationWarningHuman,
  formatSkillDisplayName,
  formatSourceAttrLabel,
  formatTargetDisplayName,
  formatTraceDiffHuman,
  formatValidationIssueHuman,
  type FormatterContext,
} from './eventFormatters';
import type { AnalyticsPanelTab, CombatWorkbenchStore, EventFilterKind } from './store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

/** Largest-remainder integer percentage rounding so actor shares always sum to 100%. */
function allocateSharePercentages(
  sharesByActor: Readonly<Record<string, number>>,
): readonly { readonly actorId: string; readonly rawShare: number; readonly pct: number }[] {
  const entries = Object.entries(sharesByActor)
    .filter(([, sh]) => sh > 0)
    .sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return [];
  const total = entries.reduce((sum, [, sh]) => sum + sh, 0);
  if (total <= 0) return entries.map(([actorId, rawShare]) => ({ actorId, rawShare, pct: 0 }));
  const exact = entries.map(([actorId, rawShare], idx) => {
    const scaled = (rawShare / total) * 100;
    const fl = Math.floor(scaled);
    return { actorId, rawShare, fl, rem: scaled - fl, idx };
  });
  let remainder = 100 - exact.reduce((s, e) => s + e.fl, 0);
  const byRem = [...exact].sort((a, b) => b.rem - a.rem || a.idx - b.idx);
  for (let i = 0; i < byRem.length && remainder > 0; i++) {
    byRem[i]!.fl += 1;
    remainder -= 1;
  }
  return exact.map((e) => ({ actorId: e.actorId, rawShare: e.rawShare, pct: e.fl }));
}

function fmtSignedPct(ratio: number, digits = 1): string {
  const v = ratio * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

function formatTierSubNote(
  atkRatio: number,
  defSubRatio: number,
  isZh: boolean,
  defRedLabelZh: string,
  defRedLabelEn: string,
): string | null {
  const parts: string[] = [];
  if (Math.abs(atkRatio) > 1e-6) {
    parts.push(`${isZh ? '攻方' : 'Atk'} ${fmtSignedPct(atkRatio)}`);
  }
  if (Math.abs(defSubRatio) > 1e-6) {
    if (defSubRatio < 0) {
      parts.push(`${isZh ? '目标易伤' : 'Target Vuln'} ${fmtSignedPct(-defSubRatio)}`);
    } else {
      parts.push(`${isZh ? defRedLabelZh : defRedLabelEn} ${fmtSignedPct(-defSubRatio)}`);
    }
  }
  return parts.length > 0 ? parts.join(' / ') : null;
}

const ROW_HEIGHT = 34;
const VIEWPORT_ROWS = 10;
const OVERSCAN = 4;

export function AnalyticsPanel({ store, catalog }: Props) {
  const [scrollTop, setScrollTop] = useState(0);
  const [selectedResProcId, setSelectedResProcId] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const resExpandBtnRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const filter = store.eventFilter.value;
  const selSeq = store.selectedEventSeq.value;
  const detail = store.eventDetail.value;
  const detailLoading = store.eventDetailLoading.value;
  const mcProg = store.mcProgress.value;
  const activeTab: AnalyticsPanelTab = store.activeAnalyticsTab.value;
  const setActiveTab = (next: AnalyticsPanelTab) => {
    store.activeAnalyticsTab.value = next;
  };
  const previewSc = store.previewScenario.value;
  const isPreviewMode = store.abMode.value === 'preview' && previewSc !== null;

  const actorLabel = (id: string): string => {
    const ch = catalog.characters.find((c) => c.characterId === id);
    if (ch) return ch.names[locale];
    if (id.startsWith('enemy:')) {
      const eid = id.slice(6);
      const en = catalog.enemies.find((e) => e.enemyId === eid);
      return en ? en.names[locale] : id;
    }
    return id;
  };

  const resElementLabel = (el: string): string => {
    switch (el) {
      case 'Fire':
        return s.resElemFire;
      case 'Ice':
        return s.resElemIce;
      case 'Thunder':
        return s.resElemThunder;
      case 'Gravity':
        return s.resElemGravity;
      case 'Radiation':
        return s.resElemRadiation;
      case 'Silver':
        return s.resElemSilver;
      case 'BlackIron':
        return s.resElemBlackIron;
      default:
        return el;
    }
  };

  const resPolicyLabel = (pol: string): string =>
    pol === 'top_contributor' ? s.resonanceOverflowTop : s.resonanceOverflowTrigger;

  const filteredRows = useMemo((): readonly CompactEventRow[] => {
    if (!res) return [];
    const rows = res.eventRows;
    if (filter === 'all') return rows;
    return rows.filter((r) => {
      if (filter === 'hits') {
        return (
          r.kind === SIM_EVENT_KIND.DamageSettled ||
          r.kind === SIM_EVENT_KIND.HitContact ||
          r.kind === SIM_EVENT_KIND.BonusAttackApplied ||
          r.kind === SIM_EVENT_KIND.ResonanceStrike
        );
      }
      if (filter === 'rejects') {
        return (
          r.kind === SIM_EVENT_KIND.CommandRejected ||
          r.kind === SIM_EVENT_KIND.SwitchRejected ||
          r.kind === SIM_EVENT_KIND.CommandSkippedParentFailed
        );
      }
      if (filter === 'buffs') {
        return (
          r.kind === SIM_EVENT_KIND.BuffAcquired ||
          r.kind === SIM_EVENT_KIND.BuffExpired ||
          r.kind === SIM_EVENT_KIND.BuffRemoved ||
          r.kind === SIM_EVENT_KIND.BuffDotTick ||
          r.kind === SIM_EVENT_KIND.AffixTriggered ||
          r.kind === SIM_EVENT_KIND.TeamShieldApplied ||
          r.kind === SIM_EVENT_KIND.AbnormalFinalState
        );
      }
      return (
        r.kind === SIM_EVENT_KIND.EnemyCastStart ||
        r.kind === SIM_EVENT_KIND.EnemyWarningStart ||
        r.kind === SIM_EVENT_KIND.EnemyHitContact ||
        r.kind === SIM_EVENT_KIND.EnemyWeakEnter ||
        r.kind === SIM_EVENT_KIND.EnemyWeakExit ||
        r.kind === SIM_EVENT_KIND.EnemyPoiseWindow ||
        r.kind === SIM_EVENT_KIND.PlayerDefenseReaction ||
        r.kind === SIM_EVENT_KIND.PlayerDamageTaken
      );
    });
  }, [res, filter]);

  if (!res) return null;

  const sc = store.scenario.value;
  const fmtCtx: FormatterContext = {
    locale,
    strings: s,
    catalog,
    scenario: sc,
    timeline: res.timeline ?? null,
  };

  if (res.status !== 'ok') {
    const lastValid = store.lastValidRunResult.value;
    const lastValidRev = store.lastValidScenarioRevision.value;
    const curRev = store.scenarioRevision.value;
    return (
      <section class="csim-analytics" data-testid="analytics-invalid-state">
        <div
          class="csim-card csim-callout csim-callout--err"
          role="alert"
          data-testid="invalid-scenario-banner"
        >
          <strong>{res.status === 'guard_aborted' ? s.guardAbortedTitle : s.invalidScenarioTitle}</strong>
          <p>{s.invalidScenarioHint}</p>
          <ul class="csim-dsl-diag" data-testid="invalid-scenario-issues">
            {res.issues.map((iss, idx) => (
              <li key={`${iss.code}-${iss.path ?? ''}-${idx}`}>
                <span>{formatValidationIssueHuman(iss, fmtCtx)}</span>
                <details class="csim-tech-details">
                  <summary class="csim-subtext csim-muted">{s.detailTechDetails}</summary>
                  <span class="csim-mono csim-subtext">
                    {iss.path ? `${iss.path} · ` : ''}[{iss.code}] {iss.message}
                  </span>
                </details>
              </li>
            ))}
          </ul>
          <p class="csim-muted">{s.invalidScenarioStatsDisabled}</p>
        </div>

        {lastValid && lastValidRev !== null && (
          <div
            class="csim-card csim-callout csim-callout--warn"
            data-testid="stale-valid-result-banner"
          >
            <div class="csim-row-between">
              <strong>
                {s.staleValidResultBannerFmt
                  .replace('{validRev}', String(lastValidRev))
                  .replace('{curRev}', String(curRev))}
              </strong>
              <span class="csim-mono csim-muted">
                {s.kpiFingerprint}: {lastValid.fingerprint}
              </span>
            </div>
            <div class="csim-mc-metrics csim-mono">
              <span>
                {s.kpiPopupDamage}:{' '}
                <b>{lastValid.metrics.totalPopupDamage.toLocaleString()}</b>
              </span>
              <span>
                {s.kpiDps}: <b>{lastValid.metrics.dps.toFixed(1)}</b>
              </span>
              <span>
                {s.kpiHitsCrit}:{' '}
                <b>
                  {lastValid.metrics.totalHits} / {lastValid.metrics.critHits}
                </b>
              </span>
            </div>
          </div>
        )}
      </section>
    );
  }

  const m = res.metrics;
  const effectiveDps =
    m.lastActivityWorldMs && m.lastActivityWorldMs > 0
      ? m.totalPopupDamage / (m.lastActivityWorldMs / 1000)
      : m.dps;
  const showDetailDrawer = activeTab === 'ledger';
  const HEADER_HEIGHT = 30;
  const totalHeight = filteredRows.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(Math.max(0, scrollTop - HEADER_HEIGHT) / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(filteredRows.length, startIdx + VIEWPORT_ROWS + OVERSCAN * 2);
  const visibleRows = filteredRows.slice(startIdx, endIdx);

  const jumpToEventSeq = (targetSeq: number) => {
    setActiveTab('ledger');
    store.eventFilter.value = 'all';
    const rowIdx = res.eventRows.findIndex((r) => r.seq === targetSeq);
    if (rowIdx >= 0) {
      const nextTop = Math.max(0, rowIdx * ROW_HEIGHT);
      setScrollTop(nextTop);
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = nextTop;
        });
      }
    }
    void store.selectEvent(targetSeq);
  };

  const applyLegalFrameJump = (commandId: string, nextFrame: number) => {
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) =>
        c.id === commandId && c.anchor.type === 'relative'
          ? { ...c, anchor: { ...c.anchor, localFrame: nextFrame } }
          : c,
      ),
    }));
  };

  return (
    <section class="csim-analytics">
      {(res.issues.some((i) => i.severity === 'warning') || res.energyByActor) && (
        <div class="csim-aux-strips">
          {res.issues.some((i) => i.severity === 'warning') && (
            <details class="csim-aux-details" data-testid="simulation-warnings-panel">
              <summary>{s.warningsHeading} ({res.issues.filter((i) => i.severity === 'warning').length})</summary>
              <div class="csim-aux-details__body">
                {res.issues
                  .filter((i) => i.severity === 'warning')
                  .map((i, idx) => {
                    const fmt = formatSimulationWarningHuman(i, fmtCtx);
                    return (
                      <div key={`${i.path ?? i.code}-${idx}`} class="csim-warning-item">
                        <span>{fmt.text}</span>
                      </div>
                    );
                  })}
              </div>
            </details>
          )}
          {res.energyByActor && Object.keys(res.energyByActor).length > 0 && (
            <details class="csim-aux-details">
              <summary>{s.energyLiquidHeading}</summary>
              <div class="csim-aux-details__body csim-res-blended-chips">
                {res.reactorMode === 'shared_hilbert' && res.sharedReactorEnergy !== undefined && (
                  <span class="csim-mono csim-badge csim-badge--brass" data-testid="shared-reactor-readout">
                    {s.sharedReactorReadoutFmt
                      .replace('{val}', res.sharedReactorEnergy.toFixed(1))
                      .replace('{tier}', String(res.sharedReactorTier ?? 1))}
                  </span>
                )}
                {Object.entries(res.energyByActor).map(([id, energy]) => (
                  <span key={id} class="csim-mono">
                    {actorLabel(id)} · {energy.toFixed(1)} / {res.permanentLiquidByActor?.[id] ?? 0}
                  </span>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* B09: Per-Target Damage & Poise Overview Strip */}
      {res.targetSummaries.length > 1 && (
        <div class="csim-card csim-target-overview" data-testid="target-overview-strip">
          <div class="csim-row-between">
            <span class="csim-section-label">{s.targetOverviewHeading}</span>
            <span class="csim-mono csim-subtext csim-muted">
              {res.targetSummaries.length} {locale === 'zh' ? '个目标' : 'targets'}
            </span>
          </div>
          <div class="csim-target-overview__grid">
            {res.targetSummaries.map((ts, tIdx) => {
              const isPrimary = tIdx === 0 || ts.targetId.startsWith('enemy:');
              const tName = formatTargetDisplayName(ts.targetId, catalog, locale, sc);
              return (
                <div
                  key={ts.targetId}
                  class={`csim-target-pill ${isPrimary ? 'is-primary' : ''}`}
                  data-testid={`target-summary-${ts.targetId}`}
                >
                  <div class="csim-row-between">
                    <strong>{tName}</strong>
                    {isPrimary && (
                      <span class="csim-badge csim-badge--brass">{s.targetPrimaryTag}</span>
                    )}
                  </div>
                  <span class="csim-mono csim-subtext">
                    {s.targetHitsDmgFmt
                      .replace('{hits}', String(ts.hitsTaken))
                      .replace('{dmg}', ts.popupDamageTaken.toLocaleString())}
                  </span>
                  <span class="csim-mono csim-subtext csim-muted">
                    {isPrimary
                      ? `${Math.round(ts.poise.currentStun)}/${ts.poise.maxStun} · `
                      : ''}
                    {s.targetBreakLossFmt.replace(
                      '{loss}',
                      ((ts.finalBreakDefLoss ?? 1) * 100).toFixed(2),
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* KPI Ribbon (10 symmetrical cards: 5x2 desktop / 2x5 mobile) */}
      <div class="csim-kpi-grid" data-testid="kpi-ribbon">
        <div class="csim-kpi">
          <span class="csim-kpi__label" data-testid="kpi-popup-damage-label">
            {sc?.rngMode === RNG_MODE.MonteCarlo1000 || sc?.rngMode === RNG_MODE.SingleSeed
              ? s.kpiPopupDamageSingleSeed
              : s.kpiPopupDamage}
          </span>
          <strong class="csim-kpi__val csim-mono" data-testid="kpi-popup-damage">
            {m.totalPopupDamage.toLocaleString()}
          </strong>
          {res.mcSummary && !mcProg && (
            <small class="csim-mono csim-muted" data-testid="kpi-mc-mean-sub">
              {s.kpiMcMeanInlineFmt.replace(
                '{mean}',
                Math.round(res.mcSummary.meanDamage).toLocaleString(),
              )}
            </small>
          )}
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiDps}</span>
          <strong class="csim-kpi__val csim-mono" data-testid="kpi-dps">
            {m.dps.toFixed(1)}
          </strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiEffectiveDps}</span>
          <strong class="csim-kpi__val csim-mono" data-testid="kpi-effective-dps">
            {effectiveDps.toFixed(1)}
            {m.lastActivityWorldMs && m.lastActivityWorldMs > 0 ? (
              <small class="csim-muted"> ({(m.lastActivityWorldMs / 1000).toFixed(2)}s)</small>
            ) : null}
          </strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiActualHpLoss}</span>
          <strong class="csim-kpi__val csim-mono">{m.totalActualHpLoss.toFixed(2)}</strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiHitsCrit}</span>
          <strong class="csim-kpi__val csim-mono">
            {m.totalHits} / {m.critHits}
          </strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiHealSummary}</span>
          <strong class="csim-kpi__val csim-mono">
            {(m.totalEffectiveHeal ?? 0).toFixed(1)} / {(m.totalOverheal ?? 0).toFixed(1)}
          </strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiTeamShield}</span>
          <strong class="csim-kpi__val csim-mono">{res.teamShieldRemaining.toFixed(1)}</strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiResonanceProcs}</span>
          <strong class="csim-kpi__val csim-mono" data-testid="kpi-resonance-procs">
            {res.resonance.totalProcs} / {res.resonance.totalResonancePopupDamage.toLocaleString()}
          </strong>
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiEnemyPoise}</span>
          <strong class="csim-kpi__val csim-mono">
            {Math.round(res.enemyState.poise.currentStun)}/{res.enemyState.poise.maxStun} ·{' '}
            {res.enemyState.poise.isWeak ? s.enemyWeakActive : s.enemyWeakInactive}
          </strong>
          <span class="csim-subtext">{s.weakBaseLabel} {res.enemyState.poise.staticWeakenDurationMs / 1000} s</span>
          <span class="csim-subtext">{s.weakCapLabel} {res.enemyState.poise.weakExtensionBudgetMs / 1000} s</span>
          {res.enemyState.poise.isWeak && (
            <span class="csim-subtext">{s.weakUsedLabel} {res.enemyState.poise.weakExtensionUsedMs} ms</span>
          )}
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiHitStopLost}</span>
          <strong class="csim-kpi__val csim-mono">
            {m.totalActorTimeLostToHitStopMs.toFixed(1)}ms ({m.hitStopCount})
          </strong>
        </div>
      </div>

      {/* Streaming Multi-Worker Monte Carlo Progress Bar (M5b) */}
      {mcProg && (
        <div
          class="csim-card csim-mc-card csim-mc-progress-card"
          role="status"
          aria-live="polite"
          data-testid="mc-progress-bar"
        >
          <div class="csim-row-between">
            <span class="csim-mc-progress__label">
              {s.mcRunningFmt
                .replace('{done}', String(mcProg.completed))
                .replace('{total}', String(mcProg.total))
                .replace('{workers}', String(mcProg.workers))}
            </span>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="mc-cancel-btn"
              onClick={() => store.cancelMonteCarlo()}
            >
              {s.mcCancelBtn}
            </button>
          </div>
          <div class="csim-mc-progress__track" aria-hidden="true">
            <div
              class="csim-mc-progress__fill"
              style={{
                width: `${mcProg.total > 0 ? Math.min(100, (mcProg.completed / mcProg.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Monte Carlo Quantile Bar (1,000 / 5,000 runs) */}
      {res.mcSummary && !mcProg && (
        <div class="csim-card csim-mc-card" data-testid="mc-summary-bar">
          <div class="csim-row-between">
            <h3 class="csim-card__title">
              {s.mcHeadingFmt
                .replace('{n}', res.mcSummary.iterations.toLocaleString())
                .replace('{workers}', String(res.mcWorkerCount ?? 1))}
            </h3>
            <span class="csim-mono csim-muted">
              {s.mcElapsedFmt
                .replace('{n}', String(res.mcSummary.iterations))
                .replace('{ms}', String(Math.round(res.mcSummary.elapsedMs)))}
            </span>
          </div>
          <div class="csim-mc-metrics">
            <span>{s.mcP5}: <b class="csim-mono">{Math.round(res.mcSummary.p5Damage).toLocaleString()}</b></span>
            <span>{s.mcMedian}: <b class="csim-mono">{Math.round(res.mcSummary.medianDamage).toLocaleString()}</b></span>
            <span>{s.mcMean}: <b class="csim-mono">{Math.round(res.mcSummary.meanDamage).toLocaleString()}</b> ({res.mcSummary.meanDps.toFixed(1)} DPS)</span>
            {res.mcSummary.firstBreak && (
              <span>
                {s.mcFirstBreakFmt
                  .replace('{p5}', String(res.mcSummary.firstBreak.p5Ms ?? '—'))
                  .replace('{med}', String(res.mcSummary.firstBreak.medianMs ?? '—'))
                  .replace('{p95}', String(res.mcSummary.firstBreak.p95Ms ?? '—'))
                  .replace(
                    '{unbroken}',
                    ((res.mcSummary.firstBreak.unbrokenRatio ?? 0) * 100).toFixed(1),
                  )}
              </span>
            )}
            <span>{s.mcP95}: <b class="csim-mono">{Math.round(res.mcSummary.p95Damage).toLocaleString()}</b></span>
          </div>
          <div class="csim-mc-track" aria-hidden="true">
            {(() => {
              const span = Math.max(1, res.mcSummary.maxDamage - res.mcSummary.minDamage);
              const p5Pct = ((res.mcSummary.p5Damage - res.mcSummary.minDamage) / span) * 100;
              const p95Pct = ((res.mcSummary.p95Damage - res.mcSummary.minDamage) / span) * 100;
              const medPct = ((res.mcSummary.medianDamage - res.mcSummary.minDamage) / span) * 100;
              return (
                <>
                  <div
                    class="csim-mc-range"
                    style={{ left: `${p5Pct}%`, width: `${Math.max(2, p95Pct - p5Pct)}%` }}
                  />
                  <div class="csim-mc-median" style={{ left: `${medPct}%` }} />
                </>
              );
            })()}
          </div>
          <div class="csim-subtext csim-muted csim-mono" data-testid="mc-quantile-note">
            {s.mcQuantileNoteFmt
              .replace('{min}', Math.round(res.mcSummary.minDamage).toLocaleString())
              .replace('{max}', Math.round(res.mcSummary.maxDamage).toLocaleString())}
          </div>
        </div>
      )}

      {/* Main Split: Tabbed Virtualized Table + Lazy Event Breakdown Drawer */}
      <div class={`csim-analytics-split ${showDetailDrawer ? '' : 'is-full-width'}`}>
        <div class="csim-card csim-ledger-card">
          <div class="csim-row-between csim-ledger-head">
            <nav class="csim-tabs csim-tabs--inline" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ledger'}
                class={`csim-tab ${activeTab === 'ledger' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('ledger')}
              >
                {s.panelTabLedger} ({res.eventRows.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'buffs'}
                class={`csim-tab ${activeTab === 'buffs' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('buffs')}
              >
                {s.panelTabBuffs} ({res.buffCoverage.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'resonance'}
                class={`csim-tab ${activeTab === 'resonance' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('resonance')}
                data-testid="tab-resonance"
              >
                {s.panelTabResonance} ({res.resonance.totalProcs})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'survival'}
                class={`csim-tab ${activeTab === 'survival' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('survival')}
              >
                {s.panelTabSurvival}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'optimizer'}
                class={`csim-tab ${activeTab === 'optimizer' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('optimizer')}
                data-testid="tab-optimizer"
              >
                {s.panelTabOptimizer}
              </button>
              {res.abComparison && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'diff'}
                  class={`csim-tab ${activeTab === 'diff' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('diff')}
                  data-testid="tab-ab-diff"
                >
                  {s.panelTabDiff}
                </button>
              )}
            </nav>

            <div class="csim-row-gap csim-ledger-meta">
              <span class="csim-mono csim-fp" title={s.kpiComputeTime} data-testid="kpi-worker-ms">
                {res.elapsedMs.toFixed(1)} ms
              </span>
              <span class="csim-mono csim-fp" title={s.kpiFingerprint} data-testid="trace-fingerprint">
                {res.fingerprint}
              </span>
            </div>
          </div>

          {activeTab === 'ledger' && (
            <>
              <div class="csim-filter-bar" role="group" aria-label="Event filters">
                {(
                  [
                    ['all', s.filterAll],
                    ['hits', s.filterHits],
                    ['rejects', s.filterRejects],
                    ['buffs', s.filterBuffs],
                    ['enemy', s.filterEnemy],
                  ] as const
                ).map(([fk, label]) => (
                  <button
                    key={fk}
                    type="button"
                    class={`csim-pill ${filter === fk ? 'is-active' : ''}`}
                    onClick={() => {
                      store.eventFilter.value = fk as EventFilterKind;
                      setScrollTop(0);
                      if (scrollRef.current) scrollRef.current.scrollTop = 0;
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* ARIA Virtualized Grid (B10: Single X+Y scroll container with sticky header locked to rows) */}
              <div class="csim-vgrid" role="grid" aria-rowcount={filteredRows.length + 1}>
                <div
                  ref={scrollRef}
                  class="csim-vgrid__scroll"
                  style={{ height: `${VIEWPORT_ROWS * ROW_HEIGHT + HEADER_HEIGHT}px` }}
                  onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
                  data-testid="virtual-event-grid"
                >
                  <div class="csim-vgrid__inner">
                    <div class="csim-vgrid__header" role="row" aria-rowindex={1}>
                      <span role="columnheader" class="csim-vgrid__col--seq">{s.colSeq}</span>
                      <span role="columnheader" class="csim-vgrid__col--time">{s.colTime}</span>
                      <span role="columnheader" class="csim-vgrid__col--frame">{s.colFrame}</span>
                      <span role="columnheader" class="csim-vgrid__col--actor">{s.colActor}</span>
                      <span role="columnheader" class="csim-vgrid__col--event">{s.colEvent}</span>
                      <span role="columnheader" class="csim-vgrid__col--result">{s.colResult}</span>
                    </div>
                    <div class="csim-vgrid__body" style={{ height: `${totalHeight}px`, position: 'relative' }}>
                      {visibleRows.map((row, localIdx) => {
                        const absIdx = startIdx + localIdx;
                        const isSelected = selSeq === row.seq;
                        const isErr =
                          row.kind === SIM_EVENT_KIND.CommandRejected ||
                          row.kind === SIM_EVENT_KIND.SwitchRejected;
                        const isHit = row.hasDamageDetail;
                        const outcomeText = formatEventOutcomeHuman(row, fmtCtx);
                        return (
                          <div
                            key={row.seq}
                            role="row"
                            aria-rowindex={absIdx + 2}
                            aria-selected={isSelected}
                            tabIndex={0}
                            class={`csim-vgrid__row ${isSelected ? 'is-selected' : ''} ${
                              isErr ? 'is-err' : isHit ? 'is-hit' : ''
                            }`}
                            style={{
                              position: 'absolute',
                              top: `${absIdx * ROW_HEIGHT}px`,
                              left: 0,
                              right: 0,
                              height: `${ROW_HEIGHT}px`,
                            }}
                            onClick={() => void store.selectEvent(row.seq)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void store.selectEvent(row.seq);
                              }
                            }}
                            data-testid={`event-row-${row.seq}`}
                            data-event-kind={row.kind}
                          >
                            <span role="gridcell" class="csim-mono csim-muted csim-vgrid__col--seq">
                              #{row.seq}
                            </span>
                            <span role="gridcell" class="csim-mono csim-vgrid__col--time">
                              <span class="csim-time-full">
                                {row.worldMs.toFixed(1)} / {row.combatMs.toFixed(1)}
                              </span>
                              <span class="csim-time-short">
                                {row.worldMs.toFixed(0)}ms
                              </span>
                            </span>
                            <span role="gridcell" class="csim-mono csim-vgrid__col--frame">
                              F{row.frame}
                              {row.actorLocalFrame !== null ? ` (L${row.actorLocalFrame})` : ''}
                            </span>
                            <span role="gridcell" class="csim-truncate csim-vgrid__col--actor">
                              {formatActorDisplayName(row.actorId, catalog, locale, sc)}
                            </span>
                            <span role="gridcell" class="csim-event-kind csim-vgrid__col--event">
                              {formatEventKindLabel(row.kind, locale)}
                            </span>
                            <span
                              role="gridcell"
                              class="csim-truncate csim-vgrid__col--result"
                              title={outcomeText}
                            >
                              {outcomeText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'buffs' && (
            <div class="csim-table-wrap">
              {res.buffCoverage.length === 0 ? (
                <p class="csim-empty">{s.buffEmpty}</p>
              ) : (
                <table class="csim-table">
                  <thead>
                    <tr>
                      <th>{s.buffColTarget}</th>
                      <th>{s.buffColId}</th>
                      <th>{s.buffColEffect}</th>
                      <th>{s.buffColTimeCov}</th>
                      <th>{s.buffColHitCov}</th>
                      <th>{s.buffColDmgCov}</th>
                      <th>{s.buffColDots}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.buffCoverage.map((b, i) => {
                      const bLabel = catalog.buffLabels?.[String(b.buffId)];
                      const effText = bLabel
                        ? locale === 'zh'
                          ? bLabel.zh
                          : bLabel.en
                        : s.buffEffectPending;
                      return (
                        <tr key={`${b.targetId}-${b.buffId}-${i}`}>
                          <td>{actorLabel(b.targetId)}</td>
                          <td class="csim-mono">#{b.buffId}</td>
                          <td class="csim-buff-eff">{effText}</td>
                          <td class="csim-mono">
                            {(b.timeCoverageRatio * 100).toFixed(1)}% ({b.activeMs.toFixed(0)}ms)
                          </td>
                          <td class="csim-mono">
                            {(b.hitCoverageRatio * 100).toFixed(1)}% ({b.coveredHits}/{b.qualifiedHits})
                          </td>
                          <td class="csim-mono">{(b.damageCoverageRatio * 100).toFixed(1)}%</td>
                          <td class="csim-mono">{b.totalDotTicks}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'resonance' && (
            <div class="csim-stack csim-pad" data-testid="resonance-ledger-view">
              <div class="csim-row-between csim-resonance-strip">
                <div class="csim-row-gap">
                  <span class="csim-mono">
                    {res.resonance.overflowPolicy === 'top_contributor'
                      ? s.resonanceOverflowTop
                      : s.resonanceOverflowTrigger}
                  </span>
                  <span class="csim-badge csim-badge--warn">
                    {s.resonancePendingBadge}
                  </span>
                </div>
                <span class="csim-mono csim-muted">
                  {s.resSummaryFmt
                    .replace('{procs}', String(res.resonance.totalProcs))
                    .replace('{strikes}', String(res.resonance.totalStrikes))
                    .replace('{crits}', String(res.resonance.totalResonanceCrits))
                    .replace('{dmg}', res.resonance.totalResonancePopupDamage.toLocaleString())}
                </span>
              </div>

              {res.resonance.procs.length === 0 ? (
                <p class="csim-empty">{s.resEmpty}</p>
              ) : (
                <div class="csim-table-wrap csim-res-table-wrap">
                  <table class="csim-table csim-res-table" data-testid="resonance-table">
                    <thead>
                      <tr>
                        <th>{s.resColProc}</th>
                        <th>{s.resColElement}</th>
                        <th>{s.resColOwner}</th>
                        <th>{s.resColDamage}</th>
                        <th class="csim-res-col-action">{s.resColDetailBtn}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {res.resonance.procs.map((p) => {
                        const isZh = locale === 'zh';
                        const shares = allocateSharePercentages(p.sharesByActor);
                        const devourParts: string[] = [];
                        if (p.devouredGauge > 0) {
                          devourParts.push(
                            `+${(p.devourScaleAdd * 100).toFixed(1)}% (${Math.round(p.devouredGauge)})`,
                          );
                        }
                        if (p.overflowCarryoverAmount > 0.01) {
                          devourParts.push(
                            `→ ${p.overflowCarryoverAmount.toFixed(1)} (${
                              p.overflowCarryoverOwnerId ? actorLabel(p.overflowCarryoverOwnerId) : '—'
                            })`,
                          );
                        }
                        const elLabel = resElementLabel(p.element);
                        const polLabel = resPolicyLabel(p.overflowPolicy);
                        const bl = p.blended;
                        const isSelectedProc = selectedResProcId === p.procId;
                        const detailRowId = `res-detail-row-${p.procId}`;
                        const toggleProc = (returnFocus = false) => {
                          const closing = selectedResProcId === p.procId;
                          if (closing && returnFocus) {
                            resExpandBtnRefs.current.get(p.procId)?.focus();
                          }
                          setSelectedResProcId((prev) => (prev === p.procId ? null : p.procId));
                          if (closing && returnFocus) {
                            requestAnimationFrame(() => {
                              resExpandBtnRefs.current.get(p.procId)?.focus();
                            });
                          }
                        };
                        return (
                          <Fragment key={p.procId}>
                            <tr
                              class={`csim-clickable-row ${isSelectedProc ? 'is-selected' : ''}`}
                              data-testid={`res-row-${p.procId}`}
                              onClick={() => toggleProc(false)}
                            >
                              <td class="csim-mono csim-res-nowrap">
                                #{p.procId} · {p.worldMs.toFixed(0)}ms
                              </td>
                              <td class="csim-res-nowrap">
                                <span>{elLabel}</span>
                              </td>
                              <td class="csim-res-nowrap">
                                <strong>{actorLabel(p.ownerId)}</strong>
                                {p.triggerActorId !== p.ownerId && (
                                  <span class="csim-muted csim-subtext">
                                    {' '}
                                    ({s.resTriggerLabel}: {actorLabel(p.triggerActorId)})
                                  </span>
                                )}
                              </td>
                              <td class="csim-mono csim-res-nowrap">
                                <b>{p.totalPopupDamage.toLocaleString()}</b>
                                <span class="csim-muted csim-subtext">
                                  {' '}
                                  ({p.strikeCount}/{p.critProcs})
                                </span>
                              </td>
                              <td class="csim-res-col-action">
                                <button
                                  ref={(el) => {
                                    if (el) resExpandBtnRefs.current.set(p.procId, el);
                                    else resExpandBtnRefs.current.delete(p.procId);
                                  }}
                                  type="button"
                                  class="csim-btn csim-btn--xs csim-res-expand-btn"
                                  aria-expanded={isSelectedProc}
                                  aria-controls={detailRowId}
                                  aria-label={(isSelectedProc
                                    ? s.resCollapseBtnFmt
                                    : s.resExpandBtnFmt
                                  ).replace('{id}', String(p.procId))}
                                  data-testid={`res-expand-btn-${p.procId}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleProc(false);
                                  }}
                                >
                                  {isSelectedProc ? s.resCollapseLabel : s.resExpandLabel}
                                </button>
                              </td>
                            </tr>
                            {isSelectedProc && (
                              <tr
                                id={detailRowId}
                                class="csim-res-detail-row"
                                data-testid={`res-detail-row-${p.procId}`}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    toggleProc(true);
                                  }
                                }}
                              >
                                <td colSpan={5}>
                                  <div class="csim-res-inline-detail" data-testid="resonance-proc-detail">
                                    <div class="csim-row-between">
                                      <div class="csim-detail-meta csim-mono">
                                        <strong>{s.resBlendedHeading}</strong>
                                        <span>#{p.procId}</span>
                                        <span>{elLabel}</span>
                                        <span>{polLabel}</span>
                                        <span>
                                          W:{p.worldMs.toFixed(0)}ms / C:{p.combatMs.toFixed(0)}ms
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        class="csim-btn csim-btn--ghost csim-btn--xs"
                                        data-testid={`res-detail-close-${p.procId}`}
                                        onClick={() => toggleProc(true)}
                                      >
                                        {s.detailClose}
                                      </button>
                                    </div>

                                    <div class="csim-res-detail-grid">
                                      <dl class="csim-dl">
                                        <dt>{isZh ? '各角色灌槽量 / 占比' : 'Gauge Contributions'}</dt>
                                        <dd class="csim-mono">
                                          {shares.map((sh) => (
                                            <div key={sh.actorId}>
                                              {actorLabel(sh.actorId)}:{' '}
                                              {(p.consumedByActor[sh.actorId] ?? 0).toFixed(1)}/{p.threshold} ({sh.pct}%)
                                            </div>
                                          ))}
                                        </dd>
                                        <dt>{s.resColDevour}</dt>
                                        <dd class="csim-mono">
                                          {devourParts.length > 0 ? devourParts.join(' / ') : '—'}
                                        </dd>
                                        <dt>{isZh ? '加权等级' : 'Blended Level'}</dt>
                                        <dd class="csim-mono">Lv.{bl.attackerLevel}</dd>
                                        <dt>{s.resColDamage}</dt>
                                        <dd class="csim-mono csim-highlight">
                                          {p.strikeCount} / {p.critProcs} / {p.totalPopupDamage.toLocaleString()}
                                        </dd>
                                      </dl>

                                      <dl class="csim-dl">
                                        <dt>{isZh ? '加权攻击力' : 'Blended ATK'}</dt>
                                        <dd class="csim-mono csim-highlight">{bl.atk.toFixed(4)}</dd>
                                        <dt>{isZh ? '加权伤害加成（第二层）' : 'Blended DMG Bonus (T2)'}</dt>
                                        <dd class="csim-mono">{fmtSignedPct(bl.dmgAddRatio, 2)}</dd>
                                        <dt>{isZh ? '加权伤害加深（第三层）' : 'Blended Deepen (T3)'}</dt>
                                        <dd class="csim-mono">{fmtSignedPct(bl.deepenAddRatio, 2)}</dd>
                                        <dt>{isZh ? '加权元素穿透' : 'Blended Elem Pen'}</dt>
                                        <dd class="csim-mono">{fmtSignedPct(bl.elemPenRatio, 2)}</dd>
                                        <dt>{isZh ? '加权谐振抗性穿透' : 'Blended Res Pen'}</dt>
                                        <dd class="csim-mono">{fmtSignedPct(bl.resPenRatio, 2)}</dd>
                                        <dt>{isZh ? '加权最终伤害（第四层）' : 'Blended Final DMG (T4)'}</dt>
                                        <dd class="csim-mono">
                                          {fmtSignedPct(bl.finalDmgAddRatio, 2)}
                                          {Math.abs(bl.finalFlatAdd) > 1e-6
                                            ? ` (${bl.finalFlatAdd >= 0 ? '+' : ''}${bl.finalFlatAdd.toFixed(2)})`
                                            : ''}
                                        </dd>
                                        <dt>{isZh ? '加权谐振暴击率 / 倍率' : 'Blended Res Crit Rate / Amp'}</dt>
                                        <dd class="csim-mono">
                                          {(bl.resCritRateBp / 100).toFixed(2)}% / {(bl.resCritAmpBp / 100).toFixed(2)}%
                                        </dd>
                                      </dl>
                                    </div>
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

              {res.resonance.remainingGauges.some(
                (tg) => Object.keys(tg.gauges).length > 0,
              ) && (
                <div class="csim-callout csim-mono">
                  {res.resonance.remainingGauges
                    .filter((tg) => Object.keys(tg.gauges).length > 0)
                    .map((tg) => {
                      const parts = Object.entries(tg.gauges).map(
                        ([el, st]) =>
                          `${resElementLabel(el)}: ${st.current.toFixed(1)}/${st.threshold} (${(st.ratio * 100).toFixed(0)}%)`,
                      );
                      return `${actorLabel(tg.targetId)} → ${parts.join(' · ')}`;
                    })
                    .join(' | ')}
                </div>
              )}
            </div>
          )}

          {activeTab === 'survival' && (
            <div class="csim-stack csim-pad">
              <div class="csim-callout">
                {s.enemyCounterFmt
                  .replace('{cur}', res.enemyState.counterattack.currentValue.toFixed(2))
                  .replace('{max}', String(res.enemyState.counterattack.max))
                  .replace('{full}', String(res.enemyState.counterattack.blackboardIsFull))}
              </div>
              <div class="csim-table-wrap">
                <table class="csim-table">
                  <thead>
                    <tr>
                      <th>{s.survivalColActor}</th>
                      <th>{s.survivalColHp}</th>
                      <th>{s.survivalColDmgIn}</th>
                      <th>{s.survivalColShieldAbs}</th>
                      <th>{s.survivalColReactions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(res.playerSurvival).map((ps) => (
                      <tr key={ps.characterId}>
                        <td>{actorLabel(ps.characterId)}</td>
                        <td class="csim-mono">
                          {ps.currentHp.toFixed(1)} / {ps.maxHp.toFixed(0)}
                        </td>
                        <td class="csim-mono">{ps.damageTakenRaw.toFixed(1)}</td>
                        <td class="csim-mono">{ps.damageAbsorbedByShield.toFixed(1)}</td>
                        <td class="csim-mono">
                          {ps.defuses} / {ps.perfectDodges} / {ps.blocks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'optimizer' && (
            <OptimizerPanel store={store} catalog={catalog} />
          )}

          {activeTab === 'diff' && res.abComparison && (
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
              <h4 class="csim-section-label">{s.abHeading} · {res.abComparison.label}</h4>
              <div class="csim-mc-metrics">
                <span>{s.abDeltaDmg}: <b class="csim-mono">{res.abComparison.deltaPopupDamage >= 0 ? '+' : ''}{res.abComparison.deltaPopupDamage}</b></span>
                <span>{s.abDeltaDps}: <b class="csim-mono">{res.abComparison.deltaDps >= 0 ? '+' : ''}{res.abComparison.deltaDps.toFixed(2)}</b></span>
                <span>{s.abDeltaHitStops}: <b class="csim-mono">{res.abComparison.deltaHitStops >= 0 ? '+' : ''}{res.abComparison.deltaHitStops}</b></span>
              </div>
              {res.abComparison.diff.equal ? (
                <p class="csim-callout">{s.abIdentical}</p>
              ) : (() => {
                const diffFmt = formatTraceDiffHuman(res.abComparison.diff, fmtCtx);
                const leftEv =
                  diffFmt.displayLeftEvent !== undefined
                    ? diffFmt.displayLeftEvent
                    : res.abComparison.diff.leftEvent;
                const rightEv =
                  diffFmt.displayRightEvent !== undefined
                    ? diffFmt.displayRightEvent
                    : res.abComparison.diff.rightEvent;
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
                            {locale === 'zh' ? '基准 A' : 'Baseline A'} ({res.abComparison.baselineFingerprint.slice(0, 8)}):
                          </strong>{' '}
                          {leftEv
                            ? `#${leftEv.seq} F${leftEv.frame} (${leftEv.worldMs.toFixed(1)}ms) ${formatEventKindLabel(leftEv.kind, locale)} · ${formatEventOutcomeHuman(leftEv, fmtCtx)}`
                            : '—'}
                        </div>
                        <div>
                          <strong>
                            {locale === 'zh' ? '当前 B' : 'Active B'} ({res.fingerprint.slice(0, 8)}):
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
            </div>
          )}
        </div>

        {/* Lazy Worker Event Breakdown Inspector (Ledger tab only; Resonance expands in-place per C02) */}
        {showDetailDrawer && (() => {
          const isZh = locale === 'zh';
          const renderDamageBreakdown = (
            bd: DamageBreakdown,
            sourceAttr?: string,
          ) => {
            const srcAttrTitle = formatSourceAttrLabel(sourceAttr, locale);
            if (bd.route === DAMAGE_ROUTE.Heal) {
              const totalHeal = bd.effectiveHeal + bd.overheal;
              return (
                <dl class="csim-dl">
                  <dt>{s.detailRoute}</dt>
                  <dd class="csim-mono">
                    {isZh ? '治疗 (Heal)' : 'Heal'}
                  </dd>
                  <dt>{srcAttrTitle}</dt>
                  <dd class="csim-mono">{bd.sourceValue.toFixed(4)}</dd>
                  <dt>{s.detailSkillMult}</dt>
                  <dd class="csim-mono">
                    ×{bd.effectiveScale.toFixed(4)}
                    {Math.abs(bd.baseFlat) > 1e-6 ? ` + ${bd.baseFlat.toFixed(2)}` : ''}
                    {bd.stacks > 1 ? ` × ${bd.stacks}` : ''}
                  </dd>
                  <dt>{s.detailHealOutBonus}</dt>
                  <dd class="csim-mono">
                    ×{(1 + bd.healerOutHealBonus).toFixed(4)} ({fmtSignedPct(bd.healerOutHealBonus)})
                  </dd>
                  <dt>{s.detailHealInBonus}</dt>
                  <dd class="csim-mono">
                    ×{(1 + bd.targetInHealBonus).toFixed(4)} ({fmtSignedPct(bd.targetInHealBonus)})
                  </dd>
                  <dt>{s.detailHealTotal}</dt>
                  <dd class="csim-mono csim-highlight">{totalHeal.toFixed(2)}</dd>
                  <dt>{s.detailHealSplit}</dt>
                  <dd class="csim-mono">
                    {bd.effectiveHeal.toFixed(2)} / {bd.overheal.toFixed(2)}
                  </dd>
                </dl>
              );
            }

            const isTrueDmg = bd.route === DAMAGE_ROUTE.TrueDamage;
            const isDirectOrPursuit =
              bd.route === DAMAGE_ROUTE.Normal || bd.route === DAMAGE_ROUTE.Pursuit;
            const isResInstant = bd.route === DAMAGE_ROUTE.ResonanceInstant;
            const isResDot = bd.route === DAMAGE_ROUTE.ResonanceDot;
            const hasStateAndTier4 = isDirectOrPursuit || isResInstant;
            const flatTotal =
              bd.route === DAMAGE_ROUTE.Pursuit
                ? bd.baseFlat * bd.pursuitLevelCoeff + bd.extraFlat
                : bd.baseFlat + bd.extraFlat;
            const tier2Note = formatTierSubNote(
              bd.tier2AtkAdd,
              bd.tier2DefSub,
              isZh,
              '目标减伤',
              'Target Red',
            );
            const tier3Note = formatTierSubNote(
              bd.tier3AtkExtra,
              bd.tier3DefLess,
              isZh,
              '目标减免',
              'Target Less',
            );
            const tier4Note = formatTierSubNote(
              bd.finalAtkRate,
              bd.finalDefSubRate,
              isZh,
              '目标终伤减免',
              'Target Final Red',
            );
            const hasPartOrBlock =
              Math.abs(bd.partMult - 1) > 1e-6 ||
              Math.abs(bd.blockRemain - 1) > 1e-6 ||
              Math.abs(bd.partBreakBonus) > 1e-6 ||
              Math.abs(bd.difficultyMult - 1) > 1e-6;
            const elemResNote =
              Math.abs(bd.elemPen) > 1e-6 || Math.abs(bd.targetElemRes) > 1e-6
                ? `${isZh ? '穿透' : 'Pen'} ${fmtSignedPct(bd.elemPen)} / ${isZh ? '抗性' : 'Res'} ${(bd.targetElemRes * 100).toFixed(1)}%`
                : null;
            const resResNote =
              Math.abs(bd.resPen) > 1e-6 || Math.abs(bd.targetResRes) > 1e-6
                ? `${isZh ? '谐振穿' : 'RPen'} ${fmtSignedPct(bd.resPen)} / ${isZh ? '谐振抗' : 'RRes'} ${(bd.targetResRes * 100).toFixed(1)}%`
                : null;

            return (
              <dl class="csim-dl">
                <dt>{s.detailRoute}</dt>
                <dd class="csim-mono">
                  {bd.route === DAMAGE_ROUTE.Normal
                    ? isZh
                      ? '常规直伤'
                      : 'Normal Direct'
                    : bd.route === DAMAGE_ROUTE.Pursuit
                      ? isZh
                        ? '追击直伤'
                        : 'Pursuit Direct'
                      : bd.route === DAMAGE_ROUTE.ResonanceInstant
                        ? isZh
                          ? '谐振即时伤'
                          : 'Resonance Instant'
                        : bd.route === DAMAGE_ROUTE.ResonanceDot
                          ? isZh
                            ? '谐振持续伤'
                            : 'Resonance DoT'
                          : bd.route === DAMAGE_ROUTE.TrueDamage
                            ? isZh
                              ? '真实伤害'
                              : 'True Damage'
                            : bd.route}
                </dd>
                <dt data-testid="detail-source-attr-label">{srcAttrTitle}</dt>
                <dd class="csim-mono">{bd.sourceValue.toFixed(4)}</dd>
                {isDirectOrPursuit && (
                  <>
                    <dt>{s.detailDefMult}</dt>
                    <dd class="csim-mono">
                      ×{bd.defZone.toFixed(4)}
                      {bd.ignoreDefRatio > 1e-6 && (
                        <div class="csim-subtext csim-muted">
                          {isZh ? '无视防御' : 'Ignore DEF'} {fmtSignedPct(bd.ignoreDefRatio)}
                        </div>
                      )}
                    </dd>
                  </>
                )}
                <dt>{s.detailSkillMult}</dt>
                <dd class="csim-mono">
                  ×{bd.effectiveScale.toFixed(4)}
                  {Math.abs(flatTotal) > 1e-6 && ` + ${flatTotal.toFixed(2)}`}
                  {bd.route === DAMAGE_ROUTE.Pursuit && Math.abs(bd.pursuitLevelCoeff - 1) > 1e-6 && (
                    <div class="csim-subtext csim-muted">
                      {isZh ? '追击等级系数' : 'Pursuit Lv Coeff'} ×{bd.pursuitLevelCoeff.toFixed(4)}
                    </div>
                  )}
                  {(isResInstant || isResDot) && Math.abs(bd.resonanceLevelCoeff - 1) > 1e-6 && (
                    <div class="csim-subtext csim-muted">
                      {isZh ? '谐振等级系数' : 'Res Lv Coeff'} ×{bd.resonanceLevelCoeff.toFixed(4)}
                    </div>
                  )}
                  {bd.stacks > 1 && (
                    <div class="csim-subtext csim-muted">
                      ×{bd.stacks} {isZh ? '层' : 'stacks'}
                    </div>
                  )}
                </dd>
                {!isTrueDmg && (
                  <>
                    <dt>{s.detailDmgBonus}</dt>
                    <dd class="csim-mono">
                      ×{bd.tier2Mult.toFixed(4)}
                      {tier2Note && <div class="csim-subtext csim-muted">{tier2Note}</div>}
                    </dd>
                    <dt>{s.detailDeepen}</dt>
                    <dd class="csim-mono">
                      ×{bd.tier3Mult.toFixed(4)}
                      {tier3Note && <div class="csim-subtext csim-muted">{tier3Note}</div>}
                    </dd>
                    <dt>{s.detailResMult}</dt>
                    <dd class="csim-mono">
                      ×{bd.elemResMult.toFixed(4)}
                      {elemResNote && <div class="csim-subtext csim-muted">{elemResNote}</div>}
                    </dd>
                  </>
                )}
                {isResDot && (
                  <>
                    <dt>{s.detailResResMult}</dt>
                    <dd class="csim-mono">
                      ×{bd.resResMult.toFixed(4)}
                      {resResNote && <div class="csim-subtext csim-muted">{resResNote}</div>}
                    </dd>
                  </>
                )}
                {(isDirectOrPursuit || isResInstant || isResDot) && (
                  <>
                    <dt>{s.detailCritMult}</dt>
                    <dd class="csim-mono">
                      ×{(bd.critMult + bd.nonBreakBonus).toFixed(4)}{' '}
                      ({bd.critTriggered ? (isZh ? '暴击' : 'CRIT') : (isZh ? '未暴击' : 'Non-Crit')})
                      {bd.nonBreakBonus > 1e-6 && (
                        <div class="csim-subtext csim-muted">
                          {isZh ? '暴击' : 'Crit'} ×{bd.critMult.toFixed(4)} + {isZh ? '破势' : 'NonBreak'}{' '}
                          {bd.nonBreakBonus.toFixed(4)}
                        </div>
                      )}
                    </dd>
                  </>
                )}
                {hasStateAndTier4 && (
                  <>
                    <dt>{s.detailStateMult}</dt>
                    <dd class="csim-mono">×{bd.stateMult.toFixed(4)}</dd>
                  </>
                )}
                <dt>{s.detailShieldFlow}</dt>
                <dd class="csim-mono">
                  {bd.preShieldDamage.toFixed(4)} → {bd.postShieldRemainder.toFixed(4)}
                  {bd.shieldAbsorbed > 1e-6 && (
                    <div class="csim-subtext csim-muted">
                      {isZh ? '护盾抵扣' : 'Shield'} -{bd.shieldAbsorbed.toFixed(2)}
                    </div>
                  )}
                </dd>
                {isResInstant && (
                  <>
                    <dt>{s.detailResResMult}</dt>
                    <dd class="csim-mono">
                      ×{bd.resResMult.toFixed(4)}
                      {resResNote && <div class="csim-subtext csim-muted">{resResNote}</div>}
                    </dd>
                  </>
                )}
                {hasStateAndTier4 && (
                  <>
                    <dt>{s.detailFinalDmg}</dt>
                    <dd class="csim-mono">
                      ×{bd.finalMult.toFixed(4)}
                      {Math.abs(bd.finalFlatNet) > 1e-6 &&
                        ` ${bd.finalFlatNet >= 0 ? '+' : ''}${bd.finalFlatNet.toFixed(2)}`}
                      {tier4Note && <div class="csim-subtext csim-muted">{tier4Note}</div>}
                    </dd>
                  </>
                )}
                {hasPartOrBlock && (
                  <>
                    <dt>{s.detailPartBlock}</dt>
                    <dd class="csim-mono">
                      ×{bd.partMult.toFixed(4)} / ×{bd.blockRemain.toFixed(4)}
                      {Math.abs(bd.partBreakBonus) > 1e-6 ? ` + ${bd.partBreakBonus.toFixed(2)}` : ''}
                      {Math.abs(bd.difficultyMult - 1) > 1e-6
                        ? ` · ×${bd.difficultyMult.toFixed(4)}`
                        : ''}
                    </dd>
                  </>
                )}
                <dt>{s.detailRawVsPopup}</dt>
                <dd class="csim-mono csim-highlight">
                  {bd.finalDamageRaw.toFixed(4)} → {bd.popupDamage.toLocaleString()}
                </dd>
                <dt>{s.detailShieldVsHp}</dt>
                <dd class="csim-mono">
                  {bd.shieldAbsorbed.toFixed(2)} / {bd.actualHpLoss.toFixed(2)}
                  {bd.overkillDamage > 1e-6 && (
                    <div class="csim-subtext csim-muted">
                      {isZh ? '过量伤害' : 'Overkill'} {bd.overkillDamage.toFixed(2)}
                    </div>
                  )}
                  {bd.lockedAtOneHp && (
                    <div class="csim-subtext csim-highlight">
                      {isZh ? '触发锁 1 血保护' : 'Locked at 1 HP'}
                    </div>
                  )}
                </dd>
              </dl>
            );
          };

          return (
            <aside class="csim-card csim-detail-card" aria-label={s.detailTitle} data-testid="event-detail-drawer">
              <header class="csim-card__head">
                <h3 class="csim-card__title">{s.detailTitle}</h3>
                {selSeq !== null && (
                  <button
                    type="button"
                    class="csim-btn csim-btn--ghost csim-btn--xs"
                    onClick={() => void store.selectEvent(null)}
                  >
                    {s.detailClose}
                  </button>
                )}
              </header>
              <div class="csim-detail-body">
                {detailLoading ? (
                  <p class="csim-empty">{s.detailLoading}</p>
                ) : !detail ? (
                  <p class="csim-empty">{s.detailEmpty}</p>
                ) : (() => {
                  const ev = detail.event;
                  const de = detail.damageEntry;
                  const isRej =
                    ev.kind === SIM_EVENT_KIND.CommandRejected ||
                    ev.kind === SIM_EVENT_KIND.CommandSkippedParentFailed;
                  const rejInfo = isRej ? buildRejectionGuidance(ev, fmtCtx) : null;
                  const matchedCmd = (de?.commandId ?? ev.commandId)
                    ? sc?.commands.find((c) => c.id === (de?.commandId ?? ev.commandId))
                    : undefined;
                  const hitHeadline = de
                    ? [
                        formatActorDisplayName(de.actorId, catalog, locale, sc),
                        de.source === 'direct'
                          ? formatSkillDisplayName(de.actorId, de.skillId, catalog, locale) ||
                            formatAttackSourceLabel(de.source, locale)
                          : formatAttackSourceLabel(de.source, locale),
                        formatTargetDisplayName(de.targetId, catalog, locale, sc),
                        `${isZh ? '技能' : 'Skill'} Lv.${de.skillLevel}`,
                      ].join(' · ')
                    : null;

                  return (
                    <div class="csim-stack">
                      <div class="csim-detail-meta csim-mono">
                        <span>#{ev.seq}</span>
                        <span>{formatEventKindLabel(ev.kind, locale)}</span>
                        <span>
                          F{ev.frame}
                          {ev.actorLocalFrame !== null ? ` (L${ev.actorLocalFrame})` : ''} · W:
                          {ev.worldMs}ms / C:{ev.combatMs}ms
                        </span>
                      </div>

                      {hitHeadline && (
                        <div class="csim-row-between csim-detail-headline" data-testid="detail-hit-headline">
                          <strong>{hitHeadline}</strong>
                          {matchedCmd && (
                            <button
                              type="button"
                              class="csim-btn csim-btn--ghost csim-btn--xs"
                              data-testid="detail-jump-cmd-btn"
                              onClick={() => {
                                store.selectedCommandId.value = matchedCmd.id;
                              }}
                            >
                              {s.detailJumpToCommand}
                            </button>
                          )}
                        </div>
                      )}

                      {rejInfo && (
                        <div
                          class="csim-callout csim-callout--warn csim-stack csim-stack--tight"
                          data-testid="detail-rejection-guidance"
                        >
                          <strong>{rejInfo.summary}</strong>
                          <span class="csim-subtext">{rejInfo.reasonLabel}</span>
                          {rejInfo.suggestedLocalFrame !== null && rejInfo.commandId && (
                            <div>
                              <button
                                type="button"
                                class="csim-btn csim-btn--brass csim-btn--xs"
                                data-testid="detail-jump-legal-frame-btn"
                                onClick={() =>
                                  applyLegalFrameJump(rejInfo.commandId!, rejInfo.suggestedLocalFrame!)
                                }
                              >
                                {s.detailJumpToLegalFrameFmt.replace(
                                  '{frame}',
                                  String(rejInfo.suggestedLocalFrame),
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {!rejInfo && ev.reasonCode && (
                        <div class="csim-callout csim-callout--warn">
                          <span>{s.reasons[ev.reasonCode] ?? formatEventOutcomeHuman(ev, fmtCtx)}</span>
                        </div>
                      )}

                      {de && renderDamageBreakdown(de.breakdown, de.sourceAttr)}

                      {!de && !rejInfo && (
                        <p class="csim-detail-summary">{formatEventOutcomeHuman(ev, fmtCtx)}</p>
                      )}

                      <div class="csim-neighbors" data-testid="detail-neighbors">
                        <span class="csim-section-label">{s.detailNeighbors}</span>
                        <ul>
                          {detail.neighbors.map((nb) => (
                            <li
                              key={nb.seq}
                              class={nb.seq === ev.seq ? 'is-current' : ''}
                            >
                              <span class="csim-mono">#{nb.seq} F{nb.frame}</span>{' '}
                              {formatEventKindLabel(nb.kind, locale)} ·{' '}
                              {formatEventOutcomeHuman(nb, fmtCtx)}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <details class="csim-tech-details" data-testid="detail-tech-details">
                        <summary class="csim-subtext csim-muted">{s.detailTechDetails}</summary>
                        <div class="csim-mono csim-subtext csim-muted">
                          #{ev.seq}
                          {ev.commandId ? ` · cmd=${ev.commandId}` : ''}
                          {ev.skillId ? ` · skill=${ev.skillId}` : ''}
                          {de?.attackId ?? ev.attackId ? ` · atk=${de?.attackId ?? ev.attackId}` : ''}
                          {de?.targetId ? ` · target=${de.targetId}` : ''}
                          {ev.reasonCode ? ` · reason=${ev.reasonCode}` : ''}
                        </div>
                      </details>
                    </div>
                  );
                })()}
              </div>
            </aside>
          );
        })()}
      </div>
    </section>
  );
}
