/**
 * Phase V1 Verification Suite:
 * - Wiki icon & metadata contract on `buildCombatSimEntityCatalog()` (0 missing webp assets)
 * - 7 official Silver Palace elements, 6 identities, 6 persona badges, 21-char resource catalog
 * - Zero undefined `--csim-*` custom properties & required CSS classes present in `combat-simulator.css`
 * - `normalizeSuitItemLevel` migration (legacy 1..15 -> 70; preserves 20/40/60/70)
 * - All combat-sim `.tsx` files <= 1,200 lines & zero sanitization leaks
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  normalizeSuitItemLevel,
  parsePlayerBoxProfileJson,
} from '../src/combat/index.ts';
import {
  formatCharRoleLabel,
  formatElementName,
  formatElementShortBadge,
  formatMacroRoleLabel,
  formatMissingResourceKind,
  formatSearchStageLabel,
  formatShortRejectionReason,
  formatSummonDisplayName,
  resolveSkillIconPath,
} from '../src/components/combat-sim/eventFormatters.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { getCombatSimStrings } from '../src/data/combatSimStrings.ts';

const WIKI_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC_DIR = path.join(WIKI_DIR, 'public');

function assertPublicAssetExists(iconPath: string | null | undefined, label: string): void {
  assert.ok(iconPath && iconPath.startsWith('/icons/'), `${label}: expected /icons/... path, got ${iconPath}`);
  const full = path.join(PUBLIC_DIR, iconPath.replace(/^\/+/, ''));
  assert.ok(existsSync(full), `${label}: asset file missing on disk -> ${iconPath}`);
}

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

test('Phase V1.2: CombatSimEntityCatalog exports verified Wiki icons, elements, identities & 21-char resources', () => {
  const catalog = buildCombatSimEntityCatalog();

  // Sanitization check
  const jsonText = JSON.stringify(catalog);
  const forbidden = [/AOS_1\.0/i, /\/Game\/LogicRes/i, /sub_[0-9A-Fa-f]{6,}/, /0x[0-9A-Fa-f]{5,}/, /\.cpp\b/i, /\.lua\b/i];
  for (const re of forbidden) {
    assert.ok(!re.test(jsonText), `Sanitization leak matched ${re}`);
  }

  // 7 official Silver Palace elements
  assert.equal(catalog.elements?.length, 7);
  const elemZh = catalog.elements!.map((e) => e.names.zh);
  assert.deepEqual(elemZh, ['燃烧', '凝结', '电激', '重力', '辐射', '纯化', '腐化']);
  for (const el of catalog.elements!) {
    assertPublicAssetExists(el.colorIcon, `element ${el.id} colorIcon`);
    assertPublicAssetExists(el.icon, `element ${el.id} icon`);
  }

  // 6 identities & 6 persona badges
  assert.equal(catalog.identities?.length, 6);
  for (const idDef of catalog.identities!) {
    assertPublicAssetExists(idDef.icon, `identity ${idDef.id}`);
  }
  for (let tier = 1; tier <= 6; tier++) {
    const pair = catalog.personaBadges?.[String(tier)];
    assert.ok(pair, `missing persona badge tier ${tier}`);
    assertPublicAssetExists(pair.normal, `personaBadge ${tier} normal`);
    assertPublicAssetExists(pair.selected, `personaBadge ${tier} selected`);
  }

  // 21 characters: avatar, hudBust, portrait, skillIcons, characterResources
  assert.equal(catalog.characters.length, 21);
  const seenMotives = new Set<number>();
  for (const ch of catalog.characters) {
    assertPublicAssetExists(ch.avatar, `char ${ch.characterId} avatar`);
    assertPublicAssetExists(ch.hudBust, `char ${ch.characterId} hudBust`);
    assertPublicAssetExists(ch.portrait, `char ${ch.characterId} portrait`);
    assert.ok(typeof ch.identityId === 'number', `char ${ch.characterId} missing identityId`);
    for (const skType of [1, 2, 3, 4, 6]) {
      assertPublicAssetExists(ch.skillIcons?.[skType], `char ${ch.characterId} skillIcon ${skType}`);
    }
    const resList = catalog.characterResources?.[ch.characterId];
    assert.ok(resList && resList.length > 0, `char ${ch.characterId} missing characterResources`);
    for (const r of resList) {
      assert.ok(r.names.zh.trim().length > 0 && r.names.en.trim().length > 0);
    }
    for (const m of ch.motives) {
      if (seenMotives.has(m.motiveId)) continue;
      seenMotives.add(m.motiveId);
      assertPublicAssetExists(m.icon, `motive ${m.motiveId} icon`);
      assertPublicAssetExists(m.surface, `motive ${m.motiveId} surface`);
    }
  }
  assert.equal(seenMotives.size, 72);

  // Enemies: all non-dummy enemies have verified icons
  const realEnemies = catalog.enemies.filter((e) => !e.isCustomDummy);
  assert.ok(realEnemies.length >= 12);
  for (const en of realEnemies) {
    assertPublicAssetExists(en.icon, `enemy ${en.enemyId} icon`);
  }

  // Equipment: 16 suits, 29 mainGroups, 64 subIconsByKey
  assert.equal(catalog.equipment.suits.length, 16);
  for (const su of catalog.equipment.suits) {
    assertPublicAssetExists(su.icon, `suit ${su.suitId} icon`);
  }
  assert.equal(Object.keys(catalog.equipment.subIconsByKey ?? {}).length, 64);
  for (const [k, icon] of Object.entries(catalog.equipment.subIconsByKey ?? {})) {
    assertPublicAssetExists(icon, `subIcon ${k}`);
  }
  for (const mg of catalog.equipment.mainGroups) {
    assertPublicAssetExists(mg.icon, `mainGroup ${mg.key} icon`);
  }
  // Core attributes have icons
  for (const attrKey of ['ATK', 'MAXHP', 'DEF', 'ATK_CriticalChance', 'ATK_CriticalDamage', 'ATK_FireDamage_Add_Rate']) {
    assertPublicAssetExists(catalog.equipment.attrLabels?.[attrKey]?.icon, `attrLabel ${attrKey}`);
  }

  // Reactor: 21 catalysts + 8 gemTypes
  assert.equal(catalog.reactor.catalysts.length, 21);
  assert.equal(catalog.reactor.gemTypes?.length, 8);
  for (const gt of catalog.reactor.gemTypes!) {
    assertPublicAssetExists(gt.icon, `reactor gemType ${gt.id}`);
  }
});

test('Phase V1.1: combat-simulator.css has zero undefined --csim-* vars & defines required classes', () => {
  const css = readFileSync(path.join(WIKI_DIR, 'src', 'styles', 'pages', 'combat-simulator.css'), 'utf-8');
  const undefinedVars = [...css.matchAll(/var\((--csim-[a-zA-Z0-9_-]+)/g)]
    .map((m) => m[1]!)
    .filter((v) => !css.includes(`${v}:`));
  assert.deepEqual(undefinedVars, [], `Undefined CSS variables found: ${undefinedVars.join(', ')}`);

  for (const cls of [
    '.csim-select',
    '.csim-badge--crimson',
    '.csim-btn--danger',
    '.csim-check-row',
    '.csim-toolbar-card',
    '.csim-disclosure-chevron',
    '.csim-entity-icon',
    '.csim-mono-plate',
    '.csim-elem-badge',
    '.csim-rarity-stars',
    '.csim-res-gauge',
    '.csim-picker-modal',
  ]) {
    assert.ok(css.includes(cls), `Missing required CSS class: ${cls}`);
  }
});

test('Phase V1.3: normalizeSuitItemLevel migrates legacy 1..15 saves to Lv.70 and preserves 20/40/60/70', () => {
  assert.equal(normalizeSuitItemLevel(15), 70);
  assert.equal(normalizeSuitItemLevel(1), 70);
  assert.equal(normalizeSuitItemLevel(20), 20);
  assert.equal(normalizeSuitItemLevel(40), 40);
  assert.equal(normalizeSuitItemLevel(60), 60);
  assert.equal(normalizeSuitItemLevel(70), 70);
  assert.equal(normalizeSuitItemLevel(undefined), 70);

  const parsed = parsePlayerBoxProfileJson(
    JSON.stringify({
      id: 'legacy_1',
      name: 'Legacy Box',
      box: {
        mode: 'quick',
        characters: {},
        quickEquip: { ownedSuitIds: [1], suitRarity: 5, suitItemLevel: 15, suitRefineLevel: 3 },
      },
    }),
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.profile?.box.quickEquip.suitItemLevel, 70);
});

test('Phase V1: All combat-sim TSX files remain <= 1,200 lines', () => {
  const uiDir = path.join(WIKI_DIR, 'src', 'components', 'combat-sim');
  const files = collectTsxFiles(uiDir);
  const offenders: string[] = [];
  for (const f of files) {
    const lines = readFileSync(f, 'utf-8').split(/\r?\n/).length;
    if (lines > 1200) offenders.push(`${path.relative(uiDir, f)} (${lines})`);
  }
  assert.deepEqual(offenders, [], `TSX files exceeding 1,200 lines: ${offenders.join(', ')}`);
});

test('Phase V4: Canvas/Secondary-view formatters localize summons, gates, roles, stages & skill icons cleanly', () => {
  const catalog = buildCombatSimEntityCatalog();
  const zhStrings = getCombatSimStrings('zh');
  const enStrings = getCombatSimStrings('en');

  // Summon IDs map cleanly without leaking raw English identifiers
  for (const sid of [
    'Cynthia_SlingFlyer_Red',
    'Bentham_Enforcer01',
    'AshleyFireRing',
    'RosyFlower',
    'Skink_Dart_04',
    'Susan_ChargeE',
    'Grimm_Focus_02',
    'Argos_BuffArea_EnhancedE',
  ]) {
    const zhName = formatSummonDisplayName(sid, 'zh');
    const enName = formatSummonDisplayName(sid, 'en');
    assert.ok(/[\u4e00-\u9fff]/.test(zhName), `Expected Chinese summon label for ${sid}, got ${zhName}`);
    assert.ok(!zhName.includes('_') && !enName.includes('_'), `Raw underscore leaked for ${sid}: ${zhName} / ${enName}`);
  }

  // Rejection reasons never leak raw GATE_ / SWITCH_ codes
  for (const code of [
    'GATE_CANCEL_DENIED',
    'GATE_INOPERABLE',
    'GATE_COOLDOWN_ACTIVE',
    'GATE_ULTIMATE_LIQUID_INSUFFICIENT',
    'GATE_REACTOR_ENERGY_INSUFFICIENT',
    'SWITCH_COOLDOWN_ACTIVE',
  ]) {
    const zhShort = formatShortRejectionReason(code, zhStrings, 'zh');
    const enShort = formatShortRejectionReason(code, enStrings, 'en');
    assert.ok(!zhShort.includes('GATE_') && !enShort.includes('GATE_'), `Leaked GATE_ for ${code}`);
    assert.ok(/[\u4e00-\u9fff]/.test(zhShort), `Expected Chinese rejection for ${code}, got ${zhShort}`);
  }

  // Official element short badges & official EN names
  assert.deepEqual(
    ['Fire', 'Ice', 'Thunder', 'Gravity', 'Radiation', 'Silver', 'BlackIron'].map((e) =>
      formatElementShortBadge(e, 'zh'),
    ),
    ['燃', '凝', '电', '重', '辐', '纯', '腐'],
  );
  assert.deepEqual(
    ['Fire', 'Ice', 'Thunder', 'Gravity', 'Radiation', 'Silver', 'BlackIron'].map((e) =>
      formatElementName(e, 'en'),
    ),
    ['Ignis', 'Glacies', 'Fulmen', 'Gravitas', 'Radiatio', 'Alba', 'Ferrugo'],
  );

  // Macro roles, char roles, search stages & missing resource kinds localized
  assert.equal(formatMacroRoleLabel('opener', 'zh'), '起手');
  assert.equal(formatMacroRoleLabel('assist_chain', 'zh'), '进攻辅助链');
  assert.equal(formatCharRoleLabel('sustain', 'zh'), '生存');
  assert.equal(formatSearchStageLabel('compacting', 'zh'), '60FPS 压榨');
  assert.equal(formatMissingResourceKind('PermanentLiquid', 'zh'), '绝技充能');

  // Every character resolves a verified skill icon for its skills
  for (const ch of catalog.characters) {
    assert.ok(ch.skills.length > 0);
    const skIcon = resolveSkillIconPath(ch, ch.skills[0]!.skillId);
    assertPublicAssetExists(skIcon, `resolveSkillIconPath ${ch.characterId}/${ch.skills[0]!.skillId}`);
  }

  // AnalyticsPanel responsibility convergence: no duplicate OptimizerPanel import
  const analyticsSrc = readFileSync(
    path.join(WIKI_DIR, 'src', 'components', 'combat-sim', 'AnalyticsPanel.tsx'),
    'utf-8',
  );
  assert.ok(!analyticsSrc.includes('OptimizerPanel'), 'AnalyticsPanel must not duplicate OptimizerPanel');
});
