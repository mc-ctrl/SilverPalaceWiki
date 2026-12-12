// Scans dist/ for internal link/asset integrity and deployment compliance gates:
// 1. HTML href / src / data-lightbox-src / data-lightbox-original / srcset / CSS url(...)
// 2. Same-origin og:image & twitter:image meta URLs
// 3. ASSET_MANIFEST JSON payloads (/i18n/*, /data/*, /search/*) + dynamic icons & search URLs
// 4. Cloudflare Pages / Vercel deployment ceilings (<= 18,000 files, <= 20 MB per file)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_MANIFEST } from '../src/generated/asset-manifest.ts';

const distRoot = fileURLToPath(new URL('../dist', import.meta.url));
const SITE_ORIGIN = 'https://sp.csxylic.com';
const BASE = '';

const MAX_DIST_FILES = 18_000;
const MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024;

function walkAll(dir, allFiles, htmlFiles) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAll(full, allFiles, htmlFiles);
    } else if (entry.isFile()) {
      allFiles.push(full);
      if (entry.name.endsWith('.html')) htmlFiles.push(full);
    }
  }
}

const allFiles = [];
const htmlFiles = [];
if (existsSync(distRoot)) walkAll(distRoot, allFiles, htmlFiles);
// Exact case-sensitive relative file index (prevents Windows NTFS case-insensitivity from masking Linux/CF Pages 404s)
const exactDistFiles = new Set(
  allFiles.map((full) => path.relative(distRoot, full).replace(/\\/g, '/')),
);

const hrefPattern = /\b(?:href|src|data-lightbox-src|data-lightbox-original)="([^"]+)"/g;
const srcsetPattern = /\bsrcset="([^"]+)"/g;
const cssUrlPattern = /url\(['"]?(\/[^'")\s]+)['"]?\)/g;
const metaImgPattern = /<meta\s+[^>]*?(?:property="og:image"|name="twitter:image")[^>]*?content="([^"]+)"/gi;
const broken = [];

