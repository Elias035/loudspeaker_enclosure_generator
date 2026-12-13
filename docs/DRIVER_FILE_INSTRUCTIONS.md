# Driver file: reading a datasheet into Enclosure Generator

This document tells an AI (or a person) how to read a loudspeaker driver's datasheet and write a
**driver file**, a small JSON file that Enclosure Generator imports in **Drivers → Import from datasheet**.
Section 8 adds a matching **VituixCAD driver file** (.vxd) with the T/S parameters, for VituixCAD's Enclosure
tool. It is complete on its own: give it to the AI together with the datasheet (PDF or image).

**For the user:** press *Copy AI instructions* in the app, paste them into a chat with an AI that can read
PDFs or images, attach the datasheet(s), and ask for a driver file. Open the file it writes (*Open driver
file…*) or paste its JSON into the box and press *Add pasted drivers*. If the app reports problems, paste
its message back to the AI and ask it to fix the file. Check the result against the datasheet before you build.

---

## 1. Instructions for the AI

You are reading one or more loudspeaker driver datasheets. For each driver, measure the outline that the
enclosure has to make room for, following sections 2–5 **exactly**, and write one driver file.

1. Read the **dimension drawing** first, then the specification table. Note the units (mm or inches).
2. Find every value in section 3. For each, decide which surface the datasheet measures from (section 4).
3. Convert to the file's units: millimetres for lengths, litres for the displacement.
4. Leave out (or set to `null`) any optional value the datasheet does not give and that you cannot
   measure from the drawing. Never guess a required value without saying so in `notes`.
5. Start `notes` with a tag in brackets that says who did the conversion, then a space: your name and,
   if you know it, your model version: `(<your name>) ` or `(<your name>, <your model version>) `. Use your own
   identity. Never copy a tag from this document or from an example file: a wrong tag misleads whoever checks
   the file.
   Write `notes` even when there are no assumptions, so the tag is always there.
6. Run the checks in section 6.
7. Write the file (section 2): **one file for all the drivers** you were given, not one file per driver. If you
   can create files, offer it as `<manufacturer>-<model>.driver.json` (several drivers:
   `<manufacturer>-drivers.driver.json`, or a name for the set); otherwise reply with the JSON in one code block.
   After the file, list in plain words every assumption you made (also put them in `notes`).
8. Also write the VituixCAD driver file with the T/S parameters (section 8), again one file for all drivers, for
   every driver whose datasheet gives enough T/S data (see the start of section 8).

Do not add fields that are not listed in section 3: the app rejects unknown fields.

## 2. File format

```json
{
  "format": "enclosure-generator/driver",
  "version": 1,
  "drivers": [
    {
      "manufacturer": "SB Acoustics",
      "model": "SB17NRX2C35-8",
      "shape": "cone",
      "flangeDia": 171.0,
      "cutoutDia": 146,
      "mountDepth": 75,
      "basketDia": 144.9,
      "magnetDia": 100,
      "magnetDepth": 32,
      "displacementL": null,
      "source": "SB17NRX2C35-8 datasheet, REV.2 (28.01.2019)",
      "notes": "(<your name>, <your model version>) Cutout not given: basket Ø 144.9 rounded up + 1 mm. Magnet depth scaled from the side drawing."
    }
  ]
}
```

- `format` and `version` exactly as shown.
- `drivers`: one entry per driver; several drivers (e.g. a whole 2-way set) may share one file.
- Numbers are plain JSON numbers (`75`, `171.0`), not strings, no units, decimal point not comma
  (`5,6` on a European drawing is `5.6`).
- The app names the driver `manufacturer` + `model`.

## 3. Fields

All lengths in **millimetres**, measured as if the driver is **surface-mounted**: the flange sits on the
front face of the baffle and the rest of the driver goes through a hole into the box. Round parts have a
diameter; rectangular parts (section 4.7) have a width and a height **as mounted**.

