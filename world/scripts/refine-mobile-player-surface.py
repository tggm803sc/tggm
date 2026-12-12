"""Offline mesh refinement for the CC0 Casual Man mobile asset.

Usage: python refine-mobile-player-surface.py dense.glb original-mobile.glb output.glb
Requires NumPy/SciPy. Nothing runs or downloads on the player's device.
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

SOURCE = '9a8fe24549c8d9f0e94db632587485db5003c2054a780010585ea389e2c5fe53'


def unpack(file):
    raw = bytearray(Path(file).read_bytes())
    assert raw[:8] == b'glTF\x02\0\0\0'
    length, tag = struct.unpack_from('<II', raw, 12)
    assert tag == 0x4e4f534a
    model = json.loads(raw[20:20 + length])
    length_bin, tag = struct.unpack_from('<II', raw, 20 + length)
    assert tag == 0x004e4942 and (len(raw) == 28 + length + length_bin)
    return raw, model, 28 + length


def accessor(raw, model, start, i, width):
    a = model['accessors'][i]
    v = model['bufferViews'][a['bufferView']]
    dtype = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']])
    return np.ndarray((a['count'], width), dtype=dtype, buffer=raw,
                      offset=start + v.get('byteOffset', 0) + a.get('byteOffset', 0),
                      strides=(v.get('byteStride', width * dtype.itemsize), dtype.itemsize))


def mesh(raw, model, start):
    p, = model['meshes'][0]['primitives']
    a = p['attributes']
    return (*[accessor(raw, model, start, a[name], width)
              for name, width in [('POSITION', 3), ('NORMAL', 3), ('TEXCOORD_0', 2)]],
            accessor(raw, model, start, p['indices'], 1).reshape(-1, 3))


def normalize(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)


def limit(x, cap):
    return x * np.minimum(1., cap / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9))


def main(dense_path, mobile_path, output):
    raw, low, start = unpack(mobile_path)
    assert hashlib.sha256(raw).hexdigest() == SOURCE, 'Start from the pinned, unmodified low mesh.'
    dense, high, hi_start = unpack(dense_path)
    assert [i['name'] for i in low['nodes']] == [i['name'] for i in high['nodes']], 'Rig mismatch'
    lp, ln, lu, lf = mesh(raw, low, start)
    hp, hn, hu, _ = mesh(dense, high, hi_start)
    before = lp.copy()
    base = normalize(ln.astype('float64'))

    # Use atlas coordinates and normal direction to avoid borrowing a nearby
    # back surface (inner elbow, lips, fingers, boot eyelets).
    scale = 0.24
    dist, near = cKDTree(np.c_[hp, hu * scale]).query(np.c_[lp, lu * scale], k=10)
    source = normalize(hn[near].astype('float64'))
    agreement = np.einsum('nkd,nd->nk', source, base)
    weight = np.exp(-(dist / .004)**2) * np.maximum(0., (agreement - .52) / .48)**2
    total = weight.sum(axis=1)
    reference = normalize(np.einsum('nk,nkd->nd', weight, source))
    reliability = np.clip(total / .85, 0., 1.)

    # Smooth tiny decimation corners at shoulders/knees/forearms and the cheek.
    # Weld the calculation, not the mesh: shared seams receive identical
    # displacement; UVs, indices, bone weights and clips stay bit-for-bit.
    _, first, weld = np.unique(np.round(lp.astype('float64'), 6), axis=0,
                               return_index=True, return_inverse=True)
    wpos = lp[first].astype('float64')
    xyz = wpos.T
    x, y = np.abs(xyz[0]), xyz[1]
    cloth = ((y > .37) & (y < .65)) | ((y > 1.06) & (y < 1.49))
    hands = (x > .42) & (y < 1.40)
    face = (y > 1.555) & (y < 1.75)
    band = cloth | hands | face
    wface = weld[lf]
    links = np.unique(np.concatenate([wface[:, [0, 1]], wface[:, [1, 2]],
                                     wface[:, [2, 0]], wface[:, [1, 0]],
                                     wface[:, [2, 1]], wface[:, [0, 2]]]), axis=0)
    src, dst = links.T
    edge = wpos[dst] - wpos[src]
    close = (src != dst) & (np.linalg.norm(edge, axis=1) < .036)
    src, edge = src[close], edge[close]
    summed = np.zeros_like(wpos)
    np.add.at(summed, src, edge)
    degree = np.bincount(src, minlength=len(wpos))
    smooth = summed / np.maximum(degree[:, None], 1)
    wn = base[first]
    scalar = np.einsum('ij,ij->i', smooth, wn)
    displacement = limit(wn * scalar[:, None] * .29, .0017)
    displacement[~band | (degree < 3)] = 0
    lp[:] = lp + displacement[weld]

    zonal = np.where(band[weld], .72, .32) * reliability
    ln[:] = normalize((1. - zonal[:, None]) * base + zonal[:, None] * reference)

    # Preserve linked image payloads and original animation/skin binary blocks.
    p = low['meshes'][0]['primitives'][0]['attributes']['POSITION']
    low['accessors'][p]['min'] = lp.min(axis=0).tolist()
    low['accessors'][p]['max'] = lp.max(axis=0).tolist()
    low['materials'][0]['normalTexture']['scale'] = .78
    # Collapse only identical complete vertices; vertices at UV or skin
    # seams stay split unless every packed attribute is exactly the same.
    primitive = low['meshes'][0]['primitives'][0]
    attributes = [low['accessors'][i] for i in primitive['attributes'].values()]
    attribute_view, = {a['bufferView'] for a in attributes}
    v = low['bufferViews'][attribute_view]
    count, stride = len(lp), v['byteStride']
    rows = np.ndarray((count,), dtype=np.dtype(('V', stride)), buffer=raw,
                      offset=start + v.get('byteOffset', 0))
    _, first, inverse = np.unique(rows, return_index=True, return_inverse=True)
    order = np.argsort(first)
    new_index = np.empty(len(order), dtype=np.int32)
    new_index[order] = np.arange(len(order))
    packed_indices = new_index[inverse][lf]
    for a in attributes:
        a['count'] = len(first)
    index_accessor = low['accessors'][primitive['indices']]
    assert index_accessor.get('byteOffset', 0) == 0
    if 'min' in index_accessor:
        index_accessor['min'] = [int(packed_indices.min())]
    if 'max' in index_accessor:
        index_accessor['max'] = [int(packed_indices.max())]
    replacements = {
        attribute_view: rows[first[order]].tobytes(),
        index_accessor['bufferView']: packed_indices.astype(lf.dtype).tobytes(),
    }
    bin_chunk = bytearray()
    for i, view in enumerate(low['bufferViews']):
        off = view.get('byteOffset', 0)
        data = replacements.get(i, raw[start+off:start+off+view['byteLength']])
        bin_chunk.extend(b'\0' * (-len(bin_chunk) % 4))
        view.update(byteOffset=len(bin_chunk), byteLength=len(data))
        bin_chunk.extend(data)
    bin_chunk.extend(b'\0' * (-len(bin_chunk) % 4))
    low['buffers'][0]['byteLength'] = len(bin_chunk)
    # Every triangle still references the same full attribute tuple as before.
    assert np.all(rows[first[order]][packed_indices] == rows[lf])
    js = json.dumps(low, separators=(',', ':'), ensure_ascii=False).encode()
    js += b' ' * (-len(js) % 4)
    generated = (struct.pack('<III', 0x46546c67, 2, 28 + len(js) + len(bin_chunk)) +
                 struct.pack('<II', len(js), 0x4e4f534a) + js +
                 struct.pack('<II', len(bin_chunk), 0x004e4942) + bin_chunk)
    assert len(generated) <= len(raw) + 256
    Path(output).write_bytes(generated)
    angle = np.degrees(np.arccos(np.clip(np.einsum('nd,nd->n', base, ln), -1, 1)))
    print(f'{len(lf)} triangles, {count} → {len(first)} vertices, {len(generated)} bytes, sha256 {hashlib.sha256(generated).hexdigest()}')
    print(f'max displaced {np.max(np.linalg.norm(lp-before,axis=1))*1000:.2f} mm, '
          f'{np.count_nonzero(angle>3):,} vertex normals changed more than 3°')


if __name__ == '__main__':
    main(*sys.argv[1:])
