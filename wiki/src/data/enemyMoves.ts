/**
 * 敌人招式、预警时间轴、攻击参数与 AI 场景变体公开脱敏分片投影与纯函数契约
 * （无 Node 专属依赖、无跨文件运行时导入，供 Astro、Node 构建脚本、浏览器与单测共用）
 */

export const CONFIG_FPS = 60;

export type ActionTimeUnit = 'frame' | 'ms';

export interface HitPriorityInfo {
  type: string;
  priority: number;
}

export interface TrackBarGeometry {
  leftPct: number;
  widthPct: number;
  continueLeftPct: number;
  continueWidthPct: number;
  clipped: boolean;
}

export function parseStatePhase(stateName: string | null | undefined): number {
  if (!stateName) return 0;
  const clean = stateName.includes('::') ? stateName.split('::').pop()! : stateName;
  if (clean === 'End' || clean === 'None') return 0;
  const m = /(\d+)$/.exec(clean);
  return m ? Number(m[1]) : 0;
}

export function frameToMs(frame: number, fps = CONFIG_FPS): number {
  return Math.round((frame * 1000) / fps);
}

export function formatFrameValue(frame: number, unit: ActionTimeUnit, fps = CONFIG_FPS): string {
  return unit === 'ms' ? `${frameToMs(frame, fps)}ms` : `F${frame}`;
}

