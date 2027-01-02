/**
 * Silver Palace Combat Simulator — Resource Ledger Tab (Phase A4 / B1)
 */

import { useState } from 'preact/hooks';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatResourcePoolLabel,
  formatResourceSourceLabel,
  formatSkillDisplayName,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly actorLabel: (id: string) => string;
}

export function ResourceLedgerTab({ store, catalog, actorLabel }: Props) {
  const [resLedgerActorFilter, setResLedgerActorFilter] = useState<string>('all');
  const [resLedgerPoolFilter, setResLedgerPoolFilter] = useState<string>('all');

  const s = store.strings.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  if (!res) return null;

  const entries = res.resourceLedger ?? [];
  const filtered = entries.filter((e) => {
    if (resLedgerPoolFilter !== 'all' && e.pool !== resLedgerPoolFilter) return false;
    if (
      resLedgerActorFilter !== 'all' &&
      e.recipientId !== resLedgerActorFilter &&
      e.actorId !== resLedgerActorFilter
    ) {
      return false;
    }
    return true;
  });
  const visibleEntries = filtered.slice(0, 500);
  const rosterIds = Array.from(
    new Set((store.scenario.value?.roster ?? []).map((m) => m.characterId)),
  );
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

  return (
    <div class="csim-stack csim-pad" data-testid="resource-ledger-panel">
      <div class="csim-row-gap csim-res-ledger-filters">
        <select
          class="csim-reactor-select"
          data-testid="resource-ledger-actor-filter"
          value={resLedgerActorFilter}
          onChange={(e) => setResLedgerActorFilter((e.target as HTMLSelectElement).value)}
        >
          <option value="all">{s.resLedgerFilterActorAll}</option>
          {rosterIds.map((cid) => (
            <option key={cid} value={cid}>
              {actorLabel(cid)}
            </option>
          ))}
        </select>
        <select
          class="csim-reactor-select"
          data-testid="resource-ledger-pool-filter"
          value={resLedgerPoolFilter}
          onChange={(e) => setResLedgerPoolFilter((e.target as HTMLSelectElement).value)}
        >
          <option value="all">{s.resLedgerFilterPoolAll}</option>
          <option value="permanent_liquid">{s.resLedgerPoolLiquid}</option>
          <option value="reactor_personal">{s.resLedgerPoolPersonal}</option>
          <option value="reactor_shared">{s.resLedgerPoolShared}</option>
        </select>
        <span class="csim-muted csim-mono csim-subtext">
          {filtered.length}
          {filtered.length > 500 ? ` ${s.resLedgerTopCapFmt.replace('{n}', '500')}` : ''}
        </span>
      </div>
      {visibleEntries.length === 0 ? (
        <p class="csim-empty">{s.resLedgerEmpty}</p>
      ) : (
        <div class="csim-table-wrap csim-res-table-wrap">
          <table class="csim-table csim-res-table" data-testid="resource-ledger-table">
            <thead>
              <tr>
                <th>{s.resLedgerColTime}</th>
                <th>{s.resLedgerColPool}</th>
                <th>{s.resLedgerColRecipient}</th>
                <th>{s.resLedgerColSource}</th>
                <th>{s.resLedgerColRawMult}</th>
                <th>{s.resLedgerColApplied}</th>
                <th>{s.resLedgerColBalance}</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((e, idx) => {
                const isDeduct = e.source === 'cast_deduct' || e.appliedAmount < 0;
                const recipLabel =
                  e.recipientId === 'team:shared_reactor'
                    ? s.resLedgerPoolShared
                    : actorLabel(e.recipientId);
                const srcSkill = e.skillId
                  ? formatSkillDisplayName(e.actorId, e.skillId, catalog, locale)
                  : '';
                return (
                  <tr key={`${e.frame}-${idx}-${e.sequenceKey}`}>
                    <td class="csim-mono">{e.worldMs.toFixed(0)} ms</td>
                    <td>
                      <span
                        class={`csim-badge ${e.pool === 'permanent_liquid' ? 'csim-badge--brass' : ''}`}
                      >
                        {formatResourcePoolLabel(e.pool, s)}
                      </span>
                    </td>
                    <td>
                      <div class="csim-actor-cell">
                        {e.recipientId !== 'team:shared_reactor' && charById.get(e.recipientId) && (
                          <EntityIcon
                            src={charById.get(e.recipientId)?.avatar}
                            size={22}
                            rarity={charById.get(e.recipientId)?.rarity}
                            fallbackText={recipLabel}
                          />
                        )}
                        <div>
                          <div>{recipLabel}</div>
                          {e.actorId !== e.recipientId &&
                            e.recipientId !== 'team:shared_reactor' && (
                              <div class="csim-muted csim-subtext">← {actorLabel(e.actorId)}</div>
                            )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{formatResourceSourceLabel(e.source, locale)}</div>
                      {srcSkill && <div class="csim-muted csim-subtext">{srcSkill}</div>}
                    </td>
                    <td class="csim-mono">
                      {e.rawAmount.toFixed(2)} × {e.multiplier.toFixed(2)}
                    </td>
                    <td
                      class={`csim-mono ${isDeduct ? 'csim-delta is-neg' : 'csim-delta is-pos'}`}
                    >
                      {e.appliedAmount >= 0 ? '+' : ''}
                      {e.appliedAmount.toFixed(2)}
                    </td>
                    <td class="csim-mono">{e.balanceAfter.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
