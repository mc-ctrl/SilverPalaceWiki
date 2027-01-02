/**
 * Silver Palace Combat Simulator — Static Curated Rotation Plaza (Phase D2)
 *
 * Zero-backend static plaza powered by hashed `/data/combat-curated-rotations.<hash>.json`:
 * - Recomputes every entry's DPS LIVE in the browser worker pool so displayed numbers
 *   match the active engine version and are never stale across game updates.
 * - Multi-dimensional filtering: Character, Element, Stage Preset, Max Total Gold,
 *   Max Limited Gold, and Mode (Repeatable / Kill / Offensive Assist).
 * - One-click Load into Workbench, Pin as A/B Baseline, or Copy `SP1-...` Share Code.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  ROTATION_MODE,
  computeSquadInvestmentCost,
  encodeScenarioToShareCode,
  formatInvestmentCostLabel,
  sanitizeScenarioForPublicShare,
  type CandidateEvalMetric,
  type CombatScenario,
  type CuratedRotationEntry,
  type CuratedRotationsPack,
  type SquadInvestmentCost,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly curatedRotationsUrl?: string;
}

type PlazaModeFilter = 'all' | 'repeatable' | 'kill' | 'assist';

const FALLBACK_ELEMENT_IDS = [1, 2, 3, 4, 5, 6, 7] as const;

function fallbackElementLabel(
  elId: number,
  s: CombatWorkbenchStore['strings']['value'],
): string {
  switch (elId) {
    case 1: return s.resElemFire;
    case 2: return s.resElemIce;
    case 3: return s.resElemThunder;
    case 4: return s.resElemGravity;
    case 5: return s.resElemRadiation;
    case 6: return s.resElemSilver;
    case 7: return s.resElemBlackIron;
    default: return `#${elId}`;
  }
}

function buildLookupFromCatalog(catalog: CombatSimEntityCatalog) {
  const charRarity = new Map<string, number>();
  const motiveRarity = new Map<number, number>();
  for (const c of catalog.characters) {
    charRarity.set(c.characterId, c.rarity ?? 4);
    for (const m of c.motives) {
      if (!motiveRarity.has(m.motiveId)) motiveRarity.set(m.motiveId, m.rarity);
    }
  }
  return {
    getCharRarity: (cid: string) => charRarity.get(cid) ?? 4,
    getMotiveRarity: (mid: number) => motiveRarity.get(mid) ?? 4,
  };
}

export function PlazaView({ store, catalog, curatedRotationsUrl }: Props) {
  const [pack, setPack] = useState<CuratedRotationsPack | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<Readonly<Record<string, CandidateEvalMetric>>>({});
  const [recomputing, setRecomputing] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters
  const [charFilter, setCharFilter] = useState<string>('all');
  const [elemFilter, setElemFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<PlazaModeFilter>('all');
  const [maxTotalGold, setMaxTotalGold] = useState<number>(12);
  const [maxLimitedGold, setMaxLimitedGold] = useState<number>(12);

  const s = store.strings.value;
  const locale = store.locale.value;
  const isZh = locale === 'zh' || locale === 'zhtw';
  const meta = store.packReady.value;

  const charById = useMemo(
    () => new Map(catalog.characters.map((c) => [c.characterId, c])),
    [catalog.characters],
  );
  const stageById = useMemo(
    () => new Map((catalog.stages ?? []).map((st) => [st.id, st])),
    [catalog.stages],
  );
  const lookup = useMemo(() => buildLookupFromCatalog(catalog), [catalog]);

  // Fetch curated_rotations.json
  useEffect(() => {
    if (!curatedRotationsUrl) {
      setPack(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setLoadErr(null);
    void fetch(curatedRotationsUrl)
      .then((resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return resp.json() as Promise<CuratedRotationsPack>;
      })
      .then((data) => {
        if (!alive) return;
        setPack(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setLoadErr(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [curatedRotationsUrl]);

  // Recompute LIVE DPS for all curated entries via worker pool
  useEffect(() => {
    if (!pack || pack.entries.length === 0 || !meta) return;
    let alive = true;
    setRecomputing(true);
    const normalized: CombatScenario[] = pack.entries.map((entry) => ({
      ...entry.scenario,
      schemaVersion: meta.schemaVersion,
      packHash: meta.packHash,
    }));
    void store
      .evaluateScenariosBatch(normalized)
      .then((results) => {
        if (!alive) return;
        const map: Record<string, CandidateEvalMetric> = {};
        pack.entries.forEach((entry, idx) => {
          const metric = results[idx];
          if (metric) map[entry.id] = metric;
        });
        setLiveMetrics(map);
        setRecomputing(false);
      })
      .catch(() => {
        if (alive) setRecomputing(false);
      });
    return () => {
      alive = false;
    };
  }, [pack, meta, store]);

  const enrichedEntries = useMemo(() => {
    if (!pack) return [];
    return pack.entries.map((entry) => {
      const cost: SquadInvestmentCost = computeSquadInvestmentCost(entry.scenario, lookup);
      const rosterIds = entry.scenario.roster.map((r) => r.characterId);
      const elementIds = new Set<number>();
      for (const cid of rosterIds) {
        const el = charById.get(cid)?.elementId;
        if (typeof el === 'number') elementIds.add(el);
      }
      return { entry, cost, rosterIds, elementIds };
    });
  }, [pack, lookup, charById]);

  const availableCharIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of enrichedEntries) {
      for (const cid of item.rosterIds) ids.add(cid);
    }
    return [...ids].sort();
  }, [enrichedEntries]);

  const availableElements = useMemo(() => {
    const els = new Set<number>();
    for (const item of enrichedEntries) {
      for (const el of item.elementIds) els.add(el);
    }
    return [...els].sort((a, b) => a - b);
  }, [enrichedEntries]);

  const availableStages = useMemo(() => {
    const st = new Set<string>();
    for (const item of enrichedEntries) {
      if (item.entry.stagePresetId) st.add(item.entry.stagePresetId);
    }
    return [...st];
  }, [enrichedEntries]);

  const filtered = useMemo(() => {
    return enrichedEntries.filter(({ entry, cost, rosterIds, elementIds }) => {
      if (charFilter !== 'all' && !rosterIds.includes(charFilter)) return false;
      if (elemFilter !== 'all' && !elementIds.has(Number(elemFilter))) return false;
      if (stageFilter !== 'all' && entry.stagePresetId !== stageFilter) return false;
      if (cost.totalGold > maxTotalGold) return false;
      if (cost.limitedGold > maxLimitedGold) return false;
      if (modeFilter === 'repeatable' && entry.rotationMode !== ROTATION_MODE.Repeatable) return false;
      if (modeFilter === 'kill' && entry.rotationMode !== ROTATION_MODE.Kill) return false;
      if (modeFilter === 'assist' && !entry.offensiveAssist && !entry.scenario.offensiveAssist) {
        return false;
      }
      return true;
    });
  }, [enrichedEntries, charFilter, elemFilter, stageFilter, maxTotalGold, maxLimitedGold, modeFilter]);

  const elementById = useMemo(
    () => new Map((catalog.elements ?? []).map((el) => [el.id, el])),
    [catalog.elements],
  );
  const elementLabel = (elId: number): string => {
    const def = elementById.get(elId);
    if (def) return def.names[locale] || def.names.en || def.names.zh;
    return fallbackElementLabel(elId, s);
  };
  const rotationModeLabel = (mode: string): string => {
    if (mode === ROTATION_MODE.Repeatable) return s.rotModeRepeatable;
    if (mode === ROTATION_MODE.OpeningCycle) return s.rotModeOpeningCycle;
    if (mode === ROTATION_MODE.Kill) return s.rotModeKill;
    return s.rotModeSingle;
  };
  const charName = (cid: string): string => charById.get(cid)?.names[locale] ?? cid;
  const stageName = (stId: string): string => {
    const st = stageById.get(stId);
    return st ? st.names[locale] || st.names.zh : stId;
  };

  const normalizeForLoad = (entry: CuratedRotationEntry): CombatScenario => ({
    ...sanitizeScenarioForPublicShare(entry.scenario),
    ...(meta ? { schemaVersion: meta.schemaVersion, packHash: meta.packHash } : {}),
  });

  const handleLoad = async (entry: CuratedRotationEntry) => {
    const ok = await store.importScenarioJson(JSON.stringify(normalizeForLoad(entry)));
    if (ok) store.setActiveView('timeline');
  };

  const handlePinAb = (entry: CuratedRotationEntry) => {
    store.pinnedBaseline.value = normalizeForLoad(entry);
    store.setAbMode('pinned');
    store.activeAnalyticsTab.value = 'diff';
    store.setActiveView('timeline');
  };

  const handleCopyCode = async (entry: CuratedRotationEntry) => {
    try {
      const code = await encodeScenarioToShareCode(normalizeForLoad(entry));
      await navigator.clipboard?.writeText(code);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div class="csim-stack" data-testid="plaza-view">
      <div class="csim-row-between csim-wrap csim-gap-sm">
        <p class="csim-muted csim-subtext">{s.plazaIntro}</p>
        <span class="csim-badge" data-testid="plaza-live-badge">
          {recomputing ? s.plazaRecomputingBadge : s.plazaLiveVerifiedBadge}
        </span>
      </div>

      {/* Multi-Dimensional Filter Bar */}
      <div class="csim-subcard csim-plaza-filters" data-testid="plaza-filters">
        <label class="csim-field">
          <span>{s.plazaFilterChar}</span>
          <select
            value={charFilter}
            data-testid="plaza-filter-char"
            onChange={(e) => setCharFilter((e.target as HTMLSelectElement).value)}
          >
            <option value="all">{s.plazaFilterAll}</option>
            {availableCharIds.map((cid) => (
              <option key={cid} value={cid}>
                {charName(cid)}
              </option>
            ))}
          </select>
        </label>

        <label class="csim-field">
          <span>{s.plazaFilterElement}</span>
          <select
            value={elemFilter}
            data-testid="plaza-filter-element"
            onChange={(e) => setElemFilter((e.target as HTMLSelectElement).value)}
          >
            <option value="all">{s.plazaFilterAll}</option>
            {(availableElements.length > 0 ? availableElements : [...FALLBACK_ELEMENT_IDS]).map((el) => (
              <option key={el} value={String(el)}>
                {elementLabel(el)}
              </option>
            ))}
          </select>
        </label>

        <label class="csim-field">
          <span>{s.plazaFilterStage}</span>
          <select
            value={stageFilter}
            data-testid="plaza-filter-stage"
            onChange={(e) => setStageFilter((e.target as HTMLSelectElement).value)}
          >
            <option value="all">{s.plazaFilterAll}</option>
            {availableStages.map((sid) => (
              <option key={sid} value={sid}>
                {stageName(sid)}
              </option>
            ))}
          </select>
        </label>

        <label class="csim-field">
          <span>{s.plazaFilterMode}</span>
          <select
            value={modeFilter}
            data-testid="plaza-filter-mode"
            onChange={(e) => setModeFilter((e.target as HTMLSelectElement).value as PlazaModeFilter)}
          >
            <option value="all">{s.plazaFilterAll}</option>
            <option value="repeatable">{s.rotModeRepeatable}</option>
            <option value="kill">{s.rotModeKill}</option>
            <option value="assist">{s.plazaModeAssist}</option>
          </select>
        </label>

        <label class="csim-field csim-field--slider">
          <span>
            {s.plazaMaxTotalGoldFmt.replace('{n}', maxTotalGold >= 12 ? '∞' : String(maxTotalGold))}
          </span>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={maxTotalGold}
            data-testid="plaza-filter-total-gold"
            onInput={(e) => setMaxTotalGold(Number((e.target as HTMLInputElement).value))}
          />
        </label>

        <label class="csim-field csim-field--slider">
          <span>
            {s.plazaMaxLimitedGoldFmt.replace(
              '{n}',
              maxLimitedGold >= 12 ? '∞' : String(maxLimitedGold),
            )}
          </span>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={maxLimitedGold}
            data-testid="plaza-filter-limited-gold"
            onInput={(e) => setMaxLimitedGold(Number((e.target as HTMLInputElement).value))}
          />
        </label>
      </div>

      {loading && <div class="csim-muted csim-subtext">{s.viewLoading}</div>}
      {loadErr && <div class="csim-callout csim-callout--err">{loadErr}</div>}

      {!loading && !loadErr && filtered.length === 0 && (
        <p class="csim-muted csim-subtext" data-testid="plaza-empty">
          {s.plazaEmptyMatch}
        </p>
      )}

      {!loading && !loadErr && filtered.length > 0 && (
        <div class="csim-plaza-grid" data-testid="plaza-list">
          {filtered.map(({ entry, cost, rosterIds }) => {
            const metric = liveMetrics[entry.id];
            const isAssist = Boolean(entry.offensiveAssist || entry.scenario.offensiveAssist);
            return (
              <article
                key={entry.id}
                class="csim-subcard csim-plaza-card csim-stack csim-stack--tight"
                data-testid={`plaza-card-${entry.id}`}
              >
                <div class="csim-row-between csim-wrap csim-gap-xs">
                  <strong>{isZh ? entry.titleZh : entry.titleEn}</strong>
                  <span class="csim-badge csim-badge--brass">
                    {formatInvestmentCostLabel(cost, locale)}
                  </span>
                </div>

                <div class="csim-row-gap csim-wrap csim-subtext csim-muted">
                  <span>{stageName(entry.stagePresetId)}</span>
                  <span>· {rotationModeLabel(entry.rotationMode)}</span>
                  {isAssist && <span class="csim-badge">{s.plazaModeAssist}</span>}
                  <span class="csim-mono">· {entry.author} (v{entry.version})</span>
                </div>

                <div class="csim-roster-chips">
                  {rosterIds.map((cid) => {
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
                </div>

                <div class="csim-row-between csim-wrap csim-mono csim-subtext">
                  <span class="csim-highlight" data-testid={`plaza-live-dps-${entry.id}`}>
                    {metric
                      ? `${s.plazaLiveDpsLabel}: ${Math.round(metric.dps).toLocaleString()} DPS (${metric.totalPopupDamage.toLocaleString()})`
                      : `${s.plazaLiveDpsLabel}: …`}
                  </span>
                  <span class="csim-muted">
                    {(entry.scenario.durationMs / 1000).toFixed(0)}s ·{' '}
                    {s.cmdCountUnitFmt.replace('{n}', String(entry.scenario.commands.length))}
                  </span>
                </div>

                <p class="csim-subtext csim-muted">{isZh ? entry.notesZh : entry.notesEn}</p>

                <div class="csim-row-gap csim-wrap">
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs csim-btn--brass"
                    data-testid={`plaza-load-${entry.id}`}
                    onClick={() => void handleLoad(entry)}
                  >
                    {s.warehouseLoadBtn}
                  </button>
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs"
                    data-testid={`plaza-pin-${entry.id}`}
                    onClick={() => handlePinAb(entry)}
                  >
                    {s.warehousePinAbBtn}
                  </button>
                  <button
                    type="button"
                    class="csim-btn csim-btn--ghost csim-btn--xs"
                    data-testid={`plaza-copy-code-${entry.id}`}
                    onClick={() => void handleCopyCode(entry)}
                  >
                    {copiedId === entry.id ? s.exportCopiedToast : s.exportCopyCodeBtn}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default PlazaView;
