Hello, Detectives! This guide starts with character stats and equipment growth. It follows a hit through damage, healing and shield calculations, then looks at how elemental Resonance and actions shape attack and defence. Later sections cover targeting, pulls, team resources and Hilbert's Hotel. To check a build or rotation, look up the mechanic first, then work through the case studies at the end of the relevant part.

## Reading conventions and scope

This guide uses the English names in the game. **[Precision & Edge-Case Details]** covers hidden decimals, rounding and conditions. **[Implementation vs. In-Game Text]** highlights differences between descriptions and calculations and flags the limits of the available evidence.

We count **21 playable profiles representing 20 distinct characters**. The two protagonist profiles, Munin and Hugin, share base stats, growth and Methods. Tables may combine their profiles when their base stats and innate combat constants match.

The character attribute screen shows whole points and percentages to two decimal places. We drop trailing zeros from percentages in prose and may write 15% as 0.15 in formulas. Base stat tables and examples retain the decimals needed to reproduce the results. Where enemy starting stats are unconfirmed, we state the assumed inputs separately.

## Three principles for checking a build

1. For any percentage bonus, identify whether it affects a base stat, an attack multiplier or an independent multiplier. Flat Final DMG can enter after shield absorption. Flat ATK enters the character's stats first.
2. DoT and ordinary summons can retain earlier attacker stats. Successfully adding a stack can refresh a periodic effect's snapshot. The target's RES is still read when the hit lands.
3. Damage, Stun buildup and resource triggers have separate checks. When tracing a hit, identify the calculation path, active states and timing of each stat read separately.
