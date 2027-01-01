import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  computeVariantViewState,
  deriveEnemyStatsAtLevel,
  extractNonDefaultInherentAlerts,
  formatEnemyExactNumber,
  formatEnemyFixed4,
  formatPursuitRegainSec,
  formatResistancePercent,
  formatResonanceResFromBp,
  formatResonanceResFromPercent,
  formatStunDurationSec,
  formatStunExtensionSec,
  formatStunRecoverDelay,
  formatStunRecoverSpeedRate,
  groupBattleEnemyEntries,
  isExtremeTenacity,
  isHiddenStagger,
  normalizeInherentParams,
  projectAttrSourceKind,
  projectMissingReasonKind,
  projectScaleSourceKind,
  projectScaleWarningKind,
  resolveEnemyNpcRouteId,
} from '../src/data/enemyStats.ts';
import {
  createStatSliderModel,
  formatNumericStat,
  resolveStatSliderRow,
  updateStatSliderModel,
} from '../src/scripts/stat-slider.ts';

const enemiesJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/enemies.json', import.meta.url), 'utf-8'),
);
const dungeonsJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/dungeons_wiki_data.json', import.meta.url), 'utf-8'),
);
const abyssJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/abyss_wiki_data.json', import.meta.url), 'utf-8'),
);

const publicEnemyIds = new Set(
  enemiesJson.enemies
    .filter((e) => {
      const zh = (e.names?.zh ?? '').trim();
      return zh && e.icon && zh !== '临时怪物名称' && !zh.startsWith('Ext_');
    })
    .map((e) => e.id),
);
const enemyById = new Map(enemiesJson.enemies.map((e) => [e.id, e]));
const growth101 = enemiesJson.growth_tables['101'];

function findDungeon(id) {
  for (const cat of dungeonsJson.Categories) {
    for (const grp of cat.Groups) {
      for (const dun of grp.Dungeons) {
        if (dun.ID === id) return dun;
      }
    }
  }
  return null;
}

function findAbyssRoom(roomId) {
  for (const tab of abyssJson.Tabs) {
    for (const ab of tab.Abysses) {
      for (const layer of ab.Layers) {
        for (const rm of layer.Rooms) {
          if (rm.RoomID === roomId) return rm;
        }
      }
    }
  }
  return null;
}

