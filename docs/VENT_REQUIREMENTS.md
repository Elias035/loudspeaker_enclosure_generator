# Vent requirements: air velocity, resonance and fit

What the app shows and checks for a bass reflex vent, how each quantity is defined, where its value comes from and
how the vent size range is set. The code is in [src/core/ventTuning.ts](../src/core/ventTuning.ts). Status: proof of concept
(2026-12-09).

## 1. The design process this follows

In VituixCAD's Enclosure tool:

1. Choose the driver model and the number of drivers.
2. Propose a volume and a vent tuning (Fb).
3. Set the input level to the intended maximum.
4. Choose a vent size: larger is slower (less noise and compression) but longer, with a lower first pipe
   resonance, and harder to fit.

The enclosure generator keeps Fb and offers every vent size on the same tuning curve between two air velocities
(Rules): **Vent air velocity (max)**, 40 m/s, and **(ideal)**, 17.2 m/s. Fit is the only hard requirement:

| # | Quantity | In the app |
|---|---|---|
| 1 | Air velocity | a hint next to the Vent size slider: the value and how high it is (low, medium, medium-high, high, extreme) |
| 2 | Vent resonance | a hint next to the Vent size slider: f₁; keep it well above the woofer's low-pass |
| 3 | Fit | required: the vent fits in the box with the drivers (placement, clearances, depth; see the Rules card) |

If no vent can fit, the Constraints card says why.

## 2. Vent air velocity

**Definition.** The peak speed of the air in the vent's cross-section at the maximum input level, taken at the
frequency where it is highest. That frequency is near and just below Fb, where the vent does most of the work. With
two vents, each carries half the air through half the area, so the velocity is the same in both.

**Source.** Two ways, the first preferred:
1. **The app's vent model.** With a linked bass reflex .vxe and VituixCAD's driver database
   (`C:\Users\Public\Documents\VituixCAD\Enclosure\VituixCAD_Drivers.txt`, chosen once under *Vent*),
   the app computes the vent's air velocity over frequency itself (src/core/ventModel.ts). VmaxR then shows the
   computed peak (read-only), and *Vent → details* gives the peak, the in-band (counted) velocity (below) and f3.
