/**
 * Silver Palace Combat Simulator — Unified Player-Facing Event & Diagnostic Formatters (B08 / B09)
 *
 * Single formatting entrypoint shared across the event ledger, detail inspector,
 * rejection guidance, surrounding context, simulation warnings, validation errors,
 * and A/B divergence summaries. Keeps internal task names, curve keys, and raw
 * VM debug strings out of player-facing views while preserving stable game IDs
 * for opt-in "Data Details" disclosures.
 */

import {
  SIM_EVENT_KIND,
  type CombatScenario,
  type CompactEventRow,
  type DamageLedgerEntry,
  type PanelSourceEntry,
  type ResourceLedgerEntry,
  type SimEvent,
  type TimelineVisualData,
  type TraceDiff,
  type ValidationIssue,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog, SimCharacterCatalogEntry } from '../../data/combatSimCatalog';
import type { CombatSimStrings } from '../../data/combatSimStrings';
import type { Locale } from '../../data/i18n';

export interface FormatterContext {
  readonly locale: Locale;
  readonly strings: CombatSimStrings;
  readonly catalog: CombatSimEntityCatalog;
  readonly scenario: CombatScenario | null;
  readonly timeline?: TimelineVisualData | null;
}

export function isZhLocale(locale: Locale): boolean {
  return locale === 'zh' || locale === 'zhtw';
}

export function pickBilingual(locale: Locale, zh: string, en: string): string {
  return isZhLocale(locale) ? zh : en;
}

export function formatActorDisplayName(
  actorId: string,
  catalog: CombatSimEntityCatalog,
  locale: Locale,
  scenario?: CombatScenario | null,
): string {
  if (!actorId) return '—';
  if (actorId.startsWith('enemy:')) {
    const eid = actorId.slice(6);
    const enemy = catalog.enemies.find((e) => e.enemyId === eid);
    return enemy?.names[locale] ?? enemy?.names.zh ?? (isZhLocale(locale) ? '主目标' : 'Primary Target');
  }
  const extraIdx = scenario?.extraTargets?.findIndex((t) => t.targetId === actorId) ?? -1;
  if (extraIdx >= 0) {
    const et = scenario!.extraTargets![extraIdx]!;
    return et.label?.trim() || (isZhLocale(locale) ? `副目标 ${extraIdx + 2}` : `Target ${extraIdx + 2}`);
  }
  const ch = catalog.characters.find((c) => c.characterId === actorId);
  return ch?.names[locale] ?? ch?.names.zh ?? actorId;
}

export function formatTargetDisplayName(
  targetId: string | undefined,
  catalog: CombatSimEntityCatalog,
  locale: Locale,
  scenario?: CombatScenario | null,
): string {
  if (!targetId) return isZhLocale(locale) ? '主目标' : 'Primary Target';
  if (targetId.startsWith('enemy:')) {
    return isZhLocale(locale) ? '主目标' : 'Primary Target';
  }
  const extraIdx = scenario?.extraTargets?.findIndex((t) => t.targetId === targetId) ?? -1;
  if (extraIdx >= 0) {
    const et = scenario!.extraTargets![extraIdx]!;
    const fallback = isZhLocale(locale) ? `副目标 ${extraIdx + 2}` : `Target ${extraIdx + 2}`;
    if (!et.label || /^Target\s*\d+$/i.test(et.label.trim())) {
      return fallback;
    }
    return et.label.trim();
  }
  const ch = catalog.characters.find((c) => c.characterId === targetId);
  if (ch) return ch.names[locale] ?? ch.names.zh;
  return targetId;
}

export function formatSkillDisplayName(
  actorId: string,
  skillId: string | undefined,
  catalog: CombatSimEntityCatalog,
  locale: Locale,
): string {
  if (!skillId) return '';
  if (skillId.startsWith('res:')) {
    const el = skillId.slice(4);
    return isZhLocale(locale) ? `${formatElementName(el, locale)}谐振` : `${formatElementName(el, locale)} Resonance`;
  }
  if (skillId.startsWith('buff:')) {
    const bid = skillId.slice(5);
    const lbl = catalog.buffLabels?.[bid];
    return lbl
      ? (isZhLocale(locale) ? `状态持续伤（${lbl.zh}）` : `DoT (${lbl.en})`)
      : isZhLocale(locale)
        ? '状态持续效果'
        : 'Buff Effect';
  }
  const ch = catalog.characters.find((c) => c.characterId === actorId);
  const sk = ch?.skills.find((x) => x.skillId === skillId);
  if (sk) {
    const raw = isZhLocale(locale) ? sk.labels.zh : sk.labels.en;
    return raw.replace(/\s*\(\d+\)\s*$/, '').trim();
  }
  if (actorId.startsWith('enemy:')) {
    const eid = actorId.slice(6);
    const en = catalog.enemies.find((e) => e.enemyId === eid);
    const mv = en?.moves.find((m) => String(m.skillTagId) === skillId);
    if (mv) {
      const raw = isZhLocale(locale) ? mv.labels.zh : mv.labels.en;
      return raw.replace(/\s*\(\d+.*?\)\s*$/, '').trim();
    }
    return isZhLocale(locale) ? '敌方招式' : 'Enemy Move';
  }
  return isZhLocale(locale) ? '招式动作' : 'Skill Action';
}

export function formatElementName(element: string | undefined, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (element) {
    case 'Fire':
      return zh ? '燃烧' : 'Ignis';
    case 'Ice':
      return zh ? '凝结' : 'Glacies';
    case 'Thunder':
      return zh ? '电激' : 'Fulmen';
    case 'Gravity':
      return zh ? '重力' : 'Gravitas';
    case 'Radiation':
      return zh ? '辐射' : 'Radiatio';
    case 'Silver':
      return zh ? '纯化' : 'Alba';
    case 'BlackIron':
      return zh ? '腐化' : 'Ferrugo';
    case 'Physical':
      return zh ? '物理' : 'Physical';
    default:
      return zh ? '无属性' : 'Neutral';
  }
}

export function formatSourceAttrLabel(sourceAttr: string | undefined, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (sourceAttr) {
    case 'Causer_ATK':
    case 'Owner_ATK':
      return zh ? '攻方攻击力' : 'Attacker ATK';
    case 'Causer_MAXHP':
    case 'Owner_MAXHP':
      return zh ? '攻方生命上限' : 'Attacker Max HP';
    case 'Causer_DEF':
    case 'Owner_DEF':
      return zh ? '攻方防御力' : 'Attacker DEF';
    case 'Target_MAXHP':
      return zh ? '目标生命上限' : 'Target Max HP';
    default:
      return zh ? '基础属性原值' : 'Source Stat (Raw)';
  }
}

export function formatAttackSourceLabel(
  source: DamageLedgerEntry['source'] | undefined,
  locale: Locale,
): string {
  const zh = isZhLocale(locale);
  switch (source) {
    case 'summon':
      return zh ? '召唤命中' : 'Summon Hit';
    case 'buff_dot':
      return zh ? '状态持续伤害' : 'Buff DoT';
    case 'bonus_30035':
      return zh ? '词缀追加攻击' : 'Bonus Affix Strike';
    case 'customizer':
      return zh ? '角色专属派生' : 'Special Mechanic Hit';
    case 'resonance_instant':
      return zh ? '谐振爆发' : 'Resonance Burst';
    case 'resonance_dot':
      return zh ? '谐振持续伤' : 'Resonance DoT';
    case 'direct':
    default:
      return zh ? '招式命中' : 'Direct Hit';
  }
}

