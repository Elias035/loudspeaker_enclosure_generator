"""180° turn around a divider in a rectangular channel. Units of w (channel width in the plane of the turn; both legs
the same width).

Leg 1: y in [0,1], flowing +x, from x = -A (inlet) to the divider tip at x = 0.
Divider: y in [1, 1+t], x < 0 (square tip at x = 0, or a half-round tip ending at x = 0 when round=True).
Leg 2: y in [1+t, 2+t], flowing -x, back to x = -A (outlet).
End wall at x = g (the turn gap: divider tip to end wall). Outer corners of the turn region optionally chamfered (c).

Results, two conventions:
  C_tip = 1/G - 2A : L_eq = L1 + L2 + C_tip·w with L1, L2 each measured along its leg to the divider-tip plane.
  dL_cl = C_tip - (g + 1 + t) : against the polyline centreline (leg centre to x = g/2, across, back).
"""
import sys
import numpy as np
from lap2d import conductance, richardson

A = 3.0


def uturn(n, g, t, c=0.0, round_tip=False, A=A):
    h = 1.0 / n
    nx = int(round((A + g) * n)); ny = int(round((2 + t) * n))
    assert abs(nx - (A + g) * n) < 1e-9 and abs(ny - (2 + t) * n) < 1e-9, 'g, t must be multiples of 1/n'
    xc = -A + (np.arange(nx) + 0.5) * h
    yc = (np.arange(ny) + 0.5) * h
    X, Y = np.meshgrid(xc, yc)
    if round_tip:
        r = t / 2; yc0 = 1 + r
        div = (Y > 1) & (Y < 1 + t) & ((X < -r) | ((X + r) ** 2 + (Y - yc0) ** 2 < r * r))
    else:
        div = (Y > 1) & (Y < 1 + t) & (X < 0)
    fluid = ~div
    if c > 0:
        H = 2 + t
        fluid &= ~((X - g) + (0 - Y) > -c)  # bottom-right corner (g, 0)
        fluid &= ~((X - g) + (Y - H) > -c)  # top-right corner (g, H)
    inlet = [('W', fluid[:, 0] & (yc < 1))]
    outlet = [('W', fluid[:, 0] & (yc > 1 + t))]
    G = conductance(fluid, inlet, outlet)
    return 1.0 / G - 2 * A


if __name__ == '__main__':
    ns = [20, 40, 80, 160]
    gs = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0]
    ts = [0.1, 0.25, 0.5, 1.0]
    for t in ts:
        for g in gs:
            v = [uturn(n, g, t) for n in ns]
            ex, p = richardson(None, v)
            print(f't={t:4.2f} g={g:4.2f}  ' + ' '.join(f'{x:+.4f}' for x in v) +
                  f'  C_tip -> {ex:+.4f} (p {p:.2f})  dL_cl {ex - (g + 1 + t):+.4f}', flush=True)
