/**
 * Silver Palace Combat Simulator — Commands & Switches Fine-Editor Drawer (B1)
 */

import { useState } from 'preact/hooks';
import {
  CONTACT_POLICY,
  TARGET_POLICY,
  type ScenarioCommand,
  type TargetPolicy,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  buildRejectionGuidance,
  formatSkillDisplayName,
  formatValidationIssueHuman,
  isZhLocale,
  resolveSkillIconPath,
  type FormatterContext,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { EntityIcon } from '../ui/EntityIcon';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function CommandInspectorDrawer({ store, catalog }: Props) {
  const [cmdFilterCharId, setCmdFilterCharId] = useState<string>('all');

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const selCmdId = store.selectedCommandId.value;

  if (!sc) return null;

  const isZh = isZhLocale(locale);
  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));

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

  const updateCommand = (cmdId: string, updater: (prev: ScenarioCommand) => ScenarioCommand) => {
    store.updateScenario((prev) => ({
      ...prev,
      commands: prev.commands.map((c) => (c.id === cmdId ? updater(c) : c)),
    }));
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

  return (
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
          const skIconPath = resolveSkillIconPath(cEntry, cmd.skillId);
          const skShortName = formatSkillDisplayName(cmd.characterId, cmd.skillId, catalog, locale);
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
                <span class="csim-actor-cell csim-cmd-id">
                  <EntityIcon
                    src={cEntry?.avatar}
                    size={22}
                    rarity={cEntry?.rarity}
                    fallbackText={cEntry?.names[locale] ?? cmd.characterId}
                  />
                  {skIconPath && (
                    <EntityIcon
                      src={skIconPath}
                      size={18}
                      fit="contain"
                      monoPlate
                      fallbackText={skShortName}
                    />
                  )}
                  <span class="csim-mono">#{idx + 1}</span>
                  <span class="csim-truncate">{skShortName || cmd.id}</span>
                </span>
                <div class="csim-cmd-head-tools">
                  <span class={`csim-status-pill ${statusClass}`}>
                    {cmdIssues.length > 0
                      ? s.cmdParamInvalidBadge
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
                    <div key={`${iss.code}-${j}`}>{formatValidationIssueHuman(iss, fmtCtx)}</div>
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
                        {isZh ? sk.labels.zh : sk.labels.en}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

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
                    {priorCommands.map((pc, pcIdx) => {
                      const pcChar = charById.get(pc.characterId)?.names[locale] ?? pc.characterId;
                      const pcSkill = formatSkillDisplayName(pc.characterId, pc.skillId, catalog, locale);
                      return (
                        <option key={pc.id} value={pc.id}>
                          #{pcIdx + 1} {pcChar} · {pcSkill || pc.skillId}
                        </option>
                      );
                    })}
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
                        contactFrame:
                          pol === CONTACT_POLICY.ExplicitFrame ? (c.contactFrame ?? 12) : undefined,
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
                {(['distanceCm', 'horizontalDistanceCm'] as const).map(key => (
                  <label key={key} class="csim-field">
                    <span>{key === 'distanceCm' ? s.cmdDistanceCmLabel : s.cmdHorizDistanceCmLabel}</span>
                    <input type="number" min={0} step="any" value={cmd[key] ?? ''}
                      onChange={e => {
                        const value = e.currentTarget.value === '' ? undefined : e.currentTarget.valueAsNumber;
                        updateCommand(cmd.id, c => ({ ...c, [key]: value }));
                      }} />
                  </label>
                ))}
                <label class="csim-field">
                  <span>{s.cmdPreDefuseLabel}</span>
                  <input type="checkbox" checked={!!cmd.preDefuse} onChange={e => {
                    const preDefuse = e.currentTarget.checked || undefined;
                    updateCommand(cmd.id, c => ({ ...c, preDefuse }));
                  }} />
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
                          e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value);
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
                      store.deleteCommands([cmd.id]);
                    }}
                  >
                    {s.cmdDeleteBtn}
                  </button>
                </div>
              </div>

              {((sc.extraTargets?.length ?? 0) > 0 || cmd.targetPolicy) && (
                <div class="csim-field-grid csim-field-grid--3">
                  <label class="csim-field">
                    <span>{s.cmdTargetSlotLabel}</span>
                    <select
                      value={cmd.targetId ?? ''}
                      onChange={(e) => {
                        const tid = (e.target as HTMLSelectElement).value;
                        updateCommand(cmd.id, (c) => ({ ...c, targetId: tid || undefined }));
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
                <p class="csim-reject-note">{s.reasons[outcome.reasonCode] ?? outcome.detail}</p>
              )}
            </div>
          );
        })}
      </div>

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
          {(sc.switchCommands ?? []).map((sw, idx) => {
            const swChar = charById.get(sw.toCharacterId);
            return (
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
                <span class="csim-actor-cell">
                  <EntityIcon
                    src={swChar?.avatar}
                    size={20}
                    rarity={swChar?.rarity}
                    fallbackText={swChar?.names[locale] ?? sw.toCharacterId}
                  />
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
                </span>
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
            );
          })}
        </div>
      )}
    </div>
  );
}
