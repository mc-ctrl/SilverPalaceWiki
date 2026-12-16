// Syncs the bilingual Combat Mechanics & Data Guide from ../TheoryCrafting/ into committed wiki assets:
// - Splits CN & EN monoliths by PART 01..08 into src/content/guides/combat-guide/{zh,en}/{preface,part-01..08}.md
// - Rewrites figure references to WebP paths under /guides/combat-guide/{zh,en}/
// - Rewrites internal #anchor cross-references into exact cross-chapter routes & edition-scoped heading IDs
// - Emits src/content/guides/combat-guide/manifest.json for catalog cards, TOC, and 12-language search indexing
// - Converts all 24 CN + 24 EN PNG charts to pixel-perfect lossless WebP under public/guides/combat-guide/{zh,en}/
// - In CI (without ../TheoryCrafting/), skips cleanly and consumes committed files.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const sourceRoot = path.join(projectRoot, 'TheoryCrafting');
const zhSourcePath = path.join(sourceRoot, '白银之城数据机制导论.md');
const enSourcePath = path.join(sourceRoot, 'Silver_Palace_Combat_Mechanics_Guide.md');

if (!existsSync(zhSourcePath) || !existsSync(enSourcePath)) {
  console.log('[sync-guides] ../TheoryCrafting/ 源文档不存在（CI 环境），使用已提交的攻略文档与图集，跳过同步。');
  process.exit(0);
}

const force = process.argv.includes('--force');
const SERIES_SLUG = 'combat-guide';
const SERIES_BASE_URL = `/guides/mechanics/${SERIES_SLUG}`;
const contentDir = path.join(wikiRoot, 'src', 'data', 'guide-docs', SERIES_SLUG);
const publicImgDir = path.join(wikiRoot, 'public', 'guides', SERIES_SLUG);

