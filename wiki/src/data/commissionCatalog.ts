/**
 * 委托（Commissions）模块的公开/归档分流、逻辑集合合并、剧情拓扑排序与区分副文本的唯一事实源（Single Source of Truth）。
 * 由 src/data/commissions.ts、scripts/build-search-index.mjs、astro.config.mjs（sitemap 过滤）
 * 与 scripts/check-links.mjs 共同消费（兼容 Node 24 原生 TS 导入，零外部副作用）。
 *
 * 分流基线（234 条原始可见记录 -> 198 条公开 + 36 条归档 noindex）：
 * - dev_test      (11)：开发/拆表测试任务（90002, 99990, 910001..910015）
 * - orphan_legacy  (4)：未串入主线的旧序幕与孤立声望卡点（10002, 99987, 99989, 99992）
 * - legacy_hunt   (15)：未入现行 p/huntnodetable 的旧版/孤立通缉令（101001, 1010301..1010505）
 * - wrapper_stub   (6)：0 剧情纯技术外壳/退场任务（11035, 11037, 11038, 70114, 70117, 70118）
 */

export type CommissionArchiveReason =
  | 'dev_test'
  | 'orphan_legacy'
  | 'legacy_hunt'
  | 'wrapper_stub';

export type CommissionRowRole = 'normal' | 'sub' | 'milestone';

export type LocalizedTextLike = Partial<Record<string, string>>;

export interface CommissionStepLike {
  id: number;
  actions: Array<{ id: number; desc: LocalizedTextLike }>;
}

export interface CommissionTaskLike {
  id: number;
  type_id: number | null;
  set_id: number | null;
  names: LocalizedTextLike;
  subheads: LocalizedTextLike;
  descs?: LocalizedTextLike;
  areas: LocalizedTextLike;
  rewards?: Array<{ id: number; count: number }>;
  steps?: CommissionStepLike[];
  dialogue_bucket?: string | null;
  dialogue_stats?: {
    scenario_count: number;
    line_count: number;
    synopsis_count?: number;
    has_choices?: boolean;
    types?: string[];
  } | null;
  linked_task_ids?: number[];
  included_hidden_task_ids?: number[];
  next_task_ids?: number[];
  prev_task_ids?: number[];
  parent_task_ids?: number[];
  child_task_ids?: number[];
  hunt_id?: number | null;
  hunt_names?: LocalizedTextLike | null;
  unlock_feature_ids?: number[];
  unlock_features?: Array<{ id: number; names: LocalizedTextLike }>;
}

export interface CommissionTaskSetLike {
  id: number;
  names: LocalizedTextLike;
  titles?: LocalizedTextLike;
  descs?: LocalizedTextLike;
}

export interface CommissionVisibilityDecision {
  status: 'public' | 'archived';
  reason: CommissionArchiveReason | null;
}

export interface LogicalCommissionSet {
  key: string;
  typeId: number;
  canonicalSetId: number | null;
  kind: 'prologue' | 'chapter1' | 'set';
  taskIds: number[];
}

export interface CommissionPlacement<T extends CommissionTaskLike = CommissionTaskLike> {
  task: T;
  typeId: number;
  logicalSetKey: string | null;
  act: number | null;
  role: CommissionRowRole;
  depth: 0 | 1;
  clusterKey: string;
  hasSameNameSibling: boolean;
}

/** 主线优先的 7 大类展示顺位（重案追踪置顶，进阶考核位于业务拓展后） */
export const COMMISSION_TYPE_ORDER: readonly number[] = [1, 7, 3, 4, 5, 8, 2];

/** 逻辑集合展示顺位 */
export const LOGICAL_SET_ORDER: readonly string[] = [
  'prologue',
  'ch1_cinderella',
  'set_15',
  'set_34',
  'set_33',
  'set_32',
  'set_25',
];

