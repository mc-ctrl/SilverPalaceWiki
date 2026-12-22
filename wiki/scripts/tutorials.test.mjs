import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCALES } from '../src/data/i18n.ts';
import {
  TUTORIAL_INPUT_DEVICES,
  hasStepDeviceDiff,
  rawStepContentForDevice,
  renderTutorialRichText,
  stripTutorialRichText,
} from '../src/data/tutorialRichText.ts';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const tutorials = JSON.parse(
  readFileSync(path.join(wikiRoot, '..', 'WikiOutput', 'tutorials.json'), 'utf-8'),
);

const RAW_TAG_LEAK_RE = /<(?:\s*\/?\s*(?:InputTypeOnly|RickTextImage_Input|img|Gender|Highlight|S_Increase\d*)\b|\/\>)/i;
const ESCAPED_TAG_LEAK_RE = /&lt;(?:\/?(?:InputTypeOnly|RickTextImage_Input|img|Gender|Highlight|S_Increase\d*)\b)/i;
const EMPTY_ACTION_ZH_RE = /(?:按下|按住|点击|选择|使用|松开)\s*(?:即可|可|可以|结束|，|。)/;

test('教程百科全量 233 页 × 12 语 × 3 设备 = 8,388 组文本渲染零标签残留且零空操作词', () => {
  const texts = tutorials.texts;
  let totalChecked = 0;
  let diffStepCount = 0;

  for (const entry of tutorials.entries) {
    for (const step of entry.steps) {
      if (hasStepDeviceDiff(texts, step.content_ids, 'zh')) {
        diffStepCount += 1;
      }
      for (const lang of LOCALES) {
        const titleRaw = texts[String(step.title_id)]?.[lang] || '';
        assert.ok(titleRaw.trim().length > 0, `empty title step=${step.id} lang=${lang}`);
        const titlePlain = stripTutorialRichText(titleRaw, lang, 'keyboard');
        assert.ok(titlePlain.trim().length > 0, `empty stripped title step=${step.id} lang=${lang}`);
        assert.doesNotMatch(titlePlain, RAW_TAG_LEAK_RE, `raw tag in title step=${step.id} lang=${lang}`);

        for (const device of TUTORIAL_INPUT_DEVICES) {
          const raw = rawStepContentForDevice(texts, step.content_ids, lang, device);
          assert.ok(raw.trim().length > 0, `empty raw content step=${step.id} lang=${lang} device=${device}`);
          const html = renderTutorialRichText(raw, lang, device);
          const plain = stripTutorialRichText(raw, lang, device);
          assert.ok(html.trim().length > 0, `empty html step=${step.id} lang=${lang} device=${device}`);
          assert.ok(plain.trim().length > 0, `empty plain step=${step.id} lang=${lang} device=${device}`);
          assert.doesNotMatch(html, RAW_TAG_LEAK_RE, `raw tag leak in html step=${step.id} lang=${lang} device=${device}`);
          assert.doesNotMatch(html, ESCAPED_TAG_LEAK_RE, `escaped tag leak in html step=${step.id} lang=${lang} device=${device}`);
          assert.doesNotMatch(plain, RAW_TAG_LEAK_RE, `raw tag leak in plain step=${step.id} lang=${lang} device=${device}`);
          if (lang === 'zh') {
            assert.doesNotMatch(plain, EMPTY_ACTION_ZH_RE, `empty action verb step=${step.id} device=${device}: ${plain}`);
          }
          totalChecked += 1;
        }
      }
    }
  }

  assert.equal(totalChecked, 233 * 12 * 3);
  assert.equal(diffStepCount, 13);
});

