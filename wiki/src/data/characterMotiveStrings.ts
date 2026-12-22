import type { Locale } from './i18n';

export interface CharacterMotiveLocalePack {
  // Stat precision toggle (A1 + C1)
  statModePanel: string;
  statModeExact: string;
  statModeToggleLabel: string;
  statFallbackSummary: string;

  // Cultivation cost semantics & planner (B1 + B2)
  plannerTitle: string;
  plannerFromLabel: string;
  plannerToLabel: string;
  plannerPresetMaxLabel: string;
  plannerPresetResetLabel: string;
  plannerTalentToggleAll: string;
  plannerTalentClearAll: string;
  plannerTalentSection: string;
  plannerSkillRangeFmt: string;
  plannerSummaryHeading: string;
  plannerLevelOunceLabel: string;
  plannerBreakOunceLabel: string;
  plannerTalentOunceLabel: string;
  plannerGrandTotalOunceLabel: string;
  plannerMergedMaterialsLabel: string;
  plannerNoMaterialsNeeded: string;
  plannerInvalidRange: string;
  plannerSourceBreakShort: string;
  plannerSourceTalentShort: string;
  conversionExampleNote: string;
  expToNextLevelLabel: string;
  cumulativeExpInvestedLabel: string;
  breakActionStepLabel: string;
  breakStepFmt: string; // e.g. 'Lv.{lv} · {from} → {to}'
  worldLevelGateLabel: string;
  worldLevelReqFmt: string; // e.g. '危情等级 {n}'
  worldLevelNoneLabel: string;
  noOunceCostLabel: string;
  unlocksHeartMysteryBadge: string;
  maxBreakReachedFmt: string; // e.g. '已达最高突破（{n} 阶），无后续消耗'
  maxAscensionReachedFmt: string;

  // Deep Motive / Souvenir & usage rules (A3 + B3)
  deepMotiveCapNote: string;
  notUpgradeMaterialLabel: string;
  cannotBeCostNote: string;
  rare5NoDecomposeNote: string;
  refineSyncLabel: string;
  refineTierShortFmt: string; // e.g. '共感 {n}'
  heroEffectSummaryLabel: string;
  refineRulesNote: string;
  motiveSubAttrAtRefineFmt: string;

  // Skills & Talents (B3)
  skillRegularCapTag: string;
  skillExtendedRefTag: string;
  skillExtendedBanner: string;
  skillToTalentLink: string;
  talentToSkillLink: string;

  // Skin battle scope (§2.3)
  skinBattleVfxLabel: string;
  skinUnknownScopeLabel: string;

  // Cross-module links & B5
  sameIdentityMotivesTitle: string;
  sameIdentityActivationNote: string;
  guideFeaturedBadge: string;
  guideFeaturedNote: string;
  matchingCharactersTitle: string;
  matchingCharactersNote: string;
  motiveItemAndSourcesTitle: string;
  viewMotiveItemLink: string;
  viewMotiveDetailTitle: string;
  viewMotiveDetailCta: string;
  sourceChoiceBoxLabel: string;
  sourceExchangeLabel: string;
  sourceRecordedEmpty: string;
  personaTraitItemLabel: string;
  personaTraitSharedNote: string;
  personaViewStepper: string;
  personaViewGrid: string;
  personaStageFmt: string;
  personaCopyLink: string;
  personaLinkCopied: string;
  personaZoomArt: string;
  personaTabsAriaLabel: string;
  traitItemRoleHeading: string;
  traitItemSharedNote: string;
  choiceBoxMotivesHeading: string;

  // Lists, jump nav & search (B6 + C1)
  charSearchPlaceholder: string;
  motiveSearchPlaceholder: string;
  jumpNavStats: string;
  jumpNavUpgrade: string;
  jumpNavBreakthrough: string;
  jumpNavAscension: string;
  jumpNavEffects: string;
  jumpNavRelations: string;
  jumpNavArtwork: string;
  searchAltItemLabel: string;
  skillTabsAriaLabel: string;
  skinTabsAriaLabel: string;
  motiveViewTabsAriaLabel: string;
  motiveSideTabsAriaLabel: string;
}

