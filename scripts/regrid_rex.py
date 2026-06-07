#!/usr/bin/env python3
"""regrid_rex.py — turn the irregular rex3.png into a clean uniform 7×7 rex.png.

The original rex sprite sheet (rex3.png) has irregular cell widths (165-235 px)
and the rex body sits at different X-positions within each cell. That breaks
naive uniform-grid sprite math (cells bleed into each other, the rex appears
to wobble within its bounding box).

This script does a ONE-TIME preprocessing pass:
  1. Read rex3.png with HARDCODED cell boundaries (detected empirically).
  2. For each of the 49 cells, find the tight bbox of the rex body
     (filtering out the gray grid border lines).
  3. Paste each rex centered & bottom-aligned into a uniform 180×180 cell.
  4. Apply white→transparent conversion.
  5. Write atomically to rex.png (NEVER touches rex3.png).

Usage:
    python3 scripts/regrid_rex.py
"""
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw
import numpy as np

# Project root = parent of this script's directory
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "rex3.png"
DST = ROOT / "rex.png"
GRID_CHECK = Path("/tmp/rex3_grid_check.png")
VERIFY_STRIP = Path("/tmp/rex_regrid_verify.png")

# Empirically detected cell borders. Validated by visual inspection of the
# grid-check image. Values include MISSING internal borders interpolated where
# the sheet's actual borders are broken by sprite content overflowing into them.
#
#   - The vertical border at x=1135 is partial (rex sprite extends across it).
#     Confirmed via pixel-density scan: there are TWO distinct sprite blobs in
#     the x=1017-1253 region, with a gap at x=1122-1147. → grid is 8 cols.
#   - The horizontal border at y=179 is broken because row 0 standing rexes
#     extend down past it.
VERT_BORDERS = [0, 169, 346, 514, 684, 849, 1017, 1135, 1253]  # 8 cols
HORZ_BORDERS = [0, 179, 358, 537, 716, 895, 1074, 1253]        # 7 rows

OUT_CELL = 180  # uniform output cell size
COLS = len(VERT_BORDERS) - 1
ROWS = len(HORZ_BORDERS) - 1
OUT_W, OUT_H = OUT_CELL * COLS, OUT_CELL * ROWS  # 1260 × 1260


def make_transparent(rgba: np.ndarray, tol: int = 18) -> np.ndarray:
    """In-place: zero alpha on near-white desaturated pixels, fade fringe."""
    r, g, b, a = rgba[..., 0], rgba[..., 1], rgba[..., 2], rgba[..., 3]
    near_white = (r >= 255 - tol) & (g >= 255 - tol) & (b >= 255 - tol)
    max_c = np.maximum(np.maximum(r, g), b).astype(np.int16)
    min_c = np.minimum(np.minimum(r, g), b).astype(np.int16)
    desaturated = (max_c - min_c) < 20
    bg_mask = near_white & desaturated
    rgba[bg_mask, 3] = 0
    brightness = (r.astype(np.int16) + g.astype(np.int16) + b.astype(np.int16)) // 3
    fringe = (~bg_mask) & (brightness > 235) & desaturated
    fade = np.clip(((255 - brightness) * 12).astype(np.int16), 0, 255).astype(np.uint8)
    rgba[fringe, 3] = np.minimum(rgba[fringe, 3], fade[fringe])
    return rgba


def write_grid_check_image(src: Image.Image) -> None:
    """Save src with proposed cell boundaries drawn as red lines."""
    check = src.convert("RGB").copy()
    draw = ImageDraw.Draw(check)
    for x in VERT_BORDERS:
        draw.line([(x, 0), (x, check.height - 1)], fill=(255, 0, 0), width=2)
    for y in HORZ_BORDERS:
        draw.line([(0, y), (check.width - 1, y)], fill=(255, 0, 0), width=2)
    check.save(GRID_CHECK)
    print(f"  wrote {GRID_CHECK} (validate visually: each cell should contain exactly one rex)")


def find_rex_blob(cell_arr):
    """Return (mask, l, t, r, b) of the main connected rex blob, or None.

    The source has bleed fragments (tail pieces from a neighbor's pose). We
    seed a flood fill at the densest pixel of "real rex" content and grow
    only across CONNECTED neighbors. Isolated fragments — even ones that
    share columns or rows with the main body — are excluded.
    """
    r, g, b, a = cell_arr[..., 0], cell_arr[..., 1], cell_arr[..., 2], cell_arr[..., 3]
    max_c = np.maximum(np.maximum(r, g), b).astype(np.int16)
    min_c = np.minimum(np.minimum(r, g), b).astype(np.int16)
    saturation = max_c - min_c
    brightness = (r.astype(np.int16) + g + b) // 3
    # Real rex pixels: opaque AND (colored OR dark outline). Excludes the
    # gray cell-border lines (RGB ~200,200,200 / desaturated bright).
    real = (a > 200) & ((saturation > 18) | (brightness < 230))
    if not real.any():
        return None

    # Dilate `real` with 1-step neighbors to bridge small internal anti-alias
    # gaps (so the rex's outline doesn't fragment into many blobs).
    bridge = real.copy()
    bridge[1:, :] |= real[:-1, :]
    bridge[:-1, :] |= real[1:, :]
    bridge[:, 1:] |= real[:, :-1]
    bridge[:, :-1] |= real[:, 1:]

    # Seed the flood fill at the densest 5×5 patch in `real` (likely the
    # center of the rex's torso).
    H, W = real.shape
    # Density by summing real within a coarse grid
    grid = real.reshape(H, W).astype(np.int8)
    # Find seed = single brightest density point by summing 11x11 patches
    radius = 5
    best_sum = -1
    seed = None
    for y in range(radius, H - radius, 4):
        for x in range(radius, W - radius, 4):
            patch_sum = grid[y - radius:y + radius + 1, x - radius:x + radius + 1].sum()
            if patch_sum > best_sum:
                best_sum = patch_sum
                seed = (y, x)
    if seed is None:
        return None

    # Iterative flood fill: grow the mask by including any `bridge` neighbor
    mask = np.zeros_like(bridge)
    mask[seed[0], seed[1]] = True
    while True:
        new_mask = mask.copy()
        new_mask[1:, :] |= mask[:-1, :]
        new_mask[:-1, :] |= mask[1:, :]
        new_mask[:, 1:] |= mask[:, :-1]
        new_mask[:, :-1] |= mask[:, 1:]
        new_mask &= bridge
        if np.array_equal(new_mask, mask):
            break
        mask = new_mask

    # Intersect with the ORIGINAL real mask (so we don't grab dilated alpha)
    mask &= real
    if not mask.any():
        return None

    cols_with = np.where(mask.any(axis=0))[0]
    rows_with = np.where(mask.any(axis=1))[0]
    return mask, int(cols_with.min()), int(rows_with.min()), int(cols_with.max()), int(rows_with.max())


