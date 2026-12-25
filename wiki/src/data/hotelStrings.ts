import type { Locale } from './i18n';

export interface HilbertLocalePack {
  morganeUltDiff: string;
  trigger: Record<string, string>;
  target: Record<string, string>;
  stat: Record<string, string>;
  vulnLabel: string;
  dmgReduceLabel: string;
  defShredLabel: string;
  shieldCauserHp: string;
  hotCauserHp: string;
  instantHealCauserHp: string;
  stunFlat: string;
  durationSec: string;
  permanent: string;
  cooldownSec: string;
  diffRange: string;
  recLvRange: string;
  summonBirth: string;
  summonLoop: string;
  summonDestroy: string;
  summonPeriod: string;
  embeddedTeamShield: string;
  embeddedHot: string;
  superArmor: string;
  hilbertAttackNoteAddendum: string;
  anomalies: Record<string, string>;
}

const EN_PACK: HilbertLocalePack = {
  morganeUltDiff:
    "In Hilbert's Hotel, Morgane's main-control Ultimate removes the 14.5s flower-hover standby phase from her normal Ultimate, landing immediately to resume control because character switching is disabled.",
  trigger: {
    cast_chain_skill: 'On Assist cast',
    hit_chain_skill: 'On Assist hit',
    hit_any_normal: 'On any Normal hit',
    other: 'On trigger',
  },
  target: {
    all_team: 'All Team',
    main_char: 'Main Character',
    enemy: 'Target Enemy',
    self: 'Self',
  },
  stat: {
    ATK_CriticalDamage: 'CRIT DMG',
    ATK_Abn_CriticalDamage: 'Resonance CRIT DMG',
    ATK_Abn_CriticalChance: 'Resonance CRIT Rate',
    ATK_Damage_Add_Rate: 'All-DMG Bonus',
    ATK_Multi: 'ATK',
    ATK_IgnoreTargetDefence: 'Ignore DEF',
    DEF_Multi: 'DEF',
    DEF_Damage_Sub_Rate: 'DMG Reduction',
  },
  vulnLabel: 'Vulnerability',
  dmgReduceLabel: 'DMG Reduction',
  defShredLabel: 'Target DEF',
  shieldCauserHp: "Shield = {pct}% caster's Max HP",
  hotCauserHp: "HoT {pct}% caster's Max HP / {tick}s",
  instantHealCauserHp: "Instant Heal {pct}% caster's Max HP",
  stunFlat: 'Bonus Stun +{val}',
  durationSec: '{sec}s',
  permanent: 'Permanent (battle)',
  cooldownSec: 'CD {cd}s',
  diffRange: 'Diff {range}',
  recLvRange: 'Rec. Lv.{range}',
  summonBirth: 'Wind-up {s}s',
  summonLoop: 'Duration {s}s',
  summonDestroy: 'End {s}s',
  summonPeriod: 'Every {s}s',
  embeddedTeamShield: "Team Shield {min}%–{max}% caster's Max HP (+{fmin}–{fmax}), {dur}s",
  embeddedHot: "Skill HoT {min}%–{max}% caster's Max HP (+{fmin}–{fmax}), {dur}s",
  superArmor: 'Super Armor',
  hilbertAttackNoteAddendum:
    "Hilbert's Hotel note: Each hit scales with the linked regular skill level shown in the last column (rows marked Fixed Lv.1 do not scale with skill level). Backstage assist casts do not generate regular bleed drops in Hilbert's Hotel; reactor energy values shown are base skill values.",
  anomalies: {
    intro_copied_from_ultimate:
      'In-game Assist description currently reuses this character’s normal Ultimate text and omits the actual Hotel-exclusive bonus shown above.',
    icon_copied_from_munin:
      'The in-game Assist icon currently reuses Munin’s Ultimate icon.',
    legacy_codename_in_intro:
      'In-game Assist description retains the legacy codename ("Cinderella" / 灰姑娘).',
    missing_summon_vs_intro:
      'In-game text mentions spawning 8 Rose Blooms, but the actual Hilbert Assist does not spawn blooms or trigger normal-Ultimate exclusive effects; instead it directly grants +144% Team CRIT DMG (10s).',
    def_shred_described_as_ignore:
      'In-game text says "ignore target DEF", while the actual combat effect applies a target DEF shred debuff (-{pct}% DEF).',
    target_scope_main_only:
      'In-game text says "all characters in the team", while this Hotel-exclusive bonus actually applies only to the on-field Main Character.',
    target_scope_main_only_permanent:
      'In-game text says "all characters in the team"; while the 5s HoT applies to the whole team, the +10% DMG Reduction actually applies permanently (for the battle) to the Main Character upon casting.',
    affix_self_stun_bug:
      'Mechanics quirk: the bonus Stun (+{value}) currently applies to self instead of the target enemy.',
    affix_wrong_buff_trigger_bug:
      'Mechanics quirk: an extra 25% Max Stun trigger currently checks Lorin’s Hotel ATK buff instead of this character’s own DEF shred.',
    missing_chainskill_filter:
      'The trigger condition is not restricted to Assist Skill, so any normal hit by this character in Hilbert’s Hotel can trigger this bonus/debuff.',
    unlinked_damage_growth:
      'One or more hit segments do not inherit regular skill level upgrades and remain fixed at Lv.1 scaling.',
    recommend_tag_mismatch:
      'Main display momentum tag ({master}) differs from the auto-equip Catalyst recommendation momentum tag ({rec}).',
  },
};