2. **VmaxR typed in.** Otherwise, read VituixCAD's info panel, STATISTICS → `VmaxR` (m/s, with the frequency), with the
   input set to the intended maximum (step 3), and enter it as **VmaxR (VituixCAD)**. It is the value for the vent as
   set (the linked file's vent, or the area, length and count entered by hand).

VmaxR is a **peak** value: √2 × the RMS velocity at the input voltage Eg (the model reproduces it only that way). The
limits below are on the same scale.

**The model** is the standard lumped circuit (acoustic impedance analogy) with the elements VituixCAD lists in its
info panel. Source pressure p = Eg·Bl / (Re·Sd) behind the driver's Rae = Bl² / (Re·Sd²), Ras = Rms / Sd²,
Mas = (Mms + Mme) / Sd² and Cas = Cms·Sd², in series with the box: (Rab + Cab) ∥ Ral ∥ (Rap + Map).
- Map = ρ·(L + k·D₁) / S with ρ = 1.19 kg/m³ (fits VituixCAD's Map).
- Cab = 1 / (ωb²·Map) from the file's Fb: this skips VituixCAD's effective-volume scaling with Qa (its info panel
  shows a larger Vb than the net volume entered).
- Rab = 1 / (Qa·ωb·Cab), Ral = Ql / (ωb·Cab), Rap = ωb·Map / Qp.
- Several drivers become one equivalent driver for the wiring (series, parallel, 2×2, 3×3); Rs adds to Re.
- f3 is −3 dB from the maximum of the response (ω × the net volume flow out of the box).

Against VituixCAD's info texts (12 sample files, src/core/ventModel.test.ts): VmaxR within 1 %, its frequency within
2 %, f3 within 3 %. Not modelled, so the app falls back to a typed VmaxR and says why: isobaric loading, filters
(high-pass, low-pass, shelves, PEQ, Linkwitz transform) and passive parts (Cs, Ls, Cp, Lp, Rp).

**Velocity in band** (Rules: *Vent velocity in band*, on by default; *Vent velocity slope below f3*, 12 dB/oct). Many
designs reach their highest velocity well below f3, near Fb (RSS265HF-4: 40.7 m/s at 21.5 Hz, f3 25.9 Hz), where the
output is already falling and little is played. With the rule on, velocity at f < f3 is weighted by
(f / f3)^(slope / 6.02) (full weight at and above f3), and the vent is sized for the highest weighted value, the
*counted* velocity. 12 dB/oct is a 2nd-order subsonic filter at f3, the usual protection for a vented box. Off, or at
0 dB/oct: the plain peak, as VituixCAD. A typed VmaxR is always the peak: it has no curve to weight.

**Why it matters.**
- *Noise:* above roughly 5 % of the speed of sound (≈ 17 m/s), the flow at the vent ends turns turbulent and
  "chuffs". This is audible on music with bass at Fb.
- *Compression:* flow losses rise with velocity squared, so at high levels the vent delivers less than the linear
  model predicts and the response near Fb sags. It also detunes slightly.
- Flared or rounded ends tolerate a higher velocity than sharp ends, but how much depends on the use and the data for
  vent-sized pipes is thin, so the limits don't credit them. Rounded ends only change the length to build (section 6).

**Hint.** Under the Vent size control (Free parameters) the velocity shows with how high it is, after this guide:

| Level | Air velocity | Suits |
|---|---|---|
| low | up to 20 m/s (≈ 6 % of c) | hi-fi, quality first |
| medium | 20–25 m/s | general use |
| medium-high (olive yellow) | 25–30 m/s | general use |
| high (amber) | 30–40 m/s (≈ 9–12 % of c) | PA / SPL first |
| extreme (red) | above 40 m/s | nothing |

**Range.** Below **Vent air velocity (ideal)** (Rules; default 17.2 m/s, VituixCAD's turbulence warning
threshold, 5 % of c) a vent is practically free of noise and compression, so a larger vent gains nothing: it sets
the largest free size. **Vent air velocity (max)** (Rules; default 40 m/s, the top of the PA range) sets the
smallest (section 5).

**Scaling laws** (VituixCAD's model is linear):
- *Input level:* the velocity is proportional to the input voltage. Checked against VituixCAD: 2.83 V gives
  2.5 m/s, and 27.93 V (100 W) gives 25.1 m/s. A linked file stores its input voltage (`txtEg`), and the app scales
  the velocity if the file's input changes later.
- *Vent size at the same tuning:* the box, driver and Fb are unchanged, so the same volume of air moves through the
  vent(s). The velocity is that volume flow divided by the total area:
  **v(S) = VmaxR · S_ref / S**. In the model Map stays the same along the curve, so this holds exactly there too,
  at every frequency (and so for the counted velocity).

**When the entered VmaxR stops applying.** It is stored with what it was read for:
- the vent area, length and count;
- the net volume;
- the input voltage;
- for a linked file, a signature of everything acoustic in the file: driver model and count, connection, Qa, Ql, Qp,
  end correction, filters and passive parts. Only the input level and display settings are left out.

If any of these changes, the app ignores the VmaxR and asks for it again. A voltage change only rescales it. The one
thing it can't see is an edit to the driver's entry in VituixCAD's driver database: the .vxe names the driver but
doesn't contain its parameters. The vent model is kept the same way (VentSpec.model, made for the same things), and
it is made again whenever the linked file is read, with the database read again then too.

## 3. Vent resonance

**Definition.** A vent is a tube open at both ends, so it has standing-wave resonances. The first one is at half a
wavelength over the tube's effective length:

  **f₁ = c / (2 · L_eff)**,  **L_eff = L + k · D₁**

| Symbol | Meaning |
|---|---|
| c | speed of sound: 343 m/s (20 °C), fixed |
| L | physical tube length, including the panel |
| k | VituixCAD's end correction: both ends together, in units of one vent's Ø. Default 0.732 (one flanged end, 0.85 r, plus one free end, 0.61 r) |
| D₁ | Ø of one vent; for a rectangular vent, the Ø of a round vent with the same area |

Example: VituixCAD's default vent, Ø 90.3 mm × 156 mm with k 0.732, has L_eff = 222.1 mm, so f₁ = 772 Hz.

**Why it matters.** Midrange from the back of the woofer cone reaches the vent through the box. At f₁ the tube
passes it out as a narrow peak, and higher resonances follow at 2 f₁, 3 f₁ and so on. Box modes (standing waves
between the panels) add to it. The woofer's low-pass filter must already have attenuated its output well before f₁.

**Hint.** The app doesn't know the woofer's low-pass, so f₁ is shown, not checked: next to the Vent size slider,
with this advice as the tooltip. On the tuning curve a smaller vent is shorter and
resonates higher. How far above the low-pass f₁ should sit is still open (see the wishlist); as a rough start, keep
it well above, by more the shallower the filter. For a given f₁ the length is bounded by
**L + k·D₁ ≤ c / (2 · f₁)**: at 500 Hz, L_eff ≤ 343 mm, so VituixCAD's default vent (Ø 90.3) may be up to 277 mm
long.

## 4. The tuning curve: many vents, one Fb

In VituixCAD's vent model (it fits every sample file exactly):

  **Fb ∝ √( S / (Vb · (L + k·D₁)) )**,  where S is the total area of all vents

So in the same box, every vent with the same

  **K = (L + k·D₁) / S = L_eff / S**

has the same Fb and the same response, whatever its size or count. Taking the vent as set as the reference:

  **L(S, N) = K·S − k·D₁(S/N)**

This is the length for N vents with total area S. Checked against a sample: 1 × 64 cm² at 156 mm and 2 × 64 cm² at
378.08 mm have the same Fb, 30.24 Hz.

Along the curve:
- a larger vent is **slower**: v ∝ 1/S;
- a larger vent is **longer** and resonates **lower**: L_eff = K·S, so **f₁ = c / (2·K·S)**, whatever the count;
- a larger vent is **harder to fit**: longer, with more displacement and a larger end gap.

So the two velocities (Rules) set the range:

  **S_lo = VmaxR · S_ref / v_max**,  **S_hi = max(VmaxR · S_ref / v_ideal, S_lo)**

Fit then decides within that range.

## 5. What the app does

**Inputs** (Enclosure card, bass reflex, section *Vent*): Driver data (VituixCAD) when linked, VmaxR (VituixCAD; computed when the vent model applies) and Vent size; the two
velocities in Rules. The Vent section above it adds End correction (manual vents; a linked file sets it) and the
Flare radius (section 6).

**Vent as set and Number of vents.** The vent as set is VituixCAD's: the linked file's area, length and count, or the
ones entered by hand. With Number of vents `auto`, hand-entered area and length are for one vent. It fixes the tuning
constant K. **Number of vents** is what the solver may build: 1, 2 or auto, linked or not. It follows the file
when a file is first chosen, and stays the user's choice after that. New projects and the examples use 1, because
2 and auto make the search slow; the form shows a soft warning (⚠) when either is selected.
- The count as set keeps its own length.
- Any other count gets its length on the curve, so Fb stays the same.

So a 1-vent and a 2-vent .vxe design of the same tuning give the same choices in the enclosure generator. Checked
with the sample files: 1 × 64 cm² at 156 mm and 2 × 64 cm² at 378.08 mm have the same K. With the same total area,
both counts have the same velocity and the same f₁ (f₁ = c / (2·K·S)), but two vents are longer.

**Vent size: as set.** The solver builds the vent as set (each count with its length on the curve), whatever its
velocity; the hints say what it suits. A round vent gets the standard pipe nearest to the set area (below).

**Vent size (Fb locked): free.** This needs the velocity (the vent model or VmaxR; with the in-band rule, the counted velocity); without it the app uses the vent as set and says why. The
solver tries 5 areas, log-spaced from S_hi down to S_lo, each with the length on the curve, and starts with the largest
that fits in each box. With count `auto` it tries 1 and 2 vents.

**Round vents are standard pipes.** Real round vents are usually drain pipes, and only those have bends to buy, so the
app builds no other round sizes. Vent size as set: the pipe whose area is nearest to the set one (by ratio), for each
count, with its length on the tuning curve, so Fb stays the same; a note says which pipe replaced what. Vent size
free: the pipes in the free range. The default pipes are
in [src/core/pipes.ts](../src/core/pipes.ts): PP "HT" soil and waste pipe, EN 1451-1, Ø32 × 1.8 …
Ø160 × 3.9 (Ostendorf HT datasheet), and PVC-U "KG" sewer pipe, EN 1401-1 SN4, Ø200 × 4.9
(Pipelife catalogue). Other series or countries' sizes: edit the table in Rules, *standard pipes*
(one `outer Ø × wall` per line, mm, then its bends, see section 8; saved with the project). Each pipe has its own inner Ø (outer − 2 × wall) and its own wall for the
footprint and displacement; Vent wall (rectangular) (Material) is for the other vents. With a free size the solver tries
every pipe whose area (× number of vents) lies in [S_lo, S_hi], plus the next pipe up, each with
its length on the tuning curve. With no pipe in the range, the app says so.

**Free parameters** (its own card). Vent size is a slider along the tuning curve: any area
from S_lo to S_hi, with the air velocity (what it suits) and f₁ as hints. For a round vent it is one
button per pipe in the range instead; pipes that don't fit the box are dimmed. Moving it re-solves the
selected box with that vent; if it doesn't fit, the largest smaller size that does is used (a pipe: the nearest
pipe that fits) and a ⚠ line
says so. The 5 sizes above are only what the search tries in each box.

**Fit is the only hard limit.** Free space behind the vent and the drivers is a hard minimum only (Rules); the
Design card's side view shows what a design gets. **Vent back (min)**, 1 × D_eq (the Ø of a round vent with the same
area), is the least free space in front of a tube's inner end, to a panel or a driver, measured from the lip of a
rounded inner end. Measured steady-flow data show no added inlet loss from a plate 1 Ø or more away (Idelchik,
Diagram 3-8), and the tuning shift there is under 1.5 %; closer, losses rise quickly:

| Gap ÷ D | Added inlet loss σ₁ (steady flow, gap ÷ D_h) | Fb shift, round tube facing a large panel (computed) |
|---|---|---|
| 0.2 | 1.60 | −2 to −8 % |
| 0.5 | 0.25 | −0.8 to −3.4 % (long to stubby vent) |
| 1.0 | 0 | −0.4 to −1.5 % |

Steady flow is the worst case for a vent, so the loss column is conservative; D_eq ≥ D_h gives flat vents a margin; a
driver is a smaller obstacle than a panel, so treating it as one is conservative too. Each box keeps the largest,
fewest, roundest vent that fits; among its positions, every one that keeps Vent back (min) is as good, and the one
nearest the panel centre wins. The Free parameters controls pick another vent. Vent height (Free parameters) moves it:
the vent goes as near that height as it fits, on the centre line first; off the centre line with a mirror image just as
good, on the left unless Right is ticked. Neither ever changes which vent fits.

**Outputs.**
- Enclosure card, *Vent → details*: the vent model's peak, in-band velocity and f3; the free range (area,
  length, velocity, f₁). Always visible: why a free size fell back. The vent as set is in the file's details (linked) or
  the fields above it.
