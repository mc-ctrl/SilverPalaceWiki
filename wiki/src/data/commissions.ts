import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { itemById } from './items';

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

/** 任务类型按游戏内显示顺序排列（由导出器排序，勿重排） */
export const taskTypes = commissionsData.task_types;
export const taskSets = [...commissionsData.task_sets].sort((a, b) => a.id - b.id);
export const commissions = [...commissionsData.tasks].sort((a, b) => a.id - b.id);

const taskTypeByIdMap = new Map(taskTypes.map((entry) => [entry.id, entry]));
const taskSetByIdMap = new Map(taskSets.map((entry) => [entry.id, entry]));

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

export function tasksOfType(typeId: number): CommissionTask[] {
  return commissions.filter((task) => task.type_id === typeId);
}

/** 有任务渲染的类型（按游戏显示顺序），突发事件(0 条)不含在内 */
export const displayTaskTypes = taskTypes.filter((type) => tasksOfType(type.id).length > 0);

/** 实际被任务引用的集合（27 个中仅 14 个被使用） */
export const usedTaskSets = taskSets.filter((set) =>
  commissions.some((task) => task.set_id === set.id),
);