export function formatEventKindLabel(kind: string, locale: Locale): string {
  const zh = isZhLocale(locale);
  const zhMap: Record<string, string> = {
    [SIM_EVENT_KIND.InputReleased]: '松开按键',
    [SIM_EVENT_KIND.CommandAccepted]: '指令受理',
    [SIM_EVENT_KIND.CommandRejected]: '指令拒绝',
    [SIM_EVENT_KIND.CommandSkippedParentFailed]: '连段跳过',
    [SIM_EVENT_KIND.MoveCancelAccepted]: '移动取消',
    [SIM_EVENT_KIND.CastStart]: '起手施放',
    [SIM_EVENT_KIND.StateEnter]: '进入阶段',
    [SIM_EVENT_KIND.StateTransition]: '阶段切换',
    [SIM_EVENT_KIND.CastExit]: '动作收尾',
    [SIM_EVENT_KIND.TaskStart]: '判定窗开启',
    [SIM_EVENT_KIND.TaskEnd]: '判定窗结束',
    [SIM_EVENT_KIND.HitContact]: '命中接触',
    [SIM_EVENT_KIND.DamageSettled]: '伤害结算',
    [SIM_EVENT_KIND.HitStopApplied]: '触发顿帧',
    [SIM_EVENT_KIND.CustomizerAttack]: '专属派生攻击',
    [SIM_EVENT_KIND.CustomizerEffect]: '专属机制生效',
    [SIM_EVENT_KIND.CooldownStart]: '进入冷却',
    [SIM_EVENT_KIND.ResourceConsumed]: '资源变化',
    [SIM_EVENT_KIND.BuffAcquired]: '获得状态',
    [SIM_EVENT_KIND.BuffExpired]: '状态到期',
    [SIM_EVENT_KIND.BuffRemoved]: '状态移除',
    [SIM_EVENT_KIND.BuffPausedBg]: '后台暂停计时',
    [SIM_EVENT_KIND.BuffResumedFg]: '前台恢复计时',
    [SIM_EVENT_KIND.BuffDotTick]: '状态持续结算',
    [SIM_EVENT_KIND.AffixTriggered]: '词缀触发',
    [SIM_EVENT_KIND.BonusAttackApplied]: '追加攻击',
    [SIM_EVENT_KIND.CharacterSwitch]: '切换前台角色',
    [SIM_EVENT_KIND.SwitchRejected]: '切人拦截',
    [SIM_EVENT_KIND.CoaxialTriggered]: '触发合轴',
    [SIM_EVENT_KIND.TeamShieldApplied]: '获得团队护盾',
    [SIM_EVENT_KIND.ShieldExpired]: '护盾结束',
    [SIM_EVENT_KIND.UltimateTimeStopStart]: '绝技时停开始',
    [SIM_EVENT_KIND.UltimateTimeStopEnd]: '绝技时停结束',
    [SIM_EVENT_KIND.EnemyCastStart]: '敌方起手',
    [SIM_EVENT_KIND.EnemyWarningStart]: '敌方攻击预警',
    [SIM_EVENT_KIND.EnemyWarningEnd]: '预警结束',
    [SIM_EVENT_KIND.EnemyHitContact]: '敌方攻击命中',
    [SIM_EVENT_KIND.EnemyCastEnd]: '敌方动作结束',
    [SIM_EVENT_KIND.EnemyWeakEnter]: '敌方破韧虚弱',
    [SIM_EVENT_KIND.EnemyWeakExtend]: '晕眩延长',
    [SIM_EVENT_KIND.EnemyWeakExit]: '敌方退出虚弱',
    [SIM_EVENT_KIND.EnemyStaggerNode]: '敌方等分硬直触发',
    [SIM_EVENT_KIND.EnemyPoiseWindow]: '敌方韧性破绽窗',
    [SIM_EVENT_KIND.TargetDied]: '目标已被击杀',
    [SIM_EVENT_KIND.SummonSpawn]: '生成召唤物',
    [SIM_EVENT_KIND.SummonTick]: '召唤物触发',
    [SIM_EVENT_KIND.SummonDespawn]: '召唤物消失',
    [SIM_EVENT_KIND.AbnormalFinalState]: '谐振满槽触发',
    [SIM_EVENT_KIND.ResonanceStrike]: '谐振伤害结算',
    [SIM_EVENT_KIND.AbnormalControlApplied]: '施加异常控制',
    [SIM_EVENT_KIND.PlayerDefenseReaction]: '防御反应',
    [SIM_EVENT_KIND.PlayerDamageTaken]: '角色承伤',
    [SIM_EVENT_KIND.GuardTriggered]: '达到安全上限',
  };
  const enMap: Record<string, string> = {
    [SIM_EVENT_KIND.InputReleased]: 'Input Released',
    [SIM_EVENT_KIND.CommandAccepted]: 'Command Accepted',
    [SIM_EVENT_KIND.CommandRejected]: 'Command Rejected',
    [SIM_EVENT_KIND.CommandSkippedParentFailed]: 'Combo Skipped',
    [SIM_EVENT_KIND.MoveCancelAccepted]: 'Move Cancel',
    [SIM_EVENT_KIND.CastStart]: 'Cast Start',
    [SIM_EVENT_KIND.StateEnter]: 'Enter Phase',
    [SIM_EVENT_KIND.StateTransition]: 'Phase Transition',
    [SIM_EVENT_KIND.CastExit]: 'Cast End',
    [SIM_EVENT_KIND.TaskStart]: 'Hit Window Open',
    [SIM_EVENT_KIND.TaskEnd]: 'Hit Window Close',
    [SIM_EVENT_KIND.HitContact]: 'Hit Contact',
    [SIM_EVENT_KIND.DamageSettled]: 'Damage Settled',
    [SIM_EVENT_KIND.HitStopApplied]: 'HitStop',
    [SIM_EVENT_KIND.CustomizerAttack]: 'Special Strike',
    [SIM_EVENT_KIND.CustomizerEffect]: 'Mechanic Trigger',
    [SIM_EVENT_KIND.CooldownStart]: 'Cooldown Start',
    [SIM_EVENT_KIND.ResourceConsumed]: 'Resource Update',
    [SIM_EVENT_KIND.BuffAcquired]: 'Buff Gained',
    [SIM_EVENT_KIND.BuffExpired]: 'Buff Expired',
    [SIM_EVENT_KIND.BuffRemoved]: 'Buff Removed',
    [SIM_EVENT_KIND.BuffPausedBg]: 'Paused Off-Field',
    [SIM_EVENT_KIND.BuffResumedFg]: 'Resumed On-Field',
    [SIM_EVENT_KIND.BuffDotTick]: 'Buff DoT Tick',
    [SIM_EVENT_KIND.AffixTriggered]: 'Passive/Affix Proc',
    [SIM_EVENT_KIND.BonusAttackApplied]: 'Bonus Strike',
    [SIM_EVENT_KIND.CharacterSwitch]: 'Character Switch',
    [SIM_EVENT_KIND.SwitchRejected]: 'Switch Blocked',
    [SIM_EVENT_KIND.CoaxialTriggered]: 'Coaxial Window',
    [SIM_EVENT_KIND.TeamShieldApplied]: 'Team Shield Gained',
    [SIM_EVENT_KIND.ShieldExpired]: 'Shield Ended',
    [SIM_EVENT_KIND.UltimateTimeStopStart]: 'Ult Time Stop Start',
    [SIM_EVENT_KIND.UltimateTimeStopEnd]: 'Ult Time Stop End',
    [SIM_EVENT_KIND.EnemyCastStart]: 'Enemy Cast Start',
    [SIM_EVENT_KIND.EnemyWarningStart]: 'Enemy Warning',
    [SIM_EVENT_KIND.EnemyWarningEnd]: 'Warning End',
    [SIM_EVENT_KIND.EnemyHitContact]: 'Enemy Hit',
    [SIM_EVENT_KIND.EnemyCastEnd]: 'Enemy Cast End',
    [SIM_EVENT_KIND.EnemyWeakEnter]: 'Enemy Broken (Weak)',
    [SIM_EVENT_KIND.EnemyWeakExtend]: 'Stun Extended',
    [SIM_EVENT_KIND.EnemyWeakExit]: 'Enemy Weak Ended',
    [SIM_EVENT_KIND.EnemyStaggerNode]: 'Enemy Stagger Node',
    [SIM_EVENT_KIND.EnemyPoiseWindow]: 'Enemy Poise Window',
    [SIM_EVENT_KIND.TargetDied]: 'Target Defeated',
    [SIM_EVENT_KIND.SummonSpawn]: 'Summon Spawned',
    [SIM_EVENT_KIND.SummonTick]: 'Summon Trigger',
    [SIM_EVENT_KIND.SummonDespawn]: 'Summon Ended',
    [SIM_EVENT_KIND.AbnormalFinalState]: 'Resonance Triggered',
    [SIM_EVENT_KIND.ResonanceStrike]: 'Resonance Hit',
    [SIM_EVENT_KIND.AbnormalControlApplied]: 'Control Applied',
    [SIM_EVENT_KIND.PlayerDefenseReaction]: 'Defense Reaction',
    [SIM_EVENT_KIND.PlayerDamageTaken]: 'Damage Taken',
    [SIM_EVENT_KIND.GuardTriggered]: 'Safety Guard',
  };
  return (zh ? zhMap[kind] : enMap[kind]) ?? kind;
}

export interface RejectionGuidance {
  readonly summary: string;
  readonly reasonLabel: string;
  readonly suggestedLocalFrame: number | null;
  readonly commandId: string | null;
}

/**
 * Computes human-readable rejection guidance and (ONLY when a legal cancel window
 * is actually known on the parent cast) the earliest legal local frame to jump to.
 */
export function buildRejectionGuidance(
  eventLike: {
    readonly actorId: string;
    readonly commandId?: string;
    readonly skillId?: string;
    readonly reasonCode?: string;
    readonly actorLocalFrame: number | null;
  },
  ctx: FormatterContext,
): RejectionGuidance {
  const zh = isZhLocale(ctx.locale);
  const actorName = formatActorDisplayName(eventLike.actorId, ctx.catalog, ctx.locale, ctx.scenario);
  const skillName = formatSkillDisplayName(eventLike.actorId, eventLike.skillId, ctx.catalog, ctx.locale);
  const code = eventLike.reasonCode ?? '';
  const reasonLabel = ctx.strings.reasons[code] ?? (zh ? '输入未满足当前施放条件' : 'Input blocked by active gate');

  const cmd = eventLike.commandId
    ? ctx.scenario?.commands.find((c) => c.id === eventLike.commandId)
    : undefined;

  const relAnchor = cmd?.anchor.type === 'relative' ? cmd.anchor : null;
  let suggestedLocalFrame: number | null = null;
  let currentLocalFrame: number | null = relAnchor ? relAnchor.localFrame : eventLike.actorLocalFrame;

  if (
    relAnchor &&
    (code === 'GATE_GROUP_LOCKED' || code === 'GATE_CANCEL_DENIED' || code === 'GATE_INOPERABLE') &&
    ctx.timeline
  ) {
    const parentCast = ctx.timeline.casts.find((c) => c.commandId === relAnchor.afterCmdId);
    if (parentCast && parentCast.status === 'accepted' && parentCast.cancelWindows.length > 0) {
      const fps = ctx.scenario?.fps || 60;
      const candidateFrames = parentCast.cancelWindows
        .map((w) =>
          typeof w.rangeStart === 'number' && Number.isFinite(w.rangeStart)
            ? w.rangeStart
            : Math.max(0, Math.round(((w.startMs - parentCast.startMs) * fps) / 1000)),
        )
        .filter((f) => Number.isFinite(f) && f > relAnchor.localFrame)
        .sort((a, b) => a - b);
      if (candidateFrames.length > 0) {
        suggestedLocalFrame = candidateFrames[0]!;
      }
    }
  }

  const actionLabel = skillName ? `${actorName} · ${skillName}` : actorName;
  if (suggestedLocalFrame !== null && currentLocalFrame !== null) {
    const summary = zh
      ? `${actionLabel}在 F${currentLocalFrame} 尚不能衔接，本例可从 F${suggestedLocalFrame} 输入`
      : `${actionLabel} cannot chain at F${currentLocalFrame}; legal cancel starts at F${suggestedLocalFrame}`;
    return { summary, reasonLabel, suggestedLocalFrame, commandId: cmd?.id ?? null };
  }

  const frameHint = currentLocalFrame !== null ? (zh ? `在 F${currentLocalFrame} ` : ` at F${currentLocalFrame} `) : ' ';
  const summary = zh
    ? `${actionLabel}${frameHint}未通过衔接检查（${reasonLabel}）`
    : `${actionLabel}${frameHint}blocked (${reasonLabel})`;
  return { summary, reasonLabel, suggestedLocalFrame: null, commandId: cmd?.id ?? null };
}

function formatSummonName(rawDetail: string | undefined, actorId: string, ctx: FormatterContext): string {
  const zh = isZhLocale(ctx.locale);
  const owner = formatActorDisplayName(actorId, ctx.catalog, ctx.locale, ctx.scenario);
  if (!rawDetail) return zh ? `${owner}召唤物` : `${owner} Summon`;
  const kindMatch = rawDetail.match(/\bkind=(flyer|trap)\b/i);
  const kindLabel = kindMatch
    ? kindMatch[1]!.toLowerCase() === 'trap'
      ? zh
        ? '陷阱'
        : 'Trap'
      : zh
        ? '投射物'
        : 'Projectile'
    : zh
      ? '召唤物'
      : 'Summon';
  return zh ? `${owner} · ${kindLabel}` : `${owner} ${kindLabel}`;
}

