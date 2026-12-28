# Plan: folded vents, tuning rules

Status: the length rules (§3, §7) are implemented in `src/core/ventFold.ts` (2026-12-14), with the test values of
§7, and the docs are updated as §9 asks. The app uses them for 90° bends and U-turns, with Turn gap (min) (§4) in the
Rules, the length and approximate notes (§7) and the loss note (§6); see VENT_REQUIREMENTS §8.

Scope: the maths only. How a folded vent is laid out in the box, which folds the solver tries, the inputs, the
drawing and the displacement belong to the folded-vent software plan. This plan gives that plan, and Code, the
length rules it must apply to whatever fold geometry it builds.

Derivation, validation and accuracy: [../FOLDED_VENT_CALCULATIONS.md](../FOLDED_VENT_CALCULATIONS.md). It is not needed
to implement this plan; every number needed is here. A Python reference implementation that prints the test values
below is in [../calc/folded_vent/fold_rules.py](../calc/folded_vent/fold_rules.py).

## 0. Principle

As in [VENT_REQUIREMENTS.md](../VENT_REQUIREMENTS.md) §6: the app builds what VituixCAD's .vxe describes, and where the built
vent differs from VituixCAD's straight tube, it changes the **physical length** so that L_eff = L + k·D₁ is kept. A
bend makes the air's path count for less than its centre line length, so a folded vent is built longer.

Why it is modelled: one sharp 90° corner in a 40 mm channel counts 17.7 mm short, one 180° turn around an 18 mm
divider 36.5 mm. Uncompensated, on the example vent of §8 that is +2.7 % and +5.6 % in Fb, above the 3 % threshold of
the vent plan once there is more than one bend.

## 1. Conventions

- **Centre line polyline.** A folded vent is a chain of straight legs. Its centre line is the polyline through the
  **corner points**:
  - 90° corner (rectangular channel or round tube): the point where the two leg centre lines (axes) cross. For a round
    bend of radius R that is the crossing of the straight pipes' axes, as drain-pipe fittings are dimensioned
    (their z-lengths), not the arc.
  - 180° turn around a divider: two corner points, each on its leg's centre line, a distance g/2 beyond the divider's
    tip. The polyline goes along leg 1 to g/2 beyond the tip, across (w + t) to leg 2's centre line, and back.
- **Centre line length**: the length of that polyline from the outer face of the panel the vent is mounted in to the plane of the
  inner opening. This is the folded counterpart of VituixCAD's L (which includes the panel).
- **ΔL**: per bend, effective length − its share of the centre line length. Negative: the bend counts for less.
- **w** (rectangular channels): the channel's width **in the plane of the turn**, i.e. the side of the cross-section
  that lies in the plane the centre line turns in. The other side (depth) does not matter: the result is exact for any
  depth. A slot folded up a panel uses its height; a flat 40 × 230 mm channel turned flatwise uses 40, turned edgewise
  230.
- **D** (round): inner Ø.

## 2. Length to build

  **Centre line length = length on the tuning curve + roundedEndsLength(…).added − Σ ΔL_bend**

- Length on the tuning curve: as now (`lengthOnCurve`).
- roundedEndsLength: the rounded-end compensation of VENT_REQUIREMENTS §6, unchanged. Ends and bends are independent
  (§3.5).
- Σ ΔL_bend: §3. Because ΔL < 0, the folded vent is longer than the length on the tuning curve.

The software plan turns the centre line length into leg lengths. Example: an L-shaped slot vent along the bottom panel and up the back
panel, mounted in the baffle: centre line length = (baffle thickness + leg along the bottom to the corner point) + (corner point to
the inner opening).

## 3. Rules per bend

### 3.1 Rectangular channel, 90° corner

Both legs the same width w, sharp inner corner (the end of a panel), outer corner sharp or with a 45° corner block.

  **ΔL = T_corner(c / w) · w**, sharp corner: **−0.4413 w**

c is the corner block's leg: its face meets each outer wall a distance c from the outer corner. Interpolate linearly.
c > w: hold T_corner(1) and mark the result approximate.

| c / w | 0 | 0.25 | 0.5 | 0.75 | 1.0 |
|---|---|---|---|---|---|
| T_corner | −0.4413 | −0.4407 | −0.4315 | −0.3912 | −0.2794 |

### 3.2 Rectangular channel, 180° turn around a divider

Two legs of the same width w side by side, a divider of thickness t between them with a square end, and the end wall
(a panel) at a gap g beyond the divider's tip. g ≥ Turn gap (min) (§4).

  **ΔL = (C_tip(g/w, t/w) − g/w − 1 − t/w) · w**

C_tip (rows t/w, columns g/w):

