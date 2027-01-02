/**
 * Silver Palace Combat Simulator — Automatic Rotation Optimizer Panel (M5c)
 *
 * Non-destructive workbench panel combining:
 * - Phase 1: Safe Cancel-Frame Compaction (damage-preservation guard vs shortest-time,
 *   switch causality lock, optional idle switch pull-forward, per-step diagnostics).
 * - Phase 2: Deterministic Expected-Crit Beam Search (blank or continuation after selected
 *   command, depth 3–8, single-carry or legal team switching, 3 objectives, skill filter,
 *   streaming multi-worker progress & <50ms Stop, compact DSL previews).
 * - Post-Search: One-click Top-3 parallel Monte Carlo verification.
 * - Preview A/B (zero main-axis pollution) & single-step atomic Undo Apply.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  CRIT_POLICY,
  RNG_MODE,
  dslCatalogFromEntityCatalog,
  materializeCandidateScenario,
  scenarioToDsl,
  type BeamSearchObjective,
  type CompactionMode,
  type CompactionStepReason,
  type OptimizerSkillMetadata,
  type ScenarioCommand,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { isZhLocale } from '../../data/combatSimStrings';
import type { CombatWorkbenchStore } from './store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

function formatAnchor(anchor: ScenarioCommand['anchor']): string {
  return anchor.type === 'relative'
    ? `@${anchor.afterCmdId}+F${anchor.localFrame}`
    : `@${anchor.timeMs}ms`;
}

function formatSigned(val: number, digits = 0): string {
  const rounded = digits > 0 ? val.toFixed(digits) : Math.round(val).toLocaleString();
  return val >= 0 ? `+${rounded}` : `${rounded}`;
}

export function OptimizerPanel({ store, catalog }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const scenarioValid = store.scenarioValid.value;
  const locale = store.locale.value;
  const selCmdId = store.selectedCommandId.value;
  const compacting = store.compacting.value;
  const compMode = store.compactionMode.value;
  const compactSwitches = store.compactIdleSwitches.value;
  const compRes = store.compactionResult.value;
  const palette = store.optimizerPalette.value;
  const optRunning = store.optimizerRunning.value;
  const optProg = store.optimizerProgress.value;
  const optRes = store.optimizerResult.value;
  const optBase = store.optimizerBaseScenario.value ?? sc;
  const mcRunning = store.optimizerMcRunning.value;
  const mcProg = store.optimizerMcProgress.value;
  const mcEntries = store.optimizerMcEntries.value;

  const [startMode, setStartMode] = useState<'selected' | 'blank'>('selected');
  const [depth, setDepth] = useState<number>(4);
  const [beamWidth, setBeamWidth] = useState<number>(6);
  const [objective, setObjective] = useState<BeamSearchObjective>('totalPopupDamage');
  const [allowSwitching, setAllowSwitching] = useState<boolean>(false);
  const [mcVerifyIter, setMcVerifyIter] = useState<200 | 1000>(200);
  const [selectedSkillKeys, setSelectedSkillKeys] = useState<readonly string[]>([]);

  const dslCatalog = useMemo(() => dslCatalogFromEntityCatalog(catalog), [catalog]);
  const rosterKey = sc ? sc.roster.map((r) => r.characterId).join(',') : '';
  const canSwitch = (sc?.roster.length ?? 0) >= 2;

  // Refresh shard skill palette whenever roster changes
  useEffect(() => {
    if (!sc || !store.packReady.value) return;
    void store.refreshOptimizerPalette();
  }, [rosterKey, store.packReady.value]);

  // Synchronize default checked skill keys whenever palette updates
  useEffect(() => {
    if (palette.length === 0) return;
    setSelectedSkillKeys(palette.filter((p) => p.defaultSelected).map((p) => p.key));
  }, [palette]);

  useEffect(() => {
    if (!canSwitch && allowSwitching) setAllowSwitching(false);
  }, [canSwitch, allowSwitching]);

  const charSkillLabel = useMemo(() => {
    const map = new Map<string, string>();
    const zh = isZhLocale(locale);
    for (const ch of catalog.characters) {
      for (const sk of ch.skills) {
        map.set(`${ch.characterId}:${sk.skillId}`, zh ? sk.labels.zh : sk.labels.en);
      }
    }
    return map;
  }, [catalog, locale]);

  const charName = (cid: string): string => {
    const ch = catalog.characters.find((c) => c.characterId === cid);
    return ch ? ch.names[locale] : cid;
  };

  const paletteByChar = useMemo(() => {
    const grouped = new Map<string, OptimizerSkillMetadata[]>();
    for (const item of palette) {
      const list = grouped.get(item.characterId) ?? [];
      list.push(item);
      grouped.set(item.characterId, list);
    }
    return Array.from(grouped.entries());
  }, [palette]);

  const mcByCandIndex = useMemo(() => {
    const m = new Map<number, (typeof mcEntries)[number]>();
    for (const entry of mcEntries) m.set(entry.candidateIndex, entry);
    return m;
  }, [mcEntries]);

  if (!sc) return null;

  const selectedKeySet = new Set(selectedSkillKeys);
  const toggleSkillKey = (key: string) => {
    setSelectedSkillKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const reasonLabel = (reason: CompactionStepReason): string => {
    if (reason === 'compacted') return s.optStepReasonCompacted;
    if (reason === 'preserved_for_buff_window') return s.optStepReasonBuffGuard;
    if (reason === 'locked_by_switch') return s.optStepReasonSwitchLock;
    return s.optStepReasonOptimal;
  };

  const anchorSummary = (() => {
    if (startMode === 'blank') return s.optAnchorInfoBlank;
    if (selCmdId && sc.commands.some((c) => c.id === selCmdId)) {
      return s.optAnchorInfoSelectedFmt.replace('{cmd}', selCmdId);
    }
    return s.optAnchorInfoEndFmt.replace('{n}', String(sc.commands.length));
  })();

  const handleRunSearch = () => {
    void store.runBeamSearch({
      startMode,
      depth,
      beamWidth,
      objective,
      allowSwitching: allowSwitching && canSwitch,
      enabledSkillKeys: selectedSkillKeys.length > 0 ? selectedSkillKeys : undefined,
    });
  };

  const progPct = (() => {
    if (!optProg || optProg.totalPlies <= 0) return 0;
    const plyFrac =
      optProg.totalInPly > 0 ? optProg.completedInPly / optProg.totalInPly : 0;
    return Math.min(100, (((optProg.ply - 1) + plyFrac) / optProg.totalPlies) * 100);
  })();

  return (
    <div class="csim-opt-panel csim-stack csim-pad" data-testid="optimizer-panel">
      {!scenarioValid && (
        <div class="csim-callout csim-callout--err" role="alert" data-testid="opt-invalid-notice">
          {s.invalidScenarioOptDisabled}
        </div>
      )}
      {/* Phase 1: Safe Cancel-Frame Compaction */}
      <section class="csim-opt-section" aria-label={s.optHeadingPhase1}>
        <div class="csim-row-between">
          <h4 class="csim-section-label">{s.optHeadingPhase1}</h4>
          {compacting ? (
            <button
              type="button"
              class="csim-btn csim-btn--sm csim-btn--danger"
              onClick={() => store.cancelCompaction()}
              data-testid="opt-panel-compact-stop-btn"
            >
              {s.optStopBtn}
            </button>
          ) : (
            <button
              type="button"
              class="csim-btn csim-btn--sm csim-btn--brass"
              disabled={!scenarioValid || sc.commands.length < 2}
              onClick={() => void store.runOneClickCompaction()}
              data-testid="opt-panel-compact-btn"
            >
              {s.optCompactBtn}
            </button>
          )}
        </div>

        <div class="csim-opt-controls">
          <div class="csim-row-gap">
            <button
              type="button"
              class={`csim-pill ${compMode === 'preserve_damage' ? 'is-active' : ''}`}
              onClick={() => {
                store.compactionMode.value = 'preserve_damage' as CompactionMode;
                if (compRes) void store.runOneClickCompaction('preserve_damage');
              }}
              data-testid="opt-compact-mode-preserve"
            >
              {s.optCompactModePreserve}
            </button>
            <button
              type="button"
              class={`csim-pill ${compMode === 'shortest_time' ? 'is-active' : ''}`}
              onClick={() => {
                store.compactionMode.value = 'shortest_time' as CompactionMode;
                if (compRes) void store.runOneClickCompaction('shortest_time');
              }}
              data-testid="opt-compact-mode-shortest"
            >
              {s.optCompactModeShortest}
            </button>
          </div>
          <label class="csim-check-row">
            <input
              type="checkbox"
              checked={compactSwitches}
              onChange={(e) => {
                store.compactIdleSwitches.value = (e.target as HTMLInputElement).checked;
              }}
            />
            <span>{s.optCompactIdleSwitches}</span>
          </label>
        </div>

        {compRes && (
          <div class="csim-opt-compact-card" data-testid="opt-compact-diagnostics">
            <div class="csim-row-between">
              <span class="csim-mono csim-opt-summary">
                {s.optCompactSummaryFmt
                  .replace('{frames}', String(compRes.totalFramesSaved))
                  .replace(
                    '{ms}',
                    String(Math.max(0, Math.round(compRes.baselineFinishMs - compRes.optimizedFinishMs))),
                  )
                  .replace('{dmgDelta}', formatSigned(compRes.optimizedDamage - compRes.baselineDamage))
                  .replace('{dpsDelta}', formatSigned(compRes.optimizedDps - compRes.baselineDps, 1))
                  .replace('{elapsed}', compRes.elapsedMs.toFixed(1))}
              </span>
              <div class="csim-row-gap">
                <button
                  type="button"
                  class="csim-btn csim-btn--xs"
                  onClick={() =>
                    store.previewOptimizerCandidate(compRes.scenario, s.optCompactBannerTitle)
                  }
                  data-testid="opt-compact-preview-btn"
                >
                  {s.optBtnPreviewAb}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--xs csim-btn--brass"
                  onClick={() => store.applyOptimizerScenario(compRes.scenario)}
                  data-testid="opt-compact-apply-btn"
                >
                  {s.optBtnApply}
                </button>
              </div>
            </div>

            {compRes.steps.length > 0 && (
              <div class="csim-table-wrap">
                <table class="csim-table">
                  <thead>
                    <tr>
                      <th>{s.optStepColCmd}</th>
                      <th>{s.optStepColChange}</th>
                      <th>{s.optStepColSaved}</th>
                      <th>{s.optStepColStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compRes.steps.map((st) => (
                      <tr key={st.commandId}>
                        <td class="csim-mono">{st.commandId}</td>
                        <td class="csim-mono">
                          {formatAnchor(st.originalAnchor)} → {formatAnchor(st.optimizedAnchor)}
                        </td>
                        <td class="csim-mono">
                          {st.framesSaved > 0 ? `-${st.framesSaved}F` : '0F'}
                        </td>
                        <td>
                          <span
                            class={`csim-badge ${
                              st.reason === 'preserved_for_buff_window'
                                ? 'csim-badge--warn'
                                : st.reason === 'compacted'
                                  ? 'csim-badge--brass'
                                  : ''
                            }`}
                          >
                            {reasonLabel(st.reason)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Phase 2: Deterministic Beam Search */}
      <section class="csim-opt-section" aria-label={s.optHeadingPhase2}>
        <div class="csim-row-between">
          <h4 class="csim-section-label">{s.optHeadingPhase2}</h4>
          <span class="csim-hint">{anchorSummary}</span>
        </div>

        <div class="csim-opt-form-grid">
          <label class="csim-field">
            <span>{s.optStartModeLabel}</span>
            <select
              value={startMode}
              onChange={(e) =>
                setStartMode((e.target as HTMLSelectElement).value as 'selected' | 'blank')
              }
              data-testid="opt-start-mode-select"
            >
              <option value="selected">{s.optStartSelected}</option>
              <option value="blank">{s.optStartBlank}</option>
            </select>
          </label>

          <label class="csim-field">
            <span>{s.optDepthLabel}</span>
            <select
              value={depth}
              onChange={(e) => setDepth(Number((e.target as HTMLSelectElement).value))}
              data-testid="opt-depth-select"
            >
              {[3, 4, 5, 6, 7, 8].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label class="csim-field">
            <span>{s.optBeamWidthLabel}</span>
            <select
              value={beamWidth}
              onChange={(e) => setBeamWidth(Number((e.target as HTMLSelectElement).value))}
              data-testid="opt-beam-width-select"
            >
              {[4, 6, 8, 10].map((bw) => (
                <option key={bw} value={bw}>
                  {s.optBeamTopFmt.replace('{n}', String(bw))}
                </option>
              ))}
            </select>
          </label>

          <label class="csim-field">
            <span>{s.optObjectiveLabel}</span>
            <select
              value={objective}
              onChange={(e) =>
                setObjective((e.target as HTMLSelectElement).value as BeamSearchObjective)
              }
              data-testid="opt-objective-select"
            >
              <option value="totalPopupDamage">{s.optObjDamage}</option>
              <option value="dps">{s.optObjDps}</option>
              <option value="poiseEfficiency">{s.optObjPoise}</option>
              <option value="repeatableDps">{s.optObjRepeatableDps}</option>
              <option value="killTime">{s.optObjKillTime}</option>
            </select>
          </label>
        </div>

        <div class="csim-row-between csim-opt-toolbar">
          <label class="csim-check-row" title={!canSwitch ? s.optAllowSwitchNeedTwo : undefined}>
            <input
              type="checkbox"
              checked={allowSwitching && canSwitch}
              disabled={!canSwitch}
              onChange={(e) => setAllowSwitching((e.target as HTMLInputElement).checked)}
              data-testid="opt-allow-switch-toggle"
            />
            <span>
              {s.optAllowSwitchLabel}
              {!canSwitch && <em class="csim-muted"> ({s.optAllowSwitchNeedTwo})</em>}
            </span>
          </label>

          <div class="csim-row-gap">
            {optRunning ? (
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                onClick={() => store.cancelOptimizer()}
                data-testid="opt-stop-btn"
              >
                {s.optStopBtn}
              </button>
            ) : (
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                disabled={!scenarioValid}
                onClick={handleRunSearch}
                data-testid="opt-run-beam-btn"
              >
                {s.optStartSearchBtn}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Skill Pool Filter */}
        {palette.length > 0 && (
          <details class="csim-opt-skillpool">
            <summary class="csim-reactor-summary">
              <span class="csim-equip-sublabel">
                {s.optSkillPoolSummaryFmt
                  .replace('{selected}', String(selectedSkillKeys.length))
                  .replace('{total}', String(palette.length))}
              </span>
              <span class="csim-row-gap">
                <button
                  type="button"
                  class="csim-btn csim-btn--xs"
                  onClick={(e) => {
                    e.preventDefault();
                    setSelectedSkillKeys(palette.filter((p) => p.defaultSelected).map((p) => p.key));
                  }}
                >
                  {s.optSkillSelectCore}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--xs"
                  onClick={(e) => {
                    e.preventDefault();
                    setSelectedSkillKeys(palette.map((p) => p.key));
                  }}
                >
                  {s.optSkillSelectAll}
                </button>
              </span>
            </summary>

            <div class="csim-opt-skillpool__body">
              {paletteByChar.map(([cid, skills]) => (
                <div key={cid} class="csim-opt-skillgroup">
                  <div class="csim-opt-skillgroup__name">{charName(cid)}</div>
                  <div class="csim-opt-skillgroup__chips">
                    {skills.map((sk) => {
                      const checked = selectedKeySet.has(sk.key);
                      const label = charSkillLabel.get(sk.key) ?? `${sk.actionSlug} (${sk.skillId})`;
                      return (
                        <label
                          key={sk.key}
                          class={`csim-pill csim-opt-chip ${checked ? 'is-active' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSkillKey(sk.key)}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}

        {/* Live Beam Search Progress Bar */}
        {optRunning && optProg && (
          <div class="csim-opt-progress" role="status" aria-live="polite" data-testid="opt-progress-bar">
            <div class="csim-row-between">
              <span class="csim-mc-progress__label">
                {s.optProgressFmt
                  .replace('{ply}', String(optProg.ply))
                  .replace('{totalPlies}', String(optProg.totalPlies))
                  .replace('{done}', String(optProg.completedInPly))
                  .replace('{total}', String(optProg.totalInPly))
                  .replace('{evals}', String(optProg.totalEvaluations))
                  .replace('{workers}', String(optProg.workers))}
              </span>
              <span class="csim-mono csim-muted">{Math.round(optProg.elapsedMs)} ms</span>
            </div>
            <div class="csim-mc-progress__track" aria-hidden="true">
              <div class="csim-mc-progress__fill" style={{ width: `${progPct}%` }} />
            </div>
          </div>
        )}

        {/* Results & Post-Search Top-3 MC Verification */}
        {!optRes ? (
          <p class="csim-empty">{s.optEmptyCandidates}</p>
        ) : (
          <div class="csim-stack" data-testid="opt-results-list">
            <div class="csim-row-between csim-opt-result-head">
              <div class="csim-row-gap">
                <span class="csim-mono csim-muted">
                  {s.optResultMetaFmt
                    .replace('{plies}', String(optRes.pliesCompleted))
                    .replace('{totalPlies}', String(optRes.totalPlies))
                    .replace('{evals}', String(optRes.totalEvaluations))
                    .replace('{ms}', String(Math.round(optRes.elapsedMs)))}
                </span>
                {optRes.cancelled && (
                  <span class="csim-badge csim-badge--warn">{s.optCancelledBadge}</span>
                )}
                {optRes.budgetExhausted && (
                  <span class="csim-badge">{s.optBudgetBadge}</span>
                )}
                {optRes.partialSolution && (
                  <span class="csim-badge csim-badge--warn" data-testid="opt-partial-badge">
                    {s.optPartialBadgeFmt
                      .replace('{plies}', String(optRes.pliesCompleted))
                      .replace('{totalPlies}', String(optRes.totalPlies))
                      .replace('{reason}', optRes.incompleteReason ?? s.optIncompleteFallback)}
                  </span>
                )}
              </div>

              <div class="csim-row-gap">
                <select
                  class="csim-reactor-select"
                  value={mcVerifyIter}
                  disabled={mcRunning}
                  onChange={(e) =>
                    setMcVerifyIter(
                      Number((e.target as HTMLSelectElement).value) === 1000 ? 1000 : 200,
                    )
                  }
                  aria-label={s.optMcVerifyHeading}
                >
                  <option value={200}>{s.optMcVerify200}</option>
                  <option value={1000}>{s.optMcVerify1000}</option>
                </select>
                {mcRunning ? (
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs"
                    onClick={() => store.cancelOptimizer()}
                  >
                    {s.optStopBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs"
                    disabled={!scenarioValid}
                    onClick={() => void store.runTopKMonteCarloVerify(mcVerifyIter)}
                    data-testid="opt-verify-mc-btn"
                  >
                    {s.optMcVerifyBtn}
                  </button>
                )}
              </div>
            </div>

            {mcRunning && mcProg && (
              <div class="csim-opt-progress" role="status" aria-live="polite">
                <span class="csim-mc-progress__label">
                  {s.optMcVerifyRunningFmt
                    .replace('{idx}', String(mcProg.candidateIndex + 1))
                    .replace('{topN}', String(mcProg.topN))
                    .replace('{done}', String(mcProg.completed))
                    .replace('{total}', String(mcProg.total))
                    .replace('{workers}', String(mcProg.workers))}
                </span>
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

            {(() => {
              const activeUsesExpected =
                sc.rngMode === RNG_MODE.Deterministic && sc.critPolicy === CRIT_POLICY.ExpectedValue;
              if (activeUsesExpected) return null;
              const activeModeLabel =
                sc.rngMode === RNG_MODE.MonteCarlo1000
                  ? s.rngMonteCarlo
                  : sc.rngMode === RNG_MODE.SingleSeed
                    ? s.rngSingleSeed
                    : sc.critPolicy === CRIT_POLICY.ForcedCrit
                      ? s.rngForceCrit
                      : s.rngNonCrit;
              return (
                <div
                  class="csim-callout csim-subtext"
                  data-testid="opt-policy-mismatch-note"
                >
                  {s.optScorePolicyMismatchFmt.replace('{mode}', activeModeLabel)}
                </div>
              );
            })()}

            <div class="csim-opt-cards">
              {optRes.topK.map((cand, idx) => {
                const candScenario = materializeCandidateScenario(optBase ?? sc, cand);
                const dslPreview = scenarioToDsl(candScenario, dslCatalog);
                const mc = mcByCandIndex.get(idx);
                const rankLabel = s.optCandRankFmt.replace('{rank}', String(idx + 1));
                const mcRankShifted = mc !== undefined && mc.mcRank !== idx + 1;
                return (
                  <article
                    key={`${idx}-${cand.score}-${cand.commands.length}`}
                    class={`csim-opt-card ${idx === 0 ? 'is-top' : ''}`}
                    data-testid={`opt-candidate-${idx}`}
                  >
                    <header class="csim-row-between">
                      <div class="csim-row-gap">
                        <span class={`csim-badge ${idx === 0 ? 'csim-badge--brass' : ''}`}>
                          {rankLabel}
                        </span>
                        <span
                          class="csim-badge"
                          data-testid={`opt-score-policy-badge-${idx}`}
                        >
                          {s.optScorePolicyTag}
                        </span>
                        {cand.switchCommands.length > 0 && (
                          <span class="csim-badge">
                            {s.optCandSwitchesFmt.replace('{n}', String(cand.switchCommands.length))}
                          </span>
                        )}
                        {mcRankShifted && (
                          <span class="csim-badge csim-badge--warn">{s.optMcRankShiftBadge}</span>
                        )}
                      </div>
                      <div class="csim-row-gap">
                        <button
                          type="button"
                          class="csim-btn csim-btn--xs"
                          onClick={() => store.previewOptimizerCandidate(candScenario, rankLabel)}
                          data-testid={`opt-cand-preview-${idx}`}
                        >
                          {s.optBtnPreviewAb}
                        </button>
                        <button
                          type="button"
                          class="csim-btn csim-btn--xs csim-btn--brass"
                          onClick={() => store.applyOptimizerScenario(candScenario)}
                          data-testid={`opt-cand-apply-${idx}`}
                        >
                          {s.optBtnApply}
                        </button>
                      </div>
                    </header>

                    <div class="csim-mc-metrics csim-mono">
                      <span>
                        {s.kpiPopupDamage}:{' '}
                        <b>{Math.round(cand.totalPopupDamage).toLocaleString()}</b>
                      </span>
                      <span>
                        {s.optCandEffDps}:{' '}
                        <b>{(cand.effectiveDps ?? cand.dps).toFixed(1)}</b>
                      </span>
                      <span>
                        {s.optCandFinishMs}:{' '}
                        <b>{cand.effectiveFinishMs ?? sc.durationMs} ms</b>
                      </span>
                      <span>
                        {s.optCandPoise}:{' '}
                        <b>
                          {Math.round(cand.totalStunAdded ?? 0)}
                          {(cand.weakEnterCount ?? 0) > 0
                            ? ` (${cand.weakEnterCount}× @ ${Math.round(cand.firstWeakWorldMs ?? 0)}ms)`
                            : ''}
                        </b>
                      </span>
                    </div>

                    {mc && (
                      <div class="csim-callout csim-mono csim-opt-mc-line">
                        {s.optMcBadgeFmt
                          .replace('{rank}', String(mc.mcRank))
                          .replace('{mean}', Math.round(mc.mcSummary.meanDamage).toLocaleString())
                          .replace('{p5}', Math.round(mc.mcSummary.p5Damage).toLocaleString())
                          .replace('{p95}', Math.round(mc.mcSummary.p95Damage).toLocaleString())}
                      </div>
                    )}

                    <pre class="csim-opt-dsl csim-mono">{dslPreview}</pre>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