- Free parameters, under Vent size: `17.2 m/s peak (quiet) | f₁ 529 Hz`; `in band` instead of `peak` when the vent
  model counts velocity below f3 less.
- Design card, Vent table: location, section, area, length (with flared ends, the overall length to build, panel face to inner lip,
  and `incl. flares, 2 × r mm`); under it a `▸ details` fold with the stroke and the jet hint (section 7); when the built vent
  has another size or count than the vent as set, under that a
  `▸ equivalents in VituixCAD (to get same Fb and air velocity)` fold: Vents `1`, Area `93.4 cm²`, Length `24.4 cm`
  (the straight, sharp-ended tube, whatever the ends). Enter those in VituixCAD to confirm the response and VmaxR.
- Saved designs, compare table: a *Vent air velocity / resonance* row.

**Worked example** (the built-in example: VituixCAD's default vent and VmaxR 25.1 m/s at 100 W, the default
Rules):

| | Area | Length | Velocity | f₁ |
|---|---|---|---|---|
| As set | 64 cm² | 156 mm | 25.1 m/s (general) | 772 Hz |
| S_lo (max 40 m/s) | 40.2 cm² | 87 mm | 40.0 m/s (high) | 1231 Hz |
| S_hi (ideal 17.2 m/s) | 93.4 cm² | 244 mm | 17.2 m/s (quiet) | 529 Hz |

