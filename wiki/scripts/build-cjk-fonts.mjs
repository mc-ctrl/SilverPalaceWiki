// Build-time CJK display heading font subsetter (2-tier unicode-range split + content-hashed filenames):
// - Tier 1 (core): UI labels (i18n.ts) + Homepage spotlight/mechanics (spotlight.ts) +
//   Roman numerals & punctuation + top-level headings (Characters / Motives / Abyss / Dungeons / Achievement groups)
// - Tier 2 (ext): Remaining entity titles across all WikiOutput JSONs (loaded strictly on demand)
// - Emits content-hashed WOFF2 files `public/fonts/noto-serif-{lang}-{tier}.{hash8}.woff2`,
//   prunes stale files, writes `public/fonts/manifest.json` + `src/styles/fonts-cjk.css`
// - Uses real SHA-256 digest of all inputs (i18n.ts + spotlight.ts + all WikiOutput/*.json + this script)
//   for reliable cache freshness detection
// - In CI (without local Windows TTF), skips cleanly and uses committed public/fonts/*.woff2
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const outputDir = path.join(projectRoot, 'WikiOutput');
const i18nFile = path.join(wikiRoot, 'src', 'data', 'i18n.ts');
const spotlightFile = path.join(wikiRoot, 'src', 'data', 'spotlight.ts');
const guideManifestFile = path.join(wikiRoot, 'src', 'data', 'guide-docs', 'combat-guide', 'manifest.json');
const scriptFile = fileURLToPath(import.meta.url);
const fontsOutDir = path.join(wikiRoot, 'public', 'fonts');
const manifestFile = path.join(fontsOutDir, 'manifest.json');
const cssOutFile = path.join(wikiRoot, 'src', 'styles', 'fonts-cjk.css');

const FONT_CANDIDATES = [
  'C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf',
  path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Fonts', 'NotoSerifSC-VF.ttf'),
];
const fontSource = FONT_CANDIDATES.find((p) => p && existsSync(p));

if (!fontSource) {
  console.log('[build-cjk-fonts] 本地 NotoSerifSC-VF.ttf 不存在（CI 环境），使用已提交的 public/fonts/*.woff2，跳过生成。');
  process.exit(0);
}

function computeInputsDigest() {
  const hash = createHash('sha256');
  const feed = (filePath) => {
    if (existsSync(filePath)) {
      hash.update(path.basename(filePath));
      hash.update(readFileSync(filePath));
    }
  };
  feed(scriptFile);
  feed(i18nFile);
  feed(spotlightFile);
  feed(guideManifestFile);
  if (existsSync(outputDir)) {
    const jsonFiles = readdirSync(outputDir)
      .filter((f) => f.endsWith('.json') && f !== 'commissions_dialogues.json')
      .sort();
    for (const f of jsonFiles) {
      feed(path.join(outputDir, f));
    }
  }
  return hash.digest('hex');
}

const force = process.argv.includes('--force');
const inputDigest = computeInputsDigest();

if (!force && existsSync(manifestFile) && existsSync(cssOutFile)) {
  try {
    const prev = JSON.parse(readFileSync(manifestFile, 'utf-8'));
    const allFilesPresent =
      prev.inputDigest === inputDigest &&
      Array.isArray(prev.files) &&
      prev.files.length === 6 &&
      prev.files.every((fn) => existsSync(path.join(fontsOutDir, fn)));
    if (allFilesPresent) {
      console.log('[build-cjk-fonts] all hashed CJK heading WOFF2 subsets match input digest, skipping.');
      process.exit(0);
    }
  } catch {
    // Regenerate on corrupt manifest
  }
}

mkdirSync(fontsOutDir, { recursive: true });

