/**
 * Silver Palace Combat Simulator — Party Roster Panel (B1 -> V3.3)
 *
 * Composes ResourceRulesPanel, visual add-character EntityPickerModal + quick select,
 * responsive 3-Tab CharacterBuildCard grid/stack, ReactorPanel, and StatBreakdownModal.
 */

import { useMemo, useState } from 'preact/hooks';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';
import {
  EntityPickerModal,
  type EntityPickerFilterGroup,
  type EntityPickerItem,
} from '../ui/EntityPickerModal';
import { CharacterBuildCard } from './CharacterBuildCard';
import { ReactorPanel, ResourceRulesPanel } from './ReactorPanel';
import { StatBreakdownModal, type InspectedPanelTarget } from './StatBreakdownModal';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  /** 'grid' for full-width BuildView (2-col on desktop), 'stack' for narrow side drawer. */
  readonly layout?: 'grid' | 'stack';
}

export function RosterPanel({ store, catalog, layout = 'stack' }: Props) {
  const [addCharId, setAddCharId] = useState<string>('');
  const [charPickerOpen, setCharPickerOpen] = useState<boolean>(false);
  const [inspectedPanel, setInspectedPanel] = useState<InspectedPanelTarget | null>(null);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const showExp = store.showExperimental.value;

  const charById = useMemo(
    () => new Map(catalog.characters.map((c) => [c.characterId, c])),
    [catalog],
  );
  const elemById = useMemo(
    () => new Map((catalog.elements ?? []).map((e) => [e.id, e])),
    [catalog.elements],
  );

  if (!sc) return null;

  const hasExperimentalChars = catalog.characters.some((c) => !c.whitelisted);
  const availableToAdd = catalog.characters.filter(
    (c) => (c.whitelisted || showExp) && !sc.roster.some((r) => r.characterId === c.characterId),
  );

  const addCharacter = (characterId: string) => {
    if (sc.roster.length >= 4) return;
    if (sc.roster.some((r) => r.characterId === characterId)) return;
    store.updateScenario((prev) => ({
      ...prev,
      roster: [
        ...prev.roster,
        {
          characterId,
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        },
      ],
    }));
  };

  const removeCharacter = (characterId: string) => {
    if (sc.roster.length <= 1) return;
    store.updateScenario((prev) => {
      const removedCmdIds = new Set(
        prev.commands.filter((c) => c.characterId === characterId).map((c) => c.id),
      );
      const remaining = prev.commands.filter((c) => c.characterId !== characterId);
      const repaired = remaining.map((c) => {
        if (c.anchor.type === 'relative' && removedCmdIds.has(c.anchor.afterCmdId)) {
          return { ...c, anchor: { type: 'world' as const, timeMs: 0 } };
        }
        return c;
      });
      return {
        ...prev,
        roster: prev.roster.filter((m) => m.characterId !== characterId),
        commands: repaired,
        switchCommands: (prev.switchCommands ?? []).filter(
          (sw) => sw.toCharacterId !== characterId,
        ),
      };
    });
  };

  const charPickerItems: EntityPickerItem[] = availableToAdd.map((c) => ({
    id: c.characterId,
    name: c.names[locale],
    subtitle: typeof c.elementId === 'number' ? elemById.get(c.elementId)?.names[locale] : undefined,
    icon: c.avatar,
    rarity: c.rarity,
    searchText: `${c.names.zh} ${c.names.en}`,
    filterTags: {
      element: String(c.elementId),
      rarity: String(c.rarity),
    },
  }));

  const charPickerFilters: EntityPickerFilterGroup[] = [
    {
      key: 'element',
      allLabel: s.plazaFilterAll,
      options: (catalog.elements ?? []).map((el) => ({
        value: String(el.id),
        label: el.names[locale],
        icon: el.colorIcon,
      })),
    },
    {
      key: 'rarity',
      allLabel: s.plazaFilterAll,
      options: [
        { value: '5', label: '5★' },
        { value: '4', label: '4★' },
      ],
    },
  ];

  return (
    <div class="csim-stack">
      <div class="csim-row-between">
        <h3 class="csim-section-label">{s.rosterHeading}</h3>
        {hasExperimentalChars && (
          <label class="csim-checkbox" data-testid="experimental-toggle">
            <input
              type="checkbox"
              checked={showExp}
              onChange={(e) => {
                store.showExperimental.value = (e.target as HTMLInputElement).checked;
              }}
            />
            <span>{s.experimentalToggle}</span>
          </label>
        )}
      </div>

      {hasExperimentalChars && showExp && (
        <p class="csim-callout csim-callout--warn">{s.experimentalWarning}</p>
      )}

      <ResourceRulesPanel store={store} />

      {availableToAdd.length > 0 && sc.roster.length < 4 && (
        <div class="csim-add-char-row">
          <button
            type="button"
            class="csim-btn csim-btn--sm csim-btn--brass"
            data-testid="roster-add-char-picker-btn"
            onClick={() => setCharPickerOpen(true)}
          >
            + {s.addCharacterBtn}
          </button>
          <select
            class="csim-select"
            aria-label={s.addCharacterPlaceholder}
            value={availableToAdd.some((c) => c.characterId === addCharId) ? addCharId : ''}
            onChange={(e) => {
              const cid = (e.target as HTMLSelectElement).value;
              setAddCharId(cid);
              if (cid) {
                addCharacter(cid);
                setAddCharId('');
              }
            }}
          >
            <option value="">{s.addCharacterPlaceholder}</option>
            {availableToAdd.map((c) => (
              <option key={c.characterId} value={c.characterId}>
                {c.names[locale]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div class={layout === 'grid' ? 'csim-build-roster-grid' : 'csim-stack'}>
        {sc.roster.map((member, idx) => (
          <CharacterBuildCard
            key={member.characterId}
            store={store}
            catalog={catalog}
            member={member}
            rosterIdx={idx}
            rosterCount={sc.roster.length}
            entry={charById.get(member.characterId)}
            onRemove={removeCharacter}
            onInspectPanel={setInspectedPanel}
          />
        ))}
      </div>

      <ReactorPanel store={store} catalog={catalog} />

      <EntityPickerModal
        open={charPickerOpen}
        title={s.addCharacterBtn}
        items={charPickerItems}
        filters={charPickerFilters}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        testId="roster-char-picker"
        onSelect={(id) => {
          if (id) addCharacter(id);
        }}
        onClose={() => setCharPickerOpen(false)}
      />

      {inspectedPanel && (
        <StatBreakdownModal
          store={store}
          catalog={catalog}
          inspected={inspectedPanel}
          onClose={() => setInspectedPanel(null)}
        />
      )}
    </div>
  );
}
