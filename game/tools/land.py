"""Landmarks for the phone: TripoSR models straightened, thinned by merging nearby points, sized in metres. Usage: land.py <out.bin>"""
import sys, numpy as np, trimesh
def turn(a, b):
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b); v = np.cross(a, b); c = a@b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3)+K+K@K/(1+c)
SIZE = dict(lighthouse=(1, 40, 64), ship=(2, 52, 60), ruin=(1, 34, 52), stack=(1, 34, 44))  # axis to size by, metres, points along it
heads, verts, idx = [], [], []
for name, (axis, metres, cells) in SIZE.items():
    m = trimesh.load(f"triposr_out/{name}.glb", force="mesh", process=False)
    v = np.asarray(m.vertices)[:, [1, 2, 0]].astype(float); f = np.asarray(m.faces); col = np.asarray(m.visual.vertex_colors)[:, :3]/255.
    lab = trimesh.graph.connected_component_labels(trimesh.Trimesh(v, f, process=False).edges, len(v)); keep = np.bincount(lab)[lab] > .02*len(v)
    f = f[keep[f].all(1)]; used = np.unique(f); re = np.full(len(v), -1); re[used] = np.arange(len(used)); v, col, f = v[used], col[used], re[f]
    if name == "lighthouse":
        h = (v[:, 1]-v[:, 1].min())/np.ptp(v[:, 1]); a, b = v[(h > .3) & (h < .4)].mean(0), v[(h > .7) & (h < .8)].mean(0); v = v@turn(b-a, np.array([0, 1., 0])).T
    if name == "ship":
        w, E = np.linalg.eigh(np.cov((v-v.mean(0)).T)); ax = E[:, 2]; ax = ax*np.sign(ax[2] or 1); flat = np.array([ax[0], 0, ax[2]]); Z = np.array([0, 0, 1.]); R = turn(flat, Z); v = v@R.T; v = v@turn(R@ax, Z).T
    if trimesh.Trimesh(v, f, process=False).volume < 0: f = f[:, ::-1]
    lo, hi = v.min(0), v.max(0); s = metres/(hi-lo)[axis]; v = (v-[(lo[0]+hi[0])/2, lo[1], (lo[2]+hi[2])/2])*s; v[:, 1] -= 2.5
    key = np.floor(v/(metres/cells)).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); n = inv.max()+1; cnt = np.bincount(inv, minlength=n)[:, None]
    P = np.stack([np.bincount(inv, v[:, k], n) for k in range(3)], 1)/cnt; C = np.stack([np.bincount(inv, col[:, k], n) for k in range(3)], 1)/cnt
    F = inv[f]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; _, one = np.unique(np.sort(F, 1), axis=0, return_index=True); F = F[one]
    fn = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    heads += [len(P), F.size]; verts.append(np.concatenate([P, N, C**2.2], 1).astype(np.float32)); idx.append(F.astype(np.uint32).reshape(-1))
    print(name, len(P), "points", len(F), "triangles", "size", np.ptp(P, 0).round(1), "colour", C.mean(0).round(2))
open(sys.argv[1], "wb").write(np.array([len(SIZE)]+heads, np.uint32).tobytes()+b"".join(a.tobytes() for a in verts)+b"".join(a.tobytes() for a in idx))