test('引擎 4 位定点派生：与 Python 基准样本（Lv.1/25/80/100/101/110/120、二次截断、钳位与越界）逐位一致', () => {
  const e32001 = enemyById.get(32001);
  assert.ok(e32001 && e32001.base_stats);

  // Lv.1 防御 = 200 * 10500 / 10000 = 210（区分 MFA 配置基数与 Lv.1 成长后面板）
  const lv1 = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 1);
  assert.ok(lv1);
  assert.equal(lv1.exact.DEF, 210);
  assert.equal(lv1.panel.DEF, 210);

  // 非整成长：FA 32001 Lv.25 HP = 279 * 53714 / 10000 = 1498.6206（严禁提前截断）
  const lv25Unscaled = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 25);
  assert.ok(lv25Unscaled);
  assert.equal(lv25Unscaled.exact.HP, 1498.6206);
  assert.equal(lv25Unscaled.panel.HP, 1498);

  // 深渊 100101（ScaleID 2041: HP 6895, ATK 3106, DEF 10000）二次截断精确复现 1033.2989 / 6.0878
  const rm100101 = findAbyssRoom(100101);
  const scale2041 = rm100101.EnemyData.AttributeScale.BasisPoints;
  const lv25Scaled = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 25, scale2041);
  assert.ok(lv25Scaled);
  assert.equal(lv25Scaled.exact.HP, 1033.2989);
  assert.equal(lv25Scaled.panel.HP, 1033);
  assert.equal(lv25Scaled.exact.ATK, 6.0878);
  assert.equal(lv25Scaled.panel.ATK, 6);
  assert.equal(lv25Scaled.exact.DEF, 450);
  assert.equal(lv25Scaled.panel.DEF, 450);

  // 边界等级 80 / 100 / 101 / 110 / 120 均有效，且 Lv.80 / Lv.120 与成长表精确对齐
  for (const lv of [80, 100, 101, 110, 120]) {
    const res = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, lv);
    assert.ok(res, `Lv.${lv} should derive`);
    assert.ok(res.panel.HP > 0);
  }
  const lv80 = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 80);
  assert.equal(lv80.exact.DEF, 1000); // 200 * 50000 / 10000
  const lv120 = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 120);
  assert.equal(lv120.exact.DEF, 1400); // 200 * 70000 / 10000

  // 深渊 200701（NPC 74001, Lv.110, Scale 2069）百万级大数精确复现 1091086.3279
  const e74001 = enemyById.get(74001);
  const rm200701 = findAbyssRoom(200701);
  const scale2069 = rm200701.EnemyData.AttributeScale.BasisPoints;
  const g74001 = enemiesJson.growth_tables[String(e74001.growth_id)];
  const d200701 = deriveEnemyStatsAtLevel(e74001.base_stats, g74001, 110, scale2069);
  assert.ok(d200701);
  assert.equal(d200701.exact.HP, 1091086.3279);
  assert.equal(d200701.panel.HP, 1091086);
  assert.equal(d200701.exact.ATK, 90.4374);
  assert.equal(d200701.panel.ATK, 90);
  assert.equal(d200701.exact.DEF, 1300);

  // 深渊 200102（Scale 2058: MaxStun 40000）非血攻防缩放 2250 -> 9000
  const e32003 = enemyById.get(32003);
  const rm200102 = findAbyssRoom(200102);
  const d200102 = deriveEnemyStatsAtLevel(
    e32003.base_stats,
    enemiesJson.growth_tables[String(e32003.growth_id)],
    75,
    rm200102.EnemyData.AttributeScale.BasisPoints,
  );
  assert.equal(d200102.panel.MaxStun, 9000);

  // 负数向零截断 + 双处钳位 + 越界等级返回 null
  const negBase = { ...e32001.base_stats, DEF: -15 };
  const negLv1 = deriveEnemyStatsAtLevel(negBase, growth101, 1);
  assert.equal(negLv1.exact.DEF, -15.75);
  assert.equal(negLv1.panel.DEF, -15);
  assert.equal(formatNumericStat(-15.75, 'flat', 'panel', 'en-US'), '-15');

  const clampBase = { ...e32001.base_stats, HP: 3000000000 };
  const clamped = deriveEnemyStatsAtLevel(clampBase, growth101, 1);
  assert.equal(clamped.panel.HP, 2147483647);

  assert.equal(deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 0), null);
  assert.equal(deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 121), null);
  assert.equal(deriveEnemyStatsAtLevel(null, growth101, 80), null);
});

test('跨端合成谐振抗性样本 (10000 × 1234)：三层单位严格隔离不混用', () => {
  const e32001 = enemyById.get(32001);
  const synth = deriveEnemyStatsAtLevel(e32001.base_stats, growth101, 1, {
    ResonanceRes: 1234,
  });
  assert.ok(synth);
  assert.equal(e32001.base_stats.ResonanceRes, 10000);
  assert.equal(synth.exact.ResonanceRes, 0.1234);
  assert.equal(synth.panel.ResonanceRes, 12.34);

  assert.equal(formatResonanceResFromBp(10000, 'en'), '100%');
  assert.equal(formatResonanceResFromBp(1234, 'en'), '12.34%');
  assert.equal(formatResonanceResFromPercent(100, 'en'), '100%');
  assert.equal(formatResonanceResFromPercent(12.34, 'en'), '12.34%');
  assert.equal(formatResonanceResFromPercent(12.34, 'de'), '12,34%');
});

