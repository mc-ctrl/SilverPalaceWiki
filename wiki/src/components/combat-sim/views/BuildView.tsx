/**
 * Silver Palace Combat Simulator — View 1: Build Workbench (Phase B1)
 *
 * Full-width 4-character equipment & growth cards (with 1–4 slot ordering),
 * practical endgame stage presets + enemy panel, team reactor power bar,
 * and collapsible single-character loadout ranking foldout.
 */

import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { EnemyStagePanel } from '../panels/EnemyStagePanel';
import { LoadoutRankPanel } from '../panels/LoadoutRankPanel';
import { RosterPanel } from '../panels/RosterPanel';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function BuildView({ store, catalog }: Props) {
  const s = store.strings.value;
  const sc = store.scenario.value;
  if (!sc) return null;

  return (
    <div class="csim-view-build csim-stack" data-testid="view-build">
      <div class="csim-build-layout">
        <section class="csim-card csim-build-pane">
          <RosterPanel store={store} catalog={catalog} layout="grid" />
        </section>
        <section class="csim-card csim-build-pane csim-build-pane--enemy">
          <EnemyStagePanel store={store} catalog={catalog} />
        </section>
      </div>

      <details class="csim-card csim-build-quick-rank" data-testid="build-quick-rank-foldout">
        <summary class="csim-card__head csim-build-quick-rank__summary">
          <span class="csim-row-gap">
            <span class="csim-disclosure-chevron" aria-hidden="true">▸</span>
            <span class="csim-card__title">{s.buildViewQuickRankHeading}</span>
          </span>
        </summary>
        <div class="csim-build-pane">
          <LoadoutRankPanel store={store} catalog={catalog} compact />
        </div>
      </details>
    </div>
  );
}

export default BuildView;
