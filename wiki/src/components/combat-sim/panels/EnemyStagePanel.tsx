/**
 * Silver Palace Combat Simulator — Practical Stage Presets & Enemy Configuration Panel (A2 / B1)
 */

import { useEffect, useState } from 'preact/hooks';
import {
  RESONANCE_OVERFLOW_POLICY,
  type CombatScenario,
  type ResonanceOverflowPolicy,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { withBase } from '../../../data/paths';
import type { CombatWorkbenchStore } from '../store';
import { resolveCatalogElement } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';
import {
  EntityPickerModal,
  type EntityPickerFilterGroup,
  type EntityPickerItem,
} from '../ui/EntityPickerModal';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function EnemyStagePanel({ store, catalog }: Props) {
  const [selectedMoveTagId, setSelectedMoveTagId] = useState<number>(3000101);
  const [enemyPickerOpen, setEnemyPickerOpen] = useState<boolean>(false);
  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const isZhLike = locale === 'zh' || locale === 'zhtw';

  const enemyEntry =
    (sc ? catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId) : undefined) ??
    catalog.enemies[0];

  useEffect(() => {
    if (!enemyEntry) return;
    const valid = enemyEntry.moves.some((m) => m.skillTagId === selectedMoveTagId);
    if (!valid && enemyEntry.moves[0]) {
      setSelectedMoveTagId(enemyEntry.moves[0].skillTagId);
    }
  }, [enemyEntry, selectedMoveTagId]);

  if (!sc) return null;

  const elemNameLabel = (el: string): string => {
    switch (el) {
      case 'Fire':
        return s.resElemFire;
      case 'Ice':
        return s.resElemIce;
      case 'Thunder':
        return s.resElemThunder;
      case 'Gravity':
        return s.resElemGravity;
      case 'Radiation':
        return s.resElemRadiation;
      case 'Silver':
        return s.resElemSilver;
      case 'BlackIron':
        return s.resElemBlackIron;
      default:
        return el;
    }
  };

  const env = sc.environment;
  const activeStageId = env?.stagePresetId ?? '';
  const activeStage = activeStageId
    ? catalog.stages?.find((st) => st.id === activeStageId)
    : undefined;
  const featuredStages = (catalog.stages ?? []).filter(
    (st) => st.category === 'featured' || st.category === 'benchmark',
  );
  const brainstormStages = (catalog.stages ?? []).filter((st) => st.category === 'brainstorm');
  const longtermStages = (catalog.stages ?? []).filter((st) => st.category === 'long_term');
  const activeRoomAffix = env?.roomAffixId
    ? (catalog.roomAffixes ?? []).find((ra) => ra.affixId === env.roomAffixId)
    : undefined;

  const updateEnv = (patch: Partial<NonNullable<CombatScenario['environment']>>) => {
    store.updateScenario((prev) => {
      const merged = { ...(prev.environment ?? {}), ...patch };
      const hasAny =
        Boolean(merged.stagePresetId) ||
        Boolean(merged.envTeamAtkPctBp) ||
        Boolean(merged.initialFullUlt) ||
        Boolean(merged.roomAffixId);
      return { ...prev, environment: hasAny ? merged : undefined };
    });
  };

  const eff = res?.enemyEffectiveStats;
  const srcLabel = (
    src: 'override' | 'growth' | 'dummy' | 'shard' | 'fallback_estimate',
  ): string =>
    src === 'override'
      ? s.enemySrcOverride
      : src === 'growth'
        ? s.enemySrcGrowth
        : src === 'dummy'
          ? s.enemySrcDummy
          : src === 'fallback_estimate'
            ? s.enemySrcFallback
            : s.enemySrcShard;

  const activeOverrideLabels: string[] = [];
  if (sc.enemy.maxHp !== undefined) activeOverrideLabels.push(s.enemyMaxHpLabel.split(/[（(]/)[0]!);
  if (sc.enemy.atkOverride !== undefined) activeOverrideLabels.push(s.enemyAtkLabel);
  if (sc.enemy.defenseOverride !== undefined) activeOverrideLabels.push(s.enemyDefLabel);
  if (sc.enemy.elementResOverride !== undefined) activeOverrideLabels.push(s.enemyResLabel);
  if (sc.enemy.resonanceResOverride !== undefined) activeOverrideLabels.push(s.enemyResonanceResLabel);
  if (sc.enemy.abnormalThreshold !== undefined) activeOverrideLabels.push(s.enemyAbnThresholdLabel);
  if (sc.enemy.maxStunOverride !== undefined) activeOverrideLabels.push(s.enemyMaxStunLabel);
  if (sc.enemy.normalDmgRedOverride !== undefined) activeOverrideLabels.push(s.enemyNormalDmgRedLabel);

  const selectEnemyId = (nextId: string) => {
    const nextEnemy = catalog.enemies.find((en) => en.enemyId === nextId);
    const nextScenarioKey = nextEnemy?.scenarios[0]?.key ?? 'default';
    const validMoveSet = new Set((nextEnemy?.moves ?? []).map((m) => m.skillTagId));
    const firstMove = nextEnemy?.moves[0]?.skillTagId;
    store.updateScenario((prev) => ({
      ...prev,
      enemy: {
        ...prev.enemy,
        enemyId: nextId,
        elementResOverride: undefined,
        scenarioKey: nextScenarioKey,
        autoAttackMoveTagId: prev.enemy.enableAutoAttacks ? firstMove : undefined,
        resonanceResOverride: nextEnemy?.isCustomDummy
          ? (prev.enemy.resonanceResOverride ?? 0)
          : undefined,
      },
      enemyScript: (prev.enemyScript ?? []).filter((em) => validMoveSet.has(em.skillTagId)),
      environment: prev.environment ? { ...prev.environment, stagePresetId: undefined } : undefined,
    }));
  };

  const monsterTypeLabel = (en: (typeof catalog.enemies)[number]): string => {
    if (en.isCustomDummy) return s.enemyTypeDummy;
    if (en.isBoss) return s.enemyTypeBoss;
    if (en.monsterType === 'Elite') return s.enemyTypeElite;
    return s.enemyTypeNormal;
  };

  const enemyPickerItems: EntityPickerItem[] = catalog.enemies.map((en) => ({
    id: en.enemyId,
    name: en.names[locale],
    subtitle: s.enemyPickerSubFmt
      .replace('{lv}', String(sc.enemy.level))
      .replace('{stun}', String(en.maxStun))
      .replace('{thr}', String(en.resonanceThreshold)),
    icon: en.icon,
    rarity: en.isBoss ? 5 : en.monsterType === 'Elite' ? 4 : 3,
    badge: monsterTypeLabel(en),
    searchText: `${en.names.zh} ${en.names.en}`,
    filterTags: {
      tier: en.isCustomDummy ? 'dummy' : en.isBoss ? 'boss' : en.monsterType === 'Elite' ? 'elite' : 'normal',
    },
  }));

  const enemyPickerFilters: EntityPickerFilterGroup[] = [
    {
      key: 'tier',
      allLabel: s.plazaFilterAll,
      options: [
        { value: 'boss', label: s.enemyTypeBoss },
        { value: 'elite', label: s.enemyTypeElite },
        { value: 'normal', label: s.enemyTypeNormal },
        { value: 'dummy', label: s.enemyTypeDummy },
      ],
    },
  ];

  return (
    <div class="csim-stack">
      {/* Phase A2: Practical Endgame Stage Presets & Environment Modifiers */}
      {catalog.stages && catalog.stages.length > 0 && (
        <div class="csim-subcard csim-stage-panel" data-testid="stage-preset-panel">
          <div class="csim-row-between">
            <h3 class="csim-section-label">{s.stagePresetHeading}</h3>
            {activeStage && (
              <span class="csim-badge csim-badge--brass csim-mono">
                Lv.{activeStage.level} · {s.attrDef} {activeStage.defense}
                {activeStage.targetCount > 1 ? ` · ×${activeStage.targetCount}` : ''}
              </span>
            )}
          </div>
          <label class="csim-field">
            <span>{s.stagePresetSelectLabel}</span>
            <select
              data-testid="stage-preset-select"
              value={activeStageId}
              onChange={(e) => {
                const sid = (e.target as HTMLSelectElement).value;
                if (!sid) {
                  updateEnv({ stagePresetId: undefined });
                  return;
                }
                const found = catalog.stages!.find((st) => st.id === sid);
                if (found) store.applyStagePreset(found);
              }}
            >
              <option value="">{s.stagePresetCustom}</option>
              {featuredStages.length > 0 && (
                <optgroup label={s.stageGroupFeatured}>
                  {featuredStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.names[locale]}
                    </option>
                  ))}
                </optgroup>
              )}
              {brainstormStages.length > 0 && (
                <optgroup label={s.stageGroupBrainstorm}>
                  {brainstormStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.names[locale]}
                    </option>
                  ))}
                </optgroup>
              )}
              {longtermStages.length > 0 && (
                <optgroup label={s.stageGroupLongterm}>
                  {longtermStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.names[locale]}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {activeStage && !activeStage.hasEnemyMoveShard && (
            <div class="csim-stack csim-stack--tight" data-testid="stage-source-provenance">
              <p class="csim-equip-desc">{s.stageDummyMoveShellHint}</p>
              <p class="csim-mono csim-muted csim-subtext">
                {s.stageSourceArchetypeFmt.replace('{id}', activeStage.sourceArchetypeId)}
              </p>
            </div>
          )}

          <div class="csim-stage-env-grid" data-testid="stage-env-controls">
            <label class="csim-field">
              <span>{s.stageEnvAtkPctLabel}</span>
              <input
                type="number"
                step="5"
                min="-100"
                max="500"
                data-testid="stage-env-atk-input"
                value={Math.round(((env?.envTeamAtkPctBp ?? 0) / 100) * 10) / 10}
                onChange={(e) => {
                  const raw = Number((e.target as HTMLInputElement).value);
                  const bp = Number.isFinite(raw) ? Math.round(raw * 100) : 0;
                  updateEnv({ envTeamAtkPctBp: bp || undefined });
                }}
              />
            </label>
            <label class="csim-field">
              <span>{s.stageEnvRoomAffixLabel}</span>
              <select
                data-testid="stage-room-affix-select"
                value={env?.roomAffixId ?? ''}
                onChange={(e) => {
                  const v = (e.target as HTMLSelectElement).value;
                  updateEnv({ roomAffixId: v || undefined });
                }}
              >
                <option value="">{s.stageEnvRoomAffixNone}</option>
                {(catalog.roomAffixes ?? []).map((ra) => (
                  <option key={ra.affixId} value={ra.affixId}>
                    {isZhLike ? ra.labelZh : ra.labelEn}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label class="csim-checkbox">
            <input
              type="checkbox"
              data-testid="stage-env-full-ult-checkbox"
              checked={Boolean(env?.initialFullUlt)}
              onChange={(e) => {
                const checked = (e.target as HTMLInputElement).checked;
                store.updateScenario((prev) => ({
                  ...prev,
                  roster: prev.roster.map((m) => {
                    if (m.initialPermanentLiquid === undefined) return m;
                    const { initialPermanentLiquid: _drop, ...rest } = m;
                    return rest;
                  }),
                  environment: {
                    ...(prev.environment ?? {}),
                    initialFullUlt: checked || undefined,
                  },
                }));
              }}
            />
            <span>{s.stageEnvInitUltLabel}</span>
          </label>
          {activeRoomAffix && (
            <p class="csim-equip-desc">
              {isZhLike ? activeRoomAffix.descZh : activeRoomAffix.descEn}
            </p>
          )}
        </div>
      )}

      <div class="csim-row-between csim-wrap">
        <h3 class="csim-section-label">{s.enemyHeading}</h3>
        <div class="csim-row-gap">
          <button
            type="button"
            class="csim-btn csim-btn--brass csim-btn--xs"
            data-testid="enemy-picker-btn"
            onClick={() => setEnemyPickerOpen(true)}
          >
            {s.pickerOpenBtn}
          </button>
          {enemyEntry?.isCustomDummy ? (
            <span class="csim-badge csim-badge--brass">{s.enemyCustomDummyBadge}</span>
          ) : enemyEntry ? (
            <a
              class="csim-wiki-link"
              href={withBase(`/enemies/${enemyEntry.enemyId}/`)}
              target="_blank"
              rel="noopener"
              data-testid="enemy-wiki-link"
            >
              {s.wikiDetailLinkLabel} ↗
            </a>
          ) : null}
        </div>
      </div>

      {/* Visual Enemy Showcase + Synchronized Target Select */}
      <div class="csim-entity-showcase">
        {enemyEntry?.isCustomDummy || !enemyEntry?.icon ? (
          <span class="csim-hud-dummy-badge" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="3.5" />
              <line x1="12" y1="2" x2="12" y2="6" />
              <line x1="12" y1="18" x2="12" y2="22" />
              <line x1="2" y1="12" x2="6" y2="12" />
              <line x1="18" y1="12" x2="22" y2="12" />
            </svg>
          </span>
        ) : (
          <EntityIcon
            src={enemyEntry.icon}
            alt={enemyEntry.names[locale]}
            size={42}
            rarity={enemyEntry.isBoss ? 5 : enemyEntry.monsterType === 'Elite' ? 4 : 3}
            fallbackText={enemyEntry.names[locale]}
          />
        )}
        <div class="csim-entity-showcase__body">
          <select
            class="csim-select csim-entity-showcase__select"
            aria-label={s.enemySelectLabel}
            value={sc.enemy.enemyId}
            data-testid="enemy-target-select"
            onChange={(e) => selectEnemyId((e.target as HTMLSelectElement).value)}
          >
            {catalog.enemies.map((en) => (
              <option key={en.enemyId} value={en.enemyId}>
                [{monsterTypeLabel(en)}] {en.names[locale]}
              </option>
            ))}
          </select>
          {enemyEntry && (
            <span class="csim-mono csim-subtext csim-muted">
              {monsterTypeLabel(enemyEntry)} · Lv.{sc.enemy.level}
            </span>
          )}
        </div>
      </div>

      <EntityPickerModal
        open={enemyPickerOpen}
        title={s.enemySelectLabel}
        items={enemyPickerItems}
        selectedId={sc.enemy.enemyId}
        filters={enemyPickerFilters}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        testId="enemy-picker"
        onSelect={(id) => {
          if (id) selectEnemyId(id);
        }}
        onClose={() => setEnemyPickerOpen(false)}
      />

      {enemyEntry && (
        <p class="csim-boss-meta csim-mono">
          {s.enemyBossMetaFmt
            .replace('{ten}', String(enemyEntry.baseTenacity))
            .replace('{stun}', String(enemyEntry.maxStun))
            .replace('{thr}', String(enemyEntry.resonanceThreshold))}
        </p>
      )}

      <label class="csim-field">
        <span>{s.enemyScenarioLabel}</span>
        <select
          value={sc.enemy.scenarioKey}
          onChange={(e) => {
            const key = (e.target as HTMLSelectElement).value;
            store.updateScenario((prev) => ({
              ...prev,
              enemy: { ...prev.enemy, scenarioKey: key },
            }));
          }}
        >
          {(enemyEntry?.scenarios ?? [{ key: 'default', attackIntervalSec: 1.5, skillTagIds: [] }]).map(
            (scOpt) => (
              <option key={scOpt.key} value={scOpt.key}>
                {scOpt.key === 'default'
                  ? `${s.enemyScenarioDefault} (${scOpt.attackIntervalSec}s)`
                  : scOpt.key === 'sc1'
                    ? `${s.enemyScenarioSc1} (${scOpt.attackIntervalSec}s)`
                    : `${scOpt.key} (${scOpt.attackIntervalSec}s)`}
              </option>
            ),
          )}
        </select>
      </label>

      <div class="csim-field-grid csim-field-grid--2">
        <label class="csim-field">
          <span>{s.enemyLevelLabel}</span>
          <input
            type="number"
            min={1}
            max={120}
            value={sc.enemy.level}
            onInput={(e) => {
              const v = Math.max(1, Math.min(120, Number((e.target as HTMLInputElement).value) || 80));
              store.updateScenario((prev) => ({ ...prev, enemy: { ...prev.enemy, level: v } }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyDefLabel}</span>
          <small class="csim-subtext csim-muted">{s.enemyDefHint}</small>
          <input
            type="number"
            min={0}
            value={sc.enemy.defenseOverride ?? ''}
            placeholder="1000"
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, defenseOverride: raw ? Number(raw) : undefined },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyMaxHpLabel}</span>
          <input
            type="number"
            min={1}
            placeholder="1000000"
            value={sc.enemy.maxHp ?? ''}
            onChange={(e) => {
              const maxHp = e.currentTarget.value ? Number(e.currentTarget.value) : undefined;
              store.updateScenario((prev) => ({ ...prev, enemy: { ...prev.enemy, maxHp } }));
            }}
          />
        </label>
        <label class="csim-checkbox">
          <input
            type="checkbox"
            checked={Boolean(sc.enemy.lockOneHp)}
            onChange={(e) => {
              const lockOneHp = e.currentTarget.checked;
              store.updateScenario((prev) => ({ ...prev, enemy: { ...prev.enemy, lockOneHp } }));
            }}
          />
          <span>{s.enemyLockOneHpLabel}</span>
        </label>
        <label class="csim-field">
          <span>{s.enemyResLabel}</span>
          <small class="csim-subtext csim-muted">{s.enemyResHint}</small>
          <input
            type="number"
            step={0.05}
            value={sc.enemy.elementResOverride ?? ''}
            placeholder={s.enemyShardDefaultPlaceholder}
            onChange={(e) => {
              const v = e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value);
              if (v !== undefined && !Number.isFinite(v)) return;
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, elementResOverride: v },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyResonanceResLabel}</span>
          <input
            type="number"
            step={0.05}
            placeholder={enemyEntry?.isCustomDummy ? '0' : s.enemyAutoPlaceholder}
            value={sc.enemy.resonanceResOverride ?? ''}
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              const v = raw === '' ? undefined : Number(raw);
              if (v !== undefined && !Number.isFinite(v)) return;
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, resonanceResOverride: v },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyAbnThresholdLabel}</span>
          <input
            type="number"
            min={1}
            step={100}
            placeholder={String(enemyEntry?.resonanceThreshold ?? 1000)}
            value={sc.enemy.abnormalThreshold ?? ''}
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              const v = raw === '' ? undefined : Math.max(1, Number(raw));
              if (v !== undefined && !Number.isFinite(v)) return;
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, abnormalThreshold: v },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyMaxStunLabel}</span>
          <input
            type="number"
            min={1}
            step={500}
            placeholder={String(enemyEntry?.maxStun ?? 5000)}
            value={sc.enemy.maxStunOverride ?? ''}
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              const v = raw === '' ? undefined : Math.max(1, Number(raw));
              if (v !== undefined && !Number.isFinite(v)) return;
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, maxStunOverride: v },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyNormalDmgRedLabel}</span>
          <input
            type="number"
            step={0.05}
            placeholder={s.enemyAutoPlaceholder}
            value={sc.enemy.normalDmgRedOverride ?? ''}
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              const v = raw === '' ? undefined : Number(raw);
              if (v !== undefined && !Number.isFinite(v)) return;
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, normalDmgRedOverride: v },
              }));
            }}
          />
        </label>
        <label class="csim-field">
          <span>{s.enemyAtkLabel}</span>
          <input
            type="number"
            min={0}
            value={sc.enemy.atkOverride ?? ''}
            placeholder={s.enemyAutoPlaceholder}
            onChange={(e) => {
              const raw = (e.target as HTMLInputElement).value.trim();
              store.updateScenario((prev) => ({
                ...prev,
                enemy: { ...prev.enemy, atkOverride: raw ? Number(raw) : undefined },
              }));
            }}
          />
        </label>
      </div>

      <label class="csim-field">
        <span>{s.enemyStatModeLabel}</span>
        <select
          data-testid="enemy-stat-mode-select"
          value={sc.enemy.statMode === 'level_growth' ? 'level_growth' : 'dummy'}
          disabled={!enemyEntry?.growthTableId}
          onChange={(e) => {
            const nextMode =
              (e.target as HTMLSelectElement).value === 'level_growth'
                ? ('level_growth' as const)
                : ('dummy' as const);
            store.updateScenario((prev) => ({
              ...prev,
              enemy: {
                ...prev.enemy,
                statMode: nextMode === 'level_growth' ? 'level_growth' : undefined,
              },
            }));
          }}
        >
          <option value="dummy">{s.enemyStatModeDummy}</option>
          {enemyEntry?.growthTableId && (
            <option value="level_growth">{s.enemyStatModeGrowth}</option>
          )}
        </select>
      </label>

      {activeOverrideLabels.length > 0 && (
        <div
          class="csim-callout csim-callout--warn csim-row-between"
          data-testid="enemy-retained-overrides"
        >
          <span class="csim-subtext">
            {s.enemyRetainedOverridesFmt
              .replace('{count}', String(activeOverrideLabels.length))
              .replace('{items}', activeOverrideLabels.join(' / '))}
          </span>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid="enemy-clear-overrides-btn"
            onClick={() =>
              store.updateScenario((prev) => ({
                ...prev,
                enemy: {
                  ...prev.enemy,
                  maxHp: undefined,
                  atkOverride: undefined,
                  defenseOverride: undefined,
                  elementResOverride: undefined,
                  resonanceResOverride: undefined,
                  abnormalThreshold: undefined,
                  maxStunOverride: undefined,
                  normalDmgRedOverride: undefined,
                },
              }))
            }
          >
            {s.enemyClearOverridesBtn}
          </button>
        </div>
      )}

      {eff && (
        <div class="csim-subcard csim-enemy-eff-card" data-testid="enemy-effective-stats">
          <span class="csim-section-label">{s.enemyEffectiveHeading}</span>
          <div class="csim-enemy-eff-grid csim-mono">
            <span>
              {s.attrMaxHp} <b>{Math.round(eff.maxHp).toLocaleString()}</b>{' '}
              <em class={`csim-src-chip is-${eff.maxHpSource}`}>{srcLabel(eff.maxHpSource)}</em>
            </span>
            <span>
              {s.attrAtk} <b>{eff.atk.toFixed(2).replace(/\.00$/, '')}</b>{' '}
              <em class={`csim-src-chip is-${eff.atkSource}`}>{srcLabel(eff.atkSource)}</em>
            </span>
            <span>
              {s.attrDef} <b>{eff.defense.toFixed(1).replace(/\.0$/, '')}</b>{' '}
              <em class={`csim-src-chip is-${eff.defenseSource}`}>{srcLabel(eff.defenseSource)}</em>
            </span>
            <span>
              {s.enemyShortResRes}{' '}
              <b>{(eff.resonanceRes * 100).toFixed(0)}%</b>{' '}
              <em class={`csim-src-chip is-${eff.resonanceResSource}`}>
                {srcLabel(eff.resonanceResSource)}
              </em>
            </span>
            <span>
              {s.enemyShortResThr}{' '}
              <b>{eff.abnormalThreshold}</b>{' '}
              <em class={`csim-src-chip is-${eff.abnormalThresholdSource}`}>
                {srcLabel(eff.abnormalThresholdSource)}
              </em>
            </span>
            <span>
              {s.enemyShortMaxStun}{' '}
              <b>{eff.maxStun}</b>{' '}
              <em class={`csim-src-chip is-${eff.maxStunSource}`}>
                {srcLabel(eff.maxStunSource)}
              </em>
            </span>
          </div>
          <p class="csim-subtext csim-muted" data-testid="enemy-break-exploit-status">
            {s.enemyBreakExploitStatusFmt
              .replace('{defLoss}', (eff.breakDefLossFinal * 100).toFixed(2))
              .replace('{accumRate}', (eff.stunAccumRateFinal * 100).toFixed(2))}
          </p>
          {eff.fallbackReasons && Object.keys(eff.fallbackReasons).length > 0 && (
            <p class="csim-subtext csim-warn-text" data-testid="enemy-fallback-note">
              {s.enemyFallbackNoteFmt.replace('{fields}', Object.keys(eff.fallbackReasons).join(', '))}
            </p>
          )}
          <div
            class="csim-res-blended-chips csim-enemy-res-strip"
            data-testid="enemy-effective-res-strip"
          >
            {Object.entries(eff.elementResistances).map(([el, info]) => {
              const elDef = resolveCatalogElement(catalog, undefined, el);
              const elIcon = elDef?.colorIcon ? withBase(elDef.colorIcon) : null;
              return (
                <span key={el} class={`csim-mono csim-enemy-res-chip ${elDef ? `csim-elem-${elDef.id}` : ''}`.trim()}>
                  {elIcon && <img src={elIcon} alt="" width={13} height={13} loading="lazy" />}
                  <span>
                    {elemNameLabel(el)} <b>{(info.value * 100).toFixed(0)}%</b> ({srcLabel(info.source)}
                    {info.source === 'override'
                      ? ` · ${s.enemyDataShort} ${(info.shardDefault * 100).toFixed(0)}%`
                      : ''}
                    )
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <label class="csim-checkbox">
        <input
          type="checkbox"
          checked={Boolean(sc.enemy.enableAutoAttacks)}
          onChange={(e) => {
            const checked = (e.target as HTMLInputElement).checked;
            const defaultMove = enemyEntry?.moves[0]?.skillTagId ?? 3000101;
            store.updateScenario((prev) => ({
              ...prev,
              enemy: {
                ...prev.enemy,
                enableAutoAttacks: checked,
                autoAttackMoveTagId: checked
                  ? (prev.enemy.autoAttackMoveTagId ?? defaultMove)
                  : undefined,
              },
            }));
          }}
        />
        <span>{s.enemyAutoAttackLabel}</span>
      </label>

      <div class="csim-subcard" data-testid="resonance-policy-card">
        <div class="csim-row-between">
          <span class="csim-section-label">{s.resonanceHeading}</span>
          <span class="csim-badge csim-badge--warn">{s.resonancePendingBadge}</span>
        </div>
        <label class="csim-field">
          <span>{s.resonanceOverflowLabel}</span>
          <select
            value={sc.resonanceOverflowPolicy ?? RESONANCE_OVERFLOW_POLICY.TriggerOwner}
            data-testid="resonance-overflow-select"
            onChange={(e) => {
              const pol = (e.target as HTMLSelectElement).value as ResonanceOverflowPolicy;
              store.updateScenario((prev) => ({
                ...prev,
                resonanceOverflowPolicy: pol,
              }));
            }}
          >
            <option value={RESONANCE_OVERFLOW_POLICY.TriggerOwner}>
              {s.resonanceOverflowTrigger}
            </option>
            <option value={RESONANCE_OVERFLOW_POLICY.TopContributor}>
              {s.resonanceOverflowTop}
            </option>
          </select>
        </label>
        <p class="csim-equip-desc">{s.resonancePendingHint}</p>
      </div>

      <div class="csim-subcard" data-testid="multitarget-slots-card">
        <div class="csim-row-between">
          <span class="csim-section-label">
            {s.targetSlotsHeading} ({1 + (sc.extraTargets?.length ?? 0)}/4)
          </span>
          {(sc.extraTargets?.length ?? 0) < 3 && (
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              data-testid="add-target-slot-btn"
              onClick={() => {
                store.updateScenario((prev) => {
                  const existing = prev.extraTargets ?? [];
                  if (existing.length >= 3) return prev;
                  const nextSlotNum = existing.length + 2;
                  let candId = `target_${nextSlotNum}`;
                  const used = new Set(existing.map((t) => t.targetId));
                  while (used.has(candId)) candId = `${candId}_x`;
                  return {
                    ...prev,
                    extraTargets: [
                      ...existing,
                      {
                        targetId: candId,
                        label: s.enemyTargetSlotDefaultFmt.replace('{n}', String(nextSlotNum)),
                        defenseOverride: prev.enemy.defenseOverride ?? 1000,
                        elementResOverride: prev.enemy.elementResOverride,
                        maxHp: prev.enemy.maxHp ?? 1_000_000,
                      },
                    ],
                  };
                });
              }}
            >
              {s.addTargetSlotBtn}
            </button>
          )}
        </div>
        {(sc.extraTargets ?? []).map((et, etIdx) => (
          <div key={et.targetId} class="csim-stack csim-stack--tight">
            <div class="csim-row-between">
              <span class="csim-mono">
                {s.targetSlotLabelFmt.replace('{n}', String(etIdx + 2))} ({et.targetId})
              </span>
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                onClick={() =>
                  store.updateScenario((prev) => {
                    const nextExtra = (prev.extraTargets ?? []).filter((_, i) => i !== etIdx);
                    return {
                      ...prev,
                      extraTargets: nextExtra.length > 0 ? nextExtra : undefined,
                      commands: prev.commands.map((c) =>
                        c.targetId === et.targetId ? { ...c, targetId: undefined } : c,
                      ),
                    };
                  })
                }
              >
                ✕
              </button>
            </div>
            <div class="csim-field-grid csim-field-grid--2">
              <label class="csim-field">
                <span>{s.targetSlotMaxHp}</span>
                <input
                  type="number"
                  min={1}
                  step={1000}
                  value={et.maxHp ?? sc.enemy.maxHp ?? 1_000_000}
                  onChange={(e) => {
                    const raw = (e.target as HTMLInputElement).value.trim();
                    const v = raw === '' ? undefined : Math.max(1, Number(raw) || 1);
                    store.updateScenario((prev) => ({
                      ...prev,
                      extraTargets: (prev.extraTargets ?? []).map((x, i) =>
                        i === etIdx ? { ...x, maxHp: v } : x,
                      ),
                    }));
                  }}
                />
              </label>
              <label class="csim-field">
                <span>{s.targetSlotDef}</span>
                <input
                  type="number"
                  min={0}
                  value={et.defenseOverride ?? sc.enemy.defenseOverride ?? 1000}
                  onChange={(e) => {
                    const v = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                    store.updateScenario((prev) => ({
                      ...prev,
                      extraTargets: (prev.extraTargets ?? []).map((x, i) =>
                        i === etIdx ? { ...x, defenseOverride: v } : x,
                      ),
                    }));
                  }}
                />
              </label>
              <label class="csim-field">
                <span>{s.targetSlotRes}</span>
                <input
                  type="number"
                  step={0.05}
                  value={et.elementResOverride ?? ''}
                  placeholder={s.enemyShardDefaultPlaceholder}
                  onChange={(e) => {
                    const v = e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value);
                    if (v !== undefined && !Number.isFinite(v)) return;
                    store.updateScenario((prev) => ({
                      ...prev,
                      extraTargets: (prev.extraTargets ?? []).map((x, i) =>
                        i === etIdx ? { ...x, elementResOverride: v } : x,
                      ),
                    }));
                  }}
                />
              </label>
              <label class="csim-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(et.stunned)}
                  onChange={(e) => {
                    const chk = (e.target as HTMLInputElement).checked;
                    store.updateScenario((prev) => ({
                      ...prev,
                      extraTargets: (prev.extraTargets ?? []).map((x, i) =>
                        i === etIdx ? { ...x, stunned: chk } : x,
                      ),
                    }));
                  }}
                />
                <span>{s.targetSlotStunned}</span>
              </label>
            </div>
          </div>
        ))}
      </div>

      <div class="csim-subcard">
        <div class="csim-row-between">
          <span class="csim-section-label">{s.enemyScriptHeading}</span>
          <button
            type="button"
            class="csim-btn csim-btn--sm"
            data-testid="insert-enemy-move-btn"
            disabled={!enemyEntry || enemyEntry.moves.length === 0}
            onClick={() => {
              const moveTag = selectedMoveTagId || enemyEntry?.moves[0]?.skillTagId || 3000101;
              store.updateScenario((prev) => ({
                ...prev,
                enemyScript: [
                  ...(prev.enemyScript ?? []),
                  {
                    id: `em_${(prev.enemyScript?.length ?? 0) + 1}`,
                    skillTagId: moveTag,
                    startWorldMs: 0,
                  },
                ],
              }));
            }}
          >
            + {s.enemyAddMoveBtn}
          </button>
        </div>
        {enemyEntry && enemyEntry.moves.length > 0 && (
          <label class="csim-field">
            <span>{s.enemyMoveSelectLabel}</span>
            <select
              value={selectedMoveTagId}
              data-testid="enemy-move-select"
              onChange={(e) => setSelectedMoveTagId(Number((e.target as HTMLSelectElement).value))}
            >
              {enemyEntry.moves.map((mv) => (
                <option key={mv.skillTagId} value={mv.skillTagId}>
                  {isZhLike ? mv.labels.zh : mv.labels.en}
                </option>
              ))}
            </select>
          </label>
        )}
        {(sc.enemyScript ?? []).map((em, idx) => {
          const mvOpt = enemyEntry?.moves.find((m) => m.skillTagId === em.skillTagId);
          return (
            <div key={em.id} class="csim-script-row">
              <span
                class="csim-mono csim-truncate"
                title={mvOpt ? (isZhLike ? mvOpt.labels.zh : mvOpt.labels.en) : String(em.skillTagId)}
              >
                {em.skillTagId}
                {mvOpt?.canClash ? ` ${s.enemyMoveClashTag}` : ''}
                {mvOpt?.hasVulnerableWindow ? ` ${s.enemyMovePoiseTag}` : ''}
              </span>
              <label class="csim-inline-field">
                <span>{s.enemyMoveTimeLabel}</span>
                <input
                  type="number"
                  min={0}
                  max={sc.durationMs}
                  step={50}
                  value={em.startWorldMs}
                  onChange={(e) => {
                    const t = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                    store.updateScenario((prev) => ({
                      ...prev,
                      enemyScript: (prev.enemyScript ?? []).map((x, i) =>
                        i === idx ? { ...x, startWorldMs: t } : x,
                      ),
                    }));
                  }}
                />
              </label>
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                onClick={() =>
                  store.updateScenario((prev) => ({
                    ...prev,
                    enemyScript: (prev.enemyScript ?? []).filter((_, i) => i !== idx),
                  }))
                }
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
