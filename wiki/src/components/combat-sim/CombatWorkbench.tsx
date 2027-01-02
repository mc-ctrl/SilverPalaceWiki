/**
 * Silver Palace Combat Simulator — Root Preact Island Workbench (P5)
 *
 * Strictly mounted via `client:only="preact"` on `/tools/combat-simulator/`
 * so all other Wiki routes remain 0 KB JS overhead.
 */

import type { ComponentType } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  COMBAT_PRESET_LIST,
  getCombatPresetsByCategory,
  type CombatShardUrlMap,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { isZhLocale } from './eventFormatters';
import { BuildExportModal } from './panels/BuildExportModal';
import { MechanicsNotesDialog } from './panels/MechanicsNotesDialog';
import { TimelineView } from './views/TimelineView';
import {
  createCombatWorkbenchStore,
  type CombatWorkbenchStore,
  type WorkbenchViewId,
} from './store';

type LazyViewComp = ComponentType<{
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly curatedRotationsUrl?: string;
}>;

export interface CombatWorkbenchProps {
  readonly shardUrls: CombatShardUrlMap;
  readonly catalog?: CombatSimEntityCatalog;
  readonly catalogUrl?: string;
  readonly curatedRotationsUrl?: string;
  readonly initialGameBuild?: string;
  readonly initialPackHash?: string;
}

