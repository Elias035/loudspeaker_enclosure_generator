"""Interaction between a 90° corner and a nearby open end (2D, units of w).

The channel opens through a flanged end into a half-space (a baffle, x < 0 region is the room... here: the room is
the box x in [-Rf, 0], y in [-Rf/2, Rf/2]-ish, see code). The straight leg from the opening plane to the corner's
centreline point has length l (measured along the centreline, like the plan's convention). Compared with the same
geometry with the corner 'unfolded' (straight channel, same centreline length): the difference is the interaction,
since the far field (2D log term) and the corner's own -0.4413 are otherwise identical.
dI(l) = [1/G_bent - 1/G_straight] - (-0.4413). (All per unit depth, units of w.)
"""
import numpy as np
from lap2d import conductance, richardson

CORNER = -0.4413


def bent(n, l, Rf=12.0, B=4.0):
    # room: x in [-Rf, 0], y in [-Rf, Rf]; opening at x = 0, y in [0, 1]; channel leg 1 along +x for x in [0, l+0.5]
    # (corner square x in [l-0.5, l+0.5]), leg 2 along +y from y = 0 to y = B (outlet at y = B), x in [l-0.5, l+0.5].
    h = 1.0 / n
    x0, x1 = -Rf, l + 0.5
    y0, y1 = -Rf, Rf
    nx = int(round((x1 - x0) * n)); ny = int(round((y1 - y0) * n))
    xc = x0 + (np.arange(nx) + 0.5) * h; yc = y0 + (np.arange(ny) + 0.5) * h
    X, Y = np.meshgrid(xc, yc)
    room = X < 0
    leg1 = (X >= 0) & (Y > 0) & (Y < 1)
    leg2 = (X > l - 0.5) & (X < l + 0.5) & (Y > 0)
    fluid = room | leg1 | leg2
    inlet = [('W', fluid[:, 0]), ('S', fluid[0, :] & (xc < 0)), ('N', fluid[-1, :] & (xc < 0))]
    outlet = [('N', fluid[-1, :] & (xc > 0))]
    G = conductance(fluid, inlet, outlet)
    # centreline from x = 0: l + (B - 0.5)
    return 1.0 / G - (l + y1 - 0.5)


def straight(n, L, Rf=12.0):
    h = 1.0 / n
    x0, x1 = -Rf, L
    y0, y1 = -Rf, Rf
    nx = int(round((x1 - x0) * n)); ny = int(round((y1 - y0) * n))
    xc = x0 + (np.arange(nx) + 0.5) * h; yc = y0 + (np.arange(ny) + 0.5) * h
    X, Y = np.meshgrid(xc, yc)
    fluid = (X < 0) | ((Y > 0) & (Y < 1))
    inlet = [('W', fluid[:, 0]), ('S', fluid[0, :] & (xc < 0)), ('N', fluid[-1, :] & (xc < 0))]
    outlet = [('E', fluid[:, -1] & (yc > 0))]
    G = conductance(fluid, inlet, outlet)
    return 1.0 / G - L


if __name__ == '__main__':
    ns = [10, 20, 40]
    ref = richardson(None, [straight(n, 4.0) for n in ns])[0]
    print(f'straight reference (end term incl. far field): {ref:+.4f}')
    for l in [0.5, 0.75, 1.0, 1.5, 2.0, 3.0]:
        v = [bent(n, l) for n in ns]
        e, p = richardson(None, v)
        print(f'l={l:4.2f}  bent {e:+.4f} (p {p:.2f})  interaction {e - ref - CORNER:+.4f}', flush=True)
