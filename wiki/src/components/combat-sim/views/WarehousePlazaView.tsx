/**
 * Silver Palace Combat Simulator — View 4: Player Box, Solver, Curated Plaza & Local Hub (Phase B1 + C3 + D2)
 *
 * Pure zero-backend browser IndexedDB + Static Plaza hub:
 * - Player Box Editor (Quick C3a & Exact C3b multi-profile + JSON import/export)
 * - Single-Team Top-K & Abyss Dual-Team Mutually Exclusive Solver (Harmonic Mean DPS)
 * - Static Curated Rotation Plaza with live browser DPS recomputation & gold/stage/mode filters (D2)
 * - Upgraded IndexedDB Saved Rotations Library (author/note/tags, overwrite update, SP1- paste import)
 */

import { useEffect, useState } from 'preact/hooks';
import {
  encodeScenarioToShareCode,
  sanitizeScenarioForPublicShare,
  type PlayerBoxProfile,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  PlayerBoxPanel,
  buildDefaultC0S1BoxFromCatalog,
} from '../panels/PlayerBoxPanel';
import { PlazaView } from '../panels/PlazaView';
import { RosterSolverPanel } from '../panels/RosterSolverPanel';
import {
  deletePlayerBoxProfile,
  deleteRotationEntry,
  listPlayerBoxProfiles,
  listSavedRotations,
  savePlayerBoxProfile,
  saveRotationEntry,
  type SavedRotationEntry,
} from '../storage/indexeddb';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly curatedRotationsUrl?: string;
}

function makeDefaultProfile(
  catalog: CombatSimEntityCatalog,
  idx = 1,
  defaultName = 'Default Box (C0/S1)',
  numberedPrefix = 'Box',
): PlayerBoxProfile {
  return {
    id: `box_default_${idx}`,
    name: idx === 1 ? defaultName : `${numberedPrefix} #${idx}`,
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    box: buildDefaultC0S1BoxFromCatalog(catalog),
  };
}

