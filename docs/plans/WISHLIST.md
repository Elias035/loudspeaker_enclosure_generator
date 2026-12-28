# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Drivers and baffle
- Horizontal driver offset: an input for it. The layout maths already takes one (`offsetX` in
  [layout.ts](../../src/core/layout.ts), always 0 in the app).

## Vents
Background for all of these: [../VENT_REQUIREMENTS.md](../VENT_REQUIREMENTS.md) and [../VENT_RESEARCH.md](../VENT_RESEARCH.md).

- Allow a driver to partly invade the vent back hard minimum. A driver is a smaller obstacle than a panel, so treating
  it like one (1 × D_eq) is conservative; a partial overlap of the vent's footprint, or a driver narrower than the vent,
  could be allowed closer.
- Folded vents: the app bends a vent by 90° or into a U-turn (VENT_REQUIREMENTS §8). Still to do:
  - 45° bends (the tuning rules cover round 45° elbows already), and more bends than a U-turn, for very shallow boxes;
  - two 45° drain bends in place of a 90° one: a wider turn with less loss than a short bend, where a long one doesn't fit;
  - drain bends as the 87° they are, not 90° (leg 2 leans about 5 mm per 100 mm; the Design card says so);
  - choosing which way leg 2 goes (up, down, left, right); now the solver decides;
  - a single vent's 90° bend turning away from the middle of the box, where a driver blocks the way to the middle: very
    rare (1 of about 12,000 random boxes with a rear vent, none with a front vent);
  - a rear slot whose leg 2 stops behind the drivers instead of running up the baffle (its volume then depends on the box);
  - flares drawn on a fold's side section (the length includes them already);
  - a turn gap wider than Turn gap (min) by itself when there is room (lower loss); now U-turns are built with exactly that
    gap, so only raising the rule widens it.

  Not covered by the tuning rules ([ventFold.ts](../../src/core/ventFold.ts)): legs of different widths, rounded divider
  tips (computed values are in the calculations file), radiused rectangular bends, angles other than 90°/180°
  (rectangular) and 45°/90° (round).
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
  40 s and the app didn't open (since sped up to about 3 s; `src/core/searchSpeed.test.ts` guards it). Folded vents made
  searches with no fixed dimension slower again: more boxes have a vent that fits, and each tries more vents.

## Examples
Instead of a single example file make the 'reset to example' open a set of options, each showcasing various features. At least folded vents and slots should be included. Still keep the current 2 x RS270 as the default example.
