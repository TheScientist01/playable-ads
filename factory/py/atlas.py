"""Cuts a packed atlas into its pieces along the transparent gaps between them.

Works on any RGBA image, whatever engine packed it: a piece is a connected blob of visible pixels.
"""

import numpy as np
from scipy import ndimage

MIN_PIECES = 6
MAX_PIECES = 400


def split_cluster(alpha, left, top, min_side, pad=1):
    """Pieces packed a pixel apart merge into one blob under the dilation. Without it they come apart;
    the split is kept only when the pieces hold nearly every visible pixel, so a sprite is not crumbled."""
    visible = alpha > 8
    labels, count = ndimage.label(visible, structure=np.ones((3, 3)))
    if count < 2:
        return []
    parts, covered = [], 0
    for index, found in enumerate(ndimage.find_objects(labels), start=1):
        if found is None:
            continue
        rows, cols = found
        w, h = cols.stop - cols.start, rows.stop - rows.start
        if min(w, h) >= min_side:
            covered += int((labels[found] == index).sum())
            x0, y0 = max(0, cols.start - pad), max(0, rows.start - pad)
            x1, y1 = min(alpha.shape[1], cols.stop + pad), min(alpha.shape[0], rows.stop + pad)
            parts.append((left + x0, top + y0, x1 - x0, y1 - y0))
    return parts if len(parts) >= 2 and covered >= 0.85 * visible.sum() else []


def slice_atlas(image, min_side=16):
    """Returns [(x, y, w, h)] for the pieces of an atlas, or [] when the image is not one."""
    if image.width < 128 or image.height < 128 or image.mode not in ('RGBA', 'LA', 'P'):
        return []
    channel = np.asarray(image.convert('RGBA'))[..., 3]
    alpha = channel > 8
    visible = alpha.mean()
    if visible > 0.92 or visible < 0.01:
        return []
    # A one pixel dilation joins a piece to its own soft edge so it is not split into crumbs.
    labels, _ = ndimage.label(ndimage.binary_dilation(alpha), structure=np.ones((3, 3)))
    boxes = []
    for index, found in enumerate(ndimage.find_objects(labels), start=1):
        if found is None:
            continue
        # The box of the piece's own pixels, not of its dilated blob.
        ys, xs = np.nonzero((labels[found] == index) & alpha[found])
        if not len(xs):
            continue
        x, y = found[1].start + int(xs.min()), found[0].start + int(ys.min())
        w, h = int(xs.max() - xs.min()) + 1, int(ys.max() - ys.min()) + 1
        if min(w, h) >= min_side:
            tight = (slice(y, y + h), slice(x, x + w))
            boxes.extend(split_cluster(channel[tight], x, y, min_side) or [(x, y, w, h)])
    largest = max((w * h for _, _, w, h in boxes), default=0)
    if len(boxes) < MIN_PIECES or largest > 0.6 * image.width * image.height:
        return []
    boxes.sort(key=lambda box: (box[1], box[0]))
    return boxes[:MAX_PIECES]
