"""Big Huge Games' 2D art (DomiNations and its siblings): the CDN catalog, the bundles and the tk2d sprites.

The game ships almost no art in its APK. After launch it downloads LZMA-packed "BHG" containers from
its CDN, each holding ETC1 atlases (colour + a separate alpha texture), a tk2d sprite collection (every
sprite a mesh of quads cut from the atlas) and, for animated things, tk2d animation clips.

Usage:
  bhg.py catalog XMLCONFIG.bxml OUT.json           bundle name -> build timestamp, from the game config
  bhg.py fetch CATALOG.json OUT_DIR NAME [NAME...] download and unpack bundles (Units/5m_soldier, ...)
  bhg.py export OUT_DIR BUNDLE.bhg [BUNDLE.bhg...]  every sprite as a PNG, plus index.json (anchors, clips)

The config lives at /sdcard/Android/data/<package>/files/Configs/xmlConfig.bxml once the game has run.
"""

import concurrent.futures
import datetime
import json
import lzma
import os
import re
import struct
import subprocess
import sys

import numpy as np
import texture2ddecoder
from PIL import Image

HOSTS = ['http://dominationsgame.akamaized.net/Bundles/Game/', 'http://cdn2.dominationsgame.com/Bundles/Game/']
VARIANT = '_ETC_HD'
TIMESTAMP = re.compile(r'^20\d\d-\d\d-\d\d-\d\d-\d\d-\d\d$')
BUNDLE = re.compile(r'^(Units|Buildings|UI|RTUnits|RTUnitsSource|Audio|Other)/[A-Za-z0-9_]+$')


def log(message):
    print(message, file=sys.stderr, flush=True)


# ---------- reading ----------


class Reader:
    def __init__(self, data, pos=0):
        self.data, self.pos = data, pos

    def u16(self):
        (v,) = struct.unpack_from('<H', self.data, self.pos)
        self.pos += 2
        return v

    def u32(self):
        (v,) = struct.unpack_from('<I', self.data, self.pos)
        self.pos += 4
        return v

    def f32(self):
        (v,) = struct.unpack_from('<f', self.data, self.pos)
        self.pos += 4
        return v

    def u8(self):
        v = self.data[self.pos]
        self.pos += 1
        return v

    def text(self):
        n = self.u16()
        v = self.data[self.pos : self.pos + n].decode('utf-8', 'replace')
        self.pos += n
        return v

    def varint(self):
        value = shift = 0
        while True:
            b = self.u8()
            value |= (b & 0x7F) << shift
            shift += 7
            if b < 0x80:
                return value


def config_strings(data):
    """xmlConfig.bxml opens with its string table: uint32 version, uint32 count, varint-prefixed UTF-8."""
    r = Reader(data, 4)
    count = r.u32()
    out = []
    for _ in range(count):
        n = r.varint()
        out.append(data[r.pos : r.pos + n].decode('utf-8', 'replace'))
        r.pos += n
    return out


def catalog(data):
    """The string table keeps each string once, at its first use, so the bundle records read as
    name, [size], timestamp with holes: a name or timestamp first used elsewhere is missing from its
    record. `fetch` fills a missing timestamp from the bundle's alphabetical neighbours."""
    strings = config_strings(data)
    bundles = {}
    for i, s in enumerate(strings):
        if not BUNDLE.match(s):
            continue
        size = strings[i + 1] if i + 1 < len(strings) and strings[i + 1].isdigit() else None
        own = i + (2 if size else 1)
        stamp = strings[own] if own < len(strings) and TIMESTAMP.match(strings[own]) else None
        if s not in bundles or (stamp and not bundles[s]['timestamp']):
            bundles[s] = {'timestamp': stamp, 'size': int(size) if size else None}
    return {'bundles': bundles, 'timestamps': sorted({s for s in strings if TIMESTAMP.match(s)})}


