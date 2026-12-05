"""
Generates a high-contrast, MindAR-friendly stylized Western/RDR2 placeholder poster
at assets/poster.jpg (1000x1500, 2:3 vertical aspect ratio) visually divided into
the three vertical tiers (Saloon Bar, Frontier Revolver, Wolf & Buck).

Replace assets/poster.jpg with your own RDR2 poster image at any time —
the WebAR app automatically reads its naturalWidth / naturalHeight on load.
"""

from pathlib import Path
import math
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WIDTH = 1000
HEIGHT = 1500
OUT_PATH = Path(__file__).resolve().parent.parent / "assets" / "poster.jpg"


def load_font(size: int, bold: bool = False):
    candidates = (
        [
            "C:/Windows/Fonts/georgiab.ttf",
            "C:/Windows/Fonts/timesbd.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/georgia.ttf",
            "C:/Windows/Fonts/times.ttf",
            "C:/Windows/Fonts/arial.ttf",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def draw_gradient_bg(img: Image.Image):
    px = img.load()
    for y in range(HEIGHT):
        t = y / HEIGHT
        if t < 0.34:
            # Top tier: deep saloon crimson to warm lantern amber
            u = t / 0.34
            r = int(120 + 65 * u)
            g = int(20 + 38 * u)
            b = int(18 + 14 * u)
        elif t < 0.67:
            # Middle tier: iconic outlaw scarlet crimson with golden sunset horizon
            u = (t - 0.34) / 0.33
            r = int(185 + 32 * math.sin(u * math.pi))
            g = int(42 + 48 * math.sin(u * math.pi))
            b = int(24 + 16 * (1 - u))
        else:
            # Bottom tier: twilight slate & golden dusk split
            u = (t - 0.67) / 0.33
            r = int(135 * (1 - u) + 32 * u)
            g = int(45 * (1 - u) + 26 * u)
            b = int(30 * (1 - u) + 36 * u)
        for x in range(WIDTH):
            # Subtle radial vignette + paper grain
            dx = (x - WIDTH * 0.5) / (WIDTH * 0.55)
            dy = (y - HEIGHT * 0.5) / (HEIGHT * 0.55)
            vig = max(0.45, 1.0 - 0.42 * (dx * dx + dy * dy))
            px[x, y] = (int(r * vig), int(g * vig), int(b * vig))


def add_texture_noise(img: Image.Image):
    """Add crisp halftone/parchment texture features so MindAR has rich keypoints."""
    rng = random.Random(42)
    draw = ImageDraw.Draw(img, "RGBA")
    for _ in range(1800):
        x = rng.randint(18, WIDTH - 18)
        y = rng.randint(18, HEIGHT - 18)
        sz = rng.randint(1, 3)
        alpha = rng.randint(18, 55)
        col = (245, 224, 185, alpha) if rng.random() > 0.5 else (18, 10, 8, alpha)
        draw.rectangle([x, y, x + sz, y + sz], fill=col)


def draw_star(draw: ImageDraw.Draw, cx: int, cy: int, r_out: int, r_in: int, fill, outline=None):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    draw.polygon(pts, fill=fill, outline=outline)


def draw_poster():
    img = Image.new("RGB", (WIDTH, HEIGHT), (120, 20, 18))
    draw_gradient_bg(img)
    add_texture_noise(img)
    draw = ImageDraw.Draw(img, "RGBA")

    # Ornate outer vintage border
    gold = (224, 184, 114, 230)
    cream = (245, 232, 204, 240)
    dark = (22, 12, 10, 235)
    crimson = (165, 26, 22, 240)

    draw.rectangle([22, 22, WIDTH - 22, HEIGHT - 22], outline=gold, width=6)
    draw.rectangle([36, 36, WIDTH - 36, HEIGHT - 36], outline=dark, width=3)
    draw.rectangle([42, 42, WIDTH - 42, HEIGHT - 42], outline=(224, 184, 114, 130), width=2)

    # Corner stars (great MindAR tracking anchors!)
    for cx, cy in [(68, 68), (WIDTH - 68, 68), (68, HEIGHT - 68), (WIDTH - 68, HEIGHT - 68)]:
        draw_star(draw, cx, cy, 20, 8, gold, dark)

    # Tier divider lines at exact 1/3 (y=500) and 2/3 (y=1000)
    for div_y in (500, 1000):
        draw.line([(46, div_y), (WIDTH - 46, div_y)], fill=gold, width=4)
        draw.line([(46, div_y + 5), (WIDTH - 46, div_y + 5)], fill=dark, width=2)
        draw_star(draw, WIDTH // 2, div_y, 16, 7, gold, dark)
        draw_star(draw, 140, div_y, 10, 4, gold, dark)
        draw_star(draw, WIDTH - 140, div_y, 10, 4, gold, dark)

    title_font = load_font(56, bold=True)
    sub_font = load_font(26, bold=True)
    small_font = load_font(20, bold=False)

    # =========================================================
    # TIER 1 (TOP 1/3: y = 0..500) — SALOON BAR & BOTTLES
    # =========================================================
    draw.text((WIDTH // 2, 92), "RED DEAD REDEMPTION II", fill=cream, font=title_font, anchor="mm")
    draw.text((WIDTH // 2, 144), "TIER I  •  VALENTINE SALOON BAR", fill=gold, font=sub_font, anchor="mm")

    # Arched saloon mirror frame
    draw.pieslice([190, 175, 810, 480], 180, 360, fill=(58, 22, 16, 170), outline=gold, width=4)
    draw.rectangle([190, 325, 810, 420], fill=(45, 18, 12, 190), outline=gold, width=3)

    # Stylized bottle silhouettes on the shelf
    bottle_specs = [
        (270, 120, 42, (95, 52, 22, 235)),
        (365, 138, 46, (44, 78, 42, 235)),
        (500, 168, 56, (215, 142, 34, 245)),  # Hero center whiskey bottle
        (635, 132, 44, (108, 42, 28, 235)),
        (730, 118, 40, (68, 48, 36, 235)),
    ]
    shelf_y = 412
    for bx, bh, bw, bcol in bottle_specs:
        # Body
        draw.rounded_rectangle([bx - bw // 2, shelf_y - bh + 44, bx + bw // 2, shelf_y], radius=8, fill=bcol, outline=dark, width=3)
        # Neck
        nw = bw // 3
        draw.rectangle([bx - nw // 2, shelf_y - bh, bx + nw // 2, shelf_y - bh + 48], fill=bcol, outline=dark, width=3)
        # Label
        draw.rectangle([bx - bw // 2 + 6, shelf_y - bh // 2, bx + bw // 2 - 6, shelf_y - 22], fill=cream, outline=dark, width=2)
    # Wooden shelf plank
    draw.rectangle([140, shelf_y, 860, shelf_y + 24], fill=(78, 42, 22, 250), outline=dark, width=3)
    draw.rectangle([165, shelf_y + 24, 200, shelf_y + 52], fill=dark)
    draw.rectangle([800, shelf_y + 24, 835, shelf_y + 52], fill=dark)

    # =========================================================
    # TIER 2 (MIDDLE 1/3: y = 500..1000) — OUTLAW REVOLVER
    # =========================================================
    # Iconic sunburst rays behind revolver
    cx, cy = WIDTH // 2, 755
    for i in range(24):
        a1 = (i * 15) * math.pi / 180
        a2 = (i * 15 + 7.5) * math.pi / 180
        r = 215
        draw.polygon(
            [(cx, cy), (cx + r * math.cos(a1), cy + r * math.sin(a1)), (cx + r * math.cos(a2), cy + r * math.sin(a2))],
            fill=(242, 190, 92, 62),
        )
    draw.ellipse([cx - 175, cy - 175, cx + 175, cy + 175], outline=gold, width=4)
    draw.ellipse([cx - 155, cy - 155, cx + 155, cy + 155], outline=dark, width=3)

    # Stylized bold revolver graphic silhouette
    # Barrel
    draw.rectangle([235, 706, 525, 738], fill=dark, outline=gold, width=3)
    draw.polygon([(245, 706), (262, 686), (275, 706)], fill=dark)  # Front sight
    draw.rectangle([285, 738, 500, 754], fill=(42, 34, 32, 240), outline=gold, width=2)  # Ejector
    # Cylinder
    draw.rounded_rectangle([515, 702, 625, 782], radius=12, fill=(38, 32, 30, 250), outline=gold, width=3)
    for fy in (718, 742, 766):
        draw.line([(528, fy), (612, fy)], fill=gold, width=3)
    # Frame + trigger guard
    draw.polygon([(622, 706), (705, 718), (695, 785), (618, 785)], fill=dark, outline=gold, width=3)
    draw.arc([560, 775, 645, 840], 0, 180, fill=gold, width=5)
    # Hammer
    draw.polygon([(672, 712), (710, 676), (722, 692), (692, 720)], fill=dark, outline=gold, width=2)
    # Grip
    draw.polygon([(655, 778), (722, 778), (772, 882), (692, 898)], fill=(112, 52, 26, 250), outline=gold, width=3)

    draw.text((WIDTH // 2, 558), "TIER II  •  GUNSLINGER REVOLVER", fill=cream, font=sub_font, anchor="mm")
    draw.text((WIDTH // 2, 945), "OUTLAWS FOR LIFE", fill=gold, font=sub_font, anchor="mm")

    # =========================================================
    # TIER 3 (BOTTOM 1/3: y = 1000..1500) — WOLF & DEER HONOR
    # =========================================================
    draw.text((WIDTH // 2, 1052), "TIER III  •  WOLF & DEER  (HONOR)", fill=cream, font=sub_font, anchor="mm")

    # Split moon / sun medallion
    draw.pieslice([370, 1110, 630, 1370], 90, 270, fill=(130, 165, 205, 110), outline=(170, 205, 240, 200), width=3)
    draw.pieslice([370, 1110, 630, 1370], 270, 90, fill=(235, 172, 76, 125), outline=gold, width=3)

    # Left: geometric howling wolf silhouette
    wolf_pts = [
        (170, 1365), (195, 1270), (245, 1235), (275, 1170), (295, 1135),
        (312, 1162), (332, 1142), (342, 1178), (382, 1188), (376, 1208),
        (344, 1222), (355, 1275), (368, 1365), (328, 1365), (316, 1295),
        (268, 1300), (255, 1365), (218, 1365), (222, 1308), (188, 1365),
    ]
    draw.polygon(wolf_pts, fill=(24, 30, 42, 245), outline=(175, 205, 238, 225), width=3)

    # Right: geometric noble buck silhouette + antlers
    buck_pts = [
        (652, 1365), (668, 1278), (642, 1206), (620, 1188), (654, 1172),
        (685, 1185), (710, 1242), (792, 1250), (826, 1292), (836, 1365),
        (800, 1365), (788, 1298), (722, 1298), (705, 1365), (678, 1365),
    ]
    draw.polygon(buck_pts, fill=(76, 42, 18, 245), outline=gold, width=3)
    # Antlers
    antler_lines = [
        ((668, 1178), (648, 1126)),
        ((648, 1126), (618, 1106)),
        ((648, 1126), (656, 1094)),
        ((676, 1176), (708, 1122)),
        ((708, 1122), (742, 1104)),
        ((708, 1122), (700, 1088)),
        ((724, 1114), (736, 1086)),
    ]
    for p1, p2 in antler_lines:
        draw.line([p1, p2], fill=gold, width=5)

    # Horizon ridge
    draw.polygon(
        [(52, 1410), (220, 1362), (420, 1388), (580, 1366), (780, 1358), (948, 1410), (948, 1452), (52, 1452)],
        fill=dark,
    )
    draw.text((WIDTH // 2, 1428), "DROP YOUR POSTER INTO assets/poster.jpg  •  AUTO-SCALES TO ANY ASPECT RATIO", fill=cream, font=small_font, anchor="mm")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT_PATH, format="JPEG", quality=92)
    print(f"Generated placeholder poster: {OUT_PATH} ({WIDTH}x{HEIGHT}, ratio={HEIGHT/WIDTH:.4f})")


if __name__ == "__main__":
    draw_poster()