test('极值判定、MIA 晕眩/护甲格式化与非默认固有机制徽标（含处决开关 -1 不误报）', () => {
  assert.equal(isHiddenStagger(999999999), true);
  assert.equal(isHiddenStagger(999999998), false);
  assert.equal(isHiddenStagger(1091086), false);

  assert.equal(isExtremeTenacity(99999), true);
  assert.equal(isExtremeTenacity(70), false);
  assert.equal(isExtremeTenacity(1), false);

  // Stun / Armor / Pursuit formatters
  assert.equal(formatStunExtensionSec(undefined, 'zh'), '1 s');
  assert.equal(formatStunExtensionSec(null, 'en'), '1 s');
  assert.equal(formatStunExtensionSec(0, 'zh'), '0 s');
  assert.equal(formatStunExtensionSec(2500, 'de'), '2,5 s');
  assert.equal(formatStunDurationSec(null, 'zh', 's'), '—');
  assert.equal(formatStunDurationSec(5000, 'en', 's'), '5 s');
  assert.equal(formatStunDurationSec(2500, 'de', 's'), '2,5 s');

  const dNorm = formatStunRecoverDelay(20000, 'en', 's', 'Very Long');
  assert.equal(dNorm.isExtreme, false);
  assert.equal(dNorm.text, '20 s');
  const dExt = formatStunRecoverDelay(99999999, 'zh', 's', '极长（几乎不回退）');
  assert.equal(dExt.isExtreme, true);
  assert.equal(dExt.text, '极长（几乎不回退）');

  assert.equal(formatStunRecoverSpeedRate(2000, 'en', 's', 'Instant').text, '20%/s');
  assert.equal(formatStunRecoverSpeedRate(2000, 'en', 's', 'Instant').isAbnormal, false);
  assert.equal(formatStunRecoverSpeedRate(227, 'en', 's', 'Instant').text, '2.27%/s');
  assert.equal(formatStunRecoverSpeedRate(14, 'en', 's', 'Instant').text, '0.14%/s');
  const sInst = formatStunRecoverSpeedRate(3333333, 'zh', 's', '瞬间清零');
  assert.equal(sInst.isInstant, true);
  assert.equal(sInst.text, '瞬间清零');

  assert.equal(formatResistancePercent(1000, 'en'), '10%');
  assert.equal(formatResistancePercent(1234, 'en'), '12.34%');
  assert.equal(formatResistancePercent(0, 'en'), '0%');
  assert.equal(formatPursuitRegainSec(null, 'zh', 's'), '—');
  assert.equal(formatPursuitRegainSec(30000, 'en', 's'), '3 s');
  assert.equal(formatPursuitRegainSec(120000, 'en', 's'), '12 s');

  // 33001 无魂勋爵原型：DR 25% + 脱击延迟极长 + 速率 0.14%/s + 原型处决开启（绝不报处决开关关闭）
  const e33001 = enemyById.get(33001);
  const alerts33001 = extractNonDefaultInherentAlerts(e33001.inherent_params);
  assert.deepEqual(
    alerts33001.map((a) => a.kind),
    ['un_stun_dam_sub', 'stun_delay_extreme', 'stun_speed_abnormal'],
  );
  assert.equal(alerts33001[0].damSubPct, 25);

  // 70101 生与死：体型 4 级免疫牵引
  const e70101 = enemyById.get(70101);
  const alerts70101 = extractNonDefaultInherentAlerts(e70101.inherent_params);
  assert.deepEqual(alerts70101, [{ kind: 'pull_immune', sizeLevel: 4 }]);

  // 处决开关：-1 (open) 与 unknown 不出关闭徽标，仅 closed (0) 出关闭徽标
  const openNeg1 = normalizeInherentParams({
    execute_switch: { effective_execute_switch_value: -1, execute_switch_status: 'open' },
  });
  assert.equal(extractNonDefaultInherentAlerts(openNeg1).length, 0);

  const closed0 = normalizeInherentParams({
    execute_switch: { effective_execute_switch_value: 0, execute_switch_status: 'closed' },
  });
  assert.deepEqual(extractNonDefaultInherentAlerts(closed0), [{ kind: 'execute_closed' }]);

  const unknownCase = normalizeInherentParams({
    execute_switch: { effective_execute_switch_value: 2, execute_switch_status: 'unknown' },
  });
  assert.equal(extractNonDefaultInherentAlerts(unknownCase).length, 0);

  // 42999 蜡尸缺 MIA/Armor，绝不伪造 0% 抗性
  const e42999 = enemyById.get(42999);
  assert.equal(e42999.resistances_bp, null);
  assert.equal(e42999.inherent_missing_reason, 'mia_row_missing:501');
});

