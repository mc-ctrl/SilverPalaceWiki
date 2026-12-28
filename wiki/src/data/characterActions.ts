/**
 * 角色攻击侧元数据、公开脱敏分片投影与动作时间轴纯函数 / 类型契约
 * （无 Node 专属依赖，供 Astro、构建脚本、浏览器运行时与单测共用）
 */

export type ActionTimeUnit = 'frame' | 'ms';

export type AttackSourceKind =
  | 'direct_hit'
  | 'summon_spawn'
  | 'affix_extra'
  | 'buff_dot'
  | 'tag_window'
  | 'custom_process'
  | 'cross_table_clue'
  | 'orphan_asset'
  | 'unresolved';

export type ActionSkillTypeKey =
  | 'base'
  | 'focus'
  | 'skill'
  | 'chain'
  | 'ult'
  | 'exec'
  | 'step'
  | 'block'
  | 'pdodge'
  | 'counter'
  | 'other';

export type ActionQualifierTag =
  | 'dir_f'
  | 'dir_b'
  | 'dir_l'
  | 'dir_r'
  | 'dir_i'
  | 'air'
  | 'ground'
  | 'dash'
  | 'ready'
  | 'hold'
  | 'reload'
  | 'strafe'
  | 'counter'
  | 'follow'
  | 'defuse_heavy'
  | 'auto'
  | 'chain_in'
  | 'chain_out'
  | 'solo'
  | 'enhanced'
  | 'variant'
  | 'story'
  | 'showcase'
  | 'idle';

export type InputKeyCode = 'lmb' | 'rmb' | 'e' | 'q' | 'shift' | 'move' | 'auto';
export type InputTriggerCode = 'press' | 'release' | 'hold' | 'auto';

export type CoaxialWindowKind =
  | 'coaxial_trigger'
  | 'switch_cond'
  | 'marking'
  | 'auto_timescale'
  | 'no_hit_mark'
  | 'forbid_return'
  | 'free_chain'
  | 'free_support'
  | 'other';

export type TransitionCondKind =
  | 'timeout'
  | 'fire_interval'
  | 'command'
  | 'hit_check'
  | 'coaxial_state'
  | 'out_of_combat'
  | 'complex'
  | 'state_flag'
  | 'special_flag'
  | 'exec_pre'
  | 'focus_check'
  | 'pre_sim'
  | 'random_branch'
  | 'range_check'
  | 'team_res'
  | 'other';

export interface ActionTitleSpec {
  skill_type: ActionSkillTypeKey;
  tags: ActionQualifierTag[];
  seq?: number;
  dup?: number;
}

export interface HitPriorityInfo {
  type: string;
  priority: number;
}

export interface SkillAttackInfo {
  attack_type: 'Melee' | 'Range' | string | null;
  strike_type: 'Strike' | 'Slash' | 'Pierce' | string | null;
  break_force: number | null;
  break_block: number | null;
  body_part_force: number | null;
  break_super_armor_normal: boolean | null;
  ground_hit: HitPriorityInfo | null;
  air_hit: HitPriorityInfo | null;
  lying_hit: HitPriorityInfo | null;
  is_charge_flag: boolean;
  can_be_defuse: boolean;
  enable_clash_trigger: boolean;
  clash_window_id: string | null;
  clash_break_force: number | null;
  clash_trigger_override: string | null;
  trigger_stagger: boolean;
  hitstop_self_sec: number | null;
  hitstop_target_sec: number | null;
  expect_hit_count: number | null;
}

export interface SkillAttackSourceRef {
  action_slug: string;
  state: string | null;
  start_frame: number | null;
  end_frame: number | null;
  kind: AttackSourceKind;
  summon_id?: string | null;
}

export interface SkillAttackSourceSummary {
  primary_kind: AttackSourceKind;
  kinds: AttackSourceKind[];
  event_count: number;
  action_refs: SkillAttackSourceRef[];
}

// ---- Raw WikiOutput shard types (build-time only; never shipped raw to public dist/) ----

export interface RawActionCommandDef {
  row: string;
  skill_id: string;
  group: string;
  key: string;
  trigger: string;
  action_slug?: string;
  need_tag?: number;
  space?: string;
  protect?: number;
  stick?: number;
  wait_combo?: boolean;
  break_combo?: boolean;
  res_type?: string;
  res_count?: number;
}

export interface RawActionAttackEvent {
  task: string;
  task_type: string;
  kind: AttackSourceKind;
  damage_id: number;
  start_frame: number | null;
  end_frame: number | null;
  summon_id: string | null;
  conditional: boolean;
  legacy_conflict: unknown;
}

export interface RawTenacitySegment {
  start: number;
  end: number;
  delta: number;
  effective: number;
  start_implicit: boolean;
  conditional: boolean;
  tasks: string[];
}

