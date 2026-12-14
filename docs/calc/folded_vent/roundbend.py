"""90° bends of a round tube (radius a, D = 2a): mitre (sharp) and toroidal (centreline radius R).

Grid: h = 1, a = N cells; half domain z > 0 (bend plane z = 0 is a symmetry plane).
Leg 1 along x (axis y = 0), from x = -A·D (inlet) to the bend; leg 2 along y (axis x = xc2), to y = +B·D (outlet).
- Mitre: both axes meet at the origin; leg 1 is x + y < 0, leg 2 x + y > 0. Centreline A·D + B·D.
- Torus: leg 1 to x = 0; quarter torus about the centre (0, R); leg 2 axis x = R from y = R. Centreline A·D + π R/2 + (B·D - R)
  with the outlet at y = B·D + R... (see code).
dL = S_h / G - L_centreline, with S_h the discrete cross-section of a straight leg (cell count), so the staircase area
error of the straight parts cancels exactly. dL / D extrapolated over three resolutions (first order assumed for the
staircase boundary; the observed order is printed).
"""
import sys
import numpy as np
from lap3d import conductance3


def bend(N, kind='mitre', RD=0.0, A=2.5, B=2.5):
    a = float(N); D = 2 * a
    R = RD * D
    Lx0 = A * D
    if kind == 'mitre':
        x0, x1 = -Lx0, a + 1
        y0, y1 = -(a + 1), B * D
    else:
        x0, x1 = -Lx0, R + a + 1
        y0, y1 = -(a + 1), R + B * D
    xs = np.arange(np.floor(x0), np.ceil(x1)) + 0.5
    ys = np.arange(np.floor(y0), np.ceil(y1)) + 0.5
    zs = np.arange(0, int(np.ceil(a)) + 1) + 0.5
    # snap inlet/outlet planes to the grid edges
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij')
    if kind == 'mitre':
        leg1 = (Y ** 2 + Z ** 2 < a * a) & (X + Y < 0)
        leg2 = (X ** 2 + Z ** 2 < a * a) & (X + Y >= 0)
        fluid = leg1 | leg2
        Lcl = (0 - (xs[0] - 0.5)) + ((ys[-1] + 0.5) - 0)
    else:
        leg1 = (Y ** 2 + Z ** 2 < a * a) & (X < 0)
        leg2 = ((X - R) ** 2 + Z ** 2 < a * a) & (Y >= R)
        rho = np.sqrt(X ** 2 + (Y - R) ** 2)
        tor = (X >= 0) & (Y < R) & ((rho - R) ** 2 + Z ** 2 < a * a)
        fluid = leg1 | leg2 | tor
        St = tor.sum() / (np.pi * R / 2) if R > 0 else None  # discrete torus section (volume / centreline)
        Lcl = (0 - (xs[0] - 0.5)) + ((ys[-1] + 0.5) - R)
        # the bend's own straight-run resistance, with its discrete section (cancels the staircase area error)
        Lcl += np.pi * R / 2 * (fluid[0, :, :].sum() / St)
    inl = fluid[0, :, :]
    outl = fluid[:, -1, :]
    S_h = inl.sum()  # half section, cells (h = 1)
    assert S_h == outl.sum(), (S_h, outl.sum())
    G = conductance3(fluid, inl, outl, 0, 0, 1, -1)
    dL = S_h / G - Lcl
    return dL / D


if __name__ == '__main__':
    kind = sys.argv[1]
    RD = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
    Ns = [int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else [6, 9, 12, 18]
    vals = []
    for N in Ns:
        v = bend(N, kind, RD)
        vals.append(v)
        print(f'{kind} R/D={RD} a={N}: dL/D = {v:+.4f}', flush=True)
