Ignis DMG could come from Alf's Skill or from Extreme Heat when the gauge fills. The Skill checks DEF and ordinary CRIT. Extreme Heat weights character stats by each contributor's share of the current gauge and rolls Resonance CRIT separately. Identify the damage type before assigning affixes to multipliers.

## 2.1 Seven calculation paths

**Quick reference for one hit.** Calculate each hit or tick separately. Convert percentages to decimals, writing 20% as 0.20 and 150% as 1.50. Combine layer two DMG Bonus, layer three DMG amplification and elemental RES into $G=M_2M_3M_{\text{RES}}$. Let $H(x)$ denote damage remaining after shields. With no shield the input passes through unchanged. Direct damage and instant Resonance DMG share this last step.

$$T(x)=[x(1+g_4-r_4)+f_4]\,M_{\text{zone}}M_{\text{block}}+f_{\text{zone break}}$$

Multiply $x$ by the net Final DMG multiplier, then add the net flat amount. Apply hit-zone conversion and the fraction left after blocking, then add zone-break damage. Use 1 for inactive multipliers and 0 for inactive additions. Before difficulty scaling and rounding, the six damage paths give the following results.

$$D_{\text{standard direct}}=T\!\left(H\!\left((S M_{\text{DEF}}m+f)G(C+B)U\right)\right)$$

$$D_{\text{direct Pursuit}}=T\!\left(H\!\left((J S M_{\text{DEF}}m+f_0 L_{\text{Pursuit}}+f_{\text{move}})G(C+B)U_{\text{Pursuit}}\right)\right)$$

$$D_{\text{standard DoT}}=H\!\left((Sm+f)G\,n\right)$$

$$D_{\text{True}}=H\!\left(S(m_0+m_{\text{summon}})+f_0\right)M_{\text{zone}}+f_{\text{zone break}}$$

$$D_{\text{instant Resonance}}=T\!\left(H\!\left((A L_{\text{Resonance}}m+f)G\,V U_{\text{Resonance}}\right)M_{\text{Resonance RES}}\right)$$

$$D_{\text{Resonance DoT}}=H\!\left((A L_{\text{Resonance}}m+f)G\,M_{\text{Resonance RES}}\,nV\right)$$

- **Base values.** $S$ is the attack's designated ATK, DEF or Max HP. Check whether it belongs to the user or target. $m_0$ and $f_0$ are the original skill multiplier and flat value, $m$ and $f$ their modified values. DEF affects only the stat term. For Pursuit, $J=1$ when the target is stunned and the switch is 0 otherwise. Only the original flat Pursuit value receives level scaling.
- **Critical hits and states.** $C$ is the critical multiplier and $B$ the normal-state Break ratio. Standard direct DMG and instant Resonance DMG share $U=U_{\text{Resonance}}$. Direct Pursuit DMG uses $U_{\text{Pursuit}}$. All three include state and Parry modifiers. Only direct Pursuit DMG gains the extra DEF Reduction multiplier during Stun or weakness.
- **Resonance and stacks.** $A$ is ATK weighted by contributions to the full gauge, $L_{\text{Resonance}}$ the level coefficient and $V$ the actual damage multiplier for this hit after the Resonance CRIT roll. Apply Resonance RES after shields for instant damage and before shields for DoT. $n$ counts stacks on this tick. Five successive ticks do not multiply each tick by five.
- **Final steps.** Apply the relevant difficulty multiplier, clamp as in §2.2 and round up. With damage sharing, move shield absorption after rounding and sharing. An HP floor limits only actual HP loss.

**Healing and shields** use separate calculations. Feys's own DEF determines healing per second from Relaxed Mind. Firtho's Healing Bonus applies on the source side. Healing Received Bonus comes from the recipient. Shields have their own multiplier and base amount. Only newly added stacks count.

$$\text{healing}=(Sm+f)(1+\text{Healing Bonus})(1+\text{Healing Received Bonus})\,n$$

$$\text{shield gained}=(S m_{\text{shield}}+f_{\text{shield}})\,n_{\text{added}}$$

#### Table 2.1 Key checks for the seven paths

