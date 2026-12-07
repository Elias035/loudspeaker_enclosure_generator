import type { ReactNode } from 'react';
import type { DriverShapeKind, VentSpec, VerticalAlign } from '../core/types';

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

const Svg = ({ vb, label, children }: { vb: string; label: string; children: ReactNode }) => (
  <svg className="baffle schematic" viewBox={vb} role="img" aria-label={label}>
    {children}
  </svg>
);

/** Side section: baffle at the front (left), panels top, bottom and back. */
export function PanelsDiagram(h: HotProps) {
  return (
    <Svg vb="0 0 440 200" label="Panel and baffle thickness, side section">
      <rect className="panel" x={130} y={20} width={22} height={160} />
      <rect className="panel" x={152} y={20} width={148} height={12} />
      <rect className="panel" x={152} y={168} width={148} height={12} />
      <rect className="panel" x={288} y={32} width={12} height={136} />
      <rect className="inner" x={152} y={32} width={136} height={136} />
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
  const bottom = align === 'bottom';
  return {
    topActive: top,
    bottomActive: bottom,
    top: `Top margin (${top ? 'sets position' : 'min only'})`,
    bottom: `Bottom margin (${bottom ? 'sets position' : 'min only'})`,
  };
}

/** Front view: tweeter over woofer on a baffle taller than needed, placed per Driver position. */
export function LayoutDiagram({ align, ...h }: HotProps & { align: VerticalAlign }) {
  const m = marginLabels(align);
  const spare = 44;
  const shift = align === 'top' ? 0 : align === 'center' ? spare / 2 : spare;
  const top = 10;
  const bot = 10 + 232 + spare;
  const ty = top + 20 + shift + 34; // tweeter centre
  const wy = ty + 34 + 12 + 56; // woofer centre
  const posHot = h.hot === 'layout.align';
  return (
    <Svg vb="0 0 470 296" label="Baffle layout, front view">
      <rect className="panel" x={120} y={top} width={160} height={bot - top} />
      <circle className="flange" cx={200} cy={ty} r={34} />
      <circle className="cutout" cx={200} cy={ty} r={26} />
      <circle className="flange" cx={200} cy={wy} r={56} />
      <circle className="cutout" cx={200} cy={wy} r={47} />
      <Dim
        {...h}
        id="layout.marginTop"
        label={m.top}
        inactive={!m.topActive}
        alsoHot={posHot && m.topActive}
        x1={300}
        y1={top}
        x2={300}
        y2={ty - 34}
        lx={310}
        ly={(top + ty - 34) / 2 + 4}
        ext={[
          [280, top, 304, top],
          [200, ty - 34, 304, ty - 34],
        ]}
      />
      <Dim
        {...h}
        id="layout.gap"
        label="Driver flange gap"
        x1={300}
        y1={ty + 34}
        x2={300}
        y2={wy - 56}
        lx={310}
        ly={ty + 44}
        ext={[
          [200, ty + 34, 304, ty + 34],
          [200, wy - 56, 304, wy - 56],
        ]}
      />
      <Dim
        {...h}
        id="layout.marginBottom"
        label={m.bottom}
        inactive={!m.bottomActive}
        alsoHot={posHot && m.bottomActive}
        x1={300}
        y1={wy + 56}
        x2={300}
        y2={bot}
        lx={310}
        ly={(wy + 56 + bot) / 2 + 4}
        ext={[
          [200, wy + 56, 304, wy + 56],
          [280, bot, 304, bot],
        ]}
      />
      <Dim {...h} id="layout.marginSide" label="Side margin (min)" x1={120} y1={wy} x2={144} y2={wy} lx={112} ly={wy + 4} anchor="end" />
    </Svg>
  );
}

/** Side section: driver at the top of the baffle, vent tube below it (when vented). */
export function ClearancesDiagram({ vented, ...h }: HotProps & { vented: boolean }) {
  const H = vented ? 236 : 180;
  return (
    <Svg vb={`0 -10 440 ${H + 20}`} label="Clearances, side section">
      <rect className="panel" x={110} y={10} width={10} height={H} />
      <rect className="panel" x={120} y={10} width={180} height={10} />
      <rect className="panel" x={120} y={H} width={180} height={10} />
      <rect className="panel" x={290} y={20} width={10} height={H - 20} />
      <rect className="inner" x={120} y={20} width={170} height={H - 20} />
      <rect className="flange" x={106} y={26} width={4} height={148} />
      <rect className="driverbody" x={110} y={34} width={116} height={132} />
      <Dim {...h} id="clearances.basket" label="Driver side" x1={170} y1={20} x2={170} y2={34} lx={170} ly={2} anchor="middle" />
      <Dim {...h} id="clearances.rear" label="Driver back" x1={226} y1={100} x2={290} y2={100} lx={310} ly={104} />
      {vented && (
        <>
          <g className="vent">
            <rect x={110} y={188} width={130} height={26} />
            <rect className="bore" x={110} y={192} width={130} height={18} />
          </g>
          <Dim {...h} id="vent.sideClearance" label="Vent side" x1={180} y1={214} x2={180} y2={H} lx={310} ly={232} />
          <Dim {...h} id="vent.endGap" label="Vent back" x1={240} y1={201} x2={290} y2={201} lx={310} ly={205} />
        </>
      )}
    </Svg>
  );
}

interface VentViewProps extends HotProps {
  /** Ids of the dimensions to draw; each section's diagram shows only its own fields. */
  show: string[];
}

/** Front view: vent(s) below the bottom driver's flange, inside the panels. */
export function VentFront({ vent, show, ...h }: VentViewProps & { vent: VentSpec }) {
  const pair = vent.count === 2;
  const R = 30; // outer half-size
  const r = 22; // inner half-size
  const cy = 88;
  const xs = pair ? [112 + 14 + R, 308 - 14 - R] : [210];
  const cx0 = xs[0];
  const cxl = xs[xs.length - 1];
  const round = vent.shape === 'round';
  const on = (id: string) => show.includes(id);
  const tube = (cx: number, k: number) =>
    round ? (
      <g key={k} className="vent">
        <circle cx={cx} cy={cy} r={R} />
        <circle className="bore" cx={cx} cy={cy} r={r} />
      </g>
    ) : (
      <g key={k} className="vent">
        <rect x={cx - R} y={cy - R} width={2 * R} height={2 * R} />
        <rect className="bore" x={cx - r} y={cy - r} width={2 * r} height={2 * r} />
      </g>
    );

  return (
    <Svg vb="70 0 420 152" label="Vent, front view">
      <rect className="panel" x={100} y={-2} width={220} height={146} />
      <rect className="inner" x={112} y={-2} width={196} height={134} />
      <circle className="flange" cx={210} cy={-30} r={80} />
      <circle className="cutout" cx={210} cy={-30} r={68} />
      {xs.map(tube)}
      {on('vent.flangeGap') && (
        <Dim
          {...h}
          id="vent.flangeGap"
          label="Vent and driver gap"
          x1={cx0}
          y1={50}
          x2={cx0}
          y2={cy - r}
          lx={330}
          ly={44}
          ext={cx0 !== 210 ? [[210, 50, cx0 - 4, 50]] : []}
        />
      )}
      {on('vent.size') && (
        <Dim
          {...h}
          id="vent.size"
          label="Inner size (each)"
          x1={cxl - r}
          y1={cy}
          x2={cxl + r}
          y2={cy}
          lx={330}
          ly={70}
        />
      )}
      {on('vent.wall') && (
        <Dim {...h} id="vent.wall" label="Wall thickness" x1={cxl + r} y1={cy} x2={cxl + R} y2={cy} lx={330} ly={92} />
      )}
      {on('vent.sideClearance') &&
        (pair ? (
          <Dim
            {...h}
            id="vent.sideClearance"
            label="Vent side"
            x1={cxl + R}
            y1={cy}
            x2={308}
            y2={cy}
            lx={330}
            ly={92}
          />
        ) : (
          <Dim
            {...h}
            id="vent.sideClearance"
            label="Vent side"
            x1={cx0}
            y1={cy + R}
            x2={cx0}
            y2={132}
            lx={330}
            ly={128}
          />
        ))}
    </Svg>
  );
}

/** Side section: the tube through the baffle, running back towards the rear panel. */
export function VentSide({ show, ...h }: VentViewProps) {
  return (
    <Svg vb="70 0 420 96" label="Vent, side section of the bottom of the box">
      <rect className="panel" x={100} y={-2} width={12} height={94} />
      <rect className="panel" x={112} y={84} width={196} height={8} />
      <rect className="panel" x={308} y={-2} width={12} height={94} />
      <rect className="inner" x={112} y={-2} width={196} height={86} />
      <g className="vent">
        <rect x={100} y={33} width={150} height={30} />
        <rect className="bore" x={100} y={37} width={150} height={22} />
      </g>
      {show.includes('vent.length') && (
        <Dim
          {...h}
          id="vent.length"
          label="Vent length (incl. panel)"
          x1={100}
          y1={24}
          x2={250}
          y2={24}
          lx={330}
          ly={22}
          ext={[[250, 33, 250, 20]]}
        />
      )}
      {show.includes('vent.endGap') && (
        <Dim {...h} id="vent.endGap" label="Vent back" x1={250} y1={48} x2={308} y2={48} lx={330} ly={52} />
      )}
    </Svg>
  );
}

/**
 * Driver definition, side section through the baffle (cut away). Generic outline per shape kind, not the
 * driver's real proportions. Dimension ids are the Driver field names.
 */
export function DriverDiagram({ shape, ...h }: HotProps & { shape: DriverShapeKind }) {
  const cone = shape === 'cone';
  const body = cone ? '150,48 250,75 300,75 300,145 250,145 150,172' : '150,48 300,48 300,172 150,172';
  return (
    <Svg vb="30 -8 400 258" label="Driver outline, side section">
      <rect className="panel" x={150} y={10} width={14} height={30} />
      <rect className="panel" x={150} y={180} width={14} height={30} />
      <polygon className="driverbody" points={body} />
      <rect className="flange" x={144} y={30} width={6} height={160} />
      <text className="note" x={157} y={6} textAnchor="middle">
        baffle
      </text>
      <Dim
        {...h}
        id="flangeDia"
        label="Flange Ø"
        x1={118}
        y1={30}
        x2={118}
        y2={190}
        lx={110}
        ly={64}
        anchor="end"
        ext={[
          [144, 30, 114, 30],
          [144, 190, 114, 190],
        ]}
      />
      <Dim
        {...h}
        id="cutoutDia"
        label="Cutout Ø"
        x1={134}
        y1={40}
        x2={134}
        y2={180}
        lx={110}
        ly={164}
        anchor="end"
        ext={[
          [150, 40, 130, 40],
          [150, 180, 130, 180],
        ]}
      />
      <Dim {...h} id="basketDia" label={cone ? 'Basket Ø' : 'Body Ø'} x1={157} y1={50} x2={157} y2={170} lx={110} ly={114} anchor="end" />
      <Dim
        {...h}
        id="mountDepth"
        label="Mounting depth"
        x1={150}
        y1={224}
        x2={300}
        y2={224}
        lx={225}
        ly={242}
        anchor="middle"
        ext={[
          [150, 210, 150, 228],
          [300, cone ? 145 : 172, 300, 228],
        ]}
      />
      {cone && (
        <>
          <Dim {...h} id="magnetDia" label="Magnet Ø" x1={285} y1={75} x2={285} y2={145} lx={320} ly={114} />
          <Dim
            {...h}
            id="magnetDepth"
            label="Magnet depth"
            x1={250}
            y1={60}
            x2={300}
            y2={60}
            lx={275}
            ly={50}
            anchor="middle"
            ext={[
              [250, 75, 250, 56],
              [300, 75, 300, 56],
            ]}
          />
        </>
      )}
    </Svg>
  );
}
