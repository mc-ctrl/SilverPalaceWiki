/**
 * Silver Palace Combat Simulator — Buffs, Resonance, Survival & A/B Diff Analytics Tabs (Phase B1)
 */

import { Fragment } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatEventKindLabel,
  formatEventOutcomeHuman,
  formatTraceDiffHuman,
  isZhLocale,
  type FormatterContext,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

/** Largest-remainder integer percentage rounding so actor shares always sum to 100%. */
function allocateSharePercentages(
  sharesByActor: Readonly<Record<string, number>>,
): readonly { readonly actorId: string; readonly rawShare: number; readonly pct: number }[] {
  const entries = Object.entries(sharesByActor)
    .filter(([, sh]) => sh > 0)
    .sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return [];
  const total = entries.reduce((sum, [, sh]) => sum + sh, 0);
  if (total <= 0) return entries.map(([actorId, rawShare]) => ({ actorId, rawShare, pct: 0 }));
  const exact = entries.map(([actorId, rawShare], idx) => {
    const scaled = (rawShare / total) * 100;
    const fl = Math.floor(scaled);
    return { actorId, rawShare, fl, rem: scaled - fl, idx };
  });
  let remainder = 100 - exact.reduce((s, e) => s + e.fl, 0);
  const byRem = [...exact].sort((a, b) => b.rem - a.rem || a.idx - b.idx);
  for (let i = 0; i < byRem.length && remainder > 0; i++) {
    byRem[i]!.fl += 1;
    remainder -= 1;
  }
  return exact.map((e) => ({ actorId: e.actorId, rawShare: e.rawShare, pct: e.fl }));
}

