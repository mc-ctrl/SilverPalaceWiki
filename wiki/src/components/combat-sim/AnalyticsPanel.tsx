/**
 * Silver Palace Combat Simulator — KPI Ribbon, Monte Carlo Bar, ARIA Virtualized Ledger & Lazy Event Inspector (P5)
 *
 * Uses constant-DOM-node virtualized scrolling (`role="grid"`) for arbitrary-length event traces
 * and lazily queries the Worker RingBuffer (`GET_EVENT_DETAIL`) on row click.
 */

import { useMemo, useRef, useState } from 'preact/hooks';
import {
  DAMAGE_ROUTE,
  SIM_EVENT_KIND,
  type CompactEventRow,
  type DamageBreakdown,
  type ResonanceProcRecord,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { OptimizerPanel } from './OptimizerPanel';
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

const EVENT_KIND_LABELS: Readonly<Record<string, { readonly zh: string; readonly en: string }>> = {
  [SIM_EVENT_KIND.InputReleased]: { zh: '输入触发', en: 'Input' },
  [SIM_EVENT_KIND.CommandAccepted]: { zh: '指令受理', en: 'Cmd Accepted' },
  [SIM_EVENT_KIND.CommandRejected]: { zh: '指令拒绝', en: 'Cmd Rejected' },
  [SIM_EVENT_KIND.CommandSkippedParentFailed]: { zh: '前序失败跳过', en: 'Cmd Skipped' },
  [SIM_EVENT_KIND.MoveCancelAccepted]: { zh: '取消帧衔接', en: 'Cancel Link' },
  [SIM_EVENT_KIND.CastStart]: { zh: '招式起手', en: 'Cast Start' },
  [SIM_EVENT_KIND.StateEnter]: { zh: '状态进入', en: 'State Enter' },
  [SIM_EVENT_KIND.StateTransition]: { zh: '状态切换', en: 'State Switch' },
  [SIM_EVENT_KIND.CastExit]: { zh: '招式收尾', en: 'Cast End' },
  [SIM_EVENT_KIND.TaskStart]: { zh: '动作段开始', en: 'Task Start' },
  [SIM_EVENT_KIND.TaskEnd]: { zh: '动作段结束', en: 'Task End' },
  [SIM_EVENT_KIND.HitContact]: { zh: '命中接触', en: 'Hit Contact' },
  [SIM_EVENT_KIND.DamageSettled]: { zh: '伤害结算', en: 'Damage Settled' },
  [SIM_EVENT_KIND.HitStopApplied]: { zh: '命中顿帧', en: 'HitStop' },
  [SIM_EVENT_KIND.CustomizerAttack]: { zh: '衍生攻击', en: 'Extra Attack' },
  [SIM_EVENT_KIND.CustomizerEffect]: { zh: '机制效果', en: 'Kit Effect' },
  [SIM_EVENT_KIND.CooldownStart]: { zh: '进入冷却', en: 'CD Start' },
  [SIM_EVENT_KIND.ResourceConsumed]: { zh: '消耗资源', en: 'Resource Used' },
  [SIM_EVENT_KIND.BuffAcquired]: { zh: '施加状态', en: 'Buff Applied' },
  [SIM_EVENT_KIND.BuffExpired]: { zh: '状态到期', en: 'Buff Expired' },
  [SIM_EVENT_KIND.BuffRemoved]: { zh: '状态移除', en: 'Buff Removed' },
  [SIM_EVENT_KIND.BuffPausedBg]: { zh: '后台暂停', en: 'Buff Paused' },
  [SIM_EVENT_KIND.BuffResumedFg]: { zh: '前台恢复', en: 'Buff Resumed' },
  [SIM_EVENT_KIND.BuffDotTick]: { zh: '持续跳伤', en: 'DoT Tick' },
  [SIM_EVENT_KIND.AffixTriggered]: { zh: '词缀触发', en: 'Affix Trigger' },
  [SIM_EVENT_KIND.BonusAttackApplied]: { zh: '协同追击', en: 'Bonus Attack' },
  [SIM_EVENT_KIND.CharacterSwitch]: { zh: '角色切换', en: 'Char Switch' },
  [SIM_EVENT_KIND.SwitchRejected]: { zh: '切人拒绝', en: 'Switch Rejected' },
  [SIM_EVENT_KIND.CoaxialTriggered]: { zh: '合轴续播', en: 'Coaxial Cast' },
  [SIM_EVENT_KIND.TeamShieldApplied]: { zh: '团队护盾', en: 'Team Shield' },
  [SIM_EVENT_KIND.ShieldExpired]: { zh: '护盾消散', en: 'Shield Expired' },
  [SIM_EVENT_KIND.UltimateTimeStopStart]: { zh: '爆发时停起', en: 'Ult TimeStop' },
  [SIM_EVENT_KIND.UltimateTimeStopEnd]: { zh: '爆发时停止', en: 'Ult Resume' },
  [SIM_EVENT_KIND.EnemyCastStart]: { zh: '敌招起手', en: 'Enemy Cast' },
  [SIM_EVENT_KIND.EnemyWarningStart]: { zh: '黄光预警', en: 'Enemy Warning' },
  [SIM_EVENT_KIND.EnemyWarningEnd]: { zh: '预警结束', en: 'Warning End' },
  [SIM_EVENT_KIND.EnemyHitContact]: { zh: '敌招命中', en: 'Enemy Hit' },
  [SIM_EVENT_KIND.EnemyCastEnd]: { zh: '敌招结束', en: 'Enemy Cast End' },
  [SIM_EVENT_KIND.EnemyWeakEnter]: { zh: '破韧虚弱', en: 'Weak Enter' },
  [SIM_EVENT_KIND.EnemyWeakExit]: { zh: '虚弱恢复', en: 'Weak Exit' },
  [SIM_EVENT_KIND.EnemyPoiseWindow]: { zh: '破招窗口', en: 'Poise Window' },
  [SIM_EVENT_KIND.PlayerDefenseReaction]: { zh: '防御反制', en: 'Defense React' },
  [SIM_EVENT_KIND.PlayerDamageTaken]: { zh: '角色受击', en: 'Damage Taken' },
  [SIM_EVENT_KIND.ResonanceStrike]: { zh: '谐振打击', en: 'Resonance Hit' },
  [SIM_EVENT_KIND.AbnormalFinalState]: { zh: '谐振终态', en: 'Resonance End' },
};

function formatEventKind(kind: string, isZh: boolean): string {
  const entry = EVENT_KIND_LABELS[kind];
  if (entry) return isZh ? entry.zh : entry.en;
  return kind
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

const ROW_HEIGHT = 34;
const VIEWPORT_ROWS = 10;
const OVERSCAN = 4;

export function AnalyticsPanel({ store, catalog }: Props) {
  const [scrollTop, setScrollTop] = useState(0);
  const [selectedResProcId, setSelectedResProcId] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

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
              <li key={`${iss.code}-${iss.path ?? ''}-${idx}`} class="csim-mono">
                {iss.path && <strong>{iss.path}</strong>}{' '}
                <span>[{iss.code}]</span> {iss.message}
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
  const showDetailDrawer = activeTab === 'ledger' || activeTab === 'resonance';
  const totalHeight = filteredRows.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(filteredRows.length, startIdx + VIEWPORT_ROWS + OVERSCAN * 2);
  const visibleRows = filteredRows.slice(startIdx, endIdx);

  return (
    <section class="csim-analytics">
      {(res.issues.some((i) => i.severity === 'warning') || res.energyByActor) && (
        <div class="csim-aux-strips">
          {res.issues.some((i) => i.severity === 'warning') && (
            <details class="csim-aux-details">
              <summary>{s.warningsHeading} ({res.issues.filter((i) => i.severity === 'warning').length})</summary>
              <div class="csim-aux-details__body">
                {res.issues
                  .filter((i) => i.severity === 'warning')
                  .map((i, idx) => (
                    <div key={`${i.path ?? i.code}-${idx}`}>{i.message}</div>
                  ))}
              </div>
            </details>
          )}
          {res.energyByActor && Object.keys(res.energyByActor).length > 0 && (
            <details class="csim-aux-details">
              <summary>{s.energyLiquidHeading}</summary>
              <div class="csim-aux-details__body csim-res-blended-chips">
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
      {/* KPI Ribbon (10 symmetrical cards: 5x2 desktop / 2x5 mobile) */}
      <div class="csim-kpi-grid" data-testid="kpi-ribbon">
        <div class="csim-kpi">
          <span class="csim-kpi__label">{s.kpiPopupDamage}</span>
          <strong class="csim-kpi__val csim-mono" data-testid="kpi-popup-damage">
            {m.totalPopupDamage.toLocaleString()}
          </strong>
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

              {/* ARIA Virtualized Grid */}
              <div class="csim-vgrid" role="grid" aria-rowcount={filteredRows.length + 1}>
                <div class="csim-vgrid__header" role="row" aria-rowindex={1}>
                  <span role="columnheader">{s.colSeq}</span>
                  <span role="columnheader">{s.colTime}</span>
                  <span role="columnheader">{s.colFrame}</span>
                  <span role="columnheader">{s.colActor}</span>
                  <span role="columnheader">{s.colEvent}</span>
                  <span role="columnheader">{s.colResult}</span>
                </div>
                <div
                  ref={scrollRef}
                  class="csim-vgrid__scroll"
                  style={{ height: `${VIEWPORT_ROWS * ROW_HEIGHT}px` }}
                  onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
                  data-testid="virtual-event-grid"
                >
                  <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
                    {visibleRows.map((row, localIdx) => {
                      const absIdx = startIdx + localIdx;
                      const isSelected = selSeq === row.seq;
                      const isErr =
                        row.kind === SIM_EVENT_KIND.CommandRejected ||
                        row.kind === SIM_EVENT_KIND.SwitchRejected;
                      const isHit = row.hasDamageDetail;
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
                          <span role="gridcell" class="csim-mono csim-muted">#{row.seq}</span>
                          <span role="gridcell" class="csim-mono">
                            {row.worldMs.toFixed(1)} / {row.combatMs.toFixed(1)}
                          </span>
                          <span role="gridcell" class="csim-mono">
                            F{row.frame}
                            {row.actorLocalFrame !== null ? ` (L${row.actorLocalFrame})` : ''}
                          </span>
                          <span role="gridcell" class="csim-truncate">{actorLabel(row.actorId)}</span>
                          <span role="gridcell" class="csim-event-kind" title={row.kind}>
                            {formatEventKind(row.kind, locale === 'zh')}
                          </span>
                          <span role="gridcell" class="csim-mono csim-truncate">
                            {row.popupDamage !== undefined
                              ? `${row.popupDamage.toLocaleString()}${row.isCrit ? ' CRIT!' : ''}`
                              : row.reasonCode
                                ? (s.reasons[row.reasonCode] ?? row.reasonCode)
                                : row.detail ?? '—'}
                          </span>
                        </div>
                      );
                    })}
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
                      const effText = bLabel ? (locale === 'zh' ? bLabel.zh : bLabel.en) : '—';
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
                <div class="csim-table-wrap">
                  <table class="csim-table">
                    <thead>
                      <tr>
                        <th>{s.resColProc}</th>
                        <th>{s.resColElement}</th>
                        <th>{s.resColOwner}</th>
                        <th>{s.resColShares}</th>
                        <th>{s.resColDevour}</th>
                        <th>{s.resColDamage}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {res.resonance.procs.map((p) => {
                        const isZh = locale === 'zh';
                        const shares = allocateSharePercentages(p.sharesByActor);
                        const sharesStr = shares
                          .map((sh) => `${actorLabel(sh.actorId)} ${sh.pct}%`)
                          .join(' · ');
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
                        return (
                          <tr
                            key={p.procId}
                            class={`csim-clickable-row ${isSelectedProc ? 'is-selected' : ''}`}
                            onClick={() =>
                              setSelectedResProcId((prev) => (prev === p.procId ? null : p.procId))
                            }
                          >
                            <td class="csim-mono">
                              #{p.procId} @ {p.worldMs.toFixed(0)}ms
                            </td>
                            <td>
                              <span>{elLabel}</span>
                              <div class="csim-muted csim-subtext">{polLabel}</div>
                            </td>
                            <td>
                              <strong>{actorLabel(p.ownerId)}</strong>
                              {p.triggerActorId !== p.ownerId && (
                                <span class="csim-muted">
                                  {' '}
                                  ({s.resTriggerLabel}: {actorLabel(p.triggerActorId)})
                                </span>
                              )}
                            </td>
                            <td class="csim-mono">
                              <div>{sharesStr}</div>
                              <div class="csim-res-blended-chips">
                                <span>ATK {bl.atk.toFixed(1)}</span>
                                <span>
                                  {isZh ? '增伤' : 'DMG'} {fmtSignedPct(bl.dmgAddRatio)}
                                </span>
                                <span>
                                  {isZh ? '加深' : 'Deepen'} {fmtSignedPct(bl.deepenAddRatio)}
                                </span>
                                <span>
                                  {isZh ? '终伤' : 'Final'} {fmtSignedPct(bl.finalDmgAddRatio)}
                                  {Math.abs(bl.finalFlatAdd) > 1e-6
                                    ? ` ${bl.finalFlatAdd >= 0 ? '+' : ''}${bl.finalFlatAdd.toFixed(0)}`
                                    : ''}
                                </span>
                                <span>
                                  {isZh ? '元素穿' : 'EPen'} {fmtSignedPct(bl.elemPenRatio)}
                                </span>
                                <span>
                                  {isZh ? '谐振穿' : 'RPen'} {fmtSignedPct(bl.resPenRatio)}
                                </span>
                                <span>
                                  {isZh ? '谐振暴' : 'RCrit'} {(bl.resCritRateBp / 100).toFixed(1)}%/{(bl.resCritAmpBp / 100).toFixed(1)}%
                                </span>
                              </div>
                            </td>
                            <td class="csim-mono">
                              {devourParts.length > 0 ? devourParts.join(' / ') : '—'}
                            </td>
                            <td class="csim-mono">
                              {p.strikeCount} / {p.critProcs} /{' '}
                              <b>{p.totalPopupDamage.toLocaleString()}</b>
                            </td>
                          </tr>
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
              ) : (
                <div class="csim-callout csim-callout--warn">
                  <p>
                    {s.abFirstDivFmt
                      .replace('{idx}', String(res.abComparison.diff.firstDiffIndex ?? '?'))
                      .replace('{reason}', res.abComparison.diff.reason)}
                  </p>
                  <div class="csim-diff-pair csim-mono">
                    <div>
                      <strong>Baseline A ({res.abComparison.baselineFingerprint.slice(0, 8)}):</strong>{' '}
                      {res.abComparison.diff.leftEvent
                        ? `F${res.abComparison.diff.leftEvent.frame} ${res.abComparison.diff.leftEvent.worldMs}ms ${res.abComparison.diff.leftEvent.kind} ${res.abComparison.diff.leftEvent.detail ?? ''}`
                        : '—'}
                    </div>
                    <div>
                      <strong>Active B ({res.fingerprint.slice(0, 8)}):</strong>{' '}
                      {res.abComparison.diff.rightEvent
                        ? `F${res.abComparison.diff.rightEvent.frame} ${res.abComparison.diff.rightEvent.worldMs}ms ${res.abComparison.diff.rightEvent.kind} ${res.abComparison.diff.rightEvent.detail ?? ''}`
                        : '—'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Lazy Worker Event Breakdown Inspector (shown only on Ledger & Resonance tabs) */}
        {showDetailDrawer && (() => {
          const isZh = locale === 'zh';
          const selectedProc: ResonanceProcRecord | null =
            activeTab === 'resonance' && selectedResProcId !== null
              ? (res.resonance.procs.find((p) => p.procId === selectedResProcId) ?? null)
              : null;
          const renderDamageBreakdown = (bd: DamageBreakdown, attackId: number) => {
            if (bd.route === DAMAGE_ROUTE.Heal) {
              const totalHeal = bd.effectiveHeal + bd.overheal;
              return (
                <dl class="csim-dl">
                  <dt>{s.detailRoute}</dt>
                  <dd class="csim-mono">
                    {isZh ? '治疗 (Heal)' : 'Heal'} (ATK #{attackId})
                  </dd>
                  <dt>{s.detailSourceAttr}</dt>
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
                  {bd.route} (ATK #{attackId})
                </dd>
                <dt>{s.detailSourceAttr}</dt>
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
                <h3 class="csim-card__title">
                  {selectedProc ? s.resBlendedHeading : s.detailTitle}
                </h3>
                {(selSeq !== null || selectedProc !== null) && (
                  <button
                    type="button"
                    class="csim-btn csim-btn--ghost csim-btn--xs"
                    onClick={() => {
                      if (selectedProc) setSelectedResProcId(null);
                      else void store.selectEvent(null);
                    }}
                  >
                    {s.detailClose}
                  </button>
                )}
              </header>
              <div class="csim-detail-body">
                {selectedProc ? (
                  <div class="csim-stack" data-testid="resonance-proc-detail">
                    <div class="csim-detail-meta csim-mono">
                      <span>#{selectedProc.procId}</span>
                      <span>{resElementLabel(selectedProc.element)}</span>
                      <span>W:{selectedProc.worldMs.toFixed(0)}ms / C:{selectedProc.combatMs.toFixed(0)}ms</span>
                    </div>
                    <dl class="csim-dl">
                      <dt>{s.resColOwner}</dt>
                      <dd class="csim-mono">
                        {actorLabel(selectedProc.ownerId)} ({resPolicyLabel(selectedProc.overflowPolicy)})
                      </dd>
                      <dt>{isZh ? '各角色灌槽量 / 占比' : 'Gauge Contributions'}</dt>
                      <dd class="csim-mono">
                        {allocateSharePercentages(selectedProc.sharesByActor).map((sh) => (
                          <div key={sh.actorId}>
                            {actorLabel(sh.actorId)}: {(selectedProc.consumedByActor[sh.actorId] ?? 0).toFixed(1)}/{selectedProc.threshold} ({sh.pct}%)
                          </div>
                        ))}
                      </dd>
                      <dt>{isZh ? '加权攻击力' : 'Blended ATK'}</dt>
                      <dd class="csim-mono csim-highlight">{selectedProc.blended.atk.toFixed(4)}</dd>
                      <dt>{isZh ? '加权伤害加成（第二层）' : 'Blended DMG Bonus (T2)'}</dt>
                      <dd class="csim-mono">{fmtSignedPct(selectedProc.blended.dmgAddRatio, 2)}</dd>
                      <dt>{isZh ? '加权伤害加深（第三层）' : 'Blended Deepen (T3)'}</dt>
                      <dd class="csim-mono">{fmtSignedPct(selectedProc.blended.deepenAddRatio, 2)}</dd>
                      <dt>{isZh ? '加权元素穿透' : 'Blended Elem Pen'}</dt>
                      <dd class="csim-mono">{fmtSignedPct(selectedProc.blended.elemPenRatio, 2)}</dd>
                      <dt>{isZh ? '加权谐振抗性穿透' : 'Blended Res Pen'}</dt>
                      <dd class="csim-mono">{fmtSignedPct(selectedProc.blended.resPenRatio, 2)}</dd>
                      <dt>{isZh ? '加权最终伤害（第四层）' : 'Blended Final DMG (T4)'}</dt>
                      <dd class="csim-mono">
                        {fmtSignedPct(selectedProc.blended.finalDmgAddRatio, 2)}
                        {Math.abs(selectedProc.blended.finalFlatAdd) > 1e-6
                          ? ` (${selectedProc.blended.finalFlatAdd >= 0 ? '+' : ''}${selectedProc.blended.finalFlatAdd.toFixed(2)})`
                          : ''}
                      </dd>
                      <dt>{isZh ? '加权谐振暴击率 / 倍率' : 'Blended Res Crit Rate / Amp'}</dt>
                      <dd class="csim-mono">
                        {(selectedProc.blended.resCritRateBp / 100).toFixed(2)}% / {(selectedProc.blended.resCritAmpBp / 100).toFixed(2)}%
                      </dd>
                      <dt>{isZh ? '加权等级' : 'Blended Level'}</dt>
                      <dd class="csim-mono">Lv.{selectedProc.blended.attackerLevel}</dd>
                      <dt>{s.resColDamage}</dt>
                      <dd class="csim-mono csim-highlight">
                        {selectedProc.strikeCount} / {selectedProc.critProcs} / {selectedProc.totalPopupDamage.toLocaleString()}
                      </dd>
                    </dl>
                  </div>
                ) : detailLoading ? (
                  <p class="csim-empty">{s.detailLoading}</p>
                ) : !detail ? (
                  <p class="csim-empty">{s.detailEmpty}</p>
                ) : (
                  <div class="csim-stack">
                    <div class="csim-detail-meta csim-mono">
                      <span>#{detail.event.seq}</span>
                      <span title={detail.event.kind}>{formatEventKind(detail.event.kind, isZh)}</span>
                      <span>W:{detail.event.worldMs}ms / C:{detail.event.combatMs}ms</span>
                    </div>

                    {detail.event.reasonCode && (
                      <div class="csim-callout csim-callout--warn">
                        <strong>{s.detailReasonCode}:</strong> {detail.event.reasonCode}
                        <br />
                        <span>{s.reasons[detail.event.reasonCode] ?? detail.event.detail ?? ''}</span>
                      </div>
                    )}

                    {detail.damageEntry &&
                      renderDamageBreakdown(detail.damageEntry.breakdown, detail.damageEntry.attackId)}

                    {detail.event.detail && !detail.damageEntry && (
                      <p class="csim-mono csim-detail-raw">{detail.event.detail}</p>
                    )}

                    <div class="csim-neighbors">
                      <span class="csim-section-label">{s.detailNeighbors}</span>
                      <ul>
                        {detail.neighbors.map((nb) => (
                          <li
                            key={nb.seq}
                            class={`csim-mono ${nb.seq === detail.event.seq ? 'is-current' : ''}`}
                          >
                            #{nb.seq} F{nb.frame} {formatEventKind(nb.kind, isZh)} {nb.detail ? `· ${nb.detail}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          );
        })()}
      </div>
    </section>
  );
}