```
          flange (sits on the baffle front)
          │
   front  ▐▌                                 side section
          ▐▌‾‾‾‾‾‾‾‾‾\
          ▐▌          \____________
          ▐▌               │magnet │    ↕ magnetDia
          ▐▌          /‾‾‾‾‾‾‾‾‾‾‾‾‾
          ▐▌_________/
          ▐▌  ↕ basketDia (largest Ø behind the flange)
          ├────── mountDepth ─────────┤   from the flange's REAR face to the rearmost point
                       ├─ magnetDepth ┤
```

| Field | Required | Meaning |
|---|---|---|
| `manufacturer` | yes | Brand as printed, e.g. `Dayton Audio`, `SB Acoustics`, `Scan-Speak`. |
| `model` | yes | Full model / part number as printed, e.g. `RS180-8`, `18W/8531G00`. |
| `shape` | yes | `cone` **only** for cone drivers with an **open basket** (frame with windows) and a motor behind it: woofers, midwoofers, open-back midranges and full-range drivers. `cylinder` for drivers with a **sealed round back**: dome tweeters, compression drivers and closed-back midranges. `box` for a **sealed rectangular body** with a rectangular cutout: AMTs, ribbons. See section 4.9. |
| `flangeDia` | yes, for a round flange | Outer diameter of the front flange (frame / faceplate): the area it covers on the baffle. Not the bolt circle. |
| `flangeW`, `flangeH` | yes, for a rectangular flange (instead of `flangeDia`) | Width and height of a rectangular faceplate as mounted (section 4.7). |
| `flangeCornerR` | no, rectangular flange only | Corner radius of the faceplate, when the drawing gives it. Omit for sharp corners. |
| `cutoutDia` | yes, for `cone` and `cylinder` | Diameter of the hole in the baffle for **surface** mounting: the hole the body passes through, so never smaller than the body. Not the recess for flush mounting, and not the opening in the faceplate where the sound comes out. |
| `cutoutW`, `cutoutH` | yes, for `box` (instead of `cutoutDia`) | Width and height of the rectangular cutout as mounted: the hole the body passes through. Not the window in the faceplate around a ribbon or AMT diaphragm. |
| `mountDepth` | yes | Depth from the **rear face of the flange** (the surface that touches the baffle) to the **rearmost point** of the driver (magnet, vent bump, rear cap). Terminals that stick out sideways don't count; terminals pointing straight back do. |
| `basketDia` | no, `cone` and `cylinder` only | Largest diameter of the part behind the flange: the basket of a cone driver, the body of a cylinder. Omit when it is not given; the app then uses `cutoutDia`. |
| `bodyW`, `bodyH` | no, `box` only | Width and height of the body behind the flange. Omit when not given; the app then uses the cutout. |
| `magnetDia` | no, cone only | Outer diameter of the motor (magnet + plates, or the motor housing). |
| `magnetDepth` | no, cone only | Length of the motor along the axis, ending at the rearmost point. |
| `displacementL` | no | Volume the driver takes up inside the box, **litres**. Only from a figure the datasheet labels as the driver's own (cabinet) displacement volume (section 4.6). |
| `source` | no | Datasheet title and revision or date, so the numbers can be traced. |
| `notes` | no (always write it) | Starts with your own converter tag (section 1, step 5), then every assumption, estimate, conversion or conflict, in one or two short sentences. |

What the app does with them: the flange decides baffle width and driver spacing; the basket (body) decides the
inner width and the clearance to vents; `mountDepth` decides the box depth; the outline (basket, magnet) or
`displacementL` is added to the box volume. Values that are too small make a box the driver does not fit
in, so when unsure, round **up**.

## 4. Reading the datasheet

### 4.1 Units and tolerances
- Use the millimetre values. If only inches are given, multiply by 25.4 and round to 0.1 mm.
  Dayton's tables sometimes give both; their drawings are in mm.
- Use the nominal value of a toleranced dimension: `Ø182.2 ±0.15` → `182.2`; `Ø104 0/-0.30` → `104`.
- `Ø` marks a diameter. A number with `(x4)`, `(x6)`, … is a hole size repeated around the flange
  (mounting holes), never a driver diameter.

### 4.2 Diameters: tell them apart
A front view and a side view usually show four to six diameters. From largest to smallest:

1. **Flange outer Ø**: the outermost circle of the front view, or the full height of the side view.
   → `flangeDia`. Typical: 1.15–1.25 × the cutout for woofers.
