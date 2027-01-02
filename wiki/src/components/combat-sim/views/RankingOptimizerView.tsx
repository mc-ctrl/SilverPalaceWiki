/**
 * Silver Palace Combat Simulator — View 3: Ranking & Optimizer Lab (Phase B1 / B5 / C1 / C2 / V3.2)
 *
 * Combines:
 * - Phase V3.2: Contextual calculation-scope summary & quick switch bar
 * - Phase B5: Parallel Single-Character Loadout Ranking & Team Reactor Catalyst Optimizer
 * - Phase C1/C2: Official Offensive Assist (-4%) & 21-Character Combo Macro Inspector +
 *   Whole-Rotation Macro Smart Search (30–60s + 60 FPS Micro Compaction)
 * - Phase M5c: Cancel-Frame Compaction & Short-Horizon Beam Search Rotation Finder
 */

import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { OptimizerPanel } from '../OptimizerPanel';
import { LoadoutRankPanel } from '../panels/LoadoutRankPanel';
import { MacroOptimizerPanel } from '../panels/MacroOptimizerPanel';
import { SimulationToolbar } from '../panels/SimulationToolbar';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function RankingOptimizerView({ store, catalog }: Props) {
  return (
    <div class="csim-view-ranking csim-stack" data-testid="view-ranking">
      <SimulationToolbar store={store} mode="ranking" />
      <div id="macros">
        <MacroOptimizerPanel store={store} catalog={catalog} />
      </div>
      <LoadoutRankPanel store={store} catalog={catalog} />
      <section class="csim-card csim-build-pane">
        <OptimizerPanel store={store} catalog={catalog} />
      </section>
    </div>
  );
}

export default RankingOptimizerView;
