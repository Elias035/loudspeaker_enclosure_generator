import type { ReactNode } from 'react';
import type { Driver, VentSpec, VerticalAlign } from '../core/types';
import { bodyOutline, cutoutOutline, flangeOutline, isRectFlange, magnetDepth, magnetDia, profileOutline, shapeOf } from '../core/driver';

/**
 * Fixed schematics (not to scale) explaining what each Enclosure-card field measures.
 * Every dimension carries the id of its field; the hovered/focused one is drawn in the accent colour.
 */

export interface HotProps {
  /** Id of the field/dimension to highlight, e.g. 'layout.marginTop'. */
  hot: string | null;
  onHot: (id: string | null) => void;
}

type Seg = [number, number, number, number];

interface DimProps extends HotProps {
  id: string;
  label: string;
  /** The measured span. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Label baseline position. */
  lx: number;
  ly: number;
  anchor?: 'start' | 'middle' | 'end';
  /** Extension lines from the drawing to the dimension line. */
  ext?: Seg[];
  /** Drawn faded: the value only acts as a minimum here. */
  inactive?: boolean;
  /** Also highlight when another field (e.g. Driver position) is hot. */
  alsoHot?: boolean;
}

/** Split `Main part (detail)` so the detail can be drawn dimmer. */
export function splitLabel(label: string): [string, string | null] {
  const m = /^(.*?)\s*(\([^)]*\))$/.exec(label);
  return m ? [m[1], m[2]] : [label, null];
}

/** A field name with its parenthesised detail dimmed, e.g. Inner size (each). */
export function LabelText({ label, tspan }: { label: string; tspan?: boolean }) {
  const [main, detail] = splitLabel(label);
  if (!detail) return <>{label}</>;
  return tspan ? (
    <>
      {main} <tspan className="detail">{detail}</tspan>
    </>
  ) : (
    <>
      {main} <span className="detail">{detail}</span>
    </>
  );
}

const ARROW = 4;
const ARROW_W = 2.2;

function arrowHead(tx: number, ty: number, ux: number, uy: number): string {
  const bx = tx + ux * ARROW;
  const by = ty + uy * ARROW;
  return `${tx},${ty} ${bx - uy * ARROW_W},${by + ux * ARROW_W} ${bx + uy * ARROW_W},${by - ux * ARROW_W}`;
}

/** Dimension line with arrowheads, extension lines, a label and (when the label is away from it) a leader. */
function Dim({ id, label, x1, y1, x2, y2, lx, ly, anchor = 'start', ext = [], inactive, alsoHot, hot, onHot }: DimProps) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const tx = lx + (anchor === 'start' ? -3 : anchor === 'end' ? 3 : 0);
  const ty = ly - 4;
  const leader = Math.hypot(tx - mx, ty - my) > 24;
  return (
    <g
      className={['dimline', hot === id || alsoHot ? 'hot' : '', inactive ? 'inactive' : ''].join(' ').trim()}
      onMouseEnter={() => onHot(id)}
      onMouseLeave={() => onHot(null)}
    >
      {ext.map(([a, b, c, d], i) => (
        <line key={i} className="ext" x1={a} y1={b} x2={c} y2={d} />
      ))}
      {leader && <line className="leader" x1={mx} y1={my} x2={tx} y2={ty} />}
      <line className="d" x1={x1} y1={y1} x2={x2} y2={y2} />
      <polygon points={arrowHead(x1, y1, ux, uy)} />
      <polygon points={arrowHead(x2, y2, -ux, -uy)} />
      <line className="hit" x1={x1} y1={y1} x2={x2} y2={y2} />
      <text x={lx} y={ly} textAnchor={anchor}>
        <LabelText label={label} tspan />
      </text>
    </g>
  );
}

const Svg = ({ vb, label, tall, children }: { vb: string; label: string; tall?: boolean; children: ReactNode }) => (
  <svg className={tall ? 'baffle schematic tall' : 'baffle schematic'} viewBox={vb} role="img" aria-label={label}>
    {children}
  </svg>
);

