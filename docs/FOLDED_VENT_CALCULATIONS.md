# Folded vents: how the tuning rules were derived

Calculations behind the tuning rules in [src/core/ventFold.ts](../src/core/ventFold.ts) (in short:
[VENT_REQUIREMENTS.md](VENT_REQUIREMENTS.md) §8). The code has every number the app needs; this file shows where they come from, how they were checked and how accurate they are. Scripts and their raw output
are in [calc/folded_vent/](calc/folded_vent/). Date: 2026-12-14.

## 1. The question

VituixCAD models a vent as a straight tube: Map = ρ·(L + k·D₁)/S. The app builds what the .vxe describes, and where the
built vent differs it changes the physical length so the .vxe's effective length L_eff = L + k·D₁ is kept (the
principle of [VENT_REQUIREMENTS.md](VENT_REQUIREMENTS.md) §6). A folded vent differs in its bends. So for each bend
the app needs

  **ΔL = (effective length of the bent vent) − (its centre line length)**

and builds the folded vent with a centre line length of (length on the tuning curve) − Σ ΔL. A bend shortens the acoustic path (ΔL < 0), so
the folded vent is built longer than the straight one.

Size of the effect, ΔFb/Fb ≈ −ΔL/(2·L_eff): for the example vent below (93.4 cm² as a 40 × 233.5 mm channel, L = 244 mm,
L_eff = 324 mm) an uncompensated 90° corner raises Fb by 2.7 % and a 180° turn around an 18 mm divider by 5.6 %. Two
turns would be 11 %. That is above the 3 % threshold the app uses for modelling, so folds are compensated.

## 2. Method

