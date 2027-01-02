/**
 * Silver Palace Combat Simulator — Compact Line-Based Bidirectional Text Rotation DSL (M3c)
 *
 * Pure zero-DOM erasable TS guaranteeing 1:1 lossless round-trip with CombatScenario & Canvas2D:
 *   parseDslToScenario(scenarioToDsl(sc, catalog), sc, catalog) -> 100% identical trace fingerprint.
 *
 * Supported syntax:
 *   # Full-line or inline comments
 *   @0ms     gratia:skill      id=gratia_e  contact=hit
 *   @450ms   enemy:3000101     id=e1
 *   @500ms   switch -> munin
 *   @600ms   munin:na1         id=munin_na1
 *   +F22     munin:na2         # shorthand for @munin_na1+F22
 *   @na1+F22 munin:na2         contact=F12  trigger=hold  target=target_2  policy=cleave:2
 */

import {
  CONTACT_POLICY,
  type CombatScenario,
  type ContactPolicy,
  type LoadedCombatPack,
  type ScenarioCommand,
  type ScenarioEnemyScriptCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import { TARGET_POLICY, type TargetPolicy } from './summons.ts';

export interface DslSkillEntry {
  readonly skillId: string;
  readonly actionSlug: string;
  readonly primarySkillType?: string;
  readonly defaultTrigger?: 'Pressed' | 'Released' | 'Hold';
}

export interface DslCharacterEntry {
  readonly characterId: string;
  readonly aliases?: readonly string[];
  readonly skills: readonly DslSkillEntry[];
}

export interface DslEnemyEntry {
  readonly enemyId: string;
  readonly moveTagIds: readonly number[];
}

export interface DslCatalog {
  readonly characters: readonly DslCharacterEntry[];
  readonly enemies?: readonly DslEnemyEntry[];
}

export type DslDiagnosticCode =
  | 'DSL_SYNTAX_ERROR'
  | 'DSL_INVALID_ANCHOR'
  | 'DSL_ORPHAN_RELATIVE_ANCHOR'
  | 'DSL_UNKNOWN_CHARACTER'
  | 'DSL_CHARACTER_NOT_IN_ROSTER'
  | 'DSL_UNKNOWN_SKILL'
  | 'DSL_UNKNOWN_ENEMY_MOVE'
  | 'DSL_DUPLICATE_COMMAND_ID'
  | 'DSL_CYCLIC_ANCHOR'
  | 'DSL_INVALID_OPTION';

export interface DslDiagnostic {
  /** 1-indexed source line number. */
  readonly line: number;
  readonly severity: 'error' | 'warning';
  readonly code: DslDiagnosticCode;
  readonly message: string;
}

export interface DslParseResult {
  readonly ok: boolean;
  readonly scenario: CombatScenario;
  readonly diagnostics: readonly DslDiagnostic[];
  readonly lineToCommandId: Readonly<Record<number, string>>;
}

/** Canonical human-readable aliases for all 21 Silver Palace playable characters (primary alias first). */
export const CHARACTER_DSL_ALIASES: Readonly<Record<string, readonly string[]>> = {
  '1001': ['munin', '雾宁'],
  '1002': ['hugin', '海基'],
  '1003': ['firtho', '法索'],
  '1004': ['alf', '阿芙'],
  '1005': ['grimm', '格林'],
  '1006': ['lorin', '劳伦'],
  '1007': ['argos', '尔阁'],
  '1008': ['bentham', '边沁'],
  '1009': ['kaboom', 'lisa', '咯噔队长'],
  '1010': ['skink', '蓝舌'],
  '1011': ['cordelia', '考狄莱'],
  '1013': ['susan', '梭闪'],
  '1014': ['feys', 'faye', 'faessy', '菲斯'],
  '1016': ['gucia', 'guna', '古科'],
  '1501': ['ashley', '厄什栗'],
  '1502': ['gratia', '库拉蒂', '格拉西娅'],
  '1503': ['rex', '雷可司'],
  '1504': ['redrose', 'rosy', '红蔷薇'],
  '1505': ['cynthia', '馨西亚二世', '馨西亚'],
  '1507': ['morgane', '摩戈'],
  '1509': ['tinsley', '汀思黎'],
};

interface ResolvedSkillTables {
  readonly aliasToSkillId: Map<string, string>;
  readonly skillIdToCanonicalAlias: Map<string, string>;
  readonly validSkillIds: Set<string>;
}

const CANONICAL_SHORT_RULES: readonly {
  readonly aliases: readonly string[];
  readonly test: (slug: string, primaryType: string) => boolean;
}[] = [
  { aliases: ['na1'], test: (sl) => /_(attack1|normalattack1|attack01_light)$/.test(sl) },
  { aliases: ['na2'], test: (sl) => /_(attack2|normalattack2|attack02_light)$/.test(sl) },
  { aliases: ['na3'], test: (sl) => /_(attack3|normalattack3|attack03_light)$/.test(sl) },
  { aliases: ['na4'], test: (sl) => /_(attack4(_2)?|normalattack4)$/.test(sl) },
  { aliases: ['na5'], test: (sl) => /_(attack5|normalattack5)$/.test(sl) },
  { aliases: ['na6'], test: (sl) => /_attack6$/.test(sl) },
  { aliases: ['na7'], test: (sl) => /_attack7$/.test(sl) },
  { aliases: ['na8'], test: (sl) => /_attack8$/.test(sl) },
  {
    aliases: ['skill', 'e'],
    test: (sl) =>
      /_(selfskill|selfskillnew|selfskill_press|selfattack|selfattack_1|superfocusready|skill|skill_1|eskill_idle)$/.test(sl),
  },
  {
    aliases: ['skill_enh', 'enh_e'],
    test: (sl) =>
      /_(enhancedselfskill|superselfskill|superself|selfattakgp|e_ultimateenhanced|skill_2|skill_enhanced)$/.test(sl),
  },
  { aliases: ['flare_e'], test: (sl) => /_flareselfskill$/.test(sl) },
  { aliases: ['ult', 'q'], test: (sl) => /_ultimate(newnew)?$/.test(sl) },
  { aliases: ['ult2', 'q2'], test: (sl) => /_ultimate2$/.test(sl) },
  { aliases: ['chain', 'qte'], test: (sl) => /_chainskill$/.test(sl) },
  { aliases: ['strafe'], test: (sl) => /_(chargeshoot|strafe_p08_normal|strafe_normal)$/.test(sl) },
  {
    aliases: ['focus', 'ca'],
    test: (sl) =>
      /_(focus|focusskill|focusattack1|focus_fromreadyn|focusready|focusskill_l0|focusskill_combohold|focusskill_full|heavyattack1)$/.test(sl),
  },
  { aliases: ['parry', 'step'], test: (sl) => /_(step_i|stepinplace)$/.test(sl) },
  { aliases: ['dodge'], test: (sl) => /_(dodge|step_i)$/.test(sl) },
  { aliases: ['block'], test: (sl) => /_block$/.test(sl) },
];

function buildSkillTables(entry: DslCharacterEntry): ResolvedSkillTables {
  const aliasToSkillId = new Map<string, string>();
  const skillIdToCanonicalAlias = new Map<string, string>();
  const validSkillIds = new Set<string>();

  const registerAlias = (alias: string, skillId: string, preferred: boolean): void => {
    const key = alias.toLowerCase();
    if (!key) return;
    if (!aliasToSkillId.has(key)) {
      aliasToSkillId.set(key, skillId);
    }
    if (preferred && aliasToSkillId.get(key) === skillId && !skillIdToCanonicalAlias.has(skillId)) {
      skillIdToCanonicalAlias.set(skillId, alias);
    }
  };

  for (const sk of entry.skills) {
    validSkillIds.add(sk.skillId);
    aliasToSkillId.set(sk.skillId.toLowerCase(), sk.skillId);
  }

  // Pass 1: Canonical ergonomic short aliases (na1, skill, ult, chain, strafe, etc.)
  for (const rule of CANONICAL_SHORT_RULES) {
    const matched = entry.skills.find((sk) =>
      rule.test(sk.actionSlug.toLowerCase(), sk.primarySkillType ?? ''),
    );
    if (matched) {
      for (let i = 0; i < rule.aliases.length; i++) {
        registerAlias(rule.aliases[i]!, matched.skillId, i === 0);
      }
    }
  }

  // Pass 2: Full slug & stripped slug suffix (only when unambiguous!)
  const slugSuffixCounts = new Map<string, number>();
  for (const sk of entry.skills) {
    const stripped = sk.actionSlug.toLowerCase().replace(/^[a-z]+_/, '');
    slugSuffixCounts.set(stripped, (slugSuffixCounts.get(stripped) ?? 0) + 1);
  }
  for (const sk of entry.skills) {
    const fullLower = sk.actionSlug.toLowerCase();
    const stripped = fullLower.replace(/^[a-z]+_/, '');
    registerAlias(fullLower, sk.skillId, false);
    if ((slugSuffixCounts.get(stripped) ?? 0) === 1 && /^[a-z0-9_]+$/.test(stripped)) {
      registerAlias(stripped, sk.skillId, true);
    }
  }

  return { aliasToSkillId, skillIdToCanonicalAlias, validSkillIds };
}

/** Build a DslCatalog directly from a LoadedCombatPack (Node CLI / Worker / Tests). */
export function dslCatalogFromPack(pack: LoadedCombatPack): DslCatalog {
  const characters: DslCharacterEntry[] = [];
  for (const shard of Object.values(pack.chars)) {
    const actionTypeBySlug = new Map(shard.actions.map((a) => [a.slug, a.primarySkillType]));
    const seen = new Set<string>();
    const skills: DslSkillEntry[] = [];
    for (const cmd of shard.commands) {
      if (seen.has(cmd.skillId)) continue;
      seen.add(cmd.skillId);
      skills.push({
        skillId: cmd.skillId,
        actionSlug: cmd.actionSlug,
        primarySkillType: actionTypeBySlug.get(cmd.actionSlug) ?? '',
        defaultTrigger:
          cmd.trigger === 'Hold' || cmd.trigger === 'Released' ? cmd.trigger : 'Pressed',
      });
    }
    for (const act of shard.actions) {
      for (const sid of act.skillIds) {
        if (seen.has(sid)) continue;
        seen.add(sid);
        skills.push({
          skillId: sid,
          actionSlug: act.slug,
          primarySkillType: act.primarySkillType,
        });
      }
    }
    characters.push({
      characterId: shard.characterId,
      aliases: CHARACTER_DSL_ALIASES[shard.characterId] ?? [],
      skills,
    });
  }
  const enemies: DslEnemyEntry[] = Object.values(pack.enemies).map((en) => ({
    enemyId: en.enemyId,
    moveTagIds: en.moves.map((m) => m.skillTagId),
  }));
  return { characters, enemies };
}

/** Build a DslCatalog from the UI's 12-locale CombatSimEntityCatalog. */
export function dslCatalogFromEntityCatalog(entityCatalog: {
  readonly characters: readonly {
    readonly characterId: string;
    readonly names?: Readonly<Record<string, string>>;
    readonly skills: readonly {
      readonly skillId: string;
      readonly actionSlug: string;
      readonly primarySkillType?: string;
      readonly defaultTrigger?: 'Pressed' | 'Released' | 'Hold';
    }[];
  }[];
  readonly enemies?: readonly {
    readonly enemyId: string;
    readonly moves: readonly { readonly skillTagId: number }[];
  }[];
}): DslCatalog {
  return {
    characters: entityCatalog.characters.map((ch) => {
      const extraAliases: string[] = [...(CHARACTER_DSL_ALIASES[ch.characterId] ?? [])];
      if (ch.names) {
        for (const loc of ['zh', 'en']) {
          const n = ch.names[loc]?.trim();
          if (n && !n.includes(' ') && !extraAliases.includes(n)) {
            extraAliases.push(n);
          }
        }
      }
      return {
        characterId: ch.characterId,
        aliases: extraAliases,
        skills: ch.skills,
      };
    }),
    enemies: entityCatalog.enemies?.map((e) => ({
      enemyId: e.enemyId,
      moveTagIds: e.moves.map((m) => m.skillTagId),
    })),
  };
}

function buildCharLookup(catalog: DslCatalog): {
  readonly aliasToCharId: Map<string, string>;
  readonly charIdToPrimaryAlias: Map<string, string>;
  readonly skillTablesByChar: Map<string, ResolvedSkillTables>;
} {
  const aliasToCharId = new Map<string, string>();
  const charIdToPrimaryAlias = new Map<string, string>();
  const skillTablesByChar = new Map<string, ResolvedSkillTables>();

  // Seed static alias dictionary first so known IDs work even if shard isn't loaded yet
  for (const [cid, aliases] of Object.entries(CHARACTER_DSL_ALIASES)) {
    aliasToCharId.set(cid.toLowerCase(), cid);
    if (aliases[0]) charIdToPrimaryAlias.set(cid, aliases[0]);
    for (const a of aliases) aliasToCharId.set(a.toLowerCase(), cid);
  }

  for (const ch of catalog.characters) {
    aliasToCharId.set(ch.characterId.toLowerCase(), ch.characterId);
    const mergedAliases = [...(CHARACTER_DSL_ALIASES[ch.characterId] ?? []), ...(ch.aliases ?? [])];
    if (!charIdToPrimaryAlias.has(ch.characterId)) {
      charIdToPrimaryAlias.set(ch.characterId, mergedAliases[0] ?? ch.characterId);
    }
    for (const a of mergedAliases) {
      if (a) aliasToCharId.set(a.toLowerCase(), ch.characterId);
    }
    skillTablesByChar.set(ch.characterId, buildSkillTables(ch));
  }
  return { aliasToCharId, charIdToPrimaryAlias, skillTablesByChar };
}

function formatMsToken(ms: number): string {
  const clean = Math.round(ms * 1000) / 1000;
  return `@${clean}ms`;
}

/**
 * Losslessly serialize a CombatScenario's timeline (commands, switches, enemyScript) into
 * compact human-readable line-based DSL text.
 */
export function scenarioToDsl(
  scenario: CombatScenario,
  catalog: DslCatalog,
  options?: { readonly headerComment?: string },
): string {
  const { charIdToPrimaryAlias, skillTablesByChar } = buildCharLookup(catalog);
  const fps = 60; // action data clock

  const charDisplay = (cid: string): string => charIdToPrimaryAlias.get(cid) ?? cid;
  const skillDisplay = (cid: string, cmd: ScenarioCommand): string => {
    if (cmd.kind === 'move') return 'move';
    const tables = skillTablesByChar.get(cid);
    const preferred = tables?.skillIdToCanonicalAlias.get(cmd.skillId);
    if (preferred && tables?.aliasToSkillId.get(preferred.toLowerCase()) === cmd.skillId) {
      return preferred;
    }
    return cmd.skillId;
  };

  // Estimate chronological world time for interleaving switches & enemy scripts cleanly
  const estMsByCmd = new Map<string, number>();
  for (const cmd of scenario.commands) {
    if (cmd.anchor.type === 'world') {
      estMsByCmd.set(cmd.id, cmd.anchor.timeMs);
    } else {
      const parentMs = estMsByCmd.get(cmd.anchor.afterCmdId) ?? 0;
      estMsByCmd.set(cmd.id, parentMs + (cmd.anchor.localFrame / fps) * 1000);
    }
  }

  type TimelineItem =
    | { readonly sortMs: number; readonly order: number; readonly kind: 'cmd'; readonly cmd: ScenarioCommand; readonly cmdIdx: number }
    | { readonly sortMs: number; readonly order: number; readonly kind: 'sw'; readonly sw: ScenarioSwitchCommand }
    | { readonly sortMs: number; readonly order: number; readonly kind: 'enemy'; readonly em: ScenarioEnemyScriptCommand; readonly emIdx: number };

  const items: TimelineItem[] = [];
  let seqOrder = 0;

  // Preserve exact relative ordering among commands while interleaving enemy/switch lines by timestamp
  const cmds = scenario.commands;
  const switches = [...(scenario.switchCommands ?? [])].sort((a, b) => a.timeMs - b.timeMs);
  const enemies = [...(scenario.enemyScript ?? [])].sort((a, b) => a.startWorldMs - b.startWorldMs);

  let swIdx = 0;
  let emIdx = 0;
  for (let ci = 0; ci < cmds.length; ci++) {
    const cmd = cmds[ci]!;
    const cMs = estMsByCmd.get(cmd.id) ?? 0;
    // Flush any earlier enemy script or switch commands before this world-anchored command
    if (cmd.anchor.type === 'world') {
      while (emIdx < enemies.length && enemies[emIdx]!.startWorldMs <= cMs) {
        items.push({ sortMs: enemies[emIdx]!.startWorldMs, order: seqOrder++, kind: 'enemy', em: enemies[emIdx]!, emIdx });
        emIdx++;
      }
      while (swIdx < switches.length && switches[swIdx]!.timeMs <= cMs) {
        items.push({ sortMs: switches[swIdx]!.timeMs, order: seqOrder++, kind: 'sw', sw: switches[swIdx]! });
        swIdx++;
      }
    }
    items.push({ sortMs: cMs, order: seqOrder++, kind: 'cmd', cmd, cmdIdx: ci });
  }
  while (emIdx < enemies.length || swIdx < switches.length) {
    const nextEm = emIdx < enemies.length ? enemies[emIdx]!.startWorldMs : Infinity;
    const nextSw = swIdx < switches.length ? switches[swIdx]!.timeMs : Infinity;
    if (nextEm <= nextSw) {
      items.push({ sortMs: enemies[emIdx]!.startWorldMs, order: seqOrder++, kind: 'enemy', em: enemies[emIdx]!, emIdx });
      emIdx++;
    } else {
      items.push({ sortMs: switches[swIdx]!.timeMs, order: seqOrder++, kind: 'sw', sw: switches[swIdx]! });
      swIdx++;
    }
  }

  const lines: string[] = [];
  const partyLabel = scenario.roster.map((m) => charDisplay(m.characterId)).join(' + ');
  lines.push(
    options?.headerComment
      ? `# ${options.headerComment}`
      : `# ${partyLabel} vs ${scenario.enemy.enemyId} (${scenario.durationMs}ms @ ${fps}fps)`,
  );

  let lastEmittedCmdId: string | null = null;
  for (const item of items) {
    if (item.kind === 'enemy') {
      const anchor = formatMsToken(item.em.startWorldMs).padEnd(9);
      const action = `enemy:${item.em.skillTagId}`;
      const autoId = `em_${item.emIdx + 1}`;
      const idOpt = item.em.id !== autoId ? `  id=${item.em.id}` : '';
      lines.push(`${anchor} ${action}${idOpt}`);
    } else if (item.kind === 'sw') {
      const anchor = formatMsToken(item.sw.timeMs).padEnd(9);
      const forceOpt = item.sw.force ? '  force=true' : '';
      lines.push(`${anchor} switch -> ${charDisplay(item.sw.toCharacterId)}${forceOpt}`);
    } else {
      const cmd = item.cmd;
      let anchorTok: string;
      if (cmd.anchor.type === 'world') {
        anchorTok = formatMsToken(cmd.anchor.timeMs);
      } else if (lastEmittedCmdId === cmd.anchor.afterCmdId) {
        anchorTok = `+F${cmd.anchor.localFrame}`;
      } else {
        anchorTok = `@${cmd.anchor.afterCmdId}+F${cmd.anchor.localFrame}`;
      }
      const actionTok = `${charDisplay(cmd.characterId)}:${skillDisplay(cmd.characterId, cmd)}`;
      const opts: string[] = [];

      const autoCmdId = `cmd_${item.cmdIdx + 1}`;
      if (cmd.id !== autoCmdId) {
        opts.push(`id=${cmd.id}`);
      }
      if (cmd.kind === 'move' && cmd.skillId && cmd.skillId !== 'move') {
        opts.push(`skill=${cmd.skillId}`);
      }
      if (cmd.contactPolicy === CONTACT_POLICY.Whiff) {
        opts.push('contact=whiff');
      } else if (cmd.contactPolicy === CONTACT_POLICY.SummonOnly) {
        opts.push('contact=summon_only');
      } else if (cmd.contactPolicy === CONTACT_POLICY.ExplicitFrame) {
        opts.push(`contact=F${cmd.contactFrame ?? 0}`);
      }
      if (cmd.trigger !== undefined) {
        opts.push(`trigger=${cmd.trigger.toLowerCase()}`);
      }
      if (cmd.targetId !== undefined) {
        opts.push(`target=${cmd.targetId}`);
      }
      if (cmd.targetPolicy !== undefined) {
        if (cmd.targetPolicy === TARGET_POLICY.AoeAll) {
          opts.push('policy=aoe');
        } else if (cmd.targetPolicy === TARGET_POLICY.CleaveN) {
          opts.push(`policy=cleave:${cmd.cleaveCount ?? 2}`);
        } else {
          opts.push('policy=single');
        }
      }
      if (cmd.distanceCm !== undefined) opts.push(`distance=${cmd.distanceCm}`);
      if (cmd.horizontalDistanceCm !== undefined) opts.push(`horizontal=${cmd.horizontalDistanceCm}`);
      if (cmd.preDefuse !== undefined) opts.push(`predefuse=${Number(cmd.preDefuse)}`);
      if (cmd.moveSector) opts.push(`sector=${cmd.moveSector.mode}:${cmd.moveSector.index}`);
      if (cmd.critHits) opts.push(`crit=${cmd.critHits}`);
      if (cmd.holdDurationMs !== undefined) {
        opts.push(`hold=${cmd.holdDurationMs}ms`);
      }

      const paddedAnchor = anchorTok.padEnd(Math.max(9, anchorTok.length));
      const optSuffix = opts.length > 0 ? `  ${opts.join('  ')}` : '';
      lines.push(`${paddedAnchor} ${actionTok.padEnd(opts.length > 0 ? 17 : 0)}${optSuffix}`.trimEnd());
      lastEmittedCmdId = cmd.id;
    }
  }

  return lines.join('\n');
}

function parseWorldTimeToken(tok: string): number | null {
  const m = /^@([0-9]+(?:\.[0-9]+)?)(ms|s)$/i.exec(tok);
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val < 0) return null;
  return m[2]!.toLowerCase() === 's' ? Math.round(val * 1000 * 1000) / 1000 : val;
}

