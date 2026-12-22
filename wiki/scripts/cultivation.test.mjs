import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decomposeExpOptimal,
  computeMotiveDelta,
  computeCharacterDelta,
  scaleMotiveSubAttribute,
  formatStatValue,
} from '../src/data/cultivation.ts';

const motivesJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/motives.json', import.meta.url), 'utf-8'),
);
const charactersJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/characters.json', import.meta.url), 'utf-8'),
);

test('DP 最优经验书换算：3★/4★/5★ 动机与角色全满溢出与件数严格最优', () => {
  const motiveMats = motivesJson.exp_materials;
  const sumExp = (rows) => rows.reduce((acc, r) => acc + r.MaxExp, 0);

  // 3★ 动机满级：118/1/0/0，共 119 件，溢出 625
  const r3 = decomposeExpOptimal(sumExp(motivesJson.level_up_costs['3']), motiveMats);
  assert.equal(r3.overflow, 625);
  assert.equal(r3.itemCount, 119);
  assert.deepEqual(
    r3.parts.map((p) => [p.item.Exp, p.count]),
    [
      [16000, 118],
      [8000, 1],
    ],
  );

  // 4★ 动机满级：177/1/1/0，共 179 件，溢出 400
  const r4 = decomposeExpOptimal(sumExp(motivesJson.level_up_costs['4']), motiveMats);
  assert.equal(r4.overflow, 400);
  assert.equal(r4.itemCount, 179);
  assert.deepEqual(
    r4.parts.map((p) => [p.item.Exp, p.count]),
    [
      [16000, 177],
      [8000, 1],
      [4000, 1],
    ],
  );

  // 5★ 动机满级：236/1/1/2，共 240 件，溢出 450
  const r5 = decomposeExpOptimal(sumExp(motivesJson.level_up_costs['5']), motiveMats);
  assert.equal(r5.overflow, 450);
  assert.equal(r5.itemCount, 240);
  assert.deepEqual(
    r5.parts.map((p) => [p.item.Exp, p.count]),
    [
      [16000, 236],
      [8000, 1],
      [4000, 1],
      [1600, 2],
    ],
  );

  // 角色满级：238/1/0/1，共 240 件，溢出 600
  const charTotalExp = charactersJson.level_up_costs['5'].reduce((acc, r) => acc + r.MaxExp, 0);
  const rc = decomposeExpOptimal(charTotalExp, charactersJson.exp_materials);
  assert.equal(rc.overflow, 600);
  assert.equal(rc.itemCount, 240);
  assert.deepEqual(
    rc.parts.map((p) => [p.item.Exp, p.count]),
    [
      [20000, 238],
      [10000, 1],
      [2000, 1],
    ],
  );

  // 0 经验返回空方案
  assert.deepEqual(decomposeExpOptimal(0, motiveMats), {
    parts: [],
    totalExpProvided: 0,
    overflow: 0,
    itemCount: 0,
  });
});

test('动机养成差额计算：3★/4★/5★ 满级全升格总盎司与跨边界单步升格精确匹配', () => {
  const toBreakSteps = (m) =>
    m.BreakSteps.map((s) => ({
      fromBreak: s.FromBreakLevel,
      toBreak: s.ToBreakLevel,
      atLevel: s.AtLevel,
      needWorldLevel: s.NeedWorldLevel,
      items: s.Items.map((it) => ({ id: it.ID, count: it.Count })),
      money: s.Money,
    }));

  const m3 = motivesJson.motives.find((m) => m.ID === 12031001);
  const m4 = motivesJson.motives.find((m) => m.Rare === 4 && m.MotiveType === 1);
  const m5 = motivesJson.motives.find((m) => m.ID === 12051001);

  const d3 = computeMotiveDelta({
    fromLevel: 1,
    fromBreak: 0,
    toLevel: 80,
    toBreak: 7,
    levelUpCosts: motivesJson.level_up_costs['3'],
    breakSteps: toBreakSteps(m3),
    expMaterials: motivesJson.exp_materials,
  });
  assert.equal(d3.valid, true);
  assert.equal(d3.totalMoney, 572890);
  assert.equal(d3.breakStepsIncluded.length, 7);

  const d4 = computeMotiveDelta({
    fromLevel: 1,
    fromBreak: 0,
    toLevel: 80,
    toBreak: 7,
    levelUpCosts: motivesJson.level_up_costs['4'],
    breakSteps: toBreakSteps(m4),
    expMaterials: motivesJson.exp_materials,
  });
  assert.equal(d4.totalMoney, 859500);

  const d5 = computeMotiveDelta({
    fromLevel: 1,
    fromBreak: 0,
    toLevel: 80,
    toBreak: 7,
    levelUpCosts: motivesJson.level_up_costs['5'],
    breakSteps: toBreakSteps(m5),
    expMaterials: motivesJson.exp_materials,
  });
  assert.equal(d5.totalMoney, 1145780);

  // 同等级跨边界：Lv.20 0阶 → Lv.20 1阶（0 经验，仅计入 0->1 升格消耗）
  const crossBoundary = computeMotiveDelta({
    fromLevel: 20,
    fromBreak: 0,
    toLevel: 20,
    toBreak: 1,
    levelUpCosts: motivesJson.level_up_costs['3'],
    breakSteps: toBreakSteps(m3),
    expMaterials: motivesJson.exp_materials,
  });
  assert.equal(crossBoundary.valid, true);
  assert.equal(crossBoundary.expNeeded, 0);
  assert.equal(crossBoundary.levelMoney, 0);
  assert.equal(crossBoundary.breakStepsIncluded.length, 1);
  assert.equal(crossBoundary.breakStepsIncluded[0].fromBreak, 0);
  assert.equal(crossBoundary.breakStepsIncluded[0].toBreak, 1);

  // 非法区间（目标低于当前）
  const invalid = computeMotiveDelta({
    fromLevel: 40,
    fromBreak: 2,
    toLevel: 30,
    toBreak: 2,
    levelUpCosts: motivesJson.level_up_costs['3'],
    breakSteps: toBreakSteps(m3),
    expMaterials: motivesJson.exp_materials,
  });
  assert.equal(invalid.valid, false);
});

