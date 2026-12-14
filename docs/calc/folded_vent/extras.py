"""Extra 2D cases: domain-length check, thick dividers, chamfered turn corners, round divider tip, and the spacing at
which two corners stop interacting (U and S/jog)."""
import numpy as np
from lap2d import conductance, richardson
from corner90 import corner
from uturn import uturn


def jog(n, s, A=3.0, B=3.0):
    """S-bend: leg 1 along +x (y in [0,1]) to x = 1, up through x in [0,1] to y = 2 + s, then leg 3 along +x
    (y in [1+s, 2+s]) from x = 0. Straight between the two corner squares: s. Centreline (A + 0.5) + (1 + s) + (B + 0.5)."""
    h = 1.0 / n
    nx = int(round((A + 1 + B) * n)); ny = int(round((2 + s) * n))
    xc = -A + (np.arange(nx) + 0.5) * h; yc = (np.arange(ny) + 0.5) * h
    X, Y = np.meshgrid(xc, yc)
    fluid = ((Y < 1) & (X < 1)) | ((X > 0) & (X < 1)) | ((Y > 1 + s) & (X > 0))
    G = conductance(fluid, [('W', fluid[:, 0] & (yc < 1))], [('E', fluid[:, -1] & (yc > 1 + s))])
    return 1.0 / G - (A + B + 2 + s)


def ex(f, ns, *a, **k):
    v = [f(n, *a, **k) for n in ns]
    e, p = richardson(None, v)
    return e, p, v


if __name__ == '__main__':
    ns = [20, 40, 80, 160]
    print('# domain length check')
    print('corner A=B=4: %+.4f' % ex(corner, [16, 32, 64, 128])[0])
    print('corner A=B=6: %+.4f' % ex(corner, [16, 32, 64, 128], 0.0, 6.0, 6.0)[0])
    print('uturn g=1 t=.5 A=3: %+.4f' % ex(uturn, ns, 1.0, 0.5)[0])
    print('uturn g=1 t=.5 A=5: %+.4f' % ex(uturn, ns, 1.0, 0.5, A=5.0)[0])
    print('# thick divider t = 2 (C_tip; large-t slope should be 1/g)')
    for g in [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0]:
        e = ex(uturn, ns, g, 2.0)[0]
        print(f't=2.00 g={g:4.2f} C_tip {e:+.4f}', flush=True)
    print('# chamfered outer turn corners (c), g = 1')
    for t in [0.25, 0.5]:
        for c in [0.5, 1.0]:
            e = ex(uturn, ns, 1.0, t, c)[0]
            print(f't={t:4.2f} g=1.00 c={c:4.2f} C_tip {e:+.4f}', flush=True)
    print('# half-round divider tip (tip at x = 0), g measured from the tip')
    for t in [0.25, 0.5, 1.0]:
        for g in [0.75, 1.0, 1.5]:
            e, p, v = ex(uturn, ns, g, t, 0.0, True)
            print(f'round t={t:4.2f} g={g:4.2f} C_tip {e:+.4f} (p {p:.2f})', flush=True)
    print('# S-bend (jog) of two opposite 90° corners, straight s between corner squares; independent = -0.8826')
    for s in [0.0, 0.25, 0.5, 1.0, 2.0]:
        e, p, v = ex(jog, ns, s)
        print(f'jog s={s:4.2f} dL {e:+.4f} (p {p:.2f})', flush=True)
