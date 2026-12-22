"""Downloads the CC0 Poly Haven ground textures and plant/rock models for the ring's ecosystem zones (farms, orchard,
forest, wetland, pasture, meadow). Ground textures come in 1K (tex), 2K (tex2k) and 4K (tex4k, ultra tier); models at 1K.
Every file's MD5 is checked. Usage: python tools/fetch_eco.py"""
import json, urllib.request, hashlib, pathlib, io
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "assets"
UA = {"User-Agent": "vibe-tribe-asset-fetch/1.0"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r: return r.read()
def webp(b, dest, q=80):
    Image.open(io.BytesIO(b)).convert("RGB").save(dest, "WEBP", quality=q, method=4)
GROUNDS = ["farm_furrows", "farm_soil", "sparse_grass", "forest_floor", "mud_forest", "coast_sand_01", "wood_chip_path", "flower_scattered_dirt", "leafy_grass", "forest_leaves_02"]
MODELS = ["watering_can_metal_01", "wooden_barrels_01", "wooden_crate_01", "flood_lights", "security_camera_02", "vintage_radio_transceiver", "plastic_crate_02", "vintage_video_camera", "filmstrip_projector_8mm", "Megaphone_01", "korean_public_payphone_01", "television_02", "football", "plastic_bottle_gallon", "vintage_grandfather_clock_01", "painted_wooden_bench", "spray_paint_bottles", "painted_wooden_cabinet", "decorative_book_set_01", "ceramic_vase_02", "marble_bust_01", "horse_statue_01", "antique_ceramic_vase_01", "book_encyclopedia_set_01", "wooden_lantern_01", "potted_plant_02", "brass_diya_lantern", "lightbulb_led", "gaming_console", "binder_notebook", "grass_medium_01", "shrub_01", "shrub_02", "shrub_04", "fern_02", "dandelion_01", "flower_gazania", "celandine_01", "boulder_01", "rock_moss_set_01", "tree_stump_01", "periwinkle_plant"]
def tex(t):
    f = json.loads(get("https://api.polyhaven.com/files/" + t))
    for res, folder in (("1k", "tex"), ("2k", "tex2k"), ("4k", "tex4k")):
        (OUT / folder).mkdir(exist_ok=True)
        for key, name in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
            dest = OUT / folder / f"{t}_{name}.webp"
            if dest.exists(): continue
            e = f.get(key, {}).get(res, {}).get("jpg")
            if not e: print("no", key, res, t); continue
            b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
            webp(b, dest, 88 if name == "nor" else 78)
    return "texture " + t
def model(m):
    d = OUT / "models" / m
    if (d / f"{m}.gltf").exists(): return "have " + m
    f = json.loads(get("https://api.polyhaven.com/files/" + m))
    g = f.get("gltf", {}).get("1k", {}).get("gltf")
    if not g: return "no gltf " + m
    (d / "textures").mkdir(parents=True, exist_ok=True)
    doc = json.loads(get(g["url"])); ren = {}
    for rel, e in g.get("include", {}).items():
        b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
        if rel.lower().endswith((".jpg", ".png")):
            nr = rel.rsplit(".", 1)[0] + ".webp"; (d / nr).parent.mkdir(parents=True, exist_ok=True); webp(b, d / nr, 90 if "nor" in rel else 80); ren[rel] = nr
        else:
            (d / rel).parent.mkdir(parents=True, exist_ok=True); (d / rel).write_bytes(b)
    for im in doc.get("images", []):
        if im.get("uri") in ren: im["uri"] = ren[im["uri"]]; im["mimeType"] = "image/webp"
    (d / f"{m}.gltf").write_text(json.dumps(doc))
    return "model " + m
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(lambda a: a[0](a[1]), [(tex, t) for t in GROUNDS] + [(model, m) for m in MODELS]): print(r, flush=True)
