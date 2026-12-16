Every action player has run into three maddening combat moments: you push the stick right, yet your character spins left to slash a closer mob; your gap-closer slams on the brakes halfway to the boss; or you cast a grouping skill and tiny mobs fly straight in while an elite barely budges. This chapter unpacks targeting, camera focus, Aim Assist, and pull physics so you always know what happened under the hood.

## 5.1 Four Targeting Layers and Manual Hard Lock

Targeting runs across four layers from bottom to top:

1. **Candidate collection**: Gathers valid enemy positions, character facing, camera direction, and your directional input.
2. **Manual hard lock (top priority)**: Once you manually lock onto an enemy, soft lock immediately adopts that target with a top score of `1.0` instead of jumping around.
3. **Automatic soft lock and action targeting**: Without hard lock, soft lock scores every eligible enemy using distance, movement input, and camera angle, and individual skills can request their own weight presets.
4. **Camera focus**: Decides whether the camera rotates automatically to track your target and how long manual camera swings interrupt it.

A few handy manual hard-lock thresholds: if a locked target temporarily breaks line of sight, hard lock **holds on for `3s`**; rotating horizontal yaw past **`135°`** breaks lock (enhanced lock branches can exempt lateral movement from unlocking). Manual target switching carries a **`0.6s` cooldown**, after which pushing left or right cycles targets — candidates in front sectors sort by horizontal screen position, while rear sectors sort by horizontal yaw (sector boundaries sit at `-90°`, `0°`, and `90°`). Platform switch thresholds are listed below:

#### Table 5.1 Manual target-switching input thresholds across platforms

| Platform | Required input once cooldown expires |
| :---: | :--- |
| Mouse and keyboard | Absolute horizontal mouse displacement in one frame divided by frame time exceeds `700`. |
| Controller | Right-stick horizontal magnitude exceeds `0.1` for at least `0.3s` total. |
| Touch | Absolute raw horizontal swipe displacement in a single frame exceeds `0.5`. |

![Figure 5.1 Four targeting layers and available settings](/guides/combat-guide/en/fig5_1_targeting_four_layer_coverage.webp)

*Figure 5.1 Four targeting layers, action targeting coverage across all 21 profiles, and multi-part lock permissions.*

> **Deep Dive (Advanced)**
>
> - **State machine and frame-step limits**: Manual hard lock moves across six states: off, searching, locked, switching, holding a lost target, and holding after death. State update steps clamp to `0–0.1s` with an 11-iteration per-frame cap; mouse speed floors its frame-time denominator at `0.0001s`; and because touch reads raw single-frame swipe displacement, identical swipe speeds produce slightly different per-frame readings at different frame rates.

## 5.2 How Automatic Soft Lock Picks Targets (Six-Factor Scoring)

When manual hard lock is off, soft lock tries to stick to your current target as long as you do not push a new direction or trigger a forced search (forced search after taking a hit and targetless auto-focus each carry a `0.5s` delay). When a fresh search runs, the system filters out occluded or out-of-range enemies, reads each factor's falloff curve, and picks the highest weighted average score:

#### Table 5.2 Soft-lock screening limits and five common weight presets

| Preset | Distance | Movement input | Character yaw | Camera yaw | Pitch | Character facing |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Screening limit | 4,800 cm | 180° | 180° | 180° | 90° | 180° |
| Default | 1 | 0.5 | 0 | 1 | 0 | 0 |
| Distance priority | 10 | 0.1 | 0 | 0.1 | 0 | 0.1 |
| Input direction priority | 1 | 10 | 0 | 1 | 0 | 0.1 |
| Character facing priority | 0.1 | 0.1 | 0 | 0.1 | 0 | 10 |
| Camera direction priority | 0.1 | 0.1 | 0 | 10 | 0 | 0.1 |

Three steep curve drop-offs explain almost every "stubborn soft lock" moment:

