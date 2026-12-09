# Automatic vent sizing along the VituixCAD tuning curve: what's left

Done and removed from this plan (2026-12-09): Rules card, tuning curve, vent requirements (velocity,
resonance, fit), auto vent size, vent count while linked, design-card output, docs, storage
version 10. How it works: docs/VENT_REQUIREMENTS.md. Code: src/core/ventTuning.ts,
src/ui/VentRequirements.tsx.

## Open
- Goal quantities for the Goals list: `ventVelocity` (min), `pipeRes` (max), `ventArea` (max).
- Saved designs, compare: separate area, length, velocity and f₁ rows (now one combined
  *Vent air velocity / resonance* row).
- Review: auto size prefers the largest vent that fits (slowest); a smaller one is listed only for
  more free space at the tube end. Keep, or let the goals decide?
- Manual check: link a sample, enter VmaxR and limits, enter the vent the design card suggests in
  VituixCAD → same Fb, and VmaxR as predicted (VmaxR · S_ref / S).

Related wishlist items: choosing Min vent resonance, faster two-vent placement, flared vents.
