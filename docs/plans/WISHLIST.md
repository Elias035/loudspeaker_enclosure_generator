# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
  - Work in progress
## Vents
Background for all of these: [../VENT_REQUIREMENTS.md](../VENT_REQUIREMENTS.md) and [../VENT_RESEARCH.md](../VENT_RESEARCH.md).

- Allow a driver to partly invade the vent back hard minimum. A driver is a smaller obstacle than a panel, so treating
  it like one (1 × D_eq) is conservative; a partial overlap of the vent's footprint, or a driver narrower than the vent,
  could be allowed closer.
- Folded vents: the tuning rules of [FOLDED_VENT_PLAN.md](FOLDED_VENT_PLAN.md) are in `src/core/ventFold.ts`
  (derivation: [../FOLDED_VENT_CALCULATIONS.md](../FOLDED_VENT_CALCULATIONS.md)), but the app doesn't build folded
  vents yet. Next: a software plan for the layout in the box, which folds the solver tries, the inputs, the drawing
  and the displacement, with Turn gap (min) and the plan's length and loss notes. Not covered by the rules: legs of
  different widths, rounded divider tips (computed values are in the calculations file), radiused rectangular bends,
  angles other than 90°/180° (rectangular) and 45°/90° (round).
- A bend radius per standard pipe, for moulded drain-pipe bends (now treated as mitres: within 4.4 mm on Ø110 if their
  radius is at most 0.75 D).
- Verify a folded vent's Fb by measurement (impedance dip).
- Verify the jet hint (inner-end jet reaching a panel) by measurement. If it is confirmed, it could also prefer
  positions with more free space than the hard minimum.
- Slot vents: an end correction for the 2D channel the slot opens into, and support for rounded ends.
- Long boxes with the vent at one end: the box air's own mass lowers Fb by about 2 % at 10 D long and 8 % at 20 D long
  (3 D wide). Maybe a warning, together with box standing waves.
- Rounded ends: a computed table for a rounded edge on a thick-walled tube (now the thin-flare table), and computed
  values for finite rectangles (now an interpolation between round and 2D).