/**
 * Formats a compact event row or neighbor event into clean, player-readable text
 * (never exposing ANConfig*, atom=*, Fcurve_*, idle_cast_allowed, cancel_pair, or internal summon keys).
 */
export function formatEventOutcomeHuman(
  ev: Pick<
    CompactEventRow,
    'kind' | 'actorId' | 'commandId' | 'skillId' | 'attackId' | 'reasonCode' | 'detail'
  > & {
    readonly actorLocalFrame?: number | null;
    readonly popupDamage?: number;
    readonly isCrit?: boolean;
    readonly targetId?: string;
    readonly attackSource?: DamageLedgerEntry['source'];
  },
  ctx: FormatterContext,
): string {
  const zh = isZhLocale(ctx.locale);
  const detail = ev.detail ?? '';
  const hasMultipleTargets = (ctx.scenario?.extraTargets?.length ?? 0) > 0;

  if (ev.kind === SIM_EVENT_KIND.DamageSettled || ev.kind === SIM_EVENT_KIND.ResonanceStrike) {
    let popup = ev.popupDamage;
    if (popup === undefined) {
      const m = detail.match(/\bpopup=(\d+)/);
      if (m) popup = Number(m[1]);
    }
    const isHeal = /\beffHeal=/.test(detail);
    if (isHeal) {
      const effM = detail.match(/\beffHeal=([0-9.]+)/);
      const ovM = detail.match(/\boverheal=([0-9.]+)/);
      const eff = effM ? Math.round(Number(effM[1])) : 0;
      const ov = ovM ? Math.round(Number(ovM[1])) : 0;
      return zh
        ? `治疗 +${eff.toLocaleString()}${ov > 0 ? `（过量 ${ov.toLocaleString()}）` : ''}`
        : `Heal +${eff.toLocaleString()}${ov > 0 ? ` (Overheal ${ov.toLocaleString()})` : ''}`;
    }
    const crit = ev.isCrit ?? /\bcrit=true\b/.test(detail);
    const tgtId = ev.targetId ?? detail.match(/\btgt=([^\s]+)/)?.[1];
    const tgtPrefix =
      hasMultipleTargets && tgtId
        ? `${formatTargetDisplayName(tgtId, ctx.catalog, ctx.locale, ctx.scenario)} · `
        : '';
    const srcTag =
      ev.attackSource && ev.attackSource !== 'direct'
        ? `${formatAttackSourceLabel(ev.attackSource, ctx.locale)} · `
        : ev.kind === SIM_EVENT_KIND.ResonanceStrike
          ? `${formatAttackSourceLabel('resonance_instant', ctx.locale)} · `
          : '';
    const num = popup !== undefined ? popup.toLocaleString() : '0';
    return `${tgtPrefix}${srcTag}${num}${crit ? (zh ? ' 暴击' : ' CRIT') : ''}`;
  }

  if (ev.kind === SIM_EVENT_KIND.CommandRejected || ev.kind === SIM_EVENT_KIND.CommandSkippedParentFailed) {
    return buildRejectionGuidance(
      {
        actorId: ev.actorId,
        commandId: ev.commandId,
        skillId: ev.skillId,
        reasonCode: ev.reasonCode,
        actorLocalFrame: ev.actorLocalFrame ?? null,
      },
      ctx,
    ).summary;
  }

  if (ev.kind === SIM_EVENT_KIND.CommandAccepted) {
    const skillName = formatSkillDisplayName(ev.actorId, ev.skillId, ctx.catalog, ctx.locale);
    const isCancel = detail.includes('cancel_pair');
    return zh
      ? `${skillName || '招式'}${isCancel ? '（合法取消衔接）' : '（起手受理）'}`
      : `${skillName || 'Skill'}${isCancel ? ' (Legal Cancel)' : ' (Accepted)'}`;
  }

  if (ev.kind === SIM_EVENT_KIND.CastStart) {
    const skillName = formatSkillDisplayName(ev.actorId, ev.skillId, ctx.catalog, ctx.locale);
    return zh ? `开始施放 ${skillName || '招式'}` : `Cast ${skillName || 'Skill'}`;
  }

  if (ev.kind === SIM_EVENT_KIND.CastExit) {
    if (detail.startsWith('cancelled_by_switch:')) {
      const nextId = detail.slice('cancelled_by_switch:'.length);
      const nextName = formatActorDisplayName(nextId, ctx.catalog, ctx.locale, ctx.scenario);
      return zh ? `因切换至 ${nextName} 结束` : `Ended by switch to ${nextName}`;
    }
    if (detail.startsWith('timeout_F')) {
      return zh ? '动作自然结束' : 'Action finished';
    }
    if (detail.startsWith('cancelled_by_')) {
      return zh ? '衔接后续招式结束' : 'Cancelled into follow-up';
    }
    return zh ? '动作结束' : 'Action ended';
  }

  if (ev.kind === SIM_EVENT_KIND.StateTransition) {
    return zh ? '进入下一动作阶段' : 'Advanced to next phase';
  }

  if (ev.kind === SIM_EVENT_KIND.TaskStart) {
    if (/Summon/i.test(detail)) return zh ? '召唤判定窗口开启' : 'Summon window opened';
    return zh ? '攻击判定窗口开启' : 'Hit window opened';
  }

  if (ev.kind === SIM_EVENT_KIND.TaskEnd) {
    if (/Summon/i.test(detail)) return zh ? '召唤判定窗口结束' : 'Summon window closed';
    return zh ? '攻击判定窗口结束' : 'Hit window closed';
  }

  if (ev.kind === SIM_EVENT_KIND.HitContact) {
    const skillName = formatSkillDisplayName(ev.actorId, ev.skillId, ctx.catalog, ctx.locale);
    return zh ? `${skillName || '招式'}命中接触` : `${skillName || 'Attack'} hit contact`;
  }

  if (ev.kind === SIM_EVENT_KIND.HitStopApplied) {
    const durM = detail.match(/([0-9.]+)s/);
    const ms = durM ? Math.round(Number(durM[1]) * 1000) : null;
    return zh
      ? `受击顿帧${ms !== null ? `（${ms} ms）` : ''}`
      : `HitStop${ms !== null ? ` (${ms} ms)` : ''}`;
  }

  if (ev.kind === SIM_EVENT_KIND.AffixTriggered) {
    return zh ? '角色/装备词缀生效' : 'Passive / gear affix triggered';
  }

  if (ev.kind === SIM_EVENT_KIND.BuffAcquired || ev.kind === SIM_EVENT_KIND.BuffExpired || ev.kind === SIM_EVENT_KIND.BuffRemoved) {
    const bidM = detail.match(/\bbuff=(\d+)/);
    const stacksM = detail.match(/\bstacks=(\d+)/);
    const bid = bidM?.[1];
    const lbl = bid ? ctx.catalog.buffLabels?.[bid] : undefined;
    const buffText = lbl
      ? (zh ? lbl.zh : lbl.en)
      : bid
        ? (zh ? `状态 #${bid}` : `Buff #${bid}`)
        : (zh ? '战斗状态' : 'Combat Buff');
    if (ev.kind === SIM_EVENT_KIND.BuffAcquired) {
      const st = stacksM ? Number(stacksM[1]) : 1;
      return zh ? `${buffText}（${st} 层）` : `${buffText} (${st} stack${st > 1 ? 's' : ''})`;
    }
    if (ev.kind === SIM_EVENT_KIND.BuffExpired) {
      return zh ? `${buffText}到期` : `${buffText} expired`;
    }
    return zh ? `${buffText}移除` : `${buffText} removed`;
  }

  if (ev.kind === SIM_EVENT_KIND.BuffDotTick) {
    const bidM = detail.match(/\bbuff=(\d+)/);
    const lbl = bidM?.[1] ? ctx.catalog.buffLabels?.[bidM[1]] : undefined;
    return lbl
      ? (zh ? `${lbl.zh}持续跳伤` : `${lbl.en} DoT tick`)
      : zh
        ? '持续效果触发'
        : 'DoT tick';
  }

  if (ev.kind === SIM_EVENT_KIND.SummonSpawn) {
    const name = formatSummonName(detail, ev.actorId, ctx);
    return zh ? `生成 ${name}` : `Spawned ${name}`;
  }

  if (ev.kind === SIM_EVENT_KIND.SummonTick) {
    const name = formatSummonName(detail, ev.actorId, ctx);
    const tickM = detail.match(/\btick=(\d+)/);
    return zh
      ? `${name}${tickM ? ` 第 ${tickM[1]} 次触发` : ' 触发命中'}`
      : `${name}${tickM ? ` tick #${tickM[1]}` : ' triggered'}`;
  }

  if (ev.kind === SIM_EVENT_KIND.SummonDespawn) {
    const name = formatSummonName(detail, ev.actorId, ctx);
    return zh ? `${name}结束` : `${name} ended`;
  }

  if (ev.kind === SIM_EVENT_KIND.CharacterSwitch || ev.kind === SIM_EVENT_KIND.CoaxialTriggered) {
    const m = detail.match(/(\d+)\s*->\s*(\d+)/);
    if (m) {
      const fromName = formatActorDisplayName(m[1]!, ctx.catalog, ctx.locale, ctx.scenario);
      const toName = formatActorDisplayName(m[2]!, ctx.catalog, ctx.locale, ctx.scenario);
      if (ev.kind === SIM_EVENT_KIND.CoaxialTriggered) {
        return zh ? `${fromName} → ${toName}（合轴后台续播）` : `${fromName} -> ${toName} (Coaxial)`;
      }
      return zh ? `${fromName} → ${toName}` : `${fromName} -> ${toName}`;
    }
    return zh ? '切换前台角色' : 'Switched active character';
  }

  if (ev.kind === SIM_EVENT_KIND.SwitchRejected) {
    if (ev.reasonCode === 'SWITCH_COOLDOWN_ACTIVE') {
      const remM = detail.match(/remainingMs=([0-9.]+)/);
      if (remM) {
        return zh
          ? `全队切人冷却中（剩余 ${remM[1]} ms）`
          : `Team switch on cooldown (${remM[1]} ms remaining)`;
      }
      return ctx.strings.reasons.SWITCH_COOLDOWN_ACTIVE ?? (zh ? '全队切人冷却中' : 'Team switch cooldown active');
    }
    return ctx.strings.reasons.SWITCH_BLOCKED_UNSWITCHABLE ?? (zh ? '当前处于禁切人窗口' : 'Switch blocked');
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyWeakEnter) {
    const base = detail.match(/weakMs=([0-9.]+)/)?.[1];
    const cap = detail.match(/capMs=([0-9.]+)/)?.[1];
    if (base && cap) return zh
      ? `破韧，默认虚弱时长 ${base} ms，晕眩最大延长时间 ${cap} ms`
      : `Poise broken · Default weakened duration ${base} ms · Maximum stun extension ${cap} ms`;
    return zh ? '破韧，进入虚弱状态' : 'Poise broken — entered Weak state';
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyWeakExtend) {
    const match = detail.match(/extendedMs=([0-9.]+) usedMs=([0-9.]+) capMs=([0-9.]+)/);
    if (!match) return detail;
    return zh
      ? `本次晕眩延长 ${Number(match[1])} ms，累计 ${Number(match[2])} / ${match[3]} ms`
      : `Stun extended by ${Number(match[1])} ms · Total ${Number(match[2])} / ${match[3]} ms`;
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyWeakExit) {
    return zh ? '虚弱结束，防御损耗与谐振速率重置' : 'Weak ended — break multipliers reset';
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyStaggerNode) {
    const nodeM = detail.match(/\bnode=(\d+)\/(\d+)/);
    const deferred = /\bdeferred=true\b/.test(detail);
    if (nodeM) {
      return zh
        ? `触发第 ${nodeM[1]}/${nodeM[2]} 段硬直节点${deferred ? '（霸体结束补发）' : ''}`
        : `Triggered stagger node ${nodeM[1]}/${nodeM[2]}${deferred ? ' (flushed after Super Armor)' : ''}`;
    }
    return zh ? '触发敌方硬直节点' : 'Enemy stagger node triggered';
  }

  if (ev.kind === SIM_EVENT_KIND.TargetDied) {
    const tgtM = detail.match(/\btgt=([^\s]+)/);
    const tgtName = tgtM?.[1] ? formatTargetDisplayName(tgtM[1], ctx.catalog, ctx.locale, ctx.scenario) : '';
    return zh
      ? `${tgtName || '目标'}生命归零并退出结算`
      : `${tgtName || 'Target'} defeated and excluded from further hits`;
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyWarningStart) {
    return zh ? '敌方攻击前摇预警' : 'Enemy attack warning';
  }

  if (ev.kind === SIM_EVENT_KIND.EnemyHitContact) {
    return zh ? '敌方攻击判定生效' : 'Enemy hit contact';
  }

  if (ev.kind === SIM_EVENT_KIND.PlayerDamageTaken) {
    const hpM = detail.match(/\bhpLoss=([0-9.]+)/);
    const shM = detail.match(/\bshieldAbs=([0-9.]+)/);
    const hp = hpM ? Number(hpM[1]).toFixed(1) : '0';
    const sh = shM ? Number(shM[1]).toFixed(1) : '0';
    return zh
      ? `掉血 ${hp}${Number(sh) > 0 ? `（护盾吸收 ${sh}）` : ''}`
      : `HP -${hp}${Number(sh) > 0 ? ` (Shield ${sh})` : ''}`;
  }

  if (ev.kind === SIM_EVENT_KIND.PlayerDefenseReaction) {
    const rc = ev.reasonCode ?? '';
    if (rc === 'PERFECT_DODGE') return zh ? '极限闪避成功' : 'Perfect Dodge';
    if (rc === 'DEFUSE' || rc === 'CLASH_PARRY') return zh ? '化解 / 弹反成功' : 'Defuse / Clash Parry';
    if (rc === 'BLOCK_SUCCESS') return zh ? '格挡减伤成功' : 'Blocked';
    if (rc === 'BLOCK_SHIELD_BROKEN') return zh ? '格挡破盾' : 'Block Broken';
    return zh ? '闪避成功' : 'Dodged';
  }

  if (ev.kind === SIM_EVENT_KIND.AbnormalFinalState) {
    const elM = detail.match(/\belem=([A-Za-z]+)/);
    const elName = formatElementName(elM?.[1], ctx.locale);
    return zh ? `${elName}谐振满槽爆发` : `${elName} Resonance triggered`;
  }

  if (ev.kind === SIM_EVENT_KIND.UltimateTimeStopStart) {
    return zh ? '进入绝技时停' : 'Ultimate time stop active';
  }

  if (ev.kind === SIM_EVENT_KIND.UltimateTimeStopEnd) {
    return zh ? '退出绝技时停' : 'Ultimate time stop ended';
  }

  if (ev.kind === SIM_EVENT_KIND.ResourceConsumed) {
    if (detail.startsWith('PermanentLiquid:')) {
      if (detail.includes('exempt=derived_finisher')) {
        return zh ? '绝技派生终结（免耗绝技进度）' : 'Derived finisher (0 ult charge)';
      }
      if (detail.includes('exempt=free_sandbox')) {
        return zh ? '自由演算模式（豁免绝技消耗）' : 'Free sandbox (ult cost waived)';
      }
      const m = detail.match(/PermanentLiquid:\s*([0-9.]+)\s*->\s*([0-9.]+)/);
      if (m) {
        return zh
          ? `绝技准备进度 ${Number(m[1]).toFixed(1)} → ${Number(m[2]).toFixed(1)}`
          : `Ult Charge ${Number(m[1]).toFixed(1)} -> ${Number(m[2]).toFixed(1)}`;
      }
    }
    if (detail.startsWith('ReactorEnergy(')) {
      if (detail.includes('exempt=coaxial_free_chain')) {
        return zh ? '免费奇袭窗口（免耗反应釜）' : 'Free chain window (0 reactor cost)';
      }
      if (detail.includes('exempt=free_sandbox')) {
        return zh ? '自由演算模式（豁免奇袭消耗）' : 'Free sandbox (chain cost waived)';
      }
      const m = detail.match(/:\s*([0-9.]+)\s*->\s*([0-9.]+)/);
      if (m) {
        return zh
          ? `反应釜能量 ${Number(m[1]).toFixed(1)} → ${Number(m[2]).toFixed(1)}`
          : `Reactor Energy ${Number(m[1]).toFixed(1)} -> ${Number(m[2]).toFixed(1)}`;
      }
    }
    if (detail.includes('waived_by_coaxial_free_window')) {
      return zh ? '合轴窗口免重复扣耐力' : 'Coaxial window waived activation stamina';
    }
    return zh ? '队伍/角色资源变动' : 'Team/character resource updated';
  }

  if (ev.kind === SIM_EVENT_KIND.CooldownStart) {
    return zh ? '招式进入冷却' : 'Skill cooldown started';
  }

  if (ev.kind === SIM_EVENT_KIND.BonusAttackApplied) {
    return zh ? '触发词缀追加攻击' : 'Triggered bonus affix strike';
  }

  if (ev.reasonCode && ctx.strings.reasons[ev.reasonCode]) {
    return ctx.strings.reasons[ev.reasonCode]!;
  }

  return formatEventKindLabel(ev.kind, ctx.locale);
}

