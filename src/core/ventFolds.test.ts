import { describe, expect, it } from 'vitest';
import { exactSolve, feasibleSet, internalLitres, pickPartFits } from './solver';
import { defaultVent } from './sample';
import { driverPositions } from './layout';
import { atWidth, chooseVent, placeVent, ventConfigs, ventDisplacementAt, ventEndGap, type VentConfig } from './vent';
import { freedoms, pickOf } from './freedoms';
import { roundedEndsLength } from './ventEnds';
import { bendDeltaL } from './ventFold';
import { boxesOverlap, leg2Socket, placedLegs, solidParts } from './ventLegs';
import { facedPanel } from './ventJet';
import { bendText, describeVent, pipePieces } from '../ui/ventText';
import { builtLength } from './pipes';
import type { Dims, Project, VentPlacement, VentSpec } from './types';

/** Ø 50 mm, cm². */
const A50 = (Math.PI * 625) / 100;

/** Inner Ø 50, with a short bend only; `LONG`: a long one too. */
const PIPE = '56 × 3 | short 30, 64 × 36, 60';
const LONG = `${PIPE} | long 112, 68 × 35`;
/** Centre line saved by a bend's arc against its corner point, per mm of radius. */
const ARC = 2 - Math.PI / 2;
const SHORT_DL = -bendDeltaL({ kind: 'elbow', dia: 50, angle: 90, radius: 30 }).dL;
const ring = (socket: number, depth: number) => (Math.PI / 4) * (socket ** 2 - 56 ** 2) * depth;

/** A 2-way: a 1" tweeter (centre 82 mm from the top) over a 6.5" woofer (227 mm, Ø 166 flange, 78 mm deep), 12 L net. */
const project = (vent: Partial<VentSpec> = {}, extra: Partial<Project> = {}): Project => ({
  name: '',
  enclosure: 'bassReflex',
  vent: { ...defaultVent(), shape: 'round', count: 1, areaCm2: A50, length: 300, ...vent },
  netVolumeL: 12,
  drivers: [
    { id: 'tw', name: 'T', cutoutDia: 75, flangeDia: 104, mountDepth: 33, displacementL: 0.05 },
    { id: 'wf', name: 'W', shape: 'cone', cutoutDia: 145, flangeDia: 166, mountDepth: 78, displacementL: 0.5 },
  ],
  material: { panel: 18, ventWallRect: 3 },
  layout: { gap: 10, marginTop: 30, marginBottom: 30, marginSide: 25, offsetX: 0, align: 'top' },
  clearances: { basket: 5 },
  bracing: { mode: 'percent', value: 5 },
  dimConstraints: { w: { on: false, mode: 'smallest' }, h: { on: false, mode: 'smallest' }, d: { on: false, mode: 'smallest' } },
  constraints: [],
  symmetric: false,
  basis: null,
  rules: { driverBackMin: 10 },
  pipeTable: PIPE,
  ...extra,
});
const depth = (p: Project, d: number): Project => ({ ...p, dimConstraints: { ...p.dimConstraints, d: { on: true, mode: 'value', value: d } } });
const only = (cfgs: VentConfig[], angle: 0 | 90 | 180) => cfgs.filter((c) => (c.fold?.angle ?? 0) === angle);
const choose = (p: Project, int: Dims, angle?: 0 | 90 | 180) => {
  const cfgs = ventConfigs(p);
  return chooseVent(angle === undefined ? cfgs : only(cfgs, angle), p, () => int)?.placement;
};
const angleOf = (v?: VentPlacement) => v && (v.fold?.angle ?? 0);