test('实例路由优先级与真实关卡合卡函数：深渊 100201 / 101002 与历练 202011 / 201031', () => {
  const resolveRoute = (e) => resolveEnemyNpcRouteId(e.NPCID, undefined, e.ArcheTypeID, publicEnemyIds);

  // 深渊 100201：NPC 30002 (ArcheTypeID=30001) 必须路由至 30001，绝不误链 30002
  const rm100201 = findAbyssRoom(100201);
  const n30002 = rm100201.EnemyData.Enemies.find((e) => e.NPCID === 30002);
  assert.ok(n30002);
  assert.equal(n30002.ArcheTypeID, 30001);
  assert.equal(resolveEnemyNpcRouteId(30002, undefined, n30002.ArcheTypeID, publicEnemyIds), 30001);
  assert.equal(resolveEnemyNpcRouteId(30002, 30001, undefined, publicEnemyIds), 30001);
  assert.equal(resolveEnemyNpcRouteId(30002, undefined, undefined, publicEnemyIds), 30002);

  // 调用生产共用合卡函数 groupBattleEnemyEntries，校验卡数、成员列表、路由与设备归属
  const grp100201 = groupBattleEnemyEntries(rm100201.EnemyData.Enemies, resolveRoute);
  assert.equal(grp100201.length, 1);
  assert.deepEqual(
    grp100201[0].members.map((m) => m.NPCID).sort((a, b) => a - b),
    [30001, 30002],
  );
  assert.equal(grp100201[0].routeId, 30001);

  // 深渊 101002（韧性 20 vs 70）分为 2 张卡
  const rm101002 = findAbyssRoom(101002);
  const grp101002 = groupBattleEnemyEntries(rm101002.EnemyData.Enemies, resolveRoute);
  assert.equal(grp101002.length, 2);

  // 历练 202011（70001–70003 韧性 99999 + 体型 3 合并 1 卡，70004 韧性 20 + 体型 1 独立 1 卡）= 2 卡
  const d202011 = findDungeon(202011);
  const grp202011 = groupBattleEnemyEntries(d202011.Enemies[0].Enemies, resolveRoute);
  assert.equal(grp202011.length, 2);
  const memberSets202011 = grp202011
    .map((g) => g.members.map((m) => m.NPCID).sort((a, b) => a - b))
    .sort((a, b) => a[0] - b[0]);
  assert.deepEqual(memberSets202011, [[70001, 70002, 70003], [70004]]);
  assert.ok(grp202011[0].deviceIds.length >= 1);

  // 历练 201031（四条同值安保部部员仅 FA/IA 编号不同）保持 1 卡且汇聚全 4 名成员
  const d201031 = findDungeon(201031);
  const grp201031 = groupBattleEnemyEntries(d201031.Enemies[0].Enemies, resolveRoute);
  assert.equal(grp201031.length, 1);
  assert.equal(grp201031[0].members.length, 4);
});

