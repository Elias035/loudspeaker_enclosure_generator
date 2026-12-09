# Automatic vent sizing along the VituixCAD tuning curve, plus overridable rules

## Context
With "link .vxe" the file fixes one vent. In VituixCAD's model, every vent with the same
(L + k·D₁)/(N·S₁) gives the identical response (verified to 9 digits; the loss Qs don't depend on
vent size). So the app can choose the vent size itself. It trades velocity (bigger is better)
against pipe resonance, back clearance and displacement (smaller is better).

New general design principle from the user, for this and all future work: **every arguable rule
gets a justified default, and the user can replace it in a "Rules" menu hidden by default.**
Save this as a feedback memory and add it to docs/STYLE_GUIDE.md.

## Decisions
- Velocity: the user enters the peak vent velocity VituixCAD shows for the file's vent at max
  input, and the allowed velocity.
- Back clearance: physics defaults (min ¼ Ø, ideal 1 Ø), replaceable as rules.
- Count: auto (1 or 2) is allowed again while linked; each count gets its own length on the curve.
- Speed of sound: a rule, set via air temperature (default 20 °C → 343 m/s).

## 1. Rules (new `src/core/rules.ts`)
- `RULES`: one entry per rule: id, label, unit, default, a one-line justification and min/max.
  Initial rules:
  | rule | default | why |
  |---|---|---|
  | `airTempC` | 20 °C | c = 331.3·√(1 + T/273.15); room temperature |
  | `ventBackMin` | 0.25 × Ø | the end opening (perimeter × gap) is as large as the tube: gap ≥ D_h/4 |
  | `ventBackIdeal` | 1 × Ø | VituixCAD's end correction assumes free space; nearer walls lower Fb |
  | `driverBackIdeal` | 100 mm | existing `DRIVER_BACK_SATURATION` (goals.ts), now replaceable |
  | `ventAreaSpan` | 4 × | without velocity data: search from the file's area up to 4×; the velocity is then ¼ |
- `Project.rules: Partial<Record<RuleId, number>>` (empty = all defaults); `rule(p, id)` returns
  the value. D_h = 4A/P (round: Ø). "× Ø" means the equal-area Ø.
- Replaces `VENT_BACK_SATURATION`, `ventEndGap` / `ventSquareSide`-based limits in `src/core/vent.ts`
  and `DRIVER_BACK_SATURATION` in `src/core/goals.ts`.
- UI: a `Rules` collapsible at the bottom of the inputs column, closed by default. One row per rule
  with an empty field whose placeholder shows the default (same pattern as Baffle thickness), the
  justification as a tooltip, and a dimmed `n rules changed` in the summary when any is set.

## 2. Tuning curve (`src/core/vxeFile.ts` / `vent.ts`)
- From the linked file: K = (L₀ + k·D₁₀)/S₀ (total area), and k.
  `lengthOnCurve(S, N) = K·S − k·√(4S/(Nπ))`.
- Store with the basis: `Project.basis.tuning = { K, k, refAreaCm2 }`, written when the file is
  applied, so saved designs and solves need no file.
- Pipe resonance f₁ = c / (2·(L + k·D₁)). Velocity v = v_file · S_file / S.

## 3. Vent inputs while linked (`src/ui/ProjectForm.tsx`)
- Shown: Number of vents (auto / 1 / 2), plus new fields:
  - VituixCAD peak velocity `m/s` (optional);
  - Allowed velocity `m/s` (default 25; tooltip: 15–35 depending on use);
  - Pipe resonance, min acceptable `Hz` (optional, hard limit);
  - Pipe resonance, ideal `Hz` (optional, soft).
- Area range: S_min = S_file·v_file/v_allowed when the velocity is given, otherwise S_file.
  S_max = S_min × `ventAreaSpan`, capped by the f₁ hard limit.
- Area and length stay hidden (auto). Shape, location, arrangement, wall and squeeze stay.
- Standalone (unlinked): manual area and length as now, no auto sizing.

## 4. Solver (`src/core/vent.ts`, `solver.ts`, `goals.ts`)
- `ventConfigs`: when linked, about 8 log-spaced area candidates in [S_min, S_max] × counts; each
  config carries area, length, f₁ and velocity (null when no data). `ventKey` includes the area.
  Shape candidates come from `ventShapes` at each area.
- Hard limits: back gap ≥ `ventBackMin` (replaces `endGap`); f₁ ≥ min acceptable (filters
  candidates); velocity ≤ allowed (filters, via S_min).
- Soft (in `builtinDeficits`): back gap below `ventBackIdeal`, f₁ below ideal, velocity (lower is
  better, normalised by allowed).
- New goal quantities: `ventVelocity` (min), `pipeRes` (max), `ventArea` (max).
- Check performance: feasibleSet on the example project before/after. If it is over about 2×,
  cut the candidates to 5.

## 5. Output
- Design card vent line: `front, 1 × Ø 102 × 214 mm, 18 m/s, f₁ 760 Hz, 120 mm clearance at end`.
- Below it, dimmed: `check in VituixCAD: 1 vent, 81.7 cm², 21.4 cm → same Fb`.
- Saved designs and compare: area, length, velocity, f₁ rows.

## 6. Docs
- STYLE_GUIDE: the rules principle (section 2) and the Rules card; the vent inputs while linked.
- WISHLIST: remove the vent-size goal item and the back-clearance item (both done).
- Storage version 7.

## Verification
- Unit tests:
  - curve: 1 × 64 cm² / 156 mm ↔ 2 × 64 cm² / 378.08 mm;
  - f₁ and c(T);
  - velocity scaling;
  - D_h for round and rect;
  - rule override changes the limits;
  - solver picks only areas in [S_min, S_max] that satisfy the f₁ and velocity limits.
- `npx vitest run`, `npx tsc -b`.
- Manual: link a sample, enter a velocity and limits, then enter the chosen vent in VituixCAD →
  same Fb, and the velocity graph matches.