export interface RawDamageSubSegment {
  start: number;
  end: number;
  bp: number;
  pct: number;
  start_implicit: boolean;
  conditional: boolean;
  low_value_audit: boolean;
  tasks: string[];
}

export interface RawAtomicStateWindow {
  task: string;
  start_frame: number | null;
  end_frame: number | null;
  continue_sec: number;
  continue_frames: number;
  conditional: boolean;
}

export interface RawSimpleDefenseWindow {
  task: string;
  start_frame: number | null;
  end_frame: number | null;
  conditional: boolean;
  step_dodge?: boolean;
  body_state?: string | null;
  buff_ms?: number | null;
  check_break_tenacity?: boolean;
}

export interface RawCoaxialWindowEntry {
  task: string;
  type: string;
  type_implicit: boolean;
  start_frame: number | null;
  end_frame: number | null;
  continue_enable: boolean;
  forbid_elem_enough: boolean;
  forbid_elem_not_enough: boolean;
  conditional: boolean;
}

export interface RawStateTransitionEntry {
  task: string;
  task_type: string;
  target_state: string;
  start_frame: number | null;
  end_frame: number | null;
  summary: string;
  conditional: boolean;
  order: number | null;
}

export interface RawStateCancelPair {
  cmd: number;
  pre: boolean;
  pass: [number, number][];
  src?: string[];
}

export interface RawActionStateEntry {
  state: string;
  is_entry: boolean;
  horizon: number;
  timeout_frames: number[];
  notes: string[];
  attacks: RawActionAttackEvent[];
  poise_defense: {
    tenacity_segments: RawTenacitySegment[];
    damage_sub_segments: RawDamageSubSegment[];
    super_armor: RawAtomicStateWindow[];
    super_armor_normal: RawAtomicStateWindow[];
    invincible: RawAtomicStateWindow[];
    in_judgement: RawAtomicStateWindow[];
    dodge: RawSimpleDefenseWindow[];
    perfect_dodge: RawSimpleDefenseWindow[];
    pre_defuse: RawSimpleDefenseWindow[];
    defuse: RawSimpleDefenseWindow[];
    pre_block_defence: RawSimpleDefenseWindow[];
    un_towable: RawAtomicStateWindow[];
    lock_additive_hit: RawAtomicStateWindow[];
  };
  cancel_gates: {
    inoperable: [number, number][];
    set_invalid: [number, number][];
    move_cancel: [number, number][];
    un_switchable: [number, number][];
    can_combo: [number, number][];
    deny_pre: [number, number][];
    group_locks: Record<string, [number, number][]>;
    coaxial_windows: RawCoaxialWindowEntry[];
  };
  transitions: RawStateTransitionEntry[];
  cancel_pairs: RawStateCancelPair[];
  debug?: unknown;
}

export interface RawActionEntry {
  slug: string;
  runtime_stem: string;
  logic_code: string;
  skill_ids: string[];
  skill_types: string[];
  primary_skill_type: string;
  skill_group_id: string;
  default_entry_state: string;
  linked_damage_ids: number[];
  states: RawActionStateEntry[];
  debug?: unknown;
}

export interface RawAttackSourceDetail {
  kind: AttackSourceKind;
  action_slug?: string | null;
  state?: string | null;
  start_frame?: number | null;
  end_frame?: number | null;
  conditional?: boolean;
  buff_duration?: number | null;
  tick_interval?: number | null;
  interval_sec?: number | null;
  [k: string]: unknown;
}

export interface RawCharacterActionShard {
  schema_version: string;
  character_id: number;
  base_tenacity: number;
  fps: number;
  commands: RawActionCommandDef[];
  actions: RawActionEntry[];
  attack_sources: Record<string, RawAttackSourceDetail[]>;
  debug_attacks?: unknown;
}

// ---- Sanitized Public Client Shard Types (shipped to wiki/public/data/) ----

export interface ActionCommandDef {
  group: string;
  key: InputKeyCode;
  trigger: InputTriggerCode;
  action_key?: string;
  needs_tag?: boolean;
  ground_only?: boolean;
  protect?: number;
  res_type?: 'team_stamina';
  res_count?: number;
}

