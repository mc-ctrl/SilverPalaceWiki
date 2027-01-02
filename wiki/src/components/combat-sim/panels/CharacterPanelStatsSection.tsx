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
                  onClick={() => openBd('ATK_Damage_Add_Rate', s.statAllDmg)}
                >
                  {renderAttrIcon('ATK_Damage_Add_Rate')}
                  <span>{s.statAllDmg}</span>{' '}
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
                        s.statElemDmgFmt.replace('{elem}', elemNameLabel(panel.elemName!)),
                      )
                    }
                  >
                    {renderAttrIcon(elemAttrKey)}
                    <span>
                      {s.statElemDmgFmt.replace('{elem}', elemNameLabel(panel.elemName))}
                    </span>{' '}
                    <b>{((panel.elemDmgBp ?? 0) / 100).toFixed(1)}%</b>
                  </button>
                )}
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Damage_Extra_Rate', s.statDeepen)}
                >
                  {renderAttrIcon('ATK_Damage_Extra_Rate')}
                  <span>{s.statDeepen}</span>{' '}
                  <b>{((panel.deepenBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_FinalDamage_Add_Rate', s.statFinalDmg)}
                >
                  {renderAttrIcon('ATK_FinalDamage_Add_Rate')}
                  <span>{s.statFinalDmg}</span>{' '}
                  <b>{((panel.finalDmgBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_IgnoreTargetDefence', s.statIgnoreDef)}
                >
                  {renderAttrIcon('ATK_IgnoreTargetDefence')}
                  <span>{s.statIgnoreDef}</span>{' '}
                  <b>{((panel.ignoreDefBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_NonBreakDamage', s.statNonBreak)}
                >
                  {renderAttrIcon('ATK_NonBreakDamage')}
                  <span>{s.statNonBreak}</span>{' '}
                  <b>{((panel.nonBreakBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <span class="csim-panel-stat-btn is-static">
                  <span>{s.statBreakCoeff}</span>{' '}
                  <b>{((panel.breakCoeffBp ?? 0) / 100).toFixed(1)}%</b>
                </span>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Pursue_BreakDEF', s.statBreakExploit)}
                >
                  {renderAttrIcon('ATK_Pursue_BreakDEF')}
                  <span>{s.statBreakExploit}</span>{' '}
                  <b>{Math.trunc(panel.pursueBreakDef ?? 100)}</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_ElementDamage_Spec', s.statResPen)}
                >
                  {renderAttrIcon('ATK_ElementDamage_Spec')}
                  <span>{s.statResPen}</span>{' '}
                  <b>{((panel.resPenBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_UltimateDamage_Add_Rate', s.statUltDmg)}
                >
                  {renderAttrIcon('ATK_UltimateDamage_Add_Rate')}
                  <span>{s.statUltDmg}</span>{' '}
                  <b>{((panel.ultDmgBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Abn_CriticalChance', s.statResCritRate)}
                >
                  {renderAttrIcon('ATK_Abn_CriticalChance')}
                  <span>{s.statResCritPair}</span>{' '}
                  <b>
                    {((panel.resCritRateBp ?? 0) / 100).toFixed(1)}%/
                    {((panel.resCritAmpBp ?? 0) / 100).toFixed(1)}%
                  </b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_AbnElemAccumEfficiency', s.statResEff)}
                >
                  {renderAttrIcon('ATK_AbnElemAccumEfficiency')}
                  <span>{s.statResEff}</span>{' '}
                  <b>{((panel.resEffBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('Liquid_AbsorbRate', s.statLiquidAbsorb)}
                >
                  {renderAttrIcon('Liquid_AbsorbRate')}
                  <span>{s.statLiquidAbsorb}</span>{' '}
                  <b>{((panel.liquidAbsorbBp ?? 0) / 100).toFixed(1)}%</b>
                </button>
                <button
                  type="button"
                  class="csim-panel-stat-btn"
                  title={s.panelInspectBtnHint}
                  onClick={() => openBd('ATK_Heal_Add_Rate', s.statHealOut)}
                >
                  {renderAttrIcon('ATK_Heal_Add_Rate')}
                  <span>{s.statHealOut}</span>{' '}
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
        <details>
          <summary>{s.panelOverridesAdvSummary}</summary>
          <div class="csim-field-grid csim-field-grid--2">
            {['ATK_Damage_Add_Rate', ...(panel?.elemName ? [`ATK_${panel.elemName}Damage_Add_Rate`,
                `ATK_${panel.elemName}Damage_Extra_Rate`] : []),
              'ATK_NonBreakDamage', 'ATK_Damage_Extra_Rate','ATK_FinalDamage_Add_Rate','ATK_IgnoreTargetDefence',
              'ATK_Pursue_BreakDEF','ATK_Abn_CriticalChance','ATK_Abn_CriticalDamage'].map(key => {
              const current = member.panelOverrides?.[key];
              const scale = key === 'ATK_Pursue_BreakDEF' ? 1 : 100;
              return <label key={key} class="csim-field">
                <span>{formatAttrDisplayName(key)} {scale === 100 ? '(%)' : s.statUnitPts}</span>
                <input type="number" step={1 / scale} value={current === undefined ? '' : current / scale}
                  onChange={e => {
                    const raw = e.currentTarget.value.trim();
                    if (raw === '') setPanelOverrideField(key, '');
                    else if (Number.isFinite(e.currentTarget.valueAsNumber)) {
                      setPanelOverrideField(key, String(Math.round(e.currentTarget.valueAsNumber * scale)));
                    }
                  }} />
              </label>;
            })}
          </div>
        </details>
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