/** Side section: baffle at the front (left), panels top, bottom and back. */
export function PanelsDiagram(h: HotProps) {
  return (
    <Svg vb="0 0 440 200" label="Panel and baffle thickness, side section">
      <rect className="panel" x={152} y={20} width={148} height={12} />
      <rect className="panel" x={152} y={168} width={148} height={12} />
      <rect className="panel" x={288} y={32} width={12} height={136} />
      <rect className="inner" x={152} y={32} width={136} height={136} />
      {/* A generic cone driver through the baffle, which is cut at its cutout. */}
      <polygon className="driverbody" points="130,58 198,74 228,74 228,126 198,126 130,142" />
      <rect className="panel" x={130} y={20} width={22} height={38} />
      <rect className="panel" x={130} y={142} width={22} height={38} />
      <rect className="flange" x={124} y={50} width={6} height={100} />
      <text className="note" x={141} y={195} textAnchor="middle">
        front
      </text>
      <text className="note" x={294} y={195} textAnchor="middle">
        back
      </text>
      <Dim
        {...h}
        id="material.baffle"
        label="Baffle thickness"
        x1={130}
        y1={10}
        x2={152}
        y2={10}
        lx={122}
        ly={14}
        anchor="end"
        ext={[
          [130, 20, 130, 6],
          [152, 20, 152, 6],
        ]}
      />
      <Dim
        {...h}
        id="material.panel"
        label="Panel thickness"
        x1={312}
        y1={20}
        x2={312}
        y2={32}
        lx={322}
        ly={30}
        ext={[
          [300, 20, 316, 20],
          [300, 32, 316, 32],
        ]}
      />
    </Svg>
  );
}

/**
 * Which margin fixes the drivers' vertical position. The other margin (both, when centred) only sets a minimum
 * baffle height; the spare height goes there.
 */
export function marginLabels(align: VerticalAlign) {
  const top = align === 'top';
  return {
    topActive: top,
    bottomActive: false,
    top: `Top margin (${top ? 'sets position' : 'min only'})`,
    bottom: 'Bottom margin (min only)',
  };
}

/** One vent tube, front view: outer wall and bore, round or square. */
function VentTube({ cx, cy, R, r, round }: { cx: number; cy: number; R: number; r: number; round: boolean }) {
  return round ? (
    <g className="vent">
      <circle cx={cx} cy={cy} r={R} />
      <circle className="bore" cx={cx} cy={cy} r={r} />
    </g>
  ) : (
    <g className="vent">
      <rect x={cx - R} y={cy - R} width={2 * R} height={2 * R} />
      <rect className="bore" x={cx - r} y={cy - r} width={2 * r} height={2 * r} />
    </g>
  );
}

/**
 * Front view of the whole baffle: tweeter over woofer, and for a bass reflex the vent(s) below the woofer, on a baffle
 * taller than needed and placed per Driver position. Every gap is drawn at least G tall, whatever its value, so each
 * dimension stays easy to see.
 */