const PY_SUBSET_SCRIPT = `
import glob, hashlib, io, json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options

font_path, output_dir, i18n_file, spotlight_file, guide_manifest_file, out_dir, css_out = sys.argv[1:8]

core = {'zh': set(), 'zhtw': set(), 'ja': set()}
ext = {'zh': set(), 'zhtw': set(), 'ja': set()}

def extract_locale_block(src, lang_key):
    m = re.search(rf'\\b{lang_key}\\s*:\\s*\\{{', src)
    if not m:
        return ''
    depth = 0
    start = m.end() - 1
    for i in range(start, len(src)):
        c = src[i]
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return src[start:i + 1]
    return ''

def add_chars(bucket, lang, s):
    if isinstance(s, str):
        for ch in s:
            if ord(ch) > 127:
                bucket[lang].add(ch)

# 1. Locale-scoped UI strings -> core
i18n_src = open(i18n_file, encoding='utf-8').read()
ui_idx = i18n_src.find('export const UI')
ui_part = i18n_src[ui_idx:] if ui_idx >= 0 else i18n_src
for lang in ('zh', 'zhtw', 'ja'):
    block = extract_locale_block(ui_part, lang)
    for lit in re.findall(r"'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'", block):
        add_chars(core, lang, lit)

# 2. Homepage spotlight & mechanics titles -> core (prevents homepage from loading ext!)
if os.path.exists(spotlight_file):
    spot_src = open(spotlight_file, encoding='utf-8').read()
    for lang in ('zh', 'zhtw', 'ja'):
        for m in re.finditer(rf'\\b{lang}\\s*:\\s*\\'([^\\'\\\\]*(?:\\\\.[^\\'\\\\]*)*)\\'', spot_src):
            add_chars(core, lang, m.group(1))

# 2b. Guides monograph titles & section headings -> core
if os.path.exists(guide_manifest_file):
    gm = json.load(open(guide_manifest_file, encoding='utf-8'))
    for txt in (gm.get('title', {}).get('zh', ''), gm.get('versionNote', {}).get('zh', '')):
        add_chars(core, 'zh', txt)
        add_chars(core, 'zhtw', txt)
    for part in gm.get('parts', []):
        add_chars(core, 'zh', part.get('title', {}).get('zh', ''))
        add_chars(core, 'zhtw', part.get('title', {}).get('zh', ''))
        for sec in part.get('sections', []):
            add_chars(core, 'zh', sec.get('title', {}).get('zh', ''))
            add_chars(core, 'zhtw', sec.get('title', {}).get('zh', ''))

# 3. High-priority display titles (only actual headings used on primary list/home pages) -> core
def add_loc(bucket, obj):
    if isinstance(obj, dict):
        for lang in ('zh', 'zhtw', 'ja'):
            v = obj.get(lang)
            if isinstance(v, str) and len(v) <= 80:
                add_chars(bucket, lang, v)

def load_json_opt(name):
    p = os.path.join(output_dir, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None

chars_doc = load_json_opt('characters.json')
if chars_doc:
    for c in chars_doc.get('characters', []):
        add_loc(core, c.get('names'))
        add_loc(core, c.get('title'))
        for sk in c.get('skins') or []:
            add_loc(core, sk.get('names'))
        for sk_item in c.get('skills') or []:
            add_loc(core, sk_item.get('name') or sk_item.get('names'))
    for e in chars_doc.get('elements', []):
        add_loc(core, e.get('names'))
    for i in chars_doc.get('identities', []):
        add_loc(core, i.get('names'))
    for loc in chars_doc.get('affinity_locations', []):
        add_loc(core, loc.get('name'))
        add_loc(core, loc.get('district'))
    for pos in chars_doc.get('affinity_assistant_positions', []):
        add_loc(core, pos.get('names'))
    for gd in chars_doc.get('affinity_official_guides', []):
        add_loc(core, gd.get('title'))
    for term in (chars_doc.get('affinity_ui_terms') or {}).values():
        add_loc(core, term)

motives_doc = load_json_opt('motives.json')
if motives_doc:
    for m in motives_doc.get('motives', []):
        add_loc(core, m.get('Name'))

dungeons_doc = load_json_opt('dungeons_wiki_data.json')
if dungeons_doc:
    for cat in dungeons_doc.get('Categories', []):
        add_loc(core, cat.get('TabName'))
        for grp in cat.get('Groups', []):
            add_loc(core, grp.get('GroupName'))
            for dun in grp.get('Dungeons', []):
                add_loc(core, dun.get('Name'))

abyss_doc = load_json_opt('abyss_wiki_data.json')
if abyss_doc:
    for tab in abyss_doc.get('Tabs', []):
        add_loc(core, tab.get('TabName'))
        for ab in tab.get('Abysses', []):
            add_loc(core, ab.get('Name'))

ach_doc = load_json_opt('achievements.json')
if ach_doc:
    for cat in ach_doc.get('categories', []):
        add_loc(core, cat.get('names'))
    for grp in ach_doc.get('groups', []):
        add_loc(core, grp.get('names'))

equip_doc = load_json_opt('equipment.json')
if equip_doc:
    for v in (equip_doc.get('display_names') or {}).values():
        add_loc(core, v)
    for sl in equip_doc.get('Slots') or []:
        add_loc(core, sl.get('Name'))

reactor_doc = load_json_opt('reactor.json')
if reactor_doc:
    for c in reactor_doc.get('catalysts') or []:
        add_loc(core, c.get('names'))
    for t in reactor_doc.get('gem_types') or []:
        add_loc(core, t.get('names'))
    for syn in reactor_doc.get('synergies') or []:
        add_loc(core, syn.get('names'))

mv_doc = load_json_opt('memory_vault.json')
if mv_doc:
    for h in mv_doc.get('halls') or []:
        add_loc(core, h.get('names'))
    for r in mv_doc.get('regions') or []:
        add_loc(core, r.get('names'))
        for sub in r.get('subregions') or []:
            add_loc(core, sub.get('names'))

sm_doc = load_json_opt('sparrow_mail.json')
if sm_doc:
    add_loc(core, sm_doc.get('module_name'))
    for cat in sm_doc.get('categories') or []:
        add_loc(core, cat.get('names'))
    for l in sm_doc.get('letters') or []:
        add_loc(ext, l.get('title'))
        add_loc(ext, l.get('sender'))
        add_loc(ext, l.get('receiver'))

ca_doc = load_json_opt('city_affairs.json')
if ca_doc:
    for v in (ca_doc.get('terms') or {}).values():
        add_loc(core, v)
    for tab in (ca_doc.get('exchange') or {}).get('tabs') or []:
        add_loc(core, tab.get('names'))
    for s in (ca_doc.get('salons') or {}).get('estates') or []:
        add_loc(core, s.get('names'))
        add_loc(ext, s.get('skill_title'))
        add_loc(ext, s.get('region_names'))
        add_loc(ext, s.get('subregion_names'))
    pursuits = ca_doc.get('pursuits') or {}
    for ent in pursuits.get('entries') or []:
        add_loc(core, ent.get('titles'))
    sg = pursuits.get('scarlet_gambit') or {}
    for lst_key in ('editions', 'hands', 'buffs', 'jokers', 'tarots', 'planets', 'decks'):
        for row in sg.get(lst_key) or []:
            add_loc(ext, row.get('names'))
    for dk in sg.get('decks') or []:
        for lv in dk.get('levels') or []:
            add_loc(ext, lv.get('names'))
    cf = pursuits.get('coffeehouse') or {}
    for lst_key in ('stages', 'beans', 'addins', 'addin_groups', 'flavors'):
        for row in cf.get(lst_key) or []:
            add_loc(ext, row.get('names'))
    eq = pursuits.get('equestrian') or {}
    for lst_key in ('tracks', 'riders'):
        for row in eq.get(lst_key) or []:
            add_loc(ext, row.get('names'))
    for lbl in ((eq.get('config') or {}).get('place_reward_labels') or {}).values():
        add_loc(ext, lbl)
    pr = pursuits.get('perilous') or {}
    for lst_key in ('targets', 'personalities'):
        for row in pr.get(lst_key) or []:
            add_loc(ext, row.get('names'))
            add_loc(ext, row.get('organization_names'))

hotel_doc = load_json_opt('hotel.json')
if hotel_doc:
    add_loc(core, hotel_doc.get('display_name'))
    for tier in hotel_doc.get('tiers') or []:
        add_loc(core, tier.get('names'))
    for theme in hotel_doc.get('hilbert_themes') or []:
        add_loc(core, theme.get('names'))
    for tag in hotel_doc.get('hilbert_tags') or []:
        add_loc(core, tag.get('names'))
    for tn in hotel_doc.get('talent_nodes') or []:
        add_loc(ext, tn.get('names'))
    for m in hotel_doc.get('map_event_icons') or []:
        add_loc(ext, m.get('names'))
    for rule in hotel_doc.get('official_rules') or []:
        add_loc(ext, rule.get('title'))
    bp = hotel_doc.get('battle_pass') or {}
    add_loc(ext, bp.get('names'))
    for ev in (hotel_doc.get('adventure_events') or {}).get('items') or []:
        if ev.get('title_kind') == 'short_title':
            add_loc(ext, ev.get('names'))
        for sp in ev.get('primary_speakers') or []:
            add_loc(ext, sp.get('names'))
    for cp in hotel_doc.get('character_profiles') or []:
        add_loc(ext, (cp.get('assist_skill') or {}).get('name'))

# 4. All remaining entity titles across all JSONs -> ext
def collect_titles(obj, target, key_hint=''):
    if isinstance(obj, dict):
        if set(obj.keys()) & {'zh', 'zhtw', 'ja'}:
            kh = key_hint.lower()
            is_title_like = (
                not kh
                or any(k in kh for k in ('name', 'title', 'label', 'type', 'group', 'cat', 'tab', 'subhead', 'area'))
            ) and 'desc' not in kh and 'intro' not in kh and 'story' not in kh and 'voice' not in kh and 'content' not in kh and 'hint' not in kh and 'body' not in kh
            if is_title_like:
                add_loc(target, obj)
            return
        for k, v in obj.items():
            collect_titles(v, target, k)
    elif isinstance(obj, list):
        for item in obj:
            collect_titles(item, target, key_hint)

for f in sorted(glob.glob(os.path.join(output_dir, '*.json'))):
    if os.path.basename(f) in ('commissions_dialogues.json', 'sparrow_mail.json', 'city_affairs.json', 'hotel.json'):
        continue
    with open(f, encoding='utf-8') as fp:
        collect_titles(json.load(fp), ext, '')

common_punct = '·—–…「」『』《》〈〉【】（）：“”‘’、，。！？；：ⅠⅡⅢⅣⅤⅥ★☆'
for lang in ('zh', 'zhtw', 'ja'):
    add_chars(core, lang, common_punct)
    ext[lang] -= core[lang]

base_font = TTFont(font_path)
static_font = instantiateVariableFont(base_font, {'wght': 600}, inplace=False)
cmap = set(static_font.getBestCmap().keys())

buf = io.BytesIO()
static_font.save(buf)
static_bytes = buf.getvalue()

def to_unicode_range(codes):
    if not codes:
        return ''
    ranges = []
    start = prev = codes[0]
    for cp in codes[1:]:
        if cp == prev + 1:
            prev = cp
        else:
            ranges.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
            start = prev = cp
    ranges.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
    return ', '.join(ranges)

def emit_hashed_subset(codes, prefix):
    f_copy = TTFont(io.BytesIO(static_bytes))
    opts = Options()
    opts.flavor = 'woff2'
    opts.hinting = False
    opts.desubroutinize = True
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=codes)
    subsetter.subset(f_copy)
    out_buf = io.BytesIO()
    f_copy.save(out_buf)
    raw = out_buf.getvalue()
    h = hashlib.sha256(raw).hexdigest()[:8]
    filename = f'{prefix}.{h}.woff2'
    dest = os.path.join(out_dir, filename)
    with open(dest, 'wb') as wf:
        wf.write(raw)
    return filename, round(len(raw) / 1024, 1)

FAMILY = {'zh': 'Noto Serif SC', 'zhtw': 'Noto Serif TC', 'ja': 'Noto Serif JP'}
css_lines = [
    '/* Auto-generated by scripts/build-cjk-fonts.mjs — DO NOT hand-edit unicode-range lists. */',
    '/* Two-tier content-hashed WOFF2 heading subsets (wght=600): core covers primary pages; ext loads on demand. */',
    '',
]
report = {}
emitted_files = []

for lang in ('zh', 'zhtw', 'ja'):
    c_codes = sorted(ord(c) for c in core[lang] if ord(c) in cmap)
    e_codes = sorted(ord(c) for c in ext[lang] if ord(c) in cmap)
    c_file, c_kb = emit_hashed_subset(c_codes, f'noto-serif-{lang}-core')
    e_file, e_kb = emit_hashed_subset(e_codes, f'noto-serif-{lang}-ext')
    emitted_files.extend([c_file, e_file])
    report[lang] = {'core': [len(c_codes), c_kb, c_file], 'ext': [len(e_codes), e_kb, e_file]}
    fam = FAMILY[lang]
    css_lines.append(f"@font-face {{\\n  font-family: '{fam}';\\n  font-style: normal;\\n  font-weight: 600;\\n  font-display: swap;\\n  src: url('/fonts/{c_file}') format('woff2');\\n  unicode-range: {to_unicode_range(c_codes)};\\n}}")
    css_lines.append('')
    css_lines.append(f"@font-face {{\\n  font-family: '{fam}';\\n  font-style: normal;\\n  font-weight: 600;\\n  font-display: swap;\\n  src: url('/fonts/{e_file}') format('woff2');\\n  unicode-range: {to_unicode_range(e_codes)};\\n}}")
    css_lines.append('')

with open(css_out, 'w', encoding='utf-8') as f:
    f.write('\\n'.join(css_lines))

print(json.dumps({'report': report, 'files': emitted_files}))
`;

try {
  const raw = execFileSync(
    'python',
    ['-c', PY_SUBSET_SCRIPT, fontSource, outputDir, i18nFile, spotlightFile, guideManifestFile, fontsOutDir, cssOutFile],
    {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  ).trim();
  const parsed = JSON.parse(raw);
  const keep = new Set([...parsed.files, 'manifest.json']);
  for (const entry of readdirSync(fontsOutDir)) {
    if (entry.endsWith('.woff2') && !keep.has(entry)) {
      rmSync(path.join(fontsOutDir, entry), { force: true });
    }
  }
  writeFileSync(
    manifestFile,
    JSON.stringify({ inputDigest, files: parsed.files, report: parsed.report }, null, 2),
    'utf-8',
  );
  const summary = Object.entries(parsed.report)
    .map(([k, v]) => `${k} core:${v.core[0]}g/${v.core[1]}KB + ext:${v.ext[0]}g/${v.ext[1]}KB`)
    .join(' | ');
  console.log(`[build-cjk-fonts] generated hashed 2-tier wght=600 subsets -> ${summary}`);
} catch (err) {
  console.error(`[build-cjk-fonts] failed: ${err.message}`);
  process.exitCode = 1;
}
