# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Material and vent tubes
- Edit the standard pipe table (Snap Ø, src/core/pipes.ts) in a small folded text box: other pipe series, other
  countries' sizes.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
- Square and rectangular flanges and bodies (tweeter faceplates, AMTs). Imported as round with the longer
  side for now (docs/DRIVER_FILE_INSTRUCTIONS.md 4.7).
- More cylinder (tweeter) displacement data: the fill factor rests on two Scan-Speak tweeters
  (docs/DISPLACEMENT_CALIBRATION.md).


## Vent
- A Ø input for the vent size (the total area stays the stored value).
- Vent requirements, after the proof of concept (docs/VENT_REQUIREMENTS.md): flared vents (higher
  velocity limit), higher pipe resonances and box modes.
- Good practice for the vent resonance hint: work out (outside the app) how far above the woofer's
  low-pass f₁ should sit, given filter order and the attenuation wanted, then colour the f₁ hint by it
  (needs the woofer's low-pass) and explain it in the tooltip and/or the README.
- Speed up two-vent placement (front pair search): count 2 or auto takes about 2.5 s on the example,
  one vent about 0.35 s.

## To Do:
- Check all diagrams, update if needed.