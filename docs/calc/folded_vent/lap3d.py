"""3D potential-flow solver (finite volumes, masked Cartesian grid) for round-tube bends.

Same scheme as lap2d.py. Grid spacing h = 1 (lengths in cells); conductance G has units of length (flux for unit
potential difference = S/L for a straight tube). Symmetry plane z = 0: only z > 0 is meshed, which is exact for bends
lying in the x-y plane (zero normal flux on the symmetry plane = a rigid wall in the FV scheme).
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla


def conductance3(fluid, inlet_mask, outlet_mask, axis_in, side_in, axis_out, side_out, tol=1e-11):
    """fluid: bool (nx, ny, nz). inlet/outlet: Dirichlet on the domain face given by (axis, side 0/-1), restricted to
    the 2D masks given. Returns the conductance (h = 1)."""
    shp = fluid.shape
    idx = -np.ones(shp, dtype=np.int64)
    n = int(fluid.sum()); idx[fluid] = np.arange(n)
    diag = np.zeros(n); rhs = np.zeros(n)
    P, Q = [], []
    for ax in range(3):
        sl1 = [slice(None)] * 3; sl2 = [slice(None)] * 3
        sl1[ax] = slice(0, -1); sl2[ax] = slice(1, None)
        m = fluid[tuple(sl1)] & fluid[tuple(sl2)]
        p = idx[tuple(sl1)][m]; q = idx[tuple(sl2)][m]
        P.append(p); Q.append(q)
    p = np.concatenate(P); q = np.concatenate(Q)
    np.add.at(diag, p, 1.0); np.add.at(diag, q, 1.0)

    def face(ax, side, m2):
        sl = [slice(None)] * 3; sl[ax] = side
        c = idx[tuple(sl)][m2]
        assert (c >= 0).all()
        return c
    cin = face(axis_in, side_in, inlet_mask)
    cout = face(axis_out, side_out, outlet_mask)
    np.add.at(diag, cin, 2.0)
    np.add.at(diag, cout, 2.0); np.add.at(rhs, cout, 2.0)
    A = sp.csr_matrix((np.concatenate([-np.ones(len(p)), -np.ones(len(p))]), (np.concatenate([p, q]), np.concatenate([q, p]))),
                      shape=(n, n)) + sp.diags(diag)
    M = sp.diags(1.0 / diag)
    x0 = np.zeros(n)
    phi, info = spla.cg(A, rhs, x0=x0, rtol=tol, maxiter=200000, M=M)
    assert info == 0, info
    qin = (2 * phi[cin]).sum(); qout = (2 * (1 - phi[cout])).sum()
    assert abs(qin - qout) < 1e-5 * qin, (qin, qout)
    return 0.5 * (qin + qout)
