# Plan: vent back rule, jet hint and rounded vent ends

Status: implemented on branch `vent-rules` (2026-12-14). Folded vents are not part of this plan (see the wishlist).

Background and sources: [VENT_RESEARCH.md](../VENT_RESEARCH.md) (literature) and the research doc's sections
*Computed checks* and *Method and verification*. They are not needed to implement this plan; every number needed is
here.

## 0. Principle

The app builds what VituixCAD's .vxe describes. Where the built vent differs from VituixCAD's straight, sharp-ended
tube, the app changes the **physical length** so that the .vxe's effective length L_eff = L + k·D₁ is kept. Fb and f₁
then stay as VituixCAD predicts, and *Equivalents in VituixCAD* keeps showing the straight-tube length to enter there.

Effects below about 3 % in Fb are not modelled. Typical build tolerances are already larger:

| Source | Effect on Fb |
|---|---|
| Net volume ±5 % (driver displacement, bracing, lining) | ±2.5 % |
| Room temperature ±10 °C (c is fixed at 343 m/s) | ±1.7 % |
| Vent cut ±2 mm on 156 mm | ±0.5 % |

Rule of thumb for any length change ΔL: ΔFb/Fb ≈ −ΔL / (2·L_eff).

## 1. Vent back (min): 1 × D_eq, hard limit

**Decision.** The free space in front of a tube's inner end must be at least **1 × D_eq**. D_eq is the Ø of a round
vent with the same area (`equalAreaDia`). This replaces 1.5 × D_h.

**Changes**
- `rules.ts`, `ventBackMin`: default `1`, unit `× D_eq`. New `why`:
  > Hard minimum free space in front of a tube's inner end, to a panel or a driver, in vent Ø (a rectangular vent: the
  > Ø of a round vent with the same area). Measured steady-flow data show no added inlet loss from a plate 1 Ø or more
  > away (Idelchik), and the tuning shift there is under 1.5 %. Closer, losses rise quickly: +0.25 × the dynamic
  > pressure at ½ Ø.
- `vent.ts`, `ventEndGap`: `rule(p, 'ventBackMin') * equalAreaDia(section)`.
- Measurement is unchanged: `endClearance`, from the tube's inner end to the first panel or driver body in front of
  its footprint. With a rounded or flared inner end (section 4), it is measured from the lip, the end of the tube.

**Evidence** (for the docs and tooltips):

| Gap ÷ D | Added inlet loss σ₁ (Idelchik, Diagram 3-8, steady flow, gap ÷ D_h) | Fb shift, round tube facing a large panel (computed) |
|---|---|---|
| 0.2 | 1.60 | −2 to −8 % |
| 0.3 | 0.65 | |
| 0.4 | 0.37 | |
| 0.5 | 0.25 | −0.8 to −3.4 % (long to stubby vent) |
| 0.6 | 0.15 | |
| 0.7 | 0.07 | |
| 0.8 | 0.04 | |
| 1.0 | 0 | −0.4 to −1.5 % |

- Steady flow is the worst case for a vent (large excursion), so the loss column is conservative.
- D_eq ≥ D_h, so flat vents get a margin.
- A driver is a smaller obstacle than a panel, so treating it like a panel is conservative.
- The mean air speed through the gap ÷ the vent speed is D_h / (4·gap): 1/4 at 1 D for any section.

**Storage.** Changing a rule's unit, removing `ventBackIdeal` (section 2) and adding the vent-end fields (section 4)
change the project format: bump `version` in `storage.ts`.

## 2. Drop Vent back (ideal)

**Decision.** Remove the rule. All positions that pass the hard minimum count as equal on free space, and the most
central position wins (nearest the panel centre). The order of size, count, shape, location and arrangement is
unchanged.

**Changes**
- `rules.ts`: remove `ventBackIdeal` from `RuleId` and `RULES`.
- `vent.ts`: remove `endScore`. In `placeVent` (rear vents) the key becomes `co` alone. In `groupBests` it becomes
  `[...head, co]`.
- Update the comments that say "most free space at the tube end (up to the ideal)".
- Rules card: the row disappears.

## 3. Jet hint at the inner end (information only)

**Decision.** Show at what input level the air leaving the vent's inner end forms a jet, and when that jet reaches the
surface in front of it. The hint never rejects a vent and never changes the solver's choice. It is marked as an
unverified estimate.