describe('the least bend that fits', () => {
  /** So long that leg 2 of a 90° bend is too tall for a low box unless it is deep. */
  const long = project({ location: 'front', length: 680 }, { netVolumeL: 24.5 });

  it('straight, else 90°, else a U-turn, at the same size', () => {
    const at = (h: number, d: number) => angleOf(choose(long, { w: 184, h, d }));
    expect(at(364, 720)).toBe(0); // 662 + 50 straight
    expect(at(364, 440)).toBe(90);
    expect(at(364, 415)).toBe(180);
    expect(at(564, 415)).toBe(90); // tall enough again
    expect(at(364, 350)).toBeUndefined();
  });

  it('comes before size: a smaller straight vent before a larger folded one; a picked size is kept, folded', () => {
    // Vent size free: 17.2 to 40 m/s around a Ø 50 vent at 30 m/s: inner Ø 43.3 to 66, and the next one up.
    const free = project({
      location: 'front', length: 150, sizing: 'free', refCount: 1, inputV: 10,
      velocityRef: { vmax: 30, areaCm2: A50, length: 150, count: 1, netVolumeL: 12, inputV: 10 },
    }, { pipeTable: '50 × 3\n56 × 3\n60 × 3\n66 × 3\n75 × 3' });
    const sizes = [...new Set(ventConfigs(free).map((c) => c.size.areaCm2))];
    expect(sizes.length).toBe(5);
    const big = sizes[0];
    const given = { w: 220, h: 440 };
    const start = exactSolve(free, given)!.vent!;
    expect(start.fold).toBeUndefined();
    expect(start.areaCm2).toBeLessThan(big);
    const set = exactSolve(free, given, { areaCm2: big, lead: 'size' })!.vent!;
    expect(set.areaCm2).toBeCloseTo(big, 6);
    expect(set.fold).toBeDefined();
  });

  it('the search gives a U-turn only where no vent of the size fits with less bending', () => {
    const res = feasibleSet(depth(long, 415));
    const us = res.points.filter((pt) => pt.vent!.fold?.angle === 180);
    expect(us.length).toBeGreaterThan(0);
    for (const pt of us) for (const a of [0, 90] as const) expect(choose(long, pt.int, a)).toBeUndefined();
  });
});

describe('only the opening takes room on the baffle', () => {
  const vp = project({ location: 'front' });
  const deeper = (mountDepth: number): Project => ({ ...vp, drivers: [vp.drivers[0], { ...vp.drivers[1], mountDepth }] });
  /** Leg 2, seen from the front, behind the woofer's flange. */
  const behind = (p: Project, v: VentPlacement, int: Dims) => {
    const [, wf] = driverPositions(p.drivers, p.layout, p.material, p.clearances, int.w + 36, int.h + 36);
    const { leg2: b } = placedLegs(v, 0);
    return Math.hypot(Math.max(b.x0 - wf.x, 0, wf.x - b.x1), Math.max(b.y0 - wf.y, 0, wf.y - b.y1)) < 83;
  };

  it.each([
    ['90°', 90, { w: 184, h: 400, d: 220 }],
    ['U-turn', 180, { w: 184, h: 364, d: 220 }],
  ] as const)('%s: leg 2 lies behind the woofer when it is clear of it, not when the woofer reaches it', (_, angle, int) => {
    const v = choose(vp, int, angle)!;
    expect(behind(vp, v, int)).toBe(true);
    // Its opening keeps the vent gap from the flange.
    const [, wf] = driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, int.w + 36, int.h + 36);
    expect(v.centres[0].y - v.outerH / 2 - (wf.y + 83)).toBeGreaterThanOrEqual(10 - 1e-6);
    const blocked = choose(deeper(200), int, angle);
    expect(blocked === undefined || !behind(vp, blocked, int)).toBe(true);
  });
});