**Physics.** At bass frequencies a vent is far shorter than the wavelength (f₁ is several hundred Hz), so the air in it
moves as an incompressible, inviscid potential flow. Its acoustic mass is M = ρ/G, where G is the conductance of the
airway: the volume flow for a unit difference in velocity potential between its ends, from Laplace's equation with
rigid walls. A straight airway of area S and length L has G = S/L, so **L_eq = S/G**. Every value here is a difference
L_eq − (centre line length), computed in long straight legs so the ends cancel. This is the same model and solver
family as the rounded-end tables (validated there against Selamet's measured bellmouth, 2.33a vs 2.32a).

Viscous boundary layers (a few tenths of a mm at 20–40 Hz) and nonlinear flow separation at high level are outside
this model. They mainly cause losses; the literature shows inertance changes little with level (Bezzola et al. 2020,
in [VENT_RESEARCH.md](VENT_RESEARCH.md)).

**Rectangular channels are exactly 2D.** A rectangular channel of width w (in the plane of the turn) and any depth,
bent in that plane, has flat walls at both depth faces. The 2D potential flow φ(x, y) already meets the no-flux
condition on them, so it is the exact 3D solution. The 2D results below therefore hold for any depth: a 40 mm slot
230 mm deep or a 40 × 40 mm square channel give the same ΔL = −0.4413 × 40 mm at a corner. Only the dimension in the
plane of the turn matters.

**Solvers.**
- `lap2d.py`: finite volumes on a uniform Cartesian grid (5-point stencil, sparse direct solve). Walls lie on cell
  faces, so channel geometry is exact; the only discretisation error is at sharp corners.
- `lap3df.py`: the 3D version for round tubes, with fractional face areas (each face's open fraction sampled 4 × 4) so
  curved walls are represented to sub-cell accuracy. Symmetry plane through the bend: half domain. Conjugate gradients.
- An earlier 3D attempt with staircase walls (`lap3d.py`, `roundbend.py`) drifted by up to 0.05 D with resolution for
  toroidal bends; it is kept only as a record and not used.

**Extrapolation.** 2D cases are solved at 4 resolutions (16–160 cells per w) and Richardson-extrapolated. The observed
order is 1.33 in every sharp-corner case, which is the theoretical 4/3 for a 270° re-entrant corner, so the
extrapolation is on a sound basis. Typical change from the finest grid to the extrapolated value: 0.001–0.002 w.
3D cases use a = 16, 24, 32 cells (tube radius); see §5 for their error.

## 3. Validation

| Check | Computed | Reference | Agreement |
|---|---|---|---|
| Corner square of an L-shaped 2D strip, in squares of straight strip (see below) | 0.5587 | 0.56, the corner-square rule of thumb of IC resistor layout (from conformal mapping) | yes |
| Convergence order at a sharp corner | 1.33 | 4/3 (theory, 270° corner) | yes |
| Leg length 4 w → 6 w (corner) and 3 w → 5 w (180° turn) | no change at 4 decimals | should not matter | yes |
| 180° turn with g = w, t = w (two corners a full width apart) | −0.8873 w | 2 × corner = −0.8826 w | 0.005 w |
| S-bend (two opposite corners) 2 w apart | −0.8823 w | 2 × corner | 0.0003 w |
| Round tube, sharp 90° mitre | −0.392 D | Dequand et al. 2003: 0.39 D; Coltman 2006, measured: 0.36 D | within the measured spread |
| Toroidal bend, R/D ≥ 1.5 | −0.064 … −0.033 D | analytic bend-body term (below) −0.067 … −0.033 D | within 0.003 D |
| Interpolation in the 180° turn table at 4 off-grid points | | direct solution | ≤ 0.006 w |

The corner value: the corner square [0, w]² of an L-shaped strip carries the current like 0.5587 squares of straight
strip, while the centre line through it is w long (1 square). So ΔL = (0.5587 − 1)·w = −0.4413 w.

**Analytic check for toroidal bends.** Inside a toroidal bend (away from its ends) the potential φ = c·θ (θ the angle
around the bend axis) is an exact solution: it is harmonic and its gradient is parallel to every wall. The flow per
unit c is ∫ dA/r = 2π(R − √(R² − a²)) instead of S/R, so the bend body alone has an equivalent length

  L_body = R·θ · β² / (2·(1 − √(1 − β²))),  β = a/R = D/(2R)

shorter than its centre line Rθ. The flow must redistribute from uniform to this 1/r profile at both ends of the bend,
which adds a little back. The full 3D results equal the body term plus a junction term of +0.24 D (R/D 0.5), +0.04 D
(0.75), +0.017 D (1), +0.003 D (1.5) and ≈ 0 above. This also shows that earlier estimates of "≈ 0 for R/D ≥ 1.5"
(the wishlist's note from the vent-rules thread) were too small: the body term alone is −0.067 D at R/D 1.5.

## 4. Rectangular channels (2D, exact for any depth)

### 4.1 90° corner

Geometry: both legs width w; sharp inner corner; outer corner sharp or cut by a 45° corner block whose faces meet the
outer walls a distance c from the corner. ΔL against the polyline through the corner point (where the two leg
centre lines cross). Script `corner90.py`.

| c / w | 0 (sharp) | 0.25 | 0.5 | 0.75 | 1.0 |
|---|---|---|---|---|---|
| ΔL / w | −0.4413 | −0.4407 | −0.4315 | −0.3912 | −0.2794 |

The outer corner holds nearly still air, so a corner block up to c = 0.5 w changes almost nothing (≤ 0.01 w). A
larger block narrows the turn and adds inertance back. Corner blocks are mainly a loss measure.

### 4.2 180° turn around a divider

Geometry: two legs of width w side by side, separated by a divider of thickness t with a square end (tip). The end
wall is a distance g (the turn gap) beyond the tip. Script `uturn.py`.

The result is given as C_tip: the extra length, in units of w, of the whole turn region beyond the divider-tip plane:

  L_eq = L₁ + L₂ + C_tip·w,  L₁, L₂ = each leg's centre line length up to the tip plane.

Against the polyline through the centre of the gap (each leg's centre line to g/2 beyond the tip, across, and back),
whose turn part is g + w + t long:

  **ΔL = (C_tip − g/w − 1 − t/w)·w**

C_tip (rows t/w, columns g/w):

| t/w \ g/w | 0.5 | 0.75 | 1.0 | 1.25 | 1.5 | 2.0 | 3.0 |
|---|---|---|---|---|---|---|---|
| 0.05 | 1.3269 | 1.1229 | 1.0379 | 1.0002 | 0.9830 | 0.9714 | 0.9684 |
| 0.1 | 1.4473 | 1.2129 | 1.1147 | 1.0706 | 1.0502 | 1.0362 | 1.0324 |
| 0.25 | 1.7733 | 1.4487 | 1.3103 | 1.2461 | 1.2152 | 1.1926 | 1.1856 |
| 0.5 | 2.2844 | 1.8036 | 1.5933 | 1.4913 | 1.4395 | 1.3983 | 1.3835 |
| 1.0 | 3.2870 | 2.4795 | 2.1127 | 1.9236 | 1.8199 | 1.7272 | 1.6848 |
| 2.0 | 5.2871 | 3.8140 | 3.1173 | 2.7345 | 2.5071 | 2.2750 | 2.1337 |

ΔL/w against the gap-centre polyline (same grid):

| t/w \ g/w | 0.5 | 0.75 | 1.0 | 1.25 | 1.5 | 2.0 | 3.0 |
|---|---|---|---|---|---|---|---|
| 0.05 | −0.223 | −0.677 | −1.012 | −1.300 | −1.567 | −2.079 | −3.082 |
| 0.1 | −0.153 | −0.637 | −0.985 | −1.279 | −1.550 | −2.064 | −3.068 |
| 0.25 | +0.023 | −0.551 | −0.940 | −1.254 | −1.535 | −2.057 | −3.064 |
| 0.5 | +0.284 | −0.446 | −0.907 | −1.259 | −1.560 | −2.102 | −3.117 |
| 1.0 | +0.787 | −0.271 | −0.887 | −1.326 | −1.680 | −2.273 | −3.315 |
| 2.0 | +1.787 | +0.064 | −0.883 | −1.515 | −1.993 | −2.725 | −3.866 |

Reading it:
- **Gap.** Beyond g ≈ 1.5 w the air in the far part of the turn barely moves: for dividers up to 0.5 w, C_tip
  changes by under 0.06 w from g = 1.5 w to 3 w, and the extra centre line length is not acoustic length. Thick
  dividers keep more of the turn active (t = 2 w: −0.37 w over the same range). Below g = w the gap becomes a constriction and C_tip rises steeply
  (t = 0.5 w: +0.21 w at g = 0.75 w, +0.69 w at g = 0.5 w).
- **Divider.** For a thick divider the crossing part is a channel of width g, so C_tip grows by 1/g per unit of t:
  between t = w and 2 w the computed slope is 1.00 at g = w and 2.00 at g = 0.5 w. This justifies extrapolating the
  last row linearly for t > 2 w.
- **Thin divider.** From t = 0.1 w to 0.05 w C_tip changes by 0.08 w; holding the t = 0.05 w row for anything thinner
  is within 0.05 w.

Interpolation: bilinear in the C_tip table (along g, then along t) reproduces direct solutions at (g, t) = (1.25, 0.45),
(1.75, 0.75), (2.5, 1.5) and (1.1, 0.15) within 0.006 w (`interp_check.txt`).

**Corner blocks in the turn** (both outer corners, g = w): c = 0.5 w adds +0.017 w to C_tip (t = 0.25 w and 0.5 w);
c = w adds +0.26 w (t = 0.25 w) and +0.29 w (t = 0.5 w). Twice the 90° corner's chamfer effect (§4.1) gives +0.019 w
and +0.32 w: within 0.03 w, so the app uses that.

**Rounded divider tip** (a half-round of radius t/2, apex at the same place as the square tip, g from the apex),
computed for t = 0.25–1 w and g = 0.75–1.5 w: C_tip is 0.05–0.4 w lower than with a square tip at the same g
(t = 0.5 w, g = w: 1.389 against 1.593). The app supports square tips only (panels); see `extras_out.txt` for the
values. Staircase error on the round tip limits these to about ±0.01 w.

### 4.3 Bends near each other and near the ends

- **Two corners in a row** (an S-bend, opposite turns): ΔL for the pair, against 2 × −0.4413 = −0.8826 w:

  | straight between the corner squares | 0 | 0.25 w | 0.5 w | 1 w | 2 w |
  |---|---|---|---|---|---|
  | ΔL / w | −0.791 | −0.837 | −0.861 | −0.878 | −0.882 |

  The same-direction pair is the 180° turn with g = w, where the crossing length is t: −0.985 w (t = 0.1 w), −0.940
  (0.25 w), −0.907 (0.5 w), −0.887 (w). Interaction is ≤ 0.1 w even when the bends touch and ≤ 0.005 w from 1 w
  apart. For a vent of L_eff ≥ 5 w, 0.1 w is ≤ 1 % in Fb: adding the bends' ΔL is accurate enough, and the 180° table
  covers the close same-direction case exactly.
- **A corner next to an open end** (`endcorner.py`): a flanged opening, then a straight of centre line length l to a
  90° corner. The difference from (straight vent + one corner) is −0.002 w at l = 0.75 w and below 0.0002 w from
  l = 1.5 w. A wall must separate the second leg from the room (l > 0.5 w); with that, bends and ends are independent.

## 5. Round tubes (3D)

Geometry: a tube of inner Ø D bent by 90° or 45°, either sharp (mitre: two cut tubes joined) or toroidal with
centre line radius R. Scripts `roundbend2.py` (90°) and `polybend.py` (45°, solved as a pair of 45° bends 2 D apart
and halved; legs grid-aligned so the ports are exact).

Two ways to measure a round bend's centre line:
- along the arc (Rθ), the natural choice for a bent tube;
- to the point where the two leg axes cross, as drain-pipe fittings are dimensioned (their z-lengths). This is the
  polyline convention used for all the rules. Conversion: ΔL_int = ΔL_arc + R·(θ − 2·tan(θ/2)).

**90° bends**, ΔL/D (a = 16 / 24 / 32 cells; the value used is extrapolated from 24 and 32 assuming first order, or
the analytic body term for R/D 3, where the remaining junction term is ≈ 0):

| R/D | a = 16 | 24 | 32 | used, arc | used, axes crossing |
|---|---|---|---|---|---|
| mitre | −0.3924 | −0.3923 | −0.3921 | | −0.392 |
| 0.5 | −0.1570 | −0.1576 | −0.1579 | −0.159 | −0.374 |
| 0.75 | −0.1085 | −0.1096 | −0.1102 | −0.112 | −0.434 |
| 1.0 | −0.0831 | −0.0848 | −0.0857 | −0.088 | −0.517 |
| 1.5 | −0.0556 | −0.0583 | −0.0596 | −0.064 | −0.708 |
| 2.0 | −0.0401 | −0.0440 | −0.0458 | −0.051 | −0.909 |
| 3.0 | −0.0227 | −0.0288 | −0.0315 | −0.033 | −1.321 |

The residual drift grows with R (the curved wall is longer); the estimated error of the used values is ±0.005 D.

**45° bends**, ΔL/D per bend, axes-crossing convention (a = 24 / 32):

| R/D | a = 24 | 32 | used | arc convention |
|---|---|---|---|---|
| mitre | −0.0783 | −0.0785 | −0.079 | |
| 0.5 | −0.0720 | −0.0723 | −0.073 | −0.051 |
| 1.0 | −0.0773 | −0.0777 | −0.079 | −0.036 |
| 2.0 | −0.1069 | −0.1075 | −0.109 | −0.023 |

The bend effect is strongly nonlinear in angle: a 45° mitre counts for a fifth of a 90° mitre.

**Correction to the earlier numbers.** The wishlist note (from the vent-rules thread) gave r/D 0.5: −0.14 D, 0.75:
−0.08, 1.0: −0.05, ≥ 1.5: ≈ 0, mitre −0.38. These were not reproduced: with smooth walls and finer grids the values
are −0.159, −0.112, −0.088, −0.064 (1.5), −0.051 (2) along the arc, and −0.392 for the mitre. The analytic body term
confirms the new values for large R. The difference is at most 0.06 D (6 mm on a Ø110 pipe), so it changes Fb by
under 1 % on a typical vent, but the app uses the new table.

## 6. Losses and the turn gap

Steady-flow loss coefficients (pressure loss ÷ dynamic pressure), for scale only (the app does not use them):

| Feature | ζ | Source |
|---|---|---|
| Both ends of a sharp vent together | ≈ 1.5 | entry 0.5 + exit 1.0 (standard) |
| Round 90° mitre | ≈ 1.1–1.3 | handbook values (Idelchik), as quoted in the vent-rules work |
| Round 90° bend, R/D ≈ 0.55 (short drain bend) | ≈ 0.6–0.7 | between R/D 0.5 (0.71) and 0.75 (0.33), [VENT_RESEARCH.md](VENT_RESEARCH.md) (ASHRAE fitting 3-1) |
| Round 90° bend, R/D = 1 | ≈ 0.2 | same |
| Round 90° bend, R/D ≥ 2 (long pressure pipe bend) | ≈ 0.13 | same |
| Sharp 180° turn, rectangular channel, g ≈ w | ≈ 3 (2.85–3.22 measured for one geometry at Re 14 000–78 000, incl. some straight channel) | Metzger, Plevich & Fan, J. Eng. Gas Turbines Power 106:677, 1984, as tabulated by Kim, Energies 16:3050, 2023, whose CFD reproduces them within 0.6–12 % |

So one sharp 180° turn loses about as much as the two vent ends together, or more; a fold adds compression and noise
that VituixCAD's straight vent doesn't show. In oscillating flow at vent excursions the picture is similar (the losses
come from separation at the sharp edges in both directions). This supports a qualitative note in the app and nothing
more detailed, as decided.

**Minimum turn gap.** Three reasons point to g = w as the hard minimum:
1. **Throat.** The air passes the gap through an area g × depth. Below g = w that is smaller than the vent's area, so
   the gap becomes the vent's narrowest section and its velocity, v·w/g, is higher than the vent velocity the app
   checks against its limits. At g ≥ w the vent area stays the throat and the velocity hints stay valid.
2. **Tuning.** Below g = w the turn's acoustic length rises steeply (§4.2), so small build errors in g move Fb.
3. **Loss.** In the turbine-cooling literature the tip-to-wall clearance is the strongest single factor on the loss of
   a sharp 180° turn, and loss rises as the clearance shrinks (Kim 2023: correlation −0.78 to −0.83 over ±25 % around
   g = w; and a ribbed two-pass channel study, Proc. IMechE A 224:349, 2010); experiments use g = w as their reference geometry.

This parallels the decided Vent back (min) of 1 × D_eq at the inner end. Larger gaps cost nothing in tuning accuracy
(the table covers up to 3 w; beyond that the app holds the g = 3 w value and flags the result as approximate) but they waste box volume.

## 7. Reproducing

Python 3 with numpy and scipy. From `docs/calc/folded_vent/`:

| Script | Computes | Output | Run time |
|---|---|---|---|
| `corner90.py` | §4.1 | console | 5 s |
| `uturn.py` | §4.2 table (t ≤ 1 w) | `uturn_out.txt` | 1 min |
| `extras.py` | domain checks, t = 2 w row, corner blocks in the turn, rounded tip, S-bend | `extras_out.txt` | 1 min |
| (inline in the log) | t = 0.05 w row | `t005_out.txt` | 30 s |
| `endcorner.py` | §4.3, corner next to an open end | `endcorner_out.txt` | 1 min |
| `roundbend2.py mitre 0 16,24,32` / `torus R/D 16,24,32` | §5, 90° | `round2_out.txt` | 1–3 min each |
| `polybend.py pair45 R/D 24,32` | §5, 45° | `r45_out.txt` | 2–4 min each |
| `fold_rules.py` | reference implementation of the rules; prints the test values of `src/core/ventFold.test.ts` | console | instant |
| `interp_check` (inline) | §4.2 interpolation check | `interp_check.txt` | 1 min |
