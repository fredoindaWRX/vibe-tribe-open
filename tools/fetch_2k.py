"""Downloads 2K versions of every texture the city uses into ../public/assets/tex2k (WebP), for the high and ultra
quality tiers on 4K screens. Checks each file's MD5. Usage: python tools/fetch_2k.py"""
import json, urllib.request, hashlib, pathlib, io
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "assets" / "tex2k"
UA = {"User-Agent": "vibe-tribe-asset-fetch/1.0"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r: return r.read()
TEXTURES = ["anti_skid_tiles", "forrest_ground_01", "hexagonal_concrete_paving", "leafy_grass", "smooth_concrete_floor", "white_oak_veneer",
            "laminate_floor", "herringbone_parquet", "long_white_tiles", "large_grey_tiles", "hangar_concrete_floor", "rubber_tiles", "dashed_anti_skid_tiles"]
OUT.mkdir(parents=True, exist_ok=True)
for t in TEXTURES:
    if (OUT / (t + "_diff.webp")).exists(): continue
    f = json.loads(get("https://api.polyhaven.com/files/" + t))
    for key, name in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
        e = f.get(key, {}).get("2k", {}).get("jpg")
        if not e: print("no", key, t); continue
        b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
        Image.open(io.BytesIO(b)).convert("RGB").save(OUT / f"{t}_{name}.webp", "WEBP", quality=88 if name == "nor" else 78, method=6)
    print("2k", t, "ok")
