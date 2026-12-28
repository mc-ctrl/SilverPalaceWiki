import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';
import type { EnemyMoveLocalePack } from '../data/enemyMoveStrings';
import {
  computeTrackBarGeometry,
  formatAngleRange,
  formatCompactNum,
  formatDistanceMeters,
  formatEnemyMoveTitle,
  formatEnemyMultiplier,
  formatEnemyScaleRange,
  formatFrameRange,
  formatFrameValue,
  formatHpRatioRange,
  summarizeEnemyStatePoise,
  type ActionTimeUnit,
  type EnemyBlockDefenseWindow,
  type EnemyHitEvent,
  type EnemyMoveEntry,
  type EnemyMoveState,
  type EnemyMovesShard,
  type EnemyScenarioEntry,
  type EnemyWarningColor,
} from '../data/enemyMoves';

const dictCache = new Map<Locale, Promise<EnemyMoveLocalePack>>();
const shardCache = new Map<string, Promise<EnemyMovesShard>>();

type FilterKey =
  | 'all'
  | 'yellow'
  | 'red'
  | 'blue'
  | 'high_break'
  | 'undefusable'
  | 'summon'
  | 'special'
  | 'poise'
  | 'vulnerable'
  | 'block';

type ViewMode = 'timeline' | 'table';

function esc(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTpl(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

function activeLocale(): Locale {
  const raw = window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh';
  return (raw in ASSET_MANIFEST.enemyMovesI18n ? raw : 'zh') as Locale;
}

function loadDict(lang: Locale): Promise<EnemyMoveLocalePack> {
  const existing = dictCache.get(lang);
  if (existing) return existing;
  const url = ASSET_MANIFEST.enemyMovesI18n[lang] || ASSET_MANIFEST.enemyMovesI18n.zh;
  const req = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<EnemyMoveLocalePack>;
    })
    .catch((err) => {
      dictCache.delete(lang);
      throw err;
    });
  dictCache.set(lang, req);
  return req;
}

function loadShard(url: string): Promise<EnemyMovesShard> {
  const existing = shardCache.get(url);
  if (existing) return existing;
  const req = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<EnemyMovesShard>;
    })
    .catch((err) => {
      shardCache.delete(url);
      throw err;
    });
  shardCache.set(url, req);
  return req;
}

function localizedVal(map: Record<string, string> | undefined, lang: Locale): string {
  if (!map) return '';
  return map[lang]?.trim() || map.zh?.trim() || map.en?.trim() || '';
}

function formatSec(val: number | null | undefined, dict: EnemyMoveLocalePack): string {
  if (val == null || !Number.isFinite(val)) return dict.unsetLabel;
  return `${formatCompactNum(val)}${dict.secUnit}`;
}

function scenarioDisplayName(
  sc: EnemyScenarioEntry,
  all: EnemyScenarioEntry[],
  dict: EnemyMoveLocalePack,
): string {
  const base = dict.scenarioKinds[sc.kind] ?? dict.scenarioKinds.custom;
  if (sc.key === 'default') return base;
  const sameKind = all.filter((x) => x.kind === sc.kind);
  if (sameKind.length <= 1) return base;
  const idx = sameKind.findIndex((x) => x.key === sc.key) + 1;
  return fmtTpl(dict.scenarioVariantNumFmt, { kind: base, n: idx });
}

function moveWarnings(move: EnemyMoveEntry): EnemyWarningColor[] {
  return move.title_spec.warnings;
}

function moveMatchesFilter(move: EnemyMoveEntry, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  const warns = moveWarnings(move);
  const sum = move.attack_summary;
  if (filter === 'yellow') return warns.includes('yellow');
  if (filter === 'red') return warns.includes('red');
  if (filter === 'blue') return warns.includes('blue');
  if (filter === 'high_break') {
    return sum.breaks_super_armor_normal || (sum.max_break_force ?? 0) >= 80;
  }
  if (filter === 'undefusable') return sum.has_undefusable;
  if (filter === 'summon') {
    return (
      sum.special_tags.includes('summon') ||
      move.states.some((s) =>
        s.hits.some((h) => h.kind === 'summon_spawn' || h.kind === 'summon_entity'),
      )
    );
  }
  if (filter === 'special') {
    return (
      sum.has_interval_multi_hit ||
      sum.has_true_damage ||
      sum.has_same_team_effect ||
      sum.special_tags.some((t) =>
        ['sweep', 'charge', 'traction', 'blind', 'applies_buff'].includes(t),
      )
    );
  }
  if (filter === 'poise') {
    return move.states.some((s) => {
      const ps = summarizeEnemyStatePoise(s.poise_defense);
      return (
        ps.hasSuperArmor ||
        ps.hasSuperArmorNormal ||
        ps.hasInvincible ||
        ps.hasInJudgement ||
        ps.hasLockStun ||
        ps.hasLockStunValue ||
        ps.hasStaggerLock
      );
    });
  }
  if (filter === 'vulnerable') {
    return move.states.some((s) => summarizeEnemyStatePoise(s.poise_defense).hasVulnerableWindow);
  }
  if (filter === 'block') {
    return move.states.some((s) => s.poise_defense.block_defense.length > 0);
  }
  return true;
}

function formatParryBonusParts(
  stunAdd: number | undefined,
  bleedAdd: number | undefined,
  lang: Locale,
): string {
  const parts: string[] = [];
  const isZh = lang === 'zh' || lang === 'zhtw';
  if (stunAdd && stunAdd > 0) {
    parts.push(isZh ? `+${formatCompactNum(stunAdd)} 晕眩` : `+${formatCompactNum(stunAdd)} Stun`);
  }
  if (bleedAdd && bleedAdd > 0) {
    parts.push(isZh ? `+${formatCompactNum(bleedAdd)} 异常` : `+${formatCompactNum(bleedAdd)} Bleed`);
  }
  return parts.join(' / ');
}

function renderAttackTagsHtml(
  move: EnemyMoveEntry,
  dict: EnemyMoveLocalePack,
  compact = false,
): string {
  const sum = move.attack_summary;
  const pills: string[] = [];

  for (const bt of sum.blood_types) {
    const lbl = dict.bloodTypes[bt] ?? bt;
    const cls = bt === 'Silver' ? 'em-tag em-tag--silver' : `em-tag em-tag--elem em-tag--elem-${bt.toLowerCase()}`;
    pills.push(`<span class="${cls}">${esc(lbl)}</span>`);
  }
  for (const at of sum.attack_types) {
    const lbl = at === 'Melee' ? dict.attackTypeMelee : at === 'Range' ? dict.attackTypeRange : at;
    pills.push(`<span class="em-tag">${esc(lbl)}</span>`);
  }
  for (const st of sum.strike_types) {
    const lbl =
      st === 'Strike'
        ? dict.strikeStrike
        : st === 'Slash'
          ? dict.strikeSlash
          : st === 'Pierce'
            ? dict.strikePierce
            : st;
    pills.push(`<span class="em-tag em-tag--strike">${esc(lbl)}</span>`);
  }
  if (sum.has_true_damage) {
    pills.push(`<span class="em-tag em-tag--true-dmg">${esc(dict.trueDamageTag)}</span>`);
  }
  if (sum.breaks_super_armor_normal) {
    pills.push(`<span class="em-tag em-tag--break-sa">${esc(dict.breakSuperArmorTag)}</span>`);
  }
  if (sum.has_undefusable) {
    pills.push(`<span class="em-tag em-tag--undefuse">${esc(dict.undefusableTag)}</span>`);
  }
  if (sum.can_clash && !compact) {
    pills.push(`<span class="em-tag em-tag--clash">${esc(dict.clashableTag)}</span>`);
  }
  if (sum.has_interval_multi_hit) {
    pills.push(`<span class="em-tag em-tag--special">${esc(dict.intervalMultiHitTag)}</span>`);
  }
  if (sum.has_same_team_effect) {
    pills.push(`<span class="em-tag em-tag--ally" title="${esc(dict.sameTeamNote)}">${esc(dict.sameTeamTag)}</span>`);
  }
  const tagMap: Record<string, string> = {
    sweep: dict.sweepTag,
    charge: dict.chargeTag,
    traction: dict.tractionTag,
    blind: dict.blindTag,
    applies_buff: dict.appliesBuffTag,
    block_defense: dict.blockDefenseTag,
  };
  for (const sp of sum.special_tags) {
    if (tagMap[sp]) {
      pills.push(`<span class="em-tag em-tag--special">${esc(tagMap[sp])}</span>`);
    }
  }
  return pills.join('');
}

