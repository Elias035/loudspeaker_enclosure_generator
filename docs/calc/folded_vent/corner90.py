"""Sharp 90° corner in a rectangular channel of width w (in the plane of the turn), optional 45° chamfer (corner block)
across the outer corner. Coordinates in units of w.

Leg 1: y in [0,1], x from -A to 1 (inlet at x = -A). Leg 2: x in [0,1], y from 0 to B (outlet at y = B).
Corner square [0,1]^2; outer corner at (1,0), inner (re-entrant) corner at (0,1).
Centreline: (-A, .5) -> (.5, .5) -> (.5, B), length A + B.  dL/w = 1/G - (A + B).
Chamfer c: the triangle x + (-y) > 1 - c, i.e. cut off the outer corner with a 45° line meeting the outer walls at
distance c from the corner (c in units of w; c = 1 reaches the far side's line through the inner corner).
"""
import sys
import numpy as np
from lap2d import conductance, richardson

A = B = 4.0


def corner(n, c=0.0, A=A, B=B, w2=1.0):
    h = 1.0 / n
    nx = int(round((A + w2) * n)); ny = int(round(B * n))
    xc = -A + (np.arange(nx) + 0.5) * h
    yc = (np.arange(ny) + 0.5) * h
    X, Y = np.meshgrid(xc, yc)
    fluid = ((Y < 1) & (X < w2)) | ((X > 0) & (X < w2) & (Y > 0))
    if c > 0:
        # outer corner at (w2, 0); cut where (X - (w2 - c)) + (c - Y) > c  <=>  X - Y > w2 - c
        fluid &= ~(X - Y > w2 - c)
    inlet = [('W', fluid[:, 0] & (yc < 1))]
    outlet = [('N', fluid[-1, :])]
    G = conductance(fluid, inlet, outlet)
    return 1.0 / G - (A + B) - 0.5 * (w2 - 1) - 0.5 * (1 - 1)  # centreline: leg1 to x = w2/2, leg 2 from y = 1/2


if __name__ == '__main__':
    ns = [16, 32, 64, 128]
    for c in [0.0, 0.25, 0.5, 0.75, 1.0]:
        v = [corner(n, c) for n in ns]
        ex, p = richardson(None, v)
        print(f'c/w={c:4.2f}  ' + '  '.join(f'{x:+.4f}' for x in v) + f'  -> {ex:+.4f} (order {p:.2f})', flush=True)
