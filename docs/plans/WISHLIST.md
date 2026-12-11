# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Goals
- Driver position `auto` (top / centre chosen by the solver). Needs something to decide by (a
  tweeter-height constraint fixes the height either way).
- A view of the designs that fit, now the depth map is gone (removed 2026-12-11), once the
  dimensions are mostly constrained: e.g. vent behaviour (air velocity, f₁, length) as a
  function of vent size.

## Material and vent tubes
- Rename the Panels section to **Material** and move the vent wall thickness there. Split it into a round-vent value
  (default: a typical PVC pipe wall) and a rectangular-vent value (default: the panel thickness).
- Round vent Ø from a set of sizes: typical plumbing (and other) tube sizes by default, editable in a small folded
  text box.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
- Square and rectangular flanges and bodies (tweeter faceplates, AMTs). Imported as round with the longer
  side for now (docs/DRIVER_FILE_INSTRUCTIONS.md 4.7).
- More cylinder (tweeter) displacement data: the fill factor rests on two Scan-Speak tweeters
  (docs/DISPLACEMENT_CALIBRATION.md).

## Volume
- Net volume as a range (bound) or a target (goal).

## Vent
- A Ø input for the vent size (the total area stays the stored value).
- Vent requirements, after the proof of concept (docs/VENT_REQUIREMENTS.md): flared vents (higher
  velocity limit), higher pipe resonances and box modes.
- Good practice for choosing Min vent resonance: work out (outside the app) how far above the woofer's
  low-pass f₁ should sit, given filter order and the attenuation wanted, then explain it in the field's
  tooltip and/or the README.
- Speed up two-vent placement (front pair search): count 2 or auto takes about 2.5 s on the example,
  one vent about 0.35 s.

## To Do:
- Check all diagrams, update if needed.