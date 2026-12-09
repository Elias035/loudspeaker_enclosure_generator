# Automatic vent sizing along the VituixCAD tuning curve, plus overridable rules

## Status (2026-12-09): proof of concept implemented
Built from the user's scratchpad brief (vent requirements: velocity at max output, resonance, fit;
all must pass). Definitions and formulas: docs/VENT_REQUIREMENTS.md. Code: src/core/ventTuning.ts,
src/ui/VentRequirements.tsx. Differences from the plan below:
- Max air velocity is a per-design requirement (user input, 15–40 m/s by use case), not a rule.
  Only the ideal velocity (15 m/s) is a rule (`ventVelocityIdeal`).
- Min vent resonance is a hard requirement; no soft "ideal resonance".
- Auto sizing works for linked and manual vents alike (`vent.sizing`: as set / auto). The
  reference is the vent as set; k and the input voltage are stored in `vent` (`endCorrection`,
  `inputV`), not in `basis.tuning`.
- VmaxR is stored with the vent/volume/input it was read for (`vent.velocityRef`); it is ignored
  when they change, and rescaled when only the input voltage changes.
- 5 sizes, largest first; velocity above the ideal is a built-in soft goal.
- Follow-up (same day, user review): ideal velocity 17.2 m/s (VituixCAD's turbulence warning);
  min resonance shown as the length bound it sets; VmaxR also goes stale on any acoustic change
  in the linked .vxe (signature); Number of vents is free while linked (`refCount` holds the
  file's count; every count gets its length on the curve). Storage version 10.
- Not done: new goal quantities, separate area/length/velocity rows in compare (one combined row).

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
  input. Ideal 15 m/s, max 35 m/s (rules).
- Count: auto (1 or 2) is allowed again while linked; each count gets its own length on the curve.

## 2. Tuning curve (`src/core/vxeFile.ts` / `vent.ts`)
- From the linked file: K = (L₀ + k·D₁₀)/S₀ (total area), and k.
  `lengthOnCurve(S, N) = K·S − k·√(4S/(Nπ))`.
- Store with the basis: `Project.basis.tuning = { K, k, refAreaCm2 }`, written when the file is
  applied, so saved designs and solves need no file.
- Pipe resonance f₁ = c / (2·(L + k·D₁)), c = 343 m/s. Velocity v = v_file · S_file / S.

## 3. Vent inputs while linked (`src/ui/ProjectForm.tsx`)
- Shown: Number of vents (auto / 1 / 2), plus new fields:
  - VituixCAD peak velocity `m/s` (optional; v_file at max input);
  - Pipe resonance, min acceptable `Hz` (optional, hard limit);
  - Pipe resonance, ideal `Hz` (optional, soft).
- New rules (Rules card): `ventVelocityIdeal` 15 m/s (soft: below it no gain), `ventVelocityMax`
  35 m/s (hard). Replace the old "Allowed velocity" field and `ventAreaSpan`.
- Area range from the velocity: S_min = S_file·v_file/35 (at max velocity),
  S_max = S_file·v_file/15 (at ideal velocity; a larger area only costs length, displacement and
  f₁), capped by the f₁ hard limit.
- No v_file entered: no auto sizing; the file's vent is kept.
- Area and length stay hidden (auto). Shape, location, arrangement, wall and squeeze stay.
- Standalone (unlinked): manual area and length as now, no auto sizing.

## 4. Solver (`src/core/vent.ts`, `solver.ts`, `goals.ts`)
- `ventConfigs`: when linked, about 8 log-spaced area candidates in [S_min, S_max] × counts; each
  config carries area, length, f₁ and velocity (null when no data). `ventKey` includes the area.
  Shape candidates come from `ventShapes` at each area.
- Hard limits: back gap ≥ `ventBackMin` (replaces `endGap`); f₁ ≥ min acceptable (filters
  candidates); velocity ≤ `ventVelocityMax` (filters, via S_min).
- Soft (in `builtinDeficits`): back gap below `ventBackIdeal`, f₁ below ideal, velocity above
  `ventVelocityIdeal` (deficit = v − ideal, 0 at or below ideal).
- New goal quantities: `ventVelocity` (min), `pipeRes` (max), `ventArea` (max).
- Check performance: feasibleSet on the example project before/after. If it is over about 2×,
  cut the candidates to 5.

## 5. Output
- Design card vent line: `front, 1 × Ø 102 × 214 mm, 18 m/s, f₁ 760 Hz, 120 mm clearance at end`.
- Below it, dimmed: `check in VituixCAD: 1 vent, 81.7 cm², 21.4 cm → same Fb`.
- Saved designs and compare: area, length, velocity, f₁ rows.

## 6. Docs
- STYLE_GUIDE: the vent inputs while linked; new rules in the Rules card.
- WISHLIST: remove the vent-size goal item (done).
- Storage version 9.

## Verification
- Unit tests:
  - curve: 1 × 64 cm² / 156 mm ↔ 2 × 64 cm² / 378.08 mm;
  - f₁ (c = 343 m/s);
  - velocity scaling; area range from v_file, 15 and 35 m/s;
  - solver picks only areas in [S_min, S_max] that satisfy the f₁ and velocity limits.
- `npx vitest run`, `npx tsc -b`.
- Manual: link a sample, enter a velocity and limits, then enter the chosen vent in VituixCAD →
  same Fb, and the velocity graph matches.
