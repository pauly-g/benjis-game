#!/usr/bin/env python3
"""make_transparent.py — turn the white background of a sprite sheet into alpha.

Usage:
    python3 scripts/make_transparent.py PTERRA.png pterra.png
    python3 scripts/make_transparent.py REX.png    rex.png

Reads the input sheet, sets all near-white pixels to fully transparent, and
softens the fringe so the cutouts don't look jagged. Writes to a NEW file
(case-sensitive name) so the original is never overwritten.
"""
import sys
from pathlib import Path
from PIL import Image
import numpy as np


def make_transparent(in_path: Path, out_path: Path, tol: int = 18) -> None:
    if in_path.resolve() == out_path.resolve():
        sys.exit(f"refusing to overwrite source: {in_path}")

    img = Image.open(in_path).convert("RGBA")
    arr = np.array(img)
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]

    # White-ish: all channels near 255 AND desaturated (close to grayscale)
    near_white = (r >= 255 - tol) & (g >= 255 - tol) & (b >= 255 - tol)
    max_c = np.maximum(np.maximum(r, g), b).astype(np.int16)
    min_c = np.minimum(np.minimum(r, g), b).astype(np.int16)
    desaturated = (max_c - min_c) < 20
    bg_mask = near_white & desaturated
    arr[bg_mask, 3] = 0

    # Soften the cutoff: fade alpha on fringe pixels near pure white
    brightness = (r.astype(np.int16) + g.astype(np.int16) + b.astype(np.int16)) // 3
    fringe = (~bg_mask) & (brightness > 235) & desaturated
    fade = np.clip(((255 - brightness) * 12).astype(np.int16), 0, 255).astype(np.uint8)
    arr[fringe, 3] = np.minimum(arr[fringe, 3], fade[fringe])

    Image.fromarray(arr).save(out_path)
    cleared = int(bg_mask.sum())
    pct = cleared / bg_mask.size * 100
    print(f"{out_path}: cleared {cleared} pixels ({pct:.1f}%)")


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: make_transparent.py <input.png> <output.png>")
    make_transparent(Path(sys.argv[1]), Path(sys.argv[2]))


if __name__ == "__main__":
    main()