As a round vent the choices are the pipes Ø90 (57.5 cm², 137 mm, 27.9 m/s, 859 Hz), Ø110 and Ø125 (the next one up).

**Checked against VituixCAD** (2026-12-11): RS225-8, 50 L bass reflex. Several suggested vents entered in VituixCAD
gave the same Fb and the predicted VmaxR (VmaxR · S_ref / S).

## 6. Rounded and flared ends

The app builds what VituixCAD's .vxe describes. VituixCAD models a straight tube with sharp ends; a rounded end
counts for less effective length, so the app builds the vent longer, keeping the .vxe's L_eff = L + k·D₁. Fb and f₁
then stay as VituixCAD predicts, and *Equivalents in VituixCAD* keeps showing the straight-tube length. Effects below
about 3 % in Fb are not modelled: net volume ±5 % (±2.5 % in Fb), room temperature ±10 °C (±1.7 %) and the cut
(±0.5 %) are larger. Rule of thumb for any length change: ΔFb/Fb ≈ −ΔL / (2·L_eff).

**Input** (Enclosure card, *Vent*): **Flare radius**, mm, empty or 0 = sharp, not for slots. It rounds both ends:
- the outer end: a quarter-round on the edge of the opening at the face of the panel the vent is mounted in (a router
  roundover or a flared port flange). The panel acts as a flange;