| Path | Source and base multiplier | Layers one to three and elemental RES | DEF and ordinary CRIT | State and Parry | Final DMG, block and hit zone |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Standard direct DMG | Stat × effective multiplier plus flat value | Yes | Yes | Skip DEF Reduction only | All three |
| Direct Pursuit Attack DMG | Multiplier term during Stun, level-scaled base flat value | Yes | Yes | Include DEF Reduction during Stun or weakness | All three |
| Instant Resonance DMG | ATK × level coefficient × effective multiplier | Yes | Skip | Yes, skip DEF Reduction | Apply the Resonance RES multiplier first, then all three |
| Resonance DoT | ATK × level coefficient, then effective multiplier and stacks | Yes | Skip | Skip | Skip, apply Resonance RES before shields |
| Standard DoT | Stat × effective multiplier plus flat value, then stacks | Yes | Skip | Skip | Skip |
| True DMG | Source stat × sum of base and summon multipliers plus base flat value | Skip | Skip | Skip | Zone conversion and bonus damage only |
| Healing | Source stat × base multiplier plus flat value, then both healing modifiers and stacks | Separate healing formula | Skip | Skip | Split into effective healing and overhealing |

Shields and persistent HP floors can affect all six damage paths. Collision damage skips the ordinary CRIT roll. Standard and Pursuit direct damage also include Break DMG against a target in its normal state.

**What counts as Pursuit?** After dodging or while dashing, tap Basic Attack with Captain Kaboom. At Lv. 1, the skill lists Pursuit Attack DMG of 10.20% × 3. All three hits use standard direct DMG and retain their ATK scaling outside Stun. The direct Pursuit path in the table gates only the stat term on Stun. See Case Study 2.4.

