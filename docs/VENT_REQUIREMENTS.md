# Vent requirements: air velocity, resonance and fit

What the app checks for a bass reflex vent, how each quantity is defined, where its value comes from and how the
limits work. The code is in [src/core/ventTuning.ts](../src/core/ventTuning.ts). Status: proof of concept
(2026-12-09).

## 1. The design process this follows

In VituixCAD's Enclosure tool:

1. Choose the driver model and the number of drivers.
2. Propose a volume and a vent tuning (Fb).
3. Set the input level to the intended maximum.
4. Choose the highest acceptable vent air velocity for the use case, 15 to 40 m/s:
   - quality before SPL: a low limit, so vent noise and vent compression stay low;
   - SPL before quality: a higher limit, accepting more noise and compression.
5. Choose the lowest acceptable vent resonance, which depends on the woofer's low-pass filter.

The enclosure generator then requires **all three** of these for every design it shows:

| # | Requirement | Pass when |
|---|---|---|
| 1 | Air velocity | the peak air velocity at max input ≤ **Max air velocity** |
| 2 | Vent resonance | the first pipe resonance f₁ ≥ **Min vent resonance**, i.e. the vent is no longer than the length this sets |
| 3 | Fit | the vent fits in the box with the drivers (placement, clearances, depth; see the Rules card) |

An empty limit is not checked. Designs that fail a requirement are never built. If no vent can pass, the
Dimensions card says why.

## 2. Vent air velocity

**Definition.** The peak speed of the air in the vent's cross-section at the maximum input level, taken at the
frequency where it is highest. That frequency is near and just below Fb, where the vent does most of the work. With
two vents, each carries half the air through half the area, so the velocity is the same in both.

**Source.** The app has no driver model, so it can't compute the velocity itself. VituixCAD does: in the info panel,
STATISTICS → `VmaxR` (m/s, with the frequency). Read it with the input set to the intended maximum (step 3), and
enter it as **VmaxR (VituixCAD)**. It is the value for the vent as set (the linked file's vent, or the area, length
and count entered by hand).

> VituixCAD doesn't say whether VmaxR is a peak or an RMS value. The limits below are meant on the same scale as
> VmaxR, so that doesn't matter for the check. It only matters when comparing with numbers from other sources.

**Why it matters.**
- *Noise:* above roughly 5 % of the speed of sound (≈ 17 m/s), the flow at the vent ends turns turbulent and
  "chuffs". This is audible on music with bass at Fb.
- *Compression:* flow losses rise with velocity squared, so at high levels the vent delivers less than the linear
  model predicts and the response near Fb sags. It also detunes slightly.
- Flared or radiused ends tolerate a higher velocity than sharp ends. The app's vents are plain tubes, so it treats
  them the same.

**Limit.** The user's choice per design (**Max air velocity**, m/s). As a guide:

| Use | Max air velocity |
|---|---|
| Hi-fi, quality first | 15–20 m/s (≈ 4–6 % of c) |
| General | 20–30 m/s |
| PA / SPL first | 30–40 m/s (≈ 9–12 % of c) |

**Ideal velocity.** Below the **Vent air velocity** goal's ideal (Dimensions card, Goals; default 17.2 m/s,
VituixCAD's turbulence warning threshold, 5 % of c) a vent is practically free of noise and compression, so a larger
vent gains nothing. It sets the top of the auto size search (section 5). In the ranking, designs above it count as
worse.