test('角色养成差额计算：Lv.1 0阶 → Lv.80 6阶 + 17 天赋全满合计 3,039,640 盎司', () => {
  const c1001 = charactersJson.characters.find((c) => c.id === 1001);
  const breakSteps = c1001.breakthrough_steps.map((s) => ({
    fromBreak: s.from_break,
    toBreak: s.to_break,
    atLevel: s.at_level,
    needWorldLevel: s.need_world_level,
    items: s.items,
    money: s.money,
  }));
  const skillRanges = {};
  const checkedAttrNodeIds = [];
  for (const tn of c1001.talent_nodes) {
    if (tn.node_kind === 'skill') {
      skillRanges[tn.node_id] = { from: tn.init_level, to: tn.init_level + tn.max_level };
    } else if (tn.node_kind === 'attribute') {
      checkedAttrNodeIds.push(tn.node_id);
    }
  }
  assert.equal(Object.keys(skillRanges).length, 5);
  assert.equal(checkedAttrNodeIds.length, 12);

  const full = computeCharacterDelta({
    fromLevel: 1,
    fromBreak: 0,
    toLevel: 80,
    toBreak: 6,
    levelUpCosts: charactersJson.level_up_costs[String(c1001.rarity)],
    breakSteps,
    expMaterials: charactersJson.exp_materials,
    talentNodes: c1001.talent_nodes,
    talentSelection: { skillRanges, checkedAttrNodeIds },
  });
  assert.equal(full.valid, true);
  assert.equal(full.levelMoney, 1145140);
  assert.equal(full.breakMoney, 354000);
  assert.equal(full.talentMoney, 1540500);
  assert.equal(full.totalMoney, 3039640);
  assert.equal(full.expConversion.overflow, 600);
  assert.ok(full.materials.length > 0);
  assert.ok(full.materials.some((m) => m.bySource.breakthrough > 0));
  assert.ok(full.materials.some((m) => m.bySource.talent > 0));
  assert.ok(full.materials.every((m) => m.count === m.bySource.breakthrough + m.bySource.talent));
});

test('动机副属性 5 档共感缩放与面板/原值多语格式化', () => {
  const m12031001 = motivesJson.motives.find((m) => m.ID === 12031001);
  const baseVal = m12031001.SubAttribute.Values[0]; // 800 (8.00%)
  const scaled = m12031001.RefineGrowth.map((r) => scaleMotiveSubAttribute(baseVal, r.SubAttributeScale));
  assert.deepEqual(scaled, [800, 1000, 1200, 1400, 1600]);

  assert.equal(formatStatValue(523.6875, 'flat', 'zh-CN', 'panel'), '523');
  assert.equal(formatStatValue(523.6875, 'flat', 'zh-CN', 'exact'), '523.6875');
  assert.equal(formatStatValue(371.1103, 'flat', 'en-US', 'panel'), '371');
  assert.equal(formatStatValue(371.1103, 'flat', 'en-US', 'exact'), '371.1103');
  assert.equal(formatStatValue(1648.9, 'flat', 'de-DE', 'panel'), '1.648');
  assert.equal(formatStatValue(2742.96, 'flat', 'de-DE', 'exact'), '2.742,96');
  assert.equal(formatStatValue(1600, 'percent', 'en-US', 'panel'), '16.00%');
});
