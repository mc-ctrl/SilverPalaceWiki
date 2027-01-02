import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  SHARE_CODE_PREFIX,
  applyDeepLinkToScenario,
  auditCuratedRotationsPack,
  buildPresetScenario,
  computeSquadInvestmentCost,
  decodeScenarioFromShareCode,
  encodeScenarioToShareCode,
  formatCommunityShorthandText,
  formatInvestmentCostLabel,
  investmentLookupFromPack,
  parseCombatDeepLinkUrl,
  runSimulation,
  validateScenario,
  type CombatScenario,
  type CuratedRotationsPack,
} from '../src/combat/index.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WIKI_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WIKI_ROOT, '..');
const CURATED_PATH = path.join(REPO_ROOT, 'WikiOutput', 'combat', 'curated_rotations.json');
const CLI_PATH = path.join(WIKI_ROOT, 'scripts', 'combat-cli.ts');

const FORBIDDEN_LEAK_RE =
  /0x[0-9a-f]{4,}|sub_[0-9a-f]+|dword_|DT_|Pyscripts|\.cpp|\.py|\bIDA\b/i;

const pack = loadCombatPackFromDisk();

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectTsxFiles(full));
    else if (name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

// ── D1: Investment Cost (Gold) & Community Shorthand ─────────────────────────

test('Phase D1: Squad investment cost classifies F2P, Standard, and Limited gold accurately', () => {
  const lookup = investmentLookupFromPack(pack);
  const base = buildPresetScenario('munin-na1-na2-f22', pack);

  // 1. Protagonist 1001 + 4★ units + 4★ motive => strictly 0 gold
  const f2pScenario: CombatScenario = {
    ...base,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 6,
        skillLevels: { basic: 1 },
        motive: { motiveId: 12041001, level: 80, breakLevel: 6, refineLevel: 5 },
      },
      { characterId: '1006', level: 80, constellation: 6, skillLevels: { basic: 1 } },
    ],
  };
  const f2pCost = computeSquadInvestmentCost(f2pScenario, lookup);
  assert.equal(f2pCost.totalGold, 0);
  assert.equal(f2pCost.limitedGold, 0);
  assert.equal(f2pCost.standardGold, 0);
  assert.equal(formatInvestmentCostLabel(f2pCost, 'zh'), '0金（限定0/常驻0）');

  // 2. Limited 5★ 1501 C1 (2 Ltd) + signature 5★ motive 12053002 R2 (2 Ltd)
  //  + Standard 5★ 1502 C0 (1 Std) + standard 5★ motive 12052001 R1 (1 Std)
  //  => 6 Total (4 Limited / 2 Standard)
  const mixedScenario: CombatScenario = {
    ...base,
    roster: [
      {
        characterId: '1501',
        level: 80,
        constellation: 1,
        skillLevels: { basic: 1 },
        motive: { motiveId: 12053002, level: 80, breakLevel: 6, refineLevel: 2 },
      },
      {
        characterId: '1502',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        motive: { motiveId: 12052001, level: 80, breakLevel: 6, refineLevel: 1 },
      },
    ],
  };
  const mixedCost = computeSquadInvestmentCost(mixedScenario, lookup);
  assert.equal(mixedCost.totalGold, 6);
  assert.equal(mixedCost.limitedGold, 4);
  assert.equal(mixedCost.standardGold, 2);
  assert.equal(mixedCost.characterGold, 3);
  assert.equal(mixedCost.motiveGold, 3);
});

test('Phase D1: Community shorthand formatter outputs readable header, arrow chain, and share code', () => {
  const base = buildPresetScenario('munin-na1-na2-f22', pack);
  const res = runSimulation(base, pack);
  const cost = computeSquadInvestmentCost(base, investmentLookupFromPack(pack));
  const text = formatCommunityShorthandText(
    base,
    res.metrics,
    cost,
    {
      charName: (cid) => (cid === '1001' ? '雾宁' : cid),
      skillShortName: (_cid, sid) => (sid === '10011011' ? '普攻1' : '普攻2'),
      stageOrEnemyName: () => 'Lv80首领木桩',
    },
    { locale: 'zh', shareCode: 'SP1-DEMO123', commandOutcomes: res.commandOutcomes },
  );
  assert.match(text, /【白银之城排轴】雾宁/);
  assert.match(text, /0金（限定0\/常驻0）/);
  assert.match(text, /\[雾宁\] 普攻1·普攻2/);
  assert.match(text, /分享码：SP1-DEMO123/);
  assert.equal(FORBIDDEN_LEAK_RE.test(text), false);
});

// ── D2: SP1- Share Code Roundtrip & Static Curated Plaza 5/5 Audit ──────────

