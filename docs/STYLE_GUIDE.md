# GUI style guide

Rules for the Enclosure Generator interface, collected from the GUI review rounds
(dark theme → "GUI cleanup" → "More GUI refinement"). Follow these when adding
features so new UI looks like it was always there.

## 1. Principles

1. **Self-explanatory.** Every control must say what it does without prior knowledge.
   Prefer a clear label over a tooltip, and a tooltip over nothing.
2. **Show only what helps the next decision.** Don't repeat a number that is already
   shown in another card. Remove lists, lines and columns that don't change what the
   user does ("All combinations" list, `W × H → D` line, ext. volume in compare).
3. **Few words.** Short labels beat sentences: `driver flange`, not
   `minimum external width from the widest driver flange`.
4. **Set-and-forget settings get folded away.** Parameters you set once (baffle layout,
   clearances, volume breakdown) go into collapsible sections.
5. **Group by meaning.** Controls that do the same thing sit together: W, H, D and the other
   constraints are design decisions on the size, so they share the Constraints section;
   performance (air velocity, vent resonance) is a hint next to the control that changes it.
6. **Clean alignment.** Number cells line up in columns across sections; table headers
   align with their content (numbers → right-aligned headers).
7. **Make differences stand out.** When comparing, dim what's equal and hide rows
   where nothing differs.
8. **Defaults to external dimensions.** Don't offer ext/int toggles; use external.
   Internal values appear only where they're the point (volume breakdown).
