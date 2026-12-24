Two buffs can both say "increases ATK", yet behave completely differently: one updates the numbers on your character screen, another applies only to a single hit, and a third can be locked in when you cast a skill so that every later tick keeps benefiting even after the buff wears off. Before we calculate damage, let us spend one chapter getting stat formulas, hidden decimals, and snapshotting straight.

## 1.1 Combat Roles, Key Stats and Lv. 80 Base Stats

*Silver Palace* currently has **7 elements**: Ignis, Glacies, Fulmen, Gravitas, Radiatio, Alba, and Ferrugo. Every playable character also carries one of **6 identities** — Hero, Guardian, Outlaw, Victim, Saviour, or Witness — which determines whether they can activate identity-restricted passives on a Motive. Combat roles break down into Skill Striker, Resonance Striker, Hybrid Breaker, Skill Breaker, Resonance Breaker, Universal Support, Skill Support, Resonance Support, Sustain Healer, Skill Healer, and Resonance Healer.

The character attribute screen splits stats into two groups:

- **Base Stats**: HP, ATK, DEF, CRIT Rate, and CRIT DMG.
- **Advanced Stats**: Resonance CRIT, Resonance CRIT Multiplier, Break DMG, DEF Ignore, Ultimate Charge Efficiency, Healing Bonus, Healing Received Bonus, plus DMG Bonuses for all seven elements and six attack categories (Basic Attack, Charged Attack, Skill, Execution, Ultimate, and Tactical Assault). Here, **Skill DMG Bonus** applies specifically to active Skills cast by the character.

Throughout this guide we count **21 playable profiles representing 20 distinct characters**. The two protagonist profiles, Munin and Hugin, have identical base stats, growth curves, Methods, and innate combat constants, so I combine them into a single row whenever their numbers match. Also, before her story reveal, Ashley may appear as Cinderella or a masked icon in-game.

#### Table 1.1 Lv. 80 base stats after six breakthroughs and all Methods unlocked

The table below lists each character's unequipped Lv. 80 (six breakthroughs) base stats in `HP / ATK / DEF` order, kept to four decimal places so you can reproduce calculations cleanly.

| Character | Rarity · Element · Identity | Combat role | HP / ATK / DEF | All Methods unlocked |
| :---: | :---: | :---: | :---: | :---: |
| Munin / Hugin (Protagonist) | 5★ · Gravitas · Hero | Skill Striker | 5145.2352 / 535.0000 / 765.2391 | ATK +8%, Gravitas DMG +10%, CRIT Rate +7.2% |
| Firtho | 4★ · Radiatio · Guardian | Sustain Healer | 5512.7520 / 275.0000 / 714.5172 | ATK +8%, Ultimate Charge Efficiency +15%, Healing Bonus +4.8% |
| Alf | 4★ · Ignis · Hero | Resonance Striker | 5040.2304 / 436.2500 / 780.6762 | ATK +8%, Ignis DMG +10%, Resonance CRIT +7.2% |
| Grimm | 4★ · Fulmen · Witness | Universal Support | 5565.2544 / 270.0000 / 707.9013 | HP +14%, Ultimate Charge Efficiency +15% |
| Lorin | 4★ · Fulmen · Guardian | Resonance Breaker | 5040.2304 / 436.2500 / 780.6762 | Break Exploit +250, Break DMG +14%, Fulmen DMG +8% |
| Argos | 4★ · Glacies · Witness | Universal Support | 5460.2496 / 278.7500 / 721.1331 | HP +8%, Ultimate Charge Efficiency +15%, DEF +6% |
| Bentham | 4★ · Glacies · Outlaw | Resonance Striker | 5040.2304 / 436.2500 / 780.6762 | ATK +8%, Glacies DMG +10%, Resonance CRIT +7.2% |
| Captain Kaboom | 4★ · Radiatio · Saviour | Skill Breaker | 5145.2352 / 427.5000 / 765.2391 | Break Exploit +250, Break DMG +14%, Radiatio DMG +8% |
| Skink | 4★ · Radiatio · Outlaw | Universal Support | 5355.2448 / 287.5000 / 736.5702 | ATK +8%, Ultimate Charge Efficiency +15%, HP +6% |
| Cordelia | 4★ · Ignis · Victim | Skill Breaker | 5040.2304 / 436.2500 / 780.6762 | Break Exploit +250, Break DMG +14%, Ignis DMG +8% |
| Susan | 4★ · Gravitas · Guardian | Universal Support | 5565.2544 / 270.0000 / 707.9013 | ATK +14%, Ultimate Charge Efficiency +15% |
| Feys | 4★ · Gravitas · Guardian | Sustain Healer | 5670.2592 / 262.5000 / 692.4642 | DEF +14%, Ultimate Charge Efficiency +15% |
| Gucia | 4★ · Alba · Saviour | Resonance Support | 5512.7520 / 275.0000 / 714.5172 | ATK +14%, Ultimate Charge Efficiency +15% |
| Ashley | 5★ · Ignis · Outlaw | Skill Striker | 4830.2208 / 566.2500 / 811.5504 | ATK +8%, Ignis DMG +10%, CRIT Rate +7.2% |
| Gratia | 5★ · Glacies · Guardian | Sustain Healer | 4987.7280 / 426.2500 / 789.4974 | HP +14%, Ultimate Charge Efficiency +15% |
| Rex | 5★ · Fulmen · Hero | Resonance Striker | 4935.2256 / 556.2500 / 796.1133 | ATK +8%, Fulmen DMG +10%, Resonance CRIT +7.2% |
| Red Rose | 5★ · Ignis · Saviour | Skill Support | 5355.2448 / 390.0000 / 736.5702 | HP +8%, Ultimate Charge Efficiency +15%, ATK +6% |
| Cynthia II | 5★ · Alba · Witness | Universal Support | 5355.2448 / 390.0000 / 736.5702 | ATK +8%, Ultimate Charge Efficiency +15%, HP +6% |
| Morgane | 5★ · Ferrugo · Victim | Resonance Support | 5460.2496 / 380.0000 / 721.1331 | HP +8%, Ultimate Charge Efficiency +15%, DEF +6% |
| Tinsley | 5★ · Alba · Guardian | Resonance Breaker | 5040.2304 / 545.0000 / 780.6762 | Break Exploit +250, Break DMG +14%, Alba DMG +8% |