2. **Bolt circle / pitch circle / PCD** (`Pitch diam.`, `Pitch diam ∅92`, `Ø159.0`, through the
   centres of the mounting holes). **Ignore it.** It is always between the flange Ø and the cutout.
3. **Cutout Ø** (`Baffle Cutout Diameter`, `Cut-out`, `Mounting hole Ø`, `Ausschnitt`) → `cutoutDia`.
4. **Basket Ø**: the widest part of the side view behind the flange → `basketDia`.
5. **Magnet / motor Ø**: the diameter of the cylinder at the rear → `magnetDia`.
6. Voice coil Ø, effective diaphragm Ø (`D`), dome Ø: acoustic data, **not dimensions to use**.

### 4.3 Depths: find the reference surface
Look at where each depth dimension line starts. There are three common starting points:

- **Front of the surround or dust cap** (the most forward point; includes the flange and what sticks out
  in front of it), e.g. SB Acoustics' larger value (`85.9`).
- **Front face of the flange** (includes the flange thickness), e.g. Dayton's `Overall Depth` (`81`),
  Scan-Speak's tweeters (`34,8`).
- **Rear face of the flange** = the mounting surface. This is `mountDepth`.

Then:
- If a depth starts at the **rear face of the flange**, use it as `mountDepth` as is.
- If it starts at the **front face of the flange**, subtract the **flange thickness**
  (the small dimension across the flange: `5`, `4,50`, `6.5`). Subtract only a dimension whose two ends are the
  flange's own front and rear faces. A small dimension that also includes the dome, surround or a front lip (it
  starts in front of the flange) is not the flange thickness.
- If it starts at the **front of the surround / dust cap**, prefer another dimension that starts at the
  flange; if there is none, subtract the front protrusion and flange thickness when both are given.
- If you cannot tell, or the thickness to subtract is not given, use the **larger** value and say so in
  `notes` (a few mm too deep is harmless; too shallow is not).
- A table value named `Mounting Depth` normally means from the mounting surface; `Overall Depth` or
  `Total depth` normally includes the flange. Check against the drawing when there is one.

### 4.4 Cutout not given, or smaller than the body
Many drawings (SB Acoustics, Scan-Speak) don't state a cutout. Then use the **basket Ø (or tweeter body Ø)
rounded up to a whole millimetre, plus 1 mm**, and write that in `notes`:
`144.9 → 146`, `156 → 157`, `72 → 73`. If even the basket Ø is missing, measure it by scaling the
drawing (4.5) and say so.

- For a `box`, do this for the width and the height separately: body `40 × 72.4` → cutout `41 × 74`.
- A cutout the datasheet gives is used as it is, without adding 1 mm.
- **Test:** if a size you took for the cutout is smaller than the body in any direction, it is not the cutout.
  It is usually the sound opening in the faceplate (the window around a ribbon or AMT diaphragm). Use a cutout
  the datasheet gives elsewhere, or else the body + 1 mm as above.

### 4.5 Measuring by scaling the drawing
**First look for a dimension**: magnet depth is sometimes dimensioned on the drawing (FaitalPRO: a vertical
`53.5` beside the motor). Never scale a value the drawing dimensions.

Magnet depth (and sometimes magnet Ø) is often drawn but not dimensioned. You may measure it from a drawing
that is clearly to scale: take a dimensioned length **along the same axis in the same view** (e.g.
`mountDepth` for the magnet depth), compare the drawn lengths, and round to the nearest mm. Write
`scaled from drawing` in `notes`. If the view is not to scale or the edges are unclear, omit the value:
the app estimates it (magnet Ø 70 % of the basket Ø, magnet depth 45 % of `mountDepth`).

### 4.6 Displacement volume: easy to confuse
Use `displacementL` only for a value the datasheet presents as the **volume of the driver itself**:
- Scan-Speak: `Cabinet Displacement Volume` (litres) → use it.
- FaitalPRO: `NET Air Volume filled by Loudspeaker` (`2 dm^3` → `2.0`); SB Audience: `NET Air Volume filled
  by driver` (litres) → use it.