/** 第一章「焚尽灰姑娘」被策划拆分的 8 个原始同名 set_id */
export const CHAPTER1_RAW_SET_IDS = new Set<number>([7, 14, 16, 17, 18, 19, 23, 24]);

/** 第一章漏配 set_id 的主线任务（自动收编进第一章·焚尽灰姑娘） */
const CHAPTER1_ORPHAN_SET_TASK_IDS = new Set<number>([11026, 11036]);

const DEV_TEST_IDS = new Set<number>([
  90002, 99990, 910001, 910003, 910006, 910007, 910010, 910011, 910012, 910014, 910015,
]);

const ORPHAN_LEGACY_IDS = new Set<number>([10002, 99987, 99989, 99992]);

const WRAPPER_STUB_IDS = new Set<number>([11035, 11037, 11038, 70114, 70117, 70118]);

interface MainStorySpec {
  id: number;
  act: number;
  role: CommissionRowRole;
  cluster: string;
}

/**
 * Type 1（重案追踪）公开 37 条主线委托的确定性官方拓扑序列（序幕 + 第一章第一～六幕 + 4 条幕间声望卡点）。
 * 依据 p/taskslist/questmain.json (next_tasks) 与 p/taskactions/questmain.json (stt=20) 实证整理。
 */
const MAIN_STORY_SEQUENCE: readonly MainStorySpec[] = [
  // 序幕
  { id: 10001, act: 0, role: 'normal', cluster: 'main_10001' },
  // 第一幕
  { id: 11001, act: 1, role: 'normal', cluster: 'main_11001' },
  { id: 11002, act: 1, role: 'normal', cluster: 'main_11002' },
  { id: 91001, act: 1, role: 'sub', cluster: 'main_11002' },
  { id: 91003, act: 1, role: 'sub', cluster: 'main_11002' },
  { id: 11003, act: 1, role: 'normal', cluster: 'main_11003' },
  { id: 99988, act: 1, role: 'milestone', cluster: 'main_99988' },
  // 第二幕
  { id: 11009, act: 2, role: 'normal', cluster: 'main_11009' },
  { id: 11004, act: 2, role: 'sub', cluster: 'main_11009' },
  { id: 11005, act: 2, role: 'normal', cluster: 'main_11005' },
  { id: 91004, act: 2, role: 'sub', cluster: 'main_11005' },
  { id: 11006, act: 2, role: 'normal', cluster: 'main_11006' },
  { id: 11007, act: 2, role: 'normal', cluster: 'main_11006' },
  { id: 11008, act: 2, role: 'sub', cluster: 'main_11006' },
  { id: 99991, act: 2, role: 'milestone', cluster: 'main_99991' },
  // 第三幕
  { id: 11010, act: 3, role: 'normal', cluster: 'main_11010' },
  { id: 11011, act: 3, role: 'normal', cluster: 'main_11011' },
  { id: 11012, act: 3, role: 'sub', cluster: 'main_11011' },
  { id: 11014, act: 3, role: 'normal', cluster: 'main_11014' },
  { id: 11015, act: 3, role: 'sub', cluster: 'main_11014' },
  // 第四幕
  { id: 11017, act: 4, role: 'normal', cluster: 'main_11017' },
  { id: 11018, act: 4, role: 'sub', cluster: 'main_11017' },
  { id: 99993, act: 4, role: 'milestone', cluster: 'main_99993' },
  { id: 11020, act: 4, role: 'normal', cluster: 'main_11020' },
  { id: 11024, act: 4, role: 'normal', cluster: 'main_11024' },
  { id: 11023, act: 4, role: 'sub', cluster: 'main_11024' },
  { id: 11025, act: 4, role: 'sub', cluster: 'main_11024' },
  { id: 11026, act: 4, role: 'sub', cluster: 'main_11024' },
  { id: 99994, act: 4, role: 'milestone', cluster: 'main_99994' },
  // 第五幕
  { id: 11036, act: 5, role: 'normal', cluster: 'main_11027' },
  { id: 11027, act: 5, role: 'normal', cluster: 'main_11027' },
  { id: 11028, act: 5, role: 'normal', cluster: 'main_11027' },
  { id: 11029, act: 5, role: 'normal', cluster: 'main_11029' },
  { id: 11030, act: 5, role: 'normal', cluster: 'main_11030' },
  // 第六幕
  { id: 11031, act: 6, role: 'normal', cluster: 'main_11031' },
  { id: 11033, act: 6, role: 'normal', cluster: 'main_11033' },
  { id: 11034, act: 6, role: 'sub', cluster: 'main_11033' },
];

