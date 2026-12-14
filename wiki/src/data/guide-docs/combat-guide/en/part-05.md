A single attack can involve several targets. Lock-On selects the current target. The skill action decides whether to adjust movement and facing towards it. Aim Assist can narrow this down to a body part. Pulls move targets after a hit or field takes effect. Check each step separately when an attack tracks the wrong way, a dash stops early or only some enemies group up.

## 5.1 Four targeting layers and manual hard lock

1. **Screen candidates.** Gather valid enemy positions, character facing, camera direction and player input for filtering and scoring.
2. **Manual hard lock.** Track six states — off, searching, locked, switching, holding a lost target and holding after death. With a valid hard lock, soft lock reuses that target with a score of 1.0.
3. **Automatic soft lock and action targeting.** A new search evaluates geometry and weights. Skills can request their own scoring presets.
4. **Camera focus.** Automatic focus checks the delay without a target, camera input and battlefield settings before following. Skill focus has separate interruption and recovery rules.

An ordinary hard lock can hold a lost target for 3s. The unlock yaw threshold is 135°. Enhanced lock can exempt lateral movement from unlocking where applicable. Manual switching has a 0.6s cooldown and follows horizontal input.

#### Table 5.1 Manual target switching across three control schemes

| Platform | Input required after cooldown |
| :---: | :---: |
| Mouse and keyboard | Absolute horizontal mouse displacement in one frame divided by frame time must exceed 700. |
| Controller | Horizontal right-stick magnitude above 0.1 for at least 0.3s in total. |
| Touch | Absolute raw horizontal swipe in one frame above 0.5. |

Switching divides camera-relative horizontal yaw into sectors bounded by $-90^\circ$, $0^\circ$ and $90^\circ$. Within a forward sector, candidates sort by horizontal screen coordinate. In rear sectors they sort by horizontal yaw.

> **[Precision & Edge-Case Details]** Lock state updates use time steps of 0–0.1s with an 11-iteration guard per frame. The mouse speed denominator is at least 0.0001s. Touch uses raw displacement per frame, so the same swipe speed produces different displacements at different frame times.

![Figure 5.1 Four targeting layers and available settings](/guides/combat-guide/en/fig5_1_targeting_four_layer_coverage.webp)

*Figure 5.1 Four targeting layers across 21 profiles. Selecting an enemy and locking on to a body part require separate checks.*

## 5.2 Six factors in automatic soft lock

With no new input or forced search, soft lock can keep its target. A forced search after taking a hit and automatic focus without a target each have a 0.5s delay. A new search checks candidate validity, geometry and numerical validity before ranking scores. Occlusion has a separate check.

For each eligible candidate use the curve score $c_i$ and weight $w_i$ for each factor. Normalise by the sum of weights.

$$S=\frac{\sum_i w_i\operatorname{clamp}(c_i,0,1)}{\sum_i w_i}$$

#### Table 5.2 Soft-lock limits and five weight presets

| Preset | Distance | Movement input | Character yaw | Camera yaw | Pitch | Character facing |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Geometric limit | 4800 cm | 180° | 180° | 180° | 90° | 180° |
| Default | 1 | 0.5 | 0 | 1 | 0 | 0 |
| Distance | 10 | 0.1 | 0 | 0.1 | 0 | 0.1 |
| Input direction | 1 | 10 | 0 | 1 | 0 | 0.1 |
| Character facing | 0.1 | 0.1 | 0 | 0.1 | 0 | 10 |
| Camera direction | 0.1 | 0.1 | 0 | 10 | 0 | 0.1 |

At 0, 500, 1001 and 4800 cm the distance curve scores about 1, 0.8, 0.05 and 0 respectively. Input direction scores 0.8 at 40° but only 0.05 at 41°. Camera yaw scores 0.95 and 0.10 at those angles. Pitch stays at 1 within range. All five presets give character yaw and pitch a weight of 0. Character facing has a separate weight.

> **[Precision & Edge-Case Details]** When the largest absolute component of movement is at most 0.0001, remove input direction from both numerator and denominator. The default denominator drops from 2.5 to 2. It must exceed 0.00000001. Accumulate terms in single precision. Camera input is checked separately per axis. Its current pause lasts 0s.

![Figure 5.2 Soft-lock curves, five presets and scores without directional input](/guides/combat-guide/en/fig5_2_softlock_curves_weights.webp)

*Figure 5.2 Geometric limits, falloff curves and weights jointly determine each candidate's score.*

## 5.3 Attack alignment, camera focus and multiple lock-on points