- Labels such as `Driver volume displacement`, `Displacement volume of driver`, `Box volume occupied`.

These are **not** the driver's displacement; never put them in `displacementL`:
- `Vd` / `Volume of Displacement (Vd)` (Dayton) / `Displacement volume` in the T/S table = Sd × Xmax,
  the air the cone moves (cm³).
- `Vas` (equivalent compliance volume), `Vb`, recommended / optimum cabinet volumes (`Sealed Volume`,
  `Vented Volume`, `Vbox`).

Units: `0.47 l` → `0.47`; `470 cm³` → `0.47`; `2 dm^3` → `2.0` (1 dm³ = 1 L). When unsure, leave it out: the app estimates it from the outline.

### 4.7 Rectangular flanges and bodies
Square or rectangular faceplates (many tweeters, AMTs, ribbons) are entered as rectangles:
- **Flange:** `flangeW` and `flangeH` instead of `flangeDia`; `flangeCornerR` when the drawing gives a corner
  radius (`R5`), else leave it out (sharp corners: the safe side). A corner radius is at most half the
  faceplate's shorter side. A radius of exactly half the shorter side gives semicircular ends (a stadium
  shape): enter it. An `R` larger than that is the curve of a side (a square with bulging sides), not a
  corner radius: then the faceplate is one of the other shapes below.
- **Flange from the front view:** the faceplate's sizes come from the view of the front (the side with the
  diaphragm, which faces the listener). A rear view shows the body, the terminals and the magnet: never the
  faceplate.
- **Body:** a rectangular body is `shape` `box`, with `cutoutW` and `cutoutH` instead of `cutoutDia`, and
  `bodyW` / `bodyH` whenever the drawing gives the body's size (rear and side views). This holds behind a round
  flange too: never enter a rectangular body as a `cylinder`, whose Ø would be smaller than the body across its
  corners. A round body behind a square faceplate (a dome tweeter) stays `cylinder` with `cutoutDia` and
  `basketDia`; only its flange is rectangular.
- **Round or rectangular body:** a body is rectangular (`box`) when a view shows it with straight sides (often
  the rear view), or when two views give it different sizes (a width in the rear view, a different height in
  the side view): those two sizes are `bodyW` and `bodyH`. It is round only when no view shows it rectangular:
  one width in a single side view is a diameter, not a square. A round body's Ø is the largest size any view
  shows for it, never a value in between. A rectangular body behind a round flange must fit inside it: the
  cutout's diagonal is less than the flange Ø.
- **Never smaller:** every outline you enter (flange, cutout, body) must hold the real part in every direction.
  When you approximate a shape, approximate it from outside.
- **Width and height as mounted:** width across the baffle, height up and down. Take them as the datasheet's
  front view draws the driver. When it doesn't say, put the **longer side vertical** (as AMTs and ribbons
  are usually mounted) and say so in `notes`; the user can turn the driver in the app.
- Sizes given as `95 mm x 130 mm` don't say which is which: match them to the drawing.

**Other faceplate shapes.** The app models a flange only as a circle or a rectangle with rounded corners. Enter any
other faceplate shape as its **bounding rectangle**: the smallest rectangle, square to the baffle, that holds the
whole faceplate. This covers truncated round faceplates (a circle with one or two flat sides), flats, ears and tabs,
squares with curved sides, ovals and polygons. The model may be larger than the real faceplate in some places, but
it is never smaller anywhere:
- `flangeW` = the widest size across, horizontally as mounted; `flangeH` = the tallest size, vertically.
  Example: a round faceplate `Ø104.8` truncated to `82.6` across its flats, with the flats at the top and bottom
  (they let the tweeter sit closer to the woofer) → `flangeW` 104.8, `flangeH` 82.6.
- A truncated circle's bounding rectangle is always its Ø one way and the distance across the flats the other,
  never Ø × Ø. Call a faceplate truncated only when its outline in the front view has straight edges. Sizes in a
  rear view (terminals, motor, brackets) never make a round faceplate truncated.
