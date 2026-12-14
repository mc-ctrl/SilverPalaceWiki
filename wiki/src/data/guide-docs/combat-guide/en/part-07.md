A full Reactor in Hilbert's Hotel pays for two base Tactical Assaults. Who should get the second one? Check what it triggers, how many hits those effects deliver and whether the Main Character can survive until the next recharge. This part starts there and connects choices during a run to progress between runs.

## 7.1 Fixed Main Character and shared Reactor

Tiers of Glory, Tiers of Hardship and Tiers of Modernity each require at least two team members. The Main Character stays fixed alongside three Side Character slots. If the Main Character falls without an exemption, defeat resolves immediately. Surviving Side Characters cannot automatically take over. Check first whether survival effects cover the Main Character.

All 16 entries start at 100% HP, 0% permanent Silverdrips and 50% temporary Silverdrips. At capacity 100 that covers one base Tactical Assault. Entry synchronisation determines actual starting values. A Tactical Assault selects a Side Character and checks the team balance against that slot's cost. All 21 profiles cost 50, and all 269 Catalysts add 0 at every level. The 66.5 in Figure 7.1 is the starting value before the character adjustment. Budget 50 points per cast. Free casts can separately waive eligibility requirements or payment.

Side Characters have a −100% modifier to Silverdrip generation on hit, cancelling the default multiplier. Check independent flat amounts and direct recharge separately. Shared Reactor payments reduce elements proportionally as in [§6.4](/guides/mechanics/combat-guide/part-06/#en-sec-6-4). Spending from 100 down to 50 leaves 20 of an original 40 points in one element.

#### Table 7.1 Hotel bonuses when a character deals damage on field

| Final DMG bonus | Character | Stun bonus |
| :---: | :---: | :---: |
| 0 | Munin, Hugin, Alf, Bentham, Ashley, Rex | None |
| +10% | Lorin, Captain Kaboom, Cordelia, Tinsley | +100% |
| +60% | Firtho, Grimm, Argos, Skink, Susan, Feys, Gucia, Gratia, Red Rose, Cynthia II, Morgane | None |

> **[Precision & Edge-Case Details]** The Hotel grants these bonuses on entry. For each hit, check who deals the damage and whether that character is on field at that moment. For example, an on-field hit by Lorin gains +10% Final DMG and +100% Stun. Putting Lorin in a side slot does not grant those bonuses to the Main Character's attacks. Apply any event bonuses separately.

![Figure 7.1 Combat and progression in Hilbert's Hotel](/guides/combat-guide/en/fig7_1_hilbert_combat_and_loop.webp)

*Figure 7.1 Side Characters share temporary Silverdrips. After checkout, Membership Stamps, Rebate Points and Weekly Merits advance separate rewards.*

## 7.2 Catalyst forms, pools and shops

There are 111 base, 101 reshaped and 57 reformed Catalysts. Of these, 109 cap at level 3 and 160 at level 1. To assess a build, check the entry's candidate pool, then shop and unlock conditions. Catalogue pairs show how forms relate. Whether you can collect both materials to Reform *Butterfly Crystal* in one run depends on actual offers.

#### Table 7.2 Base and reshaped forms by entry pool

| Theme and enemy level | Shared | Tiers of Glory 20–40 | Tiers of Glory 50 | Tiers of Hardship 30–40 | Tiers of Modernity 30–40 | Tiers of Modernity 50 |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Candidates | 78 | 40 | 64 | 46 | 46 | 60 |
| Pairs | 39 | 20 | 32 | 23 | 23 | 30 |

The Lv. 60 and 75 entries for all three themes and Lv. 50 Tiers of Hardship use the Shared pool. The six pools contain 334 slots covering **39 pairs and 78 distinct Catalysts**. Shops sell only base forms from these pools. At Lv. 30 and 40, Tiers of Modernity has 23 base forms but lists only 19 in the shop, omitting *Cat's Eye*, *Fire Quartz*, *Smoky Citrine* and *Purpurite Grains*. Pool membership, unlocking and drawing an item are separate conditions. Slot counts alone cannot give draw probabilities.

The effect determines damage type. A Catalyst may change a hit's flat damage according to its source without changing the calculation path. *Fire Quartz* and *Spinel* deal True DMG. For *Molten Sulphur*, separate the ATK and flat terms.

**Resonance Blessing.** The Hotel Blessing *Sublime Resonance* grants the team **+7.5% Final DMG Bonus** and attempts an extra same-element Resonance trigger whenever Resonance occurs (still subject to the target's state).

**Filtering tip.** These 12 reshaped forms have filter categories that differ from their detail elements — Blazing Alum, Fulgurite Copper, Ultra Vibrathrite, Rhythmite, Rosickýite, Glacimarite, Thunderbolt Ash, Seabed Iron, Matte Gold, Teardrop Tanzanite, Rose Quartz and Antarcticite. The detail element matches the damage. Clear the type filter if an item is missing.

![Figure 7.2 Catalyst forms and six candidate pools](/guides/combat-guide/en/fig7_2_catalyst_evolution_and_pool.webp)

*Figure 7.2 Base and reshaped forms enter pools in pairs. Actual Boosted, Reshape and Reform options and weights depend on the run.*

## 7.3 Privilege Cards, Mementos and damage gains

Check character restrictions first when choosing Privilege Cards, then distinguish combat bonuses from benefits between runs. Match character-specific cards to the deployed team. The 54 Mementos divide into 6, 14, 14 and 20 from lowest to highest quality. Shops cover only 25.

*Rainy Night Pursuit*, *Singer of Love*, *Divided Attention* and *Lovely Sugar* each give their designated character +225% to both Ultimate DMG Bonus and Ultimate Charge Efficiency. The former enters the Ultimate damage pool and the latter changes charging. *Lovely Sugar* also switches Cynthia II's Ultimate. The regular Privilege Card shop omits it. How to obtain it remains unconfirmed. The enhanced Ultimate creates two identical moon fields on the same frame. See [§5.6](/guides/mechanics/combat-guide/part-05/#en-sec-5-6) for pull radius, force and duration.

> **[Implementation vs. In-Game Text]** *Shears of Golden Boughs* and *Hidden Spike* cost 400 each. The Shears grant +50% general DMG Bonus and inflict 50% vulnerability on the holder. The Spike grants +100% general DMG Bonus and inflicts 100% vulnerability. Each grants another +25% Final DMG. Calculate the two damage layers separately and check whether the Main Character can survive the extra damage.

Suppose you have 60% general and 30% elemental bonuses with no other Final DMG increase. Buying *Shears of Golden Boughs* alone gives relative output $2.40\div1.90\times1.25\approx1.5789$. Choosing *Hidden Spike* instead gives $2.90\div1.90\times1.25\approx1.9079$. With existing Final DMG bonuses, replace the last factor with the ratio of Final DMG multipliers after and before purchase.

**Trigger tip.** *Plucking the Strings* converts Resonance CRIT above 100% into Resonance CRIT Multiplier. Below 100% the negative difference may actually reduce the multiplier. The direct-damage chance trigger for *Runaway Carriage* has neither a displacement threshold nor a 0.5s ICD. It deals True DMG equal to 0.5% of current HP. The regular shop omits this card and availability remains unconfirmed.

## 7.4 Four Exploit types and trigger counts

Let $B$ be each track's initial value, $a$ the sum of its flat bonuses and $r$ the sum of multiplier bonuses. Only Flurry uses the temporary flat bonus $h$ and only Pummel uses the temporary multiplier $l$. Set unused terms to zero. Each track's final Exploit value is

$$
S=(B+a+h)(1+r+l).
$$

#### Table 7.3 Starting values and main uses of the four tracks

| Track | Initial value | What to check |
| :---: | :---: | :---: |
| Flurry Exploit | 6.25 | Probability per check and eligibility for extra hits |
| DoT Exploit | 12.5 | Whether the tick interval is accepted and how stack caps combine |
| Pummel Exploit | 25 | Effective elapsed time on the timer |
| Crush Exploit | 62.5 | Flat values of specific effects and the damage window during weakness |

*Learning the Ropes* mentions Flurry and Pummel. In practice it adds 2 to the base multiplier term on all four tracks and sharply reduces Resonance Efficiency. Tripling the initial value works only when flat and other multiplier bonuses are zero.

### Flurry probabilities by hit

*Spiritual Amplification* adds $0.0128S$ to trigger chance. *Lucky Card* changes the default probability multiplier from 1 to 2. With base probability $p$ the combined value is $P=2(p+0.0128S)$. Each hit requires a random number strictly below its threshold. Effects linked to *Sustain Pedal* can check $P,P-1,\ldots,P-4$ in turn. The expected hit count per eligible opportunity is

$$
E=\sum_{j=0}^{m-1}\min(1,\max(0,P-j)).
$$

Use $m=1$ for a single hit and $m=5$ when the linked pedal is active. Only specified effects support extra hits, including some Catalysts outside the pools. *Ovation of the World* requires unlocking and starts at 40% for the first hit. *Lucky Pendant* retains its cooldown and single-hit limit.

### DoT intervals and stacks

Consider a periodic effect with a base interval of 1000 ms and a duration of 5s. With *Sanguine Kiss* alone, $k=0.016$. *Bloody Goblet* has a haste duration and cooldown of 10s each. At haste stacks $n>0$ use $k=0.032n$ for Goblet alone and $k=0.032n+0.016$ with Kiss too. Goblet handles the calculation during haste. The Kiss-only branch writes the interval only at zero haste stacks.

$$
T=1000\max(0.25,1-kS)\quad\text{ms}.
$$

> **[Implementation vs. In-Game Text]** A shortened interval must equal an integer number of milliseconds exactly. With Goblet alone at one stack and DoT Exploit 25, the game accepts 250 ms. With Kiss alone at Exploit 20, subtracting 0.32 from 1 in binary floating-point arithmetic gives a value just below 0.68. The interval comes out at 679.9999999999999 ms. It fails the integer check despite being close to 680 ms. Keep the previous valid interval.

*Scarlet Masque* adds a flat $\lfloor S/6.25\rfloor$ and *Nightmare Corruption* adds 1 to the multiplier. With both, the cap is $(\text{base cap}+\lfloor S/6.25\rfloor)\times2$. Interval and stack updates apply separately. The 0.25 lower bound is a ratio specific to these formulas. It establishes neither a universal 250 ms minimum nor an immediate refresh for every effect already ticking.

### Pummel timing and the Crush window

The Pummel timer runs for 300s after starting or resetting and updates elapsed time every 0.1s. The first check passes automatically. Later checks require the specified time. With the relevant acceleration effect, multiply elapsed time by $S/25$. At Exploit 50, for example, 3 real seconds count as 6 seconds.

The Crush weakness marker lasts 16s by default. *Gloaming Dusk* sets a fixed 5s extension for 21s total. Triggering again does not stack the extension to 10s. The marker runs independently of the target's own Stun duration.

![Figure 7.3 Four Exploit types and activation limits](/guides/combat-guide/en/fig7_3_four_momentum_curves.webp)

*Figure 7.3 The left panel compares trigger counts. The right marks rejected DoT intervals. The bottom lists starting values for all four tracks.*

## 7.5 Theme routes and enemy scaling by step

After choosing an entry, check its route, enemy level and Catalyst pool. First and repeat visits follow the same route. Each theme has one starting entry. The other 13 require clearing the preceding level and some also have count requirements. Tiers of Hardship and Tiers of Modernity share an additional prerequisite.

#### Table 7.4 Entries by theme and enemy level

| Theme | Enemy level | Final step | Levels with elite endpoints |
| :---: | :---: | :---: | :---: |
| Tiers of Glory | 20, 30, 40, 50, 60, 75 | 8, 12, 12, 12, 13, 13 | 60, 75 |
| Tiers of Hardship | 30, 40, 50, 60, 75 | 12, 12, 13, 13, 13 | 50, 60, 75 |
| Tiers of Modernity | 30, 40, 50, 60, 75 | 12, 12, 12, 13, 13 | 60, 75 |

Match levels to final steps in order. Lv. 20 Tiers of Glory offers two candidate event groups only at step 3. Other routes offer two groups at steps 3, 6, 7 and 8. Doors and event order depend on the run.

At a fork, check whether your team needs healing. Shops offer both recovery and purchases, while Encounters depend on the choices offered. Base prices in Hospitality Vouchers are 180 per Catalyst, 120, 180, 360 or 720 per Privilege Card and 180, 300 or 400 per Memento. Refreshes cost 20, 30 or 50. If the refresh costs 20, keep at least 420 Vouchers to afford *Shears of Golden Boughs* should it appear.

Apply enemy level growth before step scaling. Let $T(x)$ truncate towards zero to four places and clamp to range. $b$ is the base stat, $g$ growth, $q$ step scaling and $\Delta q$ the extra wave bonus. The final stat is

$$
X=T\!\left(T(bg)\times(q+\Delta q)\right).
$$

> **[Precision & Edge-Case Details]** Each step limits points to $[-2{,}147{,}483{,}648,2{,}147{,}483{,}647]$. Zero base scaling counts as 1×. The highest tier recommends level 80 and uses Lv. 75 enemy growth. Eight entries end at step 12 and use its multipliers.

All seven entries reaching step 13 end with an elite fight. All 16 entries cap endless waves at 1, so actual calculations use $\Delta q=0$. Only in a hypothetical multi-wave run would wave $w$ add $2w$ and $1.5w$ to HP and ATK multipliers respectively, leaving DEF unchanged. Add wave bonuses to step scaling without compounding across waves.

![Figure 7.4 Route endpoints and enemy stat multipliers](/guides/combat-guide/en/fig7_4_hilbert_step_and_endless_scaling.webp)

*Figure 7.4 Each route stops at its entry's endpoint. Multiple waves illustrate only where the bonuses enter.*

## 7.6 Membership Privileges, Rebate Points and Weekly Merits

Each theme uses its own Hospitality Voucher for purchases during a run. Icons can overlap with the Hilbert's Hotel Voucher. Check item names and uses. Icons alone establish neither interchangeability nor carry-over between runs.

#### Table 7.5 Resources and goals between runs

| Resource | Progress | Main use |
| :---: | :---: | :---: |
| Membership Stamp | 50 per node, 2700 total | Unlock 24 tiers and 54 nodes of Membership Privileges |
| Rebate Points | 100 per level, initial cap 20 levels, full track 30 levels | Hotel Points Exchange. Full rewards include 450 Reactor Crystals and 260,000 Ounces. |
| Weekly Merits | 500 per tier, 6 tiers totalling 3000 | Tracks starting at World Levels 1 and 4 each include 50 Reactor Crystals and respectively 60,000 and 120,000 Ounces. |

Membership Privileges begin at the starting stage of Tiers of Glory. For the cheapest route, take the union of mandatory prerequisites and pay for shared nodes once. Where alternatives are allowed, compare total costs for complete paths. *VIP Certification* and *Lucky Perks* both require multiple prerequisites. The full tree adds 4000 base HP, 450 ATK and 225 DEF. All seven elements get 5% bonus, 5% amplification and 5% penetration each.

**Privilege tip.** *Special Assurance* mentions only ailment damage but provides 5% general amplification that also works on ordinary damage. This applies at a different stage from the Final DMG bonuses in Table 7.1.

Hotel levels 15 and 30 correspond to *Distinguished Hotel Guest* and *Welcome, Detective* respectively. A separate 20 levels belong to *Scarlet Sojourn* and do not count towards the Hotel. Check the game screen separately for season end, the exchange deadline and availability of rewards above level 20.

First-time rewards across 16 entries total 9000 Reactor Crystals, 1,280,000 Ounces and 128 copies of *The Science of All Things: Volume III*. Another 7 achievements grant 50 Reactor Crystals in total. Check-In Incentives cost 60 Vitality each across all three themes. Of 16 entries, 15 list optional rewards. Weekly free attempts default to 0. Check the actual balance and payout at confirmation.

> **[Implementation vs. In-Game Text]** At Lv. 30 in all three themes, moving from step 11 to step 12 lowers listed Rebate Points from 140 to 100, raises Membership Stamps from 40 to 50 and raises Weekly Merits from 450 to 500. Payment at step 11 on early checkout remains unconfirmed. These figures alone do not establish an advantage to leaving early.

## 7.7 Three-step checks (Case Studies 7.1–7.5)

### Case Study 7.1 Molten Sulphur and Exposed Weakness

1. **Set up.** To hold the damage fraction after DEF at 0.5, assume combat Lv. 90 and 1100 target DEF. The defence constant is then also 1100. This is a hypothetical calculation. Character progression still caps at Lv. 80. Use 3000 ATK, 60% general and 30% Ignis bonuses, *Shears of Golden Boughs* and no critical hits. Assume each hit meets its own trigger conditions and all other modifiers are neutral.
2. **Separate the layers.** *Molten Sulphur* scales with 112.5% of ATK. Its flat term is combat level times a coefficient of 22.5 times Flurry Exploit. With Flurry Exploit at 50, only the ATK term passes through DEF, giving $(3000\times0.5\times1.125+90\times22.5\times50)\times2.40=247{,}050$. *Exposed Weakness* has zero ATK scaling and adds 100 flat damage per point of Crush Exploit. At 150 points, the flat term is $100\times150=15{,}000$. The standard damage formula gives $15{,}000\times2.40=36{,}000$. The card also grants 5% Final DMG.
3. **Resolve.** Without the entry adjustment the first gives $247{,}050\times1.25=308{,}812.5$, rounding up to **308,813**, and the second $36{,}000\times1.30=46{,}800$. For an on-field character in Table 7.1 who gains +60% Final DMG, the results are $\lceil247{,}050\times1.85\rceil=$ **457,043** and $36{,}000\times1.90=$ **68,400** respectively.

### Case Study 7.2 Trigger chances above 100%

1. **Set up.** Use a base chance of 40% with *Spiritual Amplification* and *Lucky Card*. Count one opportunity that has passed cooldown and other prerequisites.
2. **Substitute.** At Flurry Exploit 84.375, $P=(0.4+84.375\times0.0128)\times2=2.96$. Without the pedal only 1 hit triggers. With the pedal the first two checks pass automatically and the third has a 96% chance, giving **2.96 hits** on average.
3. **Check the cap.** At Flurry Exploit 174.375, $P=5.264$ and the expectation caps at **5 hits**. Switching to *Lucky Pendant* with base chance 30% and Flurry Exploit back at 84.375 gives 2.76 but still allows at most **1 hit**.

### Case Study 7.3 Tick intervals and stacking

1. **Set up.** Use a base interval of 1000 ms and one haste stack. Sample DoT Exploit from 1.25 to 62.5 in steps of 1.25 for 50 points.
2. **Correct for precision.** Kiss alone at Exploit 20 and Goblet alone at Exploit 10 both give 680 ms on paper. Both produce 679.9999999999999 in floating point and fail. Goblet alone at Exploit 25 reaches the ratio floor and successfully sets **250 ms**.
3. **Check.** Kiss alone, Goblet alone and both together have **10, 3 and 4** rejected samples respectively. These counts do not measure combat failure probabilities. At Exploit 25 and base cap 1 with *Scarlet Masque* and *Nightmare Corruption*, the cap is $(1+4)\times2=$ **10 stacks**.

### Case Study 7.4 Tiers of Glory elite endpoint at enemy Lv. 75

1. **Set up.** Assume base HP, ATK and DEF of 1920, 28 and 200 and Lv. 75 growth of 102.0359, 22.4035 and 4.75. These inputs illustrate the multipliers only.
2. **Substitute.** Step 13 uses 486, 1.5 and 2 respectively. For example, grow HP to 195,908.928 before multiplying by 486. Apply the same precision at each step below.

#### Table 7.6 Step scaling with the same assumed base stats

| Step | HP | ATK | DEF |
| :---: | :---: | :---: | :---: |
| 1 | 58,772.6784 | 376.3788 | 950 |
| 5 | 347,895.0743 | 501.8384 | 950 |
| 12 | 21,158,164.224 | 940.947 | 1425 |
| 13 | 95,211,739.008 | 940.947 | 1900 |

**Step three · Hypothetical check.** Using the step 13 multipliers at wave 15 would add 30 to the HP multiplier and 22.5 to the ATK multiplier. HP would scale by $516/486$ to **101,089,006.848** and ATK by 16 to **15,055.152**. The actual elite endpoint uses the last row of Table 7.6.

### Case Study 7.5 Working back from membership goals to runs

1. **Set up.** From zero, *VIP Certification*, *Lucky Perks* and *Lock Forcing* require at least 12, 26 and 34 nodes respectively, costing 600, 1300 and 1700 Stamps. The full tree costs 2700. Initial and full point goals are 2000 and 3000. The Weekly Merits goal is 3000.
2. **Substitute.** Assume one payout per run at the selected step. Required runs equal $\lceil \text{target amount}\div\text{amount per run}\rceil$. At Lv. 40 Tiers of Glory, for example, each run grants 80 Stamps. Since $2700\div80=33.75$, allow 34 runs.

#### Table 7.7 Runs assuming a single step reward

| Entry and step | Stamps / Points / Weekly Merits | Full tree | Initial 20 levels | Full 30-level equivalent | Maximum Weekly Merits |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Tiers of Glory Lv. 30 endpoint | 50 / 100 / 500 | 54 | 20 | 30 | 6 |
| Tiers of Glory Lv. 40 endpoint | 80 / 150 / 1000 | 34 | 14 | 20 | 3 |
| Tiers of Glory Lv. 75 endpoint | 100 / 200 / 1500 | 27 | 10 | 15 | 2 |
| Tiers of Glory Lv. 30 step 11, hypothetical | 40 / 140 / 450 | 68 | 15 | 22 | 7 |

**Step three · Check run counts.** Lv. 75 Tiers of Glory takes 10 runs for the initial points goal and 15 for the full equivalent. The latter does not guarantee access to level 30 rewards this season. The table neither accumulates rewards step by step nor assumes payment for early checkout.
