/**
 * Silver Palace Combat Simulator — Character Computed Panel & Manual Override Section (Phase B1 -> V3.3)
 *
 * Displays localized attribute labels paired with Wiki attribute icons (`.csim-mono-plate` dark plate
 * on Light Vellum for white-silhouette icons, color element icon for elemental DMG bonuses),
 * clickable provenance breakdown modals, manual panel overrides, and initial Ult/Reactor controls.
 */

import type { ActorPanelSummary, CombatScenario, RosterLoadout } from '../../../combat/index.ts';
import type {
  CombatSimEntityCatalog,
  SimCharacterCatalogEntry,
} from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';
import { EntityIcon } from '../ui/EntityIcon';
import type { InspectedPanelTarget } from './StatBreakdownModal';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog?: CombatSimEntityCatalog;
  readonly sc: CombatScenario;
  readonly member: RosterLoadout;
  readonly entry?: SimCharacterCatalogEntry;
  readonly panel?: ActorPanelSummary;
  readonly hasOverride: boolean;
  readonly hasPresetExtras: boolean;
  readonly extraModifierItems: readonly { readonly label: string; readonly valueText: string }[];
  readonly elemNameLabel: (el: string) => string;
  readonly formatAttrDisplayName: (key: string) => string;
  readonly onInspectPanel: (target: InspectedPanelTarget) => void;
  readonly updateRosterMember: (updater: (prev: RosterLoadout) => RosterLoadout) => void;
  readonly setPanelOverrideField: (key: string, rawVal: string) => void;
}

const ELEM_DMG_ATTR_RE = /^ATK_(Fire|Ice|Thunder|Gravity|Radiation|Silver|BlackIron)Damage/;

