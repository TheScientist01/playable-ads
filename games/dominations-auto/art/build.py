"""Builds the playable's battlefield art from DomiNations' own sprites.

Usage: build.py SPRITES_DIR
SPRITES_DIR is `factory/py/bhg.py export` output for these bundles (fetched with `bhg.py fetch`):
  Units/5m_soldier Units/5e_ranged Buildings/5c Buildings/5c_2 Buildings/military Buildings/military_2
  Buildings/military_walls Buildings/wonders Buildings/splats Buildings/debris Buildings/misc UI/atlas_units_2

Writes assets/ground.webp (grass, building pads, forest and trees, baked), assets/base.webp (buildings,
walls, rubble, traps, troop frames and card portraits) and game/base-art.ts (frames, clips, layout).
"""

import json
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

GAME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# One world px is one stage px at the landscape camera; the game's sprites are drawn at 0.38 of their
# HD size there (the recording's Town Center is ~257 px across, the sprite 676).
WORLD = (1720, 960)
SCALE = 0.38
# The atlas keeps sprites at half their HD size, so portrait's zoom stays sharp.
ATLAS = 0.5
# The isometric grid: one tile is 126 x 89 HD px.
TILE = (126 * SCALE, 89 * SCALE)
ORIGIN = (860, -300)

BUILDINGS = [
    # key, kind, sprite, grid column, grid row, footprint in tiles
    ('observatory', 'house', 'Temple_5c_2', 5, 24, 3),
    ('palace', 'house', 'Library_5c_2', 9.5, 19.5, 3),
    ('house-a', 'house', 'House_5c_1', 5, 29, 2),
    ('barracks', 'house', 'Barracks_05', 8.5, 26.5, 2),
    ('forge', 'house', 'Library_3c_1', 9, 33, 2),
    ('stall', 'gold', 'Bank_5c_1', 10.5, 30, 2.5),
    ('house-b', 'house', 'House_5c_2', 13, 32, 2),
    ('house-c', 'house', 'House_5c_1', 15.5, 32, 2),
    ('colosseum', 'colosseum', 'Wonder_Colosseum', 14, 26, 4),
    ('stone-house', 'house', 'House_5c_2', 16.5, 19, 2),
    ('gold-a', 'gold', 'Bank_5c_2', 21.5, 19, 3),
    ('red-hall', 'house', 'Temple_5c_1', 22, 27, 3),
    ('tower-a', 'tower', 'Tower_5', 19.5, 32, 2),
    ('tower-b', 'tower', 'Tower_5', 25.5, 29, 2),
    ('center', 'center', 'TownCenter_5c_2', 32, 25.5, 4),
    ('house-d', 'house', 'House_5c_1', 27, 18, 2),
    ('tower-c', 'tower', 'Tower_5', 31, 18.5, 2),
    ('tower-d', 'tower', 'Tower_5', 35, 18.5, 2),
    ('siege', 'house', 'Barracks_04', 39, 22.5, 2),
    ('house-e', 'house', 'House_5c_2', 38.5, 26.5, 2),
    ('house-f', 'house', 'Library_5c_1', 30.5, 32, 3),
    ('tower-e', 'tower', 'Tower_5', 37.5, 31, 2),
]

# Wall runs along grid lines: (column, row) to (column, row), one segment per tile.
WALL_RUNS = [
    ((28.5, 21.5), (35.5, 21.5)),
    ((35.5, 21.5), (35.5, 29.5)),
    ((28.5, 29.5), (35.5, 29.5)),
    ((28.5, 21.5), (28.5, 24)),
    ((28.5, 27), (28.5, 29.5)),
    ((18.5, 22.5), (18.5, 29.5)),
    ((3.5, 16.5), (24.5, 16.5)),
]
WALL = {'down-right': 'Wall_Left_5m_6', 'down-left': 'Wall_Right_5m_6', 'post': 'Wall_Post_5m_6'}

# Kept clear of trees: where the tutorial hand drops the troops.
MEADOW = (7, 35.5)

