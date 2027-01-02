/**
 * Silver Palace Combat Simulator — Pure Canvas2D Timeline Drawing Engine (Phase B1/B2/B3)
 *
 * Extracted from TimelineCanvas.tsx so the interactive React/Preact component stays concise
 * and every UI file stays comfortably under ~1,000 lines.
 */

import {
  interpolateCombatMsAtWorldMs,
  type CombatScenario,
  type TimelineBuffSpan,
  type TimelineCastBar,
  type WorkerRunPayload,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatSimStrings } from '../../../data/combatSimStrings';
import type { Locale } from '../../../data/i18n';
import {
  formatElementShortBadge,
  formatEnemyMoveShortName,
  formatShortRejectionReason,
  formatSummonDisplayName,
  getElementHexColor,
  hexToRgba,
  resolveSkillIconPath,
  shadeElementHex,
} from '../eventFormatters';

export interface HitBox {
  readonly cmdId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bar: TimelineCastBar;
}

export interface BuffHitBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly span: TimelineBuffSpan;
}

export interface ActorLaneRange {
  readonly characterId: string;
  readonly y1: number;
  readonly y2: number;
}

export const LEFT_GUTTER = 148;
export const RULER_H = 38;
export const ACTOR_LANE_H = 54;
export const SUMMON_LANE_H = 40;
export const ENEMY_LANE_H = 44;
export const BUFF_MIN_LANE_H = 36;
export const BUFF_ROW_STEP = 15;
export const CURVE_LANE_H = 88;
export const PAD_BOTTOM = 12;

