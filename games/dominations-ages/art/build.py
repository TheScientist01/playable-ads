"""Builds the Army through the Ages playable's art from DomiNations' own sprites.

Usage: build.py APK_RAW_DIR SPRITES_DIR [SPRITES_DIR...]
APK_RAW_DIR is a factory run's extract/raw (the APK's textures: smoke, flame, fire smoke and
explosions, tumbling stone chips, the god rays and sparkles, the HUD chrome). Each SPRITES_DIR is
`factory/py/bhg.py export` output; together they hold these bundles:
  Buildings/ftue Buildings/military Buildings/military_walls Buildings/splats Buildings/debris
  Buildings/stronghold Units/1m_soldier Units/3m_soldier Units/5m_soldier Units/5m_cavalry
  Units/7m_soldier Units/10m_heavytank_2 Units/10m_bomber
  UI/atlas_ftue_misc_1 UI/atlas_ftue_misc_2 UI/atlas_speedups UI/atlas_misc_2 UI/atlas_hud

The scene is one long forest road, north up the screen. The viewer's army marches up it from a Stone
Age camp, through gates that grow it or carry it into the next age, past the horde's war bands, to
the horde's stronghold at the road's end. Positions are world px; one HD sprite px is WORLD_PER_HD
world px. Writes:
  assets/ground.webp    one stretch of the road and the woods either side; it repeats up the screen
  assets/sprites.webp   the camp, the stronghold, its walls and towers, the army in every age, the
                        horde, the bombers, effects, HUD icons and chrome, the medal, stars, ribbon
  assets/logo.webp      the DomiNations logo
  assets/control.webp   the blue square button under the mute and replay controls
  game/ages-art.ts      frames, animation clips and the layout the session plays on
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
# One stretch of road: x from -X to X, y from 0 to SEGMENT; the road's edges and the woods wrap top to bottom.
GROUND_X = 820
SEGMENT = 1024
GROUND_RES = 0.85
ROAD = {'half': 262, 'wobble': 16}

PACK = {'building': 0.55, 'fortress': 1.0, 'unit': 1.0, 'tank': 0.8, 'plane': 0.7, 'wall': 0.6}
UI = {'coin_icon': 64, 'food_icon': 64, 'crown_icon': 72}
CHROME_SLICES = {
    'plaque': 'HUD_Atlas_HD@1_1250',
    'frame': 'HUD_Atlas_HD@1234_1649',
    'socket': 'HUD_Atlas_HD@737_887',
    'arrow': 'HUD_Atlas_HD@1943_823',
    'button': 'HUD_Atlas_HD@1408_1091',
    'medallion': 'HUD_Atlas_HD@972_202',
}
CHROME_UI = {'confirm': 'confirm', 'pill': 'event_title_thin'}
# The marketing team's own DomiNations UI art (WebP in public/provided_assets) wins over APK copies:
#   FtueHand          the game's tutorial hand (fingertip on the origin)
#   ftue_arrow        the game's yellow tutorial arrow
#   alliancebanner    the red war banner behind the call-outs
#   DN_Logo1024x1863  the clean logo
#   button_toggle_off_blue  the blue square button under the mute and replay controls
PROVIDED = os.path.join(os.path.dirname(os.path.dirname(GAME)), 'public', 'provided_assets')
PROVIDED_PIECES = {'ftue_hand': ('FtueHand', 'height', 150), 'ftue_arrow': ('ftue_arrow', 'height', 111), 'war_banner': ('alliancebanner', 'width', 700)}

TEAM_BLUE = (46, 92, 196)
HORDE_RED = (178, 34, 26)

# The army, age by age: the bundle its troops come from, the clip names, and how it is drawn.
# `rename` turns the bundle's clip frames into this troop's (the knights share their bundle with horse archers).
AGES = [
    {'key': 'stone', 'bundle': 'Units-1m_soldier', 'walk': 'walk_ne', 'attack': 'attack_ne', 'pack': 'unit'},
    {'key': 'iron', 'bundle': 'Units-3m_soldier', 'walk': 'walk_ne', 'attack': 'attack_ne', 'pack': 'unit'},
    {'key': 'medieval', 'bundle': 'Units-5m_cavalry', 'walk': 'walk_ne', 'attack': 'attack_ne', 'pack': 'unit', 'rename': ('RangedCav', 'Cavalry')},
    {'key': 'gunpowder', 'bundle': 'Units-7m_soldier', 'walk': 'walk_ne', 'attack': 'attack_ne', 'pack': 'unit'},
    {'key': 'atomic', 'bundle': 'Units-10m_heavytank_2', 'walk': 'walk_n', 'attack': 'attack_n', 'pack': 'tank'},
]
HORDE = {'bundle': 'Units-5m_soldier', 'walk': 'walk_se', 'attack': 'attack_se', 'idle': 'idle_se'}
BOMBER = {'bundle': 'Units-10m_bomber', 'clip': 'walk_n'}

CAMP = [('TownCenter_1m_1', 0, 330), ('House_1m_1', -175, 250), ('House_1m_1', 185, 270), ('House_0m_0', -150, 420), ('House_0m_0', 160, 430)]
STRONGHOLD = 'Stronghold_5'
ENEMY_TOWER = 'Tower_6'
WALL_SPRITES = {'c': 'Wall_Left_5m_11', 'r': 'Wall_Right_5m_11', 'post': 'Wall_Post_5m_11'}
RUIN = 'Embassy_Destroyed'
PADS = ['Splat3x3_3m', 'Splat6x6_3m']
GRASS = ['Tileset01_Grass01', 'Tileset01_Grass02']
WOOD_TREES = ['Tileset01_Background_Forest01', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest03', 'Tileset01_TreeLarge1', 'Tileset01_TreeMed1', 'Tileset01_TreeMed2']
EDGE_DECOR = ['Tileset01_TreeSm1', 'Tileset01_TreeSm2', 'Tileset01_RockSmall', 'Tileset01_RockMed']
FX = {
    'puff': ('smoke', 96),
    'flame': ('flame', 96),
    'fireSmoke': ('smoke_fire', 112),
    'blast': ('explosion', 128),
    'ember': ('Smokewin_Ember', 40),
    'godray': ('godray', 150),
    'sparkle': ('sparkle', 64),
    'starglow': ('starglow', 96),
}
CHIP = ('stone_flip', 4, 26)
MEDAL, STAR, RIBBON = 'AchievementMedal', 'achievementStar', 'levelUp_1392'
RIBBON_WIDTH = 560


def tint_cloth(im, color=TEAM_BLUE):
    """Banners and cloth in the owner's colour: white cloth and its lavender shading, grown out from the white."""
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


