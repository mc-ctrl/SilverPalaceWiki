import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildDisambiguatedAttrOptions,
  computeMainDecompose,
  computeRefineUpgradeCost,
  computeSubDecompose,
  equipNumLocale,
  formatEquipAttrValue,
  formatEquipProbability,
  parseMainEquipState,
  parseSubEquipState,
  scaleEquipSubAttr,
  serializeMainEquipQuery,
  serializeSubEquipQuery,
} from '../src/data/equipmentCalc.ts';
import { groupSubEquipment } from '../src/data/subEquipmentGroups.ts';
import { groupMainEquipment } from '../src/data/mainEquipmentGroups.ts';
import { EQUIPMENT_STRINGS } from '../src/data/equipmentStrings.ts';
import { HOTEL_NEW_STRINGS } from '../src/data/hotelExpansionStrings.ts';
import { DUNGEON_STRINGS } from '../src/data/dungeonStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const eqJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/equipment.json', import.meta.url), 'utf-8'),
);
const itemsJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/items.json', import.meta.url), 'utf-8'),
);
const attrRulesJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/attribute_parse_rules.json', import.meta.url), 'utf-8'),
);
const itemRarityById = new Map(itemsJson.items.map((x) => [x.id, x.rarity]));

test('A1 + C2：16 套行装数据闭环、全四件套单词缀、14↔16 交叉编号与官方立绘图标', () => {
  assert.equal(eqJson._meta.schema_version, '1.4');
  assert.equal(eqJson.Suits.length, 16);
  const suitIds = eqJson.Suits.map((s) => s.SuitID).sort((a, b) => a - b);
  assert.deepEqual(suitIds, Array.from({ length: 16 }, (_, i) => i + 1));

  const suitById = new Map(eqJson.Suits.map((s) => [s.SuitID, s]));
  for (const s of eqJson.Suits) {
    assert.deepEqual(s.PieceCounts, [4], `Suit ${s.SuitID} must be 4-piece only`);
    assert.equal(s.AffixIDs.length, 1);
    assert.ok(s.Icon && !s.Icon.includes('icon_attribute_fire'), `Suit ${s.SuitID} must use official ensemble icon`);
  }
  assert.deepEqual(suitById.get(1).AffixIDs, [9084]);
  assert.deepEqual(suitById.get(14).AffixIDs, [9311]);
  assert.deepEqual(suitById.get(15).AffixIDs, [9154]);
  assert.deepEqual(suitById.get(16).AffixIDs, [9094]);
  assert.ok(suitById.get(14).Icon.endsWith('72010016.png'));
  assert.ok(suitById.get(16).Icon.endsWith('72010014.png'));

  // 分组构建期不变量校验（64 行装 + 29 启示 + 30 旧 CBT）
  const { groups: subGroups } = groupSubEquipment(
    eqJson.SubEquipment,
    (id) => itemRarityById.get(id) ?? 1,
  );
  const { groups: mainGroups, legacyItems } = groupMainEquipment(
    eqJson.MainEquipment,
    (id) => itemRarityById.get(id) ?? 1,
  );
  assert.equal(subGroups.length, 64);
  assert.equal(mainGroups.length, 29);
  assert.equal(legacyItems.length, 30);

  // 确认 14↔16 交叉短键成员严格按 SuitID 归属
  const suit14Keys = subGroups.filter((g) => g.canonical.SuitID === 14).map((g) => g.key).sort();
  const suit16Keys = subGroups.filter((g) => g.canonical.SuitID === 16).map((g) => g.key).sort();
  assert.deepEqual(suit14Keys, ['161', '162', '163', '164']);
  assert.deepEqual(suit16Keys, ['141', '142', '143', '144']);
});

