"""Round tube along a polyline in the x-y plane, each corner either a mitre or a toroidal bend of centreline radius R.
Used for 45° bends: leg 1 along +x, a middle segment at 45°, leg 2 along +y (two 45° bends; legs grid-aligned so the
ports are exact). dL = S/G - (polyline length through the corner points), i.e. the axes-intersection convention.
Fractional-face solver (lap3df), half domain z > 0.
"""
import sys
import numpy as np
from lap3df import solve


def make_pred(P, a, R):
    """P: corner points (2D) incl. a far start and a far end point. R: list of radii per interior corner (0 = mitre)."""
    P = [np.asarray(p, float) for p in P]
    d = [(P[i + 1] - P[i]) / np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)]
    a2 = a * a

    def pred(X, Y, Z):
        inside = np.zeros(X.shape, bool)
        if all(r == 0 for r in R):
            for i in range(len(d)):
                ux, uy = d[i]
                rx, ry = X - P[i][0], Y - P[i][1]
                along = rx * ux + ry * uy
                perp2 = (rx - along * ux) ** 2 + (ry - along * uy) ** 2 + Z ** 2
                m = perp2 < a2
                if i > 0:  # cut by the mitre plane at P[i]
                    n = d[i - 1] + d[i]
                    m &= (rx * n[0] + ry * n[1]) >= 0
                if i < len(d) - 1:
                    n = d[i] + d[i + 1]
                    m &= ((X - P[i + 1][0]) * n[0] + (Y - P[i + 1][1]) * n[1]) < 0
                inside |= m
            return inside
        # toroidal corners: the tube is everything within a of the rounded centreline
        # straight pieces between tangent points
        tpts = []  # (start, end) tangent-limited extents along each segment
        arcs = []
        cut = [0.0] * (len(d) + 1)
        for j in range(1, len(d)):
            th = np.arccos(np.clip(np.dot(d[j - 1], d[j]), -1, 1))
            t = R[j - 1] * np.tan(th / 2)
            cut[j] = t
            # arc centre: from the tangent point on segment j-1, perpendicular towards the inside of the turn
            T1 = P[j] - d[j - 1] * t
            nrm = np.array([-d[j - 1][1], d[j - 1][0]])
            if d[j - 1][0] * d[j][1] - d[j - 1][1] * d[j][0] < 0: nrm = -nrm
            C = T1 + nrm * R[j - 1]
            arcs.append((C, R[j - 1], T1, P[j] + d[j] * t))
        for i in range(len(d)):
            ux, uy = d[i]
            rx, ry = X - P[i][0], Y - P[i][1]
            along = rx * ux + ry * uy
            L = np.linalg.norm(P[i + 1] - P[i])
            lo = cut[i] if i > 0 else -np.inf
            hi = L - cut[i + 1] if i < len(d) - 1 else np.inf
            perp2 = (rx - along * ux) ** 2 + (ry - along * uy) ** 2 + Z ** 2
            inside |= (perp2 < a2) & (along >= lo) & (along <= hi)
        for C, r, T1, T2 in arcs:
            rx, ry = X - C[0], Y - C[1]
            rho = np.sqrt(rx ** 2 + ry ** 2)
            # within the angular sector between the radii to T1 and T2
            v1 = T1 - C; v2 = T2 - C
            s1 = v1[0] * ry - v1[1] * rx; s2 = rx * v2[1] - ry * v2[0]
            sgn = np.sign(v1[0] * v2[1] - v1[1] * v2[0])
            sector = (s1 * sgn >= 0) & (s2 * sgn >= 0)
            inside |= sector & ((rho - r) ** 2 + Z ** 2 < a2)
        return inside
    return pred


def run(N, angle_pair=True, RD=0.0, mid=2.0, A=2.5, B=2.5):
    a = float(N); D = 2 * a; R = RD * D
    if angle_pair:
        s = mid * D
        P1 = np.array([0.0, 0.0]); P2 = P1 + s * np.array([1, 1]) / np.sqrt(2)
        xin = -A * D; yout = P2[1] + B * D
        P = [(xin - 10 * D, 0.0), P1, P2, (P2[0], yout + 10 * D)]
        Rs = [R, R]
        poly = (0 - xin) + s + (yout - P2[1])
        xr = (xin, P2[0] + a + 2); yr = (-(a + 2), yout)
    else:
        xin = -A * D; yout = B * D
        P = [(xin - 10 * D, 0.0), (0.0, 0.0), (0.0, yout + 10 * D)]
        Rs = [R]
        poly = -xin + yout
        xr = (xin, a + 2 + 0.0); yr = (-(a + 2), yout)
    # snap the port planes to cell faces
    x0 = np.floor(xr[0]); y1 = np.ceil(yr[1])
    xs = np.arange(x0, np.ceil(xr[1])) + 0.5
    ys = np.arange(np.floor(yr[0]), y1) + 0.5
    zs = np.arange(0, int(np.ceil(a)) + 2) + 0.5
    poly += (xin - x0) + (y1 - yout)
    pred = make_pred(P, a, Rs)
    G, Sin, Sout = solve(pred, xs, ys, zs)
    S = 0.5 * (Sin + Sout)
    return (S / G - poly) / D


if __name__ == '__main__':
    mode = sys.argv[1]; RD = float(sys.argv[2]); Ns = [int(x) for x in sys.argv[3].split(',')]
    for N in Ns:
        v = run(N, mode == 'pair45', RD)
        print(f'{mode} R/D={RD} a={N}: dL/D = {v:+.4f}' + (f'  per 45° bend {v / 2:+.4f}' if mode == 'pair45' else ''), flush=True)
