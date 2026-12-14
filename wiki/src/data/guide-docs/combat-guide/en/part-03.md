**Resonance Efficiency affects how fast a gauge fills. Resonance CRIT affects the damage multiplier for each hit once it fills.** Each enemy has seven independent elemental gauges. When one fills, weight attacker stats by the points actually consumed in that cycle, then calculate each hit separately. The character who fills the last gap contributes only their own share.

**Per-hit formula.** Reuse the shield function $H$ and the Final DMG, zone and block calculation $T$ from Part 2. Let $A$ be weighted ATK, $L_{\text{Resonance}}$ the level coefficient, $m$ the effective hit multiplier and $f$ the flat value. First find the base before Resonance CRIT and Resonance RES.

$$Q=(A L_{\text{Resonance}}m+f)\,M_2 M_3 M_{\text{RES}}$$

$$D_{\text{instant}}=T\!\left(H\!\left(QV U_{\text{Resonance}}\right)M_{\text{Resonance RES}}\right)$$

$$D_{\text{per tick}}=H\!\left(Q M_{\text{Resonance RES}}\,nV\right)$$

$M_2$ is the DMG Bonus multiplier, $M_3$ amplification and $M_{\text{RES}}$ the corresponding elemental RES multiplier. Multiply the base by all three to obtain $Q$. $V$ is this hit's actual damage multiplier after rolling Resonance CRIT and $M_{\text{Resonance RES}}$ the separate Resonance RES multiplier.

Both paths skip DEF scaling, ordinary CRIT, Break DMG and DEF Reduction. For instant damage, $U_{\text{Resonance}}$ uses the fraction left after non-stunned reduction, or the Stun damage taken multiplier during Stun or weakness, then applies the fraction left after Parry. DoT uses current stacks $n$ per tick and skips state, Parry and Final DMG. Apply difficulty scaling, limits and rounding up per hit. Sharing still delays shields as in Part 2. The number of damage pop-ups alone cannot identify the path.

**Matching descriptions to multipliers when Alf triggers Extreme Heat**

- **Buildup.** Alf's passive reads “Alf's Resonance Efficiency is increased.” It adds points per hit. Standard direct hits receive no extra points from the target's Resonance Accumulation, even during Stun. Neither stat directly multiplies Extreme Heat damage.
- **Hit multiplier and bonuses.** Extreme Heat uses 390% on the main target and 97.53% on each nearby enemy. “increases their Ignis DMG” belongs to layer two and “amplifies Ignis DMG” to layer three. Even when an Ultimate fills the gauge, Ultimate DMG Bonus does not apply again to Extreme Heat.
- **Two resistances.** Ignis RES Penetration affects only Ignis RES. Morgane's post-Tactical Assault effect “Increases the Resonance RES Penetration of all characters in the team” offsets Resonance RES with half the net difference. Apply both multipliers separately.
- **Resonance CRIT.** With Blank Page, Alf's Tactical Assault grants her 7% Resonance CRIT for 16s. With Righteous Clause, each stack of Ruthless Law grants Rex 14% Resonance CRIT Multiplier. The former affects trigger probability and the latter the distribution after a trigger. Without a trigger $V$ equals 1.

> **[Implementation vs. In-Game Text]** Gucia's tutorial uses the phrase “increasing the Amplitude Coefficient of all characters in the team.” The corresponding stat on the panel is **Resonance CRIT Multiplier**. Her base Ultimate amplifies team DMG. With Supernatural Enthusiast, it also raises the team's Resonance CRIT Multiplier by 24% for 50s. This 24% affects only the distribution of multipliers after a trigger.

**One Extreme Heat hit.** Assume weighted ATK of 2000, level coefficient 1, Ignis DMG +20%, amplification +10%, Ignis RES 10%, Resonance RES 20% and zero penetration of either kind. With no shields or other modifiers, single-multiplier damage on the main target is $2000\times3.90\times1.20\times1.10\times0.90\times0.90=8339.76$, displaying **8340**. The two 0.90 factors come from full Ignis RES and half Resonance RES. On a 2× roll, double before rounding up to display **16,680**.

## 3.1 Elemental buildup and Resonance Efficiency

**Resonance Efficiency**

