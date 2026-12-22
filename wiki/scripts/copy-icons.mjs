// Build-time unified WebP icon & visual asset pipeline:
// - Scans active WikiOutput/*.json using the same entity filters as src/data/*.ts (no dead/unreleased icons)
// - Converts all referenced icons from ../../UI/Common/Atlas/Icon/ into public/icons/**/*.webp
// - Emits high-res *-full.webp (q=90) alongside display WebP for the 5 large artwork prefixes (Lightbox)
// - Emits brand emblem WebP (public/brand/silver-emblem.webp), favicon PNG, and curated cityscape WebPs
// - Prunes stale/legacy PNGs & unreferenced icons from public/icons/ and retires public/icons-opt/ & public/logo.png
// - In CI (without local UI/ folder), skips cleanly and consumes committed public/icons/**/*.webp
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const outputDir = path.join(projectRoot, 'WikiOutput');
const iconRoot = path.join(projectRoot, 'Data', 'UI', 'Common', 'Atlas', 'Icon');
const spritesRoot = path.join(projectRoot, 'Data', 'UI', 'Common', 'Atlas', 'Sprites');
const atlasRoot = path.join(projectRoot, 'Data', 'UI', 'Common', 'Atlas');
const constellationArtRoot = path.join(
  projectRoot,
  'Data',
  'ArtRes',
  'SeqRes',
  'Chapter001',
  'AssetRes',
  'EnvRes',
  'CharacterShow',
  'ConstellationStarTexture',
);
const publicRoot = path.join(wikiRoot, 'public');
const publicIconDir = path.join(wikiRoot, 'public', 'icons');
const publicOptDir = path.join(wikiRoot, 'public', 'icons-opt');
const publicBrandDir = path.join(wikiRoot, 'public', 'brand');
const publicArtDir = path.join(wikiRoot, 'public', 'art');

if (!existsSync(iconRoot)) {
  console.log('[copy-icons] 图标源 UI/ 不存在（CI 环境），使用已提交的静态 WebP 资源，跳过转换。');
  process.exit(0);
}

const force = process.argv.includes('--force');

function normalizeUeIcon(p) {
  if (!p || !p.startsWith('/Game/')) return null;
  let normalized = p.replace('/Game/', '');
  if (normalized.startsWith('UI/Common/Atlas/Icon/')) {
    normalized = normalized.slice('UI/Common/Atlas/Icon/'.length);
  }
  return '/icons/' + normalized.split('.')[0] + '.png';
}

function walkStrings(value, collect, includeUePaths = false) {
  if (typeof value === 'string') {
    if (value.startsWith('/icons/')) {
      collect.add(value);
    } else if (includeUePaths && value.startsWith('/Game/UI/Common/Atlas/Icon/')) {
      const norm = normalizeUeIcon(value);
      if (norm) collect.add(norm);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) walkStrings(entry, collect, includeUePaths);
    return;
  }
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) walkStrings(entry, collect, includeUePaths);
  }
}

function readOutputJson(filename) {
  const full = path.join(outputDir, filename);
  if (!existsSync(full)) return null;
  return JSON.parse(readFileSync(full, 'utf-8'));
}

// Collect icons strictly from active WikiOutput JSONs matching src/data/*.ts entity filters.
const icons = new Set();

const plainJsonFiles = [
  { file: 'abyss_wiki_data.json', ue: true },
  { file: 'achievements.json', ue: false },
  { file: 'attribute_parse_rules.json', ue: false },
  { file: 'city_affairs.json', ue: false },
  { file: 'commissions.json', ue: false },
  { file: 'dungeons_wiki_data.json', ue: true },
  { file: 'equipment.json', ue: false },
  { file: 'hotel.json', ue: false },
  { file: 'memory_vault.json', ue: false },
  { file: 'reactor.json', ue: false },
  { file: 'sparrow_mail.json', ue: false },
  { file: 'tutorials.json', ue: false },
  { file: 'wantedposterbless.json', ue: false },
  { file: 'wantedposterrelic.json', ue: false },
  { file: 'wpgem.json', ue: false },
];