const ZH: CharacterMotiveLocalePack = {
  statModePanel: '面板整数',
  statModeExact: '计算原值',
  statModeToggleLabel: '显示精确计算原值（最多 4 位小数）',
  statFallbackSummary: '查看各突破阶边界属性表（无脚本可用）',

  plannerTitle: '养成差额计算器',
  plannerFromLabel: '当前状态',
  plannerToLabel: '目标状态',
  plannerPresetMaxLabel: '一键满级满阶',
  plannerPresetResetLabel: '重置起点',
  plannerTalentToggleAll: '全选天赋满级',
  plannerTalentClearAll: '清空天赋',
  plannerTalentSection: '计入天赋与技能升级',
  plannerSkillRangeFmt: 'Lv.{from} → Lv.{to}',
  plannerSummaryHeading: '所需预算汇总',
  plannerLevelOunceLabel: '升级盎司',
  plannerBreakOunceLabel: '突破 / 升格盎司',
  plannerTalentOunceLabel: '天赋盎司',
  plannerGrandTotalOunceLabel: '合计盎司',
  plannerMergedMaterialsLabel: '合并材料清单',
  plannerNoMaterialsNeeded: '当前区间无需额外消耗材料',
  plannerInvalidRange: '目标等级与等阶不能低于当前状态',
  plannerSourceBreakShort: '突破',
  plannerSourceTalentShort: '天赋',
  conversionExampleNote: '换算示例：假定各面额材料充足，按最小溢出、再最少件数求解。',
  expToNextLevelLabel: '升至下一级所需',
  cumulativeExpInvestedLabel: '到达本级已投入',
  breakActionStepLabel: '进阶步骤',
  breakStepFmt: 'Lv.{lv} · {from} → {to}',
  worldLevelGateLabel: '危情等级门槛',
  worldLevelReqFmt: '危情等级 {n}',
  worldLevelNoneLabel: '无门槛',
  noOunceCostLabel: '无盎司消耗',
  unlocksHeartMysteryBadge: '解锁心谜揭示',
  maxBreakReachedFmt: '已达最高突破（{n} 阶），无后续突破消耗',
  maxAscensionReachedFmt: '已达最高升格（{n} 阶），无后续升格消耗',

  deepMotiveCapNote: '最高升格 6 阶 · 最高共感 1 阶 · 不可作为强化、共感或分解材料',
  notUpgradeMaterialLabel: '不可作材料',
  cannotBeCostNote: '深层动机不可作为升级材料、共感消耗或分解目标（自身升级消耗正常计入）。',
  rare5NoDecomposeNote: '五星动机可作为强化材料提供回收经验，但不可在分解界面直接分解。',
  refineSyncLabel: '共感档位',
  refineTierShortFmt: '共感 {n} 阶',
  heroEffectSummaryLabel: '当前共感效果摘要',
  refineRulesNote: '共感需消耗同名未穿戴且未锁定的普通动机；当前客户端表无已实装通用共感道具。',
  motiveSubAttrAtRefineFmt: '共感 {n} 阶副属性',

  skillRegularCapTag: '常规天赋上限 Lv.1–10',
  skillExtendedRefTag: '扩展倍率参考 Lv.11–20',
  skillExtendedBanner: '当前为扩展倍率参考档位（常规天赋树仅支持升至 Lv.10，超出部分来源待实证）',
  skillToTalentLink: '对应天赋节点',
  talentToSkillLink: '查看技能详情与倍率',

  skinBattleVfxLabel: '含入战及变身特效',
  skinUnknownScopeLabel: '战斗范围待确认',

  sameIdentityMotivesTitle: '同身份动机',
  sameIdentityActivationNote: '与角色身份相同时可激活该动机的限定效果；异身份仍可装备并保留基础白值。',
  guideFeaturedBadge: '客户端指南收录',
  guideFeaturedNote: '带「客户端指南收录」标记的条目来自游戏客户端指南配置表（当前仅收录部分角色）。',
  matchingCharactersTitle: '同身份匹配角色',
  matchingCharactersNote: '下列角色与该动机身份相同，可触发其身份限定共感效果。',
  motiveItemAndSourcesTitle: '物品与获取来源',
  viewMotiveItemLink: '查看同编号物品页',
  viewMotiveDetailTitle: '对应动机详情',
  viewMotiveDetailCta: '查看动机成长、升格与共感 →',
  sourceChoiceBoxLabel: '自选礼盒收录',
  sourceExchangeLabel: '内幕交换兑换',
  sourceRecordedEmpty: '当前资料未收录具体获取来源。',
  personaTraitItemLabel: '本性觉醒特质',
  personaTraitSharedNote: '当前客户端配置表中，海基与雾宁均读取同一特质道具（#11801001）。',
  personaViewStepper: '逐阶阅读',
  personaViewGrid: '六阶对照',
  personaStageFmt: '第 {roman} 本性',
  personaCopyLink: '复制本阶链接',
  personaLinkCopied: '已复制',
  personaZoomArt: '放大查看本性原画',
  personaTabsAriaLabel: '角色本性阶数选择',
  traitItemRoleHeading: '用于角色本性觉醒',
  traitItemSharedNote: '客户端角色表中，雾宁与海基当前均配置消耗本特质道具。',
  choiceBoxMotivesHeading: '礼盒内可选动机',

  charSearchPlaceholder: '搜索名称、称号、编号或技能名…',
  motiveSearchPlaceholder: '搜索名称、编号、副属性或共感效果…',
  jumpNavStats: '属性',
  jumpNavUpgrade: '养成与升级',
  jumpNavBreakthrough: '突破',
  jumpNavAscension: '升格',
  jumpNavEffects: '共感',
  jumpNavRelations: '角色与来源',
  jumpNavArtwork: '立绘',
  searchAltItemLabel: '物品页',
  skillTabsAriaLabel: '角色技能页签',
  skinTabsAriaLabel: '角色时装切换',
  motiveViewTabsAriaLabel: '动机立绘视图切换',
  motiveSideTabsAriaLabel: '动机正背面切换',
};

