"""Builds the playable's battlefield art from DomiNations' own sprites.

Usage: build.py SPRITES_DIR
SPRITES_DIR is `factory/py/bhg.py export` output for these bundles (fetched with `bhg.py fetch`):
  Units/5m_soldier Units/5e_ranged Units/5m_cavalry Buildings/5m Buildings/5m_2 Buildings/military
  Buildings/military_2 Buildings/military_walls Buildings/splats Buildings/debris Buildings/misc
  UI/atlas_units_1 UI/atlas_units_2 UI/atlas_units_3

The base is laid out on the game's isometric grid in plate px (the 1280x720 painting the stage
shows at 0.75). Writes:
  assets/ground.webp       meadow, forests and building pads, baked
  assets/base.webp         buildings, walls, traps, rubble, fire, gravestone and troop frames
  assets/card-*.webp       the troop cards: the game's unit portraits on a card background
  assets/troop-*.webp      the same portraits cut out, for the result screen
  game/base-art.ts         frames, animation clips and the layout the session plays on
"""

import json
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

GAME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# One HD sprite px is 0.5 plate px: the game zoomed in a little, so its buildings stand as large as
# the original painting's and its troops as tall as the original's.
HD = 0.5
PLATE_SCALE = 0.75
TILE = (126 * HD, 89 * HD)
# Grid (column 0, row 0) is the wall's west corner.
ORIGIN = (394, 243)
# The baked ground covers the plate and what wide or tall screens show past it.
GROUND = (-480, -40, 1300, 1000)

# Atlas px per HD px, per kind of sprite: big buildings need less detail than troops. Archers are
# drawn larger than the rest (see TROOP_SCALE in render/world.ts), so they keep every pixel.
PACK = {'building': 0.7, 'troop': 0.75, 'archer': 1.0, 'fire': 1.0}

# key, kind, sprite, grid column, grid row, footprint (tiles across); where the painting had them.
TARGETS = [
    ('tower-left', 'tower', 'Tower_5', 9, 0, 2),
    ('tower-right', 'tower', 'Tower_5', 16, -5, 2),
    ('house-a', 'house', 'House_5m_1', 5.8, -2.4, 2),
    ('house-b', 'house', 'House_5m_2', 8.6, -2.9, 2),
    ('house-c', 'house', 'House_5m_1', 11.3, -2.5, 2),
    ('house-d', 'house', 'House_5m_2', 13.9, -2.6, 2),
    ('farm', 'farm', 'Farm_5m_1', 2.5, -3.5, 3),
    ('market-left', 'market', 'Market_5m_1', 2.5, -7.3, 3),
    ('market-top', 'market', 'Market_5m_2', 2.3, -11.6, 3),
    ('center', 'center', 'TownCenter_5m_2', 8.8, -8.5, 5.6),
    ('house-top', 'house', 'House_5m_1', 5.8, -13.4, 2),
    ('house-right', 'house', 'House_5m_2', 13.6, -13.4, 2),
]

# The outer wall, corner to corner. Spans 2 and 5 run through the towers.
# Whole tiles only: the game's wall pieces are one tile long and meet only on the grid.
WALL = [(0, -13), (0, 0), (8, 0), (10, 0), (16, 0), (16, -4), (16, -6), (16, -16)]
TOWER_SPANS = {2: 'tower-left', 5: 'tower-right'}
WALL_SPRITES = {'c': 'Wall_Left_5m_6', 'r': 'Wall_Right_5m_6', 'post': 'Wall_Post_5m_6'}
# Everything inside the wall, a little past its line (grid).
BASE = [(-0.4, -25), (-0.4, 0.4), (16.4, 0.4), (16.4, -25)]

# The original's woods at the meadow's edges (plate px); the ground grows trees in them.
FORESTS = [
    [(0, 0), (260, 0), (225, 120), (140, 210), (115, 400), (140, 560), (290, 720), (0, 720)],
    [(950, 720), (1000, 610), (1090, 560), (1180, 440), (1280, 410), (1280, 720)],
]