9. **Drop features for now rather than half-show them** (e.g. horizontal driver offset
   was removed until it's needed).
10. **Name it as VituixCAD does.** Anything with a direct equivalent in VituixCAD's UI takes
    VituixCAD's name: enclosure types `Closed` and `Bass reflex` (code: `closed`, `bassReflex`),
    never `sealed` or `vented`; the opening is a `Vent`, not a `port`; vent `Length`. Only a
    *direct* equivalent: the app's total vent area is not VituixCAD's per-vent `Area`, so it keeps
    its own name. Applies to labels, messages, code identifiers and docs.
11. **Every arguable rule is replaceable.** Any rule of thumb the solver relies on (clearances,
    "prefer more" limits, …) gets a justified default and a one-line reason, and lives in the
    `RULES` table in `src/core/rules.ts`, not as a hard-coded constant. The user can replace it
    in the Rules card, which is folded by default. Don't ask the user to pick defaults that can be justified.

## 2. Theme and colours

Dark theme only. All colours come from CSS variables in [src/styles.css](../src/styles.css):

| Token | Value | Use |
|---|---|---|
| `--page` | `#0b0b0b` | Page background, depth-map background |
| `--surface` | `#191919` | Cards, top bar |
| `--raised` | `#232323` | Buttons |
| `--field` / `--field-line` | `#111111` / `#3a3a3a` | Inputs |
| `--line` / `--line-soft` | `#2e2e2e` / `#242424` | Card borders / dividers inside cards |
| `--ink` / `--ink-2` | `#efefef` / `#9c9c9c` | Text / secondary text, units, headers |
| `--accent` | `#338ced` | Focus, hover, selection, checkboxes |
| `--good` | `#3ccf55` | "✓ everything fits" |
| `--bad` | `#ff6b5e` | Invalid input border, problems |
| `--warn` | `#e0b341` | Soft warnings (`p.softwarn`, `⚠` prefix): a valid choice with a cost, e.g. a slow search |
| `--mild` | `#7fb359` | A level to notice, not worry about (`.hint-mild`: vent velocity `(medium)`); muted green halfway between `--good` and `--caution` |
| `--caution` | `#aaa55a` | A level one step short of a warning (`.hint-caution`: vent velocity `(medium-high)`); dark olive yellow, darker and less red than `--warn` so it doesn't pop |
| `--missing` | `#b8955a` | A value that can't be shown because an input is missing (`.hint-missing`: `velocity unknown`); muted amber, quieter than `--warn` |
| `--vent` | `#5fd0c0` | Vents in the baffle preview |
| (dimmed) | `#6e6e6e` | Placeholders, values equal in a comparison |

- Depth map uses a sequential **blue ramp** (dark = low, bright = high). Don't introduce
  other hues for magnitudes.
- Markers drawn on top of the ramp must be visible on both its dark and its light end:
  the crosshair is a white-outlined dot filled **dark blue (`#061a3a`)** with a black
  halo, slightly smaller than before (r = 6), outline thickness unchanged.
- Add a new colour as a variable in `:root`, not inline.

## 3. Typography

- System UI font, 14 px base. `h1` 18 px, card titles (`h2`) 15 px.
- Section headings (`h3`, collapsible summaries): 13 px, uppercase, `--ink-2`, slight
  letter spacing.
- Numbers in tables and solved cells use `font-variant-numeric: tabular-nums`.
- Titles show **only the title**: no counts in parentheses (`Drivers`, not
  `Drivers (2)`), no small hint text on title lines.

## 4. Layout

- Three columns: **inputs** (Drivers, Enclosure) | **Constraints** + **Free parameters** |
  **Design** + **Saved designs**. Collapses to 2, then 1 column on narrow screens.
- Everything lives in a `.card` (surface, 1 px border, 8 px radius, 12×14 px padding).
- Leave visible space between unrelated groups inside a card (e.g. between the W, H, D
  rows and the optional constraint rows: a divider).

## 5. Components and patterns

### Numbers and units
- Units go **after** the value cell, never in the label: `[ 250 ] mm`, not
  `Width (mm) [ 250 ]`. Use `NumField`'s `unit` prop, or a separate unit column in tables.
- In tables, units get their own narrow right-most column (`td.unit`), or are dropped
  where the column header makes them obvious (saved-designs dimensions column).
- Numeric inputs are right-aligned, without spinner arrows. Invalid values get a red border, not a message.
- Empty optional fields show a lowercase placeholder that says what empty means:
  `none`, `auto`, `empty`. When empty means "same as another field", the placeholder is
  that field's current value (baffle thickness shows the panel thickness). Don't pre-fill example text (the project name starts empty).

### Forms
- Field names put details in parentheses, drawn dimmed (`#6e6e6e`): `Inner size (each)`,
  `Inner area (total)`, `Side margin (min)`. `Row` and diagram labels split them
  automatically (`LabelText`).
- Label | value | unit rows use the `.form3` grid so value cells align across every
  section of a card.
- A reason shown for an automatic limit sits **under the cell it explains**
  (e.g. "driver depth" under D min), never beside an unrelated cell.

### Collapsibles
- `details.collapsible` — section inside a card, ▸ marker, uppercase summary.
- `details.cardfold` — whole card collapses to just its title (Drivers).
- Use them for set-and-forget parameters; keep primary controls always visible. The Vent section folds too,
  closed by default like the others (the user's choice); while it is folded, its prompts and problems show right
  under the header (`.foldprompts`), so nothing that needs action hides in a fold.
- An always-open section inside a card (Constraints, Free parameters) uses `h3.section`: same divider line above it
  as a collapsible, so every section in the card is separated the same way.
- `details.fold` — small lowercase fold at the end of a section, folded by default; the user opens it.
  `▸ diagram` holds a schematic of what that section's fields measure (`Diagram`); `▸ details` holds
  read-only background as a `table.spec` (what a linked file sets, how the vent velocity was found):
  information that helps checking, not the next decision. Prompts and problems stay visible outside it.
  A row may hold two values of one property (Input: `19.75 V | 50 W`): the first in a narrow column, single values
  spanning both.

### Diagrams
- Fixed schematics, not to scale, so small values stay readable. Each dimension is labelled
  with its field's exact label. Exception: the driver diagram is drawn to that driver's own
  proportions (the outline the solver uses, scaled to fit), so each driver looks like itself;
  until flange, cutout and depth are all entered it shows a typical driver of that shape.
- Leave gaps wide enough to carry their label beside the dimension (Driver side clearance)
  rather than a tiny dimension with a long leader.
- Field ↔ dimension link: hovering or focusing a field lights its dimension in `--accent`;
  hovering a dimension lights the field label. Fields with no dimension aren't linked.
- Reuse the preview's drawing classes (panel, flange, driver body, vent) so colours match
  the Design card. Labels go in a column to the right, with dashed leaders.
- Cut-away views: show only the part that matters (e.g. the bottom of the box for the vent
  length) and let the rest run off the edge, rather than drawing a whole box.
- A field that only acts as a minimum under the current settings is shown dimmed, with
  `(min only)` in its name, and its dimension dashed and faded; the one in force says
  `(sets position)`. A selector that decides this (Driver position) highlights the
  dimension it puts in force.

### Interaction
- Text and number fields **commit on blur or Enter**; Escape reverts to the last committed
  value, and invalid text reverts on blur. Nothing recalculates while typing (use
  `NumField` / `TextField`). Selects, radios, checkboxes and dragging apply immediately.
- Prefer direct manipulation to tiny targets: drag across an area rather than clicking a
  grid of small dots.
- Text fields that have a matching action submit on **Enter** (design name → Save).
- Buttons in the top bar carry a tooltip explaining what they do and what they replace.
- Top bar: Export/Import JSON are grouped at the right. "Open example…" and "Initialize" are not
  file actions: they sit apart at the far right, after that group, as `button.quiet` (text-only, outline
  on hover). Use `button.quiet` for any secondary action that must not read as part of a
  neighbouring button group.
- Destructive actions confirm first. A choice made in a dialog that says what it replaces needs no second confirmation.
- Dialogs: a native `<dialog>` opened with `showModal`, closed by Esc, ✕ or a click outside. For choosing among whole
  things that need a line of explanation each (`Open example…`), not for settings. The button that opens it ends in `…`.

### Sliders and choosers
- A slider or chooser in Free parameters **picks a design**; it never changes the project.
  Moving it re-selects at once (dragging applies immediately). Settings and constraints stay
  in their cards.
- A slider fills its cell; the value sits right-aligned in the next column with its unit.
  Free-parameter sliders (`span.twostate`) show two positions on a card-coloured track: a dark
  grey handle and fill where it was **set**, and a blue fill ending in a blue dot (drawn over the
  handle) where the design **reached**. The dot stops short of the handle when the set value
  doesn't fit. The set position is the picked vent size, else the slider's own last move, until
  something else changes the value.
  A slider over values that aren't evenly spaced (grid sizes, pipes) steps through those values only.
- Discrete options: a segmented chooser (`span.seg` of buttons, the current one `.on`);
  options that don't fit are disabled with `Doesn’t fit this box` as tooltip. More than four
  options: a select with the misfits disabled and marked `(doesn’t fit)`.
- When a picked value can't be kept, the control shows it, with no warning line: a slider's
  handle stays where it was set, short of the blue dot (largest that fits); a picked pipe that
  doesn't fit keeps an accent outline on its dimmed button (`.seg button.picked`), the nearest
  that fits being `.on`. Not in the red diagnosis.

### Tables
- Headers right-aligned over numeric columns; columns line up with fixed widths where
  values are compared row to row (`table.exact`).
- Comparison tables: rows where both designs are equal are dimmed (`tr.same`); rows that
  can't differ meaningfully are hidden (Drivers line when identical).

### Status text
- Plain, lowercase, short: `✓ everything fits` (green), `constraints violated:` (red,
  followed by a list).

## 6. Card-specific decisions

**Top bar** — title, `Name (for export):` field, then Export JSON / Import JSON /
Open example… / Initialize, each with a tooltip. Open example… lists the example projects (`EXAMPLES` in
`src/core/sample.ts`) in a dialog (`dialog.examples`): `Replaces the current inputs. Saved designs are kept.`, then one
button per example with its title, net volume at the right, and under them, dimmed, what it shows; a click opens it.
Initialize loads the blank template in
`src/core/init.ts` (no drivers or constraints, values empty / auto / 0).

**Drivers** — whole card collapsible to its title. One line per driver: `▸` fold, name,
dimmed summary (`cone · Ø 166 · 78 deep`, `box · 95 × 130 · 21.5 deep`: flange width × height), ↑ ↓ ✕. Under
the list, a bare `+` (Add driver; no outline, the folds' colour, a little larger) centred under the `▸` folds. The
fold opens the driver's definition (a new driver opens it): Shape (cone / cylinder / box) · Flange (round / rect.;
its unit column holds a quiet `↻` for a rectangular flange or a box, which turns the driver a quarter
turn: every width and height swapped) · Flange Ø, or Flange width · Flange height · Corner radius (empty: sharp) ·
Cutout Ø · Basket Ø (max inside) (`Body Ø` for a cylinder), or for a box Cutout width · Cutout height · Body width
(max inside) · Body height (max inside) · Mounting depth · Magnet Ø · Magnet depth (cone only) · Displacement.
Switching flange or shape starts the new fields from the old size. Sizes of rectangular parts are width × height
as mounted. The linked diagram is the driver's outline to its own proportions: a side section (rectangular parts
show their height; a cylinder's Body Ø is measured behind the body, keeping the left side for Flange and Cutout),
and above it, for a rectangular flange or a box, a front view (flange with its corners, cutout dashed, the box body
behind it; widths across, heights down). Estimated values are empty fields whose placeholder shows the estimate.
- **Import from datasheet** (collapsible, under the Add driver `+`): one dimmed line on how it works,
  `Copy AI instructions` (copies docs/DRIVER_FILE_INSTRUCTIONS.md) · `Open driver file…` (several files at once), a
  monospace paste box and `Add pasted drivers`. All or nothing: any problem adds no driver and lists every
  problem in the red diagnosis box, worded so it can go straight back to the AI. Success: green
  `✓ added …` plus each file's `notes` as dimmed lines.

**Enclosure** — the enclosure type (Closed / Bass reflex) is a bare dropdown under the title,
left-aligned, followed on the same line (at the far left when linked: the dropdown is hidden) by `Choose .vxe…`
(once chosen, a `button.quiet.filebtn` showing `<file> ▾`, to choose another; a long name ends in `…` and
the full name leads the tooltip, so the line never pushes `link .vxe` away) · `link .vxe` checkbox
(disabled before a file is chosen). Choosing a file turns it on. While it is on, the file sets
type, net volume and vent area, length and number. Their controls are hidden (type dropdown, Net
volume, Number of vents, Vent length, Inner area), and a `▸ details` fold takes their place: a `table.spec` of
what the file sets, one property per row (Driver · Type · Net volume · Vents · Area (per vent, as in
VituixCAD) · Length · End correction · Fb · Input: the voltage and the power to Re in two columns, the unit telling
them apart, as VituixCAD's Eg and Pg). When no driver name contains the file's driver model, a
visible `p.softwarn`: `no driver like “RS270-4” in the driver list (file is for 2 drivers)`. Dimmed one-line prompts
with a button: `Reconnect` (browser restarted; the browser wants a click before reading the
file again), `Choose .vxe…` (no handle to the file here; also after `the example's file, built into the app (it
follows no file on disk).` when an example's linked file is read from the app's own copy), `Re-open` (browsers
that only read a file once). A file that can't be used goes in the red diagnosis box (`can't use <file> (the last
values stay):`). Off: standalone, the same values become editable. Then Net volume (not linked), then sections, each with a diagram
fold. All values have units.
- **Material** (collapsible): Panel thickness · Baffle thickness (empty = panel thickness) · Vent wall (rectangular)
  (bass reflex; empty = panel thickness; round vents are pipes with a wall of their own) · Bracing allowance (`% of net` / `L`). The vent wall is drawn in the
  Vent diagram.
- **Vent** (bass reflex only; `details.collapsible`, closed by default): one section for everything that sets the vent's dimensions, the vent itself first, then its sizing.
  Number of vents (auto / 1 / 2; also
  when linked: the count to build, each on the tuning curve; follows the file when it is first
  chosen; 2 or auto adds a full-width `p.softwarn` about the slow search) ·
  Location (auto / front / rear) · Arrangement (2 vents) (auto / side by side / stacked;
  hidden when the count is 1) · Length (tooltip: incl. panel) · Shape (round / rect. / slot; no
  auto) · Inner area (total) `cm²` · `Max squeeze (long : short)` `[4] : 1` (rectangular only) · Flare radius
  (`mm`, both ends, placeholder `0` = sharp; disabled for a slot, tooltip `Not supported for slots`; the Vent diagram
  draws it in both views: the opening's outer edge in the front view, the roundover at the baffle face and the flare
  at the inner end in the side section, each with a `Flare radius` dimension; a rectangular tube's side section has a
  thicker wall, its inner edge rounded over instead of flared outward).
  A slot is one vent across the whole inside width, along the bottom panel (else the top): Number of vents
  shows 1, disabled, and Arrangement is hidden; the Vent diagram draws it under its shelf. Count, location and arrangement default to `auto`; their tooltips say how auto
  chooses. Front vents may sit anywhere on the baffle (also beside a driver); a front
  pair may also sit apart (different row and column), which only `auto` allows. A
  rectangular tube may use a panel as one airway wall (no option for it; the solver
  picks it like any other shape). Manual vents also have End correction `× Ø` (VituixCAD's
  name; a linked file sets it).
  Sizing, in the same section under those rows, 14 px apart from them (`.ventsizing`; no heading of its own): when linked, first a `div.filerow`
  line `Driver data (VituixCAD):` · `Choose VituixCAD_Drivers.txt…` (once chosen, a `button.quiet.filebtn`
  `<file> ▾`; a file button is too wide for the value column, so it isn't a form row; with an example's built-in
  file, a muted `built-in, the examples' drivers only` before the choose button). Then
  VmaxR (VituixCAD) `m/s` (a plain `span.readout` with the computed peak when the vent model applies, else the
  field) · Vent size (Fb locked) (as set / free). Below them, only what needs action, as dimmed notes: prompts
  for the driver database (choose it, `Reconnect`, or `No vent model: <why>. Type VmaxR from VituixCAD.`),
  a stale or missing VmaxR, and why a free size fell back. Then a `▸ details` fold, and under it the `▸ diagram` fold (the Vent diagram). The `▸ details` fold (`table.spec.wide`): the vent
  model's Peak and In band (`19 m/s at 36.4 Hz`) and f3; the free range as Area (free) · Length (free) · Air
  velocity (free) · f₁ (free), and Pipes (round). The vent as set is not repeated (it is in the file's details,
  or the fields above), nor the built vent's velocity and f₁ (hints at the Vent size slider).
  A database that can't be read goes in the red diagnosis box. Why
  nothing can be tried goes in a red `div.diagnosis`. There are no velocity or resonance limits
  here: the free range comes from the Rules, and both values are hints next to the Vent size
  slider. Definitions: docs/VENT_REQUIREMENTS.md.
- **Baffle layout** (collapsible): Symmetric (first; a checkbox in the value column: whole design, every element
  on the centre line or in a mirrored pair) · Driver position (it decides which margin is in force) · Top margin · one `Driver flange gap (A – B)` per
  neighbouring pair, named after the two drivers (exact; the value stays with the pair when
  the order flips) · Vent and driver gap (min) (bass reflex; tube outside to flange, 0 = may
  touch) · Bottom margin (min only) · Side margin (min); then, below a divider (`.formsep`: they are
  clearances inside the box, not baffle spacing), Driver side (min) (free space around
  each basket inside the box) · Vent side (min) (bass reflex; optional, placeholder 0 = may
  touch; a tube using a panel as its wall is exempt on that side). Driver position: top /
  centre / auto; centre with a front slot centres the drivers on the baffle above the slot (its opening and
  the panel edge are not baffle space); auto: the drivers may sit anywhere between the margins, set per design in Free
  parameters. The top margin says `(sets position)` in top mode and `(min only)` otherwise.
  Side clearances are plain minimums: more space is not preferred. There is no separate
  Clearances section; the back clearances are hard minimums in Rules, and the Design card's
  side view shows what a design gets.
  Its diagram: one front view of the whole baffle (drivers, and the vents for a bass reflex)
  carrying every front-view gap, plus a side section with Driver side (min) and, for a bass reflex, a vent
  tube below the driver with Vent side (min). Each gap is drawn at least 28
  units tall whatever its value, and the view uses `svg.schematic.tall` (more height) so it
  doesn't shrink.

Vent fields that are spacing live with the other spacing (Baffle layout), not in the Vent
section.

**Rules** — last card of the inputs column, `details.card.cardfold`, closed by default; the
title shows a dimmed `n changed` when any rule is set. One row per rule from `RULES`
(Search step, Driver back (min), Vent back (min), Vent air velocity (max), Vent air velocity (ideal), Vent velocity
in band, Vent velocity slope below f3): an empty field whose placeholder is the
default (empty = default), the reason as its tooltip, unit in the unit column. A toggle rule (`kind: 'toggle'`) is
a checkbox in the value column, the reason as its tooltip; set back to its default it counts as unchanged. A rule
that only acts while a toggle is on (`needs`) has its label dimmed (`inactive`) while it is off. Under the rows, a `▸ standard pipes (round vents)` fold holds the
pipe table as text in a `textarea.paste` (one `outer Ø × wall` per line, then its bends after `|`, `#` comments; the default table shown in
full, so it can be edited), applied on blur; a muted count and Ø range under it, lines that aren't a pipe in a
`diagnosis` box, and a quiet `Default pipes` once it is changed (it counts as one change). A quiet `Reset rules`
appears when any of them is changed, and resets the pipes too.

**Constraints** and **Free parameters** — two cards in the middle column, each titled by its own name (`h2`; there
is no Dimensions card: they decide more than the dimensions). Constraints: first the design's status, the one
place that says whether it fits (`DesignStatus`): ✓ everything fits, else one red box, `Nothing fits.` with the
search's diagnosis when no design fits at all, else `constraints violated:` with what the selected design breaks
(vent problems included). Then the rows. The search step is a rule, in the Rules card. Constraints are design decisions; there are no
performance goals: the Vent size row in Free parameters shows air velocity and f₁ as hints.
- **Constraints** (the card): first three fixed rows, Width · Height · Depth (external;
  always there, no ✕), in the same row style and columns as the optional constraints:
  checkbox (on/off; off = free) · bold name · mode (`=` / minimize / maximize) · value `mm`
  (`=` only; placeholder = the automatic minimum) · dimmed `≥ 308 mm, driver flange` (the
  automatic minimum and its source; reason as tooltip). Choosing a mode or entering a value
  switches the row on. `=` fixes the dimension in the search; minimize / maximize apply in W, H,
  D order, before the optional rows. There are no min / max ranges. Then, below a divider
  (`.optrows`), the optional constraints, one
  row per constraint: checkbox (on/off) · quantity (Bottom area / Baffle area / Inner ratio /
  Tweeter height / Tweeter to top / Tweeter to side; tooltips say what each measures) · mode
  (`=` / minimize / maximize; the inner ratio reads `closest to` + a ratio select) · value with
  unit (`=` only) · ✕; a `+ add constraint` button below, which adds a row switched off (set it up, then tick it). `=` on the tweeter height or a
  tweeter distance fixes that dimension exactly (no grid rounding); with Driver position auto the
  tweeter height and tweeter to top set where the drivers sit instead (minimize / maximize put
  them at the bottom or the top); minimize / maximize apply
  in list order, each keeping the nearest-to-best of what is left. A switched-off row is
  dimmed.
- **Free parameters** (the card): every degree of freedom of the selected design, as in a
  fully constrained CAD sketch. A dimmed line under the title: `n free: width, vent size, …`, or a
  green `✓ fully constrained`. Then one row per DOF in a `name | control | value` grid
  (`.freedoms`): Width · Height · Depth · Driver position (fixed by the setting; with auto,
  two sliders, Tweeter height and Tweeter to top, over the one DOF: moving one moves the other,
  and the summary counts them once as `driver position`), then for a bass reflex Vent size · Number of vents ·
  Location · Arrangement (2 vents) · Squeeze (rectangular; a slot: `fixed: slot: the inside width`) · Fold (`straight | 90° | U-turn`, the
  bends that don't fit dimmed; the solver picks the least that fits) · Bend (a folded round vent: `short | long`, radius and
  loss as tooltip, the solver picks long where it fits; a pipe without one: `fixed: no standard long bend for Ø125`) · Vent height (a slider,
  box bottom to the vent centre (a folded vent: its opening's centre), over the heights between the bottom and top panels: the vent goes as near as it fits,
  the blue dot showing where; a slot: `fixed: slot: along the bottom panel`; when the vent sits off the centre line and
  its mirror image is just as good, a **Right** checkbox right of the slider moves it to the right). A DOF that
  something else decides has a dimmed name and `fixed: <what>` in the control cell (`fixed:` is a hanging label:
a reason that wraps lines up with its own first line) (the `=`
  constraint such as `Height = 1000`, the filter step that left one value such as `Width: minimize` or
  `Baffle area: minimize`, the Enclosure-card setting, or the automatic rule); the dimension
  solved from the volume says `from the volume`. Free box dimensions get a slider over the
  sizes the constraints keep (picks the nearest such design); Vent size a slider along the
  tuning curve over the free range (continuous); for a round vent of free size a segmented chooser instead, one button per
  standard pipe in the velocity range (`Ø90 | Ø110 | Ø125`, smallest first; src/core/pipes.ts),
  pipes that don't fit the box dimmed and disabled, each with area, length, velocity and f₁ as
  tooltip. Under the control a dimmed line of hints in two fixed
  columns (`.sizehints`, tabular figures, so nothing shifts while dragging): `17.2 m/s peak (low)` |
  `f₁ 529 Hz`; the velocity says which one it is: `peak` (over all frequencies, VituixCAD's VmaxR) or
  `in band` (the vent model with Rules: Vent velocity in band). The vent's section and length are not repeated
  here: they are in the Design card. The level in brackets is green for low
  (≤ 20 m/s), muted green for medium (≤ 25, `.hint-mild`), dark olive yellow for medium-high (≤ 30, `.hint-caution`), amber for high (≤ 40), red for
  extreme above it (`velocityUse`; fixed levels, not the Rules); tooltips explain
  velocity and f₁. Auto vent settings get a segmented chooser. Vent rows appear only when a
  vent fits.
  There is no results list: when the designs the constraints keep change and the selected one
  is no longer among them, the selection moves to the nearest kept design.

**Design** — a read-only summary of the selected design; it has no controls (the design is
picked in Free parameters). Results are property tables (`table.spec`: fixed label column,
values with units), never run-on strings whose spacing shifts. Under a **Box measurements** heading (plain `h3`,
right under the title): dimension table: dimension | Internal (muted) | External (mm), then a `▸ volume` fold
(`details.fold`) with the volume breakdown; collapsed it reads gross · net; bass reflex adds a `+ Vent(s)` row.
Volumes show at most 2 decimals (litres): fixed 2 in the breakdown, so the column aligns; rounded, without trailing zeros, in Saved designs.
Its status (✓ or what doesn't fit) is at the top of the Constraints card, not repeated here; saving needs ✓. A fitting vent gets a **Vent measurements** section (`h3.section`), a table with one row each: Location · Vents (2:
`2, side by side`) · Section (`Ø 109 mm`, `64 × 100 mm`, `Ø110 pipe, inner Ø 104.6 mm`) · Area
(`2 × 42.9 cm²`) · Length (the length to build; with flared ends a dimmed `incl. flares, 2 × 20 mm` after it (the flare radii, panel face and inner end; `20 + 6 mm` when a rectangular tube's inner end is rounded less), the
reason as the row's tooltip, and beyond the computed range a `.softwarn` line under it, `flare beyond the computed
range: approximate`; a folded vent: a dimmed `along the centre line, incl. 39 mm for the turn` after it (a pipe bend: through its arc) and, beyond the computed range,
`fold beyond the computed range: approximate`) · Fold (folded vents only: `90° up` or `U-turn left`, dimmed `legs 270 + 90 mm`,
a U-turn with `, 43 mm across` and, rectangular, `, turn gap 40 mm`, and a dimmed line under it, `bends add flow loss (more compression and noise at high level
than VituixCAD shows)`, the loss as its tooltip; a round vent: `90° up, long bend (R 220 mm)`, and with long bends `long bends add little flow
loss`) · Pipes (folded round vents: the pieces to cut, `94 + 44 mm`, dimmed `leg 1, leg 2`, and dimmed lines for a plain end to cut,
the 87° of drain bends or gluing) · Against (a tube using a panel as a wall). Under the table, when the stroke is known, a
`▸ details` fold (`table.spec.wide`, background, not the next decision): Stroke `172 mm` · Jet forms (estimate)
`at the set input` / `above 9.8 V` · Jet reaches (estimate) `back panel, above 29 V` (or `front panel`, `top panel`, `driver`);
tooltips say what each is and that the jet is unverified. Right under it, only when a free size or the count
differs from the vent as set, a `▸ equivalents in VituixCAD` fold (dimmed `(to get same Fb and air velocity)` after
the label, `table.spec.wide`): Vents · Area (per vent) · Length (cm), what to enter in VituixCAD to check it. Air
velocity and f₁ are not repeated here: they are hints at the Vent size control.
Baffle preview has no heading and no `front` / `side` labels; front vents are drawn solid, rear vents
dashed (hidden behind the baffle), tubes show in the side section. A flared vent shows its opening's outer edge
in the front view (an outline, the airway's size + 2 × the radius) and, in the side section, its airway rounded over
at the panel face and flared at the inner end (a rectangular tube: its wall's inner edge rounded over; rear vents
mirrored). A folded vent shows leg 1 in the front view and leg 2 dashed behind it; its side section draws
the bend in full when it turns up or down, and the depth it takes when it turns sideways (without flares). Pipe bends
are drawn with their arcs and sockets, the sockets dashed in the front view. A tube against a panel
draws its airway flush with that panel (no wall there); a slot spans the inside width. The Vent table's Section
reads `slot, W × H mm` and Against `bottom and side panels`. The side section dimensions the free
space behind the deepest driver and at the vent's inner end (thin line with end ticks, value
above; tooltip says which). Its margins, the gap between the views and label offsets are fixed in screen pixels,
so any box fits 420 × 380 px; in a narrower card the whole drawing shrinks (`svg.baffle.fit`), never overflows.

**Saved designs** — empty on the first visit (the examples have none). Headers aligned with content, extra room between dimensions and
net volume, no units in the dimensions column. Saved designs are locked: Load opens one
read-only (the inputs, the dimension picker and the Design card are disabled, the picker is
dimmed), with a bar above the Design card: `viewing saved design <name> (read-only)` ·
`Edit a copy` (makes the open enclosure editable; the saved design stays). A design saved
from a `.vxe` keeps the values, not the link.

**Compare** — external dimensions only; no internal dimensions, internal or external
volume lines; units in their own right-most column; equal values dimmed. `Vent` row
(location, arrangement, size, or `closed`) is hidden when identical.

## 7. Checklist for new UI

- [ ] Would a first-time user understand every label without asking?
- [ ] Is any number here already shown elsewhere? Remove it.
- [ ] Units after the value, not in the label?
- [ ] Number cells aligned with their neighbours; numeric headers right-aligned?
- [ ] Set-and-forget settings collapsible?
- [ ] Colours from CSS variables; readable on the dark background?
- [ ] Titles without counts or hint text?
- [ ] Enter submits where there's an obvious action?
- [ ] Named as in VituixCAD where it has a direct equivalent (`Closed`, `Bass reflex`, `Vent`, `Length`)?
- [ ] New dimensional field? Add it to its section's diagram and link it.
