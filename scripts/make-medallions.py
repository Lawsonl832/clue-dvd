"""Rebuild the face inside every suspect medallion and board pawn from the full card art (owner item 147).

Keeps each existing rim and gold ring and replaces only the inner circle with a hand-tuned crop, so the whole head
(hair or hat to chin) sits centred in the circle. Run with: python3 scripts/make-medallions.py [--preview out.png]
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "public" / "images" / "cards"
BANK = ROOT / "bank"
# Per suspect: centre x, centre y (fractions of card width/height) and circle diameter (fraction of card width).
FACES = {
    # Framing rule (Mr. Green is the owner-approved reference): the NOSE sits just below the centre, centred left-right for
    # front-facing suspects and nudged a little toward where a three-quarter face is looking, so the face, not the hair,
    # is the middle of the medallion.
    "S01": (0.547, 0.513, 0.90),  # Miss Scarlet (faces left, big hair right)
    "S02": (0.534, 0.40, 0.92),   # Colonel Mustard
    "S03": (0.50, 0.518, 0.86),   # Mrs. White
    "S04": (0.50, 0.41, 0.84),    # Mr. Green (reference)
    "S05": (0.546, 0.515, 0.86),  # Mrs. Peacock
    "S06": (0.56, 0.486, 0.80),   # Professor Plum (faces right, hair left)
    "S07": (0.463, 0.502, 0.90),  # Mrs. Meadow-Brook (faces left)
    "S08": (0.50, 0.444, 0.86),   # Prince Azure
    "S09": (0.45, 0.506, 0.90),   # Lady Lavender
    "S10": (0.49, 0.48, 0.88),    # Rusty
}
# Frame geometry measured from the existing art: (canvas size, inner face radius).
FRAMES = {"medallion": (640, 268), "pawn": (384, 132)}
SIZES = {"medallion": [640, 320, 160], "pawn": [384, 192, 96]}


def face(card: Image.Image, spec, diameter: int) -> Image.Image:
    cx, cy, d = spec
    w, h = card.size
    side = d * w
    box = (cx * w - side / 2, cy * h - side / 2, cx * w + side / 2, cy * h + side / 2)
    return card.crop(tuple(round(v) for v in box)).resize((diameter, diameter), Image.LANCZOS)


def circle_mask(size: int, radius: float) -> Image.Image:
    big = Image.new("L", (size * 4, size * 4), 0)
    c = size * 2
    ImageDraw.Draw(big).ellipse((c - radius * 4, c - radius * 4, c + radius * 4, c + radius * 4), fill=255)
    return big.resize((size, size), Image.LANCZOS)


def build(suspect: str, kind: str) -> Image.Image:
    size, radius = FRAMES[kind]
    frame = Image.open(BANK / f"{suspect}-{kind}-{size}.webp").convert("RGBA")
    card = Image.open(ROOT / f"{suspect}-1400.webp").convert("RGBA")
    r = radius + 1.5  # tuck the face edge just under the gold ring
    portrait = face(card, FACES[suspect], round(2 * r))
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    layer.paste(portrait, (round(size / 2 - r), round(size / 2 - r)))
    # Soft inner shadow so the face sits inside the ring rather than on top of it.
    shade = Image.new("RGBA", (size, size), (20, 8, 24, 0))
    ring = circle_mask(size, r).filter(ImageFilter.GaussianBlur(size * 0.012))
    shade.putalpha(Image.eval(ring, lambda v: int((255 - v) * 0.55)))
    layer = Image.alpha_composite(layer, shade)
    out = frame.copy()
    out.paste(layer, (0, 0), circle_mask(size, r))
    return out


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    tiles = []
    for suspect in FACES:
        for kind in FRAMES:
            img = build(suspect, kind)
            if preview:
                tiles.append(img.resize((200, 200), Image.LANCZOS))
                continue
            for px in SIZES[kind]:
                img.resize((px, px), Image.LANCZOS).save(BANK / f"{suspect}-{kind}-{px}.webp", quality=90, method=6)
    if preview:
        sheet = Image.new("RGBA", (10 * 210 + 10, 2 * 210 + 10), (26, 12, 34, 255))
        for i, tile in enumerate(tiles):
            sheet.alpha_composite(tile, (10 + (i // 2) * 210, 10 + (i % 2) * 210))
        sheet.save(preview)


if __name__ == "__main__":
    main()
