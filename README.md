# Silver Palace Wiki (`sp.csxylic.com`)

English | [简体中文](./README.zh-CN.md)

[![Live Site](https://img.shields.io/badge/Live-sp.csxylic.com-c7a262?style=flat-square)](https://sp.csxylic.com)
[![Wiki Hub](https://img.shields.io/badge/Wiki%20Hub-wiki.csxylic.com-58a6ff?style=flat-square)](https://wiki.csxylic.com)
[![Astro 5](https://img.shields.io/badge/Astro-5.16-ff5d01?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![Languages](https://img.shields.io/badge/Languages-12-46c27b?style=flat-square)](#architecture-highlights)
[![Code License: GPL-3.0](https://img.shields.io/badge/Code%20License-GPL--3.0-blue?style=flat-square)](./LICENSE)

A static, 12-language community encyclopedia and combat-mechanics reference for ***Silver Palace* (《白银之城》)**, built with Astro 5 and deployed on Cloudflare Pages.

- **Live Wiki**: https://sp.csxylic.com
- **Wiki Hub**: https://wiki.csxylic.com
- **Source Repository**: https://github.com/mc-ctrl/SilverPalaceWiki

---

## Covered Modules

| Module | Route | Scope |
|---|---|---|
| **Characters** | `/characters/` | 21 playable characters with 86-state Lv.1–80 stats (panel integer / exact value toggle), interactive cultivation delta planner, skill multipliers & expanded attack hidden parameters (attack/strike tags, interrupt force, normal super-armor breaking, guard break, 9-tier Ground/Air/Downed hit priorities, clash/part break, hitstop & 9-category source tracing), an on-demand **Action Frames, Anti-Interrupt & Cancel Windows** timeline (`#char-actions`: 789 actions / 1,343 phases at 60 Hz frames or ms with 3-track bars for hits/spawns, additive dynamic tenacity, dual super-armor/invincibility w/ grace carry-over, damage reduction, dodge/deflect windows, quick-swap windows & follow-up cancel tables), talent backlinks, **Psyche showcase** (79 transparent diamond artworks w/ Lightbox full-res zoom, gold/silver Roman badges, Step-by-Step / Compare All 6 dual views & per-stage `#char-persona-1..6` deep links), outfits, same-identity Motives, **Reactor recommended catalysts**, **Hilbert's Hotel character profiles & assist skills** (strictly isolated), and **City Affairs Intel Zone skills & Scarlet Gambit decks** |
| **Acquaintances** | `/acquaintances/` | Standalone hub for all 19 non-protagonist Acquaintances (4 hash tabs: `#roster`, `#gifts` 27-gift bidirectional matrix, `#gallery` 9 Silvernia Ramble spots + 7 Rendezvous quests + 24 dual-protagonist Memoir CGs, `#rules` 9 daily Trust EXP activities + 5 Detective Office spots + 5 official rules) and 19 dedicated dossiers |
| **Motives** | `/motives/` | 72 Motives (70 Normal + 2 Deep Motives) with Lv.1–80 panel/exact growth, cultivation delta planner & recovered EXP (Deep Motives cap at Ascension 6 / Resonation 1 and are non-consumable), full 12-language Resonation effects synced with sub-stats, up to Ascension 7 Heart Mystery art & lore, plus matching-character and bundle source backlinks |
| **Equipment** | `/equipment/` | 64 Implements (covering 1,280 Lv.20–70 × 1–5★ variants with panel/exact toggle, 0–5 refine sliders, dynamic salvage refund & comparison matrices), 29 Epiphanies (covering 145 active 1–5★ variants with rarity & 0–5 study switchers, unified matrices, dual-pool Addenda conditional probabilities, pity rules, interactive epilogues & Hilbert's Hotel 5★ source binding), and 16 four-piece Suit sets (official ensemble icons, dungeon previews & client auto-equip references) |
| **Reactor** | `/reactor/` | 21 active regular-squad catalysts, `1+2+4` additive power & Crisis Level scaling rules, 5 synergy archetypes, 21/21 verified acquisition sources, character Quick-Equip links, and an interactive **4-character Team Power & Quick-Equip Simulator** |
| **Items** | `/items/` | 1,323 public items (93 collapsed canonical equipment mirrors with live tier/rarity & variant ID switchers, disambiguated affinity/stabilizer/hotel-ticket labels, and structured acquisition sources; 96 dungeon previews & 347 legacy/internal entries cleanly archived under `noindex`) |
| **Enemies** | `/enemies/` | 102 enemy profiles with Lv.1–120 base stats (panel integer / exact value toggle & instance stat variants), types, lore descriptions, inherent combat traits & armor/resistance metadata, linked Challenge & Thought Experiment encounters, and an on-demand **Moves, Attack Parameters & Warning Timelines** section (`#enemy-moves`: 98/102 public archetypes, 1,054 combat moves / 1,725 phases, 46 archetypes / 70 combat scenario variants; Timeline View ↔ Parameter Table dual views at 60 Hz frames or ms; full attack multipliers, element/attack/strike tags, interrupt force, normal super-armor breaking, 9-tier Ground/Air/Downed hit priorities, move/dodge hitstun, hitstop & parry bonuses; 3-track bars for Yellow/Red/Blue flash warnings, direct/interval/1-hop summon hits & ally-team effects, and enemy poise/defense including dual super-armor, positive/negative dynamic tenacity vulnerable windows, stun lock & stun-cap lock, stagger lock & frontal block guard values) |
| **Thought Experiment** | `/abyss/` | 3 themes, 24 layers, 44 rooms with enemy stage attribute multipliers, Formation/Sequence/Random spawn rules, and star-tier rewards |
| **Challenges** | `/dungeons/` | 156 stages across 5 categories & 26 groups (156 client reward previews, 120 with historical drop-configuration references & 36 clearly marked preview-only; internal drop boxes & unlisted IDs isolated), with Vitality/Crisis Level/shared weekly limits, enemy stage attribute multipliers & spawn rules, 6-tier comparison tables & cross-module backlinks |
| **Hilbert's Hotel** | `/hotel/` | **8 Workflow Wings**: **Tiers & Drops** (`/hotel/tiers/`, 3 themed tiers, 16 difficulties, 21 Choose-2 Epiphanies matrix, 8/12/13-step routes & build-time SVG scaling curve), **Hotel Events** (`/hotel/events/` + 40 12-language branching scripts with lazy non-zh hydration, protagonist switcher, interactive playthrough & combat enemy waves), **21 Character Hotel Profiles & 19 Recommended Teams**, **126 active Privilege Cards** (55 legacy archived under `noindex`), **78 active Catalysts** (39 Base + 39 Evolved w/ evolution chains & tier pools; 191 legacy/draft archived under `noindex`), **28 active Mementos** (25 shop + 3 event negative; 26 CBT archived under `noindex`), **54 Member Privilege Talents** (2,700 Seals total), and **Rewards & Rules** (`/hotel/rewards/`, 30-level Battle Pass, 2-tier weekly credits, interactive Run Calculator w/ MaxWL warning, economy config & 5 official guides); bidirectionally cross-linked across 5 modules |
| **Achievements** | `/achievements/` | 265 achievements across 5 categories and 21 groups |
| **Commissions** | `/commissions/` | 198 public tasks across 7 types (main-story-first) and 7 deduplicated logical sets (Prologue + merged Chapter 1 Act I–VI topological ordering, type pills / linked set / dialogue-only filters, quest-chain & related-stage navigation, and feature-unlock tags; 155 public / 164 total tasks with full 12-language branching story dialogue — 1,750 scenarios, 13,230 lines, protagonist gender toggle; 36 test/orphan/legacy-hunt/wrapper entries archived under `noindex`) |
| **Memory Vault** | `/memory-vault/` | 175 12-language archival entries across 4 halls: 57 Classical Curations (5 format layouts & protagonist perspective toggle), 9 Words on the Street with district backdrops, 109 City Observations across 3 regions / 11 districts, and the Destined Epiphany portal |
| **Sparrow Mail** | `/sparrow-mail/` | 36 live 12-language letters (Personal 25 / Archive 8 / Records 3, with 47 player replies, 40 character follow-up branches, 3 wax-sealed dispatches, and live protagonist perspective switching), cross-linked with Acquaintances, 14 Commissions, 19 special-letter Items, Hilbert's Hotel, and City Affairs |
| **City Affairs** | `/city-affairs/` | 44 dedicated pages (7 hubs + 37 stage detail pages) covering Popularity Lv.1–10 rewards & Free Time rules, **Curio Exchange** (Shop 302 · 71 items + interactive **Budget Checklist**), **Intel Zone** (4 salons, 15 character skills + **Output & Security Estimator**), **Scarlet Gambit** (72 Informants w/ 5-edition price toggle, 18 Tarots, 9 Lagers, 8 Buffs, 9 Poker Hands w/ Lv.1–20 slider, 20 Sojourn levels, and **23 stage detail pages** w/ SVG score curves, 484 round breakdowns, Tableside Shop Fate odds & cross-deck switchers), **Coffeehouse** (**8 stage detail pages** w/ exact spawn timelines, scoring formula, 50-tier Peak Hours calculator & 132 searchable orders), **Royal Equestrian Tournament** (**6 track detail pages** w/ interactive SVG layouts, 1st/2nd/3rd placement rewards, 4-view map galleries & AI rubber-banding curves), and **Uncover the Perilous Personage** (authoritative districts, expandable battle waves, chest coin yields & 157 observation barrages); bidirectionally cross-linked across 7 existing modules |
| **Mechanics Guides** | `/guides/` | Bilingual (CN / EN) Combat Mechanics & Data Monograph with SSR KaTeX formulas and lossless diagrams, plus a [Resonance CRIT Calculator](https://sp.csxylic.com/guides/mechanics/resonance/) |
| **Tutorials** | `/tutorials/` | 110 in-game tutorials across 4 categories (Explore 37 / System 18 / Combat 13 / Gameplay 42), 233 pages (122 original transparent-corner images w/ Lightbox zoom + 111 text-guide video pages), 3-device control switcher (Keyboard & Mouse / Controller / Touch w/ 12-language semantic `<kbd>` chips on all 13 differing pages), Ctrl+K sub-title `#step-*` deep links, and 34 verified bidirectional cross-module links across 21 wiki pages |
| **Changelog** | `/changelog/` | Game-version milestone timeline (`v1.0.0.17` → `v1.0.0.47`) with bilingual summaries, category/module/keyword filters, GitHub commit references, and an automated homepage digest |

---

## Architecture Highlights

- **Single-HTML 12-Language Static Architecture**: Every route builds only **1 Simplified Chinese SSR HTML file** (4,057 pages total) rather than multiplying HTML pages by 12. Instant client-side switching across all **12 game languages** (`zh`, `en`, `ko`, `zhtw`, `ja`, `de`, `es`, `fr`, `id`, `pt`, `ru`, `th`) is driven by:
  1. Content-hashed global UI dictionaries (`/i18n/{lang}.<hash>.json`),
  2. Minimal per-page differential translation payloads (`<script id="page-i18n" type="application/json">`),
  3. On-demand hashed list/dialogue/action/enemy-move payloads (`/data/*-{lang}.<hash>.json`, `/data/character-actions-{id}.<hash>.json` & `/data/enemy-moves-{id}.<hash>.json`), including 21 sanitized per-character action timeline shards, 98 sanitized per-enemy move & warning timeline shards, 12 character-action + 12 enemy-move UI dictionaries, 48 City Affairs lazy bundles, and 220 bucketed commission-dialogue chunks.
- **Zero-Server Client Search**: 12 per-language compact search indexes (`/search/index-{lang}.<hash>.json`), lazily fetched on demand (`Ctrl+K` / `/`).
- **Unified WebP Media Pipeline**: Pre-encoded WebP icons and full-resolution lightbox art (`*-full.webp`) committed under `wiki/public/icons/`, plus self-hosted WOFF2 Latin/Cyrillic fonts and subsetted CJK display serif fonts.
- **Automated Quality & Cloudflare Pages Gates**: `wiki/scripts/check-links.mjs` enforces case-sensitive internal link & asset integrity (preventing Windows/Linux case mismatches), `page-i18n` index bounds across all HTML files, semantic regressions, and Cloudflare Pages limits (`<= 18,000` files, `<= 20 MB` max file size).

---

## Repository Structure

This open-source repository tracks the static website source, build/verification scripts, pre-encoded WebP assets, and normalized Wiki JSON datasets:

```text
.
├── LICENSE                  # GPL-3.0 license (applies to original website code & scripts)
├── README.md                # English documentation
├── README.zh-CN.md          # Simplified Chinese documentation
├── WikiOutput/              # 20 canonical structured JSON datasets (+ index.json, character_actions/ & enemy_moves/) consumed by Astro
│   ├── index.json
│   ├── characters.json
│   ├── character_actions/   # 21 per-character combat action timeline shards (+ index.json)
│   ├── enemy_moves/         # 98 per-enemy combat move, attack parameter & warning timeline shards (+ index.json)
│   ├── reactor.json
│   ├── memory_vault.json
│   ├── sparrow_mail.json
│   ├── city_affairs.json
│   ├── hotel.json
│   ├── commissions.json
│   ├── commissions_dialogues.json
│   ├── tutorials.json
│   └── ...
└── wiki/                    # Astro 5 static site project
    ├── astro.config.mjs
    ├── package.json
    ├── README.md            # Frontend developer quick-reference
    ├── public/              # Static WebP icons, art, fonts, _headers, _redirects, version.json
    ├── scripts/             # Build, search indexing, rich-text tests, and link/gate verifiers
    └── src/                 # Astro pages, components, TypeScript data layers, and CSS layers
```

> **Note**: Raw game client files, extraction scripts, and internal working notes are intentionally excluded via `.gitignore` and are not part of this repository.

---

## Local Development & Verification

### Prerequisites

- **Node.js >= 24** (required for native TypeScript execution in `wiki/scripts/*.mjs`)
- **npm**

### Commands

```bash
cd wiki
npm ci                # Install dependencies
npm run dev           # Build 12-language static payloads + start dev server (http://localhost:4321)
npm run check         # Build payloads + run all unit tests + astro check
npm run build         # Full production build (prebuild + astro build + check-links + unit tests)
npm run preview       # Preview the built static site locally
npm run check:links   # Run standalone link, i18n-bounds, semantic & CF Pages gate checks
npm run sync:changelog # Inspect local git log and append draft changelog skeletons (--write / --ignore)
```

### Cloudflare Pages Deployment Settings

- **Root directory**: `wiki`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Node.js version**: `24` (set via `NODE_VERSION=24`)

Note that `copy-icons.mjs`, `sync-guides.mjs`, and `build-cjk-fonts.mjs` automatically detect CI environments (where local raw assets are absent) and cleanly reuse the committed assets in `wiki/public/`.

---

## Contributing

Contributions are welcome for frontend improvements, accessibility, styling, multi-language UI translations (`wiki/src/data/i18n.ts`, `wiki/src/data/characterMotiveStrings.ts`, `wiki/src/data/characterActionStrings.ts`, `wiki/src/data/enemyMoveStrings.ts`, `wiki/src/data/dungeonStrings.ts`, `wiki/src/data/hotelStrings.ts`, `wiki/src/data/commissionStrings.ts`, `wiki/src/data/cityAffairsStrings.ts`, `wiki/src/data/tutorialStrings.ts`, and `wiki/src/data/changelogStrings.ts`), optional community enemy-move naming overlays (`wiki/src/data/editorial/enemyMovesEditorial.json`), and bug/mechanics corrections.

Before opening a pull request, please verify from inside `wiki/`:

```bash
npm run check && npm run build
```

---

## License & Copyright Disclaimer

- **Website Source Code**: Original source code, components, stylesheets, and build/verification scripts under `wiki/src/` and `wiki/scripts/` are licensed under the **GNU General Public License v3.0 (GPL-3.0)**. See [LICENSE](./LICENSE) for details.
- **Game Data & Assets**: Structured game-derived data (`WikiOutput/*.json`), in-game text localizations, icons, character artwork, and related visual assets (`wiki/public/icons/`, `wiki/public/art/`, `wiki/public/brand/`, etc.) are **not** covered by the GPL-3.0 code license. All rights to ***Silver Palace* (《白银之城》)**, its characters, text, and artwork belong to **©HappyElements / ©乐元素** and their respective rights holders.
- **Non-Commercial Fan Project**: This project is an unofficial, non-commercial community reference site built strictly for player research and informational use. If any rights holder requests removal or modification of game-derived materials, please open an issue or contact the maintainer for prompt handling.