const ZH_PACK: HilbertLocalePack = {
  morganeUltDiff:
    '希尔伯特旅馆中的主控绝技移除了常规绝技施放巨花后的 14.5 秒留花悬停待切人阶段，召唤巨花后直接落地恢复操作（因旅馆禁用角色切换）。',
  trigger: {
    cast_chain_skill: '释放协战技时',
    hit_chain_skill: '协战技命中时',
    hit_any_normal: '任意普通伤害命中时',
    other: '触发时',
  },
  target: {
    all_team: '全队',
    main_char: '主控角色',
    enemy: '目标敌人',
    self: '自身',
  },
  stat: {
    ATK_CriticalDamage: '暴击伤害',
    ATK_Abn_CriticalDamage: '谐振暴击伤害',
    ATK_Abn_CriticalChance: '谐振暴击率',
    ATK_Damage_Add_Rate: '全伤害加成',
    ATK_Multi: '攻击力',
    ATK_IgnoreTargetDefence: '无视目标防御',
    DEF_Multi: '防御力',
    DEF_Damage_Sub_Rate: '伤害减免',
  },
  vulnLabel: '易伤',
  dmgReduceLabel: '伤害减免',
  defShredLabel: '目标防御',
  shieldCauserHp: '施法者最大生命 {pct}% 护盾',
  hotCauserHp: '每 {tick}s 回复施法者最大生命 {pct}%',
  instantHealCauserHp: '立即回复施法者最大生命 {pct}%',
  stunFlat: '追加击晕值 +{val}',
  durationSec: '持续 {sec}s',
  permanent: '本场战斗永久生效',
  cooldownSec: '内置冷却 {cd}s',
  diffRange: '难度 {range}',
  recLvRange: '推荐 Lv.{range}',
  summonBirth: '出场 {s}s',
  summonLoop: '持续 {s}s',
  summonDestroy: '收尾 {s}s',
  summonPeriod: '每 {s}s 触发',
  embeddedTeamShield: '常规全队护盾：施法者最大生命 {min}%–{max}%（+{fmin}–{fmax}），持续 {dur}s',
  embeddedHot: '常规技能持续治疗：施法者最大生命 {min}%–{max}%（+{fmin}–{fmax}），持续 {dur}s',
  superArmor: '附带霸体',
  hilbertAttackNoteAddendum:
    '希尔伯特旅馆补充：各攻击段的倍率与谐振值随末列标注的常规技能等级成长（标为“固定 Lv.1”的条目不随技能升级成长）；此外后台协战位在旅馆中不按常规产出出血液滴，表中反应釜能量仅列技能原始基础值。',
  anomalies: {
    intro_copied_from_ultimate:
      '游戏内协战技文案直接复用了常规绝技说明，未写明上方实际生效的旅馆专属额外增益。',
    icon_copied_from_munin:
      '游戏内协战技图标目前误用了雾宁的绝技图标。',
    legacy_codename_in_intro:
      '官方协战技文案仍保留旧代号「灰姑娘 / Cinderella」。',
    missing_summon_vs_intro:
      '文案描述结束时生成 8 朵玫瑰花朵，但实战协战技并不会生成花朵，也不触发常规绝技专属效果；改为直接赋予全队 +144% 暴击伤害（持续 10 秒）。',
    def_shred_described_as_ignore:
      '官方文案表述为「忽略目标防御力」，实战效果为对目标施加防御力降低（-{pct}% 防御）。',
    target_scope_main_only:
      '官方文案写「全队角色」，但旅馆专属增益实战仅对在场主控角色生效。',
    target_scope_main_only_permanent:
      '官方文案写「全队角色」；其中 5 秒持续治疗作用于全队，而 +10% 伤害减免实战为释放后对主控角色整场战斗永久生效。',
    affix_self_stun_bug:
      '机制异常：额外追加击晕值（+{value}）当前错误施加在自身而非目标敌人身上。',
    affix_wrong_buff_trigger_bug:
      '机制异常：额外追加 25% 最大晕眩值的触发条件当前错误检测了劳伦的旅馆攻击增益（而非自身减防效果）。',
    missing_chainskill_filter:
      '触发条件未限定协战奇袭技，该角色在旅馆中任意普通伤害命中均可触发此增益/减防。',
    unlinked_damage_growth:
      '部分攻击段未关联常规技能成长，实战中不会随角色技能等级提升而成长（固定按 Lv.1 结算）。',
    recommend_tag_mismatch:
      '主控展示动势标签（{master}）与活性剂自动装备推荐的主控动势标签（{rec}）不一致。',
  },
};