function renderScaleSummaryText(move: EnemyMoveEntry, dict: EnemyMoveLocalePack): string {
  const sum = move.attack_summary;
  if (sum.hit_count === 0) {
    if (sum.has_same_team_effect) return dict.sameTeamTag;
    if (sum.special_tags.includes('block_defense')) return dict.blockDefenseTag;
    if (sum.special_tags.includes('summon')) return dict.summonTag;
    return dict.unsetLabel;
  }
  const rangeStr = formatEnemyScaleRange(sum, dict.zeroDamageTag, dict.unsetLabel);
  const srcParts = sum.source_attrs
    .filter((a) => a !== 'Causer_ATK')
    .map((a) => dict.sourceAttrs[a] ?? a);
  const attrSuffix =
    srcParts.length > 0
      ? ` ${srcParts.join('/')}`
      : sum.scale_max && sum.scale_max > 0
        ? ` ${dict.sourceAttrs.Causer_ATK ?? 'ATK'}`
        : '';
  const hitPrefix = sum.hit_count > 1 ? `${fmtTpl(dict.hitsCountFmt, { n: sum.hit_count })} · ` : '';
  return `${hitPrefix}${rangeStr}${attrSuffix}`;
}

interface TimelineBarSpec {
  label: string;
  title: string;
  variant: string;
  start: number | null;
  end: number | null;
  continueFrames?: number;
  implicitStart?: boolean;
  conditional?: boolean;
}

function renderTimelineTrack(
  trackLabel: string,
  bars: TimelineBarSpec[],
  scaleHorizon: number,
  unit: ActionTimeUnit,
  dict: EnemyMoveLocalePack,
): string {
  if (bars.length === 0) return '';
  const rowsHtml = bars
    .map((b) => {
      const geo = computeTrackBarGeometry(b.start, b.end, scaleHorizon, b.continueFrames ?? 0);
      const rangeText = formatFrameRange(b.start, b.end, unit, b.implicitStart);
      const contText =
        b.continueFrames && b.continueFrames > 0
          ? ` ${fmtTpl(dict.continueSuffixFmt, { v: formatFrameValue(b.continueFrames, unit) })}`
          : '';
      const condHtml = b.conditional
        ? `<span class="em-mini-flag">${esc(dict.conditionalBadge)}</span>`
        : '';
      const contBar =
        geo.continueWidthPct > 0
          ? `<span class="em-bar em-bar--${esc(b.variant)} em-bar--continue" style="left:${geo.continueLeftPct}%;width:${geo.continueWidthPct}%"></span>`
          : '';
      const impAttr = b.implicitStart ? ` title="${esc(dict.implicitStartTitle)}"` : '';
      return `
        <div class="em-track-row">
          <div class="em-track-caption" title="${esc(b.title)}">
            <span class="em-dot em-dot--${esc(b.variant)}" aria-hidden="true"></span>
            <span class="em-track-name">${esc(b.label)}</span>
            <span class="em-track-range mono-num"${impAttr}>${esc(rangeText)}${esc(contText)}</span>
            ${condHtml}
          </div>
          <div class="em-track-lane" title="${esc(b.title)}">
            ${geo.widthPct > 0 ? `<span class="em-bar em-bar--${esc(b.variant)}" style="left:${geo.leftPct}%;width:${geo.widthPct}%"></span>` : ''}
            ${contBar}
          </div>
        </div>`;
    })
    .join('');

  return `
    <div class="em-track-group">
      <div class="em-track-group__label">${esc(trackLabel)}</div>
      <div class="em-track-group__rows">${rowsHtml}</div>
    </div>`;
}

