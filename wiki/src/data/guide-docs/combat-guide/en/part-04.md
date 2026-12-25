Every player has had this moment: you smash an enemy with a heavy blow, full damage numbers pop up and the Stun bar jumps forward, yet the enemy barely twitches and swings straight through your combo. That happens because **interrupting an enemy's action** and **filling its Stun bar to break Resilience** are two completely separate checks. Interrupts depend on breaking power, two layers of hyper armour, and hit priority; breaking Resilience depends on the Stun gauge; and how hard you punish an enemy *after* the break depends on **Break Exploit**.

## 4.1 Nine Levels of Hit Priority

When a unit is already stuck in a hit reaction, a follow-up hit must carry **strictly higher** priority to override the current animation; an equal priority leaves the ongoing hit reaction running.

#### Table 4.1 The nine levels of hit priority

| Priority | Hit reaction tier |
| :---: | :---: |
| 0 | No hit reaction |
| 1 | Minor projectile flinch |
| 2 | Light hit |
| 3 | Heavy hit |
| 4 | Dodge Counter / Light Parry Counter |
| 5 | Enhanced Dodge Counter / Heavy Parry Counter |
| 6 | Launch / airborne |
| 7 | Knockdown |
| 8 | Knockback |
| 9 | Ground bounce |

Priority only classifies the incoming hit — what the enemy *actually* does also depends on its size and whether it is grounded or airborne.

## 4.2 Two Layers of Hyper Armour, Persistent Resilience and Hitstun Escape

Whether an incoming hit interrupts its target depends on a quick sequence of gates: an active Dodge window cancels the hit outright, and invincibility zeros damage and skips the hit reaction completely. Once past those two gates, hyper armour and persistent Resilience decide the outcome:

- **Persistent Resilience and two layers of hyper armour**: For an ordinary move to interrupt a target, its **breaking power must strictly exceed the target's persistent Resilience** (all playable characters have an innate persistent Resilience of `20`). Anything below that threshold causes at most a tiny flinch while the animation continues uninterrupted. Attacks flagged as **breaks normal hyper armour** (common on heavy skills and Ultimates) pierce both persistent Resilience and **persistent hyper armour**, yet **absolute hyper armour** still stops them. Note that multiple sources can hold hyper armour open simultaneously until every last source expires, and some states with reaction locks suppress even the slight flinch.
- **Player balance loss gauge (forced armour break)**: Enemy attacks carrying a balance-loss value feed into the player's separate balance gauge. Filling it ignores persistent hyper armour, absolute hyper armour, and hit priority, forcing the player straight into a heavy hit reaction (see §4.4).

![Figure 4.1 Nine hit priorities and two layers of hyper armour](/guides/combat-guide/en/fig4_1_action_hit_six_gates_funnel.webp)

*Figure 4.1 Standard interruption gates alongside the forced override when the player's balance loss gauge fills.*

### Hitstun Escape Lockout Timers

How soon you can dodge or act out of hitstun is governed by separate escape lockout timers for **airborne hitstun, light grounded hitstun, heavy grounded hitstun, and landing hitstun** — an eligible escape action can take over only once the timer expires. **None of the playable characters can currently escape airborne hitstun** (once launched, you have to ride it to the ground), whereas certain enemies can force an airborne escape.

![Figure 4.2 Attacks that break persistent hyper armour and escape timers](/guides/combat-guide/en/fig4_2_break_poise_and_escape_lock.webp)

*Figure 4.2 Share of playable attacks that break persistent hyper armour, plus hitstun escape conditions on both sides.*

## 4.3 Size, Posture and Hit Reactions

The exact same Priority 8 knockback looks totally different depending on who gets hit: a light grounded mob gets launched into the air, a heavy unit slides horizontally across the floor, and a fixed turret ignores launch and knockback displacement altogether. Several light bosses also downgrade heavy Dodge Counter hitstun into lighter hitstun while in their normal state, unlocking full heavy hitstun only after being staggered. Multi-part bosses can even configure separate hit reactions for their main body and individual parts.

Once an enemy enters **Stun**, its normal hit-reaction mapping is overridden directly into heavy grounded hitstun or an airborne fall. Keep the three parameters distinct: persistent Resilience controls *whether* a unit enters hitstun, size mapping controls *which animation* plays, and the Stun cap controls *how long* it takes to break Resilience.

## 4.4 Stun, Stagger and Player Loss of Balance

### Dual-Path Stun Buildup and Decay

An enemy's Stun (Resilience) gauge takes input through two separate channels — **direct-hit Stun** and **ailment Stun**. Each channel scales by attacker Stun Bonus minus defender Stun reduction, and any extra Parry Stun is **added to both channels**:

$$\text{Single-Path Stun Added} = \text{Base Path Stun} \times \max(0,\ 1 + \text{Stun Bonus} - \text{Stun Reduction}) + \text{Parry Bonus Stun}$$

