// Build-time CJK display heading font subsetter (2-tier unicode-range split):
// - Tier 1 (core): UI labels (i18n.ts) + Characters / Motives / Abyss / Dungeon categories (~400 glyphs, fast first paint)
// - Tier 2 (ext): Remaining entity titles across Items / Equipment / Enemies / Achievements / Hotel (fetched only when needed)
// - Instantiates static wght=600 from local NotoSerifSC-VF.ttf via Python fontTools
// - Emits 6 WOFF2 files under public/fonts/ + matching @font-face rules in src/styles/fonts-cjk.css
// - In CI (without local Windows TTF), skips cleanly and uses committed public/fonts/*.woff2
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const wikiRoot = fileURLToPath(new URL('..', import.meta.url));
const projectRoot = path.join(wikiRoot, '..');
const outputDir = path.join(projectRoot, 'WikiOutput');
const i18nFile = path.join(wikiRoot, 'src', 'data', 'i18n.ts');
const fontsOutDir = path.join(wikiRoot, 'public', 'fonts');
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

const force = process.argv.includes('--force');
const expectedOutputs = [
  'noto-serif-zh-core.woff2',
  'noto-serif-zh-ext.woff2',
  'noto-serif-zhtw-core.woff2',
  'noto-serif-zhtw-ext.woff2',
  'noto-serif-ja-core.woff2',
  'noto-serif-ja-ext.woff2',
].map((f) => path.join(fontsOutDir, f));

if (!force && existsSync(cssOutFile) && expectedOutputs.every((f) => existsSync(f) && statSync(f).size > 0)) {
  const newestInput = Math.max(
    statSync(i18nFile).mtimeMs,
    existsSync(path.join(outputDir, 'index.json')) ? statSync(path.join(outputDir, 'index.json')).mtimeMs : 0,
  );
  const oldestOutput = Math.min(...expectedOutputs.map((f) => statSync(f).mtimeMs), statSync(cssOutFile).mtimeMs);
  if (oldestOutput >= newestInput) {
    console.log('[build-cjk-fonts] all CJK heading WOFF2 subsets are fresh, skipping.');
    process.exit(0);
  }
}

mkdirSync(fontsOutDir, { recursive: true });
// Remove legacy single-file subsets if present
for (const legacy of ['noto-serif-zh-600.woff2', 'noto-serif-zhtw-600.woff2', 'noto-serif-ja-600.woff2']) {
  const p = path.join(fontsOutDir, legacy);
  if (existsSync(p)) rmSync(p);
}