test('白名单来源/告警/缺失原因投影与德语本地化溯源数字：严禁回显内部路径或原始串', () => {
  // ScaleSource 严格白名单：内部文件名绝不透传
  assert.equal(projectScaleSourceKind('battlefield'), 'battlefield');
  assert.equal(projectScaleSourceKind('abyss_room'), 'abyss_room');
  assert.equal(projectScaleSourceKind('default'), 'default');
  assert.equal(projectScaleSourceKind('explicit'), 'explicit');
  assert.equal(projectScaleSourceKind('c/battlefieldsystemtable.json'), 'unknown');
  assert.equal(projectScaleSourceKind('p/abyssroomtable.json'), 'unknown');
  assert.equal(projectScaleSourceKind('Data/TableData/Binary/Client/c/secret.json'), 'unknown');

  // AttrSource / MissingReason / ScaleWarning 白名单
  assert.equal(projectAttrSourceKind('instance_override'), 'instance_override');
  assert.equal(projectAttrSourceKind('archetype_default'), 'archetype_default');
  assert.equal(projectAttrSourceKind('battle_config'), 'battle_config');
  assert.equal(projectAttrSourceKind('raw/internal/path.json'), 'unknown');

  assert.equal(projectMissingReasonKind('mfa_row_missing:7'), 'mfa_row_missing');
  assert.equal(projectMissingReasonKind('growth_point_missing:101:125'), 'growth_point_missing');
  assert.equal(projectMissingReasonKind('world_level_divergent'), 'world_level_divergent');
  assert.equal(projectMissingReasonKind('unknown_level_id:9999'), 'unknown_level_id');
  assert.equal(projectMissingReasonKind('unexpected_internal_stacktrace:/c/foo.json'), 'generic');

  assert.equal(projectScaleWarningKind('scale_row_missing:999'), 'scale_row_missing');
  assert.equal(projectScaleWarningKind('zero_scale_fallback_10000:HP'), 'zero_scale_fallback');
  assert.equal(projectScaleWarningKind('raw_debug_leak.json'), 'generic');
  assert.equal(projectScaleWarningKind(null), null);

  // 德语 (de-DE) 精确原值逗号小数与千分位点格式化
  assert.equal(formatEnemyExactNumber(1033.2989, 'de'), '1.033,2989');
  assert.equal(formatEnemyExactNumber(6.0878, 'de'), '6,0878');
  assert.equal(formatEnemyExactNumber(607.4295, 'de'), '607,4295');
  assert.equal(formatEnemyExactNumber(29.6326, 'de'), '29,6326');
  assert.equal(formatEnemyFixed4(1, 'de'), '1,0000');
  assert.equal(formatEnemyFixed4(0.1234, 'de'), '0,1234');
});

