"""Builds the Hold the Wall playable's art from DomiNations' own sprites.

Usage: build.py APK_RAW_DIR SPRITES_DIR [SPRITES_DIR...]
APK_RAW_DIR is a factory run's extract/raw (the APK's textures: the logo, smoke, flame and fire
smoke, tumbling stone chips and rubble, the god rays and sparkles of the victory screen, the HUD
chrome). Each SPRITES_DIR is `factory/py/bhg.py export` output; together they hold these bundles:
  Buildings/5m Buildings/5m_2 Buildings/military Buildings/military_walls Buildings/splats
  Buildings/debris Units/5m_soldier Units/5m_cavalry Units/5m_ranged
  UI/atlas_ftue_misc_1 UI/atlas_ftue_misc_2 UI/atlas_speedups UI/atlas_misc_2 UI/atlas_hud

The scene is one valley, north up the screen: a barbarian horde musters at its head, the valley
narrows to a pass between the woods, and a Medieval town lies in the clearing south of it. The
viewer walls the pass. Positions are world px; one HD sprite px is WORLD_PER_HD world px, and grid
(0, 0) is the middle of the pass. Writes:
  assets/ground.webp    the meadow, the pass and the woods round them, baked
  assets/sprites.webp   the town, its archer towers, the stone wall's pieces, the horde and the
                        archers, effects, HUD icons and chrome, the medal, its stars and ribbon
  assets/logo.webp      the DomiNations logo
  assets/control.webp   the blue square button under the mute and replay controls
  game/wall-art.ts      frames, animation clips and the layout the session plays on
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
GROUND = (-960, -960, 960, 860)
GROUND_RES = 0.85

# The pass: its half-width at each height (world px) north of the town, gently wavering.
PASS = {'half': 262, 'wobble': 18, 'bottom': 150}
# The town's clearing, an oval round the Town Center.
CLEARING = {'x': 0, 'y': 400, 'rx': 500, 'ry': 300}

# Atlas px per HD px, per kind of sprite: troops are drawn larger than buildings, so they keep every pixel.
PACK = {'building': 0.55, 'unit': 1.0, 'wall': 0.6}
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
# The marketing team's own DomiNations UI art, WebP in the repo's public/provided_assets. Where a piece
# fits, it wins over the copy cut from the APK:
#   FtueHand          the game's tutorial hand, for the drawing and tapping hints (fingertip on the origin)
#   ftue_arrow        the game's yellow tutorial arrow
#   alliancebanner    the red war banner behind THE HORDE IS COMING!
#   DN_Logo1024x1863  the clean logo (the APK's carries seasonal decorations)
#   button_toggle_off_blue  the blue square button under the mute and replay controls
PROVIDED = os.path.join(os.path.dirname(os.path.dirname(GAME)), 'public', 'provided_assets')
PROVIDED_PIECES = {'ftue_hand': ('FtueHand', 'height', 150), 'ftue_arrow': ('ftue_arrow', 'height', 111), 'war_banner': ('alliancebanner', 'width', 700)}

# The town in its clearing (world px): the palace, then the buildings round it, then homes and farms.
TOWN = [
    ('TownCenter_5m_2', 0, 420),
    ('Market_5m_1', -235, 330),
    ('Temple_5m_1', 235, 330),
    ('Bank_5m_1', -205, 520),
    ('Granary_5m_1', 215, 525),
    ('House_5m_1', -95, 250),
    ('House_5m_2', 95, 250),
    ('House_5m_2', -375, 420),
    ('House_5m_1', 380, 425),
    ('Farm_5m_1', -400, 560),
    ('Farm_5m_2', 405, 565),
    ('House_5m_1', 0, 610),
]
FOOTPRINT = {'TownCenter': 5.6, 'House': 2, 'Farm': 3}
# The two archer towers guarding the pass, behind the line the wall goes on.
TOWERS = [(-178, 112), (178, 112)]
TOWER = 'Tower_4'
# Where the crossbowman stands on Tower_4's deck, HD px from the tower's anchor.
TOWER_DECK = (-14, -104)
TEAM_BLUE = (46, 92, 196)
HORDE_RED = (178, 34, 26)
WALL_SPRITES = {'c': 'Wall_Left_5m_11', 'r': 'Wall_Right_5m_11', 'post': 'Wall_Post_5m_11'}
PADS = ['Splat2x2_3m', 'Splat3x3_3m', 'Splat6x6_3m']
GRASS = ['Tileset01_Grass01', 'Tileset01_Grass02']
WOOD_TREES = ['Tileset01_Background_Forest01', 'Tileset01_Background_Forest02', 'Tileset01_Background_Forest03', 'Tileset01_TreeLarge1', 'Tileset01_TreeMed1', 'Tileset01_TreeMed2']
EDGE_DECOR = ['Tileset01_TreeSm1', 'Tileset01_TreeSm2', 'Tileset01_RockSmall', 'Tileset01_TreeMed1', 'Tileset01_RockMed']
GRAVE = 'Gravestone_01'
SOLDIER = 'Units-5m_soldier'
CAVALRY = 'Units-5m_cavalry'
GUARD = 'Units-5m_ranged'
# The APK's effect textures, packed at these sizes (atlas px).
FX = {
    'puff': ('smoke', 96),
    'flame': ('flame', 96),
    'fireSmoke': ('smoke_fire', 112),
    'blast': ('explosion', 112),
    'rubble': ('stonerubble', 40),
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


def world(c, r):
    return (c - r) * TILE[0] / 2, (c + r) * TILE[1] / 2


def footprint(sprite):
    for prefix, fp in FOOTPRINT.items():
        if sprite.startswith(prefix):
            return fp
    return 2 if sprite.startswith('Tower') else 3


def meadow(x, y):
    """Open ground: the pass north of the town, or the town's clearing."""
    half = PASS['half'] + PASS['wobble'] * math.sin(y / 95) + PASS['wobble'] * 0.6 * math.cos(y / 41)
    if y < PASS['bottom'] and abs(x) < half:
        return True
    dx, dy = (x - CLEARING['x']) / CLEARING['rx'], (y - CLEARING['y']) / CLEARING['ry']
    return dx * dx + dy * dy < 1 + 0.06 * math.sin(x / 50)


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
    """Grass everywhere; the woods close in on both sides of the pass and round the town's clearing."""
    rng = random.Random(11)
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
            if not meadow(x, y):
                # Just past the meadow's edge the trees thin out a little, so the woods have a ragged edge.
                edge = meadow(x + math.copysign(40, x), y) or meadow(x, y - 30)
                if rng.random() < (0.45 if edge else 0.68):
                    trees.append((y, rng.choice(WOOD_TREES), x, rng.random() < 0.5))
            elif not meadow(x + math.copysign(70, x), y) and rng.random() < 0.05 and not (-90 < y < 140):
                trees.append((y, rng.choice(EDGE_DECOR), x, rng.random() < 0.5))
    for y, name, x, flip in sorted(trees):
        sprites.paste(ground, name, (x - x0) * k, (y - y0) * k, WORLD_PER_HD * k, flip)
    return ground.convert('RGB')