RUBBLE = ['Scorch1x1_3m', 'Scorch2x2_3m', 'Scorch3x3_3m']
SPIKES = [f'Spike_Pit_1m_ANIM0{i}' for i in range(1, 5)]
CALTROPS = 'Trap_Caltrops_6_Sprung'
FIRE = [f'Castle_Fire_ANIM_{i:02d}' for i in range(1, 11)]
GRAVE = 'Gravestone_01'
TREES = ['Tileset01_Background_Forest01', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest03', 'Tileset01_TreeLarge1', 'Tileset01_TreeMed1', 'Tileset01_TreeMed2']
DECOR = ['Tileset01_Tree01_Fruit', 'Tileset01_TreeSm1', 'Tileset01_TreeSm2', 'Tileset01_RockSmall']
GRASS = ['Tileset01_Grass01', 'Tileset01_Grass02']
TROOPS = {'infantry': 'Units-5m_soldier', 'archer': 'Units-5e_ranged', 'rider': 'Units-5m_cavalry'}
# The defender who stands on each archer tower: the medieval crossbowman, unlike any troop of ours.
GUARD = 'Units-5m_ranged'
# Where he stands on Tower_5's deck, HD px from the tower's anchor.
TOWER_DECK = (-6, -90)
PORTRAITS = {'infantry': '5m_Soldier', 'archer': '5e_Ranged', 'rider': '5m_RangedCav'}
CARD = (228, 346)


def plate(c, r):
    return ORIGIN[0] + (c - r) * TILE[0] / 2, ORIGIN[1] + (c + r) * TILE[1] / 2


def grid(x, y):
    a = (x - ORIGIN[0]) / (TILE[0] / 2)
    b = (y - ORIGIN[1]) / (TILE[1] / 2)
    return (a + b) / 2, (b - a) / 2


def inside(p, polygon):
    x, y = p
    hit = False
    for i in range(len(polygon)):
        (x1, y1), (x2, y2) = polygon[i], polygon[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def edge_distance(p, polygon):
    best = math.inf
    for i in range(len(polygon)):
        (ax, ay), (bx, by) = polygon[i - 1], polygon[i]
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy or 1)))
        best = min(best, math.hypot(p[0] - ax - dx * t, p[1] - ay - dy * t))
    return best


class Sprites:
    def __init__(self, root):
        self.root = root
        self.index = json.load(open(os.path.join(root, 'index.json')))
        self.cache = {}

    def meta(self, name):
        return self.index['sprites'][name]

    def image(self, name, scale=1.0):
        key = (name, scale)
        if key not in self.cache:
            im = Image.open(os.path.join(self.root, self.meta(name)['file'])).convert('RGBA')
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


