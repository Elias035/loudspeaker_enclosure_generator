/**
 * A vent tube in side section, as SVG paths: the mounting panel's face at x = 0, the inner end at x = L, with the
 * flare radius at both ends. `yo` / `yb`: the tube's outside and airway edge on top, `yb2` / `yo2` below (a side
 * without a tube wall, against a panel, has yo = yb). The opening at the face is rounded over on every side (onto
 * the panel's edge where the tube has no wall). The inner end, only where there is a wall: `cut` (rectangular tube),
 * the wall's edge rounded over, no more than its thickness; else the wall flares outward.
 * Draw a rear vent mirrored (face at the back).
 */
export function flaredTube(
  L: number,
  yo: number,
  yb: number,
  yb2: number,
  yo2: number,
  r: number,
  cut = false,
): { tube: string; bore: string } {
  const inner = (wall: number) => (wall > 1e-6 ? (cut ? Math.min(r, wall) : r) : 0);
  const rt = inner(yb - yo);
  const rb = inner(yo2 - yb2);
  const arc = (rr: number, x: number, y: number) => (rr > 0 ? `A ${rr} ${rr} 0 0 0 ${x} ${y}` : `L ${x} ${y}`);
  const tube = cut
    ? `M 0 ${yo} H ${L} V ${yo2} H 0 Z`
    : `M 0 ${yo} H ${L - rt} ${arc(rt, L, yo - rt)} V ${yo2 + rb} ${arc(rb, L - rb, yo2)} H 0 Z`;
  const bore =
    `M 0 ${yb - r} ${arc(r, r, yb)} H ${L - rt} ${arc(rt, L, yb - rt)} ` +
    `V ${yb2 + rb} ${arc(rb, L - rb, yb2)} H ${r} ${arc(r, 0, yb2 + r)} Z`;
  return { tube, bore };
}

/**
 * A tube folded once (a U-turn), in side section, as SVG paths: the mounting panel's face at x = 0. In y: leg 1's
 * airway from `n1` (its edge towards leg 2) to `f1`, its outside from `on1` to `of1`; leg 2's airway is `d` from leg 1's
 * (signed), its outside from `on2` (towards leg 1) to `of2`. In x: `in` where the solid between the legs ends, `tip`
 * where the airway turns on the inside, `end` its far end, `out` the outside's, `open` leg 2's opening. Drawn sharp.
 */
export function foldedTube(
  y: { n1: number; f1: number; on1: number; of1: number; d: number; on2: number; of2: number },
  x: { in: number; tip: number; end: number; out: number; open: number },
): { tube: string; bore: string } {
  const tube = `M 0 ${y.on1} H ${x.in} V ${y.on2} H ${x.open} V ${y.of2} H ${x.out} V ${y.of1} H 0 Z`;
  const bore = `M 0 ${y.n1} H ${x.tip} V ${y.f1 + y.d} H ${x.open} V ${y.n1 + y.d} H ${x.end} V ${y.f1} H 0 Z`;
  return { tube, bore };
}

/**
 * A tube with one 90° bend, in side section through both legs: the mounting panel's face at x = 0. In y: leg 1's near
 * edges (towards leg 2) and far edges, outside (`on`, `of`) and airway (`n`, `f`), and leg 2's opening `end`. In x:
 * leg 2's outside from `o0` to `o1`, its airway from `a0` to `a1`. Drawn sharp.
 */
export function bentTube(
  y: { on: number; of: number; n: number; f: number; end: number },
  x: { o0: number; o1: number; a0: number; a1: number },
): { tube: string; bore: string } {
  return {
    tube: `M 0 ${y.of} H ${x.o1} V ${y.end} H ${x.o0} V ${y.on} H 0 Z`,
    bore: `M 0 ${y.f} H ${x.a1} V ${y.end} H ${x.a0} V ${y.n} H 0 Z`,
  };
}
