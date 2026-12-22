import type { Locale } from './i18n';
import { loadWikiJson, type LocalizedText } from './shared';
import {
  hasStepDeviceDiff,
  rawStepContentForDevice,
  renderTutorialRichText,
  stripTutorialRichText,
  type StepContentIds,
  type TutorialInputDevice,
} from './tutorialRichText';

export interface TutorialCategory {
  id: number;
  names: LocalizedText;
  icon: string;
  entry_count: number;
  page_count: number;
  image_page_count: number;
  video_page_count: number;
}

export interface TutorialReward {
  id: number;
  count: number;
}

export interface TutorialStepMedia {
  kind: 'image' | 'video';
  image?: string;
  video_key?: string;
}

export interface TutorialStep {
  id: number;
  source_page: number;
  title_id: number;
  content_ids: StepContentIds;
  media: TutorialStepMedia;
}

export interface TutorialEntry {
  id: number;
  group_id: number;
  category_id: number;
  sort: number;
  title_id: number;
  unlock_condition_id: number | null;
  drop_id: number | null;
  rewards: TutorialReward[];
  has_image: boolean;
  image_count: number;
  video_count: number;
  steps: TutorialStep[];
}

export interface TutorialsStats {
  category_count: number;
  entry_count: number;
  page_count: number;
  image_page_count: number;
  video_page_count: number;
  unique_image_count: number;
  unique_video_count: number;
  playable_video_count: number;
  text_key_count: number;
  raw_group_count: number;
  raw_page_count: number;
}

export interface TutorialsData {
  _meta: {
    schema_version: string;
    generated_at: string;
    description?: string;
    source_files?: string[];
    audit?: {
      unlisted_group_count: number;
      unlisted_page_count: number;
      video_pages_without_playable: number;
    };
  };
  stats: TutorialsStats;
  module_names: LocalizedText;
  categories: TutorialCategory[];
  texts: Record<string, LocalizedText>;
  entries: TutorialEntry[];
}

export const tutorialsData = loadWikiJson<TutorialsData>('tutorials.json');

export const tutorialStats = tutorialsData.stats;
export const tutorialModuleNames = tutorialsData.module_names;
export const tutorialCategories = [...tutorialsData.categories].sort((a, b) => a.id - b.id);
export const tutorialCategoryById = new Map(tutorialCategories.map((c) => [c.id, c]));
export const tutorialTexts = tutorialsData.texts;
export const tutorialEntries = [...tutorialsData.entries].sort(
  (a, b) => a.category_id - b.category_id || a.id - b.id,
);
export const tutorialById = new Map(tutorialEntries.map((e) => [e.id, e]));

export function tutorialTextById(textId: number, lang: Locale): string {
  const loc = tutorialTexts[String(textId)];
  if (!loc) return '';
  return loc[lang]?.trim() || loc.zh?.trim() || '';
}

export function tutorialEntryTitle(entry: TutorialEntry, lang: Locale): string {
  return stripTutorialRichText(tutorialTextById(entry.title_id, lang), lang, 'keyboard');
}

export function tutorialStepTitle(step: TutorialStep, lang: Locale): string {
  return stripTutorialRichText(tutorialTextById(step.title_id, lang), lang, 'keyboard');
}

/** 提取某一条目下与首步标题不同的去重分标题列表（供目录副标题与全站搜索使用）。 */
export function tutorialSubTitles(entry: TutorialEntry, lang: Locale): string[] {
  const primary = tutorialEntryTitle(entry, lang);
  const seen = new Set<string>([primary]);
  const out: string[] = [];
  for (const step of entry.steps) {
    const t = tutorialStepTitle(step, lang);
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

export function tutorialStepHtml(
  step: TutorialStep,
  lang: Locale,
  device: TutorialInputDevice = 'keyboard',
): string {
  const raw = rawStepContentForDevice(tutorialTexts, step.content_ids, lang, device);
  return renderTutorialRichText(raw, lang, device);
}

export function tutorialStepPlain(
  step: TutorialStep,
  lang: Locale,
  device: TutorialInputDevice = 'keyboard',
): string {
  const raw = rawStepContentForDevice(tutorialTexts, step.content_ids, lang, device);
  return stripTutorialRichText(raw, lang, device);
}

export function tutorialStepHasDeviceDiff(step: TutorialStep): boolean {
  return hasStepDeviceDiff(tutorialTexts, step.content_ids, 'zh');
}

export function tutorialCategoryName(catId: number, lang: Locale): string {
  const cat = tutorialCategoryById.get(catId);
  if (!cat) return '';
  return cat.names[lang]?.trim() || cat.names.zh?.trim() || '';
}
