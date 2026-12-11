# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Material and vent tubes
- Edit the standard pipe table (Snap Ø, src/core/pipes.ts) in a small folded text box: other pipe series, other
  countries' sizes.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
- Square and rectangular flanges and bodies (tweeter faceplates, AMTs). Imported as round with the longer
  side for now (docs/DRIVER_FILE_INSTRUCTIONS.md 4.7).
- Add a clarification to the driver file instructions:  
Cone should only be used for conical drivers, (woofers) with an open back, because the displacement calculation is taylored for those.
Cylinder on the other hand should be used for tweeters, with a sealed back, as that means they have no open space in the structure. Thus their density can be treated as approximately 100 % in the displacement of the structure. Change this in the displacment calculations.


## Vent
- Vent requirements, after the proof of concept (docs/VENT_REQUIREMENTS.md): flared vents (higher
  velocity limit), higher pipe resonances and box modes.
- Good practice for the vent resonance hint: work out (outside the app) how far above the woofer's
  low-pass f₁ should sit, given filter order and the attenuation wanted, then colour the f₁ hint by it
  (needs the woofer's low-pass) and explain it in the tooltip and/or the README.
- Speed up two-vent placement (front pair search): count 2 or auto takes about 2.5 s on the example,
  one vent about 0.35 s.

## To Do:
- Check all diagrams, update if needed.