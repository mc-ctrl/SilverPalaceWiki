/**
 * Silver Palace Combat Simulator — Rotation Mode Report Card (Phase B4)
 *
 * Displays dedicated diagnostics & KPIs when `rotationMode` is:
 * - `repeatable`: sustainability verdict, verified loops, convergence loop, first failure warning, resource net deltas
 * - `opening_cycle`: Opening vs Cycle DPS & per-character split + tail continuation handoff check
 * - `kill`: Finite-HP TTK (combat & wall), effective damage vs truncated overkill, Effective Kill DPS
 */

import type { RotationModeReport } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly report: RotationModeReport;
}

export function RotationModeSummaryCard({ store, catalog, report }: Props) {
  const s = store.strings.value;
  const locale = store.locale.value;
  if (report.mode === 'single') return null;

  const charName = (cid: string): string => {
    if (cid === 'team') return s.rotModeTeamActor;
    return catalog.characters.find((c) => c.characterId === cid)?.names[locale] ?? cid;
  };

  const poolName = (pool: string): string => {
    if (pool === 'permanent_liquid') return s.resLedgerPoolLiquid;
    if (pool === 'personal_reactor') return s.resLedgerPoolPersonal;
    if (pool === 'shared_reactor') return s.resLedgerPoolShared;
    return s.rotModeTeamStamina;
  };

  return (
    <section
      class="csim-card csim-rotmode-card"
      aria-label={s.rotModeLabel}
      data-testid="rotation-mode-report"
    >
      {report.mode === 'repeatable' && report.cycle && (() => {
        const c = report.cycle;
        return (
          <div class="csim-stack csim-stack--tight">
            <div class="csim-row-between">
              <div class="csim-row-gap">
                <span class="csim-section-label">{s.rotModeRepeatable}</span>
                <span
                  class={`csim-badge ${c.sustainable ? 'csim-badge--ok' : 'csim-badge--crimson'}`}
                  data-testid="rotmode-cycle-verdict"
                >
                  {c.sustainable ? s.rotModeSustainableOk : s.rotModeSustainableFail}
                </span>
                <span class="csim-badge csim-mono">
                  {s.rotModeLoopsVerifiedFmt.replace('{n}', String(c.loopsVerified))}
                </span>
                {c.convergedAtLoop !== null && (
                  <span class="csim-badge csim-badge--brass csim-mono">
                    {s.rotModeConvergedFmt.replace('{n}', String(c.convergedAtLoop))}
                  </span>
                )}
              </div>
              <strong class="csim-mono csim-highlight" data-testid="rotmode-repeatable-dps">
                DPS {c.repeatableDps.toLocaleString()}
              </strong>
            </div>

            {c.firstWarning && (
              <div
                class="csim-callout csim-callout--err csim-subtext"
                data-testid="rotmode-cycle-first-warning"
              >
                {s.rotModeFirstFailFmt
                  .replace('{loop}', String(c.firstWarning.loopIndex))
                  .replace('{cmd}', `${charName(c.firstWarning.characterId)}/${c.firstWarning.commandId}`)
                  .replace(
                    '{reason}',
                    (c.firstWarning.reasonCode && s.reasons[c.firstWarning.reasonCode]) ||
                      c.firstWarning.reasonCode ||
                      c.firstWarning.detail,
                  )}
              </div>
            )}

            <div class="csim-stack csim-stack--tight">
              <span class="csim-equip-sublabel">{s.rotModeResourceDeltasHeading}</span>
              <div class="csim-rotmode-deltas csim-mono">
                {c.resourceDeltas.map((d, i) => (
                  <span
                    key={`${d.actorId}-${d.pool}-${i}`}
                    class={`csim-badge ${d.delta < -0.5 ? 'csim-badge--warn' : ''}`}
                  >
                    {charName(d.actorId)} · {poolName(d.pool)}: {d.startValue}→{d.endValue} (
                    {d.delta >= 0 ? '+' : ''}
                    {d.delta})
                  </span>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {report.mode === 'opening_cycle' && report.openingCycle && (() => {
        const oc = report.openingCycle;
        return (
          <div class="csim-stack csim-stack--tight">
            <div class="csim-row-between">
              <div class="csim-row-gap">
                <span class="csim-section-label">{s.rotModeOpeningCycle}</span>
                <span class="csim-badge csim-mono">
                  {s.cycleSplitLabelFmt.replace('{sec}', (oc.cycleStartWorldMs / 1000).toFixed(2))}
                </span>
                {oc.handoffChecked && (
                  <span
                    class={`csim-badge ${oc.handoffOk ? 'csim-badge--ok' : 'csim-badge--crimson'}`}
                    data-testid="rotmode-handoff-badge"
                  >
                    {oc.handoffOk
                      ? s.rotModeHandoffOk
                      : s.rotModeHandoffFailFmt.replace('{n}', String(oc.handoffWarnings.length))}
                  </span>
                )}
              </div>
            </div>
            <div class="csim-rotmode-split-grid">
              <div class="csim-subcard" data-testid="rotmode-opening-box">
                <div class="csim-row-between">
                  <span class="csim-equip-sublabel">{s.rotModeOpeningHeading}</span>
                  <span class="csim-mono csim-muted">
                    {(oc.opening.combatDurationMs / 1000).toFixed(2)}s
                  </span>
                </div>
                <strong class="csim-mono csim-kpi__val">
                  {oc.opening.dps.toLocaleString()} DPS
                </strong>
                <div class="csim-subtext csim-mono csim-muted">
                  {s.rotModeDmgFmt.replace('{dmg}', oc.opening.totalPopupDamage.toLocaleString())}
                </div>
                <div class="csim-row-gap csim-wrap csim-mono csim-subtext">
                  {Object.entries(oc.opening.sharePctByActor).map(([cid, pct]) => (
                    <span key={cid} class="csim-badge">
                      {charName(cid)} {pct}%
                    </span>
                  ))}
                </div>
              </div>

              <div class="csim-subcard" data-testid="rotmode-cycle-box">
                <div class="csim-row-between">
                  <span class="csim-equip-sublabel">{s.rotModeCycleHeading}</span>
                  <span class="csim-mono csim-muted">
                    {(oc.cycle.combatDurationMs / 1000).toFixed(2)}s
                  </span>
                </div>
                <strong class="csim-mono csim-kpi__val csim-highlight">
                  {oc.cycle.dps.toLocaleString()} DPS
                </strong>
                <div class="csim-subtext csim-mono csim-muted">
                  {s.rotModeDmgFmt.replace('{dmg}', oc.cycle.totalPopupDamage.toLocaleString())}
                </div>
                <div class="csim-row-gap csim-wrap csim-mono csim-subtext">
                  {Object.entries(oc.cycle.sharePctByActor).map(([cid, pct]) => (
                    <span key={cid} class="csim-badge">
                      {charName(cid)} {pct}%
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {report.mode === 'kill' && report.kill && (() => {
        const km = report.kill;
        return (
          <div class="csim-stack csim-stack--tight">
            <div class="csim-row-between">
              <div class="csim-row-gap">
                <span class="csim-section-label">{s.rotModeKill}</span>
                <span
                  class={`csim-badge ${km.killed ? 'csim-badge--ok' : 'csim-badge--warn'}`}
                  data-testid="rotmode-kill-verdict"
                >
                  {km.killed && km.killCombatMs !== null && km.killWorldMs !== null
                    ? s.rotModeKillSuccessFmt
                        .replace('{combat}', (km.killCombatMs / 1000).toFixed(2))
                        .replace('{world}', (km.killWorldMs / 1000).toFixed(2))
                    : s.rotModeKillNotDeadFmt
                        .replace('{killed}', String(km.targetsKilled))
                        .replace('{total}', String(km.targetsTotal))}
                </span>
              </div>
              <strong class="csim-mono csim-highlight" data-testid="rotmode-kill-dps">
                {s.rotModeKillEffectiveDps}: {km.killDps.toLocaleString()}
              </strong>
            </div>
            {km.lockOneHpBlocked && (
              <p class="csim-callout csim-callout--warn csim-subtext">
                {s.rotModeKillLockOneHpWarn}
              </p>
            )}
            <div class="csim-mono csim-subtext csim-muted" data-testid="rotmode-kill-overkill">
              {s.rotModeKillOverkillFmt
                .replace('{eff}', km.effectiveDamage.toLocaleString())
                .replace('{over}', km.overkillDamage.toLocaleString())}
            </div>
          </div>
        );
      })()}
    </section>
  );
}
