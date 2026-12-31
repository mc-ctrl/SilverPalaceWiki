/**
 * Silver Palace Combat Simulator — Left Configuration & Dual-Anchor Command Drawer (P5)
 *
 * Three cleanly separated tabs:
 * 1. Roster & Curated Build (full int53 AttributeGraph inputs + Manual Panel Override track + Fidelity badges)
 * 2. Enemy 30001 Target & Fixed Script (default 1.5s vs sc1 4.0s + custom move triggers)
 * 3. Rotation Commands & Coaxial Switches (dual-anchor editor: relative local frame vs world ms)
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  CONTACT_POLICY,
  RESONANCE_OVERFLOW_POLICY,
  TARGET_POLICY,
  clampBreakLevelForLevel,
  dslCatalogFromEntityCatalog,
  getCascadeRemovedTalentNodes,
  getMaxReachableSkillLevelForBreak,
  getTalentNodeLockReasons,
  getUnlockableTalentNodeIds,
  getValidCharBreakLevels,
  getValidMotiveBreakLevels,
  getValidMotiveRefineLevels,
  parseDslToScenario,
  scenarioToDsl,
  summarizeTalentAttrBonuses,
  type CharacterEquipmentLoadout,
  type CombatScenario,
  type DslDiagnostic,
  type EnchantSlotLoadout,
  type ResonanceOverflowPolicy,
  type RosterLoadout,
  type ScenarioCommand,
  type TargetPolicy,
} from '../../combat/index.ts';
import type {
  CombatSimEntityCatalog,
  SimCharacterCatalogEntry,
  SimEnchantOption,
  SimMainEquipGroupOption,
} from '../../data/combatSimCatalog';
import {
  buildRejectionGuidance,
  formatValidationIssueHuman,
  type FormatterContext,
} from './eventFormatters';
import type { CombatWorkbenchStore } from './store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

type DrawerTab = 'roster' | 'enemy' | 'commands' | 'dsl';

type PendingTalentCascade =
  | {
      readonly characterId: string;
      readonly rosterIdx: number;
      readonly kind: 'uncheck';
      readonly targetNodeId: number;
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    }
  | {
      readonly characterId: string;
      readonly rosterIdx: number;
      readonly kind: 'level';
      readonly nextLevel: number;
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    }
  | {
      readonly characterId: string;
      readonly rosterIdx: number;
      readonly kind: 'passive';
      readonly removed: readonly number[];
      readonly remaining: readonly number[];
    };

export function ConfigDrawer({ store, catalog }: Props) {
  const [tab, setTab] = useState<DrawerTab>('commands');
  const [addCharId, setAddCharId] = useState<string>('');
  const [cmdFilterCharId, setCmdFilterCharId] = useState<string>('all');
  const [unitResetHintKey, setUnitResetHintKey] = useState<string | null>(null);
  const [pendingTalentCascade, setPendingTalentCascade] = useState<PendingTalentCascade | null>(
    null,
  );
  const dslCatalog = useMemo(() => dslCatalogFromEntityCatalog(catalog), [catalog]);
  const [dslText, setDslText] = useState('');
  const [dslDiagnostics, setDslDiagnostics] = useState<readonly DslDiagnostic[]>([]);
  const [dslCopied, setDslCopied] = useState(false);
  const [selectedMoveTagId, setSelectedMoveTagId] = useState<number>(3000101);
  const dslEditedScenarioRef = useRef<CombatScenario | null>(null);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const selCmdId = store.selectedCommandId.value;
  const showExp = store.showExperimental.value;

  const enemyEntry =
    (sc ? catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId) : undefined) ??
    catalog.enemies[0];

  // Keep DSL text synchronized with external scenario mutations (canvas drag, presets, forms, undo/redo)
  useEffect(() => {
    if (!sc) return;
    setPendingTalentCascade(null);
    if (dslEditedScenarioRef.current === sc) return;
    setDslText(scenarioToDsl(sc, dslCatalog));
    setDslDiagnostics([]);
  }, [sc, dslCatalog]);

  // Keep selected enemy move valid when switching target boss
  useEffect(() => {
    if (!enemyEntry) return;
    const valid = enemyEntry.moves.some((m) => m.skillTagId === selectedMoveTagId);
    if (!valid && enemyEntry.moves[0]) {
      setSelectedMoveTagId(enemyEntry.moves[0].skillTagId);
    }
  }, [enemyEntry, selectedMoveTagId]);

  if (!sc) return null;

  const charById = new Map<string, SimCharacterCatalogEntry>(
    catalog.characters.map((c) => [c.characterId, c]),
  );
  const eqCatalog = catalog.equipment;
  const mainGroupByEquipId = new Map<number, { grp: SimMainEquipGroupOption; rarity: number }>();
  for (const grp of eqCatalog.mainGroups) {
    for (const [rKey, variant] of Object.entries(grp.variants)) {
      mainGroupByEquipId.set(variant.equipId, { grp, rarity: Number(rKey) });
    }
  }
  const suitById = new Map(eqCatalog.suits.map((su) => [su.suitId, su]));
  const enchantById = new Map(eqCatalog.enchants.map((en) => [en.enchantId, en]));
  const customStatByType = new Map(eqCatalog.customStats.map((st) => [st.type, st]));

  const formatStatValue = (val: number, isFlat: boolean): string => {
    if (isFlat) {
      const rounded = Math.round(val * 10) / 10;
      return `+${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
    }
    return `+${(val / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
  };

  const scaleEquipPreview = (baseValue: number, isFlat: boolean, scaleBp: number): number => {
    if (isFlat) {
      return Math.trunc((Math.round(baseValue * 10_000) * scaleBp) / 10_000) / 10_000;
    }
    return Math.trunc((Math.trunc(baseValue) * scaleBp) / 10_000);
  };

  const getRefineScaleBp = (refineId: number | undefined, refineLevel: number): number => {
    const curve = eqCatalog.refineTable?.[String(refineId ?? 0)];
    if (!curve || curve.length === 0) return 10_000;
    const clamped = Math.max(0, Math.min(curve.length - 1, Math.trunc(refineLevel)));
    return curve[clamped] ?? 10_000;
  };

  const formatSubSlotStats = (
    slot: number,
    suitId: number,
    level: number,
    rarity: number,
    refineLevel: number,
  ): string | null => {
    const pIdx = eqCatalog.subProfileByKey?.[`${suitId}:${slot}:${rarity}`];
    if (pIdx === undefined) return null;
    const profile = eqCatalog.subProfiles?.[pIdx];
    if (!profile) return null;
    const [mType, mBase, mScaleId, sType, sBase, sRefId] = profile;
    const mMeta = eqCatalog.attrLabels?.[mType];
    const sMeta = eqCatalog.attrLabels?.[sType];
    const mFlat = mMeta?.isFlat ?? /_(Add|ADD)$/.test(mType);
    const sFlat = sMeta?.isFlat ?? /_(Add|ADD)$/.test(sType);
    const mScale =
      eqCatalog.subMainScale?.[String(mScaleId)]?.[String(rarity)]?.[String(level)] ?? 10_000;
    const sScale = getRefineScaleBp(sRefId, refineLevel);
    const mVal = scaleEquipPreview(mBase, mFlat, mScale);
    const sVal = scaleEquipPreview(sBase, sFlat, sScale);
    const mLabel = locale === 'zh' ? (mMeta?.zh ?? mType) : (mMeta?.en ?? mType);
    const sLabel = locale === 'zh' ? (sMeta?.zh ?? sType) : (sMeta?.en ?? sType);
    return `${mLabel} ${formatStatValue(mVal, mFlat)} · ${sLabel} ${formatStatValue(sVal, sFlat)}`;
  };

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

  const formatEnchantEffectAtLevel = (
    en: SimEnchantOption,
    levelIdx: number,
    loc: string,
  ): string => {
    const idx = Math.max(0, Math.min(en.factors.length - 1, Math.trunc(levelIdx)));
    const factor = en.factors[idx] ?? 10_000;
    const parts: string[] = [];
    for (const a of en.attrs) {
      const effVal = Math.floor((a.baseValue * factor) / 10_000);
      const valStr = a.isFlat
        ? `+${effVal}`
        : `+${(effVal / 100).toFixed(2).replace(/\.00$/, '')}%`;
      parts.push(valStr);
    }
    for (const sb of en.skillBonuses) {
      const lvAdd = Math.floor((sb.baseLevel * factor) / 10_000);
      parts.push(`Lv+${lvAdd}`);
    }
    if (parts.length === 0) {
      return loc === 'zh' ? `${idx + 1}阶` : `T${idx + 1}`;
    }
    if (en.skillBonuses.length > 0 && en.attrs.length === 0) {
      return parts.join('/');
    }
    return loc === 'zh'
      ? `${idx + 1}阶 (${parts.join(' ')})`
      : `T${idx + 1} (${parts.join(' ')})`;
  };

  const formatEnchantOptionLabel = (en: SimEnchantOption, loc: string): string => {
    const parts: string[] = [];
    for (const a of en.attrs) {
      const name = loc === 'zh' ? a.nameZh : a.nameEn;
      const minVal = Math.floor((a.baseValue * (en.factors[0] ?? 10_000)) / 10_000);
      const maxVal = Math.floor((a.baseValue * (en.factors[en.factors.length - 1] ?? 10_000)) / 10_000);
      const fmt = (v: number) =>
        a.isFlat ? `+${v}` : `+${(v / 100).toFixed(2).replace(/\.00$/, '')}%`;
      parts.push(minVal === maxVal ? `${name} ${fmt(minVal)}` : `${name} ${fmt(minVal)}~${fmt(maxVal)}`);
    }
    for (const sb of en.skillBonuses) {
      const name = loc === 'zh' ? sb.nameZh : sb.nameEn;
      const minLv = Math.floor((sb.baseLevel * (en.factors[0] ?? 10_000)) / 10_000);
      const maxLv = Math.floor((sb.baseLevel * (en.factors[en.factors.length - 1] ?? 10_000)) / 10_000);
      parts.push(minLv === maxLv ? `${name} Lv+${minLv}` : `${name} Lv+${minLv}~+${maxLv}`);
    }
    return parts.join(' · ') || (loc === 'zh' ? en.labelZh : en.labelEn);
  };

  const computeEquipSkillBonuses = (
    eq: CharacterEquipmentLoadout | undefined,
  ): {
    basic: number;
    skill: number;
    ult: number;
    chain: number;
    sources: readonly string[];
  } => {
    const out = { basic: 0, skill: 0, ult: 0, chain: 0 };
    const sources: string[] = [];
    if (!eq?.main?.enchants?.length) return { ...out, sources };
    const seen = new Set<number>();
    for (const slot of eq.main.enchants.slice(0, 4)) {
      if (!slot || slot.enchantId <= 0 || seen.has(slot.enchantId)) continue;
      seen.add(slot.enchantId);
      const opt = enchantById.get(slot.enchantId);
      if (!opt || opt.skillBonuses.length === 0) continue;
      const idx = Math.max(0, Math.min(opt.factors.length - 1, Math.trunc(slot.level)));
      const factor = opt.factors[idx] ?? 10_000;
      for (const sb of opt.skillBonuses) {
        const add = Math.floor((sb.baseLevel * factor) / 10_000);
        if (add <= 0) continue;
        const sbName = locale === 'zh' ? sb.nameZh : sb.nameEn;
        sources.push(`${sbName} +${add}`);
        for (const st of sb.skillTypes) {
          if (st === 1) out.basic += add;
          else if (st === 2) out.skill += add;
          else if (st === 3) out.ult += add;
          else if (st === 4) out.chain += add;
        }
      }
    }
    return { ...out, sources };
  };

  const updateMemberEquipment = (
    idx: number,
    updater: (prev: CharacterEquipmentLoadout | undefined) => CharacterEquipmentLoadout | undefined,
  ) => {
    updateRosterMember(idx, (m) => ({
      ...m,
      equipment: updater(m.equipment),
    }));
  };

  const applyAutoWear = (idx: number, characterId: string) => {
    const rec = eqCatalog.autoWear[characterId];
    const suitId = rec?.suitIds[0] ?? eqCatalog.suits[0]?.suitId ?? 1;
    const mainId = rec?.mainIds[0] ?? eqCatalog.mainGroups[0]?.variants[5]?.equipId;
    const mainInfo = mainId ? mainGroupByEquipId.get(mainId) : undefined;
    const subCount = mainInfo?.grp.variants[mainInfo.rarity]?.subCount ?? 4;
    updateMemberEquipment(idx, () => ({
      ...(mainId
        ? {
            main: {
              equipId: mainId,
              refineLevels: Array.from({ length: subCount }, () => 5),
            },
          }
        : {}),
      subs: ([1, 2, 3, 4] as const).map((slot) => ({
        slot,
        suitId,
        level: 70,
        rarity: 5,
        refineLevel: 5,
      })),
    }));
  };

  const fidelityLabel = (tier: string): string => {
    if (tier === 'customizer_implemented') return s.fidelityImplemented;
    if (tier === 'data_only_verified') return s.fidelityDataOnly;
    if (tier === 'customizer_stubbed') return s.fidelityStubbed;
    return s.fidelityUnsupported;
  };

  const availableToAdd = catalog.characters.filter(
    (c) =>
      (c.whitelisted || showExp) &&
      !sc.roster.some((r) => r.characterId === c.characterId),
  );

  const updateRosterMember = (
    idx: number,
    updater: (prev: RosterLoadout) => RosterLoadout,
  ) => {
    store.updateScenario((prev) => ({
      ...prev,
      roster: prev.roster.map((m, i) => (i === idx ? updater(m) : m)),
    }));
  };

  const setPanelOverrideField = (idx: number, key: string, rawVal: string) => {
    updateRosterMember(idx, (m) => {
      const next: Record<string, number> = { ...(m.panelOverrides ?? {}) };
      const trimmed = rawVal.trim();
      if (!trimmed) {
        delete next[key];
      } else {
        const num = Number(trimmed);
        if (Number.isFinite(num)) next[key] = num;
      }
      return {
        ...m,
        panelOverrides: Object.keys(next).length > 0 ? next : undefined,
      };
    });
  };

  const addCharacter = (characterId: string) => {
    if (sc.roster.length >= 4) return;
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
          return {
            ...c,
            anchor: { type: 'world' as const, timeMs: 0 },
          };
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

  const addCommand = () => {
    const firstMember = sc.roster[0];
    if (!firstMember) return;
    const lastCmd = sc.commands[sc.commands.length - 1];
    const targetCharId =
      lastCmd && sc.roster.some((m) => m.characterId === lastCmd.characterId)
        ? lastCmd.characterId
        : firstMember.characterId;
    const cEntry = charById.get(targetCharId);
    const defaultSkillOpt = cEntry?.skills[0];
    const defaultSkill =
      defaultSkillOpt?.skillId ??
      (lastCmd && lastCmd.characterId === targetCharId ? lastCmd.skillId : '');
    if (!defaultSkill) return;
    const newId = `cmd_${Date.now().toString(36).slice(-4)}_${sc.commands.length + 1}`;
    const triggerOpt =
      defaultSkillOpt?.defaultTrigger && defaultSkillOpt.defaultTrigger !== 'Pressed'
        ? { trigger: defaultSkillOpt.defaultTrigger }
        : {};
    const newCmd: ScenarioCommand =
      lastCmd && lastCmd.characterId === targetCharId
        ? {
            id: newId,
            characterId: targetCharId,
            skillId: defaultSkill,
            ...triggerOpt,
            anchor: { type: 'relative', afterCmdId: lastCmd.id, localFrame: 22 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          }
        : {
            id: newId,
            characterId: targetCharId,
            skillId: defaultSkill,
            ...triggerOpt,
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          };
    store.updateScenario((prev) => ({
      ...prev,
      commands: [...prev.commands, newCmd],
    }));
    store.selectedCommandId.value = newId;
  };

  const updateCommand = (
    cmdId: string,
    updater: (prev: ScenarioCommand) => ScenarioCommand,
  ) => {
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) => (c.id === cmdId ? updater(c) : c)),
    }));
  };

  const deleteCommand = (cmdId: string) => {
    store.updateScenario((prev) => {
      const remaining = prev.commands.filter((c) => c.id !== cmdId);
      // Convert any child commands anchored to deleted cmdId into world anchors so scenario stays valid
      const repaired = remaining.map((c) => {
        if (c.anchor.type === 'relative' && c.anchor.afterCmdId === cmdId) {
          return {
            ...c,
            anchor: { type: 'world' as const, timeMs: 0 },
          };
        }
        return c;
      });
      return { ...prev, commands: repaired };
    });
    if (selCmdId === cmdId) store.selectedCommandId.value = null;
  };

  const duplicateCommand = (cmdId: string) => {
    const idx = sc.commands.findIndex((c) => c.id === cmdId);
    if (idx < 0) return;
    const orig = sc.commands[idx]!;
    const newId = `cmd_${Date.now().toString(36).slice(-4)}_${sc.commands.length + 1}`;
    const dup: ScenarioCommand = {
      ...orig,
      id: newId,
      anchor:
        orig.anchor.type === 'relative'
          ? { ...orig.anchor }
          : { type: 'world', timeMs: Math.min(sc.durationMs, orig.anchor.timeMs + 200) },
    };
    store.updateScenario((prev) => {
      const next = [...prev.commands];
      next.splice(idx + 1, 0, dup);
      return { ...prev, commands: next };
    });
    store.selectedCommandId.value = newId;
  };

  const moveCommand = (cmdId: string, delta: -1 | 1) => {
    const idx = sc.commands.findIndex((c) => c.id === cmdId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sc.commands.length) return;
    store.updateScenario((prev) => {
      const next = [...prev.commands];
      const [moved] = next.splice(idx, 1);
      if (!moved) return prev;
      next.splice(targetIdx, 0, moved);
      // Repair any relative anchor that would now point to a command after itself
      const seenPrior = new Set<string>();
      const repaired = next.map((c) => {
        let fixed = c;
        if (c.anchor.type === 'relative' && !seenPrior.has(c.anchor.afterCmdId)) {
          fixed = {
            ...c,
            anchor: {
              type: 'world' as const,
              timeMs: Math.max(0, Math.round(res?.commandOutcomes[c.id]?.worldMs ?? 0)),
            },
          };
        }
        seenPrior.add(c.id);
        return fixed;
      });
      return { ...prev, commands: repaired };
    });
  };

  const hasExperimentalChars = catalog.characters.some((c) => !c.whitelisted);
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
      </nav>

      <div class="csim-drawer__body">
        {tab === 'roster' && (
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

            {/* A02: Training Ground (strict) vs Free Sandbox & Personal vs Hilbert Shared Reactor */}
            <div class="csim-subcard csim-stack csim-stack--tight" data-testid="resource-rules-panel">
              <span class="csim-section-label">{s.resourceRulesHeading}</span>
              <div class="csim-field-grid csim-field-grid--2">
                <label class="csim-field">
                  <span>{s.resourcePolicyLabel}</span>
                  <select
                    data-testid="resource-policy-select"
                    value={sc.resourcePolicy ?? 'strict'}
                    onChange={(e) => {
                      const val = (e.target as HTMLSelectElement).value as 'strict' | 'free_sandbox';
                      store.updateScenario((prev) => ({
                        ...prev,
                        resourcePolicy: val === 'strict' ? undefined : val,
                      }));
                    }}
                  >
                    <option value="strict">{s.resourcePolicyStrict}</option>
                    <option value="free_sandbox">{s.resourcePolicySandbox}</option>
                  </select>
                </label>
                <label class="csim-field">
                  <span>{s.reactorModeLabel}</span>
                  <select
                    data-testid="reactor-mode-select"
                    value={sc.reactorMode ?? 'personal'}
                    onChange={(e) => {
                      const val = (e.target as HTMLSelectElement).value as 'personal' | 'shared_hilbert';
                      store.updateScenario((prev) => ({
                        ...prev,
                        reactorMode: val === 'personal' ? undefined : val,
                        initialSharedReactorEnergy:
                          val === 'shared_hilbert' ? (prev.initialSharedReactorEnergy ?? 50) : undefined,
                      }));
                    }}
                  >
                    <option value="personal">{s.reactorModePersonal}</option>
                    <option value="shared_hilbert">{s.reactorModeShared}</option>
                  </select>
                </label>
              </div>
              {sc.reactorMode === 'shared_hilbert' && (
                <div class="csim-row-between">
                  <label class="csim-field csim-field--grow">
                    <span>{s.sharedReactorInitLabel} (0–100)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      data-testid="shared-reactor-init-input"
                      value={sc.initialSharedReactorEnergy ?? 50}
                      onInput={(e) => {
                        const n = Math.max(0, Math.min(100, Number((e.target as HTMLInputElement).value) || 0));
                        store.updateScenario((prev) => ({
                          ...prev,
                          initialSharedReactorEnergy: n,
                        }));
                      }}
                    />
                  </label>
                  <div class="csim-row-gap">
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      onClick={() => store.updateScenario((prev) => ({ ...prev, initialSharedReactorEnergy: 50 }))}
                    >
                      50
                    </button>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      onClick={() => store.updateScenario((prev) => ({ ...prev, initialSharedReactorEnergy: 100 }))}
                    >
                      {s.resourceFillFullBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {availableToAdd.length > 0 && sc.roster.length < 4 && (
              <div class="csim-add-char-row">
                <select
                  aria-label={s.addCharacterPlaceholder}
                  value={availableToAdd.some((c) => c.characterId === addCharId) ? addCharId : ''}
                  onChange={(e) => setAddCharId((e.target as HTMLSelectElement).value)}
                >
                  <option value="">{s.addCharacterPlaceholder}</option>
                  {availableToAdd.map((c) => (
                    <option key={c.characterId} value={c.characterId}>
                      {c.names[locale]} ({c.characterId})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  class="csim-btn csim-btn--sm csim-btn--brass"
                  disabled={!availableToAdd.some((c) => c.characterId === addCharId)}
                  onClick={() => {
                    if (!addCharId) return;
                    addCharacter(addCharId);
                    setAddCharId('');
                  }}
                >
                  {s.addCharacterBtn}
                </button>
              </div>
            )}

            {sc.roster.map((member, idx) => {
              const entry = charById.get(member.characterId);
              const panel = res?.actorPanels[member.characterId];
              const overrideEntries = Object.entries(member.panelOverrides ?? {});
              const hasOverride = overrideEntries.length > 0;
              const attrLabels = catalog.equipment.attrLabels ?? {};
              const formatAttrDisplayName = (k: string): string => {
                if (k === 'ATK') return s.attrAtk;
                if (k === 'MAXHP') return s.attrMaxHp;
                if (k === 'DEF') return s.attrDef;
                if (k === 'ATK_CriticalChance') return s.attrCritRate;
                if (k === 'ATK_CriticalDamage') return s.attrCritDmg;
                const hit = attrLabels[k];
                if (hit) return locale === 'zh' ? hit.zh : hit.en;
                return k;
              };
              const extraModifierItems: { label: string; valueText: string; source: string }[] = [];
              for (const [k, v] of Object.entries(member.extraPctOutBp ?? {})) {
                if (v) {
                  extraModifierItems.push({
                    label: formatAttrDisplayName(k),
                    valueText: `${v > 0 ? '+' : ''}${(v / 100).toFixed(1).replace(/\.0$/, '')}%`,
                    source: locale === 'zh' ? '样例百分比修正' : 'Preset % Mod',
                  });
                }
              }
              for (const [k, v] of Object.entries(member.extraFlatOut ?? {})) {
                if (v) {
                  extraModifierItems.push({
                    label: formatAttrDisplayName(k),
                    valueText: `${v > 0 ? '+' : ''}${v}`,
                    source: locale === 'zh' ? '样例固定值修正' : 'Preset Flat Mod',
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
                    source: locale === 'zh' ? '样例乘区修正' : 'Preset Rate Mod',
                  });
                }
              }
              const hasPresetExtras =
                extraModifierItems.length > 0 || Boolean(member.disableDefaultAffixes);
              const headerModSummaryParts: string[] = [];
              if (hasOverride) {
                headerModSummaryParts.push(
                  locale === 'zh' ? `覆盖 ${overrideEntries.length} 项` : `${overrideEntries.length} override(s)`,
                );
              }
              if (extraModifierItems.length > 0) {
                headerModSummaryParts.push(
                  locale === 'zh'
                    ? `额外增益 ${extraModifierItems.length} 项`
                    : `${extraModifierItems.length} extra mod(s)`,
                );
              }
              if (member.disableDefaultAffixes) {
                headerModSummaryParts.push(s.presetModsDefaultAffixOff);
              }
              if ((member.initialTags?.length ?? 0) > 0) {
                headerModSummaryParts.push(
                  locale === 'zh'
                    ? `初始标签 ${member.initialTags!.length} 项`
                    : `${member.initialTags!.length} initial tag(s)`,
                );
              }
              return (
                <div key={member.characterId} class="csim-subcard">
                  <div class="csim-subcard__head">
                    <div class="csim-char-ident">
                      {entry?.avatar && (
                        <img
                          class="csim-avatar"
                          src={entry.avatar}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                        />
                      )}
                      <div>
                        <div class="csim-char-name-row">
                          <strong class="csim-char-name">
                            {entry?.names[locale] ?? `#${member.characterId}`}
                          </strong>
                          <a
                            class="csim-char-wiki-link"
                            href={`/characters/${member.characterId}/`}
                            target="_blank"
                            rel="noopener"
                            data-testid={`char-wiki-link-${member.characterId}`}
                            aria-label={`${entry?.names[locale] ?? `#${member.characterId}`} · ${s.charWikiProfileLink}`}
                          >
                            {s.charWikiProfileLink} ↗
                          </a>
                        </div>
                        <span
                          class={`csim-badge ${
                            entry?.whitelisted ? 'csim-badge--ok' : 'csim-badge--warn'
                          }`}
                        >
                          {fidelityLabel(entry?.fidelity ?? 'customizer_stubbed')}
                        </span>
                      </div>
                    </div>
                    {sc.roster.length > 1 && (
                      <button
                        type="button"
                        class="csim-btn csim-btn--ghost csim-btn--xs"
                        onClick={() => removeCharacter(member.characterId)}
                      >
                        {s.removeCharacterBtn}
                      </button>
                    )}
                  </div>

                  {/* B04: Always-visible active preset/override modifiers summary at top of card */}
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
                              ({locale === 'zh' ? '手填覆盖' : 'Manual Override'})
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

                  {sc.applyAttackSpeed && (
                    <label class="csim-field">
                      <span>{s.r02ExtraSpeedLabel}</span>
                      <input
                        type="number"
                        step="0.01"
                        value={(member.extraRatesBp?.AttackSpeedRatio ?? 0) / 100}
                        onChange={(e) => {
                          const AttackSpeedRatio = Math.round(Number(e.currentTarget.value) * 100);
                          updateRosterMember(idx, (m) => ({
                            ...m,
                            extraRatesBp: { ...m.extraRatesBp, AttackSpeedRatio },
                          }));
                        }}
                      />
                    </label>
                  )}
                  {/* Curated Build Grid */}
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
                            initialTeamResources: {
                              ...prev.initialTeamResources,
                              Depot10091002: count,
                            },
                          }));
                        }}
                      />
                    </label>
                  )}
                  <div class="csim-field-grid csim-field-grid--3">
                    <label class="csim-field">
                      <span>{s.levelLabel}</span>
                      <input
                        type="number"
                        min={1}
                        max={80}
                        data-testid={`char-level-input-${member.characterId}`}
                        value={
                          pendingTalentCascade?.kind === 'level' &&
                          pendingTalentCascade.characterId === member.characterId
                            ? pendingTalentCascade.nextLevel
                            : member.level
                        }
                        onInput={(e) => {
                          const v = Math.max(1, Math.min(80, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1));
                          const tNodes = entry?.talentAttrNodes ?? [];
                          const curSelected = member.talentNodes ?? [];
                          if (tNodes.length > 0 && curSelected.length > 0 && v < member.level) {
                            const cascade = getCascadeRemovedTalentNodes(tNodes, curSelected, {
                              kind: 'level',
                              nextLevel: v,
                            });
                            if (cascade.removed.length > 0) {
                              setPendingTalentCascade({
                                characterId: member.characterId,
                                rosterIdx: idx,
                                kind: 'level',
                                nextLevel: v,
                                removed: cascade.removed,
                                remaining: cascade.remaining,
                              });
                              return;
                            }
                          }
                          setPendingTalentCascade(null);
                          updateRosterMember(idx, (m) => ({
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
                        value={clampBreakLevelForLevel(member.level, member.breakLevel ?? 6, 'character')}
                        onChange={(e) => {
                          const v = Number((e.target as HTMLSelectElement).value);
                          updateRosterMember(idx, (m) => ({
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
                          const v = Math.max(0, Math.min(6, Math.trunc(Number((e.target as HTMLInputElement).value)) || 0));
                          updateRosterMember(idx, (m) => ({ ...m, constellation: v }));
                        }}
                      />
                    </label>
                  </div>

                  {/* A02 / B01: Constellation permanent static attributes & conditional affix breakdown */}
                  {entry &&
                    entry.constellationTiers.some(
                      (t) => t.attributes.length > 0 || t.affixIds.length > 0,
                    ) && (() => {
                      const permTiers = entry.constellationTiers.filter(
                        (t) => t.attributes.length > 0,
                      );
                      const totalAffixTiers = entry.constellationTiers.filter(
                        (t) => t.affixIds.length > 0,
                      ).length;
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
                                      `${locale === 'zh' ? a.nameZh : a.nameEn} ${formatStatValue(a.value, a.isFlat)}`,
                                  )
                                  .join(' · ');
                                return (
                                  <span
                                    key={t.tier}
                                    class={`csim-badge ${unlocked ? 'csim-badge--brass' : ''}`}
                                  >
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
                                  const pName = locale === 'zh' ? t.nameZh : (t.nameEn ?? t.nameZh);
                                  const pDesc = locale === 'zh' ? t.descZh : (t.descEn ?? t.descZh);
                                  return (
                                    <li
                                      key={t.tier}
                                      class={`csim-persona-item ${unlocked ? 'is-unlocked' : ''}`}
                                    >
                                      <strong>
                                        C{t.tier}
                                        {pName ? ` · ${pName}` : ''}
                                      </strong>
                                      {pDesc && <span>：{pDesc}</span>}
                                    </li>
                                  );
                                })}
                              </ul>
                            </details>
                          )}
                        </div>
                      );
                    })()}

                  {/* B01: Skill Levels with Reachable Ascension Cap, Epiphany Bonus, and Overcap Trial Indicator */}
                  {(() => {
                    const skBonus = computeEquipSkillBonuses(member.equipment);
                    const effBreak = clampBreakLevelForLevel(
                      member.level,
                      member.breakLevel ?? 6,
                      'character',
                    );
                    const reachableCap = getMaxReachableSkillLevelForBreak(effBreak);
                    const skillKeys = ['basic', 'skill', 'ult', 'chain'] as const;
                    const hasOvercap = skillKeys.some(
                      (k) => (member.skillLevels[k] ?? 1) > reachableCap,
                    );
                    return (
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
                                  updateRosterMember(idx, (m) => ({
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
                              ['basic', s.skillLvBasic],
                              ['skill', s.skillLvSkill],
                              ['ult', s.skillLvUlt],
                              ['chain', s.skillLvChain],
                            ] as const
                          ).map(([skKey, skLabel]) => {
                            const baseLv = member.skillLevels[skKey] ?? 1;
                            const addLv = skBonus[skKey];
                            const isOvercap = baseLv > reachableCap;
                            return (
                              <label key={skKey} class={`csim-field ${isOvercap ? 'is-overcap' : ''}`}>
                                <span>
                                  {skLabel}
                                  {addLv > 0 && (
                                    <small class="csim-highlight">
                                      {' '}
                                      {s.skillEpiphanyBonusFmt.replace('{n}', String(addLv))} ({baseLv + addLv})
                                    </small>
                                  )}
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  step={1}
                                  value={baseLv}
                                  onInput={(e) => {
                                    const v = Math.max(1, Math.min(10, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1));
                                    updateRosterMember(idx, (m) => ({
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
                          <div
                            class="csim-subtext csim-highlight"
                            data-testid={`skill-bonus-source-${member.characterId}`}
                          >
                            {s.skillBonusSourceFmt.replace(
                              '{sources}',
                              skBonus.sources.join(' · '),
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* B01: Passive Skill (Node #5) Independent Unlock Toggle */}
                  {entry && (() => {
                    const passiveUnlocked = member.passiveUnlocked !== false;
                    const passiveName =
                      entry.passiveSkillName?.[locale] ??
                      entry.passiveSkillName?.zh ??
                      s.passiveToggleHeading;
                    const passiveAffixCount = entry.passiveAffixIds?.length ?? 0;
                    const tNodes = entry.talentAttrNodes ?? [];
                    const curSelected = member.talentNodes ?? [];
                    const handlePassiveToggle = (nextChecked: boolean) => {
                      if (!nextChecked && tNodes.length > 0 && curSelected.length > 0) {
                        const unlockableWithoutPassive = new Set(
                          getUnlockableTalentNodeIds(tNodes, member.level, {
                            passiveUnlocked: false,
                          }),
                        );
                        const removed = curSelected.filter((id) => !unlockableWithoutPassive.has(id));
                        if (removed.length > 0) {
                          const remaining = curSelected.filter((id) =>
                            unlockableWithoutPassive.has(id),
                          );
                          setPendingTalentCascade({
                            characterId: member.characterId,
                            rosterIdx: idx,
                            kind: 'passive',
                            removed,
                            remaining,
                          });
                          return;
                        }
                      }
                      setPendingTalentCascade(null);
                      updateRosterMember(idx, (m) => ({
                        ...m,
                        passiveUnlocked: nextChecked ? undefined : false,
                      }));
                    };
                    return (
                      <div
                        class="csim-passive-box"
                        data-testid={`passive-box-${member.characterId}`}
                      >
                        <div class="csim-row-between">
                          <label class="csim-checkbox">
                            <input
                              type="checkbox"
                              checked={passiveUnlocked}
                              data-testid={`passive-toggle-${member.characterId}`}
                              onChange={(e) =>
                                handlePassiveToggle((e.target as HTMLInputElement).checked)
                              }
                            />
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

                  {/* A01: Attribute Talents (12 attribute nodes 6..17, prerequisite-aware with cascade preview & 1-step Undo) */}
                  {entry && entry.talentAttrNodes.length > 0 && (() => {
                    const tNodes = entry.talentAttrNodes;
                    const selectedArr = member.talentNodes ?? [];
                    const selectedSet = new Set(selectedArr);
                    const selectedCount = selectedArr.length;
                    const totalCount = tNodes.length;
                    const passiveUnlocked = member.passiveUnlocked !== false;
                    const unlockableIds = getUnlockableTalentNodeIds(tNodes, member.level, {
                      passiveUnlocked,
                    });
                    const summaryEntries = summarizeTalentAttrBonuses(tNodes, selectedArr);
                    const labelByAttr = new Map(
                      tNodes.map((n) => [n.attr, locale === 'zh' ? n.nameZh : n.nameEn]),
                    );
                    const nodeIdSet = new Set(tNodes.map((n) => n.nodeId));
                    const activeCascade =
                      pendingTalentCascade && pendingTalentCascade.characterId === member.characterId
                        ? pendingTalentCascade
                        : null;

                    const toggleTalentNode = (nodeId: number, checked: boolean) => {
                      if (checked) {
                        setPendingTalentCascade(null);
                        const next = Array.from(new Set([...selectedArr, nodeId])).sort(
                          (a, b) => a - b,
                        );
                        updateRosterMember(idx, (m) => ({ ...m, talentNodes: next }));
                      } else {
                        const cascade = getCascadeRemovedTalentNodes(tNodes, selectedArr, {
                          kind: 'uncheck',
                          nodeId,
                          level: member.level,
                        });
                        const extraChildren = cascade.removed.filter((id) => id !== nodeId);
                        if (extraChildren.length > 0) {
                          setPendingTalentCascade({
                            characterId: member.characterId,
                            rosterIdx: idx,
                            kind: 'uncheck',
                            targetNodeId: nodeId,
                            removed: extraChildren,
                            remaining: cascade.remaining,
                          });
                          return;
                        }
                        setPendingTalentCascade(null);
                        updateRosterMember(idx, (m) => ({
                          ...m,
                          talentNodes: cascade.remaining.length > 0 ? cascade.remaining : undefined,
                        }));
                      }
                    };

                    const confirmCascade = () => {
                      if (!activeCascade) return;
                      setPendingTalentCascade(null);
                      if (activeCascade.kind === 'level') {
                        const nextLv = activeCascade.nextLevel;
                        updateRosterMember(idx, (m) => ({
                          ...m,
                          level: nextLv,
                          breakLevel: clampBreakLevelForLevel(nextLv, m.breakLevel ?? 6, 'character'),
                          talentNodes:
                            activeCascade.remaining.length > 0
                              ? [...activeCascade.remaining]
                              : undefined,
                        }));
                      } else if (activeCascade.kind === 'passive') {
                        updateRosterMember(idx, (m) => ({
                          ...m,
                          passiveUnlocked: false,
                          talentNodes:
                            activeCascade.remaining.length > 0
                              ? [...activeCascade.remaining]
                              : undefined,
                        }));
                      } else {
                        updateRosterMember(idx, (m) => ({
                          ...m,
                          talentNodes:
                            activeCascade.remaining.length > 0
                              ? [...activeCascade.remaining]
                              : undefined,
                        }));
                      }
                    };

                    return (
                      <div
                        class="csim-talent-box"
                        data-testid={`talent-box-${member.characterId}`}
                      >
                        <div class="csim-row-between csim-talent-box__head">
                          <div class="csim-row-gap">
                            <span class="csim-section-label">
                              {s.talentHeadingFmt
                                .replace('{selected}', String(selectedCount))
                                .replace('{total}', String(totalCount))}
                            </span>
                            {selectedCount === 0 && (
                              <span
                                class="csim-badge"
                                data-testid={`talent-excluded-badge-${member.characterId}`}
                              >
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
                                setPendingTalentCascade(null);
                                updateRosterMember(idx, (m) => ({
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
                                setPendingTalentCascade(null);
                                updateRosterMember(idx, (m) => ({ ...m, talentNodes: undefined }));
                              }}
                            >
                              {s.talentClearBtn}
                            </button>
                          </div>
                        </div>

                        <div
                          class="csim-talent-summary"
                          data-testid={`talent-summary-${member.characterId}`}
                        >
                          {summaryEntries.length > 0 ? (
                            summaryEntries.map((ent) => (
                              <span key={ent.attr} class="csim-talent-chip">
                                {labelByAttr.get(ent.attr) ?? ent.attr}{' '}
                                <b>{formatStatValue(ent.totalValue, ent.isFlat)}</b>
                              </span>
                            ))
                          ) : (
                            <span class="csim-muted">{s.talentNoneHint}</span>
                          )}
                        </div>

                        {activeCascade && (
                          <div
                            class="csim-callout csim-callout--warn csim-talent-cascade"
                            role="alert"
                            data-testid={`talent-cascade-preview-${member.characterId}`}
                          >
                            <p>
                              {activeCascade.kind === 'level'
                                ? s.talentCascadeLevelFmt
                                    .replace('{lv}', String(activeCascade.nextLevel))
                                    .replace('{count}', String(activeCascade.removed.length))
                                    .replace(
                                      '{nodes}',
                                      activeCascade.removed.map((id) => `#${id}`).join('、'),
                                    )
                                : activeCascade.kind === 'passive'
                                  ? s.passiveCascadeOffFmt.replace(
                                      '{nodes}',
                                      activeCascade.removed.map((id) => `#${id}`).join('、'),
                                    )
                                  : s.talentCascadeUncheckFmt
                                      .replace('{node}', String(activeCascade.targetNodeId))
                                      .replace(
                                        '{nodes}',
                                        activeCascade.removed.map((id) => `#${id}`).join('、'),
                                      )}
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
                                onClick={() => setPendingTalentCascade(null)}
                              >
                                {s.talentCascadeCancelBtn}
                              </button>
                            </div>
                          </div>
                        )}

                        <details
                          class="csim-talent-details"
                          data-testid={`talent-details-${member.characterId}`}
                        >
                          <summary class="csim-equip-sublabel">{s.talentToggleNodes}</summary>
                          <div class="csim-talent-grid">
                            {tNodes.map((node) => {
                              const isChecked = selectedSet.has(node.nodeId);
                              const lockReasons = isChecked
                                ? []
                                : getTalentNodeLockReasons(
                                    node,
                                    tNodes,
                                    member.level,
                                    selectedSet,
                                    { passiveUnlocked },
                                  );
                              const isLocked = !isChecked && lockReasons.length > 0;
                              const attrName = locale === 'zh' ? node.nameZh : node.nameEn;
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
                                      toggleTalentNode(
                                        node.nodeId,
                                        (e.target as HTMLInputElement).checked,
                                      )
                                    }
                                  />
                                  <div class="csim-talent-node__body">
                                    <div class="csim-talent-node__top">
                                      <span class="csim-mono">#{node.nodeId}</span>
                                      <span class="csim-talent-node__attr">
                                        {attrName} <b>{formatStatValue(node.value, node.isFlat)}</b>
                                      </span>
                                    </div>
                                    <div class="csim-talent-node__meta">
                                      <span>Lv.{node.unlockLevel}</span>
                                      {parentTags.length > 0 && <span>{parentTags.join(' ')}</span>}
                                      {isLocked && (
                                        <span class="csim-talent-node__lock">{lockText}</span>
                                      )}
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

                  {/* B02: Motive Selector with Per-Motive Break/Refine Cap Intersection & Detail Card */}
                  {entry && entry.motives.length > 0 && (() => {
                    const motiveNameSeen = new Map<string, number>();
                    const curMotiveOpt = entry.motives.find(
                      (mv) => mv.motiveId === member.motive?.motiveId,
                    );
                    const curMaxBreak = curMotiveOpt?.maxBreakLevel ?? 7;
                    const curMaxRefine = curMotiveOpt?.maxRefineLevel ?? 5;
                    const validMotiveBreaks = member.motive
                      ? getValidMotiveBreakLevels(member.motive.level, curMaxBreak)
                      : [];
                    const validMotiveRefines = getValidMotiveRefineLevels(curMaxRefine);
                    const curEffBreak = member.motive
                      ? clampBreakLevelForLevel(
                          member.motive.level,
                          member.motive.breakLevel,
                          'motive',
                          curMaxBreak,
                        )
                      : 0;
                    const curEffRefine = member.motive
                      ? Math.min(curMaxRefine, Math.max(1, Math.trunc(member.motive.refineLevel)))
                      : 1;
                    const curRefineEffect =
                      curMotiveOpt?.effectsByRefine?.[String(curEffRefine)] ??
                      curMotiveOpt?.effectsByRefine?.['1'];
                    const curRefineScaleBp =
                      curMotiveOpt?.refineScales?.[curEffRefine - 1] ??
                      curMotiveOpt?.refineScales?.[0] ??
                      10_000;
                    return (
                    <div class="csim-stack csim-stack--tight">
                      <label class="csim-field">
                        <span>{s.motiveLabel}</span>
                        <select
                          data-testid={`motive-select-${member.characterId}`}
                          value={member.motive?.motiveId ?? ''}
                          onChange={(e) => {
                            const raw = (e.target as HTMLSelectElement).value;
                            updateRosterMember(idx, (m) => {
                              if (!raw) return { ...m, motive: undefined };
                              const nextId = Number(raw);
                              const nextOpt = entry.motives.find((mv) => mv.motiveId === nextId);
                              const nextMaxBreak = nextOpt?.maxBreakLevel ?? 7;
                              const nextMaxRefine = nextOpt?.maxRefineLevel ?? 5;
                              const nextLv = m.motive?.level ?? 80;
                              const nextBreak = clampBreakLevelForLevel(
                                nextLv,
                                m.motive?.breakLevel ?? Math.min(6, nextMaxBreak),
                                'motive',
                                nextMaxBreak,
                              );
                              const nextRefine = Math.min(
                                nextMaxRefine,
                                Math.max(1, Math.trunc(m.motive?.refineLevel ?? 1)),
                              );
                              return {
                                ...m,
                                motive: {
                                  motiveId: nextId,
                                  level: nextLv,
                                  breakLevel: nextBreak,
                                  refineLevel: nextRefine,
                                },
                              };
                            });
                          }}
                        >
                          <option value="">{s.motiveNone}</option>
                          {entry.motives.map((mv) => {
                            const nm = mv.names[locale];
                            const idxNum = (motiveNameSeen.get(nm) ?? 0) + 1;
                            motiveNameSeen.set(nm, idxNum);
                            const sameEffectSuffix =
                              mv.sameEffectPeerIds && mv.sameEffectPeerIds.length > 0 && idxNum > 1
                                ? locale === 'zh'
                                  ? '（同效款）'
                                  : ' (Same Effect)'
                                : '';
                            return (
                              <option key={mv.motiveId} value={mv.motiveId}>
                                {mv.rarity}★ {nm}
                                {sameEffectSuffix}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      {member.motive && (
                        <>
                          <div class="csim-field-grid csim-field-grid--3">
                            <label class="csim-field">
                              <span>{s.motiveLvLabel}</span>
                              <input
                                type="number"
                                min={1}
                                max={80}
                                data-testid={`motive-level-${member.characterId}`}
                                value={member.motive.level}
                                onInput={(e) => {
                                  const v = Math.max(1, Math.min(80, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1));
                                  updateRosterMember(idx, (m) => ({
                                    ...m,
                                    motive: m.motive
                                      ? {
                                          ...m.motive,
                                          level: v,
                                          breakLevel: clampBreakLevelForLevel(
                                            v,
                                            m.motive.breakLevel,
                                            'motive',
                                            curMaxBreak,
                                          ),
                                        }
                                      : undefined,
                                  }));
                                }}
                              />
                            </label>
                            <label class="csim-field">
                              <span>{s.motiveBreakLabel}</span>
                              <select
                                data-testid={`motive-break-${member.characterId}`}
                                value={curEffBreak}
                                onChange={(e) => {
                                  const b = Number((e.target as HTMLSelectElement).value);
                                  updateRosterMember(idx, (m) => ({
                                    ...m,
                                    motive: m.motive
                                      ? {
                                          ...m.motive,
                                          breakLevel: clampBreakLevelForLevel(
                                            m.motive.level,
                                            b,
                                            'motive',
                                            curMaxBreak,
                                          ),
                                        }
                                      : undefined,
                                  }));
                                }}
                              >
                                {validMotiveBreaks.map((b) => (
                                  <option key={b} value={b}>
                                    {b}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label class="csim-field">
                              <span>{s.motiveRefineLabel}</span>
                              <select
                                data-testid={`motive-refine-${member.characterId}`}
                                value={curEffRefine}
                                onChange={(e) => {
                                  const v = Math.max(
                                    1,
                                    Math.min(curMaxRefine, Math.trunc(Number((e.target as HTMLSelectElement).value)) || 1),
                                  );
                                  updateRosterMember(idx, (m) => ({
                                    ...m,
                                    motive: m.motive ? { ...m.motive, refineLevel: v } : undefined,
                                  }));
                                }}
                              >
                                {validMotiveRefines.map((rf) => (
                                  <option key={rf} value={rf}>
                                    R{rf}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          {curMotiveOpt && (
                            <div
                              class="csim-motive-detail"
                              data-testid={`motive-detail-${member.characterId}`}
                            >
                              <div class="csim-row-between">
                                <span class="csim-mono csim-subtext">
                                  ATK {curMotiveOpt.baseAtk} · HP {curMotiveOpt.baseMaxHp}
                                  {curMotiveOpt.subAttrs.map((sa) => {
                                    const scaled = Math.trunc((sa.value * curRefineScaleBp) / 10_000);
                                    return ` · ${locale === 'zh' ? sa.nameZh : sa.nameEn} ${formatStatValue(scaled, sa.isFlat)}`;
                                  })}
                                </span>
                                <span
                                  class={`csim-badge ${member.disableDefaultAffixes ? 'csim-badge--warn' : 'csim-badge--ok'}`}
                                >
                                  {member.disableDefaultAffixes
                                    ? s.motiveEffectDisabled
                                    : s.motiveEffectActive}
                                </span>
                              </div>
                              {(curMaxBreak < 7 || curMaxRefine < 5) && (
                                <p class="csim-subtext csim-muted">
                                  {s.motiveCapNoteFmt
                                    .replace('{maxBreak}', String(curMaxBreak))
                                    .replace('{maxRefine}', String(curMaxRefine))}
                                </p>
                              )}
                              {curRefineEffect && (
                                <p class="csim-equip-desc">
                                  <b>
                                    {locale === 'zh'
                                      ? curRefineEffect.nameZh
                                      : curRefineEffect.nameEn}
                                    （R{curEffRefine}）：
                                  </b>
                                  {locale === 'zh'
                                    ? curRefineEffect.descZh
                                    : curRefineEffect.descEn}
                                </p>
                              )}
                              {curMotiveOpt.sameEffectPeerIds &&
                                curMotiveOpt.sameEffectPeerIds.length > 0 && (
                                  <p class="csim-subtext csim-muted">{s.motiveSameEffectHint}</p>
                                )}
                              <details class="csim-tech-details">
                                <summary class="csim-subtext csim-muted">
                                  {s.motiveDetailsToggle}
                                </summary>
                                <span class="csim-mono csim-subtext csim-muted">
                                  ID #{curMotiveOpt.motiveId} · Asc 0–{curMaxBreak} · Refine 1–
                                  {curMaxRefine}
                                </span>
                              </details>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    );
                  })()}

                  {/* Complete Equipment Builder (M3a: MainEquipment + 4-Slot Suit + Enchants + Custom Sub-Stats) */}
                  {(() => {
                    const eq = member.equipment;
                    const curMainMeta = eq?.main ? mainGroupByEquipId.get(eq.main.equipId) : undefined;
                    const curMainGrp = curMainMeta?.grp;
                    const curMainRare = curMainMeta?.rarity ?? curMainGrp?.defaultRarity ?? 5;
                    const curMainVar = curMainGrp?.variants[curMainRare];
                    const curMainRefines = eq?.main?.refineLevels ?? [];
                    const curEnchants = eq?.main?.enchants ?? [];

                    const curSubs = eq?.subs ?? [];
                    const subBySlot = new Map(curSubs.map((sl) => [sl.slot, sl]));
                    const firstSub = curSubs[0];
                    const distinctSuits = new Set(curSubs.map((sl) => sl.suitId).filter((id) => id > 0));
                    const isMixedSuits = distinctSuits.size > 1;
                    const curSuitId = isMixedSuits ? -1 : (firstSub?.suitId ?? 0);
                    const curSubLv = firstSub?.level ?? 70;
                    const curSubRare = firstSub?.rarity ?? 5;
                    const curSubRefine = firstSub?.refineLevel ?? 5;
                    const is4pcActive =
                      curSubs.length === 4 &&
                      curSuitId > 0 &&
                      curSubs.every((sl) => sl.suitId === curSuitId);
                    const curSuitInfo = curSuitId > 0 ? suitById.get(curSuitId) : undefined;
                    const curCustomStats = eq?.customSubStats ?? [];
                    const hasAnyEq = Boolean(
                      eq?.main || (eq?.subs && eq.subs.length > 0) || curCustomStats.length > 0,
                    );

                    const updateSingleSubSlot = (
                      slotNum: 1 | 2 | 3 | 4,
                      patch: Partial<{ suitId: number; level: number; rarity: number; refineLevel: number }> | null,
                    ) => {
                      updateMemberEquipment(idx, (prev) => {
                        const prevMap = new Map((prev?.subs ?? []).map((sl) => [sl.slot, sl]));
                        if (patch === null || patch.suitId === 0) {
                          prevMap.delete(slotNum);
                        } else {
                          const existing = prevMap.get(slotNum);
                          prevMap.set(slotNum, {
                            slot: slotNum,
                            suitId: patch.suitId ?? existing?.suitId ?? eqCatalog.suits[0]?.suitId ?? 1,
                            level: patch.level ?? existing?.level ?? 70,
                            rarity: patch.rarity ?? existing?.rarity ?? 5,
                            refineLevel: patch.refineLevel ?? existing?.refineLevel ?? 5,
                          });
                        }
                        const nextSubs = ([1, 2, 3, 4] as const)
                          .map((sl) => prevMap.get(sl))
                          .filter((x): x is NonNullable<typeof x> => Boolean(x));
                        const merged: CharacterEquipmentLoadout = {
                          ...(prev?.main ? { main: prev.main } : {}),
                          ...(nextSubs.length > 0 ? { subs: nextSubs } : {}),
                          ...(prev?.customSubStats?.length
                            ? { customSubStats: prev.customSubStats }
                            : {}),
                        };
                        return merged.main || merged.subs || merged.customSubStats ? merged : undefined;
                      });
                    };

                    return (
                      <div class="csim-equip-box" data-testid={`equip-builder-${member.characterId}`}>
                        <div class="csim-row-between">
                          <span class="csim-section-label">{s.equipHeading}</span>
                          <div class="csim-row-gap">
                            <button
                              type="button"
                              class="csim-btn csim-btn--brass csim-btn--xs"
                              data-testid={`autowear-btn-${member.characterId}`}
                              onClick={() => applyAutoWear(idx, member.characterId)}
                            >
                              {s.equipAutoWearBtn}
                            </button>
                            {hasAnyEq && (
                              <button
                                type="button"
                                class="csim-btn csim-btn--ghost csim-btn--xs"
                                onClick={() => updateMemberEquipment(idx, () => undefined)}
                              >
                                {s.equipClearBtn}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* 16-Suit 4-Piece SubEquipment Switcher */}
                        <div class="csim-stack csim-stack--tight">
                          <div class="csim-row-between">
                            <label class="csim-field csim-field--grow">
                              <span>{s.equipSuit4pcLabel}</span>
                              <select
                                value={isMixedSuits ? '__mixed__' : curSuitId || ''}
                                onChange={(e) => {
                                  const raw = (e.target as HTMLSelectElement).value;
                                  if (raw === '__mixed__') return;
                                  const nextSuitId = raw ? Number(raw) : 0;
                                  updateMemberEquipment(idx, (prev) => {
                                    const nextSubs = nextSuitId
                                      ? ([1, 2, 3, 4] as const).map((slot) => ({
                                          slot,
                                          suitId: nextSuitId,
                                          level: curSubLv,
                                          rarity: curSubRare,
                                          refineLevel: curSubRefine,
                                        }))
                                      : undefined;
                                    const merged: CharacterEquipmentLoadout = {
                                      ...(prev?.main ? { main: prev.main } : {}),
                                      ...(nextSubs ? { subs: nextSubs } : {}),
                                      ...(prev?.customSubStats?.length
                                        ? { customSubStats: prev.customSubStats }
                                        : {}),
                                    };
                                    return merged.main || merged.subs || merged.customSubStats
                                      ? merged
                                      : undefined;
                                  });
                                }}
                              >
                                <option value="">{s.equipSuitNone}</option>
                                {isMixedSuits && (
                                  <option value="__mixed__">
                                    {locale === 'zh' ? '自定义混搭 (展开槽位编辑)' : 'Custom mix (expand slots)'}
                                  </option>
                                )}
                                {eqCatalog.suits.map((su) => (
                                  <option key={su.suitId} value={su.suitId}>
                                    #{su.suitId} {su.names[locale]}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {is4pcActive && (
                              <span class="csim-badge csim-badge--ok csim-equip-4pc-badge">
                                {s.equipSuitActiveBadge}
                              </span>
                            )}
                          </div>

                          {curSuitId > 0 && (
                            <>
                              <div class="csim-field-grid csim-field-grid--3">
                                <label class="csim-field">
                                  <span>{s.equipSubLvLabel}</span>
                                  <select
                                    value={curSubLv}
                                    onChange={(e) => {
                                      const lv = Number((e.target as HTMLSelectElement).value) || 70;
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        subs: (prev?.subs ?? []).map((sl) => ({ ...sl, level: lv })),
                                      }));
                                    }}
                                  >
                                    <option value={20}>20</option>
                                    <option value={40}>40</option>
                                    <option value={60}>60</option>
                                    <option value={70}>70</option>
                                  </select>
                                </label>
                                <label class="csim-field">
                                  <span>{s.equipSubRareLabel}</span>
                                  <select
                                    data-testid={`equip-sub-rare-${member.characterId}`}
                                    value={curSubRare}
                                    onChange={(e) => {
                                      const rare = Number((e.target as HTMLSelectElement).value) || 5;
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        subs: (prev?.subs ?? []).map((sl) => ({ ...sl, rarity: rare })),
                                      }));
                                    }}
                                  >
                                    <option value={5}>5★</option>
                                    <option value={4}>4★</option>
                                    <option value={3}>3★</option>
                                    <option value={2}>2★</option>
                                    <option value={1}>1★</option>
                                  </select>
                                </label>
                                <label class="csim-field">
                                  <span>{s.equipSubRefineLabel}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={5}
                                    value={curSubRefine}
                                    onInput={(e) => {
                                      const rf = Math.max(
                                        0,
                                        Math.min(5, Number((e.target as HTMLInputElement).value) || 0),
                                      );
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        subs: (prev?.subs ?? []).map((sl) => ({
                                          ...sl,
                                          refineLevel: rf,
                                        })),
                                      }));
                                    }}
                                  />
                                </label>
                              </div>
                              {curSuitInfo && (
                                <p class="csim-equip-desc">
                                  {locale === 'zh' ? curSuitInfo.descZh : curSuitInfo.descEn}
                                </p>
                              )}
                            </>
                          )}

                          {/* Per-Slot 1..4 Implement Customization & Stat Preview */}
                          <details class="csim-equip-subslots" data-testid={`equip-subslots-${member.characterId}`}>
                            <summary class="csim-equip-sublabel">
                              {s.equipSubSlotsToggle} ({curSubs.length}/4)
                            </summary>
                            <div class="csim-stack csim-stack--tight csim-slot-list">
                              {([1, 2, 3, 4] as const).map((slotNum) => {
                                const sl = subBySlot.get(slotNum);
                                const slotTitle = eqCatalog.slots[slotNum]?.[locale] ?? `#${slotNum}`;
                                const statText = sl
                                  ? formatSubSlotStats(slotNum, sl.suitId, sl.level, sl.rarity, sl.refineLevel ?? 0)
                                  : null;
                                return (
                                  <div key={slotNum} class="csim-slot-card">
                                    <div class="csim-row-between">
                                      <strong class="csim-equip-sublabel">
                                        {slotNum}. {slotTitle}
                                      </strong>
                                      {statText && (
                                        <span class="csim-mono csim-subtext csim-muted">{statText}</span>
                                      )}
                                    </div>
                                    <div class="csim-slot-controls">
                                      <select
                                        aria-label={`${slotTitle} ${s.equipSuit4pcLabel}`}
                                        value={sl?.suitId ?? ''}
                                        onChange={(e) => {
                                          const raw = (e.target as HTMLSelectElement).value;
                                          if (!raw) updateSingleSubSlot(slotNum, null);
                                          else updateSingleSubSlot(slotNum, { suitId: Number(raw) });
                                        }}
                                      >
                                        <option value="">{s.equipSuitNone}</option>
                                        {eqCatalog.suits.map((su) => (
                                          <option key={su.suitId} value={su.suitId}>
                                            #{su.suitId} {su.names[locale]}
                                          </option>
                                        ))}
                                      </select>
                                      {sl && (
                                        <>
                                          <select
                                            aria-label={`${slotTitle} ${s.equipSubLvLabel}`}
                                            value={sl.level}
                                            onChange={(e) =>
                                              updateSingleSubSlot(slotNum, {
                                                level: Number((e.target as HTMLSelectElement).value) || 70,
                                              })
                                            }
                                          >
                                            <option value={20}>Lv20</option>
                                            <option value={40}>Lv40</option>
                                            <option value={60}>Lv60</option>
                                            <option value={70}>Lv70</option>
                                          </select>
                                          <select
                                            aria-label={`${slotTitle} ${s.equipSubRareLabel}`}
                                            value={sl.rarity}
                                            onChange={(e) =>
                                              updateSingleSubSlot(slotNum, {
                                                rarity: Number((e.target as HTMLSelectElement).value) || 5,
                                              })
                                            }
                                          >
                                            <option value={5}>5★</option>
                                            <option value={4}>4★</option>
                                            <option value={3}>3★</option>
                                            <option value={2}>2★</option>
                                            <option value={1}>1★</option>
                                          </select>
                                          <select
                                            aria-label={`${slotTitle} ${s.equipSubRefineLabel}`}
                                            value={sl.refineLevel ?? 0}
                                            onChange={(e) =>
                                              updateSingleSubSlot(slotNum, {
                                                refineLevel: Number((e.target as HTMLSelectElement).value) || 0,
                                              })
                                            }
                                          >
                                            {[0, 1, 2, 3, 4, 5].map((rf) => (
                                              <option key={rf} value={rf}>
                                                +{rf}
                                              </option>
                                            ))}
                                          </select>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        </div>

                        {/* Slot 5 MainEquipment (Epiphany) + Rarity + Refine + Enchants */}
                        <div class="csim-stack csim-stack--tight">
                          <label class="csim-field">
                            <span>{s.equipMainLabel}</span>
                            <select
                              value={curMainGrp?.key ?? ''}
                              onChange={(e) => {
                                const key = (e.target as HTMLSelectElement).value;
                                const grp = eqCatalog.mainGroups.find((g) => g.key === key);
                                updateMemberEquipment(idx, (prev) => {
                                  if (!grp) {
                                    const next: CharacterEquipmentLoadout = {
                                      ...(prev?.subs?.length ? { subs: prev.subs } : {}),
                                      ...(prev?.customSubStats?.length
                                        ? { customSubStats: prev.customSubStats }
                                        : {}),
                                    };
                                    return next.subs || next.customSubStats ? next : undefined;
                                  }
                                  const v =
                                    grp.variants[grp.defaultRarity] ??
                                    Object.values(grp.variants)[0]!;
                                  return {
                                    ...prev,
                                    main: {
                                      equipId: v.equipId,
                                      refineLevels: Array.from({ length: v.subCount }, () => 5),
                                      ...(prev?.main?.enchants?.length
                                        ? { enchants: prev.main.enchants }
                                        : {}),
                                    },
                                  };
                                });
                              }}
                            >
                              <option value="">{s.equipMainNone}</option>
                              {eqCatalog.mainGroups.map((g) => (
                                <option key={g.key} value={g.key}>
                                  {g.names[locale]}
                                </option>
                              ))}
                            </select>
                          </label>

                          {curMainGrp && curMainVar && (
                            <>
                              <div class="csim-row-between">
                                <label class="csim-field csim-field--grow">
                                  <span>{s.equipMainRareLabel}</span>
                                  <select
                                    data-testid={`equip-main-rare-${member.characterId}`}
                                    value={curMainRare}
                                    onChange={(e) => {
                                      const rare = Number((e.target as HTMLSelectElement).value) || 5;
                                      const nextVar = curMainGrp.variants[rare];
                                      if (!nextVar) return;
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        main: {
                                          equipId: nextVar.equipId,
                                          refineLevels: Array.from(
                                            { length: nextVar.subCount },
                                            (_, si) => curMainRefines[si] ?? curMainRefines[0] ?? 5,
                                          ),
                                          ...(prev?.main?.enchants?.length
                                            ? { enchants: prev.main.enchants }
                                            : {}),
                                        },
                                      }));
                                    }}
                                  >
                                    {Object.keys(curMainGrp.variants)
                                      .map(Number)
                                      .sort((a, b) => b - a)
                                      .map((r) => (
                                        <option key={r} value={r}>
                                          {r}★
                                        </option>
                                      ))}
                                  </select>
                                </label>
                                <button
                                  type="button"
                                  class="csim-btn csim-btn--xs csim-equip-4pc-badge"
                                  onClick={() => {
                                    updateMemberEquipment(idx, (prev) =>
                                      prev?.main
                                        ? {
                                            ...prev,
                                            main: {
                                              ...prev.main,
                                              refineLevels: Array.from(
                                                { length: curMainVar.subCount },
                                                () => 5,
                                              ),
                                            },
                                          }
                                        : prev,
                                    );
                                  }}
                                >
                                  {s.equipRefineAllMaxBtn}
                                </button>
                              </div>

                              {/* Epiphany Main Stat + Independent Per-Sub-Stat Refines */}
                              <div class="csim-equip-stat-list" data-testid={`equip-main-stats-${member.characterId}`}>
                                <span class="csim-equip-sublabel">{s.equipMainStatsHeading}</span>
                                {curMainVar.mainStat.type && (
                                  <div class="csim-equip-stat-row is-main">
                                    <span>
                                      {locale === 'zh'
                                        ? curMainVar.mainStat.nameZh
                                        : curMainVar.mainStat.nameEn}
                                    </span>
                                    <b class="csim-mono">
                                      {formatStatValue(
                                        curMainVar.mainStat.baseValue,
                                        curMainVar.mainStat.isFlat,
                                      )}
                                    </b>
                                  </div>
                                )}
                                {curMainVar.subStats.map((sub, si) => {
                                  const rf = curMainRefines[si] ?? 0;
                                  const scale = getRefineScaleBp(sub.refineId, rf);
                                  const effVal = scaleEquipPreview(sub.baseValue, sub.isFlat, scale);
                                  const sName = locale === 'zh' ? sub.nameZh : sub.nameEn;
                                  return (
                                    <div key={`${sub.type}-${si}`} class="csim-equip-stat-row">
                                      <span class="csim-truncate" title={sName}>
                                        {sName}
                                      </span>
                                      <div class="csim-row-gap">
                                        <b class="csim-mono">
                                          {formatStatValue(effVal, sub.isFlat)}
                                        </b>
                                        <select
                                          class="csim-refine-select"
                                          aria-label={`${sName} ${s.equipMainRefineLabel}`}
                                          value={rf}
                                          onChange={(e) => {
                                            const nextRf = Math.max(
                                              0,
                                              Math.min(5, Number((e.target as HTMLSelectElement).value) || 0),
                                            );
                                            updateMemberEquipment(idx, (prev) => {
                                              if (!prev?.main) return prev;
                                              const nextArr = Array.from(
                                                { length: curMainVar.subCount },
                                                (_, j) => (j === si ? nextRf : (prev.main?.refineLevels?.[j] ?? 0)),
                                              );
                                              return {
                                                ...prev,
                                                main: { ...prev.main, refineLevels: nextArr },
                                              };
                                            });
                                          }}
                                        >
                                          {[0, 1, 2, 3, 4, 5].map((lv) => (
                                            <option key={lv} value={lv}>
                                              +{lv}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <p class="csim-equip-desc">
                                {locale === 'zh' ? curMainGrp.descZh : curMainGrp.descEn}
                              </p>

                              {/* Up to 4 Enchant Slots */}
                              <div class="csim-stack csim-stack--tight">
                                <div class="csim-row-between">
                                  <span class="csim-equip-sublabel">{s.equipEnchantsHeading}</span>
                                  {curEnchants.length < 4 && (
                                    <button
                                      type="button"
                                      class="csim-btn csim-btn--ghost csim-btn--xs"
                                      onClick={() => {
                                        const used = new Set(curEnchants.map((x) => x.enchantId));
                                        const poolSet = new Set(curMainVar.pools);
                                        const pick =
                                          eqCatalog.enchants.find(
                                            (en) =>
                                              !used.has(en.enchantId) &&
                                              en.poolIds.some((pid) => poolSet.has(pid)),
                                          ) ??
                                          eqCatalog.enchants.find((en) => !used.has(en.enchantId));
                                        if (!pick) return;
                                        const nextSlot: EnchantSlotLoadout = {
                                          enchantId: pick.enchantId,
                                          level: pick.maxLevel,
                                        };
                                        updateMemberEquipment(idx, (prev) =>
                                          prev?.main
                                            ? {
                                                ...prev,
                                                main: {
                                                  ...prev.main,
                                                  enchants: [...curEnchants, nextSlot],
                                                },
                                              }
                                            : prev,
                                        );
                                      }}
                                    >
                                      {s.equipAddEnchantBtn}
                                    </button>
                                  )}
                                </div>
                                {curEnchants.map((slot, ei) => {
                                  const eOpt = enchantById.get(slot.enchantId);
                                  const poolSet = new Set(curMainVar.pools);
                                  const usedOtherIds = new Set(
                                    curEnchants
                                      .filter((_, idxOther) => idxOther !== ei)
                                      .map((x) => x.enchantId),
                                  );
                                  const eligibleEnchants = eqCatalog.enchants.filter(
                                    (en) =>
                                      en.enchantId === slot.enchantId ||
                                      poolSet.size === 0 ||
                                      en.poolIds.some((pid) => poolSet.has(pid)),
                                  );
                                  const clampedLv = Math.max(
                                    0,
                                    Math.min(eOpt?.maxLevel ?? 4, Math.trunc(slot.level)),
                                  );
                                  return (
                                    <div key={`${slot.enchantId}-${ei}`} class="csim-equip-row">
                                      <select
                                        value={slot.enchantId}
                                        onChange={(e) => {
                                          const nextId = Number((e.target as HTMLSelectElement).value);
                                          const nextOpt = enchantById.get(nextId);
                                          const nextMax = nextOpt?.maxLevel ?? 4;
                                          updateMemberEquipment(idx, (prev) => {
                                            if (!prev?.main) return prev;
                                            const nextList = (prev.main.enchants ?? []).map(
                                              (it, i) =>
                                                i === ei
                                                  ? {
                                                      ...it,
                                                      enchantId: nextId,
                                                      level: Math.min(it.level, nextMax),
                                                    }
                                                  : it,
                                            );
                                            return {
                                              ...prev,
                                              main: { ...prev.main, enchants: nextList },
                                            };
                                          });
                                        }}
                                      >
                                        {eligibleEnchants.map((en) => (
                                          <option
                                            key={en.enchantId}
                                            value={en.enchantId}
                                            disabled={usedOtherIds.has(en.enchantId)}
                                          >
                                            {formatEnchantOptionLabel(en, locale)}
                                          </option>
                                        ))}
                                      </select>
                                      <select
                                        class="csim-equip-lv-select"
                                        aria-label={s.equipEnchantLvLabel}
                                        title={s.equipEnchantLvLabel}
                                        value={clampedLv}
                                        onChange={(e) => {
                                          const lv = Math.max(
                                            0,
                                            Math.min(
                                              eOpt?.maxLevel ?? 4,
                                              Number((e.target as HTMLSelectElement).value) || 0,
                                            ),
                                          );
                                          updateMemberEquipment(idx, (prev) => {
                                            if (!prev?.main) return prev;
                                            const nextList = (prev.main.enchants ?? []).map(
                                              (it, i) => (i === ei ? { ...it, level: lv } : it),
                                            );
                                            return {
                                              ...prev,
                                              main: { ...prev.main, enchants: nextList },
                                            };
                                          });
                                        }}
                                      >
                                        {Array.from(
                                          { length: (eOpt?.maxLevel ?? 4) + 1 },
                                          (_, lvIdx) => (
                                            <option key={lvIdx} value={lvIdx}>
                                              {eOpt
                                                ? formatEnchantEffectAtLevel(eOpt, lvIdx, locale)
                                                : `Lv ${lvIdx + 1}`}
                                            </option>
                                          ),
                                        )}
                                      </select>
                                      <button
                                        type="button"
                                        class="csim-btn csim-btn--ghost csim-btn--xs"
                                        aria-label={s.cmdDeleteBtn}
                                        onClick={() => {
                                          updateMemberEquipment(idx, (prev) => {
                                            if (!prev?.main) return prev;
                                            const nextList = (prev.main.enchants ?? []).filter(
                                              (_, i) => i !== ei,
                                            );
                                            return {
                                              ...prev,
                                              main: {
                                                ...prev.main,
                                                enchants:
                                                  nextList.length > 0 ? nextList : undefined,
                                              },
                                            };
                                          });
                                        }}
                                      >
                                        ×
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>

                        {/* Free Custom Sub-Stats Editor */}
                        <div class="csim-stack csim-stack--tight">
                          <div class="csim-row-between">
                            <span class="csim-equip-sublabel">{s.equipCustomStatsHeading}</span>
                            <button
                              type="button"
                              class="csim-btn csim-btn--ghost csim-btn--xs"
                              data-testid={`custom-stat-add-${member.characterId}`}
                              onClick={() => {
                                updateMemberEquipment(idx, (prev) => ({
                                  ...prev,
                                  customSubStats: [
                                    ...(prev?.customSubStats ?? []),
                                    { type: 'ATK_CriticalChance', value: 1000 },
                                  ],
                                }));
                              }}
                            >
                              {s.equipAddStatBtn}
                            </button>
                          </div>
                          {curCustomStats.map((st, si) => {
                            const isFlatType = (t: string): boolean => {
                              const m = customStatByType.get(t);
                              return m?.isFlat ?? (/(_Add|_ADD)$/.test(t) || t === 'ATK_Pursue_BreakDEF');
                            };
                            const isFlat = isFlatType(st.type);
                            const uiVal = isFlat ? st.value : Number((st.value / 100).toFixed(2));
                            const rowHintKey = `${member.characterId}:${si}`;
                            return (
                              <div key={si} class="csim-stack csim-stack--tight">
                                <div class="csim-equip-row">
                                  <select
                                    data-testid={`custom-stat-type-${member.characterId}-${si}`}
                                    value={st.type}
                                    onChange={(e) => {
                                      const nextType = (e.target as HTMLSelectElement).value;
                                      const nextIsFlat = isFlatType(nextType);
                                      let didUnitChange = isFlat !== nextIsFlat;
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        customSubStats: (prev?.customSubStats ?? []).map((it, i) => {
                                          if (i !== si) return it;
                                          didUnitChange = isFlatType(it.type) !== nextIsFlat;
                                          return {
                                            ...it,
                                            type: nextType,
                                            value: didUnitChange ? 0 : it.value,
                                          };
                                        }),
                                      }));
                                      if (didUnitChange) {
                                        setUnitResetHintKey(rowHintKey);
                                      } else if (unitResetHintKey === rowHintKey) {
                                        setUnitResetHintKey(null);
                                      }
                                    }}
                                  >
                                    {eqCatalog.customStats.map((opt) => (
                                      <option key={opt.type} value={opt.type}>
                                        {locale === 'zh' ? opt.labelZh : opt.labelEn}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    class="csim-equip-val-input"
                                    data-testid={`custom-stat-val-${member.characterId}-${si}`}
                                    step={isFlat ? '1' : '0.1'}
                                    value={uiVal}
                                    onInput={(e) => {
                                      const rawStr = (e.target as HTMLInputElement).value.trim();
                                      if (rawStr === '' || rawStr === '-') return;
                                      const num = Number(rawStr);
                                      if (!Number.isFinite(num)) return;
                                      if (unitResetHintKey === rowHintKey) {
                                        setUnitResetHintKey(null);
                                      }
                                      updateMemberEquipment(idx, (prev) => ({
                                        ...prev,
                                        customSubStats: (prev?.customSubStats ?? []).map((it, i) => {
                                          if (i !== si) return it;
                                          const rawVal = isFlatType(it.type) ? num : Math.round(num * 100);
                                          return { ...it, value: rawVal };
                                        }),
                                      }));
                                    }}
                                  />
                                  <button
                                    type="button"
                                    class="csim-btn csim-btn--ghost csim-btn--xs"
                                    aria-label={s.cmdDeleteBtn}
                                    onClick={() => {
                                      updateMemberEquipment(idx, (prev) => {
                                        const nextStats = (prev?.customSubStats ?? []).filter(
                                          (_, i) => i !== si,
                                        );
                                        const merged: CharacterEquipmentLoadout = {
                                          ...(prev?.main ? { main: prev.main } : {}),
                                          ...(prev?.subs?.length ? { subs: prev.subs } : {}),
                                          ...(nextStats.length > 0
                                            ? { customSubStats: nextStats }
                                            : {}),
                                        };
                                        return merged.main || merged.subs || merged.customSubStats
                                          ? merged
                                          : undefined;
                                      });
                                    }}
                                  >
                                    ×
                                  </button>
                                </div>
                                {unitResetHintKey === rowHintKey && (
                                  <span
                                    class="csim-subtext csim-highlight"
                                    data-testid={`custom-stat-unit-hint-${member.characterId}-${si}`}
                                  >
                                    {s.customStatUnitResetHint}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Computed Panel Readout + Advanced Combat Stats */}
                  {panel && (
                    <div class="csim-stack csim-stack--tight">
                      <div class="csim-panel-readout">
                        <span>ATK <b>{panel.atkDisplay}</b> <small>({panel.atkRaw.toFixed(4)})</small></span>
                        <span>HP <b>{panel.maxHpDisplay}</b></span>
                        <span>DEF <b>{panel.defDisplay}</b></span>
                        <span>CR <b>{(panel.critChanceBp / 100).toFixed(1)}%</b></span>
                        <span>CD <b>{(panel.critDamageBp / 100).toFixed(1)}%</b></span>
                      </div>
                      <details class="csim-panel-more" data-testid={`panel-more-${member.characterId}`}>
                        <summary class="csim-equip-sublabel">{s.panelStatsMoreHeading}</summary>
                        <div class="csim-panel-readout csim-panel-more__grid">
                          <span>
                            {locale === 'zh' ? '全伤' : 'All DMG'}{' '}
                            <b>{((panel.allDmgBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          {panel.elemName && (
                            <span>
                              {elemNameLabel(panel.elemName)}{locale === 'zh' ? '伤' : ' DMG'}{' '}
                              <b>{((panel.elemDmgBp ?? 0) / 100).toFixed(1)}%</b>
                            </span>
                          )}
                          <span>
                            {locale === 'zh' ? '加深' : 'Deepen'}{' '}
                            <b>{((panel.deepenBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '终伤' : 'Final'}{' '}
                            <b>{((panel.finalDmgBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '无视防御' : 'Ign DEF'}{' '}
                            <b>{((panel.ignoreDefBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '破势' : 'NonBreak'}{' '}
                            <b>{((panel.nonBreakBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '破韧系数' : 'Break Coeff'}{' '}
                            <b>{((panel.breakCoeffBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '击破增势' : 'Break Exploit'}{' '}
                            <b>{Math.trunc(panel.pursueBreakDef ?? 100)}</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '谐振穿透' : 'Res PEN'}{' '}
                            <b>{((panel.resPenBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '绝技增伤' : 'Ult DMG'}{' '}
                            <b>{((panel.ultDmgBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '谐振暴击/暴伤' : 'Res Crit'}{' '}
                            <b>
                              {((panel.resCritRateBp ?? 0) / 100).toFixed(1)}%/
                              {((panel.resCritAmpBp ?? 0) / 100).toFixed(1)}%
                            </b>
                          </span>
                          <span>
                            {locale === 'zh' ? '谐振效率' : 'Res Eff'}{' '}
                            <b>{((panel.resEffBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '永液吸收' : 'Liquid'}{' '}
                            <b>{((panel.liquidAbsorbBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                          <span>
                            {locale === 'zh' ? '治疗加成' : 'Heal Out'}{' '}
                            <b>{((panel.healOutBp ?? 0) / 100).toFixed(1)}%</b>
                          </span>
                        </div>
                      </details>
                    </div>
                  )}

                  {/* Track B: Manual Panel Override (B04: split clear manual overrides vs remove preset extras) */}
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
                              onClick={() =>
                                updateRosterMember(idx, (m) => ({
                                  ...m,
                                  panelOverrides: undefined,
                                }))
                              }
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
                                updateRosterMember(idx, (m) => ({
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
                      <p
                        class="csim-subtext csim-highlight"
                        data-testid={`preset-mods-retained-${member.characterId}`}
                      >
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
                          onChange={(e) => setPanelOverrideField(idx, 'ATK', (e.target as HTMLInputElement).value)}
                        />
                      </label>
                      <label class="csim-field">
                        <span>{s.attrMaxHp}</span>
                        <input
                          type="number"
                          step="1"
                          placeholder={panel ? String(panel.maxHpDisplay) : ''}
                          value={member.panelOverrides?.MAXHP ?? ''}
                          onChange={(e) => setPanelOverrideField(idx, 'MAXHP', (e.target as HTMLInputElement).value)}
                        />
                      </label>
                      <label class="csim-field">
                        <span>{s.attrDef}</span>
                        <input
                          type="number"
                          step="1"
                          placeholder={panel ? String(panel.defDisplay) : ''}
                          value={member.panelOverrides?.DEF ?? ''}
                          onChange={(e) => setPanelOverrideField(idx, 'DEF', (e.target as HTMLInputElement).value)}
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
                            if (!raw) {
                              setPanelOverrideField(idx, 'ATK_CriticalChance', '');
                            } else {
                              const num = Number(raw);
                              if (Number.isFinite(num)) {
                                setPanelOverrideField(idx, 'ATK_CriticalChance', String(Math.round(num * 100)));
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
                            if (!raw) {
                              setPanelOverrideField(idx, 'ATK_CriticalDamage', '');
                            } else {
                              const num = Number(raw);
                              if (Number.isFinite(num)) {
                                setPanelOverrideField(idx, 'ATK_CriticalDamage', String(Math.round(num * 100)));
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
                              updateRosterMember(idx, (m) => ({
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
                              updateRosterMember(idx, (m) => ({
                                ...m,
                                initialPermanentLiquid: next,
                              }));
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
                                updateRosterMember(idx, (m) => ({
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
                                updateRosterMember(idx, (m) => ({
                                  ...m,
                                  initialReactorEnergy: next,
                                }));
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
                </div>
              );
            })}

            {/* Optional Plugin: Liquid Silver Reactor Catalysts (Default OFF, Collapsible) */}
            {catalog.reactor.catalysts.length > 0 && (() => {
              const reactorCfg = sc.reactor;
              const isEnabled = Boolean(reactorCfg?.enabled);
              const byChar = reactorCfg?.equippedByCharacter ?? {};
              const catById = new Map(catalog.reactor.catalysts.map((c) => [c.id, c]));
              const partyEquippedIds = new Set<number>();
              for (const m of sc.roster) {
                for (const cid of byChar[m.characterId] ?? []) partyEquippedIds.add(cid);
              }
              const maxPerChar = catalog.reactor.maxPerCharacter;
              const totalEquipped = Array.from(partyEquippedIds).length;

              const setCharCatalysts = (charId: string, nextIds: readonly number[]) => {
                store.updateScenario((prev) => {
                  const prevByChar = { ...(prev.reactor?.equippedByCharacter ?? {}) };
                  if (nextIds.length > 0) prevByChar[charId] = [...nextIds];
                  else delete prevByChar[charId];
                  return {
                    ...prev,
                    reactor: {
                      enabled: prev.reactor?.enabled ?? true,
                      equippedByCharacter: prevByChar,
                    },
                  };
                });
              };

              return (
                <details
                  class="csim-subcard csim-reactor-box"
                  open={isEnabled}
                  data-testid="reactor-plugin-panel"
                >
                  <summary class="csim-reactor-summary">
                    <span class="csim-section-label">{s.reactorHeading}</span>
                    {isEnabled && (
                      <span class="csim-badge csim-badge--ok">
                        ON · {totalEquipped}
                      </span>
                    )}
                  </summary>

                  <div class="csim-stack csim-stack--tight">
                    <label class="csim-checkbox">
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        data-testid="reactor-enable-checkbox"
                        onChange={(e) => {
                          const checked = (e.target as HTMLInputElement).checked;
                          store.updateScenario((prev) => ({
                            ...prev,
                            reactor: checked
                              ? {
                                  enabled: true,
                                  equippedByCharacter: prev.reactor?.equippedByCharacter ?? {},
                                }
                              : prev.reactor?.equippedByCharacter &&
                                  Object.keys(prev.reactor.equippedByCharacter).length > 0
                                ? {
                                    enabled: false,
                                    equippedByCharacter: prev.reactor.equippedByCharacter,
                                  }
                                : undefined,
                          }));
                        }}
                      />
                      <span>{s.reactorEnableToggle}</span>
                    </label>

                    {!isEnabled ? (
                      <p class="csim-equip-desc">{s.reactorDisabledHint}</p>
                    ) : (
                      <>
                        {/* Party Synergy Status Pills */}
                        <div class="csim-synergy-strip">
                          {catalog.reactor.synergyGroups.map((sg) => {
                            const matched = sg.catalystIds.filter((id) => partyEquippedIds.has(id));
                            const active = partyEquippedIds.has(sg.coreId) && matched.length >= 2;
                            return (
                              <span
                                key={sg.key}
                                class={`csim-synergy-pill ${active ? 'is-active' : ''}`}
                                title={`${sg.names[locale]} (${matched.length}/${sg.catalystIds.length})`}
                              >
                                {sg.names[locale]} {matched.length}/{sg.catalystIds.length}
                                {active ? ` · ${s.reactorSynergyActive}` : ''}
                              </span>
                            );
                          })}
                        </div>

                        {sc.roster.map((member) => {
                          const cEntry = charById.get(member.characterId);
                          const equipped = byChar[member.characterId] ?? [];
                          const eqSet = new Set(equipped);
                          return (
                            <div
                              key={member.characterId}
                              class="csim-stack csim-stack--tight csim-reactor-char"
                            >
                              <div class="csim-row-between">
                                <strong class="csim-equip-sublabel">
                                  {cEntry?.names[locale] ?? `#${member.characterId}`}
                                </strong>
                                <span class="csim-muted csim-mono">
                                  {s.reactorSlotLimitFmt
                                    .replace('{n}', String(equipped.length))
                                    .replace('{max}', String(maxPerChar))}
                                </span>
                              </div>
                              {equipped.length > 0 && (
                                <div class="csim-reactor-pills">
                                  {equipped.map((catId) => {
                                    const cat = catById.get(catId);
                                    return (
                                      <span
                                        key={catId}
                                        class="csim-reactor-pill"
                                        title={
                                          cat
                                            ? locale === 'zh'
                                              ? cat.descZh
                                              : cat.descEn
                                            : String(catId)
                                        }
                                      >
                                        <span>
                                          {cat ? `${Math.min(5, cat.rarity)}★ ${cat.names[locale]}` : `#${catId}`}
                                        </span>
                                        <button
                                          type="button"
                                          class="csim-btn csim-btn--ghost csim-btn--xs"
                                          aria-label={s.cmdDeleteBtn}
                                          onClick={() =>
                                            setCharCatalysts(
                                              member.characterId,
                                              equipped.filter((x) => x !== catId),
                                            )
                                          }
                                        >
                                          ×
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              {equipped.length < maxPerChar && (
                                <select
                                  class="csim-reactor-select"
                                  value=""
                                  onChange={(e) => {
                                    const raw = (e.target as HTMLSelectElement).value;
                                    if (!raw) return;
                                    const catId = Number(raw);
                                    if (!eqSet.has(catId)) {
                                      setCharCatalysts(member.characterId, [...equipped, catId]);
                                    }
                                    (e.target as HTMLSelectElement).value = '';
                                  }}
                                >
                                  <option value="">{s.reactorAddCatalyst}</option>
                                  {catalog.reactor.catalysts
                                    .filter((c) => !eqSet.has(c.id))
                                    .map((cat) => (
                                      <option key={cat.id} value={cat.id}>
                                        {Math.min(5, cat.rarity)}★ {cat.names[locale]}
                                        {cat.synergyGroup ? ` [${cat.synergyGroup}]` : ''}
                                      </option>
                                    ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </details>
              );
            })()}
          </div>
        )}

        {tab === 'enemy' && (
          <div class="csim-stack">
            <div class="csim-row-between">
              <h3 class="csim-section-label">{s.enemyHeading}</h3>
              {enemyEntry?.isCustomDummy && (
                <span class="csim-badge csim-badge--brass">{s.enemyCustomDummyBadge}</span>
              )}
            </div>

            {/* Target Pool Selector (12 Real Bosses/Elites + Custom Dummy) */}
            <label class="csim-field">
              <span>{s.enemySelectLabel}</span>
              <select
                value={sc.enemy.enemyId}
                data-testid="enemy-target-select"
                onChange={(e) => {
                  const nextId = (e.target as HTMLSelectElement).value;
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
                    enemyScript: (prev.enemyScript ?? []).filter((em) =>
                      validMoveSet.has(em.skillTagId),
                    ),
                  }));
                }}
              >
                {catalog.enemies.map((en) => {
                  const prefix = en.isCustomDummy
                    ? '[Dummy] '
                    : en.isBoss
                      ? '[Boss] '
                      : `[${en.monsterType}] `;
                  return (
                    <option key={en.enemyId} value={en.enemyId}>
                      {prefix}
                      {en.names[locale]} ({en.enemyId})
                    </option>
                  );
                })}
              </select>
            </label>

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
                  placeholder={enemyEntry?.isCustomDummy ? '0' : 'auto'}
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
                  placeholder="auto"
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
                  placeholder="auto"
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

            {/* B05: Enemy Stat Mode (Dummy vs Data Level Growth) + Effective Stats & Source Chips */}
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

            {(() => {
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
              if (sc.enemy.maxHp !== undefined) activeOverrideLabels.push(s.enemyMaxHpLabel.split('（')[0]!);
              if (sc.enemy.atkOverride !== undefined) activeOverrideLabels.push(s.enemyAtkLabel);
              if (sc.enemy.defenseOverride !== undefined) activeOverrideLabels.push(s.enemyDefLabel);
              if (sc.enemy.elementResOverride !== undefined) activeOverrideLabels.push(s.enemyResLabel);
              if (sc.enemy.resonanceResOverride !== undefined) activeOverrideLabels.push(s.enemyResonanceResLabel);
              if (sc.enemy.abnormalThreshold !== undefined) activeOverrideLabels.push(s.enemyAbnThresholdLabel);
              if (sc.enemy.maxStunOverride !== undefined) activeOverrideLabels.push(s.enemyMaxStunLabel);
              if (sc.enemy.normalDmgRedOverride !== undefined) activeOverrideLabels.push(s.enemyNormalDmgRedLabel);

              return (
                <>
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
                          HP <b>{Math.round(eff.maxHp).toLocaleString()}</b>{' '}
                          <em class={`csim-src-chip is-${eff.maxHpSource}`}>{srcLabel(eff.maxHpSource)}</em>
                        </span>
                        <span>
                          ATK <b>{eff.atk.toFixed(2).replace(/\.00$/, '')}</b>{' '}
                          <em class={`csim-src-chip is-${eff.atkSource}`}>{srcLabel(eff.atkSource)}</em>
                        </span>
                        <span>
                          DEF <b>{eff.defense.toFixed(1).replace(/\.0$/, '')}</b>{' '}
                          <em class={`csim-src-chip is-${eff.defenseSource}`}>{srcLabel(eff.defenseSource)}</em>
                        </span>
                        <span>
                          {locale === 'zh' ? '谐振抗' : 'Res RES'}{' '}
                          <b>{(eff.resonanceRes * 100).toFixed(0)}%</b>{' '}
                          <em class={`csim-src-chip is-${eff.resonanceResSource}`}>
                            {srcLabel(eff.resonanceResSource)}
                          </em>
                        </span>
                        <span>
                          {locale === 'zh' ? '谐振阈值' : 'Res Thr'}{' '}
                          <b>{eff.abnormalThreshold}</b>{' '}
                          <em class={`csim-src-chip is-${eff.abnormalThresholdSource}`}>
                            {srcLabel(eff.abnormalThresholdSource)}
                          </em>
                        </span>
                        <span>
                          {locale === 'zh' ? '破韧上限' : 'MaxStun'}{' '}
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
                          {s.enemyFallbackNoteFmt.replace(
                            '{fields}',
                            Object.keys(eff.fallbackReasons).join(', '),
                          )}
                        </p>
                      )}
                      <div
                        class="csim-res-blended-chips csim-enemy-res-strip"
                        data-testid="enemy-effective-res-strip"
                      >
                        {Object.entries(eff.elementResistances).map(([el, info]) => (
                          <span key={el} class="csim-mono">
                            {elemNameLabel(el)} <b>{(info.value * 100).toFixed(0)}%</b> (
                            {srcLabel(info.source)}
                            {info.source === 'override'
                              ? ` · ${locale === 'zh' ? '资料' : 'Data'} ${(info.shardDefault * 100).toFixed(0)}%`
                              : ''}
                            )
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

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

            {/* Multiplayer Mixed Resonance & R05 Overflow Attribution Switch */}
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

            {/* Multi-Target Slots (1..4 Targets, M3b) */}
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
                              label: `Target ${nextSlotNum}`,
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
                        {locale === 'zh' ? mv.labels.zh : mv.labels.en}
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
                      title={mvOpt ? (locale === 'zh' ? mvOpt.labels.zh : mvOpt.labels.en) : String(em.skillTagId)}
                    >
                      {em.skillTagId}
                      {mvOpt?.canClash ? ' [Clash]' : ''}
                      {mvOpt?.hasVulnerableWindow ? ' [Poise]' : ''}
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
        )}

        {tab === 'dsl' && (
          <div class="csim-stack csim-dsl-editor" data-testid="dsl-editor-panel">
            <div class="csim-row-between">
              <h3 class="csim-section-label">{s.dslHeading}</h3>
              <div class="csim-row-gap">
                <button
                  type="button"
                  class="csim-btn csim-btn--xs"
                  onClick={() => {
                    const formatted = scenarioToDsl(sc, dslCatalog);
                    setDslText(formatted);
                    setDslDiagnostics([]);
                  }}
                >
                  {s.dslFormatBtn}
                </button>
                <button
                  type="button"
                  class="csim-btn csim-btn--brass csim-btn--xs"
                  onClick={() => {
                    void navigator.clipboard?.writeText?.(dslText);
                    setDslCopied(true);
                    window.setTimeout(() => setDslCopied(false), 1800);
                  }}
                >
                  {dslCopied ? s.dslCopied : s.dslCopyBtn}
                </button>
              </div>
            </div>

            <p class="csim-equip-desc">{s.dslHint}</p>

            <div class="csim-row-between">
              <span
                class={`csim-badge ${dslDiagnostics.length === 0 ? 'csim-badge--ok' : 'csim-badge--warn'}`}
                data-testid="dsl-status-badge"
              >
                {dslDiagnostics.length === 0
                  ? s.dslStatusOk
                  : s.dslStatusErrFmt.replace('{n}', String(dslDiagnostics.length))}
              </span>
            </div>

            <textarea
              class="csim-dsl-textarea csim-mono"
              rows={16}
              spellcheck={false}
              value={dslText}
              data-testid="dsl-textarea"
              onInput={(e) => {
                const nextText = (e.target as HTMLTextAreaElement).value;
                setDslText(nextText);
                const parsed = parseDslToScenario(nextText, sc, dslCatalog);
                setDslDiagnostics(parsed.diagnostics);
                if (parsed.ok) {
                  dslEditedScenarioRef.current = parsed.scenario;
                  store.updateScenario(() => parsed.scenario);
                }
              }}
            />

            {dslDiagnostics.length > 0 && (
              <ul class="csim-dsl-diag" data-testid="dsl-diagnostics">
                {dslDiagnostics.map((d, i) => (
                  <li key={`${d.line}-${d.code}-${i}`} class="csim-mono">
                    <strong>{s.dslLinePrefix.replace('{line}', String(d.line))}</strong>{' '}
                    <span>[{d.code}]</span> {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'commands' && (
          <div class="csim-stack">
            <div class="csim-row-between">
              <h3 class="csim-section-label">{s.commandsHeading}</h3>
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                onClick={addCommand}
                data-testid="add-command-btn"
              >
                {s.addCommandBtn}
              </button>
            </div>

            {sc.roster.length > 1 && (
              <div class="csim-row-between">
                <label class="csim-field csim-field--grow">
                  <select
                    aria-label={s.cmdFilterAllChars}
                    value={
                      cmdFilterCharId === 'all' ||
                      sc.roster.some((m) => m.characterId === cmdFilterCharId)
                        ? cmdFilterCharId
                        : 'all'
                    }
                    onChange={(e) => setCmdFilterCharId((e.target as HTMLSelectElement).value)}
                  >
                    <option value="all">{s.cmdFilterAllChars}</option>
                    {sc.roster.map((m) => (
                      <option key={m.characterId} value={m.characterId}>
                        {charById.get(m.characterId)?.names[locale] ?? m.characterId} (
                        {sc.commands.filter((c) => c.characterId === m.characterId).length})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div class="csim-cmd-list">
              {sc.commands.map((cmd, idx) => {
                if (
                  cmdFilterCharId !== 'all' &&
                  sc.roster.some((m) => m.characterId === cmdFilterCharId) &&
                  cmd.characterId !== cmdFilterCharId
                ) {
                  return null;
                }
                const outcome = res?.commandOutcomes[cmd.id];
                const cmdIssues = store.validationIssues.value.filter(
                  (iss) =>
                    iss.path?.startsWith(`scenario.commands[${idx}]`) ||
                    iss.path?.startsWith(`scenario.commands.${cmd.id}`),
                );
                const isSelected = selCmdId === cmd.id;
                const cEntry = charById.get(cmd.characterId);
                const statusClass =
                  cmdIssues.length > 0
                    ? 'is-err'
                    : outcome?.status === 'accepted'
                      ? 'is-ok'
                      : outcome?.status === 'rejected' || outcome?.status === 'skipped_parent_failed'
                        ? 'is-err'
                        : 'is-muted';

                const priorCommands = sc.commands.slice(0, idx);

                const fmtCtx: FormatterContext = {
                  locale,
                  strings: s,
                  catalog,
                  scenario: sc,
                  timeline: res?.timeline ?? null,
                };
                const rejGuidance =
                  outcome?.status === 'rejected'
                    ? buildRejectionGuidance(
                        {
                          actorId: cmd.characterId,
                          commandId: cmd.id,
                          skillId: cmd.skillId,
                          reasonCode: outcome.reasonCode ?? undefined,
                          actorLocalFrame:
                            cmd.anchor.type === 'relative'
                              ? cmd.anchor.localFrame
                              : outcome.actorLocalFrame,
                        },
                        fmtCtx,
                      )
                    : null;

                return (
                  <div
                    key={cmd.id}
                    class={`csim-cmd-item ${isSelected ? 'is-selected' : ''} ${statusClass}`}
                    onClick={() => {
                      store.selectedCommandId.value = cmd.id;
                    }}
                    data-testid={`cmd-card-${cmd.id}`}
                  >
                    <div class="csim-cmd-item__head">
                      <span class="csim-mono csim-cmd-id">#{idx + 1} {cmd.id}</span>
                      <div class="csim-cmd-head-tools">
                        <span class={`csim-status-pill ${statusClass}`}>
                          {cmdIssues.length > 0
                            ? (locale === 'zh' ? '参数有误' : 'Invalid')
                            : outcome?.status === 'accepted'
                              ? `${s.cmdStatusAccepted} @ ${outcome.worldMs}ms`
                              : outcome?.status === 'rejected'
                                ? s.cmdStatusRejected
                                : outcome?.status === 'skipped_parent_failed'
                                  ? s.cmdStatusSkipped
                                  : s.cmdStatusUnreached}
                        </span>
                      </div>
                    </div>
                    {rejGuidance && (
                      <div
                        class="csim-callout csim-callout--warn csim-cmd-rej-hint"
                        data-testid={`cmd-reject-guidance-${cmd.id}`}
                      >
                        <span>{rejGuidance.summary}</span>
                        {rejGuidance.suggestedLocalFrame !== null && cmd.anchor.type === 'relative' && (
                          <button
                            type="button"
                            class="csim-btn csim-btn--brass csim-btn--xs"
                            data-testid={`cmd-jump-legal-frame-${cmd.id}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              const nextF = rejGuidance.suggestedLocalFrame!;
                              updateCommand(cmd.id, (c) =>
                                c.anchor.type === 'relative'
                                  ? { ...c, anchor: { ...c.anchor, localFrame: nextF } }
                                  : c,
                              );
                            }}
                          >
                            {s.detailJumpToLegalFrameFmt.replace(
                              '{frame}',
                              String(rejGuidance.suggestedLocalFrame),
                            )}
                          </button>
                        )}
                      </div>
                    )}
                    {cmdIssues.length > 0 && (
                      <div class="csim-callout csim-callout--err" data-testid={`cmd-error-${cmd.id}`}>
                        {cmdIssues.map((iss, j) => (
                          <div key={`${iss.code}-${j}`}>
                            {formatValidationIssueHuman(iss, fmtCtx)}
                          </div>
                        ))}
                      </div>
                    )}

                    <div class="csim-field-grid csim-field-grid--2">
                      <label class="csim-field">
                        <span>{s.cmdCharacterLabel}</span>
                        <select
                          value={cmd.characterId}
                          data-testid={`cmd-char-select-${cmd.id}`}
                          onChange={(e) => {
                            const nextCid = (e.target as HTMLSelectElement).value;
                            const nextSkillOpt = charById.get(nextCid)?.skills[0];
                            const nextSkill = nextSkillOpt?.skillId ?? cmd.skillId;
                            updateCommand(cmd.id, (c) => ({
                              ...c,
                              characterId: nextCid,
                              skillId: nextSkill,
                              trigger: nextSkillOpt?.defaultTrigger ?? 'Pressed',
                            }));
                          }}
                        >
                          {sc.roster.map((m) => (
                            <option key={m.characterId} value={m.characterId}>
                              {charById.get(m.characterId)?.names[locale] ?? m.characterId}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label class="csim-field">
                        <span>{s.cmdSkillLabel}</span>
                        <select
                          value={cmd.skillId}
                          onChange={(e) => {
                            const sid = (e.target as HTMLSelectElement).value;
                            const opt = cEntry?.skills.find((x) => x.skillId === sid);
                            updateCommand(cmd.id, (c) => ({
                              ...c,
                              skillId: sid,
                              trigger: opt?.defaultTrigger ?? 'Pressed',
                            }));
                          }}
                        >
                          {(cEntry?.skills ?? []).map((sk) => (
                            <option key={sk.skillId} value={sk.skillId}>
                              {locale === 'zh' ? sk.labels.zh : sk.labels.en}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* Dual-Anchor Control */}
                    <div class="csim-field-grid csim-field-grid--2">
                      <label class="csim-field">
                        <span>{s.cmdAnchorModeLabel}</span>
                        <select
                          value={cmd.anchor.type}
                          onChange={(e) => {
                            const mode = (e.target as HTMLSelectElement).value;
                            if (mode === 'relative' && priorCommands.length > 0) {
                              updateCommand(cmd.id, (c) => ({
                                ...c,
                                anchor: {
                                  type: 'relative',
                                  afterCmdId: priorCommands[priorCommands.length - 1]!.id,
                                  localFrame: 22,
                                },
                              }));
                            } else {
                              updateCommand(cmd.id, (c) => ({
                                ...c,
                                anchor: {
                                  type: 'world',
                                  timeMs: Math.round(outcome?.worldMs ?? 0),
                                },
                              }));
                            }
                          }}
                        >
                          <option value="world">{s.cmdAnchorWorld}</option>
                          <option value="relative" disabled={priorCommands.length === 0}>
                            {s.cmdAnchorRelative}
                          </option>
                        </select>
                      </label>

                      {cmd.anchor.type === 'relative' ? (
                        <label class="csim-field">
                          <span>{s.cmdLocalFrameLabel}</span>
                          <input
                            type="number"
                            min={0}
                            max={600}
                            value={cmd.anchor.localFrame}
                            data-testid={`cmd-frame-input-${cmd.id}`}
                            onInput={(e) => {
                              const lf = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                              updateCommand(cmd.id, (c) =>
                                c.anchor.type === 'relative'
                                  ? { ...c, anchor: { ...c.anchor, localFrame: lf } }
                                  : c,
                              );
                            }}
                          />
                        </label>
                      ) : (
                        <label class="csim-field">
                          <span>{s.cmdWorldMsLabel}</span>
                          <input
                            type="number"
                            min={0}
                            max={sc.durationMs}
                            step={10}
                            value={cmd.anchor.timeMs}
                            onInput={(e) => {
                              const ms = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                              updateCommand(cmd.id, (c) => ({
                                ...c,
                                anchor: { type: 'world', timeMs: ms },
                              }));
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {cmd.anchor.type === 'relative' && priorCommands.length > 0 && (
                      <label class="csim-field">
                        <span>{s.cmdParentLabel}</span>
                        <select
                          value={cmd.anchor.afterCmdId}
                          onChange={(e) => {
                            const parentId = (e.target as HTMLSelectElement).value;
                            updateCommand(cmd.id, (c) =>
                              c.anchor.type === 'relative'
                                ? { ...c, anchor: { ...c.anchor, afterCmdId: parentId } }
                                : c,
                            );
                          }}
                        >
                          {priorCommands.map((pc) => (
                            <option key={pc.id} value={pc.id}>
                              {pc.id} ({pc.skillId})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <div
                      class={
                        cmd.contactPolicy === CONTACT_POLICY.ExplicitFrame
                          ? 'csim-field-grid csim-field-grid--2'
                          : 'csim-stack csim-stack--tight'
                      }
                    >
                      <label class="csim-field">
                        <span>{s.cmdContactLabel}</span>
                        <select
                          value={cmd.contactPolicy}
                          onChange={(e) => {
                            const pol = (e.target as HTMLSelectElement).value as ScenarioCommand['contactPolicy'];
                            updateCommand(cmd.id, (c) => ({
                              ...c,
                              contactPolicy: pol,
                              contactFrame: pol === CONTACT_POLICY.ExplicitFrame ? (c.contactFrame ?? 12) : undefined,
                            }));
                          }}
                        >
                          <option value={CONTACT_POLICY.FirstValidFrame}>{s.contactFirstValid}</option>
                          <option value={CONTACT_POLICY.ExplicitFrame}>{s.contactExplicit}</option>
                          <option value={CONTACT_POLICY.SummonOnly}>{s.contactSummonOnly}</option>
                          <option value={CONTACT_POLICY.Whiff}>{s.contactWhiff}</option>
                        </select>
                      </label>
                      {cmd.contactPolicy === CONTACT_POLICY.ExplicitFrame && (
                        <label class="csim-field">
                          <span>{s.cmdContactFrameLabel}</span>
                          <input
                            type="number"
                            min={0}
                            max={300}
                            value={cmd.contactFrame ?? 12}
                            onInput={(e) => {
                              const cf = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                              updateCommand(cmd.id, (c) => ({ ...c, contactFrame: cf }));
                            }}
                          />
                        </label>
                      )}
                    </div>

                    <div class="csim-cmd-extra">
                      <label class="csim-field">
                        <span>{s.cmdCritHitsLabel}</span>
                        <input
                          type="text"
                          maxLength={4096}
                          value={cmd.critHits ?? ''}
                          placeholder="10-"
                          onChange={(e) => {
                            const critHits = e.currentTarget.value || undefined;
                            updateCommand(cmd.id, (c) => ({ ...c, critHits }));
                          }}
                        />
                      </label>
                      {(cmd.trigger === 'Hold' ||
                        cmd.skillId === '10092002' ||
                        cmd.skillId === '1014400102') && (
                        <label class="csim-field">
                          <span>{s.cmdHoldReleaseLabel}</span>
                          <input
                            type="number"
                            min={0}
                            value={cmd.holdDurationMs ?? ''}
                            onChange={(e) => {
                              const holdDurationMs =
                                e.currentTarget.value === ''
                                  ? undefined
                                  : Number(e.currentTarget.value);
                              updateCommand(cmd.id, (c) => ({ ...c, holdDurationMs }));
                            }}
                          />
                        </label>
                      )}
                    </div>

                    <div class="csim-cmd-footer">
                      <div class="csim-btn-group">
                        <button
                          type="button"
                          class="csim-btn csim-btn--ghost csim-btn--xs"
                          disabled={idx === 0}
                          title={s.cmdMoveUpBtn}
                          aria-label={s.cmdMoveUpBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCommand(cmd.id, -1);
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          class="csim-btn csim-btn--ghost csim-btn--xs"
                          disabled={idx === sc.commands.length - 1}
                          title={s.cmdMoveDownBtn}
                          aria-label={s.cmdMoveDownBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCommand(cmd.id, 1);
                          }}
                        >
                          ↓
                        </button>
                      </div>
                      <div class="csim-row-gap">
                        <button
                          type="button"
                          class="csim-btn csim-btn--ghost csim-btn--xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateCommand(cmd.id);
                          }}
                        >
                          {s.cmdDuplicateBtn}
                        </button>
                        <button
                          type="button"
                          class="csim-btn csim-btn--ghost csim-btn--xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCommand(cmd.id);
                          }}
                        >
                          {s.cmdDeleteBtn}
                        </button>
                      </div>
                    </div>

                    {/* Multi-Target Slot & Hit Policy (shown whenever >1 targets exist or policy is non-default) */}
                    {((sc.extraTargets?.length ?? 0) > 0 || cmd.targetPolicy) && (
                      <div class="csim-field-grid csim-field-grid--3">
                        <label class="csim-field">
                          <span>{s.cmdTargetSlotLabel}</span>
                          <select
                            value={cmd.targetId ?? ''}
                            onChange={(e) => {
                              const tid = (e.target as HTMLSelectElement).value;
                              updateCommand(cmd.id, (c) => ({
                                ...c,
                                targetId: tid || undefined,
                              }));
                            }}
                          >
                            <option value="">{s.targetSlotPrimary}</option>
                            {(sc.extraTargets ?? []).map((et, etIdx) => (
                              <option key={et.targetId} value={et.targetId}>
                                {s.targetSlotLabelFmt.replace('{n}', String(etIdx + 2))} ({et.targetId})
                              </option>
                            ))}
                          </select>
                        </label>
                        <label class="csim-field">
                          <span>{s.cmdTargetPolicyLabel}</span>
                          <select
                            value={cmd.targetPolicy ?? TARGET_POLICY.Single}
                            onChange={(e) => {
                              const pol = (e.target as HTMLSelectElement).value as TargetPolicy;
                              updateCommand(cmd.id, (c) => ({
                                ...c,
                                targetPolicy: pol === TARGET_POLICY.Single ? undefined : pol,
                                cleaveCount: pol === TARGET_POLICY.CleaveN ? (c.cleaveCount ?? 2) : undefined,
                              }));
                            }}
                          >
                            <option value={TARGET_POLICY.Single}>{s.policySingle}</option>
                            <option value={TARGET_POLICY.AoeAll}>{s.policyAoeAll}</option>
                            <option value={TARGET_POLICY.CleaveN}>{s.policyCleaveN}</option>
                          </select>
                        </label>
                        {cmd.targetPolicy === TARGET_POLICY.CleaveN && (
                          <label class="csim-field">
                            <span>{s.cmdCleaveCountLabel}</span>
                            <input
                              type="number"
                              min={1}
                              max={4}
                              value={cmd.cleaveCount ?? 2}
                              onInput={(e) => {
                                const cc = Math.max(
                                  1,
                                  Math.min(4, Number((e.target as HTMLInputElement).value) || 2),
                                );
                                updateCommand(cmd.id, (c) => ({ ...c, cleaveCount: cc }));
                              }}
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {outcome?.status === 'rejected' && outcome.reasonCode && (
                      <p class="csim-reject-note">
                        {s.reasons[outcome.reasonCode] ?? outcome.detail}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Dual-Character Switches */}
            {sc.roster.length > 1 && (
              <div class="csim-subcard">
                <div class="csim-row-between">
                  <span class="csim-section-label">{s.switchHeading}</span>
                  <button
                    type="button"
                    class="csim-btn csim-btn--sm"
                    onClick={() => {
                      const targetChar = sc.roster[1]!.characterId;
                      store.updateScenario((prev) => ({
                        ...prev,
                        switchCommands: [
                          ...(prev.switchCommands ?? []),
                          { timeMs: 500, toCharacterId: targetChar },
                        ],
                      }));
                    }}
                  >
                    {s.addSwitchBtn}
                  </button>
                </div>
                {(sc.switchCommands ?? []).map((sw, idx) => (
                  <div key={idx} class="csim-script-row">
                    <label class="csim-inline-field">
                      <span>{s.switchTimeLabel}</span>
                      <input
                        type="number"
                        min={0}
                        max={sc.durationMs}
                        step={10}
                        value={sw.timeMs}
                        onChange={(e) => {
                          const t = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                          store.updateScenario((prev) => ({
                            ...prev,
                            switchCommands: (prev.switchCommands ?? []).map((x, i) =>
                              i === idx ? { ...x, timeMs: t } : x,
                            ),
                          }));
                        }}
                      />
                    </label>
                    <select
                      value={sw.toCharacterId}
                      onChange={(e) => {
                        const cid = (e.target as HTMLSelectElement).value;
                        store.updateScenario((prev) => ({
                          ...prev,
                          switchCommands: (prev.switchCommands ?? []).map((x, i) =>
                            i === idx ? { ...x, toCharacterId: cid } : x,
                          ),
                        }));
                      }}
                    >
                      {sc.roster.map((m) => (
                        <option key={m.characterId} value={m.characterId}>
                          {charById.get(m.characterId)?.names[locale] ?? m.characterId}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      class="csim-btn csim-btn--ghost csim-btn--xs"
                      onClick={() =>
                        store.updateScenario((prev) => ({
                          ...prev,
                          switchCommands: (prev.switchCommands ?? []).filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