export interface ActionAttackEvent {
  kind: AttackSourceKind;
  damage_id: number;
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface TenacitySegment {
  start: number;
  end: number;
  delta: number;
  effective: number;
  start_implicit?: boolean;
  conditional?: boolean;
}

export interface DamageSubSegment {
  start: number;
  end: number;
  pct: number;
  start_implicit?: boolean;
  conditional?: boolean;
  low_value_audit?: boolean;
}

export interface AtomicStateWindow {
  start_frame: number | null;
  end_frame: number | null;
  continue_frames?: number;
  conditional?: boolean;
}

export interface SimpleDefenseWindow {
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
  has_judgement?: boolean;
}

export interface CoaxialWindowEntry {
  type: CoaxialWindowKind;
  start_frame: number | null;
  end_frame: number | null;
  forbid_elem_enough?: boolean;
  forbid_elem_not_enough?: boolean;
  conditional?: boolean;
}

export interface StateTransitionEntry {
  target_phase: number; // 0 = action end; > 0 = target phase number
  start_frame: number | null;
  end_frame: number | null;
  cond: TransitionCondKind;
  timeout_frame?: number;
  key?: InputKeyCode;
  conditional?: boolean;
  order?: number | null;
}

export interface StateCancelPair {
  cmd: number;
  pre?: boolean;
  pass: [number, number][];
}

export interface ActionStateEntry {
  phase: number;
  is_entry?: boolean;
  horizon: number;
  timeout_frames: number[];
  notes: string[];
  attacks: ActionAttackEvent[];
  poise_defense: {
    tenacity_segments: TenacitySegment[];
    damage_sub_segments: DamageSubSegment[];
    super_armor: AtomicStateWindow[];
    super_armor_normal: AtomicStateWindow[];
    invincible: AtomicStateWindow[];
    in_judgement: AtomicStateWindow[];
    dodge: SimpleDefenseWindow[];
    perfect_dodge: SimpleDefenseWindow[];
    pre_defuse: SimpleDefenseWindow[];
    defuse: SimpleDefenseWindow[];
    pre_block_defence: SimpleDefenseWindow[];
    un_towable: AtomicStateWindow[];
    lock_additive_hit: AtomicStateWindow[];
  };
  cancel_gates: {
    move_cancel: [number, number][];
    un_switchable: [number, number][];
    can_combo: [number, number][];
    group_locks: Record<string, [number, number][]>;
    coaxial_windows: CoaxialWindowEntry[];
  };
  transitions: StateTransitionEntry[];
  cancel_pairs: StateCancelPair[];
}

export interface ActionEntry {
  key: string; // neutral opaque key e.g. 'a1', 'a2'
  skill_type: ActionSkillTypeKey;
  title: ActionTitleSpec;
  group: string;
  linked_attacks: number[];
  states: ActionStateEntry[];
}

export interface AttackSourceDetail {
  kind: AttackSourceKind;
  action_key?: string;
  phase?: number;
  start_frame?: number | null;
  end_frame?: number | null;
  conditional?: boolean;
  buff_duration?: number | null;
  tick_interval?: number | null;
  interval_sec?: number | null;
}

export interface CharacterActionShard {
  schema_version: string;
  character_id: number;
  base_tenacity: number;
  fps: number;
  commands: ActionCommandDef[];
  actions: ActionEntry[];
  attack_sources: Record<string, AttackSourceDetail[]>;
}

export interface CharacterActionsIndexCharSummary {
  character_id: number;
  base_tenacity: number;
  action_count: number;
  state_count: number;
  poise_action_count: number;
  coaxial_action_count: number;
  cancel_pair_count: number;
  attack_count: number;
}

export interface CharacterActionsIndex {
  _meta: {
    schema_version: string;
    generated_at: string;
    description: string;
    source_files: string[];
  };
  fps: number;
  hit_type_priority: Record<string, number>;
  stats: {
    character_count: number;
    attack_count: number;
    attack_info_matched: number;
    attack_effect_matched: number;
    action_count: number;
    state_count: number;
    cancel_pair_count: number;
    primary_source_kind_counts: Record<string, number>;
    audit_counts: Record<string, unknown>;
    characters: Record<string, CharacterActionsIndexCharSummary>;
  };
}

export interface ActionDirectoryEntry {
  key: string;
  skill_type: ActionSkillTypeKey;
  title: ActionTitleSpec;
  group: string;
  linked_attacks: number[];
}

export const CONFIG_FPS = 60;

export const SKILL_TYPE_ORDER: ActionSkillTypeKey[] = [
  'base',
  'focus',
  'skill',
  'chain',
  'ult',
  'exec',
  'step',
  'block',
  'pdodge',
  'counter',
  'other',
];

const RAW_SKILL_TYPE_MAP: Record<string, ActionSkillTypeKey> = {
  SkillType_BaseAttack: 'base',
  SkillType_FocusAttack: 'focus',
  SkillType_Skill: 'skill',
  SkillType_ChainSkill: 'chain',
  SkillType_Ultimate: 'ult',
  SkillType_Execution: 'exec',
  SkillType_Step: 'step',
  SkillType_Block: 'block',
  SkillType_PerfectDodgeAttack: 'pdodge',
  SkillType_CounterAttack: 'counter',
  SkillType_None: 'other',
};

export function normalizeSkillType(raw: string | null | undefined): ActionSkillTypeKey {
  if (!raw) return 'other';
  return RAW_SKILL_TYPE_MAP[raw] ?? 'other';
}

const RAW_KEY_MAP: Record<string, InputKeyCode> = {
  LK_Key_Mouse0: 'lmb',
  LK_Key_Mouse1: 'rmb',
  LK_Key_E: 'e',
  LK_Key_Q: 'q',
  LK_Key_LeftShift: 'shift',
  LK_Move: 'move',
  LK_None: 'auto',
};

export function normalizeInputKey(raw: string | null | undefined): InputKeyCode {
  if (!raw) return 'auto';
  return RAW_KEY_MAP[raw] ?? 'auto';
}

const RAW_TRIGGER_MAP: Record<string, InputTriggerCode> = {
  Pressed: 'press',
  Released: 'release',
  Hold: 'hold',
  None: 'auto',
};

export function normalizeInputTrigger(raw: string | null | undefined): InputTriggerCode {
  if (!raw) return 'auto';
  return RAW_TRIGGER_MAP[raw] ?? 'auto';
}

const RAW_COAXIAL_MAP: Record<string, CoaxialWindowKind> = {
  CoaxialTrigger: 'coaxial_trigger',
  ChangeCharacterTrigger: 'switch_cond',
  MarkingDuration: 'marking',
  AutoTimeScale: 'auto_timescale',
  NoHitMark: 'no_hit_mark',
  ForbidCoaxialReturn: 'forbid_return',
  FreeChainSkill: 'free_chain',
  FreeSupportSkill: 'free_support',
};

export function normalizeCoaxialType(raw: string | null | undefined): CoaxialWindowKind {
  if (!raw) return 'other';
  return RAW_COAXIAL_MAP[raw] ?? 'other';
}

export function parseStatePhase(rawState: string | null | undefined): number {
  if (!rawState) return 0;
  if (rawState === 'Finish') return 0;
  const m = /^State(\d+)$/i.exec(rawState.trim());
  return m ? Number(m[1]) : 0;
}

export function parseTransitionCondition(rawSummary: string | null | undefined): {
  cond: TransitionCondKind;
  timeout_frame?: number;
  key?: InputKeyCode;
} {
  const s = (rawSummary || '').trim();
  if (!s) return { cond: 'other' };
  const tm = /^TimeOut\s+F(\d+)$/i.exec(s);
  if (tm) return { cond: 'timeout', timeout_frame: Number(tm[1]) };
  if (s === 'FireIntervalTimeOut') return { cond: 'fire_interval' };
  const cm = /^CommandCheck\(([^)]+)\)$/.exec(s);
  if (cm) return { cond: 'command', key: normalizeInputKey(cm[1]) };
  if (s === 'CommandCheck') return { cond: 'command' };
  if (s === 'AttackEventCheck' || s === 'CheckMatchedFieldAttackHit') return { cond: 'hit_check' };
  if (s === 'CheckCoaxialState_Condition') return { cond: 'coaxial_state' };
  if (s === 'CheckOutFight') return { cond: 'out_of_combat' };
  if (s.startsWith('ComplexCondition')) return { cond: 'complex' };
  if (s.startsWith('DepotCheck')) return { cond: 'state_flag' };
  if (s.startsWith('SpecialTag')) return { cond: 'special_flag' };
  if (s === 'ExecutePreCheck') return { cond: 'exec_pre' };
  if (s === 'FocusCheck') return { cond: 'focus_check' };
  if (s === 'ListenPreFieldSimulation') return { cond: 'pre_sim' };
  if (s === 'RandomRedirector_Condition') return { cond: 'random_branch' };
  if (s.startsWith('RangeCheck')) return { cond: 'range_check' };
  if (s === 'TeamResMonitor') return { cond: 'team_res' };
  return { cond: 'other' };
}

