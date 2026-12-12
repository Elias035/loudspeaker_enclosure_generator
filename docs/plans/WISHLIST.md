# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Material and vent tubes
- Edit the standard pipe table (Snap Ø, src/core/pipes.ts) in a small folded text box: other pipe series, other
  countries' sizes.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
- Square and rectangular flanges and bodies (tweeter faceplates, AMTs). Imported as round with the longer
  side for now (docs/DRIVER_FILE_INSTRUCTIONS.md 4.7).

## Vent
- Vent requirements, after the proof of concept (docs/VENT_REQUIREMENTS.md): flared vents (higher
  velocity limit), higher pipe resonances and box modes.
- Good practice for the vent resonance hint: work out (outside the app) how far above the woofer's
  low-pass f₁ should sit, given filter order and the attenuation wanted, then colour the f₁ hint by it
  (needs the woofer's low-pass) and explain it in the tooltip and/or the README.
- Vent air velocity only within the used bandwidth: VituixCAD's VmaxR is the peak over all frequencies, and
  many designs reach it below the intended range (below f3, where a high-pass would cut it), so the vent gets
  sized for frequencies that are never played. E.g. read velocity at/above a lowest
  used frequency (the design's high-pass, or f3/f6), or let the user enter the velocity at that frequency.
  Test files: dev-files/VituixCAD/vxe_info_text (RSS265HF-4: 40.7 m/s at 21.5 Hz, f3 25.9 Hz).
- Speed up two-vent placement (front pair search): count 2 or auto takes about 2.5 s on the example,
  one vent about 0.35 s.

## To Do:
- Check all diagrams, update if needed.