$$M_{\text{efficiency}}=1.015^{e/0.015}$$

$e$ is the attacker's Resonance Efficiency bonus for this hit. Each additional 1.5% multiplies efficiency by 1.015. At $e=15\%$ the exponent is 10 and the multiplier about 1.1605. At 24% the exponent is 16 and the multiplier about 1.2690.

**Attack modifier and target accumulation rate**

$$M_{\text{move}}=\max(0,1+p_{\text{move}}),\qquad R_{\text{buildup}}=\begin{cases}\text{target Resonance Accumulation}&\text{eligible during Stun or weakness}\\1&\text{otherwise}\end{cases}$$

$p_{\text{move}}$ is the applicable move bonus. Use 0 if absent or unused. During Stun or weakness, $R_{\text{buildup}}$ takes the pre-hit rate of 100%–150% only for **direct Pursuit hits** (and True DMG with base input, though no current move has any); **standard direct hits** always use 1.

**Points per hit**

$$\Delta G=\left\lceil B_{\text{input}} M_{\text{efficiency}}M_{\text{move}} R_{\text{buildup}}\right\rceil$$

$B_{\text{input}}$ is this hit's base contribution at the current skill level. Multiply by the three factors above and round up to get gauge gain $\Delta G$. Standard direct DMG, direct Pursuit Attack DMG and True DMG can contribute. Periodic damage and Resonance damage itself cannot. Gauges do not decay when you stop attacking.

> **[Precision & Edge-Case Details]** Keep four decimals for the base and exponential multiplier. Truncate products with efficiency and the move factor towards zero. If eligible, apply the target rate and round to nearest with ties up. Round up when adding points. The move factor has a lower bound of zero.

> **[Implementation vs. In-Game Text]** Bentham's Parry Counter, its follow-up and the special Parry Counter lack usable per-level Glacies buildup values. When estimating hits to Resonance, flag these two entries as unknown. Substituting Basic Attack values or assuming zero buildup can skew the result.

![Figure 3.1 Resonance buildup, efficiency curve and snapshot carry-over](/guides/combat-guide/en/fig3_1_resonance_accum_and_efficiency.webp)

*Figure 3.1 From one hit to a full gauge. Each cycle consumes points in order and carries excess points forward with their original snapshots.*

## 3.2 Multiple contributors and Resonance damage

Each contribution records the contributor's ATK, bonuses, penetration, Resonance CRIT, Resonance CRIT Multiplier and other stats at that hit. A full gauge consumes the oldest points first until it reaches threshold $T$. If contribution $j$ supplies $g_j$ points this cycle, its weight for each stat $X$ is $g_j/T$.

$$w_j=\frac{g_j}{T},\qquad X_{\text{Resonance}}=\sum_j w_j X_j,\qquad \sum_j g_j=T$$

$j$ indexes hits in order. $w_j$ is this contribution's share of the cycle, $X_j$ a stat recorded on that hit and $X_{\text{Resonance}}$ its weighted result. For ATK this gives $A$ from the opening formulas. Weight penetration, bonuses, Resonance CRIT and Resonance CRIT Multiplier separately using the same shares.

A single hit can cross several thresholds. Each full gauge triggers separately. Excess points retain their original stats and count only as consumed in later cycles. Extra points from a heavy hit can bring the next trigger forward. Only the amount needed to finish this gauge counts now.

If two characters each fill half the gauge, average ATK and DMG Bonus separately before using the per-hit formula. Averaging two complete damage results can give the wrong product of ATK and bonus. Read each target's RES separately and use the half-difference rule in [§2.6](/guides/mechanics/combat-guide/part-02/#en-sec-2-6) for Resonance RES.

**Calculating the two resistances separately**

$$M_{\text{RES}}=\max(0,1+P-R),\qquad M_{\text{Resonance RES}}\approx1+\frac{P_{\text{Resonance}}-R_{\text{Resonance}}}{2}$$

$P$ and $P_{\text{Resonance}}$ are contribution-weighted elemental and Resonance penetration. $R$ and $R_{\text{Resonance}}$ are the recipient's matching elemental and Resonance RES. Use decimals for all four. The second expression omits the four-place rounding in §2.6.

