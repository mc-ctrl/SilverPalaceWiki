Hey Detectives, this is 666bj. Built around public release 1.0.0.41, this guide walks through how *Silver Palace* actually calculates character stats, damage multipliers, elemental Resonance, hit reactions and Resilience breaks, targeting and grouping, energy cycles, and Hilbert's Hotel. Hopefully it saves you plenty of trial and error when planning builds, rotations, and theorycrafting.

To keep things readable, the main text skips heavy maths derivations — as long as you have a basic feel for how combat plays, you should be able to read straight through without getting bogged down. Because this is written first and foremost as a practical player guide, I will also call out mechanics that are easy to mix up and places where in-game wording does not tell the whole story.

One quick heads-up before we dive in: many character panel stats are rounded down for display, so hidden decimals after the decimal point still count in the background. If you plug the numbers on your screen into a formula and end up 1–2 points off, do not doubt the formula right away — hidden decimals are almost always the culprit, and we will walk through real examples wherever that trap shows up. Also, enemy base stats are configured separately across different stages and modes; if you spot anything that looks off during reading or in-game testing, let me know anytime so I can fix it.

## 30-Second Reading Guide

This is a long guide, so feel free to jump straight to what you need:

- **Just want to know how damage works and which stats to stack?** Start with [PART 02](/guides/mechanics/combat-guide/part-02/), then skim the stat scaling and snapshotting rules in [PART 01](/guides/mechanics/combat-guide/part-01/).
- **Building an elemental team or figuring out Resonance CRIT?** Head straight to [PART 03](/guides/mechanics/combat-guide/part-03/).
- **Fine-tuning interrupts, Resilience breaks, grouping, or energy rotations?** Dip into [PART 04](/guides/mechanics/combat-guide/part-04/)–[PART 06](/guides/mechanics/combat-guide/part-06/) as needed.
- **Playing Hilbert's Hotel or looking up raw numbers?** Go to [PART 07](/guides/mechanics/combat-guide/part-07/) for the permanent roguelike, and [PART 08](/guides/mechanics/combat-guide/part-08/) for character base stats, enemy profiles, and Thought Experiment room multipliers.
- **Skip the advanced boxes if you want a lighter read:** Every section ends with optional **Deep Dive (Advanced)** callouts covering precision cut-offs, compact symbolic formulas for spreadsheets or calculators, and edge-case rules. Ordinary players can skip them completely without missing a single practical takeaway.

## Changelog

- **2026-12-25 (v4.0 · Release 1.0.0.41)**: Updated target version to public release 1.0.0.41; synced Implements/Epiphanies/Study/Addenda terminology and pity/upgrade rules, Deep Motive caps, *The Last Leaf* 1.0.0.41 pity pool, and Hilbert's Hotel *Tiers of Hardship* Lv. 50 reverting to 12 steps; standardised energy terminology across all text and figures to **Reactor Energy** and **Ultimate Charge**; and added direct Pursuit flat-DMG level coefficient tables (Lv. 1–120) in [§2.1](/guides/mechanics/combat-guide/part-02/#en-sec-2-1) and [§8.6](/guides/mechanics/combat-guide/part-08/#en-sec-8-6).
- **2026-12-16 (v4.0 · Release 1.0.0.26)**: Aligned with public release 1.0.0.26; fully rewritten in a plain-spoken, player-friendly guide style with readable mainline formulas, **Deep Dive (Advanced)** callouts for edge-case details, and worked examples woven directly into their sections; documented the hidden quality Final DMG on Hilbert's Hotel combat Privilege Cards and 4★ combat Mementos, updated the *Shears of Golden Boughs* analysis accordingly, and noted that enemy Stun DMG Vulnerability currently defaults to `0%` with no character buffs yet.
