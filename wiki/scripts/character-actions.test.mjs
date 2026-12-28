import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOCALES } from '../src/data/i18n.ts';
import { CHARACTER_ACTION_STRINGS } from '../src/data/characterActionStrings.ts';
import {
  buildActionSlugDirectory,
  computeTrackBarGeometry,
  formatActionTitle,
  formatCompactNum,
  formatFrameRange,
  formatFrameValue,
  formatRangesList,
  frameToMs,
  isActionCoaxialFeatured,
  isActionPoiseFeatured,
  isActionTenacityFeatured,
  sanitizeCharacterActionShard,
  summarizeStatePoise,
} from '../src/data/characterActions.ts';

const indexJson = JSON.parse(
  readFileSync(new URL('../../WikiOutput/character_actions/index.json', import.meta.url), 'utf-8'),
);
const loadRawShard = (cid) =>
  JSON.parse(
    readFileSync(new URL(`../../WikiOutput/character_actions/${cid}.json`, import.meta.url), 'utf-8'),
  );

const ACTION_LEAK_RE =
  /\b(?:ANConfig\w*|DT_Summoned\w*|DT_Attack\w*|DT_SkillData\w*|DA_Registry|BP_CustomizedProcess\w*|ATK_BreakForce|ATK_BreakBlock|ATK_BodyPartForce|DEF_Tenacity|DEF_Damage_Sub_Rate|StartFrame|Allow_Permyriad|0x94CB814|ExpectHitCount|OpenList|CloseList|PreSpecialTag|TriggerTag|LegacyDamageID|SetInvalid|Inoperable|UnSwitchable|CoaxialWindow|CanCombo|IgnoreStart|LK_Key_\w*|LK_None|TeamStamina|AttackEventCheck|CheckCoaxialState\w*|ComplexCondition|DepotCheck|ListenPreFieldSimulation|RandomRedirector\w*|TeamResMonitor|RangeCheck_Condition|DamageID|SkillID|Rogue5|Window01|OneSide|NikkeShoot\w*|Fangdai|UltimateNewNew|State\d+|SkillType_\w+)\b|Battle\.Data\.Attackinfo|\bIDA\b/;

test('60 Hz 帧/毫秒换算与半开区间格式化（保留默认起点 * 且绝不擅自 +1）', () => {
  assert.equal(frameToMs(0), 0);
  assert.equal(frameToMs(12), 200);
  assert.equal(frameToMs(17), 283);
  assert.equal(frameToMs(60), 1000);
  assert.equal(formatFrameValue(12, 'frame'), 'F12');
  assert.equal(formatFrameValue(12, 'ms'), '200ms');

  assert.equal(formatFrameRange(12, 17, 'frame'), '[12, 17)');
  assert.equal(formatFrameRange(12, 17, 'ms'), '[200, 283)ms');
  assert.equal(formatFrameRange(null, 22, 'frame'), '[0*, 22)');
  assert.equal(formatFrameRange(null, 22, 'ms'), '[0*, 367)ms');
  assert.equal(formatRangesList([[22, 90]], 'frame', '无'), '[22, 90)');
  assert.equal(formatRangesList([], 'frame', '无'), '无');
  assert.equal(formatCompactNum(100000), '100,000');
  assert.equal(formatCompactNum(null, '未配置'), '未配置');
});

test('三轨水平时间条几何计算（含退出延续虚线尾段与越界裁剪）', () => {
  const g1 = computeTrackBarGeometry(12, 17, 100, 0);
  assert.equal(g1.leftPct, 12);
  assert.equal(g1.widthPct, 5);
  assert.equal(g1.continueWidthPct, 0);
  assert.equal(g1.clipped, false);

  const g2 = computeTrackBarGeometry(null, 20, 20, 12);
  assert.equal(g2.leftPct, 0);
  assert.ok(g2.widthPct > 60 && g2.widthPct < 65);
  assert.ok(g2.continueWidthPct > 35 && g2.continueWidthPct < 40);
  assert.equal(g2.clipped, true);
});

