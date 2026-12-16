import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';

export type GuideEdition = 'zh' | 'en';

export interface GuideTocEntry {
  id: string;
  anchor: string;
  depth: 2 | 3;
  code?: string;
  text: string;
}

export interface RenderedGuideEdition {
  html: string;
  toc: GuideTocEntry[];
}

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function extractPlainText(node: HastNode): string {
  if (node.type === 'text') return node.value || '';
  if (!node.children) return '';
  // Skip KaTeX MathML duplicate branch so TOC/captions never repeat math twice
  const cls = node.properties?.className;
  if (Array.isArray(cls) && cls.includes('katex-mathml')) return '';
  return node.children.map(extractPlainText).join('');
}

function isWhitespaceText(node: HastNode): boolean {
  return node.type === 'text' && /^\s*$/.test(node.value || '');
}

function nonWsChildren(node: HastNode): HastNode[] {
  return (node.children || []).filter((c) => !isWhitespaceText(c));
}

function isStandaloneImageParagraph(node: HastNode): HastNode | null {
  if (node.type !== 'element' || node.tagName !== 'p') return null;
  const kids = nonWsChildren(node);
  if (kids.length === 1 && kids[0].type === 'element' && kids[0].tagName === 'img') {
    return kids[0];
  }
  return null;
}

function isStandaloneItalicParagraph(node: HastNode): HastNode | null {
  if (node.type !== 'element' || node.tagName !== 'p') return null;
  const kids = nonWsChildren(node);
  if (kids.length === 1 && kids[0].type === 'element' && kids[0].tagName === 'em') {
    return kids[0];
  }
  return null;
}

function addClass(node: HastNode, ...classes: string[]): void {
  if (!node.properties) node.properties = {};
  const prev = node.properties.className;
  const arr = Array.isArray(prev)
    ? [...prev.map(String)]
    : typeof prev === 'string'
      ? prev.split(/\s+/).filter(Boolean)
      : [];
  for (const c of classes) {
    if (!arr.includes(c)) arr.push(c);
  }
  node.properties.className = arr;
}

