"""Reference implementation of the folded-vent rules in src/core/ventFold.ts (for the test values of ventFold.test.ts).
Every correction dL is the change of effective length against the polyline through the corner points (negative = the
fold counts for less). Lengths in mm.
"""
import math

# 90° corner, rectangular channel: dL / w against the chamfer (corner block) c / w on the outer corner.
CORNER_CHAMFER = [(0, -0.4413), (0.25, -0.4407), (0.5, -0.4315), (0.75, -0.3912), (1.0, -0.2794)]

# 180° turn around a divider: C_tip(g/w, t/w); dL / w = C_tip - (g/w + 1 + t/w).
TURN_G = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0]
TURN_T = [0.05, 0.1, 0.25, 0.5, 1.0, 2.0]
TURN_C = [
    [1.3269, 1.1229, 1.0379, 1.0002, 0.9830, 0.9714, 0.9684],  # t/w 0.05
    [1.4473, 1.2129, 1.1147, 1.0706, 1.0502, 1.0362, 1.0324],  # 0.1
    [1.7733, 1.4487, 1.3103, 1.2461, 1.2152, 1.1926, 1.1856],  # 0.25
    [2.2844, 1.8036, 1.5933, 1.4913, 1.4395, 1.3983, 1.3835],  # 0.5
    [3.2870, 2.4795, 2.1127, 1.9236, 1.8199, 1.7272, 1.6848],  # 1
    [5.2871, 3.8140, 3.1173, 2.7345, 2.5071, 2.2750, 2.1337],  # 2
]

# Round elbows: dL / D against R / D (R = centreline radius; 0 = mitre), axes-intersection polyline.
ELBOW90 = [(0, -0.392), (0.5, -0.374), (0.75, -0.434), (1.0, -0.517), (1.5, -0.708), (2.0, -0.909), (3.0, -1.321)]
ELBOW45 = [(0, -0.079), (0.5, -0.073), (1.0, -0.079), (2.0, -0.109)]


def interp(table, x):
    """Linear; beyond the ends the end segment extended. Returns (value, beyond)."""
    n = len(table)
    beyond = x > table[-1][0] + 1e-9 or x < table[0][0] - 1e-9
    i = 1
    while i < n - 1 and x > table[i][0]:
        i += 1
    (x0, y0), (x1, y1) = table[i - 1], table[i]
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0), beyond


def corner_rect(w, chamfer=0.0):
    v, beyond = interp(CORNER_CHAMFER, min(chamfer / w, 1.0))
    return v * w, beyond or chamfer > w + 1e-9


def turn_rect(w, gap, divider, chamfer=0.0):
    g, t = gap / w, divider / w
    approx = g < TURN_G[0] - 1e-9 or g > TURN_G[-1] + 1e-9  # t beyond 2 w: slope 1/g, well founded
    gq = min(max(g, TURN_G[0]), TURN_G[-1])
    tq = max(t, TURN_T[0])
    # interpolate along g on each t row, then along t (extending the last segment beyond t = 2)
    col = [(TURN_T[i], interp(list(zip(TURN_G, TURN_C[i])), gq)[0]) for i in range(len(TURN_T))]
    c, _ = interp(col, tq)
    dl = c - (g + 1 + t)
    if chamfer > 0:
        dl += 2 * (corner_rect(1.0, chamfer / w)[0] - CORNER_CHAMFER[0][1])
    return dl * w, approx


def elbow_formula(D, R, angle):
    """Large-radius bends: analytic bend-body term + axes-crossing offset (junction term ~ 0 for R/D >= 2)."""
    th = math.radians(angle); b = D / (2 * R)
    f = b * b / (2 * (1 - math.sqrt(1 - b * b)))
    return -R * th * (1 - f) + R * (th - 2 * math.tan(th / 2))


def elbow_round(D, R=0.0, angle=90):
    table = ELBOW90 if angle == 90 else ELBOW45
    if R / D > table[-1][0]:
        return elbow_formula(D, R, angle), False
    v, _ = interp(table, R / D)
    return v * D, False


if __name__ == '__main__':
    cases = [
        ('corner', lambda: corner_rect(40)),
        ('corner c=20', lambda: corner_rect(40, 20)),
        ('corner c=40', lambda: corner_rect(40, 40)),
        ('corner c=60 (beyond)', lambda: corner_rect(40, 60)),
        ('turn w40 g40 t18', lambda: turn_rect(40, 40, 18)),
        ('turn w40 g60 t18', lambda: turn_rect(40, 60, 18)),
        ('turn w50 g50 t12', lambda: turn_rect(50, 50, 12)),
        ('turn w30 g45 t6', lambda: turn_rect(30, 45, 6)),
        ('turn w60 g60 t1', lambda: turn_rect(60, 60, 1)),
        ('turn w40 g40 t100 (t beyond)', lambda: turn_rect(40, 40, 100)),
        ('turn w40 g160 t18 (g beyond)', lambda: turn_rect(40, 160, 18)),
        ('turn w40 g40 t18 c20', lambda: turn_rect(40, 40, 18, 20)),
        ('elbow90 D104.6 mitre', lambda: elbow_round(104.6)),
        ('elbow90 D104.6 R78.45', lambda: elbow_round(104.6, 78.45)),
        ('elbow90 D104.6 R104.6', lambda: elbow_round(104.6, 104.6)),
        ('elbow90 D85.6 R400 (formula)', lambda: elbow_round(85.6, 400)),
        ('elbow45 D104.6 mitre', lambda: elbow_round(104.6, 0, 45)),
        ('elbow45 D104.6 R104.6', lambda: elbow_round(104.6, 104.6, 45)),
        ('elbow90 table end check R/D 3 formula', lambda: (elbow_formula(1, 3, 90), False)),
        ('elbow45 table end check R/D 2 formula', lambda: (elbow_formula(1, 2, 45), False)),
    ]
    for name, f in cases:
        v, ap = f()
        print(f'{name:40s} dL = {v:+9.3f} mm   add {-v:+8.2f} mm{"   approximate" if ap else ""}')
    S = 9340; D1 = math.sqrt(4 * S / math.pi); Leff = 244 + 0.732 * D1
    print('example D1 %.2f Leff %.1f' % (D1, Leff))
    for name, dl in [('L corner', corner_rect(40)[0]), ('U turn t18', turn_rect(40, 40, 18)[0])]:
        print(name, 'Fb change if ignored %.2f %%' % (-dl / (2 * Leff) * 100))