> **Deep Dive (Advanced)**
>
> - **Unused reserved stat — Secondary ATK DMG Bonus**: The attribute panel also lists **Secondary ATK DMG Bonus**, which applies only to hits explicitly tagged as Secondary ATKs. No playable move currently uses that tag (ordinary off-field assists and follow-up derivatives do not count), so stacking it gives zero value right now and you can safely ignore it.

## 1.2 Panel Rounding and Hidden Decimals

The Character Details screen displays 27 attributes in total, and it **rounds the base value, bonus value, and final total down separately** in two formats:

- **Whole numbers**: HP, ATK, DEF, and Break Exploit. For instance, an actual ATK of `1,664.3586` displays as `1,664`, and a Break Exploit of `550` means `550` points. Percentage affixes for HP, ATK, and DEF are shown separately as percentages.
- **Percentages to two decimal places**: CRIT Rate, CRIT DMG, Resonance CRIT, Resonance CRIT Multiplier, Break DMG, DMG Bonus, Ultimate Charge Efficiency, Healing Bonus, Healing Received Bonus, DEF Ignore, plus the seven elemental and six attack-category DMG Bonuses. For example, `5.00%` CRIT Rate enters formulas as `0.05`, and `50.00%` CRIT DMG means a critical hit deals `1.50×` damage.

