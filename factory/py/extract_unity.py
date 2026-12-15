"""Exports a Unity game's 2D assets with UnityPy: textures, sprites, audio, fonts and text.

Usage: extract_unity.py OUT_DIR INPUT [INPUT ...]
Inputs are APKs, OBBs, asset bundles or folders of them. Writes OUT_DIR/index.json and the files under
OUT_DIR/{textures,sprites,slices,audio,fonts,text}; slices are the pieces cut out of packed atlases.
Progress goes to stderr.
"""

import hashlib
import io
import json
import os
import re
import sys
import tempfile
import zipfile

import UnityPy

from atlas import slice_atlas

WANTED = {'Texture2D', 'Sprite', 'AudioClip', 'Font', 'TextAsset'}
MAX_PIXELS = 4096 * 4096
MAX_TEXT = 1_000_000


def log(message):
    print(message, file=sys.stderr, flush=True)


def safe(name, fallback):
    name = re.sub(r'[^A-Za-z0-9._-]+', '_', name or '').strip('._')[:80]
    return name or fallback


def image_stats(image):
    """Opaque share, rough colour count and an 8x8 average hash, for filtering noise and duplicates."""
    thumb = image.convert('RGBA')
    thumb.thumbnail((32, 32))
    pixels = list(thumb.getdata())
    visible = [p for p in pixels if p[3] > 16]
    opaque = len(visible) / max(1, len(pixels))
    colors = len({(p[0] >> 4, p[1] >> 4, p[2] >> 4) for p in visible})
    gray = list(image.convert('L').resize((8, 8)).getdata())
    mean = sum(gray) / 64
    bits = ''.join('1' if value > mean else '0' for value in gray)
    return round(opaque, 3), colors, '%016x' % int(bits, 2)


def parse(obj):
    reader = getattr(obj, 'parse_as_object', None) or getattr(obj, 'read')
    return reader()


def containers(env):
    by_id = {}
    try:
        for path, ref in env.container.items():
            path_id = getattr(ref, 'path_id', None) or getattr(ref, 'm_PathID', None)
            if path_id is not None:
                by_id[path_id] = path
    except Exception as error:  # noqa: BLE001 - a broken container table only loses names
        log(f'  container table unreadable: {error}')
    return by_id


class Exporter:
    def __init__(self, out):
        self.out = out
        self.index = []
        self.seen = set()
        self.errors = 0
        for kind in ('textures', 'sprites', 'slices', 'audio', 'fonts', 'text'):
            os.makedirs(os.path.join(out, kind), exist_ok=True)

    def write(self, kind, name, data, extension):
        digest = hashlib.sha1(data).hexdigest()
        if digest in self.seen:
            return None
        self.seen.add(digest)
        file = os.path.join(kind, f'{name}-{digest[:8]}{extension}')
        with open(os.path.join(self.out, file), 'wb') as handle:
            handle.write(data)
        return file, digest

    def image(self, kind, name, image, entry):
        if image is None or image.width * image.height == 0 or image.width * image.height > MAX_PIXELS:
            return
        buffer = io.BytesIO()
        image.save(buffer, format='PNG')
        written = self.write(kind, name, buffer.getvalue(), '.png')
        if not written:
            return
        opaque, colors, ahash = image_stats(image)
        record = {**entry, 'file': written[0], 'sha1': written[1], 'width': image.width, 'height': image.height,
                  'bytes': len(buffer.getvalue()), 'opaque': opaque, 'colors': colors, 'ahash': ahash}
        self.index.append(record)
        if kind == 'textures':
            boxes = slice_atlas(image)
            if boxes:
                record['sliced'] = len(boxes)
                for x, y, w, h in boxes:
                    piece = {**entry, 'type': 'Slice', 'name': f"{entry['name']}@{x},{y}", 'parent': written[0], 'box': [x, y, w, h]}
                    self.image('slices', f'{name}@{x}_{y}', image.crop((x, y, x + w, y + h)), piece)

    def load(self, source):
        env = UnityPy.load(source)
        names = containers(env)
        count = 0
        for obj in env.objects:
            kind = obj.type.name
            if kind not in WANTED:
                continue
            try:
                data = parse(obj)
                name = safe(getattr(data, 'm_Name', ''), f'{kind}_{obj.path_id}')
                entry = {'type': kind, 'name': getattr(data, 'm_Name', '') or name, 'container': names.get(obj.path_id),
                         'source': os.path.basename(source), 'pathId': obj.path_id}
                if kind == 'Texture2D':
                    self.image('textures', name, data.image, entry)
                elif kind == 'Sprite':
                    self.image('sprites', name, data.image, entry)
                elif kind == 'AudioClip':
                    for clip, sound in (data.samples or {}).items():
                        written = self.write('audio', safe(os.path.splitext(clip)[0], name), sound, os.path.splitext(clip)[1] or '.wav')
                        if written:
                            self.index.append({**entry, 'file': written[0], 'sha1': written[1], 'bytes': len(sound)})
                elif kind == 'Font':
                    font = bytes(data.m_FontData or b'')
                    if font:
                        written = self.write('fonts', name, font, '.otf' if font[:4] == b'OTTO' else '.ttf')
                        if written:
                            self.index.append({**entry, 'file': written[0], 'sha1': written[1], 'bytes': len(font)})
                elif kind == 'TextAsset':
                    script = data.m_Script
                    raw = script.encode('utf-8', 'surrogateescape') if isinstance(script, str) else bytes(script or b'')
                    if 0 < len(raw) <= MAX_TEXT:
                        text = raw.decode('utf-8', 'ignore')
                        printable = sum(ch.isprintable() or ch in '\n\r\t' for ch in text) / max(1, len(text))
                        if printable > 0.95:
                            written = self.write('text', name, raw, '.txt')
                            if written:
                                self.index.append({**entry, 'file': written[0], 'sha1': written[1], 'bytes': len(raw)})
                count += 1
            except Exception as error:  # noqa: BLE001 - one unreadable object must not stop the export
                self.errors += 1
                if self.errors <= 20:
                    log(f'  skipped {kind} {obj.path_id}: {error}')
        return count


def sources(inputs):
    for item in inputs:
        if os.path.isdir(item):
            for root, _, files in os.walk(item):
                for file in sorted(files):
                    yield os.path.join(root, file)
        else:
            yield item


def main():
    out, inputs = sys.argv[1], sys.argv[2:]
    exporter = Exporter(out)
    for source in sources(inputs):
        try:
            count = exporter.load(source)
        except Exception as error:  # noqa: BLE001
            if zipfile.is_zipfile(source):
                # Some APK layouts load more reliably from disk than as a zip.
                with tempfile.TemporaryDirectory() as scratch:
                    with zipfile.ZipFile(source) as archive:
                        members = [m for m in archive.namelist() if m.startswith('assets/')]
                        archive.extractall(scratch, members)
                    count = exporter.load(os.path.join(scratch, 'assets'))
            else:
                log(f'  not a Unity file: {os.path.basename(source)} ({error})')
                continue
        if count:
            log(f'{os.path.basename(source)}: {count} objects, {len(exporter.index)} assets so far')
    with open(os.path.join(out, 'index.json'), 'w') as handle:
        json.dump({'assets': exporter.index, 'errors': exporter.errors}, handle)
    log(f'done: {len(exporter.index)} assets, {exporter.errors} objects skipped')


if __name__ == '__main__':
    main()
