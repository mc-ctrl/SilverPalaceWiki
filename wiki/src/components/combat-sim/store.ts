/**
 * Silver Palace Combat Simulator — Preact Signals Store (P5)
 *
 * Manages immutable Undo/Redo scenario history, Worker lifecycle with stale-run
 * protection, localStorage draft persistence, URL #s= share link hydration,
 * reactive site locale (12 locales), and Dark Obsidian / Light Vellum theme sync.
 */

import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import {
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  buildPresetScenario,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  parseScenarioJson,
  type BeamSearchObjective,
  type BeamSearchProgress,
  type BeamSearchResult,
  type CandidateMcVerificationEntry,
  type CombatScenario,
  type CombatShardUrlMap,
  type CompactionMode,
  type EventDetailPayload,
  type OptimizerSkillMetadata,
  type RotationCompactionResult,
  type ScenarioCommand,
  type ValidationIssue,
  type WorkerRunPayload,
} from '../../combat/index.ts';
import type { Locale } from '../../data/i18n.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog.ts';
import { getCombatSimStrings, type CombatSimStrings } from '../../data/combatSimStrings.ts';
import {
  CombatWorkerPoolClient,
  type PackReadyMeta,
  type PoolProgressEvent,
  type PoolStatusSnapshot,
} from './worker-client.ts';

const DRAFT_STORAGE_KEY = 'sp-combat-sim-draft-v1';
const MAX_HISTORY = 60;

export type AbCompareMode = 'off' | 'ideal60' | 'pinned' | 'preview';
export type EventFilterKind = 'all' | 'hits' | 'rejects' | 'buffs' | 'enemy';
export type McPrecisionLevel = 1000 | 5000;
export type AnalyticsPanelTab = 'ledger' | 'buffs' | 'resonance' | 'survival' | 'diff' | 'optimizer';

export interface BeamSearchUiRequest {
  readonly startMode: 'selected' | 'blank';
  readonly depth: number;
  readonly beamWidth: number;
  readonly objective: BeamSearchObjective;
  readonly allowSwitching: boolean;
  readonly enabledSkillKeys?: readonly string[];
  readonly maxEvaluations?: number;
}

export interface OptimizerMcVerifyProgress {
  readonly candidateIndex: number;
  readonly topN: number;
  readonly completed: number;
  readonly total: number;
  readonly workers: number;
}

export interface StaleDraftState {
  readonly rawJson: string;
  readonly parsedScenario: CombatScenario | null;
  readonly originalPackHash: string | null;
  readonly originalSchemaVersion: string | null;
  readonly reason: 'pack_mismatch' | 'invalid_schema';
  readonly bannerVisible: boolean;
}

export interface CreateCombatWorkbenchStoreOptions {
  readonly poolClientFactory?: (
    onStatusChange: (status: PoolStatusSnapshot) => void,
  ) => CombatWorkerPoolClient;
}

export interface CombatWorkbenchStore {
  readonly locale: Signal<Locale>;
  readonly theme: Signal<'dark' | 'light'>;
  readonly strings: ReadonlySignal<CombatSimStrings>;
  readonly packReady: Signal<PackReadyMeta | null>;
  readonly loadingPack: Signal<boolean>;
  readonly loadError: Signal<string | null>;
  readonly computing: Signal<boolean>;
  readonly mcIterations: Signal<McPrecisionLevel>;
  readonly mcProgress: Signal<PoolProgressEvent | null>;
  readonly poolStatus: Signal<PoolStatusSnapshot>;
  readonly activePresetId: Signal<string>;
  readonly scenario: Signal<CombatScenario | null>;
  readonly scenarioRevision: Signal<number>;
  readonly past: Signal<readonly CombatScenario[]>;
  readonly future: Signal<readonly CombatScenario[]>;
  readonly runResult: Signal<WorkerRunPayload | null>;
  readonly lastValidRunResult: Signal<WorkerRunPayload | null>;
  readonly lastValidScenarioRevision: Signal<number | null>;
  readonly scenarioValid: ReadonlySignal<boolean>;
  readonly validationIssues: ReadonlySignal<readonly ValidationIssue[]>;
  readonly selectedCommandId: Signal<string | null>;
  readonly selectedEventSeq: Signal<number | null>;
  readonly eventDetail: Signal<EventDetailPayload | null>;
  readonly eventDetailLoading: Signal<boolean>;
  readonly abMode: Signal<AbCompareMode>;
  readonly pinnedBaseline: Signal<CombatScenario | null>;
  readonly previewScenario: Signal<CombatScenario | null>;
  readonly previewLabel: Signal<string | null>;
  readonly activeAnalyticsTab: Signal<AnalyticsPanelTab>;
  readonly compacting: Signal<boolean>;
  readonly compactionMode: Signal<CompactionMode>;
  readonly compactIdleSwitches: Signal<boolean>;
  readonly compactionResult: Signal<RotationCompactionResult | null>;
  readonly optimizerPalette: Signal<readonly OptimizerSkillMetadata[]>;
  readonly optimizerPaletteLoading: Signal<boolean>;
  readonly optimizerRunning: Signal<boolean>;
  readonly optimizerProgress: Signal<BeamSearchProgress | null>;
  readonly optimizerResult: Signal<BeamSearchResult | null>;
  readonly optimizerBaseScenario: Signal<CombatScenario | null>;
  readonly optimizerMcRunning: Signal<boolean>;
  readonly optimizerMcProgress: Signal<OptimizerMcVerifyProgress | null>;
  readonly optimizerMcEntries: Signal<readonly CandidateMcVerificationEntry[]>;
  readonly eventFilter: Signal<EventFilterKind>;
  readonly toast: Signal<{ kind: 'info' | 'warn' | 'error'; text: string } | null>;
  readonly packMismatchScenario: Signal<CombatScenario | null>;
  readonly staleDraftState: Signal<StaleDraftState | null>;
  readonly showExperimental: Signal<boolean>;
  readonly canUndo: ReadonlySignal<boolean>;
  readonly canRedo: ReadonlySignal<boolean>;

