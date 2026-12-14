A hit can deal full damage and build Stun while causing only a slight flinch. Interruption depends on hyper armour, persistent Resilience and hit priority. Breaking Resilience depends on the Stun gauge. Break Exploit determines the damage and Resonance benefits after a break.

## 4.1 Nine levels of hit priority

When the target is already reacting to a hit, the next hit needs **strictly higher** priority to interrupt it. A tie leaves the current reaction in place. Priority classifies the reaction. Enemy size, grounded or airborne status and other conditions determine what actually plays.

#### Table 4.1 Hit reaction priorities

| Priority | Reaction |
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

## 4.2 Two layers of hyper armour and escape from hitstun

A Dodge window can cancel the incoming hit. Invincibility reduces hit damage to zero and skips the normal reaction. Figure 4.1 shows these entry checks alongside the reaction rules.

- **Persistent Resilience and two layers of hyper armour.** An ordinary attack's breaking power must strictly exceed persistent Resilience. Player characters have innate persistent Resilience of 20. An attack that breaks normal hyper armour bypasses both persistent Resilience and persistent hyper armour. Absolute hyper armour still blocks ordinary interruptions.
- **Player balance.** Hits with a balance loss value can use a separate gauge to absorb interruption or force a heavy reaction. See §4.4.
- **Priority and reaction selection.** Ordinary interruptions compare the new and current hits using Table 4.1, then use size, posture and state to select the action.

Below the Resilience threshold, the unit usually flinches slightly and continues its action. Multiple sources can maintain either form of hyper armour until all corresponding sources expire. Some states with overlapping reaction locks also suppress the flinch.

![Figure 4.1 Nine hit priorities and two layers of hyper armour](/guides/combat-guide/en/fig4_1_action_hit_six_gates_funnel.webp)

*Figure 4.1 Ordinary interruption checks and the forced override when the player loses balance.*

Airborne, light grounded, heavy grounded and landing reactions each have a minimum escape time. Once enough time has passed, an eligible action can take over during hitstun. None of the characters checked can escape airborne hitstun. Some enemies can. Ground and landing conditions also vary by unit and action.

![Figure 4.2 Attacks that break persistent hyper armour and escape timers](/guides/combat-guide/en/fig4_2_break_poise_and_escape_lock.webp)

*Figure 4.2 Share of attacks that break persistent hyper armour and escape conditions on both sides. Percentages cover the attacks and reaction states checked. Actual follow-ups depend on the actions involved.*

## 4.3 Size, posture and hit reactions

The same priority 8 knockback can lift a light grounded unit but push a heavy unit horizontally. Fixed mechanisms may resist airborne displacement and knockback entirely. In their normal state, some light bosses react to a Dodge Counter with lighter hitstun. Once staggered, they take the full heavy hitstun. Multi-part enemies can use separate reactions for the body and its parts.

Stun can override these reactions with a heavy grounded hit or airborne fall. Persistent Resilience controls entry into the reaction check. Size determines the action once admitted. Both values are independent of the Stun cap.

## 4.4 Stun, stagger and player balance

Stun has two paths, direct-hit Stun and ailment Stun. Scale each by Stun Bonus less Stun reduction, then add the extra Parry Stun to each. Targets normally sum both paths but can accept just one.

$$S_i=B_i\,\max(0,1+A_{\text{Stun}}-D_{\text{Stun}})+S_{\text{Parry}},\qquad \Delta S=S_{\text{direct}}+S_{\text{ailment}}\quad\text{(both paths)}$$

With equal base values and both paths enabled, the gauge gains twice the single-path amount. Lorin's Ultimate gives 500 on each path, totalling 1000 with zero net bonus and no extra Parry Stun. Filling the gauge breaks Resilience and stuns the target. Eligible targets enter a Weakened window when Stun ends.