for (const { file, ue } of plainJsonFiles) {
  const data = readOutputJson(file);
  if (data) walkStrings(data, icons, ue);
}

// Filtered loaders matching src/data/{characters,motives,enemies,items}.ts
const charactersJson = readOutputJson('characters.json');
if (charactersJson) {
  walkStrings(
    {
      ...charactersJson,
      characters: (charactersJson.characters ?? []).filter((c) => (c.skills ?? []).length > 0),
    },
    icons,
  );
}

const motivesJson = readOutputJson('motives.json');
if (motivesJson) {
  walkStrings(
    {
      ...motivesJson,
      motives: (motivesJson.motives ?? []).filter((m) => (m.Name?.zh || '').trim()),
    },
    icons,
  );
}

const enemiesJson = readOutputJson('enemies.json');
if (enemiesJson) {
  walkStrings(
    {
      ...enemiesJson,
      enemies: (enemiesJson.enemies ?? []).filter((e) => {
        const name = (e.names?.zh || '').trim();
        return Boolean(name && e.icon && name !== '临时怪物名称' && !name.startsWith('Ext_'));
      }),
    },
    icons,
  );
}

const itemsJson = readOutputJson('items.json');
if (itemsJson) {
  walkStrings(
    {
      ...itemsJson,
      items: (itemsJson.items ?? []).filter((i) => (i.names?.zh || '').trim() !== '作废'),
    },
    icons,
  );
}

// Hardcoded UI / title / rarity background / generic element icons referenced by templates & CSS
const hardcodedIcons = [
  ['Title/icon_title_role.png', 'Title/icon_title_role.png'],
  ['Title/icon_title_bag.png', 'Title/icon_title_bag.png'],
  ['Title/icon_title_Rewatch.png', 'Title/icon_title_Rewatch.png'],
  ['Title/icon_title_HilbertHotel.png', 'Title/icon_title_HilbertHotel.png'],
  ['Title/T_Title_Thought_Experiment.png', 'Title/T_Title_Thought_Experiment.png'],
  ['Title/icon_title_achievement.png', 'Title/icon_title_achievement.png'],
  ['Title/icon_title_commision.png', 'Title/icon_title_commision.png'],
  ['Title/icon_title_Experience.png', 'Title/icon_title_Experience.png'],
  ['Title/icon_title_tutorial.png', 'Title/icon_title_tutorial.png'],
  ['Title/icon_title_IntelligenceCenter.png', 'Title/icon_title_IntelligenceCenter.png'],
  ['Title/icon_title_gem.png', 'Title/icon_title_gem.png'],
  ['Title/icon_title_MemoryPalace.png', 'Title/icon_title_MemoryPalace.png'],
  ['Title/icon_title_affinity.png', 'Title/icon_title_affinity.png'],
  ['Title/icon_title_Carrier_Pigeon.png', 'Title/icon_title_Carrier_Pigeon.png'],
  ['Title/T_Title_Character_Constellation.png', 'Title/T_Title_Character_Constellation.png'],
  ['Menu/icon_menu_tutorial.png', 'Menu/icon_menu_tutorial.png'],
  ['Sprites/CommonSubModule/LetterUI/T_LetterUI_Img_Sealing_Wax.png', 'sprites/CommonSubModule/LetterUI/T_LetterUI_Img_Sealing_Wax.png'],
  ['Sprites/CommonSubModule/LetterUI/T_LetterUI_Stamp_01.png', 'sprites/CommonSubModule/LetterUI/T_LetterUI_Stamp_01.png'],
  ['Sprites/CommonSubModule/CharacterShow/Tab/icon_role_nengli_01.png', 'sprites/CommonSubModule/CharacterShow/Tab/icon_role_nengli_01.png'],
  ['Sprites/CommonSubModule/CharacterShow/Tab/icon_role_zhuanwu_01.png', 'sprites/CommonSubModule/CharacterShow/Tab/icon_role_zhuanwu_01.png'],
  ['ItemBg/Mini/bg_com_daojudi_mini_01.png', 'ItemBg/Mini/bg_com_daojudi_mini_01.png'],
  ['ItemBg/Mini/bg_com_daojudi_mini_02.png', 'ItemBg/Mini/bg_com_daojudi_mini_02.png'],
  ['ItemBg/Mini/bg_com_daojudi_mini_03.png', 'ItemBg/Mini/bg_com_daojudi_mini_03.png'],
  ['ItemBg/Mini/bg_com_daojudi_mini_04.png', 'ItemBg/Mini/bg_com_daojudi_mini_04.png'],
  ['ItemBg/Mini/bg_com_daojudi_mini_05.png', 'ItemBg/Mini/bg_com_daojudi_mini_05.png'],
  ['Character/CharacterElement/icon_character_element_tongyong.png', 'Character/CharacterElement/icon_character_element_tongyong.png'],
];