export function LayoutDiagram({ align, vent, ...h }: HotProps & { align: VerticalAlign; vent?: VentSpec }) {
  const m = marginLabels(align);
  const G = 28; // smallest gap drawn
  const spare = 36;
  // Centre, and auto (anywhere between the margins), are drawn with the spare height split.
  const shift = align === 'top' ? 0 : spare / 2;
  const [left, right, wall, cx] = [110, 310, 12, 210];
  const [tR, tr, wR, wr, vR, vr] = [28, 21, 48, 40, 20, 14]; // flange / cutout radii, vent outer / bore half-sizes
  const dimX = right + 12; // dimension lines right of the baffle
  const col = dimX + 10; // label column
  const top = 10;
  const ty = top + shift + G + tR; // tweeter centre
  const wy = ty + tR + G + wR; // woofer centre
  const wBot = wy + wR;
  const slot = vent?.shape === 'slot';
  const pair = vent?.count === 2 && !slot;
  const vxs = pair ? [cx - 36, cx + 36] : [cx];
  const needed = vent ? wBot + G + 2 * vR + (slot ? 0 : G) + wall : wBot + G; // lowest point the minimums need
  const bot = needed - shift + spare;
  // A slot lies on the bottom panel, across the inside width; a tube keeps the vent side clearance.
  const vy = slot ? bot - wall - vR : wBot + G + vR; // vent centre
  const posHot = h.hot === 'layout.align';
  return (
    <Svg vb={`0 0 490 ${bot + 10}`} label="Baffle layout, front view" tall>
      <rect className="panel" x={left} y={top} width={right - left} height={bot - top} />
      {vent && (
        <rect className="innerline" x={left + wall} y={top + wall} width={right - left - 2 * wall} height={bot - top - 2 * wall} />
      )}
      <circle className="flange" cx={cx} cy={ty} r={tR} />
      <circle className="cutout" cx={cx} cy={ty} r={tr} />
      <circle className="flange" cx={cx} cy={wy} r={wR} />
      <circle className="cutout" cx={cx} cy={wy} r={wr} />
      {vent &&
        (slot ? (
          <VentSlot x0={left + wall} x1={right - wall} y1={bot - wall} H={2 * vR} h={2 * vr} />
        ) : (
          vxs.map((x) => <VentTube key={x} cx={x} cy={vy} R={vR} r={vr} round={vent.shape === 'round'} />)
        ))}
      <Dim
        {...h}
        id="layout.marginTop"
        label={m.top}
        inactive={!m.topActive}
        alsoHot={posHot && m.topActive}
        x1={dimX}
        y1={top}
        x2={dimX}
        y2={ty - tR}
        lx={col}
        ly={(top + ty - tR) / 2 + 4}
        ext={[
          [right, top, dimX + 4, top],
          [cx, ty - tR, dimX + 4, ty - tR],
        ]}
      />
      <Dim
        {...h}
        id="layout.gap"
        label="Driver flange gap"
        x1={dimX}
        y1={ty + tR}
        x2={dimX}
        y2={wy - wR}
        lx={col}
        ly={(ty + tR + wy - wR) / 2 + 4}
        ext={[
          [cx, ty + tR, dimX + 4, ty + tR],
          [cx, wy - wR, dimX + 4, wy - wR],
        ]}
      />
      {vent && (
        <Dim
          {...h}
          id="vent.flangeGap"
          label="Vent and driver gap (min)"
          x1={vxs[0]}
          y1={wBot}
          x2={vxs[0]}
          y2={vy - vR}
          lx={col}
          ly={(wBot + vy - vR) / 2 + 4}
          ext={vxs[0] !== cx ? [[cx, wBot, vxs[0] - 4, wBot]] : []}
        />
      )}
      <Dim
        {...h}
        id="layout.marginBottom"
        label={m.bottom}
        inactive={!m.bottomActive}
        alsoHot={posHot && m.bottomActive}
        x1={dimX}
        y1={wBot}
        x2={dimX}
        y2={bot}
        lx={col}
        ly={vent ? bot - 6 : (wBot + bot) / 2 + 4}
        ext={[
          [cx, wBot, dimX + 4, wBot],
          [right, bot, dimX + 4, bot],
        ]}
      />
      <Dim {...h} id="layout.marginSide" label="Side margin (min)" x1={left} y1={wy} x2={cx - wR} y2={wy} lx={left - 8} ly={wy + 4} anchor="end" />
    </Svg>
  );
}

/** A slot seen from the front: airway `h` high on the panel at `y1`, under a shelf (outer height `H`). */
function VentSlot({ x0, x1, y1, H, h }: { x0: number; x1: number; y1: number; H: number; h: number }) {
  return (
    <g className="vent">
      <rect x={x0} y={y1 - H} width={x1 - x0} height={H} />
      <rect className="bore" x={x0} y={y1 - h} width={x1 - x0} height={h} />
    </g>
  );
}