function fmtSignedPct(ratio: number, digits = 1): string {
  const v = ratio * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

interface CommonProps {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly actorLabel: (id: string) => string;
}

export function BuffsTab({ store, catalog, actorLabel }: CommonProps) {
  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const isZh = isZhLocale(locale);
  if (!res) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const enemyById = new Map(catalog.enemies.map((e) => [e.enemyId, e]));

  return (
    <div class="csim-table-wrap">
      {res.buffCoverage.length === 0 ? (
        <p class="csim-empty">{s.buffEmpty}</p>
      ) : (
        <table class="csim-table">
          <thead>
            <tr>
              <th>{s.buffColTarget}</th>
              <th>{s.buffColId}</th>
              <th>{s.buffColEffect}</th>
              <th>{s.buffColTimeCov}</th>
              <th>{s.buffColHitCov}</th>
              <th>{s.buffColDmgCov}</th>
              <th>{s.buffColDots}</th>
            </tr>
          </thead>
          <tbody>
            {res.buffCoverage.map((b, i) => {
              const bLabel = catalog.buffLabels?.[String(b.buffId)];
              const effText = bLabel
                ? isZh
                  ? bLabel.zh
                  : bLabel.en
                : s.buffEffectPending;
              const ch = charById.get(b.targetId);
              const en = b.targetId.startsWith('enemy:')
                ? enemyById.get(b.targetId.slice(6))
                : undefined;
              const tgtName = actorLabel(b.targetId);
              return (
                <tr key={`${b.targetId}-${b.buffId}-${i}`}>
                  <td>
                    <div class="csim-actor-cell">
                      {(ch || en?.icon) && (
                        <EntityIcon
                          src={ch ? ch.avatar : en?.icon}
                          size={22}
                          rarity={ch?.rarity}
                          fallbackText={tgtName}
                        />
                      )}
                      <span>{tgtName}</span>
                      {ch && (
                        <ElementBadge
                          elementId={ch.elementId}
                          catalog={catalog}
                          locale={locale}
                          iconOnly
                        />
                      )}
                    </div>
                  </td>
                  <td class="csim-mono">#{b.buffId}</td>
                  <td class="csim-buff-eff">{effText}</td>
                  <td class="csim-mono">
                    {(b.timeCoverageRatio * 100).toFixed(1)}% ({b.activeMs.toFixed(0)}ms)
                  </td>
                  <td class="csim-mono">
                    {(b.hitCoverageRatio * 100).toFixed(1)}% ({b.coveredHits}/{b.qualifiedHits})
                  </td>
                  <td class="csim-mono">{(b.damageCoverageRatio * 100).toFixed(1)}%</td>
                  <td class="csim-mono">{b.totalDotTicks}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function ResonanceTab({ store, catalog, actorLabel }: CommonProps) {
  const [selectedResProcId, setSelectedResProcId] = useState<number | null>(null);
  const resExpandBtnRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  if (!res) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

  const resElementLabel = (el: string): string => {
    switch (el) {
      case 'Fire': return s.resElemFire;
      case 'Ice': return s.resElemIce;
      case 'Thunder': return s.resElemThunder;
      case 'Gravity': return s.resElemGravity;
      case 'Radiation': return s.resElemRadiation;
      case 'Silver': return s.resElemSilver;
      case 'BlackIron': return s.resElemBlackIron;
      default: return el;
    }
  };
  const resPolicyLabel = (pol: string): string =>
    pol === 'top_contributor' ? s.resonanceOverflowTop : s.resonanceOverflowTrigger;

  return (
    <div class="csim-stack csim-pad" data-testid="resonance-ledger-view">
      <div class="csim-row-between csim-resonance-strip">
        <div class="csim-row-gap">
          <span class="csim-mono">
            {res.resonance.overflowPolicy === 'top_contributor'
              ? s.resonanceOverflowTop
              : s.resonanceOverflowTrigger}
          </span>
          <span class="csim-badge csim-badge--warn">{s.resonancePendingBadge}</span>
        </div>
        <span class="csim-mono csim-muted">
          {s.resSummaryFmt
            .replace('{procs}', String(res.resonance.totalProcs))
            .replace('{strikes}', String(res.resonance.totalStrikes))
            .replace('{crits}', String(res.resonance.totalResonanceCrits))
            .replace('{dmg}', res.resonance.totalResonancePopupDamage.toLocaleString())}
        </span>
      </div>

      {res.resonance.procs.length === 0 ? (
        <p class="csim-empty">{s.resEmpty}</p>
      ) : (
        <div class="csim-table-wrap csim-res-table-wrap">
          <table class="csim-table csim-res-table" data-testid="resonance-table">
            <thead>
              <tr>
                <th>{s.resColProc}</th>
                <th>{s.resColElement}</th>
                <th>{s.resColOwner}</th>
                <th>{s.resColDamage}</th>
                <th class="csim-res-col-action">{s.resColDetailBtn}</th>
              </tr>
            </thead>
            <tbody>
              {res.resonance.procs.map((p) => {
                const isZh = isZhLocale(locale);
                const ownerChar = charById.get(p.ownerId);
                const shares = allocateSharePercentages(p.sharesByActor);
                const devourParts: string[] = [];
                if (p.devouredGauge > 0) {
                  devourParts.push(
                    `+${(p.devourScaleAdd * 100).toFixed(1)}% (${Math.round(p.devouredGauge)})`,
                  );
                }
                if (p.overflowCarryoverAmount > 0.01) {
                  devourParts.push(
                    `→ ${p.overflowCarryoverAmount.toFixed(1)} (${
                      p.overflowCarryoverOwnerId ? actorLabel(p.overflowCarryoverOwnerId) : '—'
                    })`,
                  );
                }
                const elLabel = resElementLabel(p.element);
                const polLabel = resPolicyLabel(p.overflowPolicy);
                const bl = p.blended;
                const isSelectedProc = selectedResProcId === p.procId;
                const detailRowId = `res-detail-row-${p.procId}`;
                const toggleProc = (returnFocus = false) => {
                  const closing = selectedResProcId === p.procId;
                  if (closing && returnFocus) {
                    resExpandBtnRefs.current.get(p.procId)?.focus();
                  }
                  setSelectedResProcId((prev) => (prev === p.procId ? null : p.procId));
                  if (closing && returnFocus) {
                    requestAnimationFrame(() => {
                      resExpandBtnRefs.current.get(p.procId)?.focus();
                    });
                  }
                };
                return (
                  <Fragment key={p.procId}>
                    <tr
                      class={`csim-clickable-row ${isSelectedProc ? 'is-selected' : ''}`}
                      data-testid={`res-row-${p.procId}`}
                      onClick={() => toggleProc(false)}
                    >
                      <td class="csim-mono csim-res-nowrap">
                        #{p.procId} · {p.worldMs.toFixed(0)}ms
                      </td>
                      <td class="csim-res-nowrap">
                        <ElementBadge elementKey={p.element} catalog={catalog} locale={locale} />
                      </td>
                      <td class="csim-res-nowrap">
                        <div class="csim-actor-cell">
                          {ownerChar && (
                            <EntityIcon
                              src={ownerChar.avatar}
                              size={22}
                              rarity={ownerChar.rarity}
                              fallbackText={actorLabel(p.ownerId)}
                            />
                          )}
                          <strong>{actorLabel(p.ownerId)}</strong>
                          {p.triggerActorId !== p.ownerId && (
                            <span class="csim-muted csim-subtext">
                              ({s.resTriggerLabel}: {actorLabel(p.triggerActorId)})
                            </span>
                          )}
                        </div>
                      </td>
                      <td class="csim-mono csim-res-nowrap">
                        <b>{p.totalPopupDamage.toLocaleString()}</b>
                        <span class="csim-muted csim-subtext">
                          {' '}
                          ({p.strikeCount}/{p.critProcs})
                        </span>
                      </td>
                      <td class="csim-res-col-action">
                        <button
                          ref={(el) => {
                            if (el) resExpandBtnRefs.current.set(p.procId, el);
                            else resExpandBtnRefs.current.delete(p.procId);
                          }}
                          type="button"
                          class="csim-btn csim-btn--xs csim-res-expand-btn"
                          aria-expanded={isSelectedProc}
                          aria-controls={detailRowId}
                          aria-label={(isSelectedProc
                            ? s.resCollapseBtnFmt
                            : s.resExpandBtnFmt
                          ).replace('{id}', String(p.procId))}
                          data-testid={`res-expand-btn-${p.procId}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleProc(false);
                          }}
                        >
                          {isSelectedProc ? s.resCollapseLabel : s.resExpandLabel}
                        </button>
                      </td>
                    </tr>
                    {isSelectedProc && (
                      <tr
                        id={detailRowId}
                        class="csim-res-detail-row"
                        data-testid={`res-detail-row-${p.procId}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            toggleProc(true);
                          }
                        }}
                      >
                        <td colSpan={5}>
                          <div class="csim-res-inline-detail" data-testid="resonance-proc-detail">
                            <div class="csim-row-between">
                              <div class="csim-detail-meta csim-mono">
                                <strong>{s.resBlendedHeading}</strong>
                                <span>#{p.procId}</span>
                                <span>{elLabel}</span>
                                <span>{polLabel}</span>
                                <span>
                                  W:{p.worldMs.toFixed(0)}ms / C:{p.combatMs.toFixed(0)}ms
                                </span>
                              </div>
                              <button
                                type="button"
                                class="csim-btn csim-btn--ghost csim-btn--xs"
                                data-testid={`res-detail-close-${p.procId}`}
                                onClick={() => toggleProc(true)}
                              >
                                {s.detailClose}
                              </button>
                            </div>

                            <div class="csim-res-detail-grid">
                              <dl class="csim-dl">
                                <dt>{isZh ? '各角色灌槽量 / 占比' : 'Gauge Contributions'}</dt>
                                <dd class="csim-mono">
                                  {shares.map((sh) => (
                                    <div key={sh.actorId}>
                                      {actorLabel(sh.actorId)}:{' '}
                                      {(p.consumedByActor[sh.actorId] ?? 0).toFixed(1)}/{p.threshold} ({sh.pct}%)
                                    </div>
                                  ))}
                                </dd>
                                <dt>{s.resColDevour}</dt>
                                <dd class="csim-mono">
                                  {devourParts.length > 0 ? devourParts.join(' / ') : '—'}
                                </dd>
                                <dt>{isZh ? '加权等级' : 'Blended Level'}</dt>
                                <dd class="csim-mono">Lv.{bl.attackerLevel}</dd>
                                <dt>{s.resColDamage}</dt>
                                <dd class="csim-mono csim-highlight">
                                  {p.strikeCount} / {p.critProcs} / {p.totalPopupDamage.toLocaleString()}
                                </dd>
                              </dl>

                              <dl class="csim-dl">
                                <dt>{isZh ? '加权攻击力' : 'Blended ATK'}</dt>
                                <dd class="csim-mono csim-highlight">{bl.atk.toFixed(4)}</dd>
                                <dt>{isZh ? '加权伤害加成（第二层）' : 'Blended DMG Bonus (T2)'}</dt>
                                <dd class="csim-mono">{fmtSignedPct(bl.dmgAddRatio, 2)}</dd>
                                <dt>{isZh ? '加权伤害加深（第三层）' : 'Blended Deepen (T3)'}</dt>
                                <dd class="csim-mono">{fmtSignedPct(bl.deepenAddRatio, 2)}</dd>
                                <dt>{isZh ? '加权元素穿透' : 'Blended Elem Pen'}</dt>
                                <dd class="csim-mono">{fmtSignedPct(bl.elemPenRatio, 2)}</dd>
                                <dt>{isZh ? '加权谐振抗性穿透' : 'Blended Res Pen'}</dt>
                                <dd class="csim-mono">{fmtSignedPct(bl.resPenRatio, 2)}</dd>
                                <dt>{isZh ? '加权最终伤害（第四层）' : 'Blended Final DMG (T4)'}</dt>
                                <dd class="csim-mono">
                                  {fmtSignedPct(bl.finalDmgAddRatio, 2)}
                                  {Math.abs(bl.finalFlatAdd) > 1e-6
                                    ? ` (${bl.finalFlatAdd >= 0 ? '+' : ''}${bl.finalFlatAdd.toFixed(2)})`
                                    : ''}
                                </dd>
                                <dt>{isZh ? '加权谐振暴击率 / 倍率' : 'Blended Res Crit Rate / Amp'}</dt>
                                <dd class="csim-mono">
                                  {(bl.resCritRateBp / 100).toFixed(2)}% / {(bl.resCritAmpBp / 100).toFixed(2)}%
                                </dd>
                              </dl>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {res.resonance.remainingGauges.some((tg) => Object.keys(tg.gauges).length > 0) && (
        <div class="csim-callout csim-mono">
          {res.resonance.remainingGauges
            .filter((tg) => Object.keys(tg.gauges).length > 0)
            .map((tg) => {
              const parts = Object.entries(tg.gauges).map(
                ([el, st]) =>
                  `${resElementLabel(el)}: ${st.current.toFixed(1)}/${st.threshold} (${(st.ratio * 100).toFixed(0)}%)`,
              );
              return `${actorLabel(tg.targetId)} → ${parts.join(' · ')}`;
            })
            .join(' | ')}
        </div>
      )}
    </div>
  );
}

export function SurvivalTab({ store, catalog, actorLabel }: CommonProps) {
  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  if (!res) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

  return (
    <div class="csim-stack csim-pad">
      <div class="csim-callout">
        {s.enemyCounterFmt
          .replace('{cur}', res.enemyState.counterattack.currentValue.toFixed(2))
          .replace('{max}', String(res.enemyState.counterattack.max))
          .replace('{full}', String(res.enemyState.counterattack.blackboardIsFull))}
      </div>
      <div class="csim-table-wrap">
        <table class="csim-table">
          <thead>
            <tr>
              <th>{s.survivalColActor}</th>
              <th>{s.survivalColHp}</th>
              <th>{s.survivalColDmgIn}</th>
              <th>{s.survivalColShieldAbs}</th>
              <th>{s.survivalColReactions}</th>
            </tr>
          </thead>
          <tbody>
            {Object.values(res.playerSurvival).map((ps) => {
              const ch = charById.get(ps.characterId);
              return (
                <tr key={ps.characterId}>
                  <td>
                    <div class="csim-actor-cell">
                      <EntityIcon
                        src={ch?.avatar}
                        size={24}
                        rarity={ch?.rarity}
                        fallbackText={actorLabel(ps.characterId)}
                      />
                      <strong>{actorLabel(ps.characterId)}</strong>
                      <ElementBadge
                        elementId={ch?.elementId}
                        catalog={catalog}
                        locale={locale}
                        iconOnly
                      />
                    </div>
                  </td>
                  <td class="csim-mono">
                    {ps.currentHp.toFixed(1)} / {ps.maxHp.toFixed(0)}
                  </td>
                  <td class="csim-mono">{ps.damageTakenRaw.toFixed(1)}</td>
                  <td class="csim-mono">{ps.damageAbsorbedByShield.toFixed(1)}</td>
                  <td class="csim-mono">
                    {ps.defuses} / {ps.perfectDodges} / {ps.blocks}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface AbDiffProps {
  readonly store: CombatWorkbenchStore;
  readonly fmtCtx: FormatterContext;
  readonly jumpToEventSeq: (seq: number) => void;
}

export function AbDiffTab({ store, fmtCtx, jumpToEventSeq }: AbDiffProps) {
  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const previewSc = store.previewScenario.value;
  const isPreviewMode = store.abMode.value === 'preview' && previewSc !== null;

  if (!res?.abComparison) return null;

  return (
    <div class="csim-stack csim-pad" data-testid="ab-diff-view">
      {isPreviewMode && previewSc && (
        <div class="csim-callout csim-preview-banner" data-testid="ab-preview-bar">
          <span>
            {s.optPreviewBannerFmt.replace(
              '{label}',
              store.previewLabel.value ?? s.optPreviewLabel,
            )}
          </span>
          <div class="csim-row-gap">
            <button
              type="button"
              class="csim-btn csim-btn--xs csim-btn--brass"
              onClick={() => store.applyOptimizerScenario(previewSc)}
              data-testid="ab-preview-apply-btn"
            >
              {s.optBtnApply}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              onClick={() => store.clearOptimizerPreview()}
              data-testid="ab-preview-exit-btn"
            >
              {s.optPreviewExitBtn}
            </button>
          </div>
        </div>
      )}
      <h4 class="csim-section-label">
        {s.abHeading} · {res.abComparison.label}
      </h4>
      <div class="csim-mc-metrics">
        <span>
          {s.abDeltaDmg}:{' '}
          <b class="csim-mono">
            {res.abComparison.deltaPopupDamage >= 0 ? '+' : ''}
            {res.abComparison.deltaPopupDamage}
          </b>
        </span>
        <span>
          {s.abDeltaDps}:{' '}
          <b class="csim-mono">
            {res.abComparison.deltaDps >= 0 ? '+' : ''}
            {res.abComparison.deltaDps.toFixed(2)}
          </b>
        </span>
        <span>
          {s.abDeltaHitStops}:{' '}
          <b class="csim-mono">
            {res.abComparison.deltaHitStops >= 0 ? '+' : ''}
            {res.abComparison.deltaHitStops}
          </b>
        </span>
      </div>
      {res.abComparison.diff.equal ? (
        <p class="csim-callout">{s.abIdentical}</p>
      ) : (() => {
        const diffFmt = formatTraceDiffHuman(res.abComparison.diff, fmtCtx);
        const leftEv =
          diffFmt.displayLeftEvent !== undefined
            ? diffFmt.displayLeftEvent
            : res.abComparison.diff.leftEvent;
        const rightEv =
          diffFmt.displayRightEvent !== undefined
            ? diffFmt.displayRightEvent
            : res.abComparison.diff.rightEvent;
        return (
          <div class="csim-callout csim-callout--warn" data-testid="ab-diff-card">
            {diffFmt.commandIdOnlyNote && (
              <p class="csim-subtext csim-muted" data-testid="ab-cmdid-note">
                {diffFmt.commandIdOnlyNote}
              </p>
            )}
            <div class="csim-row-between">
              <p data-testid="ab-diff-summary">{diffFmt.summaryText}</p>
              {diffFmt.jumpSeq !== null && (
                <button
                  type="button"
                  class="csim-btn csim-btn--brass csim-btn--xs"
                  data-testid="ab-jump-event-btn"
                  onClick={() => jumpToEventSeq(diffFmt.jumpSeq!)}
                >
                  {s.abJumpToEventFmt.replace('{idx}', String(diffFmt.jumpSeq))}
                </button>
              )}
            </div>
            {(leftEv || rightEv) && (
              <div class="csim-diff-pair">
                <div>
                  <strong>
                    {isZhLocale(locale) ? '基准 A' : 'Baseline A'} ({res.abComparison.baselineFingerprint.slice(0, 8)}):
                  </strong>{' '}
                  {leftEv
                    ? `#${leftEv.seq} F${leftEv.frame} (${leftEv.worldMs.toFixed(1)}ms) ${formatEventKindLabel(leftEv.kind, locale)} · ${formatEventOutcomeHuman(leftEv, fmtCtx)}`
                    : '—'}
                </div>
                <div>
                  <strong>
                    {isZhLocale(locale) ? '当前 B' : 'Active B'} ({res.fingerprint.slice(0, 8)}):
                  </strong>{' '}
                  {rightEv
                    ? `#${rightEv.seq} F${rightEv.frame} (${rightEv.worldMs.toFixed(1)}ms) ${formatEventKindLabel(rightEv.kind, locale)} · ${formatEventOutcomeHuman(rightEv, fmtCtx)}`
                    : '—'}
                </div>
              </div>
            )}
            <p class="csim-subtext csim-muted">{s.abFingerprintNote}</p>
          </div>
        );
      })()}
    </div>
  );
}