- the inner end: a round tube gets a quarter-round flare, turning outward; a rectangular tube gets the inner edge of
  its wall rounded over (a router roundover, nothing added outside the tube), at most the wall's thickness: a larger
  radius rounds the inner end by the wall's thickness only.

The Vent diagram and the Design card's drawing show both: the opening's outer edge in the front view, the roundover
and the flare (rectangular: the rounded wall edge) in the side section.

**Compensation.** For each rounded end, against a sharp end at the same overall length (to the panel face, or to
the inner lip): **ΔL = f · a · T(r / a)** (negative), with a = D/2 (round) or D_h/2 (rectangular), f = 1 (round) or
1 + 0.75 · (1 − short/long) (rectangular, 1 for a square to 1.75 for a flat vent), and T from potential-flow tables
(src/core/ventEnds.ts): *flanged* for the outer end, *free* (a thin-walled flare) for the inner end, interpolated
linearly. Beyond the tables (r/a > 2 outside, > 4 inside) the last segment is extended and the Design card says
`flare beyond the computed range: approximate`. The rule is **length to build = length on the tuning curve −
ΔL_outer − ΔL_inner**; the inside length, the displacement and the fit use it. Velocities and their limits are unchanged (same
throat area). Example: 12.7 mm on both ends of the example's 80 × 80 vent adds 6.2 mm; left out, Fb would rise 1.7 %.

**Fit.** The opening at the panel face grows to Ø D + 2r (rectangular: each side by r); it keeps the vent gap to the
driver flanges and to the other tube, and stays on the panel. A round tube's inner lip is D + 2r + 2·wall; it keeps
the vent side clearance from the panels and clears the drivers, and Vent back (min) is measured from it. A
rectangular tube's inner end is rounded within its wall: it takes no more room than a sharp one, so the tube is
placed by its outside alone. On a panel a rectangular tube uses as its wall, the opening doesn't grow (a roundover
can't turn into the panel), and the tube may use a panel only when the outer radius fits in its thickness. The flare's material and the wood a roundover
removes are ignored (well under 0.1 L).

**Accuracy.** Round vents: potential flow (low-frequency, linear), about ±0.005a; a free bellmouth of r = 4a gives
2.33a against 2.32a measured (Selamet et al.). A thick-walled tube with a rounded inner edge lies between the free and
the flanged table: the free one is within about 1–2 mm for r = 12.7 mm on Ø90. Rectangular vents interpolate between
the round case and a computed 2D slot; not verified for finite rectangles.

## 7. Jet at the inner end (hint)

Information only: it never rejects a vent or changes the solver's choice, and it is an unverified estimate. The air in
the vent oscillates with an amplitude ξ = v / (2πf); the slug pushed out of the inner end per half-cycle travels the
stroke **L₀ = 2ξ = v / (π·f)**.
- With the vent model: the largest v(f)·w(f) / (π·f), w the same in-band weighting as the counted velocity (1 with
  *Vent velocity in band* off), at the set input.
- With a typed VmaxR: L₀ ≈ VmaxR / (π·Fb), with Fb from the linked file; not linked, no hint.
- Other sizes on the tuning curve: L₀ scales like the velocity, L₀_ref · S_ref / S.

