import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { itemById } from './items';

export { textOf };

export interface AchievementCategory {
  id: number;
  names: LocalizedText;
  main_icon: string | null;
  tab_icon: string | null;
  sort: number;
}

export interface AchievementGroup {
  id: number;
  category_id: number;
  names: LocalizedText;
  contents: LocalizedText;
  icon: string | null;
  sort: number;
  achievement_ids: number[];
}

export interface AchievementRewardItem {
  id: number;
  count: number;
}

export interface Achievement {
  id: number;
  group_id: number;
  category_id: number;
  names: LocalizedText;
  contents: LocalizedText;
  sort: number;
  rarity: number;
  rarity_name: string;
  rarity_name_en: string;
  medal_icon: string | null;
  visibility: number;
  sub_type: number;
  need_count: number;
  args: string[];
  rewards: { items: AchievementRewardItem[] };
}

export interface AchievementsData {
  _meta: { schema_version: string; generated_at: string };
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  categories: AchievementCategory[];
  groups: AchievementGroup[];
  achievements: Achievement[];
}

export const achievementsData = loadWikiJson<AchievementsData>('achievements.json');

export const achievementCategories = [...achievementsData.categories].sort(
  (a, b) => a.sort - b.sort || a.id - b.id,
);
export const achievementGroups = [...achievementsData.groups].sort(
  (a, b) => a.sort - b.sort || a.id - b.id,
);
export const achievements = [...achievementsData.achievements].sort((a, b) => a.id - b.id);

export const ACHIEVEMENT_RARITY_NAMES: Record<number, LocalizedText> = {
  1: { zh: '铜', en: 'Bronze', ko: '동', zhtw: '銅', ja: '銅', de: 'Bronze', es: 'Bronce', fr: 'Bronze', id: 'Perunggu', pt: 'Bronze', ru: 'Бронза', th: 'ทองแดง' },
  2: { zh: '银', en: 'Silver', ko: '은', zhtw: '銀', ja: '銀', de: 'Silber', es: 'Plata', fr: 'Argent', id: 'Perak', pt: 'Prata', ru: 'Серебро', th: 'เงิน' },
  3: { zh: '金', en: 'Gold', ko: '금', zhtw: '金', ja: '金', de: 'Gold', es: 'Oro', fr: 'Or', id: 'Emas', pt: 'Ouro', ru: 'Золото', th: 'ทอง' },
};

const categoryById = new Map(achievementCategories.map((entry) => [entry.id, entry]));
const groupById = new Map(achievementGroups.map((entry) => [entry.id, entry]));

export function achievementName(achievement: Achievement, lang: Locale): string {
  return textOf(achievement.names, lang) || `Achievement ${achievement.id}`;
}

export function achievementRarityName(rarity: number, lang: Locale): string {
  return textOf(ACHIEVEMENT_RARITY_NAMES[rarity], lang) || String(rarity);
}

export function categoryName(id: number, lang: Locale): string {
  const row = categoryById.get(id);
  return row ? textOf(row.names, lang) || `Category ${id}` : `Category ${id}`;
}

export function groupName(id: number, lang: Locale): string {
  const row = groupById.get(id);
  return row ? textOf(row.names, lang) || `Group ${id}` : `Group ${id}`;
}

export function rewardItemName(itemId: number, lang: Locale): string {
  const item = itemById.get(itemId);
  return textOf(item?.names, lang) || `Item ${itemId}`;
}

export function rewardItemIcon(itemId: number): string | null {
  return itemById.get(itemId)?.icon ?? null;
}

export function groupsOfCategory(categoryId: number): AchievementGroup[] {
  return achievementGroups.filter((group) => group.category_id === categoryId);
}

export function achievementsOfGroup(groupId: number): Achievement[] {
  return achievements.filter((achievement) => achievement.group_id === groupId);
}
