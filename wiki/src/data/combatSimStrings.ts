/**
 * Silver Palace Combat Simulator — 12-Locale UI Chrome Strings (P5)
 *
 * Decision #11:
 * - Precision translations for `zh` and `en`.
 * - The remaining 10 locales automatically inherit `en` fallback with zero bare keys.
 * - Strictly sanitized: zero internal paths, source filenames, hex addresses, or reverse-engineering terms.
 */

import { LOCALES, type Locale } from './i18n.ts';

export interface CombatSimStrings {
  pageTitle: string;
  pageSubtitle: string;
  pilotBadge: string;
  staticNotice: string;
  staticNoticeToggleShow: string;
  staticNoticeToggleHide: string;
  mobileQuickJumpTimeline: string;
  mobileQuickOpenConfig: string;
  mobileQuickCloseConfig: string;
  mobileQuickStatsFmt: string;
  loadingPack: string;
  loadErrorPrefix: string;
  retryBtn: string;

  // Top bar controls
  presetLabel: string;
  clockModeLabel: string;
  clockEngineTick: string;
  clockIdeal60: string;
  fpsLabel: string;
  rngModeLabel: string;
  rngNonCrit: string;
  rngExpected: string;
  rngForceCrit: string;
  rngSingleSeed: string;
  rngMonteCarlo: string;
  r02SpeedToggle: string;
  r02ExtraSpeedLabel: string;
  startingRoundsLabel: string;
  seedLabel: string;
  durationLabel: string;
  abCompareBtn: string;
  abCompareActive: string;
  abCompareOff: string;
  abVsIdeal60: string;
  abPinBaseline: string;
  undoBtn: string;
  redoBtn: string;
  shareBtn: string;
  shareCopied: string;
  shareTooLarge: string;
  exportJsonBtn: string;
  importJsonBtn: string;
  importInvalid: string;
  packMismatchTitle: string;
  packMismatchBody: string;
  packMismatchConfirm: string;
  packMismatchDismiss: string;
  draftRestoredToast: string;
  staleDraftTitle: string;
  staleDraftBodyFmt: string;
  staleDraftCorruptBody: string;
  staleDraftKeepBtn: string;
  staleDraftExportBtn: string;
  staleDraftUpgradeBtn: string;
  staleDraftProtectedBadge: string;
  staleDraftKeptToast: string;
  staleDraftUpgradeFailedFmt: string;
  shareDraftProtectTitle: string;
  shareDraftConflictBody: string;
  shareDraftStaleBodyFmt: string;
  shareDraftCorruptBody: string;
  shareDraftRestoreBtn: string;
  shareDraftOverwriteBtn: string;
  shareDraftProtectedBadge: string;
  shareDraftOverwrittenToast: string;
  staleDraftManageBtn: string;
  importValidationFailedFmt: string;
  invalidScenarioTitle: string;
  invalidScenarioHint: string;
  invalidScenarioStatsDisabled: string;
  invalidScenarioOptDisabled: string;
  staleValidResultBannerFmt: string;
  optPartialBadgeFmt: string;
  presetCustomLabel: string;
  presetModifiedBadge: string;
  presetModifiedLabelFmt: string;
  exportRawBackupBtn: string;
  shareSanitizedHint: string;
  shareUserLabelsFmt: string;

  // Config Drawer
  configDrawerTitle: string;
  configCollapse: string;
  configExpand: string;
  tabRoster: string;
  tabEnemy: string;
  tabCommands: string;
  tabDsl: string;
  rosterHeading: string;
  addCharacterBtn: string;
  addCharacterPlaceholder: string;
  removeCharacterBtn: string;
  experimentalToggle: string;
  experimentalWarning: string;
  fidelityImplemented: string;
  fidelityDataOnly: string;
  fidelityStubbed: string;
  fidelityUnsupported: string;
  levelLabel: string;
  breakLabel: string;
  constellationLabel: string;
  skillLvBasic: string;
  skillLvSkill: string;
  skillLvUlt: string;
  skillLvChain: string;
  skillReachableCapFmt: string;
  skillOvercapBadge: string;
  skillClampCapBtn: string;
  skillEpiphanyBonusFmt: string;
  skillBonusSourceFmt: string;
  charWikiProfileLink: string;
  constellationEffectToggle: string;
  passiveToggleHeading: string;
  passiveActiveBadge: string;
  passiveOffBadge: string;
  passiveAffixCountFmt: string;
  passiveDisabledByPresetHint: string;
  passiveCascadeOffFmt: string;
  talentNeedPassiveHint: string;
  talentHeadingFmt: string;
  talentNotIncludedBadge: string;
  talentFillMaxBtn: string;
  talentClearBtn: string;
  talentToggleNodes: string;
  talentNoneHint: string;
  talentNeedLvFmt: string;
  talentNeedParentFmt: string;
  talentPassiveParentTag: string;
  talentParentTagFmt: string;
  talentCascadeUncheckFmt: string;
  talentCascadeLevelFmt: string;
  talentCascadeConfirmBtn: string;
  talentCascadeCancelBtn: string;
  constellationPermHeading: string;
  constellationPermLockedFmt: string;
  constellationAffixCountFmt: string;
  motiveLabel: string;
  motiveNone: string;
  motiveLvLabel: string;
  motiveBreakLabel: string;
  motiveRefineLabel: string;
  motiveCapNoteFmt: string;
  motiveSameEffectHint: string;
  motiveEffectActive: string;
  motiveEffectDisabled: string;
  motiveDetailsToggle: string;
  presetModsBadgeFmt: string;
  presetModsDetailToggle: string;
  presetModsClearOverridesBtn: string;
  presetModsClearExtraBtn: string;
  presetModsRetainedFmt: string;
  presetModsDefaultAffixOff: string;
  customStatUnitResetHint: string;
  equipHeading: string;
  equipAutoWearBtn: string;
  equipClearBtn: string;
  equipSuit4pcLabel: string;
  equipSuitNone: string;
  equipSuitActiveBadge: string;
  equipSubLvLabel: string;
  equipSubRareLabel: string;
  equipSubRefineLabel: string;
  equipMainLabel: string;
  equipMainNone: string;
  equipMainRareLabel: string;
  equipMainRefineLabel: string;
  equipMainStatsHeading: string;
  equipRefineAllMaxBtn: string;
  equipSubSlotsToggle: string;
  equipEnchantsHeading: string;
  equipAddEnchantBtn: string;
  equipEnchantNone: string;
  equipEnchantLvLabel: string;
  equipCustomStatsHeading: string;
  equipAddStatBtn: string;
  panelOverrideHeading: string;
  panelOverrideActiveBadge: string;
  panelOverrideReset: string;
  panelComputedHint: string;
  panelOverrideScopeHint: string;
  panelOverrideKeysFmt: string;
  attrAtk: string;
  attrMaxHp: string;
  attrDef: string;
  attrCritRate: string;
  attrCritDmg: string;
  initialTagsLabel: string;
  resourceRulesHeading: string;
  resourcePolicyLabel: string;
  resourcePolicyStrict: string;
  resourcePolicySandbox: string;
  reactorModeLabel: string;
  reactorModePersonal: string;
  reactorModeShared: string;
  sharedReactorInitLabel: string;
  initialUltLiquidLabel: string;
  initialReactorEnergyLabel: string;
  resourceFillFullBtn: string;
  resourceZeroBtn: string;
  sharedReactorReadoutFmt: string;

  // Enemy Panel
  enemyHeading: string;
  enemySelectLabel: string;
  enemyCustomDummyBadge: string;
  enemyStatModeLabel: string;
  enemyStatModeDummy: string;
  enemyStatModeGrowth: string;
  enemyEffectiveHeading: string;
  enemySrcOverride: string;
  enemySrcGrowth: string;
  enemySrcDummy: string;
  enemySrcShard: string;
  enemySrcFallback: string;
  enemyFallbackNoteFmt: string;
  enemyRetainedOverridesFmt: string;
  enemyClearOverridesBtn: string;
  enemyBreakExploitStatusFmt: string;
  enemyScenarioLabel: string;
  enemyScenarioDefault: string;
  enemyScenarioSc1: string;
  enemyLevelLabel: string;
  enemyDefLabel: string;
  enemyDefHint: string;
  enemyMaxHpLabel: string;
  enemyLockOneHpLabel: string;
  enemyResLabel: string;
  enemyResHint: string;
  enemyShardDefaultPlaceholder: string;
  enemyResonanceResLabel: string;
  enemyAbnThresholdLabel: string;
  enemyMaxStunLabel: string;
  enemyNormalDmgRedLabel: string;
  enemyAtkLabel: string;
  enemyAutoAttackLabel: string;
  enemyScriptHeading: string;
  enemyMoveSelectLabel: string;
  enemyAddMoveBtn: string;
  enemyMoveTimeLabel: string;
  enemyBossMetaFmt: string;
  targetSlotsHeading: string;

  // Resonance & R05 Policy (M3c)
  resonanceHeading: string;
  resonanceOverflowLabel: string;
  resonanceOverflowTrigger: string;
  resonanceOverflowTop: string;
  resonancePendingBadge: string;
  resonancePendingHint: string;

  // Reactor Catalysts Optional Plugin (M3c)
  reactorHeading: string;
  reactorEnableToggle: string;
  reactorDisabledHint: string;
  reactorSlotLimitFmt: string;
  reactorSynergyActive: string;
  reactorAddCatalyst: string;
  reactorNone: string;

  // Bidirectional Text DSL (M3c)
  dslHeading: string;
  dslHint: string;
  dslCopyBtn: string;
  dslCopied: string;
  dslFormatBtn: string;
  dslStatusOk: string;
  dslStatusErrFmt: string;
  dslLinePrefix: string;
  addTargetSlotBtn: string;
  targetSlotPrimary: string;
  targetSlotLabelFmt: string;
  targetSlotMaxHp: string;
  targetSlotDef: string;
  targetSlotRes: string;
  targetSlotStunned: string;

  // Timeline Canvas & Dual-Anchor Editor
  timelineTitle: string;
  zoomOutBtn: string;
  zoomInBtn: string;
  zoomFitBtn: string;
  nudgeMinus10: string;
  nudgeMinus1: string;
  nudgePlus1: string;
  nudgePlus10: string;
  keyboardHint: string;
  legendCast: string;
  legendCancel: string;
  legendHit: string;
  legendReject: string;
  legendCoaxial: string;
  legendSummon: string;
  legendResonance: string;
  legendEnemyWarn: string;
  legendDamageCurve: string;
  legendShieldCurve: string;
  legendEnergyCurve: string;
  legendStunCurve: string;
  legendPersonalShield: string;
  legendHitStop: string;
  laneSummons: string;
  laneEnemy: string;
  laneBuffs: string;
  laneBuffsSub: string;
  laneTelemetry: string;
  laneTelemetrySub: string;
  canvasIndepScaleTag: string;
  canvasSelectedBarEmpty: string;
  canvasSelectedBarFmt: string;
  canvasCancelWindowFmt: string;
  canvasNoCancelWindow: string;
  canvasFullReadoutBtn: string;

  // Command Editor
  commandsHeading: string;
  addCommandBtn: string;
  addSwitchBtn: string;
  cmdCharacterLabel: string;
  cmdSkillLabel: string;
  cmdTargetSlotLabel: string;
  cmdTargetPolicyLabel: string;
  policySingle: string;
  policyAoeAll: string;
  policyCleaveN: string;
  cmdCleaveCountLabel: string;
  cmdAnchorModeLabel: string;
  cmdAnchorRelative: string;
  cmdAnchorWorld: string;
  cmdParentLabel: string;
  cmdLocalFrameLabel: string;
  cmdWorldMsLabel: string;
  cmdContactLabel: string;
  contactFirstValid: string;
  contactExplicit: string;
  contactSummonOnly: string;
  contactWhiff: string;
  cmdContactFrameLabel: string;
  cmdCritHitsLabel: string;
  cmdHoldReleaseLabel: string;
  cmdAdvancedHeading: string;
  cmdFilterAllChars: string;
  cmdMoveUpBtn: string;
  cmdMoveDownBtn: string;
  cmdDeleteBtn: string;
  cmdDuplicateBtn: string;
  cmdStatusAccepted: string;
  cmdStatusRejected: string;
  cmdStatusSkipped: string;
  cmdStatusUnreached: string;
  switchHeading: string;
  switchTimeLabel: string;
  switchToLabel: string;

