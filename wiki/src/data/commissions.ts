import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { itemById } from './items';
import {
  buildCommissionSubtext,
  cleanLocalizedValue,
  summarizeCommissions,
  typeOrderRank,
  type CommissionArchiveReason,
  type CommissionPlacement,
  type CommissionRowRole,
  type LogicalCommissionSet,
} from './commissionCatalog';
import { COMMISSION_STRINGS } from './commissionStrings';

export {
  buildCommissionSubtext,
  cleanLocalizedValue,
  COMMISSION_STRINGS,
  type CommissionArchiveReason,
  type CommissionPlacement,
  type CommissionRowRole,
  type LogicalCommissionSet,
};
export { textOf };

export interface CommissionReward {
  id: number;
  count: number;
}

export interface CommissionAction {
  id: number;
  desc: LocalizedText;
}

export interface CommissionStep {
  id: number;
  actions: CommissionAction[];
}

export interface CommissionUnlockFeature {
  id: number;
  names: LocalizedText;
}

export interface CommissionTaskType {
  id: number;
  names: LocalizedText;
  tab_icon: string | null;
  top_icon: string | null;
  task_count: number;
}

export interface CommissionTaskSet {
  id: number;
  names: LocalizedText;
  titles: LocalizedText;
  descs: LocalizedText;
}

export interface CommissionDialogueStats {
  scenario_count: number;
  line_count: number;
  synopsis_count: number;
  has_choices: boolean;
  types: string[];
}

export interface CommissionTask {
  id: number;
  type_id: number | null;
  set_id: number | null;
  names: LocalizedText;
  subheads: LocalizedText;
  descs: LocalizedText;
  areas: LocalizedText;
  rewards: CommissionReward[];
  steps: CommissionStep[];
  unlock_feature_ids?: number[];
  unlock_features?: CommissionUnlockFeature[];
  hunt_id?: number | null;
  hunt_names?: LocalizedText | null;
  next_task_ids?: number[];
  prev_task_ids?: number[];
  parent_task_ids?: number[];
  child_task_ids?: number[];
  dialogue_bucket?: string | null;
  dialogue_stats?: CommissionDialogueStats | null;
  linked_task_ids?: number[];
  included_hidden_task_ids?: number[];
}

export type DialogueLineRole = 'dialog' | 'protagonist' | 'subtitle';

export interface DialogueLineBlock {
  kind: 'line';
  node: number;
  speaker: number;
  text_id: number;
  role: DialogueLineRole;
}

export interface DialogueChoiceOption {
  node: number;
  text_id: number | null;
  flags: string[];
  unlock_text_id: number | null;
  blocks: CommissionDialogueBlock[];
}

export interface DialogueChoiceGroupBlock {
  kind: 'choice_group';
  node: number;
  timed: boolean;
  countdown: number | null;
  pov: boolean;
  options: DialogueChoiceOption[];
}

export interface DialogueVarBranchItem {
  node: number;
  cond: string;
  fallback: boolean;
  blocks: CommissionDialogueBlock[];
}

export interface DialogueVarBranchBlock {
  kind: 'var_branch';
  node: number;
  branches: DialogueVarBranchItem[];
}

export interface DialogueCycleBackBlock {
  kind: 'cycle_back';
  target_node: number;
}

export type CommissionDialogueBlock =
  | DialogueLineBlock
  | DialogueChoiceGroupBlock
  | DialogueVarBranchBlock
  | DialogueCycleBackBlock;

export interface CommissionScenario {
  id: number;
  type: 'A' | 'B' | 'C' | 'E1' | 'F' | 'G';
  source: string;
  step_id: number | null;
  from_hidden_task: number | null;
  chapter_meta: { chapter?: number; act?: number; section?: number; cut?: number } | null;
  line_count: number;
  synopses: number[];
  blocks: CommissionDialogueBlock[];
}

export interface CommissionTaskDialogue {
  bucket: string;
  speaker_ids: number[];
  scenarios: CommissionScenario[];
}

export interface CommissionsDialoguesData {
  _meta: { schema_version: string; generated_at: string };
  stats: Record<string, unknown>;
  protagonist: {
    female: LocalizedText;
    male: LocalizedText;
  };
  speakers: Record<string, LocalizedText | null>;
  texts: Record<string, LocalizedText>;
  buckets: Record<string, number[]>;
  tasks: Record<string, CommissionTaskDialogue>;
}

export interface CommissionsData {
  _meta: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  task_types: CommissionTaskType[];
  task_sets: CommissionTaskSet[];
  tasks: CommissionTask[];
}

export const commissionsData = loadWikiJson<CommissionsData>('commissions.json');

/** 全部原始可见委托（234 条，供静态路由 [id].astro 保持全量直达防断链） */
export const allCommissions = [...commissionsData.tasks].sort((a, b) => a.id - b.id);

/** 经单源事实模块分流、集合合并与拓扑重排后的全站委托摘要 */
export const commissionSummary = summarizeCommissions(allCommissions);

/** 公开委托列表（198 条，已按主线优先与逻辑拓扑顺位排序） */
export const publicCommissions = commissionSummary.publicTasks;

/** 兼容既有导出名：默认指向全部可路由委托 */
export const commissions = allCommissions;

export const archivedCommissionIds = commissionSummary.archivedIds;
export const logicalTaskSets = commissionSummary.logicalSets;

const rawTaskTypes = commissionsData.task_types;
export const taskTypes = [...rawTaskTypes].sort((a, b) => typeOrderRank(a.id) - typeOrderRank(b.id));
export const taskSets = [...commissionsData.task_sets].sort((a, b) => a.id - b.id);