const ZHTW_PACK: HilbertLocalePack = {
  morganeUltDiff:
    '希爾伯特旅館中的主控絕技移除了常規絕技施放巨花後的 14.5 秒留花懸停待切人階段，召喚巨花後直接落地恢復操作（因旅館禁用角色切換）。',
  trigger: {
    cast_chain_skill: '釋放協戰技時',
    hit_chain_skill: '協戰技命中時',
    hit_any_normal: '任意普通傷害命中時',
    other: '觸發時',
  },
  target: {
    all_team: '全隊',
    main_char: '主控角色',
    enemy: '目標敵人',
    self: '自身',
  },
  stat: {
    ATK_CriticalDamage: '暴擊傷害',
    ATK_Abn_CriticalDamage: '諧振暴擊傷害',
    ATK_Abn_CriticalChance: '諧振暴擊率',
    ATK_Damage_Add_Rate: '全傷害加成',
    ATK_Multi: '攻擊力',
    ATK_IgnoreTargetDefence: '無視目標防禦',
    DEF_Multi: '防禦力',
    DEF_Damage_Sub_Rate: '傷害減免',
  },
  vulnLabel: '易傷',
  dmgReduceLabel: '傷害減免',
  defShredLabel: '目標防禦',
  shieldCauserHp: '施法者最大生命 {pct}% 護盾',
  hotCauserHp: '每 {tick}s 回復施法者最大生命 {pct}%',
  instantHealCauserHp: '立即回復施法者最大生命 {pct}%',
  stunFlat: '追加擊暈值 +{val}',
  durationSec: '持續 {sec}s',
  permanent: '本場戰鬥永久生效',
  cooldownSec: '內置冷卻 {cd}s',
  diffRange: '難度 {range}',
  recLvRange: '推薦 Lv.{range}',
  summonBirth: '出場 {s}s',
  summonLoop: '持續 {s}s',
  summonDestroy: '收尾 {s}s',
  summonPeriod: '每 {s}s 觸發',
  embeddedTeamShield: '常規全隊護盾：施法者最大生命 {min}%–{max}%（+{fmin}–{fmax}），持續 {dur}s',
  embeddedHot: '常規技能持續治療：施法者最大生命 {min}%–{max}%（+{fmin}–{fmax}），持續 {dur}s',
  superArmor: '附帶霸體',
  hilbertAttackNoteAddendum:
    '希爾伯特旅館補充：各攻擊段的倍率與諧振值隨末列標註的常規技能等級成長（標為「固定 Lv.1」的條目不隨技能升級成長）；此外後台協戰位在旅館中不按常規產出出血液滴，表中反應釜能量僅列技能原始基礎值。',
  anomalies: {
    intro_copied_from_ultimate:
      '遊戲內協戰技文案直接複用了常規絕技說明，未寫明上方實際生效的旅館專屬額外增益。',
    icon_copied_from_munin:
      '遊戲內協戰技圖示目前誤用了霧寧的絕技圖示。',
    legacy_codename_in_intro:
      '官方協戰技文案仍保留舊代號「灰姑娘 / Cinderella」。',
    missing_summon_vs_intro:
      '文案描述結束時生成 8 朵玫瑰花朵，但實戰協戰技並不會生成花朵，也不觸發常規絕技專屬效果；改為直接賦予全隊 +144% 暴擊傷害（持續 10 秒）。',
    def_shred_described_as_ignore:
      '官方文案表述為「忽略目標防禦力」，實戰效果為對目標施加防禦力降低（-{pct}% 防禦）。',
    target_scope_main_only:
      '官方文案寫「全隊角色」，但旅館專屬增益實戰僅對在場主控角色生效。',
    target_scope_main_only_permanent:
      '官方文案寫「全隊角色」；其中 5 秒持續治療作用於全隊，而 +10% 傷害減免實戰為釋放後對主控角色整場戰鬥永久生效。',
    affix_self_stun_bug:
      '機制異常：額外追加擊暈值（+{value}）目前錯誤施加在自身而非目標敵人身上。',
    affix_wrong_buff_trigger_bug:
      '機制異常：額外追加 25% 最大暈眩值的觸發條件目前錯誤偵測了勞倫的旅館攻擊增益（而非自身減防效果）。',
    missing_chainskill_filter:
      '觸發條件未限定協戰奇襲技，該角色在旅館中任意普通傷害命中均可觸發此增益/減防。',
    unlinked_damage_growth:
      '部分攻擊段未關聯常規技能成長，實戰中不會隨角色技能等級提升而成長（固定按 Lv.1 結算）。',
    recommend_tag_mismatch:
      '主控展示動勢標籤（{master}）與活性劑自動裝備推薦的主控動勢標籤（{rec}）不一致。',
  },
};

