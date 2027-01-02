/**
 * Silver Palace Combat Simulator — Contextual Simulation Controls Toolbar (Phase V3.2)
 *
 * Keeps the global topbar slim by hosting simulation-engine parameters strictly where they apply:
 * - `'timeline'` mode: full clock / FPS / RNG / MC / R02 / duration / rotation-mode / A-B compare,
 *   plus One-Click Compaction and Inspector Drawer toggle.
 * - `'ranking'` mode: compact calculation-scope summary & quick switch for RNG / rotation-mode / duration.
 */

import {
  CLOCK_MODE,
  CRIT_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  type ClockMode,
  type RotationMode,
  type SupportedFps,
} from '../../../combat/index.ts';
import type {
  AbCompareMode,
  CombatWorkbenchStore,
  McPrecisionLevel,
} from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly mode: 'timeline' | 'ranking';
  readonly drawerOpen?: boolean;
  readonly onToggleDrawer?: (forceOpen?: boolean) => void;
}

export function SimulationToolbar({ store, mode, drawerOpen, onToggleDrawer }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  if (!sc) return null;

  const scenarioValid = store.scenarioValid.value;
  const abMode = store.abMode.value;
  const mcIter = store.mcIterations.value;
  const compacting = store.compacting.value;

  const rngUiValue = (() => {
    if (sc.rngMode === RNG_MODE.MonteCarlo1000) return 'mc_1000';
    if (sc.rngMode === RNG_MODE.SingleSeed) return 'single_seed';
    if (sc.critPolicy === CRIT_POLICY.ExpectedValue) return 'expected';
    return sc.critPolicy === CRIT_POLICY.ForcedCrit ? 'force_crit' : 'non_crit';
  })();

  const handleRngChange = (val: string) => {
    store.updateScenario((prev) => {
      if (val === 'mc_1000') {
        return { ...prev, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll };
      }
      if (val === 'single_seed') {
        return { ...prev, rngMode: RNG_MODE.SingleSeed, critPolicy: CRIT_POLICY.Roll };
      }
      if (val === 'expected') {
        return { ...prev, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ExpectedValue };
      }
      if (val === 'force_crit') {
        return { ...prev, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ForcedCrit };
      }
      return { ...prev, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ForcedNonCrit };
    });
  };

  if (mode === 'ranking') {
    return (
      <section
        class="csim-card csim-context-bar csim-context-bar--ranking"
        aria-label={s.rankingScopeBarLabel}
        data-testid="ranking-context-toolbar"
      >
        <div class="csim-row-gap csim-wrap">
          <span class="csim-section-label">{s.rankingScopeBarLabel}</span>
          <span class="csim-badge csim-mono">
            {sc.clockMode === CLOCK_MODE.Ideal60Hz
              ? s.clockIdeal60
              : s.toolbarFpsSummaryFmt
                  .replace('{clock}', s.clockEngineTick)
                  .replace('{fps}', String(sc.fps))}
          </span>
          {sc.applyAttackSpeed && <span class="csim-badge csim-badge--brass">{s.r02SpeedToggle}</span>}
        </div>
        <div class="csim-row-gap csim-wrap">
          <label class="csim-inline-field">
            <span>{s.rngModeLabel}</span>
            <select
              class="csim-select csim-select--xs"
              value={rngUiValue}
              onChange={(e) => handleRngChange((e.target as HTMLSelectElement).value)}
            >
              <option value="non_crit">{s.rngNonCrit}</option>
              <option value="expected">{s.rngExpected}</option>
              <option value="force_crit">{s.rngForceCrit}</option>
              <option value="single_seed">{s.rngSingleSeed}</option>
              <option value="mc_1000">{s.rngMonteCarlo}</option>
            </select>
          </label>
          <label class="csim-inline-field">
            <span>{s.rotModeLabel}</span>
            <select
              class="csim-select csim-select--xs"
              value={sc.rotationMode ?? ROTATION_MODE.Single}
              onChange={(e) => {
                const rotMode = (e.target as HTMLSelectElement).value as RotationMode;
                store.updateScenario((prev) => ({
                  ...prev,
                  rotationMode: rotMode === ROTATION_MODE.Single ? undefined : rotMode,
                  ...(rotMode === ROTATION_MODE.OpeningCycle && prev.cycleStartWorldMs === undefined
                    ? { cycleStartWorldMs: Math.round(prev.durationMs * 0.4) }
                    : {}),
                }));
              }}
            >
              <option value={ROTATION_MODE.Single}>{s.rotModeSingle}</option>
              <option value={ROTATION_MODE.Repeatable}>{s.rotModeRepeatable}</option>
              <option value={ROTATION_MODE.OpeningCycle}>{s.rotModeOpeningCycle}</option>
              <option value={ROTATION_MODE.Kill}>{s.rotModeKill}</option>
            </select>
          </label>
          <label class="csim-inline-field">
            <span>{s.durationLabel}</span>
            <input
              type="number"
              class="csim-input-sm csim-mono"
              min={500}
              max={60000}
              step={200}
              value={sc.durationMs}
              onChange={(e) => {
                const dur = Math.max(500, Math.min(60000, Number((e.target as HTMLInputElement).value) || 3000));
                store.updateScenario((prev) => ({ ...prev, durationMs: dur }));
              }}
            />
          </label>
        </div>
      </section>
    );
  }

  return (
    <section
      class="csim-card csim-context-bar"
      aria-label={s.ariaTimelineControls}
      data-testid="timeline-context-toolbar"
    >
      <div class="csim-topbar__group">
        <label class="csim-field">
          <span>{s.clockModeLabel}</span>
          <select
            value={sc.clockMode}
            data-testid="clock-mode-select"
            onChange={(e) => {
              const cm = (e.target as HTMLSelectElement).value as ClockMode;
              store.updateScenario((prev) => ({ ...prev, clockMode: cm }));
            }}
          >
            <option value={CLOCK_MODE.EngineTick}>{s.clockEngineTick}</option>
            <option value={CLOCK_MODE.Ideal60Hz}>{s.clockIdeal60}</option>
          </select>
        </label>

        <label class="csim-field csim-field--compact">
          <span>{s.fpsLabel}</span>
          <select
            value={sc.fps}
            disabled={sc.clockMode === CLOCK_MODE.Ideal60Hz}
            onChange={(e) => {
              const fps = Number((e.target as HTMLSelectElement).value) as SupportedFps;
              store.updateScenario((prev) => ({ ...prev, fps }));
            }}
          >
            <option value={30}>30</option>
            <option value={60}>60</option>
            <option value={120}>120</option>
          </select>
        </label>

        <label class="csim-field">
          <span>{s.rngModeLabel}</span>
          <select
            value={rngUiValue}
            data-testid="rng-mode-select"
            onChange={(e) => handleRngChange((e.target as HTMLSelectElement).value)}
          >
            <option value="non_crit">{s.rngNonCrit}</option>
            <option value="expected">{s.rngExpected}</option>
            <option value="force_crit">{s.rngForceCrit}</option>
            <option value="single_seed">{s.rngSingleSeed}</option>
            <option value="mc_1000">{s.rngMonteCarlo}</option>
          </select>
        </label>

        {(rngUiValue === 'single_seed' || rngUiValue === 'mc_1000') && (
          <label class="csim-field csim-field--compact">
            <span>{s.seedLabel}</span>
            <input
              type="number"
              step={1}
              value={sc.seed}
              data-testid="rng-seed-input"
              onChange={(e) => {
                const nextSeed = Math.trunc(Number((e.target as HTMLInputElement).value));
                if (!Number.isFinite(nextSeed)) return;
                store.updateScenario((prev) => ({ ...prev, seed: nextSeed }));
              }}
            />
          </label>
        )}

        <label class="csim-checkbox">
          <input
            type="checkbox"
            data-testid="r02-speed"
            checked={Boolean(sc.applyAttackSpeed)}
            onChange={(e) => {
              const applyAttackSpeed = e.currentTarget.checked;
              store.updateScenario((prev) => ({ ...prev, applyAttackSpeed }));
            }}
          />
          <span>{s.r02SpeedToggle}</span>
        </label>

        {rngUiValue === 'mc_1000' && (
          <label class="csim-field">
            <span>{s.mcPrecisionLabel}</span>
            <select
              value={mcIter}
              data-testid="mc-precision-select"
              onChange={(e) => {
                const val = Number((e.target as HTMLSelectElement).value) as McPrecisionLevel;
                store.setMcIterations(val === 5000 ? 5000 : 1000);
              }}
            >
              <option value={1000}>{s.mcPrecision1000}</option>
              <option value={5000}>{s.mcPrecision5000}</option>
            </select>
          </label>
        )}

        <label class="csim-field csim-field--compact">
          <span>{s.durationLabel}</span>
          <input
            type="number"
            min={500}
            max={60000}
            step={200}
            value={sc.durationMs}
            onChange={(e) => {
              const dur = Math.max(500, Math.min(60000, Number((e.target as HTMLInputElement).value) || 3000));
              store.updateScenario((prev) => ({ ...prev, durationMs: dur }));
            }}
          />
        </label>

        <label class="csim-field">
          <span>{s.rotModeLabel}</span>
          <select
            value={sc.rotationMode ?? ROTATION_MODE.Single}
            data-testid="rotation-mode-select"
            onChange={(e) => {
              const rotMode = (e.target as HTMLSelectElement).value as RotationMode;
              store.updateScenario((prev) => ({
                ...prev,
                rotationMode: rotMode === ROTATION_MODE.Single ? undefined : rotMode,
                ...(rotMode === ROTATION_MODE.OpeningCycle && prev.cycleStartWorldMs === undefined
                  ? { cycleStartWorldMs: Math.round(prev.durationMs * 0.4) }
                  : {}),
              }));
            }}
          >
            <option value={ROTATION_MODE.Single}>{s.rotModeSingle}</option>
            <option value={ROTATION_MODE.Repeatable}>{s.rotModeRepeatable}</option>
            <option value={ROTATION_MODE.OpeningCycle}>{s.rotModeOpeningCycle}</option>
            <option value={ROTATION_MODE.Kill}>{s.rotModeKill}</option>
          </select>
        </label>

        {sc.rotationMode === ROTATION_MODE.Repeatable && (
          <label class="csim-checkbox">
            <input
              type="checkbox"
              data-testid="rotmode-carry-reactor-checkbox"
              checked={Boolean(sc.carryPersonalReactorOnRepeat)}
              onChange={(e) => {
                const checked = (e.target as HTMLInputElement).checked;
                store.updateScenario((prev) => ({
                  ...prev,
                  carryPersonalReactorOnRepeat: checked || undefined,
                }));
              }}
            />
            <span>{s.rotModeCarryReactorLabel}</span>
          </label>
        )}

        {sc.rotationMode === ROTATION_MODE.OpeningCycle && (
          <label class="csim-field csim-field--compact">
            <span>{s.rotModeCycleStartLabel}</span>
            <input
              type="number"
              min={0}
              max={sc.durationMs}
              step={100}
              data-testid="rotmode-cycle-start-input"
              value={sc.cycleStartWorldMs ?? Math.round(sc.durationMs * 0.4)}
              onChange={(e) => {
                const v = Math.max(
                  0,
                  Math.min(sc.durationMs, Number((e.target as HTMLInputElement).value) || 0),
                );
                store.updateScenario((prev) => ({ ...prev, cycleStartWorldMs: v }));
              }}
            />
          </label>
        )}

        <label class="csim-field">
          <span>{s.abCompareBtn}</span>
          <select
            value={abMode}
            disabled={!scenarioValid}
            data-testid="ab-compare-select"
            onChange={(e) => store.setAbMode((e.target as HTMLSelectElement).value as AbCompareMode)}
          >
            <option value="off">{s.abCompareOff}</option>
            <option value="ideal60">{s.abVsIdeal60}</option>
            <option value="pinned">{s.abPinBaseline}</option>
            {abMode === 'preview' && (
              <option value="preview">{store.previewLabel.value ?? s.optPreviewLabel}</option>
            )}
          </select>
        </label>
      </div>

      <div class="csim-topbar__actions">
        {onToggleDrawer && (
          <button
            type="button"
            class="csim-btn csim-btn--sm"
            aria-expanded={Boolean(drawerOpen)}
            data-testid="toggle-config-drawer-btn"
            onClick={() => onToggleDrawer()}
          >
            {drawerOpen ? s.configCollapse : s.configExpand}
          </button>
        )}
        <button
          type="button"
          class="csim-btn csim-btn--sm csim-btn--brass"
          disabled={compacting || !scenarioValid || sc.commands.length < 2}
          onClick={() => void store.runOneClickCompaction()}
          data-testid="compact-rotation-btn"
        >
          {compacting ? s.optCompactRunning : s.optCompactBtn}
        </button>
      </div>
    </section>
  );
}