- `flangeCornerR`: leave it out, unless the faceplate really is a rectangle whose corners are drawn as arcs with that
  radius. The round parts of a truncated circle or an oval are not corner radii: a radius taken from them would cut
  off parts of the real faceplate.
- When a size across isn't dimensioned, use a dimension that bounds it (an overall diameter across the corners holds
  the whole faceplate in both directions), or scale it from the drawing (4.5) and round **up**.
- Write the real shape in `notes`, e.g. `truncated round faceplate Ø104.8, 82.6 across flats: entered as its bounding
  rectangle`.
- Only the flange is approximated. The cutout and body keep their own shape (round, or `box`).

### 4.8 Conflicts and several versions
- If the table and the drawing disagree, use the **drawing** and mention the conflict in `notes`. This includes
  values you derive: FaitalPRO 10RS430 `Depth 136 − Flange and Gasket Thickness 17 = 119`, but the drawing
  dimensions `119.4` from the flange's rear face, so `mountDepth` is 119.4.
- One datasheet sometimes covers several versions (4 Ω / 8 Ω, shielded, paper cone). Use the dimensions of
  the exact model requested; if they differ only electrically, they share dimensions.
- If the requested model is not on the sheet, stop and say so instead of writing a file.

### 4.9 Cone, cylinder or box
The shape decides how the app estimates the displacement when `displacementL` is not given:
- `cone`: an open basket, which is mostly air (counted as a quarter filled), plus a nearly solid motor. This is
  only right for a cone driver with an **open back**: you can see through the basket windows to the back of the
  cone.
- `cylinder`: a **sealed back**, with no open space inside, so the whole body behind the flange counts as solid
  (100 % of the cylinder `basketDia` × `mountDepth`).
- `box`: a sealed **rectangular** body, also solid (100 % of `bodyW` × `bodyH` × `mountDepth`), whatever the
  flange's shape.

So a midrange with a closed back chamber is a `cylinder`, even though it has a cone. When the drawing doesn't
show whether the back is open, look at the photos; if it is still unclear, use `cylinder` (the larger
estimate) and say so in `notes`.

## 5. Manufacturer notes

**Dayton Audio.** Spec table: `Overall Outside Diameter` → `flangeDia`; `Baffle Cutout Diameter` →
`cutoutDia`; `Overall Depth` includes the flange (see the drawing: the small dimension at the flange is
its thickness), so `mountDepth = Overall Depth − flange thickness`. The side drawing gives basket and magnet
Ø along the bottom. `Vd` is Sd × Xmax, not displacement. Rectangular faceplates (AMT, ribbons) are given
as `95 mm x 130 mm`, without saying which is the width: see 4.7.

**SB Acoustics.** Front view: flange `Ø171.0±0.4`, bolt circle `Ø159.0±0.10` (ignore), hole
sizes `Ø8.5 (x4)`, `Ø4.3 (x4)` (ignore). Side view: basket Ø and magnet Ø on the right, flange thickness
on top, two depths at the bottom: the shorter one starts at the rear of the flange (`mountDepth`), the
longer one at the front of the surround. No cutout and no displacement volume: see 4.4.

**SB Audience** (pro line). Table `Dimensions & Weight`: `Overall Diameter` → `flangeDia`, `Bolt Circle
Diameter` (ignore), `Baffle Cutout Diameter` → `cutoutDia`, `Mounting Depth` → `mountDepth` (from the flange's
rear face; the drawing shows it next to the overall depth, e.g. `242` and `256`). `Flange and Gasket
Thickness` is already left out of `Mounting Depth`. Basket Ø and magnet Ø at the bottom of the side view.
`NET Air Volume filled by driver` → `displacementL`.

**FaitalPRO.** Table `Nominal Specifications`: `Overall Diameter` → `flangeDia`, `Bolt Circle Diameter`
(ignore), `Baffle Cutout Diameter` → `cutoutDia`. `Depth` includes `Flange and Gasket Thickness`; the drawing
dimensions both (`17.1` and `119.4`): take `mountDepth` from the drawing (4.8). Basket Ø and magnet Ø at the
bottom of the side view; magnet depth is sometimes dimensioned (4.5). `NET Air Volume filled by Loudspeaker`
(dm³) → `displacementL`. Neodymium models may have no separate magnet: the basket narrows to its rear end
(`ø150` on the 15PR400); use that as `magnetDia` and the length of the narrow, nearly straight rear part as
`magnetDepth`.