function createGuideEnhancePlugin(edition: GuideEdition, toc: GuideTocEntry[]) {
  return () => (tree: HastNode) => {
    let h2FallbackIdx = 0;
    let h3Idx = 0;

    // 1. Headings: assign deterministic edition-scoped IDs + collect TOC + style H4 table titles
    visit(tree, 'element', (node: HastNode) => {
      if (node.tagName === 'h2') {
        const text = extractPlainText(node).trim();
        const numMatch = /^(\d+)\.(\d+)\s+(.+)$/.exec(text);
        let anchor: string;
        let code: string | undefined;
        let label = text;
        if (numMatch) {
          anchor = `sec-${numMatch[1]}-${numMatch[2]}`;
          code = `${numMatch[1]}.${numMatch[2]}`;
          label = numMatch[3].trim();
        } else {
          h2FallbackIdx += 1;
          anchor = `sec-intro-${h2FallbackIdx}`;
        }
        const id = `${edition}-${anchor}`;
        node.properties = {
          ...(node.properties || {}),
          id,
          'data-anchor': anchor,
        };
        addClass(node, 'guide-h2');
        toc.push({ id, anchor, depth: 2, code, text: label });
      } else if (node.tagName === 'h3') {
        const text = extractPlainText(node).trim();
        h3Idx += 1;
        const anchor = `sub-${h3Idx}`;
        const id = `${edition}-${anchor}`;
        node.properties = {
          ...(node.properties || {}),
          id,
          'data-anchor': anchor,
        };
        addClass(node, 'guide-h3');
        toc.push({ id, anchor, depth: 3, text });
      } else if (node.tagName === 'h4') {
        addClass(node, 'guide-table-title');
      } else if (node.tagName === 'blockquote') {
        const kids = nonWsChildren(node);
        const firstKid = kids[0];
        const firstPlain = firstKid?.type === 'element' && firstKid.tagName === 'p'
          ? extractPlainText(firstKid).trim()
          : '';

        if (
          kids.length >= 2 &&
          (firstPlain === '补充说明（进阶）' || firstPlain === 'Deep Dive (Advanced)')
        ) {
          node.tagName = 'details';
          addClass(node, 'guide-callout', 'guide-callout--precision', 'guide-callout--collapsible');
          node.children = [
            {
              type: 'element',
              tagName: 'summary',
              properties: { className: ['guide-callout__summary'] },
              children: [
                {
                  type: 'element',
                  tagName: 'span',
                  properties: { className: ['guide-callout__summary-title'] },
                  children: [{ type: 'text', value: firstPlain }],
                },
                {
                  type: 'element',
                  tagName: 'span',
                  properties: { className: ['guide-callout__summary-meta'], 'aria-hidden': 'true' },
                  children: [
                    {
                      type: 'element',
                      tagName: 'span',
                      properties: { className: ['guide-callout__hint-open'] },
                      children: [{ type: 'text', value: edition === 'zh' ? '展开进阶细节' : 'Show details' }],
                    },
                    {
                      type: 'element',
                      tagName: 'span',
                      properties: { className: ['guide-callout__hint-close'] },
                      children: [{ type: 'text', value: edition === 'zh' ? '收起' : 'Hide' }],
                    },
                    {
                      type: 'element',
                      tagName: 'svg',
                      properties: {
                        className: ['guide-callout__chevron'],
                        viewBox: '0 0 24 24',
                        fill: 'none',
                        stroke: 'currentColor',
                        strokeWidth: '2',
                        strokeLinecap: 'round',
                        strokeLinejoin: 'round',
                      },
                      children: [
                        {
                          type: 'element',
                          tagName: 'polyline',
                          properties: { points: '6 9 12 15 18 9' },
                          children: [],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              type: 'element',
              tagName: 'div',
              properties: { className: ['guide-callout__body'] },
              children: kids.slice(1),
            },
          ];
          return;
        }

        const plain = extractPlainText(node).trim();
        if (
          plain.startsWith('避坑提示') ||
          plain.startsWith('Pitfall Note') ||
          plain.startsWith('【实装与文案差异】') ||
          plain.startsWith('[Implementation vs. In-Game Text]')
        ) {
          addClass(node, 'guide-callout', 'guide-callout--diff');
        } else if (
          plain.startsWith('【精度与边界细则】') ||
          plain.startsWith('[Precision & Edge-Case Details]')
        ) {
          addClass(node, 'guide-callout', 'guide-callout--precision');
        } else {
          addClass(node, 'guide-callout');
        }
      } else if (node.tagName === 'a') {
        const href = String(node.properties?.href || '');
        if (href.startsWith('/guides/') || href.startsWith('#')) {
          addClass(node, 'guide-xref');
        }
      }
    });

    // 2. Transform top-level blocks: pair image+caption into Lightbox <figure> and wrap <table> in scroll box
    if (!Array.isArray(tree.children)) return;
    const nextChildren: HastNode[] = [];
    const children = tree.children;

    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];

      // Wrap <table> inside responsive .table-scroll.guide-table-wrap
      if (child.type === 'element' && child.tagName === 'table') {
        addClass(child, 'arch-table', 'guide-table');
        nextChildren.push({
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll', 'guide-table-wrap'] },
          children: [child],
        });
        continue;
      }

      // Pair standalone image paragraph + optional following italic caption paragraph into Lightbox <figure>
      const imgNode = isStandaloneImageParagraph(child);
      if (imgNode) {
        const src = String(imgNode.properties?.src || '');
        const alt = String(imgNode.properties?.alt || '');

        // Look ahead past whitespace text nodes for an italic caption paragraph
        let lookIdx = i + 1;
        while (lookIdx < children.length && isWhitespaceText(children[lookIdx])) {
          lookIdx += 1;
        }
        let captionEm: HastNode | null = null;
        if (lookIdx < children.length) {
          captionEm = isStandaloneItalicParagraph(children[lookIdx]);
          if (captionEm) {
            i = lookIdx; // consume caption paragraph
          }
        }

        const captionText = captionEm ? extractPlainText(captionEm).trim() : '';
        const lightboxCaption = captionText ? `${alt} — ${captionText}` : alt;
        const zoomHint = edition === 'zh' ? '点击放大图表' : 'Click to inspect figure';

        imgNode.properties = {
          ...(imgNode.properties || {}),
          loading: 'lazy',
          decoding: 'async',
          className: ['guide-figure__img'],
        };

        const figChildren: HastNode[] = [
          {
            type: 'element',
            tagName: 'button',
            properties: {
              type: 'button',
              className: ['guide-figure__btn'],
              'data-lightbox-src': src,
              'data-lightbox-original': src,
              'data-lightbox-group': `guide-fig-${edition}`,
              'data-lightbox-caption': lightboxCaption,
              'aria-label': `${alt} (${zoomHint})`,
              title: zoomHint,
            },
            children: [
              imgNode,
              {
                type: 'element',
                tagName: 'span',
                properties: { className: ['guide-figure__badge'], 'aria-hidden': 'true' },
                children: [{ type: 'text', value: edition === 'zh' ? '放大查看' : 'Zoom' }],
              },
            ],
          },
        ];

        const capChildren: HastNode[] = [];
        if (alt) {
          capChildren.push({
            type: 'element',
            tagName: 'span',
            properties: { className: ['guide-figure__title'] },
            children: [{ type: 'text', value: alt }],
          });
        }
        if (captionEm && captionEm.children && captionEm.children.length > 0) {
          capChildren.push({
            type: 'element',
            tagName: 'span',
            properties: { className: ['guide-figure__note'] },
            children: captionEm.children,
          });
        }
        if (capChildren.length > 0) {
          figChildren.push({
            type: 'element',
            tagName: 'figcaption',
            properties: { className: ['guide-figure__cap'] },
            children: capChildren,
          });
        }

        nextChildren.push({
          type: 'element',
          tagName: 'figure',
          properties: { className: ['guide-figure', 'arch-frame'] },
          children: figChildren,
        });
        continue;
      }

      nextChildren.push(child);
    }

    tree.children = nextChildren;
  };
}

const CJK_STRONG_OPEN = '\uE000';
const CJK_STRONG_CLOSE = '\uE001';
const UNICODE_PUNCT_RE = /\p{P}/u;
const NON_WORD_OR_PUNCT_RE = /[\s\p{P}]/u;

function isFlankingPunct(ch: string): boolean {
  return ch !== '' && UNICODE_PUNCT_RE.test(ch);
}

function isWordLikeChar(ch: string): boolean {
  return ch !== '' && !NON_WORD_OR_PUNCT_RE.test(ch);
}

function protectCjkStrongLine(line: string): string {
  if (!line.includes('**')) return line;

  let out = '';
  let i = 0;
  const len = line.length;

  while (i < len) {
    // Skip inline code spans untouched
    if (line[i] === '`') {
      let tickEnd = i;
      while (tickEnd < len && line[tickEnd] === '`') tickEnd += 1;
      const ticks = line.slice(i, tickEnd);
      const closeIdx = line.indexOf(ticks, tickEnd);
      if (closeIdx >= 0) {
        out += line.slice(i, closeIdx + ticks.length);
        i = closeIdx + ticks.length;
        continue;
      }
      out += ticks;
      i = tickEnd;
      continue;
    }

    // Skip inline math $...$ untouched (display $$ handled separately)
    if (line[i] === '$' && line[i + 1] !== '$' && line[i - 1] !== '\\') {
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === '$') break;
        j += 1;
      }
      if (j < len && line[j] === '$') {
        out += line.slice(i, j + 1);
        i = j + 1;
        continue;
      }
    }

    // Candidate opening ** (not part of *** or escaped)
    if (
      line[i] === '*' &&
      line[i + 1] === '*' &&
      line[i - 1] !== '*' &&
      line[i - 1] !== '\\' &&
      line[i + 2] !== '*'
    ) {
      // Find matching closing ** on this line while skipping inline code / inline math
      let j = i + 2;
      let closeIdx = -1;
      while (j < len) {
        if (line[j] === '`') {
          let te = j;
          while (te < len && line[te] === '`') te += 1;
          const ticks = line.slice(j, te);
          const ce = line.indexOf(ticks, te);
          if (ce >= 0) {
            j = ce + ticks.length;
            continue;
          }
          j = te;
          continue;
        }
        if (line[j] === '$' && line[j + 1] !== '$' && line[j - 1] !== '\\') {
          let mj = j + 1;
          while (mj < len) {
            if (line[mj] === '\\') {
              mj += 2;
              continue;
            }
            if (line[mj] === '$') break;
            mj += 1;
          }
          if (mj < len && line[mj] === '$') {
            j = mj + 1;
            continue;
          }
        }
        if (
          line[j] === '*' &&
          line[j + 1] === '*' &&
          line[j - 1] !== '*' &&
          line[j - 1] !== '\\' &&
          line[j + 2] !== '*'
        ) {
          closeIdx = j;
          break;
        }
        j += 1;
      }

      if (closeIdx > i + 2) {
        const inner = line.slice(i + 2, closeIdx);
        const before = i > 0 ? line[i - 1] : '';
        const first = inner[0] || '';
        const last = inner[inner.length - 1] || '';
        const after = closeIdx + 2 < len ? line[closeIdx + 2] : '';

        // CommonMark flanking trap: word-char ** punct ... OR ... punct ** word-char
        const openingTrap = isWordLikeChar(before) && isFlankingPunct(first);
        const closingTrap = isFlankingPunct(last) && isWordLikeChar(after);

        if ((openingTrap || closingTrap) && !/^\s|\s$/.test(inner)) {
          out += `${CJK_STRONG_OPEN}${inner}${CJK_STRONG_CLOSE}`;
        } else {
          out += line.slice(i, closeIdx + 2);
        }
        i = closeIdx + 2;
        continue;
      }
    }

    out += line[i];
    i += 1;
  }

  return out;
}

function normalizeGuideMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inBlockMath = false;

  for (const rawLine of lines) {
    // 1. Single-line $$...$$ display math (preserving list indentation & blockquote > prefixes)
    const single = /^((?:[ \t]*>[ \t]*)*[ \t]*)\$\$[ \t]*([^\n]+?)[ \t]*\$\$[ \t]*$/.exec(rawLine);
    if (!inBlockMath && single) {
      const [, prefix, expr] = single;
      out.push(`${prefix}$$`, `${prefix}${expr}`, `${prefix}$$`);
      continue;
    }

    // 2. Multi-line $$\begin{aligned} ... \end{aligned}$$ opening line
    const openWithBody = /^((?:[ \t]*>[ \t]*)*[ \t]*)\$\$[ \t]*([^\n]+)$/.exec(rawLine);
    if (!inBlockMath && openWithBody && !openWithBody[2].includes('$$')) {
      const [, prefix, rest] = openWithBody;
      inBlockMath = true;
      out.push(`${prefix}$$`, `${prefix}${rest}`);
      continue;
    }

    // 3. Bare $$ fence toggle
    if (/^(?:[ \t]*>[ \t]*)*[ \t]*\$\$[ \t]*$/.test(rawLine)) {
      inBlockMath = !inBlockMath;
      out.push(rawLine);
      continue;
    }

    // 4. Multi-line display math closing line with trailing $$
    if (inBlockMath) {
      const closeWithBody = /^((?:[ \t]*>[ \t]*)*[ \t]*)([^\n]+?)[ \t]*\$\$[ \t]*$/.exec(rawLine);
      if (closeWithBody) {
        const [, prefix, rest] = closeWithBody;
        inBlockMath = false;
        out.push(`${prefix}${rest}`, `${prefix}$$`);
        continue;
      }
      out.push(rawLine);
      continue;
    }

    // 5. Protect CJK punctuation-flanked **...** spans from CommonMark's flanking delimiter trap
    out.push(protectCjkStrongLine(rawLine));
  }

  return out.join('\n');
}

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
}

