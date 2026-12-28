import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';
import type { CharacterActionLocalePack } from '../data/characterActionStrings';
import {
  SKILL_TYPE_ORDER,
  computeTrackBarGeometry,
  formatActionTitle,
  formatFrameRange,
  formatFrameValue,
  formatRangesList,
  isActionCoaxialFeatured,
  isActionPoiseFeatured,
  isActionTenacityFeatured,
  summarizeStatePoise,
  type ActionEntry,
  type ActionStateEntry,
  type ActionTimeUnit,
  type AttackSourceDetail,
  type CharacterActionShard,
  type StateTransitionEntry,
} from '../data/characterActions';

const dictCache = new Map<Locale, Promise<CharacterActionLocalePack>>();
const shardCache = new Map<string, Promise<CharacterActionShard>>();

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
  return (raw in ASSET_MANIFEST.actionTimelineI18n ? raw : 'zh') as Locale;
}

function loadDict(lang: Locale): Promise<CharacterActionLocalePack> {
  const existing = dictCache.get(lang);
  if (existing) return existing;
  const url = ASSET_MANIFEST.actionTimelineI18n[lang] || ASSET_MANIFEST.actionTimelineI18n.zh;
  const req = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<CharacterActionLocalePack>;
    })
    .catch((err) => {
      dictCache.delete(lang);
      throw err;
    });
  dictCache.set(lang, req);
  return req;
}

function loadShard(url: string): Promise<CharacterActionShard> {
  const existing = shardCache.get(url);
  if (existing) return existing;
  const req = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<CharacterActionShard>;
    })
    .catch((err) => {
      shardCache.delete(url);
      throw err;
    });
  shardCache.set(url, req);
  return req;
}

/** 从页面已本地化的 SkillAttacks DOM 中读取当前语言攻击名称 */
function buildLiveAttackNameMap(): Map<number, string> {
  const out = new Map<number, string>();
  document.querySelectorAll<HTMLElement>('tr[data-attack-id]').forEach((row) => {
    const did = Number(row.dataset.attackId);
    if (!Number.isFinite(did)) return;
    const text = row.querySelector<HTMLElement>('.atk-name-text')?.textContent?.trim() || '';
    if (text) out.set(did, text);
  });
  return out;
}

function resolveActionDisplayName(
  action: ActionEntry,
  dict: CharacterActionLocalePack,
  atkNameMap: Map<number, string>,
): string {
  const linkedNames = action.linked_attacks
    .map((did) => atkNameMap.get(did) || '')
    .filter(Boolean);
  return formatActionTitle(
    action.title,
    linkedNames,
    dict.skillTypes,
    dict.actionQualifiers,
    dict.seqFmt,
  );
}

function formatPhaseName(phase: number, dict: CharacterActionLocalePack): string {
  if (phase <= 0) return dict.phaseEndLabel;
  return fmtTpl(dict.phaseLabelFmt, { n: phase });
}

function formatTransitionText(
  tr: StateTransitionEntry,
  unit: ActionTimeUnit,
  dict: CharacterActionLocalePack,
): string {
  if (tr.cond === 'timeout' && tr.timeout_frame != null) {
    return fmtTpl(dict.transitionTimeoutFmt, { v: formatFrameValue(tr.timeout_frame, unit) });
  }
  if (tr.cond === 'command' && tr.key) {
    const keyLbl = dict.inputKeys[tr.key] ?? tr.key;
    return fmtTpl(dict.transitionCommandFmt, { key: keyLbl });
  }
  return dict.transitionConds[tr.cond] ?? dict.transitionConds.other;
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
  lowValueAudit?: boolean;
}

function renderTimelineTrack(
  trackLabel: string,
  bars: TimelineBarSpec[],
  scaleHorizon: number,
  unit: ActionTimeUnit,
  dict: CharacterActionLocalePack,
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
        ? `<span class="act-mini-flag">${esc(dict.conditionalBadge)}</span>`
        : '';
      const lowHtml = b.lowValueAudit
        ? `<span class="act-mini-flag act-mini-flag--warn" title="${esc(dict.lowValueAuditTitle)}">${esc(dict.lowValueAuditBadge)}</span>`
        : '';
      const contBar =
        geo.continueWidthPct > 0
          ? `<span class="act-bar act-bar--${esc(b.variant)} act-bar--continue" style="left:${geo.continueLeftPct}%;width:${geo.continueWidthPct}%" title="${esc(b.title + contText)}"></span>`
          : '';
      return `
        <div class="act-track-row">
          <div class="act-track-caption" title="${esc(b.title)}">
            <span class="act-dot act-dot--${esc(b.variant)}"></span>
            <span class="act-track-name">${esc(b.label)}</span>
            <span class="mono-num act-track-range">${esc(rangeText + contText)}</span>
            ${condHtml}${lowHtml}
          </div>
          <div class="act-track-lane">
            <span class="act-bar act-bar--${esc(b.variant)}" style="left:${geo.leftPct}%;width:${geo.widthPct}%" title="${esc(b.title)} ${esc(rangeText)}"></span>
            ${contBar}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="act-track-group">
      <div class="act-track-group__label">${esc(trackLabel)}</div>
      <div class="act-track-group__rows">${rowsHtml}</div>
    </div>
  `;
}

function renderRuler(scaleHorizon: number, unit: ActionTimeUnit): string {
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return `
    <div class="act-ruler">
      <div class="act-ruler__spacer"></div>
      <div class="act-ruler__scale">
        ${ticks
          .map((t) => {
            const f = Math.round(scaleHorizon * t);
            return `<span class="act-ruler__tick mono-num" style="left:${t * 100}%">${esc(formatFrameValue(f, unit))}</span>`;
          })
          .join('')}
      </div>
    </div>
  `;
}