const EN: CharacterMotiveLocalePack = {
  statModePanel: 'Panel Int',
  statModeExact: 'Exact Value',
  statModeToggleLabel: 'Show exact calculation values (up to 4 decimals)',
  statFallbackSummary: 'View boundary stat table (no-JS fallback)',

  plannerTitle: 'Cultivation Delta Planner',
  plannerFromLabel: 'Current',
  plannerToLabel: 'Target',
  plannerPresetMaxLabel: 'Max Level & Tier',
  plannerPresetResetLabel: 'Reset',
  plannerTalentToggleAll: 'Select All Max Talents',
  plannerTalentClearAll: 'Clear Talents',
  plannerTalentSection: 'Include Talents & Skills',
  plannerSkillRangeFmt: 'Lv.{from} → Lv.{to}',
  plannerSummaryHeading: 'Total Cost Summary',
  plannerLevelOunceLabel: 'Level-Up Ounces',
  plannerBreakOunceLabel: 'Ascension Ounces',
  plannerTalentOunceLabel: 'Talent Ounces',
  plannerGrandTotalOunceLabel: 'Grand Total Ounces',
  plannerMergedMaterialsLabel: 'Merged Materials',
  plannerNoMaterialsNeeded: 'No additional materials required for this range',
  plannerInvalidRange: 'Target level and tier cannot be lower than current',
  plannerSourceBreakShort: 'Ascension',
  plannerSourceTalentShort: 'Talent',
  conversionExampleNote: 'Sample breakdown assuming sufficient stock (minimizes EXP overflow, then item count).',
  expToNextLevelLabel: 'EXP to Next Lv.',
  cumulativeExpInvestedLabel: 'Invested to Reach Lv.',
  breakActionStepLabel: 'Step',
  breakStepFmt: 'Lv.{lv} · {from} → {to}',
  worldLevelGateLabel: 'Risk Level Req.',
  worldLevelReqFmt: 'Risk Level {n}',
  worldLevelNoneLabel: 'None',
  noOunceCostLabel: 'No Ounce Cost',
  unlocksHeartMysteryBadge: 'Unlocks Heart Mystery',
  maxBreakReachedFmt: 'Max Breakthrough ({n}) reached — no further cost',
  maxAscensionReachedFmt: 'Max Ascension ({n}) reached — no further cost',

  deepMotiveCapNote: 'Max Ascension 6 · Max Resonation 1 · Cannot be used as upgrade, resonation, or dismantle material',
  notUpgradeMaterialLabel: 'Non-Consumable',
  cannotBeCostNote: 'Deep Motives cannot be consumed for leveling, resonation, or dismantling (self-leveling costs still apply).',
  rare5NoDecomposeNote: '5★ Motives can be used as upgrade material for recycle EXP, but cannot be dismantled directly.',
  refineSyncLabel: 'Resonation',
  refineTierShortFmt: 'Resonation {n}',
  heroEffectSummaryLabel: 'Active Resonation Summary',
  refineRulesNote: 'Resonation consumes an unequipped, unlocked duplicate of the same normal Motive; no universal material is implemented yet.',
  motiveSubAttrAtRefineFmt: 'Sub-Stat (Resonation {n})',

  skillRegularCapTag: 'Talent Cap Lv.1–10',
  skillExtendedRefTag: 'Extended Ref. Lv.11–20',
  skillExtendedBanner: 'Extended reference tier (regular Talent Tree caps at Lv.10; higher-level sources pending verification)',
  skillToTalentLink: 'Talent Node',
  talentToSkillLink: 'View Skill Multipliers',

  skinBattleVfxLabel: 'Battle Entry & Transform VFX',
  skinUnknownScopeLabel: 'Battle Scope Unverified',

  sameIdentityMotivesTitle: 'Same-Identity Motives',
  sameIdentityActivationNote: 'Matching Identity activates the Motive passive effect; mismatched Identities still retain Base Stats.',
  guideFeaturedBadge: 'In-Game Guide Pick',
  guideFeaturedNote: 'Items tagged "In-Game Guide Pick" come from the client guide table (currently populated for select characters only).',
  matchingCharactersTitle: 'Matching-Identity Characters',
  matchingCharactersNote: 'Characters sharing this Identity can activate the Motive’s identity-locked Resonation effect.',
  motiveItemAndSourcesTitle: 'Item & Sources',
  viewMotiveItemLink: 'Open Matching Item Page',
  viewMotiveDetailTitle: 'Motive Growth & Resonation',
  viewMotiveDetailCta: 'View Motive Growth, Ascension & Resonation →',
  sourceChoiceBoxLabel: 'Selectable Bundle',
  sourceExchangeLabel: 'Insider Exchange',
  sourceRecordedEmpty: 'No acquisition source recorded in current data.',
  personaTraitItemLabel: 'Persona Awakening Trait',
  personaTraitSharedNote: 'In current client tables, both Hugin and Munin reference the same Trait item (#11801001).',
  personaViewStepper: 'Step-by-Step',
  personaViewGrid: 'Compare All 6',
  personaStageFmt: '{label} {roman}',
  personaCopyLink: 'Copy stage link',
  personaLinkCopied: 'Copied',
  personaZoomArt: 'View full Psyche artwork',
  personaTabsAriaLabel: 'Character Psyche stages',
  traitItemRoleHeading: 'Persona Awakening Material For',
  traitItemSharedNote: 'In current client tables, both Munin and Hugin reference this Trait item.',
  choiceBoxMotivesHeading: 'Selectable Motives in Bundle',

  charSearchPlaceholder: 'Search name, title, ID, or skill…',
  motiveSearchPlaceholder: 'Search name, ID, sub-stat, or effect…',
  jumpNavStats: 'Stats',
  jumpNavUpgrade: 'Level & Plan',
  jumpNavBreakthrough: 'Breakthrough',
  jumpNavAscension: 'Ascension',
  jumpNavEffects: 'Resonation',
  jumpNavRelations: 'Characters & Sources',
  jumpNavArtwork: 'Artwork',
  searchAltItemLabel: 'Item',
  skillTabsAriaLabel: 'Character Skills',
  skinTabsAriaLabel: 'Character Outfits',
  motiveViewTabsAriaLabel: 'Motive Artwork Views',
  motiveSideTabsAriaLabel: 'Motive Front / Back Switch',
};