/**
 * Side section: the free space between the panels and what sits inside the box: a driver's basket and, for a bass
 * reflex, a vent tube below it.
 */
export function ClearancesDiagram({ vent, ...h }: HotProps & { vent?: boolean }) {
  const gap = 34; // wide enough to carry its label
  const top = 20; // inner face of the top panel
  const body = 120;
  const tube = 30; // vent tube, outer
  const vy = top + gap + body + 26; // vent tube top
  const H = vent ? vy + tube + gap : top + 2 * gap + body; // inner face of the bottom panel
  return (
    <Svg vb={`0 0 440 ${H + 20}`} label={vent ? 'Driver and vent side clearance, side section' : 'Driver side clearance, side section'}>
      <rect className="panel" x={110} y={10} width={10} height={H} />
      <rect className="panel" x={120} y={10} width={180} height={10} />
      <rect className="panel" x={120} y={H} width={180} height={10} />
      <rect className="panel" x={290} y={top} width={10} height={H - top} />
      <rect className="inner" x={120} y={top} width={170} height={H - top} />
      <rect className="flange" x={106} y={top + gap - 8} width={4} height={body + 16} />
      <rect className="driverbody" x={110} y={top + gap} width={116} height={body} />
      <Dim {...h} id="clearances.basket" label="Driver side (min)" x1={170} y1={top} x2={170} y2={top + gap} lx={180} ly={top + gap / 2 + 4} />
      {vent && (
        <>
          <g className="vent">
            <rect x={110} y={vy} width={140} height={tube} />
            <rect className="bore" x={110} y={vy + 4} width={140} height={tube - 8} />
          </g>
          <Dim {...h} id="clearances.ventSide" label="Vent side (min)" x1={170} y1={vy + tube} x2={170} y2={H} lx={180} ly={vy + tube + gap / 2 + 4} />
        </>
      )}
    </Svg>
  );
}

/** Front view: vent(s) below the bottom driver's flange, inside the panels. Size and wall; gaps are in LayoutDiagram. */
export function VentFront({ vent, ...h }: HotProps & { vent: VentSpec }) {
  if (vent.shape === 'slot') return <SlotFront {...h} />;
  const pair = vent.count === 2;
  const R = 30; // outer half-size
  const r = 22; // inner half-size
  const cy = 88;
  const xs = pair ? [112 + 14 + R, 308 - 14 - R] : [210];
  const cxl = xs[xs.length - 1];
  return (
    <Svg vb="70 0 420 152" label="Vent, front view">
      <rect className="panel" x={100} y={-2} width={220} height={146} />
      <rect className="inner" x={112} y={-2} width={196} height={134} />
      <circle className="flange" cx={210} cy={-30} r={80} />
      <circle className="cutout" cx={210} cy={-30} r={68} />
      {xs.map((x) => (
        <VentTube key={x} cx={x} cy={cy} R={R} r={r} round={vent.shape === 'round'} />
      ))}
      <Dim {...h} id="vent.size" label="Inner area (total)" x1={cxl - r} y1={cy} x2={cxl + r} y2={cy} lx={330} ly={70} />
      {vent.shape === 'rect' ? (
        <Dim {...h} id="material.ventWallRect" label="Vent wall (rectangular)" x1={cxl + r} y1={cy} x2={cxl + R} y2={cy} lx={330} ly={92} />
      ) : (
        <Dim {...h} id="material.ventWallRound" label="Vent wall (round)" x1={cxl + r} y1={cy} x2={cxl + R} y2={cy} lx={330} ly={92} />
      )}
    </Svg>
  );
}

