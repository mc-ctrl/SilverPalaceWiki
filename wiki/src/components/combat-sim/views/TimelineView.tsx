/**
 * Silver Palace Combat Simulator — View 2: Rotation Timeline Workspace (Phase B1 / B2 / B3 / V3.2)
 *
 * Contextual simulation toolbar + Full-width Live Combat HUD + Canvas2D multi-track timeline
 * + Analytics Panel, paired with an on-demand slide-out lightweight drawer for Commands / DSL / quick edits.
 */

import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { AnalyticsPanel } from '../AnalyticsPanel';
import { ConfigDrawer, type DrawerTab } from '../ConfigDrawer';
import { CombatHudBar } from '../panels/CombatHudBar';
import { SimulationToolbar } from '../panels/SimulationToolbar';
import { TimelineCanvas } from '../TimelineCanvas';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly drawerOpen: boolean;
  readonly drawerTab?: DrawerTab;
  readonly onToggleDrawer?: (forceOpen?: boolean) => void;
}

export function TimelineView({
  store,
  catalog,
  drawerOpen,
  drawerTab = 'commands',
  onToggleDrawer,
}: Props) {
  return (
    <div class="csim-stack" data-testid="view-timeline">
      <SimulationToolbar
        store={store}
        mode="timeline"
        drawerOpen={drawerOpen}
        onToggleDrawer={onToggleDrawer}
      />
      <div class={`csim-workspace ${drawerOpen ? '' : 'is-collapsed'}`}>
        {drawerOpen && <ConfigDrawer store={store} catalog={catalog} initialTab={drawerTab} />}
        <div class="csim-stage" id="csim-timeline-anchor">
          <CombatHudBar store={store} catalog={catalog} />
          <TimelineCanvas store={store} catalog={catalog} />
          <AnalyticsPanel store={store} catalog={catalog} />
        </div>
      </div>
    </div>
  );
}

export default TimelineView;