const ZHTW: CharacterMotiveLocalePack = {
  ...ZH,
  statModePanel: '面板整數',
  statModeExact: '計算原值',
  statModeToggleLabel: '顯示精確計算原值（最多 4 位小數）',
  statFallbackSummary: '檢視各突破階邊界屬性表（無腳本可用）',
  plannerTitle: '養成差額計算器',
  plannerFromLabel: '目前狀態',
  plannerToLabel: '目標狀態',
  plannerPresetMaxLabel: '一鍵滿級滿階',
  plannerPresetResetLabel: '重設起點',
  plannerTalentToggleAll: '全選天賦滿級',
  plannerTalentClearAll: '清空天賦',
  plannerTalentSection: '計入天賦與技能升級',
  plannerSummaryHeading: '所需預算彙總',
  plannerLevelOunceLabel: '升級盎司',
  plannerBreakOunceLabel: '突破 / 升格盎司',
  plannerTalentOunceLabel: '天賦盎司',
  plannerGrandTotalOunceLabel: '合計盎司',
  plannerMergedMaterialsLabel: '合併材料清單',
  plannerNoMaterialsNeeded: '目前區間無需額外消耗材料',
  plannerInvalidRange: '目標等級與等階不能低於目前狀態',
  plannerSourceTalentShort: '天賦',
  conversionExampleNote: '換算範例：假定各面額材料充足，按最小溢出、再最少件數求解。',
  expToNextLevelLabel: '升至下一級所需',
  cumulativeExpInvestedLabel: '到達本級已投入',
  breakActionStepLabel: '進階步驟',
  worldLevelGateLabel: '危情等級門檻',
  worldLevelReqFmt: '危情等級 {n}',
  worldLevelNoneLabel: '無門檻',
  noOunceCostLabel: '無盎司消耗',
  unlocksHeartMysteryBadge: '解鎖心謎揭示',
  maxBreakReachedFmt: '已達最高突破（{n} 階），無後續突破消耗',
  maxAscensionReachedFmt: '已達最高升格（{n} 階），無後續升格消耗',
  deepMotiveCapNote: '最高升格 6 階 · 最高共感 1 階 · 不可作為強化、共感或分解材料',
  notUpgradeMaterialLabel: '不可作材料',
  cannotBeCostNote: '深層動機不可作為升級材料、共感消耗或分解目標（自身升級消耗正常計入）。',
  rare5NoDecomposeNote: '五星動機可作為強化材料提供回收經驗，但不可在分解介面直接分解。',
  refineSyncLabel: '共感檔位',
  refineTierShortFmt: '共感 {n} 階',
  heroEffectSummaryLabel: '目前共感效果摘要',
  refineRulesNote: '共感需消耗同名未穿戴且未鎖定的普通動機；目前客戶端表無已實裝通用共感道具。',
  motiveSubAttrAtRefineFmt: '共感 {n} 階副屬性',
  skillRegularCapTag: '常規天賦上限 Lv.1–10',
  skillExtendedRefTag: '擴展倍率參考 Lv.11–20',
  skillExtendedBanner: '目前為擴展倍率參考檔位（常規天賦樹僅支援升至 Lv.10，超出部分來源待實證）',
  skillToTalentLink: '對應天賦節點',
  talentToSkillLink: '檢視技能詳情與倍率',
  skinBattleVfxLabel: '含入戰及變身特效',
  skinUnknownScopeLabel: '戰鬥範圍待確認',
  sameIdentityMotivesTitle: '同身分動機',
  sameIdentityActivationNote: '與角色身分相同時可啟動該動機的限定效果；異身分仍可裝備並保留基礎白值。',
  guideFeaturedBadge: '客戶端指南收錄',
  guideFeaturedNote: '帶「客戶端指南收錄」標記的條目來自遊戲客戶端指南設定表（目前僅收錄部分角色）。',
  matchingCharactersTitle: '同身分匹配角色',
  matchingCharactersNote: '下列角色與該動機身分相同，可觸發其身分限定共感效果。',
  motiveItemAndSourcesTitle: '物品與取得來源',
  viewMotiveItemLink: '檢視同編號物品頁',
  viewMotiveDetailTitle: '對應動機詳情',
  viewMotiveDetailCta: '檢視動機成長、升格與共感 →',
  sourceChoiceBoxLabel: '自選禮盒收錄',
  sourceExchangeLabel: '內幕交換兌換',
  sourceRecordedEmpty: '目前資料未收錄具體取得來源。',
  personaTraitItemLabel: '本性覺醒特質',
  personaTraitSharedNote: '目前客戶端設定表中，海基與霧寧均讀取同一特質道具（#11801001）。',
  personaViewStepper: '逐階閱讀',
  personaViewGrid: '六階對照',
  personaStageFmt: '第 {roman} 本性',
  personaCopyLink: '複製本階連結',
  personaLinkCopied: '已複製',
  personaZoomArt: '放大檢視本性原畫',
  personaTabsAriaLabel: '角色本性階數選擇',
  traitItemRoleHeading: '用於角色本性覺醒',
  traitItemSharedNote: '客戶端角色表中，霧寧與海基目前均設定消耗本特質道具。',
  choiceBoxMotivesHeading: '禮盒內可選動機',
  charSearchPlaceholder: '搜尋名稱、稱號、編號或技能名…',
  motiveSearchPlaceholder: '搜尋名稱、編號、副屬性或共感效果…',
  jumpNavStats: '屬性',
  jumpNavUpgrade: '養成與升級',
  jumpNavRelations: '角色與來源',
  jumpNavArtwork: '立繪',
  searchAltItemLabel: '物品頁',
  skillTabsAriaLabel: '角色技能頁籤',
  skinTabsAriaLabel: '角色時裝切換',
  motiveViewTabsAriaLabel: '動機立繪檢視切換',
  motiveSideTabsAriaLabel: '動機正背面切換',
};

