"""Builds the Rise of an Empire playable's art from DomiNations' own sprites.

Usage: build.py APK_RAW_DIR SPRITES_DIR [SPRITES_DIR...]
APK_RAW_DIR is a factory run's extract/raw (the APK's textures: the logo, the smoke puff, the wood
chips and leaves of a felled tree, the god rays and sparkles of the victory screen, the HUD chrome).
Each SPRITES_DIR is `factory/py/bhg.py export` output; together they hold these bundles (fetched
with `bhg.py fetch`):
  Buildings/ftue Buildings/5m Buildings/5m_2 Buildings/military Buildings/military_walls
  Buildings/misc Buildings/splats Buildings/debris Units/5m_citizen Units/1m_soldier Units/5m_ranged
  UI/atlas_ftue_misc_1 UI/atlas_ftue_misc_2 UI/atlas_speedups UI/atlas_misc_2 UI/atlas_hud

Everything stands on the game's isometric grid, in world px: one HD sprite px is WORLD_PER_HD world
px, and grid (0, 0) is the middle of the town. The town is rebuilt at each age: a tribe's camp in a
ring of forest, a Stone Age village behind a palisade, a Medieval town behind stone walls. Writes:
  assets/ground.webp    meadow and the woods around it, baked
  assets/roads.webp     the road round the town square, baked, laid in the Medieval Age
  assets/sprites.webp   every age's buildings, towers and walls, trees, peasants, raiders, HUD icons,
                        parchment, smoke, felling and victory effects, the medal, its stars and ribbon
  assets/logo.webp      the DomiNations logo
  game/village-art.ts   frames, animation clips and the layout the session plays on
"""

import glob
import json
import math
import os
import random
import sys

from PIL import Image

GAME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

WORLD_PER_HD = 0.4
TILE = (126 * WORLD_PER_HD, 89 * WORLD_PER_HD)
# The square road round the village and the outer wall, as grid half-widths.
RING = 7
WALL = 11
# Past this grid half-width the meadow turns to woods.
WOODS = 13.2
GROUND = (-1000, -580, 1000, 580)
GROUND_RES = 0.85

# Atlas px per HD px, per kind of sprite: troops are drawn larger than buildings, so they keep every pixel.
PACK = {'building': 0.55, 'unit': 1.0}
# HUD icons and panel pieces, packed to a height in atlas px.
UI = {'coin_icon': 64, 'food_icon': 64, 'crown_icon': 72, 'speedups_gold': 76, 'checkmark': 96, 'workerhead': 68, 'workerheadb': 68}
# The game's own HUD chrome at native size: pieces cut from its HUD atlas (the APK's slices) and
# its UI bundles. Frames, plaques and buttons are drawn nine-sliced at any size.
CHROME_SLICES = {
    'plaque': 'HUD_Atlas_HD@1_1250',
    'frame': 'HUD_Atlas_HD@1234_1649',
    'socket': 'HUD_Atlas_HD@737_887',
    'arrow': 'HUD_Atlas_HD@1943_823',
    'button': 'HUD_Atlas_HD@1408_1091',
    'medallion': 'HUD_Atlas_HD@972_202',
}
CHROME_UI = {'confirm': 'confirm', 'pill': 'event_title_thin', 'dot': 'TrainingDot', 'dotFrame': 'TrainingDotFrame'}
# The blue square button the game's own corner controls sit on, for the mute and replay buttons.
CONTROL_SLICE = 'HUD_Atlas_HD@510_753'
# The marketing team's own DomiNations UI art, WebP in the repo's public/provided_assets. Where a piece
# fits, it wins over the copy cut from the APK:
#   FtueHand          the game's tutorial hand, for every tap hint (its fingertip is the frame's origin)
#   ftue_arrow        the game's yellow tutorial arrow, over whatever is to be tapped
#   alliancebanner  the red war banner behind the BARBARIANS ATTACK! call
#   DN_Logo1024x1863  the clean logo (the APK's carries seasonal decorations)
#   button_toggle_off_blue  the whole blue square button under the mute and replay controls
PROVIDED = os.path.join(os.path.dirname(os.path.dirname(GAME)), 'public', 'provided_assets')
PROVIDED_PIECES = {'ftue_hand': ('FtueHand', 'height', 150), 'ftue_arrow': ('ftue_arrow', 'height', 111), 'war_banner': ('alliancebanner', 'width', 700)}