const PY_SUBSET_SCRIPT = `
import glob, io, json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options

font_path, output_dir, i18n_file, out_dir, css_out = sys.argv[1:6]

core = {'zh': set(), 'zhtw': set(), 'ja': set()}
ext = {'zh': set(), 'zhtw': set(), 'ja': set()}

# 1. Locale-scoped UI strings -> core
i18n_src = open(i18n_file, encoding='utf-8').read()
ui_idx = i18n_src.find('export const UI')
ui_part = i18n_src[ui_idx:] if ui_idx >= 0 else i18n_src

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

for lang in ('zh', 'zhtw', 'ja'):
    block = extract_locale_block(ui_part, lang)
    for lit in re.findall(r"'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'", block):
        for ch in lit:
            if ord(ch) > 127:
                core[lang].add(ch)

CORE_FILES = {'characters.json', 'motives.json', 'abyss_wiki_data.json', 'dungeons_wiki_data.json'}

def collect_titles(obj, target, key_hint=''):
    if isinstance(obj, dict):
        if set(obj.keys()) & {'zh', 'zhtw', 'ja'}:
            kh = key_hint.lower()
            is_title_like = (
                not kh
                or any(k in kh for k in ('name', 'title', 'label', 'type', 'group', 'cat', 'tab', 'subhead', 'area'))
            ) and 'desc' not in kh and 'intro' not in kh and 'story' not in kh and 'voice' not in kh
            if is_title_like:
                for lang in ('zh', 'zhtw', 'ja'):
                    v = obj.get(lang)
                    if isinstance(v, str) and len(v) <= 80:
                        for ch in v:
                            if ord(ch) > 127:
                                target[lang].add(ch)
            return
        for k, v in obj.items():
            collect_titles(v, target, k)
    elif isinstance(obj, list):
        for item in obj:
            collect_titles(item, target, key_hint)

for f in sorted(glob.glob(os.path.join(output_dir, '*.json'))):
    bn = os.path.basename(f)
    bucket = core if bn in CORE_FILES else ext
    with open(f, encoding='utf-8') as fp:
        collect_titles(json.load(fp), bucket, '')

common_punct = '·—–…「」『』《》〈〉【】（）：“”‘’、，。！？；：'
for lang in ('zh', 'zhtw', 'ja'):
    core[lang].update(common_punct)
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

def emit_subset(codes, dest):
    f_copy = TTFont(io.BytesIO(static_bytes))
    opts = Options()
    opts.flavor = 'woff2'
    opts.hinting = False
    opts.desubroutinize = True
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=codes)
    subsetter.subset(f_copy)
    f_copy.save(dest)
    return round(os.path.getsize(dest) / 1024, 1)

FAMILY = {'zh': 'Noto Serif SC', 'zhtw': 'Noto Serif TC', 'ja': 'Noto Serif JP'}
css_lines = [
    '/* Auto-generated by scripts/build-cjk-fonts.mjs — DO NOT hand-edit unicode-range lists. */',
    '/* Two-tier WOFF2 heading subsets (wght=600): core loads fast on first paint; ext loads on demand. */',
    '',
]
report = {}

for lang in ('zh', 'zhtw', 'ja'):
    c_codes = sorted(ord(c) for c in core[lang] if ord(c) in cmap)
    e_codes = sorted(ord(c) for c in ext[lang] if ord(c) in cmap)
    c_kb = emit_subset(c_codes, os.path.join(out_dir, f'noto-serif-{lang}-core.woff2'))
    e_kb = emit_subset(e_codes, os.path.join(out_dir, f'noto-serif-{lang}-ext.woff2'))
    report[lang] = {'core': [len(c_codes), c_kb], 'ext': [len(e_codes), e_kb]}
    fam = FAMILY[lang]
    css_lines.append(f\"@font-face {{\\n  font-family: '{fam}';\\n  font-style: normal;\\n  font-weight: 600;\\n  font-display: swap;\\n  src: url('/fonts/noto-serif-{lang}-core.woff2') format('woff2');\\n  unicode-range: {to_unicode_range(c_codes)};\\n}}\")
    css_lines.append('')
    css_lines.append(f\"@font-face {{\\n  font-family: '{fam}';\\n  font-style: normal;\\n  font-weight: 600;\\n  font-display: swap;\\n  src: url('/fonts/noto-serif-{lang}-ext.woff2') format('woff2');\\n  unicode-range: {to_unicode_range(e_codes)};\\n}}\")
    css_lines.append('')

with open(css_out, 'w', encoding='utf-8') as f:
    f.write('\\n'.join(css_lines))

print(json.dumps(report))
`;

try {
  const raw = execFileSync('python', ['-c', PY_SUBSET_SCRIPT, fontSource, outputDir, i18nFile, fontsOutDir, cssOutFile], {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'inherit'],
  }).trim();
  const report = JSON.parse(raw);
  const summary = Object.entries(report)
    .map(([k, v]) => `${k} core:${v.core[0]}g/${v.core[1]}KB + ext:${v.ext[0]}g/${v.ext[1]}KB`)
    .join(' | ');
  console.log(`[build-cjk-fonts] generated 2-tier wght=600 subsets -> ${summary}`);
} catch (err) {
  console.error(`[build-cjk-fonts] failed: ${err.message}`);
  process.exitCode = 1;
}