const MAIN_STORY_SPEC_BY_ID = new Map<number, { idx: number; spec: MainStorySpec }>(
  MAIN_STORY_SEQUENCE.map((spec, idx) => [spec.id, { idx, spec }]),
);

/** Type 7（奇案推演：死体苏生之谜）公开 12 条阶段序列 */
const CASE_70100_SEQUENCE: readonly { id: number; role: CommissionRowRole }[] = [
  { id: 70100, role: 'normal' },
  { id: 70127, role: 'sub' },
  { id: 70112, role: 'sub' },
  { id: 70113, role: 'sub' },
  { id: 70128, role: 'sub' },
  { id: 70106, role: 'normal' },
  { id: 70107, role: 'normal' },
  { id: 70125, role: 'sub' },
  { id: 70108, role: 'normal' },
  { id: 70121, role: 'sub' },
  { id: 70115, role: 'sub' },
  { id: 70116, role: 'sub' },
];

const CASE_70100_MAP = new Map(CASE_70100_SEQUENCE.map((item, idx) => [item.id, { idx, role: item.role }]));

/** Type 4（业务拓展）主线解锁先后与前后置配对序 */
const BUSINESS_SEQUENCE: readonly { id: number; role: CommissionRowRole; cluster: string }[] = [
  { id: 41014, role: 'normal', cluster: 'biz_41014' },
  { id: 41005, role: 'normal', cluster: 'biz_41005' },
  { id: 41012, role: 'sub', cluster: 'biz_41005' },
  { id: 41004, role: 'normal', cluster: 'biz_41004' },
  { id: 41002, role: 'normal', cluster: 'biz_41002' },
  { id: 41006, role: 'sub', cluster: 'biz_41002' },
  { id: 41003, role: 'normal', cluster: 'biz_41003' },
  { id: 41008, role: 'sub', cluster: 'biz_41003' },
  { id: 41007, role: 'normal', cluster: 'biz_41007' },
  { id: 41011, role: 'sub', cluster: 'biz_41007' },
];

const BUSINESS_MAP = new Map(BUSINESS_SEQUENCE.map((item, idx) => [item.id, { idx, ...item }]));

/** Type 3（私人委托）聚拢串联序 */
const PRIVATE_SEQUENCE: readonly { id: number; role: CommissionRowRole; cluster: string }[] = [
  { id: 21001, role: 'normal', cluster: 'priv_21001' },
  { id: 21122, role: 'normal', cluster: 'priv_21122' },
  { id: 21120, role: 'sub', cluster: 'priv_21122' },
  { id: 21125, role: 'normal', cluster: 'priv_21125' },
  { id: 21135, role: 'normal', cluster: 'priv_21135' },
  { id: 21136, role: 'sub', cluster: 'priv_21135' },
  { id: 21137, role: 'sub', cluster: 'priv_21135' },
  { id: 31011, role: 'normal', cluster: 'priv_31011' },
];

const PRIVATE_MAP = new Map(PRIVATE_SEQUENCE.map((item, idx) => [item.id, { idx, ...item }]));

const DIRTY_SUBHEAD_RE = /任务副标题\/占位/;