/** Front view of a slot: across the inside width on the bottom panel, under a shelf of the rectangular vent wall. */
function SlotFront(h: HotProps) {
  const [y1, H, b] = [132, 34, 24]; // bottom panel's inner face, outer height, airway height
  return (
    <Svg vb="70 0 420 152" label="Slot vent, front view">
      <rect className="panel" x={100} y={-2} width={220} height={146} />
      <rect className="inner" x={112} y={-2} width={196} height={134} />
      <circle className="flange" cx={210} cy={-30} r={80} />
      <circle className="cutout" cx={210} cy={-30} r={68} />
      <VentSlot x0={112} x1={308} y1={y1} H={H} h={b} />
      <Dim {...h} id="vent.size" label="Inner area (total)" x1={280} y1={y1 - b} x2={280} y2={y1} lx={330} ly={70} />
      <Dim {...h} id="material.ventWallRect" label="Vent wall (rectangular)" x1={250} y1={y1 - H} x2={250} y2={y1 - b} lx={330} ly={92} />
    </Svg>
  );
}

/**
 * Side section: the tube through the baffle, running back towards the rear panel. `rounded`: with its rounded ends,
 * a roundover at the baffle face and a flare at the inner end (not for slots).
 */
export function VentSide({ rounded, ...h }: HotProps & { rounded?: boolean }) {
  const [x0, x1] = [100, 250]; // baffle face, inner end
  const [yo, yb, yb2, yo2] = [33, 37, 59, 63]; // tube outside and bore, top and bottom
  const w = yb - yo; // tube wall
  const ro = rounded ? 10 : 0; // outer end radius
  const ri = rounded ? 14 : 0; // inner end radius
  // Outside of the tube: straight, then (rounded) turning outward with the bore at the inner end.
  const tube = rounded
    ? `M ${x0} ${yo} H ${x1 - ri} A ${ri - w} ${ri - w} 0 0 0 ${x1 - w} ${yb - ri} H ${x1} V ${yb2 + ri} H ${x1 - w} A ${ri - w} ${ri - w} 0 0 0 ${x1 - ri} ${yo2} H ${x0} Z`
    : `M ${x0} ${yo} H ${x1} V ${yo2} H ${x0} Z`;
  // The airway: rounded over at the face, flared at the inner end.
  const bore = rounded
    ? `M ${x0} ${yb - ro} A ${ro} ${ro} 0 0 0 ${x0 + ro} ${yb} H ${x1 - ri} A ${ri} ${ri} 0 0 0 ${x1} ${yb - ri} V ${yb2 + ri} A ${ri} ${ri} 0 0 0 ${x1 - ri} ${yb2} H ${x0 + ro} A ${ro} ${ro} 0 0 0 ${x0} ${yb2 + ro} Z`
    : `M ${x0} ${yb} H ${x1} V ${yb2} H ${x0} Z`;
  return (
    <Svg vb="70 0 420 96" label="Vent, side section of the bottom of the box">
      <rect className="panel" x={100} y={-2} width={12} height={94} />
      <rect className="panel" x={112} y={84} width={196} height={8} />
      <rect className="panel" x={308} y={-2} width={12} height={94} />
      <rect className="inner" x={112} y={-2} width={196} height={86} />
      <g className="vent">
        <path d={tube} />
        <path className="bore" d={bore} />
      </g>
      <Dim {...h} id="vent.length" label="Length" x1={x0} y1={18} x2={x1} y2={18} lx={330} ly={16} ext={[[x1, yb - ri, x1, 14]]} />
      {rounded && (
        <>
          <Dim
            {...h}
            id="vent.endRadiusInner"
            label="Inner end radius"
            x1={x1 - ri}
            y1={79}
            x2={x1}
            y2={79}
            lx={330}
            ly={44}
            ext={[
              [x1 - ri, yo2, x1 - ri, 82],
              [x1, yb2 + ri, x1, 82],
            ]}
          />
          <Dim
            {...h}
            id="vent.endRadiusOuter"
            label="Outer end radius"
            x1={92}
            y1={yb2}
            x2={92}
            y2={yb2 + ro}
            lx={330}
            ly={72}
            ext={[
              [x0 + ro, yb2, 88, yb2],
              [x0, yb2 + ro, 88, yb2 + ro],
            ]}
          />
        </>
      )}
    </Svg>
  );
}