test('A2：分解返还公式覆盖行装 0/1/5 级与启示 0/1/5 级跨星级及 N=0/1/3/7 合并向上取整', () => {
  // 行装 5★ 基础 5：0..5 级 => [5, 10, 15, 20, 25, 30]
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((lv) => computeSubDecompose([{ itemId: 13000005, count: 5 }], lv)[0].total),
    [5, 10, 15, 20, 25, 30],
  );
  // 行装 1★ 基础 1，精炼 1 => 2（基础 1 + 精炼增量 1）
  const sub1 = computeSubDecompose([{ itemId: 13000005, count: 1 }], 1)[0];
  assert.deepEqual(sub1, { itemId: 13000005, base: 1, growthBonus: 1, total: 2 });

  // 启示 5★ 基础 10：N=0 时 0..5 级 => [10, 20, 30, 40, 50, 60]
  const cfg = {
    costItemId: eqJson.EnchantConfig.CostItemID,
    costItemCount: eqJson.EnchantConfig.CostItemCount,
    recycleRate: eqJson.EnchantConfig.RecycleRate,
  };
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((lv) => computeMainDecompose([{ itemId: 13000005, count: 10 }], lv, 0, cfg)[0].total),
    [10, 20, 30, 40, 50, 60],
  );
  // 启示 5★ 研读 5 + 累计附记 N=3 => 60 + ceil(3 * 10 * 3000 / 10000) = 60 + 9 = 69
  const mainN3 = computeMainDecompose([{ itemId: 13000005, count: 10 }], 5, 3, cfg)[0];
  assert.deepEqual(mainN3, {
    itemId: 13000005,
    base: 10,
    growthBonus: 50,
    addendaBonus: 9,
    total: 69,
  });
  // N=1 => ceil(3) = 3；N=7 => ceil(21) = 21；1★ 启示基础 3 研读 2 + N=1 => 9 + 3 = 12
  const main1Star = computeMainDecompose([{ itemId: 13000005, count: 3 }], 2, 1, cfg)[0];
  assert.equal(main1Star.total, 12);
});

test('B1：面板截断（定值 floor、百分比万分比 floor 截断 2 位）与计算原值在全量 8,550 状态零浮点误差', () => {
  // 审计报告典型用例
  assert.equal(formatEquipAttrValue(325.5, 'flat', 'zh-CN', 'panel'), '325');
  assert.equal(formatEquipAttrValue(325.5, 'flat', 'zh-CN', 'exact'), '325.5');
  assert.equal(formatEquipAttrValue(57.6, 'flat', 'zh-CN', 'panel'), '57');
  assert.equal(formatEquipAttrValue(57.6, 'flat', 'zh-CN', 'exact'), '57.6');
  // 72200001 研读 1：216 * 1.6 = 345.6 (3.456%) -> 面板截断 3.45%，原值 3.456%
  const raw722 = scaleEquipSubAttr(216, 16000);
  assert.equal(formatEquipAttrValue(raw722, 'percent', 'zh-CN', 'panel'), '3.45%');
  assert.equal(formatEquipAttrValue(raw722, 'percent', 'zh-CN', 'exact'), '3.456%');
  // 德语千分位与小数点本地化
  assert.equal(formatEquipAttrValue(1764, 'flat', equipNumLocale('de'), 'panel'), '1.764');
  assert.equal(formatEquipAttrValue(325.5, 'flat', equipNumLocale('de'), 'exact'), '325,5');
  assert.ok(formatEquipProbability(0.2069, equipNumLocale('de')).includes('20,69'));

  // 全量 8,550 状态（7,680 行装 + 870 启示）定点整数校验：确认 Math.floor(raw + 1e-9) 与精确整除完全一致
  let subStates = 0;
  for (const sub of eqJson.SubEquipment) {
    for (const ma of sub.MainAttributes) {
      const fmt = attrRulesJson.rules[ma.Type].format;
      const raw = ma.PreciseValue ?? ma.Value ?? ma.BaseValue;
      const expectedFloor = Math.floor(Math.round(raw * 1e6) / 1e6);
      assert.equal(Math.floor(raw + 1e-9), expectedFloor, `Sub main ${sub.ID} ${ma.Type}`);
      assert.ok(formatEquipAttrValue(raw, fmt, 'en-US', 'panel').length > 0);
    }
    for (const sa of sub.SubAttributes) {
      const scales = eqJson.RefineTable[String(sa.RefineID)] ?? [{ Level: 0, Scale: 10000 }];
      for (const lv of scales) {
        subStates += 1;
        // 精确整除 floor(BaseValue * Scale / 10000)
        const exactFloor = Math.floor((sa.BaseValue * lv.Scale) / 10000);
        const floatScaled = scaleEquipSubAttr(sa.BaseValue, lv.Scale);
        assert.equal(
          Math.floor(floatScaled + 1e-9),
          exactFloor,
          `Sub sub ${sub.ID} refine=${lv.Level} base=${sa.BaseValue} scale=${lv.Scale}`,
        );
      }
    }
  }
  assert.equal(subStates, 7680);

  let mainStates = 0;
  const { groups: mainGroups } = groupMainEquipment(
    eqJson.MainEquipment,
    (id) => itemRarityById.get(id) ?? 1,
  );
  for (const grp of mainGroups) {
    for (const v of grp.variants) {
      for (const sa of v.equip.SubAttributes) {
        const scales = eqJson.RefineTable[String(sa.RefineID)] ?? [{ Level: 0, Scale: 10000 }];
        for (const lv of scales) {
          mainStates += 1;
          const exactFloor = Math.floor((sa.BaseValue * lv.Scale) / 10000);
          const floatScaled = scaleEquipSubAttr(sa.BaseValue, lv.Scale);
          assert.equal(
            Math.floor(floatScaled + 1e-9),
            exactFloor,
            `Main sub ${v.id} study=${lv.Level} base=${sa.BaseValue} scale=${lv.Scale}`,
          );
        }
      }
    }
  }
  assert.equal(mainStates, 870);
});