const JA: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: '表示整数',
  statModeExact: '計算原値',
  statModeToggleLabel: '正確な計算原値を表示（小数第4位まで）',
  statFallbackSummary: '突破段階別の境界ステータス一覧を表示',
  plannerTitle: '育成差分シミュレーター',
  plannerFromLabel: '現在',
  plannerToLabel: '目標',
  plannerPresetMaxLabel: '最大Lv・最大段階',
  plannerPresetResetLabel: 'リセット',
  plannerTalentToggleAll: '素質を全て最大に',
  plannerTalentClearAll: '素質をクリア',
  plannerTalentSection: '素質・スキル強化を含める',
  plannerSummaryHeading: '必要コスト合計',
  plannerLevelOunceLabel: 'レベル強化オンス',
  plannerBreakOunceLabel: '突破・昇格オンス',
  plannerTalentOunceLabel: '素質オンス',
  plannerGrandTotalOunceLabel: '合計オンス',
  plannerMergedMaterialsLabel: '必要素材一覧',
  plannerNoMaterialsNeeded: 'この区間では追加素材は不要です',
  plannerInvalidRange: '目標は現在より低く設定できません',
  plannerSourceBreakShort: '突破',
  plannerSourceTalentShort: '素質',
  conversionExampleNote: '換算例：各経験値素材が十分にある前提で、余剰最小・個数最小を算出。',
  expToNextLevelLabel: '次のLvまで必要',
  cumulativeExpInvestedLabel: '到達までの累計',
  breakActionStepLabel: '段階',
  worldLevelGateLabel: '危機レベル条件',
  worldLevelReqFmt: '危機レベル {n}',
  worldLevelNoneLabel: 'なし',
  noOunceCostLabel: 'オンス不要',
  unlocksHeartMysteryBadge: '心謎解放',
  maxBreakReachedFmt: '最大突破（{n}段階）到達済み・追加コストなし',
  maxAscensionReachedFmt: '最大昇格（{n}段階）到達済み・追加コストなし',
  deepMotiveCapNote: '最大昇格6段階・最大共感1段階・強化/共感/分解素材に使用不可',
  notUpgradeMaterialLabel: '素材不可',
  cannotBeCostNote: '深層モーティヴは強化・共感素材や分解対象にできません（自身の強化は可能）。',
  rare5NoDecomposeNote: '★5モーティヴは強化素材として使用可能ですが、直接分解はできません。',
  refineSyncLabel: '共感段階',
  refineTierShortFmt: '共感 {n}',
  heroEffectSummaryLabel: '選択中の共感効果',
  refineRulesNote: '共感には未装備・未ロックの同名通常モーティヴが必要です。',
  motiveSubAttrAtRefineFmt: '共感 {n} サブステータス',
  skillRegularCapTag: '素質上限 Lv.1–10',
  skillExtendedRefTag: '拡張倍率参考 Lv.11–20',
  skillExtendedBanner: '拡張倍率の参考値です（通常素質ツリーの上限は Lv.10）。',
  skillToTalentLink: '対応する素質ノード',
  talentToSkillLink: 'スキル倍率を見る',
  skinBattleVfxLabel: '参戦・変身エフェクトあり',
  skinUnknownScopeLabel: '戦闘適用範囲未確認',
  sameIdentityMotivesTitle: '同アイデンティティのモーティヴ',
  sameIdentityActivationNote: '同じアイデンティティで固有効果が発動します（異種でも基礎ステータスは有効）。',
  guideFeaturedBadge: 'ガイド収録',
  guideFeaturedNote: 'クライアントのガイド表に収録されている候補です（一部キャラのみ設定あり）。',
  matchingCharactersTitle: '同アイデンティティのキャラ',
  matchingCharactersNote: '以下のキャラはこのモーティヴの固有効果を発動できます。',
  motiveItemAndSourcesTitle: 'アイテムと入手方法',
  viewMotiveItemLink: '対応アイテムページへ',
  viewMotiveDetailTitle: 'モーティヴ詳細',
  viewMotiveDetailCta: '成長・昇格・共感データを見る →',
  sourceChoiceBoxLabel: '選択パック収録',
  sourceExchangeLabel: '裏取引交換',
  sourceRecordedEmpty: '現在収録されている入手方法はありません。',
  personaTraitItemLabel: '本性覚醒アイテム',
  personaTraitSharedNote: '現行クライアント表ではフギン・ムニン共に #11801001 を参照します。',
  personaViewStepper: '段階別表示',
  personaViewGrid: '全6段階比較',
  personaStageFmt: '{label} {roman}',
  personaCopyLink: 'リンクをコピー',
  personaLinkCopied: 'コピー済',
  personaZoomArt: 'イラストを拡大表示',
  personaTabsAriaLabel: '心象深度の段階選択',
  traitItemRoleHeading: '対応キャラの本性覚醒',
  traitItemSharedNote: '現行クライアント表ではムニンとフギンの両方が本アイテムを参照します。',
  choiceBoxMotivesHeading: 'パック内選択可能モーティヴ',
  charSearchPlaceholder: '名前・称号・ID・スキル名で検索…',
  motiveSearchPlaceholder: '名前・ID・サブステ・共感効果で検索…',
  jumpNavStats: 'ステータス',
  jumpNavUpgrade: '育成・強化',
  jumpNavBreakthrough: '突破',
  jumpNavAscension: '昇格',
  jumpNavEffects: '共感',
  jumpNavRelations: 'キャラ・入手',
  jumpNavArtwork: 'イラスト',
  searchAltItemLabel: 'アイテム',
  skillTabsAriaLabel: 'キャラクタースキル',
  skinTabsAriaLabel: '衣装切り替え',
  motiveViewTabsAriaLabel: 'イラスト表示切り替え',
  motiveSideTabsAriaLabel: '表裏切り替え',
};

