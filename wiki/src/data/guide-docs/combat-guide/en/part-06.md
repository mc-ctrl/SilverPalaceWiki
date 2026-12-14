One hit can charge an Ultimate, generate temporary Silverdrips and reduce the Execution cooldown by breaking Resilience. Each follows a separate calculation. When planning a rotation, identify who owns each resource, then check generation, credit and spending conditions.

## 6.1 Who owns each resource and how it is used

#### Table 6.1 Five combat resources

| Resource | Owner | Main use |
| :---: | :---: | :---: |
| Permanent Silverdrips | Individual character | Prepare and cast Ultimates. Eligible teammates can receive an off-field share of hit charge. |
| Temporary Silverdrips | Personal Reactor in ordinary modes, shared Reactor in Hilbert's Hotel | Pay for Tactical Assaults once enough Reactor Energy accumulates. |
| Magazines and character-specific resources | Pools bound to the character | Pay for specific actions. Each pool can have its own automatic updates. |
| Tactical Stamina | Team | Check and pay for certain dodges, defensive actions and movement. |
| Execution energy | Team | A countdown determines cooldown eligibility for Execution. |

## 6.2 Ultimate capacity, hit charge and off-field shares

An Ultimate checks remaining skill cooldown and whether permanent Silverdrips cover the base cost separately. Casting deducts the cost from the current balance. Base capacity equals actual cost for all 21 profiles. Of these, 11 use **100 / 100** and 10 use **120 / 120**. Alf cannot cast at 115 points. Casting at a full 120 leaves 0. See Table 6.2 for each profile.

