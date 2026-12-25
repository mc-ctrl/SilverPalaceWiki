Two damage numbers can both read "Ignis DMG", yet come from totally different formulas: one might be Alf's Skill (checking enemy DEF and ordinary CRIT), while the other is an Extreme Heat Resonance burst (scaling from contribution-weighted ATK and rolling Resonance CRIT). Before plugging affixes into multipliers, your first step is always identifying which damage path a hit belongs to.

## 2.1 How the Seven Damage and Healing Paths Work

Combat damage and recovery do not run through a single formula — they split into **six damage paths plus healing and shields**. Below are the full, plain-English formulas for all seven so you can look up any path at a glance.

Two quick ground rules apply across every path: each hit or DoT tick is calculated **independently**; "after shields" means subtracting active shields from the damage first (with no shield, the value passes straight through); and any inactive block, hit-zone modifier, or flat addition defaults to `1×` or `0`.

1. **Standard direct DMG** (almost all Basic Attacks, Charged Attacks, Skills, and Ultimates):
   $$\begin{aligned}
   \text{Pre-Shield DMG} &= (\text{Source Stat} \times \text{DEF Multiplier} \times \text{Effective Multiplier} + \text{Skill Flat DMG}) \\
   &\quad \times \text{DMG Bonus} \times \text{DMG Amplification} \times \text{Elemental RES} \times (\text{CRIT Multiplier} + \text{Normal Break Ratio}) \times \text{State \& Parry Multiplier}
   \end{aligned}$$
   $$\text{Final DMG} = \left[(\text{Post-Shield DMG} \times \text{Final DMG Multiplier} + \text{Net Flat Final DMG}) \times \text{Hit-Zone Multiplier} \times \text{Block Remainder}\right] + \text{Zone-Break Bonus DMG}$$

2. **Direct Pursuit Attack DMG** (most Executions and true Pursuit hits — **the stat-scaling term turns on only while the target is stunned**, and drops to zero outside Stun):
   $$\begin{aligned}
   \text{Pre-Shield DMG} &= (\text{Stun Switch} \times \text{Source Stat} \times \text{DEF Multiplier} \times \text{Effective Multiplier} + \text{Base Pursuit Flat} \times \text{Level Coeff.} + \text{Added Move Flat}) \\
   &\quad \times \text{DMG Bonus} \times \text{DMG Amplification} \times \text{Elemental RES} \times (\text{CRIT Multiplier} + \text{Normal Break Ratio}) \times \text{Pursuit State \& Parry Multiplier}
   \end{aligned}$$
   $$\text{Final DMG} = \left[(\text{Post-Shield DMG} \times \text{Final DMG Multiplier} + \text{Net Flat Final DMG}) \times \text{Hit-Zone Multiplier} \times \text{Block Remainder}\right] + \text{Zone-Break Bonus DMG}$$
   *Note: Stun Switch is `1` while the target is stunned and `0` otherwise. During Stun or weakness, only direct Pursuit Attack DMG multiplies its state term by **DEF Reduction**.*

3. **Standard DoT** (non-Resonance DoTs such as Bleed — skips DEF, CRIT, state multipliers, and Final DMG):
   $$\text{Pre-Shield Tick DMG} = (\text{Source Stat} \times \text{Effective Multiplier} + \text{Skill Flat DMG}) \times \text{DMG Bonus} \times \text{DMG Amplification} \times \text{Elemental RES} \times \text{Current Stacks}$$
   It then goes straight to shield absorption and final rounding. Remember that "Current Stacks" is the stack count on that single tick — five ticks in a row are calculated one tick at a time, not multiplied by five per tick.

4. **True DMG** (ignores DEF, CRIT, DMG Bonus, RES, and Final DMG, but **is still absorbed by shields** and affected by hit zones):
   $$\text{Final DMG} = \text{Post-Shield}\left[\text{Source Stat} \times (\text{Base Multiplier} + \text{Summon Bonus Multiplier}) + \text{Base Flat DMG}\right] \times \text{Hit-Zone Multiplier} + \text{Zone-Break Bonus DMG}$$

5. **Instant Resonance DMG** (bursts triggered when an elemental gauge fills — skips DEF, ordinary CRIT, Break DMG, and DEF Reduction, using Resonance CRIT and Resonance RES instead):
   $$\begin{aligned}
   \text{Pre-Shield DMG} &= (\text{Weighted ATK} \times \text{Resonance Level Coeff.} \times \text{Effective Multiplier} + \text{Flat DMG}) \\
   &\quad \times \text{DMG Bonus} \times \text{DMG Amplification} \times \text{Elemental RES} \times \text{Resonance CRIT Roll} \times \text{State \& Parry Multiplier}
   \end{aligned}$$
   $$\text{Final DMG} = \left[(\text{Post-Shield DMG} \times \text{Resonance RES Multiplier} \times \text{Final DMG Multiplier} + \text{Net Flat Final DMG}) \times \text{Hit-Zone Multiplier} \times \text{Block Remainder}\right] + \text{Zone-Break Bonus DMG}$$

6. **Resonance DoT** (periodic Resonance ticks — **Resonance RES applies before shields**, and state multipliers and Final DMG are skipped):
   $$\begin{aligned}
   \text{Pre-Shield Tick DMG} &= (\text{Weighted ATK} \times \text{Resonance Level Coeff.} \times \text{Effective Multiplier} + \text{Flat DMG}) \\
   &\quad \times \text{DMG Bonus} \times \text{DMG Amplification} \times \text{Elemental RES} \times \text{Resonance RES Multiplier} \times \text{Current Stacks} \times \text{Resonance CRIT Roll}
   \end{aligned}$$
   It then proceeds directly to shields and rounding.