export function cleanLocalizedValue(text: LocalizedTextLike | null | undefined, lang: string): string {
  if (!text) return '';
  const direct = (text[lang] ?? '').trim();
  const fallback = (text.zh ?? '').trim();
  const raw = direct || fallback;
  if (!raw || raw === 'None' || DIRTY_SUBHEAD_RE.test(raw)) return '';
  return raw;
}

export function classifyCommission(task: CommissionTaskLike): CommissionVisibilityDecision {
  const zhName = (task.names?.zh ?? '').trim();
  if (
    DEV_TEST_IDS.has(task.id) ||
    zhName.includes('拆表测试') ||
    zhName.includes('测试任务') ||
    zhName.includes('测试用')
  ) {
    return { status: 'archived', reason: 'dev_test' };
  }
  if (ORPHAN_LEGACY_IDS.has(task.id)) {
    return { status: 'archived', reason: 'orphan_legacy' };
  }
  if (task.type_id === 2 && task.set_id === 25 && task.hunt_id == null) {
    return { status: 'archived', reason: 'legacy_hunt' };
  }
  if (WRAPPER_STUB_IDS.has(task.id)) {
    return { status: 'archived', reason: 'wrapper_stub' };
  }
  return { status: 'public', reason: null };
}

export function logicalSetKeyOf(task: CommissionTaskLike): string | null {
  if (task.type_id === 1) {
    if (task.id === 10001 || (task.subheads?.zh ?? '').trim() === '序幕') {
      return 'prologue';
    }
    if (
      (task.set_id != null && CHAPTER1_RAW_SET_IDS.has(task.set_id)) ||
      CHAPTER1_ORPHAN_SET_TASK_IDS.has(task.id)
    ) {
      return 'ch1_cinderella';
    }
    return task.set_id != null ? `set_${task.set_id}` : null;
  }
  if (task.type_id === 2 || task.type_id === 5) {
    return task.set_id != null ? `set_${task.set_id}` : null;
  }
  // 奇案推演(7) / 私人委托(3) / 业务拓展(4) / 密会邀请(8) 无任务集合概念，直接平铺
  return task.set_id != null ? `set_${task.set_id}` : null;
}

export function logicalSetRank(key: string | null): number {
  if (key == null) return 9999;
  const idx = LOGICAL_SET_ORDER.indexOf(key);
  if (idx >= 0) return idx;
  const m = /^set_(\d+)$/.exec(key);
  return m ? 100 + Number(m[1]) : 5000;
}

export function typeOrderRank(typeId: number | null): number {
  if (typeId == null) return 999;
  const idx = COMMISSION_TYPE_ORDER.indexOf(typeId);
  return idx >= 0 ? idx : 100 + typeId;
}

