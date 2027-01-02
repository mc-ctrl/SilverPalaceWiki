/**
 * Silver Palace Combat Simulator — Contribution Summary & Action Drilldown Tab (Phase A4 / B1 / Batch 5)
 */

import { useState } from 'preact/hooks';
import {
  formatAbComparisonCsv,
  formatContributionCsv,
  type AbErCellState,
  type AbErDelta,
  type AbNumericDelta,
  type AbRowPresence,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatElementName,
  formatResourcePoolLabel,
  formatSkillDisplayName,
  formatTargetDisplayName,
  isZhLocale,
  resolveSkillIconPath,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly actorLabel: (id: string) => string;
}

function renderDeltaChip(
  d: AbNumericDelta | undefined,
  opts?: { readonly digits?: number; readonly suffix?: string; readonly integer?: boolean },
) {
  if (!d || d.delta === null) return null;
  const digits = opts?.digits ?? 1;
  const suffix = opts?.suffix ?? '';
  const sign = d.delta > 0 ? '+' : '';
  const formatted = opts?.integer
    ? `${sign}${Math.round(d.delta).toLocaleString()}${suffix}`
    : `${sign}${d.delta.toFixed(digits)}${suffix}`;
  const cls =
    Math.abs(d.delta) < 1e-6 ? 'csim-muted' : d.delta > 0 ? 'csim-delta is-pos' : 'csim-delta is-neg';
  return <small class={cls}> ({formatted})</small>;
}

function renderPresenceBadge(presence: AbRowPresence, onlyA: string, onlyB: string) {
  if (presence === 'only_a') {
    return <span class="csim-badge csim-badge--warn">{onlyA}</span>;
  }
  if (presence === 'only_b') {
    return <span class="csim-badge csim-badge--ok">{onlyB}</span>;
  }
  return null;
}

function formatErStateVal(
  state: AbErCellState,
  val: number | null,
  unusedLabel: string,
  impossibleLabel: string,
  absentLabel: string,
): string {
  if (state === 'absent') return absentLabel;
  if (state === 'unused') return unusedLabel;
  if (state === 'impossible') return impossibleLabel;
  return val !== null ? `${val.toFixed(1)}%` : '—';
}

function renderErDeltaChip(er: AbErDelta | undefined) {
  if (!er || er.delta === null || Math.abs(er.delta) < 1e-6) return null;
  const sign = er.delta > 0 ? '+' : '';
  // Lower ER requirement is better (green), higher ER requirement is worse (red)
  const cls = er.delta < 0 ? 'csim-delta is-pos' : 'csim-delta is-neg';
  return <small class={cls}> ({sign}{er.delta.toFixed(1)}%)</small>;
}

