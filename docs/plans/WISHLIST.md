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
- Folded vents: the app folds a vent once, as a U (VENT_REQUIREMENTS §8). Still to do:
  - an L-fold (one 90° corner, the vent turning along a panel) and two or more folds, for boxes too shallow for a U;
  - legs side by side (horizontal) as an alternative, and a choice between up and down;
  - the flange and driver checks on leg 2's opening and leg 1 separately, not the whole U footprint;
  - flares drawn on a fold's side section (the length includes them already);
  - "Vent doesn't fit" naming what the folded vent needs, not only the straight one;
  - a gap wider than Turn gap (min) when there is room (lower loss).

  Not covered by the rules ([FOLDED_VENT_PLAN.md](FOLDED_VENT_PLAN.md)): legs of different widths, rounded divider
  tips (computed values are in the calculations file), radiused rectangular bends, angles other than 90°/180°
  (rectangular) and 45°/90° (round).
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

## Search
- Run the search in the background (a web worker), so the page always opens and stays responsive. Now it runs before
  the first render and on every change: a heavy project or a very small Search step freezes the page. One project took
  40 s and the app didn't open (since sped up; `src/core/searchSpeed.test.ts` guards it).

## Examples
Instead of a single example file make the 'reset to example' open a set of options, each showcasing various features. At least folded vents and slots should be included. Still keep the current 2 x RS270 as the default example.
