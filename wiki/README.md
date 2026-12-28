# Silver Palace Wiki — Frontend Package (`wiki/`)

> Full project documentation: [English README](../README.md) · [简体中文 README](../README.zh-CN.md)  
> Live site: https://sp.csxylic.com · Wiki Hub: https://wiki.csxylic.com

This directory holds the Astro 5 static site package for Silver Palace Wiki (12 languages, single-HTML architecture, Cloudflare Pages target).

## Requirements

- **Node.js >= 24** (`scripts/build-static-data.mjs` and `scripts/check-links.mjs` use native TypeScript imports)
- **npm**
- **Python 3.12 + Pillow** *(local maintainer only, when running `npm run copy-icons` or `npm run sync-guides` against local raw assets; CI skips automatically)*

## Quick Commands

```bash
npm ci                # Install dependencies
npm run dev           # Emit 12-language data payloads + start Astro dev server (http://localhost:4321)
npm run check         # Emit payloads + run all unit tests + astro check
npm run build         # Full prebuild + astro build + check-links.mjs + unit tests
npm run preview       # Preview dist/ locally
npm run check:links   # Run strict case-sensitive link, i18n bounds, semantic & CF Pages gate checks
npm run sync:changelog # Inspect local git log and append draft changelog skeletons (--write / --ignore)
npm run test          # Run unit tests (rich-text, cultivation, equipment, tutorials, enemy-stats, character-actions & enemy-moves)
```

## Key Maintainer Conventions

1. **Single-HTML 12-Language Rules**: Never attach `data-i18n` or `data-t` to an element that has child nodes (wrap text in a leaf `<span>`). All interactive scripts that render localized labels must listen for `wiki:langchange`.
2. **Generated Paths (gitignored)**: `public/i18n/`, `public/data/`, `public/search/`, `src/generated/`, and `dist/` are regenerated automatically by `build-static-data.mjs` / `astro build`.
3. **CF Pages Deployment Gates**: `scripts/check-links.mjs` enforces `<= 18,000` files in `dist/` and `<= 20 MB` max single file size alongside 0 broken internal links and 0 `page-i18n` out-of-bounds indices.
4. **License**: Original source code in `src/` and `scripts/` is licensed under [GPL-3.0](../LICENSE); game-derived data and visual assets belong to **©HappyElements / ©乐元素**.