const JA_PACK: HilbertLocalePack = {
  morganeUltDiff:
    'ヒルベルトホテルでのメイン必殺技は、通常必殺技の巨花召喚後の 14.5 秒間待機フェーズが省略され、召喚後すぐに着地して操作を再開できます（キャラ交代不可のため）。',
  trigger: {
    cast_chain_skill: '協戦スキル発動時',
    hit_chain_skill: '協戦スキル命中時',
    hit_any_normal: '任意の通常ダメージ命中時',
    other: '発動時',
  },
  target: {
    all_team: 'チーム全体',
    main_char: 'メインキャラ',
    enemy: '対象敵',
    self: '自身',
  },
  stat: {
    ATK_CriticalDamage: '会心ダメージ',
    ATK_Abn_CriticalDamage: '共振会心ダメージ',
    ATK_Abn_CriticalChance: '共振会心率',
    ATK_Damage_Add_Rate: '全ダメージ上昇',
    ATK_Multi: '攻撃力',
    ATK_IgnoreTargetDefence: '防御無視',
    DEF_Multi: '防御力',
    DEF_Damage_Sub_Rate: '被ダメージ軽減',
  },
  vulnLabel: '被ダメージ増加',
  dmgReduceLabel: '被ダメージ軽減',
  defShredLabel: '敵防御力',
  shieldCauserHp: '発動者最大HP {pct}% のシールド',
  hotCauserHp: '{tick}秒ごとに発動者最大HP {pct}% 回復',
  instantHealCauserHp: '発動者最大HP {pct}% を即時回復',
  stunFlat: '気絶値追加 +{val}',
  durationSec: '{sec}秒',
  permanent: '戦闘終了まで永続',
  cooldownSec: 'CT {cd}秒',
  diffRange: '難易度 {range}',
  recLvRange: '推奨 Lv.{range}',
  summonBirth: '出現 {s}秒',
  summonLoop: '持続 {s}秒',
  summonDestroy: '終了 {s}秒',
  summonPeriod: '{s}秒ごと',
  embeddedTeamShield: '通常チームシールド：発動者最大HP {min}%–{max}%（+{fmin}–{fmax}）、{dur}秒',
  embeddedHot: '通常スキル継続回復：発動者最大HP {min}%–{max}%（+{fmin}–{fmax}）、{dur}秒',
  superArmor: 'スーパーアーマー付',
  hilbertAttackNoteAddendum:
    'ヒルベルトホテル補足：各ヒットの倍率と共振値は最終列の参照先通常スキルLvに応じて成長します（Lv.1固定表記の行はスキルLv非連動）。またホテルでは控え協戦枠の通常の出血液滴生成が抑制されるため、表内のリアクターエネルギーはスキル本来の基礎値です。',
  anomalies: {
    ...EN_PACK.anomalies,
    intro_copied_from_ultimate:
      'ゲーム内の協戦スキル説明は通常必殺技のテキストを流用しており、上記ホテル専用バフが記載されていません。',
    icon_copied_from_munin:
      'ゲーム内の協戦スキルアイコンは現在ムニンの必殺技アイコンが流用されています。',
    legacy_codename_in_intro:
      'ゲーム内の協戦スキル説明に旧コードネーム（「灰姑娘 / Cinderella」）が残っています。',
    missing_summon_vs_intro:
      '説明文ではバラの花8輪を生成するとありますが、実戦の協戦スキルでは花は生成されず通常必殺技固有効果も発動しません。代わりにチーム全体へ会心ダメージ +144%（10秒）が直接付与されます。',
    def_shred_described_as_ignore:
      '説明文は「防御無視」表記ですが、実戦では対象への防御ダウン（-{pct}%）が付与されます。',
    target_scope_main_only:
      '説明文は「チーム全体」表記ですが、ホテル専用効果の実際の対象は場に出ているメインキャラのみです。',
    target_scope_main_only_permanent:
      '説明文は「チーム全体」表記ですが、5秒継続回復は全体対象である一方、+10% 被ダメ軽減は発動後にメインキャラへ戦闘中永続で付与されます。',
    affix_self_stun_bug:
      '挙動メモ：追加気絶値（+{value}）の対象が敵ではなく自身に適用される不具合があります。',
    affix_wrong_buff_trigger_bug:
      '挙動メモ：最大気絶値25%追加のトリガー条件が自身の防御ダウンではなくローレンのホテル攻撃バフを参照しています。',
    missing_chainskill_filter:
      '発動条件に協戦スキル限定がないため、任意の通常ダメージ命中で効果が発動します。',
    unlinked_damage_growth:
      '一部の攻撃段は通常スキルLvの成長に連動せず、Lv.1倍率のまま固定となります。',
    recommend_tag_mismatch:
      'メイン表示の流派タグ（{master}）と触媒自動装備の推奨タグ（{rec}）が一致していません。',
  },
};

const KO_PACK: HilbertLocalePack = {
  morganeUltDiff:
    '힐베르트 호텔의 메인 궁극기는 일반 궁극기의 14.5초 거대 꽃 체공 대기 단계가 생략되어, 소환 직후 바로 착지해 조작을 이어갈 수 있습니다(캐릭터 교체 불가).',
  trigger: {
    cast_chain_skill: '협공 스킬 발동 시',
    hit_chain_skill: '협공 스킬 명중 시',
    hit_any_normal: '일반 피해 명중 시',
    other: '발동 시',
  },
  target: {
    all_team: '팀 전체',
    main_char: '메인 캐릭터',
    enemy: '대상 적',
    self: '자신',
  },
  stat: {
    ATK_CriticalDamage: '치명타 피해',
    ATK_Abn_CriticalDamage: '공진 치명타 피해',
    ATK_Abn_CriticalChance: '공진 치명타 확률',
    ATK_Damage_Add_Rate: '모든 피해 증가',
    ATK_Multi: '공격력',
    ATK_IgnoreTargetDefence: '방어력 무시',
    DEF_Multi: '방어력',
    DEF_Damage_Sub_Rate: '받는 피해 감소',
  },
  vulnLabel: '받는 피해 증가',
  dmgReduceLabel: '피해 감소',
  defShredLabel: '적 방어력',
  shieldCauserHp: '시전자 최대 HP {pct}% 보호막',
  hotCauserHp: '{tick}초마다 시전자 최대 HP {pct}% 회복',
  instantHealCauserHp: '시전자 최대 HP {pct}% 즉시 회복',
  stunFlat: '추가 기절치 +{val}',
  durationSec: '{sec}초',
  permanent: '전투 종료까지 영구',
  cooldownSec: '재사용 대기 {cd}초',
  diffRange: '난이도 {range}',
  recLvRange: '권장 Lv.{range}',
  summonBirth: '등장 {s}초',
  summonLoop: '지속 {s}초',
  summonDestroy: '종료 {s}초',
  summonPeriod: '{s}초 간격',
  embeddedTeamShield: '일반 팀 보호막: 시전자 최대 HP {min}%–{max}% (+{fmin}–{fmax}), {dur}초',
  embeddedHot: '일반 스킬 지속 회복: 시전자 최대 HP {min}%–{max}% (+{fmin}–{fmax}), {dur}초',
  superArmor: '슈퍼아머 포함',
  hilbertAttackNoteAddendum:
    '힐베르트 호텔 참고: 각 타격의 배율과 공명 수치은 마지막 열에 표기된 연동 일반 스킬 레벨에 따라 성장합니다(Lv.1 고정 항목은 스킬 레벨 미연동). 또한 호텔에서는 대기 지원 슬롯의 일반 출혈 액적 생성이 억제되므로 표의 반응기 에너지은 스킬 원래 기초값입니다.',
  anomalies: {
    ...EN_PACK.anomalies,
    intro_copied_from_ultimate:
      '게임 내 협공 설명이 일반 궁극기 문구를 그대로 사용하여 위의 실제 호텔 전용 버프가 기재되지 않았습니다.',
    icon_copied_from_munin:
      '게임 내 협공 아이콘이 현재 무닌의 궁극기 아이콘을 잘못 사용하고 있습니다.',
    legacy_codename_in_intro:
      '게임 내 협공 설명에 구 코드명(「灰姑娘 / Cinderella」)이 남아 있습니다.',
    missing_summon_vs_intro:
      '설명에는 장미꽃 8송이를 생성한다고 되어 있으나 실제 호텔 협공에서는 꽃이 생성되지 않고 일반 궁극기 고유 효과도 발동하지 않으며, 대신 팀 치명타 피해 +144%(10초)가 직접 부여됩니다.',
    def_shred_described_as_ignore:
      '설명에는 방어력 무시로 표기되지만 실전에서는 대상 방어력 감소(-{pct}%) 디버프가 적용됩니다.',
    target_scope_main_only:
      '설명에는 팀 전체로 표기되지만 호텔 전용 효과는 필드의 메인 캐릭터에게만 적용됩니다.',
    target_scope_main_only_permanent:
      '5초 지속 회복은 팀 전체에 적용되지만, +10% 피해 감소는 발동 후 메인 캐릭터에게 전투 종료까지 영구 적용됩니다.',
    affix_self_stun_bug:
      '메커니즘 참고: 추가 기절치(+{value})가 적이 아닌 자신에게 적용되는 이상이 있습니다.',
    affix_wrong_buff_trigger_bug:
      '메커니즘 참고: 최대 기절치 25% 추가 발동 조건이 자신의 방어 감소가 아닌 로린의 호텔 공격 버프를 참조하고 있습니다.',
    missing_chainskill_filter:
      '발동 조건에 협공 스킬 제한이 없어 일반 피해 명중만으로도 효과가 발동합니다.',
    unlinked_damage_growth:
      '일부 타격 구간은 일반 스킬 레벨 성장에 연동되지 않아 Lv.1 배율로 고정됩니다.',
    recommend_tag_mismatch:
      '메인 표시 유파 태그({master})와 촉매제 자동 장착 추천 태그({rec})가 서로 다릅니다.',
  },
};

