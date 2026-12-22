/** UE 样式名映射到 Wiki 双主题色。字号由页面排版决定。 */
const STYLE_COLORS: Record<string, string> = {
  Yellow: 'var(--rt-yellow)',
  White: 'var(--ink-primary)',
  Grey: 'var(--rt-grey)',
  Orange: 'var(--rt-orange)',
  Red: 'var(--rt-red)',
  Green: 'var(--rt-green)',
  Blue: 'var(--rt-blue)',
  Purple: 'var(--rt-purple)',
  Highlight: 'var(--rt-yellow)',
  Warn: 'var(--rt-orange)',
  Increase: 'var(--rt-green)',
  Constant: 'var(--rt-constant)',
  Black: 'var(--ink-primary)',
  Mail: 'var(--ink-primary)',
  Title: 'var(--ink-primary)',
  // UIJson/Common/Font_RichTextStyle/DT_RichTextData_Balatro_hyperlink
  TarotColor: 'var(--rt-tarot)',
  MultiplierColor: 'var(--rt-red)',
  ChipColor: 'var(--rt-blue)',
  EnhancementColor: 'var(--rt-blue)',
  GameEffectColor: 'var(--ink-primary)',
  StickerEffectColor: 'var(--rt-purple)',
  PlanetColor: 'var(--rt-blue)',
  GeneralAccentColor: 'var(--rt-yellow)',
  Eternal: 'var(--rt-purple)',
  Colorful: 'var(--rt-blue)',
  Lucky: 'var(--rt-yellow)',
  Wind: 'var(--rt-green)',
  Flower: 'var(--rt-red)',
  Snow: 'var(--rt-purple)',
  Moon: 'var(--rt-yellow)',
};

export type InlineGender = 'M' | 'F';

export interface RichTextOptions {
  gender?: InlineGender;
}

// UIManager/RichTextParser 中不需要样式栈的替换，名称、搜索等纯文本也会用到。
export function resolveInlineText(text: string, opts?: RichTextOptions): string {
  if (!text.includes('<')) return text;
  const prefer = opts?.gender === 'F' ? 'F' : 'M';
  const fallback = prefer === 'F' ? 'M' : 'F';
  return text
    // 静态站按键盘设备展示，无法获取的玩家名、遮罩使用占位符。
    .replace(/<InputTypeOnly\s+Type="([^"]*)">([\s\S]*?)<\/InputTypeOnly>/gi,
      (_, types: string, body: string) => types.split(/\s*,\s*/).includes('Keyboard') ? body : '')
    .replace(/<PlayerName>|<TextMask\s+[^<>]*>/gi, '—')
    .replace(/<Blank>/gi, '')
    .replace(/<NBSP>/gi, '\u00a0')
    .replace(/<Gender\s+([^<>]*)>/gi, (_, attrs: string) => {
      // 默认沿用 M 分支（不干扰剧情玩家视角）；角色自有字段可显式传入 gender='F'。
      const value = (key: string) => attrs.match(
        new RegExp(String.raw`(?:^|\s)${key}\s*=\s*(?:\{((?:[^{}]|\{[^{}]*\})*)\}|([^\s]+))`, 'i'),
      );
      const branch = value(prefer) ?? value(fallback);
      return branch?.[1] ?? branch?.[2] ?? '';
    });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function styleForTag(trimmed: string): string | null {
  if (trimmed === 'u') return 'text-decoration: underline';
  if (trimmed === 's') return 'text-decoration: line-through; opacity: 0.72';
  if (trimmed === 'i') return 'font-style: italic';
  // DT_RichTextData_RulePopup 使用衬线标题，Text_Light 单独高亮。
  if (trimmed === 'Title3' || trimmed === 'Title') {
    return 'font-family: var(--font-display); color: var(--ink-primary); font-weight: 600';
  }
  if (trimmed === 'Text_Light') return 'color: var(--rt-yellow); font-weight: 600';
  if (trimmed === 'Text') return 'color: inherit';
  if (/^L_Quality_Gold/i.test(trimmed)) return 'color: var(--r5); font-weight: 600';
  if (/^L_Quality_Purple/i.test(trimmed)) return 'color: var(--r4); font-weight: 600';

  const body = trimmed.replace(/^(_?[HS]_(?:Login_)?|_3DS_|n)/, '');
  const match = body.match(/^([A-Za-z]+)([\d.]*(?:_[A-Za-z0-9.]+)*)$/);
  if (!match || !Object.prototype.hasOwnProperty.call(STYLE_COLORS, match[1])) return null;
  const color = STYLE_COLORS[match[1]];

  const parts = match[2].split('_');
  let opacity: string | null = null;
  let bold = false;
  for (const part of parts) {
    if (part === '') continue;
    if (/^\d+(\.\d+)?$/.test(part)) {
      const n = Number(part);
      if (n > 0 && n < 1) opacity = part;
    } else if (part === 'B') {
      bold = true;
    }
  }

  const styles: string[] = [`color: ${color}`];
  if (opacity) styles.push(`opacity: ${opacity}`);
  if (bold) styles.push('font-weight: 600');
  return styles.join('; ');
}