/** 将同一列表内按 next_task_ids / 同名关系聚拢成连续链（用于市民差事等支线） */
function orderChainAwareGroup<T extends CommissionTaskLike>(
  tasks: T[],
  clusterPrefix: string,
): Array<{ task: T; role: CommissionRowRole; clusterKey: string }> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const inGroupIds = new Set(tasks.map((t) => t.id));

  // 建立组内 next 边与父子边
  const nextInGroup = new Map<number, number[]>();
  const inDeg = new Map<number, number>();
  for (const t of tasks) inDeg.set(t.id, 0);

  for (const t of tasks) {
    const outs: number[] = [];
    for (const n of t.next_task_ids ?? []) {
      if (inGroupIds.has(n) && n !== t.id && !outs.includes(n)) {
        outs.push(n);
      }
    }
    nextInGroup.set(t.id, outs);
    for (const n of outs) {
      inDeg.set(n, (inDeg.get(n) ?? 0) + 1);
    }
  }

  // 同名连续事件（如 31025-31028 谁是猎物，无显式 next_tasks 但 ID 连续且同名）也自动串在同一簇内
  const byZhName = new Map<string, T[]>();
  for (const t of [...tasks].sort((a, b) => a.id - b.id)) {
    const nm = (t.names?.zh ?? '').trim();
    if (!byZhName.has(nm)) byZhName.set(nm, []);
    byZhName.get(nm)!.push(t);
  }
  for (const sameList of byZhName.values()) {
    if (sameList.length <= 1) continue;
    for (let i = 0; i < sameList.length - 1; i++) {
      const a = sameList[i];
      const b = sameList[i + 1];
      const aNext = nextInGroup.get(a.id) ?? [];
      if (!aNext.includes(b.id) && (inDeg.get(b.id) ?? 0) === 0) {
        aNext.push(b.id);
        nextInGroup.set(a.id, aNext);
        inDeg.set(b.id, (inDeg.get(b.id) ?? 0) + 1);
      }
    }
  }

  const visited = new Set<number>();
  const result: Array<{ task: T; role: CommissionRowRole; clusterKey: string }> = [];

  const sortedRoots = [...tasks]
    .filter((t) => (inDeg.get(t.id) ?? 0) === 0)
    .sort((a, b) => a.id - b.id);

  const traverse = (root: T) => {
    if (visited.has(root.id)) return;
    const clusterKey = `${clusterPrefix}_${root.id}`;
    const queue: Array<{ id: number; isSub: boolean }> = [{ id: root.id, isSub: false }];
    while (queue.length > 0) {
      const { id, isSub } = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const cur = byId.get(id)!;
      result.push({ task: cur, role: isSub ? 'sub' : 'normal', clusterKey });
      for (const nxt of nextInGroup.get(id) ?? []) {
        if (!visited.has(nxt)) {
          queue.push({ id: nxt, isSub: true });
        }
      }
    }
  };

  for (const r of sortedRoots) traverse(r);
  for (const t of [...tasks].sort((a, b) => a.id - b.id)) {
    if (!visited.has(t.id)) traverse(t);
  }
  return result;
}

