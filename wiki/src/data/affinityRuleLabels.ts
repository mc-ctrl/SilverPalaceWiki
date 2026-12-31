import { fmt } from './i18n';
import type { PageI18nCollector } from './pageI18n';
import { affinityRules } from './characters';
import { CHARACTER_BIO_STRINGS } from './characterBioStrings';

const numFmt = new Intl.NumberFormat('en-US');

export function bindAffinityRules(p: PageI18nCollector, totalExp = 13600) {
  const preference = p.tf((l) => CHARACTER_BIO_STRINGS[l].giftRuleNonPreferred);
  const lblGiftRuleDaily = p.tf((l) =>
    fmt(CHARACTER_BIO_STRINGS[l].giftRuleDailyLimit, {
      perChar: affinityRules?.daily_gift_limit_per_char ?? 3,
      all: affinityRules?.daily_gift_limit_all ?? 12,
      dailyCap: affinityRules?.daily_event_cap ?? 200,
      invite: affinityRules?.daily_invite_limit ?? 2,
    }),
  );
  const lblGiftRuleEff = p.tf((l) =>
    fmt(CHARACTER_BIO_STRINGS[l].giftRuleEfficiency, {
      ret: numFmt.format(affinityRules?.return_gift_threshold ?? 2000),
      eff: numFmt.format(affinityRules?.efficiency_threshold ?? 3500),
    }),
  );
  const lblGiftMood = p.tf((l) =>
    fmt(CHARACTER_BIO_STRINGS[l].giftRuleMood, {
      perChar: affinityRules?.daily_gift_limit_per_char ?? 3,
      extraCnt: affinityRules?.efficiency_extra_count ?? 1,
      rate: affinityRules?.efficiency_extra_rate_pct ?? 100,
    }),
  );
  const butler = affinityRules?.butler;
  const lblButler = butler && p.tf((l) =>
    fmt(CHARACTER_BIO_STRINGS[l].butlerTrust, {
      hours: butler.interval_hours,
      storage: butler.storage_hours,
      gain: butler.gain,
      max: butler.max_gain,
    }),
  );
  const lblGiftRuleMaxCalc = p.tf((l) =>
    fmt(CHARACTER_BIO_STRINGS[l].giftRuleMaxLevelCalc, {
      maxLv: affinityRules?.max_level ?? 10,
      total: numFmt.format(totalExp),
    }),
  );
  return [preference, lblGiftRuleDaily, lblGiftRuleEff, lblGiftMood,
    ...(lblButler ? [lblButler] : []), lblGiftRuleMaxCalc];
}