test('Phase D2: Compact SP1- share code roundtrips losslessly with identical trace fingerprint', async () => {
  const base = buildPresetScenario('munin-na1-na2-f22', pack);
  const code = await encodeScenarioToShareCode(base);
  assert.ok(code.startsWith(SHARE_CODE_PREFIX), `Expected SP1- prefix, got ${code.slice(0, 12)}`);

  const decoded = await decodeScenarioFromShareCode(code, pack.manifest.packHash);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.packHashMismatch, false);

  const origRun = runSimulation(base, pack);
  const decRun = runSimulation(decoded.scenario, pack);
  assert.equal(decRun.fingerprint, origRun.fingerprint);
  assert.equal(decRun.metrics.totalPopupDamage, origRun.metrics.totalPopupDamage);
});

test('Phase D2: Static curated_rotations.json passes 100% live engine audit with zero leak patterns', () => {
  const rawText = readFileSync(CURATED_PATH, 'utf-8');
  assert.equal(
    FORBIDDEN_LEAK_RE.test(rawText),
    false,
    'curated_rotations.json must not contain forbidden internal strings',
  );
  const curatedPack = JSON.parse(rawText) as CuratedRotationsPack;
  assert.ok(curatedPack.entries.length >= 5, 'Expected at least 5 curated rotation entries');

  const audit = auditCuratedRotationsPack(curatedPack, pack);
  assert.equal(
    audit.ok,
    true,
    `Curated audit failed:\n${JSON.stringify(audit.results.filter((r) => !r.ok), null, 2)}`,
  );
  assert.equal(audit.failed, 0);
  assert.equal(audit.passed, curatedPack.entries.length);

  // Verify coverage across gold tiers, modes, and offensive assist
  assert.ok(
    audit.results.some((r) => r.investmentCost.totalGold === 0),
    'Curated plaza must include a 0-gold F2P entry',
  );
  assert.ok(
    audit.results.some((r) => r.offensiveAssistCompliant === true),
    'Curated plaza must include an Offensive Assist compliant entry',
  );
  assert.ok(
    audit.results.some((r) => r.killed === true && (r.killCombatMs ?? 0) > 0),
    'Curated plaza must include a finite-HP Kill TTK entry',
  );
});

// ── D3: Unified combat-cli.ts Subcommands ────────────────────────────────────