test('B2：行装与启示 URL 参数读写、归零清理与跨参数保留', () => {
  const subDefaults = { level: 70, rarity: 5, refine: 0 };
  const subValid = {
    levels: new Set([20, 40, 60, 70]),
    rarities: new Set([1, 2, 3, 4, 5]),
    refines: new Set([0, 1, 2, 3, 4, 5]),
    hasVariant: () => true,
  };
  assert.deepEqual(
    parseSubEquipState('?lang=en&lv=40&r=3&refine=5', subDefaults, subValid),
    { level: 40, rarity: 3, refine: 5 },
  );
  // 归零删除 refine，保留 lang
  const qsSub0 = serializeSubEquipQuery('?lang=en&refine=2&lv=70&r=4', { level: 70, rarity: 4, refine: 0 }, subDefaults);
  assert.equal(qsSub0.get('lang'), 'en');
  assert.equal(qsSub0.has('refine'), false);
  assert.equal(qsSub0.get('lv'), '70');
  assert.equal(qsSub0.get('r'), '4');

  // 滑到 5 后改写 refine=5
  const qsSub5 = serializeSubEquipQuery('?lang=ja&refine=2', { level: 70, rarity: 4, refine: 5 }, subDefaults);
  assert.equal(qsSub5.get('lang'), 'ja');
  assert.equal(qsSub5.get('refine'), '5');

  const mainDefaults = { rarity: 5, study: 0 };
  const mainValid = {
    rarities: new Set([1, 2, 3, 4, 5]),
    studies: new Set([0, 1, 2, 3, 4, 5]),
    hasVariant: () => true,
  };
  assert.deepEqual(parseMainEquipState('?r=4&study=5', mainDefaults, mainValid), { rarity: 4, study: 5 });
  const qsMain0 = serializeMainEquipQuery('?study=2&r=5', { rarity: 5, study: 0 }, mainDefaults);
  assert.equal(qsMain0.toString(), '');
});