| t/w \ g/w | 0.5 | 0.75 | 1.0 | 1.25 | 1.5 | 2.0 | 3.0 |
|---|---|---|---|---|---|---|---|
| 0.05 | 1.3269 | 1.1229 | 1.0379 | 1.0002 | 0.9830 | 0.9714 | 0.9684 |
| 0.1 | 1.4473 | 1.2129 | 1.1147 | 1.0706 | 1.0502 | 1.0362 | 1.0324 |
| 0.25 | 1.7733 | 1.4487 | 1.3103 | 1.2461 | 1.2152 | 1.1926 | 1.1856 |
| 0.5 | 2.2844 | 1.8036 | 1.5933 | 1.4913 | 1.4395 | 1.3983 | 1.3835 |
| 1.0 | 3.2870 | 2.4795 | 2.1127 | 1.9236 | 1.8199 | 1.7272 | 1.6848 |
| 2.0 | 5.2871 | 3.8140 | 3.1173 | 2.7345 | 2.5071 | 2.2750 | 2.1337 |

- **Interpolation:** linear along g in each row, then linear along t between rows (bilinear). Error ≤ 0.006 w.
- **t/w < 0.05:** use the 0.05 row (within 0.05 w).
- **t/w > 2:** extend the last two rows linearly (C grows by about w/g per unit of t, which is the physics). Not
  approximate.
- **g/w > 3:** hold the g = 3 column (C_tip, not ΔL: ΔL keeps falling as −g) and mark approximate.
- **g/w < 0.5:** only reachable if the user lowers Turn gap (min); hold the 0.5 column and mark approximate.
- **Corner blocks** on the turn's two outer corners, leg c: add 2·(T_corner(c/w) − T_corner(0))·w to ΔL (within
  0.03 w of direct solutions at g = w).
- The table already includes the two corners of the turn; don't add §3.1 corners for it.

### 3.3 Round tube, 90° and 45° elbows

Angles 90° (an 87° drain-pipe bend counts as 90°) and 45°. R = centre line radius of the bend; R = 0 is a mitre (two
cut tubes). Against the axes-crossing polyline (§1):

  **ΔL = E_θ(R / D) · D**

| R/D | 0 (mitre) | 0.5 | 0.75 | 1.0 | 1.5 | 2.0 | 3.0 |
|---|---|---|---|---|---|---|---|
| E_90 | −0.392 | −0.374 | −0.434 | −0.517 | −0.708 | −0.909 | −1.321 |
| E_45 | −0.079 | −0.073 | | −0.079 | | −0.109 | |

- Interpolate linearly in each row (E_45 has no 0.75, 1.5, 3.0 columns).
- **Beyond the table** (R/D > 3 at 90°, > 2 at 45°), use the formula, which matches the table's end within 0.002 D:

  ΔL = −R·θ·(1 − β² / (2·(1 − √(1 − β²)))) + R·(θ − 2·tan(θ/2)),  β = D / (2R), θ in radians

- The values are negative and grow with R because the axes-crossing polyline is longer than the arc
  (2R·tan(θ/2) vs Rθ). Along the arc, the bend itself counts for only −0.16 D (R/D 0.5) to −0.03 D (R/D 3).
- **Drain-pipe bends** (Snap Ø pipes): the pipe table has no bend radius. Use the mitre value unless the software plan
  adds a bend radius per pipe. For any bend with R up to 0.75 D this is within 0.042 D (4.4 mm on Ø110 HT, inner Ø
  104.6), as E_90 only runs from −0.374 to −0.434 D there; a longer-radius bend needs its radius.
- Accuracy ±0.005 D (computed); the measured 90° mitre is 0.36 D (Coltman), the computed 0.39 D agrees with Dequand.

### 3.4 Several bends

Add their ΔL. Two bends with no straight between them interact by at most 0.1 w (≤ 1 % in Fb for L_eff ≥ 5 w), and by
under 0.005 w from 1 w apart: ignore it. The 180° table covers a same-direction pair exactly; use it whenever the
geometry is a turn around a divider.

### 3.5 Bends and vent ends

Independent, provided a wall separates the next leg from the room or the box (the corner point at least 0.75 w along
the centre line from the opening plane; any real panel gives this). Keep VituixCAD's end correction k and the
rounded-end compensation as for a straight vent. Vent back (min) and the jet hint apply to the inner opening of the
last leg, as for a straight vent.

### 3.6 Not covered

The app should not build these (or mark them approximate if the software plan allows them): legs of different widths;
turns other than 90°/180° (rectangular) or 45°/90° (round); rounded divider tips (they count 0.05–0.4 w shorter than
square tips: data in the calculations file); rectangular channels with radiused walls in the bend; tapered legs.

## 4. Rule: Turn gap (min), 1 × w (proposed; confirm)

New entry in `RULES` (rules.ts), as the style guide asks for arguable rules:
- id `turnGapMin`, default `1`, unit `× w` (the channel width in the plane of the turn), hard limit.
- `why`:
  > Least gap between a divider's end and the panel it turns against, in channel widths. Below 1 × the gap is narrower
  > than the vent, so the air there moves faster than the vent velocity the hints show, losses rise quickly, and the
  > turn's tuning becomes sensitive to the exact gap.

Grounds (calculations file §6): the gap is the throat below g = w; C_tip rises steeply below g = w; turbine-cooling
experiments show loss rising as the clearance shrinks and use g = w as their reference. It mirrors Vent back (min).