def container(data):
    """A BHG container: 'BHG' 01, uint32 count, count x (uint32 kind, uint32 offset), count names, data.
    Kinds: 1 texture, 2 UI atlas, 3 tk2d collection, 4 tk2d animation."""
    if data[:3] != b'BHG':
        raise ValueError('not a BHG container')
    r = Reader(data, 4)
    count = r.u32()
    table = [(r.u32(), r.u32()) for _ in range(count)]
    names = [_long_text(r) for _ in range(count)]
    offsets = sorted(o for _, o in table) + [len(data)]
    entries = []
    for (kind, offset), name in zip(table, names):
        end = next(o for o in offsets if o > offset)
        entries.append({'name': name, 'kind': kind, 'data': data[offset:end]})
    return entries


def _long_text(r):
    n = r.u32()
    v = r.data[r.pos : r.pos + n].decode('utf-8', 'replace')
    r.pos += n
    return v


def texture(raw):
    """uint16 width, height, uint8 flags, uint8 format (4 ETC1, 2 RGBA4444), 2 bytes, then pixels bottom-up."""
    w, h = struct.unpack_from('<HH', raw, 0)
    fmt = raw[5]
    body = raw[8:]
    if fmt == 4:
        rgba = texture2ddecoder.decode_etc1(body[: w * h // 2], w, h)
        img = np.asarray(Image.frombytes('RGBA', (w, h), rgba, 'raw', 'BGRA')).copy()
    elif fmt == 2:
        px = np.frombuffer(body[: w * h * 2], dtype='<u2').reshape(h, w)
        img = np.dstack([((px >> s) & 15) * 17 for s in (12, 8, 4, 0)]).astype(np.uint8)
    else:
        raise ValueError(f'texture format {fmt}')
    return img


def collection(raw):
    """uint16 count, atlas name, material name, then per sprite: uint32 n, name, n xy positions (px, y up), n uvs."""
    r = Reader(raw)
    count = r.u16()
    atlas, material = r.text(), r.text()
    sprites = []
    for _ in range(count):
        n = r.u32()
        name = r.text()
        pos = [(r.f32(), r.f32()) for _ in range(n)]
        uv = [(r.f32(), r.f32()) for _ in range(n)]
        sprites.append({'name': name, 'pos': pos, 'uv': uv})
    return {'atlas': atlas, 'material': material, 'sprites': sprites}


def ui_atlas(raw):
    """uint16 count, atlas name, material, uint16 width, height, then per sprite: name, a rect in
    texture fractions (x0, y0, x1, y1, from the top-left of the upright image) and 8 floats of
    9-slice borders and padding."""
    r = Reader(raw)
    count = r.u16()
    r.text()
    r.text()
    r.u16()
    r.u16()
    out = []
    for _ in range(count):
        name = r.text()
        rect = [r.f32() for _ in range(4)]
        r.pos += 32
        out.append({'name': name, 'rect': rect})
    return out


def animation(raw):
    """uint16 frame count, frames (sprite, collection); uint16 clip count, clips (name, fps, wrap, frame indices)."""
    r = Reader(raw)
    frames = []
    for _ in range(r.u16()):
        frames.append(r.text())
        r.text()
    clips = {}
    for _ in range(r.u16()):
        name, fps, wrap = r.text(), r.f32(), r.u8()
        indices = [r.u16() for _ in range(r.u16())]
        if name:
            clips[name] = {'fps': fps, 'loop': wrap == 0, 'frames': [frames[i] for i in indices]}
    return clips


# ---------- drawing a sprite ----------


def render(sprite, color, alpha, premultiplied):
    """Draws a tk2d mesh sprite: every 4 vertices are an axis-aligned quad whose corners carry their UVs
    (rotated atlas pieces just carry rotated UVs). Returns the image and the origin inside it."""
    pos = np.array(sprite['pos'], dtype=np.float64)
    uv = np.array(sprite['uv'], dtype=np.float64)
    x0, y0 = np.floor(pos.min(0)).astype(int)
    x1, y1 = np.ceil(pos.max(0)).astype(int)
    out = np.zeros((y1 - y0, x1 - x0, 4), np.float64)
    ah, aw = color.shape[:2]
    for q in range(0, len(pos) - 3, 4):
        p, t = pos[q : q + 4], uv[q : q + 4]
        (qx0, qy0), (qx1, qy1) = p[0], p[3]
        lo_x, hi_x = sorted((int(round(qx0)), int(round(qx1))))
        lo_y, hi_y = sorted((int(round(qy0)), int(round(qy1))))
        if hi_x <= lo_x or hi_y <= lo_y:
            continue
        gx, gy = np.meshgrid(np.arange(lo_x, hi_x) + 0.5, np.arange(lo_y, hi_y) + 0.5)
        s = (gx - qx0) / (qx1 - qx0)
        k = (gy - qy0) / (qy1 - qy0)
        u = t[0, 0] + s * (t[1, 0] - t[0, 0]) + k * (t[2, 0] - t[0, 0])
        v = t[0, 1] + s * (t[1, 1] - t[0, 1]) + k * (t[2, 1] - t[0, 1])
        px = np.clip((u * aw).astype(int), 0, aw - 1)
        py = np.clip((v * ah).astype(int), 0, ah - 1)
        rgb = color[py, px, :3].astype(np.float64)
        a = (alpha[py, px, 0] if alpha is not None else color[py, px, 3]).astype(np.float64)
        if premultiplied:
            rgb = np.where(a[..., None] > 0, np.clip(rgb * 255 / np.maximum(a[..., None], 1), 0, 255), 0)
        oy = (y1 - (gy - 0.5)).astype(int) - 1
        ox = (gx - 0.5).astype(int) - x0
        dst = out[oy, ox]
        sa = a / 255
        dst[..., :3] = rgb * sa[..., None] + dst[..., :3] * (1 - sa[..., None])
        dst[..., 3] = 255 * (sa + dst[..., 3] / 255 * (1 - sa))
        out[oy, ox] = dst
    visible = out[..., 3] > 0
    out[visible, :3] /= out[visible, 3:4] / 255
    image = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
    return image, (int(-x0), int(y1))


def sprites_of(entries):
    """Every named sprite in a container, drawn, with its origin (where the game anchors it; the
    centre for UI pieces)."""
    textures = {e['name']: e for e in entries if e['kind'] == 1}
    for meta in (e for e in entries if e['kind'] in (2, 3)):
        color_entry = textures.get(meta['name']) or next(e for e in textures.values() if not e['name'].endswith('SeparateAlpha'))
        alpha_entry = textures.get(f"{meta['name']}_SeparateAlpha") or next((e for e in textures.values() if e['name'].endswith('SeparateAlpha')), None)
        color = texture(color_entry['data'])
        alpha = texture(alpha_entry['data']) if alpha_entry else None
        if meta['kind'] == 3:
            coll = collection(meta['data'])
            premultiplied = 'Premul' in coll['material']
            for sprite in coll['sprites']:
                if sprite['name'].strip():
                    image, origin = render(sprite, color, alpha, premultiplied)
                    yield sprite['name'], image, origin
            continue
        h, w = color.shape[:2]
        rgba = color.copy()
        if alpha is not None:
            rgba[..., 3] = alpha[..., 0]
        rgba = rgba[::-1]
        for piece in ui_atlas(meta['data']):
            x0, y0, x1, y1 = piece['rect']
            box = (round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h))
            if box[2] <= box[0] or box[3] <= box[1]:
                continue
            image = Image.fromarray(rgba[box[1] : box[3], box[0] : box[2]], 'RGBA')
            yield piece['name'], image, (image.width // 2, image.height // 2)


# ---------- the CDN ----------


def bundle_url(host, name, stamp):
    return f"{host}{name.replace('/', '-')}_{stamp}{VARIANT}.bundle"


def exists(url):
    r = subprocess.run(['curl', '-sI', '-m', '15', '-o', '/dev/null', '-w', '%{http_code}', url], capture_output=True, text=True)
    return r.stdout == '200'


def first_found(name, stamps):
    with concurrent.futures.ThreadPoolExecutor(24) as pool:
        for stamp, found in zip(stamps, pool.map(lambda s: exists(bundle_url(HOSTS[0], name, s)), stamps)):
            if found:
                return stamp
    return None


def _stamp(value):
    return datetime.datetime.strptime(value, '%Y-%m-%d-%H-%M-%S')


def _windows(name, bundles):
    """Build batches run in name order, so within a batch (one build date) a bundle was built between
    its alphabetical neighbours. Biggest batches first."""
    folder = name.split('/')[0] + '/'
    batches = {}
    for n, r in bundles.items():
        if r['timestamp'] and n.startswith(folder) and n != name:
            batches.setdefault(r['timestamp'][:10], []).append((n, r['timestamp']))
    for _, members in sorted(batches.items(), key=lambda kv: -len(kv[1]))[:4]:
        members.sort()
        before = [t for n, t in members if n < name]
        after = [t for n, t in members if n > name]
        if not before:
            continue
        low = before[-1]
        cap = (_stamp(low) + datetime.timedelta(minutes=10)).strftime('%Y-%m-%d-%H-%M-%S')
        high = after[0] if after and low < after[0] < cap else cap
        yield low, high


def resolve(name, cat):
    """A bundle's own timestamp, else one between the builds of its neighbours in a build batch: first
    the timestamps the config holds there, then every second of the window."""
    bundles = cat['bundles']
    own = bundles[name]['timestamp']
    if own and exists(bundle_url(HOSTS[0], name, own)):
        return own
    windows = list(_windows(name, bundles))
    for low, high in windows:
        found = first_found(name, [t for t in cat['timestamps'] if low <= t <= high])
        if found:
            return found
    for low, high in windows:
        t, end, stamps = _stamp(low), _stamp(high), []
        while t <= end:
            stamps.append(t.strftime('%Y-%m-%d-%H-%M-%S'))
            t += datetime.timedelta(seconds=1)
        found = first_found(name, stamps)
        if found:
            return found
    return None


def fetch(cat, out_dir, name):
    stamp = resolve(name, cat)
    if not stamp:
        raise RuntimeError(f'{name}: no build of it answers on the CDN')
    dst = os.path.join(out_dir, f"{name.replace('/', '-')}.bhg")
    if not os.path.exists(dst):
        raw = subprocess.run(['curl', '-sf', '-m', '300', bundle_url(HOSTS[0], name, stamp)], capture_output=True, check=True).stdout
        with open(dst, 'wb') as f:
            f.write(lzma.LZMADecompressor(lzma.FORMAT_ALONE).decompress(raw))
    return dst, stamp


def export(out_dir, paths):
    index = {'sprites': {}, 'animations': {}}
    for path in paths:
        bundle = os.path.splitext(os.path.basename(path))[0]
        entries = container(open(path, 'rb').read())
        folder = os.path.join(out_dir, bundle)
        os.makedirs(folder, exist_ok=True)
        for name, image, (ox, oy) in sprites_of(entries):
            file = os.path.join(folder, f'{name}.png')
            image.save(file)
            index['sprites'][name] = {'file': os.path.relpath(file, out_dir), 'bundle': bundle, 'w': image.width, 'h': image.height, 'originX': ox, 'originY': oy}
        for e in entries:
            if e['kind'] == 4:
                index['animations'][bundle] = animation(e['data'])
        log(f'{bundle}: done')
    with open(os.path.join(out_dir, 'index.json'), 'w') as f:
        json.dump(index, f, indent=1)
    return index


def main(argv):
    if len(argv) >= 3 and argv[0] == 'catalog':
        cat = catalog(open(argv[1], 'rb').read())
        with open(argv[2], 'w') as f:
            json.dump(cat, f, indent=1, sort_keys=True)
        log(f"{len(cat['bundles'])} bundles")
    elif len(argv) >= 4 and argv[0] == 'fetch':
        cat = json.load(open(argv[1]))
        os.makedirs(argv[2], exist_ok=True)
        for name in argv[3:]:
            dst, stamp = fetch(cat, argv[2], name)
            log(f'{name} {stamp} -> {dst}')
    elif len(argv) >= 3 and argv[0] == 'export':
        export(argv[1], argv[2:])
    else:
        print(__doc__, file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