/** 同一套分词用于 HTML 与摘要。匿名 </> 只关闭一层，单值指令不入栈。 */
function parseRichText(input: string, html: boolean, opts?: RichTextOptions): string {
  if (!input) return '';
  if (!html && !/[<\\&\r]/.test(input)) return input;
  const text = resolveInlineText(input
    .replace(/\\+(?=<\/?[\w>])/g, '')
    .replace(/\\r\\n|\\n|\r\n?/g, '\n')
    .replace(/&#(?:x20|32);/gi, ' '), opts);
  const stack: { name: string; styled: boolean }[] = [];
  const parts: string[] = [];
  const literal = (s: string) => parts.push(html ? escapeHtml(s).replace(/\n/g, '<br>') : s);
  function close() {
    if (stack.pop()?.styled && html) parts.push('</span>');
  }

  let offset = 0;
  for (const token of text.matchAll(/<(\/?)([\w.]*)([^<>]*?)>/g)) {
    literal(text.slice(offset, token.index));
    offset = token.index! + token[0].length;
    const [, closing, name, attrs] = token;
    if (closing) {
      if (!name || stack.at(-1)?.name === name) close();
      else literal(token[0]);
      continue;
    }
    if (/^WP_Blackboard$/i.test(name)) {
      parts.push(html ? '<span style="color: var(--ink-muted)">—</span>' : '—');
      continue;
    }
    const image = /^(img|RickTextImage_Input)$/i.test(name);
    if (attrs.endsWith('/')) continue;
    if (image && !text.startsWith('</>', offset)) continue;

    const link = /^(popuplink|hyperlink)$/i.test(name);
    let style = styleForTag(name);
    let data = '';
    if (link) {
      const id = attrs.match(/\bid\s*=\s*\\*["']?(\d+)\b/i)?.[1];
      if (id) data = ` data-term-id="${id}"`;
      const color = stack.some(frame => frame.styled) ? 'inherit' : 'var(--rt-yellow)';
      style = `color: ${color}; text-decoration: underline dotted; text-underline-offset: 2px`;
    }
    if (!style && !image && !(/^[A-Z_]\w*$/.test(name) && !attrs && text.includes('</>', offset))) {
      // 保留比较符、书名等正文中的尖括号，绝不透传 HTML。
      literal(token[0]);
      continue;
    }
    stack.push({ name, styled: !!style });
    if (html && style) parts.push(`<span${data} style="${style}">`);
  }
  literal(text.slice(offset));
  while (stack.length) close();
  return parts.join('');
}

export function renderRichText(text: string, opts?: RichTextOptions): string {
  return parseRichText(text, true, opts);
}

export function stripRichText(text: string, opts?: RichTextOptions): string {
  return parseRichText(text, false, opts);
}

export interface ProtagonistNames {
  f: string;
  m: string;
}

const GV_SENTINEL_START = '\uE000';
const GV_SENTINEL_END = '\uE001';

function substitutePlayerNamesForGender(text: string, protagonist: ProtagonistNames, isMale: boolean): string {
  const selfName = isMale ? protagonist.m : protagonist.f;
  const siblingName = isMale ? protagonist.f : protagonist.m;
  return text
    .replace(/\{PlayerName\}|<PlayerName>/gi, selfName)
    .replace(/\{SecondPlayerName\}|<SecondPlayerName>/gi, siblingName);
}

/**
 * 剧情对话专用富文本渲染器：
 * - 完整保留既有安全分词、样式栈与 HTML 转义；
 * - 将 {PlayerName} / <PlayerName> / {SecondPlayerName} /
 *   {PlayerGender}|gender(M,F[,N]) / {SecondPlayerGender}|gender(M,F[,N]) /
 *   <Gender M=... F=...> 渲染为双视角 <span class="dlg-gv" data-f="..." data-m="...">F值</span>
 *   （默认展示女主视角，由前端脚本按 localStorage 实时切换）。
 */
export function renderDialogueRichText(input: string, protagonist: ProtagonistNames): string {
  if (!input) return '';
  const sanitized = input
    .replace(/[\uE000\uE001]/g, '')
    .replace(/\\+(?=<\/?[\w>])/g, '')
    .replace(/\\r\\n|\\n|\r\n?/g, '\n')
    .replace(/&#(?:x20|32);/gi, ' ')
    .replace(/<InputTypeOnly\s+Type="([^"]*)">([\s\S]*?)<\/InputTypeOnly>/gi, (_, types: string, body: string) =>
      types.split(/\s*,\s*/).includes('Keyboard') ? body : '',
    )
    .replace(/<TextMask\s+[^<>]*>/gi, '—')
    .replace(/<Blank>/gi, '')
    .replace(/<NBSP>/gi, '\u00a0');

  const gvTokens: Array<{ f: string; m: string }> = [];
  const pushGv = (fVal: string, mVal: string): string => {
    const idx = gvTokens.length;
    gvTokens.push({ f: fVal, m: mVal });
    return `${GV_SENTINEL_START}${idx}${GV_SENTINEL_END}`;
  };

  // 1. 先处理 <Gender M=... F=...>（允许内部嵌套 {PlayerName}/{SecondPlayerName} 与空值 M={}）
  let prepared = sanitized.replace(/<Gender\s+([^<>]*)>/gi, (_, attrs: string) => {
    const pick = (key: string): string | null => {
      const m = attrs.match(
        new RegExp(String.raw`(?:^|\s)${key}\s*=\s*(?:\{((?:[^{}]|\{[^{}]*\})*)\}|([^\s]+))`, 'i'),
      );
      if (!m) return null;
      return m[1] !== undefined ? m[1] : (m[2] ?? '');
    };
    const rawM = pick('M');
    const rawF = pick('F');
    const mStr = substitutePlayerNamesForGender(rawM ?? rawF ?? '', protagonist, true);
    const fStr = substitutePlayerNamesForGender(rawF ?? rawM ?? '', protagonist, false);
    if (fStr === mStr) return fStr;
    return pushGv(fStr, mStr);
  });

  // 2. 处理 UE NamedFormatText {PlayerGender}|gender(M,F[,N]) 与 {SecondPlayerGender}|gender(M,F[,N])
  prepared = prepared.replace(/\{(PlayerGender|SecondPlayerGender)\}\|gender\(([^)]*)\)/gi, (_, who: string, argsRaw: string) => {
    const parts = argsRaw.split(',');
    const argM = parts[0] ?? '';
    const argF = parts.length >= 2 ? parts[1] : argM;
    const isSecond = who.toLowerCase() === 'secondplayergender';
    // 主角为女时 SecondPlayer 为男（取 argM）；主角为男时 SecondPlayer 为女（取 argF）
    const fVal = substitutePlayerNamesForGender(isSecond ? argM : argF, protagonist, false);
    const mVal = substitutePlayerNamesForGender(isSecond ? argF : argM, protagonist, true);
    if (fVal === mVal) return fVal;
    return pushGv(fVal, mVal);
  });

  // 3. 处理独立主角名与血亲名占位符
  prepared = prepared
    .replace(/\{PlayerName\}|<PlayerName>/gi, () => pushGv(protagonist.f, protagonist.m))
    .replace(/\{SecondPlayerName\}|<SecondPlayerName>/gi, () => pushGv(protagonist.m, protagonist.f));

  // 4. 走标准安全富文本分词与转义（此时已不含 <Gender>/<PlayerName>）
  const html = parseRichText(prepared, true);
  if (gvTokens.length === 0) return html;

  return html.replace(/\uE000(\d+)\uE001/g, (_, idxStr: string) => {
    const tok = gvTokens[Number(idxStr)];
    if (!tok) return '';
    const fEsc = escapeHtml(tok.f);
    const mEsc = escapeHtml(tok.m);
    return `<span class="dlg-gv" data-f="${fEsc}" data-m="${mEsc}">${fEsc}</span>`;
  });
}