export function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (!text || maxWidth <= 10) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellipsisW = ctx.measureText(ellipsis).width;
  if (ellipsisW >= maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid)).width + ellipsisW <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo)}${ellipsis}` : '';
}

export function findArrayPeak(arr: Float64Array, count: number): number {
  let peak = 0;
  const n = Math.min(count, arr.length);
  for (let i = 0; i < n; i++) {
    const v = arr[i]!;
    if (v > peak) peak = v;
  }
  return peak;
}

export function findNearestSampleIndex(
  timeMs: Float64Array,
  count: number,
  targetMs: number,
): number {
  if (count <= 0) return -1;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeMs[mid]! < targetMs) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(timeMs[lo - 1]! - targetMs) < Math.abs(timeMs[lo]! - targetMs)) {
    return lo - 1;
  }
  return lo;
}

interface Palette {
  bg: string;
  gutterBg: string;
  laneAlt: string;
  lineSubtle: string;
  lineStrong: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  brass: string;
  brassFill: string;
  silver: string;
  silverFill: string;
  teal: string;
  tealFill: string;
  crimson: string;
  crimsonFill: string;
  amber: string;
  amberFill: string;
  purple: string;
  purpleFill: string;
  timeStopFill: string;
  selectionRing: string;
}

function getPalette(isLight: boolean): Palette {
  if (isLight) {
    return {
      bg: '#faf8f4',
      gutterBg: '#efeae0',
      laneAlt: 'rgba(142, 106, 44, 0.04)',
      lineSubtle: '#ddd6c9',
      lineStrong: '#c7beb0',
      inkPrimary: '#1c1a17',
      inkSecondary: '#554f46',
      inkMuted: '#7d7569',
      brass: '#8e6a2c',
      brassFill: 'rgba(142, 106, 44, 0.22)',
      silver: '#4e5861',
      silverFill: 'rgba(78, 88, 97, 0.2)',
      teal: '#1f7a80',
      tealFill: 'rgba(31, 122, 128, 0.2)',
      crimson: '#992b2b',
      crimsonFill: 'rgba(153, 43, 43, 0.18)',
      amber: '#a6740e',
      amberFill: 'rgba(182, 130, 18, 0.24)',
      purple: '#6b4996',
      purpleFill: 'rgba(107, 73, 150, 0.18)',
      timeStopFill: 'rgba(107, 73, 150, 0.13)',
      selectionRing: '#1c1a17',
    };
  }
  return {
    bg: '#141210',
    gutterBg: '#191714',
    laneAlt: 'rgba(199, 162, 98, 0.03)',
    lineSubtle: '#26221d',
    lineStrong: '#3a342c',
    inkPrimary: '#ede8df',
    inkSecondary: '#aba294',
    inkMuted: '#766e63',
    brass: '#c7a262',
    brassFill: 'rgba(199, 162, 98, 0.24)',
    silver: '#c8cdd1',
    silverFill: 'rgba(200, 205, 209, 0.2)',
    teal: '#39b3bc',
    tealFill: 'rgba(44, 150, 158, 0.24)',
    crimson: '#d45757',
    crimsonFill: 'rgba(181, 61, 61, 0.24)',
    amber: '#ecc260',
    amberFill: 'rgba(236, 194, 96, 0.22)',
    purple: '#b894e6',
    purpleFill: 'rgba(184, 148, 230, 0.2)',
    timeStopFill: 'rgba(156, 114, 224, 0.18)',
    selectionRing: '#f5efe4',
  };
}

export interface DrawTimelineParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly viewportWidth: number;
  readonly totalCanvasH: number;
  readonly plotW: number;
  readonly viewStartMs: number;
  readonly viewSpanMs: number;
  readonly durationMs: number;
  readonly buffLaneH: number;
  readonly hasSummons: boolean;
  readonly packedBuffs: readonly { readonly span: TimelineBuffSpan; readonly row: number }[];
  readonly sc: CombatScenario | null;
  readonly res: WorkerRunPayload | null;
  readonly catalog: CombatSimEntityCatalog;
  readonly s: CombatSimStrings;
  readonly locale: Locale;
  readonly isLight: boolean;
  readonly selCmdId: string | null;
  readonly selCmdIds: readonly string[];
  readonly showSwitchMarks: boolean;
  readonly cycleSplitMs: number | null;
  readonly cursorWorldMs: number | null;
  readonly cursorPinned: boolean;
  readonly hoverCrosshairMs: number | null;
  readonly marqueeRect: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } | null;
  readonly charName: (cid: string) => string;
  readonly skillShort: (cid: string, skillId: string) => string;
  readonly buffDisplayText: (buffId: number, maxStacks: number) => string;
  readonly getIconImage?: (relPath: string | null | undefined) => HTMLImageElement | null;
}

function drawRoundedRectPath(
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

function drawDummyReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  stroke: string,
  bgFill: string,
): void {
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, 6);
  ctx.fillStyle = bgFill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, y + 3);
  ctx.lineTo(cx, y + size - 3);
  ctx.moveTo(x + 3, cy);
  ctx.lineTo(x + size - 3, cy);
  ctx.stroke();
  ctx.restore();
}

export interface DrawTimelineOutput {
  readonly hitBoxes: HitBox[];
  readonly buffHitBoxes: BuffHitBox[];
  readonly actorLaneRanges: ActorLaneRange[];
  readonly drawnIcons: number;
  readonly maxTickRightX: number;
  readonly rightSafeEdgeX: number;
  readonly rightSafePad: number;
  readonly rulerLabelCount: number;
}

export function drawTimelineCanvas(p: DrawTimelineParams): DrawTimelineOutput {
  const {
    ctx,
    viewportWidth,
    totalCanvasH,
    plotW,
    viewStartMs,
    viewSpanMs,
    durationMs,
    buffLaneH,
    hasSummons,
    packedBuffs,
    sc,
    res,
    catalog,
    s,
    locale,
    isLight,
    selCmdId,
    selCmdIds,
    showSwitchMarks,
    cycleSplitMs,
    cursorWorldMs,
    cursorPinned,
    hoverCrosshairMs,
    marqueeRect,
    charName,
    skillShort,
    buffDisplayText,
    getIconImage,
  } = p;

  const msToX = (ms: number): number => LEFT_GUTTER + ((ms - viewStartMs) / viewSpanMs) * plotW;
  const pal = getPalette(isLight);
  const rightSafePad = viewportWidth < 520 ? 18 : 14;
  const rightSafeEdgeX = viewportWidth - rightSafePad;
  let drawnIcons = 0;
  let maxTickRightX = LEFT_GUTTER;
  let rulerLabelCount = 0;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, viewportWidth, totalCanvasH);
  ctx.fillStyle = pal.gutterBg;
  ctx.fillRect(0, 0, LEFT_GUTTER, totalCanvasH);

  // Dual-clock ruler label in top-left corner (fully localized)
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '500 9px "IBM Plex Mono", "Inter Variable", system-ui, monospace';
  ctx.fillText(truncateCanvasText(ctx, s.timelineRulerWorldCombat, LEFT_GUTTER - 14), 10, 14);
  ctx.fillText(truncateCanvasText(ctx, s.timelineRulerFrame, LEFT_GUTTER - 14), 10, 29);

  const targetTicks = Math.max(4, Math.floor(plotW / 105));
  const rawStep = viewSpanMs / targetTicks;
  const niceSteps = [50, 100, 200, 250, 500, 1000, 2000, 5000, 10000];
  const majorStepMs = niceSteps.find((st) => st >= rawStep) ?? 10000;
  const minorStepMs = majorStepMs / 5;
  const fps = sc?.fps ?? 60;
  const clockSamples = res?.timeline.clockSamples;
  const fallbackClockRatio =
    res && res.metrics.finalWorldMs > 1e-6
      ? res.metrics.finalCombatMs / res.metrics.finalWorldMs
      : 1;

  ctx.save();
  ctx.beginPath();
  ctx.rect(LEFT_GUTTER, 0, Math.max(0, viewportWidth - LEFT_GUTTER), totalCanvasH);
  ctx.clip();

  // B3: Full-track purple translucent Time-Stop overlay spans
  for (const ts of res?.timeline.globalTimeStopSpans ?? []) {
    const tx1 = msToX(ts.startMs);
    const tx2 = msToX(ts.endMs);
    const tw = Math.max(2, tx2 - tx1);
    ctx.fillStyle = pal.timeStopFill;
    ctx.fillRect(tx1, RULER_H, tw, totalCanvasH - RULER_H - PAD_BOTTOM);
    ctx.strokeStyle = pal.purple;
    ctx.lineWidth = 1;
    ctx.strokeRect(tx1 + 0.5, RULER_H + 0.5, tw - 1, totalCanvasH - RULER_H - PAD_BOTTOM - 1);
  }

  const firstMinor = Math.floor(viewStartMs / minorStepMs) * minorStepMs;
  let lastRulerLabelRightX = LEFT_GUTTER + 2;
  for (let t = firstMinor; t <= viewStartMs + viewSpanMs + minorStepMs; t += minorStepMs) {
    if (t < 0) continue;
    const x = Math.round(msToX(t)) + 0.5;
    if (x < LEFT_GUTTER - 1 || x > viewportWidth + 1) continue;
    const isMajor =
      Math.abs(t % majorStepMs) < 0.01 || Math.abs((t % majorStepMs) - majorStepMs) < 0.01;
    ctx.strokeStyle = isMajor ? pal.lineStrong : pal.lineSubtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, isMajor ? 0 : RULER_H - 6);
    ctx.lineTo(x, totalCanvasH);
    ctx.stroke();

    if (isMajor) {
      const frameNum = Math.round((t / 1000) * fps);
      const wStr = `${(t / 1000).toFixed(t % 1000 === 0 ? 1 : 2)}s`;
      const cMs = interpolateCombatMsAtWorldMs(clockSamples, t, fallbackClockRatio);
      const hasDrift = Math.abs(t - cMs) > 8;
      const line2 = hasDrift ? `C${(cMs / 1000).toFixed(2)}s` : `F${frameNum}`;
      const line3 = hasDrift ? `F${frameNum}` : '';
      ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
      const w1 = ctx.measureText(wStr).width;
      ctx.font = '400 9px "IBM Plex Mono", ui-monospace, monospace';
      const w2 = ctx.measureText(line2).width;
      const w3 = line3 ? ctx.measureText(line3).width : 0;
      const maxLabelW = Math.max(w1, w2, w3);

      let drawX = x + 4;
      let align: CanvasTextAlign = 'left';
      let labelLeftX = drawX;
      let labelRightX = drawX + maxLabelW;

      if (labelRightX > rightSafeEdgeX) {
        align = 'right';
        drawX = Math.min(x - 4, rightSafeEdgeX);
        labelRightX = drawX;
        labelLeftX = drawX - maxLabelW;
      }

      if (labelLeftX >= lastRulerLabelRightX + 2 && labelRightX <= rightSafeEdgeX + 0.5) {
        ctx.textAlign = align;
        ctx.fillStyle = pal.inkSecondary;
        ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillText(wStr, drawX, 12);
        ctx.fillStyle = hasDrift ? pal.purple : pal.inkMuted;
        ctx.font = '400 9px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillText(line2, drawX, 24);
        if (hasDrift) {
          ctx.fillStyle = pal.inkMuted;
          ctx.fillText(line3, drawX, 34);
        }
        ctx.textAlign = 'left';
        lastRulerLabelRightX = labelRightX;
        maxTickRightX = Math.max(maxTickRightX, labelRightX);
        rulerLabelCount += 1;
      }
    }
  }

  // Duration boundary line
  const durX = Math.round(msToX(durationMs)) + 0.5;
  ctx.strokeStyle = pal.brass;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(durX, RULER_H);
  ctx.lineTo(durX, totalCanvasH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  let yCursor = RULER_H;
  const actorLaneY = new Map<string, number>();
  const actorLaneRanges: ActorLaneRange[] = [];

  const drawLaneHeader = (
    label: string,
    sub: string,
    y: number,
    h: number,
    alt: boolean,
    opts?: {
      readonly accentColor?: string;
      readonly iconImg?: HTMLImageElement | null;
      readonly iconFallbackText?: string;
      readonly iconSize?: number;
      readonly drawReticle?: boolean;
    },
  ) => {
    if (alt) {
      ctx.fillStyle = pal.laneAlt;
      ctx.fillRect(LEFT_GUTTER, y, plotW + 12, h);
    }
    if (opts?.accentColor) {
      ctx.fillStyle = opts.accentColor;
      ctx.fillRect(0, y + 4, 3, Math.max(8, h - 8));
    }
    ctx.strokeStyle = pal.lineSubtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(viewportWidth, y + 0.5);
    ctx.stroke();

    let textLeft = 10;
    const iconSize = opts?.iconSize ?? 0;
    if (iconSize > 0) {
      const ix = 8;
      const iy = y + Math.round((h - iconSize) / 2);
      if (opts?.drawReticle) {
        drawDummyReticle(ctx, ix, iy, iconSize, opts.accentColor ?? pal.crimson, pal.crimsonFill);
      } else {
        ctx.save();
        drawRoundedRectPath(ctx, ix, iy, iconSize, iconSize, 6);
        ctx.clip();
        if (opts?.iconImg) {
          ctx.drawImage(opts.iconImg, ix, iy, iconSize, iconSize);
          drawnIcons += 1;
        } else {
          ctx.fillStyle = opts?.accentColor ? hexToRgba(opts.accentColor, 0.2) : pal.bg;
          ctx.fillRect(ix, iy, iconSize, iconSize);
          ctx.fillStyle = opts?.accentColor ?? pal.inkPrimary;
          ctx.font = `700 ${Math.round(iconSize * 0.45)}px "Inter Variable", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(
            (opts?.iconFallbackText?.trim()[0] ?? '?').toUpperCase(),
            ix + iconSize / 2,
            iy + Math.round(iconSize * 0.66),
          );
          ctx.textAlign = 'left';
        }
        ctx.restore();
        drawRoundedRectPath(ctx, ix, iy, iconSize, iconSize, 6);
        ctx.strokeStyle = opts?.accentColor ?? pal.lineStrong;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
      textLeft = ix + iconSize + 7;
    }

    const availW = Math.max(24, LEFT_GUTTER - textLeft - 6);
    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '600 11px "Inter Variable", system-ui, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, label, availW), textLeft, y + (sub ? 19 : Math.round(h / 2) + 4));
    if (sub) {
      ctx.fillStyle = pal.inkMuted;
      ctx.font = '400 9.5px "IBM Plex Mono", "Inter Variable", system-ui, monospace';
      ctx.fillText(truncateCanvasText(ctx, sub, availW), textLeft, y + 34);
    }
  };

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const actorStyleById = new Map<
    string,
    { readonly stroke: string; readonly fill: string; readonly hatched: boolean }
  >();
  const elemSeenCount = new Map<number, number>();

  const roster = sc?.roster ?? [];
  const rosterToDraw =
    roster.length > 0 ? roster : [{ characterId: '1001', level: 80, constellation: 0, skillLevels: {} }];
  rosterToDraw.forEach((m, idx) => {
    const ch = charById.get(m.characterId);
    const elId = ch?.elementId ?? 0;
    const dupIdx = elemSeenCount.get(elId) ?? 0;
    elemSeenCount.set(elId, dupIdx + 1);
    const baseHex = getElementHexColor(ch?.elementId, isLight);
    const strokeHex = shadeElementHex(baseHex, dupIdx, isLight);
    const col = {
      stroke: strokeHex,
      fill: hexToRgba(strokeHex, isLight ? 0.19 : 0.25),
      hatched: dupIdx > 0,
    };
    actorStyleById.set(m.characterId, col);
    actorLaneY.set(m.characterId, yCursor);
    actorLaneRanges.push({ characterId: m.characterId, y1: yCursor, y2: yCursor + ACTOR_LANE_H });
    const cLabel = charName(m.characterId);
    const bustImg = getIconImage?.(ch?.hudBust ?? ch?.avatar ?? null) ?? null;
    drawLaneHeader(cLabel, `C${m.constellation} · Lv.${m.level}`, yCursor, ACTOR_LANE_H, idx % 2 === 1, {
      accentColor: col.stroke,
      iconImg: bustImg,
      iconFallbackText: cLabel,
      iconSize: 32,
    });
    yCursor += ACTOR_LANE_H;
  });

  const summonY = hasSummons ? yCursor : -1;
  if (hasSummons) {
    drawLaneHeader(
      s.laneSummons,
      s.timelineSummonMetaFmt
        .replace('{spawned}', String(res?.summonStats?.totalSpawned ?? 0))
        .replace('{ticks}', String(res?.summonStats?.totalTicks ?? 0)),
      summonY,
      SUMMON_LANE_H,
      true,
    );
    yCursor += SUMMON_LANE_H;
  }

  const enemyY = yCursor;
  const slotCount = 1 + (sc?.extraTargets?.length ?? 0);
  const activeEnemyEntry = sc ? catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId) : undefined;
  const enemyLaneTitle = activeEnemyEntry?.names[locale] ?? s.laneEnemy;
  const enemyScenarioSub =
    sc?.enemy.scenarioKey === 'sc1' ? s.enemyScenarioSc1 : s.enemyScenarioDefault;
  const enemyIconImg = activeEnemyEntry?.icon ? getIconImage?.(activeEnemyEntry.icon) ?? null : null;
  drawLaneHeader(
    slotCount > 1 ? `${enemyLaneTitle} (×${slotCount})` : enemyLaneTitle,
    enemyScenarioSub,
    enemyY,
    ENEMY_LANE_H,
    false,
    {
      accentColor: pal.crimson,
      iconImg: enemyIconImg,
      iconFallbackText: enemyLaneTitle,
      iconSize: 26,
      drawReticle: !activeEnemyEntry?.icon || activeEnemyEntry.isCustomDummy,
    },
  );
  yCursor += ENEMY_LANE_H;

  const buffY = yCursor;
  drawLaneHeader(s.laneBuffs, s.laneBuffsSub, buffY, buffLaneH, true);
  yCursor += buffLaneH;

  const curveY = yCursor;
  drawLaneHeader(s.laneTelemetry, s.laneTelemetrySub, curveY, CURVE_LANE_H, false);

  ctx.strokeStyle = pal.lineStrong;
  ctx.beginPath();
  ctx.moveTo(LEFT_GUTTER + 0.5, 0);
  ctx.lineTo(LEFT_GUTTER + 0.5, totalCanvasH);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, RULER_H + 0.5);
  ctx.lineTo(viewportWidth, RULER_H + 0.5);
  ctx.stroke();

  const hitBoxes: HitBox[] = [];
  const buffHitBoxes: BuffHitBox[] = [];
  if (!res) {
    return {
      hitBoxes,
      buffHitBoxes,
      actorLaneRanges,
      drawnIcons,
      maxTickRightX,
      rightSafeEdgeX,
      rightSafePad,
      rulerLabelCount,
    };
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(LEFT_GUTTER + 1, RULER_H, Math.max(0, viewportWidth - LEFT_GUTTER - 1), totalCanvasH - RULER_H);
  ctx.clip();

  const timeline = res.timeline;
  const selSet = new Set(selCmdIds.length > 0 ? selCmdIds : selCmdId ? [selCmdId] : []);

  // 1. Switch cutlines
  for (const sw of timeline.switches) {
    const sx = Math.round(msToX(sw.worldMs)) + 0.5;
    ctx.strokeStyle = sw.rejected ? pal.crimson : sw.coaxial ? pal.silver : pal.brass;
    ctx.lineWidth = sw.rejected ? 1.5 : 1.25;
    ctx.setLineDash(sw.coaxial ? [5, 3] : [2, 2]);
    ctx.beginPath();
    ctx.moveTo(sx, RULER_H);
    ctx.lineTo(sx, enemyY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 2. Actor Cast Bars
  const barAnchorPoint = new Map<string, { x: number; y: number }>();
  for (const bar of timeline.casts) {
    const laneY = actorLaneY.get(bar.characterId);
    if (laneY === undefined) continue;
    const x1 = msToX(bar.startMs);
    const x2 = msToX(bar.endMs);
    const barW = Math.max(14, x2 - x1);
    const barY = laneY + 10;
    const barH = ACTOR_LANE_H - 22;
    barAnchorPoint.set(bar.commandId, { x: x1, y: barY + barH / 2 });
    hitBoxes.push({ cmdId: bar.commandId, x: x1, y: barY, w: barW, h: barH, bar });

    const isRejected = bar.status === 'rejected' || bar.status === 'skipped_parent_failed';
    const isSelected = selSet.has(bar.commandId);
    const actorCol = actorStyleById.get(bar.characterId) ?? {
      stroke: pal.brass,
      fill: pal.brassFill,
      hatched: false,
    };

    ctx.fillStyle = isRejected ? pal.crimsonFill : actorCol.fill;
    ctx.fillRect(x1, barY, barW, barH);

    // Subtle diagonal stripe differentiation for 2nd+ teammate sharing the same element
    if (!isRejected && actorCol.hatched && barW > 18) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1 + 3, barY, barW - 3, barH);
      ctx.clip();
      ctx.strokeStyle = hexToRgba(actorCol.stroke, isLight ? 0.16 : 0.22);
      ctx.lineWidth = 1;
      for (let hx = x1 - barH; hx < x1 + barW + barH; hx += 10) {
        ctx.beginPath();
        ctx.moveTo(hx, barY + barH);
        ctx.lineTo(hx + barH, barY);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const window of bar.cancelWindows) {
      const cx1 = Math.max(x1, msToX(window.startMs));
      const cx2 = Math.min(x1 + barW, msToX(window.endMs));
      if (cx2 > cx1 + 1) {
        ctx.fillStyle = pal.tealFill;
        ctx.fillRect(cx1, barY + barH - 7, cx2 - cx1, 7);
        ctx.fillStyle = pal.teal;
        ctx.fillRect(cx1, barY + barH - 2, cx2 - cx1, 2);
      }
    }

    if (!isRejected && bar.coaxialStartMs !== null && bar.coaxialEndMs !== null) {
      const ox1 = Math.max(x1, msToX(bar.coaxialStartMs));
      const ox2 = Math.min(x1 + barW, msToX(bar.coaxialEndMs));
      if (ox2 > ox1 + 1) {
        ctx.fillStyle = pal.purpleFill;
        ctx.fillRect(ox1, barY, ox2 - ox1, 5);
      }
    }
    if (!isRejected && bar.offFieldAfterMs !== null) {
      const fx = Math.max(x1, msToX(bar.offFieldAfterMs));
      if (x1 + barW > fx + 2) {
        ctx.strokeStyle = pal.purple;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(fx, barY + 1, x1 + barW - fx, barH - 2);
        ctx.setLineDash([]);
      }
    }

    // B3: Switch Markers (`unSwitchable` bottom dashed lock + earliest off-field vertical dashed line)
    if (showSwitchMarks && !isRejected) {
      for (const us of bar.unSwitchableSpans ?? []) {
        const ux1 = Math.max(x1, msToX(us.startMs));
        const ux2 = Math.min(x1 + barW, msToX(us.endMs));
        if (ux2 > ux1 + 2) {
          ctx.strokeStyle = pal.crimson;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          ctx.moveTo(ux1, barY + barH + 3);
          ctx.lineTo(ux2, barY + barH + 3);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (bar.earliestCoaxialMs !== null && bar.earliestCoaxialMs !== undefined) {
        const ex = Math.round(msToX(bar.earliestCoaxialMs)) + 0.5;
        if (ex >= x1 + 2 && ex <= x1 + barW - 2) {
          ctx.strokeStyle = pal.teal;
          ctx.lineWidth = 1.75;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.moveTo(ex, barY - 2);
          ctx.lineTo(ex, barY + barH + 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    for (const hs of bar.hitStopWindows) {
      const hx1 = msToX(hs.startMs);
      const hx2 = msToX(hs.endMs);
      ctx.fillStyle = pal.amberFill;
      ctx.fillRect(hx1, barY, Math.max(3, hx2 - hx1), barH);
    }

    ctx.strokeStyle = isSelected ? pal.selectionRing : isRejected ? pal.crimson : actorCol.stroke;
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.strokeRect(x1 + 0.5, barY + 0.5, barW - 1, barH - 1);
    ctx.fillStyle = isRejected ? pal.crimson : actorCol.stroke;
    ctx.fillRect(x1, barY, 3, barH);

    const charEntry = charById.get(bar.characterId);
    const skIconImg =
      barW >= 54 ? getIconImage?.(resolveSkillIconPath(charEntry, bar.skillId)) ?? null : null;
    let labelLeft = x1 + 6;
    if (skIconImg) {
      const ix = x1 + 6;
      const iy = barY + Math.round((barH - 16) / 2);
      ctx.save();
      drawRoundedRectPath(ctx, ix, iy, 16, 16, 3);
      ctx.fillStyle = 'rgba(14, 12, 10, 0.76)';
      ctx.fill();
      ctx.drawImage(skIconImg, ix + 1, iy + 1, 14, 14);
      drawnIcons += 1;
      ctx.restore();
      labelLeft = ix + 19;
    }
    const maxLabelW = Math.max(8, x1 + barW - labelLeft - 4);

    const label = `${skillShort(bar.characterId, bar.skillId)}${
      bar.anchorType === 'relative' ? ` [F${bar.anchorValue}]` : ''
    }`;
    ctx.fillStyle = isRejected ? pal.crimson : pal.inkPrimary;
    ctx.font = '600 10.5px "Inter Variable", system-ui, sans-serif';
    if (barW > 30) {
      const clipped = truncateCanvasText(ctx, label, maxLabelW);
      if (clipped) ctx.fillText(clipped, labelLeft, barY + 14);
    }
    if (isRejected && bar.reasonCode && barW > 24) {
      ctx.fillStyle = pal.crimson;
      ctx.font = '500 9px "Inter Variable", "IBM Plex Mono", system-ui, sans-serif';
      const shortReason = formatShortRejectionReason(bar.reasonCode, s, locale);
      const reasonClip = truncateCanvasText(ctx, `✕ ${shortReason}`, maxLabelW);
      if (reasonClip) ctx.fillText(reasonClip, labelLeft, barY + 25);
    }

    for (const hMs of bar.hitWorldMs) {
      const hx = msToX(hMs);
      const hy = barY + barH / 2;
      ctx.fillStyle = pal.amber;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 5);
      ctx.lineTo(hx + 4.5, hy);
      ctx.lineTo(hx, hy + 5);
      ctx.lineTo(hx - 4.5, hy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 2b. Relative Anchor Bezier Connectors
  for (const bar of timeline.casts) {
    if (bar.anchorType !== 'relative' || !bar.parentCommandId) continue;
    const pPt = barAnchorPoint.get(bar.parentCommandId);
    const cPt = barAnchorPoint.get(bar.commandId);
    if (!pPt || !cPt) continue;
    ctx.strokeStyle = bar.status === 'rejected' ? pal.crimson : pal.teal;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const topY = Math.min(pPt.y, cPt.y) - 18;
    ctx.moveTo(pPt.x + 2, pPt.y - 12);
    ctx.bezierCurveTo(pPt.x + 2, topY, cPt.x, topY, cPt.x, cPt.y - 12);
    ctx.stroke();
  }

  // 2c. Summons
  if (hasSummons && summonY >= 0 && timeline.summonSpans) {
    const visibleSummons = timeline.summonSpans.filter(
      (span) => span.endMs >= viewStartMs && span.startMs <= viewStartMs + viewSpanMs,
    );
    visibleSummons.forEach((sp, idx) => {
      const sx1 = msToX(sp.startMs);
      const sx2 = msToX(sp.endMs);
      const sw = Math.max(8, sx2 - sx1);
      const rowY = summonY + 5 + (idx % 2) * 16;
      const barH = 13;
      ctx.fillStyle = sp.kind === 'trap' ? pal.tealFill : pal.brassFill;
      ctx.fillRect(sx1, rowY, sw, barH);
      ctx.strokeStyle = sp.kind === 'trap' ? pal.teal : pal.brass;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(sx1 + 0.5, rowY + 0.5, sw - 1, barH - 1);
      if (sw > 36) {
        ctx.fillStyle = pal.inkPrimary;
        ctx.font = '500 8.5px "Inter Variable", system-ui, sans-serif';
        const spName = formatSummonDisplayName(sp.summonId, locale);
        const spClip = truncateCanvasText(ctx, spName, sw - 6);
        if (spClip) ctx.fillText(spClip, sx1 + 3, rowY + 9.5);
      }
      for (const tMs of sp.tickWorldMs) {
        const tx = msToX(tMs);
        const ty = rowY + barH / 2;
        ctx.fillStyle = pal.teal;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 3.5);
        ctx.lineTo(tx + 3.5, ty);
        ctx.lineTo(tx, ty + 3.5);
        ctx.lineTo(tx - 3.5, ty);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  // 3. Enemy Lane
  for (const ws of timeline.weakSpans) {
    const wx1 = msToX(ws.startMs);
    const wx2 = msToX(ws.endMs);
    ctx.fillStyle = pal.tealFill;
    ctx.fillRect(wx1, enemyY + 3, Math.max(4, wx2 - wx1), ENEMY_LANE_H - 6);
  }
  for (const eb of timeline.enemyBars) {
    const ex1 = msToX(eb.startMs);
    const ex2 = msToX(eb.endMs);
    const ey = enemyY + 10;
    const eh = ENEMY_LANE_H - 20;
    ctx.fillStyle = pal.crimsonFill;
    ctx.fillRect(ex1, ey, Math.max(12, ex2 - ex1), eh);
    ctx.strokeStyle = pal.crimson;
    ctx.lineWidth = 1;
    ctx.strokeRect(ex1 + 0.5, ey + 0.5, Math.max(12, ex2 - ex1) - 1, eh - 1);
    if (eb.warningStartMs !== null && eb.warningEndMs !== null) {
      const wy1 = msToX(eb.warningStartMs);
      const wy2 = msToX(eb.warningEndMs);
      ctx.fillStyle = pal.amberFill;
      ctx.fillRect(wy1, ey + 2, Math.max(4, wy2 - wy1), eh - 4);
      ctx.strokeStyle = pal.amber;
      ctx.strokeRect(wy1 + 0.5, ey + 2.5, Math.max(4, wy2 - wy1) - 1, eh - 5);
    }
    for (const hMs of eb.hitWorldMs) {
      const hx = msToX(hMs);
      ctx.strokeStyle = pal.crimson;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, enemyY + 4);
      ctx.lineTo(hx, enemyY + ENEMY_LANE_H - 4);
      ctx.stroke();
      ctx.fillStyle = pal.crimson;
      ctx.beginPath();
      ctx.arc(hx, ey + eh / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '500 9.5px "Inter Variable", system-ui, sans-serif';
    const moveLabel = formatEnemyMoveShortName(sc?.enemy.enemyId ?? '', eb.skillTagId, catalog, locale);
    const ebClip = truncateCanvasText(ctx, moveLabel, Math.max(10, ex2 - ex1 - 6));
    if (ebClip) ctx.fillText(ebClip, ex1 + 4, ey + 15);
  }
  for (const rm of timeline.resonanceMarkers ?? []) {
    const rx = msToX(rm.worldMs);
    const ry = enemyY + 9;
    const elColor = getElementHexColor(rm.element, isLight);
    ctx.strokeStyle = elColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx, enemyY + 2);
    ctx.lineTo(rx, enemyY + ENEMY_LANE_H - 2);
    ctx.stroke();
    ctx.fillStyle = elColor;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 5);
    ctx.lineTo(rx + 5, ry);
    ctx.lineTo(rx, ry + 5);
    ctx.lineTo(rx - 5, ry);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.selectionRing;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = elColor;
    ctx.font = '700 9px "Inter Variable", "IBM Plex Mono", system-ui, sans-serif';
    const badgeStr = formatElementShortBadge(rm.element, locale);
    const badgeW = ctx.measureText(badgeStr).width;
    if (rx + 6 + badgeW <= rightSafeEdgeX) {
      ctx.fillText(badgeStr, rx + 6, ry + 3);
    } else if (rx - 6 - badgeW >= LEFT_GUTTER + 4) {
      ctx.textAlign = 'right';
      ctx.fillText(badgeStr, rx - 6, ry + 3);
      ctx.textAlign = 'left';
    }
  }

  // 4. Buff Spans
  for (const { span: bs, row } of packedBuffs) {
    if (bs.endMs < viewStartMs || bs.startMs > viewStartMs + viewSpanMs) continue;
    const bx1 = msToX(bs.startMs);
    const bx2 = msToX(bs.endMs);
    const bw = Math.max(6, bx2 - bx1);
    const rowY = buffY + 6 + row * BUFF_ROW_STEP;
    ctx.fillStyle = pal.purpleFill;
    ctx.fillRect(bx1, rowY, bw, 12);
    ctx.strokeStyle = pal.purple;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(bx1 + 0.5, rowY + 0.5, bw - 1, 11);
    buffHitBoxes.push({ x: bx1, y: rowY, w: bw, h: 12, span: bs });
    if (bw > 28) {
      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '500 9px "Inter Variable", system-ui, sans-serif';
      const txt = truncateCanvasText(ctx, buffDisplayText(bs.buffId, bs.maxStacks), bw - 6);
      if (txt) ctx.fillText(txt, bx1 + 3, rowY + 9);
    }
  }

  // 5. Telemetry Curves
  const cols = res.columns;
  if (cols.sampleCount > 1) {
    const rawMaxDmg = findArrayPeak(cols.cumDamage, cols.sampleCount);
    const maxDmgScale = Math.max(1, rawMaxDmg);
    const rawMaxShield = findArrayPeak(cols.teamShield, cols.sampleCount);
    const maxShieldScale = Math.max(1, rawMaxShield);
    const maxEnergy = findArrayPeak(cols.energy, cols.sampleCount);
    const maxStun = findArrayPeak(cols.stun, cols.sampleCount);
    const maxPShield = findArrayPeak(cols.personalShield, cols.sampleCount);
    const headerY = curveY + 13;
    const cTop = curveY + 23;
    const cBot = curveY + CURVE_LANE_H - 8;
    const cSpan = Math.max(12, cBot - cTop);

    let hdrX = LEFT_GUTTER + 6;
    const drawHeaderTag = (text: string, color: string) => {
      ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, monospace';
      const w = ctx.measureText(text).width;
      if (hdrX + w > viewportWidth - 6) return;
      ctx.fillStyle = color;
      ctx.fillText(text, hdrX, headerY);
      hdrX += w + 10;
    };
    drawHeaderTag(`[${s.canvasIndepScaleTag}]`, pal.inkMuted);
    drawHeaderTag(`${s.canvasDamageShort} ${Math.round(rawMaxDmg).toLocaleString()}`, pal.brass);
    if (rawMaxShield > 1.5) {
      drawHeaderTag(`${s.canvasShieldShort} ${Math.round(rawMaxShield).toLocaleString()}`, pal.silver);
    }
    if (maxEnergy > 0) drawHeaderTag(`${s.legendEnergyCurve} ↑${maxEnergy.toFixed(1)}`, pal.amber);
    if (maxStun > 0) drawHeaderTag(`${s.legendStunCurve} ↑${Math.round(maxStun)}`, pal.crimson);
    if (maxPShield > 0) drawHeaderTag(`${s.legendPersonalShield} ↑${Math.round(maxPShield)}`, pal.teal);

    ctx.beginPath();
    for (let i = 0; i < cols.sampleCount; i++) {
      const px = msToX(cols.timeMs[i]!);
      const py = cBot - (cols.cumDamage[i]! / maxDmgScale) * cSpan;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.brass;
    ctx.lineWidth = 1.75;
    ctx.stroke();
    ctx.lineTo(msToX(cols.timeMs[cols.sampleCount - 1]!), cBot);
    ctx.lineTo(msToX(cols.timeMs[0]!), cBot);
    ctx.closePath();
    ctx.fillStyle = pal.brassFill;
    ctx.fill();

    if (rawMaxShield > 1.5) {
      ctx.beginPath();
      for (let i = 0; i < cols.sampleCount; i++) {
        const px = msToX(cols.timeMs[i]!);
        const py = cBot - (cols.teamShield[i]! / maxShieldScale) * cSpan;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = pal.silver;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const auxSeries = [
      [cols.energy, maxEnergy, pal.amber],
      [cols.stun, maxStun, pal.crimson],
      [cols.personalShield, maxPShield, pal.teal],
    ] as const;
    for (const [points, peak, color] of auxSeries) {
      if (peak <= 0) continue;
      ctx.beginPath();
      for (let i = 0; i < cols.sampleCount; i++) {
        const px = msToX(cols.timeMs[i]!);
        const py = cBot - (points[i]! / peak) * cSpan;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
  }

  // B3: Draggable Opening+Cycle Split Line
  if (cycleSplitMs !== null) {
    const sx = Math.round(msToX(cycleSplitMs)) + 0.5;
    if (sx >= LEFT_GUTTER && sx <= viewportWidth) {
      ctx.strokeStyle = pal.teal;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(sx, RULER_H);
      ctx.lineTo(sx, totalCanvasH - PAD_BOTTOM);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.teal;
      ctx.font = '600 9.5px "IBM Plex Mono", ui-monospace, monospace';
      const splitStr = s.cycleSplitLabelFmt.replace('{sec}', (cycleSplitMs / 1000).toFixed(2));
      const splitW = ctx.measureText(splitStr).width;
      if (sx + 5 + splitW <= rightSafeEdgeX) {
        ctx.fillText(splitStr, sx + 5, RULER_H + 12);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(splitStr, Math.min(sx - 5, rightSafeEdgeX), RULER_H + 12);
        ctx.textAlign = 'left';
      }
    }
  }

  // B2: Pinned HUD Playhead Cursor
  const activeCursorMs = cursorPinned && cursorWorldMs !== null ? cursorWorldMs : hoverCrosshairMs;
  if (activeCursorMs !== null) {
    const cx = Math.round(msToX(activeCursorMs)) + 0.5;
    if (cx >= LEFT_GUTTER && cx <= viewportWidth) {
      ctx.strokeStyle = cursorPinned ? pal.amber : pal.brass;
      ctx.lineWidth = cursorPinned ? 1.75 : 1;
      ctx.setLineDash(cursorPinned ? [] : [3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, RULER_H);
      ctx.lineTo(cx, totalCanvasH - PAD_BOTTOM);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // B2: Marquee multi-select rectangle
  if (marqueeRect) {
    const rx = Math.min(marqueeRect.x1, marqueeRect.x2);
    const ry = Math.min(marqueeRect.y1, marqueeRect.y2);
    const rw = Math.abs(marqueeRect.x2 - marqueeRect.x1);
    const rh = Math.abs(marqueeRect.y2 - marqueeRect.y1);
    ctx.fillStyle = pal.brassFill;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = pal.brass;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 2]);
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    ctx.setLineDash([]);
  }

  ctx.restore();
  return {
    hitBoxes,
    buffHitBoxes,
    actorLaneRanges,
    drawnIcons,
    maxTickRightX,
    rightSafeEdgeX,
    rightSafePad,
    rulerLabelCount,
  };
}
