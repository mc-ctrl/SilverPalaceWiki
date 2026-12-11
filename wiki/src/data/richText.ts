/**
 * 游戏客户端富文本标签解析（兼容 CBT2 与 Release 1.0 标签）：
 * - 样式标签：<[S_|H_|_H_|n]<颜色><字号>[_<修饰>]...>文本</>
 * - 弹窗/术语链接：<popuplink id="414">文本</>、<hyperlink id="314">文本</>
 * - 动态数值占位：<WP_Blackboard ...>（客户端战中黑板读值，Wiki 静态展示为 "—"）
 * - 删除线/斜体/标题：<s>、<i/>、<Title3>、<Text>、<Text_Light>
 */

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
  Blank: 'transparent',
};

const TOKEN_RE = /<[^<>]*>|[^<>]+/g;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function styleForTag(tagName: string): string | null {
  const trimmed = tagName.trim();
  if (/^(popuplink|hyperlink)\b/i.test(trimmed)) {
    return 'color: var(--rt-yellow); text-decoration: underline dotted; text-underline-offset: 2px';
  }
  if (trimmed === 's') return 'text-decoration: line-through; opacity: 0.72';
  if (trimmed === 'Title3' || trimmed === 'Text_Light') return 'color: var(--rt-yellow); font-weight: 600';
  if (trimmed === 'Text') return 'color: inherit';
  if (/^L_Quality_Gold/i.test(trimmed)) return 'color: var(--r5); font-weight: 600';
  if (/^L_Quality_Purple/i.test(trimmed)) return 'color: var(--r4); font-weight: 600';

  const body = trimmed.replace(/^(_?H_|S_|n)/, '');
  if (body === 'i') return 'font-style: italic';
  if (body === 'Constant' || body === 'Blank' || body.startsWith('Gender')) return null;

  const match = body.match(/^([A-Za-z]+)(.*)$/);
  if (!match) return null;
  if (match[1] === 'White') return 'font-style: italic';
  const color = STYLE_COLORS[match[1]];
  if (!color) return null;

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

/** 将游戏富文本标签安全转换为 HTML（其余内容全部转义）。 */
export function renderRichText(text: string): string {
  if (!text) return '';
  const stack: string[] = [];
  const parts: string[] = [];
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(text))) {
    const token = match[0];
    if (token.startsWith('</')) {
      if (stack.length) {
        parts.push('</span>');
        stack.pop();
      }
    } else if (token.startsWith('<') && token.endsWith('>')) {
      const name = token.slice(1, -1).trim();
      if (name.startsWith('Gender')) {
        const genderMatch = name.match(/M=([^ F]+)/);
        parts.push(escapeHtml(genderMatch ? genderMatch[1] : ''));
      } else if (/^WP_Blackboard\b/i.test(name)) {
        parts.push('<span style="color: var(--ink-muted)">—</span>');
      } else if (/^(img|RickTextImage_Input)\b/i.test(name) || name.endsWith('/')) {
        // 自闭合引擎内嵌图标/按键占位，静态网页略过
      } else {
        const style = styleForTag(name);
        if (style) {
          parts.push(`<span style="${style}">`);
          stack.push(name);
        } else {
          parts.push(escapeHtml(token));
        }
      }
    } else {
      parts.push(escapeHtml(token));
    }
  }
  while (stack.length) {
    parts.push('</span>');
    stack.pop();
  }
  return parts.join('');
}

/** 去掉全部标签，得到纯文本（用于 meta 描述等）。 */
export function stripRichText(text: string): string {
  return text.replace(/<WP_Blackboard[^>]*>/gi, '—').replace(/<[^<>]*>/g, '');
}
