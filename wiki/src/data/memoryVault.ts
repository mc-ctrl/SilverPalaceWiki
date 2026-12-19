import rawVault from '../../../WikiOutput/memory_vault.json';
import type { Locale } from './i18n';
import { textOf, type LocalizedText } from './shared';
import { MEMORY_VAULT_STRINGS } from './memoryVaultStrings';

export type BookUiTypeKey = 'book' | 'paper' | 'stone' | 'letter' | 'painting';

export interface MemoryVaultHall {
  id: number;
  key: 'books' | 'gossip' | 'observations' | 'epiphanies';
  order: number;
  portal_href: string | null;
  icon: string | null;
  names: LocalizedText;
}

export interface MemoryVaultSubregion {
  id: number;
  names: LocalizedText;
  area_bg: string | null;
}

export interface MemoryVaultRegion {
  id: number;
  names: LocalizedText;
  subregions: MemoryVaultSubregion[];
}

export interface MemoryVaultBook {
  compendium_id: number;
  order: number;
  book_ui_id: number;
  item_id: number;
  ui_type: number;
  ui_type_key: BookUiTypeKey;
  image: string | null;
  titles: LocalizedText;
  author1: LocalizedText | null;
  author2: LocalizedText | null;
  contents: LocalizedText;
  has_gender_tag: boolean;
}

export interface MemoryVaultGossip {
  id: number;
  compendium_id: number;
  order: number;
  region_id: number;
  subregion_id: number;
  area_bg: string | null;
  titles: LocalizedText;
  contents: LocalizedText;
  locked_hints: LocalizedText;
}

export interface MemoryVaultObservation {
  id: number;
  region_id: number;
  subregion_id: number;
  titles: LocalizedText;
  subtitles: LocalizedText | null;
  title_inferred: boolean;
  contents: LocalizedText;
  locked_hints: LocalizedText | null;
  rewards: Array<{ item_id: number; count: number }>;
}

interface MemoryVaultDataset {
  _meta: { generated_at: string };
  stats: {
    book_count: number;
    gossip_count: number;
    observation_count: number;
    observation_filtered_empty: number;
    total_entries: number;
    region_count: number;
    subregion_count: number;
    book_ui_types: Record<string, number>;
  };
  halls: MemoryVaultHall[];
  regions: MemoryVaultRegion[];
  books: MemoryVaultBook[];
  gossips: MemoryVaultGossip[];
  observations: MemoryVaultObservation[];
}

export const memoryVaultData = rawVault as unknown as MemoryVaultDataset;
export const vaultHalls = memoryVaultData.halls;
export const vaultHallByKey = new Map<MemoryVaultHall['key'], MemoryVaultHall>(
  vaultHalls.map((h) => [h.key, h]),
);
export const vaultRegions = memoryVaultData.regions;
export const vaultRegionById = new Map<number, MemoryVaultRegion>(
  vaultRegions.map((r) => [r.id, r]),
);
export const vaultSubregionById = new Map<number, MemoryVaultSubregion & { region_id: number }>();
for (const reg of vaultRegions) {
  for (const sub of reg.subregions) {
    vaultSubregionById.set(sub.id, { ...sub, region_id: reg.id });
  }
}

export const vaultBooks = [...memoryVaultData.books].sort(
  (a, b) => a.order - b.order || a.item_id - b.item_id,
);
export const vaultBookByItemId = new Map<number, MemoryVaultBook>(
  vaultBooks.map((b) => [b.item_id, b]),
);
export const vaultGossips = [...memoryVaultData.gossips].sort(
  (a, b) => a.order - b.order || a.id - b.id,
);
export const vaultObservations = [...memoryVaultData.observations].sort((a, b) => a.id - b.id);

export const memoryVaultTotal =
  vaultBooks.length + vaultGossips.length + vaultObservations.length;

export function vaultBookTitle(book: MemoryVaultBook, lang: Locale): string {
  return textOf(book.titles, lang) || `#${book.item_id}`;
}

export function vaultFormatLabel(key: BookUiTypeKey, lang: Locale): string {
  return MEMORY_VAULT_STRINGS[lang].bookFormats[key] || key;
}

export function vaultRegionName(regionId: number, lang: Locale): string {
  const reg = vaultRegionById.get(regionId);
  return reg ? textOf(reg.names, lang) : `#${regionId}`;
}

export function vaultSubregionName(subregionId: number, lang: Locale): string {
  const sub = vaultSubregionById.get(subregionId);
  return sub ? textOf(sub.names, lang) : `#${subregionId}`;
}

export { textOf };