From the jet formation criterion of Holman et al. (AIAA J. 43(10), 2005), L₀ / (π·d) > K:
- a jet forms when L₀ > 0.50 · d for round vents (d = Ø) and rectangular vents with aspect < 3 (d = D_h), K = 0.16;
  and when L₀ > π · w for flatter vents (aspect ≥ 3) and slots, w the short side, K = 1 (the onset; an earlier paper
  by the same group gives K ≈ 2);
- it reaches the surface in front of the inner end (back panel, front panel or driver) when L₀ > the free space
  there.

The model is linear, so each threshold is an input level, V = Eg × threshold / L₀. The Design card's Vent
measurements have a `▸ details` fold: Stroke `172 mm`, Jet forms (estimate) `above 9.8 V`, Jet reaches (estimate)
`back panel, above 15 V`, or `at the set input` for a level already passed. Example: a
Ø90 vent at 17 m/s and 30 Hz has L₀ = 180 mm: a jet forms (L₀ > 45 mm) and reaches a panel 1.5 D (135 mm) away. The
jet's energy is lost anyway (exit loss); what a jet hitting a panel adds in noise or compression is not known.

## 8. Folded vents

A vent that doesn't fit straight is bent: once by 90°, or, where that doesn't fit either, into a U-turn. Tuning rules:
[src/core/ventFold.ts](../src/core/ventFold.ts) (derivation and accuracy:
[FOLDED_VENT_CALCULATIONS.md](FOLDED_VENT_CALCULATIONS.md)). Choice and placement:
[src/core/vent.ts](../src/core/vent.ts); the legs' shape: [src/core/ventLegs.ts](../src/core/ventLegs.ts).

**Which bend.** The least that fits: straight, then 90°, then a U-turn (each bend adds flow loss and work). Folds only
extend the range of sizes:
- A size picked with the Vent size slider is kept, and gets the least bend that fits it.
- Until a size is picked, less bend comes before a larger size: the slider starts at the largest straight vent that fits,
  else the largest with a 90° bend, else the largest U-turn. The search gives each box its vent in the same order.
- Fold (Free parameters) picks another bend that fits. Moving the size slider keeps a bend picked there, if it fits.

**Leg 1 and leg 2.** Leg 1 runs in from the mounting panel, leg 2 from the bend to the inner opening. Only the opening
takes room on the baffle: the flange gap applies to it alone. Inside the box each leg is checked on its own against the
driver bodies, the panels and the other vent, so leg 2 may lie behind a driver that is shallow enough.

**90° bend.** Leg 2 runs up, down or sideways across the box. The length along the centre line is fixed, so a deeper
corner makes leg 2 shorter: a front vent's corner is as deep as the box allows, a rear vent's as deep as the drivers in
front of it allow. The box volume doesn't depend on where the corner is.
- A single vent turns towards the middle of the box (exactly in the middle: up, or left), where leg 2 has the most room.
  Two vents turn the same way or opposite ways.
- A rectangular tube uses a panel as its wall only when leg 2 runs along that panel too.
- A slot turns up (or down) the opposite panel, which is leg 2's outer wall. In a box too deep for that, it gets an end
  wall of its own and the shortest leg 2.

