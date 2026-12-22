"""Downloads CC0 castle textures and models from Poly Haven into ../public/assets (1k, WebP), checking each file's MD5."""
import json, urllib.request, hashlib, pathlib, io
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "assets"
UA = {"User-Agent": "vibe-tribe-asset-fetch/1.0"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()
TEXTURES = ["castle_brick_07", "castle_wall_slates", "roof_slates_02", "medieval_blocks_02", "stone_tiles_02", "rock_face", "castle_brick_02_red"]
MODELS = ["wooden_lantern_01", "treasure_chest", "vintage_wooden_drawer_01"]
for t in TEXTURES:
    if (OUT / "tex" / (t + "_diff.webp")).exists(): continue
    try: f = json.loads(get("https://api.polyhaven.com/files/" + t))
    except Exception as e: print("skip", t, e); continue
    for key, name in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
        e = f.get(key, {}).get("1k", {}).get("jpg")
        if not e: print("no", key, t); continue
        b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
        im = Image.open(io.BytesIO(b)).convert("RGB"); im.save(OUT / "tex" / f"{t}_{name}.webp", "WEBP", quality=90 if name == "nor" else 80, method=6)
    print("texture", t, "ok")
