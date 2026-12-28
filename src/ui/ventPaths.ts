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
 * A rectangular tube folded once around a divider (a U-turn), in side section, as SVG paths: the mounting panel's face
 * at x = 0. In y: leg 1's airway from `n1` (its edge towards leg 2) to `f1`, the divider's far side at `on` and leg 1's
 * outside at `of1`; leg 2's airway is `d` from leg 1's (signed), its outside at `of2`. In x: `tip` where the divider
 * ends, `end` the airway's far end, `out` the outside's, `open` leg 2's opening. Drawn sharp.
 */
export function foldedTube(
  y: { n1: number; f1: number; on: number; of1: number; d: number; of2: number },
  x: { tip: number; end: number; out: number; open: number },
): { tube: string; bore: string } {
  const tube = `M 0 ${y.on} H ${x.tip} H ${x.open} V ${y.of2} H ${x.out} V ${y.of1} H 0 Z`;
  const bore = `M 0 ${y.n1} H ${x.tip} V ${y.f1 + y.d} H ${x.open} V ${y.n1 + y.d} H ${x.end} V ${y.f1} H 0 Z`;
  return { tube, bore };
}

/**
 * A pipe of radius `r` through one pipe bend, or two for a U-turn (`d`: how far apart its legs are), in side section
 * through both legs, as an SVG path: the mounting panel's face at x = 0, leg 1's axis at y = `c`, leg 2 towards `s`
 * (1 down, −1 up). In x: the corner point at `corner`; `R` the bend's centre line radius; `leg2` from the (second) corner
 * point to the opening. Ends drawn sharp.
 */
export function pipePath(r: number, c: number, s: 1 | -1, corner: number, R: number, leg2: number, d?: number): string {
  const y = (u: number) => c + s * u;
  const [out, back] = s > 0 ? [1, 0] : [0, 1];
  const start = corner - R;
  const arc = (rr: number, sweep: number, x: number, u: number) => `A ${rr} ${rr} 0 0 ${sweep} ${x} ${y(u)}`;
  const far = `M 0 ${y(-r)} H ${start} ${arc(R + r, out, corner + r, R)}`;
  const near = `${arc(R - r, back, start, r)} H 0 Z`;
  if (d === undefined) return `${far} V ${y(leg2)} H ${corner - r} V ${y(R)} ${near}`;
  return (
    `${far} V ${y(d - R)} ${arc(R + r, out, start, d + r)} H ${corner - leg2} V ${y(d - r)} H ${start} ` +
    `${arc(R - r, back, corner - r, d - R)} V ${y(R)} ${near}`
  );
}

/**
 * A rectangular tube with one 90° bend, in side section through both legs: the mounting panel's face at x = 0. In y: leg 1's near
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
