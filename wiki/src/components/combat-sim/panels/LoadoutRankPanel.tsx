/**
 * Silver Palace Combat Simulator — Parallel Loadout Ranking & Team Catalyst Optimizer Panel (Phase B5)
 *
 * Runs across the multi-worker pool (W=1..4) without blocking the UI:
 * - Single-Character Loadout Ranking (Motives / 4pc & 2+2 Suits / Epiphanies / 22 Enchants)
 *   with team DPS delta %, personal damage delta %, loop-break check, Top-3 MC verification,
 *   one-click single-item Apply/Preview, and one-click Apply Combined Best Loadout.
 * - Team Reactor Catalyst Beam Search Optimizer under A1 uniqueness, power cap & prerequisite rules.
 */

import { useEffect, useState } from 'preact/hooks';
import { listPlayerBoxProfiles } from '../storage/indexeddb';
import type { PlayerBoxProfile, LoadoutRankCategory, LoadoutRankEntry } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly compact?: boolean;
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function LoadoutRankPanel({ store, catalog, compact = false }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const scenarioValid = store.scenarioValid.value;
  const rankRunning = store.loadoutRankRunning.value;
  const rankProg = store.loadoutRankProgress.value;
  const rankRes = store.loadoutRankResult.value;
  const rankMcRunning = store.loadoutRankMcRunning.value;
  const rankMcMap = store.loadoutRankMcMap.value;
  const catOptRunning = store.catalystOptRunning.value;
  const catOptRes = store.catalystOptResult.value;

  const [targetCharId, setTargetCharId] = useState<string>(sc?.roster[0]?.characterId ?? '');
  const [activeCat, setActiveCat] = useState<LoadoutRankCategory>('motive');
  const [motiveRefineOverride, setMotiveRefineOverride] = useState<string>('current');
  const [expanded, setExpanded] = useState(true);
  const [profiles, setProfiles] = useState<readonly PlayerBoxProfile[]>([]);
  useEffect(() => {
    let active = true;
    void listPlayerBoxProfiles().then(items => { if (active) setProfiles(items); });
    return () => { active = false; };
  }, []);
  const [mainRarityOverride, setMainRarityOverride] = useState<number>(5);

  useEffect(() => {
    if (!sc) return;
    if (!sc.roster.some((r) => r.characterId === targetCharId) && sc.roster[0]) {
      setTargetCharId(sc.roster[0].characterId);
    }
  }, [sc, targetCharId]);

  if (!sc) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const charName = (cid: string): string => charById.get(cid)?.names[locale] ?? cid;
  const catById = new Map(catalog.reactor.catalysts.map((c) => [c.id, c]));
  const suitById = new Map(catalog.equipment.suits.map((su) => [su.suitId, su]));
  const motiveById = new Map<number, { readonly icon?: string | null; readonly rarity: number }>();
  for (const ch of catalog.characters) {
    for (const m of ch.motives) {
      if (!motiveById.has(m.motiveId)) {
        motiveById.set(m.motiveId, { icon: m.icon, rarity: m.rarity });
      }
    }
  }
  const mainEquipById = new Map<number, { readonly icon?: string | null; readonly rarity: number }>();
  for (const grp of catalog.equipment.mainGroups) {
    for (const [rarKey, v] of Object.entries(grp.variants)) {
      mainEquipById.set(v.equipId, { icon: grp.icon, rarity: Number(rarKey) || 5 });
    }
  }

  const renderCandidateIcons = (entry: LoadoutRankEntry) => {
    if (entry.category === 'motive') {
      const m = motiveById.get(Number(entry.itemId));
      return (
        <EntityIcon
          src={m?.icon}
          size={28}
          rarity={m?.rarity ?? 4}
          fit="contain"
          fallbackText={entry.label}
        />
      );
    }
    if (entry.category === 'suit') {
      const parts = entry.itemId.split('+').map((x) => Number(x)).filter((n) => Number.isFinite(n));
      if (parts.length >= 2) {
        return (
          <span class="csim-rank-icon-pair">
            {parts.slice(0, 2).map((sid) => {
              const su = suitById.get(sid);
              return (
                <EntityIcon
                  key={sid}
                  src={su?.icon}
                  size={24}
                  rarity={5}
                  fit="contain"
                  fallbackText={su?.names[locale] ?? '#'}
                />
              );
            })}
          </span>
        );
      }
      const su = suitById.get(parts[0] ?? Number(entry.itemId));
      return (
        <EntityIcon
          src={su?.icon}
          size={28}
          rarity={5}
          fit="contain"
          fallbackText={entry.label}
        />
      );
    }
    if (entry.category === 'main') {
      const mp = mainEquipById.get(Number(entry.itemId));
      return (
        <EntityIcon
          src={mp?.icon}
          size={28}
          rarity={mp?.rarity ?? mainRarityOverride}
          fit="contain"
          fallbackText={entry.label}
        />
      );
    }
    return null;
  };

  const handleRunRanking = () => {
    if (!targetCharId) return;
    const profile = profiles.find(p => 'box:' + p.id === motiveRefineOverride);
    const refineNum = /^[1-5]$/.test(motiveRefineOverride) ? Number(motiveRefineOverride) : undefined;
    void store.runLoadoutRanking(catalog, targetCharId, {
      motiveRefineOverride: refineNum,
      motiveBox: profile?.box,
      mixedBudget: expanded ? 512 : 3,
      mainRarityOverride,
    });
  };

  const activeEntries = rankRes?.byCategory[activeCat] ?? [];

  return (
    <div class="csim-stack" data-testid="loadout-rank-panel">
      {/* Section 1: Single-Character Loadout Ranking */}
      <section class="csim-card csim-rank-card">
        <div class="csim-card__head">
          <h3 class="csim-card__title">{s.rankHeading}</h3>
          <div class="csim-row-gap">
            {rankRunning ? (
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                onClick={() => store.cancelRankingOrCatalyst()}
              >
                {s.optStopBtn}
              </button>
            ) : (
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                disabled={!scenarioValid || !targetCharId}
                data-testid="rank-run-btn"
                onClick={handleRunRanking}
              >
                {s.rankRunBtn}
              </button>
            )}
          </div>
        </div>

        <div class="csim-rank-body csim-stack">
          <div class="csim-field-grid csim-field-grid--3">
            <label class="csim-field">
              <span>{s.rankTargetCharLabel}</span>
              <select
                data-testid="rank-char-select"
                value={targetCharId}
                onChange={(e) => setTargetCharId((e.target as HTMLSelectElement).value)}
              >
                {sc.roster.map((m) => (
                  <option key={m.characterId} value={m.characterId}>
                    {charName(m.characterId)}
                  </option>
                ))}
              </select>
            </label>
            <label class="csim-field">
              <span>{s.rankMotiveRefineLabel}</span>
              <select
                data-testid="rank-motive-source"
                value={motiveRefineOverride}
                onChange={(e) => setMotiveRefineOverride((e.target as HTMLSelectElement).value)}
              >
                <option value="current">{s.rankKeepCurrentRefine}</option>
                {profiles.map(profile => (
                  <option key={profile.id} value={'box:' + profile.id}>{s.boxProfileLabel} · {profile.name}</option>
                ))}
                <option value="1">R1</option>
                <option value="2">R2</option>
                <option value="3">R3</option>
                <option value="4">R4</option>
                <option value="5">R5</option>
              </select>
            </label>
            <label class="csim-field">
              <input type="checkbox" data-testid="rank-expanded" checked={expanded}
                onChange={e => setExpanded(e.currentTarget.checked)} />
              <span>{s.rankExpanded}</span>
            </label>
            <label class="csim-field">
              <span>{s.rankMainRarityLabel}</span>
              <select
                value={mainRarityOverride}
                onChange={(e) => setMainRarityOverride(Number((e.target as HTMLSelectElement).value) || 5)}
              >
                <option value={5}>5★</option>
                <option value={4}>4★</option>
                <option value={3}>3★</option>
              </select>
            </label>
          </div>

          {rankRunning && rankProg && (
            <div class="csim-callout csim-mono csim-subtext" role="status">
              {s.rankRunningFmt
                .replace('{done}', String(rankProg.completed))
                .replace('{total}', String(rankProg.total))}
            </div>
          )}

          {!rankRes && !rankRunning && <p class="csim-muted csim-subtext">{s.rankEmptyHint}</p>}

          {rankRes && (
            <>
              {/* Combined Optimal Loadout Callout */}
              {rankRes.combinedBest && (
                <div
                  class="csim-callout csim-row-between csim-rank-combined"
                  data-testid="rank-combined-best"
                >
                  <span class="csim-mono csim-subtext">
                    {s.rankCombinedSummaryFmt
                      .replace('{dps}', rankRes.combinedBest.teamDps.toLocaleString())
                      .replace('{delta}', fmtSignedPct(rankRes.combinedBest.teamDeltaPct))
                      .replace(
                        '{items}',
                        Object.values(rankRes.combinedBest.appliedItems).join(' + '),
                      )}
                  </span>
                  <div class="csim-row-gap">
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs"
                      onClick={() =>
                        store.previewOptimizerCandidate(
                          rankRes.combinedBest!.scenario,
                          s.rankApplyCombinedBtn,
                        )
                      }
                    >
                      {s.rankPreviewBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs csim-btn--brass"
                      data-testid="rank-apply-combined-btn"
                      onClick={() => store.applyOptimizerScenario(rankRes.combinedBest!.scenario)}
                    >
                      {s.rankApplyCombinedBtn}
                    </button>
                  </div>
                </div>
              )}

              {/* Category Tabs & Top-3 MC Verify */}
              <div class="csim-row-between csim-wrap">
                <nav class="csim-tabs csim-tabs--inline" role="tablist">
                  {(
                    [
                      ['motive', s.rankCatMotive],
                      ['suit', s.rankCatSuit],
                      ['main', s.rankCatMain],
                      ['enchant', s.rankCatEnchant],
                    ] as const
                  ).map(([catKey, label]) => (
                    <button
                      key={catKey}
                      type="button"
                      role="tab"
                      aria-selected={activeCat === catKey}
                      class={`csim-tab ${activeCat === catKey ? 'is-active' : ''}`}
                      data-testid={`rank-tab-${catKey}`}
                      onClick={() => setActiveCat(catKey)}
                    >
                      {label} ({rankRes.byCategory[catKey].length})
                    </button>
                  ))}
                </nav>
                <div class="csim-row-gap">
                  <span data-testid="rank-coverage" class="csim-mono csim-muted csim-subtext">
                    {s.rankCoverageFmt
                      .replace('{layouts}', String(rankRes.layoutsChecked))
                      .replace('{possible}', String(rankRes.suitLayouts))
                      .replace('{unique}', String(rankRes.byCategory.suit.length))
                      .replace('{tested}', String(rankRes.combinationsEvaluated))
                      .replace('{count}', String(rankRes.combinationCount))
                      .replace('{total}', String(rankRes.totalCandidates))} · {rankRes.elapsedMs.toFixed(0)}ms
                  </span>
                  <button
                    type="button"
                    class="csim-btn csim-btn--xs"
                    disabled={rankMcRunning || activeEntries.length === 0}
                    data-testid="rank-mc-verify-btn"
                    onClick={() => void store.verifyLoadoutTop3Mc(activeEntries, 200)}
                  >
                    {rankMcRunning ? s.rankMcRunningShort : s.rankMcVerifyBtn}
                  </button>
                </div>
              </div>

              {/* Ranked Table */}
              <div class="csim-table-scroll">
                <table class="csim-table" data-testid="rank-results-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{s.rankColItem}</th>
                      <th>{s.rankColTeamDps}</th>
                      <th>{s.rankColTeamDelta}</th>
                      <th>{s.rankColPersonalDelta}</th>
                      <th>{s.rankColStatus}</th>
                      <th>{s.rankColAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeEntries.map((entry, idx) => {
                      const mc = rankMcMap[entry.id];
                      return (
                        <tr
                          key={entry.id}
                          class={entry.isCurrent ? 'is-highlight' : ''}
                          data-testid={`rank-row-${activeCat}-${idx}`}
                        >
                          <td class="csim-mono">{idx + 1}</td>
                          <td>
                            <div class="csim-actor-cell csim-wrap">
                              {renderCandidateIcons(entry)}
                              <strong>{entry.label}</strong>
                              {entry.isCurrent && (
                                <span class="csim-badge csim-badge--brass">{s.rankCurrentBadge}</span>
                              )}
                              {entry.isMixedSuit && (
                                <span class="csim-badge">{s.rankMixedBadge}</span>
                              )}
                            </div>
                            {mc && (
                              <div class="csim-mono csim-subtext csim-muted">
                                {s.rankMcBadgeFmt
                                  .replace('{mean}', Math.round(mc.meanDps).toLocaleString())
                                  .replace('{p5}', Math.round(mc.p5Dps).toLocaleString())
                                  .replace('{p95}', Math.round(mc.p95Dps).toLocaleString())}
                              </div>
                            )}
                          </td>
                          <td class="csim-mono">{entry.teamDps.toLocaleString()}</td>
                          <td
                            class={`csim-mono ${
                              entry.teamDeltaPct > 0.05
                                ? 'csim-delta-pos'
                                : entry.teamDeltaPct < -0.05
                                  ? 'csim-delta-neg'
                                  : ''
                            }`}
                          >
                            {fmtSignedPct(entry.teamDeltaPct)}
                          </td>
                          <td class="csim-mono">{fmtSignedPct(entry.personalDeltaPct)}</td>
                          <td>
                            {entry.cycleSustainable === false ? (
                              <span class="csim-badge csim-badge--crimson">
                                {s.rankCycleBrokenBadge}
                              </span>
                            ) : !entry.isLegal ? (
                              <span class="csim-badge csim-badge--crimson">
                                {s.rankRejectBadgeFmt.replace('{n}', String(entry.rejectedCommands))}
                              </span>
                            ) : (
                              <span class="csim-badge csim-badge--ok">{s.rankOkBadge}</span>
                            )}
                          </td>
                          <td>
                            <div class="csim-row-gap">
                              <button
                                type="button"
                                class="csim-btn csim-btn--ghost csim-btn--xs"
                                onClick={() =>
                                  store.previewOptimizerCandidate(entry.scenario, entry.label)
                                }
                              >
                                {s.rankPreviewBtn}
                              </button>
                              <button
                                type="button"
                                class="csim-btn csim-btn--xs csim-btn--brass"
                                data-testid={`rank-apply-${activeCat}-${idx}`}
                                onClick={() => store.applyOptimizerScenario(entry.scenario)}
                              >
                                {s.rankApplyBtn}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Section 2: Team Reactor Catalyst Optimizer */}
      {!compact && catalog.reactor.catalysts.length > 0 && (
        <section class="csim-card csim-rank-card" data-testid="catalyst-optimizer-panel">
          <div class="csim-card__head">
            <h3 class="csim-card__title">{s.catOptHeading}</h3>
            {catOptRunning ? (
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                onClick={() => store.cancelRankingOrCatalyst()}
              >
                {s.optStopBtn}
              </button>
            ) : (
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                disabled={!scenarioValid}
                data-testid="catalyst-opt-run-btn"
                onClick={() => void store.runCatalystOptimizer(catalog)}
              >
                {s.catOptRunBtn}
              </button>
            )}
          </div>
          <div class="csim-rank-body csim-stack">
            {catOptRunning && <p class="csim-muted csim-subtext">{s.catOptRunning}</p>}
            {!catOptRes && !catOptRunning && (
              <p class="csim-muted csim-subtext">{s.catOptEmptyHint}</p>
            )}
            {catOptRes && (
              <div class="csim-stack csim-stack--tight" data-testid="catalyst-opt-result">
                <div class="csim-row-between csim-wrap">
                  <span class="csim-mono csim-subtext">
                    {s.catOptSummaryFmt
                      .replace('{dps}', catOptRes.best.teamDps.toLocaleString())
                      .replace('{delta}', fmtSignedPct(catOptRes.best.deltaPct))
                      .replace('{power}', String(catOptRes.best.totalPower))
                      .replace(
                        '{cap}',
                        catOptRes.maxTeamPower === 0 ? '∞' : String(catOptRes.maxTeamPower),
                      )
                      .replace('{evals}', String(catOptRes.totalEvaluations))
                      .replace('{ms}', String(Math.round(catOptRes.elapsedMs)))}
                  </span>
                  <div class="csim-row-gap">
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs"
                      onClick={() =>
                        store.previewOptimizerCandidate(catOptRes.best.scenario, s.catOptHeading)
                      }
                    >
                      {s.catOptPreviewBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--xs csim-btn--brass"
                      data-testid="catalyst-opt-apply-btn"
                      onClick={() => store.applyOptimizerScenario(catOptRes.best.scenario)}
                    >
                      {s.catOptApplyBtn}
                    </button>
                  </div>
                </div>
                <div class="csim-catopt-grid">
                  {sc.roster.map((m) => {
                    const ch = charById.get(m.characterId);
                    const assigned = catOptRes.best.equippedByCharacter[m.characterId] ?? [];
                    return (
                      <div key={m.characterId} class="csim-subcard">
                        <div class="csim-actor-cell">
                          <EntityIcon
                            src={ch?.avatar}
                            size={24}
                            rarity={ch?.rarity}
                            fallbackText={charName(m.characterId)}
                          />
                          <strong class="csim-equip-sublabel">{charName(m.characterId)}</strong>
                          <ElementBadge
                            elementId={ch?.elementId}
                            catalog={catalog}
                            locale={locale}
                            iconOnly
                          />
                        </div>
                        <div class="csim-row-gap csim-wrap">
                          {assigned.length === 0 ? (
                            <span class="csim-muted csim-subtext">{s.reactorNone}</span>
                          ) : (
                            assigned.map((cid) => {
                              const cat = catById.get(cid);
                              return (
                                <span key={cid} class="csim-badge csim-badge--brass csim-cat-pill">
                                  {cat?.icon && (
                                    <EntityIcon
                                      src={cat.icon}
                                      size={18}
                                      rarity={cat.rarity}
                                      fit="contain"
                                      fallbackText={cat.names[locale]}
                                    />
                                  )}
                                  <span>{cat?.names[locale] ?? `#${cid}`}</span>
                                </span>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