function parseMonolith(rawText, lang) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const partIndices = [];
  const partHeaderRe = /^#\s+(?:▍)?PART\s+0?(\d+)\s+(.+)$/;

  for (let i = 0; i < lines.length; i += 1) {
    const m = partHeaderRe.exec(lines[i]);
    if (m) {
      partIndices.push({
        lineIdx: i,
        partNum: Number(m[1]),
        title: m[2].trim(),
      });
    }
  }

  if (partIndices.length !== 8) {
    throw new Error(`[sync-guides] Expected 8 PART sections in ${lang}, found ${partIndices.length}`);
  }

  // Parse header metadata from lines before PART 01
  const preambleLines = lines.slice(0, partIndices[0].lineIdx);
  const rawTitle = (preambleLines.find((l) => l.startsWith('# ')) || '').replace(/^#\s+/, '').trim();
  const seriesTitle = rawTitle.replace(/^\*([^*]+)\*/, '$1');
  const authorLine = (preambleLines.find((l) => /^(?:作者：|Authors?:\s*|By\s+)/.test(l.trim())) || '').trim();
  const authors = authorLine.replace(/^(?:作者：|Authors?:\s*|By\s+)/, '').trim();
  if (!authors) {
    throw new Error(`[sync-guides] Failed to parse authors line in ${lang}`);
  }
  const versionLine = (preambleLines.find((l) => l.trim().startsWith('> ')) || '')
    .replace(/^>\s*/, '')
    .trim();

  // Preface body: from opening greeting paragraph up to before "## 全书目录" / "## Contents"
  const tocIdx = preambleLines.findIndex((l) => /^##\s+(?:全书目录|Contents)\s*$/.test(l.trim()));
  const versionIdx = preambleLines.findIndex((l) => l.trim().startsWith('> '));
  const prefaceStart = versionIdx >= 0 ? versionIdx + 1 : 1;
  const prefaceEnd = tocIdx >= 0 ? tocIdx : preambleLines.length;
  const prefaceSlice = preambleLines.slice(prefaceStart, prefaceEnd).join('\n').trim();

  // Extract intro lead paragraph (first non-empty non-heading paragraph, stripped of inline markdown)
  const introLead = extractLeadParagraph(prefaceSlice);

  const parts = partIndices.map((info, idx) => {
    const start = info.lineIdx + 1;
    const end = idx + 1 < partIndices.length ? partIndices[idx + 1].lineIdx : lines.length;
    const rawBody = lines.slice(start, end).join('\n').trim();
    return {
      partNum: info.partNum,
      slug: `part-${String(info.partNum).padStart(2, '0')}`,
      code: `PART ${String(info.partNum).padStart(2, '0')}`,
      title: info.title,
      rawBody,
    };
  });

  return {
    seriesTitle,
    authors,
    versionNote: versionLine,
    introLead,
    prefaceRaw: prefaceSlice,
    parts,
  };
}

function rewriteMarkdown(md, lang, currentPartNum) {
  const imgPrefix = lang === 'zh' ? 'images/' : 'images_en/';
  const targetImgPrefix = `/guides/${SERIES_SLUG}/${lang}/`;

  // 1. Rewrite diagram image links from PNG -> lossless WebP under /guides/combat-guide/{lang}/
  let out = md.replace(
    new RegExp(`!\\[([^\\]]*)\\]\\(${imgPrefix.replace('/', '\\/')}([^)]+)\\.png\\)`, 'g'),
    (_, alt, stem) => `![${alt}](${targetImgPrefix}${stem}.webp)`,
  );

  // 2. Rewrite internal #anchor links into exact cross-chapter routes & edition-scoped heading IDs
  out = out.replace(/\[([^\]]+)\]\((#[^)]+)\)/g, (full, label, rawHash) => {
    const partMatch = /^#part-0?([1-8])(?:-|$)/i.exec(rawHash);
    if (partMatch) {
      const targetPart = Number(partMatch[1]);
      if (targetPart === currentPartNum) {
        return `[${label}](#${lang}-top)`;
      }
      return `[${label}](${SERIES_BASE_URL}/part-${String(targetPart).padStart(2, '0')}/)`;
    }

    const secMatch = /^#([1-8])(\d+)-/.exec(rawHash);
    if (secMatch) {
      const targetPart = Number(secMatch[1]);
      const targetSub = Number(secMatch[2]);
      const anchorId = `${lang}-sec-${targetPart}-${targetSub}`;
      if (targetPart === currentPartNum) {
        return `[${label}](#${anchorId})`;
      }
      return `[${label}](${SERIES_BASE_URL}/part-${String(targetPart).padStart(2, '0')}/#${anchorId})`;
    }

    return full;
  });

  return out + '\n';
}

function extractSections(md) {
  const sections = [];
  for (const line of md.split('\n')) {
    const m = /^##\s+(\d+\.\d+)\s+(.+)$/.exec(line.trim());
    if (m) {
      const [p, s] = m[1].split('.');
      sections.push({
        id: `sec-${p}-${s}`,
        code: m[1],
        title: m[2].trim(),
      });
    }
  }
  return sections;
}

function extractLeadParagraph(md) {
  const blocks = md.split(/\n\n+/);
  for (const b of blocks) {
    const trimmed = b.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('>') || trimmed.startsWith('|') || trimmed.startsWith('![')) {
      continue;
    }
    return trimmed
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

function estimateReadingMinutes(md, lang, figureCount) {
  // Strip tables and LaTeX syntax noise for a realistic prose reading estimate
  const plain = md
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' formula ')
    .replace(/\$[^$\n]+\$/g, ' x ')
    .replace(/[|#*>_`~-]/g, ' ');
  if (lang === 'zh') {
    const cjk = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
    const latinWords = (plain.match(/[A-Za-z0-9.]+/g) || []).length;
    return Math.max(3, Math.round((cjk + latinWords * 0.6) / 480 + figureCount * 0.7));
  }
  const words = (plain.match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(3, Math.round(words / 220 + figureCount * 0.7));
}

function writeIfChanged(dest, content) {
  mkdirSync(path.dirname(dest), { recursive: true });
  if (existsSync(dest) && readFileSync(dest, 'utf-8') === content) return false;
  writeFileSync(dest, content, 'utf-8');
  return true;
}

const zhParsed = parseMonolith(readFileSync(zhSourcePath, 'utf-8'), 'zh');
const enParsed = parseMonolith(readFileSync(enSourcePath, 'utf-8'), 'en');

let writtenDocs = 0;

// Emit preface.md for zh & en
if (writeIfChanged(path.join(contentDir, 'zh', 'preface.md'), rewriteMarkdown(zhParsed.prefaceRaw, 'zh', 0))) {
  writtenDocs += 1;
}
if (writeIfChanged(path.join(contentDir, 'en', 'preface.md'), rewriteMarkdown(enParsed.prefaceRaw, 'en', 0))) {
  writtenDocs += 1;
}

const partManifest = [];
for (let i = 0; i < 8; i += 1) {
  const zp = zhParsed.parts[i];
  const ep = enParsed.parts[i];
  if (zp.partNum !== ep.partNum) {
    throw new Error(`[sync-guides] Part number mismatch at index ${i}: zh=${zp.partNum}, en=${ep.partNum}`);
  }

  const zhBody = rewriteMarkdown(zp.rawBody, 'zh', zp.partNum);
  const enBody = rewriteMarkdown(ep.rawBody, 'en', ep.partNum);

  if (writeIfChanged(path.join(contentDir, 'zh', `${zp.slug}.md`), zhBody)) writtenDocs += 1;
  if (writeIfChanged(path.join(contentDir, 'en', `${ep.slug}.md`), enBody)) writtenDocs += 1;

  const zhSecs = extractSections(zhBody);
  const enSecs = extractSections(enBody);
  if (zhSecs.length !== enSecs.length) {
    throw new Error(
      `[sync-guides] Section count mismatch in ${zp.slug}: zh=${zhSecs.length}, en=${enSecs.length}`,
    );
  }

  const sections = zhSecs.map((zs, sIdx) => ({
    id: zs.id,
    code: zs.code,
    title: { zh: zs.title, en: enSecs[sIdx].title },
  }));

  const zhImgs = (zhBody.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length;
  const enImgs = (enBody.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length;
  if (zhImgs !== enImgs) {
    throw new Error(`[sync-guides] Figure count mismatch in ${zp.slug}: zh=${zhImgs}, en=${enImgs}`);
  }

  partManifest.push({
    slug: zp.slug,
    partNumber: zp.partNum,
    code: zp.code,
    title: { zh: zp.title, en: ep.title },
    lead: {
      zh: extractLeadParagraph(zhBody),
      en: extractLeadParagraph(enBody),
    },
    sections,
    figureCount: zhImgs,
    readingMinutes: {
      zh: estimateReadingMinutes(zhBody, 'zh', zhImgs),
      en: estimateReadingMinutes(enBody, 'en', enImgs),
    },
  });
}

function parseVersions(versionNote, lang) {
  const guideMatch = /\b(v\d+(?:\.\d+)*)\b/i.exec(versionNote);
  const gameMatch = /\b(\d+\.\d+\.\d+\.\d+)\b/.exec(versionNote);
  if (!guideMatch || !gameMatch) {
    throw new Error(`[sync-guides] Failed to parse guide/game version from ${lang} versionNote: ${versionNote}`);
  }
  return {
    guideVersion: guideMatch[1].toLowerCase(),
    gameVersion: gameMatch[1],
  };
}

const zhVersions = parseVersions(zhParsed.versionNote, 'zh');
const enVersions = parseVersions(enParsed.versionNote, 'en');
if (zhVersions.guideVersion !== enVersions.guideVersion || zhVersions.gameVersion !== enVersions.gameVersion) {
  throw new Error(
    `[sync-guides] Version mismatch between zh (${zhVersions.guideVersion}/${zhVersions.gameVersion}) and en (${enVersions.guideVersion}/${enVersions.gameVersion})`,
  );
}

const sourceMtime = new Date(
  Math.max(statSync(zhSourcePath).mtimeMs, statSync(enSourcePath).mtimeMs),
).toISOString();

const manifest = {
  slug: SERIES_SLUG,
  column: 'mechanics',
  guideVersion: zhVersions.guideVersion,
  gameVersion: zhVersions.gameVersion,
  updatedAt: sourceMtime.slice(0, 10),
  title: { zh: zhParsed.seriesTitle, en: enParsed.seriesTitle },
  authors: { zh: zhParsed.authors, en: enParsed.authors },
  versionNote: { zh: zhParsed.versionNote, en: enParsed.versionNote },
  introLead: { zh: zhParsed.introLead, en: enParsed.introLead },
  totalFigures: partManifest.reduce((sum, p) => sum + p.figureCount, 0),
  parts: partManifest,
};

if (writeIfChanged(path.join(contentDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')) {
  writtenDocs += 1;
}

// Convert 24 CN + 24 EN PNG figures -> pixel-perfect lossless WebP
const imgJobs = [];
const expectedFiles = new Set();
let cachedImgs = 0;

for (const [lang, srcSubdir] of [
  ['zh', 'images'],
  ['en', 'images_en'],
]) {
  const srcDir = path.join(sourceRoot, srcSubdir);
  const dstDir = path.join(publicImgDir, lang);
  if (!existsSync(srcDir)) continue;
  for (const entry of readdirSync(srcDir).sort()) {
    if (!entry.toLowerCase().endsWith('.png')) continue;
    const src = path.join(srcDir, entry);
    const dest = path.join(dstDir, entry.replace(/\.png$/i, '.webp'));
    expectedFiles.add(path.resolve(dest));
    if (!force && existsSync(dest) && statSync(dest).size > 0 && statSync(dest).mtimeMs >= statSync(src).mtimeMs) {
      cachedImgs += 1;
    } else {
      imgJobs.push({ src, dest });
    }
  }
}

// Prune stale images in public/guides/combat-guide/
let prunedImgs = 0;
function pruneDir(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      pruneDir(full);
    } else if (!expectedFiles.has(path.resolve(full))) {
      rmSync(full, { force: true });
      prunedImgs += 1;
    }
  }
}
pruneDir(publicImgDir);

if (imgJobs.length > 0) {
  const pyScript = `
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

jobs = json.loads(sys.stdin.read())
def run_job(j):
    src, dest = j['src'], j['dest']
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    sb = os.path.getsize(src)
    with Image.open(src) as im:
        im.convert('RGB').save(dest, 'WEBP', lossless=True, method=5)
    return sb, os.path.getsize(dest)

src_b = dst_b = 0
with ThreadPoolExecutor(max_workers=min(8, os.cpu_count() or 4)) as ex:
    for sb, db in ex.map(run_job, jobs):
        src_b += sb
        dst_b += db
print(json.dumps({'ok': len(jobs), 'src_bytes': src_b, 'dst_bytes': dst_b}))
`;
  const raw = execFileSync('python', ['-c', pyScript], {
    input: JSON.stringify(imgJobs),
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'inherit'],
  }).trim();
  const res = JSON.parse(raw);
  const srcMB = (res.src_bytes / (1024 * 1024)).toFixed(2);
  const dstMB = (res.dst_bytes / (1024 * 1024)).toFixed(2);
  const ratio = res.src_bytes > 0 ? ((1 - res.dst_bytes / res.src_bytes) * 100).toFixed(1) : '0.0';
  console.log(
    `[sync-guides] docs updated: ${writtenDocs} | lossless WebP charts: ${res.ok} converted, ${cachedImgs} cached (${srcMB} MB -> ${dstMB} MB, -${ratio}%)`,
  );
} else {
  console.log(
    `[sync-guides] docs updated: ${writtenDocs} | all ${cachedImgs} lossless WebP charts fresh${prunedImgs ? ` (pruned ${prunedImgs})` : ''}.`,
  );
}