  // Analytics & Virtualized Ledger
  kpiPopupDamage: string;
  kpiPopupDamageSingleSeed: string;
  kpiMcMeanInlineFmt: string;
  kpiActualHpLoss: string;
  kpiDps: string;
  kpiEffectiveDps: string;
  kpiHealSummary: string;
  kpiHitsCrit: string;
  kpiHitStopLost: string;
  kpiTeamShield: string;
  kpiResonanceProcs: string;
  kpiEnemyPoise: string;
  kpiComputeTime: string;
  kpiFingerprint: string;
  energyLiquidHeading: string;
  warningsHeading: string;
  guardAbortedTitle: string;
  mcFirstBreakFmt: string;
  panelStatsMoreHeading: string;
  mcHeading: string;
  mcHeadingFmt: string;
  mcPrecisionLabel: string;
  mcPrecision1000: string;
  mcPrecision5000: string;
  mcRunningFmt: string;
  mcCancelBtn: string;
  mcCancelledToast: string;
  mcPoolBadgeFmt: string;
  mcPoolFallbackBadge: string;
  mcP5: string;
  mcMedian: string;
  mcMean: string;
  mcP95: string;
  mcQuantileNoteFmt: string;
  mcElapsedFmt: string;
  abHeading: string;
  abIdentical: string;
  abFirstDivFmt: string;
  abFirstDivSummaryFmt: string;
  abCmdIdOnlyNoteFmt: string;
  abCombatIdenticalNote: string;
  abFirstCombatDivFmt: string;
  abJumpToEventFmt: string;
  abFingerprintNote: string;
  abDeltaDmg: string;
  abDeltaDps: string;
  abDeltaHitStops: string;
  panelTabLedger: string;
  panelTabBuffs: string;
  panelTabResonance: string;
  panelTabSurvival: string;
  panelTabDiff: string;
  panelTabOptimizer: string;

  // M5c Auto-Optimizer & Cancel-Frame Compaction
  optCompactBtn: string;
  optCompactRunning: string;
  optCompactNeedMoreCmds: string;
  optCompactDoneToast: string;
  optCompactPreservedToast: string;
  optCompactNoChangeToast: string;
  optCompactBannerTitle: string;
  optCompactModePreserve: string;
  optCompactModeShortest: string;
  optCompactIdleSwitches: string;
  optCompactSummaryFmt: string;
  optCompactGuardBadgeFmt: string;
  optCompactSwitchBadgeFmt: string;
  optStepColCmd: string;
  optStepColChange: string;
  optStepColSaved: string;
  optStepColStatus: string;
  optStepReasonCompacted: string;
  optStepReasonOptimal: string;
  optStepReasonBuffGuard: string;
  optStepReasonSwitchLock: string;
  optHeadingPhase1: string;
  optHeadingPhase2: string;
  optStartModeLabel: string;
  optStartSelected: string;
  optStartBlank: string;
  optAnchorInfoSelectedFmt: string;
  optAnchorInfoEndFmt: string;
  optAnchorInfoBlank: string;
  optDepthLabel: string;
  optBeamWidthLabel: string;
  optObjectiveLabel: string;
  optObjDamage: string;
  optObjDps: string;
  optObjPoise: string;
  optAllowSwitchLabel: string;
  optAllowSwitchNeedTwo: string;
  optSkillPoolSummaryFmt: string;
  optSkillSelectCore: string;
  optSkillSelectAll: string;
  optStartSearchBtn: string;
  optStopBtn: string;
  optProgressFmt: string;
  optResultMetaFmt: string;
  optCancelledBadge: string;
  optBudgetBadge: string;
  optCancelledToast: string;
  optAppliedToast: string;
  optPreviewLabel: string;
  optPreviewBannerFmt: string;
  optTopPreviewBannerFmt: string;
  optPreviewExitBtn: string;
  optScorePolicyTag: string;
  optScorePolicyMismatchFmt: string;
  optBtnPreviewAb: string;
  optBtnApply: string;
  optBtnDismiss: string;
  optCandRankFmt: string;
  optCandSwitchesFmt: string;
  optCandEffDps: string;
  optCandFinishMs: string;
  optCandPoise: string;
  optMcVerifyHeading: string;
  optMcVerifyBtn: string;
  optMcVerify200: string;
  optMcVerify1000: string;
  optMcVerifyRunningFmt: string;
  optMcBadgeFmt: string;
  optMcRankShiftBadge: string;
  optEmptyCandidates: string;
  resColProc: string;
  resColElement: string;
  resColOwner: string;
  resColShares: string;
  resColDevour: string;
  resColDamage: string;
  resColDetailBtn: string;
  resExpandBtnFmt: string;
  resCollapseBtnFmt: string;
  resExpandLabel: string;
  resCollapseLabel: string;
  resEmpty: string;
  resSummaryFmt: string;
  resTriggerLabel: string;
  resBlendedHeading: string;
  resElemFire: string;
  resElemIce: string;
  resElemThunder: string;
  resElemGravity: string;
  resElemRadiation: string;
  resElemSilver: string;
  resElemBlackIron: string;
  filterAll: string;
  filterHits: string;
  filterRejects: string;
  filterBuffs: string;
  filterEnemy: string;
  colSeq: string;
  colTime: string;
  colFrame: string;
  colActor: string;
  colEvent: string;
  colResult: string;
  buffColTarget: string;
  buffColId: string;
  buffColEffect: string;
  buffColTimeCov: string;
  buffColHitCov: string;
  buffColDmgCov: string;
  buffColDots: string;
  buffEffectPending: string;
  buffCanvasPendingShort: string;
  buffEmpty: string;
  survivalColActor: string;
  survivalColHp: string;
  survivalColDmgIn: string;
  survivalColShieldAbs: string;
  survivalColReactions: string;
  enemyCounterFmt: string;
  enemyWeakActive: string;
  weakBaseLabel: string;
  weakCapLabel: string;
  weakUsedLabel: string;
  enemyWeakInactive: string;

  // Event Detail Inspector
  detailTitle: string;
  detailEmpty: string;
  detailLoading: string;
  detailRoute: string;
  detailSourceAttr: string;
  detailSkillMult: string;
  detailDefMult: string;
  detailResMult: string;
  detailResResMult: string;
  detailDmgBonus: string;
  detailDeepen: string;
  detailCritMult: string;
  detailStateMult: string;
  detailShieldFlow: string;
  detailFinalDmg: string;
  detailPartBlock: string;
  detailRawVsPopup: string;
  detailShieldVsHp: string;
  detailHealOutBonus: string;
  detailHealInBonus: string;
  detailHealTotal: string;
  detailHealSplit: string;
  detailReasonCode: string;
  detailNeighbors: string;
  detailTechDetails: string;
  detailJumpToCommand: string;
  detailJumpToLegalFrameFmt: string;
  targetOverviewHeading: string;
  targetPrimaryTag: string;
  targetHitsDmgFmt: string;
  targetBreakLossFmt: string;
  detailClose: string;

  // Rejection Reason Human Labels (sanitized)
  reasons: Readonly<Record<string, string>>;
}