**Stroke.** The air in the vent oscillates with a displacement amplitude ξ = v / (2πf), where v is the peak velocity
(the app's velocity scale). The slug pushed out per half-cycle travels the stroke

  **L₀(f) = 2ξ = v(f) / (π·f)**

- **With the vent model:** L₀_max = max over the model's points of v(f)·w(f) / (π·f).
  - w(f) is the same in-band weighting as the counted velocity (`countedVelocity`): 1 at and above f3,
    (f/f3)^(slope/6.02) below it, and w = 1 with *Vent velocity in band* off.
  - Scale to the current input like the velocity: × `inputV / model.inputV`.
  - Add a function beside `countedVelocity`, for example `countedStroke(r, cornerHz, slopeDbOct)`, returning
    `{ stroke, hz }`.
- **With a typed VmaxR:** the frequency isn't stored, so use L₀ ≈ VmaxR / (π·Fb) if Fb is known (a linked file);
  otherwise no hint.
- **Other vent sizes on the tuning curve:** L₀ scales like the velocity, L₀(S) = L₀_ref · S_ref / S.

**Thresholds.** These come from the jet formation criterion of Holman et al. (AIAA J. 43(10), 2005), L₀ / (π·d) > K,
where d is the Ø, or the width of a slot.
- **Jet forms:**
  - Round vents, and rectangular vents with aspect < 3: L₀ > 0.50 · d, with d = Ø (round) or D_h (rectangular).
    This is K = 0.16.
  - Rectangular vents with aspect ≥ 3, and slots: L₀ > π · w, with w = the short side. This is K = 1; an earlier
    paper by the same group gives K ≈ 2, so this marks the onset.
- **Jet reaches the surface:** L₀ > endClearance, the free space in front of the inner end (panel or driver).

**As input levels.** The model is linear, so each threshold becomes a voltage: V = Eg × threshold / L₀_max, with Eg
the current input voltage. Wording, for example:
- `Jet at inner end (estimate): forms above 9.8 V, reaches the back panel above 15 V`
- If a threshold is below the current input: `forms at the set input` / `reaches the back panel at the set input`.
- Name the surface: *back panel*, *front panel* or *driver*.

**Where.** With the vent details for the selected design (it needs that placement's `endClearance`). Tooltip:
> Estimate from synthetic-jet research, not verified on loudspeaker vents. The jet's energy is lost anyway (exit
> loss); what a jet hitting a panel adds in noise or compression is not known.

**Example.** A Ø90 vent at 17 m/s and 30 Hz has L₀ = 180 mm. A jet forms (L₀ > 45 mm), and it reaches a panel 1.5 D
(135 mm) away.

## 4. Rounded and flared vent ends: length compensation

**Decision.** The user can round either end of the vent. The app makes the vent longer so that Fb matches the .vxe.
The air-velocity limits are unchanged: rounded ends get no credit there (use-dependent, and there is little data for
vent-sized pipes).

**Inputs** (VentSpec, mm, 0 = sharp; in the Vent section with the vent's other build settings):
- `endRadiusOuter`, label `Outer end radius`. A quarter-round on the edge of the vent opening at the face of the panel
  the vent is mounted in, as a router roundover or a flared port flange. The panel acts as a flange.
- `endRadiusInner`, label `Inner end radius`. A quarter-round flare at the tube's inner end, turning outward, as a
  flared port end or a rounded tube end.
- Slots: not offered (disabled, tooltip `Not supported for slots`). Only the shelf edge could be rounded, and there is
  no data for that geometry.

**Compensation.** For each rounded end, the change in effective length against a sharp end at the same overall length
(to the panel face, or to the inner lip) is

  **ΔL = f · a · T(r / a)**  (negative: the rounded end counts for less)

- a = D/2 (round) or D_h/2 (rectangular); r = the end radius.
- f = 1 (round); rectangular f = 1 + 0.75 · (1 − short/long), from 1 for a square to 1.75 for a flat vent.
- T is from the tables below: *flanged* for the outer end, *free* for the inner end. Interpolate linearly; between 0
  and the first point use T(0) = 0. Beyond the last point, extend the last segment linearly and show `rounded end
  beyond the computed range: approximate`.

T_flanged (outer end, rounded hole edge in a panel):

| r/a | 0 | 0.1 | 0.2 | 0.3 | 0.5 | 0.75 | 1.0 | 1.5 | 2.0 |
|---|---|---|---|---|---|---|---|---|---|
| T | 0 | −0.0201 | −0.0526 | −0.0897 | −0.1757 | −0.2992 | −0.4336 | −0.7276 | −1.0461 |

T_free (inner end, flare on a thin-walled tube, wall 0.05a):

| r/a | 0 | 0.25 | 0.5 | 1.0 | 2.0 | 4.0 |
|---|---|---|---|---|---|---|
| T | 0 | −0.0367 | −0.1135 | −0.3384 | −0.9190 | −2.2998 |

**Physical length to build** (per vent, for each count):

  **L_build = L_curve − ΔL_outer − ΔL_inner**

- L_curve is the length on the tuning curve, as now (`lengthOnCurve`). The inside length becomes L_build − panel
  thickness, and the displacement and fit use it.
- *Equivalents in VituixCAD*: unchanged (L_curve, the straight sharp tube).
- f₁: unchanged (L_eff is kept).
- Velocity and the velocity limits: unchanged. The throat area is the same.

**Fit.**
- **Outer end:** the opening at the panel face grows to Ø D + 2r (round), or (w + 2r) × (h + 2r) (rectangular). Use
  it wherever the vent's outline on the mounting panel matters (flange gap to drivers, panel edges). It can be larger
  than the tube's outer footprint.
- **Inner end:** the lip's outer size is D + 2r + 2·wall (round), or the rectangle grown by r + wall on each side. Use
  it for the clearance checks at the inner end (panels, drivers).
- The flare's material and the wood removed by a roundover change the volume by well under 0.1 L: ignore them.
- Vent back (min) is measured from the lip (section 1).

**Output.** Design card, Vent table: the Length shows L_build, with a note `+x mm for rounded ends` when it differs
from L_curve.

**Accuracy.**
- Round vents: computed by potential flow (low-frequency, linear), numerical error about ±0.005a.
- Validation: a free bellmouth of r = 4a gives an effective length of 2.33a from the end of its straight part;
  Selamet et al. measured 2.32a.
- Inner end on a thick-walled tube with a rounded edge (not a thin flare): it lies between T_free and T_flanged; using
  T_free is within about 1–2 mm for r = 12.7 mm on Ø90.
- Rectangular vents: f is an interpolation between the computed round case and a computed 2D slot (×1.75 at the same
  r/(D_h/2)). Not verified for finite rectangles.

**Test values.**

| Case | a (mm) | r outer / inner (mm) | Add to length |
|---|---|---|---|
| Square 80 × 80 (the example's vent), f = 1 | 40 (D_h/2) | 12.7 / 0 | +3.89 mm |
| Same | 40 | 12.7 / 12.7 | +6.19 mm |
| Same | 40 | 40 / 40 | +30.88 mm |
| Round Ø90.27 | 45.135 | 12.7 / 0 | +3.74 mm |
| Round Ø90.27 | 45.135 | 0 / 45.135 | +15.27 mm |
| Round Ø60, beyond the flanged table (r/a = 2.33) | 30 | 70 / 0 | +37.75 mm (with the approximate note) |
| Rectangle 2:1, D_h/2 = 20, f = 1.375 | 20 | 0 / 20 | +9.31 mm |

For the example (.vxe: 64 cm² × 120 mm, L_eff = 186 mm), leaving these uncompensated would raise Fb by:
- 12.7 mm roundover outside only: 1.1 %
- 12.7 mm at both ends: 1.7 %
- 40 mm at both ends: 9.5 %

## 5. Velocity limits

No change. Text in VENT_REQUIREMENTS §2 (*Why it matters*, last bullet) becomes:
> Flared or rounded ends tolerate a higher velocity than sharp ends, but how much depends on the use and the data for
> vent-sized pipes is thin, so the limits don't credit them. Rounded ends only change the length to build (section on
> rounded ends).

## 6. Decided not to model (for reference)

Each of these is below the 3 % threshold for the vents the app builds, or out of scope:

| Effect | Size | Why not |
|---|---|---|
| Panel in front of a protruding tube end, at ≥ 1 D | ≤ 1.5 % | below tolerances |
| Slim box around the inner end, plus the box air's own mass | +1 to +3 % slim; −1.6 % for 300 × 300 × 1000 mm, vent at one end | below tolerances except extreme towers |
| Single side panel beside a round tube | ≤ 1.3 % (estimate) | below tolerances |
| Exact end corrections per end type (0.8216a flanged, thick walls) | < 1 % | would break the match with VituixCAD's k |
| Rectangular opening shape (free end ×0.88 at 4:1) | ≈ 0.7 % | below tolerances |
| Slot vents (2D channel end correction) | not computed | slots keep their existing *inaccurate* warning |

## 7. Docs to update

VENT_REQUIREMENTS.md:
- §5 *Fit is the only hard limit*: replace "the most free space at its end, counted up to Vent back (ideal) …, then the
  one nearest the panel centre" with "the one nearest the panel centre". Add Vent back (min) = 1 × D_eq.
- §6: replace "A tube's end near a panel lowers Fb a little. Vent back (min) in Rules limits this, but the effect isn't
  modelled." with: "A tube's end 1 Ø (equal-area) or more from a panel or driver shifts Fb by under 1.5 % and adds no
  measurable loss; Vent back (min) enforces it."
- New short section on rounded ends (section 4 here, in brief) and the jet hint (section 3).

## 8. Wishlist

Added to [WISHLIST.md](WISHLIST.md):
- Allow a driver to partly invade the vent back hard minimum.
- Folded vents, with notes from this work.
- Verify the jet hint by measurement.
- Slot vents: end correction and rounded ends.
- Long boxes with the vent at one end.
- Thick-walled rounded inner ends and rounded rectangular vents.