Evenly spaced Stun thresholds can trigger stagger. For $N$ staggers, threshold $k$ is $kS_{\max}/(N+1)$. Two staggers therefore occur at $1/3$ and $2/3$ of the full gauge. Crossing a threshold queues the reaction until blockers such as hyper armour expire. If Stun decays to zero, threshold tracking resets too.

Outside Stun, a partially filled gauge decays by a fraction of its cap per second after a hit-free interval. Common settings are a 20s wait and 20% of the cap per second. Stun often lasts 5s, with 10s and 12s variants. Enemy Stun caps, gauge trigger counts and persistent Resilience depend on the battlefield. Examples state their assumptions separately.

The player's **balance loss gauge** accepts hits with balance loss and caps at 100. Below the cap it can absorb interruption. Reaching the cap forces at least a heavy hit reaction, bypassing persistent and absolute hyper armour and hit priority. The gauge then clears and grants 2.1s of protection. After 1s without a hit it decays at 100 points per second. At 40 points per hit, three consecutive hits fill an empty gauge.

> **[Precision & Edge-Case Details]** Stun retains fractions. Independent stagger uses $\max(0,1+\text{attacker stagger bonus}+\text{target stagger amplification})$ with the defender's term added. Counter modifiers use attacker bonus minus defender reduction. The protection window still suppresses interruptions from hits carrying balance loss.

## 4.5 Break Exploit and stat timing on the breaking hit

Break Exploit belongs to the attacker. Lorin, Captain Kaboom, Cordelia and Tinsley start at 300 and gain another 250 from all Methods for 550 total. The other 17 profiles start at 100.

Eligible hits use attacker Break Exploit and the attack's Pursuit coefficient to increase both **DEF Reduction** and **Resonance Accumulation** on the target. Both start at 100% and cap at 150%. Normal-state hits already build them. During Stun or weakness the first scales eligible direct damage and the second boosts elemental buildup.

$$\Delta R\approx\text{Break Exploit points}\times 0.01\%\times\text{Pursuit coefficient},\qquad R_{\text{after hit}}=\min(1.50,R_{\text{before hit}}+\Delta R)$$

A gap between hits can drain Stun while preserving both multipliers. Leaving the Weakened state resets both to 100%. Entering Stun can also reduce the shared Execution cooldown. Even for a boss with a 12s reduction, only positive remaining time can be removed. The default Execution cooldown is 0s.

> **[Precision & Edge-Case Details]** The breaking hit uses the pre-hit state, applying both factors at 100% while still recording its increases. Against an already stunned or weakened target, eligible direct damage reads the newly updated DEF Reduction in stage two. Elemental buildup reads pre-hit Resonance Accumulation in stage three. The increases are equal but the reads differ by one hit. Keep four decimal places in the Pursuit coefficient expressed in ten-thousandths, then divide by 10,000 to obtain the multiplier. Truncate intermediate products towards zero, round to single precision before storing and clamp to 100%–150%.

![Figure 4.3 Break Exploit, same-hit timing and reset after weakness](/guides/combat-guide/en/fig4_3_break_momentum_lifecycle.webp)

*Figure 4.3 Hits build both multipliers through Break Exploit. Direct damage and elemental buildup use different snapshots during Stun. Damage uses the assumptions of Case Study 4.1.*

## 4.6 Parries, clashes and enemy blocks

A Parry needs a skill's preparatory Parry window and a parryable attack. Success applies stage-two reduction as in [§2.7](/guides/mechanics/combat-guide/part-02/#en-sec-2-7) and can lead to a light or heavy counter. A hit above heavy priority or a heavy-counter override can trigger the heavy version. A counter can add Parry Stun to both paths. A successful Parry can also generate temporary Reactor Silverdrips.

**Argos and Tinsley** have clash windows. Clashes also check attack eligibility, target posture and size, hyper armour and window priority. Depending on the action, Argos can cause both parties to react or apply the clash reaction only to the enemy. Tinsley's dedicated window lasts 0.5s. Check the relevant action window for each clash.

