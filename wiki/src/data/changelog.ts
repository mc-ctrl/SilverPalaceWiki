import type { Locale, Strings } from './i18n';
import rawDoc from './changelog.json';

export type ChangelogCategory = 'feature' | 'data' | 'refactor' | 'fix';
export type ChangelogEdition = 'zh' | 'en';

export interface BilingualText {
  zh: string;
  en: string;
}

export interface ChangelogLink {
  href: string;
  moduleKey?: string;
  label?: BilingualText;
}

export interface ChangelogCommitRef {
  hash: string;
  short: string;
  committedAt: string;
}

export interface ChangelogVersionMeta {
  version: string;
  anchor: string;
  dateFrom: string;
  dateTo: string;
  headline: BilingualText;
}

export interface ChangelogEntry {
  id: string;
  gameVersion: string;
  date: string;
  type: ChangelogCategory;
  modules: string[];
  title: BilingualText;
  summary: BilingualText;
  highlights: BilingualText[];
  links?: ChangelogLink[];
  commits: ChangelogCommitRef[];
  draft?: boolean;
}

export interface ChangelogIgnoredCommit {
  hash: string;
  short: string;
  reason: string;
}

export interface ChangelogDocument {
  schemaVersion: number;
  repoUrl: string;
  versions: ChangelogVersionMeta[];
  entries: ChangelogEntry[];
  ignoredCommits: ChangelogIgnoredCommit[];
}

export const CHANGELOG_CATEGORY_ORDER: readonly ChangelogCategory[] = [
  'feature',
  'data',
  'refactor',
  'fix',
];

/** Canonical display ordering of Wiki modules (matches sidebar navigation order). */
export const CHANGELOG_MODULE_ORDER: readonly string[] = [
  'characters',
  'acquaintances',
  'motives',
  'equipment',
  'reactor',
  'items',
  'enemies',
  'dungeons',
  'abyss',
  'hotel',
  'achievements',
  'commissions',
  'memory-vault',
  'sparrow-mail',
  'city-affairs',
  'guides',
  'tutorials',
];

export const MODULE_NAV_LABEL_KEY: Record<string, keyof Strings> = {
  characters: 'navCharacters',
  acquaintances: 'navAcquaintances',
  motives: 'navMotives',
  equipment: 'navEquipment',
  reactor: 'navReactor',
  items: 'navItems',
  enemies: 'navEnemies',
  dungeons: 'navDungeons',
  abyss: 'navAbyss',
  hotel: 'navHotel',
  achievements: 'navAchievements',
  commissions: 'navCommissions',
  'memory-vault': 'navMemoryVault',
  'sparrow-mail': 'navSparrowMail',
  'city-affairs': 'navCityAffairs',
  guides: 'navGuides',
  tutorials: 'navTutorials',
};

/**
 * 与攻略专栏保持完全一致的双语正文口径：
 * - 简体中文（zh）与繁体中文（zhtw）展示中文版日志正文；
 * - 其余 10 种语言展示英文版日志正文。
 */
export function changelogEditionOf(lang: Locale): ChangelogEdition {
  return lang === 'zh' || lang === 'zhtw' ? 'zh' : 'en';
}

export function changelogText(text: BilingualText, lang: Locale): string {
  return text[changelogEditionOf(lang)];
}

export const changelogDoc = rawDoc as ChangelogDocument;

export const changelogVersions: readonly ChangelogVersionMeta[] = changelogDoc.versions;

function primaryCommitTs(entry: ChangelogEntry): string {
  return entry.commits[0]?.committedAt ?? `${entry.date}T00:00:00+08:00`;
}

export const changelogEntries: readonly ChangelogEntry[] = [...changelogDoc.entries].sort((a, b) => {
  const byDate = b.date.localeCompare(a.date);
  if (byDate !== 0) return byDate;
  return primaryCommitTs(b).localeCompare(primaryCommitTs(a));
});

export const latestChangelogEntry: ChangelogEntry | undefined = changelogEntries[0];

export function recentChangelogEntries(limit = 5): ChangelogEntry[] {
  return changelogEntries.slice(0, limit);
}

export interface ChangelogVersionGroup {
  meta: ChangelogVersionMeta;
  entries: ChangelogEntry[];
}

export const changelogVersionGroups: readonly ChangelogVersionGroup[] = changelogVersions.map(
  (meta) => ({
    meta,
    entries: changelogEntries.filter((entry) => entry.gameVersion === meta.version),
  }),
);

export const changelogCategoryCounts: Record<ChangelogCategory, number> = {
  feature: changelogEntries.filter((e) => e.type === 'feature').length,
  data: changelogEntries.filter((e) => e.type === 'data').length,
  refactor: changelogEntries.filter((e) => e.type === 'refactor').length,
  fix: changelogEntries.filter((e) => e.type === 'fix').length,
};

const usedModuleSet = new Set(changelogEntries.flatMap((e) => e.modules));

export const changelogUsedModules: readonly string[] = CHANGELOG_MODULE_ORDER.filter((m) =>
  usedModuleSet.has(m),
);

export function commitGithubUrl(hash: string): string {
  const base = changelogDoc.repoUrl.replace(/\/+$/, '');
  return `${base}/commit/${hash}`;
}