const KO: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: '패널 정수',
  statModeExact: '계산 원값',
  statModeToggleLabel: '정확한 계산 원값 표시 (최대 소수 4자리)',
  statFallbackSummary: '돌파 경계 스탯 표 보기',
  plannerTitle: '육성 차액 계산기',
  plannerFromLabel: '현재',
  plannerToLabel: '목표',
  plannerPresetMaxLabel: '최대 레벨/단계',
  plannerPresetResetLabel: '초기화',
  plannerTalentToggleAll: '특성 전체 최대',
  plannerTalentClearAll: '특성 해제',
  plannerTalentSection: '특성 및 스킬 강화 포함',
  plannerSummaryHeading: '필요 비용 합계',
  plannerLevelOunceLabel: '레벨업 온스',
  plannerBreakOunceLabel: '돌파/승격 온스',
  plannerTalentOunceLabel: '특성 온스',
  plannerGrandTotalOunceLabel: '총합 온스',
  plannerMergedMaterialsLabel: '통합 재료 목록',
  plannerNoMaterialsNeeded: '이 구간에 필요한 추가 재료가 없습니다',
  plannerInvalidRange: '목표 상태는 현재 상태보다 낮을 수 없습니다',
  plannerSourceBreakShort: '돌파',
  plannerSourceTalentShort: '특성',
  conversionExampleNote: '환산 예시: 재료 재고가 충분하다고 가정하여 초과 EXP 최소·개수 최소로 산출.',
  expToNextLevelLabel: '다음 레벨 필요 EXP',
  cumulativeExpInvestedLabel: '도달 누적 EXP',
  breakActionStepLabel: '단계',
  worldLevelGateLabel: '위기 등급 조건',
  worldLevelReqFmt: '위기 등급 {n}',
  worldLevelNoneLabel: '없음',
  noOunceCostLabel: '온스 소모 없음',
  unlocksHeartMysteryBadge: '심연 해금',
  maxBreakReachedFmt: '최대 돌파 ({n}단계) 도달 · 추가 비용 없음',
  maxAscensionReachedFmt: '최대 승격 ({n}단계) 도달 · 추가 비용 없음',
  deepMotiveCapNote: '최대 승격 6단계 · 최대 공명 1단계 · 강화/공명/분해 재료 사용 불가',
  notUpgradeMaterialLabel: '재료 불가',
  cannotBeCostNote: '심층 동기는 강화/공명 재료나 분해 대상으로 사용할 수 없습니다.',
  rare5NoDecomposeNote: '5★ 동기는 강화 재료로 사용할 수 있으나 직접 분해할 수 없습니다.',
  refineSyncLabel: '공명 단계',
  refineTierShortFmt: '공명 {n}단계',
  heroEffectSummaryLabel: '선택 공명 효과 요약',
  refineRulesNote: '공명에는 미장착·잠금 해제된 동일 일반 동기가 필요합니다.',
  motiveSubAttrAtRefineFmt: '공명 {n}단계 보조 속성',
  skillRegularCapTag: '일반 특성 상한 Lv.1–10',
  skillExtendedRefTag: '확장 배율 참고 Lv.11–20',
  skillExtendedBanner: '확장 배율 참고 구간입니다(일반 특성 트리는 Lv.10까지 지원).',
  skillToTalentLink: '해당 특성 노드',
  talentToSkillLink: '스킬 배율 보기',
  skinBattleVfxLabel: '전투 진입·변신 연출 포함',
  skinUnknownScopeLabel: '전투 범위 미확인',
  sameIdentityMotivesTitle: '동일 신분 동기',
  sameIdentityActivationNote: '동일 신분 캐릭터가 장착 시 전용 효과가 발동하며, 타 신분도 기본 스탯은 유지됩니다.',
  guideFeaturedBadge: '가이드 수록',
  guideFeaturedNote: '클라이언트 가이드 표에 수록된 항목입니다(일부 캐릭터만 존재).',
  matchingCharactersTitle: '동일 신분 캐릭터',
  matchingCharactersNote: '아래 캐릭터는 이 동기의 신분 한정 효과를 발동할 수 있습니다.',
  motiveItemAndSourcesTitle: '아이템 및 획득처',
  viewMotiveItemLink: '동일 ID 아이템 페이지',
  viewMotiveDetailTitle: '동기 상세',
  viewMotiveDetailCta: '동기 성장·승격·공명 보기 →',
  sourceChoiceBoxLabel: '선택 상자 수록',
  sourceExchangeLabel: '내부 거래 교환',
  sourceRecordedEmpty: '현재 데이터에 기록된 획득처가 없습니다.',
  personaTraitItemLabel: '본성 각성 특질',
  personaTraitSharedNote: '현재 클라이언트 표에서 후긴과 무닌은 모두 #11801001을 참조합니다.',
  personaViewStepper: '단계별 보기',
  personaViewGrid: '6단계 비교',
  personaStageFmt: '{label} {roman}',
  personaCopyLink: '단계 링크 복사',
  personaLinkCopied: '복사됨',
  personaZoomArt: '원화 크게 보기',
  personaTabsAriaLabel: '캐릭터 천성 단계 선택',
  traitItemRoleHeading: '본성 각성 대상 캐릭터',
  traitItemSharedNote: '현재 클라이언트 표에서 무닌과 후긴 모두 이 특질 아이템을 참조합니다.',
  choiceBoxMotivesHeading: '상자 내 선택 가능 동기',
  charSearchPlaceholder: '이름, 칭호, ID, 스킬명 검색…',
  motiveSearchPlaceholder: '이름, ID, 보조 속성, 효과 검색…',
  jumpNavStats: '스탯',
  jumpNavUpgrade: '육성·강화',
  jumpNavBreakthrough: '돌파',
  jumpNavAscension: '승격',
  jumpNavEffects: '공명',
  jumpNavRelations: '캐릭터·획득처',
  jumpNavArtwork: '일러스트',
  searchAltItemLabel: '아이템',
  skillTabsAriaLabel: '캐릭터 스킬 탭',
  skinTabsAriaLabel: '코스튬 전환',
  motiveViewTabsAriaLabel: '동기 일러스트 전환',
  motiveSideTabsAriaLabel: '동기 앞/뒷면 전환',
};

const DE: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Anzeige (Ganzzahl)',
  statModeExact: 'Exakter Wert',
  statModeToggleLabel: 'Exakte Rechenwerte anzeigen (bis zu 4 Dezimalstellen)',
  plannerTitle: 'Aufwertungs-Planer',
  plannerFromLabel: 'Aktuell',
  plannerToLabel: 'Ziel',
  plannerPresetMaxLabel: 'Max. Stufe & Rang',
  plannerPresetResetLabel: 'Zurücksetzen',
  worldLevelGateLabel: 'Gefahrenstufe',
  worldLevelReqFmt: 'Gefahrenstufe {n}',
  worldLevelNoneLabel: 'Keine',
  noOunceCostLabel: 'Keine Unzenkosten',
  notUpgradeMaterialLabel: 'Kein Material',
  refineSyncLabel: 'Resonanz',
  refineTierShortFmt: 'Resonanz {n}',
  skinBattleVfxLabel: 'Kampfeintritt- & Verwandlungs-VFX',
  sameIdentityMotivesTitle: 'Motive gleicher Identität',
  matchingCharactersTitle: 'Charaktere gleicher Identität',
  motiveItemAndSourcesTitle: 'Gegenstand & Quellen',
  viewMotiveItemLink: 'Gegenstandsseite öffnen',
  viewMotiveDetailCta: 'Motiv-Wachstum & Resonanz anzeigen →',
  charSearchPlaceholder: 'Name, Titel, ID oder Fähigkeit suchen…',
  motiveSearchPlaceholder: 'Name, ID, Nebenwert oder Effekt suchen…',
  personaViewStepper: 'Stufenansicht',
  personaViewGrid: 'Alle 6 vergleichen',
  personaCopyLink: 'Stufenlink kopieren',
  personaLinkCopied: 'Kopiert',
  personaZoomArt: 'Artwork vergrößern',
  searchAltItemLabel: 'Item',
};

