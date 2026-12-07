# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Goals
- Tweeter height from the floor.
- Ratio of the tweeter's distances to the top and side edges of the baffle.
- Driver position `auto` (top / centre chosen by the solver). Needs a tweeter-height goal to have
  anything to decide by.
- Revisit the built-in goal values: driver back clearance → 100 mm, vent side clearance → *v*,
  vent back clearance → 3 *v* (*v* = round vent Ø, or the rectangular vent's shorter inner side).

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
- Driver displacement calculation from geometry needs to be revisited or verified.

## Volume
- Net volume as a range (bound) or a target (goal).

## Vent
- A Ø input for the vent size (the total area stays the stored value).
- Link the total vent area and length so the acoustic inductance (the tuning) stays constant, with a
  goal for the largest feasible vent.
- Vent back clearance: replace the rule of thumb with a physics-based relation.