**Scaling laws** (VituixCAD's model is linear):
- *Input level:* the velocity is proportional to the input voltage. Checked against VituixCAD: 2.83 V gives
  2.5 m/s, and 27.93 V (100 W) gives 25.1 m/s. A linked file stores its input voltage (`txtEg`), and the app scales
  the entered VmaxR if the file's input changes later.
- *Vent size at the same tuning:* the box, driver and Fb are unchanged, so the same volume of air moves through the
  vent(s). The velocity is that volume flow divided by the total area:
  **v(S) = VmaxR · S_ref / S**.

**When the entered VmaxR stops applying.** It is stored with what it was read for:
- the vent area, length and count;
- the net volume;
- the input voltage;
- for a linked file, a signature of everything acoustic in the file: driver model and count, connection, Qa, Ql, Qp,
  end correction, filters and passive parts. Only the input level and display settings are left out.

If any of these changes, the app ignores the VmaxR and asks for it again. A voltage change only rescales it. The one
thing it can't see is an edit to the driver's entry in VituixCAD's driver database: the .vxe names the driver but
doesn't contain its parameters.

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

**Limit.** You choose the frequency (**Min vent resonance**, Hz), from the low-pass filter. It sets a bound on the
vent's length:

  **L + k·D₁ ≤ c / (2 · f₁,min)**,  so for the vent as set **L ≤ c / (2 · f₁,min) − k·D₁**

At 500 Hz: L_eff ≤ 343 mm, so VituixCAD's default vent (Ø 90.3) may be up to 277 mm long. The Enclosure card shows
this bound for the vent as set.

How to choose the frequency is still open: see the wishlist. As a rough start, keep f₁ well above the woofer's
low-pass, by more the shallower the filter.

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

So velocity sets the smallest area and resonance sets the largest:

  **S_min = VmaxR · S_ref / v_max**,  **S_max = c / (2 · K · f₁,min)**

A vent with this tuning can meet both requirements only if S_min ≤ S_max. Fit then decides within that range.

## 5. What the app does

**Inputs** (Enclosure card, bass reflex, section *Vent requirements*): VmaxR (VituixCAD), Max air velocity, Min vent
resonance, and Vent size. The Vent section above it adds End correction (manual vents; a linked file sets it).

**Vent as set and Number of vents.** The vent as set is VituixCAD's: the linked file's area, length and count, or the
ones entered by hand. With Number of vents `auto`, hand-entered area and length are for one vent. It fixes the tuning
constant K. **Number of vents** is what the solver may build: 1, 2 or auto, linked or not. It follows the file
when a file is first chosen, and stays the user's choice after that. New projects and the example use 1, because
2 and auto make the search slow; the form shows a soft warning (⚠) when either is selected.
- The count as set keeps its own length.
- Any other count gets its length on the curve, so Fb stays the same.

So a 1-vent and a 2-vent .vxe design of the same tuning give the same choices in the enclosure generator. Checked
with the sample files: 1 × 64 cm² at 156 mm and 2 × 64 cm² at 378.08 mm have the same K. With the same total area,
both counts have the same velocity and the same f₁ (f₁ = c / (2·K·S)), but two vents are longer.

**Vent size: as set.** The solver builds the vent as set (each count with its length on the curve) and checks it
against requirements 1 and 2. If it fails, nothing is built and the reason is shown.

**Vent size (Fb locked): auto.** This needs VmaxR and a max air velocity; without them the app uses the vent as set
and says why. The solver tries 5 areas, log-spaced:
- from S_hi = min(max(S at the ideal velocity, S_min), S_max)
- down to S_lo = S_min,

each with the length on the curve. With count `auto` it tries 1 and 2 vents. Every candidate passes 1 and 2 by
construction; requirement 3 decides per box.

**Snap Ø (round).** Real round vents are usually drain pipes, so with Vent size auto the round
sizes can be limited to standard pipes (Enclosure card, Vent: *Snap Ø (round)*). The pipes are
in [src/core/pipes.ts](../src/core/pipes.ts): PP "HT" soil and waste pipe, EN 1451-1, Ø32 × 1.8 …
Ø160 × 3.9 (Ostendorf HT datasheet), and PVC-U "KG" sewer pipe, EN 1401-1 SN4, Ø200 × 4.9
(Pipelife catalogue). Each pipe has its own inner Ø (outer − 2 × wall) and its own wall for the
footprint and displacement; the Wall thickness field is for the other vents. The solver tries
every pipe whose area (× number of vents) lies in [S_lo, S_hi], plus the next pipe up when it
still meets the resonance limit, each with its length on the tuning curve. The other sizes are
then rectangular only. With Shape round and no pipe in the range, the app says so.

**Free parameters** (Dimensions card). Vent size is a slider along the tuning curve: any area
from S_lo to S_hi (continuous; over the pipes in range with Snap Ø). Moving it re-solves the
selected box with that vent; if it doesn't fit, the nearest size that does is used and a ⚠ line
says so. The 5 search sizes above only matter for the results list.

**Requirements are hard limits; goals rank within them.** The goals (Dimensions card) are Vent air velocity (down to its
ideal), Vent resonance (higher) and Vent section (rounder). Free space behind the vent and the drivers is a hard
minimum only (Rules); the Design card's side view shows what a design gets. In each box every vent that no other vent
in that box matches or beats on all active goals is kept; with no goal on, the largest, fewest, roundest vent that
fits (most free space at its end first). The front then shows the trade-offs, e.g. a larger vent (slower air)
against a shorter one (higher f₁).

**Outputs.**
- Enclosure card: the vent as set, with its velocity and f₁; the auto range (area, length, velocity, f₁); and why
  nothing passes, when nothing does.
- Design card: `vent checks: ✓ 17.2 m/s ≤ 20 · ✓ f₁ 529 Hz ≥ 500 · ✓ fits`. When auto picked a different size or
  count, also `set in VituixCAD: 1 vent, 93.4 cm², 24.4 cm → same Fb`. Enter that in VituixCAD to confirm the response
  and VmaxR.
- Saved designs, compare table: a *Vent air velocity / resonance* row.

**Worked example** (the built-in example: VituixCAD's default vent and VmaxR 25.1 m/s at 100 W, max 20 m/s, min
500 Hz):

| | Area | Length | Velocity | f₁ |
|---|---|---|---|---|
| As set | 64 cm² | 156 mm | 25.1 m/s ✗ | 772 Hz |
| S_min (velocity) | 80.3 cm² | 205 mm | 20.0 m/s | 615 Hz |
| Search top (ideal 17.2 m/s) | 93.4 cm² | 244 mm | 17.2 m/s | 529 Hz |
| S_max (resonance), not reached | 98.8 cm² | 261 mm | 16.3 m/s | 500 Hz |

## 6. Assumptions and limits of this draft

- Velocity scales as 1/S along the curve. This assumes that the vent loss (Qp) doesn't change the volume flow
  noticeably, which holds in VituixCAD's model for Qp in the usual range.
- Rectangular vents use the Ø of a round vent with the same area for the end correction, as a round vent in
  VituixCAD would. A flat slot's end correction and friction differ.
- A tube's end near a panel lowers Fb a little. Vent back (min) in Rules limits this, but the effect isn't modelled.
- Higher pipe resonances (2 f₁, …) and box modes are not checked.
- c is fixed at 343 m/s (20 °C).
- A size range that is very narrow is tried as one size. The 5 sizes are a search resolution, not a rule.
- Two vents make the solver much slower: on the example, count 2 or auto takes about 2.5 s, against 0.35 s for one
  vent. The cost is the search for a pair of spots on the baffle (front vents), with or without auto sizing.