One quick reminder: Resonance damage ignores ordinary CRIT Rate and CRIT DMG, using its own separate system instead. **Resonance CRIT** controls the chance to trigger, while **Resonance CRIT Multiplier** controls how large the multiplier roll can go — we break down the exact distribution in [PART 03](/guides/mechanics/combat-guide/part-03/#en-sec-3-3).

Because base stats, flat bonuses, and totals are each floored on screen, plugging displayed integers straight into your calculator will often leave you 1–2 points short of the real panel. Here is a classic example:

Take a Lv. 70 (five breakthroughs) **Gratia** equipping a Lv. 70 (five breakthroughs) 5★ Motive *The Cinderella Mystery*, two 5★ Lv. 70 Refinement 1 Simulations (*The Monarch as State* and *Fox's Cunning, Lion's Might*), and a 5★ Epiphany *The Last Leaf*.

- **Using the rounded numbers shown on screen**: The panel displays `371` character base ATK, `412` Motive base ATK, `+194` and `+325` flat ATK from the two pieces, and `+46%` total ATK %. Plugging those straight in gives:
  $$(371 + 412) \times (1 + 46\%) + 194 + 325 = 1662.18 \to 1662$$
  That comes out to `1,662`, yet the in-game panel shows **`1,664`** — 2 full points higher, which makes it look like the formula is off.
- **Restoring the hidden decimals**: Under the hood, none of those pieces are whole numbers. Gratia's true base ATK is $341 \times 1.0883 = 371.1103$, the Motive's is $399 \times 1.0345 = 412.7655$ (combined base `783.8758`), and the two flat ATK bonuses are actually `194.4000` and `325.5000` (totalling `519.9000`). Multiplying the base by `0.46` gives $783.8758 \times 0.46 = 360.582868$, which truncates after the fourth decimal place to `360.5828`. Adding everything up:
  $$783.8758 + 360.5828 + 519.9000 = 1664.3586 \to \text{rounded down to } \mathbf{1664}$$
  An exact match. Whenever your hand-calculated panel is off by a point or two, these hidden decimals are almost always why.

> **Deep Dive (Advanced)**
>
> - **Four-decimal precision and truncation**: Combat stats are stored to four decimal places (ten-thousandths). Writing a stat rounds to the nearest fourth decimal place (ties up), whereas multiplication and division truncate towards zero — so $-1.23456$ truncates to $-1.2345$.
> - **Safety bounds and stat locks**: Every stat update first clamps the result within safe lower and upper limits, then checks whether the stat is locked — if locked, the previous value stays untouched.
> - **Display rules by UI element**: Panel stats compute with full decimals and round down for display; combat damage numbers **round up** at the end of resolution; healing retains fractions internally; countdowns, resource gauges, and skill tooltips each follow their own rounding rules.

## 1.3 How ATK, HP and DEF Scale, Plus Equipment and Enemy Growth

HP, ATK, and DEF all follow the same straightforward formula:

$$\text{Final Stat} = \text{Base Stat} \times (1 + \text{Total Percentage Bonus}) + \text{Total Flat Bonus}$$

Numbers feed into this formula from **eight sources**:

- **Four base-stat sources**: character base, experience base, potential base, and Motive base.
- **Four bonus sources (percentage or flat)**: Methods, Simulations (including Epiphanies and Epiphany Upgrades), in-combat buffs, and Psyche (Motive secondary attributes also enter the matching bonus pool).

No matter whether a percentage bonus comes from gear, Methods, or combat buffs, every percentage bonus is **added together first**, applied once to the combined base stat, and then flat bonuses are added on top. Rate stats such as CRIT Rate, elemental DMG Bonus, RES, and Ultimate Charge Efficiency also generally add directly.

Note that **Psyche** ranks add directly to your static panel too — for example, Cynthia II gains `+30%` Ultimate Charge Efficiency at rank 2 and `+30%` Ultimate DMG at rank 4, while Rex gains `+8%` and `+15%` Resonance RES Penetration at ranks 2 and 6 respectively.

### Characters and Motives

Character and Motive base stats equal `Growth Base × Level & Breakthrough Multiplier`. For HP, a Lv. 1 character before breakthroughs takes `10.00%` of their growth base; by Lv. 80 (six breakthroughs) that climbs to `72.92%`, meaning Lv. 80 HP is `7.292×` Lv. 1 HP.

Normal Motive **Attune** tiers scale through `100% / 125% / 150% / 175% / 200%`, upgraded by consuming unequipped, unlocked duplicates of the same normal Motive (client tables only reserve an unimplemented placeholder universal item ID `11600001` on select 5★ Motives); the two **Deep Motives** cap at 6 breakthroughs and Attune 1 with no 7th breakthrough appearance. If a character's identity does not match the Motive's requirement, **you still keep 100% of the Motive's base stats** — only the identity-locked passive turns off. Taking a normal Motive to Lv. 80 seven breakthroughs also unlocks its breakthrough appearance and bumps its base stats one tier higher:

#### Table 1.2 Maximum-level character and Motive growth multipliers

| Target | HP | ATK | DEF |
| :---: | :---: | :---: | :---: |
| Character (Lv. 80, 6 breakthroughs) | 72.92% | 125.00% | 220.53% |
| Motive (Lv. 80, 6 breakthroughs) | 207.80% | 118.75% | — |
| Motive (Lv. 80, 7 breakthroughs) | 218.75% | 125.00% | — |

![Figure 1.1 Character, Motive and enemy growth curves](/guides/combat-guide/en/fig1_1_growth_curves_1_80_120.webp)

*Figure 1.1 Growth multipliers for characters and Motives across Lv. 1–80 and enemies across Lv. 1–120.*

Let us see how much ATK a **7th Motive breakthrough actually adds over 6 breakthroughs** at Lv. 80. Take a Lv. 80 (six breakthroughs) **Munin / Hugin** carrying *The Doppelganger Mystery* (Attune 1), all Methods unlocked, maxed 5★ Lv. 70 Head and Neck pieces, *The Last Leaf*, plus Stage 5 (Lv. 4) flat ATK and ATK % Addenda. Total ATK % bonus is $16\% + 8\% + 30\% + 14\% + 34\% = 102\%$, and total flat ATK is $324 + 325.5 + 85 = 734.5$.

- **Rough check with displayed integers**: Character base ATK shows `535`, the Motive shows `523` (6 breakthroughs) or `551` (7 breakthroughs), and displayed flat ATK sums to `734`. That gives $(535 + 523) \times 2.02 + 734 = 2871.16$ and $(535 + 551) \times 2.02 + 734 = 2927.72$.
- **Exact calculation with hidden decimals**: The Motive's true base ATK is $441 \times 1.1875 = 523.6875$ at 6 breakthroughs and $441 \times 1.25 = 551.2500$ at 7 breakthroughs, giving combined bases of `1,058.6875` and `1,086.2500`. Multiplying by `2.02` (truncated to four decimals) and adding `734.5000` yields **`2,873.0487`** and **`2,928.7250`** (displaying as **`2,873`** and **`2,928`**) — an actual gain of **`55.6763` ATK** from the 7th breakthrough.

### Implements, Epiphanies and Addenda

- **Implements (formerly Simulations; first four slots: Head, Neck, Off-Hand, Ornament)**: Drop at Lv. 20, 40, 60, and 70. A maxed 5★ Lv. 70 piece has a primary attribute equal to `10.00%` of its slot base — for instance, Neck ATK has a base of `3,255`, so a maxed Neck gives `325.5` ATK (displaying as `+325`); Head and Off-Hand each grant `1,764` HP; Ornament grants `248` DEF. Standard Ornament secondary attributes start at `10.00%` CRIT DMG and `24.00%` Resonance CRIT Multiplier. Across 1–5★, secondary attributes scale by `30% / 45% / 60% / 80% / 100%`, and each refinement adds `20%` of the starting value, doubling (`2×`) at max refinement. All 16 Implement sets have four-piece effects.
- **Epiphanies (fifth slot) and Study**: Primary attributes scale across 1–5★ by `50% / 60% / 70% / 85% / 100%`, and secondary attributes by `40% / 48% / 60% / 72% / 100%`. **Study** (secondary attribute upgrades across Lv. 0–5) scales through `100% / 160% / 220% / 280% / 340% / 400%`. For example, a 5★ *The Last Leaf* grants `+14%` ATK as its primary attribute.
- **Addenda (Ending Effect Rolls & Upgrades)**: Draw from 22 universal 4★ Ending Effects. Seventeen are stat effects (flat and percentage HP/ATK/DEF, CRIT Rate, CRIT DMG, Resonance CRIT, Resonance CRIT Multiplier, five attack-category DMG Bonuses, Break DMG, and Ultimate Charge Efficiency), scaling `1×–5×` across Stages 1–5 (table Lv. 0–4). The remaining five are skill-level effects up to `+3` (Stage 3), raising Basic Attack, Skill, Ultimate, Tactical Assault, or all four together. Each roll costs 10 Surplus materials and `10,000` Ounces. The configured pity threshold is 5; under client test logic, after 5 consecutive rolls without an effective hit (only "All Skill Level" is flagged effective in the normal pool), the 6th roll enters that Epiphany's dedicated pool (live server trigger timing is unverified). The four slots hold distinct effects, and rolling an already-held effect below max stage automatically upgrades its stage; dismantling an Epiphany refunds its base and Study-scaled Surplus plus `30%` of cumulative Addenda materials spent (rounded up).

> **The Last Leaf Addenda** (1.0.0.41) — At every rarity, the pity pool includes ATK%, CRIT Rate and CRIT DMG. The flat ATK in the example above is still available from the regular pool.

> **Current Release (1.0.0.41) Errata**: This guide was originally written on `1.0.0.26`. The terminology has been aligned to current release naming (**Implements** for the first four slots, **Study** for Epiphany Lv. 0–5 secondary-stat scaling, and **Addenda** for Ending Effect rolls), along with clarified pity timing and duplicate-roll upgrade rules.

### Enemy Level Growth and Room Scaling

Enemy HP, ATK, and DEF are calculated in two steps: first multiply the enemy's base stat by its **level growth multiplier**, then multiply by the stage's **room scaling multiplier** (other combat stats use their own room multipliers).

On the most common enemy growth curve, Lv. 80 HP, ATK, and DEF multiply by `124.0584`, `24.3886`, and `5.0000` respectively. Across Lv. 1–120, enemy DEF growth is especially clean:

$$\text{Enemy DEF Growth Multiplier} = 1 + 0.05 \times \text{Enemy Level}$$

For example, take a Lv. 80 enemy with `5,000` base HP and `200` base DEF inside a room with `1.10×` HP scaling and `1.00×` DEF scaling:

- Final HP: $5000 \times 124.0584 \times 1.10 = \mathbf{682{,}321.2000}$
- Final DEF: $200 \times 5.0000 \times 1.00 = \mathbf{1{,}000}$

> **Deep Dive (Advanced)**
>
> - **Compact stat aggregation formula** (separating out-of-combat, regular in-combat, isolated, and direct pools):
>   $$V = B\,(1 + P_{\text{out of combat}} + P_{\text{in combat}} + P_{\text{isolated}}) + A_{\text{out of combat}} + A_{\text{in combat}} + A_{\text{isolated}} + A_{\text{direct}}$$
>   Here $B$ is the four-source base value, $P$ the percentage pools, and $A$ the flat pools.
> - **Enemy stat truncation**: Both the level-growth step and the room-scaling step truncate towards zero to four decimal places and clamp within bounds; some modes also stack battlefield adjustment affixes on top of room scaling.

## 1.4 Buff Stacking, Mutual Exclusion and Internal Cooldowns

A few universal rules govern how combat buffs and debuffs behave:

- **Shared stacks and mutual exclusion**: Copies of the same buff from different characters can share a single stack cap and countdown timer while still tracking who applied each stack. When an effect scales linearly with stacks, $n$ stacks simply grant $n\times$ the single-stack value. Unrelated buffs coexist freely; only buffs sharing the same exclusion tag compare priority — higher priority overwrites lower priority, equal priority coexists, and lower priority cannot overwrite higher priority.
- **Switching off-field**: When a character swaps out, some buffs vanish immediately, some pause their effect while their timer keeps ticking, and derived buffs attached to a parent buff expire together with the parent.
- **Countdown behaviour**: Timed stackable buffs follow four timer patterns. The biggest rotation pitfall is knowing whether hitting again at max stacks refreshes the duration:

#### Table 1.3 Timed buff stack and duration rules

| On gaining a stack or replacing at max stacks | When the timer hits zero |
| :---: | :---: |
| Refresh duration to full | Clear all stacks at once |
| Refresh duration to full | Drop 1 stack and restart a full timer |
| Keep remaining time (no refresh) | Clear all stacks at once |
| Keep remaining time (no refresh) | Drop 1 stack and restart a full timer |

- **Internal cooldown (ICD)**: Applying the same effect multiple times can create independent instances. An independent ICD can trigger on the very first qualifying event; if a proc includes a probability roll, **a failed roll does not waste the cooldown**, and cooldowns keep ticking normally while off-field.
- **Anti-loop safeguard (isolated bonuses)**: Some effects convert one stat into another (e.g., "gain ATK equal to 15% of Max HP"). To prevent endless stat-conversion loops, converted HP, ATK, or DEF bonuses go into an **isolated pool**: they **count normally for damage, healing, and snapshots**, but **other conversion effects cannot read them** when querying your stats. Directly additive rate stats such as elemental DMG Bonus bypass this isolated pool, so later conversion checks still see them in full.

> **Deep Dive (Advanced)**
>
> - **Reject-at-max vs. single-stack decay**: All stacks under single-stack decay share one timer. When triggered at max stacks, a buff set to "replace oldest stack" follows the refresh and snapshot rules above; one set to "reject when full" leaves existing stacks, remaining duration, and snapshots completely untouched.
> - **Dynamic affix refreshes**: Beyond ordinary stacking, some affixes toggle dynamically with conditions, live-replace their previous delta whenever the source stat changes, or directly alter another buff's duration, stack cap, or tick interval. Cooldowns may track per condition, per affix instance, on a character-wide window, or on a periodic trigger.

## 1.5 Stat Snapshotting and Read Timing

When checking whether a hit benefits from a buff you just gained, remember one simple priority order from highest to lowest: **per-hit temporary bonus > frozen snapshot > current live stats**. Whichever layer matches first wins.

**Snapshotting** simply means the game takes a photo of the **attacker's** stats at the moment a skill is cast or a status is applied, and uses that saved photo for later hits or DoT ticks. The **defender's** stats (DEF, RES, Vulnerability, and so on) are **never snapshotted** — they are always read live every time a hit lands.

#### Table 1.4 Stat read timing across common combat paths

| Combat event | Attacker (or healer) stats | Defender (or recipient) stats |
| :---: | :---: | :---: |
| Multi-hit standard direct DMG | Read live on every hit | Read live on every hit |
| Single-hit instant affix (e.g. "+ATK on this hit") | Per-hit bonus takes top priority | Can also be overridden for that hit |
| Standard DoT / Heal-over-Time | Snapshotted on first application; **re-snapshotted on gaining a stack or replacing at max stacks** | Read live on every tick |
| Ordinary skill summons | Snapshotted on summon (individual hits can still gain per-hit bonuses) | Read live on every hit |
| Elemental Resonance | Contribution-weighted snapshot when the gauge fills | Read live on every hit or tick |
| Wall-collision knockback | Snapshotted on entering knockback | Read live on impact |
| Silvercraft | Uses the Silvercraft's own live stats | Read live on every hit |

![Figure 1.2 Stat aggregation, feedback prevention and snapshot reads](/guides/combat-guide/en/fig1_2_stat_aggregation_and_snapshot.webp)

*Figure 1.2 Combat stats versus conversion queries, and the priority order of per-hit bonuses, snapshots, and live stats.*

Here is a subtle rotation trap that can quietly cost you damage: if you apply a DoT while fully buffed, it keeps that high snapshot even after your buffs expire and even as stacks decay naturally. **However, if you add a stack or overwrite at max stacks after your buffs have dropped, the game takes a fresh snapshot at your lower current stats** — dragging down the damage of every stack on every remaining tick!

Let us run one quick numerical walkthrough tying together **isolated bonuses, summon snapshots, and DoT re-snapshotting**:

- Suppose a character has `1,000` base ATK, `+40%` regular ATK, and `+20%` isolated ATK. For dealing damage, their combat ATK is **`1,600`**; if another stat-conversion affix queries their ATK, it skips the isolated `+20%` and sees only $1000 \times (1 + 40\%) = \mathbf{1{,}400}$. By contrast, directly additive Ignis DMG Bonus (say `20% + 15% = 35%`) is not isolated, so conversion queries read the full `35%`.
- If you drop an ordinary summon while sitting at unbuffed `1,000` ATK, it locks in `1,000` ATK. Even if one specific hit gets a per-hit temporary boost up to **`1,200`** ATK, the very next hit drops right back to the snapshotted `1,000`.
- If you apply a DoT at your full buffed **`1,600`** ATK, it locks in `1,600`. Once the `+40%` buff expires and your live ATK falls to **`1,200`**, letting stacks decay naturally keeps every tick running on `1,600` — whereas adding a stack or refreshing at max stacks overwrites the snapshot down to `1,200`.

## 1.6 Summons and Silvercraft

Helpers that fight alongside you fall into two very different categories:

- **Ordinary skill summons**: Snapshot the caster's stats when summoned (some also inherit HP, track hit counts, or are untargetable, and some add their own bonus multiplier onto the attack's base multiplier). Whenever a summon lands a valid hit that carries Ultimate energy gain, **that energy goes straight to its owner** through the normal charging rules, and "on dealing damage" triggers forward to the owner as well. "On hitting a target" and "on a CRIT", however, still belong to the summon itself.
- **Silvercraft**: Run entirely on **their own independent combat stats** while following whoever is currently on-field. Their normal attacks **do not** generate Ultimate energy for the on-field character and do not forward "on dealing damage" triggers. Silvercraft are only brought into specific modes, so the standard combat examples throughout the rest of this guide focus on playable characters and ordinary skill summons.
