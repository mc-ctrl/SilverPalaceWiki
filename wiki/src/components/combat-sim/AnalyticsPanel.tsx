/**
 * Silver Palace Combat Simulator — KPI Ribbon, Rotation Mode Report, Monte Carlo Bar,
 * ARIA Virtualized Ledger & Tabbed Analytics Panel (P5 + Phase B1/B4)
 */

import { useMemo, useRef, useState } from 'preact/hooks';
import {
  RNG_MODE,
  SIM_EVENT_KIND,
  type CompactEventRow,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { ContributionTab } from './analytics/ContributionTab';
import { EventDetailDrawer } from './analytics/EventDetailDrawer';
import { AbDiffTab, BuffsTab, ResonanceTab, SurvivalTab } from './analytics/ResonanceSurvivalTabs';
import { ResourceLedgerTab } from './analytics/ResourceLedgerTab';
import {
  formatActorDisplayName,
  formatEventKindLabel,
  formatEventOutcomeHuman,
  formatSimulationWarningHuman,
  formatTargetDisplayName,
  formatValidationIssueHuman,
  isZhLocale,
  type FormatterContext,
} from './eventFormatters';
import { RotationModeSummaryCard } from './panels/RotationModeSummaryCard';
import type { AnalyticsPanelTab, CombatWorkbenchStore, EventFilterKind } from './store';
import { EntityIcon } from './ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

const ROW_HEIGHT = 34;
const VIEWPORT_ROWS = 10;
const OVERSCAN = 4;

export function AnalyticsPanel({ store, catalog }: Props) {
  const [scrollTop, setScrollTop] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const filter = store.eventFilter.value;
  const selSeq = store.selectedEventSeq.value;
  const mcProg = store.mcProgress.value;
  const activeTab: AnalyticsPanelTab = store.activeAnalyticsTab.value;
  const setActiveTab = (next: AnalyticsPanelTab) => {
    store.activeAnalyticsTab.value = next;
  };

  const actorLabel = (id: string): string =>
    formatActorDisplayName(id, catalog, locale, store.scenario.value);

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
  const startIdx = Math.max(
    0,
    Math.floor(Math.max(0, scrollTop - HEADER_HEIGHT) / ROW_HEIGHT) - OVERSCAN,
  );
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

  return (
    <section class="csim-analytics">
      {(res.issues.some((i) => i.severity === 'warning') || res.energyByActor) && (
        <div class="csim-aux-strips">
          {res.issues.some((i) => i.severity === 'warning') && (
            <details class="csim-aux-details" data-testid="simulation-warnings-panel">
              <summary>
                {s.warningsHeading} ({res.issues.filter((i) => i.severity === 'warning').length})
              </summary>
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
                {Object.entries(res.energyByActor).map(([id, energy]) => {
                  const ch = catalog.characters.find((c) => c.characterId === id);
                  const liquid = res.permanentLiquidByActor?.[id] ?? 0;
                  return (
                    <span key={id} class="csim-mono csim-actor-inline-chip">
                      {ch && (
                        <EntityIcon
                          src={ch.avatar ?? ch.hudBust}
                          size={18}
                          rarity={ch.rarity}
                          fallbackText={actorLabel(id)}
                        />
                      )}
                      <span>
                        {actorLabel(id)} · {s.energyBarLabel} {energy.toFixed(1)} · {s.liquidBarLabel}{' '}
                        {typeof liquid === 'number' ? liquid.toFixed(1) : liquid}
                      </span>
                    </span>
                  );
                })}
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
              {res.targetSummaries.length} {isZhLocale(locale) ? '个目标' : 'targets'}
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
          <span class="csim-subtext">
            {s.weakBaseLabel} {res.enemyState.poise.staticWeakenDurationMs / 1000} s
          </span>
          <span class="csim-subtext">
            {s.weakCapLabel} {res.enemyState.poise.weakExtensionBudgetMs / 1000} s
          </span>
          {res.enemyState.poise.isWeak && (
            <span class="csim-subtext">
              {s.weakUsedLabel} {res.enemyState.poise.weakExtensionUsedMs} ms
            </span>
          )}
        </div>
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiHitStopLost}</span>
          <strong class="csim-kpi__val csim-mono">
            {m.totalActorTimeLostToHitStopMs.toFixed(1)}ms ({m.hitStopCount})
          </strong>
        </div>
      </div>

      {/* Phase B4: Rotation Mode Report (Repeatable / Opening+Cycle / Kill TTK) */}
      {res.modeReport && res.modeReport.mode !== 'single' && (
        <RotationModeSummaryCard store={store} catalog={catalog} report={res.modeReport} />
      )}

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
            <span>
              {s.mcP5}: <b class="csim-mono">{Math.round(res.mcSummary.p5Damage).toLocaleString()}</b>
            </span>
            <span>
              {s.mcMedian}:{' '}
              <b class="csim-mono">{Math.round(res.mcSummary.medianDamage).toLocaleString()}</b>
            </span>
            <span>
              {s.mcMean}:{' '}
              <b class="csim-mono">{Math.round(res.mcSummary.meanDamage).toLocaleString()}</b> (
              {res.mcSummary.meanDps.toFixed(1)} DPS)
            </span>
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
            <span>
              {s.mcP95}: <b class="csim-mono">{Math.round(res.mcSummary.p95Damage).toLocaleString()}</b>
            </span>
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
                aria-selected={activeTab === 'contribution'}
                class={`csim-tab ${activeTab === 'contribution' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('contribution')}
                data-testid="tab-contribution"
              >
                {s.panelTabContribution}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'resources'}
                class={`csim-tab ${activeTab === 'resources' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('resources')}
                data-testid="tab-resources"
              >
                {s.panelTabResources} ({res.resourceLedger?.length ?? 0})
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
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs csim-analytics-jump-btn"
                data-testid="analytics-open-ranking-btn"
                onClick={() => store.setActiveView('ranking')}
              >
                {s.analyticsOpenRankingBtn}
              </button>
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
                              <span class="csim-time-short">{row.worldMs.toFixed(0)}ms</span>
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
            <BuffsTab store={store} catalog={catalog} actorLabel={actorLabel} />
          )}
          {activeTab === 'resonance' && (
            <ResonanceTab store={store} catalog={catalog} actorLabel={actorLabel} />
          )}
          {activeTab === 'survival' && (
            <SurvivalTab store={store} catalog={catalog} actorLabel={actorLabel} />
          )}
          {activeTab === 'contribution' && (
            <ContributionTab store={store} catalog={catalog} actorLabel={actorLabel} />
          )}
          {activeTab === 'resources' && (
            <ResourceLedgerTab store={store} catalog={catalog} actorLabel={actorLabel} />
          )}
          {activeTab === 'diff' && res.abComparison && (
            <AbDiffTab store={store} fmtCtx={fmtCtx} jumpToEventSeq={jumpToEventSeq} />
          )}
        </div>

        {showDetailDrawer && (
          <EventDetailDrawer store={store} catalog={catalog} fmtCtx={fmtCtx} />
        )}
      </div>
    </section>
  );
}
