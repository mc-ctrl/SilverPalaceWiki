import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOCALES } from '../src/data/i18n.ts';
import { ENEMY_MOVE_STRINGS } from '../src/data/enemyMoveStrings.ts';
import {
  computeTrackBarGeometry,
  formatAngleRange,
  formatDistanceMeters,
  formatEnemyMoveTitle,
  formatEnemyMultiplier,
  formatEnemyScaleRange,
  formatFrameRange,
  formatFrameValue,
  formatHpRatioRange,
  frameToMs,
  sanitizeEnemyMovesShard,
  summarizeEnemyStatePoise,
} from '../src/data/enemyMoves.ts';

const indexJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/enemy_moves/index.json', import.meta.url), 'utf-8'),
);
const loadRawShard = (eid) =>
  JSON.parse(
    readFileSync(new URL(`../../WikiOutput/enemy_moves/${eid}.json`, import.meta.url), 'utf-8'),
  );

// 严格零内部信息泄露正则：所有公开分片与 12 语词典中绝不可出现内部任务名、表名、资产名、调试键与 IDA 偏移
const ENEMY_LEAK_RE =
  /\b(?:ANConfig\w*|SPSTask_\w*|DT_Monster\w*|DT_Attack\w*|DT_BlockDefense|DT_Summoned\w*|DT_BattleMonster\w*|DA_BattleMonsterSystemConfig|ESkillState|ESPAttackWarningType|AttackWarningYellow|AttackWarningRed|AttackWarningBlue|skill_tag_id|skill_group_ids|runtime_stem|source_tables|base_weight_audit|target_buff_apply_id|ai_template_id|instance_ids|expect_hit_count|legacy_id|bgid|ScorpionTail_|Rex_Stick_|RedBack_|Candleman_|SilverFish_|MementoMori_|Quarterback_|State\d+|0x[0-9A-Fa-f]{6,})\b|\bIDA\b/;

test('60 Hz 帧/毫秒换算、倍率、距离、血量与角度格式化', () => {
  assert.equal(frameToMs(0), 0);
  assert.equal(frameToMs(60), 1000);
  assert.equal(formatFrameValue(99, 'frame'), 'F99');
  assert.equal(formatFrameValue(99, 'ms'), '1650ms');
  assert.equal(formatFrameRange(56, 99, 'frame'), '[56, 99)');
  assert.equal(formatFrameRange(null, 149, 'frame'), '[0*, 149)');
  assert.equal(formatFrameRange(null, 149, 'ms'), '[0*, 2483)ms');

  assert.equal(formatEnemyMultiplier(2.8), '280%');
  assert.equal(formatEnemyMultiplier(0.61), '61%');
  assert.equal(formatEnemyMultiplier(null, '—'), '—');

  assert.equal(formatDistanceMeters([1500, 9999], 'm'), '≥ 15m');
  assert.equal(formatDistanceMeters([0, 600], 'm'), '≤ 6m');
  assert.equal(formatDistanceMeters([300, 1200], 'm'), '3m–12m');
  assert.equal(formatDistanceMeters([0, 9999], 'm'), null);

  assert.equal(formatHpRatioRange([0, 1]), null);
  assert.equal(formatHpRatioRange([0, 0.5]), '≤ 50% HP');
  assert.equal(formatHpRatioRange([0.3, 0.8]), '30%–80% HP');

  assert.equal(formatAngleRange([0, 360]), null);
  assert.equal(formatAngleRange([0, 90]), '0°–90°');

  const g = computeTrackBarGeometry(null, 149, 166, 0);
  assert.equal(g.leftPct, 0);
  assert.ok(g.widthPct > 89 && g.widthPct < 91);
});