/**
 * Formats a Simulation Warning (e.g. PARTIAL_SKILL_MODEL) into player language:
 * who, which action, what condition is unmodeled, and its potential impact.
 */
export function formatSimulationWarningHuman(
  issue: ValidationIssue,
  ctx: FormatterContext,
): { readonly text: string; readonly technicalDetail: string } {
  const zh = isZhLocale(ctx.locale);
  const technicalDetail = `${issue.code}${issue.path ? ` · ${issue.path}` : ''}: ${issue.message}`;

  if (issue.code === 'PARTIAL_SKILL_MODEL') {
    const cmdId = issue.path?.startsWith('scenario.commands.')
      ? issue.path.slice('scenario.commands.'.length)
      : null;
    const cmd = cmdId ? ctx.scenario?.commands.find((c) => c.id === cmdId) : undefined;
    const msgParts = issue.message.split('·').map((s) => s.trim());
    const skillId = cmd?.skillId ?? msgParts[0] ?? '';
    const charId = cmd?.characterId ?? '';
    const actorName = charId ? formatActorDisplayName(charId, ctx.catalog, ctx.locale, ctx.scenario) : '';
    const skillName = charId ? formatSkillDisplayName(charId, skillId, ctx.catalog, ctx.locale) : skillId;
    const rawConds = (msgParts[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);

    const condLabels = rawConds.map((c) => {
      if (c === 'CachedSkillCommandCheck') {
        return zh ? '按键缓存/派生分支条件' : 'buffered input branch condition';
      }
      if (c === 'ComplexConditionCheck') {
        return zh ? '复合状态/空间判定条件' : 'complex state/spatial branch condition';
      }
      if (c === 'DepotCheck') {
        return zh ? '专属能量槽阈值分支' : 'resource gauge branch condition';
      }
      if (c === 'ExecutePreCheck') {
        return zh ? '处决前置判定' : 'execution precondition';
      }
      if (c.includes('510096')) {
        return zh ? '六命条件判定分支（已按常规段估算）' : 'C6 conditional branch (estimated with normal hit)';
      }
      if (c.includes('conditional hit')) {
        return zh ? '条件附加命中段（已跳过未确认段）' : 'conditional extra hit (unverified segment skipped)';
      }
      return zh ? '未完整建模的动作分支' : 'unmodeled action branch';
    });

    const subject = [actorName, skillName].filter(Boolean).join(' · ') || (zh ? '部分招式' : 'Skill');
    const condStr = condLabels.join(zh ? '、' : ', ');
    const text = zh
      ? `${subject}：含未完整模拟的${condStr}，实际派生段数或出伤可能随站位/蓄力时机变化。`
      : `${subject}: contains unmodeled ${condStr}; actual follow-up hits or damage may vary with spacing/input timing.`;
    return { text, technicalDetail };
  }

  if (issue.code === 'ATTACK_ELEMENT_DATA_ANOMALY') {
    const charM = issue.message.match(/Character\s+([^\s]+)/);
    const skillM = issue.message.match(/skill\s+([^\s]+)/);
    const atkM = issue.message.match(/attack\s+(\d+)/);
    const actorName = charM?.[1]
      ? formatActorDisplayName(charM[1], ctx.catalog, ctx.locale, ctx.scenario)
      : '';
    const skillName =
      charM?.[1] && skillM?.[1]
        ? formatSkillDisplayName(charM[1], skillM[1], ctx.catalog, ctx.locale)
        : '';
    const subject = [actorName, skillName].filter(Boolean).join(' · ') || (zh ? '该招式' : 'This attack');
    const text = zh
      ? `${subject}（攻击段 #${atkM?.[1] ?? '?'}）源表异常积蓄值存在负数坏值，本段按 0 积蓄处理且保留常规伤害，未回退改写其他动作数据。`
      : `${subject} (hit #${atkM?.[1] ?? '?'}) has a corrupt negative source gauge value; treated as 0 gauge while keeping normal damage intact.`;
    return { text, technicalDetail };
  }

  if (issue.code === 'SKILL_RECOVER_ENERGY_MISSING') {
    const charM = issue.message.match(/Character\s+([^\s]+)/);
    const skillM = issue.message.match(/skill\s+([^\s]+)/);
    const actorName = charM?.[1]
      ? formatActorDisplayName(charM[1], ctx.catalog, ctx.locale, ctx.scenario)
      : '';
    const skillName =
      charM?.[1] && skillM?.[1]
        ? formatSkillDisplayName(charM[1], skillM[1], ctx.catalog, ctx.locale)
        : '';
    const subject = [actorName, skillName].filter(Boolean).join(' · ') || (zh ? '该招式' : 'This skill');
    const text = zh
      ? `${subject}配置的固定能量恢复编号在源表中缺失，施放阶段未额外补发固定能量（其余命中恢复正常结算）。`
      : `${subject} references a missing fixed-energy recovery entry in source data; cast-time fixed energy recovery skipped (hit recovery unaffected).`;
    return { text, technicalDetail };
  }

  if (issue.code === 'ENEMY_STAT_FALLBACK_ESTIMATE') {
    const fieldsM = issue.message.match(/\[([^\]]+)\]/);
    const fieldsText = fieldsM?.[1] ?? '';
    const text = zh
      ? `当前敌方原型缺少独立基础属性表，部分字段（${fieldsText || '破韧/谐振'}）采用精英估算回退值，可在敌方设置中手动覆盖。`
      : `Selected enemy archetype lacks a prototype base stat table; fields (${fieldsText || 'poise/resonance'}) use Elite fallback estimates and can be overridden.`;
    return { text, technicalDetail };
  }

  if (issue.code === 'BUFF_PREREQUISITE_UNMET') {
    const buffM = issue.message.match(/buff\s+(\d+)/);
    const reqM = issue.message.match(/\[([^\]]+)\]/);
    const text = zh
      ? `目标身上的状态 #${buffM?.[1] ?? '?'} 缺少依赖前置状态（#${reqM?.[1] ?? '?'}），已按手动配置继续生效但未必可在常规实战单独触发。`
      : `Buff #${buffM?.[1] ?? '?'} on target lacks its prerequisite state (#${reqM?.[1] ?? '?'}); applied per manual scenario setup but may not occur standalone in normal play.`;
    return { text, technicalDetail };
  }

  if (issue.code === 'TARGET_BUFF_MODIFIER_UNSUPPORTED') {
    const buffM = issue.message.match(/buff\s+(\d+)/);
    const text = zh
      ? `目标身上的状态 #${buffM?.[1] ?? '?'} 含不作用于敌方承伤公式的属性词条，该词条不会改写伤害计算。`
      : `Buff #${buffM?.[1] ?? '?'} on target contains a modifier not consumed by enemy damage-taken settlement; it does not alter damage.`;
    return { text, technicalDetail };
  }

  return {
    text: formatValidationIssueHuman(issue, ctx),
    technicalDetail,
  };
}

