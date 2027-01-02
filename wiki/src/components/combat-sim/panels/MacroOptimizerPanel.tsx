/**
 * Silver Palace Combat Simulator — Offensive Assist, Combo Macro Inspector & Macro Whole-Rotation Search Panel (Phase C1 + C2)
 *
 * Modular panel embedded inside View 3 (Ranking & Optimizer Lab):
 * - C1: Official Offensive Assist (-4%) toggle, forward-chain compliance audit badge,
 *   one-click A/B baseline comparison, and real-time 21-character Combo Macro efficiency table
 *   (Full completion vs Swap-Cancel / Coaxial off-field).
 * - C2: Whole-Rotation Macro Smart Search (30–60s Standard Cycle / Hold Burst for Stun /
 *   Offensive Assist), Fast/Deep quality, Allow Swap-Back Follow-up, Auto 60FPS Cancel Compaction,
 *   streaming progress + live best draft, `<50ms` Stop, Preview A/B & atomic Undo Apply.
 */

import { useEffect, useState } from 'preact/hooks';
import type {
  MacroSearchQuality,
  MacroSearchStrategy,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatMacroRoleLabel,
  formatSearchStageLabel,
  isZhLocale,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function MacroOptimizerPanel({ store, catalog }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const scenarioValid = store.scenarioValid.value;
  const runRes = store.runResult.value;

  const macroEntries = store.charMacrosEntries.value;
  const macroLoading = store.charMacrosLoading.value;
  const oaAudit = runRes?.offensiveAssistAudit ?? store.offensiveAssistAudit.value;
  const oaComparing = store.offensiveAssistComparing.value;
  const oaCmp = store.offensiveAssistComparison.value;

  const macroRunning = store.macroSearchRunning.value;
  const macroProg = store.macroSearchProgress.value;
  const macroRes = store.macroSearchResult.value;

  const [inspectCharId, setInspectCharId] = useState<string>('');
  const [macroViewMode, setMacroViewMode] = useState<'full' | 'swap'>('full');
  const [strategy, setStrategy] = useState<MacroSearchStrategy>('standard_cycle');
  const [quality, setQuality] = useState<MacroSearchQuality>('fast');
  const [durationSec, setDurationSec] = useState<number>(50);
  const [allowSwapBack, setAllowSwapBack] = useState<boolean>(true);
  const [adjustGear, setAdjustGear] = useState(true);
  const [enableCompaction, setEnableCompaction] = useState<boolean>(true);

  const rosterKey = sc ? sc.roster.map((r) => r.characterId).join(',') : '';

  useEffect(() => {
    if (!sc || sc.roster.length === 0) return;
    if (!sc.roster.some((r) => r.characterId === inspectCharId)) {
      setInspectCharId(sc.roster[0]!.characterId);
    }
  }, [rosterKey, inspectCharId]);

  useEffect(() => {
    if (!inspectCharId || !store.packReady.value) return;
    void store.fetchCharacterMacros(inspectCharId);
  }, [inspectCharId, store.packReady.value, sc?.offensiveAssist]);

  if (!sc) return null;

  const isZh = isZhLocale(locale);
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const charName = (cid: string): string => charById.get(cid)?.names[locale] ?? cid;

  const skillName = (cid: string, sid: string): string => {
    const ch = charById.get(cid);
    const sk = ch?.skills.find((k) => k.skillId === sid);
    return sk ? (isZh ? sk.labels.zh : sk.labels.en) : sid;
  };

  const editLabels = {
    refresh: s.macroEditBuffRefresh,
    return: s.macroEditSwapBack,
    executeEarly: s.macroEditPreBreakSwap,
    executeLate: s.macroEditPostBreakExec,
    moveUlt: s.macroEditRetimedUlt,
    trimUlt: s.macroEditTrimmedUlt,
  };
  const handleRunMacroSearch = () => {
    void store.runMacroSearch(catalog, {
      strategy,
      quality,
      targetDurationMs: Math.max(15, Math.min(60, durationSec)) * 1000,
      allowSwapBackFollowup: allowSwapBack,
      enableMicroCompaction: enableCompaction,
      optimizeEnergyLoadout: adjustGear,
    });
  };

  return (
    <div class="csim-stack" data-testid="macro-optimizer-root">
      {/* Phase C1: Offensive Assist Controls & A/B Compare */}
      <section class="csim-card csim-rank-card" data-testid="offensive-assist-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap">
            <label class="csim-check-row csim-oa-toggle">
              <input
                type="checkbox"
                checked={Boolean(sc.offensiveAssist)}
                data-testid="oa-mode-toggle"
                onChange={(e) => store.toggleOffensiveAssist((e.target as HTMLInputElement).checked)}
              />
              <strong>{s.oaToggleLabel}</strong>
            </label>
            {oaAudit && oaAudit.hasForwardChains && (
              <span
                class={`csim-badge ${oaAudit.compliant ? 'csim-badge--ok' : 'csim-badge--warn'}`}
                data-testid="oa-compliance-badge"
              >
                {oaAudit.compliant
                  ? s.oaBadgeCompliant
                  : s.oaBadgeMismatchFmt
                      .replace('{cmd}', oaAudit.firstMismatch?.commandId ?? '')
                      .replace(
                        '{sug}',
                        oaAudit.firstMismatch?.suggestedSkillId
                          ? skillName(
                              oaAudit.firstMismatch.characterId,
                              oaAudit.firstMismatch.suggestedSkillId,
                            )
                          : '-',
                      )}
              </span>
            )}
          </div>
          <button
            type="button"
            class="csim-btn csim-btn--sm"
            disabled={oaComparing || !scenarioValid}
            data-testid="oa-compare-btn"
            onClick={() => void store.compareWithOffensiveAssist()}
          >
            {oaComparing ? s.oaComparingBtn : s.oaCompareBtn}
          </button>
        </div>

        {oaCmp && (
          <div class="csim-rank-body csim-row-between csim-wrap" data-testid="oa-compare-summary">
            <span class="csim-mono csim-subtext">
              {s.oaCompareSummaryFmt
                .replace('{manual}', Math.round(oaCmp.manualDps).toLocaleString())
                .replace('{assist}', Math.round(oaCmp.assistDps).toLocaleString())
                .replace(
                  '{pct}',
                  `${oaCmp.manualOverAssistPct >= 0 ? '+' : ''}${oaCmp.manualOverAssistPct.toFixed(1)}%`,
                )}
            </span>
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              data-testid="oa-preview-ab-btn"
              onClick={() =>
                store.previewOptimizerCandidate(oaCmp.assistScenario, s.oaToggleLabel)
              }
            >
              {s.oaPreviewAssistBtn}
            </button>
          </div>
        )}
      </section>

      {/* Phase C2: Macro Whole-Rotation Smart Search */}
      <section class="csim-card csim-rank-card" data-testid="macro-search-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <h3 class="csim-card__title">{s.macroSearchHeading}</h3>
          <div class="csim-row-gap">
            {macroRunning ? (
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--danger"
                data-testid="macro-stop-btn"
                onClick={() => store.cancelMacroSearch()}
              >
                {s.macroStopBtn}
              </button>
            ) : (
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                disabled={!scenarioValid || sc.roster.length === 0}
                data-testid="macro-run-btn"
                onClick={handleRunMacroSearch}
              >
                {s.macroRunBtn}
              </button>
            )}
          </div>
        </div>

        <div class="csim-rank-body csim-stack">
          <div class="csim-macro-controls csim-wrap">
            <div class="csim-row-gap csim-wrap" role="group" aria-label={s.ariaMacroStrategy}>
              {(
                [
                  ['standard_cycle', s.macroStrategyStandard],
                  ['burst_on_stun', s.macroStrategyBurstStun],
                  ['offensive_assist', s.macroStrategyAssist],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  class={`csim-pill ${strategy === val ? 'is-active' : ''}`}
                  data-testid={`macro-strategy-${val}`}
                  onClick={() => setStrategy(val)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div class="csim-row-gap csim-wrap">
              <button
                type="button"
                class={`csim-pill ${quality === 'fast' ? 'is-active' : ''}`}
                data-testid="macro-quality-fast"
                onClick={() => setQuality('fast')}
              >
                {s.macroQualityFast}
              </button>
              <button
                type="button"
                class={`csim-pill ${quality === 'deep' ? 'is-active' : ''}`}
                data-testid="macro-quality-deep"
                onClick={() => setQuality('deep')}
              >
                {s.macroQualityDeep}
              </button>
              <label class="csim-inline-field">
                <span>{s.macroDurationLabel}</span>
                <input
                  type="number"
                  min={20}
                  max={60}
                  step={5}
                  value={durationSec}
                  class="csim-input-sm csim-mono"
                  data-testid="macro-duration-input"
                  onInput={(e) => {
                    const n = Number((e.target as HTMLInputElement).value);
                    if (Number.isFinite(n)) setDurationSec(Math.max(15, Math.min(60, n)));
                  }}
                />
                <span>s</span>
              </label>
            </div>

            <div class="csim-row-gap csim-wrap">
              <label class="csim-check-row">
                <input
                  type="checkbox"
                  checked={allowSwapBack}
                  onChange={(e) => setAllowSwapBack((e.target as HTMLInputElement).checked)}
                />
                <span>{s.macroSwapBackToggle}</span>
              </label>
              <label class="csim-check-row">
                <input
                  type="checkbox"
                  checked={enableCompaction}
                  onChange={(e) => setEnableCompaction((e.target as HTMLInputElement).checked)}
                />
                <span>{s.macroCompactToggle}</span>
              </label>
              <label class="csim-check-row">
                <input type="checkbox" data-testid="macro-adjust-gear" checked={adjustGear}
                  onChange={e => setAdjustGear(e.currentTarget.checked)} />
                <span>{s.macroTryEnergyGearLabel}</span>
              </label>
            </div>
          </div>

          {macroRunning && macroProg && (
            <div class="csim-subcard csim-stack csim-stack--tight" data-testid="macro-progress">
              <span class="csim-mono csim-subtext">
                {s.macroProgressFmt
                  .replace('{stage}', formatSearchStageLabel(macroProg.stage, locale))
                  .replace('{done}', String(macroProg.completed))
                  .replace('{total}', String(macroProg.total))
                  .replace('{evals}', String(macroProg.evaluated))
                  .replace('{ms}', String(Math.round(macroProg.elapsedMs)))}
              </span>
              {macroProg.bestSoFar && (
                <span class="csim-mono csim-subtext csim-highlight">
                  {s.macroLiveBestFmt
                    .replace('{label}', macroProg.bestSoFar.templateLabel)
                    .replace('{dps}', Math.round(macroProg.bestSoFar.repeatableDps).toLocaleString())}
                </span>
              )}
            </div>
          )}

          {macroRes && macroRes.candidates.length > 0 ? (
            <div class="csim-stack csim-stack--tight" data-testid="macro-results">
              <p data-testid="macro-summary" class="csim-mono csim-muted csim-subtext">
                {s.macroSummaryFmt
                  .replace('{evals}', String(macroRes.totalEvaluations))
                  .replace('{ms}', String(Math.round(macroRes.elapsedMs)))
                  .replace('{n}', String(macroRes.candidates.length))}
              </p>
              <div class="csim-table-wrap">
                <table class="csim-table">
                  <thead>
                    <tr>
                      <th>{s.macroColTemplate}</th>
                      <th>{s.macroColRepDps}</th>
                      <th>{s.macroColCycle}</th>
                      <th>{s.macroColCompact}</th>
                      <th>{s.rankColAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {macroRes.candidates.map((cand) => (
                      <tr key={cand.id} data-testid={`macro-cand-${cand.id}`}>
                        <td>
                          <strong>{cand.templateLabel}</strong>
                          {cand.edit && <span class="csim-badge">{editLabels[cand.edit]}</span>}
                          {cand.trimmedUltimates && <span class="csim-badge">{editLabels.trimUlt} ×{cand.trimmedUltimates}</span>}
                          {cand.erNotes.some(n => n.adjustedLoadout) && (
                            <span class="csim-badge">{s.macroGearChangedBadge}</span>
                          )}
                          <div class="csim-muted csim-subtext csim-mono">
                            {s.macroCandMetaFmt
                              .replace('{cmds}', String(cand.acceptedCommands))
                              .replace('{sw}', String(cand.acceptedSwitches))
                              .replace('{sec}', (cand.effectiveFinishMs / 1000).toFixed(1))}
                          </div>
                          {cand.erNotes.length > 0 && (
                            <div class="csim-subtext csim-mono csim-warn-text">
                              {cand.erNotes
                                .map((n) =>
                                  s.macroErNoteFmt
                                    .replace('{char}', charName(n.characterId))
                                    .replace('{cur}', n.currentErPct.toFixed(1))
                                    .replace('{req}', n.requiredErPct?.toFixed(1) ?? '?'),
                                )
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td class="csim-mono">
                          <strong>{Math.round(cand.repeatableDps).toLocaleString()}</strong>
                          <div class="csim-muted csim-subtext">
                            ({Math.round(cand.dps).toLocaleString()})
                          </div>
                        </td>
                        <td>
                          <span
                            class={`csim-badge ${cand.cycleSustainable ? 'csim-badge--ok' : 'csim-badge--warn'}`}
                          >
                            {cand.killed && cand.killCombatMs !== null
                              ? s.rotModeTtkShortFmt.replace('{sec}', (cand.killCombatMs / 1000).toFixed(2))
                              : cand.cycleSustainable ? s.rotModeSustainableOk : s.rotModeSustainableFail}
                          </span>
                        </td>
                        <td class="csim-mono">
                          {cand.framesSavedByCompaction > 0
                            ? `-${cand.framesSavedByCompaction}F`
                            : '0F'}
                        </td>
                        <td>
                          <div class="csim-row-gap">
                            <button
                              type="button"
                              class="csim-btn csim-btn--xs"
                              data-testid={`macro-preview-${cand.id}`}
                              onClick={() => {
                                store.previewOptimizerCandidate(cand.scenario, cand.templateLabel);
                                store.setActiveView('timeline');
                              }}
                            >
                              {s.optBtnPreviewAb}
                            </button>
                            <button
                              type="button"
                              class="csim-btn csim-btn--xs csim-btn--brass"
                              data-testid={`macro-apply-${cand.id}`}
                              data-damage={cand.totalPopupDamage}
                              onClick={() => {
                                store.applyOptimizerScenario(cand.scenario);
                                store.setActiveView('timeline');
                              }}
                            >
                              {s.optBtnApply}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : macroRes && macroRes.candidates.length === 0 ? (
            <div class="csim-callout csim-callout--warn csim-subtext" role="status" data-testid="macro-no-eligible">
              {s.macroNoEligibleFmt
                .replace('{n}', String(macroRes.rejectedDraftCount ?? 0))
                .replace(
                  '{reasons}',
                  macroRes.failureReasons.length > 0
                    ? macroRes.failureReasons.map((r) => `${r.code}: ${r.detail}`).join(' · ')
                    : '-',
                )}
            </div>
          ) : (
            !macroRunning && <p class="csim-muted csim-subtext">{s.macroEmptyHint}</p>
          )}
          {macroRes && macroRes.rejectedDraftCount > 0 && (
            <details data-testid="macro-drafts" class="csim-subcard">
              <summary>{s.macroRejectedDraftsHeading} ({macroRes.rejectedDraftCount})</summary>
              {macroRes.failureReasons.map(r => (
                <p key={r.code} class="csim-subtext">{r.code} ×{r.count} · {r.detail}</p>
              ))}
              {macroRes.drafts?.map(({candidate, failures}) => (
                <div class="csim-row-between csim-wrap" key={candidate.id}>
                  <span>{candidate.templateLabel} · {failures.map(f => f.code).join(' / ')}</span>
                  <button type="button" class="csim-btn csim-btn--xs" data-testid={`draft-preview-${candidate.id}`}
                    onClick={() => {
                      store.previewOptimizerCandidate(candidate.scenario, candidate.templateLabel);
                      store.setActiveView('timeline');
                    }}>
                    {s.optBtnPreviewAb}
                  </button>
                </div>
              ))}
            </details>
          )}
        </div>
      </section>

      {/* Phase C1: Character Combo Macro Efficiency Inspector */}
      <section class="csim-card csim-rank-card" data-testid="macro-inspector-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <h3 class="csim-card__title">{s.macroInspectorHeading}</h3>
          <div class="csim-row-gap csim-wrap">
            {sc.roster.map((m) => {
              const ch = charById.get(m.characterId);
              return (
                <button
                  key={m.characterId}
                  type="button"
                  class={`csim-pill csim-pill--avatar ${inspectCharId === m.characterId ? 'is-active' : ''}`}
                  data-testid={`macro-char-${m.characterId}`}
                  onClick={() => setInspectCharId(m.characterId)}
                >
                  <EntityIcon
                    src={ch?.avatar}
                    size={18}
                    rarity={ch?.rarity}
                    fallbackText={charName(m.characterId)}
                  />
                  <span>{charName(m.characterId)}</span>
                  <ElementBadge
                    elementId={ch?.elementId}
                    catalog={catalog}
                    locale={locale}
                    iconOnly
                  />
                </button>
              );
            })}
            <button
              type="button"
              class={`csim-pill ${macroViewMode === 'full' ? 'is-active' : ''}`}
              onClick={() => setMacroViewMode('full')}
            >
              {s.macroModeFull}
            </button>
            <button
              type="button"
              class={`csim-pill ${macroViewMode === 'swap' ? 'is-active' : ''}`}
              onClick={() => setMacroViewMode('swap')}
            >
              {s.macroModeSwapCancel}
            </button>
          </div>
        </div>

        <div class="csim-rank-body">
          {macroLoading ? (
            <p class="csim-muted csim-subtext">{s.macroLoading}</p>
          ) : (
            <div class="csim-table-wrap">
              <table class="csim-table" data-testid="macro-inspector-table">
                <thead>
                  <tr>
                    <th>{s.macroColName}</th>
                    <th>{s.macroColRole}</th>
                    <th>{s.macroColDuration}</th>
                    <th>{s.macroColDps}</th>
                    <th>{s.macroColScalePs}</th>
                    <th>{s.macroColStunPs}</th>
                    <th>{s.macroColResPs}</th>
                    <th>{s.macroColUltPs}</th>
                  </tr>
                </thead>
                <tbody>
                  {macroEntries.map(({ macro, preview }) => {
                    const useSwap = macroViewMode === 'swap' && preview.canSwapCancel;
                    return (
                      <tr key={macro.id}>
                        <td>
                          <strong>{isZh ? macro.labelZh : macro.labelEn}</strong>
                          <div class="csim-muted csim-subtext csim-mono">
                            {macro.steps
                              .map((st) => skillName(macro.characterId, st.skillId))
                              .join(' → ')}
                          </div>
                        </td>
                        <td>
                          <span class="csim-badge">{formatMacroRoleLabel(macro.role, locale)}</span>
                        </td>
                        <td class="csim-mono">
                          {(useSwap ? preview.swapOnFieldSec : preview.fullDurationSec).toFixed(2)}s
                        </td>
                        <td class="csim-mono">
                          {Math.round(useSwap ? preview.swapDps : preview.dps).toLocaleString()}
                        </td>
                        <td class="csim-mono">
                          {((useSwap ? preview.swapScalePerSec : preview.scalePerSec) * 100).toFixed(1)}%
                        </td>
                        <td class="csim-mono">
                          {(useSwap ? preview.swapStunPerSec : preview.stunPerSec).toFixed(0)}
                        </td>
                        <td class="csim-mono">
                          {(useSwap ? preview.swapResonancePerSec : preview.resonancePerSec).toFixed(0)}
                        </td>
                        <td class="csim-mono">
                          {(useSwap ? preview.swapUltEnergyPerSec : preview.ultEnergyPerSec).toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