def recolor_blue(im, color=HORDE_RED):
    """The stronghold's blue roofs, banners and trim in the horde's red."""
    import colorsys

    import numpy as np

    a = np.array(im.convert('RGBA')).astype(np.float32) / 255
    rgb = a[..., :3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    hue = np.zeros_like(mx)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    d = np.maximum(mx - mn, 1e-3)
    hue = np.where(mx == b, (4 + (r - g) / d) / 6, hue)
    hue = np.where(mx == g, (2 + (b - r) / d) / 6, hue)
    hue = np.where(mx == r, ((g - b) / d % 6) / 6, hue)
    blue = (hue > 0.5) & (hue < 0.75) & (sat > 0.18) & (a[..., 3] > 0)
    target_h, target_s, _ = colorsys.rgb_to_hsv(*(np.array(color) / 255))
    v = mx * 0.92
    s = np.clip(sat * 1.15, 0, 1) * 0.5 + target_s * 0.5
    h6 = target_h * 6
    i = np.floor(h6)
    f = h6 - i
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    i = int(i) % 6
    out = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)][i]
    for k in range(3):
        rgb[..., k] = np.where(blue, out[k], rgb[..., k])
    a[..., :3] = rgb
    return Image.fromarray((a * 255).clip(0, 255).astype(np.uint8))


def victory_ribbon(im):
    """The level-up ribbon without its star, the cloth dyed green (as the village playables have it)."""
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
    """A white effect texture in a warm colour."""
    a = im.convert('RGBA').getchannel('A')
    out = Image.composite(Image.new('RGBA', im.size, color + (255,)), Image.new('RGBA', im.size), a)
    out.putalpha(a)
    return out


def road_half(y):
    """The road's half-width at height y; it wavers, and repeats every SEGMENT."""
    t = 2 * math.pi * y / SEGMENT
    return ROAD['half'] + ROAD['wobble'] * math.sin(t * 3) + ROAD['wobble'] * 0.6 * math.cos(t * 7 + 1)