/**
 * Parse compact line-based DSL text back into a complete CombatScenario (preserving roster,
 * equipment, enemy stats, reactor, and clock settings from `baseScenario`).
 * Reports exact 1-indexed line diagnostics on syntax or semantic errors.
 */
export function parseDslToScenario(
  text: string,
  baseScenario: CombatScenario,
  catalog: DslCatalog,
): DslParseResult {
  const { aliasToCharId, skillTablesByChar } = buildCharLookup(catalog);
  const rosterIds = new Set(baseScenario.roster.map((m) => m.characterId));
  const enemyMoveSet = new Set<number>(
    catalog.enemies?.find((e) => e.enemyId === baseScenario.enemy.enemyId)?.moveTagIds ?? [],
  );

  const diagnostics: DslDiagnostic[] = [];
  const commands: ScenarioCommand[] = [];
  const switchCommands: ScenarioSwitchCommand[] = [];
  const enemyScript: ScenarioEnemyScriptCommand[] = [];
  const lineToCommandId: Record<number, string> = {};
  const seenCmdIds = new Set<string>();
  const cmdLineById = new Map<string, number>();

  const rawLines = text.split(/\r?\n/);
  let lastCmdId: string | null = null;
  let cmdAutoSeq = 0;
  let enemyAutoSeq = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const rawLine = rawLines[i]!;
    const commentIdx = rawLine.indexOf('#');
    const clean = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!clean) continue;

    // Normalize `switch->` or `switch ->` spacing
    const normalized = clean.replace(/\bswitch\s*->\s*/i, 'switch -> ');
    const tokens = normalized.split(/\s+/);
    if (tokens.length < 2) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'DSL_SYNTAX_ERROR',
        message: `Expected "<anchor> <action> [options]", got "${clean}"`,
      });
      continue;
    }

    const anchorTok = tokens[0]!;
    const verbTok = tokens[1]!;

    // 1. Switch line: `@500ms switch -> munin [force=true]`
    if (verbTok.toLowerCase() === 'switch') {
      const worldMs = parseWorldTimeToken(anchorTok);
      if (worldMs === null) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_INVALID_ANCHOR',
          message: `Switch requires a world time anchor like @500ms, got "${anchorTok}"`,
        });
        continue;
      }
      if (tokens[2] !== '->' || !tokens[3]) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_SYNTAX_ERROR',
          message: `Expected "switch -> <character>", got "${clean}"`,
        });
        continue;
      }
      const targetCharTok = tokens[3]!;
      const resolvedChar = aliasToCharId.get(targetCharTok.toLowerCase());
      if (!resolvedChar) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_UNKNOWN_CHARACTER',
          message: `Unknown character "${targetCharTok}" in switch statement`,
        });
        continue;
      }
      if (!rosterIds.has(resolvedChar)) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_CHARACTER_NOT_IN_ROSTER',
          message: `Character "${targetCharTok}" (#${resolvedChar}) is not in the active roster`,
        });
        continue;
      }
      let force = false;
      for (let ti = 4; ti < tokens.length; ti++) {
        const kv = tokens[ti]!;
        if (kv.toLowerCase() === 'force=true' || kv.toLowerCase() === 'force=1') {
          force = true;
        } else if (kv.toLowerCase() !== 'force=false') {
          diagnostics.push({
            line: lineNum,
            severity: 'warning',
            code: 'DSL_INVALID_OPTION',
            message: `Unrecognized switch option "${kv}"`,
          });
        }
      }
      switchCommands.push({
        timeMs: worldMs,
        toCharacterId: resolvedChar,
        ...(force ? { force: true } : {}),
      });
      continue;
    }

    // 2. Enemy script line: `@450ms enemy:3000101 [id=e1]`
    if (verbTok.toLowerCase().startsWith('enemy:')) {
      const worldMs = parseWorldTimeToken(anchorTok);
      if (worldMs === null) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_INVALID_ANCHOR',
          message: `Enemy move requires a world time anchor like @450ms, got "${anchorTok}"`,
        });
        continue;
      }
      const rawTag = verbTok.slice('enemy:'.length).trim();
      const tagId = Number(rawTag);
      if (!rawTag || !Number.isInteger(tagId) || tagId <= 0) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_UNKNOWN_ENEMY_MOVE',
          message: `Invalid enemy move tag ID "${rawTag}"`,
        });
        continue;
      }
      if (enemyMoveSet.size > 0 && !enemyMoveSet.has(tagId)) {
        diagnostics.push({
          line: lineNum,
          severity: 'warning',
          code: 'DSL_UNKNOWN_ENEMY_MOVE',
          message: `Enemy ${baseScenario.enemy.enemyId} has no move #${tagId}`,
        });
      }
      enemyAutoSeq += 1;
      let emId = `em_${enemyAutoSeq}`;
      for (let ti = 2; ti < tokens.length; ti++) {
        const kv = tokens[ti]!;
        if (kv.startsWith('id=')) {
          const val = kv.slice(3).trim();
          if (val) emId = val;
        } else {
          diagnostics.push({
            line: lineNum,
            severity: 'warning',
            code: 'DSL_INVALID_OPTION',
            message: `Unrecognized enemy option "${kv}"`,
          });
        }
      }
      enemyScript.push({ id: emId, skillTagId: tagId, startWorldMs: worldMs });
      continue;
    }

    // 3. Skill / Move command line: `<anchor> <char>:<skill> [key=val ...]`
    let anchor: ScenarioCommand['anchor'] | null = null;
    const worldMs = parseWorldTimeToken(anchorTok);
    if (worldMs !== null) {
      anchor = { type: 'world', timeMs: worldMs };
    } else {
      const shortRel = /^\+F([0-9]+)$/i.exec(anchorTok);
      const explicitRel = /^@([A-Za-z0-9_.-]+)\+F([0-9]+)$/i.exec(anchorTok);
      if (shortRel) {
        if (!lastCmdId) {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_ORPHAN_RELATIVE_ANCHOR',
            message: `Relative shorthand "${anchorTok}" has no preceding skill command`,
          });
          continue;
        }
        anchor = {
          type: 'relative',
          afterCmdId: lastCmdId,
          localFrame: Number(shortRel[1]),
        };
      } else if (explicitRel) {
        anchor = {
          type: 'relative',
          afterCmdId: explicitRel[1]!,
          localFrame: Number(explicitRel[2]),
        };
      } else {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_INVALID_ANCHOR',
          message: `Invalid anchor "${anchorTok}" (use @500ms, +F22, or @cmdId+F22)`,
        });
        continue;
      }
    }

    const colonIdx = verbTok.indexOf(':');
    if (colonIdx <= 0 || colonIdx === verbTok.length - 1) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'DSL_SYNTAX_ERROR',
        message: `Expected "<character>:<skill>", got "${verbTok}"`,
      });
      continue;
    }
    const charTok = verbTok.slice(0, colonIdx);
    const skillTok = verbTok.slice(colonIdx + 1);
    const resolvedChar = aliasToCharId.get(charTok.toLowerCase());
    if (!resolvedChar) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'DSL_UNKNOWN_CHARACTER',
        message: `Unknown character "${charTok}"`,
      });
      continue;
    }
    if (!rosterIds.has(resolvedChar)) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'DSL_CHARACTER_NOT_IN_ROSTER',
        message: `Character "${charTok}" (#${resolvedChar}) is not in the active roster`,
      });
      continue;
    }

    let isMove = false;
    let resolvedSkillId = '';
    if (skillTok.toLowerCase() === 'move') {
      isMove = true;
      resolvedSkillId = 'move';
    } else {
      const tables = skillTablesByChar.get(resolvedChar);
      const mapped = tables?.aliasToSkillId.get(skillTok.toLowerCase());
      if (mapped) {
        resolvedSkillId = mapped;
      } else if (/^\d+$/.test(skillTok) && (!tables || tables.validSkillIds.size === 0)) {
        resolvedSkillId = skillTok;
      } else {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_UNKNOWN_SKILL',
          message: `Unknown skill "${skillTok}" for character "${charTok}" (#${resolvedChar})`,
        });
        continue;
      }
    }

    cmdAutoSeq += 1;
    let cmdId = `cmd_${cmdAutoSeq}`;
    let contactPolicy: ContactPolicy = CONTACT_POLICY.FirstValidFrame;
    let contactFrame: number | undefined;
    let trigger: ScenarioCommand['trigger'];
    let targetId: string | undefined;
    let targetPolicy: TargetPolicy | undefined;
    let cleaveCount: number | undefined;
    const branch: { distanceCm?: number; horizontalDistanceCm?: number; preDefuse?: boolean;
      moveSector?: ScenarioCommand['moveSector'] } = {};
    let critHits: string | undefined;
    let holdDurationMs: number | undefined;

    for (let ti = 2; ti < tokens.length; ti++) {
      const kv = tokens[ti]!;
      const eqIdx = kv.indexOf('=');
      if (eqIdx <= 0) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'DSL_INVALID_OPTION',
          message: `Expected key=value option, got "${kv}"`,
        });
        continue;
      }
      const key = kv.slice(0, eqIdx).toLowerCase();
      const val = kv.slice(eqIdx + 1);
      if (key === 'id') {
        if (!val || !/^[A-Za-z0-9_.-]+$/.test(val)) {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_INVALID_OPTION',
            message: `Invalid command id "${val}"`,
          });
        } else {
          cmdId = val;
        }
      } else if (key === 'skill' && isMove) {
        resolvedSkillId = val;
      } else if (key === 'contact') {
        const lv = val.toLowerCase();
        if (lv === 'hit' || lv === 'first' || lv === 'first_valid_frame') {
          contactPolicy = CONTACT_POLICY.FirstValidFrame;
          contactFrame = undefined;
        } else if (lv === 'summon_only') {
          contactPolicy = CONTACT_POLICY.SummonOnly;
          contactFrame = undefined;
        } else if (lv === 'whiff' || lv === 'miss') {
          contactPolicy = CONTACT_POLICY.Whiff;
          contactFrame = undefined;
        } else {
          const fm = /^f?([0-9]+)$/i.exec(val);
          if (fm) {
            contactPolicy = CONTACT_POLICY.ExplicitFrame;
            contactFrame = Number(fm[1]);
          } else {
            diagnostics.push({
              line: lineNum,
              severity: 'error',
              code: 'DSL_INVALID_OPTION',
              message: `Invalid contact option "${val}" (use hit, whiff, summon_only, or F<frame>)`,
            });
          }
        }
      } else if (key === 'trigger') {
        const lv = val.toLowerCase();
        if (lv === 'pressed' || lv === 'press') trigger = 'Pressed';
        else if (lv === 'hold') trigger = 'Hold';
        else if (lv === 'released' || lv === 'release') trigger = 'Released';
        else {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_INVALID_OPTION',
            message: `Invalid trigger "${val}" (use pressed, hold, or released)`,
          });
        }
      } else if (key === 'target') {
        targetId = val;
      } else if (key === 'policy') {
        const lv = val.toLowerCase();
        if (lv === 'single') {
          targetPolicy = TARGET_POLICY.Single;
        } else if (lv === 'aoe' || lv === 'aoe_all') {
          targetPolicy = TARGET_POLICY.AoeAll;
        } else if (lv.startsWith('cleave')) {
          targetPolicy = TARGET_POLICY.CleaveN;
          const cm = /^cleave[:_]?([0-9]+)$/i.exec(lv);
          if (cm) cleaveCount = Math.max(1, Number(cm[1]));
        } else {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_INVALID_OPTION',
            message: `Invalid target policy "${val}" (use single, aoe, or cleave:<N>)`,
          });
        }
      } else if (key === 'cleave') {
        const n = Number(val);
        if (Number.isInteger(n) && n >= 1) {
          targetPolicy = TARGET_POLICY.CleaveN;
          cleaveCount = n;
        } else {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_INVALID_OPTION',
            message: `Invalid cleave count "${val}"`,
          });
        }
      } else if (['distance', 'horizontal', 'predefuse', 'sector'].includes(key)) {
        if (key === 'predefuse' && /^[01]$/.test(val)) branch.preDefuse = val === '1';
        else if (key === 'sector' && /^(Camera|Character):[0-3]$/.test(val))
          branch.moveSector = { mode: val.startsWith('Camera') ? 'Camera' : 'Character', index: Number(val.slice(-1)) };
        else if ((key === 'distance' || key === 'horizontal') && val && Number.isFinite(Number(val)) && Number(val) >= 0)
          branch[key === 'distance' ? 'distanceCm' : 'horizontalDistanceCm'] = Number(val);
        else diagnostics.push({ line: lineNum, severity: 'error', code: 'DSL_INVALID_OPTION', message: `Invalid ${key}` });
      } else if (key === 'crit') {
        if (/^[01-]{1,4096}$/.test(val)) critHits = val;
        else diagnostics.push({ line: lineNum, severity: 'error', code: 'DSL_INVALID_OPTION', message: 'Expected crit=101- (1, 0, -)' });
      } else if (key === 'hold') {
        const hm = /^([0-9]+(?:\.[0-9]+)?)(ms|s)?$/i.exec(val);
        if (hm) {
          const num = Number(hm[1]);
          holdDurationMs = hm[2]?.toLowerCase() === 's' ? num * 1000 : num;
        } else {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'DSL_INVALID_OPTION',
            message: `Invalid hold duration "${val}"`,
          });
        }
      } else {
        diagnostics.push({
          line: lineNum,
          severity: 'warning',
          code: 'DSL_INVALID_OPTION',
          message: `Unknown option "${key}=${val}"`,
        });
      }
    }

    if (seenCmdIds.has(cmdId)) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'DSL_DUPLICATE_COMMAND_ID',
        message: `Duplicate command id "${cmdId}"`,
      });
      continue;
    }
    seenCmdIds.add(cmdId);
    cmdLineById.set(cmdId, lineNum);
    lineToCommandId[lineNum] = cmdId;
    lastCmdId = cmdId;

    commands.push({
      id: cmdId,
      characterId: resolvedChar,
      ...(isMove ? { kind: 'move' as const } : {}),
      skillId: resolvedSkillId,
      ...(trigger !== undefined ? { trigger } : {}),
      anchor,
      contactPolicy,
      ...(contactFrame !== undefined ? { contactFrame } : {}),
      ...branch,
      ...(critHits ? { critHits } : {}),
      ...(holdDurationMs !== undefined ? { holdDurationMs } : {}),
      ...(targetId !== undefined ? { targetId } : {}),
      ...(targetPolicy !== undefined ? { targetPolicy } : {}),
      ...(cleaveCount !== undefined ? { cleaveCount } : {}),
    });
  }

  // Semantic post-pass: verify explicit relative anchor targets exist & detect cycles
  const cmdById = new Map(commands.map((c) => [c.id, c]));
  for (const cmd of commands) {
    if (cmd.anchor.type === 'relative' && !cmdById.has(cmd.anchor.afterCmdId)) {
      diagnostics.push({
        line: cmdLineById.get(cmd.id) ?? 1,
        severity: 'error',
        code: 'DSL_ORPHAN_RELATIVE_ANCHOR',
        message: `Command "${cmd.id}" anchors after unknown command "${cmd.anchor.afterCmdId}"`,
      });
    }
  }
  const color = new Map<string, 0 | 1 | 2>();
  const dfs = (id: string, stack: string[]): void => {
    const st = color.get(id) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      diagnostics.push({
        line: cmdLineById.get(id) ?? 1,
        severity: 'error',
        code: 'DSL_CYCLIC_ANCHOR',
        message: `Cyclic relative anchor involving "${id}" (${[...stack, id].join(' -> ')})`,
      });
      return;
    }
    color.set(id, 1);
    const c = cmdById.get(id);
    if (c && c.anchor.type === 'relative' && cmdById.has(c.anchor.afterCmdId)) {
      dfs(c.anchor.afterCmdId, [...stack, id]);
    }
    color.set(id, 2);
  };
  for (const cmd of commands) {
    if ((color.get(cmd.id) ?? 0) === 0) dfs(cmd.id, []);
  }

  const hasErrors = diagnostics.some((d) => d.severity === 'error');
  const nextScenario: CombatScenario = {
    ...baseScenario,
    commands,
    switchCommands: switchCommands.length > 0 ? switchCommands : undefined,
    enemyScript: enemyScript.length > 0 ? enemyScript : undefined,
  };

  return {
    ok: !hasErrors,
    scenario: hasErrors ? baseScenario : nextScenario,
    diagnostics,
    lineToCommandId,
  };
}
