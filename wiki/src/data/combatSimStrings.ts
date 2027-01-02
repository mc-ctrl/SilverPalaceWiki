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
  presetGroupPractical: string;
  presetGroupMechanics: string;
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

  // Reactor Catalysts Optional Plugin (M3c + Phase A1)
  reactorHeading: string;
  reactorEnableToggle: string;
  reactorDisabledHint: string;
  reactorSlotLimitFmt: string;
  reactorSynergyActive: string;
  reactorAddCatalyst: string;
  reactorNone: string;
  reactorPowerUsedFmt: string;
  reactorPowerCapLabel: string;
  reactorPowerUnlimited: string;
  reactorPowerWlFmt: string;
  reactorNextSlotCostFmt: string;
  reactorPowerExceededHint: string;
  reactorMissingPrereqBadge: string;
  reactorEquippedElsewhereHint: string;

  // Practical Stage Presets & Environment Modifiers (Phase A2)
  stagePresetHeading: string;
  stagePresetSelectLabel: string;
  stagePresetCustom: string;
  stageGroupFeatured: string;
  stageGroupBrainstorm: string;
  stageGroupLongterm: string;
  stageEnvHeading: string;
  stageEnvAtkPctLabel: string;
  stageEnvInitUltLabel: string;
  stageEnvRoomAffixLabel: string;
  stageEnvRoomAffixNone: string;
  stageDummyMoveShellHint: string;
  stageSourceArchetypeFmt: string;

  // Panel Provenance Modal (Phase A3)
  panelInspectBtnHint: string;
  panelModalTitleFmt: string;
  panelModalFormulaLabel: string;
  panelModalFinalValue: string;
  panelModalDisplayFloor: string;
  panelModalGroupBase: string;
  panelModalGroupPct: string;
  panelModalGroupFlat: string;
  panelModalGroupRate: string;
  panelModalNoSources: string;
  panelModalClose: string;

  // Resource Ledger Tab (Phase A3)
  panelTabResources: string;
  resLedgerFilterActorAll: string;
  resLedgerFilterPoolAll: string;
  resLedgerPoolLiquid: string;
  resLedgerPoolPersonal: string;
  resLedgerPoolShared: string;
  resLedgerColTime: string;
  resLedgerColPool: string;
  resLedgerColRecipient: string;
  resLedgerColSource: string;
  resLedgerColRawMult: string;
  resLedgerColApplied: string;
  resLedgerColBalance: string;
  resLedgerEmpty: string;

  // Contribution Summary & Min ER% Tab (Phase A4)
  panelTabContribution: string;
  contribTeamTotalDmg: string;
  contribTeamDps: string;
  contribTeamStunWindow: string;
  contribTeamResonance: string;
  contribExcludeStunToggle: string;
  contribActionModeShare: string;
  contribActionModeRate: string;
  contribExportCsvBtn: string;
  contribExportAbCsvBtn: string;
  contribDirectShort: string;
  contribResShort: string;
  contribTotalStunShort: string;
  contribTotalGaugeShort: string;
  contribColCharacter: string;
  contribColFieldSec: string;
  contribColDamage: string;
  contribColShare: string;
  contribColDps: string;
  contribColStun: string;
  contribColResonance: string;
  contribColErMin: string;
  contribActionHeadingFmt: string;
  contribColAction: string;
  contribColCasts: string;
  contribColRateOrShare: string;
  contribErSingleShort: string;
  contribErLoopShort: string;
  contribErCurrentShort: string;
  contribErImpossible: string;
  contribErUnused: string;
  contribErShortBadge: string;
  contribEmpty: string;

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
  abBaselineLabel: string;
  abActiveLabel: string;
  abComparePinnedLabel: string;
  abExportCsvBtn: string;
  abWindowSameFmt: string;
  abWindowCommonFmt: string;
  abPresenceOnlyA: string;
  abPresenceOnlyB: string;
  abAbsentShort: string;
  abSectionActors: string;
  abSectionActions: string;
  abSectionTargets: string;
  abSectionResources: string;
  abSectionBuffs: string;
  abSectionResonance: string;
  abSectionResonanceProcs: string;
  abColEntity: string;
  abColA: string;
  abColB: string;
  abColDelta: string;
  abColShare: string;
  abColHits: string;
  abColTimeCov: string;
  abColHitCov: string;
  abColDmgCov: string;
  abColGainSpend: string;
  abColEndBalance: string;
  abColProcsStrikes: string;
  abColRound: string;
  abColOwner: string;
  abColBlendedAtk: string;
  abDeltaStun: string;
  abDeltaResonance: string;
  abDeltaResProcs: string;
  abNoRows: string;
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
  optObjKillTime: string;
  optObjRepeatableDps: string;

  // Phase B1: 4-View Workbench Navigation & Squad Reorder
  viewTabBuild: string;
  viewTabTimeline: string;
  viewTabRanking: string;
  viewTabWarehouse: string;
  viewLoading: string;
  slotMoveLeftBtn: string;
  slotMoveRightBtn: string;
  slotPositionBadgeFmt: string;
  buildViewQuickRankHeading: string;
  inspectorDrawerOpenBtn: string;
  inspectorDrawerCloseBtn: string;

  // Phase B2: Live Combat HUD, On-Lane Legal Insert & Action Detail Modal
  hudHeading: string;
  hudCursorTimeFmt: string;
  hudCursorPinnedTag: string;
  hudCursorResetBtn: string;
  hudEnemyHpFmt: string;
  hudEnemyStunFmt: string;
  hudEnemyWeakRemainFmt: string;
  hudEnemyExecutable: string;
  hudEnemyDead: string;
  hudTeamStaminaFmt: string;
  hudSwitchCdFmt: string;
  hudSwitchReady: string;
  hudFrontBadge: string;
  hudUltLabel: string;
  hudReactorLabel: string;
  hudSharedReactorFmt: string;
  hudBuffCountFmt: string;
  hudRawScaleToggle: string;
  hudRawScaleHint: string;
  hudBuffExpandTitle: string;
  hudBuffPermanent: string;
  hudInternalTag: string;
  quickInsertTitleFmt: string;
  quickInsertLoading: string;
  quickInsertLegalHeading: string;
  quickInsertUnavailableHeading: string;
  quickInsertChainSwitchBtnFmt: string;
  quickInsertAutoSwitchHintFmt: string;
  quickInsertSwitchBlockedFmt: string;
  quickInsertCancelSnapFmt: string;
  quickInsertNoLegal: string;
  quickInsertClose: string;
  actionModalTitleFmt: string;
  actionModalTotalDmg: string;
  actionModalHitCount: string;
  actionModalStunRes: string;
  actionModalHitsHeading: string;
  actionModalBuffsHeading: string;
  actionModalResourcesHeading: string;
  actionModalRawDmgFmt: string;
  actionModalCastIdFmt: string;
  actionModalColHit: string;
  actionModalColTime: string;
  actionModalColTarget: string;
  actionModalColSource: string;
  actionModalColBase: string;
  actionModalColDefRes: string;
  actionModalColTiers: string;
  actionModalColCrit: string;
  actionModalColPopup: string;
  actionModalColDetail: string;
  actionModalExpandHitBtn: string;
  actionModalCollapseHitBtn: string;
  actionModalHitPanelHeading: string;
  actionModalHitBuffsHeading: string;
  actionModalHitTargetBuffsHeading: string;
  actionModalHitNoBuffs: string;
  actionModalHitVitalsHeading: string;
  actionModalHitResourcesHeading: string;
  actionModalHitParentFmt: string;
  actionModalHitHpDeltaFmt: string;
  actionModalHitShieldDeltaFmt: string;
  actionModalHitPoiseDeltaFmt: string;
  actionModalJumpEventBtn: string;
  actionModalPageInfoFmt: string;
  actionModalPrevPageBtn: string;
  actionModalNextPageBtn: string;
  actionModalPageSizeAll: string;
  actionModalQuickEditHeading: string;
  actionModalJumpLedgerBtn: string;
  actionModalDeleteBtn: string;
  multiSelectBadgeFmt: string;
  multiSelectDeleteBtn: string;
  multiSelectClearBtn: string;

  // Phase B3: Timeline Visual Semantics (Time-Stop, Dual Clock, Switch Marks, Cycle Split)
  timelineSwitchMarksToggle: string;
  legendTimeStop: string;
  legendUnswitchable: string;
  legendOffFieldPoint: string;
  legendCycleSplit: string;
  cycleSplitSetHereBtn: string;
  cycleSplitLabelFmt: string;

  // Phase B4: Rotation Evaluation Modes (Single / Repeatable / Opening+Cycle / Kill TTK)
  rotModeLabel: string;
  rotModeSingle: string;
  rotModeRepeatable: string;
  rotModeOpeningCycle: string;
  rotModeKill: string;
  rotModeCarryReactorLabel: string;
  rotModeCycleStartLabel: string;
  rotModeSustainableOk: string;
  rotModeSustainableFail: string;
  rotModeLoopsVerifiedFmt: string;
  rotModeConvergedFmt: string;
  rotModeFirstFailFmt: string;
  rotModeResourceDeltasHeading: string;
  rotModeOpeningHeading: string;
  rotModeCycleHeading: string;
  rotModeHandoffOk: string;
  rotModeHandoffFailFmt: string;
  rotModeKillSuccessFmt: string;
  rotModeKillNotDeadFmt: string;
  rotModeKillLockOneHpWarn: string;
  rotModeKillOverkillFmt: string;
  rotModeKillEffectiveDps: string;

  // Phase B5: Single-Character Loadout Ranking & Team Catalyst Optimizer
  rankHeading: string;
  rankTargetCharLabel: string;
  rankMotiveRefineLabel: string;
  rankExpanded: string;
  rankCoverageFmt: string;
  rankKeepCurrentRefine: string;
  rankMainRarityLabel: string;
  rankRunBtn: string;
  rankRunningFmt: string;
  rankCatMotive: string;
  rankCatSuit: string;
  rankCatMain: string;
  rankCatEnchant: string;
  rankColItem: string;
  rankColTeamDps: string;
  rankColTeamDelta: string;
  rankColPersonalDelta: string;
  rankColStatus: string;
  rankColAction: string;
  rankCurrentBadge: string;
  rankMixedBadge: string;
  rankCycleBrokenBadge: string;
  rankRejectBadgeFmt: string;
  rankApplyBtn: string;
  rankPreviewBtn: string;
  rankApplyCombinedBtn: string;
  rankCombinedSummaryFmt: string;
  rankMcVerifyBtn: string;
  rankMcBadgeFmt: string;
  rankEmptyHint: string;
  catOptHeading: string;
  catOptRunBtn: string;
  catOptRunning: string;
  catOptSummaryFmt: string;
  catOptPowerFmt: string;
  catOptApplyBtn: string;
  catOptPreviewBtn: string;
  catOptEmptyHint: string;

  // Phase B1 View 4: Local Snapshots & Plaza Hub
  warehouseHeading: string;
  warehouseSaveTitlePlaceholder: string;
  warehouseSaveBtn: string;
  warehouseLoadBtn: string;
  warehouseDeleteBtn: string;
  warehousePinAbBtn: string;
  warehouseEmpty: string;
  warehouseRoadmapNote: string;

  // Phase C1: Offensive Assist & 21-Character Combo Macro Library
  oaToggleLabel: string;
  oaBadgeCompliant: string;
  oaBadgeMismatchFmt: string;
  oaCompareBtn: string;
  oaComparingBtn: string;
  oaCompareSummaryFmt: string;
  oaPreviewAssistBtn: string;
  macroInspectorHeading: string;
  macroModeFull: string;
  macroModeSwapCancel: string;
  macroLoading: string;
  macroColName: string;
  macroColRole: string;
  macroColDuration: string;
  macroColDps: string;
  macroColScalePs: string;
  macroColStunPs: string;
  macroColResPs: string;
  macroColUltPs: string;

  // Phase C2: Whole-Rotation Macro Smart Search (30-60s)
  macroSearchHeading: string;
  macroStrategyStandard: string;
  macroStrategyBurstStun: string;
  macroStrategyAssist: string;
  macroQualityFast: string;
  macroQualityDeep: string;
  macroDurationLabel: string;
  macroSwapBackToggle: string;
  macroCompactToggle: string;
  macroRunBtn: string;
  macroStopBtn: string;
  macroProgressFmt: string;
  macroLiveBestFmt: string;
  macroSummaryFmt: string;
  macroColTemplate: string;
  macroColRepDps: string;
  macroColCycle: string;
  macroColCompact: string;
  macroErNoteFmt: string;
  macroEmptyHint: string;
  macroNoEligibleFmt: string;

  // Phase C3: Local Player Warehouse (IndexedDB) & Single / Abyss Dual-Team Solver
  whTabBox: string;
  whTabSolver: string;
  whTabSaved: string;
  boxProfileLabel: string;
  boxNewProfileBtn: string;
  boxDeleteProfileBtn: string;
  boxExportBtn: string;
  boxImportBtn: string;
  boxImportErrorFmt: string;
  boxModeQuick: string;
  boxModeExact: string;
  boxSeedExactBtn: string;
  boxInitC0S1Btn: string;
  boxImportSquadBtn: string;
  boxGlobalCapsHeading: string;
  boxCapLevel: string;
  boxCapConst: string;
  boxCapSkill: string;
  boxCapMotiveRef: string;
  boxCapSuitStar: string;
  boxCapSuitLv: string;
  boxCapPower: string;
  boxOwnedCountFmt: string;
  boxDefaultProfileName: string;
  boxNumberedProfilePrefix: string;
  boxRenameProfileBtn: string;
  boxRenameSaveBtn: string;
  boxSearchPlaceholder: string;
  boxSelectAllBtn: string;
  boxClearAllBtn: string;
  boxDuplicateInstanceBtn: string;
  boxTabChars: string;
  boxTabMotives: string;
  boxTabEquipment: string;
  boxTabCatalysts: string;
  topbarMoreMenuBtn: string;
  rankingScopeBarLabel: string;
  charTabGrowth: string;
  charTabGear: string;
  charTabStats: string;
  pickerOpenBtn: string;
  boxQuickEquipHeading: string;
  boxExactMotivesHeading: string;
  boxExactMainsHeading: string;
  boxExactSubsHeading: string;
  boxAddInstanceBtn: string;
  boxNoInstances: string;
  solverHeading: string;
  solverModeSingle: string;
  solverModeDual: string;
  solverStageALabel: string;
  solverStageBLabel: string;
  solverFull: string;
  solverPartial: string;
  solverGaps: string;
  solverEmpty: string;
  solverLockOneHp: string;
  solverKillRejectsLockHint: string;
  solverShortfallFmt: string;
  solverPreApplyBlocked: string;
  solverFailurePrefix: string;
  boxLegacyImportNoticeFmt: string;
  solverRequireSustain: string;
  solverOptimizeCats: string;
  solverRequiredChars: string;
  solverBannedChars: string;
  solverRunBtn: string;
  solverStopBtn: string;
  solverProgressFmt: string;
  solverSummaryFmt: string;
  solverHarmonicMeanFmt: string;
  solverExclusivityOk: string;
  solverLoadTeamBtn: string;
  solverLoadTeamABtn: string;
  solverLoadTeamBBtn: string;
  solverUpgradeHintsHeading: string;
  solverIdleReplaceHeading: string;
  solverIdleSwapFmt: string;
  solverEmptyHint: string;

  // Phase D1–D4: PNG Exporter, Curated Plaza, Mechanics Notes, SP1 Storage & Deep-Links
  closeBtn: string;
  exportCardBtn: string;
  exportModalTitle: string;
  exportThemeDark: string;
  exportThemeLight: string;
  exportIncludeFooterLabel: string;
  exportDownloadPngBtn: string;
  exportDownloadedToast: string;
  exportCopyShorthandBtn: string;
  exportCopyCodeBtn: string;
  exportCopiedToast: string;
  exportShorthandLabel: string;
  exportGoldBreakdownLabel: string;
  exportLimitedGoldShort: string;
  exportStandardGoldShort: string;
  exportActionsSummaryLabel: string;
  exportTimelineStripTitle: string;
  exportDeterministicBadge: string;
  exportWatermarkNote: string;
  equipSuitLabel: string;
  reactorPanelTitle: string;
  whTabPlaza: string;
  plazaIntro: string;
  plazaRecomputingBadge: string;
  plazaLiveVerifiedBadge: string;
  plazaFilterChar: string;
  plazaFilterElement: string;
  plazaFilterStage: string;
  plazaFilterMode: string;
  plazaFilterAll: string;
  plazaModeAssist: string;
  plazaMaxTotalGoldFmt: string;
  plazaMaxLimitedGoldFmt: string;
  plazaEmptyMatch: string;
  plazaLiveDpsLabel: string;
  warehouseImportCodePlaceholder: string;
  warehouseImportCodeBtn: string;
  warehouseAuthorPlaceholder: string;
  warehouseTagsPlaceholder: string;
  warehouseNotePlaceholder: string;
  warehouseOverwriteBtn: string;
  notesOpenBtn: string;
  notesDialogTitle: string;
  notesDialogIntro: string;
  notesCoverageTitle: string;
  notesPlayableCharsLabel: string;
  notesEnemiesLabel: string;
  notesFidelityBreakdownLabel: string;
  notesCompiledAttacksLabel: string;
  notesAnomalousAttacksLabel: string;
  notesUnresolvedAttacksLabel: string;
  notesAnomalyExplainFmt: string;
  notesCalibrationHeading: string;
  notesStatusToggleReady: string;
  notesStatusPendingCapture: string;
  notesNoindexStatusNote: string;
  deepLinkCharTestBuild: string;
  deepLinkCharMacros: string;
  deepLinkEnemyTarget: string;
  deepLinkOpenFromReactor: string;
  wikiDetailLinkLabel: string;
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

  // Phase V4: Canvas2D Timeline, 1200px PNG Export Card & Secondary Views i18n
  timelineRulerWorldCombat: string;
  timelineRulerFrame: string;
  canvasDamageShort: string;
  canvasShieldShort: string;
  timelineSummonMetaFmt: string;
  exportClockEngineTickShort: string;
  exportClockIdeal60Short: string;
  exportCombatSecFmt: string;
  exportLoopDpsFmt: string;
  exportTtkFmt: string;
  exportHitsFmt: string;
  exportSwRejFmt: string;
  exportPendingRunNote: string;
  exportSeedLabel: string;
  exportCritPolicyLabel: string;
  exportPackLabel: string;
  exportCodeLabel: string;
  exportMcRangeFmt: string;
  exportStatAtkShort: string;
  exportStatCrShort: string;
  exportStatCdShort: string;
  exportStatErShort: string;
  exportBrandHeaderFmt: string;
  analyticsOpenRankingBtn: string;
  energyBarLabel: string;
  liquidBarLabel: string;
  cmdCountUnitFmt: string;
  macroCandMetaFmt: string;
  critPolicyForcedNonCrit: string;
  critPolicyForcedCrit: string;
  critPolicyExpected: string;
  critPolicyRng: string;

  // Batch 5: Centralized 12-Locale UI Chrome (Eliminating Inline Bilingual & Hardcoded Strings)
  ariaQuickSummary: string;
  ariaWorkbenchViews: string;
  ariaGlobalControls: string;
  ariaFrameNudge: string;
  ariaZoomControls: string;
  ariaTimelineLegend: string;
  ariaEventFilters: string;
  ariaMacroStrategy: string;
  ariaTimelineControls: string;
  buildTagFmt: string;
  targetCountUnitFmt: string;
  resLedgerTopCapFmt: string;
  optBeamTopFmt: string;
  optIncompleteFallback: string;
  rankMcRunningShort: string;
  rankOkBadge: string;
  boxUnknownError: string;
  listSeparator: string;
  tierShortFmt: string;
  toolbarFpsSummaryFmt: string;
  exportGoldUnitFmt: string;
  exportFpsUnitFmt: string;
  detailAtkShort: string;
  detailTargetVulnShort: string;
  detailTargetRedShort: string;
  detailTargetLessShort: string;
  detailTargetFinalRedShort: string;
  detailPenShort: string;
  detailResShort: string;
  detailResPenShort: string;
  detailResResShort: string;
  detailRouteHeal: string;
  detailRouteNormal: string;
  detailRoutePursuit: string;
  detailRouteResInstant: string;
  detailRouteResDot: string;
  detailRouteTrue: string;
  detailIgnoreDefShort: string;
  detailPursuitLvCoeff: string;
  detailResLvCoeff: string;
  detailStacksUnitFmt: string;
  detailCritTag: string;
  detailNonCritTag: string;
  detailCritShort: string;
  detailNonBreakShort: string;
  detailShieldAbsorbShort: string;
  detailOverkillShort: string;
  detailLockedOneHpNote: string;
  detailSkillLvFmt: string;
  resGaugeContribLabel: string;
  resBlendedLvLabel: string;
  resBlendedAtkLabel: string;
  resBlendedT2Label: string;
  resBlendedT3Label: string;
  resBlendedElemPenLabel: string;
  resBlendedResPenLabel: string;
  resBlendedT4Label: string;
  resBlendedResCritLabel: string;
  statAllDmg: string;
  statElemDmgFmt: string;
  statDeepen: string;
  statFinalDmg: string;
  statIgnoreDef: string;
  statNonBreak: string;
  statBreakCoeff: string;
  statBreakExploit: string;
  statResPen: string;
  statUltDmg: string;
  statResCritRate: string;
  statResCritPair: string;
  statResEff: string;
  statLiquidAbsorb: string;
  statHealOut: string;
  panelOverridesAdvSummary: string;
  statUnitPts: string;
  presetPctModLabel: string;
  presetFlatModLabel: string;
  presetRateModLabel: string;
  overrideCountFmt: string;
  extraModCountFmt: string;
  initialTagCountFmt: string;
  equipMixCountFmt: string;
  manualOverrideBadge: string;
  equipCustomMixOpt: string;
  motiveSameEffectSuffix: string;
  motiveRefineLabelFmt: string;
  motiveMetaLineFmt: string;
  cmdParamInvalidBadge: string;
  cmdDistanceCmLabel: string;
  cmdHorizDistanceCmLabel: string;
  cmdPreDefuseLabel: string;
  enemyTypeDummy: string;
  enemyTypeBoss: string;
  enemyTypeElite: string;
  enemyTypeNormal: string;
  enemyShortResRes: string;
  enemyShortResThr: string;
  enemyShortMaxStun: string;
  enemyDataShort: string;
  enemyAutoPlaceholder: string;
  enemyTargetSlotDefaultFmt: string;
  enemyMoveClashTag: string;
  enemyMovePoiseTag: string;
  enemyPickerSubFmt: string;
  macroEditBuffRefresh: string;
  macroEditSwapBack: string;
  macroEditPreBreakSwap: string;
  macroEditPostBreakExec: string;
  macroEditRetimedUlt: string;
  macroEditTrimmedUlt: string;
  macroTryEnergyGearLabel: string;
  macroGearChangedBadge: string;
  macroRejectedDraftsHeading: string;
  notesR01Title: string;
  notesR01Desc: string;
  notesR02Title: string;
  notesR02Desc: string;
  notesR03Title: string;
  notesR03Desc: string;
  notesR04Title: string;
  notesR04Desc: string;
  notesR05Title: string;
  notesR05Desc: string;
  reactorEquippedBadge: string;
  reactorOnSummaryFmt: string;
  reactorPowerShortFmt: string;
  rotModeTeamActor: string;
  rotModeTeamStamina: string;
  rotModeDmgFmt: string;
  rotModeDpsFmt: string;
  rotModeTtkShortFmt: string;
  hudCompactHpFmt: string;
  boxStatLvShort: string;
  boxStatConstShort: string;
  boxStatSkillShort: string;
  boxStatRefineShort: string;
  quickInsertCdFmt: string;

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
  presetGroupPractical: '实战模板（配队与循环）',
  presetGroupMechanics: '机制预设（门控与核验）',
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
  reactorPowerUsedFmt: '全队反应釜功率 {used} / {max}',
  reactorPowerCapLabel: '世界等级功率上限',
  reactorPowerUnlimited: '不限功率（自由试算）',
  reactorPowerWlFmt: '世界等级 {wl}（上限 {max}）',
  reactorNextSlotCostFmt: '下槽位 +{cost} 功率',
  reactorPowerExceededHint: '剩余功率不足，请先卸下其他催化剂或调高上限',
  reactorMissingPrereqBadge: '缺少核心前置',
  reactorEquippedElsewhereHint: '同队其余角色已装配的催化剂自动隐藏（全队唯一）',

  stagePresetHeading: '实战关卡预设与环境增益',
  stagePresetSelectLabel: '选择关卡预设',
  stagePresetCustom: '自定义靶桩（未套用预设）',
  stageGroupFeatured: '推荐基准与假想实验最高层',
  stageGroupBrainstorm: '头脑风暴（双队高层）',
  stageGroupLongterm: '长期课题',
  stageEnvHeading: '关卡环境参数',
  stageEnvAtkPctLabel: '环境全队攻击加成 (%)',
  stageEnvInitUltLabel: '开局满绝技充能',
  stageEnvRoomAffixLabel: '房间专属词缀',
  stageEnvRoomAffixNone: '无房间词缀',
  stageDummyMoveShellHint: '该关卡敌人使用标准木桩出招壳，生命 / 防御 / 抗性 / 失衡与谐振阈值已按对应关卡精确载入。',
  stageSourceArchetypeFmt: '来源原型 #{id}（缺招式分片，已保留同属性木桩出招壳）',

  panelInspectBtnHint: '点击查看该面板属性的逐项来源拆解',
  panelModalTitleFmt: '{actor} · {attr} 面板来源拆解',
  panelModalFormulaLabel: '结算公式',
  panelModalFinalValue: '精确面板原值',
  panelModalDisplayFloor: '界面取整显示',
  panelModalGroupBase: '白值基础（角色 + 动机）',
  panelModalGroupPct: '百分比加成池',
  panelModalGroupFlat: '固定数值加成池',
  panelModalGroupRate: '直算比率 / 词条来源',
  panelModalNoSources: '无额外来源条目',
  panelModalClose: '关闭',

  panelTabResources: '资源充能明细',
  resLedgerFilterActorAll: '全部角色',
  resLedgerFilterPoolAll: '全部资源池',
  resLedgerPoolLiquid: '绝技充能（常驻银液）',
  resLedgerPoolPersonal: '个人反应釜能量',
  resLedgerPoolShared: '全队共享反应釜',
  resLedgerColTime: '时刻',
  resLedgerColPool: '资源池',
  resLedgerColRecipient: '归属 / 来源单位',
  resLedgerColSource: '获取 / 消耗来源',
  resLedgerColRawMult: '原始值 × 系数',
  resLedgerColApplied: '净变化',
  resLedgerColBalance: '结余',
  resLedgerEmpty: '当前排轴内无资源充能或消耗记录',

  panelTabContribution: '贡献统计',
  contribTeamTotalDmg: '团队总伤害',
  contribTeamDps: '团队 DPS',
  contribTeamStunWindow: '失衡窗口伤害 / 时长',
  contribTeamResonance: '谐振伤害 / 积蓄',
  contribExcludeStunToggle: '失衡外口径（扣除失衡窗）',
  contribActionModeShare: '按占比 (%)',
  contribActionModeRate: '按效率 (/s)',
  contribExportCsvBtn: '导出 CSV',
  contribExportAbCsvBtn: '导出 A/B 对比 CSV',
  contribDirectShort: '直伤',
  contribResShort: '谐振',
  contribTotalStunShort: '总削韧',
  contribTotalGaugeShort: '总积蓄',
  contribColCharacter: '角色',
  contribColFieldSec: '站场时长',
  contribColDamage: '伤害（直伤 / 谐振）',
  contribColShare: '占比',
  contribColDps: '站场 DPS',
  contribColStun: '失衡 / 效率',
  contribColResonance: '谐振积蓄',
  contribColErMin: '最低充能（单轮 / 循环）',
  contribActionHeadingFmt: '{actor} · 分招式贡献拆解',
  contribColAction: '招式 / 来源',
  contribColCasts: '施放 / 命中',
  contribColRateOrShare: '占比 / 效率',
  contribErSingleShort: '单轮',
  contribErLoopShort: '循环',
  contribErCurrentShort: '当前',
  contribErImpossible: '无法满足',
  contribErUnused: '未施放绝技',
  contribErShortBadge: '充能不足',
  contribEmpty: '运行一次有效排轴后将在此显示角色与招式贡献统计。',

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
  abBaselineLabel: '基准 A',
  abActiveLabel: '当前 B',
  abComparePinnedLabel: '基准 A 对比当前 B',
  abExportCsvBtn: '导出 A/B CSV',
  abWindowSameFmt: '统计区间已对齐：{sec}s（虚弱期 A {stunA}s / B {stunB}s）',
  abWindowCommonFmt: '总时长不同（A {durA}s / B {durB}s），共同区间 0–{common}s：总伤 A {dmgA} → B {dmgB}（{deltaDmg}），DPS {dpsA} → {dpsB}（{deltaDps}）',
  abPresenceOnlyA: '仅基准 A',
  abPresenceOnlyB: '仅当前 B',
  abAbsentShort: '缺席',
  abSectionActors: '角色与伤害占比对比',
  abSectionActions: '逐动作对齐对比',
  abSectionTargets: '逐目标对比',
  abSectionResources: '资源池对比（永液 / 反应釜）',
  abSectionBuffs: 'Buff 覆盖对比',
  abSectionResonance: '谐振按元素对比',
  abSectionResonanceProcs: '谐振逐轮次对比',
  abColEntity: '项目',
  abColA: '基准 A',
  abColB: '当前 B',
  abColDelta: '差值 (B−A)',
  abColShare: '占比 (A / B / 差)',
  abColHits: '命中 (A / B / 差)',
  abColTimeCov: '时长覆盖 (A / B / 差)',
  abColHitCov: '命中覆盖 (A / B / 差)',
  abColDmgCov: '伤害覆盖 (A / B / 差)',
  abColGainSpend: '获得 / 消耗 (A → B)',
  abColEndBalance: '结束余额 (A / B / 差)',
  abColProcsStrikes: '触发 / 跳数 (A / B / 差)',
  abColRound: '目标 · 元素 · 轮次',
  abColOwner: '归属 (A → B)',
  abColBlendedAtk: '加权攻击 (A / B / 差)',
  abDeltaStun: '总削韧差',
  abDeltaResonance: '谐振总伤差',
  abDeltaResProcs: '谐振轮次差',
  abNoRows: '双方均无此类记录。',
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
  optObjKillTime: '有限血量最短击杀（TTK）',
  optObjRepeatableDps: '可循环稳态 DPS（闭环）',

  // Phase B1: 4-View Workbench Navigation & Squad Reorder
  viewTabBuild: '配装工作台',
  viewTabTimeline: '排轴时间轴',
  viewTabRanking: '排行与寻优',
  viewTabWarehouse: '仓库与广场',
  viewLoading: '正在按需加载工作台视图…',
  slotMoveLeftBtn: '前移顺位',
  slotMoveRightBtn: '后移顺位',
  slotPositionBadgeFmt: '{n}号位',
  buildViewQuickRankHeading: '单角色配装排行（展开速览）',
  inspectorDrawerOpenBtn: '指令精修 / DSL',
  inspectorDrawerCloseBtn: '收起侧栏',

  // Phase B2: Live Combat HUD, On-Lane Legal Insert & Action Detail Modal
  hudHeading: '实时战斗状态 HUD',
  hudCursorTimeFmt: '游标 W {world}s / C {combat}s',
  hudCursorPinnedTag: '已定格',
  hudCursorResetBtn: '回到末尾',
  hudEnemyHpFmt: '生命 {hp} / {max}',
  hudEnemyStunFmt: '韧性 {cur} / {max}',
  hudEnemyWeakRemainFmt: '虚弱剩余 {sec}s',
  hudEnemyExecutable: '可处决',
  hudEnemyDead: '已击杀',
  hudTeamStaminaFmt: '团队耐力 {cur}/{max}',
  hudSwitchCdFmt: '切人 CD {ms}ms',
  hudSwitchReady: '切人就绪',
  hudFrontBadge: '前台',
  hudUltLabel: '绝技',
  hudReactorLabel: '反应釜',
  hudSharedReactorFmt: '共享釜 {val} (T{tier})',
  hudBuffCountFmt: '{n} 状态',
  hudRawScaleToggle: '底层刻度',
  hudRawScaleHint: '显示引擎原始仓库刻度与内部辅助槽',
  hudBuffExpandTitle: '点击展开或收起生效状态列表',
  hudBuffPermanent: '常驻',
  hudInternalTag: '内部',
  quickInsertTitleFmt: '{actor} · {ms}ms 就地插招',
  quickInsertLoading: '正在用引擎门控探测合法招式…',
  quickInsertLegalHeading: '当前合法可放动作',
  quickInsertUnavailableHeading: '暂不可用动作（{n}）',
  quickInsertChainSwitchBtnFmt: '满釜切入并发动奇袭：{skill} (@{ms}ms)',
  quickInsertAutoSwitchHintFmt: '自动配对切人指令 @{ms}ms',
  quickInsertSwitchBlockedFmt: '当前不可切人（{reason}），将自动顺延至 {ms}ms',
  quickInsertCancelSnapFmt: '吸附最早取消帧 F{frame}',
  quickInsertNoLegal: '当前时刻暂无可直接释放的合法招式',
  quickInsertClose: '关闭',
  actionModalTitleFmt: '{actor} · {skill} ({cmdId})',
  actionModalTotalDmg: '聚合跳字总伤',
  actionModalHitCount: '关联命中段数',
  actionModalStunRes: '削韧 / 谐振累积',
  actionModalHitsHeading: '逐段命中与四层乘区拆解',
  actionModalBuffsHeading: '起手生效状态',
  actionModalResourcesHeading: '期间资源与能量变动',
  actionModalRawDmgFmt: '原值 {val}',
  actionModalCastIdFmt: '施放 #{castId}',
  actionModalColHit: '击次',
  actionModalColTime: '时刻',
  actionModalColTarget: '目标',
  actionModalColSource: '来源',
  actionModalColBase: '倍率×面板',
  actionModalColDefRes: '防/抗',
  actionModalColTiers: '增/深/终',
  actionModalColCrit: '暴击',
  actionModalColPopup: '跳字',
  actionModalColDetail: '当刻',
  actionModalExpandHitBtn: '展开',
  actionModalCollapseHitBtn: '收起',
  actionModalHitPanelHeading: '当刻攻防面板',
  actionModalHitBuffsHeading: '攻方生效状态',
  actionModalHitTargetBuffsHeading: '目标生效状态',
  actionModalHitNoBuffs: '无生效状态',
  actionModalHitVitalsHeading: '目标血盾与韧性变化',
  actionModalHitResourcesHeading: '当击资源变化',
  actionModalHitParentFmt: '父来源：{source}',
  actionModalHitHpDeltaFmt: '生命 {before} → {after}',
  actionModalHitShieldDeltaFmt: '护盾 {before} → {after}',
  actionModalHitPoiseDeltaFmt: '韧性 {before} → {after} / {max}',
  actionModalJumpEventBtn: '定位事件 #{seq}',
  actionModalPageInfoFmt: '第 {page} / {totalPages} 页 · 共 {total} 条',
  actionModalPrevPageBtn: '上一页',
  actionModalNextPageBtn: '下一页',
  actionModalPageSizeAll: '全部',
  actionModalQuickEditHeading: '快速精修参数',
  actionModalJumpLedgerBtn: '跳至事件账本',
  actionModalDeleteBtn: '删除此指令',
  multiSelectBadgeFmt: '已多选 {n} 条指令（拖动整体平移）',
  multiSelectDeleteBtn: '批量删除',
  multiSelectClearBtn: '取消选择',

  // Phase B3: Timeline Visual Semantics
  timelineSwitchMarksToggle: '切人标记',
  legendTimeStop: '全局时停',
  legendUnswitchable: '禁切锁',
  legendOffFieldPoint: '最早脱手点',
  legendCycleSplit: '循环起点',
  cycleSplitSetHereBtn: '设此处为循环起点',
  cycleSplitLabelFmt: '循环起点 {sec}s',

  // Phase B4: Rotation Evaluation Modes
  rotModeLabel: '排轴目标口径',
  rotModeSingle: '单轮自由试算',
  rotModeRepeatable: '可循环单轮（跨轮自检）',
  rotModeOpeningCycle: '首轮 + 循环轮',
  rotModeKill: '有限血量击杀（TTK）',
  rotModeCarryReactorLabel: '跨轮结转个人反应釜',
  rotModeCycleStartLabel: '循环起点 (ms)',
  rotModeSustainableOk: '可持续循环',
  rotModeSustainableFail: '循环中断',
  rotModeLoopsVerifiedFmt: '已跨轮重放校验 {n} 轮',
  rotModeConvergedFmt: '第 {n} 轮状态收敛闭环',
  rotModeFirstFailFmt: '第 {loop} 轮首个异常：{cmd} ({reason})',
  rotModeResourceDeltasHeading: '单轮起末资源净变化',
  rotModeOpeningHeading: '启动轮 (Opening)',
  rotModeCycleHeading: '稳态循环轮 (Cycle)',
  rotModeHandoffOk: '尾部续跑衔接通过',
  rotModeHandoffFailFmt: '尾部续跑检出 {n} 处异常',
  rotModeKillSuccessFmt: '击杀耗时 {combat}s（墙钟 {world}s）',
  rotModeKillNotDeadFmt: '尚未击杀（已击杀 {killed}/{total} 目标）',
  rotModeKillLockOneHpWarn: '当前目标开启了「锁 1 血」，请关闭锁血以测算真实击杀耗时。',
  rotModeKillOverkillFmt: '有效总伤 {eff}（截断过量 {over}）',
  rotModeKillEffectiveDps: '有效击杀 DPS',

  // Phase B5: Single-Character Loadout Ranking & Team Catalyst Optimizer
  rankHeading: '单角色配装排行实验室（多核并行）',
  rankTargetCharLabel: '评测角色',
  rankMotiveRefineLabel: '动机共感档位',
  rankExpanded: '扩展混搭搜索',
  rankCoverageFmt: '套装布局 {layouts}/{possible}（去重后 {unique}）· 单项 {total} · 候选组合复评 {tested}/{count}',
  rankKeepCurrentRefine: '沿用当前共感',
  rankMainRarityLabel: '启示星级',
  rankRunBtn: '开始全量配装排行',
  rankRunningFmt: '多核并行评测中（{done}/{total}）…',
  rankCatMotive: '动机排行',
  rankCatSuit: '行装套装排行',
  rankCatMain: '启示排行',
  rankCatEnchant: '启示附记排行',
  rankColItem: '方案',
  rankColTeamDps: '全队 DPS',
  rankColTeamDelta: '全队增幅',
  rankColPersonalDelta: '个人伤害变化',
  rankColStatus: '自检状态',
  rankColAction: '操作',
  rankCurrentBadge: '当前',
  rankMixedBadge: '2+2',
  rankCycleBrokenBadge: '断循环',
  rankRejectBadgeFmt: '{n} 拒绝',
  rankApplyBtn: '应用',
  rankPreviewBtn: 'A/B',
  rankApplyCombinedBtn: '应用推荐组合',
  rankCombinedSummaryFmt: '推荐组合全队 DPS {dps}（{delta}）· 已选：{items}',
  rankMcVerifyBtn: 'Top-3 MC 复核',
  rankMcBadgeFmt: 'MC 均值 {mean} (P5–P95: {p5}–{p95})',
  rankEmptyHint: '固定当前队伍与排轴，一键并行评测该角色全部动机、套装、启示与 22 条附记的实战期望收益。',
  catOptHeading: '液银反应釜 · 催化剂全队一键择优',
  catOptRunBtn: '一键寻优催化剂组合',
  catOptRunning: '多核束搜索催化剂组合中…',
  catOptSummaryFmt: '最优组合全队 DPS {dps}（{delta}）· 功率 {power}/{cap} · 评估 {evals} 次 ({ms}ms)',
  catOptPowerFmt: '功率 {used}/{cap}',
  catOptApplyBtn: '载入此催化剂方案',
  catOptPreviewBtn: '送入 A/B 对照',
  catOptEmptyHint: '在「队内唯一 + 总功率预算 + 强化前置」硬约束下，基于当前排轴自动搜索最优全队催化剂分配。',

  // Phase B1 View 4: Local Snapshots & Plaza Hub
  warehouseHeading: '本地方案收藏库（浏览器持久化）',
  warehouseSaveTitlePlaceholder: '输入方案标题（如：假想实验满层 48s 循环）',
  warehouseSaveBtn: '保存当前方案',
  warehouseLoadBtn: '载入',
  warehouseDeleteBtn: '删除',
  warehousePinAbBtn: '设为 A/B 基准',
  warehouseEmpty: '暂未保存本地方案；可将常用配装与排轴收藏于浏览器本地 IndexedDB 随时对比复用。',
  warehouseRoadmapNote: '纯静态零后端本地持久化（IndexedDB）：支持快速/精确双模式玩家仓库、单队与深渊互斥双队寻优及多方案本地收藏。',

  // Phase C1
  oaToggleLabel: '进攻辅助 (-4%)',
  oaBadgeCompliant: '官方链合规',
  oaBadgeMismatchFmt: '首处不符 {cmd}（建议 {sug}）',
  oaCompareBtn: '对比进攻辅助基线',
  oaComparingBtn: '对比计算中…',
  oaCompareSummaryFmt: '手操 {manual} vs 进攻辅助 {assist}（手操 {pct}）',
  oaPreviewAssistBtn: 'A/B 预览辅助轴',
  macroInspectorHeading: '角色连招宏效率试算（实时引擎）',
  macroModeFull: '完整打完',
  macroModeSwapCancel: '合轴脱手',
  macroLoading: '正在计算连招宏效率…',
  macroColName: '连招宏',
  macroColRole: '定位',
  macroColDuration: '站场(s)',
  macroColDps: 'DPS',
  macroColScalePs: '倍率/s',
  macroColStunPs: '削韧/s',
  macroColResPs: '谐振/s',
  macroColUltPs: '回能/s',

  // Phase C2
  macroSearchHeading: '宏观整轮智能排轴（30–60s + 60FPS 微观压榨）',
  macroStrategyStandard: '标准整轮输出',
  macroStrategyBurstStun: '晕眩爆发留资源',
  macroStrategyAssist: '进攻辅助 (-4%)',
  macroQualityFast: '快速 (<4s)',
  macroQualityDeep: '深度 (<12s)',
  macroDurationLabel: '整轮目标时长',
  macroSwapBackToggle: '允许脱手后切回续段',
  macroCompactToggle: '自动 60FPS 取消帧压榨',
  macroRunBtn: '生成整轮智能排轴',
  macroStopBtn: '中止生成',
  macroProgressFmt: '阶段 {stage} · {done}/{total} · 已评估 {evals} 次（{ms} ms）',
  macroLiveBestFmt: '当前最优草稿：{label} · 循环 DPS {dps}',
  macroSummaryFmt: '共评估 {evals} 次 · 耗时 {ms} ms · 产出 {n} 套整轮候选',
  macroColTemplate: '战术方案',
  macroColRepDps: '循环 / 有效 DPS',
  macroColCycle: '循环闭环',
  macroColCompact: '压榨帧数',
  macroErNoteFmt: '{char}: 当前 {cur}% -> 需 ≥{req}%',
  macroEmptyHint: '点击「生成整轮智能排轴」，引擎将组合全队连招宏、合轴切人与破韧处决分支，并自动压榨至 60 FPS 合法帧。',
  macroNoEligibleFmt: '未找到达标排轴（已过滤 {n} 份未达标草案）：{reasons}',

  // Phase C3
  whTabBox: '玩家仓库',
  whTabSolver: '单队 / 深渊双队寻优',
  whTabSaved: '本地收藏方案',
  boxProfileLabel: '仓库存档',
  boxNewProfileBtn: '新建存档',
  boxDeleteProfileBtn: '删除存档',
  boxExportBtn: '导出 JSON',
  boxImportBtn: '导入 JSON',
  boxImportErrorFmt: '仓库 JSON 解析失败：{err}',
  boxModeQuick: '快速估测模式',
  boxModeExact: '精确逐件模式',
  boxSeedExactBtn: '由快速配置生成初始逐件实例',
  boxInitC0S1Btn: '一键初始化（全0命+全动机共感1）',
  boxImportSquadBtn: '同步当前工作台阵容',
  boxGlobalCapsHeading: '全局练度与装备统一档位',
  boxCapLevel: '角色等级',
  boxCapConst: '默认本性',
  boxCapSkill: '技能等级',
  boxCapMotiveRef: '动机共感',
  boxCapSuitStar: '行装星级',
  boxCapSuitLv: '行装等级',
  boxCapPower: '反应釜功率上限',
  boxOwnedCountFmt: '已持有 {chars} 名角色 · {motives} 动机 · {cats} 催化剂',
  boxDefaultProfileName: '默认仓库（0命1精）',
  boxNumberedProfilePrefix: '仓库',
  boxRenameProfileBtn: '重命名',
  boxRenameSaveBtn: '保存名称',
  boxSearchPlaceholder: '按名称搜索…',
  boxSelectAllBtn: '全选',
  boxClearAllBtn: '全不选',
  boxDuplicateInstanceBtn: '复制一份',
  boxTabChars: '角色',
  boxTabMotives: '动机',
  boxTabEquipment: '行装与启示',
  boxTabCatalysts: '反应炉催化剂',
  topbarMoreMenuBtn: '更多',
  rankingScopeBarLabel: '当前寻优计算口径',
  charTabGrowth: '养成与本性',
  charTabGear: '动机与行装',
  charTabStats: '面板与覆写',
  pickerOpenBtn: '图鉴选择',
  boxQuickEquipHeading: '统一套装与启示档位',
  boxExactMotivesHeading: '精确动机实例（跨队严格独占）',
  boxExactMainsHeading: '精确启示实例（4 槽附记 · 跨队独占）',
  boxExactSubsHeading: '精确行装单件实例（4 部位 · 跨队独占）',
  boxAddInstanceBtn: '新增实例',
  boxNoInstances: '当前尚无精确实例，可点击「由快速配置生成初始逐件实例」一键初始化或手动添加。',
  solverHeading: '本地仓库配队求解器（三阶段剪枝）',
  solverModeSingle: '单队 Top-K',
  solverModeDual: '深渊双队互斥（调和平均 DPS）',
  solverStageALabel: '上半 / 单队关卡',
  solverStageBLabel: '下半关卡（双队）',
  solverFull: '严格满配',
  solverPartial: '允许空槽',
  solverGaps: '缺件（M 动机、E 启示、S 行装）',
  solverEmpty: '未找到符合条件的队伍，请检查持有量和筛选条件。',
  solverLockOneHp: '非击杀模式锁血（1 HP）',
  solverKillRejectsLockHint: '击杀模式下已自动关闭锁血',
  solverShortfallFmt: '槽位缺口：{items}',
  solverPreApplyBlocked: '当前仓库库存或配装模式已不再满足该配队，已阻止应用，请重新求解。',
  solverFailurePrefix: '无解原因',
  boxLegacyImportNoticeFmt: '已迁移旧档（原档缺少字段：{fields}，均已保持为空，未自动虚构物品）。',
  solverRequireSustain: '强制每队至少 1 名生存位',
  solverOptimizeCats: '联动反应釜催化剂择优',
  solverRequiredChars: '必带角色',
  solverBannedChars: '禁用角色',
  solverRunBtn: '开始仓库配队寻优',
  solverStopBtn: '中止寻优',
  solverProgressFmt: '求解阶段 {stage} · {done}/{total} · 累计评估 {evals} 次（{ms} ms）',
  solverSummaryFmt: '粗排 {coarse} 队 -> 精排 {refined} 队 · 评估 {evals} 次 · 耗时 {ms} ms',
  solverHarmonicMeanFmt: '双队调和平均 DPS {hmean}（总和 {sum}）',
  solverExclusivityOk: '跨队角色/装备/催化剂 0 复用已验',
  solverLoadTeamBtn: '载入到工作台',
  solverLoadTeamABtn: '载入 A 队',
  solverLoadTeamBBtn: '载入 B 队',
  solverUpgradeHintsHeading: '性价比养成升级提示',
  solverIdleReplaceHeading: '低贡献位替换对照',
  solverIdleSwapFmt: '替换 {from} → {to}',
  solverEmptyHint: '在「玩家仓库」确认持有角色与练度后，点击「开始仓库配队寻优」自动计算最优单队或深渊互斥双队。',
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

  closeBtn: '关闭',
  exportCardBtn: '导出长图',
  exportModalTitle: '练度与排轴长图导出（1200px @2x PNG）',
  exportThemeDark: '暗色主题',
  exportThemeLight: '亮色主题',
  exportIncludeFooterLabel: '附带 MC 区间 / 轨迹指纹与分享码页脚',
  exportDownloadPngBtn: '下载高清 PNG',
  exportDownloadedToast: '已开始下载 PNG',
  exportCopyShorthandBtn: '复制社区排轴速记',
  exportCopyCodeBtn: '复制 SP1 分享码',
  exportCopiedToast: '已复制',
  exportShorthandLabel: '社区文本速记预览（可直接粘贴至攻略 / 论坛）',
  exportGoldBreakdownLabel: '全队造价（金数）',
  exportLimitedGoldShort: '限',
  exportStandardGoldShort: '常',
  exportActionsSummaryLabel: '受理指令 / 切人',
  exportTimelineStripTitle: '紧缩时间轴缩略轨',
  exportDeterministicBadge: '确定性口径',
  exportWatermarkNote: '白银之城 Wiki 战斗排轴模拟器 · 静态数据与双时钟引擎推演',
  equipSuitLabel: '套装',
  reactorPanelTitle: '反应炉',
  whTabPlaza: '精选排轴广场',
  plazaIntro: '所有精选轴均在浏览器本地实时按当前引擎版本重算 DPS，绝不展示过期截图数据。',
  plazaRecomputingBadge: '实时重算中…',
  plazaLiveVerifiedBadge: '当前版本实时重算',
  plazaFilterChar: '包含角色',
  plazaFilterElement: '属性',
  plazaFilterStage: '关卡环境',
  plazaFilterMode: '排轴模式',
  plazaFilterAll: '全部',
  plazaModeAssist: '进攻辅助(-4%)',
  plazaMaxTotalGoldFmt: '总金上限 ≤ {n}',
  plazaMaxLimitedGoldFmt: '限定金上限 ≤ {n}',
  plazaEmptyMatch: '当前筛选条件下暂无匹配的精选排轴，请放宽金数或角色筛选。',
  plazaLiveDpsLabel: '实时 DPS',
  warehouseImportCodePlaceholder: '粘贴 SP1- 分享码、#s= 短链或 JSON 快速导入…',
  warehouseImportCodeBtn: '解码载入',
  warehouseAuthorPlaceholder: '作者（可选）',
  warehouseTagsPlaceholder: '标签（逗号分隔，如：循环轴,低金）',
  warehouseNotePlaceholder: '备注说明（可选）',
  warehouseOverwriteBtn: '覆盖更新',
  notesOpenBtn: '机制边界说明',
  notesDialogTitle: '机制边界、数据覆盖率与实机待校准清单',
  notesDialogIntro: '本页透明公示当前静态战斗数据包覆盖情况，以及仍待实机录屏校准的 R01–R05 细节边界。',
  notesCoverageTitle: '当前数据包覆盖与保真度统计',
  notesPlayableCharsLabel: '可操作角色',
  notesEnemiesLabel: '已建档敌人',
  notesFidelityBreakdownLabel: '角色保真层级',
  notesCompiledAttacksLabel: '已编译攻击段',
  notesAnomalousAttacksLabel: '异常倍率护栏项',
  notesUnresolvedAttacksLabel: '未解析引用项',
  notesAnomalyExplainFmt: '当前共检测到 {anomalous} 条异常高倍率字段已加装安全护栏，{unresolved} 条冷门引用段暂未直接映射，不影响常规排轴计算。',
  notesCalibrationHeading: '待实机录屏校准清单（R01–R05）',
  notesStatusToggleReady: '已提供可切换开关',
  notesStatusPendingCapture: '待实机录屏校准',
  notesNoindexStatusNote: '提示：在完成实机录屏逐帧校准前，本工具保持试运行直链开放状态（未纳入搜索引擎公开索引）。',
  deepLinkCharTestBuild: '在战斗模拟器中测试练度 ↗',
  deepLinkCharMacros: '查看角色标准连招宏 ↗',
  deepLinkEnemyTarget: '作为目标载入战斗模拟器 ↗',
  deepLinkOpenFromReactor: '导入战斗模拟器实战测算 ↗',
  wikiDetailLinkLabel: '图鉴',

  timelineRulerWorldCombat: '世界/战斗(s)',
  timelineRulerFrame: '帧数',
  canvasDamageShort: '伤害',
  canvasShieldShort: '护盾',
  timelineSummonMetaFmt: '{spawned} 召 · {ticks} 跳',
  exportClockEngineTickShort: '引擎步进',
  exportClockIdeal60Short: '理想 60Hz',
  exportCombatSecFmt: '{sec}s 战斗',
  exportLoopDpsFmt: '循环：{dps} DPS',
  exportTtkFmt: '击杀耗时：{sec}s',
  exportHitsFmt: '{n} 击',
  exportSwRejFmt: '{sw} 切人 · {rej} 拒绝',
  exportPendingRunNote: '待运算',
  exportSeedLabel: '种子',
  exportCritPolicyLabel: '暴击口径',
  exportPackLabel: '数据包',
  exportCodeLabel: '分享码',
  exportMcRangeFmt: '蒙特卡洛 ({n}次)：P5 {p5} · 中位 {med} · P95 {p95} DPS',
  exportStatAtkShort: '攻击',
  exportStatCrShort: '暴击',
  exportStatCdShort: '暴伤',
  exportStatErShort: '充能',
  exportBrandHeaderFmt: '白银之城 Wiki · {title} · 版本 {build}',
  analyticsOpenRankingBtn: '前往排行与寻优 ↗',
  energyBarLabel: '反应釜',
  liquidBarLabel: '绝技',
  cmdCountUnitFmt: '{n} 条指令',
  macroCandMetaFmt: '{cmds} 指令 · {sw} 切人 · {sec}s',
  critPolicyForcedNonCrit: '强制不暴击',
  critPolicyForcedCrit: '强制暴击',
  critPolicyExpected: '期望暴击',
  critPolicyRng: '随机抽样',

  ariaQuickSummary: '快速摘要',
  ariaWorkbenchViews: '工作台视图',
  ariaGlobalControls: '全局工作台控制',
  ariaFrameNudge: '帧微调',
  ariaZoomControls: '缩放控制',
  ariaTimelineLegend: '时间轴图例',
  ariaEventFilters: '事件筛选',
  ariaMacroStrategy: '排轴策略',
  ariaTimelineControls: '时间轴模拟控制',
  buildTagFmt: '版本 {build}',
  targetCountUnitFmt: '{n} 个目标',
  resLedgerTopCapFmt: '（仅显示前 {n} 条）',
  optBeamTopFmt: '前 {n}',
  optIncompleteFallback: '未完成',
  rankMcRunningShort: '蒙特卡洛计算中…',
  rankOkBadge: '通过',
  boxUnknownError: '未知错误',
  listSeparator: '、',
  tierShortFmt: '{n}阶',
  toolbarFpsSummaryFmt: '{clock} · {fps} 帧/秒',
  exportGoldUnitFmt: '{n}金',
  exportFpsUnitFmt: '{fps} 帧/秒',
  detailAtkShort: '攻方',
  detailTargetVulnShort: '目标易伤',
  detailTargetRedShort: '目标减伤',
  detailTargetLessShort: '目标减免',
  detailTargetFinalRedShort: '目标终伤减免',
  detailPenShort: '穿透',
  detailResShort: '抗性',
  detailResPenShort: '谐振穿',
  detailResResShort: '谐振抗',
  detailRouteHeal: '治疗',
  detailRouteNormal: '常规直伤',
  detailRoutePursuit: '追击直伤',
  detailRouteResInstant: '谐振即时伤',
  detailRouteResDot: '谐振持续伤',
  detailRouteTrue: '真实伤害',
  detailIgnoreDefShort: '无视防御',
  detailPursuitLvCoeff: '追击等级系数',
  detailResLvCoeff: '谐振等级系数',
  detailStacksUnitFmt: '×{n} 层',
  detailCritTag: '暴击',
  detailNonCritTag: '未暴击',
  detailCritShort: '暴击',
  detailNonBreakShort: '破势',
  detailShieldAbsorbShort: '护盾抵扣',
  detailOverkillShort: '过量伤害',
  detailLockedOneHpNote: '触发锁 1 血保护',
  detailSkillLvFmt: '技能 Lv.{lv}',
  resGaugeContribLabel: '各角色灌槽量 / 占比',
  resBlendedLvLabel: '加权等级',
  resBlendedAtkLabel: '加权攻击力',
  resBlendedT2Label: '加权伤害加成（第二层）',
  resBlendedT3Label: '加权伤害加深（第三层）',
  resBlendedElemPenLabel: '加权元素穿透',
  resBlendedResPenLabel: '加权谐振抗性穿透',
  resBlendedT4Label: '加权最终伤害（第四层）',
  resBlendedResCritLabel: '加权谐振暴击率 / 倍率',
  statAllDmg: '全伤',
  statElemDmgFmt: '{elem}伤',
  statDeepen: '加深',
  statFinalDmg: '终伤',
  statIgnoreDef: '无视防御',
  statNonBreak: '破势',
  statBreakCoeff: '破韧系数',
  statBreakExploit: '击破增势',
  statResPen: '谐振穿透',
  statUltDmg: '绝技增伤',
  statResCritRate: '谐振暴击',
  statResCritPair: '谐振暴击/暴伤',
  statResEff: '谐振效率',
  statLiquidAbsorb: '永液吸收',
  statHealOut: '治疗加成',
  panelOverridesAdvSummary: '进阶乘区覆盖',
  statUnitPts: '(点)',
  presetPctModLabel: '样例百分比修正',
  presetFlatModLabel: '样例固定值修正',
  presetRateModLabel: '样例乘区修正',
  overrideCountFmt: '覆盖 {n} 项',
  extraModCountFmt: '额外增益 {n} 项',
  initialTagCountFmt: '初始标签 {n} 项',
  equipMixCountFmt: '混搭 ({n}/4)',
  manualOverrideBadge: '手填覆盖',
  equipCustomMixOpt: '自定义混搭（展开槽位编辑）',
  motiveSameEffectSuffix: '（同效款）',
  motiveRefineLabelFmt: '{name}（R{r}）：',
  motiveMetaLineFmt: '编号 #{id} · 突破 0–{maxBreak} · 精炼 1–{maxRefine}',
  cmdParamInvalidBadge: '参数有误',
  cmdDistanceCmLabel: '直线距离 (cm)',
  cmdHorizDistanceCmLabel: '水平距离 (cm)',
  cmdPreDefuseLabel: '输入时处于预化解',
  enemyTypeDummy: '木桩',
  enemyTypeBoss: '首领',
  enemyTypeElite: '精英',
  enemyTypeNormal: '常规',
  enemyShortResRes: '谐振抗',
  enemyShortResThr: '谐振阈值',
  enemyShortMaxStun: '破韧上限',
  enemyDataShort: '资料',
  enemyAutoPlaceholder: '自动',
  enemyTargetSlotDefaultFmt: '副目标 {n}',
  enemyMoveClashTag: ' [拼刀]',
  enemyMovePoiseTag: ' [破绽]',
  enemyPickerSubFmt: 'Lv.{lv} · 韧性 {stun} · 阈值 {thr}',
  macroEditBuffRefresh: '补增益',
  macroEditSwapBack: '脱手回切',
  macroEditPreBreakSwap: '破韧前切入',
  macroEditPostBreakExec: '破韧后处决',
  macroEditRetimedUlt: '绝技挪位',
  macroEditTrimmedUlt: '删减绝技',
  macroTryEnergyGearLabel: '缺能时尝试更换附记或互换催化剂',
  macroGearChangedBadge: '已调整配装',
  macroRejectedDraftsHeading: '未达标草稿与原因',
  notesR01Title: '30 / 60 / 120 FPS 逐帧偏差',
  notesR01Desc: '引擎步进模式已严格复现子步与截断，但各高帧率下的实机取消窗口边缘仍需录屏校验。',
  notesR02Title: '攻速属性对技能动作缩放',
  notesR02Desc: '默认关闭（0% 攻速缩放）；可在顶部工具栏主动开启并设置额外攻速百分比以预览缩放效果。',
  notesR03Title: '跳字取整与实扣血边界',
  notesR03Desc: '当前跳字按静态公式向上取整、实扣血保留高精度小数，跨整数临界点待实机大样本核对。',
  notesR04Title: '卡肉顿帧期间 Buff 与冷却分离',
  notesR04Desc: '当前严格执行双时钟分离（Buff 走 Clock 1，动作走 Clock 2），极限连招顿帧待实机录像复核。',
  notesR05Title: '多人混合谐振溢出归属',
  notesR05Desc: '当前默认“触发者归属”，支持在高级开关切换为“最大贡献者归属”以对比结转面板差异。',
  reactorEquippedBadge: '已装备',
  reactorOnSummaryFmt: '已启用 · {count} 枚 · {power}/{cap} 功耗',
  reactorPowerShortFmt: '功耗 {power}',
  rotModeTeamActor: '全队',
  rotModeTeamStamina: '团队耐力',
  rotModeDmgFmt: '总伤 {dmg}',
  rotModeDpsFmt: '{dps} 秒伤',
  rotModeTtkShortFmt: '击杀 {sec}s',
  hudCompactHpFmt: '生命 {pct}% · {actor}',
  boxStatLvShort: '等级',
  boxStatConstShort: '本性',
  boxStatSkillShort: '技能',
  boxStatRefineShort: '共感',
  quickInsertCdFmt: '冷却 {sec}s',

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
    REJ_6_POSTURE_OR_DEFUSE_GATE: '需在预化解窗口内施放',
    REJ_7_EXTRA_STATE_MISMATCH: '缺少派生状态或技能入口',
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
  presetGroupPractical: 'Practical Templates (Squads & Loops)',
  presetGroupMechanics: 'Mechanics Presets (Gates & Audits)',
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
  reactorPowerUsedFmt: 'Team Reactor Power {used} / {max}',
  reactorPowerCapLabel: 'World Level Power Cap',
  reactorPowerUnlimited: 'Unlimited (Sandbox)',
  reactorPowerWlFmt: 'World Lv.{wl} (Cap {max})',
  reactorNextSlotCostFmt: 'Next slot +{cost} power',
  reactorPowerExceededHint: 'Insufficient remaining team power; remove another catalyst or raise cap',
  reactorMissingPrereqBadge: 'Missing Core Prereq',
  reactorEquippedElsewhereHint: 'Catalysts equipped by teammates are hidden (unique per team)',

  stagePresetHeading: 'Practical Stage Presets & Environment',
  stagePresetSelectLabel: 'Stage Preset',
  stagePresetCustom: 'Custom Target (No Stage Preset)',
  stageGroupFeatured: 'Featured Benchmarks & Thought Experiment Max',
  stageGroupBrainstorm: 'Brainstorm (Endgame Rooms)',
  stageGroupLongterm: 'Ongoing Project',
  stageEnvHeading: 'Stage Environment Modifiers',
  stageEnvAtkPctLabel: 'Stage Team ATK Bonus (%)',
  stageEnvInitUltLabel: 'Start with Full Ultimate Charge',
  stageEnvRoomAffixLabel: 'Stage Room Affix',
  stageEnvRoomAffixNone: 'No Room Affix',
  stageDummyMoveShellHint: 'This stage uses the standard target move shell while loading exact stage HP, DEF, RES, Stun, and Resonance thresholds.',
  stageSourceArchetypeFmt: 'Source archetype #{id} (move shard unavailable; using stat-matched dummy move shell)',

  panelInspectBtnHint: 'Click to inspect exact per-source stat breakdown',
  panelModalTitleFmt: '{actor} · {attr} Stat Provenance',
  panelModalFormulaLabel: 'Formula',
  panelModalFinalValue: 'Exact Raw Stat',
  panelModalDisplayFloor: 'In-Game Floor Display',
  panelModalGroupBase: 'Base Stats (Character + Motive)',
  panelModalGroupPct: 'Percentage Pool',
  panelModalGroupFlat: 'Flat Additive Pool',
  panelModalGroupRate: 'Direct Rate / Stat Sources',
  panelModalNoSources: 'No source entries recorded',
  panelModalClose: 'Close',

  panelTabResources: 'Resource Ledger',
  resLedgerFilterActorAll: 'All Characters',
  resLedgerFilterPoolAll: 'All Pools',
  resLedgerPoolLiquid: 'Ultimate Charge (Permanent Liquid)',
  resLedgerPoolPersonal: 'Personal Reactor Energy',
  resLedgerPoolShared: 'Shared Team Reactor',
  resLedgerColTime: 'Time',
  resLedgerColPool: 'Pool',
  resLedgerColRecipient: 'Recipient / Actor',
  resLedgerColSource: 'Source',
  resLedgerColRawMult: 'Raw × Mult',
  resLedgerColApplied: 'Net Delta',
  resLedgerColBalance: 'Balance',
  resLedgerEmpty: 'No resource gain or deduction entries recorded in this run',

  panelTabContribution: 'Contribution',
  contribTeamTotalDmg: 'Team Total DMG',
  contribTeamDps: 'Team DPS',
  contribTeamStunWindow: 'Break Window DMG / Time',
  contribTeamResonance: 'Resonance DMG / Gauge',
  contribExcludeStunToggle: 'Exclude Break Window',
  contribActionModeShare: 'Share (%)',
  contribActionModeRate: 'Rate (/s)',
  contribExportCsvBtn: 'Export CSV',
  contribExportAbCsvBtn: 'Export A/B CSV',
  contribDirectShort: 'Direct',
  contribResShort: 'Res.',
  contribTotalStunShort: 'Stun',
  contribTotalGaugeShort: 'Gauge',
  contribColCharacter: 'Character',
  contribColFieldSec: 'Field Time',
  contribColDamage: 'Damage (Direct / Res.)',
  contribColShare: 'Share',
  contribColDps: 'Field DPS',
  contribColStun: 'Stun / Rate',
  contribColResonance: 'Res. Gauge',
  contribColErMin: 'Min ER% (Single / Loop)',
  contribActionHeadingFmt: '{actor} · Per-Action Breakdown',
  contribColAction: 'Action / Source',
  contribColCasts: 'Casts / Hits',
  contribColRateOrShare: 'Share / Rate',
  contribErSingleShort: '1-Rot',
  contribErLoopShort: 'Loop',
  contribErCurrentShort: 'Now',
  contribErImpossible: 'Impossible',
  contribErUnused: 'No Ult Cast',
  contribErShortBadge: 'ER Short',
  contribEmpty: 'Run a valid rotation to view character and action contribution analytics.',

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
  abBaselineLabel: 'Baseline A',
  abActiveLabel: 'Active B',
  abComparePinnedLabel: 'Baseline A vs B',
  abExportCsvBtn: 'Export A/B CSV',
  abWindowSameFmt: 'Aligned Window: {sec}s (Weak window A {stunA}s / B {stunB}s)',
  abWindowCommonFmt: 'Different durations (A {durA}s / B {durB}s), Common 0–{common}s: DMG A {dmgA} → B {dmgB} ({deltaDmg}), DPS {dpsA} → {dpsB} ({deltaDps})',
  abPresenceOnlyA: 'Only in A',
  abPresenceOnlyB: 'Only in B',
  abAbsentShort: 'Absent',
  abSectionActors: 'Character & Damage Share Comparison',
  abSectionActions: 'Per-Action Aligned Comparison',
  abSectionTargets: 'Per-Target Comparison',
  abSectionResources: 'Resource Pool Comparison (Ult Liquid / Reactor)',
  abSectionBuffs: 'Buff Coverage Comparison',
  abSectionResonance: 'Resonance by Element',
  abSectionResonanceProcs: 'Resonance Round-by-Round',
  abColEntity: 'Item',
  abColA: 'Baseline A',
  abColB: 'Active B',
  abColDelta: 'Delta (B−A)',
  abColShare: 'Share (A / B / Δ)',
  abColHits: 'Hits (A / B / Δ)',
  abColTimeCov: 'Time Cov (A / B / Δ)',
  abColHitCov: 'Hit Cov (A / B / Δ)',
  abColDmgCov: 'DMG Cov (A / B / Δ)',
  abColGainSpend: 'Gain / Spend (A → B)',
  abColEndBalance: 'End Balance (A / B / Δ)',
  abColProcsStrikes: 'Procs / Strikes (A / B / Δ)',
  abColRound: 'Target · Element · Round',
  abColOwner: 'Owner (A → B)',
  abColBlendedAtk: 'Blended ATK (A / B / Δ)',
  abDeltaStun: 'Delta Stun',
  abDeltaResonance: 'Delta Resonance DMG',
  abDeltaResProcs: 'Delta Resonance Procs',
  abNoRows: 'No entries in either run.',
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
  optObjKillTime: 'Finite-HP Shortest Kill (TTK)',
  optObjRepeatableDps: 'Repeatable Loop DPS (Sustainable)',

  // Phase B1: 4-View Workbench Navigation & Squad Reorder
  viewTabBuild: 'Build Workbench',
  viewTabTimeline: 'Rotation Timeline',
  viewTabRanking: 'Ranking & Optimizer',
  viewTabWarehouse: 'Library & Plaza',
  viewLoading: 'Loading workbench view…',
  slotMoveLeftBtn: 'Move Earlier',
  slotMoveRightBtn: 'Move Later',
  slotPositionBadgeFmt: 'Slot {n}',
  buildViewQuickRankHeading: 'Single-Character Loadout Ranking (Quick Foldout)',
  inspectorDrawerOpenBtn: 'Commands / DSL',
  inspectorDrawerCloseBtn: 'Hide Drawer',

  // Phase B2: Live Combat HUD, On-Lane Legal Insert & Action Detail Modal
  hudHeading: 'Live Combat HUD',
  hudCursorTimeFmt: 'Cursor W {world}s / C {combat}s',
  hudCursorPinnedTag: 'Pinned',
  hudCursorResetBtn: 'End of Run',
  hudEnemyHpFmt: 'HP {hp} / {max}',
  hudEnemyStunFmt: 'Poise {cur} / {max}',
  hudEnemyWeakRemainFmt: 'Weak {sec}s left',
  hudEnemyExecutable: 'Executable',
  hudEnemyDead: 'Defeated',
  hudTeamStaminaFmt: 'Stamina {cur}/{max}',
  hudSwitchCdFmt: 'Switch CD {ms}ms',
  hudSwitchReady: 'Switch Ready',
  hudFrontBadge: 'Front',
  hudUltLabel: 'Ult',
  hudReactorLabel: 'Reactor',
  hudSharedReactorFmt: 'Shared {val} (T{tier})',
  hudBuffCountFmt: '{n} Buffs',
  hudRawScaleToggle: 'Raw Scale',
  hudRawScaleHint: 'Show raw engine depot values & internal helper gauges',
  hudBuffExpandTitle: 'Click to expand or collapse active buffs',
  hudBuffPermanent: 'Perm',
  hudInternalTag: 'INT',
  quickInsertTitleFmt: '{actor} · Insert at {ms}ms',
  quickInsertLoading: 'Probing legal actions through engine gates…',
  quickInsertLegalHeading: 'Legal Actions Now',
  quickInsertUnavailableHeading: 'Unavailable ({n})',
  quickInsertChainSwitchBtnFmt: 'Full Reactor Chain Switch: {skill} (@{ms}ms)',
  quickInsertAutoSwitchHintFmt: 'Auto-pairs switch @{ms}ms',
  quickInsertSwitchBlockedFmt: 'Switch blocked ({reason}); auto-shifts to {ms}ms',
  quickInsertCancelSnapFmt: 'Snaps to earliest cancel F{frame}',
  quickInsertNoLegal: 'No immediately legal skills at this timestamp',
  quickInsertClose: 'Close',
  actionModalTitleFmt: '{actor} · {skill} ({cmdId})',
  actionModalTotalDmg: 'Aggregated Popup DMG',
  actionModalHitCount: 'Attributed Hits',
  actionModalStunRes: 'Poise / Resonance',
  actionModalHitsHeading: 'Per-Hit 4-Tier Multiplier Breakdown',
  actionModalBuffsHeading: 'Active Buffs at Cast',
  actionModalResourcesHeading: 'Resource & Energy Ledger Entries',
  actionModalRawDmgFmt: 'Unrounded {val}',
  actionModalCastIdFmt: 'Cast #{castId}',
  actionModalColHit: 'Hit',
  actionModalColTime: 'Time',
  actionModalColTarget: 'Target',
  actionModalColSource: 'Source',
  actionModalColBase: 'Base',
  actionModalColDefRes: 'DEF/RES',
  actionModalColTiers: 'T2/T3/T4',
  actionModalColCrit: 'Crit',
  actionModalColPopup: 'Popup',
  actionModalColDetail: 'Moment',
  actionModalExpandHitBtn: 'Details',
  actionModalCollapseHitBtn: 'Hide',
  actionModalHitPanelHeading: 'Moment Stats Snapshot',
  actionModalHitBuffsHeading: 'Attacker Active Buffs',
  actionModalHitTargetBuffsHeading: 'Target Active Buffs',
  actionModalHitNoBuffs: 'No active buffs',
  actionModalHitVitalsHeading: 'Target HP / Shield / Poise Delta',
  actionModalHitResourcesHeading: 'Per-Hit Resource Changes',
  actionModalHitParentFmt: 'Parent: {source}',
  actionModalHitHpDeltaFmt: 'HP {before} → {after}',
  actionModalHitShieldDeltaFmt: 'Shield {before} → {after}',
  actionModalHitPoiseDeltaFmt: 'Poise {before} → {after} / {max}',
  actionModalJumpEventBtn: 'Event #{seq}',
  actionModalPageInfoFmt: 'Page {page} / {totalPages} · {total} total',
  actionModalPrevPageBtn: 'Prev',
  actionModalNextPageBtn: 'Next',
  actionModalPageSizeAll: 'All',
  actionModalQuickEditHeading: 'Quick Parameter Edits',
  actionModalJumpLedgerBtn: 'Jump to Ledger',
  actionModalDeleteBtn: 'Delete Command',
  multiSelectBadgeFmt: '{n} commands selected (drag to shift together)',
  multiSelectDeleteBtn: 'Delete Selected',
  multiSelectClearBtn: 'Clear Selection',

  // Phase B3: Timeline Visual Semantics
  timelineSwitchMarksToggle: 'Switch Marks',
  legendTimeStop: 'Time Stop',
  legendUnswitchable: 'Switch Lock',
  legendOffFieldPoint: 'Earliest Off-Field',
  legendCycleSplit: 'Cycle Start',
  cycleSplitSetHereBtn: 'Set Cycle Start Here',
  cycleSplitLabelFmt: 'Cycle Start {sec}s',

  // Phase B4: Rotation Evaluation Modes
  rotModeLabel: 'Rotation Mode',
  rotModeSingle: 'Single Pass',
  rotModeRepeatable: 'Repeatable Loop',
  rotModeOpeningCycle: 'Opening + Cycle',
  rotModeKill: 'Finite-HP Kill (TTK)',
  rotModeCarryReactorLabel: 'Carry Personal Reactor Across Loops',
  rotModeCycleStartLabel: 'Cycle Start (ms)',
  rotModeSustainableOk: 'Sustainable',
  rotModeSustainableFail: 'Loop Broken',
  rotModeLoopsVerifiedFmt: '{n} loop(s) verified',
  rotModeConvergedFmt: 'State converged at loop {n}',
  rotModeFirstFailFmt: 'Loop {loop} first failure: {cmd} ({reason})',
  rotModeResourceDeltasHeading: 'Single-Loop Resource Net Deltas',
  rotModeOpeningHeading: 'Opening Segment',
  rotModeCycleHeading: 'Steady Cycle Segment',
  rotModeHandoffOk: 'Tail Handoff Verified',
  rotModeHandoffFailFmt: 'Tail handoff flagged {n} issue(s)',
  rotModeKillSuccessFmt: 'TTK {combat}s (Wall {world}s)',
  rotModeKillNotDeadFmt: 'Target Alive ({killed}/{total} defeated)',
  rotModeKillLockOneHpWarn: 'Disable "Lock 1 HP" on target to evaluate finite-HP Time-to-Kill.',
  rotModeKillOverkillFmt: 'Effective {eff} (Overkill {over} truncated)',
  rotModeKillEffectiveDps: 'Effective Kill DPS',

  // Phase B5: Single-Character Loadout Ranking & Team Catalyst Optimizer
  rankHeading: 'Single-Character Loadout Ranking Lab (Multi-Core)',
  rankTargetCharLabel: 'Character',
  rankMotiveRefineLabel: 'Motive Refine',
  rankExpanded: 'Extended mixed sets',
  rankCoverageFmt: 'Layouts {layouts}/{possible} ({unique} unique) · Items {total} · Combinations tested {tested}/{count}',
  rankKeepCurrentRefine: 'Keep Current',
  rankMainRarityLabel: 'Epiphany Rarity',
  rankRunBtn: 'Run Full Loadout Ranking',
  rankRunningFmt: 'Evaluating in parallel ({done}/{total})…',
  rankCatMotive: 'Motives',
  rankCatSuit: '4pc / 2+2 Suits',
  rankCatMain: 'Epiphanies',
  rankCatEnchant: 'Enchants (22)',
  rankColItem: 'Candidate',
  rankColTeamDps: 'Team DPS',
  rankColTeamDelta: 'Team Δ%',
  rankColPersonalDelta: 'Personal Δ%',
  rankColStatus: 'Check',
  rankColAction: 'Action',
  rankCurrentBadge: 'Current',
  rankMixedBadge: '2+2',
  rankCycleBrokenBadge: 'Loop Break',
  rankRejectBadgeFmt: '{n} Rej',
  rankApplyBtn: 'Apply',
  rankPreviewBtn: 'A/B',
  rankApplyCombinedBtn: 'Apply Recommended Loadout',
  rankCombinedSummaryFmt: 'Recommended DPS {dps} ({delta}) · {items}',
  rankMcVerifyBtn: 'Verify Top-3 (MC)',
  rankMcBadgeFmt: 'MC Mean {mean} (P5–P95: {p5}–{p95})',
  rankEmptyHint: 'Evaluates all compatible motives, suits, epiphanies, and 22 enchants for one character in parallel under the active squad and rotation.',
  catOptHeading: 'Liquid Silver Reactor · Team Catalyst Optimizer',
  catOptRunBtn: 'Optimize Team Catalysts',
  catOptRunning: 'Searching catalyst allocations across workers…',
  catOptSummaryFmt: 'Best DPS {dps} ({delta}) · Power {power}/{cap} · {evals} evals ({ms}ms)',
  catOptPowerFmt: 'Power {used}/{cap}',
  catOptApplyBtn: 'Apply Allocation',
  catOptPreviewBtn: 'Preview A/B',
  catOptEmptyHint: 'Beam-searches optimal team-wide catalyst assignments under uniqueness, team power budget, and core prerequisite constraints.',

  // Phase B1 View 4: Local Snapshots & Plaza Hub
  warehouseHeading: 'Local Saved Builds & Rotations (Browser Storage)',
  warehouseSaveTitlePlaceholder: 'Title (e.g. Hypothetical Exp 48s Loop)',
  warehouseSaveBtn: 'Save Current',
  warehouseLoadBtn: 'Load',
  warehouseDeleteBtn: 'Delete',
  warehousePinAbBtn: 'Pin as A/B',
  warehouseEmpty: 'No saved snapshots yet. Save frequent squads & rotations into browser IndexedDB for one-click reuse and A/B comparison.',
  warehouseRoadmapNote: 'Zero-backend local persistence (IndexedDB): Quick & Exact player warehouse, single-team & Abyss dual-team mutually exclusive solver, and saved rotation library.',

  // Phase C1
  oaToggleLabel: 'Offensive Assist (-4%)',
  oaBadgeCompliant: 'Forward Chain OK',
  oaBadgeMismatchFmt: 'Mismatch @ {cmd} (suggest {sug})',
  oaCompareBtn: 'Compare vs Assist Baseline',
  oaComparingBtn: 'Comparing…',
  oaCompareSummaryFmt: 'Manual {manual} vs Assist {assist} ({pct})',
  oaPreviewAssistBtn: 'Preview Assist A/B',
  macroInspectorHeading: 'Character Combo Macro Efficiency (Live Engine)',
  macroModeFull: 'Full Anim',
  macroModeSwapCancel: 'Swap-Cancel',
  macroLoading: 'Evaluating combo macros…',
  macroColName: 'Macro',
  macroColRole: 'Role',
  macroColDuration: 'Field(s)',
  macroColDps: 'DPS',
  macroColScalePs: 'Scale/s',
  macroColStunPs: 'Stun/s',
  macroColResPs: 'Res/s',
  macroColUltPs: 'Ult/s',

  // Phase C2
  macroSearchHeading: 'Whole-Rotation Macro Smart Search (30–60s + 60FPS Micro Compaction)',
  macroStrategyStandard: 'Standard Cycle',
  macroStrategyBurstStun: 'Hold Burst for Stun',
  macroStrategyAssist: 'Offensive Assist (-4%)',
  macroQualityFast: 'Fast (<4s)',
  macroQualityDeep: 'Deep (<12s)',
  macroDurationLabel: 'Target Cycle',
  macroSwapBackToggle: 'Allow Swap-Back Follow-up',
  macroCompactToggle: 'Auto 60FPS Cancel Compaction',
  macroRunBtn: 'Generate Full Rotation',
  macroStopBtn: 'Stop Search',
  macroProgressFmt: 'Stage {stage} · {done}/{total} · {evals} evals ({ms} ms)',
  macroLiveBestFmt: 'Best draft: {label} · Cycle DPS {dps}',
  macroSummaryFmt: '{evals} evals · {ms} ms · {n} candidate(s)',
  macroColTemplate: 'Tactical Plan',
  macroColRepDps: 'Cycle / Eff. DPS',
  macroColCycle: 'Loop Closure',
  macroColCompact: 'Compacted',
  macroErNoteFmt: '{char}: {cur}% -> need ≥{req}%',
  macroEmptyHint: 'Run whole-rotation search to compose legal multi-character macros, coaxial swaps, break execute branches, and 60 FPS frame compaction.',
  macroNoEligibleFmt: 'No eligible rotation found ({n} draft(s) rejected): {reasons}',

  // Phase C3
  whTabBox: 'Player Box',
  whTabSolver: 'Single / Dual-Team Solver',
  whTabSaved: 'Saved Rotations',
  boxProfileLabel: 'Box Profile',
  boxNewProfileBtn: 'New Profile',
  boxDeleteProfileBtn: 'Delete Profile',
  boxExportBtn: 'Export JSON',
  boxImportBtn: 'Import JSON',
  boxImportErrorFmt: 'Box JSON import failed: {err}',
  boxModeQuick: 'Quick Estimation',
  boxModeExact: 'Exact Per-Piece',
  boxSeedExactBtn: 'Seed Exact Instances from Quick Box',
  boxInitC0S1Btn: 'Quick Init (All C0 + All Motives S1)',
  boxImportSquadBtn: 'Sync from Current Squad',
  boxGlobalCapsHeading: 'Global Investment & Gear Caps',
  boxCapLevel: 'Char Lv',
  boxCapConst: 'Nature',
  boxCapSkill: 'Skill Lv',
  boxCapMotiveRef: 'Motive S',
  boxCapSuitStar: 'Suit ★',
  boxCapSuitLv: 'Suit Lv',
  boxCapPower: 'Reactor Power Cap',
  boxOwnedCountFmt: '{chars} chars · {motives} motives · {cats} catalysts owned',
  boxDefaultProfileName: 'Default Box (C0/S1)',
  boxNumberedProfilePrefix: 'Box',
  boxRenameProfileBtn: 'Rename',
  boxRenameSaveBtn: 'Save',
  boxSearchPlaceholder: 'Search by name…',
  boxSelectAllBtn: 'Select All',
  boxClearAllBtn: 'Clear All',
  boxDuplicateInstanceBtn: 'Duplicate',
  boxTabChars: 'Characters',
  boxTabMotives: 'Motives',
  boxTabEquipment: 'Gear & Epiphanies',
  boxTabCatalysts: 'Catalysts',
  topbarMoreMenuBtn: 'More',
  rankingScopeBarLabel: 'Optimizer Simulation Scope',
  charTabGrowth: 'Growth & Persona',
  charTabGear: 'Motive & Gear',
  charTabStats: 'Stats & Overrides',
  pickerOpenBtn: 'Browse',
  boxQuickEquipHeading: 'Unified Suit & Epiphany Tier',
  boxExactMotivesHeading: 'Exact Motive Instances (Strictly Exclusive)',
  boxExactMainsHeading: 'Exact Epiphany Instances (4 Enchants · Exclusive)',
  boxExactSubsHeading: 'Exact Sub-Gear Pieces (4 Slots · Exclusive)',
  boxAddInstanceBtn: 'Add Instance',
  boxNoInstances: 'No exact instances yet. Seed them from Quick Mode or add individual pieces below.',
  solverHeading: 'Local Box Team Solver (3-Stage Pruned Search)',
  solverModeSingle: 'Single Team Top-K',
  solverModeDual: 'Abyss Dual Team (Harmonic Mean DPS)',
  solverStageALabel: 'Stage A / Single Stage',
  solverStageBLabel: 'Stage B (Second Half)',
  solverFull: 'Require full equipment',
  solverPartial: 'Allow empty slots',
  solverGaps: 'Missing (M motive, E epiphany, S gear)',
  solverEmpty: 'No eligible team found. Check inventory and filters.',
  solverLockOneHp: 'Lock enemy at 1 HP (non-Kill)',
  solverKillRejectsLockHint: 'Lock 1 HP is disabled in Kill mode',
  solverShortfallFmt: 'Equipment shortfall: {items}',
  solverPreApplyBlocked: 'Current box inventory or equipment policy no longer covers this team. Re-run the solver.',
  solverFailurePrefix: 'Infeasible reason',
  boxLegacyImportNoticeFmt: 'Imported legacy save (missing fields kept empty without fabricating items: {fields}).',
  solverRequireSustain: 'Require ≥1 Sustain per Team',
  solverOptimizeCats: 'Optimize Reactor Catalysts',
  solverRequiredChars: 'Required',
  solverBannedChars: 'Banned',
  solverRunBtn: 'Solve Best Teams',
  solverStopBtn: 'Stop Solver',
  solverProgressFmt: 'Stage {stage} · {done}/{total} · {evals} evals ({ms} ms)',
  solverSummaryFmt: 'Coarse {coarse} -> Refined {refined} · {evals} evals · {ms} ms',
  solverHarmonicMeanFmt: 'Harmonic Mean DPS {hmean} (Sum {sum})',
  solverExclusivityOk: '0 Shared Chars / Gear / Catalysts Verified',
  solverLoadTeamBtn: 'Load into Workbench',
  solverLoadTeamABtn: 'Load Team A',
  solverLoadTeamBBtn: 'Load Team B',
  solverUpgradeHintsHeading: 'Cost-Effective Upgrade Hints',
  solverIdleReplaceHeading: 'Low-Contribution Slot Replacements',
  solverIdleSwapFmt: 'Swap {from} → {to}',
  solverEmptyHint: 'Configure your owned roster in Player Box, then run the solver to find optimal single or mutually exclusive Abyss dual teams.',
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

  closeBtn: 'Close',
  exportCardBtn: 'Export Card',
  exportModalTitle: 'Build & Rotation Card Exporter (1200px @2x PNG)',
  exportThemeDark: 'Dark Theme',
  exportThemeLight: 'Light Theme',
  exportIncludeFooterLabel: 'Include MC CI / Fingerprint & Share Code footer',
  exportDownloadPngBtn: 'Download HD PNG',
  exportDownloadedToast: 'PNG Download Started',
  exportCopyShorthandBtn: 'Copy Shorthand Text',
  exportCopyCodeBtn: 'Copy SP1 Code',
  exportCopiedToast: 'Copied',
  exportShorthandLabel: 'Community Shorthand Preview (ready to paste in guides / chats)',
  exportGoldBreakdownLabel: 'Squad Investment',
  exportLimitedGoldShort: 'Ltd',
  exportStandardGoldShort: 'Std',
  exportActionsSummaryLabel: 'Accepted Cmds / Sw',
  exportTimelineStripTitle: 'Compact Timeline Strip',
  exportDeterministicBadge: 'Deterministic Run',
  exportWatermarkNote: 'Silver Palace Wiki Combat Simulator · Static Data & Dual-Clock Engine',
  equipSuitLabel: 'Suit',
  reactorPanelTitle: 'Reactor',
  whTabPlaza: 'Curated Plaza',
  plazaIntro: 'Every curated rotation is recomputed LIVE in your browser by the active engine so displayed DPS is never stale.',
  plazaRecomputingBadge: 'Recomputing Live…',
  plazaLiveVerifiedBadge: 'Live Engine Verified',
  plazaFilterChar: 'Character',
  plazaFilterElement: 'Element',
  plazaFilterStage: 'Stage',
  plazaFilterMode: 'Mode',
  plazaFilterAll: 'All',
  plazaModeAssist: 'Offensive Assist (-4%)',
  plazaMaxTotalGoldFmt: 'Max Total Gold ≤ {n}',
  plazaMaxLimitedGoldFmt: 'Max Limited Gold ≤ {n}',
  plazaEmptyMatch: 'No curated rotations match the current filters. Try relaxing gold or character limits.',
  plazaLiveDpsLabel: 'Live DPS',
  warehouseImportCodePlaceholder: 'Paste SP1- share code, #s= link, or JSON to import…',
  warehouseImportCodeBtn: 'Decode & Load',
  warehouseAuthorPlaceholder: 'Author (optional)',
  warehouseTagsPlaceholder: 'Tags (comma-separated)',
  warehouseNotePlaceholder: 'Note (optional)',
  warehouseOverwriteBtn: 'Overwrite',
  notesOpenBtn: 'Mechanics Notes',
  notesDialogTitle: 'Mechanics Boundaries, Coverage & Calibration Checklist',
  notesDialogIntro: 'Transparent overview of compiled combat pack coverage and the R01–R05 runtime behaviors pending live-gameplay capture calibration.',
  notesCoverageTitle: 'Compiled Pack Coverage & Fidelity Summary',
  notesPlayableCharsLabel: 'Playable Characters',
  notesEnemiesLabel: 'Compiled Enemies',
  notesFidelityBreakdownLabel: 'Fidelity Tiers',
  notesCompiledAttacksLabel: 'Compiled Attacks',
  notesAnomalousAttacksLabel: 'Anomalous Guards',
  notesUnresolvedAttacksLabel: 'Unresolved Refs',
  notesAnomalyExplainFmt: '{anomalous} anomalous high-multiplier entries are guarded automatically and {unresolved} niche references remain unresolved without affecting standard rotations.',
  notesCalibrationHeading: 'Pending Live-Capture Calibration Checklist (R01–R05)',
  notesStatusToggleReady: 'Toggle Ready',
  notesStatusPendingCapture: 'Pending Live Capture',
  notesNoindexStatusNote: 'Note: Until live-gameplay frame calibration completes, this simulator remains in direct-link pilot mode (excluded from search engine indexing).',
  deepLinkCharTestBuild: 'Test Build in Combat Sim ↗',
  deepLinkCharMacros: 'Inspect Combo Macros ↗',
  deepLinkEnemyTarget: 'Load Target in Combat Sim ↗',
  deepLinkOpenFromReactor: 'Open in Combat Simulator ↗',
  wikiDetailLinkLabel: 'Wiki',

  timelineRulerWorldCombat: 'W / C (s)',
  timelineRulerFrame: 'Frame',
  canvasDamageShort: 'DMG',
  canvasShieldShort: 'SHD',
  timelineSummonMetaFmt: '{spawned} spw · {ticks} tk',
  exportClockEngineTickShort: 'Engine Tick',
  exportClockIdeal60Short: 'Ideal 60Hz',
  exportCombatSecFmt: '{sec}s combat',
  exportLoopDpsFmt: 'Loop: {dps} DPS',
  exportTtkFmt: 'TTK: {sec}s',
  exportHitsFmt: '{n} hits',
  exportSwRejFmt: '{sw} sw · {rej} rej',
  exportPendingRunNote: 'pending run',
  exportSeedLabel: 'Seed',
  exportCritPolicyLabel: 'Crit Policy',
  exportPackLabel: 'Pack',
  exportCodeLabel: 'Code',
  exportMcRangeFmt: 'MC ({n}x): P5 {p5} · Median {med} · P95 {p95} DPS',
  exportStatAtkShort: 'ATK',
  exportStatCrShort: 'CR',
  exportStatCdShort: 'CD',
  exportStatErShort: 'ER',
  exportBrandHeaderFmt: 'SILVER PALACE WIKI · {title} · BUILD {build}',
  analyticsOpenRankingBtn: 'Ranking & Optimizer ↗',
  energyBarLabel: 'Reactor',
  liquidBarLabel: 'Ult',
  cmdCountUnitFmt: '{n} cmds',
  macroCandMetaFmt: '{cmds} cmds · {sw} sw · {sec}s',
  critPolicyForcedNonCrit: 'Force Non-Crit',
  critPolicyForcedCrit: 'Force Crit',
  critPolicyExpected: 'Expected Crit',
  critPolicyRng: 'Seeded RNG',

  ariaQuickSummary: 'Quick summary',
  ariaWorkbenchViews: 'Workbench views',
  ariaGlobalControls: 'Global workbench controls',
  ariaFrameNudge: 'Frame nudge',
  ariaZoomControls: 'Zoom controls',
  ariaTimelineLegend: 'Timeline legend',
  ariaEventFilters: 'Event filters',
  ariaMacroStrategy: 'Rotation strategy',
  ariaTimelineControls: 'Timeline simulation controls',
  buildTagFmt: 'Build {build}',
  targetCountUnitFmt: '{n} targets',
  resLedgerTopCapFmt: ' (top {n})',
  optBeamTopFmt: 'Top {n}',
  optIncompleteFallback: 'incomplete',
  rankMcRunningShort: 'MC…',
  rankOkBadge: 'OK',
  boxUnknownError: 'Unknown error',
  listSeparator: ', ',
  tierShortFmt: 'T{n}',
  toolbarFpsSummaryFmt: '{clock} · {fps} FPS',
  exportGoldUnitFmt: '{n}G',
  exportFpsUnitFmt: '{fps} FPS',
  detailAtkShort: 'Atk',
  detailTargetVulnShort: 'Target Vuln',
  detailTargetRedShort: 'Target Red',
  detailTargetLessShort: 'Target Less',
  detailTargetFinalRedShort: 'Target Final Red',
  detailPenShort: 'Pen',
  detailResShort: 'Res',
  detailResPenShort: 'RPen',
  detailResResShort: 'RRes',
  detailRouteHeal: 'Heal',
  detailRouteNormal: 'Normal Direct',
  detailRoutePursuit: 'Pursuit Direct',
  detailRouteResInstant: 'Resonance Instant',
  detailRouteResDot: 'Resonance DoT',
  detailRouteTrue: 'True Damage',
  detailIgnoreDefShort: 'Ignore DEF',
  detailPursuitLvCoeff: 'Pursuit Lv Coeff',
  detailResLvCoeff: 'Res Lv Coeff',
  detailStacksUnitFmt: '×{n} stacks',
  detailCritTag: 'CRIT',
  detailNonCritTag: 'Non-Crit',
  detailCritShort: 'Crit',
  detailNonBreakShort: 'NonBreak',
  detailShieldAbsorbShort: 'Shield',
  detailOverkillShort: 'Overkill',
  detailLockedOneHpNote: 'Locked at 1 HP',
  detailSkillLvFmt: 'Skill Lv.{lv}',
  resGaugeContribLabel: 'Gauge Contributions',
  resBlendedLvLabel: 'Blended Level',
  resBlendedAtkLabel: 'Blended ATK',
  resBlendedT2Label: 'Blended DMG Bonus (T2)',
  resBlendedT3Label: 'Blended Deepen (T3)',
  resBlendedElemPenLabel: 'Blended Elem Pen',
  resBlendedResPenLabel: 'Blended Res Pen',
  resBlendedT4Label: 'Blended Final DMG (T4)',
  resBlendedResCritLabel: 'Blended Res Crit Rate / Amp',
  statAllDmg: 'All DMG',
  statElemDmgFmt: '{elem} DMG',
  statDeepen: 'Deepen',
  statFinalDmg: 'Final',
  statIgnoreDef: 'Ign DEF',
  statNonBreak: 'NonBreak',
  statBreakCoeff: 'Break Coeff',
  statBreakExploit: 'Break Exploit',
  statResPen: 'Res PEN',
  statUltDmg: 'Ult DMG',
  statResCritRate: 'Res Crit Rate',
  statResCritPair: 'Res Crit',
  statResEff: 'Res Eff',
  statLiquidAbsorb: 'Liquid',
  statHealOut: 'Heal Out',
  panelOverridesAdvSummary: 'Advanced panel overrides',
  statUnitPts: '(pts)',
  presetPctModLabel: 'Preset % Mod',
  presetFlatModLabel: 'Preset Flat Mod',
  presetRateModLabel: 'Preset Rate Mod',
  overrideCountFmt: '{n} override(s)',
  extraModCountFmt: '{n} extra mod(s)',
  initialTagCountFmt: '{n} initial tag(s)',
  equipMixCountFmt: 'Mix ({n}/4)',
  manualOverrideBadge: 'Manual Override',
  equipCustomMixOpt: 'Custom mix (expand slots)',
  motiveSameEffectSuffix: ' (Same Effect)',
  motiveRefineLabelFmt: '{name} (R{r}): ',
  motiveMetaLineFmt: 'ID #{id} · Asc 0–{maxBreak} · Refine 1–{maxRefine}',
  cmdParamInvalidBadge: 'Invalid',
  cmdDistanceCmLabel: 'Distance (cm)',
  cmdHorizDistanceCmLabel: 'Horizontal distance (cm)',
  cmdPreDefuseLabel: 'Pre-defuse at input',
  enemyTypeDummy: 'Dummy',
  enemyTypeBoss: 'Boss',
  enemyTypeElite: 'Elite',
  enemyTypeNormal: 'Normal',
  enemyShortResRes: 'Res RES',
  enemyShortResThr: 'Res Thr',
  enemyShortMaxStun: 'MaxStun',
  enemyDataShort: 'Data',
  enemyAutoPlaceholder: 'auto',
  enemyTargetSlotDefaultFmt: 'Target {n}',
  enemyMoveClashTag: ' [Clash]',
  enemyMovePoiseTag: ' [Poise]',
  enemyPickerSubFmt: 'Lv.{lv} · Stun {stun} · Thr {thr}',
  macroEditBuffRefresh: 'Buff refresh',
  macroEditSwapBack: 'Swap back',
  macroEditPreBreakSwap: 'Pre-break swap',
  macroEditPostBreakExec: 'Post-break execute',
  macroEditRetimedUlt: 'Retimed ultimate',
  macroEditTrimmedUlt: 'Trimmed ultimate',
  macroTryEnergyGearLabel: 'Try enchant or catalyst changes for energy shortages',
  macroGearChangedBadge: 'Gear changed',
  macroRejectedDraftsHeading: 'Rejected drafts and reasons',
  notesR01Title: '30 / 60 / 120 FPS Frame Deltas',
  notesR01Desc: 'Engine-tick sub-stepping is reproduced deterministically; edge cancel frames across high FPS settings remain to be confirmed against live captures.',
  notesR02Title: 'Attack Speed Action Scaling',
  notesR02Desc: 'Defaults OFF (0% speed scaling); can be explicitly toggled in the top toolbar with custom extra speed% to preview scaling.',
  notesR03Title: 'Popup Rounding vs Actual HP Loss',
  notesR03Desc: 'Popup damage uses static ceiling rounding while actual HP tracks full precision; integer boundary edge cases await live sample checks.',
  notesR04Title: 'Buff & Cooldown Separation during HitStop',
  notesR04Desc: 'Strict dual-clock separation is enforced (Buffs on Clock 1, Actions on Clock 2); extreme multi-hit HitStop drift awaits live capture verification.',
  notesR05Title: 'Multiplayer Resonance Overflow Ownership',
  notesR05Desc: 'Defaults to Trigger Owner, with an advanced toggle to switch to Top Contributor for carryover comparison.',
  reactorEquippedBadge: 'Equipped',
  reactorOnSummaryFmt: 'ON · {count} · {power}/{cap} PWR',
  reactorPowerShortFmt: 'P={power}',
  rotModeTeamActor: 'Team',
  rotModeTeamStamina: 'Team Stamina',
  rotModeDmgFmt: 'DMG {dmg}',
  rotModeDpsFmt: '{dps} DPS',
  rotModeTtkShortFmt: 'TTK {sec}s',
  hudCompactHpFmt: 'HP {pct}% · {actor}',
  boxStatLvShort: 'Lv',
  boxStatConstShort: 'C',
  boxStatSkillShort: 'Sk',
  boxStatRefineShort: 'R',
  quickInsertCdFmt: 'CD {sec}s',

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
    REJ_6_POSTURE_OR_DEFUSE_GATE: 'Requires pre-defuse window',
    REJ_7_EXTRA_STATE_MISMATCH: 'Missing form or skill entry',
    GATE_DERIVED_STATE_REQUIRED: 'Requires active transformation / derived state',
    GATE_OFF_FIELD_NOT_FRONT: 'Character is off-field (not front actor) and cannot start a new command without switching',
    PARENT_COMMAND_FAILED: 'Skipped because parent relative-anchor command did not execute',
    UNREACHED_WITHIN_DURATION: 'Did not trigger within scenario duration',
  },
};

export function isZhLocale(locale: string | null | undefined): boolean {
  return locale === 'zh' || locale === 'zhtw';
}

export const COMBAT_SIM_STRINGS: Readonly<Record<Locale, CombatSimStrings>> = Object.fromEntries(
  LOCALES.map((loc) => [loc, isZhLocale(loc) ? ZH_STRINGS : EN_STRINGS]),
) as Record<Locale, CombatSimStrings>;

export function getCombatSimStrings(locale: string | null | undefined): CombatSimStrings {
  if (locale && Object.prototype.hasOwnProperty.call(COMBAT_SIM_STRINGS, locale)) {
    return COMBAT_SIM_STRINGS[locale as Locale];
  }
  return EN_STRINGS;
}
