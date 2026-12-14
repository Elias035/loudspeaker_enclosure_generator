# Wishlist

Ideas we want later. Not planned or scheduled; kept here so they stay out of the way.

## Drivers and baffle
- Horizontal driver offset. Keep the layout maths general enough to add it.
  - Work in progress
## Vents
Background for all of these: [VENT_RULES_PLAN.md](VENT_RULES_PLAN.md) and [../VENT_RESEARCH.md](../VENT_RESEARCH.md).

- Allow a driver to partly invade the vent back hard minimum. A driver is a smaller obstacle than a panel, so treating
  it like one (1 × D_eq) is conservative; a partial overlap of the vent's footprint, or a driver narrower than the vent,
  could be allowed closer.
- Folded vents (coming up). VituixCAD only models a straight tube, so build the folded vent to the .vxe's effective
  length: centreline length + Σ bend corrections. Computed for round tubes, centreline radius r, 90°:
  mitre −0.38 D (measured 0.36–0.39 D); r/D 0.5: −0.14 D; 0.75: −0.08 D; 1.0: −0.05 D; ≥ 1.5: ≈ 0.
  Still to compute (2D, quick): rectangular channels with a sharp 90° corner, and a 180° turn around a divider
  (against turn gap and divider thickness). Bends add flow losses (steady-flow ζ: mitre ≈ 1.1–1.3, r/D 1: 0.22, against
  about 1.5 for the two ends of a sharp vent); the app only mentions that, with no number.
- Verify the jet hint (inner-end jet reaching a panel) by measurement. If it is confirmed, it could also prefer
  positions with more free space than the hard minimum.
- Slot vents: an end correction for the 2D channel the slot opens into, and support for rounded ends.
- Long boxes with the vent at one end: the box air's own mass lowers Fb by about 2 % at 10 D long and 8 % at 20 D long
  (3 D wide). Maybe a warning, together with box standing waves.
- Rounded ends: a computed table for a rounded edge on a thick-walled tube (now the thin-flare table), and computed
  values for finite rectangles (now an interpolation between round and 2D).