/**
 * Translates raw validation issues (e.g. MOTIVE_REFINE_EXCEEDS_MAX, TALENT_NODE_MISSING_PASSIVE)
 * into plain player-readable guidance instead of raw field paths and error codes.
 */
export function formatValidationIssueHuman(
  issue: ValidationIssue,
  ctx: FormatterContext,
): string {
  const zh = isZhLocale(ctx.locale);
  const path = issue.path ?? '';

  // Resolve member name if path targets scenario.roster[i]
  const rosterIdxM = path.match(/^scenario\.roster\[(\d+)\]/);
  const memberName = rosterIdxM && ctx.scenario
    ? formatActorDisplayName(
        ctx.scenario.roster[Number(rosterIdxM[1])]?.characterId ?? '',
        ctx.catalog,
        ctx.locale,
        ctx.scenario,
      )
    : '';
  const prefix = memberName ? (zh ? `${memberName}：` : `${memberName}: `) : '';

  switch (issue.code) {
    case 'MOTIVE_BREAK_EXCEEDS_MAX':
      return zh
        ? `${prefix}所选动机的突破阶数超出该动机资料开放上限，请下调动机突破档位。`
        : `${prefix}Motive ascension exceeds this motive's data cap. Lower motive ascension.`;
    case 'MOTIVE_REFINE_EXCEEDS_MAX':
      return zh
        ? `${prefix}所选动机的精炼等级超出该动机资料开放上限，请下调动机精炼档位。`
        : `${prefix}Motive refine level exceeds this motive's data cap. Lower motive refine.`;
    case 'TALENT_NODE_MISSING_PASSIVE':
      return zh
        ? `${prefix}所选属性天赋依赖被动节点 #5，请先开启被动技能或取消相关天赋节点。`
        : `${prefix}Selected attribute talent requires Passive #5. Enable the passive or uncheck the node.`;
    case 'TALENT_NODE_LEVEL_LOCKED':
      return zh
        ? `${prefix}已选属性天赋超出当前角色等级门槛，请提升角色等级或取消高门槛节点。`
        : `${prefix}Selected attribute talent exceeds character level. Raise level or clear locked nodes.`;
    case 'TALENT_NODE_MISSING_PARENT':
      return zh
        ? `${prefix}已选属性天赋缺少前置节点，请先勾选对应前置天赋。`
        : `${prefix}Selected attribute talent is missing its prerequisite node.`;
    case 'UNKNOWN_MOTIVE':
      return zh
        ? `${prefix}所选动机编号在当前数据包中不存在，请重新选择动机。`
        : `${prefix}Selected motive is not found in the current data pack.`;
    case 'INVALID_BREAK_LEVEL':
      return zh
        ? `${prefix}当前角色或动机的突破档位与等级不匹配，请重新选择合法突破。`
        : `${prefix}Ascension tier does not match the current level.`;
    case 'UNKNOWN_PARENT_CMD':
      return zh
        ? '某条相对锚点指令引用的前序指令不存在，请重新指定前序指令。'
        : 'A relative-anchor command references a missing parent command.';
    case 'CIRCULAR_COMMAND_ANCHOR':
      return zh
        ? '排轴指令的相对锚点存在循环依赖，请检查指令先后顺序。'
        : 'Relative command anchors contain a cycle. Check command order.';
    case 'UNKNOWN_SKILL':
      return zh
        ? '某条排轴指令选择了当前角色不可用的招式，请重新选择招式。'
        : 'A command references a skill unavailable for that character.';
    case 'COMMAND_TARGET_MISSING':
      return zh
        ? '指令指定的目标槽位不存在，请重新选择目标槽。'
        : 'A command targets a missing target slot.';
    case 'REACTOR_DUPLICATE_CATALYST': {
      const catM = issue.message.match(/catalyst\s+(\d+)/i);
      const cat = catM ? ctx.catalog.reactor.catalysts.find((c) => String(c.id) === catM[1]) : undefined;
      const cname = cat ? (cat.names[ctx.locale] ?? cat.names.zh) : (catM ? `#${catM[1]}` : '');
      return zh
        ? `催化剂「${cname}」在全队范围内只能装配一次，请移除重复装配。`
        : `Catalyst "${cname}" is unique per team and cannot be equipped on multiple characters.`;
    }
    case 'REACTOR_POWER_EXCEEDED': {
      const numM = issue.message.match(/(\d+)\s*exceeds\s*cap\s*(\d+)/i);
      return zh
        ? `全队液银反应釜功率（${numM?.[1] ?? '?'}）超出当前上限（${numM?.[2] ?? '14'}），请减少槽位或调整功率上限。`
        : `Team Liquid Silver Reactor power (${numM?.[1] ?? '?'}) exceeds cap (${numM?.[2] ?? '14'}). Remove a catalyst or adjust the power cap.`;
    }
    case 'REACTOR_MISSING_PREREQUISITE': {
      const idsM = issue.message.match(/catalyst\s+(\d+).*core\s+(\d+)/i);
      const enh = idsM ? ctx.catalog.reactor.catalysts.find((c) => String(c.id) === idsM[1]) : undefined;
      const core = idsM ? ctx.catalog.reactor.catalysts.find((c) => String(c.id) === idsM[2]) : undefined;
      const enhName = enh ? (enh.names[ctx.locale] ?? enh.names.zh) : `#${idsM?.[1] ?? '?'}`;
      const coreName = core ? (core.names[ctx.locale] ?? core.names.zh) : `#${idsM?.[2] ?? '?'}`;
      return zh
        ? `强化型催化剂「${enhName}」需要同角色同时装配核心「${coreName}」方可发挥协同前置效果。`
        : `Enhancer catalyst "${enhName}" requires core catalyst "${coreName}" on the same character.`;
    }
    case 'UNKNOWN_ROOM_AFFIX':
      return zh
        ? '所选关卡房间词缀在当前数据包中不存在，已自动忽略。'
        : 'Selected stage room affix was not found in the current data pack and was skipped.';
    default:
      if (path.startsWith('scenario.commands')) {
        return zh
          ? '排轴指令参数超出合法范围，请检查时间锚点、技能选择或目标槽位设置。'
          : 'A rotation command parameter is out of range. Check anchor timing, skill, or target slot.';
      }
      return zh
        ? `配置参数未通过校验，请检查对应配置项。`
        : `Configuration validation failed; please check the highlighted field.`;
  }
}