/**
 * 将原始动作代号纯规则映射为脱敏语义标签（绝不保留任何内部代号/拼写错误/项目词）
 */
export function classifyActionTitle(
  rawLogicCode: string,
  rawSkillType: string,
): ActionTitleSpec {
  const skillType = normalizeSkillType(rawSkillType);
  const lc = (rawLogicCode || '').trim();
  const low = lc.toLowerCase();
  const tokens = low.split(/[_\-\s]+/).filter(Boolean);
  const tokenSet = new Set(tokens);

  const tags: ActionQualifierTag[] = [];
  const addTag = (t: ActionQualifierTag) => {
    if (!tags.includes(t)) tags.push(t);
  };

  // Special mode / variant (covers Rogue/Rouge/BD_A/BD_B cleanly)
  if (low.includes('rogue') || low.includes('rouge') || tokenSet.has('bd')) {
    addTag('variant');
  }
  if (low.includes('enhanced') || low.includes('super')) {
    addTag('enhanced');
  }

  // Context & action posture
  if (low.includes('story')) addTag('story');
  if (low.includes('showing')) addTag('showcase');
  if (low.includes('chainin')) addTag('chain_in');
  if (low.includes('chainout')) addTag('chain_out');
  if (low.includes('solo')) addTag('solo');
  if (low.includes('reload')) addTag('reload');
  if (low.includes('strafe') || low.includes('shoot')) addTag('strafe');
  if (low.includes('rush') || low.includes('dash') || low.includes('slide') || low.includes('rolling')) {
    addTag('dash');
  }
  if (low.includes('ready') || /(?:^|_)pre(?:$|_|fd)/i.test(lc)) addTag('ready');
  if (low.includes('hold')) addTag('hold');
  if (low.includes('idle')) addTag('idle');
  if (low.includes('auto')) addTag('auto');
  if (low.includes('follow')) addTag('follow');
  if (
    (skillType === 'block' || low.includes('stepcounter')) &&
    (low.includes('special') || low.includes('heavy') || tokenSet.has('sp'))
  ) {
    addTag('defuse_heavy');
  } else if (low.includes('counter') && skillType !== 'counter' && skillType !== 'block') {
    addTag('counter');
  }

  // Spatial posture
  if (tokenSet.has('air') || low.endsWith('air')) addTag('air');
  if (tokenSet.has('stand') || tokenSet.has('ground') || low.endsWith('stand')) addTag('ground');

  // Directions (for dodges / step counters / directional parries)
  if (tokenSet.has('f')) addTag('dir_f');
  else if (tokenSet.has('b')) addTag('dir_b');
  else if (tokenSet.has('l')) addTag('dir_l');
  else if (tokenSet.has('r')) addTag('dir_r');
  else if (tokenSet.has('i') || low.includes('inplace')) addTag('dir_i');

  // Clean stage / segment number (ignore weapon model numbers like P08 and level tags like L0/L3)
  let seq: number | undefined;
  const cleaned = lc.replace(/P08/gi, '').replace(/L\d+/gi, '').replace(/From\d+/gi, '');
  const seqMatch =
    /(?:Attack|Execution|Skill|Combo|Chain|Ultimate|Counter|Follow)(\d{1,2})/i.exec(cleaned) ||
    /_(\d{1,2})(?:$|_)/.exec(cleaned);
  if (seqMatch) {
    const n = Number(seqMatch[1]);
    if (Number.isFinite(n) && n >= 1 && n <= 12) seq = n;
  }

  const spec: ActionTitleSpec = { skill_type: skillType, tags };
  if (seq != null) spec.seq = seq;
  return spec;
}