**U-turn.** Leg 2 runs back beside leg 1 (above, below, left or right) and opens Vent back (min) from the mounting panel,
or from a driver in front of it: the fold then reaches deeper by half the difference.
- Rectangular tube or slot: the turn goes around leg 1's wall (the divider, as thick as the vent's wall) with a gap of
  Turn gap (min) × w (w the airway's width in the plane of the turn); the fold has an end wall as thick.
- Round tube: two 90° pipe bends (below).

Leg 2 is at least ¾ w (¾ D) long past its corner, and at least long enough to clear leg 1's outside. The displacement is
the legs' outside volume (round: through the bends' arcs, plus the sockets). (A rectangular U-turn pushed deeper by a driver takes about 0.3 % more of the vent volume than counted, at most, a strip
of one wall's thickness.) The jet hint looks at what leg 2's opening faces: the top, bottom or a side panel for a 90°
bend, the mounting panel for a U-turn, or a driver.

**Pipe bends.** A round vent turns through the smooth 90° bends sold for its pipe, never through a mitre, whose loss is
the largest (about 1.2 × the dynamic pressure; both vent ends together about 1.5). There are two kinds:

| | What it is | Centre line radius R | Loss of one bend |
|---|---|---|---|
| Short | push-fit drain bend: one socket, one plain end | about 0.55 × Ø | about 0.6 to 0.7 |
| Long | PVC-U pressure pipe bend, a socket at both ends | 2 × Ø | about 0.13 |

At each vent size and fold the long bend is used where it fits, else the short one. A vent is never made smaller to fit a
long bend: that would cost more than the bend saves. *Bend* (Free parameters) picks the other one.

Sizes, mm. z: from the corner point (where the axes cross) to the bottom of the socket, taken as the bend's radius.
Socket: outer Ø × depth. Plain end: from the corner point to its end.

| Pipe | Short: z | socket | plain end | Long: z | socket |
|---|---|---|---|---|---|
| 32 × 1.8 | 19 | 44 × 40 | 65 | 65.5 | 41 × 22 |
| 40 × 1.8 | 23 | 53 × 55 | 68 | 80.5 | 50 × 26 |
| 50 × 1.8 | 28 | 63 × 56 | 77 | 100.5 | 61 × 31 |
| 75 × 1.9 | 40 | 88 × 61 | 94 | 150 | 94 × 44 |
| 90 × 2.2 | 46 | 105 × 58 | 103 | 180 | 113 × 51 |
| 110 × 2.7 | 57 | 125 × 76 | 119 | 220 | 137 × 61 |
| 125 × 3.1 | 65 | 143 × 82 | 135 | none | |
| 160 × 3.9 | 83 | 181 × 90 | 169 | 320 | 192 × 86 |
| 200 × 4.9 | 105 | 225 × 106 | 204 | none | |

Sources: short, [Ostendorf HT catalogue](https://media.hornbach.at/hb/document/as.46067374.pdf) (HTB 87°) and, Ø200,
[Ostendorf KG catalogue](https://media.hornbach.de/hb/document/as.46293821.pdf) (KGB 87°); long,
[FIP PVC-U catalogue](https://www.marleyplumbinganddrainage.com/_default_upload_bucket/TECHNICAL_CATALOGUE_PIPE_FITTINGS_PVC-U_EN.pdf)
(SIV, 90° long radius bend, R = 2d) and, Ø160,
[Georg Fischer datasheet 21 00 01](https://static.chipdip.ru/lib/716/DOC028716970.pdf) (FIP's own Ø160 is tighter, z 207).
The table is in Rules, *standard pipes*, after each pipe: `| short z, socket Ø × depth, plain end | long z, socket Ø ×
depth`. A pipe without a short bend there gets one in proportion to its Ø; without a long one it has none.

How they are built in:
- Leg 1 is a pipe pushed into the bend's socket, and the whole socket is inside the box: the corner point is at least z +
  socket depth from the mounting panel. The sockets keep the clearances from panels, drivers and the other vent.
- Leg 2, long bend: a pipe in the other socket. Short bend: its plain end, cut to length, or with a pipe pushed on it.
- U-turn, long bends: the two sockets meet mouth to mouth on a piece of pipe, the legs 2 × (z + socket depth) apart
  (Ø110: 562 mm). Short bends: the plain end of one in the socket of the other, z + plain end apart (Ø110: 176 mm).
- The Design card's *Pipes* row lists the pieces of pipe to cut.

What the catalogues leave open:
- A short bend's radius isn't given. R = z is the most it can be, so its loss may be a little higher than shown.
- The bends' inner Ø isn't given and is taken as the pipe's. PVC-U pressure bends may be a little narrower.
- The short bends' socket depth is the pipes' (the catalogue gives none for the bends). If the bend's own socket is
  shallower or deeper, a U-turn's length differs by the same amount.
- Drain bends turn 87°, drawn and checked as 90°: leg 2 leans about 5 mm per 100 mm.
- PP (HT) pipe can't be solvent-welded into a PVC-U bend: seal it, or use PVC-U pipe.

**Principle.** As for rounded ends (section 6): a bend makes the air's path count for less than its centre line length,
so a folded vent is built longer, keeping the .vxe's L_eff = L + k·D₁; Fb and f₁ stay as VituixCAD predicts. One sharp
90° corner in a 40 mm channel counts 17.7 mm short, one 180° turn around an 18 mm divider 36.5 mm: uncompensated, on
the example's largest free vent (93.4 cm² × 244 mm, as a 40 × 233.5 mm channel) Fb would rise 2.7 % and 5.6 %.

**Length to build.** **Centre line length = length on the tuning curve + (rounded ends, section 6) − Σ ΔL_bend**. The
centre line runs through the corner points, from the outer face of the panel the vent is mounted in to the plane of the inner opening. The corner
point of a 90° bend is where the leg centre lines cross (a round bend too, as drain-pipe fittings are dimensioned); a
180° turn around a divider has one on each leg's centre line, half the gap beyond the divider's tip. Per bend (ΔL < 0):
- rectangular channel, 90° corner: −0.4413 w sharp; a 45° corner block on the outer corner changes it little up to
  ½ w;
- rectangular channel, 180° turn around a divider: from a table over gap ÷ w and divider ÷ w;
- round tube, 90° or 45° elbow: from a table over R ÷ D (R the bend's centre line radius, 0 = a mitre: −0.392 D at
  90°, −0.079 D at 45°), a formula beyond it. D is the pipe's inner Ø. The app uses
  90° bends only. The Design card gives the length through the arc, (2 − π/2) R per bend less than through the corner point.

w is the channel's side in the plane of the turn; the result holds for any depth. Several bends add up, and bends and
ends are independent while a wall separates each leg from the room or the box. Beyond the computed range (a corner
block larger than w, a gap under ½ w or over 3 w) the length is marked approximate.

**Turn gap (min), 1 × w** (a hard minimum, in the Rules; folded vents are built with it exactly): the least gap between a divider's
end and the panel it turns against. Narrower, the gap is the vent's throat, so the air there moves faster than the
velocity hints show, losses rise quickly, and the turn's tuning becomes sensitive to the exact gap. It mirrors Vent
back (min). With it, and legs as wide as the vent, the velocities and their limits stay as for a straight vent.

**Losses** are mentioned, not modelled: in steady flow a sharp bend loses about as much as one vent end, and a sharp
180° turn as much as both ends together or more; pipe bends lose less (table above). A folded vent's Fold row says `bends
add flow loss (more compression and noise at high level than VituixCAD shows)`, or for long bends `long bends add little
flow loss`.

## 9. Assumptions and limits of this draft

- Velocity scales as 1/S along the curve. This assumes that the vent loss (Qp) doesn't change the volume flow
  noticeably, which holds in VituixCAD's model for Qp in the usual range.
- Rectangular vents and slots use the Ø of a round vent with the same area for the end correction, as a round vent
  in VituixCAD would, so the Equivalents in VituixCAD (to get same Fb and air velocity) hold for them too. A flat slot's end correction and
  friction differ: a slot against panels tunes a little lower than this predicts, and its flat airway gets noisy
  sooner. Measure Fb of the built box.
- A slot (Shape: slot) is one vent across the whole inside width, along the bottom panel (else the top). The side
  panels and that panel are three of its walls; a shelf of the rectangular vent wall is the fourth. Its height is
  area ÷ inside width, so it changes with the box: the solver sets it per box, and its displacement (airway +
  shelf, × inside length) with it. A front slot takes a band of the baffle (its opening and the panel edge beyond
  it): Driver position centre centres the drivers on the rest. Tweeter height / Tweeter to top = with centre and a
  front slot is refused (the band depends on the width); Driver position auto handles them.
- A tube's end 1 Ø (equal-area) or more from a panel or driver shifts Fb by under 1.5 % and adds no measurable loss;
  Vent back (min) enforces it. Also below the 3 % threshold and not modelled: a side panel beside a round tube
  (≤ 1.3 %), a slim box around the inner end (+1 to +3 %), exact end corrections per end type (< 1 %, and they would
  break the match with VituixCAD's k), and a rectangular opening's shape (≈ 0.7 %). Slot vents keep their own caveat
  above.
- Bends are compensated for tuning (potential flow, exact for rectangular channels); their losses are not modelled.
- Higher pipe resonances (2 f₁, …) and box modes are not checked.
- c is fixed at 343 m/s (20 °C).
- A size range that is very narrow is tried as one size. The 5 sizes are a search resolution, not a rule.
- Two vents make the solver much slower: on the example, count 2 or auto takes about 2.5 s, against 0.35 s for one
  vent. The cost is the search for a pair of spots on the baffle (front vents), with a free size or not.
