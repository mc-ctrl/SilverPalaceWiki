/**
 * Silver Palace Combat Simulator — Lazy Worker Event Breakdown Drawer (Phase B1)
 */

import { DAMAGE_ROUTE, SIM_EVENT_KIND, type DamageBreakdown } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatSimStrings } from '../../../data/combatSimStrings';
import {
  buildRejectionGuidance,
  formatActorDisplayName,
  formatAttackSourceLabel,
  formatEventKindLabel,
  formatEventOutcomeHuman,
  formatSkillDisplayName,
  formatSourceAttrLabel,
  formatTargetDisplayName,
  type FormatterContext,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

function fmtSignedPct(ratio: number, digits = 1): string {
  const v = ratio * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

function formatTierSubNote(
  atkRatio: number,
  defSubRatio: number,
  s: CombatSimStrings,
  defRedLabel: string,
): string | null {
  const parts: string[] = [];
  if (Math.abs(atkRatio) > 1e-6) {
    parts.push(`${s.detailAtkShort} ${fmtSignedPct(atkRatio)}`);
  }
  if (Math.abs(defSubRatio) > 1e-6) {
    if (defSubRatio < 0) {
      parts.push(`${s.detailTargetVulnShort} ${fmtSignedPct(-defSubRatio)}`);
    } else {
      parts.push(`${defRedLabel} ${fmtSignedPct(-defSubRatio)}`);
    }
  }
  return parts.length > 0 ? parts.join(' / ') : null;
}

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly fmtCtx: FormatterContext;
}

export function EventDetailDrawer({ store, catalog, fmtCtx }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const selSeq = store.selectedEventSeq.value;
  const detail = store.eventDetail.value;
  const detailLoading = store.eventDetailLoading.value;

  const applyLegalFrameJump = (commandId: string, nextFrame: number) => {
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) =>
        c.id === commandId && c.anchor.type === 'relative'
          ? { ...c, anchor: { ...c.anchor, localFrame: nextFrame } }
          : c,
      ),
    }));
  };

  const renderDamageBreakdown = (bd: DamageBreakdown, sourceAttr?: string) => {
    const srcAttrTitle = formatSourceAttrLabel(sourceAttr, locale);
    if (bd.route === DAMAGE_ROUTE.Heal) {
      const totalHeal = bd.effectiveHeal + bd.overheal;
      return (
        <dl class="csim-dl">
          <dt>{s.detailRoute}</dt>
          <dd class="csim-mono">{s.detailRouteHeal}</dd>
          <dt>{srcAttrTitle}</dt>
          <dd class="csim-mono">{bd.sourceValue.toFixed(4)}</dd>
          <dt>{s.detailSkillMult}</dt>
          <dd class="csim-mono">
            ×{bd.effectiveScale.toFixed(4)}
            {Math.abs(bd.baseFlat) > 1e-6 ? ` + ${bd.baseFlat.toFixed(2)}` : ''}
            {bd.stacks > 1 ? ` × ${bd.stacks}` : ''}
          </dd>
          <dt>{s.detailHealOutBonus}</dt>
          <dd class="csim-mono">
            ×{(1 + bd.healerOutHealBonus).toFixed(4)} ({fmtSignedPct(bd.healerOutHealBonus)})
          </dd>
          <dt>{s.detailHealInBonus}</dt>
          <dd class="csim-mono">
            ×{(1 + bd.targetInHealBonus).toFixed(4)} ({fmtSignedPct(bd.targetInHealBonus)})
          </dd>
          <dt>{s.detailHealTotal}</dt>
          <dd class="csim-mono csim-highlight">{totalHeal.toFixed(2)}</dd>
          <dt>{s.detailHealSplit}</dt>
          <dd class="csim-mono">
            {bd.effectiveHeal.toFixed(2)} / {bd.overheal.toFixed(2)}
          </dd>
        </dl>
      );
    }

    const isTrueDmg = bd.route === DAMAGE_ROUTE.TrueDamage;
    const isDirectOrPursuit =
      bd.route === DAMAGE_ROUTE.Normal || bd.route === DAMAGE_ROUTE.Pursuit;
    const isResInstant = bd.route === DAMAGE_ROUTE.ResonanceInstant;
    const isResDot = bd.route === DAMAGE_ROUTE.ResonanceDot;
    const hasStateAndTier4 = isDirectOrPursuit || isResInstant;
    const flatTotal =
      bd.route === DAMAGE_ROUTE.Pursuit
        ? bd.baseFlat * bd.pursuitLevelCoeff + bd.extraFlat
        : bd.baseFlat + bd.extraFlat;
    const tier2Note = formatTierSubNote(bd.tier2AtkAdd, bd.tier2DefSub, s, s.detailTargetRedShort);
    const tier3Note = formatTierSubNote(bd.tier3AtkExtra, bd.tier3DefLess, s, s.detailTargetLessShort);
    const tier4Note = formatTierSubNote(bd.finalAtkRate, bd.finalDefSubRate, s, s.detailTargetFinalRedShort);
    const hasPartOrBlock =
      Math.abs(bd.partMult - 1) > 1e-6 ||
      Math.abs(bd.blockRemain - 1) > 1e-6 ||
      Math.abs(bd.partBreakBonus) > 1e-6 ||
      Math.abs(bd.difficultyMult - 1) > 1e-6;
    const elemResNote =
      Math.abs(bd.elemPen) > 1e-6 || Math.abs(bd.targetElemRes) > 1e-6
        ? `${s.detailPenShort} ${fmtSignedPct(bd.elemPen)} / ${s.detailResShort} ${(bd.targetElemRes * 100).toFixed(1)}%`
        : null;
    const resResNote =
      Math.abs(bd.resPen) > 1e-6 || Math.abs(bd.targetResRes) > 1e-6
        ? `${s.detailResPenShort} ${fmtSignedPct(bd.resPen)} / ${s.detailResResShort} ${(bd.targetResRes * 100).toFixed(1)}%`
        : null;

    return (
      <dl class="csim-dl">
        <dt>{s.detailRoute}</dt>
        <dd class="csim-mono">
          {bd.route === DAMAGE_ROUTE.Normal
            ? s.detailRouteNormal
            : bd.route === DAMAGE_ROUTE.Pursuit
              ? s.detailRoutePursuit
              : bd.route === DAMAGE_ROUTE.ResonanceInstant
                ? s.detailRouteResInstant
                : bd.route === DAMAGE_ROUTE.ResonanceDot
                  ? s.detailRouteResDot
                  : bd.route === DAMAGE_ROUTE.TrueDamage
                    ? s.detailRouteTrue
                    : bd.route}
        </dd>
        <dt data-testid="detail-source-attr-label">{srcAttrTitle}</dt>
        <dd class="csim-mono">{bd.sourceValue.toFixed(4)}</dd>
        {isDirectOrPursuit && (
          <>
            <dt>{s.detailDefMult}</dt>
            <dd class="csim-mono">
              ×{bd.defZone.toFixed(4)}
              {bd.ignoreDefRatio > 1e-6 && (
                <div class="csim-subtext csim-muted">
                  {s.detailIgnoreDefShort} {fmtSignedPct(bd.ignoreDefRatio)}
                </div>
              )}
            </dd>
          </>
        )}
        <dt>{s.detailSkillMult}</dt>
        <dd class="csim-mono">
          ×{bd.effectiveScale.toFixed(4)}
          {Math.abs(flatTotal) > 1e-6 && ` + ${flatTotal.toFixed(2)}`}
          {bd.route === DAMAGE_ROUTE.Pursuit && Math.abs(bd.pursuitLevelCoeff - 1) > 1e-6 && (
            <div class="csim-subtext csim-muted">
              {s.detailPursuitLvCoeff} ×{bd.pursuitLevelCoeff.toFixed(4)}
            </div>
          )}
          {(isResInstant || isResDot) && Math.abs(bd.resonanceLevelCoeff - 1) > 1e-6 && (
            <div class="csim-subtext csim-muted">
              {s.detailResLvCoeff} ×{bd.resonanceLevelCoeff.toFixed(4)}
            </div>
          )}
          {bd.stacks > 1 && (
            <div class="csim-subtext csim-muted">
              {s.detailStacksUnitFmt.replace('{n}', String(bd.stacks))}
            </div>
          )}
        </dd>
        {!isTrueDmg && (
          <>
            <dt>{s.detailDmgBonus}</dt>
            <dd class="csim-mono">
              ×{bd.tier2Mult.toFixed(4)}
              {tier2Note && <div class="csim-subtext csim-muted">{tier2Note}</div>}
            </dd>
            <dt>{s.detailDeepen}</dt>
            <dd class="csim-mono">
              ×{bd.tier3Mult.toFixed(4)}
              {tier3Note && <div class="csim-subtext csim-muted">{tier3Note}</div>}
            </dd>
            <dt>{s.detailResMult}</dt>
            <dd class="csim-mono">
              ×{bd.elemResMult.toFixed(4)}
              {elemResNote && <div class="csim-subtext csim-muted">{elemResNote}</div>}
            </dd>
          </>
        )}
        {isResDot && (
          <>
            <dt>{s.detailResResMult}</dt>
            <dd class="csim-mono">
              ×{bd.resResMult.toFixed(4)}
              {resResNote && <div class="csim-subtext csim-muted">{resResNote}</div>}
            </dd>
          </>
        )}
        {(isDirectOrPursuit || isResInstant || isResDot) && (
          <>
            <dt>{s.detailCritMult}</dt>
            <dd class="csim-mono">
              ×{(bd.critMult + bd.nonBreakBonus).toFixed(4)}{' '}
              ({bd.critTriggered ? s.detailCritTag : s.detailNonCritTag})
              {bd.nonBreakBonus > 1e-6 && (
                <div class="csim-subtext csim-muted">
                  {s.detailCritShort} ×{bd.critMult.toFixed(4)} + {s.detailNonBreakShort}{' '}
                  {bd.nonBreakBonus.toFixed(4)}
                </div>
              )}
            </dd>
          </>
        )}
        {hasStateAndTier4 && (
          <>
            <dt>{s.detailStateMult}</dt>
            <dd class="csim-mono">×{bd.stateMult.toFixed(4)}</dd>
          </>
        )}
        <dt>{s.detailShieldFlow}</dt>
        <dd class="csim-mono">
          {bd.preShieldDamage.toFixed(4)} → {bd.postShieldRemainder.toFixed(4)}
          {bd.shieldAbsorbed > 1e-6 && (
            <div class="csim-subtext csim-muted">
              {s.detailShieldAbsorbShort} -{bd.shieldAbsorbed.toFixed(2)}
            </div>
          )}
        </dd>
        {isResInstant && (
          <>
            <dt>{s.detailResResMult}</dt>
            <dd class="csim-mono">
              ×{bd.resResMult.toFixed(4)}
              {resResNote && <div class="csim-subtext csim-muted">{resResNote}</div>}
            </dd>
          </>
        )}
        {hasStateAndTier4 && (
          <>
            <dt>{s.detailFinalDmg}</dt>
            <dd class="csim-mono">
              ×{bd.finalMult.toFixed(4)}
              {Math.abs(bd.finalFlatNet) > 1e-6 &&
                ` ${bd.finalFlatNet >= 0 ? '+' : ''}${bd.finalFlatNet.toFixed(2)}`}
              {tier4Note && <div class="csim-subtext csim-muted">{tier4Note}</div>}
            </dd>
          </>
        )}
        {hasPartOrBlock && (
          <>
            <dt>{s.detailPartBlock}</dt>
            <dd class="csim-mono">
              ×{bd.partMult.toFixed(4)} / ×{bd.blockRemain.toFixed(4)}
              {Math.abs(bd.partBreakBonus) > 1e-6 ? ` + ${bd.partBreakBonus.toFixed(2)}` : ''}
              {Math.abs(bd.difficultyMult - 1) > 1e-6 ? ` · ×${bd.difficultyMult.toFixed(4)}` : ''}
            </dd>
          </>
        )}
        <dt>{s.detailRawVsPopup}</dt>
        <dd class="csim-mono csim-highlight">
          {bd.finalDamageRaw.toFixed(4)} → {bd.popupDamage.toLocaleString()}
        </dd>
        <dt>{s.detailShieldVsHp}</dt>
        <dd class="csim-mono">
          {bd.shieldAbsorbed.toFixed(2)} / {bd.actualHpLoss.toFixed(2)}
          {bd.overkillDamage > 1e-6 && (
            <div class="csim-subtext csim-muted">
              {s.detailOverkillShort} {bd.overkillDamage.toFixed(2)}
            </div>
          )}
          {bd.lockedAtOneHp && (
            <div class="csim-subtext csim-highlight">{s.detailLockedOneHpNote}</div>
          )}
        </dd>
      </dl>
    );
  };

  return (
    <aside class="csim-card csim-detail-card" aria-label={s.detailTitle} data-testid="event-detail-drawer">
      <header class="csim-card__head">
        <h3 class="csim-card__title">{s.detailTitle}</h3>
        {selSeq !== null && (
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            onClick={() => void store.selectEvent(null)}
          >
            {s.detailClose}
          </button>
        )}
      </header>
      <div class="csim-detail-body">
        {detailLoading ? (
          <p class="csim-empty">{s.detailLoading}</p>
        ) : !detail ? (
          <p class="csim-empty">{s.detailEmpty}</p>
        ) : (() => {
          const ev = detail.event;
          const de = detail.damageEntry;
          const isRej =
            ev.kind === SIM_EVENT_KIND.CommandRejected ||
            ev.kind === SIM_EVENT_KIND.CommandSkippedParentFailed;
          const rejInfo = isRej ? buildRejectionGuidance(ev, fmtCtx) : null;
          const matchedCmd = (de?.commandId ?? ev.commandId)
            ? sc?.commands.find((c) => c.id === (de?.commandId ?? ev.commandId))
            : undefined;
          const hitHeadline = de
            ? [
                formatActorDisplayName(de.actorId, catalog, locale, sc),
                de.source === 'direct'
                  ? formatSkillDisplayName(de.actorId, de.skillId, catalog, locale) ||
                    formatAttackSourceLabel(de.source, locale)
                  : formatAttackSourceLabel(de.source, locale),
                formatTargetDisplayName(de.targetId, catalog, locale, sc),
                s.detailSkillLvFmt.replace('{lv}', String(de.skillLevel)),
              ].join(' · ')
            : null;

          return (
            <div class="csim-stack">
              <div class="csim-detail-meta csim-mono">
                <span>#{ev.seq}</span>
                <span>{formatEventKindLabel(ev.kind, locale)}</span>
                <span>
                  F{ev.frame}
                  {ev.actorLocalFrame !== null ? ` (L${ev.actorLocalFrame})` : ''} · W:
                  {ev.worldMs}ms / C:{ev.combatMs}ms
                </span>
              </div>

              {hitHeadline && (
                <div class="csim-row-between csim-detail-headline" data-testid="detail-hit-headline">
                  <strong>{hitHeadline}</strong>
                  {matchedCmd && (
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      data-testid="detail-jump-cmd-btn"
                      onClick={() => {
                        store.selectedCommandId.value = matchedCmd.id;
                      }}
                    >
                      {s.detailJumpToCommand}
                    </button>
                  )}
                </div>
              )}

              {rejInfo && (
                <div
                  class="csim-callout csim-callout--warn csim-stack csim-stack--tight"
                  data-testid="detail-rejection-guidance"
                >
                  <strong>{rejInfo.summary}</strong>
                  <span class="csim-subtext">{rejInfo.reasonLabel}</span>
                  {rejInfo.suggestedLocalFrame !== null && rejInfo.commandId && (
                    <div>
                      <button
                        type="button"
                        class="csim-btn csim-btn--brass csim-btn--xs"
                        data-testid="detail-jump-legal-frame-btn"
                        onClick={() =>
                          applyLegalFrameJump(rejInfo.commandId!, rejInfo.suggestedLocalFrame!)
                        }
                      >
                        {s.detailJumpToLegalFrameFmt.replace(
                          '{frame}',
                          String(rejInfo.suggestedLocalFrame),
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!rejInfo && ev.reasonCode && (
                <div class="csim-callout csim-callout--warn">
                  <span>{s.reasons[ev.reasonCode] ?? formatEventOutcomeHuman(ev, fmtCtx)}</span>
                </div>
              )}

              {de && renderDamageBreakdown(de.breakdown, de.sourceAttr)}

              {!de && !rejInfo && (
                <p class="csim-detail-summary">{formatEventOutcomeHuman(ev, fmtCtx)}</p>
              )}

              <div class="csim-neighbors" data-testid="detail-neighbors">
                <span class="csim-section-label">{s.detailNeighbors}</span>
                <ul>
                  {detail.neighbors.map((nb) => (
                    <li key={nb.seq} class={nb.seq === ev.seq ? 'is-current' : ''}>
                      <span class="csim-mono">#{nb.seq} F{nb.frame}</span>{' '}
                      {formatEventKindLabel(nb.kind, locale)} ·{' '}
                      {formatEventOutcomeHuman(nb, fmtCtx)}
                    </li>
                  ))}
                </ul>
              </div>

              <details class="csim-tech-details" data-testid="detail-tech-details">
                <summary class="csim-subtext csim-muted">{s.detailTechDetails}</summary>
                <div class="csim-mono csim-subtext csim-muted">
                  #{ev.seq}
                  {ev.commandId ? ` · cmd=${ev.commandId}` : ''}
                  {ev.skillId ? ` · skill=${ev.skillId}` : ''}
                  {de?.attackId ?? ev.attackId ? ` · atk=${de?.attackId ?? ev.attackId}` : ''}
                  {de?.targetId ? ` · target=${de.targetId}` : ''}
                  {ev.reasonCode ? ` · reason=${ev.reasonCode}` : ''}
                </div>
              </details>
            </div>
          );
        })()}
      </div>
    </aside>
  );
}