function describeDiffReason(
  kind: TraceDiff['diffKind'],
  field: string | undefined,
  lv: string | undefined,
  rv: string | undefined,
  zh: boolean,
): string {
  if (kind === 'ledger') {
    if (field === 'critTriggered') {
      if (lv === 'false' && rv === 'true') {
        return zh ? '这次命中由未暴击变为暴击' : 'This hit changed from non-crit to crit';
      }
      if (lv === 'true' && rv === 'false') {
        return zh ? '这次命中由暴击变为未暴击' : 'This hit changed from crit to non-crit';
      }
      return zh ? '这次命中的暴击判定发生变化' : 'Crit outcome changed on this hit';
    }
    if (field === 'popupDamage' || field === 'finalDamageRaw') {
      const aDisp = Number.isFinite(Number(lv)) ? Math.round(Number(lv)).toLocaleString() : (lv ?? '');
      const bDisp = Number.isFinite(Number(rv)) ? Math.round(Number(rv)).toLocaleString() : (rv ?? '');
      return zh
        ? `这次命中的结算伤害发生变化（A：${aDisp} → B：${bDisp}）`
        : `Settled damage changed on this hit (A: ${aDisp} -> B: ${bDisp})`;
    }
    if (field === 'sourceValue') {
      return zh ? '这次命中的基础面板属性发生变化' : 'Source stat changed on this hit';
    }
    if (field === 'defZone') {
      return zh ? '这次命中的防御乘区发生变化' : 'DEF multiplier changed on this hit';
    }
    if (field === 'tier2Mult' || field === 'tier3Mult' || field === 'finalMult') {
      return zh ? '这次命中的增伤/加深乘区发生变化' : 'Damage bonus multiplier changed on this hit';
    }
    if (field === 'elemResMult') {
      return zh ? '这次命中的抗性乘区发生变化' : 'Resistance multiplier changed on this hit';
    }
    if (field === 'stateMult') {
      return zh ? '这次命中的虚弱/防御损耗状态发生变化' : 'Stun/break state multiplier changed on this hit';
    }
    if (field === 'effectiveHeal') {
      return zh ? '这次结算的治疗量发生变化' : 'Settled healing changed';
    }
    return zh ? '这次命中的伤害结算数值发生变化' : 'Damage settlement changed on this hit';
  }
  if (kind === 'trace_length') {
    return zh
      ? '其中一组排轴在此处产生额外或缺失的后续事件'
      : 'One run ended earlier or emitted extra follow-up events';
  }
  if (kind === 'event') {
    if (field === 'frame' || field === 'worldMs' || field === 'combatMs' || field === 'actorLocalFrame') {
      return zh ? '事件触发时刻或帧号发生偏移' : 'Event timing / frame shifted';
    }
    if (field === 'kind' || field === 'reasonCode') {
      return zh ? '动作受理/拦截结果发生变化' : 'Command acceptance / outcome diverged';
    }
    if (field === 'skillId' || field === 'actorId') {
      return zh ? '触发的角色或招式不同' : 'Different character or skill triggered';
    }
    if (field === 'commandId') {
      return zh ? '仅自动生成的指令标识不同' : 'Only auto-generated command ID differs';
    }
    return zh ? '事件执行细节发生变化' : 'Event execution details diverged';
  }
  return zh ? '两组运行结果存在差异' : 'Runs diverged';
}

function describeSummaryField(field: string | undefined, zh: boolean): string {
  const fieldLabelMap: Record<string, { zh: string; en: string }> = {
    playerSurvival: { zh: '角色承伤/存活状态', en: 'squad survival/HP' },
    targetSummaries: { zh: '目标总伤/破韧状态', en: 'target damage/poise summary' },
    teamShieldRemaining: { zh: '剩余团队护盾', en: 'remaining team shield' },
    energyByActor: { zh: '角色能量读数', en: 'character energy' },
    permanentLiquidByActor: { zh: '绝技准备进度', en: 'ultimate charge progress' },
    sharedReactorEnergy: { zh: '共享反应釜能量', en: 'shared reactor energy' },
    finalTeamResources: { zh: '队伍共享资源', en: 'shared team resources' },
  };
  const fl = field ? fieldLabelMap[field] : undefined;
  return fl
    ? (zh ? `${fl.zh}存在数值差异` : `${fl.en} values differ`)
    : (zh ? '末尾状态汇总存在数值差异' : 'end-of-run summary values differ');
}

/**
 * Formats an A/B TraceDiff into natural player language and returns the exact
 * event `seq` (1-based) to jump to, or `null` when only summary metrics differ.
 * C04: Separates auto-generated `commandId` mismatches from the first actual combat divergence.
 */
export function formatTraceDiffHuman(
  diff: TraceDiff,
  ctx: FormatterContext,
): {
  readonly jumpSeq: number | null;
  readonly summaryText: string;
  readonly isSummaryOnly: boolean;
  readonly commandIdOnlyNote?: string;
  readonly displayLeftEvent?: SimEvent | null;
  readonly displayRightEvent?: SimEvent | null;
} {
  const zh = isZhLocale(ctx.locale);
  if (diff.equal) {
    return { jumpSeq: null, summaryText: ctx.strings.abIdentical, isSummaryOnly: false };
  }

  // C04: When first diff is solely an auto-generated commandId difference, show a note for it
  // and elevate the first actual combat divergence as the primary focus and jump target.
  if (diff.diffKind === 'event' && diff.diffField === 'commandId') {
    const cmdSeq =
      diff.firstDiffRightSeq ??
      diff.firstDiffLeftSeq ??
      diff.rightEvent?.seq ??
      diff.leftEvent?.seq ??
      1;
    const commandIdOnlyNote = ctx.strings.abCmdIdOnlyNoteFmt.replace('{idx}', String(cmdSeq));
    const cKind = diff.firstCombatDiffKind ?? 'identical';
    if (cKind === 'identical') {
      return {
        jumpSeq: null,
        summaryText: ctx.strings.abCombatIdenticalNote,
        isSummaryOnly: true,
        commandIdOnlyNote,
        displayLeftEvent: null,
        displayRightEvent: null,
      };
    }
    if (cKind === 'summary') {
      return {
        jumpSeq: null,
        summaryText: ctx.strings.abFirstDivSummaryFmt.replace(
          '{reason}',
          describeSummaryField(diff.firstCombatDiffField, zh),
        ),
        isSummaryOnly: true,
        commandIdOnlyNote,
        displayLeftEvent: null,
        displayRightEvent: null,
      };
    }
    const combatJumpSeq =
      diff.firstCombatDiffRightSeq ??
      diff.firstCombatDiffLeftSeq ??
      diff.firstCombatRightEvent?.seq ??
      diff.firstCombatLeftEvent?.seq ??
      null;
    const combatReason = describeDiffReason(
      cKind,
      diff.firstCombatDiffField,
      diff.firstCombatLeftValue,
      diff.firstCombatRightValue,
      zh,
    );
    const summaryText =
      combatJumpSeq !== null
        ? ctx.strings.abFirstCombatDivFmt
            .replace('{idx}', String(combatJumpSeq))
            .replace('{reason}', combatReason)
        : ctx.strings.abFirstDivSummaryFmt.replace('{reason}', combatReason);
    return {
      jumpSeq: combatJumpSeq,
      summaryText,
      isSummaryOnly: combatJumpSeq === null,
      commandIdOnlyNote,
      displayLeftEvent: diff.firstCombatLeftEvent ?? null,
      displayRightEvent: diff.firstCombatRightEvent ?? null,
    };
  }

  // Exact event seq (prefer explicit seq fields; fall back to leftEvent/rightEvent seq)
  const jumpSeq =
    diff.firstDiffRightSeq ??
    diff.firstDiffLeftSeq ??
    diff.rightEvent?.seq ??
    diff.leftEvent?.seq ??
    null;

  if (diff.diffKind === 'summary' || (jumpSeq === null && diff.reason.startsWith('summary.'))) {
    const field = diff.diffField ?? diff.reason.replace(/^summary\./, '').replace(/\s+differs$/, '');
    return {
      jumpSeq: null,
      summaryText: ctx.strings.abFirstDivSummaryFmt.replace(
        '{reason}',
        describeSummaryField(field, zh),
      ),
      isSummaryOnly: true,
    };
  }

  const reasonHuman = describeDiffReason(
    diff.diffKind,
    diff.diffField,
    diff.leftValue,
    diff.rightValue,
    zh,
  );

  const summaryText =
    jumpSeq !== null
      ? ctx.strings.abFirstDivFmt.replace('{idx}', String(jumpSeq)).replace('{reason}', reasonHuman)
      : ctx.strings.abFirstDivSummaryFmt.replace('{reason}', reasonHuman);

  return {
    jumpSeq,
    summaryText,
    isSummaryOnly: jumpSeq === null,
    displayLeftEvent: diff.leftEvent,
    displayRightEvent: diff.rightEvent,
  };
}

export function formatResourcePoolLabel(
  pool: ResourceLedgerEntry['pool'],
  strings: CombatSimStrings,
): string {
  if (pool === 'permanent_liquid') return strings.resLedgerPoolLiquid;
  if (pool === 'reactor_shared') return strings.resLedgerPoolShared;
  return strings.resLedgerPoolPersonal;
}

export function formatResourceSourceLabel(
  source: ResourceLedgerEntry['source'],
  locale: Locale,
): string {
  const zh = isZhLocale(locale);
  switch (source) {
    case 'direct_hit':
      return zh ? '招式命中回复' : 'Direct Hit Gain';
    case 'customizer_hit':
      return zh ? '专属机制命中' : 'Special Hit Gain';
    case 'summon_hit':
      return zh ? '召唤物命中' : 'Summon Hit Gain';
    case 'bonus_30035_hit':
      return zh ? '追加攻击命中' : 'Bonus Strike Gain';
    case 'skill_recover_node':
      return zh ? '招式固定回能' : 'Skill Recover Node';
    case 'kill_drop':
      return zh ? '击杀掉落回复' : 'Kill Drop Gain';
    case 'parry_bleed':
      return zh ? '弹反 / 招架回复' : 'Parry Gain';
    case 'affix_direct':
      return zh ? '词缀 / 被动回复' : 'Passive / Affix Gain';
    case 'cast_deduct':
      return zh ? '施放消耗' : 'Cast Deduction';
    default:
      return source;
  }
}