def wall_pieces():
    """
    The wall tile by tile, as the game builds it: every tile draws its post and the run back to its
    neighbour at c-1 (Wall_Left) or r-1 (Wall_Right); a corner joined both ways draws both, a tile
    joined neither way is a lone post. Tiles in a tower's span carry the tower's key: they are drawn
    under the tower and fall with it (plate px).
    """
    tiles, links = {}, set()
    for i in range(len(WALL) - 1):
        (c0, r0), (c1, r1) = WALL[i], WALL[i + 1]
        tower = TOWER_SPANS.get(i)
        steps = int(max(abs(c1 - c0), abs(r1 - r0)))
        dc, dr = (c1 > c0) - (c1 < c0), (r1 > r0) - (r1 < r0)
        for k in range(steps + 1):
            tile = (c0 + dc * k, r0 + dr * k)
            if tower or tile not in tiles:
                tiles[tile] = tower
            if k:
                back = tile if dc + dr > 0 else (tile[0] - dc, tile[1] - dr)
                links.add((back, 'c' if dr == 0 else 'r'))
    out = []
    for (c, r), tower in tiles.items():
        x, y = plate(c, r)
        joined = [WALL_SPRITES[axis] for axis in ('c', 'r') if ((c, r), axis) in links] or [WALL_SPRITES['post']]
        out += [{'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1), 'tower': tower} for sprite in joined]
    return sorted(out, key=lambda p: p['y'])


def room(c, r):
    """Tiles from a grid point to the nearest building or wall."""
    best = min(math.hypot(c - tc, r - tr) - fp / 2 for _, _, _, tc, tr, fp in TARGETS)
    for (c0, r0), (c1, r1) in zip(WALL, WALL[1:]):
        dc = max(min(c0, c1) - c, 0, c - max(c0, c1))
        dr = max(min(r0, r1) - r, 0, r - max(r0, r1))
        best = min(best, math.hypot(dc, dr))
    return best


def wooded(x, y):
    """The original's forests, carried on past the plate's edges."""
    if any(inside((x, y), f) for f in FORESTS):
        return min(edge_distance((x, y), f) for f in FORESTS if inside((x, y), f))
    if x < 0:
        return 60 - x
    if y > 720 and (x < 290 or x > 950):
        return 40 + min(y - 720, abs(x - 290) if x < 290 else abs(x - 950))
    if x > 1280 and y > 410:
        return 40
    return -1


def build_ground(sprites):
    rng = random.Random(11)
    x0, y0, x1, y1 = GROUND
    w, h = x1 - x0, y1 - y0
    grass = sprites.image('Tileset01_Grass01', HD)
    core = grass.crop((grass.width // 3, grass.height // 3, 2 * grass.width // 3, 2 * grass.height // 3)).convert('RGB')
    ground = Image.new('RGBA', (w, h), core.resize((1, 1), Image.BOX).getpixel((0, 0)) + (255,))
    for gy in range(-60, h + 80, 62):
        for gx in range(-80, w + 100, 104):
            shift = 52 if (gy // 62) % 2 else 0
            sprites.paste(ground, rng.choice(GRASS), gx + shift + rng.uniform(-30, 30), gy + rng.uniform(-20, 20), HD, rng.random() < 0.5)
    for _, _, _, c, r, fp in TARGETS:
        x, y = plate(c, r)
        pad = 'Splat3x3_3m' if fp >= 3 else 'Splat2x2_3m'
        sprites.paste(ground, pad, x - x0, y - y0, HD * fp / (3 if fp >= 3 else 2))
    base = [plate(c, r) for c, r in BASE]
    trees = []
    for gy in range(y0 - 40, y1 + 140, 28):
        for gx in range(x0 - 40, x1 + 60, 36):
            x, y = gx + rng.uniform(-16, 16), gy + rng.uniform(-10, 10)
            depth = wooded(x, y)
            if depth > 18 and rng.random() < 0.6:
                trees.append((y, rng.choice(TREES), x, rng.random() < 0.5))
            elif inside((x, y), base) and room(*grid(x, y)) > 2.2 and rng.random() < 0.035:
                trees.append((y, rng.choice(DECOR), x, rng.random() < 0.5))
    for y, name, x, flip in sorted(trees):
        sprites.paste(ground, name, x - x0, y - y0, HD, flip)
    return ground.convert('RGB')


def card(sprites, kind):
    w, h = CARD
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    top, bottom = (126, 48, 32), (48, 16, 12)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)) + (255,))
    glow = Image.new('L', (w, h))
    ImageDraw.Draw(glow).ellipse((w * 0.05, h * 0.05, w * 0.95, h * 0.6), fill=90)
    im = Image.composite(Image.new('RGBA', (w, h), (232, 156, 96, 255)), im, glow.filter(ImageFilter.GaussianBlur(26)))
    portrait = sprites.image(PORTRAITS[kind])
    # The HUD shows the card's top w x 1.23w: the portrait fills that window from the head down.
    window = w * 79 / 64
    scale = min(w * 1.04 / portrait.width, window * 0.98 / portrait.height)
    p = portrait.resize((round(portrait.width * scale), round(portrait.height * scale)), Image.LANCZOS)
    im.alpha_composite(p, ((w - p.width) // 2, round(window - p.height + h * 0.02)))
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
    assets = os.path.join(GAME, 'assets')
    clips, troop_frames = {}, {}
    for kind, bundle in TROOPS.items():
        clips[kind] = {}
        for name, clip in sprites.index['animations'][bundle].items():
            if name.split('_')[0] in ('walk', 'attack', 'idle', 'wave'):
                clips[kind][name] = {'fps': clip['fps'], 'frames': clip['frames']}
                troop_frames.update({f: PACK.get(kind, PACK['troop']) for f in clip['frames']})
    guard = {}
    for name, clip in sprites.index['animations'][GUARD].items():
        if name.split('_')[0] in ('attack', 'idle'):
            guard[name] = {'fps': clip['fps'], 'frames': clip['frames']}
            troop_frames.update({f: PACK['archer'] for f in clip['frames']})
    walls = wall_pieces()
    scale_of = {}
    for name in {t[2] for t in TARGETS} | {p['sprite'] for p in walls} | set(RUBBLE) | set(SPIKES) | {CALTROPS, GRAVE}:
        scale_of[name] = PACK['building']
    scale_of.update(troop_frames)
    for name in FIRE:
        scale_of[name] = PACK['fire']
    sheet, spots = pack({n: sprites.image(n, k) for n, k in scale_of.items()})
    sheet.save(os.path.join(assets, 'base.webp'), 'WEBP', quality=88, method=6)
    build_ground(sprites).save(os.path.join(assets, 'ground.webp'), 'WEBP', quality=80, method=6)
    for kind in PORTRAITS:
        card(sprites, kind).convert('RGB').save(os.path.join(assets, f'card-{kind}.webp'), 'WEBP', quality=90)
        portrait = sprites.image(PORTRAITS[kind])
        k = 120 / portrait.height
        portrait.resize((round(portrait.width * k), 120), Image.LANCZOS).save(os.path.join(assets, f'troop-{kind}.webp'), 'WEBP', quality=90)

    frames = {}
    for name, (x, y, w, h) in spots.items():
        m, k = sprites.meta(name), scale_of[name]
        frames[name] = [x, y, w, h, round(m['originX'] * k, 1), round(m['originY'] * k, 1), k]
    targets = []
    for key, kind, sprite, c, r, fp in TARGETS:
        x, y = plate(c, r)
        m = sprites.meta(sprite)
        left, top = x - m['originX'] * HD, y - m['originY'] * HD
        rect = [round(left, 1), round(top, 1), round(left + m['w'] * HD, 1), round(top + m['h'] * HD, 1)]
        targets.append({'key': key, 'kind': kind, 'sprite': sprite, 'anchor': [round(x, 1), round(y, 1)], 'plate': rect, 'footprint': fp})
    wall_line = [[round(v, 1) for v in plate(c, r)] for c, r in WALL]
    base = [[round(v, 1) for v in plate(c, r)] for c, r in BASE]
    lines = [
        '/**',
        " * Generated by art/build.py from DomiNations' own sprites (CDN bundles decoded by",
        ' * factory/py/bhg.py). Frames are [x, y, width, height, originX, originY, atlas px per HD px] in',
        " * base.webp; the origin is the point the game anchors the sprite on (a building's footprint",
        " * centre, a troop's feet). Positions are plate px (the 1280x720 painting the stage shows at 0.75).",
        ' */',
        '',
        'export type BaseFrame = readonly [number, number, number, number, number, number, number];',
        'export type Clip = { fps: number; frames: readonly string[] };',
        '',
        '/** Plate px per HD sprite px. */',
        f'export const HD_TO_PLATE = {HD};',
        '/** One grid tile in plate px. */',
        f'export const TILE = {{ width: {round(TILE[0], 2)}, height: {round(TILE[1], 2)} }};',
        '/** Where ground.webp sits, in plate px: its top-left corner. */',
        f'export const GROUND_ORIGIN = {{ x: {GROUND[0]}, y: {GROUND[1]} }};',
        '',
        f'export const BASE_FRAMES: Record<string, BaseFrame> = {json.dumps(frames, sort_keys=True)};',
        '',
        f"export const TROOP_CLIPS: Record<'infantry' | 'archer' | 'rider', Record<string, Clip>> = {json.dumps(clips)};",
        '/** The crossbowman on each archer tower, and where he stands: HD px from the tower\'s anchor. */',
        f'export const GUARD_CLIPS: Record<string, Clip> = {json.dumps(guard)};',
        f'export const TOWER_DECK = {{ x: {TOWER_DECK[0]}, y: {TOWER_DECK[1]} }};',
        '',
        f'export const TARGET_LAYOUT = {json.dumps(targets)} as const;',
        '',
        '/** The outer wall\'s corners; spans 2 and 5 run through the towers. */',
        f'export const WALL_CORNERS = {json.dumps(wall_line)} as const;',
        '',
        '/** One per wall tile and join; `tower`: the tile lies in that tower\'s span. */',
        f'export const WALL_PIECES: readonly {{ sprite: string; x: number; y: number; tower: string | null }}[] = {json.dumps(walls)};',
        '',
        '/** Everything inside the wall, a little past its line. */',
        f'export const BASE_OUTLINE = {json.dumps(base)} as const;',
        '',
        f'export const FOREST_OUTLINES = {json.dumps(FORESTS)} as const;',
        '',
        f'export const RUBBLE_SPRITES = {json.dumps(RUBBLE)} as const;',
        f'export const SPIKE_FRAMES = {json.dumps(SPIKES)} as const;',
        f'export const CALTROPS = {json.dumps(CALTROPS)};',
        f'export const FIRE_FRAMES = {json.dumps(FIRE)} as const;',
        f'export const GRAVE = {json.dumps(GRAVE)};',
        '',
    ]
    with open(os.path.join(GAME, 'game', 'base-art.ts'), 'w') as f:
        f.write('\n'.join(lines))
    print(f'base.webp {sheet.width}x{sheet.height}, {len(spots)} sprites')


if __name__ == '__main__':
    main(sys.argv[1])
