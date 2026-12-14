An ATK bonus may change your current stats or affect just one hit. To judge its value, find the stat pool it enters and check when the attack reads that pool.

## 1.1 Combat terminology and character base stats

The seven elements are Ignis, Glacies, Fulmen, Gravitas, Radiatio, Alba and Ferrugo. Conditions such as Motive passives check six identities — Hero, Guardian, Outlaw, Victim, Saviour and Witness. Combat roles include Skill Striker, Resonance Striker, Hybrid Breaker, Skill Breaker, Resonance Breaker, Universal Support, Skill Support, Resonance Support, Sustain Healer, Skill Healer and Resonance Healer.

Base Stats include HP, ATK, DEF, CRIT Rate and CRIT DMG. Advanced Stats such as Resonance CRIT, Resonance CRIT Multiplier, Break DMG, DEF Ignore, Ultimate Charge Efficiency and Healing Bonus each have their own conditions. **Skill DMG Bonus** here applies to active Skills. **Secondary ATK DMG Bonus** requires the hit itself to count as a Secondary ATK. No specific move has been confirmed to qualify. Do not apply the bonus just because a hit follows another attack or comes from a teammate.

The 21 playable profiles represent 20 distinct characters. The two protagonist profiles, Munin and Hugin, share base stats, growth, innate combat constants and Methods. Before her story unlock, Ashley may appear as Cinderella or a masked icon.

#### Table 1.1 Lv. 80 base stats after six breakthroughs with all Methods unlocked

The table lists HP, ATK and DEF in that order, retaining four decimal places after growth for recalculation. Munin and Hugin count as two profiles.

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

## 1.2 Fixed-point precision and rounding

The character screen uses two formats for its 27 attributes. It rounds the base, bonus and total down separately.

- **Whole points.** HP, ATK, DEF and Break Exploit appear in points. ATK of 1664.3586 displays as 1664. A Break Exploit value of 550 means 550 points. Percentage affixes for HP, ATK and DEF display separately as percentages.
- **Percentages to two decimal places.** This covers CRIT Rate, CRIT DMG, Resonance CRIT, Resonance CRIT Multiplier, Break DMG, DMG Bonus, Ultimate Charge Efficiency, Healing Bonus, Healing Received Bonus, DEF Ignore and bonuses for seven elements and six attack categories. Enter 5.00% CRIT Rate as 0.05. At 50.00% CRIT DMG the base critical multiplier is 1.50.

The six categories are Basic Attack, Charged Attack, Skill, Execution, Ultimate and Tactical Assault. Resonance damage has a separate critical check. Resonance CRIT determines the trigger chance. Resonance CRIT Multiplier sets the probabilities of the individual damage multipliers after a trigger.

> **[Precision & Edge-Case Details]**
>
> - Combat stats use four decimal places. Conversion rounds to the nearest value, taking the higher value on a tie. Fixed-point multiplication and division truncate towards zero, so $-1.23456$ becomes $-1.2345$.
> - Combat stats saturate at the signed numeric limits and clamp to their individual bounds before stat locks apply. A lock can preserve the previous value.
> - Calculate with hidden decimals first and check the display last. Damage rounds up at the final stage. Healing retains fractions. Countdowns, resource bars and skill descriptions each have their own display rules.

## 1.3 Eight stat sources, equipment and enemy growth

HP, ATK and DEF each have a base value built from the character, experience, potential and Motive contributions. Methods, Simulations, buffs and Psyche feed the percentage or flat bonus pools. Motive secondary attributes also enter the appropriate bonus pool.

$$V=B(1+P_{\text{out of combat}}+P_{\text{in combat}}+P_{\text{isolated}})+A_{\text{out of combat}}+A_{\text{in combat}}+A_{\text{isolated}}+A_{\text{direct}}$$

Here $B$ is the base value, $P$ a percentage bonus and $A$ a flat bonus. Add the percentages from all three sources, multiply the base once, then add flat bonuses. Rates such as CRIT Rate, DMG Bonus, RES and Ultimate Charge Efficiency generally add directly. Psyche can also grant permanent stats. Cynthia II gains 30% Ultimate Charge Efficiency at rank two and 30% Ultimate DMG at rank four. Rex gains 8% and 15% Resonance RES Penetration at ranks two and six respectively.

### Characters and Motives

Each stat has a fixed growth base. At Lv. 1 before any breakthroughs, HP is 10.00% of that base. At Lv. 80 after six breakthroughs it reaches 72.92%, or 7.292 times the starting HP. Motive HP and ATK follow the same principle. Attune scales the relevant affix or effect, typically through 100%, 125%, 150%, 175% and 200%. Universal materials work too. An identity mismatch retains the Motive's base stats but disables identity-specific passives. A Lv. 80 Motive can unlock its breakthrough appearance after seven breakthroughs.

#### Table 1.2 Growth multipliers at maximum level

| Source | HP | ATK | DEF |
| :---: | :---: | :---: | :---: |
| Character, Lv. 80, six breakthroughs | 72.92% | 125.00% | 220.53% |
| Motive, Lv. 80, six breakthroughs | 207.80% | 118.75% | — |
| Motive, Lv. 80, seven breakthroughs | 218.75% | 125.00% | — |