7. **Healing and new Shields** (independent formulas that ignore DMG Bonus and RES):
   $$\text{Healing} = (\text{Source Stat} \times \text{Heal Multiplier} + \text{Flat Heal}) \times (1 + \text{Healer's Healing Bonus}) \times (1 + \text{Recipient's Healing Received Bonus}) \times \text{Stacks}$$
   $$\text{Shield Gained} = (\text{Source Stat} \times \text{Shield Multiplier} + \text{Base Shield per Stack}) \times \text{Newly Added Stacks}$$
   For example, Feys's *Relaxed Mind* scales from her own DEF, Firtho's Healing Bonus sits on the healer's side, and Healing Received Bonus reads the recipient's stats; when adding shield stacks, only the stacks newly added by that application count.

After these formulas finish, the game multiplies by any mode difficulty factor, clamps to legal bounds, and rounds up to produce the displayed damage number. If the target has **damage sharing** active, shield absorption moves after rounding and sharing; **HP floors** limit only the final HP actually lost. Table 2.1 summarises which multipliers each path uses:

#### Table 2.1 Multiplier overview for the seven calculation paths

| Path | Source stat & base multiplier | Layers 1–3 & elemental RES | DEF & ordinary CRIT | State & Parry | Final DMG, block & hit zone |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Standard direct DMG | Source stat × effective multiplier + flat | Yes | Yes | Yes (skips DEF Reduction) | All three apply |
| Direct Pursuit Attack DMG | Stat term on Stun only; base flat × level coeff. | Yes | Yes | Yes (adds DEF Reduction on Stun/weakness) | All three apply |
| Instant Resonance DMG | Weighted ATK × level coeff. × effective multiplier + flat | Yes | Skipped | Yes (skips DEF Reduction) | Resonance RES first, then all three |
| Resonance DoT | Weighted ATK × level coeff. × effective multiplier × stacks | Yes | Skipped | Skipped | Skipped (Resonance RES before shields) |
| Standard DoT | Source stat × effective multiplier + flat, then × stacks | Yes | Skipped | Skipped | Skipped |
| True DMG | Source stat × (base + summon multiplier) + base flat | Skipped | Skipped | Skipped | Hit-zone conversion & zone-break bonus only |
| Healing | Source stat × heal multiplier + flat, then both heal bonuses × stacks | Separate healing formula | Skipped | Skipped | Split into effective healing and overhealing |

All six damage paths interact with shields and persistent 1-HP floors; collision damage (such as hitting a wall) skips ordinary CRIT; and both standard direct DMG and direct Pursuit Attack DMG also add Break DMG when hitting a non-stunned target.

