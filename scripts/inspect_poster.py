"""
Inspects assets/poster.jpg and prints its pixel dimensions, MindAR aspect ratio
(width = 1.0, height = naturalHeight / naturalWidth), and exact 3-tier vertical layout.
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
POSTER_PATH = ROOT / "assets" / "poster.jpg"


def main():
    if not POSTER_PATH.exists():
        print(f"[ERROR] Poster not found at: {POSTER_PATH}")
        print("Drop your poster image at assets/poster.jpg or run scripts/generate_placeholder_poster.py")
        raise SystemExit(1)

    with Image.open(POSTER_PATH) as img:
        w, h = img.size
        aspect = h / w
        tier_h = aspect / 3.0

    print("=== RDR2 WebAR Poster Inspector ===")
    print(f"File          : {POSTER_PATH}")
    print(f"Dimensions    : {w} x {h} px")
    print(f"MindAR Plane  : width = 1.000, height = {aspect:.4f}")
    print(f"Tier Height   : {tier_h:.4f} (each of 3 equal vertical bands)")
    print("Tier Y Centers:")
    print(f"  Tier 1 (Top    - Saloon Bar)    : y = +{tier_h:.4f}  (band +{aspect/6:.4f} .. +{aspect/2:.4f})")
    print(f"  Tier 2 (Middle - Revolver)      : y =  0.0000  (band -{aspect/6:.4f} .. +{aspect/6:.4f})")
    print(f"  Tier 3 (Bottom - Wolf & Deer)   : y = -{tier_h:.4f}  (band -{aspect/2:.4f} .. -{aspect/6:.4f})")

    if min(w, h) < 480:
        print("\n[WARN] Resolution is fairly low (<480px). For crisp MindAR tracking, use >= 800px wide.")
    else:
        print("\n[OK] Resolution looks great for MindAR Image Target Compiler!")


if __name__ == "__main__":
    main()
