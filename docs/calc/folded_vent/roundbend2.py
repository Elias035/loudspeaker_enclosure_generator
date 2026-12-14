"""Round-tube 90° bends with the fractional-face solver (lap3df). See roundbend.py for the geometry.
dL = S_h / G - L_centreline, S_h = the discrete open area of the inlet face (equal to the outlet's to sampling accuracy).
"""
import sys
import numpy as np
from lap3df import solve


def bend(N, kind='mitre', RD=0.0, A=2.5, B=2.5, m=4):
    a = float(N); D = 2 * a; R = RD * D
    if kind == 'mitre':
        def pred(X, Y, Z):
            return (((Y ** 2 + Z ** 2) < a * a) & (X + Y < 0)) | (((X ** 2 + Z ** 2) < a * a) & (X + Y >= 0))
        xr = (-A * D, a + 2); yr = (-(a + 2), B * D)
    else:
        def pred(X, Y, Z):
            leg1 = ((Y ** 2 + Z ** 2) < a * a) & (X < 0)
            leg2 = (((X - R) ** 2 + Z ** 2) < a * a) & (Y >= R)
            rho = np.sqrt(X ** 2 + (Y - R) ** 2)
            tor = (X >= 0) & (Y < R) & (((rho - R) ** 2 + Z ** 2) < a * a)
            return leg1 | leg2 | tor
        xr = (-A * D, R + a + 2); yr = (-(a + 2), R + B * D)
    xs = np.arange(np.floor(xr[0]), np.ceil(xr[1])) + 0.5
    ys = np.arange(np.floor(yr[0]), np.ceil(yr[1])) + 0.5
    zs = np.arange(0, int(np.ceil(a)) + 2) + 0.5
    G, Sin, Sout = solve(pred, xs, ys, zs, m)
    xin = xs[0] - 0.5; yout = ys[-1] + 0.5
    if kind == 'mitre':
        Lcl = -xin + yout
    else:
        Lcl = -xin + np.pi * R / 2 + (yout - R)
    S = 0.5 * (Sin + Sout)
    return (S / G - Lcl) / D, Sin / (np.pi * a * a / 2), Sout / (np.pi * a * a / 2)


if __name__ == '__main__':
    kind = sys.argv[1]; RD = float(sys.argv[2]); Ns = [int(x) for x in sys.argv[3].split(',')]
    for N in Ns:
        v, si, so = bend(N, kind, RD)
        print(f'{kind} R/D={RD} a={N}: dL/D = {v:+.4f}  (S_in/S {si:.4f}, S_out/S {so:.4f})', flush=True)