export function WarehousePlazaView({ store, catalog, curatedRotationsUrl }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;

  const [subTab, setSubTab] = useState<'box' | 'solver' | 'plaza'>('box');
  const [profiles, setProfiles] = useState<PlayerBoxProfile[]>(() => [
    makeDefaultProfile(catalog, 1, s.boxDefaultProfileName, s.boxNumberedProfilePrefix),
  ]);
  const [activeProfileId, setActiveProfileId] = useState<string>('box_default_1');
  const [items, setItems] = useState<SavedRotationEntry[]>([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [note, setNote] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [importCode, setImportCode] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [loadedBoxes, loadedRots] = await Promise.all([
        listPlayerBoxProfiles(),
        listSavedRotations(),
      ]);
      if (!alive) return;
      if (loadedBoxes.length > 0) {
        setProfiles(loadedBoxes);
        setActiveProfileId(loadedBoxes[0]!.id);
      } else {
        const def = makeDefaultProfile(
          catalog,
          1,
          store.strings.value.boxDefaultProfileName,
          store.strings.value.boxNumberedProfilePrefix,
        );
        setProfiles([def]);
        setActiveProfileId(def.id);
        await savePlayerBoxProfile(def);
      }
      setItems(loadedRots);
    })();
    return () => {
      alive = false;
    };
  }, [catalog, store]);

  if (!sc) return null;

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ??
    profiles[0] ??
    makeDefaultProfile(catalog, 1, s.boxDefaultProfileName, s.boxNumberedProfilePrefix);

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const charName = (cid: string): string => charById.get(cid)?.names[locale] ?? cid;

  const handleSaveProfile = (profile: PlayerBoxProfile) => {
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      return exists ? prev.map((p) => (p.id === profile.id ? profile : p)) : [profile, ...prev];
    });
    void savePlayerBoxProfile(profile);
  };

  const handleCreateProfile = () => {
    const next = makeDefaultProfile(
      catalog,
      profiles.length + 1,
      s.boxDefaultProfileName,
      s.boxNumberedProfilePrefix,
    );
    const created: PlayerBoxProfile = { ...next, id: `box_${Date.now().toString(36)}` };
    setProfiles((prev) => [created, ...prev]);
    setActiveProfileId(created.id);
    void savePlayerBoxProfile(created);
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    if (activeProfileId === id && next[0]) {
      setActiveProfileId(next[0].id);
    }
    void deletePlayerBoxProfile(id);
  };

  const parseTags = (raw: string): string[] =>
    raw
      .split(/[,，\s]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 8);

  const handleSaveRotation = () => {
    const clean = sanitizeScenarioForPublicShare(sc);
    const label =
      title.trim() ||
      `${sc.roster.map((r) => charName(r.characterId)).join('/')} (${(sc.durationMs / 1000).toFixed(1)}s)`;
    const parsedTags = parseTags(tagsRaw);
    const nextEntry: SavedRotationEntry = {
      id: `lib_${Date.now().toString(36)}`,
      title: label,
      savedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      rosterIds: sc.roster.map((r) => r.characterId),
      durationMs: sc.durationMs,
      dps: res?.status === 'ok' ? Math.round(res.metrics.dps) : null,
      ...(author.trim() ? { author: author.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
      scenario: clean,
    };
    setItems((prev) => [nextEntry, ...prev].slice(0, 50));
    void saveRotationEntry(nextEntry);
    setTitle('');
    setNote('');
    setTagsRaw('');
  };

  const handleOverwriteRotation = (existing: SavedRotationEntry) => {
    const clean = sanitizeScenarioForPublicShare(sc);
    const updated: SavedRotationEntry = {
      ...existing,
      savedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      rosterIds: sc.roster.map((r) => r.characterId),
      durationMs: sc.durationMs,
      dps: res?.status === 'ok' ? Math.round(res.metrics.dps) : existing.dps,
      scenario: clean,
    };
    setItems((prev) => prev.map((it) => (it.id === existing.id ? updated : it)));
    void saveRotationEntry(updated);
  };

  const handleDeleteRotation = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    void deleteRotationEntry(id);
  };

  const handleLoad = async (entry: SavedRotationEntry) => {
    const ok = await store.importScenarioJson(JSON.stringify(entry.scenario));
    if (ok) store.setActiveView('timeline');
  };

  const handlePinAb = (entry: SavedRotationEntry) => {
    store.pinnedBaseline.value = entry.scenario;
    store.setAbMode('pinned');
    store.activeAnalyticsTab.value = 'diff';
    store.setActiveView('timeline');
  };

  const handleCopyEntryCode = async (entry: SavedRotationEntry) => {
    try {
      const code = await encodeScenarioToShareCode(sanitizeScenarioForPublicShare(entry.scenario));
      await navigator.clipboard?.writeText(code);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleImportCode = async () => {
    const raw = importCode.trim();
    if (!raw) return;
    const ok = await store.importShareCodeOrHash(raw);
    if (ok) {
      setImportCode('');
      store.setActiveView('timeline');
    }
  };

  return (
    <div class="csim-view-warehouse csim-stack" data-testid="view-warehouse">
      {/* Phase C3 + D2: Player Warehouse, Team Solver & Static Curated Rotation Plaza */}
      <section class="csim-card csim-rank-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'box'}
              class={`csim-pill ${subTab === 'box' ? 'is-active' : ''}`}
              data-testid="wh-tab-box"
              onClick={() => setSubTab('box')}
            >
              {s.whTabBox}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'solver'}
              class={`csim-pill ${subTab === 'solver' ? 'is-active' : ''}`}
              data-testid="wh-tab-solver"
              onClick={() => setSubTab('solver')}
            >
              {s.whTabSolver}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'plaza'}
              class={`csim-pill ${subTab === 'plaza' ? 'is-active' : ''}`}
              data-testid="wh-tab-plaza"
              onClick={() => setSubTab('plaza')}
            >
              {s.whTabPlaza}
            </button>
          </div>
        </div>
        <div class="csim-rank-body">
          {subTab === 'box' && (
            <PlayerBoxPanel
              store={store}
              catalog={catalog}
              profiles={profiles}
              activeProfile={activeProfile}
              onSelectProfile={setActiveProfileId}
              onSaveProfile={handleSaveProfile}
              onCreateProfile={handleCreateProfile}
              onDeleteProfile={handleDeleteProfile}
            />
          )}
          {subTab === 'solver' && (
            <RosterSolverPanel store={store} catalog={catalog} box={activeProfile.box} />
          )}
          {subTab === 'plaza' && (
            <PlazaView
              store={store}
              catalog={catalog}
              curatedRotationsUrl={curatedRotationsUrl}
            />
          )}
        </div>
      </section>

      {/* Saved Rotations Library (IndexedDB-backed + SP1- share code import/export) */}
      <section class="csim-card csim-rank-card">
        <div class="csim-card__head">
          <h3 class="csim-card__title">{s.warehouseHeading}</h3>
        </div>
        <div class="csim-rank-body csim-stack">
          <p class="csim-muted csim-subtext">{s.warehouseRoadmapNote}</p>

          {/* Paste-Import SP1- Share Code or #s= Link */}
          <div class="csim-warehouse-save-row">
            <input
              type="text"
              class="csim-warehouse-input"
              placeholder={s.warehouseImportCodePlaceholder}
              value={importCode}
              data-testid="warehouse-import-code-input"
              onInput={(e) => setImportCode((e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              disabled={!importCode.trim()}
              data-testid="warehouse-import-code-btn"
              onClick={() => void handleImportCode()}
            >
              {s.warehouseImportCodeBtn}
            </button>
          </div>

          {/* Save Current Rotation Form (Title + Author + Tags + Note) */}
          <div class="csim-warehouse-save-grid">
            <input
              type="text"
              class="csim-warehouse-input"
              placeholder={s.warehouseSaveTitlePlaceholder}
              value={title}
              data-testid="warehouse-title-input"
              onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            />
            <input
              type="text"
              class="csim-warehouse-input"
              placeholder={s.warehouseAuthorPlaceholder}
              value={author}
              data-testid="warehouse-author-input"
              onInput={(e) => setAuthor((e.target as HTMLInputElement).value)}
            />
            <input
              type="text"
              class="csim-warehouse-input"
              placeholder={s.warehouseTagsPlaceholder}
              value={tagsRaw}
              data-testid="warehouse-tags-input"
              onInput={(e) => setTagsRaw((e.target as HTMLInputElement).value)}
            />
            <input
              type="text"
              class="csim-warehouse-input"
              placeholder={s.warehouseNotePlaceholder}
              value={note}
              data-testid="warehouse-note-input"
              onInput={(e) => setNote((e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="csim-btn csim-btn--sm csim-btn--brass"
              data-testid="warehouse-save-btn"
              onClick={handleSaveRotation}
            >
              {s.warehouseSaveBtn}
            </button>
          </div>

          {items.length === 0 ? (
            <p class="csim-muted csim-subtext" data-testid="warehouse-empty">
              {s.warehouseEmpty}
            </p>
          ) : (
            <div class="csim-warehouse-grid" data-testid="warehouse-list">
              {items.map((it) => (
                <div
                  key={it.id}
                  class="csim-subcard csim-stack csim-stack--tight"
                  data-testid={`warehouse-item-${it.id}`}
                >
                  <div class="csim-row-between csim-wrap">
                    <strong>{it.title}</strong>
                    <span class="csim-mono csim-muted csim-subtext">
                      {it.author ? `${it.author} · ` : ''}
                      {it.savedAt}
                    </span>
                  </div>
                  <div class="csim-row-between csim-wrap csim-gap-xs">
                    <div class="csim-roster-chips">
                      {it.rosterIds.map((cid) => {
                        const ch = charById.get(cid);
                        return (
                          <span key={cid} class="csim-chip csim-chip--avatar">
                            <EntityIcon
                              src={ch?.avatar}
                              size={18}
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
                    </div>
                    <span class="csim-mono csim-subtext csim-muted">
                      {(it.durationMs / 1000).toFixed(1)}s
                      {it.dps !== null && (
                        <strong class="csim-highlight"> · DPS {it.dps.toLocaleString()}</strong>
                      )}
                    </span>
                  </div>
                  {it.tags && it.tags.length > 0 && (
                    <div class="csim-row-gap csim-wrap">
                      {it.tags.map((tg) => (
                        <span key={tg} class="csim-chip">
                          {tg}
                        </span>
                      ))}
                    </div>
                  )}
                  {it.note && <p class="csim-subtext csim-muted">{it.note}</p>}
                  <div class="csim-row-gap csim-wrap">
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs csim-btn--brass"
                      onClick={() => void handleLoad(it)}
                    >
                      {s.warehouseLoadBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs"
                      onClick={() => handleOverwriteRotation(it)}
                    >
                      {s.warehouseOverwriteBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs"
                      onClick={() => handlePinAb(it)}
                    >
                      {s.warehousePinAbBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs"
                      onClick={() => void handleCopyEntryCode(it)}
                    >
                      {copiedId === it.id ? s.exportCopiedToast : s.exportCopyCodeBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      onClick={() => handleDeleteRotation(it.id)}
                    >
                      {s.warehouseDeleteBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default WarehousePlazaView;