export function formatPanelSourceLabel(
  entry: PanelSourceEntry,
  catalog: CombatSimEntityCatalog,
  locale: Locale,
): string {
  const zh = isZhLocale(locale);
  switch (entry.kind) {
    case 'char_base':
      return entry.meta !== undefined
        ? (zh ? `角色基础成长（Lv.${entry.meta}）` : `Character Base (Lv.${entry.meta})`)
        : (zh ? '角色初始基础' : 'Character Base');
    case 'motive_base': {
      const m = catalog.characters
        .flatMap((c) => c.motives)
        .find((x) => String(x.motiveId) === entry.refId);
      const name = m ? (m.names[locale] ?? m.names.zh) : (zh ? '动机' : 'Motive');
      return zh ? `动机白值 · ${name}` : `Motive Base · ${name}`;
    }
    case 'motive_sub': {
      const m = catalog.characters
        .flatMap((c) => c.motives)
        .find((x) => String(x.motiveId) === entry.refId);
      const name = m ? (m.names[locale] ?? m.names.zh) : (zh ? '动机' : 'Motive');
      const refStr = entry.meta !== undefined ? ` R${entry.meta}` : '';
      return zh ? `动机副属性 · ${name}${refStr}` : `Motive Sub · ${name}${refStr}`;
    }
    case 'main_equip_main':
      return zh ? '主装备（启示）主属性' : 'Main Epiphany Main Stat';
    case 'main_equip_sub':
      return zh
        ? `主装备副词条${entry.meta !== undefined ? ` (+${entry.meta})` : ''}`
        : `Main Epiphany Sub${entry.meta !== undefined ? ` (+${entry.meta})` : ''}`;
    case 'main_equip_affix':
      return zh ? '主装备固有词条' : 'Main Epiphany Passive Stat';
    case 'enchant': {
      const ench = catalog.equipment.enchants.find((e) => String(e.enchantId) === entry.refId);
      const lbl = ench ? (zh ? ench.labelZh : ench.labelEn) : `#${entry.refId ?? ''}`;
      return zh
        ? `附魔 · ${lbl}${entry.meta !== undefined ? ` (Lv.${entry.meta})` : ''}`
        : `Enchant · ${lbl}${entry.meta !== undefined ? ` (Lv.${entry.meta})` : ''}`;
    }
    case 'sub_equip_main':
    case 'sub_equip_sub': {
      const [suitStr, slotStr] = (entry.refId ?? '').split(':');
      const slotNum = Number(slotStr);
      const slotName =
        catalog.equipment.slots[slotNum]?.[locale] ??
        catalog.equipment.slots[slotNum]?.zh ??
        (zh ? `槽位 ${slotStr}` : `Slot ${slotStr}`);
      const suit = catalog.equipment.suits.find((s) => String(s.suitId) === suitStr);
      const suitName = suit ? (suit.names[locale] ?? suit.names.zh) : '';
      const isMain = entry.kind === 'sub_equip_main';
      return zh
        ? `${slotName}${suitName ? `（${suitName}）` : ''} · ${isMain ? '主属性' : `副词条${entry.meta !== undefined ? ` +${entry.meta}` : ''}`}`
        : `${slotName}${suitName ? ` (${suitName})` : ''} · ${isMain ? 'Main' : `Sub${entry.meta !== undefined ? ` +${entry.meta}` : ''}`}`;
    }
    case 'custom_substat':
      return zh ? '自由词条补录' : 'Custom Sub-Stat';
    case 'talent':
      return zh ? `属性天赋节点 #${entry.refId ?? ''}` : `Attribute Talent Node #${entry.refId ?? ''}`;
    case 'constellation':
      return zh ? `命座 ${entry.meta ?? entry.refId ?? ''} 阶常驻属性` : `Constellation C${entry.meta ?? entry.refId ?? ''} Permanent`;
    case 'stage_env':
      return zh ? '关卡环境全队攻击增益' : 'Stage Environment ATK Bonus';
    case 'extra':
      return zh ? '额外预设 / 外部加成' : 'Extra Preset Bonus';
    case 'override':
      return zh ? '手动面板覆盖校准' : 'Manual Panel Override';
    default:
      return entry.kind;
  }
}

/* ============================================================================
 * Phase V4: Official Element Colors, Skill Icons, Summon/Move/Stage/Role Labels
 * ============================================================================ */

const ELEMENT_HEX_DARK: Readonly<Record<number, string>> = {
  1: '#c43d2b', // Ignis / Fire
  2: '#2c969e', // Glacies / Ice
  3: '#c99022', // Fulmen / Thunder
  4: '#825cb8', // Gravitas / Gravity
  5: '#329e52', // Radiatio / Radiation
  6: '#636eb8', // Alba / Silver
  7: '#a83350', // Ferrugo / BlackIron
};

const ELEMENT_HEX_LIGHT: Readonly<Record<number, string>> = {
  1: '#9e2214',
  2: '#177278',
  3: '#9c6a0c',
  4: '#562b94',
  5: '#177d34',
  6: '#3d4596',
  7: '#7a1430',
};

const ELEMENT_KEY_TO_ID: Readonly<Record<string, number>> = {
  fire: 1,
  ignis: 1,
  ice: 2,
  glacies: 2,
  thunder: 3,
  fulmen: 3,
  gravity: 4,
  gravitas: 4,
  radiation: 5,
  radiatio: 5,
  silver: 6,
  alba: 6,
  blackiron: 7,
  ferrugo: 7,
};

export function resolveElementIdFromKey(elementKey: string | number | null | undefined): number | null {
  if (typeof elementKey === 'number' && elementKey >= 1 && elementKey <= 7) return elementKey;
  if (typeof elementKey === 'string') {
    return ELEMENT_KEY_TO_ID[elementKey.trim().toLowerCase()] ?? null;
  }
  return null;
}

export function getElementHexColor(
  elementIdOrKey: number | string | null | undefined,
  isLight: boolean,
): string {
  const id = resolveElementIdFromKey(elementIdOrKey);
  const map = isLight ? ELEMENT_HEX_LIGHT : ELEMENT_HEX_DARK;
  return (id ? map[id] : undefined) ?? (isLight ? '#8e6a2c' : '#c7a262');
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(199, 162, 98, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Shifts hex brightness cleanly when 2+ characters in a squad share the same element. */
export function shadeElementHex(hex: string, variantIndex: number, isLight: boolean): string {
  if (variantIndex <= 0) return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const shifts = isLight ? [0, -0.22, 0.24, -0.35] : [0, 0.26, -0.22, 0.38];
  const delta = shifts[variantIndex % shifts.length] ?? 0;
  const adjust = (ch: number) =>
    delta >= 0
      ? Math.round(ch + (255 - ch) * delta)
      : Math.round(ch * (1 + delta));
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(adjust(r))}${toHex(adjust(g))}${toHex(adjust(b))}`;
}

export function formatElementShortBadge(elementKey: string, locale: Locale): string {
  const id = resolveElementIdFromKey(elementKey);
  const zh = isZhLocale(locale);
  switch (id) {
    case 1: return zh ? '燃' : 'IGN';
    case 2: return zh ? '凝' : 'GLA';
    case 3: return zh ? '电' : 'FUL';
    case 4: return zh ? '重' : 'GRV';
    case 5: return zh ? '辐' : 'RAD';
    case 6: return zh ? '纯' : 'ALB';
    case 7: return zh ? '腐' : 'FER';
    default: return elementKey.slice(0, 3).toUpperCase();
  }
}

export function resolveSkillIconPath(
  charEntry: SimCharacterCatalogEntry | undefined,
  skillId: string | undefined,
): string | null {
  if (!charEntry?.skillIcons || !skillId) return null;
  const sk = charEntry.skills.find((x) => x.skillId === skillId);
  const icons = charEntry.skillIcons;
  if (sk) {
    switch (sk.primarySkillType) {
      case 'SkillType_Ultimate':
        return icons[3] ?? icons[2] ?? icons[1] ?? null;
      case 'SkillType_ChainSkill':
        return icons[4] ?? icons[2] ?? icons[1] ?? null;
      case 'SkillType_Skill':
        return icons[2] ?? icons[1] ?? null;
      case 'SkillType_Execution':
        return icons[4] ?? icons[3] ?? icons[2] ?? icons[1] ?? null;
      case 'SkillType_BaseAttack':
      case 'SkillType_FocusAttack':
      case 'SkillType_PerfectDodgeAttack':
      case 'SkillType_CounterAttack':
        return icons[1] ?? null;
      default:
        break;
    }
  }
  const digit = skillId.length >= 5 ? Number(skillId[4]) : 0;
  if (digit === 3) return icons[3] ?? icons[1] ?? null;
  if (digit === 4) return icons[4] ?? icons[2] ?? icons[1] ?? null;
  if (digit === 2) return icons[2] ?? icons[1] ?? null;
  return icons[1] ?? icons[2] ?? null;
}

export function formatShortRejectionReason(
  reasonCode: string | null | undefined,
  strings: CombatSimStrings,
  locale: Locale,
): string {
  if (!reasonCode) return '';
  const zh = isZhLocale(locale);
  const shortMapZh: Record<string, string> = {
    GATE_CANCEL_DENIED: '取消禁令',
    GATE_INOPERABLE: '硬直锁定',
    GATE_GROUP_LOCKED: '招式组锁',
    GATE_SPACE_MISMATCH: '姿态不符',
    GATE_MISSING_NEED_TAG: '缺前置态',
    GATE_PRESKILL_MISMATCH: '连段不符',
    GATE_PROTECT_WINDOW: '施放保护',
    GATE_INSUFFICIENT_RESOURCE: '资源不足',
    GATE_COOLDOWN_NOT_READY: '冷却未就绪',
    GATE_COOLDOWN_ACTIVE: '冷却中',
    SWITCH_BLOCKED_UNSWITCHABLE: '禁切人窗',
    SWITCH_COOLDOWN_ACTIVE: '切人冷却',
    GATE_ULTIMATE_LIQUID_INSUFFICIENT: '绝技不足',
    GATE_REACTOR_ENERGY_INSUFFICIENT: '反应釜不足',
    REJ_6_POSTURE_OR_DEFUSE_GATE: '需在预化解窗口内施放',
    REJ_7_EXTRA_STATE_MISMATCH: '缺少派生状态或技能入口',
    GATE_DERIVED_STATE_REQUIRED: '需派生态',
    GATE_OFF_FIELD_NOT_FRONT: '后台不可放',
    PARENT_COMMAND_FAILED: '前序未过',
    UNREACHED_WITHIN_DURATION: '超时未触',
  };
  const shortMapEn: Record<string, string> = {
    GATE_CANCEL_DENIED: 'Cancel Gate',
    GATE_INOPERABLE: 'Inoperable',
    GATE_GROUP_LOCKED: 'Group Locked',
    GATE_SPACE_MISMATCH: 'Space Gate',
    GATE_MISSING_NEED_TAG: 'Need State',
    GATE_PRESKILL_MISMATCH: 'Combo Gate',
    GATE_PROTECT_WINDOW: 'Protect Win',
    GATE_INSUFFICIENT_RESOURCE: 'Low Resource',
    GATE_COOLDOWN_NOT_READY: 'On CD',
    GATE_COOLDOWN_ACTIVE: 'On CD',
    SWITCH_BLOCKED_UNSWITCHABLE: 'No Switch',
    SWITCH_COOLDOWN_ACTIVE: 'Switch CD',
    GATE_ULTIMATE_LIQUID_INSUFFICIENT: 'Low Ult',
    GATE_REACTOR_ENERGY_INSUFFICIENT: 'Low Reactor',
    REJ_6_POSTURE_OR_DEFUSE_GATE: 'Requires pre-defuse window',
    REJ_7_EXTRA_STATE_MISMATCH: 'Missing form or skill entry',
    GATE_DERIVED_STATE_REQUIRED: 'Need Form',
    GATE_OFF_FIELD_NOT_FRONT: 'Off-Field',
    PARENT_COMMAND_FAILED: 'Parent Skip',
    UNREACHED_WITHIN_DURATION: 'Unreached',
  };
  const hit = zh ? shortMapZh[reasonCode] : shortMapEn[reasonCode];
  if (hit) return hit;
  return strings.reasons[reasonCode] ?? (zh ? '条件未满' : 'Blocked');
}

export function formatEnemyMoveShortName(
  enemyId: string,
  skillTagId: string | number,
  catalog: CombatSimEntityCatalog,
  locale: Locale,
): string {
  const tagStr = String(skillTagId);
  const en = catalog.enemies.find((e) => e.enemyId === enemyId);
  const mv = en?.moves.find((m) => String(m.skillTagId) === tagStr);
  const zh = isZhLocale(locale);
  if (mv) {
    const raw = zh ? mv.labels.zh : mv.labels.en;
    return raw.replace(/\s*\([^)]*\)\s*$/, '').trim() || (zh ? '敌方招式' : 'Enemy Move');
  }
  return zh ? `敌方招式 #${tagStr.slice(-2)}` : `Move #${tagStr.slice(-2)}`;
}

const EXACT_SUMMON_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  ArgosRogue: ['尔阔·奇袭召唤', 'Argos Chain Summon'],
  ArgosUltimate: ['尔阔·绝技领域', 'Argos Ult Field'],
  Argos_BuffArea_EnhancedE: ['尔阔·强化增益领域', 'Argos Enhanced Field'],
  AshleyBurnAll: ['厄什栗·烈焰全燃', 'Ashley Inferno Burst'],
  AshleyFireRing: ['厄什栗·烈焰火环', 'Ashley Fire Ring'],
  AshleyUltBoomDamage: ['厄什栗·淬火终爆', 'Ashley Ult Detonation'],
  Cordelia_Saw: ['考狄莱·回旋电锯', 'Cordelia Sawblade'],
  Cordelia_SawSingle: ['考狄莱·单体电锯', 'Cordelia Single Saw'],
  Cynthia_Baguette: ['馨西亚·法棍打击', 'Cynthia Baguette'],
  Cynthia_BottleFlyer: ['馨西亚·糖瓶飞碟', 'Cynthia Bottle Flyer'],
  Cynthia_BottleFlyer_3: ['馨西亚·三联糖瓶', 'Cynthia Triple Bottle'],
  Cynthia_MoonFlyer: ['馨西亚·弯月飞碟', 'Cynthia Moon Flyer'],
  Cynthia_MoonFlyer_2: ['馨西亚·强化弯月', 'Cynthia Moon Flyer II'],
  Cynthia_MoonFlyer_Rouge: ['馨西亚·奇袭弯月', 'Cynthia Chain Moon'],
  Cynthia_MoonFlyer_Rush: ['馨西亚·突进弯月', 'Cynthia Rush Moon'],
  Cynthia_SlingFlyer_Red: ['馨西亚·红糖弹射', 'Cynthia Red Flyer'],
  Cynthia_SlingFlyer_TriColor: ['馨西亚·三色弹射', 'Cynthia Tricolor Flyer'],
  Cynthia_SlingFlyer_Yellow: ['馨西亚·黄糖弹射', 'Cynthia Yellow Flyer'],
  FaessyGravityField: ['法索·重力场', 'Firtho Gravity Field'],
  FaessyGrenade: ['法索·重力手雷', 'Firtho Grenade'],
  FaessyGrenade_Ultimate: ['法索·绝技重雷', 'Firtho Ult Grenade'],
  GratiaSpear: ['库拉蒂·圣枪投掷', 'Gratia Holy Spear'],
  GrimmConstellation_3_Boom: ['格林·三命爆破', 'Grimm C3 Detonation'],
  Grimm_Trap_Grenade: ['格林·陷阱手雷', 'Grimm Trap Grenade'],
  GunaBullet2: ['古科·特种弹幕', 'Gucia Special Round'],
  HuginGravityBullet: ['海基·重力弹', 'Hugin Gravity Shot'],
  HuginGravityField: ['海基·重力场', 'Hugin Gravity Field'],
  HuginGravityFieldPlus: ['海基·强化重力场', 'Hugin Gravity Field+'],
  LisaBear: ['阿芙·发条小熊', 'Alf Bear Plush'],
  Morgane_Ultimate_Tree: ['摩戈·绝技圣树', 'Morgane Sacred Tree'],
  Morgane_Ultimate_Tree_Rogue: ['摩戈·奇袭圣树', 'Morgane Chain Tree'],
  MuninGravityBullet: ['雾宁·重力弹', 'Munin Gravity Shot'],
  MuninGravityField: ['雾宁·重力场', 'Munin Gravity Field'],
  MuninGravityFieldPlus: ['雾宁·强化重力场', 'Munin Gravity Field+'],
  RosyFlower: ['红蔷薇·蔷薇花蕊', 'Red Rose Bloom'],
  Tinsley_ExplodedNail: ['汀思黎·爆裂钉', 'Tinsley Blast Nail'],
};

