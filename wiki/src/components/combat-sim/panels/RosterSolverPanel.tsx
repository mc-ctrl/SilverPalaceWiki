/**
 * Silver Palace Combat Simulator — Single-Team & Abyss Dual-Team Roster Solver Panel (Phase C3)
 *
 * Interactive 3-stage solver powered by the local IndexedDB Player Box:
 * - Single-Team Top-K or Abyss Dual-Team Mutually Exclusive (Harmonic Mean DPS)
 * - Practical Stage A / Stage B selectors, Required/Banned character chips, Forced Sustain toggle
 * - Outputs Top-K team leaderboards, Upgrade Hints (+skill/+const/+refine % gain),
 *   Idle Slot Replacement comparison table, and one-click "Load into Workbench".
 */

import { useEffect, useState } from 'preact/hooks';
import {
  ROTATION_MODE,
  applyStagePresetToScenario,
  getStageSourceProvenance,
  missingLoadoutSlots,
  type LoadoutSlotCode,
  type MacroSearchStrategy,
  type PlayerBoxData,
  type RosterSolverMode,
  type SolvedTeamEntry,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatCharRoleLabel,
  formatSearchStageLabel,
  isZhLocale,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly box: PlayerBoxData;
}

export function RosterSolverPanel({ store, catalog, box }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const running = store.rosterSolverRunning.value;
  const prog = store.rosterSolverProgress.value;
  const res = store.rosterSolverResult.value;

  const stages = catalog.stages ?? [];
  const [mode, setMode] = useState<RosterSolverMode>('single_team');
  const [stageAId, setStageAId] = useState<string>(stages[0]?.id ?? '');
  const [stageBId, setStageBId] = useState<string>(stages[1]?.id ?? stages[0]?.id ?? '');
  const [strategy, setStrategy] = useState<MacroSearchStrategy>('standard_cycle');
  const [requireSustain, setRequireSustain] = useState<boolean>(true);
  const [optimizeCats, setOptimizeCats] = useState<boolean>(false);
  const [requiredIds, setRequiredIds] = useState<readonly string[]>([]);
  const [bannedIds, setBannedIds] = useState<readonly string[]>([]);

  const [requireFullEquipment, setFull] = useState(false);
  const [lockOneHp, setLockOneHp] = useState(true);
  const isKillMode = sc?.rotationMode === ROTATION_MODE.Kill;
  const effectiveLockOneHp = isKillMode ? false : lockOneHp;

  useEffect(() => {
    store.cancelRosterSolver();
    store.rosterSolverResult.value = null;
  }, [box, mode, strategy, requireFullEquipment, effectiveLockOneHp, stageAId, stageBId, requiredIds, bannedIds, requireSustain, optimizeCats]);

  if (!sc) return null;

  const isZh = isZhLocale(locale);
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const charName = (cid: string): string => charById.get(cid)?.names[locale] ?? cid;

  const renderRosterAvatarChips = (ids: readonly string[]) => (
    <span class="csim-roster-chips">
      {ids.map((cid) => {
        const ch = charById.get(cid);
        return (
          <span key={cid} class="csim-chip csim-chip--avatar">
            <EntityIcon
              src={ch?.avatar}
              size={20}
              rarity={ch?.rarity}
              fallbackText={charName(cid)}
            />
            <span>{charName(cid)}</span>
            <ElementBadge
              elementId={ch?.elementId}
              catalog={catalog}
              locale={locale}
              iconOnly
            />
          </span>
        );
      })}
    </span>
  );

  const ownedChars = catalog.characters.filter((c) => box.characters[c.characterId]?.owned);

  const toggleRequired = (cid: string) => {
    setBannedIds((prev) => prev.filter((x) => x !== cid));
    setRequiredIds((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid].slice(0, 4),
    );
  };

  const toggleBanned = (cid: string) => {
    setRequiredIds((prev) => prev.filter((x) => x !== cid));
    setBannedIds((prev) => (prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]));
  };

  const stageAObj = stages.find((st) => st.id === stageAId);
  const stageBObj = stages.find((st) => st.id === stageBId);
  const stageAProv = stageAObj ? getStageSourceProvenance(stageAObj) : null;
  const stageBProv = mode === 'abyss_dual_team' && stageBObj ? getStageSourceProvenance(stageBObj) : null;

  const handleRun = () => {
    const stageOpts = { lockOneHp: effectiveLockOneHp, durationMs: 36_000 };
    const stageA = stageAObj ? applyStagePresetToScenario(sc, stageAObj, stageOpts) : sc;
    const stageB = stageBObj ? applyStagePresetToScenario(sc, stageBObj, stageOpts) : sc;
    void store.runRosterSolver(catalog, {
      mode,
      box,
      stageA,
      stageB: mode === 'abyss_dual_team' ? stageB : undefined,
      strategy,
      constraints: {
        requiredCharIds: requiredIds,
        bannedCharIds: bannedIds,
        requireSustain,
        requireFullEquipment,
      },
      optimizeCatalysts: optimizeCats,
      coarseTeamLimit: mode === 'abyss_dual_team' ? 12 : 18,
      refineTeamLimit: mode === 'abyss_dual_team' ? 4 : 6,
      targetDurationMs: 36_000,
    });
  };

  const gaps = (team: SolvedTeamEntry) =>
    team.scenario.roster.map((member) => {
      const slots = team.missingSlotsByChar[member.characterId] ?? missingLoadoutSlots(member);
      return slots.length ? (
        <small key={member.characterId} class="csim-muted">
          {charName(member.characterId)} · {s.solverGaps} {slots.join(', ')}
        </small>
      ) : null;
    });

  const handleLoadTeam = (team: SolvedTeamEntry) => {
    const applied = store.applySolvedTeamScenario(team, box, catalog, requireFullEquipment);
    if (applied) {
      store.setActiveView('timeline');
    }
  };

  const formatShortfall = (bySlot: Readonly<Record<LoadoutSlotCode, number>>): string =>
    (['M', 'E', 'S1', 'S2', 'S3', 'S4'] as const)
      .filter((k) => bySlot[k] > 0)
      .map((k) => `${k} ≥ ${bySlot[k]}`)
      .join(', ');

  return (
    <div class="csim-stack" data-testid="roster-solver-panel">
      <div class="csim-subcard csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <strong>{s.solverHeading}</strong>
          {running ? (
            <button
              type="button"
              class="csim-btn csim-btn--sm csim-btn--danger"
              data-testid="solver-stop-btn"
              onClick={() => store.cancelRosterSolver()}
            >
              {s.solverStopBtn}
            </button>
          ) : (
            <button
              type="button"
              class="csim-btn csim-btn--sm csim-btn--brass"
              disabled={ownedChars.length === 0}
              data-testid="solver-run-btn"
              onClick={handleRun}
            >
              {s.solverRunBtn}
            </button>
          )}
        </div>

        <div class="csim-row-gap csim-wrap">
          <button
            type="button"
            class={`csim-pill ${mode === 'single_team' ? 'is-active' : ''}`}
            data-testid="solver-mode-single"
            onClick={() => setMode('single_team')}
          >
            {s.solverModeSingle}
          </button>
          <button
            type="button"
            class={`csim-pill ${mode === 'abyss_dual_team' ? 'is-active' : ''}`}
            data-testid="solver-mode-dual"
            onClick={() => setMode('abyss_dual_team')}
          >
            {s.solverModeDual}
          </button>
        </div>

        <div class="csim-row-gap csim-wrap">
          {stages.length > 0 && (
            <label class="csim-inline-field">
              <span>{s.solverStageALabel}</span>
              <select
                class="csim-select"
                value={stageAId}
                onChange={(e) => setStageAId((e.target as HTMLSelectElement).value)}
              >
                {stages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.names[locale]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode === 'abyss_dual_team' && stages.length > 0 && (
            <label class="csim-inline-field">
              <span>{s.solverStageBLabel}</span>
              <select
                class="csim-select"
                value={stageBId}
                onChange={(e) => setStageBId((e.target as HTMLSelectElement).value)}
              >
                {stages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.names[locale]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <select
            class="csim-select csim-select--xs"
            value={strategy}
            onChange={(e) => setStrategy((e.target as HTMLSelectElement).value as MacroSearchStrategy)}
          >
            <option value="standard_cycle">{s.macroStrategyStandard}</option>
            <option value="burst_on_stun">{s.macroStrategyBurstStun}</option>
            <option value="offensive_assist">{s.macroStrategyAssist}</option>
          </select>
        </div>

        <div class="csim-row-gap csim-wrap">
          <label class="csim-check-row">
            <input
              type="checkbox"
              checked={requireSustain}
              onChange={(e) => setRequireSustain((e.target as HTMLInputElement).checked)}
            />
            <span>{s.solverRequireSustain}</span>
          </label>
          <label class="csim-check-row">
            <input type="checkbox" data-testid="solver-full-equipment" checked={requireFullEquipment}
              onChange={e => setFull(e.currentTarget.checked)} />
            <span>{s.solverFull}</span>
          </label>
          <label class="csim-check-row">
            <input
              type="checkbox"
              data-testid="solver-lock-one-hp"
              checked={effectiveLockOneHp}
              disabled={isKillMode}
              onChange={(e) => setLockOneHp(e.currentTarget.checked)}
            />
            <span>{isKillMode ? s.solverKillRejectsLockHint : s.solverLockOneHp}</span>
          </label>
          <label class="csim-check-row">
            <input
              type="checkbox"
              data-testid="solver-catalysts"
              checked={optimizeCats}
              onChange={(e) => setOptimizeCats((e.target as HTMLInputElement).checked)}
            />
            <span>{s.solverOptimizeCats}</span>
          </label>
        </div>

        {(stageAProv?.usesDummyMoveShell || stageBProv?.usesDummyMoveShell) && (
          <div class="csim-muted csim-subtext" data-testid="solver-stage-provenance">
            {stageAProv?.usesDummyMoveShell && (
              <div>
                A: {s.stageSourceArchetypeFmt.replace('{id}', stageAProv.sourceArchetypeId)}
              </div>
            )}
            {stageBProv?.usesDummyMoveShell && (
              <div>
                B: {s.stageSourceArchetypeFmt.replace('{id}', stageBProv.sourceArchetypeId)}
              </div>
            )}
          </div>
        )}

        {/* Required / Banned Character Quick Chips (all owned characters, zero silent truncation) */}
        <div class="csim-stack csim-stack--tight">
          <div class="csim-row-gap csim-wrap">
            <span class="csim-muted csim-subtext">{s.solverRequiredChars}:</span>
            {ownedChars.map((ch) => (
              <button
                key={`req_${ch.characterId}`}
                type="button"
                class={`csim-pill csim-pill--xs csim-pill--avatar ${requiredIds.includes(ch.characterId) ? 'is-active' : ''}`}
                onClick={() => toggleRequired(ch.characterId)}
              >
                <EntityIcon
                  src={ch.avatar}
                  size={16}
                  rarity={ch.rarity}
                  fallbackText={ch.names[locale]}
                />
                <span>+{ch.names[locale]}</span>
              </button>
            ))}
          </div>
          <div class="csim-row-gap csim-wrap">
            <span class="csim-muted csim-subtext">{s.solverBannedChars}:</span>
            {ownedChars.map((ch) => (
              <button
                key={`ban_${ch.characterId}`}
                type="button"
                class={`csim-pill csim-pill--xs csim-pill--avatar ${bannedIds.includes(ch.characterId) ? 'is-danger' : ''}`}
                onClick={() => toggleBanned(ch.characterId)}
              >
                <EntityIcon
                  src={ch.avatar}
                  size={16}
                  rarity={ch.rarity}
                  fallbackText={ch.names[locale]}
                />
                <span>×{ch.names[locale]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {running && prog && (
        <div class="csim-subcard csim-mono csim-subtext" data-testid="solver-progress">
          {s.solverProgressFmt
            .replace('{stage}', formatSearchStageLabel(prog.stage, locale))
            .replace('{done}', String(prog.completed))
            .replace('{total}', String(prog.total))
            .replace('{evals}', String(prog.evaluated))
            .replace('{ms}', String(Math.round(prog.elapsedMs)))}
        </div>
      )}

      {res && (
        <div class="csim-stack" data-testid="solver-results">
          <p data-testid="solver-summary" class="csim-mono csim-muted csim-subtext">
            {s.solverSummaryFmt
              .replace('{coarse}', String(res.coarseCandidateCount))
              .replace('{refined}', String(res.refinedCount))
              .replace('{evals}', String(res.totalEvaluations))
              .replace('{ms}', String(Math.round(res.elapsedMs)))}
          </p>

          <span class="csim-badge" data-testid="solver-policy-badge">
            {res.equipmentPolicy === 'require_full' ? s.solverFull : s.solverPartial}
          </span>
          {(res.mode === 'single_team' ? res.singleTeams : res.dualTeams).length === 0 && (
            <div class="csim-callout csim-callout--warn csim-stack csim-stack--tight" role="status" data-testid="solver-infeasible-box">
              <p>{s.solverEmpty}</p>
              {res.equipmentPolicy === 'require_full' && res.equipmentShortfall.totalShortfall > 0 && (
                <p class="csim-mono csim-subtext">
                  {s.solverShortfallFmt.replace('{items}', formatShortfall(res.equipmentShortfall.shortfallBySlot))}
                </p>
              )}
              {res.failureReasons.length > 0 && (
                <p class="csim-mono csim-subtext">
                  {s.solverFailurePrefix}: {res.failureReasons.map((r) => `${r.code} (${r.detail})`).join(' · ')}
                </p>
              )}
            </div>
          )}
          {/* Single-Team Leaderboard */}
          {res.mode === 'single_team' && res.singleTeams.length > 0 && (
            <div class="csim-stack csim-stack--tight" data-testid="solver-single-list">
              {res.singleTeams.map((team) => (
                <div key={`st_${team.rank}`} class="csim-subcard csim-row-between csim-wrap">
                  <div class="csim-stack csim-stack--tight">
                    <div class="csim-row-gap csim-wrap">
                      <strong>#{team.rank}</strong>
                      {renderRosterAvatarChips(team.rosterIds)}
                      <span class="csim-badge csim-badge--brass">
                        {team.killed && team.killCombatMs != null
                          ? s.rotModeTtkShortFmt.replace('{sec}', (team.killCombatMs / 1000).toFixed(2))
                          : `DPS ${Math.round(team.repeatableDps).toLocaleString()}`}
                      </span>
                    </div>
                    <span class="csim-muted csim-subtext">
                      {s.kpiPopupDamage} <span data-testid={`solver-damage-${team.rank}`}>
                        {team.totalPopupDamage.toLocaleString()}
                      </span> · {gaps(team)}
                      {team.roleSummary.map((r) => formatCharRoleLabel(r, locale)).join(' · ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs csim-btn--brass"
                    data-testid={`solver-load-single-${team.rank}`}
                    onClick={() => handleLoadTeam(team)}
                  >
                    {s.solverLoadTeamBtn}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Dual-Team Abyss Leaderboard */}
          {res.mode === 'abyss_dual_team' && res.dualTeams.length > 0 && (
            <div class="csim-stack csim-stack--tight" data-testid="solver-dual-list">
              {res.dualTeams.map((pair) => (
                <div key={`dt_${pair.rank}`} class="csim-subcard csim-stack csim-stack--tight">
                  <div class="csim-row-between csim-wrap">
                    <strong class="csim-highlight csim-mono">
                      #{pair.rank}{' '}
                      {s.solverHarmonicMeanFmt
                        .replace('{hmean}', Math.round(pair.harmonicMeanDps).toLocaleString())
                        .replace('{sum}', Math.round(pair.combinedDps).toLocaleString())}
                    </strong>
                    {pair.exclusivityVerified && (
                      <span class="csim-badge csim-badge--ok">{s.solverExclusivityOk}</span>
                    )}
                  </div>
                  <div class="csim-dual-team-grid">
                    <div class="csim-row-between csim-wrap">
                      <span class="csim-row-gap csim-wrap csim-subtext">
                        <strong class="csim-mono">A:</strong>
                        {renderRosterAvatarChips(pair.teamA.rosterIds)}
                        {gaps(pair.teamA)}
                        <span class="csim-mono csim-muted">
                          ({Math.round(pair.teamA.dps).toLocaleString()})
                        </span>
                      </span>
                      <button
                        type="button"
                        class="csim-btn csim-btn--xs"
                        onClick={() => handleLoadTeam(pair.teamA)}
                      >
                        {s.solverLoadTeamABtn}
                      </button>
                    </div>
                    <div class="csim-row-between csim-wrap">
                      <span class="csim-row-gap csim-wrap csim-subtext">
                        <strong class="csim-mono">B:</strong>
                        {renderRosterAvatarChips(pair.teamB.rosterIds)}
                        {gaps(pair.teamB)}
                        <span class="csim-mono csim-muted">
                          ({Math.round(pair.teamB.dps).toLocaleString()})
                        </span>
                      </span>
                      <button
                        type="button"
                        class="csim-btn csim-btn--xs"
                        onClick={() => handleLoadTeam(pair.teamB)}
                      >
                        {s.solverLoadTeamBBtn}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Upgrade Hints & Idle Replacements */}
          {(res.upgradeHints.length > 0 || res.idleReplacements.length > 0) && (
            <div class="csim-solver-insights-grid">
              {res.upgradeHints.length > 0 && (
                <div class="csim-subcard csim-stack csim-stack--tight" data-testid="solver-upgrade-hints">
                  <strong>{s.solverUpgradeHintsHeading}</strong>
                  {res.upgradeHints.slice(0, 5).map((h, i) => {
                    const ch = charById.get(h.characterId);
                    return (
                      <div key={`${h.characterId}_${h.kind}_${i}`} class="csim-row-between csim-mono csim-subtext">
                        <span class="csim-actor-cell">
                          <EntityIcon
                            src={ch?.avatar}
                            size={18}
                            rarity={ch?.rarity}
                            fallbackText={charName(h.characterId)}
                          />
                          <span>
                            {charName(h.characterId)} · {isZh ? h.labelZh : h.labelEn}
                          </span>
                        </span>
                        <span class={h.deltaPct >= 0 ? 'csim-pos' : 'csim-neg'}>
                          {h.deltaPct >= 0 ? '+' : ''}
                          {h.deltaPct.toFixed(2)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {res.idleReplacements.length > 0 && (
                <div class="csim-subcard csim-stack csim-stack--tight" data-testid="solver-idle-replacements">
                  <strong>{s.solverIdleReplaceHeading}</strong>
                  {res.idleReplacements.map((r) => (
                    <div key={`${r.replacedCharId}_${r.candidateCharId}`} class="csim-row-between csim-mono csim-subtext">
                      <span>
                        {s.solverIdleSwapFmt
                          .replace('{from}', charName(r.replacedCharId))
                          .replace('{to}', charName(r.candidateCharId))}
                      </span>
                      <span class={r.deltaPct >= 0 ? 'csim-pos' : 'csim-neg'}>
                        {r.deltaPct >= 0 ? '+' : ''}
                        {r.deltaPct.toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!running && !res && <p class="csim-muted csim-subtext">{s.solverEmptyHint}</p>}
    </div>
  );
}