/**
 * 为角色所有动作生成确定性脱敏索引与消歧序号（SSR 与 build-static-data 共用，保证 key 100% 一致）
 */
export function buildActionSlugDirectory(
  rawShard: Pick<RawCharacterActionShard, 'actions'>,
): Map<string, ActionDirectoryEntry> {
  const dir = new Map<string, ActionDirectoryEntry>();
  const prelim = rawShard.actions.map((act, idx) => {
    const title = classifyActionTitle(act.logic_code, act.primary_skill_type);
    const sig = `${title.skill_type}|${title.tags.join(',')}|${title.seq ?? ''}|${act.linked_damage_ids.join(',')}`;
    return { act, key: `a${idx + 1}`, title, sig };
  });

  const sigCounts = new Map<string, number>();
  for (const item of prelim) {
    sigCounts.set(item.sig, (sigCounts.get(item.sig) ?? 0) + 1);
  }
  const sigSeen = new Map<string, number>();
  for (const item of prelim) {
    const total = sigCounts.get(item.sig) ?? 1;
    if (total > 1) {
      const n = (sigSeen.get(item.sig) ?? 0) + 1;
      sigSeen.set(item.sig, n);
      item.title.dup = n;
    }
    dir.set(item.act.slug, {
      key: item.key,
      skill_type: item.title.skill_type,
      title: item.title,
      group: item.act.skill_group_id || '',
      linked_attacks: [...item.act.linked_damage_ids],
    });
  }
  return dir;
}

/**
 * 将内部 WikiOutput 分片投影为完全脱敏的公开前端分片（剔除全部调试线索、内部类名、资产名与表名）
 */