const ZH_STRINGS: CombatSimStrings = {
  pageTitle: '战斗排轴模拟器',
  pageSubtitle: '双时钟引擎保真 · 全 21 角色、12 个敌人（8 首领 / 3 精英 / 1 普通）与自定义木桩、多人混合谐振、双向排轴 DSL 与多核自动搜轴',
  pilotBadge: '试运行 · 静态配置与引擎机制模拟',
  staticNotice: '当前结果基于 1.0.0.46 静态配置与引擎双时钟逻辑推演，实机逐帧偏差校准将在下一阶段公示。',
  staticNoticeToggleShow: '查看静态模拟说明',
  staticNoticeToggleHide: '收起说明',
  mobileQuickJumpTimeline: '查看时间轴',
  mobileQuickOpenConfig: '打开配置',
  mobileQuickCloseConfig: '返回时间轴',
  mobileQuickStatsFmt: '受理 {ok} · 拒绝 {rej}',
  loadingPack: '正在加载并校验战斗数据分片…',
  loadErrorPrefix: '战斗数据包加载失败：',
  retryBtn: '重试加载',

  presetLabel: '预设样例',
  clockModeLabel: '时钟模式',
  clockEngineTick: '引擎步进 (engine_tick)',
  clockIdeal60: '理想 60 Hz 对照',
  fpsLabel: '帧率',
  rngModeLabel: '随机模式',
  rngNonCrit: '确定性（不暴击）',
  rngExpected: '期望暴击（不触发暴击事件）',
  rngForceCrit: '确定性（强制暴击）',
  rngSingleSeed: '固定种子单次',
  rngMonteCarlo: '蒙特卡洛',
  r02SpeedToggle: 'R02 攻速影响技能时钟（实验）',
  r02ExtraSpeedLabel: 'R02 额外攻速 (%)',
  startingRoundsLabel: '初始弹数',
  seedLabel: '种子',
  durationLabel: '时长 (ms)',
  abCompareBtn: 'A/B 对比',
  abCompareActive: '对比中',
  abCompareOff: '关闭对比',
  abVsIdeal60: '对比理想 60 Hz',
  abPinBaseline: '锁定当前为基准 A',
  undoBtn: '撤销',
  redoBtn: '重做',
  shareBtn: '复制短链',
  shareCopied: '已复制分享短链',
  shareTooLarge: '排轴体积超出短链上限，请改用导出 JSON',
  exportJsonBtn: '导出 JSON',
  importJsonBtn: '导入 JSON',
  importInvalid: '导入内容格式无效或超出安全上限',
  packMismatchTitle: '检测到数据包版本变化',
  packMismatchBody: '该分享链接来自旧版战斗数据包。您可以切换到当前版本数据包并重新推演排轴。',
  packMismatchConfirm: '用当前数据包重算',
  packMismatchDismiss: '保留提示',
  draftRestoredToast: '已从浏览器本地草稿恢复上次排轴',
  staleDraftTitle: '检测到旧版或异常本地草稿（已只读保护）',
  staleDraftBodyFmt: '浏览器中保存的本地草稿属于数据包 {hash}，当前已临时载入默认排轴，原始草稿未被覆盖。您可以保留原草稿、导出备份，或确认升级到当前数据包。',
  staleDraftCorruptBody: '浏览器中保存的本地草稿无法通过结构校验，当前已临时载入默认排轴，原始草稿未被覆盖。您可以导出原数据检查，或保留原草稿。',
  staleDraftKeepBtn: '保留原草稿（不覆盖）',
  staleDraftExportBtn: '导出原草稿 JSON',
  staleDraftUpgradeBtn: '确认升级到当前数据包',
  staleDraftProtectedBadge: '旧草稿已只读保护（编辑不会覆盖）',
  staleDraftKeptToast: '已保留旧草稿，后续编辑不会覆盖原本地草稿',
  staleDraftUpgradeFailedFmt: '旧草稿升级校验失败，已保持原草稿不变：{detail}',
  shareDraftProtectTitle: '已临时打开分享链接（原本地草稿已只读保护）',
  shareDraftConflictBody: '浏览器中已保存另一份本地草稿。当前仅临时展示分享排轴，编辑、撤销或导入均不会覆盖原本地草稿；您可以恢复原草稿、导出备份，或确认覆盖保存。',
  shareDraftStaleBodyFmt: '当前仅临时展示分享排轴；浏览器中另存有一份旧数据包（{hash}）本地草稿并已只读保护，编辑、撤销或导入不会覆盖它。',
  shareDraftCorruptBody: '当前仅临时展示分享排轴；浏览器中另存有一份异常本地草稿并已只读保护，编辑、撤销或导入不会覆盖它。',
  shareDraftRestoreBtn: '恢复原本地草稿',
  shareDraftOverwriteBtn: '用当前排轴覆盖草稿',
  shareDraftProtectedBadge: '原本地草稿已只读保护（当前为分享临时视图）',
  shareDraftOverwrittenToast: '已确认用当前排轴覆盖本地草稿并恢复自动保存',
  staleDraftManageBtn: '查看草稿选项',
  importValidationFailedFmt: '导入校验未通过，未修改当前排轴与草稿：{detail}',
  invalidScenarioTitle: '当前场景存在配置错误，已暂停统计与优化',
  invalidScenarioHint: '请根据下方定位字段修正排轴配置；非法场景不会按零伤害有效结果计入统计。',
  invalidScenarioStatsDisabled: '当前场景未通过校验，统计面板已禁用。',
  invalidScenarioOptDisabled: '当前场景未通过校验，请先修正配置错误后再运行紧缩或自动排轴。',
  staleValidResultBannerFmt: '保留上一次有效结果（版本 v{validRev} · 当前草稿 v{curRev} 无效）',
  optPartialBadgeFmt: '部分合法解（已完成 {plies}/{totalPlies} 步：{reason}）',
  presetCustomLabel: '自定义 / 分享链接排轴',
  presetModifiedBadge: '已修改',
  presetModifiedLabelFmt: '{name}（已修改）',
  exportRawBackupBtn: '导出原始备份',
  shareSanitizedHint: '公开分享链接与导出 JSON 仅包含模拟公开字段，不会带出外部备注或无关地址参数。',
  shareUserLabelsFmt: '分享将保留的自定义标签：{labels}',

  configDrawerTitle: '队伍与靶桩配置',
  configCollapse: '收起配置',
  configExpand: '展开配置',
  tabRoster: '角色配装',
  tabEnemy: '靶桩敌招',
  tabCommands: '指令排轴',
  tabDsl: '文本 DSL',
  rosterHeading: '上阵白名单角色',
  addCharacterBtn: '加入队列',
  addCharacterPlaceholder: '选择要加入队伍的角色…',
  removeCharacterBtn: '移出',
  experimentalToggle: '显示实验模式角色',
  experimentalWarning: '仅白名单角色已完整实现专属战斗定制机制；实验角色会缺失专属机制，结果仅供参考。',
  fidelityImplemented: '定制机制已实装',
  fidelityDataOnly: '仅表数据验证',
  fidelityStubbed: '定制机制待补齐',
  fidelityUnsupported: '暂未支持',
  levelLabel: '等级',
  breakLabel: '突破',
  constellationLabel: '命座',
  skillLvBasic: '普攻',
  skillLvSkill: '战技',
  skillLvUlt: '爆发',
  skillLvChain: '连携',
  skillReachableCapFmt: '当前突破可达 Lv.{cap}',
  skillOvercapBadge: '超限试算',
  skillClampCapBtn: '按突破归位',
  skillEpiphanyBonusFmt: '启示 +{n}',
  skillBonusSourceFmt: '技能加级来源：{sources}',
  charWikiProfileLink: '角色资料',
  constellationEffectToggle: '查看本性（命座）效果明细',
  passiveToggleHeading: '被动技能（节点 #5）',
  passiveActiveBadge: '已学习',
  passiveOffBadge: '未学习',
  passiveAffixCountFmt: '{n} 项被动词缀',
  passiveDisabledByPresetHint: '当前样例已整体关闭默认词缀（含被动、命座与动机词缀）',
  passiveCascadeOffFmt: '取消被动节点 #5 将同时取消依赖它的属性天赋节点（{nodes}），确认后可一次撤销。',
  talentNeedPassiveHint: '需先学习被动 #5',
  talentHeadingFmt: '属性天赋 {selected}/{total}',
  talentNotIncludedBadge: '未计入属性天赋',
  talentFillMaxBtn: '点满可解锁',
  talentClearBtn: '清空',
  talentToggleNodes: '逐项勾选节点 (6–17)',
  talentNoneHint: '当前未勾选属性天赋节点（旧存档与基准样例保留原值）',
  talentNeedLvFmt: '需 Lv.{lv}',
  talentNeedParentFmt: '需前置 #{id}',
  talentPassiveParentTag: '前置 #5(被动)',
  talentParentTagFmt: '前置 #{id}',
  talentCascadeUncheckFmt: '取消节点 #{node} 将同时取消受影响子节点（{nodes}），确认后可一次撤销。',
  talentCascadeLevelFmt: '降至 Lv.{lv} 将同时取消 {count} 个不满足门槛的属性天赋节点（{nodes}），确认后可一次撤销。',
  talentCascadeConfirmBtn: '确认并应用',
  talentCascadeCancelBtn: '取消',
  constellationPermHeading: '命座常驻属性',
  constellationPermLockedFmt: 'C{tier} {label}（未解锁）',
  constellationAffixCountFmt: '条件词缀 {active}/{total}',
  motiveLabel: '动机',
  motiveNone: '不装备动机',
  motiveLvLabel: '动机等级',
  motiveBreakLabel: '动机突破',
  motiveRefineLabel: '精炼',
  motiveCapNoteFmt: '本动机资料开放上限：突破 0–{maxBreak} · 精炼 1–{maxRefine}',
  motiveSameEffectHint: '提示：同名“洞若观火之谜”在当前版本的白值、副属性与各档词缀模拟效果完全一致。',
  motiveEffectActive: '精炼效果已启用',
  motiveEffectDisabled: '已被样例“关闭默认词缀”停用',
  motiveDetailsToggle: '资料详情',
  presetModsBadgeFmt: '活跃修正：{summary}',
  presetModsDetailToggle: '展开修正明细',
  presetModsClearOverridesBtn: '仅清除手填面板覆盖',
  presetModsClearExtraBtn: '移除样例额外修正',
  presetModsRetainedFmt: '清除手填后仍保留：{items}',
  presetModsDefaultAffixOff: '默认词缀关闭',
  customStatUnitResetHint: '已按新属性量纲重置数值',
  equipHeading: '完整配装（启示 + 4 槽行装 + 附魔）',
  equipAutoWearBtn: '一键推荐配装',
  equipClearBtn: '卸下装备',
  equipSuit4pcLabel: '4 件套行装（套装词缀）',
  equipSuitNone: '不穿戴行装套装',
  equipSuitActiveBadge: '4件套激活',
  equipSubLvLabel: '行装等级',
  equipSubRareLabel: '行装星级',
  equipSubRefineLabel: '行装精炼',
  equipMainLabel: '主槽启示（Slot 5）',
  equipMainNone: '不装备启示',
  equipMainRareLabel: '启示星级',
  equipMainRefineLabel: '词条精炼 (0~5)',
  equipMainStatsHeading: '启示主副词条与独立精炼',
  equipRefineAllMaxBtn: '一键全满 5',
  equipSubSlotsToggle: '逐槽位行装详情与混搭（槽 1–4）',
  equipEnchantsHeading: '附魔词条（最多 4 槽）',
  equipAddEnchantBtn: '+ 添加附魔',
  equipEnchantNone: '选择附魔',
  equipEnchantLvLabel: '阶',
  equipCustomStatsHeading: '自由副词条微调',
  equipAddStatBtn: '+ 添加词条',
  panelOverrideHeading: '手填面板快捷覆盖',
  panelOverrideActiveBadge: '手动覆盖中',
  panelOverrideReset: '恢复配装自动计算',
  panelComputedHint: '留空则沿用精确配装属性图计算值',
  panelOverrideScopeHint: '仅覆盖填写的最终面板值（攻击 / 生命 / 防御 / 普通暴击率 / 暴击伤害）；留空项继续按等级、属性天赋、命座常驻属性、动机与行装计算。',
  panelOverrideKeysFmt: '已覆盖：{keys}',
  attrAtk: '攻击力',
  attrMaxHp: '生命上限',
  attrDef: '防御力',
  attrCritRate: '暴击率 (%)',
  attrCritDmg: '暴击伤害 (%)',
  initialTagsLabel: '初始姿态标签',
  resourceRulesHeading: '开场资源与扣费模式',
  resourcePolicyLabel: '扣费模式',
  resourcePolicyStrict: '严格实战 / 训练场（默认开场 0）',
  resourcePolicySandbox: '自由演算（豁免绝技/奇袭扣费）',
  reactorModeLabel: '反应釜模式',
  reactorModePersonal: '常规个人釜（100 费）',
  reactorModeShared: '希尔伯特旅馆共享釜（50 费）',
  sharedReactorInitLabel: '开场共享釜能量',
  initialUltLiquidLabel: '开场绝技进度',
  initialReactorEnergyLabel: '开场个人釜',
  resourceFillFullBtn: '满槽',
  resourceZeroBtn: '清零',
  sharedReactorReadoutFmt: '共享釜 {val}/100（{tier} 档）',

  enemyHeading: '目标靶桩池与敌方招式',
  enemySelectLabel: '选择靶桩 / 敌人',
  enemyCustomDummyBadge: '自定义参数木桩',
  enemyStatModeLabel: '数值口径',
  enemyStatModeDummy: '固定木桩（默认 1,000,000 HP）',
  enemyStatModeGrowth: '按资料等级成长（无副本缩放）',
  enemyEffectiveHeading: '本次模拟生效敌方属性',
  enemySrcOverride: '手填',
  enemySrcGrowth: '资料成长',
  enemySrcDummy: '木桩默认',
  enemySrcShard: '资料默认',
  enemySrcFallback: '缺表估算',
  enemyFallbackNoteFmt: '该敌方原型缺少独立基础属性表，标有“缺表估算”的字段（{fields}）采用精英默认回退值，可通过上方输入框覆盖。',
  enemyRetainedOverridesFmt: '当前保留了 {count} 项手动覆盖：{items}',
  enemyClearOverridesBtn: '清空全部敌方覆盖',
  enemyBreakExploitStatusFmt: '防御损耗 {defLoss}% · 谐振速率 {accumRate}%（常规直伤推进，退出虚弱重置）',
  enemyScenarioLabel: '行为场景',
  enemyScenarioDefault: '默认模式',
  enemyScenarioSc1: '场景 sc1',
  enemyLevelLabel: '敌方等级',
  enemyDefLabel: '防御覆盖',
  enemyDefHint: '留空按基础防御与等级估算',
  enemyMaxHpLabel: '最大生命（木桩默认 1,000,000）',
  enemyLockOneHpLabel: '锁定 1 HP（不触发击杀）',
  enemyResLabel: '元素抗性 (小数)',
  enemyResHint: '留空按各元素读取默认抗性；填写则覆盖全部元素',
  enemyShardDefaultPlaceholder: '默认抗性',
  enemyResonanceResLabel: '谐振抗性 (小数)',
  enemyAbnThresholdLabel: '谐振满槽阈值',
  enemyMaxStunLabel: '韧性上限 (MaxStun)',
  enemyNormalDmgRedLabel: '未晕减伤 (小数)',
  enemyAtkLabel: '攻击覆盖',
  enemyAutoAttackLabel: '开启固定节拍自动出招',
  enemyScriptHeading: 'Boss / 敌招脚本插入器',
  enemyMoveSelectLabel: '选择招式',
  enemyAddMoveBtn: '插入招式',
  enemyMoveTimeLabel: '起手 (ms)',
  enemyBossMetaFmt: '常驻韧性 {ten} · 破韧上限 {stun} · 谐振阈值 {thr}',
  targetSlotsHeading: '多目标靶桩槽位（1–4 目标）',

  resonanceHeading: '多人混合谐振与 R05 溢出归属',
  resonanceOverflowLabel: '溢出与触发归属策略',
  resonanceOverflowTrigger: '触发者归属（默认）',
  resonanceOverflowTop: '最大贡献者归属',
  resonancePendingBadge: '待实机校准',
  resonancePendingHint: 'R05 溢出归属边界待实机录屏校准，默认按触发者归属，可切换为最大贡献者对照。',

  reactorHeading: '液银反应炉催化剂（可选插件）',
  reactorEnableToggle: '启用液银反应炉催化剂',
  reactorDisabledHint: '默认关闭；开启后可为每名上阵角色装配最多 3 枚催化剂并自动激活羁绊协同词缀。',
  reactorSlotLimitFmt: '已装配 {n}/{max} 枚',
  reactorSynergyActive: '羁绊激活',
  reactorAddCatalyst: '+ 添加催化剂',
  reactorNone: '选择催化剂…',

  dslHeading: '双向文本排轴 DSL',
  dslHint: '实时双向同步：修改下方文本立即重算并重绘时间轴，拖拽画布或编辑指令也会实时回写 DSL。',
  dslCopyBtn: '复制排轴文本',
  dslCopied: '已复制排轴 DSL 文本',
  dslFormatBtn: '规范格式化',
  dslStatusOk: '语法与引用校验通过（1:1 双向同步）',
  dslStatusErrFmt: '发现 {n} 处语法/语义诊断，请修正后生效',
  dslLinePrefix: '第 {line} 行',
  addTargetSlotBtn: '+ 新增目标槽',
  targetSlotPrimary: '主目标（槽 1）',
  targetSlotLabelFmt: '目标 {n}',
  targetSlotMaxHp: '最大生命',
  targetSlotDef: '防御覆盖',
  targetSlotRes: '元素抗性 (小数)',
  targetSlotStunned: '初始虚弱',

  timelineTitle: '双时钟多轨排轴视口',
  zoomOutBtn: '缩小',
  zoomInBtn: '放大',
  zoomFitBtn: '适应全长',
  nudgeMinus10: '-10 帧',
  nudgeMinus1: '-1 帧',
  nudgePlus1: '+1 帧',
  nudgePlus10: '+10 帧',
  keyboardHint: '选中指令后可用 ←/→ 微调 ±1 帧（Shift ±10 帧），滚轮缩放，拖动画布平移',
  legendCast: '动作执行',
  legendCancel: '取消窗口',
  legendHit: '命中帧',
  legendReject: '输入拒绝',
  legendCoaxial: '合轴窗口/后台续播',
  legendSummon: '召唤物 / 陷阱周期',
  legendResonance: '谐振爆发节点',
  legendEnemyWarn: '敌方黄光预警',
  legendDamageCurve: '累计伤害曲线',
  legendShieldCurve: '团队护盾曲线',
  legendEnergyCurve: '队伍能量',
  legendStunCurve: '晕眩积累',
  legendPersonalShield: '个人护盾',
  legendHitStop: '顿帧窗',
  laneSummons: '召唤物 / 陷阱',
  laneEnemy: '敌方招式',
  laneBuffs: '状态持续轨',
  laneBuffsSub: '战斗时钟 · 状态持续',
  laneTelemetry: '伤害 / 护盾曲线',
  laneTelemetrySub: '实时数值曲线',
  canvasIndepScaleTag: '各曲线独立比例',
  canvasSelectedBarEmpty: '点击画布中任意动作条，可在此查看完整名称、起止时刻与取消窗口',
  canvasSelectedBarFmt: '{actor} · {skill} · {start}–{end}ms · {cancel}',
  canvasCancelWindowFmt: '取消窗 {windows}',
  canvasNoCancelWindow: '无取消窗口',
  canvasFullReadoutBtn: '当前帧完整读数',

  commandsHeading: '排轴指令编辑',
  addCommandBtn: '+ 添加指令',
  addSwitchBtn: '+ 添加切人',
  cmdCharacterLabel: '角色',
  cmdSkillLabel: '招式',
  cmdTargetSlotLabel: '主目标槽',
  cmdTargetPolicyLabel: '目标覆盖策略',
  policySingle: '单体 (single)',
  policyAoeAll: '全目标群体 (aoe_all)',
  policyCleaveN: '顺劈 N 目标 (cleave_n)',
  cmdCleaveCountLabel: '顺劈数',
  cmdAnchorModeLabel: '锚点类型',
  cmdAnchorRelative: '前序动作局部帧（随顿帧平移）',
  cmdAnchorWorld: '绝对世界时间 (ms)',
  cmdParentLabel: '前序指令',
  cmdLocalFrameLabel: '局部帧 (F)',
  cmdWorldMsLabel: '世界时间 (ms)',
  cmdContactLabel: '接触策略',
  contactFirstValid: '首有效帧命中',
  contactExplicit: '指定帧命中',
  contactSummonOnly: '仅召唤物命中',
  contactWhiff: '全空挥（含召唤及协击）',
  cmdContactFrameLabel: '命中帧 (F)',
  cmdCritHitsLabel: '逐击暴击（1 暴击 / 0 不暴 / - 继承）',
  cmdHoldReleaseLabel: '蓄力松开时刻（局部 ms，留空持续蓄力）',
  cmdAdvancedHeading: '逐击暴击 / 蓄力 / 命中帧',
  cmdFilterAllChars: '全部角色',
  cmdMoveUpBtn: '上移',
  cmdMoveDownBtn: '下移',
  cmdDeleteBtn: '删除',
  cmdDuplicateBtn: '复制',
  cmdStatusAccepted: '已受理',
  cmdStatusRejected: '已拒绝',
  cmdStatusSkipped: '前序未过跳过',
  cmdStatusUnreached: '超出时长未触发',
  switchHeading: '切人与合轴节点',
  switchTimeLabel: '切人时刻 (ms)',
  switchToLabel: '切至角色',

  kpiPopupDamage: '总跳字伤害',
  kpiPopupDamageSingleSeed: '总跳字伤害（当前种子单次）',
  kpiMcMeanInlineFmt: 'MC 均值 {mean}',
  kpiActualHpLoss: '敌方实际扣血',
  kpiDps: '窗口 DPS',
  kpiEffectiveDps: '有效活动 DPS',
  kpiHealSummary: '有效治疗 / 过量',
  kpiHitsCrit: '命中 / 暴击',
  kpiHitStopLost: '顿帧偏移 / 次数',
  kpiTeamShield: '剩余团队护盾',
  kpiResonanceProcs: '谐振触发 / 伤害',
  kpiEnemyPoise: '敌方削韧 / 虚弱',
  kpiComputeTime: '计算耗时',
  kpiFingerprint: '轨迹指纹',
  energyLiquidHeading: '角色能量 / 绝技准备进度',
  warningsHeading: '模拟限制与提示',
  guardAbortedTitle: '模拟已达到安全步数上限',
  mcFirstBreakFmt: '首破 P5 / 中位 / P95 (ms)：{p5} / {med} / {p95} · 未破 {unbroken}%',
  panelStatsMoreHeading: '进阶乘区与战斗面板',
  mcHeading: '1,000 次蒙特卡洛分布（SplitMix64）',
  mcHeadingFmt: '{n} 次蒙特卡洛分布（SplitMix64 · {workers} 线程）',
  mcPrecisionLabel: 'MC 采样次数',
  mcPrecision1000: '1,000 次（标准）',
  mcPrecision5000: '5,000 次（高精度）',
  mcRunningFmt: '正在并行运行蒙特卡洛（{done}/{total} · {workers} 线程）…',
  mcCancelBtn: '取消',
  mcCancelledToast: '已取消蒙特卡洛采样',
  mcPoolBadgeFmt: '并行池 {workers}W',
  mcPoolFallbackBadge: '单线程 1W',
  mcP5: '第 5 百分位 (P5)',
  mcMedian: '中位数',
  mcMean: '均值',
  mcP95: '第 95 百分位 (P95)',
  mcQuantileNoteFmt: 'P5–P95 覆盖中间约 90% 样本（非极值）· 本批最小 {min} / 最大 {max}',
  mcElapsedFmt: '{n} 次 · 耗时 {ms} ms',
  abHeading: 'A/B 首个分歧点对比',
  abIdentical: '两组运行轨迹完全一致（时序与数值均无差异）',
  abFirstDivFmt: '首个分歧位于事件 #{idx}：{reason}',
  abFirstDivSummaryFmt: '时序事件一致，汇总读数存在差异：{reason}',
  abCmdIdOnlyNoteFmt: '注：事件 #{idx} 仅自动生成的指令标识不同，战斗动作与结算在此处一致。',
  abCombatIdenticalNote: '其余实际战斗事件与结算完全一致（仅指令标识变化）。',
  abFirstCombatDivFmt: '首个实际战斗分歧位于事件 #{idx}：{reason}',
  abJumpToEventFmt: '定位事件 #{idx}',
  abFingerprintNote: '注：短指纹仅反映事件时序，具体数值与暴击差异以账单对比为准。',
  abDeltaDmg: '总跳字差',
  abDeltaDps: 'DPS 差',
  abDeltaHitStops: '顿帧次数差',
  panelTabLedger: '逐击与事件流水',
  panelTabBuffs: 'Buff 三口径覆盖',
  panelTabResonance: '多人谐振账本',
  panelTabSurvival: '队伍承伤与防御',
  panelTabDiff: 'A/B 分歧视图',
  panelTabOptimizer: '自动排轴',

  optCompactBtn: '一键紧缩帧',
  optCompactRunning: '紧缩中…',
  optCompactNeedMoreCmds: '至少需要 2 条排轴指令才可紧缩取消帧',
  optCompactDoneToast: '已紧缩 {frames} 帧（收尾提前 {ms} ms），可预览对照或应用到主轴',
  optCompactPreservedToast: '全部步骤已达最早无降伤窗口（护栏已保留 Buff 对齐帧）',
  optCompactNoChangeToast: '当前排轴指令已处于最早合法取消帧',
  optCompactBannerTitle: '取消帧紧缩结果',
  optCompactModePreserve: '伤害不回退护栏（默认）',
  optCompactModeShortest: '纯最短耗时模式',
  optCompactIdleSwitches: '联动前移空闲切人点',
  optCompactSummaryFmt: '省去 {frames} 帧 · 收尾提前 {ms} ms · 总跳字 {dmgDelta} · DPS {dpsDelta} · 耗时 {elapsed} ms',
  optCompactGuardBadgeFmt: '护栏保留 {n} 步',
  optCompactSwitchBadgeFmt: '前移切人 {n} 次',
  optStepColCmd: '指令',
  optStepColChange: '锚点变化',
  optStepColSaved: '省帧',
  optStepColStatus: '诊断',
  optStepReasonCompacted: '已紧缩',
  optStepReasonOptimal: '已最优',
  optStepReasonBuffGuard: '护栏保留（Buff 窗口）',
  optStepReasonSwitchLock: '受切人因果锁约束',
  optHeadingPhase1: 'Phase 1 · 一键取消帧紧缩',
  optHeadingPhase2: 'Phase 2 · Beam Search 自动搜轴',
  optStartModeLabel: '搜索起点',
  optStartSelected: '从选中指令后续尾',
  optStartBlank: '从空白排轴重新搜索',
  optAnchorInfoSelectedFmt: '续尾起点：{cmd}（保留前序人工排轴）',
  optAnchorInfoEndFmt: '续尾起点：当前排轴末尾（已有 {n} 条指令）',
  optAnchorInfoBlank: '从 0 ms 空白排轴开始生成全新连招',
  optDepthLabel: '搜索步数 (3–8)',
  optBeamWidthLabel: '束宽 (Top-K)',
  optObjectiveLabel: '优化目标',
  optObjDamage: '总跳字伤害（期望暴击）',
  optObjDps: '有效 DPS（按实际耗时）',
  optObjPoise: '破韧效率（削韧 / 破韧提前）',
  optAllowSwitchLabel: '允许切人协同（自动合法插入切人）',
  optAllowSwitchNeedTwo: '至少上阵 2 名角色后才可开启切人协同',
  optSkillPoolSummaryFmt: '候选技能池（已勾选 {selected}/{total}）',
  optSkillSelectCore: '仅选核心技能',
  optSkillSelectAll: '全选',
  optStartSearchBtn: '开始自动搜轴',
  optStopBtn: '停止',
  optProgressFmt: '第 {ply}/{totalPlies} 步 · 当前层 {done}/{total} · 累计评估 {evals} 次（{workers}W）',
  optResultMetaFmt: '完成 {plies}/{totalPlies} 步 · 评估 {evals} 次 · 耗时 {ms} ms · 期望暴击近似，触发链需 MC 复核',
  optCancelledBadge: '已提前中止（保留当前最优）',
  optBudgetBadge: '达到评估预算上限',
  optCancelledToast: '已中止自动搜轴，保留当前最优候选',
  optAppliedToast: '已将候选排轴写入主轴（支持单步撤销）',
  optPreviewLabel: '自动排轴候选预览',
  optPreviewBannerFmt: '正在 A/B 预对照「{label}」（主轴未修改）',
  optTopPreviewBannerFmt: '当前预览 B「{label}」（未写入主轴），分享与导出仍为主轴 A',
  optPreviewExitBtn: '退出预览',
  optScorePolicyTag: '按期望暴击评分',
  optScorePolicyMismatchFmt: '注：候选数字按期望暴击评分；当前主轴为「{mode}」，预览或应用后将按当前暴击策略重新结算。',
  optBtnPreviewAb: 'A/B 预对照',
  optBtnApply: '应用到主轴',
  optBtnDismiss: '关闭',
  optCandRankFmt: '候选 #{rank}',
  optCandSwitchesFmt: '{n} 次切人',
  optCandEffDps: '有效 DPS',
  optCandFinishMs: '有效耗时',
  optCandPoise: '削韧 / 破韧',
  optMcVerifyHeading: 'Top-3 后置多核蒙特卡洛复核',
  optMcVerifyBtn: '复核 Top-3（MC）',
  optMcVerify200: '200 次快检',
  optMcVerify1000: '1,000 次标准',
  optMcVerifyRunningFmt: '正在复核候选 #{idx}/{topN}（{done}/{total} · {workers}W）…',
  optMcBadgeFmt: 'MC #{rank} · 均值 {mean} · P5–P95: {p5}–{p95}',
  optMcRankShiftBadge: '暴击收益排位变化',
  optEmptyCandidates: '点击「开始自动搜轴」，系统将在多核 Worker 池上以确定性期望暴击口径搜索高收益排轴。',
  resColProc: '轮次 / 时刻',
  resColElement: '元素 / 归属策略',
  resColOwner: '归属 / 触发者',
  resColShares: '贡献占比与加权攻方属性',
  resColDevour: '吞噬 / 结转',
  resColDamage: '段数 / 暴击 / 总跳字',
  resColDetailBtn: '详情',
  resExpandBtnFmt: '展开第 {id} 轮谐振详情',
  resCollapseBtnFmt: '收起第 {id} 轮谐振详情',
  resExpandLabel: '展开',
  resCollapseLabel: '收起',
  resEmpty: '当前排轴内尚未打满任何元素谐振槽',
  resSummaryFmt: '{procs} 轮触发 · {strikes} 段伤害 · {crits} 次谐振暴击 · 总跳字 {dmg}',
  resTriggerLabel: '触发',
  resBlendedHeading: '本轮谐振加权攻方快照',
  resElemFire: '燃烧',
  resElemIce: '凝结',
  resElemThunder: '电激',
  resElemGravity: '重力',
  resElemRadiation: '辐射',
  resElemSilver: '纯化',
  resElemBlackIron: '腐化',
  filterAll: '全部',
  filterHits: '伤害命中',
  filterRejects: '拒绝拦截',
  filterBuffs: 'Buff/词缀',
  filterEnemy: '敌招/防御',
  colSeq: '#',
  colTime: '世界 / 战斗 ms',
  colFrame: '全局 / 局部帧',
  colActor: '单位',
  colEvent: '事件类型',
  colResult: '结果 / 跳字',
  buffColTarget: '目标',
  buffColId: '状态编号',
  buffColEffect: '效果摘要',
  buffColTimeCov: '时间覆盖率',
  buffColHitCov: '命中覆盖率',
  buffColDmgCov: '伤害覆盖率',
  buffColDots: 'DoT 跳数',
  buffEffectPending: '用途待核对',
  buffCanvasPendingShort: '待核对',
  buffEmpty: '当前排轴内无 Buff 记录',
  survivalColActor: '角色',
  survivalColHp: '当前 / 上限 HP',
  survivalColDmgIn: '原始受击',
  survivalColShieldAbs: '护盾吸收',
  survivalColReactions: '招架 / 极闪 / 格挡',
  enemyCounterFmt: '反击槽 {cur} / {max}（满槽标记：{full}）',
  enemyWeakActive: '虚弱破韧中',
  weakBaseLabel: '默认虚弱时长',
  weakCapLabel: '晕眩最大延长时间',
  weakUsedLabel: '本次已延长',
  enemyWeakInactive: '常态韧性',

  detailTitle: '单事件详查与乘区拆解',
  detailEmpty: '点击下方任意事件或伤害记录，查看完整乘区拆解与邻近上下文。',
  detailLoading: '正在加载事件详情…',
  detailRoute: '结算通道',
  detailSourceAttr: '基础属性原值',
  detailSkillMult: '招式倍率 + 固定值（第一层）',
  detailDefMult: '防御乘区',
  detailResMult: '元素抗性区',
  detailResResMult: '谐振抗性区（折半）',
  detailDmgBonus: '伤害加成区（第二层）',
  detailDeepen: '伤害加深区（第三层）',
  detailCritMult: '暴击 / 破势区',
  detailStateMult: '状态与防御损耗区',
  detailShieldFlow: '扣盾前 → 扣盾后余量',
  detailFinalDmg: '最终伤害区（第四层）',
  detailPartBlock: '部位 / 格挡 / 破部位',
  detailRawVsPopup: '精确原伤 → 显示跳字',
  detailShieldVsHp: '护盾吸收 / 实际扣血',
  detailHealOutBonus: '施治方治疗加成',
  detailHealInBonus: '受治方受治疗加成',
  detailHealTotal: '总治疗量',
  detailHealSplit: '有效治疗 / 过量治疗',
  detailReasonCode: '门控/事件原因码',
  detailNeighbors: '邻近事件上下文',
  detailTechDetails: '资料详情（稳定编号）',
  detailJumpToCommand: '定位对应指令',
  detailJumpToLegalFrameFmt: '跳转至 F{frame}',
  targetOverviewHeading: '按目标伤害与状态总览',
  targetPrimaryTag: '主目标（削韧主体）',
  targetHitsDmgFmt: '{hits} 击 · 跳字 {dmg}',
  targetBreakLossFmt: '防御损耗 {loss}%',
  detailClose: '收起',

  reasons: {
    OK: '受理通过',
    GATE_CANCEL_DENIED: '当前帧处于取消禁令窗（未到达合法取消帧）',
    GATE_INOPERABLE: '当前帧处于不可操作硬直窗',
    GATE_GROUP_LOCKED: '目标技能分组当前被锁定',
    GATE_SPACE_MISMATCH: '角色当前空间姿态不满足施放条件',
    GATE_MISSING_NEED_TAG: '缺少前置状态标签（NeedTag）',
    GATE_PRESKILL_MISMATCH: '不满足前序连段招式要求',
    GATE_PROTECT_WINDOW: '处于前序施放保护窗内',
    GATE_INSUFFICIENT_RESOURCE: '团队资源不足（正消耗需严格大于阈值）',
    GATE_COOLDOWN_NOT_READY: '技能冷却尚未就绪',
    GATE_COOLDOWN_ACTIVE: '技能冷却中，尚未就绪',
    SWITCH_BLOCKED_UNSWITCHABLE: '处于禁切人窗口（unSwitchable）',
    SWITCH_COOLDOWN_ACTIVE: '全队切人冷却中（普通切人共享 400 ms）',
    GATE_ULTIMATE_LIQUID_INSUFFICIENT: '绝技准备进度不足，无法施放绝技',
    GATE_REACTOR_ENERGY_INSUFFICIENT: '反应釜能量不足，无法施放奇袭技',
    GATE_DERIVED_STATE_REQUIRED: '需处于对应变身/派生状态后方可施放',
    GATE_OFF_FIELD_NOT_FRONT: '目标角色当前位于后台（非前台角色），未切人前无法新开招式',
    PARENT_COMMAND_FAILED: '前序相对锚点指令未通过，后续连段跳过',
    UNREACHED_WITHIN_DURATION: '在模拟总时长内未到达触发条件',
  },
};