> **[Precision & Edge-Case Details]** Normalise weights by points actually consumed. Individual calculations remain subject to fixed-point truncation. These examples use a level coefficient of 1.00. The Resonance RES multiplier applies in stage three for instant damage and stage one for DoT. At 50% Resonance RES and zero Resonance RES Penetration it gives 0.75×. Calculate elemental RES separately from the target's stats.

## 3.3 Resonance CRIT triggers and damage multipliers

Instant Resonance DMG and Resonance DoT both use two rolls. The first checks **Resonance CRIT** $p$ for a trigger. The second uses **Resonance CRIT Multiplier** $t$ to weight the tiers and draw this hit's damage multiplier. Weight both stats by contribution and convert to decimals. Alf, Bentham and Rex each have two Methods nodes granting +3.6% Resonance CRIT apiece for +7.2% total.

**First roll · Trigger check**

$$q=\frac{c+1}{10{,}001}$$

$c$ is the threshold for Resonance CRIT $p$, with 1 unit per 0.01 percentage points. Cap Resonance CRIT at 100% for probability and expectation. Draw an integer uniformly from 0 to 10,000. A result at or below $c$ triggers. $q$ is the actual trigger probability. At 80% this gives $c=8000$ with 8001 successful outcomes.

**Second roll · Actual damage multiplier**

$$V=\begin{cases}1&\text{no trigger}\\1+O+k&\text{triggered, tier }k\text{ selected}\end{cases}$$

$O$ is the base offset from Table 3.1 and $k$ the selected tier from 0 to 4. After a trigger draw another independent integer from 0 to 10,000. Select the first tier whose cumulative weight reaches the roll. With offset 0 and tier 2, damage scales by 3.

#### Table 3.1 Weight interpolation and tier offsets by Resonance CRIT Multiplier

| Resonance CRIT Multiplier | Five tier weights | Base offset |
| :---: | :---: | :---: |
| 0%–100% | Interpolate linearly from $P_0$ to $P_1$ | 0 |
| 100%–200% (excluding 200%) | Interpolate linearly from $P_1$ to $P_2$ | 0 |
| From 200% | Interpolate from $P_1$ to $P_2$ using the fractional part of $t$ | $\lfloor t-1\rfloor$ |

The three anchors $P_0$, $P_1$ and $P_2$ have integer weights (10,000 total per set) of $(10{,}000,0,0,0,0)$, $(2000,6500,1000,500,0)$ and $(0,2000,6500,1000,500)$ respectively.

**Tier weights**

$$w_k=\left\lfloor(1-u)P_{\text{left},k}+uP_{\text{right},k}+0.5\right\rfloor$$

On the left, $w_k$ is the integer weight of tier $k$. Choose the two anchors from Table 3.1. $P_{\text{left},k}$ and $P_{\text{right},k}$ are their respective weights for tier $k$. The interpolation fraction $u$ equals $t$ at 0%–100%. Above 100% use the fractional part of $t$. At 150% Resonance CRIT Multiplier, $t=1.50$. Each anchor contributes half, giving tier 0 a weight of $(2000+0)/2=1000$.

**Expected multiplier per hit**

$q_k$ is the conditional probability of drawing tier $k$ after a trigger. Divide the number of rolls it covers by 10,001. At 150% Resonance CRIT Multiplier, 1001 outcomes (0–1000) still fall in tier 0 after triggering and deal only 1× damage. Weight each tier's extra multiplier and multiply the sum by first-roll probability $q$ for the mean extra multiplier.

$$\mathbb{E}[V]=1+q\sum_{k=0}^4q_k(O+k)\approx1+p\,t$$

> **[Precision & Edge-Case Details]** Calculate $q$ using integer thresholds from 0 to 10,000. At 0% Resonance CRIT the trigger probability is still $1/10{,}001$. At 100% it is guaranteed. Round interpolated weights to integers before the second roll and include each cumulative boundary. Assign any uncovered final rolls to the last tier. Below 200% Resonance CRIT Multiplier even a trigger can yield 1×. From 200% and 300% the minimum after triggering is 2× and 3× respectively. Some effects can force instant Resonance critical hits, prohibit critical hits or set a specific multiplier.

![Figure 3.2 Distribution and expectation of Resonance CRIT damage multipliers](/guides/combat-guide/en/fig3_2_amplitude_fission_distribution.webp)