**Scan-Speak.** Drawings use decimal commas (`77,4`). Flange `Ø182,2 ±0,15`, `Pitch diam.` (ignore), the
basket Ø and magnet Ø on the side view. Woofers: the long depth usually starts at the rear of the flange;
tweeters: it often starts at the front of the flange, with the flange thickness next to it (`34,8` and
`4,50` → 30.3). Bigger woofers sometimes dimension the magnet depth (`62,20`, `54,5`). `Cabinet Displacement
Volume` (Mechanical Data) is the driver's displacement, measured from the flange underside: use it. No
cutout is given: see 4.4.

## 6. Checks before you answer

- [ ] All lengths in mm, displacement in litres; no inch values left (a 6.5" woofer has a flange of
      roughly 160–190 mm, a 1" dome tweeter roughly 90–110 mm).
- [ ] `cutoutDia` < `flangeDia`; `basketDia` ≤ `cutoutDia`; `magnetDia` ≤ `basketDia`;
      `magnetDepth` ≤ `mountDepth`.
- [ ] Rectangular: either `flangeDia` or `flangeW` + `flangeH`, never both; the cutout lies inside the flange;
      `bodyW` ≤ `cutoutW`, `bodyH` ≤ `cutoutH`; `flangeCornerR` ≤ half the flange's shorter side; a `box` has
      `cutoutW` + `cutoutH` and no `cutoutDia`, `basketDia` or magnet fields.
- [ ] A faceplate that is neither round nor rectangular is entered as its bounding rectangle, with no corner radius
      unless its corners really are drawn as arcs (section 4.7), and `notes` says so.
- [ ] The flange sizes come from the front view, not the rear view (section 4.7).
- [ ] Every outline holds the real part in every direction: no flange, cutout or body smaller than the drawing
      shows. A rectangular body is a `box` (with `bodyW`, `bodyH`), never a `cylinder`.
- [ ] Every size named in `notes` is also in its field: a body size you mention is in `basketDia` or
      `bodyW` / `bodyH`, not only in the text.
- [ ] The cutout is at least as large as the body in each direction, and it is the hole the body passes through,
      not the sound opening in the faceplate. A cutout you made up is the body + 1 mm in each of W and H; a
      given cutout has no 1 mm added (section 4.4).
- [ ] A body is `box` when a view shows straight sides or two views give different sizes, and `cylinder` or
      `cone` only when no view shows it rectangular; a round body's Ø is the largest size any view shows. A
      rectangular cutout behind a round flange has a diagonal less than the flange Ø.
- [ ] `flangeCornerR` ≤ half the faceplate's shorter side (exactly half: semicircular ends); a larger `R` is a
      curved side (bounding rectangle, no corner radius).
- [ ] A truncated round faceplate is Ø × across the flats, not Ø × Ø.
- [ ] The flange thickness you subtracted from a depth spans the flange alone, not the dome or surround in front
      of it.
- [ ] `flangeDia` is not the bolt circle; `cutoutDia` is not a flush-mount recess.
- [ ] `mountDepth` starts at the rear face of the flange (section 4.3).
- [ ] `displacementL` is not Vd, Vas or a recommended box volume, and is in litres.
- [ ] `shape` is `cone` only for an open-back cone driver; a sealed round back is `cylinder`, a sealed
      rectangular body `box` (section 4.9).
- [ ] `magnetDia` / `magnetDepth` only on `cone` drivers.
- [ ] Every estimate, scaled value, conversion and conflict is in `notes`.
- [ ] `notes` starts with your own converter tag: your name (and model version), not one copied from this document.

## 7. Worked examples

These were read from the manufacturers' datasheets; the files are in [docs/drivers_claude/](drivers_claude/).

**SB Acoustics SB17NRX2C35-8** (6" midwoofer). Front view: `Ø171.0±0.4` flange, `Ø159.0` bolt circle.
Side view: flange `6.5`, `Ø144.9` basket, `Ø100.0` magnet, depths `75` (from the flange's rear face) and
`85.9` (from the surround). No cutout: 144.9 → 146. Magnet depth not dimensioned: scaled, ≈ 32.

**Dayton Audio RS180-8** (7" woofer). Drawing: `180.5` flange, `146` basket, `110` magnet, `81` from the
flange front, `5` flange → `mountDepth` 76. Table: `Baffle Cutout Diameter` 146. `Vd` 74.8 cm³ is not
displacement: left out.

**Scan-Speak 18W/8531G00** (18 cm midwoofer). `Ø182,2` flange, `Pitch diam. Ø169,8` (ignored), `Ø156` basket,
`Ø110` magnet, `77,4` from the flange's rear face. Cutout 156 → 157. `Cabinet Displacement Volume 0.47 l`.

**Scan-Speak D2608/913000** (26 mm dome tweeter). `Ø104` flange, `Ø72` body, `34,8` from the flange front
with `4,50` flange → 30.3. Cutout 72 → 73. `Cabinet Displacement Volume 0.13 l`. Shape `cylinder`.

**Dayton Audio AMT3-4** (AMT tweeter). Faceplate `95 mm x 130 mm`, cutout `113 mm x 68 mm`, `Overall
Depth` 26.5 with a 5 mm faceplate → 21.5. Shape `box`, long side vertical as drawn: `flangeW` 95, `flangeH` 130,
`cutoutW` 68, `cutoutH` 113 (4.7), `flangeCornerR` 6 (`R6` at a corner). Displacement from the body box
68 × 113 × 21.5 → 0.17 L.

## 8. VituixCAD driver file (.vxd)

Also write the driver's Thiele/Small parameters as a **VituixCAD driver file**, so the same driver can be added to
VituixCAD's Enclosure tool (its acoustic simulation) under the same name. Put all drivers in one file.
If you can create files, offer it as `<manufacturer>-<model>.vxd` (named like the driver file); otherwise reply with
the XML in a second code block.

Write a driver into it only when its datasheet gives at least `Re`, `fs`, `Qes` and `Qms`, and either `Vas` or both
`Mms` and `Sd` (8.3 calculates the rest). Leave out a driver without them (many ribbons and AMTs list no T/S
parameters) and say so in your answer. When no driver has them, write no .vxd.

**For the user:** in VituixCAD's Enclosure tool (local database only), any of these works:
- *Add new driver* → *Paste T/S parameters* with the XML copied as text (no file needed), check the values, OK.
- *Add new driver* → *Import* (or drag the .vxd onto the window), check the values, OK.
- Right-click the driver list → *Update database* → the .vxd as a local file, with *Add new drivers* checked
  (*Update existing drivers* to replace a driver that is already there).

The *Add new driver* window may not keep `Type` and `Size` (a test gave `W` and `9.2` for a 10" subwoofer): check
them before OK. *Update database* keeps every value. Adding a driver that is already there makes a duplicate row: use
*Update database* with *Update existing drivers* for those.

### 8.1 Format

This is how VituixCAD itself writes a driver (*Copy as xml* in the driver list):

```xml
<!--VituixCAD DRIVER DATA-->
<!--Version 2--><DRIVERS>
<DRIVER><Manufacturer>Dayton Audio</Manufacturer><Model>RS225-8</Model><Type>W</Type><Status>Active</Status><Size>8</Size><Re>6.5</Re><fs>28.3</fs><Qms>1.46</Qms><Qes>0.51</Qes><Qts>0.38</Qts><Rms>4.357</Rms><Mms>35.8</Mms><Cms>0.884</Cms><Vas>56.8</Vas><Sd>214</Sd><BL>9.05</BL><Pmax>80</Pmax><Xmax>7</Xmax><Le>0.86</Le><Revision /><Updated>2017-06-09/Damian Demendecki</Updated></DRIVER>
</DRIVERS>
```

- Keep the two comment lines and the element names and order exactly as shown; one `<DRIVER>` per driver.
- Numbers: plain, decimal point (not comma), no units, no thousands separators.
- Write `&` as `&amp;` (`B&amp;C Speakers`), or the file is not valid XML.
- Leave out an element whose value you don't have; an empty text value is written `<Revision />`.
- Don't add `USPL`, `BL²/Re`, `n0`, `SPL`, `EBP` or `Vd`: VituixCAD calculates them. Leave out `Z1k`, `Z10k`, `Leb`,
  `Ke`, `Rss` and `Beta` too: they come from impedance measurements, not datasheets.

### 8.2 Elements

| Element | Unit | Meaning |
|---|---|---|
| `Manufacturer`, `Model` | | Same as in the driver file (section 3), so the driver has one name in both programs. |
| `Type` | | `S` subwoofer, `W` woofer, `WM` mid-woofer, `M` midrange, `MT` mid-tweeter, `T` tweeter, `F` full range, `C` coaxial, `PR` passive radiator. |
| `Status` | | `Active`, `Discontinued`, `Preliminary` or `Vintage`. Use `Active` unless the datasheet or seller says otherwise. |
| `Size` | in | Nominal size as marketed: `4`, `5.25`, `6.5`, `8`, `10`, `12`, `15`, `18`; tweeters `1`. |
| `Re` | Ω | DC resistance. |
| `fs` | Hz | Resonance frequency. |
| `Qms`, `Qes`, `Qts` | | Q factors. |
| `Rms` | Ns/m (= kg/s) | Mechanical resistance. |
| `Mms` | g | Moving mass **including** air load (the datasheet's Mms). |
| `Cms` | mm/N | Compliance. Datasheets in m/N or µm/N: convert. |
| `Vas` | L | Equivalent volume. `ft³ × 28.32`. |
| `Sd` | cm² | Effective piston area. `m² × 10 000`. |
| `BL` | Tm (= N/A) | Force factor. |
| `Pmax` | W | Rated (RMS / nominal / IEC long-term) power handling. Not program, music or peak power. |
| `Xmax` | mm | Linear excursion, one way (`±4 mm` → `4`). |
| `Le` | mH | Voice coil inductance (at 1 kHz when several are given). |
| `Revision` | | Datasheet revision or date, as printed, e.g. `REV.2 (28.01.2019)`. |
| `Updated` | | `yyyy-mm-dd/` and who converted it: `<today>/<your name> datasheet import`, e.g. `2026-12-12/Claude datasheet import`. |

### 8.3 Values the datasheet leaves out

Use the datasheet's own values even when they don't agree exactly with each other. Calculate only what is
missing, with Mms in kg, Cms in m/N, Sd in m², and write in your answer which values you calculated:

- `Qts = Qms·Qes / (Qms + Qes)`
- `Rms = 2π·fs·Mms / Qms`
- `Cms = 1 / ((2π·fs)²·Mms)` (× 1000 for mm/N)
- `Vas = 1.40·10⁵ · Sd² · Cms` (m³; × 1000 for litres)
- `BL = √(2π·fs·Mms·Re / Qes)`

Example: Dayton RS225-8, fs 28.3 Hz, Mms 0.0358 kg, Qms 1.46 → Rms = 2π·28.3·0.0358 / 1.46 = 4.36 Ns/m.

### 8.4 Dual voice coil drivers

Give the parameters for the wiring the datasheet measured them with, and say which in your answer (Dayton:
*"All specifications measured with voice coils wired in series"*, so `Re` is the two coils in series).
Don't recalculate them for another wiring: VituixCAD's driver window has a series/parallel setting.

### 8.5 Checks

- [ ] `Manufacturer` and `Model` are the same as in the driver file; `&` is written `&amp;`.
- [ ] `Mms` in g, `Cms` in mm/N, `Sd` in cm², `Vas` in L, `Le` in mH, `Xmax` one way in mm.
- [ ] `Qts` ≈ `Qms·Qes / (Qms + Qes)` (within a few %); otherwise recheck which value is which.
- [ ] `Vas` ≈ `1.40·10⁵ · Sd² · Cms` (within about 10 %); a factor of 10 or 1000 off means a unit is wrong.
- [ ] `Pmax` is the rated power, not program or peak power.
- [ ] `Updated` is `yyyy-mm-dd/` and a name.