def regrid(src: Image.Image) -> Image.Image:
    """Build the uniform output sheet."""
    # Apply transparency to the whole source first, so cropped pieces already
    # have alpha set correctly when we paste them.
    src_rgba = np.array(src.convert("RGBA"))
    src_rgba = make_transparent(src_rgba)
    src_t = Image.fromarray(src_rgba, "RGBA")

    out = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
    cells_filled = 0

    for row in range(ROWS):
        y0, y1 = HORZ_BORDERS[row] + 1, HORZ_BORDERS[row + 1] - 1
        for col in range(COLS):
            x0, x1 = VERT_BORDERS[col] + 1, VERT_BORDERS[col + 1] - 1
            cell_region = src_rgba[y0:y1 + 1, x0:x1 + 1]
            result = find_rex_blob(cell_region)
            if result is None:
                continue
            mask, bl, bt, br, bb = result

            # Build a sprite where EVERYTHING outside the connected blob mask
            # is transparent — this erases bleed fragments that share the bbox.
            cell_h, cell_w = cell_region.shape[:2]
            masked = cell_region.copy()
            masked[~mask, 3] = 0
            sprite_full = Image.fromarray(masked, "RGBA")
            sprite = sprite_full.crop((bl, bt, br + 1, bb + 1))

            # Constrain to fit inside the output cell (some source cells are
            # wider than 180px; scale down preserving aspect if needed)
            sw, sh = sprite.size
            scale = min(OUT_CELL / sw, OUT_CELL / sh, 1.0)
            if scale < 1.0:
                new_w, new_h = int(sw * scale), int(sh * scale)
                sprite = sprite.resize((new_w, new_h), Image.LANCZOS)
                sw, sh = new_w, new_h

            # Output cell rect
            cx0 = col * OUT_CELL
            cy0 = row * OUT_CELL
            # Horizontally center; vertically bottom-align (feet at floor)
            px = cx0 + (OUT_CELL - sw) // 2
            py = cy0 + (OUT_CELL - sh) - 4  # small floor padding
            out.paste(sprite, (px, py), sprite)
            cells_filled += 1

    print(f"  regridded {cells_filled} / {COLS * ROWS} cells")
    return out


def write_verify_strip(out_sheet: Image.Image) -> None:
    """Crop the angry-stomp walk cycle frames (row 6) using the new uniform
    180px math — confirms what the game will see at runtime."""
    walk_frames = list(range(48, 54))  # row 6 cols 0-5 (6 clean frames) — angry stomp with dust
    # Cells 6 and 7 of row 6 are inconsistent (the artist drew one wide rex
    # there instead of two, so my 8-col split produces a fragmented frame and
    # a shifted frame). Skipping them keeps the cycle smooth.
    strip = Image.new("RGB", (OUT_CELL * len(walk_frames), OUT_CELL), (255, 0, 255))
    for i, frame_num in enumerate(walk_frames):
        col = frame_num % COLS
        row = frame_num // COLS
        sx = col * OUT_CELL
        sy = row * OUT_CELL
        cell = out_sheet.crop((sx, sy, sx + OUT_CELL, sy + OUT_CELL))
        bg = Image.new("RGB", cell.size, (255, 0, 255))
        bg.paste(cell, mask=cell.split()[3])
        strip.paste(bg, (i * OUT_CELL, 0))
    strip.thumbnail((1100, 200))
    strip.save(VERIFY_STRIP)
    print(f"  wrote {VERIFY_STRIP} (walk cycle preview)")


def main() -> None:
    if not SRC.exists():
        sys.exit(f"ERROR: {SRC} not found. Add the master rex sheet (rex3.png) first.")
    print(f"Reading {SRC}...")
    src = Image.open(SRC)
    if src.size != (1254, 1254):
        print(f"WARNING: expected 1254×1254, got {src.size}. Borders may be off.")

    print("Step 0: writing grid-check image...")
    write_grid_check_image(src)

    print("Step 1: regridding cells into uniform 180×180 layout...")
    out = regrid(src)

    print(f"Step 2: writing atomically to {DST}...")
    tmp = DST.with_suffix(".tmp.png")
    out.save(tmp, format="PNG")
    os.replace(tmp, DST)
    print(f"  wrote {DST} ({OUT_W}×{OUT_H})")

    print("Step 3: writing verification strip...")
    write_verify_strip(out)

    print("\nDone. Visually inspect:")
    print(f"  {GRID_CHECK}   — cell boundaries on the source")
    print(f"  {VERIFY_STRIP}  — walk cycle as the game will see it")


if __name__ == "__main__":
    main()