export function CharacterPanelStatsSection({
  store,
  catalog,
  sc,
  member,
  entry,
  panel,
  hasOverride,
  hasPresetExtras,
  extraModifierItems,
  elemNameLabel,
  formatAttrDisplayName,
  onInspectPanel,
  updateRosterMember,
  setPanelOverrideField,
}: Props) {
  const s = store.strings.value;
  const locale = store.locale.value;
  const isZhLike = locale === 'zh' || locale === 'zhtw';
  const attrLabels = catalog?.equipment.attrLabels ?? {};

  const renderAttrIcon = (attrKey: string) => {
    const icon = attrLabels[attrKey]?.icon;
    if (!icon) return null;
    const isColorElem = ELEM_DMG_ATTR_RE.test(attrKey);
    return (
      <EntityIcon
        src={icon}
        size={14}
        fit="contain"
        monoPlate={!isColorElem}
        fallbackText=""
      />
    );
  };

  return (
    <>
      {/* Computed Panel Readout (Clickable Provenance Modal) */}
      {panel && (() => {
        const elemAttrKey = panel.elemName ? `ATK_${panel.elemName}Damage_Add_Rate` : null;
        const openBd = (attr: string, label: string) => {
          if (!panel.breakdowns) return;
          onInspectPanel({ characterId: member.characterId, attr, label });
        };
        return (
          <div class="csim-stack csim-stack--tight">
            <div class="csim-panel-readout">
              <button
                type="button"
                class="csim-panel-stat-btn"
                title={s.panelInspectBtnHint}
                data-testid={`panel-stat-${member.characterId}-ATK`}
                onClick={() => openBd('ATK', s.attrAtk)}
              >
                {renderAttrIcon('ATK')}
                <span>{s.attrAtk}</span> <b>{panel.atkDisplay}</b>{' '}
                <small>({panel.atkRaw.toFixed(4)})</small>
              </button>
              <button
                type="button"
                class="csim-panel-stat-btn"
                title={s.panelInspectBtnHint}
                data-testid={`panel-stat-${member.characterId}-MAXHP`}
                onClick={() => openBd('MAXHP', s.attrMaxHp)}
              >
                {renderAttrIcon('MAXHP')}
                <span>{s.attrMaxHp}</span> <b>{panel.maxHpDisplay}</b>
              </button>
              <button
                type="button"
                class="csim-panel-stat-btn"
                title={s.panelInspectBtnHint}
                data-testid={`panel-stat-${member.characterId}-DEF`}
                onClick={() => openBd('DEF', s.attrDef)}
              >
                {renderAttrIcon('DEF')}
                <span>{s.attrDef}</span> <b>{panel.defDisplay}</b>
              </button>
              <button
                type="button"
                class="csim-panel-stat-btn"
                title={s.panelInspectBtnHint}
                data-testid={`panel-stat-${member.characterId}-CR`}
                onClick={() => openBd('ATK_CriticalChance', s.attrCritRate)}
              >
                {renderAttrIcon('ATK_CriticalChance')}
                <span>{s.attrCritRate}</span> <b>{(panel.critChanceBp / 100).toFixed(1)}%</b>
              </button>
              <button
                type="button"
                class="csim-panel-stat-btn"
                title={s.panelInspectBtnHint}
                data-testid={`panel-stat-${member.characterId}-CD`}
                onClick={() => openBd('ATK_CriticalDamage', s.attrCritDmg)}
              >
                {renderAttrIcon('ATK_CriticalDamage')}
                <span>{s.attrCritDmg}</span> <b>{(panel.critDamageBp / 100).toFixed(1)}%</b>
              </button>
            </div>
            <details class="csim-panel-more" data-testid={`panel-more-${member.characterId}`}>
              <summary class="csim-equip-sublabel">{s.panelStatsMoreHeading}</summary>
              <div class="csim-panel-readout csim-panel-more__grid">
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Damage_Add_Rate', isZhLike ? '全伤' : 'All DMG')}
                >
                  {renderAttrIcon('ATK_Damage_Add_Rate')}
                  <span>{isZhLike ? '全伤' : 'All DMG'}</span>{' '}
                  <b>{((panel.allDmgBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                {panel.elemName && elemAttrKey && (
                  <button
                    type="button"
                    class="csim-panel-stat-btn"
                    title={s.panelInspectBtnHint}
                    onClick={() =>
                      openBd(
                        elemAttrKey,
                        `${elemNameLabel(panel.elemName!)}${isZhLike ? '伤' : ' DMG'}`,
                      )
                    }
                  >
                    {renderAttrIcon(elemAttrKey)}
                    <span>
                      {elemNameLabel(panel.elemName)}
                      {isZhLike ? '伤' : ' DMG'}
                    </span>{' '}
                    <b>{((panel.elemDmgBp ?? 0) / 100).toFixed(1)}%</b>
                  </button>
                )}
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Damage_Extra_Rate', isZhLike ? '加深' : 'Deepen')}
                >
                  {renderAttrIcon('ATK_Damage_Extra_Rate')}
                  <span>{isZhLike ? '加深' : 'Deepen'}</span>{' '}
                  <b>{((panel.deepenBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_FinalDamage_Add_Rate', isZhLike ? '终伤' : 'Final')}
                >
                  {renderAttrIcon('ATK_FinalDamage_Add_Rate')}
                  <span>{isZhLike ? '终伤' : 'Final'}</span>{' '}
                  <b>{((panel.finalDmgBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_IgnoreTargetDefence', isZhLike ? '无视防御' : 'Ign DEF')
                  }
                >
                  {renderAttrIcon('ATK_IgnoreTargetDefence')}
                  <span>{isZhLike ? '无视防御' : 'Ign DEF'}</span>{' '}
                  <b>{((panel.ignoreDefBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_NonBreakDamage', isZhLike ? '破势' : 'NonBreak')}
                >
                  {renderAttrIcon('ATK_NonBreakDamage')}
                  <span>{isZhLike ? '破势' : 'NonBreak'}</span>{' '}
                  <b>{((panel.nonBreakBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <span class="csim-panel-stat-btn is-static">
                  <span>{isZhLike ? '破韧系数' : 'Break Coeff'}</span>{' '}
                  <b>{((panel.breakCoeffBp ?? 0) / 100).toFixed(1)}%</b>
                </span>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_Pursue_BreakDEF', isZhLike ? '击破增势' : 'Break Exploit')
                  }
                >
                  {renderAttrIcon('ATK_Pursue_BreakDEF')}
                  <span>{isZhLike ? '击破增势' : 'Break Exploit'}</span>{' '}
                  <b>{Math.trunc(panel.pursueBreakDef ?? 100)}</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_ElementDamage_Spec', isZhLike ? '谐振穿透' : 'Res PEN')
                  }
                >
                  {renderAttrIcon('ATK_ElementDamage_Spec')}
                  <span>{isZhLike ? '谐振穿透' : 'Res PEN'}</span>{' '}
                  <b>{((panel.resPenBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_UltimateDamage_Add_Rate', isZhLike ? '绝技增伤' : 'Ult DMG')
                  }
                >
                  {renderAttrIcon('ATK_UltimateDamage_Add_Rate')}
                  <span>{isZhLike ? '绝技增伤' : 'Ult DMG'}</span>{' '}
                  <b>{((panel.ultDmgBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_Abn_CriticalChance', isZhLike ? '谐振暴击' : 'Res Crit Rate')
                  }
                >
                  {renderAttrIcon('ATK_Abn_CriticalChance')}
                  <span>{isZhLike ? '谐振暴击/暴伤' : 'Res Crit'}</span>{' '}
                  <b>
                    {((panel.resCritRateBp ?? 0) / 100).toFixed(1)}%/
                    {((panel.resCritAmpBp ?? 0) / 100).toFixed(1)}%
                  </b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() =>
                    openBd('ATK_AbnElemAccumEfficiency', isZhLike ? '谐振效率' : 'Res Eff')
                  }
                >
                  {renderAttrIcon('ATK_AbnElemAccumEfficiency')}
                  <span>{isZhLike ? '谐振效率' : 'Res Eff'}</span>{' '}
                  <b>{((panel.resEffBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('Liquid_AbsorbRate', isZhLike ? '永液吸收' : 'Liquid')}
                >
                  {renderAttrIcon('Liquid_AbsorbRate')}
                  <span>{isZhLike ? '永液吸收' : 'Liquid'}</span>{' '}
                  <b>{((panel.liquidAbsorbBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Heal_Add_Rate', isZhLike ? '治疗加成' : 'Heal Out')}
                >
                  {renderAttrIcon('ATK_Heal_Add_Rate')}
                  <span>{isZhLike ? '治疗加成' : 'Heal Out'}</span>{' '}
                  <b>{((panel.healOutBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
              </div>
            </details>
          </div>
        );
      })()}

      {/* Track B: Manual Panel Override & Initial Resources */}
      <div class="csim-override-box">
        <div class="csim-row-between">
          <span class="csim-section-label">{s.panelOverrideHeading}</span>
          {(hasOverride || hasPresetExtras) && (
            <div class="csim-row-gap">
              {hasOverride && (
                <span class="csim-badge csim-badge--brass">
                  {s.panelOverrideKeysFmt.replace(
                    '{keys}',
                    Object.keys(member.panelOverrides ?? {})
                      .map((k) => formatAttrDisplayName(k))
                      .join(' / '),
                  )}
                </span>
              )}
              {hasOverride && (
                <button
                  type="button"
                  class="csim-btn csim-btn--ghost csim-btn--xs"
                  data-testid={`clear-panel-overrides-${member.characterId}`}
                  onClick={() => updateRosterMember((m) => ({ ...m, panelOverrides: undefined }))}
                >
                  {s.presetModsClearOverridesBtn}
                </button>
              )}
              {hasPresetExtras && (
                <button
                  type="button"
                  class="csim-btn csim-btn--ghost csim-btn--xs"
                  data-testid={`clear-preset-extras-${member.characterId}`}
                  onClick={() =>
                    updateRosterMember((m) => ({
                      ...m,
                      extraPctOutBp: undefined,
                      extraFlatOut: undefined,
                      extraRatesBp: undefined,
                      disableDefaultAffixes: undefined,
                    }))
                  }
                >
                  {s.presetModsClearExtraBtn}
                </button>
              )}
            </div>
          )}
        </div>
        {hasOverride && hasPresetExtras && (
          <p class="csim-subtext csim-highlight" data-testid={`preset-mods-retained-${member.characterId}`}>
            {s.presetModsRetainedFmt.replace(
              '{items}',
              [
                ...extraModifierItems.map((it) => `${it.label} ${it.valueText}`),
                ...(member.disableDefaultAffixes ? [s.presetModsDefaultAffixOff] : []),
              ].join(' · '),
            )}
          </p>
        )}
        <p class="csim-hint">{s.panelOverrideScopeHint}</p>
        <div class="csim-field-grid csim-field-grid--3">
          <label class="csim-field">
            <span>{s.attrAtk}</span>
            <input
              type="number"
              step="0.0001"
              placeholder={panel ? String(panel.atkRaw.toFixed(2)) : ''}
              value={member.panelOverrides?.ATK ?? ''}
              onChange={(e) => setPanelOverrideField('ATK', (e.target as HTMLInputElement).value)}
            />
          </label>
          <label class="csim-field">
            <span>{s.attrMaxHp}</span>
            <input
              type="number"
              step="1"
              placeholder={panel ? String(panel.maxHpDisplay) : ''}
              value={member.panelOverrides?.MAXHP ?? ''}
              onChange={(e) => setPanelOverrideField('MAXHP', (e.target as HTMLInputElement).value)}
            />
          </label>
          <label class="csim-field">
            <span>{s.attrDef}</span>
            <input
              type="number"
              step="1"
              placeholder={panel ? String(panel.defDisplay) : ''}
              value={member.panelOverrides?.DEF ?? ''}
              onChange={(e) => setPanelOverrideField('DEF', (e.target as HTMLInputElement).value)}
            />
          </label>
        </div>
        <div class="csim-field-grid csim-field-grid--2">
          <label class="csim-field">
            <span>{s.attrCritRate}</span>
            <input
              type="number"
              step="0.1"
              placeholder={panel ? (panel.critChanceBp / 100).toFixed(1) : ''}
              value={
                member.panelOverrides?.ATK_CriticalChance !== undefined
                  ? Number((member.panelOverrides.ATK_CriticalChance / 100).toFixed(2))
                  : ''
              }
              onChange={(e) => {
                const raw = (e.target as HTMLInputElement).value.trim();
                if (!raw) setPanelOverrideField('ATK_CriticalChance', '');
                else {
                  const num = Number(raw);
                  if (Number.isFinite(num)) {
                    setPanelOverrideField('ATK_CriticalChance', String(Math.round(num * 100)));
                  }
                }
              }}
            />
          </label>
          <label class="csim-field">
            <span>{s.attrCritDmg}</span>
            <input
              type="number"
              step="0.1"
              placeholder={panel ? (panel.critDamageBp / 100).toFixed(1) : ''}
              value={
                member.panelOverrides?.ATK_CriticalDamage !== undefined
                  ? Number((member.panelOverrides.ATK_CriticalDamage / 100).toFixed(2))
                  : ''
              }
              onChange={(e) => {
                const raw = (e.target as HTMLInputElement).value.trim();
                if (!raw) setPanelOverrideField('ATK_CriticalDamage', '');
                else {
                  const num = Number(raw);
                  if (Number.isFinite(num)) {
                    setPanelOverrideField('ATK_CriticalDamage', String(Math.round(num * 100)));
                  }
                }
              }}
            />
          </label>
        </div>
        <div class="csim-field-grid csim-field-grid--2">
          <label class="csim-field">
            <span>
              {s.initialUltLiquidLabel} (0–{entry?.permanentLiquidMax ?? 100})
            </span>
            <div class="csim-row-gap">
              <input
                type="number"
                min={0}
                max={entry?.permanentLiquidMax ?? 120}
                step="1"
                data-testid={`init-ult-liquid-${member.characterId}`}
                value={member.initialPermanentLiquid ?? 0}
                onInput={(e) => {
                  const cap = entry?.permanentLiquidMax ?? 120;
                  const raw = Number((e.target as HTMLInputElement).value);
                  const v = Number.isFinite(raw) ? Math.max(0, Math.min(cap, raw)) : 0;
                  updateRosterMember((m) => ({
                    ...m,
                    initialPermanentLiquid: v > 0 ? v : undefined,
                  }));
                }}
              />
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                data-testid={`fill-ult-liquid-${member.characterId}`}
                onClick={() => {
                  const cap = entry?.permanentLiquidMax ?? 100;
                  const next = (member.initialPermanentLiquid ?? 0) >= cap ? undefined : cap;
                  updateRosterMember((m) => ({ ...m, initialPermanentLiquid: next }));
                }}
              >
                {(member.initialPermanentLiquid ?? 0) >= (entry?.permanentLiquidMax ?? 100)
                  ? s.resourceZeroBtn
                  : s.resourceFillFullBtn}
              </button>
            </div>
          </label>
          {sc.reactorMode !== 'shared_hilbert' && (
            <label class="csim-field">
              <span>{s.initialReactorEnergyLabel} (0–100)</span>
              <div class="csim-row-gap">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="1"
                  data-testid={`init-reactor-energy-${member.characterId}`}
                  value={member.initialReactorEnergy ?? 0}
                  onInput={(e) => {
                    const raw = Number((e.target as HTMLInputElement).value);
                    const v = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
                    updateRosterMember((m) => ({
                      ...m,
                      initialReactorEnergy: v > 0 ? v : undefined,
                    }));
                  }}
                />
                <button
                  type="button"
                  class="csim-btn csim-btn--ghost csim-btn--xs"
                  data-testid={`fill-reactor-energy-${member.characterId}`}
                  onClick={() => {
                    const next = (member.initialReactorEnergy ?? 0) >= 100 ? undefined : 100;
                    updateRosterMember((m) => ({ ...m, initialReactorEnergy: next }));
                  }}
                >
                  {(member.initialReactorEnergy ?? 0) >= 100
                    ? s.resourceZeroBtn
                    : s.resourceFillFullBtn}
                </button>
              </div>
            </label>
          )}
        </div>
      </div>
    </>
  );
}