![Figure 1.1 Character, Motive and enemy growth curves](/guides/combat-guide/en/fig1_1_growth_curves_1_80_120.webp)

*Figure 1.1 Growth multipliers for characters and Motives at Lv. 1–80 and enemies at Lv. 1–120.*

### Simulations, Epiphanies and Upgrades

- **Simulations** occupy the Head, Neck, Secondary Weapon and Accessory slots and drop at Lv. 20, 40, 60 and 70. At 5★ Lv. 70, the primary stat takes 10.00% of the base value for that slot. The Neck slot starts from 3255 ATK, giving 325.5 ATK even though the panel shows +325. Head and Secondary Weapon each grant 1764 HP, and Accessory grants 248 DEF. Standard Accessory secondary attributes start at 10.00% CRIT DMG and 24.00% Resonance CRIT Multiplier respectively. Across 1–5★, secondary attributes scale by 30%, 45%, 60%, 80% and 100%. Each refinement adds 20% of the initial value, reaching 2× at maximum refinement. All 16 sets have four-piece effects.
- **Epiphanies** occupy the fifth slot. Across 1–5★, primary attributes scale by 50%, 60%, 70%, 85% and 100%, and secondary attributes by 40%, 48%, 60%, 72% and 100%. Secondary attribute refinement scales through 100%, 160%, 220%, 280%, 340% and 400%. The primary attribute of 5★ *The Last Leaf* is ATK +14%.
- **Epiphany Upgrades** offer 22 universal 4★ affixes. The 17 numerical ones cover flat and percentage HP, ATK and DEF, CRIT Rate, CRIT DMG, Resonance CRIT, Resonance CRIT Multiplier, five attack categories' damage, Break DMG and Ultimate Charge Efficiency. Across Lv. 0–4 they scale from 1× to 5×. Five skill-level affixes reach +3, raising Basic Attack, Skill, Ultimate, Tactical Assault or all four together. Each attempt costs 10 materials and 10,000 Ounces. The fifth draws from that Epiphany's guaranteed pool. The four slots cannot repeat an affix. Dismantling returns 30%, rounded up.

### Enemy level growth and room scaling

Multiply enemy HP, ATK and DEF by level growth, then by room scaling. Other combat stats use their own room multipliers. On one example curve, Lv. 80 HP, ATK and DEF scale by 124.0584, 24.3886 and 5.0000 respectively. From Lv. 1 to Lv. 120 the DEF multiplier is $1+0.05L$, where $L$ is enemy level.

> **[Precision & Edge-Case Details]** Each step truncates towards zero to four decimal places and clamps the result. Battlefield adjustments can further modify room scaling. The battlefield supplies the starting stats. Known multipliers let you recalculate from a given base value. Without one, they give only a relative scale.

## 1.4 Buff stacks, affixes and internal cooldowns

When several characters apply the same buff, they can share a stack count and timer while retaining ownership of their individual stacks. With linear scaling, $n$ stacks grant $n$ times the bonus of one stack. Different buffs normally work independently. If they share an exclusion tag, higher priority wins and equal priorities can coexist. Switching removes some buffs immediately. Others only work on field but keep counting down off field. An effect tied to another buff can disappear when that buff ends.

#### Table 1.3 Timers for limited-duration buffs

| Successful stack or replacement | Shared timer expires |
| :---: | :---: |
| Reset duration | Clear all stacks |
| Reset duration | Remove one stack and restart the full timer |
| Keep remaining time | Clear all stacks |
| Keep remaining time | Remove one stack and restart the full timer |

> **[Precision & Edge-Case Details]** Gradual stack loss uses a single timer. At the cap, a buff may replace its oldest stack or reject the application. Rejection preserves the count, timer and snapshot. When planning a rotation, check whether another hit at full stacks actually refreshes the duration.

Repeated copies of an affix can operate independently. Effects may accumulate, switch on and off with conditions, replace the previous modifier as a source stat changes or alter a buff's duration, stack cap or tick interval. Cooldowns can run per condition, per affix instance, across a character's shared timing window or on a periodic trigger. An independent internal cooldown (ICD) allows the first eligible trigger. A failed chance roll consumes no cooldown. The timer continues off field.

**Feedback prevention** includes certain bonuses derived from existing stats in combat totals while excluding them from affix conversion calculations. Isolated ATK, DEF and HP modifiers still affect damage, healing and snapshots. Additive rates such as elemental DMG Bonus can return to the direct bonus pool, where later conversions can read them.

## 1.5 Stat snapshots and timing

The game checks **per-hit override, frozen snapshot, then live stats**, stopping at the first match. An override can change a stat or isolated modifier for the current hit until the event ends. A frozen snapshot preserves the attacker's stats at capture. The calculation uses the target's available stats at the time of resolution.

#### Table 1.4 Snapshot timing in common combat situations

