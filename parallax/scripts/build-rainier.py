"""Bake local USGS elevation samples into one vertex-colored, adaptive surface.

Run from parallax with the two August 2025 GeoTIFF files listed in
public/quad/CREDITS.txt in a scratch directory. Example command
uv run --with numpy --with scipy --with tifffile --with imagecodecs scripts/build-rainier.py /tmp/dem
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
import tifffile
from scipy.ndimage import gaussian_filter as blur
from scipy.spatial import Delaunay

hashes = [
    '4aa4673c9cfc33139c020462c06700c5b7fb2bfd7e4c2cbb39c2287a5a98df3e',
    'e283f3b4c0cb1c0040f548959cbb349c8b2225ab5c49c4cd1ca19e5ef555ed4c',
]


def tile(n):
    path = Path(sys.argv[1]) / f'USGS_1_n{n}w122.tif'
    if hashlib.sha256(path.read_bytes()).hexdigest() != hashes[n - 47]:
        raise ValueError('Use the pinned terrain revision for ' + path.name)
    # Strip the six overlapping samples around each one-degree tile.
    return tifffile.imread(path)[6:-6, 6:-6].astype(np.float32)


def smooth(value, a, b):
    t = np.clip((value-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def tone(h):
    # Ground cells at Rainier span 21.1 m east and 30.9 m north.
    dy, dx = np.gradient(blur(h, .67), 30.9, 21.1)
    length = np.sqrt(dx*dx+dy*dy+1)
    sun = np.clip((dx*.82+dy*.49+.38)/length, 0., 1.)
    # March up-sun to cast the volcanic ribs across the glaciers.
    slope = np.full_like(h, -.7)
    for step in range(1, 242):
        side = int(.408*step)
        region = (slice(side, None), slice(step, None))
        test = (h[:len(h)-side, :-step] - h[region]) / (step*24.67)
        np.maximum(slope[region], test, out=slope[region])
    exposed = 1-smooth(slope, .29, .44)
    sun *= .19+.81*exposed
    ridges = (h-blur(h, 5))*.95 + (h-blur(h, 19))*.24
    occlusion = .7+.36*smooth(ridges, -46, 11)
    freeze = smooth(h - np.maximum(0,length-1.12)*2350 - ridges*3., 1925, 2340)
    # Dark rock on steep ribs, translucent ice in shadow, warm sun.
    shadow = np.array([.135,.211,.315])
    ice = shadow + sun[...,None]*np.array([1.11,.96,.76])
    rock = np.array([.036,.058,.091]) + sun[...,None]*np.array([.205,.17,.13])
    pigment = rock + (ice-rock)*freeze[...,None]
    pigment *= occlusion[...,None]
    haze = .087+.713*(1-smooth(h, 945., 3600.))
    return pigment*(1-haze[...,None]) + np.array([.374,.505,.634])*haze[...,None]


def triangulate(h, colors):
    rows, cols = h.shape
    # Give snow edges and changes in curvature extra vertices. Limit
    # the vertex count to the range addressable with 16-bit indices.
    slope = np.abs(h-blur(h, 3))
    light = colors[...,1]
    interest = .5+np.minimum(slope,40)*.18+np.abs(light-blur(light,2))*108
    interest *= .32 + smooth(h, 1300, 2520)
    rng = np.random.default_rng(1782)
    score = np.log(interest)+rng.gumbel(size=h.shape)
    score[::10,::10]=1e6
    score[::6,[0,-1]]=1e6
    score[[0,-1],::6]=1e6
    score[-1,-1]=1e6
    ids = np.sort(np.argpartition(score.ravel(),-63800)[-63800:])
    y,x = np.unravel_index(ids,h.shape)
    xz = np.stack([x*21.1, y*30.9],axis=1)
    # Positive row points south on the map, toward -Z in the scene.
    tris = Delaunay(xz).simplices.astype('<u2')
    # Pull the outer skirts down behind the foothills.
    border = np.minimum(np.minimum(x,cols-1-x),np.minimum(y,rows-1-y))
    height = h[y,x]-879.-(1-smooth(border,0,54))*2400-700*(1-smooth(y,45,480))
    xyz = np.stack([(x-756)*21.1*.0192+28, height*.0248, -426-(y-715)*30.9*.0079],axis=1)
    color = np.clip(colors[y,x]*255+.5,0,255).astype('u1')
    color = np.pad(color,((0,0),(0,1)),constant_values=255)
    return xyz.astype('<f4'),color,tris


def glb(data):
    points,colors,tris=data
    blob = b''
    views=[]
    for a in data:
        views.append(dict(buffer=0,byteOffset=len(blob),byteLength=a.nbytes))
        blob += a.tobytes()
        blob += b'\0'*(-len(blob)%4)
    model=dict(asset=dict(version='2.0',generator='Parallax / USGS 3DEP terrain'),
        scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name='Rainier')],
        meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,COLOR_0=1),indices=2)])],
        buffers=[dict(byteLength=len(blob))],bufferViews=views,
        accessors=[dict(bufferView=0,componentType=5126,count=len(points),type='VEC3',
                        min=points.min(axis=0).tolist(),max=points.max(axis=0).tolist()),
                   dict(bufferView=1,componentType=5121,count=len(colors),type='VEC4',normalized=True),
                   dict(bufferView=2,componentType=5123,count=tris.size,type='SCALAR')])
    meta=json.dumps(model,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    out=struct.pack('<4sIII4s',b'glTF',2,len(meta)+len(blob)+28,len(meta),b'JSON')
    return out+meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob


if __name__=='__main__':
    heights=np.vstack((tile(48)[-186:,106:1619],tile(47)[:950,106:1619]))
    mesh=triangulate(heights,tone(heights))
    Path('public/quad/rainier.glb').write_bytes(glb(mesh))
    print('Peak',heights.max(),'m. Vertices',len(mesh[0]),'triangles',len(mesh[2]))