class Sprites:
    def __init__(self, roots):
        self.meta_of, self.animations, self.cache = {}, {}, {}
        for root in roots:
            index = json.load(open(os.path.join(root, 'index.json')))
            for name, m in index['sprites'].items():
                self.meta_of.setdefault(name, {**m, 'file': os.path.join(root, m['file'])})
            for bundle, clips in index['animations'].items():
                self.animations.setdefault(bundle, clips)

    def has(self, name):
        return name in self.meta_of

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
    """One stretch of road between the woods, seamless top to bottom: everything near an edge is drawn twice."""
    rng = random.Random(7)
    k = GROUND_RES
    w, h = round(2 * GROUND_X * k), round(SEGMENT * k)
    grass = sprites.image('Tileset01_Grass01', WORLD_PER_HD * k)
    core = grass.crop((grass.width // 3, grass.height // 3, 2 * grass.width // 3, 2 * grass.height // 3)).convert('RGB')
    ground = Image.new('RGBA', (w, h), core.resize((1, 1), Image.BOX).getpixel((0, 0)) + (255,))

    def paste_wrapped(name, x, y, flip):
        for dy in (-SEGMENT, 0, SEGMENT):
            sprites.paste(ground, name, (x + GROUND_X) * k, (y + dy) * k, WORLD_PER_HD * k, flip)

    step = (104, 62)
    rows = round(SEGMENT / step[1])
    for row in range(rows):
        gy = row * SEGMENT / rows
        for gx in range(-GROUND_X - 80, GROUND_X + 100, step[0]):
            shift = step[0] / 2 if row % 2 else 0
            paste_wrapped(rng.choice(GRASS), gx + shift + rng.uniform(-30, 30), gy + rng.uniform(-14, 14), rng.random() < 0.5)
    trees = []
    rows = round(SEGMENT / 26)
    for row in range(rows):
        gy = row * SEGMENT / rows
        for gx in range(-GROUND_X - 60, GROUND_X + 80, 34):
            x, y = gx + rng.uniform(-14, 14), gy + rng.uniform(-9, 9)
            half = road_half(y)
            if abs(x) > half:
                edge = abs(x) < half + 40
                if rng.random() < (0.45 if edge else 0.68):
                    trees.append((y, rng.choice(WOOD_TREES), x, rng.random() < 0.5))
            elif abs(x) > half - 50 and rng.random() < 0.05:
                trees.append((y, rng.choice(EDGE_DECOR), x, rng.random() < 0.5))
    for y, name, x, flip in sorted(trees):
        paste_wrapped(name, x, y, flip)
    return ground.convert('RGB')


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


def clip(sprites, bundle, name, rename=None):
    """One clip of a bundle, its frames renamed where `rename` says and only those the bundle holds."""
    source = sprites.animations[bundle][name]
    frames = [f.replace(*rename) if rename else f for f in source['frames']]
    frames = [f for f in frames if sprites.has(f)]
    return {'fps': source['fps'], 'frames': frames}


def provided(name):
    return Image.open(os.path.join(PROVIDED, name + '.webp')).convert('RGBA')


def fit(im, side, size):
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
    os.makedirs(assets, exist_ok=True)

    # name in the sheet -> (source frame, atlas px per HD px, tint or None, recolour)
    sources = {}
    ages = []
    for age in AGES:
        rename = age.get('rename')
        walk = clip(sprites, age['bundle'], age['walk'], rename)
        attack = clip(sprites, age['bundle'], age['attack'], rename)
        k = PACK[age['pack']]
        tint = TEAM_BLUE if age['pack'] == 'unit' else None
        for f in walk['frames'] + attack['frames']:
            sources[f] = (f, k, tint)
        ages.append({'key': age['key'], 'walk': walk, 'attack': attack})
    horde = {}
    for part in ('walk', 'attack', 'idle'):
        c = clip(sprites, HORDE['bundle'], HORDE[part])
        frames = []
        for f in c['frames']:
            sources['H_' + f] = (f, PACK['unit'], HORDE_RED)
            frames.append('H_' + f)
        horde[part] = {'fps': c['fps'], 'frames': frames}
    bomber = clip(sprites, BOMBER['bundle'], BOMBER['clip'])
    for f in bomber['frames']:
        sources[f] = (f, PACK['plane'], None)
    for name, _, _ in CAMP:
        sources[name] = (name, PACK['building'], TEAM_BLUE)
    sources[STRONGHOLD] = (STRONGHOLD, PACK['fortress'], 'red')
    sources[ENEMY_TOWER] = (ENEMY_TOWER, PACK['building'], HORDE_RED)
    sources[RUIN] = (RUIN, PACK['building'], None)
    for name in PADS:
        sources[name] = (name, PACK['building'], None)
    for name in WALL_SPRITES.values():
        sources[name] = (name, PACK['wall'], None)

    images, scale_of, source_of = {}, {}, {}
    for name, (source, k, tint) in sources.items():
        im = sprites.image(source, k)
        if tint == 'red':
            im = recolor_blue(tint_cloth(im, HORDE_RED))
        elif tint:
            im = tint_cloth(im, tint)
        images[name], scale_of[name], source_of[name] = im, k, source
    for name, height in UI.items():
        k = height / sprites.meta(name)['h']
        images[name], scale_of[name], source_of[name] = sprites.image(name, k), k, name

    flat = {}
    for name, (texture, size) in FX.items():
        im = apk_texture(raw, texture)
        im = im.crop(im.getbbox())
        k = size / max(im.size)
        flat[name] = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    flat['godray'] = warm(flat['godray'])
    flat['flame'] = warm(flat['flame'], (255, 150, 40))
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
    fit(provided('button_toggle_off_blue'), 'height', 96).save(os.path.join(assets, 'control.webp'), 'WEBP', quality=90, method=6)
    fit(provided('DN_Logo1024x1863'), 'height', 400).save(os.path.join(assets, 'logo.webp'), 'WEBP', quality=88, method=6)

    frames = {}
    for name, (x, y, w, h) in spots.items():
        if name in chrome or name in flat:
            frames[name] = [x, y, w, h, w / 2, h / 2, 1]
            continue
        m, k = sprites.meta(source_of[name]), scale_of[name]
        frames[name] = [x, y, w, h, round(m['originX'] * k, 1), round(m['originY'] * k, 1), round(k, 4)]
    frames['ftue_hand'][4:6] = fingertip(flat['ftue_hand'])
    camp = [{'sprite': s, 'x': x, 'y': y} for s, x, y in CAMP]

    lines = [
        '/**',
        " * Generated by art/build.py from DomiNations' own sprites (CDN bundles decoded by",
        ' * factory/py/bhg.py). Frames are [x, y, width, height, originX, originY, atlas px per HD px] in',
        " * sprites.webp; the origin is the point the game anchors the sprite on (a building's footprint",
        " * centre, a troop's feet). Positions are world px; north is up the screen, the road's middle x = 0.",
        ' */',
        '',
        'export type Frame = readonly [number, number, number, number, number, number, number];',
        'export type Clip = { fps: number; frames: readonly string[] };',
        'export type Placed = { sprite: string; x: number; y: number };',
        '',
        '/** World px per HD sprite px. */',
        f'export const WORLD_PER_HD = {WORLD_PER_HD};',
        '/** One grid tile in world px. */',
        f'export const TILE = {{ width: {round(TILE[0], 2)}, height: {round(TILE[1], 2)} }};',
        '/** ground.webp: one stretch of road, x from -x to x and `segment` tall, repeating up the screen; image px per world px. */',
        f'export const GROUND = {{ x: {GROUND_X}, segment: {SEGMENT}, res: {GROUND_RES} }};',
        "/** The road's half-width between the woods (it wavers a little either way). */",
        f"export const ROAD = {{ half: {ROAD['half']} }};",
        '',
        f'export const FRAMES: Record<string, Frame> = {json.dumps(frames, sort_keys=True)};',
        '',
        '/** The army in each age, Stone Age first: how it marches and how it fights. */',
        f"export const AGE_CLIPS: readonly {{ key: string; walk: Clip; attack: Clip }}[] = {json.dumps(ages)};",
        "/** The horde's soldiers, in its red. */",
        f'export const HORDE_CLIPS: Record<"walk" | "attack" | "idle", Clip> = {json.dumps(horde)};',
        f'export const BOMBER_CLIP: Clip = {json.dumps(bomber)};',
        '/** The Stone Age camp the army marches out of. */',
        f'export const CAMP: readonly Placed[] = {json.dumps(camp)};',
        f'export const STRONGHOLD = {json.dumps(STRONGHOLD)};',
        f'export const ENEMY_TOWER = {json.dumps(ENEMY_TOWER)};',
        f'export const RUIN = {json.dumps(RUIN)};',
        '/** The stone wall: a tile joined to its neighbour at c-1 draws `c`, at r-1 draws `r`; a lone tile its post. */',
        f'export const WALL_SPRITES = {json.dumps(WALL_SPRITES)} as const;',
        f'export const PADS = {json.dumps(PADS)} as const;',
        f'/** Stone chip frames in sprites.webp, `chip0` to `chip{CHIP[1] ** 2 - 1}`: one chip turning over. */',
        f'export const CHIP_FRAMES = {CHIP[1] ** 2};',
        "/** The victory medal's three star slots: centre and star width, medal px from its middle. */",
        f'export const MEDAL_SLOTS = {json.dumps([{"x": x - 107.5, "y": y - 93.5, "size": w} for x, y, w in ((37, 109, 78), (178, 109, 78), (107, 136, 110))])};',
        '',
    ]
    with open(os.path.join(GAME, 'game', 'ages-art.ts'), 'w') as f:
        f.write('\n'.join(lines))
    print(f'sprites.webp {sheet.width}x{sheet.height}, {len(spots)} sprites')
    for a in ages:
        print(a['key'], len(a['walk']['frames']), len(a['attack']['frames']))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