**Does every Execution benefit from DEF Reduction?** Of the 21 playable characters, 20 use **direct Pursuit DMG** for their Executions and benefit from DEF Reduction during Stun (such as both ATK hits of Gratia's ground Execution). Only Feys's eight-hit Execution uses **standard direct DMG** throughout and does not benefit from DEF Reduction.

![Figure 2.1 Seven paths and the checks each uses](/guides/combat-guide/en/fig2_1_seven_pipelines_matrix.webp)

*Figure 2.1 Multipliers, state checks, Final DMG and resolution for the seven paths.*

## 2.2 Three damage stages and their order

**Stage one · Base damage.** Identify the applicable stats and flat values by damage type.

$$D_{\text{standard base}}=S M_{\text{DEF}}m+f,\qquad D_{\text{Pursuit base}}=J S M_{\text{DEF}}m+f_0 L_{\text{Pursuit}}+f_{\text{move}}$$

$S$ is the specified source stat, $M_{\text{DEF}}$ the fraction taken after the target's DEF, and $m$ and $f$ the multiplier and flat value after layer one. Pursuit uses $J=1$ only during Stun and 0 otherwise. $f_0$ is the original flat Pursuit value, $L_{\text{Pursuit}}$ the level coefficient of the attack source and $f_{\text{move}}$ the additional flat damage. An original 100 at a coefficient of 1.5 plus another 20 gives 170 flat damage unaffected by DEF.

$$G=M_2 M_3 M_{\text{RES}},\qquad Q=D_{\text{base}}G,\qquad D_1=Q(C+B)$$

Use the corresponding expression above for $D_{\text{base}}$. $G$ combines DMG Bonus, amplification and elemental RES. $Q$ is pre-critical damage, $C$ this hit's critical multiplier and $B$ the Break ratio. Adding the two contributions gives stage-one damage $D_1$. Critical hits leave the Break portion unchanged.

**Stage two** adjusts for the enemy's current state and Parry result. Shields usually absorb damage here. **Stage three** applies Final DMG, zone conversion, block and zone-break damage to the remainder. Even if shields absorb stage two exactly, flat additions in stage three can still cost HP.

**Final step · Displayed damage.** Let $y$ be the result after the applicable difficulty adjustment. Above the zero tolerance, event damage is

$$D_{\text{event}}=\left\lceil\min(900{,}000{,}000,\max(1,y))\right\rceil$$

> **[Precision & Edge-Case Details]** In Figure 2.1, standard direct DMG, direct Pursuit DMG and healing replace a negative stage-one main term with 9,999,999. All damage paths except True DMG check for zero after stage one. Only standard direct, direct Pursuit and instant Resonance DMG check again after stage three. These checks affect the displayed label only. Other hit effects can still trigger. At the final step, apply any difficulty adjustment, then clamp to non-negative values. Positive damage above the zero tolerance is limited to 1–900,000,000 and rounded up. Healing retains its fractions.

## 2.3 Four damage layers and attack categories

Check whether an affix changes an attack's multiplier or its damage. In the Hotel, Gratia's “Shield DMG Multiplier” refers to her shield charge itself. The displayed Ultimate DMG Bonus adds to applicable elemental bonuses. The excerpts below omit values that vary with level.

#### Table 2.2 Four layers for standard direct DMG

| Layer | Calculation | How effects combine |
| :---: | :---: | :---: |
| One · Attack multiplier and flat value | $m=(m_0+m_{\text{summon}})(1+p)+a$, $f=f_0+f_{\text{move}}$ | Add the summon multiplier to the base rate, multiply by applicable modifiers, then add percentage points. Add the attack's flat bonus to the source value. |
| Two · DMG Bonus | $M_2=1+\max(-1,\sum g_2-\sum r_2)$ | Pool general, elemental, hit-type and attack bonuses, then subtract matching reductions. |
| Three · DMG amplification | $M_3=1+\max(-1,\sum g_3-\sum r_3)$ | Pool general, elemental and attack amplification and multiply separately. |
| Four · Final DMG | $D_{\text{final}}=D_{\text{in}}\,(1+g_4-r_4)+f_4$ | Apply the net percentage multiplier, then add flat Final DMG less flat reduction. |

**Layer one · Attack multiplier and flat value**

$$m=(m_0+m_{\text{summon}})(1+p)+a,\qquad f=f_0+f_{\text{move}}$$

$m_0$ is the original skill multiplier and $m_{\text{summon}}$ the extra multiplier from this summon. $p$ is a relative increase and $a$ adds percentage points directly. Starting at 200%, a 20% increase alone gives 240%, adding 20 percentage points alone gives 220%, and both together give 260%. Add the original flat value $f_0$ and extra attack damage $f_{\text{move}}$ to get the flat term $f$ for standard direct DMG.

**Layer two · DMG Bonus**

$$M_2=\max(0,1+\text{attacker bonus}-\text{attacker penalty}+\text{target vulnerability}-\text{target reduction})$$

Enter each sum of applicable percentages as a positive magnitude. In the table, $\sum g_2$ is attacker bonus less attacker penalty and $\sum r_2$ is target reduction less target vulnerability. These forms are equivalent. Count each effect once.

- **Add increased damage dealt.** The Motive wording “After using a Tactical Assault, their DMG is increased” covers damage during the effect. In *Till Death Do Us Part*, “Each Skill use by the holder increases their Ignis DMG” grants +8% per stack to Ignis only. “Increases Susan's Charged Attack DMG” applies only to Charged Attacks.
- **Subtract reduced damage dealt.** In the Hotel, “Reduces Lorin's Ultimate DMG” can coexist with “increases his Charged Attack DMG”. Subtract only the former for Ultimates and add only the latter for Charged Attacks.
- **Add increased damage taken.** Argos uses Champagne Waves to make targets Buzzed, “increasing their Glacies DMG taken”. Teammates' Glacies damage benefits too. Ignis damage gets no bonus.
- **Subtract reduced damage taken.** Firtho's serum reduces the affected character's incoming damage while active. Leave this reduction out when calculating their outgoing damage.

Suppose a Glacies Charged Attack has +20% general, +30% Glacies and +10% Charged Attack bonuses. The enemy takes 15% more Glacies damage and has 5% damage reduction. Layer two gives $1+20\%+30\%+10\%+15\%-5\%=1.70$. With another 8% amplification the two layers give $1.70\times1.08=1.836$.

**Layer three · DMG amplification**

$$M_3=\max(0,1+g_{\text{general}}+g_{\text{element}}+g_{\text{move}}-\sum r_3)$$

The first three terms sum to $\sum g_3$ in the table. Use the attacker's general amplification, matching element and matching attack category respectively. $\sum r_3$ subtracts only corresponding reductions in this layer. Enter 0 if none apply. Do not subtract ordinary layer-two reductions again.

Gratia's Ultimate can “amplify DMG for all characters in the team”. Red Rose's post-Ultimate effect “amplifies Ignis DMG for all characters in the team”. For Ignis, add the two before multiplying by layer two. Secondary and Resonance attacks skip layer-one percentage modifiers to the attack multiplier and layer-three attack-specific amplification. Layer-two slash, strike and pierce bonuses must match the actual attack type. Secondary ATK DMG Bonus and Skill DMG Bonus each cover a separate category.

**Layer four · Final DMG**

$$M_4=1+g_4-r_4,\qquad f_4=\text{flat Final DMG added}-\text{flat Final DMG removed},\qquad D_{\text{final}}=D_{\text{in}}M_4+f_4$$

$g_4$ and $r_4$ are the attacker's Final DMG increase and defender's Final DMG reduction as percentages. $f_4$ is in points. $D_{\text{in}}$ usually takes the remainder after shields. For instant Resonance DMG apply Resonance RES first. With 1000 remaining, 20% Final DMG increase, 5% reduction and a net flat +80, the result is $1000\times1.15+80=1230$. The 80 bypasses the 1.15 multiplier.

“Increases Alf's Final DMG” scales the remainder after shields. The Hotel's *Shears of Golden Boughs* is an exception. The text mentions only “this character's Final DMG is increased” and “their DMG taken is increased”. In practice it gives +50% general DMG Bonus, +25% Final DMG and 50% vulnerability to the holder. With no other bonuses or shields, outgoing damage scales by $1.50\times1.25=1.875$. Vulnerability applies only when the holder takes a hit.

![Figure 2.2 Three stages and four layers of standard direct DMG](/guides/combat-guide/en/fig2_2_direct_damage_four_tiers.webp)

*Figure 2.2 Where each layer applies. Layer-one Ultimate modifiers change the base rate and flat value. Layer-two Ultimate bonuses join the DMG Bonus pool.*

## 2.4 DEF scaling and a Thought Experiment benchmark

Red Rose's effect that ignores part of enemy DEF corresponds to DEF Ignore. Multiply target DEF $F$ by the fraction left. Attacker level $L$ sets the defence constant $K$. With DEF Ignore $I$, the calculation is

$$K=10L+200,\qquad F_{\text{effective}}=F(1-I),\qquad M_{\text{DEF}}=\frac{K}{K+F_{\text{effective}}}.$$

$K$ is the defence constant at attacker level $L$, $F_{\text{effective}}$ the remaining DEF and $M_{\text{DEF}}$ the fraction of the stat term retained. At 30% DEF Ignore multiply target DEF by 0.70.

For a Lv. 80 attacker, $K=1000$. At exactly 1000 effective DEF the target takes 50.00%. The same amount of DEF Ignore gives a larger relative gain against higher DEF.

> **[Precision & Edge-Case Details]** Clamp DEF Ignore to 0%–100%. Truncate effective DEF and the damage fraction separately towards zero, retaining 0.01% precision for the fraction. If the denominator falls below its valid minimum, the fraction defaults to 100%.

#### Table 2.3 DEF comparison for a Lv. 80 attacker

| Target DEF | Damage taken at zero DEF Ignore | Damage taken at 30% DEF Ignore |
| :---: | :---: | :---: |
| 600 | 62.50% | 70.42% |
| 1000 | 50.00% | 58.82% |
| 1300 | 43.47% | 52.35% |

The three Thought Experiment periods span 24 floors and 44 rooms up to Lv. 110. Assume 200 base DEF, growth of 5% of base per level, room DEF scaling of 100% and no other adjustments. Lv. 110 DEF is $200\times6.50=\mathbf{1300}$. Against a Lv. 80 attacker with zero DEF Ignore the target takes **43.47%**. This benchmark assumes a starting value. The battlefield supplies each enemy's actual HP, ATK and DEF.

![Figure 2.3 Damage taken after DEF and gains from DEF Ignore](/guides/combat-guide/en/fig2_3_defense_and_penetration_curves.webp)

*Figure 2.3 DEF curve for a Lv. 80 attacker and illustrative Lv. 110 inputs.*

> **[Implementation vs. In-Game Text]** Thought Experiment allows 180s per room. The star descriptions imply reference totals of 240s for one room and 480s for two. For example, the first tier says “Complete the challenge with more than 60s to spare” or “Complete the challenge with more than 120s to spare”. The corresponding target times are 180s and 360s. The exact boundaries used for online scoring remain unconfirmed.

## 2.5 Critical hits, Break DMG and diminishing relative gains

**Critical multiplier**

$$C_{\text{crit}}=1+\max(0,\text{attacker CRIT DMG bonus}-\text{target CRIT DMG resistance}),\qquad C=\begin{cases}C_{\text{crit}}&\text{CRIT}\\1&\text{no CRIT}\end{cases}$$

Enter CRIT DMG as the extra fraction. With a base 50% bonus and zero resistance, a critical hit deals 1.50× damage. A non-critical hit always uses 1×.

**Critical probability and average multiplier**

$$p_{\text{crit}}=\frac{c+1}{10{,}001},\qquad \mathbb E[C]=1+p_{\text{crit}}(C_{\text{crit}}-1)$$

$c$ is the critical threshold in units of 0.01 percentage points, with 1 unit per step. The base 5.00% CRIT Rate gives 500 units. $p_{\text{crit}}$ is the actual probability, 1 for guaranteed critical hits and 0 when prohibited. $\mathbb E[C]$ averages many attacks. A single damage number uses that hit's $C$.

> **[Precision & Edge-Case Details]** Standard and Pursuit rolls draw an integer from 0 to 10,000 inclusive. A roll at or below threshold $c$ succeeds, giving $(c+1)/10{,}001$. Ordinary 0% still has probability $1/10{,}001$ and 100% guarantees a critical hit.

**Break DMG**

$$B=\begin{cases}\text{attacker Break DMG}\times\text{innate coefficient}&\text{normal}\\0&\text{stunned or weakened}\end{cases},\qquad D_{\text{Break}}=QB$$

Use the attacker's displayed Break DMG plus applicable bonuses and look up the acting character's innate coefficient. $Q$ is pre-critical damage from §2.2. Add $D_{\text{Break}}$ to the critical result. All else equal, the gain over zero Break DMG is $B/C$. At higher critical multipliers this fixed increment contributes a smaller share of total damage. Innate coefficients across 21 profiles range from **64.90% to 260.09%**. Munin and Hugin both have 68.69%. *Hey, Jack* grants +8% Break DMG per stack for 5s, up to 3 stacks.

![Figure 2.4 Innate Break coefficients and critical multipliers](/guides/combat-guide/en/fig2_4_nonbreak_crit_dilution.webp)

*Figure 2.4 Innate Break coefficients for 21 profiles and the effect of critical multipliers on relative gains.*

## 2.6 Elemental RES and Resonance RES

**Elemental RES**

$$M_{\text{RES}}=\max(0,1+P-R)$$

$P$ is the attacker's RES Penetration for the element in question, and $R$ is the target's matching RES after buffs and debuffs. For Glacies damage, Glacies RES Penetration raises $P$, while Argos's Hotel effect “reduces targets' Glacies RES” and lowers $R$. Buzzed increases Glacies DMG taken in layer two without changing RES.

Penetration can take net RES below zero. The excess increases damage linearly. Common seven-element armour grants +10% to Ignis, Glacies, Fulmen, Gravitas, Radiatio, Alba and Ferrugo. Against this armour, 20% penetration gives a net multiplier of 1.10.

**Resonance RES**

$$M_{\text{Resonance RES}}=1+\operatorname{round}_{4}\!\left(\frac{p_{\text{Resonance}}-r_{\text{Resonance}}}{2}\right)$$

$p_{\text{Resonance}}$ is attacker Resonance RES Penetration and $r_{\text{Resonance}}$ target Resonance RES. Halve the difference and round to the nearest four decimal places, taking the higher value on a tie. With 8% penetration from Rex's Psyche and 50% target Resonance RES, the multiplier is $1+(0.08 - 0.50)/2=0.79$. Apply it after shields for instant Resonance DMG and before shields for Resonance DoT.

## 2.7 State multipliers during Stun and weakness

**State multiplier**

$$M_{\text{state}}=\begin{cases}1-r_{\text{normal}}&\text{normal}\\L_{\text{DEF Reduction}}(1+g_{\text{stun}})&\text{stunned or weakened, direct Pursuit}\\1+g_{\text{stun}}&\text{stunned or weakened, standard direct or instant Resonance}\end{cases}$$

All three inputs come from the target. $r_{\text{normal}}$ is damage reduction outside Stun, $L_{\text{DEF Reduction}}$ the DEF Reduction multiplier and $g_{\text{stun}}$ the extra damage taken during Stun. Enter 150% DEF Reduction as 1.50 and 20% extra damage during Stun as 0.20. During Stun or weakness, standard direct and instant Resonance DMG both scale by **1.20**. Direct Pursuit DMG scales by **1.80**. DoT and True DMG skip this step. Break Exploit affects DEF Reduction buildup and does not enter this formula directly.

**Parry and block**

$$M_{\text{Parry}}=\max(0,1-r_{\text{Parry}}),\qquad M_{\text{block}}=\max(0,1-r_{\text{block}})$$

Use the defender's active Parry and block reductions respectively, entering 0 for an inactive check. Playable characters have 100% innate reduction for each, so a successful check sets its multiplier to 0.

$$U=U_{\text{Resonance}}=M_{\text{state, standard}}M_{\text{Parry}},\qquad U_{\text{Pursuit}}=M_{\text{state, Pursuit}}M_{\text{Parry}}$$

Apply $U$ and $U_{\text{Pursuit}}$ before shields in the opening formulas. Select the state multiplier from the first equation in this section. Block comes after Final DMG.

**Hit-zone conversion and zone-break damage**

$$M_{\text{zone}}=\max(0,\text{hit-zone damage conversion}),\qquad T(x)=D_{\text{final}}M_{\text{zone}}M_{\text{block}}+f_{\text{zone break}}$$

$x$ enters layer four and $D_{\text{final}}$ leaves it. Use a conversion rate of 1 without zone modifiers. $f_{\text{zone break}}$ is flat damage for breaking a zone on this hit. Use 0 if inactive. Add it after block.

> **[Precision & Edge-Case Details]** When applying DEF Reduction, round the product to nearest with ties up before writing it back in fixed point. Stun and weakness modifiers use the hit's snapshot. If the same hit advances a break, damage and buildup may read at different times.

## 2.8 Standard DoT, True DMG and direct HP loss

**Standard DoT stacks**

$$D_{\text{per tick, before shield}}=(Sm+f)M_2 M_3 M_{\text{RES}}\,n$$

$S$ is the designated source stat, $m$ and $f$ the effective multiplier and flat amount. Apply DMG Bonus, amplification and elemental RES in order, then multiply by active stacks $n$. At 100 per tick per stack, three stacks deal 300 per tick. It takes four such ticks to deal 1200.

The game describes Bleed as follows. “Deals 10% ATK of Physical Damage every second. This effect can reach 50 stacks and lasts 10s.” The words “every second” set the interval and 50 is the stack cap. Each tick uses its active stack count, attacker stats at application and defender stats at tick time.

**Hit-zone modifiers for True DMG**

$$D_{\text{True}}=H\!\left(S(m_0+m_{\text{summon}})+f_0\right)M_{\text{zone}}+f_{\text{zone break}}$$

Multiply $S$ by the sum of the original attack and extra summon multipliers, then add the original flat amount $f_0$. $H$ applies shields. Multiply the remainder by zone conversion and finally add flat zone-break damage.

The short description for the Hotel Catalyst *Fire Quartz* reads “Basic Attacks trigger a True Pummel effect, dealing additional Basic Attack DMG.” Basic Attack identifies the damage category. True specifies the calculation path. Shields can still absorb the extra damage, and hit-zone modifiers apply.

**Direct HP loss**

An affix that removes HP directly subtracts from current HP and leaves shields intact. A persistent HP floor still preserves at least 1 HP.

#### Table 2.4 How three forms of HP loss resolve

| Check | Standard DoT | True DMG | Direct HP loss from affix |
| :---: | :---: | :---: | :---: |
| DEF and ordinary CRIT | Skip | Skip | Skip |
| Layers one to three and elemental RES | Apply | Skip | Skip |
| Ordinary shields | Absorb | Absorb | Bypass |
| Zone conversion and zone-break damage | Skip | Apply | Skip |
| Difficulty scaling and rounding damage up | Apply | Apply | Skip, use affix precision |
| Persistent 1 HP floor | Protected | Protected | Protected |

## 2.9 Healing, shields, damage sharing and HP floors

### Healing modifiers on both sides and overhealing

$$H_{\text{total}}=(S m+f)(1+\text{Healing Bonus})(1+\text{Healing Received Bonus})\,n.$$

The attack specifies $S$, for example the healer's Max HP or DEF. $m$ is the healing multiplier, $f$ the flat value and $n$ the stack count. Split total healing $H_{\text{total}}$ according to missing HP immediately before healing.

$$H_{\text{effective}}=\min(H_{\text{total}},\text{Max HP}-\text{current HP}),\qquad H_{\text{excess}}=H_{\text{total}}-H_{\text{effective}}$$

Healing Bonus comes from the source and Healing Received Bonus from the target. The icons may be swapped, so check the names.

### Team and personal shields

$$\text{shield gained}=(S m_{\text{shield}}+f_{\text{shield}})\,n_{\text{added}}$$

$S$ is the stat specified by the shield skill, $m_{\text{shield}}$ its multiplier and $f_{\text{shield}}$ the base shield per stack. $n_{\text{added}}$ counts only successfully added stacks. Gratia's team shield uses Max HP and Feys's uses DEF. Each hit consumes team shields before personal shields and uses the oldest shield first within a pool.

**Overflow from one shield**

$$H(x)=\frac{\max(0,kx-W)}{k}\quad(k>0)$$

$x$ is incoming damage at this shield, $W$ its remaining capacity and $k$ its damage taken coefficient, usually 1. Feed overflow into the next shield. The last remainder is the post-shield value in §2.1. With no shield the input passes through unchanged.

Ordinary hits consume shields at the end of stage two. Only overflow receives percentage Final DMG modifiers. Flat Final DMG in stage three can still remove HP after complete absorption. Active damage sharing moves shield absorption after final damage calculation and sharing, applying it to the retained amount.

> **[Precision & Edge-Case Details]** Round the shield multiplier to the nearest 0.01%, use an integer base shield and truncate the stat product towards zero to four decimal places. A shield with strictly less than 1.0 remaining breaks immediately. Discarding that fraction creates no overflow. For coefficient $k$, multiply incoming damage by $k$ before absorption and divide the remainder by $k$ before returning it. Skip this shield when $k\leq0$.

### Damage sharing and the 1 HP floor

$$D_{\text{retained}}=\max(1,D_{\text{event}}-D_{\text{transferred}}),\qquad D_{\text{pending}}=H(D_{\text{retained}})$$

For positive damage that triggers sharing, $D_{\text{event}}$ is final event damage and $D_{\text{transferred}}$ the points transferred according to the sharing ratio. At least 1 point stays with the original target. Apply shields as above to obtain pending HP loss $D_{\text{pending}}$. The recipient takes the calculated transfer without recalculating DEF or RES. Damage such as a block counter resolves independently under its own attack rules.

$$\text{HP lost with floor}=\min(D_{\text{pending}},\max(0,\text{HP before loss}-1))$$

Without sharing, $D_{\text{pending}}$ takes event damage after shields. If HP would fall strictly below 1.0 and protection applies, actual loss changes to leave 1.0 HP. The original event can retain its damage number. Protection may come from a single-attack survival flag, persistent protection or a direct lower bound, each subject to its event or state conditions. Persistent protection covers True DMG, DoT and direct affix HP loss. Revival restores a downed character based on Max HP and recovery percentage, rounded up to at least 1.

![Figure 2.5 Healing, shields, damage sharing and HP floors](/guides/combat-guide/en/fig2_5_heal_shield_lockhp_flow.webp)

*Figure 2.5 Healing and overhealing, two timings for shield absorption and how HP floors apply.*

## 2.10 Three-step checks (Case Studies 2.1–2.5)

### Case Study 2.1 Four damage layers, summon base rates and Pursuit critical hits

At 2000 ATK and Lv. 10 against 300 DEF, the target takes 50%. Assume a 200% Ignis Skill base rate, layer one +20% and +30 percentage points, layer two +120%, layer three +25%, layer four +10% and flat +100. Assume no shield, no critical hit and net RES of 0.

1. **Locate the multipliers.** Reduce source ATK to 1000 first. Layer one gives $2.00\times1.20+0.30=2.70$. Its two modifiers affect the attack multiplier differently.
2. **Recalculate by layer.** Stage one gives $1000\times2.70\times2.20\times1.25=\mathbf{7425}$ and Final DMG is $7425\times1.10+100=\mathbf{8267.5}$. An extra 50 percentage points from a summon change layer one to $(2.00+0.50)\times1.20+0.30=3.30$ and Final DMG to 10,082.5.
3. **Resolve and compare critical hits.** Round the two direct hits up to **8268** and **10,083**. Separately, assume a 300% Pursuit multiplier during Stun and flat $100\times1.5$. Keep the 1000 ATK after DEF and drop the earlier bonuses. Use 150% DEF Reduction as a factor of 1.50 and 20% extra damage taken during Stun as a factor of 1.20. A non-critical hit gives $3150\times1.50\times1.20=\mathbf{5670}$ and a 2.50× critical hit gives **14,175**.

### Case Study 2.2 DEF Ignore, Break and Stun against the Lv. 110 benchmark

Lv. 80 Lorin has 2400 ATK, a 250% attack multiplier and layer-two and layer-three factors of 1.60 and 1.20. Assume a Lv. 110 target with 1300 DEF and +10% RES to all seven elements. Give the attacker +20% Fulmen RES Penetration, +30% DEF Ignore, +80% Break DMG and a critical multiplier of 2.50. During Stun, assume 150% DEF Reduction and 30% extra damage taken. All other modifiers are neutral.

1. **Find the damage fraction.** With $K=1000$, effective DEF falls from 1300 to 910. Damage taken rises from **43.47%** to **52.35%**, a relative gain of **20.43%**.
2. **Recalculate each branch.** Pre-critical damage is $2400\times0.5235\times2.50\times1.60\times1.20\times1.10=6633.7920$. The Break ratio $0.80\times2.5994$ truncates to 2.0795, adding 13,794.9704 independently. Normal-state non-critical and critical damage are 20,428.7624 and 30,379.4504. During Stun, omit Break DMG. For this standard direct hit, multiply critical damage of 16,584.4800 only by the 1.30 factor for extra damage taken during Stun to get 21,559.8240.
3. **Resolve.** The displayed values are **20,429, 30,380 and 21,560**. With identical stats and matching elemental penetration, switching to Alba or Ferrugo still gives **30,380** on a normal-state critical hit.

### Case Study 2.3 From healing and shield capacity to actual HP loss

1. **Healing and shields.** With 25,000 source HP, 12% scaling, flat 400, +20% healing and +15% healing received, the result is $(25{,}000\times0.12+400)\times1.20\times1.15=\mathbf{4692}$. At 15,500 / 18,000 HP the recipient gets **2500 effective healing and 2192 overhealing**. Gratia's Lv. 10 team shield at Psyche zero gives $25{,}000\times9.94\%+1175=\mathbf{3660}$. At rank one, 11.928% becomes 11.93%, giving $25{,}000\times11.93\%+1410=\mathbf{4392.5}$.
2. **Compare two hits.** A 3660 team shield absorbs 3000 stage-two damage, leaving 660 and the personal shield intact at 1500. Assume flat +120 in stage three causes **120 HP loss**. If the remaining 660 shield takes another hit for 659.60, the last 0.40 breaks with **0** overflow.
3. **Check the HP floor.** Against a 3660 team shield and 1500 personal shield, 6460 stage-two damage leaves 1300 for stage three at 1.20×, giving **1560** event damage. With 1200 HP before loss and active protection, the target loses **1199** and retains **1 HP**.

### Case Study 2.4 Pursuit damage before and during Stun

Assume a Lv. 10 attacker with 2000 ATK against 300 DEF. The target has 100,000 Max HP and takes 50% after DEF. Assume no critical hits, Break DMG, net RES, shields or other modifiers beyond those listed.

1. **Check the skill.** Against a normal target, each hit of Captain Kaboom's Lv. 1 Pursuit deals $2000\times0.50\times10.20\%=102$ standard direct DMG. All three hits deal **306** in total.
2. **Switch to a direct Pursuit hit.** Take a direct Pursuit example scaling with 1.25% of target Max HP, a base flat value of 10 and an assumed level coefficient of 1.5. Outside Stun, the stat term switches off and only $10\times1.5=\mathbf{15}$ remains.
3. **Recalculate during Stun.** The base rises to $100{,}000\times0.50\times1.25\%+15=640$. With DEF Reduction at 150%, the hit deals $640\times1.50=\mathbf{960}$. DEF applies only to the Max HP term.

### Case Study 2.5 A single hit of Gratia's Execution

Keep the same target and level coefficient. Take the Lv. 1 direct Pursuit hit under Gratia's Execution that scales with target Max HP against a stunned target.

1. **Calculate the base.** The hit scales with 1% of target Max HP plus a base flat value of 10. This gives $100{,}000\times0.50\times1\%+10\times1.5=515$.
2. **Apply the state modifiers.** With DEF Reduction at 150% and 20% extra damage taken during Stun, a non-critical hit deals $515\times1.50\times1.20=\mathbf{927}$.
3. **Compare a critical hit.** A critical multiplier of 2.50 gives $515\times2.50\times1.50\times1.20=2317.5$, rounded up to **2318**. Calculate the two ATK-scaling hits of her ground Execution separately.