describe('90° bend', () => {
  const int = { w: 184, h: 564, d: 250 };

  it('round, short bend: the length its elbow adds; the corner as deep as its socket allows', () => {
    const v = choose(project({ location: 'front' }), int)!;
    const f = v.fold!;
    expect(f.angle).toBe(90);
    expect(f.bend!.kind).toBe('short');
    expect(f.added).toBeCloseTo(SHORT_DL, 9);
    expect(v.length).toBeCloseTo(300 + f.added, 9);
    expect(v.sharpLength).toBeCloseTo(300, 9);
    // Centre line: the baffle, leg 1 to the corner, leg 2 to its opening.
    expect(18 + f.corner + f.leg2).toBeCloseTo(v.length, 9);
    expect(f.corner).toBeCloseTo(250 - 32, 9);
    expect(v.insideLength).toBeCloseTo(250, 9);
    expect(v.endClearance).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(v.displacementL).toBeCloseTo((Math.PI * 28 ** 2 * (f.corner + f.leg2 - 30 * ARC) + 2 * ring(64, 36)) / 1e6, 9);
    expect(describeVent(v)).toBe(`front, Ø56 pipe × ${Math.round(v.length - 30 * ARC)} mm, 90° up, inner Ø 50, 19.6 cm²`);
    expect(facedPanel(v)).toBe('top panel');
  });

  it('rectangular: the width in the plane of the turn sets the length, up / down and sideways', () => {
    const p = project({ shape: 'rect', areaCm2: 32, maxAspect: 2, location: 'front' });
    const wide = only(ventConfigs(p), 90).filter((c) => c.against === null && c.shape.section.kind === 'rect' && c.shape.section.w > 79);
    for (const [axis, w] of [['v', 40], ['h', 80]] as const) {
      const cfg = wide.find((c) => c.fold!.axis === axis)!;
      expect(cfg.length).toBeCloseTo(300 - bendDeltaL({ kind: 'corner', width: w }).dL, 9);
    }
    // A panel as the tube's wall only when leg 2 runs along it too.
    for (const c of only(ventConfigs(p), 90)) {
      if (c.against) expect(c.fold!.axis).toBe(c.against === 'left' || c.against === 'right' ? 'v' : 'h');
    }
  });

  it('flared: longer for the flares and the bend, the lip at leg 2’s end', () => {
    const v = choose(project({ location: 'front', endRadius: 12 }), int, 90)!;
    expect(v.length - v.sharpLength - v.fold!.added).toBeCloseTo(roundedEndsLength(v.section, 12, 12).added, 9);
    const { lip, leg2 } = placedLegs(v, 0);
    expect(lip!.x1 - lip!.x0).toBeCloseTo(leg2.x1 - leg2.x0 + 24, 9);
    expect(lip!.z1).toBeLessThanOrEqual(int.d + 1e-9);
  });

  it('a single vent turns towards the middle of the box', () => {
    const p = project({ location: 'rear' });
    const cfg = only(ventConfigs(p), 90).find((c) => c.fold!.axis === 'v')!;
    // Rear, away from the drivers in a deep box: anywhere up and down.
    const at = (height: number) => placeVent(p, { w: 184, h: 700, d: 300 }, cfg, false, { height }).placement!;
    const low = at(60);
    expect(low.centres[0].y).toBeGreaterThan(368);
    expect(low.fold!.dirs).toEqual(['up']);
    const high = at(676);
    expect(high.centres[0].y).toBeLessThan(368);
    expect(high.fold!.dirs).toEqual(['down']);
  });

  it('rear: the corner stays clear of the drivers in front of it', () => {
    const p = project({ location: 'rear' });
    const v = choose(p, { w: 184, h: 400, d: 240 }, 90)!;
    const ps = driverPositions(p.drivers, p.layout, p.material, p.clearances, 220, 436);
    const legs = placedLegs(v, 0);
    for (const b of [...solidParts(legs), legs.free]) {
      for (const { driver: d, x, y } of ps) {
        // The driver as a full cylinder is stricter than its cone.
        const r = d.cutoutDia! / 2;
        const near = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)) < r - 40;
        if (near) expect(240 - b.z1).toBeGreaterThanOrEqual(d.mountDepth - 18 - 1e-6);
      }
    }
  });

  it('tight boxes a brute-force search found a fit for: beside a side panel; a flare only at leg 2’s end', () => {
    const tight = (vent: Partial<VentSpec>) =>
      project({ flangeGap: 8, ...vent }, { material: { panel: 18, ventWallRect: 5 }, clearances: { basket: 5, ventSide: 6 } });
    const rear = choose(tight({ shape: 'rect', areaCm2: 26.2, length: 487, maxAspect: 1.18, location: 'rear' }), { w: 271, h: 461, d: 195 }, 90)!;
    expect(Math.min(rear.centres[0].x, 307 - rear.centres[0].x) - rear.outerW / 2).toBeCloseTo(24, 9);
    expect(choose(tight({ areaCm2: 58.1, length: 364, endRadius: 10, location: 'front' }), { w: 184.6, h: 454.4, d: 169.9 }, 90)).toBeDefined();
  });

  it('slot: up the opposite panel, or with a wall of its own when leg 2 would be too short', () => {
    const p = project({ shape: 'slot', areaCm2: 60, length: 400, location: 'front' }, { material: { panel: 18, ventWallRect: 10 } });
    const cfgs = only(ventConfigs(p), 90).filter((c) => c.against === 'bottom');
    const box = { w: 200, h: 700, d: 300 }; // a 30 mm airway
    const flush = placeVent(p, box, cfgs.find((c) => c.fold!.end === 'panel')!).placement!;
    expect(flush.length).toBeCloseTo(400 - bendDeltaL({ kind: 'corner', width: 30 }).dL, 9);
    expect(flush.fold!.corner).toBeCloseTo(300 - 15, 9);
    expect(18 + flush.fold!.corner + flush.fold!.leg2).toBeCloseTo(flush.length, 9);
    const own = cfgs.find((c) => c.fold!.end === 'own')!;
    const inside = flush.length - 18;
    // Leg 2 at its least, 25 mm (to clear the shelf): the corner at the rest, 25 mm (half the airway and a wall) to its outside.
    const v = placeVent(p, { ...box, d: inside }, own).placement!;
    expect(v.fold!.leg2).toBeCloseTo(25, 9);
    expect(placeVent(p, { ...box, d: inside - 1 }, own).placement).toBeUndefined();
    // The volume it takes: its legs' boxes, less nothing: they don't overlap.
    for (const pl of [flush, v]) {
      const { leg1, leg2 } = placedLegs(pl, 0);
      expect(boxesOverlap(leg1, leg2)).toBe(false);
      const litres = [leg1, leg2].reduce((s, b) => s + ((b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0)) / 1e6, 0);
      expect(pl.displacementL).toBeCloseTo(litres, 9);
    }
  });
});

