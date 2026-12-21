// Local Git changelog sync helper (explicit invocation only; never run in CI prebuild).
// Modes:
//   npm run sync:changelog                                 — read-only check for untracked commits
//   npm run sync:changelog -- --write                      — append draft skeletons for untracked commits
//   npm run sync:changelog -- --ignore <hash> --reason "…" — record a housekeeping commit in ignoredCommits
//   npm run sync:changelog -- --force                      — run even on shallow clone
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = path.join(wikiRoot, '..');
const changelogPath = path.join(wikiRoot, 'src', 'data', 'changelog.json');
const versionPath = path.join(wikiRoot, 'public', 'version.json');

const args = process.argv.slice(2);
const doWrite = args.includes('--write');
const force = args.includes('--force');
const ignoreIdx = args.indexOf('--ignore');
const ignoreHashArg = ignoreIdx >= 0 ? args[ignoreIdx + 1] : '';
const reasonIdx = args.indexOf('--reason');
const ignoreReasonArg = reasonIdx >= 0 ? args[reasonIdx + 1] : 'Repository maintenance commit';

function runGit(gitArgs) {
  return execFileSync('git', gitArgs, {
    cwd: repoRoot,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

try {
  runGit(['rev-parse', '--is-inside-work-tree']);
} catch {
  console.log('[sync-changelog] Not inside a Git repository (CI/export environment), skipping.');
  process.exit(0);
}

try {
  const isShallow = runGit(['rev-parse', '--is-shallow-repository']) === 'true';
  if (isShallow && !force) {
    console.log(
      '[sync-changelog] Shallow Git clone detected (CI environment); consuming committed src/data/changelog.json.',
    );
    process.exit(0);
  }
} catch {
  // Older Git without --is-shallow-repository; continue locally
}

if (!existsSync(changelogPath)) {
  console.error(`[sync-changelog] Missing ${changelogPath}`);
  process.exit(1);
}

const doc = JSON.parse(readFileSync(changelogPath, 'utf-8'));
const currentSiteVersion = existsSync(versionPath)
  ? JSON.parse(readFileSync(versionPath, 'utf-8')).version || '1.0.0'
  : doc.versions?.[0]?.version || '1.0.0';

const rawLog = runGit([
  'log',
  '--date=iso-strict',
  '--format=%H%x1f%h%x1f%ad%x1f%s',
]);
const commits = rawLog
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => {
    const [hash, short, committedAt, subject] = line.split('\x1f');
    return { hash, short, committedAt, date: committedAt.slice(0, 10), subject };
  });

const knownFull = new Set();
const knownShort = new Set();
for (const entry of doc.entries ?? []) {
  for (const c of entry.commits ?? []) {
    if (c.hash) knownFull.add(c.hash.toLowerCase());
    if (c.short) knownShort.add(c.short.toLowerCase());
  }
}
for (const ig of doc.ignoredCommits ?? []) {
  if (ig.hash) knownFull.add(ig.hash.toLowerCase());
  if (ig.short) knownShort.add(ig.short.toLowerCase());
}

if (ignoreHashArg) {
  const needle = ignoreHashArg.toLowerCase();
  const match = commits.find(
    (c) => c.hash.toLowerCase() === needle || c.short.toLowerCase() === needle || c.hash.toLowerCase().startsWith(needle),
  );
  if (!match) {
    console.error(`[sync-changelog] Could not find commit matching "${ignoreHashArg}".`);
    process.exit(1);
  }
  if (knownFull.has(match.hash.toLowerCase()) || knownShort.has(match.short.toLowerCase())) {
    console.log(`[sync-changelog] Commit ${match.short} is already recorded in entries or ignoredCommits.`);
    process.exit(0);
  }
  doc.ignoredCommits = doc.ignoredCommits ?? [];
  doc.ignoredCommits.unshift({
    hash: match.hash,
    short: match.short,
    reason: ignoreReasonArg,
  });
  writeFileSync(changelogPath, JSON.stringify(doc, null, 2) + '\n', 'utf-8');
  console.log(`[sync-changelog] Added ${match.short} to ignoredCommits (${ignoreReasonArg}).`);
  process.exit(0);
}

const untracked = commits.filter(
  (c) => !knownFull.has(c.hash.toLowerCase()) && !knownShort.has(c.short.toLowerCase()),
);

if (untracked.length === 0) {
  console.log(
    `[sync-changelog] All ${commits.length} local Git commits are accounted for (${doc.entries.length} entries, ${(doc.ignoredCommits ?? []).length} ignored).`,
  );
  process.exit(0);
}

const FILE_MODULE_RULES = [
  [/wiki\/src\/pages\/characters\/|WikiOutput\/characters\.json/i, 'characters'],
  [/wiki\/src\/pages\/acquaintances\/|Acquaintance/i, 'acquaintances'],
  [/wiki\/src\/pages\/motives\/|WikiOutput\/motives\.json/i, 'motives'],
  [/wiki\/src\/pages\/equipment\/|WikiOutput\/equipment\.json/i, 'equipment'],
  [/wiki\/src\/pages\/reactor\/|WikiOutput\/reactor\.json/i, 'reactor'],
  [/wiki\/src\/pages\/items\/|WikiOutput\/items\.json/i, 'items'],
  [/wiki\/src\/pages\/enemies\/|WikiOutput\/enemies\.json/i, 'enemies'],
  [/wiki\/src\/pages\/dungeons\/|WikiOutput\/dungeons_wiki_data\.json/i, 'dungeons'],
  [/wiki\/src\/pages\/abyss\/|WikiOutput\/abyss_wiki_data\.json/i, 'abyss'],
  [/wiki\/src\/pages\/hotel\/|WikiOutput\/(?:hotel|wpgem|wantedposter)/i, 'hotel'],
  [/wiki\/src\/pages\/achievements\/|WikiOutput\/achievements\.json/i, 'achievements'],
  [/wiki\/src\/pages\/commissions\/|WikiOutput\/commissions/i, 'commissions'],
  [/wiki\/src\/pages\/memory-vault\/|WikiOutput\/memory_vault\.json/i, 'memory-vault'],
  [/wiki\/src\/pages\/sparrow-mail\/|WikiOutput\/sparrow_mail\.json/i, 'sparrow-mail'],
  [/wiki\/src\/pages\/city-affairs\/|WikiOutput\/city_affairs\.json/i, 'city-affairs'],
  [/wiki\/src\/pages\/guides\/|guide-docs/i, 'guides'],
];

function inferModules(hash) {
  let files = [];
  try {
    files = runGit(['show', '--pretty=format:', '--name-only', hash])
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    return [];
  }
  const found = new Set();
  for (const file of files) {
    for (const [re, mod] of FILE_MODULE_RULES) {
      if (re.test(file)) found.add(mod);
    }
  }
  return [...found];
}

function inferVersion(subject) {
  const m = /\b(\d+\.\d+\.\d+\.\d+)\b/.exec(subject);
  return m ? m[1] : currentSiteVersion;
}

function inferCategory(subject) {
  if (/同步.*1\.\d|升级.*数据.*1\.\d|更新.*数据.*1\.\d|数据版本/i.test(subject)) return 'data';
  if (/修复|修正|勘误|兜底|fix/i.test(subject)) return 'fix';
  if (/新增|上线|推出|升级.*馆区|feat/i.test(subject)) return 'feature';
  return 'refactor';
}

function sanitizeDraftText(text) {
  return text
    .replace(/\b(?:C|P|S|DT)_[A-Za-z0-9_]+\b/g, '[redacted]')
    .replace(/\b(?:Pyscripts|TheoryCrafting|WikiOutput|MonsterFightAttribute[A-Za-z]*)\b/g, '[redacted]')
    .trim();
}

const proposals = untracked.map((c) => {
  const version = inferVersion(c.subject);
  const type = inferCategory(c.subject);
  const modules = inferModules(c.hash);
  return { commit: c, version, type, modules };
});

console.log(`[sync-changelog] Found ${proposals.length} untracked commit(s):`);
for (const p of proposals) {
  console.log(
    `  ${p.commit.short} | ${p.commit.date} | v${p.version} | ${p.type.padEnd(8)} | [${p.modules.join(', ') || 'site'}] ${p.commit.subject}`,
  );
}

if (!doWrite) {
  console.log('\nRun `npm run sync:changelog -- --write` to append draft entries to src/data/changelog.json,');
  console.log('or `npm run sync:changelog -- --ignore <shortHash> --reason "..."` to skip a housekeeping commit.');
  process.exit(0);
}

const existingIds = new Set((doc.entries ?? []).map((e) => e.id));
const existingVersions = new Map((doc.versions ?? []).map((v) => [v.version, v]));

// Append from oldest to newest untracked so newest ends up on top
for (const p of [...proposals].reverse()) {
  if (!existingVersions.has(p.version)) {
    const verMeta = {
      version: p.version,
      anchor: `v-${p.version.replace(/[^a-zA-Z0-9]+/g, '-')}`,
      dateFrom: p.commit.date,
      dateTo: p.commit.date,
      headline: {
        zh: `同步公测 ${p.version} 版本数据与站点更新。`,
        en: `[TODO: translate] Release ${p.version} data sync and site updates.`,
      },
    };
    doc.versions.unshift(verMeta);
    existingVersions.set(p.version, verMeta);
  } else {
    const verMeta = existingVersions.get(p.version);
    if (p.commit.date > verMeta.dateTo) verMeta.dateTo = p.commit.date;
    if (p.commit.date < verMeta.dateFrom) verMeta.dateFrom = p.commit.date;
  }

  let entryId = `${p.commit.date}-${p.commit.short}`;
  let suffix = 2;
  while (existingIds.has(entryId)) {
    entryId = `${p.commit.date}-${p.commit.short}-${suffix++}`;
  }
  existingIds.add(entryId);

  const cleanZh = sanitizeDraftText(p.commit.subject);
  doc.entries.unshift({
    id: entryId,
    gameVersion: p.version,
    date: p.commit.date,
    type: p.type,
    modules: p.modules,
    title: {
      zh: cleanZh,
      en: `[TODO: translate] ${cleanZh}`,
    },
    summary: {
      zh: cleanZh,
      en: `[TODO: translate] ${cleanZh}`,
    },
    highlights: [],
    commits: [
      {
        hash: p.commit.hash,
        short: p.commit.short,
        committedAt: p.commit.committedAt,
      },
    ],
    draft: true,
  });
}

writeFileSync(changelogPath, JSON.stringify(doc, null, 2) + '\n', 'utf-8');
console.log(
  `\n[sync-changelog] Appended ${proposals.length} draft entry(s) to src/data/changelog.json. Polish zh/en copy and remove "draft": true before building.`,
);