function buildStateScaleHorizon(st: ActionStateEntry): number {
  let maxF = Math.max(1, st.horizon);
  const p = st.poise_defense;
  for (const list of [p.super_armor, p.super_armor_normal, p.invincible, p.in_judgement]) {
    for (const w of list) {
      const end = (w.end_frame ?? 0) + (w.continue_frames ?? 0);
      if (end > maxF) maxF = end;
    }
  }
  for (const a of st.attacks) {
    if ((a.end_frame ?? 0) > maxF) maxF = a.end_frame!;
  }
  return maxF;
}

function renderStateHtml(
  action: ActionEntry,
  st: ActionStateEntry,
  shard: CharacterActionShard,
  actionByKey: Map<string, ActionEntry>,
  atkNameMap: Map<number, string>,
  dict: CharacterActionLocalePack,
  unit: ActionTimeUnit,
  attackLinkMap: Record<string, { skillIdx: number }>,
): string {
  const scaleHorizon = buildStateScaleHorizon(st);

  // 1. Track: Attacks / Spawns (100% localized attack names, zero internal task/summon/DamageID)
  const hitCountByDid = new Map<number, number>();
  for (const atk of st.attacks) {
    hitCountByDid.set(atk.damage_id, (hitCountByDid.get(atk.damage_id) ?? 0) + 1);
  }
  const hitSeenByDid = new Map<number, number>();
  const attackBars: TimelineBarSpec[] = st.attacks.map((atk) => {
    const isSpawn = atk.kind === 'summon_spawn';
    const baseName = atkNameMap.get(atk.damage_id) || dict.sourceKinds[atk.kind] || dict.trackAttack;
    const totalSame = hitCountByDid.get(atk.damage_id) ?? 1;
    const nth = (hitSeenByDid.get(atk.damage_id) ?? 0) + 1;
    hitSeenByDid.set(atk.damage_id, nth);
    const suffix = totalSame > 1 ? ` (${nth})` : '';
    const kindLbl = dict.sourceKinds[atk.kind] ?? dict.trackAttack;
    const lbl = isSpawn ? `${baseName}${suffix} · ${kindLbl}` : `${baseName}${suffix}`;
    return {
      label: lbl,
      title: `${kindLbl} · ${baseName}${suffix}`,
      variant: isSpawn ? 'spawn' : 'hit',
      start: atk.start_frame,
      end: atk.end_frame,
      conditional: atk.conditional,
    };
  });

  // 2. Track: Poise / Defense (zero task names / internal identifiers)
  const p = st.poise_defense;
  const poiseBars: TimelineBarSpec[] = [];
  for (const seg of p.tenacity_segments) {
    const lbl = fmtTpl(dict.tenacitySegFmt, { eff: seg.effective, delta: seg.delta });
    poiseBars.push({
      label: lbl,
      title: lbl,
      variant: 'tenacity',
      start: seg.start,
      end: seg.end,
      implicitStart: seg.start_implicit,
      conditional: seg.conditional,
    });
  }
  for (const w of p.super_armor) {
    poiseBars.push({
      label: dict.superArmorLabel,
      title: dict.superArmorLabel,
      variant: 'super-armor',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      conditional: w.conditional,
    });
  }
  for (const w of p.super_armor_normal) {
    poiseBars.push({
      label: dict.superArmorNormalLabel,
      title: dict.superArmorNormalLabel,
      variant: 'super-armor-normal',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      conditional: w.conditional,
    });
  }
  for (const w of p.invincible) {
    poiseBars.push({
      label: dict.invincibleLabel,
      title: dict.invincibleLabel,
      variant: 'invincible',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      conditional: w.conditional,
    });
  }
  for (const w of p.in_judgement) {
    poiseBars.push({
      label: dict.inJudgementLabel,
      title: dict.inJudgementLabel,
      variant: 'judgement',
      start: w.start_frame,
      end: w.end_frame,
      continueFrames: w.continue_frames,
      conditional: w.conditional,
    });
  }
  for (const seg of p.damage_sub_segments) {
    const lbl = fmtTpl(dict.dmgSubSegFmt, { pct: seg.pct });
    poiseBars.push({
      label: lbl,
      title: lbl,
      variant: 'dmg-sub',
      start: seg.start,
      end: seg.end,
      implicitStart: seg.start_implicit,
      conditional: seg.conditional,
      lowValueAudit: seg.low_value_audit,
    });
  }
  for (const w of p.dodge) {
    poiseBars.push({
      label: dict.dodgeLabel,
      title: dict.dodgeLabel,
      variant: 'defense',
      start: w.start_frame,
      end: w.end_frame,
      conditional: w.conditional,
    });
  }
  for (const w of p.perfect_dodge) {
    const lbl = w.has_judgement
      ? `${dict.perfectDodgeLabel} · ${dict.perfectDodgeJudgementSuffix}`
      : dict.perfectDodgeLabel;
    poiseBars.push({
      label: lbl,
      title: lbl,
      variant: 'defense',
      start: w.start_frame,
      end: w.end_frame,
      conditional: w.conditional,
    });
  }
  for (const w of p.pre_defuse) {
    poiseBars.push({
      label: dict.preDefuseLabel,
      title: dict.preDefuseLabel,
      variant: 'defuse',
      start: w.start_frame,
      end: w.end_frame,
      conditional: w.conditional,
    });
  }
  for (const w of p.defuse) {
    poiseBars.push({
      label: dict.defuseLabel,
      title: dict.defuseLabel,
      variant: 'defuse',
      start: w.start_frame,
      end: w.end_frame,
      conditional: w.conditional,
    });
  }
  for (const w of p.pre_block_defence) {
    poiseBars.push({
      label: dict.preBlockLabel,
      title: dict.preBlockLabel,
      variant: 'defuse',
      start: w.start_frame,
      end: w.end_frame,
      conditional: w.conditional,
    });
  }

  // 3. Track: Cancel / Switch / Coaxial
  const cg = st.cancel_gates;
  const cancelBars: TimelineBarSpec[] = [];
  for (const [a, b] of cg.move_cancel) {
    cancelBars.push({
      label: dict.gateMoveCancel,
      title: dict.gateMoveCancel,
      variant: 'move-cancel',
      start: a,
      end: b,
      implicitStart: false,
    });
  }
  for (const [a, b] of cg.can_combo) {
    cancelBars.push({
      label: dict.gateCanCombo,
      title: dict.gateCanCombo,
      variant: 'can-combo',
      start: a,
      end: b,
      implicitStart: false,
    });
  }
  for (const [a, b] of cg.un_switchable) {
    cancelBars.push({
      label: dict.gateUnSwitchable,
      title: dict.gateUnSwitchable,
      variant: 'unswitchable',
      start: a,
      end: b,
      implicitStart: false,
    });
  }
  for (const cw of cg.coaxial_windows) {
    if (cw.type !== 'coaxial_trigger' && cw.type !== 'switch_cond') continue;
    const conds: string[] = [];
    if (cw.forbid_elem_enough) conds.push(dict.coaxialForbidElemEnough);
    if (cw.forbid_elem_not_enough) conds.push(dict.coaxialForbidElemNotEnough);
    const lbl = `${dict.coaxialTypes[cw.type] ?? dict.coaxialTypes.other}${conds.length ? ` (${conds.join(' / ')})` : ''}`;
    cancelBars.push({
      label: lbl,
      title: lbl,
      variant: cw.type === 'coaxial_trigger' ? 'coaxial' : 'unswitchable',
      start: cw.start_frame,
      end: cw.end_frame,
      conditional: cw.conditional,
    });
  }
  for (const [grp, ranges] of Object.entries(cg.group_locks)) {
    for (const [a, b] of ranges) {
      cancelBars.push({
        label: `${dict.gateGroupLocks} ${grp}`,
        title: `${dict.gateGroupLocks} ${grp}`,
        variant: 'group-lock',
        start: a,
        end: b,
        implicitStart: false,
      });
    }
  }

  // Extra passive badges
  const extraBadges: string[] = [];
  if (p.un_towable.length > 0) {
    extraBadges.push(
      `${dict.unTowableLabel} ${p.un_towable.map((w) => formatFrameRange(w.start_frame, w.end_frame, unit)).join(' ')}`,
    );
  }
  if (p.lock_additive_hit.length > 0) {
    extraBadges.push(
      `${dict.lockAdditiveHitLabel} ${p.lock_additive_hit.map((w) => formatFrameRange(w.start_frame, w.end_frame, unit)).join(' ')}`,
    );
  }
  const extraCoax = cg.coaxial_windows.filter(
    (cw) => cw.type !== 'coaxial_trigger' && cw.type !== 'switch_cond',
  );
  if (extraCoax.length > 0) {
    for (const cw of extraCoax) {
      extraBadges.push(
        `${dict.coaxialTypes[cw.type] ?? dict.coaxialTypes.other} ${formatFrameRange(cw.start_frame, cw.end_frame, unit)}`,
      );
    }
  }

  // State transitions (sanitized, 12-lang)
  const transitionsHtml =
    st.transitions.length > 0
      ? `
        <div class="act-subblock">
          <h5 class="act-subblock__title">${esc(dict.transitionsHeading)}</h5>
          <ul class="act-trans-list">
            ${st.transitions
              .map((tr) => {
                const ord =
                  tr.order != null
                    ? `<span class="act-ord-pill">${esc(fmtTpl(dict.transitionOrderFmt, { n: tr.order }))}</span>`
                    : '';
                const rng = formatFrameRange(tr.start_frame, tr.end_frame, unit);
                const condText = formatTransitionText(tr, unit, dict);
                const tgtLbl = formatPhaseName(tr.target_phase, dict);
                const tgtBtn =
                  tr.target_phase > 0
                    ? `<button type="button" class="act-inline-jump" data-jump-action="${esc(action.key)}" data-jump-phase="${tr.target_phase}">→ ${esc(tgtLbl)}</button>`
                    : `<span>→ ${esc(tgtLbl)}</span>`;
                return `<li>${ord}<span class="mono-num">${esc(rng)}</span><span>${esc(condText)}</span>${tgtBtn}</li>`;
              })
              .join('')}
          </ul>
        </div>
      `
      : '';

  // Cancel pairs (collapsible table, fully localized & sanitized)
  const cancelPairsHtml =
    st.cancel_pairs.length > 0
      ? `
        <details class="act-subdrawer">
          <summary>${esc(fmtTpl(dict.cancelPairsHeadingFmt, { n: st.cancel_pairs.length }))}</summary>
          <div class="act-pairs-scroll">
            <table class="attr-table act-pairs-table">
              <thead>
                <tr>
                  <th>${esc(dict.colInput)}</th>
                  <th>${esc(dict.colTarget)}</th>
                  <th>${esc(dict.colPassWindow)}</th>
                  <th>${esc(dict.colConditions)}</th>
                </tr>
              </thead>
              <tbody>
                ${st.cancel_pairs
                  .map((pair) => {
                    const cmd = shard.commands[pair.cmd];
                    if (!cmd) return '';
                    const keyLbl = dict.inputKeys[cmd.key] ?? cmd.key;
                    const trigLbl = cmd.trigger !== 'auto' ? (dict.inputTriggers[cmd.trigger] ?? '') : '';
                    const passStr = formatRangesList(pair.pass, unit, dict.emptyWindowLabel);
                    const conds: string[] = [];
                    if (pair.pre) conds.push(dict.condRequiresPre);
                    if (cmd.needs_tag) conds.push(dict.condNeedsTag);
                    if (cmd.ground_only) conds.push(dict.condGroundOnly);
                    if (cmd.protect != null) conds.push(fmtTpl(dict.condProtectFmt, { sec: cmd.protect }));
                    if (cmd.res_type === 'team_stamina' && cmd.res_count != null) {
                      conds.push(fmtTpl(dict.condTeamStaminaFmt, { val: cmd.res_count }));
                    }
                    const tgtAct = cmd.action_key ? actionByKey.get(cmd.action_key) : undefined;
                    const grpBadge = cmd.group ? ` <small class="mono-num">· ${esc(fmtTpl(dict.groupLabelFmt, { g: cmd.group }))}</small>` : '';
                    let tgtCell: string;
                    if (tgtAct) {
                      const tgtType = dict.skillTypes[tgtAct.skill_type] ?? tgtAct.skill_type;
                      const tgtName = resolveActionDisplayName(tgtAct, dict, atkNameMap);
                      const fullTgt = tgtName === tgtType ? tgtType : `${tgtType} · ${tgtName}`;
                      tgtCell = `<button type="button" class="act-inline-jump" data-jump-action="${esc(tgtAct.key)}" data-jump-phase="">${esc(fullTgt)}</button>${grpBadge}`;
                    } else {
                      tgtCell = `<span>${esc(fmtTpl(dict.groupLabelFmt, { g: cmd.group || '—' }))}</span>`;
                    }
                    return `
                      <tr>
                        <td>${esc(keyLbl)}${trigLbl ? ` <small>${esc(trigLbl)}</small>` : ''}</td>
                        <td>${tgtCell}</td>
                        <td class="mono-num ${pair.pass.length === 0 ? 'atk-muted' : ''}">${esc(passStr)}</td>
                        <td>${conds.length ? esc(conds.join(' · ')) : '<span class="atk-muted">—</span>'}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </details>
      `
      : '';

  // Reverse jump buttons to SkillAttacks using live localized attack names
  const linkedDidBtns =
    st.attacks.length > 0
      ? Array.from(new Set(st.attacks.map((a) => a.damage_id)))
          .map((did) => {
            const lnk = attackLinkMap[String(did)];
            const atkLbl = atkNameMap.get(did);
            if (!lnk || !atkLbl) return '';
            return `<button type="button" class="act-did-pill act-did-pill--link" data-jump-damage="${did}" data-jump-skill-idx="${lnk.skillIdx}">${esc(atkLbl)} ↑</button>`;
          })
          .filter(Boolean)
          .join('')
      : '';

  const notesHtml = st.notes
    .map((n) => `<span class="act-note-chip">${esc(dict.stateNotes[n] ?? n)}</span>`)
    .join('');

  const timeoutStr =
    st.timeout_frames.length > 0
      ? st.timeout_frames.map((f) => formatFrameValue(f, unit)).join(' / ')
      : '';

  const phaseLabel = formatPhaseName(st.phase, dict);

  return `
    <div class="act-state-block" id="action-${esc(action.key)}-p${st.phase}" data-phase="${st.phase}">
      <div class="act-state-head">
        <div class="act-state-title">
          <strong>${esc(phaseLabel)}</strong>
          ${st.is_entry ? `<span class="act-badge act-badge--entry">${esc(dict.entryStateBadge)}</span>` : ''}
          <span class="mono-num act-meta-chip">${esc(fmtTpl(dict.horizonLabelFmt, { v: formatFrameValue(st.horizon, unit) }))}</span>
          ${timeoutStr ? `<span class="mono-num act-meta-chip">${esc(fmtTpl(dict.timeoutLabelFmt, { v: timeoutStr }))}</span>` : ''}
          ${notesHtml}
        </div>
        ${linkedDidBtns ? `<div class="act-state-dids">${linkedDidBtns}</div>` : ''}
      </div>

      ${renderRuler(scaleHorizon, unit)}
      <div class="act-tracks">
        ${renderTimelineTrack(dict.trackAttack, attackBars, scaleHorizon, unit, dict)}
        ${renderTimelineTrack(dict.trackPoise, poiseBars, scaleHorizon, unit, dict)}
        ${renderTimelineTrack(dict.trackCancel, cancelBars, scaleHorizon, unit, dict)}
      </div>

      ${
        extraBadges.length > 0
          ? `<div class="act-extra-badges">${extraBadges.map((b) => `<span class="act-meta-chip">${esc(b)}</span>`).join('')}</div>`
          : ''
      }
      ${transitionsHtml}
      ${cancelPairsHtml}
    </div>
  `;
}

function renderActionCardHtml(
  action: ActionEntry,
  shard: CharacterActionShard,
  actionByKey: Map<string, ActionEntry>,
  atkNameMap: Map<number, string>,
  dict: CharacterActionLocalePack,
  unit: ActionTimeUnit,
  attackLinkMap: Record<string, { skillIdx: number }>,
  isOpen: boolean,
): string {
  const stLabel = dict.skillTypes[action.skill_type] ?? action.skill_type;
  const displayTitle = resolveActionDisplayName(action, dict, atkNameMap);

  let maxTenacity = shard.base_tenacity;
  let hasSa = false;
  let hasSaN = false;
  let hasInv = false;
  let hasCoax = false;
  for (const st of action.states) {
    const ps = summarizeStatePoise(st.poise_defense, shard.base_tenacity);
    if (ps.maxTenacity > maxTenacity) maxTenacity = ps.maxTenacity;
    if (ps.hasSuperArmor) hasSa = true;
    if (ps.hasSuperArmorNormal) hasSaN = true;
    if (ps.hasInvincible || ps.hasInJudgement) hasInv = true;
    if (st.cancel_gates.coaxial_windows.some((w) => w.type === 'coaxial_trigger')) hasCoax = true;
  }

  const badges: string[] = [];
  if (maxTenacity > shard.base_tenacity) {
    badges.push(
      `<span class="act-badge act-badge--tenacity mono-num">${esc(fmtTpl(dict.tenacitySegFmt, { eff: maxTenacity, delta: maxTenacity - shard.base_tenacity }))}</span>`,
    );
  }
  if (hasSa) badges.push(`<span class="act-badge act-badge--sa">${esc(dict.superArmorLabel)}</span>`);
  else if (hasSaN) badges.push(`<span class="act-badge act-badge--san">${esc(dict.superArmorNormalLabel)}</span>`);
  if (hasInv) badges.push(`<span class="act-badge act-badge--inv">${esc(dict.invincibleLabel)}</span>`);
  if (hasCoax) badges.push(`<span class="act-badge act-badge--coax">${esc(dict.gateCoaxialTrigger)}</span>`);

  const bodyHtml = isOpen
    ? action.states
        .map((st) => renderStateHtml(action, st, shard, actionByKey, atkNameMap, dict, unit, attackLinkMap))
        .join('')
    : '';

  return `
    <details class="act-card" id="action-${esc(action.key)}" data-action-key="${esc(action.key)}" ${isOpen ? 'open' : ''}>
      <summary class="act-card__summary">
        <div class="act-card__left">
          <span class="act-card__caret" aria-hidden="true">▸</span>
          <span class="act-type-pill">${esc(stLabel)}</span>
          <strong class="act-card__code">${esc(displayTitle)}</strong>
          ${action.group ? `<span class="act-meta-chip mono-num">${esc(fmtTpl(dict.groupLabelFmt, { g: action.group }))}</span>` : ''}
        </div>
        <div class="act-card__right">
          ${badges.join('')}
          <span class="act-meta-chip">${esc(fmtTpl(dict.statesCountFmt, { n: action.states.length }))}</span>
        </div>
      </summary>
      <div class="act-card__body" data-action-body="${esc(action.key)}">${bodyHtml}</div>
    </details>
  `;
}

function renderAttackDynamicHtml(
  did: number,
  shard: CharacterActionShard,
  actionByKey: Map<string, ActionEntry>,
  atkNameMap: Map<number, string>,
  dict: CharacterActionLocalePack,
  unit: ActionTimeUnit,
): string {
  const sources: AttackSourceDetail[] = shard.attack_sources[String(did)] ?? [];

  // Supplemental non-direct-hit evidence (100% sanitized, zero internal IDs/table names/assets)
  const suppItems = sources
    .filter((s) => s.kind !== 'direct_hit' && s.kind !== 'summon_spawn')
    .map((s) => {
      const kLbl = dict.sourceKinds[s.kind] ?? s.kind;
      let detail = '';
      if (s.kind === 'affix_extra') {
        detail = dict.sourceAffixNote;
      } else if (s.kind === 'buff_dot') {
        detail = fmtTpl(dict.sourceBuffDotFmt, {
          dur: s.buff_duration ?? '—',
          tick: s.tick_interval ?? '—',
        });
      } else if (s.kind === 'tag_window') {
        const parts: string[] = [dict.sourceTagWindowLabel];
        if (s.interval_sec != null) parts.push(fmtTpl(dict.sourceIntervalFmt, { sec: s.interval_sec }));
        if (s.action_key) {
          const act = actionByKey.get(s.action_key);
          if (act) {
            const actTitle = resolveActionDisplayName(act, dict, atkNameMap);
            const ph = s.phase ? ` · ${formatPhaseName(s.phase, dict)}` : '';
            const rng = s.end_frame != null ? ` ${formatFrameRange(s.start_frame, s.end_frame, unit)}` : '';
            parts.push(`${actTitle}${ph}${rng}`);
          }
        }
        detail = parts.join(' · ');
      } else if (s.kind === 'cross_table_clue') {
        detail = dict.sourceCrossTableNote;
      } else if (s.kind === 'custom_process') {
        detail = dict.sourceCustomNote;
      } else if (s.kind === 'orphan_asset') {
        detail = dict.sourceOrphanNote;
      } else {
        detail = dict.sourceUnresolvedNote;
      }
      return `<li><span class="atk-src-chip atk-src-chip--${esc(s.kind)}">${esc(kLbl)}</span> <span>${esc(detail)}</span></li>`;
    })
    .join('');

  // Poise summary from linked action phases (localized action name + phase)
  const poiseNotes: string[] = [];
  const seenKey = new Set<string>();
  for (const s of sources) {
    if (!s.action_key || !s.phase) continue;
    const skey = `${s.action_key}:${s.phase}`;
    if (seenKey.has(skey)) continue;
    seenKey.add(skey);
    const act = actionByKey.get(s.action_key);
    const st = act?.states.find((x) => x.phase === s.phase);
    if (!act || !st) continue;
    const ps = summarizeStatePoise(st.poise_defense, shard.base_tenacity);
    const bits: string[] = [];
    if (ps.maxTenacity > shard.base_tenacity) {
      bits.push(fmtTpl(dict.tenacitySegFmt, { eff: ps.maxTenacity, delta: ps.maxTenacity - shard.base_tenacity }));
    }
    if (ps.hasSuperArmor) bits.push(dict.superArmorLabel);
    if (ps.hasSuperArmorNormal) bits.push(dict.superArmorNormalLabel);
    if (ps.hasInvincible) bits.push(dict.invincibleLabel);
    if (ps.hasInJudgement) bits.push(dict.inJudgementLabel);
    if (ps.maxDamageSubPct > 0) bits.push(fmtTpl(dict.dmgSubSegFmt, { pct: ps.maxDamageSubPct }));
    if (bits.length > 0) {
      const actTitle = resolveActionDisplayName(act, dict, atkNameMap);
      const phLbl = formatPhaseName(st.phase, dict);
      poiseNotes.push(`<strong>${esc(actTitle)} · ${esc(phLbl)}</strong>：${esc(bits.join(' / '))}`);
    }
  }

  return `
    ${suppItems ? `<ul class="atk-supp-list">${suppItems}</ul>` : ''}
    ${poiseNotes.length ? `<div class="atk-state-poise-summary">${poiseNotes.join(' · ')}</div>` : ''}
  `;
}

export function initCharacterActions(): void {
  const drawer = document.getElementById('char-actions-drawer') as HTMLDetailsElement | null;
  const root = document.getElementById('char-actions-root');
  if (!drawer || !root) return;

  const shardUrl = drawer.dataset.shardUrl || '';
  if (!shardUrl) return;

  let attackLinkMap: Record<string, { skillIdx: number }> = {};
  const mapEl = document.getElementById('char-actions-link-map');
  if (mapEl) {
    try {
      attackLinkMap = JSON.parse(mapEl.textContent || '{}');
    } catch {}
  }

  let loadedShard: CharacterActionShard | null = null;
  let loadedDict: CharacterActionLocalePack | null = null;
  let actionByKey = new Map<string, ActionEntry>();
  let unit: ActionTimeUnit = 'frame';
  let activeSkillType = 'ALL';
  let filterPoise = false;
  let filterTenacity = false;
  let filterCoaxial = false;
  let searchQuery = '';
  const openActionKeys = new Set<string>();
  const openAttackIds = new Set<number>();

  async function ensureLoaded(): Promise<{ shard: CharacterActionShard; dict: CharacterActionLocalePack }> {
    const lang = activeLocale();
    const [shard, dict] = await Promise.all([loadShard(shardUrl), loadDict(lang)]);
    loadedShard = shard;
    loadedDict = dict;
    actionByKey = new Map(shard.actions.map((a) => [a.key, a]));
    return { shard, dict };
  }

  function renderAllOpenAttackDynamics(): void {
    if (!loadedShard || !loadedDict) return;
    const atkNameMap = buildLiveAttackNameMap();
    for (const did of openAttackIds) {
      document
        .querySelectorAll<HTMLElement>(`.atk-detail-dynamic[data-attack-dynamic="${did}"]`)
        .forEach((box) => {
          box.innerHTML = renderAttackDynamicHtml(
            did,
            loadedShard!,
            actionByKey,
            atkNameMap,
            loadedDict!,
            unit,
          );
        });
    }
  }

  function filterActions(
    shard: CharacterActionShard,
    dict: CharacterActionLocalePack,
    atkNameMap: Map<number, string>,
  ): ActionEntry[] {
    const q = searchQuery.trim().toLowerCase();
    return shard.actions.filter((act) => {
      if (activeSkillType !== 'ALL' && act.skill_type !== activeSkillType) return false;
      if (filterPoise && !isActionPoiseFeatured(act)) return false;
      if (filterTenacity && !isActionTenacityFeatured(act)) return false;
      if (filterCoaxial && !isActionCoaxialFeatured(act)) return false;
      if (q) {
        const typeLbl = dict.skillTypes[act.skill_type] ?? '';
        const disp = resolveActionDisplayName(act, dict, atkNameMap);
        const hay = `${typeLbl} ${disp} ${act.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTimeline(): void {
    if (!loadedShard || !loadedDict || !root) return;
    const shard = loadedShard;
    const dict = loadedDict;
    const atkNameMap = buildLiveAttackNameMap();

    const typeCounts = new Map<string, number>();
    for (const act of shard.actions) {
      typeCounts.set(act.skill_type, (typeCounts.get(act.skill_type) ?? 0) + 1);
    }

    const filtered = filterActions(shard, dict, atkNameMap);
    const pillTypes = SKILL_TYPE_ORDER.filter((t) => (typeCounts.get(t) ?? 0) > 0);

    root.innerHTML = `
      <div class="act-notes-box">
        <p>${esc(dict.configScaleNote)}</p>
        <p>${esc(dict.poiseNote)}</p>
        <p>${esc(dict.cancelCaveatNote)}</p>
      </div>

      <div class="act-toolbar">
        <div class="act-toolbar__top">
          <input
            type="search"
            class="act-search-input"
            id="act-search-input"
            value="${esc(searchQuery)}"
            placeholder="${esc(dict.searchPlaceholder)}"
          />
          <div class="act-unit-toggle" role="group" aria-label="${esc(dict.unitToggleAriaLabel)}">
            <button type="button" class="act-unit-btn ${unit === 'frame' ? 'is-active' : ''}" data-act-unit="frame">${esc(dict.unitFrameLabel)}</button>
            <button type="button" class="act-unit-btn ${unit === 'ms' ? 'is-active' : ''}" data-act-unit="ms">${esc(dict.unitMsLabel)}</button>
          </div>
        </div>

        <div class="act-pill-row" role="group">
          <button type="button" class="act-filter-pill ${activeSkillType === 'ALL' ? 'is-active' : ''}" data-act-type="ALL">
            ${esc(dict.filterAll)} <span class="mono-num">(${shard.actions.length})</span>
          </button>
          ${pillTypes
            .map(
              (t) => `
              <button type="button" class="act-filter-pill ${activeSkillType === t ? 'is-active' : ''}" data-act-type="${esc(t)}">
                ${esc(dict.skillTypes[t] ?? t)} <span class="mono-num">(${typeCounts.get(t)})</span>
              </button>
            `,
            )
            .join('')}
        </div>

        <div class="act-feature-row">
          <button type="button" class="act-feat-btn ${filterPoise ? 'is-active' : ''}" data-act-feat="poise">${esc(dict.filterPoiseOnly)}</button>
          <button type="button" class="act-feat-btn ${filterTenacity ? 'is-active' : ''}" data-act-feat="tenacity">${esc(dict.filterTenacityOnly)}</button>
          <button type="button" class="act-feat-btn ${filterCoaxial ? 'is-active' : ''}" data-act-feat="coaxial">${esc(dict.filterCoaxialOnly)}</button>
          <span class="act-count-label mono-num">${esc(fmtTpl(dict.actionsCountFmt, { shown: filtered.length, total: shard.actions.length }))}</span>
        </div>
      </div>

      <div class="act-card-list" id="act-card-list">
        ${
          filtered.length > 0
            ? filtered
                .map((act) =>
                  renderActionCardHtml(
                    act,
                    shard,
                    actionByKey,
                    atkNameMap,
                    dict,
                    unit,
                    attackLinkMap,
                    openActionKeys.has(act.key),
                  ),
                )
                .join('')
            : `<p class="act-empty-msg">${esc(dict.noMatchingActions)}</p>`
        }
      </div>
    `;
  }

  async function openAndRenderDrawer(): Promise<void> {
    if (!loadedShard || !loadedDict) {
      const fallbackLang = activeLocale();
      root!.innerHTML = `<p class="act-loading-msg">${esc(fallbackLang === 'zh' ? '正在加载动作时间轴数据…' : 'Loading action timeline…')}</p>`;
      try {
        await ensureLoaded();
      } catch {
        root!.innerHTML = `<div class="act-error-box"><span>Failed to load action timeline.</span> <button type="button" class="act-retry-btn" data-act-retry>Retry</button></div>`;
        return;
      }
    }
    renderTimeline();
  }

  async function jumpToAction(actionKey: string, phaseStr: string): Promise<void> {
    if (!drawer) return;
    drawer.open = true;
    await openAndRenderDrawer();
    if (!loadedShard || !loadedDict) return;

    const act = actionByKey.get(actionKey);
    if (!act) return;
    if (
      (activeSkillType !== 'ALL' && act.skill_type !== activeSkillType) ||
      filterPoise ||
      filterTenacity ||
      filterCoaxial ||
      searchQuery.trim()
    ) {
      activeSkillType = 'ALL';
      filterPoise = false;
      filterTenacity = false;
      filterCoaxial = false;
      searchQuery = '';
    }
    openActionKeys.add(actionKey);
    renderTimeline();

    const phaseNum = Number(phaseStr);
    const targetId =
      Number.isFinite(phaseNum) && phaseNum > 0
        ? `action-${actionKey}-p${phaseNum}`
        : `action-${actionKey}`;
    const el = document.getElementById(targetId) || document.getElementById(`action-${actionKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('act-highlight-flash');
      void el.offsetWidth;
      el.classList.add('act-highlight-flash');
    }
  }

  function jumpToDamageRow(did: number, skillIdx: number): void {
    const tabBtn = document.querySelector<HTMLButtonElement>(`.skill-tab-btn[data-skill-idx="${skillIdx}"]`);
    if (tabBtn) tabBtn.click();
    const panel = document.querySelector<HTMLElement>(`.skill-panel-card[data-skill-idx="${skillIdx}"]`);
    const atkDetails = panel?.querySelector<HTMLDetailsElement>('.skill-attacks');
    if (atkDetails) atkDetails.open = true;
    const row = panel?.querySelector<HTMLElement>(`tr[data-attack-id="${did}"]`);
    if (row) {
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      row.classList.remove('act-highlight-flash');
      void row.offsetWidth;
      row.classList.add('act-highlight-flash');
      const toggleBtn = row.querySelector<HTMLButtonElement>('.atk-expand-btn');
      if (toggleBtn && toggleBtn.getAttribute('aria-expanded') !== 'true') {
        toggleBtn.click();
      }
    }
  }

  drawer.addEventListener('toggle', () => {
    if (drawer.open) {
      void openAndRenderDrawer();
    }
  });

  root.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (!target) return;

    if (target.closest('[data-act-retry]')) {
      void openAndRenderDrawer();
      return;
    }

    const unitBtn = target.closest<HTMLButtonElement>('[data-act-unit]');
    if (unitBtn) {
      const next = unitBtn.dataset.actUnit as ActionTimeUnit;
      if (next && next !== unit) {
        unit = next;
        renderTimeline();
        renderAllOpenAttackDynamics();
      }
      return;
    }

    const typeBtn = target.closest<HTMLButtonElement>('[data-act-type]');
    if (typeBtn) {
      activeSkillType = typeBtn.dataset.actType || 'ALL';
      renderTimeline();
      return;
    }

    const featBtn = target.closest<HTMLButtonElement>('[data-act-feat]');
    if (featBtn) {
      const f = featBtn.dataset.actFeat;
      if (f === 'poise') filterPoise = !filterPoise;
      if (f === 'tenacity') filterTenacity = !filterTenacity;
      if (f === 'coaxial') filterCoaxial = !filterCoaxial;
      renderTimeline();
      return;
    }

    const jumpActBtn = target.closest<HTMLButtonElement>('[data-jump-action]');
    if (jumpActBtn) {
      const key = jumpActBtn.dataset.jumpAction || '';
      const ph = jumpActBtn.dataset.jumpPhase || '';
      if (key) void jumpToAction(key, ph);
      return;
    }

    const jumpDmgBtn = target.closest<HTMLButtonElement>('[data-jump-damage]');
    if (jumpDmgBtn) {
      const did = Number(jumpDmgBtn.dataset.jumpDamage);
      const sIdx = Number(jumpDmgBtn.dataset.jumpSkillIdx);
      if (Number.isFinite(did) && Number.isFinite(sIdx)) {
        jumpToDamageRow(did, sIdx);
      }
      return;
    }
  });

  root.addEventListener(
    'toggle',
    (e) => {
      const card = e.target as HTMLDetailsElement | null;
      if (!card || !card.classList.contains('act-card') || !loadedShard || !loadedDict) return;
      const key = card.dataset.actionKey || '';
      if (!key) return;
      if (card.open) {
        openActionKeys.add(key);
        const body = card.querySelector<HTMLElement>(`[data-action-body="${key}"]`);
        if (body && !body.innerHTML.trim()) {
          const act = actionByKey.get(key);
          if (act) {
            const atkNameMap = buildLiveAttackNameMap();
            body.innerHTML = act.states
              .map((st) => renderStateHtml(act, st, loadedShard!, actionByKey, atkNameMap, loadedDict!, unit, attackLinkMap))
              .join('');
          }
        }
      } else {
        openActionKeys.delete(key);
      }
    },
    true,
  );

  root.addEventListener('input', (e) => {
    const inp = e.target as HTMLInputElement | null;
    if (!inp || inp.id !== 'act-search-input' || !loadedShard || !loadedDict) return;
    searchQuery = inp.value;
    const listEl = document.getElementById('act-card-list');
    const countEl = root.querySelector<HTMLElement>('.act-count-label');
    if (!listEl) return;
    const atkNameMap = buildLiveAttackNameMap();
    const filtered = filterActions(loadedShard, loadedDict, atkNameMap);
    if (countEl) {
      countEl.textContent = fmtTpl(loadedDict.actionsCountFmt, {
        shown: filtered.length,
        total: loadedShard.actions.length,
      });
    }
    listEl.innerHTML =
      filtered.length > 0
        ? filtered
            .map((act) =>
              renderActionCardHtml(
                act,
                loadedShard!,
                actionByKey,
                atkNameMap,
                loadedDict!,
                unit,
                attackLinkMap,
                openActionKeys.has(act.key),
              ),
            )
            .join('')
        : `<p class="act-empty-msg">${esc(loadedDict.noMatchingActions)}</p>`;
  });

  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (!target) return;

    const toggleBtn = target.closest<HTMLButtonElement>('.atk-expand-btn[data-attack-toggle]');
    if (toggleBtn) {
      const did = Number(toggleBtn.dataset.attackToggle);
      const ctrlId = toggleBtn.getAttribute('aria-controls');
      const detailRow = ctrlId ? document.getElementById(ctrlId) : null;
      if (!detailRow || !Number.isFinite(did)) return;
      const opening = detailRow.hidden;
      detailRow.hidden = !opening;
      toggleBtn.setAttribute('aria-expanded', String(opening));
      if (opening) {
        openAttackIds.add(did);
        void ensureLoaded()
          .then(({ shard, dict }) => {
            const box = detailRow.querySelector<HTMLElement>('.atk-detail-dynamic');
            if (box) {
              const atkNameMap = buildLiveAttackNameMap();
              box.innerHTML = renderAttackDynamicHtml(did, shard, actionByKey, atkNameMap, dict, unit);
            }
          })
          .catch(() => {
            const box = detailRow.querySelector<HTMLElement>('.atk-detail-dynamic');
            if (box) box.textContent = 'Failed to load details.';
          });
      } else {
        openAttackIds.delete(did);
      }
      return;
    }

    const jumpBtn = target.closest<HTMLButtonElement>('.atk-jump-action-btn[data-jump-action]');
    if (jumpBtn) {
      const key = jumpBtn.dataset.jumpAction || '';
      const ph = jumpBtn.dataset.jumpPhase || '';
      if (key) void jumpToAction(key, ph);
    }
  });

  window.addEventListener('wiki:langchange', (ev) => {
    const nextLang = ((ev as CustomEvent<{ lang?: Locale }>).detail?.lang || activeLocale()) as Locale;
    if (!loadedShard && openAttackIds.size === 0 && !drawer.open) return;
    void loadDict(nextLang)
      .then((dict) => {
        loadedDict = dict;
        if (drawer.open && loadedShard) renderTimeline();
        renderAllOpenAttackDynamics();
      })
      .catch(() => {});
  });

  const syncFromHash = () => {
    const m = location.hash.match(/^#action-(a\d+)(?:-p(\d+))?$/i);
    if (m) {
      void jumpToAction(m[1], m[2] || '');
    }
  };
  syncFromHash();
  window.addEventListener('hashchange', syncFromHash);
}