export function formatFrameRange(
  startFrame: number | null | undefined,
  endFrame: number | null | undefined,
  unit: ActionTimeUnit = 'frame',
  implicitOverride?: boolean,
  fps = CONFIG_FPS,
): string {
  const isImplicit = implicitOverride ?? startFrame == null;
  const a = startFrame == null ? 0 : startFrame;
  const b = endFrame == null ? a : endFrame;
  const star = isImplicit ? '*' : '';
  if (unit === 'ms') {
    return `[${frameToMs(a, fps)}${star}, ${frameToMs(b, fps)})ms`;
  }
  return `[${a}${star}, ${b})`;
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

export function formatCompactNum(val: number | null | undefined, unset = '—'): string {
  if (val == null || !Number.isFinite(val)) return unset;
  if (Number.isInteger(val)) return val.toLocaleString('en-US');
  return Number(val.toFixed(4)).toLocaleString('en-US');
}

export type EnemyWarningColor = 'yellow' | 'red' | 'blue';
export type EnemyHitKind = 'direct_hit' | 'summon_spawn' | 'summon_entity' | 'special_event';
export type EnemyScenarioKind =
  | 'default'
  | 'boss_rush'
  | 'abyss'
  | 'arena'
  | 'world_level'
  | 'duel'
  | 'story'
  | 'custom';
export type EnemyMoveRole = 'attack' | 'projectile' | 'block' | 'parry' | 'special';
export type EditorialVerification = 'editorial_named' | 'video_verified';

export interface EnemyCounterattackGauge {
  cap: number;
  delay_sec: number;
  decay_per_sec: number;
  protect_sec: number;
  default_scale: number;
}

export interface EnemyAiSummary {
  positional_type: string;
  attack_interval_sec: number | null;
  max_tokens: number | null;
  aggression_priority: number | null;
  counterattack_gauge: EnemyCounterattackGauge | null;
}

export interface EnemyMoveAttackSummary {
  hit_count: number;
  scale_min: number | null;
  scale_max: number | null;
  source_attrs: string[];
  has_true_damage: boolean;
  has_zero_damage_hit: boolean;
  has_interval_multi_hit: boolean;
  has_same_team_effect: boolean;
  blood_types: string[];
  attack_types: string[];
  strike_types: string[];
  max_break_force: number | null;
  max_break_block: number | null;
  breaks_super_armor_normal: boolean;
  has_undefusable: boolean;
  can_clash: boolean;
  max_ground_hit: HitPriorityInfo | null;
  max_move_stun_sec: number | null;
  max_dodge_stun_sec: number | null;
  max_parry_stun_add: number;
  max_parry_bleed_add: number;
  special_tags: string[];
}

export interface EnemyMoveEditorial {
  verification: EditorialVerification;
  names: Record<string, string>;
  phase_tag?: string | null;
  visual_cue?: Record<string, string>;
  counter_note?: Record<string, string>;
}

// ---- Raw WikiOutput/enemy_moves/{id}.json types (build-time only; never shipped raw) ----

export interface RawEnemyWarning {
  type: string;
  start_frame: number | null;
  end_frame: number | null;
  from_composite?: boolean;
  conditional?: boolean;
  task?: string;
}

export interface RawEnemyHit {
  kind: EnemyHitKind;
  start_frame: number | null;
  end_frame: number | null;
  from_composite?: boolean;
  bgid?: number | null;
  legacy_id?: number | null;
  scale: number | null;
  flat_add?: number | null;
  scale_varies_by_level_audit?: boolean;
  damage_cal_type?: string | null;
  source_attr?: string | null;
  zero_damage_hidden?: boolean;
  blood_type?: string | null;
  blood_element?: number | null;
  attack_type?: string | null;
  strike_type?: string | null;
  break_force?: number | null;
  break_block?: number | null;
  body_part_force?: number | null;
  break_super_armor_normal?: boolean | null;
  ground_hit?: HitPriorityInfo | null;
  air_hit?: HitPriorityInfo | null;
  lying_hit?: HitPriorityInfo | null;
  is_charge_flag?: boolean;
  sweep?: boolean;
  can_be_defuse?: boolean | null;
  enable_clash_trigger?: boolean | null;
  trigger_stagger?: boolean | null;
  hitstop_self_sec?: number | null;
  hitstop_target_sec?: number | null;
  move_stun_sec?: number | null;
  dodge_stun_sec?: number | null;
  parry_stun_add?: number | null;
  parry_bleed_add?: number | null;
  light_bleed_energy?: number | null;
  stun_hit?: number | null;
  stun_ailment?: number | null;
  imbalance_add?: number | null;
  trace_frequency?: string | null;
  trace_interval_sec?: number | null;
  max_hit_count?: number | null;
  target_scope?: string | null;
  event_type?: string | null;
  has_traction?: boolean;
  target_buff_apply_id?: number | null;
  expect_hit_count?: number | null;
  summon_type?: string | null;
  summon_id?: string | null;
  task?: string;
}

export interface RawEnemyTenacitySeg {
  start: number;
  end: number;
  delta: number;
  effective: number | null;
  start_implicit?: boolean;
  is_vulnerable?: boolean;
  conditional?: boolean;
  tasks?: string[];
}

export interface RawEnemyDmgSubSeg {
  start: number;
  end: number;
  bp: number;
  pct: number;
  start_implicit?: boolean;
  conditional?: boolean;
  low_value_audit?: boolean;
  tasks?: string[];
}

export interface RawEnemyAtomicWin {
  task?: string;
  start_frame: number | null;
  end_frame: number | null;
  continue_sec?: number;
  continue_frames?: number;
  conditional?: boolean;
}

export interface RawEnemySimpleWin {
  task?: string;
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface RawEnemyBlockDefenseWin {
  task?: string;
  start_frame: number | null;
  end_frame: number | null;
  row_id?: number | null;
  defense_value?: number | null;
  duration_sec?: number | null;
  max_hit_count?: number | null;
  unhit_max_duration_sec?: number | null;
  block_tenacity?: number | null;
  receive_attack_types?: string[];
  immunity_elements?: string[];
  conditional?: boolean;
}

export interface RawEnemyCounterTask {
  task?: string;
  type: string;
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface RawEnemyTransition {
  task?: string;
  task_type?: string;
  target_state: string;
  start_frame: number | null;
  end_frame: number | null;
  cond: string;
  summary?: string;
  conditional?: boolean;
  order?: number | null;
}

export interface RawEnemyState {
  state: string;
  is_entry?: boolean;
  horizon: number;
  timeout_frames?: number[];
  warnings: RawEnemyWarning[];
  hits: RawEnemyHit[];
  poise_defense: {
    tenacity_segments: RawEnemyTenacitySeg[];
    damage_sub_segments: RawEnemyDmgSubSeg[];
    super_armor: RawEnemyAtomicWin[];
    super_armor_normal: RawEnemyAtomicWin[];
    invincible: RawEnemyAtomicWin[];
    in_judgement: RawEnemyAtomicWin[];
    lock_stun: RawEnemyAtomicWin[];
    lock_stun_value: RawEnemyAtomicWin[];
    stagger_lock: RawEnemySimpleWin[];
    block_defense: RawEnemyBlockDefenseWin[];
    un_towable: RawEnemyAtomicWin[];
    lock_additive_hit: RawEnemyAtomicWin[];
    counter_tasks: RawEnemyCounterTask[];
  };
  transitions: RawEnemyTransition[];
  debug?: unknown;
}

export interface RawEnemyReleaseRule {
  rule_id?: number;
  distance_cm: [number | null, number | null];
  angle_deg: [number | null, number | null];
  direction: string;
  hp_ratio: [number | null, number | null];
  counter_full_and_behit?: boolean;
  base_weight_audit?: number;
}

export interface RawEnemyMove {
  skill_tag_id: number;
  runtime_stem: string;
  in_default_ai: boolean;
  skill_group_ids?: number[];
  source_tables?: string[];
  cooldown: {
    group_sec: number | null;
    start_war_sec: number | null;
    start_on_activate: boolean;
    public_cd: boolean;
    public_cd_same_monster: boolean;
  };
  release_rules: RawEnemyReleaseRule[];
  branch_targets: number[];
  reset_counterattack: 'true' | 'false' | 'mixed' | null;
  editorial: EnemyMoveEditorial | null;
  attack_summary: EnemyMoveAttackSummary;
  states: RawEnemyState[];
}

export interface RawEnemyScenario {
  key: string;
  kind: EnemyScenarioKind;
  instance_ids?: Array<number | string>;
  ai_template_id?: number | null;
  attack_interval_sec: number | null;
  skill_tag_ids: number[];
  cooldown_overrides: Record<string, number>;
  cooldown_overrides_group_audit?: Record<string, number>;
}

export interface RawEnemyMovesShard {
  schema_version: string;
  enemy_id: number;
  fps: number;
  base_tenacity: number | null;
  ai_summary: EnemyAiSummary;
  scenarios: RawEnemyScenario[];
  moves: RawEnemyMove[];
  audit?: unknown;
}

export interface EnemyMovesIndexEntry {
  enemy_id: number;
  has_moves: boolean;
  move_count: number;
  state_count: number;
  scenario_count: number;
  warning_counts: Record<string, number>;
  has_summon: boolean;
  has_block: boolean;
  has_vulnerable_window: boolean;
}

export interface EnemyMovesIndexData {
  _meta: {
    schema_version: string;
    generated_at: string;
  };
  fps: number;
  hit_type_priority: Record<string, number>;
  stats: Record<string, unknown>;
  enemies: EnemyMovesIndexEntry[];
}

// ---- Sanitized Public Client Shard Types (shipped to wiki/public/data/) ----

export interface EnemyMoveTitleSpec {
  role: EnemyMoveRole;
  attack_type?: 'Melee' | 'Range';
  strike_type?: 'Strike' | 'Slash' | 'Pierce';
  warnings: EnemyWarningColor[];
  seq: number;
}

export interface EnemyWarningWindow {
  color: EnemyWarningColor;
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface EnemyHitEvent {
  kind: EnemyHitKind;
  start_frame: number | null;
  end_frame: number | null;
  scale?: number | null;
  flat_add?: number;
  damage_cal_type?: string;
  source_attr?: string;
  zero_damage_hidden?: boolean;
  blood_type?: string;
  blood_element?: number;
  attack_type?: string;
  strike_type?: string;
  break_force?: number | null;
  break_block?: number | null;
  body_part_force?: number | null;
  break_super_armor_normal?: boolean;
  ground_hit?: HitPriorityInfo | null;
  air_hit?: HitPriorityInfo | null;
  lying_hit?: HitPriorityInfo | null;
  is_charge_flag?: boolean;
  sweep?: boolean;
  can_be_defuse?: boolean | null;
  enable_clash_trigger?: boolean | null;
  trigger_stagger?: boolean | null;
  hitstop_self_sec?: number | null;
  hitstop_target_sec?: number | null;
  move_stun_sec?: number | null;
  dodge_stun_sec?: number | null;
  parry_stun_add?: number;
  parry_bleed_add?: number;
  light_bleed_energy?: number;
  stun_hit?: number;
  stun_ailment?: number;
  imbalance_add?: number;
  trace_frequency?: 'Once' | 'Interval';
  trace_interval_sec?: number;
  max_hit_count?: number;
  target_scope?: 'OtherTeam' | 'SameTeam';
  event_type?: string;
  has_traction?: boolean;
  applies_buff?: boolean;
  summon_type?: 'flyer' | 'trap';
}

export interface EnemyTenacitySegment {
  start: number;
  end: number;
  delta: number;
  effective: number | null;
  start_implicit?: boolean;
  is_vulnerable?: boolean;
  conditional?: boolean;
}

export interface EnemyDamageSubSegment {
  start: number;
  end: number;
  pct: number;
  start_implicit?: boolean;
  conditional?: boolean;
  low_value_audit?: boolean;
}

export interface EnemyAtomicWindow {
  start_frame: number | null;
  end_frame: number | null;
  continue_frames?: number;
  conditional?: boolean;
}

export interface EnemySimpleWindow {
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface EnemyBlockDefenseWindow {
  start_frame: number | null;
  end_frame: number | null;
  defense_value?: number | null;
  duration_sec?: number | null;
  max_hit_count?: number | null;
  unhit_max_duration_sec?: number | null;
  block_tenacity?: number | null;
  receive_attack_types?: string[];
  immunity_elements?: string[];
  conditional?: boolean;
}

export interface EnemyCounterTaskWindow {
  kind: 'freeze' | 'manage' | 'scale' | 'other';
  start_frame: number | null;
  end_frame: number | null;
  conditional?: boolean;
}

export interface EnemyStateTransition {
  target_phase: number;
  start_frame: number | null;
  end_frame: number | null;
  cond: string;
  conditional?: boolean;
  order?: number | null;
}

export interface EnemyMoveState {
  phase: number;
  is_entry?: boolean;
  horizon: number;
  timeout_frames?: number[];
  warnings: EnemyWarningWindow[];
  hits: EnemyHitEvent[];
  poise_defense: {
    tenacity_segments: EnemyTenacitySegment[];
    damage_sub_segments: EnemyDamageSubSegment[];
    super_armor: EnemyAtomicWindow[];
    super_armor_normal: EnemyAtomicWindow[];
    invincible: EnemyAtomicWindow[];
    in_judgement: EnemyAtomicWindow[];
    lock_stun: EnemyAtomicWindow[];
    lock_stun_value: EnemyAtomicWindow[];
    stagger_lock: EnemySimpleWindow[];
    block_defense: EnemyBlockDefenseWindow[];
    un_towable: EnemyAtomicWindow[];
    lock_additive_hit: EnemyAtomicWindow[];
    counter_tasks: EnemyCounterTaskWindow[];
  };
  transitions: EnemyStateTransition[];
}

export interface EnemyReleaseRule {
  distance_cm: [number | null, number | null];
  angle_deg: [number | null, number | null];
  direction: string;
  hp_ratio: [number | null, number | null];
}

export interface EnemyMoveEntry {
  key: string;
  in_default_ai: boolean;
  title_spec: EnemyMoveTitleSpec;
  editorial?: EnemyMoveEditorial;
  cooldown: {
    group_sec: number | null;
    start_war_sec: number | null;
    start_on_activate?: boolean;
    public_cd?: boolean;
    public_cd_same_monster?: boolean;
  };
  release_rules: EnemyReleaseRule[];
  branch_keys: string[];
  reset_counterattack?: 'true' | 'false' | 'mixed';
  attack_summary: EnemyMoveAttackSummary;
  states: EnemyMoveState[];
}

export interface EnemyScenarioEntry {
  key: string;
  kind: EnemyScenarioKind;
  attack_interval_sec: number | null;
  move_keys: string[];
  cooldown_overrides: Record<string, number>;
}

export interface EnemyMovesShard {
  schema_version: string;
  enemy_id: number;
  fps: number;
  base_tenacity: number | null;
  ai_summary: EnemyAiSummary;
  scenarios: EnemyScenarioEntry[];
  moves: EnemyMoveEntry[];
}

function normalizeWarningColor(raw: string): EnemyWarningColor | null {
  if (raw === 'AttackWarningYellow' || raw === 'Yellow' || raw === 'yellow') return 'yellow';
  if (raw === 'AttackWarningRed' || raw === 'Red' || raw === 'red') return 'red';
  if (raw === 'AttackWarningBlue' || raw === 'Blue' || raw === 'blue') return 'blue';
  return null;
}

function normalizeCounterTaskKind(raw: string): EnemyCounterTaskWindow['kind'] {
  const low = raw.toLowerCase();
  if (low.includes('freeze')) return 'freeze';
  if (low.includes('manage')) return 'manage';
  if (low.includes('scale')) return 'scale';
  return 'other';
}

function inferMoveRole(move: RawEnemyMove, warnings: EnemyWarningColor[]): EnemyMoveRole {
  const hasBlock = move.states.some((s) => s.poise_defense.block_defense.length > 0);
  if (hasBlock) {
    return warnings.includes('blue') ? 'parry' : 'block';
  }
  const hasDirect = move.states.some((s) =>
    s.hits.some((h) => h.kind === 'direct_hit' && h.target_scope !== 'SameTeam'),
  );
  const hasSummon = move.states.some((s) =>
    s.hits.some((h) => h.kind === 'summon_spawn' || h.kind === 'summon_entity'),
  );
  if (hasSummon && !hasDirect) return 'projectile';
  if (hasDirect || hasSummon) return 'attack';
  if (warnings.includes('blue')) return 'parry';
  return 'special';
}

/**
 * 将构建期原始敌人招式分片投影为严格脱敏的公开前端分片：
 * 彻底剥离内部文件名、资产名、技能标签 ID、组号、表名、BGID、旧 ID、任务名、规则 ID、权重、实例 ID 与原始调试区。
 */
export function sanitizeEnemyMovesShard(raw: RawEnemyMovesShard): EnemyMovesShard {
  const tagToKey = new Map<number, string>();
  raw.moves.forEach((mv, idx) => {
    tagToKey.set(mv.skill_tag_id, `m${idx + 1}`);
  });

  const mapAtomic = (list: RawEnemyAtomicWin[]): EnemyAtomicWindow[] =>
    list.map((w) => {
      const out: EnemyAtomicWindow = {
        start_frame: w.start_frame,
        end_frame: w.end_frame,
      };
      if (w.continue_frames && w.continue_frames > 0) out.continue_frames = w.continue_frames;
      if (w.conditional) out.conditional = true;
      return out;
    });

  const mapSimple = (list: RawEnemySimpleWin[]): EnemySimpleWindow[] =>
    list.map((w) => {
      const out: EnemySimpleWindow = {
        start_frame: w.start_frame,
        end_frame: w.end_frame,
      };
      if (w.conditional) out.conditional = true;
      return out;
    });

  const moves: EnemyMoveEntry[] = raw.moves.map((mv, idx) => {
    const key = tagToKey.get(mv.skill_tag_id)!;
    const warnColors: EnemyWarningColor[] = [];
    for (const st of mv.states) {
      for (const w of st.warnings) {
        const c = normalizeWarningColor(w.type);
        if (c && !warnColors.includes(c)) warnColors.push(c);
      }
    }

    const role = inferMoveRole(mv, warnColors);
    const titleSpec: EnemyMoveTitleSpec = {
      role,
      warnings: warnColors,
      seq: idx + 1,
    };
    const primaryAtk = mv.attack_summary.attack_types[0];
    if (primaryAtk === 'Melee' || primaryAtk === 'Range') {
      titleSpec.attack_type = primaryAtk;
    }
    const primaryStrike = mv.attack_summary.strike_types[0];
    if (primaryStrike === 'Strike' || primaryStrike === 'Slash' || primaryStrike === 'Pierce') {
      titleSpec.strike_type = primaryStrike;
    }

    const states: EnemyMoveState[] = mv.states.map((st, sIdx) => {
      const parsedPhase = parseStatePhase(st.state);
      const phase = parsedPhase > 0 ? parsedPhase : sIdx + 1;

      const warnings: EnemyWarningWindow[] = [];
      for (const w of st.warnings) {
        const color = normalizeWarningColor(w.type);
        if (!color) continue;
        const ow: EnemyWarningWindow = {
          color,
          start_frame: w.start_frame,
          end_frame: w.end_frame,
        };
        if (w.conditional) ow.conditional = true;
        warnings.push(ow);
      }

      const hits: EnemyHitEvent[] = st.hits.map((h) => {
        const oh: EnemyHitEvent = {
          kind: h.kind,
          start_frame: h.start_frame,
          end_frame: h.end_frame,
        };
        if (h.scale !== undefined && h.scale !== null) oh.scale = h.scale;
        if (h.flat_add && h.flat_add !== 0) oh.flat_add = h.flat_add;
        if (h.damage_cal_type && h.damage_cal_type !== 'Normal') oh.damage_cal_type = h.damage_cal_type;
        if (h.source_attr && h.source_attr !== 'Causer_ATK') oh.source_attr = h.source_attr;
        if (h.zero_damage_hidden) oh.zero_damage_hidden = true;
        if (h.blood_type) oh.blood_type = h.blood_type;
        if (h.blood_element && h.blood_element > 0) oh.blood_element = h.blood_element;
        if (h.attack_type) oh.attack_type = h.attack_type;
        if (h.strike_type) oh.strike_type = h.strike_type;
        if (h.break_force !== undefined && h.break_force !== null) oh.break_force = h.break_force;
        if (h.break_block !== undefined && h.break_block !== null) oh.break_block = h.break_block;
        if (h.body_part_force !== undefined && h.body_part_force !== null && h.body_part_force !== 10) {
          oh.body_part_force = h.body_part_force;
        }
        if (h.break_super_armor_normal) oh.break_super_armor_normal = true;
        if (h.ground_hit) oh.ground_hit = { type: h.ground_hit.type, priority: h.ground_hit.priority };
        if (h.air_hit) oh.air_hit = { type: h.air_hit.type, priority: h.air_hit.priority };
        if (h.lying_hit) oh.lying_hit = { type: h.lying_hit.type, priority: h.lying_hit.priority };
        if (h.is_charge_flag) oh.is_charge_flag = true;
        if (h.sweep) oh.sweep = true;
        if (h.can_be_defuse !== undefined && h.can_be_defuse !== null) oh.can_be_defuse = h.can_be_defuse;
        if (h.enable_clash_trigger !== undefined && h.enable_clash_trigger !== null) {
          oh.enable_clash_trigger = h.enable_clash_trigger;
        }
        if (h.trigger_stagger === false) oh.trigger_stagger = false;
        if (h.hitstop_self_sec != null && h.hitstop_self_sec > 0) oh.hitstop_self_sec = h.hitstop_self_sec;
        if (h.hitstop_target_sec != null && h.hitstop_target_sec > 0) oh.hitstop_target_sec = h.hitstop_target_sec;
        if (h.move_stun_sec != null && h.move_stun_sec > 0) oh.move_stun_sec = h.move_stun_sec;
        if (h.dodge_stun_sec != null && h.dodge_stun_sec > 0) oh.dodge_stun_sec = h.dodge_stun_sec;
        if (h.parry_stun_add && h.parry_stun_add > 0) oh.parry_stun_add = h.parry_stun_add;
        if (h.parry_bleed_add && h.parry_bleed_add > 0) oh.parry_bleed_add = h.parry_bleed_add;
        if (h.light_bleed_energy && h.light_bleed_energy > 0) oh.light_bleed_energy = h.light_bleed_energy;
        if (h.stun_hit && h.stun_hit > 0) oh.stun_hit = h.stun_hit;
        if (h.stun_ailment && h.stun_ailment > 0) oh.stun_ailment = h.stun_ailment;
        if (h.imbalance_add && h.imbalance_add > 0) oh.imbalance_add = h.imbalance_add;
        if (h.trace_frequency === 'Interval') {
          oh.trace_frequency = 'Interval';
          if (h.trace_interval_sec != null) oh.trace_interval_sec = h.trace_interval_sec;
          if (h.max_hit_count != null) oh.max_hit_count = h.max_hit_count;
        }
        if (h.target_scope === 'SameTeam') oh.target_scope = 'SameTeam';
        if (h.event_type) oh.event_type = h.event_type;
        if (h.has_traction) oh.has_traction = true;
        if (h.target_buff_apply_id && h.target_buff_apply_id > 0) oh.applies_buff = true;
        if (h.summon_type === 'SummonedFlyer') oh.summon_type = 'flyer';
        else if (h.summon_type === 'SummonedTrap') oh.summon_type = 'trap';
        return oh;
      });

      const pd = st.poise_defense;
      const outSt: EnemyMoveState = {
        phase,
        horizon: st.horizon,
        warnings,
        hits,
        poise_defense: {
          tenacity_segments: pd.tenacity_segments.map((seg) => {
            const os: EnemyTenacitySegment = {
              start: seg.start,
              end: seg.end,
              delta: seg.delta,
              effective: seg.effective,
            };
            if (seg.start_implicit) os.start_implicit = true;
            if (seg.is_vulnerable) os.is_vulnerable = true;
            if (seg.conditional) os.conditional = true;
            return os;
          }),
          damage_sub_segments: pd.damage_sub_segments.map((seg) => {
            const os: EnemyDamageSubSegment = {
              start: seg.start,
              end: seg.end,
              pct: seg.pct,
            };
            if (seg.start_implicit) os.start_implicit = true;
            if (seg.conditional) os.conditional = true;
            if (seg.low_value_audit) os.low_value_audit = true;
            return os;
          }),
          super_armor: mapAtomic(pd.super_armor),
          super_armor_normal: mapAtomic(pd.super_armor_normal),
          invincible: mapAtomic(pd.invincible),
          in_judgement: mapAtomic(pd.in_judgement),
          lock_stun: mapAtomic(pd.lock_stun),
          lock_stun_value: mapAtomic(pd.lock_stun_value),
          stagger_lock: mapSimple(pd.stagger_lock),
          block_defense: pd.block_defense.map((bd) => {
            const ob: EnemyBlockDefenseWindow = {
              start_frame: bd.start_frame,
              end_frame: bd.end_frame,
            };
            if (bd.defense_value != null) ob.defense_value = bd.defense_value;
            if (bd.duration_sec != null) ob.duration_sec = bd.duration_sec;
            if (bd.max_hit_count != null) ob.max_hit_count = bd.max_hit_count;
            if (bd.unhit_max_duration_sec != null) ob.unhit_max_duration_sec = bd.unhit_max_duration_sec;
            if (bd.block_tenacity != null && bd.block_tenacity > 0) ob.block_tenacity = bd.block_tenacity;
            if (bd.receive_attack_types?.length) ob.receive_attack_types = [...bd.receive_attack_types];
            if (bd.immunity_elements?.length) ob.immunity_elements = [...bd.immunity_elements];
            if (bd.conditional) ob.conditional = true;
            return ob;
          }),
          un_towable: mapAtomic(pd.un_towable),
          lock_additive_hit: mapAtomic(pd.lock_additive_hit),
          counter_tasks: (pd.counter_tasks ?? []).map((ct) => {
            const oc: EnemyCounterTaskWindow = {
              kind: normalizeCounterTaskKind(ct.type),
              start_frame: ct.start_frame,
              end_frame: ct.end_frame,
            };
            if (ct.conditional) oc.conditional = true;
            return oc;
          }),
        },
        transitions: st.transitions.map((tr) => {
          const ot: EnemyStateTransition = {
            target_phase: parseStatePhase(tr.target_state),
            start_frame: tr.start_frame,
            end_frame: tr.end_frame,
            cond: tr.cond,
          };
          if (tr.conditional) ot.conditional = true;
          if (tr.order != null) ot.order = tr.order;
          return ot;
        }),
      };
      if (st.is_entry) outSt.is_entry = true;
      if (st.timeout_frames && st.timeout_frames.length > 0) outSt.timeout_frames = [...st.timeout_frames];
      return outSt;
    });

    const cdOut: EnemyMoveEntry['cooldown'] = {
      group_sec: mv.cooldown.group_sec,
      start_war_sec: mv.cooldown.start_war_sec,
    };
    if (mv.cooldown.start_on_activate) cdOut.start_on_activate = true;
    if (mv.cooldown.public_cd) cdOut.public_cd = true;
    if (mv.cooldown.public_cd_same_monster) cdOut.public_cd_same_monster = true;

    const releaseRules: EnemyReleaseRule[] = [];
    const seenRules = new Set<string>();
    for (const r of mv.release_rules) {
      const rr: EnemyReleaseRule = {
        distance_cm: [r.distance_cm[0], r.distance_cm[1]],
        angle_deg: [r.angle_deg[0], r.angle_deg[1]],
        direction: r.direction || 'None',
        hp_ratio: [r.hp_ratio[0], r.hp_ratio[1]],
      };
      const sig = JSON.stringify(rr);
      if (!seenRules.has(sig)) {
        seenRules.add(sig);
        releaseRules.push(rr);
      }
    }

    const branchKeys: string[] = [];
    for (const bt of mv.branch_targets) {
      const targetKey = tagToKey.get(bt);
      if (targetKey && !branchKeys.includes(targetKey)) branchKeys.push(targetKey);
    }

    const outMove: EnemyMoveEntry = {
      key,
      in_default_ai: mv.in_default_ai,
      title_spec: titleSpec,
      cooldown: cdOut,
      release_rules: releaseRules,
      branch_keys: branchKeys,
      attack_summary: { ...mv.attack_summary },
      states,
    };
    if (mv.reset_counterattack) outMove.reset_counterattack = mv.reset_counterattack;
    if (mv.editorial) {
      outMove.editorial = {
        verification: mv.editorial.verification,
        names: { ...mv.editorial.names },
        ...(mv.editorial.phase_tag ? { phase_tag: mv.editorial.phase_tag } : {}),
        ...(mv.editorial.verification === 'video_verified' && mv.editorial.visual_cue
          ? { visual_cue: { ...mv.editorial.visual_cue } }
          : {}),
        ...(mv.editorial.verification === 'video_verified' && mv.editorial.counter_note
          ? { counter_note: { ...mv.editorial.counter_note } }
          : {}),
      };
    }
    return outMove;
  });

  const scenarios: EnemyScenarioEntry[] = raw.scenarios.map((sc) => {
    const moveKeys: string[] = [];
    for (const tid of sc.skill_tag_ids) {
      const mk = tagToKey.get(tid);
      if (mk && !moveKeys.includes(mk)) moveKeys.push(mk);
    }
    const cdOverrides: Record<string, number> = {};
    for (const [tidStr, cdVal] of Object.entries(sc.cooldown_overrides || {})) {
      const mk = tagToKey.get(Number(tidStr));
      if (mk) cdOverrides[mk] = cdVal;
    }
    return {
      key: sc.key,
      kind: sc.kind,
      attack_interval_sec: sc.attack_interval_sec,
      move_keys: moveKeys,
      cooldown_overrides: cdOverrides,
    };
  });

  return {
    schema_version: raw.schema_version,
    enemy_id: raw.enemy_id,
    fps: raw.fps,
    base_tenacity: raw.base_tenacity,
    ai_summary: {
      positional_type: raw.ai_summary.positional_type,
      attack_interval_sec: raw.ai_summary.attack_interval_sec,
      max_tokens: raw.ai_summary.max_tokens,
      aggression_priority: raw.ai_summary.aggression_priority,
      counterattack_gauge: raw.ai_summary.counterattack_gauge
        ? { ...raw.ai_summary.counterattack_gauge }
        : null,
    },
    scenarios,
    moves,
  };
}

// ---- Display / Formatting Pure Helpers ----

export interface EnemyTitleLabels {
  moveSeqFmt: string;
  roleLabels: Record<EnemyMoveRole, string>;
  attackTypeMelee: string;
  attackTypeRange: string;
  strikeStrike: string;
  strikeSlash: string;
  strikePierce: string;
  warningShort: Record<EnemyWarningColor, string>;
}

/** 生成 12 语招式显示名（人工增强层已核验名优先，否则自动语义模板拼装） */
export function formatEnemyMoveTitle(
  move: EnemyMoveEntry,
  lang: string,
  labels: EnemyTitleLabels,
): string {
  const ed = move.editorial;
  if (ed && (ed.verification === 'editorial_named' || ed.verification === 'video_verified')) {
    const custom = ed.names[lang]?.trim() || ed.names.zh?.trim() || ed.names.en?.trim();
    if (custom) return custom;
  }

  const spec = move.title_spec;
  const seqStr = String(spec.seq).padStart(2, '0');
  const head = labels.moveSeqFmt.replace('{n}', seqStr);

  const atkLabel =
    spec.attack_type === 'Melee'
      ? labels.attackTypeMelee
      : spec.attack_type === 'Range'
        ? labels.attackTypeRange
        : '';
  const strikeLabel =
    spec.strike_type === 'Strike'
      ? labels.strikeStrike
      : spec.strike_type === 'Slash'
        ? labels.strikeSlash
        : spec.strike_type === 'Pierce'
          ? labels.strikePierce
          : '';

  let desc = '';
  if (spec.role === 'attack') {
    desc = [atkLabel, strikeLabel].filter(Boolean).join('') || labels.roleLabels.attack;
  } else if (spec.role === 'projectile') {
    desc = strikeLabel
      ? `${labels.roleLabels.projectile} · ${strikeLabel}`
      : labels.roleLabels.projectile;
  } else {
    desc = labels.roleLabels[spec.role] || labels.roleLabels.special;
  }

  const warnTag =
    spec.warnings.length > 0
      ? `（${spec.warnings.map((c) => labels.warningShort[c]).join(' / ')}）`
      : '';

  return `${head} · ${desc}${warnTag}`;
}

/** 将倍率系数格式化为百分比字符串（例如 2.8 -> 280%，0.61 -> 61%） */
export function formatEnemyMultiplier(scale: number | null | undefined, unset = '—'): string {
  if (scale == null || !Number.isFinite(scale)) return unset;
  const pct = Number((scale * 100).toFixed(2));
  return `${pct}%`;
}

/** 格式化招式倍率范围摘要（含单段/多段/0%控场） */
export function formatEnemyScaleRange(
  summary: EnemyMoveAttackSummary,
  zeroLabel: string,
  unset = '—',
): string {
  if (summary.scale_min == null || summary.scale_max == null) return unset;
  if (summary.scale_max === 0) return zeroLabel;
  if (summary.scale_min === summary.scale_max) {
    return formatEnemyMultiplier(summary.scale_max, unset);
  }
  return `${formatEnemyMultiplier(summary.scale_min, unset)}–${formatEnemyMultiplier(summary.scale_max, unset)}`;
}

/** 格式化 AI 释放距离（cm -> m，忽略 9999+ 无上限大数） */
export function formatDistanceMeters(
  dist: [number | null, number | null],
  meterUnit = 'm',
): string | null {
  const lo = dist[0] ?? 0;
  const hi = dist[1] ?? 0;
  if (lo <= 0 && (hi <= 0 || hi >= 9000)) return null;
  const fmtM = (cm: number) => `${Number((cm / 100).toFixed(1))}${meterUnit}`;
  if (hi >= 9000 || hi <= 0) return `≥ ${fmtM(lo)}`;
  if (lo <= 0) return `≤ ${fmtM(hi)}`;
  return `${fmtM(lo)}–${fmtM(hi)}`;
}

/** 格式化血量比例条件（仅当窄于 [0, 1] 时返回） */
export function formatHpRatioRange(hp: [number | null, number | null]): string | null {
  const lo = hp[0] ?? 0;
  const hi = hp[1] ?? 1;
  if (lo <= 0.0001 && hi >= 0.9999) return null;
  const pLo = Math.round(lo * 100);
  const pHi = Math.round(hi * 100);
  if (pLo <= 0) return `≤ ${pHi}% HP`;
  if (pHi >= 100) return `≥ ${pLo}% HP`;
  return `${pLo}%–${pHi}% HP`;
}

/** 格式化释放角度区间（仅当窄于 [0, 360] 时返回） */
export function formatAngleRange(angle: [number | null, number | null]): string | null {
  const lo = angle[0] ?? 0;
  const hi = angle[1] ?? 360;
  if (lo <= 0.01 && hi >= 359.99) return null;
  return `${Math.round(lo)}°–${Math.round(hi)}°`;
}

export interface EnemyStatePoiseSummary {
  hasSuperArmor: boolean;
  hasSuperArmorNormal: boolean;
  hasInvincible: boolean;
  hasInJudgement: boolean;
  hasLockStun: boolean;
  hasLockStunValue: boolean;
  hasStaggerLock: boolean;
  hasBlockDefense: boolean;
  hasVulnerableWindow: boolean;
  maxTenacityDelta: number;
  minTenacityDelta: number;
  maxDamageSubPct: number;
}

export function summarizeEnemyStatePoise(
  poise: EnemyMoveState['poise_defense'],
): EnemyStatePoiseSummary {
  let maxDelta = 0;
  let minDelta = 0;
  let hasVuln = false;
  for (const seg of poise.tenacity_segments) {
    if (seg.delta > maxDelta) maxDelta = seg.delta;
    if (seg.delta < minDelta) minDelta = seg.delta;
    if (seg.is_vulnerable || seg.delta < 0) hasVuln = true;
  }
  let maxSub = 0;
  for (const seg of poise.damage_sub_segments) {
    if (seg.pct > maxSub) maxSub = seg.pct;
  }
  return {
    hasSuperArmor: poise.super_armor.length > 0,
    hasSuperArmorNormal: poise.super_armor_normal.length > 0,
    hasInvincible: poise.invincible.length > 0,
    hasInJudgement: poise.in_judgement.length > 0,
    hasLockStun: poise.lock_stun.length > 0,
    hasLockStunValue: poise.lock_stun_value.length > 0,
    hasStaggerLock: poise.stagger_lock.length > 0,
    hasBlockDefense: poise.block_defense.length > 0,
    hasVulnerableWindow: hasVuln,
    maxTenacityDelta: maxDelta,
    minTenacityDelta: minDelta,
    maxDamageSubPct: maxSub,
  };
}