| Event | Attacker or source | Defender or healing recipient |
| :---: | :---: | :---: |
| Standard multi-hit direct DMG | Read on each hit | Read on each hit |
| One-off instant affix | Per-hit override takes priority | Per-hit overrides also possible |
| DoT or healing over time | Freeze on application, refresh on successful stacking or replacement at the cap | Read on each tick |
| Ordinary skill summon | Freeze on spawn, allow temporary per-hit overrides | Read on each hit |
| Elemental Resonance | Weight contributor snapshots when the full gauge triggers | Read at each resolution |
| Knockback into a wall | Lock when knockback starts | Read on collision |
| Silvercraft | Use its own combat stats | Read at each resolution |

![Figure 1.2 Stat aggregation, feedback prevention and snapshot reads](/guides/combat-guide/en/fig1_2_stat_aggregation_and_snapshot.webp)

*Figure 1.2 Combat and affix calculations and the priority of per-hit overrides, frozen snapshots and live stats.*

Apply a periodic effect while your stats are high and later ticks can retain those stats. Natural stack loss preserves the snapshot. A successful stack or replacement after a buff expires takes a fresh snapshot and can reduce subsequent damage or healing per stack.

## 1.6 Summons and Silvercraft

Ordinary skill summons snapshot the caster's stats when they appear. Each summon has its own rules for inherited HP, hit limits and invincibility. On hit, a summon can add its own multiplier to the attack's base rate and pass eligible Ultimate charge to the caster. Effects triggered by dealing damage can also transfer to the caster, while on-hit and on-CRIT effects still check the unit that attacked.

Silvercraft uses independent stats and follows whoever is on field. Its standard attacks forward neither Ultimate charge nor damage-dealt triggers to the controlled character. Mode rules restrict where you can bring Silvercraft, so the standard combat examples use characters and ordinary skill summons.

## 1.7 Three-step checks (Case Studies 1.1–1.3)

### Case Study 1.1 Gratia's hidden decimals

Gratia is Lv. 70 with five breakthroughs. Equip 5★ *The Cinderella Mystery* at the same level and stage, 5★ Lv. 70 *The Monarch as State* and *Fox's Cunning, Lion's Might* at refinement level 1, and 5★ *The Last Leaf*.

1. **Estimate from displayed components.** Use 371 and 412 base ATK from character and Motive, 194 and 325 flat ATK and a combined 46% bonus. This gives $(371+412)\times1.46+194+325=1662.18$, suggesting **1662** ATK.
2. **Recalculate at full precision.** Character base ATK is $341\times1.0883=371.1103$ and Motive base ATK is $399\times1.0345=412.7655$, totalling 783.8758. Flat bonuses give $194.4000+325.5000=519.9000$. Truncating the percentage contribution towards zero gives 360.5828 for **1664.3586** total ATK.
3. **Check the display.** Rounding down at the end gives **1664**. Dropping each fraction separately underestimated ATK by 2 points.

### Case Study 1.2 Six versus seven Motive breakthroughs at the same level

Use Lv. 80 Munin / Hugin (Protagonist) after six breakthroughs with *The Doppelganger Mystery* at Attune rank 1, all Methods unlocked, fully refined 5★ Lv. 70 Head and Neck pieces, *The Last Leaf* and Lv. 4 flat and percentage ATK Upgrades. Bonuses total $16\%+8\%+30\%+14\%+34\%=102\%$ and flat additions total $324+325.5+85=734.5$.

1. **Estimate from displayed values.** Motive base ATK displays as 523 and 551 after six and seven breakthroughs respectively. Character base ATK is 535. Individually rounded flat values total 734. The estimates are $(535+523)\times2.02+734=2871.16$ and $(535+551)\times2.02+734=2927.72$.
2. **Recalculate at full precision.** Motive base ATK is $441\times1.1875=523.6875$ and $441\times1.25=551.2500$. Adding the character gives 1058.6875 and 1086.2500. Multiply by 2.02, truncate and add 734.5000 for **2873.0487** and **2928.7250**, a difference of 55.6763.
3. **Check the display and compare enemy scaling.** The character screen shows **2873** and **2928**. Separately, assume a Lv. 80 enemy starts with 5000 HP and 200 DEF. Apply growth of 124.0584 and 5, then room scaling of 1.10 and 1.00 respectively for **682,321.2000 HP** and **1000 DEF**. These starting values are illustrative only.

### Case Study 1.3 Two readings of the same stats and a summon snapshot

1. **Estimate from the screen.** With 1000 base ATK, regular ATK +40% and isolated ATK +20%, the total is **1600**. Using this directly overestimates the input to a conversion affix.
2. **Trace the stat read.** The conversion sees only $1000(1+0.40)=\mathbf{1400}$. Directly additive Ignis DMG Bonus $20\%+15\%=35\%$ remains visible. An ordinary summon created earlier locks in 1000. After a local override to **1200** for one hit, the next hit starts from the frozen 1000 again.
3. **Check state changes.** Apply DoT at **1600** ATK to snapshot 1600. When the regular +40% expires, live ATK drops to **1200**. Natural stack loss still uses 1600. Only a successful addition or replacement updates the snapshot to 1200.
