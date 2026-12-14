/**
 * Bass reflex model: the vent's air velocity and the system's response over frequency, from the driver's T/S
 * parameters and a VituixCAD enclosure file. The standard lumped circuit (acoustic impedance analogy), with the
 * same elements VituixCAD lists in its info panel (Rae, Ras, Mas, Cas; Cab, Rab, Ral; Map, Rap). It reproduces
 * VituixCAD's VmaxR within about 1 % (src/core/ventModel.test.ts). See docs/VENT_REQUIREMENTS.md.
 */

/** Driver T/S parameters as VituixCAD's driver database has them (units as there). */
export interface DriverTS {
  /** DC resistance, Ω. */
  re: number;
  /** Force factor, Tm. */
  bl: number;
  /** Effective piston area, cm². */
  sd: number;
  /** Moving mass incl. air load, g. */
  mms: number;
  /** Compliance, mm/N. */
  cms: number;
  /** Mechanical resistance, Ns/m. */
  rms: number;
}

/** How the drivers are wired: all in series, all in parallel, or n in series × n in parallel (VituixCAD's 2×2, 3×3). */
export type Wiring = 'series' | 'parallel' | '2x2' | '3x3';

/** Everything the model needs, in VituixCAD's units, and what it was made for (to tell when it goes out of date). */
export interface VentModel {
  /** Manufacturer and model, as in the file and the database. */
  driverName: string;
  ts: DriverTS;
  count: number;
  wiring: Wiring;
  /** Extra moving mass per driver, g. */
  mmeG: number;
  /** Series resistance, Ω. */
  rsOhm: number;
  /** Tuning VituixCAD computed for the vent as set, Hz. */
  fb: number;
  qa: number;
  ql: number;
  qp: number;
  /** The vent as set: total inner area cm², physical length mm, count, end correction (in units of one vent's Ø). */
  areaCm2: number;
  length: number;
  ventCount: 1 | 2;
  endCorrection: number;
  /** Net volume it was made for, L (the tuning comes from Fb; the volume only tells when the model is stale). */
  netVolumeL: number;
  /** Input voltage, V. */
  inputV: number;
  /** The linked file's acoustic content when it was read (see VentSpec.fileSig). */
  fileSig: string;
}

/** Air density, kg/m³. Fits VituixCAD's acoustic masses (info panel: Map). */
export const AIR_DENSITY = 1.19;

const F_MIN = 5;
const F_MAX = 1000;
/** Points per octave of the frequency grid. */
const PER_OCTAVE = 96;

export interface ModelPoint {
  hz: number;
  /** Vent air velocity at the input voltage, m/s, as a peak (√2 × RMS): what VituixCAD reports as VmaxR. */
  velocity: number;
  /** Radiated volume acceleration magnitude (∝ far-field pressure), arbitrary units. */
  response: number;
}

export interface ModelResult {
  points: ModelPoint[];
  /** Highest vent air velocity and its frequency (VituixCAD's VmaxR). */
  peak: { velocity: number; hz: number };
  /** −3 dB point of the response, from its maximum, Hz. */
  f3: number;
}

/** Drivers in series × in parallel for a wiring. Throws when the count doesn't suit it. */
export function seriesParallel(count: number, wiring: Wiring): { ns: number; np: number } {
  if (wiring === 'series') return { ns: count, np: 1 };
  if (wiring === 'parallel') return { ns: 1, np: count };
  const n = wiring === '2x2' ? 2 : 3;
  if (count !== n * n) throw new Error(`${wiring} wiring needs ${n * n} drivers, not ${count}`);
  return { ns: n, np: n };
}

/** Complex numbers as [re, im]. */
type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const inv = (a: C): C => {
  const d = a[0] * a[0] + a[1] * a[1];
  return [a[0] / d, -a[1] / d];
};
const div = (a: C, b: C): C => mul(a, inv(b));
const abs = (a: C): number => Math.hypot(a[0], a[1]);

const cache = new WeakMap<VentModel, ModelResult>();

