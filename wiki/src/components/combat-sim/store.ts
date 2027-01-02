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
  ROTATION_MODE,
  applyDeepLinkToScenario,
  applyStagePresetToScenario,
  buildPresetScenario,
  decodeScenarioFromShareCode,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  optimizeTeamCatalysts,
  parseCombatDeepLinkUrl,
  parseScenarioJson,
  rankCharacterLoadouts,
  sanitizeScenarioForPublicShare,
  validateTeamsAgainstBoxInventory,
  type ActionProbeResult,
  type BeamSearchObjective,
  type BeamSearchProgress,
  type BeamSearchResult,
  type CandidateEvalMetric,
  type CandidateMcVerificationEntry,
  type CatalystOptimizationResult,
  type CatalystOptimizerOptions,
  type CombatScenario,
  type CombatShardUrlMap,
  type ComboMacroDef,
  type ComboMacroPreviewMetrics,
  type CommandDetailPayload,
  type CommandDetailQueryOptions,
  type CompactionMode,
  type EventDetailPayload,
  type LoadoutRankEntry,
  type LoadoutRankOptions,
  type LoadoutRankingResult,
  type MacroSearchOptions,
  type MacroSearchProgress,
  type MacroSearchResult,
  type MonteCarloSummary,
  type OffensiveAssistAuditReport,
  type OffensiveAssistComparison,
  type OptimizerSkillMetadata,
  type PlayerBoxData,
  type ProbedActionOption,
  type RosterSolverOptions,
  type RosterSolverProgress,
  type RosterSolverResult,
  type RotationCompactionResult,
  type ScenarioCommand,
  type SolvedTeamEntry,
  type ValidationIssue,
  type WorkerRunPayload,
} from '../../combat/index.ts';
import {
  catalystCatalogFromEntityCatalog,
  loadoutCatalogFromEntityCatalog,
} from './catalogAdapters.ts';
import type { Locale } from '../../data/i18n.ts';
import type { CombatSimEntityCatalog, SimStagePresetOption } from '../../data/combatSimCatalog.ts';
import { getCombatSimStrings, type CombatSimStrings } from '../../data/combatSimStrings.ts';
import {
  CombatWorkerPoolClient,
  type PackReadyMeta,
  type PoolProgressEvent,
  type PoolSearchDiagnostics,
  type PoolSearchKind,
  type PoolStatusSnapshot,
} from './worker-client.ts';

const DRAFT_STORAGE_KEY = 'sp-combat-sim-draft-v1';
const MC_ITER_STORAGE_KEY = 'sp-combat-sim-mc-iter-v1';
const MAX_HISTORY = 60;

export type AbCompareMode = 'off' | 'ideal60' | 'pinned' | 'preview';
export type EventFilterKind = 'all' | 'hits' | 'rejects' | 'buffs' | 'enemy';
export type McPrecisionLevel = 1000 | 5000;
export type WorkbenchViewId = 'build' | 'timeline' | 'ranking' | 'warehouse';
export type AnalyticsPanelTab =
  | 'contribution'
  | 'ledger'
  | 'resources'
  | 'buffs'
  | 'resonance'
  | 'survival'
  | 'diff';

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
  readonly reason: 'pack_mismatch' | 'invalid_schema' | 'share_conflict';
  readonly bannerVisible: boolean;
  readonly openedFromShare?: boolean;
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
  readonly basePresetId: Signal<string | null>;
  readonly isPresetModified: ReadonlySignal<boolean>;
  readonly rawBackupJson: Signal<string | null>;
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
  readonly selectedCommandIds: Signal<readonly string[]>;
  readonly activeView: Signal<WorkbenchViewId>;
  readonly cursorWorldMs: Signal<number | null>;
  readonly cursorPinned: Signal<boolean>;
  readonly showSwitchMarkers: Signal<boolean>;
  readonly commandDetail: Signal<CommandDetailPayload | null>;
  readonly commandDetailLoading: Signal<boolean>;
  readonly loadoutRankRunning: Signal<boolean>;
  readonly loadoutRankProgress: Signal<{ readonly completed: number; readonly total: number } | null>;
  readonly loadoutRankResult: Signal<LoadoutRankingResult | null>;
  readonly loadoutRankMcRunning: Signal<boolean>;
  readonly loadoutRankMcMap: Signal<Readonly<Record<string, MonteCarloSummary>>>;
  readonly catalystOptRunning: Signal<boolean>;
  readonly catalystOptResult: Signal<CatalystOptimizationResult | null>;
  readonly charMacrosLoading: Signal<boolean>;
  readonly charMacrosCharId: Signal<string | null>;
  readonly charMacrosEntries: Signal<
    readonly { readonly macro: ComboMacroDef; readonly preview: ComboMacroPreviewMetrics }[]
  >;
  readonly offensiveAssistAudit: Signal<OffensiveAssistAuditReport | null>;
  readonly offensiveAssistComparing: Signal<boolean>;
  readonly offensiveAssistComparison: Signal<OffensiveAssistComparison | null>;
  readonly macroSearchRunning: Signal<boolean>;
  readonly macroSearchProgress: Signal<MacroSearchProgress | null>;
  readonly macroSearchResult: Signal<MacroSearchResult | null>;
  readonly rosterSolverRunning: Signal<boolean>;
  readonly rosterSolverProgress: Signal<RosterSolverProgress | null>;
  readonly rosterSolverResult: Signal<RosterSolverResult | null>;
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
  applyStagePreset(stage: SimStagePresetOption): void;
  updateScenario(updater: (prev: CombatScenario) => CombatScenario, recordHistory?: boolean): void;
  commitHistorySnapshot(prevSnapshot: CombatScenario): void;
  undo(): void;
  redo(): void;
  setAbMode(mode: AbCompareMode): void;
  setMcIterations(n: McPrecisionLevel): void;
  cancelMonteCarlo(): void;
  runOneClickCompaction(modeOverride?: CompactionMode): Promise<RotationCompactionResult | null>;
  cancelCompaction(): void;
  dismissCompactionResult(): void;
  refreshOptimizerPalette(): Promise<readonly OptimizerSkillMetadata[]>;
  runBeamSearch(request: BeamSearchUiRequest): Promise<BeamSearchResult | null>;
  cancelOptimizer(): void;
  runTopKMonteCarloVerify(iterations: 200 | 1000): Promise<readonly CandidateMcVerificationEntry[]>;
  previewOptimizerCandidate(candidateScenario: CombatScenario, label?: string): void;
  clearOptimizerPreview(): void;
  applyOptimizerScenario(candidateScenario: CombatScenario): void;
  applySolvedTeamScenario(
    team: SolvedTeamEntry,
    box: PlayerBoxData,
    catalog: CombatSimEntityCatalog,
    requireFullEquipment?: boolean,
  ): boolean;
  selectEvent(seq: number | null): Promise<void>;
  copyShareLink(): Promise<void>;
  exportScenarioJson(): string;
  exportRawBackupJson(): string | null;
  getShareUserLabels(): readonly string[];
  importScenarioJson(raw: string): Promise<boolean>;
  importShareCodeOrHash(raw: string): Promise<boolean>;
  evaluateScenariosBatch(scenarios: readonly CombatScenario[]): Promise<readonly CandidateEvalMetric[]>;
  confirmPackMismatchUpgrade(): Promise<boolean>;
  dismissPackMismatch(): void;
  keepStaleDraft(): void;
  reopenStaleDraftBanner(): void;
  exportStaleDraftRaw(): string | null;
  confirmStaleDraftUpgrade(): Promise<boolean>;
  restoreProtectedDraft(): Promise<boolean>;
  overwriteProtectedDraftWithCurrent(): void;
  nudgeSelectedCommand(deltaFrames: number): void;
  setActiveView(view: WorkbenchViewId): void;
  reorderRoster(fromIdx: number, toIdx: number): void;
  probeLegalActions(worldMs: number, characterId: string): Promise<ActionProbeResult | null>;
  openCommandDetail(commandId: string | null, query?: CommandDetailQueryOptions): Promise<void>;
  insertProbedAction(
    probe: ActionProbeResult,
    option: ProbedActionOption,
    opts?: { readonly chainSwitch?: boolean },
  ): string | null;
  deleteCommands(cmdIds: readonly string[], cleanPairedSwitches?: boolean): void;
  runLoadoutRanking(
    catalog: CombatSimEntityCatalog,
    characterId: string,
    opts?: LoadoutRankOptions,
  ): Promise<LoadoutRankingResult | null>;
  verifyLoadoutTop3Mc(
    entries: readonly LoadoutRankEntry[],
    iterations: 200 | 1000,
  ): Promise<void>;
  runCatalystOptimizer(
    catalog: CombatSimEntityCatalog,
    opts?: CatalystOptimizerOptions,
  ): Promise<CatalystOptimizationResult | null>;
  cancelRankingOrCatalyst(): void;
  toggleOffensiveAssist(enabled: boolean): void;
  fetchCharacterMacros(characterId: string): Promise<void>;
  compareWithOffensiveAssist(): Promise<OffensiveAssistComparison | null>;
  runMacroSearch(
    catalog: CombatSimEntityCatalog,
    opts?: Omit<MacroSearchOptions, 'forwardChains' | 'loadoutCatalog' | 'signal' | 'onProgress'>,
  ): Promise<MacroSearchResult | null>;
  cancelMacroSearch(): void;
  runRosterSolver(
    catalog: CombatSimEntityCatalog,
    opts: Omit<
      RosterSolverOptions,
      'forwardChains' | 'loadoutCatalog' | 'catalystCatalog' | 'signal' | 'onProgress'
    >,
  ): Promise<RosterSolverResult | null>;
  cancelRosterSolver(): void;
  getSearchDiagnostics(kind?: PoolSearchKind): PoolSearchDiagnostics | null;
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

