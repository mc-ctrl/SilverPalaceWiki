import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';

export type SparrowMailCategoryKey = 'personal' | 'archive' | 'records';
export type SparrowMailEventKey = 'affinity' | 'commission' | 'achieve' | 'world_level';

export interface SparrowMailCategory {
  id: number;
  key: SparrowMailCategoryKey;
  names: LocalizedText;
  icon: string | null;
  count: number;
}

export interface SparrowMailFollowUp {
  id: number;
  title: LocalizedText;
  receiver: LocalizedText;
  sender: LocalizedText;
  content: LocalizedText;
}

export interface SparrowMailReplyOption {
  option_id: number;
  title: LocalizedText;
  content: LocalizedText;
  follow_up: SparrowMailFollowUp | null;
}

export interface SparrowMailLetter {
  id: number;
  category: number;
  category_key: SparrowMailCategoryKey;
  open_type: number;
  is_wax_sealed: boolean;
  event_type: number;
  event_key: SparrowMailEventKey;
  trigger_args: number[];
  title: LocalizedText;
  receiver: LocalizedText;
  sender: LocalizedText;
  reply_receiver: LocalizedText;
  sender_icon: string | null;
  content: LocalizedText;
  has_gender_tag: boolean;
  character_id: number | null;
  affinity_unlock_level: number | null;
  commission_id: number | null;
  related_commission_ids: number[];
  special_letter_item_id: number | null;
  related_module_href: string | null;
  reply_temp_mismatch?: boolean;
  replies: SparrowMailReplyOption[];
}

export interface SparrowMailData {
  _meta: {
    schema_version: string;
    generated_at: string;
    description: string;
    source_files: string[];
  };
  stats: {
    letter_count: number;
    category_count: number;
    affinity_letter_count: number;
    commission_letter_count: number;
    achievement_letter_count: number;
    follow_up_count: number;
    player_reply_count: number;
    wax_sealed_count: number;
  };
  module_name: LocalizedText;
  categories: SparrowMailCategory[];
  letters: SparrowMailLetter[];
}

export const sparrowMailData = loadWikiJson<SparrowMailData>('sparrow_mail.json');
export const sparrowMailCategories: SparrowMailCategory[] = sparrowMailData.categories;
export const sparrowMailCategoryById = new Map<number, SparrowMailCategory>(
  sparrowMailCategories.map((c) => [c.id, c]),
);
export const sparrowMailCategoryByKey = new Map<SparrowMailCategoryKey, SparrowMailCategory>(
  sparrowMailCategories.map((c) => [c.key, c]),
);

export const sparrowMailLetters: SparrowMailLetter[] = sparrowMailData.letters;
export const sparrowMailById = new Map<number, SparrowMailLetter>(
  sparrowMailLetters.map((l) => [l.id, l]),
);

export const sparrowMailByCharacterId = new Map<number, SparrowMailLetter[]>();
export const sparrowMailByCommissionId = new Map<number, SparrowMailLetter[]>();
export const sparrowMailBySpecialItemId = new Map<number, SparrowMailLetter>();
const specialLetterByCharId = new Map<number, SparrowMailLetter>();

for (const letter of sparrowMailLetters) {
  if (letter.character_id != null) {
    const list = sparrowMailByCharacterId.get(letter.character_id) ?? [];
    list.push(letter);
    sparrowMailByCharacterId.set(letter.character_id, list);
    if (letter.event_type === 5) {
      specialLetterByCharId.set(letter.character_id, letter);
    }
  }
  const commIds = new Set<number>();
  if (letter.commission_id != null) commIds.add(letter.commission_id);
  for (const tid of letter.related_commission_ids ?? []) commIds.add(tid);
  for (const tid of commIds) {
    const list = sparrowMailByCommissionId.get(tid) ?? [];
    list.push(letter);
    sparrowMailByCommissionId.set(tid, list);
  }
  if (letter.special_letter_item_id != null) {
    sparrowMailBySpecialItemId.set(letter.special_letter_item_id, letter);
  }
}

export function sparrowMailSpecialOfCharacter(charId: number): SparrowMailLetter | null {
  return specialLetterByCharId.get(charId) ?? null;
}

export function sparrowMailTitle(letter: SparrowMailLetter, lang: Locale): string {
  return textOf(letter.title, lang) || `#${letter.id}`;
}

export function sparrowMailCategoryName(catId: number, lang: Locale): string {
  const cat = sparrowMailCategoryById.get(catId);
  return cat ? textOf(cat.names, lang) : '';
}

export function sparrowMailSenderLabel(letter: SparrowMailLetter, lang: Locale): string {
  const s = textOf(letter.sender, lang).replace(/\s+/g, ' ').trim();
  if (s) return s;
  const rr = textOf(letter.reply_receiver, lang).replace(/\s+/g, ' ').trim();
  if (rr) return rr;
  return '';
}

export { textOf };