RUBBLE = ['Scorch1x1_3m', 'Scorch2x2_3m', 'Scorch3x3_3m']
TRAPS = ['Trap_Ambush_6_Sprung', 'Trap_Caltrops_6_Sprung']
FIRE = [f'Castle_Fire_ANIM_{i:02d}' for i in range(1, 11)]
GRAVE = 'Gravestone_01'
FOREST = ['Tileset01_Background_Forest01', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest03', 'Tileset01_Background_Forest04', 'Tileset01_TreeLarge1']
TREES = ['Tileset01_TreeMed1', 'Tileset01_TreeMed2', 'Tileset01_TreeSm1', 'Tileset01_TreeSm2', 'Tileset01_RockSmall', 'Tileset01_RockMed']
GRASS = ['Tileset01_Grass01', 'Tileset01_Grass02']
TROOPS = {'pikeman': 'Units-5m_soldier', 'longbow': 'Units-5e_ranged'}
PORTRAITS = {'pikeman': '5m_Soldier', 'longbow': '5e_Ranged'}
CARD = (88, 106)


def to_world(c, r):
    return ORIGIN[0] + (c - r) * TILE[0] / 2, ORIGIN[1] + (c + r) * TILE[1] / 2


def to_grid(x, y):
    a = (x - ORIGIN[0]) / (TILE[0] / 2)
    b = (y - ORIGIN[1]) / (TILE[1] / 2)
    return (a + b) / 2, (b - a) / 2


class Sprites:
    def __init__(self, root):
        self.root = root
        self.index = json.load(open(os.path.join(root, 'index.json')))
        self.cache = {}

    def meta(self, name):
        return self.index['sprites'][name]

    def image(self, name, scale):
        key = (name, scale)
        if key not in self.cache:
            m = self.meta(name)
            im = Image.open(os.path.join(self.root, m['file'])).convert('RGBA')
            if scale != 1:
                im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
            self.cache[key] = im
        return self.cache[key]

    def paste(self, canvas, name, x, y, scale, flip=False):
        m = self.meta(name)
        im = self.image(name, scale)
        ox = m['originX'] * scale
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
            ox = im.width - ox
        canvas.alpha_composite(im, (round(x - ox), round(y - m['originY'] * scale)))


def wall_segments():
    segments = {}
    for (c0, r0), (c1, r1) in WALL_RUNS:
        steps = round(max(abs(c1 - c0), abs(r1 - r0)))
        direction = 'down-right' if r0 == r1 else 'down-left'
        for k in range(steps + 1):
            t = k / steps if steps else 0
            c, r = c0 + (c1 - c0) * t, r0 + (r1 - r0) * t
            end = k in (0, steps)
            key = (round(c * 2), round(r * 2))
            kind = 'post' if end or key in segments else direction
            segments[key] = (c, r, WALL[kind])
    out = []
    for c, r, sprite in segments.values():
        x, y = to_world(c, r)
        out.append({'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1)})
    return sorted(out, key=lambda w: w['y'])


def clear_of_base(c, r):
    """How far (in tiles) a grid point is from the nearest building, wall or the deploy meadow."""
    best = min(math.hypot(c - bc, r - br) - fp / 2 for _, _, _, bc, br, fp in BUILDINGS)
    for (c0, r0), (c1, r1) in WALL_RUNS:
        lo_c, hi_c = sorted((c0, c1))
        lo_r, hi_r = sorted((r0, r1))
        dc = max(lo_c - c, 0, c - hi_c)
        dr = max(lo_r - r, 0, r - hi_r)
        best = min(best, math.hypot(dc, dr))
    return min(best, math.hypot(c - MEADOW[0], r - MEADOW[1]) - 3)


def build_ground(sprites):
    rng = random.Random(7)
    w, h = WORLD
    grass = sprites.image('Tileset01_Grass01', SCALE)
    core = grass.crop((grass.width // 3, grass.height // 3, 2 * grass.width // 3, 2 * grass.height // 3)).convert('RGB')
    base = core.resize((1, 1), Image.BOX).getpixel((0, 0))
    ground = Image.new('RGBA', (w, h), base + (255,))
    for gy in range(-60, h + 80, 62):
        for gx in range(-80, w + 100, 104):
            sprites.paste(ground, rng.choice(GRASS), gx + rng.uniform(-30, 30) + (52 if (gy // 62) % 2 else 0), gy + rng.uniform(-20, 20), SCALE, rng.random() < 0.5)
    for _, kind, _, c, r, fp in BUILDINGS:
        x, y = to_world(c, r)
        pad = 'Splat3x3_3m' if fp >= 3 else 'Splat2x2_3m'
        sprites.paste(ground, pad, x, y, SCALE * fp / (3 if fp >= 3 else 2))
    decor = []
    for gy in range(-40, h + 120, 30):
        for gx in range(-60, w + 80, 40):
            x, y = gx + rng.uniform(-18, 18), gy + rng.uniform(-12, 12)
            c, r = to_grid(x, y)
            room = clear_of_base(c, r)
            inside = 1 <= c <= 42 and 13.5 <= r <= 37
            if not inside and room > 1.2:
                if rng.random() < 0.55:
                    decor.append((y, rng.choice(FOREST), x, rng.random() < 0.5))
            elif room > 2.2 and rng.random() < 0.05:
                decor.append((y, rng.choice(TREES), x, rng.random() < 0.5))
    for y, name, x, flip in sorted(decor):
        sprites.paste(ground, name, x, y, SCALE, flip)
    return ground.convert('RGB')


def card(sprites, kind, grey):
    w, h = CARD[0] * 2, CARD[1] * 2
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    top, bottom = (120, 44, 30), (52, 16, 12)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)) + (255,))
    glow = Image.new('L', (w, h))
    ImageDraw.Draw(glow).ellipse((w * 0.1, h * 0.05, w * 0.9, h * 0.75), fill=90)
    im = Image.composite(Image.new('RGBA', (w, h), (230, 150, 90, 255)), im, glow.filter(ImageFilter.GaussianBlur(24)))
    portrait = sprites.image(PORTRAITS[kind], 1)
    scale = min((w * 1.02) / portrait.width, (h * 0.98) / portrait.height)
    p = portrait.resize((round(portrait.width * scale), round(portrait.height * scale)), Image.LANCZOS)
    im.alpha_composite(p, ((w - p.width) // 2, h - p.height))
    if grey:
        a = im.getchannel('A')
        im = Image.merge('RGBA', (*[im.convert('L').point(lambda v: v * 0.75)] * 3, a))
    return im


def pack(images, width=2048):
    """Shelf packing, tallest first, 2 px apart. Returns the sheet and name -> (x, y, w, h)."""
    order = sorted(images, key=lambda n: (-images[n].height, n))
    x = y = shelf = 0
    spots = {}
    for name in order:
        im = images[name]
        if x + im.width > width:
            x, y, shelf = 0, y + shelf + 2, 0
        spots[name] = (x, y, im.width, im.height)
        x += im.width + 2
        shelf = max(shelf, im.height)
    sheet = Image.new('RGBA', (width, y + shelf))
    for name, (sx, sy, _, _) in spots.items():
        sheet.alpha_composite(images[name], (sx, sy))
    return sheet, spots


def main(root):
    sprites = Sprites(root)
    clips = {}
    frames = set()
    for kind, bundle in TROOPS.items():
        clips[kind] = {}
        for name, clip in sprites.index['animations'][bundle].items():
            if name.split('_')[0] in ('walk', 'attack', 'idle'):
                clips[kind][name] = {'fps': clip['fps'], 'loop': clip['loop'], 'frames': clip['frames']}
                frames.update(clip['frames'])
    walls = wall_segments()
    names = {b[2] for b in BUILDINGS} | {w['sprite'] for w in walls} | set(RUBBLE) | set(TRAPS) | set(FIRE) | {GRAVE} | frames
    # The game's torch flames are packed at full size, so they draw twice as big: fire on a whole building.
    images = {n: sprites.image(n, 1 if n in FIRE else ATLAS) for n in sorted(names)}
    for kind in PORTRAITS:
        images[f'card-{kind}'] = card(sprites, kind, False)
        images[f'card-{kind}-grey'] = card(sprites, kind, True)
    sheet, spots = pack(images)
    sheet.save(os.path.join(GAME, 'assets', 'base.webp'), 'WEBP', quality=88, method=6)
    ground = build_ground(sprites)
    ground.save(os.path.join(GAME, 'assets', 'ground.webp'), 'WEBP', quality=82, method=6)

    def frame(name):
        x, y, w, h = spots[name]
        if name.startswith('card-'):
            return [x, y, w, h, w / 2, h / 2]
        m = sprites.meta(name)
        k = 1 if name in FIRE else ATLAS
        return [x, y, w, h, round(m['originX'] * k, 1), round(m['originY'] * k, 1)]

    layout = []
    for key, kind, sprite, c, r, fp in BUILDINGS:
        x, y = to_world(c, r)
        layout.append({'key': key, 'kind': kind, 'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1), 'footprint': fp})
    lines = [
        '/**',
        ' * Generated by art/build.py from DomiNations\' own sprites (CDN bundles decoded by',
        ' * factory/py/bhg.py): where each sprite sits in base.webp, the troops\' animation clips and the',
        ' * base layout. Frames are [x, y, width, height, originX, originY] in atlas px; the origin is the',
        ' * point the game anchors the sprite on (a building\'s footprint centre, a troop\'s feet).',
        ' */',
        '',
        'export type BaseFrame = readonly [number, number, number, number, number, number];',
        'export type Clip = { fps: number; loop: boolean; frames: readonly string[] };',
        '',
        f'/** World px per atlas px. */',
        f'export const ATLAS_TO_WORLD = {round(SCALE / ATLAS, 4)};',
        f'/** One grid tile in world px. */',
        f'export const TILE = {{ width: {round(TILE[0], 2)}, height: {round(TILE[1], 2)} }};',
        '',
        f'export const BASE_FRAMES: Record<string, BaseFrame> = {json.dumps({n: frame(n) for n in sorted(spots)})};',
        '',
        f'export const TROOP_CLIPS: Record<\'pikeman\' | \'longbow\', Record<string, Clip>> = {json.dumps(clips)};',
        '',
        f'export const LAYOUT = {json.dumps(layout)} as const;',
        '',
        f'export const WALLS = {json.dumps(walls)} as const;',
        '',
        f'export const RUBBLE_SPRITES = {json.dumps(RUBBLE)} as const;',
        '',
        f'export const FIRE_FRAMES = {json.dumps(FIRE)} as const;',
        '',
        f'export const GRAVE = {json.dumps(GRAVE)};',
        '',
    ]
    with open(os.path.join(GAME, 'game', 'base-art.ts'), 'w') as f:
        f.write('\n'.join(lines))
    print(f'base.webp {sheet.width}x{sheet.height}, {len(spots)} sprites; ground.webp {WORLD[0]}x{WORLD[1]}')


if __name__ == '__main__':
    main(sys.argv[1])
