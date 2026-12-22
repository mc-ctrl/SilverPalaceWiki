import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderRichText as render,
  stripRichText as strip,
  resolveInlineText,
  renderDialogueRichText as renderDlg,
} from '../src/data/richText.ts';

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

const PROTAG_ZH = { f: '雾宁', m: '海基' };
const PROTAG_EN = { f: 'Munin', m: 'Hugin' };
const PROTAG_KO = { f: '무닌', m: '후긴' };

test('剧情富文本：{PlayerName} 与 <PlayerName> 默认女主视角并附双视角属性', () => {
  assert.equal(
    renderDlg('{PlayerName}·侦探', PROTAG_ZH),
    '<span class="dlg-gv" data-f="雾宁" data-m="海基">雾宁</span>·侦探',
  );
  assert.equal(
    renderDlg('你好，<PlayerName>！', PROTAG_ZH),
    '你好，<span class="dlg-gv" data-f="雾宁" data-m="海基">雾宁</span>！',
  );
});

test('剧情富文本：{SecondPlayerName} 在女主视角指向海基、男主视角指向雾宁', () => {
  assert.equal(
    renderDlg('关于{SecondPlayerName}的线索', PROTAG_ZH),
    '关于<span class="dlg-gv" data-f="海基" data-m="雾宁">海基</span>的线索',
  );
});

test('剧情富文本：{PlayerGender}|gender 与 {SecondPlayerGender}|gender 正确对调', () => {
  assert.equal(
    renderDlg('{PlayerGender}|gender(他,她,它)与{SecondPlayerGender}|gender(弟弟,姐姐)', PROTAG_ZH),
    '<span class="dlg-gv" data-f="她" data-m="他">她</span>与<span class="dlg-gv" data-f="弟弟" data-m="姐姐">弟弟</span>',
  );
});

test('剧情富文本：<Gender M=... F=...> 支持多词、空值与内部嵌套 {SecondPlayerName}', () => {
  assert.equal(
    renderDlg('<Gender M={der Detektiv} F={die Detektivin}>', PROTAG_EN),
    '<span class="dlg-gv" data-f="die Detektivin" data-m="der Detektiv">die Detektivin</span>',
  );
  assert.equal(
    renderDlg('<Gender M={누나} F={{SecondPlayerName}(이)}>', PROTAG_KO),
    '<span class="dlg-gv" data-f="후긴(이)" data-m="누나">후긴(이)</span>',
  );
  assert.equal(
    renderDlg('Prêt<Gender M={} F={e}>', PROTAG_EN),
    'Prêt<span class="dlg-gv" data-f="e" data-m="">e</span>',
  );
});

test('剧情富文本：样式标签包裹主角名且严防 XSS 注入', () => {
  assert.match(
    renderDlg('<Yellow>{PlayerName}</> <script>alert(1)</script>', PROTAG_EN),
    /^<span style="color: var\(--rt-yellow\)"><span class="dlg-gv" data-f="Munin" data-m="Hugin">Munin<\/span><\/span> &lt;script&gt;alert\(1\)&lt;\/script&gt;$/,
  );
  assert.equal(
    renderDlg('{PlayerGender}|gender(<img onerror=1>,"Y")', PROTAG_EN),
    '<span class="dlg-gv" data-f="&quot;Y&quot;" data-m="&lt;img onerror=1&gt;">&quot;Y&quot;</span>',
  );
  assert.doesNotMatch(renderDlg('<Gender M={<b>X</b>} F={"Y"}>', PROTAG_EN), /<b>/);
});

test('红藤秘弈全套花色/印记/版本/超链接富文本无裸标签泄漏', () => {
  const sample =
    '<Snow>雪花</><Flower>蔷薇</><Moon>月牙</><Wind>羽毛</>' +
    '<Colorful>愉悦</>：<H_Red_30_A>x1.5</><H_Blue_30_A>+50</>' +
    '<Lucky>契机</><EnhancementColor><hyperlink id="300">印记传闻</></><PlanetColor><hyperlink id="311">拉格汽水</></>';
  const html = render(sample);
  assert.doesNotMatch(html, /&lt;(Snow|Flower|Moon|Wind|Colorful|Lucky|H_|Enhancement|Planet|hyperlink)/i);
  assert.match(html, /rt-purple.*雪花/);
  assert.match(html, /rt-red.*蔷薇/);
  assert.match(html, /rt-yellow.*月牙/);
  assert.match(html, /rt-green.*羽毛/);
  assert.match(html, /data-term-id="300"/);
  assert.match(html, /data-term-id="311"/);
});

test('<Gender> 显式 M/F 解析与默认 M 向后兼容（雾宁 F / 海基 M 德法文）', () => {
  const deTitle = '<Gender M={Detektiv} F={Detektivin}>';
  const frIntro = 'Prêt<Gender M={} F={e}> à agir ? <Gender M={prêt} F={prête}>';
  assert.equal(resolveInlineText(deTitle), 'Detektiv');
  assert.equal(resolveInlineText(deTitle, { gender: 'M' }), 'Detektiv');
  assert.equal(resolveInlineText(deTitle, { gender: 'F' }), 'Detektivin');
  assert.equal(strip(frIntro, { gender: 'M' }), 'Prêt à agir ? prêt');
  assert.equal(strip(frIntro, { gender: 'F' }), 'Prête à agir ? prête');
  assert.equal(render(deTitle, { gender: 'F' }), 'Detektivin');
  assert.equal(render(frIntro, { gender: 'F' }), 'Prête à agir ? prête');
});