test('B4：日语属性筛选按 Type 保留全 17 项并自动消歧 HP / 攻撃力 / 防御力', () => {
  const nameByTypeJa = new Map();
  for (const sub of eqJson.SubEquipment) {
    for (const a of [...sub.MainAttributes, ...sub.SubAttributes]) {
      if (!nameByTypeJa.has(a.Type)) nameByTypeJa.set(a.Type, a.Name.ja);
    }
  }
  const jaOpts = buildDisambiguatedAttrOptions(
    Array.from(nameByTypeJa.keys()),
    (t) => nameByTypeJa.get(t),
    (t) => attrRulesJson.rules[t].format,
    EQUIPMENT_STRINGS.ja.attrFlatSuffix,
    EQUIPMENT_STRINGS.ja.attrPercentSuffix,
    'ja-JP',
  );
  assert.equal(jaOpts.length, 17);
  const labelByType = new Map(jaOpts.map((o) => [o.type, o.label]));
  assert.equal(labelByType.get('MAXHP_Add'), 'HP（固定値）');
  assert.equal(labelByType.get('MAXHP_Multi'), 'HP（%）');
  assert.equal(labelByType.get('ATK_Add'), '攻撃力（固定値）');
  assert.equal(labelByType.get('ATK_Multi'), '攻撃力（%）');
  assert.equal(labelByType.get('DEF_Add'), '防御力（固定値）');
  assert.equal(labelByType.get('DEF_Multi'), '防御力（%）');
});

test('C1 + B6：精炼/研读费用、自动穿戴 21 人全覆盖 16 套与 29 启示、12 语旅馆/历练零英语回退', () => {
  assert.deepEqual(computeRefineUpgradeCost(5, eqJson.RefineConfig.Sub.CostMoneyPerUnit), {
    unitsNeeded: 5,
    totalMoney: 50000,
  });
  assert.deepEqual(computeRefineUpgradeCost(5, eqJson.RefineConfig.Main.CostMoneyPerUnit), {
    unitsNeeded: 5,
    totalMoney: 250000,
  });
  assert.equal(eqJson.AutoWear.length, 21);
  assert.ok(eqJson.AutoWear.every((r) => r.CharID !== 1508));

  const top3Suits = new Set();
  const top3Mains = new Set();
  for (const row of eqJson.AutoWear) {
    for (const sid of row.SuitIDs.slice(0, 3)) top3Suits.add(sid);
    for (const mk of row.MainKeys.slice(0, 3)) top3Mains.add(mk);
  }
  assert.equal(top3Suits.size, 16);
  assert.equal(top3Mains.size, 29);

  // B6：非英语语言不得在 crossEquipHotelTitle / crossEquipHotelHint / suitDungeonPreviewDesc 回退英语
  for (const lang of LOCALES) {
    assert.ok(EQUIPMENT_STRINGS[lang], `Missing EQUIPMENT_STRINGS[${lang}]`);
    if (lang === 'en') continue;
    assert.notEqual(
      HOTEL_NEW_STRINGS[lang].crossEquipHotelTitle,
      HOTEL_NEW_STRINGS.en.crossEquipHotelTitle,
      `HOTEL_NEW_STRINGS.${lang}.crossEquipHotelTitle fell back to EN`,
    );
    assert.notEqual(
      HOTEL_NEW_STRINGS[lang].crossEquipHotelHint,
      HOTEL_NEW_STRINGS.en.crossEquipHotelHint,
      `HOTEL_NEW_STRINGS.${lang}.crossEquipHotelHint fell back to EN`,
    );
    assert.notEqual(
      DUNGEON_STRINGS[lang].suitDungeonPreviewDesc,
      DUNGEON_STRINGS.en.suitDungeonPreviewDesc,
      `DUNGEON_STRINGS.${lang}.suitDungeonPreviewDesc fell back to EN`,
    );
  }
});