Actions can request skill soft lock, camera focus or forced hard lock. Individual actions trigger smart movement, facing correction and stopping on approach. Breaking lock can clear enemy tracking of a character. Protection from hits depends on the action's own window.

Stopping on approach uses the gap between collision surfaces $d-r_1-r_2$, where $d$ is centre distance and $r_1$ and $r_2$ are the two collision radii. The observed Munin dash and Hugin focus attack use 100 cm. Focus duration and interruption settings vary by target count and platform.

#### Table 5.3 Camera focus settings by target count

| Targets | Platform | Unlock timer threshold | Camera interruption cooldown | Low-priority focus |
| :---: | :---: | :---: | :---: | :---: |
| Single | All three | 100s | 0s | Evaluate normally |
| Multiple | Mouse and keyboard | 0.4s | 2.5s | Ignore |
| Multiple | Controller and touch | 5s | 1s | Evaluate normally |

Across 21 profiles, 789 distinct actions contain 515 skill soft lock requests and 587 camera focus requests. Munin and Hugin each have 40 actions with 24 soft lock and 27 focus requests. One action can request either repeatedly or both together. Three variants of Morgane's skill also request a forced hard lock.

Of 13 close stops, Munin and Hugin have one each and Gucia has eight, all at 100 cm. Firtho has one in each of two executions. The fourth hit of Cynthia II's Basic Attack in the Hotel uses a 50 cm threshold.

Multi-part enemies can enable each point and grant soft and hard locks separately. The four enemies below have 18 lock points between them. Of the 8 points on Ashley's chariot in phase one, 3 allow both locks and 5 only soft lock. All 6 on Vita et Mors allow both but start disabled. The second phase of the Statue of the Nameless Saint allows both on the main point. Another starts disabled. Both Tailbreak points start active and allow both locks. If attacks track a part that you cannot select manually, check whether the point allows hard lock and whether it is active in the current phase.

## 5.4 Aim Assist by platform, projectile tracking and landing points

A valid hard lock can pass its attachment point to Aim Assist. In free aim, Aim Assist first filters engaged enemies and aimable objects through the view frustum. It then adjusts aim using part weights, screen position and the relevant curves. Automatic aiming speed can vary by platform for the same character.

#### Table 5.4 Sample peak speeds on automatic aiming curves

| Character | Mouse and keyboard | Controller | Touch |
| :---: | :---: | :---: | :---: |
| Munin, Hugin, Argos, Cynthia II, Grimm | 0 | 800 | 800 |
| Alf | 20 | 20 | 100 |
| Feys | 20 | 800 | 800 |
| Tinsley | 30 | 30 | 30 |

> **[Precision & Edge-Case Details]** Aim Assist scales time against 0.016s. With a constant interpolation fraction $a$, repeating $n$ times closes a fraction $1-(1-a)^n$ of the gap. A peak of 0 means no acceleration from that automatic rotation curve. Part selection and other assistance checks still run independently.

Projectile tracking updates flight direction separately. Area skills and summons can use independent spatial targeting for landing points. Sampling a ring maps a uniform variable $u$ to $r=\sqrt{r_{\min}^2+u(r_{\max}^2-r_{\min}^2)}$ so that equal areas have similar probabilities. Random placement allows at most 20 attempts.

## 5.5 Sustained pulls, negative impulses and size thresholds

**Sustained pulls** apply force every frame while the field is active. Increase speed towards the centre, cap it, then update position using the new speed. Braking controls residual speed outside the outer radius, inside the hollow centre or after removal. Let distance to centre be $d$, radial speed $v$, acceleration $a$, speed cap $v_{\max}$ and braking $b$. A collision-free single-axis model updates as follows.

$$v_{\text{force}}'=\min(v+a\Delta t,v_{\max}),\qquad v_{\text{braking}}'=\max(v-b\Delta t,0),\qquad d'=d-v'\Delta t.$$

**Negative hit impulses** direct movement inwards on hit. With impulse $I<0$ and target weight $m$, inward magnitude is $\max(g+k_1|I|-k_2m,0)$. For light impulses $(g,k_1,k_2)$ equals $(15,1,0.15)$ and for heavy impulses it equals $(260,2,0.6)$. Cordelia's fourth Basic Attack hit, Dodge Counter, light charged attack and fully charged attack at high Chainsaw Speed each include an impulse of −10.

By default a sustained pull requires size rounded up to be below 3. Classes 1 and 2 pass while 3 and 4 fail. Of the 52 entries in Table 8.3, 49 pass and 3 fail. Passing size still leaves checks for an ongoing Execution, life state and special immunities.

#### Table 5.5 Typical sustained pull settings

