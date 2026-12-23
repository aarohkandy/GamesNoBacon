"""ICT FaceKit (USC ICT, MIT) loader for Blender's python. Run once as a script to cache model.npz.
Units cm, +Y up, +Z front. verts = neutral + sum w_id*dID + sum w_ex*dEX."""
import os, sys, numpy as np
ROOT = os.environ.get('FACE_ROOT') or os.path.expanduser('~/gamesnobacon/face-a')
SRC = ROOT + '/src/ict/ICT-FaceKit-master/FaceXModel/'
CACHE = ROOT + '/out/model.npz'

def verts(path):
    return np.array([l.split()[1:4] for l in open(path) if l.startswith('v ')], np.float32)

def build():
    v, vt, faces, fuv, fmat, mats, mat = [], [], [], [], [], [], None
    for l in open(SRC + 'generic_neutral_mesh.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append(p[1:4])
        elif p[0] == 'vt': vt.append(p[1:3])
        elif p[0] == 'usemtl': mat = p[1]; mats.append(mat)
        elif p[0] == 'f':
            c = [a.split('/') for a in p[1:]]
            faces.append([int(a[0]) - 1 for a in c] + [-1] * (4 - len(c)))
            fuv.append([int(a[1]) - 1 for a in c] + [-1] * (4 - len(c)))
            fmat.append(mats.index(mat))
    n = np.array(v, np.float32)
    ids = np.stack([verts(SRC + f'identity{i:03d}.obj') - n for i in range(100)])
    names = sorted(f[:-4] for f in os.listdir(SRC) if f.endswith('.obj') and not f.startswith(('identity', 'generic')))
    ex = np.stack([verts(SRC + f + '.obj') - n for f in names])
    np.savez(CACHE, neutral=n, ids=ids, ex=ex, names=names, uv=np.array(vt, np.float32),
             faces=np.array(faces, np.int32), fuv=np.array(fuv, np.int32), fmat=np.array(fmat, np.int32), mats=mats)

class Model:
    def __init__(self):
        z = np.load(CACHE)
        for k in z.files: setattr(self, k, z[k])
        self.names = [str(s) for s in self.names]; self.mats = [str(s) for s in self.mats]

    def shape(self, w_id, expr=None):
        v = self.neutral + np.tensordot(np.asarray(w_id, np.float32), self.ids, 1) + getattr(self, 'offset', 0)
        for name, w in (expr or {}).items():
            v = v + w * self.ex[self.names.index(name)]
        return v

    def part(self, *mats):
        """(vertex ids, faces local, uv per loop) for the given materials"""
        sel = np.isin(self.fmat, [self.mats.index(m) for m in mats])
        f, fu = self.faces[sel], self.fuv[sel]
        ids = np.unique(f[f >= 0])
        remap = np.full(len(self.neutral), -1); remap[ids] = np.arange(len(ids))
        faces = [[int(remap[i]) for i in q if i >= 0] for q in f]
        uvs = self.uv[fu[fu >= 0]]
        return ids, faces, uvs, self.fmat[sel]

def random_id(seed, scale=1.0):
    return np.random.default_rng(seed).normal(0, scale, 100).astype(np.float32)

if __name__ == '__main__':
    build()
    m = Model(); print('verts', len(m.neutral), 'faces', len(m.faces), m.names)
