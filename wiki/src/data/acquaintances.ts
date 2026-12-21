import {
  characters,
  characterById,
  affinityRules,
  affinityGifts,
  affinityGiftByItemId,
  affinityLocations,
  affinityLocationById,
  affinityDailyEvents,
  affinityAssistantPositions,
  affinityOfficialGuides,
  affinityUiTerms,
  affinityTerm,
  type Character,
  type AffinityGiftDef,
  type AffinityLocationDef,
  type BioAppointment,
  type BioMemoir,
} from './characters';
import { sparrowMailByCommissionId, type SparrowMailLetter } from './sparrowMail';

/** All 19 playable non-protagonist Acquaintance characters (5★ first, then ID asc) */
export const acquaintances: Character[] = characters
  .filter((c) => Boolean(c.bio))
  .sort((a, b) => b.rarity - a.rarity || a.id - b.id);

export const acquaintanceById = new Map<number, Character>(
  acquaintances.map((c) => [c.id, c]),
);

/** Detective protagonists (1001 Munin / 1002 Hugin) who do not participate in Acquaintances */
export const protagonistCharacters: Character[] = [1001, 1002]
  .map((id) => characterById.get(id))
  .filter((c): c is Character => Boolean(c));

export interface GiftMatrixEntry {
  gift: AffinityGiftDef;
  tier: 'exclusive' | 'r5' | 'r4' | 'universal';
  totalExp: number;
  recipients: Character[];
}

const TIER_ORDER: Record<GiftMatrixEntry['tier'], number> = {
  exclusive: 0,
  r5: 1,
  r4: 2,
  universal: 3,
};

export const giftMatrixEntries: GiftMatrixEntry[] = affinityGifts
  .map((gift): GiftMatrixEntry => {
    const tier: GiftMatrixEntry['tier'] =
      gift.kind === 'exclusive'
        ? 'exclusive'
        : gift.kind === 'universal'
          ? 'universal'
          : gift.rarity >= 5
            ? 'r5'
            : 'r4';
    const recipientIds = gift.kind === 'exclusive' ? gift.limit_character_ids : gift.prefer_character_ids;
    const recipients = recipientIds
      .map((cid) => acquaintanceById.get(cid))
      .filter((c): c is Character => Boolean(c))
      .sort((a, b) => b.rarity - a.rarity || a.id - b.id);
    return {
      gift,
      tier,
      totalExp: gift.basic_exp + gift.extra_exp,
      recipients,
    };
  })
  .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.gift.item_id - b.gift.item_id);

export interface StrollSpotAggregate {
  location: AffinityLocationDef;
  characters: Array<{ character: Character; unlock_level: number }>;
}

export const allStrollSpotsWithChars: StrollSpotAggregate[] = affinityLocations.map((location) => {
  const matched: Array<{ character: Character; unlock_level: number }> = [];
  for (const ch of acquaintances) {
    const hit = (ch.bio?.stroll_locations ?? []).find((sl) => sl.location_id === location.id);
    if (hit) {
      matched.push({ character: ch, unlock_level: hit.unlock_level });
    }
  }
  matched.sort((a, b) => a.unlock_level - b.unlock_level || b.character.rarity - a.character.rarity || a.character.id - b.character.id);
  return { location, characters: matched };
});

export interface RendezvousAggregate {
  character: Character;
  appointment: BioAppointment;
  invitationMail: SparrowMailLetter | null;
}

export const allRendezvousList: RendezvousAggregate[] = acquaintances.flatMap((character) =>
  (character.bio?.appointments ?? []).map((appointment) => {
    let invitationMail: SparrowMailLetter | null = null;
    for (const tid of appointment.task_ids) {
      const mails = sparrowMailByCommissionId.get(tid);
      if (mails && mails.length > 0) {
        invitationMail = mails[0];
        break;
      }
    }
    return { character, appointment, invitationMail };
  }),
);

export interface MemoirGalleryItem {
  character: Character;
  memoir: BioMemoir;
}

export const allMemoirGalleryItems: MemoirGalleryItem[] = acquaintances.flatMap((character) =>
  (character.bio?.memoirs ?? []).map((memoir) => ({ character, memoir })),
);

export {
  affinityRules,
  affinityGifts,
  affinityGiftByItemId,
  affinityLocations,
  affinityLocationById,
  affinityDailyEvents,
  affinityAssistantPositions,
  affinityOfficialGuides,
  affinityUiTerms,
  affinityTerm,
};