export const HILBERT_STRINGS: Record<Locale, HilbertLocalePack> = {
  zh: ZH_PACK,
  en: EN_PACK,
  ko: KO_PACK,
  zhtw: ZHTW_PACK,
  ja: JA_PACK,
  de: EN_PACK,
  es: EN_PACK,
  fr: EN_PACK,
  id: EN_PACK,
  pt: EN_PACK,
  ru: EN_PACK,
  th: EN_PACK,
};

export interface BlessingLocalePack {
  quality: Record<2 | 3 | 4, string>;
  archetype: Record<string, string>;
  role: Record<string, string>;
  status: Record<string, string>;
  archiveNotice: {
    legacy_cbt_tiered: string;
    unpooled_legacy_shop: string;
  };
  anomalies: Record<string, string>;
}

const BLESSING_ZH: BlessingLocalePack = {
  quality: { 2: '稀有', 3: '史诗', 4: '传说' },
  archetype: {
    high_freq: '高频直伤',
    low_freq: '低频直伤',
    break: '击破',
    dot: '持续异常',
    crit_direct: '直伤暴击',
    resonance_abn: '谐振异常',
    attack: '攻击加成',
    hp_heal: '生命治疗',
    def_shield: '防御护盾',
    general_mech: '通用机制',
    skill_enhance: '技能强化',
    char_exclusive: '角色专属',
    legacy_stat: '旧版纯数值',
  },
  role: {
    attack: '攻击',
    defense: '防御',
    debuff: '减益',
    buff: '增益',
    recovery: '回复',
    general: '通用',
  },
  status: {
    active_shop: '现行商店',
    char_exclusive: '角色专属',
    unpooled_legacy_shop: '未入商店池（遗留）',
    legacy_cbt_tiered: '旧版测试归档',
  },
  archiveNotice: {
    legacy_cbt_tiered:
      '该条目为旧版测试时期的纯数值分档礼宾卡（现行版本旅馆商店不可获取），仅保留直达档案以供历史查考，不纳入公开列表与全站搜索。',
    unpooled_legacy_shop:
      '该条目当前未配置于现行希尔伯特旅馆礼宾商店刷新池中（属遗留配置或未启用条目），仅保留直达档案供查考，不纳入公开列表与全站搜索。',
  },
  anomalies: {
    engine_handled_primary_affix:
      '该礼宾卡的核心战斗效果由引擎内部逻辑直接驱动，客户端静态词缀表中未展开对应细项数值；实际效果以卡面描述与实战为准。',
    cbt_name_cinderella:
      '游戏内卡面文案仍保留厄什栗的早期测试代号「灰姑娘 / Cinderella」。',
    placeholder_effect_mismatch:
      '该遗留条目的卡面说明与底层词缀模板存在不一致（属未实装/未完成配置）。',
    noop_primary_affix:
      '该遗留条目的底层主词缀指向空效果模板，当前版本无实际生效数值。',
  },
};

