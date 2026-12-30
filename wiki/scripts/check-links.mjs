// Scans dist/ for internal link/asset integrity and deployment compliance gates:
// 1. HTML href / src / data-lightbox-src / data-lightbox-original / srcset / CSS url(...)
// 2. Same-origin og:image & twitter:image meta URLs
// 3. ASSET_MANIFEST JSON payloads (/i18n/*, /data/*, /search/*) + dynamic icons & search URLs
// 4. Page-i18n index bounds check across ALL HTML files (0 out-of-bounds data-t / data-th / data-ta)
// 5. Public item ID set consistency across items.json, /data/items-*.json, /search/index-*.json, and sitemap
// 6. Semantic regression checks (201011, 204012/81403001, 204011/72010013, 201016, 72205015, 1501)
// 7. Cloudflare Pages deployment ceilings (< 15,000 files, <= 20 MB per file)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_MANIFEST } from '../src/generated/asset-manifest.ts';
import { classifyItemVisibility, summarizeItemVisibility } from '../src/data/itemVisibility.ts';
import { buildEquipmentItemGroups } from '../src/data/itemGroups.ts';
import { summarizeBlessings } from '../src/data/hotelBlessings.ts';
import { summarizeGems, summarizeRelics } from '../src/data/hotelVisibility.ts';
import {
  LEGACY_CBT_CATALYST_ID_MIN,
  LEGACY_CBT_CATALYST_ID_MAX,
  LEGACY_CATALYST_REPLACEMENT_BY_ID,
} from '../src/data/reactorCatalog.ts';
import { groupSubEquipment } from '../src/data/subEquipmentGroups.ts';
import { groupMainEquipment } from '../src/data/mainEquipmentGroups.ts';
import { summarizeCommissions } from '../src/data/commissionCatalog.ts';
import { ITEM_SOURCE_TO_DUNGEON_GROUP } from '../src/data/dungeonStrings.ts';

const distRoot = fileURLToPath(new URL('../dist', import.meta.url));
const outputDir = fileURLToPath(new URL('../../WikiOutput', import.meta.url));
const SITE_ORIGIN = 'https://sp.csxylic.com';
const BASE = '';

const MAX_DIST_FILES = 15_000;
const withinFileBudget = count => count < MAX_DIST_FILES;
if (!withinFileBudget(14_999) || withinFileBudget(15_000)) throw new Error('Invalid dist budget boundary');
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

const hrefPattern = /\b(?:href|src|data-src|data-lightbox-src|data-lightbox-original)="([^"]+)"/g;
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

// 1. Scan all HTML files (links + page-i18n bounds)
const pageI18nScriptPattern = /<script[^>]*\bid="page-i18n"[^>]*>([\s\S]*?)<\/script>/;
const dataTextIdxPattern = /\bdata-th?="([0-9]+)"/g;
const dataAttrIdxPattern = /\bdata-ta="([^"]+)"/g;
let i18nOobPages = 0;
let i18nOobTexts = 0;
let i18nOobAttrs = 0;
const i18nOobSamples = [];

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

  // Check page-i18n reference bounds (data-t, data-th, data-ta)
  const block = pageI18nScriptPattern.exec(content);
  let limit = 0;
  if (block && block[1]) {
    try {
      const payload = JSON.parse(block[1]);
      for (const [k, v] of Object.entries(payload)) {
        if (k !== 'T' && Array.isArray(v) && v.length > limit) {
          limit = v.length;
        }
      }
    } catch (err) {
      i18nOobPages += 1;
      if (i18nOobSamples.length < 20) {
        i18nOobSamples.push(`${path.relative(distRoot, file)}: invalid page-i18n JSON (${err.message})`);
      }
      continue;
    }
  }
  let pageT = 0;
  let pageA = 0;
  dataTextIdxPattern.lastIndex = 0;
  while ((match = dataTextIdxPattern.exec(content))) {
    if (Number(match[1]) >= limit) pageT += 1;
  }
  dataAttrIdxPattern.lastIndex = 0;
  while ((match = dataAttrIdxPattern.exec(content))) {
    for (const pair of match[1].split(',')) {
      const idx = pair.indexOf(':');
      if (idx <= 0) continue;
      const n = Number(pair.slice(idx + 1).trim());
      if (!Number.isNaN(n) && n >= limit) pageA += 1;
    }
  }
  if (pageT > 0 || pageA > 0) {
    i18nOobPages += 1;
    i18nOobTexts += pageT;
    i18nOobAttrs += pageA;
    if (i18nOobSamples.length < 20) {
      i18nOobSamples.push(`${path.relative(distRoot, file)}: texts_oob=${pageT}, attrs_oob=${pageA}, limit=${limit}`);
    }
  }
}