const ES: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Entero (panel)',
  statModeExact: 'Valor exacto',
  statModeToggleLabel: 'Mostrar valores exactos de cálculo (hasta 4 decimales)',
  plannerTitle: 'Calculadora de mejora',
  plannerFromLabel: 'Actual',
  plannerToLabel: 'Objetivo',
  worldLevelGateLabel: 'Nivel de peligro',
  worldLevelReqFmt: 'Nivel de peligro {n}',
  worldLevelNoneLabel: 'Ninguno',
  noOunceCostLabel: 'Sin costo de onzas',
  notUpgradeMaterialLabel: 'No consumible',
  refineSyncLabel: 'Resonancia',
  refineTierShortFmt: 'Resonancia {n}',
  skinBattleVfxLabel: 'Efectos de entrada y transformación',
  sameIdentityMotivesTitle: 'Motivos de la misma identidad',
  matchingCharactersTitle: 'Personajes de la misma identidad',
  motiveItemAndSourcesTitle: 'Objeto y fuentes',
  viewMotiveItemLink: 'Ver página del objeto',
  viewMotiveDetailCta: 'Ver crecimiento y resonancia del motivo →',
  charSearchPlaceholder: 'Buscar nombre, título, ID o habilidad…',
  motiveSearchPlaceholder: 'Buscar nombre, ID, subatributo o efecto…',
  personaViewStepper: 'Paso a paso',
  personaViewGrid: 'Comparar las 6',
  personaCopyLink: 'Copiar enlace de etapa',
  personaLinkCopied: 'Copiado',
  personaZoomArt: 'Ampliar ilustración',
  searchAltItemLabel: 'Objeto',
};

const FR: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Entier (jeu)',
  statModeExact: 'Valeur exacte',
  statModeToggleLabel: 'Afficher les valeurs de calcul exactes (jusqu’à 4 décimales)',
  plannerTitle: 'Calculateur de progression',
  plannerFromLabel: 'Actuel',
  plannerToLabel: 'Cible',
  worldLevelGateLabel: 'Niveau de danger',
  worldLevelReqFmt: 'Niveau de danger {n}',
  worldLevelNoneLabel: 'Aucun',
  noOunceCostLabel: 'Aucun coût en onces',
  notUpgradeMaterialLabel: 'Non consommable',
  refineSyncLabel: 'Résonance',
  refineTierShortFmt: 'Résonance {n}',
  skinBattleVfxLabel: 'Effets d’entrée et de transformation',
  sameIdentityMotivesTitle: 'Motifs de même identité',
  matchingCharactersTitle: 'Personnages de même identité',
  motiveItemAndSourcesTitle: 'Objet et sources',
  viewMotiveItemLink: 'Voir la fiche objet',
  viewMotiveDetailCta: 'Voir croissance et résonance du motif →',
  charSearchPlaceholder: 'Rechercher nom, titre, ID ou compétence…',
  motiveSearchPlaceholder: 'Rechercher nom, ID, attribut ou effet…',
  personaViewStepper: 'Étape par étape',
  personaViewGrid: 'Comparer les 6',
  personaCopyLink: 'Copier le lien',
  personaLinkCopied: 'Copié',
  personaZoomArt: 'Agrandir l’illustration',
  searchAltItemLabel: 'Objet',
};

const ID: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Bulat (Panel)',
  statModeExact: 'Nilai Eksak',
  statModeToggleLabel: 'Tampilkan nilai perhitungan eksak (hingga 4 desimal)',
  plannerTitle: 'Kalkulator Selisih Upgrade',
  plannerFromLabel: 'Saat Ini',
  plannerToLabel: 'Target',
  worldLevelGateLabel: 'Syarat Level Bahaya',
  worldLevelReqFmt: 'Level Bahaya {n}',
  worldLevelNoneLabel: 'Tidak ada',
  noOunceCostLabel: 'Tanpa biaya Ounce',
  notUpgradeMaterialLabel: 'Bukan Bahan',
  refineSyncLabel: 'Resonansi',
  refineTierShortFmt: 'Resonansi {n}',
  sameIdentityMotivesTitle: 'Motif Identitas Sama',
  matchingCharactersTitle: 'Karakter Identitas Sama',
  motiveItemAndSourcesTitle: 'Item & Sumber',
  viewMotiveItemLink: 'Buka Halaman Item',
  viewMotiveDetailCta: 'Lihat Pertumbuhan & Resonansi Motif →',
  charSearchPlaceholder: 'Cari nama, gelar, ID, atau skill…',
  motiveSearchPlaceholder: 'Cari nama, ID, sub-stat, atau efek…',
  personaViewStepper: 'Per Tahap',
  personaViewGrid: 'Bandingkan 6',
  personaCopyLink: 'Salin tautan tahap',
  personaLinkCopied: 'Disalin',
  personaZoomArt: 'Perbesar ilustrasi',
  searchAltItemLabel: 'Item',
};

