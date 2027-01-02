/**
 * Silver Palace Combat Simulator — Modular Slide-Out Configuration & Inspector Drawer (Phase B1)
 *
 * Refactored from the former 4,989-line monolith into a thin ~115-line shell composing
 * CommandInspectorDrawer, DslDrawer, RosterPanel, and EnemyStagePanel.
 */

import { useState } from 'preact/hooks';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { CommandInspectorDrawer } from './panels/CommandInspectorDrawer';
import { DslDrawer } from './panels/DslDrawer';
import { EnemyStagePanel } from './panels/EnemyStagePanel';
import { RosterPanel } from './panels/RosterPanel';
import type { CombatWorkbenchStore } from './store';

export type DrawerTab = 'commands' | 'dsl' | 'roster' | 'enemy';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly initialTab?: DrawerTab;
  readonly compactTabs?: boolean;
}

export function ConfigDrawer({
  store,
  catalog,
  initialTab = 'commands',
  compactTabs = false,
}: Props) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const s = store.strings.value;
  const sc = store.scenario.value;

  if (!sc) return null;

  const ensureTabVisibleOnFocus = (ev: FocusEvent) => {
    (ev.currentTarget as HTMLElement | null)?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    });
  };

  return (
    <aside class="csim-card csim-drawer" aria-label={s.configDrawerTitle}>
      <nav class="csim-tabs csim-tabs--drawer" role="tablist" aria-label={s.configDrawerTitle}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'commands'}
          class={`csim-tab ${tab === 'commands' ? 'is-active' : ''}`}
          onClick={() => setTab('commands')}
          onFocus={ensureTabVisibleOnFocus}
          data-testid="drawer-tab-commands"
        >
          {s.tabCommands} ({sc.commands.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dsl'}
          class={`csim-tab ${tab === 'dsl' ? 'is-active' : ''}`}
          onClick={() => setTab('dsl')}
          onFocus={ensureTabVisibleOnFocus}
          data-testid="drawer-tab-dsl"
        >
          {s.tabDsl}
        </button>
        {!compactTabs && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'roster'}
              class={`csim-tab ${tab === 'roster' ? 'is-active' : ''}`}
              onClick={() => setTab('roster')}
              onFocus={ensureTabVisibleOnFocus}
              data-testid="drawer-tab-roster"
            >
              {s.tabRoster} ({sc.roster.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'enemy'}
              class={`csim-tab ${tab === 'enemy' ? 'is-active' : ''}`}
              onClick={() => setTab('enemy')}
              onFocus={ensureTabVisibleOnFocus}
              data-testid="drawer-tab-enemy"
            >
              {s.tabEnemy}
            </button>
          </>
        )}
      </nav>

      <div class="csim-drawer__body">
        {tab === 'commands' && <CommandInspectorDrawer store={store} catalog={catalog} />}
        {tab === 'dsl' && <DslDrawer store={store} catalog={catalog} />}
        {tab === 'roster' && <RosterPanel store={store} catalog={catalog} layout="stack" />}
        {tab === 'enemy' && <EnemyStagePanel store={store} catalog={catalog} />}
      </div>
    </aside>
  );
}