*Figure 3.2 The left panel conditions on triggering. The right includes failed triggers. The expected multiplier is approximately $1+p\,t$.*

## 3.4 Seven Resonance Effects and absorption across targets

The table below lists the effects, timing and base multipliers for a single standard trigger with no absorption, rounding each hit's multiplier to four decimal places before summing for one target.

#### Table 3.2 Effects, timing and full-hit multipliers for the seven Resonances

| Element / Effect | What happens at full gauge | Multipliers per target |
| :---: | :---: | :---: |
| Ignis / Extreme Heat | The target explodes, splashing other enemies within 2 m on the same frame (excluding the main target). | Main **390%**, each nearby enemy **97.53%** |
| Glacies / Zero Degrees | The target enters Zero Degrees and takes 5 automatic Glacies hits, starting at 0.5s and repeating every 0.3s through 1.7s. | 46.82% × 5 = **234.10%** |
| Fulmen / Superconductivity | The target becomes Overloaded for up to 10s. Each eligible hit triggers an extra shock, up to 5 times. | 93.63% × 5 = **468.15%** |
| Gravitas / Dark Star | A spherical Gravity Field forms under the target with a 3.2 m radius (no sustained pull). It bursts after about 0.20s, followed by pulses at 0.35s and 0.85s. | 187.26% + 140.45% × 2 = **468.16%** |
| Radiatio / Decay | A Decay Zone with a 7.5 m radius forms under the target. Damage starts after about 0.40s and repeats every 0.25s for 5 ticks (spanning 1s). | 93.63% × 5 = **468.15%** |
| Alba / Purification | Two waves hit within 7.5 m of the target: the first at about 0.1s and the second 1.0s later (at 1.1s) as the field closes. | 156.05% × 2 = **312.10%** |
| Ferrugo / Disintegration | The target enters Disintegration, taking small Ferrugo ticks at 0.2s, 0.6s and 1.0s (3 ticks), with a large single-target detonation simultaneous with the final tick at 1.0s. | 62.42% × 3 + 436.95% = **624.21%** |

**Why do Dark Star and Decay differ by 0.01 percentage points?** Before rounding, Dark Star is 187.263% + 140.44725% × 2 and Decay is 93.6315% × 5, both totalling 468.1575%. Rounding each hit to four decimals gives 468.16% and 468.15% respectively. Because Dark Star front-loads more damage into its opening hit, an enemy leaving early loses a different share of each total.

**How absorption affects hit multipliers and radius**

$$m=m_0+\frac{S}{20{,}000},\qquad R_{\text{actual}}=R_0\left(1+\frac{S}{20{,}000}\right)$$

Dark Star, Decay and Purification drain the matching gauge from every other living enemy on the battlefield and clear the corresponding snapshots. The original damage radius does not limit this drain. $S$ is total points absorbed, $m_0$ the unrounded base hit multiplier and $R_0$ the original radius. Every 200 points add 1 percentage point to the hit multiplier $m$ and 1% of the original radius to the effective radius $R_{\text{actual}}$.

When Purification absorbs 1200 points, each hit rises from 156.0525% to 162.0525% and the radius expands from 7.50 m to 7.95 m. A lone enemy offers no other gauges to absorb.

![Figure 3.3 Multipliers, timing and absorption gains for all seven effects](/guides/combat-guide/en/fig3_3_seven_resonance_effects_profile.webp)

*Figure 3.3 Theoretical base multipliers, timing and absorption gains for Dark Star, Decay and Purification. For sustained effects, targets must stay in range for the relevant hits.*

> **[Precision & Edge-Case Details]** The 25% movement slow from a full Zero Degrees gauge disappears as soon as the gauge clears, lasting about one frame. Positive standard direct DMG, direct Pursuit Attack DMG, True DMG and instant Resonance DMG can trigger Superconductivity, with recursive triggers limited. Dark Star and Decay each run for one cycle; including spawn and removal, their nominal field lifetimes are about 1.487s and 1.637s respectively.

> **[Implementation vs. In-Game Text]** The team screen's Resonance formula uses level and team averages. Combat uses contribution snapshots for the current full gauge. The screen also lists Phase Transition with +42.7% Final DMG for everyone when the team has three different elements. Its activation in combat remains unconfirmed. The examples use only verified multipliers.