const PT: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Inteiro (painel)',
  statModeExact: 'Valor exato',
  statModeToggleLabel: 'Exibir valores exatos de cálculo (até 4 casas decimais)',
  plannerTitle: 'Planejador de Evolução',
  plannerFromLabel: 'Atual',
  plannerToLabel: 'Meta',
  worldLevelGateLabel: 'Nível de Perigo',
  worldLevelReqFmt: 'Nível de Perigo {n}',
  worldLevelNoneLabel: 'Nenhum',
  noOunceCostLabel: 'Sem custo de onças',
  notUpgradeMaterialLabel: 'Não consumível',
  refineSyncLabel: 'Ressonância',
  refineTierShortFmt: 'Ressonância {n}',
  skinBattleVfxLabel: 'Efeitos de entrada e transformação',
  sameIdentityMotivesTitle: 'Motivos da mesma identidade',
  matchingCharactersTitle: 'Personagens da mesma identidade',
  motiveItemAndSourcesTitle: 'Item e fontes',
  viewMotiveItemLink: 'Ver página do item',
  viewMotiveDetailCta: 'Ver crescimento e ressonância do motivo →',
  charSearchPlaceholder: 'Buscar nome, título, ID ou habilidade…',
  motiveSearchPlaceholder: 'Buscar nome, ID, subatributo ou efeito…',
  personaViewStepper: 'Por Etapa',
  personaViewGrid: 'Comparar 6',
  personaCopyLink: 'Copiar link da etapa',
  personaLinkCopied: 'Copiado',
  personaZoomArt: 'Ampliar ilustração',
  searchAltItemLabel: 'Item',
};

const RU: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'Целое (экран)',
  statModeExact: 'Точное знач.',
  statModeToggleLabel: 'Показать точные расчётные значения (до 4 знаков)',
  plannerTitle: 'Калькулятор прокачки',
  plannerFromLabel: 'Текущий',
  plannerToLabel: 'Цель',
  worldLevelGateLabel: 'Уровень угрозы',
  worldLevelReqFmt: 'Уровень угрозы {n}',
  worldLevelNoneLabel: 'Нет',
  noOunceCostLabel: 'Без затрат унций',
  notUpgradeMaterialLabel: 'Не расходуется',
  refineSyncLabel: 'Резонанс',
  refineTierShortFmt: 'Резонанс {n}',
  skinBattleVfxLabel: 'Эффекты входа в бой и трансформации',
  sameIdentityMotivesTitle: 'Мотивы той же сущности',
  matchingCharactersTitle: 'Персонажи той же сущности',
  motiveItemAndSourcesTitle: 'Предмет и источники',
  viewMotiveItemLink: 'Открыть страницу предмета',
  viewMotiveDetailCta: 'Рост, возвышение и резонанс мотива →',
  charSearchPlaceholder: 'Поиск по имени, титулу, ID или навыку…',
  motiveSearchPlaceholder: 'Поиск по имени, ID, доп. стате или эффекту…',
  personaViewStepper: 'По этапам',
  personaViewGrid: 'Сравнить все 6',
  personaCopyLink: 'Скопировать ссылку',
  personaLinkCopied: 'Скопировано',
  personaZoomArt: 'Увеличить иллюстрацию',
  searchAltItemLabel: 'Предмет',
};

const TH: CharacterMotiveLocalePack = {
  ...EN,
  statModePanel: 'จำนวนเต็ม (หน้าจอ)',
  statModeExact: 'ค่าคำนวณจริง',
  statModeToggleLabel: 'แสดงค่าคำนวณละเอียด (สูงสุด 4 ตำแหน่ง)',
  plannerTitle: 'คำนวณทรัพยากรอัปเกรด',
  plannerFromLabel: 'ปัจจุบัน',
  plannerToLabel: 'เป้าหมาย',
  worldLevelGateLabel: 'ระดับความเสี่ยงที่ต้องการ',
  worldLevelReqFmt: 'ระดับความเสี่ยง {n}',
  worldLevelNoneLabel: 'ไม่มี',
  noOunceCostLabel: 'ไม่เสียออนซ์',
  notUpgradeMaterialLabel: 'ใช้เป็นวัตถุดิบไม่ได้',
  refineSyncLabel: 'สั่นพ้อง',
  refineTierShortFmt: 'สั่นพ้อง {n}',
  sameIdentityMotivesTitle: 'แรงจูงใจอัตลักษณ์เดียวกัน',
  matchingCharactersTitle: 'ตัวละครอัตลักษณ์เดียวกัน',
  motiveItemAndSourcesTitle: 'ไอเทมและแหล่งที่มา',
  viewMotiveItemLink: 'เปิดหน้าไอเทม',
  viewMotiveDetailCta: 'ดูการเติบโตและสั่นพ้องของแรงจูงใจ →',
  charSearchPlaceholder: 'ค้นหาชื่อ ฉายา ID หรือสกิล…',
  motiveSearchPlaceholder: 'ค้นหาชื่อ ID ค่าสถานะรอง หรือเอฟเฟกต์…',
  personaViewStepper: 'ทีละขั้น',
  personaViewGrid: 'เทียบทั้ง 6 ขั้น',
  personaCopyLink: 'คัดลอกลิงก์ขั้นนี้',
  personaLinkCopied: 'คัดลอกแล้ว',
  personaZoomArt: 'ขยายภาพอาร์ตเวิร์ก',
  searchAltItemLabel: 'ไอเทม',
};

export const CHARACTER_MOTIVE_STRINGS: Record<Locale, CharacterMotiveLocalePack> = {
  zh: ZH,
  en: EN,
  ko: KO,
  zhtw: ZHTW,
  ja: JA,
  de: DE,
  es: ES,
  fr: FR,
  id: ID,
  pt: PT,
  ru: RU,
  th: TH,
};

export function cmStr(lang: Locale): CharacterMotiveLocalePack {
  return CHARACTER_MOTIVE_STRINGS[lang] ?? EN;
}
