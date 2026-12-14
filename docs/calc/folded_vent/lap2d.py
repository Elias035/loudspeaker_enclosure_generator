"""2D potential-flow (Laplace) solver for the low-frequency inertance of a channel of arbitrary planar shape.

Finite volumes on a uniform Cartesian grid, cell size h. `fluid` is a boolean mask (ny, nx) of air cells; every face
between an air cell and a solid cell (or the domain edge) is a rigid wall (zero normal flux). Ports are Dirichlet
boundaries on domain-edge faces: phi = 0 on the inlet, phi = 1 on the outlet, imposed half a cell from the cell centre.

Low-frequency acoustics: in a channel much narrower than the wavelength, the air moves as an incompressible
potential flow. Its acoustic mass is M = rho / G, with G the conductance (flux per unit potential difference). For a
uniform 2D channel of width w (any uniform depth d perpendicular to the plane) G = w·d / L. So the equivalent length,
in units of the channel width w, is L_eq / w = 1 / G2, with G2 the per-unit-depth conductance computed here
(dimensionless in 2D). This is exact for a rectangular channel bent in its own plane: the flow has no component across
the depth, so the 2D result holds whatever the depth.
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla


def conductance(fluid, inlet, outlet):
    """fluid: bool (ny, nx). inlet/outlet: lists of (side, mask1d) with side in 'W','E','S','N' and mask1d a bool array
    along that edge saying which edge cells are open (must be fluid). Returns the per-depth conductance G2 (flux for
    a unit potential difference; grid-spacing independent in 2D)."""
    ny, nx = fluid.shape
    idx = -np.ones(fluid.shape, dtype=np.int64)
    n = int(fluid.sum())
    idx[fluid] = np.arange(n)
    rows, cols, vals = [], [], []
    diag = np.zeros(n)
    rhs = np.zeros(n)
    # interior faces, x direction
    a = fluid[:, :-1] & fluid[:, 1:]
    i1 = idx[:, :-1][a]; i2 = idx[:, 1:][a]
    # y direction
    b = fluid[:-1, :] & fluid[1:, :]
    j1 = idx[:-1, :][b]; j2 = idx[1:, :][b]
    p = np.concatenate([i1, j1]); q = np.concatenate([i2, j2])
    np.add.at(diag, p, 1.0); np.add.at(diag, q, 1.0)
    rows += [p, q]; cols += [q, p]; vals += [-np.ones(len(p)), -np.ones(len(p))]

    def edge_cells(side, m):
        if side == 'W': return idx[m, 0]
        if side == 'E': return idx[m, -1]
        if side == 'S': return idx[0, m]
        if side == 'N': return idx[-1, m]

    port_cells = {}
    for val, ports in ((0.0, inlet), (1.0, outlet)):
        for side, m in ports:
            c = edge_cells(side, m)
            assert (c >= 0).all(), 'port on a solid cell'
            np.add.at(diag, c, 2.0)  # half-cell distance: conductance 2
            np.add.at(rhs, c, 2.0 * val)
            port_cells.setdefault(val, []).append(c)
    A = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    A = A + sp.diags(diag)
    phi = spla.spsolve(A.tocsc(), rhs)
    # flux into the outlet = sum 2*(1 - phi)
    qout = sum((2.0 * (1.0 - phi[c])).sum() for c in port_cells[1.0])
    qin = sum((2.0 * phi[c]).sum() for c in port_cells[0.0])
    assert abs(qout - qin) < 1e-6 * max(qout, 1e-12), (qin, qout)
    return 0.5 * (qin + qout)


def richardson(hs, vals, order=None):
    """Extrapolate vals(h) -> h = 0 from three resolutions (hs halving). Returns (extrapolated, observed order)."""
    v1, v2, v3 = vals[-3:]
    d1, d2 = v1 - v2, v2 - v3
    if order is None:
        r = d1 / d2 if d2 != 0 else 2.0
        order = np.log2(r) if r > 0 else 1.0
    f = 2 ** order
    return v3 + (v3 - v2) / (f - 1), order