export function ContributionTab({ store, catalog, actorLabel }: Props) {
  const [contribExcludeStun, setContribExcludeStun] = useState(false);
  const [contribActionMode, setContribActionMode] = useState<'share' | 'rate'>('share');
  const [selectedContribActorId, setSelectedContribActorId] = useState<string | null>(null);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const zh = isZhLocale(locale);
  const contrib = res?.contribution;
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

  if (!res || !contrib) {
    return <p class="csim-empty csim-pad">{s.contribEmpty}</p>;
  }

  const abReport = res.abComparison?.report;
  const abActorById = new Map((abReport?.actors ?? []).map((a) => [a.characterId, a]));

  // Union of actor IDs (B actors first, then A-only removed actors when A/B is active)
  const displayActorIds: readonly string[] = abReport
    ? abReport.actors.map((a) => a.characterId)
    : contrib.actors.map((a) => a.characterId);
  const curActorById = new Map(contrib.actors.map((a) => [a.characterId, a]));

  const activeActorId =
    selectedContribActorId && displayActorIds.includes(selectedContribActorId)
      ? selectedContribActorId
      : (contrib.actors.reduce(
          (best, cur) =>
            !best || cur.totalPopupDamage > best.totalPopupDamage ? cur : best,
          contrib.actors[0],
        )?.characterId ?? displayActorIds[0] ?? null);
  const selectedActor = activeActorId ? (curActorById.get(activeActorId) ?? null) : null;
  const selectedAbActor = activeActorId ? (abActorById.get(activeActorId) ?? null) : null;

  const fmtErVal = (v: number | null | undefined): string => {
    if (v === undefined) return '—';
    if (v === null) return s.contribErImpossible;
    return `${v.toFixed(1)}%`;
  };

  const downloadCsv = (csv: string, filename: string) => {
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = formatContributionCsv(contrib, {
      resolveCharacterName: (cid) => actorLabel(cid),
      resolveSkillName: (cid, skid) =>
        formatSkillDisplayName(cid, skid, catalog, locale) || skid,
    });
    downloadCsv(csv, `silver-palace-contribution-${res.fingerprint.slice(0, 8)}.csv`);
  };

  const handleExportAbCsv = () => {
    if (!abReport) return;
    const csv = formatAbComparisonCsv(abReport, {
      resolveCharacterName: (cid) => actorLabel(cid),
      resolveSkillName: (cid, skid) =>
        formatSkillDisplayName(cid, skid, catalog, locale) || skid,
      resolveTargetName: (tid) => formatTargetDisplayName(tid, catalog, locale, sc),
      resolveBuffName: (bid) => {
        const meta = catalog.buffLabels?.[String(bid)];
        return meta ? (zh ? meta.zh : meta.en) : `#${bid}`;
      },
      resolvePoolName: (pool) => formatResourcePoolLabel(pool, s),
      resolveElementName: (el) => formatElementName(el, locale),
    });
    downloadCsv(csv, `silver-palace-ab-comparison-${res.fingerprint.slice(0, 8)}.csv`);
  };

  const teamTotalDmg = contribExcludeStun ? contrib.normalWindowDamage : contrib.totalPopupDamage;
  const teamTotalDmgDelta = contribExcludeStun
    ? abReport?.team.normalWindowDamage
    : abReport?.team.totalPopupDamage;
  const teamDpsVal = contribExcludeStun
    ? contrib.normalWindowMs > 1e-6
      ? (contrib.normalWindowDamage * 1000) / contrib.normalWindowMs
      : 0
    : contrib.teamDps;
  const teamDpsDelta = contribExcludeStun
    ? abReport?.team.normalTeamDps
    : abReport?.team.teamDps;

  return (
    <div class="csim-stack csim-pad" data-testid="contribution-panel">
      <div class="csim-contrib-kpis">
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamTotalDmg}</span>
          <strong class="csim-mono">
            {teamTotalDmg.toLocaleString()}
            {renderDeltaChip(teamTotalDmgDelta, { integer: true })}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {s.contribDirectShort} {contrib.directDamage.toLocaleString()}
            {renderDeltaChip(abReport?.team.directDamage, { integer: true })} ·{' '}
            {s.contribResShort} {contrib.resonanceDamage.toLocaleString()}
            {renderDeltaChip(abReport?.team.resonanceDamage, { integer: true })}
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamDps}</span>
          <strong class="csim-mono">
            {teamDpsVal.toFixed(1)}/s
            {renderDeltaChip(teamDpsDelta, { digits: 1, suffix: '/s' })}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {((contribExcludeStun ? contrib.normalWindowMs : contrib.durationMs) / 1000).toFixed(2)}s
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamStunWindow}</span>
          <strong class="csim-mono">
            {contrib.stunWindowDamage.toLocaleString()}
            {renderDeltaChip(abReport?.team.stunWindowDamage, { integer: true })}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {(contrib.stunWindowMs / 1000).toFixed(2)}s · {s.contribTotalStunShort}{' '}
            {contrib.totalStunApplied.toFixed(1)}
            {renderDeltaChip(abReport?.team.totalStunApplied, { digits: 1 })}
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamResonance}</span>
          <strong class="csim-mono">
            {contrib.resonanceDamage.toLocaleString()}
            {renderDeltaChip(abReport?.team.resonanceDamage, { integer: true })}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {s.contribTotalGaugeShort} {contrib.totalResonanceGain.toFixed(1)}
            {renderDeltaChip(abReport?.team.totalResonanceGain, { digits: 1 })}
          </span>
        </div>
      </div>

      <div class="csim-row-between csim-contrib-toolbar">
        <label class="csim-checkbox">
          <input
            type="checkbox"
            checked={contribExcludeStun}
            data-testid="contrib-exclude-stun"
            onChange={(e) =>
              setContribExcludeStun((e.target as HTMLInputElement).checked)
            }
          />
          <span>{s.contribExcludeStunToggle}</span>
        </label>
        <div class="csim-row-gap csim-wrap">
          <div class="csim-seg-group" role="group">
            <button
              type="button"
              class={`csim-btn csim-btn--xs ${contribActionMode === 'share' ? 'csim-btn--brass' : 'csim-btn--ghost'}`}
              onClick={() => setContribActionMode('share')}
            >
              {s.contribActionModeShare}
            </button>
            <button
              type="button"
              class={`csim-btn csim-btn--xs ${contribActionMode === 'rate' ? 'csim-btn--brass' : 'csim-btn--ghost'}`}
              onClick={() => setContribActionMode('rate')}
            >
              {s.contribActionModeRate}
            </button>
          </div>
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            data-testid="contrib-export-csv"
            onClick={handleExportCsv}
          >
            {s.contribExportCsvBtn}
          </button>
          {abReport && (
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              data-testid="contrib-export-ab-csv"
              onClick={handleExportAbCsv}
            >
              {s.contribExportAbCsvBtn}
            </button>
          )}
        </div>
      </div>

      <div class="csim-table-wrap csim-res-table-wrap">
        <table class="csim-table csim-res-table" data-testid="contrib-actor-table">
          <thead>
            <tr>
              <th>{s.contribColCharacter}</th>
              <th>{s.contribColFieldSec}</th>
              <th>{s.contribColDamage}</th>
              <th>{s.contribColShare}</th>
              <th>{s.contribColDps}</th>
              <th>{s.contribColStun}</th>
              <th>{s.contribColResonance}</th>
              <th>{s.contribColErMin}</th>
            </tr>
          </thead>
          <tbody>
            {displayActorIds.map((cid) => {
              const actor = curActorById.get(cid) ?? null;
              const abRow = abActorById.get(cid);
              const presence: AbRowPresence = abRow?.presence ?? 'both';
              const isSel = cid === activeActorId;

              if (!actor && abRow) {
                // Only present in Baseline A (absent in Active B) — strictly distinguished from 0!
                const aDmg = contribExcludeStun ? abRow.normalWindowDamage.a : abRow.totalPopupDamage.a;
                const aShare = contribExcludeStun ? abRow.normalDamageSharePct.a : abRow.damageSharePct.a;
                const aField = contribExcludeStun ? abRow.normalFieldSec.a : abRow.fieldSec.a;
                const aDps = contribExcludeStun ? abRow.dpsNormalField.a : abRow.dpsOnField.a;
                return (
                  <tr
                    key={cid}
                    class={`csim-clickable-row is-muted ${isSel ? 'is-selected' : ''}`}
                    data-testid={`contrib-actor-row-${cid}`}
                    data-ab-presence="only_a"
                    onClick={() => setSelectedContribActorId(cid)}
                  >
                    <td class="csim-res-nowrap">
                      <div class="csim-actor-cell">
                        <EntityIcon
                          src={charById.get(cid)?.avatar}
                          size={24}
                          rarity={charById.get(cid)?.rarity}
                          fallbackText={actorLabel(cid)}
                        />
                        <strong>{actorLabel(cid)}</strong>
                        {renderPresenceBadge('only_a', s.abPresenceOnlyA, s.abPresenceOnlyB)}
                      </div>
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({s.abBaselineLabel} {aField !== null ? `${aField.toFixed(2)}s` : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({s.abBaselineLabel} {aDmg !== null ? aDmg.toLocaleString() : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({aShare !== null ? `${aShare.toFixed(1)}%` : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({aDps !== null ? `${aDps.toFixed(1)}/s` : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({abRow.stunApplied.a !== null ? abRow.stunApplied.a.toFixed(1) : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {s.abAbsentShort} ({abRow.resonanceGain.a !== null ? abRow.resonanceGain.a.toFixed(1) : '—'})
                    </td>
                    <td class="csim-mono csim-muted">
                      {formatErStateVal(
                        abRow.erMinLoop.aState,
                        abRow.erMinLoop.a,
                        s.contribErUnused,
                        s.contribErImpossible,
                        s.abAbsentShort,
                      )}
                    </td>
                  </tr>
                );
              }
              if (!actor) return null;

              const dmgVal = contribExcludeStun ? actor.normalWindowDamage : actor.totalPopupDamage;
              const shareVal = contribExcludeStun
                ? (abRow?.normalDamageSharePct.b ?? actor.damageSharePct)
                : actor.damageSharePct;
              const dpsVal = contribExcludeStun ? actor.dpsNormalField : actor.dpsOnField;
              const fieldSec = (
                (contribExcludeStun ? actor.normalFieldMs : actor.fieldMs) / 1000
              ).toFixed(2);
              const stunRate = contribExcludeStun
                ? actor.stunPerSecNormalField
                : actor.stunPerSecOnField;
              const ue = actor.ultimateEfficiency;
              const erShort =
                ue.hasInsufficientUltRejection ||
                (ue.minimumSinglePct !== undefined &&
                  (ue.minimumSinglePct === null ||
                    ue.currentErPct + 1e-6 < ue.minimumSinglePct)) ||
                (ue.minimumLoopPct !== undefined &&
                  (ue.minimumLoopPct === null ||
                    ue.currentErPct + 1e-6 < ue.minimumLoopPct));

              return (
                <tr
                  key={actor.characterId}
                  class={`csim-clickable-row ${isSel ? 'is-selected' : ''}`}
                  data-testid={`contrib-actor-row-${actor.characterId}`}
                  data-ab-presence={presence}
                  onClick={() => setSelectedContribActorId(actor.characterId)}
                >
                  <td class="csim-res-nowrap">
                    <div class="csim-actor-cell">
                      <EntityIcon
                        src={charById.get(actor.characterId)?.avatar}
                        size={24}
                        rarity={charById.get(actor.characterId)?.rarity}
                        fallbackText={actorLabel(actor.characterId)}
                      />
                      <strong>{actorLabel(actor.characterId)}</strong>
                      <ElementBadge
                        elementId={charById.get(actor.characterId)?.elementId}
                        catalog={catalog}
                        locale={locale}
                        iconOnly
                      />
                      {abReport && renderPresenceBadge(presence, s.abPresenceOnlyA, s.abPresenceOnlyB)}
                    </div>
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    {fieldSec}s <span class="csim-muted">({actor.fieldSharePct.toFixed(1)}%)</span>
                    {renderDeltaChip(
                      contribExcludeStun ? abRow?.normalFieldSec : abRow?.fieldSec,
                      { digits: 2, suffix: 's' },
                    )}
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    <div>
                      <strong>{dmgVal.toLocaleString()}</strong>
                      {renderDeltaChip(
                        contribExcludeStun ? abRow?.normalWindowDamage : abRow?.totalPopupDamage,
                        { integer: true },
                      )}
                    </div>
                    <div class="csim-muted csim-subtext">
                      {actor.directDamage.toLocaleString()} / {actor.resonanceDamage.toLocaleString()}
                    </div>
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    {shareVal.toFixed(1)}%
                    {renderDeltaChip(
                      contribExcludeStun ? abRow?.normalDamageSharePct : abRow?.damageSharePct,
                      { digits: 1, suffix: 'pp' },
                    )}
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    {dpsVal.toFixed(1)}/s
                    {renderDeltaChip(
                      contribExcludeStun ? abRow?.dpsNormalField : abRow?.dpsOnField,
                      { digits: 1, suffix: '/s' },
                    )}
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    <div>
                      {actor.stunApplied.toFixed(1)}
                      {renderDeltaChip(abRow?.stunApplied, { digits: 1 })}
                    </div>
                    <div class="csim-muted csim-subtext">
                      {stunRate.toFixed(1)}/s
                      {renderDeltaChip(
                        contribExcludeStun ? abRow?.stunPerSecNormalField : abRow?.stunPerSecOnField,
                        { digits: 1 },
                      )}
                    </div>
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    <div>
                      {actor.resonanceGain.toFixed(1)}
                      {renderDeltaChip(abRow?.resonanceGain, { digits: 1 })}
                    </div>
                    {actor.resonanceProcsOwned > 0 && (
                      <div class="csim-muted csim-subtext">
                        ×{actor.resonanceProcsOwned}
                        {renderDeltaChip(abRow?.resonanceProcsOwned, { integer: true })}
                      </div>
                    )}
                  </td>
                  <td class="csim-mono csim-res-nowrap">
                    {ue.ultCasts === 0 && !ue.hasInsufficientUltRejection ? (
                      <span class="csim-muted">{s.contribErUnused}</span>
                    ) : (
                      <div class="csim-er-cell">
                        <span>
                          {s.contribErSingleShort} <b>{fmtErVal(ue.minimumSinglePct)}</b>
                          {renderErDeltaChip(abRow?.erMinSingle)} · {s.contribErLoopShort}{' '}
                          <b>{fmtErVal(ue.minimumLoopPct)}</b>
                          {renderErDeltaChip(abRow?.erMinLoop)}
                        </span>
                        <span class="csim-muted csim-subtext">
                          {s.contribErCurrentShort} {ue.currentErPct.toFixed(1)}%
                          {erShort && (
                            <span class="csim-badge csim-badge--crimson csim-er-badge">
                              {s.contribErShortBadge}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {activeActorId && (selectedActor || selectedAbActor) && (
        <div class="csim-stack csim-stack--tight" data-testid="contrib-action-drilldown">
          <h4 class="csim-section-label">
            {s.contribActionHeadingFmt.replace('{actor}', actorLabel(activeActorId))}
          </h4>
          <div class="csim-table-wrap csim-res-table-wrap">
            <table class="csim-table csim-res-table">
              <thead>
                <tr>
                  <th>{s.contribColAction}</th>
                  <th>{s.contribColCasts}</th>
                  <th>{s.contribColFieldSec}</th>
                  <th>{s.contribColDamage}</th>
                  <th>{s.contribColStun}</th>
                  <th>{s.contribColResonance}</th>
                  <th>{s.contribColRateOrShare}</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const curActMap = new Map(
                    (selectedActor?.actions ?? []).map((a) => [a.skillId, a]),
                  );
                  const abActMap = new Map(
                    (selectedAbActor?.actions ?? []).map((a) => [a.skillId, a]),
                  );
                  const skillIds = selectedAbActor
                    ? selectedAbActor.actions.map((a) => a.skillId)
                    : (selectedActor?.actions ?? []).map((a) => a.skillId);

                  return skillIds.map((skillId) => {
                    const act = curActMap.get(skillId) ?? null;
                    const abAct = abActMap.get(skillId);
                    const label =
                      formatSkillDisplayName(activeActorId, skillId, catalog, locale) || skillId;
                    const skIcon = resolveSkillIconPath(charById.get(activeActorId), skillId);
                    if (!act && abAct) {
                      const aDmg = contribExcludeStun
                        ? abAct.normalWindowDamage.a
                        : abAct.totalPopupDamage.a;
                      return (
                        <tr key={skillId} class="is-muted" data-ab-presence="only_a">
                          <td class="csim-res-nowrap">
                            <div class="csim-actor-cell">
                              {skIcon && (
                                <EntityIcon
                                  src={skIcon}
                                  size={20}
                                  fit="contain"
                                  monoPlate
                                  fallbackText={label}
                                />
                              )}
                              <div>
                                <div>
                                  {label}{' '}
                                  {renderPresenceBadge('only_a', s.abPresenceOnlyA, s.abPresenceOnlyB)}
                                </div>
                                <div class="csim-muted csim-subtext csim-mono">{skillId}</div>
                              </div>
                            </div>
                          </td>
                          <td class="csim-mono csim-muted">
                            {s.abAbsentShort} ({abAct.casts.a ?? '—'} / {abAct.hits.a ?? '—'})
                          </td>
                          <td class="csim-mono csim-muted">
                            {s.abAbsentShort} (
                            {abAct.fieldSec.a !== null ? `${abAct.fieldSec.a.toFixed(2)}s` : '—'})
                          </td>
                          <td class="csim-mono csim-muted">
                            {s.abAbsentShort} ({aDmg !== null ? aDmg.toLocaleString() : '—'})
                          </td>
                          <td class="csim-mono csim-muted">
                            {s.abAbsentShort} (
                            {abAct.stunApplied.a !== null ? abAct.stunApplied.a.toFixed(1) : '—'})
                          </td>
                          <td class="csim-mono csim-muted">
                            {s.abAbsentShort} (
                            {abAct.resonanceGain.a !== null ? abAct.resonanceGain.a.toFixed(1) : '—'})
                          </td>
                          <td class="csim-mono csim-muted">{s.abAbsentShort}</td>
                        </tr>
                      );
                    }
                    if (!act) return null;
                    const dmgVal = contribExcludeStun
                      ? act.normalWindowDamage
                      : act.totalPopupDamage;
                    const fieldSec = (
                      (contribExcludeStun ? act.normalFieldMs : act.fieldMs) / 1000
                    ).toFixed(2);
                    return (
                      <tr key={act.skillId} data-ab-presence={abAct?.presence ?? 'both'}>
                        <td class="csim-res-nowrap">
                          <div class="csim-actor-cell">
                            {skIcon && (
                              <EntityIcon
                                src={skIcon}
                                size={20}
                                fit="contain"
                                monoPlate
                                fallbackText={label}
                              />
                            )}
                            <div>
                              <div>
                                {label}{' '}
                                {abReport &&
                                  abAct &&
                                  renderPresenceBadge(abAct.presence, s.abPresenceOnlyA, s.abPresenceOnlyB)}
                              </div>
                              <div class="csim-muted csim-subtext csim-mono">{act.skillId}</div>
                            </div>
                          </div>
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {act.casts} / {act.hits}
                          {renderDeltaChip(abAct?.hits, { integer: true })}
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {fieldSec}s
                          {renderDeltaChip(
                            contribExcludeStun ? abAct?.normalFieldSec : abAct?.fieldSec,
                            { digits: 2, suffix: 's' },
                          )}
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {dmgVal.toLocaleString()}
                          {renderDeltaChip(
                            contribExcludeStun ? abAct?.normalWindowDamage : abAct?.totalPopupDamage,
                            { integer: true },
                          )}
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {act.stunApplied.toFixed(1)}
                          {renderDeltaChip(abAct?.stunApplied, { digits: 1 })}
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {act.resonanceGain.toFixed(1)}
                          {renderDeltaChip(abAct?.resonanceGain, { digits: 1 })}
                        </td>
                        <td class="csim-mono csim-res-nowrap">
                          {contribActionMode === 'share' ? (
                            <span>
                              {act.damageSharePct.toFixed(1)}%
                              {renderDeltaChip(abAct?.damageSharePct, { digits: 1, suffix: 'pp' })} ·{' '}
                              {act.stunSharePct.toFixed(1)}% · {act.resonanceSharePct.toFixed(1)}%
                            </span>
                          ) : (
                            <span>
                              {act.dpsOnField.toFixed(0)}/s
                              {renderDeltaChip(abAct?.dpsOnField, { digits: 0 })} ·{' '}
                              {act.stunPerSecOnField.toFixed(1)}/s ·{' '}
                              {act.resonancePerSecOnField.toFixed(1)}/s
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