// 2. Verify ASSET_MANIFEST JSON files + dynamic icons + search target URLs
let manifestCount = 0;
const manifestUrls = [
  ...Object.values(ASSET_MANIFEST.i18n),
  ...Object.values(ASSET_MANIFEST.data.items),
  ...Object.values(ASSET_MANIFEST.data.equipment),
  ...(ASSET_MANIFEST.equipmentIdMap ? [ASSET_MANIFEST.equipmentIdMap] : []),
  ...Object.values(ASSET_MANIFEST.data.catalysts),
  ...(ASSET_MANIFEST.data.blessings ? Object.values(ASSET_MANIFEST.data.blessings) : []),
  ...(ASSET_MANIFEST.data.motivesSearch ? Object.values(ASSET_MANIFEST.data.motivesSearch) : []),
  ...(ASSET_MANIFEST.data.dungeons ? Object.values(ASSET_MANIFEST.data.dungeons) : []),
  ...(ASSET_MANIFEST.data.achievements ? Object.values(ASSET_MANIFEST.data.achievements) : []),
  ...(ASSET_MANIFEST.data.memoryVaultBooks ? Object.values(ASSET_MANIFEST.data.memoryVaultBooks) : []),
  ...(ASSET_MANIFEST.data.memoryVaultObs ? Object.values(ASSET_MANIFEST.data.memoryVaultObs) : []),
  ...(ASSET_MANIFEST.data.sparrowMail ? Object.values(ASSET_MANIFEST.data.sparrowMail) : []),
  ...(ASSET_MANIFEST.data.cityAffairsExchange ? Object.values(ASSET_MANIFEST.data.cityAffairsExchange) : []),
  ...(ASSET_MANIFEST.data.cityAffairsBalatro ? Object.values(ASSET_MANIFEST.data.cityAffairsBalatro) : []),
  ...(ASSET_MANIFEST.data.cityAffairsCoffee ? Object.values(ASSET_MANIFEST.data.cityAffairsCoffee) : []),
  ...(ASSET_MANIFEST.data.cityAffairsPerilous ? Object.values(ASSET_MANIFEST.data.cityAffairsPerilous) : []),
  ...(ASSET_MANIFEST.dialogues
    ? Object.values(ASSET_MANIFEST.dialogues).flatMap((byLang) => Object.values(byLang))
    : []),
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
    const rows = [
      ...(Array.isArray(parsed.items) ? parsed.items : []),
      ...(Array.isArray(parsed.subs) ? parsed.subs : []),
      ...(Array.isArray(parsed.mains) ? parsed.mains : []),
    ];
    for (const row of rows) {
      if (row.icon && !checkedIcons.has(row.icon)) {
        checkedIcons.add(row.icon);
        checkRootTarget(rel, row.icon);
      }
      if (row.subIcon && !checkedIcons.has(row.subIcon)) {
        checkedIcons.add(row.subIcon);
        checkRootTarget(rel, row.subIcon);
      }
    }
  }

  // Validate target URLs & icons inside /search/*.json
  if (url.startsWith('/search/')) {
    const mods = parsed.m || [];
    for (const row of parsed.r || []) {
      const [mIdx, id, , , , subPath, shortIcon] = row;
      const mod = mods[mIdx];
      const targetUrl = subPath
        ? subPath.includes('#')
          ? `/${mod}/${subPath}${id}`
          : `/${mod}/${subPath}/${id}/`
        : `/${mod}/${id}/`;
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

// 3. Public item ID consistency + semantic regression checks
const semanticErrors = [];

if (i18nOobPages > 0) {
  semanticErrors.push(
    `page-i18n out-of-bounds: ${i18nOobPages} pages (${i18nOobTexts} text refs, ${i18nOobAttrs} attr refs)`,
  );
}

// 3a. Verify public item ID set & equipment-item grouping consistency across items.json, dist HTML, /data/items-zh, /search/index-*, and sitemap
if (existsSync(path.join(outputDir, 'items.json'))) {
  const rawItems = JSON.parse(readFileSync(path.join(outputDir, 'items.json'), 'utf-8'));
  const rawEquipForItemVis = existsSync(path.join(outputDir, 'equipment.json'))
    ? JSON.parse(readFileSync(path.join(outputDir, 'equipment.json'), 'utf-8'))
    : { SubEquipment: [], MainEquipment: [] };
  const equipItemGrouping = buildEquipmentItemGroups(rawItems.items ?? [], rawEquipForItemVis);
  const vis = summarizeItemVisibility(rawItems.items ?? [], {
    collapsedVariantIds: equipItemGrouping.collapsedEquipmentVariantIds,
  });
  const expectedPublicIds = new Set(vis.publicItems.map((x) => x.id));
  console.log(
    `[check-links] items counts: raw=${vis.summary.raw}, public=${vis.summary.public}, merged_variant=${vis.summary.mergedVariant}, preview_only=${vis.summary.previewOnly}, id_only=${vis.summary.idOnly}, needs_review=${vis.summary.needsReview}, excluded=${vis.summary.excluded}, routable=${vis.summary.routable}`,
  );

  const builtItemPages = htmlFiles.filter((f) =>
    /^items\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtItemPages.length !== vis.routableItems.length) {
    semanticErrors.push(
      `items HTML page count mismatch: built=${builtItemPages.length} vs expected routable=${vis.routableItems.length}`,
    );
  }

  for (const collapsedId of [71201011, 72100001]) {
    if (exactDistFiles.has(`items/${collapsedId}/index.html`)) {
      semanticErrors.push(`collapsed equipment item route items/${collapsedId}/index.html should not be built`);
    }
  }

  const zhItemsFile = path.join(distRoot, ASSET_MANIFEST.data.items.zh.replace(/^\//, ''));
  if (existsSync(zhItemsFile)) {
    const parsedItems = JSON.parse(readFileSync(zhItemsFile, 'utf-8'));
    const dataIds = new Set((parsedItems.items || []).map((x) => x.id));
    if (
      dataIds.size !== expectedPublicIds.size ||
      [...expectedPublicIds].some((id) => !dataIds.has(id))
    ) {
      semanticErrors.push(
        `items list dataset ID mismatch: data=${dataIds.size} vs expected public=${expectedPublicIds.size}`,
      );
    }
  }

  let expectedSearchTotal = null;
  const expectedVersion = existsSync(path.join(distRoot, 'version.json'))
    ? JSON.parse(readFileSync(path.join(distRoot, 'version.json'), 'utf-8')).version
    : null;
  const commSummary = existsSync(path.join(outputDir, 'commissions.json'))
    ? summarizeCommissions(
        JSON.parse(readFileSync(path.join(outputDir, 'commissions.json'), 'utf-8')).tasks ?? [],
      )
    : null;
  const expectedCommCount = commSummary ? commSummary.publicTasks.length : 0;
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    if (expectedVersion && parsed.v !== expectedVersion) {
      semanticErrors.push(`search index (${lang}) version mismatch: ${parsed.v} vs ${expectedVersion}`);
    }
    const totalRows = (parsed.r || []).length;
    if (expectedSearchTotal === null) expectedSearchTotal = totalRows;
    else if (totalRows !== expectedSearchTotal) {
      semanticErrors.push(`search index count mismatch for ${lang}: ${totalRows} vs ${expectedSearchTotal}`);
    }
    const itemModIdx = (parsed.m || []).indexOf('items');
    const searchItemIds = new Set(
      (parsed.r || []).filter((row) => row[0] === itemModIdx).map((row) => row[1]),
    );
    if (
      searchItemIds.size !== expectedPublicIds.size ||
      [...expectedPublicIds].some((id) => !searchItemIds.has(id))
    ) {
      semanticErrors.push(
        `search index (${lang}) item ID set mismatch: search=${searchItemIds.size} vs public=${expectedPublicIds.size}`,
      );
    }
    const commModIdx = (parsed.m || []).indexOf('commissions');
    if (commModIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing commissions module`);
    } else if (expectedCommCount > 0) {
      const searchCommCount = (parsed.r || []).filter((row) => row[0] === commModIdx).length;
      if (searchCommCount !== expectedCommCount) {
        semanticErrors.push(
          `search index (${lang}) commission count mismatch: search=${searchCommCount} vs commissions.json=${expectedCommCount}`,
        );
      }
    }
  }

  // Verify non-public items are excluded from sitemap XML
  const sitemapFiles = allFiles.filter((f) => /sitemap-\d+\.xml$/i.test(f));
  for (const sm of sitemapFiles) {
    const xml = readFileSync(sm, 'utf-8');
    for (const id of vis.nonPublicRoutableIds) {
      if (xml.includes(`/items/${id}/</loc>`)) {
        semanticErrors.push(`sitemap contains non-public item /items/${id}/`);
        break;
      }
    }
    if (commSummary) {
      for (const id of commSummary.archivedIds) {
        if (xml.includes(`/commissions/${id}/</loc>`)) {
          semanticErrors.push(`sitemap contains archived commission /commissions/${id}/`);
          break;
        }
      }
    }
  }

  // Verify preview_only (all 96 active suit preview items retain noindex & link to real /equipment/suit/{1..16}/) & B-class noindex samples
  for (const previewId of [72010001, 72010014, 72010015, 72010016]) {
    const suitId = previewId % 100;
    const html = readDistHtml(`items/${previewId}/index.html`);
    if (!html) {
      semanticErrors.push(`items/${previewId}/index.html missing`);
      continue;
    }
    if (!html.includes('content="noindex, follow"') || !html.includes('data-i18n="itemPreviewOnlyNotice"')) {
      semanticErrors.push(`items/${previewId} missing noindex or itemPreviewOnlyNotice`);
    }
    if (!html.includes(`href="/equipment/suit/${suitId}/"`)) {
      semanticErrors.push(`items/${previewId} missing suit jump link /equipment/suit/${suitId}/`);
    }
  }
  let checkedPreviewCount = 0;
  for (const rawItem of rawItems.items ?? []) {
    if (classifyItemVisibility(rawItem, { collapsedVariantIds: equipItemGrouping.collapsedEquipmentVariantIds }).status !== 'preview_only') {
      continue;
    }
    checkedPreviewCount += 1;
    const suitId = rawItem.id % 100;
    const html = readDistHtml(`items/${rawItem.id}/index.html`);
    if (!html || !html.includes('content="noindex, follow"') || !html.includes(`href="/equipment/suit/${suitId}/"`)) {
      semanticErrors.push(`preview item items/${rawItem.id} missing noindex or suit link /equipment/suit/${suitId}/`);
    }
  }
  if (checkedPreviewCount !== 96) {
    semanticErrors.push(`expected 96 preview_only suit items, checked ${checkedPreviewCount}`);
  }
  for (const bNoiseId of [81201001, 72000001, 29900001, 14110001, 22210024, 22230007, 21700043]) {
    if (expectedPublicIds.has(bNoiseId)) {
      semanticErrors.push(`B-class noise item ${bNoiseId} should not be in publicItems`);
    }
    const html = readDistHtml(`items/${bNoiseId}/index.html`);
    if (html && !html.includes('content="noindex, follow"')) {
      semanticErrors.push(`items/${bNoiseId} missing noindex meta tag`);
    }
  }

  // Verify 404.html includes strict client-side fallback whitelist for collapsed equipment items & legacy CBT IDs
  const html404 = readDistHtml('404.html');
  if (html404) {
    if (!html404.includes('validSubSpecs') || !html404.includes('validMainSpecs') || !html404.includes('legacyMainMap')) {
      semanticErrors.push('404.html missing strict equipment whitelist maps (validSubSpecs/validMainSpecs/legacyMainMap)');
    }
  }
}

// 3a2. Verify grouped sub/main-equipment consistency across equipment.json, dist HTML, /data/equipment-*, /search/index-*, and _redirects
if (existsSync(path.join(outputDir, 'equipment.json')) && existsSync(path.join(outputDir, 'items.json'))) {
  const rawEquip = JSON.parse(readFileSync(path.join(outputDir, 'equipment.json'), 'utf-8'));
  const rawItemsForEq = JSON.parse(readFileSync(path.join(outputDir, 'items.json'), 'utf-8'));
  const itemRarityById = new Map((rawItemsForEq.items ?? []).map((x) => [x.id, x.rarity]));
  const { groups: expectedSubGroups } = groupSubEquipment(
    rawEquip.SubEquipment ?? [],
    (id) => itemRarityById.get(id) ?? 1,
  );
  const { groups: expectedMainGroups } = groupMainEquipment(
    rawEquip.MainEquipment ?? [],
    (id) => itemRarityById.get(id) ?? 1,
  );
  const expectedGroupCount = expectedSubGroups.length;
  const expectedMainGroupCount = expectedMainGroups.length;

  const builtSubPages = htmlFiles.filter((f) =>
    /^equipment\/sub\/[^/]+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtSubPages.length !== expectedGroupCount) {
    semanticErrors.push(
      `sub-equipment HTML page count mismatch: built=${builtSubPages.length} vs expected groups=${expectedGroupCount}`,
    );
  }

  const builtMainPages = htmlFiles.filter((f) =>
    /^equipment\/main\/[^/]+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtMainPages.length !== expectedMainGroupCount) {
    semanticErrors.push(
      `main-equipment HTML page count mismatch: built=${builtMainPages.length} vs expected groups=${expectedMainGroupCount}`,
    );
  }

  for (const [lang, url] of Object.entries(ASSET_MANIFEST.data.equipment)) {
    const eqFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(eqFile)) continue;
    const parsedEq = JSON.parse(readFileSync(eqFile, 'utf-8'));
    if ((parsedEq.subs || []).length !== expectedGroupCount) {
      semanticErrors.push(
        `equipment-${lang} sub group count mismatch: data=${(parsedEq.subs || []).length} vs expected=${expectedGroupCount}`,
      );
    }
    if ((parsedEq.mains || []).length !== expectedMainGroupCount) {
      semanticErrors.push(
        `equipment-${lang} main group count mismatch: data=${(parsedEq.mains || []).length} vs expected=${expectedMainGroupCount}`,
      );
    }
    if ((parsedEq.attrs || []).length !== 17) {
      semanticErrors.push(
        `equipment-${lang} sub attr filter count mismatch: got ${(parsedEq.attrs || []).length} (expected 17; checks JA disambiguation)`,
      );
    }
    if ((parsedEq.suitCards || []).length !== 16) {
      semanticErrors.push(
        `equipment-${lang} suitCards count mismatch: got ${(parsedEq.suitCards || []).length} (expected 16)`,
      );
    }
  }

  if (ASSET_MANIFEST.equipmentIdMap) {
    const idMapFile = path.join(distRoot, ASSET_MANIFEST.equipmentIdMap.replace(/^\//, ''));
    if (existsSync(idMapFile)) {
      const idMap = JSON.parse(readFileSync(idMapFile, 'utf-8'));
      const subIdCount = Object.values(idMap.sub || {}).reduce((acc, g) => acc + Object.keys(g.v || {}).length, 0);
      const mainIdCount = Object.values(idMap.main || {}).reduce((acc, g) => acc + Object.keys(g.v || {}).length, 0);
      const legacyCount = Object.keys(idMap.legacyMain || {}).length;
      if (subIdCount !== 1280 || mainIdCount !== 145 || legacyCount !== 30) {
        semanticErrors.push(
          `equipment-id-map counts mismatch: sub=${subIdCount}, main=${mainIdCount}, legacy=${legacyCount} (expected 1280/145/30)`,
        );
      }
    }
  }

  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const eqModIdx = (parsed.m || []).indexOf('equipment');
    const searchSubCount = (parsed.r || []).filter(
      (row) => row[0] === eqModIdx && row[5] === 'sub',
    ).length;
    if (searchSubCount !== expectedGroupCount) {
      semanticErrors.push(
        `search index (${lang}) sub-equipment count mismatch: search=${searchSubCount} vs expected=${expectedGroupCount}`,
      );
    }
    const searchMainCount = (parsed.r || []).filter(
      (row) => row[0] === eqModIdx && row[5] === 'main',
    ).length;
    if (searchMainCount !== expectedMainGroupCount) {
      semanticErrors.push(
        `search index (${lang}) main-equipment count mismatch: search=${searchMainCount} vs expected=${expectedMainGroupCount}`,
      );
    }
  }

  const e011 = readDistHtml('equipment/sub/011/index.html');
  if (e011) {
    if (
      !e011.includes('data-sub-equip-detail') ||
      !e011.includes('data-eq-main-cell') ||
      !e011.includes('data-eq-sub-cell') ||
      !e011.includes('id="sub-equip-detail-data"')
    ) {
      semanticErrors.push('equipment/sub/011 missing merged detail switcher or comparison matrices');
    }
  }

  const m001 = readDistHtml('equipment/main/001/index.html');
  if (m001) {
    if (
      !m001.includes('data-main-equip-detail') ||
      !m001.includes('data-main-matrix-main') ||
      !m001.includes('data-main-matrix-sub') ||
      !m001.includes('id="main-equip-detail-data"')
    ) {
      semanticErrors.push('equipment/main/001 missing merged detail switcher or unified rarity/study matrix');
    }
    if (!m001.includes('捕鲸船与白鲸') || !m001.includes('漩涡将白鲸与捕鲸船')) {
      semanticErrors.push('equipment/main/001 missing enchant backstory epilogue supplements');
    }
    if (m001.includes('效果数值待核实') || /\{\d+\}/.test(m001)) {
      semanticErrors.push('equipment/main/001 leaked unverified notice or raw placeholder');
    }
    const m001AllRows = (m001.match(/<tr\b[^>]*\bdata-addenda-row\b/g) || []).length;
    const m001PityRows = (m001.match(/data-in-pity="1"/g) || []).length;
    const m001NonPityRows = (m001.match(/data-in-pity="0"/g) || []).length;
    if (m001AllRows !== 22 || m001PityRows !== 8 || m001NonPityRows !== 14) {
      semanticErrors.push(
        `equipment/main/001 dual-pool addenda row counts mismatch: all=${m001AllRows}, pity=${m001PityRows}, nonPity=${m001NonPityRows} (expected 22 / 8 / 14)`,
      );
    }
    if (
      !m001.includes('附记结局效果池') ||
      !m001.includes('普通攻击伤害加成') ||
      !m001.includes('7.08%') ||
      !m001.includes('2.36%') ||
      !m001.includes('20.69%') ||
      !m001.includes('重置保底') ||
      !m001.includes('单次附记消耗') ||
      !m001.includes('href="/items/13000005/"') ||
      !m001.includes('href="/items/1/"') ||
      !m001.includes('30%') ||
      !m001.includes('data-addenda-filter="all"') ||
      !m001.includes('data-addenda-filter="pity"')
    ) {
      semanticErrors.push('equipment/main/001 missing dual-pool addenda entries, rates, cost links, reset badge, or filter controls');
    }
    if (m001.includes('附魔词条池') || m001.includes('5 次内必出保底有效附魔')) {
      semanticErrors.push('equipment/main/001 still contains legacy 附魔/pity wording');
    }
  }

  const m003 = readDistHtml('equipment/main/003/index.html');
  if (m003) {
    const m003AllRows = (m003.match(/<tr\b[^>]*\bdata-addenda-row\b/g) || []).length;
    const m003PityRows = (m003.match(/data-in-pity="1"/g) || []).length;
    const m003NonPityRows = (m003.match(/data-in-pity="0"/g) || []).length;
    if (m003AllRows !== 22 || m003PityRows !== 9 || m003NonPityRows !== 13) {
      semanticErrors.push(
        `equipment/main/003 dual-pool addenda row counts mismatch: all=${m003AllRows}, pity=${m003PityRows}, nonPity=${m003NonPityRows} (expected 22 / 9 / 13)`,
      );
    }
  }

  // A1 + C1 + C2: Verify all 16 suit pages (4 members, no 2-piece badge, official icon, dungeon backlink, auto-wear)
  for (let suitId = 1; suitId <= 16; suitId++) {
    const sHtml = readDistHtml(`equipment/suit/${suitId}/index.html`);
    if (!sHtml) {
      semanticErrors.push(`equipment/suit/${suitId}/index.html missing`);
      continue;
    }
    const memberCardCount = (sHtml.match(/class="item-card"/g) || []).length;
    if (memberCardCount !== 4) {
      semanticErrors.push(`equipment/suit/${suitId} expected 4 deduplicated member cards, got ${memberCardCount}`);
    }
    if (sHtml.includes('2 件套') || sHtml.includes('"n":2')) {
      semanticErrors.push(`equipment/suit/${suitId} still displays erroneous 2-piece set badge`);
    }
    if (sHtml.includes('icon_attribute_fire')) {
      semanticErrors.push(`equipment/suit/${suitId} still uses placeholder fire icon`);
    }
    if (!sHtml.includes('data-suit-autowear')) {
      semanticErrors.push(`equipment/suit/${suitId} missing client auto-wear reverse lookup`);
    }
  }

  // Verify all 64 sub-equipment pages carry dungeon preview sources, all 29 main pages carry auto-wear, and all 21 AutoWear characters carry data-char-autowear
  for (const grp of expectedSubGroups) {
    const html = readDistHtml(`equipment/sub/${grp.key}/index.html`);
    if (!html || !html.includes('data-sub-dungeon-sources')) {
      semanticErrors.push(`equipment/sub/${grp.key} missing shared suit dungeon preview section`);
    }
  }
  for (const grp of expectedMainGroups) {
    const html = readDistHtml(`equipment/main/${grp.key}/index.html`);
    if (!html || !html.includes('data-main-autowear')) {
      semanticErrors.push(`equipment/main/${grp.key} missing client auto-wear reverse lookup`);
    }
  }
  for (const aw of rawEquip.AutoWear ?? []) {
    const html = readDistHtml(`characters/${aw.CharID}/index.html`);
    if (!html || !html.includes('data-char-autowear')) {
      semanticErrors.push(`characters/${aw.CharID} missing client auto-wear reference section`);
    }
  }

  const itemSubSample = readDistHtml('items/71705011/index.html');
  if (itemSubSample) {
    if (!/href="\/equipment\/sub\/011\/"/.test(itemSubSample)) {
      semanticErrors.push('items/71705011 missing bidirectional link to /equipment/sub/011/');
    }
    if (!itemSubSample.includes('data-item-equip-variants') || !itemSubSample.includes('id="item-equip-variants-data"')) {
      semanticErrors.push('items/71705011 missing equipment variant switcher');
    }
    if (!itemSubSample.includes('data-item-equip-suit-dungeons') || itemSubSample.includes('data-i18n="noSources"')) {
      semanticErrors.push('items/71705011 missing shared suit dungeon preview source or still shows noSources');
    }
  }

  const itemMain5Sample = readDistHtml('items/72500009/index.html');
  if (itemMain5Sample) {
    if (!/href="\/equipment\/main\/009\/"/.test(itemMain5Sample)) {
      semanticErrors.push('items/72500009 missing bidirectional link to /equipment/main/009/');
    }
    if (!itemMain5Sample.includes('data-item-equip-variants') || !itemMain5Sample.includes('id="item-equip-variants-data"')) {
      semanticErrors.push('items/72500009 missing equipment variant switcher');
    }
    if (!itemMain5Sample.includes('data-item-equip-hotel-source') || itemMain5Sample.includes('data-i18n="noSources"')) {
      semanticErrors.push('items/72500009 missing shared Hilbert Hotel 5★ source or still shows noSources');
    }
  }

  const cm31100 = readDistHtml('commissions/31100/index.html');
  if (cm31100 && !/href="\/items\/71705111\/\?lv=20(?:&amp;|&#38;|&)r=1"/.test(cm31100)) {
    semanticErrors.push('commissions/31100 missing canonical item reward link /items/71705111/?lv=20&r=1');
  }

  // Validate Cloudflare Pages _redirects limits & legacy redirect targets
  const redirectsFile = path.join(distRoot, '_redirects');
  if (existsSync(redirectsFile)) {
    const redirectLines = readFileSync(redirectsFile, 'utf-8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    let staticRules = 0;
    let dynamicRules = 0;
    let legacySubRules = 0;
    let legacyMainRules = 0;
    const mainRedirectMap = new Map();
    for (const line of redirectLines) {
      const parts = line.split(/\s+/);
      const [src, dest] = parts;
      if (!src || !dest) continue;
      if (src.includes('*') || src.includes(':')) dynamicRules += 1;
      else staticRules += 1;
      if (/^\/equipment\/sub\/71\d{6}\/$/.test(src)) {
        legacySubRules += 1;
        checkRootTarget('_redirects', dest);
      }
      if (/^\/equipment\/main\/72\d{6}\/$/.test(src)) {
        legacyMainRules += 1;
        mainRedirectMap.set(src, dest);
        checkRootTarget('_redirects', dest);
      }
    }
    if (staticRules > 2000) {
      semanticErrors.push(`_redirects static rules (${staticRules}) exceed CF Pages limit 2000`);
    }
    if (dynamicRules > 100) {
      semanticErrors.push(`_redirects dynamic rules (${dynamicRules}) exceed CF Pages limit 100`);
    }
    if (legacySubRules !== (rawEquip.SubEquipment ?? []).length) {
      semanticErrors.push(
        `_redirects legacy sub-equipment rule count (${legacySubRules}) != raw SubEquipment count (${(rawEquip.SubEquipment ?? []).length})`,
      );
    }
    if (legacyMainRules !== (rawEquip.MainEquipment ?? []).length) {
      semanticErrors.push(
        `_redirects legacy main-equipment rule count (${legacyMainRules}) != raw MainEquipment count (${(rawEquip.MainEquipment ?? []).length})`,
      );
    }
    if (mainRedirectMap.get('/equipment/main/72205015/') !== '/equipment/main/001/') {
      semanticErrors.push('_redirects missing expected 72205015 -> /equipment/main/001/ rule');
    }
    if (mainRedirectMap.get('/equipment/main/72705165/') !== '/items/72705165/') {
      semanticErrors.push('_redirects missing expected removed CBT 72705165 -> /items/72705165/ rule');
    }
    console.log(
      `[check-links] equipment dedup: sub=${builtSubPages.length} pages, main=${builtMainPages.length} pages, _redirects static=${staticRules}/2000 dynamic=${dynamicRules}/100 (legacy_sub=${legacySubRules}, legacy_main=${legacyMainRules})`,
    );
  }
}

// 3a3. Verify Reactor module (21 active catalysts) & legacy CBT catalyst demotion (17 items)
if (existsSync(path.join(outputDir, 'reactor.json'))) {
  const rawReactor = JSON.parse(readFileSync(path.join(outputDir, 'reactor.json'), 'utf-8'));
  const expectedReactorCount = (rawReactor.catalysts ?? []).length;
  const builtReactorPages = htmlFiles.filter((f) =>
    /^reactor\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtReactorPages.length !== expectedReactorCount) {
    semanticErrors.push(
      `reactor detail page count mismatch: built=${builtReactorPages.length} vs expected=${expectedReactorCount}`,
    );
  }
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const rxModIdx = (parsed.m || []).indexOf('reactor');
    if (rxModIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing reactor module`);
    } else {
      const rxRows = (parsed.r || []).filter((row) => row[0] === rxModIdx);
      if (rxRows.length !== expectedReactorCount) {
        semanticErrors.push(`search index (${lang}) reactor count mismatch: ${rxRows.length} vs ${expectedReactorCount}`);
      }
    }
  }

  const rxIndexHtml = readDistHtml('reactor/index.html');
  if (rxIndexHtml) {
    if (!rxIndexHtml.includes('id="rx-sim-data"') || !rxIndexHtml.includes('href="/hotel/gems/"') || !rxIndexHtml.includes('href="/guides/mechanics/combat-guide/part-03/"')) {
      semanticErrors.push('reactor/index.html missing simulator payload or Hilbert/Guide disambiguation links');
    }
  }
  const rx21501025 = readDistHtml('reactor/21501025/index.html');
  if (rx21501025 && !rx21501025.includes('href="/items/21501025/"')) {
    semanticErrors.push('reactor/21501025 missing item back-link /items/21501025/');
  }
  const rx21501037 = readDistHtml('reactor/21501037/index.html');
  if (rx21501037) {
    if (!rx21501037.includes('href="/items/21501037/"') || !rx21501037.includes('/characters/1501/#char-reactor')) {
      semanticErrors.push('reactor/21501037 missing item back-link or character #char-reactor cross-link');
    }
  }
  const item21501025 = readDistHtml('items/21501025/index.html');
  if (item21501025 && !item21501025.includes('href="/reactor/21501025/"')) {
    semanticErrors.push('items/21501025 missing jump link to /reactor/21501025/');
  }

  const legacyIds = [];
  for (let lid = LEGACY_CBT_CATALYST_ID_MIN; lid <= LEGACY_CBT_CATALYST_ID_MAX; lid += 1) {
    legacyIds.push(lid);
  }
  for (const legacyId of legacyIds) {
    const html = readDistHtml(`items/${legacyId}/index.html`);
    if (html && !html.includes('content="noindex, follow"')) {
      semanticErrors.push(`items/${legacyId} missing noindex meta tag (legacy CBT catalyst)`);
    }
    const replacementId = LEGACY_CATALYST_REPLACEMENT_BY_ID[legacyId];
    if (replacementId && html && !html.includes(`href="/reactor/${replacementId}/"`)) {
      semanticErrors.push(`items/${legacyId} missing replacement jump link to /reactor/${replacementId}/`);
    }
  }
  for (const file of htmlFiles) {
    const rel = path.relative(distRoot, file).replace(/\\/g, '/');
    if (!rel.startsWith('reactor/')) continue;
    const html = readFileSync(file, 'utf-8');
    if (/\|plural\(|<TextMask\b/.test(html)) {
      semanticErrors.push(`${rel} leaked raw |plural(...) or <TextMask> syntax`);
    }
  }
  console.log(
    `[check-links] reactor: catalysts=${builtReactorPages.length}, legacy_cbt_demoted=${legacyIds.length}`,
  );
}

// 3a4. Verify Memory Vault module (57 books + 9 gossips + 109 observations = 175 entries)
if (existsSync(path.join(outputDir, 'memory_vault.json'))) {
  const rawMv = JSON.parse(readFileSync(path.join(outputDir, 'memory_vault.json'), 'utf-8'));
  const expectedBookCount = (rawMv.books ?? []).length;
  const expectedGossipCount = (rawMv.gossips ?? []).length;
  const expectedObsCount = (rawMv.observations ?? []).length;
  const expectedMvTotal = expectedBookCount + expectedGossipCount + expectedObsCount;

  const builtBookPages = htmlFiles.filter((f) =>
    /^memory-vault\/books\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtBookPages.length !== expectedBookCount) {
    semanticErrors.push(
      `memory-vault book detail page count mismatch: built=${builtBookPages.length} vs expected=${expectedBookCount}`,
    );
  }
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const mvModIdx = (parsed.m || []).indexOf('memory-vault');
    if (mvModIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing memory-vault module`);
    } else {
      const mvRows = (parsed.r || []).filter((row) => row[0] === mvModIdx);
      if (mvRows.length !== expectedMvTotal) {
        semanticErrors.push(`search index (${lang}) memory-vault count mismatch: ${mvRows.length} vs ${expectedMvTotal}`);
      }
    }
  }

  const mvIndexHtml = readDistHtml('memory-vault/index.html');
  if (mvIndexHtml) {
    for (const href of ['/memory-vault/books/', '/memory-vault/gossip/', '/memory-vault/observations/', '/equipment/#main']) {
      if (!mvIndexHtml.includes(`href="${href}"`)) {
        semanticErrors.push(`memory-vault/index.html missing hall link ${href}`);
      }
    }
  }
  const mvBooksHtml = readDistHtml('memory-vault/books/index.html');
  if (mvBooksHtml) {
    const cardCount = (mvBooksHtml.match(/data-book-id="/g) || []).length;
    if (cardCount !== expectedBookCount) {
      semanticErrors.push(`memory-vault/books/index.html expected ${expectedBookCount} cards, got ${cardCount}`);
    }
  }
  const mvBookSample = readDistHtml('memory-vault/books/21700007/index.html');
  if (mvBookSample && !mvBookSample.includes('href="/items/21700007/"')) {
    semanticErrors.push('memory-vault/books/21700007 missing item back-link /items/21700007/');
  }
  const itemBookSample = readDistHtml('items/21700007/index.html');
  if (itemBookSample && !itemBookSample.includes('href="/memory-vault/books/21700007/"')) {
    semanticErrors.push('items/21700007 missing jump link to /memory-vault/books/21700007/');
  }
  const mvGossipHtml = readDistHtml('memory-vault/gossip/index.html');
  if (mvGossipHtml) {
    const gCount = (mvGossipHtml.match(/id="gossip-\d+"/g) || []).length;
    if (gCount !== expectedGossipCount) {
      semanticErrors.push(`memory-vault/gossip/index.html expected ${expectedGossipCount} #gossip-* anchors, got ${gCount}`);
    }
  }
  const mvObsHtml = readDistHtml('memory-vault/observations/index.html');
  if (mvObsHtml) {
    const oCount = (mvObsHtml.match(/id="obs-\d+"/g) || []).length;
    if (oCount !== expectedObsCount) {
      semanticErrors.push(`memory-vault/observations/index.html expected ${expectedObsCount} #obs-* anchors, got ${oCount}`);
    }
  }
  for (const file of htmlFiles) {
    const rel = path.relative(distRoot, file).replace(/\\/g, '/');
    if (!rel.startsWith('memory-vault/')) continue;
    const html = readFileSync(file, 'utf-8');
    if (/<TextMask\b/i.test(html)) {
      semanticErrors.push(`${rel} leaked raw <TextMask> tag`);
    }
  }
  console.log(
    `[check-links] memory-vault: books=${builtBookPages.length}, gossips=${expectedGossipCount}, observations=${expectedObsCount} (total=${expectedMvTotal})`,
  );
}

// 3a5. Verify Hilbert Hotel Privilege Cards (Blessings) visibility convergence (181 HTML / 126 public)
if (existsSync(path.join(outputDir, 'wantedposterbless.json'))) {
  const rawBless = JSON.parse(readFileSync(path.join(outputDir, 'wantedposterbless.json'), 'utf-8'));
  const allBless = (rawBless.categories ?? []).flatMap((c) => c.items ?? []);
  const blessVis = summarizeBlessings(allBless);
  const expectedPublicBlessIds = new Set(blessVis.publicBlessings.map((b) => b.id));

  const builtBlessPages = htmlFiles.filter((f) =>
    /^hotel\/blessings\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtBlessPages.length !== allBless.length) {
    semanticErrors.push(
      `hotel/blessings HTML page count mismatch: built=${builtBlessPages.length} vs expected=${allBless.length}`,
    );
  }

  const zhBlessDataUrl = ASSET_MANIFEST.data.blessings?.zh;
  if (!zhBlessDataUrl) {
    semanticErrors.push('ASSET_MANIFEST.data.blessings.zh missing');
  } else {
    const zhBlessFile = path.join(distRoot, zhBlessDataUrl.replace(/^\//, ''));
    if (existsSync(zhBlessFile)) {
      const parsed = JSON.parse(readFileSync(zhBlessFile, 'utf-8'));
      const dataIds = new Set((parsed.items || []).map((x) => x.id));
      if (
        dataIds.size !== expectedPublicBlessIds.size ||
        [...expectedPublicBlessIds].some((id) => !dataIds.has(id))
      ) {
        semanticErrors.push(
          `blessings list dataset ID mismatch: data=${dataIds.size} vs expected public=${expectedPublicBlessIds.size}`,
        );
      }
    }
  }

  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const hotelModIdx = (parsed.m || []).indexOf('hotel');
    const searchBlessIds = new Set(
      (parsed.r || [])
        .filter((row) => row[0] === hotelModIdx && row[5] === 'blessings')
        .map((row) => row[1]),
    );
    if (
      searchBlessIds.size !== expectedPublicBlessIds.size ||
      [...expectedPublicBlessIds].some((id) => !searchBlessIds.has(id))
    ) {
      semanticErrors.push(
        `search index (${lang}) blessings ID set mismatch: search=${searchBlessIds.size} vs public=${expectedPublicBlessIds.size}`,
      );
    }
  }

  const sitemapFilesForBless = allFiles.filter((f) => /sitemap-\d+\.xml$/i.test(f));
  for (const sm of sitemapFilesForBless) {
    const xml = readFileSync(sm, 'utf-8');
    for (const id of blessVis.archivedBlessingIds) {
      if (xml.includes(`/hotel/blessings/${id}/</loc>`)) {
        semanticErrors.push(`sitemap contains archived blessing /hotel/blessings/${id}/`);
        break;
      }
    }
  }

  const blessListHtml = readDistHtml('hotel/blessings/index.html');
  if (blessListHtml) {
    if (!blessListHtml.includes('data-blessing-filter')) {
      semanticErrors.push('hotel/blessings/index.html missing data-blessing-filter');
    }
    if (blessListHtml.includes('矩阵乘法')) {
      semanticErrors.push('hotel/blessings/index.html leaked archived CBT card 矩阵乘法');
    }
  }

  const b10101 = readDistHtml('hotel/blessings/10101/index.html');
  if (b10101) {
    if (b10101.includes('content="noindex, follow"')) {
      semanticErrors.push('hotel/blessings/10101 should be indexable (active_shop)');
    }
    if (!b10101.includes('+5%') || !b10101.includes('120')) {
      semanticErrors.push('hotel/blessings/10101 missing +5% hidden final damage or 120 shop cost');
    }
  }
  const b11208 = readDistHtml('hotel/blessings/11208/index.html');
  if (b11208 && !b11208.includes('href="/hotel/talents/1126/"')) {
    semanticErrors.push('hotel/blessings/11208 missing talent unlock link /hotel/talents/1126/');
  }
  const b12209 = readDistHtml('hotel/blessings/12209/index.html');
  if (b12209 && (!b12209.includes('360') || !b12209.includes('+22.5%'))) {
    semanticErrors.push('hotel/blessings/12209 missing special 360 cost or +22.5% final damage');
  }
  const b150101 = readDistHtml('hotel/blessings/150101/index.html');
  if (b150101 && !b150101.includes('bless-anomaly-box')) {
    semanticErrors.push('hotel/blessings/150101 missing collapsible CBT name anomaly note');
  }
  for (const archId of [1001, 10202]) {
    const html = readDistHtml(`hotel/blessings/${archId}/index.html`);
    if (html && (!html.includes('content="noindex, follow"') || !html.includes('notice-callout--info'))) {
      semanticErrors.push(`hotel/blessings/${archId} missing noindex or archive notice callout`);
    }
  }

  console.log(
    `[check-links] hotel/blessings: total=${builtBlessPages.length} HTML, public=${expectedPublicBlessIds.size} (shop=${blessVis.summary.activeShop}, char=${blessVis.summary.charExclusive}), archived=${blessVis.summary.archived}`,
  );
}

// 3a5b. Verify Hilbert Hotel Expansion (8-Wing Hub, 40 Events, Tiers/21 Epiphanies/SVG, Rewards/Calc/Rules, Relics 28/26, Gems 78/191, Rooms retired, 5-module cross-links)
if (existsSync(path.join(outputDir, 'hotel.json'))) {
  const rawRelics = JSON.parse(readFileSync(path.join(outputDir, 'wantedposterrelic.json'), 'utf-8'));
  const rawGems = JSON.parse(readFileSync(path.join(outputDir, 'wpgem.json'), 'utf-8'));
  const allRelics = rawRelics.all_relics ?? [];
  const allGems = (rawGems.mode_groups ?? []).flatMap((g) => g.items ?? []);
  const { publicRelics, archivedRelicIds } = summarizeRelics(allRelics);
  const { publicGems, archivedGemIds } = summarizeGems(allGems);

  // 1) 8-Wing Hub
  const hotelHubHtml = readDistHtml('hotel/index.html') || '';
  for (let w = 1; w <= 8; w += 1) {
    if (!hotelHubHtml.includes(`WING 0${w}`)) {
      semanticErrors.push(`hotel/index.html missing WING 0${w}`);
    }
  }
  for (const href of ['/hotel/tiers/', '/hotel/events/', '/hotel/rewards/', '/hotel/tiers/#tier-101']) {
    if (!hotelHubHtml.includes(`href="${href}"`)) {
      semanticErrors.push(`hotel/index.html missing link ${href}`);
    }
  }

  // 2) Retired /hotel/rooms/
  const builtRoomPages = htmlFiles.filter((f) =>
    /^hotel\/rooms\//.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtRoomPages.length !== 0) {
    semanticErrors.push(`retired hotel/rooms still built ${builtRoomPages.length} HTML page(s)`);
  }
  const notFoundHtml = readDistHtml('404.html') || '';
  if (!notFoundHtml.includes('hotel\\/rooms\\/') || !notFoundHtml.includes('/hotel/tiers/#routes')) {
    semanticErrors.push('404.html missing /hotel/rooms/ -> /hotel/tiers/#routes redirect');
  }

  // 3) Hotel Events (40 detail pages, tutorial 100 folded into 102, 11 lazy chunks, battle waves on 119/209)
  const builtEventPages = htmlFiles.filter((f) =>
    /^hotel\/events\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtEventPages.length !== 40) {
    semanticErrors.push(`hotel/events detail page count mismatch: built=${builtEventPages.length}, expected=40`);
  }
  if (existsSync(path.join(distRoot, 'hotel', 'events', '100', 'index.html'))) {
    semanticErrors.push('hotel/events/100/index.html should not exist (folded into #102)');
  }
  const ev102Html = readDistHtml('hotel/events/102/index.html') || '';
  if (!ev102Html.includes('#100') || !ev102Html.includes('he-boundary-box')) {
    semanticErrors.push('hotel/events/102/index.html missing tutorial #100 note or server boundary callout');
  }
  const ev119Html = readDistHtml('hotel/events/119/index.html') || '';
  if (!ev119Html.includes('href="/enemies/30010/"') || !ev119Html.includes('href="/enemies/30001/"')) {
    semanticErrors.push('hotel/events/119/index.html missing combat enemy wave links (30010 / 30001)');
  }
  if (ev119Html.includes('href="/enemies/30002/"')) {
    semanticErrors.push('hotel/events/119/index.html should route NPC 30002 to archetype /enemies/30001/, not /enemies/30002/');
  }
  const en30001Html = readDistHtml('enemies/30001/index.html') || '';
  const en30002Html = readDistHtml('enemies/30002/index.html') || '';
  if (en30001Html && !en30001Html.includes('href="/hotel/events/119/"')) {
    semanticErrors.push('enemies/30001/index.html missing hotel event #119 backlink');
  }
  if (en30002Html && en30002Html.includes('href="/hotel/events/119/"')) {
    semanticErrors.push('enemies/30002/index.html should not carry stale hotel event #119 backlink');
  }
  const ev209Html = readDistHtml('hotel/events/209/index.html') || '';
  if (!ev209Html.includes('href="/enemies/36007/"') || !ev209Html.includes('href="/enemies/36008/"')) {
    semanticErrors.push('hotel/events/209/index.html missing combat enemy wave links (36007 / 36008)');
  }
  if (Object.keys(ASSET_MANIFEST.hotelEvents ?? {}).length !== 11) {
    semanticErrors.push(`ASSET_MANIFEST.hotelEvents expected 11 non-zh chunks, got ${Object.keys(ASSET_MANIFEST.hotelEvents ?? {}).length}`);
  }

  // 4) Tiers & Drops (3 tiers, 21 Choose-2 Epiphanies, SVG curve, routes)
  const tiersHtml = readDistHtml('hotel/tiers/index.html') || '';
  for (const needle of ['id="tier-101"', 'id="tier-102"', 'id="tier-103"', 'id="epiphany-drops"', 'id="routes"', '48.6k%', 'S13']) {
    if (!tiersHtml.includes(needle)) {
      semanticErrors.push(`hotel/tiers/index.html missing "${needle}"`);
    }
  }
  const epCardCnt = (tiersHtml.match(/<a\b[^>]*\bdata-ep-card\b/g) || []).length;
  if (epCardCnt !== 21) {
    semanticErrors.push(`hotel/tiers/index.html expected 21 Choose-2 epiphany cards, got ${epCardCnt}`);
  }

  // 5) Rewards & Rules (30-level BP, 2 weekly groups, calculator, 5 official rules)
  const rewardsHtml = readDistHtml('hotel/rewards/index.html') || '';
  for (const needle of [
    'id="battle-pass"',
    'id="weekly-credits"',
    'id="hotel-run-calc"',
    'data-rule-key="WantedPoster"',
    'data-rule-key="WPTalent"',
    'data-rule-key="WPCredit"',
    'data-rule-key="WPGem"',
    'data-rule-key="WPBP_S0"',
  ]) {
    if (!rewardsHtml.includes(needle)) {
      semanticErrors.push(`hotel/rewards/index.html missing "${needle}"`);
    }
  }

  // 5b) Ensure no internal datamine table names leak into visible text on hotel/sparrow-mail/city-affairs pages
  const datamineLeakRe =
    /\b(?:(?:C|P|S|DT)_[A-Z][A-Za-z0-9_]+|AffixBlackboard|StoreJump|MaxWorldLevel|SplineDataTable|ReplyTemp|MonsterFightAttribute[A-Za-z]*)\b/;
  const leakCheckPages = [
    'hotel/index.html',
    'hotel/tiers/index.html',
    'hotel/events/index.html',
    'hotel/events/102/index.html',
    'hotel/events/108/index.html',
    'hotel/events/209/index.html',
    'hotel/rewards/index.html',
    'hotel/relics/index.html',
    'hotel/gems/index.html',
    'sparrow-mail/31150024/index.html',
    'acquaintances/1501/index.html',
    'city-affairs/index.html',
    'city-affairs/exchange/index.html',
    'city-affairs/equestrian/index.html',
  ];
  for (const rel of leakCheckPages) {
    const raw = readDistHtml(rel);
    if (!raw) continue;
    const visible = raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<[^>]+>/gi, ' ');
    const m = visible.match(datamineLeakRe);
    if (m) {
      semanticErrors.push(`${rel} leaked internal datamine table/field name in visible text: "${m[0]}"`);
    }
  }

  // 6) Relics (54 HTML / 28 public / 26 archived noindex) & Talent 1118 <-> Relic 2029
  const builtRelicPages = htmlFiles.filter((f) =>
    /^hotel\/relics\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtRelicPages.length !== allRelics.length) {
    semanticErrors.push(`hotel/relics HTML count mismatch: built=${builtRelicPages.length} vs expected=${allRelics.length}`);
  }
  const relicListHtml = readDistHtml('hotel/relics/index.html') || '';
  const relicListCardCnt = (relicListHtml.match(/class="item-card bless-card"/g) || []).length;
  if (relicListCardCnt !== publicRelics.length) {
    semanticErrors.push(`hotel/relics/index.html expected ${publicRelics.length} public cards, got ${relicListCardCnt}`);
  }
  const r1001Html = readDistHtml('hotel/relics/1001/index.html') || '';
  if (!r1001Html.includes('content="noindex, follow"')) {
    semanticErrors.push('hotel/relics/1001/index.html missing noindex for legacy_cbt');
  }
  const r2029Html = readDistHtml('hotel/relics/2029/index.html') || '';
  if (!r2029Html.includes('href="/hotel/talents/1118/"')) {
    semanticErrors.push('hotel/relics/2029/index.html missing talent backlink /hotel/talents/1118/');
  }
  const t1118Html = readDistHtml('hotel/talents/1118/index.html') || '';
  if (!t1118Html.includes('href="/hotel/relics/2029/"')) {
    semanticErrors.push('hotel/talents/1118/index.html missing unlocked relic link /hotel/relics/2029/');
  }

  // 7) Catalysts (269 HTML / 78 public / 191 archived noindex, forward evolution link)
  const builtGemPages = htmlFiles.filter((f) =>
    /^hotel\/gems\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtGemPages.length !== allGems.length) {
    semanticErrors.push(`hotel/gems HTML count mismatch: built=${builtGemPages.length} vs expected=${allGems.length}`);
  }
  const gemListHtml = readDistHtml('hotel/gems/index.html') || '';
  const gemListCardCnt = (gemListHtml.match(/class="item-card bless-card"/g) || []).length;
  if (gemListCardCnt !== publicGems.length) {
    semanticErrors.push(`hotel/gems/index.html expected ${publicGems.length} public cards, got ${gemListCardCnt}`);
  }
  const g10001Html = readDistHtml('hotel/gems/10001/index.html') || '';
  if (!g10001Html.includes('href="/hotel/gems/20001/"') || !g10001Html.includes('href="/hotel/tiers/#tier-101"')) {
    semanticErrors.push('hotel/gems/10001/index.html missing forward evolution link /hotel/gems/20001/ or tier pool link');
  }
  const g1001Html = readDistHtml('hotel/gems/1001/index.html') || '';
  if (!g1001Html.includes('content="noindex, follow"')) {
    semanticErrors.push('hotel/gems/1001/index.html missing noindex for legacy_cbt');
  }

  // 8) Sitemap exclusion for archived relics, archived catalysts, and retired rooms
  for (const smFile of readdirSync(distRoot).filter((f) => /^sitemap-\d+\.xml$/.test(f))) {
    const xml = readFileSync(path.join(distRoot, smFile), 'utf-8');
    for (const id of archivedRelicIds) {
      if (xml.includes(`/hotel/relics/${id}/</loc>`)) {
        semanticErrors.push(`sitemap contains archived relic /hotel/relics/${id}/`);
      }
    }
    for (const id of archivedGemIds) {
      if (xml.includes(`/hotel/gems/${id}/</loc>`)) {
        semanticErrors.push(`sitemap contains archived gem /hotel/gems/${id}/`);
      }
    }
    if (xml.includes('/hotel/rooms/')) {
      semanticErrors.push('sitemap still contains retired /hotel/rooms/ URLs');
    }
  }

  // 9) 5-Module reverse cross-links spot checks
  const hotelBacklinks = [
    ['equipment/main/009/index.html', '/hotel/tiers/#tier-101'],
    ['equipment/main/011/index.html', '/hotel/tiers/#tier-102'],
    ['equipment/main/010/index.html', '/hotel/tiers/#tier-103'],
    ['enemies/30010/index.html', '/hotel/events/119/'],
    ['enemies/36007/index.html', '/hotel/events/209/'],
    ['items/31000003/index.html', '/hotel/talents/'],
    ['items/22220004/index.html', '/hotel/rewards/#battle-pass'],
    ['achievements/30103/index.html', '/hotel/rewards/#related'],
    ['sparrow-mail/31150008/index.html', '/hotel/'],
  ];
  for (const [rel, needle] of hotelBacklinks) {
    const h = readDistHtml(rel);
    if (!h || !h.includes(needle)) {
      semanticErrors.push(`Hilbert Hotel backlink missing in ${rel}: expected "${needle}"`);
    }
  }

  console.log(
    `[check-links] hotel expansion: 8 wings, ${builtEventPages.length} events, ${epCardCnt} epiphanies, relics=${publicRelics.length}/${allRelics.length}, gems=${publicGems.length}/${allGems.length}, rooms=0 — OK`,
  );
}

// 3a6. Verify Sparrow Mail module (36 live letters, 4-way cross-links, data traps)
if (existsSync(path.join(outputDir, 'sparrow_mail.json'))) {
  const rawSm = JSON.parse(readFileSync(path.join(outputDir, 'sparrow_mail.json'), 'utf-8'));
  const expectedSmCount = (rawSm.letters ?? []).length;
  const builtSmPages = htmlFiles.filter((f) =>
    /^sparrow-mail\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtSmPages.length !== expectedSmCount) {
    semanticErrors.push(
      `sparrow-mail detail page count mismatch: built=${builtSmPages.length} vs expected=${expectedSmCount}`,
    );
  }
  const zhSmDataUrl = ASSET_MANIFEST.data.sparrowMail?.zh;
  if (!zhSmDataUrl) {
    semanticErrors.push('ASSET_MANIFEST.data.sparrowMail.zh missing');
  } else {
    const zhSmFile = path.join(distRoot, zhSmDataUrl.replace(/^\//, ''));
    if (existsSync(zhSmFile)) {
      const parsed = JSON.parse(readFileSync(zhSmFile, 'utf-8'));
      if ((parsed || []).length !== expectedSmCount) {
        semanticErrors.push(`sparrow-mail list dataset length mismatch: ${(parsed || []).length} vs ${expectedSmCount}`);
      }
    }
  }
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const smModIdx = (parsed.m || []).indexOf('sparrow-mail');
    if (smModIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing sparrow-mail module`);
    } else {
      const smRows = (parsed.r || []).filter((row) => row[0] === smModIdx);
      if (smRows.length !== expectedSmCount) {
        semanticErrors.push(`search index (${lang}) sparrow-mail count mismatch: ${smRows.length} vs ${expectedSmCount}`);
      }
    }
  }

  const sm31150024 = readDistHtml('sparrow-mail/31150024/index.html');
  if (sm31150024) {
    if (!sm31150024.includes('data-letter-opt="14001"') || !sm31150024.includes('data-letter-opt="14002"')) {
      semanticErrors.push('sparrow-mail/31150024 (Bentham) missing dual reply options 14001/14002');
    }
    if (!sm31150024.includes('href="/acquaintances/1008/"') || !sm31150024.includes('href="/items/21900040/"')) {
      semanticErrors.push('sparrow-mail/31150024 missing cross-links to /acquaintances/1008/ or /items/21900040/');
    }
  }
  const sm31150015 = readDistHtml('sparrow-mail/31150015/index.html');
  if (sm31150015) {
    if (sm31150015.includes('href="/acquaintances/1004/"') || sm31150015.includes('href="/characters/1004/"')) {
      semanticErrors.push('sparrow-mail/31150015 (Baiguo NPC) should not mislink to Alf (1004)');
    }
  }
  const sm31150085 = readDistHtml('sparrow-mail/31150085/index.html');
  if (sm31150085 && sm31150085.includes('收件人：')) {
    semanticErrors.push('sparrow-mail/31150085 newspaper leaked erroneous 收件人： prefix');
  }
  const sm31150092 = readDistHtml('sparrow-mail/31150092/index.html');
  if (sm31150092) {
    if (!sm31150092.includes('href="/commissions/11010/"') || !sm31150092.includes('href="/commissions/21001/"')) {
      semanticErrors.push('sparrow-mail/31150092 missing dual commission cross-links 11010 & 21001');
    }
    if (!sm31150092.includes('data-f="雾宁"') || !sm31150092.includes('data-m="海基"') || !sm31150092.includes('data-f="女士"') || !sm31150092.includes('data-m="先生"')) {
      semanticErrors.push('sparrow-mail/31150092 missing dual-perspective protagonist gender spans (雾宁/海基 & 女士/先生)');
    }
  }
  const sm31150008 = readDistHtml('sparrow-mail/31150008/index.html');
  if (sm31150008 && !sm31150008.includes('href="/hotel/"')) {
    semanticErrors.push('sparrow-mail/31150008 missing Hilbert Hotel cross-link /hotel/');
  }
  const cm11031ForMail = readDistHtml('commissions/11031/index.html');
  if (cm11031ForMail && !cm11031ForMail.includes('href="/sparrow-mail/31150085/"')) {
    semanticErrors.push('commissions/11031 missing reverse Sparrow Mail link /sparrow-mail/31150085/');
  }
  const item21900022 = readDistHtml('items/21900022/index.html');
  if (item21900022 && !item21900022.includes('href="/sparrow-mail/31150017/"')) {
    semanticErrors.push('items/21900022 missing reverse Sparrow Mail jump link /sparrow-mail/31150017/');
  }
  console.log(`[check-links] sparrow-mail: letters=${builtSmPages.length}`);
}

// 3a7. Verify Acquaintances module (19 non-protagonists, zero legacy /characters/*/bio/ routes/links)
if (existsSync(path.join(outputDir, 'characters.json'))) {
  const rawCharsForAcq = JSON.parse(readFileSync(path.join(outputDir, 'characters.json'), 'utf-8'));
  const expectedAcqCount = (rawCharsForAcq.characters ?? []).filter((c) => Boolean(c.bio)).length;
  const builtAcqPages = htmlFiles.filter((f) =>
    /^acquaintances\/\d+\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtAcqPages.length !== expectedAcqCount) {
    semanticErrors.push(
      `acquaintances detail page count mismatch: built=${builtAcqPages.length} vs expected=${expectedAcqCount}`,
    );
  }
  const builtLegacyBioPages = htmlFiles.filter((f) =>
    /^characters\/\d+\/bio\/index\.html$/.test(path.relative(distRoot, f).replace(/\\/g, '/')),
  );
  if (builtLegacyBioPages.length !== 0) {
    semanticErrors.push(
      `deprecated /characters/*/bio/ HTML routes still present: count=${builtLegacyBioPages.length}`,
    );
  }
  for (const file of htmlFiles) {
    const rel = path.relative(distRoot, file).replace(/\\/g, '/');
    if (rel === '404.html') continue;
    const html = readFileSync(file, 'utf-8');
    if (/href="\/characters\/\d+\/bio(?:\/|"|#)/.test(html)) {
      semanticErrors.push(`${rel} still contains deprecated /characters/*/bio link`);
    }
  }
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const sFile = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const parsed = JSON.parse(readFileSync(sFile, 'utf-8'));
    const acqModIdx = (parsed.m || []).indexOf('acquaintances');
    if (acqModIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing acquaintances module`);
    } else {
      const acqRows = (parsed.r || []).filter((row) => row[0] === acqModIdx);
      if (acqRows.length !== expectedAcqCount) {
        semanticErrors.push(`search index (${lang}) acquaintances count mismatch: ${acqRows.length} vs ${expectedAcqCount}`);
      }
    }
  }
  const acqIndexHtml = readDistHtml('acquaintances/index.html');
  if (acqIndexHtml) {
    for (const tab of ['roster', 'gifts', 'gallery', 'rules']) {
      if (!acqIndexHtml.includes(`data-acq-panel="${tab}"`)) {
        semanticErrors.push(`acquaintances/index.html missing tab panel ${tab}`);
      }
    }
  }
  const acq1501 = readDistHtml('acquaintances/1501/index.html');
  if (acq1501) {
    for (const anchor of ['bio-profile', 'bio-gifts', 'bio-affinity', 'bio-intel', 'bio-letter', 'bio-interactions', 'bio-memoir', 'bio-voices']) {
      if (!acq1501.includes(`id="${anchor}"`)) {
        semanticErrors.push(`acquaintances/1501 missing section anchor #${anchor}`);
      }
    }
    if (!acq1501.includes('href="/sparrow-mail/31150021/"')) {
      semanticErrors.push('acquaintances/1501 missing Sparrow Mail CTA link /sparrow-mail/31150021/');
    }
  }
  const html404ForAcq = readDistHtml('404.html');
  if (html404ForAcq && !html404ForAcq.includes('acquaintanceBasePath')) {
    semanticErrors.push('404.html missing client-side fallback redirect for legacy /characters/*/bio/');
  }
  console.log(`[check-links] acquaintances: dossiers=${builtAcqPages.length}, legacy_bio_html=${builtLegacyBioPages.length}`);
}

// 3b. Semantic regressions on built HTML pages
function readDistHtml(rel) {
  const full = path.join(distRoot, rel);
  if (!existsSync(full)) {
    semanticErrors.push(`missing expected built route: ${rel}`);
    return null;
  }
  return readFileSync(full, 'utf-8');
}

const extractBlock = (html, startMarker, endMarker) => {
  const s = html.indexOf(startMarker);
  if (s < 0) return '';
  const e = endMarker ? html.indexOf(endMarker, s + startMarker.length) : -1;
  return e >= 0 ? html.slice(s, e) : html.slice(s);
};

const d201011 = readDistHtml('dungeons/201011/index.html');
if (d201011) {
  if (!d201011.includes('预览与掉落表不一致')) {
    semanticErrors.push('dungeons/201011 missing drop conflict notice');
  }
  const block = pageI18nScriptPattern.exec(d201011);
  const enArr = block ? JSON.parse(block[1]).en || [] : [];
  if (!enArr.includes('Ounce') || !enArr.includes('Reputation')) {
    semanticErrors.push('dungeons/201011 page-i18n.en missing Ounce or Reputation');
  }
  for (const eid of [32001, 32002, 32003]) {
    if (!d201011.includes(`href="/enemies/${eid}/"`)) {
      semanticErrors.push(`dungeons/201011 missing Formation enemy link /enemies/${eid}/`);
    }
  }
  if (/总计\s*3\b/.test(d201011)) {
    semanticErrors.push('dungeons/201011 still displays misleading "总计 3"');
  }
}

const d204012 = readDistHtml('dungeons/204012/index.html');
const i81403001 = readDistHtml('items/81403001/index.html');
if (d204012) {
  const dropRefBlock = extractBlock(d204012, 'data-dun-rewards-drop-ref', 'data-dun-raw-audit');
  const rawAuditBlock = extractBlock(d204012, 'data-dun-raw-audit', '</section>');
  if (dropRefBlock.includes('81403001')) {
    semanticErrors.push('dungeons/204012 leaks internal drop box 81403001 into main drop-table reference');
  }
  if (!rawAuditBlock.includes('data-audit-item-id="81403001" data-audit-row-id="552"') || !rawAuditBlock.includes('data-audit-item-id="81403001" data-audit-row-id="553"')) {
    semanticErrors.push('dungeons/204012 raw audit missing split rows 552 and 553 for 81403001');
  }
  if (!rawAuditBlock.includes('100%') || !rawAuditBlock.includes('25%')) {
    semanticErrors.push('dungeons/204012 raw audit missing 100% / 25% probabilities for 81403001');
  }
}
if (i81403001) {
  const card204012 = extractBlock(i81403001, 'data-source-dungeon-id="204012"', '</a>');
  if (!card204012 || !card204012.includes('100%') || !card204012.includes('25%')) {
    semanticErrors.push('items/81403001 card for 204012 missing split 100% / 25% drop probabilities');
  }
}

const i81401001 = readDistHtml('items/81401001/index.html');
if (i81401001) {
  const zeroBlock = extractBlock(i81401001, 'data-item-dungeon-zero', '</details>');
  if (!zeroBlock.includes('data-source-dungeon-id="204012"') || !zeroBlock.includes('data-zero-row-id="550"')) {
    semanticErrors.push('items/81401001 missing mixed 0% row 550 from dungeon 204012 in zero-odds drawer');
  }
}

const d204015 = readDistHtml('dungeons/204015/index.html');
if (d204015) {
  const mainDropBlock = extractBlock(d204015, 'data-dun-rewards-drop-ref', 'data-dun-raw-audit');
  const rawAuditBlock = extractBlock(d204015, 'data-dun-raw-audit', '</section>');
  if (mainDropBlock.includes('8180')) {
    semanticErrors.push('dungeons/204015 leaks unresolved 818… bare ID into main drop-table reference');
  }
  if (/href="\/items\/818\d+/.test(d204015)) {
    semanticErrors.push('dungeons/204015 fabricates broken link for unresolved 818… ID');
  }
  const unresolvedMatches = rawAuditBlock.match(/data-audit-item-id="818\d+"/g) || [];
  if (unresolvedMatches.length !== 6) {
    semanticErrors.push(`dungeons/204015 raw audit expected 6 unresolved 818… rows, got ${unresolvedMatches.length}`);
  }
}

const d206013 = readDistHtml('dungeons/206013/index.html');
const d206023 = readDistHtml('dungeons/206023/index.html');
const i11740001 = readDistHtml('items/11740001/index.html');
if (d206013) {
  const crossBlock = extractBlock(d206013, 'data-cross-group-weight', '</div>');
  if (!crossBlock) {
    semanticErrors.push('dungeons/206013 missing cross-group weight block');
  } else if (crossBlock.includes('70%') || crossBlock.includes('30%')) {
    semanticErrors.push('dungeons/206013 still infers unverified 70% / 30% across groups');
  }
}
if (d206023 && (!d206023.includes('70%') || !d206023.includes('30%'))) {
  semanticErrors.push('dungeons/206023 single-group weight missing 70% / 30% breakdown');
}
if (i11740001) {
  const card206013 = extractBlock(i11740001, 'data-source-dungeon-id="206013"', '</a>');
  if (!card206013) {
    semanticErrors.push('items/11740001 missing source card for dungeon 206013');
  } else if (card206013.includes('70%') || card206013.includes('30%')) {
    semanticErrors.push('items/11740001 card for 206013 still infers unverified 70% / 30%');
  }
  if (!i11740001.includes('href="/dungeons/?group=20601"')) {
    semanticErrors.push('items/11740001 missing verified natural-language source link to /dungeons/?group=20601');
  }
}

const d206065 = readDistHtml('dungeons/206065/index.html');
if (d206065) {
  const prevBlock = extractBlock(d206065, 'data-dun-rewards-preview', 'data-dun-rewards-drop-ref');
  const dropBlock = extractBlock(d206065, 'data-dun-rewards-drop-ref', '</section>');
  if (!prevBlock.includes('data-reward-item-id="1"') || !prevBlock.includes('仅预览')) {
    semanticErrors.push('dungeons/206065 missing one-sided preview badge for Ounce (item 1)');
  }
  if (dropBlock.includes('data-drop-item-id="1"')) {
    semanticErrors.push('dungeons/206065 improperly placed Ounce into drop-table reference');
  }
}

const d201016 = readDistHtml('dungeons/201016/index.html');
const d201036 = readDistHtml('dungeons/201036/index.html');
const d204071 = readDistHtml('dungeons/204071/index.html');
const d204081 = readDistHtml('dungeons/204081/index.html');
const i72010013 = readDistHtml('items/72010013/index.html');
for (const [did, html] of [['201016', d201016], ['201036', d201036], ['204071', d204071], ['204081', d204081]]) {
  if (html) {
    if (!html.includes('data-dun-preview-only-banner')) {
      semanticErrors.push(`dungeons/${did} missing preview-only banner`);
    }
    if (html.includes('data-dun-rewards-drop-ref')) {
      semanticErrors.push(`dungeons/${did} should not render drop-table reference card`);
    }
  }
}
if (d201016 && /×\s*0\b/.test(d201016)) {
  semanticErrors.push('dungeons/201016 still renders ×0 count');
}
if (i72010013 && /×\s*0\b/.test(i72010013)) {
  semanticErrors.push('items/72010013 still renders ×0 count');
}
if (d204081 && (!d204081.includes('href="/items/72010015/"') || !d204081.includes('href="/items/72010016/"'))) {
  semanticErrors.push('dungeons/204081 missing preview item links 72010015 / 72010016 for suits 15–16');
}

const d202011 = readDistHtml('dungeons/202011/index.html');
if (d202011) {
  for (const sdid of [2020010011, 2020010012, 2020010013, 2020010014]) {
    if (!d202011.includes(`data-spawn-device-id="${sdid}"`)) {
      semanticErrors.push(`dungeons/202011 missing per-device attribution ${sdid}`);
    }
  }
  for (const aid of [900101, 900201, 900301, 900401]) {
    if (!d202011.includes(`href="/enemies/${aid}/"`)) {
      semanticErrors.push(`dungeons/202011 missing archetype link /enemies/${aid}/`);
    }
  }
  const enemyCardMatches = d202011.match(/class="abyss-enemy"/g) || [];
  if (enemyCardMatches.length !== 2) {
    semanticErrors.push(`dungeons/202011 expected 2 Cinderella enemy cards (70001-70003 + 70004), got ${enemyCardMatches.length}`);
  }
  if (!d202011.includes('data-alert-kind="pull_immune"')) {
    semanticErrors.push('dungeons/202011 missing size-tier-3 pull-immune badge');
  }
  if (!d202011.includes('每周共享 3 次领奖') || !d202011.includes('重案追踪-焚尽灰姑娘')) {
    semanticErrors.push('dungeons/202011 missing verified weekly shared limit or prerequisite text');
  }
}

const d203051 = readDistHtml('dungeons/203051/index.html');
if (d203051 && !d203051.includes('href="/enemies/35004/"')) {
  semanticErrors.push('dungeons/203051 missing ArcheType wave link /enemies/35004/');
}

// C1 跨模块反查检查：全 16 套套装页、43 名敌人代表样本、18 条物品自然语言来源（含 20304→20306 错位校验）
for (let suitId = 1; suitId <= 16; suitId++) {
  const sHtml = readDistHtml(`equipment/suit/${suitId}/index.html`);
  if (sHtml && !sHtml.includes('data-suit-dungeon-sources')) {
    semanticErrors.push(`equipment/suit/${suitId} missing dungeon group backlink section`);
  }
}
const e32001 = readDistHtml('enemies/32001/index.html');
if (e32001 && !e32001.includes('data-enemy-dungeon-group="20101"')) {
  semanticErrors.push('enemies/32001 missing dungeon appearance backlink to group 20101');
}
if (existsSync(path.join(outputDir, 'dungeons_wiki_data.json')) && existsSync(path.join(outputDir, 'items.json'))) {
  const rawDuns = JSON.parse(readFileSync(path.join(outputDir, 'dungeons_wiki_data.json'), 'utf-8'));
  const rawItems = JSON.parse(readFileSync(path.join(outputDir, 'items.json'), 'utf-8')).items || [];
  const grpNameById = new Map();
  for (const cat of rawDuns.Categories || []) {
    for (const g of cat.Groups || []) {
      grpNameById.set(g.GroupID, (g.GroupName?.zh || '').trim());
    }
  }
  for (const [sidStr, gid] of Object.entries(ITEM_SOURCE_TO_DUNGEON_GROUP)) {
    const sid = Number(sidStr);
    const gname = grpNameById.get(gid);
    if (!gname) {
      semanticErrors.push(`ITEM_SOURCE_TO_DUNGEON_GROUP[${sid}] points to missing group ${gid}`);
      continue;
    }
    const sampleItem = rawItems.find((it) => (it.sources || []).some((s) => s.id === sid));
    if (sampleItem) {
      const srcObj = sampleItem.sources.find((s) => s.id === sid);
      const zhSrc = srcObj?.names?.zh || '';
      if (!zhSrc.includes(`【${gname}】`)) {
        semanticErrors.push(`ITEM_SOURCE_TO_DUNGEON_GROUP[${sid}] mismatch: source=${zhSrc} vs group ${gid} (${gname})`);
      }
      const itemHtml = readDistHtml(`items/${sampleItem.id}/index.html`);
      if (itemHtml && !itemHtml.includes(`href="/dungeons/?group=${gid}"`)) {
        semanticErrors.push(`items/${sampleItem.id} missing verified link /dungeons/?group=${gid} for source #${sid}`);
      }
    }
  }
}

// 深渊 Formation 修复、波次链接与敌怪属性倍率回归
const d203021 = readDistHtml('dungeons/203021/index.html');
if (d201011 && (!d201011.includes('data-scale-id="204"') || !d201011.includes('70%'))) {
  semanticErrors.push('dungeons/201011 missing attribute scale #204 (ATK 70%) display');
}
if (d203021 && (!d203021.includes('data-scale-id="1006"') || !d203021.includes('160%'))) {
  semanticErrors.push('dungeons/203021 missing attribute scale #1006 (HP 160%) display');
}
if (d204012 && !d204012.includes('data-enemy-scale-default')) {
  semanticErrors.push('dungeons/204012 missing default 100% enemy scale fold');
}
const ab2000 = readDistHtml('abyss/2000/index.html');
if (ab2000) {
  if (!ab2000.includes('href="/enemies/37001/"')) {
    semanticErrors.push('abyss/2000 missing fixed Formation/ArcheType enemy link /enemies/37001/');
  }
  if (!ab2000.includes('data-scale-id="2058"') || !ab2000.includes('400%')) {
    semanticErrors.push('abyss/2000 missing attribute scale #2058 (MaxStun 400%) display');
  }
}
const ab3000 = readDistHtml('abyss/3000/index.html');
if (ab3000) {
  for (const eid of [30010, 30001, 72001]) {
    if (!ab3000.includes(`href="/enemies/${eid}/"`)) {
      semanticErrors.push(`abyss/3000 missing fixed Formation/ArcheType enemy link /enemies/${eid}/`);
    }
  }
  if (!ab3000.includes('data-scale-id="2081"') || !ab3000.includes('683.6%') || !ab3000.includes('data-scale-id="2082"') || !ab3000.includes('450.68%')) {
    semanticErrors.push('abyss/3000 missing attribute scale #2081/#2082 HP multipliers');
  }
}

// 敌人基础属性、固有属性与护甲语义门禁（剥离 JSON script 与标签属性检查可见正文）
{
  const stripForVisibleText = (html) =>
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');

  const sentinelLeakRe = /\b(?:999,999,999|999999999|99,999,999|99999999)\b/;
  const enemyAndBattleFiles = htmlFiles.filter((f) => {
    const rel = path.relative(distRoot, f).replace(/\\/g, '/');
    return (
      /^enemies\/\d+\/index\.html$/.test(rel) ||
      /^dungeons\/\d+\/index\.html$/.test(rel) ||
      /^abyss\/\d+\/index\.html$/.test(rel)
    );
  });
  let sentinelLeaks = 0;
  let resistColorLeaks = 0;
  for (const abs of enemyAndBattleFiles) {
    const rel = path.relative(distRoot, abs).replace(/\\/g, '/');
    const html = readFileSync(abs, 'utf-8');
    const visible = stripForVisibleText(html);
    if (sentinelLeakRe.test(visible)) {
      sentinelLeaks += 1;
      if (sentinelLeaks <= 5) {
        semanticErrors.push(`${rel} leaked raw sentinel extreme value (999999999 / 99999999) in visible text`);
      }
    }
    if (rel.startsWith('enemies/') && /class="resist-tile__val"[^>]*\bstyle="[^"]*color\s*:/i.test(html)) {
      resistColorLeaks += 1;
      if (resistColorLeaks <= 5) {
        semanticErrors.push(`${rel} .resist-tile__val must not carry inline element color style`);
      }
    }
  }

  // 深渊 100201 房间作用域精准校验：1 张合并卡 + NPC 30001/30002 均指 /enemies/30001/，禁止 /enemies/30002/
  const ab1000 = readDistHtml('abyss/1000/index.html');
  if (ab1000) {
    const room100201Match = /data-abyss-room-id="100201"[\s\S]*?(?=data-abyss-room-id="|<\/section>)/i.exec(ab1000);
    if (!room100201Match) {
      semanticErrors.push('abyss/1000 missing data-abyss-room-id="100201" slice');
    } else {
      const slice = room100201Match[0];
      const cards100201 = slice.match(/class="abyss-enemy"/g) || [];
      if (cards100201.length !== 1) {
        semanticErrors.push(`abyss/1000 room 100201 expected 1 merged enemy card, got ${cards100201.length}`);
      }
      if (!slice.includes('href="/enemies/30001/"') || !slice.includes('NPC #30001') || !slice.includes('NPC #30002')) {
        semanticErrors.push('abyss/1000 room 100201 missing merged NPC #30001/#30002 -> /enemies/30001/ links');
      }
      if (slice.includes('href="/enemies/30002/"')) {
        semanticErrors.push('abyss/1000 room 100201 must not route NPC 30002 to /enemies/30002/');
      }
    }
    const room100902Match = /data-abyss-room-id="100902"[\s\S]*?(?=data-abyss-room-id="|<\/section>)/i.exec(ab1000);
    if (!room100902Match || !room100902Match[0].includes('data-alert-kind="pull_immune"')) {
      semanticErrors.push('abyss/1000 room 100902 missing pull_immune badge for 80101');
    }
  }

  // 滑块编译产物属性与变体下拉抽检
  for (const eid of [31007, 42011]) {
    const html = readDistHtml(`enemies/${eid}/index.html`) || '';
    if (!html.includes('data-enemy-variant-select')) {
      semanticErrors.push(`enemies/${eid} missing variant dropdown data-enemy-variant-select`);
    }
    if (!html.includes('data-stat-mode="exact"') || !html.includes('max="120"') || !html.includes('value="80"')) {
      semanticErrors.push(`enemies/${eid} missing precision toggle / max="120" / default Lv.80 slider attributes`);
    }
    if (html.includes('MFA 配置基数') || html.includes('MFA Base')) {
      semanticErrors.push(`enemies/${eid} leaked internal "MFA" abbreviation in player-facing copy`);
    }
    for (const hook of [
      'data-enemy-exec-hero-badge',
      'data-enemy-exec-row',
      'data-enemy-resist-missing',
      'data-enemy-inherent-missing',
    ]) {
      if (!html.includes(hook)) {
        semanticErrors.push(`enemies/${eid} missing variant toggle DOM hook ${hook}`);
      }
    }
  }

  // 固有属性与护甲特例抽检：33001 / 36002 / 70101 / 42999 + 历练 202021
  const e33001Html = readDistHtml('enemies/33001/index.html') || '';
  if (e33001Html) {
    for (const needle of ['0%', '25%', '极长', '0.14%/s', '— / —', 'Armor #1001']) {
      if (!e33001Html.includes(needle)) {
        semanticErrors.push(`enemies/33001 missing expected inherent/armor content "${needle}"`);
      }
    }
    if (e33001Html.includes('处决开关关闭')) {
      semanticErrors.push('enemies/33001 prototype page must not show 处决开关关闭');
    }
  }
  const e36002Html = readDistHtml('enemies/36002/index.html') || '';
  if (e36002Html && !e36002Html.includes('2.27%/s')) {
    semanticErrors.push('enemies/36002 missing 2.27%/s stun decay rate');
  }
  const e70101Html = readDistHtml('enemies/70101/index.html') || '';
  if (e70101Html && (!e70101Html.includes('免疫默认聚怪牵引') || !e70101Html.includes('极高'))) {
    semanticErrors.push('enemies/70101 missing pull-immune badge or extreme tenacity label');
  }
  const d202021Html = readDistHtml('dungeons/202021/index.html') || '';
  if (d202021Html && !d202021Html.includes('data-alert-kind="pull_immune"')) {
    semanticErrors.push('dungeons/202021 missing pull_immune badge for 70101');
  }
  const e42999Html = readDistHtml('enemies/42999/index.html') || '';
  if (e42999Html && !e42999Html.includes('#501')) {
    semanticErrors.push('enemies/42999 missing explicit MIA #501 missing notice');
  }

  // 基于 enemies.json 公开数据态（不依赖已移除的 _meta.mfa_audit）校验 3000101 恢复与 42999 缺失提示
  if (existsSync(path.join(outputDir, 'enemies.json'))) {
    const enData = JSON.parse(readFileSync(path.join(outputDir, 'enemies.json'), 'utf-8'));
    const enMeta = enData._meta || {};
    if ('mfa_audit' in enMeta || 'mia_armor_audit' in enMeta) {
      semanticErrors.push('WikiOutput/enemies.json _meta must not expose mfa_audit or mia_armor_audit');
    }
    const enById = new Map((enData.enemies || []).map((e) => [e.id, e]));
    if (enById.get(3000101)?.has_base_stats) {
      const e3000101Html = readDistHtml('enemies/3000101/index.html') || '';
      if (!e3000101Html.includes('data-stat-mode="exact"') || !e3000101Html.includes('max="120"')) {
        semanticErrors.push('enemies/3000101 expected restored base stats slider');
      }
    }
    if (enById.get(42999) && !enById.get(42999).has_base_stats) {
      if (e42999Html && !e42999Html.includes('#9999004')) {
        semanticErrors.push('enemies/42999 expected missing FightAttributeID #9999004 notice');
      }
    }
  }

  // 全站构建产物（HTML 正文/属性/内联 JSON、JS 包、i18n/data JSON）内部表名与 SHA-256 防泄露扫描
  const distLeakPatterns = [
    ['table_path', /[cps]\/\w+table\.json/i],
    ['data_dir', /Data\/(?:TableData|LogicRes)\//i],
    [
      'internal_table_name',
      /(?:MonsterFightAttributeTable|monsterfightattributetable|monsterattributescaletable|battlefieldsystemtable|abyssroomtable|monsterinherentattributetable|armorattributetable)/i,
    ],
    ['mfa_sha256', /8FC51B84D27BD0E565C21504CFA01E9157C901F34A706481C8709876D0AB3601/i],
  ];
  let leakCount = 0;
  for (const abs of allFiles) {
    const rel = path.relative(distRoot, abs).replace(/\\/g, '/');
    const shouldScan =
      rel.endsWith('.html') ||
      rel.endsWith('.js') ||
      ((rel.startsWith('i18n/') || rel.startsWith('data/')) && rel.endsWith('.json'));
    if (!shouldScan) continue;
    const raw = readFileSync(abs, 'utf-8');
    for (const [kind, re] of distLeakPatterns) {
      const m = re.exec(raw);
      if (m) {
        leakCount += 1;
        if (leakCount <= 15) {
          semanticErrors.push(`dist anti-leak (${kind}): ${rel} matched "${m[0]}"`);
        }
      }
    }
  }
}

const i72205015 = readDistHtml('items/72205015/index.html');
if (i72205015) {
  if (!i72205015.includes('效果数值待核实')) {
    semanticErrors.push('items/72205015 missing unverified effect notice');
  }
  if (!i72205015.includes('content="noindex, follow"')) {
    semanticErrors.push('items/72205015 missing noindex meta tag (legacy CBT epiphany)');
  }
  if (!/href="\/equipment\/main\/001\/"/.test(i72205015)) {
    semanticErrors.push('items/72205015 missing jump link to active release /equipment/main/001/');
  }
  if (/\{\d+\}/.test(i72205015) || /0\.8%秒/.test(i72205015)) {
    semanticErrors.push('items/72205015 leaks raw placeholder or abnormal %秒 unit');
  }
}
if (exactDistFiles.has('equipment/main/72205015/index.html')) {
  semanticErrors.push('retired legacy CBT route equipment/main/72205015/index.html should not be built');
}

const c1501 = readDistHtml('characters/1501/index.html');
if (c1501) {
  if (!c1501.includes('厄什栗')) {
    semanticErrors.push('characters/1501 missing unmasked name 厄什栗');
  }
  if (existsSync(path.join(outputDir, 'characters.json'))) {
    const charMeta = JSON.parse(readFileSync(path.join(outputDir, 'characters.json'), 'utf-8'))._meta;
    if (charMeta?.generated_at && !c1501.includes(charMeta.generated_at)) {
      semanticErrors.push(`characters/1501 footer missing module timestamp ${charMeta.generated_at}`);
    }
  }
}

const guideRoutes = [
  'guides/mechanics/combat-guide/index.html',
  ...Array.from({ length: 8 }, (_, idx) => `guides/mechanics/combat-guide/part-0${idx + 1}/index.html`),
];
for (const rel of guideRoutes) {
  const html = readDistHtml(rel);
  if (!html) continue;
  if (!html.includes('data-guide-edition="zh"') || !html.includes('data-guide-edition="en"')) {
    semanticErrors.push(`${rel} missing dual-edition zh/en blocks`);
  }
  if (html.includes('katex-error')) {
    semanticErrors.push(`${rel} contains katex-error markup`);
  }
  const proseMatch = /<(?:article|section)\b[^>]*class="[^"]*guide-prose[^"]*"[^>]*>([\s\S]*?)<\/(?:article|section)>/.exec(html);
  if (proseMatch) {
    const proseText = proseMatch[1]
      .replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, ' ')
      .replace(/<[^>]+>/g, '');
    if (proseText.includes('**')) {
      semanticErrors.push(`${rel} leaked unparsed markdown ** emphasis markers`);
    }
  }
}

const gPart2 = readDistHtml('guides/mechanics/combat-guide/part-02/index.html');
if (gPart2) {
  if (!gPart2.includes('class="katex-display"')) {
    semanticErrors.push('guides part-02 missing SSR KaTeX display formulas');
  }
  if (!gPart2.includes('guide-callout--collapsible')) {
    semanticErrors.push('guides part-02 missing collapsible Deep Dive callouts');
  }
  if (!gPart2.includes('guide-callout--diff')) {
    semanticErrors.push('guides part-02 missing Pitfall Note callouts');
  }
  if (!gPart2.includes('<br>')) {
    semanticErrors.push('guides part-02 missing <br> line break inside Table 2.2');
  }
}

// Guard all character detail pages against leaking corrupted attack rates / buildup values
const attackCellPattern = /<td\b[^>]*\bdata-(?:rate|buildup)\b[^>]*>([^<]*)<\/td>/g;
for (const file of htmlFiles) {
  const rel = path.relative(distRoot, file).replace(/\\/g, '/');
  if (!/^characters\/\d+\/index\.html$/.test(rel)) continue;
  const html = readFileSync(file, 'utf-8');
  attackCellPattern.lastIndex = 0;
  let m;
  while ((m = attackCellPattern.exec(html))) {
    const text = m[1].trim();
    if (text === '—') continue;
    if (/(?:^-|e[+-]\d|undefined|NaN)/i.test(text)) {
      semanticErrors.push(`${rel} leaked anomalous attack cell value: ${text}`);
      break;
    }
  }
}

// Commissions unhidden + story dialogue semantic regressions
const homeHtml = readDistHtml('index.html');
if (homeHtml) {
  if (!homeHtml.includes('href="/commissions/"')) {
    semanticErrors.push('index.html missing unhidden /commissions/ link');
  }
  if (homeHtml.includes('homeSpoilerNotice')) {
    semanticErrors.push('index.html still renders retired homeSpoilerNotice badge');
  }
}

for (const [label, rel, expectedBucket] of [
  ['commissions/11031', 'commissions/11031/index.html', 't1_s14'],
  ['commissions/70127', 'commissions/70127/index.html', 't7_s0'],
  ['commissions/111001', 'commissions/111001/index.html', 't8_s0'],
]) {
  const html = readDistHtml(rel);
  if (!html) continue;
  if (!html.includes(`data-dlg-bucket="${expectedBucket}"`)) {
    semanticErrors.push(`${label} missing expected data-dlg-bucket="${expectedBucket}"`);
  }
  if (!ASSET_MANIFEST.dialogues?.[expectedBucket]) {
    semanticErrors.push(`${label} bucket ${expectedBucket} missing from ASSET_MANIFEST.dialogues`);
  }
  if (!html.includes('data-dlg-t=')) {
    semanticErrors.push(`${label} missing SSR dialogue line markup (data-dlg-t)`);
  }
  if (/\{(?:PlayerName|SecondPlayerName|PlayerGender|SecondPlayerGender)\}|<TextMask\b/i.test(html)) {
    semanticErrors.push(`${label} leaked raw player/gender/TextMask placeholder`);
  }
}

const cm111001 = readDistHtml('commissions/111001/index.html');
if (cm111001) {
  if (!cm111001.includes('dlg-pill--timed')) {
    semanticErrors.push('commissions/111001 missing timed choice badge (Widget 27)');
  }
  if (!cm111001.includes('dlg-cycle-back')) {
    semanticErrors.push('commissions/111001 missing cycle-back badge');
  }
}

const cm11035 = readDistHtml('commissions/11035/index.html');
if (cm11035) {
  if (!cm11035.includes('href="/commissions/11028/"')) {
    semanticErrors.push('commissions/11035 missing linked story commission link to /commissions/11028/');
  }
  if (!cm11035.includes('content="noindex, follow"')) {
    semanticErrors.push('commissions/11035 archived wrapper missing noindex meta tag');
  }
}

const cm910006 = readDistHtml('commissions/910006/index.html');
if (cm910006 && !cm910006.includes('content="noindex, follow"')) {
  semanticErrors.push('commissions/910006 archived dev test task missing noindex meta tag');
}

const cm11002 = readDistHtml('commissions/11002/index.html');
if (cm11002 && (!cm11002.includes('href="/commissions/11001/"') || !cm11002.includes('href="/commissions/91001/"'))) {
  semanticErrors.push('commissions/11002 missing quest chain / related stage links');
}

const cm31100Unlock = readDistHtml('commissions/31100/index.html');
if (cm31100Unlock && !cm31100Unlock.includes('声望等级上限')) {
  semanticErrors.push('commissions/31100 missing unlock feature label (声望等级上限)');
}

const cmListHtml = readDistHtml('commissions/index.html');
if (cmListHtml) {
  const cinderellaGroupMatches = cmListHtml.match(/class="cm-group"[^>]*data-set="ch1_cinderella"/g) ?? [];
  if (cinderellaGroupMatches.length !== 1) {
    semanticErrors.push(
      `commissions/index.html expected exactly 1 ch1_cinderella group, found ${cinderellaGroupMatches.length}`,
    );
  }
  const cinderellaOptMatches = cmListHtml.match(/<option value="ch1_cinderella"/g) ?? [];
  if (cinderellaOptMatches.length !== 1) {
    semanticErrors.push(
      `commissions/index.html expected exactly 1 ch1_cinderella dropdown option, found ${cinderellaOptMatches.length}`,
    );
  }
  const groupTitles = [...cmListHtml.matchAll(/<h3 class="cm-group-title"[^>]*>([\s\S]*?)<\/h3>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').trim(),
  );
  const cinderellaHeadingCount = groupTitles.filter((t) => t.includes('焚尽灰姑娘')).length;
  if (cinderellaHeadingCount !== 1) {
    semanticErrors.push(
      `commissions/index.html expected exactly 1 '焚尽灰姑娘' group heading, found ${cinderellaHeadingCount}`,
    );
  }
  for (const archivedId of [910006, 99990, 10002, 11035, 70114, 1010301]) {
    if (cmListHtml.includes(`href="/commissions/${archivedId}/"`)) {
      semanticErrors.push(`commissions/index.html leaked archived commission #${archivedId}`);
    }
  }
  if (cmListHtml.includes('任务副标题/占位') || cmListHtml.includes('>None<')) {
    semanticErrors.push('commissions/index.html leaked dirty placeholder or literal None subhead');
  }
  const orderIds = [10001, 11001, 11003, 11010, 11020, 11028, 11031];
  const orderPos = orderIds.map((id) => cmListHtml.indexOf(`href="/commissions/${id}/"`));
  for (let i = 0; i < orderPos.length; i++) {
    if (orderPos[i] < 0) {
      semanticErrors.push(`commissions/index.html missing main story link #${orderIds[i]}`);
    } else if (i > 0 && orderPos[i] <= orderPos[i - 1]) {
      semanticErrors.push(
        `commissions/index.html main story out of order: #${orderIds[i - 1]} (${orderPos[i - 1]}) vs #${orderIds[i]} (${orderPos[i]})`,
      );
    }
  }
}

// External links (Wiki Hub + GitHub repo) & Hilbert Hotel character matrix / detail regressions
for (const [label, html] of [
  ['index.html', homeHtml],
  ['characters/1501', c1501],
]) {
  if (!html) continue;
  if (!html.includes('https://wiki.csxylic.com')) {
    semanticErrors.push(`${label} missing Wiki Hub external link (https://wiki.csxylic.com)`);
  }
  if (!html.includes('https://github.com/mc-ctrl/SilverPalaceWiki')) {
    semanticErrors.push(`${label} missing GitHub repo external link (https://github.com/mc-ctrl/SilverPalaceWiki)`);
  }
}

const hotelCharsHtml = readDistHtml('hotel/characters/index.html');
if (hotelCharsHtml) {
  const cardCount = (hotelCharsHtml.match(/class="card hilbert-matrix-card"/g) || []).length;
  if (cardCount !== 21) {
    semanticErrors.push(`hotel/characters/index.html expected 21 character cards, got ${cardCount}`);
  }
  if (!hotelCharsHtml.includes('TEAM #19')) {
    semanticErrors.push('hotel/characters/index.html missing 19th recommended team card');
  }
  if (/\|plural\(|\{0\}/.test(hotelCharsHtml)) {
    semanticErrors.push('hotel/characters/index.html leaked raw plural/placeholder syntax');
  }
}

const c1507 = readDistHtml('characters/1507/index.html');
if (c1507) {
  if (!c1507.includes('id="char-hilbert"') || !c1507.includes('hilbert-callout--diff')) {
    semanticErrors.push('characters/1507 missing Hilbert section or Morgane main Ultimate difference callout');
  }
}

const internalLeakRe = /\b(?:SPSkill|DamageInfo|BattlefieldAffix|BF\s*10\d{2}|SkillGrowthTable|IntroValues|Cond=1|State2|DamageID|SkillID|DataTable|BuffTable|AbilityTask|MuninGravityField|ArgosRogue|Susan_Ult_Rogue|Morgane_Ultimate_Tree_Rogue|Cynthia_MoonFlyer_Rouge|AshleyCarriage|Grimm_ATK5_01)\b|@1\b|@3\b|@6\b|14\[0\]|成长表|成長表|成長テーブル|성장표|Config Audit|配置注记|設定註記/;
if (hotelCharsHtml && internalLeakRe.test(hotelCharsHtml)) {
  const m = hotelCharsHtml.match(internalLeakRe);
  semanticErrors.push(`hotel/characters/index.html leaked internal identifier: ${m?.[0]}`);
}

// Guard ALL 12-language UI dictionaries (/i18n/*.json) against internal table/asset identifiers
for (const [lang, url] of Object.entries(ASSET_MANIFEST.i18n)) {
  const full = path.join(distRoot, url.replace(/^\//, ''));
  if (!existsSync(full)) continue;
  const raw = readFileSync(full, 'utf-8');
  if (internalLeakRe.test(raw)) {
    const m = raw.match(internalLeakRe);
    semanticErrors.push(`i18n (${lang}) leaked internal identifier: ${m?.[0]}`);
  }
}

// Guard ALL 21 character pages' #char-hilbert sections AND page-i18n (all 12 languages)
for (const file of htmlFiles) {
  const rel = path.relative(distRoot, file).replace(/\\/g, '/');
  if (!/^characters\/\d+\/index\.html$/.test(rel)) continue;
  const html = readFileSync(file, 'utf-8');
  const secMatch = /<section id="char-hilbert"[\s\S]*?<\/section>/.exec(html);
  const hilbertHtml = secMatch ? secMatch[0] : '';
  if (!hilbertHtml) {
    semanticErrors.push(`${rel} missing #char-hilbert section`);
    continue;
  }
  if (!html.includes('id="char-reactor"')) {
    semanticErrors.push(`${rel} missing #char-reactor section`);
  }
  if (/\|plural\(|\{\d+\}/.test(hilbertHtml)) {
    semanticErrors.push(`${rel} leaked raw plural/placeholder syntax in #char-hilbert`);
  }
  if (internalLeakRe.test(hilbertHtml)) {
    const m = hilbertHtml.match(internalLeakRe);
    semanticErrors.push(`${rel} leaked internal identifier in #char-hilbert: ${m?.[0]}`);
  }
  const i18nMatch = pageI18nScriptPattern.exec(html);
  if (i18nMatch && internalLeakRe.test(i18nMatch[1])) {
    const m = i18nMatch[1].match(internalLeakRe);
    semanticErrors.push(`${rel} leaked internal identifier in page-i18n: ${m?.[0]}`);
  }
}

for (const [label, rel] of [
  ['characters/1504', 'characters/1504/index.html'],
  ['characters/1016', 'characters/1016/index.html'],
  ['characters/1507', 'characters/1507/index.html'],
  ['characters/1004', 'characters/1004/index.html'],
  ['characters/1011', 'characters/1011/index.html'],
  ['characters/1003', 'characters/1003/index.html'],
]) {
  const html = readDistHtml(rel);
  if (!html) continue;
  const secMatch = /<section id="char-hilbert"[\s\S]*?<\/section>/.exec(html);
  const hilbertHtml = secMatch ? secMatch[0] : '';
  if ((label === 'characters/1504' || label === 'characters/1016') && (!hilbertHtml.includes('144%') || !hilbertHtml.includes('hilbert-audit-drawer'))) {
    semanticErrors.push(`${label} missing verified 144% Hilbert bonus or collapsible audit notes`);
  }
  if (!hilbertHtml.includes('id="hilbert-assist-slider"') || !hilbertHtml.includes('skill-matrix-drawer skill-attacks')) {
    semanticErrors.push(`${label} missing aligned level slider or SkillAttacks hidden-stats drawer in #char-hilbert`);
  }
}

// Auto-sample published routes across all modules
for (const sampleRoute of [
  'index.html',
  'characters/1501/index.html',
  'acquaintances/index.html',
  'acquaintances/1501/index.html',
  'motives/12051001/index.html',
  'equipment/sub/011/index.html',
  'equipment/main/001/index.html',
  'reactor/index.html',
  'reactor/21501025/index.html',
  'items/1/index.html',
  'enemies/index.html',
  'dungeons/201011/index.html',
  'abyss/index.html',
  'hotel/index.html',
  'hotel/tiers/index.html',
  'hotel/events/index.html',
  'hotel/events/108/index.html',
  'hotel/events/209/index.html',
  'hotel/rewards/index.html',
  'hotel/relics/index.html',
  'hotel/gems/index.html',
  'hotel/characters/index.html',
  'achievements/index.html',
  'commissions/index.html',
  'commissions/11031/index.html',
  'commissions/70127/index.html',
  'commissions/11035/index.html',
  'commissions/111001/index.html',
  'memory-vault/index.html',
  'memory-vault/books/index.html',
  'memory-vault/books/21700007/index.html',
  'memory-vault/gossip/index.html',
  'memory-vault/observations/index.html',
  'sparrow-mail/index.html',
  'sparrow-mail/31150024/index.html',
  'city-affairs/index.html',
  'city-affairs/exchange/index.html',
  'city-affairs/salons/index.html',
  'city-affairs/scarlet-gambit/index.html',
  'city-affairs/coffeehouse/index.html',
  'city-affairs/coffeehouse/33671005/index.html',
  'city-affairs/coffeehouse/40000001/index.html',
  'city-affairs/equestrian/index.html',
  'city-affairs/equestrian/7/index.html',
  'city-affairs/equestrian/2/index.html',
  'city-affairs/scarlet-gambit/stages/101/index.html',
  'city-affairs/scarlet-gambit/stages/108/index.html',
  'city-affairs/perilous/index.html',
  'guides/index.html',
  'guides/mechanics/index.html',
  'guides/mechanics/combat-guide/index.html',
  'guides/mechanics/combat-guide/part-01/index.html',
  'guides/mechanics/combat-guide/part-02/index.html',
  'guides/mechanics/combat-guide/part-08/index.html',
]) {
  if (!exactDistFiles.has(sampleRoute)) {
    semanticErrors.push(`missing published sample route: /${sampleRoute}`);
  }
}

// 3k. City Affairs consistency, 37 stage detail pages & cross-module backlink checks
{
  const rawBalatroTagRe = /(?:<|&lt;)(?:Snow|Flower|Moon|Wind|H_Red_30_A|H_Blue_30_A|H_Yellow_30_A|TarotColor|EnhancementColor|PlanetColor|Colorful|Lucky|Eternal|hyperlink)\b/i;
  const caDoc = JSON.parse(readFileSync(path.join(outputDir, 'city_affairs.json'), 'utf-8'));
  const caDetailRoutes = [
    ...(caDoc.pursuits?.coffeehouse?.stages ?? []).map((s) => `city-affairs/coffeehouse/${s.id}/index.html`),
    ...(caDoc.pursuits?.equestrian?.tracks ?? []).map((t) => `city-affairs/equestrian/${t.id}/index.html`),
    ...(caDoc.pursuits?.scarlet_gambit?.decks ?? []).flatMap((d) =>
      (d.levels ?? []).map((lv) => `city-affairs/scarlet-gambit/stages/${lv.id}/index.html`),
    ),
  ];
  if (caDetailRoutes.length !== 37) {
    semanticErrors.push(`City Affairs detail route count ${caDetailRoutes.length} != expected 37`);
  }
  for (const r of caDetailRoutes) {
    if (!exactDistFiles.has(r)) {
      semanticErrors.push(`missing City Affairs detail route: /${r}`);
    }
  }
  for (const caRoute of [
    'city-affairs/index.html',
    'city-affairs/exchange/index.html',
    'city-affairs/salons/index.html',
    'city-affairs/scarlet-gambit/index.html',
    'city-affairs/coffeehouse/index.html',
    'city-affairs/equestrian/index.html',
    'city-affairs/perilous/index.html',
    ...caDetailRoutes,
  ]) {
    const html = readDistHtml(caRoute);
    if (!html) continue;
    if (rawBalatroTagRe.test(html)) {
      const m = html.match(rawBalatroTagRe);
      semanticErrors.push(`${caRoute} leaked unparsed rich-text tag: ${m?.[0]}`);
    }
  }
  // Check Balatro lazy JSONs across all 12 locales for unparsed tags
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.data.cityAffairsBalatro ?? {})) {
    const full = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(full)) continue;
    const raw = readFileSync(full, 'utf-8');
    if (rawBalatroTagRe.test(raw)) {
      const m = raw.match(rawBalatroTagRe);
      semanticErrors.push(`cityAffairsBalatro (${lang}) leaked unparsed rich-text tag: ${m?.[0]}`);
    }
  }
  // Check Perilous 12-locale lazy barrage JSONs
  const perilousManifest = ASSET_MANIFEST.data.cityAffairsPerilous ?? {};
  if (Object.keys(perilousManifest).length !== 12) {
    semanticErrors.push(`cityAffairsPerilous locale count ${Object.keys(perilousManifest).length} != expected 12`);
  }
  for (const [lang, url] of Object.entries(perilousManifest)) {
    const full = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(full)) {
      semanticErrors.push(`missing cityAffairsPerilous JSON (${lang}): ${url}`);
      continue;
    }
    const parsed = JSON.parse(readFileSync(full, 'utf-8'));
    const list = parsed.barrages ?? [];
    const redCnt = list.filter((b) => b.isRed).length;
    if (list.length !== 157 || redCnt !== 40) {
      semanticErrors.push(`cityAffairsPerilous (${lang}) expected 157 barrages (40 red), got ${list.length} (${redCnt} red)`);
    }
  }
  // Semantic regression checks on the 3 fixed bugs & key detail pages
  const eqListHtml = readDistHtml('city-affairs/equestrian/index.html') || '';
  const eqTrack6Html = readDistHtml('city-affairs/equestrian/6/index.html') || '';
  for (const [rel, h] of [
    ['city-affairs/equestrian/index.html', eqListHtml],
    ['city-affairs/equestrian/6/index.html', eqTrack6Html],
  ]) {
    if (!h.includes('达成1st奖励')) {
      semanticErrors.push(`${rel} missing official 1st Place reward label "达成1st奖励"`);
    }
    if (/>简单<\/th>|>普通<\/th>|>困难<\/th>/.test(h)) {
      semanticErrors.push(`${rel} still contains stale difficulty labels (简单/普通/困难)`);
    }
  }
  const coffee400Html = readDistHtml('city-affairs/coffeehouse/40000001/index.html') || '';
  if (!coffee400Html.includes('25,000') || !coffee400Html.includes('ca-coffee-score-slider')) {
    semanticErrors.push('city-affairs/coffeehouse/40000001/index.html missing 50-tier cap (25,000) or slider');
  }
  const sg108Html = readDistHtml('city-affairs/scarlet-gambit/stages/108/index.html') || '';
  if (!sg108Html.includes('30%') || !sg108Html.includes('460,000')) {
    semanticErrors.push('city-affairs/scarlet-gambit/stages/108/index.html missing 30% Fate or 460,000 peak goal');
  }
  const sg101Html = readDistHtml('city-affairs/scarlet-gambit/stages/101/index.html') || '';
  if (!sg101Html.includes('#tarot-8') || !sg101Html.includes('Preset 101')) {
    semanticErrors.push('city-affairs/scarlet-gambit/stages/101/index.html missing Lv 101 first-run shop or preset deck');
  }
  const perilousHtml = readDistHtml('city-affairs/perilous/index.html') || '';
  if (!perilousHtml.includes('临河区') || !perilousHtml.includes('ca-perilous-barrages')) {
    semanticErrors.push('city-affairs/perilous/index.html missing authoritative district "临河区" or barrages lexicon');
  }
  // Check 12-locale search index parity for city-affairs
  let caSearchExpected = null;
  for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
    const full = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(full)) continue;
    const parsed = JSON.parse(readFileSync(full, 'utf-8'));
    const modIdx = (parsed.m || []).indexOf('city-affairs');
    if (modIdx < 0) {
      semanticErrors.push(`search index (${lang}) missing city-affairs module`);
      continue;
    }
    const cnt = (parsed.r || []).filter((r) => r[0] === modIdx).length;
    if (caSearchExpected === null) caSearchExpected = cnt;
    else if (cnt !== caSearchExpected) {
      semanticErrors.push(`search index (${lang}) city-affairs count ${cnt} != zh count ${caSearchExpected}`);
    }
  }
  if (caSearchExpected !== 163) {
    semanticErrors.push(`search index city-affairs count ${caSearchExpected} != expected 163`);
  }
  // Spot-check all 7 bidirectional cross-links & new stage/equestrian links in built HTML
  const backlinkChecks = [
    ['items/21100008/index.html', '/city-affairs/'],
    ['items/12053002/index.html', '/city-affairs/exchange/#tab-materials'],
    ['items/32000002/index.html', '/city-affairs/scarlet-gambit/#joker-'],
    ['characters/1504/index.html', 'id="char-city-affairs"'],
    ['characters/1504/index.html', '/city-affairs/scarlet-gambit/stages/108/'],
    ['characters/1507/index.html', 'id="char-city-affairs"'],
    ['characters/1507/index.html', '/city-affairs/equestrian/'],
    ['characters/1502/index.html', '/city-affairs/equestrian/2/'],
    ['characters/1001/index.html', '/city-affairs/equestrian/9/'],
    ['acquaintances/index.html', '/city-affairs/exchange/#tab-gifts'],
    ['acquaintances/index.html', '/city-affairs/salons/'],
    ['motives/12053002/index.html', '/city-affairs/exchange/#tab-materials'],
    ['sparrow-mail/31150015/index.html', '/city-affairs/coffeehouse/'],
    ['sparrow-mail/31150016/index.html', '/city-affairs/scarlet-gambit/'],
    ['enemies/36001/index.html', '/city-affairs/perilous/#target-werewolf'],
    ['achievements/30401/index.html', '/city-affairs/scarlet-gambit/'],
    ['achievements/20105/index.html', '/city-affairs/equestrian/'],
  ];
  for (const [rel, needle] of backlinkChecks) {
    const html = readDistHtml(rel);
    if (!html || !html.includes(needle)) {
      semanticErrors.push(`City Affairs backlink missing in ${rel}: expected "${needle}"`);
    }
  }
}

// 3p) Changelog module integrity, desanitization & 12-locale search parity checks
{
  const clJsonPath = fileURLToPath(new URL('../src/data/changelog.json', import.meta.url));
  const clHtml = readDistHtml('changelog/index.html');
  const homeHtml = readDistHtml('index.html');
  if (!existsSync(clJsonPath)) {
    semanticErrors.push('missing src/data/changelog.json');
  } else {
    const clDoc = JSON.parse(readFileSync(clJsonPath, 'utf-8'));
    const versions = Array.isArray(clDoc.versions) ? clDoc.versions : [];
    const entries = Array.isArray(clDoc.entries) ? clDoc.entries : [];
    const ignored = Array.isArray(clDoc.ignoredCommits) ? clDoc.ignoredCommits : [];
    const validVersions = new Set(versions.map((v) => v.version));
    const validTypes = new Set(['feature', 'data', 'refactor', 'fix']);
    const seenEntryIds = new Set();
    const seenCommits = new Set();

    if (versions.length < 1 || entries.length < 1) {
      semanticErrors.push(`changelog.json must contain non-empty versions (${versions.length}) and entries (${entries.length})`);
    }
    for (const ig of ignored) {
      if (ig.hash) seenCommits.add(String(ig.hash).toLowerCase());
    }

    for (const entry of entries) {
      if (!entry.id || seenEntryIds.has(entry.id)) {
        semanticErrors.push(`changelog.json duplicate or empty entry id: "${entry.id}"`);
      }
      seenEntryIds.add(entry.id);
      if (entry.draft === true) {
        semanticErrors.push(`changelog.json entry "${entry.id}" still marked draft: true`);
      }
      if (!validVersions.has(entry.gameVersion)) {
        semanticErrors.push(`changelog.json entry "${entry.id}" references unknown gameVersion "${entry.gameVersion}"`);
      }
      if (!validTypes.has(entry.type)) {
        semanticErrors.push(`changelog.json entry "${entry.id}" has invalid type "${entry.type}"`);
      }
      if (!entry.title?.zh?.trim() || !entry.title?.en?.trim() || /\[TODO:/i.test(entry.title.en)) {
        semanticErrors.push(`changelog.json entry "${entry.id}" missing polished zh/en title`);
      }
      if (!entry.summary?.zh?.trim() || !entry.summary?.en?.trim() || /\[TODO:/i.test(entry.summary.en)) {
        semanticErrors.push(`changelog.json entry "${entry.id}" missing polished zh/en summary`);
      }
      for (const hl of entry.highlights ?? []) {
        if (!hl?.zh?.trim() || !hl?.en?.trim() || /\[TODO:/i.test(hl.en)) {
          semanticErrors.push(`changelog.json entry "${entry.id}" has unpolished highlight`);
        }
      }
      for (const c of entry.commits ?? []) {
        const low = String(c.hash || '').toLowerCase();
        if (!low || seenCommits.has(low)) {
          semanticErrors.push(`changelog.json duplicate/conflicting commit hash "${c.hash}" in "${entry.id}"`);
        }
        seenCommits.add(low);
      }
    }

    // Strict desanitization check across changelog.json & rendered HTML (no internal tables/scripts)
    const clLeakRe =
      /\b(?:(?:C|P|S|DT)_[A-Z][A-Za-z0-9_]+|AffixBlackboard|StoreJump|MaxWorldLevel|SplineDataTable|ReplyTemp|MonsterFightAttribute[A-Za-z]*|Lev_DamageScales|BloodDamageElement|Pyscripts|TheoryCrafting|WikiOutput|test_pipeline\.py|TextMask)\b/;
    const rawClJson = readFileSync(clJsonPath, 'utf-8');
    const jsonLeak = rawClJson.match(clLeakRe);
    if (jsonLeak) {
      semanticErrors.push(`src/data/changelog.json leaked internal identifier: "${jsonLeak[0]}"`);
    }

    if (!clHtml) {
      semanticErrors.push('missing dist/changelog/index.html');
    } else {
      const visibleCl = clHtml.replace(/<script[\s\S]*?<\/script>/gi, '');
      const htmlLeak = visibleCl.match(clLeakRe);
      if (htmlLeak) {
        semanticErrors.push(`changelog/index.html leaked internal identifier: "${htmlLeak[0]}"`);
      }
      if (!clHtml.includes('id="top"')) {
        semanticErrors.push('changelog/index.html missing id="top" hub anchor');
      }
      for (const ver of versions) {
        if (!clHtml.includes(`id="${ver.anchor}"`)) {
          semanticErrors.push(`changelog/index.html missing version anchor id="${ver.anchor}"`);
        }
      }
      for (const entry of entries) {
        if (!clHtml.includes(`id="entry-${entry.id}"`)) {
          semanticErrors.push(`changelog/index.html missing entry anchor id="entry-${entry.id}"`);
        }
      }
    }

    if (!homeHtml || !homeHtml.includes('href="/changelog/"') || !homeHtml.includes('home-changelog-panel')) {
      semanticErrors.push('index.html missing /changelog/ ledger link or home-changelog-panel section');
    }

    // Check 12-locale search index parity for changelog (hub + versions)
    const expectedClSearch = 1 + versions.length;
    for (const [lang, url] of Object.entries(ASSET_MANIFEST.search)) {
      const full = path.join(distRoot, url.replace(/^\//, ''));
      if (!existsSync(full)) continue;
      const parsed = JSON.parse(readFileSync(full, 'utf-8'));
      const modIdx = (parsed.m || []).indexOf('changelog');
      if (modIdx < 0) {
        semanticErrors.push(`search index (${lang}) missing changelog module`);
        continue;
      }
      const cnt = (parsed.r || []).filter((r) => r[0] === modIdx).length;
      if (cnt !== expectedClSearch) {
        semanticErrors.push(`search index (${lang}) changelog count ${cnt} != expected ${expectedClSearch}`);
      }
    }
  }
}

// 3q) Characters & Motives optimization semantic regression gates (Phase 6 Batch 4)
{
  const extractPageI18n = (html) => {
    const m = html?.match(/<script[^>]+id="page-i18n"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    try {
      return JSON.parse(m[1]);
    } catch {
      return null;
    }
  };

  // 1) motivesSearch manifest completeness (12 langs × 72 motives)
  const msMap = ASSET_MANIFEST.data.motivesSearch || {};
  const msLangs = Object.keys(msMap);
  if (msLangs.length !== 12) {
    semanticErrors.push(`ASSET_MANIFEST.data.motivesSearch expected 12 locales, got ${msLangs.length}`);
  }
  for (const [lang, url] of Object.entries(msMap)) {
    const full = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(full)) {
      semanticErrors.push(`motivesSearch (${lang}) missing file ${url}`);
      continue;
    }
    const parsed = JSON.parse(readFileSync(full, 'utf-8'));
    const rows = parsed?.rows;
    const count = Array.isArray(rows) ? rows.length : rows && typeof rows === 'object' ? Object.keys(rows).length : 0;
    if (count !== 72) {
      semanticErrors.push(`motivesSearch (${lang}) expected 72 entries, got ${count}`);
    }
  }

  // 2) Munin (1001) & Hugin (1002): boundary tierValues, skill slider Lv.10 default, gender de/fr, guide badge, 11801001 link
  const c1001Html = readDistHtml('characters/1001/index.html') || '';
  if (!c1001Html) {
    semanticErrors.push('missing dist/characters/1001/index.html');
  } else {
    if (!c1001Html.includes('"tierValues"') || !c1001Html.includes('data-stat-mode="exact"')) {
      semanticErrors.push('characters/1001/index.html missing boundary tierValues payload or precision toggle');
    }
    if (!/<input[^>]+type="range"[^>]+value="10"/.test(c1001Html)) {
      semanticErrors.push('characters/1001/index.html skill slider default is not Lv.10');
    }
    if (!c1001Html.includes('客户端指南收录')) {
      semanticErrors.push('characters/1001/index.html missing "客户端指南收录" badge');
    }
    if (!c1001Html.includes('href="/items/11801001/"')) {
      semanticErrors.push('characters/1001/index.html missing awaken trait link /items/11801001/');
    }
    if (!c1001Html.includes('data-cultivation-planner')) {
      semanticErrors.push('characters/1001/index.html missing CultivationPlanner');
    }
    if (
      !c1001Html.includes('data-type="character_portrait"') ||
      !c1001Html.includes('T_CharacterPortrait_1001.webp') ||
      !c1001Html.includes('T_CharacterPortrait_1001-full.webp')
    ) {
      semanticErrors.push('characters/1001/index.html missing T_CharacterPortrait stage view or full lightbox asset');
    }
    // Verify all 21 playable character pages render their T_CharacterPortrait gacha splash art
    const charDetailFiles = htmlFiles
      .map((f) => path.relative(distRoot, f).replace(/\\/g, '/'))
      .filter((rel) => /^characters\/\d+\/index\.html$/.test(rel));
    for (const rel of charDetailFiles) {
      const cid = rel.split('/')[1];
      const html = readDistHtml(rel) || '';
      if (
        !html.includes('data-type="character_portrait"') ||
        !html.includes(`T_CharacterPortrait_${cid}.webp`) ||
        !html.includes(`T_CharacterPortrait_${cid}-full.webp`)
      ) {
        semanticErrors.push(`${rel} missing T_CharacterPortrait_${cid} view/lightbox`);
      }
    }
    const pi1001 = extractPageI18n(c1001Html);
    const de1001 = JSON.stringify(pi1001?.de || []);
    const fr1001 = JSON.stringify(pi1001?.fr || []);
    if (!de1001.includes('Detektivin')) {
      semanticErrors.push('characters/1001/index.html German page-i18n missing feminine "Detektivin"');
    }
    if (!fr1001.includes('prête')) {
      semanticErrors.push('characters/1001/index.html French page-i18n missing feminine "prête"');
    }
  }

  const c1002Html = readDistHtml('characters/1002/index.html') || '';
  if (c1002Html) {
    const pi1002 = extractPageI18n(c1002Html);
    const de1002 = JSON.stringify(pi1002?.de || []);
    if (!de1002.includes('Detektiv') || de1002.includes('Detektivin')) {
      semanticErrors.push('characters/1002/index.html German page-i18n should use masculine "Detektiv"');
    }
  }

  // 3) Rex (1503), Cynthia II (1505), & Track A Persona showcase gates (21 chars × 6 stages, 79 diamond arts, 0 white-cross)
  const c1503Html = readDistHtml('characters/1503/index.html') || '';
  const c1503Visible = c1503Html.replace(/<script[\s\S]*?<\/script>/gi, '');
  if (c1503Visible.includes('ATK_ElementDamage_Spec')) {
    semanticErrors.push('characters/1503/index.html leaked raw attribute key ATK_ElementDamage_Spec');
  }
  if (!c1503Visible.includes('谐振抗性穿透') || !c1503Visible.includes('+8%') || !c1503Visible.includes('+15%')) {
    semanticErrors.push('characters/1503/index.html missing Resonance RES Penetration +8% / +15%');
  }
  const c1503AttrRows = (c1503Visible.match(/class="persona-attr-row"/g) || []).length;
  if (c1503AttrRows !== 2) {
    semanticErrors.push(`characters/1503/index.html expected 2 persona-attr-row (II & VI), got ${c1503AttrRows}`);
  }
  const c1505Html = readDistHtml('characters/1505/index.html') || '';
  const c1505Visible = c1505Html.replace(/<script[\s\S]*?<\/script>/gi, '');
  if (!c1505Visible.includes('+30%')) {
    semanticErrors.push('characters/1505/index.html missing +30% persona bonus');
  }
  const c1505AttrRows = (c1505Visible.match(/class="persona-attr-row"/g) || []).length;
  if (c1505AttrRows !== 2) {
    semanticErrors.push(`characters/1505/index.html expected 2 persona-attr-row (II & IV), got ${c1505AttrRows}`);
  }
  for (const suffix of ['01', '245', '03', '06']) {
    if (!c1505Html.includes(`T_Constellation_Cynthia_A_${suffix}.webp`) || !c1505Html.includes(`T_Constellation_Cynthia_A_${suffix}-full.webp`)) {
      semanticErrors.push(`characters/1505/index.html missing Cynthia constellation art ${suffix} or -full.webp`);
    }
  }
  if (exactDistFiles.has('icons/sprites/CommonSubModule/CharacterShow/Tab/T_Icon_Constellation_1.webp')) {
    semanticErrors.push('dist still contains deprecated white-cross placeholder T_Icon_Constellation_1.webp');
  }
  const personaCharFiles = htmlFiles
    .map((f) => path.relative(distRoot, f).replace(/\\/g, '/'))
    .filter((rel) => /^characters\/\d+\/index\.html$/.test(rel));
  for (const rel of personaCharFiles) {
    const html = readDistHtml(rel) || '';
    if (html.includes('T_Icon_Constellation_1')) {
      semanticErrors.push(`${rel} references deprecated T_Icon_Constellation_1 placeholder`);
    }
    if (!html.includes('data-persona-root')) {
      semanticErrors.push(`${rel} missing CharacterPersona root [data-persona-root]`);
    }
    for (let pt = 1; pt <= 6; pt += 1) {
      if (!html.includes(`id="char-persona-${pt}"`)) {
        semanticErrors.push(`${rel} missing deep-link anchor id="char-persona-${pt}"`);
      }
    }
    if (!html.includes('/icons/ConstellationArt/') || !html.includes('-full.webp')) {
      semanticErrors.push(`${rel} missing verified ConstellationArt WebP or lightbox -full.webp`);
    }
    if (!html.includes('T_Constellation_Icon_Activated_1.webp')) {
      semanticErrors.push(`${rel} missing Roman numeral gold badge T_Constellation_Icon_Activated_1.webp`);
    }
  }
  if (c1001Html && (!c1001Html.includes('T_Constellation_Munin_A_01.webp') || !c1001Html.includes('T_Constellation_Munin_A_245.webp'))) {
    semanticErrors.push('characters/1001/index.html missing Munin constellation diamond art');
  }
  if (c1002Html && (!c1002Html.includes('T_Constellation_Hugin_A_01.webp') || !c1002Html.includes('T_Constellation_Munin_A_245.webp') || !c1002Html.includes('href="/items/11801001/"'))) {
    semanticErrors.push('characters/1002/index.html missing Hugin/Munin constellation art or shared trait link /items/11801001/');
  }

  // 4) Lauren (1006) & 3 other chars talent pages: ATK_Pursue_BreakDEF flat 50 + skill backlink
  for (const cid of [1006, 1009, 1011, 1509]) {
    const rel = `characters/${cid}/talents/index.html`;
    const html = readDistHtml(rel) || '';
    const vis = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    if (!vis.includes('击破增势') || !/击破增势<\/span>\s*<strong>50<\/strong>/.test(vis) || /击破增势[^<]*0\.50%/.test(vis)) {
      semanticErrors.push(`${rel} ATK_Pursue_BreakDEF did not render as flat 50`);
    }
    if (!html.includes(`href="/characters/${cid}/#skill-panel-0"`)) {
      semanticErrors.push(`${rel} missing return link to /characters/${cid}/#skill-panel-0`);
    }
  }

  // 5) Ashley (1501) skins: no invented "可用于战斗", restricted on 101501002, battle VFX on 101501001
  const c1501Visible = (readDistHtml('characters/1501/index.html') || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  if (c1501Visible.replaceAll('无法用于战斗', '').includes('可用于战斗')) {
    semanticErrors.push('characters/1501/index.html still contains invented "可用于战斗" badge');
  }
  if (!c1501Visible.includes('无法用于战斗') || !c1501Visible.includes('含入战及变身特效')) {
    semanticErrors.push('characters/1501/index.html missing "无法用于战斗" or "含入战及变身特效" badge');
  }

  // 5b) Character attack tags, interrupt/poise & action timeline shards (21 playable chars + 12-lang dicts + anti-leak + Hilbert isolation)
  const actionInternalLeakRe =
    /\b(?:ANConfig\w*|DT_Summoned\w*|DT_Attack\w*|DT_SkillData\w*|DA_Registry|BP_CustomizedProcess\w*|ATK_BreakForce|ATK_BreakBlock|ATK_BodyPartForce|DEF_Tenacity|DEF_Damage_Sub_Rate|StartFrame|Allow_Permyriad|0x94CB814|ExpectHitCount|OpenList|CloseList|PreSpecialTag|TriggerTag|LegacyDamageID|SetInvalid|Inoperable|UnSwitchable|CoaxialWindow|CanCombo|IgnoreStart|LK_Key_\w*|LK_None|TeamStamina|AttackEventCheck|CheckCoaxialState\w*|ComplexCondition|DepotCheck|ListenPreFieldSimulation|RandomRedirector\w*|TeamResMonitor|RangeCheck_Condition|DamageID|SkillID|Rogue5|Window01|OneSide|NikkeShoot\w*|Fangdai|UltimateNewNew|State\d+|SkillType_\w+)\b|Battle\.Data\.Attackinfo|\bIDA\b/;
  const caIdxPath = path.join(outputDir, 'character_actions', 'index.json');
  if (!existsSync(caIdxPath)) {
    semanticErrors.push('missing WikiOutput/character_actions/index.json');
  } else {
    const caIdx = JSON.parse(readFileSync(caIdxPath, 'utf-8'));
    const expectedCharIds = Object.keys(caIdx.stats?.characters || {});
    if (expectedCharIds.length !== 21) {
      semanticErrors.push(`character_actions/index.json expected 21 characters, got ${expectedCharIds.length}`);
    }
    for (const cid of expectedCharIds) {
      const rel = `characters/${cid}/index.html`;
      const html = readDistHtml(rel) || '';
      if (!html.includes('id="char-actions"') || !html.includes('id="char-actions-drawer"')) {
        semanticErrors.push(`${rel} missing #char-actions section or drawer`);
      }
      // Verify visible HTML of character page leaks zero internal attack/action identifiers
      const visHtml = html.replace(/<script[\s\S]*?<\/script>/gi, '');
      const htmlLeak = actionInternalLeakRe.exec(visHtml);
      if (htmlLeak) {
        semanticErrors.push(`${rel} visible HTML leaked internal action/attack token: ${htmlLeak[0]}`);
      }
      const mShard = html.match(/data-shard-url="(\/data\/character-actions-\d+\.[a-f0-9]+\.json)"/);
      if (!mShard) {
        semanticErrors.push(`${rel} missing hashed data-shard-url for character-actions`);
      } else {
        const shardDist = path.join(distRoot, mShard[1].replace(/^\//, ''));
        if (!existsSync(shardDist)) {
          semanticErrors.push(`${rel} references missing dist shard ${mShard[1]}`);
        } else {
          try {
            const rawShardText = readFileSync(shardDist, 'utf-8');
            const shardLeak = actionInternalLeakRe.exec(rawShardText);
            if (shardLeak) {
              semanticErrors.push(`${mShard[1]} leaked internal token: ${shardLeak[0]}`);
            }
            const parsed = JSON.parse(rawShardText);
            if (parsed.character_id !== Number(cid) || !Array.isArray(parsed.actions) || parsed.actions.length === 0) {
              semanticErrors.push(`${mShard[1]} invalid action shard payload`);
            }
          } catch (err) {
            semanticErrors.push(`${mShard[1]} failed to parse JSON: ${err.message}`);
          }
        }
      }
    }
    // Verify all 12 action-timeline-i18n-{lang} bundles exist in dist/data/ and contain zero internal leaks
    const distDataDir = path.join(distRoot, 'data');
    const distDataFiles = existsSync(distDataDir) ? readdirSync(distDataDir) : [];
    for (const lang of ['zh', 'en', 'ko', 'zhtw', 'ja', 'de', 'es', 'fr', 'id', 'pt', 'ru', 'th']) {
      const hit = distDataFiles.find((f) => new RegExp(`^action-timeline-i18n-${lang}\\.[a-f0-9]+\\.json$`).test(f));
      if (!hit) {
        semanticErrors.push(`missing dist/data/action-timeline-i18n-${lang}.<hash>.json`);
      } else {
        const dictText = readFileSync(path.join(distDataDir, hit), 'utf-8');
        const dictLeak = actionInternalLeakRe.exec(dictText);
        if (dictLeak) {
          semanticErrors.push(`dist/data/${hit} leaked internal token: ${dictLeak[0]}`);
        }
      }
    }
    // Spot-check Layer 1 attack tags / interrupt power benchmarks
    if (c1001Html) {
      if (!c1001Html.includes('攻击标签') || !c1001Html.includes('打断 / 破防') || !c1001Html.includes('破普霸') || !c1001Html.includes('[12, 17)')) {
        semanticErrors.push('characters/1001/index.html missing attack tags, break-super-armor badge, or [12, 17) frame preview');
      }
    }
    const c1004Html = readDistHtml('characters/1004/index.html') || '';
    if (!c1004Html.includes('100,000')) {
      semanticErrors.push('characters/1004/index.html missing extreme BreakForce 100,000 (4483/459)');
    }
    const c1011Html = readDistHtml('characters/1011/index.html') || '';
    if (!c1011Html.includes('id="attack-row-905"') || !c1011Html.includes('来源待核查')) {
      semanticErrors.push('characters/1011/index.html missing graceful fallback for unresolved attack 905');
    }
    const c1013Html = readDistHtml('characters/1013/index.html') || '';
    if (!c1013Html.includes('id="attack-row-1972"') || !c1013Html.includes('[14, 32)')) {
      semanticErrors.push('characters/1013/index.html missing summon spawn [14, 32) preview for 1972');
    }
    // Verify Hilbert section remains strictly isolated from regular SkillAttacks extensions
    const hilbertSrc = c1507 || '';
    const hilbertChunk = hilbertSrc.slice(hilbertSrc.indexOf('id="hilbert-assist-panel"'));
    const hilbertEnd = hilbertChunk.indexOf('id="hilbert-assist-payload"');
    const hilbertBody = hilbertEnd > 0 ? hilbertChunk.slice(0, hilbertEnd) : hilbertChunk;
    if (hilbertBody.includes('atk-expand-btn') || hilbertBody.includes('attack-detail-row')) {
      semanticErrors.push('characters/1507/index.html leaked regular SkillAttacks detail rows into Hilbert assist panel');
    }
  }

  // 6) Deep Motives (12042004 & 12044008)
  for (const mid of [12042004, 12044008]) {
    const rel = `motives/${mid}/index.html`;
    const html = readDistHtml(rel) || '';
    const vis = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    if (!vis.includes('深层动机')) {
      semanticErrors.push(`${rel} missing "深层动机" badge`);
    }
    if (vis.includes('回收经验')) {
      semanticErrors.push(`${rel} should not display recycle EXP column for Deep Motive`);
    }
    const effCount = (vis.match(/class="motive-effect-item/g) || []).length;
    if (effCount !== 1) {
      semanticErrors.push(`${rel} expected 1 motive-effect-item, got ${effCount}`);
    }
    const pi = extractPageI18n(html);
    const enStr = JSON.stringify(pi?.en || []);
    if (!enStr.includes('Deep Motive')) {
      semanticErrors.push(`${rel} English page-i18n missing "Deep Motive"`);
    }
    // Verify English effect text is actually English, not zh fallback
    const hasEnEffect = Array.isArray(pi?.en) && pi.en.some((s) => typeof s === 'string' && /[A-Za-z]{4,}/.test(s) && /Motive|DMG|ATK|HP|CRIT|character/i.test(s));
    if (!hasEnEffect) {
      semanticErrors.push(`${rel} English page-i18n missing translated motive effect text`);
    }
  }

  // 7) Normal Motives (12031001 & 12051003): 6→7 key step, matching characters, item link, clean English plural
  for (const [mid, keyItemId] of [
    [12031001, 11500003],
    [12051003, 11500005],
  ]) {
    const rel = `motives/${mid}/index.html`;
    const html = readDistHtml(rel) || '';
    if (!html.includes(`href="/items/${keyItemId}/"`)) {
      semanticErrors.push(`${rel} missing 6→7 key item link /items/${keyItemId}/`);
    }
    if (!html.includes(`href="/items/${mid}/"`)) {
      semanticErrors.push(`${rel} missing bidirectional item link /items/${mid}/`);
    }
    if (!html.includes('class="motive-match-char-card"')) {
      semanticErrors.push(`${rel} missing matching character cards`);
    }
    if (!html.includes('data-cultivation-planner')) {
      semanticErrors.push(`${rel} missing CultivationPlanner`);
    }
    const pi = extractPageI18n(html);
    const enAll = JSON.stringify(pi?.en || []);
    if (enAll.includes('|plural(') || /\{\d+\}/.test(enAll)) {
      semanticErrors.push(`${rel} English page-i18n contains unresolved placeholder or |plural(`);
    }
  }

  // 8) Bidirectional item pages: motive jump, 11801001 shared trait, 11801002 no fake link, 3 choice boxes, 0 dead 11600001 links
  const item12031001 = readDistHtml('items/12031001/index.html') || '';
  if (!item12031001.includes('href="/motives/12031001/"')) {
    semanticErrors.push('items/12031001/index.html missing top jump card to /motives/12031001/');
  }
  const item11801001 = readDistHtml('items/11801001/index.html') || '';
  if (
    !item11801001.includes('href="/characters/1001/#char-persona"') ||
    !item11801001.includes('href="/characters/1002/#char-persona"')
  ) {
    semanticErrors.push('items/11801001/index.html missing Munin & Hugin persona reverse links');
  }
  const item11801002 = readDistHtml('items/11801002/index.html') || '';
  if (item11801002.includes('item-trait-roles') || item11801002.includes('/characters/1002/#char-persona')) {
    semanticErrors.push('items/11801002/index.html must not fabricate reverse character trait link');
  }
  for (const boxId of [60200002, 60200008, 60200012]) {
    const boxHtml = readDistHtml(`items/${boxId}/index.html`) || '';
    if (!boxHtml.includes('href="/motives/')) {
      semanticErrors.push(`items/${boxId}/index.html missing direct /motives/ links for choice box`);
    }
  }
  // Zero /items/11600001/ dead links anywhere in motives/ or characters/
  for (const file of htmlFiles) {
    const rel = path.relative(distRoot, file).replace(/\\/g, '/');
    if (rel.startsWith('motives/') || rel.startsWith('characters/')) {
      const content = readFileSync(file, 'utf-8');
      if (content.includes('/items/11600001/')) {
        semanticErrors.push(`${rel} contains unverified dead link /items/11600001/`);
      }
    }
  }

  // 9) Track B Tutorials Encyclopedia gates (110 detail + 1 list = 111 HTML, 233 steps, 122 images, 0 video/.usm, 13 device-diff, cross-links & search anchors)
  const tutListHtml = readDistHtml('tutorials/index.html') || '';
  if (!tutListHtml) {
    semanticErrors.push('missing dist/tutorials/index.html');
  } else {
    const rowCount = (tutListHtml.match(/class="tut-row"/g) || []).length;
    if (rowCount !== 110) {
      semanticErrors.push(`tutorials/index.html expected 110 rows, got ${rowCount}`);
    }
  }
  const tutDetailFiles = htmlFiles
    .map((f) => path.relative(distRoot, f).replace(/\\/g, '/'))
    .filter((rel) => /^tutorials\/\d+\/index\.html$/.test(rel));
  if (tutDetailFiles.length !== 110) {
    semanticErrors.push(`expected 110 tutorials detail HTML files, got ${tutDetailFiles.length}`);
  }
  let totalTutSteps = 0;
  let totalTutDeviceSwitches = 0;
  const tutReferencedImages = new Set();
  for (const rel of tutDetailFiles) {
    const html = readDistHtml(rel) || '';
    const vis = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    const stepMatches = vis.match(/id="step-\d+"/g) || [];
    totalTutSteps += stepMatches.length;
    totalTutDeviceSwitches += (vis.match(/data-tut-device-switch\b/g) || []).length;
    if (/<video\b/i.test(vis) || /\.usm\b/i.test(vis)) {
      semanticErrors.push(`${rel} must not contain <video> or .usm references in v1`);
    }
    if (/&lt;\/?(?:InputTypeOnly|RickTextImage_Input|Gender)\b|<(?:InputTypeOnly|RickTextImage_Input|Gender)\b|&lt;img\s+id=|<img\s+id=/i.test(vis)) {
      semanticErrors.push(`${rel} leaked raw input control or gender tag`);
    }
    for (const m of vis.matchAll(/\/icons\/BeginnerSteer_image\/[^"']+\.webp/g)) {
      tutReferencedImages.add(m[0]);
    }
  }
  if (totalTutSteps !== 233) {
    semanticErrors.push(`tutorials expected 233 #step-* anchors across 110 pages, got ${totalTutSteps}`);
  }
  if (totalTutDeviceSwitches !== 13) {
    semanticErrors.push(`tutorials expected 13 device-switch steps across 110 pages, got ${totalTutDeviceSwitches}`);
  }
  if (tutReferencedImages.size !== 122) {
    semanticErrors.push(`tutorials expected 122 unique BeginnerSteer_image WebPs, got ${tutReferencedImages.size}`);
  }

  // Spot-check key tutorial edge cases
  const t200012 = (readDistHtml('tutorials/200012/index.html') || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  if (!t200012.includes('tut-video-note') || !t200012.includes('<kbd class="tut-kbd">漂移</kbd>') || t200012.includes('tut-media-img')) {
    semanticErrors.push('tutorials/200012/index.html failed pure-video + Drift kbd regression check');
  }
  const t200625 = (readDistHtml('tutorials/200625/index.html') || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  if (
    !t200625.includes('id="step-2006251"') ||
    !t200625.includes('id="step-2006252"') ||
    !t200625.includes('id="step-2006253"') ||
    !t200625.includes('img_xinshou_tu_tutorial_dizziness_02.webp') ||
    (t200625.match(/class="tut-video-note"/g) || []).length !== 2
  ) {
    semanticErrors.push('tutorials/200625/index.html failed mixed-media 3-step check');
  }
  const t20035 = readDistHtml('tutorials/20035/index.html') || '';
  if (!(t20035.indexOf('id="step-2003512"') > 0 && t20035.indexOf('id="step-2003512"') < t20035.indexOf('id="step-2003511"'))) {
    semanticErrors.push('tutorials/20035/index.html failed Page order check (2003512 must precede 2003511)');
  }
  const t200522 = (readDistHtml('tutorials/200522/index.html') || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  if (!t200522.includes('id="step-2005212"') || !t200522.includes('第 1 页 / 共 1 页')) {
    semanticErrors.push('tutorials/200522/index.html failed single-page source_page=2 display check');
  }
  const t200911 = (readDistHtml('tutorials/200911/index.html') || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  if (!t200911.includes('<kbd class="tut-kbd">钩索操作</kbd>') || t200911.includes('>退出</kbd>')) {
    semanticErrors.push('tutorials/200911/index.html failed SpecialMoveAction grapple disambiguation check');
  }

  // Verify all 12 search indexes have 0 raw tutorial tag leaks, and zh includes direct sub-title anchor hits for 200625
  let zhTutSearchCount = 0;
  for (const [lang, searchPath] of Object.entries(ASSET_MANIFEST.search || {})) {
    const sFile = path.join(distRoot, searchPath.replace(/^\//, ''));
    if (!existsSync(sFile)) continue;
    const sData = JSON.parse(readFileSync(sFile, 'utf-8'));
    const tutModIdx = (sData.m || []).indexOf('tutorials');
    const tutRows = (sData.r || []).filter((r) => r[0] === tutModIdx);
    if (tutRows.length < 110) {
      semanticErrors.push(`search index (${lang}) tutorials rows expected >= 110, got ${tutRows.length}`);
    }
    for (const r of tutRows) {
      const joined = `${r[2] || ''} ${r[3] || ''}`;
      if (/<(?:InputTypeOnly|RickTextImage_Input|Gender|Highlight|S_Increase22)\b|<img\s+id=/i.test(joined)) {
        semanticErrors.push(`search index (${lang}) tutorial row ${r[1]} leaked raw tag: ${joined.slice(0, 80)}`);
      }
    }
    if (lang === 'zh') {
      zhTutSearchCount = tutRows.length;
      const hasVulnerable = tutRows.some((r) => r[1] === 'step-2006252' && r[5] === '200625/#' && r[2] === '易伤效果');
      const hasExecute = tutRows.some((r) => r[1] === 'step-2006253' && r[5] === '200625/#' && r[2] === '处决时刻');
      if (!hasVulnerable || !hasExecute) {
        semanticErrors.push('zh search index missing direct step anchor hits for 200625 (易伤效果 / 处决时刻)');
      }
    }
  }
  console.log(`[check-links] tutorials: 110 detail + 1 list HTML, ${totalTutSteps} steps, ${tutReferencedImages.size} images, ${zhTutSearchCount} zh search rows`);

  // Exhaustive bidirectional cross-module link verification (all 34 tutorials <-> 21 routes)
  const crossRouteMap = [
    ['abyss/index.html', '/abyss/', [20020]],
    ['reactor/index.html', '/reactor/', [200404, 200628]],
    ['equipment/index.html', '/equipment/', [200534, 200535, 200811]],
    ['motives/index.html', '/motives/', [200183, 200184, 200529]],
    ['characters/index.html', '/characters/', [200181, 200182, 200185]],
    ['acquaintances/index.html', '/acquaintances/', [200627, 200634, 200635, 200638]],
    ['sparrow-mail/index.html', '/sparrow-mail/', [200618]],
    ['commissions/index.html', '/commissions/', [200619]],
    ['hotel/index.html', '/hotel/', [200187, 200188, 200190, 200191, 200192, 200193, 200194, 200195, 200196, 200197, 200198, 200199]],
    ['hotel/talents/index.html', '/hotel/talents/', [200187]],
    ['hotel/rewards/index.html', '/hotel/rewards/', [200188]],
    ['hotel/events/index.html', '/hotel/events/', [200193]],
    ['hotel/gems/index.html', '/hotel/gems/', [200195, 200199]],
    ['hotel/tiers/index.html', '/hotel/tiers/', [200198]],
    ['city-affairs/index.html', '/city-affairs/', [200501]],
    ['city-affairs/equestrian/index.html', '/city-affairs/equestrian/', [200607]],
    ['city-affairs/coffeehouse/index.html', '/city-affairs/coffeehouse/', [200521]],
    ['city-affairs/scarlet-gambit/index.html', '/city-affairs/scarlet-gambit/', [200601, 200636]],
    ['city-affairs/exchange/index.html', '/city-affairs/exchange/', [200602]],
    ['city-affairs/salons/index.html', '/city-affairs/salons/', [200711, 200712, 200713, 200916]],
    ['guides/mechanics/combat-guide/index.html', '/guides/mechanics/combat-guide/', [200625, 200626]],
  ];
  for (const [modFile, modHrefStr, tutIds] of crossRouteMap) {
    const mHtml = readDistHtml(modFile) || '';
    for (const tid of tutIds) {
      const tutHrefStr = `/tutorials/${tid}/`;
      const tHtml = readDistHtml(`tutorials/${tid}/index.html`) || '';
      if (!mHtml.includes(`href="${tutHrefStr}"`)) {
        semanticErrors.push(`${modFile} missing reverse tutorial link ${tutHrefStr}`);
      }
      if (!tHtml.includes(`href="${modHrefStr}"`)) {
        semanticErrors.push(`tutorials/${tid}/index.html missing related module link ${modHrefStr}`);
      }
    }
  }
}

// 3z. Enemy moves & warning timelines static shards + HTML mount & zero-leak gate
{
  const emManifest = ASSET_MANIFEST.enemyMoves || {};
  const emI18n = ASSET_MANIFEST.enemyMovesI18n || {};
  const emIds = Object.keys(emManifest);
  if (emIds.length !== 98) {
    semanticErrors.push(`ASSET_MANIFEST.enemyMoves expected 98 shards, got ${emIds.length}`);
  }
  if (Object.keys(emI18n).length !== 12) {
    semanticErrors.push(`ASSET_MANIFEST.enemyMovesI18n expected 12 locales, got ${Object.keys(emI18n).length}`);
  }
  const emLeakRe =
    /\b(?:ANConfig\w*|SPSTask_\w*|DT_Monster\w*|DT_Attack\w*|DT_BlockDefense|DT_Summoned\w*|ESkillState|ESPAttackWarningType|skill_tag_id|runtime_stem|base_weight_audit|target_buff_apply_id|ScorpionTail_|Rex_Stick_|RedBack_|State\d+)\b/;
  for (const [eid, url] of Object.entries(emManifest)) {
    const f = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(f)) {
      semanticErrors.push(`missing enemy moves shard in dist: ${url}`);
      continue;
    }
    const raw = readFileSync(f, 'utf-8');
    const leak = emLeakRe.exec(raw);
    if (leak) {
      semanticErrors.push(`enemy moves shard ${eid} (${url}) leaked internal token: ${leak[0]}`);
    }
  }
  for (const [lang, url] of Object.entries(emI18n)) {
    const f = path.join(distRoot, url.replace(/^\//, ''));
    if (!existsSync(f)) {
      semanticErrors.push(`missing enemy moves i18n dict (${lang}) in dist: ${url}`);
    }
  }
  for (const withMovesId of [31006, 71001, 72001, 30001, 9004, 70101]) {
    const html = readDistHtml(`enemies/${withMovesId}/index.html`) || '';
    if (!html.includes('id="enemy-moves"') || !html.includes('id="enemy-moves-drawer"')) {
      semanticErrors.push(`enemies/${withMovesId}/index.html missing #enemy-moves drawer`);
    }
  }
  for (const noMovesId of [33001, 81001, 83001, 83002]) {
    const html = readDistHtml(`enemies/${noMovesId}/index.html`) || '';
    if (html.includes('id="enemy-moves"') || html.includes('id="enemy-moves-drawer"')) {
      semanticErrors.push(`enemies/${noMovesId}/index.html should NOT render #enemy-moves`);
    }
  }
  console.log(`[check-links] enemy-moves: ${emIds.length} sanitized shards + ${Object.keys(emI18n).length} i18n dicts verified (0 leaks)`);
}

// 4. Deployment compliance gates (total files & max single file size)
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
  `[check-links] scanned ${htmlFiles.length} HTML files + ${manifestCount} manifest JSONs, ${broken.length} broken link(s), page-i18n OOB: ${i18nOobPages} pages (${i18nOobTexts} text / ${i18nOobAttrs} attr).`,
);
for (const entry of broken.slice(0, 50)) console.log(`  ${entry}`);
for (const sample of i18nOobSamples) console.error(`  [I18N OOB] ${sample}`);
for (const err of semanticErrors) console.error(`  [CHECK FAIL] ${err}`);

const gateErrors = [];
if (!withinFileBudget(allFiles.length)) {
  gateErrors.push(
    `dist file count ${allFiles.length} must be below ${MAX_DIST_FILES} (CF Pages limit: 20,000)`,
  );
}
if (maxBytes > MAX_SINGLE_FILE_BYTES) {
  gateErrors.push(
    `largest file ${maxFile} (${(maxBytes / 1024 / 1024).toFixed(2)} MB) must be below ${(MAX_SINGLE_FILE_BYTES / 1024 / 1024).toFixed(0)} MB (CF Pages limit: 25 MB)`,
  );
}

const totalMb = (totalBytes / 1024 / 1024).toFixed(2);
const maxKb = (maxBytes / 1024).toFixed(1);
console.log(
  `[check-links] dist gate: ${allFiles.length} files (limit ${MAX_DIST_FILES}), ${totalMb} MB total, max file ${maxFile} (${maxKb} KB, limit 20 MB) — ${gateErrors.length === 0 ? 'PASS' : 'FAIL'}`,
);
for (const err of gateErrors) console.error(`  [GATE FAIL] ${err}`);

if (broken.length > 0 || gateErrors.length > 0 || semanticErrors.length > 0) process.exitCode = 1;