Most enemies **sum both channels together** (a handful listen to only one). Whenever a move has equal direct-hit and ailment base Stun, it therefore writes **double** the single-path amount into the gauge — for instance, Lorin's Ultimate has `500` base Stun on each path, pouring **`1,000`** Stun into the bar with zero bonuses!

Filling the gauge immediately breaks Resilience and stuns the enemy (commonly for `5s`, with `10s` and `12s` variants); when Stun ends, eligible enemies transition into a **Weakened** window. If you stop hitting an unstunned target for too long, its Stun gauge begins decaying — most commonly **after 20s without a hit, draining 20% of the cap per second** (check [Table 8.3](/guides/mechanics/combat-guide/part-08/#en-sec-8-3) for individual enemy profiles).

### Evenly Spaced Stagger Thresholds and Queuing

Tough enemies often place $N$ evenly spaced **stagger thresholds** along their Stun bar, with threshold $k$ sitting at `Stun Cap × k / (N + 1)` — so two staggers trigger right at **`1/3`** and **`2/3`** of the bar. If you cross a stagger threshold while the enemy has hyper armour blocking interruption, **that stagger is not lost**: it queues up and fires the instant hyper armour drops. However, if the Stun bar decays all the way back to zero, stagger threshold tracking resets too.

### Player Balance Loss Gauge

When enemies hit you with attacks carrying balance-loss points, those points accumulate in a **`100`-point** balance loss gauge on your character:

- Below `100` points, the gauge absorbs interruption for you.
- Reaching `100` points **bypasses all hyper armour and hit priority**, forcing at least a heavy hit reaction, then immediately clears the gauge and grants **`2.1s` of balance-loss protection** (blocking further balance-loss interrupts during that window).
- Going **`1s`** without taking a balance-loss hit drains the gauge at `100` points per second (an instant reset). Against a heavy move dealing `40` balance loss, eating three hits in quick succession (`120 ≥ 100`) forcibly breaks your armour.

> **Deep Dive (Advanced)**
>
> - **Stun, independent stagger, and counter modifiers**: Stun retains fractional precision internally. Independent stagger uses an **additive** defender term: $\max(0, 1 + \text{Attacker Stagger Bonus} + \text{Target Stagger Amplification})$, whereas counter modifiers subtract defender reduction from attacker bonus. Compact dual-path Stun form: $S_i = B_i \max(0, 1 + A_{\text{Stun}} - D_{\text{Stun}}) + S_{\text{Parry}}$, with $\Delta S = S_{\text{direct}} + S_{\text{ailment}}$.

## 4.5 Break Exploit and Breaking Resilience Payoffs

**Break Exploit** lives on the attacker's stat panel. Four core Breakers start at `300` base Break Exploit and pick up another `250` from Methods for **`550`** total — **Lorin, Captain Kaboom, Cordelia, and Tinsley** — while the other 17 profiles start at `100`.

Whenever an attack with a non-zero Pursuit coefficient hits an enemy, it converts the attacker's Break Exploit into progress that raises **both DEF Reduction and Resonance Accumulation** on the target at the same time (both start at `100%` and cap at **`150%`**):

$$\text{Gain per Hit} \approx \text{Break Exploit Points} \times 0.01\% \times \text{Move Pursuit Coefficient}$$

$$\text{Multiplier After Hit} = \min(150\%,\ \text{Multiplier Before Hit} + \text{Gain per Hit})$$

Three practical rules make this system crystal clear:

1. **You can build it before Stun, and it does not decay**: Standard direct hits stack DEF Reduction and Resonance Accumulation while the enemy is still in its normal state. Even if you stop attacking long enough for the Stun gauge to drain all the way to zero, **both accumulated multipliers stay intact** — they reset to `100%` only after the enemy finishes Stun and leaves the Weakened state.
2. **Standard direct hits build the multipliers, but never benefit from them**: Lorin's Lv. 10 Ultimate (`550` Break Exploit, `1.25` Pursuit coefficient) raises both multipliers by **`+6.875%`** per cast, yet because the Ultimate itself uses standard direct DMG, it deals the exact same damage and elemental buildup on the breaking hit, during Stun, and at the `150%` cap (in the walkthrough below, all three Ultimates deal **`2,853` damage and `1,321` elemental buildup**). **The huge `150%` DEF Reduction payout belongs strictly to Executions and direct Pursuit hits landed during Stun or weakness!**
3. **Breaking-hit timing**: The exact hit that fills the Stun bar still resolves using pre-hit normal-state multipliers while adding its own buildup to both stats. Entering Stun also triggers the shared Execution cooldown reduction event (the default Execution cooldown is currently `0s`; see [§6.7](/guides/mechanics/combat-guide/part-06/#en-sec-6-7)).

![Figure 4.3 Break Exploit, eligible hits and reset after weakness](/guides/combat-guide/en/fig4_3_break_momentum_lifecycle.webp)

*Figure 4.3 Standard direct hits build both multipliers; Executions and direct Pursuit hits cash them in during Stun or weakness. Full seven-step walkthrough in the Deep Dive below.*

> **Deep Dive (Advanced)**
>
> - **Precision and current direct Pursuit behaviour**: Pursuit coefficients store four decimals in ten-thousandths before dividing by `10,000`; intermediate products truncate towards zero, round to single precision before write-back, and clamp to `100%–150%`. During Stun or weakness, direct Pursuit hits apply DEF Reduction in Stage 2, and eligible elemental input reads the pre-hit Resonance Accumulation rate. All current direct Pursuit hits have a `0` Pursuit coefficient and add no extra buildup of their own.
> - **Lv. 80 Lorin seven-step Resilience break walkthrough**: Take Lv. 80 Lorin (`2,000` ATK, `550` Break Exploit) against a boss with `950` DEF (`1000/1950` truncates to `51.28%` DEF Multiplier), `70` persistent Resilience, `8,000` Stun cap, two staggers, `5s` Stun, and decay after `20s` at `20%/s` (`1,600/s`). Using Lv. 10 Basic Attack hit 1 (`14.56%` multiplier, `28+28` Stun, `0.06833333` Pursuit coeff.), combo skill (`58.96%`, `235+235`, `0.585`), and Ultimate (`278.13%`, `500+500`, `1.25`, `1,321` base elemental input), a single standard direct Ultimate hit always deals $\lceil 2000 \times 0.5128 \times 2.7813 \rceil = \mathbf{2{,}853}$:
>
> | Step | Move & interruption check | Stun gauge & dual-multiplier state |
> | :---: | :--- | :--- |
> | 1 | Basic Attack hit 1 (breaking power `30 < 70`; minor flinch only) | `0 → 56`; both multipliers reach `100.375833%` |
> | 2 | Combo skill (breaking power `80`; blocked by persistent hyper armour) | `56 → 526`; both reach `103.593333%` |
> | 3 | Preload `2,200` Stun, then Ultimate (breaks persistent hyper armour, blocked by absolute hyper armour) | `2,200 → 3,200`, crossing & queuing the `1/3` stagger; both reach `110.468333%` |
> | 4 | Pause `22s` (`20s` wait + `2s` decay at `1,600/s`) | `3,200 → 0`; both multipliers **remain at `110.468333%`** |
> | 5 | Preload `7,400` Stun & `128%` multipliers, then break with Ultimate | `7,400 → 8,000`; both reach **`134.875%`**; breaking hit still uses normal state (**2,853 / 1,321**) |
> | 6 | Land another Ultimate during Stun | Both reach **`141.750%`**; standard direct DMG stays **`2,853`**, buildup stays **`1,321`** |
> | 7 | Cap both with a high-coefficient hit (`39.583`), then test Ultimate | Both cap at **`150%`** (ready for Executions/Pursuit); Ultimate still deals **2,853 / 1,321**; both reset to `100%` after weakness |

## 4.6 Parries, Clashes and Enemy Blocks

- **Parry**: While inside a skill's preparatory Parry window against a parryable enemy attack, a clean Parry applies Stage-2 Parry reduction ([§2.7](/guides/mechanics/combat-guide/part-02/#en-sec-2-7), `100%` innate on playable characters) and branches into a Light or Heavy Parry Counter (incoming hits above heavy priority or heavy-counter overrides trigger the heavy version). Parry bonus Stun feeds both Stun paths on the counter, and a clean Parry can also generate Silverdrips to replenish Reactor Energy.
- **Clashes**: **Argos** and **Tinsley** currently carry clash windows (Tinsley's dedicated window lasts `0.5s`; depending on the action, Argos can either cause both sides to recoil or inflict the clash reaction only on the enemy). Winning a clash also checks attack eligibility, posture and size, hyper armour, and window priority.
- **Enemy guard blocks**: When an enemy raises a guard, an incoming hit first spends guard endurance and 1 remaining block charge. If endurance has not run out, the hit inherits the block's elemental immunity *before* checking guard arc and supported attack types (block reduction itself applies in Stage 3 of [PART 02](/guides/mechanics/combat-guide/part-02/)):

#### Table 4.2 Five outcomes against a guarding enemy

| Hit condition | Actual outcome |
| :---: | :--- |
| Guard endurance hits zero (major guard break) | Guard shatters immediately with no block reduction and no block-granted elemental immunity. |
| Endurance remains, but hit lands outside the guard arc | Triggers a major guard break and skips block reduction; however, elemental immunity already injected by the block can still affect this hit. |
| Inside the guard arc, but unsupported attack type | Damage bypasses the block cleanly while the enemy keeps its guard up. |
| Inside arc, supported type, block charges remain | Full block reduction applies and the enemy keeps guarding. |
| Inside arc, supported type, spends the last block charge | Triggers a minor guard break, **but this hit itself still takes block reduction**. |
