/**
 * Silver Palace Combat Simulator — Victorian 4-Asset Player Warehouse Panel (Phase C3 -> V3.1)
 *
 * Pure browser IndexedDB multi-profile player box manager:
 * - Compact single-line profile bar with inline profile renaming, create/delete & JSON import/export
 * - Unified Mode Switch (Quick Estimate vs Exact Instances) & Global Initialization Caps
 *   (including real `suitItemLevel` 20/40/60/70 selector)
 * - 4 categorized Wiki-icon archive tabs with live ownership counts:
 *   Characters (21) · Motives (72) · Equipment & Epiphanies (16 Suits / 29 Epiphanies) · Catalysts (21)
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  PLAYER_BOX_SCHEMA_VERSION,
  clampBreakLevelForLevel,
  mergeScenarioIntoBox,
  normalizeSuitItemLevel,
  parsePlayerBoxProfileJson,
  seedExactInstancesFromQuickBox,
  serializePlayerBoxProfile,
  type OwnedCharacterEntry,
  type OwnedMotiveEntry,
  type PlayerBoxData,
  type PlayerBoxProfile,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { loadoutCatalogFromEntityCatalog } from '../catalogAdapters';
import type { CombatWorkbenchStore } from '../store';
import { BoxCatalystGrid } from './box/BoxCatalystGrid';
import { BoxCharacterGrid } from './box/BoxCharacterGrid';
import { BoxEquipmentGrid } from './box/BoxEquipmentGrid';
import { BoxMotiveGrid } from './box/BoxMotiveGrid';

type BoxAssetTab = 'chars' | 'motives' | 'equipment' | 'catalysts';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly profiles: readonly PlayerBoxProfile[];
  readonly activeProfile: PlayerBoxProfile;
  readonly onSelectProfile: (id: string) => void;
  readonly onSaveProfile: (profile: PlayerBoxProfile) => void;
  readonly onCreateProfile: () => void;
  readonly onDeleteProfile: (id: string) => void;
}

export function buildDefaultC0S1BoxFromCatalog(
  catalog: CombatSimEntityCatalog,
  caps?: {
    readonly charLevel?: number;
    readonly constellation?: number;
    readonly skillLevel?: number;
    readonly motiveRefine?: number;
    readonly suitRarity?: 3 | 4 | 5;
    readonly suitLevel?: number;
    readonly maxPower?: number;
  },
): PlayerBoxData {
  const lv = Math.max(1, Math.min(80, Math.round(caps?.charLevel ?? 80)));
  const brk = clampBreakLevelForLevel(lv, 6, 'character');
  const cons = Math.max(0, Math.min(6, Math.round(caps?.constellation ?? 0)));
  const sk = Math.max(1, Math.min(10, Math.round(caps?.skillLevel ?? 6)));
  const mRef = Math.max(1, Math.min(5, Math.round(caps?.motiveRefine ?? 1)));
  const sRar = caps?.suitRarity ?? 5;
  const sLv = normalizeSuitItemLevel(caps?.suitLevel ?? 70);

  const characters: Record<string, OwnedCharacterEntry> = {};
  const motives: Record<string, OwnedMotiveEntry> = {};
  for (const ch of catalog.characters) {
    characters[ch.characterId] = {
      characterId: ch.characterId,
      owned: true,
      level: lv,
      breakLevel: brk,
      constellation: cons,
      skillLevels: { basic: sk, skill: sk, ult: sk, chain: sk },
      passiveUnlocked: true,
      talentNodeCount: 12,
    };
    for (const m of ch.motives) {
      if (!motives[String(m.motiveId)]) {
        motives[String(m.motiveId)] = {
          motiveId: m.motiveId,
          owned: true,
          count: 1,
          level: lv,
          breakLevel: Math.min(brk, m.maxBreakLevel),
          refineLevel: Math.min(mRef, m.maxRefineLevel),
        };
      }
    }
  }

  const ownedSuitIds = catalog.equipment.suits.map((su) => su.suitId);
  const ownedMainEquipIds = catalog.equipment.mainGroups
    .map((g) => g.variants[sRar]?.equipId ?? Object.values(g.variants)[0]?.equipId)
    .filter((id): id is number => typeof id === 'number');
  const preferredEnchantIds = catalog.equipment.enchants.slice(0, 4).map((e) => e.enchantId);
  const ownedCatalystIds = catalog.reactor.catalysts.map((c) => c.id);

  return {
    schemaVersion: PLAYER_BOX_SCHEMA_VERSION,
    mode: 'quick',
    characters,
    motives,
    quickEquip: {
      ownedSuitIds,
      suitRarity: sRar,
      suitItemLevel: sLv,
      suitRefineLevel: 3,
      ownedMainEquipIds,
      mainRarity: sRar,
      mainRefineLevel: 3,
      enchantLevel: 2,
      preferredEnchantIds,
    },
    ownedCatalystIds,
    reactorMaxTeamPower: caps?.maxPower ?? DEFAULT_REACTOR_MAX_TEAM_POWER,
    exactMotives: [],
    exactSubGears: [],
    exactMainGears: [],
  };
}

export function PlayerBoxPanel({
  store,
  catalog,
  profiles,
  activeProfile,
  onSelectProfile,
  onSaveProfile,
  onCreateProfile,
  onDeleteProfile,
}: Props) {
  const s = store.strings.value;
  const locale = store.locale.value;
  const sc = store.scenario.value;
  const fileRef = useRef<HTMLInputElement>(null);

  const [assetTab, setAssetTab] = useState<BoxAssetTab>('chars');
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeProfile.name);
  const [capLv, setCapLv] = useState<number>(80);
  const [capConst, setCapConst] = useState<number>(0);
  const [capSkill, setCapSkill] = useState<number>(6);
  const [capMotRef, setCapMotRef] = useState<number>(1);
  const [capSuitStar, setCapSuitStar] = useState<3 | 4 | 5>(5);
  const [capSuitLv, setCapSuitLv] = useState<20 | 40 | 60 | 70>(70);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  useEffect(() => {
    setRenaming(false);
    setRenameDraft(activeProfile.name);
  }, [activeProfile.id, activeProfile.name]);

  const box = activeProfile.box;
  const ownedCharCount = Object.values(box.characters).filter((c) => c.owned).length;
  const ownedMotiveCount =
    box.mode === 'exact'
      ? box.exactMotives.length
      : Object.values(box.motives).filter((m) => m.owned).length;
  const totalUniqueMotives = (() => {
    const seen = new Set<number>();
    for (const ch of catalog.characters) for (const m of ch.motives) seen.add(m.motiveId);
    return seen.size;
  })();
  const ownedEquipCount =
    box.mode === 'exact'
      ? box.exactMainGears.length + box.exactSubGears.length
      : box.quickEquip.ownedSuitIds.length;
  const ownedCatCount = box.ownedCatalystIds.length;

  const commitBox = (nextBox: PlayerBoxData) => {
    setImportNotice(null);
    const { legacyMissingFields: _drop, ...cleanBox } = nextBox;
    onSaveProfile({
      ...activeProfile,
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      box: cleanBox,
    });
  };

  const commitRename = () => {
    const trimmed = renameDraft.trim();
    setRenaming(false);
    if (!trimmed || trimmed === activeProfile.name) {
      setRenameDraft(activeProfile.name);
      return;
    }
    onSaveProfile({
      ...activeProfile,
      name: trimmed,
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
  };

  const handleInitC0S1 = () => {
    const fresh = buildDefaultC0S1BoxFromCatalog(catalog, {
      charLevel: capLv,
      constellation: capConst,
      skillLevel: capSkill,
      motiveRefine: capMotRef,
      suitRarity: capSuitStar,
      suitLevel: capSuitLv,
      maxPower: box.reactorMaxTeamPower,
    });
    commitBox({ ...fresh, mode: box.mode });
  };

  const handleSyncFromSquad = () => {
    if (!sc) return;
    commitBox(mergeScenarioIntoBox(box, sc));
  };

  const handleSeedExact = () => {
    const lCat = loadoutCatalogFromEntityCatalog(catalog, locale);
    commitBox(seedExactInstancesFromQuickBox(box, lCat));
  };

  const handleExport = () => {
    const text = serializePlayerBoxProfile(activeProfile);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sp-player-box-${activeProfile.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    setImportError(null);
    setImportNotice(null);
    const raw = await file.text();
    const res = parsePlayerBoxProfileJson(raw);
    if (!res.ok || !res.profile) {
      setImportError(s.boxImportErrorFmt.replace('{err}', res.error ?? s.boxUnknownError));
      return;
    }
    if (res.legacyMissingFields.length > 0) {
      setImportNotice(
        s.boxLegacyImportNoticeFmt.replace('{fields}', res.legacyMissingFields.join(', ')),
      );
    }
    onSaveProfile(res.profile);
    onSelectProfile(res.profile.id);
  };

  const updateCharEntry = (cid: string, patch: Partial<OwnedCharacterEntry>) => {
    const prev = box.characters[cid] ?? {
      characterId: cid,
      owned: false,
      level: capLv,
      breakLevel: clampBreakLevelForLevel(capLv, 6, 'character'),
      constellation: capConst,
      skillLevels: { basic: capSkill, skill: capSkill, ult: capSkill, chain: capSkill },
      passiveUnlocked: true,
      talentNodeCount: 12,
    };
    const nextLv = patch.level ?? prev.level;
    commitBox({
      ...box,
      characters: {
        ...box.characters,
        [cid]: {
          ...prev,
          ...patch,
          breakLevel: clampBreakLevelForLevel(nextLv, prev.breakLevel, 'character'),
        },
      },
    });
  };

  const handleBulkCharsOwned = (cids: readonly string[], owned: boolean) => {
    const nextChars = { ...box.characters };
    for (const cid of cids) {
      const prev = nextChars[cid] ?? {
        characterId: cid,
        owned: false,
        level: capLv,
        breakLevel: clampBreakLevelForLevel(capLv, 6, 'character'),
        constellation: capConst,
        skillLevels: { basic: capSkill, skill: capSkill, ult: capSkill, chain: capSkill },
        passiveUnlocked: true,
        talentNodeCount: 12,
      };
      nextChars[cid] = { ...prev, owned };
    }
    commitBox({ ...box, characters: nextChars });
  };

  return (
    <div class="csim-stack" data-testid="player-box-panel">
      {/* Single-Line Compact Profile & JSON Bar */}
      <div class="csim-subcard csim-toolbar-card csim-row-between csim-wrap">
        <div class="csim-row-gap csim-wrap">
          <label class="csim-inline-field">
            <span>{s.boxProfileLabel}</span>
            {!renaming ? (
              <select
                class="csim-select"
                value={activeProfile.id}
                data-testid="box-profile-select"
                onChange={(e) => onSelectProfile((e.target as HTMLSelectElement).value)}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                class="csim-warehouse-input csim-box-rename-input"
                value={renameDraft}
                data-testid="box-rename-input"
                onInput={(e) => setRenameDraft((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  else if (e.key === 'Escape') {
                    setRenaming(false);
                    setRenameDraft(activeProfile.name);
                  }
                }}
              />
            )}
          </label>
          {!renaming ? (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              data-testid="box-rename-btn"
              onClick={() => {
                setRenameDraft(activeProfile.name);
                setRenaming(true);
              }}
            >
              {s.boxRenameProfileBtn}
            </button>
          ) : (
            <button
              type="button"
              class="csim-btn csim-btn--brass csim-btn--xs"
              data-testid="box-rename-save-btn"
              onClick={commitRename}
            >
              {s.boxRenameSaveBtn}
            </button>
          )}
          <button type="button" class="csim-btn csim-btn--xs" onClick={onCreateProfile}>
            + {s.boxNewProfileBtn}
          </button>
          {profiles.length > 1 && (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              onClick={() => onDeleteProfile(activeProfile.id)}
            >
              {s.boxDeleteProfileBtn}
            </button>
          )}
        </div>

        <div class="csim-row-gap csim-wrap">
          <button type="button" class="csim-btn csim-btn--xs" onClick={handleExport}>
            {s.boxExportBtn}
          </button>
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            onClick={() => fileRef.current?.click()}
          >
            {s.boxImportBtn}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              if (f) void handleImportFile(f);
            }}
          />
        </div>
      </div>

      {importError && (
        <div class="csim-callout csim-callout--err" role="alert">
          {importError}
        </div>
      )}
      {importNotice && (
        <div class="csim-callout csim-callout--warn" role="status" data-testid="box-legacy-import-notice">
          {importNotice}
        </div>
      )}

      {/* Mode Switch, Global Init Caps & Actions */}
      <div class="csim-subcard csim-stack csim-stack--tight">
        <div class="csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap">
            <button
              type="button"
              class={`csim-pill ${box.mode === 'quick' ? 'is-active' : ''}`}
              data-testid="box-mode-quick"
              onClick={() => commitBox({ ...box, mode: 'quick' })}
            >
              {s.boxModeQuick}
            </button>
            <button
              type="button"
              class={`csim-pill ${box.mode === 'exact' ? 'is-active' : ''}`}
              data-testid="box-mode-exact"
              onClick={() => commitBox({ ...box, mode: 'exact' })}
            >
              {s.boxModeExact}
            </button>
          </div>
          <span class="csim-mono csim-muted csim-subtext" data-testid="box-owned-summary">
            {s.boxOwnedCountFmt
              .replace('{chars}', String(ownedCharCount))
              .replace('{motives}', String(ownedMotiveCount))
              .replace('{cats}', String(ownedCatCount))}
          </span>
        </div>

        <div class="csim-row-gap csim-wrap">
          <label class="csim-inline-field">
            <span>{s.boxCapLevel}</span>
            <input
              type="number"
              min={1}
              max={80}
              value={capLv}
              class="csim-input-sm csim-mono"
              onInput={(e) => setCapLv(Math.max(1, Math.min(80, Number((e.target as HTMLInputElement).value) || 80)))}
            />
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapConst}</span>
            <input
              type="number"
              min={0}
              max={6}
              value={capConst}
              class="csim-input-sm csim-mono"
              onInput={(e) => setCapConst(Math.max(0, Math.min(6, Number((e.target as HTMLInputElement).value) || 0)))}
            />
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapSkill}</span>
            <input
              type="number"
              min={1}
              max={10}
              value={capSkill}
              class="csim-input-sm csim-mono"
              onInput={(e) => setCapSkill(Math.max(1, Math.min(10, Number((e.target as HTMLInputElement).value) || 6)))}
            />
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapMotiveRef}</span>
            <input
              type="number"
              min={1}
              max={5}
              value={capMotRef}
              class="csim-input-sm csim-mono"
              onInput={(e) => setCapMotRef(Math.max(1, Math.min(5, Number((e.target as HTMLInputElement).value) || 1)))}
            />
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapSuitStar}</span>
            <select
              class="csim-select csim-select--xs"
              value={capSuitStar}
              onChange={(e) => setCapSuitStar(Number((e.target as HTMLSelectElement).value) as 3 | 4 | 5)}
            >
              <option value={5}>5★</option>
              <option value={4}>4★</option>
              <option value={3}>3★</option>
            </select>
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapSuitLv}</span>
            <select
              class="csim-select csim-select--xs"
              value={capSuitLv}
              onChange={(e) =>
                setCapSuitLv(normalizeSuitItemLevel(Number((e.target as HTMLSelectElement).value)))
              }
            >
              <option value={70}>Lv.70</option>
              <option value={60}>Lv.60</option>
              <option value={40}>Lv.40</option>
              <option value={20}>Lv.20</option>
            </select>
          </label>
          <label class="csim-inline-field">
            <span>{s.boxCapPower}</span>
            <input
              type="number"
              min={0}
              max={28}
              value={box.reactorMaxTeamPower}
              class="csim-input-sm csim-mono"
              onInput={(e) =>
                commitBox({
                  ...box,
                  reactorMaxTeamPower: Math.max(0, Math.min(28, Number((e.target as HTMLInputElement).value) || 0)),
                })
              }
            />
          </label>
        </div>

        <div class="csim-row-gap csim-wrap">
          <button
            type="button"
            class="csim-btn csim-btn--xs csim-btn--brass"
            data-testid="box-init-c0s1-btn"
            onClick={handleInitC0S1}
          >
            {s.boxInitC0S1Btn}
          </button>
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            data-testid="box-sync-squad-btn"
            onClick={handleSyncFromSquad}
          >
            {s.boxImportSquadBtn}
          </button>
          {box.mode === 'exact' && (
            <button
              type="button"
              class="csim-btn csim-btn--xs"
              data-testid="box-seed-exact-btn"
              onClick={handleSeedExact}
            >
              {s.boxSeedExactBtn}
            </button>
          )}
        </div>
      </div>

      {/* Exact Mode Summary Ribbon (always visible in Exact Mode for instant visibility & cross-tab jump) */}
      {box.mode === 'exact' && (
        <div
          class="csim-subcard csim-toolbar-card csim-box-exact-ribbon"
          data-testid="box-exact-section"
        >
          <span class="csim-subtext">
            <strong>{s.boxModeExact}</strong> ·{' '}
            <span class="csim-mono">
              {s.boxTabMotives} {box.exactMotives.length} · {s.boxExactMainsHeading}{' '}
              {box.exactMainGears.length} · {s.boxExactSubsHeading} {box.exactSubGears.length}
            </span>
          </span>
          <div class="csim-row-gap csim-wrap">
            {assetTab !== 'motives' && (
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                onClick={() => setAssetTab('motives')}
              >
                {s.boxTabMotives} →
              </button>
            )}
            {assetTab !== 'equipment' && (
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--xs"
                onClick={() => setAssetTab('equipment')}
              >
                {s.boxTabEquipment} →
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4-Asset Categorized Warehouse Tabs */}
      <div class="csim-box-asset-tabs" role="tablist" data-testid="box-asset-tabs">
        {(
          [
            ['chars', s.boxTabChars, `${ownedCharCount}/${catalog.characters.length}`],
            [
              'motives',
              s.boxTabMotives,
              box.mode === 'exact'
                ? `${box.exactMotives.length}`
                : `${ownedMotiveCount}/${totalUniqueMotives}`,
            ],
            [
              'equipment',
              s.boxTabEquipment,
              box.mode === 'exact'
                ? `${ownedEquipCount}`
                : `${box.quickEquip.ownedSuitIds.length}/${catalog.equipment.suits.length}`,
            ],
            ['catalysts', s.boxTabCatalysts, `${ownedCatCount}/${catalog.reactor.catalysts.length}`],
          ] as const
        ).map(([tabId, label, countText]) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            aria-selected={assetTab === tabId}
            class={`csim-box-asset-tab ${assetTab === tabId ? 'is-active' : ''}`}
            data-testid={`box-asset-tab-${tabId}`}
            onClick={() => setAssetTab(tabId)}
          >
            <span>{label}</span>
            <span class="csim-mono csim-box-asset-tab__count">{countText}</span>
          </button>
        ))}
      </div>

      {/* Active Asset Category View */}
      {assetTab === 'chars' && (
        <BoxCharacterGrid
          catalog={catalog}
          box={box}
          locale={locale}
          s={s}
          capSkill={capSkill}
          onUpdateChar={updateCharEntry}
          onBulkOwned={handleBulkCharsOwned}
        />
      )}
      {assetTab === 'motives' && (
        <BoxMotiveGrid
          catalog={catalog}
          box={box}
          locale={locale}
          s={s}
          capLv={capLv}
          capMotRef={capMotRef}
          onCommitBox={commitBox}
        />
      )}
      {assetTab === 'equipment' && (
        <BoxEquipmentGrid
          catalog={catalog}
          box={box}
          locale={locale}
          s={s}
          capSuitStar={capSuitStar}
          capSuitLv={capSuitLv}
          onCommitBox={commitBox}
        />
      )}
      {assetTab === 'catalysts' && (
        <BoxCatalystGrid
          catalog={catalog}
          box={box}
          locale={locale}
          s={s}
          onCommitBox={commitBox}
        />
      )}
    </div>
  );
}