function renderHitDetailsTable(
  st: EnemyMoveState,
  unit: ActionTimeUnit,
  dict: EnemyMoveLocalePack,
  lang: Locale,
): string {
  const totalItems = st.hits.length + st.poise_defense.block_defense.length;
  if (totalItems === 0) return '';

  const hitRows = st.hits
    .map((h: EnemyHitEvent) => {
      const rangeStr = formatFrameRange(h.start_frame, h.end_frame, unit);
      let srcText = dict.hitKindLabels[h.kind] ?? h.kind;
      if (h.kind === 'summon_spawn' || h.kind === 'summon_entity') {
        const stLbl = h.summon_type === 'trap' ? dict.summonTrapLabel : dict.summonFlyerLabel;
        srcText = `${srcText} (${stLbl})`;
      }
      if (h.trace_frequency === 'Interval' && h.trace_interval_sec != null) {
        srcText += ` · ${fmtTpl(dict.intervalMultiHitFmt, { s: formatCompactNum(h.trace_interval_sec) })}`;
        if (h.max_hit_count != null) srcText += ` ×≤${h.max_hit_count}`;
      }

      // Multiplier + attribute
      let mulHtml = esc(dict.unsetLabel);
      if (h.scale != null) {
        const parts: string[] = [];
        if (h.scale === 0 || h.zero_damage_hidden) {
          parts.push(`<span class="em-tag em-tag--muted">${esc(dict.zeroDamageTag)}</span>`);
        } else {
          const srcAttr = h.source_attr ? (dict.sourceAttrs[h.source_attr] ?? h.source_attr) : (dict.sourceAttrs.Causer_ATK ?? 'ATK');
          const addStr = h.flat_add && h.flat_add !== 0 ? ` + ${formatCompactNum(h.flat_add)}` : '';
          parts.push(`<strong class="mono-num">${esc(formatEnemyMultiplier(h.scale))}${esc(addStr)}</strong> <small>${esc(srcAttr)}</small>`);
        }
        if (h.damage_cal_type === 'Truth_Damage') {
          parts.push(`<span class="em-tag em-tag--true-dmg">${esc(dict.trueDamageTag)}</span>`);
        }
        if (h.blood_type) {
          const bLbl = dict.bloodTypes[h.blood_type] ?? h.blood_type;
          const bCls = h.blood_type === 'Silver' ? 'em-tag em-tag--silver' : `em-tag em-tag--elem em-tag--elem-${h.blood_type.toLowerCase()}`;
          parts.push(`<span class="${bCls}">${esc(bLbl)}</span>`);
        }
        mulHtml = parts.join(' ');
      }

      // Attack tags
      const tagPills: string[] = [];
      if (h.attack_type) {
        tagPills.push(`<span class="em-tag">${esc(h.attack_type === 'Melee' ? dict.attackTypeMelee : dict.attackTypeRange)}</span>`);
      }
      if (h.strike_type) {
        const sLbl =
          h.strike_type === 'Strike'
            ? dict.strikeStrike
            : h.strike_type === 'Slash'
              ? dict.strikeSlash
              : dict.strikePierce;
        tagPills.push(`<span class="em-tag em-tag--strike">${esc(sLbl)}</span>`);
      }
      if (h.target_scope === 'SameTeam') {
        tagPills.push(`<span class="em-tag em-tag--ally">${esc(dict.sameTeamTag)}</span>`);
      }
      if (h.sweep) tagPills.push(`<span class="em-tag em-tag--special">${esc(dict.sweepTag)}</span>`);
      if (h.is_charge_flag) tagPills.push(`<span class="em-tag em-tag--special">${esc(dict.chargeTag)}</span>`);
      if (h.has_traction) tagPills.push(`<span class="em-tag em-tag--special">${esc(dict.tractionTag)}</span>`);
      if (h.event_type === 'Blind') tagPills.push(`<span class="em-tag em-tag--special">${esc(dict.blindTag)}</span>`);
      if (h.applies_buff) tagPills.push(`<span class="em-tag em-tag--special">${esc(dict.appliesBuffTag)}</span>`);

      // Break / Block / Part
      const breakParts: string[] = [];
      if (h.break_force != null) {
        const highCls = h.break_force >= 200 ? ' em-bf--extreme' : '';
        breakParts.push(`<span class="mono-num${highCls}">${esc(dict.shortBreakForce)} ${esc(formatCompactNum(h.break_force))}</span>`);
      }
      if (h.break_super_armor_normal) {
        breakParts.push(`<span class="em-tag em-tag--break-sa">${esc(dict.breakSuperArmorTag)}</span>`);
      }
      if (h.break_block != null) {
        breakParts.push(`<span class="mono-num em-muted">${esc(dict.shortBreakBlock)} ${esc(formatCompactNum(h.break_block))}</span>`);
      }
      if (h.body_part_force != null) {
        breakParts.push(`<span class="mono-num em-muted">${esc(dict.shortBodyPartForce)} ${esc(formatCompactNum(h.body_part_force))}</span>`);
      }

      // Ground / Air / Lying HitType Lv.0-9
      const fmtHitLv = (hp: { type: string; priority: number } | null | undefined) =>
        hp ? `${dict.hitTypes[hp.type] ?? hp.type} Lv.${hp.priority}` : dict.unsetLabel;
      const posturesHtml =
        h.ground_hit || h.air_hit || h.lying_hit
          ? h.ground_hit?.type === h.air_hit?.type && h.ground_hit?.type === h.lying_hit?.type
            ? `<span class="mono-num">${esc(fmtHitLv(h.ground_hit))}</span>`
            : `<span class="mono-num">${esc(fmtHitLv(h.ground_hit))} / ${esc(fmtHitLv(h.air_hit))} / ${esc(fmtHitLv(h.lying_hit))}</span>`
          : esc(dict.unsetLabel);

      // Defuse / Clash / Parry Bonus / Sparse extras
      const interParts: string[] = [];
      if (h.can_be_defuse === false) {
        interParts.push(`<span class="em-tag em-tag--undefuse">${esc(dict.undefusableTag)}</span>`);
      } else if (h.can_be_defuse === true) {
        interParts.push(`<span class="em-tag em-tag--ok">${esc(dict.defusableTag)}</span>`);
      }
      if (h.enable_clash_trigger === true) {
        interParts.push(`<span class="em-tag em-tag--clash">${esc(dict.clashableTag)}</span>`);
      }
      const pb = formatParryBonusParts(h.parry_stun_add, h.parry_bleed_add, lang);
      if (pb) {
        interParts.push(`<span class="em-tag em-tag--parry">${esc(fmtTpl(dict.parryBonusFmt, { parts: pb }))}</span>`);
      }
      if (h.stun_hit && h.stun_hit > 0) {
        interParts.push(`<span class="mono-num em-muted">${esc(dict.sparseStunLabel)} +${esc(formatCompactNum(h.stun_hit))}</span>`);
      }
      if (h.light_bleed_energy && h.light_bleed_energy > 0) {
        interParts.push(`<span class="mono-num em-muted">${esc(dict.sparseEnergyLabel)} +${esc(formatCompactNum(h.light_bleed_energy))}</span>`);
      }
      if (h.imbalance_add && h.imbalance_add > 0) {
        interParts.push(`<span class="mono-num em-muted">${esc(dict.sparseImbalanceLabel)} +${esc(formatCompactNum(h.imbalance_add))}</span>`);
      }

      // Hitstun (Move/Dodge) & Hitstop (Self/Target)
      const stunParts: string[] = [];
      if (h.move_stun_sec != null || h.dodge_stun_sec != null) {
        stunParts.push(
          `<span class="mono-num">${esc(h.move_stun_sec != null ? `${formatCompactNum(h.move_stun_sec)}s` : dict.unsetLabel)} / ${esc(h.dodge_stun_sec != null ? `${formatCompactNum(h.dodge_stun_sec)}s` : dict.unsetLabel)}</span>`,
        );
      }
      if (h.hitstop_self_sec != null || h.hitstop_target_sec != null) {
        stunParts.push(
          `<span class="mono-num em-muted">${esc(fmtTpl(dict.hitstopShortFmt, {
            a: formatCompactNum(h.hitstop_self_sec ?? 0),
            b: formatCompactNum(h.hitstop_target_sec ?? 0),
          }))}</span>`,
        );
      }

      return `
        <tr class="${h.target_scope === 'SameTeam' ? 'em-hit-row--ally' : ''}">
          <td class="mono-num em-nowrap">${esc(rangeStr)}</td>
          <td>${esc(srcText)}</td>
          <td>${mulHtml}</td>
          <td><div class="em-tag-row">${tagPills.length ? tagPills.join('') : esc(dict.unsetLabel)}</div></td>
          <td><div class="em-tag-row">${breakParts.length ? breakParts.join(' ') : esc(dict.unsetLabel)}</div></td>
          <td>${posturesHtml}</td>
          <td><div class="em-tag-row">${interParts.length ? interParts.join('') : esc(dict.unsetLabel)}</div></td>
          <td>${stunParts.length ? stunParts.join('<br/>') : esc(dict.unsetLabel)}</td>
        </tr>`;
    })
    .join('');

  const blockBoxes = st.poise_defense.block_defense
    .map((bd: EnemyBlockDefenseWindow) => {
      const rangeStr = formatFrameRange(bd.start_frame, bd.end_frame, unit);
      const spec = fmtTpl(dict.blockDetailFmt, {
        val: formatCompactNum(bd.defense_value),
        hits: formatCompactNum(bd.max_hit_count),
        dur: formatCompactNum(bd.duration_sec),
      });
      const extras: string[] = [];
      if (bd.block_tenacity && bd.block_tenacity > 0) {
        extras.push(`${dict.baseTenacityLabel} +${formatCompactNum(bd.block_tenacity)}`);
      }
      if (bd.receive_attack_types?.length) {
        const atkLbls = bd.receive_attack_types.map((t) =>
          t === 'Melee' ? dict.attackTypeMelee : t === 'Range' ? dict.attackTypeRange : t,
        );
        extras.push(atkLbls.join(' / '));
      }
      if (bd.immunity_elements?.length) {
        const immLbls = bd.immunity_elements.map((e) => dict.bloodTypes[e] ?? e);
        extras.push(`${dict.blockImmunityLabel}: ${immLbls.join(' · ')}`);
      }
      return `
        <div class="em-block-box">
          <strong>${esc(dict.blockDefenseTag)}</strong>
          <span class="mono-num">${esc(rangeStr)}</span>
          <span>${esc(spec)}</span>
          ${extras.length ? `<span class="em-muted">${esc(extras.join(' · '))}</span>` : ''}
        </div>`;
    })
    .join('');

  return `
    <details class="em-subdrawer">
      <summary>${esc(fmtTpl(dict.hitDetailsSummaryFmt, { n: totalItems }))}</summary>
      ${
        st.hits.length > 0
          ? `<div class="em-table-scroll">
              <table class="attr-table em-hit-table">
                <thead>
                  <tr>
                    <th>${esc(dict.colFrames)}</th>
                    <th>${esc(dict.colSource)}</th>
                    <th>${esc(dict.colMultiplier)}</th>
                    <th>${esc(dict.colAttackTags)}</th>
                    <th>${esc(dict.colBreakPoise)}</th>
                    <th>${esc(dict.colPostures)}</th>
                    <th>${esc(dict.colInteract)}</th>
                    <th>${esc(dict.colStunHitstop)}</th>
                  </tr>
                </thead>
                <tbody>${hitRows}</tbody>
              </table>
            </div>`
          : ''
      }
      ${blockBoxes}
    </details>`;
}

