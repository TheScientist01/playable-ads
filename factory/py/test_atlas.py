"""Checks slice_atlas on drawn atlases. Run: uv run ... python factory/py/test_atlas.py"""

from PIL import Image, ImageDraw

from atlas import slice_atlas


def atlas(boxes, size=(256, 256)):
    image = Image.new('RGBA', size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    for x, y, w, h in boxes:
        draw.rectangle((x, y, x + w - 1, y + h - 1), fill=(200, 40, 40, 255))
    return image


# Eight icons with clear gaps: each one comes out on its own.
spaced = [(10 + 60 * (i % 4), 10 + 60 * (i // 4), 40, 40) for i in range(8)]
assert sorted(slice_atlas(atlas(spaced))) == sorted(spaced), slice_atlas(atlas(spaced))

# Packed one pixel apart, the dilation joins them; the split takes them apart again (with 1px padding).
packed = [(10 + 41 * i, 10, 40, 40) for i in range(6)] + [(10 + 41 * i, 51, 40, 40) for i in range(6)]
found = slice_atlas(atlas(packed))
assert len(found) == 12, found

# One big picture with a transparent border is not an atlas.
assert slice_atlas(atlas([(4, 4, 248, 248)])) == []

# A fully opaque texture (a background) is not an atlas either.
assert slice_atlas(Image.new('RGBA', (256, 256), (9, 9, 9, 255))) == []

print('ok')