/** 将某一组内的公开任务按规则排序，并计算 role / act / clusterKey */
function orderGroupTasks<T extends CommissionTaskLike>(
  typeId: number,
  logicalSetKey: string | null,
  tasks: T[],
): Array<{ task: T; act: number | null; role: CommissionRowRole; clusterKey: string }> {
  // 1. 重案追踪
  if (typeId === 1) {
    const known: Array<{ idx: number; task: T; act: number; role: CommissionRowRole; clusterKey: string }> = [];
    const unknown: T[] = [];
    for (const t of tasks) {
      const hit = MAIN_STORY_SPEC_BY_ID.get(t.id);
      if (hit) {
        known.push({
          idx: hit.idx,
          task: t,
          act: hit.spec.act,
          role: hit.spec.role,
          clusterKey: hit.spec.cluster,
        });
      } else {
        unknown.push(t);
      }
    }
    known.sort((a, b) => a.idx - b.idx);
    const out: Array<{ task: T; act: number | null; role: CommissionRowRole; clusterKey: string }> =
      known.map(({ task, act, role, clusterKey }) => ({ task, act, role, clusterKey }));
    if (unknown.length > 0) {
      for (const item of orderChainAwareGroup(unknown, 'main_ext')) {
        out.push({ task: item.task, act: null, role: item.role, clusterKey: item.clusterKey });
      }
    }
    return out;
  }

  // 2. 奇案推演（死体苏生之谜）
  if (typeId === 7) {
    const known: Array<{ idx: number; task: T; role: CommissionRowRole }> = [];
    const unknown: T[] = [];
    for (const t of tasks) {
      const hit = CASE_70100_MAP.get(t.id);
      if (hit) known.push({ idx: hit.idx, task: t, role: hit.role });
      else unknown.push(t);
    }
    known.sort((a, b) => a.idx - b.idx);
    const out = known.map(({ task, role }) => ({
      task,
      act: null,
      role,
      clusterKey: 'case_70100',
    }));
    for (const item of orderChainAwareGroup(unknown, 'case_ext')) {
      out.push({ task: item.task, act: null, role: item.role, clusterKey: item.clusterKey });
    }
    return out;
  }

  // 3. 私人委托
  if (typeId === 3) {
    const known: Array<{ idx: number; task: T; role: CommissionRowRole; clusterKey: string }> = [];
    const unknown: T[] = [];
    for (const t of tasks) {
      const hit = PRIVATE_MAP.get(t.id);
      if (hit) known.push({ idx: hit.idx, task: t, role: hit.role, clusterKey: hit.cluster });
      else unknown.push(t);
    }
    known.sort((a, b) => a.idx - b.idx);
    const out = known.map(({ task, role, clusterKey }) => ({ task, act: null, role, clusterKey }));
    for (const item of orderChainAwareGroup(unknown, 'priv_ext')) {
      out.push({ task: item.task, act: null, role: item.role, clusterKey: item.clusterKey });
    }
    return out;
  }

  // 4. 业务拓展
  if (typeId === 4) {
    const known: Array<{ idx: number; task: T; role: CommissionRowRole; clusterKey: string }> = [];
    const unknown: T[] = [];
    for (const t of tasks) {
      const hit = BUSINESS_MAP.get(t.id);
      if (hit) known.push({ idx: hit.idx, task: t, role: hit.role, clusterKey: hit.cluster });
      else unknown.push(t);
    }
    known.sort((a, b) => a.idx - b.idx);
    const out = known.map(({ task, role, clusterKey }) => ({ task, act: null, role, clusterKey }));
    for (const item of orderChainAwareGroup(unknown, 'biz_ext')) {
      out.push({ task: item.task, act: null, role: item.role, clusterKey: item.clusterKey });
    }
    return out;
  }

  // 5. 轶闻任务 -> 谜案拾遗 (set_33)：按案件名聚拢（17 案），主调查（有奖励）置顶，结局/子步作子行
  if (typeId === 2 && logicalSetKey === 'set_33') {
    const byCase = new Map<string, T[]>();
    for (const t of tasks) {
      const nm = (t.names?.zh ?? '').trim() || `#${t.id}`;
      if (!byCase.has(nm)) byCase.set(nm, []);
      byCase.get(nm)!.push(t);
    }
    const cases = [...byCase.values()].map((list) => {
      const sorted = [...list].sort((a, b) => {
        const aHasRew = (a.rewards?.length ?? 0) > 0 ? 0 : 1;
        const bHasRew = (b.rewards?.length ?? 0) > 0 ? 0 : 1;
        return aHasRew - bHasRew || a.id - b.id;
      });
      return { primaryId: sorted[0].id, list: sorted };
    });
    cases.sort((a, b) => a.primaryId - b.primaryId);
    const out: Array<{ task: T; act: number | null; role: CommissionRowRole; clusterKey: string }> = [];
    for (const c of cases) {
      const clusterKey = `mystery_${c.primaryId}`;
      c.list.forEach((task, idx) => {
        out.push({ task, act: null, role: idx === 0 ? 'normal' : 'sub', clusterKey });
      });
    }
    return out;
  }

  // 6. 轶闻任务 -> 通缉令 (set_25)：按 hunt_id 聚拢（12 目标），首节点为主行，其余阶段为子行
  if (typeId === 2 && logicalSetKey === 'set_25') {
    const byHunt = new Map<number, T[]>();
    for (const t of tasks) {
      const hid = t.hunt_id ?? 0;
      if (!byHunt.has(hid)) byHunt.set(hid, []);
      byHunt.get(hid)!.push(t);
    }
    const out: Array<{ task: T; act: number | null; role: CommissionRowRole; clusterKey: string }> = [];
    for (const [hid, list] of [...byHunt.entries()].sort((a, b) => a[0] - b[0])) {
      const sorted = [...list].sort((a, b) => a.id - b.id);
      const clusterKey = `hunt_${hid}`;
      sorted.forEach((task, idx) => {
        out.push({ task, act: null, role: idx === 0 ? 'normal' : 'sub', clusterKey });
      });
    }
    return out;
  }

  // 7. 轶闻任务 -> 市民差事 (set_34)：沿 next_tasks 与同名事件聚拢
  if (typeId === 2 && logicalSetKey === 'set_34') {
    return orderChainAwareGroup(tasks, 'citizen').map((item) => ({
      task: item.task,
      act: null,
      role: item.role,
      clusterKey: item.clusterKey,
    }));
  }

  // 8. 其他（进阶考核 / 密会邀请 / 遗闻轶事等）：按 ID 升序
  return [...tasks]
    .sort((a, b) => a.id - b.id)
    .map((task) => ({
      task,
      act: null,
      role: 'normal' as const,
      clusterKey: `task_${task.id}`,
    }));
}