## 3.5 Three-step checks (Case Studies 3.1–3.2)

### Case Study 3.1 Two contributors to Purification, carry-over and absorption

Assume an Alba threshold of 1500 points. With 1600 ATK and +20% DMG Bonus, teammate B contributes 200 points. Character A has 3200 ATK, +80% DMG Bonus and +24% Resonance Efficiency. Assume A's ordinary and heavy hits both deal standard direct DMG with base inputs of 343 and 647 points respectively. When A hits, the target is already stunned with 150% Resonance Accumulation, 30% extra damage taken during Stun and 50% Resonance RES. Compare only the first Purification hit at the single multiplier. Assume other net penetration and resistance factors are neutral.

1. **Estimate.** Treating +24% efficiency as 1.24× turns a base contribution of 343 into 426 points. Dividing whole contributions by 1500 would also include carry-over in this cycle.
2. **Calculate buildup precisely.** The exponential factor becomes 1.2690. Both hits skip the target's 150% rate. A contributes $\lceil343\times1.2690\rceil=436$ points on an ordinary hit and $\lceil647\times1.2690\rceil=822$ on a heavy hit. Three ordinary hits bring the total to 1508 points. A heavy final hit brings it to 1894. Both consume B's 200 and A's 1300 this cycle, freezing **2986.6667** ATK and **+72.00%** DMG Bonus. The remaining 8 or 394 points retain A's stats. A single 3200-point hit can trigger twice and carry over 200.
3. **Check damage.** Convert Purification's first-hit rate of 156.0525% to a multiplier and round it to four decimal places. Multiply frozen ATK by this rate, the DMG Bonus factor, the factor for extra damage taken during Stun and the Resonance RES multiplier. By hand, $2986.6667\times1.5605\times1.72\times1.30\times0.75\approx7815.98$. With intermediate truncation and single-precision rounding, the three stages give 8016.3926, 10,421.3105 and 7815.9829, which rounds up to **7816**. Absorbing 1200 points from another enemy increases the radius from 7.50 m to 7.95 m. Add 6 percentage points before rounding the multiplier to 1.6205. Damage reaches 8116.5005 and rounds up to **8117**, a gain of about 3.84%.

### Case Study 3.2 Extreme Heat damage, splash and expected Resonance CRIT

Assume frozen ATK of 2800, layer-two DMG Bonus +75%, layer-three amplification +15% and ordinary Ignis penetration and RES of 10% each. Resonance RES Penetration is 10%, Resonance RES 50%, Resonance CRIT 80% and Resonance CRIT Multiplier 150%. The main target is in its normal state with another enemy of equal resistances within 2 m.

1. **Estimate.** Using $1+0.8\times1.5$ gives an expected 2.20×. This works for mental arithmetic. Individual multipliers depend on two discrete rolls.
2. **Calculate precisely.** The Resonance RES multiplier gives $1+0.5\times(10\%-50\%)=0.80$. The main target takes $2800\times3.90\times1.75\times1.15\times0.80=17{,}581.2$ at the single multiplier, rounding up to **17,582**. Splash at 97.53% gives about 4396.6523 before rounding and displays **4397**. The second roll uses $(1000,4250,3750,750,250)$ and the first triggers with probability $8001/10{,}001$.
3. **Check the result.** Weighting Table 3.3 gives an expected multiplier of about **2.199910×**, equivalent to **38,677.06** before rounding. Rounding each tier up first and then weighting gives expected displayed damage of about 38,677.62.

#### Table 3.3 Six outcomes for the main target of Extreme Heat

| Outcome | Total multiplier | Unconditional probability | Damage rounded up |
| :---: | :---: | :---: | :---: |
| No trigger | 1× | 19.9980% | 17,582 |
| Trigger, no extra multiplier | 1× | 8.0074% | 17,582 |
| Trigger, extra 1× | 2× | 33.9975% | 35,163 |
| Trigger, extra 2× | 3× | 29.9978% | 52,744 |
| Trigger, extra 3× | 4× | 5.9996% | 70,325 |
| Trigger, extra 4× | 5× | 1.9999% | 87,906 |