test('图鉴变体切换纯状态投影：33001 处决开关开↔关同步、护甲/固有缺失清空旧值与切语保持', () => {
  const uiZh = {
    enemyVariantPresetLevelFmt: '该变体含关卡预设等级：{list}',
    enemyStatsPendingAttrFmt: '当前客户端属性表未收录 FightAttributeID #{fa}，基础属性待开服补全。',
    enemyStatsPending: '当前客户端未提供该敌人基础战斗属性，待开服补全。',
    enemyBaseStatsSourceNoteFmt: '配置基数 (FightAttribute #{fa} · 成长组 #{gid})：生命 {hp} · 攻击 {atk} · 防御 {def}',
    tenacityExtremeLabel: '极高',
    staggerTriggerCountFmt: '{n} 次',
    staggerTriggerNone: '无',
    resonanceThresholdUnit: '点',
    enemyInherentMissingFmt: '当前客户端未收录固有属性组 #{ia}，晕眩、体型、抗性与处决开关参数待开服补全。',
    enemyArmorMissingFmt: '当前客户端护甲表未收录 Armor #{id}，元素抗性与常规物理抗性待开服补全（严禁按 0% 兜底）。',
    enemyNormalResNoteFmt: '常规物理抗性：{v}%（Armor #{id}）',
    stunRecoverDelayExtreme: '极长（几乎不回退）',
    stunRecoverSpeedInstant: '瞬间清零',
    enemyMonsterSizeFmt: '{n} 级',
    enemyHeavyYes: '重型单位',
    enemyHeavyNo: '普通单位',
  };
  const uiDe = {
    ...uiZh,
    enemyBaseStatsSourceNoteFmt: 'Basiswerte (FightAttribute #{fa} · Wachstum #{gid}): LP {hp} · ANG {atk} · VERT {def}',
    enemyNormalResNoteFmt: 'Physischer Standardwiderstand: {v}% (Armor #{id})',
    stunRecoverDelayExtreme: 'Extrem lang (kaum Abfall)',
    enemyMonsterSizeFmt: 'Stufe {n}',
    enemyHeavyYes: 'Schwere Einheit',
    enemyHeavyNo: 'Normale Einheit',
  };
  const elemKeys = ['Fire', 'Ice', 'Lightning', 'Poison', 'Dark', 'Light'];

  const baseProfile = {
    key: 'default',
    isDefault: true,
    hasBaseStats: true,
    fightAttributeId: 33001,
    growthId: 101,
    baseStats: {
      HP: 500,
      ATK: 40,
      DEF: 200,
      Tenacity: 50,
      MaxStun: 1500,
      Stagger: 999999999,
      ResonanceRes: 10000,
      ResonanceThreshold: 1000,
    },
    staggerTriggerCount: 2,
    missingReason: null,
    npcIds: [33001],
    npcLevelOverrides: {},
    sliderLevels: [{ level: 80, values: [1000, 100, 1000] }],
    armorId: 1001,
    armorMissingReason: null,
    resistancesBp: { Fire: 1000, Ice: 0, Lightning: 2500, Poison: 0, Dark: 0, Light: 0 },
    normalResBp: 0,
    inherentMissingReason: null,
    inherentAttributeId: 33001,
    staticWeakenDurationMs: 11000,
    stunTimeMs: 5000,
    stunRecoverTimeMs: 99999999,
    stunRecoverSpeedRateBp: 14,
    monsterSizeLevel: 2,
    isHeavy: true,
    unStunDamSubRateBp: 2500,
    enterStunRegainPursuitBp: null,
    deadlyRegainPursuitBp: null,
    executeSwitchStatus: 'open',
  };

  // 1. 合成 33001 默认(open) -> 处决关闭变体(closed) -> 切语 de -> 切回 default(open)
  const stOpen = computeVariantViewState(baseProfile, 'zh', uiZh, elemKeys);
  assert.equal(stOpen.weakenDurationText, '11 s');
  assert.equal(stOpen.stunTimeText, '5 s');
  assert.equal(stOpen.showExecClosed, false);
  assert.equal(stOpen.hasUnStunDr, true);
  assert.equal(stOpen.unStunDrText, '25%');
  assert.equal(stOpen.resistancesByElem.Fire, '10%');
  assert.equal(stOpen.resistancesByElem.Lightning, '25%');
  assert.ok(stOpen.baseNoteText && !stOpen.baseNoteText.includes('MFA'));

  const closedProfile = { ...baseProfile, key: 'fa:33001|exec:closed', isDefault: false, executeSwitchStatus: 'closed' };
  const stClosedZh = computeVariantViewState(closedProfile, 'zh', uiZh, elemKeys);
  assert.equal(stClosedZh.showExecClosed, true);

  const stClosedDe = computeVariantViewState(closedProfile, 'de', uiDe, elemKeys);
  assert.equal(stClosedDe.showExecClosed, true);
  assert.equal(stClosedDe.stunSpeedText, '0,14%/s');
  assert.equal(stClosedDe.heavyText, 'Schwere Einheit');

  const stBackOpen = computeVariantViewState(baseProfile, 'de', uiDe, elemKeys);
  assert.equal(stBackOpen.showExecClosed, false);

  // 2. 切到护甲缺失变体 -> 必须清空所有元素抗性为 '—' 并显示缺失提示，绝不残留 10% / 25%
  const armorMissProfile = {
    ...baseProfile,
    key: 'ia:9999',
    isDefault: false,
    armorId: 9999,
    armorMissingReason: 'armor_row_missing:9999',
    resistancesBp: null,
    normalResBp: null,
  };
  const stArmorMiss = computeVariantViewState(armorMissProfile, 'zh', uiZh, elemKeys);
  assert.equal(stArmorMiss.armorMissing, true);
  assert.equal(stArmorMiss.inherentMissing, false);
  assert.ok(stArmorMiss.resistMissingText?.includes('#9999'));
  assert.equal(stArmorMiss.normalResNoteText, null);
  for (const k of elemKeys) {
    assert.equal(stArmorMiss.resistancesByElem[k], '—', `stale resistance for ${k} must be cleared`);
  }

  // 3. 切到固有属性缺失变体 -> 固有与抗性均置缺失态，处决关闭与常态减伤徽标隐藏，切回默认完全恢复
  const inhMissProfile = {
    ...baseProfile,
    key: 'ia:501',
    isDefault: false,
    inherentAttributeId: 501,
    inherentMissingReason: 'mia_row_missing:501',
    stunTimeMs: null,
    armorId: null,
    resistancesBp: null,
    executeSwitchStatus: 'closed',
  };
  const stInhMiss = computeVariantViewState(inhMissProfile, 'zh', uiZh, elemKeys);
  assert.equal(stInhMiss.inherentMissing, true);
  assert.equal(stInhMiss.showExecClosed, false);
  assert.equal(stInhMiss.hasUnStunDr, false);
  assert.equal(stInhMiss.weakenDurationText, '—');
  assert.equal(stInhMiss.stunTimeText, '1 s');
  assert.equal(stInhMiss.pursuitText, '— / —');
  for (const k of elemKeys) {
    assert.equal(stInhMiss.resistancesByElem[k], '—');
  }
  const stRestored = computeVariantViewState(baseProfile, 'zh', uiZh, elemKeys);
  assert.equal(stRestored.inherentMissing, false);
  assert.equal(stRestored.armorMissing, false);
  assert.equal(stRestored.resistancesByElem.Lightning, '25%');
  assert.equal(stRestored.hasUnStunDr, true);
});