describe('U-turn', () => {
  it('round: two short bends, the plain end of one in the socket of the other; leg 2 opens Vent back (min) from the baffle', () => {
    const v = choose(project({ location: 'front' }), { w: 184, h: 564, d: 190 }, 180)!;
    const f = v.fold!;
    expect(f.added).toBeCloseTo(2 * SHORT_DL, 9);
    expect(f.spacing).toBeCloseTo(30 + 60, 9);
    expect(f.corner - f.leg2).toBeCloseTo(50, 9);
    expect(18 + f.corner + f.spacing! + f.leg2).toBeCloseTo(v.length, 9);
    expect(v.endClearance).toBeCloseTo(50, 9);
    expect(facedPanel(v)).toBe('front panel');
    expect(v.displacementL).toBeCloseTo((Math.PI * 28 ** 2 * (f.corner + f.leg2 + 90 - 2 * 30 * ARC) + 3 * ring(64, 36)) / 1e6, 9);
  });

  it('behind a driver: leg 2 opens Vent back (min) from the driver, the volume the same', () => {
    const p = project({ location: 'front' });
    const v = choose(p, { w: 184, h: 364, d: 220 }, 180)!;
    const free = choose(p, { w: 184, h: 564, d: 190 }, 180)!; // too shallow for that: down instead
    const opening = v.fold!.corner - v.fold!.leg2;
    expect(v.endFaces).toBe('driver');
    expect(opening).toBeGreaterThan(50);
    expect(v.fold!.corner - free.fold!.corner).toBeCloseTo((opening - 50) / 2, 9);
    expect(v.displacementL).toBeCloseTo(free.displacementL, 9);
  });

  it('rectangular: turns around its wall at Turn gap (min) × the airway, against an end wall as thick', () => {
    for (const [turnGapMin, gap] of [[undefined, 80], [1.5, 120]] as const) {
      const p = project({ shape: 'rect', areaCm2: 64, maxAspect: 1 }, turnGapMin === undefined ? {} : { rules: { turnGapMin } });
      const cfg = only(ventConfigs(p), 180).find((c) => c.against === null)!;
      expect(cfg.fold!.gap).toBeCloseTo(gap, 9);
      expect(cfg.fold!.divider).toBe(3);
      expect(cfg.fold!.spacing).toBeCloseTo(83, 9);
      expect(cfg.length).toBeCloseTo(300 - bendDeltaL({ kind: 'turn', width: 80, gap, divider: 3 }).dL, 9);
    }
  });

  it('slot: at its box width, the airway height setting the turn, the shelf its divider', () => {
    const p = project({ shape: 'slot', areaCm2: 60, length: 400, location: 'rear' }, { material: { panel: 18, ventWallRect: 10 } });
    const cfg = only(ventConfigs(p), 180).find((c) => c.against === 'bottom')!;
    const v = placeVent(p, { w: 200, h: 500, d: 260 }, cfg).placement!;
    expect([v.fold!.gap, v.fold!.spacing, v.outerH]).toEqual([expect.closeTo(30, 9), expect.closeTo(40, 9), expect.closeTo(40, 9)]);
    expect(v.length).toBeCloseTo(400 - bendDeltaL({ kind: 'turn', width: 30, gap: 30, divider: 10 }).dL, 9);
    expect(ventDisplacementAt(p, cfg, 200)).toBeCloseTo(v.displacementL, 9);
    expect(atWidth(p, cfg, 200)!.minDepth).toBeGreaterThan(200);
    expect(placeVent(p, { w: 200, h: 500, d: 200 }, cfg).placement).toBeUndefined();
  });

  it('not when leg 2 would end less than 0.75 w past its corner', () => {
    expect(only(ventConfigs(project({ length: 100 })), 180)).toHaveLength(0);
    expect(only(ventConfigs(project({ length: 300 })), 180).length).toBeGreaterThan(0);
  });
});