/** Positive value, or the fallback (empty or 0 fields while a driver is being entered). */
const posOr = (v: number | undefined, fallback: number) => (v !== undefined && Number.isFinite(v) && v > 0 ? v : fallback);

/** Typical sizes drawn until a driver's flange, cutout and depth are all entered. */
const TYPICAL: Partial<Driver> = { flangeDia: 166, flangeW: 166, flangeH: 166, cutoutDia: 145, cutoutW: 145, cutoutH: 145, mountDepth: 78 };

/** The driver to draw: itself once flange, cutout and depth are entered, else a typical one of the same kinds. */
function drawable(driver: Driver): Driver {
  const f = flangeOutline(driver);
  const c = cutoutOutline(driver);
  const complete = [f.w, f.h, c.w, c.h, driver.mountDepth].every((v) => posOr(v, 0) > 0);
  return complete ? driver : { ...driver, ...TYPICAL, bodyW: undefined, bodyH: undefined, basketDia: undefined };
}

/**
 * Driver definition, side section through the baffle (cut away), drawn to the driver's own proportions: the outline
 * the solver uses (driverProfile), scaled to fit. Rectangular parts show their height. Flange thickness is not a
 * field and is drawn fixed. Dimension ids are the Driver field names.
 */
export function DriverDiagram({ d: driver, baffle, ...h }: HotProps & { d: Driver; baffle: number }) {
  const d = drawable(driver);
  const cone = shapeOf(d) === 'cone';
  const box = shapeOf(d) === 'box';
  const rect = isRectFlange(d);
  const x0 = 150; // baffle front face
  const cy = 110; // driver axis
  const ft = 6; // flange thickness, px
  const extra = 20; // baffle beyond the flange
  const col = 336; // label column right of the driver
  const F = posOr(flangeOutline(d).h, 1) / 2;
  const C = posOr(cutoutOutline(d).h, 1) / 2;
  const B = posOr(bodyOutline(d).h, C * 2) / 2;
  const D = posOr(d.mountDepth, 0);
  const b = posOr(baffle, 18);
  // Fit the largest diameter into 160 px and the depth into 170 px, whichever is tighter.
  const s = Math.min(80 / Math.max(F, C, B), 170 / Math.max(D, b, 1));
  const yF = F * s;
  const yC = C * s;
  const yB = B * s;
  const bt = b * s;
  const xR = x0 + D * s;
  const pts = profileOutline(d).map(([z, r]) => [x0 + z * s, r * s] as const);
  const outline = [...pts.map(([x, r]) => `${x},${cy - r}`), ...[...pts].reverse().map(([x, r]) => `${x},${cy + r}`)].join(' ');
  const rRear = pts.length ? pts[pts.length - 1][1] : yB;
  const yTop = cy - Math.max(yF, yC) - extra;
  const yBot = cy + Math.max(yF, yC) + extra;
  const panelH = Math.max(0, yBot - cy - yC);
  const xFlange = x0 - ft - 26;
  const xCutout = x0 - ft - 10;
  const xBasket = x0 + Math.min(7, Math.max(1, (xR - x0) / 2));
  const yDepth = yBot + 14;
  const rm = magnetDia(d) / 2 * s;
  const xm = x0 + Math.max(0, D - magnetDepth(d)) * s;
  const yMagDepth = cy - rm - 14;
  return (
    <Svg vb="30 -8 440 258" label="Driver outline, side section">
      {D > 0 && <polygon className="driverbody" points={outline} />}
      <rect className="panel" x={x0} y={yTop} width={bt} height={panelH} />
      <rect className="panel" x={x0} y={cy + yC} width={bt} height={panelH} />
      <rect className="flange" x={x0 - ft} y={cy - yF} width={ft} height={2 * yF} />
      <text className="note" x={x0 + bt / 2} y={yTop - 4} textAnchor="middle">
        baffle
      </text>
      <Dim
        {...h}
        id={rect ? 'flangeH' : 'flangeDia'}
        label={rect ? 'Flange height' : 'Flange Ø'}
        x1={xFlange}
        y1={cy - yF}
        x2={xFlange}
        y2={cy + yF}
        lx={110}
        ly={64}
        anchor="end"
        ext={[
          [x0 - ft, cy - yF, xFlange - 4, cy - yF],
          [x0 - ft, cy + yF, xFlange - 4, cy + yF],
        ]}
      />
      <Dim
        {...h}
        id={box ? 'cutoutH' : 'cutoutDia'}
        label={box ? 'Cutout height' : 'Cutout Ø'}
        x1={xCutout}
        y1={cy - yC}
        x2={xCutout}
        y2={cy + yC}
        lx={110}
        ly={164}
        anchor="end"
        ext={[
          [x0, cy - yC, xCutout - 4, cy - yC],
          [x0, cy + yC, xCutout - 4, cy + yC],
        ]}
      />
      {cone ? (
        <Dim {...h} id="basketDia" label="Basket Ø" x1={xBasket} y1={cy - yB} x2={xBasket} y2={cy + yB} lx={110} ly={114} anchor="end" />
      ) : (
        // A cylinder's body is the same Ø all the way back: measure it behind the driver, away from the flange dims.
        <Dim
          {...h}
          id={box ? 'bodyH' : 'basketDia'}
          label={box ? 'Body height' : 'Body Ø'}
          x1={xR + 14}
          y1={cy - yB}
          x2={xR + 14}
          y2={cy + yB}
          lx={Math.max(col, xR + 24)}
          ly={cy + 4}
          ext={[
            [xR, cy - yB, xR + 18, cy - yB],
            [xR, cy + yB, xR + 18, cy + yB],
          ]}
        />
      )}
      <Dim
        {...h}
        id="mountDepth"
        label="Mounting depth"
        x1={x0}
        y1={yDepth}
        x2={xR}
        y2={yDepth}
        lx={(x0 + xR) / 2}
        ly={yDepth + 18}
        anchor="middle"
        ext={[
          [x0, yBot, x0, yDepth + 4],
          [xR, cy + rRear, xR, yDepth + 4],
        ]}
      />
      {cone && (
        <>
          <Dim
            {...h}
            id="magnetDia"
            label="Magnet Ø"
            x1={xm + 0.7 * (xR - xm)}
            y1={cy - rm}
            x2={xm + 0.7 * (xR - xm)}
            y2={cy + rm}
            lx={col}
            ly={cy + 4}
          />
          <Dim
            {...h}
            id="magnetDepth"
            label="Magnet depth"
            x1={xm}
            y1={yMagDepth}
            x2={xR}
            y2={yMagDepth}
            lx={col}
            ly={yMagDepth + 4}
            ext={[
              [xm, cy - rm, xm, yMagDepth - 4],
              [xR, cy - rm, xR, yMagDepth - 4],
            ]}
          />
        </>
      )}
    </Svg>
  );
}

