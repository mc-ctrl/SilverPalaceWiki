import test from 'node:test';
import assert from 'node:assert/strict';
import { renderRichText as render, stripRichText as strip } from '../src/data/richText.ts';

test('规则弹窗保留段落，兼容转义输入和截断的末段', () => {
  const text = String.raw`\<Title3>【假想实验】\</>\n\<Text> ·卧室的书桌可用于进行假想实验。\</>\n\<Text>&#x20;`;
  assert.equal(strip(text), '【假想实验】\n ·卧室的书桌可用于进行假想实验。\n ');
  assert.match(render(text), /font-display.*【假想实验】<\/span><br><span.*书桌.*<\/span><br><span[^>]*> <\/span>$/);
});

test('火漆印章继承塔罗颜色，知情者恢复普通术语色，保留参数', () => {
  const text = String.raw`每使用<H_Yellow_30_A>{0}</>枚<TarotColor><hyperlink id=\\"310\\">火漆印章</></>，这名<hyperlink id="309">知情者</>获得<H_Red_30_A>x{1}</>可信度`;
  assert.equal(strip(text), '每使用{0}枚火漆印章，这名知情者获得x{1}可信度');
  assert.match(render(text), /rt-yellow.*\{0\}.*rt-tarot.*data-term-id="310"[^>]*inherit[^>]*>火漆印章<\/span><\/span>，这名<span data-term-id="309"[^>]*rt-yellow.*知情者.*rt-red.*x\{1\}/);
});

test('Lua 单值指令和图片不会提前关闭外层样式', () => {
  const text = '<Title>甲<Blank><NBSP><Gender F={Y} M={der {0} X}><img id="a"></>乙<WP_Blackboard Key="k"></>';
  assert.equal(strip(text), '甲\u00a0der {0} X乙—');
  assert.match(render(text), /甲\u00a0der \{0\} X乙<span[^>]*>—<\/span><\/span>$/);
  assert.equal(strip('<InputTypeOnly Type="Gamepad">A</InputTypeOnly><InputTypeOnly Type="Keyboard,Touch">B</InputTypeOnly>'), 'B');
});

test('样式栈兼容命名闭合、未知样式和白字透明度', () => {
  assert.match(render('<S_White22_0.3><FutureStyle>甲</>乙</>'), /ink-primary.*opacity: 0\.3">甲乙<\/span>$/);
  assert.match(render('<i>test</i>'), /italic">test<\/span>$/);
});

test('保留书名和比较符，禁止注入任意 HTML 或链接属性', () => {
  const text = '1 < 2 > 0 <LS 공예품 전시회 포스터> <만물 연구>';
  assert.equal(strip(text), text);
  assert.equal(render(text), '1 &lt; 2 &gt; 0 &lt;LS 공예품 전시회 포스터&gt; &lt;만물 연구&gt;');
  assert.equal(render('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.doesNotMatch(render('<hyperlink id="310" onclick="evil()">A&B</>'), /onclick|evil|A&B/);
});