const EN_STRINGS: CombatSimStrings = {
  pageTitle: 'Combat Rotation Simulator',
  pageSubtitle: 'Dual-Clock Engine-Faithful · All 21 Chars, 12 Enemies (8 Boss / 3 Elite / 1 Normal) + Custom Dummy, Multiplayer Resonance, Bidirectional DSL & Multi-Core Auto-Optimizer',
  pilotBadge: 'Pilot · Static Config & Engine Logic Model',
  staticNotice: 'Results reflect 1.0.0.46 static tables and engine dual-clock rules; live frame-delta calibration will be published in the next milestone.',
  staticNoticeToggleShow: 'Static model note',
  staticNoticeToggleHide: 'Hide note',
  mobileQuickJumpTimeline: 'Timeline',
  mobileQuickOpenConfig: 'Setup',
  mobileQuickCloseConfig: 'Back to Timeline',
  mobileQuickStatsFmt: '{ok} OK · {rej} Rej',
  loadingPack: 'Loading and verifying combat data shards…',
  loadErrorPrefix: 'Failed to load combat pack: ',
  retryBtn: 'Retry',

  presetLabel: 'Preset',
  clockModeLabel: 'Clock Mode',
  clockEngineTick: 'Engine Tick (engine_tick)',
  clockIdeal60: 'Ideal 60 Hz Reference',
  fpsLabel: 'FPS',
  rngModeLabel: 'RNG Mode',
  rngNonCrit: 'Deterministic (Non-Crit)',
  rngExpected: 'Expected Crit (no procs)',
  rngForceCrit: 'Deterministic (Force Crit)',
  rngSingleSeed: 'Single Seed (SplitMix64)',
  rngMonteCarlo: 'Monte Carlo',
  r02SpeedToggle: 'R02 Attack Speed Clock (Exp.)',
  r02ExtraSpeedLabel: 'R02 Extra Attack Speed (%)',
  startingRoundsLabel: 'Starting Rounds',
  seedLabel: 'Seed',
  durationLabel: 'Duration (ms)',
  abCompareBtn: 'A/B Compare',
  abCompareActive: 'Comparing',
  abCompareOff: 'Off',
  abVsIdeal60: 'vs Ideal 60 Hz',
  abPinBaseline: 'Pin Current as Baseline A',
  undoBtn: 'Undo',
  redoBtn: 'Redo',
  shareBtn: 'Copy Share Link',
  shareCopied: 'Share link copied to clipboard',
  shareTooLarge: 'Scenario exceeds short-link limit; please export JSON instead',
  exportJsonBtn: 'Export JSON',
  importJsonBtn: 'Import JSON',
  importInvalid: 'Invalid JSON syntax or payload exceeds safety limit',
  packMismatchTitle: 'Combat Pack Version Updated',
  packMismatchBody: 'This shared scenario targets an older combat pack. You can upgrade it to the current pack and recalculate.',
  packMismatchConfirm: 'Recalculate with Current Pack',
  packMismatchDismiss: 'Dismiss',
  draftRestoredToast: 'Restored last local draft from browser storage',
  staleDraftTitle: 'Older or Unrecognized Local Draft Protected',
  staleDraftBodyFmt: 'Your saved local draft targets pack {hash}. The default rotation is loaded temporarily while your original draft remains untouched. You can keep it protected, export it, or upgrade it to the current pack.',
  staleDraftCorruptBody: 'Your saved local draft failed schema validation. The default rotation is loaded temporarily while your original draft remains untouched. You can export the raw draft or keep it protected.',
  staleDraftKeepBtn: 'Keep Draft Protected',
  staleDraftExportBtn: 'Export Raw Draft JSON',
  staleDraftUpgradeBtn: 'Upgrade to Current Pack',
  staleDraftProtectedBadge: 'Old draft protected (edits will not overwrite)',
  staleDraftKeptToast: 'Original draft kept protected; edits will not overwrite stored draft',
  staleDraftUpgradeFailedFmt: 'Draft upgrade validation failed; original draft kept unchanged: {detail}',
  shareDraftProtectTitle: 'Shared Link Opened Temporarily (Local Draft Protected)',
  shareDraftConflictBody: 'Another local draft is already stored in this browser. This shared rotation is open temporarily; edits, undo, and imports will not overwrite your saved draft until you explicitly choose.',
  shareDraftStaleBodyFmt: 'Showing the shared link temporarily while protecting your saved draft from older pack {hash} read-only. Edits, undo, and imports will not overwrite it.',
  shareDraftCorruptBody: 'Showing the shared link temporarily while protecting your stored unparseable draft read-only. Edits, undo, and imports will not overwrite it.',
  shareDraftRestoreBtn: 'Restore Local Draft',
  shareDraftOverwriteBtn: 'Save Current Over Draft',
  shareDraftProtectedBadge: 'Local draft protected read-only (temporary share view)',
  shareDraftOverwrittenToast: 'Saved current rotation over local draft; auto-save resumed',
  staleDraftManageBtn: 'Draft Options',
  importValidationFailedFmt: 'Import validation failed; current rotation and draft unchanged: {detail}',
  invalidScenarioTitle: 'Scenario Validation Failed — Stats & Optimizer Disabled',
  invalidScenarioHint: 'Fix the flagged fields below; invalid scenarios are never reported as valid zero-damage runs.',
  invalidScenarioStatsDisabled: 'Analytics are disabled while the current scenario is invalid.',
  invalidScenarioOptDisabled: 'Fix scenario validation errors before running compaction or beam search.',
  staleValidResultBannerFmt: 'Retained last valid result (rev v{validRev} · current draft v{curRev} invalid)',
  optPartialBadgeFmt: 'Partial legal solution ({plies}/{totalPlies} plies: {reason})',
  presetCustomLabel: 'Custom / Shared Rotation',
  presetModifiedBadge: 'Modified',
  presetModifiedLabelFmt: '{name} (Modified)',
  exportRawBackupBtn: 'Export Raw Backup',
  shareSanitizedHint: 'Public share links and exported JSON include only whitelisted simulation fields and strip unrelated notes or URL query parameters.',
  shareUserLabelsFmt: 'Custom labels included in share: {labels}',

  configDrawerTitle: 'Team & Target Setup',
  configCollapse: 'Hide Setup',
  configExpand: 'Show Setup',
  tabRoster: 'Roster',
  tabEnemy: 'Enemy',
  tabCommands: 'Rotation',
  tabDsl: 'DSL',
  rosterHeading: 'Whitelisted Roster',
  addCharacterBtn: 'Add to Party',
  addCharacterPlaceholder: 'Select character to add…',
  removeCharacterBtn: 'Remove',
  experimentalToggle: 'Show experimental characters',
  experimentalWarning: 'Only whitelisted characters include full dedicated combat customizers; experimental units omit custom mechanics.',
  fidelityImplemented: 'Customizer Verified',
  fidelityDataOnly: 'Table-Only Verified',
  fidelityStubbed: 'Customizer Pending',
  fidelityUnsupported: 'Unsupported',
  levelLabel: 'Level',
  breakLabel: 'Ascension',
  constellationLabel: 'Constellation',
  skillLvBasic: 'Basic',
  skillLvSkill: 'Skill',
  skillLvUlt: 'Ultimate',
  skillLvChain: 'Chain',
  skillReachableCapFmt: 'Reachable at current Asc.: Lv.{cap}',
  skillOvercapBadge: 'Overcap Trial',
  skillClampCapBtn: 'Clamp to Asc.',
  skillEpiphanyBonusFmt: 'Epiphany +{n}',
  skillBonusSourceFmt: 'Skill bonus from: {sources}',
  charWikiProfileLink: 'Profile',
  constellationEffectToggle: 'Persona (Constellation) Effects',
  passiveToggleHeading: 'Passive Skill (Node #5)',
  passiveActiveBadge: 'Learned',
  passiveOffBadge: 'Unlearned',
  passiveAffixCountFmt: '{n} passive affix(es)',
  passiveDisabledByPresetHint: 'Default affixes (passive, persona & motive) are globally disabled by this preset',
  passiveCascadeOffFmt: 'Disabling Passive #5 will also clear dependent attribute talent node(s) ({nodes}); reversible in one Undo.',
  talentNeedPassiveHint: 'Requires Passive #5',
  talentHeadingFmt: 'Attribute Talents {selected}/{total}',
  talentNotIncludedBadge: 'Talents excluded',
  talentFillMaxBtn: 'Max Unlockable',
  talentClearBtn: 'Clear',
  talentToggleNodes: 'Toggle Nodes (6–17)',
  talentNoneHint: 'No attribute talent nodes selected (preserves legacy & baseline values)',
  talentNeedLvFmt: 'Requires Lv.{lv}',
  talentNeedParentFmt: 'Requires #{id}',
  talentPassiveParentTag: 'Req #5 (Passive)',
  talentParentTagFmt: 'Req #{id}',
  talentCascadeUncheckFmt: 'Unchecking node #{node} will also clear dependent node(s) ({nodes}); reversible in one Undo.',
  talentCascadeLevelFmt: 'Lowering level to Lv.{lv} will also clear {count} locked talent node(s) ({nodes}); reversible in one Undo.',
  talentCascadeConfirmBtn: 'Confirm',
  talentCascadeCancelBtn: 'Cancel',
  constellationPermHeading: 'Constellation Static Stats',
  constellationPermLockedFmt: 'C{tier} {label} (Locked)',
  constellationAffixCountFmt: 'Conditional Affixes {active}/{total}',
  motiveLabel: 'Motive',
  motiveNone: 'No Motive Equipped',
  motiveLvLabel: 'Motive Lv',
  motiveBreakLabel: 'Motive Asc.',
  motiveRefineLabel: 'Refine',
  motiveCapNoteFmt: 'Allowed by data: Asc. 0–{maxBreak} · Refine 1–{maxRefine}',
  motiveSameEffectHint: 'Note: both identically named variants share identical stats and refine affixes in this build.',
  motiveEffectActive: 'Refine effect active',
  motiveEffectDisabled: 'Disabled by "Default Affixes Off"',
  motiveDetailsToggle: 'Data Details',
  presetModsBadgeFmt: 'Active mods: {summary}',
  presetModsDetailToggle: 'Inspect Modifiers',
  presetModsClearOverridesBtn: 'Clear Manual Overrides Only',
  presetModsClearExtraBtn: 'Remove Preset Extras',
  presetModsRetainedFmt: 'Still active after clearing overrides: {items}',
  presetModsDefaultAffixOff: 'Default Affixes Off',
  customStatUnitResetHint: 'Value reset for new stat unit',
  equipHeading: 'Equipment Builder (Epiphany + 4 Implements + Enchants)',
  equipAutoWearBtn: 'Auto-Wear BiS',
  equipClearBtn: 'Unequip',
  equipSuit4pcLabel: '4-Piece Implement Suit',
  equipSuitNone: 'No Suit Equipped',
  equipSuitActiveBadge: '4pc Active',
  equipSubLvLabel: 'Impl. Lv',
  equipSubRareLabel: 'Rarity',
  equipSubRefineLabel: 'Refine',
  equipMainLabel: 'Slot 5 Epiphany',
  equipMainNone: 'No Epiphany Equipped',
  equipMainRareLabel: 'Rarity',
  equipMainRefineLabel: 'Sub Refine (0-5)',
  equipMainStatsHeading: 'Epiphany Main & Independent Sub Refines',
  equipRefineAllMaxBtn: 'Max All 5',
  equipSubSlotsToggle: 'Per-Slot Implements & Mix-Match (Slots 1–4)',
  equipEnchantsHeading: 'Enchants (up to 4)',
  equipAddEnchantBtn: '+ Add Enchant',
  equipEnchantNone: 'Select Enchant',
  equipEnchantLvLabel: 'Lv',
  equipCustomStatsHeading: 'Custom Sub-Stats',
  equipAddStatBtn: '+ Add Stat',
  panelOverrideHeading: 'Manual Panel Override',
  panelOverrideActiveBadge: 'Override Active',
  panelOverrideReset: 'Reset to Calculated Build',
  panelComputedHint: 'Leave blank to use exact fixed-point build stats',
  panelOverrideScopeHint: 'Replaces only filled final panel stats (ATK / HP / DEF / Normal CRIT Rate / CRIT DMG); blank fields still use level, talent nodes, persona stats, motive & gear.',
  panelOverrideKeysFmt: 'Overriding: {keys}',
  attrAtk: 'ATK',
  attrMaxHp: 'Max HP',
  attrDef: 'DEF',
  attrCritRate: 'Crit Rate (%)',
  attrCritDmg: 'Crit DMG (%)',
  initialTagsLabel: 'Initial State Tags',
  resourceRulesHeading: 'Starting Resources & Cost Rules',
  resourcePolicyLabel: 'Cost Policy',
  resourcePolicyStrict: 'Strict / Training Ground (Start 0)',
  resourcePolicySandbox: 'Free Sandbox (Waive Ult/Chain Cost)',
  reactorModeLabel: 'Reactor Mode',
  reactorModePersonal: 'Personal Reactor (100 cost)',
  reactorModeShared: 'Hilbert Hotel Shared (50 cost)',
  sharedReactorInitLabel: 'Start Shared Reactor',
  initialUltLiquidLabel: 'Start Ult Charge',
  initialReactorEnergyLabel: 'Start Personal Reactor',
  resourceFillFullBtn: 'Full',
  resourceZeroBtn: 'Zero',
  sharedReactorReadoutFmt: 'Shared Reactor {val}/100 (Tier {tier})',

  enemyHeading: 'Boss Target Pool & Enemy Script',
  enemySelectLabel: 'Target Enemy / Dummy',
  enemyCustomDummyBadge: 'Custom Dummy',
  enemyStatModeLabel: 'Stat Mode',
  enemyStatModeDummy: 'Fixed Dummy (1,000,000 HP)',
  enemyStatModeGrowth: 'Data Level Growth (Unscaled)',
  enemyEffectiveHeading: 'Effective Enemy Stats (This Run)',
  enemySrcOverride: 'Manual',
  enemySrcGrowth: 'Level Growth',
  enemySrcDummy: 'Dummy Default',
  enemySrcShard: 'Data Default',
  enemySrcFallback: 'Fallback Est.',
  enemyFallbackNoteFmt: 'This enemy archetype lacks a prototype base stat table; fields marked Fallback Est. ({fields}) use Elite fallback estimates and can be overridden above.',
  enemyRetainedOverridesFmt: '{count} manual override(s) retained: {items}',
  enemyClearOverridesBtn: 'Clear All Enemy Overrides',
  enemyBreakExploitStatusFmt: 'Break DEF Loss {defLoss}% · Resonance Rate {accumRate}% (advances on Normal hits, resets on Weak Exit)',
  enemyScenarioLabel: 'Scenario Profile',
  enemyScenarioDefault: 'Default',
  enemyScenarioSc1: 'Scenario sc1',
  enemyLevelLabel: 'Enemy Lv',
  enemyDefLabel: 'DEF Override',
  enemyDefHint: 'Blank estimates from base DEF & level',
  enemyMaxHpLabel: 'Max HP (Dummy default 1,000,000)',
  enemyLockOneHpLabel: 'Lock at 1 HP (No Kill)',
  enemyResLabel: 'Elem RES (ratio)',
  enemyResHint: 'Blank uses per-element defaults; a number overrides all',
  enemyShardDefaultPlaceholder: 'Default RES',
  enemyResonanceResLabel: 'Resonance RES (ratio)',
  enemyAbnThresholdLabel: 'Resonance Threshold',
  enemyMaxStunLabel: 'Max Stun',
  enemyNormalDmgRedLabel: 'Unstunned DR (ratio)',
  enemyAtkLabel: 'ATK Override',
  enemyAutoAttackLabel: 'Enable fixed-interval auto attacks',
  enemyScriptHeading: 'Boss / Enemy Move Inserter',
  enemyMoveSelectLabel: 'Move',
  enemyAddMoveBtn: 'Insert Move',
  enemyMoveTimeLabel: 'Start (ms)',
  enemyBossMetaFmt: 'Tenacity {ten} · MaxStun {stun} · Res. Thr {thr}',
  targetSlotsHeading: 'Multi-Target Slots (1–4 Targets)',

  resonanceHeading: 'Multiplayer Resonance & R05 Overflow',
  resonanceOverflowLabel: 'Overflow & Proc Attribution',
  resonanceOverflowTrigger: 'Trigger Owner (Default)',
  resonanceOverflowTop: 'Top Contributor',
  resonancePendingBadge: 'Pending Calibration',
  resonancePendingHint: 'R05 overflow attribution is pending live calibration; switch between trigger owner and top contributor for comparison.',

  reactorHeading: 'Liquid Silver Reactor Catalysts (Optional)',
  reactorEnableToggle: 'Enable Reactor Catalysts',
  reactorDisabledHint: 'Disabled by default; enable to equip up to 3 catalysts per character with live synergy affixes.',
  reactorSlotLimitFmt: '{n}/{max} equipped',
  reactorSynergyActive: 'Synergy Active',
  reactorAddCatalyst: '+ Add Catalyst',
  reactorNone: 'Select catalyst…',

  dslHeading: 'Bidirectional Text Rotation DSL',
  dslHint: 'Live 1:1 sync: editing text immediately updates the timeline, and dragging canvas bars updates the DSL.',
  dslCopyBtn: 'Copy DSL',
  dslCopied: 'Rotation DSL copied to clipboard',
  dslFormatBtn: 'Format',
  dslStatusOk: 'Syntax & semantic checks passed (1:1 synced)',
  dslStatusErrFmt: '{n} syntax/semantic issue(s) — fix to apply',
  dslLinePrefix: 'Line {line}',
  addTargetSlotBtn: '+ Add Target Slot',
  targetSlotPrimary: 'Primary (Slot 1)',
  targetSlotLabelFmt: 'Target {n}',
  targetSlotMaxHp: 'Max HP',
  targetSlotDef: 'DEF',
  targetSlotRes: 'Elem RES (ratio)',
  targetSlotStunned: 'Stunned',

  timelineTitle: 'Dual-Clock Multi-Track Timeline',
  zoomOutBtn: 'Zoom Out',
  zoomInBtn: 'Zoom In',
  zoomFitBtn: 'Fit',
  nudgeMinus10: '-10f',
  nudgeMinus1: '-1f',
  nudgePlus1: '+1f',
  nudgePlus10: '+10f',
  keyboardHint: 'Select a bar and press ←/→ for ±1 frame (Shift ±10f); scroll to zoom, drag background to pan',
  legendCast: 'Action Cast',
  legendCancel: 'Cancel Window',
  legendHit: 'Hit Frame',
  legendReject: 'Rejected Input',
  legendCoaxial: 'Coaxial / Off-Field',
  legendSummon: 'Summon / Trap Tick',
  legendResonance: 'Resonance Proc',
  legendEnemyWarn: 'Enemy Yellow Warning',
  legendDamageCurve: 'Cum. Damage',
  legendShieldCurve: 'Team Shield',
  legendEnergyCurve: 'Energy',
  legendStunCurve: 'Stun Gauge',
  legendPersonalShield: 'Personal Shield',
  legendHitStop: 'HitStop',
  laneSummons: 'Summons / Traps',
  laneEnemy: 'Enemy Moves',
  laneBuffs: 'Active Buffs',
  laneBuffsSub: 'Clock 1 · Buff Spans',
  laneTelemetry: 'Damage / Shield',
  laneTelemetrySub: 'Live Curves',
  canvasIndepScaleTag: 'Indep. Scale',
  canvasSelectedBarEmpty: 'Select any action bar to inspect its full name, timing, and cancel windows',
  canvasSelectedBarFmt: '{actor} · {skill} · {start}–{end}ms · {cancel}',
  canvasCancelWindowFmt: 'Cancel {windows}',
  canvasNoCancelWindow: 'No cancel window',
  canvasFullReadoutBtn: 'Full Frame Readout',

  commandsHeading: 'Rotation Commands',
  addCommandBtn: '+ Add Command',
  addSwitchBtn: '+ Add Switch',
  cmdCharacterLabel: 'Character',
  cmdSkillLabel: 'Skill',
  cmdTargetSlotLabel: 'Primary Slot',
  cmdTargetPolicyLabel: 'Target Policy',
  policySingle: 'Single Target',
  policyAoeAll: 'AoE All Targets',
  policyCleaveN: 'Cleave N Targets',
  cmdCleaveCountLabel: 'Cleave N',
  cmdAnchorModeLabel: 'Anchor Mode',
  cmdAnchorRelative: 'Relative Local Frame (tracks HitStop)',
  cmdAnchorWorld: 'Absolute World Time (ms)',
  cmdParentLabel: 'Parent Command',
  cmdLocalFrameLabel: 'Local Frame (F)',
  cmdWorldMsLabel: 'World Time (ms)',
  cmdContactLabel: 'Contact Policy',
  contactFirstValid: 'First Valid Frame',
  contactExplicit: 'Explicit Frame',
  contactSummonOnly: 'Summon Hits Only',
  contactWhiff: 'Whiff (including summons and assists)',
  cmdContactFrameLabel: 'Hit Frame (F)',
  cmdCritHitsLabel: 'Per-Hit Crit (1 crit / 0 non-crit / - inherit)',
  cmdHoldReleaseLabel: 'Hold Release (local ms, blank = full hold)',
  cmdAdvancedHeading: 'Crit / Hold / Hit Frame',
  cmdFilterAllChars: 'All Characters',
  cmdMoveUpBtn: 'Up',
  cmdMoveDownBtn: 'Down',
  cmdDeleteBtn: 'Delete',
  cmdDuplicateBtn: 'Duplicate',
  cmdStatusAccepted: 'Accepted',
  cmdStatusRejected: 'Rejected',
  cmdStatusSkipped: 'Parent Skipped',
  cmdStatusUnreached: 'Unreached',
  switchHeading: 'Team Switches & Coaxial Cuts',
  switchTimeLabel: 'Switch Time (ms)',
  switchToLabel: 'Switch To',

  kpiPopupDamage: 'Total Popup DMG',
  kpiPopupDamageSingleSeed: 'Popup DMG (Current Seed Run)',
  kpiMcMeanInlineFmt: 'MC Mean {mean}',
  kpiActualHpLoss: 'Actual HP Loss',
  kpiDps: 'Window DPS',
  kpiEffectiveDps: 'Effective DPS',
  kpiHealSummary: 'Eff. Heal / Overheal',
  kpiHitsCrit: 'Hits / Crits',
  kpiHitStopLost: 'HitStop Drift / Count',
  kpiTeamShield: 'Team Shield Left',
  kpiResonanceProcs: 'Resonance Procs / DMG',
  kpiEnemyPoise: 'Enemy Stun / Weak',
  kpiComputeTime: 'Compute Time',
  kpiFingerprint: 'Fingerprint',
  energyLiquidHeading: 'Energy / Ultimate Charge',
  warningsHeading: 'Simulation Notes',
  guardAbortedTitle: 'Simulation Guard Aborted',
  mcFirstBreakFmt: 'First Break P5/Med/P95 (ms): {p5} / {med} / {p95} · Unbroken {unbroken}%',
  panelStatsMoreHeading: 'Advanced Combat Stats',
  mcHeading: '1,000-Run Monte Carlo Distribution (SplitMix64)',
  mcHeadingFmt: '{n}-Run Monte Carlo Distribution (SplitMix64 · {workers}W)',
  mcPrecisionLabel: 'MC Samples',
  mcPrecision1000: '1,000 (Standard)',
  mcPrecision5000: '5,000 (High Precision)',
  mcRunningFmt: 'Running Monte Carlo ({done}/{total} · {workers}W)…',
  mcCancelBtn: 'Cancel',
  mcCancelledToast: 'Monte Carlo sampling cancelled',
  mcPoolBadgeFmt: 'Pool {workers}W',
  mcPoolFallbackBadge: 'Single 1W',
  mcP5: '5th Percentile (P5)',
  mcMedian: 'Median',
  mcMean: 'Mean',
  mcP95: '95th Percentile (P95)',
  mcQuantileNoteFmt: 'P5–P95 covers the middle ~90% of samples (not extrema) · Batch min {min} / max {max}',
  mcElapsedFmt: '{n} runs · {ms} ms',
  abHeading: 'A/B First-Divergence Comparison',
  abIdentical: 'Both runs are identical in timing and numerical outcomes',
  abFirstDivFmt: 'First divergence at event #{idx}: {reason}',
  abFirstDivSummaryFmt: 'Event timing matches; summary metrics differ: {reason}',
  abCmdIdOnlyNoteFmt: 'Note: event #{idx} differs only in auto-generated command ID; combat actions match there.',
  abCombatIdenticalNote: 'All combat events and damage settlements match (only command IDs changed).',
  abFirstCombatDivFmt: 'First actual combat divergence at event #{idx}: {reason}',
  abJumpToEventFmt: 'Jump to Event #{idx}',
  abFingerprintNote: 'Note: short trace fingerprints reflect event timing only; numerical/crit differences are checked directly against the ledger.',
  abDeltaDmg: 'Delta Popup DMG',
  abDeltaDps: 'Delta DPS',
  abDeltaHitStops: 'Delta HitStops',
  panelTabLedger: 'Event & Hit Ledger',
  panelTabBuffs: 'Buff 3-Metric Coverage',
  panelTabResonance: 'Resonance Ledger',
  panelTabSurvival: 'Squad Survival & Defense',
  panelTabDiff: 'A/B Diff',
  panelTabOptimizer: 'Auto-Optimizer',

  optCompactBtn: 'Compact Frames',
  optCompactRunning: 'Compacting…',
  optCompactNeedMoreCmds: 'Need at least 2 commands to compact cancel frames',
  optCompactDoneToast: 'Saved {frames}f ({ms} ms earlier) — preview A/B or apply to rotation',
  optCompactPreservedToast: 'Already at earliest non-regressing timing (guard preserved buff alignment)',
  optCompactNoChangeToast: 'Current rotation is already at earliest legal cancel frames',
  optCompactBannerTitle: 'Cancel-Frame Compaction Result',
  optCompactModePreserve: 'Preserve Damage Guard (Default)',
  optCompactModeShortest: 'Shortest Time Mode',
  optCompactIdleSwitches: 'Pull Idle Switches Earlier',
  optCompactSummaryFmt: 'Saved {frames}f · {ms} ms earlier · DMG {dmgDelta} · DPS {dpsDelta} · {elapsed} ms',
  optCompactGuardBadgeFmt: '{n} preserved (buff)',
  optCompactSwitchBadgeFmt: '{n} switch(es) pulled',
  optStepColCmd: 'Command',
  optStepColChange: 'Anchor Change',
  optStepColSaved: 'Saved',
  optStepColStatus: 'Diagnosis',
  optStepReasonCompacted: 'Compacted',
  optStepReasonOptimal: 'Already Optimal',
  optStepReasonBuffGuard: 'Preserved (Buff Window)',
  optStepReasonSwitchLock: 'Locked by Switch',
  optHeadingPhase1: 'Phase 1 · Safe Cancel-Frame Compaction',
  optHeadingPhase2: 'Phase 2 · Beam Search Rotation Finder',
  optStartModeLabel: 'Search Start',
  optStartSelected: 'Continue After Selected',
  optStartBlank: 'Start from Blank Rotation',
  optAnchorInfoSelectedFmt: 'Continuing after: {cmd} (preserves prefix)',
  optAnchorInfoEndFmt: 'Appending after current end ({n} command(s))',
  optAnchorInfoBlank: 'Generating new rotation from 0 ms',
  optDepthLabel: 'Depth (3–8 steps)',
  optBeamWidthLabel: 'Beam Width (Top-K)',
  optObjectiveLabel: 'Objective',
  optObjDamage: 'Total Popup DMG (Expected Crit)',
  optObjDps: 'Effective DPS (Active Span)',
  optObjPoise: 'Poise Efficiency (Stun / Break)',
  optAllowSwitchLabel: 'Allow Team Switching (auto-insert legal switches)',
  optAllowSwitchNeedTwo: 'Requires at least 2 roster characters',
  optSkillPoolSummaryFmt: 'Skill Pool Filter ({selected}/{total} selected)',
  optSkillSelectCore: 'Core Skills Only',
  optSkillSelectAll: 'Select All',
  optStartSearchBtn: 'Run Beam Search',
  optStopBtn: 'Stop',
  optProgressFmt: 'Ply {ply}/{totalPlies} · Batch {done}/{total} · {evals} evals ({workers}W)',
  optResultMetaFmt: 'Completed {plies}/{totalPlies} plies · {evals} evals · {ms} ms · Expected crit estimate · verify proc chains with MC',
  optCancelledBadge: 'Stopped Early (Best Retained)',
  optBudgetBadge: 'Eval Budget Reached',
  optCancelledToast: 'Auto-optimizer stopped; best candidates retained',
  optAppliedToast: 'Applied candidate to main rotation (single-step Undo ready)',
  optPreviewLabel: 'Optimizer Candidate Preview',
  optPreviewBannerFmt: 'Previewing A/B diff for "{label}" (main rotation untouched)',
  optTopPreviewBannerFmt: 'Previewing B "{label}" (main rotation untouched) — Share & Export still use Main A',
  optPreviewExitBtn: 'Exit Preview',
  optScorePolicyTag: 'Expected-Crit Score',
  optScorePolicyMismatchFmt: 'Note: candidates are scored with Expected Crit; active rotation uses "{mode}" and re-evaluates under it on preview/apply.',
  optBtnPreviewAb: 'Preview A/B',
  optBtnApply: 'Apply to Rotation',
  optBtnDismiss: 'Dismiss',
  optCandRankFmt: 'Candidate #{rank}',
  optCandSwitchesFmt: '{n} switch(es)',
  optCandEffDps: 'Eff. DPS',
  optCandFinishMs: 'Active Span',
  optCandPoise: 'Stun / Break',
  optMcVerifyHeading: 'Top-3 Post-Search Monte Carlo Verification',
  optMcVerifyBtn: 'Verify Top-3 (MC)',
  optMcVerify200: '200 runs (Fast)',
  optMcVerify1000: '1,000 runs (Standard)',
  optMcVerifyRunningFmt: 'Verifying #{idx}/{topN} ({done}/{total} · {workers}W)…',
  optMcBadgeFmt: 'MC #{rank} · Mean {mean} · P5–P95: {p5}–{p95}',
  optMcRankShiftBadge: 'Crit Rank Shift',
  optEmptyCandidates: 'Click "Run Beam Search" to explore high-value rotations across the worker pool using Expected-Crit scoring.',
  resColProc: 'Proc / Time',
  resColElement: 'Element / Policy',
  resColOwner: 'Owner / Trigger',
  resColShares: 'Shares & Blended Attacker Stats',
  resColDevour: 'Devour / Carry',
  resColDamage: 'Hits / Crits / Popup',
  resColDetailBtn: 'Details',
  resExpandBtnFmt: 'Expand resonance proc #{id} details',
  resCollapseBtnFmt: 'Collapse resonance proc #{id} details',
  resExpandLabel: 'Details',
  resCollapseLabel: 'Hide',
  resEmpty: 'No elemental resonance gauge reached threshold in this run',
  resSummaryFmt: '{procs} proc(s) · {strikes} strike(s) · {crits} res. crit(s) · Popup {dmg}',
  resTriggerLabel: 'trig',
  resBlendedHeading: 'Blended Resonance Attacker Snapshot',
  resElemFire: 'Burn (Fire)',
  resElemIce: 'Frost (Ice)',
  resElemThunder: 'Shock (Thunder)',
  resElemGravity: 'Gravity',
  resElemRadiation: 'Radiation',
  resElemSilver: 'Purify (Silver)',
  resElemBlackIron: 'Corrode (BlackIron)',
  filterAll: 'All',
  filterHits: 'Damage Hits',
  filterRejects: 'Rejections',
  filterBuffs: 'Buff / Affix',
  filterEnemy: 'Enemy / Defense',
  colSeq: '#',
  colTime: 'World / Combat ms',
  colFrame: 'Global / Local F',
  colActor: 'Actor',
  colEvent: 'Event',
  colResult: 'Outcome / Popup',
  buffColTarget: 'Target',
  buffColId: 'Buff ID',
  buffColEffect: 'Effect Summary',
  buffColTimeCov: 'Time Cov.',
  buffColHitCov: 'Hit Cov.',
  buffColDmgCov: 'DMG Cov.',
  buffColDots: 'DoT Ticks',
  buffEffectPending: 'Effect pending verification',
  buffCanvasPendingShort: 'Pending',
  buffEmpty: 'No buff activity recorded in this run',
  survivalColActor: 'Character',
  survivalColHp: 'HP / Max HP',
  survivalColDmgIn: 'Incoming DMG',
  survivalColShieldAbs: 'Shield Absorbed',
  survivalColReactions: 'Parry / P-Dodge / Block',
  enemyCounterFmt: 'Counter Bar {cur} / {max} (Full Flag: {full})',
  enemyWeakActive: 'Weak (Broken)',
  weakBaseLabel: 'Default Weakened Duration',
  weakCapLabel: 'Maximum Stun Extension',
  weakUsedLabel: 'Current Extension',
  enemyWeakInactive: 'Normal Poise',

  detailTitle: 'Event & Multiplier Breakdown',
  detailEmpty: 'Click any hit or event row below to inspect its full multiplier breakdown and surrounding context.',
  detailLoading: 'Loading event details…',
  detailRoute: 'Damage Route',
  detailSourceAttr: 'Source Stat (Raw)',
  detailSkillMult: 'Scale + Flat (Tier 1)',
  detailDefMult: 'DEF Multiplier',
  detailResMult: 'Elem RES Multiplier',
  detailResResMult: 'Resonance RES (Halved)',
  detailDmgBonus: 'DMG Bonus (Tier 2)',
  detailDeepen: 'DMG Deepen (Tier 3)',
  detailCritMult: 'Crit / Non-Break',
  detailStateMult: 'State & Break Loss',
  detailShieldFlow: 'Pre-Shield -> Post-Shield',
  detailFinalDmg: 'Final DMG (Tier 4)',
  detailPartBlock: 'Part / Block / Break Bonus',
  detailRawVsPopup: 'Raw Damage -> Popup',
  detailShieldVsHp: 'Shield Absorb / HP Loss',
  detailHealOutBonus: 'Outgoing Heal Bonus',
  detailHealInBonus: 'Incoming Heal Bonus',
  detailHealTotal: 'Total Heal',
  detailHealSplit: 'Effective / Overheal',
  detailReasonCode: 'Gate / Event Reason',
  detailNeighbors: 'Surrounding Context',
  detailTechDetails: 'Data Details (Stable IDs)',
  detailJumpToCommand: 'Locate Command',
  detailJumpToLegalFrameFmt: 'Jump to F{frame}',
  targetOverviewHeading: 'Per-Target Damage & Status Overview',
  targetPrimaryTag: 'Primary (Poise Target)',
  targetHitsDmgFmt: '{hits} hit(s) · Popup {dmg}',
  targetBreakLossFmt: 'Break Loss {loss}%',
  detailClose: 'Close',

  reasons: {
    OK: 'Accepted',
    GATE_CANCEL_DENIED: 'Blocked by active cancel gate (not yet inside legal cancel window)',
    GATE_INOPERABLE: 'Blocked by active inoperable lock window',
    GATE_GROUP_LOCKED: 'Target skill group is locked on this frame',
    GATE_SPACE_MISMATCH: 'Character spatial state does not match command requirement',
    GATE_MISSING_NEED_TAG: 'Missing required prerequisite state tag (NeedTag)',
    GATE_PRESKILL_MISMATCH: 'Previous skill does not match combo prerequisite',
    GATE_PROTECT_WINDOW: 'Blocked by active cast protection window',
    GATE_INSUFFICIENT_RESOURCE: 'Insufficient team resource (positive cost requires strictly greater)',
    GATE_COOLDOWN_NOT_READY: 'Skill cooldown not ready',
    GATE_COOLDOWN_ACTIVE: 'Skill is on cooldown',
    SWITCH_BLOCKED_UNSWITCHABLE: 'Character switch blocked by unSwitchable window',
    SWITCH_COOLDOWN_ACTIVE: 'Team character-switch cooldown active (400 ms shared)',
    GATE_ULTIMATE_LIQUID_INSUFFICIENT: 'Insufficient ultimate charge to cast Ultimate',
    GATE_REACTOR_ENERGY_INSUFFICIENT: 'Insufficient reactor energy to cast Chain Skill',
    GATE_DERIVED_STATE_REQUIRED: 'Requires active transformation / derived state',
    GATE_OFF_FIELD_NOT_FRONT: 'Character is off-field (not front actor) and cannot start a new command without switching',
    PARENT_COMMAND_FAILED: 'Skipped because parent relative-anchor command did not execute',
    UNREACHED_WITHIN_DURATION: 'Did not trigger within scenario duration',
  },
};

export const COMBAT_SIM_STRINGS: Readonly<Record<Locale, CombatSimStrings>> = Object.fromEntries(
  LOCALES.map((loc) => [loc, loc === 'zh' ? ZH_STRINGS : EN_STRINGS]),
) as Record<Locale, CombatSimStrings>;

export function getCombatSimStrings(locale: string | null | undefined): CombatSimStrings {
  if (locale && Object.prototype.hasOwnProperty.call(COMBAT_SIM_STRINGS, locale)) {
    return COMBAT_SIM_STRINGS[locale as Locale];
  }
  return EN_STRINGS;
}