## 5. What stays unchanged

- *Equivalents in VituixCAD*: the length on the tuning curve, the straight tube.
- f₁ = c / (2·L_eff): unchanged, since L_eff is kept. (Bends shift higher pipe modes a little; not modelled, as box
  modes aren't.)
- Air velocity and its limits: unchanged. With g ≥ w and constant leg width, the vent's own area stays the throat.
- Vent back (min), jet hint: at the last leg's inner opening (§3.5).

## 6. Loss note (no number)

As decided, bend losses are mentioned, not quantified. For a vent with at least one bend, add one line under the
velocity hint (or in the Design card's Vent table, whichever the software plan prefers):

  `Folded: bends add flow loss (more compression and noise at high level than VituixCAD shows)`

Tooltip:
> In steady flow a sharp bend loses about as much as one vent end, and a sharp 180° turn about as much as both ends
> together or more. VituixCAD's straight vent doesn't include this. Not used in the velocity limits.

## 7. Code: `src/core/ventFold.ts`

Same style as `ventEnds.ts` (tables as constants, its `lookup`, result `{ added, approximate }`).

```ts
/** One bend of a folded vent. Sizes mm. */
export type Bend =
  /** Rectangular channel, 90°. width: the channel's side in the plane of the turn. chamfer: corner block leg, 0 = sharp. */
  | { kind: 'corner'; width: number; chamfer?: number }
  /** Rectangular channel, 180° around a divider: gap = divider tip to end wall, divider = its thickness. */
  | { kind: 'turn'; width: number; gap: number; divider: number; chamfer?: number }
  /** Round tube elbow. radius: centre line radius, 0 = mitre. dia: inner Ø. */
  | { kind: 'elbow'; dia: number; angle: 90 | 45; radius: number };

/** ΔL of one bend against its share of the corner-point polyline, mm (negative). */
export function bendDeltaL(b: Bend): { dL: number; approximate: boolean };

/** How much longer to build the folded vent's centre line than the length on the tuning curve: −Σ ΔL (≥ 0). */
export function foldedLength(bends: Bend[]): { added: number; approximate: boolean };
```

- `approximate`: show `fold beyond the computed range: approximate` beside the length, like the rounded-end note.
- Design card, Vent table: Length shows the centre line length, with `+x mm for bends` (and the rounded-end note if any) when it differs
  from the length on the tuning curve.
- The `turnGapMin` check belongs to placement (hard limit), not to `bendDeltaL`.

**Test values** (from `fold_rules.py`):

| Bend | ΔL (mm) | Note |
|---|---|---|
| corner, w 40 | −17.652 | |
| corner, w 40, chamfer 20 | −17.260 | |
| corner, w 40, chamfer 40 | −11.176 | |
| corner, w 40, chamfer 60 | −11.176 | approximate |
| turn, w 40, gap 40, divider 18 | −36.532 | |
| turn, w 40, gap 60, divider 18 | −62.214 | |
| turn, w 50, gap 50, divider 12 | −47.137 | |
| turn, w 30, gap 45, divider 6 | −46.194 | |
| turn, w 60, gap 60, divider 1 | −58.726 | t/w below 0.05: 0.05 row |
| turn, w 40, gap 40, divider 100 | −35.216 | t/w beyond 2: extended, not approximate |
| turn, w 40, gap 160, divider 18 | −164.243 | approximate (g/w > 3) |
| turn, w 40, gap 40, divider 18, chamfer 20 | −35.748 | |
| elbow 90°, Ø104.6, mitre | −41.003 | |
| elbow 90°, Ø104.6, R 78.45 | −45.396 | |
| elbow 90°, Ø104.6, R 104.6 | −54.078 | |
| elbow 90°, Ø85.6, R 400 | −173.485 | formula |
| elbow 45°, Ø104.6, mitre | −8.263 | |
| elbow 45°, Ø104.6, R 104.6 | −8.263 | |

`foldedLength` of [corner w 40, turn w 40 / 40 / 18] = +54.184 mm.

## 8. Worked example

The example's largest free vent, 93.4 cm² × 244 mm (k 0.732, D₁ 109.1 mm, L_eff 323.8 mm), as a 40 × 233.5 mm channel
folded flatwise:
- one 90° corner: build a centre line of 244 + 17.7 = 261.7 mm (uncompensated: Fb +2.7 %);
- one 180° turn around an 18 mm divider, gap 40 mm: 244 + 36.5 = 280.5 mm (uncompensated: +5.6 %);
- both: 298.2 mm.

## 9. Docs to update

- VENT_REQUIREMENTS.md: a short section *Folded vents*: the principle (§0), the length formula (§2), Turn gap (min),
  and the loss note; §6 *Assumptions*: "Bends are compensated for tuning (potential flow, exact for rectangular
  channels); their losses are not modelled."
- WISHLIST.md: already updated with this plan (the folded-vent item now points here and lists what is not covered).