test('滑块模型刷新与空洞保护：跨成长组切换保持等级与精度模式、缺级吸附、空表显式清空', () => {
  const payloadA = {
    levels: [
      { level: 1, values: [279, 33, 210] },
      { level: 30, values: [1200.5, 80.25, 500] },
      { level: 80, values: [3461.2293, 804.8238, 1000] },
    ],
    tiers: null,
    tierValues: null,
    formats: ['flat', 'flat', 'flat'],
  };
  let state = createStatSliderModel(payloadA, 80, 'exact');
  assert.equal(state.currentLevel, 80);
  assert.equal(state.mode, 'exact');

  // 切到成长组 B（缺 80 级，有 60 和 90 级）-> 保持 exact 模式并就近吸附至 90 级
  const payloadB = {
    levels: [
      { level: 1, values: [1125, 12, 210] },
      { level: 60, values: [5000, 50, 800] },
      { level: 90, values: [9000, 90, 1100] },
    ],
    tiers: null,
    tierValues: null,
    formats: ['flat', 'flat', 'flat'],
  };
  state = updateStatSliderModel(state, payloadB);
  assert.equal(state.mode, 'exact');
  assert.equal(state.currentLevel, 90);
  assert.equal(state.minLevel, 1);
  assert.equal(state.maxLevel, 90);
  const row90 = resolveStatSliderRow(state, 90, null, 3);
  assert.deepEqual(row90.values, [9000, 90, 1100]);

  // 空表必须显式返回全 null 清空值格，绝不残留旧值
  const emptyState = updateStatSliderModel(state, {
    levels: [],
    tiers: null,
    tierValues: null,
    formats: ['flat', 'flat', 'flat'],
  });
  const emptyRow = resolveStatSliderRow(emptyState, 90, null, 3);
  assert.equal(emptyRow.effectiveLevel, null);
  assert.deepEqual(emptyRow.values, [null, null, null]);
});
