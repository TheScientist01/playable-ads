"""Packs images into numbered contact sheets so a model can look at many at once.

Usage: sheets.py SPEC.json
SPEC: {"out": "dir/prefix", "cols": 8, "rows": 6, "cell": 160, "items": [{"file": "...", "caption": "..."}]}
Prints a JSON list of the sheet files written. Cell numbers start at 1 on every sheet.
"""

import json
import sys

from PIL import Image, ImageDraw, ImageFont

CAPTION = 28


def checker(size):
    tile = Image.new('RGB', (size, size), (200, 200, 200))
    draw = ImageDraw.Draw(tile)
    step = 12
    for y in range(0, size, step):
        for x in range(0, size, step):
            if (x // step + y // step) % 2:
                draw.rectangle([x, y, x + step - 1, y + step - 1], fill=(235, 235, 235))
    return tile


def main():
    spec = json.load(open(sys.argv[1]))
    cols, rows, cell = spec['cols'], spec['rows'], spec['cell']
    items = spec['items']
    font = ImageFont.load_default(size=14)
    background = checker(cell)
    per_sheet = cols * rows
    written = []
    for start in range(0, len(items), per_sheet):
        chunk = items[start:start + per_sheet]
        sheet = Image.new('RGB', (cols * cell, rows * (cell + CAPTION)), (30, 30, 30))
        draw = ImageDraw.Draw(sheet)
        for i, item in enumerate(chunk):
            x, y = (i % cols) * cell, (i // cols) * (cell + CAPTION)
            sheet.paste(background, (x, y))
            try:
                image = Image.open(item['file']).convert('RGBA')
                image.thumbnail((cell - 4, cell - 4))
                sheet.paste(image, (x + (cell - image.width) // 2, y + (cell - image.height) // 2), image)
            except Exception:  # noqa: BLE001 - an unreadable file just leaves an empty cell
                draw.line([x, y, x + cell, y + cell], fill=(200, 0, 0), width=2)
            caption = f"{i + 1}. {item.get('caption', '')}"[:28]
            draw.text((x + 4, y + cell + 6), caption, fill=(255, 255, 255), font=font)
        file = f"{spec['out']}-{len(written) + 1:03d}.jpg"
        sheet.save(file, quality=85)
        written.append(file)
    print(json.dumps(written))


if __name__ == '__main__':
    main()