export function sanitizeCharacterActionShard(raw: RawCharacterActionShard): CharacterActionShard {
  const slugDir = buildActionSlugDirectory(raw);

  const commands: ActionCommandDef[] = raw.commands.map((c) => {
    const out: ActionCommandDef = {
      group: c.group || '',
      key: normalizeInputKey(c.key),
      trigger: normalizeInputTrigger(c.trigger),
    };
    if (c.action_slug) {
      const entry = slugDir.get(c.action_slug);
      if (entry) out.action_key = entry.key;
    }
    if (c.need_tag != null && c.need_tag !== 0) out.needs_tag = true;
    if (c.space === 'OnGround') out.ground_only = true;
    if (c.protect != null && c.protect > 0) out.protect = c.protect;
    if (c.res_type === 'TeamStamina' && c.res_count != null) {
      out.res_type = 'team_stamina';
      out.res_count = c.res_count;
    }
    return out;
  });

  const mapAtomic = (list: RawAtomicStateWindow[]): AtomicStateWindow[] =>
    list.map((w) => {
      const out: AtomicStateWindow = {
        start_frame: w.start_frame,
        end_frame: w.end_frame,
      };
      if (w.continue_frames && w.continue_frames > 0) out.continue_frames = w.continue_frames;
      if (w.conditional) out.conditional = true;
      return out;
    });

  const mapDefense = (list: RawSimpleDefenseWindow[]): SimpleDefenseWindow[] =>
    list.map((w) => {
      const out: SimpleDefenseWindow = {
        start_frame: w.start_frame,
        end_frame: w.end_frame,
      };
      if (w.conditional) out.conditional = true;
      if (w.body_state === 'InJudgement') out.has_judgement = true;
      return out;
    });

  const actions: ActionEntry[] = raw.actions.map((act) => {
    const entry = slugDir.get(act.slug)!;
    const states: ActionStateEntry[] = act.states.map((st) => {
      const phase = parseStatePhase(st.state);
      const outSt: ActionStateEntry = {
        phase,
        horizon: st.horizon,
        timeout_frames: st.timeout_frames,
        notes: st.notes,
        attacks: st.attacks.map((a) => {
          const outA: ActionAttackEvent = {
            kind: a.kind,
            damage_id: a.damage_id,
            start_frame: a.start_frame,
            end_frame: a.end_frame,
          };
          if (a.conditional) outA.conditional = true;
          return outA;
        }),
        poise_defense: {
          tenacity_segments: st.poise_defense.tenacity_segments.map((seg) => {
            const outS: TenacitySegment = {
              start: seg.start,
              end: seg.end,
              delta: seg.delta,
              effective: seg.effective,
            };
            if (seg.start_implicit) outS.start_implicit = true;
            if (seg.conditional) outS.conditional = true;
            return outS;
          }),
          damage_sub_segments: st.poise_defense.damage_sub_segments.map((seg) => {
            const outS: DamageSubSegment = {
              start: seg.start,
              end: seg.end,
              pct: seg.pct,
            };
            if (seg.start_implicit) outS.start_implicit = true;
            if (seg.conditional) outS.conditional = true;
            if (seg.low_value_audit) outS.low_value_audit = true;
            return outS;
          }),
          super_armor: mapAtomic(st.poise_defense.super_armor),
          super_armor_normal: mapAtomic(st.poise_defense.super_armor_normal),
          invincible: mapAtomic(st.poise_defense.invincible),
          in_judgement: mapAtomic(st.poise_defense.in_judgement),
          dodge: mapDefense(st.poise_defense.dodge),
          perfect_dodge: mapDefense(st.poise_defense.perfect_dodge),
          pre_defuse: mapDefense(st.poise_defense.pre_defuse),
          defuse: mapDefense(st.poise_defense.defuse),
          pre_block_defence: mapDefense(st.poise_defense.pre_block_defence),
          un_towable: mapAtomic(st.poise_defense.un_towable),
          lock_additive_hit: mapAtomic(st.poise_defense.lock_additive_hit),
        },
        cancel_gates: {
          move_cancel: st.cancel_gates.move_cancel,
          un_switchable: st.cancel_gates.un_switchable,
          can_combo: st.cancel_gates.can_combo,
          group_locks: st.cancel_gates.group_locks,
          coaxial_windows: st.cancel_gates.coaxial_windows.map((cw) => {
            const outCw: CoaxialWindowEntry = {
              type: normalizeCoaxialType(cw.type),
              start_frame: cw.start_frame,
              end_frame: cw.end_frame,
            };
            if (cw.forbid_elem_enough) outCw.forbid_elem_enough = true;
            if (cw.forbid_elem_not_enough) outCw.forbid_elem_not_enough = true;
            if (cw.conditional) outCw.conditional = true;
            return outCw;
          }),
        },
        transitions: st.transitions.map((tr) => {
          const parsed = parseTransitionCondition(tr.summary);
          const outTr: StateTransitionEntry = {
            target_phase: parseStatePhase(tr.target_state),
            start_frame: tr.start_frame,
            end_frame: tr.end_frame,
            cond: parsed.cond,
          };
          if (parsed.timeout_frame != null) outTr.timeout_frame = parsed.timeout_frame;
          if (parsed.key) outTr.key = parsed.key;
          if (tr.conditional) outTr.conditional = true;
          if (tr.order != null) outTr.order = tr.order;
          return outTr;
        }),
        cancel_pairs: st.cancel_pairs.map((cp) => {
          const outCp: StateCancelPair = {
            cmd: cp.cmd,
            pass: cp.pass,
          };
          if (cp.pre) outCp.pre = true;
          return outCp;
        }),
      };
      if (st.is_entry) outSt.is_entry = true;
      return outSt;
    });

    return {
      key: entry.key,
      skill_type: entry.skill_type,
      title: entry.title,
      group: entry.group,
      linked_attacks: entry.linked_attacks,
      states,
    };
  });

  const attack_sources: Record<string, AttackSourceDetail[]> = {};
  for (const [did, list] of Object.entries(raw.attack_sources)) {
    const dedup = new Map<string, AttackSourceDetail>();
    for (const s of list) {
      const outS: AttackSourceDetail = { kind: s.kind };
      if (s.action_slug) {
        const entry = slugDir.get(s.action_slug);
        if (entry) outS.action_key = entry.key;
      }
      const ph = parseStatePhase(s.state);
      if (ph > 0) outS.phase = ph;
      if (s.start_frame !== undefined) outS.start_frame = s.start_frame;
      if (s.end_frame !== undefined) outS.end_frame = s.end_frame;
      if (s.conditional) outS.conditional = true;
      if (s.buff_duration != null) outS.buff_duration = s.buff_duration;
      if (s.tick_interval != null) outS.tick_interval = s.tick_interval;
      if (s.interval_sec != null) outS.interval_sec = s.interval_sec;

      const sig = JSON.stringify(outS);
      if (!dedup.has(sig)) dedup.set(sig, outS);
    }
    attack_sources[did] = Array.from(dedup.values());
  }

  return {
    schema_version: raw.schema_version,
    character_id: raw.character_id,
    base_tenacity: raw.base_tenacity,
    fps: raw.fps,
    commands,
    actions,
    attack_sources,
  };
}

