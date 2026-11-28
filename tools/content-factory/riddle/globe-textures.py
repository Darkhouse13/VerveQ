"""Globe textures for the RIDDLE lane, from data already on this machine (no downloads, no spend):
  NASA Blue Marble 500 m tiles (terralore reel-lab map/data/bluemarble, A1..D2 = 4×2 tiles of 90°×90°)
  Natural Earth 10 m countries (map/data/ne10.json) for the border hairlines.

    uv run --with pillow python3 riddle/globe-textures.py world              # earth-8k.jpg + borders-8k.png
    uv run --with pillow python3 riddle/globe-textures.py patch <name> <w> <s> <e> <n> [px_per_deg]
                                                                            # a native-res regional patch + its borders
Equirectangular, lon −180→180 left→right, lat 90→−90 top→bottom.
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
SRC = Path("/home/darkhouse/terralore/social-out/reel-lab/map/data")
OUT = Path(__file__).resolve().parent.parent / "public/promo/riddle/globe"
OUT.mkdir(parents=True, exist_ok=True)
TILE = 21600  # px per 90°
COLS, ROWS = "ABCD", "12"


def tile(c, r):
    return SRC / "bluemarble" / f"{c}{r}.jpg"


def borders(img_w, img_h, w, s, e, n, width):
    """Country borders drawn as RGBA hairlines over the box [w,e]×[s,n]."""
    im = Image.new("L", (img_w, img_h), 0)
    d = ImageDraw.Draw(im)
    gj = json.load(open(SRC / "ne10.json"))
    X = lambda lon: (lon - w) / (e - w) * img_w
    Y = lambda lat: (n - lat) / (n - s) * img_h
    for f in gj["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for ring in poly:
                pts = []
                for lon, lat in ring:
                    if pts and abs(lon - pts[-1][2]) > 180:  # the antimeridian: break the line
                        if len(pts) > 1:
                            d.line([(p[0], p[1]) for p in pts], fill=255, width=width)
                        pts = []
                    pts.append((X(lon), Y(lat), lon))
                if len(pts) > 1:
                    d.line([(p[0], p[1]) for p in pts], fill=255, width=width)
    return im


def world():
    W, H = 8192, 4096
    out = Image.new("RGB", (W, H))
    tw = W // 4
    for i, c in enumerate(COLS):
        for j, r in enumerate(ROWS):
            im = Image.open(tile(c, r))
            im.draft("RGB", (tw, tw))  # JPEG DCT scaling: decode at 1/8, fast
            out.paste(im.resize((tw, tw), Image.LANCZOS), (i * tw, j * tw))
            print("tile", c + r)
    out.save(OUT / "earth-8k.jpg", quality=92)
    borders(W, H, -180, -90, 180, 90, 2).save(OUT / "borders-8k.png")
    print("world done")


def patch(name, w, s, e, n, ppd=120):
    """A regional patch at up to native resolution (240 px/deg). Only whole tiles it touches are decoded."""
    W, H = round((e - w) * ppd), round((n - s) * ppd)
    out = Image.new("RGB", (W, H))
    for i, c in enumerate(COLS):
        for j, r in enumerate(ROWS):
            tw0, tn0 = -180 + 90 * i, 90 - 90 * j  # tile west edge, north edge
            ow, oe, on, os_ = max(w, tw0), min(e, tw0 + 90), min(n, tn0), max(s, tn0 - 90)
            if ow >= oe or os_ >= on:
                continue
            im = Image.open(tile(c, r))
            box = (round((ow - tw0) * 240), round((tn0 - on) * 240), round((oe - tw0) * 240), round((tn0 - os_) * 240))
            crop = im.crop(box).resize((round((oe - ow) * ppd), round((on - os_) * ppd)), Image.LANCZOS)
            out.paste(crop, (round((ow - w) * ppd), round((n - on) * ppd)))
            print("tile", c + r, box)
    out.save(OUT / f"patch-{name}.jpg", quality=92)
    borders(W, H, w, s, e, n, 3).save(OUT / f"patch-{name}-borders.png")
    json.dump({"w": w, "s": s, "e": e, "n": n}, open(OUT / f"patch-{name}.json", "w"))
    print("patch", name, W, H)


if __name__ == "__main__":
    if sys.argv[1] == "lines":
        pass
    elif sys.argv[1] == "world":
        world()
    else:
        patch(sys.argv[2], *map(float, sys.argv[3:7]), *(map(float, sys.argv[7:8])))


def border_lines(step=0.04):
    """Natural Earth 10 m country outlines as vector polylines (crisp at any zoom), thinned to ~step°."""
    gj = json.load(open(SRC / "ne10.json"))
    lines = []
    for f in gj["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for ring in poly:
                out, last = [], None
                for lon, lat in ring:
                    if last is None or abs(lon - last[0]) + abs(lat - last[1]) >= step:
                        out += [round(lat, 3), round(lon, 3)]
                        last = (lon, lat)
                if len(out) >= 4:
                    lines.append(out)
    json.dump(lines, open(OUT / "borders-lines.json", "w"), separators=(",", ":"))
    print("border lines", len(lines), sum(len(l) for l in lines) // 2, "points")


if __name__ == "__main__" and sys.argv[1] == "lines":
    border_lines()