| Field | Outer radius (cm) | Inner radius (cm) | Acceleration (cm/s²) | Speed cap (cm/s) | Braking (cm/s²) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Cynthia II's moon | 1200 | 200 | 2000 | 2000 | 50,000 |
| Enhanced Dark Star (large) | 975 | — | 50 | 50 | 200 |
| Weakened Dark Star (small) | 325 | — | 50 | 50 | 200 |
| Susan's Ultimate pull | 1200 | 150 | 36,000 | 36,000 | 30,000 |
| Ashley, Quenched hits three and four | 400 / 600 | 200 | 10,000 | 10,000 | 100,000 |
| Ashley, Quenched Skill | 1500 | 350 | 30,000 | 15,000 | 100,000 |
| Ashley, All to Ashes | 600 | 200 | 3000 | 3000 | 100,000 |
| Cynthia II, fourth Basic Attack | 500 | 20 | 1000 | 1000 | 10,000 |
| Captain Kaboom, third charge level | 700 | 200 | 1500 | 1500 | 20,000 |

Susan's observed focus and combo skill pulls have radii of 500 and 800 cm respectively. Morgane's third Basic Attack hit and Parry Counter use a box with half-extents of 800, 1000 and 200 cm. The inner box has a half-extent of 10 cm on each axis. Acceleration is 18,000 cm/s², the speed cap is 18,000 cm/s and braking is 100,000 cm/s². Some enemy fields reverse the force and push targets out. No dedicated sustained pull or negative impulse appears in the actions of Skink, Feys or Tinsley.

The two Dark Star pull fields above are special Hilbert's Hotel templates with large (975 cm) and small (325 cm) pull radii, calculated independently of damage radius. Standard Gravitas Resonance Dark Star (see [§3.4](/guides/mechanics/combat-guide/part-03/#en-sec-3-4)) is a 320 cm spherical damage field without sustained pull.

> **[Precision & Edge-Case Details]** Exactly 2 passes, while 2.0001 rounds up to class 3. Allow $v/\max(|b|,1)$ for braking. Field updates, collisions, terrain and target state also affect actual displacement.

![Figure 5.3 Sustained pulls, negative impulses and size thresholds](/guides/combat-guide/en/fig5_3_traction_kinematics_gates.webp)

*Figure 5.3 The moon and Dark Star trajectories use their respective parameters. Size counts cover only the default size check.*

## 5.6 Cynthia II and Lovely Sugar

*Lovely Sugar* replaces Cynthia II's regular Ultimate in the Hotel. The regular Ultimate creates one moon field. The enhanced version creates two identical fields on the same frame. Each lasts the usual 5s at ranks 0–1 or 8s from rank 2 onwards.

> **[Implementation vs. In-Game Text]** *Lovely Sugar* promises 100% more AoE and pulling force. Each field retains its 1200 cm outer radius, 200 cm inner radius and the acceleration, speed cap and braking in Table 5.5. If both fields act on a target, their velocity contributions add as vectors. Direction and duration matter. Doubling the radius or acceleration would give a different model. Actual displacement and how to obtain the card still need in-game verification.

## 5.7 Three-step check (Case Study 5.1)

### Case Study 5.1 Soft-lock switching, stopping distance and two pull trajectories

1. **Estimate.** A is 400 cm away and B is 800 cm away. Distance alone favours A. In Table 5.2 column order, use $(400,60,30,15,0,30)$ for A and $(800,0,60,45,0,60)$ for B, with distances in cm and angles in degrees. Assume both pass screening and force a new search.
2. **Resolve precisely.** Without directional input the default scores for A and B are 0.910625 and 0.224010. Moving towards B gives 0.737133 and 0.379208 by default and 0.193215 and 0.863829 with input priority. The choices are **A, A and B**. During a dash with centres 120 cm apart and radii of 40 cm each, the gap is 40 cm, below the 100 cm stopping threshold. Default pull checks accept classes 1 and 2 and reject 3 and 4.
3. **Check displacement.** Assume 60 FPS, a stationary start, no collisions and continuous force until entry into the inner circle or the specified frame count. Starting at 750 cm, the target takes **44 frames** to reach 200 cm under the moon's pull, then brakes for **2 frames** to **189.444444 cm**. Large enhanced Dark Star moves it from 800 cm over **300 frames** to **574.583333 cm**, then brakes after removal for **15 frames** to **568.75 cm**. At target weight 100, light impulses $-200$ and $-400$ give magnitudes **200 and 400**, while heavy impulse $-1$ gives **202**. These results assume the stated integration conditions.
