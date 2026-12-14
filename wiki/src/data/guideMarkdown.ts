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
        const plain = extractPlainText(node).trim();
        if (
          plain.startsWith('【精度与边界细则】') ||
          plain.startsWith('[Precision & Edge-Case Details]')
        ) {
          addClass(node, 'guide-callout', 'guide-callout--precision');
        } else if (
          plain.startsWith('【实装与文案差异】') ||
          plain.startsWith('[Implementation vs. In-Game Text]')
        ) {
          addClass(node, 'guide-callout', 'guide-callout--diff');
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

function normalizeGuideMarkdown(markdown: string): string {
  return markdown
    // 1. Protect CJK punctuation-flanked **【...】** spans from CommonMark's flanking delimiter trap
    .replace(/\*\*([【「『《（][^\n*]+?[】」』》）])\*\*/g, (_, inner: string) => `${CJK_STRONG_OPEN}${inner}${CJK_STRONG_CLOSE}`)
    // 2. Expand standalone single-line $$...$$ blocks so remark-math v6 emits true display math
    .replace(/^[ \t]*\$\$[ \t]*([^\n]+?)[ \t]*\$\$[ \t]*$/gm, (_, expr: string) => `$$\n${expr}\n$$`);
}

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
}

function remarkRestoreCjkStrong() {
  return (tree: MdastNode) => {
    const re = new RegExp(`${CJK_STRONG_OPEN}([^${CJK_STRONG_CLOSE}]+)${CJK_STRONG_CLOSE}`, 'g');
    const walk = (node: MdastNode) => {
      if (!Array.isArray(node.children)) return;
      if (node.type === 'code' || node.type === 'inlineCode' || node.type === 'math' || node.type === 'inlineMath') {
        return;
      }
      const next: MdastNode[] = [];
      for (const child of node.children) {
        if (child.type === 'text' && typeof child.value === 'string' && child.value.includes(CJK_STRONG_OPEN)) {
          re.lastIndex = 0;
          let last = 0;
          let m: RegExpExecArray | null;
          let matched = false;
          while ((m = re.exec(child.value)) !== null) {
            matched = true;
            if (m.index > last) {
              next.push({ type: 'text', value: child.value.slice(last, m.index) });
            }
            next.push({
              type: 'strong',
              children: [{ type: 'text', value: m[1] }],
            });
            last = m.index + m[0].length;
          }
          if (matched) {
            if (last < child.value.length) {
              next.push({ type: 'text', value: child.value.slice(last) });
            }
            continue;
          }
        }
        walk(child);
        next.push(child);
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