test('5 个核心三端按键验收样例精确匹配（漂移 / 骑行加速 / 可疑人士活动 / 液银操控 / 钩索和滑索）', () => {
  const texts = tutorials.texts;
  const stepById = new Map(
    tutorials.entries.flatMap((e) => e.steps.map((s) => [s.id, s])),
  );

  // 1) 2000121 漂移：键鼠/手柄保留 <kbd>漂移</kbd>，触屏保留原文“漂移按钮”
  const sDrift = stepById.get(2000121);
  assert.ok(sDrift);
  const driftKb = renderTutorialRichText(rawStepContentForDevice(texts, sDrift.content_ids, 'zh', 'keyboard'), 'zh', 'keyboard');
  const driftGp = renderTutorialRichText(rawStepContentForDevice(texts, sDrift.content_ids, 'zh', 'gamepad'), 'zh', 'gamepad');
  const driftTc = renderTutorialRichText(rawStepContentForDevice(texts, sDrift.content_ids, 'zh', 'touch'), 'zh', 'touch');
  assert.equal(driftKb, driftGp);
  assert.match(driftKb, /<kbd class="tut-kbd">漂移<\/kbd>/);
  assert.match(driftTc, /漂移按钮/);
  assert.doesNotMatch(driftTc, /<kbd/);

  // 2) 2000141 骑行加速：移动端取 1803001303 Touch 分支，键鼠取 1862000111
  const sSpeed = stepById.get(2000141);
  assert.ok(sSpeed);
  assert.equal(sSpeed.content_ids.keyboard, 1862000111);
  assert.equal(sSpeed.content_ids.touch, 1803001303);
  const speedKb = renderTutorialRichText(rawStepContentForDevice(texts, sSpeed.content_ids, 'zh', 'keyboard'), 'zh', 'keyboard');
  const speedTc = renderTutorialRichText(rawStepContentForDevice(texts, sSpeed.content_ids, 'zh', 'touch'), 'zh', 'touch');
  assert.match(speedKb, /<kbd class="tut-kbd">加速<\/kbd>/);
  assert.match(speedTc, /冲刺按钮/);

  // 3) 2001413 可疑人士活动：键鼠=鼠标左键，手柄=手柄右扳机，触屏不插入固定按键
  const sSus = stepById.get(2001413);
  assert.ok(sSus);
  const susKb = renderTutorialRichText(rawStepContentForDevice(texts, sSus.content_ids, 'zh', 'keyboard'), 'zh', 'keyboard');
  const susGp = renderTutorialRichText(rawStepContentForDevice(texts, sSus.content_ids, 'zh', 'gamepad'), 'zh', 'gamepad');
  const susTc = renderTutorialRichText(rawStepContentForDevice(texts, sSus.content_ids, 'zh', 'touch'), 'zh', 'touch');
  assert.match(susKb, /<kbd class="tut-kbd">鼠标左键<\/kbd>/);
  assert.match(susGp, /<kbd class="tut-kbd">手柄右扳机<\/kbd>/);
  assert.doesNotMatch(susTc, /<kbd/);

  // 4) 2002412 液银操控：滚轮 / 方向键上下 / 距离控制按钮 三端各异
  const sKin = stepById.get(2002412);
  assert.ok(sKin);
  const kinKb = renderTutorialRichText(rawStepContentForDevice(texts, sKin.content_ids, 'zh', 'keyboard'), 'zh', 'keyboard');
  const kinGp = renderTutorialRichText(rawStepContentForDevice(texts, sKin.content_ids, 'zh', 'gamepad'), 'zh', 'gamepad');
  const kinTc = renderTutorialRichText(rawStepContentForDevice(texts, sKin.content_ids, 'zh', 'touch'), 'zh', 'touch');
  assert.match(kinKb, /<kbd class="tut-kbd">鼠标滚轮<\/kbd>/);
  assert.match(kinGp, /<kbd class="tut-kbd">手柄方向键上下<\/kbd>/);
  assert.match(kinTc, /距离控制按钮/);

  // 5) 2009111 钩索和滑索：SpecialMoveAction 标作钩索操作，绝不误标「退出」
  const sHook = stepById.get(2009111);
  assert.ok(sHook);
  const hookKb = renderTutorialRichText(rawStepContentForDevice(texts, sHook.content_ids, 'zh', 'keyboard'), 'zh', 'keyboard');
  assert.match(hookKb, /<kbd class="tut-kbd">钩索操作<\/kbd>/);
  assert.doesNotMatch(hookKb, /退出/);
});

test('未知 RickTextImage_Input 或 img 键主动抛出异常，绝不静默吞掉', () => {
  assert.throws(
    () => renderTutorialRichText('按下<RickTextImage_Input Key="UnknownFutureKey"/>测试', 'zh', 'keyboard'),
    /Unknown RickTextImage_Input Key/,
  );
  assert.throws(
    () => renderTutorialRichText('点击<img id="UnknownGamepadButton"/>测试', 'zh', 'gamepad'),
    /Unknown tutorial <img id>/,
  );
});
