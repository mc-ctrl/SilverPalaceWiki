/**
 * Silver Palace Combat Simulator — 1200px @2x PNG Build & Rotation Card Exporter (Phase D1)
 *
 * Pure client-side Canvas 2D renderer (zero backend, zero external libs):
 * - Renders a crisp 1200px CSS / 2400px physical PNG (`DPR = 2`) long-image card
 *   supporting both Dark Obsidian and Light Vellum themes and all 12 Wiki locales.
 * - Computes exact Squad Investment Cost (`Total / Limited / Standard Gold`).
 * - Generates community-ready shorthand text and compact `SP1-...` share codes.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  computeSquadInvestmentCost,
  encodeScenarioToShareCode,
  formatCommunityShorthandText,
  formatInvestmentCostLabel,
  sanitizeScenarioForPublicShare,
  type CombatScenario,
  type SquadInvestmentCost,
  type WorkerRunPayload,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { withBase } from '../../../data/paths';
import {
  formatClockModeShort,
  formatCritPolicyLabel,
  formatRotationModeShort,
  getElementHexColor,
  hexToRgba,
  shadeElementHex,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

const LOGICAL_WIDTH = 1200;
const EXPORT_DPR = 2;

function rarityBorderColor(rarity: number | null | undefined, isLight: boolean): string {
  switch (rarity) {
    case 5: return isLight ? '#b07b1c' : '#e0b35a';
    case 4: return isLight ? '#6e45a5' : '#a87fe0';
    case 3: return isLight ? '#2b6d9e' : '#5da8d9';
    default: return isLight ? '#8e8476' : '#6c6358';
  }
}

function drawMiniIconTile(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  borderColor: string,
  bgColor: string,
  fit: 'cover' | 'contain' = 'cover',
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 4);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.clip();
  if (img) {
    const pad = fit === 'contain' ? 1.5 : 0;
    ctx.drawImage(img, x + pad, y + pad, size - pad * 2, size - pad * 2);
  }
  ctx.restore();
  drawRoundedRect(ctx, x, y, size, size, 4);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.stroke();
}

interface CardPalette {
  readonly bg: string;
  readonly bgSub: string;
  readonly cardBg: string;
  readonly border: string;
  readonly accent: string;
  readonly accentSoft: string;
  readonly text: string;
  readonly muted: string;
  readonly weakFill: string;
  readonly trackBg: string;
}

const DARK_PALETTE: CardPalette = {
  bg: '#11100e',
  bgSub: '#191714',
  cardBg: '#1e1b17',
  border: '#3a3328',
  accent: '#d8b26a',
  accentSoft: 'rgba(216, 178, 106, 0.16)',
  text: '#f3ede2',
  muted: '#a89f91',
  weakFill: 'rgba(216, 178, 106, 0.18)',
  trackBg: '#151310',
};

const LIGHT_PALETTE: CardPalette = {
  bg: '#f4efe6',
  bgSub: '#ebe3d5',
  cardBg: '#fbf8f2',
  border: '#d3c5ad',
  accent: '#9a6e24',
  accentSoft: 'rgba(154, 110, 36, 0.12)',
  text: '#231f1a',
  muted: '#6c6255',
  weakFill: 'rgba(154, 110, 36, 0.16)',
  trackBg: '#e8e0d2',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function loadImageSafe(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => done(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      done(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

function buildLookupFromCatalog(catalog: CombatSimEntityCatalog) {
  const charRarityMap = new Map<string, number>();
  const motiveRarityMap = new Map<number, number>();
  for (const ch of catalog.characters) {
    charRarityMap.set(ch.characterId, ch.rarity ?? 4);
    for (const m of ch.motives) {
      if (!motiveRarityMap.has(m.motiveId)) {
        motiveRarityMap.set(m.motiveId, m.rarity);
      }
    }
  }
  return {
    getCharRarity: (cid: string) => charRarityMap.get(cid) ?? 4,
    getMotiveRarity: (mid: number) => motiveRarityMap.get(mid) ?? 4,
  };
}

function resolveStageOrEnemyName(
  scenario: CombatScenario,
  catalog: CombatSimEntityCatalog,
  locale: CombatWorkbenchStore['locale']['value'],
): string {
  const stId = scenario.environment?.stagePresetId;
  if (stId && catalog.stages) {
    const st = catalog.stages.find((x) => x.id === stId);
    if (st) return st.names[locale] || st.names.zh || stId;
  }
  const en = catalog.enemies.find((e) => e.enemyId === scenario.enemy.enemyId);
  const baseName = en ? en.names[locale] || en.names.zh : scenario.enemy.enemyId;
  return `${baseName} Lv.${scenario.enemy.level}`;
}

export function BuildExportModal({ open, onClose, store, catalog }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>(() => store.theme.value);
  const [includeFooter, setIncludeFooter] = useState<boolean>(true);
  const [shareCode, setShareCode] = useState<string>('');
  const [rendering, setRendering] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'shorthand' | 'code' | 'png' | null>(null);

  const s = store.strings.value;
  const locale = store.locale.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;

  const isZh = locale === 'zh' || locale === 'zhtw';

  const investmentCost: SquadInvestmentCost | null = useMemo(() => {
    if (!sc) return null;
    return computeSquadInvestmentCost(sc, buildLookupFromCatalog(catalog));
  }, [sc, catalog]);

  const nameResolver = useMemo(() => {
    const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
    return {
      charName: (cid: string) => charById.get(cid)?.names[locale] ?? cid,
      skillShortName: (cid: string, skillId: string) => {
        const sk = charById.get(cid)?.skills.find((k) => k.skillId === skillId);
        if (!sk) return skillId;
        const raw = isZh ? sk.labels.zh : sk.labels.en;
        return raw.length > 10 ? `${raw.slice(0, 9)}…` : raw;
      },
      stageOrEnemyName: (scenario: CombatScenario) =>
        resolveStageOrEnemyName(scenario, catalog, locale),
    };
  }, [catalog, locale, isZh]);

  // Dismiss on Escape key (synchronous layout effect for frame-0 reliability)
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  // Compute SP1-... share code asynchronously when modal opens
  useEffect(() => {
    if (!open || !sc) return;
    let alive = true;
    setCardTheme(store.theme.value);
    void encodeScenarioToShareCode(sanitizeScenarioForPublicShare(sc))
      .then((code) => {
        if (alive) setShareCode(code);
      })
      .catch(() => {
        if (alive) setShareCode('');
      });
    return () => {
      alive = false;
    };
  }, [open, sc, store.theme.value]);

  const mcRangeText = useMemo(() => {
    const mc = res?.mcSummary;
    if (!mc) return null;
    return s.exportMcRangeFmt
      .replace('{n}', String(mc.iterations))
      .replace('{p5}', Math.round(mc.p5Dps).toLocaleString())
      .replace('{med}', Math.round(mc.medianDps).toLocaleString())
      .replace('{p95}', Math.round(mc.p95Dps).toLocaleString());
  }, [res, s.exportMcRangeFmt]);

  const shorthandText = useMemo(() => {
    if (!sc || !investmentCost) return '';
    return formatCommunityShorthandText(
      sc,
      res?.status === 'ok' ? res.metrics : null,
      investmentCost,
      nameResolver,
      {
        locale,
        shareCode: shareCode || null,
        mcRangeText: includeFooter ? mcRangeText : null,
        commandOutcomes: res?.status === 'ok' ? res.commandOutcomes : undefined,
      },
    );
  }, [sc, res, investmentCost, nameResolver, locale, shareCode, includeFooter, mcRangeText]);

  // Render crisp 1200px @2x DPR Canvas2D card whenever modal opens or options change
  useEffect(() => {
    if (!open || !sc || !investmentCost) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    setRendering(true);

    const draw = async () => {
      const isLightCard = cardTheme === 'light';
      const pal = isLightCard ? LIGHT_PALETTE : DARK_PALETTE;
      const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
      const elemById = new Map((catalog.elements ?? []).map((el) => [el.id, el]));
      const suitById = new Map(catalog.equipment.suits.map((su) => [su.suitId, su]));
      const mainEquipById = new Map<
        number,
        { readonly name: string; readonly icon: string | null; readonly rarity: number }
      >();
      for (const grp of catalog.equipment.mainGroups) {
        const gName = grp.names[locale] || grp.names.zh;
        for (const [rarKey, v] of Object.entries(grp.variants)) {
          mainEquipById.set(v.equipId, {
            name: gName,
            icon: grp.icon ?? null,
            rarity: Number(rarKey) || 5,
          });
        }
      }
      const catById = new Map(catalog.reactor.catalysts.map((ct) => [ct.id, ct]));

      // Collect & deduplicate all Wiki icons to preload cleanly without tainting canvas
      const relPathsToLoad = new Set<string>();
      const addPath = (p: string | null | undefined) => {
        if (p) relPathsToLoad.add(p);
      };
      const activeEnemy = catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId);
      addPath(activeEnemy?.icon);
      for (const m of sc.roster) {
        const ch = charById.get(m.characterId);
        addPath(ch?.avatar ?? ch?.hudBust);
        const elDef = typeof ch?.elementId === 'number' ? elemById.get(ch.elementId) : undefined;
        addPath(elDef?.colorIcon ?? elDef?.icon);
        if (m.motive) {
          const mot = ch?.motives.find((x) => x.motiveId === m.motive!.motiveId);
          addPath(mot?.icon);
        }
        for (const sl of m.equipment?.subs ?? []) {
          addPath(suitById.get(sl.suitId)?.icon);
        }
        if (m.equipment?.main) {
          addPath(mainEquipById.get(m.equipment.main.equipId)?.icon);
        }
        for (const cid of (sc.reactor?.equippedByCharacter?.[m.characterId] ?? []).slice(0, 3)) {
          addPath(catById.get(cid)?.icon);
        }
      }

      const relPathList = Array.from(relPathsToLoad);
      const loadedImgs = await Promise.all(relPathList.map((rel) => loadImageSafe(withBase(rel))));
      if (cancelled) return;
      const imgByRel = new Map<string, HTMLImageElement | null>();
      const loadedUrls: string[] = [];
      const failedUrls: string[] = [];
      relPathList.forEach((rel, i) => {
        const img = loadedImgs[i] ?? null;
        imgByRel.set(rel, img);
        if (img) loadedUrls.push(rel);
        else failedUrls.push(rel);
      });
      const getImg = (rel: string | null | undefined): HTMLImageElement | null =>
        rel ? imgByRel.get(rel) ?? null : null;
      let drawnIcons = 0;

      // Per-member element-faithful colors (with brightness shade when 2+ share element)
      const elemCounts = new Map<number, number>();
      const memberAccentColors = sc.roster.map((m) => {
        const ch = charById.get(m.characterId);
        const elId = ch?.elementId ?? 0;
        const dupIdx = elemCounts.get(elId) ?? 0;
        elemCounts.set(elId, dupIdx + 1);
        return shadeElementHex(getElementHexColor(ch?.elementId, isLightCard), dupIdx, isLightCard);
      });

      const rosterCount = Math.max(1, sc.roster.length);
      const gridRows = Math.ceil(rosterCount / 2);
      const headerH = 114;
      const kpiH = 88;
      const cardH = 214;
      const cardGap = 16;
      const rosterSectionH = gridRows * cardH + Math.max(0, gridRows - 1) * cardGap;
      const laneH = 32;
      const timelineH = 56 + rosterCount * (laneH + 6) + 18;
      const footerH = includeFooter ? 92 : 44;
      const pad = 28;
      const totalLogicalH =
        pad + headerH + 16 + kpiH + 18 + rosterSectionH + 18 + timelineH + 16 + footerH + pad;

      canvas.width = LOGICAL_WIDTH * EXPORT_DPR;
      canvas.height = totalLogicalH * EXPORT_DPR;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const textChecks: Array<{
        slot: string;
        original: string;
        rendered: string;
        truncated: boolean;
        measuredWidth: number;
        maxWidth: number;
      }> = [];
      const fitText = (slot: string, text: string, maxWidth: number): string => {
        const measuredWidth = Math.round(ctx.measureText(text).width * 10) / 10;
        const rendered = truncateText(ctx, text, maxWidth);
        textChecks.push({
          slot,
          original: text,
          rendered,
          truncated: rendered !== text,
          measuredWidth,
          maxWidth: Math.round(maxWidth * 10) / 10,
        });
        return rendered;
      };

      ctx.save();
      ctx.scale(EXPORT_DPR, EXPORT_DPR);

      const fontSans =
        '"Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", "Noto Sans Thai", "Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      const fontMono = '"JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';

      // Canvas background
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, totalLogicalH);

      // Subtle brass top accent rule
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, 4);

      let y = pad;
      const innerW = LOGICAL_WIDTH - pad * 2;

      // 1. Header Card
      drawRoundedRect(ctx, pad, y, innerW, headerH, 12);
      ctx.fillStyle = pal.cardBg;
      ctx.fill();
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Right investment cost pill in header (computed first so left header width adapts cleanly)
      const goldLabel = formatInvestmentCostLabel(investmentCost, locale);
      ctx.font = `700 16px ${fontSans}`;
      const badgeW = Math.min(340, Math.max(180, ctx.measureText(goldLabel).width + 32));
      const headerLeftMaxW = innerW - badgeW - 52;

      ctx.fillStyle = pal.accent;
      ctx.font = `700 13px ${fontSans}`;
      ctx.fillText(
        fitText(
          'header.brand',
          s.exportBrandHeaderFmt
            .replace('{title}', s.pageTitle)
            .replace('{build}', catalog.gameBuild),
          headerLeftMaxW,
        ),
        pad + 20,
        y + 28,
      );

      const titleLine = `${sc.roster.map((r) => nameResolver.charName(r.characterId)).join(' / ')}`;
      ctx.fillStyle = pal.text;
      ctx.font = `700 26px ${fontSans}`;
      ctx.fillText(fitText('header.title', titleLine, headerLeftMaxW), pad + 20, y + 66);

      const stageName = resolveStageOrEnemyName(sc, catalog, locale);
      const modeStr = `${formatRotationModeShort(sc.rotationMode, s)} · ${formatClockModeShort(sc.clockMode, s)} @ ${s.exportFpsUnitFmt.replace('{fps}', String(sc.fps))}${sc.offensiveAssist ? ` · ${s.oaToggleLabel}` : ''}`;
      const enemyThumb = getImg(activeEnemy?.icon);
      let subLeft = pad + 20;
      if (enemyThumb) {
        drawMiniIconTile(ctx, enemyThumb, subLeft, y + 79, 20, pal.border, pal.bgSub, 'cover');
        drawnIcons += 1;
        subLeft += 26;
      }
      ctx.fillStyle = pal.muted;
      ctx.font = `500 14px ${fontSans}`;
      ctx.fillText(
        fitText('header.sub', `${stageName}  |  ${modeStr}`, headerLeftMaxW - (enemyThumb ? 26 : 0)),
        subLeft,
        y + 94,
      );

      drawRoundedRect(ctx, pad + innerW - badgeW - 20, y + 32, badgeW, 48, 10);
      ctx.fillStyle = pal.accentSoft;
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.font = `700 16px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText(
        fitText('header.gold', goldLabel, badgeW - 18),
        pad + innerW - badgeW / 2 - 20,
        y + 62,
      );
      ctx.textAlign = 'left';

      y += headerH + 16;

      // 2. KPI Strip (4 tiles)
      const okRes: WorkerRunPayload | null = res?.status === 'ok' ? res : null;
      const kpiItems: [string, string, string][] = [
        [
          s.kpiPopupDamage,
          okRes ? okRes.metrics.totalPopupDamage.toLocaleString() : '—',
          okRes
            ? s.exportCombatSecFmt.replace('{sec}', (okRes.metrics.finalCombatMs / 1000).toFixed(2))
            : `${(sc.durationMs / 1000).toFixed(1)}s`,
        ],
        [
          s.kpiDps,
          okRes ? Math.round(okRes.metrics.dps).toLocaleString() : '—',
          okRes?.modeReport?.cycle
            ? s.exportLoopDpsFmt.replace(
                '{dps}',
                Math.round(okRes.modeReport.cycle.repeatableDps).toLocaleString(),
              )
            : okRes?.modeReport?.kill?.killCombatMs != null
              ? s.exportTtkFmt.replace(
                  '{sec}',
                  (okRes.modeReport.kill.killCombatMs / 1000).toFixed(2),
                )
              : s.exportHitsFmt.replace('{n}', String(okRes?.metrics.totalHits ?? 0)),
        ],
        [
          s.exportGoldBreakdownLabel,
          s.exportGoldUnitFmt.replace('{n}', String(investmentCost.totalGold)),
          `${s.exportLimitedGoldShort} ${investmentCost.limitedGold} · ${s.exportStandardGoldShort} ${investmentCost.standardGold}`,
        ],
        [
          s.exportActionsSummaryLabel,
          okRes ? `${okRes.metrics.acceptedCommands} / ${sc.commands.length}` : `${sc.commands.length}`,
          s.exportSwRejFmt
            .replace('{sw}', String(sc.switchCommands?.length ?? 0))
            .replace('{rej}', String(okRes?.metrics.rejectedCommands ?? 0)),
        ],
      ];

      const kpiW = (innerW - 12 * 3) / 4;
      kpiItems.forEach(([label, val, sub], idx) => {
        const kx = pad + idx * (kpiW + 12);
        drawRoundedRect(ctx, kx, y, kpiW, kpiH, 10);
        ctx.fillStyle = pal.cardBg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.stroke();

        ctx.fillStyle = pal.muted;
        ctx.font = `600 12px ${fontSans}`;
        ctx.fillText(fitText(`kpi.${idx}.label`, label, kpiW - 24), kx + 14, y + 24);

        ctx.fillStyle = idx === 1 ? pal.accent : pal.text;
        ctx.font = `700 24px ${fontMono}`;
        ctx.fillText(fitText(`kpi.${idx}.val`, val, kpiW - 24), kx + 14, y + 54);

        ctx.fillStyle = pal.muted;
        ctx.font = `500 12px ${fontSans}`;
        ctx.fillText(fitText(`kpi.${idx}.sub`, sub, kpiW - 24), kx + 14, y + 76);
      });

      y += kpiH + 18;

      // 3. Squad 2x2 Character Build Cards (with avatars, official element icon, motive/suit/epiphany/catalyst icons)
      const colW = (innerW - cardGap) / 2;
      sc.roster.forEach((member, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = pad + col * (colW + cardGap);
        const cy = y + row * (cardH + cardGap);
        const ch = charById.get(member.characterId);
        const elDef = typeof ch?.elementId === 'number' ? elemById.get(ch.elementId) : undefined;
        const panel = okRes?.actorPanels[member.characterId];
        const memCost = investmentCost.members[idx];
        const laneColor = memberAccentColors[idx]!;
        const rarColor = rarityBorderColor(ch?.rarity ?? 4, isLightCard);

        drawRoundedRect(ctx, cx, cy, colW, cardH, 10);
        ctx.fillStyle = pal.cardBg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.stroke();

        // Left element-colored accent stripe
        ctx.fillStyle = laneColor;
        ctx.fillRect(cx, cy + 12, 4, cardH - 24);

        // Avatar tile with rarity border
        const avX = cx + 18;
        const avY = cy + 14;
        const avSize = 56;
        const avImg = getImg(ch?.avatar ?? ch?.hudBust);
        ctx.save();
        drawRoundedRect(ctx, avX, avY, avSize, avSize, 10);
        ctx.clip();
        ctx.fillStyle = hexToRgba(rarColor, isLightCard ? 0.16 : 0.22);
        ctx.fillRect(avX, avY, avSize, avSize);
        if (avImg) {
          ctx.drawImage(avImg, avX, avY, avSize, avSize);
          drawnIcons += 1;
        } else {
          ctx.fillStyle = laneColor;
          ctx.font = `700 22px ${fontSans}`;
          ctx.textAlign = 'center';
          ctx.fillText(
            (nameResolver.charName(member.characterId)[0] ?? '#').toUpperCase(),
            avX + avSize / 2,
            avY + 36,
          );
          ctx.textAlign = 'left';
        }
        ctx.restore();
        drawRoundedRect(ctx, avX, avY, avSize, avSize, 10);
        ctx.strokeStyle = rarColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.lineWidth = 1;

        // Character name + official element color icon + Lv + C + Gold
        const tx = avX + avSize + 14;
        const elImg = getImg(elDef?.colorIcon ?? elDef?.icon);
        let nameX = tx;
        if (elImg) {
          ctx.drawImage(elImg, tx, cy + 18, 18, 18);
          drawnIcons += 1;
          nameX = tx + 23;
        }
        ctx.fillStyle = pal.text;
        ctx.font = `700 18px ${fontSans}`;
        ctx.fillText(
          fitText(`member.${idx}.name`, nameResolver.charName(member.characterId), colW - 210),
          nameX,
          cy + 34,
        );

        const elNameText = elDef ? ` · ${elDef.names[locale] || elDef.names.en || elDef.names.zh}` : '';
        ctx.fillStyle = pal.muted;
        ctx.font = `600 12.5px ${fontMono}`;
        ctx.fillText(
          truncateText(
            ctx,
            `Lv.${member.level} · C${member.constellation} · ${ch?.rarity ?? 4}★${elNameText}`,
            colW - 140,
          ),
          tx,
          cy + 56,
        );

        if (memCost && memCost.totalGold > 0) {
          const gStr = s.exportGoldUnitFmt.replace('{n}', String(memCost.totalGold));
          ctx.fillStyle = pal.accent;
          ctx.font = `700 13px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(gStr, cx + colW - 16, cy + 34);
          ctx.textAlign = 'left';
        }

        // Panel stats strip (fully localized)
        const erPct = panel ? ((10000 + (panel.liquidAbsorbBp ?? 0)) / 100).toFixed(0) : '100';
        const statsText = panel
          ? `${s.exportStatAtkShort} ${panel.atkDisplay}  ·  ${s.exportStatCrShort} ${(panel.critChanceBp / 100).toFixed(1)}%  ·  ${s.exportStatCdShort} ${(panel.critDamageBp / 100).toFixed(1)}%  ·  ${s.exportStatErShort} ${erPct}%`
          : `Lv.${member.level} (${s.exportPendingRunNote})`;
        drawRoundedRect(ctx, cx + 16, cy + 80, colW - 32, 26, 6);
        ctx.fillStyle = pal.bgSub;
        ctx.fill();
        ctx.fillStyle = pal.text;
        ctx.font = `500 12px ${fontMono}`;
        ctx.fillText(truncateText(ctx, statsText, colW - 48), cx + 24, cy + 97);

        // Equipment rows with inline Wiki icons (Motive / Suit+Epiphany / Catalysts)
        const motObj = member.motive
          ? ch?.motives.find((m) => m.motiveId === member.motive!.motiveId)
          : undefined;
        const motStr = member.motive
          ? `${motObj?.names[locale] || motObj?.names.zh || member.motive.motiveId} (Lv.${member.motive.level} R${member.motive.refineLevel})`
          : '—';
        const motImg = getImg(motObj?.icon);

        const suitCounts = new Map<number, number>();
        for (const sl of member.equipment?.subs ?? []) {
          suitCounts.set(sl.suitId, (suitCounts.get(sl.suitId) ?? 0) + 1);
        }
        const sortedSuits = [...suitCounts.entries()].sort((a, b) => b[1] - a[1]);
        const primarySuit = sortedSuits[0] ? suitById.get(sortedSuits[0][0]) : undefined;
        const suitStr =
          sortedSuits.length > 0
            ? sortedSuits
                .map(([sid, cnt]) => `${suitById.get(sid)?.names[locale] || `#${sid}`}×${cnt}`)
                .join(' + ')
            : '—';
        const suitImg = getImg(primarySuit?.icon);

        const mainInfo = member.equipment?.main
          ? mainEquipById.get(member.equipment.main.equipId)
          : undefined;
        const mainStr = mainInfo?.name ?? '';
        const mainImg = getImg(mainInfo?.icon);

        const catIds = (sc.reactor?.equippedByCharacter?.[member.characterId] ?? []).slice(0, 3);
        const catStr =
          catIds.length > 0
            ? catIds.map((id) => catById.get(id)?.names[locale] || `#${id}`).join(' · ')
            : '';

        // Row 1: Motive
        const r1Y = cy + 116;
        let r1X = cx + 16;
        if (motImg) {
          drawMiniIconTile(
            ctx,
            motImg,
            r1X,
            r1Y,
            20,
            rarityBorderColor(motObj?.rarity ?? 4, isLightCard),
            pal.bgSub,
            'contain',
          );
          drawnIcons += 1;
          r1X += 26;
        }
        ctx.fillStyle = pal.text;
        ctx.font = `500 12px ${fontSans}`;
        ctx.fillText(
          truncateText(ctx, `${s.motiveLabel}: ${motStr}`, cx + colW - 16 - r1X),
          r1X,
          r1Y + 14,
        );

        // Row 2: Suit + Epiphany
        const r2Y = cy + 144;
        let r2X = cx + 16;
        if (suitImg) {
          drawMiniIconTile(ctx, suitImg, r2X, r2Y, 20, pal.border, pal.bgSub, 'contain');
          drawnIcons += 1;
          r2X += 24;
        }
        if (mainImg) {
          drawMiniIconTile(
            ctx,
            mainImg,
            r2X,
            r2Y,
            20,
            rarityBorderColor(mainInfo?.rarity ?? 5, isLightCard),
            pal.bgSub,
            'contain',
          );
          drawnIcons += 1;
          r2X += 26;
        } else if (suitImg) {
          r2X += 2;
        }
        ctx.fillStyle = pal.muted;
        ctx.font = `500 12px ${fontSans}`;
        ctx.fillText(
          truncateText(
            ctx,
            `${s.equipSuitLabel}: ${suitStr}${mainStr ? `  |  ${mainStr}` : ''}`,
            cx + colW - 16 - r2X,
          ),
          r2X,
          r2Y + 14,
        );

        // Row 3: Reactor Catalysts (up to 3 mini icons + names)
        if (catIds.length > 0) {
          const r3Y = cy + 174;
          let r3X = cx + 16;
          for (const cid of catIds) {
            const cat = catById.get(cid);
            const cImg = getImg(cat?.icon);
            if (cImg) {
              drawMiniIconTile(
                ctx,
                cImg,
                r3X,
                r3Y,
                20,
                rarityBorderColor(cat?.rarity ?? 4, isLightCard),
                pal.bgSub,
                'contain',
              );
              drawnIcons += 1;
              r3X += 24;
            }
          }
          if (r3X > cx + 16) r3X += 2;
          ctx.fillStyle = pal.accent;
          ctx.font = `500 12px ${fontSans}`;
          ctx.fillText(
            truncateText(ctx, `${s.reactorPanelTitle}: ${catStr}`, cx + colW - 16 - r3X),
            r3X,
            r3Y + 14,
          );
        }
      });

      y += rosterSectionH + 18;

      // 4. Compact Timeline Bar Strip (with mini avatars & element-colored bars)
      drawRoundedRect(ctx, pad, y, innerW, timelineH, 10);
      ctx.fillStyle = pal.cardBg;
      ctx.fill();
      ctx.strokeStyle = pal.border;
      ctx.stroke();

      ctx.fillStyle = pal.text;
      ctx.font = `700 14px ${fontSans}`;
      ctx.fillText(s.exportTimelineStripTitle, pad + 16, y + 26);

      const durMs = Math.max(1000, okRes?.timeline.durationMs ?? sc.durationMs);
      ctx.fillStyle = pal.muted;
      ctx.font = `500 12px ${fontMono}`;
      ctx.textAlign = 'right';
      ctx.fillText(`0.0s — ${(durMs / 1000).toFixed(1)}s`, pad + innerW - 16, y + 26);
      ctx.textAlign = 'left';

      const labelColW = 134;
      const trackX = pad + 16 + labelColW;
      const trackW = innerW - 32 - labelColW;
      const trackTop = y + 40;

      // Weak/Break spans backdrop across all lanes
      if (okRes) {
        for (const ws of okRes.timeline.weakSpans) {
          const x1 = trackX + (ws.startMs / durMs) * trackW;
          const x2 = trackX + (Math.min(durMs, ws.endMs) / durMs) * trackW;
          ctx.fillStyle = pal.weakFill;
          ctx.fillRect(x1, trackTop, Math.max(2, x2 - x1), rosterCount * (laneH + 6));
        }
      }

      sc.roster.forEach((member, idx) => {
        const ly = trackTop + idx * (laneH + 6);
        const laneColor = memberAccentColors[idx]!;
        const ch = charById.get(member.characterId);
        const avImg = getImg(ch?.avatar ?? ch?.hudBust);
        let nameLeft = pad + 16;
        if (avImg) {
          drawMiniIconTile(ctx, avImg, nameLeft, ly + 4, 24, laneColor, pal.bgSub, 'cover');
          drawnIcons += 1;
          nameLeft += 30;
        }
        ctx.fillStyle = pal.text;
        ctx.font = `600 12px ${fontSans}`;
        ctx.fillText(
          truncateText(ctx, nameResolver.charName(member.characterId), trackX - nameLeft - 8),
          nameLeft,
          ly + 20,
        );

        drawRoundedRect(ctx, trackX, ly, trackW, laneH, 6);
        ctx.fillStyle = pal.trackBg;
        ctx.fill();

        const casts = (okRes?.timeline.casts ?? []).filter(
          (c) => c.characterId === member.characterId && c.status === 'accepted',
        );
        for (const bar of casts) {
          const bx = trackX + (bar.startMs / durMs) * trackW;
          const bw = Math.max(6, ((Math.max(bar.endMs, bar.startMs + 250) - bar.startMs) / durMs) * trackW);
          drawRoundedRect(ctx, bx, ly + 4, Math.min(bw, trackX + trackW - bx), laneH - 8, 4);
          ctx.fillStyle = laneColor;
          ctx.fill();

          if (bw >= 34) {
            ctx.fillStyle = '#faf8f4';
            ctx.font = `700 10px ${fontSans}`;
            ctx.fillText(
              truncateText(ctx, nameResolver.skillShortName(bar.characterId, bar.skillId), bw - 6),
              bx + 3,
              ly + 19,
            );
          }
        }
      });

      y += timelineH + 16;

      // 5. Footer / MC CI + Fingerprint + Watermark (fully localized)
      drawRoundedRect(ctx, pad, y, innerW, footerH, 10);
      ctx.fillStyle = pal.bgSub;
      ctx.fill();
      ctx.strokeStyle = pal.border;
      ctx.stroke();

      if (includeFooter) {
        ctx.fillStyle = pal.text;
        ctx.font = `600 12px ${fontSans}`;
        ctx.fillText(
          truncateText(
            ctx,
            mcRangeText ??
              `${s.exportDeterministicBadge} · ${s.exportSeedLabel} ${sc.seed} · ${s.exportCritPolicyLabel} ${formatCritPolicyLabel(sc.critPolicy, s)}`,
            innerW - 32,
          ),
          pad + 16,
          y + 26,
        );
        ctx.fillStyle = pal.muted;
        ctx.font = `500 11px ${fontMono}`;
        ctx.fillText(
          truncateText(
            ctx,
            `${s.kpiFingerprint}: ${okRes?.fingerprint ?? '—'}  ·  ${s.exportPackLabel}: ${catalog.packHash.slice(0, 12)}  ·  ${s.exportCodeLabel}: ${shareCode ? `${shareCode.slice(0, 48)}…` : '—'}`,
            innerW - 32,
          ),
          pad + 16,
          y + 50,
        );
        ctx.fillStyle = pal.accent;
        ctx.font = `600 11px ${fontSans}`;
        ctx.fillText(fitText('footer.watermark', s.exportWatermarkNote, innerW - 32), pad + 16, y + 74);
      } else {
        ctx.fillStyle = pal.muted;
        ctx.font = `600 12px ${fontSans}`;
        ctx.fillText(fitText('footer.watermark', s.exportWatermarkNote, innerW - 32), pad + 16, y + 27);
      }

      ctx.restore();
      if (typeof window !== 'undefined') {
        const win = window as unknown as { __csimCanvasDiag?: Record<string, unknown> };
        win.__csimCanvasDiag = {
          ...(win.__csimCanvasDiag ?? {}),
          exportCard: {
            width: canvas.width,
            height: canvas.height,
            theme: cardTheme,
            locale,
            fontSans,
            requestedUrls: relPathList,
            loadedUrls,
            failedUrls,
            drawnIcons,
            textChecks,
          },
        };
      }
      setRendering(false);
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [open, sc, res, investmentCost, cardTheme, includeFooter, catalog, locale, s, nameResolver, isZh, mcRangeText, shareCode]);

  if (!open || !sc || !investmentCost) return null;

  const markCopied = (key: 'shorthand' | 'code' | 'png') => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sp-combat-build-${sc.roster.map((r) => r.characterId).join('-')}.png`;
      a.click();
      URL.revokeObjectURL(url);
      markCopied('png');
    }, 'image/png');
  };

  const handleCopyText = async (text: string, key: 'shorthand' | 'code') => {
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
      markCopied(key);
    } catch {
      // Fallback ignored in headless clipboard-less environments
    }
  };

  return (
    <div
      class="csim-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={s.exportModalTitle}
      data-testid="build-export-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="csim-modal csim-modal--wide csim-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap">
            <h3 class="csim-card__title">{s.exportModalTitle}</h3>
            <span class="csim-badge csim-badge--brass" data-testid="export-gold-badge">
              {formatInvestmentCostLabel(investmentCost, locale)}
            </span>
          </div>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid="export-modal-close-btn"
            onClick={onClose}
          >
            ✕ {s.closeBtn}
          </button>
        </div>

        <div class="csim-modal__body csim-stack">
          <div class="csim-row-between csim-wrap csim-gap-sm">
            <div class="csim-row-gap csim-wrap">
              <button
                type="button"
                class={`csim-pill ${cardTheme === 'dark' ? 'is-active' : ''}`}
                data-testid="export-theme-dark"
                onClick={() => setCardTheme('dark')}
              >
                {s.exportThemeDark}
              </button>
              <button
                type="button"
                class={`csim-pill ${cardTheme === 'light' ? 'is-active' : ''}`}
                data-testid="export-theme-light"
                onClick={() => setCardTheme('light')}
              >
                {s.exportThemeLight}
              </button>
              <label class="csim-checkbox">
                <input
                  type="checkbox"
                  checked={includeFooter}
                  onChange={(e) => setIncludeFooter((e.target as HTMLInputElement).checked)}
                />
                <span>{s.exportIncludeFooterLabel}</span>
              </label>
            </div>
            <div class="csim-row-gap csim-wrap">
              <button
                type="button"
                class="csim-btn csim-btn--sm csim-btn--brass"
                disabled={rendering}
                data-testid="export-card-download-png"
                onClick={handleDownloadPng}
              >
                {copiedKey === 'png' ? s.exportDownloadedToast : s.exportDownloadPngBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                data-testid="export-card-copy-shorthand"
                onClick={() => void handleCopyText(shorthandText, 'shorthand')}
              >
                {copiedKey === 'shorthand' ? s.exportCopiedToast : s.exportCopyShorthandBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                disabled={!shareCode}
                data-testid="export-card-copy-code"
                onClick={() => void handleCopyText(shareCode, 'code')}
              >
                {copiedKey === 'code' ? s.exportCopiedToast : s.exportCopyCodeBtn}
              </button>
            </div>
          </div>

          <div class="csim-export-preview-wrap">
            <canvas
              ref={canvasRef}
              class="csim-export-canvas"
              data-testid="export-card-canvas"
            />
          </div>

          <label class="csim-stack csim-stack--tight">
            <span class="csim-subtext csim-muted">{s.exportShorthandLabel}</span>
            <textarea
              class="csim-export-shorthand"
              rows={3}
              readOnly
              value={shorthandText}
              data-testid="export-card-shorthand-text"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

export default BuildExportModal;