export function formatSummonDisplayName(summonId: string, locale: Locale): string {
  const zh = isZhLocale(locale);
  const exact = EXACT_SUMMON_NAMES[summonId];
  if (exact) return zh ? exact[0] : exact[1];

  const enfM = summonId.match(/^Bentham_Enforcer(\d+)$/);
  if (enfM) return zh ? `边沁·执法官 #${Number(enfM[1])}` : `Bentham Enforcer #${Number(enfM[1])}`;
  const waveM = summonId.match(/^Bentham_IceWave(\d+)$/);
  if (waveM) return zh ? `边沁·寒冰波 #${Number(waveM[1])}` : `Bentham Ice Wave #${Number(waveM[1])}`;
  const dartM = summonId.match(/^Skink_Dart_(\d+)$/);
  if (dartM) return zh ? `蓝舌·毒镖 #${Number(dartM[1])}` : `Skink Dart #${Number(dartM[1])}`;
  if (summonId.startsWith('Grimm_Focus_')) {
    return zh ? '格林·蓄力药瓶' : 'Grimm Focus Flask';
  }
  if (summonId.startsWith('Grimm_RushAtk_')) {
    return zh ? '格林·突进投掷' : 'Grimm Rush Throw';
  }
  if (summonId.startsWith('Grimm_ATK')) {
    return zh ? '格林·普攻投掷' : 'Grimm Projectile';
  }
  if (summonId.startsWith('Susan_')) {
    if (summonId.includes('Ult')) return zh ? '梭闪·绝技刃影' : 'Susan Ult Blade';
    if (summonId.includes('ChainSkill')) return zh ? '梭闪·奇袭刃影' : 'Susan Chain Blade';
    if (summonId.includes('ChargeE')) return zh ? '梭闪·蓄力战技刃' : 'Susan Charged Blade';
    if (summonId.includes('NormalE')) return zh ? '梭闪·战技刃影' : 'Susan Skill Blade';
    if (summonId.includes('Focus')) return zh ? '梭闪·蓄力刃影' : 'Susan Focus Blade';
    return zh ? '梭闪·刃影投射' : 'Susan Blade';
  }
  return zh ? '召唤物' : 'Summon';
}

export function formatMacroRoleLabel(role: string, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (role) {
    case 'opener': return zh ? '起手' : 'Opener';
    case 'burst': return zh ? '爆发' : 'Burst';
    case 'loop': return zh ? '循环' : 'Loop';
    case 'stun': return zh ? '破韧' : 'Breaker';
    case 'execute': return zh ? '处决' : 'Execute';
    case 'assist_chain': return zh ? '进攻辅助链' : 'Assist Chain';
    default: return role;
  }
}

export function formatCharRoleLabel(role: string, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (role) {
    case 'dps': return zh ? '主C输出' : 'DPS';
    case 'breaker': return zh ? '破韧' : 'Breaker';
    case 'resonance': return zh ? '谐振' : 'Resonance';
    case 'support': return zh ? '辅助' : 'Support';
    case 'sustain': return zh ? '生存' : 'Sustain';
    default: return role;
  }
}

export function formatSearchStageLabel(stage: string, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (stage) {
    case 'analyzing': return zh ? '分析连招' : 'Analyzing';
    case 'generating': return zh ? '生成候选' : 'Generating';
    case 'coarse': return zh ? '粗排初筛' : 'Coarse Screening';
    case 'refining': return zh ? '精细推演' : 'Refining';
    case 'compacting': return zh ? '60FPS 压榨' : '60FPS Compacting';
    case 'pairing': return zh ? '双队互斥配对' : 'Dual Pairing';
    case 'hints': return zh ? '养成建议分析' : 'Upgrade Analysis';
    case 'done': return zh ? '已完成' : 'Done';
    default: return stage;
  }
}

export function formatMissingResourceKind(kind: string | undefined, locale: Locale): string {
  const zh = isZhLocale(locale);
  switch (kind) {
    case 'PermanentLiquid': return zh ? '绝技充能' : 'Ult Charge';
    case 'ReactorEnergy': return zh ? '反应釜能量' : 'Reactor Energy';
    case 'TeamStamina': return zh ? '团队耐力' : 'Team Stamina';
    case 'Depot': return zh ? '专属资源' : 'Special Resource';
    default: return '';
  }
}

export function formatCritPolicyLabel(
  critPolicy: string | undefined,
  strings: CombatSimStrings,
): string {
  switch (critPolicy) {
    case 'forced_non_crit': return strings.critPolicyForcedNonCrit;
    case 'forced_crit': return strings.critPolicyForcedCrit;
    case 'expected_value': return strings.critPolicyExpected;
    case 'rng': return strings.critPolicyRng;
    default: return strings.critPolicyForcedNonCrit;
  }
}

export function formatClockModeShort(
  clockMode: string | undefined,
  strings: CombatSimStrings,
): string {
  return clockMode === 'ideal_60hz'
    ? strings.exportClockIdeal60Short
    : strings.exportClockEngineTickShort;
}

export function formatRotationModeShort(
  rotationMode: string | undefined,
  strings: CombatSimStrings,
): string {
  switch (rotationMode) {
    case 'repeatable': return strings.rotModeRepeatable;
    case 'opening_cycle': return strings.rotModeOpeningCycle;
    case 'kill': return strings.rotModeKill;
    default: return strings.rotModeSingle;
  }
}