test('真实分片脱敏投影验证：法索 & 蓝舌重叠动态韧性、尔阁 0 占位过滤、雾宁取消与合轴、全 21 人零内部变量泄露', () => {
  assert.equal(indexJson.stats.character_count, 21);
  assert.equal(indexJson.stats.attack_count, 740);
  assert.equal(indexJson.hit_type_priority.HEAVY, 3);
  assert.equal(indexJson.hit_type_priority.STEPCOUNTER, 4);
  assert.equal(indexJson.hit_type_priority.STEPCOUNTERSP, 5);

  const raw1003 = loadRawShard(1003);
  const pub1003 = sanitizeCharacterActionShard(raw1003);
  const dir1003 = buildActionSlugDirectory(raw1003);
  const f4Key = dir1003.get('firtho_attack4')?.key;
  const f4 = pub1003.actions.find((a) => a.key === f4Key);
  assert.ok(f4);
  assert.equal(isActionTenacityFeatured(f4), true);
  const f4Poise = summarizeStatePoise(f4.states[0].poise_defense, pub1003.base_tenacity);
  assert.equal(f4Poise.maxTenacity, 120);
  assert.equal(f4Poise.maxTenacityDelta, 100);

  const raw1010 = loadRawShard(1010);
  const pub1010 = sanitizeCharacterActionShard(raw1010);
  const dir1010 = buildActionSlugDirectory(raw1010);
  const skKey = dir1010.get('skink_chainskill')?.key;
  const sk = pub1010.actions.find((a) => a.key === skKey);
  assert.ok(sk);
  const skPoise = summarizeStatePoise(sk.states[0].poise_defense, pub1010.base_tenacity);
  assert.equal(skPoise.maxTenacity, 180);

  const raw1007 = loadRawShard(1007);
  const pub1007 = sanitizeCharacterActionShard(raw1007);
  const dir1007 = buildActionSlugDirectory(raw1007);
  const a1Key = dir1007.get('argos_attack1')?.key;
  const a1 = pub1007.actions.find((a) => a.key === a1Key);
  assert.ok(a1);
  assert.equal(isActionTenacityFeatured(a1), false);

  const raw1001 = loadRawShard(1001);
  const pub1001 = sanitizeCharacterActionShard(raw1001);
  assert.ok(pub1001.actions.some((a) => isActionPoiseFeatured(a)));
  assert.ok(pub1001.actions.some((a) => isActionCoaxialFeatured(a)));
  const nikkeDir = buildActionSlugDirectory(raw1001).get('munin_nikkeshoot_stand');
  assert.ok(nikkeDir);
  const nikkeTitle = formatActionTitle(
    nikkeDir.title,
    [],
    CHARACTER_ACTION_STRINGS.zh.skillTypes,
    CHARACTER_ACTION_STRINGS.zh.actionQualifiers,
    CHARACTER_ACTION_STRINGS.zh.seqFmt,
  );
  assert.ok(!/nikke/i.test(nikkeTitle) && nikkeTitle.includes('射击'), `expected sanitized title, got ${nikkeTitle}`);

  // All 21 sanitized public shards must contain ZERO internal variable/table/class/dev-codename strings
  for (const cid of Object.keys(indexJson.stats.characters)) {
    const pub = sanitizeCharacterActionShard(loadRawShard(cid));
    const serialized = JSON.stringify(pub);
    const leak = ACTION_LEAK_RE.exec(serialized);
    assert.equal(leak, null, `character ${cid} public shard leaked internal token: ${leak?.[0]}`);
  }
});

test('12 语动作时间轴词典结构完整且零内部变量/表名/逆向术语泄露', () => {
  const zhKeys = Object.keys(CHARACTER_ACTION_STRINGS.zh).sort();
  for (const lang of LOCALES) {
    const pack = CHARACTER_ACTION_STRINGS[lang];
    assert.ok(pack, `missing locale pack: ${lang}`);
    assert.deepEqual(Object.keys(pack).sort(), zhKeys, `key mismatch for locale ${lang}`);
    const serialized = JSON.stringify(pack);
    const leak = ACTION_LEAK_RE.exec(serialized);
    assert.equal(leak, null, `locale ${lang} action dict leaked internal token: ${leak?.[0]}`);
    for (const k of zhKeys) {
      const val = pack[k];
      if (typeof val === 'string') {
        assert.ok(val.trim().length > 0, `empty string ${lang}.${k}`);
      } else if (val && typeof val === 'object') {
        const subKeys = Object.keys(CHARACTER_ACTION_STRINGS.zh[k]).sort();
        assert.deepEqual(Object.keys(val).sort(), subKeys, `nested key mismatch ${lang}.${k}`);
        for (const sk of subKeys) {
          assert.ok(String(val[sk]).trim().length > 0, `empty nested ${lang}.${k}.${sk}`);
        }
      }
    }
  }
});
