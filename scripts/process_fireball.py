#!/usr/bin/env python3
"""Slice fireball spritesheet and make the white background transparent.

Source:  fireball spritesheet.png  (2172 × 724, 6 frames in a row)
Output:  fireball.png               (1080 × 360, 6 frames in a row, transparent BG)
         assets/raw/fireball_frames/frame_N.png  (individual frames, for reference)
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "fireball spritesheet.png"
OUT_SHEET = ROOT / "fireball.png"
OUT_FRAMES = ROOT / "assets" / "raw" / "fireball_frames"
OUT_FRAMES.mkdir(parents=True, exist_ok=True)

FRAME_COUNT = 6
TARGET_FRAME_W = 180  # scaled-down output to keep file size sensible


def white_to_alpha(img: Image.Image) -> Image.Image:
    """Convert white pixels to transparent without darkening the rest.

    Standard "unmultiply white" trick: a pixel that's RGB(r,g,b) on white
    is rendered as src.rgb * a + 255 * (1-a). We solve for alpha and the
    original color, so vivid pixels stay vivid and the white halo fades.
    """
    img = img.convert("RGBA")
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            m = min(r, g, b)  # how much "white" is mixed in
            a = 255 - m
            if a == 0:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Unpremultiply white out of the color channels
                nr = round((r - m) * 255 / a)
                ng = round((g - m) * 255 / a)
                nb = round((b - m) * 255 / a)
                px[x, y] = (nr, ng, nb, a)
    return img


def trim_alpha(img: Image.Image, pad: int = 2) -> Image.Image:
    """Trim transparent borders so each frame is tight on the fireball."""
    bbox = img.getbbox()
    if not bbox:
        return img
    l, t, r, b = bbox
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(img.size[0], r + pad)
    b = min(img.size[1], b + pad)
    return img.crop((l, t, r, b))


def main() -> None:
    sheet = Image.open(SRC)
    sw, sh = sheet.size
    frame_w = sw // FRAME_COUNT
    print(f"Source: {sw}×{sh}  ({FRAME_COUNT} frames @ {frame_w}×{sh})")

    transparent = white_to_alpha(sheet)

    # Slice into individual frames, trim each, then re-pack onto a uniform grid
    frames = []
    max_w = 0
    max_h = 0
    for i in range(FRAME_COUNT):
        cell = transparent.crop((i * frame_w, 0, (i + 1) * frame_w, sh))
        cell = trim_alpha(cell)
        frames.append(cell)
        max_w = max(max_w, cell.size[0])
        max_h = max(max_h, cell.size[1])

    print(f"Trimmed frame box: {max_w}×{max_h}")

    # Pack: every frame centered (horizontally) and bottom-aligned (vertically)
    # in a uniform max_w × max_h cell, then scaled down so frames are ~180 wide.
    scale = TARGET_FRAME_W / max_w
    cell_w = TARGET_FRAME_W
    cell_h = round(max_h * scale)

    packed = Image.new("RGBA", (cell_w * FRAME_COUNT, cell_h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        fw = round(f.size[0] * scale)
        fh = round(f.size[1] * scale)
        f_scaled = f.resize((fw, fh), Image.LANCZOS)
        dx = i * cell_w + (cell_w - fw) // 2
        dy = cell_h - fh  # bottom-align so the fireball stays grounded
        packed.alpha_composite(f_scaled, (dx, dy))
        # Save the individual frame too (full-res, untrimmed scale)
        f.save(OUT_FRAMES / f"frame_{i}.png")

    packed.save(OUT_SHEET)
    print(f"✓ Wrote {OUT_SHEET}  ({packed.size[0]}×{packed.size[1]}, cell {cell_w}×{cell_h})")
    print(f"✓ Wrote {FRAME_COUNT} individual frames to {OUT_FRAMES}")


if __name__ == "__main__":
    main()