describe('long bends', () => {
  const p = project({ location: 'front', length: 500 }, { pipeTable: LONG });
  const LONG_DL = -bendDeltaL({ kind: 'elbow', dia: 50, angle: 90, radius: 112 }).dL;

  it('a long one where it fits, else a short one at the same size', () => {
    const kind = (d: number) => choose(p, { w: 184, h: 564, d }, 90)?.fold!.bend!.kind;
    expect(kind(250)).toBe('long');
    expect(kind(170)).toBe('short'); // leg 1 needs 112 + 35 to its corner, the socket 34 more
  });

  it('a larger pipe with a short bend comes before a smaller one with a long bend', () => {
    const free = project({
      location: 'front', length: 400, sizing: 'free', refCount: 1, inputV: 10,
      velocityRef: { vmax: 30, areaCm2: A50, length: 400, count: 1, netVolumeL: 12, inputV: 10 },
    }, { pipeTable: `${LONG}\n60 × 3 | short 31, 69 × 39, 65 | long 120, 72 × 37` });
    const order = [...new Set(only(ventConfigs(free), 90).map((c) => `${c.size.pipe!.od} ${c.fold!.bend!.kind}`))];
    expect(order).toEqual(['60 long', '60 short', '56 long', '56 short']);
  });

  it('its corner a radius and a socket from the panel; the length, volume and U-turn spacing it makes', () => {
    for (const angle of [90, 180] as const) {
      const n = angle / 90;
      const q = project({ location: 'front', length: angle === 90 ? 300 : 700 }, { pipeTable: LONG });
      const cfgs = only(ventConfigs(q), angle).filter((c) => c.fold!.bend!.kind === 'long');
      const v = chooseVent(cfgs, q, () => ({ w: 184, h: 764, d: 330 }))!.placement;
      const f = v.fold!;
      expect(f.added).toBeCloseTo(n * LONG_DL, 9);
      expect(f.corner).toBeGreaterThanOrEqual(112 + 35 - 1e-9);
      expect(f.leg2).toBeGreaterThanOrEqual(112 + 35 - 1e-9);
      // A U-turn's two sockets meet mouth to mouth.
      if (angle === 180) expect(f.spacing).toBeCloseTo(2 * (112 + 35), 9);
      const line = f.corner + f.leg2 + (f.spacing ?? 0);
      expect(18 + line).toBeCloseTo(v.length, 9);
      expect(v.displacementL).toBeCloseTo((Math.PI * 28 ** 2 * (line - n * 112 * ARC) + 2 * n * ring(68, 35)) / 1e6, 9);
    }
  });

  it('the boxes checked against drivers cover the bend’s arc, which runs inside the corner of its legs', () => {
    for (const kind of ['long', 'short'] as const) {
      const cfgs = only(ventConfigs(p), 90).filter((c) => c.fold!.bend!.kind === kind && c.fold!.axis === 'v');
      const v = chooseVent(cfgs, p, () => ({ w: 184, h: 564, d: 250 }))!.placement;
      const legs = placedLegs(v, 0);
      const parts = solidParts(legs);
      const s = v.fold!.dirs[0] === 'up' ? -1 : 1;
      const { corner, bend } = v.fold!;
      const has = (bs: typeof parts, y: number, z: number) => bs.some((b) => y > b.y0 - 1e-6 && y < b.y1 + 1e-6 && z > b.z0 - 1e-6 && z < b.z1 + 1e-6);
      for (let t = 0; t <= 90; t += 1) {
        const a = (t * Math.PI) / 180;
        for (const r of [bend!.z - 28, bend!.z, bend!.z + 28]) {
          const [y, z] = [v.centres[0].y + s * (bend!.z - r * Math.cos(a)), corner - bend!.z + r * Math.sin(a)];
          expect(has(parts, y, z)).toBe(true);
          if (kind === 'long' && t === 45) expect(has([legs.leg1, legs.leg2], y, z)).toBe(false);
        }
      }
    }
  });

  it('a short bend’s plain end is leg 2 up to its length; beyond it, a pipe’s socket', () => {
    const b = { z: 30, socketDia: 64, socketDepth: 36, plain: 60 };
    expect([leg2Socket(b, 60), leg2Socket(b, 61), leg2Socket({ ...b, plain: undefined }, 61)]).toEqual([false, true, true]);
  });

  it('the pieces to cut and the bends’ arcs make up the length built', () => {
    for (const kind of ['long', 'short'] as const) {
      for (const angle of [90, 180] as const) {
        const q = project({ location: 'front', length: 700 }, { pipeTable: LONG });
        const cfgs = only(ventConfigs(q), angle).filter((c) => c.fold!.bend!.kind === kind);
        const v = chooseVent(cfgs, q, () => ({ w: 184, h: 1264, d: 400 }))!.placement;
        const n = angle / 90;
        const { z, plain } = v.fold!.bend!;
        const { pieces, cut, socketed } = pipePieces(v)!;
        expect(pieces.map((x) => x.name)).toEqual(['leg 1', ...(kind === 'long' && n === 2 ? ['between the bends'] : []), 'leg 2']);
        expect([cut, socketed]).toEqual([undefined, kind === 'short' ? true : undefined]);
        // A short bend's plain end counts from the end of its arc.
        const sum = pieces.reduce((s, x) => s + x.mm, 0) + (n * Math.PI * z) / 2 + (kind === 'short' ? n * (plain! - z) : 0);
        expect(sum).toBeCloseTo(builtLength(v), 9);
        expect(bendText(v.fold!)).toBe(n === 1 ? `${kind} bend (R ${z} mm)` : `2 ${kind} bends (R ${z} mm)`);
      }
    }
    // Leg 2 no longer than the plain end: cut that.
    const v = choose(project({ location: 'front', length: 300 }), { w: 184, h: 564, d: 300 }, 90)!;
    expect(v.fold!.leg2).toBeLessThan(60);
    expect(pipePieces(v)).toEqual({ pieces: [{ mm: expect.closeTo(18 + v.fold!.corner - 30, 9), name: 'leg 1' }], cut: expect.closeTo(60 - v.fold!.leg2, 9) });
  });

  it('Bend is a chooser: the one picked is built; a pipe without a long bend has none', () => {
    const given = { w: 220, h: 640, d: 286 };
    const at = { w: 220, d: 286 };
    const deep = (pipeTable: string) => depth(project({ location: 'front', length: 500 }, { netVolumeL: 24, pipeTable }), 286);
    const p = deep(LONG);
    const row = (q: Project, exact: ReturnType<typeof exactSolve>) =>
      freedoms({ project: q, result: feasibleSet(q), steps: [], exact: exact!, given }).find((f) => f.key === 'ventBend');
    const exact = exactSolve(p, at)!;
    expect(exact.vent!.fold!.bend!.kind).toBe('long');
    const pick = { ...pickOf(exact.vent!), fold: 90 as const, bend: 'short' as const, lead: 'bend' as const };
    expect(exactSolve(p, at, pick)!.vent!.fold!.bend!.kind).toBe('short');
    expect(pickOf(exact.vent!)).not.toHaveProperty('bend');
    const status = row(p, exact)!.status;
    expect(status.kind === 'choice' && [status.current, status.options.map((o) => o.label)]).toEqual(['long', ['short', 'long']]);
    const none = deep(PIPE);
    expect(row(none, exactSolve(none, at))!.status).toEqual({ kind: 'fixed', by: 'no standard long bend for Ø56' });
  });
});