function checkRootTarget(sourceLabel, rawHref) {
  const cleanHref = rawHref.split(/[?#]/)[0];
  if (!cleanHref) return;
  const withoutBase = cleanHref.startsWith(BASE) ? cleanHref.slice(BASE.length) : cleanHref;
  const relative = withoutBase.replace(/^\//, '').replace(/\/+$/, '');
  const candidates = relative
    ? [relative, `${relative}/index.html`, `${relative}.html`]
    : ['index.html'];
  if (!candidates.some((candidate) => exactDistFiles.has(candidate))) {
    broken.push(`${sourceLabel} -> ${rawHref}`);
  }
}

function checkTarget(file, href) {
  if (!href || /^(?:https?:|mailto:|tel:|data:|#|javascript:)/.test(href)) {
    return;
  }
  const cleanHref = href.split(/[?#]/)[0];
  if (!cleanHref) return;
  if (cleanHref.startsWith('/')) {
    checkRootTarget(path.relative(distRoot, file), href);
  } else {
    const target = path.resolve(path.dirname(file), cleanHref);
    const relTarget = path.relative(distRoot, target).replace(/\\/g, '/');
    if (!exactDistFiles.has(relTarget)) {
      broken.push(`${path.relative(distRoot, file)} -> ${href}`);
    }
  }
}

// 1. Scan all HTML files
for (const file of htmlFiles) {
  const content = readFileSync(file, 'utf-8');
  let match;

  hrefPattern.lastIndex = 0;
  while ((match = hrefPattern.exec(content))) {
    checkTarget(file, match[1]);
  }

  srcsetPattern.lastIndex = 0;
  while ((match = srcsetPattern.exec(content))) {
    for (const part of match[1].split(',')) {
      const url = part.trim().split(/\s+/)[0];
      if (url) checkTarget(file, url);
    }
  }

  cssUrlPattern.lastIndex = 0;
  while ((match = cssUrlPattern.exec(content))) {
    checkTarget(file, match[1]);
  }

  metaImgPattern.lastIndex = 0;
  while ((match = metaImgPattern.exec(content))) {
    const url = match[1];
    if (url.startsWith(SITE_ORIGIN + '/')) {
      checkRootTarget(path.relative(distRoot, file) + ' [meta]', url.slice(SITE_ORIGIN.length));
    } else if (url.startsWith('/')) {
      checkRootTarget(path.relative(distRoot, file) + ' [meta]', url);
    }
  }
}

// 2. Verify ASSET_MANIFEST JSON files + dynamic icons + search target URLs
let manifestCount = 0;
const manifestUrls = [
  ...Object.values(ASSET_MANIFEST.i18n),
  ...Object.values(ASSET_MANIFEST.data.items),
  ...Object.values(ASSET_MANIFEST.data.equipment),
  ...Object.values(ASSET_MANIFEST.data.catalysts),
  ...Object.values(ASSET_MANIFEST.search),
];

const checkedIcons = new Set();
for (const url of manifestUrls) {
  manifestCount++;
  const rel = url.replace(/^\//, '');
  const full = path.join(distRoot, rel);
  if (!existsSync(full)) {
    broken.push(`asset-manifest -> ${url} (missing file)`);
    continue;
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(full, 'utf-8'));
  } catch (err) {
    broken.push(`asset-manifest -> ${url} (invalid JSON: ${err.message})`);
    continue;
  }

  // Validate icon references inside /data/*.json
  if (url.startsWith('/data/')) {
    const rows = parsed.items || parsed.subs || [];
    for (const row of rows) {
      if (row.icon && !checkedIcons.has(row.icon)) {
        checkedIcons.add(row.icon);
        checkRootTarget(rel, row.icon);
      }
    }
  }

  // Validate target URLs & icons inside /search/*.json
  if (url.startsWith('/search/')) {
    const mods = parsed.m || [];
    for (const row of parsed.r || []) {
      const [mIdx, id, , , , subPath, shortIcon] = row;
      const mod = mods[mIdx];
      const targetUrl = subPath ? `/${mod}/${subPath}/${id}/` : `/${mod}/${id}/`;
      checkRootTarget(rel, targetUrl);
      if (shortIcon) {
        const iconUrl = shortIcon.startsWith('/') ? shortIcon : `/icons/${shortIcon}`;
        if (!checkedIcons.has(iconUrl)) {
          checkedIcons.add(iconUrl);
          checkRootTarget(rel, iconUrl);
        }
      }
    }
  }
}

// 3. Deployment compliance gates (total files & max single file size)
let totalBytes = 0;
let maxBytes = 0;
let maxFile = '';
for (const file of allFiles) {
  const sz = statSync(file).size;
  totalBytes += sz;
  if (sz > maxBytes) {
    maxBytes = sz;
    maxFile = path.relative(distRoot, file);
  }
}

console.log(
  `[check-links] scanned ${htmlFiles.length} HTML files + ${manifestCount} manifest JSONs, ${broken.length} broken link(s).`,
);
for (const entry of broken.slice(0, 50)) console.log(`  ${entry}`);

const gateErrors = [];
if (allFiles.length > MAX_DIST_FILES) {
  gateErrors.push(
    `dist file count ${allFiles.length} exceeds gate ${MAX_DIST_FILES} (CF Pages limit: 20,000)`,
  );
}
if (maxBytes > MAX_SINGLE_FILE_BYTES) {
  gateErrors.push(
    `largest file ${maxFile} (${(maxBytes / 1024 / 1024).toFixed(2)} MB) exceeds gate ${(MAX_SINGLE_FILE_BYTES / 1024 / 1024).toFixed(0)} MB (CF Pages limit: 25 MB)`,
  );
}

const totalMb = (totalBytes / 1024 / 1024).toFixed(2);
const maxKb = (maxBytes / 1024).toFixed(1);
console.log(
  `[check-links] dist gate: ${allFiles.length} files (limit ${MAX_DIST_FILES}), ${totalMb} MB total, max file ${maxFile} (${maxKb} KB, limit 20 MB) — ${gateErrors.length === 0 ? 'PASS' : 'FAIL'}`,
);
for (const err of gateErrors) console.error(`  [GATE FAIL] ${err}`);

if (broken.length > 0 || gateErrors.length > 0) process.exitCode = 1;