Ultimate Charge Efficiency affects energy gain. For damage, distinguish the two layers described in [§2.3 on damage layers and attack categories](/guides/mechanics/combat-guide/part-02/#en-sec-2-3). Grimm's sixth Psyche rank grants **+100%** Ultimate DMG Bonus and **+50%** Basic Attack DMG Bonus when a Basic Attack hits a target with Relentless Tail. Each enters its corresponding bonus pool.

A valid standard direct hit with positive charge first yields a raw amount $H$. The on-field character multiplies $H$ by Ultimate Charge Efficiency, then applies the global recharge multiplier for this path. Each eligible off-field teammate receives **50%** of the raw amount regardless of element. The basis is $H$ before efficiency. Credit teammates individually, excluding the attacker and anyone whose life state makes them ineligible.

Under the ownership rules in [§1.6 on summons and Silvercraft](/guides/mechanics/combat-guide/part-01/#en-sec-1-6), an ordinary skill summon can transfer eligible positive charge to its owner for normal processing. Direct changes to permanent Silverdrips follow a separate path. A skill can also specify temporary and permanent Silverdrips separately in one recharge event.

> **[Precision & Edge-Case Details]** Hit number $n$ in one sequence incurs decay $D=(n-1)\Delta$, with a raw minimum of 0. Sufficient decay eliminates hit charge from the second hit onwards. One multi-hit action can include independent sequences. Count hits by their corresponding events. On-field and off-field gains each retain four decimal places before their individual caps apply.

![Figure 6.1 Ultimate Charge Efficiency, summon transfers and off-field shares](/guides/combat-guide/en/fig6_1_ultimate_energy_sharing.webp)

*Figure 6.1 Each eligible off-field teammate gets 50% of raw hit charge.*

## 6.3 Silverdrip generation on hit and two direct Reactor recharge paths

Some attacks generate Silverdrips on hit. They enter the Reactor once collected. This is separate from the damage over time dealt by Bleed in §2.8. The amount depends on the attack's base value, target snapshot, generation bonuses and sequence decay. Let $B_0$ be the base amount, $K$ the target coefficient selected by generation type, $P$ the combined percentage modifier from source and target, and $A$ the flat bonus.

$$B=\max\!\left(0,B_0K(1+P)+A-D\right).$$

Kills, successful Parries and certain actions can generate Silverdrips separately. A kill can grant 10 points. For a Parry as in [§4.6 on Parries, clashes and enemy blocks](/guides/mechanics/combat-guide/part-04/#en-sec-4-6), one Munin event has a base of 3. A target with 10 extra Parry points brings generation to 13. Check the target and action separately for Execution generation. See §6.7 for cooldown reductions in seconds.

Skills can credit the Reactor directly, bypassing generation and collection. **Skill recharge nodes** add a flat value and a percentage of pool capacity on the corresponding event. **Conditional affixes** check unlock level, matching skill, triggering unit and receiving pool.

- **Firtho** gains 5 from the first Basic Attack hit's node. An Ultimate affix provides 25.04 and another skill event 20.05. With the relevant passive, Basic Attack hits can also restore 4 directly on a 0.5s cooldown.
- **Alf** has an Ultimate node worth 10 and an Ultimate affix nominally worth 30 per event. Each checks its own conditions.
- **Tinsley** has a confirmed independent Ultimate affix worth 20. The recharge node value remains unconfirmed.

> **[Precision & Edge-Case Details]** $K$ has a minimum of 1 and defaults to 1 without a valid type. Truncate both generation products towards zero to four places separately. Add the flat amount, subtract sequence decay and clamp to non-negative values. A node's percentage uses the receiving pool's cap. Affix amounts in the table are nominal per matching event. Actual gains depend on level, target, timing and available capacity.

## 6.4 Reactor tiers, costs and entry snapshots

Natural Reactor growth is 0. Let the current total be $S$ and the internal tier $1+[S>34]+[S>67]$. Exactly 34 still counts as tier one and exactly 67 as tier two. The combat display checks the gap between current amount and capacity to indicate a full Reactor.

In ordinary modes a personal Reactor normally needs a full **100** to pay **100** for a Tactical Assault. Hilbert's Hotel shares one Reactor. All 21 profiles have a base cost of **50**. A full 100 covers two base costs, subject to the other casting conditions each time.

When paying $C$, split the cost proportionally among the seven elemental components. For total $S>0$ and an affordable cost, each component $x$ becomes $x'=\max(0,x-Cx/S)$. Paying 50 from full halves each component.

> **[Precision & Edge-Case Details]** The full indicator has a tolerance of 0.0001 points. The ordinary 100-point payment checks affordability strictly. Silverdrip amounts here are actual points. Post-combat returns round down to four decimal places. On victory, characters with depleted HP have their non-negative Silverdrip returns reset to zero.

Practice Drill defaults to **100%** starting HP and **0%** initial permanent and temporary Silverdrips. For a particular run, use the balances you actually see on entry.

## 6.5 Direct recharge and character-specific pools

Multiply base energy per shot by its percentage factor, add the flat modifier and apply a minimum of 0. Pools allowing partial loads can accept a positive remaining balance. Off-field updates can follow on-field rules, freeze or use separate parameters. Natural updates also require the pool's own switches and state to allow them.

#### Table 6.2 Ultimate costs, Reactor recharge and sample resource pools

One number represents equal capacity and actual cost. Recharge values default to nominal amounts per Ultimate event, with other triggers labelled. A dash (—) means no direct recharge effect is confirmed. Pool rates are per second. Table 8.2 lists caps in the units used by skill descriptions. A pool can use a different scale internally.

| Character | Capacity and actual cost | Recharge node | Recharge affix | Sample resource pools |
| :---: | :---: | :---: | :---: | :---: |
| Munin / Hugin (two profiles) | 120 | 5 | 17.44 | Six shots. Separate 20-point pool, +1 on field and independent −100 off field. |
| Firtho | 100 | Basic Attack opener 5 | Ultimate 25.04, skill event 20.05, passive Basic Attack 4 | Ten slots of 10 each. Separate 180-point pool, +10. |
| Alf | 120 | 10 | 30 | Two pools of six slots, 5 each. Separate six-shot magazine. |
| Grimm | 100 | — | Ultimate 34, two other skill branches 22 and 20 | First-Hand Intel cap 60, +1. Camera Batteries has three slots of 10. Separate 10-point pool, −1. |
| Lorin | 120 | 5 | Ultimate 20, conditional Stun entry 20 | 60 points, +6. |
| Argos | 100 | 15 | Ultimate 30, Skill 5 | 6 points. Separate 10-point pool, −1. |
| Bentham | 120 | — | 19.17 | Two slots of 40, +2. |
| Captain Kaboom | 120 | — | Ultimate 20, conditional Stun entry 20 | 60 points, +3. |
| Skink | 100 | — | Ultimate 30, three skill events of 3 each and one of 12.7 | Six Short Darts at 1 each, natural recovery 0. |
| Cordelia | 120 | — | Ultimate 24, conditional Stun entry 20 | Chainsaw Speed cap 120, −5. |
| Susan | 100 | — | Ultimate 30, two events of 3 each and one of 5.7 | Delivery cap 8, −1. Separate 6-point pool, +1. |
| Feys | 100 | — | Ultimate cast 30, conditional gain at full Snooze 39.25, passive Basic Attack 4 | Languor and Snooze each cap at 120. |
| Gucia | 100 | 5 | Ultimate 24.72, skill event 26.56 | Two pools of 300 each. |
| Ashley | 120 | Three variants of 5 each | Two matching branches of 26.66 each | Caps 80 and 102, rates +5 and +12. Same policy off field. |
| Gratia | 100 | — | Ultimate 22.49, two skill branches of 11.4 each, passive Basic Attack 4 | Shield pool based on Max HP. Separate 100-point pool, +5. |
| Rex | 120 | — | 20 | One pool with two slots of 60 each, +1. |
| Red Rose | 100 | — | Ultimate 30, Skill 9 | 6 points. Two other pools each have a −1 setting. |
| Cynthia II | 100 | Two variants of 5 each | 30 | 200 points, +5. |
| Morgane | 100 | 5 | Ultimate 30, three other events of 11 each | Thoughts cap 150, +3. |
| Tinsley | 120 | Value unconfirmed | Ultimate 20, conditional Stun entry 20 | Three slots of 1 each, no natural recovery. |

Both of Ashley's pools retain their on-field policy off field, subject to their own update switches. Rex's two slots of 60 represent capacity. Events determine instant refills.

Gratia's shield pool uses 25% of Max HP. Spending and recovery each run at roughly 0.033s intervals, costing 20 or restoring 8 per update. A listed rate applies only while its update policy runs. These pools illustrate resource rules. Check each action's events for actual spending and recovery.

## 6.6 Shared Stamina and skill thresholds

Shared Stamina caps at **100**. Natural recovery uses the net difference between base recovery of 10 per second and base drain of 0. Action costs and per-frame drain resolve separately. Exhaustion imposes a **2s** wait that an external positive refill can end early.

#### Table 6.3 Four shared Stamina states

| State | Update |
| :---: | :---: |
| Normal | Apply net recovery per second and active costs, clamped to 0–100. |
| Exhaustion delay | Suspend natural recovery until the delay ends or an external positive refill arrives. |
| Per-frame drain | Limit the initial budget by whole Stamina and requested cost, then advance towards the target each frame. |
| Paused | Suspend natural updates. |

Positive Stamina must be **strictly greater than** the skill threshold. At zero the comparison allows equality. Threshold and cost are independent. With a Dodge threshold of 1, a balance of 18 passes but an actual cost of 20 can still exhaust it. A threshold of 25 requires more than 25.

Common Stamina changes across the 21 profiles are −20 for a forward or backward dodge and −5 for a stationary parry. A Perfect Dodge or counter can restore 50. Gucia's forward and backward dodges cost 25, as do some dodges by Firtho and Lorin. Firtho has a special dodge costing 15. Lorin has a lateral dodge costing 10 and a special dash attack restoring 15.

Tinsley's skill combo can cost 20. Gratia's block and Hotel charged attack can cost 10, and her Hotel block can also restore 10. Morgane's skill includes changes of −10 and +50. Cordelia's dash attack and special charge can restore 10 and 90 respectively. Gratia and Cordelia also have moves that drain Stamina over multiple frames. Check which conditions apply before calculating the net cost.

> **[Precision & Edge-Case Details]** The starting drain budget takes the smaller of the non-negative request and current Stamina truncated towards zero. Updates can use a 0.2-point endpoint tolerance and account for extra deductions during the same period.

![Figure 6.2 Two Reactor cost modes and four shared Stamina states](/guides/combat-guide/en/fig6_2_reactor_orbs_and_stamina_fsm.webp)

*Figure 6.2 Internal Reactor tiers, the full indicator and Tactical Assault costs use separate checks. Stamina updates in its own state machine.*

## 6.7 Execution energy and the shared Execution cooldown

Execution energy measures **remaining cooldown time shared by the team**. The cooldown starts ready after combat initialisation. A successful Execution by the controlled character resets remaining time to the configured duration $T$. The cooldown check requires the feature to be enabled and remaining time at or below zero. Execution also checks target state and character casting conditions.

Three routes reduce a positive cooldown. Every 1s of elapsed time removes about 1s. Entering Stun and dying each remove the enemy's corresponding number of seconds. Bosses in Table 8.3 remove **12s** at each event. Some ordinary enemies remove **3s** or **4s** each time. See [§4.5 on Break Exploit and same-hit timing](/guides/mechanics/combat-guide/part-04/#en-sec-4-5) for Stun entry. A kill can also generate temporary Silverdrips. The two results apply separately.

**The default is $T=0$ seconds.** The cooldown check passes immediately after Execution. Stun and kill reductions shorten only a remaining positive cooldown. Assume $T=15$ seconds. Stun a boss after 1s and 2s remain, displaying 86% progress. Alternatively, kill the boss after waiting 3s and the cooldown reaches zero. This duration is illustrative. Mode-specific cooldowns remain unconfirmed.

> **[Precision & Edge-Case Details]** Truncate both reset duration and per-frame deductions towards zero to four decimal places in seconds. Progress is 0% when disabled and 100% when enabled with no positive time left. During an active countdown divide remaining time by total duration, multiply by 100 and round up. Subtract that value from 100 and clamp to 0%–100%.

![Figure 6.3 Execution cooldown activation, reductions and resets](/guides/combat-guide/en/fig6_3_pursuit_cooldown.webp)

*Figure 6.3 With the default 0s only the other Execution conditions remain. The positive cooldown timeline uses hypothetical inputs.*

## 6.8 Three-step check (Case Study 6.1)

### Case Study 6.1 Hit charge shares, Reactor costs and Stamina recovery

1. **Estimate.** Assume initial raw charge 2, base generation 3, Ultimate Charge Efficiency 120%, generation bonus 20% and global recharge multiplier 1. Set the generation coefficient $K=1$ and flat bonus $A=0$. Assume sequence decay $\Delta\ge3.6$ points per subsequent hit, enough to cancel both raw charge and generation from the second hit onwards. The on-field character should gain 2.4. Using that amount as the off-field basis would overestimate each share at 1.2.
2. **Allocate precisely.** Two eligible teammates each get $2\times50\%=1$, giving **2.4 / 1 / 1** on field and off field respectively, plus **3.6** generated. All four amounts are 0 on the second hit of this sequence. A separate first hit with base 1.5 and generation 0 gives **1.8 / 0.75 / 0.75** and generates 0.
3. **Check the result.** Start one Reactor at 26 and assume full collection. Add 3.6 on hit, 13 from Parry, 10 from a kill, 10 from a skill node, 30 from an independent affix and a top-up of 7.4 for **29.6 → 42.6 → 52.6 → 62.6 → 92.6 → 100**. The node and affix use Alf's values as separate events. One ordinary payment of 100 or two Hotel base payments of 50 leave zero. At full charge the components are $(40,25,15,10,5,3,2)$. Paying the first 50 leaves $(20,12.5,7.5,5,2.5,1.5,1)$. Separately, start at 18 Stamina, pass the threshold of 1 and spend 20 to reach 0. Wait 2s and recover for 2.5s to reach **25**, still short of passing the 25 threshold. **25.01** passes. An external **+50** during exhaustion restores normal status immediately.