function remarkSafeLineBreak() {
  return (tree: MdastNode) => {
    const walk = (node: MdastNode) => {
      if (!Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (child.type === 'html' && typeof child.value === 'string' && /^<br\s*\/?>$/i.test(child.value.trim())) {
          node.children[i] = { type: 'break' };
        } else {
          walk(child);
        }
      }
    };
    walk(tree);
  };
}

function remarkRestoreCjkStrong() {
  return (tree: MdastNode) => {
    const walk = (node: MdastNode) => {
      if (!Array.isArray(node.children)) return;
      if (node.type === 'code' || node.type === 'inlineCode' || node.type === 'math' || node.type === 'inlineMath') {
        return;
      }

      // First recurse into children
      for (const child of node.children) {
        walk(child);
      }

      // Check if any direct text child contains sentinel markers
      const hasMarker = node.children.some(
        (c) =>
          c.type === 'text' &&
          typeof c.value === 'string' &&
          (c.value.includes(CJK_STRONG_OPEN) || c.value.includes(CJK_STRONG_CLOSE)),
      );
      if (!hasMarker) return;

      // Flatten text nodes around sentinel markers into a token stream
      type Token = { kind: 'open' } | { kind: 'close' } | { kind: 'node'; node: MdastNode };
      const tokens: Token[] = [];
      for (const child of node.children) {
        if (
          child.type === 'text' &&
          typeof child.value === 'string' &&
          (child.value.includes(CJK_STRONG_OPEN) || child.value.includes(CJK_STRONG_CLOSE))
        ) {
          let buf = '';
          for (const ch of child.value) {
            if (ch === CJK_STRONG_OPEN) {
              if (buf) {
                tokens.push({ kind: 'node', node: { type: 'text', value: buf } });
                buf = '';
              }
              tokens.push({ kind: 'open' });
            } else if (ch === CJK_STRONG_CLOSE) {
              if (buf) {
                tokens.push({ kind: 'node', node: { type: 'text', value: buf } });
                buf = '';
              }
              tokens.push({ kind: 'close' });
            } else {
              buf += ch;
            }
          }
          if (buf) {
            tokens.push({ kind: 'node', node: { type: 'text', value: buf } });
          }
        } else {
          tokens.push({ kind: 'node', node: child });
        }
      }

      const next: MdastNode[] = [];
      let idx = 0;
      while (idx < tokens.length) {
        const tok = tokens[idx];
        if (tok.kind === 'open') {
          let closeIdx = -1;
          for (let j = idx + 1; j < tokens.length; j += 1) {
            if (tokens[j].kind === 'close') {
              closeIdx = j;
              break;
            }
          }
          if (closeIdx > idx) {
            const innerNodes: MdastNode[] = [];
            for (let j = idx + 1; j < closeIdx; j += 1) {
              const t = tokens[j];
              if (t.kind === 'node') innerNodes.push(t.node);
            }
            next.push({ type: 'strong', children: innerNodes });
            idx = closeIdx + 1;
            continue;
          }
        } else if (tok.kind === 'node') {
          next.push(tok.node);
        }
        idx += 1;
      }

      node.children = next;
    };
    walk(tree);
  };
}

export async function renderGuideMarkdown(
  markdown: string,
  edition: GuideEdition,
): Promise<RenderedGuideEdition> {
  const toc: GuideTocEntry[] = [];
  const normalized = normalizeGuideMarkdown(markdown);
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkSafeLineBreak)
    .use(remarkRestoreCjkStrong)
    .use(remarkRehype)
    .use(rehypeKatex, { strict: false, throwOnError: false })
    .use(createGuideEnhancePlugin(edition, toc))
    .use(rehypeStringify)
    .process(normalized);

  return {
    html: String(file),
    toc,
  };
}
