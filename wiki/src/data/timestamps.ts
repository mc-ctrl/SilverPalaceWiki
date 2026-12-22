import { loadWikiJson } from './shared';
import { latestChangelogEntry } from './changelog';

interface MetaDoc {
  _meta?: { generated_at?: string };
}

function readGeneratedAt(filename: string): string {
  const doc = loadWikiJson<MetaDoc>(filename);
  return doc._meta?.generated_at ?? '';
}

function maxIso(values: string[]): string {
  return values.filter(Boolean).sort().at(-1) ?? '';
}

export const MODULE_GENERATED_AT: Record<string, string> = {
  characters: readGeneratedAt('characters.json'),
  acquaintances: maxIso([
    readGeneratedAt('characters.json'),
    readGeneratedAt('sparrow_mail.json'),
  ]),
  motives: readGeneratedAt('motives.json'),
  equipment: readGeneratedAt('equipment.json'),
  reactor: readGeneratedAt('reactor.json'),
  items: readGeneratedAt('items.json'),
  enemies: readGeneratedAt('enemies.json'),
  dungeons: readGeneratedAt('dungeons_wiki_data.json'),
  abyss: readGeneratedAt('abyss_wiki_data.json'),
  hotel: maxIso([
    readGeneratedAt('hotel.json'),
    readGeneratedAt('wpgem.json'),
    readGeneratedAt('wantedposterbless.json'),
    readGeneratedAt('wantedposterrelic.json'),
  ]),
  achievements: readGeneratedAt('achievements.json'),
  commissions: maxIso([
    readGeneratedAt('commissions.json'),
    readGeneratedAt('commissions_dialogues.json'),
  ]),
  'memory-vault': readGeneratedAt('memory_vault.json'),
  'sparrow-mail': readGeneratedAt('sparrow_mail.json'),
  'city-affairs': readGeneratedAt('city_affairs.json'),
  tutorials: readGeneratedAt('tutorials.json'),
  changelog: latestChangelogEntry?.date ?? '',
};

export const LATEST_DATA_GENERATED_AT: string = maxIso(Object.values(MODULE_GENERATED_AT));

export function moduleGeneratedAt(activeNav?: string): string {
  if (activeNav && MODULE_GENERATED_AT[activeNav]) {
    return MODULE_GENERATED_AT[activeNav];
  }
  return LATEST_DATA_GENERATED_AT;
}
