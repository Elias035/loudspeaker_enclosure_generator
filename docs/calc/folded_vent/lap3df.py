"""3D potential-flow solver with fractional face areas (smooth walls on a Cartesian grid).

Each face between two cells gets a conductance equal to its open (air) fraction, sampled on an m×m sub-grid of the
face. This represents the wall position to sub-cell accuracy, so curved walls (round tubes, tori) converge far more
smoothly than with a staircase mask. Grid spacing h = 1. Half domain z > 0 (symmetry plane z = 0).
Dirichlet phi = 0 on the inlet face x = x0, phi = 1 on the outlet face y = y1 (open fraction weighted, half-cell
distance).
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla


def face_fraction(pred, xs, ys, zs, axis, m=4):
    """Open fraction of the faces normal to `axis` located at the upper side of each cell along that axis
    (shape (nx, ny, nz); the last layer is the domain boundary face). pred(X, Y, Z) -> bool."""
    off = (np.arange(m) + 0.5) / m - 0.5
    acc = np.zeros((len(xs), len(ys), len(zs)))
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij')
    for o1 in off:
        for o2 in off:
            if axis == 0: acc += pred(X + 0.5, Y + o1, Z + o2)
            elif axis == 1: acc += pred(X + o1, Y + 0.5, Z + o2)
            else: acc += pred(X + o1, Y + o2, Z + 0.5)
    return acc / (m * m)


def solve(pred, xs, ys, zs, m=4, tol=1e-11):
    nx, ny, nz = len(xs), len(ys), len(zs)
    Fx = face_fraction(pred, xs, ys, zs, 0, m)
    Fy = face_fraction(pred, xs, ys, zs, 1, m)
    Fz = face_fraction(pred, xs, ys, zs, 2, m)
    # inlet: faces at x = xs[0] - 0.5 ; outlet: faces at y = ys[-1] + 0.5
    X, Y, Z = np.meshgrid(np.array([xs[0] - 1.0]), ys, zs, indexing='ij')
    Fin = face_fraction(pred, np.array([xs[0] - 1.0]), ys, zs, 0, m)[0]  # faces at x = xs[0] - 0.5
    Fout = Fy[:, -1, :].copy()
    Fx[-1, :, :] = 0; Fy[:, -1, :] = 0; Fz[:, :, -1] = 0
    active = np.zeros((nx, ny, nz), bool)
    active[:-1] |= Fx[:-1] > 0; active[1:] |= Fx[:-1] > 0
    active[:, :-1] |= Fy[:, :-1] > 0; active[:, 1:] |= Fy[:, :-1] > 0
    active[:, :, :-1] |= Fz[:, :, :-1] > 0; active[:, :, 1:] |= Fz[:, :, :-1] > 0
    active[0] |= Fin > 0; active[:, -1] |= Fout > 0
    idx = -np.ones((nx, ny, nz), np.int64); n = int(active.sum()); idx[active] = np.arange(n)
    diag = np.zeros(n); rhs = np.zeros(n); P = []; Q = []; W = []
    for ax, F in ((0, Fx), (1, Fy), (2, Fz)):
        sl1 = [slice(None)] * 3; sl2 = [slice(None)] * 3
        sl1[ax] = slice(0, -1); sl2[ax] = slice(1, None)
        f = F[tuple(sl1)]; msk = f > 0
        p = idx[tuple(sl1)][msk]; q = idx[tuple(sl2)][msk]; w = f[msk]
        P.append(p); Q.append(q); W.append(w)
    p = np.concatenate(P); q = np.concatenate(Q); w = np.concatenate(W)
    np.add.at(diag, p, w); np.add.at(diag, q, w)
    cin = idx[0][Fin > 0]; win = 2 * Fin[Fin > 0]
    cout = idx[:, -1][Fout > 0]; wout = 2 * Fout[Fout > 0]
    np.add.at(diag, cin, win); np.add.at(diag, cout, wout); np.add.at(rhs, cout, wout)
    A = sp.csr_matrix((np.concatenate([-w, -w]), (np.concatenate([p, q]), np.concatenate([q, p]))), shape=(n, n)) + sp.diags(diag)
    phi, info = spla.cg(A, rhs, rtol=tol, maxiter=200000, M=sp.diags(1 / diag))
    assert info == 0
    qin = (win * phi[cin]).sum(); qout = (wout * (1 - phi[cout])).sum()
    assert abs(qin - qout) < 1e-5 * qin, (qin, qout)
    return 0.5 * (qin + qout), Fin.sum(), Fout.sum()