/**
 * Driver front view, for a rectangular flange or body: the flange (rounded corners as set), the cutout dashed and the
 * body behind it, drawn to the driver's proportions. Widths across, heights down; the side section gives the depths.
 */
export function DriverFront({ d: driver, ...h }: HotProps & { d: Driver }) {
  const d = drawable(driver);
  const rect = isRectFlange(d);
  const box = shapeOf(d) === 'box';
  const f = flangeOutline(d);
  const c = cutoutOutline(d);
  const b = bodyOutline(d);
  const cx = 200;
  const cy = 112;
  const s = Math.min(150 / Math.max(f.h, c.h, 1), 190 / Math.max(f.w, c.w, 1));
  const fw = (f.w * s) / 2;
  const fh = (f.h * s) / 2;
  const fr = f.r * s;
  const cw = (c.w * s) / 2;
  const ch = (c.h * s) / 2;
  const bw = (b.w * s) / 2;
  const bh = (b.h * s) / 2;
  const xL = cx - fw - 14;
  const xR = cx + fw + 14;
  const yT = cy - fh - 12;
  const yB = cy + fh + 14;
  // Corner radius: from the top-right corner's arc centre out to the arc, at 45°.
  const ac = { x: cx + fw - fr, y: cy - fh + fr };
  const k = fr * Math.SQRT1_2;
  return (
    <Svg vb="20 -14 400 272" label="Driver outline, front view">
      {box && <rect className="driverbody" x={cx - bw} y={cy - bh} width={2 * bw} height={2 * bh} />}
      <rect className="flange" x={cx - fw} y={cy - fh} width={2 * fw} height={2 * fh} rx={fr} ry={fr} />
      <rect className="cutout" x={cx - cw} y={cy - ch} width={2 * cw} height={2 * ch} rx={c.r * s} ry={c.r * s} />
      {rect ? (
        <>
          <Dim
            {...h}
            id="flangeW"
            label="Flange width"
            x1={cx - fw}
            y1={yT}
            x2={cx + fw}
            y2={yT}
            lx={cx}
            ly={yT - 6}
            anchor="middle"
            ext={[
              [cx - fw, cy - fh + fr, cx - fw, yT - 4],
              [cx + fw, cy - fh + fr, cx + fw, yT - 4],
            ]}
          />
          <Dim
            {...h}
            id="flangeH"
            label="Flange height"
            x1={xL}
            y1={cy - fh}
            x2={xL}
            y2={cy + fh}
            lx={xL - 6}
            ly={cy + 4}
            anchor="end"
            ext={[
              [cx - fw + fr, cy - fh, xL - 4, cy - fh],
              [cx - fw + fr, cy + fh, xL - 4, cy + fh],
            ]}
          />
          {fr > 0 && (
            <Dim {...h} id="flangeCornerR" label="Corner radius" x1={ac.x} y1={ac.y} x2={ac.x + k} y2={ac.y - k} lx={xR + 8} ly={cy - fh - 4} />
          )}
        </>
      ) : (
        <Dim
          {...h}
          id="flangeDia"
          label="Flange Ø"
          x1={xL}
          y1={cy - fh}
          x2={xL}
          y2={cy + fh}
          lx={xL - 6}
          ly={cy + 4}
          anchor="end"
          ext={[
            [cx, cy - fh, xL - 4, cy - fh],
            [cx, cy + fh, xL - 4, cy + fh],
          ]}
        />
      )}
      {box ? (
        <>
          <Dim
            {...h}
            id="cutoutW"
            label="Cutout width"
            x1={cx - cw}
            y1={yB}
            x2={cx + cw}
            y2={yB}
            lx={cx}
            ly={yB + 16}
            anchor="middle"
            ext={[
              [cx - cw, cy + ch, cx - cw, yB + 4],
              [cx + cw, cy + ch, cx + cw, yB + 4],
            ]}
          />
          <Dim
            {...h}
            id="cutoutH"
            label="Cutout height"
            x1={xR}
            y1={cy - ch}
            x2={xR}
            y2={cy + ch}
            lx={xR + 6}
            ly={cy + 4}
            ext={[
              [cx + cw, cy - ch, xR + 4, cy - ch],
              [cx + cw, cy + ch, xR + 4, cy + ch],
            ]}
          />
          <Dim
            {...h}
            id="bodyW"
            label="Body width"
            x1={cx - bw}
            y1={yB + 30}
            x2={cx + bw}
            y2={yB + 30}
            lx={cx}
            ly={yB + 46}
            anchor="middle"
            ext={[
              [cx - bw, cy + bh, cx - bw, yB + 34],
              [cx + bw, cy + bh, cx + bw, yB + 34],
            ]}
          />
        </>
      ) : (
        <Dim
          {...h}
          id="cutoutDia"
          label="Cutout Ø"
          x1={xR}
          y1={cy - ch}
          x2={xR}
          y2={cy + ch}
          lx={xR + 6}
          ly={cy + 4}
          ext={[
            [cx, cy - ch, xR + 4, cy - ch],
            [cx, cy + ch, xR + 4, cy + ch],
          ]}
        />
      )}
    </Svg>
  );
}