describe('folded vents in the search and Free parameters', () => {
  it('a depth too shallow for the straight vent gets it folded, inside the box, and the Design card solves it again', () => {
    for (const vent of [{}, { shape: 'rect', count: 'auto' }, { shape: 'slot' }] as Partial<VentSpec>[]) {
      const p = depth(project(vent), 250);
      const res = feasibleSet(p);
      expect(res.points.length).toBeGreaterThan(0);
      res.points.forEach((pt, i) => {
        const v = pt.vent!;
        expect(v.fold).toBeDefined();
        expect(v.endClearance).toBeGreaterThanOrEqual(ventEndGap(v.section, p) - 1e-6);
        const want = res.grossL + v.displacementL;
        expect(Math.abs(internalLitres(pt.int) - want) / want).toBeLessThan(1e-6);
        if (i % 5 > 0) return;
        const r = exactSolve(p, { w: pt.ext.w, d: pt.ext.d }, pickOf(v))!;
        expect(r.ventKey).toBe(pt.ventKey);
        expect(r.vent!.fold!.dirs).toEqual(v.fold!.dirs);
      });
    }
  });

  it('Fold is a chooser: the bends that don’t fit are dimmed; the one picked is built, and kept over the least', () => {
    const p = project({ location: 'front' });
    const given = { w: 220, h: 440 };
    const exact = exactSolve(p, given)!;
    const row = freedoms({ project: p, result: feasibleSet(depth(p, 300)), steps: [], exact, given }).find((f) => f.key === 'ventFold')!;
    if (row.status.kind !== 'choice') throw new Error('not a chooser');
    expect(row.status.options.map((o) => o.label)).toEqual(['straight', '90°', 'U-turn']);
    expect(row.status.current).toBe(String(angleOf(exact.vent)));
    for (const o of row.status.options) {
      const fold = Number(o.value) as 0 | 90 | 180;
      expect(o.fits).toBe(pickPartFits(p, given, { ...pickOf(exact.vent!), fold, lead: 'fold' }, 'fold'));
      if (o.fits) expect(angleOf(exactSolve(p, given, { ...pickOf(exact.vent!), fold, lead: 'fold' })!.vent)).toBe(fold);
    }
    expect(row.status.options.filter((o) => o.fits).length).toBeGreaterThan(1);
    expect(row.status.options.some((o) => !o.fits)).toBe(true);
    // The pick of a placed vent carries a bend only when the user chose it.
    expect(pickOf(exact.vent!)).not.toHaveProperty('fold');
    expect(pickOf(exact.vent!, { fold: 180 }).fold).toBe(180);
  });
});