function readInitialMcIterations(): McPrecisionLevel {
  if (typeof localStorage === 'undefined') return 1000;
  try {
    return localStorage.getItem(MC_ITER_STORAGE_KEY) === '5000' ? 5000 : 1000;
  } catch {
    return 1000;
  }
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
  const mcIterations = signal<McPrecisionLevel>(readInitialMcIterations());
  const mcProgress = signal<PoolProgressEvent | null>(null);
  const poolStatus = signal<PoolStatusSnapshot>({
    maxWorkers: 1,
    activeWorkers: 1,
    auxWorkersAlive: 0,
    degradedToSingle: false,
    lastJobWorkerCount: 1,
  });

  const activePresetId = signal<string>('munin-na1-na2-f22');
  const basePresetId = signal<string | null>('munin-na1-na2-f22');
  const isPresetModified = computed(
    () => activePresetId.value === '__custom__' && basePresetId.value !== null,
  );
  const rawBackupJson = signal<string | null>(null);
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
  const selectedCommandIds = signal<readonly string[]>([]);
  const activeView = signal<WorkbenchViewId>('timeline');
  const cursorWorldMs = signal<number | null>(null);
  const cursorPinned = signal<boolean>(false);
  const showSwitchMarkers = signal<boolean>(true);
  const commandDetail = signal<CommandDetailPayload | null>(null);
  const commandDetailLoading = signal<boolean>(false);
  const loadoutRankRunning = signal<boolean>(false);
  const loadoutRankProgress = signal<{ readonly completed: number; readonly total: number } | null>(
    null,
  );
  const loadoutRankResult = signal<LoadoutRankingResult | null>(null);
  const loadoutRankMcRunning = signal<boolean>(false);
  const loadoutRankMcMap = signal<Readonly<Record<string, MonteCarloSummary>>>({});
  const catalystOptRunning = signal<boolean>(false);
  const catalystOptResult = signal<CatalystOptimizationResult | null>(null);
  const charMacrosLoading = signal<boolean>(false);
  const charMacrosCharId = signal<string | null>(null);
  const charMacrosEntries = signal<
    readonly { readonly macro: ComboMacroDef; readonly preview: ComboMacroPreviewMetrics }[]
  >([]);
  const offensiveAssistAudit = signal<OffensiveAssistAuditReport | null>(null);
  const offensiveAssistComparing = signal<boolean>(false);
  const offensiveAssistComparison = signal<OffensiveAssistComparison | null>(null);
  const macroSearchRunning = signal<boolean>(false);
  const macroSearchProgress = signal<MacroSearchProgress | null>(null);
  const macroSearchResult = signal<MacroSearchResult | null>(null);
  const rosterSolverRunning = signal<boolean>(false);
  const rosterSolverProgress = signal<RosterSolverProgress | null>(null);
  const rosterSolverResult = signal<RosterSolverResult | null>(null);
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
  let compactionAbortController: AbortController | null = null;
  let optimizerAbortController: AbortController | null = null;
  let rankingAbortController: AbortController | null = null;
  let macroSearchAbortController: AbortController | null = null;
  let rosterSolverAbortController: AbortController | null = null;
  let compactionTaskSeq = 0;
  let activeCompactionTaskId = 0;
  let macroSearchTaskSeq = 0;
  let activeMacroSearchTaskId = 0;
  let rosterSolverTaskSeq = 0;
  let activeRosterSolverTaskId = 0;
  let toastTimer: number | null = null;
  let langListener: ((ev: Event) => void) | null = null;
  let hashListener: (() => void) | null = null;
  let themeObserver: MutationObserver | null = null;
  let packMismatchFromShare = false;

  const syncPoolDiagGlobal = () => {
    if (typeof window === 'undefined' || !client) return;
    if (typeof client.getLastSearchDiagnostics !== 'function') return;
    (globalThis as Record<string, unknown>).__csimPoolDiag = {
      status: client.getPoolStatus(),
      latest: {
        macro_search: client.getLastSearchDiagnostics('macro_search'),
        roster_solver: client.getLastSearchDiagnostics('roster_solver'),
        compaction: client.getLastSearchDiagnostics('compaction'),
      },
      history: client.getSearchDiagnosticsHistory(),
    };
  };

  const buildSafeShareSearch = (): string => {
    if (typeof window === 'undefined' || !window.location.search) return '';
    try {
      const params = new URLSearchParams(window.location.search);
      const lang = params.get('lang');
      if (lang && /^[a-zA-Z0-9_-]{2,16}$/.test(lang)) {
        const out = new URLSearchParams();
        out.set('lang', lang);
        return `?${out.toString()}`;
      }
      return '';
    } catch {
      return '';
    }
  };

  const clearShareHashFromUrl = () => {
    if (typeof window === 'undefined' || !window.location.hash.includes('s=')) return;
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`,
    );
  };

  type InspectedLocalDraft =
    | { readonly kind: 'empty' }
    | {
        readonly kind: 'invalid_schema';
        readonly rawJson: string;
        readonly parsedScenario: CombatScenario | null;
        readonly originalPackHash: string | null;
        readonly originalSchemaVersion: string | null;
      }
    | {
        readonly kind: 'pack_mismatch';
        readonly rawJson: string;
        readonly parsedScenario: CombatScenario;
        readonly originalPackHash: string | null;
        readonly originalSchemaVersion: string;
      }
    | {
        readonly kind: 'valid';
        readonly rawJson: string;
        readonly scenario: CombatScenario;
        readonly originalPackHash: string;
      };

  const inspectLocalStorageDraft = async (meta: PackReadyMeta): Promise<InspectedLocalDraft> => {
    if (typeof localStorage === 'undefined') return { kind: 'empty' };
    let rawDraft: string | null = null;
    try {
      rawDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
    } catch {
      rawDraft = null;
    }
    if (!rawDraft) return { kind: 'empty' };
    const parsed = parseScenarioJson(rawDraft, meta.packHash);
    if (!parsed.ok) {
      return {
        kind: 'invalid_schema',
        rawJson: rawDraft,
        parsedScenario: null,
        originalPackHash: null,
        originalSchemaVersion: null,
      };
    }
    if (parsed.packHashMismatch || parsed.scenario.schemaVersion !== meta.schemaVersion) {
      return {
        kind: 'pack_mismatch',
        rawJson: rawDraft,
        parsedScenario: parsed.scenario,
        originalPackHash: parsed.originalPackHash,
        originalSchemaVersion: parsed.scenario.schemaVersion,
      };
    }
    if (client) {
      const val = await client.validateScenario(parsed.scenario);
      if (!val.ok) {
        return {
          kind: 'invalid_schema',
          rawJson: rawDraft,
          parsedScenario: parsed.scenario,
          originalPackHash: parsed.originalPackHash,
          originalSchemaVersion: parsed.scenario.schemaVersion,
        };
      }
    }
    return {
      kind: 'valid',
      rawJson: rawDraft,
      scenario: parsed.scenario,
      originalPackHash: parsed.originalPackHash,
    };
  };

  const protectExistingLocalDraftForShare = async (
    incomingShare: CombatScenario,
    meta: PackReadyMeta,
    preInspected?: InspectedLocalDraft,
  ): Promise<void> => {
    // Already holding a read-only lock on an original local draft — never weaken it.
    if (staleDraftState.value !== null) return;
    const inspected = preInspected ?? (await inspectLocalStorageDraft(meta));
    if (inspected.kind === 'empty') return;
    if (inspected.kind === 'invalid_schema' || inspected.kind === 'pack_mismatch') {
      staleDraftState.value = {
        rawJson: inspected.rawJson,
        parsedScenario: inspected.parsedScenario,
        originalPackHash: inspected.originalPackHash,
        originalSchemaVersion: inspected.originalSchemaVersion,
        reason: inspected.kind,
        bannerVisible: true,
        openedFromShare: true,
      };
      return;
    }
    if (
      JSON.stringify(sanitizeScenarioForPublicShare(inspected.scenario)) !==
      JSON.stringify(sanitizeScenarioForPublicShare(incomingShare))
    ) {
      staleDraftState.value = {
        rawJson: inspected.rawJson,
        parsedScenario: inspected.scenario,
        originalPackHash: inspected.originalPackHash,
        originalSchemaVersion: inspected.scenario.schemaVersion,
        reason: 'share_conflict',
        bannerVisible: true,
        openedFromShare: true,
      };
    }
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

  const presetJsonIndexCache = new Map<string, Map<string, string>>();

  const detectMatchingPresetId = (sc: CombatScenario, meta: PackReadyMeta): string => {
    const cacheKey = `${meta.packHash}|${sc.clockMode}|${sc.fps}`;
    let byJson = presetJsonIndexCache.get(cacheKey);
    if (!byJson) {
      byJson = new Map<string, string>();
      for (const p of COMBAT_PRESET_LIST) {
        const candidate = sanitizeScenarioForPublicShare(
          buildPresetScenario(p.id, meta, {
            clockMode: sc.clockMode,
            fps: sc.fps,
          }),
        );
        byJson.set(JSON.stringify(candidate), p.id);
      }
      presetJsonIndexCache.set(cacheKey, byJson);
    }
    return byJson.get(JSON.stringify(sanitizeScenarioForPublicShare(sc))) ?? '__custom__';
  };

  const syncPresetMetadata = (sc: CombatScenario, clearBaseIfUnmatched = false) => {
    const meta = packReady.value;
    if (!meta) return;
    const matched = detectMatchingPresetId(sc, meta);
    activePresetId.value = matched;
    if (matched !== '__custom__') {
      basePresetId.value = matched;
    } else if (clearBaseIfUnmatched) {
      basePresetId.value = null;
    }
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
      compareLabel = strings.value.abComparePinnedLabel;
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
    syncPresetMetadata(next);
    clearShareHashFromUrl();
    persistDraft(next);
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
    syncPresetMetadata(prev);
    clearShareHashFromUrl();
    persistDraft(prev);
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
    syncPresetMetadata(next);
    clearShareHashFromUrl();
    persistDraft(next);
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
    basePresetId.value = presetId;
    rawBackupJson.value = null;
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
    clearShareHashFromUrl();
    persistDraft(next);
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
    const clamped: McPrecisionLevel = n === 5000 ? 5000 : 1000;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MC_ITER_STORAGE_KEY, String(clamped));
      }
    } catch {
      // Ignore storage errors in private mode
    }
    if (mcIterations.value === clamped) return;
    mcIterations.value = clamped;
    if (scenario.value && scenario.value.rngMode === RNG_MODE.MonteCarlo1000) {
      void runActiveScenario(scenario.value);
    }
  };

  const cancelMonteCarlo = () => {
    if (!client) return;
    client.cancelActiveJobs();
    mcProgress.value = null;
  };

  const cancelCompaction = () => {
    const ac = compactionAbortController;
    const taskId = activeCompactionTaskId;
    if (ac || compacting.value) {
      const clickedAtMs = performance.now();
      client?.recordCancelClicked?.('compaction', taskId, clickedAtMs);
      activeCompactionTaskId += 1;
      compactionAbortController = null;
      compacting.value = false;
      ac?.abort();
      showToast('info', strings.value.optCancelledToast);
      syncPoolDiagGlobal();
    }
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
    const startedAtMs = performance.now();
    const myTaskId = ++compactionTaskSeq;
    activeCompactionTaskId = myTaskId;
    const ac = new AbortController();
    compactionAbortController = ac;
    compacting.value = true;
    client.recordNextTaskStarted?.('compaction', startedAtMs);
    syncPoolDiagGlobal();
    try {
      const res = await client.runCompaction(sc, {
        mode,
        compactIdleSwitches: compactIdleSwitches.value,
        signal: ac.signal,
        taskId: myTaskId,
      });
      syncPoolDiagGlobal();
      if (
        myTaskId !== activeCompactionTaskId ||
        ac.signal.aborted ||
        res.cancelled ||
        revision !== scenarioRevision.value
      ) {
        if (myTaskId !== activeCompactionTaskId && !res.cancelled) {
          client.recordLateDrop?.('compaction', myTaskId);
        }
        return null;
      }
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
      syncPoolDiagGlobal();
      if (myTaskId !== activeCompactionTaskId || ac.signal.aborted) return null;
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      syncPoolDiagGlobal();
      if (myTaskId === activeCompactionTaskId) {
        compacting.value = false;
        if (compactionAbortController === ac) compactionAbortController = null;
      }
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
    cancelCompaction();
    cancelOptimizer();
    cancelMacroSearch();
    compactionResult.value = null;
    optimizerResult.value = null;
    optimizerBaseScenario.value = null;
    optimizerMcEntries.value = [];
    optimizerProgress.value = null;
    optimizerMcProgress.value = null;
    macroSearchResult.value = null;
    loadoutRankResult.value = null;
    catalystOptResult.value = null;
    offensiveAssistComparison.value = null;
    previewScenario.value = null;
    previewLabel.value = null;
    if (abMode.value === 'preview') abMode.value = 'off';
  }

  function isCurrentCandidate(candidate: CombatScenario): boolean {
    if (macroSearchResult.value?.drafts?.some(d => d.candidate.scenario === candidate)) return false;
    if (candidate === compactionResult.value?.scenario) return true;
    if (macroSearchResult.value?.candidates.some((c) => c.scenario === candidate)) return true;
    if (rosterSolverResult.value?.singleTeams.some((t) => t.scenario === candidate)) return true;
    if (
      rosterSolverResult.value?.dualTeams.some(
        (p) => p.teamA.scenario === candidate || p.teamB.scenario === candidate,
      )
    ) {
      return true;
    }
    if (loadoutRankResult.value) {
      if (loadoutRankResult.value.combinedBest?.scenario === candidate) return true;
      for (const list of Object.values(loadoutRankResult.value.byCategory)) {
        if (list.some((e) => e.scenario === candidate)) return true;
      }
    }
    if (catalystOptResult.value) {
      if (catalystOptResult.value.best.scenario === candidate) return true;
      if (catalystOptResult.value.topK.some((c) => c.scenario === candidate)) return true;
    }
    if (offensiveAssistComparison.value?.assistScenario === candidate) return true;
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
    const draft = macroSearchResult.value?.drafts?.some(d => d.candidate.scenario === candidateScenario);
    if (!cur || (!draft && !isCurrentCandidate(candidateScenario))) return;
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
    // Atomic single-step Undo snapshot applying full candidate state (roster, gear, stage, rotation)
    const next: CombatScenario = {
      ...prev,
      ...candidateScenario,
      roster: candidateScenario.roster.map((m) => ({ ...m })),
      enemy: { ...candidateScenario.enemy },
      ...(candidateScenario.extraTargets
        ? { extraTargets: candidateScenario.extraTargets.map((et) => ({ ...et })) }
        : { extraTargets: undefined }),
      ...(candidateScenario.environment
        ? { environment: { ...candidateScenario.environment } }
        : { environment: undefined }),
      ...(candidateScenario.reactor
        ? {
            reactor: {
              ...candidateScenario.reactor,
              equippedByCharacter: Object.fromEntries(
                Object.entries(candidateScenario.reactor.equippedByCharacter).map(([k, v]) => [k, [...v]]),
              ),
            },
          }
        : { reactor: undefined }),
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
    syncPresetMetadata(next);
    selectedCommandId.value = next.commands[next.commands.length - 1]?.id ?? null;
    clearShareHashFromUrl();
    persistDraft(next);
    showToast('info', strings.value.optAppliedToast);
    void runActiveScenario(next);
  };

  const applySolvedTeamScenario = (
    team: SolvedTeamEntry,
    box: PlayerBoxData,
    catalog: CombatSimEntityCatalog,
    requireFullEquipment = false,
  ): boolean => {
    if (!scenario.value || !isCurrentCandidate(team.scenario)) return false;
    const isKill = team.scenario.rotationMode === ROTATION_MODE.Kill;
    const result = rosterSolverResult.value;
    if (!result || requireFullEquipment !== (result.equipmentPolicy === 'require_full') ||
        !team.isLegal || (isKill ? !team.killed : !team.cycleSustainable)) {
      showToast('error', strings.value.solverPreApplyBlocked);
      return false;
    }
    const lCat = loadoutCatalogFromEntityCatalog(catalog, locale.value);
    const cCat = catalystCatalogFromEntityCatalog(catalog, locale.value);
    const compatibleMotivesByChar: Record<string, readonly number[]> = {};
    for (const ch of catalog.characters) {
      compatibleMotivesByChar[ch.characterId] = ch.motives.map((m) => m.motiveId);
    }
    const pair = result.dualTeams.find(p => p.teamA === team || p.teamB === team);
    if (result.mode === 'abyss_dual_team' && !pair) return false;
    const val = validateTeamsAgainstBoxInventory(
      pair ? [pair.teamA, pair.teamB] : [team],
      box,
      { loadoutCatalog: lCat, catalystCatalog: cCat, compatibleMotivesByChar },
      { requireFullEquipment },
    );
    if (!val.ok) {
      showToast('error', strings.value.solverPreApplyBlocked);
      return false;
    }
    applyOptimizerScenario(team.scenario);
    return true;
  };

  const copyShareLink = async () => {
    const sc = scenario.value;
    if (!sc || typeof window === 'undefined') return;
    try {
      const sanitized = sanitizeScenarioForPublicShare(sc);
      const hash = await encodeScenarioToShareHash(sanitized);
      const safeSearch = buildSafeShareSearch();
      const url = `${window.location.origin}${window.location.pathname}${safeSearch}${hash}`;
      window.history.replaceState(null, '', `${window.location.pathname}${safeSearch}${hash}`);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      showToast('info', strings.value.shareCopied);
    } catch {
      showToast('warn', strings.value.shareTooLarge);
    }
  };

  const exportScenarioJson = (): string => {
    if (!scenario.value) return '{}';
    return JSON.stringify(sanitizeScenarioForPublicShare(scenario.value), null, 2);
  };

  const exportRawBackupJson = (): string | null => {
    if (rawBackupJson.value) return rawBackupJson.value;
    return scenario.value ? JSON.stringify(scenario.value, null, 2) : null;
  };

  const getShareUserLabels = (): readonly string[] => {
    const sc = scenario.value;
    if (!sc) return [];
    const labels: string[] = [];
    for (const et of sc.extraTargets ?? []) {
      if (et.label && et.label.trim()) labels.push(et.label.trim());
    }
    return labels;
  };

  /**
   * Shared validate-then-commit pipeline for JSON import, URL share hash, local draft restore,
   * and pack-version upgrade (B06/B07). Loads required shards & executes full semantic validation
   * BEFORE modifying scenario, undo history, preset selection, or localStorage draft.
   */
  const validateAndCommitExternalScenario = async (
    candidate: CombatScenario,
    opts: {
      readonly recordHistory: boolean;
      readonly releaseStaleDraftLock?: boolean;
      readonly clearUrlHash?: boolean;
      readonly rawSourceJson?: string | null;
      readonly errorTemplate?: string;
    },
  ): Promise<boolean> => {
    const meta = packReady.value;
    if (!client || !meta) return false;
    const cleanCandidate = sanitizeScenarioForPublicShare(candidate);
    try {
      const report = await client.validateScenario(cleanCandidate);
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
    rawBackupJson.value = opts.rawSourceJson ?? null;
    syncPresetMetadata(cleanCandidate, true);
    invalidateAxis();
    scenario.value = cleanCandidate;
    selectedCommandId.value = cleanCandidate.commands[0]?.id ?? null;
    selectedEventSeq.value = null;
    eventDetail.value = null;
    if (opts.clearUrlHash !== false) {
      clearShareHashFromUrl();
    }
    persistDraft(cleanCandidate);
    await runActiveScenario(cleanCandidate);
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
      packMismatchFromShare = false;
      rawBackupJson.value = raw;
      packMismatchScenario.value = res.scenario;
      return true;
    }
    return validateAndCommitExternalScenario(res.scenario, {
      recordHistory: true,
      clearUrlHash: true,
      rawSourceJson: raw,
    });
  };

  const importShareCodeOrHash = async (raw: string): Promise<boolean> => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    const meta = packReady.value;
    if (!meta) return false;
    // Allow pasting a full URL containing `#s=...`, raw `#s=...`, `SP1-...`, or JSON
    if (trimmed.startsWith('{')) {
      return importScenarioJson(trimmed);
    }
    const hashIdx = trimmed.indexOf('#s=');
    const decoded =
      hashIdx >= 0
        ? await decodeScenarioFromShareHash(trimmed.slice(hashIdx), meta.packHash)
        : trimmed.startsWith('s=')
          ? await decodeScenarioFromShareHash(`#${trimmed}`, meta.packHash)
          : await decodeScenarioFromShareCode(trimmed, meta.packHash);
    if (!decoded.ok) {
      const detail = formatValidationDetail(decoded.issues, decoded.message);
      showToast('error', strings.value.importValidationFailedFmt.replace('{detail}', detail));
      return false;
    }
    if (decoded.packHashMismatch || decoded.scenario.schemaVersion !== meta.schemaVersion) {
      packMismatchFromShare = false;
      packMismatchScenario.value = decoded.scenario;
      return true;
    }
    return validateAndCommitExternalScenario(decoded.scenario, {
      recordHistory: true,
      clearUrlHash: true,
    });
  };

  const evaluateScenariosBatch = async (
    scenarios: readonly CombatScenario[],
  ): Promise<readonly CandidateEvalMetric[]> => {
    if (!client || !packReady.value || scenarios.length === 0) return [];
    const out = await client.evaluateCandidateBatch(scenarios);
    return out.cancelled ? [] : out.results;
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
    if (packMismatchFromShare) {
      await protectExistingLocalDraftForShare(upgraded, meta);
    }
    const ok = await validateAndCommitExternalScenario(upgraded, { recordHistory: true });
    if (ok) {
      packMismatchScenario.value = null;
      packMismatchFromShare = false;
    }
    return ok;
  };

  const dismissPackMismatch = () => {
    packMismatchScenario.value = null;
    packMismatchFromShare = false;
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
    const ok = await validateAndCommitExternalScenario(upgraded, {
      recordHistory: true,
      releaseStaleDraftLock: true,
      errorTemplate: strings.value.staleDraftUpgradeFailedFmt,
    });
    if (ok) {
      clearShareHashFromUrl();
    }
    return ok;
  };

  const restoreProtectedDraft = async (): Promise<boolean> => {
    const cur = staleDraftState.value;
    const meta = packReady.value;
    if (!cur || !cur.parsedScenario || !meta) return false;
    if (cur.reason === 'pack_mismatch') {
      return confirmStaleDraftUpgrade();
    }
    const ok = await validateAndCommitExternalScenario(cur.parsedScenario, {
      recordHistory: true,
      releaseStaleDraftLock: true,
      errorTemplate: strings.value.staleDraftUpgradeFailedFmt,
    });
    if (ok) {
      clearShareHashFromUrl();
      showToast('info', strings.value.draftRestoredToast);
    }
    return ok;
  };

  const overwriteProtectedDraftWithCurrent = () => {
    const curSc = scenario.value;
    if (!curSc || staleDraftState.value === null) return;
    staleDraftState.value = null;
    persistDraft(curSc);
    showToast('info', strings.value.shareDraftOverwrittenToast);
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
        void decodeScenarioFromShareHash(window.location.hash, meta.packHash).then(async (decoded) => {
          if (!decoded.ok) {
            const detail = formatValidationDetail(decoded.issues, decoded.message);
            showToast('warn', strings.value.importValidationFailedFmt.replace('{detail}', detail));
            return;
          }
          if (decoded.packHashMismatch || decoded.scenario.schemaVersion !== meta.schemaVersion) {
            packMismatchFromShare = true;
            packMismatchScenario.value = decoded.scenario;
            return;
          }
          // A03: Protect any existing local draft before loading an external share link in-tab.
          await protectExistingLocalDraftForShare(decoded.scenario, meta);
          await validateAndCommitExternalScenario(decoded.scenario, {
            recordHistory: true,
            clearUrlHash: false,
          });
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
          syncPoolDiagGlobal();
        };
        client = storeOptions?.poolClientFactory
          ? storeOptions.poolClientFactory(onStatusChange)
          : new CombatWorkerPoolClient({
              onStatusChange,
              onDiagnosticsChange: () => syncPoolDiagGlobal(),
            });
        poolStatus.value = client.getPoolStatus();
        syncPoolDiagGlobal();
      }
      const meta = await client.initPack(urls, catalog.packHash);
      packReady.value = meta;
      loadingPack.value = false;

      // A03: Separate "which scenario to display" from "whether localStorage slot is writable".
      // Always inspect localStorage BEFORE accepting a share link so stale, corrupt, or
      // same-version differing local drafts can never be bypassed or overwritten silently.
      const inspectedLocalDraft = await inspectLocalStorageDraft(meta);

      // Priority 1: URL Hash `#s=...` (validate shards + semantics before displaying)
      let initialScenario: CombatScenario | null = null;
      let openedFromShare = false;
      if (typeof window !== 'undefined' && window.location.hash.includes('s=')) {
        const decoded = await decodeScenarioFromShareHash(window.location.hash, meta.packHash);
        if (decoded.ok) {
          if (decoded.packHashMismatch || decoded.scenario.schemaVersion !== meta.schemaVersion) {
            packMismatchFromShare = true;
            packMismatchScenario.value = decoded.scenario;
          } else {
            const val = await client.validateScenario(decoded.scenario);
            if (val.ok) {
              initialScenario = sanitizeScenarioForPublicShare(decoded.scenario);
              openedFromShare = true;
              syncPresetMetadata(initialScenario, true);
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

      // Priority 1.5: Phase D4 Inbound Wiki Deep-Link URL Params (`?char=`, `?enemy=`, `?reactor=`, `?tab=`, `#macros`)
      // Note: `#s=...` share hash strictly takes precedence over query params!
      const deepLink =
        !openedFromShare && typeof window !== 'undefined'
          ? parseCombatDeepLinkUrl(window.location.search, window.location.hash)
          : null;

      if (deepLink && (deepLink.charId || deepLink.enemyId || deepLink.reactorSpec)) {
        const baseForDeepLink = buildPresetScenario('munin-na1-na2-f22', meta);
        const validChars = new Set(meta.charIds);
        const validEnemies = new Set(meta.enemyIds);
        const hydrated = sanitizeScenarioForPublicShare(
          applyDeepLinkToScenario(baseForDeepLink, deepLink, validChars, validEnemies),
        );
        const val = await client.validateScenario(hydrated);
        if (val.ok) {
          initialScenario = hydrated;
          openedFromShare = true; // protects any existing localStorage draft from silent overwrite!
          syncPresetMetadata(initialScenario, true);
        }
      }
      if (deepLink?.tab) {
        activeView.value = deepLink.tab;
      }

      // Priority 2: LocalStorage draft inspection & read-only protection lock
      if (openedFromShare && initialScenario) {
        await protectExistingLocalDraftForShare(initialScenario, meta, inspectedLocalDraft);
      } else if (inspectedLocalDraft.kind === 'invalid_schema' || inspectedLocalDraft.kind === 'pack_mismatch') {
        staleDraftState.value = {
          rawJson: inspectedLocalDraft.rawJson,
          parsedScenario: inspectedLocalDraft.parsedScenario,
          originalPackHash: inspectedLocalDraft.originalPackHash,
          originalSchemaVersion: inspectedLocalDraft.originalSchemaVersion,
          reason: inspectedLocalDraft.kind,
          bannerVisible: true,
          openedFromShare: false,
        };
      } else if (inspectedLocalDraft.kind === 'valid') {
        initialScenario = sanitizeScenarioForPublicShare(inspectedLocalDraft.scenario);
        syncPresetMetadata(initialScenario, true);
        showToast('info', strings.value.draftRestoredToast);
      }

      // Priority 3: Canonical default preset (`munin-na1-na2-f22`)
      if (!initialScenario) {
        activePresetId.value = 'munin-na1-na2-f22';
        basePresetId.value = 'munin-na1-na2-f22';
        initialScenario = buildPresetScenario('munin-na1-na2-f22', meta);
      }

      invalidateAxis();
      scenario.value = initialScenario;
      selectedCommandId.value =
        initialScenario.commands[1]?.id ?? initialScenario.commands[0]?.id ?? null;
      await runActiveScenario(initialScenario);

      if (deepLink?.charId && deepLink.tab === 'ranking' && deepLink.anchor === 'macros') {
        void fetchCharacterMacros(deepLink.charId);
      }
    } catch (err) {
      loadingPack.value = false;
      loadError.value = err instanceof Error ? err.message : String(err);
    }
  };

  const applyStagePreset = (stage: SimStagePresetOption) => {
    updateScenario((prev) => applyStagePresetToScenario(prev, stage, { lockOneHp: false }), true);
  };

  const setActiveView = (view: WorkbenchViewId) => {
    activeView.value = view;
  };

  const reorderRoster = (fromIdx: number, toIdx: number) => {
    const sc = scenario.value;
    if (!sc) return;
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= sc.roster.length || toIdx >= sc.roster.length || fromIdx === toIdx) {
      return;
    }
    updateScenario((prev) => {
      const nextRoster = [...prev.roster];
      const [moved] = nextRoster.splice(fromIdx, 1);
      if (!moved) return prev;
      nextRoster.splice(toIdx, 0, moved);
      return { ...prev, roster: nextRoster };
    }, true);
  };

  const probeLegalActions = async (
    worldMs: number,
    characterId: string,
  ): Promise<ActionProbeResult | null> => {
    const sc = scenario.value;
    if (!client || !sc) return null;
    try {
      return await client.probeLegalActionsAtMs(sc, worldMs, characterId);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    }
  };

  const openCommandDetail = async (
    commandId: string | null,
    query?: CommandDetailQueryOptions,
  ): Promise<void> => {
    if (!commandId || !client || !runResult.value) {
      commandDetail.value = null;
      return;
    }
    const targetRunId = runResult.value.runId;
    const effectiveQuery: CommandDetailQueryOptions = query ?? {
      hitPage: 1,
      hitPageSize: 16,
      resourcePage: 1,
      resourcePageSize: 16,
    };
    commandDetailLoading.value = true;
    try {
      let det = await client.getCommandDetail(targetRunId, commandId, effectiveQuery);
      const latestRunId = runResult.value?.runId;
      if (latestRunId !== undefined && latestRunId !== targetRunId) {
        det = await client.getCommandDetail(latestRunId, commandId, effectiveQuery);
      }
      commandDetail.value = det;
    } catch {
      commandDetail.value = null;
    } finally {
      commandDetailLoading.value = false;
    }
  };

  const insertProbedAction = (
    probe: ActionProbeResult,
    option: ProbedActionOption,
    opts?: { readonly chainSwitch?: boolean },
  ): string | null => {
    const sc = scenario.value;
    if (!sc) return null;
    const newId = `cmd_${Date.now().toString(36).slice(-4)}_${sc.commands.length + 1}`;
    const shouldSwitch = Boolean(opts?.chainSwitch || option.requiresSwitch || probe.needsSwitch);
    const switchMs = Math.max(0, Math.min(sc.durationMs, Math.round(probe.suggestedSwitchMs)));
    const newCmd: ScenarioCommand = {
      id: newId,
      characterId: probe.targetCharacterId,
      skillId: option.skillId,
      anchor: shouldSwitch
        ? { type: 'world', timeMs: switchMs }
        : option.recommendedAnchor,
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    };

    updateScenario((prev) => {
      let nextSwitches = prev.switchCommands ? [...prev.switchCommands] : [];
      if (shouldSwitch) {
        const hasNearby = nextSwitches.some(
          (sw) =>
            sw.toCharacterId === probe.targetCharacterId &&
            Math.abs(sw.timeMs - switchMs) <= 20,
        );
        if (!hasNearby) {
          nextSwitches.push({
            timeMs: switchMs,
            toCharacterId: probe.targetCharacterId,
          });
          nextSwitches.sort((a, b) => a.timeMs - b.timeMs);
        }
      }
      const nextRoster =
        option.isChainSkill || opts?.chainSwitch
          ? prev.roster.map((m) => {
              if (m.characterId !== probe.targetCharacterId) return m;
              const tags = m.initialTags ?? [];
              if (tags.includes(1000)) return m;
              return { ...m, initialTags: [...tags, 1000] };
            })
          : prev.roster;
      return {
        ...prev,
        roster: nextRoster,
        commands: [...prev.commands, newCmd],
        ...(nextSwitches.length > 0 ? { switchCommands: nextSwitches } : {}),
      };
    }, true);
    selectedCommandId.value = newId;
    selectedCommandIds.value = [newId];
    return newId;
  };

  const deleteCommands = (
    cmdIds: readonly string[],
    cleanPairedSwitches = true,
  ): void => {
    if (cmdIds.length === 0) return;
    const idSet = new Set(cmdIds);
    updateScenario((prev) => {
      const removedCmds = prev.commands.filter((c) => idSet.has(c.id));
      const remaining = prev.commands.filter((c) => !idSet.has(c.id));
      const repaired = remaining.map((c) => {
        if (c.anchor.type === 'relative' && idSet.has(c.anchor.afterCmdId)) {
          const fallbackMs = Math.max(
            0,
            Math.round(runResult.value?.commandOutcomes[c.id]?.worldMs ?? 0),
          );
          return {
            ...c,
            anchor: { type: 'world' as const, timeMs: fallbackMs },
          };
        }
        return c;
      });

      let nextSwitches = prev.switchCommands;
      if (cleanPairedSwitches && prev.switchCommands && prev.switchCommands.length > 0) {
        // Remove switch commands closely paired (<= 20ms) with deleted world-anchored commands of same character
        // when no remaining command of that character starts near that switch.
        const filtered = prev.switchCommands.filter((sw) => {
          const matchedRemoved = removedCmds.some(
            (rc) =>
              rc.characterId === sw.toCharacterId &&
              rc.anchor.type === 'world' &&
              Math.abs(rc.anchor.timeMs - sw.timeMs) <= 20,
          );
          if (!matchedRemoved) return true;
          const stillUsed = repaired.some(
            (rem) =>
              rem.characterId === sw.toCharacterId &&
              rem.anchor.type === 'world' &&
              Math.abs(rem.anchor.timeMs - sw.timeMs) <= 50,
          );
          return stillUsed;
        });
        nextSwitches = filtered.length > 0 ? filtered : undefined;
      }

      return {
        ...prev,
        commands: repaired,
        switchCommands: nextSwitches,
      };
    }, true);
    if (selectedCommandId.value && idSet.has(selectedCommandId.value)) {
      selectedCommandId.value = null;
    }
    selectedCommandIds.value = selectedCommandIds.value.filter((id) => !idSet.has(id));
  };

  const cancelRankingOrCatalyst = () => {
    if (rankingAbortController) {
      rankingAbortController.abort();
      rankingAbortController = null;
    }
    client?.cancelActiveJobs();
  };

  const runLoadoutRanking = async (
    catalog: CombatSimEntityCatalog,
    characterId: string,
    opts?: LoadoutRankOptions,
  ): Promise<LoadoutRankingResult | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || loadoutRankRunning.value) return null;
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return null;
    }
    cancelRankingOrCatalyst();
    const ac = new AbortController();
    rankingAbortController = ac;
    loadoutRankRunning.value = true;
    loadoutRankProgress.value = { completed: 0, total: 1 };
    loadoutRankMcMap.value = {};
    try {
      const rankCat = loadoutCatalogFromEntityCatalog(catalog, locale.value);
      const res = await rankCharacterLoadouts(
        sc,
        rankCat,
        characterId,
        async (batchScenarios) => {
          if (ac.signal.aborted || !client) return [];
          const out = await client.evaluateCandidateBatch(batchScenarios, {
            onProgress: (p) => {
              loadoutRankProgress.value = { completed: p.completed, total: p.total };
            },
          });
          return out.cancelled ? [] : out.results;
        },
        {
          ...opts,
          signal: ac.signal,
          onProgress: (p) => {
            loadoutRankProgress.value = p;
          },
        },
      );
      if (!ac.signal.aborted) {
        loadoutRankResult.value = res;
      }
      return res;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      loadoutRankRunning.value = false;
      loadoutRankProgress.value = null;
      if (rankingAbortController === ac) rankingAbortController = null;
    }
  };

  const verifyLoadoutTop3Mc = async (
    entries: readonly LoadoutRankEntry[],
    iterations: 200 | 1000,
  ): Promise<void> => {
    if (!client || loadoutRankMcRunning.value || entries.length === 0) return;
    loadoutRankMcRunning.value = true;
    try {
      const nextMap: Record<string, MonteCarloSummary> = { ...loadoutRankMcMap.value };
      for (const entry of entries.slice(0, 3)) {
        const mcOut = await client.runParallelMonteCarlo(
          { ...entry.scenario, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
          iterations,
        );
        if (mcOut.cancelled) break;
        if (mcOut.summary) {
          nextMap[entry.id] = mcOut.summary;
          loadoutRankMcMap.value = { ...nextMap };
        }
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      loadoutRankMcRunning.value = false;
    }
  };

  const runCatalystOptimizer = async (
    catalog: CombatSimEntityCatalog,
    opts?: CatalystOptimizerOptions,
  ): Promise<CatalystOptimizationResult | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || catalystOptRunning.value) return null;
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return null;
    }
    cancelRankingOrCatalyst();
    const ac = new AbortController();
    rankingAbortController = ac;
    catalystOptRunning.value = true;
    try {
      const catCatalog = catalystCatalogFromEntityCatalog(catalog, locale.value);
      const res = await optimizeTeamCatalysts(
        sc,
        catCatalog,
        async (batchScenarios) => {
          if (ac.signal.aborted || !client) return [];
          const out = await client.evaluateCandidateBatch(batchScenarios);
          return out.cancelled ? [] : out.results;
        },
        {
          ...opts,
          signal: ac.signal,
        },
      );
      if (!ac.signal.aborted) {
        catalystOptResult.value = res;
      }
      return res;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      catalystOptRunning.value = false;
      if (rankingAbortController === ac) rankingAbortController = null;
    }
  };

  const toggleOffensiveAssist = (enabled: boolean) => {
    updateScenario((prev) => ({
      ...prev,
      offensiveAssist: enabled ? true : undefined,
    }));
  };

  const fetchCharacterMacros = async (characterId: string): Promise<void> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !characterId) return;
    charMacrosLoading.value = true;
    charMacrosCharId.value = characterId;
    try {
      const loadout = sc?.roster.find((r) => r.characterId === characterId);
      const res = await client.getCharacterMacros(characterId, {
        loadout,
        offensiveAssist: Boolean(sc?.offensiveAssist),
        scenarioForAudit: sc ?? undefined,
      });
      if (charMacrosCharId.value === characterId) {
        charMacrosEntries.value = res.entries;
        if (res.offensiveAssistAudit) {
          offensiveAssistAudit.value = res.offensiveAssistAudit;
        }
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      if (charMacrosCharId.value === characterId) {
        charMacrosLoading.value = false;
      }
    }
  };

  const compareWithOffensiveAssist = async (): Promise<OffensiveAssistComparison | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || offensiveAssistComparing.value) return null;
    offensiveAssistComparing.value = true;
    try {
      const cmp = await client.compareOffensiveAssist(sc);
      offensiveAssistComparison.value = cmp;
      offensiveAssistAudit.value = cmp.manualAudit;
      return cmp;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      offensiveAssistComparing.value = false;
    }
  };

  const cancelMacroSearch = () => {
    const ac = macroSearchAbortController;
    const taskId = activeMacroSearchTaskId;
    if (ac || macroSearchRunning.value) {
      const clickedAtMs = performance.now();
      client?.recordCancelClicked?.('macro_search', taskId, clickedAtMs);
      activeMacroSearchTaskId += 1;
      macroSearchAbortController = null;
      macroSearchRunning.value = false;
      macroSearchProgress.value = null;
      ac?.abort();
      showToast('info', strings.value.optCancelledToast);
      syncPoolDiagGlobal();
    }
  };

  const runMacroSearch = async (
    catalog: CombatSimEntityCatalog,
    opts?: Omit<MacroSearchOptions, 'forwardChains' | 'loadoutCatalog' | 'signal' | 'onProgress'>,
  ): Promise<MacroSearchResult | null> => {
    const sc = scenario.value;
    if (!client || !packReady.value || !sc || macroSearchRunning.value) return null;
    if (!scenarioValid.value) {
      showToast('error', strings.value.invalidScenarioOptDisabled);
      return null;
    }
    const startedAtMs = performance.now();
    const myTaskId = ++macroSearchTaskSeq;
    activeMacroSearchTaskId = myTaskId;
    const ac = new AbortController();
    macroSearchAbortController = ac;
    if (macroSearchResult.value) clearOptimizerPreview();
    macroSearchResult.value = null;
    macroSearchRunning.value = true;
    macroSearchProgress.value = null;
    client.recordNextTaskStarted?.('macro_search', startedAtMs);
    syncPoolDiagGlobal();
    try {
      const rankCat = loadoutCatalogFromEntityCatalog(catalog, locale.value);
      const res = await client.runMacroSearch(sc, {
        ...opts,
        loadoutCatalog: rankCat,
        signal: ac.signal,
        taskId: myTaskId,
        onProgress: (prog) => {
          if (myTaskId !== activeMacroSearchTaskId || ac.signal.aborted) {
            client?.recordLateDrop?.('macro_search', myTaskId);
            return;
          }
          macroSearchProgress.value = prog;
        },
      });
      syncPoolDiagGlobal();
      if (myTaskId !== activeMacroSearchTaskId || ac.signal.aborted || res.cancelled) {
        if (myTaskId !== activeMacroSearchTaskId && !res.cancelled) {
          client.recordLateDrop?.('macro_search', myTaskId);
        }
        return res;
      }
      macroSearchResult.value = res;
      return res;
    } catch (err) {
      syncPoolDiagGlobal();
      if (myTaskId !== activeMacroSearchTaskId || ac.signal.aborted) return null;
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      syncPoolDiagGlobal();
      if (myTaskId === activeMacroSearchTaskId) {
        macroSearchRunning.value = false;
        macroSearchProgress.value = null;
        if (macroSearchAbortController === ac) macroSearchAbortController = null;
      }
    }
  };

  const cancelRosterSolver = () => {
    const ac = rosterSolverAbortController;
    const taskId = activeRosterSolverTaskId;
    if (ac || rosterSolverRunning.value) {
      const clickedAtMs = performance.now();
      client?.recordCancelClicked?.('roster_solver', taskId, clickedAtMs);
      activeRosterSolverTaskId += 1;
      rosterSolverAbortController = null;
      rosterSolverRunning.value = false;
      rosterSolverProgress.value = null;
      ac?.abort();
      showToast('info', strings.value.optCancelledToast);
      syncPoolDiagGlobal();
    }
  };

  const runRosterSolver = async (
    catalog: CombatSimEntityCatalog,
    opts: Omit<
      RosterSolverOptions,
      'forwardChains' | 'loadoutCatalog' | 'catalystCatalog' | 'signal' | 'onProgress'
    >,
  ): Promise<RosterSolverResult | null> => {
    if (!client || !packReady.value || rosterSolverRunning.value) return null;
    const startedAtMs = performance.now();
    const myTaskId = ++rosterSolverTaskSeq;
    activeRosterSolverTaskId = myTaskId;
    const ac = new AbortController();
    rosterSolverAbortController = ac;
    rosterSolverRunning.value = true;
    rosterSolverResult.value = null;
    rosterSolverProgress.value = null;
    client.recordNextTaskStarted?.('roster_solver', startedAtMs);
    syncPoolDiagGlobal();
    try {
      const lCat = loadoutCatalogFromEntityCatalog(catalog, locale.value);
      const cCat = catalystCatalogFromEntityCatalog(catalog, locale.value);
      const res = await client.runRosterSolver({
        ...opts,
        loadoutCatalog: lCat,
        catalystCatalog: cCat,
        signal: ac.signal,
        taskId: myTaskId,
        onProgress: (prog) => {
          if (myTaskId !== activeRosterSolverTaskId || ac.signal.aborted) {
            client?.recordLateDrop?.('roster_solver', myTaskId);
            return;
          }
          rosterSolverProgress.value = prog;
        },
      });
      syncPoolDiagGlobal();
      if (myTaskId !== activeRosterSolverTaskId || ac.signal.aborted || res.cancelled) {
        if (myTaskId !== activeRosterSolverTaskId && !res.cancelled) {
          client.recordLateDrop?.('roster_solver', myTaskId);
        }
        return res;
      }
      rosterSolverResult.value = res;
      return res;
    } catch (err) {
      syncPoolDiagGlobal();
      if (myTaskId !== activeRosterSolverTaskId || ac.signal.aborted) return null;
      showToast('error', err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      syncPoolDiagGlobal();
      if (myTaskId === activeRosterSolverTaskId) {
        rosterSolverRunning.value = false;
        rosterSolverProgress.value = null;
        if (rosterSolverAbortController === ac) rosterSolverAbortController = null;
      }
    }
  };

  const getSearchDiagnostics = (kind?: PoolSearchKind): PoolSearchDiagnostics | null =>
    typeof client?.getLastSearchDiagnostics === 'function'
      ? client.getLastSearchDiagnostics(kind)
      : null;

  const dispose = () => {
    cancelCompaction();
    cancelRankingOrCatalyst();
    cancelMacroSearch();
    cancelRosterSolver();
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
    basePresetId,
    isPresetModified,
    rawBackupJson,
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
    selectedCommandIds,
    activeView,
    cursorWorldMs,
    cursorPinned,
    showSwitchMarkers,
    commandDetail,
    commandDetailLoading,
    loadoutRankRunning,
    loadoutRankProgress,
    loadoutRankResult,
    loadoutRankMcRunning,
    loadoutRankMcMap,
    catalystOptRunning,
    catalystOptResult,
    charMacrosLoading,
    charMacrosCharId,
    charMacrosEntries,
    offensiveAssistAudit,
    offensiveAssistComparing,
    offensiveAssistComparison,
    macroSearchRunning,
    macroSearchProgress,
    macroSearchResult,
    rosterSolverRunning,
    rosterSolverProgress,
    rosterSolverResult,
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
    applyStagePreset,
    updateScenario,
    commitHistorySnapshot,
    undo,
    redo,
    setAbMode,
    setMcIterations,
    cancelMonteCarlo,
    runOneClickCompaction,
    cancelCompaction,
    dismissCompactionResult,
    refreshOptimizerPalette,
    runBeamSearch,
    cancelOptimizer,
    runTopKMonteCarloVerify,
    previewOptimizerCandidate,
    clearOptimizerPreview,
    applyOptimizerScenario,
    applySolvedTeamScenario,
    selectEvent,
    copyShareLink,
    exportScenarioJson,
    exportRawBackupJson,
    getShareUserLabels,
    importScenarioJson,
    importShareCodeOrHash,
    evaluateScenariosBatch,
    confirmPackMismatchUpgrade,
    dismissPackMismatch,
    keepStaleDraft,
    reopenStaleDraftBanner,
    exportStaleDraftRaw,
    confirmStaleDraftUpgrade,
    restoreProtectedDraft,
    overwriteProtectedDraftWithCurrent,
    nudgeSelectedCommand,
    setActiveView,
    reorderRoster,
    probeLegalActions,
    openCommandDetail,
    insertProbedAction,
    deleteCommands,
    runLoadoutRanking,
    verifyLoadoutTop3Mc,
    runCatalystOptimizer,
    cancelRankingOrCatalyst,
    toggleOffensiveAssist,
    fetchCharacterMacros,
    compareWithOffensiveAssist,
    runMacroSearch,
    cancelMacroSearch,
    runRosterSolver,
    cancelRosterSolver,
    getSearchDiagnostics,
    dispose,
  };
}

export { CLOCK_MODE, CONTACT_POLICY, CRIT_POLICY, RNG_MODE };
