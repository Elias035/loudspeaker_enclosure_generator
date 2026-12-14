/**
 * A vent tube in side section, as SVG paths: the mounting panel's face at x = 0, the inner end at x = L, with the
 * flare radius at both ends. `yo` / `yb`: the tube's outside and airway edge on top, `yb2` / `yo2` below (a side
 * without a tube wall, against a panel, has yo = yb). The opening at the face is rounded over on every side (onto
 * the panel's edge where the tube has no wall); the inner end flares outward only where there is a wall.
 * Draw a rear vent mirrored (face at the back).
 */
export function flaredTube(L: number, yo: number, yb: number, yb2: number, yo2: number, r: number): { tube: string; bore: string } {
  const rt = yb - yo > 1e-6 ? r : 0;
  const rb = yo2 - yb2 > 1e-6 ? r : 0;
  const arc = (rr: number, x: number, y: number) => (rr > 0 ? `A ${rr} ${rr} 0 0 0 ${x} ${y}` : `L ${x} ${y}`);
  const tube = `M 0 ${yo} H ${L - rt} ${arc(rt, L, yo - rt)} V ${yo2 + rb} ${arc(rb, L - rb, yo2)} H 0 Z`;
  const bore =
    `M 0 ${yb - r} ${arc(r, r, yb)} H ${L - rt} ${arc(rt, L, yb - rt)} ` +
    `V ${yb2 + rb} ${arc(rb, L - rb, yb2)} H ${r} ${arc(r, 0, yb2 + r)} Z`;
  return { tube, bore };
}