test('Phase D3: combat-cli.ts subcommands (decode, replay, compact, rank-loadout, search, verify-mc, audit-curated)', async () => {
  const runCli = (args: string[]): string =>
    execFileSync(process.execPath, [CLI_PATH, ...args], {
      cwd: WIKI_ROOT,
      encoding: 'utf-8',
      timeout: 30_000,
    });

  // 1. decode (SP1- code)
  const base = buildPresetScenario('munin-na1-na2-f22', pack);
  const spCode = await encodeScenarioToShareCode(base);
  const decodedJson = JSON.parse(runCli(['decode', spCode])) as CombatScenario;
  assert.equal(decodedJson.roster[0]?.characterId, '1001');

  // 2. replay (--format json & --format md)
  const replayJson = JSON.parse(
    runCli(['replay', 'preset:munin-na1-na2-f22', '--format', 'json']),
  ) as { status: string; metrics: { totalPopupDamage: number }; contribution: { actors: unknown[] } };
  assert.equal(replayJson.status, 'ok');
  assert.equal(replayJson.metrics.totalPopupDamage, 200);
  assert.ok(replayJson.contribution.actors.length === 1);

  const replayMd = runCli(['replay', 'preset:munin-na1-na2-f22', '--format', 'md']);
  assert.match(replayMd, /# Silver Palace Combat Replay Report/);
  assert.match(replayMd, /Min Single ER%/);

  // 3. compact
  const compactJson = JSON.parse(
    runCli(['compact', 'preset:munin-na1-na2-f22', '--json']),
  ) as { baselineDamage: number; optimizedDamage: number };
  assert.equal(compactJson.baselineDamage, 200);
  assert.ok(compactJson.optimizedDamage >= 200);

  // 4. rank-loadout
  const rankJson = JSON.parse(
    runCli(['rank-loadout', 'preset:munin-na1-na2-f22', '--char', '1001', '--max-results', '5', '--json']),
  ) as { totalCandidates: number; byCategory: { motive: unknown[]; suit: unknown[] } };
  assert.ok(rankJson.totalCandidates > 0);
  assert.ok(rankJson.byCategory.motive.length > 0);
  assert.ok(rankJson.byCategory.suit.length > 0);

  // 5. search (--mode macro)
  const searchJson = JSON.parse(
    runCli(['search', 'preset:munin-na1-na2-f22', '--mode', 'macro', '--quality', 'fast', '--json']),
  ) as { candidates: unknown[]; bestShareCode: string | null };
  assert.ok(searchJson.candidates.length > 0);
  assert.ok(searchJson.bestShareCode?.startsWith('SP1-'));

  // 6. verify-mc
  const mcJson = JSON.parse(
    runCli(['verify-mc', 'preset:munin-na1-na2-f22', '--iterations', '50', '--json']),
  ) as { iterations: number; meanDamage: number };
  assert.equal(mcJson.iterations, 50);
  assert.ok(mcJson.meanDamage > 0);

  // 7. audit-curated
  const auditJson = JSON.parse(runCli(['audit-curated', '--json'])) as {
    ok: boolean;
    passed: number;
    failed: number;
  };
  assert.equal(auditJson.ok, true);
  assert.equal(auditJson.failed, 0);
  assert.ok(auditJson.passed >= 5);
});

// ── D4: Pure URL Deep-Links, Zero-JS Wiki Isolation & Decision #10 noindex ──

test('Phase D4: Inbound URL deep-link parser & hydrator handle char, enemy, reactor, tab, and #s= precedence', () => {
  // `#s=` strictly takes precedence over query params
  assert.equal(parseCombatDeepLinkUrl('?char=1006&tab=build', '#s=abc123'), null);

  const parsedChar = parseCombatDeepLinkUrl('?char=1006&tab=ranking', '#macros');
  assert.deepEqual(parsedChar, { charId: '1006', tab: 'ranking', anchor: 'macros' });

  const parsedReactor = parseCombatDeepLinkUrl('?reactor=1501:37,38;1001:28&wl=4&tab=build', '');
  assert.deepEqual(parsedReactor, {
    reactorSpec: '1501:37,38;1001:28',
    worldLevel: 4,
    tab: 'build',
  });

  const base = buildPresetScenario('munin-na1-na2-f22', pack);
  const validChars = new Set(Object.keys(pack.chars));
  const validEnemies = new Set(Object.keys(pack.enemies));

  // Hydrate char + enemy and verify full schema validation passes
  const hydrated = applyDeepLinkToScenario(
    base,
    { charId: '1006', enemyId: '71001', tab: 'build' },
    validChars,
    validEnemies,
  );
  assert.equal(hydrated.roster[0]?.characterId, '1006');
  assert.equal(hydrated.enemy.enemyId, '71001');
  const val = validateScenario(hydrated, pack);
  assert.equal(val.ok, true, JSON.stringify(val.issues));

  // Hydrate reactor spec and verify catalyst ID mapping (`21501000 + code`)
  const hydratedRx = applyDeepLinkToScenario(
    base,
    parsedReactor!,
    validChars,
    validEnemies,
  );
  assert.equal(hydratedRx.reactor?.enabled, true);
  assert.deepEqual(hydratedRx.reactor?.equippedByCharacter['1501'], [21501037, 21501038]);
  assert.deepEqual(hydratedRx.reactor?.equippedByCharacter['1001'], [21501028]);
  const valRx = validateScenario(hydratedRx, pack);
  assert.equal(valRx.ok, true, JSON.stringify(valRx.issues));
});

test('Phase D4 Gate: Decision #10 noindex={true} preserved & non-sim Astro components stay pure HTML', () => {
  const simPageSrc = readFileSync(
    path.join(WIKI_ROOT, 'src', 'pages', 'tools', 'combat-simulator.astro'),
    'utf-8',
  );
  assert.match(
    simPageSrc,
    /noindex=\{true\}/,
    'HARD GATE (Decision #10): combat-simulator.astro must keep noindex={true} while P6 capture calibration is pending',
  );

  const charActionsSrc = readFileSync(
    path.join(WIKI_ROOT, 'src', 'components', 'CharacterActionsSection.astro'),
    'utf-8',
  );
  assert.match(charActionsSrc, /\/tools\/combat-simulator\/\?char=\$\{character\.id\}&tab=build/);
  assert.match(charActionsSrc, /\/tools\/combat-simulator\/\?char=\$\{character\.id\}&tab=ranking#macros/);

  const enemyMovesSrc = readFileSync(
    path.join(WIKI_ROOT, 'src', 'components', 'EnemyMovesSection.astro'),
    'utf-8',
  );
  assert.match(enemyMovesSrc, /\/tools\/combat-simulator\/\?enemy=\$\{enemy\.id\}&tab=build/);
});

// ── Structural & 12-Locale Hygiene Gates ────────────────────────────────────

test('Phase D Gate: All combat-sim TSX modules <= 1,200 lines & 12-locale strings clean', () => {
  const tsxFiles = collectTsxFiles(path.join(WIKI_ROOT, 'src', 'components', 'combat-sim'));
  assert.ok(tsxFiles.length >= 30);
  for (const file of tsxFiles) {
    const lineCount = readFileSync(file, 'utf-8').split(/\r?\n/).length;
    assert.ok(
      lineCount <= 1200,
      `${path.relative(WIKI_ROOT, file)} has ${lineCount} lines (cap 1200)`,
    );
  }

  const zh = COMBAT_SIM_STRINGS.zh;
  const extractPlaceholders = (str: string) =>
    [...str.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort().join(',');

  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    for (const [k, zhVal] of Object.entries(zh)) {
      if (typeof zhVal !== 'string') continue;
      const val = (dict as unknown as Record<string, string>)[k];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Empty key ${loc}.${k}`);
      assert.equal(
        extractPlaceholders(val),
        extractPlaceholders(zhVal),
        `Placeholder mismatch on ${loc}.${k}`,
      );
      assert.equal(
        FORBIDDEN_LEAK_RE.test(val),
        false,
        `Forbidden leak pattern in ${loc}.${k}: ${val}`,
      );
    }
  }
});
