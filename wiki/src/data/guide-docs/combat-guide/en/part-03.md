You can sum up the entire Resonance system in one sentence: **Resonance Efficiency controls how fast you fill the elemental gauge, and Resonance CRIT controls how hard each Resonance hit spikes once the gauge fills.**

Every enemy carries seven independent elemental gauges — one per element. When a gauge hits capacity, the game does not just look at whoever landed the finishing hit; instead, it computes a **contribution-weighted average of everyone who filled that gauge** to snapshot the attacker stats for the whole cycle, then resolves each Resonance hit or tick.

Back in [§2.1](/guides/mechanics/combat-guide/part-02/#en-sec-2-1), we wrote out the full formulas for instant Resonance DMG and Resonance DoT. Both paths **skip DEF, ordinary CRIT, Break DMG, and DEF Reduction**, scaling instead with **Resonance CRIT** and **Resonance RES** (instant Resonance applies Resonance RES *after* shields and continues into Final DMG / hit-zone / block; Resonance DoT applies Resonance RES *before* shields and skips state multipliers and Final DMG).

Take **Alf triggering Extreme Heat** to see exactly where each tooltip slots in:

- **Gauge buildup speed**: The passive *"Alf's Resonance Efficiency is increased"* speeds up elemental buildup per hit, without directly boosting Extreme Heat's damage. Also, on standard direct hits, the enemy's **Resonance Accumulation** stat does not amplify buildup even if the enemy is stunned.
- **Multipliers and DMG bonuses**: Extreme Heat deals `390%` base multiplier to the main target and splashes `97.53%` to other enemies within 2 m on the same frame. *"increases their Ignis DMG"* enters Layer-2 DMG Bonus, and *"amplifies Ignis DMG"* enters Layer-3 DMG amplification. Note that even if an Ultimate landed the triggering hit, Extreme Heat itself never benefits from **Ultimate DMG Bonus**.
- **Two resistances multiply separately**: *Ignis RES Penetration* offsets enemy Ignis RES 1-for-1, whereas Morgane's Tactical Assault (*"Increases the Resonance RES Penetration of all characters in the team"*) offsets enemy Resonance RES at **half** the net difference.
- **Resonance CRIT stats**: Alf's *Blank Page* adds `+7%` **Resonance CRIT** for 16s after a Tactical Assault (raising the **trigger chance**); Rex's *Righteous Clause* adds `+14%` **Resonance CRIT Multiplier** per stack of *Ruthless Law* (pushing up the **post-trigger multiplier tiers**). Failed rolls deal `1×`.

> **Pitfall Note**: Gucia's in-game tutorial wording says *"increasing the Amplitude Coefficient of all characters in the team"* — that term refers to **Resonance CRIT Multiplier** on the stat panel. Her base Ultimate amplifies team DMG, and once *Supernatural Enthusiast* is unlocked, casting her Ultimate also grants the whole team `+24%` **Resonance CRIT Multiplier** for 50s, lifting the post-trigger multiplier distribution.

Let us plug quick numbers into one Extreme Heat hit: take `2,000` weighted ATK, Resonance level coefficient `1`, `+20%` Ignis DMG Bonus, `+10%` DMG amplification, enemy `10%` Ignis RES and `20%` Resonance RES (zero penetration, no shields or other modifiers). A `1×` hit on the main target deals:

$$2000 \times 390\% \times 1.20 \times 1.10 \times 0.90 \times 0.90 = 8{,}339.76 \to \text{rounds up to } \mathbf{8{,}340}$$

Notice the two `0.90` factors at the end: the first subtracts the full `10%` Ignis RES, and the second subtracts half of `20%` Resonance RES (`10%`). If this hit rolls a `2×` Resonance CRIT, it doubles first (`16,679.52`) and rounds up to **`16,680`**.

> **Deep Dive (Advanced)**
>
> - **Compact single-hit Resonance reference**: Using the Chapter 2 notation with $Q = (A L_{\text{Resonance}} m + f)\,M_2 M_3 M_{\text{RES}}$:
>   $$D_{\text{instant}} = T\!\left(H\!\left(Q V U_{\text{Resonance}}\right) M_{\text{Resonance RES}}\right),\qquad D_{\text{per tick}} = H\!\left(Q M_{\text{Resonance RES}}\,n V\right)$$
>   Multi-hit Resonance effects cannot be classified as instant vs. DoT just by counting pop-ups — always check which calculation path each effect actually uses.

## 3.1 Elemental Buildup and Resonance Efficiency

**Resonance Efficiency** on your stat panel is not a simple linear bonus — it compounds exponentially: **every `+1.5%` Resonance Efficiency multiplies your buildup rate by `1.015`**:

$$\text{Resonance Efficiency Multiplier} = 1.015^{\text{Resonance Efficiency} \div 1.5\%}$$

Two handy benchmarks: `15%` Resonance Efficiency is $1.015^{10} \approx 1.1605\times$, and `24%` is $1.015^{16} \approx \mathbf{1.2690\times}$ — noticeably stronger than treating `24%` as a flat `1.24×`.

The elemental points one hit injects into the enemy's gauge follow a crisp formula:

$$\text{Points Injected per Hit} = \left\lceil \text{Base Input} \times \text{Resonance Efficiency Multiplier} \times \max(0,\ 1 + \text{Move Rate Bonus}) \times \text{Target Resonance Accumulation} \right\rceil$$

Keep two practical rules in mind:

1. **Standard direct hits ignore Target Resonance Accumulation during Stun**: While an enemy is stunned or weakened, only **direct Pursuit Attack DMG** (or True DMG with base elemental input, though none currently exist) multiplies by the target's `100%–150%` Resonance Accumulation rate. Standard direct hits always treat that factor as `1`.
2. **Gauges never decay between hits**: Only standard direct DMG, direct Pursuit Attack DMG, and True DMG add elemental buildup — DoTs and Resonance damage themselves add zero buildup. Points already inside a gauge never drain over time if you stop attacking.

> **Pitfall Note**: In the current build, **Bentham's Parry Counter (including derived counters) and special Parry Counter** are missing normal per-level Glacies elemental buildup entries. If you are counting exact hits to fill a Glacies gauge with Bentham, treat those moves separately rather than copying Basic Attack buildup values or assuming zero buildup.

![Figure 3.1 Resonance buildup, efficiency curve and snapshot carry-over](/guides/combat-guide/en/fig3_1_resonance_accum_and_efficiency.webp)

*Figure 3.1 From single-hit buildup to a full gauge: each cycle consumes points in arrival order and carries excess points forward with their original attacker snapshots.*

> **Deep Dive (Advanced)**
>
> - **Truncation order**: Base input and the exponential efficiency multiplier keep four decimal places; intermediate products of efficiency and move rate bonus truncate towards zero step by step; when Target Resonance Accumulation applies, it multiplies in and rounds ties up; finally, the total rounds up to an integer written into the gauge. The move rate bonus factor floors at `0`.

## 3.2 Multi-Contributor Weighted Snapshots

Every time an attack injects points into an elemental gauge, the game records a snapshot of that attacker's ATK, DMG Bonuses, RES Penetration, Resonance CRIT, and Resonance CRIT Multiplier. When the gauge fills, the cycle calculates a **contribution-weighted snapshot** based strictly on how many points each contributor supplied to *this* cycle:

- Points are consumed in **first-in, first-out** order until they reach the exact gauge threshold for one cycle.
- Each contributor's weight equals `Points Consumed from Contributor in This Cycle ÷ Gauge Threshold`.
- **Excess carry-over**: If a heavy hit overshoots the threshold, the leftover points are never wasted and never skew the current cycle — they **keep the original attacker's exact snapshot** and roll straight into the next cycle's starting pool. If one massive hit crosses two thresholds at once, it triggers two independent cycles back-to-back!

Note that weighting **averages each stat (ATK, DMG Bonus, penetration, etc.) first and then evaluates the damage formula once** — it does *not* compute separate damage numbers per character and average them afterwards. Enemy Elemental RES and Resonance RES are still read live on each hit or tick.

Let us run a **two-character Alba Purification** walkthrough to see exponential efficiency and carry-over in action. Take an enemy with a `1,500`-point Alba gauge. Support B (`1,600` ATK, `+20%` DMG Bonus) injects `200` points first, then Main DPS A (`3,200` ATK, `+80%` DMG Bonus, `+24%` Resonance Efficiency) takes over while the enemy is stunned (`150%` Resonance Accumulation, `50%` Resonance RES, zero net elemental RES/penetration, plus an assumed `+30%` Stun DMG Vulnerability — note that enemies currently default to `0%` and no character grants this buff yet). Suppose A's standard direct normal hit has `343` base input and heavy hit has `647`:

1. **Per-hit injection**: `+24%` Resonance Efficiency multiplies by `1.2690` (estimating linearly with `1.24` would undercount `343` as `426`), and standard direct hits skip the target's `150%` Resonance Accumulation. Thus A injects $\lceil 343 \times 1.2690 \rceil = \mathbf{436}$ points per normal hit and $\lceil 647 \times 1.2690 \rceil = \mathbf{822}$ points per heavy hit.
2. **Filling the gauge and carrying over**: Three normal hits from A reach $200 + 436 \times 3 = 1{,}508$ points (swapping the 3rd hit to heavy reaches `1,894`). Either way, this cycle consumes exactly B's `200` points and A's first `1,300` points, giving weighted ATK $(200 \times 1600 + 1300 \times 3200) \div 1500 = \mathbf{2{,}986.6667}$ and weighted DMG Bonus **`+72.00%`**. The leftover `8` or `394` points carry into the next cycle under A's snapshot (and a single `3,200`-point hit would trigger two full cycles at once and carry `200` points forward).
3. **First Purification burst**: Purification's first hit has `156.05%` base multiplier (rounded from `156.0525%`), and `50%` enemy Resonance RES halves to a `0.75×` multiplier. With the assumed `30%` Stun DMG Vulnerability, $2986.6667 \times 1.5605 \times 1.72 \times 1.30 \times 0.75 \approx 7{,}815.98$, rounding up to **`7,816`** (or **`6,013`** at the current `0%` Stun DMG Vulnerability default without the `1.30×` factor).

> **Deep Dive (Advanced)**
>
> - **Weighted snapshot and dual-RES reference**: Let contributor $j$ supply $g_j$ points consumed by this cycle ($\sum_j g_j = T$) with weight $w_j = g_j / T$. Each attacker stat averages as $X_{\text{Resonance}} = \sum_j w_j X_j$, while Elemental RES and Resonance RES multiply independently as $M_{\text{RES}} = \max(0, 1 + P - R)$ and $M_{\text{Resonance RES}} \approx 1 + (P_{\text{Resonance}} - R_{\text{Resonance}})/2$.
> - **Step-by-step intermediate values for the Purification walkthrough** (level coefficient `1.00`): Accounting for four-decimal truncation and single-precision rounding, the three stages yield `8,016.3926`, `10,421.3105`, and `7,815.9829`, rounding up to the same **`7,816`**.

## 3.3 Resonance CRIT Triggers and Multiplier Distributions

Both instant Resonance DMG and Resonance DoT use a two-step roll for Resonance CRIT (on the character tree, Alf, Bentham, and Rex each have two Methods nodes granting `+3.6% × 2 = +7.2%` Resonance CRIT):

1. **Roll 1 (Did it trigger?)**: Checked against weighted **Resonance CRIT** (capped at `100%`). If Roll 1 fails, the hit deals a flat **`1×`**.
2. **Roll 2 (Which integer multiplier did it roll?)**: If Roll 1 succeeds, the game draws one multiplier from **five consecutive integer tiers** weighted by **Resonance CRIT Multiplier**. Watch this key breakpoint:
   - **Below `200%` Resonance CRIT Multiplier**: Even when Roll 1 succeeds, Roll 2 can **still land on the +0 tier and deal `1×`**.
   - **From `200%` onwards**: The guaranteed floor after triggering jumps to **`2×`** (no more `1×` duds on a proc).
   - **From `300%` onwards**: The guaranteed floor jumps to **`3×`**, and so on.

Even though individual hits bounce between integer tiers, the **long-run average multiplier** follows a remarkably simple rule of thumb that is accurate to four decimal places:

$$\text{Expected Resonance CRIT Multiplier} \approx 1 + \text{Resonance CRIT} \times \text{Resonance CRIT Multiplier}$$

For example, at `80%` Resonance CRIT and `150%` Resonance CRIT Multiplier, quick mental maths gives $1 + 0.80 \times 1.50 = \mathbf{2.20\times}$ — virtually identical to the exact six-branch discrete expectation of **`2.199910×`**!

Let us test this on an **Extreme Heat burst**: take `2,800` weighted ATK, `+75%` Layer-2 DMG Bonus, `+15%` Layer-3 amplification, `10%` Ignis RES Penetration cancelling `10%` Ignis RES, `10%` Resonance RES Penetration vs. `50%` Resonance RES (`0.80×`), `80%` Resonance CRIT, and `150%` Resonance CRIT Multiplier against an unstunned main target with a second enemy inside 2 m:

- **Main target (`1×` hit)**: $2800 \times 390\% \times 1.75 \times 1.15 \times 0.80 = 17{,}581.2 \to$ rounds up to **`17,582`**.
- **Nearby splash (`97.53%` multiplier)**: `4,396.6523` before rounding → displays **`4,397`**.
- **Main target long-run average**: Mental maths gives $17581.2 \times 2.20 \approx 38{,}678.6$; using the exact discrete roll expectation (`2.199910×`) gives **`38,677.06`** pre-rounding (or **`38,677.62`** when averaging the rounded-up integer damage of each tier).

![Figure 3.2 Distribution and expectation of Resonance CRIT damage multipliers](/guides/combat-guide/en/fig3_2_amplitude_fission_distribution.webp)

*Figure 3.2 Left: integer multiplier distribution conditional on triggering. Right: overall distribution including failed rolls — long-run expectation closely tracks $1 + p\,t$.*

> **Deep Dive (Advanced)**
>
> - **Two-round discrete rolls and three-anchor interpolation**:
>   Roll 1 draws uniformly from `0–10,000` and succeeds whenever the draw is $\le c$ (`1` per `0.01%`), giving exact trigger probability $q = (c+1)/10001$ (`0%` still has `1/10,001`; `100%` is guaranteed). On success, Roll 2 draws `0–10,000` across five tiers $k = 0\text{–}4$ with multiplier $V = 1 + O + k$, using base offset $O$ and interpolated weights $w_k = \lfloor x_k + 0.5 \rfloor$ (cumulative weights match inclusively, with any uncovered tail assigned to the final tier; special effects may force, forbid, or lock multipliers):
>
> | Multiplier $t$ | Unrounded weight $x_k$ | Offset $O$ |
> | :---: | :---: | :---: |
> | $0 \le t \le 1$ | $(1-t)P_{0,k}+tP_{1,k}$ | 0 |
> | $1 < t < 2$ | $(2-t)P_{1,k}+(t-1)P_{2,k}$ | 0 |
> | $t \ge 2$ | $P_{1,k}-u(P_{1,k}-P_{2,k})$ | $\lfloor t-1 \rfloor$ |
>
> For $t \ge 2$, let $u = t - \lfloor t \rfloor$. Use double precision. Subtract the anchor weights first, multiply the difference by $u$, then subtract the product from $P_{1,k}$. Reordering these operations can change a rounded weight by 1.
>
> The three anchor distributions (totalling `10,000` each) are $P_0=(10000,0,0,0,0)$, $P_1=(2000,6500,1000,500,0)$, and $P_2=(0,2000,6500,1000,500)$, giving exact expectation $\mathbb{E}[V] = 1 + q\sum_{k=0}^4 q_k(O+k)$.
>
> - **Exact six-branch breakdown for the Extreme Heat example above (`80%` Resonance CRIT, `150%` Resonance CRIT Multiplier)** (Roll 1 probability `8001/10001`, Roll 2 weights `(1000, 4250, 3750, 750, 250)`, exact expected multiplier **`2.199910×`**):
>
> | Outcome | Total multiplier | Unconditional probability | Rounded-up DMG |
> | :---: | :---: | :---: | :---: |
> | No trigger | 1× | 19.9980% | 17,582 |
> | Triggered, +0 tier | 1× | 8.0074% | 17,582 |
> | Triggered, +1 tier | 2× | 33.9975% | 35,163 |
> | Triggered, +2 tier | 3× | 29.9978% | 52,744 |
> | Triggered, +3 tier | 4× | 5.9996% | 70,325 |
> | Triggered, +4 tier | 5× | 1.9999% | 87,906 |

## 3.4 Seven Resonance Effects and Cross-Target Absorption

Table 3.1 compares the behaviour, timing, and single-target base multipliers of all seven Resonance Effects on a single full gauge with zero cross-target absorption (each hit's multiplier rounds to four decimals before summing):

#### Table 3.1 Effects, timing and single-target multipliers for the seven Resonance Effects

| Element / Effect | What happens when the gauge fills | Per-hit multipliers & single-target total |
| :---: | :--- | :---: |
| Ignis / Extreme Heat | Immediately detonates on the main target and splashes other enemies within 2 m on the same frame (the main target does not take splash). | Main target **390%**, nearby targets **97.53%** each |
| Glacies / Zero Degrees | Applies Zero Degrees; deals 5 automatic Glacies hits starting at 0.5s every 0.3s (finishing at 1.7s). | 46.82% × 5 = **234.10%** |
| Fulmen / Superconductivity | Applies Overloaded (up to 10s); each valid damage hit taken triggers an extra Fulmen strike, up to 5 times. | 93.63% × 5 = **468.15%** |
| Gravitas / Dark Star | Spawns a 3.2 m spherical Gravity Field beneath the target (no sustained pull); bursts at ~0.20s and pulses at 0.35s and 0.85s. | 187.26% + 140.45% × 2 = **468.16%** |
| Radiatio / Decay | Drops a 7.5 m Decay Zone beneath the target; ticks 5 times every 0.25s starting around 0.40s (1s span). | 93.63% × 5 = **468.15%** |
| Alba / Purification | Unleashes two 7.5 m AoE pulses centred on the target: first burst around 0.1s, second burst on expiry 1.0s later (~1.1s). | 156.05% × 2 = **312.10%** |
| Ferrugo / Disintegration | Applies Disintegration; deals 3 light hits at 0.2s, 0.6s, and 1.0s, plus a heavy single-target detonation alongside the final tick at 1.0s. | 62.42% × 3 + 436.95% = **624.21%** |

Sharp readers may wonder why Dark Star totals `468.16%` while Decay totals `468.15%`: before per-hit rounding, both are *identical* at `468.1575%` (`187.263% + 140.44725% × 2` vs. `93.6315% × 5`), differing by `0.01%` purely from rounding each hit individually. In practice, Dark Star front-loads a larger share into its opening burst, making its damage hold up better if a mobile enemy dashes out of the zone.

### Cross-Target Absorption for Dark Star, Decay and Purification

Whenever one of these three field-type Resonance Effects triggers, it **drains all matching elemental gauge points from every other living enemy on the battlefield** (regardless of distance — not limited by the skill's own radius), clears those enemies' contribution snapshots, and boosts both its per-hit multiplier and its field radius:

$$\text{Boosted Per-Hit Multiplier} = \text{Base Per-Hit Multiplier} + \frac{\text{Total Absorbed Points}}{20{,}000}$$

$$\text{Boosted Radius} = \text{Base Radius} \times \left(1 + \frac{\text{Total Absorbed Points}}{20{,}000}\right)$$

In plain English, it is effortless to remember: **every `200` absorbed points add `+1` percentage point to each hit's multiplier and expand the radius by `+1%`.** Against a lone boss with no adds, absorption bonus is naturally `0`.

Picking up our §3.2 Purification example: if triggering Purification drains `1,200` Alba points from surrounding adds, the radius grows by `6%` from `7.50 m` to `7.95 m`, the first hit's base multiplier rises by `6` percentage points from `156.0525%` to `162.0525%` (rounded to `1.6205`), and the opening hit climbs from `7,816` to `8,116.5005` → displaying **`8,117`** (a `~3.84%` gain).

![Figure 3.3 Multipliers, timing and absorption gains for all seven effects](/guides/combat-guide/en/fig3_3_seven_resonance_effects_profile.webp)

*Figure 3.3 Base multipliers, hit timing, and cross-target absorption gains for Dark Star, Decay, and Purification.*

> **Deep Dive (Advanced)**
>
> - **Zero Degrees, Superconductivity, and field durations**: Zero Degrees' `-25%` movement speed debuff clears immediately along with the gauge, lasting roughly one frame. Superconductivity triggers on positive damage from standard direct, direct Pursuit, True, and instant Resonance hits, with recursion guards against infinite chains. Dark Star and Decay run exactly one cycle per trigger, with total nominal field lifespans (including spawn and teardown) of roughly `1.487s` and `1.637s` respectively.
