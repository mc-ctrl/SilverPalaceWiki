/**
 * Silver Palace Combat Simulator — Contribution Summary & Action Drilldown Tab (Phase A4 / B1)
 */

import { useState } from 'preact/hooks';
import { formatContributionCsv } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { formatSkillDisplayName, isZhLocale, resolveSkillIconPath } from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly actorLabel: (id: string) => string;
}

export function ContributionTab({ store, catalog, actorLabel }: Props) {
  const [contribExcludeStun, setContribExcludeStun] = useState(false);
  const [contribActionMode, setContribActionMode] = useState<'share' | 'rate'>('share');
  const [selectedContribActorId, setSelectedContribActorId] = useState<string | null>(null);

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const isZh = isZhLocale(locale);
  const contrib = res?.contribution;
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

  if (!res || !contrib) {
    return <p class="csim-empty csim-pad">{s.contribEmpty}</p>;
  }

  const baseContrib = res.abComparison?.baselineContribution;
  const activeActorId =
    selectedContribActorId &&
    contrib.actors.some((a) => a.characterId === selectedContribActorId)
      ? selectedContribActorId
      : (contrib.actors.reduce(
          (best, cur) =>
            !best || cur.totalPopupDamage > best.totalPopupDamage ? cur : best,
          contrib.actors[0],
        )?.characterId ?? null);
  const selectedActor = contrib.actors.find((a) => a.characterId === activeActorId) ?? null;

  const fmtErVal = (v: number | null | undefined): string => {
    if (v === undefined) return '—';
    if (v === null) return s.contribErImpossible;
    return `${v.toFixed(1)}%`;
  };

  const fmtDelta = (cur: number, prev: number | undefined): string | null => {
    if (prev === undefined) return null;
    const diff = cur - prev;
    if (Math.abs(diff) < 1e-6) return null;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${Math.round(diff).toLocaleString()}`;
  };

  const handleExportCsv = () => {
    const csv = formatContributionCsv(contrib, {
      resolveCharacterName: (cid) => actorLabel(cid),
      resolveSkillName: (cid, skid) =>
        formatSkillDisplayName(cid, skid, catalog, locale) || skid,
    });
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silver-palace-contribution-${res.fingerprint.slice(0, 8)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const teamDmgDelta = fmtDelta(contrib.totalPopupDamage, baseContrib?.totalPopupDamage);
  const teamDpsDelta = fmtDelta(contrib.teamDps, baseContrib?.teamDps);

  return (
    <div class="csim-stack csim-pad" data-testid="contribution-panel">
      <div class="csim-contrib-kpis">
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamTotalDmg}</span>
          <strong class="csim-mono">
            {contrib.totalPopupDamage.toLocaleString()}
            {teamDmgDelta && (
              <small
                class={`csim-delta ${contrib.totalPopupDamage >= (baseContrib?.totalPopupDamage ?? 0) ? 'is-pos' : 'is-neg'}`}
              >
                {' '}
                ({teamDmgDelta})
              </small>
            )}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {isZh ? '直伤' : 'Direct'} {contrib.directDamage.toLocaleString()} ·{' '}
            {isZh ? '谐振' : 'Res.'} {contrib.resonanceDamage.toLocaleString()}
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamDps}</span>
          <strong class="csim-mono">
            {contrib.teamDps.toFixed(1)}/s
            {teamDpsDelta && (
              <small
                class={`csim-delta ${contrib.teamDps >= (baseContrib?.teamDps ?? 0) ? 'is-pos' : 'is-neg'}`}
              >
                {' '}
                ({teamDpsDelta})
              </small>
            )}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {(contrib.durationMs / 1000).toFixed(2)}s
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamStunWindow}</span>
          <strong class="csim-mono">
            {contrib.stunWindowDamage.toLocaleString()}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {(contrib.stunWindowMs / 1000).toFixed(2)}s ·{' '}
            {isZh ? '总削韧' : 'Stun'} {contrib.totalStunApplied.toFixed(1)}
          </span>
        </div>
        <div class="csim-contrib-kpi">
          <span class="csim-muted">{s.contribTeamResonance}</span>
          <strong class="csim-mono">
            {contrib.resonanceDamage.toLocaleString()}
          </strong>
          <span class="csim-muted csim-subtext csim-mono">
            {isZh ? '总积蓄' : 'Gauge'} {contrib.totalResonanceGain.toFixed(1)}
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
        <div class="csim-row-gap">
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
        </div>
      </div>

      <div class="csim-table-wrap csim-res-table-wrap">
        <table class="csim-table" data-testid="contrib-actor-table">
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
            {contrib.actors.map((actor) => {
              const isSel = actor.characterId === activeActorId;
              const baseActor = baseContrib?.actors.find(
                (x) => x.characterId === actor.characterId,
              );
              const dmgVal = contribExcludeStun
                ? actor.normalWindowDamage
                : actor.totalPopupDamage;
              const dpsVal = contribExcludeStun ? actor.dpsNormalField : actor.dpsOnField;
              const fieldSec = (
                (contribExcludeStun ? actor.normalFieldMs : actor.fieldMs) / 1000
              ).toFixed(2);
              const stunRate = contribExcludeStun
                ? actor.stunPerSecNormalField
                : actor.stunPerSecOnField;
              const dmgDelta = fmtDelta(
                dmgVal,
                baseActor
                  ? contribExcludeStun
                    ? baseActor.normalWindowDamage
                    : baseActor.totalPopupDamage
                  : undefined,
              );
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
                  onClick={() => setSelectedContribActorId(actor.characterId)}
                >
                  <td>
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
                    </div>
                  </td>
                  <td class="csim-mono">
                    {fieldSec}s <span class="csim-muted">({actor.fieldSharePct.toFixed(1)}%)</span>
                  </td>
                  <td class="csim-mono">
                    <div>
                      <strong>{dmgVal.toLocaleString()}</strong>
                      {dmgDelta && (
                        <small
                          class={`csim-delta ${dmgDelta.startsWith('+') ? 'is-pos' : 'is-neg'}`}
                        >
                          {' '}
                          ({dmgDelta})
                        </small>
                      )}
                    </div>
                    <div class="csim-muted csim-subtext">
                      {actor.directDamage.toLocaleString()} / {actor.resonanceDamage.toLocaleString()}
                    </div>
                  </td>
                  <td class="csim-mono">{actor.damageSharePct.toFixed(1)}%</td>
                  <td class="csim-mono">{dpsVal.toFixed(1)}/s</td>
                  <td class="csim-mono">
                    <div>{actor.stunApplied.toFixed(1)}</div>
                    <div class="csim-muted csim-subtext">{stunRate.toFixed(1)}/s</div>
                  </td>
                  <td class="csim-mono">
                    <div>{actor.resonanceGain.toFixed(1)}</div>
                    {actor.resonanceProcsOwned > 0 && (
                      <div class="csim-muted csim-subtext">×{actor.resonanceProcsOwned}</div>
                    )}
                  </td>
                  <td class="csim-mono">
                    {ue.ultCasts === 0 && !ue.hasInsufficientUltRejection ? (
                      <span class="csim-muted">{s.contribErUnused}</span>
                    ) : (
                      <div class="csim-er-cell">
                        <span>
                          {s.contribErSingleShort} <b>{fmtErVal(ue.minimumSinglePct)}</b> ·{' '}
                          {s.contribErLoopShort} <b>{fmtErVal(ue.minimumLoopPct)}</b>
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

      {selectedActor && (
        <div class="csim-stack csim-stack--tight" data-testid="contrib-action-drilldown">
          <h4 class="csim-section-label">
            {s.contribActionHeadingFmt.replace(
              '{actor}',
              actorLabel(selectedActor.characterId),
            )}
          </h4>
          <div class="csim-table-wrap csim-res-table-wrap">
            <table class="csim-table">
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
                {selectedActor.actions.map((act) => {
                  const dmgVal = contribExcludeStun
                    ? act.normalWindowDamage
                    : act.totalPopupDamage;
                  const fieldSec = (
                    (contribExcludeStun ? act.normalFieldMs : act.fieldMs) / 1000
                  ).toFixed(2);
                  const label =
                    formatSkillDisplayName(
                      selectedActor.characterId,
                      act.skillId,
                      catalog,
                      locale,
                    ) || act.skillId;
                  const skIcon = resolveSkillIconPath(
                    charById.get(selectedActor.characterId),
                    act.skillId,
                  );
                  return (
                    <tr key={act.skillId}>
                      <td>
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
                            <div>{label}</div>
                            <div class="csim-muted csim-subtext csim-mono">{act.skillId}</div>
                          </div>
                        </div>
                      </td>
                      <td class="csim-mono">
                        {act.casts} / {act.hits}
                      </td>
                      <td class="csim-mono">{fieldSec}s</td>
                      <td class="csim-mono">{dmgVal.toLocaleString()}</td>
                      <td class="csim-mono">{act.stunApplied.toFixed(1)}</td>
                      <td class="csim-mono">{act.resonanceGain.toFixed(1)}</td>
                      <td class="csim-mono">
                        {contribActionMode === 'share' ? (
                          <span>
                            {act.damageSharePct.toFixed(1)}% · {act.stunSharePct.toFixed(1)}% ·{' '}
                            {act.resonanceSharePct.toFixed(1)}%
                          </span>
                        ) : (
                          <span>
                            {act.dpsOnField.toFixed(0)}/s · {act.stunPerSecOnField.toFixed(1)}/s ·{' '}
                            {act.resonancePerSecOnField.toFixed(1)}/s
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