function renderPhaseBlock(
  st: EnemyMoveState,
  unit: ActionTimeUnit,
  dict: EnemyMoveLocalePack,
  lang: Locale,
): string {
  // Compute scale horizon safely including continuation frames
  let scaleHorizon = Math.max(1, st.horizon);
  const bump = (ef: number | null | undefined, cont = 0) => {
    if (ef != null && ef + cont > scaleHorizon) scaleHorizon = ef + cont;
  };
  for (const w of st.warnings) bump(w.end_frame);
  for (const h of st.hits) bump(h.end_frame);
  const pd = st.poise_defense;
  for (const seg of pd.tenacity_segments) bump(seg.end);
  for (const seg of pd.damage_sub_segments) bump(seg.end);
  for (const list of [
    pd.super_armor,
    pd.super_armor_normal,
    pd.invincible,
    pd.in_judgement,
    pd.lock_stun,
    pd.lock_stun_value,
  ]) {
    for (const w of list) bump(w.end_frame, w.continue_frames ?? 0);
  }
  for (const w of pd.stagger_lock) bump(w.end_frame);
  for (const w of pd.block_defense) bump(w.end_frame);

  // Track 1: Warnings
  const warnBars: TimelineBarSpec[] = st.warnings.map((w) => ({
    label: dict.warningLabels[w.color],
    title: `${dict.warningLabels[w.color]} — ${dict.warningHints[w.color]}`,
    variant: `warn-${w.color}`,
    start: w.start_frame,
    end: w.end_frame,
    implicitStart: w.start_frame == null,
    conditional: w.conditional,
  }));

  // Track 2: Hits / Spawns
  const hitBars: TimelineBarSpec[] = st.hits.map((h) => {
    let variant = 'hit';
    let label = dict.hitKindLabels[h.kind] ?? h.kind;
    if (h.target_scope === 'SameTeam') {
      variant = 'hit-ally';
      label = dict.sameTeamTag;
    } else if (h.kind === 'summon_spawn') {
      variant = 'spawn';
      const stLbl = h.summon_type === 'trap' ? dict.summonTrapLabel : dict.summonFlyerLabel;
      label = `${stLbl} ${h.scale != null ? formatEnemyMultiplier(h.scale) : ''}`.trim();
    } else if (h.kind === 'summon_entity') {
      variant = 'spawn-entity';
      label = `${dict.hitKindLabels.summon_entity} (${h.summon_type === 'trap' ? dict.summonTrapLabel : dict.summonFlyerLabel})`;
    } else if (h.kind === 'special_event') {
      variant = 'special';
      label = h.has_traction
        ? dict.tractionTag
        : h.event_type === 'Blind'
          ? dict.blindTag
          : dict.hitKindLabels.special_event;
    } else {
      const mulPart =
        h.scale == null
          ? ''
          : h.scale === 0 || h.zero_damage_hidden
            ? dict.zeroDamageTag
            : formatEnemyMultiplier(h.scale);
      const bfPart = h.break_force != null ? `${dict.shortBreakForce}${formatCompactNum(h.break_force)}` : '';
      const saPart = h.break_super_armor_normal ? '⚡' : '';
      const intPart =
        h.trace_frequency === 'Interval' && h.trace_interval_sec != null
          ? `↻${formatCompactNum(h.trace_interval_sec)}s`
          : '';
      label = [mulPart, bfPart, saPart, intPart].filter(Boolean).join(' · ') || dict.hitKindLabels.direct_hit;
      if (h.trace_frequency === 'Interval') variant = 'hit-interval';
    }
    const titleParts = [
      label,
      h.break_super_armor_normal ? dict.breakSuperArmorTag : '',
      h.can_be_defuse === false ? dict.undefusableTag : '',
      h.damage_cal_type === 'Truth_Damage' ? dict.trueDamageTag : '',
    ].filter(Boolean);
    return {
      label,
      title: titleParts.join(' · '),
      variant,
      start: h.start_frame,
      end: h.end_frame,
      implicitStart: h.start_frame == null,
    };
  });

  // Track 3: Enemy Defense / Poise
  const defBars: TimelineBarSpec[] = [];
  for (const w of pd.super_armor) {
    defBars.push({
      label: dict.superArmorLabel,
      title: dict.superArmorLabel,
      variant: 'super-armor',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.super_armor_normal) {
    defBars.push({
      label: dict.superArmorNormalLabel,
      title: dict.superArmorNormalLabel,
      variant: 'super-armor-normal',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.invincible) {
    defBars.push({
      label: dict.invincibleLabel,
      title: dict.invincibleLabel,
      variant: 'invincible',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.in_judgement) {
    defBars.push({
      label: dict.inJudgementLabel,
      title: dict.inJudgementLabel,
      variant: 'judgement',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const seg of pd.tenacity_segments) {
    const deltaStr = seg.delta > 0 ? `+${formatCompactNum(seg.delta)}` : formatCompactNum(seg.delta);
    const isVuln = seg.is_vulnerable || seg.delta < 0;
    const label = isVuln
      ? fmtTpl(dict.tenacityVulnFmt, { delta: deltaStr })
      : seg.effective != null
        ? fmtTpl(dict.tenacitySegFmt, { eff: formatCompactNum(seg.effective), delta: deltaStr })
        : fmtTpl(dict.tenacityDeltaOnlyFmt, { delta: deltaStr });
    defBars.push({
      label,
      title: label,
      variant: isVuln ? 'tenacity-vuln' : 'tenacity',
      start: seg.start,
      end: seg.end,
      implicitStart: seg.start_implicit,
      conditional: seg.conditional,
    });
  }
  for (const seg of pd.damage_sub_segments) {
    const label = fmtTpl(dict.dmgSubSegFmt, { pct: formatCompactNum(seg.pct) });
    defBars.push({
      label,
      title: label,
      variant: 'dmg-sub',
      start: seg.start,
      end: seg.end,
      implicitStart: seg.start_implicit,
      conditional: seg.conditional,
    });
  }
  for (const w of pd.lock_stun) {
    defBars.push({
      label: dict.lockStunLabel,
      title: dict.lockStunLabel,
      variant: 'lock-stun',
      start: w.start_frame,
      end: w.end_frame,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.lock_stun_value) {
    defBars.push({
      label: dict.lockStunValueLabel,
      title: dict.lockStunValueLabel,
      variant: 'lock-stun-val',
      start: w.start_frame,
      end: w.end_frame,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.stagger_lock) {
    defBars.push({
      label: dict.staggerLockLabel,
      title: dict.staggerLockLabel,
      variant: 'stagger-lock',
      start: w.start_frame,
      end: w.end_frame,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }
  for (const w of pd.block_defense) {
    const lbl = fmtTpl(dict.blockDefenseSegFmt, { val: formatCompactNum(w.defense_value) });
    defBars.push({
      label: lbl,
      title: lbl,
      variant: 'block-defense',
      start: w.start_frame,
      end: w.end_frame,
      implicitStart: w.start_frame == null,
      conditional: w.conditional,
    });
  }

  // Ruler ticks
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => {
    const f = Math.round(scaleHorizon * r);
    return `<span class="em-ruler__tick mono-num" style="left:${r * 100}%">${esc(formatFrameValue(f, unit))}</span>`;
  });

  const extraBadges: string[] = [];
  if (pd.un_towable.length > 0) {
    extraBadges.push(
      `<span class="em-pill">${esc(dict.unTowableLabel)} ${pd.un_towable.map((w) => formatFrameRange(w.start_frame, w.end_frame, unit)).join(' ')}</span>`,
    );
  }
  if (pd.lock_additive_hit.length > 0) {
    extraBadges.push(
      `<span class="em-pill">${esc(dict.lockAdditiveHitLabel)} ${pd.lock_additive_hit.map((w) => formatFrameRange(w.start_frame, w.end_frame, unit)).join(' ')}</span>`,
    );
  }

  const transHtml =
    st.transitions.length > 0
      ? `<div class="em-subblock">
          <div class="em-subblock__title">${esc(dict.transitionsLabel)}</div>
          <ul class="em-trans-list">
            ${st.transitions
              .map((tr) => {
                const condLbl = dict.transitionConds[tr.cond] ?? dict.transitionConds.other;
                const tgtLbl =
                  tr.target_phase > 0
                    ? fmtTpl(dict.phaseLabelFmt, { n: tr.target_phase })
                    : dict.phaseEndLabel;
                return `<li>
                  <span class="mono-num em-muted">${esc(formatFrameRange(tr.start_frame, tr.end_frame, unit))}</span>
                  <span>${esc(condLbl)}</span>
                  <span aria-hidden="true">→</span>
                  <strong>${esc(tgtLbl)}</strong>
                </li>`;
              })
              .join('')}
          </ul>
        </div>`
      : '';

  const tracksHtml =
    warnBars.length + hitBars.length + defBars.length > 0
      ? `<div class="em-ruler">
           <div class="em-ruler__spacer"></div>
           <div class="em-ruler__scale">${ticks.join('')}</div>
         </div>
         <div class="em-tracks">
           ${renderTimelineTrack(dict.trackWarning, warnBars, scaleHorizon, unit, dict)}
           ${renderTimelineTrack(dict.trackHit, hitBars, scaleHorizon, unit, dict)}
           ${renderTimelineTrack(dict.trackDefense, defBars, scaleHorizon, unit, dict)}
         </div>`
      : '';

  const timeoutBadge =
    st.timeout_frames && st.timeout_frames.length > 0
      ? `<span class="em-pill mono-num">${esc(
          fmtTpl(dict.timeoutLabelFmt, {
            v: st.timeout_frames.map((f) => formatFrameValue(f, unit)).join('/'),
          }),
        )}</span>`
      : '';

  return `
    <div class="em-state-block">
      <div class="em-state-head">
        <div class="em-state-title">
          <strong>${esc(fmtTpl(dict.phaseLabelFmt, { n: st.phase }))}</strong>
          ${st.is_entry ? `<span class="em-pill em-pill--entry">${esc(dict.entryStateBadge)}</span>` : ''}
        </div>
        <div class="em-state-meta">
          <span class="em-pill mono-num">${esc(fmtTpl(dict.horizonLabelFmt, { v: formatFrameValue(st.horizon, unit) }))}</span>
          ${timeoutBadge}
        </div>
      </div>
      ${tracksHtml}
      ${extraBadges.length ? `<div class="em-extra-badges">${extraBadges.join('')}</div>` : ''}
      ${renderHitDetailsTable(st, unit, dict, lang)}
      ${transHtml}
    </div>`;
}

function renderMoveCard(
  move: EnemyMoveEntry,
  activeScenario: EnemyScenarioEntry,
  defaultMoveSet: Set<string>,
  activeMoveSet: Set<string>,
  moveTitleByKey: Map<string, string>,
  unit: ActionTimeUnit,
  dict: EnemyMoveLocalePack,
  lang: Locale,
  isOpen: boolean,
): string {
  const title = moveTitleByKey.get(move.key) ?? move.key;
  const isNonDefaultSc = activeScenario.key !== 'default';
  const isInactive = isNonDefaultSc && !activeMoveSet.has(move.key);
  const isAdded = isNonDefaultSc && activeMoveSet.has(move.key) && !defaultMoveSet.has(move.key);

  const baseCd = move.cooldown.group_sec;
  const overrideCd = activeScenario.cooldown_overrides[move.key];
  const hasCdOverride = overrideCd !== undefined && overrideCd !== baseCd;
  const effectiveCd = hasCdOverride ? overrideCd : baseCd;

  const cdBadges: string[] = [];
  if (hasCdOverride) {
    cdBadges.push(
      `<span class="em-pill em-pill--cd-diff mono-num">${esc(
        fmtTpl(dict.scenarioCdChangedFmt, {
          from: formatSec(baseCd, dict),
          to: formatSec(overrideCd, dict),
        }),
      )}</span>`,
    );
  } else if (effectiveCd != null && effectiveCd > 0) {
    cdBadges.push(
      `<span class="em-pill mono-num">${esc(fmtTpl(dict.cdGroupFmt, { s: formatCompactNum(effectiveCd) }))}</span>`,
    );
  }
  if (move.cooldown.start_war_sec != null && move.cooldown.start_war_sec > 0) {
    cdBadges.push(
      `<span class="em-pill mono-num">${esc(fmtTpl(dict.cdStartWarFmt, { s: formatCompactNum(move.cooldown.start_war_sec) }))}</span>`,
    );
  }
  if (move.cooldown.public_cd) {
    cdBadges.push(`<span class="em-pill">${esc(dict.cdPublicTag)}</span>`);
  } else if (move.cooldown.public_cd_same_monster) {
    cdBadges.push(`<span class="em-pill">${esc(dict.cdSameMonsterTag)}</span>`);
  }

  // HP gate highlight on header if any rule restricts HP
  const hpBadges = Array.from(
    new Set(move.release_rules.map((r) => formatHpRatioRange(r.hp_ratio)).filter((x): x is string => Boolean(x))),
  );

  // Warning pills
  const warnPills = moveWarnings(move)
    .map(
      (c) =>
        `<span class="em-pill em-pill--warn-${c}" title="${esc(dict.warningHints[c])}">${esc(dict.warningShort[c])}</span>`,
    )
    .join('');

  // Editorial verification badge
  let edBadge = '';
  if (move.editorial?.verification === 'video_verified') {
    edBadge = `<span class="em-pill em-pill--verified">${esc(dict.videoVerifiedBadge)}</span>`;
  } else if (move.editorial?.verification === 'editorial_named') {
    edBadge = `<span class="em-pill em-pill--editorial">${esc(dict.editorialNamedBadge)}</span>`;
  }

  // Row 2: Attack Parameter Rollup Strip
  const sum = move.attack_summary;
  const scaleText = renderScaleSummaryText(move, dict);
  const bfHtml =
    sum.max_break_force != null
      ? `<span class="em-stat-chip mono-num${sum.max_break_force >= 200 ? ' em-bf--extreme' : ''}">${esc(dict.shortBreakForce)} ${esc(formatCompactNum(sum.max_break_force))}</span>`
      : '';
  const hitLvHtml = sum.max_ground_hit
    ? `<span class="em-stat-chip mono-num">${esc(dict.hitTypes[sum.max_ground_hit.type] ?? sum.max_ground_hit.type)} Lv.${sum.max_ground_hit.priority}</span>`
    : '';
  const stunChip =
    sum.max_move_stun_sec != null || sum.max_dodge_stun_sec != null
      ? `<span class="em-stat-chip mono-num em-muted">${esc(
          [
            sum.max_move_stun_sec != null ? fmtTpl(dict.moveStunShortFmt, { s: formatCompactNum(sum.max_move_stun_sec) }) : '',
            sum.max_dodge_stun_sec != null ? fmtTpl(dict.dodgeStunShortFmt, { s: formatCompactNum(sum.max_dodge_stun_sec) }) : '',
          ]
            .filter(Boolean)
            .join(' · '),
        )}</span>`
      : '';
  const parryParts = formatParryBonusParts(sum.max_parry_stun_add, sum.max_parry_bleed_add, lang);
  const parryChip = parryParts
    ? `<span class="em-tag em-tag--parry">${esc(fmtTpl(dict.parryBonusFmt, { parts: parryParts }))}</span>`
    : '';

  // Editorial verified tips inside body
  let edNotesHtml = '';
  if (move.editorial?.verification === 'video_verified') {
    const cue = localizedVal(move.editorial.visual_cue, lang);
    const tip = localizedVal(move.editorial.counter_note, lang);
    if (cue || tip) {
      edNotesHtml = `<div class="em-editorial-note">
        ${cue ? `<div><strong>${esc(dict.visualCueLabel)}:</strong> ${esc(cue)}</div>` : ''}
        ${tip ? `<div><strong>${esc(dict.counterNoteLabel)}:</strong> ${esc(tip)}</div>` : ''}
      </div>`;
    }
  }

  // Release conditions & possible branches footer
  const condItems: string[] = [];
  for (const r of move.release_rules) {
    const parts: string[] = [];
    const dist = formatDistanceMeters(r.distance_cm, dict.meterUnit);
    if (dist) parts.push(`${dict.condDistanceLabel} ${dist} ${dict.distanceCaveat}`);
    const ang = formatAngleRange(r.angle_deg);
    if (ang) parts.push(`${dict.condAngleLabel} ${ang}`);
    const hp = formatHpRatioRange(r.hp_ratio);
    if (hp) parts.push(`${dict.condHpLabel} ${hp}`);
    if (parts.length > 0) condItems.push(parts.join(' · '));
  }
  const uniqConds = Array.from(new Set(condItems));

  const branchHtml =
    move.branch_keys.length > 0
      ? `<div class="em-branches">
          <span class="em-branches__label">${esc(dict.branchTargetsLabel)}:</span>
          ${move.branch_keys
            .map(
              (bk) =>
                `<button type="button" class="em-branch-btn" data-jump-move="${esc(bk)}">${esc(moveTitleByKey.get(bk) ?? bk)}</button>`,
            )
            .join('')}
        </div>`
      : '';

  const condFooterHtml =
    uniqConds.length > 0 || branchHtml
      ? `<div class="em-cond-footer">
          ${uniqConds.map((c) => `<div class="em-cond-line">${esc(c)}</div>`).join('')}
          ${branchHtml}
        </div>`
      : '';

  const phasesHtml = move.states.map((st) => renderPhaseBlock(st, unit, dict, lang)).join('');

  return `
    <details class="em-card${isInactive ? ' is-inactive' : ''}" id="em-${esc(move.key)}" data-move-key="${esc(move.key)}"${isOpen ? ' open' : ''}>
      <summary class="em-card__summary">
        <div class="em-card__top">
          <div class="em-card__left">
            <span class="em-card__caret" aria-hidden="true">▸</span>
            <strong class="em-card__title">${esc(title)}</strong>
            ${edBadge}
            ${warnPills}
            ${isAdded ? `<span class="em-pill em-pill--added">${esc(dict.scenarioAddedBadge)}</span>` : ''}
            ${isInactive ? `<span class="em-pill em-pill--inactive">${esc(dict.scenarioInactiveBadge)}</span>` : ''}
          </div>
          <div class="em-card__right">
            ${hpBadges.map((h) => `<span class="em-pill em-pill--hp mono-num">${esc(h)}</span>`).join('')}
            ${move.reset_counterattack === 'false' ? `<span class="em-pill em-pill--muted">${esc(dict.resetCounterFalseBadge)}</span>` : ''}
            ${cdBadges.join('')}
          </div>
        </div>
        <div class="em-card__rollup">
          <span class="em-rollup-scale mono-num">${esc(scaleText)}</span>
          ${renderAttackTagsHtml(move, dict)}
          ${bfHtml}
          ${hitLvHtml}
          ${stunChip}
          ${parryChip}
        </div>
      </summary>
      <div class="em-card__body">
        ${edNotesHtml}
        ${phasesHtml}
        ${condFooterHtml}
      </div>
    </details>`;
}

function renderOverviewTable(
  moves: EnemyMoveEntry[],
  activeScenario: EnemyScenarioEntry,
  defaultMoveSet: Set<string>,
  activeMoveSet: Set<string>,
  moveTitleByKey: Map<string, string>,
  dict: EnemyMoveLocalePack,
  lang: Locale,
): string {
  const isNonDefault = activeScenario.key !== 'default';
  const rowsHtml = moves
    .map((mv) => {
      const title = moveTitleByKey.get(mv.key) ?? mv.key;
      const sum = mv.attack_summary;
      const isInactive = isNonDefault && !activeMoveSet.has(mv.key);
      const isAdded = isNonDefault && activeMoveSet.has(mv.key) && !defaultMoveSet.has(mv.key);
      const warns = moveWarnings(mv)
        .map((c) => `<span class="em-pill em-pill--warn-${c}">${esc(dict.warningShort[c])}</span>`)
        .join(' ');
      const scaleText = renderScaleSummaryText(mv, dict);
      const breakHtml = [
        sum.max_break_force != null
          ? `<span class="mono-num${sum.max_break_force >= 200 ? ' em-bf--extreme' : ''}">${esc(formatCompactNum(sum.max_break_force))}</span>`
          : esc(dict.unsetLabel),
        sum.breaks_super_armor_normal
          ? `<span class="em-tag em-tag--break-sa">${esc(dict.breakSuperArmorTag)}</span>`
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      const hitLvText = sum.max_ground_hit
        ? `${dict.hitTypes[sum.max_ground_hit.type] ?? sum.max_ground_hit.type} Lv.${sum.max_ground_hit.priority}`
        : dict.unsetLabel;
      const stunText =
        sum.max_move_stun_sec != null || sum.max_dodge_stun_sec != null
          ? `${sum.max_move_stun_sec != null ? `${formatCompactNum(sum.max_move_stun_sec)}s` : dict.unsetLabel} / ${sum.max_dodge_stun_sec != null ? `${formatCompactNum(sum.max_dodge_stun_sec)}s` : dict.unsetLabel}`
          : dict.unsetLabel;
      const parryText = formatParryBonusParts(sum.max_parry_stun_add, sum.max_parry_bleed_add, lang) || dict.unsetLabel;
      const baseCd = mv.cooldown.group_sec;
      const ovCd = activeScenario.cooldown_overrides[mv.key];
      const cdHtml =
        ovCd !== undefined && ovCd !== baseCd
          ? `<span class="em-pill em-pill--cd-diff mono-num">${esc(formatSec(baseCd, dict))}→${esc(formatSec(ovCd, dict))}</span>`
          : `<span class="mono-num">${esc(baseCd != null && baseCd > 0 ? formatSec(baseCd, dict) : dict.unsetLabel)}</span>`;

      return `
        <tr class="${isInactive ? 'is-inactive' : ''}">
          <th scope="row">
            <button type="button" class="em-table-jump" data-jump-move="${esc(mv.key)}">${esc(title)}</button>
            ${isAdded ? ` <span class="em-pill em-pill--added">${esc(dict.scenarioAddedBadge)}</span>` : ''}
            ${isInactive ? ` <span class="em-pill em-pill--inactive">${esc(dict.scenarioInactiveBadge)}</span>` : ''}
          </th>
          <td class="em-nowrap">${warns || esc(dict.unsetLabel)}</td>
          <td class="mono-num">${esc(scaleText)}</td>
          <td><div class="em-tag-row">${renderAttackTagsHtml(mv, dict, true) || esc(dict.unsetLabel)}</div></td>
          <td><div class="em-tag-row">${breakHtml}</div></td>
          <td class="mono-num em-nowrap">${esc(hitLvText)}</td>
          <td class="mono-num em-nowrap">${esc(stunText)}</td>
          <td class="mono-num">${esc(parryText)}</td>
          <td class="em-nowrap">${cdHtml}</td>
        </tr>`;
    })
    .join('');

  return `
    <div class="em-table-scroll em-overview-scroll">
      <table class="attr-table em-overview-table">
        <thead>
          <tr>
            <th>${esc(dict.tblMove)}</th>
            <th>${esc(dict.tblWarning)}</th>
            <th>${esc(dict.tblScale)}</th>
            <th>${esc(dict.tblTags)}</th>
            <th>${esc(dict.tblBreak)}</th>
            <th>${esc(dict.tblHitLevel)}</th>
            <th>${esc(dict.tblHitstun)}</th>
            <th>${esc(dict.tblParry)}</th>
            <th>${esc(dict.tblCooldown)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
}

function initEnemyMoves(): void {
  const drawer = document.getElementById('enemy-moves-drawer') as HTMLDetailsElement | null;
  const root = document.getElementById('enemy-moves-root');
  if (!drawer || !root) return;

  const shardUrl = drawer.dataset.shardUrl || '';
  if (!shardUrl) return;

  let loadedShard: EnemyMovesShard | null = null;
  let loadedDict: EnemyMoveLocalePack | null = null;
  let currentLang: Locale = activeLocale();
  let unit: ActionTimeUnit = 'frame';
  let viewMode: ViewMode = 'timeline';
  let activeFilter: FilterKey = 'all';
  let selectedScenarioKey = 'default';
  let showInactive = false;
  const openMoves = new Set<string>();
  let initializedOpen = false;
  let pendingJumpKey: string | null = null;

  const render = (): void => {
    if (!loadedShard || !loadedDict) return;
    const shard = loadedShard;
    const dict = loadedDict;
    const lang = currentLang;

    const activeScenario =
      shard.scenarios.find((s) => s.key === selectedScenarioKey) ?? shard.scenarios[0];
    const defaultScenario = shard.scenarios[0];
    const defaultMoveSet = new Set(defaultScenario?.move_keys ?? []);
    const activeMoveSet = new Set(activeScenario?.move_keys ?? []);
    const isNonDefaultSc = activeScenario && activeScenario.key !== 'default';

    // Build localized titles for all moves
    const titleLabels = {
      moveSeqFmt: dict.moveSeqFmt,
      roleLabels: dict.roleLabels,
      attackTypeMelee: dict.attackTypeMelee,
      attackTypeRange: dict.attackTypeRange,
      strikeStrike: dict.strikeStrike,
      strikeSlash: dict.strikeSlash,
      strikePierce: dict.strikePierce,
      warningShort: dict.warningShort,
    };
    const moveTitleByKey = new Map<string, string>();
    for (const mv of shard.moves) {
      moveTitleByKey.set(mv.key, formatEnemyMoveTitle(mv, lang, titleLabels));
    }

    if (!initializedOpen) {
      initializedOpen = true;
      if (shard.moves.length > 0 && shard.moves.length <= 3) {
        openMoves.add(shard.moves[0].key);
      }
    }

    // Filter pool (scenario active filter + pill filter)
    const scenarioVisibleMoves =
      isNonDefaultSc && !showInactive
        ? shard.moves.filter((m) => activeMoveSet.has(m.key))
        : shard.moves;

    const filterDefs: Array<{ key: FilterKey; label: string }> = [
      { key: 'all', label: dict.filterAll },
      { key: 'yellow', label: dict.filterYellow },
      { key: 'red', label: dict.filterRed },
      { key: 'blue', label: dict.filterBlue },
      { key: 'high_break', label: dict.filterHighBreak },
      { key: 'undefusable', label: dict.filterUndefusable },
      { key: 'summon', label: dict.filterSummon },
      { key: 'special', label: dict.filterSpecial },
      { key: 'poise', label: dict.filterPoise },
      { key: 'vulnerable', label: dict.filterVulnerable },
      { key: 'block', label: dict.filterBlock },
    ];
    const filterCounts = new Map<FilterKey, number>();
    for (const f of filterDefs) {
      filterCounts.set(
        f.key,
        scenarioVisibleMoves.filter((m) => moveMatchesFilter(m, f.key)).length,
      );
    }
    if (activeFilter !== 'all' && (filterCounts.get(activeFilter) ?? 0) === 0) {
      activeFilter = 'all';
    }
    const filteredMoves = scenarioVisibleMoves.filter((m) => moveMatchesFilter(m, activeFilter));

    // AI & Counterattack Bar
    const ai = shard.ai_summary;
    const posLabel = dict.positionalTypes[ai.positional_type] ?? ai.positional_type;
    const baseInt = ai.attack_interval_sec;
    const scInt = activeScenario?.attack_interval_sec ?? baseInt;
    const intChanged = isNonDefaultSc && scInt != null && baseInt != null && scInt !== baseInt;
    const intHtml = intChanged
      ? `<span class="em-pill em-pill--cd-diff mono-num">${esc(
          fmtTpl(dict.scenarioIntervalChangedFmt, {
            from: formatSec(baseInt, dict),
            to: formatSec(scInt, dict),
          }),
        )}</span>`
      : `<strong class="mono-num">${esc(formatSec(scInt, dict))}</strong>`;

    const cg = ai.counterattack_gauge;
    const aiBarHtml = `
      <div class="em-ai-bar">
        <div class="em-ai-bar__grid">
          <div class="em-ai-kv"><span>${esc(dict.positionalLabel)}</span><strong>${esc(posLabel)}</strong></div>
          <div class="em-ai-kv"><span>${esc(dict.attackIntervalLabel)}</span>${intHtml}</div>
          ${
            shard.base_tenacity != null
              ? `<div class="em-ai-kv"><span>${esc(dict.baseTenacityLabel)}</span><strong class="mono-num">${esc(formatCompactNum(shard.base_tenacity))}</strong></div>`
              : ''
          }
          ${
            cg
              ? `<div class="em-ai-kv"><span>${esc(dict.counterCapLabel)}</span><strong class="mono-num">${esc(formatCompactNum(cg.cap))}</strong></div>
                 <div class="em-ai-kv"><span>${esc(dict.counterDelayLabel)}</span><strong class="mono-num">${esc(formatSec(cg.delay_sec, dict))}</strong></div>
                 <div class="em-ai-kv"><span>${esc(dict.counterScaleLabel)}</span><strong class="mono-num">${esc(formatCompactNum(cg.default_scale))}×</strong></div>`
              : ''
          }
        </div>
        ${cg ? `<p class="em-ai-bar__note">${esc(dict.counterGaugeNote)}</p>` : ''}
      </div>`;

    // Scenario Switcher (only when >1 scenario)
    const inactiveCount = isNonDefaultSc
      ? shard.moves.filter((m) => !activeMoveSet.has(m.key)).length
      : 0;
    const scenarioHtml =
      shard.scenarios.length > 1
        ? `<div class="em-scenario-bar">
            <label class="em-scenario-bar__label" for="em-scenario-select">${esc(dict.scenarioLabel)}</label>
            <select id="em-scenario-select" class="em-scenario-select">
              ${shard.scenarios
                .map(
                  (sc) =>
                    `<option value="${esc(sc.key)}"${sc.key === activeScenario.key ? ' selected' : ''}>${esc(
                      scenarioDisplayName(sc, shard.scenarios, dict),
                    )}</option>`,
                )
                .join('')}
            </select>
            ${
              isNonDefaultSc && inactiveCount > 0
                ? `<label class="em-inactive-toggle">
                    <input type="checkbox" data-toggle-inactive${showInactive ? ' checked' : ''} />
                    <span>${esc(dict.scenarioShowInactiveToggle)} (${inactiveCount})</span>
                  </label>`
                : ''
            }
          </div>`
        : '';

    // Toolbar: View toggle + Unit toggle + Filter pills
    const pillsHtml = filterDefs
      .filter((f) => f.key === 'all' || (filterCounts.get(f.key) ?? 0) > 0)
      .map((f) => {
        const cnt = filterCounts.get(f.key) ?? 0;
        const active = f.key === activeFilter;
        return `<button type="button" class="em-filter-pill${active ? ' is-active' : ''}" data-em-filter="${f.key}" aria-pressed="${active}">${esc(f.label)} <span class="mono-num">(${cnt})</span></button>`;
      })
      .join('');

    const toolbarHtml = `
      <div class="em-toolbar">
        <div class="em-toolbar__controls">
          <div class="em-seg-toggle" role="group" aria-label="${esc(dict.viewToggleAriaLabel)}">
            <button type="button" class="em-seg-btn${viewMode === 'timeline' ? ' is-active' : ''}" data-em-view="timeline" aria-pressed="${viewMode === 'timeline'}">${esc(dict.viewTimelineLabel)}</button>
            <button type="button" class="em-seg-btn${viewMode === 'table' ? ' is-active' : ''}" data-em-view="table" aria-pressed="${viewMode === 'table'}">${esc(dict.viewTableLabel)}</button>
          </div>
          ${
            viewMode === 'timeline'
              ? `<div class="em-seg-toggle" role="group" aria-label="${esc(dict.unitToggleAriaLabel)}">
                  <button type="button" class="em-seg-btn${unit === 'frame' ? ' is-active' : ''}" data-em-unit="frame" aria-pressed="${unit === 'frame'}">${esc(dict.unitFrameLabel)}</button>
                  <button type="button" class="em-seg-btn${unit === 'ms' ? ' is-active' : ''}" data-em-unit="ms" aria-pressed="${unit === 'ms'}">${esc(dict.unitMsLabel)}</button>
                </div>`
              : ''
          }
          <span class="em-count-label">${esc(
            fmtTpl(dict.movesCountFmt, {
              shown: filteredMoves.length,
              total: scenarioVisibleMoves.length,
            }),
          )}</span>
        </div>
        <div class="em-pill-row">${pillsHtml}</div>
      </div>`;

    const notesHtml = `
      <div class="em-notes-box">
        <p>${esc(dict.disclaimerMain)}</p>
        <p>${esc(dict.disclaimerWarning)}</p>
        <p>${esc(dict.disclaimerPoise)}</p>
      </div>`;

    const contentHtml =
      filteredMoves.length === 0
        ? `<p class="em-empty-msg">${esc(dict.noMatchingMoves)}</p>`
        : viewMode === 'table'
          ? renderOverviewTable(
              filteredMoves,
              activeScenario,
              defaultMoveSet,
              activeMoveSet,
              moveTitleByKey,
              dict,
              lang,
            )
          : `<div class="em-card-list">${filteredMoves
              .map((mv) =>
                renderMoveCard(
                  mv,
                  activeScenario,
                  defaultMoveSet,
                  activeMoveSet,
                  moveTitleByKey,
                  unit,
                  dict,
                  lang,
                  openMoves.has(mv.key),
                ),
              )
              .join('')}</div>`;

    root.innerHTML = `${aiBarHtml}${scenarioHtml}${toolbarHtml}${notesHtml}${contentHtml}`;

    // Bind events
    root.querySelector<HTMLSelectElement>('#em-scenario-select')?.addEventListener('change', (ev) => {
      selectedScenarioKey = (ev.currentTarget as HTMLSelectElement).value;
      render();
    });

    root.querySelector<HTMLInputElement>('[data-toggle-inactive]')?.addEventListener('change', (ev) => {
      showInactive = (ev.currentTarget as HTMLInputElement).checked;
      render();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-em-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.emView as ViewMode;
        if (next && next !== viewMode) {
          viewMode = next;
          render();
        }
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-em-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.emUnit as ActionTimeUnit;
        if (next && next !== unit) {
          unit = next;
          render();
        }
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-em-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.emFilter as FilterKey;
        if (next && next !== activeFilter) {
          activeFilter = next;
          render();
        }
      });
    });

    root.querySelectorAll<HTMLDetailsElement>('.em-card').forEach((card) => {
      card.addEventListener('toggle', () => {
        const key = card.dataset.moveKey;
        if (!key) return;
        if (card.open) openMoves.add(key);
        else openMoves.delete(key);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-jump-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.jumpMove;
        if (key) jumpToMove(key);
      });
    });

    if (pendingJumpKey) {
      const target = pendingJumpKey;
      pendingJumpKey = null;
      scrollAndFlash(target);
    }
  };

  const scrollAndFlash = (moveKey: string): void => {
    const el = document.getElementById(`em-${moveKey}`) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;
    openMoves.add(moveKey);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('em-highlight-flash');
    void el.offsetWidth;
    el.classList.add('em-highlight-flash');
  };

  const jumpToMove = (moveKey: string): void => {
    viewMode = 'timeline';
    activeFilter = 'all';
    showInactive = true;
    openMoves.add(moveKey);
    pendingJumpKey = moveKey;
    render();
  };

  const ensureLoaded = async (lang: Locale): Promise<void> => {
    currentLang = lang;
    if (!loadedShard) {
      root.innerHTML = `<p class="em-loading-msg">${esc(loadedDict?.loadingLabel ?? '正在加载招式数据…')}</p>`;
    }
    try {
      const [shard, dict] = await Promise.all([
        loadedShard ? Promise.resolve(loadedShard) : loadShard(shardUrl),
        loadDict(lang),
      ]);
      loadedShard = shard;
      loadedDict = dict;
      render();
    } catch {
      const errMsg = loadedDict?.loadErrorLabel ?? '招式数据加载失败。';
      const retryLbl = loadedDict?.retryLabel ?? '重试';
      root.innerHTML = `<div class="em-error-box">${esc(errMsg)} <button type="button" class="em-retry-btn">${esc(retryLbl)}</button></div>`;
      root.querySelector('.em-retry-btn')?.addEventListener('click', () => {
        void ensureLoaded(currentLang);
      });
    }
  };

  drawer.addEventListener('toggle', () => {
    if (drawer.open && (!loadedShard || !loadedDict)) {
      void ensureLoaded(activeLocale());
    }
  });

  window.addEventListener('wiki:langchange', (ev) => {
    const detailLang = (ev as CustomEvent<{ lang?: string }>).detail?.lang;
    const nextLang = (
      detailLang && detailLang in ASSET_MANIFEST.enemyMovesI18n ? detailLang : activeLocale()
    ) as Locale;
    if (nextLang === currentLang && loadedDict) return;
    currentLang = nextLang;
    if (drawer.open || loadedShard) {
      void ensureLoaded(nextLang);
    }
  });

  const handleHash = (): void => {
    const hash = window.location.hash;
    if (!hash) return;
    if (hash === '#enemy-moves') {
      drawer.open = true;
      void ensureLoaded(activeLocale());
      return;
    }
    const m = /^#em-(m\d+)$/.exec(hash);
    if (m) {
      const targetKey = m[1];
      drawer.open = true;
      viewMode = 'timeline';
      activeFilter = 'all';
      showInactive = true;
      openMoves.add(targetKey);
      pendingJumpKey = targetKey;
      void ensureLoaded(activeLocale());
    }
  };

  window.addEventListener('hashchange', handleHash);
  handleHash();
}

initEnemyMoves();