def placed(sprite, x, y, flip=False):
    return {'sprite': sprite, 'x': x, 'y': y, 'footprint': footprint(sprite), **({'flip': True} if flip else {})}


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
    clips = {
        'soldier': clips_of(sprites, SOLDIER, ('walk', 'attack', 'idle')),
        'cavalry': clips_of(sprites, CAVALRY, ('walk', 'attack', 'idle')),
        'guard': clips_of(sprites, GUARD, ('attack', 'idle')),
    }
    scale_of, tint_of = {}, {}
    for kind, group in clips.items():
        for clip in group.values():
            for f in clip['frames']:
                scale_of[f] = PACK['unit']
                tint_of[f] = TEAM_BLUE if kind == 'guard' else HORDE_RED
    buildings = {t[0] for t in TOWN} | {TOWER, GRAVE} | set(PADS)
    scale_of.update({n: PACK['building'] for n in buildings})
    scale_of.update({n: PACK['wall'] for n in WALL_SPRITES.values()})
    images = {n: sprites.image(n, k) for n, k in scale_of.items()}
    images[TOWER] = tint_cloth(images[TOWER])
    for name, color in tint_of.items():
        images[name] = tint_cloth(images[name], color)
    for name, height in UI.items():
        k = height / sprites.meta(name)['h']
        scale_of[name] = k
        images[name] = sprites.image(name, k)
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
        m, k = sprites.meta(name), scale_of[name]
        frames[name] = [x, y, w, h, round(m['originX'] * k, 1), round(m['originY'] * k, 1), round(k, 4)]
    frames['ftue_hand'][4:6] = fingertip(flat['ftue_hand'])
    town = [placed(*b) for b in TOWN]
    towers = [{'x': x, 'y': y} for x, y in TOWERS]

    lines = [
        '/**',
        " * Generated by art/build.py from DomiNations' own sprites (CDN bundles decoded by",
        ' * factory/py/bhg.py). Frames are [x, y, width, height, originX, originY, atlas px per HD px] in',
        " * sprites.webp; the origin is the point the game anchors the sprite on (a building's footprint",
        " * centre, a troop's feet). Positions are world px, grid (0, 0) being the middle of the pass.",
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
        "/** The pass's half-width north of the town (it wavers a little either way), and where it opens into the clearing. */",
        f"export const PASS = {{ half: {PASS['half']}, bottom: {PASS['bottom']} }};",
        '',
        f'export const FRAMES: Record<string, Frame> = {json.dumps(frames, sort_keys=True)};',
        '',
        f"export const CLIPS: Record<'soldier' | 'cavalry' | 'guard', Record<string, Clip>> = {json.dumps(clips)};",
        "/** Where the crossbowman stands on the archer tower's deck: HD px from the tower's anchor. */",
        f'export const TOWER_DECK = {{ x: {TOWER_DECK[0]}, y: {TOWER_DECK[1]} }};',
        f'export const TOWER_SPRITE = {json.dumps(TOWER)};',
        '/** The archer towers guarding the pass. */',
        f'export const TOWERS: readonly {{ x: number; y: number }}[] = {json.dumps(towers)};',
        '/** The town in its clearing, the Town Center first. */',
        f'export const TOWN: readonly Building[] = {json.dumps(town)};',
        '/** The stone wall: a tile joined to its neighbour at c-1 draws `c`, at r-1 draws `r`; a lone tile its post. */',
        f'export const WALL_SPRITES = {json.dumps(WALL_SPRITES)} as const;',
        f'export const PADS = {json.dumps(PADS)} as const;',
        f'export const GRAVE = {json.dumps(GRAVE)};',
        f'/** Stone chip frames in sprites.webp, `chip0` to `chip{CHIP[1] ** 2 - 1}`: one chip turning over. */',
        f'export const CHIP_FRAMES = {CHIP[1] ** 2};',
        "/** The victory medal's three star slots: centre and star width, medal px from its middle. */",
        f'export const MEDAL_SLOTS = {json.dumps([{"x": x - 107.5, "y": y - 93.5, "size": w} for x, y, w in ((37, 109, 78), (178, 109, 78), (107, 136, 110))])};',
        '',
    ]
    with open(os.path.join(GAME, 'game', 'wall-art.ts'), 'w') as f:
        f.write('\n'.join(lines))
    print(f'sprites.webp {sheet.width}x{sheet.height}, {len(spots)} sprites')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