Enemy blocks first spend endurance and one remaining block. If endurance remains, this hit inherits the block's elemental immunity before direction and type checks. Block reduction applies in stage three of [PART 02](/guides/mechanics/combat-guide/part-02/).

#### Table 4.2 Five outcomes against an enemy with its guard raised

| Branch | Result for this hit |
| :---: | :---: |
| Endurance exhausted, major guard break | Exit immediately without block reduction or elemental immunity from the block. |
| Endurance remains, hit outside the arc | Major guard break. Skip reduction. Previously applied elemental immunity may remain for this hit. |
| Inside the arc, unsupported type | Damage bypasses block. The enemy can keep guarding. |
| Arc and type match, blocks remain | Apply reduction and keep guarding. |
| Arc and type match, last block spent | Minor guard break. This hit still receives block reduction. |

## 4.7 Three-step check (Case Study 4.1)

### Case Study 4.1 Breaking Resilience in seven steps with Lv. 80 Lorin

Give Lorin 2000 ATK and 550 Break Exploit. Assume a boss with 950 DEF, 70 Resilience, an 8000 Stun cap, two staggers and 5s of Stun. Before a break, a 20s pause starts decay at 20% of the cap per second. Use the opening hit of Lorin's Basic Attack, one combo skill hit and one Ultimate hit, all at Lv. 10. In that order, their damage rates are 14.56%, 58.96% and 278.13%, their two Stun contributions are 28+28, 235+235 and 500+500, and their Pursuit multipliers are 0.06833333, 0.585 and 1.25. The Ultimate contributes 1321 base elemental points. Other damage and buildup modifiers are neutral. Preloaded progress below is hypothetical. Both multipliers retain calculation precision and display up to six decimal places.

1. **Estimate.** Counting one Stun path for Lorin's Ultimate gives 500. On an already stunned target, using updated values for both DEF Reduction and Resonance Accumulation would give an incorrect result in Table 4.3, step 6, of 1873 buildup.
2. **Resolve precisely.** The Ultimate adds 500 per path for 1000 total. At Lv. 80 the defence constant is 1000. The assumed target takes $1000/(1000+950)$, or 51.28% after truncation. The Ultimate's Pursuit coefficient is 1.25. Both factors increase by $550\times0.01\%\times1.25=6.875\%$, for example from 100% to 106.875%. The target's state and read timing determine which value applies.
3. **Check the result.** The breaking Ultimate and an Ultimate during Stun give **2853 / 1321** and **4044 / 1782** respectively (damage / elemental buildup). At both caps the result is **4279 / 1982**. In step 6, direct damage uses the updated 141.750%, but buildup uses the pre-hit rate. This gives $\lceil1321\times1.34875\rceil=1782$, or 91 points less than using the updated rate.

#### Table 4.3 Lorin's break and Break Exploit in seven steps

| Step | Input and reaction | Stun gauge and both multipliers |
| :---: | :---: | :---: |
| 1 | Basic Attack opener has breaking power 30, below 70. Minor flinch only. | 0 → 56, both reach 100.375833% |
| 2 | Combo skill has breaking power 80 but persistent hyper armour blocks interruption. | 56 → 526, both reach 103.593333% |
| 3 | Preload 2200 points. The Ultimate bypasses persistent hyper armour. Absolute hyper armour still prevents interruption. | 2200 → 3200, crossing and queuing the first stagger. Both reach 110.468333%. |
| 4 | Pause 22s, waiting 20s then losing 1600 per second for 2s. | 3200 → 0, both stay at 110.468333% |
| 5 | Preload 7400 points and both factors at 128%. The Ultimate fills Stun. | 7400 → 8000, both reach 134.875%. This hit uses normal values. Entering Stun triggers Execution cooldown reduction. |
| 6 | Another Ultimate hits during Stun. | Both reach 141.750%. Direct damage reads 141.750%, elemental buildup 134.875%. |
| 7 | A hit with a Pursuit multiplier of 39.583 caps both factors. Compare another Ultimate. | Both cap at 150% and reset to 100% after weakness. |