/** 构造脱敏后的可读动作显示名（结合已本地化的关联攻击名与语义修饰标签） */
export function formatActionTitle(
  spec: ActionTitleSpec,
  linkedAttackNames: string[],
  skillTypes: Record<string, string>,
  qualifierLabels: Record<string, string>,
  seqFmt: string,
): string {
  const uniqNames: string[] = [];
  for (const n of linkedAttackNames) {
    const t = n.trim();
    if (t && !uniqNames.includes(t)) uniqNames.push(t);
  }
  const typeLabel = skillTypes[spec.skill_type] ?? spec.skill_type;
  const qualParts = spec.tags.map((t) => qualifierLabels[t] ?? '').filter(Boolean);

  let base = '';
  if (uniqNames.length > 0) {
    base = uniqNames.length <= 2 ? uniqNames.join(' / ') : `${uniqNames[0]} +${uniqNames.length - 1}`;
  } else if (qualParts.length > 0) {
    base = qualParts.join(' · ');
  } else {
    base = typeLabel;
  }

  const extras: string[] = [];
  if (uniqNames.length > 0 && qualParts.length > 0) {
    extras.push(...qualParts);
  }
  if (spec.seq != null && !base.includes(String(spec.seq))) {
    extras.push(seqFmt.replace('{n}', String(spec.seq)));
  }

  let result = extras.length > 0 ? `${base} · ${extras.join(' · ')}` : base;
  if (spec.dup != null && spec.dup > 0) {
    result = `${result} #${spec.dup}`;
  }
  return result;
}

/** 60 Hz 帧数换算毫秒（四舍五入至整毫秒，与 12F = 200ms、17F = 283ms 对齐） */
export function frameToMs(frame: number, fps = CONFIG_FPS): number {
  return Math.round((frame * 1000) / fps);
}

/** 格式化单帧/单时刻 */
export function formatFrameValue(frame: number, unit: ActionTimeUnit, fps = CONFIG_FPS): string {
  return unit === 'ms' ? `${frameToMs(frame, fps)}ms` : `F${frame}`;
}

/**
 * 格式化半开区间 [a, b)：
 * - 省略 startFrame（null）默认自 0 起，带 * 标明默认起点
 * - 严禁对 end - start 擅自 +1
 */
export function formatFrameRange(
  startFrame: number | null | undefined,
  endFrame: number | null | undefined,
  unit: ActionTimeUnit = 'frame',
  implicitOverride?: boolean,
  fps = CONFIG_FPS,
): string {
  const isImplicit = implicitOverride ?? (startFrame == null);
  const a = startFrame == null ? 0 : startFrame;
  const b = endFrame == null ? a : endFrame;
  const star = isImplicit ? '*' : '';
  if (unit === 'ms') {
    return `[${frameToMs(a, fps)}${star}, ${frameToMs(b, fps)})ms`;
  }
  return `[${a}${star}, ${b})`;
}

