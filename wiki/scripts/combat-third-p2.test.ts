/**
 * Silver Palace Combat Simulator — Third Independent Review Stage 3 (P2: C01–C05) Regressions
 *
 * Covers:
 * - C01: Concise 12-locale drawer tab labels, mobile quick summary & collapsible notice strings
 * - C02: In-place resonance row expand/collapse strings & keyboard-accessible data availability
 * - C03: 672/672 Chinese skill labels (0 English-only zh labels), 69/69 preset Buff IDs
 *        annotated (0 '—' unknowns across all 33 presets), persona descriptions & sanitization
 * - C04: Monte Carlo percentile wording (P5/P95 + 90% interval), mcIterations localStorage
 *        persistence, optimizer policy labels, and A/B commandId-only vs actual combat diff split
 * - C05: Zero-damage axis true peak (DMG 0, never DMG 1) & independent-scale readout strings
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  buildPresetScenario,
  buildWorkerRunPayload,
  diffSimulationRuns,
  runSimulation,
  type CombatScenario,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';
import { formatTraceDiffHuman } from '../src/components/combat-sim/eventFormatters.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const CATALOG = buildCombatSimEntityCatalog();

test('C01 & C02: 12-locale drawer tab conciseness, mobile summary & resonance expand strings', () => {
  const en = COMBAT_SIM_STRINGS.en;
  assert.equal(en.tabCommands, 'Rotation');
  assert.equal(en.tabDsl, 'DSL');
  assert.equal(en.tabRoster, 'Roster');
  assert.equal(en.tabEnemy, 'Enemy');

  for (const loc of LOCALES) {
    const s = COMBAT_SIM_STRINGS[loc];
    assert.ok(s.tabCommands.length <= 12, `${loc}.tabCommands too wide: ${s.tabCommands}`);
    assert.ok(s.tabDsl.length <= 10, `${loc}.tabDsl too wide: ${s.tabDsl}`);
    assert.ok(s.tabRoster.length <= 12, `${loc}.tabRoster too wide: ${s.tabRoster}`);
    assert.ok(s.tabEnemy.length <= 12, `${loc}.tabEnemy too wide: ${s.tabEnemy}`);
    assert.ok(s.mobileQuickJumpTimeline.length > 0);
    assert.ok(s.mobileQuickOpenConfig.length > 0);
    assert.ok(s.resExpandBtnFmt.includes('{id}'));
    assert.ok(s.resCollapseBtnFmt.includes('{id}'));
  }

  // Verify mixed resonance preset produces procs with complete 7 blended attacker stats
  const sc = buildPresetScenario('m3c-mixed-resonance-r05', PACK);
  const res = runSimulation(sc, PACK);
  assert.equal(res.status, 'ok');
  assert.ok(res.resonance.procs.length >= 1, 'Expected at least 1 resonance proc');
  const proc = res.resonance.procs[0]!;
  assert.ok(Number.isFinite(proc.blended.atk) && proc.blended.atk > 0);
  assert.ok(Number.isFinite(proc.blended.resCritRateBp));
});

test('C03: 672/672 Chinese skill labels, 100% preset buff coverage annotations & persona data', () => {
  const hanRe = /[\u4e00-\u9fff]/;
  let totalSkills = 0;
  const nonChinese: string[] = [];
  const identicalZhEn: string[] = [];

  for (const ch of CATALOG.characters) {
    assert.equal(ch.whitelisted, true, `Character ${ch.characterId} expected whitelisted`);
    assert.ok(
      ch.constellationTiers.some((t) => Boolean(t.descZh && t.nameZh)),
      `Character ${ch.characterId} should include Wiki persona (constellation) descriptions`,
    );
    for (const sk of ch.skills) {
      totalSkills += 1;
      if (!hanRe.test(sk.labels.zh)) {
        nonChinese.push(`${ch.characterId}:${sk.actionSlug}=${sk.labels.zh}`);
      }
      if (sk.labels.zh === sk.labels.en) {
        identicalZhEn.push(`${ch.characterId}:${sk.actionSlug}=${sk.labels.zh}`);
      }
    }
  }

  assert.equal(totalSkills, 672, `Expected 672 selectable skills, got ${totalSkills}`);
  assert.deepEqual(nonChinese, [], `Found Chinese skill labels without Han characters: ${nonChinese.slice(0, 10).join(', ')}`);
  assert.deepEqual(identicalZhEn, [], `Found identical zh/en skill labels: ${identicalZhEn.slice(0, 10).join(', ')}`);

  // Verify ALL buff IDs across all 33 presets have non-empty catalog labels (zero '—' unknowns)
  const seenBuffIds = new Set<number>();
  const missingBuffs: number[] = [];
  for (const meta of COMBAT_PRESET_LIST) {
    const sc = buildPresetScenario(meta.id, PACK);
    const res = runSimulation(sc, PACK);
    assert.equal(res.status, 'ok', `Preset ${meta.id} failed`);
    for (const b of res.buffCoverage) {
      seenBuffIds.add(b.buffId);
      const lbl = CATALOG.buffLabels?.[String(b.buffId)];
      if (!lbl || !lbl.zh.trim() || !lbl.en.trim()) {
        if (!missingBuffs.includes(b.buffId)) missingBuffs.push(b.buffId);
      }
    }
  }
  assert.ok(seenBuffIds.size >= 60, `Expected >=60 distinct preset buff IDs, got ${seenBuffIds.size}`);
  assert.deepEqual(missingBuffs, [], `Unannotated buff IDs across 33 presets: ${missingBuffs.join(', ')}`);

  // Spot-check Ashley marker buffs specifically called out in C03
  assert.ok(CATALOG.buffLabels?.['150102']?.zh.includes('淬火'));
  assert.ok(CATALOG.buffLabels?.['1501301']?.zh.includes('蓄力'));

  // Verify fallback wording for any future unannotated buff ID is explicit ("用途待核对"), never "—"
  assert.equal(COMBAT_SIM_STRINGS.zh.buffEffectPending, '用途待核对');
  assert.equal(COMBAT_SIM_STRINGS.en.buffEffectPending, 'Effect pending verification');
});

test('C04: Monte Carlo percentile wording & mcIterations localStorage persistence', () => {
  const zh = COMBAT_SIM_STRINGS.zh;
  const en = COMBAT_SIM_STRINGS.en;

  assert.equal(zh.rngMonteCarlo, '蒙特卡洛');
  assert.equal(en.rngMonteCarlo, 'Monte Carlo');
  assert.ok(!zh.rngMonteCarlo.includes('1,000'));
  assert.ok(!en.rngMonteCarlo.includes('1,000'));

  assert.ok(zh.mcP5.includes('第 5 百分位'));
  assert.ok(zh.mcP95.includes('第 95 百分位'));
  assert.ok(!zh.mcP5.includes('保底') && !zh.mcP95.includes('上限'));
  assert.ok(en.mcP5.includes('5th Percentile'));
  assert.ok(en.mcP95.includes('95th Percentile'));
  assert.ok(zh.mcQuantileNoteFmt.includes('90%') && zh.mcQuantileNoteFmt.includes('{min}') && zh.mcQuantileNoteFmt.includes('{max}'));
  assert.ok(zh.optScorePolicyTag.includes('期望暴击'));
  assert.ok(zh.optTopPreviewBannerFmt.includes('预览 B') && zh.optTopPreviewBannerFmt.includes('主轴 A'));

  // Verify localStorage persistence of mcIterations across fresh store instances
  const mem = new Map<string, string>();
  const prevStorage = (globalThis as Record<string, unknown>).localStorage;
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
    clear: () => mem.clear(),
  };
  try {
    const storeA = createCombatWorkbenchStore();
    assert.equal(storeA.mcIterations.value, 1000);
    storeA.setMcIterations(5000);
    assert.equal(storeA.mcIterations.value, 5000);
    storeA.dispose();

    const storeB = createCombatWorkbenchStore();
    assert.equal(storeB.mcIterations.value, 5000, 'mcIterations=5000 must persist across reload');
    storeB.setMcIterations(1000);
    storeB.dispose();

    const storeC = createCombatWorkbenchStore();
    assert.equal(storeC.mcIterations.value, 1000);
    storeC.dispose();
  } finally {
    if (prevStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else (globalThis as Record<string, unknown>).localStorage = prevStorage;
  }
});

test('C04: diffSimulationRuns separates auto-generated commandId changes from actual combat divergence', () => {
  const baseSc = buildPresetScenario('munin-na1-na2-f22', PACK);
  const idMap = new Map(baseSc.commands.map((c, idx) => [c.id, `opt_auto_${idx + 1}`]));
  const renamedOnlySc: CombatScenario = {
    ...baseSc,
    commands: baseSc.commands.map((c) => ({
      ...c,
      id: idMap.get(c.id)!,
      anchor:
        c.anchor.type === 'relative'
          ? { ...c.anchor, afterCmdId: idMap.get(c.anchor.afterCmdId) ?? c.anchor.afterCmdId }
          : c.anchor,
    })),
  };

  const rBase = runSimulation(baseSc, PACK, { collectTrace: true });
  const rRenamed = runSimulation(renamedOnlySc, PACK, { collectTrace: true });
  const diffSame = diffSimulationRuns(rBase, rRenamed);
  assert.equal(diffSame.equal, false);
  assert.equal(diffSame.diffKind, 'event');
  assert.equal(diffSame.diffField, 'commandId');
  assert.equal(diffSame.firstCombatDiffKind, 'identical');

  const fmtSame = formatTraceDiffHuman(diffSame, {
    locale: 'zh',
    strings: COMBAT_SIM_STRINGS.zh,
    catalog: CATALOG,
    scenario: renamedOnlySc,
  });
  assert.equal(diffSame.firstDiffRightSeq, 2);
  assert.ok(fmtSame.commandIdOnlyNote?.includes(`#${diffSame.firstDiffRightSeq}`));
  assert.equal(fmtSame.jumpSeq, null);
  assert.ok(fmtSame.summaryText.includes('实际战斗事件与结算完全一致'));

  // Now append an extra 4th command (like Beam Search candidate with regenerated IDs)
  const lastOptId = renamedOnlySc.commands[renamedOnlySc.commands.length - 1]!.id;
  const extendedSc: CombatScenario = {
    ...renamedOnlySc,
    commands: [
      ...renamedOnlySc.commands,
      {
        id: 'opt_auto_4',
        characterId: '1001',
        skillId: '10011041',
        anchor: { type: 'relative', afterCmdId: lastOptId, localFrame: 24 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const rExt = runSimulation(extendedSc, PACK, { collectTrace: true });
  const diffExt = diffSimulationRuns(rBase, rExt);
  assert.equal(diffExt.diffField, 'commandId');
  assert.ok(
    diffExt.firstCombatDiffKind === 'event' || diffExt.firstCombatDiffKind === 'trace_length',
    `Expected real combat diff kind, got ${diffExt.firstCombatDiffKind}`,
  );
  assert.ok(
    (diffExt.firstCombatDiffRightSeq ?? 0) > 1,
    `Expected combat divergence seq > 1, got ${diffExt.firstCombatDiffRightSeq}`,
  );

  const fmtExt = formatTraceDiffHuman(diffExt, {
    locale: 'zh',
    strings: COMBAT_SIM_STRINGS.zh,
    catalog: CATALOG,
    scenario: extendedSc,
  });
  assert.ok(fmtExt.commandIdOnlyNote?.includes(`#${diffExt.firstDiffRightSeq}`));
  assert.equal(fmtExt.jumpSeq, diffExt.firstCombatDiffRightSeq);
  assert.ok(fmtExt.summaryText.includes(`#${fmtExt.jumpSeq}`));
});

test('C05: Zero-damage rotation reports exact 0 peak on telemetry columns (never clamped to 1)', () => {
  const sc = buildPresetScenario('m3a-lorin-strafe-dodge', PACK);
  const res = runSimulation(sc, PACK, { collectTrace: true });
  assert.equal(res.status, 'ok');
  assert.equal(res.metrics.totalPopupDamage, 0);

  const { payload } = buildWorkerRunPayload(1, sc, PACK, res, 1.0);
  let rawPeakDmg = 0;
  for (let i = 0; i < payload.columns.sampleCount; i++) {
    const v = payload.columns.cumDamage[i]!;
    if (v > rawPeakDmg) rawPeakDmg = v;
  }
  assert.equal(rawPeakDmg, 0, `Expected true peak cumDamage 0 on zero-damage preset, got ${rawPeakDmg}`);
  assert.equal(Math.round(rawPeakDmg), 0);
  assert.ok(COMBAT_SIM_STRINGS.zh.canvasIndepScaleTag.includes('独立比例'));
  assert.ok(COMBAT_SIM_STRINGS.en.canvasIndepScaleTag.includes('Indep. Scale'));
});