- **Distance falls off a cliff past 10 m**: Inside 5 m (`500 cm`), distance scores `0.8+`, then plunges to `0.05` right past **10 m (`1,001 cm`)**.
- **Input direction and camera yaw drop sharply past 40°**: Inside `40°`, both score high (`0.8` for input direction, `0.95` for camera yaw), then collapse at **`41°`** to `0.05` and `0.10`.
- **On the Default preset, distance (`1`) and camera yaw (`1`) outweigh movement input (`0.5`)**: Suppose Enemy A stands `400 cm` away (`60°` off your movement input, `15°` off camera) while Enemy B stands `800 cm` away (`0°` dead-on your movement input, `45°` off camera). With no directional input, soft lock naturally picks **A**. Even if you push straight towards B, Default weighting still favours **A** because distance and camera angle win out; only an **Input direction priority** skill flips targeting to **B**.

![Figure 5.2 Soft-lock curves, five presets and scores without directional input](/guides/combat-guide/en/fig5_2_softlock_curves_weights.webp)

*Figure 5.2 Soft-lock falloff curves, five weight presets, and a side-by-side two-target switching comparison.*

> **Deep Dive (Advanced)**
>
> - **Normalised soft-lock score and zero-input rule**: Across all five presets, character yaw and pitch have weight `0` (pitch curves sit at `1` within `90°`). Overall score is:
>   $$S = \frac{\sum_i w_i \operatorname{clamp}(c_i, 0, 1)}{\sum_i w_i}$$
>   Whenever the largest absolute component of movement input is $\le 0.0001$, the movement-input term drops out of both numerator and denominator (shrinking Default's denominator from `2.5` to `2`). The denominator must exceed `0.00000001`, terms sum in single precision, and camera-input pause currently lasts `0s`.
> - **Exact scores for the two-target example above** (in Table 5.2 column order, A = `(400, 60, 30, 15, 0, 30)`, B = `(800, 0, 60, 45, 0, 60)`, forced re-search):
>   - Default + no directional input: A **`0.910625`** vs. B **`0.224010`** → picks **A**.
>   - Default + pushing towards B: A **`0.737133`** vs. B **`0.379208`** → still picks **A**.
>   - Input direction priority + pushing towards B: A **`0.193215`** vs. B **`0.863829`** → switches to **B**.

## 5.3 Attack Alignment, Close Stop, Camera Focus and Multi-Part Lock-On

Individual attacks can actively request skill soft lock, camera focus, or even a **forced hard lock**, as well as smart movement, facing alignment, close stops, or lock-breaks (dropping enemy tracking on you).

Across all 21 playable profiles there are **789 distinct actions** containing **515 skill soft-lock requests** and **587 camera-focus requests** (for example, Munin and Hugin each have 40 actions with 24 soft-lock and 27 camera-focus requests). Notably, **three variants of Morgane's Skill** directly request a **forced hard lock**.

### Why Do Gap-Closers Brake Early?

**Close stop** measures the surface-to-surface gap between collision capsules (`centre distance − your radius − target radius`) and stops your dash the moment that gap drops below its threshold so models do not clip into each other. For instance, if centres are `120 cm` apart and both radii are `40 cm`, the surface gap is `40 cm` — below a `100 cm` close-stop threshold, causing an early halt. Across the roster there are **13 close stops**: 1 each on Munin and Hugin (`100 cm`), 8 on Gucia (`100 cm`), 1 on each of Firtho's two Executions, and 1 on Cynthia II's 4th Basic Attack in Hilbert's Hotel (`50 cm`).

### Single-Target vs. Multi-Target Camera Focus

Camera focus behaves very differently in single-target vs. multi-target fights, and mouse-and-keyboard differs noticeably from controller and touch:

#### Table 5.3 Camera focus settings for single-target vs. multi-target combat

| Encounter | Platform | Unlock timer threshold | Camera interruption cooldown | Low-priority focus |
| :---: | :---: | :---: | :---: | :---: |
| Single target | All platforms | 100s | 0s | Evaluated normally |
| Multiple targets | Mouse and keyboard | 0.4s | 2.5s | Ignored |
| Multiple targets | Controller & touch | 5s | 1s | Evaluated normally |

### Multi-Part Enemy Lock-On Rules

Multi-part bosses configure three separate flags on every attachment point: **active right now**, **soft-lock allowed**, and **hard-lock allowed**. Currently 4 multi-part enemies share 18 lock-on points:

- **Ashley's chariot (phase 1)** (8 points): 3 allow both soft and hard lock; the other 5 allow **soft lock only**.
- **Vita et Mors** (6 points): all allow both locks, but start disabled and unlock by phase.
- **Statue of the Nameless Saint (phase 2)** (2 points): main point allows both locks; the second starts disabled.
- **Tailbreak** (2 points): both start active and allow both locks.

If your attacks keep snapping towards a boss part that you can never manually lock onto, that point either allows soft lock only or has not unlocked in the current phase yet.

## 5.4 Aim Assist Across Platforms and Projectile Tracking

With an active hard lock, Aim Assist inherits the hard-locked point directly. In free aim, it screens engaged enemies and aimable targets inside the view frustum and pulls your aim using part weights, screen coordinates, and an automatic rotation speed curve. **The same character can have completely different Aim Assist speeds across platforms** — several characters sit at `0` automatic rotation on mouse and keyboard while jumping to `800` on controller and touch:

#### Table 5.4 Peak automatic aiming curve speeds for selected characters

| Character | Mouse and keyboard | Controller | Touch |
| :---: | :---: | :---: | :---: |
| Munin, Hugin, Argos, Cynthia II, Grimm | 0 | 800 | 800 |
| Alf | 20 | 20 | 100 |
| Feys | 20 | 800 | 800 |
| Tinsley | 30 | 30 | 30 |

Meanwhile, homing projectiles steer their trajectories independently, and AoE skills or summons that scatter landing points inside a ring pick random coordinates uniformly by area (up to 20 placement retries).

> **Deep Dive (Advanced)**
>
> - **Aim Assist interpolation and equal-area ring sampling**: Aim Assist scales time against a `0.016s` reference frame; repeating a fixed blend fraction $a$ for $n$ steps closes $1 - (1 - a)^n$ of the angle gap. A curve peak of `0` disables automatic rotation acceleration only — part selection and other aim checks still run. Equal-area ring sampling maps uniform $u \in [0, 1]$ to radius $r = \sqrt{r_{\min}^2 + u(r_{\max}^2 - r_{\min}^2)}$.

## 5.5 Sustained Pulls, Negative Impulses and Size Thresholds

Grouping skills rely on two distinct mechanics:

1. **Sustained pull fields**: Accelerate enemies inward every frame up to a speed cap; the moment a target leaves the outer radius, enters the hollow inner circle, or the field expires, **braking** brings its residual speed down to zero.
2. **Negative hit impulses**: Trigger on impact like reverse knockback, yanking enemies towards you based on impulse strength and target weight. For example, **Cordelia's** 4th Basic Attack hit, Dodge Counter, light charged attack, and max-Chainsaw-Speed charged attack each carry a `-10` negative impulse.

### Why Can You Not Pull Heavy Enemies? Check Size!

Default sustained pull fields enforce a strict size check: **target size rounded up must be strictly less than `3`** — so **classes 1 and 2 can be pulled, while classes 3 and 4 are completely immune**. Out of the 52 enemy profiles in [Table 8.3](/guides/mechanics/combat-guide/part-08/#en-sec-8-3), 49 pass this check and 3 (size 3 or 4) fail. Even if size passes, enemies currently in an Execution, downed, or carrying special immunities still resist pulls.

Table 5.5 lines up the main sustained pull fields side by side so you can compare their strength at a glance:

#### Table 5.5 Sustained pull field parameters across key skills

| Pull skill / field | Outer radius (cm) | Inner radius (cm) | Acceleration (cm/s²) | Speed cap (cm/s) | Braking (cm/s²) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Cynthia II's moon (Ultimate) | 1,200 | 200 | 2,000 | 2,000 | 50,000 |
| Hotel Enhanced Dark Star (large) | 975 | — | 50 | 50 | 200 |
| Hotel Weakened Dark Star (small) | 325 | — | 50 | 50 | 200 |
| Susan's Ultimate pull | 1,200 | 150 | 36,000 | 36,000 | 30,000 |
| Ashley, Quenched Basic Attack hits 3–4 | 400 / 600 | 200 | 10,000 | 10,000 | 100,000 |
| Ashley, Quenched Skill | 1,500 | 350 | 30,000 | 15,000 | 100,000 |
| Ashley, *All to Ashes* | 600 | 200 | 3,000 | 3,000 | 100,000 |
| Cynthia II, 4th Basic Attack | 500 | 20 | 1,000 | 1,000 | 10,000 |
| Captain Kaboom, 3rd charge level | 700 | 200 | 1,500 | 1,500 | 20,000 |

A few remaining roster notes:

- **Susan** also pulls on her focus attack (`500 cm`) and combo skill (`800 cm`).
- **Morgane's** 3rd Basic Attack hit and Parry Counter use a **box-shaped pull** (outer half-extents `800 × 1,000 × 200 cm`, inner box `10 × 10 × 10 cm`, acceleration and speed cap `18,000`, braking `100,000`).
- Enemies also have **repulsion fields** that push players outward.
- **Skink, Feys, and Tinsley** have no dedicated sustained pulls or negative impulses anywhere in their kits.

Notice the two Dark Star pull fields in Table 5.5: those are special **Hilbert's Hotel** templates whose `50` acceleration and speed cap crawl along (barely dragging an enemy ~2.3 m over 5 full seconds), worlds apart from Cynthia II's moon (which yanks a mob from 7.5 m into its 2 m core in under a second). Standard Gravitas Resonance Dark Star outside those Hotel templates ([§3.4](/guides/mechanics/combat-guide/part-03/#en-sec-3-4)) is purely a `320 cm` damage sphere with **no sustained pull**.

![Figure 5.3 Sustained pulls, negative impulses and size thresholds](/guides/combat-guide/en/fig5_3_traction_kinematics_gates.webp)

*Figure 5.3 Pull trajectories for Cynthia II's moon versus Hotel Dark Star, and enemy pass rates under the default size threshold.*

> **Deep Dive (Advanced)**
>
> - **Per-frame kinematics and impulse formulas**: On a collision-free single axis, $v_{\text{force}}' = \min(v + a\Delta t, v_{\max})$, $v_{\text{braking}}' = \max(v - b\Delta t, 0)$, and $d' = d - v'\Delta t$, with braking time budget $v/\max(|b|, 1)$. A size of exactly `2` passes, whereas `2.0001` rounds up to class `3` and fails. Negative hit impulse ($I < 0$, target weight $m$) pulls inward by $\max(g + k_1|I| - k_2 m, 0)$, with $(g, k_1, k_2) = (15, 1, 0.15)$ for light impulses and $(260, 2, 0.6)$ for heavy impulses.
> - **60 FPS collision-free trajectory checks**: From a stationary start, Cynthia II's moon pulls a target from `750 cm` into the `200 cm` inner ring in just **44 frames**, then brakes for **2 frames** to stop at **`189.444444 cm`**. Large Hotel Enhanced Dark Star takes **300 frames** (`5s`) to drag from `800 cm` to **`574.583333 cm`**, then brakes for **15 frames** after expiry to **`568.75 cm`**. At target weight `100`, light impulses `-200` and `-400` produce inward magnitudes **`200`** and **`400`**, while heavy impulse `-1` produces **`202`**.

## 5.6 Cynthia II and Lovely Sugar

Inside Hilbert's Hotel, the Privilege Card *Lovely Sugar* swaps Cynthia II's Ultimate to an upgraded Hotel variant: whereas her normal Ultimate summons one moon field (lasting `5s` at Psyche ranks 0–1, or `8s` from rank 2 onwards), the upgraded Ultimate **summons two identical moon fields on the exact same frame** (keeping the same `5s / 8s` duration).

> **Pitfall Note**: *Lovely Sugar*'s tooltip says it *"increases its AoE and pulling force by 100%"*, yet each individual moon keeps the **exact same `1,200 cm` outer radius, `200 cm` inner radius, acceleration, speed cap, and braking** from Table 5.5. Instead, it drops two overlapping moon fields on the same frame and adds their velocity vectors whenever both cover the same enemy — so actual grouping distance depends on relative field angle and overlap duration rather than a flat `2×` radius or `2×` acceleration.

> **Deep Dive (Advanced)**
>
> - **Card acquisition note**: *Lovely Sugar* does not appear in standard Hotel Privilege Card shops; how to obtain it outside standard shops is not yet confirmed.