export function formatRangesList(
  ranges: Array<[number, number]>,
  unit: ActionTimeUnit = 'frame',
  emptyLabel = '—',
  fps = CONFIG_FPS,
): string {
  if (!ranges || ranges.length === 0) return emptyLabel;
  return ranges.map(([a, b]) => formatFrameRange(a, b, unit, false, fps)).join(' ');
}

export interface TrackBarGeometry {
  leftPct: number;
  widthPct: number;
  continueLeftPct: number;
  continueWidthPct: number;
  clipped: boolean;
}

export function computeTrackBarGeometry(
  startFrame: number | null | undefined,
  endFrame: number | null | undefined,
  horizon: number,
  continueFrames = 0,
): TrackBarGeometry {
  const safeHorizon = Math.max(1, horizon, endFrame ?? 0, (endFrame ?? 0) + continueFrames);
  const a = Math.max(0, startFrame == null ? 0 : startFrame);
  const b = Math.max(a, endFrame == null ? a : endFrame);
  const leftPct = Math.min(100, (a / safeHorizon) * 100);
  const rawWidth = ((b - a) / safeHorizon) * 100;
  const widthPct = b > a ? Math.max(1.2, Math.min(100 - leftPct, rawWidth)) : 0;
  const continueLeftPct = Math.min(100, (b / safeHorizon) * 100);
  const rawCont = continueFrames > 0 ? (continueFrames / safeHorizon) * 100 : 0;
  const continueWidthPct =
    continueFrames > 0 ? Math.max(1.2, Math.min(100 - continueLeftPct, rawCont)) : 0;
  return {
    leftPct: Number(leftPct.toFixed(3)),
    widthPct: Number(widthPct.toFixed(3)),
    continueLeftPct: Number(continueLeftPct.toFixed(3)),
    continueWidthPct: Number(continueWidthPct.toFixed(3)),
    clipped: b + continueFrames > Math.max(1, horizon),
  };
}

export interface StatePoiseSummary {
  maxTenacity: number;
  maxTenacityDelta: number;
  hasSuperArmor: boolean;
  hasSuperArmorNormal: boolean;
  hasInvincible: boolean;
  hasInJudgement: boolean;
  maxDamageSubPct: number;
  hasDefenseWindow: boolean;
}

export function summarizeStatePoise(
  poise: ActionStateEntry['poise_defense'] | RawActionStateEntry['poise_defense'],
  baseTenacity = 20,
): StatePoiseSummary {
  let maxTenacity = baseTenacity;
  let maxTenacityDelta = 0;
  for (const seg of poise.tenacity_segments) {
    if (seg.effective > maxTenacity) maxTenacity = seg.effective;
    if (seg.delta > maxTenacityDelta) maxTenacityDelta = seg.delta;
  }
  let maxDamageSubPct = 0;
  for (const seg of poise.damage_sub_segments) {
    if (seg.pct > maxDamageSubPct) maxDamageSubPct = seg.pct;
  }
  return {
    maxTenacity,
    maxTenacityDelta,
    hasSuperArmor: poise.super_armor.length > 0,
    hasSuperArmorNormal: poise.super_armor_normal.length > 0,
    hasInvincible: poise.invincible.length > 0,
    hasInJudgement: poise.in_judgement.length > 0,
    maxDamageSubPct,
    hasDefenseWindow:
      poise.dodge.length > 0 ||
      poise.perfect_dodge.length > 0 ||
      poise.pre_defuse.length > 0 ||
      poise.defuse.length > 0 ||
      poise.pre_block_defence.length > 0,
  };
}

/** 格式化打断力/破防整数或小数（去尾零） */
export function formatCompactNum(val: number | null | undefined, unset = '—'): string {
  if (val == null || !Number.isFinite(val)) return unset;
  if (Number.isInteger(val)) return val.toLocaleString('en-US');
  return Number(val.toFixed(4)).toLocaleString('en-US');
}

export function isActionPoiseFeatured(action: ActionEntry): boolean {
  return action.states.some((s) => {
    const p = s.poise_defense;
    return (
      p.super_armor.length > 0 ||
      p.super_armor_normal.length > 0 ||
      p.invincible.length > 0 ||
      p.in_judgement.length > 0
    );
  });
}

export function isActionTenacityFeatured(action: ActionEntry): boolean {
  return action.states.some((s) => s.poise_defense.tenacity_segments.length > 0);
}

export function isActionCoaxialFeatured(action: ActionEntry): boolean {
  return action.states.some((s) =>
    s.cancel_gates.coaxial_windows.some(
      (w) => w.type === 'coaxial_trigger' || w.type === 'switch_cond',
    ),
  );
}