export interface CommissionSummary<T extends CommissionTaskLike = CommissionTaskLike> {
  publicTasks: T[];
  archivedTasks: T[];
  archivedIds: Set<number>;
  archiveReasonById: Map<number, CommissionArchiveReason>;
  countsByReason: Record<CommissionArchiveReason, number>;
  placements: CommissionPlacement<T>[];
  placementById: Map<number, CommissionPlacement<T>>;
  clusterTaskIds: Map<string, number[]>;
  logicalSets: LogicalCommissionSet[];
}

export function summarizeCommissions<T extends CommissionTaskLike>(tasks: T[]): CommissionSummary<T> {
  const rawPublic: T[] = [];
  const archivedTasks: T[] = [];
  const archivedIds = new Set<number>();
  const archiveReasonById = new Map<number, CommissionArchiveReason>();
  const countsByReason: Record<CommissionArchiveReason, number> = {
    dev_test: 0,
    orphan_legacy: 0,
    legacy_hunt: 0,
    wrapper_stub: 0,
  };

  for (const task of tasks) {
    const decision = classifyCommission(task);
    if (decision.status === 'archived' && decision.reason) {
      archivedTasks.push(task);
      archivedIds.add(task.id);
      archiveReasonById.set(task.id, decision.reason);
      countsByReason[decision.reason] += 1;
    } else {
      rawPublic.push(task);
    }
  }
  archivedTasks.sort((a, b) => a.id - b.id);

  // 按大类顺位 -> 逻辑集合顺位 -> 组内拓扑序构造全站公开有序视图
  const byTypeAndSet = new Map<number, Map<string | null, T[]>>();
  for (const task of rawPublic) {
    const tid = task.type_id ?? 0;
    const setKey = logicalSetKeyOf(task);
    if (!byTypeAndSet.has(tid)) byTypeAndSet.set(tid, new Map());
    const setMap = byTypeAndSet.get(tid)!;
    if (!setMap.has(setKey)) setMap.set(setKey, []);
    setMap.get(setKey)!.push(task);
  }

  const orderedTypeIds = [...byTypeAndSet.keys()].sort((a, b) => typeOrderRank(a) - typeOrderRank(b));
  const placements: CommissionPlacement<T>[] = [];
  const placementById = new Map<number, CommissionPlacement<T>>();
  const clusterTaskIds = new Map<string, number[]>();
  const logicalSets: LogicalCommissionSet[] = [];

  for (const typeId of orderedTypeIds) {
    const setMap = byTypeAndSet.get(typeId)!;
    const orderedSetKeys = [...setMap.keys()].sort((a, b) => logicalSetRank(a) - logicalSetRank(b));
    for (const setKey of orderedSetKeys) {
      const groupTasks = setMap.get(setKey)!;
      const zhNameCount = new Map<string, number>();
      for (const t of groupTasks) {
        const nm = (t.names?.zh ?? '').trim();
        zhNameCount.set(nm, (zhNameCount.get(nm) ?? 0) + 1);
      }

      const ordered = orderGroupTasks(typeId, setKey, groupTasks);
      const taskIdsInSet: number[] = [];

      for (const item of ordered) {
        const nm = (item.task.names?.zh ?? '').trim();
        const placement: CommissionPlacement<T> = {
          task: item.task,
          typeId,
          logicalSetKey: setKey,
          act: item.act,
          role: item.role,
          depth: item.role === 'sub' ? 1 : 0,
          clusterKey: item.clusterKey,
          hasSameNameSibling: (zhNameCount.get(nm) ?? 0) > 1,
        };
        placements.push(placement);
        placementById.set(item.task.id, placement);
        taskIdsInSet.push(item.task.id);
        if (!clusterTaskIds.has(item.clusterKey)) clusterTaskIds.set(item.clusterKey, []);
        clusterTaskIds.get(item.clusterKey)!.push(item.task.id);
      }

      if (setKey !== null) {
        let kind: LogicalCommissionSet['kind'] = 'set';
        let canonicalSetId: number | null = null;
        if (setKey === 'prologue') {
          kind = 'prologue';
        } else if (setKey === 'ch1_cinderella') {
          kind = 'chapter1';
          canonicalSetId = 14;
        } else {
          const m = /^set_(\d+)$/.exec(setKey);
          canonicalSetId = m ? Number(m[1]) : null;
        }
        logicalSets.push({
          key: setKey,
          typeId,
          canonicalSetId,
          kind,
          taskIds: taskIdsInSet,
        });
      }
    }
  }

  return {
    publicTasks: placements.map((p) => p.task),
    archivedTasks,
    archivedIds,
    archiveReasonById,
    countsByReason,
    placements,
    placementById,
    clusterTaskIds,
    logicalSets,
  };
}