/** Velocity and response over 5 Hz – 1 kHz at the model's input voltage. Cached per model object. */
export function simulate(m: VentModel): ModelResult {
  const hit = cache.get(m);
  if (hit) return hit;
  const { ns, np } = seriesParallel(m.count, m.wiring);
  const N = m.count;
  // The drivers as one equivalent driver (SI units).
  const sd = N * m.ts.sd * 1e-4;
  const re = (ns / np) * m.ts.re + m.rsOhm;
  const bl = ns * m.ts.bl;
  const mms = N * (m.ts.mms + m.mmeG) * 1e-3;
  const cms = (m.ts.cms * 1e-3) / N;
  const rms = N * m.ts.rms;
  const Rae = (bl * bl) / (re * sd * sd);
  const Ras = rms / (sd * sd);
  const Mas = mms / (sd * sd);
  const Cas = cms * sd * sd;
  // Source: the voltage as an acoustic pressure behind Rae.
  const pg = (m.inputV * bl) / (re * sd);

  // Box and vent. The box compliance comes from VituixCAD's Fb and the vent's mass, which skips VituixCAD's own
  // effective-volume scaling with Qa (its info panel shows that volume, larger than the net one).
  const S = m.areaCm2 * 1e-4;
  const d1 = Math.sqrt((4 * (S / m.ventCount)) / Math.PI);
  const Map = (AIR_DENSITY * (m.length * 1e-3 + m.endCorrection * d1)) / S;
  const wb = 2 * Math.PI * m.fb;
  const Cab = 1 / (wb * wb * Map);
  const Rab = 1 / (m.qa * wb * Cab);
  const Ral = m.ql / (wb * Cab);
  const Rap = (wb * Map) / m.qp;

  const points: ModelPoint[] = [];
  const steps = Math.ceil(Math.log2(F_MAX / F_MIN) * PER_OCTAVE);
  let peak = { velocity: 0, hz: F_MIN };
  for (let i = 0; i <= steps; i++) {
    const hz = F_MIN * Math.pow(2, i / PER_OCTAVE);
    const w = 2 * Math.PI * hz;
    const Zab: C = [Rab, -1 / (w * Cab)];
    const Zap: C = [Rap, w * Map];
    const Yb = add(add(inv(Zab), [1 / Ral, 0]), inv(Zap));
    const Zb = inv(Yb);
    const Zd: C = [Rae + Ras, w * Mas - 1 / (w * Cas)];
    const Ud = div([pg, 0], add(Zd, Zb));
    const pb = mul(Ud, Zb);
    const Up = div(pb, Zap);
    const Ul = mul(pb, [1 / Ral, 0]);
    // Air leaving the box through the cone, the vent and the leak; the far-field pressure ∝ ω × the net flow.
    const net: C = [Ud[0] - Up[0] - Ul[0], Ud[1] - Up[1] - Ul[1]];
    const velocity = (abs(Up) / S) * Math.SQRT2;
    points.push({ hz, velocity, response: w * abs(net) });
    if (velocity > peak.velocity) peak = { velocity, hz };
  }
  const top = Math.max(...points.map((p) => p.response));
  const f3pt = points.find((p) => p.response >= top / Math.SQRT2);
  const out: ModelResult = { points, peak, f3: f3pt ? f3pt.hz : F_MIN };
  cache.set(m, out);
  return out;
}

/**
 * Highest vent velocity once velocities below `cornerHz` count less by `slopeDbOct` (full weight at and above it):
 * the velocity that matters when the band below the corner is played at a falling level. 0 dB/oct: the plain peak.
 */
export function countedVelocity(r: ModelResult, cornerHz: number, slopeDbOct: number): { velocity: number; hz: number } {
  const w = inBandWeight(cornerHz, slopeDbOct);
  let best = { velocity: 0, hz: cornerHz };
  for (const p of r.points) {
    const v = p.velocity * w(p.hz);
    if (v > best.velocity) best = { velocity: v, hz: p.hz };
  }
  return best;
}

/** Weight of a frequency below `cornerHz`, falling by `slopeDbOct` (1 at and above the corner). */
const inBandWeight = (cornerHz: number, slopeDbOct: number) => {
  const n = slopeDbOct / (20 * Math.log10(2));
  return (hz: number) => (hz >= cornerHz ? 1 : Math.pow(hz / cornerHz, n));
};

/**
 * Largest stroke of the air in the vent, weighted like `countedVelocity`: the slug pushed out per half-cycle travels
 * L₀ = 2ξ = v / (π·f), with v the peak velocity. mm, and where it is (Hz).
 */
export function countedStroke(r: ModelResult, cornerHz: number, slopeDbOct: number): { stroke: number; hz: number } {
  const w = inBandWeight(cornerHz, slopeDbOct);
  let best = { stroke: 0, hz: cornerHz };
  for (const p of r.points) {
    const stroke = ((p.velocity * w(p.hz)) / (Math.PI * p.hz)) * 1000;
    if (stroke > best.stroke) best = { stroke, hz: p.hz };
  }
  return best;
}