const BLESSING_EN: BlessingLocalePack = {
  quality: { 2: 'Rare', 3: 'Epic', 4: 'Legendary' },
  archetype: {
    high_freq: 'High-Freq DMG',
    low_freq: 'Low-Freq DMG',
    break: 'Break',
    dot: 'DoT / Ailment',
    crit_direct: 'Direct CRIT',
    resonance_abn: 'Resonance Ailment',
    attack: 'ATK Boost',
    hp_heal: 'HP & Healing',
    def_shield: 'DEF & Shield',
    general_mech: 'General Utility',
    skill_enhance: 'Skill Enhance',
    char_exclusive: 'Character Exclusive',
    legacy_stat: 'Legacy Flat Stat',
  },
  role: {
    attack: 'Attack',
    defense: 'Defense',
    debuff: 'Debuff',
    buff: 'Buff',
    recovery: 'Recovery',
    general: 'General',
  },
  status: {
    active_shop: 'Active Shop',
    char_exclusive: 'Character Exclusive',
    unpooled_legacy_shop: 'Unpooled (Legacy)',
    legacy_cbt_tiered: 'Legacy CBT Archive',
  },
  archiveNotice: {
    legacy_cbt_tiered:
      'This entry is a legacy tiered stat Privilege Card from earlier test builds and cannot be obtained in the current Hilbert’s Hotel shop. It is archived for reference only and excluded from public lists and search.',
    unpooled_legacy_shop:
      'This entry is not present in the active Hilbert’s Hotel Privilege Shop pool in the current release. It is archived for reference only and excluded from public lists and search.',
  },
  anomalies: {
    engine_handled_primary_affix:
      'The primary combat effect of this card is handled directly by engine logic rather than expanded in the static affix table; refer to the card description and live combat behavior.',
    cbt_name_cinderella:
      'In-game card text still retains Ashly’s early test codename ("Cinderella").',
    placeholder_effect_mismatch:
      'The card description and underlying effect template of this unpooled legacy entry do not match.',
    noop_primary_affix:
      'The underlying primary affix of this unpooled legacy entry points to a no-op template.',
  },
};

const BLESSING_ZHTW: BlessingLocalePack = {
  quality: { 2: '稀有', 3: '史詩', 4: '傳說' },
  archetype: {
    high_freq: '高頻直傷',
    low_freq: '低頻直傷',
    break: '擊破',
    dot: '持續異常',
    crit_direct: '直傷暴擊',
    resonance_abn: '諧振異常',
    attack: '攻擊加成',
    hp_heal: '生命治療',
    def_shield: '防禦護盾',
    general_mech: '通用機制',
    skill_enhance: '技能強化',
    char_exclusive: '角色專屬',
    legacy_stat: '舊版純數值',
  },
  role: {
    attack: '攻擊',
    defense: '防禦',
    debuff: '減益',
    buff: '增益',
    recovery: '回復',
    general: '通用',
  },
  status: {
    active_shop: '現行商店',
    char_exclusive: '角色專屬',
    unpooled_legacy_shop: '未入商店池（遺留）',
    legacy_cbt_tiered: '舊版測試歸檔',
  },
  archiveNotice: {
    legacy_cbt_tiered:
      '此條目為舊版測試時期的純數值分檔禮賓卡（現行版本旅館商店無法取得），僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
    unpooled_legacy_shop:
      '此條目目前未配置於現行希爾伯特旅館禮賓商店刷新池中（屬遺留或未啟用配置），僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
  },
  anomalies: {
    engine_handled_primary_affix:
      '此禮賓卡的核心戰鬥效果由引擎內部邏輯直接驅動，靜態詞綴表未展開細項數值；實際效果請以卡面說明與實戰為準。',
    cbt_name_cinderella:
      '遊戲內卡面文案仍保留厄什栗的早期測試代號「灰姑娘 / Cinderella」。',
    placeholder_effect_mismatch:
      '此遺留條目的卡面說明與底層詞綴範本不一致（屬未實裝配置）。',
    noop_primary_affix:
      '此遺留條目的底層主詞綴指向空效果範本，目前版本無實際數值。',
  },
};

const BLESSING_JA: BlessingLocalePack = {
  quality: { 2: 'レア', 3: 'エピック', 4: 'レジェンド' },
  archetype: {
    high_freq: '高頻度直撃',
    low_freq: '低頻度直撃',
    break: 'ブレイク',
    dot: '持続異常',
    crit_direct: '直撃会心',
    resonance_abn: '共振異常',
    attack: '攻撃力強化',
    hp_heal: 'HP・回復',
    def_shield: '防御・シールド',
    general_mech: '汎用ギミック',
    skill_enhance: 'スキル強化',
    char_exclusive: 'キャラ専用',
    legacy_stat: '旧版ステータス',
  },
  role: {
    attack: '攻撃',
    defense: '防御',
    debuff: 'デバフ',
    buff: 'バフ',
    recovery: '回復',
    general: '汎用',
  },
  status: {
    active_shop: '現行ショップ',
    char_exclusive: 'キャラ専用',
    unpooled_legacy_shop: '未実装（旧ショップ）',
    legacy_cbt_tiered: '旧CBTアーカイブ',
  },
  archiveNotice: {
    legacy_cbt_tiered:
      'この項目は旧テスト版の段階別ステータスVIPカードであり、現行のヒルベルトホテル・ショップでは入手できません。参照用アーカイブとしてのみ保持され、公開一覧・検索から除外されています。',
    unpooled_legacy_shop:
      'この項目は現行バージョンのヒルベルトホテル・VIPショップ出現プールに含まれていません。参照用アーカイブとしてのみ保持され、公開一覧・検索から除外されています。',
  },
  anomalies: {
    engine_handled_primary_affix:
      'このカードの主要効果はエンジン側ロジックで直接処理されており、静的アフィックス表に詳細数値は展開されていません。実際の挙動はカード説明と実戦に準じます。',
    cbt_name_cinderella:
      'ゲーム内テキストにアシュリーの旧テスト名（「灰姑娘 / Cinderella」）が残っています。',
    placeholder_effect_mismatch:
      'この未実装項目の説明文と内部効果テンプレートが一致していません。',
    noop_primary_affix:
      'この未実装項目の主アフィックスは空テンプレートを参照しています。',
  },
};