export function firstStepActionText(task: CommissionTaskLike, lang: string): string {
  const firstStep = task.steps?.[0];
  const firstAction = firstStep?.actions?.[0];
  return cleanLocalizedValue(firstAction?.desc, lang);
}

/**
 * 为列表行与搜索索引生成清晰、无占位、可区分同名的副文本。
 */
export function buildCommissionSubtext(
  task: CommissionTaskLike,
  lang: string,
  opts: { role?: CommissionRowRole; hasSameNameSibling?: boolean } = {},
): string {
  const name = cleanLocalizedValue(task.names, lang);
  const area = cleanLocalizedValue(task.areas, lang);
  const rawSub = cleanLocalizedValue(task.subheads, lang);
  const normArea = (s: string) => s.replace(/街区/g, '街').replace(/\s+/g, '');
  const sub =
    rawSub && rawSub !== name && normArea(rawSub) !== normArea(area) ? rawSub : '';
  const step = firstStepActionText(task, lang);

  // 声望卡点：直接展示具体目标等级（如「将声望提升至16级」）
  if (opts.role === 'milestone') {
    return step || sub;
  }

  // 现行通缉令：优先展示「悬赏目标 · 阶段动作」（目标名非「？？？」且未重复时）
  if (task.hunt_id != null) {
    const huntName = cleanLocalizedValue(task.hunt_names, lang);
    const body = sub || step;
    if (huntName && !/^[？?]+$/.test(huntName)) {
      if (!body) return huntName;
      if (body.includes(huntName) || name.includes(huntName)) return body;
      return `${huntName} · ${body}`;
    }
    return body;
  }

  // #11036 原副标题误标为「第四幕·第三节」，但它实际是第五幕开篇引导，直接用首步动作避免跨幕歧义
  if (task.id === 11036) {
    return step || sub;
  }

  // 同名多阶段/多结局任务：主线拼合「幕节 · 首步目标」，其他类型直接展示首步目标
  if (opts.hasSameNameSibling) {
    if (task.type_id === 1 && sub && step && !sub.includes(step) && !step.includes(sub)) {
      return `${sub} · ${step}`;
    }
    return step || sub;
  }

  // 常规唯一名任务：优先保留非重复副标题，否则回退首步动作
  return sub || step;
}