> **Pitfall Note**: Never assume an attack uses the **direct Pursuit Attack DMG** path just because its tooltip says "Pursuit Attack"!
> - **Captain Kaboom's** Pursuit Attack after dodging or while dashing (Lv. 1 tooltip: `10.20% × 3`) actually runs on **standard direct DMG**, so all three hits scale normally from ATK even when the enemy is not stunned.
> - For **Executions**, 20 of the 21 playable profiles use **direct Pursuit Attack DMG** (so they benefit from DEF Reduction during Stun, including both ATK-scaling hits of Gratia's ground Execution). The sole exception is **Feys**, whose eight-hit Execution uses **standard direct DMG** throughout and never benefits from DEF Reduction.

Here is a quick side-by-side number check showing the difference between a move merely *named* Pursuit Attack and a true **direct Pursuit Attack DMG** hit. Take a Lv. 10 attacker with `2,000` ATK facing a target with `300` DEF (so DEF Multiplier is exactly `50%`) and `100,000` Max HP, with no CRIT, Break DMG, DMG Bonus, RES, or shield:

- **Captain Kaboom's Lv. 1 Pursuit Attack (standard direct DMG)**: Against an unstunned target, each hit deals $2000 \times 50\% \times 10.20\% = \mathbf{102}$, or **`306`** across all three hits.
- **A true direct Pursuit hit scaling from 1.25% of target Max HP** (base flat `10`, level coefficient `1.5`): While the target is not stunned, the stat-scaling term shuts off completely and only the flat term lands: $10 \times 1.5 = \mathbf{15}$. Once the target is stunned, the Max HP term turns on (DEF scales only the stat term, not the flat term), jumping base damage to $100000 \times 50\% \times 1.25\% + 15 = \mathbf{640}$, which then multiplies by `150%` DEF Reduction for $640 \times 1.50 = \mathbf{960}$.

The **direct Pursuit flat-DMG level coefficient** looks up the **attacker's (pursuer's) level** and scales *only* the base Pursuit flat damage, completely bypassing DEF (by contrast, the Resonance level coefficient stays a flat `1.0000` from Lv. 1 to Lv. 120). Remarkably, across all 120 levels this curve matches the standard enemy HP growth curve from [§1.3](/guides/mechanics/combat-guide/part-01/#en-sec-1-3) to the fourth decimal place. The example above uses a tidy `1.5` for easy mental arithmetic; at Lv. 80 in live combat, the real coefficient is **`124.0584`**, scaling a `10` base flat term straight up to `1,240.5840`. Table 2.2 gives quick milestone values, and [Table 8.6](/guides/mechanics/combat-guide/part-08/#en-sec-8-6) lists every single level from Lv. 1 to Lv. 120:

#### Table 2.2 Milestone direct Pursuit flat-DMG level coefficients

| Attacker level | Flat-DMG level coeff. | Attacker level | Flat-DMG level coeff. |
| :---: | :---: | :---: | :---: |
| Lv. 1 | 1.0000 | Lv. 70 | 82.2454 |
| Lv. 10 | 1.8453 | Lv. 75 | 102.0359 |
| Lv. 20 | 3.7575 | Lv. 80 | 124.0584 |
| Lv. 30 | 7.6495 | Lv. 90 | 179.7552 |
| Lv. 40 | 15.1442 | Lv. 100 | 260.4574 |
| Lv. 50 | 28.5267 | Lv. 110 | 377.3913 |
| Lv. 60 | 50.3135 | Lv. 120 | 546.8235 |

![Figure 2.1 Seven paths and the checks each uses](/guides/combat-guide/en/fig2_1_seven_pipelines_matrix.webp)

*Figure 2.1 Multiplier coverage, state checks, Final DMG, and resolution steps across all seven paths.*

> **Deep Dive (Advanced)**
>
> - **Compact symbolic reference formulas** (for spreadsheets and calculators):
>   Let $G = M_2 M_3 M_{\text{RES}}$ (DMG Bonus × DMG amplification × elemental RES), let $H(x)$ be damage remaining after shield absorption, and let $T(x) = [x(1+g_4-r_4)+f_4]\,M_{\text{zone}}M_{\text{block}} + f_{\text{zone break}}$:
>   $$D_{\text{standard direct}} = T\!\left(H\!\left((S M_{\text{DEF}}m+f)G(C+B)U\right)\right)$$
>   $$D_{\text{direct Pursuit}} = T\!\left(H\!\left((J S M_{\text{DEF}}m+f_0 L_{\text{Pursuit}}+f_{\text{move}})G(C+B)U_{\text{Pursuit}}\right)\right)$$
>   $$D_{\text{standard DoT}} = H\!\left((Sm+f)G\,n\right),\qquad D_{\text{True}} = H\!\left(S(m_0+m_{\text{summon}})+f_0\right)M_{\text{zone}}+f_{\text{zone break}}$$
>   $$D_{\text{instant Resonance}} = T\!\left(H\!\left((A L_{\text{Resonance}}m+f)G\,V U_{\text{Resonance}}\right)M_{\text{Resonance RES}}\right),\qquad D_{\text{Resonance DoT}} = H\!\left((A L_{\text{Resonance}}m+f)G\,M_{\text{Resonance RES}}\,nV\right)$$
>   Symbol key: $S$ = designated source stat (check attacker vs. target); $m_0, f_0$ = base multiplier/flat; $m, f$ = layer-one adjusted values; $J=1$ on Stun else $0$; $C$ = CRIT multiplier, $B$ = normal-state Break ratio; $U=U_{\text{Resonance}}$ and $U_{\text{Pursuit}}$ = state × Parry multipliers; $A$ = weighted ATK, $L_{\text{Resonance}}$ = Resonance level coefficient, $V$ = realised Resonance CRIT multiplier, $M_{\text{Resonance RES}}$ = Resonance RES multiplier, $n$ = active stack count on this tick.

## 2.2 Three Damage Stages and Final Rounding

Stepping back, standard direct DMG and direct Pursuit Attack DMG always resolve in three clean stages:

1. **Stage 1 (Base damage and core multipliers)**: Multiply the source stat by the DEF Multiplier and effective multiplier, then add flat damage (remember: **DEF scales only the stat term, never flat damage** — e.g., a base Pursuit flat of `100` scaled by `1.5` plus an extra `20` flat gives the full `170`). Multiply by DMG Bonus, DMG amplification, and elemental RES to get pre-CRIT damage, then multiply by `(CRIT Multiplier + Normal Break Ratio)`. Notice that CRIT and Break DMG are **added**, so critting does not amplify Break DMG.
2. **Stage 2 (State, Parry, and shields)**: Multiply by the target's state multiplier and any Parry reduction. Under normal circumstances, **shields absorb damage right at the end of Stage 2**.
3. **Stage 3 (Final DMG, hit zones, block, and pop-up rounding)**: Whatever damage spills past shields moves into Stage 3, where it multiplies by the Final DMG multiplier, adds net flat Final DMG, multiplies by hit-zone conversion and block remainder, and adds zone-break bonus damage. Even if a shield absorbs 100% of Stage 2, **any flat Final DMG in Stage 3 still deals HP damage through the shield**.

Finally, the game applies any mode difficulty factor, clamps the result between `1` and `900,000,000`, and **rounds up** to display the damage pop-up.

> **Deep Dive (Advanced)**
>
> - **Negative main-term fallback and dual zero-damage checks**: If standard direct DMG, direct Pursuit Attack DMG, or healing produces a negative main term in Stage 1, the engine substitutes `9,999,999`. Every damage path except True DMG checks for zero after Stage 1, and standard direct, direct Pursuit, and instant Resonance DMG check a second time after Stage 3. Above a tiny near-zero threshold, difficulty-adjusted damage clamps to $[1, 900{,}000{,}000]$ and rounds up:
>   $$D_{\text{event}} = \left\lceil\min(900{,}000{,}000,\max(1,y))\right\rceil$$
>   Zero checks control only whether a "Null" / zero indicator appears and never stop other on-hit effects from firing; healing keeps its decimals instead of rounding up.

## 2.3 The Four Damage Layers and Attack Categories

When evaluating any damage buff, the most important habit is identifying whether it modifies **Layer 1 (base multiplier)**, **Layer 2 (DMG Bonus)**, **Layer 3 (DMG amplification)**, or **Layer 4 (Final DMG after shields)**. All four layers **multiply independently**, so stacking inside a crowded layer gives far smaller relative returns than picking up an untouched layer:

#### Table 2.3 The four damage layers of standard direct DMG

| Layer | Formula | What stacks inside this layer |
| :---: | :---: | :--- |
| Layer 1 · Attack multiplier & flat | `Effective Multiplier = (Base + Summon Multiplier) × (1 + Multiplier Boost) + Flat Multiplier Add`<br>`Effective Flat = Base Flat + Added Move Flat` | Modifiers changing a move's own scaling or flat points (e.g. "Shield DMG Multiplier") |
| Layer 2 · DMG Bonus | `DMG Bonus = max(0, 1 + Attacker Bonus − Attacker Penalty + Target Vulnerability − Target Reduction)` | General, elemental, attack-category, and strike-type DMG Bonuses all add in one pool, minus matching reductions |
| Layer 3 · DMG amplification | `DMG Amplification = max(0, 1 + General Amp + Elemental Amp + Move Amp − Layer-3 Reduction)` | Effects worded as "amplify DMG" add together first, then multiply independently with Layer 2 |
| Layer 4 · Final DMG | `Final Result = Post-Shield DMG × (1 + Final DMG Bonus − Final DMG Reduction) + Net Flat Final DMG` | Percentage and flat Final DMG effects, resolved after shield absorption |

Let us map real in-game tooltips onto each layer:

- **Layer 1 · Attack multiplier and flat value**: On a `200%` base skill multiplier, pay close attention to multiplicative vs. additive wording — increasing the multiplier by `20%` (multiplicative) turns it into $200\% \times 1.20 = 240\%$, whereas adding `20` percentage points turns it into $200\% + 20\% = 220\%$; with both active you get $200\% \times 1.20 + 20\% = 260\%$. When an ordinary summon attacks, its bonus multiplier adds to the skill's base multiplier *before* any multiplicative multiplier boost applies.
- **Layer 2 · DMG Bonus**: This is the largest and most easily diluted pool, combining four signed components (enter each as a positive magnitude in its slot):
  1. **Attacker DMG Bonus (+)**: e.g., a Motive's *"After using a Tactical Assault, their DMG is increased"* boosts all damage during the window; *Till Death Do Us Part*'s *"Each Skill use by the holder increases their Ignis DMG"* (`+8%` per stack) boosts Ignis only; Susan's *"Increases Susan's Charged Attack DMG"* boosts Charged Attacks only. Slash, strike, and pierce bonuses also sit in this pool.
  2. **Attacker DMG Penalty (−)**: e.g., in Hilbert's Hotel, Lorin can simultaneously hold *"Reduces Lorin's Ultimate DMG"* and *"increases his Charged Attack DMG"* — only the penalty applies to his Ultimate, and only the bonus applies to his Charged Attack.
  3. **Target Vulnerability (+)**: e.g., Argos's *Champagne Waves* applies *Buzzed* (*"increasing their Glacies DMG taken"*), which benefits every teammate's Glacies hits but not Ignis hits.
  4. **Target DMG Reduction (−)**: e.g., Firtho's *"While Serum Effect lasts, the character takes X% less DMG"* protects affected allies without penalising their outgoing attacks.

  For example, if a Glacies Charged Attack has `+20%` general DMG Bonus, `+30%` Glacies DMG Bonus, and `+10%` Charged Attack DMG Bonus against an enemy with `15%` Glacies Vulnerability and `5%` DMG Reduction, Layer 2 equals $1 + 20\% + 30\% + 10\% + 15\% - 5\% = 1.70$. Adding `8%` Layer-3 DMG amplification multiplies cleanly on top: $1.70 \times 1.08 = 1.836$.
- **Layer 3 · DMG amplification**: Every matching "amplify DMG" effect (general + elemental + move category) adds together in one pool, minus any Layer-3-specific reduction (ordinary Layer-2 reductions are not subtracted a second time). For example, Gratia's Ultimate (*"amplify DMG for all characters in the team"*) and Red Rose's post-Ultimate buff (*"amplifies Ignis DMG for all characters in the team"*) **add together** on Ignis hits before multiplying with Layer 2.
- **Layer 4 · Final DMG**: Applies after shields (and after Resonance RES for instant Resonance DMG). Pure Layer-4 effects show up on character Psyche ranks that explicitly name Final DMG — such as Alf's *"Increases Alf's Final DMG"*, Argos's *"Increases Argos's Ultimate Final DMG"*, Ashley's *"Increases the Final DMG of Skill: Quenched"*, and Morgane's *"Increases Morgane's Ultimate Final DMG"*. Remember that flat Final DMG is added *after* percentage Final DMG and **is not scaled by it**: `1,000` post-shield damage with `+20%` Final DMG, `-5%` Final DMG reduction, and `+80` flat Final DMG gives $1000 \times 1.15 + 80 = 1{,}230$ (the `80` is not multiplied by `1.15`).

Let us walk one complete set of numbers through all four layers and a summon bonus multiplier. Take a Lv. 10 attacker with `2,000` ATK hitting a `300` DEF target (`50%` DEF Multiplier, so effective ATK after DEF is `1,000`) with a `200%` base Ignis Skill: Layer 1 has `+20%` multiplicative boost and `+30%` flat multiplier points, Layer 2 totals `+120%`, Layer 3 totals `+25%`, Layer 4 has `+10%` Final DMG and `+100` flat Final DMG, with no CRIT, no shield, and `0%` net RES.

- **Cast by the character**: Layer-1 effective multiplier is $200\% \times 1.20 + 30\% = 270\%$; Stage-1 damage is $1000 \times 2.70 \times 2.20 \times 1.25 = \mathbf{7{,}425}$; Layer-4 Final DMG gives $7425 \times 1.10 + 100 = \mathbf{8{,}267.5}$, which rounds up to **`8,268`** on screen.
- **Cast by a summon with `+50%` bonus multiplier**: The `50%` adds to the base first, giving $(200\% + 50\%) \times 1.20 + 30\% = 330\%$; Stage-1 hits `9,075`, Layer-4 hits $9075 \times 1.10 + 100 = 10{,}082.5$, rounding up to **`10,083`**.

![Figure 2.2 Three stages and four layers of standard direct DMG](/guides/combat-guide/en/fig2_2_direct_damage_four_tiers.webp)

*Figure 2.2 Where each damage layer enters: Layer-1 modifiers adjust base scaling directly, while Layer-2 bonuses join the additive DMG Bonus pool.*

> **Deep Dive (Advanced)**
>
> - **Category skips**: Resonance attacks (and the currently unused Secondary ATK tag) skip Layer-1 relative move-multiplier boosts and Layer-3 move-specific amplification. Inside Layer 2, **Secondary ATK DMG Bonus** and active **Skill DMG Bonus** each apply strictly to their matching category.
> - **Note on Hilbert's Hotel *Shears of Golden Boughs***: Although the Hotel Mementos *Shears of Golden Boughs* and *Hidden Spike* mention *"Final DMG is increased"* in their tooltips, their headline bonus actually enters Layer-2 general DMG Bonus (alongside the hidden quality Final DMG shared by all 4★ combat Mementos). We unpack the full breakdown in [PART 07 §7.3](/guides/mechanics/combat-guide/part-07/#en-sec-7-3).

## 2.4 DEF Multiplier and DEF Ignore Gains

DEF-ignoring effects — such as Red Rose's *"ignore X% of the enemy's DEF"* — feed into the **DEF Ignore** stat. The DEF formula is clean and intuitive:

$$\text{DEF Multiplier} = \frac{\text{Attacker Level Base}}{\text{Attacker Level Base} + \text{Defender Effective DEF}}$$

$$\text{Attacker Level Base} = 10 \times \text{Attacker Level} + 200$$

$$\text{Defender Effective DEF} = \text{Defender DEF} \times (1 - \text{DEF Ignore})$$

At max character level (Lv. 80), **Attacker Level Base** is exactly **`1,000`**. Against a `1,000` DEF enemy, that puts the DEF Multiplier right at `50.00%` (cutting damage in half). Just like in most RPGs, **the higher the defender's DEF, the bigger the relative DPS gain from the same DEF Ignore**:

#### Table 2.4 DEF Multiplier and 30% DEF Ignore gains for a Lv. 80 attacker

| Defender DEF | 0% DEF Ignore | 30% DEF Ignore | Relative gain from 30% DEF Ignore |
| :---: | :---: | :---: | :---: |
| 600 | 62.50% | 70.42% | +12.67% |
| 1,000 | 50.00% | 58.82% | +17.64% |
| 1,300 | 43.47% | 52.35% | +20.43% |

Take endgame **Thought Experiment** as a real benchmark: across its 3 periods (24 floors, 44 rooms), enemy levels top out at **Lv. 110**. With a standard `200` base DEF, `+5%` DEF growth per level (`6.50×` at Lv. 110), and `100%` room DEF scaling, a Lv. 110 enemy sits at $200 \times 6.50 = \mathbf{1{,}300}$ DEF. Against that target, a Lv. 80 character takes a **`43.47%`** DEF Multiplier at `0%` DEF Ignore; stacking `30%` DEF Ignore cuts Defender Effective DEF down to `910`, raising the DEF Multiplier to **`52.35%`** — a **`+20.43%`** real damage boost.

![Figure 2.3 Damage taken after DEF and gains from DEF Ignore](/guides/combat-guide/en/fig2_3_defense_and_penetration_curves.webp)

*Figure 2.3 DEF Multiplier curve for a Lv. 80 attacker and DEF Ignore gains against a Lv. 110 high-DEF target.*

> **Deep Dive (Advanced)**
>
> - **Truncation and denominator guard**: DEF Ignore clamps to `0%–100%`. Both Defender Effective DEF and the DEF Multiplier truncate towards zero separately, keeping the DEF Multiplier to `0.01%` (which is why $1000/2300 = 43.478\ldots\%$ truncates to `43.47%`). If the denominator ever falls below the safety floor, the DEF Multiplier falls back to `100%`.
> - **Thought Experiment timer wording note**: Single-room background timers are configured at 180s, whereas the star-objective text (*"Complete the challenge with more than 60s to spare"* for one room, or `120s` for two rooms) counts backwards from 240s / 480s (matching target clear times of 180s and 360s). Live star-rating cut-offs still need in-game verification.

## 2.5 CRIT, Break DMG and Diminishing Returns

Ordinary CRIT works exactly as you would expect:

- **On a CRIT**: `CRIT Multiplier = 1 + max(0, Attacker CRIT DMG − Target CRIT DMG Resistance)`
- **On a non-CRIT**: `CRIT Multiplier = 1`
- **Average expected multiplier**: `Expected CRIT ≈ 1 + CRIT Rate × (CRIT Multiplier − 1)`

Every character starts with `5.00%` base CRIT Rate and `50.00%` base CRIT DMG (`1.50×` on a CRIT when the enemy has no CRIT DMG resistance).

Right alongside CRIT sits a unique stat called **Break DMG**, which **applies only while the enemy is NOT stunned (normal state)** and drops immediately to zero as soon as the enemy becomes stunned or weakened:

- **Normal state**: `Normal Break Ratio = Attacker Break DMG × Character Innate Break Coefficient`
- **Stunned or weakened**: `Normal Break Ratio = 0`

Here is the crucial catch: **Normal Break Ratio is ADDED to CRIT Multiplier, not multiplied by it** (recall `× (CRIT Multiplier + Normal Break Ratio)` from §2.1). That means CRIT does *not* amplify Break DMG — the higher your CRIT Multiplier climbs, the smaller the relative share Break DMG adds (`Relative Gain = Normal Break Ratio / CRIT Multiplier`).

Innate Break coefficients vary wildly across the 21 playable profiles, ranging from **`64.90%`** all the way up to **`260.09%`** (Munin and Hugin sit at `68.69%`, Lorin hits `259.94%`, and Tinsley tops the roster at `260.09%`; see [Table 8.1](/guides/mechanics/combat-guide/part-08/#en-sec-8-1) for all 21). For reference, the Implement set *Hey, Jack* grants `+8%` Break DMG per stack for 5s, up to 3 stacks.

![Figure 2.4 Innate Break coefficients and critical multipliers](/guides/combat-guide/en/fig2_4_nonbreak_crit_dilution.webp)

*Figure 2.4 Innate Break coefficients across all 21 profiles and how higher CRIT multipliers dilute the relative gain of Break DMG.*

Let us put DEF Ignore, Break DMG, and Stun together with **Lv. 80 Lorin** (`259.94%` innate Break coefficient) fighting that same Lv. 110 high-DEF enemy. Suppose Lorin has `2,400` ATK and lands a `250%` Fulmen standard direct hit with `1.60×` Layer-2 DMG Bonus, `1.20×` Layer-3 amplification, `+20%` Fulmen RES Penetration, `+30%` DEF Ignore, `+80%` Break DMG, and a `2.50×` CRIT Multiplier against a target with `1,300` DEF and `10%` RES to all seven elements — plus `150%` DEF Reduction and an assumed `30%` Stun DMG Vulnerability while stunned to show how the formula scales (in the current game, enemies default to `0%` Stun DMG Vulnerability and no playable character provides this buff yet; see [§2.7](#en-sec-2-7)):

1. **Pre-CRIT damage**: With `30%` DEF Ignore, the DEF Multiplier rises from `43.47%` to **`52.35%`**, and net RES is $1 + 20\% - 10\% = 1.10$:
   $$2400 \times 0.5235 \times 2.50 \times 1.60 \times 1.20 \times 1.10 = 6{,}633.7920$$
2. **Normal state (Break DMG active)**: Lorin's Normal Break Ratio is $80\% \times 259.94\% = 2.07952$ (truncated to `2.0795`), adding $6633.7920 \times 2.0795 = 13{,}794.9704$.
   - Normal non-CRIT: $6633.7920 \times (1 + 2.0795) = 20{,}428.7624 \to$ displays **`20,429`**.
   - Normal CRIT: $6633.7920 \times (2.50 + 2.0795) = 30{,}379.4504 \to$ displays **`30,380`** (Alba or Ferrugo hits with the same stats and penetration also hit **`30,380`**).
3. **Stunned state (Break DMG drops to 0; standard direct DMG gets only Stun DMG Vulnerability)**: Standard direct DMG skips DEF Reduction, so a CRIT deals $6633.7920 \times 2.50 = 16{,}584.4800$ (rounding up directly to **`16,585`** at the current `0%` Stun DMG Vulnerability default). With the assumed `30%` Stun DMG Vulnerability applied, multiplying by `1.30` gives `21,559.8240` → displays **`21,560`**. Notice how for a high-coefficient Breaker like Lorin stacking `80%` Break DMG, even with an assumed `30%` Stun DMG Vulnerability, a normal-state standard direct CRIT still hits much harder than the same hit during Stun (at the current `0%` default the gap is nearly double!) — the real post-break payoff belongs to Executions and direct Pursuit hits that ride DEF Reduction!

> **Deep Dive (Advanced)**
>
> - **Discrete CRIT roll offset**: Standard direct and direct Pursuit hits roll uniformly over the `10,001` integers from `0` to `10,000` and crit whenever threshold $c$ (1 unit per `0.01%`, so `5.00%` base = `500`) is greater than or equal to the roll:
>   $$p_{\text{crit}} = \frac{c + 1}{10001},\qquad \mathbb{E}[C] = 1 + p_{\text{crit}}(C_{\text{CRIT}} - 1)$$
>   That means `0%` panel CRIT Rate still carries a tiny `1/10,001` chance to crit, while `100%` guarantees a crit (forced-CRIT flags set probability to `1`, no-CRIT flags to `0`). For quick mental maths, `1 + CRIT Rate × CRIT DMG` is practically exact.

## 2.6 Elemental RES and Resonance RES

The game uses two distinct resistance systems — **Elemental RES** and **Resonance RES** — and they scale very differently:

- **Elemental RES Multiplier** (1:1 scaling; pushing net RES below zero linearly increases damage):
  $$\text{Elemental RES Multiplier} = \max(0,\ 1 + \text{Attacker Elemental RES Penetration} - \text{Target Elemental RES})$$
  Taking Glacies as an example, *Glacies RES Penetration* goes into the penetration term, while Argos's Hotel effect (*"reduces targets' Glacies RES"*) lowers the target's RES directly (do not confuse this with *Buzzed*'s *"increasing their Glacies DMG taken"*, which sits in Layer-2 DMG Bonus). Standard enemy armour defaults to `+10%` RES across all seven elements, so `20%` RES Penetration yields $1 + 20\% - 10\% = 1.10\times$.
- **Resonance RES Multiplier** (**halves** the net difference and affects only instant Resonance DMG and Resonance DoT):
  $$\text{Resonance RES Multiplier} = 1 + \frac{\text{Attacker Resonance RES Penetration} - \text{Target Resonance RES}}{2}$$
  For instance, with Rex's `+8%` Resonance RES Penetration from Psyche against a `50%` Resonance RES target, the multiplier is $1 + (8\% - 50\%) \div 2 = 0.79\times$. Watch the timing difference too: **instant Resonance DMG applies Resonance RES after shields, whereas Resonance DoT applies it before shields**.

> **Deep Dive (Advanced)**
>
> - **Resonance RES rounding**: The half-difference $\frac{p_{\text{Resonance}} - r_{\text{Resonance}}}{2}$ rounds to the nearest four decimal places (ties up) before adding 1: $M_{\text{Resonance RES}} = 1 + \operatorname{round}_4\!\left(\frac{p_{\text{Resonance}} - r_{\text{Resonance}}}{2}\right)$.

## 2.7 State Multipliers During Stun and Weakness

Stage-2 state and Parry modifiers — and Stage-3 hit zones and blocks — follow clean, predictable rules:

- **State Multiplier** (all three inputs come from the target's stats):
  - Target in normal state (not stunned): `State Multiplier = 1 − Non-Stunned DMG Reduction`
  - Target stunned or weakened, hit by **standard direct DMG or instant Resonance DMG**: `State Multiplier = 1 + Stun DMG Vulnerability`
  - Target stunned or weakened, hit by **direct Pursuit Attack DMG** (such as most Executions): `State Multiplier = DEF Reduction Multiplier × (1 + Stun DMG Vulnerability)`

  Crucially, **Non-Stunned DMG Reduction defaults to `0%`** — almost every enemy takes a full `1.00×` state multiplier in its normal state (51 of the 52 enemy entries in [Table 8.3](/guides/mechanics/combat-guide/part-08/#en-sec-8-3) sit at `0%`, as do all playable characters). The only special non-zero tier currently in the game is **`25%`**, best represented by the **non-boss Soulless Lord**: before you break its Resilience, standard direct, direct Pursuit, and instant Resonance hits are all multiplied by `1 − 25% = 0.75×`, cutting a quarter off your damage until you stun it (the **boss** version of Soulless Lord still sits at `0%`).

  Just as importantly, **in the current game, enemies' Stun DMG Vulnerability defaults to `0` (`0%`), and no playable character provides a buff for this stat yet**. In live combat today, `1 + Stun DMG Vulnerability` therefore defaults to **`1×`** — standard direct hits and instant Resonance bursts do not automatically deal extra damage just because an enemy is stunned. The actual post-break state multiplier you play around today is the **`100%–150%` DEF Reduction** multiplier reserved exclusively for direct Pursuit Attack DMG (including most Executions).

  If future kits or special stage modifiers introduce non-zero **Stun DMG Vulnerability**, it multiplies independently with **DEF Reduction**: for example, suppose a stunned target has `150%` **DEF Reduction** (entered directly as `1.50`) and an assumed `20%` **Stun DMG Vulnerability** (`0.20`). Standard direct DMG and instant Resonance DMG would get **`1.20×`**, while direct Pursuit Attack DMG would get $1.50 \times 1.20 = \mathbf{1.80\times}$! DoT and True DMG skip this step entirely. Also note that **Break Exploit** does not enter the damage formula directly — its job is stacking the enemy's DEF Reduction higher (see [PART 04 §4.5](/guides/mechanics/combat-guide/part-04/#en-sec-4-5)).

- **Parry and Block**:
  - `Parry Remainder = max(0, 1 − Parry Reduction)` (multiplied alongside State Multiplier before shields).
  - `Block Remainder = max(0, 1 − Block Reduction)` (multiplied after shields and Final DMG).
  All playable characters have `100%` innate Parry and Block reduction, so a clean trigger sets that multiplier to `0` (complete mitigation).
- **Hit-zone conversion and zone-break bonus**: Hitting a special body part multiplies Stage-3 Final DMG by the `Hit-Zone Damage Conversion` rate (`1×` when no special part modifier applies), then adds any flat bonus damage triggered by breaking that part on the same hit.

Two quick **direct Pursuit / Execution** checks show how sharply the Stun state multiplier kicks in (showing both the assumed `20%` Stun DMG Vulnerability case and the current `0%` default):

- **Direct Pursuit CRIT check**: Take `1,000` effective ATK after DEF (e.g., Lv. 10 attacker with `2,000` ATK vs. `300` DEF) hitting a stunned enemy (`150%` DEF Reduction, assumed `20%` Stun DMG Vulnerability) with a `300%` direct Pursuit hit and $100 \times 1.5 = 150$ scaled flat damage, no other bonuses. Base damage is $1000 \times 300\% + 150 = 3{,}150$. With the assumed `20%` Stun DMG Vulnerability, a non-CRIT lands for $3150 \times 1.50 \times 1.20 = \mathbf{5{,}670}$, and a `2.50×` CRIT jumps to $3150 \times 2.50 \times 1.50 \times 1.20 = \mathbf{14{,}175}$ (at the current `0%` Stun DMG Vulnerability default with `1.50×` DEF Reduction alone, those are **`4,725`** and **`11,813`**).
- **Gratia's Lv. 1 Execution (1% target Max HP Pursuit hit)**: Against a stunned enemy with `50%` DEF Multiplier and `100,000` Max HP (`10` base flat × an assumed `1.5` level coeff., `150%` DEF Reduction, assumed `20%` Stun DMG Vulnerability), base damage is $100000 \times 50\% \times 1\% + 10 \times 1.5 = \mathbf{515}$. With the assumed `20%` Stun DMG Vulnerability, a non-CRIT deals $515 \times 1.50 \times 1.20 = \mathbf{927}$, and a `2.50×` CRIT deals $515 \times 2.50 \times 1.50 \times 1.20 = 2{,}317.5$, rounding up to **`2,318`** (at the current `0%` default with `1.50×` DEF Reduction alone, those are **`773`** and **`1,932`**; plugging in the real Lv. 80 coefficient `124.0584` from [Table 2.2](#en-sec-2-1) / [Table 8.6](/guides/mechanics/combat-guide/part-08/#en-sec-8-6) scales her `10` base flat to `1,240.5840` instead; the other two hits of her ground Execution scale from ATK instead).

> **Deep Dive (Advanced)**
>
> - **DEF Reduction rounding and breaking-hit timing**: Multiplying by DEF Reduction rounds ties up when writing back. State multipliers are read from the target's state snapshot at the instant of impact, so the exact hit that fills the Stun gauge (the breaking hit) still resolves in the pre-hit normal state and does not immediately gain Stun multipliers.

## 2.8 Standard DoT, True DMG and Direct HP Loss

Outside direct hits and Resonance, three other HP-loss mechanics trip players up all the time — especially because **True DMG does NOT bypass shields**!

- **Standard DoT**: Skips DEF, CRIT, state multipliers, and Final DMG, but **still scales with Layers 1–3 DMG modifiers and Elemental RES**, multiplying each tick by current active stacks. Take **Bleed** (*"Deals 10% ATK of Physical Damage every second. This effect can reach 50 stacks and lasts 10s."*): if 1 stack deals `100` per tick, 3 stacks deal `300` per tick, totalling `1,200` across 4 ticks. Attacker stats snapshot on application (or stack refresh), whereas target RES is read live on every tick.
- **True DMG**: Ignores DEF, CRIT, DMG Bonus, RES, and Final DMG, taking `Source Stat × (Base Multiplier + Summon Bonus Multiplier) + Base Flat DMG` directly. **However, ordinary shields still absorb True DMG**, and any overflow still multiplies by hit-zone conversion plus zone-break damage. For example, the Hotel Catalyst *Fire Quartz* says *"Basic Attacks trigger a True Pummel effect, dealing additional Basic Attack DMG"* — meaning it triggers on Basic Attacks via the True DMG path, and shields still soak it first.
- **Affix direct HP loss**: Subtracts straight from the target's current HP, **completely bypassing shields**, all damage multipliers, and final ceiling rounding — though a **persistent 1-HP floor** still prevents it from killing the target.

#### Table 2.5 How standard DoT, True DMG and direct HP loss compare

| Resolution step | Standard DoT | True DMG | Direct HP loss |
| :---: | :---: | :---: | :---: |
| DEF & ordinary CRIT | Skipped | Skipped | Skipped |
| Layers 1–3 & elemental RES | Yes | Skipped | Skipped |
| Ordinary shields | Absorbed | Absorbed | Bypassed (cuts HP directly) |
| Hit-zone conversion & zone-break bonus | Skipped | Yes | Skipped |
| Difficulty scaling & final round-up | Yes | Yes | Skipped (uses affix's own precision) |
| Persistent 1-HP floor | Protected | Protected | Protected |

## 2.9 Healing, Shields, Damage Sharing and 1-HP Floors

### Two-Sided Healing and Overhealing

Using the healing formula from §2.1, every heal splits into **effective healing** and **overhealing** based on how much HP the recipient was missing beforehand:

- `Effective Healing = min(Total Healing, Max HP − Current HP)`
- `Overhealing = Total Healing − Effective Healing`

> **Pitfall Note**: The healer uses **Healing Bonus**, while the character being healed uses **Healing Received Bonus**. Their icons look very similar in-game, so always **check the text label rather than relying on the icon** when choosing affixes or reading panels.

### Team Shields and Personal Shields

Characters like Gratia (scaling from Max HP) and Feys (scaling from DEF) can grant team-wide shields. Incoming damage **always drains team shields first, and touches personal shields only after team shields break**; within the same pool, shields deplete in first-applied, first-drained order.

A single shield normally absorbs damage 1-for-1, passing any overflow to the next shield or down the pipeline. Remember the Stage-2 trap from §2.2: **ordinary shields absorb at the end of Stage 2, so any flat Final DMG added in Stage 3 still cuts straight through to HP!** Only when **damage sharing** is active does shield absorption wait until after final rounding and sharing.

### Damage Sharing and 1-HP Floors

When damage sharing triggers, the original target forwards the shared portion to the absorbing teammate while keeping **at least `1` point of damage**, then applies their own shields. **The teammate receiving the shared damage takes that finished damage value directly — it is not recalculated against their own DEF or RES** (whereas counterattacks such as block counters are separate attacks with their own damage formulas).

When incoming HP loss would drop a character below `1` HP while a death-prevention or persistent 1-HP floor effect is active, the game caps actual HP loss so the character stops at **`1` HP** (single-hit death prevention, persistent HP floors, and minimum-HP locks each cover their own scope, with persistent 1-HP floors protecting against True DMG, DoT, and direct HP loss alike). Reviving a downed character restores `Max HP × Revive Ratio`, rounded up to at least `1` HP.

![Figure 2.5 Healing, shields, damage sharing and HP floors](/guides/combat-guide/en/fig2_5_heal_shield_lockhp_flow.webp)

*Figure 2.5 Two-sided healing and overhealing, the two timings for shield absorption, and how 1-HP floors apply.*

Let us run one end-to-end number chain through healing, shields, shield break below 1 point, and a 1-HP floor:

- **Healing and shield size**: A healer with `25,000` HP, a `12%` heal multiplier, `400` flat heal, `+20%` Healing Bonus, and a recipient with `+15%` Healing Received Bonus produces $(25000 \times 12\% + 400) \times 1.20 \times 1.15 = \mathbf{4{,}692}$ total healing. If the recipient is at `15,500 / 18,000` HP, that splits into **`2,500` effective healing** and **`2,192` overhealing**. For Gratia's Lv. 10 team shield (also at `25,000` HP): at base tier, $25000 \times 9.94\% + 1175 = \mathbf{3{,}660}$; at the next Psyche tier, the `11.928%` multiplier rounds to `11.93%`, giving $25000 \times 11.93\% + 1410 = \mathbf{4{,}392.5}$.
- **Flat Final DMG piercing shields & sub-1 shield break**: Holding a `3,660` team shield and `1,500` personal shield, a character takes `3,000` Stage-2 damage. The team shield absorbs it all and drops to `660` (personal shield stays at `1,500`) — yet if that hit carries `+120` flat Final DMG in Stage 3, the character still loses **`120`** HP. On the next hit, if `659.60` damage arrives, the team shield drops to `0.40` (strictly below `1.0`), so **the sliver breaks and vanishes immediately**, spilling **`0`** overflow damage.
- **Breaking both shields into a 1-HP floor**: Holding the same `3,660` team shield + `1,500` personal shield (`5,160` combined), a heavy `6,460` Stage-2 hit breaks both shields and spills `1,300` into Stage 3. With a `1.20×` Final DMG multiplier, event damage reaches **`1,560`**. If the character has `1,200` HP and an active 1-HP floor, they lose only **`1,199`** HP and stay alive at **`1` HP**.

> **Deep Dive (Advanced)**
>
> - **Shield precision and absorption coefficient $k$**: Shield multipliers round to `0.01%`, base flat shield values round to integers, and `Source Stat × Multiplier` truncates towards zero to four decimal places. Any single shield left strictly below `1.0` breaks immediately with zero overflow. If an effect applies a shield absorption coefficient $k > 0$, overflow equals $H(x) = \max(0, kx - W)/k$ (draining $kx$ against shield $W$, then dividing any remainder back by $k$); if $k \le 0$, the shield is skipped.
> - **Damage sharing and HP-floor reference formulas**:
>   $$D_{\text{retained}} = \max(1,\ D_{\text{event}} - D_{\text{transferred}}),\qquad D_{\text{pending}} = H(D_{\text{retained}})$$
>   $$\text{HP Lost with Floor} = \min\!\left(D_{\text{pending}},\ \max(0,\ \text{HP Before Loss} - 1)\right)$$