const BLESSING_KO: BlessingLocalePack = {
  quality: { 2: '희귀', 3: '에픽', 4: '전설' },
  archetype: {
    high_freq: '고빈도 직격',
    low_freq: '저빈도 직격',
    break: '격파',
    dot: '지속 이상',
    crit_direct: '직격 치명',
    resonance_abn: '공진 이상',
    attack: '공격 강화',
    hp_heal: '생명·치유',
    def_shield: '방어·보호막',
    general_mech: '범용 메커니즘',
    skill_enhance: '스킬 강화',
    char_exclusive: '캐릭터 전용',
    legacy_stat: '구버전 스탯',
  },
  role: {
    attack: '공격',
    defense: '방어',
    debuff: '디버프',
    buff: '버프',
    recovery: '회복',
    general: '범용',
  },
  status: {
    active_shop: '현행 상점',
    char_exclusive: '캐릭터 전용',
    unpooled_legacy_shop: '미출현(구 상점)',
    legacy_cbt_tiered: '구 CBT 아카이브',
  },
  archiveNotice: {
    legacy_cbt_tiered:
      '이 항목은 이전 테스트 버전의 단계별 스탯 컨시어지 카드로 현행 힐베르트 호텔 상점에서 획득할 수 없습니다. 참고용 아카이브로만 유지되며 공개 목록 및 검색에서 제외됩니다.',
    unpooled_legacy_shop:
      '이 항목은 현행 힐베르트 호텔 상점 출현 풀에 포함되지 않은 잔존 설정입니다. 참고용 아카이브로만 유지되며 공개 목록 및 검색에서 제외됩니다.',
  },
  anomalies: {
    engine_handled_primary_affix:
      '이 카드의 핵심 전투 효과는 엔진 내부 로직으로 직접 처리되어 정적 어픽스 테이블에 세부 수치가 전개되지 않습니다.',
    cbt_name_cinderella:
      '게임 내 카드 문구에 구 테스트 코드명(「Cinderella」)이 남아 있습니다.',
    placeholder_effect_mismatch:
      '이 잔존 항목의 설명과 내부 효과 템플릿이 서로 일치하지 않습니다.',
    noop_primary_affix:
      '이 잔존 항목의 기본 어픽스가 빈 효과 템플릿을 가리키고 있습니다.',
  },
};

const BLESSING_DE: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Selten', 3: 'Episch', 4: 'Legendär' },
  archetype: {
    high_freq: 'Hochfrequenz',
    low_freq: 'Niederfrequenz',
    break: 'Bruch',
    dot: 'DoT / Leiden',
    crit_direct: 'Direkt-KRIT',
    resonance_abn: 'Resonanz-Leiden',
    attack: 'ANG-Bonus',
    hp_heal: 'LP & Heilung',
    def_shield: 'VTD & Schild',
    general_mech: 'Allgemein',
    skill_enhance: 'Fertigkeits-Boost',
    char_exclusive: 'Charakter-exklusiv',
    legacy_stat: 'Alt-Basiswerte',
  },
  role: {
    attack: 'Angriff',
    defense: 'Verteidigung',
    debuff: 'Debuff',
    buff: 'Buff',
    recovery: 'Erholung',
    general: 'Allgemein',
  },
  status: {
    active_shop: 'Aktiver Shop',
    char_exclusive: 'Charakter-exklusiv',
    unpooled_legacy_shop: 'Nicht im Pool (Alt)',
    legacy_cbt_tiered: 'CBT-Archiv',
  },
};

const BLESSING_ES: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Raro', 3: 'Épico', 4: 'Legendario' },
  archetype: {
    high_freq: 'Alta frecuencia',
    low_freq: 'Baja frecuencia',
    break: 'Ruptura',
    dot: 'Daño continuo',
    crit_direct: 'CRIT directo',
    resonance_abn: 'Anomalía reson.',
    attack: 'Mejora ATQ',
    hp_heal: 'PS y curación',
    def_shield: 'DEF y escudo',
    general_mech: 'Utilidad general',
    skill_enhance: 'Mejora habilidad',
    char_exclusive: 'Exclusiva de personaje',
    legacy_stat: 'Estadística antigua',
  },
  role: {
    attack: 'Ataque',
    defense: 'Defensa',
    debuff: 'Desventaja',
    buff: 'Mejora',
    recovery: 'Recuperación',
    general: 'General',
  },
  status: {
    active_shop: 'Tienda activa',
    char_exclusive: 'Exclusiva',
    unpooled_legacy_shop: 'Fuera de pool (antigua)',
    legacy_cbt_tiered: 'Archivo CBT',
  },
};

const BLESSING_FR: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Rare', 3: 'Épique', 4: 'Légendaire' },
  archetype: {
    high_freq: 'Haute fréquence',
    low_freq: 'Basse fréquence',
    break: 'Rupture',
    dot: 'Dégâts continus',
    crit_direct: 'CRIT direct',
    resonance_abn: 'Résonance',
    attack: 'Bonus ATQ',
    hp_heal: 'PV & Soin',
    def_shield: 'DÉF & Bouclier',
    general_mech: 'Utilitaire',
    skill_enhance: 'Compétences',
    char_exclusive: 'Exclusif perso',
    legacy_stat: 'Stats héritées',
  },
  role: {
    attack: 'Attaque',
    defense: 'Défense',
    debuff: 'Malus',
    buff: 'Bonus',
    recovery: 'Récupération',
    general: 'Général',
  },
  status: {
    active_shop: 'Boutique active',
    char_exclusive: 'Exclusif perso',
    unpooled_legacy_shop: 'Hors pool (ancien)',
    legacy_cbt_tiered: 'Archive CBT',
  },
};

