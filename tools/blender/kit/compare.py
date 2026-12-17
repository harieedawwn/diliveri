"""Build side-by-side comparison sheets (concept art vs our Blender renders)."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
REF = os.path.join(ROOT, "docs", "ref", "art")
PREV = os.path.join(ROOT, "docs", "preview")


def side_by_side(pairs, out_path, row_h=640):
    """Stack rows of (left_img_path, right_img_path) into one contact sheet."""
    rows = []
    max_w = 0
    for lp, rp in pairs:
        li = Image.open(lp).convert("RGB")
        ri = Image.open(rp).convert("RGB")
        lw = int(li.width * (row_h / li.height))
        rw = int(ri.width * (row_h / ri.height))
        li = li.resize((lw, row_h), Image.Resampling.LANCZOS)
        ri = ri.resize((rw, row_h), Image.Resampling.LANCZOS)
        gap = 12
        row = Image.new("RGB", (lw + rw + gap, row_h), (40, 40, 40))
        row.paste(li, (0, 0))
        row.paste(ri, (lw + gap, 0))
        rows.append(row)
        max_w = max(max_w, row.width)

    pad = 12
    total_h = sum(r.height for r in rows) + pad * (len(rows) - 1)
    sheet = Image.new("RGB", (max_w, total_h), (32, 32, 32))
    y = 0
    for r in rows:
        sheet.paste(r, ((max_w - r.width) // 2, y))
        y += r.height + pad
    sheet.save(out_path, optimize=True)
    print(f"[compare] wrote {out_path} ({sheet.width}x{sheet.height})")


if __name__ == "__main__":
    side_by_side([
        (os.path.join(REF, "kit-modular-kit-overview-sheet.jpg"), os.path.join(PREV, "stage1-shophouses.png")),
        (os.path.join(REF, "kit-zoom-1b-power-pole-and-sidewalk-scooter.jpg"), os.path.join(PREV, "stage1-road-pole.png")),
        (os.path.join(REF, "kit-zoom-1c-ingame-street-view-9x16.jpg"), os.path.join(PREV, "kit-street-test.png")),
    ], os.path.join(PREV, "stage1-compare.png"), row_h=560)