# The tribe's camp, deep in the woods (grid c, r): the bone huts round its fire, a lean-to and a hut.
CAMP = [('TownCenter_0m', 0, 0), ('House_0m_0', 3.2, 0.5, True), ('Barracks_01', 0.9, -3.2), ('HousePile_0m_0', -0.4, 3.2)]
# The forest round the camp, which the tribe clears to grow: thickets in a ring, single trees inside
# and outside it, all at grid radius (c, r round the camp).
THICKET_SPRITES = ['Tileset01_Background_Forest03', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest01']
EDGE_TREES = ['Tileset01_TreeLarge1', 'Tileset01_TreeMed1', 'Tileset01_TreeMed2', 'Tileset01_TreeLarge1', 'Tileset01_TreeSm1', 'Tileset01_TreeMed1', 'Tileset01_Tree01_Fruit', 'Tileset01_TreeSm2']
RING_FOREST = {'thickets': 7, 'thicket': 5.4, 'inner': (8, 4.3), 'outer': (12, 6.9), 'seed': 23}

# The Stone Age village: its Town Center, huts round it and a palisade; then the Medieval town: a palace,
# a market, a temple, a bank and a granary, homes and farms round the road, a stone wall round it all.
SIDES = [(-4.6, 0), (0, -4.6), (4.6, 0), (0, 4.6)]
STONE = [('TownCenter_1m_1', 0, 0)] + [('House_1m_1', c, r) for c, r in SIDES + [(-4.4, 3.0), (3.0, -4.4), (2.4, 5.4), (5.4, 2.4)]]
MEDIEVAL = [('TownCenter_5m_2', 0, 0), ('Market_5m_1', -4.6, 0), ('Temple_5m_1', 0, -4.6), ('Bank_5m_1', 4.6, 0), ('Granary_5m_1', 0, 4.6)]
FOOTPRINT = {'TownCenter': 5.6, 'House': 2, 'Barracks': 2}
# Inside the road's corners, in the order the towers go up: west, east, north, then south (Medieval only).
TOWER_SLOTS = [(-5.4, 5.4), (5.4, -5.4), (-5.4, -5.4), (5.4, 5.4)]
# Each age's tower on each slot, with what it fires: the Stone Age's log and stone garrisons, then the
# Medieval archer, fire and garrison towers.
STONE_TOWERS = [('stone', 'Tower_Troop_1m_1'), ('stone', 'Tower_Troop_1m_3'), ('stone', 'Tower_Troop_1m_1')]
MEDIEVAL_TOWERS = [('archer', 'Tower_4'), ('fire', 'Tower_Fire_2'), ('garrison', 'Tower_Troop_3m_8'), ('archer', 'Tower_4')]
# Where the crossbowman stands on Tower_4's deck, HD px from the tower's anchor.
TOWER_DECK = (-14, -104)
# The game paints banners in their owner's colour at run time; the art leaves them white.
TEAM_BLUE = (46, 92, 196)

# The meadow round the forest: the woodcutters' lumber camp, an old ruin, fruit trees and rocks.
# They go in a puff as the Medieval town spreads over them.
DECOR = [
    ('Construction_Supplies', -9.0, 3.4, False),
    ('Tileset01_GoodyHut01', 9.2, -3.4, True),
    ('Tileset01_Tree01_STATE2', 8.8, 2.6, False),
    ('Tileset01_TreeLarge1', -1.2, 9.2, False),
    ('Tileset01_TreeMed1', -9.2, -1.6, True),
    ('Tileset01_RockLarge', 2.6, -9.0, False),
    ('Tileset01_Tree01_Fruit', 9.0, 6.2, True),
    ('Tileset01_TreeMed2', -4.6, -9.0, False),
    ('Tileset01_TreeSm2', 4.2, 9.0, True),
    ('Tileset01_RockMed', -9.0, -5.8, False),
]
# The palisade round the Stone Age village and the stone wall round the Medieval town (grid half-widths).
PALISADE = 7
PALISADE_SPRITES = {'c': 'Wall_Left_1m_1', 'r': 'Wall_Right_1m_1', 'post': 'Wall_Post_1m_1'}
WALL_SPRITES = {'c': 'Wall_Left_5m_6', 'r': 'Wall_Right_5m_6', 'post': 'Wall_Post_5m_6'}
# An elbow is named for the tile corner its bend sits in; Straight_R runs along r, mirrored along c.
ROAD = {'straight': 'Road_1m_Straight_R', 'top': 'Road_1m_Elbow_N', 'bottom': 'Road_1m_Elbow_S', 'side': 'Road_1m_Elbow_W'}
PADS = ['Splat2x2_3m', 'Splat3x3_3m', 'Splat6x6_3m']
GRASS = ['Tileset01_Grass01', 'Tileset01_Grass02']
WOOD_TREES = ['Tileset01_Background_Forest01', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest03', 'Tileset01_TreeLarge1', 'Tileset01_TreeMed1', 'Tileset01_TreeMed2']
EDGE_DECOR = ['Tileset01_TreeSm1', 'Tileset01_TreeSm2', 'Tileset01_RockSmall', 'Tileset01_TreeMed1']
GRAVE = 'Gravestone_01'
PEON = 'Units-5m_citizen'
PEON_CLIPS = ('walk_e', 'walk_se', 'walk_ne', 'run_e', 'run_se', 'run_ne', 'chop_ne', 'chop_e', 'celebrate', 'idle_se', 'idle_e', 'talk_e', 'talk_se')
RAIDER = 'Units-1m_soldier'
GUARD = 'Units-5m_ranged'
# The APK's effect textures, packed at these sizes (atlas px): the felled tree's wood chips (a 4x4
# sheet of one chip turning over) and leaf, the god rays and sparkle of the victory screen.
FX = {'leaf': ('FX_treeleaves', 24), 'godray': ('godray', 150), 'sparkle': ('sparkle', 64), 'starglow': ('starglow', 96)}
CHIP = ('wood_flip', 4, 30)
# The victory screen: the game's achievement medal with its three star slots, the gold star that
# fills each, and the level-up ribbon with its star taken out and its cloth dyed green.
MEDAL, STAR, RIBBON = 'AchievementMedal', 'achievementStar', 'levelUp_1392'
RIBBON_WIDTH = 560


def ring_forest():
    """
    The forest round the camp: its thickets first, evenly round their ring, then the single trees of
    the inner and outer rings, set between the thickets, each with a little jitter.
    """
    rng = random.Random(RING_FOREST['seed'])
    count = RING_FOREST['thickets']
    out = []
    for i in range(count):
        angle = (i + 0.5 + rng.uniform(-0.12, 0.12)) / count * 2 * math.pi
        reach = RING_FOREST['thicket'] + rng.uniform(-0.25, 0.25)
        out.append((THICKET_SPRITES[i % len(THICKET_SPRITES)], round(math.cos(angle) * reach, 2), round(math.sin(angle) * reach, 2), i % 2 == 1))
    trees = 0
    for ring in ('inner', 'outer'):
        n, radius = RING_FOREST[ring]
        for i in range(n):
            angle = (i + rng.uniform(-0.25, 0.25)) / n * 2 * math.pi
            reach = radius + rng.uniform(-0.3, 0.3)
            out.append((EDGE_TREES[trees % len(EDGE_TREES)], round(math.cos(angle) * reach, 2), round(math.sin(angle) * reach, 2), rng.random() < 0.5))
            trees += 1
    return out


FOREST = ring_forest()
THICKET_COUNT = RING_FOREST['thickets']


def tint_cloth(im, color=TEAM_BLUE):
    """Banners in the owner's colour: white cloth and its lavender shading, grown out from the white."""
    import numpy as np

    a = np.array(im.convert('RGBA')).astype(np.float32)
    rgb = a[..., :3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    solid = a[..., 3] > 0
    lavender = (b - r > 28) & (b > 110) & (b >= g)
    cloth = (mn > 196) & (sat < 0.09) & solid
    near = (((mn > 165) & (sat < 0.16)) | lavender) & solid
    for _ in range(30):
        grown = cloth.copy()
        grown[1:] |= cloth[:-1]
        grown[:-1] |= cloth[1:]
        grown[:, 1:] |= cloth[:, :-1]
        grown[:, :-1] |= cloth[:, 1:]
        cloth = grown & near
    shade = np.clip(rgb.mean(-1) / 255 / 0.9, 0, 1.2)[..., None]
    target = np.array(color, np.float32)[None, None, :]
    tinted = np.clip(target * np.minimum(shade, 1) + (shade - 1).clip(0) * 255 * 0.8, 0, 255)
    a[..., :3] = np.where(cloth[..., None], tinted, rgb)
    return Image.fromarray(a.astype(np.uint8))


def victory_ribbon(im):
    """
    The level-up ribbon without its star, the cloth dyed green. The ribbon's front band hides the
    star's middle; above and below the band's gold edging, between the folds, only the star shows.
    """
    import colorsys

    import numpy as np

    a = np.array(im.convert('RGBA')).astype(np.float32)
    r, g, b, alpha = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    gold = (r > 170) & (g > 130) & (b < 200) & (r - b > 40) & (alpha > 200)
    for x in range(322, 703):
        rows = np.where(gold[150:320, x])[0]
        if len(rows):
            top = 150 + rows[0]
            a[: top - 1, x, 3] = 0
            a[top - 1, x, 3] *= 0.5
        if 372 <= x <= 652:
            rows = np.where(gold[300:420, x])[0]
            if len(rows):
                bottom = 300 + rows[-1]
                a[bottom + 2 :, x, 3] = 0
                a[bottom + 1, x, 3] *= 0.5
    for y, x in zip(*np.where(a[..., 3] > 0)):
        h, s_, v = colorsys.rgb_to_hsv(*(a[y, x, :3] / 255))
        if 0.5 < h < 0.75 and s_ > 0.12:
            a[y, x, :3] = [c * 255 for c in colorsys.hsv_to_rgb(h - 0.21, min(1, s_ * 1.3), v * 0.66)]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def warm(im, color=(255, 214, 130)):
    """A white effect texture in the victory screen's gold."""
    r, g, b, a = im.convert('RGBA').split()
    tint = Image.new('RGBA', im.size, color + (255,))
    out = Image.composite(tint, Image.new('RGBA', im.size), a)
    out.putalpha(a)
    return out


def world(c, r):
    return (c - r) * TILE[0] / 2, (c + r) * TILE[1] / 2


def footprint(sprite):
    for prefix, fp in FOOTPRINT.items():
        if sprite.startswith(prefix):
            return fp
    return 2 if sprite.startswith('Tower') else 3


class Sprites:
    def __init__(self, roots):
        self.meta_of, self.animations, self.cache = {}, {}, {}
        for root in roots:
            index = json.load(open(os.path.join(root, 'index.json')))
            for name, m in index['sprites'].items():
                self.meta_of.setdefault(name, {**m, 'file': os.path.join(root, m['file'])})
            for bundle, clips in index['animations'].items():
                self.animations.setdefault(bundle, clips)

    def meta(self, name):
        return self.meta_of[name]

    def image(self, name, scale=1.0):
        key = (name, scale)
        if key not in self.cache:
            im = Image.open(self.meta(name)['file']).convert('RGBA')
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


def build_ground(sprites):
    """Grass everywhere, a few trees past the wall, then woods all round."""
    rng = random.Random(7)
    x0, y0, x1, y1 = GROUND
    k = GROUND_RES
    w, h = round((x1 - x0) * k), round((y1 - y0) * k)
    grass = sprites.image('Tileset01_Grass01', WORLD_PER_HD * k)
    core = grass.crop((grass.width // 3, grass.height // 3, 2 * grass.width // 3, 2 * grass.height // 3)).convert('RGB')
    ground = Image.new('RGBA', (w, h), core.resize((1, 1), Image.BOX).getpixel((0, 0)) + (255,))
    step = (104 * k, 62 * k)
    for row, gy in enumerate(range(round(-60 * k), h + 80, round(step[1]))):
        for gx in range(round(-80 * k), w + 100, round(step[0])):
            shift = step[0] / 2 if row % 2 else 0
            sprites.paste(ground, rng.choice(GRASS), gx + shift + rng.uniform(-30, 30) * k, gy + rng.uniform(-20, 20) * k, WORLD_PER_HD * k, rng.random() < 0.5)
    trees = []
    for gy in range(y0 - 60, y1 + 160, 26):
        for gx in range(x0 - 60, x1 + 80, 34):
            x, y = gx + rng.uniform(-14, 14), gy + rng.uniform(-9, 9)
            c, r = grid(x, y)
            reach = max(abs(c), abs(r)) + 0.6 * math.sin(c * 0.9) * math.cos(r * 0.7)
            if reach > WOODS and rng.random() < 0.62:
                trees.append((y, rng.choice(WOOD_TREES), x, rng.random() < 0.5))
            elif WALL + 0.9 < reach < WOODS - 0.4 and rng.random() < 0.025:
                trees.append((y, rng.choice(EDGE_DECOR), x, rng.random() < 0.5))
    for y, name, x, flip in sorted(trees):
        sprites.paste(ground, name, (x - x0) * k, (y - y0) * k, WORLD_PER_HD * k, flip)
    return ground.convert('RGB')


def grid(x, y):
    a, b = x / (TILE[0] / 2), y / (TILE[1] / 2)
    return (a + b) / 2, (b - a) / 2


def road_tiles():
    """The square road, tile by tile: elbows at its four corners, straight runs between."""
    tiles = {}
    for i in range(-RING, RING + 1):
        for c, r in ((i, -RING), (i, RING), (-RING, i), (RING, i)):
            corner = abs(c) == RING and abs(r) == RING
            if corner and c == r:
                tiles[(c, r)] = (ROAD['top'] if c < 0 else ROAD['bottom']), False
            elif corner:
                tiles[(c, r)] = ROAD['side'], c > 0
            else:
                tiles[(c, r)] = ROAD['straight'], abs(r) == RING
    return [(c, r, sprite, flip) for (c, r), (sprite, flip) in tiles.items()]


def build_roads(sprites):
    span = (RING + 1.5) * TILE[0], (RING + 1.5) * TILE[1]
    w, h = round(span[0] * 2), round(span[1] * 2)
    roads = Image.new('RGBA', (w, h))
    for c, r, sprite, flip in sorted(road_tiles(), key=lambda t: world(t[0], t[1])[1]):
        x, y = world(c, r)
        sprites.paste(roads, sprite, x + span[0], y + span[1], WORLD_PER_HD, flip)
    return roads, (-span[0], -span[1], w, h)


def wall_pieces(ring, sprites):
    """
    A wall round the town, `ring` tiles out, tile by tile as the game builds it: every tile draws its
    post and the run back to its neighbour at c-1 (Wall_Left) or r-1 (Wall_Right). Ordered round the
    town from the north corner, clockwise, the way the wall goes up.
    """
    corners = [(-ring, -ring), (ring, -ring), (ring, ring), (-ring, ring), (-ring, -ring)]
    tiles, links = [], set()
    for (c0, r0), (c1, r1) in zip(corners, corners[1:]):
        steps = max(abs(c1 - c0), abs(r1 - r0))
        dc, dr = (c1 > c0) - (c1 < c0), (r1 > r0) - (r1 < r0)
        for k in range(steps + 1):
            tile = (c0 + dc * k, r0 + dr * k)
            if tile not in tiles:
                tiles.append(tile)
            if k:
                back = tile if dc + dr > 0 else (tile[0] - dc, tile[1] - dr)
                links.add((back, 'c' if dr == 0 else 'r'))
    out = []
    for c, r in tiles:
        x, y = world(c, r)
        joined = [sprites[axis] for axis in ('c', 'r') if ((c, r), axis) in links] or [sprites['post']]
        angle = (math.atan2(x, -y / 0.7) + 2 * math.pi) % (2 * math.pi)
        out += [{'sprite': s, 'x': round(x, 1), 'y': round(y, 1), 'order': round(angle / (2 * math.pi), 4)} for s in joined]
    return sorted(out, key=lambda p: p['order'])


def homes():
    """The town that grows round the square: a ring of houses, a market on two sides, farms on the corners."""
    out = []
    for i, s in enumerate((-5.6, -2.8, 0, 2.8, 5.6)):
        for side, (c, r) in enumerate(((9, s), (-9, -s), (-s, 9), (s, -9))):
            market = s == 0 and side < 2
            sprite = 'Market_5m_1' if market else ('House_5m_1' if (i + side) % 2 else 'House_5m_2')
            out.append((sprite, c, r))
    for c, r in ((9, 9), (-9, -9), (9, -9), (-9, 9)):
        out.append(('Farm_5m_1' if c == r else 'Farm_5m_2', c, r))
    placed = []
    for sprite, c, r in out:
        x, y = world(c, r)
        angle = (math.atan2(x, -y / 0.7) + 2 * math.pi) % (2 * math.pi)
        placed.append({'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1), 'footprint': footprint(sprite), 'order': round(angle / (2 * math.pi), 4)})
    return sorted(placed, key=lambda p: p['order'])


def placed(sprite, c, r, flip=False):
    x, y = world(c, r)
    return {'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1), 'footprint': footprint(sprite), **({'flip': True} if flip else {})}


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


def clips_of(sprites, bundle, wanted, rename=None):
    out = {}
    for name, clip in sprites.animations[bundle].items():
        if name in wanted or name.split('_')[0] in wanted:
            frames = [rename(f) if rename else f for f in clip['frames']]
            out[name] = {'fps': clip['fps'], 'frames': frames}
    return out


def provided(name):
    """One of the marketing team's pieces from public/provided_assets."""
    return Image.open(os.path.join(PROVIDED, name + '.webp')).convert('RGBA')


def fit(im, side, size):
    """`im` cropped to what it shows and scaled so its height (or width) is `size` px."""
    im = im.crop(im.getbbox())
    k = size / (im.height if side == 'height' else im.width)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def fingertip(hand):
    """Where the hand points: its most up-and-left solid pixel, as the hand points up and left."""
    alpha = hand.getchannel('A').load()
    best = None
    for y in range(hand.height):
        for x in range(hand.width):
            if alpha[x, y] > 160 and (best is None or x + y < best[0] + best[1]):
                best = (x, y)
    return [best[0] + 4, best[1] + 4]


def apk_texture(raw, prefix):
    return Image.open(glob.glob(os.path.join(raw, 'textures', f'{prefix}-*.png'))[0]).convert('RGBA')


def apk_slice(raw, name):
    return Image.open(glob.glob(os.path.join(raw, 'slices', f'{name}-*.png'))[0]).convert('RGBA')


def main(raw, roots):
    sprites = Sprites(roots)
    assets = os.path.join(GAME, 'assets')
    clips = {
        'peonMale': clips_of(sprites, PEON, PEON_CLIPS, lambda f: f.replace('_F_', '_')),
        'peonFemale': clips_of(sprites, PEON, PEON_CLIPS),
        'raider': clips_of(sprites, RAIDER, ('walk', 'attack', 'idle')),
        'guard': clips_of(sprites, GUARD, ('attack', 'idle')),
    }
    scale_of = {}
    for group in clips.values():
        for clip in group.values():
            scale_of.update({f: PACK['unit'] for f in clip['frames']})
    towers = {sprite for _, sprite in STONE_TOWERS + MEDIEVAL_TOWERS}
    buildings = {t[0] for t in FOREST} | {t[0] for t in DECOR} | {t[0] for t in CAMP + STONE + MEDIEVAL} | towers
    buildings |= set(PADS) | set(WALL_SPRITES.values()) | set(PALISADE_SPRITES.values()) | {GRAVE}
    buildings |= {h['sprite'] for h in homes()}
    scale_of.update({n: PACK['building'] for n in buildings})
    images = {n: sprites.image(n, k) for n, k in scale_of.items()}
    images |= {n: tint_cloth(images[n]) for n in towers}
    for name, height in UI.items():
        k = height / sprites.meta(name)['h']
        scale_of[name] = k
        images[name] = sprites.image(name, k)
    parchment = sprites.image('parchment')
    images['parchment'] = parchment.crop((256, 380, 768, 636)).resize((384, 192), Image.LANCZOS)
    images['puff'] = apk_texture(raw, 'smoke').resize((96, 96), Image.LANCZOS)
    flat = {}
    for name, (texture, size) in FX.items():
        im = apk_texture(raw, texture)
        im = im.crop(im.getbbox())
        k = size / max(im.size)
        flat[name] = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    flat['godray'] = warm(flat['godray'])
    sheet_im, cells, chip = apk_texture(raw, CHIP[0]), CHIP[1], CHIP[2]
    cell = sheet_im.width // cells
    for i in range(cells * cells):
        im = sheet_im.crop(((i % cells) * cell, (i // cells) * cell, (i % cells + 1) * cell, (i // cells + 1) * cell))
        flat[f'chip{i}'] = im.resize((chip, chip), Image.LANCZOS)
    flat['medal'] = sprites.image(MEDAL)
    flat['star'] = sprites.image(STAR)
    ribbon = victory_ribbon(sprites.image(RIBBON))
    flat['ribbon'] = ribbon.resize((RIBBON_WIDTH, round(ribbon.height * RIBBON_WIDTH / ribbon.width)), Image.LANCZOS)
    for name, (source, side, size) in PROVIDED_PIECES.items():
        flat[name] = fit(provided(source), side, size)
    images |= flat
    chrome = {name: apk_slice(raw, piece) for name, piece in CHROME_SLICES.items()}
    chrome |= {name: sprites.image(piece) for name, piece in CHROME_UI.items()}
    images |= chrome
    sheet, spots = pack(images)
    sheet.save(os.path.join(assets, 'sprites.webp'), 'WEBP', quality=86, method=6)

    build_ground(sprites).save(os.path.join(assets, 'ground.webp'), 'WEBP', quality=78, method=6)
    roads, roads_rect = build_roads(sprites)
    roads.save(os.path.join(assets, 'roads.webp'), 'WEBP', quality=82, method=6)

    fit(provided('button_toggle_off_blue'), 'height', 96).save(os.path.join(assets, 'control.webp'), 'WEBP', quality=90, method=6)
    fit(provided('DN_Logo1024x1863'), 'height', 400).save(os.path.join(assets, 'logo.webp'), 'WEBP', quality=88, method=6)

    frames = {}
    for name, (x, y, w, h) in spots.items():
        if name in ('parchment', 'puff') or name in chrome or name in flat:
            frames[name] = [x, y, w, h, w / 2, h / 2, 1]
            continue
        m, k = sprites.meta(name), scale_of[name]
        frames[name] = [x, y, w, h, round(m['originX'] * k, 1), round(m['originY'] * k, 1), round(k, 4)]
    frames['ftue_hand'][4:6] = fingertip(flat['ftue_hand'])
    ages = {'camp': [placed(*b) for b in CAMP], 'stone': [placed(*b) for b in STONE], 'medieval': [placed(*b) for b in MEDIEVAL]}
    slots = [dict(zip('xy', map(lambda v: round(v, 1), world(c, r)))) for c, r in TOWER_SLOTS]
    kinds = lambda towers: json.dumps([{'key': k, 'sprite': s} for k, s in towers])
    def at(items):
        out = []
        for sprite, c, r, *flip in items:
            x, y = world(c, r)
            out.append({'sprite': sprite, 'x': round(x, 1), 'y': round(y, 1), **({'flip': True} if flip and flip[0] else {})})
        return out

    lines = [
        '/**',
        " * Generated by art/build.py from DomiNations' own sprites (CDN bundles decoded by",
        ' * factory/py/bhg.py). Frames are [x, y, width, height, originX, originY, atlas px per HD px] in',
        " * sprites.webp; the origin is the point the game anchors the sprite on (a building's footprint",
        " * centre, a troop's feet). Positions are world px, grid (0, 0) being the middle of the village.",
        ' */',
        '',
        'export type Frame = readonly [number, number, number, number, number, number, number];',
        'export type Clip = { fps: number; frames: readonly string[] };',
        'export type Placed = { sprite: string; x: number; y: number; flip?: boolean };',
        'export type Building = Placed & { footprint: number };',
        '',
        '/** World px per HD sprite px. */',
        f'export const WORLD_PER_HD = {WORLD_PER_HD};',
        '/** One grid tile in world px. */',
        f'export const TILE = {{ width: {round(TILE[0], 2)}, height: {round(TILE[1], 2)} }};',
        '/** Where ground.webp lies in the world, and how many image px it has per world px. */',
        f'export const GROUND = {{ x: {GROUND[0]}, y: {GROUND[1]}, width: {GROUND[2] - GROUND[0]}, height: {GROUND[3] - GROUND[1]}, res: {GROUND_RES} }};',
        '/** Where roads.webp lies in the world, one image px per world px. */',
        f'export const ROADS = {{ x: {round(roads_rect[0], 1)}, y: {round(roads_rect[1], 1)}, width: {roads_rect[2]}, height: {roads_rect[3]} }};',
        f'/** Grid half-widths of the Stone Age palisade, the Medieval road round the square and its outer wall. */',
        f'export const PALISADE = {PALISADE};',
        f'export const RING = {RING};',
        f'export const WALL = {WALL};',
        '',
        f'export const FRAMES: Record<string, Frame> = {json.dumps(frames, sort_keys=True)};',
        '',
        f"export const CLIPS: Record<'peonMale' | 'peonFemale' | 'raider' | 'guard', Record<string, Clip>> = {json.dumps(clips)};",
        "/** Where the crossbowman stands on the archer tower's deck: HD px from the tower's anchor. */",
        f'export const TOWER_DECK = {{ x: {TOWER_DECK[0]}, y: {TOWER_DECK[1]} }};',
        '',
        '/** The forest round the camp, its thickets first, then the single trees round them. */',
        f'export const FOREST: readonly Placed[] = {json.dumps(at(FOREST))};',
        f'export const THICKET_COUNT = {THICKET_COUNT};',
        '/** The middle of the town in each age, Town Center first. */',
        f"export const AGES: Record<'camp' | 'stone' | 'medieval', readonly Building[]> = {json.dumps(ages)};",
        '/** The tower plots, in the order they are built, and the tower each age puts on them. */',
        f'export const TOWER_SLOTS: readonly {{ x: number; y: number }}[] = {json.dumps(slots)};',
        f'export const STONE_TOWERS: readonly {{ key: string; sprite: string }}[] = {kinds(STONE_TOWERS)};',
        f'export const MEDIEVAL_TOWERS: readonly {{ key: string; sprite: string }}[] = {kinds(MEDIEVAL_TOWERS)};',
        '/** The Medieval town that grows round the square, in the order it goes up. */',
        f'export const HOMES: readonly (Building & {{ order: number }})[] = {json.dumps(homes())};',
        f'export const DECOR: readonly Placed[] = {json.dumps(at(DECOR))};',
        '/** One per wall tile and join, in the order each wall goes up round the town: the palisade, then the stone wall. */',
        f'export const PALISADE_PIECES: readonly {{ sprite: string; x: number; y: number; order: number }}[] = {json.dumps(wall_pieces(PALISADE, PALISADE_SPRITES))};',
        f'export const WALL_PIECES: readonly {{ sprite: string; x: number; y: number; order: number }}[] = {json.dumps(wall_pieces(WALL, WALL_SPRITES))};',
        '',
        f'export const PADS = {json.dumps(PADS)} as const;',
        f'export const GRAVE = {json.dumps(GRAVE)};',
        f'/** Wood chip frames in sprites.webp, `chip0` to `chip{CHIP[1] ** 2 - 1}`: one chip turning over. */',
        f'export const CHIP_FRAMES = {CHIP[1] ** 2};',
        "/** The victory medal's three star slots: centre and star width, medal px from its middle. */",
        f'export const MEDAL_SLOTS = {json.dumps([{"x": x - 107.5, "y": y - 93.5, "size": w} for x, y, w in ((37, 109, 78), (178, 109, 78), (107, 136, 110))])};',
        '',
    ]
    with open(os.path.join(GAME, 'game', 'village-art.ts'), 'w') as f:
        f.write('\n'.join(lines))
    print(f'sprites.webp {sheet.width}x{sheet.height}, {len(spots)} sprites')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