export default function CombatWorkbench({
  shardUrls,
  catalog,
  catalogUrl,
  curatedRotationsUrl,
  initialGameBuild,
  initialPackHash,
}: CombatWorkbenchProps) {
  const store = useMemo(() => createCombatWorkbenchStore(), []);
  const initialNarrow = typeof window !== 'undefined' ? window.innerWidth <= 1180 : false;
  const [isNarrow, setIsNarrow] = useState(initialNarrow);
  const [drawerOpen, setDrawerOpen] = useState(!initialNarrow);
  const [noticeExpanded, setNoticeExpanded] = useState(!initialNarrow);
  const [loadedCatalog, setLoadedCatalog] = useState<CombatSimEntityCatalog | null>(
    catalog ?? null,
  );
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [catalogErr, setCatalogErr] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [lazyViews, setLazyViews] = useState<{
    build?: LazyViewComp;
    ranking?: LazyViewComp;
    warehouse?: LazyViewComp;
  }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedScrollYRef = useRef<number>(0);
  const wasNarrowRef = useRef<boolean>(initialNarrow);

  const activeView: WorkbenchViewId = store.activeView.value;

  useEffect(() => {
    if (activeView === 'build' && !lazyViews.build) {
      void import('./views/BuildView').then((mod) =>
        setLazyViews((prev) => ({ ...prev, build: mod.BuildView })),
      );
    } else if (activeView === 'ranking' && !lazyViews.ranking) {
      void import('./views/RankingOptimizerView').then((mod) =>
        setLazyViews((prev) => ({ ...prev, ranking: mod.RankingOptimizerView })),
      );
    } else if (activeView === 'warehouse' && !lazyViews.warehouse) {
      void import('./views/WarehousePlazaView').then((mod) =>
        setLazyViews((prev) => ({ ...prev, warehouse: mod.WarehousePlazaView })),
      );
    }
  }, [activeView, lazyViews.build, lazyViews.ranking, lazyViews.warehouse]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const nextNarrow = window.innerWidth <= 1180;
      setIsNarrow(nextNarrow);
      if (nextNarrow !== wasNarrowRef.current) {
        wasNarrowRef.current = nextNarrow;
        setDrawerOpen(!nextNarrow);
        setNoticeExpanded(!nextNarrow);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleToggleDrawer = (forceOpen?: boolean) => {
    const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !drawerOpen;
    if (isNarrow && typeof window !== 'undefined') {
      if (nextOpen && !drawerOpen) {
        savedScrollYRef.current = window.scrollY;
        setDrawerOpen(true);
        requestAnimationFrame(() => {
          document.querySelector('.csim-drawer')?.scrollIntoView({
            behavior: 'instant' as ScrollBehavior,
            block: 'nearest',
          });
        });
        return;
      } else if (!nextOpen && drawerOpen) {
        const restoreY = savedScrollYRef.current;
        setDrawerOpen(false);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.scrollTo({ top: restoreY, behavior: 'instant' as ScrollBehavior });
          });
        });
        return;
      }
    }
    setDrawerOpen(nextOpen);
  };

  const handleJumpToTimeline = () => {
    if (isNarrow && drawerOpen) {
      setDrawerOpen(false);
    }
    requestAnimationFrame(() => {
      document.getElementById('csim-timeline-anchor')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  useEffect(() => {
    let cancelled = false;
    setCatalogErr(null);

    const boot = async () => {
      try {
        let activeCatalog = catalog ?? null;
        if (!activeCatalog) {
          if (!catalogUrl) {
            throw new Error('Missing combat catalog URL');
          }
          const resp = await fetch(catalogUrl);
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status} loading combat catalog`);
          }
          activeCatalog = (await resp.json()) as CombatSimEntityCatalog;
        }
        if (cancelled) return;
        setLoadedCatalog(activeCatalog);
        await store.init(shardUrls, activeCatalog);
      } catch (err) {
        if (cancelled) return;
        setCatalogErr(err instanceof Error ? err.message : String(err));
      }
    };

    void boot();
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z') {
        const tag = (ev.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        ev.preventDefault();
        store.undo();
      } else if (
        (ev.ctrlKey || ev.metaKey) &&
        (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))
      ) {
        const tag = (ev.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        ev.preventDefault();
        store.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      store.dispose();
    };
  }, [store, shardUrls, catalog, catalogUrl, reloadNonce]);

  const s = store.strings.value;
  const locale = store.locale.value;
  const sc = store.scenario.value;
  const loading = store.loadingPack.value;
  const loadErr = store.loadError.value;
  const toast = store.toast.value;
  const mismatch = store.packMismatchScenario.value;
  const staleDraft = store.staleDraftState.value;
  const abMode = store.abMode.value;
  const previewSc = store.previewScenario.value;
  const runRes = store.runResult.value;
  const poolSt = store.poolStatus.value;
  const compRes = store.compactionResult.value;
  const compMode = store.compactionMode.value;

  const activePresetId = store.activePresetId.value;
  const basePresetId = store.basePresetId.value;
  const isPresetModified = store.isPresetModified.value;
  const rawBackup = store.rawBackupJson.value;
  const basePresetMeta = basePresetId
    ? COMBAT_PRESET_LIST.find((p) => p.id === basePresetId)
    : undefined;
  const activePresetDisplayName = (() => {
    if (activePresetId !== '__custom__') {
      const m = COMBAT_PRESET_LIST.find((p) => p.id === activePresetId);
      if (m) return isZhLocale(locale) ? m.labelZh : m.labelEn;
    }
    if (isPresetModified && basePresetMeta) {
      return s.presetModifiedLabelFmt.replace(
        '{name}',
        isZhLocale(locale) ? basePresetMeta.labelZh : basePresetMeta.labelEn,
      );
    }
    return s.presetCustomLabel;
  })();
  const quickOutcomeCounts = (() => {
    const outcomes = runRes?.status === 'ok' ? Object.values(runRes.commandOutcomes) : [];
    let ok = 0;
    let rej = 0;
    for (const o of outcomes) {
      if (o.status === 'accepted') ok += 1;
      else if (o.status === 'rejected' || o.status === 'skipped_parent_failed') rej += 1;
    }
    return { ok, rej };
  })();
  const exportFilename =
    activePresetId !== '__custom__'
      ? `sp-combat-${activePresetId}.json`
      : basePresetId
        ? `sp-combat-${basePresetId}-modified.json`
        : 'sp-combat-custom.json';
  const shareUserLabels = store.getShareUserLabels();

  const handleExportJson = () => {
    const json = store.exportScenarioJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportRawBackup = () => {
    const raw = store.exportRawBackupJson();
    if (!raw) return;
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sp-combat-raw-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportStaleDraft = () => {
    const raw = store.exportStaleDraftRaw();
    if (!raw) return;
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sp-combat-draft-backup-${staleDraft?.originalPackHash?.slice(0, 8) ?? 'raw'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (ev: Event) => {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    await store.importScenarioJson(text);
    input.value = '';
  };

  return (
    <div class="csim-shell" data-testid="combat-workbench">
      {/* Masthead */}
      <header class="csim-masthead">
        <div class="csim-masthead__left">
          <div class="csim-masthead__eyebrow">
            <span class="csim-badge csim-badge--brass" data-testid="pilot-badge">{s.pilotBadge}</span>
            <span
              class={`csim-badge ${poolSt.maxWorkers > 1 && !poolSt.degradedToSingle ? 'csim-pool-badge' : ''}`}
              data-testid="worker-pool-badge"
            >
              {poolSt.maxWorkers > 1 && !poolSt.degradedToSingle
                ? s.mcPoolBadgeFmt.replace('{workers}', String(poolSt.maxWorkers))
                : s.mcPoolFallbackBadge}
            </span>
            <span class="csim-mono csim-muted">
              {s.buildTagFmt.replace('{build}', loadedCatalog?.gameBuild ?? initialGameBuild ?? '1.0.0.46')} ·{' '}
              {(loadedCatalog?.packHash ?? initialPackHash ?? '').slice(0, 10)}
            </span>
          </div>
          <h1 class="csim-masthead__title">{s.pageTitle}</h1>
          {(!isNarrow || noticeExpanded) && (
            <p class="csim-masthead__sub">{s.pageSubtitle}</p>
          )}
        </div>
        <div class="csim-masthead__notice-wrap">
          {isNarrow && (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs csim-notice-toggle"
              aria-expanded={noticeExpanded}
              data-testid="static-notice-toggle"
              onClick={() => setNoticeExpanded((v) => !v)}
            >
              {noticeExpanded ? s.staticNoticeToggleHide : s.staticNoticeToggleShow}
            </button>
          )}
          {(!isNarrow || noticeExpanded) && (
            <div class="csim-masthead__notice" data-testid="static-notice-body">{s.staticNotice}</div>
          )}
        </div>
      </header>

      {/* C01 / V3.2: Mobile / Narrow Quick Summary Strip (strictly on Timeline view) */}
      {!loading && !loadErr && !catalogErr && loadedCatalog && sc && activeView === 'timeline' && (
        <section
          class="csim-card csim-mobile-quick-strip"
          aria-label={s.ariaQuickSummary}
          data-testid="mobile-quick-strip"
        >
          <div class="csim-mobile-quick-strip__meta">
            <strong class="csim-truncate" title={activePresetDisplayName}>
              {activePresetDisplayName}
            </strong>
            <div class="csim-row-gap csim-mono csim-subtext">
              <span class="csim-highlight" data-testid="mobile-quick-dmg">
                {s.kpiPopupDamage}:{' '}
                {runRes?.status === 'ok' ? runRes.metrics.totalPopupDamage.toLocaleString() : '—'}
              </span>
              <span class="csim-muted" data-testid="mobile-quick-counts">
                {s.mobileQuickStatsFmt
                  .replace('{ok}', String(quickOutcomeCounts.ok))
                  .replace('{rej}', String(quickOutcomeCounts.rej))}
              </span>
            </div>
          </div>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              data-testid="mobile-jump-timeline-btn"
              onClick={handleJumpToTimeline}
            >
              {s.mobileQuickJumpTimeline}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              aria-expanded={drawerOpen}
              data-testid="mobile-toggle-config-btn"
              onClick={() => handleToggleDrawer()}
            >
              {drawerOpen ? s.mobileQuickCloseConfig : s.mobileQuickOpenConfig}
            </button>
          </div>
        </section>
      )}

      {toast && (
        <div class={`csim-toast csim-toast--${toast.kind}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}

      {/* Stale / Unmigrated / Share-Conflicting Local Draft Protection Banner (A03 / B07) */}
      {staleDraft && staleDraft.bannerVisible && (
        <div
          class="csim-callout csim-callout--warn csim-mismatch-bar"
          role="alert"
          data-testid="stale-draft-banner"
        >
          <div>
            <strong>
              {staleDraft.reason === 'share_conflict'
                ? s.shareDraftProtectTitle
                : s.staleDraftTitle}
            </strong>
            <p>
              {staleDraft.reason === 'share_conflict'
                ? s.shareDraftConflictBody
                : staleDraft.reason === 'pack_mismatch'
                  ? (staleDraft.openedFromShare
                      ? s.shareDraftStaleBodyFmt
                      : s.staleDraftBodyFmt
                    ).replace('{hash}', staleDraft.originalPackHash?.slice(0, 10) ?? 'unknown')
                  : staleDraft.openedFromShare
                    ? s.shareDraftCorruptBody
                    : s.staleDraftCorruptBody}
            </p>
          </div>
          <div class="csim-row-gap">
            {staleDraft.reason === 'share_conflict' && staleDraft.parsedScenario && (
              <button
                type="button"
                class="csim-btn csim-btn--brass csim-btn--sm"
                data-testid="stale-draft-restore-btn"
                onClick={() => void store.restoreProtectedDraft()}
              >
                {s.shareDraftRestoreBtn}
              </button>
            )}
            {staleDraft.reason === 'pack_mismatch' && staleDraft.parsedScenario && (
              <button
                type="button"
                class="csim-btn csim-btn--brass csim-btn--sm"
                data-testid="stale-draft-upgrade-btn"
                onClick={() => void store.confirmStaleDraftUpgrade()}
              >
                {s.staleDraftUpgradeBtn}
              </button>
            )}
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="stale-draft-overwrite-btn"
              onClick={() => store.overwriteProtectedDraftWithCurrent()}
            >
              {s.shareDraftOverwriteBtn}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="stale-draft-export-btn"
              onClick={handleExportStaleDraft}
            >
              {s.staleDraftExportBtn}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="stale-draft-keep-btn"
              onClick={() => store.keepStaleDraft()}
            >
              {s.staleDraftKeepBtn}
            </button>
          </div>
        </div>
      )}

      {staleDraft && !staleDraft.bannerVisible && (
        <div class="csim-row-between csim-callout csim-callout--warn" data-testid="stale-draft-protected-badge">
          <span>
            {staleDraft.reason === 'share_conflict'
              ? s.shareDraftProtectedBadge
              : s.staleDraftProtectedBadge}
          </span>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              onClick={handleExportStaleDraft}
            >
              {s.staleDraftExportBtn}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              onClick={() => store.reopenStaleDraftBanner()}
            >
              {staleDraft.reason === 'pack_mismatch'
                ? s.staleDraftUpgradeBtn
                : s.staleDraftManageBtn}
            </button>
          </div>
        </div>
      )}

      {/* Pack Hash Mismatch Upgrade Dialog */}
      {mismatch && (
        <div
          class="csim-callout csim-callout--warn csim-mismatch-bar"
          role="alert"
          data-testid="pack-mismatch-banner"
        >
          <div>
            <strong>{s.packMismatchTitle}</strong>
            <p>{s.packMismatchBody}</p>
          </div>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--brass csim-btn--sm"
              data-testid="pack-mismatch-confirm-btn"
              onClick={() => void store.confirmPackMismatchUpgrade()}
            >
              {s.packMismatchConfirm}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="pack-mismatch-dismiss-btn"
              onClick={() => store.dismissPackMismatch()}
            >
              {s.packMismatchDismiss}
            </button>
          </div>
        </div>
      )}

      {(loading || (!loadedCatalog && !catalogErr)) && (
        <div class="csim-card csim-loading" role="status">
          {s.loadingPack}
        </div>
      )}

      {(catalogErr || loadErr) && (
        <div class="csim-card csim-callout csim-callout--err" role="alert">
          <p>{s.loadErrorPrefix}{catalogErr ?? loadErr}</p>
          <button
            type="button"
            class="csim-btn csim-btn--sm"
            onClick={() => {
              if (loadedCatalog) {
                void store.init(shardUrls, loadedCatalog);
              } else {
                setReloadNonce((n) => n + 1);
              }
            }}
          >
            {s.retryBtn}
          </button>
        </div>
      )}

      {!loading && !loadErr && !catalogErr && loadedCatalog && sc && (
        <>
          {/* Phase B1 / V3.2: Slim Global Navigation + Global Utility Topbar */}
          <nav
            class="csim-card csim-view-nav"
            role="tablist"
            aria-label={s.ariaWorkbenchViews}
            data-testid="workbench-view-tabs"
          >
            {(
              [
                ['build', s.viewTabBuild, 'M4 5h16M4 12h16M4 19h10'],
                ['timeline', s.viewTabTimeline, 'M3 6h18M7 12h10M5 18h14'],
                ['ranking', s.viewTabRanking, 'M4 18V11m6 7V6m6 12v-5m4 5H2'],
                ['warehouse', s.viewTabWarehouse, 'M3 7l9-4 9 4v10l-9 4-9-4V7z'],
              ] as const
            ).map(([vid, label, iconPath]) => (
              <button
                key={vid}
                type="button"
                role="tab"
                aria-selected={activeView === vid}
                class={`csim-view-nav__btn ${activeView === vid ? 'is-active' : ''}`}
                data-testid={`view-tab-${vid}`}
                onClick={() => store.setActiveView(vid)}
              >
                <svg
                  class="csim-view-nav__icon"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.9"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d={iconPath} />
                </svg>
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <section class="csim-card csim-topbar csim-topbar--slim" aria-label={s.ariaGlobalControls} data-testid="global-topbar">
            <div class="csim-topbar__group">
              <label class="csim-field csim-field--preset">
                <span class="csim-row-gap">
                  <span>{s.presetLabel}</span>
                  {isPresetModified && (
                    <span
                      class="csim-badge csim-badge--brass"
                      data-testid="preset-modified-badge"
                    >
                      {s.presetModifiedBadge}
                    </span>
                  )}
                </span>
                <select
                  value={activePresetId}
                  data-testid="preset-select"
                  onChange={(e) => {
                    const val = (e.target as HTMLSelectElement).value;
                    if (val !== '__custom__') store.selectPreset(val);
                  }}
                >
                  {activePresetId === '__custom__' && (
                    <option value="__custom__">
                      {isPresetModified && basePresetMeta
                        ? s.presetModifiedLabelFmt.replace(
                            '{name}',
                            isZhLocale(locale) ? basePresetMeta.labelZh : basePresetMeta.labelEn,
                          )
                        : s.presetCustomLabel}
                    </option>
                  )}
                  <optgroup label={s.presetGroupPractical} data-testid="preset-optgroup-practical">
                    {getCombatPresetsByCategory('practical').map((p) => (
                      <option key={p.id} value={p.id}>
                        {isZhLocale(locale) ? p.labelZh : p.labelEn}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={s.presetGroupMechanics} data-testid="preset-optgroup-mechanics">
                    {getCombatPresetsByCategory('mechanics').map((p) => (
                      <option key={p.id} value={p.id}>
                        {isZhLocale(locale) ? p.labelZh : p.labelEn}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
            </div>

            <div class="csim-topbar__actions">
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                disabled={!store.canUndo.value}
                onClick={() => store.undo()}
                data-testid="undo-btn"
              >
                ↶ {s.undoBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                disabled={!store.canRedo.value}
                onClick={() => store.redo()}
                data-testid="redo-btn"
              >
                ↷ {s.redoBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                onClick={() => void store.copyShareLink()}
                title={
                  shareUserLabels.length > 0
                    ? `${s.shareSanitizedHint} ${s.shareUserLabelsFmt.replace('{labels}', shareUserLabels.join(', '))}`
                    : s.shareSanitizedHint
                }
                data-testid="share-link-btn"
              >
                {s.shareBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                onClick={() => setExportModalOpen(true)}
                data-testid="export-card-btn"
              >
                {s.exportCardBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                onClick={() => setNotesDialogOpen(true)}
                data-testid="mechanics-notes-btn"
              >
                {s.notesOpenBtn}
              </button>
              <details class="csim-more-menu" data-testid="topbar-more-menu">
                <summary class="csim-btn csim-btn--sm">{s.topbarMoreMenuBtn} ▾</summary>
                <div class="csim-more-menu__pop csim-card">
                  <button
                    type="button"
                    class="csim-btn csim-btn--sm"
                    onClick={handleExportJson}
                    title={s.shareSanitizedHint}
                    data-testid="export-json-btn"
                    data-export-filename={exportFilename}
                  >
                    {s.exportJsonBtn}
                  </button>
                  <button
                    type="button"
                    class="csim-btn csim-btn--sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {s.importJsonBtn}
                  </button>
                  {rawBackup && (
                    <button
                      type="button"
                      class="csim-btn csim-btn--sm csim-btn--ghost"
                      onClick={handleExportRawBackup}
                      data-testid="export-raw-backup-btn"
                    >
                      {s.exportRawBackupBtn}
                    </button>
                  )}
                </div>
              </details>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => void handleImportFile(e)}
              />
            </div>
          </section>

          {/* Non-Destructive One-Click Compaction Banner (M5c) */}
          {compRes && (
            <section
              class="csim-card csim-compact-banner"
              role="status"
              aria-live="polite"
              data-testid="compaction-banner"
            >
              <div class="csim-compact-banner__info">
                <div class="csim-row-gap">
                  <strong>{s.optCompactBannerTitle}</strong>
                  <button
                    type="button"
                    class={`csim-pill ${compMode === 'preserve_damage' ? 'is-active' : ''}`}
                    onClick={() => void store.runOneClickCompaction('preserve_damage')}
                  >
                    {s.optCompactModePreserve}
                  </button>
                  <button
                    type="button"
                    class={`csim-pill ${compMode === 'shortest_time' ? 'is-active' : ''}`}
                    onClick={() => void store.runOneClickCompaction('shortest_time')}
                  >
                    {s.optCompactModeShortest}
                  </button>
                  {compRes.preservedByDamageGuardCount > 0 && (
                    <span class="csim-badge csim-badge--warn">
                      {s.optCompactGuardBadgeFmt.replace(
                        '{n}',
                        String(compRes.preservedByDamageGuardCount),
                      )}
                    </span>
                  )}
                  {compRes.switchesCompacted > 0 && (
                    <span class="csim-badge">
                      {s.optCompactSwitchBadgeFmt.replace('{n}', String(compRes.switchesCompacted))}
                    </span>
                  )}
                </div>
                <span class="csim-mono csim-opt-summary">
                  {s.optCompactSummaryFmt
                    .replace('{frames}', String(compRes.totalFramesSaved))
                    .replace(
                      '{ms}',
                      String(Math.max(0, Math.round(compRes.baselineFinishMs - compRes.optimizedFinishMs))),
                    )
                    .replace(
                      '{dmgDelta}',
                      `${compRes.optimizedDamage - compRes.baselineDamage >= 0 ? '+' : ''}${Math.round(compRes.optimizedDamage - compRes.baselineDamage).toLocaleString()}`,
                    )
                    .replace(
                      '{dpsDelta}',
                      `${compRes.optimizedDps - compRes.baselineDps >= 0 ? '+' : ''}${(compRes.optimizedDps - compRes.baselineDps).toFixed(1)}`,
                    )
                    .replace('{elapsed}', compRes.elapsedMs.toFixed(1))}
                </span>
              </div>
              <div class="csim-row-gap">
                <button
                  type="button"
                  class="csim-btn csim-btn--sm"
                  onClick={() =>
                    store.previewOptimizerCandidate(compRes.scenario, s.optCompactBannerTitle)
                  }
                  data-testid="compaction-banner-preview"
                >
                  {s.optBtnPreviewAb}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--sm csim-btn--brass"
                  onClick={() => store.applyOptimizerScenario(compRes.scenario)}
                  data-testid="compaction-banner-apply"
                >
                  {s.optBtnApply}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--sm csim-btn--ghost"
                  onClick={() => store.dismissCompactionResult()}
                >
                  {s.optBtnDismiss}
                </button>
              </div>
            </section>
          )}

          {/* C04: Top-Level Non-Destructive Preview Clarity Banner */}
          {abMode === 'preview' && previewSc && (
            <section
              class="csim-card csim-callout csim-preview-banner csim-top-preview-banner"
              role="status"
              aria-live="polite"
              data-testid="top-preview-banner"
            >
              <strong>
                {s.optTopPreviewBannerFmt.replace(
                  '{label}',
                  store.previewLabel.value ?? s.optPreviewLabel,
                )}
              </strong>
              <div class="csim-row-gap">
                <button
                  type="button"
                  class="csim-btn csim-btn--xs csim-btn--brass"
                  data-testid="top-preview-apply-btn"
                  disabled={store.macroSearchResult.value?.drafts?.some(d => d.candidate.scenario === previewSc)}
                  onClick={() => store.applyOptimizerScenario(previewSc)}
                >
                  {s.optBtnApply}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--xs"
                  data-testid="top-preview-exit-btn"
                  onClick={() => store.clearOptimizerPreview()}
                >
                  {s.optPreviewExitBtn}
                </button>
              </div>
            </section>
          )}

          {/* Active Workbench View (Single Route · 4 Full-Width Lazy Views) */}
          {activeView === 'timeline' && (
            <TimelineView
              store={store}
              catalog={loadedCatalog}
              drawerOpen={drawerOpen}
              onToggleDrawer={handleToggleDrawer}
            />
          )}
          {activeView === 'build' &&
            (lazyViews.build ? (
              <lazyViews.build store={store} catalog={loadedCatalog} />
            ) : (
              <div class="csim-card csim-loading" role="status">{s.viewLoading}</div>
            ))}
          {activeView === 'ranking' &&
            (lazyViews.ranking ? (
              <lazyViews.ranking store={store} catalog={loadedCatalog} />
            ) : (
              <div class="csim-card csim-loading" role="status">{s.viewLoading}</div>
            ))}
          {activeView === 'warehouse' &&
            (lazyViews.warehouse ? (
              <lazyViews.warehouse
                store={store}
                catalog={loadedCatalog}
                curatedRotationsUrl={curatedRotationsUrl}
              />
            ) : (
              <div class="csim-card csim-loading" role="status">{s.viewLoading}</div>
            ))}

          <BuildExportModal
            open={exportModalOpen}
            onClose={() => setExportModalOpen(false)}
            store={store}
            catalog={loadedCatalog}
          />
          <MechanicsNotesDialog
            open={notesDialogOpen}
            onClose={() => setNotesDialogOpen(false)}
            manifestUrl={shardUrls.manifest}
            store={store}
            catalog={loadedCatalog}
          />
        </>
      )}
    </div>
  );
}