const BLESSING_ID: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Langka', 3: 'Epik', 4: 'Legendaris' },
  archetype: {
    high_freq: 'Frekuensi Tinggi',
    low_freq: 'Frekuensi Rendah',
    break: 'Break',
    dot: 'DoT / Ailment',
    crit_direct: 'CRIT Langsung',
    resonance_abn: 'Resonansi',
    attack: 'Boost ATK',
    hp_heal: 'HP & Pemulihan',
    def_shield: 'DEF & Perisai',
    general_mech: 'Utilitas Umum',
    skill_enhance: 'Penguatan Skill',
    char_exclusive: 'Eksklusif Karakter',
    legacy_stat: 'Stat Lama',
  },
  role: {
    attack: 'Serangan',
    defense: 'Pertahanan',
    debuff: 'Debuff',
    buff: 'Buff',
    recovery: 'Pemulihan',
    general: 'Umum',
  },
  status: {
    active_shop: 'Toko Aktif',
    char_exclusive: 'Eksklusif Karakter',
    unpooled_legacy_shop: 'Di luar pool (lama)',
    legacy_cbt_tiered: 'Arsip CBT',
  },
};

const BLESSING_PT: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Raro', 3: 'Épico', 4: 'Lendário' },
  archetype: {
    high_freq: 'Alta frequência',
    low_freq: 'Baixa frequência',
    break: 'Quebra',
    dot: 'Dano contínuo',
    crit_direct: 'CRÍT direto',
    resonance_abn: 'Anomalia resson.',
    attack: 'Bônus ATQ',
    hp_heal: 'PV e cura',
    def_shield: 'DEF e escudo',
    general_mech: 'Utilidade geral',
    skill_enhance: 'Melhoria de habilidade',
    char_exclusive: 'Exclusivo de personagem',
    legacy_stat: 'Atributo antigo',
  },
  role: {
    attack: 'Ataque',
    defense: 'Defesa',
    debuff: 'Debuff',
    buff: 'Buff',
    recovery: 'Recuperação',
    general: 'Geral',
  },
  status: {
    active_shop: 'Loja ativa',
    char_exclusive: 'Exclusivo',
    unpooled_legacy_shop: 'Fora do pool (antigo)',
    legacy_cbt_tiered: 'Arquivo CBT',
  },
};

const BLESSING_RU: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'Редкая', 3: 'Эпическая', 4: 'Легендарная' },
  archetype: {
    high_freq: 'Частые удары',
    low_freq: 'Редкие удары',
    break: 'Пробитие',
    dot: 'Периодический урон',
    crit_direct: 'Прямой крит',
    resonance_abn: 'Резонанс-аномалия',
    attack: 'Бонус атаки',
    hp_heal: 'ОЗ и лечение',
    def_shield: 'Защита и щит',
    general_mech: 'Общая механика',
    skill_enhance: 'Усиление навыков',
    char_exclusive: 'Эксклюзив персонажа',
    legacy_stat: 'Старые статы',
  },
  role: {
    attack: 'Атака',
    defense: 'Защита',
    debuff: 'Ослабление',
    buff: 'Усиление',
    recovery: 'Восстановление',
    general: 'Общее',
  },
  status: {
    active_shop: 'Активный магазин',
    char_exclusive: 'Эксклюзив',
    unpooled_legacy_shop: 'Вне пула (архив)',
    legacy_cbt_tiered: 'Архив ЗБТ',
  },
};

const BLESSING_TH: BlessingLocalePack = {
  ...BLESSING_EN,
  quality: { 2: 'หายาก', 3: 'อีปิก', 4: 'ตำนาน' },
  archetype: {
    high_freq: 'โจมตีถี่',
    low_freq: 'โจมตีหนัก',
    break: 'ทำลายเกราะ',
    dot: 'ดาเมจต่อเนื่อง',
    crit_direct: 'คริติคอลตรง',
    resonance_abn: 'สั่นพ้องผิดปกติ',
    attack: 'เสริม ATK',
    hp_heal: 'HP และฟื้นฟู',
    def_shield: 'DEF และโล่',
    general_mech: 'กลไกทั่วไป',
    skill_enhance: 'เสริมสกิล',
    char_exclusive: 'เฉพาะตัวละคร',
    legacy_stat: 'ค่าสถานะเก่า',
  },
  role: {
    attack: 'โจมตี',
    defense: 'ป้องกัน',
    debuff: 'ดีบัฟ',
    buff: 'บัฟ',
    recovery: 'ฟื้นฟู',
    general: 'ทั่วไป',
  },
  status: {
    active_shop: 'ร้านค้าปัจจุบัน',
    char_exclusive: 'เฉพาะตัวละคร',
    unpooled_legacy_shop: 'ไม่อยู่ในพูล (เก่า)',
    legacy_cbt_tiered: 'คลังข้อมูล CBT',
  },
};

export const BLESSING_STRINGS: Record<Locale, BlessingLocalePack> = {
  zh: BLESSING_ZH,
  en: BLESSING_EN,
  ko: BLESSING_KO,
  zhtw: BLESSING_ZHTW,
  ja: BLESSING_JA,
  de: BLESSING_DE,
  es: BLESSING_ES,
  fr: BLESSING_FR,
  id: BLESSING_ID,
  pt: BLESSING_PT,
  ru: BLESSING_RU,
  th: BLESSING_TH,
};