  init(urls: CombatShardUrlMap, catalog: CombatSimEntityCatalog): Promise<void>;
  selectPreset(presetId: string): void;
  updateScenario(updater: (prev: CombatScenario) => CombatScenario, recordHistory?: boolean): void;
  commitHistorySnapshot(prevSnapshot: CombatScenario): void;
  undo(): void;
  redo(): void;
  setAbMode(mode: AbCompareMode): void;
  setMcIterations(n: McPrecisionLevel): void;
  cancelMonteCarlo(): void;
  runOneClickCompaction(modeOverride?: CompactionMode): Promise<RotationCompactionResult | null>;
  dismissCompactionResult(): void;
  refreshOptimizerPalette(): Promise<readonly OptimizerSkillMetadata[]>;
  runBeamSearch(request: BeamSearchUiRequest): Promise<BeamSearchResult | null>;
  cancelOptimizer(): void;
  runTopKMonteCarloVerify(iterations: 200 | 1000): Promise<readonly CandidateMcVerificationEntry[]>;
  previewOptimizerCandidate(candidateScenario: CombatScenario, label?: string): void;
  clearOptimizerPreview(): void;
  applyOptimizerScenario(candidateScenario: CombatScenario): void;
  selectEvent(seq: number | null): Promise<void>;
  copyShareLink(): Promise<void>;
  exportScenarioJson(): string;
  importScenarioJson(raw: string): Promise<boolean>;
  confirmPackMismatchUpgrade(): Promise<boolean>;
  dismissPackMismatch(): void;
  keepStaleDraft(): void;
  reopenStaleDraftBanner(): void;
  exportStaleDraftRaw(): string | null;
  confirmStaleDraftUpgrade(): Promise<boolean>;
  nudgeSelectedCommand(deltaFrames: number): void;
  dispose(): void;
}

function readInitialLocale(): Locale {
  if (typeof document === 'undefined') return 'zh';
  const raw = document.documentElement.dataset.lang;
  return (raw as Locale) || 'zh';
}

function readInitialTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function createCombatWorkbenchStore(
  storeOptions?: CreateCombatWorkbenchStoreOptions,
): CombatWorkbenchStore {
  const locale = signal<Locale>(readInitialLocale());
  const theme = signal<'dark' | 'light'>(readInitialTheme());
  const strings = computed(() => getCombatSimStrings(locale.value));

  const packReady = signal<PackReadyMeta | null>(null);
  const loadingPack = signal<boolean>(true);
  const loadError = signal<string | null>(null);
  const computing = signal<boolean>(false);
  const mcIterations = signal<McPrecisionLevel>(1000);
  const mcProgress = signal<PoolProgressEvent | null>(null);
  const poolStatus = signal<PoolStatusSnapshot>({
    maxWorkers: 1,
    activeWorkers: 1,
    auxWorkersAlive: 0,
    degradedToSingle: false,
    lastJobWorkerCount: 1,
  });

  const activePresetId = signal<string>('munin-na1-na2-f22');
  const scenario = signal<CombatScenario | null>(null);
  const scenarioRevision = signal<number>(0);
  const past = signal<readonly CombatScenario[]>([]);
  const future = signal<readonly CombatScenario[]>([]);

  const runResult = signal<WorkerRunPayload | null>(null);
  const lastValidRunResult = signal<WorkerRunPayload | null>(null);
  const lastValidScenarioRevision = signal<number | null>(null);
  const scenarioValid = computed(() => runResult.value?.status === 'ok');
  const validationIssues = computed<readonly ValidationIssue[]>(() =>
    runResult.value && runResult.value.status !== 'ok' ? runResult.value.issues : [],
  );
  const selectedCommandId = signal<string | null>(null);
  const selectedEventSeq = signal<number | null>(null);
  const eventDetail = signal<EventDetailPayload | null>(null);
  const eventDetailLoading = signal<boolean>(false);

  const abMode = signal<AbCompareMode>('off');
  const pinnedBaseline = signal<CombatScenario | null>(null);
  const previewScenario = signal<CombatScenario | null>(null);
  const previewLabel = signal<string | null>(null);
  const activeAnalyticsTab = signal<AnalyticsPanelTab>('ledger');
  const compacting = signal<boolean>(false);
  const compactionMode = signal<CompactionMode>('preserve_damage');
  const compactIdleSwitches = signal<boolean>(false);
  const compactionResult = signal<RotationCompactionResult | null>(null);
  const optimizerPalette = signal<readonly OptimizerSkillMetadata[]>([]);
  const optimizerPaletteLoading = signal<boolean>(false);
  const optimizerRunning = signal<boolean>(false);
  const optimizerProgress = signal<BeamSearchProgress | null>(null);
  const optimizerResult = signal<BeamSearchResult | null>(null);
  const optimizerBaseScenario = signal<CombatScenario | null>(null);
  const optimizerMcRunning = signal<boolean>(false);
  const optimizerMcProgress = signal<OptimizerMcVerifyProgress | null>(null);
  const optimizerMcEntries = signal<readonly CandidateMcVerificationEntry[]>([]);
  const eventFilter = signal<EventFilterKind>('all');
  const toast = signal<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const packMismatchScenario = signal<CombatScenario | null>(null);
  const staleDraftState = signal<StaleDraftState | null>(null);
  const showExperimental = signal<boolean>(false);

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  let client: CombatWorkerPoolClient | null = null;
  let optimizerAbortController: AbortController | null = null;
  let toastTimer: number | null = null;
  let langListener: ((ev: Event) => void) | null = null;
  let hashListener: (() => void) | null = null;
  let themeObserver: MutationObserver | null = null;

  const syncShareHashIfActive = (sc: CombatScenario) => {
    if (typeof window === 'undefined' || !window.location.hash.includes('s=')) return;
    void encodeScenarioToShareHash(sc)
      .then((hash) => {
        if (scenario.value === sc) {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}${hash}`,
          );
        }
      })
      .catch(() => {
        // Ignore if scenario exceeds short-link size cap
      });
  };

  const showToast = (kind: 'info' | 'warn' | 'error', text: string) => {
    toast.value = { kind, text };
    if (toastTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimer);
    }
    if (typeof window !== 'undefined') {
      toastTimer = window.setTimeout(() => {
        toast.value = null;
      }, 3600);
    }
  };

  const formatValidationDetail = (issues: readonly ValidationIssue[] | undefined, fallback: string): string => {
    const first = issues?.find((i) => i.severity === 'error') ?? issues?.[0];
    if (!first) return fallback;
    return `${first.path ? `${first.path} ` : ''}[${first.code}] ${first.message}`;
  };

  const detectMatchingPresetId = (sc: CombatScenario, meta: PackReadyMeta): string => {
    const scJson = JSON.stringify(sc);
    for (const p of COMBAT_PRESET_LIST) {
      const candidate = buildPresetScenario(p.id, meta, {
        clockMode: sc.clockMode,
        fps: sc.fps,
      });
      if (JSON.stringify(candidate) === scJson) return p.id;
    }
    return '__custom__';
  };

  const persistDraft = (sc: CombatScenario) => {
    // B07: Never overwrite a protected stale/older draft in localStorage until user confirms upgrade.
    if (staleDraftState.value !== null) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(sc));
    } catch {
      // Ignore private-mode storage quota errors
    }
  };

  const runActiveScenario = async (sc: CombatScenario) => {
    if (!client || !packReady.value) return;
    const revAtDispatch = scenarioRevision.value;
    computing.value = true;
    let activeScenario = sc;
    let compareScenario: CombatScenario | null = null;
    let compareLabel: string | undefined;
    if (abMode.value === 'preview' && previewScenario.value) {
      // Non-destructive preview: main `scenario.value` stays untouched as Baseline A,
      // while candidate is evaluated as Active B so positive delta = candidate beats main axis.
      activeScenario = previewScenario.value;
      compareScenario = sc;
      compareLabel = previewLabel.value ?? strings.value.optPreviewLabel;
    } else if (abMode.value === 'ideal60') {
      compareScenario = {
        ...sc,
        clockMode: CLOCK_MODE.Ideal60Hz,
        fps: 60,
      };
      compareLabel = strings.value.abVsIdeal60;
    } else if (abMode.value === 'pinned' && pinnedBaseline.value) {
      compareScenario = pinnedBaseline.value;
      compareLabel = 'Baseline A vs B';
    }

    const wantMc =
      abMode.value !== 'preview' && activeScenario.rngMode === RNG_MODE.MonteCarlo1000;
    if (!wantMc) {
      mcProgress.value = null;
    }

    try {
      const payload = await client.run(activeScenario, {
        runMonteCarlo: wantMc,
        mcIterations: mcIterations.value,
        compareScenario,
        compareLabel,
        onBaseResult: (basePayload) => {
          if (revAtDispatch !== scenarioRevision.value) return;
          runResult.value = basePayload;
          if (basePayload.status === 'ok' && abMode.value !== 'preview') {
            lastValidRunResult.value = basePayload;
            lastValidScenarioRevision.value = revAtDispatch;
          }
        },
        onMcProgress: (prog) => {
          mcProgress.value = prog;
        },
        onMcCancelled: () => {
          mcProgress.value = null;
          showToast('info', strings.value.mcCancelledToast);
        },
      });
      if (payload === null || revAtDispatch !== scenarioRevision.value) return; // Stale drag response discarded!
      mcProgress.value = null;
      runResult.value = payload;
      if (payload.status === 'ok' && abMode.value !== 'preview') {
        lastValidRunResult.value = payload;
        lastValidScenarioRevision.value = revAtDispatch;
      }
      // Clear stale event detail if seq no longer exists in new run
      if (selectedEventSeq.value !== null) {
        const exists = payload.eventRows.some((r) => r.seq === selectedEventSeq.value);
        if (!exists) {
          selectedEventSeq.value = null;
          eventDetail.value = null;
        } else {
          void selectEvent(selectedEventSeq.value);
        }
      }
    } catch (err) {
      if (scenarioRevision.value !== revAtDispatch) return;
      runResult.value = null;
      eventDetail.value = null;
      mcProgress.value = null;
      showToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      computing.value = false;
    }
  };

  const selectEvent = async (seq: number | null) => {
    selectedEventSeq.value = seq;
    if (seq === null || !client || !runResult.value) {
      eventDetail.value = null;
      return;
    }
    eventDetailLoading.value = true;
    const targetRunId = runResult.value.runId;
    try {
      const detail = await client.getEventDetail(targetRunId, seq);
      if (selectedEventSeq.value === seq && runResult.value?.runId === targetRunId) {
        eventDetail.value = detail;
      }
    } catch {
      eventDetail.value = null;
    } finally {
      eventDetailLoading.value = false;
    }
  };

  const updateScenario = (
    updater: (prev: CombatScenario) => CombatScenario,
    recordHistory = true,
  ) => {
    const prev = scenario.value;
    if (!prev) return;
    const next = updater(prev);
    if (abMode.value === 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
      abMode.value = 'off';
    }
    if (recordHistory) {
      const nextPast = [...past.value, prev];
      past.value = nextPast.length > MAX_HISTORY ? nextPast.slice(nextPast.length - MAX_HISTORY) : nextPast;
      future.value = [];
    }
    invalidateAxis();
    scenario.value = next;
    persistDraft(next);
    syncShareHashIfActive(next);
    void runActiveScenario(next);
  };

  const commitHistorySnapshot = (prevSnapshot: CombatScenario) => {
    const nextPast = [...past.value, prevSnapshot];
    past.value = nextPast.length > MAX_HISTORY ? nextPast.slice(nextPast.length - MAX_HISTORY) : nextPast;
    future.value = [];
  };

  const undo = () => {
    const stack = past.value;
    const cur = scenario.value;
    if (stack.length === 0 || !cur) return;
    if (abMode.value === 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
      abMode.value = 'off';
    }
    const prev = stack[stack.length - 1]!;
    past.value = stack.slice(0, -1);
    future.value = [cur, ...future.value].slice(0, MAX_HISTORY);
    invalidateAxis();
    scenario.value = prev;
    persistDraft(prev);
    syncShareHashIfActive(prev);
    void runActiveScenario(prev);
  };

  const redo = () => {
    const stack = future.value;
    const cur = scenario.value;
    if (stack.length === 0 || !cur) return;
    if (abMode.value === 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
      abMode.value = 'off';
    }
    const next = stack[0]!;
    future.value = stack.slice(1);
    past.value = [...past.value, cur].slice(-MAX_HISTORY);
    invalidateAxis();
    scenario.value = next;
    persistDraft(next);
    syncShareHashIfActive(next);
    void runActiveScenario(next);
  };

  const selectPreset = (presetId: string) => {
    const meta = packReady.value;
    if (!meta) return;
    if (abMode.value === 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
      abMode.value = 'off';
    }
    compactionResult.value = null;
    optimizerResult.value = null;
    optimizerMcEntries.value = [];
    activePresetId.value = presetId;
    const next = buildPresetScenario(presetId, meta);
    if (scenario.value) {
      past.value = [...past.value, scenario.value].slice(-MAX_HISTORY);
      future.value = [];
    }
    invalidateAxis();
    scenario.value = next;
    selectedCommandId.value = next.commands[1]?.id ?? next.commands[0]?.id ?? null;
    selectedEventSeq.value = null;
    eventDetail.value = null;
    persistDraft(next);
    syncShareHashIfActive(next);
    void runActiveScenario(next);
  };

  const setAbMode = (mode: AbCompareMode) => {
    if (mode !== 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
    }
    if (mode === 'pinned' && scenario.value) {
      pinnedBaseline.value = scenario.value;
    }
    abMode.value = mode;
    if (scenario.value) void runActiveScenario(scenario.value);
  };

  const setMcIterations = (n: McPrecisionLevel) => {
    if (mcIterations.value === n) return;
    mcIterations.value = n;
    if (scenario.value && scenario.value.rngMode === RNG_MODE.MonteCarlo1000) {
      void runActiveScenario(scenario.value);
    }
  };

  const cancelMonteCarlo = () => {
    if (!client) return;
    client.cancelActiveJobs();
    mcProgress.value = null;
  };

  const runOneClickCompaction = async (
    modeOverride?: CompactionMode,
  ): Promise<RotationCompactionResult | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || compacting.value) return null;
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return null;
    }
    if (sc.commands.length < 2) {
      showToast('info', strings.value.optCompactNeedMoreCmds);
      return null;
    }
    const mode = modeOverride ?? compactionMode.value;
    compactionMode.value = mode;
    const revision = scenarioRevision.value;
    compacting.value = true;
    try {
      const res = await client.runCompaction(sc, {
        mode,
        compactIdleSwitches: compactIdleSwitches.value,
      });
      if (revision !== scenarioRevision.value) return null;
      compactionResult.value = res;
      if (res.totalFramesSaved > 0 || res.switchesCompacted > 0) {
        showToast(
          'info',
          strings.value.optCompactDoneToast
            .replace('{frames}', String(res.totalFramesSaved))
            .replace('{ms}', String(Math.max(0, Math.round(res.baselineFinishMs - res.optimizedFinishMs)))),
        );
      } else if (res.preservedByDamageGuardCount > 0) {
        showToast('info', strings.value.optCompactPreservedToast);
      } else {
        showToast('info', strings.value.optCompactNoChangeToast);
      }
      return res;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      compacting.value = false;
    }
  };

  const dismissCompactionResult = () => {
    compactionResult.value = null;
  };

  const refreshOptimizerPalette = async (): Promise<readonly OptimizerSkillMetadata[]> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc) return [];
    const revision = scenarioRevision.value;
    optimizerPaletteLoading.value = true;
    try {
      const pal = await client.getOptimizerPalette(sc, { onlyDefaultSelected: false });
      if (revision !== scenarioRevision.value) return [];
      optimizerPalette.value = pal;
      return pal;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return [];
    } finally {
      optimizerPaletteLoading.value = false;
    }
  };

  const cancelOptimizer = () => {
    if (optimizerAbortController) {
      optimizerAbortController.abort();
      optimizerAbortController = null;
    }
    client?.cancelActiveJobs();
  };

  function invalidateAxis(): void {
    scenarioRevision.value += 1;
    cancelOptimizer();
    compactionResult.value = null;
    optimizerResult.value = null;
    optimizerBaseScenario.value = null;
    optimizerMcEntries.value = [];
    optimizerProgress.value = null;
    optimizerMcProgress.value = null;
    previewScenario.value = null;
    previewLabel.value = null;
    if (abMode.value === 'preview') abMode.value = 'off';
  }

  function isCurrentCandidate(candidate: CombatScenario): boolean {
    if (candidate === compactionResult.value?.scenario) return true;
    if (!optimizerResult.value || optimizerBaseScenario.value !== scenario.value) return false;
    return optimizerResult.value.topK.some(c =>
      JSON.stringify(c.commands) === JSON.stringify(candidate.commands) &&
      JSON.stringify(c.switchCommands) === JSON.stringify(candidate.switchCommands ?? []));
  }

  const runBeamSearch = async (
    request: BeamSearchUiRequest,
  ): Promise<BeamSearchResult | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || optimizerRunning.value) return null;
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return null;
    }

    cancelOptimizer();
    const revision = scenarioRevision.value;
    const ac = new AbortController();
    optimizerAbortController = ac;
    optimizerRunning.value = true;
    optimizerProgress.value = null;
    optimizerMcEntries.value = [];
    optimizerResult.value = null;
    optimizerBaseScenario.value = sc;

    const afterCommandId: string | null | undefined =
      request.startMode === 'blank'
        ? null
        : selectedCommandId.value && sc.commands.some((c) => c.id === selectedCommandId.value)
          ? selectedCommandId.value
          : undefined;

    try {
      let pal = optimizerPalette.value;
      const rosterIds = new Set(sc.roster.map((r) => r.characterId));
      const paletteMatchesRoster =
        pal.length > 0 &&
        sc.roster.every((r) => pal.some((item) => item.characterId === r.characterId)) &&
        pal.every((item) => rosterIds.has(item.characterId));
      if (!paletteMatchesRoster) {
        pal = await client.getOptimizerPalette(sc, { onlyDefaultSelected: false });
        if (revision !== scenarioRevision.value || ac.signal.aborted) return null;
        optimizerPalette.value = pal;
      }

      const enabledSkillKeys =
        request.enabledSkillKeys && request.enabledSkillKeys.length > 0
          ? request.enabledSkillKeys
          : pal.filter((it) => it.defaultSelected).map((it) => it.key);

      const res = await client.runBeamSearch(sc, {
        depth: Math.max(3, Math.min(8, Math.trunc(request.depth))),
        beamWidth: Math.max(2, Math.min(10, Math.trunc(request.beamWidth))),
        objective: request.objective,
        allowSwitching: request.allowSwitching,
        afterCommandId,
        palette: pal,
        enabledSkillKeys,
        maxEvaluations: request.maxEvaluations ?? 1200,
        signal: ac.signal,
        onProgress: (prog) => {
          if (!ac.signal.aborted && revision === scenarioRevision.value) optimizerProgress.value = prog;
        },
      });
      if (revision !== scenarioRevision.value || ac.signal.aborted) return null;
      optimizerResult.value = res;
      if (res.cancelled) {
        showToast('info', strings.value.optCancelledToast);
      }
      return res;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      if (optimizerAbortController === ac) optimizerAbortController = null;
      optimizerRunning.value = false;
      optimizerProgress.value = null;
    }
  };

  const runTopKMonteCarloVerify = async (
    iterations: 200 | 1000,
  ): Promise<readonly CandidateMcVerificationEntry[]> => {
    const optRes = optimizerResult.value;
    const baseSc = optimizerBaseScenario.value ?? scenario.value;
    if (!client || !packReady.value || !optRes || !baseSc || optimizerMcRunning.value) return [];
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return [];
    }
    if (optRes.topK.length === 0) return [];

    cancelOptimizer();
    const revision = scenarioRevision.value;
    const ac = new AbortController();
    optimizerAbortController = ac;
    optimizerMcRunning.value = true;
    optimizerMcProgress.value = null;
    optimizerMcEntries.value = [];

    try {
      const entries = await client.verifyTopCandidatesWithMonteCarlo(baseSc, optRes.topK, {
        topN: 3,
        iterations,
        signal: ac.signal,
        onProgress: (p) => {
          if (!ac.signal.aborted && revision === scenarioRevision.value) optimizerMcProgress.value = p;
        },
      });
      if (revision !== scenarioRevision.value || ac.signal.aborted || optRes !== optimizerResult.value) return [];
      optimizerMcEntries.value = entries;
      return entries;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return [];
    } finally {
      if (optimizerAbortController === ac) optimizerAbortController = null;
      optimizerMcRunning.value = false;
      optimizerMcProgress.value = null;
    }
  };

  const previewOptimizerCandidate = (
    candidateScenario: CombatScenario,
    label?: string,
  ) => {
    const cur = scenario.value;
    if (!cur || !isCurrentCandidate(candidateScenario)) return;
    // Strictly non-destructive: `scenario.value`, `past`, `future`, and local draft are untouched!
    previewScenario.value = candidateScenario;
    previewLabel.value = label ?? strings.value.optPreviewLabel;
    abMode.value = 'preview';
    activeAnalyticsTab.value = 'diff';
    void runActiveScenario(cur);
  };

  const clearOptimizerPreview = () => {
    if (abMode.value !== 'preview' && previewScenario.value === null) return;
    previewScenario.value = null;
    previewLabel.value = null;
    if (abMode.value === 'preview') abMode.value = 'off';
    if (scenario.value) void runActiveScenario(scenario.value);
  };

  const applyOptimizerScenario = (candidateScenario: CombatScenario) => {
    const prev = scenario.value;
    if (!prev || !isCurrentCandidate(candidateScenario)) return;
    // Atomic single-step Undo snapshot replacing commands & switchCommands onto main axis
    const next: CombatScenario = {
      ...prev,
      commands: candidateScenario.commands.map((c) => ({ ...c })),
      switchCommands:
        candidateScenario.switchCommands && candidateScenario.switchCommands.length > 0
          ? candidateScenario.switchCommands.map((sw) => ({ ...sw }))
          : undefined,
    };
    previewScenario.value = null;
    previewLabel.value = null;
    if (abMode.value === 'preview') abMode.value = 'off';
    compactionResult.value = null;

    const nextPast = [...past.value, prev];
    past.value = nextPast.length > MAX_HISTORY ? nextPast.slice(nextPast.length - MAX_HISTORY) : nextPast;
    future.value = [];
    invalidateAxis();
    scenario.value = next;
    selectedCommandId.value = next.commands[next.commands.length - 1]?.id ?? null;
    persistDraft(next);
    syncShareHashIfActive(next);
    showToast('info', strings.value.optAppliedToast);
    void runActiveScenario(next);
  };

  const copyShareLink = async () => {
    const sc = scenario.value;
    if (!sc || typeof window === 'undefined') return;
    try {
      const hash = await encodeScenarioToShareHash(sc);
      const url = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      showToast('info', strings.value.shareCopied);
    } catch {
      showToast('warn', strings.value.shareTooLarge);
    }
  };

  const exportScenarioJson = (): string => {
    return scenario.value ? JSON.stringify(scenario.value, null, 2) : '{}';
  };

  /**
   * Shared validate-then-commit pipeline for JSON import, URL share hash, local draft restore,
   * and pack-version upgrade (B07). Loads required shards & executes full semantic validation
   * BEFORE modifying scenario, undo history, preset selection, or localStorage draft.
   */
  const validateAndCommitExternalScenario = async (
    candidate: CombatScenario,
    opts: {
      readonly recordHistory: boolean;
      readonly releaseStaleDraftLock?: boolean;
      readonly errorTemplate?: string;
    },
  ): Promise<boolean> => {
    const meta = packReady.value;
    if (!client || !meta) return false;
    try {
      const report = await client.validateScenario(candidate);
      if (!report.ok) {
        const detail = formatValidationDetail(report.issues, strings.value.importInvalid);
        const tmpl = opts.errorTemplate ?? strings.value.importValidationFailedFmt;
        showToast('error', tmpl.replace('{detail}', detail));
        return false;
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      const tmpl = opts.errorTemplate ?? strings.value.importValidationFailedFmt;
      showToast('error', tmpl.replace('{detail}', detail));
      return false;
    }

    if (opts.releaseStaleDraftLock) {
      staleDraftState.value = null;
    }
    if (abMode.value === 'preview') {
      previewScenario.value = null;
      previewLabel.value = null;
      abMode.value = 'off';
    }
    compactionResult.value = null;
    optimizerResult.value = null;
    optimizerMcEntries.value = [];
    if (opts.recordHistory && scenario.value) {
      past.value = [...past.value, scenario.value].slice(-MAX_HISTORY);
      future.value = [];
    }
    activePresetId.value = detectMatchingPresetId(candidate, meta);
    invalidateAxis();
    scenario.value = candidate;
    selectedCommandId.value = candidate.commands[0]?.id ?? null;
    selectedEventSeq.value = null;
    eventDetail.value = null;
    persistDraft(candidate);
    await runActiveScenario(candidate);
    return true;
  };

  const importScenarioJson = async (raw: string): Promise<boolean> => {
    const meta = packReady.value;
    const res = parseScenarioJson(raw, meta?.packHash);
    if (!res.ok) {
      const detail = formatValidationDetail(res.issues, res.message);
      showToast('error', strings.value.importValidationFailedFmt.replace('{detail}', detail));
      return false;
    }
    if (res.packHashMismatch || (meta && res.scenario.schemaVersion !== meta.schemaVersion)) {
      packMismatchScenario.value = res.scenario;
      return true;
    }
    return validateAndCommitExternalScenario(res.scenario, { recordHistory: true });
  };

  const confirmPackMismatchUpgrade = async (): Promise<boolean> => {
    const pending = packMismatchScenario.value;
    const meta = packReady.value;
    if (!pending || !meta) return false;
    const upgraded: CombatScenario = {
      ...pending,
      schemaVersion: meta.schemaVersion,
      packHash: meta.packHash,
    };
    const ok = await validateAndCommitExternalScenario(upgraded, { recordHistory: true });
    if (ok) {
      packMismatchScenario.value = null;
    }
    return ok;
  };

  const dismissPackMismatch = () => {
    packMismatchScenario.value = null;
  };

  const keepStaleDraft = () => {
    const cur = staleDraftState.value;
    if (!cur) return;
    staleDraftState.value = { ...cur, bannerVisible: false };
    showToast('info', strings.value.staleDraftKeptToast);
  };

  const reopenStaleDraftBanner = () => {
    const cur = staleDraftState.value;
    if (!cur) return;
    staleDraftState.value = { ...cur, bannerVisible: true };
  };

  const exportStaleDraftRaw = (): string | null => {
    return staleDraftState.value?.rawJson ?? null;
  };

  const confirmStaleDraftUpgrade = async (): Promise<boolean> => {
    const cur = staleDraftState.value;
    const meta = packReady.value;
    if (!cur || !cur.parsedScenario || !meta) return false;
    const upgraded: CombatScenario = {
      ...cur.parsedScenario,
      schemaVersion: meta.schemaVersion,
      packHash: meta.packHash,
    };
    return validateAndCommitExternalScenario(upgraded, {
      recordHistory: true,
      releaseStaleDraftLock: true,
      errorTemplate: strings.value.staleDraftUpgradeFailedFmt,
    });
  };

  const nudgeSelectedCommand = (deltaFrames: number) => {
    const cmdId = selectedCommandId.value;
    if (!cmdId) return;
    updateScenario((prev) => {
      const fps = prev.fps || 60;
      const msPerFrame = 1000 / fps;
      const nextCmds: ScenarioCommand[] = prev.commands.map((cmd) => {
        if (cmd.id !== cmdId) return cmd;
        if (cmd.anchor.type === 'relative') {
          return {
            ...cmd,
            anchor: {
              ...cmd.anchor,
              localFrame: Math.max(0, cmd.anchor.localFrame + deltaFrames),
            },
          };
        }
        return {
          ...cmd,
          anchor: {
            type: 'world',
            timeMs: Math.max(
              0,
              Math.min(prev.durationMs, Math.round(cmd.anchor.timeMs + deltaFrames * msPerFrame)),
            ),
          },
        };
      });
      return { ...prev, commands: nextCmds };
    });
  };

  const init = async (urls: CombatShardUrlMap, catalog: CombatSimEntityCatalog) => {
    loadingPack.value = true;
    loadError.value = null;

    if (typeof window !== 'undefined' && !langListener) {
      langListener = (ev: Event) => {
        const detail = (ev as CustomEvent<{ lang?: Locale }>).detail;
        if (detail?.lang) locale.value = detail.lang;
      };
      window.addEventListener('wiki:langchange', langListener);
    }
    if (typeof window !== 'undefined' && !hashListener) {
      hashListener = () => {
        const meta = packReady.value;
        if (!meta || !window.location.hash.includes('s=')) return;
        void decodeScenarioFromShareHash(window.location.hash, meta.packHash).then((decoded) => {
          if (!decoded.ok) {
            const detail = formatValidationDetail(decoded.issues, decoded.message);
            showToast('warn', strings.value.importValidationFailedFmt.replace('{detail}', detail));
            return;
          }
          if (decoded.packHashMismatch || decoded.scenario.schemaVersion !== meta.schemaVersion) {
            packMismatchScenario.value = decoded.scenario;
            return;
          }
          void validateAndCommitExternalScenario(decoded.scenario, { recordHistory: true });
        });
      };
      window.addEventListener('hashchange', hashListener);
    }
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && !themeObserver) {
      themeObserver = new MutationObserver(() => {
        const nextTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        if (theme.value !== nextTheme) theme.value = nextTheme;
        const nextLang = document.documentElement.dataset.lang as Locale | undefined;
        if (nextLang && locale.value !== nextLang) locale.value = nextLang;
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-lang'],
      });
    }

    try {
      if (!client) {
        const onStatusChange = (st: PoolStatusSnapshot) => {
          poolStatus.value = st;
        };
        client = storeOptions?.poolClientFactory
          ? storeOptions.poolClientFactory(onStatusChange)
          : new CombatWorkerPoolClient({ onStatusChange });
        poolStatus.value = client.getPoolStatus();
      }
      const meta = await client.initPack(urls, catalog.packHash);
      packReady.value = meta;
      loadingPack.value = false;

      // Priority 1: URL Hash `#s=...` (validate shards + semantics before committing)
      let initialScenario: CombatScenario | null = null;
      if (typeof window !== 'undefined' && window.location.hash.includes('s=')) {
        const decoded = await decodeScenarioFromShareHash(window.location.hash, meta.packHash);
        if (decoded.ok) {
          if (decoded.packHashMismatch || decoded.scenario.schemaVersion !== meta.schemaVersion) {
            packMismatchScenario.value = decoded.scenario;
          } else {
            const val = await client.validateScenario(decoded.scenario);
            if (val.ok) {
              initialScenario = decoded.scenario;
              activePresetId.value = detectMatchingPresetId(decoded.scenario, meta);
            } else {
              const detail = formatValidationDetail(val.issues, strings.value.importInvalid);
              showToast('warn', strings.value.importValidationFailedFmt.replace('{detail}', detail));
            }
          }
        } else {
          const detail = formatValidationDetail(decoded.issues, decoded.message);
          showToast('warn', strings.value.importValidationFailedFmt.replace('{detail}', detail));
        }
      }

      // Priority 2: LocalStorage draft (protect stale/invalid drafts read-only; never silently overwrite!)
      if (!initialScenario && typeof localStorage !== 'undefined') {
        let rawDraft: string | null = null;
        try {
          rawDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
        } catch {
          rawDraft = null;
        }
        if (rawDraft) {
          const parsed = parseScenarioJson(rawDraft, meta.packHash);
          if (!parsed.ok) {
            staleDraftState.value = {
              rawJson: rawDraft,
              parsedScenario: null,
              originalPackHash: null,
              originalSchemaVersion: null,
              reason: 'invalid_schema',
              bannerVisible: true,
            };
          } else if (parsed.packHashMismatch || parsed.scenario.schemaVersion !== meta.schemaVersion) {
            staleDraftState.value = {
              rawJson: rawDraft,
              parsedScenario: parsed.scenario,
              originalPackHash: parsed.originalPackHash,
              originalSchemaVersion: parsed.scenario.schemaVersion,
              reason: 'pack_mismatch',
              bannerVisible: true,
            };
          } else {
            const val = await client.validateScenario(parsed.scenario);
            if (val.ok) {
              initialScenario = parsed.scenario;
              activePresetId.value = detectMatchingPresetId(parsed.scenario, meta);
              showToast('info', strings.value.draftRestoredToast);
            } else {
              staleDraftState.value = {
                rawJson: rawDraft,
                parsedScenario: parsed.scenario,
                originalPackHash: parsed.originalPackHash,
                originalSchemaVersion: parsed.scenario.schemaVersion,
                reason: 'invalid_schema',
                bannerVisible: true,
              };
            }
          }
        }
      }

      // Priority 3: Canonical default preset (`munin-na1-na2-f22`)
      if (!initialScenario) {
        activePresetId.value = 'munin-na1-na2-f22';
        initialScenario = buildPresetScenario('munin-na1-na2-f22', meta);
      }

      invalidateAxis();
      scenario.value = initialScenario;
      selectedCommandId.value =
        initialScenario.commands[1]?.id ?? initialScenario.commands[0]?.id ?? null;
      await runActiveScenario(initialScenario);
    } catch (err) {
      loadingPack.value = false;
      loadError.value = err instanceof Error ? err.message : String(err);
    }
  };

  const dispose = () => {
    if (langListener && typeof window !== 'undefined') {
      window.removeEventListener('wiki:langchange', langListener);
      langListener = null;
    }
    if (hashListener && typeof window !== 'undefined') {
      window.removeEventListener('hashchange', hashListener);
      hashListener = null;
    }
    if (themeObserver) {
      themeObserver.disconnect();
      themeObserver = null;
    }
    if (optimizerAbortController) {
      optimizerAbortController.abort();
      optimizerAbortController = null;
    }
    if (client) {
      client.dispose();
      client = null;
    }
  };

  return {
    locale,
    theme,
    strings,
    packReady,
    loadingPack,
    loadError,
    computing,
    mcIterations,
    mcProgress,
    poolStatus,
    activePresetId,
    scenario,
    scenarioRevision,
    past,
    future,
    runResult,
    lastValidRunResult,
    lastValidScenarioRevision,
    scenarioValid,
    validationIssues,
    selectedCommandId,
    selectedEventSeq,
    eventDetail,
    eventDetailLoading,
    abMode,
    pinnedBaseline,
    previewScenario,
    previewLabel,
    activeAnalyticsTab,
    compacting,
    compactionMode,
    compactIdleSwitches,
    compactionResult,
    optimizerPalette,
    optimizerPaletteLoading,
    optimizerRunning,
    optimizerProgress,
    optimizerResult,
    optimizerBaseScenario,
    optimizerMcRunning,
    optimizerMcProgress,
    optimizerMcEntries,
    eventFilter,
    toast,
    packMismatchScenario,
    staleDraftState,
    showExperimental,
    canUndo,
    canRedo,
    init,
    selectPreset,
    updateScenario,
    commitHistorySnapshot,
    undo,
    redo,
    setAbMode,
    setMcIterations,
    cancelMonteCarlo,
    runOneClickCompaction,
    dismissCompactionResult,
    refreshOptimizerPalette,
    runBeamSearch,
    cancelOptimizer,
    runTopKMonteCarloVerify,
    previewOptimizerCandidate,
    clearOptimizerPreview,
    applyOptimizerScenario,
    selectEvent,
    copyShareLink,
    exportScenarioJson,
    importScenarioJson,
    confirmPackMismatchUpgrade,
    dismissPackMismatch,
    keepStaleDraft,
    reopenStaleDraftBanner,
    exportStaleDraftRaw,
    confirmStaleDraftUpgrade,
    nudgeSelectedCommand,
    dispose,
  };
}

export { CLOCK_MODE, CONTACT_POLICY, CRIT_POLICY, RNG_MODE };