for (const [, destRel] of hardcodedIcons) {
  icons.add('/icons/' + destRel);
}

// Index all PNGs under the Icon root by filename for basename fallback.
const iconIndex = new Map();
function indexPngs(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      indexPngs(full);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.png') && !iconIndex.has(entry.name)) {
      iconIndex.set(entry.name, full);
    }
  }
}
indexPngs(iconRoot);

const hardcodedSourceMap = new Map();
for (const [srcRel, destRel] of hardcodedIcons) {
  const source = srcRel.startsWith('Sprites/')
    ? path.join(spritesRoot, srcRel.slice('Sprites/'.length))
    : path.join(iconRoot, srcRel);
  hardcodedSourceMap.set(destRel, source);
}

function resolveIconSource(rel) {
  const hc = hardcodedSourceMap.get(rel);
  if (hc && existsSync(hc)) return hc;
  if (rel.startsWith('ConstellationArt/')) {
    const fromConstellationArt = path.join(constellationArtRoot, rel.slice('ConstellationArt/'.length));
    return existsSync(fromConstellationArt) ? fromConstellationArt : null;
  }
  const direct = path.join(iconRoot, rel);
  if (existsSync(direct)) return direct;
  if (rel.startsWith('sprites/')) {
    const fromSprites = path.join(spritesRoot, rel.slice('sprites/'.length));
    if (existsSync(fromSprites)) return fromSprites;
  } else if (rel.startsWith('UI/Common/Atlas/')) {
    const fromAtlas = path.join(atlasRoot, rel.slice('UI/Common/Atlas/'.length));
    if (existsSync(fromAtlas)) return fromAtlas;
  }
  return iconIndex.get(path.basename(rel)) ?? null;
}

// Build exact case-sensitive set of existing files under public/icons/ so Windows NTFS case mismatches are detected & replaced.
const existingPublicIcons = new Set();
function indexExistingIcons(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) indexExistingIcons(full);
    else if (entry.isFile()) existingPublicIcons.add(path.resolve(full));
  }
}
indexExistingIcons(publicIconDir);

function isFresh(src, dest) {
  const absDest = path.resolve(dest);
  if (force || !existsSync(absDest)) return false;
  // On case-insensitive filesystems (Windows), ensure exact filename & directory casing matches!
  if (absDest.startsWith(path.resolve(publicIconDir) + path.sep) && !existingPublicIcons.has(absDest)) {
    return false;
  }
  const sStat = statSync(src);
  const dStat = statSync(absDest);
  if (dStat.size <= 0) return false;
  return dStat.mtimeMs >= sStat.mtimeMs;
}

