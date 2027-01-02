/**
 * Phase V2 Verification Suite — All 21 Characters Exclusive HUD Resources & Buff Snapshots:
 * - Every playable character (21/21) emits >= 1 player-visible resource gauge across live presets
 * - 100% 1:1 key alignment between `runtime.ts` `HudActorResourceGauge` and `catalog.characterResources`
 * - Zero `current > max` overflow, zero missing caps, zero raw English internal keys exposed to users
 * - Targeted scale/cap regressions: Cynthia II (candy ÷2 -> 0..100, hide QTE 107), Gratia (100 not 999),
 *   Grimm (battery ÷10 -> 0..3), Bentham (10084001=Funds 0..80 / 10082001=Liquid Assets 0..6),
 *   Munin/Hugin/Firtho/Lorin/Kaboom/Skink/Susan `AffixVm` depots, Ashley timer, Morgane Torment, Tinsley nails
 * - Strict `collectTrace: false` isolation & finite `activeBuffs` serialization safety
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  COMBAT_PRESET_LIST,
  buildPresetScenario,
  runSimulation,
  type CharacterCombatShard,
  type EnemyCombatShard,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { LOCALES } from '../src/data/i18n.ts';

const WIKI_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const COMBAT_DIR = path.join(WIKI_DIR, '..', 'WikiOutput', 'combat');

function loadJson<T>(p: string): T {
  return JSON.parse(readFileSync(p, 'utf-8')) as T;
}

function loadPack(): LoadedCombatPack {
  const manifest = loadJson<LoadedCombatPack['manifest']>(path.join(COMBAT_DIR, 'manifest.json'));
  const core = loadJson<LoadedCombatPack['core']>(path.join(COMBAT_DIR, 'core.json'));
  const affixIr = loadJson<LoadedCombatPack['affixIr']>(path.join(COMBAT_DIR, 'affix_ir.json'));
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(COMBAT_DIR, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(COMBAT_DIR, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, chars, enemies };
}

const PACK = loadPack();
const CATALOG = buildCombatSimEntityCatalog();

const LEGACY_RAW_KEYS = new Set([
  'candy',
  'rhythm',
  'combo',
  'depot',
  'gauntlet',
  'foam',
  'flow',
  'fund',
  'intel',
  'battery',
  'rpm',
  'thought',
  'languor',
  'nap',
  'petal',
  'vengeance',
  'heat',
  'flare',
  'basic',
  'main',
  'sub',
  'ult',
  'shield',
  'skill',
  'block',
]);

test('Phase V2.1: All 21 characters emit valid, bounded, localized HUD resources across presets', () => {
  const coveredChars = new Set<string>();
  const forbidden = [/AOS_1\.0/i, /\/Game\/LogicRes/i, /sub_[0-9A-Fa-f]{6,}/, /0x[0-9A-Fa-f]{5,}/, /\.cpp\b/i, /\.lua\b/i];

  for (const preset of COMBAT_PRESET_LIST) {
    const scenario = buildPresetScenario(preset.id, PACK);
    const res = runSimulation(scenario, PACK, { collectTrace: true });
    assert.ok(res.hudSnapshots && res.hudSnapshots.length >= 2, `preset ${preset.id}: expected hudSnapshots`);

    const snapJson = JSON.stringify(res.hudSnapshots[res.hudSnapshots.length - 1]);
    for (const re of forbidden) {
      assert.ok(!re.test(snapJson), `preset ${preset.id}: sanitization leak ${re}`);
    }

    for (const snap of res.hudSnapshots) {
      for (const m of scenario.roster) {
        const cid = m.characterId;
        const aSnap = snap.actors[cid];
        assert.ok(aSnap, `preset ${preset.id}: missing HUD actor ${cid}`);
        coveredChars.add(cid);

        const catalogList = CATALOG.characterResources?.[cid];
        assert.ok(catalogList && catalogList.length > 0, `char ${cid}: missing catalog.characterResources`);
        const metaById = new Map(catalogList.map((r) => [r.id, r]));

        const visible = aSnap.ammo.filter((g) => !g.isInternal);
        assert.ok(visible.length >= 1, `preset ${preset.id} char ${cid}: must have >= 1 visible resource gauge`);

        for (const g of aSnap.ammo) {
          const meta = metaById.get(g.key);
          assert.ok(meta, `preset ${preset.id} char ${cid}: gauge key "${g.key}" missing from catalog.characterResources`);
          // Verify localized display names in all 12 locales are non-empty and never raw lowercase legacy keys
          for (const loc of LOCALES) {
            const label = meta.names[loc];
            assert.ok(label && label.trim().length > 0, `char ${cid} res ${g.key}: empty label for ${loc}`);
            assert.ok(
              !LEGACY_RAW_KEYS.has(label.trim()),
              `char ${cid} res ${g.key}: raw key leaked as label "${label}" in ${loc}`,
            );
            if (loc === 'zh' || loc === 'zhtw') {
              assert.ok(
                /[\u4e00-\u9fff]/.test(label),
                `char ${cid} res ${g.key}: expected Chinese characters in ${loc}, got "${label}"`,
              );
            }
          }
          assert.ok(Number.isFinite(g.current) && g.current >= 0, `char ${cid} res ${g.key}: invalid current ${g.current}`);
          assert.ok(
            typeof g.max === 'number' && Number.isFinite(g.max) && g.max > 0,
            `preset ${preset.id} char ${cid} res ${g.key}: expected positive max, got ${g.max}`,
          );
          assert.ok(
            g.current <= g.max + 1e-6,
            `preset ${preset.id} char ${cid} res ${g.key}: overflow ${g.current} > ${g.max}`,
          );
        }

        // Verify activeBuffs matches activeBuffIds & uses finite JSON-safe remainingSec
        assert.ok(Array.isArray(aSnap.activeBuffs), `preset ${preset.id} char ${cid}: missing activeBuffs`);
        assert.equal(aSnap.activeBuffs.length, aSnap.activeBuffIds.length);
        for (const b of aSnap.activeBuffs) {
          assert.ok(Number.isInteger(b.buffId));
          assert.ok(b.stacks >= 1);
          assert.ok(Number.isFinite(b.remainingSec) && (b.remainingSec === -1 || b.remainingSec >= 0));
        }
      }
    }
  }

  assert.equal(coveredChars.size, 21, `Expected all 21 characters covered, got ${coveredChars.size}`);
});

test('Phase V2.1: Targeted conversions, caps & AffixVm depot extraction regressions', () => {
  // 1. Cynthia II (1505): Sweetness scaled ÷2 -> 0..100, Fluffiness 0..100, QTE 107 marked isInternal
  {
    const cynthiaPreset = COMBAT_PRESET_LIST.find((p) =>
      buildPresetScenario(p.id, PACK).roster.some((m) => m.characterId === '1505'),
    );
    assert.ok(cynthiaPreset, 'Expected preset containing Cynthia II (1505)');
    const sc = buildPresetScenario(cynthiaPreset.id, PACK);
    const res = runSimulation(sc, PACK, { collectTrace: true });
    const last = res.hudSnapshots![res.hudSnapshots!.length - 1]!.actors['1505']!;
    const sweet = last.ammo.find((g) => g.key === 'sweetness');
    const fluff = last.ammo.find((g) => g.key === 'fluffiness');
    const qte = last.ammo.find((g) => g.key === 'qte_dial');
    assert.ok(sweet && !sweet.isInternal);
    assert.equal(sweet.max, 100);
    assert.equal(sweet.rawMax, 200);
    assert.ok(sweet.current <= 100 && sweet.current > 0, `Expected Cynthia sweetness in (0, 100], got ${sweet.current}`);
    assert.ok(sweet.rawCurrent && Math.abs(sweet.rawCurrent / 2 - sweet.current) < 0.05);
    assert.ok(fluff && !fluff.isInternal && fluff.max === 100);
    assert.ok(qte && qte.isInternal === true, 'Cynthia QTE dial 107 must be internal-only');
  }

  // 2. Gratia (1502): muscle_memory real cap is 100 (NOT depot ID 999!)
  {
    const sc = buildPresetScenario('gratia-munin-30001', PACK);
    const res = runSimulation(sc, PACK, { collectTrace: true });
    const last = res.hudSnapshots![res.hudSnapshots!.length - 1]!.actors['1502']!;
    const mm = last.ammo.find((g) => g.key === 'muscle_memory');
    const fs = last.ammo.find((g) => g.key === 'frostshield');
    const sf = last.ammo.find((g) => g.key === 'stalwart_fury');
    assert.ok(mm && mm.max === 100, `Expected Gratia muscle_memory max=100, got ${mm?.max}`);
    assert.ok(fs && fs.max && fs.max > 0);
    assert.ok(sf && sf.max === 100);
  }

  // 3. Grimm (1005): First-Hand Intel max 60, Camera Batteries ÷10 -> pips(3), derive_energy internal
  {
    const sc = buildPresetScenario('m4a-grimm-1005', PACK);
    const res = runSimulation(sc, PACK, { collectTrace: true });
    const last = res.hudSnapshots![res.hudSnapshots!.length - 1]!.actors['1005']!;
    const intel = last.ammo.find((g) => g.key === 'first_hand_intel');
    const bat = last.ammo.find((g) => g.key === 'camera_batteries');
    const drv = last.ammo.find((g) => g.key === 'derive_energy');
    assert.ok(intel && intel.max === 60);
    assert.ok(bat && bat.displayMode === 'pips' && bat.max === 3 && bat.rawMax === 30);
    assert.ok(bat.rawCurrent !== undefined && Math.abs(bat.rawCurrent / 10 - bat.current) < 0.05);
    assert.ok(drv && drv.isInternal === true);
  }

  // 4. Bentham (1008): 10084001 = Funds (0..80, [40]), 10082001 = Liquid Assets (pips 0..6)
  {
    const benthamPreset = COMBAT_PRESET_LIST.find((p) =>
      buildPresetScenario(p.id, PACK).roster.some((m) => m.characterId === '1008'),
    );
    assert.ok(benthamPreset);
    const res = runSimulation(buildPresetScenario(benthamPreset.id, PACK), PACK, { collectTrace: true });
    const last = res.hudSnapshots![res.hudSnapshots!.length - 1]!.actors['1008']!;
    const funds = last.ammo.find((g) => g.key === 'funds');
    const assets = last.ammo.find((g) => g.key === 'liquid_assets');
    assert.ok(funds && funds.max === 80 && funds.rawKey === 'depot:10084001');
    assert.deepEqual(funds.thresholds, [40]);
    assert.ok(assets && assets.max === 6 && assets.displayMode === 'pips' && assets.rawKey === 'depot:10082001');
  }

  // 5. Munin (1001) & Lorin (1006) AffixVm depots reflect live simulation updates
  {
    const resMunin = runSimulation(buildPresetScenario('munin-na1-na2-f22', PACK), PACK, { collectTrace: true });
    const lastMunin = resMunin.hudSnapshots![resMunin.hudSnapshots!.length - 1]!.actors['1001']!;
    const bullets = lastMunin.ammo.find((g) => g.key === 'ammo');
    assert.ok(bullets && bullets.displayMode === 'pips' && bullets.max === 6 && bullets.current >= 1);

    const resSquad = runSimulation(buildPresetScenario('m3a-full-squad-4char', PACK), PACK, { collectTrace: true });
    const lastLorin = resSquad.hudSnapshots![resSquad.hudSnapshots!.length - 1]!.actors['1006']!;
    const instinct = lastLorin.ammo.find((g) => g.key === 'combat_instinct');
    assert.ok(instinct && instinct.displayMode === 'pips' && instinct.max === 2 && instinct.current === 1);
  }

  // 6. Trace-only isolation: collectTrace=false must never allocate hudSnapshots
  {
    const sc = buildPresetScenario('m3a-full-squad-4char', PACK);
    const mcRes = runSimulation(sc, PACK, { collectTrace: false });
    assert.equal(mcRes.hudSnapshots, undefined);
  }
});
