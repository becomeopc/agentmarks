#!/usr/bin/env python3
"""
Generate crisp, supersampled PNG extension icons for AgentMarks
matching the "Tactile Library & Ink" visual identity:
- Warm Alabaster Paper tile (#F7F5F0) with Deep Charcoal frame (#171614)
- Bookmark Vermilion Ribbon (#D94E28) with crisp swallowtail notch and subtle ink spine
"""

from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT_DIR.mkdir(parents=True, exist_ok=True)

ALABASTER = (247, 245, 240, 255)
PAPER_SHADOW = (232, 227, 217, 255)
CHARCOAL = (23, 22, 20, 255)
VERMILION = (217, 78, 40, 255)
VERMILION_HIGHLIGHT = (232, 102, 66, 255)
VERMILION_SHADE = (182, 58, 26, 255)
HAIRLINE = (23, 22, 20, 36)


def render_icon(target_size: int) -> Image.Image:
    scale = 8
    s = target_size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = int(s * 0.06)
    radius = int(s * 0.22)

    # Outer charcoal book-cover backing
    draw.rounded_rectangle(
        [pad, pad, s - pad, s - pad],
        radius=radius,
        fill=CHARCOAL,
    )

    # Warm alabaster page inset
    inset = max(scale, int(s * 0.115))
    inner_radius = max(scale, int(s * 0.155))
    draw.rounded_rectangle(
        [inset, inset, s - inset, s - inset],
        radius=inner_radius,
        fill=ALABASTER,
    )

    # Subtle ruled paper lines on left side for library card tactility (32px+)
    if target_size >= 32:
        line_x0 = int(s * 0.21)
        line_x1 = int(s * 0.42)
        line_h = max(scale // 2, int(s * 0.032))
        for y_frac in (0.36, 0.50, 0.64):
            ly = int(s * y_frac)
            draw.rounded_rectangle(
                [line_x0, ly, line_x1, ly + line_h],
                radius=line_h // 2,
                fill=PAPER_SHADOW,
            )

    # Vermilion bookmark ribbon draped from top edge right-of-center
    if target_size == 16:
        # Simplified bold silhouette for crisp 16x16 toolbar legibility
        rx0 = int(s * 0.28)
        rx1 = int(s * 0.72)
        ry0 = int(s * 0.10)
        ry1 = int(s * 0.84)
        notch_y = int(s * 0.65)
    else:
        rx0 = int(s * 0.47)
        rx1 = int(s * 0.80)
        ry0 = int(s * 0.095)
        ry1 = int(s * 0.855)
        notch_y = int(s * 0.68)

    rx_mid = (rx0 + rx1) // 2

    # Soft cast shadow behind ribbon
    sh = max(scale // 2, int(s * 0.022))
    draw.polygon(
        [
            (rx0 + sh, ry0 + sh),
            (rx1 + sh, ry0 + sh),
            (rx1 + sh, ry1 + sh),
            (rx_mid + sh, notch_y + sh),
            (rx0 + sh, ry1 + sh),
        ],
        fill=(23, 22, 20, 42),
    )

    # Main vermilion ribbon polygon
    draw.polygon(
        [
            (rx0, ry0),
            (rx1, ry0),
            (rx1, ry1),
            (rx_mid, notch_y),
            (rx0, ry1),
        ],
        fill=VERMILION,
    )

    # Subtle ribbon fold sheen on left edge
    fold_w = max(scale // 2, int((rx1 - rx0) * 0.16))
    draw.polygon(
        [
            (rx0, ry0),
            (rx0 + fold_w, ry0),
            (rx0 + fold_w, ry1 - int((ry1 - notch_y) * 0.3)),
            (rx0, ry1),
        ],
        fill=VERMILION_HIGHLIGHT,
    )

    # Subtle deep crease on top fold where ribbon meets top edge
    top_band = max(scale // 2, int(s * 0.045))
    draw.rectangle([rx0, ry0, rx1, ry0 + top_band], fill=VERMILION_SHADE)

    # Crisp outer border hairline
    draw.rounded_rectangle(
        [pad, pad, s - pad, s - pad],
        radius=radius,
        outline=HAIRLINE,
        width=max(scale // 2, int(s * 0.015)),
    )

    return img.resize((target_size, target_size), Image.Resampling.LANCZOS)


def main() -> None:
    for size in (16, 32, 48, 128):
        icon = render_icon(size)
        out_path = OUT_DIR / f"icon{size}.png"
        icon.save(out_path, format="PNG", optimize=True)
        print(f"Generated {out_path} ({icon.width}x{icon.height})")


if __name__ == "__main__":
    main()
