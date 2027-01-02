/**
 * Silver Palace Combat Simulator — Single Character Build Card (Phase B1 -> V3.3)
 *
 * Compact Victorian archive card featuring:
 * - Persistent nameplate header (48px rarity avatar, element badge, identity icon, slot badge, Wiki link)
 * - Persistent visual loadout summary bar (Motive / Suit / Epiphany capsules + live ATK/CR/CD)
 * - 3 inline tabs keeping card height tight on both 2×2 wide desktop & narrow side drawer:
 *   1. Growth & Persona (Lv/Break/C0–C6 persona badges, 4 skills with icons, passive, 12 talent nodes)
 *   2. Motive & Gear (visual Motive card + picker, 16 Suits + 4-slot sub-gear icons + 29 Epiphanies)
 *   3. Stats & Overrides (iconified computed stats + provenance modal + manual overrides & init resources)
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  clampBreakLevelForLevel,
  getCascadeRemovedTalentNodes,
  getMaxReachableSkillLevelForBreak,
  getTalentNodeLockReasons,
  getUnlockableTalentNodeIds,
  getValidCharBreakLevels,
  summarizeTalentAttrBonuses,
  type RosterLoadout,
} from '../../../combat/index.ts';
import type {
  CombatSimEntityCatalog,
  SimCharacterCatalogEntry,
} from '../../../data/combatSimCatalog';
import { withBase } from '../../../data/paths';
import {
  buildMainGroupByEquipIdMap,
  computeEquipSkillBonuses,
  formatStatValue,
} from '../catalogAdapters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';
import { RarityStars } from '../ui/RarityStars';
import { CharacterEquipmentEditor } from './CharacterEquipmentEditor';
import { CharacterMotiveSection } from './CharacterMotiveSection';
import { CharacterPanelStatsSection } from './CharacterPanelStatsSection';
import type { InspectedPanelTarget } from './StatBreakdownModal';

type CharCardTab = 'growth' | 'gear' | 'stats';

type PendingTalentCascade =
  | {
      readonly kind: 'uncheck';
      readonly targetNodeId: number;
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    }
  | {
      readonly kind: 'level';
      readonly nextLevel: number;
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    }
  | {
      readonly kind: 'passive';
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    };

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly member: RosterLoadout;
  readonly rosterIdx: number;
  readonly rosterCount: number;
  readonly entry?: SimCharacterCatalogEntry;
  readonly onRemove: (characterId: string) => void;
  readonly onInspectPanel: (target: InspectedPanelTarget) => void;
}

export function CharacterBuildCard({
  store,
  catalog,
  member,
  rosterIdx,
  rosterCount,
  entry,
  onRemove,
  onInspectPanel,
}: Props) {
  const [cardTab, setCardTab] = useState<CharCardTab>('growth');
  const [pendingCascade, setPendingCascade] = useState<PendingTalentCascade | null>(null);
  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const isZhLike = locale === 'zh' || locale === 'zhtw';

  const enchantById = useMemo(
    () => new Map(catalog.equipment.enchants.map((en) => [en.enchantId, en])),
    [catalog],
  );
  const mainGroupByEquipId = useMemo(() => buildMainGroupByEquipIdMap(catalog), [catalog]);
  const suitById = useMemo(
    () => new Map(catalog.equipment.suits.map((su) => [su.suitId, su])),
    [catalog],
  );
  const identityDef = useMemo(
    () =>
      entry?.identityId !== null && entry?.identityId !== undefined
        ? catalog.identities?.find((x) => x.id === entry.identityId)
        : undefined,
    [catalog.identities, entry?.identityId],
  );

  useEffect(() => {
    setPendingCascade(null);
  }, [sc]);

  if (!sc) return null;

  const panel = res?.actorPanels[member.characterId];
  const overrideEntries = Object.entries(member.panelOverrides ?? {});
  const hasOverride = overrideEntries.length > 0;
  const attrLabels = catalog.equipment.attrLabels ?? {};

  const updateRosterMember = (updater: (prev: RosterLoadout) => RosterLoadout) => {
    store.updateScenario((prev) => ({
      ...prev,
      roster: prev.roster.map((m, i) => (i === rosterIdx ? updater(m) : m)),
    }));
  };

  const setPanelOverrideField = (key: string, rawVal: string) => {
    updateRosterMember((m) => {
      const next: Record<string, number> = { ...(m.panelOverrides ?? {}) };
      const trimmed = rawVal.trim();
      if (!trimmed) delete next[key];
      else {
        const num = Number(trimmed);
        if (Number.isFinite(num)) next[key] = num;
      }
      return { ...m, panelOverrides: Object.keys(next).length > 0 ? next : undefined };
    });
  };

  const fidelityLabel = (tier: string): string => {
    if (tier === 'customizer_implemented') return s.fidelityImplemented;
    if (tier === 'data_only_verified') return s.fidelityDataOnly;
    if (tier === 'customizer_stubbed') return s.fidelityStubbed;
    return s.fidelityUnsupported;
  };

  const elemNameLabel = (el: string): string => {
    switch (el) {
      case 'Fire': return s.resElemFire;
      case 'Ice': return s.resElemIce;
      case 'Thunder': return s.resElemThunder;
      case 'Gravity': return s.resElemGravity;
      case 'Radiation': return s.resElemRadiation;
      case 'Silver': return s.resElemSilver;
      case 'BlackIron': return s.resElemBlackIron;
      default: return el;
    }
  };

  const formatAttrDisplayName = (k: string): string => {
    if (k === 'ATK') return s.attrAtk;
    if (k === 'MAXHP') return s.attrMaxHp;
    if (k === 'DEF') return s.attrDef;
    if (k === 'ATK_CriticalChance') return s.attrCritRate;
    if (k === 'ATK_CriticalDamage') return s.attrCritDmg;
    const hit = attrLabels[k];
    if (hit) return isZhLike ? hit.zh : hit.en;
    return k;
  };

  const extraModifierItems: { label: string; valueText: string; source: string }[] = [];
  for (const [k, v] of Object.entries(member.extraPctOutBp ?? {})) {
    if (v) {
      extraModifierItems.push({
        label: formatAttrDisplayName(k),
        valueText: `${v > 0 ? '+' : ''}${(v / 100).toFixed(1).replace(/\.0$/, '')}%`,
        source: isZhLike ? '样例百分比修正' : 'Preset % Mod',
      });
    }
  }
  for (const [k, v] of Object.entries(member.extraFlatOut ?? {})) {
    if (v) {
      extraModifierItems.push({
        label: formatAttrDisplayName(k),
        valueText: `${v > 0 ? '+' : ''}${v}`,
        source: isZhLike ? '样例固定值修正' : 'Preset Flat Mod',
      });
    }
  }
  for (const [k, v] of Object.entries(member.extraRatesBp ?? {})) {
    if (v) {
      const isFlat = attrLabels[k]?.isFlat || k === 'ATK_Pursue_BreakDEF';
      extraModifierItems.push({
        label: formatAttrDisplayName(k),
        valueText: isFlat
          ? `${v > 0 ? '+' : ''}${v}`
          : `${v > 0 ? '+' : ''}${(v / 100).toFixed(1).replace(/\.0$/, '')}%`,
        source: isZhLike ? '样例乘区修正' : 'Preset Rate Mod',
      });
    }
  }

  const hasPresetExtras = extraModifierItems.length > 0 || Boolean(member.disableDefaultAffixes);
  const headerModSummaryParts: string[] = [];
  if (hasOverride) {
    headerModSummaryParts.push(
      isZhLike ? `覆盖 ${overrideEntries.length} 项` : `${overrideEntries.length} override(s)`,
    );
  }
  if (extraModifierItems.length > 0) {
    headerModSummaryParts.push(
      isZhLike
        ? `额外增益 ${extraModifierItems.length} 项`
        : `${extraModifierItems.length} extra mod(s)`,
    );
  }
  if (member.disableDefaultAffixes) headerModSummaryParts.push(s.presetModsDefaultAffixOff);
  if ((member.initialTags?.length ?? 0) > 0) {
    headerModSummaryParts.push(
      isZhLike
        ? `初始标签 ${member.initialTags!.length} 项`
        : `${member.initialTags!.length} initial tag(s)`,
    );
  }

  const skBonus = computeEquipSkillBonuses(member.equipment, enchantById, locale);
  const effBreak = clampBreakLevelForLevel(member.level, member.breakLevel ?? 6, 'character');
  const reachableCap = getMaxReachableSkillLevelForBreak(effBreak);
  const hasOvercap = (['basic', 'skill', 'ult', 'chain'] as const).some(
    (k) => (member.skillLevels[k] ?? 1) > reachableCap,
  );

  // Summary bar loadout snapshots
  const curMotiveOpt = entry?.motives.find((mv) => mv.motiveId === member.motive?.motiveId);
  const curSubs = member.equipment?.subs ?? [];
  const distinctSuits = Array.from(new Set(curSubs.map((sl) => sl.suitId).filter((id) => id > 0)));
  const primarySuit = distinctSuits.length > 0 ? suitById.get(distinctSuits[0]!) : undefined;
  const curMainGrp = member.equipment?.main
    ? mainGroupByEquipId.get(member.equipment.main.equipId)?.grp
    : undefined;

  const confirmCascade = () => {
    if (!pendingCascade) return;
    const active = pendingCascade;
    setPendingCascade(null);
    if (active.kind === 'level') {
      const nextLv = active.nextLevel;
      updateRosterMember((m) => ({
        ...m,
        level: nextLv,
        breakLevel: clampBreakLevelForLevel(nextLv, m.breakLevel ?? 6, 'character'),
        talentNodes: active.remaining.length > 0 ? [...active.remaining] : undefined,
      }));
    } else if (active.kind === 'passive') {
      updateRosterMember((m) => ({
        ...m,
        passiveUnlocked: false,
        talentNodes: active.remaining.length > 0 ? [...active.remaining] : undefined,
      }));
    } else {
      updateRosterMember((m) => ({
        ...m,
        talentNodes: active.remaining.length > 0 ? [...active.remaining] : undefined,
      }));
    }
  };

  const charName = entry?.names[locale] ?? `#${member.characterId}`;
  const elemCls = entry?.elementId ? `csim-elem-${entry.elementId}` : '';

  return (
    <div
      class={`csim-subcard csim-char-card ${elemCls}`.trim()}
      data-testid={`char-card-${member.characterId}`}
    >
      {/* Victorian Nameplate Header */}
      <div class="csim-subcard__head csim-char-card__head">
        <div class="csim-char-ident">
          <EntityIcon
            src={entry?.avatar}
            alt={charName}
            size={48}
            rarity={entry?.rarity}
            fallbackText={charName}
          />
          <div class="csim-char-ident__text">
            <div class="csim-char-name-row">
              <span class="csim-badge csim-badge--brass csim-mono">
                {s.slotPositionBadgeFmt.replace('{n}', String(rosterIdx + 1))}
              </span>
              <strong class="csim-char-name">{charName}</strong>
              {entry?.elementId !== undefined && (
                <ElementBadge elementId={entry.elementId} catalog={catalog} locale={locale} iconOnly />
              )}
              {identityDef?.whiteIcon && (
                <EntityIcon
                  src={identityDef.whiteIcon}
                  alt={identityDef.names[locale]}
                  size={18}
                  fit="contain"
                  monoPlate
                  fallbackText={identityDef.names[locale]}
                />
              )}
              <a
                class="csim-char-wiki-link"
                href={withBase(`/characters/${member.characterId}/`)}
                target="_blank"
                rel="noopener"
                data-testid={`char-wiki-link-${member.characterId}`}
                aria-label={`${charName} · ${s.charWikiProfileLink}`}
              >
                {s.charWikiProfileLink} ↗
              </a>
            </div>
            <div class="csim-row-gap csim-gap-xs csim-wrap">
              <RarityStars rarity={entry?.rarity} />
              <span class="csim-mono csim-subtext csim-muted">
                Lv.{member.level} · C{member.constellation}
              </span>
              <span class={`csim-badge ${entry?.whitelisted ? 'csim-badge--ok' : 'csim-badge--warn'}`}>
                {fidelityLabel(entry?.fidelity ?? 'customizer_stubbed')}
              </span>
            </div>
          </div>
        </div>
        <div class="csim-row-gap">
          {rosterCount > 1 && (
            <div class="csim-btn-group">
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                disabled={rosterIdx === 0}
                title={s.slotMoveLeftBtn}
                aria-label={s.slotMoveLeftBtn}
                data-testid={`slot-move-left-${member.characterId}`}
                onClick={() => store.reorderRoster(rosterIdx, rosterIdx - 1)}
              >
                ←
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                disabled={rosterIdx === rosterCount - 1}
                title={s.slotMoveRightBtn}
                aria-label={s.slotMoveRightBtn}
                data-testid={`slot-move-right-${member.characterId}`}
                onClick={() => store.reorderRoster(rosterIdx, rosterIdx + 1)}
              >
                →
              </button>
            </div>
          )}
          {rosterCount > 1 && (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              onClick={() => onRemove(member.characterId)}
            >
              {s.removeCharacterBtn}
            </button>
          )}
        </div>
      </div>

      {/* Persistent Compact Visual Summary Bar (Motive / Suit / Epiphany + Core Panel) */}
      <div class="csim-char-summary-bar" data-testid={`char-summary-bar-${member.characterId}`}>
        <button
          type="button"
          class="csim-char-summary-chip"
          title={curMotiveOpt?.names[locale] ?? s.motiveNone}
          onClick={() => setCardTab('gear')}
        >
          <EntityIcon
            src={curMotiveOpt?.icon}
            size={20}
            rarity={curMotiveOpt?.rarity}
            fit="contain"
            fallbackText="M"
          />
          <span class="csim-truncate">
            {curMotiveOpt
              ? `${curMotiveOpt.names[locale]} R${member.motive?.refineLevel ?? 1}`
              : s.motiveNone}
          </span>
        </button>

        <button
          type="button"
          class="csim-char-summary-chip"
          title={primarySuit?.names[locale] ?? s.equipSuitNone}
          onClick={() => setCardTab('gear')}
        >
          <EntityIcon
            src={primarySuit?.icon}
            size={20}
            rarity={curSubs[0]?.rarity ?? 5}
            fit="contain"
            fallbackText="S"
          />
          <span class="csim-truncate">
            {distinctSuits.length > 1
              ? isZhLike
                ? `混搭 (${curSubs.length}/4)`
                : `Mix (${curSubs.length}/4)`
              : primarySuit
                ? `${primarySuit.names[locale]} (${curSubs.length})`
                : s.equipSuitNone}
          </span>
        </button>

        <button
          type="button"
          class="csim-char-summary-chip"
          title={curMainGrp?.names[locale] ?? s.equipMainNone}
          onClick={() => setCardTab('gear')}
        >
          <EntityIcon
            src={curMainGrp?.icon}
            size={20}
            rarity={5}
            fit="contain"
            fallbackText="E"
          />
          <span class="csim-truncate">{curMainGrp?.names[locale] ?? s.equipMainNone}</span>
        </button>

        {panel && (
          <button
            type="button"
            class="csim-char-summary-chip csim-char-summary-chip--stats csim-mono"
            onClick={() => setCardTab('stats')}
          >
            <span>ATK {panel.atkDisplay}</span>
            <span>·</span>
            <span>{(panel.critChanceBp / 100).toFixed(0)}%/{(panel.critDamageBp / 100).toFixed(0)}%</span>
          </button>
        )}
      </div>

      {/* B04: Active preset/override modifiers summary (always visible if active) */}
      {headerModSummaryParts.length > 0 && (
        <div
          class="csim-callout csim-callout--warn csim-char-mods-bar"
          data-testid={`char-mods-summary-${member.characterId}`}
        >
          <div class="csim-row-between">
            <span class="csim-subtext">
              {s.presetModsBadgeFmt.replace('{summary}', headerModSummaryParts.join(' · '))}
            </span>
          </div>
          <details class="csim-char-mods-details">
            <summary class="csim-equip-sublabel">{s.presetModsDetailToggle}</summary>
            <div class="csim-char-mods-list">
              {overrideEntries.map(([k, v]) => (
                <span key={`ov-${k}`} class="csim-badge csim-badge--brass">
                  {formatAttrDisplayName(k)} ={' '}
                  {k === 'ATK_CriticalChance' || k === 'ATK_CriticalDamage'
                    ? `${(Number(v) / 100).toFixed(1)}%`
                    : String(v)}{' '}
                  ({isZhLike ? '手填覆盖' : 'Manual Override'})
                </span>
              ))}
              {extraModifierItems.map((it, mi) => (
                <span key={`ex-${mi}`} class="csim-badge">
                  {it.label} {it.valueText} ({it.source})
                </span>
              ))}
              {member.disableDefaultAffixes && (
                <span class="csim-badge csim-badge--warn">{s.presetModsDefaultAffixOff}</span>
              )}
              {(member.initialTags?.length ?? 0) > 0 && (
                <span class="csim-badge">
                  {s.initialTagsLabel}: {member.initialTags!.join(', ')}
                </span>
              )}
            </div>
          </details>
        </div>
      )}

      {/* 3 Inline Tabs */}
      <div class="csim-char-tabs" role="tablist" data-testid={`char-tabs-${member.characterId}`}>
        {(
          [
            ['growth', s.charTabGrowth],
            ['gear', s.charTabGear],
            ['stats', s.charTabStats],
          ] as const
        ).map(([tid, label]) => (
          <button
            key={tid}
            type="button"
            role="tab"
            aria-selected={cardTab === tid}
            class={`csim-char-tab ${cardTab === tid ? 'is-active' : ''}`}
            data-testid={`char-tab-${tid}-${member.characterId}`}
            onClick={() => setCardTab(tid)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Growth, Persona, Skills, Passive & 12 Talent Attribute Nodes */}
      {cardTab === 'growth' && (
        <div class="csim-stack csim-stack--tight" data-testid={`char-pane-growth-${member.characterId}`}>
          {sc.applyAttackSpeed && (
            <label class="csim-field">
              <span>{s.r02ExtraSpeedLabel}</span>
              <input
                type="number"
                step="0.01"
                value={(member.extraRatesBp?.AttackSpeedRatio ?? 0) / 100}
                onChange={(e) => {
                  const AttackSpeedRatio = Math.round(Number(e.currentTarget.value) * 100);
                  updateRosterMember((m) => ({
                    ...m,
                    extraRatesBp: { ...m.extraRatesBp, AttackSpeedRatio },
                  }));
                }}
              />
            </label>
          )}
          {member.characterId === '1009' && (
            <label class="csim-field">
              <span>{s.startingRoundsLabel}</span>
              <input
                type="number"
                min={0}
                step={1}
                value={sc.initialTeamResources?.Depot10091002 ?? 0}
                onChange={(e) => {
                  const count = Math.max(0, Math.trunc(Number(e.currentTarget.value)));
                  store.updateScenario((prev) => ({
                    ...prev,
                    initialTeamResources: { ...prev.initialTeamResources, Depot10091002: count },
                  }));
                }}
              />
            </label>
          )}

          {/* Level / Break / Constellation */}
          <div class="csim-field-grid csim-field-grid--3">
            <label class="csim-field">
              <span>{s.levelLabel}</span>
              <input
                type="number"
                min={1}
                max={80}
                data-testid={`char-level-input-${member.characterId}`}
                value={pendingCascade?.kind === 'level' ? pendingCascade.nextLevel : member.level}
                onInput={(e) => {
                  const v = Math.max(
                    1,
                    Math.min(80, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1),
                  );
                  const tNodes = entry?.talentAttrNodes ?? [];
                  const curSelected = member.talentNodes ?? [];
                  if (tNodes.length > 0 && curSelected.length > 0 && v < member.level) {
                    const cascade = getCascadeRemovedTalentNodes(tNodes, curSelected, {
                      kind: 'level',
                      nextLevel: v,
                    });
                    if (cascade.removed.length > 0) {
                      setPendingCascade({
                        kind: 'level',
                        nextLevel: v,
                        removed: cascade.removed,
                        remaining: cascade.remaining,
                      });
                      return;
                    }
                  }
                  setPendingCascade(null);
                  updateRosterMember((m) => ({
                    ...m,
                    level: v,
                    breakLevel: clampBreakLevelForLevel(v, m.breakLevel ?? 6, 'character'),
                  }));
                }}
              />
            </label>
            <label class="csim-field">
              <span>{s.breakLabel}</span>
              <select
                value={effBreak}
                onChange={(e) => {
                  const v = Number((e.target as HTMLSelectElement).value);
                  updateRosterMember((m) => ({
                    ...m,
                    breakLevel: clampBreakLevelForLevel(m.level, v, 'character'),
                  }));
                }}
              >
                {getValidCharBreakLevels(member.level).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label class="csim-field">
              <span>{s.constellationLabel}</span>
              <input
                type="number"
                min={0}
                max={6}
                data-testid={`char-constellation-input-${member.characterId}`}
                value={member.constellation}
                onInput={(e) => {
                  const v = Math.max(
                    0,
                    Math.min(6, Math.trunc(Number((e.target as HTMLInputElement).value)) || 0),
                  );
                  updateRosterMember((m) => ({ ...m, constellation: v }));
                }}
              />
            </label>
          </div>

          {/* Clickable 6-Tier Persona Badges Strip */}
          {catalog.personaBadges && (
            <div class="csim-persona-badge-strip" role="group" aria-label={s.constellationLabel}>
              {[1, 2, 3, 4, 5, 6].map((tier) => {
                const pair = catalog.personaBadges?.[String(tier)];
                const unlocked = tier <= member.constellation;
                const src = unlocked ? (pair?.selected ?? pair?.normal) : (pair?.normal ?? pair?.selected);
                return (
                  <button
                    key={tier}
                    type="button"
                    class={`csim-persona-badge-btn ${unlocked ? 'is-unlocked' : ''}`}
                    title={`C${tier}`}
                    aria-pressed={unlocked}
                    onClick={() =>
                      updateRosterMember((m) => ({
                        ...m,
                        constellation: m.constellation === tier ? tier - 1 : tier,
                      }))
                    }
                  >
                    {src && (
                      <img src={withBase(src)} alt={`C${tier}`} width={20} height={20} loading="lazy" />
                    )}
                    <span class="csim-mono">C{tier}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Constellation Permanent Attributes & Persona Details */}
          {entry &&
            entry.constellationTiers.some(
              (t) => t.attributes.length > 0 || t.affixIds.length > 0,
            ) && (() => {
              const permTiers = entry.constellationTiers.filter((t) => t.attributes.length > 0);
              const totalAffixTiers = entry.constellationTiers.filter((t) => t.affixIds.length > 0).length;
              const activeAffixTiers = entry.constellationTiers.filter(
                (t) => t.tier <= member.constellation && t.affixIds.length > 0,
              ).length;
              return (
                <div
                  class="csim-constellation-perm"
                  data-testid={`constellation-perm-${member.characterId}`}
                >
                  <div class="csim-row-between">
                    <span class="csim-equip-sublabel">{s.constellationPermHeading}</span>
                    <span class="csim-muted csim-mono">
                      {s.constellationAffixCountFmt
                        .replace('{active}', String(activeAffixTiers))
                        .replace('{total}', String(totalAffixTiers))}
                    </span>
                  </div>
                  {permTiers.length > 0 && (
                    <div class="csim-constellation-perm__chips">
                      {permTiers.map((t) => {
                        const unlocked = t.tier <= member.constellation;
                        const labelText = t.attributes
                          .map(
                            (a) =>
                              `${isZhLike ? a.nameZh : a.nameEn} ${formatStatValue(a.value, a.isFlat)}`,
                          )
                          .join(' · ');
                        return (
                          <span key={t.tier} class={`csim-badge ${unlocked ? 'csim-badge--brass' : ''}`}>
                            {unlocked
                              ? `C${t.tier} ${labelText}`
                              : s.constellationPermLockedFmt
                                  .replace('{tier}', String(t.tier))
                                  .replace('{label}', labelText)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {entry.constellationTiers.some((t) => t.descZh || t.nameZh) && (
                    <details
                      class="csim-persona-details"
                      data-testid={`persona-effects-${member.characterId}`}
                    >
                      <summary class="csim-subtext csim-muted">
                        {s.constellationEffectToggle} (C{member.constellation}/6)
                      </summary>
                      <ul class="csim-persona-list">
                        {entry.constellationTiers.map((t) => {
                          const unlocked = t.tier <= member.constellation;
                          const pName = isZhLike ? t.nameZh : (t.nameEn ?? t.nameZh);
                          const pDesc = isZhLike ? t.descZh : (t.descEn ?? t.descZh);
                          return (
                            <li key={t.tier} class={`csim-persona-item ${unlocked ? 'is-unlocked' : ''}`}>
                              <strong>
                                C{t.tier}
                                {pName ? ` · ${pName}` : ''}
                              </strong>
                              {pDesc && <span>{isZhLike ? `：${pDesc}` : `: ${pDesc}`}</span>}
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  )}
                </div>
              );
            })()}

          {/* Skill Levels (with official skill icons) */}
          <div class="csim-stack csim-stack--tight" data-testid={`skill-levels-${member.characterId}`}>
            <div class="csim-row-between">
              <span class="csim-subtext csim-muted">
                {s.skillReachableCapFmt.replace('{cap}', String(reachableCap))}
              </span>
              {hasOvercap && (
                <div class="csim-row-gap">
                  <span
                    class="csim-badge csim-badge--warn"
                    data-testid={`skill-overcap-badge-${member.characterId}`}
                  >
                    {s.skillOvercapBadge}
                  </span>
                  <button
                    type="button"
                    class="csim-btn csim-btn--ghost csim-btn--xs"
                    data-testid={`skill-clamp-cap-${member.characterId}`}
                    onClick={() =>
                      updateRosterMember((m) => ({
                        ...m,
                        skillLevels: {
                          basic: Math.min(m.skillLevels.basic ?? 1, reachableCap),
                          skill: Math.min(m.skillLevels.skill ?? 1, reachableCap),
                          ult: Math.min(m.skillLevels.ult ?? 1, reachableCap),
                          chain: Math.min(m.skillLevels.chain ?? 1, reachableCap),
                        },
                      }))
                    }
                  >
                    {s.skillClampCapBtn}
                  </button>
                </div>
              )}
            </div>
            <div class="csim-field-grid csim-field-grid--4">
              {(
                [
                  ['basic', s.skillLvBasic, 1],
                  ['skill', s.skillLvSkill, 2],
                  ['ult', s.skillLvUlt, 3],
                  ['chain', s.skillLvChain, 4],
                ] as const
              ).map(([skKey, skLabel, skType]) => {
                const baseLv = member.skillLevels[skKey] ?? 1;
                const addLv = skBonus[skKey];
                const isOvercap = baseLv > reachableCap;
                const skIcon = entry?.skillIcons?.[skType];
                return (
                  <label key={skKey} class={`csim-field ${isOvercap ? 'is-overcap' : ''}`}>
                    <span class="csim-skill-field-head">
                      {skIcon && (
                        <EntityIcon src={skIcon} size={18} fit="contain" monoPlate fallbackText={skLabel} />
                      )}
                      <span>
                        {skLabel}
                        {addLv > 0 && (
                          <small class="csim-highlight">
                            {' '}
                            {s.skillEpiphanyBonusFmt.replace('{n}', String(addLv))} ({baseLv + addLv})
                          </small>
                        )}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      value={baseLv}
                      onInput={(e) => {
                        const v = Math.max(
                          1,
                          Math.min(10, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1),
                        );
                        updateRosterMember((m) => ({
                          ...m,
                          skillLevels: { ...m.skillLevels, [skKey]: v },
                        }));
                      }}
                    />
                  </label>
                );
              })}
            </div>
            {skBonus.sources.length > 0 && (
              <div class="csim-subtext csim-highlight" data-testid={`skill-bonus-source-${member.characterId}`}>
                {s.skillBonusSourceFmt.replace('{sources}', skBonus.sources.join(' · '))}
              </div>
            )}
          </div>

          {/* Passive Skill #5 Toggle (with official passive skill icon) */}
          {entry && (() => {
            const passiveUnlocked = member.passiveUnlocked !== false;
            const passiveName =
              entry.passiveSkillName?.[locale] ?? entry.passiveSkillName?.zh ?? s.passiveToggleHeading;
            const passiveAffixCount = entry.passiveAffixIds?.length ?? 0;
            const passiveIcon = entry.skillIcons?.[6];
            const tNodes = entry.talentAttrNodes ?? [];
            const curSelected = member.talentNodes ?? [];
            const handlePassiveToggle = (nextChecked: boolean) => {
              if (!nextChecked && tNodes.length > 0 && curSelected.length > 0) {
                const unlockableWithoutPassive = new Set(
                  getUnlockableTalentNodeIds(tNodes, member.level, { passiveUnlocked: false }),
                );
                const removed = curSelected.filter((id) => !unlockableWithoutPassive.has(id));
                if (removed.length > 0) {
                  const remaining = curSelected.filter((id) => unlockableWithoutPassive.has(id));
                  setPendingCascade({ kind: 'passive', removed, remaining });
                  return;
                }
              }
              setPendingCascade(null);
              updateRosterMember((m) => ({ ...m, passiveUnlocked: nextChecked ? undefined : false }));
            };
            return (
              <div class="csim-passive-box" data-testid={`passive-box-${member.characterId}`}>
                <div class="csim-row-between">
                  <label class="csim-checkbox">
                    <input
                      type="checkbox"
                      checked={passiveUnlocked}
                      data-testid={`passive-toggle-${member.characterId}`}
                      onChange={(e) => handlePassiveToggle((e.target as HTMLInputElement).checked)}
                    />
                    {passiveIcon && (
                      <EntityIcon src={passiveIcon} size={22} fit="contain" monoPlate fallbackText="P" />
                    )}
                    <span>
                      {s.passiveToggleHeading} · <b>{passiveName}</b>
                    </span>
                  </label>
                  <div class="csim-row-gap">
                    <span
                      class={`csim-badge ${passiveUnlocked && !member.disableDefaultAffixes ? 'csim-badge--ok' : ''}`}
                    >
                      {passiveUnlocked ? s.passiveActiveBadge : s.passiveOffBadge}
                    </span>
                    <span class="csim-muted csim-mono csim-subtext">
                      {s.passiveAffixCountFmt.replace('{n}', String(passiveAffixCount))}
                    </span>
                  </div>
                </div>
                {member.disableDefaultAffixes && (
                  <p class="csim-subtext csim-muted">{s.passiveDisabledByPresetHint}</p>
                )}
              </div>
            );
          })()}

          {/* Attribute Talents (12 nodes 6..17 with attribute icons) */}
          {entry && entry.talentAttrNodes.length > 0 && (() => {
            const tNodes = entry.talentAttrNodes;
            const selectedArr = member.talentNodes ?? [];
            const selectedSet = new Set(selectedArr);
            const selectedCount = selectedArr.length;
            const totalCount = tNodes.length;
            const passiveUnlocked = member.passiveUnlocked !== false;
            const unlockableIds = getUnlockableTalentNodeIds(tNodes, member.level, { passiveUnlocked });
            const summaryEntries = summarizeTalentAttrBonuses(tNodes, selectedArr);
            const labelByAttr = new Map(tNodes.map((n) => [n.attr, isZhLike ? n.nameZh : n.nameEn]));
            const nodeIdSet = new Set(tNodes.map((n) => n.nodeId));

            const toggleTalentNode = (nodeId: number, checked: boolean) => {
              if (checked) {
                setPendingCascade(null);
                const next = Array.from(new Set([...selectedArr, nodeId])).sort((a, b) => a - b);
                updateRosterMember((m) => ({ ...m, talentNodes: next }));
              } else {
                const cascade = getCascadeRemovedTalentNodes(tNodes, selectedArr, {
                  kind: 'uncheck',
                  nodeId,
                  level: member.level,
                });
                const extraChildren = cascade.removed.filter((id) => id !== nodeId);
                if (extraChildren.length > 0) {
                  setPendingCascade({
                    kind: 'uncheck',
                    targetNodeId: nodeId,
                    removed: extraChildren,
                    remaining: cascade.remaining,
                  });
                  return;
                }
                setPendingCascade(null);
                updateRosterMember((m) => ({
                  ...m,
                  talentNodes: cascade.remaining.length > 0 ? cascade.remaining : undefined,
                }));
              }
            };

            return (
              <div class="csim-talent-box" data-testid={`talent-box-${member.characterId}`}>
                <div class="csim-row-between csim-talent-box__head">
                  <div class="csim-row-gap">
                    <span class="csim-section-label">
                      {s.talentHeadingFmt
                        .replace('{selected}', String(selectedCount))
                        .replace('{total}', String(totalCount))}
                    </span>
                    {selectedCount === 0 && (
                      <span class="csim-badge" data-testid={`talent-excluded-badge-${member.characterId}`}>
                        {s.talentNotIncludedBadge}
                      </span>
                    )}
                  </div>
                  <div class="csim-row-gap">
                    <button
                      type="button"
                      class="csim-btn csim-btn--brass csim-btn--xs"
                      data-testid={`talent-fill-${member.characterId}`}
                      disabled={
                        unlockableIds.length === 0 ||
                        (unlockableIds.length === selectedCount &&
                          unlockableIds.every((id) => selectedSet.has(id)))
                      }
                      onClick={() => {
                        setPendingCascade(null);
                        updateRosterMember((m) => ({
                          ...m,
                          talentNodes: unlockableIds.length > 0 ? unlockableIds : undefined,
                        }));
                      }}
                    >
                      {s.talentFillMaxBtn}
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      data-testid={`talent-clear-${member.characterId}`}
                      disabled={selectedCount === 0}
                      onClick={() => {
                        setPendingCascade(null);
                        updateRosterMember((m) => ({ ...m, talentNodes: undefined }));
                      }}
                    >
                      {s.talentClearBtn}
                    </button>
                  </div>
                </div>

                <div class="csim-talent-summary" data-testid={`talent-summary-${member.characterId}`}>
                  {summaryEntries.length > 0 ? (
                    summaryEntries.map((ent) => {
                      const aIcon = attrLabels[ent.attr]?.icon;
                      const isElemIcon = /^ATK_(Fire|Ice|Thunder|Gravity|Radiation|Silver|BlackIron)Damage/.test(ent.attr);
                      return (
                        <span key={ent.attr} class="csim-talent-chip">
                          {aIcon && (
                            <EntityIcon
                              src={aIcon}
                              size={14}
                              fit="contain"
                              monoPlate={!isElemIcon}
                              fallbackText=""
                            />
                          )}
                          <span>
                            {labelByAttr.get(ent.attr) ?? ent.attr}{' '}
                            <b>{formatStatValue(ent.totalValue, ent.isFlat)}</b>
                          </span>
                        </span>
                      );
                    })
                  ) : (
                    <span class="csim-muted">{s.talentNoneHint}</span>
                  )}
                </div>

                {pendingCascade && (
                  <div
                    class="csim-callout csim-callout--warn csim-talent-cascade"
                    role="alert"
                    data-testid={`talent-cascade-preview-${member.characterId}`}
                  >
                    <p>
                      {pendingCascade.kind === 'level'
                        ? s.talentCascadeLevelFmt
                            .replace('{lv}', String(pendingCascade.nextLevel))
                            .replace('{count}', String(pendingCascade.removed.length))
                            .replace('{nodes}', pendingCascade.removed.map((id) => `#${id}`).join('、'))
                        : pendingCascade.kind === 'passive'
                          ? s.passiveCascadeOffFmt.replace(
                              '{nodes}',
                              pendingCascade.removed.map((id) => `#${id}`).join('、'),
                            )
                          : s.talentCascadeUncheckFmt
                              .replace('{node}', String(pendingCascade.targetNodeId))
                              .replace('{nodes}', pendingCascade.removed.map((id) => `#${id}`).join('、'))}
                    </p>
                    <div class="csim-row-gap">
                      <button
                        type="button"
                        class="csim-btn csim-btn--brass csim-btn--xs"
                        data-testid={`talent-cascade-confirm-${member.characterId}`}
                        onClick={confirmCascade}
                      >
                        {s.talentCascadeConfirmBtn}
                      </button>
                      <button
                        type="button"
                        class="csim-btn csim-btn--ghost csim-btn--xs"
                        data-testid={`talent-cascade-cancel-${member.characterId}`}
                        onClick={() => setPendingCascade(null)}
                      >
                        {s.talentCascadeCancelBtn}
                      </button>
                    </div>
                  </div>
                )}

                <details class="csim-talent-details" data-testid={`talent-details-${member.characterId}`}>
                  <summary class="csim-equip-sublabel">{s.talentToggleNodes}</summary>
                  <div class="csim-talent-grid">
                    {tNodes.map((node) => {
                      const isChecked = selectedSet.has(node.nodeId);
                      const lockReasons = isChecked
                        ? []
                        : getTalentNodeLockReasons(node, tNodes, member.level, selectedSet, {
                            passiveUnlocked,
                          });
                      const isLocked = !isChecked && lockReasons.length > 0;
                      const attrName = isZhLike ? node.nameZh : node.nameEn;
                      const aIcon = attrLabels[node.attr]?.icon;
                      const isElemIcon = /^ATK_(Fire|Ice|Thunder|Gravity|Radiation|Silver|BlackIron)Damage/.test(node.attr);
                      const parentTags = node.parentIds.map((pid) =>
                        nodeIdSet.has(pid)
                          ? s.talentParentTagFmt.replace('{id}', String(pid))
                          : s.talentPassiveParentTag,
                      );
                      const lockText = lockReasons
                        .map((r) =>
                          r.kind === 'level'
                            ? s.talentNeedLvFmt.replace('{lv}', String(r.requiredLevel))
                            : r.kind === 'parent_passive'
                              ? s.talentNeedPassiveHint
                              : s.talentNeedParentFmt.replace('{id}', String(r.parentNodeId)),
                        )
                        .join(' · ');
                      return (
                        <label
                          key={node.nodeId}
                          class={`csim-talent-node ${isChecked ? 'is-checked' : ''} ${isLocked ? 'is-locked' : ''}`}
                          data-testid={`talent-node-row-${member.characterId}-${node.nodeId}`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isLocked}
                            data-testid={`talent-node-${member.characterId}-${node.nodeId}`}
                            onChange={(e) =>
                              toggleTalentNode(node.nodeId, (e.target as HTMLInputElement).checked)
                            }
                          />
                          <div class="csim-talent-node__body">
                            <div class="csim-talent-node__top">
                              <span class="csim-mono">#{node.nodeId}</span>
                              {aIcon && (
                                <EntityIcon
                                  src={aIcon}
                                  size={14}
                                  fit="contain"
                                  monoPlate={!isElemIcon}
                                  fallbackText=""
                                />
                              )}
                              <span class="csim-talent-node__attr">
                                {attrName} <b>{formatStatValue(node.value, node.isFlat)}</b>
                              </span>
                            </div>
                            <div class="csim-talent-node__meta">
                              <span>Lv.{node.unlockLevel}</span>
                              {parentTags.length > 0 && <span>{parentTags.join(' ')}</span>}
                              {isLocked && <span class="csim-talent-node__lock">{lockText}</span>}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </details>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: Motive & Equipment (Suits + 4-Slot Sub-Equipment + Epiphany + Enchants) */}
      {cardTab === 'gear' && (
        <div class="csim-stack csim-stack--tight" data-testid={`char-pane-gear-${member.characterId}`}>
          {entry && entry.motives.length > 0 && (
            <CharacterMotiveSection
              catalog={catalog}
              entry={entry}
              member={member}
              locale={locale}
              s={s}
              updateRosterMember={updateRosterMember}
            />
          )}
          <CharacterEquipmentEditor
            store={store}
            catalog={catalog}
            member={member}
            rosterIdx={rosterIdx}
          />
        </div>
      )}

      {/* TAB 3: Computed Panel Stats & Manual Overrides / Initial Resources */}
      {cardTab === 'stats' && (
        <div class="csim-stack csim-stack--tight" data-testid={`char-pane-stats-${member.characterId}`}>
          <CharacterPanelStatsSection
            store={store}
            catalog={catalog}
            sc={sc}
            member={member}
            entry={entry}
            panel={panel}
            hasOverride={hasOverride}
            hasPresetExtras={hasPresetExtras}
            extraModifierItems={extraModifierItems}
            elemNameLabel={elemNameLabel}
            formatAttrDisplayName={formatAttrDisplayName}
            onInspectPanel={onInspectPanel}
            updateRosterMember={updateRosterMember}
            setPanelOverrideField={setPanelOverrideField}
          />
        </div>
      )}
    </div>
  );
}
