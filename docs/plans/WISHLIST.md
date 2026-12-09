# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Goals
- Driver position `auto` (top / centre chosen by the solver). Needs a tweeter-height goal to have
  anything to decide by.
- Revisit the built-in goal values: driver back clearance → 100 mm, vent side clearance → *v*,
  vent back clearance → 3 *v* (*v* = round vent Ø, or the rectangular vent's shorter inner side).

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
- A goal for the largest feasible vent at the same tuning: the solver would vary area and length together.
  Conflicts with "link .vxe" (the file fixes both); VituixCAD's tuning model is described in
  src/core/vxeFile.ts.
- Vent back clearance: replace the rule of thumb with a physics-based relation.

## To Do:
- Check all diagrams, update if needed.