// Tiered WebP encoding policy — keep FULL_ART_PREFIXES strictly aligned with src/data/paths.ts -> FULL_ART_PREFIXES!
const DISPLAY_RULES = [
  // 9 large artwork prefixes (emit both display WebP and high-res *-full.webp for Lightbox)
  { prefix: 'Character/Bg/', maxWidth: 1600, quality: 84, alpha: false, full: { maxWidth: 1920, quality: 90, alpha: false } },
  { prefix: 'Character/GachaResultCharacter/', maxWidth: 960, quality: 86, alpha: true, full: { maxWidth: 1920, quality: 90, alpha: true } },
  { prefix: 'Character/GachaResultCharacter_New/', maxWidth: 420, quality: 84, alpha: true, full: { maxWidth: 1440, quality: 90, alpha: true } },
  { prefix: 'Character/TransparentIllustration/', maxWidth: 960, quality: 86, alpha: true, full: { maxWidth: 1920, quality: 90, alpha: true } },
  { prefix: 'Character/CharacterWeapon_Middle/', maxWidth: 560, quality: 82, alpha: false, full: { maxWidth: 1440, quality: 90, alpha: false } },
  { prefix: 'Character/GachaResultWeapon_BG/', maxWidth: 484, quality: 84, alpha: true, full: { maxWidth: 1440, quality: 90, alpha: true } },
  { prefix: 'AffinityUI/Photo/', maxWidth: 960, quality: 86, alpha: false, full: { maxWidth: 1280, quality: 92, alpha: false } },
  { prefix: 'AffinityUI/OutDoor/T_AffinityUI_OutDoor_CG_', maxWidth: 960, quality: 84, alpha: false, full: { maxWidth: 1920, quality: 90, alpha: false } },
  { prefix: 'ConstellationArt/', maxDim: 512, quality: 86, alpha: true, full: { maxWidth: 1024, quality: 90, alpha: true } },
  // Medium artwork & scene backdrops
  { prefix: 'sprites/CommonSubModule/SubModule_AffinityUI/Date/', maxDim: 720, quality: 86, alpha: false },
  { prefix: 'Character/SkinDisplayIcon/', maxDim: null, quality: 88, alpha: true },
  { prefix: 'Team/CharacterHead/', maxWidth: 320, quality: 85, alpha: true },
  { prefix: 'Character/CharacterBust_HUD/', maxWidth: 320, quality: 85, alpha: true },
  { prefix: 'EnemyBust/', maxWidth: 480, quality: 86, alpha: true },
  { prefix: 'GameDungeonBG/', maxWidth: 1920, quality: 84, alpha: false },
  // 教程百科原配图（101/122 张含透明圆角，必须保留 alpha 通道，保留至 1280px 清晰小字）
  { prefix: 'BeginnerSteer_image/', maxWidth: 1280, quality: 86, alpha: true },
  { prefix: 'CompendiumUI/', maxWidth: 960, quality: 86, alpha: true },
  // Mid-size artwork icons
  { prefix: 'sprites/CommonSubModule/MapUI/HorseMap/', maxWidth: 960, quality: 86, alpha: true },
  { prefix: 'sprites/CommonSubModule/RealEstate/RealEstate_Icon/', maxWidth: 720, quality: 86, alpha: true },
  { prefix: 'HorseRace/RaceTrack/', maxWidth: 960, quality: 86, alpha: true },
  { prefix: 'HorseRace/RaceMap/', maxWidth: 960, quality: 86, alpha: true },
  { prefix: 'HorseRace/StartRaceIcon/', maxWidth: 720, quality: 86, alpha: true },
  { prefix: 'HorseRace/CompleteRaceIcon/', maxWidth: 720, quality: 86, alpha: true },
  { prefix: 'IntelligenceCenter/IntelCenterGmae/', maxWidth: 720, quality: 86, alpha: true },
  { prefix: 'Balatro/JokerCards/', maxWidth: 384, quality: 86, alpha: true },
  { prefix: 'Balatro/TarotCards/', maxWidth: 384, quality: 86, alpha: true },
  { prefix: 'Balatro/PlanetCards/', maxWidth: 384, quality: 86, alpha: true },
  { prefix: 'Balatro/Buff/', maxWidth: 384, quality: 86, alpha: true },
  { prefix: 'Balatro/CardBack/', maxWidth: 384, quality: 86, alpha: true },
  { prefix: 'Balatro/HandExplanation/', maxWidth: 720, quality: 88, alpha: true },
  { prefix: 'Constellation/', maxDim: 512, quality: 85, alpha: true },
  { prefix: 'SilverCreature/', maxDim: 512, quality: 85, alpha: true },
  { prefix: 'AbyssEntrance/', maxDim: 512, quality: 85, alpha: true },
  { prefix: 'Character/CharacterPortrait/', maxDim: 512, quality: 85, alpha: true },
  // Crisp small UI / CSS mask / line-art icons (keep original dimensions, high quality alpha)
  { prefix: 'Title/', maxDim: null, quality: 92, alpha: true },
  { prefix: 'ItemBg/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'sprites/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'DetectiveGuide/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'Navigation_Hud/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'UI/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'Character/CharacterElement/', maxDim: null, quality: 90, alpha: true },
  { prefix: 'Character/CharacterIdentity/', maxDim: null, quality: 90, alpha: true },
];

function ruleForRel(rel) {
  for (const rule of DISPLAY_RULES) {
    if (rel.startsWith(rule.prefix)) return rule;
  }
  // Root-level attribute icons (e.g. T_Attribute_*.png, icon_attribute_*.png) -> keep original small size
  if (!rel.includes('/')) {
    return { maxDim: null, quality: 90, alpha: true };
  }
  // Default for Item_L, Item_Food, Enemy, Gem, WantedPoster, CharacterHead/Bust/Weapon/Equipment/Ability, Achievement, AffinityUI
  return { maxDim: 256, quality: 84, alpha: true };
}

function toWebpRel(rel) {
  return rel.replace(/\.(png|jpe?g)$/i, '.webp');
}

function toFullWebpRel(rel) {
  return rel.replace(/\.(png|jpe?g)$/i, '-full.webp');
}

const imageJobs = [];
const expectedIconFiles = new Set();
let cached = 0;
let missing = 0;
const missingIcons = [];

for (const icon of [...icons].sort()) {
  const rel = icon.slice('/icons/'.length);
  const srcRel = rel.startsWith('GameDungeonBG/') ? rel.replace(/\.jpg$/i, '.png') : rel;
  const source = resolveIconSource(srcRel);
  const rule = ruleForRel(rel);
  const displayDest = path.join(publicIconDir, toWebpRel(rel));
  expectedIconFiles.add(path.resolve(displayDest));

  if (source) {
    if (isFresh(source, displayDest)) {
      cached += 1;
    } else {
      imageJobs.push({
        mode: 'webp',
        src: source,
        dest: displayDest,
        maxWidth: rule.maxWidth ?? null,
        maxDim: rule.maxDim ?? null,
        quality: rule.quality ?? 84,
        alpha: rule.alpha ?? true,
      });
    }

    if (rule.full) {
      const fullDest = path.join(publicIconDir, toFullWebpRel(rel));
      expectedIconFiles.add(path.resolve(fullDest));
      if (isFresh(source, fullDest)) {
        cached += 1;
      } else {
        imageJobs.push({
          mode: 'webp',
          src: source,
          dest: fullDest,
          maxWidth: rule.full.maxWidth ?? null,
          maxDim: null,
          quality: rule.full.quality ?? 90,
          alpha: rule.full.alpha ?? true,
        });
      }
    }
  } else {
    missing += 1;
    missingIcons.push(icon);
    if (!existsSync(displayDest)) {
      imageJobs.push({ mode: 'placeholder', dest: displayDest, size: 128 });
    }
    if (rule.full) {
      const fullDest = path.join(publicIconDir, toFullWebpRel(rel));
      expectedIconFiles.add(path.resolve(fullDest));
      if (!existsSync(fullDest)) {
        imageJobs.push({ mode: 'placeholder', dest: fullDest, size: 128 });
      }
    }
  }
}

// 1. Brand emblem WebP & 64x64 favicon PNG from official Silveria spire emblem
const emblemSource = path.join(iconRoot, 'BigMap', 'icon_map_silverlogo.png');
if (existsSync(emblemSource)) {
  const emblemDest = path.join(publicBrandDir, 'silver-emblem.webp');
  const faviconDest = path.join(publicBrandDir, 'favicon.png');
  if (!isFresh(emblemSource, emblemDest)) {
    imageJobs.push({ mode: 'webp', src: emblemSource, dest: emblemDest, maxHeight: 512, quality: 90, alpha: true });
  }
  if (!isFresh(emblemSource, faviconDest)) {
    imageJobs.push({ mode: 'favicon', src: emblemSource, dest: faviconDest, size: 64 });
  }
} else {
  console.warn(`[copy-icons] brand emblem source missing: ${emblemSource}`);
}

// 2. Curated cityscape & editorial scene backdrops -> public/art/*.webp
const curatedScenes = [
  { src: path.join(iconRoot, 'Loading', 'T_Loading_100001001001.png'), dest: 'hero-clocktower-1920.webp', maxWidth: 1920, quality: 82 },
  { src: path.join(iconRoot, 'Loading', 'T_Loading_100001001001.png'), dest: 'hero-clocktower-960.webp', maxWidth: 960, quality: 82 },
  { src: path.join(iconRoot, 'Loading', 'T_Loading_100001001002.png'), dest: 'scene-plaza.webp', maxWidth: 1600, quality: 80 },
  { src: path.join(iconRoot, 'Loading', 'T_Loading_100001001003.png'), dest: 'scene-spire.webp', maxWidth: 1600, quality: 80 },
  { src: path.join(iconRoot, 'Loading', 'T_Loading_100001001004.png'), dest: 'scene-harbor.webp', maxWidth: 1600, quality: 80 },
  { src: path.join(atlasRoot, 'FullscreenBg', 'T_FullscreenBg_WantedPoster_Outsiders.png'), dest: 'scene-wanted.webp', maxWidth: 1600, quality: 80 },
];
for (const scene of curatedScenes) {
  if (!existsSync(scene.src)) {
    console.warn(`[copy-icons] curated scene missing: ${scene.src}`);
    continue;
  }
  const dest = path.join(publicArtDir, scene.dest);
  if (!isFresh(scene.src, dest)) {
    imageJobs.push({ mode: 'webp', src: scene.src, dest, maxWidth: scene.maxWidth, quality: scene.quality, alpha: false });
  }
}

const PY_BATCH_SCRIPT = `
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw

jobs = json.loads(sys.stdin.read())

def run_job(j):
    dest = j['dest']
    mode = j['mode']
    try:
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if mode == 'placeholder':
            sz = j.get('size', 128)
            im = Image.new('RGBA', (sz, sz), (15, 19, 25, 255))
            d = ImageDraw.Draw(im)
            d.rectangle((0, 0, sz - 1, sz - 1), outline=(62, 72, 84, 255), width=2)
            d.line((2, 2, sz - 3, sz - 3), fill=(201, 212, 222, 255), width=3)
            d.line((sz - 3, 2, 2, sz - 3), fill=(201, 212, 222, 255), width=3)
            im.save(dest, 'WEBP', quality=80, method=4)
            return (True, 0, os.path.getsize(dest), None)

        src = j['src']
        src_b = os.path.getsize(src)
        with Image.open(src) as im:
            if mode == 'favicon':
                sz = j.get('size', 64)
                canvas = Image.new('RGBA', (sz, sz), (0, 0, 0, 0))
                draw = ImageDraw.Draw(canvas)
                draw.rounded_rectangle((0, 0, sz - 1, sz - 1), radius=12, fill=(17, 16, 14, 255), outline=(199, 162, 98, 220), width=2)
                fg = im.convert('RGBA')
                pad = 8
                fg.thumbnail((sz - pad * 2, sz - pad * 2), Image.LANCZOS)
                ox = (sz - fg.width) // 2
                oy = (sz - fg.height) // 2
                canvas.alpha_composite(fg, (ox, oy))
                canvas.save(dest, 'PNG', optimize=True)
            else:
                out = im.convert('RGBA' if j.get('alpha', True) else 'RGB')
                w, h = out.size
                scale = 1.0
                mw = j.get('maxWidth')
                mh = j.get('maxHeight')
                md = j.get('maxDim')
                if mw and w > mw:
                    scale = min(scale, mw / w)
                if mh and h > mh:
                    scale = min(scale, mh / h)
                if md and max(w, h) > md:
                    scale = min(scale, md / max(w, h))
                if scale < 1.0:
                    out = out.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
                out.save(dest, 'WEBP', quality=j.get('quality', 84), method=4)
        return (True, src_b, os.path.getsize(dest), None)
    except Exception as e:
        return (False, 0, 0, f"{os.path.basename(j.get('src', dest))}: {e}")

ok = fail = src_bytes = dst_bytes = 0
with ThreadPoolExecutor(max_workers=min(8, (os.cpu_count() or 4))) as ex:
    for success, sb, db, err in ex.map(run_job, jobs):
        if success:
            ok += 1
            src_bytes += sb
            dst_bytes += db
        else:
            fail += 1
            sys.stderr.write(f"[copy-icons] convert failed {err}\\n")

print(json.dumps({'ok': ok, 'fail': fail, 'src_bytes': src_bytes, 'dst_bytes': dst_bytes}))
`;

// Prune stale/legacy/wrong-cased files & empty directories BEFORE emitting new WebPs
// so Windows NTFS creates every regenerated file & directory with exact canonical casing.
let pruned = 0;
function pruneDir(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      pruneDir(full);
      if (readdirSync(full).length === 0) rmSync(full, { recursive: true, force: true });
    } else if (!expectedIconFiles.has(path.resolve(full))) {
      rmSync(full, { force: true });
      pruned += 1;
    }
  }
}
pruneDir(publicIconDir);