test('真实分片脱敏投影验证：蝎尾正负韧性破绽窗、雷可司弹反回敬、赤背蛛锁晕顶、生与死同阵营隔离、全 98 怪零泄露', () => {
  assert.equal(indexJson.stats.public_archetype_count, 102);
  assert.equal(indexJson.stats.archetypes_with_moves, 98);
  assert.deepEqual(indexJson.stats.archetypes_without_moves, [33001, 81001, 83001, 83002]);

  // 31006 蝎尾：负韧性 -9999 破绽窗 & BossRush 冷却覆写 & 蓝光格挡
  const raw31006 = loadRawShard(31006);
  const pub31006 = sanitizeEnemyMovesShard(raw31006);
  const m1Idx = raw31006.moves.findIndex((m) => m.skill_tag_id === 3100601);
  const m1 = pub31006.moves[m1Idx];
  assert.ok(m1);
  assert.equal(m1.attack_summary.scale_max, 2.8);
  assert.equal(m1.attack_summary.max_break_force, 80);
  assert.equal(m1.attack_summary.breaks_super_armor_normal, true);
  assert.equal(m1.attack_summary.has_undefusable, false);
  const poise1 = summarizeEnemyStatePoise(m1.states[0].poise_defense);
  assert.equal(poise1.hasVulnerableWindow, true);
  assert.equal(poise1.minTenacityDelta, -9999);
  assert.equal(poise1.maxTenacityDelta, 70);
  const bossRush = pub31006.scenarios.find((s) => s.kind === 'boss_rush');
  assert.ok(bossRush);
  assert.ok(Object.keys(bossRush.cooldown_overrides).length >= 3);

  // 71001 雷可司·督察：3 阶段 + 弹反回敬
  const raw71001 = loadRawShard(71001);
  const pub71001 = sanitizeEnemyMovesShard(raw71001);
  const r1Idx = raw71001.moves.findIndex((m) => m.skill_tag_id === 7100101);
  const r1 = pub71001.moves[r1Idx];
  assert.equal(r1.states.length, 3);
  assert.equal(r1.attack_summary.max_parry_stun_add, 0.5);
  assert.equal(r1.attack_summary.max_parry_bleed_add, 1.2);

  // 72001 赤背蛛：lock_stun_value (MaxStun-1)
  const raw72001 = loadRawShard(72001);
  const pub72001 = sanitizeEnemyMovesShard(raw72001);
  const sp2Idx = raw72001.moves.findIndex((m) => m.skill_tag_id === 7200102);
  const sp2 = pub72001.moves[sp2Idx];
  assert.equal(summarizeEnemyStatePoise(sp2.states[0].poise_defense).hasLockStunValue, true);

  // 70101 生与死：SameTeam + Truth_Damage (0.03) 不混入对玩家倍率汇总 (2×300%)
  const raw70101 = loadRawShard(70101);
  const pub70101 = sanitizeEnemyMovesShard(raw70101);
  const d11Idx = raw70101.moves.findIndex((m) => m.skill_tag_id === 70101011);
  const d11 = pub70101.moves[d11Idx];
  assert.equal(d11.attack_summary.has_same_team_effect, true);
  assert.equal(d11.attack_summary.hit_count, 2);
  assert.equal(d11.attack_summary.scale_min, 3);
  assert.equal(d11.attack_summary.scale_max, 3);
  const sameTeamHit = d11.states[0].hits.find((h) => h.target_scope === 'SameTeam');
  assert.ok(sameTeamHit);
  assert.equal(sameTeamHit.damage_cal_type, 'Truth_Damage');
  assert.equal(sameTeamHit.source_attr, 'Target_MAXHP');
  assert.equal(sameTeamHit.scale, 0.03);

  // 30001 匪帮打手：AttackInterval 40000 -> 4s 且过滤 Teaching_YellowWarning
  const pub30001 = sanitizeEnemyMovesShard(loadRawShard(30001));
  assert.equal(pub30001.scenarios.length, 2);
  assert.equal(pub30001.scenarios[1].attack_interval_sec, 4);

  // 全量 98 份公开分片严格通过零内部标识符泄露检查
  for (const entry of indexJson.enemies) {
    if (!entry.has_moves) continue;
    const pub = sanitizeEnemyMovesShard(loadRawShard(entry.enemy_id));
    const serialized = JSON.stringify(pub);
    const leak = ENEMY_LEAK_RE.exec(serialized);
    assert.equal(leak, null, `enemy ${entry.enemy_id} public shard leaked internal token: ${leak?.[0]}`);
  }
});

test('12 语语义自动命名与人工增强层覆盖优先级', () => {
  const pub31006 = sanitizeEnemyMovesShard(loadRawShard(31006));
  const move = structuredClone(pub31006.moves[0]);
  const zh = ENEMY_MOVE_STRINGS.zh;
  const labels = {
    moveSeqFmt: zh.moveSeqFmt,
    roleLabels: zh.roleLabels,
    attackTypeMelee: zh.attackTypeMelee,
    attackTypeRange: zh.attackTypeRange,
    strikeStrike: zh.strikeStrike,
    strikeSlash: zh.strikeSlash,
    strikePierce: zh.strikePierce,
    warningShort: zh.warningShort,
  };

  // 默认无人工名 -> 自动语义命名
  const autoTitle = formatEnemyMoveTitle(move, 'zh', labels);
  assert.ok(autoTitle.includes('招式 01') && autoTitle.includes('红光'), `unexpected auto title: ${autoTitle}`);
  assert.equal(formatEnemyScaleRange(move.attack_summary, zh.zeroDamageTag), '280%');

  // editorial_named / video_verified 优先覆盖
  move.editorial = {
    verification: 'video_verified',
    names: { zh: '旋斩重击', en: 'Spinning Heavy Slash' },
  };
  assert.equal(formatEnemyMoveTitle(move, 'zh', labels), '旋斩重击');
  assert.equal(formatEnemyMoveTitle(move, 'en', labels), 'Spinning Heavy Slash');
});

test('12 语敌人招式词典结构完整且零内部标识符泄露', () => {
  const zhKeys = Object.keys(ENEMY_MOVE_STRINGS.zh).sort();
  for (const lang of LOCALES) {
    const pack = ENEMY_MOVE_STRINGS[lang];
    assert.ok(pack, `missing locale pack: ${lang}`);
    assert.deepEqual(Object.keys(pack).sort(), zhKeys, `key mismatch for locale ${lang}`);
    const serialized = JSON.stringify(pack);
    const leak = ENEMY_LEAK_RE.exec(serialized);
    assert.equal(leak, null, `locale ${lang} enemy move dict leaked internal token: ${leak?.[0]}`);
    for (const k of zhKeys) {
      const val = pack[k];
      if (typeof val === 'string') {
        assert.ok(val.trim().length > 0, `empty string ${lang}.${k}`);
      } else if (val && typeof val === 'object') {
        const subKeys = Object.keys(ENEMY_MOVE_STRINGS.zh[k]).sort();
        assert.deepEqual(Object.keys(val).sort(), subKeys, `nested key mismatch ${lang}.${k}`);
        for (const sk of subKeys) {
          assert.ok(String(val[sk]).trim().length > 0, `empty nested ${lang}.${k}.${sk}`);
        }
      }
    }
  }
});