const taskTypeByIdMap = new Map(taskTypes.map((entry) => [entry.id, entry]));
const taskSetByIdMap = new Map(taskSets.map((entry) => [entry.id, entry]));
const logicalSetByKeyMap = new Map(logicalTaskSets.map((entry) => [entry.key, entry]));
const commissionByIdMap = new Map(allCommissions.map((task) => [task.id, task]));

export function commissionName(task: CommissionTask, lang: Locale): string {
  return textOf(task.names, lang) || `Commission ${task.id}`;
}

export function taskTypeById(id: number | null | undefined): CommissionTaskType | undefined {
  return id != null ? taskTypeByIdMap.get(id) : undefined;
}

export function taskTypeName(id: number | null | undefined, lang: Locale): string {
  const type = taskTypeById(id);
  return type ? textOf(type.names, lang) || `Type ${id}` : `Type ${id}`;
}

export function taskSetName(id: number | null | undefined, lang: Locale): string {
  const set = id != null ? taskSetByIdMap.get(id) : undefined;
  return set ? textOf(set.names, lang) || `Set ${id}` : `Set ${id}`;
}

export function logicalSetName(setKey: string | null | undefined, lang: Locale): string {
  if (!setKey) return '';
  const entry = logicalSetByKeyMap.get(setKey);
  const str = COMMISSION_STRINGS[lang];
  if (!entry) return setKey;
  if (entry.kind === 'prologue') return str.prologueTitle;
  if (entry.kind === 'chapter1') {
    const base = taskSetName(entry.canonicalSetId ?? 14, lang);
    return str.chapter1Prefix.replace('{name}', base);
  }
  return entry.canonicalSetId != null ? taskSetName(entry.canonicalSetId, lang) : setKey;
}

export function commissionArchiveReason(id: number): CommissionArchiveReason | null {
  return commissionSummary.archiveReasonById.get(id) ?? null;
}

export function isArchivedCommission(id: number): boolean {
  return archivedCommissionIds.has(id);
}

export function commissionPlacement(id: number): CommissionPlacement<CommissionTask> | undefined {
  return commissionSummary.placementById.get(id);
}

export function clusterMembersOf(id: number): CommissionTask[] {
  const pl = commissionPlacement(id);
  if (!pl) return [];
  const ids = commissionSummary.clusterTaskIds.get(pl.clusterKey) ?? [];
  if (ids.length <= 1) return [];
  return ids
    .map((tid) => commissionByIdMap.get(tid))
    .filter((t): t is CommissionTask => Boolean(t));
}

export function rewardItemName(itemId: number, lang: Locale): string {
  const item = itemById.get(itemId);
  return textOf(item?.names, lang) || `Item ${itemId}`;
}

export function rewardItemIcon(itemId: number): string | null {
  return itemById.get(itemId)?.icon ?? null;
}

export function rewardItemRarity(itemId: number): number {
  return itemById.get(itemId)?.rarity ?? 1;
}

export function publicTasksOfType(typeId: number): CommissionTask[] {
  return publicCommissions.filter((task) => task.type_id === typeId);
}

/** 兼容旧调用：返回该大类的公开委托 */
export function tasksOfType(typeId: number): CommissionTask[] {
  return publicTasksOfType(typeId);
}

/** 有公开任务渲染的类型（按主线优先顺序） */
export const displayTaskTypes = taskTypes.filter((type) => publicTasksOfType(type.id).length > 0);

/** 兼容旧导出：按去重后的逻辑集合列表导出 */
export const usedTaskSets = logicalTaskSets;

export interface CommissionListGroupView {
  setKey: string | null;
  placements: CommissionPlacement<CommissionTask>[];
}

export interface CommissionListCategoryView {
  type: CommissionTaskType;
  totalCount: number;
  groups: CommissionListGroupView[];
}

export const commissionListCategories: CommissionListCategoryView[] = displayTaskTypes.map((type) => {
  const typePlacements = commissionSummary.placements.filter((pl) => pl.typeId === type.id);
  const groups: CommissionListGroupView[] = [];
  const byKey = new Map<string | null, CommissionPlacement<CommissionTask>[]>();
  for (const pl of typePlacements) {
    if (!byKey.has(pl.logicalSetKey)) {
      const arr: CommissionPlacement<CommissionTask>[] = [];
      byKey.set(pl.logicalSetKey, arr);
      groups.push({ setKey: pl.logicalSetKey, placements: arr });
    }
    byKey.get(pl.logicalSetKey)!.push(pl);
  }
  return {
    type,
    totalCount: typePlacements.length,
    groups,
  };
});

export function commissionById(id: number): CommissionTask | undefined {
  return commissionByIdMap.get(id);
}

let cachedDialogues: CommissionsDialoguesData | null = null;

export function getCommissionsDialogues(): CommissionsDialoguesData {
  if (!cachedDialogues) {
    cachedDialogues = loadWikiJson<CommissionsDialoguesData>('commissions_dialogues.json');
  }
  return cachedDialogues;
}

export function dialogueOfTask(taskId: number): CommissionTaskDialogue | null {
  return getCommissionsDialogues().tasks[String(taskId)] ?? null;
}

export function protagonistNames(lang: Locale = 'zh'): { f: string; m: string } {
  const data = getCommissionsDialogues();
  return {
    f: textOf(data.protagonist.female, lang) || '雾宁',
    m: textOf(data.protagonist.male, lang) || '海基',
  };
}

export function dialogueSpeakerRaw(speakerId: number, lang: Locale = 'zh'): string {
  const entry = getCommissionsDialogues().speakers[String(speakerId)];
  return entry ? textOf(entry, lang) : '';
}

export function dialogueTextRaw(locId: number, lang: Locale = 'zh'): string {
  const entry = getCommissionsDialogues().texts[String(locId)];
  return entry ? textOf(entry, lang) : '';
}