if (imageJobs.length > 0) {
  try {
    const raw = execFileSync('python', ['-c', PY_BATCH_SCRIPT], {
      input: JSON.stringify(imageJobs),
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'inherit'],
    }).trim();
    const res = JSON.parse(raw);
    const srcMB = (res.src_bytes / (1024 * 1024)).toFixed(2);
    const dstMB = (res.dst_bytes / (1024 * 1024)).toFixed(2);
    const ratio = res.src_bytes > 0 ? ((1 - res.dst_bytes / res.src_bytes) * 100).toFixed(1) : '0.0';
    console.log(
      `[copy-icons] unified WebP pipeline: ${res.ok} converted (${res.fail} failed), ${cached} cached, ${missing} missing | ${srcMB} MB -> ${dstMB} MB (-${ratio}%).`,
    );
    if (res.fail > 0) process.exitCode = 1;
  } catch (err) {
    console.error(`[copy-icons] batch conversion failed: ${err.message}`);
    process.exitCode = 1;
  }
} else {
  console.log(`[copy-icons] unified WebP pipeline: all ${cached} assets fresh (${missing} missing).`);
}

if (missingIcons.length > 0) {
  console.log(`[copy-icons] missing icons (${missingIcons.length}):\n${missingIcons.join('\n')}`);
}

if (process.exitCode !== 1) {
  for (const retired of [
    publicOptDir,
    path.join(publicRoot, 'logo.png'),
    path.join(publicBrandDir, 'silver-emblem.png'),
  ]) {
    if (existsSync(retired)) {
      rmSync(retired, { recursive: true, force: true });
      console.log(`[copy-icons] removed retired asset: ${path.relative(wikiRoot, retired)}`);
    }
  }
  if (pruned > 0) {
    console.log(`[copy-icons] pruned ${pruned} stale/legacy icon file(s) from public/icons/`);
  }
}
